// TR1u — the visit date of each place on a travel item, through the real trips handlers, the stores and Postgres
// (plan/tasks/TR1u-place-visit-date/SPEC.md R1 to R5, R10; TR1U-I1 to TR1U-I19): every place kind takes a date, a date the
// request states outside the item's period (or after the database's day on an undated item) is refused with nothing
// written, an absent key keeps the stored date and `null` clears it, the two lists are independent, a period edit clears
// exactly the stored dates it leaves outside, the wire format is text in any time zone, the response order ignores dates,
// and no money moves.
//
// THE NETWORK IS A TRAP. A typed town that the bundled list does not hold goes to the geocoder; `fetch` is replaced before
// any case runs, the geocoder's address answers "nothing found" (the town saves unresolved) and any other address throws.
// No case reaches a network.
//
// NO WALL CLOCK. Days are literals far from today (2001 for the past, 2099 for the future); where a case needs "today" it
// reads Postgres's `CURRENT_DATE`, the day the store judges on. The day boundary itself (today accepted, tomorrow refused)
// is the contract's truth table, by owner decision Q3.
//
// TIER 2, collected by `vitest.integration.config.mts`, on the scratch database `b8_tr1u_throwaway`. Auth from
// `./travelTestKit.ts`, never `resetAuth`.
//
// EVERYTHING IS FABRICATED: items and members `ZQTR1U …`, typed towns `Zqtown`, `Zqville`, `Zqhamlet`, account
// `zqtr1u_acct`, small round figures, no currency sign. The one bundled-list city is picked by its parent, never by name.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { TripDetailSchema, type TripDetail } from '@b8/contracts/trips';
import { TravelMapResponseSchema } from '@b8/contracts/travel';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import { CITY_LIST } from '@/lib/places/cityList';
import { bearer, ORIGIN } from '../auth/secondUserTestKit';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from './travelTestKit';
import * as tripsRoute from './route';
import * as tripRoute from './[id]/route';
import * as mapRoute from '../travel/map/route';

// ─── The fetch trap ────────────────────────────────────────────────────────────────────────────

const GEOCODER = 'https://nominatim.openstreetmap.org/search';
beforeAll(() => {
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
    if (`${url.origin}${url.pathname}` !== GEOCODER) throw new Error(`unstubbed network call to ${url.origin}`);
    return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
  });
});

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

let auth: ConversionAuth;
interface Answer { status: number; text: string; body: { success?: boolean; data?: unknown; error?: { code: string; message: string } } }

async function call(handler: unknown, method: string, path: string, params: Record<string, string> = {}, body?: unknown, token = auth.full.bearer): Promise<Answer> {
  const req = new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers: { host: 'localhost:3000', 'content-type': 'application/json', ...bearer(token) },
    body: body === undefined ? undefined : JSON.stringify(body),
  } as ConstructorParameters<typeof NextRequest>[1]);
  type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
  const r = await (handler as Handler)(req, { params: Promise.resolve(params) });
  const text = await r.text();
  let parsed = {};
  try { parsed = JSON.parse(text); } catch { /* no body */ }
  return { status: r.status, text, body: parsed };
}
const api = {
  create: (body: unknown) => call(tripsRoute.POST, 'POST', '/api/v1/trips', {}, body),
  detail: (id: number) => call(tripRoute.GET, 'GET', `/api/v1/trips/${id}`, { id: String(id) }),
  patch: (id: number, body: unknown) => call(tripRoute.PATCH, 'PATCH', `/api/v1/trips/${id}`, { id: String(id) }, body),
  list: (tab: string) => call(tripsRoute.GET, 'GET', `/api/v1/trips?tab=${tab}`, {}),
  map: () => call(mapRoute.GET, 'GET', '/api/v1/travel/map', {}, undefined, auth.read.bearer),
};
const detailOf = (a: Answer, status = 200): TripDetail => {
  expect(a.status, a.text).toBe(status);
  return apiSuccessResponseSchema(TripDetailSchema).parse(a.body).data;
};
const refused = (a: Answer, field: 'places' | 'cities') => {
  expect(a.status, a.text).toBe(400);
  expect(a.body.error?.code).toBe('INVALID_INPUT');
  expect(a.body.error?.message ?? '').toContain(field);
  // Never the date or a place name.
  expect(a.body.error?.message ?? '').not.toMatch(/[0-9]{4}-[0-9]{2}|Zq|France|Japan|California/);
};

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
let ann: number;
let bob: number;
let dbToday: string;
const LISTED = CITY_LIST.find((c) => c.parentKind === 'country' && c.code === 'FR');
if (LISTED === undefined) throw new Error('the bundled list has no city in France');

