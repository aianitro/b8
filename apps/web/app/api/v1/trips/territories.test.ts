// PL5 — territories on a travel item through the real trips handlers, the map handler, the stores and Postgres (PL5-I1 to
// I14; plan/tasks/PL5-travel-territories/SPEC.md acceptance #14): a territory place is stored as its own kind and read back
// with no name, refused for an unknown code, a lower-case code, a country code or a typed name; replaced with places and
// cities independently; on the map as a territory fact with its own count; a city under a territory from the list (no
// call) and typed (one stubbed call); the places order; money untouched; deletion; auth; the three readers; and the code
// collisions (FR versus PF, Montserrat versus Mississippi, New Caledonia versus North Carolina).
//
// THE NETWORK IS A TRAP, as in `travelCities.test.ts`: `fetch` answers only the geocoder's address, from this file, and
// throws for any other; no case reaches a network.
//
// TIER 2, collected by `vitest.integration.config.mts`, on the scratch database `b8_pl5_throwaway`. Auth from
// `./travelTestKit.ts`, never `resetAuth`.
//
// EVERYTHING IS FABRICATED: items and members `ZQPL5 …`, towns "Zqtown" and "Zqville", account `zqpl5_acct`, small round
// figures, no currency sign. The one bundled city named is Papeete. Dates are far from any clock (2001 Past, 2099 Upcoming).

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { TripDetailSchema, compareTripItemPlaces, type TripDetail } from '@b8/contracts/trips';
import { TravelMapResponseSchema, type TravelMapResponse } from '@b8/contracts/travel';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import { CITY_LIST } from '@/lib/places/cityList';
import { itemCitiesOf, itemPlacesOf, type StoredItemCity, type StoredItemPlace } from '@/lib/domain/travelItems';
import { travelMapFrom } from '@/lib/travelStore';
import { bearer, ORIGIN } from '../auth/secondUserTestKit';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from './travelTestKit';
import * as tripsRoute from './route';
import * as tripRoute from './[id]/route';
import * as mapRoute from '../travel/map/route';

// ─── The fetch trap ────────────────────────────────────────────────────────────────────────────

const GEOCODER = 'https://nominatim.openstreetmap.org/search';
const calls: URL[] = [];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
/** The stub's answer: a town inside French Polynesia at a fabricated point. */
let answer: (url: URL) => Response = (url) => json([{
  lat: '-17.5512345', lon: '-149.5512345', category: 'place', type: 'town', name: url.searchParams.get('city'),
  address: { town: url.searchParams.get('city'), country: 'French Polynesia', country_code: 'pf' },
}]);

beforeAll(() => {
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
    if (`${url.origin}${url.pathname}` !== GEOCODER) throw new Error(`unstubbed network call to ${url.origin}`);
    calls.push(url);
    console.log(`STUB-CALL PL5 keys=${[...url.searchParams.keys()].sort().join(',')} countrycodes=${url.searchParams.get('countrycodes')}`);
    return answer(url);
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
const PAPEETE = CITY_LIST.find((c) => c.name === 'Papeete' && c.parentKind === 'territory' && c.code === 'PF');
if (PAPEETE === undefined) throw new Error('the bundled list has no Papeete under French Polynesia');
const placeRows = (tripId: number) => q(
  `SELECT place_kind, place_code, place_name, parent_kind, lat, lon, geo_source, city_key FROM trip_places WHERE trip_id = $1
    ORDER BY place_kind COLLATE "C", place_code COLLATE "C", place_name COLLATE "C"`, [tripId]).then((r) => r.rows);

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id = 'zqpl5_acct')`);
  await q(`DELETE FROM transactions WHERE account_id = 'zqpl5_acct'`);
  await q(`DELETE FROM accounts WHERE id = 'zqpl5_acct'`);
  await q(`DELETE FROM trips WHERE name LIKE 'ZQPL5%'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQPL5 %'`);
  await q(`DELETE FROM geocode_cache WHERE name_key LIKE 'zq%'`);
}

beforeAll(async () => {
  auth = await conversionAuth('zqpl5 territories');
  await clearWorld();
  const member = async (name: string, color: string) =>
    (await one('INSERT INTO household_members (display_name, pin_color) VALUES ($1, $2) RETURNING id', [name, color])).id as number;
  ann = await member('ZQPL5 Ann', 'teal');
  bob = await member('ZQPL5 Bob', 'gold');
}, 60_000);
beforeEach(() => { calls.length = 0; });
afterAll(async () => {
  await clearWorld();
  await releaseConversionAuth(auth);
  vi.unstubAllGlobals();
});

