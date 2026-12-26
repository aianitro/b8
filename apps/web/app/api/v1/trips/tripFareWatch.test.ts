// TV1c — a travel item's fare watch through the real handlers, store and Postgres (TV1c-R1 to R14,
// plan/tasks/TV1-travel-unify/SPEC-TV1c.md), carrying every FW1 case of the planned-visit suite it replaces
// (`places/plans/fareWatch.test.ts`, FW1-I3 to FW1-I10) re-keyed to the item: create and replace, refusals that change
// nothing, the history read, the removal paths, the current fare of FW1 Q8, the page loader, two users as peers, and
// the registry rows.
//
// WHAT THE RE-KEY CHANGED IN THE CARRIED CASES, stated once. A plan's refusals ("That plan's date has passed.", the
// orphan sentence) became the item ladder of Q6 (R4). FW1-I6's four removal paths were watch DELETE, plan DELETE,
// "Did you go? Yes" and the memberless-plan trigger; for an item, DELETE of the watch and of the item still remove every
// fare row (R6, R7), while marking the item `went` and removing its members keep the watch and its history and only
// stop the searches (Q7: turn it back and it resumes), so those two paths are asserted as keeping the rows (R8, R9).
//
// TIER 2, collected by `vitest.integration.config.mts`, in the style of the trips suites: the owner signs in through the
// real passkey path, a second user is enrolled as the peer, a read-scope token is minted, and each handler is called
// directly with a `NextRequest`.
//
// NO JS CLOCK. Every date is produced by SQL from `current_date` (or is a literal 2099 date), and the search keys a
// check row must carry are built with the contract's own planner over that SQL day, so the test and the store agree on
// "current" by construction rather than by a second copy of the rule.
//
// FARE ROWS ARE SEEDED RAW (checks and deals), as the daily job would write them, because no route writes them.
// "NOTHING CHANGED" is a whole snapshot of the six fare tables and of this suite's items and their members as JSON.
//
// EVERYTHING IS FABRICATED: items and members `ZQTV …`, the airports ATL, JFK, HND, NRT, CDG and SEA, round prices.
// CLEANUP IS OF THIS SUITE'S OWN ROWS: the fare tables (which only fare suites write), the items carrying this suite's
// note, its members, and the auth tables (`resetAuth`), as the suite it replaces did. No live URL appears in this file.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { loadFareDealAlerts, loadFareRun, loadFareSummaries, loadTripFareSummary, pendingFareNotices } from '@/lib/fareWatchStore';
import { ROUTES } from '@/lib/giftSurfaceRegistry';
import { FareWatchDetailResponseSchema, FareWatchResponseSchema, planFareSearches, type FareWatchDetailResponse } from '@b8/contracts/fares';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bearer, bootstrapOwner, cookie, enrolSecondUser, ORIGIN, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import * as tripRoute from './[id]/route';
import * as watchRoute from './[id]/fare-watch/route';
import * as settingsRoute from '../fares/settings/route';

const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
const sqlDay = async (expr: string): Promise<string> => (await one(`SELECT to_char(${expr}, 'YYYY-MM-DD') AS d`)).d;
const sqlMonth = async (expr: string): Promise<string> => (await one(`SELECT to_char(date_trunc('month', ${expr}), 'YYYY-MM') AS d`)).d;

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

type Who = EnrolledUser | { bearer: string } | null;
const auth = (who: Who) => (who === null ? {} : 'bearer' in who ? bearer(who.bearer) : cookie(who.token));
type Answer = { status: number; text: string; body: { success: boolean; data?: unknown; error?: { code: string; message: string } } };

function req(method: string, path: string, who: Who, body?: unknown): NextRequest {
  const headers: Record<string, string> = { host: 'localhost:3000', ...auth(who) };
  if (body !== undefined) headers['content-type'] = 'application/json';
  return new NextRequest(`${ORIGIN}/api/v1${path}`, {
    method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  } as ConstructorParameters<typeof NextRequest>[1]);
}
async function read(r: Response): Promise<Answer> {
  const text = await r.text();
  return { status: r.status, text, body: JSON.parse(text) };
}
const params = (id: number | string) => ({ params: Promise.resolve({ id: String(id) }) });
const path = (id: number | string) => `/trips/${id}/fare-watch`;
const putWatch = async (id: number | string, body: unknown, who: Who = owner) => read(await watchRoute.PUT(req('PUT', path(id), who, body), params(id)));
const getWatch = async (id: number | string, who: Who = owner) => read(await watchRoute.GET(req('GET', path(id), who), params(id)));
const delWatch = async (id: number | string, who: Who = owner) => read(await watchRoute.DELETE(req('DELETE', path(id), who), params(id)));
const getTrip = async (id: number) => read(await tripRoute.GET(req('GET', `/trips/${id}`, owner), params(id)));
const patchTrip = async (id: number, body: unknown) => read(await tripRoute.PATCH(req('PATCH', `/trips/${id}`, owner, body), params(id)));
const deleteTrip = async (id: number) => read(await tripRoute.DELETE(req('DELETE', `/trips/${id}`, owner), params(id)));
const putSettings = async (homeAirports: unknown, who: Who = owner) =>
  read(await settingsRoute.PUT(req('PUT', '/fares/settings', who, { homeAirports })));
const getSettings = async (who: Who = owner) => read(await settingsRoute.GET(req('GET', '/fares/settings', who)));
const detailOf = async (id: number, who: Who = owner): Promise<FareWatchDetailResponse> => FareWatchDetailResponseSchema.parse((await getWatch(id, who)).body.data);

const NOT_FOUND_BODY = '{"success":false,"error":{"code":"NOT_FOUND","message":"No such record."}}';
const NEEDS_DATE = 'Fare watching needs a trip with a day or a month.';
const IN_PAST = 'This trip is already in the past.';
const HOME_DEST = 'A destination cannot also be a home airport.';

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

let owner: EnrolledUser;
let peer: EnrolledUser;
let readTok: { bearer: string };
let a: number, b: number;
/** Twelve more members, for the passenger clamp (R9). */
const many: number[] = [];

const NOTE = 'ZQTV FW suite';
const MEMBERS = `SELECT id FROM household_members WHERE display_name LIKE 'ZQTV FW %'`;
const FARE_TABLES = ['fare_deal_notices', 'fare_deals', 'fare_checks', 'trip_fare_watches', 'fare_search_usage', 'fare_settings'];