/** The stored dates of an item, `kind:code:name` (a city as `city:parent:code:name`) to its `visited_on::text`. */
async function datesOf(tripId: number): Promise<Record<string, string | null>> {
  const r = await q(
    `SELECT place_kind, place_code, place_name, parent_kind, visited_on::text AS d FROM trip_places WHERE trip_id = $1`, [tripId]);
  return Object.fromEntries(r.rows.map((x) => [
    x.place_kind === 'city' ? `city:${x.parent_kind}:${x.place_code}:${x.place_name}` : `${x.place_kind}:${x.place_code}:${x.place_name ?? ''}`, x.d,
  ]));
}
/** Every column of an item's place rows except the date, and its trip row, as one text (what must not move). */
async function rowsBut(tripId: number): Promise<string> {
  const r = await q(`
    SELECT (SELECT row_to_json(t) FROM (SELECT id, name, note, precision, start_text, end_text, budget, went, needs_confirm FROM trips WHERE id = $1) t) AS trip,
           (SELECT json_agg(json_build_object('k', place_kind, 'c', place_code, 'n', place_name, 'p', parent_kind, 'lat', lat, 'lon', lon, 's', geo_source, 'key', city_key)
                            ORDER BY place_kind, place_code, place_name) FROM trip_places WHERE trip_id = $1) AS places,
           (SELECT json_agg(member_id ORDER BY member_id) FROM trip_members WHERE trip_id = $1) AS members`, [tripId]);
  return JSON.stringify(r.rows[0]);
}
/** The same, minus the period columns, for a patch that changes the period on purpose. */
async function placeRowsBut(tripId: number): Promise<string> {
  const r = await q(`
    SELECT json_agg(json_build_object('k', place_kind, 'c', place_code, 'n', place_name, 'p', parent_kind, 'lat', lat, 'lon', lon, 's', geo_source, 'key', city_key)
                    ORDER BY place_kind, place_code, place_name) AS places
      FROM trip_places WHERE trip_id = $1`, [tripId]);
  return JSON.stringify(r.rows[0]);
}

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id = 'zqtr1u_acct')`);
  await q(`DELETE FROM transactions WHERE account_id = 'zqtr1u_acct'`);
  await q(`DELETE FROM accounts WHERE id = 'zqtr1u_acct'`);
  await q(`DELETE FROM trips WHERE name LIKE 'ZQTR1U%'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQTR1U %'`);
  await q(`DELETE FROM geocode_cache WHERE name_key LIKE 'zq%'`);
}

beforeAll(async () => {
  auth = await conversionAuth('zqtr1u dates');
  await clearWorld();
  const member = async (name: string, color: string) =>
    (await one('INSERT INTO household_members (display_name, pin_color) VALUES ($1, $2) RETURNING id', [name, color])).id as number;
  ann = await member('ZQTR1U Ann', 'teal');
  bob = await member('ZQTR1U Bob', 'gold');
  dbToday = (await one('SELECT CURRENT_DATE::text AS d')).d;
}, 60_000);
afterAll(async () => {
  await clearWorld();
  await releaseConversionAuth(auth);
  vi.unstubAllGlobals();
});

/** A day item from 10 to 14 March 2026 unless `extra` says otherwise. */
const item = (name: string, extra: Record<string, unknown> = {}) => ({
  name: `ZQTR1U ${name}`, precision: 'day', start: '2026-03-10', end: '2026-03-14', memberIds: [ann], ...extra,
});
const FR = (visitedOn?: string | null) => (visitedOn === undefined ? { kind: 'country', code: 'FR' } : { kind: 'country', code: 'FR', visitedOn });
const DE = (visitedOn?: string | null) => (visitedOn === undefined ? { kind: 'country', code: 'DE' } : { kind: 'country', code: 'DE', visitedOn });
const listed = (visitedOn?: string | null) => (visitedOn === undefined ? { listKey: LISTED.key } : { listKey: LISTED.key, visitedOn });
const zqtown = (visitedOn?: string | null) => {
  const c = { parentKind: 'state', code: 'CA', name: 'Zqtown' };
  return visitedOn === undefined ? c : { ...c, visitedOn };
};
const LISTED_ROW = `city:country:FR:${LISTED.name}`;
const ZQTOWN_ROW = 'city:state:CA:Zqtown';

// ─── The cases ─────────────────────────────────────────────────────────────────────────────────

