// P8-42i15 — `GET /api/v1/loyalty/memberships/[id]/observations` through the real handler, store and
// Postgres (T42i15-I1 to I9): the order (as-of, then recorded time, then id, never arrival), the exact
// four-field payload and what it never carries, the cap of the 400 newest, an empty history, the
// refusals, decimal text and every source, one membership's rows only however much else points at
// it, nothing written by a read, and the POST beside it unchanged.
//
// TIER 2, collected by `vitest.integration.config.mts`. The owner signs in through the real passkey
// path (`../auth/secondUserTestKit.ts`); a read-scope token is minted with `createPersonalToken`; the
// handler is called directly with a `NextRequest`. Every row is seeded raw, including `recorded_at`
// where the order under test depends on it, so the arrival order, the recorded order and the id order
// can be made to disagree on purpose.
//
// EVERYTHING IS FABRICATED: programs and people named `ZQ42I15 …`, member numbers of letters and the
// digit 4, small whole balances (cash as `N.00` or `N.50` below ten), and dates as fixed literals in
// 2001, so nothing depends on the wall clock.
//
// CLEANUP IS OF THIS SUITE'S OWN ROWS, in foreign-key order.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { loadOverview } from '@/lib/loyaltyStore';
import { LOYALTY_OBSERVATION_HISTORY_CAP, LoyaltyObservationHistoryResponseSchema } from '@b8/contracts/loyalty';
import { bearer, bootstrapOwner, cookie, ORIGIN, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import * as route from './memberships/[id]/observations/route';

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const PROGRAMS = `SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42I15%'`;
const MEMBERSHIPS = `SELECT id FROM loyalty_memberships WHERE program_id IN (${PROGRAMS})`;
const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
let seq = 0;
/** An inbox read's dedupe key: the table requires a sha256 hex. */
const key = () => createHash('sha256').update(`zq42i15-${++seq}-${Math.random()}`).digest('hex');

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM loyalty_inbox_reads WHERE program_id IN (${PROGRAMS})`);
  await q(`DELETE FROM loyalty_stays WHERE program_id IN (${PROGRAMS})`);
  await q(`DELETE FROM loyalty_segments WHERE program_id IN (${PROGRAMS})`);
  await q(`DELETE FROM loyalty_observations WHERE membership_id IN (${MEMBERSHIPS})`);
  await q(`DELETE FROM loyalty_instruments WHERE membership_id IN (${MEMBERSHIPS})`);
  await q(`DELETE FROM loyalty_memberships WHERE program_id IN (${PROGRAMS})`);
  await q(`DELETE FROM loyalty_programs WHERE name LIKE 'ZQ42I15%'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQ42I15%'`);
}

/** Every reading this suite can have made, as JSON text: "nothing changed" compares two of these. */
const observationsSnapshot = async () =>
  (await q(`SELECT row_to_json(x)::text AS r FROM loyalty_observations x WHERE membership_id IN (${MEMBERSHIPS}) ORDER BY id`)).rows.map((r) => r.r as string);

async function program(name: string, kind = 'hotel', unit = 'points'): Promise<number> {
  return (await one(`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ($1, $2, $3) RETURNING id`, [name, kind, unit])).id;
}
async function person(name: string): Promise<number> {
  return (await one(`INSERT INTO household_members (display_name) VALUES ($1) RETURNING id`, [name])).id;
}
async function membership(member: number, prog: number, number: string | null = null): Promise<number> {
  return (await one(`INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES ($1, $2, $3) RETURNING id`, [member, prog, number])).id;
}
/** One reading; `recordedAt` set explicitly when the order under test depends on it. */
async function reading(m: number, asOf: string, balance: string, unit = 'points', source = 'typed', recordedAt: string | null = null): Promise<number> {
  return (await one(
    `INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source, recorded_at)
     VALUES ($1, $2::date, $3::numeric, $4, $5, coalesce($6::timestamptz, now())) RETURNING id`,
    [m, asOf, balance, unit, source, recordedAt]
  )).id;
}

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

