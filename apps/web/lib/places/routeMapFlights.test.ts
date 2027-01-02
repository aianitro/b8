// TR1at — the Route map's geometry with flights (plan/tasks/TR1at-trip-flights/SPEC.md D2, D3, D4, D5, D7 and F1, F5 as
// amended; TRF-M1 to TRF-M12). The stops come from `routeStops` over fabricated items and fabricated, already-resolved
// airports (public codes with rounded public coordinates; the geometry never reads the airport table). Expected numbers are
// recomputed here from the projection, not copied from the module.
//
// THE FLIGHTLESS SNAPSHOT (TRF-M1). The three TR1as fixtures (Europe, US, world) were rendered on HEAD 76615fb before any
// TR1at edit, and the sha256 of the model (without `box`, the one field that holds unrounded floats and so could differ in
// the last bit between platforms, see PL6 A4) and of the section markup are embedded below with the markup's byte length.
// A flightless item must still produce exactly those bytes. Markup re-pinned 2027-01-01 (one places list): HEAD's bytes
// with the route legend `<ol>` cut out, checked equal before re-pinning; the model hashes are unchanged.
//
// TRF-M7 DIFFERS FROM THE SPEC'S EXAMPLE, as RM-4 did in TR1as: a flight from near SFO to near CDG spans about a third of the
// world frame's 960 units (1.3 times that is well under the frame), so it crops and does not reach the whole-frame case.
// The case asserts the crop that SFO-CDG really gets (computed here from the projection, both airports inside) and uses
// HNL, CDG and SYD (the date line's two sides) for the whole frame with its 3 % margin.

import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { stripRouteZoom } from '@/lib/travel/routeZoomStrip';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { cityIdentity, type CityParentKind, type TripCity } from '@b8/contracts/travelCities';
import type { TripItemPlace } from '@b8/contracts/trips';
import TripRouteMap from '@/components/TripRouteMap';
import { airportByCode } from '@/lib/travel/airportLookup';
import { routeStops, type RouteAirport, type RouteFlight, type RoutePoint, type RouteStop } from '@/lib/travel/routeStops';
import { mapWorld } from './mapWorld';
import { projectWorld } from './projection';
import { arcControl, chevronPoints, cropBox, isFlightArc, num, planeMark, routeMap, ROUTE_PLANE_PATH, type RouteMapModel } from './routeMap';

type CityIn = [name: string, parentKind: CityParentKind, code: string, lat: number, lon: number, visitedOn?: string];

const AIRPORTS: Record<string, RouteAirport> = {
  SFO: { code: 'SFO', name: 'San Francisco International Airport', city: 'San Francisco', country: 'US', lat: 37.6198, lon: -122.3748 },
  CDG: { code: 'CDG', name: 'Charles de Gaulle International Airport', city: 'Paris', country: 'FR', lat: 49.009, lon: 2.5541 },
  FCO: { code: 'FCO', name: 'Rome Fiumicino Airport', city: 'Rome', country: 'IT', lat: 41.8045, lon: 12.252 },
  ORD: { code: 'ORD', name: "Chicago O'Hare International Airport", city: 'Chicago', country: 'US', lat: 41.9786, lon: -87.9048 },
  DEN: { code: 'DEN', name: 'Denver International Airport', city: 'Denver', country: 'US', lat: 39.8617, lon: -104.6731 },
  YYZ: { code: 'YYZ', name: 'Toronto Pearson International Airport', city: 'Toronto', country: 'CA', lat: 43.6772, lon: -79.6306 },
  SJU: { code: 'SJU', name: 'Luis Munoz Marin International Airport', city: 'San Juan', country: 'PR', lat: 18.4394, lon: -66.0018 },
  HNL: { code: 'HNL', name: 'Daniel K Inouye International Airport', city: 'Honolulu', country: 'US', lat: 21.3187, lon: -157.9225 },
  SYD: { code: 'SYD', name: 'Sydney Kingsford Smith International Airport', city: 'Sydney', country: 'AU', lat: -33.9461, lon: 151.177 },
  MCI: { code: 'MCI', name: 'Kansas City International Airport', city: 'Kansas City', country: 'US', lat: 39.2976, lon: -94.7139 },
  ZQA: { code: 'ZQA', name: 'Zq Twin A', city: null, country: 'FR', lat: 46.5, lon: 2.5 },
  ZQB: { code: 'ZQB', name: 'Zq Twin B', city: null, country: 'FR', lat: 46.5, lon: 2.5 },
};
const fl = (id: number, date: string, origin: string, destination: string): RouteFlight => ({ id, date, origin: AIRPORTS[origin] ?? null, destination: AIRPORTS[destination] ?? null });

