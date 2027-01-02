// PL4 — cities on a travel item through the real trips handlers, the map handler, the stores and Postgres (PL4-I1 to I22,
// with I1b; plan/tasks/PL4-travel-cities/SPEC.md acceptance #12): a listed city never calls out, a typed unlisted town is
// looked up once and cached, a transient failure is not cached, the per-request cap, one call for two concurrent saves,
// the independent replacement of places and cities, the map, money untouched, deletion, auth and the response order.
//
// THE NETWORK IS A TRAP. `fetch` is replaced with `vi.stubGlobal('fetch', …)` before any case runs: a request to the
// geocoder's address is answered from this file (and logged, one `STUB-CALL` line per call, for the evidence bundle), and
// a request to any other address throws, failing the case. No case reaches a network. The geocoder's process-wide rate
// gate is the real one, so consecutive calls are a second apart in real time; the cases allow for it.
//
// TIER 2, collected by `vitest.integration.config.mts`, on the scratch database `b8_pl4_throwaway`. Auth comes from
// `./travelTestKit.ts` (a full and a read token), never from `resetAuth`.
//
// EVERYTHING IS FABRICATED: items and members `ZQPL4 …`, towns "Zqtown", "Zqville" and other `Zq…` names, account
// `zqpl4_acct`, small round figures, no currency sign. Bundled-list assertions use Chicago only. Dates are literals far
// from any clock (2001 Past, 2099 Upcoming).

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { TripDetailSchema, type TripDetail } from '@b8/contracts/trips';
import { TravelMapResponseSchema, type TravelMapResponse } from '@b8/contracts/travel';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import { CITY_LIST } from '@/lib/places/cityList';
import { bearer, ORIGIN } from '../auth/secondUserTestKit';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from './travelTestKit';
import * as tripsRoute from './route';
import * as tripRoute from './[id]/route';
import * as mapRoute from '../travel/map/route';

// ─── The fetch trap ────────────────────────────────────────────────────────────────────────────

const GEOCODER = 'https://nominatim.openstreetmap.org/search';
interface StubCall { caseId: string; url: URL; headers: Headers }
const calls: StubCall[] = [];
let caseId = 'setup';
/** How the stub answers a town (the `city` query value); the default is "nothing found". */
let answer: (town: string, signal: AbortSignal | undefined) => Response | Promise<Response> = () => json([]);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
/** A result inside Illinois for `town`, at a fabricated point. */
const found = (town: string, lat = '40.123456789', lon = '-88.2') => json([{
  lat, lon, category: 'place', type: 'town', name: town,
  address: { town, state: 'Illinois', 'ISO3166-2-lvl4': 'US-IL', country: 'United States', country_code: 'us' },
}]);
const callsOf = (id: string) => calls.filter((c) => c.caseId === id);

beforeAll(() => {
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
    if (`${url.origin}${url.pathname}` !== GEOCODER) throw new Error(`unstubbed network call to ${url.origin}`);
    const headers = new Headers(init?.headers);
    calls.push({ caseId, url, headers });
    const parent = url.searchParams.get('state') ?? url.searchParams.get('countrycodes');
    // The evidence log: one line per outbound call, the case, the parent and the query keys (SPEC.md "Evidence required").
    console.log(`STUB-CALL ${caseId} parent=${parent} keys=${[...url.searchParams.keys()].sort().join(',')}`);
    return answer(url.searchParams.get('city') ?? '', init?.signal ?? undefined);
  });
});

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

let auth: ConversionAuth;
type Who = { bearer: string } | null;
interface Answer { status: number; text: string; body: { success?: boolean; data?: unknown; error?: { code: string; message: string } } }