const item = (name: string, extra: Record<string, unknown> = {}) => ({ name: `ZQPL5 ${name}`, precision: 'year', start: '2001', end: '2001', memberIds: [ann], ...extra });
const PF = { kind: 'territory', code: 'PF' } as const;

// ─── The cases ─────────────────────────────────────────────────────────────────────────────────

describe('PL5-I1: a territory place is stored as its own kind', () => {
  it('create reads back kind territory with no name', async () => {
    const d = detailOf(await api.create(item('I1', { places: [PF] })), 201);
    expect(d.places).toEqual([{ kind: 'territory', code: 'PF', visitedOn: null, visitedUntil: null }]);
    expect(await placeRows(d.id)).toEqual([{ place_kind: 'territory', place_code: 'PF', place_name: null, parent_kind: null, lat: null, lon: null, geo_source: null, city_key: null }]);
  });
  it('the detail read agrees', async () => {
    const d = detailOf(await api.create(item('I1 detail', { places: [{ kind: 'territory', code: 'XK' }] })), 201);
    expect(detailOf(await api.detail(d.id)).places).toEqual([{ kind: 'territory', code: 'XK', visitedOn: null, visitedUntil: null }]);
  });
});

describe('PL5-I2: unknown, lower-case and country codes are refused with nothing written', () => {
  for (const place of [{ kind: 'territory', code: 'XX' }, { kind: 'territory', code: 'pf' }, { kind: 'territory', code: 'FR' }, { kind: 'country', code: 'PF' }]) {
    it(`${place.kind} ${place.code}: 400 INVALID_INPUT`, async () => {
      const r = await api.create(item(`I2 ${place.kind} ${place.code}`, { places: [place] }));
      expect(r.status, r.text).toBe(400);
      expect(r.body.error?.code).toBe('INVALID_INPUT');
      expect(await count(`SELECT COUNT(*) AS n FROM trips WHERE name = $1`, [`ZQPL5 I2 ${place.kind} ${place.code}`])).toBe(0);
    });
  }
});

describe('PL5-I3: a territory with a typed name is refused', () => {
  it('400 on create and on PATCH, the item unchanged', async () => {
    const r = await api.create(item('I3', { places: [{ kind: 'territory', code: 'PF', name: 'Zqtown' }] }));
    expect(r.status, r.text).toBe(400);
    expect(r.body.error?.code).toBe('INVALID_INPUT');
    const d = detailOf(await api.create(item('I3 kept', { places: [PF] })), 201);
    const p = await api.patch(d.id, { places: [{ kind: 'territory', code: 'PF', name: 'Zqville' }] });
    expect(p.status, p.text).toBe(400);
    expect(detailOf(await api.detail(d.id)).places).toEqual([{ ...PF, visitedOn: null, visitedUntil: null }]);
  });
});

describe('PL5-I4: PATCH replaces places and cities independently', () => {
  it('places: [] keeps a territory city; cities: [] keeps a territory place', async () => {
    const d = detailOf(await api.create(item('I4', { places: [PF, { kind: 'territory', code: 'GL' }], cities: [{ listKey: PAPEETE.key }] })), 201);
    expect(d.cities).toEqual([{ name: 'Papeete', parentKind: 'territory', code: 'PF', source: 'list', visitedOn: null, visitedUntil: null, onList: true }]);
    const a = detailOf(await api.patch(d.id, { places: [] }));
    expect(a.places).toEqual([]);
    expect(a.cities).toHaveLength(1);
    const b = detailOf(await api.patch(d.id, { places: [{ kind: 'territory', code: 'CW' }], cities: [] }));
    expect(b.places).toEqual([{ kind: 'territory', code: 'CW', visitedOn: null, visitedUntil: null }]);
    expect(b.cities).toEqual([]);
  });
});