describe('TR1U-I1: a date on every place kind', () => {
  it('stores and returns the day on a country, state, park, territory, typed place and a bundled-list city', async () => {
    const d = detailOf(await api.create(item('I1', {
      places: [
        FR('2026-03-10'), { kind: 'state', code: 'CA', visitedOn: '2026-03-11' }, { kind: 'park', code: 'yose', visitedOn: '2026-03-12' },
        { kind: 'territory', code: 'AS', visitedOn: '2026-03-13' }, { kind: 'country', code: 'JP', name: 'Zqville', visitedOn: '2026-03-14' },
        DE(),
      ],
      cities: [listed('2026-03-12')],
    })), 201);
    expect(d.places.map((p) => [p.kind, p.code, p.name ?? '', p.visitedOn])).toEqual([
      ['country', 'DE', '', null], ['country', 'FR', '', '2026-03-10'], ['country', 'JP', 'Zqville', '2026-03-14'],
      ['state', 'CA', '', '2026-03-11'], ['park', 'yose', '', '2026-03-12'], ['territory', 'AS', '', '2026-03-13'],
    ]);
    expect(d.cities).toEqual([{ name: LISTED.name, parentKind: 'country', code: 'FR', source: 'list', visitedOn: '2026-03-12', visitedUntil: null, onList: true }]);
    expect(await datesOf(d.id)).toEqual({
      'country:FR:': '2026-03-10', 'state:CA:': '2026-03-11', 'park:yose:': '2026-03-12', 'territory:AS:': '2026-03-13',
      'country:JP:Zqville': '2026-03-14', 'country:DE:': null, [LISTED_ROW]: '2026-03-12',
    });
    expect(detailOf(await api.detail(d.id))).toEqual(d);
  });
  it('a typed unlisted town takes a date too (saved unresolved)', async () => {
    const d = detailOf(await api.create(item('I1 typed', { cities: [zqtown('2026-03-13')] })), 201);
    expect(d.cities).toEqual([{ name: 'Zqtown', parentKind: 'state', code: 'CA', source: 'unresolved', visitedOn: '2026-03-13', visitedUntil: null, onList: true }]);
  });
  it('the item list (GET /trips) carries visitedOn on every entry', async () => {
    const r = await api.list('past');
    expect(r.status).toBe(200);
    const trips = (r.body.data as { trips: { name: string; places: { visitedOn?: unknown }[]; cities: { visitedOn?: unknown }[] }[] }).trips
      .filter((t) => t.name.startsWith('ZQTR1U I1'));
    expect(trips.length).toBe(2);
    for (const t of trips) for (const e of [...t.places, ...t.cities]) expect('visitedOn' in e).toBe(true);
  });
});

describe('TR1U-I2: a stated date outside a dated period is refused', () => {
  it('day period, on create (the day before and the day after)', async () => {
    refused(await api.create(item('I2 a', { places: [FR('2026-03-09')] })), 'places');
    refused(await api.create(item('I2 a', { places: [FR('2026-03-15')] })), 'places');
    refused(await api.create(item('I2 a', { cities: [listed('2026-03-15')] })), 'cities');
  });
  it('month and year periods, on create', async () => {
    refused(await api.create(item('I2 a', { precision: 'month', start: '2026-03', end: '2026-03', places: [FR('2026-04-01')] })), 'places');
    refused(await api.create(item('I2 a', { precision: 'year', start: '2026', end: '2026', places: [FR('2027-01-01')] })), 'places');
    expect(Number((await one(`SELECT count(*) AS n FROM trips WHERE name = 'ZQTR1U I2 a'`)).n)).toBe(0);
  });
  it('on a lists-only patch, judged against the STORED period (day, month, year)', async () => {
    const day = detailOf(await api.create(item('I2 day')), 201);
    refused(await api.patch(day.id, { places: [FR('2026-03-09')] }), 'places');
    refused(await api.patch(day.id, { places: [FR('2026-03-15')] }), 'places');
    refused(await api.patch(day.id, { cities: [listed('2026-03-09')] }), 'cities');
    const month = detailOf(await api.create(item('I2 month', { precision: 'month', start: '2026-03', end: '2026-03' })), 201);
    refused(await api.patch(month.id, { places: [FR('2026-04-01')] }), 'places');
    const year = detailOf(await api.create(item('I2 year', { precision: 'year', start: '2026', end: '2026' })), 201);
    refused(await api.patch(year.id, { places: [FR('2027-01-01')] }), 'places');
    for (const t of [day, month, year]) expect(await datesOf(t.id)).toEqual({});
  });
  it('a patch carrying only `end` judges a stated date against the merged period', async () => {
    const d = detailOf(await api.create(item('I2 end')), 201);
    refused(await api.patch(d.id, { end: '2026-03-12', places: [FR('2026-03-13')] }), 'places');
    expect(detailOf(await api.detail(d.id)).end).toBe('2026-03-14');
    expect(detailOf(await api.patch(d.id, { end: '2026-03-12', places: [FR('2026-03-12')] })).places).toEqual([{ ...FR('2026-03-12'), visitedUntil: null }]);
  });
  it('a future date inside an Upcoming period is accepted', async () => {
    const d = detailOf(await api.create(item('I2 upcoming', { start: '2099-01-05', end: '2099-01-09', places: [FR('2099-01-07')] })), 201);
    expect(d.places[0].visitedOn).toBe('2099-01-07');
  });
});