type Who = EnrolledUser | { bearer: string } | null;
const auth = (who: Who) => (who === null ? {} : 'bearer' in who ? bearer(who.bearer) : cookie(who.token));
type Answer = { status: number; text: string; body: { success?: boolean; data?: { membershipId: number; readings: Record<string, string>[]; truncated: boolean }; error?: { code: string; message: string } } };

async function history(id: number | string, who: Who = owner): Promise<Answer> {
  const req = new NextRequest(`${ORIGIN}/api/v1/loyalty/memberships/${id}/observations`, {
    method: 'GET',
    headers: { host: 'localhost:3000', ...auth(who) },
  } as ConstructorParameters<typeof NextRequest>[1]);
  const r = await route.GET(req, { params: Promise.resolve({ id: String(id) }) });
  const text = await r.text();
  return { status: r.status, text, body: JSON.parse(text) };
}
async function post(id: number, body: unknown): Promise<{ status: number; body: { success?: boolean; data?: { id: number; balance: string | null; asOf: string | null } } }> {
  const req = new NextRequest(`${ORIGIN}/api/v1/loyalty/memberships/${id}/observations`, {
    method: 'POST',
    headers: { host: 'localhost:3000', 'content-type': 'application/json', ...auth(owner) },
    body: JSON.stringify(body),
  } as ConstructorParameters<typeof NextRequest>[1]);
  const r = await route.POST(req, { params: Promise.resolve({ id: String(id) }) });
  return { status: r.status, body: await r.json() };
}
const line = (r: Record<string, string>) => `${r.asOf} ${r.balance} ${r.unit} ${r.source}`;

let owner: EnrolledUser;
let readTok: { bearer: string };

beforeAll(async () => {
  await clearWorld();
  await resetAuth();
  owner = await bootstrapOwner();
  readTok = { bearer: (await createPersonalToken({ label: 'zq42i15 read', scope: 'read', userId: owner.userId })).token };
}, 60_000);
beforeEach(async () => {
  await clearWorld();
});
afterAll(async () => {
  await clearWorld();
  await resetAuth();
});