function stopsOf(places: TripItemPlace[], cities: CityIn[], flights: RouteFlight[] = []): RouteStop[] {
  const trip = {
    places,
    cities: cities.map(([name, parentKind, code, , , visitedOn]): TripCity => ({ name, parentKind, code, source: 'list', visitedOn: visitedOn ?? null, onList: true })),
  };
  const points = new Map<string, RoutePoint>(cities.map(([name, parentKind, code, lat, lon]) => [cityIdentity({ name, parentKind, code }), { lat, lon }]));
  return routeStops(trip, points, flights);
}
const must = (m: RouteMapModel | null): RouteMapModel => { if (m === null) throw new Error('no map'); return m; };
const render = (stops: RouteStop[]) => renderToStaticMarkup(createElement(TripRouteMap, { stops, map: routeMap(stops) }));
/** The same stops with every flight role removed: the "flightless budget of the same stops". */
const roleless = (stops: RouteStop[]): RouteStop[] => stops.map(({ flightIn: _in, flightOut: _out, ...rest }) => rest);
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

const EUROPE: CityIn[] = [['Paris', 'country', 'FR', 48.86, 2.35, '2087-06-01'], ['Lyon', 'country', 'FR', 45.76, 4.84, '2087-06-03'], ['Rome', 'country', 'IT', 41.9, 12.5, '2087-06-05']];
const US: CityIn[] = [['Chicago', 'state', 'IL', 41.88, -87.63, '2087-07-01'], ['Denver', 'state', 'CO', 39.74, -104.99, '2087-07-02'], ['Austin', 'state', 'TX', 30.27, -97.74, '2087-07-03']];
const WORLD: CityIn[] = [['Lisbon', 'country', 'PT', 38.72, -9.14, '2087-05-01'], ['Tokyo', 'country', 'JP', 35.68, 139.69, '2087-05-10']];
const WORLD_PLACES: TripItemPlace[] = [{ kind: 'country', code: 'FJ' }, { kind: 'park', code: 'yell' }];
/** The probe's Alpha item: typed 1 SFO-CDG, the city Zqlyon, linked 2 CDG-FCO, typed 3 FCO-SFO. */
const ALPHA = () => stopsOf([], [['Zqlyon', 'country', 'FR', 45.76, 4.84, '2087-06-03']], [fl(1, '2087-06-01', 'SFO', 'CDG'), fl(2, '2087-06-05', 'CDG', 'FCO'), fl(3, '2087-06-10', 'FCO', 'SFO')]);

