// TR1aw — the Route of a typed travel item (plan/tasks/TR1aw-trip-mode/SPEC.md R6 to R10, R14, Truth tables 2 and 3;
// TR1AW-R1 to TR1AW-R9). Node, no DOM. Every town is a fabricated `Zq…` name at a made-up point, every airport a fabricated
// `ZQ…` code already resolved (the page resolves codes from the server-only table; this derivation never sees it), dates in
// 2087. No clock is read.
//
// THE BASELINE (R1, T5). The six fixtures below were rendered on the tree BEFORE this task (HEAD recorded in EVIDENCE.md) and
// the SHA-256 of `JSON.stringify({ stops, model })` pinned; an untyped call, with `start` absent or `null`, must still give
// exactly those bytes.

import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { cityIdentity, type CityParentKind, type TripCity } from '@b8/contracts/travelCities';
import type { TripItemPlace } from '@b8/contracts/trips';
import { routeMap } from '@/lib/places/routeMap';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { routeAriaLabel, routeDots, routeShown, routeStops, type RouteAirport, type RouteFlight, type RoutePoint, type RouteStart, type RouteStop } from './routeStops';
import { cityFlag } from './travelPage';

type CityIn = { name: string; parentKind: CityParentKind; code: string; visitedOn?: string | null; visitedUntil?: string | null; point?: RoutePoint | null };

function item(places: TripItemPlace[], cities: CityIn[]) {
  const trip = {
    places,
    cities: cities.map((c): TripCity => ({
      name: c.name, parentKind: c.parentKind, code: c.code, source: c.point ? 'list' : 'unresolved',
      visitedOn: c.visitedOn ?? null, ...(c.visitedUntil !== undefined ? { visitedUntil: c.visitedUntil } : {}), onList: true,
    })),
  };
  const points = new Map<string, RoutePoint>();
  for (const c of cities) if (c.point) points.set(cityIdentity(c), c.point);
  return { trip, points };
}

const AIRPORTS: Record<string, RouteAirport> = {
  ZQA: { code: 'ZQA', name: 'Zqville Field', city: 'Zqville', country: 'US', lat: 40.11, lon: -100.22 },
  ZQB: { code: 'ZQB', name: 'Zqtown Field', city: 'Zqtown', country: 'US', lat: 35.33, lon: -90.44 },
  ZQC: { code: 'ZQC', name: 'Zqdale Field', city: null, country: 'US', lat: 44.55, lon: -110.66 },
};
const lookup = (code: string): RouteAirport | null => AIRPORTS[code] ?? null;
const fl = (id: number, date: string, origin: string, destination: string): RouteFlight => ({ id, date, origin: lookup(origin), destination: lookup(destination) });
const sha = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
// `box` holds the crop's unrounded floats, which differ between platforms (the TRF-M1 precedent), so it is left out of the
// pinned hash; every other field of the model is rounded and compared byte for byte.
const noBox = (m: ReturnType<typeof routeMap>) => (m === null ? null : { ...m, box: undefined });

/** The six T5 baseline fixtures (SPEC TR1AW-R1), as `[trip, points, flights]`. */
const BASELINE = [
  // 1. two cities, no flights
  { ...item([], [
    { name: 'Zqlyon', parentKind: 'country', code: 'FR', visitedOn: '2087-06-01', point: { lat: 45.76, lon: 4.84 } },
    { name: 'Zqrome', parentKind: 'country', code: 'IT', visitedOn: '2087-06-04', point: { lat: 41.9, lon: 12.5 } },
  ]), flights: [] as RouteFlight[] },
  // 2. a country, a state and a park on the US frame
  { ...item([{ kind: 'country', code: 'US' }, { kind: 'state', code: 'NV', visitedOn: '2087-07-02' }, { kind: 'park', code: 'yose', visitedOn: '2087-07-05' }], []), flights: [] as RouteFlight[] },
  // 3. two flights with roles (also the markup fixture of TR1AW-U1)
  { ...item([], []), flights: [fl(1, '2087-08-01', 'ZQA', 'ZQB'), fl(2, '2087-08-03', 'ZQB', 'ZQC')] },
  // 4. one flight, two airports, no places
  { ...item([], []), flights: [fl(5, '2087-09-01', 'ZQC', 'ZQA')] },
  // 5. a ranged place (TR1av) and a flight dated inside it
  { ...item([{ kind: 'country', code: 'FR', visitedOn: '2087-10-01', visitedUntil: '2087-10-10' }], []), flights: [fl(7, '2087-10-05', 'ZQA', 'ZQB')] },
  // 6. a single stop
  { ...item([], [{ name: 'Zqlyon', parentKind: 'country', code: 'FR', visitedOn: '2087-06-01', point: { lat: 45.76, lon: 4.84 } }]), flights: [] as RouteFlight[] },
];

