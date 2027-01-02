// TR1at — flights on a travel item, through the real handlers, the flights store and Postgres (plan/tasks/TR1at-trip-flights/
// SPEC.md DQ1 to DQ17, acceptance #10, negative controls 1 to 10, 18, 22 to 24; TRF-I1 to TRF-I24): typed flights added,
// refused with the fixed sentences, edited one key at a time and removed; Nights & Miles legs listed as candidates,
// attached once ever (the database settles a race), read live, detached without touching the leg; the cap, the window and
// the cascade; one 404 body; auth; no ledger statement and no write to a loyalty table; no confirmation code anywhere.
//
// TIER 2, collected by `vitest.integration.config.mts`, on the scratch database `b8_tr1at_throwaway`. The harness is
// `cityList.test.ts`'s: handlers called directly with a `NextRequest`, credentials from `./travelTestKit.ts`. The item
// page is rendered once (TRF-I10) with `pageViewer` and `next/headers` stubbed, as `travelNewPlaces.test.ts` does.
//
// EVERYTHING IS FABRICATED: items `ZQRM …`, the member `ZQRM Ann`, the program `ZQRM Air`, the confirmation code `ZQRM7K2`
// (and `ZQRM…` variants), dates in 2087 to 2093, far from any clock. Real IATA codes appear only as public airport facts.
// CLEANUP IS OF THIS SUITE'S OWN ROWS: its items (cascading to their flights), then its legs, membership, program and member.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { renderToStaticMarkup } from 'react-dom/server';

const { rec } = vi.hoisted(() => ({ rec: { viewer: null as number | null } }));
vi.mock('@/lib/giftViewer', async (original) => ({
  ...(await original<typeof import('@/lib/giftViewer')>()),
  pageViewer: async () => rec.viewer,
}));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false }),
  headers: async () => new Headers(),
}));
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
  usePathname: () => '/travel/1',
}));

import db from '@/lib/db';
import {
  TRIP_FLIGHT_EMPTY_PATCH_MESSAGE, TRIP_FLIGHT_REFUSALS, TripFlightCandidatesResponseSchema, TripFlightDeleteResponseSchema,
  TripFlightListResponseSchema, TripFlightResponseSchema, type TripFlight, type TripFlightCandidate,
} from '@b8/contracts/tripFlights';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import { ROUTES } from '@/lib/giftSurfaceRegistry';
import { loadFlights } from '@/lib/loyaltyFlightStore';
import TravelItemPage from '@/app/travel/[id]/page';
import { bearer, ORIGIN } from '../auth/secondUserTestKit';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from './travelTestKit';
import * as flightsRoute from './[id]/flights/route';
import * as flightRoute from './[id]/flights/[flightId]/route';
import * as attachRoute from './[id]/flights/attach/route';
import * as candidatesRoute from './[id]/flights/candidates/route';
import * as tripRoute from './[id]/route';

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

let auth: ConversionAuth;
type Who = { bearer: string } | null;
type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
interface Answer { status: number; text: string; body: { success?: boolean; data?: unknown; error?: { code: string; message: string } } }

/** Every response text of the suite, for the leak control (TRF-I10). */
const seen: string[] = [];

async function call(handler: unknown, method: string, path: string, who: Who, params: Record<string, string>, body?: unknown): Promise<Answer> {
  const headers: Record<string, string> = { host: 'localhost:3000', 'content-type': 'application/json', ...(who === null ? {} : bearer(who.bearer)) };
  const init = { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) };
  const req = new NextRequest(`${ORIGIN}${path}`, init as ConstructorParameters<typeof NextRequest>[1]);
  const r = await (handler as Handler)(req, { params: Promise.resolve(params) });
  const text = await r.text();
  seen.push(text);
  let parsed = {};
  try { parsed = JSON.parse(text); } catch { /* no body */ }
  return { status: r.status, text, body: parsed };
}
const full = (): Who => auth.full;
const api = {
  list: (id: number | string, who: Who = full()) => call(flightsRoute.GET, 'GET', `/api/v1/trips/${id}/flights`, who, { id: String(id) }),
  add: (id: number | string, body: unknown, who: Who = full()) => call(flightsRoute.POST, 'POST', `/api/v1/trips/${id}/flights`, who, { id: String(id) }, body),
  patch: (id: number | string, fid: number | string, body: unknown, who: Who = full()) =>
    call(flightRoute.PATCH, 'PATCH', `/api/v1/trips/${id}/flights/${fid}`, who, { id: String(id), flightId: String(fid) }, body),
  remove: (id: number | string, fid: number | string, who: Who = full()) =>
    call(flightRoute.DELETE, 'DELETE', `/api/v1/trips/${id}/flights/${fid}`, who, { id: String(id), flightId: String(fid) }),
  attach: (id: number | string, segmentId: unknown, who: Who = full()) =>
    call(attachRoute.POST, 'POST', `/api/v1/trips/${id}/flights/attach`, who, { id: String(id) }, { segmentId }),
  candidates: (id: number | string, who: Who = full()) => call(candidatesRoute.GET, 'GET', `/api/v1/trips/${id}/flights/candidates`, who, { id: String(id) }),
  detail: (id: number) => call(tripRoute.GET, 'GET', `/api/v1/trips/${id}`, full(), { id: String(id) }),
  patchItem: (id: number, body: unknown) => call(tripRoute.PATCH, 'PATCH', `/api/v1/trips/${id}`, full(), { id: String(id) }, body),
  deleteItem: (id: number) => call(tripRoute.DELETE, 'DELETE', `/api/v1/trips/${id}`, full(), { id: String(id) }),
};

