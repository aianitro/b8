// P8-42f — the transfer read through the real pass, store, loader and Postgres (I1–I6): which messages
// are read and in what order, the failure bounds and the lock, attribution and the counterpart's exact
// resolution, automatic pairing and every shape that must stay unpaired, ambiguity, duplicates and
// dismissals, the loader's order, cap, overdue boundary and partners, no write outside the two new
// tables, no data in a log line, and the daily step with its place in the daily job.
//
// TIER 2, collected by `vitest.integration.config.mts`. People sign in through the real passkey path
// (`../auth/secondUserTestKit.ts`); handlers are called directly with a `NextRequest`.
//
// THE READER IS A FAKE. `createTransferReader` in `@/lib/loyaltyReader` is mocked: each test installs a
// fake that answers by a marker line this suite writes into each fabricated message (the reader is
// given nothing but subject and text, so the marker is how the fake knows which message it reads).
// With no fake installed the mock answers `api_error` and counts the call. The other three readers are
// mocked to fail, so no step of the daily job can reach a real model. No test opens a socket.
//
// A TRANSFER IS READ ONLY THROUGH `loadTransfers()` OR A ROUTE'S ANSWER: its columns belong to the
// contract. A transfer row is deleted raw only where the spec allows it (a credit removed to end an
// ambiguity, and cleanup). Messages, read rows, memberships and programs are seeded raw.
//
// EVERYTHING IS FABRICATED: programs and people named `ZQ42F …`, sender domains on `.test`, member
// number suffixes generated here, references built here, point amounts that are a repeated digit of
// two digits, and dates as offsets from Postgres's CURRENT_DATE.
//
// CLEANUP IS OF THIS SUITE'S OWN ROWS, in foreign-key order: transfers first, then read rows, other
// loyalty rows, messages, memberships, aliases, programs, people, ledger canaries, then the auth tables.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash, randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { runDailyJob } from '@/lib/scheduler';
import * as transferRead from '@/lib/loyaltyTransferRead';
import * as transferStore from '@/lib/loyaltyTransferStore';
import { createTransferReader, type MailReader, type MailReaderInput, type MailReaderResult } from '@/lib/loyaltyReader';
import { LOYALTY_READ_MAX_PER_RUN, LoyaltyTransfersSchema, type LoyaltyTransfer, type LoyaltyTransfers } from '@b8/contracts/loyalty';
import { bootstrapOwner, cookie, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import * as createRoute from './transfers/route';
import * as actionRoute from './transfers/[id]/route';

// ─── Mocks ─────────────────────────────────────────────────────────────────────────────────────

const H = vi.hoisted(() => ({
  reader: null as null | { read(input: { subject: string | null; text: string }): Promise<unknown> },
  unexpected: 0,
  order: [] as string[],
  pairThrows: false,
  key: 'zq42f-key-canary-not-a-real-key',
}));

vi.mock('@/lib/loyaltyReader', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/loyaltyReader')>();
  const failing = () => ({ read: async () => ({ ok: false, code: 'api_error' }) });
  return {
    ...real,
    createMailReader: vi.fn(failing),
    createBookingReader: vi.fn(failing),
    createFlightReader: vi.fn(failing),
    createTransferReader: vi.fn(() => H.reader ?? { read: async () => { H.unexpected++; return { ok: false, code: 'api_error' }; } }),
  };
});
// The pairing the read pass calls can be made to throw (I6); every other export stays real.
vi.mock('@/lib/loyaltyTransferStore', async (o) => {
  const real = await o<typeof import('@/lib/loyaltyTransferStore')>();
  return {
    ...real,
    pairInside: vi.fn(async (c: Parameters<typeof real.pairInside>[0]) => {
      if (H.pairThrows) throw new Error(`zq42f pairing down ${H.key}`);
      return real.pairInside(c);
    }),
  };
});
// The daily job's other steps, so `runDailyJob` runs nothing that needs Plaid, mail or push. The flight
// and transfer steps record their turn and run for real; the others only record theirs.
vi.mock('@/lib/sync', async (o) => ({ ...(await o<object>()), runSync: vi.fn(async () => { H.order.push('sync'); return {}; }) }));
vi.mock('@/lib/dailyDigest', async (o) => ({ ...(await o<object>()), runDailyDigest: vi.fn(async () => { H.order.push('digest'); return false; }) }));
vi.mock('@/lib/webPush', async (o) => ({ ...(await o<object>()), sendWebPushIfDelivered: vi.fn(async () => {}) }));
vi.mock('@/lib/categorySuggester', async (o) => ({ ...(await o<object>()), suggestCategories: vi.fn(async () => {}) }));
vi.mock('@/lib/receiptCaptureStore', async (o) => ({ ...(await o<object>()), watchReceipts: vi.fn(async () => {}) }));
vi.mock('@/lib/unspentStore', async (o) => ({ ...(await o<object>()), recordCloses: vi.fn(async () => {}) }));
vi.mock('@/lib/yearEndSnapshots', async (o) => ({ ...(await o<object>()), writeYearEndSnapshot: vi.fn(async () => {}) }));
vi.mock('@/lib/netWorth', async (o) => ({ ...(await o<object>()), writeNetWorthSnapshot: vi.fn(async () => {}) }));
vi.mock('@/lib/giftStore', async (o) => ({ ...(await o<object>()), runGiftSweep: vi.fn(async () => {}) }));
vi.mock('@/lib/loyaltyInbox', async (o) => ({ ...(await o<object>()), runLoyaltyInboxDaily: vi.fn(async () => { H.order.push('inbox'); }) }));
vi.mock('@/lib/loyaltyInboxRead', async (o) => ({ ...(await o<object>()), runLoyaltyReadDaily: vi.fn(async () => { H.order.push('read'); }) }));
vi.mock('@/lib/loyaltyBookingRead', async (o) => ({ ...(await o<object>()), runLoyaltyBookingsDaily: vi.fn(async () => { H.order.push('bookings'); }) }));
vi.mock('@/lib/loyaltyChargeMatch', async (o) => ({ ...(await o<object>()), runLoyaltyChargeMatchDaily: vi.fn(async () => { H.order.push('charges'); }) }));
vi.mock('@/lib/loyaltyFlightRead', async (o) => {
  const real = await o<typeof import('@/lib/loyaltyFlightRead')>();
  return { ...real, runLoyaltyFlightsDaily: vi.fn(async () => { H.order.push('flights'); return real.runLoyaltyFlightsDaily(); }) };
});
vi.mock('@/lib/loyaltyTransferRead', async (o) => {
  const real = await o<typeof import('@/lib/loyaltyTransferRead')>();
  return { ...real, runLoyaltyTransfersDaily: vi.fn(async () => { H.order.push('transfers'); return real.runLoyaltyTransfersDaily(); }) };
});

// ─── The modules under test, reached as namespaces ─────────────────────────────────────────────