describe('TR1U-I3: an undated item takes no future date', () => {
  const undated = (name: string, extra: Record<string, unknown> = {}) => ({ name: `ZQTR1U ${name}`, memberIds: [ann], ...extra });
  it('accepts a 2001 date and refuses a 2099 date on create', async () => {
    expect(detailOf(await api.create(undated('I3 past', { places: [FR('2001-02-28')] })), 201).places[0].visitedOn).toBe('2001-02-28');
    refused(await api.create(undated('I3 future', { places: [FR('2099-01-01')] })), 'places');
    refused(await api.create(undated('I3 future', { cities: [listed('2099-01-01')] })), 'cities');
    expect(Number((await one(`SELECT count(*) AS n FROM trips WHERE name = 'ZQTR1U I3 future'`)).n)).toBe(0);
  });
  it('accepts the database day itself and refuses a 2099 date on patch', async () => {
    const d = detailOf(await api.create(undated('I3 patch')), 201);
    expect(detailOf(await api.patch(d.id, { places: [FR(dbToday)] })).places[0].visitedOn).toBe(dbToday);
    refused(await api.patch(d.id, { places: [FR('2099-01-01')] }), 'places');
    expect(await datesOf(d.id)).toEqual({ 'country:FR:': dbToday });
  });
});

describe('TR1U-I4: shape and range refusals', () => {
  const BAD: unknown[] = ['2025-02-29', '2026-02-30', '2026-3-12', '2026-03', '2026', '2026-03-12T00:00:00Z', ' 2026-03-12', '', 20260312, true, '1899-12-31', '2101-01-01'];
  it('every malformed or out-of-range value is 400 on a place and on a city, on create, and nothing is written', async () => {
    for (const v of BAD) {
      const a = await api.create(item('I4', { places: [{ kind: 'country', code: 'FR', visitedOn: v }] }));
      expect(a.status, JSON.stringify(v)).toBe(400);
      const b = await api.create(item('I4', { cities: [{ listKey: LISTED.key, visitedOn: v }] }));
      expect(b.status, JSON.stringify(v)).toBe(400);
      const c = await api.create(item('I4', { cities: [{ parentKind: 'state', code: 'CA', name: 'Zqtown', visitedOn: v }] }));
      expect(c.status, JSON.stringify(v)).toBe(400);
    }
    expect(Number((await one(`SELECT count(*) AS n FROM trips WHERE name = 'ZQTR1U I4'`)).n)).toBe(0);
  });
  it('the same on a patch, the item unchanged', async () => {
    const d = detailOf(await api.create(item('I4 patch', { places: [FR('2026-03-11')] })), 201);
    const before = await rowsBut(d.id);
    for (const v of BAD) expect((await api.patch(d.id, { places: [{ kind: 'country', code: 'FR', visitedOn: v }] })).status, JSON.stringify(v)).toBe(400);
    expect(await rowsBut(d.id)).toBe(before);
    expect(await datesOf(d.id)).toEqual({ 'country:FR:': '2026-03-11' });
  });
  it('the database refuses a year outside 1900 to 2100 even past the contract', async () => {
    const d = detailOf(await api.create(item('I4 db')), 201);
    await expect(q(`INSERT INTO trip_places (trip_id, place_kind, place_code, visited_on) VALUES ($1, 'country', 'IT', '1899-12-31')`, [d.id])).rejects.toThrow();
    await expect(q(`INSERT INTO trip_places (trip_id, place_kind, place_code, visited_on) VALUES ($1, 'country', 'IT', '2101-01-01')`, [d.id])).rejects.toThrow();
  });
});

describe('TR1U-I5: a refused request writes nothing and clears nothing', () => {
  it('a create with one good and one out-of-range place leaves no trip (dated: the contract; undated: the store)', async () => {
    refused(await api.create(item('I5 create', { places: [FR('2026-03-11'), DE('2026-03-20')] })), 'places');
    refused(await api.create({ name: 'ZQTR1U I5 create', memberIds: [ann], places: [FR('2001-01-01')], cities: [listed('2099-01-01')] }), 'cities');
    expect(Number((await one(`SELECT count(*) AS n FROM trips WHERE name = 'ZQTR1U I5 create'`)).n)).toBe(0);
  });
  it('a store-judged patch that moves the period and states a date outside it leaves the old period and every old date', async () => {
    const d = detailOf(await api.create(item('I5 patch', { places: [FR('2026-03-10'), DE('2026-03-14')], cities: [listed('2026-03-12')] })), 201);
    const before = await rowsBut(d.id);
    // `start` alone keeps the stored precision and end, so the contract cannot judge it; the store does, before writing.
    refused(await api.patch(d.id, { start: '2026-03-13', places: [FR('2026-03-11'), DE()] }), 'places');
    expect(await rowsBut(d.id)).toBe(before);
    expect(await datesOf(d.id)).toEqual({ 'country:FR:': '2026-03-10', 'country:DE:': '2026-03-14', [LISTED_ROW]: '2026-03-12' });
  });
});

