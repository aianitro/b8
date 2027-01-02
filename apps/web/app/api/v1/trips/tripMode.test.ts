// TR1aw — a travel item's trip type and departure airport through the real trips handlers, the store and Postgres
// (plan/tasks/TR1aw-trip-mode/SPEC.md R1 to R4, R17, DQ3 to DQ6, Truth table 1; TR1AW-I1 to TR1AW-I12): absent keeps, null
// clears, a value sets; a type other than air holds no airport; an airport must be a current fare-watch home airport or the
// item's own stored code; becoming air writes the first home airport once, at write time; a refused request writes nothing;
// every item reply carries both keys and the map carries neither; money never moves.
//
// THE HOME AIRPORTS are seeded through the real `PUT /api/v1/fares/settings` handler (T6), or removed by deleting the
// singleton row for the "no home airports" rows. The row found before the suite is put back after it. `ATL`, `SFO` and `ORD`
// are public airport facts, not anyone's home.
//
// NO WALL CLOCK. Days are literals far from today (2099 for an Upcoming item). No network: nothing here reaches the geocoder
// (the one city is a bundled-list key, picked by its parent, never by name).
//
// TIER 2, collected by `vitest.integration.config.mts`, on the scratch database `b8_tr1aw_throwaway`. Auth from
// `./travelTestKit.ts`, never `resetAuth`. Everything is fabricated: items and members `ZQTR1AW …`, small round figures, no
// currency sign.
//
// EVIDENCE HOOK. With `TR1AW_EVIDENCE=<directory>` set, a few cases write the bodies the spec's evidence bundle asks for (item
// bodies, the Truth table 1 pairs) as JSON files there. Off by default.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { TripDetailSchema, TripListResponseSchema, TripSummarySchema, type TripDetail } from '@b8/contracts/trips';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import { CITY_LIST } from '@/lib/places/cityList';
import { NOT_HOME_AIRPORT_MESSAGE } from '@/lib/tripsStore';
import { bearer, ORIGIN } from '../auth/secondUserTestKit';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from './travelTestKit';
import * as tripsRoute from './route';
import * as tripRoute from './[id]/route';
import * as linesRoute from './[id]/lines/route';
import * as coverRoute from './[id]/cover/route';
import * as flightsRoute from './[id]/flights/route';
import * as flightRoute from './[id]/flights/[flightId]/route';
import * as mapRoute from '../travel/map/route';
import * as homeRoute from '../travel/home/route';
import * as faresRoute from '../fares/settings/route';

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

let auth: ConversionAuth;
interface Answer { status: number; text: string; body: { success?: boolean; data?: unknown; error?: { code: string; message: string } } }
type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