const NOT_FOUND_TEXT = JSON.stringify({ success: false, error: { code: 'NOT_FOUND', message: 'No such record.' } });
const refusal = (message: string) => JSON.stringify({ success: false, error: { code: 'INVALID_INPUT', message } });

const flightOf = (a: Answer, status = 201): TripFlight => {
  expect(a.status, a.text).toBe(status);
  return apiSuccessResponseSchema(TripFlightResponseSchema).parse(a.body).data.flight;
};
const flightsOf = async (id: number): Promise<TripFlight[]> => {
  const a = await api.list(id);
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TripFlightListResponseSchema).parse(a.body).data.flights;
};
const legsOf = async (id: number): Promise<TripFlightCandidate[]> => {
  const a = await api.candidates(id);
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TripFlightCandidatesResponseSchema).parse(a.body).data.legs;
};
const refused = (a: Answer, message: string) => {
  expect(a.status, a.text).toBe(400);
  expect(a.text).toBe(refusal(message));
};

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const q = <R extends Record<string, unknown> = Record<string, unknown>>(text: string, values: unknown[] = []) => db.query<R>(text, values);
const one = async <R extends Record<string, unknown> = Record<string, unknown>>(text: string, values: unknown[] = []) => (await q<R>(text, values)).rows[0];
let programId: number;
let membershipId: number;
let legSeq = 0;

type Period = [precision: 'day' | 'month' | 'year', start: string, end: string] | null;
/** An item `ZQRM <name>` seeded raw, dated or undated. */
async function item(name: string, period: Period): Promise<number> {
  const [precision, start, end] = period ?? [null, null, null];
  return Number((await one<{ id: number }>(
    'INSERT INTO trips (name, precision, start_text, end_text) VALUES ($1, $2, $3, $4) RETURNING id', [`ZQRM ${name}`, precision, start, end])).id);
}
/** A Nights & Miles leg of `ZQRM Air`, with the fabricated code `ZQRM7K2` (the flight number keeps each identity unique). */
async function leg(date: string, origin: string, destination: string, state: 'booked' | 'cancelled' = 'booked'): Promise<number> {
  legSeq += 1;
  return Number((await one<{ id: number }>(
    `INSERT INTO loyalty_segments (membership_id, program_id, confirmation_code, flight_date, origin, destination, carrier, flight_number, state, source)
     VALUES ($1, $2, 'ZQRM7K2', $3, $4, $5, 'ZQ', $6, $7, 'typed') RETURNING id`,
    [membershipId, programId, date, origin, destination, String(legSeq), state])).id);
}

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trips WHERE name LIKE 'ZQRM %'`);
  const zq = `(SELECT id FROM loyalty_programs WHERE name = 'ZQRM Air')`;
  await q(`DELETE FROM trip_flights WHERE segment_id IN (SELECT id FROM loyalty_segments WHERE program_id IN ${zq})`);
  await q(`DELETE FROM loyalty_segments WHERE program_id IN ${zq}`);
  await q(`DELETE FROM loyalty_memberships WHERE program_id IN ${zq}`);
  await q(`DELETE FROM loyalty_programs WHERE name = 'ZQRM Air'`);
  await q(`DELETE FROM household_members WHERE display_name = 'ZQRM Ann'`);
}

beforeAll(async () => {
  auth = await conversionAuth('zqrm flights');
  await clearWorld();
  const ann = (await one<{ id: number }>(`INSERT INTO household_members (display_name) VALUES ('ZQRM Ann') RETURNING id`)).id;
  programId = Number((await one<{ id: number }>(`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQRM Air', 'airline', 'miles') RETURNING id`)).id);
  membershipId = Number((await one<{ id: number }>('INSERT INTO loyalty_memberships (member_id, program_id) VALUES ($1, $2) RETURNING id', [ann, programId])).id);
}, 60_000);
afterAll(async () => {
  await clearWorld();
  await releaseConversionAuth(auth);
});

