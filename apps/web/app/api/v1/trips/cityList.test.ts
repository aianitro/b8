// TR1am — choosing which cities the /travel list names, through the real handlers, the trips store and Postgres
// (plan/tasks/TR1am-city-list-toggle/SPEC.md, acceptance #7 and #8, negative controls 20 to 38, TRAM-I1 to TRAM-I20): the
// one-city PATCH stores exactly one cell and answers what the row holds, refuses with the one 404 and 400 bodies, never
// inserts, deletes or calls out; the whole-list replace keeps a flag when the key is absent, takes an explicit value, and
// forgets it with the row; no other save touches it; the database refuses a hidden non-city; the map never moves.
//
// TIER 2, collected by `vitest.integration.config.mts`, on the scratch database `b8_tr1am_throwaway`. The harness is
// `tripCoverFocus.test.ts`'s: handlers called directly with a `NextRequest`, credentials from `./travelTestKit.ts`
// (`conversionAuth`, never `resetAuth`).
//
// THE NETWORK IS A TRAP, as in `travelCities.test.ts`: `fetch` is replaced before any case runs, every call is recorded
// and answered "nothing found", so a case can assert how many calls it caused (the toggle must cause none). The towns this
// suite resends are cached as `no_match` up front, so a whole-list save of a stored unresolved town reads the cache and
// needs no call either; only the toggle's zero is asserted.
//
// EVERYTHING IS FABRICATED: items and members `ZQ1AM …`, towns `Zqville`, `Zqburg`, `Zqtown` and other `Zq…` names plus the
// one bundled-list city picked by position, days in 2001 (Past, far from any clock), one planned line with a small estimate, no currency
// sign before a digit. CLEANUP IS OF THIS SUITE'S OWN ROWS; deleting its trips cascades to places, members, lines and fares.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import {
  TripDetailSchema, TripListResponseSchema, TripSummarySchema, type TripDetail, type TripSummary,
} from '@b8/contracts/trips';
import { TripCityOnListResponseSchema, type TripCity } from '@b8/contracts/travelCities';
import { TravelMapResponseSchema, type TravelMapResponse } from '@b8/contracts/travel';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import { CITY_LIST } from '@/lib/places/cityList';
import { bearer, ORIGIN } from '../auth/secondUserTestKit';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from './travelTestKit';
import * as cityListRoute from './[id]/city-list/route';
import * as tripsRoute from './route';
import * as tripRoute from './[id]/route';
import * as mapRoute from '../travel/map/route';

// ─── The fetch trap ────────────────────────────────────────────────────────────────────────────

