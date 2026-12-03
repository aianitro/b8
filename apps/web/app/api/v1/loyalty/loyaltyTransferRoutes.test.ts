// P8-42f — the two transfer routes through the real handlers, store and Postgres (I7–I10): the typed
// create and its refusals, supersession of a typed side by its mail, the four one-tap actions with
// their byte-identical refusals, and the routes' shape, auth, races and privacy.
//
// TIER 2, collected by `vitest.integration.config.mts`. People sign in through the real passkey path
// (`../auth/secondUserTestKit.ts`); a read-scope token is minted with `createPersonalToken`; handlers
// are called directly with a `NextRequest`.
//
// THE READER IS A FAKE. `createTransferReader` in `@/lib/loyaltyReader` is mocked and answers by a
// marker line this suite writes into each fabricated message; the other readers are mocked to fail.
// No test opens a socket.
//
// A TRANSFER IS READ ONLY THROUGH `loadTransfers()` OR A ROUTE'S ANSWER. Messages, memberships and
// programs are seeded raw.
//
// EVERYTHING IS FABRICATED: programs and people named `ZQ42F …`, sender domains on `.test`, generated
// member-number suffixes, point amounts that are a repeated digit of two digits (the ten-digit amount
// that must be refused is built at run time), and dates as offsets from Postgres's CURRENT_DATE.
//
// CLEANUP IS OF THIS SUITE'S OWN ROWS, in foreign-key order: transfers first, then read rows, messages,
// memberships, programs and people, then the auth tables.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash, randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import * as transferRead from '@/lib/loyaltyTransferRead';
import * as transferStore from '@/lib/loyaltyTransferStore';
import type { MailReader, MailReaderInput, MailReaderResult } from '@/lib/loyaltyReader';
import { LoyaltyTransferResponseSchema, type LoyaltyTransfer, type LoyaltyTransfers } from '@b8/contracts/loyalty';
import { bearer, bootstrapOwner, cookie, ORIGIN, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import * as createRoute from './transfers/route';
import * as actionRoute from './transfers/[id]/route';

// ─── Mocks ─────────────────────────────────────────────────────────────────────────────────────

const H = vi.hoisted(() => ({
  reader: null as null | { read(input: { subject: string | null; text: string }): Promise<unknown> },
}));

vi.mock('@/lib/loyaltyReader', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/loyaltyReader')>();
  const failing = () => ({ read: async () => ({ ok: false, code: 'api_error' }) });
  return {
    ...real,
    createMailReader: vi.fn(failing),
    createBookingReader: vi.fn(failing),
    createFlightReader: vi.fn(failing),
    createTransferReader: vi.fn(() => H.reader ?? failing()),
  };
});

// ─── The modules under test, reached as namespaces ─────────────────────────────────────────────

function exported<T>(mod: Record<string, unknown>, name: string): T {
  expect(typeof mod[name], `${name} is exported`).toBe('function');
  return mod[name] as T;
}
type Handler = (r: NextRequest, c: { params: Promise<{ id: string }> }) => Promise<Response>;
const readStored = (env: Record<string, string | undefined>) => exported<(e: Record<string, string | undefined>) => Promise<{ outcome: string; superseded: number; recorded: number }>>(transferRead, 'readStoredTransfers')(env);
const pairOpen = () => exported<() => Promise<number>>(transferRead, 'pairOpenTransfers')();
const loadTransfers = () => exported<() => Promise<LoyaltyTransfers>>(transferStore, 'loadTransfers')();

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const KEY = 'zq42f-key-canary-not-a-real-key';
const ENV = { ANTHROPIC_API_KEY: KEY };
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const day = async (n = 0) => (await db.query<{ d: string }>('SELECT (CURRENT_DATE + $1::int)::text AS d', [n])).rows[0].d;
const OURS = `SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42F%'`;
/** Every value no answer, payload or log line may hold, collected as the tests make them. */
const SECRETS = new Set<string>([KEY]);

async function clearTransfers(): Promise<void> {
  await db.query(`DELETE FROM loyalty_transfers WHERE out_program_id IN (${OURS}) OR in_program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_inbox_transfer_reads WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_inbox_messages WHERE program_id IN (${OURS})`);
}
async function clearWorld(): Promise<void> {
  await clearTransfers();
  await db.query(`DELETE FROM loyalty_inbox_flight_reads WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_memberships WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_program_aliases WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_programs WHERE name LIKE 'ZQ42F%'`);
  await db.query(`DELETE FROM household_members WHERE display_name LIKE 'ZQ42F%'`);
}

