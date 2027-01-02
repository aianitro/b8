// TR1av — a place's visit as one day or a date range, through the real trips handlers, the stores and Postgres
// (plan/tasks/TR1av-place-visit-range/SPEC.md R1 to R5, R12, R14; TR1AV-I1 to TR1AV-I20): every place kind takes an end
// day, an end the request states outside the item's period (or after the database's day on an undated item), before its
// start or without one is refused with nothing written, an absent end is kept only while the start is unchanged, `null`
// clears it, an end equal to the start is stored as a single day, a period edit clears the WHOLE range (both columns) when
// either end falls outside, the wire format is text in any time zone, the response order ignores ranges, and no money moves.
//
// THE NETWORK IS A TRAP. A typed town that the bundled list does not hold goes to the geocoder; `fetch` is replaced before
// any case runs, the geocoder's address answers "nothing found" (the town saves unresolved) and any other address throws.
//
// NO WALL CLOCK. Days are literals far from today (2001 for the past, 2099 for the future); where a case needs "today" it
// reads Postgres's `CURRENT_DATE`, the day the store judges on, and derives neighbouring days in SQL.
//
// TIER 2, collected by `vitest.integration.config.mts`, on the scratch database `b8_tr1av_throwaway`. Auth from
// `./travelTestKit.ts`, never `resetAuth`.
//
// EVERYTHING IS FABRICATED: items and members `ZQTR1AV …`, typed towns `Zqtown`, `Zqville`, account `zqtr1av_acct`, small
// round figures, no currency sign. The one bundled-list city is picked by its parent, never by name.
//
// EVIDENCE HOOK. With `TR1AV_EVIDENCE=<directory>` set, a few cases also write the bodies the spec's evidence bundle asks for
// (a detail body, a map body, the R5 before/after pairs, the refusal messages) as JSON files there. Off by default.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { TripDetailSchema, type TripDetail } from '@b8/contracts/trips';
import { TravelMapResponseSchema } from '@b8/contracts/travel';
import { TripCityOnListResponseSchema } from '@b8/contracts/travelCities';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import { CITY_LIST } from '@/lib/places/cityList';
import { bearer, ORIGIN } from '../auth/secondUserTestKit';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from './travelTestKit';
import * as tripsRoute from './route';
import * as tripRoute from './[id]/route';
import * as cityListRoute from './[id]/city-list/route';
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
  cityList: (id: number, body: unknown) => call(cityListRoute.PATCH, 'PATCH', `/api/v1/trips/${id}/city-list`, { id: String(id) }, body),
  map: () => call(mapRoute.GET, 'GET', '/api/v1/travel/map', {}, undefined, auth.read.bearer),
};
const detailOf = (a: Answer, status = 200): TripDetail => {
  expect(a.status, a.text).toBe(status);
  return apiSuccessResponseSchema(TripDetailSchema).parse(a.body).data;
};
const messages: string[] = [];
const refused = (a: Answer, field: 'places' | 'cities') => {
  expect(a.status, a.text).toBe(400);
  expect(a.body.error?.code).toBe('INVALID_INPUT');
  expect(a.body.error?.message ?? '').toContain(field);
  // Never a date or a place name.
  expect(a.body.error?.message ?? '').not.toMatch(/[0-9]{4}-[0-9]{2}|Zq|France|Japan|Germany|California/);
  messages.push(a.body.error?.message ?? '');
};
const evidence = (name: string, value: unknown) => {
  const dir = process.env.TR1AV_EVIDENCE;
  if (dir === undefined || dir === '') return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${name}.json`), `${JSON.stringify(value, null, 2)}\n`);
};

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
let ann: number;
let bob: number;
const LISTED = CITY_LIST.find((c) => c.parentKind === 'country' && c.code === 'FR');
if (LISTED === undefined) throw new Error('the bundled list has no city in France');
const LISTED_ROW = `city:country:FR:${LISTED.name}`;

/** The stored ranges of an item, `kind:code:name` (a city as `city:parent:code:name`) to `start|end` (both as text, '' for NULL). */
async function rangesOf(tripId: number): Promise<Record<string, string>> {
  const r = await q(
    `SELECT place_kind, place_code, place_name, parent_kind, visited_on::text AS s, visited_until::text AS u FROM trip_places WHERE trip_id = $1`, [tripId]);
  return Object.fromEntries(r.rows.map((x) => [
    x.place_kind === 'city' ? `city:${x.parent_kind}:${x.place_code}:${x.place_name}` : `${x.place_kind}:${x.place_code}:${x.place_name ?? ''}`,
    `${x.s ?? ''}|${x.u ?? ''}`,
  ]));
}
/** Every column of an item's place rows except the two dates, its trip row and its members, as one text. */
async function rowsBut(tripId: number): Promise<string> {
  const r = await q(`
    SELECT (SELECT row_to_json(t) FROM (SELECT id, name, note, precision, start_text, end_text, budget, went, needs_confirm FROM trips WHERE id = $1) t) AS trip,
           (SELECT json_agg(json_build_object('k', place_kind, 'c', place_code, 'n', place_name, 'p', parent_kind, 'lat', lat, 'lon', lon, 's', geo_source, 'key', city_key, 'l', on_list)
                            ORDER BY place_kind, place_code, place_name) FROM trip_places WHERE trip_id = $1) AS places,
           (SELECT json_agg(member_id ORDER BY member_id) FROM trip_members WHERE trip_id = $1) AS members`, [tripId]);
  return JSON.stringify(r.rows[0]);
}
/** The same for the place rows only, minus the period, for a patch that changes the period on purpose. */
async function placeRowsBut(tripId: number): Promise<string> {
  const r = await q(`
    SELECT json_agg(json_build_object('k', place_kind, 'c', place_code, 'n', place_name, 'p', parent_kind, 'lat', lat, 'lon', lon, 's', geo_source, 'key', city_key, 'l', on_list)
                    ORDER BY place_kind, place_code, place_name) AS places,
           (SELECT json_agg(member_id ORDER BY member_id) FROM trip_members WHERE trip_id = $1) AS members
      FROM trip_places WHERE trip_id = $1`, [tripId]);
  return JSON.stringify(r.rows[0]);
}

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id = 'zqtr1av_acct')`);
  await q(`DELETE FROM transactions WHERE account_id = 'zqtr1av_acct'`);
  await q(`DELETE FROM accounts WHERE id = 'zqtr1av_acct'`);
  await q(`DELETE FROM trips WHERE name LIKE 'ZQTR1AV%'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQTR1AV %'`);
  await q(`DELETE FROM geocode_cache WHERE name_key LIKE 'zq%'`);
}

