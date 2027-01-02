// TR1ay — the same city held more than once on one travel item, through the real handlers, the trips store and Postgres
// (plan/tasks/TR1ay-repeat-city-visits/SPEC.md R1 to R6, acceptance #10 and #11, negative controls 1 to 13, 18, 21, 23, 24,
// TR1AY-I1 to TR1AY-I18): what is accepted and refused, how a whole-list write finds the visit each entry continues, the
// city's one list flag, the period edit's merge, every reply shape and what must not move.
//
// TIER 2, collected by `vitest.integration.config.mts`, on the scratch database `b8_tr1ay_throwaway`. The harness is
// `cityList.test.ts`'s: handlers called directly with a `NextRequest`, credentials from `./travelTestKit.ts`.
//
// THE NETWORK IS A TRAP, as in `travelCities.test.ts`: `fetch` is replaced before any case runs, every call is counted and
// answered from here (a fabricated point inside Illinois for the one town I18 geocodes, "nothing found" otherwise). The
// towns the other cases send are cached as `no_match` up front, so they need no call.
//
// EVERYTHING IS FABRICATED: items and members `ZQTR1AY …`, towns `Zqparis`, `Zqlyon`, `Zqtown`, `Zqgeo`, one bundled-list
// city picked by position, days in 2001 (Past, far from any clock; the periods are literals), one planned line with a small
// estimate. No wall clock and no JavaScript date object: every day is text. CLEANUP IS OF THIS SUITE'S OWN ROWS.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { TripDetailSchema, TripListResponseSchema, type TripDetail } from '@b8/contracts/trips';
import { TripCityOnListResponseSchema, type TripCity } from '@b8/contracts/travelCities';
import { TravelMapResponseSchema, type TravelMapResponse } from '@b8/contracts/travel';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import { CITY_LIST } from '@/lib/places/cityList';
import { loadTripRoutePoints } from '@/lib/travel/routePoints';
import { routeShown, routeStops } from '@/lib/travel/routeStops';
import { placeLineNumber, repeatedCityLineKeys, routePlaceNumbers } from '@/lib/travel/routeNumbers';
import { itemPlaceLines } from '@/lib/travel/travelPage';
import { bearer, ORIGIN } from '../auth/secondUserTestKit';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from './travelTestKit';
import * as cityListRoute from './[id]/city-list/route';
import * as tripsRoute from './route';
import * as tripRoute from './[id]/route';
import * as mapRoute from '../travel/map/route';

const WEB = fileURLToPath(new URL('../../../../', import.meta.url));
const UNDATED = 'cities: A repeated city needs a separate date for every visit.';
const OVERLAP = "cities: Visits to the same city can't overlap.";

// ─── The fetch trap ────────────────────────────────────────────────────────────────────────────

let calls = 0;
beforeAll(() => {
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    calls += 1;
    const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
    const town = url.searchParams.get('city') ?? '';
    const body = town.toLowerCase() === 'zqgeo'
      ? [{ lat: '40.5', lon: '-88.5', category: 'place', type: 'town', name: town, address: { town, state: 'Illinois', 'ISO3166-2-lvl4': 'US-IL', country: 'United States', country_code: 'us' } }]
      : [];
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  });
});

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

let auth: ConversionAuth;
type Who = { bearer: string } | null;
type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
interface Answer { status: number; text: string; body: { success?: boolean; data?: unknown; error?: { code: string; message: string } } }

async function call(handler: unknown, method: string, path: string, who: Who, params: Record<string, string>, body?: string): Promise<Answer> {
  const headers: Record<string, string> = { host: 'localhost:3000', 'content-type': 'application/json', ...(who === null ? {} : bearer(who.bearer)) };
  const req = new NextRequest(`${ORIGIN}${path}`, { method, headers, body } as ConstructorParameters<typeof NextRequest>[1]);
  const r = await (handler as Handler)(req, { params: Promise.resolve(params) });
  const text = await r.text();
  let parsed = {};
  try { parsed = JSON.parse(text); } catch { /* no body */ }
  return { status: r.status, text, body: parsed };
}
const full = (): Who => auth.full;
const api = {
  toggle: (id: number, body: unknown) => call(cityListRoute.PATCH, 'PATCH', `/api/v1/trips/${id}/city-list`, full(), { id: String(id) }, JSON.stringify(body)),
  create: (body: unknown) => call(tripsRoute.POST, 'POST', '/api/v1/trips', full(), {}, JSON.stringify(body)),
  detail: (id: number) => call(tripRoute.GET, 'GET', `/api/v1/trips/${id}`, full(), { id: String(id) }),
  patch: (id: number, body: unknown) => call(tripRoute.PATCH, 'PATCH', `/api/v1/trips/${id}`, full(), { id: String(id) }, JSON.stringify(body)),
  list: (tab: string) => call(tripsRoute.GET, 'GET', `/api/v1/trips?tab=${tab}`, full(), {}),
  map: () => call(mapRoute.GET, 'GET', '/api/v1/travel/map', auth.read, {}),
};
const detailOf = (a: Answer, status = 200): TripDetail => {
  expect(a.status, a.text).toBe(status);
  return apiSuccessResponseSchema(TripDetailSchema).parse(a.body).data;
};
const cityOf = (a: Answer): TripCity => {
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TripCityOnListResponseSchema).parse(a.body).data.city;
};
const mapOf = async (): Promise<TravelMapResponse> => {
  const r = await api.map();
  expect(r.status, r.text).toBe(200);
  return apiSuccessResponseSchema(TravelMapResponseSchema).parse(r.body).data;
};
const refusedWith = (a: Answer, message: string) => {
  expect(a.status, a.text).toBe(400);
  expect(a.body.error).toEqual({ code: 'INVALID_INPUT', message });
};

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
let ann: number;
const BUNDLED = CITY_LIST.find((c) => c.parentKind === 'country' && c.code === 'FR' && c.name.length <= 40);
if (BUNDLED === undefined) throw new Error('the bundled list has no city under FR');

