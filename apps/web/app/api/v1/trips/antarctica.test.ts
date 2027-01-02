// PL6 — Antarctica on a travel item through the real trips handlers, the map handler, the stores and Postgres (PL6-I1 to
// I8; plan/tasks/PL6-travel-antarctica/SPEC.md acceptance #18): `{ kind: 'territory', code: 'AQ' }` is stored and read back
// with no name, AQ as a country, a state or a named territory is refused with nothing written, Antarctica is refused as a
// city parent (typed or by list key) with no geocoder call while French Polynesia stays a parent, money is untouched, the
// map counts AQ as a territory and never as a country, and a PATCH round-trip and a delete behave as for any territory.
// No migration: the schema PL5 left admits AQ (SPEC.md Block A is the database-level proof).
//
// THE NETWORK IS A TRAP, as in `territories.test.ts`: `fetch` answers only the geocoder's address, from this file, and
// throws for any other; for AQ it must be called 0 times.
//
// TIER 2, collected by `vitest.integration.config.mts`, on the scratch database `b8_pl6_throwaway`. Auth from
// `./travelTestKit.ts`, never `resetAuth`.
//
// EVERYTHING IS FABRICATED: items and members `ZQPL6 …`, towns "Zqtown" and "Zqville", account `zqpl6_acct`, small round
// figures, no currency sign. The one bundled city named is Papeete. Dates are far from any clock (2001 Past, 2099 Upcoming).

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
const calls: URL[] = [];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

beforeAll(() => {
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
    if (`${url.origin}${url.pathname}` !== GEOCODER) throw new Error(`unstubbed network call to ${url.origin}`);
    calls.push(url);
    // A town inside French Polynesia at a fabricated point.
    return json([{
      lat: '-17.5512345', lon: '-149.5512345', category: 'place', type: 'town', name: url.searchParams.get('city'),
      address: { town: url.searchParams.get('city'), country: 'French Polynesia', country_code: 'pf' },
    }]);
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
const tripsNamed = (name: string) => count(`SELECT COUNT(*) AS n FROM trips WHERE name = $1`, [name]);

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id = 'zqpl6_acct')`);
  await q(`DELETE FROM transactions WHERE account_id = 'zqpl6_acct'`);
  await q(`DELETE FROM accounts WHERE id = 'zqpl6_acct'`);
  await q(`DELETE FROM trips WHERE name LIKE 'ZQPL6%'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQPL6 %'`);
  await q(`DELETE FROM geocode_cache WHERE name_key LIKE 'zq%'`);
}

beforeAll(async () => {
  auth = await conversionAuth('zqpl6 antarctica');
  await clearWorld();
  const member = async (name: string, color: string) =>
    (await one('INSERT INTO household_members (display_name, pin_color) VALUES ($1, $2) RETURNING id', [name, color])).id as number;
  ann = await member('ZQPL6 Ann', 'teal');
  bob = await member('ZQPL6 Bob', 'gold');
}, 60_000);
beforeEach(() => { calls.length = 0; });
afterAll(async () => {
  await clearWorld();
  await releaseConversionAuth(auth);
  vi.unstubAllGlobals();
});

const item = (name: string, extra: Record<string, unknown> = {}) => ({ name: `ZQPL6 ${name}`, precision: 'year', start: '2001', end: '2001', memberIds: [ann], ...extra });
const AQ = { kind: 'territory', code: 'AQ' } as const;

// ─── The cases ─────────────────────────────────────────────────────────────────────────────────

describe('PL6-I1: Antarctica is stored as a territory', () => {
  it('create reads back kind territory, code AQ, no name', async () => {
    const d = detailOf(await api.create(item('I1', { places: [AQ] })), 201);
    expect(d.places).toEqual([{ kind: 'territory', code: 'AQ', visitedOn: null, visitedUntil: null }]);
    expect(await placeRows(d.id)).toEqual([{ place_kind: 'territory', place_code: 'AQ', place_name: null, parent_kind: null, lat: null, lon: null, geo_source: null, city_key: null }]);
    expect(detailOf(await api.detail(d.id)).places).toEqual([{ ...AQ, visitedOn: null, visitedUntil: null }]);
  });
});