beforeAll(async () => {
  auth = await conversionAuth('zqtr1av ranges');
  await clearWorld();
  const member = async (name: string, color: string) =>
    (await one('INSERT INTO household_members (display_name, pin_color) VALUES ($1, $2) RETURNING id', [name, color])).id as number;
  ann = await member('ZQTR1AV Ann', 'teal');
  bob = await member('ZQTR1AV Bob', 'gold');
}, 60_000);
afterAll(async () => {
  evidence('refusal-messages', [...new Set(messages)]);
  await clearWorld();
  await releaseConversionAuth(auth);
  vi.unstubAllGlobals();
});

/** A day item from 10 to 20 March 2026 unless `extra` says otherwise. */
const item = (name: string, extra: Record<string, unknown> = {}) => ({
  name: `ZQTR1AV ${name}`, precision: 'day', start: '2026-03-10', end: '2026-03-20', memberIds: [ann], ...extra,
});
/** A catalog place with the keys given (absent keys absent). */
const place = (kind: string, code: string, on?: string | null, until?: string | null) => ({
  kind, code, ...(on === undefined ? {} : { visitedOn: on }), ...(until === undefined ? {} : { visitedUntil: until }),
});
const FR = (on?: string | null, until?: string | null) => place('country', 'FR', on, until);
const DE = (on?: string | null, until?: string | null) => place('country', 'DE', on, until);
const listed = (on?: string | null, until?: string | null) => ({
  listKey: LISTED.key, ...(on === undefined ? {} : { visitedOn: on }), ...(until === undefined ? {} : { visitedUntil: until }),
});
const zqtown = (on?: string | null, until?: string | null) => ({
  parentKind: 'state', code: 'CA', name: 'Zqtown', ...(on === undefined ? {} : { visitedOn: on }), ...(until === undefined ? {} : { visitedUntil: until }),
});

// ─── The cases ─────────────────────────────────────────────────────────────────────────────────

describe('TR1AV-I1: a range on every place kind', () => {
  it('stores and returns the range on a country, state, park, territory, typed place and a bundled-list city', async () => {
    const d = detailOf(await api.create(item('I1', {
      places: [
        FR('2026-03-10', '2026-03-12'), place('state', 'CA', '2026-03-11', '2026-03-13'), place('park', 'yose', '2026-03-12', '2026-03-14'),
        place('territory', 'AS', '2026-03-13', '2026-03-15'), { kind: 'country', code: 'JP', name: 'Zqville', visitedOn: '2026-03-14', visitedUntil: '2026-03-20' },
        DE('2026-03-15'),
      ],
      cities: [listed('2026-03-12', '2026-03-16')],
    })), 201);
    expect(d.places.map((p) => [p.kind, p.code, p.name ?? '', p.visitedOn, p.visitedUntil])).toEqual([
      ['country', 'DE', '', '2026-03-15', null], ['country', 'FR', '', '2026-03-10', '2026-03-12'], ['country', 'JP', 'Zqville', '2026-03-14', '2026-03-20'],
      ['state', 'CA', '', '2026-03-11', '2026-03-13'], ['park', 'yose', '', '2026-03-12', '2026-03-14'], ['territory', 'AS', '', '2026-03-13', '2026-03-15'],
    ]);
    expect(d.cities).toEqual([{ name: LISTED.name, parentKind: 'country', code: 'FR', source: 'list', visitedOn: '2026-03-12', visitedUntil: '2026-03-16', onList: true }]);
    expect(await rangesOf(d.id)).toEqual({
      'country:FR:': '2026-03-10|2026-03-12', 'state:CA:': '2026-03-11|2026-03-13', 'park:yose:': '2026-03-12|2026-03-14',
      'territory:AS:': '2026-03-13|2026-03-15', 'country:JP:Zqville': '2026-03-14|2026-03-20', 'country:DE:': '2026-03-15|', [LISTED_ROW]: '2026-03-12|2026-03-16',
    });
  });
  it('a typed unlisted town takes a range too (saved unresolved)', async () => {
    const d = detailOf(await api.create(item('I1 typed', { cities: [zqtown('2026-03-13', '2026-03-19')] })), 201);
    expect(d.cities).toEqual([{ name: 'Zqtown', parentKind: 'state', code: 'CA', source: 'unresolved', visitedOn: '2026-03-13', visitedUntil: '2026-03-19', onList: true }]);
  });
  it('every place and city of every item body carries visitedUntil (the list read included)', async () => {
    const r = await api.list('past');
    expect(r.status).toBe(200);
    const trips = (r.body.data as { trips: { name: string; places: object[]; cities: object[] }[] }).trips.filter((t) => t.name.startsWith('ZQTR1AV I1'));
    expect(trips.length).toBe(2);
    for (const t of trips) for (const e of [...t.places, ...t.cities]) expect('visitedUntil' in e).toBe(true);
  });
});