const CACHED: [string, string, string][] = [
  ['country', 'FR', 'zqparis'], ['country', 'FR', 'zqlyon'], ['country', 'FR', 'zqtown'], ['state', 'IL', 'zqparis'],
  ['country', 'IL', 'zqparis'], ['country', 'BE', 'zqparis'],
];

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trips WHERE name LIKE 'ZQTR1AY%'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQTR1AY %'`);
  await q(`DELETE FROM geocode_cache WHERE name_key LIKE 'zq%'`);
}

beforeAll(async () => {
  auth = await conversionAuth('zqtr1ay repeats');
  await clearWorld();
  ann = (await one(`INSERT INTO household_members (display_name, pin_color) VALUES ('ZQTR1AY Ann', 'teal') RETURNING id`)).id;
  for (const [kind, code, name] of CACHED) {
    await q(`INSERT INTO geocode_cache (parent_kind, parent_code, name_key, outcome) VALUES ($1, $2, $3, 'no_match')`, [kind, code, name]);
  }
}, 60_000);
afterAll(async () => {
  await clearWorld();
  await releaseConversionAuth(auth);
  vi.unstubAllGlobals();
});

interface SeedCity { name: string; code?: string; parentKind?: string; on?: string | null; until?: string | null; onList?: boolean; lat?: number; lon?: number }
interface SeedTrip { precision?: 'day' | 'month'; start?: string; end?: string; cities: SeedCity[]; places?: { kind: string; code: string }[] }
/**
 * An item straight in the tables (no geocoder): a day period in May 2001 unless told otherwise, went, with Ann, the given
 * places and city copies. A city with coordinates is `geocoded`, otherwise `unresolved`.
 */
async function seed(name: string, t: SeedTrip): Promise<number> {
  const id = (await one(
    `INSERT INTO trips (name, precision, start_text, end_text, went) VALUES ($1, $2, $3, $4, TRUE) RETURNING id`,
    [`ZQTR1AY ${name}`, t.precision ?? 'day', t.start ?? '2001-05-01', t.end ?? '2001-05-31'])).id as number;
  await q('INSERT INTO trip_members (trip_id, member_id) VALUES ($1, $2)', [id, ann]);
  for (const p of t.places ?? []) await q('INSERT INTO trip_places (trip_id, place_kind, place_code) VALUES ($1, $2, $3)', [id, p.kind, p.code]);
  for (const c of t.cities) {
    const resolved = c.lat !== undefined && c.lon !== undefined;
    await q(`INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, parent_kind, lat, lon, geo_source, visited_on, visited_until, on_list)
             VALUES ($1, 'city', $2, $3, $4, $5, $6, $7, $8::date, $9::date, $10)`,
      [id, c.code ?? 'FR', c.name, c.parentKind ?? 'country', c.lat ?? null, c.lon ?? null, resolved ? 'geocoded' : 'unresolved', c.on ?? null, c.until ?? null, c.onList ?? true]);
  }
  return id;
}
/** The stored city copies of an item as `name on..until flag`, ascending. */
const rows = async (id: number): Promise<string[]> => (await q(
  `SELECT place_name || ' ' || COALESCE(visited_on::text, '-') || '..' || COALESCE(visited_until::text, '-') || ' ' || on_list::text AS r
     FROM trip_places WHERE trip_id = $1 AND place_kind = 'city' ORDER BY place_name, visited_on NULLS FIRST`, [id])).rows.map((r) => r.r as string);
/** Every trip_places row of an item as JSON, in a fixed order. */
const dump = async (id: number) => (await q(
  `SELECT row_to_json(p)::text AS r FROM trip_places p WHERE trip_id = $1
    ORDER BY place_kind, place_code, COALESCE(parent_kind, ''), COALESCE(place_name, ''), visited_on NULLS FIRST`, [id])).rows.map((r) => JSON.parse(r.r as string));
const paris = (visitedOn?: string | null, visitedUntil?: string | null, extra: Record<string, unknown> = {}) => ({
  parentKind: 'country', code: 'FR', name: 'Zqparis',
  ...(visitedOn === undefined ? {} : { visitedOn }), ...(visitedUntil === undefined ? {} : { visitedUntil }), ...extra,
});
const lyon = (visitedOn?: string | null) => ({ parentKind: 'country', code: 'FR', name: 'Zqlyon', ...(visitedOn === undefined ? {} : { visitedOn }) });
const MAY = { name: 'ZQTR1AY new', precision: 'day', start: '2001-05-01', end: '2001-05-31', went: true, memberIds: [] as number[] };
const created = async (cities: unknown[]): Promise<TripDetail> => detailOf(await api.create({ ...MAY, memberIds: [ann], cities }), 201);

