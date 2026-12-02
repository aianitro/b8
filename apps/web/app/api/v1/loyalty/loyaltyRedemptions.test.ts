// P8-42e2 — redemptions and elite progress through the real routes, passes, loaders and Postgres
// (I1–I9): the listed set follows the award flag and the booking's state for rows written by ANY path
// (raw SQL included), one entry per flight booking, every year, newest first and capped; the typed
// price, the one-tap instrument link and its six eligibility rules; the printed price from the mail
// passes, only into an empty price; the cash-rate screenshot read that writes nothing and its
// confirm; and the typed elite target against 42e1's counted nights.
//
// TIER 2, collected by `vitest.integration.config.mts`. The owner signs in through the real passkey
// path (`../auth/secondUserTestKit.ts`); a read-scope token is minted with `createPersonalToken`.
// Every handler is called directly with a `NextRequest`.
//
// EVERY MODEL IS A FAKE. `@/lib/loyaltyReader` is mocked: the three mail-reader factories return the
// fake each scenario installs (answering by a marker line written into each fabricated message), and
// `readCashRateScreenshot` is wrapped so each call is counted and answered by the scenario's fake. The
// SDK's constructor is replaced by a subclass that counts how often a client is built, so "no client
// was built" is observed, not assumed. No test reaches a model or opens a non-loopback socket.
//
// EVERYTHING IS FABRICATED: programs and people named `ZQ42E …`, sender domains on `.test`, codes of
// letters and digits made up here, plain airport and carrier fixtures, prices that are a repeated
// digit built from their parts, and dates as offsets from Postgres's CURRENT_DATE or from the first
// day of its year. A redemption or elite-target row is read only through the loader or a route (their
// columns are the contract guardian's), except a raw UPDATE of a stored target's year (I9).
//
// PARAMETERS ARE BOUND BY A TEMPLATE TAG (`q`), which numbers them itself: no value is spliced into SQL
// text, and no placeholder is written by hand in this file.
//
// CLEANUP IS OF THIS SUITE'S OWN ROWS, in foreign-key order: the two read tables, segments and stays
// (their redemptions go with them, by cascade and by trigger), instruments and elite targets, then
// the not-mine list, messages, memberships, programs and people of `ZQ42E …`, and the auth tables
// through `resetAuth`. The environment and every spy are restored in `afterAll`.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import { createHash } from 'node:crypto';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { MAX_RECEIPT_BYTES } from '@/lib/receipt';
import * as bookingRead from '@/lib/loyaltyBookingRead';
import * as bookingStore from '@/lib/loyaltyBookingStore';
import * as flightRead from '@/lib/loyaltyFlightRead';
import * as redemptionStore from '@/lib/loyaltyRedemptionStore';
import type { MailReader, MailReaderInput, MailReaderResult } from '@/lib/loyaltyReader';
import * as loyalty from '@b8/contracts/loyalty';
import { bearer, bootstrapOwner, cookie, ORIGIN, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import * as patchRoute from './redemptions/[id]/route';
import * as readRoute from './redemptions/[id]/screenshot/route';
import * as confirmRoute from './redemptions/[id]/screenshot/confirm/route';
import * as eliteRoute from './elite-targets/[id]/route';
import * as staysRoute from './stays/route';
import * as segmentsRoute from './segments/route';
import * as holdRoute from './inbox/bookings/[id]/route';

// ─── Mocks ─────────────────────────────────────────────────────────────────────────────────────

const H = vi.hoisted(() => ({
  /** The fake the mail-reader factories return; null answers `api_error`. */
  reader: null as null | { read(input: { subject: string | null; text: string }): Promise<unknown> },
  /** Reads the installed mail fake answered. */
  mailReads: 0,
  /** The fake that answers the cash-rate reader; null runs the real one (only ever without a key). */
  cash: null as null | (() => unknown),
  /** Calls of `readCashRateScreenshot`, fake or real. */
  cashReads: 0,
  /** SDK clients built. */
  built: 0,
}));
vi.mock('@anthropic-ai/sdk', async (importOriginal) => {
  const real = (await importOriginal()) as { default: typeof Anthropic };
  // Its fetch refuses every request, so a client built by mistake cannot open a socket either.
  class Counting extends real.default {
    constructor(opts: ConstructorParameters<typeof Anthropic>[0]) {
      super({ ...opts, fetch: async () => { throw new Error('ZQ42E: a test client never sends'); } });
      H.built++;
    }
  }
  return { ...real, default: Counting };
});
vi.mock('@/lib/loyaltyReader', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/loyaltyReader')>();
  const none = { read: async () => ({ ok: false, code: 'api_error' }) };
  return {
    ...real,
    createMailReader: vi.fn(() => none),
    createBookingReader: vi.fn(() => H.reader ?? none),
    createFlightReader: vi.fn(() => H.reader ?? none),
    readCashRateScreenshot: vi.fn(async (...args: Parameters<typeof real.readCashRateScreenshot>) => {
      H.cashReads++;
      return H.cash === null ? real.readCashRateScreenshot(...args) : H.cash();
    }),
  };
});

// ─── The modules under test, reached as namespaces ─────────────────────────────────────────────