describe('TR1AV-I2: an end outside a dated period is refused', () => {
  it('day period on create: start before, end after, both outside', async () => {
    refused(await api.create(item('I2', { places: [FR('2026-03-09', '2026-03-12')] })), 'places');
    refused(await api.create(item('I2', { places: [FR('2026-03-12', '2026-03-21')] })), 'places');
    refused(await api.create(item('I2', { places: [FR('2026-03-09', '2026-03-21')] })), 'places');
    refused(await api.create(item('I2', { cities: [listed('2026-03-12', '2026-03-21')] })), 'cities');
  });
  it('month and year periods on create: the day after the last unit is refused, the last day kept', async () => {
    const month = { precision: 'month', start: '2026-03', end: '2026-03' };
    refused(await api.create(item('I2 m', { ...month, places: [FR('2026-03-30', '2026-04-01')] })), 'places');
    detailOf(await api.create(item('I2 m', { ...month, places: [FR('2026-03-30', '2026-03-31')] })), 201);
    const year = { precision: 'year', start: '2026', end: '2026' };
    refused(await api.create(item('I2 y', { ...year, places: [FR('2026-12-30', '2027-01-01')] })), 'places');
    detailOf(await api.create(item('I2 y', { ...year, places: [FR('2026-12-30', '2026-12-31')] })), 201);
  });
  it('on patch, against the stored period and against a merged period (only end restated)', async () => {
    const d = detailOf(await api.create(item('I2 p', { places: [FR('2026-03-12')] })), 201);
    refused(await api.patch(d.id, { places: [FR('2026-03-12', '2026-03-21')] }), 'places');
    refused(await api.patch(d.id, { cities: [listed('2026-03-12', '2026-03-25')] }), 'cities');
    refused(await api.patch(d.id, { end: '2026-03-14', places: [FR('2026-03-12', '2026-03-15')] }), 'places');
    refused(await api.patch(d.id, { precision: 'month', start: '2026-03', end: '2026-03', places: [FR('2026-03-12', '2026-04-01')] }), 'places');
    expect(await rangesOf(d.id)).toEqual({ 'country:FR:': '2026-03-12|' });
    expect(detailOf(await api.patch(d.id, { end: '2026-03-14', places: [FR('2026-03-12', '2026-03-14')] })).places).toEqual([
      { kind: 'country', code: 'FR', visitedOn: '2026-03-12', visitedUntil: '2026-03-14' },
    ]);
  });
});

describe('TR1AV-I3: an undated item takes no end after today', () => {
  it('2001 accepted, an end in 2099 refused', async () => {
    const undated = { precision: null, start: null, end: null };
    const d = detailOf(await api.create(item('I3', { ...undated, places: [FR('2001-05-04', '2001-05-08')] })), 201);
    expect(d.places[0].visitedUntil).toBe('2001-05-08');
    refused(await api.create(item('I3 no', { ...undated, places: [FR('2001-05-04', '2099-01-05')] })), 'places');
    refused(await api.patch(d.id, { places: [FR('2001-05-04', '2099-01-05')] }), 'places');
    expect(await rangesOf(d.id)).toEqual({ 'country:FR:': '2001-05-04|2001-05-08' });
  });
  it('an end on today is accepted and tomorrow refused, today read from Postgres', async () => {
    const { today, tomorrow, before } = await one(`SELECT CURRENT_DATE::text AS today, (CURRENT_DATE + 1)::text AS tomorrow, (CURRENT_DATE - 3)::text AS before`);
    const undated = { precision: null, start: null, end: null };
    detailOf(await api.create(item('I3 today', { ...undated, places: [FR(before, today)] })), 201);
    refused(await api.create(item('I3 tomorrow', { ...undated, places: [FR(before, tomorrow)] })), 'places');
  });
});

describe('TR1AV-I4: an end before its start, or with no start, is refused', () => {
  it('on create and on patch', async () => {
    refused(await api.create(item('I4', { places: [FR('2026-03-15', '2026-03-12')] })), 'places');
    const d = detailOf(await api.create(item('I4 p', { places: [FR('2026-03-15')], cities: [listed('2026-03-15')] })), 201);
    refused(await api.patch(d.id, { places: [FR('2026-03-15', '2026-03-12')] }), 'places');
    refused(await api.patch(d.id, { cities: [listed('2026-03-15', '2026-03-11')] }), 'cities');
  });
  it('an end stated alone is judged against the STORED start', async () => {
    const d = detailOf(await api.create(item('I4 stored', { places: [FR('2026-03-15')], cities: [listed('2026-03-15')] })), 201);
    refused(await api.patch(d.id, { places: [{ kind: 'country', code: 'FR', visitedUntil: '2026-03-12' }] }), 'places');
    refused(await api.patch(d.id, { cities: [{ listKey: LISTED.key, visitedUntil: '2026-03-14' }] }), 'cities');
    expect(detailOf(await api.patch(d.id, { places: [{ kind: 'country', code: 'FR', visitedUntil: '2026-03-18' }] })).places[0]).toEqual(
      { kind: 'country', code: 'FR', visitedOn: '2026-03-15', visitedUntil: '2026-03-18' });
  });
  it('a text end with visitedOn: null, or with no stored start and none stated, is refused', async () => {
    refused(await api.create(item('I4 null', { places: [FR(null, '2026-03-15')] })), 'places');
    refused(await api.create(item('I4 none', { places: [{ kind: 'country', code: 'FR', visitedUntil: '2026-03-15' }] })), 'places');
    const d = detailOf(await api.create(item('I4 none p', { places: [FR()] })), 201);
    refused(await api.patch(d.id, { places: [{ kind: 'country', code: 'FR', visitedUntil: '2026-03-15' }] }), 'places');
    refused(await api.patch(d.id, { places: [FR(null, '2026-03-15')] }), 'places');
    expect(await rangesOf(d.id)).toEqual({ 'country:FR:': '|' });
  });
});