// ─── I1 ────────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-I1: a city held once behaves as before', () => {
  let id: number;
  beforeAll(async () => { id = await seed('I1', { cities: [{ name: 'Zqtown', on: '2001-05-03', until: '2001-05-06', onList: false, lat: 48.1, lon: 2.1 }] }); });
  it('the detail answers it once with its range and flag', async () => {
    expect(detailOf(await api.detail(id)).cities).toEqual([{ name: 'Zqtown', parentKind: 'country', code: 'FR', source: 'geocoded', visitedOn: '2001-05-03', visitedUntil: '2001-05-06', onList: false }]);
  });
  it('resent without visitedOn it keeps start, end and flag', async () => {
    detailOf(await api.patch(id, { cities: [{ parentKind: 'country', code: 'FR', name: 'Zqtown' }] }));
    expect(await rows(id)).toEqual(['Zqtown 2001-05-03..2001-05-06 false']);
  });
  it('moved with a new start and no end it drops the end (TR1av unchanged)', async () => {
    detailOf(await api.patch(id, { cities: [{ parentKind: 'country', code: 'FR', name: 'Zqtown', visitedOn: '2001-05-10' }] }));
    expect(await rows(id)).toEqual(['Zqtown 2001-05-10..- false']);
  });
  it('its coordinates are kept across every save', async () => {
    expect(await one(`SELECT lat, lon, geo_source FROM trip_places WHERE trip_id = $1 AND place_kind = 'city'`, [id])).toEqual({ lat: 48.1, lon: 2.1, geo_source: 'geocoded' });
  });
});

// ─── I2, I3 ────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-I2: overlapping copies are refused on create and patch', () => {
  let id: number;
  beforeAll(async () => { id = await seed('I2', { cities: [{ name: 'Zqparis', on: '2001-05-03' }] }); });
  it('a shared last day is refused on create', async () => refusedWith(await api.create({ ...MAY, cities: [paris('2001-05-03', '2001-05-08'), paris('2001-05-08')] }), OVERLAP));
  it('a shared first day is refused on create', async () => refusedWith(await api.create({ ...MAY, cities: [paris('2001-05-03', '2001-05-08'), paris('2001-04-30', '2001-05-03')] }), OVERLAP));
  it('a shared last day is refused on patch', async () => refusedWith(await api.patch(id, { cities: [paris('2001-05-03', '2001-05-08'), paris('2001-05-08', null)] }), OVERLAP));
  it('a single day inside a range is refused on patch', async () => refusedWith(await api.patch(id, { cities: [paris('2001-05-03', '2001-05-08'), paris('2001-05-05', null)] }), OVERLAP));
  it('the adjacent next day is accepted on patch', async () => {
    detailOf(await api.patch(id, { cities: [paris('2001-05-03', '2001-05-08'), paris('2001-05-09', null)] }));
    expect(await rows(id)).toEqual(['Zqparis 2001-05-03..2001-05-08 true', 'Zqparis 2001-05-09..- true']);
  });
  it('a kept end that would reach the next copy is refused (judged on what would be written)', async () => {
    // The 3rd keeps its stored end (the 8th) because its end is absent; a new copy on the 7th then shares a day with it.
    refusedWith(await api.patch(id, { cities: [paris('2001-05-03'), paris('2001-05-07')] }), OVERLAP);
    expect(await rows(id)).toEqual(['Zqparis 2001-05-03..2001-05-08 true', 'Zqparis 2001-05-09..- true']);
  });
});

describe('TR1AY-I3: undated repeats are refused, in all four shapes', () => {
  let id: number;
  beforeAll(async () => { id = await seed('I3', { cities: [{ name: 'Zqparis', on: '2001-05-03' }] }); });
  const shapes: [string, unknown[]][] = [
    ['two absent', [paris(), paris()]],
    ['two null', [paris(null), paris(null)]],
    ['absent beside dated', [paris('2001-05-03'), paris()]],
    ['null beside dated', [paris(null), paris('2001-05-10')]],
  ];
  for (const [why, cities] of shapes) {
    it(`patch, ${why}`, async () => refusedWith(await api.patch(id, { cities }), UNDATED));
    it(`create, ${why}`, async () => refusedWith(await api.create({ ...MAY, cities }), UNDATED));
  }
  it('the stored copy never moved', async () => expect(await rows(id)).toEqual(['Zqparis 2001-05-03..- true']));
});

// ─── I4, I5 ────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-I4: non-city duplicates are still refused', () => {
  it('a second country with another date is refused on create', async () => {
    const a = await api.create({ ...MAY, places: [{ kind: 'country', code: 'FR', visitedOn: '2001-05-02' }, { kind: 'country', code: 'FR', visitedOn: '2001-05-20' }] });
    expect(a.status, a.text).toBe(400);
  });
  it('a second park is refused on patch', async () => {
    const id = await seed('I4 park', { cities: [], places: [{ kind: 'park', code: 'yose' }] });
    const a = await api.patch(id, { places: [{ kind: 'park', code: 'yose', visitedOn: '2001-05-02' }, { kind: 'park', code: 'yose', visitedOn: '2001-05-20' }] });
    expect(a.status, a.text).toBe(400);
  });
  it('the database refuses a second country row with SQLSTATE 23505', async () => {
    const id = await seed('I4 db', { cities: [], places: [{ kind: 'country', code: 'DE' }] });
    await expect(q(`INSERT INTO trip_places (trip_id, place_kind, place_code, visited_on) VALUES ($1, 'country', 'DE', '2001-05-09')`, [id])).rejects.toMatchObject({ code: '23505' });
  });
  it('the database refuses an overlapping city copy with SQLSTATE 23P01', async () => {
    const id = await seed('I4 city', { cities: [{ name: 'Zqparis', on: '2001-05-03', until: '2001-05-06' }] });
    await expect(q(`INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, parent_kind, geo_source, visited_on)
                    VALUES ($1, 'city', 'FR', 'Zqparis', 'country', 'unresolved', '2001-05-06')`, [id])).rejects.toMatchObject({ code: '23P01' });
  });
});