function exported<T>(mod: Record<string, unknown>, name: string): T {
  expect(typeof mod[name], `${name} is exported`).toBe('function');
  return mod[name] as T;
}
type Run = { read: number; stale: number; queued: number; recorded: number };
const ENV = { ANTHROPIC_API_KEY: 'zq42e-key-canary-not-a-real-key' };
const runHotel = () => exported<(e: Record<string, string>) => Promise<Run>>(bookingRead, 'readStoredBookings')(ENV);
const runFlight = () => exported<(e: Record<string, string>) => Promise<Run>>(flightRead, 'readStoredFlights')(ENV);
type Redemption = loyalty.LoyaltyRedemption;
const loadRedemptions = () => exported<() => Promise<loyalty.LoyaltyRedemptions>>(redemptionStore, 'loadRedemptions')();
const loadElite = () => exported<() => Promise<loyalty.LoyaltyElite>>(redemptionStore, 'loadElite')();
const loadBookings = () => exported<() => Promise<loyalty.LoyaltyBookings>>(bookingStore, 'loadBookings')();
function schema(name: string): { safeParse(v: unknown): { success: boolean } } {
  const s = (loyalty as Record<string, unknown>)[name] as { safeParse?: unknown } | undefined;
  expect(typeof s?.safeParse, `${name} is exported`).toBe('function');
  return s as { safeParse(v: unknown): { success: boolean } };
}

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const PARAM = '$';
/** One statement from a template: every interpolated value becomes a bound parameter, numbered here. */
async function q<T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]> {
  const text = strings.slice(1).reduce((t, s, i) => `${t}${PARAM}${i + 1}${s}`, strings[0]);
  return (await db.query(text, values)).rows as T[];
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const pgDay = async (n = 0) => (await q<{ d: string }>`SELECT (CURRENT_DATE + ${n}::int)::text AS d`)[0].d;
const OURS = `SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42E%'`;
const MEMBERSHIPS = `SELECT id FROM loyalty_memberships WHERE program_id IN (${OURS})`;

async function clearWorld(): Promise<void> {
  await db.query(`DELETE FROM loyalty_inbox_flight_reads WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_inbox_booking_reads WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_segments WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_stays WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_instruments WHERE membership_id IN (${MEMBERSHIPS})`);
  await db.query(`DELETE FROM loyalty_elite_targets WHERE membership_id IN (${MEMBERSHIPS})`);
  await db.query(`DELETE FROM loyalty_inbox_reads WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_inbox_not_mine WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_inbox_messages WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_observations WHERE membership_id IN (${MEMBERSHIPS})`);
  await db.query(`DELETE FROM loyalty_memberships WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_programs WHERE name LIKE 'ZQ42E%'`);
  await db.query(`DELETE FROM household_members WHERE display_name LIKE 'ZQ42E%'`);
}

const NUMBER = 'ZQ42ENUMBERCANARY7K9X';
let seq = 0;
const program = async (name: string, kind: 'hotel' | 'airline') =>
  (await q<{ id: number }>`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES (${name}, ${kind}, 'points') RETURNING id`)[0].id;
async function holder(programId: number, name: string): Promise<{ member: number; m: number }> {
  const member = (await q<{ id: number }>`INSERT INTO household_members (display_name) VALUES (${name}) RETURNING id`)[0].id;
  const m = (await q<{ id: number }>`INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES (${member}, ${programId}, ${`${NUMBER}${++seq}`}) RETURNING id`)[0].id;
  return { member, m };
}
/** A hotel and an airline program, each with one membership. */
async function world(tag = 'Core') {
  const hp = await program(`ZQ42E ${tag} Harbour`, 'hotel');
  const ap = await program(`ZQ42E ${tag} Wings`, 'airline');
  const h = await holder(hp, `ZQ42E ${tag} Guest`);
  const a = await holder(ap, `ZQ42E ${tag} Flyer`);
  return { hp, ap, mH: h.m, mA: a.m, hMember: h.member, aMember: a.member };
}

/** A stay written directly. `from` is an offset in days from the first day of Postgres's current year. */
async function rawStay(m: number, code: string, from: number, award: boolean | null, state: 'booked' | 'cancelled' = 'booked', nights = 2): Promise<number> {
  return (await q<{ id: number }>`
    INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, state, source, award)
    SELECT id, program_id, ${code}, date_trunc('year', CURRENT_DATE)::date + ${from}::int, date_trunc('year', CURRENT_DATE)::date + ${from}::int + ${nights}::int,
           ${state}, 'typed', ${award}::boolean
      FROM loyalty_memberships WHERE id = ${m} RETURNING id`)[0].id;
}
/** A stay written directly, checking out `outDay` days from CURRENT_DATE. */
async function stayAround(m: number, code: string, outDay: number, nights: number, state: 'booked' | 'cancelled' = 'booked', award: boolean | null = null): Promise<number> {
  return (await q<{ id: number }>`
    INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, state, source, award)
    SELECT id, program_id, ${code}, CURRENT_DATE + ${outDay}::int - ${nights}::int, CURRENT_DATE + ${outDay}::int, ${state}, 'typed', ${award}::boolean
      FROM loyalty_memberships WHERE id = ${m} RETURNING id`)[0].id;
}
/** A leg written directly, `from` days from the first day of the current year. */
async function rawLeg(m: number, code: string, from: number, flightNumber: string, award: boolean | null, state: 'booked' | 'cancelled' = 'booked'): Promise<number> {
  return (await q<{ id: number }>`
    INSERT INTO loyalty_segments (membership_id, program_id, confirmation_code, flight_date, origin, destination, carrier, flight_number, state, source, award)
    SELECT id, program_id, ${code}, date_trunc('year', CURRENT_DATE)::date + ${from}::int, 'JFK', 'LHR', 'ZQ', ${flightNumber}, ${state}, 'typed', ${award}::boolean
      FROM loyalty_memberships WHERE id = ${m} RETURNING id`)[0].id;
}
async function instrument(m: number, kind: string, description: string, opts: { issued?: number; expires?: number; used?: number } = {}): Promise<number> {
  return (await q<{ id: number }>`
    INSERT INTO loyalty_instruments (membership_id, kind, description, issued_on, expires_on, used_on, source)
    VALUES (${m}, ${kind}, ${description},
            CASE WHEN ${opts.issued ?? null}::int IS NULL THEN NULL ELSE CURRENT_DATE + ${opts.issued ?? 0}::int END,
            CASE WHEN ${opts.expires ?? null}::int IS NULL THEN NULL ELSE CURRENT_DATE + ${opts.expires ?? 0}::int END,
            CASE WHEN ${opts.used ?? null}::int IS NULL THEN NULL ELSE CURRENT_DATE + ${opts.used ?? 0}::int END, 'typed')
    RETURNING id`)[0].id;
}
const usedOn = async (id: number) => (await q<{ u: string | null }>`SELECT used_on::text AS u FROM loyalty_instruments WHERE id = ${id}`)[0].u;
const today = () => pgDay(0);

/** The masked form every payload shows for a fabricated code (all are eight characters or more). */
const masked = (code: string) => `••••${code.slice(-4)}`;
const entryOf = async (code: string): Promise<Redemption | undefined> => (await loadRedemptions()).redemptions.find((r) => r.maskedCode === masked(code));
async function idOf(code: string): Promise<number> {
  const e = await entryOf(code);
  expect(e, `${code} is listed`).toBeDefined();
  return (e as Redemption).id;
}

// ─── Mail ──────────────────────────────────────────────────────────────────────────────────────

/** Stores one fabricated message for `programId`, received `day` days from today, forwarded by `memberId` or by nobody known. */
async function mail(programId: number, mark: string, opts: { day?: number; memberId?: number | null } = {}): Promise<string> {
  seq++;
  const key = sha(`zq42e-redeem-${mark}-${seq}`);
  const raw = Buffer.from([
    'From: ZQ42E Redeem <trips@zq42e-redeem.test>',
    'To: inbox@example.com',
    `Subject: ZQ42E booking ${mark}`,
    `Message-ID: <${mark}.${seq}@zq42e-redeem.test>`,
    'Content-Type: text/plain; charset=utf-8',
    '',
    `Your booking. ZQ42E-CASE ${mark}`,
    '',
  ].join('\r\n'), 'utf8');
  const memberId = opts.memberId ?? null;
  await q`INSERT INTO loyalty_inbox_messages (dedupe_key, received_on, program_id, sender_domain, origin, attribution, member_id, raw_mail, oversize)
          VALUES (${key}, CURRENT_DATE + ${opts.day ?? -1}::int, ${programId}, 'zq42e-redeem.test', 'direct',
                  ${memberId === null ? 'none_found' : 'matched'}, ${memberId}, ${raw}, false)`;
  return key;
}
const markOf = (input: { text: string }) => /ZQ42E-CASE (\S+)/.exec(input.text)?.[1] ?? null;
/** Installs a fake answering each marker from `answers`. */
function install(answers: Record<string, unknown>): void {
  const reader: MailReader = {
    read: async (input: MailReaderInput): Promise<MailReaderResult> => {
      H.mailReads++;
      const mark = markOf(input);
      const a = mark === null ? undefined : answers[mark];
      return a === undefined ? { ok: false, code: 'api_error' } : ({ ok: true, reading: a } as MailReaderResult);
    },
  };
  H.reader = reader;
}
const hotel = (over: Record<string, unknown>) => ({
  kind: 'hotel_booked', programName: null, memberNumberSuffix: null, property: 'ZQ42E Redeem Inn',
  confirmationCode: null, checkIn: null, checkOut: null, award: true, cashPrice: null, cashPriceCurrency: null, ...over,
});
const fly = (over: Record<string, unknown>) => ({
  kind: 'flight_booked', programName: null, memberNumberSuffix: null, confirmationCode: null, award: true, completeItinerary: false,
  segments: [], cashPrice: null, cashPriceCurrency: null, ...over,
});

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

type Handler = (r: NextRequest, c: { params: Promise<{ id: string }> }) => Promise<Response>;
type Who = EnrolledUser | { bearer: string } | null;
interface Answer { status: number; text: string; body: { success?: boolean; data?: Record<string, unknown>; error?: { code: string; message: string } } }
const heard: string[] = [];
const auth = (who: Who) => (who === null ? {} : 'bearer' in who ? bearer(who.bearer) : cookie(who.token));
async function call(handler: Handler, method: string, path: string, id: number | string, who: Who, body?: unknown, image?: Uint8Array, type = 'image/jpeg'): Promise<Answer> {
  const req = new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers: { host: 'localhost:3000', 'content-type': image ? type : 'application/json', ...auth(who) },
    body: image ?? (body === undefined ? undefined : JSON.stringify(body)),
  } as ConstructorParameters<typeof NextRequest>[1]);
  const r = await handler(req, { params: Promise.resolve({ id: String(id) }) });
  const text = await r.text();
  heard.push(text);
  let parsed: Answer['body'] = {};
  try { parsed = JSON.parse(text); } catch { /* not JSON */ }
  return { status: r.status, text, body: parsed };
}
let owner: EnrolledUser;
let readTok: { bearer: string };
const patch = (id: number | string, body: unknown, who: Who = owner) =>
  call(exported<Handler>(patchRoute, 'PATCH'), 'PATCH', `/api/v1/loyalty/redemptions/${id}`, id, who, body);
const shoot = (id: number | string, image: Uint8Array, who: Who = owner, type = 'image/jpeg') =>
  call(exported<Handler>(readRoute, 'POST'), 'POST', `/api/v1/loyalty/redemptions/${id}/screenshot`, id, who, undefined, image, type);
const confirm = (id: number | string, body: unknown, who: Who = owner) =>
  call(exported<Handler>(confirmRoute, 'POST'), 'POST', `/api/v1/loyalty/redemptions/${id}/screenshot/confirm`, id, who, body);