/** Measured on HEAD b4a5b163af598c482a0d8445c1ec481225976c3f before any edit (EVIDENCE.md, T5), re-pinned without `box` (A4). */
const BASELINE_SHA: string[] = [
  '39a900da9485fa9584701603b7e8a2d2ff97c2409e2c619e2f6a986e1e17a90f',
  '8f8a5db1d250f1069726bca3f7a5ddf42428fd9ae72f3afe1833a49e17d015ac',
  'ffd1a0e008f5107c069fb08b72581000e761221080edfca55e157d4aaadb1e47',
  '38c11b4618936a3409262fd50cc7bed5b22d4ce6376977e3498c8e02a14e6d9c',
  'fe1ae44e0a2d7bfc4c15b9c8a1ffa78de2449d1d6dd377a836e1d2ad20ad628d',
  'f878f4803e8c932ff0d8547bed587b35659a0161a53a7f32aee428bce21fe847',
];

describe('TR1AW-R1 untyped Route baseline', () => {
  BASELINE.forEach((f, i) => {
    it(`TR1AW-R1 fixture ${i + 1}: start absent gives the pinned bytes`, () => {
      const stops = routeStops(f.trip, f.points, f.flights);
      const h = sha({ stops, model: noBox(routeMap(stops)) });
      expect(h).toBe(BASELINE_SHA[i]);
    });
    it(`TR1AW-R1 fixture ${i + 1}: start null gives the same pinned bytes`, () => {
      const stops = routeStops(f.trip, f.points, f.flights, null);
      expect(sha({ stops, model: noBox(routeMap(stops)) })).toBe(BASELINE_SHA[i]);
    });
  });
});

// ─── Truth table 2 fixtures ──────────────────────────────────────────────────────────────────

/** The fabricated home, at a point no other fixture stop uses unless a row puts one there on purpose. */
const H = { lat: 50.5, lon: 10.5 };
const CAR: RouteStart = { mode: 'car', name: 'Zqville', parentKind: 'country', code: 'DE', ...H };
const AIR: RouteStart = { mode: 'air', airport: AIRPORTS.ZQA };
const A = (extra: Partial<CityIn> = {}): CityIn => ({ name: 'Zqtown', parentKind: 'country', code: 'FR', visitedOn: '2087-06-01', point: { lat: 45.76, lon: 4.84 }, ...extra });
const B = (extra: Partial<CityIn> = {}): CityIn => ({ name: 'Zqdale', parentKind: 'country', code: 'IT', visitedOn: '2087-06-04', point: { lat: 41.9, lon: 12.5 }, ...extra });
const C = (extra: Partial<CityIn> = {}): CityIn => ({ name: 'Zqford', parentKind: 'country', code: 'DE', visitedOn: '2087-06-02', point: H, ...extra });