async function call(handler: unknown, method: string, path: string, who: Who, params: Record<string, string> = {}, body?: unknown): Promise<Answer> {
  const req = new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers: { host: 'localhost:3000', 'content-type': 'application/json', ...(who === null ? {} : bearer(who.bearer)) },
    body: body === undefined ? undefined : JSON.stringify(body),
  } as ConstructorParameters<typeof NextRequest>[1]);
  type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
  const r = await (handler as Handler)(req, { params: Promise.resolve(params) });
  const text = await r.text();
  let parsed = {};
  try { parsed = JSON.parse(text); } catch { /* no body */ }
  return { status: r.status, text, body: parsed };
}
const full = (): Who => auth.full;
const api = {
  create: (body: unknown, who: Who = full()) => call(tripsRoute.POST, 'POST', '/api/v1/trips', who, {}, body),
  detail: (id: number, who: Who = full()) => call(tripRoute.GET, 'GET', `/api/v1/trips/${id}`, who, { id: String(id) }),
  patch: (id: number, body: unknown, who: Who = full()) => call(tripRoute.PATCH, 'PATCH', `/api/v1/trips/${id}`, who, { id: String(id) }, body),
  remove: (id: number, who: Who = full()) => call(tripRoute.DELETE, 'DELETE', `/api/v1/trips/${id}`, who, { id: String(id) }),
  map: () => call(mapRoute.GET, 'GET', '/api/v1/travel/map', auth.read),
};
const detailOf = (a: Answer, status = 200): TripDetail => {
  expect(a.status, a.text).toBe(status);
  return apiSuccessResponseSchema(TripDetailSchema).parse(a.body).data;
};
const mapOf = async (): Promise<TravelMapResponse> => {
  const r = await api.map();
  expect(r.status, r.text).toBe(200);
  return apiSuccessResponseSchema(TravelMapResponseSchema).parse(r.body).data;
};

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
const count = async (sql: string, values: unknown[] = []) => Number((await one(sql, values)).n);
let ann: number, bob: number;
const CHICAGO = CITY_LIST.find((c) => c.name === 'Chicago' && c.code === 'IL');
if (CHICAGO === undefined) throw new Error('the bundled list has no Chicago');
const cityRows = (tripId: number) => q(
  `SELECT place_name, parent_kind, place_code, lat, lon, geo_source, city_key FROM trip_places WHERE trip_id = $1 AND place_kind = 'city'
    ORDER BY parent_kind COLLATE "C", place_code COLLATE "C", place_name COLLATE "C"`, [tripId]).then((r) => r.rows);
const cacheRow = (name: string) => one(`SELECT outcome, lat, lon FROM geocode_cache WHERE parent_kind = 'state' AND parent_code = 'IL' AND name_key = lower($1)`, [name]);

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id = 'zqpl4_acct')`);
  await q(`DELETE FROM transactions WHERE account_id = 'zqpl4_acct'`);
  await q(`DELETE FROM accounts WHERE id = 'zqpl4_acct'`);
  await q(`DELETE FROM trips WHERE name LIKE 'ZQPL4%'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQPL4 %'`);
  await q(`DELETE FROM geocode_cache WHERE name_key LIKE 'zq%'`);
}

beforeAll(async () => {
  auth = await conversionAuth('zqpl4 cities');
  await clearWorld();
  const member = async (name: string, color: string) =>
    (await one('INSERT INTO household_members (display_name, pin_color) VALUES ($1, $2) RETURNING id', [name, color])).id as number;
  ann = await member('ZQPL4 Ann', 'teal');
  bob = await member('ZQPL4 Bob', 'gold');
}, 60_000);
beforeEach(() => {
  answer = () => json([]);
});
afterAll(async () => {
  await clearWorld();
  await releaseConversionAuth(auth);
  vi.unstubAllGlobals();
  console.log(`STUB-CALL total ${calls.length}`);
});

const item = (name: string, extra: Record<string, unknown> = {}) => ({ name: `ZQPL4 ${name}`, precision: 'year', start: '2001', end: '2001', memberIds: [ann], ...extra });
const typed = (name: string, code = 'IL') => ({ parentKind: 'state', code, name });

// ─── The cases ─────────────────────────────────────────────────────────────────────────────────