describe('TR1AY-I5: identity collisions', () => {
  it('Zqparis and ZQPARIS overlapping are one city: refused', async () => {
    refusedWith(await api.create({ ...MAY, cities: [paris('2001-05-03', '2001-05-05'), { ...paris('2001-05-04'), name: 'ZQPARIS' }] }), OVERLAP);
  });
  it('Zqparis and ZQPARIS disjoint are one city held twice, under one spelling', async () => {
    const d = await created([{ ...paris('2001-05-10'), name: 'ZQPARIS' }, paris('2001-05-03')]);
    expect(d.cities.map((c) => `${c.name} ${c.visitedOn}`)).toEqual(['Zqparis 2001-05-03', 'Zqparis 2001-05-10']);
  });
  it('the same name under the state IL and the country IL are two cities, accepted on the same dates', async () => {
    const d = await created([{ parentKind: 'state', code: 'IL', name: 'Zqparis', visitedOn: '2001-05-03' }, { parentKind: 'country', code: 'IL', name: 'Zqparis', visitedOn: '2001-05-03' }]);
    expect(d.cities).toHaveLength(2);
  });
  it('a list key and the typed name of the same bundled city on one day are refused after resolution', async () => {
    refusedWith(await api.create({ ...MAY, cities: [{ listKey: BUNDLED!.key, visitedOn: '2001-05-03' }, { parentKind: 'country', code: 'FR', name: BUNDLED!.name, visitedOn: '2001-05-03' }] }), OVERLAP);
  });
  it('a list key and the typed name on disjoint days are two visits of one listed city', async () => {
    const d = await created([{ listKey: BUNDLED!.key, visitedOn: '2001-05-03' }, { parentKind: 'country', code: 'FR', name: BUNDLED!.name.toUpperCase(), visitedOn: '2001-05-09' }]);
    expect(d.cities.map((c) => `${c.name} ${c.source} ${c.visitedOn}`)).toEqual([`${BUNDLED!.name} list 2001-05-03`, `${BUNDLED!.name} list 2001-05-09`]);
  });
});

// ─── I6 ────────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-I6: a refused request writes nothing', () => {
  it('a patch with one valid repeat and one overlapping repeat leaves every row as it was', async () => {
    const id = await seed('I6', { cities: [{ name: 'Zqparis', on: '2001-05-03', until: '2001-05-05', onList: false }, { name: 'Zqlyon', on: '2001-05-10' }] });
    const before = await dump(id);
    refusedWith(await api.patch(id, { name: 'ZQTR1AY I6 renamed', cities: [paris('2001-05-03'), paris('2001-05-20'), lyon('2001-05-10'), lyon('2001-05-10')] }), OVERLAP);
    expect(await dump(id)).toEqual(before);
    expect((await one('SELECT name FROM trips WHERE id = $1', [id])).name).toBe('ZQTR1AY I6');
  });
  it('a refused create leaves no trip', async () => {
    refusedWith(await api.create({ ...MAY, name: 'ZQTR1AY I6 never', cities: [paris('2001-05-03'), paris('2001-05-03')] }), OVERLAP);
    expect((await one(`SELECT COUNT(*)::int AS n FROM trips WHERE name = 'ZQTR1AY I6 never'`)).n).toBe(0);
  });
  it('a date outside the period on one copy refuses the whole patch', async () => {
    const id = await seed('I6 outside', { cities: [{ name: 'Zqparis', on: '2001-05-03' }] });
    const a = await api.patch(id, { cities: [paris('2001-05-03'), paris('2001-06-20')] });
    expect(a.status, a.text).toBe(400);
    expect(await rows(id)).toEqual(['Zqparis 2001-05-03..- true']);
  });
});

// ─── I7 to I9 ──────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-I7: an entry with no start continues the EARLIEST copy; an old-shape body is safe', () => {
  let id: number;
  beforeAll(async () => {
    id = await seed('I7', { cities: [{ name: 'Zqparis', on: '2001-05-20' }, { name: 'Zqparis', on: '2001-05-03', until: '2001-05-05', onList: false }, { name: 'Zqlyon', on: '2001-05-12' }] });
    // The copies of one city agree on the flag; make the later one agree too.
    await q(`UPDATE trip_places SET on_list = FALSE WHERE trip_id = $1 AND place_name = 'Zqparis'`, [id]);
  });
  it('an old client resending each city once, without dates, answers 200', async () => {
    detailOf(await api.patch(id, { cities: [paris(), lyon()] }));
  });
  it('Zqparis keeps the earliest copy with its range and flag; the later copy went only because it was not named', async () => {
    expect(await rows(id)).toEqual(['Zqlyon 2001-05-12..- true', 'Zqparis 2001-05-03..2001-05-05 false']);
  });
  it('nothing was merged or wiped: Zqlyon kept its day', async () => {
    expect((await one(`SELECT visited_on::text AS d FROM trip_places WHERE trip_id = $1 AND place_name = 'Zqlyon'`, [id])).d).toBe('2001-05-12');
  });
});