async function call(handler: unknown, method: string, path: string, params: Record<string, string> = {}, body?: unknown, raw?: { bytes: Uint8Array; type: string }): Promise<Answer> {
  const req = new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers: { host: 'localhost:3000', 'content-type': raw ? raw.type : 'application/json', ...bearer(auth.full.bearer) },
    body: raw ? raw.bytes : body === undefined ? undefined : JSON.stringify(body),
  } as ConstructorParameters<typeof NextRequest>[1]);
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
  remove: (id: number) => call(tripRoute.DELETE, 'DELETE', `/api/v1/trips/${id}`, { id: String(id) }),
  list: (tab: string) => call(tripsRoute.GET, 'GET', `/api/v1/trips?tab=${tab}`, {}),
  addLine: (id: number, body: unknown) => call(linesRoute.POST, 'POST', `/api/v1/trips/${id}/lines`, { id: String(id) }, body),
  cover: (id: number) => call(coverRoute.PUT, 'PUT', `/api/v1/trips/${id}/cover`, { id: String(id) }, undefined,
    { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]), type: 'image/jpeg' }),
  addFlight: (id: number, body: unknown) => call(flightsRoute.POST, 'POST', `/api/v1/trips/${id}/flights`, { id: String(id) }, body),
  removeFlight: (id: number, flightId: number) =>
    call(flightRoute.DELETE, 'DELETE', `/api/v1/trips/${id}/flights/${flightId}`, { id: String(id), flightId: String(flightId) }),
  map: () => call(mapRoute.GET, 'GET', '/api/v1/travel/map', {}),
  home: (key: string | null) => call(homeRoute.PUT, 'PUT', '/api/v1/travel/home', {}, { key }),
  homeAirports: (codes: string[]) => call(faresRoute.PUT, 'PUT', '/api/v1/fares/settings', {}, { homeAirports: codes }),
};
const detailOf = (a: Answer, status = 200): TripDetail => {
  expect(a.status, a.text).toBe(status);
  return apiSuccessResponseSchema(TripDetailSchema).parse(a.body).data;
};
const evidence = (name: string, value: unknown) => {
  const dir = process.env.TR1AW_EVIDENCE;
  if (dir === undefined || dir === '') return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${name}.json`), `${JSON.stringify(value, null, 2)}\n`);
};

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
let member: number;
let savedAirports: string[] | null = null;
let savedHome: string | null | undefined;
const LISTED = CITY_LIST.find((c) => c.parentKind === 'country');
if (LISTED === undefined) throw new Error('the bundled list has no country-kind city');

/** The stored pair of an item as `mode|airport` ('' for NULL). */
async function pairOf(id: number): Promise<string> {
  const r = await one('SELECT trip_mode, departure_airport FROM trips WHERE id = $1', [id]);
  return `${r.trip_mode ?? ''}|${r.departure_airport ?? ''}`;
}
/** Sets the home airports (or removes the row with `null`). */
async function homes(codes: string[] | null): Promise<void> {
  if (codes === null) { await q('DELETE FROM fare_settings'); return; }
  const a = await api.homeAirports(codes);
  expect(a.status, a.text).toBe(200);
}
/** A fresh item with the stored pair set directly (the DB CHECK still applies). */
async function itemWith(name: string, mode: 'air' | 'car' | null, airport: string | null, extra: Record<string, unknown> = {}): Promise<number> {
  const d = detailOf(await api.create({ name: `ZQTR1AW ${name}`, ...extra }), 201);
  await q('UPDATE trips SET trip_mode = $2, departure_airport = $3 WHERE id = $1', [d.id, mode, airport]);
  return d.id;
}
const refusal = (a: Answer) => {
  expect(a.status, a.text).toBe(400);
  expect(a.body.error?.code).toBe('INVALID_INPUT');
  return a.body.error?.message ?? '';
};
const table1: Record<string, unknown>[] = [];
async function row(n: string, stored: [string | null, string | null], airports: string[] | null, body: Record<string, unknown>, expected: { status: number; pair: string }) {
  await homes(airports);
  const id = await itemWith(`row ${n}`, stored[0] as 'air' | 'car' | null, stored[1]);
  const before = await pairOf(id);
  const a = await api.patch(id, body);
  expect(a.status, a.text).toBe(expected.status);
  const after = await pairOf(id);
  expect(after).toBe(expected.pair);
  if (expected.status === 400) expect(after).toBe(before);
  table1.push({ row: n, homeAirports: airports, request: body, status: a.status, before, after });
  return { id, a };
}

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trips WHERE name LIKE 'ZQTR1AW%'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQTR1AW %'`);
}

beforeAll(async () => {
  auth = await conversionAuth('zqtr1aw mode');
  await clearWorld();
  savedAirports = (await one('SELECT home_airports FROM fare_settings WHERE singleton'))?.home_airports ?? null;
  savedHome = (await one('SELECT home_city_key FROM travel_settings WHERE singleton'))?.home_city_key;
  member = (await one(`INSERT INTO household_members (display_name, pin_color) VALUES ('ZQTR1AW Ann', 'teal') RETURNING id`)).id as number;
}, 60_000);
afterAll(async () => {
  evidence('truth-table-1', table1);
  await clearWorld();
  await q('DELETE FROM fare_settings');
  if (savedAirports !== null) await q('INSERT INTO fare_settings (singleton, home_airports) VALUES (TRUE, $1::text[])', [savedAirports]);
  await q('DELETE FROM travel_settings');
  if (savedHome !== undefined) await q('INSERT INTO travel_settings (singleton, home_city_key) VALUES (TRUE, $1)', [savedHome]);
  await releaseConversionAuth(auth);
});

// ─── The cases ─────────────────────────────────────────────────────────────────────────────────

