// P8-42c5 — "unknown sender" mail is released for a fresh look when the address or the domain that
// explains it is added (R1–R9), through the real handlers against a real Postgres.
//
// TIER 2, collected by `vitest.integration.config.mts` with the scratch-database guard in its setup
// files, like `loyaltyInbox.test.ts` beside it, whose harness this file copies rather than imports:
// that file exports nothing and is not to be edited. People sign in through the real passkey path
// (`../auth/secondUserTestKit.ts`), and every handler is called directly with a `NextRequest`.
//
// THE MAILBOX IS A STRICT FAKE. `createMailSource` in `@/lib/loyaltyInboxSource` is mocked: each
// poll installs a fake over messages built inline here, a Proxy that throws on any property but
// `list`, `fetch` and `close`. With no fake installed the mock THROWS, so a save that reached for
// the mailbox would fail loudly, and R7 also counts the mock's calls across a save.
//
// EVERYTHING IS FABRICATED. Member addresses are at `example.com`, `example.net` or `example.org`,
// program senders at `.test` domains, and every name, address, Message-ID and subject carries the
// canary `zq42c5`, so R8 can prove none of them reaches a log line. Dates come from Postgres
// (`CURRENT_DATE + n`) and each envelope is received at noon UTC of such a date; no JS clock.
//
// CLEANUP IS OF THIS SUITE'S OWN ROWS: programs and members named `ZQ42C5 …` with their domains and
// addresses, and the inbox and unknown-senders rows under a key this file produced (collected in
// `KEYS`). The poll state row is put back as it was found, and the auth tables go through
// `resetAuth`, as in the 42c1 suite.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { messageIdKey, outerFromAddress } from '@/lib/domain/loyaltyInbox';
import { createMailSource, type MailEnvelope, type MailSource } from '@/lib/loyaltyInboxSource';
import {
  LoyaltyInboxPollResponseSchema,
  LoyaltyOverviewResponseSchema,
  type LoyaltyInboxPoll,
  type LoyaltyOverview,
} from '@b8/contracts/loyalty';
import { bootstrapOwner, cookie, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import { GET as overviewGET } from './route';
import { PATCH as memberPATCH } from './members/[id]/route';
import { PATCH as programPATCH } from './programs/[id]/route';
import { POST as pollPOST } from './inbox/poll/route';

// ─── Mocks ─────────────────────────────────────────────────────────────────────────────────────

const H = vi.hoisted(() => ({
  /** The fake the next `createMailSource` call returns. */
  source: null as null | (() => unknown),
}));

vi.mock('@/lib/loyaltyInboxSource', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/loyaltyInboxSource')>();
  return {
    ...real,
    createMailSource: vi.fn(() => {
      if (H.source === null) throw new Error('no fake mail source installed for this test');
      return H.source();
    }),
  };
});

// ─── Fabricated mail ───────────────────────────────────────────────────────────────────────────

const BRAND = 'zq42c5-brand.test';
const INBOX = 'zq42c5-inbox@example.net';
/** Every key this file produced, so cleanup removes these rows and no others. */
const KEYS = new Set<string>();

/** An RFC 2822 date at noon UTC, `n` days from CURRENT_DATE, from Postgres. */
const rfcDay = async (n: number) =>
  (await db.query<{ d: string }>(`SELECT to_char(CURRENT_DATE + $1::int, 'Dy, DD Mon YYYY') || ' 12:00:00 +0000' AS d`, [n])).rows[0].d;
/** The ISO received time of noon UTC, `n` days from CURRENT_DATE: its UTC date is that day. */
const isoDay = async (n: number) =>
  (await db.query<{ d: string }>(`SELECT (CURRENT_DATE + $1::int)::text || 'T12:00:00Z' AS d`, [n])).rows[0].d;

interface Mail { id: string; raw: Buffer; envelope: MailEnvelope }