describe('TR1AV-I5: shape refusals', () => {
  const BAD: unknown[] = ['2025-02-29', '2026-02-30', '2026-3-15', '2026-03', '2026', '2026-03-15T00:00:00Z', ' 2026-03-15', '', 20260315, true];
  it.each(BAD.map((d) => [JSON.stringify(d), d] as const))('the end %s is a 400 on create, nothing stored', async (_l, bad) => {
    const a = await api.create(item('I5', { places: [{ kind: 'country', code: 'FR', visitedOn: '2026-03-12', visitedUntil: bad }] }));
    expect(a.status, JSON.stringify(bad)).toBe(400);
    expect(a.body.error?.code).toBe('INVALID_INPUT');
    expect(Number((await one(`SELECT count(*) AS n FROM trips WHERE name = 'ZQTR1AV I5'`)).n)).toBe(0);
  });
  it('and on patch, in both lists', async () => {
    const d = detailOf(await api.create(item('I5 p', { places: [FR('2026-03-12')] })), 201);
    for (const bad of BAD) {
      expect((await api.patch(d.id, { places: [{ kind: 'country', code: 'FR', visitedOn: '2026-03-12', visitedUntil: bad }] })).status, JSON.stringify(bad)).toBe(400);
      expect((await api.patch(d.id, { cities: [{ listKey: LISTED.key, visitedOn: '2026-03-12', visitedUntil: bad }] })).status, JSON.stringify(bad)).toBe(400);
    }
    expect(await rangesOf(d.id)).toEqual({ 'country:FR:': '2026-03-12|' });
  });
});

describe('TR1AV-I6: an end equal to the start is stored as a single day', () => {
  it('create and patch answer visitedUntil null and the column is NULL', async () => {
    const d = detailOf(await api.create(item('I6', { places: [FR('2026-03-12', '2026-03-12')], cities: [listed('2026-03-13', '2026-03-13')] })), 201);
    expect([d.places[0].visitedUntil, d.cities[0].visitedUntil]).toEqual([null, null]);
    expect(await rangesOf(d.id)).toEqual({ 'country:FR:': '2026-03-12|', [LISTED_ROW]: '2026-03-13|' });
    const p = detailOf(await api.patch(d.id, { places: [FR('2026-03-14', '2026-03-14')] }));
    expect(p.places[0]).toEqual({ kind: 'country', code: 'FR', visitedOn: '2026-03-14', visitedUntil: null });
  });
  it('an end stated alone equal to the stored start is a single day too', async () => {
    const d = detailOf(await api.create(item('I6 alone', { places: [FR('2026-03-12', '2026-03-15')] })), 201);
    detailOf(await api.patch(d.id, { places: [{ kind: 'country', code: 'FR', visitedUntil: '2026-03-12' }] }));
    expect(await rangesOf(d.id)).toEqual({ 'country:FR:': '2026-03-12|' });
  });
});

describe('TR1AV-I7: an absent end is kept while the start is unchanged', () => {
  it('neither key, or visitedOn stated equal: the range stays (places and cities)', async () => {
    const d = detailOf(await api.create(item('I7', { places: [FR('2026-03-12', '2026-03-15')], cities: [listed('2026-03-13', '2026-03-16')] })), 201);
    detailOf(await api.patch(d.id, { places: [FR(), DE()], cities: [listed()] }));
    expect(await rangesOf(d.id)).toEqual({ 'country:FR:': '2026-03-12|2026-03-15', 'country:DE:': '|', [LISTED_ROW]: '2026-03-13|2026-03-16' });
    detailOf(await api.patch(d.id, { places: [FR('2026-03-12'), DE()], cities: [listed('2026-03-13')] }));
    expect(await rangesOf(d.id)).toEqual({ 'country:FR:': '2026-03-12|2026-03-15', 'country:DE:': '|', [LISTED_ROW]: '2026-03-13|2026-03-16' });
  });
  it('the keep follows identity: a typed place spelled in another case keeps its end; Illinois and Israel never swap', async () => {
    const d = detailOf(await api.create(item('I7 id', {
      places: [{ kind: 'country', code: 'JP', name: 'Zqville', visitedOn: '2026-03-12', visitedUntil: '2026-03-14' }, place('state', 'IL', '2026-03-15', '2026-03-17'), place('country', 'IL')],
    })), 201);
    detailOf(await api.patch(d.id, { places: [{ kind: 'country', code: 'JP', name: 'zqville' }, place('state', 'IL'), place('country', 'IL')] }));
    const r = await rangesOf(d.id);
    expect([r['state:IL:'], r['country:IL:']]).toEqual(['2026-03-15|2026-03-17', '|']);
    expect(Object.entries(r).find(([k]) => k.startsWith('country:JP:'))?.[1]).toBe('2026-03-12|2026-03-14');
  });
});

