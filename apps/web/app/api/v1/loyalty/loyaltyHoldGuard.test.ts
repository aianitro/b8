// P8-42e1c — a held booking never silently revives a cancellation, through the real passes, handlers,
// loaders and Postgres (I1–I5): the hotel and flight read passes settle revive-only mail as `stale`
// before attribution instead of holding it, `place` on a held booked item never re-books a cancelled
// stay or leg while still doing everything else, and the loaders mark a held booked item whose code is
// cancelled with `codeCancelled`.
//
// TIER 2, collected by `vitest.integration.config.mts`. The owner signs in through the real passkey
// path (`../auth/secondUserTestKit.ts`); the hold routes are called directly with a `NextRequest`.
//
// THE READERS ARE FAKES. `createBookingReader` and `createFlightReader` in `@/lib/loyaltyReader` are
// mocked, as the 42e1 and 42e1b tests do: each scenario installs a fake that answers by a marker line
// written into each fabricated message. With no fake installed the mock answers `api_error`.
// `createMailReader` is mocked too, only so the balance reader is never built. No test reaches a model.
//
// EVERYTHING IS FABRICATED: programs and people named `ZQ42E …`, sender domains on `.test`, codes of
// letters and digits made up here, plain airport and carrier fixtures, and dates as day offsets from
// Postgres's CURRENT_DATE.
//
// PARAMETERS ARE BOUND BY A TEMPLATE TAG (`q`), which numbers them itself: no value is spliced into SQL
// text, and no placeholder is written by hand in this file.
//
// CLEANUP IS OF THIS SUITE'S OWN ROWS: the two read tables (a placed read row names its stay), then
// segments and stays, all before the programs; then the not-mine list, messages, memberships,
// programs and people of `ZQ42E …`, and the auth tables through `resetAuth`. Spies are restored in `afterAll`. No environment variable is changed: the
// passes are given their environment as an argument.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import * as bookingRead from '@/lib/loyaltyBookingRead';
import * as bookingStore from '@/lib/loyaltyBookingStore';
import * as flightRead from '@/lib/loyaltyFlightRead';
import * as flightStore from '@/lib/loyaltyFlightStore';
import type { MailReader, MailReaderInput, MailReaderResult } from '@/lib/loyaltyReader';
import * as loyalty from '@b8/contracts/loyalty';
import { bootstrapOwner, cookie, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import * as bookingRoute from './inbox/bookings/[id]/route';
import * as flightRoute from './inbox/flights/[id]/route';

// ─── Mocks ─────────────────────────────────────────────────────────────────────────────────────

const H = vi.hoisted(() => ({
  /** The fake the next `createBookingReader` or `createFlightReader` call returns. */
  reader: null as null | { read(input: { subject: string | null; text: string }): Promise<unknown> },
}));
vi.mock('@/lib/loyaltyReader', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/loyaltyReader')>();
  const none = { read: async () => ({ ok: false, code: 'api_error' }) };
  return {
    ...real,
    createMailReader: vi.fn(() => none),
    createBookingReader: vi.fn(() => H.reader ?? none),
    createFlightReader: vi.fn(() => H.reader ?? none),
  };
});

// ─── The modules under test, reached as namespaces ─────────────────────────────────────────────

function exported<T>(mod: Record<string, unknown>, name: string): T {
  expect(typeof mod[name], `${name} is exported`).toBe('function');
  return mod[name] as T;
}
type Run = { stale: number; queued: number; recorded: number; discarded: number; noBooking: number };
const ENV = { ANTHROPIC_API_KEY: 'zq42e-key-canary-not-a-real-key' };
const runHotel = () => exported<(e: Record<string, string>) => Promise<Run>>(bookingRead, 'readStoredBookings')(ENV);
const runFlight = () => exported<(e: Record<string, string>) => Promise<Run>>(flightRead, 'readStoredFlights')(ENV);
type Bookings = loyalty.LoyaltyBookings;
type Flights = loyalty.LoyaltyFlights;
const loadBookings = () => exported<() => Promise<Bookings>>(bookingStore, 'loadBookings')();
const loadFlights = () => exported<() => Promise<Flights>>(flightStore, 'loadFlights')();
type Handler = (r: NextRequest, c: { params: Promise<{ id: string }> }) => Promise<Response>;
/** A named contract schema, after asserting it exists. */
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

async function clearWorld(): Promise<void> {
  await db.query(`DELETE FROM loyalty_inbox_flight_reads WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_inbox_booking_reads WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_segments WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_stays WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_inbox_reads WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_inbox_not_mine WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_inbox_messages WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_observations WHERE membership_id IN (SELECT id FROM loyalty_memberships WHERE program_id IN (${OURS}))`);
  await db.query(`DELETE FROM loyalty_memberships WHERE program_id IN (${OURS})`);
  await db.query(`DELETE FROM loyalty_programs WHERE name LIKE 'ZQ42E%'`);
  await db.query(`DELETE FROM household_members WHERE display_name LIKE 'ZQ42E%'`);
}