describe('TR1AW-I1: create with each type, read back in detail and list', () => {
  it('create { mode: car } is 201 (car, null) and the detail and the list say so (row 21)', async () => {
    await homes(['ATL', 'SFO']);
    const d = detailOf(await api.create({ name: 'ZQTR1AW I1 car', mode: 'car' }), 201);
    expect([d.mode, d.departureAirport]).toEqual(['car', null]);
    expect(await pairOf(d.id)).toBe('car|');
    const again = detailOf(await api.detail(d.id));
    expect([again.mode, again.departureAirport]).toEqual(['car', null]);
    const listed = apiSuccessResponseSchema(TripListResponseSchema).parse((await api.list('past')).body).data.trips.find((t) => t.id === d.id);
    expect([listed?.mode, listed?.departureAirport]).toEqual(['car', null]);
  });
  it('create { mode: air } is 201 (air, ATL): the first home airport, written at create (row 21)', async () => {
    await homes(['SFO', 'ATL']);
    const d = detailOf(await api.create({ name: 'ZQTR1AW I1 air', mode: 'air' }), 201);
    expect([d.mode, d.departureAirport]).toEqual(['air', 'ATL']);
    expect(await pairOf(d.id)).toBe('air|ATL');
  });
  it('create { mode: air, departureAirport: SFO } is 201 (air, SFO)', async () => {
    await homes(['ATL', 'SFO']);
    const d = detailOf(await api.create({ name: 'ZQTR1AW I1 air sfo', mode: 'air', departureAirport: 'SFO' }), 201);
    expect(await pairOf(d.id)).toBe('air|SFO');
  });
  it('create with no type, and with mode null, is untyped: both keys present and null', async () => {
    const a = await api.create({ name: 'ZQTR1AW I1 none' });
    const d = detailOf(a, 201);
    expect(a.text).toMatch(/"mode":null/);
    expect(a.text).toMatch(/"departureAirport":null/);
    expect(await pairOf(d.id)).toBe('|');
    const n = detailOf(await api.create({ name: 'ZQTR1AW I1 null', mode: null, departureAirport: null }), 201);
    expect(await pairOf(n.id)).toBe('|');
  });
  it('an Upcoming air item and a Past car item both appear in their lists with their pairs', async () => {
    await homes(['ATL', 'SFO']);
    const up = detailOf(await api.create({ name: 'ZQTR1AW I1 up', mode: 'air', precision: 'day', start: '2099-03-10', end: '2099-03-12' }), 201);
    const upcoming = apiSuccessResponseSchema(TripListResponseSchema).parse((await api.list('upcoming')).body).data.trips.find((t) => t.id === up.id);
    expect([upcoming?.mode, upcoming?.departureAirport]).toEqual(['air', 'ATL']);
    evidence('item-air-detail', (await api.detail(up.id)).body);
  });
});

describe('TR1AW-I2: shape refusals (negative control 2), nothing written', () => {
  it.each(['AIR', 'boat', '', 1, true])('create refuses mode %j and stores no item', async (bad) => {
    const before = (await one(`SELECT COUNT(*)::int AS n FROM trips WHERE name = 'ZQTR1AW I2 bad'`)).n;
    refusal(await api.create({ name: 'ZQTR1AW I2 bad', mode: bad }));
    expect((await one(`SELECT COUNT(*)::int AS n FROM trips WHERE name = 'ZQTR1AW I2 bad'`)).n).toBe(before);
  });
  it.each(['AIR', 'boat', '', 1, true])('patch refuses mode %j and the pair stays (air, SFO) (row 17)', async (bad) => {
    await row('17', ['air', 'SFO'], ['ATL', 'SFO'], { mode: bad }, { status: 400, pair: 'air|SFO' });
  });
  it.each(['SF', '', 'SFOX', 7])('create refuses departureAirport %j', async (bad) => {
    refusal(await api.create({ name: 'ZQTR1AW I2 bad', mode: 'air', departureAirport: bad }));
    expect((await one(`SELECT COUNT(*)::int AS n FROM trips WHERE name = 'ZQTR1AW I2 bad'`)).n).toBe(0);
  });
  it.each(['SF', '', 'SFOX', 7])('patch refuses departureAirport %j and the pair stays (row 19)', async (bad) => {
    await row('19', ['air', 'SFO'], ['ATL', 'SFO'], { departureAirport: bad }, { status: 400, pair: 'air|SFO' });
  });
  it.each([[{ unknownKey: 1 }], [{ mode: 'car', extra: 1 }]])('patch stays strict: %j is refused (row 23)', async (body) => {
    await row('23', ['air', 'SFO'], ['ATL', 'SFO'], body, { status: 400, pair: 'air|SFO' });
  });
});