const DAY_ITEM: Period = ['day', '2087-06-10', '2087-06-12'];
const SFO_CDG = { date: '2087-06-10', origin: 'SFO', destination: 'CDG' };

// ─── Typed flights ─────────────────────────────────────────────────────────────────────────────

describe('typed flights', () => {
  it('TRF-I1 POST a typed flight with " cdg " and "fco" stores CDG and FCO, kind typed, 201; GET lists it', async () => {
    const id = await item('I1', DAY_ITEM);
    const f = flightOf(await api.add(id, { date: '2087-06-11', origin: ' cdg ', destination: 'fco' }));
    expect(f).toMatchObject({ kind: 'typed', origin: 'CDG', destination: 'FCO', date: '2087-06-11', carrier: null, flightNumber: null });
    expect(await flightsOf(id)).toEqual([f]);
    const row = await one(`SELECT origin, destination, segment_id FROM trip_flights WHERE id = $1`, [f.id]);
    expect(row).toEqual({ origin: 'CDG', destination: 'FCO', segment_id: null });
  });

  it('TRF-I2 bad airports are 400 INVALID_INPUT with the fixed sentence and no input echoed', async () => {
    const id = await item('I2', DAY_ITEM);
    for (const bad of ['CD', 'CDGX', 'C1G', '', 123, 'ZQBADX']) {
      const a = await api.add(id, { ...SFO_CDG, origin: bad });
      refused(a, TRIP_FLIGHT_REFUSALS.airport);
      if (typeof bad === 'string' && bad.length >= 3) expect(a.text).not.toContain(bad);
    }
    expect(await flightsOf(id)).toEqual([]);
  });

  it('TRF-I3 the same airport twice (after normalisation) is 400', async () => {
    const id = await item('I3', DAY_ITEM);
    refused(await api.add(id, { ...SFO_CDG, origin: 'cdg', destination: 'CDG' }), TRIP_FLIGHT_REFUSALS.airportsDiffer);
  });

  it('TRF-I4 window edges: ±3 days accepted, ±4 refused on a day item; month, leap and year edges; any real day on an undated item', async () => {
    const id = await item('I4 day', DAY_ITEM);
    flightOf(await api.add(id, { ...SFO_CDG, date: '2087-06-07' }));
    flightOf(await api.add(id, { ...SFO_CDG, date: '2087-06-15' }));
    refused(await api.add(id, { ...SFO_CDG, date: '2087-06-06' }), TRIP_FLIGHT_REFUSALS.window);
    refused(await api.add(id, { ...SFO_CDG, date: '2087-06-16' }), TRIP_FLIGHT_REFUSALS.window);
    const undated = await item('I4 undated', null);
    flightOf(await api.add(undated, { ...SFO_CDG, date: '1900-01-01' }));
    flightOf(await api.add(undated, { ...SFO_CDG, date: '2100-12-31' }));
    const month = await item('I4 month', ['month', '2087-03', '2087-03']);
    flightOf(await api.add(month, { ...SFO_CDG, date: '2087-02-26' }));
    flightOf(await api.add(month, { ...SFO_CDG, date: '2087-04-03' }));
    refused(await api.add(month, { ...SFO_CDG, date: '2087-02-25' }), TRIP_FLIGHT_REFUSALS.window);
    refused(await api.add(month, { ...SFO_CDG, date: '2087-04-04' }), TRIP_FLIGHT_REFUSALS.window);
    const leap = await item('I4 leap', ['month', '2088-03', '2088-03']);
    flightOf(await api.add(leap, { ...SFO_CDG, date: '2088-02-27' }));
    refused(await api.add(leap, { ...SFO_CDG, date: '2088-02-26' }), TRIP_FLIGHT_REFUSALS.window);
    const year = await item('I4 year', ['year', '2088', '2088']);
    flightOf(await api.add(year, { ...SFO_CDG, date: '2087-12-29' }));
    flightOf(await api.add(year, { ...SFO_CDG, date: '2089-01-03' }));
    refused(await api.add(year, { ...SFO_CDG, date: '2087-12-28' }), TRIP_FLIGHT_REFUSALS.window);
    refused(await api.add(year, { ...SFO_CDG, date: '2089-01-04' }), TRIP_FLIGHT_REFUSALS.window);
    refused(await api.add(id, { ...SFO_CDG, date: '2087-02-30' }), TRIP_FLIGHT_REFUSALS.day);
  });

  it('TRF-I5 an airline without a number is 400; both null is 201', async () => {
    const id = await item('I5', DAY_ITEM);
    refused(await api.add(id, { ...SFO_CDG, carrier: 'UA' }), TRIP_FLIGHT_REFUSALS.carrierNumberPair);
    refused(await api.add(id, { ...SFO_CDG, flightNumber: '12' }), TRIP_FLIGHT_REFUSALS.carrierNumberPair);
    expect(flightOf(await api.add(id, { ...SFO_CDG, carrier: null, flightNumber: null }))).toMatchObject({ carrier: null, flightNumber: null });
    expect(flightOf(await api.add(id, { ...SFO_CDG, date: '2087-06-11', carrier: 'ua', flightNumber: '0012 a' }))).toMatchObject({ carrier: 'UA', flightNumber: '0012A' });
  });

  it('TRF-I6 a duplicate typed flight is refused (null equals null); the same flight on another item is accepted', async () => {
    const id = await item('I6', DAY_ITEM);
    flightOf(await api.add(id, SFO_CDG));
    refused(await api.add(id, { ...SFO_CDG, origin: 'sfo' }), TRIP_FLIGHT_REFUSALS.duplicate);
    flightOf(await api.add(id, { ...SFO_CDG, carrier: 'ZQ', flightNumber: '1' }));
    refused(await api.add(id, { ...SFO_CDG, carrier: 'ZQ', flightNumber: '1' }), TRIP_FLIGHT_REFUSALS.duplicate);
    const other = await item('I6 other', DAY_ITEM);
    flightOf(await api.add(other, SFO_CDG));
    expect(await flightsOf(id)).toHaveLength(2);
  });

  it('TRF-I7 the cap: 40 flights accepted, the 41st refused, typed or attached; a cancelled leg does not count', async () => {
    const id = await item('I7', ['day', '2090-01-10', '2090-01-20']);
    const codes = ['SFO', 'CDG', 'FCO', 'ORD', 'DEN', 'ATL', 'HNL', 'YYZ'];
    let added = 0;
    for (const from of codes) for (const to of codes) {
      if (from === to || added >= 40) continue;
      flightOf(await api.add(id, { date: '2090-01-12', origin: from, destination: to }));
      added += 1;
    }
    expect(await flightsOf(id)).toHaveLength(40);
    refused(await api.add(id, { date: '2090-01-13', origin: 'SFO', destination: 'CDG' }), TRIP_FLIGHT_REFUSALS.full);
    const spare = await leg('2090-01-14', 'SFO', 'CDG');
    refused(await api.attach(id, spare), TRIP_FLIGHT_REFUSALS.full);
    expect(Number((await one(`SELECT COUNT(*)::int AS n FROM trip_flights WHERE trip_id = $1`, [id])).n)).toBe(40);
    // Room again after one removal: a cancelled attached leg does not count toward the cap.
    const first = (await flightsOf(id))[0];
    expect((await api.remove(id, first.id)).status).toBe(200);
    const attached = flightOf(await api.attach(id, spare));
    await q(`UPDATE loyalty_segments SET state = 'cancelled' WHERE id = $1`, [spare]);
    expect((await flightsOf(id)).some((f) => f.id === attached.id)).toBe(false);
    flightOf(await api.add(id, { date: '2090-01-13', origin: 'SFO', destination: 'CDG' }));
    refused(await api.add(id, { date: '2090-01-14', origin: 'SFO', destination: 'CDG' }), TRIP_FLIGHT_REFUSALS.full);
  }, 60_000);

  it('TRF-I8 PATCH one key changes only that key; merged rules refuse equal airports and half a pair; a linked flight and {} are refused', async () => {
    const id = await item('I8', DAY_ITEM);
    const f = flightOf(await api.add(id, { ...SFO_CDG, carrier: 'ZQ', flightNumber: '5' }));
    const after = flightOf(await api.patch(id, f.id, { carrier: 'dl' }), 200);
    expect(after).toEqual({ ...f, carrier: 'DL' });
    expect(flightOf(await api.patch(id, f.id, { date: '2087-06-12' }), 200)).toEqual({ ...f, carrier: 'DL', date: '2087-06-12' });
    refused(await api.patch(id, f.id, { origin: 'cdg' }), TRIP_FLIGHT_REFUSALS.airportsDiffer);
    refused(await api.patch(id, f.id, { date: '2087-06-20' }), TRIP_FLIGHT_REFUSALS.window);
    const bare = flightOf(await api.add(id, { ...SFO_CDG, date: '2087-06-11' }));
    refused(await api.patch(id, bare.id, { carrier: 'UA' }), TRIP_FLIGHT_REFUSALS.carrierNumberPair);
    expect(flightOf(await api.patch(id, bare.id, { carrier: 'UA', flightNumber: '9' }), 200)).toMatchObject({ carrier: 'UA', flightNumber: '9' });
    refused(await api.patch(id, bare.id, {}), TRIP_FLIGHT_EMPTY_PATCH_MESSAGE);
    refused(await api.patch(id, bare.id, { price: 1 }), 'The request is not valid.' /* G3 N1: never names the caller's key */);
    const linked = flightOf(await api.attach(id, await leg('2087-06-11', 'CDG', 'FCO')));
    const p = await api.patch(id, linked.id, { origin: 'ORD' });
    expect(p.status, p.text).toBe(400);
    expect(p.body.error?.code).toBe('INVALID_INPUT');
    expect((await flightsOf(id)).find((x) => x.id === linked.id)?.origin).toBe('CDG');
    // A duplicate made by a PATCH is the duplicate sentence, not a server error.
    refused(await api.patch(id, bare.id, { date: '2087-06-12', carrier: 'DL', flightNumber: '5' }), TRIP_FLIGHT_REFUSALS.duplicate);
  });
});