describe('TR1U-I6: an absent key keeps the stored date', () => {
  it('a places patch that repeats dated places without visitedOn keeps their dates, and adds a new place with none', async () => {
    const d = detailOf(await api.create(item('I6', {
      places: [FR('2026-03-10'), { kind: 'country', code: 'JP', name: 'Zqville', visitedOn: '2026-03-11' }],
      cities: [listed('2026-03-12'), zqtown('2026-03-13')],
    })), 201);
    // The typed name is matched case-blind, as the unique index matches it; the row takes the request's spelling, as before.
    const p = detailOf(await api.patch(d.id, { places: [FR(), { kind: 'country', code: 'JP', name: 'zqville' }, DE()] }));
    expect(p.places.map((x) => [x.code, x.name ?? '', x.visitedOn])).toEqual([['DE', '', null], ['FR', '', '2026-03-10'], ['JP', 'zqville', '2026-03-11']]);
  });
  it('a cities patch that repeats a listed and an unresolved typed city without visitedOn keeps both dates', async () => {
    const d = (await one(`SELECT id FROM trips WHERE name = 'ZQTR1U I6'`)).id as number;
    const c = detailOf(await api.patch(d, { cities: [zqtown(), listed()] }));
    expect(c.cities.map((x) => [x.name, x.visitedOn])).toEqual([[LISTED.name, '2026-03-12'], ['Zqtown', '2026-03-13']]);
  });
  it('a typed spelling of the stored listed city keeps its date (the same city identity)', async () => {
    const d = (await one(`SELECT id FROM trips WHERE name = 'ZQTR1U I6'`)).id as number;
    const c = detailOf(await api.patch(d, { cities: [{ parentKind: 'country', code: 'FR', name: LISTED.name.toUpperCase() }, zqtown()] }));
    expect(c.cities.find((x) => x.parentKind === 'country')?.visitedOn).toBe('2026-03-12');
  });
});

describe('TR1U-I7: null clears, and a new place has no date', () => {
  it('visitedOn null clears a stored date on a place and on a city', async () => {
    const d = detailOf(await api.create(item('I7', { places: [FR('2026-03-10'), DE('2026-03-11')], cities: [listed('2026-03-12')] })), 201);
    const p = detailOf(await api.patch(d.id, { places: [FR(null), DE()] }));
    expect(p.places.map((x) => [x.code, x.visitedOn])).toEqual([['DE', '2026-03-11'], ['FR', null]]);
    const c = detailOf(await api.patch(d.id, { cities: [listed(null)] }));
    expect(c.cities[0].visitedOn).toBeNull();
    expect(await datesOf(d.id)).toEqual({ 'country:FR:': null, 'country:DE:': '2026-03-11', [LISTED_ROW]: null });
  });
  it('a place never stored before, sent without the key, has no date', async () => {
    const d = detailOf(await api.create(item('I7 new')), 201);
    expect(detailOf(await api.patch(d.id, { places: [FR()] })).places).toEqual([{ ...FR(null), visitedUntil: null }]);
  });
});

describe('TR1U-I8: the two lists are independent', () => {
  it('a places patch leaves every city date, a cities patch every place date, and neither leaves both', async () => {
    const d = detailOf(await api.create(item('I8', { places: [FR('2026-03-10')], cities: [listed('2026-03-12'), zqtown('2026-03-13')] })), 201);
    detailOf(await api.patch(d.id, { places: [FR('2026-03-11'), DE('2026-03-14')] }));
    expect(await datesOf(d.id)).toEqual({ 'country:FR:': '2026-03-11', 'country:DE:': '2026-03-14', [LISTED_ROW]: '2026-03-12', [ZQTOWN_ROW]: '2026-03-13' });
    detailOf(await api.patch(d.id, { cities: [listed('2026-03-10')] }));
    expect(await datesOf(d.id)).toEqual({ 'country:FR:': '2026-03-11', 'country:DE:': '2026-03-14', [LISTED_ROW]: '2026-03-10' });
    detailOf(await api.patch(d.id, { name: 'ZQTR1U I8 renamed' }));
    expect(await datesOf(d.id)).toEqual({ 'country:FR:': '2026-03-11', 'country:DE:': '2026-03-14', [LISTED_ROW]: '2026-03-10' });
  });
});

describe('TR1U-I9: a removed place takes its date with it', () => {
  it('places: [] then the same place again with no key brings no date back', async () => {
    const d = detailOf(await api.create(item('I9', { places: [FR('2026-03-10')], cities: [listed('2026-03-12')] })), 201);
    expect(detailOf(await api.patch(d.id, { places: [] })).places).toEqual([]);
    expect(detailOf(await api.patch(d.id, { places: [FR()] })).places).toEqual([{ ...FR(null), visitedUntil: null }]);
    detailOf(await api.patch(d.id, { cities: [] }));
    expect(detailOf(await api.patch(d.id, { cities: [listed()] })).cities[0].visitedOn).toBeNull();
  });
});