describe('TR1AY-I8: a body naming both copies by start keeps both ends and flags', () => {
  let id: number;
  beforeAll(async () => { id = await seed('I8', { cities: [{ name: 'Zqparis', on: '2001-05-03', until: '2001-05-05', onList: false }, { name: 'Zqparis', on: '2001-05-20', until: '2001-05-22', onList: false }] }); });
  it('both entries without an end keep their stored ends', async () => {
    detailOf(await api.patch(id, { cities: [paris('2001-05-20'), paris('2001-05-03')] }));
    expect(await rows(id)).toEqual(['Zqparis 2001-05-03..2001-05-05 false', 'Zqparis 2001-05-20..2001-05-22 false']);
  });
  it('an explicit end on one changes only that one', async () => {
    detailOf(await api.patch(id, { cities: [paris('2001-05-03', null), paris('2001-05-20')] }));
    expect(await rows(id)).toEqual(['Zqparis 2001-05-03..- false', 'Zqparis 2001-05-20..2001-05-22 false']);
  });
});

describe('TR1AY-I9: the sole copy moves and drops its end; a new visit keeps none', () => {
  it('a city stored once with a range, resent once with another start and no end: end NULL', async () => {
    const id = await seed('I9 move', { cities: [{ name: 'Zqparis', on: '2001-05-03', until: '2001-05-05' }] });
    detailOf(await api.patch(id, { cities: [paris('2001-05-10')] }));
    expect(await rows(id)).toEqual(['Zqparis 2001-05-10..- true']);
  });
  it('a new copy whose start matches no stored copy is a single day, never the sibling\'s end', async () => {
    const id = await seed('I9 new', { cities: [{ name: 'Zqparis', on: '2001-05-03', until: '2001-05-05' }] });
    detailOf(await api.patch(id, { cities: [paris('2001-05-03'), paris('2001-05-10')] }));
    expect(await rows(id)).toEqual(['Zqparis 2001-05-03..2001-05-05 true', 'Zqparis 2001-05-10..- true']);
  });
  it('a new copy takes the city\'s current flag', async () => {
    const id = await seed('I9 flag', { cities: [{ name: 'Zqparis', on: '2001-05-03', onList: false }] });
    detailOf(await api.patch(id, { cities: [paris('2001-05-03'), paris('2001-05-10')] }));
    expect(await rows(id)).toEqual(['Zqparis 2001-05-03..- false', 'Zqparis 2001-05-10..- false']);
  });
});

// ─── I10, I11 ──────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-I10: the toggle writes every copy and answers the earliest', () => {
  let id: number;
  let other: number;
  beforeAll(async () => {
    id = await seed('I10', { cities: [{ name: 'Zqparis', on: '2001-05-20', lat: 48.8, lon: 2.3 }, { name: 'Zqparis', on: '2001-05-03', until: '2001-05-05', lat: 48.8, lon: 2.3 }, { name: 'Zqlyon', on: '2001-05-10' }] });
    other = await seed('I10 other', { cities: [{ name: 'Zqparis', on: '2001-05-03' }] });
  });
  it('hiding answers the earliest copy with onList false', async () => {
    const before = (await dump(id)).map((r) => ({ ...r, on_list: null }));
    const city = cityOf(await api.toggle(id, { parentKind: 'country', code: 'FR', name: 'zqparis', onList: false }));
    expect(city).toEqual({ name: 'Zqparis', parentKind: 'country', code: 'FR', source: 'geocoded', visitedOn: '2001-05-03', visitedUntil: '2001-05-05', onList: false });
    // Every other column of every row is as it was; only the flag moved.
    expect((await dump(id)).map((r) => ({ ...r, on_list: null }))).toEqual(before);
  });
  it('both copies are hidden, Zqlyon and the other item untouched', async () => {
    expect(await rows(id)).toEqual(['Zqlyon 2001-05-10..- true', 'Zqparis 2001-05-03..2001-05-05 false', 'Zqparis 2001-05-20..- false']);
    expect(await rows(other)).toEqual(['Zqparis 2001-05-03..- true']);
  });
  it('showing flips both back', async () => {
    expect(cityOf(await api.toggle(id, { parentKind: 'country', code: 'FR', name: 'Zqparis', onList: true })).onList).toBe(true);
    expect(await rows(id)).toEqual(['Zqlyon 2001-05-10..- true', 'Zqparis 2001-05-03..2001-05-05 true', 'Zqparis 2001-05-20..- true']);
  });
});