interface Row { n: number; start: RouteStart | null | undefined; places?: TripItemPlace[]; cities?: CityIn[]; flights?: RouteFlight[] }
const ROWS: Row[] = [
  { n: 1, start: CAR, cities: [A(), B()] },
  { n: 2, start: CAR },
  { n: 3, start: CAR, cities: [A()] },
  { n: 4, start: CAR, cities: [A({ point: H }), B()] },
  { n: 5, start: CAR, cities: [A(), B({ point: H })] },
  { n: 6, start: CAR, cities: [A(), C(), B()] },
  { n: 9, start: AIR, cities: [A(), B()] },
  { n: 10, start: AIR, cities: [B()], flights: [fl(1, '2087-06-01', 'ZQA', 'ZQB')] },
  { n: 11, start: AIR, flights: [fl(1, '2087-06-01', 'ZQC', 'ZQB')] },
  { n: 12, start: AIR, flights: [fl(1, '2087-06-01', 'ZQA', 'ZQB'), fl(2, '2087-06-05', 'ZQB', 'ZQA')] },
  { n: 13, start: AIR, flights: [fl(1, '2087-06-01', 'ZQA', 'ZQB')] },
  { n: 14, start: AIR },
  { n: 15, start: AIR, cities: [B()], flights: [fl(1, '2087-06-01', 'ZQB', 'ZQX')] },
  { n: 16, start: AIR, places: [{ kind: 'country', code: 'FR' }, { kind: 'country', code: 'DE' }] },
  { n: 17, start: CAR, flights: [fl(1, '2087-06-01', 'ZQB', 'ZQC')] },
];
const rowOf = (n: number) => ROWS.find((r) => r.n === n) as Row;
/** The row's stops and model with its own start, or with `start` given (`undefined` passed means no start at all). */
function run(r: Row, ...given: [RouteStart | null | undefined] | []) {
  const start = given.length === 0 ? r.start : given[0];
  const { trip, points } = item(r.places ?? [], r.cities ?? []);
  const stops = routeStops(trip, points, r.flights ?? [], start);
  return { stops, model: routeMap(stops) };
}
/** `n label`, the date label when there is one, and the roles, one string per stop. */
const show = (stops: RouteStop[]) => stops.map((s) => [
  `${s.n} ${s.label}`, s.dateLabel ?? '', s.flightIn === undefined ? '' : `in${s.flightIn}`, s.flightOut === undefined ? '' : `out${s.flightOut}`,
].join('|'));
const arcsOf = (m: ReturnType<typeof routeMap>) => (m === null ? [] : m.arcs.map((_, i) => (m.flights?.some((f) => f.arc === i) ? 'flight' : 'place')));
const HOME = 'Home · Zqville';
const ZQA = 'ZQA · Zqville';

describe('TR1AW-R2 Truth table 2, Car rows 1 to 8', () => {
  it('row 1: Home, A, B, Home; place arcs only; three dots, the first numbered 1 and 4', () => {
    const { stops, model } = run(rowOf(1));
    expect(show(stops)).toEqual([`1 ${HOME}|||`, '2 Zqtown, France|1 Jun 2087||', '3 Zqdale, Italy|4 Jun 2087||', `4 ${HOME}|||`]);
    expect(arcsOf(model)).toEqual(['place', 'place', 'place']);
    expect(routeDots(stops).map((d) => d.numbers)).toEqual([[1, 4], [2], [3]]);
  });
  it('row 2: no places collapses to one Home stop; no Route', () => {
    const { stops, model } = run(rowOf(2));
    expect(show(stops)).toEqual([`1 ${HOME}|||`]);
    expect(routeShown(stops)).toBe(false);
    expect(model).toBeNull();
  });
  it('row 3: one city gives three stops and a Route', () => {
    const { stops, model } = run(rowOf(3));
    expect(show(stops)).toEqual([`1 ${HOME}|||`, '2 Zqtown, France|1 Jun 2087||', `3 ${HOME}|||`]);
    expect(routeShown(stops)).toBe(true);
    expect(arcsOf(model)).toEqual(['place', 'place']);
  });
  it('row 4: A at the home point is absorbed by the start, which keeps its label and takes A\'s date', () => {
    const { stops, model } = run(rowOf(4));
    expect(show(stops)).toEqual([`1 ${HOME}|1 Jun 2087||`, '2 Zqdale, Italy|4 Jun 2087||', `3 ${HOME}|||`]);
    expect(stops.some((s) => s.label.startsWith('Zqtown'))).toBe(false);
    expect(arcsOf(model)).toEqual(['place', 'place']);
  });
  it('row 5: B at the home point, dated last, is absorbed by the end, which keeps B\'s date', () => {
    const { stops, model } = run(rowOf(5));
    expect(show(stops)).toEqual([`1 ${HOME}|||`, '2 Zqtown, France|1 Jun 2087||', `3 ${HOME}|4 Jun 2087||`]);
    expect(arcsOf(model)).toEqual(['place', 'place']);
  });
  it('row 6: the home point reached again in the middle is its own stop on the start\'s dot', () => {
    const { stops, model } = run(rowOf(6));
    expect(show(stops)).toEqual([`1 ${HOME}|||`, '2 Zqtown, France|1 Jun 2087||', '3 Zqford, Germany|2 Jun 2087||', '4 Zqdale, Italy|4 Jun 2087||', `5 ${HOME}|||`]);
    expect(routeDots(stops)[0].numbers).toEqual([1, 3, 5]);
    expect(arcsOf(model)).toEqual(['place', 'place', 'place', 'place']);
  });
  it.each([1, 3, 4, 5, 6, 9, 10, 11, 12, 13, 15, 16, 17])('row 7 (fixture of row %i): no start gives exactly the untyped stops and arcs', (n) => {
    const r = rowOf(n);
    const { trip, points } = item(r.places ?? [], r.cities ?? []);
    const plain = routeStops(trip, points, r.flights ?? []);
    const none = run(r, undefined);
    expect(JSON.stringify(none.stops)).toBe(JSON.stringify(plain));
    expect(JSON.stringify(none.model)).toBe(JSON.stringify(routeMap(plain)));
  });
  it.each([1, 3, 4, 5, 6, 9, 10, 11, 12, 13, 15, 16, 17])('row 8 (fixture of row %i): start null is byte-equal to row 7', (n) => {
    const r = rowOf(n);
    expect(JSON.stringify(run(r, null))).toBe(JSON.stringify(run(r, undefined)));
  });
});