// ─── Linked flights ────────────────────────────────────────────────────────────────────────────

describe('attached legs', () => {
  it('TRF-I9 attaching a booked in-window leg is 201 with exactly the seven keys, kind linked', async () => {
    const id = await item('I9', DAY_ITEM);
    const segment = await leg('2087-06-11', 'CDG', 'FCO');
    const a = await api.attach(id, segment);
    const f = flightOf(a);
    expect(Object.keys((a.body.data as { flight: object }).flight).sort()).toEqual(['carrier', 'date', 'destination', 'flightNumber', 'id', 'kind', 'origin']);
    expect(f).toMatchObject({ kind: 'linked', date: '2087-06-11', origin: 'CDG', destination: 'FCO', carrier: 'ZQ' });
  });

  it('TRF-I11 a cancelled leg: not a candidate, attach refused; a leg cancelled after attaching leaves GET but still blocks a second attach', async () => {
    const id = await item('I11', ['day', '2091-04-10', '2091-04-12']);
    const cancelled = await leg('2091-04-11', 'SFO', 'CDG', 'cancelled');
    expect((await legsOf(id)).map((l) => l.id)).not.toContain(cancelled);
    const a = await api.attach(id, cancelled);
    expect(a.status, a.text).toBe(400);
    const later = await leg('2091-04-11', 'CDG', 'FCO');
    const f = flightOf(await api.attach(id, later));
    await q(`UPDATE loyalty_segments SET state = 'cancelled' WHERE id = $1`, [later]);
    expect((await flightsOf(id)).map((x) => x.id)).not.toContain(f.id);
    expect(Number((await one('SELECT COUNT(*)::int AS n FROM trip_flights WHERE segment_id = $1', [later])).n)).toBe(1);
    refused(await api.attach(id, later), TRIP_FLIGHT_REFUSALS.legAttached);
    // Re-booked: it returns.
    await q(`UPDATE loyalty_segments SET state = 'booked' WHERE id = $1`, [later]);
    expect((await flightsOf(id)).map((x) => x.id)).toContain(f.id);
  });

  it('TRF-I12 a leg already on another item is refused naming no item; re-attaching to the same item is refused too', async () => {
    const a = await item('I12 Secretname', DAY_ITEM);
    const b = await item('I12 other', DAY_ITEM);
    const segment = await leg('2087-06-11', 'SFO', 'CDG');
    flightOf(await api.attach(a, segment));
    const r = await api.attach(b, segment);
    refused(r, TRIP_FLIGHT_REFUSALS.legAttached);
    expect(r.text).not.toContain('Secretname');
    expect(r.text).not.toMatch(new RegExp(`\\b${a}\\b`));
    refused(await api.attach(a, segment), TRIP_FLIGHT_REFUSALS.legAttached);
  });

  it('TRF-I13 a leg 4 days out is refused; an undated item refuses attach and has no candidates', async () => {
    const id = await item('I13', DAY_ITEM);
    const far = await leg('2087-06-16', 'SFO', 'CDG');
    refused(await api.attach(id, far), TRIP_FLIGHT_REFUSALS.legOutsideWindow);
    const undated = await item('I13 undated', null);
    refused(await api.attach(undated, far), TRIP_FLIGHT_REFUSALS.undatedAttach);
    expect(await legsOf(undated)).toEqual([]);
    const unknown = await api.attach(id, 2147483000);
    expect(unknown.text).toBe(NOT_FOUND_TEXT);
  });

  it('TRF-I14 detach removes only the attachment (the leg row and the leg count unchanged); typed DELETE removes; another item\'s flight is the one 404', async () => {
    const id = await item('I14', DAY_ITEM);
    const segment = await leg('2087-06-11', 'SFO', 'CDG');
    const linked = flightOf(await api.attach(id, segment));
    const before = await one('SELECT * FROM loyalty_segments WHERE id = $1', [segment]);
    const countBefore = Number((await one('SELECT COUNT(*)::int AS n FROM loyalty_segments')).n);
    const d = await api.remove(id, linked.id);
    expect(d.status, d.text).toBe(200);
    expect(apiSuccessResponseSchema(TripFlightDeleteResponseSchema).parse(d.body).data).toEqual({ id: linked.id });
    expect(await one('SELECT * FROM loyalty_segments WHERE id = $1', [segment])).toEqual(before);
    expect(Number((await one('SELECT COUNT(*)::int AS n FROM loyalty_segments')).n)).toBe(countBefore);
    expect(await flightsOf(id)).toEqual([]);
    const legs = await loadFlights();
    expect([...legs.upcoming, ...legs.recent].some((l) => l.id === segment)).toBe(true);
    const typed = flightOf(await api.add(id, SFO_CDG));
    const other = await item('I14 other', DAY_ITEM);
    const theirs = flightOf(await api.add(other, SFO_CDG));
    expect((await api.remove(id, theirs.id)).text).toBe(NOT_FOUND_TEXT);
    expect((await api.patch(id, theirs.id, { carrier: 'ZQ', flightNumber: '1' })).text).toBe(NOT_FOUND_TEXT);
    expect(await flightsOf(other)).toEqual([theirs]);
    expect((await api.remove(id, typed.id)).status).toBe(200);
    expect(await flightsOf(id)).toEqual([]);
  });

  it('TRF-I15 deleting an item cascades to its typed flights and attachments; the leg survives and can attach to a new item', async () => {
    const id = await item('I15', DAY_ITEM);
    const segment = await leg('2087-06-11', 'SFO', 'CDG');
    flightOf(await api.attach(id, segment));
    flightOf(await api.add(id, SFO_CDG));
    const d = await api.deleteItem(id);
    expect(d.status, d.text).toBe(200);
    expect(Number((await one('SELECT COUNT(*)::int AS n FROM trip_flights WHERE trip_id = $1', [id])).n)).toBe(0);
    expect(await one('SELECT state FROM loyalty_segments WHERE id = $1', [segment])).toEqual({ state: 'booked' });
    const next = await item('I15 next', DAY_ITEM);
    flightOf(await api.attach(next, segment));
  });

  it('TRF-I21 a linked flight is read live: the leg\'s new origin shows at the next GET', async () => {
    const id = await item('I21', DAY_ITEM);
    const segment = await leg('2087-06-11', 'SFO', 'CDG');
    const f = flightOf(await api.attach(id, segment));
    await q(`UPDATE loyalty_segments SET origin = 'ORD', flight_number = '777' WHERE id = $1`, [segment]);
    expect((await flightsOf(id)).find((x) => x.id === f.id)).toMatchObject({ origin: 'ORD', flightNumber: '777' });
    expect(await one('SELECT origin, flight_date, carrier FROM trip_flights WHERE id = $1', [f.id])).toEqual({ origin: null, flight_date: null, carrier: null });
  });

  it('TRF-I22 two concurrent attaches of one leg to two items: exactly one 201 and one 400; one row for the leg', async () => {
    const a = await item('I22 a', DAY_ITEM);
    const b = await item('I22 b', DAY_ITEM);
    const segment = await leg('2087-06-11', 'SFO', 'CDG');
    const [x, y] = await Promise.all([api.attach(a, segment), api.attach(b, segment)]);
    expect([x.status, y.status].sort()).toEqual([201, 400]);
    expect([x, y].find((r) => r.status === 400)?.text).toBe(refusal(TRIP_FLIGHT_REFUSALS.legAttached));
    expect(Number((await one('SELECT COUNT(*)::int AS n FROM trip_flights WHERE segment_id = $1', [segment])).n)).toBe(1);
  });
});