describe('TR1U-I10: a period moved away clears exactly the stale dates', () => {
  it('month period: out-of-range place and city dates NULL, in-range ones (boundary days too) kept, rows intact, another item untouched', async () => {
    const body = (name: string) => item(name, {
      precision: 'month', start: '2026-03', end: '2026-04',
      places: [FR('2026-03-01'), DE('2026-04-30'), { kind: 'state', code: 'CA', visitedOn: '2026-03-15' }, { kind: 'country', code: 'JP', name: 'Zqville', visitedOn: '2026-04-10' }, { kind: 'park', code: 'yose' }],
      cities: [listed('2026-03-20'), zqtown('2026-04-01')],
    });
    const d = detailOf(await api.create(body('I10')), 201);
    const other = detailOf(await api.create(body('I10 other')), 201);
    const otherBefore = [await rowsBut(other.id), JSON.stringify(await datesOf(other.id))];
    const placesBefore = await placeRowsBut(d.id);
    const p = detailOf(await api.patch(d.id, { precision: 'month', start: '2026-04', end: '2026-05' }));
    expect([p.precision, p.start, p.end]).toEqual(['month', '2026-04', '2026-05']);
    expect(await datesOf(d.id)).toEqual({
      'country:FR:': null, 'country:DE:': '2026-04-30', 'state:CA:': null, 'country:JP:Zqville': '2026-04-10', 'park:yose:': null,
      [LISTED_ROW]: null, [ZQTOWN_ROW]: '2026-04-01',
    });
    expect(await placeRowsBut(d.id)).toBe(placesBefore);
    expect([await rowsBut(other.id), JSON.stringify(await datesOf(other.id))]).toEqual(otherBefore);
  });
  it('year period: 1 January and 31 December of the new range are kept, the dropped year cleared', async () => {
    const d = detailOf(await api.create(item('I10 year', {
      precision: 'year', start: '2025', end: '2026', places: [FR('2025-12-31'), DE('2026-01-01'), { kind: 'state', code: 'CA', visitedOn: '2026-12-31' }],
    })), 201);
    detailOf(await api.patch(d.id, { start: '2026' }));
    expect(await datesOf(d.id)).toEqual({ 'country:FR:': null, 'country:DE:': '2026-01-01', 'state:CA:': '2026-12-31' });
  });
});

describe('TR1U-I11: making an item undated clears only the future', () => {
  it('dates after the database day go, on or before it stay', async () => {
    const d = detailOf(await api.create(item('I11', {
      precision: 'year', start: '2001', end: '2099',
      places: [FR('2001-02-28'), DE(dbToday), { kind: 'state', code: 'CA', visitedOn: '2099-01-01' }],
      cities: [listed('2099-06-01'), zqtown('2001-03-01')],
    })), 201);
    const p = detailOf(await api.patch(d.id, { precision: null, start: null, end: null }));
    expect(p.precision).toBeNull();
    expect(await datesOf(d.id)).toEqual({
      'country:FR:': '2001-02-28', 'country:DE:': dbToday, 'state:CA:': null, [LISTED_ROW]: null, [ZQTOWN_ROW]: '2001-03-01',
    });
  });
});

describe('TR1U-I12: a combined period and lists patch keeps its stated dates', () => {
  it('every stated date inside the new period is stored', async () => {
    const d = detailOf(await api.create(item('I12', { places: [FR('2026-03-10')], cities: [listed('2026-03-11')] })), 201);
    detailOf(await api.patch(d.id, {
      precision: 'day', start: '2026-05-01', end: '2026-05-09', places: [FR('2026-05-01'), DE('2026-05-09')], cities: [listed('2026-05-05')],
    }));
    expect(await datesOf(d.id)).toEqual({ 'country:FR:': '2026-05-01', 'country:DE:': '2026-05-09', [LISTED_ROW]: '2026-05-05' });
  });
});

describe('TR1U-I13: a stated date outside the stated period refuses the whole patch', () => {
  it('400 (the contract), the old period and every old date intact', async () => {
    const d = detailOf(await api.create(item('I13', { places: [FR('2026-03-10'), DE('2026-03-14')], cities: [listed('2026-03-12')] })), 201);
    const before = await rowsBut(d.id);
    refused(await api.patch(d.id, { precision: 'day', start: '2026-05-01', end: '2026-05-09', places: [FR('2026-05-01'), DE('2026-05-10')] }), 'places');
    refused(await api.patch(d.id, { precision: 'day', start: '2026-05-01', end: '2026-05-09', cities: [listed('2026-04-30')] }), 'cities');
    expect(await rowsBut(d.id)).toBe(before);
    expect(await datesOf(d.id)).toEqual({ 'country:FR:': '2026-03-10', 'country:DE:': '2026-03-14', [LISTED_ROW]: '2026-03-12' });
  });
});