/** A message with the envelope a mailbox would list for it; its key is recorded for cleanup. */
async function mail(id: string, raw: Buffer, day: number, over: Partial<MailEnvelope> = {}): Promise<Mail> {
  const mid = /^Message-ID:\s*(.+)$/im.exec(raw.toString('utf8').split(/\r?\n\r?\n/)[0]);
  const m: Mail = {
    id, raw,
    envelope: { id, messageId: mid ? mid[1].trim() : null, fromAddress: 'fromAddress' in over ? (over.fromAddress as string | null) : await outerFromAddress(raw),
      receivedAt: await isoDay(day), size: raw.length, ...over },
  };
  const key = messageIdKey(m.envelope.messageId);
  if (key !== null) KEYS.add(key);
  return m;
}

/** A message sent straight to the inbox by `from` (null: a sender the envelope could not read). */
async function direct(id: string, from: string | null, day = -2): Promise<Mail> {
  const raw = Buffer.from(`Message-ID: <zq42c5-${id}@zq42c5-mail.test>\n${from === null ? '' : `From: ${from}\n`}To: ${INBOX}\n` +
    `Subject: ZQ42C5 subject ${id}\nDate: ${await rfcDay(day)}\n\nZQ42C5 body ${id}\n`);
  return mail(id, raw, day, { fromAddress: from });
}

/** A member's manual forward: `from` sends the inbox a program mail as a `message/rfc822` part. */
async function forward(id: string, from: string, day = -2): Promise<Mail> {
  const date = await rfcDay(day);
  const raw = Buffer.from(`Message-ID: <zq42c5-${id}@example.com>\nFrom: ${from}\nTo: ${INBOX}\nMIME-Version: 1.0\n` +
    `Content-Type: multipart/mixed; boundary="zq42c5-outer"\nSubject: ZQ42C5 subject ${id}\nDate: ${date}\n\n` +
    `--zq42c5-outer\nContent-Type: text/plain; charset=utf-8\n\nZQ42C5 body ${id}\n\n` +
    `--zq42c5-outer\nContent-Type: message/rfc822\n\nFrom: ZQ42C5 Stays <statements@${BRAND}>\nTo: ${from}\n` +
    `Message-ID: <zq42c5-${id}-inner@${BRAND}>\nMIME-Version: 1.0\nContent-Type: text/plain; charset=utf-8\n` +
    `Subject: ZQ42C5 subject ${id} inner\nDate: ${date}\n\nZQ42C5 body ${id} inner\n\n--zq42c5-outer--\n`);
  return mail(id, raw, day, { fromAddress: from });
}

// ─── The strict fake ───────────────────────────────────────────────────────────────────────────

interface Fake { calls: string[]; fetched: string[] }

/** A mail source that lists `mails` on every `list`. Any property but the three operations throws. */
function install(mails: Mail[]): Fake {
  const fake: Fake = { calls: [], fetched: [] };
  H.source = () => {
    const impl: MailSource = {
      async list() {
        fake.calls.push('list');
        return mails.map((m) => ({ ...m.envelope }));
      },
      async fetch(id: string) {
        fake.calls.push('fetch');
        fake.fetched.push(id);
        const m = mails.find((x) => x.id === id);
        if (!m) throw new Error('not listed');
        return Buffer.from(m.raw);
      },
      async close() {
        fake.calls.push('close');
      },
    };
    return new Proxy(impl, {
      get(target, prop) {
        if (prop === 'list' || prop === 'fetch' || prop === 'close') return target[prop];
        if (prop === 'then') return undefined;
        throw new Error(`the mail source has no ${String(prop)}`);
      },
    });
  };
  return fake;
}

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