describe('PL6-I2: AQ as a country or a state is refused with nothing written', () => {
  for (const place of [{ kind: 'country', code: 'AQ' }, { kind: 'state', code: 'AQ' }, { kind: 'territory', code: 'aq' }]) {
    it(`${place.kind} ${place.code}: 400 INVALID_INPUT`, async () => {
      const name = `ZQPL6 I2 ${place.kind} ${place.code}`;
      const r = await api.create(item(`I2 ${place.kind} ${place.code}`, { places: [place] }));
      expect(r.status, r.text).toBe(400);
      expect(r.body.error?.code).toBe('INVALID_INPUT');
      expect(await tripsNamed(name)).toBe(0);
    });
  }
});

describe('PL6-I3: Antarctica cannot carry a typed name', () => {
  it('400 on create and on PATCH, the item unchanged', async () => {
    const r = await api.create(item('I3', { places: [{ kind: 'territory', code: 'AQ', name: 'Zqtown' }] }));
    expect(r.status, r.text).toBe(400);
    expect(r.body.error?.code).toBe('INVALID_INPUT');
    expect(await tripsNamed('ZQPL6 I3')).toBe(0);
    const d = detailOf(await api.create(item('I3 kept', { places: [AQ] })), 201);
    const p = await api.patch(d.id, { places: [{ kind: 'territory', code: 'AQ', name: 'Zqville' }] });
    expect(p.status, p.text).toBe(400);
    expect(detailOf(await api.detail(d.id)).places).toEqual([{ ...AQ, visitedOn: null, visitedUntil: null }]);
  });
});

describe('PL6-I4: a typed town with Antarctica as parent is refused, with no geocoder call', () => {
  it('400 INVALID_INPUT on the cities entry, nothing written, 0 calls', async () => {
    const r = await api.create(item('I4', { cities: [{ parentKind: 'territory', code: 'AQ', name: 'Zqville' }] }));
    expect(r.status, r.text).toBe(400);
    expect(r.body.error?.code).toBe('INVALID_INPUT');
    expect(await tripsNamed('ZQPL6 I4')).toBe(0);
    expect(calls).toHaveLength(0);
  });
  it('the same on PATCH, the item keeping its places', async () => {
    const d = detailOf(await api.create(item('I4 kept', { places: [AQ] })), 201);
    const p = await api.patch(d.id, { cities: [{ parentKind: 'territory', code: 'AQ', name: 'Zqtown' }] });
    expect(p.status, p.text).toBe(400);
    expect(detailOf(await api.detail(d.id)).cities).toEqual([]);
    expect(calls).toHaveLength(0);
  });
});

describe('PL6-I5: a t:AQ list key is refused; French Polynesia stays a parent', () => {
  it('a listed key under AQ: 400, nothing written, 0 calls', async () => {
    const r = await api.create(item('I5 key', { cities: [{ listKey: 't:AQ:-7800:0' }] }));
    expect(r.status, r.text).toBe(400);
    expect(r.body.error?.code).toBe('INVALID_INPUT');
    expect(await tripsNamed('ZQPL6 I5 key')).toBe(0);
    expect(calls).toHaveLength(0);
  });
  it('a listed PF city (0 calls) and a typed PF town (1 call) are still accepted', async () => {
    const listed = detailOf(await api.create(item('I5 listed', { cities: [{ listKey: PAPEETE.key }] })), 201);
    expect(listed.cities).toEqual([{ name: 'Papeete', parentKind: 'territory', code: 'PF', source: 'list', visitedOn: null, visitedUntil: null, onList: true }]);
    expect(calls).toHaveLength(0);
    const typed = detailOf(await api.create(item('I5 typed', { cities: [{ parentKind: 'territory', code: 'PF', name: 'Zqtown' }] })), 201);
    expect(typed.cities).toEqual([{ name: 'Zqtown', parentKind: 'territory', code: 'PF', source: 'geocoded', visitedOn: null, visitedUntil: null, onList: true }]);
    expect(calls).toHaveLength(1);
    expect(calls[0].searchParams.get('countrycodes')).toBe('pf');
  });
});