const program = async (name: string, kind: string) =>
  (await db.query<{ id: number }>(`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ($1, $2, 'points') RETURNING id`, [name, kind])).rows[0].id;
const person = async (name: string) => {
  SECRETS.add(name);
  return (await db.query<{ id: number }>('INSERT INTO household_members (display_name) VALUES ($1) RETURNING id', [name])).rows[0].id;
};
const membership = async (memberId: number, programId: number, number: string | null) =>
  (await db.query<{ id: number }>('INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES ($1, $2, $3) RETURNING id', [memberId, programId, number])).rows[0].id;

const SUFFIX_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ2479';
const usedSuffixes = new Set<string>();
function suffix(): string {
  for (;;) {
    const s = Array.from({ length: 4 }, () => SUFFIX_CHARS[randomInt(SUFFIX_CHARS.length)]).join('');
    if (!usedSuffixes.has(s)) { usedSuffixes.add(s); SECRETS.add(s); return s; }
  }
}

/** Two people; each holds the bank program and the airline; Ana also holds the hotel and a car program. */
async function world() {
  const bank = await program('ZQ42F Bank Points', 'card_currency');
  const air = await program('ZQ42F Air', 'airline');
  const hotel = await program('ZQ42F Hotels', 'hotel');
  const car = await program('ZQ42F Cars', 'car');
  const ana = await person('ZQ42F Ana');
  const ben = await person('ZQ42F Ben');
  const s = { aBank: suffix(), aAir: suffix(), bBank: suffix(), bAir: suffix(), aHotel: suffix() };
  return {
    bank, air, hotel, car, ana, ben, s,
    aBank: await membership(ana, bank, `ZQ42F-${s.aBank}`), aAir: await membership(ana, air, `ZQ42F-${s.aAir}`),
    bBank: await membership(ben, bank, `ZQ42F-${s.bBank}`), bAir: await membership(ben, air, `ZQ42F-${s.bAir}`),
    aHotel: await membership(ana, hotel, `ZQ42F-${s.aHotel}`), aCar: await membership(ana, car, null),
  };
}

let seq = 0;
/** Stores one fabricated message for `programId`, received `day` days from today, carrying a marker. */
async function mail(programId: number, mark: string, receivedDay = -1): Promise<string> {
  seq++;
  const key = sha(`zq42f-transfer-route-${mark}-${seq}`);
  SECRETS.add(key);
  const raw = Buffer.from([
    'From: ZQ42F Points <points@zq42f-points.test>',
    'To: inbox@example.com',
    `Subject: ZQ42F transfer ${mark}`,
    `Message-ID: <${mark}.${seq}@zq42f-points.test>`,
    'Content-Type: text/plain; charset=utf-8',
    '',
    `ZQ42F-MAIL-TEXT your points moved. ZQ42F-CASE ${mark}`,
    '',
  ].join('\r\n'), 'utf8');
  await db.query(
    `INSERT INTO loyalty_inbox_messages (dedupe_key, received_on, program_id, sender_domain, origin, attribution, member_id, raw_mail, oversize)
     VALUES ($1, CURRENT_DATE + $2::int, $3, 'zq42f-points.test', 'direct', 'none_found', NULL, $4, false)`,
    [key, receivedDay, programId, raw]
  );
  return key;
}
const markOf = (input: { text: string }) => /ZQ42F-CASE (\S+)/.exec(input.text)?.[1] ?? null;
function install(answers: Record<string, unknown | ((i: MailReaderInput) => Promise<MailReaderResult>)>): void {
  const reader: MailReader = {
    read: async (input) => {
      const mark = markOf(input);
      const a = mark === null ? undefined : answers[mark];
      if (a === undefined) return { ok: false, code: 'api_error' };
      return typeof a === 'function' ? (a as (i: MailReaderInput) => Promise<MailReaderResult>)(input) : { ok: true, reading: a };
    },
  };
  H.reader = reader;
}
const xfer = (over: Record<string, unknown> = {}) => ({
  kind: 'transfer_out', programName: null, memberNumberSuffix: null, counterpartName: null, amount: '44', transferDate: null, reference: null, ...over,
});
/** Stores one mail, answers it with `answer`, and runs one read pass (which pairs at its end). */
async function readMail(programId: number, answer: Record<string, unknown>, receivedDay = -1) {
  seq++;
  const mark = `r${seq}`;
  await mail(programId, mark, receivedDay);
  install({ [mark]: answer });
  return readStored(ENV);
}
/**
 * Stores several mails and reads them in one pass, so the pairing at its end sees them all at once
 * (read one pass at a time, a departure and its first credit would pair before the second arrives).
 */