const ORIGIN = 'http://localhost:3000';
const ctx = (id: number) => ({ params: Promise.resolve({ id: String(id) }) });
function req(path: string, init: { method?: string; body?: unknown } = {}): NextRequest {
  return new NextRequest(`${ORIGIN}${path}`, {
    method: init.method ?? 'GET',
    headers: { host: 'localhost:3000', 'content-type': 'application/json', ...cookie(owner.token) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}
interface Answer { status: number; body: { success?: boolean; data?: unknown; error?: { code: string; message: string } } }
async function read(response: Response | Promise<Response>): Promise<Answer> {
  const res = await response;
  const text = await res.text();
  let body: Answer['body'] = {};
  try { body = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, body };
}
const api = {
  overview: () => read(overviewGET(req('/api/v1/loyalty'))),
  patchMember: (id: number, body: unknown) => read(memberPATCH(req(`/api/v1/loyalty/members/${id}`, { method: 'PATCH', body }), ctx(id))),
  patchProgram: (id: number, body: unknown) => read(programPATCH(req(`/api/v1/loyalty/programs/${id}`, { method: 'PATCH', body }), ctx(id))),
  poll: () => read(pollPOST(req('/api/v1/loyalty/inbox/poll', { method: 'POST' }))),
};
/** One poll over `mails`, through the owner's "Check inbox now". */
async function polled(mails: Mail[]): Promise<{ result: LoyaltyInboxPoll; fake: Fake }> {
  const fake = install(mails);
  const r = await api.poll();
  expect(r.status).toBe(200);
  expect(LoyaltyInboxPollResponseSchema.safeParse(r.body).success).toBe(true);
  return { result: r.body.data as LoyaltyInboxPoll, fake };
}

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const ENV_NAMES = ['LOYALTY_IMAP_HOST', 'LOYALTY_IMAP_PORT', 'LOYALTY_IMAP_TLS', 'LOYALTY_IMAP_USER', 'LOYALTY_IMAP_PASSWORD', 'LOYALTY_IMAP_MAILBOX', 'LOYALTY_IMAP_TIMEOUT_SECONDS'];
let savedEnv: Record<string, string | undefined> = {};
const READY = {
  LOYALTY_IMAP_HOST: 'zq42c5-imap.test', LOYALTY_IMAP_PORT: '993', LOYALTY_IMAP_TLS: 'true',
  LOYALTY_IMAP_USER: 'zq42c5-user', LOYALTY_IMAP_PASSWORD: 'zq42c5-password', LOYALTY_IMAP_TIMEOUT_SECONDS: '10',
};
let savedState: Record<string, unknown> | undefined;

async function clearWorld(): Promise<void> {
  const keys = [...KEYS];
  await db.query('DELETE FROM loyalty_inbox_messages WHERE dedupe_key = ANY($1::text[])', [keys]);
  await db.query('DELETE FROM loyalty_inbox_unknown_senders WHERE dedupe_key = ANY($1::text[])', [keys]);
  await db.query(`DELETE FROM household_member_addresses WHERE member_id IN (SELECT id FROM household_members WHERE display_name LIKE 'ZQ42C5%')`);
  await db.query(`DELETE FROM loyalty_sender_domains WHERE program_id IN (SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42C5%')`);
  await db.query(`DELETE FROM loyalty_programs WHERE name LIKE 'ZQ42C5%'`);
  await db.query(`DELETE FROM household_members WHERE display_name LIKE 'ZQ42C5%'`);
}

/** A program seeded directly, with the given sender domains already stored. */
async function program(name: string, domains: string[] = []): Promise<number> {
  const id = (await db.query<{ id: number }>(`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ($1, 'hotel', 'points') RETURNING id`, [`ZQ42C5 ${name}`])).rows[0].id;
  for (const d of domains) await db.query('INSERT INTO loyalty_sender_domains (program_id, domain) VALUES ($1, $2)', [id, d]);
  return id;
}
/** A member seeded directly, with the given forwarding addresses already stored. */
async function member(name: string, addresses: string[] = []): Promise<number> {
  const id = (await db.query<{ id: number }>('INSERT INTO household_members (display_name) VALUES ($1) RETURNING id', [`ZQ42C5 ${name}`])).rows[0].id;
  for (const a of addresses) await db.query('INSERT INTO household_member_addresses (member_id, address) VALUES ($1, $2)', [id, a]);
  return id;
}

const count = async (sql: string, values: unknown[] = []) => Number((await db.query<{ n: string }>(sql, values)).rows[0].n);
const keyOf = (m: Mail) => messageIdKey(m.envelope.messageId) as string;
/** The domains of this file's unknown rows, one entry per row, sorted. */
const unknownDomains = async () => (await db.query<{ domain: string }>(
  'SELECT domain FROM loyalty_inbox_unknown_senders WHERE dedupe_key = ANY($1::text[]) ORDER BY domain, dedupe_key', [[...KEYS]]
)).rows.map((r) => r.domain);
const unknownOf = (m: Mail) => count('SELECT count(*) AS n FROM loyalty_inbox_unknown_senders WHERE dedupe_key = $1', [keyOf(m)]);
const addressesOf = async (id: number) => (await db.query<{ address: string }>(
  'SELECT address FROM household_member_addresses WHERE member_id = $1 ORDER BY address', [id]
)).rows.map((r) => r.address);
const domainsOf = async (id: number) => (await db.query<{ domain: string }>(
  'SELECT domain FROM loyalty_sender_domains WHERE program_id = $1 ORDER BY domain', [id]
)).rows.map((r) => r.domain);
/** A fingerprint of this file's unknown rows outside `released`, for "untouched" checks. */
const fingerprint = async (released: string[]) => (await db.query<{ s: string }>(
  `SELECT md5(coalesce(string_agg(dedupe_key || '|' || received_on::text || '|' || domain, ',' ORDER BY dedupe_key), '')) AS s
     FROM loyalty_inbox_unknown_senders WHERE dedupe_key = ANY($1::text[]) AND domain <> ALL($2::text[])`,
  [[...KEYS], released]
)).rows[0].s;

/** Every console line of the file, for the privacy checks. */
const lines: string[] = [];
/** The `released` field of each captured "… replaced" log line from index `from` on. */
const releasedLogged = (from: number) => lines.slice(from)
  .filter((l) => l.includes('replaced'))
  .map((l) => (JSON.parse(l) as { message: string; released?: unknown }))
  .map((l) => [l.message, l.released]);
let owner: EnrolledUser;

beforeAll(async () => {
  const capture = (...args: unknown[]) => { lines.push(args.map(String).join(' ')); };
  for (const m of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(capture);
  savedEnv = Object.fromEntries(ENV_NAMES.map((n) => [n, process.env[n]]));
  savedState = (await db.query('SELECT last_polled_on, last_outcome, last_error_code FROM loyalty_inbox_state WHERE id = 1')).rows[0];
  await clearWorld();
  await resetAuth();
  owner = await bootstrapOwner();
}, 60_000);

beforeEach(async () => {
  H.source = null;
  for (const n of ENV_NAMES) delete process.env[n];
  Object.assign(process.env, READY);
  await clearWorld();
});

afterEach(async () => {
  H.source = null;
  await clearWorld();
});

afterAll(async () => {
  await clearWorld();
  await resetAuth();
  if (savedState !== undefined) {
    await db.query('UPDATE loyalty_inbox_state SET last_polled_on = $1, last_outcome = $2, last_error_code = $3 WHERE id = 1',
      [savedState.last_polled_on, savedState.last_outcome, savedState.last_error_code]);
  }
  for (const n of ENV_NAMES) {
    if (savedEnv[n] === undefined) delete process.env[n];
    else process.env[n] = savedEnv[n];
  }
  vi.restoreAllMocks();
});

// ─── The tests ─────────────────────────────────────────────────────────────────────────────────

describe('P8-42c5 — unknown senders released when the routing that explains them is added', () => {
  it('T42c5-R1: adding the forwarder\'s address releases its forward, and the next poll stores and attributes it', async () => {
    await program('Brand', [BRAND]);
    const anna = await member('Anna');
    const fwd = await forward('r1', 'zq42c5-anna@example.com');

    const first = await polled([fwd]);
    expect(first.result).toMatchObject({ outcome: 'ok', unknown: 1, stored: 0 });
    expect(first.fake.fetched, 'an unknown envelope is never downloaded').toEqual([]);
    expect(await unknownDomains()).toEqual(['example.com']);

    const saved = await api.patchMember(anna, { forwardingAddresses: ['zq42c5-anna@example.com'] });
    expect(saved.status).toBe(200);
    expect(await unknownOf(fwd), 'the save released the row').toBe(0);

    const second = await polled([fwd]);
    expect(second.result).toMatchObject({ outcome: 'ok', stored: 1, unknown: 0 });
    expect(second.fake.fetched).toEqual(['r1']);
    const stored = (await db.query('SELECT origin, attribution, member_id FROM loyalty_inbox_messages WHERE dedupe_key = $1', [keyOf(fwd)])).rows;
    expect(stored).toEqual([{ origin: 'attachment', attribution: 'matched', member_id: anna }]);
    expect(await unknownOf(fwd)).toBe(0);

    const third = await polled([fwd]);
    expect(third.result).toMatchObject({ outcome: 'ok', duplicates: 1, stored: 0 });
    expect(await count('SELECT count(*) AS n FROM loyalty_inbox_messages WHERE dedupe_key = $1', [keyOf(fwd)]), 'the stored message survives').toBe(1);
  });

  it('T42c5-R2: adding a sender domain releases mail from it and its subdomains, and the next poll stores both', async () => {
    await member('Anna', ['zq42c5-anna@example.com']);
    const p = await program('New brand');
    const a = await direct('r2a', 'zq42c5-a@zq42c5-newbrand.test');
    const b = await direct('r2b', 'zq42c5-b@mail.zq42c5-newbrand.test');

    const first = await polled([a, b]);
    expect(first.result).toMatchObject({ outcome: 'ok', unknown: 2, stored: 0 });
    expect(first.fake.fetched).toEqual([]);
    expect(await unknownDomains()).toEqual(['mail.zq42c5-newbrand.test', 'zq42c5-newbrand.test']);

    expect((await api.patchProgram(p, { senderDomains: ['zq42c5-newbrand.test'] })).status).toBe(200);
    expect(await unknownDomains()).toEqual([]);

    const second = await polled([a, b]);
    expect(second.result).toMatchObject({ outcome: 'ok', stored: 2, unknown: 0 });
    const stored = (await db.query<{ program_id: number; sender_domain: string }>(
      'SELECT program_id, sender_domain FROM loyalty_inbox_messages WHERE dedupe_key = ANY($1::text[]) ORDER BY sender_domain',
      [[keyOf(a), keyOf(b)]]
    )).rows;
    expect(stored).toEqual([
      { program_id: p, sender_domain: 'mail.zq42c5-newbrand.test' },
      { program_id: p, sender_domain: 'zq42c5-newbrand.test' },
    ]);
    expect(await unknownOf(a) + await unknownOf(b)).toBe(0);
  });

  it('T42c5-R3: the address path releases only the exact domain of a newly added address', async () => {
    const m = await member('Anna', ['zq42c5-anna@example.com']);
    const n = await member('Nadia');
    // Strangers, not the member: their envelopes are unknown whatever the member holds.
    const com = await direct('r3-com', 'zq42c5-s1@example.com');
    const sub = await direct('r3-sub', 'zq42c5-s2@mail.example.com');
    const net = await direct('r3-net', 'zq42c5-s3@example.net');
    expect((await polled([com, sub, net])).result).toMatchObject({ unknown: 3 });
    const all = ['example.com', 'example.net', 'mail.example.com'];
    expect(await unknownDomains()).toEqual(all);

    // (a) The identical list adds nothing.
    expect((await api.patchMember(m, { forwardingAddresses: ['zq42c5-anna@example.com'] })).status).toBe(200);
    expect(await unknownDomains()).toEqual(all);
    // (b) Removal releases nothing.
    expect((await api.patchMember(m, { forwardingAddresses: [] })).status).toBe(200);
    expect(await addressesOf(m)).toEqual([]);
    expect(await unknownDomains()).toEqual(all);
    // (c) Re-adding the removed address counts as new: exactly the equal domain goes.
    expect((await api.patchMember(m, { forwardingAddresses: ['zq42c5-anna@example.com'] })).status).toBe(200);
    expect(await unknownDomains()).toEqual(['example.net', 'mail.example.com']);

    // (d) Mirror: an address at the subdomain does not release its parent.
    const com2 = await direct('r3-com2', 'zq42c5-s4@example.com');
    expect((await polled([com2])).result).toMatchObject({ unknown: 1 });
    expect((await api.patchMember(m, { forwardingAddresses: ['zq42c5-anna@example.com', 'zq42c5-x@mail.example.com'] })).status).toBe(200);
    expect(await unknownDomains()).toEqual(['example.com', 'example.net']);

    // (e) A refused save releases nothing, though it lists a fresh address at example.net.
    const taken = await api.patchMember(n, { forwardingAddresses: ['zq42c5-anna@example.com', 'zq42c5-n@example.net'] });
    expect([taken.status, taken.body.error?.code]).toEqual([409, 'ADDRESS_TAKEN']);
    expect(await addressesOf(n)).toEqual([]);
    expect(await unknownDomains()).toEqual(['example.com', 'example.net']);

    // (f) A save without the list field is not an empty list.
    expect((await api.patchMember(m, { displayName: 'ZQ42C5 Anna Renamed' })).status).toBe(200);
    expect(await addressesOf(m)).toEqual(['zq42c5-anna@example.com', 'zq42c5-x@mail.example.com']);
    expect(await unknownDomains()).toEqual(['example.com', 'example.net']);

    // (g) An upper-case submission is compared in its stored, lower-case form.
    expect((await api.patchMember(m, { forwardingAddresses: [] })).status).toBe(200);
    expect((await api.patchMember(m, { forwardingAddresses: ['ZQ42C5-Anna@Example.com'] })).status).toBe(200);
    expect(await addressesOf(m)).toEqual(['zq42c5-anna@example.com']);
    expect(await unknownDomains()).toEqual(['example.net']);
  });

  it('T42c5-R4: the domain path releases the equal domain and its subdomains, never a lookalike or a parent', async () => {
    const domains = ['zq42c5-d.test', 'a.zq42c5-d.test', 'notzq42c5-d.test', 'zq42c5-d.test.attacker.test', 'zq42c5-parent.test', 'zq42c5-other.test'];
    const mails = await Promise.all(domains.map((d, i) => direct(`r4-${i}`, `zq42c5-s${i}@${d}`)));
    // Polled before the program holds anything, so every one of them is unknown.
    expect((await polled(mails)).result).toMatchObject({ unknown: 6 });
    const p = await program('Dee', ['zq42c5-d.test']);
    await program('Held', ['zq42c5-held.test']);
    const all = [...domains].sort();
    expect(await unknownDomains()).toEqual(all);

    // (a) The identical list adds nothing.
    expect((await api.patchProgram(p, { senderDomains: ['zq42c5-d.test'] })).status).toBe(200);
    expect(await unknownDomains()).toEqual(all);
    // (b) Removal releases nothing.
    expect((await api.patchProgram(p, { senderDomains: [] })).status).toBe(200);
    expect(await domainsOf(p)).toEqual([]);
    expect(await unknownDomains()).toEqual(all);
    // (c) Re-adding counts as new: the equal domain and its subdomain go, no lookalike does.
    expect((await api.patchProgram(p, { senderDomains: ['zq42c5-d.test'] })).status).toBe(200);
    const left = ['notzq42c5-d.test', 'zq42c5-d.test.attacker.test', 'zq42c5-other.test', 'zq42c5-parent.test'];
    expect(await unknownDomains()).toEqual(left);
    // (d) A subdomain added does not release its parent.
    expect((await api.patchProgram(p, { senderDomains: ['zq42c5-d.test', 'a.zq42c5-parent.test'] })).status).toBe(200);
    expect(await unknownDomains()).toEqual(left);
    // (e) A refused save releases nothing and leaves the list as it was.
    const taken = await api.patchProgram(p, { senderDomains: ['zq42c5-d.test', 'a.zq42c5-parent.test', 'zq42c5-held.test', 'zq42c5-other.test'] });
    expect([taken.status, taken.body.error?.code]).toEqual([409, 'DOMAIN_TAKEN']);
    expect(await domainsOf(p)).toEqual(['a.zq42c5-parent.test', 'zq42c5-d.test']);
    expect(await unknownDomains()).toEqual(left);
    // (f) A save without the list field is not an empty list.
    expect((await api.patchProgram(p, { name: 'ZQ42C5 Dee Renamed' })).status).toBe(200);
    expect(await domainsOf(p)).toEqual(['a.zq42c5-parent.test', 'zq42c5-d.test']);
    expect(await unknownDomains()).toEqual(left);
  });

  it('T42c5-R5: the (unreadable) sentinel survives both paths', async () => {
    const m = await member('Anna');
    const p = await program('Eee');
    const inserted = '0123456789abcdef'.repeat(4);
    KEYS.add(inserted);
    await db.query(`INSERT INTO loyalty_inbox_unknown_senders (dedupe_key, received_on, domain) VALUES ($1, CURRENT_DATE - 1, '(unreadable)')`, [inserted]);
    const nameless = await direct('r5-null', null);
    const org = await direct('r5-org', 'zq42c5-s@example.org');
    const eee = await direct('r5-eee', 'zq42c5-s@zq42c5-e.test');
    expect((await polled([nameless, org, eee])).result).toMatchObject({ unknown: 3 });
    const sentinels = () => count(`SELECT count(*) AS n FROM loyalty_inbox_unknown_senders WHERE domain = '(unreadable)' AND dedupe_key = ANY($1::text[])`, [[...KEYS]]);
    expect(await sentinels()).toBe(2);

    expect((await api.patchMember(m, { forwardingAddresses: ['zq42c5-m@example.org'] })).status).toBe(200);
    expect(await unknownOf(org), 'the address save released a normal row').toBe(0);
    expect(await sentinels()).toBe(2);

    expect((await api.patchProgram(p, { senderDomains: ['zq42c5-e.test'] })).status).toBe(200);
    expect(await unknownOf(eee), 'the domain save released a normal row').toBe(0);
    expect(await sentinels()).toBe(2);
  });

  it('T42c5-R6: rows the save does not explain are untouched, and a released stranger is counted once again', async () => {
    // Domain path: the rows of an unrelated domain keep their exact content across a release.
    const p = await program('New brand');
    const a = await direct('r6a', 'zq42c5-a@zq42c5-newbrand.test');
    const b = await direct('r6b', 'zq42c5-b@mail.zq42c5-newbrand.test');
    const u1 = await direct('r6u1', 'zq42c5-u@zq42c5-unrelated.test');
    const u2 = await direct('r6u2', 'zq42c5-u@example.net');
    expect((await polled([a, b, u1, u2])).result).toMatchObject({ unknown: 4 });
    const released = ['zq42c5-newbrand.test', 'mail.zq42c5-newbrand.test'];
    const before = await fingerprint(released);
    expect((await api.patchProgram(p, { senderDomains: ['zq42c5-newbrand.test'] })).status).toBe(200);
    expect(await unknownDomains()).toEqual(['example.net', 'zq42c5-unrelated.test']);
    expect(await fingerprint([])).toBe(before);

    // Address path: the equal domain releases the friend's forward and a stranger's mail alike.
    await program('Brand', [BRAND]);
    const w = await member('Wren');
    const friend = await forward('r6-friend', 'zq42c5-friend@example.org');
    const stranger = await direct('r6-stranger', 'zq42c5-stranger@example.org');
    expect((await polled([friend, stranger])).result).toMatchObject({ unknown: 2, stored: 0 });
    expect((await api.patchMember(w, { forwardingAddresses: ['zq42c5-friend@example.org'] })).status).toBe(200);
    expect(await unknownOf(friend) + await unknownOf(stranger), 'both example.org rows released').toBe(0);

    const second = await polled([friend, stranger]);
    expect(second.result).toMatchObject({ outcome: 'ok', stored: 1, unknown: 1 });
    expect(await count('SELECT count(*) AS n FROM loyalty_inbox_messages WHERE dedupe_key = $1', [keyOf(friend)])).toBe(1);
    expect(await unknownOf(stranger), 'recorded unknown again, exactly once').toBe(1);
    const overview = await api.overview();
    expect(overview.status).toBe(200);
    expect(LoyaltyOverviewResponseSchema.safeParse(overview.body).success).toBe(true);
    const distinct = await count('SELECT count(DISTINCT dedupe_key) AS n FROM loyalty_inbox_unknown_senders');
    expect((overview.body.data as LoyaltyOverview).inbox.unknownSenderTotal).toBe(distinct);
  });

  it('T42c5-R7: a save that releases rows makes no mailbox call', async () => {
    const m = await member('Anna');
    const p = await program('New brand');
    const com = await direct('r7-com', 'zq42c5-s@example.com');
    const nb = await direct('r7-nb', 'zq42c5-s@zq42c5-newbrand.test');
    const { fake } = await polled([com, nb]);
    const made = vi.mocked(createMailSource).mock.calls.length;

    fake.calls.length = 0;
    expect((await api.patchMember(m, { forwardingAddresses: ['zq42c5-m@example.com'] })).status).toBe(200);
    expect((await api.patchProgram(p, { senderDomains: ['zq42c5-newbrand.test'] })).status).toBe(200);
    expect(await unknownOf(com) + await unknownOf(nb), 'the saves did release').toBe(0);
    expect(fake.calls).toEqual([]);
    expect(vi.mocked(createMailSource).mock.calls.length).toBe(made);
  });

  it('T42c5-R8: the replace log lines carry the released count and nothing else from the mail', async () => {
    const from = lines.length;
    const m = await member('Anna');
    const p = await program('New brand');
    const com = await direct('r8-com', 'zq42c5-s@example.com');
    const a = await direct('r8-a', 'zq42c5-a@zq42c5-newbrand.test');
    const b = await direct('r8-b', 'zq42c5-b@mail.zq42c5-newbrand.test');
    expect((await polled([com, a, b])).result).toMatchObject({ unknown: 3 });

    expect((await api.patchMember(m, { forwardingAddresses: ['zq42c5-m@example.com'] })).status).toBe(200);
    expect((await api.patchProgram(p, { senderDomains: ['zq42c5-newbrand.test'] })).status).toBe(200);
    // The same lists again release nothing, and say so with a 0, never an absent field.
    expect((await api.patchMember(m, { forwardingAddresses: ['zq42c5-m@example.com'] })).status).toBe(200);
    expect((await api.patchProgram(p, { senderDomains: ['zq42c5-newbrand.test'] })).status).toBe(200);

    expect(releasedLogged(from)).toEqual([
      ['loyalty forwarding addresses replaced', 1],
      ['loyalty sender domains replaced', 2],
      ['loyalty forwarding addresses replaced', 0],
      ['loyalty sender domains replaced', 0],
    ]);
    expect(await unknownDomains(), 'the logged counts are the rows that went').toEqual([]);
    for (const l of lines.slice(from)) {
      for (const canary of ['zq42c5', 'example.com', 'example.net', 'example.org']) expect(l.includes(canary), l.slice(0, 120)).toBe(false);
    }
  });

  it('T42c5-R9: a refused or failed save releases nothing', async () => {
    const com = await direct('r9-com', 'zq42c5-s@example.com');
    const nb = await direct('r9-nb', 'zq42c5-s@zq42c5-newbrand.test');
    expect((await polled([com, nb])).result).toMatchObject({ unknown: 2 });
    const all = ['example.com', 'zq42c5-newbrand.test'];

    const noMember = await api.patchMember(999999999, { forwardingAddresses: ['zq42c5-m@example.com'] });
    expect(noMember.status).toBe(404);
    const noProgram = await api.patchProgram(999999999, { senderDomains: ['zq42c5-newbrand.test'] });
    expect(noProgram.status).toBe(404);
    expect(await unknownDomains()).toEqual(all);

    const m = await member('Anna');
    const p = await program('New brand');
    const twiceA = await api.patchMember(m, { forwardingAddresses: ['zq42c5-m@example.com', 'zq42c5-m@example.com'] });
    expect([twiceA.status, twiceA.body.error?.code]).toEqual([400, 'INVALID_INPUT']);
    const twiceD = await api.patchProgram(p, { senderDomains: ['zq42c5-newbrand.test', 'zq42c5-newbrand.test'] });
    expect([twiceD.status, twiceD.body.error?.code]).toEqual([400, 'INVALID_INPUT']);
    expect(await unknownDomains()).toEqual(all);
    expect(await addressesOf(m)).toEqual([]);
    expect(await domainsOf(p)).toEqual([]);
  });
});