async function clearWorld(): Promise<void> {
  for (const t of FARE_TABLES) await q(`DELETE FROM ${t}`);
  await q('DELETE FROM trips WHERE note = $1', [NOTE]);
}
async function snapshot(): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const t of FARE_TABLES) out[t] = (await q(`SELECT row_to_json(x)::text AS r FROM ${t} x ORDER BY 1`)).rows.map((r) => r.r);
  out.trips = (await q('SELECT row_to_json(x)::text AS r FROM trips x WHERE note = $1 ORDER BY 1', [NOTE])).rows.map((r) => r.r);
  out.trip_members = (await q(`SELECT row_to_json(x)::text AS r FROM trip_members x WHERE member_id IN (${MEMBERS}) ORDER BY 1`)).rows.map((r) => r.r);
  return out;
}

type Period = { precision: 'day' | 'month' | 'year'; start: string; end?: string } | null;
/** An item seeded raw: its period (or none), its members, its two flags. Named `ZQTV …`, carrying this suite's note. */
async function seedItem(name: string, period: Period, memberIds: number[], flags: { went?: boolean; needsConfirm?: boolean } = {}): Promise<number> {
  const id = Number((await one(
    `INSERT INTO trips (name, note, precision, start_text, end_text, went, needs_confirm) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [name, NOTE, period?.precision ?? null, period?.start ?? null, period ? (period.end ?? period.start) : null, flags.went ?? false, flags.needsConfirm ?? false])).id);
  for (const m of memberIds) await q('INSERT INTO trip_members (trip_id, member_id) VALUES ($1, $2)', [id, m]);
  return id;
}
/** A day item `offset` days from today. */
const dayItem = async (name: string, offset: number, memberIds: number[] = [a]) => seedItem(name, { precision: 'day', start: await sqlDay(`CURRENT_DATE + ${offset}`) }, memberIds);
const rawWatch = (tripId: number, destinations = '{NRT}', nights = 7, target: number | null = null) =>
  q('INSERT INTO trip_fare_watches (trip_id, destinations, nights, target_price) VALUES ($1, $2::text[], $3, $4)', [tripId, destinations, nights, target]);

interface SeedCheck {
  key: string; outbound: string; ret: string; status?: 'ok' | 'empty' | 'failed'; price?: number | null;
  /** Seconds before now for `checked_at`. */
  ago?: number; onOffset?: number; failure?: string | null;
}
async function seedCheck(tripId: number, c: SeedCheck): Promise<number> {
  const status = c.status ?? 'ok';
  return Number((await one(
    `INSERT INTO fare_checks (trip_id, search_key, outbound_date, return_date, adults, departure_ids, arrival_ids, checked_at, checked_on, status, failure, price)
     VALUES ($1, $2, $3::date, $4::date, 2, 'ATL,JFK', 'NRT', NOW() - make_interval(secs => $5), CURRENT_DATE - $6::int, $7, $8, $9) RETURNING id`,
    [tripId, c.key, c.outbound, c.ret, c.ago ?? 0, c.onOffset ?? 0, status, status === 'failed' ? (c.failure ?? 'http') : null,
      status === 'ok' ? (c.price ?? 450) : null])).id);
}
const seedDeal = async (tripId: number, key: string, checkId: number, kind = 'target', price = 450) =>
  Number((await one('INSERT INTO fare_deals (trip_id, kind, search_key, check_id, price) VALUES ($1, $2, $3, $4, $5) RETURNING id', [tripId, kind, key, checkId, price])).id);
const countsFor = async (tripId: number) => (await one(
  `SELECT (SELECT count(*) FROM trip_fare_watches WHERE trip_id = $1)::int AS w, (SELECT count(*) FROM fare_checks WHERE trip_id = $1)::int AS c,
          (SELECT count(*) FROM fare_deals WHERE trip_id = $1)::int AS d,
          (SELECT count(*) FROM fare_deal_notices n JOIN fare_deals d ON d.id = n.deal_id WHERE d.trip_id = $1)::int AS n`, [tripId]));
const isOpen = async (dealId: number) => (await one('SELECT (closed_at IS NULL) AS open FROM fare_deals WHERE id = $1', [dealId])).open as boolean;
/** The watch's current searches, by the contract's planner over Postgres's today. */
async function searchesOf(planDate: string, nights: number, members: number, home: string[], destinations: string[]) {
  const today = await sqlDay('CURRENT_DATE');
  return planFareSearches({ today, planDate, nights, members, homeAirports: home, destinations }).searches;
}
/** A watched day item with one current ok check and one open deal on its current key, for the deal-lifecycle cases. */
async function watchedWithDeal(name: string, offset: number, memberIds: number[] = [a]): Promise<{ id: number; deal: number; key: string }> {
  const id = await dayItem(name, offset, memberIds);
  await rawWatch(id);
  const [s] = await searchesOf(await sqlDay(`CURRENT_DATE + ${offset}`), 7, memberIds.length, ['ATL'], ['NRT']);
  const c = await seedCheck(id, { key: s.searchKey, outbound: s.outboundDate, ret: s.returnDate });
  return { id, deal: await seedDeal(id, s.searchKey, c), key: s.searchKey };
}

beforeAll(async () => {
  await clearWorld();
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQTV FW %'`);
  await resetAuth();
  owner = await bootstrapOwner();
  peer = await enrolSecondUser(owner.token);
  readTok = { bearer: (await createPersonalToken({ label: 'zqtv fw read', scope: 'read', userId: owner.userId })).token };
  a = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQTV FW Ann') RETURNING id`)).id;
  b = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQTV FW Bob') RETURNING id`)).id;
  for (let i = 1; i <= 12; i++) many.push((await one(`INSERT INTO household_members (display_name) VALUES ($1) RETURNING id`, [`ZQTV FW M${i}`])).id);
}, 60_000);
beforeEach(clearWorld);
afterAll(async () => {
  await clearWorld();
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQTV FW %'`);
  await resetAuth();
});

// ─── R1, R2: access and ids ────────────────────────────────────────────────────────────────────

describe('TV1c-R1 access (FW1-I4)', () => {
  it('no credential is 401 on GET, PUT and DELETE, and nothing changes', async () => {
    const id = await dayItem('ZQTV R1', 30);
    await rawWatch(id);
    const before = await snapshot();
    for (const r of [await putWatch(id, { destinations: ['HND'] }, null), await delWatch(id, null), await getWatch(id, null)]) expect(r.status).toBe(401);
    expect(await snapshot()).toEqual(before);
  });
  it('a read-scope token is refused on PUT and DELETE with INSUFFICIENT_SCOPE, and nothing changes', async () => {
    const id = await dayItem('ZQTV R1', 30);
    await rawWatch(id);
    const before = await snapshot();
    const p = await putWatch(id, { destinations: ['HND'] }, readTok);
    expect([p.status, p.body.error?.code]).toEqual([403, 'INSUFFICIENT_SCOPE']);
    const d = await delWatch(id, readTok);
    expect([d.status, d.body.error?.code]).toEqual([403, 'INSUFFICIENT_SCOPE']);
    expect(await snapshot()).toEqual(before);
  });
  it('a read-scope token may GET', async () => {
    const id = await dayItem('ZQTV R1', 30);
    await rawWatch(id);
    const r = await getWatch(id, readTok);
    expect(r.status).toBe(200);
    expect(FareWatchDetailResponseSchema.parse(r.body.data).watch?.tripId).toBe(id);
  });
});

describe('TV1c-R2 ids (FW1-I4)', () => {
  it.each(['abc', '0', '-1', '1.5', '99999999999', '01'])('%s is 400 with the one sentence on all three methods, and nothing is stored', async (bad) => {
    await dayItem('ZQTV R2', 30);
    const before = await snapshot();
    for (const r of [await putWatch(bad, { destinations: ['NRT'] }), await getWatch(bad), await delWatch(bad)]) {
      expect([r.status, r.body.error?.code, r.body.error?.message]).toEqual([400, 'INVALID_INPUT', 'The trip id is not valid.']);
    }
    expect(await snapshot()).toEqual(before);
  });
  it('an absent item is 404 with the one body on GET and PUT, and DELETE answers removed false', async () => {
    const missing = Number((await one('SELECT COALESCE(max(id), 0) + 1000 AS id FROM trips')).id);
    const before = await snapshot();
    const p = await putWatch(missing, { destinations: ['NRT'] });
    expect([p.status, p.text]).toEqual([404, NOT_FOUND_BODY]);
    const g = await getWatch(missing);
    expect([g.status, g.text]).toEqual([404, NOT_FOUND_BODY]);
    const d = await delWatch(missing);
    expect([d.status, d.body.data]).toEqual([200, { removed: false }]);
    expect(await snapshot()).toEqual(before);
  });
});

// ─── R3: create and replace ────────────────────────────────────────────────────────────────────

describe('TV1c-R3 create and replace (FW1-I3)', () => {
  it('PUT creates the watch with codes ascending upper-case, a second PUT replaces it, and nights defaults to 7', async () => {
    const id = await dayItem('ZQTV R3', 30, [a, b]);
    const tripBefore = (await getTrip(id)).text;
    const r = await putWatch(id, { destinations: ['nrt', 'hnd'], nights: 10, targetPrice: 500 });
    expect(r.status).toBe(200);
    expect(FareWatchResponseSchema.parse(r.body.data)).toEqual({ watch: { tripId: id, destinations: ['HND', 'NRT'], nights: 10, targetPrice: 500 } });
    expect((await q('SELECT array_to_string(destinations, \',\') AS d, nights, target_price FROM trip_fare_watches')).rows)
      .toEqual([{ d: 'HND,NRT', nights: 10, target_price: 500 }]);
    const again = await putWatch(id, { destinations: ['NRT'] });
    expect(again.status).toBe(200);
    expect((again.body.data as { watch: unknown }).watch).toEqual({ tripId: id, destinations: ['NRT'], nights: 7, targetPrice: null });
    expect(Number((await one('SELECT count(*)::int AS n FROM trip_fare_watches')).n)).toBe(1);
    // The item's own JSON is byte-identical, with no fare key.
    const tripAfter = (await getTrip(id)).text;
    expect(tripAfter).toBe(tripBefore);
    expect(tripAfter).not.toMatch(/fare|watch/i);
  });
  it('a replace keeps the earlier checks and deals', async () => {
    const id = await dayItem('ZQTV R3', 30);
    await rawWatch(id);
    const c = await seedCheck(id, { key: 'zqtv-old', outbound: await sqlDay('CURRENT_DATE + 30'), ret: await sqlDay('CURRENT_DATE + 37') });
    await seedDeal(id, 'zqtv-old', c);
    expect((await putWatch(id, { destinations: ['HND'], nights: 5 })).status).toBe(200);
    expect(await countsFor(id)).toMatchObject({ w: 1, c: 1, d: 1 });
  });
  it('a replace is an upsert: the watch row is updated in place, so its provenance row survives (CONTRACT.md TV1c deviation 1)', async () => {
    const id = await dayItem('ZQTV R3', 30);
    await rawWatch(id);
    const created = (await one('SELECT created_at::text AS t FROM trip_fare_watches WHERE trip_id = $1', [id])).t;
    await q('INSERT INTO trip_fare_watch_origins (trip_id, plan_id) VALUES ($1, 2147483000)', [id]);
    try {
      expect((await putWatch(id, { destinations: ['HND'], nights: 9 })).status).toBe(200);
      expect(Number((await one('SELECT count(*)::int AS n FROM trip_fare_watch_origins WHERE trip_id = $1', [id])).n)).toBe(1);
      expect((await one('SELECT created_at::text AS t FROM trip_fare_watches WHERE trip_id = $1', [id])).t).toBe(created);
    } finally {
      await q('DELETE FROM trip_fare_watch_origins WHERE trip_id = $1', [id]);
    }
  });
  it('a month item for the current month and a day item dated tomorrow or today may be watched (FW1-I3, FW1-I4)', async () => {
    const month = await seedItem('ZQTV R3 month', { precision: 'month', start: await sqlMonth('CURRENT_DATE') }, [a]);
    expect((await putWatch(month, { destinations: ['NRT'], targetPrice: 99999 })).status).toBe(200);
    const tomorrow = await dayItem('ZQTV R3 tomorrow', 1);
    expect((await putWatch(tomorrow, { destinations: ['CDG'], nights: 60, targetPrice: 1 })).status).toBe(200);
    const today = await dayItem('ZQTV R3 today', 0);
    expect((await putWatch(today, { destinations: ['NRT'] })).status).toBe(200);
  });
});

// ─── R4: the refusal ladder ────────────────────────────────────────────────────────────────────

/** The five refused states, each with its unrefused twin (the only difference), and the sentence it answers. */
const STATES: { label: string; refused: () => Promise<number>; twin: () => Promise<number>; message: string }[] = [
  { label: 'an undated item', message: NEEDS_DATE,
    refused: () => seedItem('ZQTV R4 undated', null, [a]), twin: () => dayItem('ZQTV R4 twin', 30) },
  { label: 'a year item', message: NEEDS_DATE,
    refused: async () => seedItem('ZQTV R4 year', { precision: 'year', start: (await sqlDay('CURRENT_DATE + 30')).slice(0, 4) }, [a]),
    twin: async () => seedItem('ZQTV R4 twin', { precision: 'month', start: await sqlMonth('CURRENT_DATE + 30') }, [a]) },
  { label: 'a past item (period ended)', message: IN_PAST,
    refused: () => dayItem('ZQTV R4 past', -1), twin: () => dayItem('ZQTV R4 twin', 0) },
  { label: 'a went item with a future period', message: IN_PAST,
    refused: async () => seedItem('ZQTV R4 went', { precision: 'day', start: await sqlDay('CURRENT_DATE + 30') }, [a], { went: true }),
    twin: async () => seedItem('ZQTV R4 twin', { precision: 'day', start: await sqlDay('CURRENT_DATE + 30') }, [a], { went: false }) },
  { label: 'an item awaiting "Did you go?"', message: IN_PAST,
    refused: async () => seedItem('ZQTV R4 pending', { precision: 'day', start: await sqlDay('CURRENT_DATE + 30') }, [a], { needsConfirm: true }),
    twin: async () => seedItem('ZQTV R4 twin', { precision: 'day', start: await sqlDay('CURRENT_DATE + 30') }, [a], { needsConfirm: false }) },
];

describe('TV1c-R4 the refusal ladder (FW1-I4)', () => {
  it.each(STATES)('$label is refused with its sentence and stores nothing', async (c) => {
    await putSettings(['ATL', 'JFK']);
    const id = await c.refused();
    const before = await snapshot();
    const r = await putWatch(id, { destinations: ['CDG'] });
    expect([r.status, r.body.error?.code, r.body.error?.message]).toEqual([400, 'INVALID_INPUT', c.message]);
    expect(await snapshot()).toEqual(before);
  });
  it.each(STATES)('negative control: the twin of $label, differing only there, is accepted', async (c) => {
    await putSettings(['ATL', 'JFK']);
    const id = await c.twin();
    const r = await putWatch(id, { destinations: ['CDG'] });
    expect(r.status).toBe(200);
  });
  it('a destination that is a stored home airport is refused with its sentence, changing nothing', async () => {
    await putSettings(['ATL', 'JFK']);
    const id = await dayItem('ZQTV R4 home', 30);
    const before = await snapshot();
    const h = await putWatch(id, { destinations: ['NRT', 'jfk'] });
    expect([h.status, h.body.error?.message]).toEqual([400, HOME_DEST]);
    expect(await snapshot()).toEqual(before);
  });
  it('the order is pinned: an undated item with a home-airport destination answers the day-or-month sentence', async () => {
    await putSettings(['ATL', 'JFK']);
    const undated = await seedItem('ZQTV R4 order', null, [a]);
    expect((await putWatch(undated, { destinations: ['ATL'] })).body.error?.message).toBe(NEEDS_DATE);
    const past = await dayItem('ZQTV R4 order past', -3);
    expect((await putWatch(past, { destinations: ['ATL'] })).body.error?.message).toBe(IN_PAST);
  });
  it('a malformed body is 400 with one fixed sentence that echoes nothing, and nothing is stored', async () => {
    const id = await dayItem('ZQTV R4 body', 30);
    const before = await snapshot();
    const bodies: unknown[] = [{}, { destinations: [] }, { destinations: ['NR'] }, { destinations: ['NRT'], zqtvx: 1 }, { destinations: ['NRT'], nights: 0 },
      { destinations: ['NRT'], nights: 61 }, { destinations: ['NRT'], targetPrice: 0 }, { destinations: ['NRT'], nights: '7' },
      { destinations: ['NRT'], targetPrice: 450.5 }, { destinations: ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF', 'GGG'] },
      { destinations: ['NRT', 'nrt'] }, 'not json'];
    const messages = new Set<string>();
    for (const body of bodies) {
      const r = await putWatch(id, body);
      expect(r.status).toBe(400);
      expect(r.body.error?.code).toBe('INVALID_INPUT');
      expect(r.text).not.toMatch(/zqtvx|"NR"|GGG/);
      messages.add(r.body.error!.message);
    }
    expect(messages.size).toBe(1);
    expect(await snapshot()).toEqual(before);
  });
});

// ─── R5: the detail read ───────────────────────────────────────────────────────────────────────

describe('TV1c-R5 the detail read (FW1-I5)', () => {
  it('an item with no watch answers everything empty', async () => {
    const bare = await dayItem('ZQTV R5 bare', 30);
    expect((await getWatch(bare)).body.data).toEqual({ watch: null, current: null, checks: [], deals: [] });
  });
  it('GET answers the watch, its current fare, the newest 60 checks by (checked_at, id) and the open deals, and nothing of another item', async () => {
    const day = await sqlDay('CURRENT_DATE + 30');
    const ret = await sqlDay('CURRENT_DATE + 37');
    const id = await dayItem('ZQTV R5', 30);
    const other = await dayItem('ZQTV R5 other', 30);
    await rawWatch(id);
    await rawWatch(other);
    const ids: number[] = [];
    // 70 rows over two keys; every pair shares a checked_at, so `id` must break the tie.
    for (let i = 0; i < 70; i++) {
      const status = i % 7 === 3 ? 'failed' : i % 7 === 5 ? 'empty' : 'ok';
      ids.push(await seedCheck(id, { key: i % 2 === 0 ? 'zqtv-a' : 'zqtv-b', outbound: day, ret, status, price: 400 + i, ago: 1000 - Math.floor(i / 2), failure: 'timeout' }));
    }
    await seedCheck(other, { key: 'zqtv-other', outbound: day, ret, price: 111 });
    const open = await seedDeal(id, 'zqtv-a', ids[68]);
    const closed = await seedDeal(id, 'zqtv-b', ids[67], 'new_low');
    await q('UPDATE fare_deals SET closed_at = NOW() WHERE id = $1', [closed]);
    const detail = await detailOf(id);
    expect(detail.watch).toEqual({ tripId: id, destinations: ['NRT'], nights: 7, targetPrice: null });
    expect(detail.checks).toHaveLength(60);
    expect(detail.checks.map((c) => c.id)).toEqual([...ids].reverse().slice(0, 60));
    expect(detail.checks.some((c) => c.price === 111)).toBe(false);
    expect(detail.deals.map((d) => d.id)).toEqual([open]);
    expect(detail.checks.find((c) => c.status === 'failed')).toMatchObject({ failure: 'timeout', price: null });
    expect(detail.current!.deal).toBe(true);
    // No home airports are stored, so no search is current and no fare is shown, whatever the history holds.
    expect(detail.current).toMatchObject({ price: null, ageDays: null });
  });
  it('65 checks give 60, and a check with an older checked_at but a larger id sorts by checked_at first', async () => {
    const day = await sqlDay('CURRENT_DATE + 30');
    const ret = await sqlDay('CURRENT_DATE + 37');
    const id = await dayItem('ZQTV R5 order', 30);
    await rawWatch(id);
    const ids: number[] = [];
    for (let i = 0; i < 64; i++) ids.push(await seedCheck(id, { key: 'zqtv-o', outbound: day, ret, ago: 100 - i }));
    // Inserted last (largest id) but checked earliest of all.
    const late = await seedCheck(id, { key: 'zqtv-o', outbound: day, ret, ago: 5000 });
    const detail = await detailOf(id);
    expect(detail.checks).toHaveLength(60);
    expect(detail.checks.map((c) => c.id)).toEqual([...ids].reverse().slice(0, 60));
    expect(detail.checks.map((c) => c.id)).not.toContain(late);
    expect(detail.checks[0].id).toBe(ids[63]);
  });
  it('a watch with no check yet answers No fare yet as nulls, not zeros, and empty lists', async () => {
    await putSettings(['ATL']);
    const id = await dayItem('ZQTV R5 none', 30);
    await putWatch(id, { destinations: ['NRT'] });
    expect(await detailOf(id)).toEqual({
      watch: { tripId: id, destinations: ['NRT'], nights: 7, targetPrice: null },
      current: { price: null, ageDays: null, deal: false, lastFailed: false }, checks: [], deals: [],
    });
  });
  it('open deals come newest first', async () => {
    const id = await dayItem('ZQTV R5 deals', 30);
    await rawWatch(id);
    const c = await seedCheck(id, { key: 'zqtv-d', outbound: await sqlDay('CURRENT_DATE + 30'), ret: await sqlDay('CURRENT_DATE + 37') });
    const first = await seedDeal(id, 'zqtv-d', c, 'target');
    const second = await seedDeal(id, 'zqtv-d', c, 'new_low');
    expect((await detailOf(id)).deals.map((d) => d.id)).toEqual([second, first]);
  });
});

// ─── R6, R7: removal ───────────────────────────────────────────────────────────────────────────

/** A watched item with one check, one deal and one notice. */
async function watched(name: string, offset: number, members: number[] = [a]): Promise<number> {
  const id = await dayItem(name, offset, members);
  await rawWatch(id);
  const c = await seedCheck(id, { key: `zqtv-${name}`, outbound: await sqlDay(`CURRENT_DATE + ${offset}`), ret: await sqlDay(`CURRENT_DATE + ${offset + 7}`) });
  const d = await seedDeal(id, `zqtv-${name}`, c);
  await q('INSERT INTO fare_deal_notices (deal_id, user_id) VALUES ($1, $2)', [d, owner.userId]);
  expect(await countsFor(id)).toEqual({ w: 1, c: 1, d: 1, n: 1 });
  return id;
}

describe('TV1c-R6 turning the watch off (FW1-I6)', () => {
  it('DELETE removes the watch with its checks, deals and notices; the item stays; a second DELETE is removed false', async () => {
    const unrelated = await watched('ZQTV R6 other', 30);
    const id = await watched('ZQTV R6', 30);
    expect((await delWatch(id)).body.data).toEqual({ removed: true });
    expect((await delWatch(id)).body.data).toEqual({ removed: false });
    expect(await countsFor(id)).toEqual({ w: 0, c: 0, d: 0, n: 0 });
    expect(Number((await one('SELECT count(*)::int AS n FROM trips WHERE id = $1', [id])).n)).toBe(1);
    expect(await countsFor(unrelated)).toEqual({ w: 1, c: 1, d: 1, n: 1 });
  });
  it('DELETE is allowed on an item in any state, including past and undated', async () => {
    const past = await dayItem('ZQTV R6 past', -10);
    await rawWatch(past);
    expect((await delWatch(past)).body.data).toEqual({ removed: true });
    const undated = await seedItem('ZQTV R6 undated', null, [a]);
    await rawWatch(undated);
    expect((await delWatch(undated)).body.data).toEqual({ removed: true });
    const bare = await dayItem('ZQTV R6 bare', 3);
    expect((await delWatch(bare)).body.data).toEqual({ removed: false });
  });
  it('turning a watch off leaves the monthly search counter as it was', async () => {
    const id = await dayItem('ZQTV R6 cap', 30);
    await rawWatch(id);
    await q(`INSERT INTO fare_search_usage (month, used) VALUES (date_trunc('month', CURRENT_DATE)::date, 4)`);
    expect((await delWatch(id)).body.data).toEqual({ removed: true });
    expect((await one('SELECT used FROM fare_search_usage')).used).toBe(4);
  });
});

describe('TV1c-R7 deleting the item', () => {
  it('DELETE /api/v1/trips/[id] removes its watch, checks, deals and notices and nothing of another item', async () => {
    const unrelated = await watched('ZQTV R7 other', 30, [a, b]);
    const id = await watched('ZQTV R7', 30);
    const r = await deleteTrip(id);
    expect([r.status, r.body.data]).toEqual([200, { id }]);
    expect(await countsFor(id)).toEqual({ w: 0, c: 0, d: 0, n: 0 });
    expect(await countsFor(unrelated)).toEqual({ w: 1, c: 1, d: 1, n: 1 });
  });
});

// ─── R8: item edits close stale deals ──────────────────────────────────────────────────────────

describe('TV1c-R8 an item edit closes the deals its searches no longer make (Q11)', () => {
  beforeEach(async () => { await putSettings(['ATL']); });
  it('moving the period to another day closes the deal at once; GET shows no deal', async () => {
    const w = await watchedWithDeal('ZQTV R8 period', 30);
    const day = await sqlDay('CURRENT_DATE + 31');
    expect((await patchTrip(w.id, { precision: 'day', start: day, end: day })).status).toBe(200);
    expect(await isOpen(w.deal)).toBe(false);
    expect((await detailOf(w.id)).deals).toEqual([]);
  });
  it('changing the members (so the passenger count) closes the deal', async () => {
    const w = await watchedWithDeal('ZQTV R8 members', 30, [a]);
    expect((await patchTrip(w.id, { memberIds: [a, b] })).status).toBe(200);
    expect(await isOpen(w.deal)).toBe(false);
    expect((await detailOf(w.id)).deals).toEqual([]);
  });
  it('marking the item went closes the deal, and keeps the watch and its history (Q7)', async () => {
    const w = await watchedWithDeal('ZQTV R8 went', 30);
    expect((await patchTrip(w.id, { went: true })).status).toBe(200);
    expect(await isOpen(w.deal)).toBe(false);
    expect(await countsFor(w.id)).toMatchObject({ w: 1, c: 1, d: 1 });
    expect((await detailOf(w.id)).deals).toEqual([]);
    // Turned back, it searches again: its key is current once more.
    expect((await patchTrip(w.id, { went: false })).status).toBe(200);
    expect((await loadFareRun()).searches.filter((s) => s.tripId === w.id).map((s) => s.searchKey)).toEqual([w.key]);
  });
  it('negative control: a PATCH of the name only leaves the deal open', async () => {
    const w = await watchedWithDeal('ZQTV R8 name', 30);
    expect((await patchTrip(w.id, { name: 'ZQTV R8 renamed' })).status).toBe(200);
    expect(await isOpen(w.deal)).toBe(true);
    expect((await detailOf(w.id)).deals.map((d) => d.id)).toEqual([w.deal]);
  });
  it('a refused PATCH rolls back and closes nothing', async () => {
    const w = await watchedWithDeal('ZQTV R8 refused', 30);
    const r = await patchTrip(w.id, { precision: 'day', start: '2099-02-30', end: '2099-02-30' });
    expect(r.status).toBe(400);
    expect(await isOpen(w.deal)).toBe(true);
  });
  it('removing a member from the household keeps the item\'s watch and history (the old memberless-plan path)', async () => {
    const lone = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQTV FW Lone') RETURNING id`)).id;
    const id = await watched('ZQTV R8 lone', 30, [lone]);
    await q('DELETE FROM household_members WHERE id = $1', [lone]);
    expect(Number((await one('SELECT count(*)::int AS n FROM trips WHERE id = $1', [id])).n)).toBe(1);
    expect(await countsFor(id)).toEqual({ w: 1, c: 1, d: 1, n: 1 });
  });
});

// ─── R9, R10: passengers and dates ─────────────────────────────────────────────────────────────

describe('TV1c-R9 passengers are the member count', () => {
  beforeEach(async () => { await putSettings(['ATL']); });
  const adultsOf = async (id: number) => (await loadFareRun()).searches.filter((s) => s.tripId === id).map((s) => s.adults);
  it('an item with three places and three members searches for 3 adults, not 9', async () => {
    const id = await dayItem('ZQTV R9 three', 30, [a, b, many[0]]);
    for (const code of ['JP', 'FR', 'DE']) await q(`INSERT INTO trip_places (trip_id, place_kind, place_code) VALUES ($1, 'country', $2)`, [id, code]);
    await rawWatch(id);
    expect(await adultsOf(id)).toEqual([3]);
    // And one summary row, not three.
    expect(Object.keys(await loadFareSummaries())).toEqual([String(id)]);
  });
  it('no member searches as 1 adult, and twelve are clamped to 9', async () => {
    const none = await dayItem('ZQTV R9 none', 30, []);
    const twelve = await dayItem('ZQTV R9 twelve', 31, many);
    await rawWatch(none);
    await rawWatch(twelve);
    expect(await adultsOf(none)).toEqual([1]);
    expect(await adultsOf(twelve)).toEqual([9]);
  });
});

describe('TV1c-R10 which dates are searched (Q3)', () => {
  beforeEach(async () => { await putSettings(['ATL']); });
  const searchesFor = async (id: number) => (await loadFareRun()).searches.filter((s) => s.tripId === id);
  it('a day item searches its start day, returning start plus nights; its end day is ignored', async () => {
    const start = await sqlDay('CURRENT_DATE + 30');
    const id = await seedItem('ZQTV R10 day', { precision: 'day', start, end: await sqlDay('CURRENT_DATE + 50') }, [a]);
    await rawWatch(id, '{NRT}', 9);
    const s = await searchesFor(id);
    expect(s.map((x) => [x.outboundDate, x.returnDate])).toEqual([[start, await sqlDay('CURRENT_DATE + 39')]]);
  });
  it('a month item searches the 7th, 14th and 21st of its START month only, even when the period spans two months', async () => {
    const first = await sqlMonth('CURRENT_DATE + 70');
    const next = await sqlMonth('CURRENT_DATE + 100');
    const id = await seedItem('ZQTV R10 month', { precision: 'month', start: first, end: next }, [a]);
    await rawWatch(id);
    expect((await searchesFor(id)).map((x) => x.outboundDate)).toEqual([`${first}-07`, `${first}-14`, `${first}-21`]);
  });
  it('the current month keeps only the days strictly after today, and a day beyond 330 days is dropped', async () => {
    const month = await sqlMonth('CURRENT_DATE');
    const cur = await seedItem('ZQTV R10 now', { precision: 'month', start: month }, [a]);
    const far = await dayItem('ZQTV R10 far', 331);
    await rawWatch(cur);
    await rawWatch(far);
    expect((await searchesFor(cur)).map((x) => x.searchKey)).toEqual((await searchesOf(month, 7, 1, ['ATL'], ['NRT'])).map((x) => x.searchKey));
    const today = await sqlDay('CURRENT_DATE');
    expect((await searchesFor(cur)).every((x) => x.outboundDate > today)).toBe(true);
    expect(await searchesFor(far)).toEqual([]);
  });
  it('a year item and an undated item with a watch row give no search and no error, and a current of nulls', async () => {
    const year = await seedItem('ZQTV R10 year', { precision: 'year', start: (await sqlDay('CURRENT_DATE + 30')).slice(0, 4) }, [a]);
    const undated = await seedItem('ZQTV R10 undated', null, [a]);
    await rawWatch(year);
    await rawWatch(undated);
    const ok = await dayItem('ZQTV R10 ok', 30);
    await rawWatch(ok);
    const run = await loadFareRun();
    expect(run.searches.filter((s) => s.tripId === year || s.tripId === undated)).toEqual([]);
    expect(run.searches.filter((s) => s.tripId === ok)).toHaveLength(1);
    for (const id of [year, undated]) expect((await detailOf(id)).current).toMatchObject({ price: null, ageDays: null });
  });
});

// ─── R11: summaries (FW1-I7, FW1-I8) ───────────────────────────────────────────────────────────

describe('TV1c-R11 summaries keyed by the trip id', () => {
  it('the current fare is the lowest latest ok price over current keys, a later failure sets lastFailed, stale and past keys are ignored', async () => {
    await putSettings(['ATL', 'JFK']);
    const month = await sqlMonth('CURRENT_DATE + 70');
    const id = await seedItem('ZQTV R11 month', { precision: 'month', start: month }, [a, b]);
    await rawWatch(id, '{HND,NRT}', 7, null);
    const [s1, s2, s3] = await searchesOf(month, 7, 2, ['ATL', 'JFK'], ['HND', 'NRT']);
    expect(s3).toBeDefined();
    // s1: an older 300 then a newer 450 (the latest wins, not the lowest); s2: 400, two days old.
    await seedCheck(id, { key: s1.searchKey, outbound: s1.outboundDate, ret: s1.returnDate, price: 300, ago: 500, onOffset: 5 });
    await seedCheck(id, { key: s1.searchKey, outbound: s1.outboundDate, ret: s1.returnDate, price: 450, ago: 400, onOffset: 4 });
    await seedCheck(id, { key: s2.searchKey, outbound: s2.outboundDate, ret: s2.returnDate, price: 400, ago: 300, onOffset: 2 });
    // A key that is not current (nights edited) with a lower price, and one whose outbound is today.
    const today = await sqlDay('CURRENT_DATE');
    await seedCheck(id, { key: `${s1.outboundDate}|${s1.returnDate}|2|ATL,JFK|HND,NRT|zqtv-stale`, outbound: s1.outboundDate, ret: s1.returnDate, price: 100, ago: 200 });
    await seedCheck(id, { key: `${today}|${s1.returnDate}|2|ATL,JFK|HND,NRT`, outbound: today, ret: s1.returnDate, price: 50, ago: 150 });
    expect((await loadFareSummaries())[String(id)]).toEqual({ price: 400, ageDays: 2, deal: false, lastFailed: false });
    // A later failed attempt for s2 keeps 400 current and sets lastFailed.
    await seedCheck(id, { key: s2.searchKey, outbound: s2.outboundDate, ret: s2.returnDate, status: 'failed', ago: 10 });
    expect((await loadFareSummaries())[String(id)]).toEqual({ price: 400, ageDays: 2, deal: false, lastFailed: true });
    // Editing nights makes every stored key stale: no fare yet.
    await q('UPDATE trip_fare_watches SET nights = 9 WHERE trip_id = $1', [id]);
    expect((await loadFareSummaries())[String(id)]).toEqual({ price: null, ageDays: null, deal: false, lastFailed: true });
    // The detail read's `current` is the same summary.
    await q('UPDATE trip_fare_watches SET nights = 7 WHERE trip_id = $1', [id]);
    expect((await detailOf(id)).current).toEqual({ price: 400, ageDays: 2, deal: false, lastFailed: true });
  });
  it('equal prices on two current keys go to the earlier outbound day', async () => {
    await putSettings(['ATL']);
    const month = await sqlMonth('CURRENT_DATE + 70');
    const id = await seedItem('ZQTV R11 tie', { precision: 'month', start: month }, [a]);
    await rawWatch(id, '{NRT}', 7, null);
    const [s1, s2] = await searchesOf(month, 7, 1, ['ATL'], ['NRT']);
    await seedCheck(id, { key: s2.searchKey, outbound: s2.outboundDate, ret: s2.returnDate, price: 400, onOffset: 1 });
    await seedCheck(id, { key: s1.searchKey, outbound: s1.outboundDate, ret: s1.returnDate, price: 400, onOffset: 3 });
    expect((await loadFareSummaries())[String(id)]).toMatchObject({ price: 400, ageDays: 3 });
  });
  it('the page loader returns a summary only for watched items, deal true exactly when a deal is open, and the store names no ledger table', async () => {
    const day = await sqlDay('CURRENT_DATE + 30');
    const ret = await sqlDay('CURRENT_DATE + 37');
    const watchedId = await dayItem('ZQTV R11 watched', 30);
    const dealt = await dayItem('ZQTV R11 dealt', 30, [a, b]);
    const unwatched = await dayItem('ZQTV R11 unwatched', 30);
    await rawWatch(watchedId);
    await rawWatch(dealt);
    const c = await seedCheck(dealt, { key: 'zqtv-d', outbound: day, ret });
    const closedDeal = await seedDeal(dealt, 'zqtv-d', c, 'new_low');
    await q('UPDATE fare_deals SET closed_at = NOW() WHERE id = $1', [closedDeal]);
    expect(Object.keys(await loadFareSummaries()).sort()).toEqual([String(watchedId), String(dealt)].sort());
    expect((await loadFareSummaries())[String(dealt)].deal).toBe(false);
    await seedDeal(dealt, 'zqtv-d', c);
    const s = await loadFareSummaries();
    expect(s[String(dealt)].deal).toBe(true);
    expect(s[String(watchedId)].deal).toBe(false);
    expect(s[String(unwatched)]).toBeUndefined();
    const src = readFileSync(fileURLToPath(new URL('../../../../lib/fareWatchStore.ts', import.meta.url)), 'utf8');
    expect(src).not.toMatch(/\b(transactions|accounts|budget_categories|visibleTransactions|trip_charges|trip_lines)\b/i);
  });
  it('one summary per watched item however many members it has, keyed by the trip id as text; loadTripFareSummary is the same', async () => {
    await putSettings(['ATL']);
    const day = await sqlDay('CURRENT_DATE + 30');
    const id = await dayItem('ZQTV R11 members', 30, [a, b]);
    await rawWatch(id);
    const [s1] = await searchesOf(day, 7, 2, ['ATL'], ['NRT']);
    expect(s1.adults).toBe(2);
    await seedCheck(id, { key: s1.searchKey, outbound: s1.outboundDate, ret: s1.returnDate, price: 650, onOffset: 1 });
    const all = await loadFareSummaries();
    expect(all).toEqual({ [String(id)]: { price: 650, ageDays: 1, deal: false, lastFailed: false } });
    expect(await loadTripFareSummary(id)).toEqual(all[String(id)]);
    expect(await loadTripFareSummary(await dayItem('ZQTV R11 none', 30))).toBeNull();
  });
});

// ─── R12, R13: the card and the push ───────────────────────────────────────────────────────────

describe('TV1c-R12 the alert card lists only watchable items, by name', () => {
  it('a went, a past and an undated item\'s open deals are absent; the label is the item name; order is (opened_at, id)', async () => {
    const live = await watchedWithDeal('ZQTV R12 live', 30);
    const goneWent = await watchedWithDeal('ZQTV R12 went', 31);
    const gonePast = await watchedWithDeal('ZQTV R12 past', 32);
    const goneUndated = await watchedWithDeal('ZQTV R12 undated', 33);
    await q('UPDATE trips SET went = TRUE WHERE id = $1', [goneWent.id]);
    await q(`UPDATE trips SET start_text = to_char(CURRENT_DATE - 2, 'YYYY-MM-DD'), end_text = to_char(CURRENT_DATE - 2, 'YYYY-MM-DD') WHERE id = $1`, [gonePast.id]);
    await q('UPDATE trips SET precision = NULL, start_text = NULL, end_text = NULL WHERE id = $1', [goneUndated.id]);
    // A second deal on the live item, opened later.
    const c = Number((await one('SELECT check_id FROM fare_deals WHERE id = $1', [live.deal])).check_id);
    const later = await seedDeal(live.id, live.key, c, 'new_low', 450);
    const alerts = await loadFareDealAlerts();
    expect(alerts.map((x) => [x.id, x.tripId, x.placeLabel])).toEqual([[later, live.id, 'ZQTV R12 live'], [live.deal, live.id, 'ZQTV R12 live']]);
    // The same opened_at: id breaks the tie.
    await q('UPDATE fare_deals SET opened_at = (SELECT opened_at FROM fare_deals WHERE id = $1) WHERE id = $2', [live.deal, later]);
    expect((await loadFareDealAlerts()).map((x) => x.id)).toEqual([later, live.deal].sort((x, y) => y - x));
  });
  it('an item awaiting "Did you go?" and a year item are absent too', async () => {
    const pending = await watchedWithDeal('ZQTV R12 pending', 30);
    const year = await watchedWithDeal('ZQTV R12 year', 31);
    await q('UPDATE trips SET needs_confirm = TRUE WHERE id = $1', [pending.id]);
    await q(`UPDATE trips SET precision = 'year', start_text = left(start_text, 4), end_text = left(end_text, 4) WHERE id = $1`, [year.id]);
    expect(await loadFareDealAlerts()).toEqual([]);
  });
});

describe('TV1c-R13 the push read', () => {
  it('leaves out non-watchable items and revoked users, and a user already told of a deal is not listed for it', async () => {
    const live = await watchedWithDeal('ZQTV R13 live', 30);
    const went = await watchedWithDeal('ZQTV R13 went', 31);
    await q('UPDATE trips SET went = TRUE WHERE id = $1', [went.id]);
    const revoked = Number((await one(`INSERT INTO users (display_name, revoked_at) VALUES ('ZQTV FW revoked', NOW()) RETURNING id`)).id);
    try {
      let pending = await pendingFareNotices();
      expect(pending.get(owner.userId)).toEqual([live.deal]);
      expect(pending.get(peer.userId)).toEqual([live.deal]);
      expect(pending.has(revoked)).toBe(false);
      await q('INSERT INTO fare_deal_notices (deal_id, user_id) VALUES ($1, $2)', [live.deal, owner.userId]);
      pending = await pendingFareNotices();
      expect(pending.has(owner.userId)).toBe(false);
      expect(pending.get(peer.userId)).toEqual([live.deal]);
    } finally {
      await q('DELETE FROM users WHERE id = $1', [revoked]);
    }
  });
});

// ─── R14: two users as peers (FW1-I9) ──────────────────────────────────────────────────────────

describe('TV1c-R14 independence of the viewer', () => {
  it('the same item read as the owner and as the other user gives identical watch, checks, deals and summary', async () => {
    await putSettings(['ATL']);
    const w = await watchedWithDeal('ZQTV R14', 30);
    const asOwner = await getWatch(w.id, owner);
    const asPeer = await getWatch(w.id, peer);
    expect(asOwner.status).toBe(200);
    expect(asPeer.text).toBe(asOwner.text);
    expect(FareWatchDetailResponseSchema.parse(asPeer.body.data).deals.map((d) => d.id)).toEqual([w.deal]);
  });
  it('both users see and edit the one household watch and the settings; a revoked user is refused', async () => {
    const id = await dayItem('ZQTV R14 peers', 30);
    expect((await putSettings(['SEA'], peer)).status).toBe(200);
    expect(((await getSettings(owner)).body.data as { homeAirports: string[] }).homeAirports).toEqual(['SEA']);
    expect((await putWatch(id, { destinations: ['NRT'] }, owner)).status).toBe(200);
    expect(((await getWatch(id, peer)).body.data as { watch: { destinations: string[] } }).watch.destinations).toEqual(['NRT']);
    expect((await putWatch(id, { destinations: ['HND'] }, peer)).status).toBe(200);
    expect(((await getWatch(id, owner)).body.data as { watch: { destinations: string[] } }).watch.destinations).toEqual(['HND']);
    await q('UPDATE users SET revoked_at = NOW() WHERE id = $1', [peer.userId]);
    try {
      const before = await snapshot();
      for (const r of [await getWatch(id, peer), await putWatch(id, { destinations: ['NRT'] }, peer), await delWatch(id, peer), await putSettings(['ATL'], peer)]) {
        expect(r.status).toBe(401);
      }
      expect(await snapshot()).toEqual(before);
    } finally {
      await q('UPDATE users SET revoked_at = NULL WHERE id = $1', [peer.userId]);
    }
  });
});

describe('the registry rows (FW1-I10)', () => {
  it('the trip fare-watch route and the settings route are no-transaction-data, and the plan route is gone', () => {
    for (const file of ['app/api/v1/fares/settings/route.ts', 'app/api/v1/trips/[id]/fare-watch/route.ts']) {
      expect(ROUTES.filter((r) => r.file === file)).toEqual([{ file, classes: ['no-transaction-data'] }]);
    }
    expect(ROUTES.filter((r) => r.file.includes('places/plans/[id]/fare-watch'))).toEqual([]);
  });
});