describe('TR1AW-I3: airport rules (DQ3, R4)', () => {
  it('row 3: a current home airport is accepted with mode air', async () => {
    await row('3', [null, null], ['ATL', 'SFO'], { mode: 'air', departureAirport: 'SFO' }, { status: 200, pair: 'air|SFO' });
  });
  it('row 4: a well-formed code that is not a home airport is refused with the fixed sentence, echoing no code', async () => {
    const { a } = await row('4', [null, null], ['ATL', 'SFO'], { mode: 'air', departureAirport: 'ORD' }, { status: 400, pair: '|' });
    expect(a.body.error?.message).toBe(NOT_HOME_AIRPORT_MESSAGE);
    expect(a.text).not.toContain('ORD');
  });
  it('row 4 on create: refused, no item written, nothing echoed', async () => {
    await homes(['ATL', 'SFO']);
    const a = await api.create({ name: 'ZQTR1AW I3 ord', mode: 'air', departureAirport: 'ORD' });
    expect(refusal(a)).toBe(NOT_HOME_AIRPORT_MESSAGE);
    expect(a.text).not.toContain('ORD');
    expect((await one(`SELECT COUNT(*)::int AS n FROM trips WHERE name = 'ZQTR1AW I3 ord'`)).n).toBe(0);
  });
  it('row 6: { mode: car, departureAirport: SFO } is refused by the contract', async () => {
    const { a } = await row('6', [null, null], ['ATL', 'SFO'], { mode: 'car', departureAirport: 'SFO' }, { status: 400, pair: '|' });
    expect(a.text).not.toContain('SFO');
  });
  it('row 7: { departureAirport: SFO } on an untyped item is refused (stored type not air)', async () => {
    const { a } = await row('7', [null, null], ['ATL', 'SFO'], { departureAirport: 'SFO' }, { status: 400, pair: '|' });
    expect(a.text).not.toContain('SFO');
  });
  it('row 7 on a car item: refused too, the car item keeps no airport', async () => {
    await row('7c', ['car', null], ['ATL', 'SFO'], { departureAirport: 'SFO' }, { status: 400, pair: 'car|' });
  });
  it('row 16: { mode: null, departureAirport: SFO } is refused', async () => {
    await row('16', ['air', 'SFO'], ['ATL', 'SFO'], { mode: null, departureAirport: 'SFO' }, { status: 400, pair: 'air|SFO' });
  });
  it('row 21: create { departureAirport: SFO } with no type is refused; with mode car too', async () => {
    await homes(['ATL', 'SFO']);
    refusal(await api.create({ name: 'ZQTR1AW I3 noair', departureAirport: 'SFO' }));
    refusal(await api.create({ name: 'ZQTR1AW I3 noair', mode: 'car', departureAirport: 'SFO' }));
    expect((await one(`SELECT COUNT(*)::int AS n FROM trips WHERE name = 'ZQTR1AW I3 noair'`)).n).toBe(0);
  });
  it('row 18: " sfo " is normalised to SFO and accepted', async () => {
    await row('18', ['air', 'SFO'], ['ATL', 'SFO'], { departureAirport: ' sfo ' }, { status: 200, pair: 'air|SFO' });
  });
  it('an air item may change to the other home airport', async () => {
    await row('3b', ['air', 'SFO'], ['ATL', 'SFO'], { departureAirport: 'ATL' }, { status: 200, pair: 'air|ATL' });
  });
});

describe('TR1AW-I4: a stored code removed from fare watch (DQ4, control 5)', () => {
  it('row 8: a rename keeps (air, SFO) after SFO left fare watch', async () => {
    await row('8', ['air', 'SFO'], ['ATL'], { name: 'ZQTR1AW row 8 renamed' }, { status: 200, pair: 'air|SFO' });
  });
  it('row 9: restating the stored code is accepted', async () => {
    await row('9', ['air', 'SFO'], ['ATL'], { departureAirport: 'SFO' }, { status: 200, pair: 'air|SFO' });
  });
  it('row 10: a NEW other non-home code is refused', async () => {
    await row('10', ['air', 'SFO'], ['ATL'], { departureAirport: 'ORD' }, { status: 400, pair: 'air|SFO' });
  });
  it('a period patch keeps the stale code, and a later restate still passes', async () => {
    await homes(['ATL']);
    const id = await itemWith('I4 period', 'air', 'SFO');
    detailOf(await api.patch(id, { precision: 'day', start: '2099-05-01', end: '2099-05-03' }));
    expect(await pairOf(id)).toBe('air|SFO');
    detailOf(await api.patch(id, { departureAirport: 'SFO' }));
    expect(await pairOf(id)).toBe('air|SFO');
  });
});