describe('TR1U-I14: a stated date survives while an absent-key stale date is cleared', () => {
  it('in one patch: new period, place A stated inside, place B without the key and stored outside', async () => {
    const d = detailOf(await api.create(item('I14', { places: [FR('2026-03-10'), DE('2026-03-14')] })), 201);
    detailOf(await api.patch(d.id, { precision: 'day', start: '2026-05-01', end: '2026-05-09', places: [FR('2026-05-02'), DE()] }));
    expect(await datesOf(d.id)).toEqual({ 'country:FR:': '2026-05-02', 'country:DE:': null });
  });
});

describe('TR1U-I15: only a period patch clears', () => {
  it('rename, note, budget, memberIds, went, needsConfirm: false and a lists-only patch keep a stored out-of-range date and never fail', async () => {
    const d = detailOf(await api.create(item('I15', { places: [FR('2026-03-10')] })), 201);
    // A stored date outside the period, written past the store on purpose: no non-period patch may judge or clear it.
    await q(`UPDATE trip_places SET visited_on = '2026-06-01' WHERE trip_id = $1 AND place_code = 'FR'`, [d.id]);
    await q(`INSERT INTO trip_places (trip_id, place_kind, place_code, visited_on) VALUES ($1, 'country', 'DE', '2026-03-12')`, [d.id]);
    const keep = { 'country:FR:': '2026-06-01', 'country:DE:': '2026-03-12' };
    for (const body of [
      { name: 'ZQTR1U I15 renamed' }, { note: 'ZQTR1U note' }, { budget: '50' }, { budget: null }, { memberIds: [ann, bob] },
      { places: [FR(), DE()] }, { cities: [listed()] },
    ]) {
      const a = await api.patch(d.id, body);
      expect(a.status, `${JSON.stringify(body)} ${a.text}`).toBe(200);
      expect(await datesOf(d.id), JSON.stringify(body)).toMatchObject(keep);
    }
    await q(`UPDATE trips SET needs_confirm = TRUE WHERE id = $1`, [d.id]);
    expect((await api.patch(d.id, { needsConfirm: false })).status).toBe(200);
    expect(await datesOf(d.id)).toMatchObject(keep);
    expect((await api.patch(d.id, { went: true })).status).toBe(200);
    expect(await datesOf(d.id)).toMatchObject(keep);
  });
  it('restating the identical period clears nothing', async () => {
    const d = detailOf(await api.create(item('I15 same', { places: [FR('2026-03-10'), DE('2026-03-14')], cities: [listed('2026-03-12')] })), 201);
    const before = await rowsBut(d.id);
    detailOf(await api.patch(d.id, { precision: 'day', start: '2026-03-10', end: '2026-03-14' }));
    expect(await datesOf(d.id)).toEqual({ 'country:FR:': '2026-03-10', 'country:DE:': '2026-03-14', [LISTED_ROW]: '2026-03-12' });
    expect(await rowsBut(d.id)).toBe(before);
  });
});

describe('TR1U-I16: the wire format is text in any time zone', () => {
  for (const zone of ['Pacific/Kiritimati', 'America/Adak']) {
    it(`reads a stored 2026-03-12 back as that text with TZ=${zone}`, async () => {
      const saved = process.env.TZ;
      process.env.TZ = zone;
      try {
        const d = detailOf(await api.create(item(`I16 ${zone}`, { places: [FR('2026-03-12')], cities: [listed('2026-03-12')] })), 201);
        const again = detailOf(await api.detail(d.id));
        expect([again.places[0].visitedOn, again.cities[0].visitedOn]).toEqual(['2026-03-12', '2026-03-12']);
        expect(await api.detail(d.id).then((a) => a.text)).not.toMatch(/T00:00:00|2026-03-11|2026-03-13/);
        // The control: the same column read through node-pg's own DATE parsing is a Date object, which is why the store
        // never reads it that way.
        const raw = (await one(`SELECT visited_on FROM trip_places WHERE trip_id = $1 AND place_code = 'FR'`, [d.id])).visited_on;
        expect(raw instanceof Date).toBe(true);
      } finally {
        process.env.TZ = saved;
      }
    });
  }
  it('the map answer parses and carries the date as a tooltip label, with no new key', async () => {
    // Its own member, so no other case's item can be the one a fact is chosen from. France's label is the EARLIEST of its
    // supports (the place on the 12th, the listed city in France on the 11th); the unresolved town has no pin of its own
    // but dates its state.
    const cy = (await one(`INSERT INTO household_members (display_name, pin_color) VALUES ('ZQTR1U Cy', 'gold') RETURNING id`)).id as number;
    detailOf(await api.create(item('I16 map', { memberIds: [cy], places: [FR('2026-03-12'), DE()], cities: [zqtown('2026-03-13'), listed('2026-03-11')] })), 201);
    const r = await api.map();
    expect(r.status).toBe(200);
    const m = apiSuccessResponseSchema(TravelMapResponseSchema).parse(r.body).data;
    expect(r.text).not.toContain('visitedOn');
    const mine = m.facts.filter((f) => f.memberId === cy).map((f) => `${f.kind}:${f.code}:${f.label}`);
    expect(mine).toEqual(['country:DE:Mar 10 – Mar 14, 2026', 'country:FR:11 Mar 2026', 'state:CA:13 Mar 2026']);
    expect(m.cityFacts.filter((f) => f.memberId === cy).map((f) => `${f.name}:${f.label}`)).toEqual([`${LISTED.name}:11 Mar 2026`]);
  });
});