const program = async (name: string, kind: 'hotel' | 'airline') =>
  (await q<{ id: number }>`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES (${name}, ${kind}, 'points') RETURNING id`)[0].id;
const person = async (name: string) =>
  (await q<{ id: number }>`INSERT INTO household_members (display_name) VALUES (${name}) RETURNING id`)[0].id;
const membership = async (memberId: number, programId: number, number: string | null = null) =>
  (await q<{ id: number }>`INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES (${memberId}, ${programId}, ${number}) RETURNING id`)[0].id;
const notMine = async (programId: number, suffix: string) => { await q`INSERT INTO loyalty_inbox_not_mine (program_id, suffix) VALUES (${programId}, ${suffix})`; };

/** One program of `kind` with two people holding numbered memberships (suffixes `7K9X` and `4M2P`). */
async function world(kind: 'hotel' | 'airline', name: string) {
  const p = await program(`ZQ42E ${name}`, kind);
  const ana = await person(`ZQ42E ${name} Ana`);
  const ben = await person(`ZQ42E ${name} Ben`);
  return { p, ana, mA: await membership(ana, p, 'ZQ42E-0001-7K9X'), mB: await membership(ben, p, 'ZQ42E-0002-4M2P') };
}

/**
 * One stay written directly, ten to twelve days out. `evidenceDay` gives it a mail's evidence received
 * that many days from today (an email stay always has one); without it there is none.
 */
async function stay(membershipId: number, code: string, state: 'booked' | 'cancelled', opts: { source?: 'typed' | 'email'; evidenceDay?: number } = {}): Promise<number> {
  const ev = opts.evidenceDay === undefined ? null : sha(`zq42e-stay-ev-${code}`);
  return (await q<{ id: number }>`
    INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, state, source, evidence_key, evidence_received_on)
    SELECT id, program_id, ${code}, CURRENT_DATE + 10, CURRENT_DATE + 12, ${state}, ${opts.source ?? 'typed'}, ${ev}::text,
           CASE WHEN ${ev}::text IS NULL THEN NULL ELSE CURRENT_DATE + ${opts.evidenceDay ?? 0}::int END
      FROM loyalty_memberships WHERE id = ${membershipId} RETURNING id`)[0].id;
}
/** A stay's whole row as text: every column, `updated_at` included. */
const stayText = async (id: number) => (await q<{ t: string }>`SELECT s::text AS t FROM loyalty_stays s WHERE s.id = ${id}`)[0].t;

type Leg = { flightDate: string; origin: string; destination: string; carrier: string; flightNumber: string };
const leg = (flightDate: string, flightNumber: string, origin = 'JFK', destination = 'LHR'): Leg => ({ flightDate, origin, destination, carrier: 'ZQ', flightNumber });

/** One segment written directly; `evidenceDay` as for `stay`. */
async function segment(membershipId: number, code: string, l: Leg, state: 'booked' | 'cancelled', opts: { source?: 'typed' | 'email'; evidenceDay?: number } = {}): Promise<number> {
  const ev = opts.evidenceDay === undefined ? null : sha(`zq42e-seg-ev-${code}-${l.flightNumber}`);
  return (await q<{ id: number }>`
    INSERT INTO loyalty_segments (membership_id, program_id, confirmation_code, flight_date, origin, destination, carrier, flight_number,
                                  state, source, evidence_key, evidence_received_on)
    SELECT id, program_id, ${code}, ${l.flightDate}::date, ${l.origin}, ${l.destination}, ${l.carrier}, ${l.flightNumber},
           ${state}, ${opts.source ?? 'typed'}, ${ev}::text, CASE WHEN ${ev}::text IS NULL THEN NULL ELSE CURRENT_DATE + ${opts.evidenceDay ?? 0}::int END
      FROM loyalty_memberships WHERE id = ${membershipId} RETURNING id`)[0].id;
}
/** The code's segment rows as text, in id order: every column, `updated_at` included. */
const segTexts = async (programId: number, code: string) =>
  (await q<{ t: string }>`SELECT s::text AS t FROM loyalty_segments s WHERE s.program_id = ${programId} AND s.confirmation_code = ${code} ORDER BY s.id`).map((r) => r.t);
const segOf = async (programId: number, code: string, l: Leg) => (await q`
  SELECT membership_id, state, source, evidence_key, evidence_received_on::text AS e, s::text AS t FROM loyalty_segments s
   WHERE program_id = ${programId} AND confirmation_code = ${code} AND flight_number = ${l.flightNumber}`)[0];