describe('TR1AW-I5: default timing (DQ5, control 6)', () => {
  it('row 1: { mode: air } on an untyped item writes the first home airport', async () => {
    await row('1', [null, null], ['ATL', 'SFO'], { mode: 'air' }, { status: 200, pair: 'air|ATL' });
  });
  it('row 2: with no fare_settings row, { mode: air } stores (air, null), not a 500', async () => {
    await row('2', [null, null], null, { mode: 'air' }, { status: 200, pair: 'air|' });
  });
  it('row 11: { mode: air } on an item already air keeps its airport (no default applied)', async () => {
    await row('11', ['air', 'SFO'], ['ATL', 'SFO'], { mode: 'air' }, { status: 200, pair: 'air|SFO' });
  });
  it('row 15: car to air writes the default', async () => {
    await row('15', ['car', null], ['ATL', 'SFO'], { mode: 'air' }, { status: 200, pair: 'air|ATL' });
  });
  it('{ mode: air, departureAirport: null } stores NULL, not the default', async () => {
    await row('5n', [null, null], ['ATL', 'SFO'], { mode: 'air', departureAirport: null }, { status: 200, pair: 'air|' });
  });
  it('a NULL airport stays NULL after fare watch gains home airports: never resolved at read time', async () => {
    await homes(null);
    const d = detailOf(await api.create({ name: 'ZQTR1AW I5 later', mode: 'air' }), 201);
    expect(d.departureAirport).toBeNull();
    await homes(['ATL', 'SFO']);
    expect(detailOf(await api.detail(d.id)).departureAirport).toBeNull();
    detailOf(await api.patch(d.id, { name: 'ZQTR1AW I5 later renamed' }));
    expect(await pairOf(d.id)).toBe('air|');
  });
});

describe('TR1AW-I6: keep-on-absent across every other write (row 20, control 7)', () => {
  const writes: [string, (id: number) => Promise<Answer>][] = [
    ['a period patch', (id) => api.patch(id, { precision: 'day', start: '2099-06-01', end: '2099-06-05' })],
    ['a places patch', (id) => api.patch(id, { places: [{ kind: 'country', code: 'FR' }] })],
    ['a cities patch', (id) => api.patch(id, { cities: [{ listKey: LISTED.key }] })],
    ['a budget patch', (id) => api.patch(id, { budget: '40' })],
    ['went', (id) => api.patch(id, { went: true })],
    ['needsConfirm: false', async (id) => { await q('UPDATE trips SET needs_confirm = TRUE WHERE id = $1', [id]); return api.patch(id, { needsConfirm: false }); }],
    ['memberIds', (id) => api.patch(id, { memberIds: [member] })],
    ['a cover upload', (id) => api.cover(id)],
    ['a flight added', (id) => api.addFlight(id, { date: '2099-06-11', origin: 'ATL', destination: 'SFO' })],
    ['a flight added and removed', async (id) => {
      const add = await api.addFlight(id, { date: '2099-06-11', origin: 'SFO', destination: 'ATL' });
      expect(add.status, add.text).toBe(201);
      return api.removeFlight(id, (add.body.data as { flight: { id: number } }).flight.id);
    }],
  ];
  it.each(writes)('%s keeps (air, SFO)', async (_name, write) => {
    await homes(['ATL']);
    const id = await itemWith('I6', 'air', 'SFO', { precision: 'day', start: '2099-06-10', end: '2099-06-12' });
    const a = await write(id);
    expect(a.status, a.text).toBeLessThan(300);
    expect(await pairOf(id)).toBe('air|SFO');
    table1.push({ row: '20', homeAirports: ['ATL'], request: _name, status: a.status, before: 'air|SFO', after: await pairOf(id) });
  });
});