describe('TR1AW-R3 Truth table 2, Air rows 9 to 17', () => {
  it('row 9: ZQA, A, B, ZQA', () => {
    expect(show(run(rowOf(9)).stops)).toEqual([`1 ${ZQA}|||`, '2 Zqtown, France|1 Jun 2087||', '3 Zqdale, Italy|4 Jun 2087||', `4 ${ZQA}|||`]);
  });
  it('row 10: the start absorbs the first flight\'s origin with its date and flightOut', () => {
    expect(show(run(rowOf(10)).stops)).toEqual([`1 ${ZQA}|1 Jun 2087||out1`, '2 ZQB · Zqtown|1 Jun 2087|in1|', '3 Zqdale, Italy|4 Jun 2087||', `4 ${ZQA}|||`]);
  });
  it('row 11: a first flight from elsewhere keeps its origin as a stop after the start', () => {
    expect(show(run(rowOf(11)).stops)).toEqual([`1 ${ZQA}|||`, '2 ZQC · Zqdale Field|1 Jun 2087||out1', '3 ZQB · Zqtown|1 Jun 2087|in1|', `4 ${ZQA}|||`]);
  });
  it('row 12: out and back by air gives three stops, no extra', () => {
    expect(show(run(rowOf(12)).stops)).toEqual([`1 ${ZQA}|1 Jun 2087||out1`, '2 ZQB · Zqtown|1 Jun 2087|in1|out2', `3 ${ZQA}|5 Jun 2087|in2|`]);
  });
  it('row 13: one flight out, the return drawn to the start', () => {
    expect(show(run(rowOf(13)).stops)).toEqual([`1 ${ZQA}|1 Jun 2087||out1`, '2 ZQB · Zqtown|1 Jun 2087|in1|', `3 ${ZQA}|||`]);
  });
  it('row 14: nothing on the item collapses to one stop; no Route', () => {
    const { stops, model } = run(rowOf(14));
    expect(show(stops)).toEqual([`1 ${ZQA}|||`]);
    expect(model).toBeNull();
  });
  it('row 15: a flight with one known end gives that airport with no role, between the bookends', () => {
    expect(show(run(rowOf(15)).stops)).toEqual([`1 ${ZQA}|||`, '2 ZQB · Zqtown|1 Jun 2087||', '3 Zqdale, Italy|4 Jun 2087||', `4 ${ZQA}|||`]);
  });
  it('row 16: country-only stops', () => {
    expect(show(run(rowOf(16)).stops)).toEqual([`1 ${ZQA}|||`, '2 France|||', '3 Germany|||', `4 ${ZQA}|||`]);
  });
  it('row 17: a Car item with a typed flight keeps the flight between Home and Home', () => {
    expect(show(run(rowOf(17)).stops)).toEqual([`1 ${HOME}|||`, '2 ZQB · Zqtown|1 Jun 2087||out1', '3 ZQC · Zqdale Field|1 Jun 2087|in1|', `4 ${HOME}|||`]);
  });
});