describe('TR1AV-I8: a start moved with the end absent drops the end; visitedOn: null clears both', () => {
  it('a different start and no end: end NULL, never a stale end and never a 500', async () => {
    const d = detailOf(await api.create(item('I8', { places: [FR('2026-03-12', '2026-03-15'), DE('2026-03-12', '2026-03-15')], cities: [listed('2026-03-12', '2026-03-15')] })), 201);
    // Past the old end (a stale end would be a CHECK violation) and before it (a stale end would be a range nobody asked for).
    detailOf(await api.patch(d.id, { places: [FR('2026-03-18'), DE('2026-03-11')], cities: [listed('2026-03-16')] }));
    expect(await rangesOf(d.id)).toEqual({ 'country:FR:': '2026-03-18|', 'country:DE:': '2026-03-11|', [LISTED_ROW]: '2026-03-16|' });
  });
  it('visitedOn: null with the end absent clears both', async () => {
    const d = detailOf(await api.create(item('I8 null', { places: [FR('2026-03-12', '2026-03-15')], cities: [zqtown('2026-03-12', '2026-03-15')] })), 201);
    detailOf(await api.patch(d.id, { places: [FR(null)], cities: [zqtown(null)] }));
    expect(await rangesOf(d.id)).toEqual({ 'country:FR:': '|', 'city:state:CA:Zqtown': '|' });
  });
});

describe('TR1AV-I9: visitedUntil: null clears the end only', () => {
  it('with the start stated or kept, the start untouched', async () => {
    const d = detailOf(await api.create(item('I9', { places: [FR('2026-03-12', '2026-03-15'), DE('2026-03-13', '2026-03-16')], cities: [listed('2026-03-12', '2026-03-15')] })), 201);
    detailOf(await api.patch(d.id, { places: [FR('2026-03-12', null), { kind: 'country', code: 'DE', visitedUntil: null }], cities: [{ listKey: LISTED.key, visitedUntil: null }] }));
    expect(await rangesOf(d.id)).toEqual({ 'country:FR:': '2026-03-12|', 'country:DE:': '2026-03-13|', [LISTED_ROW]: '2026-03-12|' });
  });
});

describe('TR1AV-I10: a refused request writes nothing', () => {
  it('a create with one good range and one bad end leaves no item', async () => {
    refused(await api.create(item('I10 gone', { places: [FR('2026-03-12', '2026-03-15'), DE('2026-03-12', '2026-03-25')] })), 'places');
    expect(Number((await one(`SELECT count(*) AS n FROM trips WHERE name = 'ZQTR1AV I10 gone'`)).n)).toBe(0);
  });
  it('a patch restating a period AND stating an out-of-period end is 400: old period and every old range intact', async () => {
    const d = detailOf(await api.create(item('I10', { places: [FR('2026-03-10', '2026-03-12'), DE('2026-03-18', '2026-03-20')], cities: [listed('2026-03-12', '2026-03-14')] })), 201);
    const before = await rowsBut(d.id);
    const ranges = await rangesOf(d.id);
    // The new period would have cleared DE's range; the refusal comes first, so nothing clears.
    refused(await api.patch(d.id, { precision: 'day', start: '2026-03-10', end: '2026-03-15', places: [FR('2026-03-10', '2026-03-16'), DE()] }), 'places');
    refused(await api.patch(d.id, { end: '2026-03-15', cities: [listed('2026-03-12', '2026-03-17')] }), 'cities');
    expect(await rowsBut(d.id)).toBe(before);
    expect(await rangesOf(d.id)).toEqual(ranges);
  });
});

describe('TR1AV-I11: a period moved away clears WHOLE ranges', () => {
  it('month period: start-inside/end-outside and start-outside/end-inside both clear whole; boundary ranges stay; rows unchanged', async () => {
    const other = detailOf(await api.create(item('I11 other', { precision: 'month', start: '2026-02', end: '2026-05', places: [FR('2026-02-25', '2026-03-05')] })), 201);
    const d = detailOf(await api.create(item('I11', {
      precision: 'month', start: '2026-02', end: '2026-05', memberIds: [ann, bob],
      places: [
        FR('2026-03-10', '2026-03-20'), // inside the new period: kept
        DE('2026-04-25', '2026-05-05'), // start inside, end outside: cleared whole
        place('country', 'IT', '2026-02-25', '2026-03-05'), // start outside, end inside: cleared whole
        place('country', 'ES', '2026-03-01', '2026-04-30'), // first and last day of the new period: kept
        place('country', 'PT', '2026-05-10'), // a single day outside: cleared
      ],
      cities: [listed('2026-03-15', '2026-03-16'), zqtown('2026-04-29', '2026-05-02')],
    })), 201);
    const rowsBefore = await placeRowsBut(d.id);
    const before = await rangesOf(d.id);
    const moved = await api.patch(d.id, { precision: 'month', start: '2026-03', end: '2026-04' });
    const after = detailOf(moved);
    expect(await rangesOf(d.id)).toEqual({
      'country:FR:': '2026-03-10|2026-03-20', 'country:DE:': '|', 'country:IT:': '|', 'country:ES:': '2026-03-01|2026-04-30', 'country:PT:': '|',
      [LISTED_ROW]: '2026-03-15|2026-03-16', 'city:state:CA:Zqtown': '|',
    });
    expect(await placeRowsBut(d.id)).toBe(rowsBefore);
    expect(await rangesOf(other.id)).toEqual({ 'country:FR:': '2026-02-25|2026-03-05' });
    evidence('r5-month-before', before);
    evidence('r5-month-patch', { precision: 'month', start: '2026-03', end: '2026-04' });
    evidence('r5-month-response', { places: after.places, cities: after.cities });
  });
  it('a year period keeps a range on its first and last day, and clears one past its end', async () => {
    const d = detailOf(await api.create(item('I11 y', { precision: 'year', start: '2026', end: '2028', places: [FR('2026-01-01', '2027-12-31'), DE('2027-12-30', '2028-01-02')] })), 201);
    detailOf(await api.patch(d.id, { end: '2027' }));
    expect(await rangesOf(d.id)).toEqual({ 'country:FR:': '2026-01-01|2027-12-31', 'country:DE:': '|' });
  });
});