const target = (id: number | string, body: unknown, who: Who = owner) =>
  call(exported<Handler>(eliteRoute, 'PUT'), 'PUT', `/api/v1/loyalty/elite-targets/${id}`, id, who, body);
const typedStay = (body: unknown) => call(exported<Handler>(staysRoute, 'POST'), 'POST', '/api/v1/loyalty/stays', 0, owner, body);
const typedLeg = (body: unknown) => call(exported<Handler>(segmentsRoute, 'POST'), 'POST', '/api/v1/loyalty/segments', 0, owner, body);
const place = (id: number, membershipId: number) =>
  call(exported<Handler>(holdRoute, 'POST'), 'POST', `/api/v1/loyalty/inbox/bookings/${id}`, id, owner, { action: 'place', membershipId });

// ─── Images ────────────────────────────────────────────────────────────────────────────────────

const IMAGE_CANARY = 'ZQ42E-IMAGE-BYTES-CANARY';
const jpeg = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Buffer.from(IMAGE_CANARY, 'utf8'), ...Array.from({ length: 40 }, (_, i) => (i * 7) % 251)]);

// ─── Prices (repeated digits, built from parts) ────────────────────────────────────────────────

const P = (digit: string, n = 2) => [digit.repeat(n), digit.repeat(2)].join('.');
const PRICE_A = P('1');
const PRICE_B = P('2');
const PRICE_C = P('3');
const PRICE_D = P('4');
const MODEL_TEXT = 'ZQ42E-MODEL-TEXT-CANARY';

// ─── Captured lines and the environment ────────────────────────────────────────────────────────

const lines: string[] = [];
let savedKey: string | undefined;
const withKey = () => { process.env.ANTHROPIC_API_KEY = ENV.ANTHROPIC_API_KEY; };
const noKey = () => { delete process.env.ANTHROPIC_API_KEY; };
/** Every fabricated secret of the file: no log line may hold one. */
const SECRETS: string[] = [];

beforeAll(async () => {
  const capture = (...args: unknown[]) => { lines.push(args.map(String).join(' ')); };
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation(capture);
  savedKey = process.env.ANTHROPIC_API_KEY;
  noKey();
  await clearWorld();
  await resetAuth();
  owner = await bootstrapOwner();
  readTok = { bearer: (await createPersonalToken({ label: 'zq42e read', scope: 'read', userId: owner.userId })).token };
}, 60_000);
beforeEach(async () => {
  H.reader = null;
  H.cash = null;
  H.cashReads = 0;
  H.mailReads = 0;
  H.built = 0;
  noKey();
  await clearWorld();
});
afterEach(async () => {
  H.reader = null;
  H.cash = null;
  noKey();
  await clearWorld();
});
afterAll(async () => {
  await clearWorld();
  await resetAuth();
  if (savedKey === undefined) delete process.env.ANTHROPIC_API_KEY;
  else process.env.ANTHROPIC_API_KEY = savedKey;
  vi.restoreAllMocks();
});

/** No log line of the file so far holds a price, a description, a code, a member number, an image or model text. */
function logsClean(): void {
  for (const line of lines) {
    for (const s of [...SECRETS, NUMBER, IMAGE_CANARY, MODEL_TEXT, PRICE_A, PRICE_B, PRICE_C, PRICE_D]) expect(line, 'a log line').not.toContain(s);
  }
}

// ─── Scenarios ─────────────────────────────────────────────────────────────────────────────────

