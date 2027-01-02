// TR1aw — the household's home city through the real `GET` / `PUT /api/v1/travel/home` handlers, the store and Postgres
// (plan/tasks/TR1aw-trip-mode/SPEC.md R5, R6, R15, DQ2, DQ9; TR1AW-H1 to TR1AW-H11): nothing stored answers `{ home: null }`; a
// bundled-list key is stored and answered in the search-result shape with no coordinates; every malformed or unknown body is
// the one fixed sentence with nothing stored and nothing echoed; `null` clears and a repeated PUT is idempotent; the caller is
// checked first; both household users read the same body; the home point is exactly the point a listed city on an item
// stores, and the two collapse on the Route; a stale stored key reads as not set; fare watch is untouched.
//
// THE KEY IS DERIVED AT RUN TIME: the first country-kind entry of the bundled list (never hard-coded, never anyone's home).
// No network: the home setting reads the bundled list only, so nothing is stubbed.
//
// TIER 2, collected by `vitest.integration.config.mts`, on the scratch database `b8_tr1aw_throwaway`. Auth from
// `../trips/travelTestKit.ts`, never `resetAuth`. The second household user is the kit's giver row with a token of its own,
// revoked after the suite. The rows found in `travel_settings` and `fare_settings` before the suite are put back after it.
//
// EVIDENCE HOOK. With `TR1AW_EVIDENCE=<directory>` set, the GET/PUT exchange and every refusal body are written there.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { TRAVEL_HOME_INVALID_MESSAGE, TravelHomeResponseSchema } from '@b8/contracts/travelHome';
import { TripDetailSchema } from '@b8/contracts/trips';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import { CITY_LIST } from '@/lib/places/cityList';
import { loadHomeCity } from '@/lib/travelHomeStore';
import { loadTripRoutePoints } from '@/lib/travel/routePoints';
import { routeStops } from '@/lib/travel/routeStops';
import { ROUTES } from '@/lib/giftSurfaceRegistry';
import { bearer, ORIGIN } from '../auth/secondUserTestKit';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from '../trips/travelTestKit';
import * as homeRoute from './home/route';
import * as tripsRoute from '../trips/route';
import * as faresRoute from '../fares/settings/route';