describe('PL5-I5 and I7: the map', () => {
  it('PL5-I5: a territory fact, counts.territories, and counts.countries unaffected', async () => {
    await q(`DELETE FROM trips WHERE name LIKE 'ZQPL5%'`);
    const past = detailOf(await api.create(item('I5 past', { memberIds: [bob], places: [PF, { kind: 'country', code: 'FR' }, { kind: 'territory', code: 'GL' }] })), 201);
    const planned = detailOf(await api.create(item('I5 planned', { memberIds: [bob], start: '2099', end: '2099', places: [{ kind: 'territory', code: 'NC' }] })), 201);
    const map = await mapOf();
    expect(map.facts.filter((f) => f.memberId === bob)).toEqual([
      { memberId: bob, kind: 'country', code: 'FR', status: 'visited', itemId: past.id, label: '2001' },
      { memberId: bob, kind: 'territory', code: 'GL', status: 'visited', itemId: past.id, label: '2001' },
      { memberId: bob, kind: 'territory', code: 'NC', status: 'planned', itemId: planned.id, label: '2099' },
      { memberId: bob, kind: 'territory', code: 'PF', status: 'visited', itemId: past.id, label: '2001' },
    ]);
    expect(map.members.find((m) => m.id === bob)?.counts).toEqual({ countries: 1, states: 0, parks: 0, territories: 2, cities: 0 });
    console.log('PL5-SAMPLE-MAP', JSON.stringify({ members: map.members.filter((m) => m.id === bob), facts: map.facts.filter((f) => f.memberId === bob) }));
  });
  it('PL5-I7: a city whose parent is a territory counts, and its parent is pinless when alone', async () => {
    await q(`DELETE FROM trips WHERE name LIKE 'ZQPL5%'`);
    const d = detailOf(await api.create(item('I7', { memberIds: [bob], cities: [{ listKey: PAPEETE.key }] })), 201);
    const map = await mapOf();
    expect(map.facts.filter((f) => f.memberId === bob)).toEqual([
      { memberId: bob, kind: 'territory', code: 'PF', status: 'visited', itemId: d.id, label: '2001', pinless: true },
    ]);
    expect(map.cityFacts.filter((f) => f.memberId === bob)).toEqual([
      { memberId: bob, name: 'Papeete', parentKind: 'territory', code: 'PF', lat: PAPEETE.lat, lon: PAPEETE.lon, status: 'visited', itemId: d.id, label: '2001' },
    ]);
    expect(map.members.find((m) => m.id === bob)?.counts).toEqual({ countries: 0, states: 0, parks: 0, territories: 1, cities: 1 });
    console.log('PL5-SAMPLE-MAP-CITY', JSON.stringify({ members: map.members.filter((m) => m.id === bob), facts: map.facts.filter((f) => f.memberId === bob), cityFacts: map.cityFacts.filter((f) => f.memberId === bob) }));
  });
  it('PL5-I7b: a territory place beside the city keeps the parent pinned', async () => {
    await q(`DELETE FROM trips WHERE name LIKE 'ZQPL5%'`);
    detailOf(await api.create(item('I7b', { memberIds: [bob], places: [PF], cities: [{ listKey: PAPEETE.key }] })), 201);
    const map = await mapOf();
    expect(map.facts.filter((f) => f.memberId === bob).map((f) => f.pinless)).toEqual([undefined]);
  });
});

describe('PL5-I6: a city under a territory', () => {
  it('from the list: source list, the list key, 0 calls', async () => {
    const d = detailOf(await api.create(item('I6 list', { cities: [{ listKey: PAPEETE.key }] })), 201);
    const [row] = await placeRows(d.id);
    expect(row).toMatchObject({ place_kind: 'city', place_code: 'PF', place_name: 'Papeete', parent_kind: 'territory', geo_source: 'list', city_key: PAPEETE.key });
    expect(PAPEETE.key.startsWith('t:PF:')).toBe(true);
    expect(calls).toHaveLength(0);
  });
  it('typed: one stubbed call with countrycodes pf and no state key, geocoded and cached under territory', async () => {
    const d = detailOf(await api.create(item('I6 typed', { cities: [{ parentKind: 'territory', code: 'PF', name: 'Zqtown' }] })), 201);
    expect(d.cities).toEqual([{ name: 'Zqtown', parentKind: 'territory', code: 'PF', source: 'geocoded', visitedOn: null, visitedUntil: null, onList: true }]);
    expect(calls).toHaveLength(1);
    expect(calls[0].searchParams.get('countrycodes')).toBe('pf');
    expect(calls[0].searchParams.has('state')).toBe(false);
    expect(await one(`SELECT outcome, lat, lon FROM geocode_cache WHERE parent_kind = 'territory' AND parent_code = 'PF' AND name_key = 'zqtown'`))
      .toEqual({ outcome: 'found', lat: -17.55123, lon: -149.55123 });
  });
  it('a result in the sovereign country is refused: saved unresolved', async () => {
    answer = (url) => json([{ lat: '48.1', lon: '2.1', category: 'place', type: 'town', name: url.searchParams.get('city'), address: { town: url.searchParams.get('city'), country: 'France', country_code: 'fr' } }]);
    const d = detailOf(await api.create(item('I6 sovereign', { cities: [{ parentKind: 'territory', code: 'PF', name: 'Zqville' }] })), 201);
    expect(d.cities).toEqual([{ name: 'Zqville', parentKind: 'territory', code: 'PF', source: 'unresolved', visitedOn: null, visitedUntil: null, onList: true }]);
    expect(calls).toHaveLength(1);
  });
  it('a typed territory city with a bad parent is refused: country PR, territory FR', async () => {
    for (const c of [{ parentKind: 'country', code: 'PR', name: 'Zqtown' }, { parentKind: 'territory', code: 'FR', name: 'Zqtown' }, { parentKind: 'territory', code: 'IL', name: 'Zqtown' }]) {
      const r = await api.create(item(`I6 bad ${c.parentKind} ${c.code}`, { cities: [c] }));
      expect(r.status, r.text).toBe(400);
    }
    expect(calls).toHaveLength(0);
  });
});