describe('redemptions and elite progress (P8-42e2)', () => {
  it('T42e2-I1: the listed set is the award, booked bookings of every year, one per flight booking, newest first, stable ids, capped at the newest hundred', async () => {
    const { mH, mA } = await world();
    const sNext = 'ZQ42ESTAYNX01';
    const sThis = 'ZQ42ESTAYTH02';
    const sLast = 'ZQ42ESTAYLS03';
    const sTie = 'ZQ42ESTAYTI04';
    await rawStay(mH, sNext, 400, true);
    await rawStay(mH, sThis, 100, true);
    await rawStay(mH, sLast, -100, true);
    await rawStay(mH, 'ZQ42ESTAYCN05', 50, true, 'cancelled');
    await rawStay(mH, 'ZQ42ESTAYFA06', 60, false);
    await rawStay(mH, 'ZQ42ESTAYNU07', 70, null);
    const fTwo = 'ZQ42EFLTTW11';
    await rawLeg(mA, fTwo, 200, '1', true);
    await rawLeg(mA, fTwo, 210, '2', true);
    await rawStay(mH, sTie, 200, true);
    await rawLeg(mA, 'ZQ42EFLTFA12', 90, '3', false);
    await rawLeg(mA, 'ZQ42EFLTFA12', 95, '4', false);
    await rawLeg(mA, 'ZQ42EFLTNU13', 90, '5', null);
    await rawLeg(mA, 'ZQ42EFLTNU13', 95, '6', null);
    const fMixed = 'ZQ42EFLTMX14';
    await rawLeg(mA, fMixed, 150, '7', true);
    await rawLeg(mA, fMixed, 155, '8', false);
    await rawLeg(mA, 'ZQ42EFLTCN15', 160, '9', true, 'cancelled');
    await rawLeg(mA, 'ZQ42EFLTCN15', 165, '10', true, 'cancelled');
    const fCtb = 'ZQ42EFLTCB16';
    await rawLeg(mA, fCtb, 120, '11', true, 'cancelled');
    await rawLeg(mA, fCtb, 130, '12', false);

    const payload = await loadRedemptions();
    expect(schema('LoyaltyRedemptionsSchema').safeParse(payload).success).toBe(true);
    expect(payload.hasMore).toBe(false);
    expect(payload.redemptions.map((r) => r.maskedCode)).toEqual([sNext, sTie, fTwo, fMixed, fCtb, sThis, sLast].map(masked));
    const two = payload.redemptions.find((r) => r.maskedCode === masked(fTwo)) as Redemption;
    expect(two.kind).toBe('flight');
    expect(two.membershipId).toBe(mA);
    expect(payload.redemptions.find((r) => r.maskedCode === masked(fCtb))).toMatchObject({ kind: 'flight', flightDate: await (async () => (await q<{ d: string }>`SELECT (date_trunc('year', CURRENT_DATE)::date + 130)::text AS d`)[0].d)() });
    expect(payload.redemptions.find((r) => r.maskedCode === masked(sLast)), 'last year is listed').toBeDefined();

    // Raw flips keep the id: award off and on, cancelled and booked again, a third leg.
    const thisId = await idOf(sThis);
    await q`UPDATE loyalty_stays SET award = false WHERE confirmation_code = ${sThis}`;
    expect(await entryOf(sThis)).toBeUndefined();
    await q`UPDATE loyalty_stays SET award = NULL WHERE confirmation_code = ${sThis}`;
    expect(await entryOf(sThis)).toBeUndefined();
    await q`UPDATE loyalty_stays SET award = true WHERE confirmation_code = ${sThis}`;
    expect((await entryOf(sThis))?.id).toBe(thisId);
    await q`UPDATE loyalty_stays SET state = 'cancelled' WHERE confirmation_code = ${sThis}`;
    expect(await entryOf(sThis)).toBeUndefined();
    await q`UPDATE loyalty_stays SET state = 'booked' WHERE confirmation_code = ${sThis}`;
    expect((await entryOf(sThis))?.id).toBe(thisId);
    await rawLeg(mA, fTwo, 220, '13', true);
    const after = (await loadRedemptions()).redemptions.filter((r) => r.maskedCode === masked(fTwo));
    expect(after).toHaveLength(1);
    expect(after[0].id).toBe(two.id);
    // A cancelled leg never dates the booking: cancel its first leg and it is dated by the second.
    await q`UPDATE loyalty_segments SET state = 'cancelled' WHERE confirmation_code = ${fTwo} AND flight_number = '1'`;
    const redated = (await entryOf(fTwo)) as Redemption & { flightDate: string };
    expect(redated.flightDate).toBe((await q<{ d: string }>`SELECT (date_trunc('year', CURRENT_DATE)::date + 210)::text AS d`)[0].d);

    // The cap: 101 listed stays give the newest 100 and hasMore; 100 and 99 do not.
    await q`DELETE FROM loyalty_segments WHERE program_id IN (SELECT program_id FROM loyalty_memberships WHERE id = ${mA})`;
    await q`DELETE FROM loyalty_stays WHERE membership_id = ${mH}`;
    await q`
      INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, state, source, award)
      SELECT ms.id, ms.program_id, 'ZQ42ECAP' || lpad(g::text, 4, '0'), date_trunc('year', CURRENT_DATE)::date + g, date_trunc('year', CURRENT_DATE)::date + g + 1,
             'booked', 'typed', true
        FROM loyalty_memberships ms, generate_series(1, 101) g WHERE ms.id = ${mH}`;
    const capped = await loadRedemptions();
    expect(schema('LoyaltyRedemptionsSchema').safeParse(capped).success).toBe(true);
    expect(capped.redemptions).toHaveLength(loyalty.LOYALTY_REDEMPTIONS_MAX);
    expect(capped.hasMore).toBe(true);
    expect(capped.redemptions[0].maskedCode).toBe('••••0101');
    expect(capped.redemptions[99].maskedCode).toBe('••••0002');
    await q`DELETE FROM loyalty_stays WHERE confirmation_code = 'ZQ42ECAP0001'`;
    const hundred = await loadRedemptions();
    expect([hundred.redemptions.length, hundred.hasMore]).toEqual([100, false]);
    await q`DELETE FROM loyalty_stays WHERE confirmation_code = 'ZQ42ECAP0002'`;
    const ninetyNine = await loadRedemptions();
    expect([ninetyNine.redemptions.length, ninetyNine.hasMore]).toEqual([99, false]);
  });

  it('T42e2-I2: the typed routes, a placed hold and the mail passes all list an award booking, and a cancellation unlists it', async () => {
    const { hp, ap, mH, mA, hMember, aMember } = await world();
    const [d10, d12, d20, d27] = [await pgDay(10), await pgDay(12), await pgDay(20), await pgDay(27)];
    // Typed stay: listed; a price; cancelled (unlisted); booked again with its price.
    const stayBody = { membershipId: mH, confirmationCode: 'ZQ42ETYPED01', checkIn: d10, checkOut: d12, property: null, state: 'booked', award: true };
    expect((await typedStay(stayBody)).status).toBe(201);
    const id = await idOf('ZQ42ETYPED01');
    expect((await patch(id, { cashPrice: PRICE_A })).status).toBe(200);
    expect((await typedStay({ ...stayBody, state: 'cancelled' })).status).toBe(200);
    expect(await entryOf('ZQ42ETYPED01')).toBeUndefined();
    expect((await typedStay(stayBody)).status).toBe(200);
    expect(await entryOf('ZQ42ETYPED01')).toMatchObject({ id, cashPrice: PRICE_A, cashPriceSource: 'typed' });
    // Typed false, then corrected to true: listed with no price. An award-null typed write: nothing.
    expect((await typedStay({ ...stayBody, confirmationCode: 'ZQ42ETYPED02', award: false })).status).toBe(201);
    expect(await entryOf('ZQ42ETYPED02')).toBeUndefined();
    expect((await typedStay({ ...stayBody, confirmationCode: 'ZQ42ETYPED02', award: true })).status).toBe(200);
    expect(await entryOf('ZQ42ETYPED02')).toMatchObject({ cashPrice: null, cashPriceSource: null });
    expect((await typedStay({ ...stayBody, confirmationCode: 'ZQ42ETYPED03', award: null })).status).toBe(201);
    expect(await entryOf('ZQ42ETYPED03')).toBeUndefined();

    // A held hotel item with award true, placed by hand: listed, with no price.
    const key = sha('zq42e-redeem-held-1');
    const booking = { kind: 'hotel_booked', property: 'ZQ42E Held Inn', checkIn: d10, checkOut: d12, code: 'ZQ42EHELD001', award: true };
    const heldId = (await q<{ id: number }>`
      INSERT INTO loyalty_inbox_booking_reads (dedupe_key, program_id, received_on, state, attempts, kind, program_check, read_on, reason, suffix, booking)
      VALUES (${key}, ${hp}, CURRENT_DATE - 1, 'pending', 1, 'hotel_booked', 'not_stated', CURRENT_DATE, 'no_suffix', NULL, ${JSON.stringify(booking)}::jsonb)
      RETURNING id`)[0].id;
    expect(await entryOf('ZQ42EHELD001')).toBeUndefined();
    expect((await place(heldId, mH)).status).toBe(200);
    expect(await entryOf('ZQ42EHELD001')).toMatchObject({ kind: 'stay', cashPrice: null });

    // A recorded hotel mail lists; a later cancellation mail unlists; an award-null mail never lists.
    await mail(hp, 'h-book', { day: -3, memberId: hMember });
    await mail(hp, 'h-null', { day: -3, memberId: hMember });
    install({
      'h-book': hotel({ confirmationCode: 'ZQ42EMAIL001', checkIn: d10, checkOut: d12 }),
      'h-null': hotel({ confirmationCode: 'ZQ42EMAIL002', checkIn: d10, checkOut: d12, award: null }),
    });
    expect((await runHotel()).recorded).toBe(2);
    expect(await entryOf('ZQ42EMAIL001')).toBeDefined();
    expect(await entryOf('ZQ42EMAIL002')).toBeUndefined();
    await mail(hp, 'h-cancel', { day: -1, memberId: hMember });
    install({ 'h-cancel': hotel({ kind: 'hotel_cancelled', confirmationCode: 'ZQ42EMAIL001', checkIn: d10, checkOut: d12 }) });
    expect((await runHotel()).recorded).toBe(1);
    expect(await entryOf('ZQ42EMAIL001')).toBeUndefined();

    // Typed legs: two of one code are one entry. A flight mail lists its booking.
    const leg = { membershipId: mA, confirmationCode: 'ZQ42ELEGS001', flightDate: d20, origin: 'JFK', destination: 'LHR', carrier: 'ZQ', flightNumber: '21', state: 'booked', award: true };
    expect((await typedLeg(leg)).status).toBe(201);
    expect((await typedLeg({ ...leg, flightDate: d27, origin: 'LHR', destination: 'JFK', flightNumber: '22' })).status).toBe(201);
    expect((await loadRedemptions()).redemptions.filter((r) => r.maskedCode === masked('ZQ42ELEGS001'))).toHaveLength(1);
    expect((await typedLeg({ ...leg, confirmationCode: 'ZQ42ELEGS002', award: false })).status).toBe(201);
    expect(await entryOf('ZQ42ELEGS002')).toBeUndefined();
    await mail(ap, 'f-book', { day: -1, memberId: aMember });
    install({ 'f-book': fly({ confirmationCode: 'ZQ42EFMAIL01', segments: [{ flightDate: d20, origin: 'SFO', destination: 'NRT', carrier: 'ZQ', flightNumber: '88' }] }) });
    expect((await runFlight()).recorded).toBe(1);
    expect(await entryOf('ZQ42EFMAIL01')).toMatchObject({ kind: 'flight', origin: 'SFO', destination: 'NRT' });
    expect(H.built).toBe(0);
  });

  it('T42e2-I3: a typed price is stored exactly as sent with source typed, every non-canonical spelling is refused, and nothing leaks', async () => {
    const { mH } = await world();
    const code = 'ZQ42EPRICE01';
    SECRETS.push(code);
    await rawStay(mH, code, 100, true);
    const id = await idOf(code);
    const set = await patch(id, { cashPrice: PRICE_A });
    expect(set.status).toBe(200);
    expect(set.body.data).toMatchObject({ id, cashPrice: PRICE_A, cashPriceSource: 'typed' });
    expect(schema('LoyaltyRedemptionResponseSchema').safeParse(set.body).success).toBe(true);
    expect(await entryOf(code)).toMatchObject({ cashPrice: PRICE_A, cashPriceSource: 'typed' });
    // A typed price replaces one from mail or a screenshot.
    expect((await confirm(id, { cashPrice: PRICE_B })).body.data).toMatchObject({ cashPriceSource: 'screenshot' });
    expect((await patch(id, { cashPrice: PRICE_C })).body.data).toMatchObject({ cashPrice: PRICE_C, cashPriceSource: 'typed' });
    const cleared = await patch(id, { cashPrice: null });
    expect(cleared.body.data).toMatchObject({ cashPrice: null, cashPriceSource: null });
    expect((await patch(id, { cashPrice: PRICE_A })).status).toBe(200);

    const refusals: [string, unknown][] = [
      ['zero', '0.00'], ['a negative', `-${PRICE_D}`], ['one decimal place', PRICE_D.slice(0, -1)], ['no decimal part', '44'],
      ['three decimals', `${PRICE_D}4`], ['exponent', '4.4e1'], ['empty', ''], ['a leading space', ` ${PRICE_D}`],
      ['a leading zero', `0${PRICE_D}`], ['a separator', [['4', '444'].join(','), '44'].join('.')], ['seven integer digits', `${'4'.repeat(7)}.44`],
      ['a JSON number', 44.4],
    ];
    for (const [what, cashPrice] of refusals) {
      const r = await patch(id, { cashPrice });
      expect([r.status, r.body.error?.code], what).toEqual([400, 'INVALID_INPUT']);
      if (typeof cashPrice === 'string' && cashPrice.trim() !== '') expect(r.text, what).not.toContain(cashPrice.trim());
      expect(r.text, what).not.toContain(code);
    }
    for (const [what, body] of [['an unknown key', { cashPrice: PRICE_D, note: 'x' }], ['an empty object', {}], ['a source', { cashPrice: PRICE_D, source: 'email' }],
      ['a price source', { cashPrice: PRICE_D, cashPriceSource: 'email' }], ['a state', { state: 'cancelled' }]] as [string, unknown][]) {
      const r = await patch(id, body);
      expect([r.status, r.body.error?.code], what).toEqual([400, 'INVALID_INPUT']);
    }
    const missing = await patch(2 ** 30, { cashPrice: PRICE_D });
    expect([missing.status, missing.body.error?.code]).toEqual([404, 'NOT_FOUND']);
    expect((await patch('zq42e', { cashPrice: PRICE_D })).status).toBe(400);
    expect((await patch(id, { cashPrice: PRICE_D }, null)).status).toBe(401);
    const scoped = await patch(id, { cashPrice: PRICE_D }, readTok);
    expect([scoped.status, scoped.body.error?.code]).toEqual([403, 'INSUFFICIENT_SCOPE']);
    expect(await entryOf(code)).toMatchObject({ cashPrice: PRICE_A, cashPriceSource: 'typed' });

    // Not listed: refused and kept; listed again, the price is still there.
    await q`UPDATE loyalty_stays SET state = 'cancelled' WHERE confirmation_code = ${code}`;
    const unlisted = await patch(id, { cashPrice: PRICE_D });
    expect([unlisted.status, unlisted.body.error?.code]).toEqual([400, 'INVALID_INPUT']);
    expect(unlisted.text).not.toContain(PRICE_D);
    expect((await patch(id, { cashPrice: null })).status).toBe(400);
    await q`UPDATE loyalty_stays SET state = 'booked' WHERE confirmation_code = ${code}`;
    expect(await entryOf(code)).toMatchObject({ id, cashPrice: PRICE_A, cashPriceSource: 'typed' });
    for (const text of heard) expect(text).not.toContain(code);
  });

  it('T42e2-I4: an instrument is linked only by a tap, only when eligible by all six rules, all or nothing, once under concurrency', async () => {
    const { mH, mA } = await world();
    const other = await holder((await q<{ p: number }>`SELECT program_id AS p FROM loyalty_memberships WHERE id = ${mH}`)[0].p, 'ZQ42E Core Other');
    const code = 'ZQ42ELINKS01';
    await rawStay(mH, code, 100, true);
    const id = await idOf(code);
    const freeNight = await instrument(mH, 'free_night', 'ZQ42E free night A');
    const otherMembership = await instrument(other.m, 'free_night', 'ZQ42E free night elsewhere');
    const used = await instrument(mH, 'free_night', 'ZQ42E used night', { used: -3 });
    const companion = await instrument(mH, 'companion_fare', 'ZQ42E companion on a hotel');
    const expired = await instrument(mH, 'free_night', 'ZQ42E expired night', { expires: -1 });
    const notIssued = await instrument(mH, 'free_night', 'ZQ42E future night', { issued: 1 });
    const credit = await instrument(mH, 'travel_credit', 'ZQ42E travel credit');
    const otherKind = await instrument(mH, 'other', 'ZQ42E other thing');
    SECRETS.push('ZQ42E free night A', 'ZQ42E travel credit', 'ZQ42E companion on a hotel');
    const all = [freeNight, otherMembership, used, companion, expired, notIssued, credit, otherKind];
    expect((await entryOf(code))?.eligibleInstrumentIds).toEqual([freeNight, credit, otherKind].sort((a, b) => a - b));

    // A flight redemption: a companion fare fits, a free night never does.
    await rawLeg(mA, 'ZQ42EFLINK01', 100, '1', true);
    const flightId = await idOf('ZQ42EFLINK01');
    const fNight = await instrument(mA, 'free_night', 'ZQ42E airline free night');
    const fCompanion = await instrument(mA, 'companion_fare', 'ZQ42E companion fare');
    expect((await entryOf('ZQ42EFLINK01'))?.eligibleInstrumentIds).toEqual([fCompanion]);
    expect((await patch(flightId, { instrumentId: fNight })).status).toBe(400);

    // With exactly one eligible and no request, nothing is linked: not on a read, and not on a write
    // that names only a price (the one place an automatic link could hide).
    expect((await entryOf('ZQ42EFLINK01'))?.instrumentId).toBeNull();
    expect((await patch(flightId, { cashPrice: PRICE_A })).body.data).toMatchObject({ instrumentId: null, cashPrice: PRICE_A });
    expect((await entryOf('ZQ42EFLINK01'))?.instrumentId).toBeNull();
    expect(await usedOn(fCompanion)).toBeNull();

    // Every ineligible one is refused and changes nothing, the price included (all or nothing).
    expect((await patch(id, { cashPrice: PRICE_A })).status).toBe(200);
    const before = await Promise.all(all.map(usedOn));
    for (const bad of [otherMembership, used, companion, expired, notIssued, 2 ** 30]) {
      const r = await patch(id, { instrumentId: bad, cashPrice: PRICE_B });
      expect([r.status, r.body.error?.code], `instrument ${bad}`).toEqual([400, 'INVALID_INPUT']);
      expect(await entryOf(code), `instrument ${bad}`).toMatchObject({ instrumentId: null, cashPrice: PRICE_A });
      expect(await Promise.all(all.map(usedOn))).toEqual(before);
    }

    // Link: used today, gone from the eligible lists, read back through the instruments.
    const linked = await patch(id, { instrumentId: freeNight });
    expect(linked.status).toBe(200);
    expect(linked.body.data).toMatchObject({ instrumentId: freeNight });
    expect(await usedOn(freeNight)).toBe(await today());
    expect((await entryOf(code))?.eligibleInstrumentIds).toEqual([credit, otherKind]);
    // Naming the held instrument again changes nothing.
    await q`UPDATE loyalty_instruments SET used_on = CURRENT_DATE - 2 WHERE id = ${freeNight}`;
    expect((await patch(id, { instrumentId: freeNight })).status).toBe(200);
    expect(await usedOn(freeNight)).toBe(await pgDay(-2));
    // Replace: the old one is released, the new one used today.
    expect((await patch(id, { instrumentId: credit })).status).toBe(200);
    expect([await usedOn(freeNight), await usedOn(credit)]).toEqual([null, await today()]);
    // Unlink: the held one only is released; it is eligible again.
    const usedBefore = await usedOn(used);
    expect((await patch(id, { instrumentId: null })).body.data).toMatchObject({ instrumentId: null });
    expect(await usedOn(credit)).toBeNull();
    expect(await usedOn(used)).toBe(usedBefore);
    expect((await entryOf(code))?.eligibleInstrumentIds).toEqual([freeNight, credit, otherKind]);

    // A cleared used_on leaves the link: another listed redemption cannot take it.
    const second = 'ZQ42ELINKS02';
    await rawStay(mH, second, 120, true);
    const secondId = await idOf(second);
    expect((await patch(id, { instrumentId: freeNight })).status).toBe(200);
    await q`UPDATE loyalty_instruments SET used_on = NULL WHERE id = ${freeNight}`;
    expect((await entryOf(code))?.instrumentId).toBe(freeNight);
    expect((await entryOf(second))?.eligibleInstrumentIds).not.toContain(freeNight);
    expect((await patch(secondId, { instrumentId: freeNight })).status).toBe(400);
    // Cancelled: unlisted, the link and used_on kept; with used_on cleared it may move elsewhere.
    await q`UPDATE loyalty_instruments SET used_on = CURRENT_DATE WHERE id = ${freeNight}`;
    await q`UPDATE loyalty_stays SET state = 'cancelled' WHERE confirmation_code = ${code}`;
    expect(await entryOf(code)).toBeUndefined();
    expect(await usedOn(freeNight)).toBe(await today());
    expect((await patch(secondId, { instrumentId: freeNight })).status).toBe(400);
    await q`UPDATE loyalty_instruments SET used_on = NULL WHERE id = ${freeNight}`;
    expect((await entryOf(second))?.eligibleInstrumentIds).toContain(freeNight);
    expect((await patch(secondId, { instrumentId: freeNight })).body.data).toMatchObject({ instrumentId: freeNight });
    await q`UPDATE loyalty_stays SET state = 'booked' WHERE confirmation_code = ${code}`;
    expect((await entryOf(code))?.instrumentId).toBeNull();

    // Two taps at once, one instrument, two redemptions of the same membership: exactly one wins.
    const third = 'ZQ42ELINKS03';
    await rawStay(mH, third, 140, true);
    const thirdId = await idOf(third);
    const [a, b] = await Promise.all([patch(id, { instrumentId: otherKind }), patch(thirdId, { instrumentId: otherKind })]);
    expect([a.status, b.status].sort()).toEqual([200, 400]);
    const holders = (await loadRedemptions()).redemptions.filter((r) => r.instrumentId === otherKind);
    expect(holders).toHaveLength(1);
  });

  it('T42e2-I5: the payloads and every answer parse strictly and carry no full code or member number; no log line holds a secret', async () => {
    const { mH, mA } = await world();
    // The same code in two programs: two entries, each under its own membership.
    const shared = 'ZQ42ESHARED01';
    SECRETS.push(shared, 'ZQ42ESHARED02');
    await rawStay(mH, shared, 100, true);
    await rawLeg(mA, shared, 90, '1', true);
    await rawStay(mH, 'ZQ42ESHARED02', 80, true);
    const payload = await loadRedemptions();
    expect(schema('LoyaltyRedemptionsSchema').safeParse(payload).success).toBe(true);
    const sharedEntries = payload.redemptions.filter((r) => r.maskedCode === masked(shared));
    expect(sharedEntries.map((r) => [r.kind, r.membershipId]).sort()).toEqual([['flight', mA], ['stay', mH]]);
    await target(mH, { nights: 20 });
    const elite = await loadElite();
    expect(schema('LoyaltyEliteSchema').safeParse(elite).success).toBe(true);
    const id = sharedEntries[0].id;
    const answers = [
      await patch(id, { cashPrice: PRICE_A }), await confirm(id, { cashPrice: PRICE_B }), await target(mH, { nights: 30 }),
    ];
    withKey();
    H.cash = () => ({ ok: true, reading: { cashPrice: PRICE_C, cashPriceCurrency: 'USD', note: MODEL_TEXT } });
    answers.push(await shoot(id, jpeg()));
    for (const r of answers) expect(r.status).toBe(200);
    expect(schema('LoyaltyCashRateReadResponseSchema').safeParse(answers[3].body).success).toBe(true);
    expect(schema('LoyaltyEliteTargetResponseSchema').safeParse(answers[2].body).success).toBe(true);
    for (const text of [JSON.stringify(payload), JSON.stringify(elite), ...heard]) {
      for (const s of [shared, 'ZQ42ESHARED02', NUMBER, 'member_number', 'memberNumber', MODEL_TEXT, IMAGE_CANARY]) expect(text).not.toContain(s);
    }
    logsClean();
  });

  it('T42e2-I6: no redemption or target write changes a stay, a leg, a read row or a membership, or any instrument column but the linked used_on', async () => {
    const { hp, mH } = await world();
    const stayId = await rawStay(mH, 'ZQ42EREACH01', 100, true);
    const key = sha('zq42e-reach-read');
    await q`INSERT INTO loyalty_inbox_booking_reads (dedupe_key, program_id, received_on, state, attempts, kind, program_check, read_on, resolved_on, stay_id, membership_id)
            VALUES (${key}, ${hp}, CURRENT_DATE - 1, 'recorded', 1, 'hotel_booked', 'not_stated', CURRENT_DATE, CURRENT_DATE, ${stayId}, ${mH})`;
    const inst = await instrument(mH, 'free_night', 'ZQ42E reach night');
    const spare = await instrument(mH, 'other', 'ZQ42E reach spare');
    const snapshot = async () => ({
      stays: (await q<{ t: string }>`SELECT s::text AS t FROM loyalty_stays s WHERE s.membership_id = ${mH} ORDER BY id`).map((r) => r.t),
      legs: (await q<{ t: string }>`SELECT s::text AS t FROM loyalty_segments s WHERE s.program_id IN (SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42E%') ORDER BY id`).map((r) => r.t),
      reads: (await q<{ t: string }>`SELECT r::text AS t FROM loyalty_inbox_booking_reads r WHERE r.program_id = ${hp}`).map((r) => r.t),
      flightReads: (await q<{ n: number }>`SELECT count(*)::int AS n FROM loyalty_inbox_flight_reads`)[0].n,
      memberships: (await q<{ t: string }>`SELECT m::text AS t FROM loyalty_memberships m WHERE m.id = ${mH}`).map((r) => r.t),
      instruments: (await q<{ t: string }>`SELECT (to_jsonb(i) - 'used_on')::text AS t FROM loyalty_instruments i WHERE i.membership_id = ${mH} ORDER BY id`).map((r) => r.t),
      spareUsed: await usedOn(spare),
    });
    const start = await snapshot();
    const id = await idOf('ZQ42EREACH01');
    expect((await patch(id, { cashPrice: PRICE_A, instrumentId: inst })).status).toBe(200);
    expect((await confirm(id, { cashPrice: PRICE_B })).status).toBe(200);
    expect((await patch(id, { instrumentId: null })).status).toBe(200);
    expect((await target(mH, { nights: 10 })).status).toBe(200);
    expect((await target(mH, { nights: null })).status).toBe(200);
    expect(await snapshot()).toEqual(start);
  });

  it('T42e2-I7: a printed USD price fills an empty price on an applied award booking only, padded, never rounded, never over another price', async () => {
    const { hp, ap, mH, mA, hMember, aMember } = await world();
    const [d10, d12, d20, d27] = [await pgDay(10), await pgDay(12), await pgDay(20), await pgDay(27)];
    const grouped = [['5', '555'].join(','), '55'].join('.');
    const variants: [string, Record<string, unknown>, string | null][] = [
      ['ok', { cashPrice: PRICE_A, cashPriceCurrency: 'USD' }, PRICE_A],
      ['onedec', { cashPrice: '7.7', cashPriceCurrency: 'usd' }, '7.70'],
      ['int', { cashPrice: '77', cashPriceCurrency: ' USD ' }, '77.00'],
      ['eur', { cashPrice: PRICE_A, cashPriceCurrency: 'EUR' }, null],
      ['nocur', { cashPrice: PRICE_A, cashPriceCurrency: null }, null],
      ['grouped', { cashPrice: grouped, cashPriceCurrency: 'USD' }, null],
      ['three', { cashPrice: '55.555', cashPriceCurrency: 'USD' }, null],
      ['zero', { cashPrice: '0.00', cashPriceCurrency: 'USD' }, null],
      ['symbol', { cashPrice: ['$', '55'].join(''), cashPriceCurrency: 'USD' }, null],
      ['seven', { cashPrice: '5'.repeat(7), cashPriceCurrency: 'USD' }, null],
    ];
    const answers: Record<string, unknown> = {};
    for (const [mark, price] of variants) {
      await mail(hp, mark, { day: -5, memberId: hMember });
      answers[mark] = hotel({ confirmationCode: `ZQ42EPRINT${mark.toUpperCase()}`, checkIn: d10, checkOut: d12, ...price });
    }
    // Cash or unstated bookings with a price: nothing listed, nothing stored.
    await mail(hp, 'cash', { day: -5, memberId: hMember });
    answers.cash = hotel({ confirmationCode: 'ZQ42EPRINTCASH', checkIn: d10, checkOut: d12, award: false, cashPrice: PRICE_A, cashPriceCurrency: 'USD' });
    await mail(hp, 'unstated', { day: -5, memberId: hMember });
    answers.unstated = hotel({ confirmationCode: 'ZQ42EPRINTUNST', checkIn: d10, checkOut: d12, award: null, cashPrice: PRICE_A, cashPriceCurrency: 'USD' });
    // A held mail (no forwarder, no suffix) with a price.
    await mail(hp, 'held', { day: -5 });
    answers.held = hotel({ confirmationCode: 'ZQ42EPRINTHELD', checkIn: d10, checkOut: d12, cashPrice: PRICE_A, cashPriceCurrency: 'USD' });
    // An empty-price booking that a later mail fills, and three that a later mail must not move.
    for (const mark of ['fill', 'keeptyped', 'keepshot', 'keepmail']) {
      await mail(hp, mark, { day: -5, memberId: hMember });
      answers[mark] = hotel({ confirmationCode: `ZQ42EPRINT${mark.toUpperCase()}`, checkIn: d10, checkOut: d12, ...(mark === 'keepmail' ? { cashPrice: PRICE_A, cashPriceCurrency: 'USD' } : {}) });
    }
    install(answers);
    const first = await runHotel();
    expect(first.recorded).toBe(variants.length + 2 + 4);
    expect(first.queued).toBe(1);
    expect(H.mailReads).toBe(first.read);
    for (const [mark, , want] of variants) {
      const e = await entryOf(`ZQ42EPRINT${mark.toUpperCase()}`);
      expect(e, mark).toBeDefined();
      expect([e?.cashPrice, e?.cashPriceSource], mark).toEqual(want === null ? [null, null] : [want, 'email']);
    }
    expect(await entryOf('ZQ42EPRINTCASH')).toBeUndefined();
    expect(await entryOf('ZQ42EPRINTUNST')).toBeUndefined();
    // Turned award by a typed correction, the cash and unstated stays show no price.
    for (const c of ['ZQ42EPRINTCASH', 'ZQ42EPRINTUNST']) {
      await q`UPDATE loyalty_stays SET award = true WHERE confirmation_code = ${c}`;
      expect(await entryOf(c), c).toMatchObject({ cashPrice: null });
    }
    expect((await patch(await idOf('ZQ42EPRINTKEEPTYPED'), { cashPrice: PRICE_C })).status).toBe(200);
    expect((await confirm(await idOf('ZQ42EPRINTKEEPSHOT'), { cashPrice: PRICE_C })).status).toBe(200);

    // Later, strictly newer mails: fill the empty one, move none of the others; a stale and a cancellation write nothing.
    const later: Record<string, unknown> = {};
    for (const mark of ['fill', 'keeptyped', 'keepshot', 'keepmail']) {
      await mail(hp, `${mark}2`, { day: -1, memberId: hMember });
      later[`${mark}2`] = hotel({ confirmationCode: `ZQ42EPRINT${mark.toUpperCase()}`, checkIn: d10, checkOut: d12, cashPrice: PRICE_B, cashPriceCurrency: 'USD' });
    }
    await mail(hp, 'stale', { day: -9, memberId: hMember });
    later.stale = hotel({ confirmationCode: 'ZQ42EPRINTEUR', checkIn: d10, checkOut: d12, cashPrice: PRICE_B, cashPriceCurrency: 'USD' });
    await mail(hp, 'cancel', { day: -1, memberId: hMember });
    later.cancel = hotel({ kind: 'hotel_cancelled', confirmationCode: 'ZQ42EPRINTNOCUR', checkIn: d10, checkOut: d12, cashPrice: PRICE_B, cashPriceCurrency: 'USD' });
    install(later);
    const second = await runHotel();
    expect([second.recorded, second.stale]).toEqual([5, 1]);
    expect(await entryOf('ZQ42EPRINTFILL')).toMatchObject({ cashPrice: PRICE_B, cashPriceSource: 'email' });
    expect(await entryOf('ZQ42EPRINTKEEPTYPED')).toMatchObject({ cashPrice: PRICE_C, cashPriceSource: 'typed' });
    expect(await entryOf('ZQ42EPRINTKEEPSHOT')).toMatchObject({ cashPrice: PRICE_C, cashPriceSource: 'screenshot' });
    expect(await entryOf('ZQ42EPRINTKEEPMAIL')).toMatchObject({ cashPrice: PRICE_A, cashPriceSource: 'email' });
    expect(await entryOf('ZQ42EPRINTEUR')).toMatchObject({ cashPrice: null });
    expect(await entryOf('ZQ42EPRINTNOCUR')).toBeUndefined();
    await q`UPDATE loyalty_stays SET state = 'booked' WHERE confirmation_code = 'ZQ42EPRINTNOCUR'`;
    expect(await entryOf('ZQ42EPRINTNOCUR')).toMatchObject({ cashPrice: null });

    // The held mail keeps no price: its object holds exactly its keys, and once placed the stay has none.
    const held = (await q<{ id: number; booking: Record<string, unknown> }>`SELECT id, booking FROM loyalty_inbox_booking_reads WHERE state = 'pending' AND program_id = ${hp}`)[0];
    expect(Object.keys(held.booking).sort()).toEqual(['award', 'checkIn', 'checkOut', 'code', 'kind', 'property']);
    expect((await place(held.id, mH)).status).toBe(200);
    expect(await entryOf('ZQ42EPRINTHELD')).toMatchObject({ cashPrice: null, cashPriceSource: null });

    // Flights: one price per booking, however many legs; a cancellation writes none; a mixed booking takes one.
    const legs = [
      { flightDate: d20, origin: 'JFK', destination: 'LHR', carrier: 'ZQ', flightNumber: '31' },
      { flightDate: d27, origin: 'LHR', destination: 'JFK', carrier: 'ZQ', flightNumber: '32' },
    ];
    await rawLeg(mA, 'ZQ42EFPRMIX1', 300, '39', false);
    await q`UPDATE loyalty_segments SET flight_date = CURRENT_DATE + 15 WHERE confirmation_code = 'ZQ42EFPRMIX1'`;
    await mail(ap, 'f-two', { day: -2, memberId: aMember });
    await mail(ap, 'f-mixed', { day: -2, memberId: aMember });
    await mail(ap, 'f-cancel', { day: -2, memberId: aMember });
    install({
      'f-two': fly({ confirmationCode: 'ZQ42EFPRTWO1', segments: legs, cashPrice: '88.8', cashPriceCurrency: 'USD' }),
      'f-mixed': fly({ confirmationCode: 'ZQ42EFPRMIX1', segments: [legs[0]], cashPrice: PRICE_D, cashPriceCurrency: 'USD' }),
      'f-cancel': fly({ kind: 'flight_cancelled', confirmationCode: 'ZQ42EFPRCAN1', segments: legs, cashPrice: PRICE_D, cashPriceCurrency: 'USD' }),
    });
    const flights = await runFlight();
    expect(flights.recorded).toBe(3);
    expect((await loadRedemptions()).redemptions.filter((r) => r.maskedCode === masked('ZQ42EFPRTWO1'))).toEqual([
      expect.objectContaining({ cashPrice: '88.80', cashPriceSource: 'email' }),
    ]);
    expect(await entryOf('ZQ42EFPRMIX1')).toMatchObject({ cashPrice: PRICE_D, cashPriceSource: 'email' });
    expect(await entryOf('ZQ42EFPRCAN1')).toBeUndefined();
    await q`UPDATE loyalty_segments SET state = 'booked' WHERE confirmation_code = 'ZQ42EFPRCAN1'`;
    expect(await entryOf('ZQ42EFPRCAN1')).toMatchObject({ cashPrice: null });
    // Every answer was a fake: no SDK client was ever built.
    expect(H.built).toBe(0);
  });

  it('T42e2-I8: the cash-rate read refuses before it reads, proposes a cleaned price and writes nothing; the confirm stores source screenshot', async () => {
    const { mH } = await world();
    const code = 'ZQ42ESHOTS01';
    SECRETS.push(code);
    await rawStay(mH, code, 100, true);
    const id = await idOf(code);
    expect((await patch(id, { cashPrice: PRICE_A })).status).toBe(200);
    await rawStay(mH, 'ZQ42ESHOTS02', 120, true);
    const unlistedId = await idOf('ZQ42ESHOTS02');
    await q`UPDATE loyalty_stays SET award = false WHERE confirmation_code = 'ZQ42ESHOTS02'`;
    const tables = async () => (await q<{ t: string }>`SELECT coalesce(string_agg(r::text, '|' ORDER BY r.id), '') AS t FROM loyalty_redemptions r`)[0].t
      + (await q<{ t: string }>`SELECT coalesce(string_agg(s::text, '|' ORDER BY s.id), '') AS t FROM loyalty_stays s`)[0].t;
    const before = await tables();

    withKey();
    H.cash = () => ({ ok: true, reading: { cashPrice: PRICE_B, cashPriceCurrency: 'USD' } });
    const refused: [string, () => Promise<Answer>, number][] = [
      ['no credential', () => shoot(id, jpeg(), null), 401],
      ['a read-scope token', () => shoot(id, jpeg(), readTok), 403],
      ['an unknown id', () => shoot(2 ** 30, jpeg()), 404],
      ['a bad id', () => shoot('zq42e', jpeg()), 400],
      ['a redemption not listed', () => shoot(unlistedId, jpeg()), 400],
      ['an oversize body', () => shoot(id, new Uint8Array(MAX_RECEIPT_BYTES + 1).fill(0xff)), 413],
      ['bytes that are not an image', () => shoot(id, new Uint8Array(Buffer.from('ZQ42E not an image at all'))), 400],
    ];
    for (const [what, run, status] of refused) {
      const r = await run();
      expect(r.status, what).toBe(status);
      expect(H.cashReads, what).toBe(0);
    }
    noKey();
    const disabled = await shoot(id, jpeg());
    expect([disabled.status, disabled.body.data]).toEqual([200, { outcome: 'disabled', errorCode: null, cashPrice: null }]);
    expect(H.cashReads).toBe(0);

    withKey();
    const proposals: [Record<string, unknown>, string | null][] = [
      [{ cashPrice: PRICE_B, cashPriceCurrency: 'USD' }, PRICE_B],
      [{ cashPrice: '6.6', cashPriceCurrency: 'USD' }, '6.60'],
      [{ cashPrice: PRICE_B, cashPriceCurrency: 'GBP' }, null],
      [{ cashPrice: [['6', '666'].join(','), '66'].join('.'), cashPriceCurrency: 'USD' }, null],
      [{ cashPrice: '66.666', cashPriceCurrency: 'USD' }, null],
      [{ cashPrice: '0', cashPriceCurrency: 'USD' }, null],
    ];
    for (const [reading, want] of proposals) {
      H.cash = () => ({ ok: true, reading });
      const r = await shoot(id, jpeg());
      expect([r.status, r.body.data], JSON.stringify(reading)).toEqual([200, { outcome: 'read', errorCode: null, cashPrice: want }]);
    }
    H.cash = () => ({ ok: false, code: 'rate_limited' });
    expect((await shoot(id, jpeg())).body.data).toEqual({ outcome: 'error', errorCode: 'rate_limited', cashPrice: null });
    expect(await tables()).toBe(before);
    expect(await entryOf(code)).toMatchObject({ cashPrice: PRICE_A, cashPriceSource: 'typed' });

    // Confirm: stores source screenshot, replacing typed; never reads; refusals change nothing.
    const reads = H.cashReads;
    const ok = await confirm(id, { cashPrice: PRICE_C });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ id, cashPrice: PRICE_C, cashPriceSource: 'screenshot' });
    const stored = await tables();
    for (const [what, body] of [['null', { cashPrice: null }], ['non-canonical', { cashPrice: '6.6' }], ['a source', { cashPrice: PRICE_D, source: 'typed' }],
      ['an extra key', { cashPrice: PRICE_D, note: 'x' }]] as [string, unknown][]) {
      const r = await confirm(id, body);
      expect([r.status, r.body.error?.code], what).toEqual([400, 'INVALID_INPUT']);
      expect(r.text, what).not.toContain(PRICE_D);
    }
    expect((await confirm(unlistedId, { cashPrice: PRICE_D })).status).toBe(400);
    expect((await confirm(2 ** 30, { cashPrice: PRICE_D })).status).toBe(404);
    expect((await confirm(id, { cashPrice: PRICE_D }, null)).status).toBe(401);
    expect((await confirm(id, { cashPrice: PRICE_D }, readTok)).status).toBe(403);
    expect(await tables()).toBe(stored);
    expect(H.cashReads).toBe(reads);
    for (const text of heard) expect(text).not.toContain(code);
    expect(H.built).toBe(0);
  });

  it('T42e2-I9: a typed hotel target shows against 42e1\'s counted nights this year, lapses in a later year, and is refused for anything else', async () => {
    const { mH, mA } = await world();
    const second = await holder((await q<{ p: number }>`SELECT program_id AS p FROM loyalty_memberships WHERE id = ${mH}`)[0].p, 'ZQ42E Core Second');
    const none = await holder((await q<{ p: number }>`SELECT program_id AS p FROM loyalty_memberships WHERE id = ${mH}`)[0].p, 'ZQ42E Core Third');
    await stayAround(mH, 'ZQ42EELITE01', 0, 3);
    await stayAround(mH, 'ZQ42EELITE02', 0, 2, 'booked', true);
    await stayAround(mH, 'ZQ42EELITE03', 5, 4);
    await stayAround(mH, 'ZQ42EELITE04', 0, 6, 'cancelled');
    await q`INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, state, source)
            SELECT id, program_id, 'ZQ42EELITE05', date_trunc('year', CURRENT_DATE)::date - 5, date_trunc('year', CURRENT_DATE)::date - 1, 'booked', 'typed'
              FROM loyalty_memberships WHERE id = ${mH}`;
    const counted = async (m: number) => (await loadBookings()).nights.find((n) => n.membershipId === m)?.nightsThisYear;

    const set = await target(mH, { nights: 40 });
    expect([set.status, set.body.data]).toEqual([200, { membershipId: mH, nights: 40 }]);
    expect((await target(second.m, { nights: 30 })).status).toBe(200);
    let elite = await loadElite();
    expect(elite.progress).toEqual([
      { membershipId: mH, targetNights: 40, nightsThisYear: 5 },
      { membershipId: second.m, targetNights: 30, nightsThisYear: null },
    ]);
    expect(elite.progress[0].nightsThisYear).toBe(await counted(mH));
    expect(elite.progress.find((p) => p.membershipId === none.m)).toBeUndefined();

    // Refusals leave the stored target as it was.
    const refusals: [string, number, unknown, number][] = [
      ['an airline membership', mA, { nights: 40 }, 400], ['zero', mH, { nights: 0 }, 400], ['366', mH, { nights: 366 }, 400],
      ['a fraction', mH, { nights: 1.5 }, 400], ['a string', mH, { nights: '40' }, 400], ['an extra key', mH, { nights: 40, tier: 'x' }, 400],
      ['an unknown membership', 2 ** 30, { nights: 40 }, 404],
    ];
    for (const [what, m, body, status] of refusals) expect((await target(m, body)).status, what).toBe(status);
    expect((await target(mH, { nights: 40 }, null)).status).toBe(401);
    expect((await target(mH, { nights: 40 }, readTok)).status).toBe(403);
    const cleared = await target(none.m, { nights: null });
    expect([cleared.status, cleared.body.data]).toEqual([200, { membershipId: none.m, nights: null }]);
    expect((await loadElite()).progress.map((p) => p.targetNights)).toEqual([40, 30]);

    // Replace, clear, lapse and return.
    expect((await target(mH, { nights: 50 })).status).toBe(200);
    expect((await loadElite()).progress[0].targetNights).toBe(50);
    expect((await target(second.m, { nights: null })).status).toBe(200);
    expect((await loadElite()).progress.map((p) => p.membershipId)).toEqual([mH]);
    await q`UPDATE loyalty_elite_targets SET stated_year = EXTRACT(YEAR FROM CURRENT_DATE)::int - 1 WHERE membership_id = ${mH}`;
    expect((await loadElite()).progress).toEqual([]);
    expect((await q<{ n: number }>`SELECT count(*)::int AS n FROM loyalty_elite_targets WHERE membership_id = ${mH}`)[0].n).toBe(1);
    await q`UPDATE loyalty_elite_targets SET stated_year = EXTRACT(YEAR FROM CURRENT_DATE)::int WHERE membership_id = ${mH}`;
    expect((await loadElite()).progress).toHaveLength(1);
    await q`UPDATE loyalty_elite_targets SET stated_year = EXTRACT(YEAR FROM CURRENT_DATE)::int - 1 WHERE membership_id = ${mH}`;
    expect((await target(mH, { nights: 45 })).status).toBe(200);
    expect((await loadElite()).progress).toEqual([{ membershipId: mH, targetNights: 45, nightsThisYear: 5 }]);

    // The count follows 42e1's rule on the next load.
    await stayAround(mH, 'ZQ42EELITE06', -1, 4);
    expect((await loadElite()).progress[0].nightsThisYear).toBe(9);
    await q`UPDATE loyalty_stays SET state = 'cancelled' WHERE confirmation_code = 'ZQ42EELITE01'`;
    elite = await loadElite();
    expect(elite.progress[0].nightsThisYear).toBe(6);
    expect(elite.progress[0].nightsThisYear).toBe(await counted(mH));
    expect(schema('LoyaltyEliteSchema').safeParse({ progress: [{ ...elite.progress[0], percent: 1 }] }).success).toBe(false);
    for (const text of heard) expect(text).not.toContain(NUMBER);
    logsClean();
  });
});