describe('TR1AY-I11: conflicting onList in one body stores true on every copy', () => {
  let id: number;
  beforeAll(async () => { id = await seed('I11', { cities: [{ name: 'Zqparis', on: '2001-05-03' }, { name: 'Zqparis', on: '2001-05-20' }] }); });
  it('false on one entry and true on the other: both true', async () => {
    detailOf(await api.patch(id, { cities: [paris('2001-05-03', null, { onList: false }), paris('2001-05-20', null, { onList: true })] }));
    expect(await rows(id)).toEqual(['Zqparis 2001-05-03..- true', 'Zqparis 2001-05-20..- true']);
  });
  it('false on one entry and absent on the other: both false', async () => {
    detailOf(await api.patch(id, { cities: [paris('2001-05-03', null, { onList: false }), paris('2001-05-20', null)] }));
    expect(await rows(id)).toEqual(['Zqparis 2001-05-03..- false', 'Zqparis 2001-05-20..- false']);
  });
  it('none stated keeps the city\'s flag', async () => {
    detailOf(await api.patch(id, { cities: [paris('2001-05-03'), paris('2001-05-20')] }));
    expect(await rows(id)).toEqual(['Zqparis 2001-05-03..- false', 'Zqparis 2001-05-20..- false']);
  });
});

// ─── I12 to I14 ────────────────────────────────────────────────────────────────────────────────

/** A month item May to June 2001 with Zqparis twice (flags as given) and Zqlyon once. */
const mayJune = (name: string, a: boolean, b: boolean) => seed(name, {
  precision: 'month', start: '2001-05', end: '2001-06',
  cities: [
    { name: 'Zqparis', on: '2001-05-10', until: '2001-05-12', onList: a, lat: 48.8, lon: 2.3 },
    { name: 'Zqparis', on: '2001-06-10', onList: b, lat: 48.8, lon: 2.3 },
    { name: 'Zqlyon', on: '2001-06-20' },
    { name: 'Zqtown' },
  ],
});

describe('TR1AY-I12: a period edit that clears both copies merges them into one undated city', () => {
  it('(a) both cleared, one shown: one undated Zqparis, shown, coordinates and source kept; Zqlyon cleared; Zqtown kept', async () => {
    const id = await mayJune('I12 a', true, false);
    const other = await mayJune('I12 other', true, false);
    const otherBefore = await dump(other);
    const before = await rows(id);
    const reply = detailOf(await api.patch(id, { precision: 'month', start: '2001-07', end: '2001-07' }));
    console.log(`EVIDENCE R4(a) before ${JSON.stringify(before)} reply.cities ${JSON.stringify(reply.cities)} after ${JSON.stringify(await rows(id))}`);
    expect(await rows(id)).toEqual(['Zqlyon -..- true', 'Zqparis -..- true', 'Zqtown -..- true']);
    expect(await one(`SELECT lat, lon, geo_source FROM trip_places WHERE trip_id = $1 AND place_name = 'Zqparis'`, [id])).toEqual({ lat: 48.8, lon: 2.3, geo_source: 'geocoded' });
    expect(await dump(other)).toEqual(otherBefore);
    // The other item's copies were seeded disagreeing on the flag to prove it untouched; align them for later list reads.
    await q(`UPDATE trip_places SET on_list = TRUE WHERE trip_id = $1`, [other]);
  });
  it('both copies hidden: the survivor is hidden', async () => {
    const id = await mayJune('I12 hidden', false, false);
    detailOf(await api.patch(id, { precision: 'month', start: '2001-07', end: '2001-07' }));
    expect(await rows(id)).toEqual(['Zqlyon -..- true', 'Zqparis -..- false', 'Zqtown -..- true']);
  });
  it('making the item undated clears and merges too', async () => {
    const id = await mayJune('I12 undated', false, false);
    detailOf(await api.patch(id, { precision: null, start: null, end: null }));
    // Undated: every day is judged against today only, so these 2001 days stay; nothing needs merging.
    expect(await rows(id)).toEqual(['Zqlyon 2001-06-20..- true', 'Zqparis 2001-05-10..2001-05-12 false', 'Zqparis 2001-06-10..- false', 'Zqtown -..- true']);
  });
  it('the reply parses and names the one city once', async () => {
    const id = await mayJune('I12 reply', true, true);
    const d = detailOf(await api.patch(id, { precision: 'year', start: '2002', end: '2002' }));
    expect(d.cities.map((c) => `${c.name} ${c.visitedOn}`)).toEqual(['Zqlyon null', 'Zqparis null', 'Zqtown null']);
  });
});