describe('TR1U-I17: the response order ignores dates', () => {
  it('places dated in reverse alphabetical order still come back in compareTripItemPlaces order', async () => {
    const d = detailOf(await api.create(item('I17', {
      places: [{ kind: 'country', code: 'IT', visitedOn: '2026-03-10' }, DE('2026-03-12'), FR('2026-03-11'), { kind: 'state', code: 'CA', visitedOn: '2026-03-10' }],
    })), 201);
    expect(d.places.map((p) => p.code)).toEqual(['DE', 'FR', 'IT', 'CA']);
    expect(detailOf(await api.detail(d.id)).places.map((p) => p.code)).toEqual(['DE', 'FR', 'IT', 'CA']);
  });
});

describe('TR1U-I18: money is untouched by date saves and auto-clears', () => {
  it('budget, lines and charges are byte-identical', async () => {
    const d = detailOf(await api.create(item('I18', { budget: '300', places: [FR('2026-03-10')], cities: [listed('2026-03-12')] })), 201);
    await q(`INSERT INTO accounts (id, name, type, track_transactions) VALUES ('zqtr1u_acct', 'ZQTR1U Card', 'credit', TRUE)`);
    const lineId = (await one(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, 'hotel', 'ZQTR1U Line', 120) RETURNING id`, [d.id])).id;
    const txId = (await one(
      `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category)
       VALUES ('zqtr1u-1', 'zqtr1u_acct', '2026-03-11', 40, 'ZQTR1U POS', 'ZQTR1U Goods', 'Travel') RETURNING id`)).id;
    await q('INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ($1, $2, $3)', [d.id, lineId, txId]);
    const money = async () => JSON.stringify((await q(`
      SELECT (SELECT budget::text FROM trips WHERE id = $1) AS budget,
             (SELECT json_agg(row_to_json(l) ORDER BY l.id) FROM trip_lines l WHERE l.trip_id = $1) AS lines,
             (SELECT json_agg(row_to_json(c) ORDER BY c.transaction_id) FROM trip_charges c WHERE c.trip_id = $1) AS charges`, [d.id])).rows);
    const figures = (t: TripDetail) => JSON.stringify([t.budget, t.estimate, t.actual, t.difference, t.chargeCount, t.lines, t.charges]);
    const before = await money();
    const shown = figures(detailOf(await api.detail(d.id)));
    detailOf(await api.patch(d.id, { places: [FR('2026-03-13')] }));
    detailOf(await api.patch(d.id, { cities: [listed(null)] }));
    detailOf(await api.patch(d.id, { start: '2026-03-14' }));
    expect(await datesOf(d.id)).toEqual({ 'country:FR:': null, [LISTED_ROW]: null });
    expect(await money()).toBe(before);
    expect(figures(detailOf(await api.detail(d.id)))).toBe(shown);
  });
});

describe('TR1U-I19: the store decides keep or clear with the one predicate', () => {
  const src = readFileSync(fileURLToPath(new URL('../../../../lib/tripsStore.ts', import.meta.url)), 'utf8');
  const body = (name: string) => {
    const at = src.indexOf(`function ${name}(`);
    expect(at, name).toBeGreaterThan(-1);
    return src.slice(at, src.indexOf('\n}\n', at));
  };
  it('the refusal and the clearing both call tripPlaceDateProblem, and neither compares dates itself', () => {
    for (const name of ['statedDateRefusal', 'clearStaleDates']) {
      expect(body(name)).toContain('tripPlaceDateProblem(');
      expect(body(name)).not.toMatch(/visited_on\s*[<>]|visitedOn\s*[<>]|CURRENT_DATE/);
    }
  });
  it('today is read through pgToday on the write path, and no JavaScript clock appears in the store', () => {
    expect(body('createTrip')).toContain('await pgToday(client)');
    expect(body('patchTripIn')).toContain('await pgToday(client)');
    expect(src).not.toContain(['new', 'Date('].join(' '));
    expect(src).not.toContain(['Date', 'now('].join('.'));
  });
});