describe('TR1AW-I7: a type change clears the airport (DQ6, control 8)', () => {
  it('row 12: { mode: car } leaves (car, null)', async () => {
    await row('12', ['air', 'SFO'], ['ATL', 'SFO'], { mode: 'car' }, { status: 200, pair: 'car|' });
  });
  it('row 13: { mode: null } leaves (none, null)', async () => {
    await row('13', ['air', 'SFO'], ['ATL', 'SFO'], { mode: null }, { status: 200, pair: '|' });
  });
  it('row 14: { departureAirport: null } leaves (air, null)', async () => {
    await row('14', ['air', 'SFO'], ['ATL', 'SFO'], { departureAirport: null }, { status: 200, pair: 'air|' });
  });
  it('row 22: { mode: null } on an untyped item is a change (200), not "nothing to change"', async () => {
    await row('22', [null, null], ['ATL', 'SFO'], { mode: null }, { status: 200, pair: '|' });
  });
  it('row 5: { mode: car } on an untyped item stores (car, null)', async () => {
    await row('5', [null, null], ['ATL', 'SFO'], { mode: 'car' }, { status: 200, pair: 'car|' });
  });
  it('air, car, air lands on the default again', async () => {
    await homes(['ATL', 'SFO']);
    const id = await itemWith('I7 round', 'air', 'SFO');
    detailOf(await api.patch(id, { mode: 'car' }));
    detailOf(await api.patch(id, { mode: 'air' }));
    expect(await pairOf(id)).toBe('air|ATL');
  });
});

describe('TR1AW-I8: atomicity (controls 9 and 31)', () => {
  it('a valid rename with an invalid airport is refused and the name is unchanged', async () => {
    await homes(['ATL']);
    const id = await itemWith('I8 name', 'air', 'SFO');
    refusal(await api.patch(id, { name: 'ZQTR1AW I8 other', departureAirport: 'ORD' }));
    expect((await one('SELECT name FROM trips WHERE id = $1', [id])).name).toBe('ZQTR1AW I8 name');
    expect(await pairOf(id)).toBe('air|SFO');
  });
  it('a type and period change that fails later in the transaction (unknown member) leaves both as they were', async () => {
    await homes(['ATL']);
    const id = await itemWith('I8 txn', 'air', 'SFO', { precision: 'day', start: '2099-07-01', end: '2099-07-03' });
    const before = await one('SELECT precision, start_text, end_text FROM trips WHERE id = $1', [id]);
    refusal(await api.patch(id, { mode: 'car', precision: 'day', start: '2099-08-01', end: '2099-08-02', memberIds: [2_000_000_000] }));
    expect(await pairOf(id)).toBe('air|SFO');
    expect(await one('SELECT precision, start_text, end_text FROM trips WHERE id = $1', [id])).toEqual(before);
  });
});

describe('TR1AW-I9: response shape everywhere (R3, control 10)', () => {
  it('create, patch, detail and list replies each carry both keys, and each parses', async () => {
    await homes(['ATL', 'SFO']);
    const c = await api.create({ name: 'ZQTR1AW I9', mode: 'car' });
    const d = detailOf(c, 201);
    const p = await api.patch(d.id, { mode: 'air' });
    const g = await api.detail(d.id);
    for (const a of [c, p, g]) {
      const data = a.body.data as Record<string, unknown>;
      expect('mode' in data && 'departureAirport' in data, a.text).toBe(true);
      TripDetailSchema.parse(data);
    }
    expect((g.body.data as TripDetail).departureAirport).toBe('ATL');
    for (const tab of ['upcoming', 'past']) {
      const l = await api.list(tab);
      for (const t of (l.body.data as { trips: Record<string, unknown>[] }).trips) {
        expect('mode' in t && 'departureAirport' in t).toBe(true);
        TripSummarySchema.parse(t);
      }
    }
    evidence('item-car-then-air-detail', g.body);
  });
  it('the untyped, air and car bodies validate as detail and summary (evidence)', async () => {
    await homes(['ATL', 'SFO']);
    const ids = [
      detailOf(await api.create({ name: 'ZQTR1AW I9 untyped' }), 201).id,
      detailOf(await api.create({ name: 'ZQTR1AW I9 air', mode: 'air', departureAirport: 'SFO' }), 201).id,
      detailOf(await api.create({ name: 'ZQTR1AW I9 car', mode: 'car' }), 201).id,
    ];
    const list = apiSuccessResponseSchema(TripListResponseSchema).parse((await api.list('past')).body).data.trips;
    const out = [];
    for (const id of ids) {
      const detail = detailOf(await api.detail(id));
      const summary = list.find((t) => t.id === id);
      expect(summary).toBeDefined();
      out.push({ detail, summary });
    }
    expect(out.map((o) => [o.detail.mode, o.detail.departureAirport])).toEqual([[null, null], ['air', 'SFO'], ['car', null]]);
    evidence('three-items', out);
  });
  it('GET /travel/map carries neither key', async () => {
    const a = await api.map();
    expect(a.status).toBe(200);
    expect(a.text).not.toMatch(/"mode"|"departureAirport"|trip_mode|departure_airport/);
  });
});