describe('TR1AY-I13: a partial clear removes the cleared copy beside a dated one (A0-1)', () => {
  it('(b) June copy cleared and removed; the May copy keeps its range; the flag becomes shown when either was', async () => {
    const id = await mayJune('I13', false, true);
    const before = await rows(id);
    const reply = detailOf(await api.patch(id, { precision: 'month', start: '2001-05', end: '2001-05' }));
    console.log(`EVIDENCE R4(b) before ${JSON.stringify(before)} reply.cities ${JSON.stringify(reply.cities)} after ${JSON.stringify(await rows(id))}`);
    expect(await rows(id)).toEqual(['Zqlyon -..- true', 'Zqparis 2001-05-10..2001-05-12 true', 'Zqtown -..- true']);
  });
  it('(c) none cleared: nothing merges', async () => {
    const id = await mayJune('I13 c', true, true);
    const before = await rows(id);
    const reply = detailOf(await api.patch(id, { precision: 'month', start: '2001-04', end: '2001-06' }));
    console.log(`EVIDENCE R4(c) before ${JSON.stringify(before)} reply.cities ${JSON.stringify(reply.cities)} after ${JSON.stringify(await rows(id))}`);
    expect(await rows(id)).toEqual(before);
  });
  it('(d) a city held once and cleared stays, undated', async () => {
    const id = await seed('I13 d', { precision: 'month', start: '2001-05', end: '2001-05', cities: [{ name: 'Zqlyon', on: '2001-05-20', onList: false }] });
    const before = await rows(id);
    const reply = detailOf(await api.patch(id, { precision: 'month', start: '2001-07', end: '2001-07' }));
    console.log(`EVIDENCE R4(d) before ${JSON.stringify(before)} reply.cities ${JSON.stringify(reply.cities)} after ${JSON.stringify(await rows(id))}`);
    expect(await rows(id)).toEqual(['Zqlyon -..- false']);
  });
  it('a period edit together with a city list merges after the list is written', async () => {
    const id = await mayJune('I13 list', true, true);
    detailOf(await api.patch(id, { precision: 'month', start: '2001-06', end: '2001-06', cities: [paris('2001-06-10'), paris('2001-06-15')] }));
    expect(await rows(id)).toEqual(['Zqparis 2001-06-10..- true', 'Zqparis 2001-06-15..- true']);
  });
});

describe('TR1AY-I14: a patch with no period change never clears or merges', () => {
  const bodies: [string, Record<string, unknown>][] = [
    ['a rename', { name: 'ZQTR1AY I14 renamed' }],
    ['a note', { note: 'zq note' }],
    ['a budget', { budget: '1.00' }],
    ['members', { memberIds: [] }],
    ['went', { went: false }],
    ['a places-only list', { places: [{ kind: 'country', code: 'DE' }] }],
    ['the identical period restated', { precision: 'month', start: '2001-05', end: '2001-06' }],
  ];
  for (const [why, body] of bodies) {
    it(why, async () => {
      const id = await mayJune(`I14 ${why}`, true, true);
      const before = await rows(id);
      detailOf(await api.patch(id, body));
      expect(await rows(id)).toEqual(before);
    });
  }
});

// ─── I15 ───────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-I15: every reply carries every visit as text days, whatever the time zone', () => {
  // Zqparis in BE here, a city no other case of this file holds, so the map's one fact for it is this item's.
  const WANT = [
    'Zqparis 2001-05-01 2001-05-03 true',
    'Zqparis 2001-05-31 null true',
    'Zqlyon 2001-05-15 null true',
  ];
  const be = (visitedOn: string, visitedUntil?: string) => paris(visitedOn, visitedUntil, { code: 'BE' });
  const shape = (cities: readonly TripCity[]) => cities.map((c) => `${c.name} ${c.visitedOn} ${c.visitedUntil} ${c.onList}`);
  let id: number;
  it('create', async () => {
    const d = await created([be('2001-05-31'), lyon('2001-05-15'), be('2001-05-01', '2001-05-03')]);
    id = d.id;
    expect(shape(d.cities)).toEqual(WANT);
  });
  it('patch', async () => {
    expect(shape(detailOf(await api.patch(id, { note: 'zq' })).cities)).toEqual(WANT);
  });
  it('GET detail, and its body is logged for the evidence', async () => {
    const a = await api.detail(id);
    expect(shape(detailOf(a).cities)).toEqual(WANT);
    console.log(`EVIDENCE detail ${JSON.stringify(detailOf(a).cities)}`);
  });
  it('GET list', async () => {
    const a = await api.list('past');
    expect(a.status, a.text).toBe(200);
    const row = apiSuccessResponseSchema(TripListResponseSchema).parse(a.body).data.trips.find((t) => t.id === id);
    expect(shape(row!.cities)).toEqual(WANT);
  });
  it('the city-list reply is the earliest copy', async () => {
    const c = cityOf(await api.toggle(id, { parentKind: 'country', code: 'BE', name: 'Zqparis', onList: true }));
    expect(`${c.visitedOn} ${c.visitedUntil}`).toBe('2001-05-01 2001-05-03');
  });
  it('the map answers one Zqparis fact labelled by the earliest visit', async () => {
    // Only a resolved city has a fact of its own; give both towns a point (every copy of one city shares it).
    await q(`UPDATE trip_places SET lat = 48.8, lon = 2.3, geo_source = 'geocoded' WHERE trip_id = $1 AND place_name = 'Zqparis'`, [id]);
    await q(`UPDATE trip_places SET lat = 45.7, lon = 4.8, geo_source = 'geocoded' WHERE trip_id = $1 AND place_name = 'Zqlyon'`, [id]);
    const m = await mapOf();
    const facts = m.cityFacts.filter((f) => f.code === 'BE' && f.name === 'Zqparis');
    expect(facts.map((f) => f.label)).toEqual(['1–3 May 2001']);
    console.log(`EVIDENCE map ${JSON.stringify(facts)}`);
  });
  it('the route points read one point per city and the Route draws a stop per visit', async () => {
    const d = detailOf(await api.detail(id));
    const stops = routeStops(d, await loadTripRoutePoints(id));
    const numbers = routePlaceNumbers(stops, routeShown(stops), false, repeatedCityLineKeys(d.cities));
    expect(stops.map((s) => `${s.n} ${s.short} ${s.visitedOn}`)).toEqual(['1 Zqparis 2001-05-01', '2 Zqlyon 2001-05-15', '3 Zqparis 2001-05-31']);
    expect(itemPlaceLines(d).map((l) => (l.type === 'city' ? placeLineNumber(numbers, l.city, repeatedCityLineKeys(d.cities)) : null))).toEqual([1, 2, 3]);
  });
});