function exported<T>(mod: Record<string, unknown>, name: string): T {
  expect(typeof mod[name], `${name} is exported`).toBe('function');
  return mod[name] as T;
}
type Run = { outcome: string; read: number; recorded: number; unplaced: number; superseded: number; duplicate: number; none: number; noTransfer: number; discarded: number; failed: number; remaining: number; errorCode: string | null };
const readStored = (env: Record<string, string | undefined>) => exported<(e: Record<string, string | undefined>) => Promise<Run>>(transferRead, 'readStoredTransfers')(env);
const pairOpen = () => exported<() => Promise<number>>(transferRead, 'pairOpenTransfers')();
const purge = () => exported<() => Promise<number>>(transferRead, 'purgeExpiredTransferReads')();
const daily = () => exported<() => Promise<void>>(transferRead, 'runLoyaltyTransfersDaily')();
const loadTransfers = () => exported<() => Promise<LoyaltyTransfers>>(transferStore, 'loadTransfers')();
const createPOST = (req: NextRequest) => exported<(r: NextRequest) => Promise<Response>>(createRoute, 'POST')(req);
const actionPOST = (req: NextRequest, id: string) =>
  exported<(r: NextRequest, c: { params: Promise<{ id: string }> }) => Promise<Response>>(actionRoute, 'POST')(req, { params: Promise.resolve({ id }) });

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const KEY = H.key;
const ENV = { ANTHROPIC_API_KEY: KEY };
const ENV_NAMES = ['ANTHROPIC_API_KEY', 'ANTHROPIC_BASE_URL', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_PROFILE', 'LOYALTY_READ_TIMEOUT_SECONDS'];
let savedEnv: Record<string, string | undefined> = {};

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const day = async (n = 0) => (await db.query<{ d: string }>('SELECT (CURRENT_DATE + $1::int)::text AS d', [n])).rows[0].d;
const count = async (sql: string, values: unknown[] = []) => Number((await db.query<{ n: string }>(sql, values)).rows[0].n);
const OURS = `SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42F%'`;
const OUR_MEMBERSHIPS = `SELECT id FROM loyalty_memberships WHERE program_id IN (${OURS})`;

/** Every value a log line, a payload or a column must never hold, collected as the tests make them. */
const SECRETS = new Set<string>([KEY]);

async function clearTransfers(): Promise<void> {
  await db.query(`DELETE FROM loyalty_transfers WHERE out_program_id IN (${OURS}) OR in_program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_inbox_transfer_reads WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_inbox_messages WHERE program_id IN (${OURS})`);
}

async function clearWorld(): Promise<void> {
  await clearTransfers();
  await db.query(`DELETE FROM loyalty_inbox_flight_reads WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_inbox_booking_reads WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_inbox_reads WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_inbox_not_mine WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_segments WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_stays WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_instruments WHERE membership_id IN (${OUR_MEMBERSHIPS})`);
  await db.query(`DELETE FROM loyalty_observations WHERE membership_id IN (${OUR_MEMBERSHIPS})`);
  await db.query(`DELETE FROM loyalty_memberships WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_program_aliases WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_programs WHERE name LIKE 'ZQ42F%'`);
  await db.query(`DELETE FROM household_members WHERE display_name LIKE 'ZQ42F%'`);
  await db.query(`DELETE FROM transactions WHERE account_id LIKE 'ZQ42F%'`);
  await db.query(`DELETE FROM accounts WHERE id LIKE 'ZQ42F%'`);
}

const program = async (name: string, kind = 'airline') =>
  (await db.query<{ id: number }>(`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ($1, $2, 'points') RETURNING id`, [name, kind])).rows[0].id;
const person = async (name: string) => {
  SECRETS.add(name);
  return (await db.query<{ id: number }>('INSERT INTO household_members (display_name) VALUES ($1) RETURNING id', [name])).rows[0].id;
};
const membership = async (memberId: number, programId: number, number: string | null) =>
  (await db.query<{ id: number }>('INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES ($1, $2, $3) RETURNING id', [memberId, programId, number])).rows[0].id;

const SUFFIX_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ2479';
const usedSuffixes = new Set<string>();
/** A fresh member-number suffix of four capital letters and digits, made up here. */
function suffix(): string {
  for (;;) {
    const s = Array.from({ length: 4 }, () => SUFFIX_CHARS[randomInt(SUFFIX_CHARS.length)]).join('');
    if (!usedSuffixes.has(s)) { usedSuffixes.add(s); SECRETS.add(s); return s; }
  }
}
let refSeq = 0;
/** A fresh fabricated reference. */
const reference = () => { refSeq++; const r = `ZQ42FREF${String.fromCharCode(65 + (refSeq % 26))}${refSeq}`; SECRETS.add(r); return r; };

/** Two people; each holds the bank program and the airline; the hotel program is held by nobody. */
async function world() {
  const bank = await program('ZQ42F Bank Points', 'card_currency');
  const air = await program('ZQ42F Air', 'airline');
  const hotel = await program('ZQ42F Hotels', 'hotel');
  const ana = await person('ZQ42F Ana');
  const ben = await person('ZQ42F Ben');
  const s = { aBank: suffix(), aAir: suffix(), bBank: suffix(), bAir: suffix() };
  return {
    bank, air, hotel, ana, ben, s,
    aBank: await membership(ana, bank, `ZQ42F-${s.aBank}`), aAir: await membership(ana, air, `ZQ42F-${s.aAir}`),
    bBank: await membership(ben, bank, `ZQ42F-${s.bBank}`), bAir: await membership(ben, air, `ZQ42F-${s.bAir}`),
  };
}

let seq = 0;
/** Stores one fabricated message for `programId`, received `day` days from today; its text carries the marker. */
async function mail(programId: number, mark: string, opts: { day?: number; memberId?: number | null; oversize?: boolean } = {}): Promise<string> {
  seq++;
  const key = sha(`zq42f-transfer-${mark}-${seq}`);
  SECRETS.add(key);
  const raw = opts.oversize ? null : Buffer.from([
    'From: ZQ42F Points <points@zq42f-points.test>',
    'To: inbox@example.com',
    `Subject: ZQ42F transfer ${mark}`,
    `Message-ID: <${mark}.${seq}@zq42f-points.test>`,
    'Content-Type: text/plain; charset=utf-8',
    '',
    `ZQ42F-MAIL-TEXT your points moved. ZQ42F-CASE ${mark}`,
    '',
  ].join('\r\n'), 'utf8');
  const memberId = opts.memberId ?? null;
  await db.query(
    `INSERT INTO loyalty_inbox_messages (dedupe_key, received_on, program_id, sender_domain, origin, attribution, member_id, raw_mail, oversize)
     VALUES ($1, CURRENT_DATE + $2::int, $3, 'zq42f-points.test', 'direct', $4, $5, $6, $7)`,
    [key, opts.day ?? -1, programId, memberId === null ? 'none_found' : 'matched', memberId, raw, raw === null]
  );
  return key;
}

const markOf = (input: { text: string }) => /ZQ42F-CASE (\S+)/.exec(input.text)?.[1] ?? null;
type Answer = unknown | ((input: MailReaderInput) => MailReaderResult | Promise<MailReaderResult>);
/** Installs a fake answering each marker from `answers`; returns the markers in the order read. */
function install(answers: Record<string, Answer>): string[] {
  const order: string[] = [];
  const reader: MailReader = {
    read: async (input) => {
      const mark = markOf(input);
      order.push(mark ?? '?');
      const a = mark === null ? undefined : answers[mark];
      if (a === undefined) return { ok: false, code: 'api_error' };
      return typeof a === 'function' ? (a as (i: MailReaderInput) => MailReaderResult)(input) : { ok: true, reading: a };
    },
  };
  H.reader = reader;
  return order;
}

/** A transfer answer in the closed shape; each case overrides what it is about. */
const xfer = (over: Record<string, unknown> = {}) => ({
  kind: 'transfer_out', programName: null, memberNumberSuffix: null, counterpartName: null, amount: '44', transferDate: null, reference: null, ...over,
});
const run = (): Promise<Run> => readStored(ENV);
const readRow = async (key: string) => (await db.query(
  'SELECT state, kind, reason, suffix, attempts, last_error_code, program_check FROM loyalty_inbox_transfer_reads WHERE dedupe_key = $1', [key]
)).rows[0];
const list = async () => (await loadTransfers()).transfers;
const opens = (l: LoyaltyTransfer[]) => l.filter((t) => t.state === 'open');
const completes = (l: LoyaltyTransfer[]) => l.filter((t) => t.state === 'complete');

/**
 * Stores the given mails, answers each with its object, runs the read once (which pairs at its end),
 * and returns the listed transfers. Each mail is `[program, answer, options]`.
 */
async function readMails(mails: [number, Record<string, unknown>, { day?: number; memberId?: number | null }?][]): Promise<LoyaltyTransfer[]> {
  const answers: Record<string, Answer> = {};
  for (const [programId, a, opts] of mails) {
    seq++;
    const mark = `m${seq}`;
    await mail(programId, mark, opts ?? {});
    answers[mark] = a;
  }
  install(answers);
  await run();
  return list();
}

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

const ORIGIN = 'http://localhost:3000';
const bodies: string[] = [];
async function answerOf(res: Response | Promise<Response>) {
  const r = await res;
  const text = await r.text();
  bodies.push(text);
  let body: { success?: boolean; data?: { transfer?: LoyaltyTransfer | null }; error?: { code: string; message: string } } = {};
  try { body = JSON.parse(text); } catch { /* not JSON */ }
  return { status: r.status, text, body };
}
const post = (path: string, who: EnrolledUser, body: unknown) =>
  new NextRequest(`${ORIGIN}${path}`, { method: 'POST', headers: { host: 'localhost:3000', 'content-type': 'application/json', ...cookie(who.token) }, body: JSON.stringify(body) });
const typed = (body: unknown) => answerOf(createPOST(post('/api/v1/loyalty/transfers', owner, body)));
const act = (id: number, body: unknown) => answerOf(actionPOST(post(`/api/v1/loyalty/transfers/${id}`, owner, body), String(id)));

/** Every console line of the whole file, for the privacy checks. */
const lines: string[] = [];
let owner: EnrolledUser;

beforeAll(async () => {
  const capture = (...args: unknown[]) => { lines.push(args.map(String).join(' ')); };
  for (const m of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(capture);
  savedEnv = Object.fromEntries(ENV_NAMES.map((n) => [n, process.env[n]]));
  await clearWorld();
  await resetAuth();
  owner = await bootstrapOwner();
}, 60_000);

beforeEach(async () => {
  H.reader = null;
  H.unexpected = 0;
  H.order.length = 0;
  H.pairThrows = false;
  vi.mocked(createTransferReader).mockClear();
  for (const n of ENV_NAMES) delete process.env[n];
  await clearWorld();
});

afterAll(async () => {
  H.reader = null;
  await clearWorld();
  await resetAuth();
  for (const n of ENV_NAMES) {
    if (savedEnv[n] === undefined) delete process.env[n];
    else process.env[n] = savedEnv[n];
  }
  vi.restoreAllMocks();
});

describe('point transfers from mail (P8-42f)', () => {
  it('T42f-I1: only card-currency, airline and hotel mail with bytes is read, oldest first and bounded; failures retry to a bound and stop the run; one run at a time; the purge reaches read rows only', async () => {
    const w = await world();
    const car = await program('ZQ42F Cars', 'car');
    const other = await program('ZQ42F Other', 'other');

    // A stored backlog of two more than one run reads, over the three kinds, oldest first; programs of
    // kind car and other, and a message with no bytes, are older still and never asked about.
    const backlog: string[] = [];
    const keys: string[] = [];
    const answers: Record<string, Answer> = {};
    const kinds = [w.bank, w.air, w.hotel];
    for (let k = 0; k < LOYALTY_READ_MAX_PER_RUN + 2; k++) {
      const mark = `i1-b${k}`;
      keys.push(await mail(kinds[k % 3], mark, { day: -50 + k }));
      backlog.push(mark);
      answers[mark] = xfer({ kind: 'none' });
    }
    await mail(car, 'i1-car', { day: -59 });
    await mail(other, 'i1-other', { day: -58 });
    await mail(w.air, 'i1-nobytes', { day: -57, oversize: true });
    // A message the flight read already read is still a candidate here.
    await db.query(`INSERT INTO loyalty_inbox_flight_reads (dedupe_key, program_id, received_on, state, attempts, kind, program_check, read_on, resolved_on)
                    VALUES ($1, $2, CURRENT_DATE - 49, 'none', 1, 'none', 'not_stated', CURRENT_DATE, CURRENT_DATE)`, [keys[1], w.air]);
    const order = install(answers);
    expect(await run()).toMatchObject({ outcome: 'ok', read: LOYALTY_READ_MAX_PER_RUN, none: LOYALTY_READ_MAX_PER_RUN, remaining: 2, failed: 0 });
    expect(order).toEqual(backlog.slice(0, LOYALTY_READ_MAX_PER_RUN));
    expect(await run()).toMatchObject({ outcome: 'ok', read: 2, remaining: 0 });
    expect(order).toEqual(backlog);
    expect(await run()).toMatchObject({ read: 0, remaining: 0 });
    expect(await count(`SELECT count(*) AS n FROM loyalty_inbox_transfer_reads WHERE program_id IN ($1, $2)`, [car, other])).toBe(0);
    expect((await readRow(keys[1])).state).toBe('none');
    expect(H.unexpected).toBe(0);
    await clearTransfers();

    // A usable departure and a usable credit each become one open transfer (nothing ties them).
    expect(await readMails([
      [w.bank, xfer({ memberNumberSuffix: w.s.aBank, transferDate: await day(-2) })],
      [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, amount: '22', transferDate: await day(-1) })],
    ])).toMatchObject([
      { state: 'open', from: null, to: { programId: w.air, membershipId: w.aAir, amount: '22', source: 'email' } },
      { state: 'open', from: { programId: w.bank, membershipId: w.aBank, amount: '44', source: 'email' }, to: null },
    ]);
    await clearTransfers();

    // None, an unusable amount, a date outside the window, and a non-JSON answer store no transfer.
    const kNone = await mail(w.bank, 'i1-none');
    const kAmount = await mail(w.bank, 'i1-amount');
    const kWindow = await mail(w.bank, 'i1-window');
    const kBad = await mail(w.bank, 'i1-bad');
    install({
      'i1-none': xfer({ kind: 'none' }),
      'i1-amount': xfer({ amount: ['4', '4'.repeat(3)].join(',') }),
      'i1-window': xfer({ transferDate: await day(-70) }),
      'i1-bad': () => ({ ok: false, code: 'bad_output' }),
    });
    const states: unknown[] = [];
    for (let i = 0; i < 4; i++) {
      await run();
      const row = await readRow(kBad);
      states.push([row.state, row.attempts]);
    }
    expect(states).toEqual([['retry', 1], ['retry', 2], ['failed', 3], ['failed', 3]]);
    expect(await readRow(kNone)).toMatchObject({ state: 'none', kind: 'none' });
    expect(await readRow(kAmount)).toMatchObject({ state: 'no_transfer', kind: 'transfer_out' });
    expect(await readRow(kWindow)).toMatchObject({ state: 'no_transfer', kind: 'transfer_out' });
    expect(await list()).toEqual([]);
    await clearTransfers();

    // No key: disabled, nothing read, built or counted, yet the pairing runs. A departure with two
    // compatible credits is ambiguous; with one credit's row gone, a disabled run merges the rest.
    const trio = await readMails([
      [w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-3) })],
      [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-2) })],
      [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-1) })],
    ]);
    expect(opens(trio)).toHaveLength(3);
    await db.query('DELETE FROM loyalty_transfers WHERE id = $1', [trio.find((t) => t.to !== null)!.id]);
    vi.mocked(createTransferReader).mockClear();
    const calls = install({});
    await mail(w.bank, 'i1-off');
    for (const env of [{}, { ANTHROPIC_API_KEY: '' }, { ANTHROPIC_API_KEY: '  ' }]) {
      expect(await readStored(env)).toEqual({
        outcome: 'disabled', read: 0, recorded: 0, unplaced: 0, superseded: 0, duplicate: 0, none: 0, noTransfer: 0, discarded: 0, failed: 0, remaining: 0, errorCode: null,
      });
    }
    expect(calls).toEqual([]);
    expect(vi.mocked(createTransferReader)).not.toHaveBeenCalled();
    expect(await count(`SELECT count(*) AS n FROM loyalty_inbox_transfer_reads WHERE program_id IN (${OURS})`)).toBe(3);
    expect(completes(await list())).toHaveLength(1);
    await clearTransfers();

    // The attempt row exists, committed, while the reader runs; a settled message is never read again.
    const seen: unknown[] = [];
    const k = await mail(w.bank, 'i1-seen');
    install({
      'i1-seen': async () => {
        seen.push((await db.query('SELECT state, attempts, last_error_code FROM loyalty_inbox_transfer_reads WHERE dedupe_key = $1', [k])).rows[0]);
        return { ok: true, reading: xfer({ kind: 'none' }) };
      },
    });
    await run();
    expect(seen).toEqual([{ state: 'retry', attempts: 1, last_error_code: 'api_error' }]);
    const again = install({ 'i1-seen': xfer() });
    expect(await run()).toMatchObject({ read: 0 });
    expect(again).toEqual([]);
    await clearTransfers();

    // A throwing fake is api_error; refused is terminal at once.
    const kThrow = await mail(w.bank, 'i1-throw', { day: -3 });
    const kRefused = await mail(w.bank, 'i1-refused', { day: -2 });
    H.reader = { read: async (input) => (markOf(input) === 'i1-throw' ? Promise.reject(new Error(`zq42f reader blew up ${KEY}`)) : { ok: false, code: 'refused' }) };
    await run();
    expect(await readRow(kThrow)).toMatchObject({ state: 'retry', attempts: 1, last_error_code: 'api_error' });
    expect(await readRow(kRefused)).toMatchObject({ state: 'failed', attempts: 1, last_error_code: 'refused' });
    await clearTransfers();

    // A rate limit stops the run at once; three transport failures in a row stop it too.
    const rl = [await mail(w.bank, 'i1-rl-1', { day: -3 }), await mail(w.bank, 'i1-rl-2', { day: -2 })];
    install({ 'i1-rl-1': () => ({ ok: false, code: 'rate_limited' }), 'i1-rl-2': xfer({ kind: 'none' }) });
    expect(await run()).toMatchObject({ outcome: 'error', errorCode: 'rate_limited', failed: 1 });
    expect(await readRow(rl[1])).toBeUndefined();
    await clearTransfers();
    const tr = [await mail(w.bank, 'i1-tr-1', { day: -5 }), await mail(w.bank, 'i1-tr-2', { day: -4 }), await mail(w.bank, 'i1-tr-3', { day: -3 }), await mail(w.bank, 'i1-tr-4', { day: -2 })];
    install({ 'i1-tr-1': () => ({ ok: false, code: 'timeout' }), 'i1-tr-2': () => ({ ok: false, code: 'timeout' }), 'i1-tr-3': () => ({ ok: false, code: 'timeout' }), 'i1-tr-4': xfer({ kind: 'none' }) });
    expect(await run()).toMatchObject({ outcome: 'error', errorCode: 'timeout', failed: 3 });
    expect(await readRow(tr[3])).toBeUndefined();
    await clearTransfers();

    // Two overlapping runs: one reads, the other is already_running and writes nothing.
    const kGate = await mail(w.bank, 'i1-gate');
    let open!: () => void;
    let entered!: () => void;
    const gate = new Promise<void>((r) => { open = r; });
    const inside = new Promise<void>((r) => { entered = r; });
    install({ 'i1-gate': async () => { entered(); await gate; return { ok: true, reading: xfer({ kind: 'none' }) }; } });
    const first = run();
    await inside;
    const readsBefore = await count(`SELECT count(*) AS n FROM loyalty_inbox_transfer_reads WHERE program_id IN (${OURS})`);
    expect(await run()).toMatchObject({ outcome: 'already_running', read: 0 });
    expect(await count(`SELECT count(*) AS n FROM loyalty_inbox_transfer_reads WHERE program_id IN (${OURS})`)).toBe(readsBefore);
    open();
    expect(await first).toMatchObject({ outcome: 'ok', read: 1 });
    expect((await readRow(kGate)).state).toBe('none');
    await clearTransfers();

    // Retention: exactly the retention age is kept, one day older is deleted; a transfer survives
    // the purge of the read row that recorded it, however old that row is.
    const kept = sha('zq42f-kept');
    const gone = sha('zq42f-gone');
    const ins = (key: string, days: number) => db.query(
      `INSERT INTO loyalty_inbox_transfer_reads (dedupe_key, program_id, received_on, state, attempts, kind, program_check, read_on, resolved_on)
       VALUES ($1, $2, CURRENT_DATE - $3::int, 'none', 1, 'none', 'not_stated', CURRENT_DATE, CURRENT_DATE)`, [key, w.bank, days]);
    await ins(kept, 400);
    await ins(gone, 401);
    const recorded = await readMails([[w.bank, xfer({ memberNumberSuffix: w.s.aBank })]]);
    expect(recorded).toHaveLength(1);
    await db.query(`UPDATE loyalty_inbox_transfer_reads SET received_on = CURRENT_DATE - 401 WHERE state = 'recorded' AND program_id = $1`, [w.bank]);
    expect(await purge()).toBe(2);
    expect((await db.query(`SELECT dedupe_key FROM loyalty_inbox_transfer_reads WHERE program_id = $1`, [w.bank])).rows.map((r) => r.dedupe_key)).toEqual([kept]);
    expect(await list()).toEqual(recorded);
  }, 120_000);

  it('T42f-I2: attribution places only what nothing contradicts and records the rest unplaced; the counterpart resolves exactly or not at all, and its text is stored nowhere', async () => {
    const w = await world();
    const notMine = suffix();
    const nobody = suffix();
    await db.query('INSERT INTO loyalty_inbox_not_mine (program_id, suffix) VALUES ($1, $2)', [w.bank, notMine]);
    // An ambiguous suffix: two memberships of the hotel program whose numbers end the same way.
    const twin = suffix();
    await membership(w.ana, w.hotel, `ZQ42F-A-${twin}`);
    await membership(w.ben, w.hotel, `ZQ42F-B-${twin}`);

    const kPlaced = await mail(w.bank, 'i2-placed');
    const kForward = await mail(w.bank, 'i2-forward', { memberId: w.ana });
    const kNotMine = await mail(w.bank, 'i2-notmine');
    const kNobody = await mail(w.bank, 'i2-nobody');
    const kAmbiguous = await mail(w.hotel, 'i2-ambiguous');
    const kMismatch = await mail(w.bank, 'i2-mismatch');
    install({
      'i2-placed': xfer({ memberNumberSuffix: `•••• ${w.s.aBank}`, transferDate: await day(-6) }),
      'i2-forward': xfer({ transferDate: await day(-5) }),
      'i2-notmine': xfer({ memberNumberSuffix: notMine, transferDate: await day(-4) }),
      'i2-nobody': xfer({ memberNumberSuffix: nobody, transferDate: await day(-3) }),
      'i2-ambiguous': xfer({ memberNumberSuffix: twin, transferDate: await day(-2) }),
      'i2-mismatch': xfer({ programName: 'ZQ42F Someone Else', memberNumberSuffix: w.s.aBank, transferDate: await day(-1) }),
    });
    expect(await run()).toMatchObject({ read: 6, recorded: 2, unplaced: 3, discarded: 1 });
    expect(await readRow(kPlaced)).toMatchObject({ state: 'recorded', suffix: w.s.aBank, reason: null });
    expect(await readRow(kForward)).toMatchObject({ state: 'recorded', suffix: null });
    expect(await readRow(kNotMine)).toMatchObject({ state: 'not_mine_known', suffix: notMine });
    expect(await readRow(kNobody)).toMatchObject({ state: 'unplaced', reason: 'unmatched_suffix' });
    expect(await readRow(kAmbiguous)).toMatchObject({ state: 'unplaced', reason: 'ambiguous_suffix' });
    expect(await readRow(kMismatch)).toMatchObject({ state: 'unplaced', reason: 'program_mismatch', program_check: 'mismatch' });
    const l = await list();
    expect(l).toHaveLength(5);
    expect(l.map((t) => t.from?.membershipId)).toEqual([null, null, null, w.aBank, w.aBank]);
    expect(l.every((t) => t.partners.length === 0)).toBe(true);
    await clearTransfers();

    // The counterpart, observed through pairing: a credit that names nothing pairs with a departure
    // only when the departure's counterpart resolved to the credit's program.
    await db.query(`INSERT INTO loyalty_program_aliases (program_id, alias) VALUES ($1, 'zq42f wings')`, [w.air]);
    const twinProgram = await program('ZQ42F Twin', 'airline');
    await db.query(`INSERT INTO loyalty_program_aliases (program_id, alias) VALUES ($1, 'zq42f twin')`, [w.hotel]);
    expect(twinProgram).toBeGreaterThan(0);
    const CANARY = 'ZQ42F Counterpart Canary';
    SECRETS.add(CANARY);
    const cases: [string, string, boolean][] = [
      ['by name', 'ZQ42F Air', true], ['by alias', 'ZQ42F Wings', true], ['by name, spaced and cased', '  zq42f   AIR ', true],
      ['naming no program', 'ZQ42F Nowhere', false], ['naming two programs', 'ZQ42F Twin', false], ['one letter off', 'ZQ42F Aor', false],
      ['a canary', CANARY, false], ['its own program', 'ZQ42F Bank Points', false],
    ];
    for (const [what, counterpartName, pairs] of cases) {
      const got = await readMails([
        [w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName, transferDate: await day(-2) })],
        [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-1) })],
      ]);
      expect(completes(got).length, what).toBe(pairs ? 1 : 0);
      expect(opens(got).length, what).toBe(pairs ? 0 : 2);
      if (what === 'a canary') {
        const rows = (await db.query(`SELECT row_to_json(x)::text AS t FROM loyalty_transfers x WHERE out_program_id IN (${OURS}) OR in_program_id IN (${OURS})
                                      UNION ALL SELECT row_to_json(y)::text FROM loyalty_inbox_transfer_reads y WHERE program_id IN (${OURS})`)).rows;
        expect(rows.length).toBeGreaterThanOrEqual(4);
        for (const r of rows) expect(r.t.toLowerCase()).not.toContain('canary');
        expect(JSON.stringify(await loadTransfers()).toLowerCase()).not.toContain('canary');
      }
      await clearTransfers();
    }
    for (const line of lines) expect(line).not.toContain(CANARY);
  }, 120_000);

  it('T42f-I3: a departure and a credit pair only when compatible and each the other\'s only partner; every other shape stays open; duplicates and dismissals never add a side', async () => {
    const w = await world();
    const pairOf = async (out: Record<string, unknown>, inn: Record<string, unknown>, opts: { creditFirst?: boolean; inProgram?: number } = {}) => {
      const dep: [number, Record<string, unknown>, { day: number }] = [w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-5), ...out }), { day: opts.creditFirst ? -1 : -3 }];
      const cred: [number, Record<string, unknown>, { day: number }] = [opts.inProgram ?? w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, counterpartName: 'ZQ42F Bank Points', transferDate: await day(-4), ...inn }), { day: opts.creditFirst ? -3 : -1 }];
      const got = await readMails([dep, cred]);
      await clearTransfers();
      return got;
    };

    // Compatible pairs become one complete transfer with both sides, whichever mail came first.
    for (const [what, got] of [
      ['the baseline', await pairOf({}, {})],
      ['credit read first', await pairOf({}, {}, { creditFirst: true })],
      ['a bonus within the bound', await pairOf({ amount: '11' }, { amount: '44' })],
    ] as [string, LoyaltyTransfer[]][]) {
      expect(got, what).toHaveLength(1);
      expect(got[0], what).toMatchObject({ state: 'complete', overdue: false, partners: [], canRemove: false, from: { programId: w.bank, membershipId: w.aBank, source: 'email' }, to: { programId: w.air, membershipId: w.aAir, source: 'email' } });
    }
    const refA = reference();
    expect(completes(await pairOf({ reference: refA }, { reference: refA.toLowerCase() }))).toHaveLength(1);

    // Each negative shape differs from the baseline in one respect and leaves two open transfers.
    const refB = reference();
    const refC = reference();
    const negatives: [string, LoyaltyTransfer[]][] = [
      ['out five times in', await pairOf({ amount: '55' }, { amount: '11' })],
      ['in five times out', await pairOf({ amount: '11' }, { amount: '55' })],
      ['credit thirty-one days later', await pairOf({ transferDate: await day(-35) }, { transferDate: await day(-4) })],
      ['credit two days early', await pairOf({ transferDate: await day(-4) }, { transferDate: await day(-6) })],
      ['two household members', await pairOf({}, { memberNumberSuffix: w.s.bAir })],
      ['an unplaced credit', await pairOf({}, { memberNumberSuffix: suffix() })],
      ['one program', await pairOf({}, { memberNumberSuffix: w.s.aBank, counterpartName: null }, { inProgram: w.bank })],
      ['a third program named', await pairOf({ counterpartName: 'ZQ42F Hotels' }, { counterpartName: null })],
      ['two different references', await pairOf({ reference: refB }, { reference: refC })],
      ['neither counterpart resolved', await pairOf({ counterpartName: null }, { counterpartName: null })],
    ];
    for (const [what, got] of negatives) {
      expect(got.length, what).toBe(2);
      expect(opens(got).length, what).toBe(2);
    }

    // Ambiguity: one departure and two compatible credits stay three open transfers, each offered.
    const three = await readMails([
      [w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-5) })],
      [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-4) })],
      [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-3) })],
    ]);
    expect(opens(three)).toHaveLength(3);
    const dep = three.find((t) => t.from !== null)!;
    const credits = three.filter((t) => t.to !== null);
    expect(dep.partners).toEqual(credits.map((t) => t.id));
    expect(await pairOpen()).toBe(0);
    // Dismissing one credit through the route ends the ambiguity; the pairing merges the rest.
    expect((await act(credits[0].id, { action: 'dismiss' })).status).toBe(200);
    expect(await pairOpen()).toBe(1);
    let after = await list();
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id: dep.id, state: 'complete', to: { date: credits[1].to!.date } });
    // Idempotent, and a complete transfer is final: a later compatible credit stays open beside it.
    const snapshot = JSON.stringify(after);
    expect(await pairOpen()).toBe(0);
    expect(JSON.stringify(await list())).toBe(snapshot);
    after = await readMails([[w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, counterpartName: 'ZQ42F Bank Points', transferDate: await day(-2) })]]);
    expect(after).toHaveLength(2);
    expect(after.find((t) => t.state === 'complete')).toEqual(JSON.parse(snapshot)[0]);
    await clearTransfers();

    // Two departures with one credit: three open transfers.
    const twoDeps = await readMails([
      [w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-6) })],
      [w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', amount: '22', transferDate: await day(-5) })],
      [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-4) })],
    ]);
    expect(opens(twoDeps)).toHaveLength(3);
    // Raw deletion of one departure's row, then two simultaneous pairings: exactly one merge.
    await db.query('DELETE FROM loyalty_transfers WHERE id = $1', [twoDeps.find((t) => t.from?.amount === '22')!.id]);
    const merged = await Promise.all([pairOpen(), pairOpen()]);
    expect(merged[0] + merged[1]).toBe(1);
    after = await list();
    expect(after).toHaveLength(1);
    expect(after[0].state).toBe('complete');
    await clearTransfers();

    // Duplicate forwards settle `duplicate` and add no side, a dismissed transfer included.
    const ref = reference();
    const kFirst = await mail(w.bank, 'i3-first', { day: -3 });
    install({ 'i3-first': xfer({ memberNumberSuffix: w.s.aBank, reference: ref, transferDate: await day(-3) }) });
    await run();
    const [only] = await list();
    // The same message read again (its read row gone), and once answering the other direction.
    await db.query('DELETE FROM loyalty_inbox_transfer_reads WHERE dedupe_key = $1', [kFirst]);
    install({ 'i3-first': xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aBank, transferDate: await day(-3) }) });
    await run();
    expect(await readRow(kFirst)).toMatchObject({ state: 'duplicate' });
    // A copy printing the same reference; then dismissed, and a copy with no reference but the same
    // member, date and amount as a second transfer.
    const kCopy = await mail(w.bank, 'i3-copy', { day: -2 });
    install({ 'i3-copy': xfer({ memberNumberSuffix: w.s.aBank, reference: ref, amount: '22', transferDate: await day(-2) }) });
    await run();
    expect(await readRow(kCopy)).toMatchObject({ state: 'duplicate' });
    expect(await list()).toEqual([only]);
    expect((await act(only.id, { action: 'dismiss' })).body.data).toEqual({ transfer: null });
    const kAfter = await mail(w.bank, 'i3-after', { day: -1 });
    install({ 'i3-after': xfer({ memberNumberSuffix: w.s.aBank, reference: ref, transferDate: await day(-3) }) });
    await run();
    expect(await readRow(kAfter)).toMatchObject({ state: 'duplicate' });
    const kPlain = await mail(w.bank, 'i3-plain', { day: -2 });
    install({ 'i3-plain': xfer({ memberNumberSuffix: w.s.aBank, amount: '22', transferDate: await day(-2) }) });
    await run();
    const [plain] = await list();
    const kPlainCopy = await mail(w.bank, 'i3-plain-copy', { day: -1 });
    install({ 'i3-plain-copy': xfer({ memberNumberSuffix: w.s.aBank, amount: '22', transferDate: await day(-2) }) });
    await run();
    expect(await readRow(kPlainCopy)).toMatchObject({ state: 'duplicate' });
    expect((await act(plain.id, { action: 'dismiss' })).status).toBe(200);
    const kPlainLate = await mail(w.bank, 'i3-plain-late', { day: 0 });
    install({ 'i3-plain-late': xfer({ memberNumberSuffix: w.s.aBank, amount: '22', transferDate: await day(-2) }) });
    await run();
    expect(await readRow(kPlainLate)).toMatchObject({ state: 'duplicate' });
    expect(await list()).toEqual([]);
    expect(kPlain).not.toBe(kPlainCopy);
  }, 180_000);

  it('T42f-I4: the loader lists open before complete, newest first, capped at fifty; overdue is strictly past ten days; partners are compatible open entries of the payload; nothing private leaves', async () => {
    const w = await world();
    // The overdue boundary, through printed dates.
    const got = await readMails([
      [w.bank, xfer({ memberNumberSuffix: w.s.aBank, transferDate: await day(-10) }), { day: 0 }],
      [w.bank, xfer({ memberNumberSuffix: w.s.bBank, transferDate: await day(-11) }), { day: 0 }],
      [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-11) }), { day: 0 }],
    ]);
    expect(got.map((t) => [t.from?.date ?? t.to?.date, t.overdue])).toEqual([
      [await day(-10), false], [await day(-11), true], [await day(-11), true],
    ]);
    expect(got[1].id).toBeGreaterThan(got[2].id);
    await clearTransfers();
    // Overdue sides that pair are complete and no longer flagged; a complete transfer of old sides never is.
    const late = await readMails([
      [w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-40) }), { day: -38 }],
      [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.bAir, transferDate: await day(-20) }), { day: -19 }],
    ]);
    expect(late.every((t) => t.overdue)).toBe(true);
    const credit = late.find((t) => t.to !== null)!;
    // Placed on a membership of the departure's holder by a person, the credit pairs and the flag goes.
    // (It was recorded on Ben's membership, so it is unplaced first: the raw update stands for a
    // person's correction that no route offers for a placed side.)
    await db.query('UPDATE loyalty_transfers SET in_membership_id = NULL WHERE id = $1', [credit.id]);
    expect((await act(credit.id, { action: 'place', side: 'to', membershipId: w.aAir })).status).toBe(200);
    const paired = await list();
    expect(paired).toHaveLength(1);
    expect(paired[0]).toMatchObject({ state: 'complete', overdue: false });
    // A dismissed transfer is never listed, so never flagged.
    const old = await readMails([[w.hotel, xfer({ memberNumberSuffix: suffix(), transferDate: await day(-30) }), { day: -29 }]]);
    const oldOpen = old.find((t) => t.state === 'open')!;
    expect(oldOpen.overdue).toBe(true);
    await act(oldOpen.id, { action: 'dismiss' });
    expect((await list()).map((t) => t.id)).toEqual([paired[0].id]);
    await clearTransfers();

    // Partners: a departure with six compatible credits is offered the five newest, never itself,
    // never a complete or dismissed one; each credit is offered the departure.
    const many = await readMails([
      [w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-9) })],
      ...await Promise.all([-8, -7, -6, -5, -4, -3].map(async (d) => [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(d) })] as [number, Record<string, unknown>])),
    ]);
    const dep = many.find((t) => t.from !== null)!;
    const creditsNewest = many.filter((t) => t.to !== null);
    expect(creditsNewest.map((t) => t.to!.date)).toEqual(await Promise.all([-3, -4, -5, -6, -7, -8].map((d) => day(d))));
    expect(dep.partners).toEqual(creditsNewest.slice(0, 5).map((t) => t.id));
    for (const c of creditsNewest) expect(c.partners).toEqual([dep.id]);
    await act(creditsNewest[0].id, { action: 'dismiss' });
    expect((await list()).find((t) => t.id === dep.id)!.partners).toEqual(creditsNewest.slice(1, 6).map((t) => t.id));
    expect((await act(dep.id, { action: 'pair', partnerId: creditsNewest[1].id })).status).toBe(200);
    const afterPair = await list();
    expect(afterPair.find((t) => t.id === dep.id)).toMatchObject({ state: 'complete', partners: [] });
    for (const t of opens(afterPair)) expect(t.partners).toEqual([]);
    await clearTransfers();

    // canRemove only when every present side is typed.
    const typedAnswer = await typed({ fromMembershipId: w.aBank, toMembershipId: w.aAir, amountOut: '44', initiatedOn: await day(-1) });
    expect(typedAnswer.status).toBe(201);
    expect(typedAnswer.body.data?.transfer).toMatchObject({ canRemove: true, from: { source: 'typed' } });
    await readMails([[w.hotel, xfer({ memberNumberSuffix: suffix(), transferDate: await day(-1) })]]);
    expect((await list()).map((t) => t.canRemove).sort()).toEqual([false, true]);
    await clearTransfers();

    // The cap: fifty-one open departures give the fifty newest and hasMore; one fewer listed gives
    // fifty and no more; forty-nine likewise. Complete ones come after every open one.
    const answers: Record<string, Answer> = {};
    for (let k = 0; k < 51; k++) {
      const mark = `i4-cap-${k}`;
      await mail(w.bank, mark, { day: -55 + k });
      answers[mark] = xfer({ memberNumberSuffix: w.s.bBank });
    }
    install(answers);
    for (let i = 0; i < 3; i++) await run();
    let full = await loadTransfers();
    expect(LoyaltyTransfersSchema.safeParse(full).success).toBe(true);
    expect(full.transfers).toHaveLength(50);
    expect(full.hasMore).toBe(true);
    expect(full.transfers.at(-1)!.from!.date).toBe(await day(-54));
    const oldest = full.transfers.at(-1)!.id;
    await act(full.transfers[0].id, { action: 'dismiss' });
    full = await loadTransfers();
    expect([full.transfers.length, full.hasMore]).toEqual([50, false]);
    await act(oldest, { action: 'dismiss' });
    full = await loadTransfers();
    expect([full.transfers.length, full.hasMore]).toEqual([49, false]);
    // A complete transfer sorts after every open one, even when it is the newest. Two more open ones
    // are dismissed first so that the list stays under the cap and the complete one is not cut off.
    for (const t of full.transfers.slice(0, 2)) await act(t.id, { action: 'dismiss' });
    await readMails([
      [w.hotel, xfer({ memberNumberSuffix: suffix(), transferDate: await day(-2) })],
    ]);
    const typedBoth = await typed({ fromMembershipId: w.aBank, toMembershipId: w.aAir, amountOut: '44', initiatedOn: await day(-1), amountIn: '44', completedOn: await day(0) });
    expect(typedBoth.status).toBe(201);
    full = await loadTransfers();
    expect(full.transfers.at(-1)!.id).toBe(typedBoth.body.data!.transfer!.id);
    expect(LoyaltyTransfersSchema.safeParse(full).success).toBe(true);

    // Nothing private, and two calls give the same bytes.
    const text = JSON.stringify(full);
    for (const s of SECRETS) expect(text).not.toContain(s);
    for (const word of ['memberNumber', 'reference', 'evidence', 'counterpart', 'displayName', 'ZQ42F Ana', 'ZQ42F Ben']) expect(text).not.toContain(word);
    expect(JSON.stringify(await loadTransfers())).toBe(text);
    await clearTransfers();
    expect(await loadTransfers()).toEqual({ transfers: [], hasMore: false });
  }, 180_000);

  it('T42f-I5: a read pass, the pairing, a typed create and every action change no row outside the two new tables; no balance is written', async () => {
    const w = await world();
    // Canaries in every table the feature must not touch.
    await db.query(`INSERT INTO accounts (id, name, type) VALUES ('ZQ42F_CANARY_ACCOUNT', 'ZQ42F Canary Account', 'credit')`);
    await db.query(`INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name) VALUES ('zq42f-canary-row', 'ZQ42F_CANARY_ACCOUNT', CURRENT_DATE - 1, 44, 'ZQ42F CANARY')`);
    await db.query(`INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source) VALUES ($1, CURRENT_DATE - 9, 44, 'points', 'typed')`, [w.aBank]);
    await db.query(`INSERT INTO loyalty_instruments (membership_id, kind, description, source) VALUES ($1, 'other', 'ZQ42F canary instrument', 'typed')`, [w.aAir]);
    await db.query(`INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, state, source)
                    SELECT $1, $2, 'ZQ42FSTAY1', CURRENT_DATE - 9, CURRENT_DATE - 8, 'booked', 'typed'`, [await membership(w.ana, w.hotel, null), w.hotel]);
    await db.query(`INSERT INTO loyalty_segments (membership_id, program_id, confirmation_code, flight_date, origin, destination, carrier, flight_number, state, source)
                    VALUES ($1, $2, 'ZQ42FSEG1', CURRENT_DATE + 9, 'QZX', 'XQZ', 'ZQ', '7', 'booked', 'typed')`, [w.aAir, w.air]);
    await db.query('INSERT INTO loyalty_inbox_not_mine (program_id, suffix) VALUES ($1, $2)', [w.bank, suffix()]);
    const TABLES = ['loyalty_observations', 'loyalty_instruments', 'loyalty_stays', 'loyalty_segments', 'loyalty_redemptions', 'loyalty_memberships',
      'loyalty_programs', 'loyalty_program_aliases', 'household_members', 'loyalty_inbox_messages', 'loyalty_inbox_reads', 'loyalty_inbox_booking_reads',
      'loyalty_inbox_flight_reads', 'loyalty_inbox_not_mine', 'loyalty_elite_targets', 'loyalty_stay_charges', 'accounts', 'transactions', 'account_valuations'];
    const sum = async () => (await db.query<{ s: string }>(`SELECT md5(${TABLES
      .map((t) => `coalesce((SELECT string_agg(x::text, '|' ORDER BY x::text) FROM ${t} x), '')`).join(' || ')}) AS s`)).rows[0].s;

    // The messages are stored first: storing mail is the poll's write, not this feature's.
    const marks = { dep: 'i5-dep', cred: 'i5-cred', loose: 'i5-loose', typedMail: 'i5-typed-mail' };
    await mail(w.bank, marks.dep, { day: -3 });
    await mail(w.air, marks.cred, { day: -2 });
    await mail(w.air, marks.loose, { day: -1 });
    await mail(w.bank, marks.typedMail, { day: -1 });
    const before = await sum();

    install({
      [marks.dep]: xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-3) }),
      [marks.cred]: xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-2) }),
      [marks.loose]: xfer({ kind: 'transfer_in', memberNumberSuffix: suffix(), amount: '22', transferDate: await day(-1) }),
      [marks.typedMail]: xfer({ memberNumberSuffix: w.s.bBank, amount: '22', transferDate: await day(-20) }),
    });
    await run();
    await pairOpen();
    const typedOne = await typed({ fromMembershipId: w.bBank, toMembershipId: w.bAir, amountOut: '11', initiatedOn: await day(-1) });
    expect(typedOne.status).toBe(201);
    const typedTwo = await typed({ fromMembershipId: w.aBank, toMembershipId: w.aAir, amountOut: '22', initiatedOn: await day(-12) });
    expect(typedTwo.status).toBe(201);
    const l = await list();
    expect(completes(l)).toHaveLength(1);
    const loose = l.find((t) => t.to?.membershipId === null)!;
    expect((await act(loose.id, { action: 'place', side: 'to', membershipId: w.bAir })).status).toBe(200);
    const l2 = await list();
    const typedPartner = l2.find((t) => t.id === typedOne.body.data!.transfer!.id)!;
    if (typedPartner.partners.length > 0) expect((await act(typedPartner.id, { action: 'pair', partnerId: typedPartner.partners[0] })).status).toBe(200);
    expect((await act(typedTwo.body.data!.transfer!.id, { action: 'remove' })).status).toBe(200);
    const leftOpen = opens(await list())[0];
    expect((await act(leftOpen.id, { action: 'dismiss' })).status).toBe(200);

    expect(await sum()).toBe(before);
    expect(await count(`SELECT count(*) AS n FROM loyalty_observations WHERE membership_id IN (${OUR_MEMBERSHIPS})`)).toBe(1);
  }, 120_000);

  it('T42f-I6: the daily step resolves whatever fails, logs fixed messages only, and runs after the flight read and before the charge pass; no log line in this file holds data', async () => {
    const w = await world();
    const src = readFileSync(fileURLToPath(new URL('../../../../lib/scheduler.ts', import.meta.url)), 'utf8');
    const at = (s: string) => src.indexOf(s);
    expect(src.split('runLoyaltyTransfersDaily();').length - 1).toBe(1);
    expect(at('await runLoyaltyFlightsDaily();')).toBeLessThan(at('await runLoyaltyTransfersDaily();'));
    expect(at('await runLoyaltyTransfersDaily();')).toBeLessThan(at('await runLoyaltyChargeMatchDaily();'));
    expect(at('await runLoyaltyChargeMatchDaily();')).toBeLessThan(at('await runDailyDigest()'));

    const from = lines.length;
    // The reader throws with the key in its message; then the pairing throws; then the database is gone.
    process.env.ANTHROPIC_API_KEY = KEY;
    await mail(w.bank, 'i6-throw');
    H.reader = { read: async () => { throw new Error(`zq42f ${KEY}`); } };
    await expect(daily()).resolves.toBeUndefined();
    H.pairThrows = true;
    await expect(daily()).resolves.toBeUndefined();
    H.pairThrows = false;
    const connect = vi.spyOn(db, 'connect').mockRejectedValue(new Error(`zq42f database down ${KEY}`) as never);
    const query = vi.spyOn(db, 'query').mockRejectedValue(new Error(`zq42f database down ${KEY}`) as never);
    try {
      await expect(daily()).resolves.toBeUndefined();
    } finally {
      connect.mockRestore();
      query.mockRestore();
    }
    const said = lines.slice(from).filter((l) => l.includes('"scope":"loyalty-transfers"')).map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(said.map((f) => f.message)).toContain('loyalty transfer pairing failed');
    expect(said.map((f) => f.message)).toContain('loyalty transfer daily step failed');
    delete process.env.ANTHROPIC_API_KEY;
    H.reader = null;
    await clearTransfers();

    // With no key the daily step still purges and pairs.
    const trio = await readMails([
      [w.bank, xfer({ memberNumberSuffix: w.s.aBank, counterpartName: 'ZQ42F Air', transferDate: await day(-3) })],
      [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-2) })],
      [w.air, xfer({ kind: 'transfer_in', memberNumberSuffix: w.s.aAir, transferDate: await day(-1) })],
    ]);
    await db.query('DELETE FROM loyalty_transfers WHERE id = $1', [trio.find((t) => t.to !== null)!.id]);
    await db.query(`UPDATE loyalty_inbox_transfer_reads SET received_on = CURRENT_DATE - 401 WHERE program_id = $1`, [w.bank]);
    await daily();
    expect(completes(await list())).toHaveLength(1);
    expect(await count('SELECT count(*) AS n FROM loyalty_inbox_transfer_reads WHERE program_id = $1', [w.bank])).toBe(0);
    await clearTransfers();

    // The real daily job, with a key, the transfer reader failing and a stored airline message: it
    // resolves, runs in order, the flight read's own row is what that read leaves, and the transfer
    // read's row is retry after one attempt.
    process.env.ANTHROPIC_API_KEY = KEY;
    const k = await mail(w.air, 'i6-daily');
    H.order.length = 0;
    const jobFrom = lines.length;
    await expect(runDailyJob()).resolves.toBeUndefined();
    expect(H.order.filter((s) => ['flights', 'transfers', 'charges', 'digest'].includes(s))).toEqual(['flights', 'transfers', 'charges', 'digest']);
    expect((await db.query('SELECT state, attempts FROM loyalty_inbox_flight_reads WHERE dedupe_key = $1', [k])).rows[0]).toEqual({ state: 'retry', attempts: 1 });
    expect(await readRow(k)).toMatchObject({ state: 'retry', attempts: 1, last_error_code: 'api_error' });
    for (const line of lines.slice(jobFrom)) expect(line).not.toContain(KEY);
    delete process.env.ANTHROPIC_API_KEY;

    // Every line of this whole file: no secret anywhere, and this feature's lines carry a fixed
    // message with counts and codes only.
    for (const line of lines) for (const s of SECRETS) expect(line).not.toContain(s);
    for (const t of bodies) for (const s of SECRETS) expect(t).not.toContain(s);
    for (const line of lines) expect(line).not.toMatch(/ZQ42F-(MAIL-TEXT|CASE)|zq42f (reader blew up|database down|pairing down)/);
    const allowed = new Set(['time', 'level', 'scope', 'message', 'errorCode', 'outcome', 'read', 'recorded', 'unplaced', 'superseded', 'duplicate',
      'none', 'noTransfer', 'discarded', 'failed', 'remaining', 'purged', 'code', 'model', 'inputTokens', 'outputTokens']);
    const ours = lines.filter((l) => /"scope":"loyalty-transfers"/.test(l)).map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(ours.length).toBeGreaterThan(5);
    for (const f of ours) {
      for (const [name, value] of Object.entries(f)) {
        expect(allowed.has(name), `${name} in ${String(f.message)}`).toBe(true);
        if (!['time', 'level', 'scope', 'message'].includes(name)) expect(value === null || typeof value === 'number' || /^[a-z_]+$/.test(String(value))).toBe(true);
      }
      expect(String(f.message)).toMatch(/^loyalty transfer [a-z ]+$/);
    }
  }, 120_000);
});