describe('TR1AW-R4 arcs of every row', () => {
  const EXPECTED: Record<number, { arcs: string[]; flights?: number[] }> = {
    1: { arcs: ['place', 'place', 'place'] }, 2: { arcs: [] }, 3: { arcs: ['place', 'place'] }, 4: { arcs: ['place', 'place'] },
    5: { arcs: ['place', 'place'] }, 6: { arcs: ['place', 'place', 'place', 'place'] },
    9: { arcs: ['flight', 'place', 'flight'], flights: [0, 2] }, 10: { arcs: ['flight', 'place', 'flight'], flights: [0, 2] },
    11: { arcs: ['place', 'flight', 'flight'], flights: [1, 2] }, 12: { arcs: ['flight', 'flight'], flights: [0, 1] },
    13: { arcs: ['flight', 'flight'], flights: [0, 1] }, 14: { arcs: [] }, 15: { arcs: ['place', 'place', 'flight'], flights: [2] },
    16: { arcs: ['flight', 'place', 'flight'], flights: [0, 2] }, 17: { arcs: ['place', 'flight', 'place'], flights: [1] },
  };
  it.each(ROWS.map((r) => r.n))('row %i: arc kinds, the flights list, and chevrons plus planes equal arcs', (n) => {
    const { model } = run(rowOf(n));
    const want = EXPECTED[n];
    expect(arcsOf(model)).toEqual(want.arcs);
    if (model === null) return;
    if (want.flights === undefined) expect('flights' in model).toBe(false);
    else expect(model.flights?.map((f) => f.arc)).toEqual(want.flights);
    expect(model.chevrons.length + (model.flights?.length ?? 0)).toBe(model.arcs.length);
  });
  it('row 11: no flight arc is invented between the start and a different first-flight origin', () => {
    const { model } = run(rowOf(11));
    expect(model?.flights?.some((f) => f.arc === 0)).toBe(false);
  });
  it('rows 1 to 6: a Car item with no real flight has no flights key and no plane', () => {
    for (const n of [1, 3, 4, 5, 6]) expect('flights' in (run(rowOf(n)).model ?? {})).toBe(false);
  });
});

describe('TR1AW-R5 absorption rows 4, 5, 10, 12: label, date, roles', () => {
  it('row 4: the merged start is a Home city stop with A\'s day, no roles', () => {
    const s = run(rowOf(4)).stops[0];
    expect([s.label, s.short, s.kind, s.visitedOn, s.flightIn, s.flightOut, s.bookendFlight]).toEqual([HOME, 'Home', 'city', '2087-06-01', undefined, undefined, undefined]);
  });
  it('row 5: the merged end keeps B\'s day and the Home name', () => {
    const stops = run(rowOf(5)).stops;
    const s = stops[stops.length - 1];
    expect([s.label, s.visitedOn, s.flightOut]).toEqual([HOME, '2087-06-04', undefined]);
  });
  it('row 10: the start reads exactly as the first flight\'s origin reads on an untyped item', () => {
    const r = rowOf(10);
    const typed = run(r).stops[0];
    const plain = run(r, undefined).stops[0];
    expect(typed).toEqual(plain);
  });
  it('row 12: the end takes the return flight\'s flightIn and has no flightOut', () => {
    const stops = run(rowOf(12)).stops;
    const end = stops[stops.length - 1];
    expect([end.flightIn, end.flightOut, end.bookendFlight]).toEqual([2, undefined, undefined]);
    expect(stops[0].flightOut).toBe(1);
  });
  it('a range absorbed by the start keeps its range label', () => {
    const { trip, points } = item([], [A({ point: H, visitedUntil: '2087-06-03' }), B()]);
    const s = routeStops(trip, points, [], CAR)[0];
    expect([s.label, s.visitedOn, s.visitedUntil, s.dateLabel]).toEqual([HOME, '2087-06-01', '2087-06-03', '1–3 Jun 2087']);
  });
});