describe('TR1AV-I12: making an item undated', () => {
  it('clears a range ending after today whole, keeps ranges ending today or before', async () => {
    const t = await one(`SELECT (CURRENT_DATE - 20)::text AS a, (CURRENT_DATE - 10)::text AS b, (CURRENT_DATE - 2)::text AS c,
                                CURRENT_DATE::text AS today, (CURRENT_DATE + 3)::text AS after, (CURRENT_DATE + 20)::text AS z`);
    const d = detailOf(await api.create(item('I12', {
      start: t.a, end: t.z, places: [FR(t.b, t.c), DE(t.c, t.today), place('country', 'IT', t.c, t.after)], cities: [listed(t.today, t.after)],
    })), 201);
    const before = await rangesOf(d.id);
    const after = detailOf(await api.patch(d.id, { precision: null, start: null, end: null }));
    expect(await rangesOf(d.id)).toEqual({
      'country:FR:': `${t.b}|${t.c}`, 'country:DE:': `${t.c}|${t.today}`, 'country:IT:': '|', [LISTED_ROW]: '|',
    });
    evidence('r5-undated-before', before);
    evidence('r5-undated-response', { places: after.places, cities: after.cities });
  });
});

describe('TR1AV-I13: only a period patch clears', () => {
  it('rename, note, budget, memberIds, went, needsConfirm: false and lists-only patches keep a stored out-of-range range and never fail', async () => {
    const d = detailOf(await api.create(item('I13', { places: [FR('2026-03-12', '2026-03-14')] })), 201);
    // A stored range outside the period, written past the store on purpose: no non-period patch may judge or clear it.
    await q(`UPDATE trip_places SET visited_on = '2026-06-01', visited_until = '2026-06-05' WHERE trip_id = $1 AND place_code = 'FR'`, [d.id]);
    await q(`INSERT INTO trip_places (trip_id, place_kind, place_code, visited_on, visited_until) VALUES ($1, 'country', 'DE', '2026-03-12', '2026-03-25')`, [d.id]);
    const keep = { 'country:FR:': '2026-06-01|2026-06-05', 'country:DE:': '2026-03-12|2026-03-25' };
    for (const body of [
      { name: 'ZQTR1AV I13 renamed' }, { note: 'ZQTR1AV note' }, { budget: '5' }, { budget: null }, { memberIds: [ann, bob] },
      { places: [FR(), DE()] }, { cities: [listed()] },
    ]) {
      const a = await api.patch(d.id, body);
      expect(a.status, `${JSON.stringify(body)} ${a.text}`).toBe(200);
      expect(await rangesOf(d.id), JSON.stringify(body)).toMatchObject(keep);
    }
    await q(`UPDATE trips SET needs_confirm = TRUE WHERE id = $1`, [d.id]);
    expect((await api.patch(d.id, { needsConfirm: false })).status).toBe(200);
    expect((await api.patch(d.id, { went: true })).status).toBe(200);
    expect(await rangesOf(d.id)).toMatchObject(keep);
  });
  it('restating the identical period clears nothing', async () => {
    const d = detailOf(await api.create(item('I13 same', { places: [FR('2026-03-10', '2026-03-20')], cities: [listed('2026-03-12', '2026-03-14')] })), 201);
    const before = await rowsBut(d.id);
    const ranges = await rangesOf(d.id);
    detailOf(await api.patch(d.id, { precision: 'day', start: '2026-03-10', end: '2026-03-20' }));
    expect(await rangesOf(d.id)).toEqual(ranges);
    expect(await rowsBut(d.id)).toBe(before);
  });
});

describe('TR1AV-I14: a combined period and list patch', () => {
  it('a stated range inside the new period is kept while an absent-key stored range outside it is cleared', async () => {
    const d = detailOf(await api.create(item('I14', { places: [FR('2026-03-10', '2026-03-12'), DE('2026-03-15', '2026-03-19')] })), 201);
    detailOf(await api.patch(d.id, { precision: 'day', start: '2026-03-10', end: '2026-03-16', places: [FR('2026-03-11', '2026-03-16'), DE()] }));
    expect(await rangesOf(d.id)).toEqual({ 'country:FR:': '2026-03-11|2026-03-16', 'country:DE:': '|' });
  });
});

describe('TR1AV-I15: the two lists are independent', () => {
  it('a places patch leaves every city range; a cities patch leaves every place range', async () => {
    const d = detailOf(await api.create(item('I15', { places: [FR('2026-03-10', '2026-03-12')], cities: [listed('2026-03-12', '2026-03-14'), zqtown('2026-03-13', '2026-03-15')] })), 201);
    detailOf(await api.patch(d.id, { places: [FR('2026-03-11', '2026-03-13'), DE('2026-03-12', '2026-03-19')] }));
    expect(await rangesOf(d.id)).toMatchObject({ [LISTED_ROW]: '2026-03-12|2026-03-14', 'city:state:CA:Zqtown': '2026-03-13|2026-03-15' });
    detailOf(await api.patch(d.id, { cities: [listed('2026-03-15', '2026-03-17')] }));
    expect(await rangesOf(d.id)).toEqual({ 'country:FR:': '2026-03-11|2026-03-13', 'country:DE:': '2026-03-12|2026-03-19', [LISTED_ROW]: '2026-03-15|2026-03-17' });
  });
});