async function readMails(mails: [number, Record<string, unknown>][]) {
  const answers: Record<string, unknown> = {};
  for (const [programId, answer] of mails) {
    const mark = `r${++seq}`;
    await mail(programId, mark);
    answers[mark] = answer;
  }
  install(answers);
  return readStored(ENV);
}
const list = async () => (await loadTransfers()).transfers;
/** The whole stored state of the transfer tables, for "nothing changed". */
const state = async () => JSON.stringify((await db.query(
  `SELECT row_to_json(t)::text AS r FROM loyalty_transfers t WHERE out_program_id IN (${OURS}) OR in_program_id IN (${OURS}) ORDER BY id`
)).rows);

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

type Who = EnrolledUser | { bearer: string } | null;
interface Answer { status: number; text: string; body: { success?: boolean; data?: { transfer: LoyaltyTransfer | null }; error?: { code: string; message: string } } }
const heard: string[] = [];
const auth = (who: Who) => (who === null ? {} : 'bearer' in who ? bearer(who.bearer) : cookie(who.token));
async function send(handler: Handler, path: string, id: string, body: unknown, who: Who, raw = false): Promise<Answer> {
  const req = new NextRequest(`${ORIGIN}${path}`, {
    method: 'POST',
    headers: { host: 'localhost:3000', 'content-type': 'application/json', ...auth(who) },
    body: raw ? String(body) : JSON.stringify(body),
  } as ConstructorParameters<typeof NextRequest>[1]);
  const r = await handler(req, { params: Promise.resolve({ id }) });
  const text = await r.text();
  heard.push(text);
  let parsed: Answer['body'] = {};
  try { parsed = JSON.parse(text); } catch { /* not JSON */ }
  return { status: r.status, text, body: parsed };
}
const typed = (body: unknown, who: Who = owner) =>
  send((r) => exported<(r: NextRequest) => Promise<Response>>(createRoute, 'POST')(r), '/api/v1/loyalty/transfers', '', body, who);
const act = (id: number | string, body: unknown, who: Who = owner) =>
  send(exported<Handler>(actionRoute, 'POST'), `/api/v1/loyalty/transfers/${id}`, String(id), body, who);

let owner: EnrolledUser;
let readTok: { bearer: string };
const lines: string[] = [];

beforeAll(async () => {
  const capture = (...args: unknown[]) => { lines.push(args.map(String).join(' ')); };
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation(capture);
  await clearWorld();
  await resetAuth();
  owner = await bootstrapOwner();
  readTok = { bearer: (await createPersonalToken({ label: 'zq42f read', scope: 'read', userId: owner.userId })).token };
}, 60_000);
beforeEach(async () => {
  H.reader = null;
  await clearWorld();
});
afterAll(async () => {
  H.reader = null;
  await clearWorld();
  await resetAuth();
  vi.restoreAllMocks();
});