// ─── Reads, ids, auth ──────────────────────────────────────────────────────────────────────────

describe('reads, ids and auth', () => {
  it('TRF-I16 the 404 body is byte-identical for a malformed id, an unknown item and an unknown flight', async () => {
    const id = await item('I16', DAY_ITEM);
    const f = flightOf(await api.add(id, SFO_CDG));
    for (const bad of ['abc', '0', '-1', '1.5', '12345678901234567890', '2147483000']) {
      expect((await api.list(bad)).text, bad).toBe(NOT_FOUND_TEXT);
      expect((await api.add(bad, SFO_CDG)).text, bad).toBe(NOT_FOUND_TEXT);
      expect((await api.candidates(bad)).text, bad).toBe(NOT_FOUND_TEXT);
      expect((await api.attach(bad, 1)).text, bad).toBe(NOT_FOUND_TEXT);
      expect((await api.patch(bad, f.id, { carrier: null, flightNumber: null })).text, bad).toBe(NOT_FOUND_TEXT);
      expect((await api.remove(bad, f.id)).text, bad).toBe(NOT_FOUND_TEXT);
      expect((await api.patch(id, bad, { carrier: null, flightNumber: null })).text, `flight ${bad}`).toBe(NOT_FOUND_TEXT);
      expect((await api.remove(id, bad)).text, `flight ${bad}`).toBe(NOT_FOUND_TEXT);
    }
    expect(await flightsOf(id)).toEqual([f]);
  });

  it('TRF-I17 no session is 401; a read-scope token may GET but is 403 on POST, PATCH, DELETE and attach', async () => {
    const id = await item('I17', DAY_ITEM);
    const f = flightOf(await api.add(id, SFO_CDG));
    expect((await api.list(id, null)).status).toBe(401);
    expect((await api.candidates(id, null)).status).toBe(401);
    expect((await api.add(id, SFO_CDG, null)).status).toBe(401);
    expect((await api.list(id, auth.read)).status).toBe(200);
    expect((await api.candidates(id, auth.read)).status).toBe(200);
    expect((await api.add(id, { ...SFO_CDG, date: '2087-06-11' }, auth.read)).status).toBe(403);
    expect((await api.patch(id, f.id, { carrier: null, flightNumber: null }, auth.read)).status).toBe(403);
    expect((await api.remove(id, f.id, auth.read)).status).toBe(403);
    expect((await api.attach(id, 1, auth.read)).status).toBe(403);
    expect(await flightsOf(id)).toEqual([f]);
  });

  it('TRF-I18 GET order: date ascending, then id ascending, a typed and a linked flight on one date in id order', async () => {
    const id = await item('I18', DAY_ITEM);
    const typed = flightOf(await api.add(id, { ...SFO_CDG, date: '2087-06-11' }));
    const linked = flightOf(await api.attach(id, await leg('2087-06-11', 'CDG', 'FCO')));
    const earlier = flightOf(await api.add(id, { ...SFO_CDG, date: '2087-06-09' }));
    const later = flightOf(await api.add(id, { ...SFO_CDG, date: '2087-06-12' }));
    expect(typed.id).toBeLessThan(linked.id);
    expect((await flightsOf(id)).map((f) => f.id)).toEqual([earlier.id, typed.id, linked.id, later.id]);
  });

  it('TRF-I19 candidates: date then id, at most 25 of 27, no attached and no out-of-window leg', async () => {
    const id = await item('I19', ['day', '2093-03-05', '2093-03-06']);
    const ids: { id: number; date: string }[] = [];
    for (let i = 0; i < 27; i += 1) {
      const date = `2093-03-${String(2 + (i % 8)).padStart(2, '0')}`;
      ids.push({ id: await leg(date, 'SFO', 'CDG'), date });
    }
    const outside = await leg('2093-03-10', 'SFO', 'CDG');
    const taken = await leg('2093-03-02', 'CDG', 'FCO');
    const elsewhere = await item('I19 elsewhere', ['day', '2093-03-01', '2093-03-03']);
    flightOf(await api.attach(elsewhere, taken));
    const legs = await legsOf(id);
    const expected = [...ids].sort((a, b) => (a.date === b.date ? a.id - b.id : a.date < b.date ? -1 : 1)).slice(0, 25).map((x) => x.id);
    expect(legs.map((l) => l.id)).toEqual(expected);
    expect(legs.map((l) => l.id)).not.toContain(outside);
    expect(legs.map((l) => l.id)).not.toContain(taken);
    for (const l of legs) expect(Object.keys(l).sort()).toEqual(['carrier', 'date', 'destination', 'flightNumber', 'id', 'kind', 'origin']);
    // The attach route accepts what the candidates route lists.
    flightOf(await api.attach(id, legs[0].id));
  });

  it('TRF-I20 SQL capture: no transactions table, loyalty_segments read with SELECT only, the item id bound', async () => {
    const id = await item('I20', DAY_ITEM);
    const segment = await leg('2087-06-11', 'SFO', 'CDG');
    const statements: string[] = [];
    const realQuery = db.query.bind(db);
    const realConnect = db.connect.bind(db);
    const record = (t: unknown) => statements.push(typeof t === 'string' ? t : String((t as { text?: string })?.text ?? ''));
    const qs = vi.spyOn(db, 'query').mockImplementation(((text: string, values?: unknown[]) => { record(text); return realQuery(text, values); }) as typeof db.query);
    const cs = vi.spyOn(db, 'connect').mockImplementation(async () => {
      const client = await realConnect();
      const origQuery = client.query;
      const origRelease = client.release;
      client.query = ((...args: unknown[]) => { record(args[0]); return (origQuery as (...a: unknown[]) => unknown).apply(client, args); }) as typeof client.query;
      client.release = ((...args: unknown[]) => { client.query = origQuery; client.release = origRelease; return (origRelease as (...a: unknown[]) => unknown).apply(client, args); }) as typeof client.release;
      return client;
    });
    try {
      const f = flightOf(await api.add(id, SFO_CDG));
      flightOf(await api.patch(id, f.id, { date: '2087-06-11' }), 200);
      await api.list(id);
      await api.candidates(id);
      const linked = flightOf(await api.attach(id, segment));
      await api.remove(id, linked.id);
      await api.remove(id, f.id);
    } finally {
      qs.mockRestore();
      cs.mockRestore();
    }
    const flightStatements = statements.filter((s) => !/auth_sessions|users|webauthn|personal_tokens|BEGIN|COMMIT|ROLLBACK/i.test(s) || /trip_flights|loyalty_/.test(s));
    expect(flightStatements.some((s) => /trip_flights/.test(s))).toBe(true);
    for (const s of flightStatements) {
      expect(s).not.toMatch(/\btransactions\b/i);
      expect(s).not.toMatch(/(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+loyalty_/i);
      expect(s, s).not.toMatch(/=\s*\d/);
    }
    expect(flightStatements.some((s) => /loyalty_segments/.test(s))).toBe(true);
  });

  it('TRF-I23 an item period edit that strands a flight leaves it in place', async () => {
    const id = await item('I23', DAY_ITEM);
    const f = flightOf(await api.add(id, SFO_CDG));
    const p = await api.patchItem(id, { precision: 'day', start: '2087-09-01', end: '2087-09-03' });
    expect(p.status, p.text).toBe(200);
    expect(await flightsOf(id)).toEqual([f]);
    // Still editable on its other fields (the window is checked only when the date itself is written).
    expect(flightOf(await api.patch(id, f.id, { carrier: 'ZQ', flightNumber: '3' }), 200)).toMatchObject({ date: '2087-06-10' });
    refused(await api.patch(id, f.id, { date: '2087-06-11' }), TRIP_FLIGHT_REFUSALS.window);
  });

  it('TRF-I24 GET /trips/[id] keeps its key set (no flights); every new route file is registered', async () => {
    const id = await item('I24', DAY_ITEM);
    flightOf(await api.add(id, SFO_CDG));
    const d = await api.detail(id);
    expect(d.status, d.text).toBe(200);
    expect(Object.keys((d.body.data as object)).sort()).toEqual([
      'actual', 'budget', 'budgetDifference', 'chargeCount', 'charges', 'cities', 'coverFocus', 'coverVersion', 'departureAirport', 'difference', 'end',
      'estimate', 'id', 'lines', 'memberIds', 'mode', 'name', 'needsConfirm', 'note', 'periodEnd', 'periodLabel', 'periodStart', 'places',
      'precision', 'spansTwoYears', 'start', 'tab', 'unplaced', 'went',
    ]);
    expect(d.text).not.toContain('flights');
    for (const file of ['flights/route.ts', 'flights/[flightId]/route.ts', 'flights/attach/route.ts', 'flights/candidates/route.ts']) {
      expect(ROUTES.find((r) => r.file === `app/api/v1/trips/[id]/${file}`)?.classes).toEqual(['no-transaction-data']);
    }
  });

  it('TRF-I10 leak control: no response body and no item page carries the code, a masked form of it, or a member or program field', async () => {
    const id = await item('I10', DAY_ITEM);
    const segment = await leg('2087-06-11', 'CDG', 'FCO');
    await leg('2087-06-12', 'FCO', 'SFO');
    flightOf(await api.attach(id, segment));
    flightOf(await api.add(id, SFO_CDG));
    await api.list(id);
    await api.candidates(id);
    rec.viewer = auth.ownerId;
    const page = renderToStaticMarkup(await TravelItemPage({ params: Promise.resolve({ id: String(id) }) }));
    expect(page).toContain('data-trip-flights=""');
    expect(page).toContain('data-flight-kind="linked"');
    expect(page).toContain('data-route-flight=""');
    for (const text of [...seen, page]) {
      for (const bad of ['ZQRM7K2', 'M7K2', '••', 'confirmation', 'maskedCode', 'membershipId', 'programId', 'award', 'evidence']) {
        expect(text.includes(bad), bad).toBe(false);
      }
    }
    expect(seen.length).toBeGreaterThan(100);
  });
});