let calls = 0;
beforeAll(() => {
  vi.stubGlobal('fetch', async () => {
    calls += 1;
    return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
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
  /** The toggle. `raw` sends the string as it is (invalid JSON, an empty body). */
  toggle: (id: number | string, body: unknown, who: Who = full(), raw = false) =>
    call(cityListRoute.PATCH, 'PATCH', `/api/v1/trips/${id}/city-list`, who, { id: String(id) }, raw ? (body as string) : JSON.stringify(body)),
  create: (body: unknown) => call(tripsRoute.POST, 'POST', '/api/v1/trips', full(), {}, JSON.stringify(body)),
  detail: (id: number) => call(tripRoute.GET, 'GET', `/api/v1/trips/${id}`, full(), { id: String(id) }),
  patch: (id: number, body: unknown) => call(tripRoute.PATCH, 'PATCH', `/api/v1/trips/${id}`, full(), { id: String(id) }, JSON.stringify(body)),
  list: (tab: string) => call(tripsRoute.GET, 'GET', `/api/v1/trips?tab=${tab}`, full(), {}),
  map: () => call(mapRoute.GET, 'GET', '/api/v1/travel/map', auth.read, {}),
};
const cityOf = (a: Answer): TripCity => {
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TripCityOnListResponseSchema).parse(a.body).data.city;
};
const detailOf = (a: Answer, status = 200): TripDetail => {
  expect(a.status, a.text).toBe(status);
  return apiSuccessResponseSchema(TripDetailSchema).parse(a.body).data;
};
const listed = async (id: number): Promise<TripSummary> => {
  const a = await api.list('past');
  expect(a.status, a.text).toBe(200);
  const row = apiSuccessResponseSchema(TripListResponseSchema).parse(a.body).data.trips.find((t) => t.id === id);
  expect(row, `trip ${id} in the past list`).toBeDefined();
  return row!;
};
const mapOf = async (): Promise<TravelMapResponse> => {
  const r = await api.map();
  expect(r.status, r.text).toBe(200);
  return apiSuccessResponseSchema(TravelMapResponseSchema).parse(r.body).data;
};
/** The detail's flags by city name. */
const flags = async (id: number): Promise<Record<string, boolean>> =>
  Object.fromEntries(detailOf(await api.detail(id)).cities.map((c) => [c.name, c.onList]));

const NOT_FOUND_TEXT = JSON.stringify({ success: false, error: { code: 'NOT_FOUND', message: 'No such record.' } });

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
const count = async (sql: string, values: unknown[] = []) => Number((await one(sql, values)).n);
let ann: number;
// One bundled-list city under a US state, picked by position rather than by name, so no real town is written here.
const BUNDLED = CITY_LIST.find((c) => c.parentKind === 'state' && c.name.length <= 40);
if (BUNDLED === undefined) throw new Error('the bundled list has no city under a state');
const LISTED = { name: BUNDLED.name, parentKind: 'state', code: BUNDLED.code } as const;

/** The towns this suite may resend in a whole list: cached as "nothing found", so no save needs the geocoder. */
const CACHED: [string, string, string][] = [
  ['country', 'FR', 'zqville'], ['state', 'CA', 'zqburg'], ['state', 'IL', 'zqtown'], ['country', 'IL', 'zqtown'],
  ['country', 'FR', 'zqaville'], ['country', 'FR', 'zqbville'], ['country', 'FR', 'zqnew'],
];

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trips WHERE name LIKE 'ZQ1AM%'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQ1AM %'`);
  await q(`DELETE FROM geocode_cache WHERE name_key LIKE 'zq%'`);
}

beforeAll(async () => {
  auth = await conversionAuth('zq1am city list');
  await clearWorld();
  ann = (await one(`INSERT INTO household_members (display_name, pin_color) VALUES ('ZQ1AM Ann', 'teal') RETURNING id`)).id;
  for (const [kind, code, name] of CACHED) {
    await q(`INSERT INTO geocode_cache (parent_kind, parent_code, name_key, outcome) VALUES ($1, $2, $3, 'no_match')`, [kind, code, name]);
  }
}, 60_000);
afterAll(async () => {
  await clearWorld();
  await releaseConversionAuth(auth);
  vi.unstubAllGlobals();
});

type SeedCity = { name: string; parentKind: 'country' | 'state' | 'territory'; code: string; visitedOn?: string; onList?: boolean } | 'listed';
/**
 * A Past item (1 to 10 April 2001, went, so the map draws it as visited) with Ann, the given catalog places and cities, inserted straight into the tables so no
 * seed needs the geocoder. An unresolved city has NULL coordinates; 'listed' is the bundled list's record. A city whose
 * `onList` is not given is inserted WITHOUT the column, so it reads the database default.
 */
async function seed(name: string, cities: SeedCity[], places: { kind: string; code: string; name?: string }[] = [{ kind: 'country', code: 'FR' }]): Promise<number> {
  const id = (await one(
    `INSERT INTO trips (name, precision, start_text, end_text, went) VALUES ($1, 'day', '2001-04-01', '2001-04-10', TRUE) RETURNING id`, [`ZQ1AM ${name}`])).id as number;
  await q('INSERT INTO trip_members (trip_id, member_id) VALUES ($1, $2)', [id, ann]);
  for (const p of places) await q('INSERT INTO trip_places (trip_id, place_kind, place_code, place_name) VALUES ($1, $2, $3, $4)', [id, p.kind, p.code, p.name ?? null]);
  for (const c of cities) {
    if (c === 'listed') {
      await q(`INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, parent_kind, lat, lon, geo_source, city_key)
               VALUES ($1, 'city', $6, $2, 'state', $3, $4, 'list', $5)`, [id, BUNDLED!.name, BUNDLED!.lat, BUNDLED!.lon, BUNDLED!.key, BUNDLED!.code]);
    } else if (c.onList === undefined) {
      await q(`INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, parent_kind, geo_source, visited_on)
               VALUES ($1, 'city', $2, $3, $4, 'unresolved', $5::date)`, [id, c.code, c.name, c.parentKind, c.visitedOn ?? null]);
    } else {
      await q(`INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, parent_kind, geo_source, visited_on, on_list)
               VALUES ($1, 'city', $2, $3, $4, 'unresolved', $5::date, $6)`, [id, c.code, c.name, c.parentKind, c.visitedOn ?? null, c.onList]);
    }
  }
  return id;
}
const ZQVILLE = { name: 'Zqville', parentKind: 'country', code: 'FR' } as const;
const ZQBURG = { name: 'Zqburg', parentKind: 'state', code: 'CA' } as const;
const hide = (c: { name: string; parentKind: string; code: string }) => ({ parentKind: c.parentKind, code: c.code, name: c.name, onList: false });
const show = (c: { name: string; parentKind: string; code: string }) => ({ parentKind: c.parentKind, code: c.code, name: c.name, onList: true });
/** Every trip_places column of an item, each row as JSON, in a fixed order. */
const placeDump = async (id: number) => (await q(
  `SELECT row_to_json(p)::text AS r FROM trip_places p WHERE trip_id = $1
    ORDER BY place_kind, place_code, COALESCE(parent_kind, ''), COALESCE(place_name, '')`, [id])).rows.map((r) => JSON.parse(r.r as string));
const tripDump = async (id: number) => JSON.parse((await one('SELECT row_to_json(t)::text AS r FROM trips t WHERE id = $1', [id])).r as string);
const totals = async () => ({
  places: await count('SELECT COUNT(*)::int AS n FROM trip_places'),
  trips: await count('SELECT COUNT(*)::int AS n FROM trips'),
});

// ─── I1: the toggle stores and answers ─────────────────────────────────────────────────────────

describe('TRAM-I1: the toggle stores the flag and answers what the row holds', () => {
  let id: number;
  beforeAll(async () => { id = await seed('I1', [ZQVILLE, ZQBURG]); });
  it('hiding answers 200 { city } with onList false', async () => {
    const city = cityOf(await api.toggle(id, hide(ZQVILLE)));
    expect(city).toEqual({ name: 'Zqville', parentKind: 'country', code: 'FR', source: 'unresolved', visitedOn: null, visitedUntil: null, onList: false });
  });
  it('the row reads false and the other city true, read straight from the table', async () => {
    const rows = (await q(`SELECT place_name, on_list FROM trip_places WHERE trip_id = $1 AND place_kind = 'city' ORDER BY place_name`, [id])).rows;
    expect(rows).toEqual([{ place_name: 'Zqburg', on_list: true }, { place_name: 'Zqville', on_list: false }]);
  });
  it('the detail and the list row both show the same flags', async () => {
    expect(await flags(id)).toEqual({ Zqburg: true, Zqville: false });
    expect(Object.fromEntries((await listed(id)).cities.map((c) => [c.name, c.onList]))).toEqual({ Zqburg: true, Zqville: false });
  });
  it('showing it again flips it back', async () => {
    expect(cityOf(await api.toggle(id, show(ZQVILLE))).onList).toBe(true);
    expect(await flags(id)).toEqual({ Zqburg: true, Zqville: true });
  });
});

// ─── I2: exactly one cell changes ─────────────────────────────────────────────────────────────

describe('TRAM-I2: the toggle changes exactly one cell', () => {
  let id: number;
  let twin: number;
  beforeAll(async () => {
    id = await seed('I2', [{ ...ZQVILLE, visitedOn: '2001-04-03' }, ZQBURG, 'listed'], [{ kind: 'country', code: 'FR' }, { kind: 'state', code: 'IL', name: 'Zqtown' }]);
    twin = await seed('I2 twin', [ZQVILLE]);
    await q(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, 'hotel', 'ZQ1AM line', 1.00)`, [id]);
    await q(`UPDATE trips SET budget = 2.00 WHERE id = $1`, [id]);
  });
  it('every trip_places column of the item is identical except the one on_list', async () => {
    const before = await placeDump(id);
    const trip = await tripDump(id);
    cityOf(await api.toggle(id, hide(ZQVILLE)));
    const after = await placeDump(id);
    const changed = after.map((r, i) => (JSON.stringify(r) === JSON.stringify(before[i]) ? null : i)).filter((i) => i !== null);
    expect(changed).toHaveLength(1);
    const i = changed[0] as number;
    expect(after[i].place_name).toBe('Zqville');
    expect({ ...after[i], on_list: true }).toEqual(before[i]);
    expect(after[i].on_list).toBe(false);
    expect(after[i].visited_on).toBe('2001-04-03');
    expect(await tripDump(id)).toEqual(trip);
  });
  it('the same identity on another item is untouched', async () => {
    expect(await flags(twin)).toEqual({ Zqville: true });
  });
  it('the money fields and the cover are identical after a toggle', async () => {
    const pick = (t: TripDetail) => ({ estimate: t.estimate, actual: t.actual, difference: t.difference, budget: t.budget, budgetDifference: t.budgetDifference, chargeCount: t.chargeCount, lines: t.lines, coverVersion: t.coverVersion, coverFocus: t.coverFocus });
    const before = detailOf(await api.detail(id));
    const row = await listed(id);
    cityOf(await api.toggle(id, show(ZQVILLE)));
    const after = detailOf(await api.detail(id));
    expect(pick(after)).toEqual(pick(before));
    expect(before.estimate).not.toBe('0.00');
    expect((await listed(id)).lineCount).toBe(row.lineCount);
  });
  it('The bundled city keeps its coordinates, source and key across a toggle', async () => {
        const before = await placeDump(id);
    expect(cityOf(await api.toggle(id, hide(LISTED))).source).toBe('list');
    const after = await placeDump(id);
    const b = before.find((r) => r.place_name === BUNDLED!.name);
    const a = after.find((r) => r.place_name === BUNDLED!.name);
    expect({ ...a, on_list: true }).toEqual(b);
    expect([a.lat, a.lon, a.geo_source, a.city_key]).toEqual([BUNDLED!.lat, BUNDLED!.lon, 'list', BUNDLED!.key]);
  });
});

// ─── I3: idempotent ────────────────────────────────────────────────────────────────────────────

describe('TRAM-I3: setting the stored value again is 200 and changes nothing', () => {
  let id: number;
  beforeAll(async () => { id = await seed('I3', [ZQVILLE]); });
  it('false twice: both 200, still hidden', async () => {
    expect(cityOf(await api.toggle(id, hide(ZQVILLE))).onList).toBe(false);
    const dump = await placeDump(id);
    expect(cityOf(await api.toggle(id, hide(ZQVILLE))).onList).toBe(false);
    expect(await placeDump(id)).toEqual(dump);
  });
  it('true on a shown city: 200, nothing changes', async () => {
    cityOf(await api.toggle(id, show(ZQVILLE)));
    const dump = await placeDump(id);
    expect(cityOf(await api.toggle(id, show(ZQVILLE))).onList).toBe(true);
    expect(await placeDump(id)).toEqual(dump);
  });
});

// ─── I4: identity ─────────────────────────────────────────────────────────────────────────────

describe('TRAM-I4: the city is found by its contract identity', () => {
  let id: number;
  beforeAll(async () => {
    id = await seed('I4', [ZQVILLE, { name: 'Zqtown', parentKind: 'state', code: 'IL' }, { name: 'Zqtown', parentKind: 'country', code: 'IL' }], []);
  });
  it('another case of the name toggles the stored city, whose spelling is unchanged', async () => {
    const city = cityOf(await api.toggle(id, { parentKind: 'country', code: 'FR', name: 'zqville', onList: false }));
    expect(city.name).toBe('Zqville');
    expect((await one(`SELECT place_name FROM trip_places WHERE trip_id = $1 AND place_code = 'FR' AND place_kind = 'city'`, [id])).place_name).toBe('Zqville');
    expect(cityOf(await api.toggle(id, { parentKind: 'country', code: 'FR', name: 'ZQVILLE', onList: true })).onList).toBe(true);
  });
  it('the state IL and the country IL are two cities: toggling one leaves the other', async () => {
    cityOf(await api.toggle(id, { parentKind: 'state', code: 'IL', name: 'Zqtown', onList: false }));
    const rows = (await q(`SELECT parent_kind, on_list FROM trip_places WHERE trip_id = $1 AND place_code = 'IL' ORDER BY parent_kind`, [id])).rows;
    expect(rows).toEqual([{ parent_kind: 'country', on_list: true }, { parent_kind: 'state', on_list: false }]);
    cityOf(await api.toggle(id, { parentKind: 'country', code: 'IL', name: 'Zqtown', onList: false }));
    cityOf(await api.toggle(id, { parentKind: 'state', code: 'IL', name: 'Zqtown', onList: true }));
    const again = (await q(`SELECT parent_kind, on_list FROM trip_places WHERE trip_id = $1 AND place_code = 'IL' ORDER BY parent_kind`, [id])).rows;
    expect(again).toEqual([{ parent_kind: 'country', on_list: false }, { parent_kind: 'state', on_list: true }]);
  });
});

// ─── I5: 404s ─────────────────────────────────────────────────────────────────────────────────

describe('TRAM-I5: every "no such city" is the one 404', () => {
  let id: number;
  let typedOnly: number;
  beforeAll(async () => {
    id = await seed('I5', [ZQVILLE]);
    typedOnly = await seed('I5 typed', [], [{ kind: 'state', code: 'IL', name: 'Zqtown' }]);
  });
  it.each(['abc', '0', '-1', '1.5', '99999999999999999999'])('the id %s is 404 with the one body', async (raw) => {
    const r = await api.toggle(raw, hide(ZQVILLE));
    expect([r.status, r.text]).toEqual([404, NOT_FOUND_TEXT]);
  });
  it('an item that does not exist is 404 with the one body', async () => {
    const missing = Number((await one('SELECT COALESCE(MAX(id), 0) + 1000 AS n FROM trips')).n);
    const r = await api.toggle(missing, hide(ZQVILLE));
    expect([r.status, r.text]).toEqual([404, NOT_FOUND_TEXT]);
  });
  it('an existing item with no such city is 404 with the one body', async () => {
    const r = await api.toggle(id, hide(ZQBURG));
    expect([r.status, r.text]).toEqual([404, NOT_FOUND_TEXT]);
    const other = await api.toggle(id, { parentKind: 'state', code: 'IL', name: 'Zqville', onList: false });
    expect([other.status, other.text]).toEqual([404, NOT_FOUND_TEXT]);
  });
  it('an identity only a typed place has is 404, and the typed place stays shown', async () => {
    const before = await totals();
    const r = await api.toggle(typedOnly, { parentKind: 'state', code: 'IL', name: 'Zqtown', onList: false });
    expect([r.status, r.text]).toEqual([404, NOT_FOUND_TEXT]);
    expect(await totals()).toEqual(before);
    expect((await one(`SELECT on_list FROM trip_places WHERE trip_id = $1`, [typedOnly])).on_list).toBe(true);
  });
});

// ─── I6: 400s ─────────────────────────────────────────────────────────────────────────────────

describe('TRAM-I6: every malformed body is 400 INVALID_INPUT and stores nothing', () => {
  let id: number;
  beforeAll(async () => { id = await seed('I6', [ZQVILLE]); });
  const bad: [string, unknown][] = [
    ['an empty object', {}],
    ['an array', []],
    ['null', null],
    ['the flag alone', { onList: false }],
    ['no flag', { parentKind: 'country', code: 'FR', name: 'Zqville' }],
    ['a string flag', { parentKind: 'country', code: 'FR', name: 'Zqville', onList: 'true' }],
    ['a null flag', { parentKind: 'country', code: 'FR', name: 'Zqville', onList: null }],
    ['an extra key', { parentKind: 'country', code: 'FR', name: 'Zqville', onList: true, visitedOn: null }],
    ['a park parent', { parentKind: 'park', code: 'yose', name: 'Zqville', onList: false }],
    ['a US country parent', { parentKind: 'country', code: 'US', name: 'Zqtown', onList: false }],
    ['an empty name', { parentKind: 'country', code: 'FR', name: '', onList: false }],
    ['an all-space name', { parentKind: 'country', code: 'FR', name: '   ', onList: false }],
    ['a code outside the catalog', { parentKind: 'country', code: 'ZZ', name: 'Zqville', onList: false }],
  ];
  it.each(bad)('%s is 400 INVALID_INPUT', async (_label, body) => {
    const r = await api.toggle(id, body);
    expect(r.status, r.text).toBe(400);
    expect(r.body.error?.code).toBe('INVALID_INPUT');
  });
  it.each([['invalid JSON', '{"onList": fal'], ['an empty body', '']])('%s is 400 INVALID_INPUT', async (_label, raw) => {
    const r = await api.toggle(id, raw, full(), true);
    expect(r.status, r.text).toBe(400);
    expect(r.body.error?.code).toBe('INVALID_INPUT');
  });
  it('the stored flag is unchanged after all of them', async () => {
    expect(await flags(id)).toEqual({ Zqville: true });
  });
});

// ─── I7 to I9: no network, no insert or delete, no side effects ───────────────────────────────

describe('TRAM-I7: an unresolved city is toggled with no outbound call', () => {
  let id: number;
  beforeAll(async () => { id = await seed('I7', [ZQBURG]); });
  it('hiding and showing make zero geocoder calls and leave the row unresolved', async () => {
    const before = calls;
    cityOf(await api.toggle(id, hide(ZQBURG)));
    cityOf(await api.toggle(id, show(ZQBURG)));
    expect(calls - before).toBe(0);
    const row = await one(`SELECT geo_source, lat, lon, city_key FROM trip_places WHERE trip_id = $1 AND place_kind = 'city'`, [id]);
    expect(row).toEqual({ geo_source: 'unresolved', lat: null, lon: null, city_key: null });
  });
  it('the route file and the store function it calls import nothing from places/geocode', () => {
    const web = fileURLToPath(new URL('../../../../', import.meta.url));
    const route = readFileSync(join(web, 'app/api/v1/trips/[id]/city-list/route.ts'), 'utf8');
    const imports = route.split('\n').filter((l) => l.startsWith('import ')).join('\n');
    expect(imports).toContain("from '@/lib/tripsStore'");
    expect(imports).not.toMatch(/geocode|places\//);
    expect(route.replace(/\/\/[^\n]*/g, '')).not.toMatch(/lookupUnlistedCities|resolveCities|replaceCities|patchTrip/);
    const store = readFileSync(join(web, 'lib/tripsStore.ts'), 'utf8');
    const fn = store.slice(store.indexOf('export async function setCityOnList'));
    const body = fn.slice(0, fn.indexOf('\n}\n'));
    expect(body.length).toBeGreaterThan(100);
    expect(body).not.toMatch(/lookupUnlistedCities|resolveCities|replaceCities|geocodeCache|clearStaleDates|closeStaleTripFareDeals|INSERT|DELETE/);
  });
});

describe('TRAM-I8: the toggle never inserts or deletes a row', () => {
  it('row counts of trip_places and trips are equal across every kind of call', async () => {
    const id = await seed('I8', [ZQVILLE, ZQBURG]);
    const before = await totals();
    cityOf(await api.toggle(id, hide(ZQVILLE)));
    cityOf(await api.toggle(id, hide(ZQVILLE)));
    cityOf(await api.toggle(id, show(ZQVILLE)));
    await api.toggle(id, hide({ name: 'Zqnowhere', parentKind: 'country', code: 'FR' }));
    await api.toggle(id, { onList: false });
    await api.toggle('abc', hide(ZQVILLE));
    await api.toggle(id, hide(ZQVILLE), auth.read);
    expect(await totals()).toEqual(before);
  });
});

describe('TRAM-I9: none of the patch path\'s other steps run', () => {
  let id: number;
  let deal: number;
  beforeAll(async () => {
    // A stored city date OUTSIDE the period (only a seed can make one), and a fare watch with an open deal whose search the
    // item (Past, so not watchable) no longer makes: a period or places patch would clear the one and close the other.
    id = await seed('I9', [{ ...ZQVILLE, visitedOn: '2001-05-20' }]);
    await q(`INSERT INTO trip_fare_watches (trip_id, destinations, nights) VALUES ($1, '{AAA}', 7)`, [id]);
    const check = (await one(
      `INSERT INTO fare_checks (trip_id, search_key, outbound_date, return_date, adults, departure_ids, arrival_ids, status)
       VALUES ($1, 'zq1am-stale', DATE '2001-04-01', DATE '2001-04-08', 1, 'BBB', 'AAA', 'empty') RETURNING id`, [id])).id;
    deal = Number((await one(`INSERT INTO fare_deals (trip_id, kind, search_key, check_id, price) VALUES ($1, 'price_level', 'zq1am-stale', $2, 1) RETURNING id`, [id, check])).id);
  });
  it('the stale date is kept and the deal stays open after a hide and a show', async () => {
    cityOf(await api.toggle(id, hide(ZQVILLE)));
    cityOf(await api.toggle(id, show(ZQVILLE)));
    expect((await one(`SELECT visited_on::text AS d FROM trip_places WHERE trip_id = $1 AND place_kind = 'city'`, [id])).d).toBe('2001-05-20');
    expect((await one('SELECT closed_at FROM fare_deals WHERE id = $1', [deal])).closed_at).toBeNull();
  });
  it('the seed is sensitive: a places patch on the same item does close the deal', async () => {
    detailOf(await api.patch(id, { places: [{ kind: 'country', code: 'FR' }] }));
    expect((await one('SELECT closed_at FROM fare_deals WHERE id = $1', [deal])).closed_at).not.toBeNull();
  });
});

// ─── I10 to I14: the whole-list replace ───────────────────────────────────────────────────────

describe('TRAM-I10: absent keeps (typed form)', () => {
  let id: number;
  beforeAll(async () => { id = await seed('I10', [ZQVILLE, ZQBURG]); cityOf(await api.toggle(id, hide(ZQVILLE))); });
  it('a hidden city resent without onList stays hidden and takes the date sent', async () => {
    const d = detailOf(await api.patch(id, { cities: [{ ...ZQVILLE, visitedOn: '2001-04-04' }, ZQBURG] }));
    expect(d.cities.find((c) => c.name === 'Zqville')).toMatchObject({ onList: false, visitedOn: '2001-04-04' });
    expect(d.cities.find((c) => c.name === 'Zqburg')?.onList).toBe(true);
  });
  it('the list reordered: still hidden', async () => {
    const d = detailOf(await api.patch(id, { cities: [ZQBURG, ZQVILLE] }));
    expect(Object.fromEntries(d.cities.map((c) => [c.name, c.onList]))).toEqual({ Zqburg: true, Zqville: false });
  });
  it('the Edit form\'s shape (every entry with visitedOn, no flag) keeps it too', async () => {
    const d = detailOf(await api.patch(id, { cities: [{ ...ZQVILLE, visitedOn: null }, { ...ZQBURG, visitedOn: null }] }));
    expect(Object.fromEntries(d.cities.map((c) => [c.name, c.onList]))).toEqual({ Zqburg: true, Zqville: false });
  });
});

describe('TRAM-I11: absent keeps (bundled-list key form)', () => {
  let id: number;
  beforeAll(async () => { id = await seed('I11', ['listed', ZQVILLE]); cityOf(await api.toggle(id, hide(LISTED))); });
  it('the bundled city resent as { listKey } stays hidden', async () => {
    const d = detailOf(await api.patch(id, { cities: [{ listKey: BUNDLED!.key }, ZQVILLE] }));
    expect(Object.fromEntries(d.cities.map((c) => [c.name, c.onList]))).toEqual({ [BUNDLED!.name]: false, Zqville: true });
  });
  it('the bundled city resent typed in lower case (the list resolves it) stays hidden', async () => {
    const d = detailOf(await api.patch(id, { cities: [ZQVILLE, { parentKind: 'state', code: BUNDLED!.code, name: BUNDLED!.name.toLowerCase() }] }));
    expect(Object.fromEntries(d.cities.map((c) => [c.name, c.onList]))).toEqual({ [BUNDLED!.name]: false, Zqville: true });
  });
});

describe('TRAM-I12: an explicit value wins', () => {
  it('a hidden city resent with onList true is shown', async () => {
    const id = await seed('I12 a', [{ ...ZQVILLE, onList: false }]);
    const d = detailOf(await api.patch(id, { cities: [{ ...ZQVILLE, onList: true }] }));
    expect(d.cities[0].onList).toBe(true);
  });
  it('a shown city resent with onList false is hidden', async () => {
    const id = await seed('I12 b', [ZQVILLE]);
    const d = detailOf(await api.patch(id, { cities: [{ ...ZQVILLE, onList: false }] }));
    expect(d.cities[0].onList).toBe(false);
  });
  it('a new city sent with onList false on create is hidden; without the key shown', async () => {
    const d = detailOf(await api.create({ name: 'ZQ1AM I12 c', precision: 'year', start: '2001', end: '2001', cities: [{ ...ZQVILLE, onList: false }, ZQBURG] }), 201);
    expect(Object.fromEntries(d.cities.map((c) => [c.name, c.onList]))).toEqual({ Zqburg: true, Zqville: false });
  });
  it('a new city sent with onList false on patch is hidden; without the key shown', async () => {
    const id = await seed('I12 d', []);
    const d = detailOf(await api.patch(id, { cities: [{ ...ZQVILLE, onList: false }, ZQBURG] }));
    expect(Object.fromEntries(d.cities.map((c) => [c.name, c.onList]))).toEqual({ Zqburg: true, Zqville: false });
  });
});

describe('TRAM-I13: a city new on the item is shown', () => {
  it('removed by cities: [] and added again without the key: shown', async () => {
    const id = await seed('I13 a', [{ ...ZQVILLE, onList: false }]);
    detailOf(await api.patch(id, { cities: [] }));
    const d = detailOf(await api.patch(id, { cities: [ZQVILLE] }));
    expect(d.cities[0].onList).toBe(true);
  });
  it('removed by omission from a list and added again without the key: shown', async () => {
    const id = await seed('I13 b', [{ ...ZQVILLE, onList: false }, ZQBURG]);
    detailOf(await api.patch(id, { cities: [ZQBURG] }));
    const d = detailOf(await api.patch(id, { cities: [ZQBURG, ZQVILLE] }));
    expect(Object.fromEntries(d.cities.map((c) => [c.name, c.onList]))).toEqual({ Zqburg: true, Zqville: true });
  });
  it('a brand-new city on an item that has a hidden one is shown, and the hidden one stays hidden', async () => {
    const id = await seed('I13 c', [{ ...ZQVILLE, onList: false }]);
    const d = detailOf(await api.patch(id, { cities: [ZQVILLE, { name: 'Zqnew', parentKind: 'country', code: 'FR' }] }));
    expect(Object.fromEntries(d.cities.map((c) => [c.name, c.onList]))).toEqual({ Zqnew: true, Zqville: false });
  });
});

describe('TRAM-I14: no other save touches the flag', () => {
  let id: number;
  beforeAll(async () => { id = await seed('I14', [{ ...ZQVILLE, onList: false, visitedOn: '2001-04-09' }, ZQBURG]); });
  const still = async () => expect(await flags(id)).toEqual({ Zqburg: true, Zqville: false });
  it.each([
    ['a rename', { name: 'ZQ1AM I14 renamed' }],
    ['a note', { note: 'ZQ1AM note' }],
    ['a budget', { budget: '3.00' }],
    ['the members', { memberIds: [] }],
    ['went', { went: true }],
    ['needsConfirm false', { needsConfirm: false }],
    ['a places-only patch', { places: [{ kind: 'country', code: 'FR' }, { kind: 'state', code: 'CA' }] }],
    ['places: []', { places: [] }],
    ['a date-only cities resend', { cities: [{ ...ZQVILLE, visitedOn: '2001-04-02' }, ZQBURG] }],
  ])('%s leaves the hidden city hidden', async (_label, body) => {
    detailOf(await api.patch(id, body));
    await still();
  });
  it('a period patch that clears a stale city date leaves the flag', async () => {
    const d = detailOf(await api.patch(id, { precision: 'day', start: '2001-04-05', end: '2001-04-06' }));
    expect(d.cities.find((c) => c.name === 'Zqville')).toMatchObject({ onList: false, visitedOn: null });
    await still();
  });
});

// ─── I15: the database ─────────────────────────────────────────────────────────────────────────

describe('TRAM-I15: the database refuses a hidden non-city row', () => {
  it('on_list = false on a country row violates trip_places_on_list_city_only', async () => {
    const id = await seed('I15', [ZQVILLE]);
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      await expect(client.query(`UPDATE trip_places SET on_list = false WHERE trip_id = $1 AND place_kind = 'country'`, [id]))
        .rejects.toThrow('violates check constraint "trip_places_on_list_city_only"');
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
    expect((await one(`SELECT on_list FROM trip_places WHERE trip_id = $1 AND place_kind = 'country'`, [id])).on_list).toBe(true);
  });
});

// ─── I16 to I18: the map, the list summary, the order ─────────────────────────────────────────

describe('TRAM-I16: the map does not move', () => {
  it('the map deep-equals itself across a hide and still holds the hidden city\'s pin fact', async () => {
    const id = await seed('I16', ['listed', ZQVILLE]);
    const before = await mapOf();
    cityOf(await api.toggle(id, hide(LISTED)));
    const after = await mapOf();
    expect(after).toEqual(before);
    // One fact per (member, city, status): earlier cases put the same bundled city on other items of Ann's, so the fact may
    // name one of those items. What matters is that the hidden city's pin is still there for her.
    expect(after.cityFacts.some((f) => f.name === BUNDLED!.name && f.code === BUNDLED!.code && f.memberId === ann && f.status === 'visited')).toBe(true);
    cityOf(await api.toggle(id, show(LISTED)));
    expect(await mapOf()).toEqual(before);
  });
});

describe('TRAM-I17: the list summary carries every city with its flag', () => {
  it('GET /trips returns the hidden city too, and the row\'s cities deep-equal the detail\'s', async () => {
    const id = await seed('I17', [ZQVILLE, ZQBURG]);
    cityOf(await api.toggle(id, hide(ZQBURG)));
    const row = await listed(id);
    expect(row.cities.map((c) => [c.name, c.onList])).toEqual([['Zqville', true], ['Zqburg', false]]);
    for (const c of row.cities) expect(typeof c.onList).toBe('boolean');
    expect(row.cities).toEqual(detailOf(await api.detail(id)).cities);
  });
});

describe('TRAM-I18: the response order is the contract order', () => {
  it('cities hidden in the reverse order still come back in compareTripCities order', async () => {
    const id = await seed('I18', [{ name: 'Zqaville', parentKind: 'country', code: 'FR' }, { name: 'Zqbville', parentKind: 'country', code: 'FR' }, ZQBURG]);
    cityOf(await api.toggle(id, hide({ name: 'Zqbville', parentKind: 'country', code: 'FR' })));
    cityOf(await api.toggle(id, hide({ name: 'Zqaville', parentKind: 'country', code: 'FR' })));
    const d = detailOf(await api.detail(id));
    expect(d.cities.map((c) => [c.name, c.onList])).toEqual([['Zqaville', false], ['Zqbville', false], ['Zqburg', true]]);
    expect((await listed(id)).cities.map((c) => c.name)).toEqual(['Zqaville', 'Zqbville', 'Zqburg']);
  });
});

// ─── I19: auth ─────────────────────────────────────────────────────────────────────────────────

describe('TRAM-I19: auth is the boundary\'s, checked first', () => {
  let id: number;
  beforeAll(async () => { id = await seed('I19', [ZQVILLE]); });
  it('no credential is 401 and stores nothing', async () => {
    expect((await api.toggle(id, hide(ZQVILLE), null)).status).toBe(401);
    expect(await flags(id)).toEqual({ Zqville: true });
  });
  it('a read-scope token is 403 (a write) and stores nothing', async () => {
    expect((await api.toggle(id, hide(ZQVILLE), auth.read)).status).toBe(403);
    expect(await flags(id)).toEqual({ Zqville: true });
  });
  it('refused before the id or the body is read: a bad id or body from a read token is still 403', async () => {
    expect((await api.toggle(id, { onList: 'no' }, auth.read)).status).toBe(403);
    expect((await api.toggle('abc', hide(ZQVILLE), auth.read)).status).toBe(403);
    expect((await api.toggle('abc', hide(ZQVILLE), null)).status).toBe(401);
  });
});

// ─── I20: every item response carries the key ─────────────────────────────────────────────────

describe('TRAM-I20: every item response carries a boolean onList on every city', () => {
  const booleans = (cities: readonly TripCity[]) => cities.every((c) => typeof c.onList === 'boolean');
  it('create parses and every city has the flag', async () => {
    const r = await api.create({ name: 'ZQ1AM I20', precision: 'year', start: '2001', end: '2001', cities: [ZQVILLE, ZQBURG] });
    const d = detailOf(r, 201);
    expect(d.cities).toHaveLength(2);
    expect(booleans(d.cities)).toBe(true);
  });
  it('patch, detail and the list row parse under the updated schemas', async () => {
    const id = await seed('I20 b', [ZQVILLE]);
    const p = detailOf(await api.patch(id, { note: 'ZQ1AM' }));
    expect(booleans(p.cities)).toBe(true);
    const g = detailOf(await api.detail(id));
    expect(booleans(g.cities)).toBe(true);
    expect(TripSummarySchema.safeParse(await listed(id)).success).toBe(true);
  });
  it('a legacy item whose cities were inserted without the column reads true', async () => {
    const id = await seed('I20 legacy', [ZQVILLE, ZQBURG, 'listed']);
    expect(await flags(id)).toEqual({ [BUNDLED!.name]: true, Zqburg: true, Zqville: true });
    expect((await listed(id)).cities.every((c) => c.onList === true)).toBe(true);
  });
});