const WEB = fileURLToPath(new URL('../../../..', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');

let auth: ConversionAuth;
let giver: { bearer: string };
interface Answer { status: number; text: string; body: { success?: boolean; data?: unknown; error?: { code: string; message: string } } }
type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

async function call(handler: unknown, method: string, path: string, token: string | null, body?: unknown, rawBody?: string): Promise<Answer> {
  const req = new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers: { host: 'localhost:3000', 'content-type': 'application/json', ...(token === null ? {} : bearer(token)) },
    body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
  } as ConstructorParameters<typeof NextRequest>[1]);
  const r = await (handler as Handler)(req, { params: Promise.resolve({}) });
  const text = await r.text();
  let parsed = {};
  try { parsed = JSON.parse(text); } catch { /* no body */ }
  return { status: r.status, text, body: parsed };
}
const get = (token: string | null = auth.full.bearer) => call(homeRoute.GET, 'GET', '/api/v1/travel/home', token);
const put = (body: unknown, token: string | null = auth.full.bearer, rawBody?: string) => call(homeRoute.PUT, 'PUT', '/api/v1/travel/home', token, body, rawBody);
const homeOf = (a: Answer) => {
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TravelHomeResponseSchema).parse(a.body).data.home;
};
const stored = async () => (await db.query('SELECT singleton, home_city_key FROM travel_settings ORDER BY singleton')).rows;
const evidence = (name: string, value: unknown) => {
  const dir = process.env.TR1AW_EVIDENCE;
  if (dir === undefined || dir === '') return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${name}.json`), `${JSON.stringify(value, null, 2)}\n`);
};

const FIRST = CITY_LIST.find((c) => c.parentKind === 'country');
const SECOND = CITY_LIST.filter((c) => c.parentKind === 'country')[1];
if (FIRST === undefined || SECOND === undefined) throw new Error('the bundled list has fewer than two country-kind cities');
let savedHome: string | null | undefined;
let savedAirports: string[] | null = null;

beforeAll(async () => {
  auth = await conversionAuth('zqtr1aw home');
  // The giver row has no passkey; a fabricated 'invitation' credential lets it hold a token (removed again in afterAll).
  await db.query(
    `INSERT INTO webauthn_credentials (credential_id, public_key, sign_count, enrolled_via, user_id)
     VALUES ('zqtr1aw-home-giver', '\\x01'::bytea, 0, 'invitation', $1) ON CONFLICT DO NOTHING`, [auth.giverId]);
  const t = await createPersonalToken({ label: 'zqtr1aw home giver', scope: 'full', userId: auth.giverId });
  giver = { bearer: t.token };
  savedHome = (await db.query('SELECT home_city_key FROM travel_settings WHERE singleton')).rows[0]?.home_city_key;
  savedAirports = (await db.query('SELECT home_airports FROM fare_settings WHERE singleton')).rows[0]?.home_airports ?? null;
  await db.query('DELETE FROM travel_settings');
  await db.query(`DELETE FROM trips WHERE name LIKE 'ZQTR1AW H%'`);
}, 60_000);
afterAll(async () => {
  await db.query(`DELETE FROM trips WHERE name LIKE 'ZQTR1AW H%'`);
  await db.query('DELETE FROM travel_settings');
  if (savedHome !== undefined) await db.query('INSERT INTO travel_settings (singleton, home_city_key) VALUES (TRUE, $1)', [savedHome]);
  await db.query('DELETE FROM fare_settings');
  if (savedAirports !== null) await db.query('INSERT INTO fare_settings (singleton, home_airports) VALUES (TRUE, $1::text[])', [savedAirports]);
  await db.query(`DELETE FROM auth_sessions WHERE credential_id = 'zqtr1aw-home-giver'`);
  await db.query(`DELETE FROM webauthn_credentials WHERE credential_id = 'zqtr1aw-home-giver'`);
  await releaseConversionAuth(auth);
});

describe('TR1AW-H1: nothing stored', () => {
  it('GET with no row answers { home: null }', async () => {
    await db.query('DELETE FROM travel_settings');
    expect(homeOf(await get())).toBeNull();
  });
  it('GET with a row holding a NULL key answers { home: null }', async () => {
    await db.query('INSERT INTO travel_settings (singleton, home_city_key) VALUES (TRUE, NULL)');
    expect(homeOf(await get())).toBeNull();
    await db.query('DELETE FROM travel_settings');
  });
});

describe('TR1AW-H2: PUT a list key, GET it back', () => {
  it('PUT answers the search-result shape for the key; GET answers the same; no coordinates anywhere', async () => {
    const p = await put({ key: FIRST.key });
    const h = homeOf(p);
    expect(h).toEqual({ key: FIRST.key, name: FIRST.name, parentKind: 'country', code: FIRST.code, label: expect.any(String) });
    const g = await get();
    expect(homeOf(g)).toEqual(h);
    for (const a of [p, g]) expect(a.text).not.toMatch(/"lat"|"lon"|"pop"|latitude|longitude/);
    expect(await stored()).toEqual([{ singleton: true, home_city_key: FIRST.key }]);
    evidence('home-put', { request: { key: FIRST.key }, response: p.body });
    evidence('home-get', g.body);
  });
  it('a second PUT of another key replaces it (one row, never a second)', async () => {
    homeOf(await put({ key: SECOND.key }));
    expect(await stored()).toEqual([{ singleton: true, home_city_key: SECOND.key }]);
  });
});

describe('TR1AW-H3: refusals (negative control 11), one fixed sentence, nothing stored', () => {
  const cases: [string, unknown, string?][] = [
    ['a malformed key', { key: 'paris' }],
    ['a well-formed key the list lacks', { key: 'c:ZZ:1:1' }],
    ['an empty string', { key: '' }],
    ['a number', { key: 7 }],
    ['an extra key', { key: null, extra: 1 }],
    ['an empty body', {}],
    ['a non-JSON body', undefined, 'zq not json'],
  ];
  const bodies: Record<string, unknown> = {};
  it.each(cases)('%s is 400 INVALID_INPUT with the fixed sentence', async (name, body, raw) => {
    homeOf(await put({ key: FIRST.key }));
    const a = await put(body, auth.full.bearer, raw);
    expect(a.status, a.text).toBe(400);
    expect(a.body.error).toEqual({ code: 'INVALID_INPUT', message: TRAVEL_HOME_INVALID_MESSAGE });
    expect(a.text).not.toMatch(/paris|ZZ|extra|zq not json/);
    expect(await stored()).toEqual([{ singleton: true, home_city_key: FIRST.key }]);
    bodies[name] = a.body;
    evidence('home-refusals', bodies);
  });
});

describe('TR1AW-H4: clear and idempotence', () => {
  it('PUT { key: null } clears: GET answers { home: null }', async () => {
    homeOf(await put({ key: FIRST.key }));
    expect(homeOf(await put({ key: null }))).toBeNull();
    expect(homeOf(await get())).toBeNull();
    expect(await stored()).toEqual([{ singleton: true, home_city_key: null }]);
  });
  it('the same PUT twice answers the same body and leaves the same single row', async () => {
    const a = await put({ key: FIRST.key });
    const b = await put({ key: FIRST.key });
    expect(b.text).toBe(a.text);
    expect(await stored()).toEqual([{ singleton: true, home_city_key: FIRST.key }]);
  });
});

describe('TR1AW-H5: caller rules', () => {
  it('no token: GET and PUT are refused 401, nothing stored', async () => {
    homeOf(await put({ key: FIRST.key }));
    expect((await get(null)).status).toBe(401);
    expect((await put({ key: SECOND.key }, null)).status).toBe(401);
    expect(await stored()).toEqual([{ singleton: true, home_city_key: FIRST.key }]);
  });
  it('a read-scope token may GET', async () => {
    expect(homeOf(await get(auth.read.bearer))?.key).toBe(FIRST.key);
  });
  it('a read-scope token is refused 403 on PUT before the body is read (even a malformed body)', async () => {
    const a = await put({ key: SECOND.key }, auth.read.bearer);
    expect(a.status).toBe(403);
    expect(a.body.error?.code).toBe('INSUFFICIENT_SCOPE');
    const b = await put(undefined, auth.read.bearer, 'zq not json');
    expect(b.status).toBe(403);
    expect(await stored()).toEqual([{ singleton: true, home_city_key: FIRST.key }]);
  });
});

describe('TR1AW-H6: both household users read the same body', () => {
  it('the owner and the second user get byte-identical GET bodies', async () => {
    homeOf(await put({ key: FIRST.key }));
    const a = await get(auth.full.bearer);
    const b = await get(giver.bearer);
    expect(b.status).toBe(200);
    expect(b.text).toBe(a.text);
  });
  it('a PUT by the second user is what the owner then reads', async () => {
    homeOf(await put({ key: SECOND.key }, giver.bearer));
    expect(homeOf(await get(auth.full.bearer))?.key).toBe(SECOND.key);
  });
});

describe('TR1AW-H7: the home point is a listed city\'s point (R6, DQ2)', () => {
  it('equals the point stored for a city created with the same listKey, unrounded', async () => {
    homeOf(await put({ key: FIRST.key }));
    const created = await call(tripsRoute.POST, 'POST', '/api/v1/trips', auth.full.bearer, { name: 'ZQTR1AW H7', cities: [{ listKey: FIRST.key }] });
    expect(created.status, created.text).toBe(201);
    const detail = apiSuccessResponseSchema(TripDetailSchema).parse(created.body).data;
    const points = await loadTripRoutePoints(detail.id);
    const home = await loadHomeCity();
    expect(home).not.toBeNull();
    const cityPoint = [...points.values()][0];
    expect(cityPoint).toEqual({ lat: home?.lat, lon: home?.lon });
  });
  it('routeStops collapses the home and that city into one stop labelled Home (no Route)', async () => {
    const created = await call(tripsRoute.POST, 'POST', '/api/v1/trips', auth.full.bearer, { name: 'ZQTR1AW H7b', cities: [{ listKey: FIRST.key }] });
    const detail = apiSuccessResponseSchema(TripDetailSchema).parse(created.body).data;
    const home = await loadHomeCity();
    if (home === null) throw new Error('no home');
    const stops = routeStops(detail, await loadTripRoutePoints(detail.id), [], { mode: 'car', name: home.name, parentKind: home.parentKind, code: home.code, lat: home.lat, lon: home.lon });
    expect(stops).toHaveLength(1);
    expect(stops[0].label).toBe(`Home · ${home.name}`);
  });
});

describe('TR1AW-H8: registry and caller order (R15)', () => {
  it('the route is registered no-transaction-data, once', () => {
    const entries = ROUTES.filter((r) => r.file === 'app/api/v1/travel/home/route.ts');
    expect(entries).toHaveLength(1);
    expect(entries[0].classes).toEqual(['no-transaction-data']);
  });
  it('both handlers call callerOf before anything else', () => {
    const src = read('app/api/v1/travel/home/route.ts');
    for (const verb of ['GET', 'PUT']) {
      const body = src.slice(src.indexOf(`export async function ${verb}(`));
      const firstLine = body.split('\n')[1].trim();
      expect(firstLine).toBe('const caller = await callerOf(req);');
    }
  });
});

describe('TR1AW-H9: fare watch untouched (R15, control 15)', () => {
  it('fare_settings and the GET /fares/settings body are byte-equal before and after home writes', async () => {
    const fares = (method: 'GET' | 'PUT', body?: unknown) =>
      call(method === 'GET' ? faresRoute.GET : faresRoute.PUT, method, '/api/v1/fares/settings', auth.full.bearer, body);
    expect((await fares('PUT', { homeAirports: ['ATL', 'SFO'] })).status).toBe(200);
    const rowBefore = JSON.stringify((await db.query('SELECT * FROM fare_settings')).rows);
    const bodyBefore = (await fares('GET')).text;
    homeOf(await put({ key: FIRST.key }));
    homeOf(await put({ key: null }));
    homeOf(await put({ key: SECOND.key }));
    expect(JSON.stringify((await db.query('SELECT * FROM fare_settings')).rows)).toBe(rowBefore);
    expect((await fares('GET')).text).toBe(bodyBefore);
  });
});

describe('TR1AW-H10: a stale key reads as not set (DQ2)', () => {
  it('a well-formed key stored directly that the list lacks answers { home: null }, without throwing', async () => {
    await db.query('DELETE FROM travel_settings');
    await db.query(`INSERT INTO travel_settings (singleton, home_city_key) VALUES (TRUE, 'c:ZZ:1:1')`);
    expect(homeOf(await get())).toBeNull();
    expect(await loadHomeCity()).toBeNull();
  });
});

describe('TR1AW-H11: source scan of the route and the store', () => {
  const files = ['app/api/v1/travel/home/route.ts', 'lib/travelHomeStore.ts'];
  it.each(files)('%s makes no network call and reads no clock', (f) => {
    expect(read(f)).not.toMatch(/fetch\(|https?:\/\/|geocode|new Date\(|Date\.now\(/);
  });
  it.each(files)('%s names no ledger table', (f) => {
    expect(read(f)).not.toMatch(/\b(transactions|accounts|budget_categories|trip_charges|visibleTransactions)\b/);
  });
  it('the store touches only travel_settings', () => {
    const tables = [...read('lib/travelHomeStore.ts').matchAll(/(?:FROM|INTO|UPDATE)\s+([a-z_]+)/g)].map((m) => m[1]);
    expect(new Set(tables)).toEqual(new Set(['travel_settings']));
  });
});