describe('the balance history route (P8-42i15)', () => {
  it('T42i15-I1: readings run by as-of, then recorded time, then id, never by arrival, and the last is the Balances row\'s current reading', async () => {
    const m = await membership(await person('ZQ42I15 Ana'), await program('ZQ42I15 Harbour Inns'), 'ZQFORTYFOURA4');
    // Arrival order, ids ascending: 1, 2, 3, 4, 5, 6, 7. The as-of, recorded and id orders disagree.
    await reading(m, '2001-01-05', '5', 'points', 'typed', '2001-02-01T10:00:00Z');
    await reading(m, '2001-01-03', '2', 'points', 'email', '2001-02-01T12:00:00Z'); // recorded AFTER the next one
    await reading(m, '2001-01-03', '1', 'points', 'typed', '2001-02-01T11:00:00Z'); // higher id, recorded earlier
    await reading(m, '2001-01-04', '3', 'points', 'import', '2001-02-01T09:00:00Z'); // same date and instant as the next:
    await reading(m, '2001-01-04', '4', 'points', 'typed', '2001-02-01T09:00:00Z'); // the id decides
    await reading(m, '2001-01-07', '7', 'points', 'screenshot', '2001-02-01T08:00:00Z'); // the newest as-of, recorded earliest
    await reading(m, '2001-01-02', '0', 'points', 'typed', '2001-03-01T00:00:00Z'); // the OLDEST as-of arrives LAST

    const res = await history(m);
    expect(res.status).toBe(200);
    const got = res.body.data!.readings;
    expect(got.map(line)).toEqual([
      '2001-01-02 0 points typed',
      '2001-01-03 1 points typed',
      '2001-01-03 2 points email',
      '2001-01-04 3 points import',
      '2001-01-04 4 points typed',
      '2001-01-05 5 points typed',
      '2001-01-07 7 points screenshot',
    ]);
    const dates = got.map((r) => r.asOf);
    expect([...dates].sort()).toEqual(dates);
    // The last element is exactly what the Balances row shows as current.
    const overview = await loadOverview();
    const row = overview.cards.flatMap((c) => c.memberships).find((x) => x.id === m)!;
    expect(got[got.length - 1]).toEqual({ asOf: row.asOf, balance: row.balance, unit: row.unit, source: row.source });
  });

  it('T42i15-I2: the payload is exactly { success, data: { membershipId, readings, truncated } } with four keys per reading, and nothing private', async () => {
    const NUMBER = 'ZQFORTYFOURBEN4';
    const m = await membership(await person('ZQ42I15 Ben Private'), await program('ZQ42I15 Wings', 'airline', 'miles'), NUMBER);
    await reading(m, '2001-01-01', '4', 'miles', 'email', '2001-02-03T04:05:06Z');
    await reading(m, '2001-01-02', '44', 'miles', 'typed', '2001-02-04T04:05:06Z');
    const res = await history(m);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['data', 'success']);
    expect(res.body.success).toBe(true);
    expect(Object.keys(res.body.data!).sort()).toEqual(['membershipId', 'readings', 'truncated']);
    expect(res.body.data!.membershipId).toBe(m);
    expect(res.body.data!.truncated).toBe(false);
    for (const r of res.body.data!.readings) expect(Object.keys(r).sort()).toEqual(['asOf', 'balance', 'source', 'unit']);
    expect(LoyaltyObservationHistoryResponseSchema.safeParse(res.body).success).toBe(true);
    // Not the member number, not the name, not a recorded time, not a reading id.
    for (const leak of [NUMBER, 'ZQ42I15 Ben Private', '2001-02-03', '2001-02-04', '04:05:06', '"id"', '"recordedAt"']) {
      expect(res.text, leak).not.toContain(leak);
    }
  });

  it('T42i15-I3: the cap returns the 400 newest, oldest first; 401 readings are truncated and exactly 400 are not', async () => {
    const p = await program('ZQ42I15 Long Stay Inns');
    const over = await membership(await person('ZQ42I15 Cleo'), p);
    const exact = await membership(await person('ZQ42I15 Dan'), p);
    // The oldest 401 rows are inserted LAST, in reverse, so neither the id nor the arrival order is the as-of order.
    await q(`INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source)
             SELECT $1, DATE '2001-01-01' + n, n % 90, 'points', 'typed' FROM generate_series(400, 0, -1) n`, [over]);
    await q(`INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source)
             SELECT $1, DATE '2001-01-01' + n, n % 90, 'points', 'typed' FROM generate_series(0, 399) n`, [exact]);
    expect(LOYALTY_OBSERVATION_HISTORY_CAP).toBe(400);

    const a = await history(over);
    expect(a.body.data!.truncated).toBe(true);
    const ra = a.body.data!.readings;
    expect(ra).toHaveLength(400);
    expect(ra.some((r) => r.asOf === '2001-01-01')).toBe(false); // the oldest of the 401 is gone
    expect(ra[0].asOf).toBe('2001-01-02');
    const newest = (await one(`SELECT (DATE '2001-01-01' + 400)::text AS d`)).d;
    expect(ra[399]).toEqual({ asOf: newest, balance: String(400 % 90), unit: 'points', source: 'typed' });
    expect([...ra.map((r) => r.asOf)].sort()).toEqual(ra.map((r) => r.asOf));
    expect(LoyaltyObservationHistoryResponseSchema.safeParse(a.body).success).toBe(true);

    const b = await history(exact);
    expect(b.body.data!.truncated).toBe(false);
    expect(b.body.data!.readings).toHaveLength(400);
    expect(b.body.data!.readings[0].asOf).toBe('2001-01-01');
  });

  it('T42i15-I4: a membership with no readings is 200 with an empty list, not truncated', async () => {
    const m = await membership(await person('ZQ42I15 Eve'), await program('ZQ42I15 Empty Inns'));
    const res = await history(m);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { membershipId: m, readings: [], truncated: false } });
  });

  it('T42i15-I5: 401 with no credential, the same 200 for a read-scope token, 400 for malformed ids, 404 for an unknown one, and no member number in any', async () => {
    const NUMBER = 'ZQFORTYFOURFINN4';
    const m = await membership(await person('ZQ42I15 Finn'), await program('ZQ42I15 Refusal Inns'), NUMBER);
    await reading(m, '2001-01-01', '4');
    const mine = await history(m);
    const all: Answer[] = [mine];

    const anon = await history(m, null);
    expect(anon.status).toBe(401);
    expect(anon.body.data).toBeUndefined();
    all.push(anon);

    const scoped = await history(m, readTok);
    expect(scoped.status).toBe(200);
    expect(scoped.text).toBe(mine.text);
    all.push(scoped);

    for (const bad of ['abc', '0', '-1', '01', '1.5']) {
      const r = await history(bad);
      expect(r.status, bad).toBe(400);
      expect(r.body.error?.code, bad).toBe('INVALID_INPUT');
      all.push(r);
    }
    const unknown = await history(2 ** 30);
    expect(unknown.status).toBe(404);
    expect(unknown.body.error?.code).toBe('NOT_FOUND');
    expect(unknown.body.data).toBeUndefined();
    all.push(unknown);

    for (const r of all) expect(r.text).not.toContain(NUMBER);
  });

  it('T42i15-I6: cash keeps two decimals, counts are digits, zero is a reading, and each source comes back as itself', async () => {
    const who = await person('ZQ42I15 Gil');
    const cash = await membership(who, await program('ZQ42I15 Cash Club', 'other', 'usd'));
    const pts = await membership(who, await program('ZQ42I15 Point Club'));
    await reading(cash, '2001-01-01', '4.00', 'usd', 'typed');
    await reading(cash, '2001-01-02', '2.50', 'usd', 'email');
    await reading(cash, '2001-01-03', '0.00', 'usd', 'screenshot');
    await reading(pts, '2001-01-01', '0', 'points', 'import');
    await reading(pts, '2001-01-02', '44', 'points', 'typed');
    await reading(pts, '2001-01-03', '7', 'points', 'email');
    await reading(pts, '2001-01-04', '9', 'points', 'screenshot');

    const c = (await history(cash)).body.data!.readings;
    expect(c.map((r) => r.balance)).toEqual(['4.00', '2.50', '0.00']);
    expect(c.map((r) => r.source)).toEqual(['typed', 'email', 'screenshot']);
    const p = (await history(pts)).body.data!.readings;
    expect(p.map((r) => r.balance)).toEqual(['0', '44', '7', '9']);
    for (const r of p) expect(r.balance).toMatch(/^\d+$/);
    expect(p.map((r) => r.source)).toEqual(['import', 'typed', 'email', 'screenshot']);
  });

  it('T42i15-I7: each membership gets exactly its own readings, however many stays, flights, instruments and inbox reads point at it', async () => {
    const hotel = await program('ZQ42I15 Twin Inns');
    const air = await program('ZQ42I15 Twin Air', 'airline', 'miles');
    const hal = await person('ZQ42I15 Hal');
    const ivy = await person('ZQ42I15 Ivy');
    const busy = await membership(hal, hotel); // same program as `quiet`, and same person as `other`
    const quiet = await membership(ivy, hotel);
    const other = await membership(hal, air);
    for (const [m, n, unit] of [[busy, 3, 'points'], [quiet, 2, 'points'], [other, 4, 'miles']] as const) {
      for (let i = 1; i <= n; i++) await reading(m, `2001-01-0${i}`, String(i), unit);
    }
    // Everything else that can point at `busy`: two stays, two flights, two instruments, two inbox reads.
    for (const code of ['ZQFORTYFOURS1', 'ZQFORTYFOURS2']) {
      await q(`INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, state, source)
               VALUES ($1, $2, $3, DATE '2001-01-02', DATE '2001-01-04', 'booked', 'typed')`, [busy, hotel, code]);
      await q(`INSERT INTO loyalty_segments (membership_id, program_id, confirmation_code, flight_date, origin, destination, carrier, flight_number, state, source)
               VALUES ($1, $2, $3, DATE '2001-01-05', 'ZQA', 'ZQB', 'ZQ', '4', 'booked', 'typed')`, [busy, hotel, code]);
      await q(`INSERT INTO loyalty_instruments (membership_id, kind, description, source) VALUES ($1, 'free_night', $2, 'typed')`, [busy, `ZQ42I15 ${code}`]);
      await q(`INSERT INTO loyalty_inbox_reads (dedupe_key, program_id, received_on, state, attempts, reason, suffix, balance, unit, as_of, program_check, membership_id, read_on)
               VALUES ($1, $2, DATE '2001-01-02', 'pending', 1, 'no_baseline', 'ZQ44', 4, 'points', DATE '2001-01-02', 'match', $3, DATE '2001-01-03')`,
        [key(), hotel, busy]);
    }
    const counts = async (m: number) => (await history(m)).body.data!.readings.length;
    expect(await counts(busy)).toBe(3);
    expect(await counts(quiet)).toBe(2);
    expect(await counts(other)).toBe(4);
    expect((await history(other)).body.data!.readings.every((r) => r.unit === 'miles')).toBe(true);
    expect((await history(quiet)).body.data!.readings.map((r) => r.balance)).toEqual(['1', '2']);
  });

  it('T42i15-I8: a GET writes nothing, and the route exports only GET and POST', async () => {
    const m = await membership(await person('ZQ42I15 Jo'), await program('ZQ42I15 Still Inns'));
    await reading(m, '2001-01-01', '4', 'points', 'typed', '2001-02-01T00:00:00Z');
    await reading(m, '2001-01-02', '44', 'points', 'email', '2001-02-02T00:00:00Z');
    const before = await observationsSnapshot();
    expect(before).toHaveLength(2);
    for (const who of [owner, readTok, null] as Who[]) await history(m, who);
    for (const bad of ['abc', String(2 ** 30)]) await history(bad);
    expect(await observationsSnapshot()).toEqual(before);
    const methods = Object.keys(route).filter((k) => /^[A-Z]+$/.test(k)).sort();
    expect(methods).toEqual(['GET', 'POST']);
    for (const m2 of ['PATCH', 'PUT', 'DELETE']) expect(m2 in route, m2).toBe(false);
  });

  it('T42i15-I9: the POST still answers 201 with the membership, and its reading lands in order in the next GET', async () => {
    const m = await membership(await person('ZQ42I15 Kai'), await program('ZQ42I15 Post Inns'));
    await reading(m, '2001-01-02', '4', 'points', 'typed', '2001-02-01T00:00:00Z');
    await reading(m, '2001-01-06', '6', 'points', 'email', '2001-02-01T00:00:00Z');

    const newer = await post(m, { asOf: '2001-01-09', balance: '9', unit: 'points' });
    expect(newer.status).toBe(201);
    expect(newer.body.success).toBe(true);
    expect(newer.body.data).toMatchObject({ id: m, balance: '9', asOf: '2001-01-09' });
    let got = (await history(m)).body.data!.readings;
    expect(got.map(line)).toEqual(['2001-01-02 4 points typed', '2001-01-06 6 points email', '2001-01-09 9 points typed']);

    // An older as-of entered now is stored in its place by date, not at the end, and is not current.
    const older = await post(m, { asOf: '2001-01-04', balance: '5', unit: 'points' });
    expect(older.status).toBe(201);
    expect(older.body.data).toMatchObject({ id: m, balance: '9', asOf: '2001-01-09' });
    got = (await history(m)).body.data!.readings;
    expect(got.map(line)).toEqual(['2001-01-02 4 points typed', '2001-01-04 5 points typed', '2001-01-06 6 points email', '2001-01-09 9 points typed']);
  });
});