describe('TR1AV-I16: a removed place takes its range with it', () => {
  it('places: [] then the same place with no keys brings no start and no end back; likewise a city', async () => {
    const d = detailOf(await api.create(item('I16', { places: [FR('2026-03-10', '2026-03-12')], cities: [listed('2026-03-12', '2026-03-14')] })), 201);
    detailOf(await api.patch(d.id, { places: [] }));
    expect(detailOf(await api.patch(d.id, { places: [FR()] })).places).toEqual([{ kind: 'country', code: 'FR', visitedOn: null, visitedUntil: null }]);
    detailOf(await api.patch(d.id, { cities: [] }));
    const c = detailOf(await api.patch(d.id, { cities: [listed()] })).cities[0];
    expect([c.visitedOn, c.visitedUntil]).toEqual([null, null]);
  });
});

describe('TR1AV-I17: the wire format is text in any time zone, in every reply shape', () => {
  it(`reads a stored range back as its text (TZ=${process.env.TZ ?? 'unset'}): create, patch, detail, list, city-list and map`, async () => {
    const cy = (await one(`INSERT INTO household_members (display_name, pin_color) VALUES ('ZQTR1AV Cy ${process.env.TZ ?? 'x'}', 'gold') RETURNING id`)).id as number;
    const created = await api.create(item(`I17 ${process.env.TZ ?? ''}`, { memberIds: [cy], places: [FR('2026-03-12', '2026-03-15')], cities: [listed('2026-03-12', '2026-03-16')] }));
    const d = detailOf(created, 201);
    expect([d.places[0].visitedOn, d.places[0].visitedUntil, d.cities[0].visitedUntil]).toEqual(['2026-03-12', '2026-03-15', '2026-03-16']);
    const patched = await api.patch(d.id, { places: [FR('2026-03-12', '2026-03-17')] });
    expect(detailOf(patched).places[0].visitedUntil).toBe('2026-03-17');
    const again = await api.detail(d.id);
    expect(detailOf(again).cities[0].visitedUntil).toBe('2026-03-16');
    const list = await api.list('past');
    const mine = (list.body.data as { trips: { id: number; places: { visitedUntil?: unknown }[]; cities: { visitedUntil?: unknown }[] }[] }).trips.find((t) => t.id === d.id);
    expect([mine?.places[0].visitedUntil, mine?.cities[0].visitedUntil]).toEqual(['2026-03-17', '2026-03-16']);
    const toggled = await api.cityList(d.id, { parentKind: 'country', code: 'FR', name: LISTED.name, onList: false });
    expect(toggled.status, toggled.text).toBe(200);
    const city = apiSuccessResponseSchema(TripCityOnListResponseSchema).parse(toggled.body).data.city;
    expect([city.visitedOn, city.visitedUntil]).toEqual(['2026-03-12', '2026-03-16']);
    // The exact texts above prove no day moved; no reply carries a timestamp either.
    for (const a of [created, patched, again, list, toggled]) expect(a.text).not.toMatch(/T[0-9]{2}:[0-9]{2}:[0-9]{2}/);
    const map = await api.map();
    const m = apiSuccessResponseSchema(TravelMapResponseSchema).parse(map.body).data;
    expect(map.text).not.toContain('visitedUntil');
    expect(m.facts.filter((f) => f.memberId === cy).map((f) => f.label)).toEqual(['12–17 Mar 2026']);
    expect(m.cityFacts.filter((f) => f.memberId === cy).map((f) => f.label)).toEqual(['12–16 Mar 2026']);
    // The control: the same column read through node-pg's own DATE parsing is a Date object, which is why the store never does.
    const raw = (await one(`SELECT visited_until FROM trip_places WHERE trip_id = $1 AND place_code = 'FR' AND place_kind = 'country'`, [d.id])).visited_until;
    expect(raw instanceof Date).toBe(true);
  });
});

describe('TR1AV-I18: the response order ignores ranges', () => {
  it('places with ranges in reverse alphabetical order still come back in compareTripItemPlaces order', async () => {
    const d = detailOf(await api.create(item('I18', {
      places: [place('country', 'IT', '2026-03-10', '2026-03-20'), DE('2026-03-12', '2026-03-13'), FR('2026-03-11', '2026-03-19'), place('state', 'CA', '2026-03-10', '2026-03-11')],
    })), 201);
    expect(d.places.map((p) => p.code)).toEqual(['DE', 'FR', 'IT', 'CA']);
    expect(detailOf(await api.detail(d.id)).places.map((p) => p.code)).toEqual(['DE', 'FR', 'IT', 'CA']);
  });
  it('the evidence sample: a dated item with the three D3 shapes, a single day, a ranged city and an undated place', async () => {
    const d = detailOf(await api.create(item('I18 sample', {
      precision: 'year', start: '2026', end: '2027', memberIds: [bob],
      places: [FR('2026-03-14', '2026-03-18'), place('country', 'JP', '2026-03-28', '2026-04-02'), place('state', 'CA', '2026-12-30', '2027-01-03'), DE('2026-05-05'), place('country', 'IT')],
      cities: [listed('2026-03-15', '2026-03-16')],
    })), 201);
    const body = await api.detail(d.id);
    expect(apiSuccessResponseSchema(TripDetailSchema).safeParse(body.body).success).toBe(true);
    const map = await api.map();
    const m = apiSuccessResponseSchema(TravelMapResponseSchema).parse(map.body).data;
    const bobs = m.facts.filter((f) => f.memberId === bob && f.itemId === d.id).map((f) => `${f.kind}:${f.code}:${f.label}`);
    expect(bobs).toContain('country:FR:14–18 Mar 2026');
    expect(bobs).toContain('country:JP:28 Mar – 2 Apr 2026');
    expect(bobs).toContain('state:CA:30 Dec 2026 – 3 Jan 2027');
    evidence('sample-detail', (body.body as { data: TripDetail }).data);
    evidence('sample-map-facts', {
      facts: m.facts.filter((f) => f.itemId === d.id),
      cityFacts: m.cityFacts.filter((f) => f.itemId === d.id),
    });
  });
});