describe('PL4-I1 and I1b: a listed city never calls out', () => {
  it('PL4-I1: a list key stores the list record, source list, with the list coordinates, 0 calls', async () => {
    caseId = 'I1';
    const d = detailOf(await api.create(item('I1', { cities: [{ listKey: CHICAGO.key }] })), 201);
    expect(d.cities).toEqual([{ name: 'Chicago', parentKind: 'state', code: 'IL', source: 'list', visitedOn: null, visitedUntil: null, onList: true }]);
    const [row] = await cityRows(d.id);
    expect(row).toMatchObject({ place_name: 'Chicago', parent_kind: 'state', place_code: 'IL', geo_source: 'list', city_key: CHICAGO.key });
    expect([Number(row.lat), Number(row.lon)]).toEqual([CHICAGO.lat, CHICAGO.lon]);
    expect(callsOf('I1')).toHaveLength(0);
  });
  it('PL4-I1b: a typed case and space variant of a listed city is the list record, 0 calls', async () => {
    caseId = 'I1b';
    const d = detailOf(await api.create(item('I1b', { cities: [typed('chicago ')] })), 201);
    expect(d.cities).toEqual([{ name: 'Chicago', parentKind: 'state', code: 'IL', source: 'list', visitedOn: null, visitedUntil: null, onList: true }]);
    expect((await cityRows(d.id))[0].city_key).toBe(CHICAGO.key);
    expect(callsOf('I1b')).toHaveLength(0);
  });
});

describe('PL4-I2: a body that names coordinates, a bad key or a US country parent is refused', () => {
  it('is 400 INVALID_INPUT with nothing written and no call', async () => {
    caseId = 'I2';
    const bodies = [
      { cities: [{ parentKind: 'state', code: 'IL', name: 'Zqtown', lat: 1, lon: 2 }] },
      { cities: [{ listKey: CHICAGO.key, source: 'list' }] },
      { cities: [{ listKey: 'c:ZZ:1:1' }] },
      { cities: [{ listKey: '' }] },
      { cities: [{ listKey: 's:IL:41:-87:extra' }] },
      { cities: [{ listKey: 's:IL:4100:-8700' }] }, // the right shape, a point the list does not hold
      { cities: [{ parentKind: 'country', code: 'US', name: 'Zqtown' }] },
      { cities: [{ parentKind: 'state', code: 'FR', name: 'Zqtown' }] },
      { cities: [{ parentKind: 'country', code: 'XX', name: 'Zqtown' }] },
      { cities: [typed('Zqtown'), typed('ZQTOWN')] },
      { cities: [{ listKey: CHICAGO.key }, typed('Chicago')] },
    ];
    for (const extra of bodies) {
      const r = await api.create(item('I2', extra));
      expect(r.status, JSON.stringify(extra)).toBe(400);
      expect(r.body.error?.code).toBe('INVALID_INPUT');
      expect(r.text).not.toContain('Zqtown');
    }
    expect(await count(`SELECT COUNT(*) AS n FROM trips WHERE name = 'ZQPL4 I2'`)).toBe(0);
    expect(callsOf('I2')).toHaveLength(0);
  });
});

let zqtownItem: number;