describe('routeMap with flights', () => {
  it('TRF-M1 flightless stops give exactly the pre-change model and markup for the three TR1as fixtures', () => {
    const snapshots: [string, RouteStop[], string, string, number][] = [
      ['europe', stopsOf([], EUROPE), '213c78a127b6b54df65770c41b79c732ae382e60a8a14531963243770c24331a', 'e40cd9961c9d3a16f266bfd586935a686142e7a970b3bc127af89c1444bff628', 39836],
      ['us', stopsOf([], US), 'fdda439ce5a1acb2ae67b59d3b523ba74ed8683e3edfd984c5441d2206908c8f', '00d283cd97bbdba96d4f5dab18418220b6ae1bb2556f7bf766ddb1bd9cf1b8e4', 21507],
      ['world', stopsOf(WORLD_PLACES, WORLD), 'b8a45c149af649420263f630b7783426624d5676b9ca6647e8fc2bb96415bf17', '315be12ff2ce7c6306c4db7a932bacc908ccf352ecef4cb7d8811857b886b7df', 65023],
    ];
    for (const [name, stops, modelSha, htmlSha, htmlBytes] of snapshots) {
      const m = must(routeMap(stops));
      expect(Object.keys(m), name).toEqual(['frame', 'viewBox', 'box', 'land', 'arcs', 'chevrons', 'dots', 'strokeWidth', 'landStrokeWidth']);
      expect(sha(JSON.stringify({ ...m, box: undefined })), name).toBe(modelSha);
      const out = stripRouteZoom(render(stops));
      expect(out.length, name).toBe(htmlBytes);
      expect(sha(out), name).toBe(htmlSha);
      expect(out).not.toMatch(/data-route-flight|data-route-plane|stroke-dasharray/);
      // Passing an empty flight list is the same as passing none.
      expect(stripRouteZoom(render(name === 'world' ? stopsOf(WORLD_PLACES, WORLD, []) : stops))).toBe(out);
    }
  });

  it('TRF-M2 arc kinds: a flight arc where flightOut meets the next flightIn; place to airport, airport to place and a skipped endpoint are place arcs', () => {
    const alpha = ALPHA();
    const kinds = alpha.slice(1).map((s, i) => (isFlightArc(alpha[i], s) ? 'flight' : 'place'));
    expect(kinds).toEqual(['flight', 'place', 'place', 'flight', 'flight']);
    expect(must(routeMap(alpha)).flights?.map((f) => f.arc)).toEqual([0, 3, 4]);
    // ZQX has no point: CDG is an ordinary stop and the arc to the city is a place arc.
    const delta = stopsOf([], [['Zqnice', 'country', 'FR', 43.7, 7.27, '2087-09-02']], [fl(1, '2087-09-01', 'ZQX', 'CDG')]);
    expect(delta.map((s) => s.code)).toEqual(['CDG', 'FR']);
    const dm = must(routeMap(delta));
    expect(dm.flights).toBeUndefined();
    expect(dm.chevrons).toHaveLength(1);
    // Two flights that do not share a boundary: the arc between them is a place arc.
    const apart = stopsOf([], [], [fl(1, '2087-06-01', 'SFO', 'ORD'), fl(2, '2087-06-03', 'DEN', 'YYZ')]);
    expect(apart.slice(1).map((s, i) => isFlightArc(apart[i], s))).toEqual([true, false, true]);
    expect(isFlightArc({ flightOut: 1 }, { flightIn: 2 })).toBe(false);
    expect(isFlightArc({}, {})).toBe(false);
  });

  it('TRF-M3 a flight arc has no chevron and one plane at 0.25 P0 + 0.5 C + 0.25 P1; arcs = chevrons + planes = n - 1', () => {
    const alpha = ALPHA();
    const m = must(routeMap(alpha));
    expect(m.arcs).toHaveLength(alpha.length - 1);
    expect(m.chevrons.length + (m.flights?.length ?? 0)).toBe(alpha.length - 1);
    expect(m.chevrons).toHaveLength(2);
    const p0 = projectWorld(mapWorld.projection, AIRPORTS.SFO.lat, AIRPORTS.SFO.lon);
    const p1 = projectWorld(mapWorld.projection, AIRPORTS.CDG.lat, AIRPORTS.CDG.lon);
    const c = arcControl(p0, p1);
    const mid = [0.25 * p0[0] + 0.5 * c[0] + 0.25 * p1[0], 0.25 * p0[1] + 0.5 * c[1] + 0.25 * p1[1]];
    const plane = m.flights![0].plane;
    expect([plane.x, plane.y]).toEqual([num(mid[0]), num(mid[1])]);
    expect(plane.d).toBe(ROUTE_PLANE_PATH);
    const out = render(alpha);
    expect(count(out, /data-route-arc=""/g)).toBe(5);
    expect(count(out, /data-route-flight=""/g)).toBe(3);
    expect(count(out, /data-route-plane=""/g)).toBe(3);
    expect(count(out, /data-route-dir=""/g)).toBe(2);
    // No chevron is drawn on a flight arc: every data-route-dir path differs from the chevron of each flight arc.
    const u = m.box.width / 480;
    const chevronOfFirstFlight = chevronPoints(p0, c, p1, u);
    expect(out).not.toContain(`M${num(chevronOfFirstFlight.a[0])} ${num(chevronOfFirstFlight.a[1])}L`);
    for (const tag of out.match(/<path data-route-arc=""[^>]*>/g) ?? []) {
      expect(tag.includes('data-route-flight') === tag.includes('stroke-dasharray')).toBe(true);
    }
  });

  it('TRF-M4 a flight arc is dashed 6u 5u, each number rounded once; a place arc has no dash', () => {
    const alpha = ALPHA();
    const m = must(routeMap(alpha));
    const u = m.box.width / 480;
    for (const f of m.flights ?? []) expect(f.dash).toBe(`${num(6 * u)} ${num(5 * u)}`);
    const out = render(alpha);
    expect(count(out, /stroke-dasharray="/g)).toBe(3);
    expect(out).toContain(`stroke-dasharray="${num(6 * u)} ${num(5 * u)}"`);
    const place = out.match(/<path data-route-arc="" d="[^"]*"(\/>|><\/path>)/g) ?? [];
    expect(place).toHaveLength(2);
  });

  it('TRF-M5 heading and flip: an eastward chord is near 0 with no flip; a westward one is beyond 90 degrees and flipped', () => {
    const east = planeMark([0, 0], arcControl([0, 0], [100, 1]), [100, 1], 1);
    expect(Number(east.heading)).toBeCloseTo(0.57, 2);
    expect(east.flip).toBe(false);
    expect(east.transform).toBe(`translate(${east.x} ${east.y}) rotate(0.57) scale(1 1)`);
    const west = planeMark([100, 1], arcControl([100, 1], [0, 0]), [0, 0], 2.345);
    expect(Math.abs(Number(west.heading))).toBeGreaterThan(90);
    expect(west.heading).toBe('-179.43');
    expect(west.flip).toBe(true);
    expect(west.transform).toBe(`translate(${west.x} ${west.y}) rotate(-179.43) scale(2.35 -2.35)`);
    // In the Alpha item the last flight (FCO back to SFO) flies west and is flipped; the first (SFO to CDG) east and is not.
    const m = must(routeMap(ALPHA()));
    expect(m.flights!.map((f) => f.plane.flip)).toEqual([false, false, true]);
    for (const f of m.flights!) expect(f.plane.heading).toMatch(/^-?\d+(\.\d{1,2})?$/);
  });

  it('TRF-M6 the frame: ORD-DEN with Chicago and Denver is US; adding YYZ or SJU gives the world; HNL with Chicago is US', () => {
    const base: CityIn[] = [['Zqchicago', 'state', 'IL', 41.88, -87.63, '2087-08-02'], ['Zqdenver', 'state', 'CO', 39.74, -104.99, '2087-08-03']];
    expect(must(routeMap(stopsOf([], base, [fl(1, '2087-08-01', 'ORD', 'DEN')]))).frame).toBe('us');
    expect(must(routeMap(stopsOf([], base, [fl(1, '2087-08-01', 'ORD', 'DEN'), fl(2, '2087-08-04', 'DEN', 'YYZ')]))).frame).toBe('world');
    expect(must(routeMap(stopsOf([], base, [fl(1, '2087-08-01', 'ORD', 'DEN'), fl(2, '2087-08-04', 'DEN', 'SJU')]))).frame).toBe('world');
    expect(must(routeMap(stopsOf([], [base[0]], [fl(1, '2087-08-01', 'HNL', 'ORD')]))).frame).toBe('us');
    expect(must(routeMap(stopsOf([], [], [fl(1, '2087-10-01', 'YYZ', 'ORD')]))).frame).toBe('world');
  });

  it('TRF-M7 a transatlantic flight crops around both airports (see the header); a flight across the date line gets the whole frame', () => {
    const stops = stopsOf([], [], [fl(1, '2087-06-01', 'SFO', 'CDG')]);
    const m = must(routeMap(stops));
    expect(m.frame).toBe('world');
    const pts = [AIRPORTS.SFO, AIRPORTS.CDG].map((a) => projectWorld(mapWorld.projection, a.lat, a.lon));
    const box = cropBox(pts, mapWorld.width, mapWorld.height);
    expect(m.viewBox).toBe(`${num(box.x)} ${num(box.y)} ${num(box.width)} ${num(box.height)}`);
    for (const [x, y] of pts) expect(x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height).toBe(true);
    // SFO sits to the west of CDG: x ascending, lat and lon not swapped (CDG is north-east of SFO on screen).
    expect(pts[0][0]).toBeLessThan(pts[1][0]);
    expect(pts[1][1]).toBeLessThan(pts[0][1]);
    const whole = must(routeMap(stopsOf([], [], [fl(1, '2087-06-01', 'HNL', 'CDG'), fl(2, '2087-06-05', 'CDG', 'SYD')])));
    expect(whole.viewBox).toBe(`-28.8 -28.8 ${num(mapWorld.width + 57.6)} ${num(mapWorld.height + 57.6)}`);
    let all = mapWorld.otherLand?.length ?? 0;
    for (const d of Object.values(mapWorld.outlines)) all += d.length;
    expect(Buffer.byteLength(render(stops))).toBeLessThanOrEqual(all + 4000 + 2000);
  });

  it('TRF-M8 byte budgets: Europe and US with one in-crop flight at most 60,000 and at most the flightless section + 2,000; world-spanning within its sum', () => {
    const eu = stopsOf([], EUROPE, [fl(1, '2087-06-04', 'CDG', 'FCO')]);
    // Both airports inside the places' crop (DEN and MCI lie within Chicago, Denver and Austin's box), as F5 states the budget.
    const us = stopsOf([], US, [fl(1, '2087-07-02', 'DEN', 'MCI')]);
    for (const [name, withFlight, without, places] of [['europe', eu, stopsOf([], EUROPE), EUROPE], ['us', us, stopsOf([], US), US]] as const) {
      const bytes = Buffer.byteLength(render(withFlight));
      expect(must(routeMap(withFlight)).flights, name).toHaveLength(1);
      expect(bytes, name).toBeLessThanOrEqual(60000);
      // Against the same stops with no flight role, and against the item's places alone (two airports fewer).
      expect(bytes, name).toBeLessThanOrEqual(Buffer.byteLength(render(roleless(withFlight))) + 2000);
      expect(bytes, `${name} vs ${places.length} places`).toBeLessThanOrEqual(Buffer.byteLength(render(without)) + 2000);
    }
    // The same with the real table's labels (OurAirports names CDG's municipality at length), against the places alone.
    const real = (code: string): RouteAirport => airportByCode(code) as RouteAirport;
    const euReal = stopsOf([], EUROPE, [{ id: 1, date: '2087-06-04', origin: real('CDG'), destination: real('FCO') }]);
    const usReal = stopsOf([], US, [{ id: 1, date: '2087-07-02', origin: real('DEN'), destination: real('MCI') }]);
    expect(Buffer.byteLength(render(euReal))).toBeLessThanOrEqual(Buffer.byteLength(render(stopsOf([], EUROPE))) + 2000);
    expect(Buffer.byteLength(render(usReal))).toBeLessThanOrEqual(Buffer.byteLength(render(stopsOf([], US))) + 2000);
    const world = stopsOf(WORLD_PLACES, WORLD, [fl(1, '2087-05-05', 'SFO', 'SYD')]);
    let all = mapWorld.otherLand?.length ?? 0;
    for (const d of Object.values(mapWorld.outlines)) all += d.length;
    expect(Buffer.byteLength(render(world))).toBeLessThanOrEqual(all + 4000 + 2000);
  });

  it('TRF-M9 every emitted number has at most 2 decimals, and the plane is placed from unrounded points (rounded once)', () => {
    const out = render(ALPHA());
    const svg = out.slice(out.indexOf('<svg'), out.indexOf('</svg>'));
    for (const n of svg.match(/-?\d*\.\d+/g) ?? []) expect(n.split('.')[1].length).toBeLessThanOrEqual(2);
    // Find a flight whose midpoint differs when the points are rounded first: the model must give the once-at-the-end value.
    const r2 = (p: [number, number]): [number, number] => [Number(num(p[0])), Number(num(p[1]))];
    let differed = 0;
    for (const [a, b] of [['SFO', 'CDG'], ['CDG', 'FCO'], ['FCO', 'SFO'], ['ORD', 'YYZ'], ['DEN', 'SJU'], ['YYZ', 'CDG']]) {
      const m = must(routeMap(stopsOf([], [], [fl(1, '2087-06-01', a, b)])));
      const p0 = projectWorld(mapWorld.projection, AIRPORTS[a].lat, AIRPORTS[a].lon);
      const p1 = projectWorld(mapWorld.projection, AIRPORTS[b].lat, AIRPORTS[b].lon);
      const u = m.box.width / 480;
      const once = planeMark(p0, arcControl(p0, p1), p1, u);
      const perStep = planeMark(r2(p0), arcControl(r2(p0), r2(p1)), r2(p1), u);
      expect(m.flights![0].plane).toEqual(once);
      if (perStep.x !== once.x || perStep.y !== once.y || perStep.heading !== once.heading) differed += 1;
    }
    expect(differed).toBeGreaterThan(0);
  });

  it('TRF-M10 two renders of the same input are byte-identical', () => {
    expect(render(ALPHA())).toBe(render(ALPHA()));
    expect(JSON.stringify(routeMap(ALPHA()))).toBe(JSON.stringify(routeMap(ALPHA())));
  });

  it('TRF-M11 stops that collapse to one point are not drawn', () => {
    const stops = stopsOf([], [], [fl(1, '2087-06-01', 'ZQA', 'ZQB')]);
    expect(stops).toHaveLength(1);
    expect(routeMap(stops)).toBeNull();
    expect(render(stops)).toBe('');
  });

  it('TRF-M12 the geometry module imports no airport module; it receives resolved points', () => {
    const src = readFileSync(join(__dirname, 'routeMap.ts'), 'utf8');
    expect(src).not.toMatch(/from '[^']*(airportLookup|airportData)'/);
    expect(readFileSync(join(__dirname, '../travel/routeStops.ts'), 'utf8')).not.toMatch(/from '[^']*(airportLookup|airportData)'/);
    expect(readFileSync(join(__dirname, '../../components/TripRouteMap.tsx'), 'utf8')).not.toMatch(/airportLookup|airportData/);
  });
});
