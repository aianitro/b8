// TR1at — the Route's stops with flights (plan/tasks/TR1at-trip-flights/SPEC.md S1 to S7 as amended, DQ9 to DQ13; TRF-S1 to
// TRF-S16). Node, no DOM. Airports are fabricated as already-resolved points (the page resolves them from the server-only
// table; this derivation never sees it): real codes with rounded public coordinates, the unknown code `ZQX` as null. Towns
// are `Zq…`, dates in 2087.

import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { cityIdentity, type CityParentKind, type TripCity } from '@b8/contracts/travelCities';
import type { TripItemPlace } from '@b8/contracts/trips';
import {
  routeAriaLabel, routeDots, routeFlightsOf, routeShown, routeStops, type RouteAirport, type RouteFlight, type RoutePoint, type RouteStop,
} from './routeStops';

type CityIn = { name: string; parentKind: CityParentKind; code: string; visitedOn?: string | null; point?: RoutePoint | null };

function item(places: TripItemPlace[], cities: CityIn[]) {
  const trip = {
    places,
    cities: cities.map((c): TripCity => ({
      name: c.name, parentKind: c.parentKind, code: c.code, source: c.point ? 'list' : 'unresolved', visitedOn: c.visitedOn ?? null, onList: true,
    })),
  };
  const points = new Map<string, RoutePoint>();
  for (const c of cities) if (c.point) points.set(cityIdentity(c), c.point);
  return { trip, points };
}

const AIRPORTS: Record<string, RouteAirport> = {
  SFO: { code: 'SFO', name: 'San Francisco International Airport', city: 'San Francisco', country: 'US', lat: 37.6198, lon: -122.3748 },
  CDG: { code: 'CDG', name: 'Charles de Gaulle International Airport', city: 'Paris', country: 'FR', lat: 49.009, lon: 2.5541 },
  FCO: { code: 'FCO', name: 'Rome–Fiumicino Leonardo da Vinci International Airport', city: 'Rome', country: 'IT', lat: 41.8045, lon: 12.252 },
  ORD: { code: 'ORD', name: "Chicago O'Hare International Airport", city: 'Chicago', country: 'US', lat: 41.9786, lon: -87.9048 },
  DEN: { code: 'DEN', name: 'Denver International Airport', city: 'Denver', country: 'US', lat: 39.8617, lon: -104.6731 },
  YYZ: { code: 'YYZ', name: 'Toronto Pearson International Airport', city: 'Toronto', country: 'CA', lat: 43.6772, lon: -79.6306 },
  SJU: { code: 'SJU', name: 'Luis Munoz Marin International Airport', city: 'San Juan', country: 'PR', lat: 18.4394, lon: -66.0018 },
  ZQN: { code: 'ZQN', name: 'Zq Null Field', city: null, country: 'GH', lat: 0, lon: 0 },
};
const lookup = (code: string): RouteAirport | null => AIRPORTS[code] ?? null;
const fl = (id: number, date: string, origin: string, destination: string): RouteFlight => ({ id, date, origin: lookup(origin), destination: lookup(destination) });
const codes = (stops: RouteStop[]) => stops.map((s) => (s.kind === 'airport' ? s.code : s.short));
const LYON = { lat: 45.76, lon: 4.84 };
const ROME = { lat: 41.9, lon: 12.5 };