// ─── I16 to I18 ────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-I16: remove one copy, then add it back', () => {
  let id: number;
  beforeAll(async () => { id = await seed('I16', { cities: [{ name: 'Zqparis', on: '2001-05-03', until: '2001-05-05' }, { name: 'Zqparis', on: '2001-05-20' }] }); });
  it('removing the later copy keeps the earlier with its range', async () => {
    detailOf(await api.patch(id, { cities: [paris('2001-05-03', '2001-05-05')] }));
    expect(await rows(id)).toEqual(['Zqparis 2001-05-03..2001-05-05 true']);
  });
  it('adding it back restores it beside the other', async () => {
    detailOf(await api.patch(id, { cities: [paris('2001-05-03', '2001-05-05'), paris('2001-05-20', null)] }));
    expect(await rows(id)).toEqual(['Zqparis 2001-05-03..2001-05-05 true', 'Zqparis 2001-05-20..- true']);
  });
  it('adding back a copy that now overlaps is refused, not swallowed', async () => {
    refusedWith(await api.patch(id, { cities: [paris('2001-05-03', '2001-05-05'), paris('2001-05-20', null), paris('2001-05-04', null)] }), OVERLAP);
    expect(await rows(id)).toEqual(['Zqparis 2001-05-03..2001-05-05 true', 'Zqparis 2001-05-20..- true']);
  });
});

describe('TR1AY-I17: money is byte-identical across a repeat save', () => {
  it('the trip row money columns and its planned line do not move', async () => {
    const id = await seed('I17', { cities: [{ name: 'Zqparis', on: '2001-05-03' }] });
    await q(`UPDATE trips SET budget = 1.00 WHERE id = $1`, [id]);
    await q(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, 'hotel', 'Hotel', 1.00)`, [id]);
    const money = async () => ({
      trip: (await one('SELECT budget::text AS b FROM trips WHERE id = $1', [id])).b,
      lines: (await q('SELECT row_to_json(l)::text AS r FROM trip_lines l WHERE trip_id = $1 ORDER BY id', [id])).rows.map((r) => r.r),
      charges: (await q('SELECT row_to_json(c)::text AS r FROM trip_charges c WHERE trip_id = $1 ORDER BY transaction_id', [id])).rows.map((r) => r.r),
    });
    const before = await money();
    const d = detailOf(await api.patch(id, { cities: [paris('2001-05-03'), paris('2001-05-10'), paris('2001-05-20')] }));
    expect(d.cities).toHaveLength(3);
    expect(await money()).toEqual(before);
  });
});

describe('TR1AY-I18: one geocoder call per identity; the store\'s date paths use the shared predicates', () => {
  it('three copies of one unlisted town cost one call, and all three share its point', async () => {
    const start = calls;
    const d = await created([{ parentKind: 'state', code: 'IL', name: 'Zqgeo', visitedOn: '2001-05-03' }, { parentKind: 'state', code: 'IL', name: 'ZQGEO', visitedOn: '2001-05-10' }, { parentKind: 'state', code: 'IL', name: 'Zqgeo', visitedOn: '2001-05-20' }]);
    expect(calls - start).toBe(1);
    expect(d.cities.map((c) => `${c.name} ${c.source}`)).toEqual(['Zqgeo geocoded', 'Zqgeo geocoded', 'Zqgeo geocoded']);
    const pts = (await q(`SELECT DISTINCT lat, lon FROM trip_places WHERE trip_id = $1 AND place_kind = 'city'`, [d.id])).rows;
    expect(pts).toEqual([{ lat: 40.5, lon: -88.5 }]);
  });
  it('resending them costs no call', async () => {
    const id = (await one(`SELECT trip_id FROM trip_places WHERE place_name = 'Zqgeo' LIMIT 1`)).trip_id as number;
    const start = calls;
    detailOf(await api.patch(id, { cities: [{ parentKind: 'state', code: 'IL', name: 'Zqgeo', visitedOn: '2001-05-03' }, { parentKind: 'state', code: 'IL', name: 'Zqgeo', visitedOn: '2001-05-10' }] }));
    expect(calls - start).toBe(0);
  });
  it('source scan: the refusal and clearing paths call the shared predicates and read no clock', () => {
    const src = readFileSync(join(WEB, 'lib/tripsStore.ts'), 'utf8');
    const refusal = src.slice(src.indexOf('function statedDateRefusal'), src.indexOf('async function clearStaleDates'));
    const clear = src.slice(src.indexOf('async function clearStaleDates'), src.indexOf('async function replaceMembers'));
    expect(refusal).toContain('tripPlaceRangeProblem(');
    expect(refusal).toContain('tripPlaceDateProblem(');
    expect(clear).toContain('tripPlaceRangeProblem(');
    expect(clear).toContain('cityMergePlan(');
    for (const part of [refusal, clear, src]) {
      // Spelled in two halves, so this file itself carries neither token (acceptance #20 greps for them).
      expect(part).not.toContain(['new ', 'Date('].join(''));
      expect(part).not.toContain(['Date', 'now('].join('.'));
    }
  });
});