describe('TR1AV-I19: money is untouched by range saves and auto-clears', () => {
  it('budget, lines and charges are byte-identical', async () => {
    const d = detailOf(await api.create(item('I19', { budget: '30', places: [FR('2026-03-10', '2026-03-12')], cities: [listed('2026-03-12', '2026-03-14')] })), 201);
    await q(`INSERT INTO accounts (id, name, type, track_transactions) VALUES ('zqtr1av_acct', 'ZQTR1AV Card', 'credit', TRUE)`);
    const lineId = (await one(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, 'hotel', 'ZQTR1AV Line', 12) RETURNING id`, [d.id])).id;
    const txId = (await one(
      `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category)
       VALUES ('zqtr1av-1', 'zqtr1av_acct', '2026-03-11', 4, 'ZQTR1AV POS', 'ZQTR1AV Goods', 'Travel') RETURNING id`)).id;
    await q('INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ($1, $2, $3)', [d.id, lineId, txId]);
    const money = async () => JSON.stringify((await q(`
      SELECT (SELECT budget::text FROM trips WHERE id = $1) AS budget,
             (SELECT json_agg(row_to_json(l) ORDER BY l.id) FROM trip_lines l WHERE l.trip_id = $1) AS lines,
             (SELECT json_agg(row_to_json(c) ORDER BY c.transaction_id) FROM trip_charges c WHERE c.trip_id = $1) AS charges`, [d.id])).rows);
    const figures = (t: TripDetail) => JSON.stringify([t.budget, t.estimate, t.actual, t.difference, t.chargeCount, t.lines, t.charges]);
    const before = await money();
    const shown = figures(detailOf(await api.detail(d.id)));
    detailOf(await api.patch(d.id, { places: [FR('2026-03-11', '2026-03-13')] }));
    detailOf(await api.patch(d.id, { cities: [listed('2026-03-12', null)] }));
    detailOf(await api.patch(d.id, { start: '2026-03-12' }));
    expect(await rangesOf(d.id)).toEqual({ 'country:FR:': '|', [LISTED_ROW]: '2026-03-12|' });
    expect(await money()).toBe(before);
    expect(figures(detailOf(await api.detail(d.id)))).toBe(shown);
  });
});

describe('TR1AV-I20: the store decides refusing and clearing with the one predicate', () => {
  const src = readFileSync(fileURLToPath(new URL('../../../../lib/tripsStore.ts', import.meta.url)), 'utf8');
  const body = (name: string) => {
    const at = src.indexOf(`function ${name}(`);
    expect(at, name).toBeGreaterThan(-1);
    return src.slice(at, src.indexOf('\n}\n', at));
  };
  it('the refusal and the clearing both call tripPlaceRangeProblem and compare no date themselves', () => {
    for (const name of ['statedDateRefusal', 'clearStaleDates']) {
      expect(body(name)).toContain('tripPlaceRangeProblem(');
      expect(body(name)).not.toMatch(/visited_(on|until)\s*[<>]|visited(On|Until)\s*[<>]|CURRENT_DATE/);
    }
  });
  it('the clearing sets both columns in ONE statement', () => {
    expect(body('clearStaleDates')).toContain('SET visited_on = NULL, visited_until = NULL');
    expect(body('clearStaleDates').match(/UPDATE trip_places/g)).toHaveLength(1);
  });
  it('today is read through pgToday on the write path, and no JavaScript clock appears in the store', () => {
    expect(body('createTrip')).toContain('await pgToday(client)');
    expect(body('patchTripIn')).toContain('await pgToday(client)');
    expect(src).not.toContain(['new', 'Date('].join(' '));
    expect(src).not.toContain(['Date', 'now('].join('.'));
  });
  it('every read of the end is visited_until::text, and the travel map store reads it the same way', () => {
    // Seven reads: the detail and summary JSON (places, cities), the keep read of each replace writer, the city-list
    // patch's read and reply, and the clear step. None of them may name the column without the cast.
    expect((src.match(/visited_until::text/g) ?? []).length).toBeGreaterThanOrEqual(7);
    expect(src).not.toMatch(/p\.visited_until(?!::text)/);
    expect(src).not.toMatch(/(?<![x.])visited_until(?!::text)\s+AS\b/);
    const travel = readFileSync(fileURLToPath(new URL('../../../../lib/travelStore.ts', import.meta.url)), 'utf8');
    expect(travel.match(/'visitedUntil', p\.visited_until::text/g)).toHaveLength(2);
  });
});