describe('PL5-I8: the order of places', () => {
  it('kind (country, state, park, territory), then code in byte order; within a kind it equals COLLATE "C"', async () => {
    const places = [
      { kind: 'territory', code: 'XK' }, { kind: 'territory', code: 'AX' }, { kind: 'territory', code: 'GL' },
      { kind: 'park', code: 'yose' }, { kind: 'state', code: 'NC' }, { kind: 'country', code: 'FR' },
    ];
    const d = detailOf(await api.create(item('I8', { places })), 201);
    expect(d.places).toEqual([...d.places].sort(compareTripItemPlaces));
    expect(d.places.map((p) => `${p.kind}:${p.code}`)).toEqual(['country:FR', 'state:NC', 'park:yose', 'territory:AX', 'territory:GL', 'territory:XK']);
    const db = (await q(`SELECT place_code FROM trip_places WHERE trip_id = $1 AND place_kind = 'territory' ORDER BY place_code COLLATE "C"`, [d.id])).rows.map((r) => r.place_code);
    expect(d.places.filter((p) => p.kind === 'territory').map((p) => p.code)).toEqual(db);
  });
});

describe('PL5-I9: money is untouched by a territory save', () => {
  it('budget, lines and charges are byte-identical', async () => {
    const d = detailOf(await api.create(item('I9', { budget: '300' })), 201);
    await q(`INSERT INTO accounts (id, name, type, track_transactions) VALUES ('zqpl5_acct', 'ZQPL5 Card', 'credit', TRUE)`);
    const lineId = (await one(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, 'hotel', 'ZQPL5 Line', 120) RETURNING id`, [d.id])).id;
    const txId = (await one(
      `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category)
       VALUES ('zqpl5-1', 'zqpl5_acct', '2001-03-02', 40, 'ZQPL5 POS', 'ZQPL5 Goods', 'Travel') RETURNING id`)).id;
    await q('INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ($1, $2, $3)', [d.id, lineId, txId]);
    const money = async () => JSON.stringify((await q(`
      SELECT (SELECT budget::text FROM trips WHERE id = $1) AS budget,
             (SELECT json_agg(row_to_json(l) ORDER BY l.id) FROM trip_lines l WHERE l.trip_id = $1) AS lines,
             (SELECT json_agg(row_to_json(c) ORDER BY c.transaction_id) FROM trip_charges c WHERE c.trip_id = $1) AS charges`, [d.id])).rows);
    const before = await money();
    const after = await api.patch(d.id, { places: [PF, { kind: 'territory', code: 'MS' }], cities: [{ listKey: PAPEETE.key }] });
    expect(after.status, after.text).toBe(200);
    expect(await money()).toBe(before);
  });
});

describe('PL5-I10: deleting the item removes its territory rows', () => {
  it('places and cities under a territory go with the item', async () => {
    const d = detailOf(await api.create(item('I10', { places: [PF], cities: [{ listKey: PAPEETE.key }] })), 201);
    expect(await count(`SELECT COUNT(*) AS n FROM trip_places WHERE trip_id = $1`, [d.id])).toBe(2);
    expect((await api.remove(d.id)).status).toBe(200);
    expect(await count(`SELECT COUNT(*) AS n FROM trip_places WHERE trip_id = $1`, [d.id])).toBe(0);
  });
});

describe('PL5-I11: auth on the unchanged routes', () => {
  it('a read-scope token may not write a territory', async () => {
    expect((await api.create(item('I11', { places: [PF] }), auth.read)).status).toBe(403);
    expect(await count(`SELECT COUNT(*) AS n FROM trips WHERE name = 'ZQPL5 I11'`)).toBe(0);
  });
  it('no credential is 401', async () => {
    expect((await api.create(item('I11 anon', { places: [PF] }), null)).status).toBe(401);
  });
});

describe('PL5-I12: the three readers of trip_places do not throw on a territory row', () => {
  it('tripsStore (the item read), travelStore (the map) and domain/travelItems', async () => {
    const d = detailOf(await api.create(item('I12', { memberIds: [ann], places: [PF], cities: [{ parentKind: 'territory', code: 'GL', name: 'Zqville' }] })), 201);
    expect(detailOf(await api.detail(d.id)).places).toEqual([{ ...PF, visitedOn: null, visitedUntil: null }]);
    const client = await db.connect();
    try { await expect(travelMapFrom(client)).resolves.toBeDefined(); } finally { client.release(); }
    const rows = (await db.query<StoredItemPlace>(`SELECT place_kind AS kind, place_code AS code, place_name AS name FROM trip_places WHERE trip_id = $1 AND place_kind <> 'city'`, [d.id])).rows;
    expect(itemPlacesOf(rows)).toEqual([{ ...PF, visitedOn: null, visitedUntil: null }]);
    const cities = (await db.query<StoredItemCity>(`SELECT place_name AS name, parent_kind AS "parentKind", place_code AS code, lat, lon, geo_source AS source FROM trip_places WHERE trip_id = $1 AND place_kind = 'city'`, [d.id])).rows;
    expect(itemCitiesOf(cities).map((c) => `${c.parentKind}:${c.code}:${c.name}`)).toEqual(['territory:GL:Zqville']);
  });
});

describe('PL5-I13 and I14: place identities never collide across kinds', () => {
  it('PL5-I13: FR as a country and PF as a territory are two places; country FR does not mark PF and the reverse', async () => {
    await q(`DELETE FROM trips WHERE name LIKE 'ZQPL5%'`);
    detailOf(await api.create(item('I13 country', { memberIds: [bob], places: [{ kind: 'country', code: 'FR' }] })), 201);
    let map = await mapOf();
    expect(map.facts.filter((f) => f.memberId === bob).map((f) => `${f.kind}:${f.code}`)).toEqual(['country:FR']);
    detailOf(await api.create(item('I13 territory', { memberIds: [bob], places: [PF] })), 201);
    map = await mapOf();
    expect(map.facts.filter((f) => f.memberId === bob).map((f) => `${f.kind}:${f.code}`)).toEqual(['country:FR', 'territory:PF']);
    expect(map.members.find((m) => m.id === bob)?.counts).toMatchObject({ countries: 1, territories: 1 });
  });
  it('PL5-I14: Montserrat and Mississippi, New Caledonia and North Carolina are four places on one item', async () => {
    const places = [{ kind: 'state', code: 'MS' }, { kind: 'state', code: 'NC' }, { kind: 'territory', code: 'MS' }, { kind: 'territory', code: 'NC' }];
    const d = detailOf(await api.create(item('I14', { places })), 201);
    expect(d.places).toEqual(places.map((p) => ({ ...p, visitedOn: null, visitedUntil: null })));
    expect(await count(`SELECT COUNT(*) AS n FROM trip_places WHERE trip_id = $1`, [d.id])).toBe(4);
    // A duplicate territory is still refused as a duplicate.
    const dup = await api.patch(d.id, { places: [...places, { kind: 'territory', code: 'MS' }] });
    expect(dup.status, dup.text).toBe(400);
  });
  it('PL5-I14b: a city under Montserrat and one under Mississippi with one name are two cities', async () => {
    const d = detailOf(await api.create(item('I14b', { cities: [
      { parentKind: 'territory', code: 'MS', name: 'Zqtown' }, { parentKind: 'state', code: 'MS', name: 'Zqtown' },
    ] })), 201);
    expect(d.cities.map((c) => `${c.parentKind}:${c.code}`)).toEqual(['state:MS', 'territory:MS']);
  }, 30_000);
});