let seq = 0;
/** One held hotel booking, as the booking read leaves it: pending, with its reason, suffix and booking object. */
async function heldStay(programId: number, opts: { code: string; kind?: 'hotel_booked' | 'hotel_cancelled'; day?: number; checkIn?: string; checkOut?: string }) {
  seq++;
  const key = sha(`zq42e-held-stay-${seq}-${opts.code}`);
  const booking = { kind: opts.kind ?? 'hotel_booked', property: 'ZQ42E Held Inn', checkIn: opts.checkIn ?? await pgDay(10), checkOut: opts.checkOut ?? await pgDay(12), code: opts.code, award: null };
  const id = (await q<{ id: number }>`
    INSERT INTO loyalty_inbox_booking_reads (dedupe_key, program_id, received_on, state, attempts, kind, program_check, read_on, reason, suffix, booking)
    VALUES (${key}, ${programId}, CURRENT_DATE + ${opts.day ?? -1}::int, 'pending', 1, ${booking.kind}, 'not_stated', CURRENT_DATE, 'no_suffix', NULL, ${JSON.stringify(booking)}::jsonb)
    RETURNING id`)[0].id;
  return { id, key };
}
/** One held flight booking, as the flight read leaves it. */
async function heldFlight(programId: number, opts: { code: string; legs: Leg[]; kind?: 'flight_booked' | 'flight_cancelled'; complete?: boolean; day?: number }) {
  seq++;
  const key = sha(`zq42e-held-flight-${seq}-${opts.code}`);
  const booking = { kind: opts.kind ?? 'flight_booked', code: opts.code, award: null, complete: opts.complete ?? false, legs: opts.legs };
  const id = (await q<{ id: number }>`
    INSERT INTO loyalty_inbox_flight_reads (dedupe_key, program_id, received_on, state, attempts, kind, program_check, read_on, reason, suffix, booking)
    VALUES (${key}, ${programId}, CURRENT_DATE + ${opts.day ?? -1}::int, 'pending', 1, ${booking.kind}, 'not_stated', CURRENT_DATE, 'no_suffix', NULL, ${JSON.stringify(booking)}::jsonb)
    RETURNING id`)[0].id;
  return { id, key };
}

/**
 * Stores one fabricated message for `programId`, received `day` days from today, forwarded by
 * `memberId` (attribution `matched`) or by nobody known. Its text carries the marker the fake reads.
 */
async function mail(programId: number, mark: string, opts: { day?: number; memberId?: number | null } = {}): Promise<string> {
  seq++;
  const key = sha(`zq42e-guard-${mark}-${seq}`);
  const raw = Buffer.from([
    'From: ZQ42E Guard <trips@zq42e-guard.test>',
    'To: inbox@example.com',
    `Subject: ZQ42E booking ${mark}`,
    `Message-ID: <${mark}.${seq}@zq42e-guard.test>`,
    'Content-Type: text/plain; charset=utf-8',
    '',
    `Your booking. ZQ42E-CASE ${mark}`,
    '',
  ].join('\r\n'), 'utf8');
  const memberId = opts.memberId ?? null;
  await q`INSERT INTO loyalty_inbox_messages (dedupe_key, received_on, program_id, sender_domain, origin, attribution, member_id, raw_mail, oversize)
          VALUES (${key}, CURRENT_DATE + ${opts.day ?? -1}::int, ${programId}, 'zq42e-guard.test', 'direct',
                  ${memberId === null ? 'none_found' : 'matched'}, ${memberId}, ${raw}, false)`;
  return key;
}

const markOf = (input: { text: string }) => /ZQ42E-CASE (\S+)/.exec(input.text)?.[1] ?? null;
/** Installs a fake answering each marker from `answers` with that reading. */
function install(answers: Record<string, unknown>): void {
  const reader: MailReader = {
    read: async (input: MailReaderInput): Promise<MailReaderResult> => {
      const mark = markOf(input);
      const a = mark === null ? undefined : answers[mark];
      return a === undefined ? { ok: false, code: 'api_error' } : ({ ok: true, reading: a } as MailReaderResult);
    },
  };
  H.reader = reader;
}
/** A hotel answer; each case overrides what it is about. */
const hotel = (over: Record<string, unknown>) => ({
  kind: 'hotel_booked', programName: null, memberNumberSuffix: null, property: 'ZQ42E Guard Inn',
  confirmationCode: null, checkIn: null, checkOut: null, award: null, ...over,
});
/** A flight answer; each case overrides what it is about. */
const fly = (over: Record<string, unknown>) => ({
  kind: 'flight_booked', programName: null, memberNumberSuffix: null, confirmationCode: null, award: null, completeItinerary: false, segments: [], ...over,
});
const hotelRow = async (key: string) => (await q`SELECT state, reason, booking, membership_id, stay_id FROM loyalty_inbox_booking_reads WHERE dedupe_key = ${key}`)[0];
const flightRow = async (key: string) => (await q`SELECT state, reason, booking, membership_id FROM loyalty_inbox_flight_reads WHERE dedupe_key = ${key}`)[0];

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

const ORIGIN = 'http://localhost:3000';
let owner: EnrolledUser;
async function act(handler: Handler, path: string, id: number, body: unknown) {
  const req = new NextRequest(`${ORIGIN}${path}/${id}`, {
    method: 'POST', headers: { host: 'localhost:3000', 'content-type': 'application/json', ...cookie(owner.token) }, body: JSON.stringify(body),
  });
  const r = await handler(req, { params: Promise.resolve({ id: String(id) }) });
  const parsed = JSON.parse(await r.text()) as { data?: Record<string, unknown>; error?: { code: string } };
  return { status: r.status, body: parsed };
}
const resolveStay = (id: number, body: unknown) => act(exported<Handler>(bookingRoute, 'POST'), '/api/v1/loyalty/inbox/bookings', id, body);
const resolveFlight = (id: number, body: unknown) => act(exported<Handler>(flightRoute, 'POST'), '/api/v1/loyalty/inbox/flights', id, body);