describe('PL6-I6: money is untouched by an AQ save', () => {
  it('budget, lines and charges are byte-identical', async () => {
    const d = detailOf(await api.create(item('I6', { budget: '100' })), 201);
    await q(`INSERT INTO accounts (id, name, type, track_transactions) VALUES ('zqpl6_acct', 'ZQPL6 Card', 'credit', TRUE)`);
    const lineId = (await one(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, 'hotel', 'ZQPL6 Line', 10) RETURNING id`, [d.id])).id;
    const txId = (await one(
      `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category)
       VALUES ('zqpl6-1', 'zqpl6_acct', '2001-03-02', 5, 'ZQPL6 POS', 'ZQPL6 Goods', 'Travel') RETURNING id`)).id;
    await q('INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ($1, $2, $3)', [d.id, lineId, txId]);
    const money = async () => JSON.stringify((await q(`
      SELECT (SELECT budget::text FROM trips WHERE id = $1) AS budget,
             (SELECT json_agg(row_to_json(l) ORDER BY l.id) FROM trip_lines l WHERE l.trip_id = $1) AS lines,
             (SELECT json_agg(row_to_json(c) ORDER BY c.transaction_id) FROM trip_charges c WHERE c.trip_id = $1) AS charges`, [d.id])).rows);
    const before = await money();
    const after = await api.patch(d.id, { places: [AQ] });
    expect(after.status, after.text).toBe(200);
    expect(await money()).toBe(before);
  });
});

describe('PL6-I7: the map', () => {
  it('an AQ fact, counts.territories 1, counts.countries unchanged; a planned AQ is a planned fact', async () => {
    await q(`DELETE FROM trips WHERE name LIKE 'ZQPL6%'`);
    const past = detailOf(await api.create(item('I7 past', { memberIds: [bob], places: [AQ, { kind: 'country', code: 'CL' }] })), 201);
    const planned = detailOf(await api.create(item('I7 planned', { memberIds: [ann], start: '2099', end: '2099', places: [AQ] })), 201);
    const map = await mapOf();
    expect(map.facts.filter((f) => f.memberId === bob)).toEqual([
      { memberId: bob, kind: 'country', code: 'CL', status: 'visited', itemId: past.id, label: '2001' },
      { memberId: bob, kind: 'territory', code: 'AQ', status: 'visited', itemId: past.id, label: '2001' },
    ]);
    expect(map.facts.filter((f) => f.memberId === ann)).toEqual([
      { memberId: ann, kind: 'territory', code: 'AQ', status: 'planned', itemId: planned.id, label: '2099' },
    ]);
    expect(map.members.find((m) => m.id === bob)?.counts).toEqual({ countries: 1, states: 0, parks: 0, territories: 1, cities: 0 });
    // A planned AQ counts nothing; a real 0 is present, never absent.
    expect(map.members.find((m) => m.id === ann)?.counts).toEqual({ countries: 0, states: 0, parks: 0, territories: 0, cities: 0 });
    console.log('PL6-SAMPLE-MAP', JSON.stringify({ members: map.members.filter((m) => m.id === bob || m.id === ann), facts: map.facts.filter((f) => f.memberId === bob || f.memberId === ann) }));
  });
  it('an AQ-only item counts no country', async () => {
    await q(`DELETE FROM trips WHERE name LIKE 'ZQPL6%'`);
    await api.create(item('I7 only', { memberIds: [bob], places: [AQ] }));
    const map = await mapOf();
    expect(map.members.find((m) => m.id === bob)?.counts).toEqual({ countries: 0, states: 0, parks: 0, territories: 1, cities: 0 });
  });
});

describe('PL6-I8: PATCH round-trip and delete', () => {
  it('AQ added, kept beside another territory, removed; the delete takes the row with the item', async () => {
    const d = detailOf(await api.create(item('I8', { places: [{ kind: 'territory', code: 'FK' }] })), 201);
    expect(detailOf(await api.patch(d.id, { places: [{ kind: 'territory', code: 'FK' }, AQ] })).places).toEqual([{ ...AQ, visitedOn: null, visitedUntil: null }, { kind: 'territory', code: 'FK', visitedOn: null, visitedUntil: null }]);
    expect(detailOf(await api.patch(d.id, { places: [{ kind: 'territory', code: 'FK' }] })).places).toEqual([{ kind: 'territory', code: 'FK', visitedOn: null, visitedUntil: null }]);
    expect(detailOf(await api.patch(d.id, { places: [AQ] })).places).toEqual([{ ...AQ, visitedOn: null, visitedUntil: null }]);
    expect(await count(`SELECT COUNT(*) AS n FROM trip_places WHERE trip_id = $1 AND place_code = 'AQ'`, [d.id])).toBe(1);
    expect((await api.remove(d.id)).status).toBe(200);
    expect(await count(`SELECT COUNT(*) AS n FROM trip_places WHERE trip_id = $1`, [d.id])).toBe(0);
  });
});