describe('point transfer routes (P8-42f)', () => {
  it('T42f-I7: a typed create answers 201 with typed sides; every refused body is one fixed 400 and changes nothing; an unknown membership is 404', async () => {
    const w = await world();
    const dep = await typed({ fromMembershipId: w.aBank, toMembershipId: w.aAir, amountOut: '44', initiatedOn: await day(-2) });
    expect(dep.status).toBe(201);
    expect(LoyaltyTransferResponseSchema.safeParse(dep.body).success).toBe(true);
    expect(dep.body.data!.transfer).toMatchObject({
      state: 'open', canRemove: true, partners: [], to: null,
      from: { programId: w.bank, membershipId: w.aBank, amount: '44', date: await day(-2), source: 'typed' },
    });
    expect(await list()).toEqual([dep.body.data!.transfer]);
    // The destination program is remembered: a compatible credit mail that names nothing pairs with it.
    await readMail(w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-1) }));
    const paired = await list();
    expect(paired).toHaveLength(1);
    expect(paired[0]).toMatchObject({ id: dep.body.data!.transfer!.id, state: 'complete', canRemove: false, from: { source: 'typed' }, to: { source: 'email', membershipId: w.aAir } });
    await clearTransfers();

    const both = await typed({ fromMembershipId: w.aBank, toMembershipId: w.aAir, amountOut: '44', initiatedOn: await day(-3), amountIn: '44', completedOn: await day(-2) });
    expect(both.status).toBe(201);
    expect(both.body.data!.transfer).toMatchObject({ state: 'complete', canRemove: true, from: { source: 'typed' }, to: { source: 'typed', membershipId: w.aAir, amount: '44' } });
    // An existing mail side on Ben's bank membership, for the duplicate case.
    await readMail(w.bank, xfer({ memberNumberSuffix: w.s.bBank, transferDate: await day(-5) }));
    const before = await state();
    expect(await db.query(`SELECT 1 FROM loyalty_observations WHERE membership_id IN ($1, $2)`, [w.aBank, w.aAir])).toMatchObject({ rowCount: 0 });

    const base = { fromMembershipId: w.aBank, toMembershipId: w.aAir, amountOut: '44', initiatedOn: await day(-20) };
    const refusals: [string, unknown][] = [
      ['amount zero', { ...base, amountOut: '0' }],
      ['amount negative', { ...base, amountOut: '-44' }],
      ['amount decimal', { ...base, amountOut: '4.4' }],
      ['amount separated', { ...base, amountOut: ['4', '4'.repeat(3)].join(',') }],
      ['amount of ten digits', { ...base, amountOut: '1'.repeat(10) }],
      ['amount as a JSON number', { ...base, amountOut: 44 }],
      ['initiated sixty-one days back', { ...base, initiatedOn: await day(-61) }],
      ['initiated two days ahead', { ...base, initiatedOn: await day(2) }],
      ['completed thirty-one days after', { ...base, initiatedOn: await day(-40), amountIn: '44', completedOn: await day(-9) }],
      ['completed two days before', { ...base, amountIn: '44', completedOn: await day(-22) }],
      ['a ratio outside the bound', { ...base, amountOut: '55', amountIn: '11', completedOn: await day(-19) }],
      ['one program', { ...base, toMembershipId: w.bBank }],
      ['two household members', { ...base, toMembershipId: w.bAir }],
      ['a car program', { ...base, toMembershipId: w.aCar }],
      ['a duplicate of a typed side', { ...base, initiatedOn: await day(-1) }],
      ['a duplicate of a mail side', { fromMembershipId: w.bBank, toMembershipId: w.bAir, amountOut: '22', initiatedOn: await day(-3) }],
      ['an extra key', { ...base, note: 'ZQ42F' }],
      ['amountIn without completedOn', { ...base, amountIn: '44' }],
    ];
    const texts = new Set<string>();
    const storeTexts = new Set<string>();
    for (const [what, body] of refusals) {
      const a = await typed(body);
      expect([a.status, a.body.error?.code], what).toEqual([400, 'INVALID_INPUT']);
      texts.add(a.text);
      if (['initiated sixty-one days back', 'initiated two days ahead', 'a ratio outside the bound', 'one program', 'two household members',
        'a car program', 'a duplicate of a typed side', 'a duplicate of a mail side', 'completed thirty-one days after', 'completed two days before'].includes(what)) storeTexts.add(a.text);
      expect(await state(), what).toBe(before);
    }
    // Every refusal the store decides is the same bytes.
    expect(storeTexts.size).toBe(1);
    const unknown = await typed({ ...base, toMembershipId: 2 ** 30 });
    expect([unknown.status, unknown.body.error?.code]).toEqual([404, 'NOT_FOUND']);
    expect(await state()).toBe(before);
    expect(await db.query(`SELECT 1 FROM loyalty_observations WHERE membership_id IN ($1, $2, $3, $4)`, [w.aBank, w.aAir, w.bBank, w.bAir])).toMatchObject({ rowCount: 0 });
    expect(texts.size).toBeGreaterThan(0);
  }, 120_000);

  it('T42f-I8: a typed side is superseded by its own mail only when exactly one qualifies; a mail side is never changed by a typed one', async () => {
    const w = await world();
    // The departure mail with a different amount, two days away: same id, same credit, the out side is mail's.
    const t = await typed({ fromMembershipId: w.aBank, toMembershipId: w.aAir, amountOut: '44', initiatedOn: await day(-10) });
    const id = t.body.data!.transfer!.id;
    expect(await readMail(w.bank, xfer({ memberNumberSuffix: w.s.aBank, amount: '22', transferDate: await day(-8) }))).toMatchObject({ superseded: 1, recorded: 0 });
    expect(await list()).toEqual([expect.objectContaining({ id, to: null, from: expect.objectContaining({ source: 'email', amount: '22', date: await day(-8), membershipId: w.aBank }) })]);
    await clearTransfers();

    // A typed complete transfer has its credit superseded the same way and stays complete.
    const c = await typed({ fromMembershipId: w.aBank, toMembershipId: w.aAir, amountOut: '44', initiatedOn: await day(-10), amountIn: '44', completedOn: await day(-9) });
    const cid = c.body.data!.transfer!.id;
    expect(await readMail(w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, amount: '22', transferDate: await day(-7) }))).toMatchObject({ superseded: 1 });
    expect(await list()).toEqual([expect.objectContaining({ id: cid, state: 'complete', from: expect.objectContaining({ source: 'typed', amount: '44' }), to: expect.objectContaining({ source: 'email', amount: '22', date: await day(-7) }) })]);
    await clearTransfers();

    // Each of these records the mail separately and leaves every typed side as it was.
    const separately: [string, () => Promise<unknown>][] = [
      ['four days away', async () => readMail(w.bank, xfer({ memberNumberSuffix: w.s.aBank, amount: '22', transferDate: await day(-6) }))],
      ['a different membership', async () => readMail(w.bank, xfer({ memberNumberSuffix: w.s.bBank, amount: '22', transferDate: await day(-10) }))],
      ['a different program', async () => readMail(w.hotel, xfer({ memberNumberSuffix: w.s.aHotel, amount: '22', transferDate: await day(-10) }))],
      ['a conflicting counterpart', async () => readMail(w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Hotels', amount: '22', transferDate: await day(-10) }))],
    ];
    for (const [what, go] of separately) {
      const typedOne = await typed({ fromMembershipId: w.aBank, toMembershipId: w.aAir, amountOut: '44', initiatedOn: await day(-10) });
      expect(typedOne.status, what).toBe(201);
      await go();
      const l = await list();
      expect(l.length, what).toBe(2);
      expect(l.find((x) => x.id === typedOne.body.data!.transfer!.id), what).toEqual(typedOne.body.data!.transfer);
      await clearTransfers();
    }
    // Two qualifying typed sides: ambiguous, so neither is touched.
    const t1 = await typed({ fromMembershipId: w.aBank, toMembershipId: w.aAir, amountOut: '44', initiatedOn: await day(-12) });
    const t2 = await typed({ fromMembershipId: w.aBank, toMembershipId: w.aAir, amountOut: '44', initiatedOn: await day(-8) });
    expect([t1.status, t2.status]).toEqual([201, 201]);
    await readMail(w.bank, xfer({ memberNumberSuffix: w.s.aBank, amount: '22', transferDate: await day(-10) }));
    let l = await list();
    expect(l).toHaveLength(3);
    for (const x of [t1, t2]) expect(l.find((y) => y.id === x.body.data!.transfer!.id)).toEqual(x.body.data!.transfer);
    await clearTransfers();
    // A dismissed typed transfer is not superseded: the mail is recorded as its own transfer.
    const d = await typed({ fromMembershipId: w.aBank, toMembershipId: w.aAir, amountOut: '44', initiatedOn: await day(-10) });
    expect((await act(d.body.data!.transfer!.id, { action: 'dismiss' })).status).toBe(200);
    await readMail(w.bank, xfer({ memberNumberSuffix: w.s.aBank, amount: '22', transferDate: await day(-9) }));
    l = await list();
    expect(l).toEqual([expect.objectContaining({ from: expect.objectContaining({ source: 'email', amount: '22' }) })]);
    expect(l[0].id).not.toBe(d.body.data!.transfer!.id);
    // A mail side is never changed by a later typed one: equivalent is refused, four days away is its own.
    const mailOnly = JSON.stringify(l);
    expect((await typed({ fromMembershipId: w.aBank, toMembershipId: w.aAir, amountOut: '44', initiatedOn: await day(-8) })).status).toBe(400);
    expect(JSON.stringify(await list())).toBe(mailOnly);
    expect((await typed({ fromMembershipId: w.aBank, toMembershipId: w.aAir, amountOut: '44', initiatedOn: await day(-4) })).status).toBe(201);
    expect((await list()).find((x) => x.id === l[0].id)).toEqual(l[0]);
  }, 120_000);

  it('T42f-I9: place, pair, dismiss and remove do what they say; every refusal is one byte-identical body that names nothing', async () => {
    const w = await world();
    const refusedBodies = new Set<string>();
    const refused = async (a: Promise<Answer>, what: string) => {
      const before = await state();
      const r = await a;
      expect([r.status, r.body.error?.code], what).toEqual([400, 'INVALID_INPUT']);
      refusedBodies.add(r.text);
      expect(await state(), what).toBe(before);
    };

    // place: an unplaced credit placed on Ana's airline membership pairs with her departure.
    await readMail(w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-5) }));
    await readMail(w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: suffix(), transferDate: await day(-4) }));
    let l = await list();
    const loose = l.find((t) => t.to !== null)!;
    const depId = l.find((t) => t.from !== null)!.id;
    expect(loose.to!.membershipId).toBeNull();
    await refused(act(loose.id, { action: 'place', side: 'from', membershipId: w.aBank }), 'an absent side');
    await refused(act(loose.id, { action: 'place', side: 'to', membershipId: w.aBank }), 'another program');
    await refused(act(loose.id, { action: 'place', side: 'to', membershipId: 2 ** 30 }), 'an unknown membership');
    await refused(act(depId, { action: 'place', side: 'from', membershipId: w.bBank }), 'a placed side');
    const placed = await act(loose.id, { action: 'place', side: 'to', membershipId: w.aAir });
    expect(placed.status).toBe(200);
    expect(placed.body.data!.transfer).toMatchObject({ id: depId, state: 'complete', to: { membershipId: w.aAir } });
    await clearTransfers();
    // A credit placed beside two departures stays open; a credit-and-departure row refuses another member.
    await readMail(w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-6) }));
    await readMail(w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', amount: '22', transferDate: await day(-5) }));
    await readMail(w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: suffix(), transferDate: await day(-4) }));
    const loose2 = (await list()).find((t) => t.to !== null)!;
    expect((await act(loose2.id, { action: 'place', side: 'to', membershipId: w.aAir })).body.data!.transfer).toMatchObject({ id: loose2.id, state: 'open' });
    expect((await list()).filter((t) => t.state === 'open')).toHaveLength(3);
    await clearTransfers();
    // A row whose departure is placed and whose mail credit is not: only a person's correction makes
    // one (a merge needs both placed), so a paired row has its credit unplaced raw to stand for it.
    await readMail(w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-6) }));
    await readMail(w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-5) }));
    const merged = (await list())[0];
    expect(merged.state).toBe('complete');
    await db.query('UPDATE loyalty_transfers SET in_membership_id = NULL WHERE id = $1', [merged.id]);
    await refused(act(merged.id, { action: 'place', side: 'to', membershipId: w.bAir }), 'another household member');
    await clearTransfers();

    // pair: one departure, two compatible credits; choose one.
    const ambiguous = async () => {
      await readMails([
        [w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-6) })],
        [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-5) })],
        [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-4) })],
      ]);
      const all = await list();
      return { dep: all.find((t) => t.from !== null)!, credits: all.filter((t) => t.to !== null) };
    };
    let { dep, credits } = await ambiguous();
    // Incompatible ones, made open beside the set: ratio, window, program and member shape.
    await readMail(w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, amount: '9', transferDate: await day(-3) }));
    const incompatible = (await list()).filter((t) => t.to?.amount === '9');
    await readMail(w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.bAir, transferDate: await day(-3) }));
    await readMail(w.hotel, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aHotel, transferDate: await day(-3) }));
    await readMail(w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, amount: '33', transferDate: await day(-8) }));
    l = await list();
    const odd = l.filter((t) => t.to !== null && !credits.some((c) => c.id === t.id));
    expect(odd).toHaveLength(4);
    expect(incompatible).toHaveLength(1);
    for (const o of odd) await refused(act(dep.id, { action: 'pair', partnerId: o.id }), `incompatible partner ${o.to!.amount}`);
    await refused(act(dep.id, { action: 'pair', partnerId: dep.id }), 'the transfer itself');
    await refused(act(dep.id, { action: 'pair', partnerId: 2 ** 30 }), 'a partner not offered');
    const chosen = await act(credits[1].id, { action: 'pair', partnerId: dep.id });
    expect(chosen.status).toBe(200);
    expect(chosen.body.data!.transfer).toMatchObject({ id: dep.id, state: 'complete', to: { date: credits[1].to!.date } });
    expect((await list()).find((t) => t.id === credits[0].id)).toMatchObject({ state: 'open' });
    await refused(act(dep.id, { action: 'pair', partnerId: credits[0].id }), 'a complete transfer');
    await refused(act(credits[0].id, { action: 'pair', partnerId: dep.id }), 'a complete partner');
    await clearTransfers();
    ({ dep, credits } = await ambiguous());
    expect((await act(credits[0].id, { action: 'dismiss' })).body).toEqual({ success: true, data: { transfer: null } });
    await refused(act(dep.id, { action: 'pair', partnerId: credits[0].id }), 'a dismissed partner');
    await clearTransfers();

    // A compatible partner that is not offered: with six compatible credits the departure is offered
    // the five newest, so the oldest is refused although every pairing rule holds.
    await readMails([
      [w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-9) })],
      ...await Promise.all([-8, -7, -6, -5, -4, -3].map(async (d) => [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(d) })] as [number, Record<string, unknown>])),
    ]);
    l = await list();
    const six = l.find((t) => t.from !== null)!;
    const oldestCredit = l.filter((t) => t.to !== null).at(-1)!;
    expect(six.partners).toHaveLength(5);
    expect(six.partners).not.toContain(oldestCredit.id);
    await refused(act(six.id, { action: 'pair', partnerId: oldestCredit.id }), 'a compatible partner not offered');
    await clearTransfers();

    // dismiss: leaves the list, is not paired, a re-forward of its mail is duplicate; a complete one is refused.
    const key = await mail(w.bank, 'i9-dismiss', -2);
    install({ 'i9-dismiss': xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-20) }) });
    await readStored(ENV);
    const [one] = await list();
    expect(one.overdue).toBe(true);
    expect((await act(one.id, { action: 'dismiss' })).body.data).toEqual({ transfer: null });
    expect(await list()).toEqual([]);
    await readMail(w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-19) }));
    expect((await list()).map((t) => t.state)).toEqual(['open']);
    await db.query('DELETE FROM loyalty_inbox_transfer_reads WHERE dedupe_key = $1', [key]);
    install({ 'i9-dismiss': xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-20) }) });
    await readStored(ENV);
    expect((await db.query('SELECT state FROM loyalty_inbox_transfer_reads WHERE dedupe_key = $1', [key])).rows[0].state).toBe('duplicate');
    const dismissedAnswer = await act(one.id, { action: 'dismiss' });
    expect([dismissedAnswer.status, dismissedAnswer.body.error?.code]).toEqual([404, 'NOT_FOUND']);
    await clearTransfers();
    const complete = await typed({ fromMembershipId: w.aBank, toMembershipId: w.aAir, amountOut: '44', initiatedOn: await day(-6), amountIn: '44', completedOn: await day(-5) });
    await refused(act(complete.body.data!.transfer!.id, { action: 'dismiss' }), 'dismissing a complete transfer');

    // remove: all typed is deleted; a mail side refuses.
    expect((await act(complete.body.data!.transfer!.id, { action: 'remove' })).body).toEqual({ success: true, data: { transfer: null } });
    expect(await list()).toEqual([]);
    await readMail(w.bank, xfer({ memberNumberSuffix: w.s.aBank, transferDate: await day(-3) }));
    await refused(act((await list())[0].id, { action: 'remove' }), 'removing a mail side');

    // Unknown is 404, a bad id 400 before anything else.
    const unknown = await act(2 ** 30, { action: 'dismiss' });
    expect([unknown.status, unknown.body.error?.code]).toEqual([404, 'NOT_FOUND']);
    for (const bad of ['0', '-1', '1.5', 'abc']) expect((await act(bad, { action: 'dismiss' })).status, bad).toBe(400);

    // One body for every refusal, holding no id, amount, name or date.
    expect(refusedBodies.size).toBe(1);
    const [body] = [...refusedBodies];
    expect(body).not.toMatch(/[0-9]/);
    for (const s of SECRETS) expect(body).not.toContain(s);
  }, 180_000);

  it('T42f-I10: both routes need a writing session, refuse malformed bodies, answer the response schema, survive races and echo nothing private', async () => {
    const w = await world();
    for (const file of ['transfers/route.ts', 'transfers/[id]/route.ts']) {
      const src = readFileSync(fileURLToPath(new URL(`./${file}`, import.meta.url)), 'utf8');
      const fn = src.slice(src.indexOf('export async function POST'));
      expect(fn.split('\n')[1].trim(), file).toBe('const caller = await callerOf(req);');
    }
    await readMail(w.bank, xfer({ memberNumberSuffix: w.s.aBank, transferDate: await day(-3) }));
    const [open] = await list();
    const create = { fromMembershipId: w.aBank, toMembershipId: w.aAir, amountOut: '44', initiatedOn: await day(-20) };
    const before = await state();
    for (const who of [null, readTok] as Who[]) {
      const a = await typed(create, who);
      const b = await act(open.id, { action: 'dismiss' }, who);
      expect([a.status, b.status]).toEqual(who === null ? [401, 401] : [403, 403]);
      if (who !== null) expect([a.body.error?.code, b.body.error?.code]).toEqual(['INSUFFICIENT_SCOPE', 'INSUFFICIENT_SCOPE']);
    }
    for (const bad of [{ action: 'merge' }, {}, { action: 'place', side: 'to' }, { action: 'pair', partnerId: String(open.id) }, { action: 'dismiss', extra: true },
      { action: 'place', side: 'middle', membershipId: w.aBank }, { action: 'remove', id: open.id }]) {
      expect((await act(open.id, bad)).status, JSON.stringify(bad)).toBe(400);
    }
    for (const bad of [{ ...create, fromMembershipId: String(w.aBank) }, { toMembershipId: w.aAir }, { ...create, extra: 1 }, { ...create, toMembershipId: w.aBank }]) {
      expect((await typed(bad)).status).toBe(400);
    }
    expect((await send((r) => exported<(r: NextRequest) => Promise<Response>>(createRoute, 'POST')(r), '/api/v1/loyalty/transfers', '', '{not json', owner, true)).status).toBe(400);
    expect(await state()).toBe(before);
    await clearTransfers();

    // Two simultaneous pairs of one departure with two different credits: one 200, one 400.
    await readMails([
      [w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-6) })],
      [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-5) })],
      [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-4) })],
    ]);
    let l = await list();
    let dep = l.find((t) => t.from !== null)!;
    let credits = l.filter((t) => t.to !== null);
    const raced = await Promise.all(credits.map((c) => act(dep.id, { action: 'pair', partnerId: c.id })));
    expect(raced.map((r) => r.status).sort()).toEqual([200, 400]);
    // The loser's refusal is the fixed body and names no id.
    expect(raced.find((r) => r.status === 400)!.text).not.toMatch(/[0-9]/);
    l = await list();
    expect(l.filter((t) => t.state === 'complete')).toHaveLength(1);
    expect(l.filter((t) => t.state === 'open')).toHaveLength(1);
    await clearTransfers();

    // Two simultaneous identical typed creates: one 201, one 400, one transfer.
    const twice = await Promise.all([typed(create), typed(create)]);
    expect(twice.map((r) => r.status).sort()).toEqual([201, 400]);
    expect(await list()).toHaveLength(1);
    await clearTransfers();

    // A pair racing the daily pairing: one complete transfer, no error from either.
    await readMails([
      [w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-6) })],
      [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-5) })],
      [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-4) })],
    ]);
    l = await list();
    dep = l.find((t) => t.from !== null)!;
    credits = l.filter((t) => t.to !== null);
    const [routed, paired] = await Promise.all([act(dep.id, { action: 'pair', partnerId: credits[0].id }), pairOpen()]);
    expect(routed.status).toBe(200);
    expect(typeof paired).toBe('number');
    expect((await list()).filter((t) => t.state === 'complete')).toHaveLength(1);
    await clearTransfers();

    // A typed create racing the read pass that records its matching mail: one departure side, nothing lost.
    const raceMark = `race${++seq}`;
    await mail(w.bank, raceMark, -1);
    install({ [raceMark]: xfer({ memberNumberSuffix: w.s.aBank, amount: '22', transferDate: await day(-20) }) });
    const [made] = await Promise.all([typed(create), readStored(ENV)]);
    expect([201, 400]).toContain(made.status);
    l = await list();
    expect(l).toHaveLength(1);
    expect(l[0].from).toMatchObject({ membershipId: w.aBank, source: 'email', amount: '22' });

    // Every answer parses or is an error body, and none holds anything private.
    for (const text of heard) {
      const parsed = JSON.parse(text) as { success: boolean };
      if (parsed.success) expect(LoyaltyTransferResponseSchema.safeParse(parsed).success).toBe(true);
      for (const s of SECRETS) expect(text).not.toContain(s);
      for (const word of ['member_number', 'memberNumber', 'Canary', 'reference', 'evidence']) expect(text).not.toContain(word);
    }
    for (const line of lines) for (const s of SECRETS) expect(line).not.toContain(s);
  }, 180_000);
});