beforeAll(async () => {
  for (const m of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {});
  await clearWorld();
  await resetAuth();
  owner = await bootstrapOwner();
}, 60_000);
beforeEach(async () => {
  H.reader = null;
  await clearWorld();
});
afterEach(async () => {
  H.reader = null;
  await clearWorld();
});
afterAll(async () => {
  await clearWorld();
  await resetAuth();
  vi.restoreAllMocks();
});

describe('a held booking never silently revives a cancellation (P8-42e1c)', () => {
  it('T42e1c-I1: the hotel pass settles a booked mail for a cancelled stay as stale before attribution, and nothing else', async () => {
    const { p, mA } = await world('hotel', 'Guard Harbour');
    const other = await world('hotel', 'Guard Other');
    await notMine(p, 'NM12');
    const [d10, d12] = [await pgDay(10), await pgDay(12)];
    const dated = (code: string, over: Record<string, unknown> = {}) => hotel({ confirmationCode: code, checkIn: d10, checkOut: d12, ...over });
    const pendingOf = async () => (await loadBookings()).queue.filter((i) => i.programId === p).length;

    // Three ways a stay comes to be cancelled; for each, three mails that would all have been held or
    // discarded at HEAD: no suffix and no forwarder, an unmatched suffix, a suffix on the not-mine list.
    const variants: [string, () => Promise<number>][] = [
      ['ZQ42EAB01', () => stay(mA, 'ZQ42EAB01', 'cancelled', { source: 'email', evidenceDay: -5 })],
      ['ZQ42EAB02', () => stay(mA, 'ZQ42EAB02', 'cancelled')],
      ['ZQ42EAB03', () => stay(mA, 'ZQ42EAB03', 'cancelled', { source: 'typed', evidenceDay: -5 })],
    ];
    for (const [code, make] of variants) {
      const id = await make();
      const before = await stayText(id);
      const marks = { [`${code}-none`]: dated(code), [`${code}-odd`]: dated(code, { memberNumberSuffix: 'ZZ99' }), [`${code}-nm`]: dated(code, { memberNumberSuffix: 'NM12' }) };
      const sent: string[] = [];
      for (const m of Object.keys(marks)) sent.push(await mail(p, m, { day: -1 }));
      install(marks);
      const run = await runHotel();
      expect([run.stale, run.queued, run.discarded, run.recorded], code).toEqual([3, 0, 0, 0]);
      for (const k of sent) expect(await hotelRow(k), code).toMatchObject({ state: 'stale', booking: null, reason: null, stay_id: null });
      expect(await stayText(id), code).toBe(before);
      expect(await pendingOf(), code).toBe(0);
    }

    // Controls. A booked stay, no stay, and a cancelled stay of the same code in ANOTHER program: the
    // same unattributable mail is held exactly as before. A cancellation over the cancelled stay is held
    // too (a cancellation is never revive-only), and an undated booking is no booking at all.
    await stay(mA, 'ZQ42EAB04', 'booked');
    await stay(other.mA, 'ZQ42EAB06', 'cancelled');
    const controls: [string, unknown, string, string | null][] = [
      ['ctl-booked', dated('ZQ42EAB04'), 'pending', 'no_suffix'],
      ['ctl-nostay', dated('ZQ42EAB05'), 'pending', 'no_suffix'],
      ['ctl-otherprog', dated('ZQ42EAB06'), 'pending', 'no_suffix'],
      ['ctl-cancel', dated('ZQ42EAB01', { kind: 'hotel_cancelled' }), 'pending', 'no_suffix'],
      ['ctl-undated', hotel({ confirmationCode: 'ZQ42EAB01' }), 'no_booking', null],
    ];
    const keys: Record<string, string> = {};
    for (const [m] of controls) keys[m] = await mail(p, m, { day: -1 });
    install(Object.fromEntries(controls.map(([m, a]) => [m, a])));
    const run = await runHotel();
    expect([run.queued, run.noBooking, run.stale]).toEqual([4, 1, 0]);
    for (const [m, , state, reason] of controls) expect(await hotelRow(keys[m]), m).toMatchObject({ state, reason });
    expect(await pendingOf()).toBe(4);
  });

  it('T42e1c-I2: the flight pass settles a booked mail that can only revive as stale, wholly or partly cancelled, and holds one that would change anything else', async () => {
    const { p, mA } = await world('airline', 'Guard Wings');
    await notMine(p, 'NM12');
    const A = leg(await pgDay(10), '412');
    const B = leg(await pgDay(17), '413', 'LHR', 'JFK');
    const C = leg(await pgDay(24), '414', 'JFK', 'SFO');
    const pending = async () => (await q<{ n: number }>`SELECT count(*)::int AS n FROM loyalty_inbox_flight_reads WHERE program_id = ${p} AND state = 'pending'`)[0].n;
    const step = async (mark: string, answer: unknown) => {
      const key = await mail(p, mark, { day: -1 });
      install({ [mark]: answer });
      const run = await runFlight();
      return { key, run, row: await flightRow(key) };
    };

    // (a) Both legs cancelled: the existing rule, pinned.
    await segment(mA, 'ZQ42ECX01', A, 'cancelled', { source: 'email', evidenceDay: -5 });
    await segment(mA, 'ZQ42ECX01', B, 'cancelled', { source: 'email', evidenceDay: -5 });
    const whole = await segTexts(p, 'ZQ42ECX01');
    const a = await step('i2-whole', fly({ confirmationCode: 'ZQ42ECX01', segments: [A, B] }));
    expect(a.row).toMatchObject({ state: 'stale', booking: null, reason: null });
    expect(await segTexts(p, 'ZQ42ECX01')).toEqual(whole);

    // (b) A cancelled, B booked by mail: a mail listing only A, not complete, no forwarder, is stale.
    await segment(mA, 'ZQ42ECX02', A, 'cancelled', { source: 'email', evidenceDay: -5 });
    await segment(mA, 'ZQ42ECX02', B, 'booked', { source: 'email', evidenceDay: -5 });
    const partly = await segTexts(p, 'ZQ42ECX02');
    const b = await step('i2-partly', fly({ confirmationCode: 'ZQ42ECX02', segments: [A] }));
    expect(b.row).toMatchObject({ state: 'stale', booking: null, reason: null, membership_id: null });
    expect([b.run.stale, b.run.queued]).toEqual([1, 0]);
    // (c) The same mail with an unmatched suffix, and with a suffix on the not-mine list.
    for (const [mark, suffix] of [['i2-odd', 'ZZ99'], ['i2-nm', 'NM12']]) {
      const c = await step(mark, fly({ confirmationCode: 'ZQ42ECX02', memberNumberSuffix: suffix, segments: [A] }));
      expect(c.row, mark).toMatchObject({ state: 'stale', booking: null, reason: null });
      expect(c.run.discarded, mark).toBe(0);
    }
    expect(await pending()).toBe(0);
    expect(await segTexts(p, 'ZQ42ECX02')).toEqual(partly);

    // Controls: a mail that would insert, cancel or rewrite still goes to attribution and is held, and
    // so is a later cancellation of the wholly cancelled code.
    const controls: [string, unknown][] = [
      ['ctl-insert', fly({ confirmationCode: 'ZQ42ECX02', segments: [A, C] })],
      ['ctl-complete', fly({ confirmationCode: 'ZQ42ECX02', segments: [A], completeItinerary: true })],
      ['ctl-rewrite', fly({ confirmationCode: 'ZQ42ECX02', segments: [B] })],
      ['ctl-cancel', fly({ kind: 'flight_cancelled', confirmationCode: 'ZQ42ECX01' })],
    ];
    for (const [mark, answer] of controls) {
      const c = await step(mark, answer);
      expect(c.row, mark).toMatchObject({ state: 'pending', reason: 'no_suffix' });
      expect(c.run.queued, mark).toBe(1);
    }
    expect(await pending()).toBe(4);
    expect(await segTexts(p, 'ZQ42ECX02')).toEqual(partly);
    expect(await segTexts(p, 'ZQ42ECX01')).toEqual(whole);
  });

  it('T42e1c-I3: place on a held hotel booking never re-books a cancelled stay, resolves the item, and still does everything else', async () => {
    const { p, mA, mB } = await world('hotel', 'Guard Place Harbour');
    const readRowOf = async (id: number) => (await q`
      SELECT state, booking, membership_id, stay_id, (resolved_on = CURRENT_DATE) AS today FROM loyalty_inbox_booking_reads WHERE id = ${id}`)[0];

    // (a) cancelled by a mail, (b) typed as cancelled with no evidence, (c) typed as cancelled keeping
    // older mail evidence with the item received later (the 42e1b N1 shape).
    const cases: [string, () => Promise<number>][] = [
      ['ZQ42EPL01', () => stay(mA, 'ZQ42EPL01', 'cancelled', { source: 'email', evidenceDay: -5 })],
      ['ZQ42EPL02', () => stay(mA, 'ZQ42EPL02', 'cancelled')],
      ['ZQ42EPL03', () => stay(mA, 'ZQ42EPL03', 'cancelled', { source: 'typed', evidenceDay: -5 })],
    ];
    for (const [code, make] of cases) {
      const id = await make();
      const before = await stayText(id);
      const item = await heldStay(p, { code, day: -1 });
      const placed = await resolveStay(item.id, { action: 'place', membershipId: mB });
      expect([placed.status, placed.body.data], code).toEqual([200, { id: item.id, state: 'placed_by_hand' }]);
      expect(schema('LoyaltyBookingResolveResponseSchema').safeParse(placed.body).success, code).toBe(true);
      expect(await stayText(id), code).toBe(before);
      expect(await readRowOf(item.id), code).toEqual({ state: 'placed_by_hand', booking: null, membership_id: mB, stay_id: null, today: true });
      const again = await resolveStay(item.id, { action: 'ignore' });
      expect([again.status, again.body.error?.code], code).toEqual([409, 'ITEM_RESOLVED']);
    }

    // Controls. A booked stay with older evidence is updated from the item; a code with no stay gets one.
    const booked = await stay(mA, 'ZQ42EPL04', 'booked', { source: 'email', evidenceDay: -5 });
    const [d20, d22] = [await pgDay(20), await pgDay(22)];
    const update = await heldStay(p, { code: 'ZQ42EPL04', day: -1, checkIn: d20, checkOut: d22 });
    expect((await resolveStay(update.id, { action: 'place', membershipId: mB })).status).toBe(200);
    expect((await q`SELECT membership_id, state, check_in::text AS i, check_out::text AS o, evidence_key FROM loyalty_stays WHERE id = ${booked}`)[0])
      .toEqual({ membership_id: mA, state: 'booked', i: d20, o: d22, evidence_key: update.key });
    expect((await readRowOf(update.id)).stay_id).toBe(booked);

    const fresh = await heldStay(p, { code: 'ZQ42EPL05', day: -1 });
    expect((await resolveStay(fresh.id, { action: 'place', membershipId: mB })).status).toBe(200);
    const inserted = (await q`SELECT id, membership_id, state, source, evidence_key FROM loyalty_stays WHERE program_id = ${p} AND confirmation_code = 'ZQ42EPL05'`);
    expect(inserted).toEqual([{ id: expect.any(Number), membership_id: mB, state: 'booked', source: 'email', evidence_key: fresh.key }]);
    expect((await readRowOf(fresh.id)).stay_id).toBe(inserted[0].id);

    // A held cancellation over a cancelled stay with older evidence still applies: still cancelled, now
    // with the item's mail as evidence.
    const cancelledStay = await stay(mA, 'ZQ42EPL06', 'cancelled', { source: 'email', evidenceDay: -5 });
    const cancelItem = await heldStay(p, { code: 'ZQ42EPL06', kind: 'hotel_cancelled', day: -1 });
    expect((await resolveStay(cancelItem.id, { action: 'place', membershipId: mA })).status).toBe(200);
    expect((await q`SELECT state, evidence_key FROM loyalty_stays WHERE id = ${cancelledStay}`)[0]).toEqual({ state: 'cancelled', evidence_key: cancelItem.key });

    // The same-day case of T42e1-I8, unchanged: a booked item received the day the cancellation it would
    // undo was received leaves the stay as it is.
    const sameDay = await stay(mA, 'ZQ42EPL07', 'cancelled', { source: 'email', evidenceDay: -1 });
    const sameBefore = await stayText(sameDay);
    const sameItem = await heldStay(p, { code: 'ZQ42EPL07', day: -1 });
    expect((await resolveStay(sameItem.id, { action: 'place', membershipId: mA })).body.data).toEqual({ id: sameItem.id, state: 'placed_by_hand' });
    expect(await stayText(sameDay)).toBe(sameBefore);
    expect((await readRowOf(sameItem.id)).stay_id).toBeNull();
  });

  it('T42e1c-I4: place on a held flight booking never re-books a cancelled leg, and still rewrites, inserts and cancels the rest', async () => {
    const { p, mA, mB } = await world('airline', 'Guard Place Wings');
    const A = leg(await pgDay(10), '412');
    const B = leg(await pgDay(17), '413', 'LHR', 'JFK');
    const C = leg(await pgDay(24), '414', 'JFK', 'SFO');
    const D = leg(await pgDay(31), '415', 'SFO', 'JFK');
    const place = async (id: number, membershipId: number) => {
      const r = await resolveFlight(id, { action: 'place', membershipId });
      expect([r.status, r.body.data]).toEqual([200, { id, state: 'placed_by_hand' }]);
      const row = (await q`SELECT state, booking, membership_id FROM loyalty_inbox_flight_reads WHERE id = ${id}`)[0];
      expect(row).toEqual({ state: 'placed_by_hand', booking: null, membership_id: membershipId });
      const again = await resolveFlight(id, { action: 'ignore' });
      expect([again.status, again.body.error?.code]).toEqual([409, 'ITEM_RESOLVED']);
    };
    const asItem = (key: string) => expect.objectContaining({ state: 'booked', source: 'email', evidence_key: key });

    // (a) Every row cancelled, the item lists A, B and a new C: nothing inserted, nothing changed.
    await segment(mA, 'ZQ42EFP01', A, 'cancelled', { source: 'email', evidenceDay: -5 });
    await segment(mA, 'ZQ42EFP01', B, 'cancelled', { source: 'email', evidenceDay: -5 });
    const whole = await segTexts(p, 'ZQ42EFP01');
    const a = await heldFlight(p, { code: 'ZQ42EFP01', legs: [A, B, C] });
    await place(a.id, mB);
    expect(await segTexts(p, 'ZQ42EFP01')).toEqual(whole);

    // (b) A cancelled, B booked by mail; the item lists A, B, C, not complete: A left exactly as it was,
    // B rewritten from the item, C inserted booked on the membership the code is already on.
    await segment(mA, 'ZQ42EFP02', A, 'cancelled', { source: 'email', evidenceDay: -5 });
    await segment(mA, 'ZQ42EFP02', B, 'booked', { source: 'email', evidenceDay: -5 });
    const aBefore = (await segOf(p, 'ZQ42EFP02', A)).t;
    const b = await heldFlight(p, { code: 'ZQ42EFP02', legs: [A, B, C] });
    await place(b.id, mB);
    expect((await segOf(p, 'ZQ42EFP02', A)).t).toBe(aBefore);
    expect(await segOf(p, 'ZQ42EFP02', B)).toEqual(asItem(b.key));
    expect(await segOf(p, 'ZQ42EFP02', C)).toEqual(expect.objectContaining({ membership_id: mA, state: 'booked', source: 'email', evidence_key: b.key }));
    expect(await segTexts(p, 'ZQ42EFP02')).toHaveLength(3);

    // (c) Legs typed as cancelled keeping older mail evidence, the item received later: still cancelled.
    await segment(mA, 'ZQ42EFP03', A, 'cancelled', { source: 'typed', evidenceDay: -5 });
    await segment(mA, 'ZQ42EFP03', B, 'cancelled', { source: 'typed', evidenceDay: -5 });
    const typed = await segTexts(p, 'ZQ42EFP03');
    const c = await heldFlight(p, { code: 'ZQ42EFP03', legs: [A, B] });
    await place(c.id, mA);
    expect(await segTexts(p, 'ZQ42EFP03')).toEqual(typed);

    // Controls. A held cancellation of a code with booked legs cancels them.
    await segment(mA, 'ZQ42EFP04', A, 'booked', { source: 'email', evidenceDay: -5 });
    await segment(mA, 'ZQ42EFP04', B, 'booked', { source: 'email', evidenceDay: -5 });
    const cancel = await heldFlight(p, { code: 'ZQ42EFP04', kind: 'flight_cancelled', legs: [] });
    await place(cancel.id, mA);
    expect((await q`SELECT state, evidence_key FROM loyalty_segments WHERE program_id = ${p} AND confirmation_code = 'ZQ42EFP04' ORDER BY id`))
      .toEqual([{ state: 'cancelled', evidence_key: cancel.key }, { state: 'cancelled', evidence_key: cancel.key }]);
    // A held booking of a code with no rows inserts all its legs on the chosen membership.
    const fresh = await heldFlight(p, { code: 'ZQ42EFP05', legs: [A, B] });
    await place(fresh.id, mB);
    expect((await q`SELECT membership_id, state, evidence_key FROM loyalty_segments WHERE program_id = ${p} AND confirmation_code = 'ZQ42EFP05' ORDER BY id`))
      .toEqual([{ membership_id: mB, state: 'booked', evidence_key: fresh.key }, { membership_id: mB, state: 'booked', evidence_key: fresh.key }]);
    // (b)'s shape with complete true and an unlisted booked email leg D: D cancelled, A still as it was.
    await segment(mA, 'ZQ42EFP06', A, 'cancelled', { source: 'email', evidenceDay: -5 });
    await segment(mA, 'ZQ42EFP06', B, 'booked', { source: 'email', evidenceDay: -5 });
    await segment(mA, 'ZQ42EFP06', D, 'booked', { source: 'email', evidenceDay: -5 });
    const a6 = (await segOf(p, 'ZQ42EFP06', A)).t;
    const full = await heldFlight(p, { code: 'ZQ42EFP06', legs: [A, B, C], complete: true });
    await place(full.id, mA);
    expect((await segOf(p, 'ZQ42EFP06', A)).t).toBe(a6);
    expect(await segOf(p, 'ZQ42EFP06', B)).toEqual(asItem(full.key));
    expect(await segOf(p, 'ZQ42EFP06', C)).toEqual(asItem(full.key));
    expect(await segOf(p, 'ZQ42EFP06', D)).toEqual(expect.objectContaining({ state: 'cancelled', evidence_key: full.key }));
  });

  it('T42e1c-I5: the loaders mark exactly a held booked item over a cancelled record it lists, always as a real boolean, read at load time', async () => {
    // Hotel: one program with the items, another holding a cancelled stay of a code the first also uses.
    const h = await world('hotel', 'Guard Load Harbour');
    const h2 = await world('hotel', 'Guard Load Other');
    await stay(h.mA, 'ZQ42ELD01', 'cancelled', { source: 'email', evidenceDay: -5 });
    await stay(h.mA, 'ZQ42ELD02', 'booked');
    await stay(h2.mA, 'ZQ42ELD04', 'cancelled');
    await stay(h.mA, 'ZQ42ELD05', 'cancelled', { source: 'email', evidenceDay: -5 });
    const flipStay = await stay(h.mA, 'ZQ42ELD06', 'booked');
    const hotelItems: [string, number, boolean][] = [
      ['cancelled stay', (await heldStay(h.p, { code: 'ZQ42ELD01' })).id, true],
      ['booked stay', (await heldStay(h.p, { code: 'ZQ42ELD02' })).id, false],
      ['no stay', (await heldStay(h.p, { code: 'ZQ42ELD03' })).id, false],
      ['cancelled in another program', (await heldStay(h.p, { code: 'ZQ42ELD04' })).id, false],
      ['a cancellation item', (await heldStay(h.p, { code: 'ZQ42ELD05', kind: 'hotel_cancelled' })).id, false],
      ['flip', (await heldStay(h.p, { code: 'ZQ42ELD06' })).id, false],
    ];

    // Flight: A cancelled on one code; a code whose cancelled leg the item does not list; booked only;
    // a cancellation item; and a cancelled row of the same code in another program.
    const f = await world('airline', 'Guard Load Wings');
    const f2 = await world('airline', 'Guard Load Other Wings');
    const A = leg(await pgDay(10), '412');
    const B = leg(await pgDay(17), '413', 'LHR', 'JFK');
    await segment(f.mA, 'ZQ42ELF01', A, 'cancelled', { source: 'email', evidenceDay: -5 });
    await segment(f.mA, 'ZQ42ELF01', B, 'booked', { source: 'email', evidenceDay: -5 });
    await segment(f.mA, 'ZQ42ELF02', A, 'cancelled', { source: 'email', evidenceDay: -5 });
    const flipLeg = await segment(f.mA, 'ZQ42ELF02', B, 'booked', { source: 'email', evidenceDay: -5 });
    await segment(f.mA, 'ZQ42ELF03', A, 'booked', { source: 'email', evidenceDay: -5 });
    await segment(f.mA, 'ZQ42ELF04', A, 'cancelled', { source: 'email', evidenceDay: -5 });
    await segment(f2.mA, 'ZQ42ELF05', A, 'cancelled');
    const flightItems: [string, number, boolean][] = [
      ['a listed leg cancelled', (await heldFlight(f.p, { code: 'ZQ42ELF01', legs: [A, B] })).id, true],
      ['an unlisted leg cancelled (flip)', (await heldFlight(f.p, { code: 'ZQ42ELF02', legs: [B] })).id, false],
      ['booked rows only', (await heldFlight(f.p, { code: 'ZQ42ELF03', legs: [A] })).id, false],
      ['a cancellation item', (await heldFlight(f.p, { code: 'ZQ42ELF04', kind: 'flight_cancelled', legs: [A] })).id, false],
      ['cancelled in another program', (await heldFlight(f.p, { code: 'ZQ42ELF05', legs: [A] })).id, false],
    ];

    const pendingCount = async (table: string) =>
      Number((await db.query<{ n: string }>(`SELECT count(*) AS n FROM ${table} WHERE state = 'pending' AND program_id IN (${OURS})`)).rows[0].n);
    const check = async (hotelWant: [string, number, boolean][], flightWant: [string, number, boolean][]) => {
      const bookings = await loadBookings();
      const flights = await loadFlights();
      expect(schema('LoyaltyBookingsSchema').safeParse(bookings).success).toBe(true);
      expect(schema('LoyaltyFlightsSchema').safeParse(flights).success).toBe(true);
      for (const i of [...bookings.queue, ...flights.queue]) expect(typeof i.codeCancelled, `item ${i.id}`).toBe('boolean');
      // An existence test, not a JOIN: one queue item per pending row, none repeated.
      expect(bookings.queue.length).toBe(await pendingCount('loyalty_inbox_booking_reads'));
      expect(flights.queue.length).toBe(await pendingCount('loyalty_inbox_flight_reads'));
      expect(new Set(bookings.queue.map((i) => i.id)).size).toBe(bookings.queue.length);
      expect(new Set(flights.queue.map((i) => i.id)).size).toBe(flights.queue.length);
      for (const [what, id, want] of hotelWant) expect(bookings.queue.find((i) => i.id === id)?.codeCancelled, `hotel: ${what}`).toBe(want);
      for (const [what, id, want] of flightWant) expect(flights.queue.find((i) => i.id === id)?.codeCancelled, `flight: ${what}`).toBe(want);
    };
    await check(hotelItems, flightItems);

    // Cancelled after the items were held: the next load says so, with nothing else changed.
    await q`UPDATE loyalty_stays SET state = 'cancelled' WHERE id = ${flipStay}`;
    await q`UPDATE loyalty_segments SET state = 'cancelled' WHERE id = ${flipLeg}`;
    const flipped = (items: [string, number, boolean][], what: string) => items.map(([w, id, want]): [string, number, boolean] => [w, id, w.includes(what) ? true : want]);
    await check(flipped(hotelItems, 'flip'), flipped(flightItems, 'flip'));
  });
});