describe('routeStops with flights', () => {
  it('TRF-S1 a flight A to B gives two stops in that order; with no places the Route is shown (n = 2)', () => {
    const { trip, points } = item([], []);
    const stops = routeStops(trip, points, [fl(1, '2087-06-01', 'SFO', 'CDG')]);
    expect(codes(stops)).toEqual(['SFO', 'CDG']);
    expect(stops.map((s) => s.n)).toEqual([1, 2]);
    expect(stops.map((s) => s.kind)).toEqual(['airport', 'airport']);
    expect(stops[0].flightOut).toBe(1);
    expect(stops[1].flightIn).toBe(1);
    expect(routeShown(stops)).toBe(true);
  });

  it('TRF-S2 DQ9: a city and a flight on the same day give the flight first, then the city; never the city first', () => {
    const { trip, points } = item([], [{ name: 'Zqlyon', parentKind: 'country', code: 'FR', visitedOn: '2087-06-02', point: LYON }]);
    const stops = routeStops(trip, points, [fl(1, '2087-06-02', 'SFO', 'CDG')]);
    expect(codes(stops)).toEqual(['SFO', 'CDG', 'Zqlyon']);
    expect(codes(stops)[0]).not.toBe('Zqlyon');
  });

  it('TRF-S3 the hop: city X on day 1, flight X\' to Y\' on day 2, city Y on day 2 gives X, X\', Y\', Y', () => {
    const { trip, points } = item([], [
      { name: 'Zqparis', parentKind: 'country', code: 'FR', visitedOn: '2087-06-01', point: { lat: 48.86, lon: 2.35 } },
      { name: 'Zqrome', parentKind: 'country', code: 'IT', visitedOn: '2087-06-02', point: ROME },
    ]);
    expect(codes(routeStops(trip, points, [fl(4, '2087-06-02', 'CDG', 'FCO')]))).toEqual(['Zqparis', 'CDG', 'FCO', 'Zqrome']);
  });

  it('TRF-S4 dated places and flights interleave by date; flights on one date go by id', () => {
    const { trip, points } = item([{ kind: 'country', code: 'IS', visitedOn: '2087-06-04' }], [
      { name: 'Zqlyon', parentKind: 'country', code: 'FR', visitedOn: '2087-06-02', point: LYON },
      { name: 'Zqrome', parentKind: 'country', code: 'IT', visitedOn: '2087-06-06', point: ROME },
    ]);
    const stops = routeStops(trip, points, [
      fl(9, '2087-06-05', 'ORD', 'DEN'), fl(3, '2087-06-01', 'SFO', 'CDG'), fl(2, '2087-06-05', 'YYZ', 'ORD'),
    ]);
    // 06-01 SFO CDG; 06-02 Zqlyon; 06-04 Iceland; 06-05 id 2 YYZ ORD then id 9 ORD (collapsed) DEN; 06-06 Zqrome.
    expect(codes(stops)).toEqual(['SFO', 'CDG', 'Zqlyon', 'Iceland', 'YYZ', 'ORD', 'DEN', 'Zqrome']);
  });

  it('TRF-S5 undated places come after every flight; an undated item with flights and undated places gives the flight stops first', () => {
    const { trip, points } = item([{ kind: 'country', code: 'JP' }], [{ name: 'Zqchi', parentKind: 'state', code: 'IL', point: { lat: 41.88, lon: -87.63 } }]);
    expect(codes(routeStops(trip, points, [fl(1, '2087-08-01', 'ORD', 'DEN')]))).toEqual(['ORD', 'DEN', 'Japan', 'Zqchi']);
    const dated = item([{ kind: 'country', code: 'JP' }, { kind: 'country', code: 'IS', visitedOn: '2087-09-01' }], []);
    expect(codes(routeStops(dated.trip, dated.points, [fl(1, '2087-10-01', 'ORD', 'DEN')]))).toEqual(['Iceland', 'ORD', 'DEN', 'Japan']);
  });

  it('TRF-S6 collapse across kinds: A to B then B to C gives A, B, C, with B holding flightIn of the first and flightOut of the second', () => {
    const { trip, points } = item([], []);
    const stops = routeStops(trip, points, [fl(1, '2087-06-01', 'SFO', 'ORD'), fl(2, '2087-06-01', 'ORD', 'DEN')]);
    expect(codes(stops)).toEqual(['SFO', 'ORD', 'DEN']);
    expect(stops.map((s) => s.n)).toEqual([1, 2, 3]);
    expect([stops[1].flightIn, stops[1].flightOut]).toEqual([1, 2]);
    expect(stops[0].flightIn).toBeUndefined();
    expect(stops[2].flightOut).toBeUndefined();
    // A place at the airport's point merged AFTER it leaves no flightOut (the last merged stop has none).
    const at = item([], [{ name: 'Zqord', parentKind: 'state', code: 'IL', visitedOn: '2087-06-02', point: { lat: 41.9786, lon: -87.9048 } }]);
    const merged = routeStops(at.trip, at.points, [fl(1, '2087-06-01', 'SFO', 'ORD')]);
    expect(codes(merged)).toEqual(['SFO', 'ORD']);
    expect(merged[1].flightIn).toBe(1);
    expect('flightOut' in merged[1]).toBe(false);
  });

  it('TRF-S7 a non-adjacent return (home A, away B, back A) is not collapsed: one dot numbered 1,3', () => {
    const { trip, points } = item([], []);
    const stops = routeStops(trip, points, [fl(1, '2087-06-01', 'SFO', 'CDG'), fl(2, '2087-06-09', 'CDG', 'SFO')]);
    expect(codes(stops)).toEqual(['SFO', 'CDG', 'SFO']);
    expect(routeDots(stops).map((d) => d.numbers.join(','))).toEqual(['1,3', '2']);
  });

  it('TRF-S8 an unknown airport contributes no stop: its partner is an ordinary stop with no role; both unknown give nothing', () => {
    const { trip, points } = item([], []);
    const one = routeStops(trip, points, [fl(1, '2087-09-01', 'ZQX', 'CDG')]);
    expect(codes(one)).toEqual(['CDG']);
    expect('flightIn' in one[0] || 'flightOut' in one[0]).toBe(false);
    expect(routeShown(one)).toBe(false);
    expect(routeStops(trip, points, [fl(1, '2087-09-01', 'ZQX', 'ZQY')])).toEqual([]);
    expect(routeFlightsOf([{ id: 1, date: '2087-09-01', origin: 'ZQX', destination: 'CDG' }], lookup)).toEqual([
      { id: 1, date: '2087-09-01', origin: null, destination: AIRPORTS.CDG },
    ]);
    const withCity = item([], [{ name: 'Zqnice', parentKind: 'country', code: 'FR', visitedOn: '2087-09-02', point: { lat: 43.7, lon: 7.27 } }]);
    const delta = routeStops(withCity.trip, withCity.points, [fl(1, '2087-09-01', 'ZQX', 'CDG')]);
    expect(codes(delta)).toEqual(['CDG', 'Zqnice']);
    expect(delta.some((s) => s.flightIn !== undefined || s.flightOut !== undefined)).toBe(false);
  });

  it('TRF-S9 an airport neither suppresses nor is suppressed: FR + a city in FR + a flight to CDG gives CDG then the city, no FR', () => {
    const { trip, points } = item([{ kind: 'country', code: 'FR' }], [{ name: 'Zqlyon', parentKind: 'country', code: 'FR', visitedOn: '2087-06-03', point: LYON }]);
    expect(codes(routeStops(trip, points, [fl(1, '2087-06-01', 'SFO', 'CDG')]))).toEqual(['SFO', 'CDG', 'Zqlyon']);
    // Without the city, FR stays a stop beside CDG: the airport removes nothing.
    const alone = item([{ kind: 'country', code: 'FR' }], []);
    expect(codes(routeStops(alone.trip, alone.points, [fl(1, '2087-06-01', 'SFO', 'CDG')]))).toEqual(['SFO', 'CDG', 'France']);
  });

  it('TRF-S10 no snapping: an airport and a city 0.1 degrees apart are two stops', () => {
    const { trip, points } = item([], [{ name: 'Zqnear', parentKind: 'country', code: 'FR', visitedOn: '2087-06-02', point: { lat: 49.109, lon: 2.5541 } }]);
    expect(codes(routeStops(trip, points, [fl(1, '2087-06-01', 'SFO', 'CDG')]))).toEqual(['SFO', 'CDG', 'Zqnear']);
  });

  it('TRF-S11 frame flag: a US-country airport is US-kind; a Canadian and a Puerto Rico airport are not', () => {
    const { trip, points } = item([], []);
    const stops = routeStops(trip, points, [fl(1, '2087-06-01', 'ORD', 'YYZ'), fl(2, '2087-06-02', 'YYZ', 'SJU')]);
    expect(stops.map((s) => [s.code, s.usKind])).toEqual([['ORD', true], ['YYZ', false], ['SJU', false]]);
  });

  it('TRF-S12 legend: CODE · City with the country flag; no city gives CODE · name; the svg reads the bare code; the date is the flight\'s', () => {
    const { trip, points } = item([], []);
    const stops = routeStops(trip, points, [fl(1, '2087-06-05', 'CDG', 'ZQN')]);
    expect(stops.map((s) => s.label)).toEqual(['CDG · Paris', 'ZQN · Zq Null Field']);
    expect(stops.map((s) => s.icon)).toEqual([{ type: 'flag', flag: '🇫🇷' }, { type: 'flag', flag: '🇬🇭' }]);
    expect(stops.map((s) => [s.visitedOn, s.dateLabel])).toEqual([['2087-06-05', '5 Jun 2087'], ['2087-06-05', '5 Jun 2087']]);
    expect(routeAriaLabel(stops)).toBe('Route: 1 CDG, 2 ZQN');
  });

  it('TRF-S13 an airport at latitude 0 and longitude 0 is a stop', () => {
    const { trip, points } = item([], []);
    const stops = routeStops(trip, points, [fl(1, '2087-06-05', 'CDG', 'ZQN')]);
    expect(stops).toHaveLength(2);
    expect([stops[1].lat, stops[1].lon]).toEqual([0, 0]);
  });

  it('TRF-S14 flightless input gives exactly the TR1as result: same stops, no flightIn or flightOut keys', () => {
    const fixtures = [
      item([{ kind: 'country', code: 'FR' }, { kind: 'park', code: 'yell' }, { kind: 'country', code: 'IS', visitedOn: '2087-06-04' }], [
        { name: 'Zqlyon', parentKind: 'country', code: 'FR', visitedOn: '2087-06-02', point: LYON },
        { name: 'Zqchi', parentKind: 'state', code: 'IL', point: { lat: 41.88, lon: -87.63 } },
      ]),
      item([], [
        { name: 'Paris', parentKind: 'country', code: 'FR', visitedOn: '2087-06-01', point: { lat: 48.86, lon: 2.35 } },
        { name: 'Lyon', parentKind: 'country', code: 'FR', visitedOn: '2087-06-03', point: LYON },
        { name: 'Rome', parentKind: 'country', code: 'IT', visitedOn: '2087-06-05', point: ROME },
      ]),
    ];
    for (const { trip, points } of fixtures) {
      const before = routeStops(trip, points);
      expect(routeStops(trip, points, [])).toEqual(before);
      for (const s of before) expect('flightIn' in s || 'flightOut' in s).toBe(false);
    }
    // The TR1as Europe fixture's stops hash as they did before TR1at (captured on HEAD 76615fb).
    const { trip, points } = fixtures[1];
    expect(createHash('sha256').update(JSON.stringify(routeStops(trip, points))).digest('hex'))
      .toBe('0c1457a9a6ef8f494ec1ed787d6fa786ee098b483b35c6cfb210b8416e9ac67d');
  });

  it('TRF-S15 the same input twice gives equal output, and the input is not mutated', () => {
    const { trip, points } = item([], [{ name: 'Zqlyon', parentKind: 'country', code: 'FR', visitedOn: '2087-06-03', point: LYON }]);
    const flights = [fl(3, '2087-06-10', 'FCO', 'SFO'), fl(1, '2087-06-01', 'SFO', 'CDG'), fl(2, '2087-06-05', 'CDG', 'FCO')];
    const snapshot = JSON.stringify({ trip, flights });
    expect(routeStops(trip, points, flights)).toEqual(routeStops(trip, points, flights));
    expect(JSON.stringify({ trip, flights })).toBe(snapshot);
    expect(flights.map((f) => f.id)).toEqual([3, 1, 2]);
  });

  it('TRF-S16 linked and typed flights sort together by (date, id); a cancelled leg, excluded before derivation, contributes nothing', () => {
    const { trip, points } = item([], [{ name: 'Zqlyon', parentKind: 'country', code: 'FR', visitedOn: '2087-06-03', point: LYON }]);
    // The Alpha item of the probe: typed 1 SFO-CDG, linked 2 CDG-FCO, typed 3 FCO-SFO; the store already dropped a cancelled leg.
    const stops = routeStops(trip, points, [fl(3, '2087-06-10', 'FCO', 'SFO'), fl(2, '2087-06-05', 'CDG', 'FCO'), fl(1, '2087-06-01', 'SFO', 'CDG')]);
    expect(routeAriaLabel(stops)).toBe('Route: 1 SFO, 2 CDG, 3 Zqlyon, 4 CDG, 5 FCO, 6 SFO');
    expect(routeDots(stops).map((d) => d.numbers.join(','))).toEqual(['1,6', '2,4', '3', '5']);
    expect(stops.map((s) => [s.flightIn ?? null, s.flightOut ?? null])).toEqual([[null, 1], [1, null], [null, null], [null, 2], [2, 3], [3, null]]);
    // The same day: two flights go by id whichever is given first.
    const same = routeStops(item([], []).trip, new Map(), [fl(8, '2087-07-01', 'DEN', 'SFO'), fl(7, '2087-07-01', 'ORD', 'DEN')]);
    expect(codes(same)).toEqual(['ORD', 'DEN', 'SFO']);
  });
});