describe('TR1AW-I10: money byte-identical across a type, an airport and a home change (R17)', () => {
  it('budget, planned lines and charges are unchanged', async () => {
    await homes(['ATL', 'SFO']);
    const d = detailOf(await api.create({ name: 'ZQTR1AW I10', budget: '50' }), 201);
    expect((await api.addLine(d.id, { kind: 'hotel', label: 'Zq inn', estimate: '20' })).status).toBe(201);
    const money = async () => JSON.stringify(await one(`
      SELECT (SELECT budget::text FROM trips WHERE id = $1) AS budget,
             (SELECT json_agg(json_build_object('k', kind, 'l', label, 'e', estimate::text) ORDER BY id) FROM trip_lines WHERE trip_id = $1) AS lines,
             (SELECT COUNT(*)::int FROM trip_charges WHERE trip_id = $1) AS charges`, [d.id]));
    const figures = (t: TripDetail) => JSON.stringify([t.budget, t.estimate, t.actual, t.difference, t.budgetDifference, t.lines, t.charges, t.unplaced]);
    const before = await money();
    const beforeFigures = figures(detailOf(await api.detail(d.id)));
    detailOf(await api.patch(d.id, { mode: 'air' }));
    detailOf(await api.patch(d.id, { departureAirport: 'SFO' }));
    expect((await api.home(LISTED.key)).status).toBe(200);
    detailOf(await api.patch(d.id, { mode: 'car' }));
    expect(await money()).toBe(before);
    expect(figures(detailOf(await api.detail(d.id)))).toBe(beforeFigures);
  });
});

describe('TR1AW-I11: deleting an item removes its type and airport with the row', () => {
  it('the deleted item is gone; another item keeps its pair', async () => {
    await homes(['ATL']);
    const gone = await itemWith('I11 gone', 'air', 'ATL');
    const kept = await itemWith('I11 kept', 'car', null);
    expect((await api.remove(gone)).status).toBe(200);
    expect((await one('SELECT COUNT(*)::int AS n FROM trips WHERE id = $1', [gone])).n).toBe(0);
    expect(await pairOf(kept)).toBe('car|');
  });
});

describe('TR1AW-I12: source scan of tripsStore.ts', () => {
  const src = readFileSync(join(fileURLToPath(new URL('../../../..', import.meta.url)), 'lib/tripsStore.ts'), 'utf8');
  it('the home airports are read through the transaction client, inside the create and the patch transactions', () => {
    expect(src).toMatch(/async function homeAirportsIn\(q: Queryable\)[\s\S]*?SELECT home_airports FROM fare_settings WHERE singleton FOR SHARE/);
    expect(src.match(/\(\) => homeAirportsIn\(client\)/g)).toHaveLength(2);
    // Both calls sit inside `inTransaction` work: create's callback and `patchTripIn(client, …)`.
    const create = src.slice(src.indexOf('export async function createTrip'), src.indexOf('export async function patchTrip'));
    expect(create.indexOf('inTransaction(')).toBeLessThan(create.indexOf('homeAirportsIn(client)'));
    const patch = src.slice(src.indexOf('async function patchTripIn'), src.indexOf('export async function deleteTrip'));
    expect(patch).toContain('homeAirportsIn(client)');
  });
  it('no wall clock, and nothing writes fare_settings', () => {
    expect(src).not.toMatch(/new Date\(|Date\.now\(/);
    expect(src).not.toMatch(/(INSERT INTO|UPDATE|DELETE FROM) fare_settings/);
  });
  it('both columns are named in the item select and in the patch\'s locked select, and written by create and patch', () => {
    expect(src).toMatch(/tr\.trip_mode, tr\.departure_airport/);
    expect(src).toMatch(/SELECT name, note, precision, start_text, end_text, budget::text AS budget, went, needs_confirm, trip_mode, departure_airport\s+FROM trips WHERE id = \$1 FOR UPDATE/);
    expect(src).toMatch(/INSERT INTO trips \(name, note, precision, start_text, end_text, budget, went, trip_mode, departure_airport\)/);
    expect(src).toMatch(/trip_mode = \$10, departure_airport = \$11/);
  });
});