describe('TR1AW-R6 the frame counts the bookends', () => {
  const NV_HOME: RouteStart = { mode: 'car', name: 'Zqvale', parentKind: 'state', code: 'NV', lat: 39.53, lon: -119.81 };
  const US_PLACES: TripItemPlace[] = [{ kind: 'state', code: 'CA' }, { kind: 'park', code: 'yose' }];
  const frameOf = (start: RouteStart) => {
    const { trip, points } = item(US_PLACES, []);
    return routeMap(routeStops(trip, points, [], start))?.frame;
  };
  it('a US-state home with US stops draws the US frame', () => expect(frameOf(NV_HOME)).toBe('us'));
  it('a non-US home with all-US stops draws the World frame', () => expect(frameOf(CAR)).toBe('world'));
  it('a US airport with US stops draws the US frame', () => expect(frameOf(AIR)).toBe('us'));
  it('a non-US airport with US stops draws the World frame', () => {
    expect(frameOf({ mode: 'air', airport: { code: 'ZQK', name: 'Zqk Field', city: 'Zqkton', country: 'CA', lat: 45.1, lon: -75.2 } })).toBe('world');
  });
  it('the untyped item of the same stops is on the US frame', () => {
    const { trip, points } = item(US_PLACES, []);
    expect(routeMap(routeStops(trip, points))?.frame).toBe('us');
  });
  it('a state home takes the icon a city with that parent takes', () => {
    const { trip, points } = item(US_PLACES, []);
    const s = routeStops(trip, points, [], NV_HOME)[0];
    const flag = cityFlag({ parentKind: 'state', code: 'NV' });
    expect(s.icon).toEqual(flag === null ? { type: 'none' } : { type: 'flag', flag });
    expect(s.usKind).toBe(true);
  });
});

describe('TR1AW-R7 dots, numbers and the accessible name', () => {
  it('the start and the end share one dot numbered [1, n]', () => {
    const stops = run(rowOf(9)).stops;
    expect(routeDots(stops)[0].numbers).toEqual([1, 4]);
    expect(run(rowOf(9)).model?.dots[0].text).toBe('1,4');
  });
  it('the Car svg name reads Home at both ends, no dates', () => {
    expect(routeAriaLabel(run(rowOf(1)).stops)).toBe('Route: 1 Home, 2 Zqtown, 3 Zqdale, 4 Home');
  });
  it('the Air svg name reads the bare code at both ends', () => {
    expect(routeAriaLabel(run(rowOf(9)).stops)).toBe('Route: 1 ZQA, 2 Zqtown, 3 Zqdale, 4 ZQA');
  });
  it.each(ROWS.map((r) => r.n))('row %i: numbers run 1..n, the last point is the first, input untouched, deterministic, no invented (0, 0)', (n) => {
    const r = rowOf(n);
    const { trip, points } = item(r.places ?? [], r.cities ?? []);
    const before = JSON.stringify([trip, [...points], r.flights ?? [], r.start]);
    const stops = routeStops(trip, points, r.flights ?? [], r.start);
    expect(JSON.stringify([trip, [...points], r.flights ?? [], r.start])).toBe(before);
    expect(JSON.stringify(routeStops(trip, points, r.flights ?? [], r.start))).toBe(JSON.stringify(stops));
    expect(stops.map((s) => s.n)).toEqual(stops.map((_, i) => i + 1));
    const first = stops[0];
    const last = stops[stops.length - 1];
    expect([last.lat, last.lon]).toEqual([first.lat, first.lon]);
    expect(stops.some((s) => s.lat === 0 && s.lon === 0)).toBe(false);
  });
});

describe('TR1AW-R8 availability: an invalid start is ignored, a real 0 is kept', () => {
  const r = rowOf(1);
  const plain = () => run(r, undefined);
  it.each([
    ['NaN latitude', { ...CAR, lat: Number.NaN }],
    ['latitude out of range', { ...CAR, lat: 91 }],
    ['longitude out of range', { ...CAR, lon: -181 }],
    ['an airport with no finite point', { mode: 'air', airport: { ...AIRPORTS.ZQA, lon: Number.POSITIVE_INFINITY } }],
  ] as [string, RouteStart][])('%s: the result equals the untyped result', (_name, start) => {
    expect(JSON.stringify(run(r, start))).toBe(JSON.stringify(plain()));
  });
  it('a home on the equator (latitude 0) is a real start', () => {
    const stops = run(r, { ...CAR, lat: 0, lon: 10.5 }).stops;
    expect([stops[0].label, stops[0].lat]).toEqual([HOME, 0]);
    expect(stops).toHaveLength(4);
  });
});

describe('TR1AW-R9 source scan of routeStops.ts', () => {
  const src = readFileSync(fileURLToPath(new URL('./routeStops.ts', import.meta.url)), 'utf8');
  // The two clock needles are built from parts so this file itself passes the no-clock scan (acceptance #22).
  it.each(['new ' + 'Date(', 'Date.' + 'now(', '.reduce(', "'use client'", 'airportData', 'airportLookup'])('has no %s', (needle) => {
    expect(src.includes(needle)).toBe(false);
  });
});