describe('PL4-I3 to I6: one call per town, then the cache', () => {
  it('PL4-I3: an unlisted town makes one call with the fixed keys, is geocoded and cached; nothing of the item is sent', async () => {
    caseId = 'I3';
    answer = (town) => found(town);
    const d = detailOf(await api.create(item('I3 secret item', {
      note: 'ZQPL4 private note', memberIds: [ann, bob], cities: [typed('Zqtown')],
    })), 201);
    zqtownItem = d.id;
    expect(d.cities).toEqual([{ name: 'Zqtown', parentKind: 'state', code: 'IL', source: 'geocoded', visitedOn: null, visitedUntil: null, onList: true }]);
    expect(callsOf('I3')).toHaveLength(1);
    const [c] = callsOf('I3');
    expect([...c.url.searchParams.keys()].sort()).toEqual(['accept-language', 'addressdetails', 'city', 'countrycodes', 'format', 'limit', 'state']);
    expect(c.url.searchParams.get('state')).toBe('Illinois');
    expect(c.headers.get('user-agent')).toBe('b8-travel-geocoder/1.0');
    const sent = `${c.url} ${JSON.stringify([...c.headers])}`;
    for (const secret of ['secret', 'private', 'ZQPL4', 'Ann', 'Bob', 'note', 'member']) expect(sent).not.toContain(secret);
    // The member ids are numbers, so a substring test would trip on `addressdetails=1`; the keys and values are pinned instead.
    expect(Object.fromEntries(c.url.searchParams)).toEqual({
      format: 'jsonv2', addressdetails: '1', limit: '5', 'accept-language': 'en', countrycodes: 'us', city: 'Zqtown', state: 'Illinois',
    });
    expect(await cacheRow('Zqtown')).toEqual({ outcome: 'found', lat: 40.12346, lon: -88.2 });
    const [row] = await cityRows(d.id);
    expect([row.lat, row.lon, row.geo_source, row.city_key]).toEqual([40.12346, -88.2, 'geocoded', null]);
  }, 30_000);
  it('PL4-I4: a case variant on another item makes no call and gets the cached point', async () => {
    caseId = 'I4';
    answer = () => { throw new Error('must not be called'); };
    const d = detailOf(await api.create(item('I4', { cities: [typed('ZQTOWN')] })), 201);
    expect(d.cities[0]).toMatchObject({ name: 'ZQTOWN', source: 'geocoded' });
    expect((await cityRows(d.id))[0]).toMatchObject({ lat: 40.12346, lon: -88.2 });
    expect(callsOf('I4')).toHaveLength(0);
  });
  it('PL4-I5: a PATCH re-save of the same city makes no call', async () => {
    caseId = 'I5';
    answer = () => { throw new Error('must not be called'); };
    const d = detailOf(await api.patch(zqtownItem, { cities: [typed('Zqtown')] }));
    expect(d.cities[0].source).toBe('geocoded');
    expect(callsOf('I5')).toHaveLength(0);
  });
  it('PL4-I6: a no_match is cached; the second save makes no call and stays unresolved', async () => {
    caseId = 'I6';
    answer = () => json([]);
    const first = detailOf(await api.create(item('I6 one', { cities: [typed('Zqnowhere')] })), 201);
    expect(first.cities[0].source).toBe('unresolved');
    expect(await cacheRow('Zqnowhere')).toEqual({ outcome: 'no_match', lat: null, lon: null });
    const second = detailOf(await api.create(item('I6 two', { cities: [typed('zqnowhere')] })), 201);
    expect(second.cities[0].source).toBe('unresolved');
    expect(detailOf(await api.patch(first.id, { cities: [typed('Zqnowhere')] })).cities[0].source).toBe('unresolved');
    expect(callsOf('I6')).toHaveLength(1);
    const [row] = await cityRows(second.id);
    expect([row.lat, row.lon]).toEqual([null, null]);
  }, 30_000);
});

describe('PL4-I7 and I8: a transient failure is not cached and is asked again', () => {
  it('PL4-I7: a 503 and a timeout save unresolved, write no cache row, and the next save calls once more', async () => {
    caseId = 'I7';
    answer = () => json({ error: 'busy' }, 503);
    const a = detailOf(await api.create(item('I7 a', { cities: [typed('Zqbusy')] })), 201);
    expect(a.cities[0].source).toBe('unresolved');
    expect(await cacheRow('Zqbusy')).toBeUndefined();
    answer = (town) => found(town);
    const b = detailOf(await api.patch(a.id, { cities: [typed('Zqbusy')] }));
    expect(b.cities[0].source).toBe('geocoded');
    expect(callsOf('I7')).toHaveLength(2);
    // A request whose answer never comes is abandoned by the 3000 ms timer.
    answer = (_town, signal) => new Promise<Response>((_, reject) => signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
    const c = detailOf(await api.create(item('I7 c', { cities: [typed('Zqslow')] })), 201);
    expect(c.cities[0].source).toBe('unresolved');
    expect(await cacheRow('Zqslow')).toBeUndefined();
    answer = (town) => found(town);
    expect(detailOf(await api.patch(c.id, { cities: [typed('Zqslow')] })).cities[0].source).toBe('geocoded');
    expect(callsOf('I7')).toHaveLength(4);
  }, 30_000);
  it('PL4-I8: a 429 is one attempt in the save, never a retry', async () => {
    caseId = 'I8';
    answer = () => json({}, 429);
    const d = detailOf(await api.create(item('I8', { cities: [typed('Zqlimited')] })), 201);
    expect(d.cities[0].source).toBe('unresolved');
    expect(callsOf('I8')).toHaveLength(1);
    expect(await cacheRow('Zqlimited')).toBeUndefined();
  }, 30_000);
});

describe('PL4-I9 and I10: the per-request cap and concurrent saves', () => {
  it('PL4-I9: five unlisted towns make exactly three calls, in request order; four and five are unresolved and uncached', async () => {
    caseId = 'I9';
    answer = (town) => found(town);
    const towns = ['Zqone', 'Zqtwo', 'Zqthree', 'Zqfour', 'Zqfive'];
    const d = detailOf(await api.create(item('I9', { cities: towns.map((t) => typed(t)) })), 201);
    expect(callsOf('I9').map((c) => c.url.searchParams.get('city'))).toEqual(['Zqone', 'Zqtwo', 'Zqthree']);
    const source = new Map(d.cities.map((c) => [c.name, c.source]));
    expect(towns.map((t) => source.get(t))).toEqual(['geocoded', 'geocoded', 'geocoded', 'unresolved', 'unresolved']);
    expect(await cacheRow('Zqfour')).toBeUndefined();
    expect(await cacheRow('Zqfive')).toBeUndefined();
  }, 30_000);
  it('PL4-I10: two simultaneous creates of one new town make one call', async () => {
    caseId = 'I10';
    answer = (town) => found(town);
    const [a, b] = await Promise.all([
      api.create(item('I10 a', { cities: [typed('Zqtwin')] })),
      api.create(item('I10 b', { cities: [typed('Zqtwin')] })),
    ]);
    expect(detailOf(a, 201).cities[0].source).toBe('geocoded');
    expect(detailOf(b, 201).cities[0].source).toBe('geocoded');
    expect(callsOf('I10')).toHaveLength(1);
  }, 30_000);
});

describe('PL4-I11 and I12: places and cities are replaced independently', () => {
  it('PL4-I11: places: [] keeps the cities', async () => {
    caseId = 'I11';
    const d = detailOf(await api.create(item('I11', { places: [{ kind: 'country', code: 'FR' }], cities: [{ listKey: CHICAGO.key }] })), 201);
    const after = detailOf(await api.patch(d.id, { places: [] }));
    expect(after.places).toEqual([]);
    expect(after.cities).toEqual(d.cities);
  });
  it('PL4-I12: cities: [] keeps a typed and a catalog place', async () => {
    caseId = 'I12';
    const places = [{ kind: 'country', code: 'FR' }, { kind: 'state', code: 'IL', name: 'Zqville' }];
    const d = detailOf(await api.create(item('I12', { places, cities: [{ listKey: CHICAGO.key }] })), 201);
    const after = detailOf(await api.patch(d.id, { cities: [] }));
    expect(after.cities).toEqual([]);
    expect(after.places).toEqual(d.places);
    expect(after.places).toHaveLength(2);
    expect(callsOf('I12')).toHaveLength(0);
  });
});

describe('PL4-I13 and I14: the map', () => {
  it('PL4-I13: a resolved city is a city fact with coordinates and a pinless parent; an unresolved one is its parent only', async () => {
    caseId = 'I13';
    await q(`DELETE FROM trips WHERE name LIKE 'ZQPL4%'`);
    answer = () => json([]);
    const past = detailOf(await api.create(item('I13 past', { memberIds: [bob], cities: [{ listKey: CHICAGO.key }, typed('Zqlost', 'OH')] })), 201);
    const map = await mapOf();
    const mine = map.cityFacts.filter((f) => f.memberId === bob);
    expect(mine).toEqual([{ memberId: bob, name: 'Chicago', parentKind: 'state', code: 'IL', lat: CHICAGO.lat, lon: CHICAGO.lon, status: 'visited', itemId: past.id, label: '2001' }]);
    const facts = map.facts.filter((f) => f.memberId === bob);
    expect(facts).toEqual([
      { memberId: bob, kind: 'state', code: 'IL', status: 'visited', itemId: past.id, label: '2001', pinless: true },
      { memberId: bob, kind: 'state', code: 'OH', status: 'visited', itemId: past.id, label: '2001' },
    ]);
    expect(map.members.find((m) => m.id === bob)?.counts).toEqual({ countries: 0, states: 2, parks: 0, territories: 0, cities: 2 });
  }, 30_000);
  it('PL4-I14: an existing typed place is not a city', async () => {
    caseId = 'I14';
    await q(`DELETE FROM trips WHERE name LIKE 'ZQPL4%'`);
    const d = detailOf(await api.create(item('I14', { memberIds: [bob], places: [{ kind: 'state', code: 'IL', name: 'Zqville' }] })), 201);
    expect(d.places).toEqual([{ kind: 'state', code: 'IL', name: 'Zqville', visitedOn: null, visitedUntil: null }]);
    expect(d.cities).toEqual([]);
    const map = await mapOf();
    expect(map.cityFacts.filter((f) => f.memberId === bob)).toEqual([]);
    expect(map.facts.filter((f) => f.memberId === bob)).toEqual([{ memberId: bob, kind: 'state', code: 'IL', status: 'visited', itemId: d.id, label: '2001' }]);
    expect(map.members.find((m) => m.id === bob)?.counts.cities).toBe(0);
    expect(callsOf('I14')).toHaveLength(0);
  });
});

describe('PL4-I15 and I16: money, coordinates in responses, deletion', () => {
  it('PL4-I15: budget, lines and charges are byte-identical across a city save; no coordinates in item responses', async () => {
    caseId = 'I15';
    const d = detailOf(await api.create(item('I15', { budget: '300' })), 201);
    await q(`INSERT INTO accounts (id, name, type, track_transactions) VALUES ('zqpl4_acct', 'ZQPL4 Card', 'credit', TRUE)`);
    const lineId = (await one(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, 'hotel', 'ZQPL4 Line', 120) RETURNING id`, [d.id])).id;
    const txId = (await one(
      `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category)
       VALUES ('zqpl4-1', 'zqpl4_acct', '2001-03-02', 40, 'ZQPL4 POS', 'ZQPL4 Goods', 'Travel') RETURNING id`)).id;
    await q('INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ($1, $2, $3)', [d.id, lineId, txId]);
    const money = async () => JSON.stringify((await q(`
      SELECT (SELECT budget::text FROM trips WHERE id = $1) AS budget,
             (SELECT json_agg(row_to_json(l) ORDER BY l.id) FROM trip_lines l WHERE l.trip_id = $1) AS lines,
             (SELECT json_agg(row_to_json(c) ORDER BY c.transaction_id) FROM trip_charges c WHERE c.trip_id = $1) AS charges`, [d.id])).rows);
    const before = await money();
    const after = await api.patch(d.id, { cities: [{ listKey: CHICAGO.key }, typed('Zqtown')] });
    expect(after.status, after.text).toBe(200);
    expect(await money()).toBe(before);
    for (const text of [after.text, (await api.detail(d.id)).text]) {
      expect(text).not.toMatch(/"lat"|"lon"|"listKey"|"cityKey"|"city_key"/);
    }
  });
  it('PL4-I16: deleting the item removes its city rows and keeps the cache', async () => {
    caseId = 'I16';
    const d = detailOf(await api.create(item('I16', { cities: [typed('Zqtown')] })), 201);
    expect(await count(`SELECT COUNT(*) AS n FROM trip_places WHERE trip_id = $1`, [d.id])).toBe(1);
    expect((await api.remove(d.id)).status).toBe(200);
    expect(await count(`SELECT COUNT(*) AS n FROM trip_places WHERE trip_id = $1`, [d.id])).toBe(0);
    expect(await cacheRow('Zqtown')).toEqual({ outcome: 'found', lat: 40.12346, lon: -88.2 });
    expect(callsOf('I16')).toHaveLength(0);
  });
});

describe('PL4-I17 to I19: auth and the success status', () => {
  it('PL4-I17: a read-scope token may not write cities', async () => {
    caseId = 'I17';
    const r = await api.create(item('I17', { cities: [typed('Zqreader')] }), auth.read);
    expect(r.status).toBe(403);
    const p = await api.patch(zqtownItem, { cities: [] }, auth.read);
    expect(p.status).toBe(403);
    expect(await count(`SELECT COUNT(*) AS n FROM trips WHERE name = 'ZQPL4 I17'`)).toBe(0);
    expect(callsOf('I17')).toHaveLength(0);
  });
  it('PL4-I18: no credential is 401', async () => {
    caseId = 'I18';
    expect((await api.create(item('I18', { cities: [typed('Zqanon')] }), null)).status).toBe(401);
    expect(callsOf('I18')).toHaveLength(0);
  });
  it('PL4-I19: a failed lookup still answers the normal success status', async () => {
    caseId = 'I19';
    answer = () => { throw new TypeError('fetch failed'); };
    const created = await api.create(item('I19', { cities: [typed('Zqoffline')] }));
    expect(created.status).toBe(201);
    expect(created.body.success).toBe(true);
    const id = detailOf(created, 201).id;
    const patched = await api.patch(id, { cities: [typed('Zqoffline'), typed('Zqoffline two')] });
    expect(patched.status).toBe(200);
    expect(callsOf('I19').length).toBeGreaterThanOrEqual(2);
  }, 30_000);
});

describe('PL4-I20 to I22: re-saves, the cache shape, the order', () => {
  it('PL4-I20: replacing the cities with the same list keeps each source and point', async () => {
    caseId = 'I20';
    answer = () => { throw new Error('must not be called'); };
    const d = detailOf(await api.create(item('I20', { cities: [{ listKey: CHICAGO.key }, typed('Zqtown')] })), 201);
    const before = await cityRows(d.id);
    // The form sends a stored city back in the typed form.
    const after = detailOf(await api.patch(d.id, { cities: d.cities.map((c) => ({ parentKind: c.parentKind, code: c.code, name: c.name })) }));
    expect(after.cities).toEqual(d.cities);
    expect(await cityRows(d.id)).toEqual(before);
    expect(callsOf('I20')).toHaveLength(0);
  });
  it('PL4-I21: geocode_cache has no column naming an item, a member or a note', async () => {
    const cols = (await q(`SELECT column_name FROM information_schema.columns WHERE table_name = 'geocode_cache' ORDER BY column_name`)).rows.map((r) => r.column_name);
    expect(cols).toEqual(['created_at', 'lat', 'lon', 'name_key', 'outcome', 'parent_code', 'parent_kind']);
    expect(await count(`SELECT COUNT(*) AS n FROM pg_constraint WHERE conrelid = 'geocode_cache'::regclass AND contype = 'f'`)).toBe(0);
  });
  it('PL4-I22: the cities come back in the database COLLATE "C" order', async () => {
    caseId = 'I22';
    answer = () => json([]);
    const cities = [
      typed('zqlower'), typed('Zqtown'), typed('Zqtown', 'CA'),
      { parentKind: 'country', code: 'IL', name: 'Zqtown' }, { parentKind: 'country', code: 'FR', name: 'Zqville' },
      { listKey: CHICAGO.key },
    ];
    const d = detailOf(await api.create(item('I22', { cities })), 201);
    const rows = await cityRows(d.id);
    expect(d.cities.map((c) => [c.parentKind, c.code, c.name])).toEqual(rows.map((r) => [r.parent_kind, r.place_code, r.place_name]));
    expect(d.cities.map((c) => `${c.parentKind} ${c.code} ${c.name}`)).toEqual([
      'country FR Zqville', 'country IL Zqtown', 'state CA Zqtown', 'state IL Chicago', 'state IL Zqtown', 'state IL zqlower',
    ]);
  }, 30_000);
});
