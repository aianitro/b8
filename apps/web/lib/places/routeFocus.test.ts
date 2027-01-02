// TR1as3 — the Route map focuses on the ground trip (plan/tasks/TR1as3-route-focus/SPEC.md G1 to G4, F1 to F10, L1 to L5;
// RF-1 to RF-20). Node, no DOM. Every town is a fabricated `Zq…` name, every date in 2087; the one real code is the public
// IATA `SFO`, resolved from the bundled table. Every ratio, box and exit point below is RECOMPUTED here from the exported
// `cropBox` and the projection, never copied from the module, so a test cannot pass by agreeing with the code it checks.
//
// Two kinds of fixture. EAST (and its untyped twin ROAD) goes through `routeStops` exactly as the page does. The geometry
// cases (ratio table, tie-breaks, sides, corners) use stops built by hand (`st`), because what they need is a point at a
// chosen place and a flight between two chosen stops; `routeMap` reads only the fields a stop has either way.

import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { cityIdentity, type TripCity } from '@b8/contracts/travelCities';
import TripRouteMap from '@/components/TripRouteMap';
import { airportByCode } from '@/lib/travel/airportLookup';
import { routeAriaLabel, routeStops, type RouteAirport, type RouteFlight, type RoutePoint, type RouteStop } from '@/lib/travel/routeStops';
import { stripRouteZoom } from '@/lib/travel/routeZoomStrip';
import { mapUs } from './mapUs';
import { mapWorld } from './mapWorld';
import { projectUs, projectWorld } from './projection';
import {
  chevronPoints, cropBox, edgeExit, edgeLabel, isFlightLeg, num, pathRings, planeMark, ringsInBox, ringText, routeGroups,
  routeMap, simplifyRing, ROUTE_FOCUS_RATIO, type RouteBox, type RouteMapModel,
} from './routeMap';

type Pt = [number, number];
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const must = (m: RouteMapModel | null): RouteMapModel => { if (m === null) throw new Error('no map'); return m; };
const html = (stops: RouteStop[]) => renderToStaticMarkup(createElement(TripRouteMap, { stops, map: routeMap(stops) }));
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

// ─── Fixtures ────────────────────────────────────────────────────────────────────────────────

const EAST_CITIES: [string, string, number, number, string][] = [
  ['Zqboston', 'MA', 42.36, -71.06, '2087-06-01'],
  ['Zqprov', 'RI', 41.82, -71.41, '2087-06-02'],
  ['Zqnewhaven', 'CT', 41.31, -72.93, '2087-06-03'],
  ['Zqnyc', 'NY', 40.71, -74.0, '2087-06-04'],
  ['Zqphilly', 'PA', 39.95, -75.17, '2087-06-05'],
];
function eastTrip() {
  const cities = EAST_CITIES.map(([name, code, , , d]): TripCity => ({ name, parentKind: 'state', code, source: 'list', visitedOn: d, onList: true }));
  const points = new Map<string, RoutePoint>(EAST_CITIES.map(([name, code, lat, lon]) => [cityIdentity({ name, parentKind: 'state', code }), { lat, lon }]));
  return { trip: { places: [], cities }, points };
}
const SFO = airportByCode('SFO') as RouteAirport;
/** Fixture EAST: an Air item from SFO with the five cities. */
const EAST = (): RouteStop[] => { const { trip, points } = eastTrip(); return routeStops(trip, points, [], { mode: 'air', airport: SFO }); };
/** Fixture ROAD: the same five cities, untyped, no flights. */
const ROAD = (): RouteStop[] => { const { trip, points } = eastTrip(); return routeStops(trip, points); };

/** A hand-built stop: a US city unless told otherwise. */
function st(n: number, lat: number, lon: number, o: Partial<RouteStop> = {}): RouteStop {
  return { n, kind: 'city', code: 'KS', parentKind: 'state', label: `Zqstop${n}`, short: `Zqstop${n}`, icon: { type: 'none' }, visitedOn: null, dateLabel: null, lat, lon, usKind: true, ...o };
}
/** Stops numbered in order, with a flight on each leg whose index is in `flightsAfter` (the leg from stop i to i + 1). */
function route(pts: (Pt | [number, number, Partial<RouteStop>])[], flightsAfter: number[]): RouteStop[] {
  const stops = pts.map((p, i) => st(i + 1, p[0], p[1], p[2] ?? {}));
  flightsAfter.forEach((i, k) => { stops[i].flightOut = 100 + k; stops[i + 1].flightIn = 100 + k; });
  return stops;
}

/** The frame rule of F1 and the stops' projected points, recomputed. */
function projected(stops: readonly RouteStop[]): { frame: 'us' | 'world'; w: number; h: number; pts: Pt[] } {
  if (stops.every((s) => s.usKind)) {
    const us = stops.map((s) => projectUs(mapUs.projection, s.lat, s.lon));
    if (us.every((p) => p !== null)) return { frame: 'us', w: mapUs.width, h: mapUs.height, pts: us as Pt[] };
  }
  return { frame: 'world', w: mapWorld.width, h: mapWorld.height, pts: stops.map((s) => projectWorld(mapWorld.projection, s.lat, s.lon)) };
}
/** The G2 choice, recomputed independently of the module (most stops, then larger span, then earliest; 2+ stops). */
function chosen(stops: readonly RouteStop[]): number[] | null {
  const { pts } = projected(stops);
  const span = (g: number[]) => {
    const xs = g.map((n) => pts[n - 1][0]);
    const ys = g.map((n) => pts[n - 1][1]);
    return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  };
  let best: number[] | null = null;
  for (const g of routeGroups(stops)) {
    if (g.length < 2) continue;
    if (best === null || g.length > best.length || (g.length === best.length && span(g) > span(best))) best = g;
  }
  return best;
}
/** F and Gb of G3, recomputed. */
function boxes(stops: readonly RouteStop[]): { F: RouteBox; Gb: RouteBox | null; ratio: number } {
  const { w, h, pts } = projected(stops);
  const F = cropBox(pts, w, h);
  const g = chosen(stops);
  if (g === null) return { F, Gb: null, ratio: NaN };
  const Gb = cropBox(g.map((n) => pts[n - 1]), w, h);
  return { F, Gb, ratio: F.width / Gb.width };
}
/** R of F2: the focused viewBox inset by 12u. */
function innerR(box: RouteBox) {
  const pad = (12 * box.width) / 480;
  return { x0: box.x + pad, y0: box.y + pad, x1: box.x + box.width - pad, y1: box.y + box.height - pad };
}

// Kansas-centred ground groups for the geometry cases, and far stops around them.
const K2: Pt[] = [[39, -98], [39.3, -97.2]];
const K3: Pt[] = [[39, -98], [39.3, -97.2], [38.8, -97.6]];

describe('TR1as3 ground groups and the focus rule', () => {
  it('RF-1 G1 groups on EAST are [1], [2..6], [7] with G = 2..6; Car and untyped items with no flight are one group and never focus', () => {
    const east = EAST();
    expect(east.map((s) => s.short)).toEqual(['SFO', 'Zqboston', 'Zqprov', 'Zqnewhaven', 'Zqnyc', 'Zqphilly', 'SFO']);
    expect([east[0].bookendFlight, east[6].bookendFlight]).toEqual(['out', 'in']);
    expect(routeGroups(east)).toEqual([[1], [2, 3, 4, 5, 6], [7]]);
    expect(must(routeMap(east)).focus?.group).toEqual([2, 3, 4, 5, 6]);
    // The split is the dashing predicate itself: a leg separates groups exactly when it is drawn as a flight.
    for (let i = 0; i + 1 < east.length; i++) expect(isFlightLeg(east[i], east[i + 1])).toBe(i === 0 || i === 5);
    const road = ROAD();
    expect(routeGroups(road)).toEqual([[1, 2, 3, 4, 5]]);
    expect(Object.keys(must(routeMap(road)))).not.toContain('focus');
    const { trip, points } = eastTrip();
    const car = routeStops(trip, points, [], { mode: 'car', name: 'Zqhome', parentKind: 'state', code: 'CA', lat: 37.77, lon: -122.42 });
    expect(car.map((s) => s.short)).toEqual(['Home', 'Zqboston', 'Zqprov', 'Zqnewhaven', 'Zqnyc', 'Zqphilly', 'Home']);
    expect(routeGroups(car)).toEqual([[1, 2, 3, 4, 5, 6, 7]]);
    expect(Object.keys(must(routeMap(car)))).not.toContain('focus');
  });

  it('RF-2 the fire rule is exactly groups >= 2 && |G| >= 2 && F.width >= 5 x Gb.width, over a ratio table with fixtures on both sides of 5', () => {
    const table: [string, RouteStop[], number, number][] = [
      ['K2 then a flight east to -70 (just under 5)', route([...K2, [39, -70]], [1]), 4.5, 5],
      ['K2 then a flight east to -69 (just over 5)', route([...K2, [39, -69]], [1]), 5, 5.5],
      ['K2 then a flight east to -68', route([...K2, [39, -68]], [1]), 5, 5.5],
      ['a flight west from -124 into K2', route([[39, -124], ...K2], [0]), 4.5, 5],
      ['a flight west from -110 into K2', route([[39, -110], ...K2], [0]), 2, 2.5],
      ['flights from -124 into K2 and on to -70 (whole frame)', route([[39, -124], ...K2, [39, -70]], [0, 2]), 8.8, 8.9],
      ['EAST', EAST(), 8.8, 8.9],
      ['ROAD (one group)', ROAD(), 1, 1],
      ['K2 then a DRIVE to -70 (one group)', route([...K2, [39, -70]], []), 1, 1],
      ['K3 then a flight east to -70', route([...K3, [39, -70]], [2]), 4.5, 5],
      ['K3 then a flight east to -69', route([...K3, [39, -69]], [2]), 5, 5.5],
      ['a flight into K3 from -105', route([[39, -105], ...K3], [0]), 1, 1.5],
      ['world: two French towns then a flight to Tokyo', route([[48.86, 2.35, { usKind: false }], [45.76, 4.84, { usKind: false }], [35.68, 139.69, { usKind: false }]], [1]), 3, 4.5],
      ['world: a flight from Honolulu to two French towns and on to Sydney', route([[21.32, -157.92, { usKind: false }], [48.86, 2.35, { usKind: false }], [45.76, 4.84, { usKind: false }], [-33.95, 151.18, { usKind: false }]], [0, 2]), 5, 9],
    ];
    expect(table.length).toBeGreaterThanOrEqual(12);
    let below = 0;
    let above = 0;
    for (const [name, stops, lo, hi] of table) {
      const groups = routeGroups(stops);
      const g = chosen(stops);
      const { ratio } = boxes(stops);
      // One group: the whole route is G, so the ratio is 1 by definition (and the rule needs two groups anyway).
      const r = groups.length < 2 ? 1 : ratio;
      expect(r, name).toBeGreaterThanOrEqual(lo);
      expect(r, name).toBeLessThanOrEqual(hi);
      if (r >= 4.5 && r < 5) below++;
      if (r >= 5 && r <= 5.5) above++;
      const fires = groups.length >= 2 && g !== null && g.length >= 2 && r >= ROUTE_FOCUS_RATIO;
      expect('focus' in must(routeMap(stops)), name).toBe(fires);
    }
    expect(ROUTE_FOCUS_RATIO).toBe(5);
    expect(below).toBeGreaterThanOrEqual(1);
    expect(above).toBeGreaterThanOrEqual(1);
  });

  it('RF-3 single-stop groups never fire: TR1AW-R1 fixtures 3 and 4, and two flights across the world with no ground stop', () => {
    const Z: Record<string, RouteAirport> = {
      ZQA: { code: 'ZQA', name: 'Zqville Field', city: 'Zqville', country: 'US', lat: 40.11, lon: -100.22 },
      ZQB: { code: 'ZQB', name: 'Zqtown Field', city: 'Zqtown', country: 'US', lat: 35.33, lon: -90.44 },
      ZQC: { code: 'ZQC', name: 'Zqdale Field', city: null, country: 'US', lat: 44.55, lon: -110.66 },
    };
    const fl = (id: number, date: string, o: string, d: string): RouteFlight => ({ id, date, origin: Z[o], destination: Z[d] });
    const three = routeStops({ places: [], cities: [] }, new Map(), [fl(1, '2087-08-01', 'ZQA', 'ZQB'), fl(2, '2087-08-03', 'ZQB', 'ZQC')]);
    const four = routeStops({ places: [], cities: [] }, new Map(), [fl(5, '2087-09-01', 'ZQC', 'ZQA')]);
    expect(routeGroups(three)).toEqual([[1], [2], [3]]);
    expect(routeGroups(four)).toEqual([[1], [2]]);
    const world = route([[21.32, -157.92, { usKind: false }], [49.01, 2.55, { usKind: false }], [-33.95, 151.18, { usKind: false }]], [0, 1]);
    expect(routeGroups(world)).toEqual([[1], [2], [3]]);
    // The whole world over one point's minimum box is far above 5, and still nothing fires.
    const { F } = boxes(world);
    const { w, h, pts } = projected(world);
    expect(F.width / cropBox([pts[0]], w, h).width).toBeGreaterThan(5);
    for (const stops of [three, four, world]) expect(Object.keys(must(routeMap(stops)))).not.toContain('focus');
  });

  it('RF-4 tie-breaks: equal counts pick the larger span; equal spans pick the earlier group; a 3-stop group beats a wider 2-stop one', () => {
    // Two 2-stop groups at opposite coasts; the second is wider, so it wins.
    const wider = route([[37.7, -122.4], [37.9, -122.2], [40.7, -74.0], [41.5, -72.5]], [1]);
    expect(routeGroups(wider)).toEqual([[1, 2], [3, 4]]);
    expect(must(routeMap(wider)).focus?.group).toEqual([3, 4]);
    expect(chosen(wider)).toEqual([3, 4]);
    // The same two points revisited after a far flight out and back: identical spans, so the earlier group wins.
    const same = route([[40.7, -74.0], [41.5, -72.5], [37.7, -122.4], [40.7, -74.0], [41.5, -72.5]], [1, 2]);
    expect(routeGroups(same)).toEqual([[1, 2], [3], [4, 5]]);
    expect(must(routeMap(same)).focus?.group).toEqual([1, 2]);
    // Three close stops against two wider ones: the count decides first.
    const count3 = route([[40.7, -74.0], [40.8, -73.9], [40.75, -74.1], [37.7, -122.4], [38.6, -121.5]], [2]);
    expect(routeGroups(count3)).toEqual([[1, 2, 3], [4, 5]]);
    expect(must(routeMap(count3)).focus?.group).toEqual([1, 2, 3]);
  });

  it("RF-5 not fired: the key list is HEAD's with no focus key, and the TR1as fixtures, ALPHA and ROAD give HEAD's model hash", () => {
    const keys = ['frame', 'viewBox', 'box', 'land', 'arcs', 'chevrons', 'dots', 'strokeWidth', 'landStrokeWidth'];
    const cityStops = (cs: [string, 'country' | 'state', string, number, number, string][], places: { kind: 'country' | 'park'; code: string }[] = []) => routeStops(
      { places, cities: cs.map(([name, parentKind, code, , , visitedOn]): TripCity => ({ name, parentKind, code, source: 'list', visitedOn, onList: true })) },
      new Map(cs.map(([name, parentKind, code, lat, lon]) => [cityIdentity({ name, parentKind, code }), { lat, lon }])),
    );
    // TRF-M1's three fixtures and its model hashes, copied from routeMapFlights.test.ts.
    const europe = cityStops([['Paris', 'country', 'FR', 48.86, 2.35, '2087-06-01'], ['Lyon', 'country', 'FR', 45.76, 4.84, '2087-06-03'], ['Rome', 'country', 'IT', 41.9, 12.5, '2087-06-05']]);
    const us = cityStops([['Chicago', 'state', 'IL', 41.88, -87.63, '2087-07-01'], ['Denver', 'state', 'CO', 39.74, -104.99, '2087-07-02'], ['Austin', 'state', 'TX', 30.27, -97.74, '2087-07-03']]);
    const world = cityStops([['Lisbon', 'country', 'PT', 38.72, -9.14, '2087-05-01'], ['Tokyo', 'country', 'JP', 35.68, 139.69, '2087-05-10']], [{ kind: 'country', code: 'FJ' }, { kind: 'park', code: 'yell' }]);
    const pins: [string, RouteStop[], string][] = [
      ['europe', europe, '213c78a127b6b54df65770c41b79c732ae382e60a8a14531963243770c24331a'],
      ['us', us, 'fdda439ce5a1acb2ae67b59d3b523ba74ed8683e3edfd984c5441d2206908c8f'],
      ['world', world, 'b8a45c149af649420263f630b7783426624d5676b9ca6647e8fc2bb96415bf17'],
      // Measured on HEAD b8cf142 with this task's sources stashed (EVIDENCE.md, "HEAD pins").
      ['road', ROAD(), '7358a28d023597dc5a8e6dbbac72267b60fbeab1e0574d88fd5f0e115df6cf7f'],
    ];
    for (const [name, stops, modelSha] of pins) {
      const m = must(routeMap(stops));
      expect(Object.keys(m), name).toEqual(keys);
      expect(sha(JSON.stringify({ ...m, box: undefined })), name).toBe(modelSha);
    }
    const Z: Record<string, RouteAirport> = {
      SFO: { code: 'SFO', name: 'San Francisco International Airport', city: 'San Francisco', country: 'US', lat: 37.6198, lon: -122.3748 },
      CDG: { code: 'CDG', name: 'Charles de Gaulle International Airport', city: 'Paris', country: 'FR', lat: 49.009, lon: 2.5541 },
      FCO: { code: 'FCO', name: 'Rome Fiumicino Airport', city: 'Rome', country: 'IT', lat: 41.8045, lon: 12.252 },
    };
    const fl = (id: number, date: string, o: string, d: string): RouteFlight => ({ id, date, origin: Z[o], destination: Z[d] });
    const alpha = routeStops({ places: [], cities: [{ name: 'Zqlyon', parentKind: 'country', code: 'FR', source: 'list', visitedOn: '2087-06-03', onList: true }] },
      new Map([[cityIdentity({ name: 'Zqlyon', parentKind: 'country', code: 'FR' }), { lat: 45.76, lon: 4.84 }]]),
      [fl(1, '2087-06-01', 'SFO', 'CDG'), fl(2, '2087-06-05', 'CDG', 'FCO'), fl(3, '2087-06-10', 'FCO', 'SFO')]);
    expect(routeGroups(alpha)).toEqual([[1], [2, 3, 4], [5], [6]]);
    // ALPHA measures about 3.5x (EVIDENCE.md T7): under the threshold.
    expect(boxes(alpha).ratio).toBeGreaterThan(3.4);
    expect(boxes(alpha).ratio).toBeLessThan(3.6);
    const am = must(routeMap(alpha));
    expect(Object.keys(am)).toEqual(['frame', 'viewBox', 'box', 'land', 'arcs', 'chevrons', 'flights', 'dots', 'strokeWidth', 'landStrokeWidth']);
    // The existing ALPHA assertions (TRF-M2, TRF-M3): flights on arcs 0, 3 and 4, two chevrons, five arcs.
    expect(am.flights?.map((f) => f.arc)).toEqual([0, 3, 4]);
    expect(am.chevrons).toHaveLength(2);
    expect(am.arcs).toHaveLength(5);
    expect(sha(JSON.stringify({ ...am, box: undefined }))).toBe('2d03af8f724ae9e31808c6672f74a8fae578667b83b32674a6be40e9c3fb65fa');
  });
});

describe('TR1as3 what a fired focus draws', () => {
  it('RF-6 fired: the viewBox is Gb (recomputed), the frame is the whole trip\'s, and u comes from the crop width', () => {
    const east = EAST();
    const m = must(routeMap(east));
    const { F, Gb } = boxes(east);
    expect(F.width).toBeCloseTo(1017.6, 9);
    expect(Gb).not.toBeNull();
    const g = Gb as RouteBox;
    expect(m.box).toEqual(g);
    expect(m.viewBox).toBe(`${num(g.x)} ${num(g.y)} ${num(g.width)} ${num(g.height)}`);
    expect(m.frame).toBe('us');
    expect(m.frame).toBe(projected(east).frame);
    const u = g.width / 480;
    expect(m.strokeWidth).toBe(num(2 * u));
    expect(m.landStrokeWidth).toBe(num(0.5 * u));
    expect(m.dots[0].r).toBe(num(12 * u));
    expect(m.land.length).toBeGreaterThan(0);
  });

  it('RF-7 EAST inside set: dots for stops 2 to 6 only, texts 2..6, none reads 1 or 7, every centre within R', () => {
    const east = EAST();
    const m = must(routeMap(east));
    expect(m.dots.map((d) => d.text)).toEqual(['2', '3', '4', '5', '6']);
    expect(m.dots.some((d) => d.text.split(',').includes('1') || d.text.split(',').includes('7'))).toBe(false);
    const R = innerR(m.box);
    const { pts } = projected(east);
    for (const d of m.dots) {
      const [x, y] = pts[Number(d.text) - 1];
      expect(x >= R.x0 && x <= R.x1 && y >= R.y0 && y <= R.y1).toBe(true);
      expect([d.cx, d.cy]).toEqual([num(x), num(y)]);
    }
    // SFO (stops 1 and 7) lies outside R.
    expect(pts[0][0]).toBeLessThan(R.x0);
  });

  it('RF-8 numbers are the full order: no renumbering, and the aria-label lists all seven stops including both SFO', () => {
    const east = EAST();
    const out = html(east);
    expect(routeAriaLabel(east)).toBe('Route: 1 SFO, 2 Zqboston, 3 Zqprov, 4 Zqnewhaven, 5 Zqnyc, 6 Zqphilly, 7 SFO');
    expect(out).toContain('aria-label="Route: 1 SFO, 2 Zqboston, 3 Zqprov, 4 Zqnewhaven, 5 Zqnyc, 6 Zqphilly, 7 SFO"');
    const dotTexts = [...out.matchAll(/<g data-route-dot=""[^>]*><circle[^>]*><\/circle><text[^>]*>([^<]*)<\/text>/g)].map((x) => x[1]);
    expect(dotTexts).toEqual(['2', '3', '4', '5', '6']);
  });

  it('RF-9 EAST arcs by inside count: 4 place arcs with chevrons and 2 dashed edge arcs; arc = dir + plane + edge', () => {
    const m = must(routeMap(EAST()));
    expect(m.arcs).toHaveLength(4);
    expect(m.chevrons).toHaveLength(4);
    expect(m.flights).toBeUndefined();
    const edges = m.focus?.edges ?? [];
    expect(edges).toHaveLength(2);
    for (const e of edges) expect(e.dash).toBe(`${num((6 * m.box.width) / 480)} ${num((5 * m.box.width) / 480)}`);
    const out = html(EAST());
    const arc = count(out, /data-route-arc=""/g);
    expect(arc).toBe(6);
    expect(count(out, /data-route-edge-arc=""/g)).toBe(2);
    expect(count(out, /<path data-route-arc="" data-route-edge-arc="" data-route-flight=""[^>]*stroke-dasharray=/g)).toBe(2);
    expect(count(out, /data-route-dir=""/g)).toBe(4);
    expect(count(out, /data-route-plane=""/g)).toBe(0);
    expect(count(out, /data-route-edge=""/g)).toBe(2);
    expect(arc).toBe(count(out, /data-route-dir=""/g) + count(out, /data-route-plane=""/g) + count(out, /data-route-edge=""/g));
  });

  it('RF-10 an arc with both ends off-crop is not drawn: EAST plus a far French pair and a flight on to Tokyo', () => {
    const w = (lat: number, lon: number): [number, number, Partial<RouteStop>] => [lat, lon, { usKind: false }];
    const stops = route([
      w(37.62, -122.37),
      ...EAST_CITIES.map(([, , lat, lon]) => w(lat, lon)),
      w(48.86, 2.35), w(45.76, 4.84),
      w(35.68, 139.69),
    ], [0, 5, 7]);
    expect(routeGroups(stops)).toEqual([[1], [2, 3, 4, 5, 6], [7, 8], [9]]);
    expect(boxes(stops).ratio).toBeGreaterThanOrEqual(5);
    const m = must(routeMap(stops));
    expect(m.frame).toBe('world');
    // Drawn: the four East Coast arcs and two edges (in from SFO at stop 1, out to the first French town at stop 7). Not
    // drawn: 7 to 8 (inside France) and the flight 8 to 9 (France to Tokyo).
    expect(m.focus?.edges.map((e) => e.stops)).toEqual(['1', '7']);
    const out = html(stops);
    expect(count(out, /data-route-arc=""/g)).toBe(6);
    expect(count(out, /data-route-edge=""/g)).toBe(2);
    expect(out).not.toContain('data-stops="8"');
    expect(out).not.toContain('data-stops="9"');
  });

  it('RF-11 edge geometry: B lies on R, P to B is collinear with P to the true T, B is the exit, and T is never rounded', () => {
    const east = EAST();
    const m = must(routeMap(east));
    const R = innerR(m.box);
    const { pts } = projected(east);
    const [e0, e1] = m.focus?.edges ?? [];
    for (const [e, inner] of [[e0, 1], [e1, 5]] as const) {
      const P = pts[inner];
      const T = pts[0];
      const B: Pt = [e.exit.x, e.exit.y];
      expect(Math.abs(B[0] - R.x0)).toBeLessThan(1e-9);
      expect(B[1]).toBeGreaterThanOrEqual(R.y0);
      expect(B[1]).toBeLessThanOrEqual(R.y1);
      const cross = ((B[0] - P[0]) * (T[1] - P[1]) - (B[1] - P[1]) * (T[0] - P[0])) / Math.hypot(T[0] - P[0], T[1] - P[1]);
      expect(Math.abs(cross)).toBeLessThan(0.01);
      // Just past B along the ray is outside R; just before it is inside.
      const past: Pt = [B[0] + (B[0] - P[0]) * 1e-6, B[1] + (B[1] - P[1]) * 1e-6];
      const before: Pt = [B[0] - (B[0] - P[0]) * 1e-6, B[1] - (B[1] - P[1]) * 1e-6];
      expect(past[0] < R.x0).toBe(true);
      expect(before[0] >= R.x0).toBe(true);
      // The exit from the unrounded T is exactly the model's; a rounded T gives a different point.
      expect(edgeExit(P, T, R).b).toEqual(B);
      expect(edgeExit(P, [Number(num(T[0])), Number(num(T[1]))], R).b).not.toEqual(B);
      expect(e.d).toBe(`M${num(P[0])} ${num(P[1])}L${num(B[0])} ${num(B[1])}`);
    }
  });

  it('RF-12 edge-mark direction: the inbound glyph points at P, the outbound one at B (mirrored westward like planeMark); a ground leg gets a chevron and a solid arc', () => {
    const east = EAST();
    const m = must(routeMap(east));
    const { pts } = projected(east);
    const u = m.box.width / 480;
    const [inbound, outbound] = m.focus?.edges ?? [];
    const expectPlane = (e: typeof inbound, from: Pt, to: Pt) => {
      const B: Pt = [e.exit.x, e.exit.y];
      const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const v: Pt = [(to[0] - from[0]) / len, (to[1] - from[1]) / len];
      expect(e.plane).toEqual(planeMark([B[0] - v[0], B[1] - v[1]], B, [B[0] + v[0], B[1] + v[1]], u));
      return Number(e.plane?.heading);
    };
    // 1 to 2: travel is from SFO (west) to Zqboston, so the plane heads east, into the crop, toward P.
    const hIn = expectPlane(inbound, pts[0], pts[1]);
    expect(Math.abs(hIn)).toBeLessThan(90);
    expect(inbound.plane?.flip).toBe(false);
    // 6 to 7: travel is from Zqphilly to SFO, so the plane heads west, out toward B, mirrored.
    const hOut = expectPlane(outbound, pts[5], pts[0]);
    expect(Math.abs(hOut)).toBeGreaterThan(90);
    expect(outbound.plane?.flip).toBe(true);
    expect(outbound.plane?.transform).toMatch(/scale\(([\d.]+) -\1\)$/);
    // A ground leg straddling the crop: three stops near Washington, a short flight to a fourth inside the crop, then a DRIVE
    // to a far western town. The drive is an edge arc with a chevron and no dash.
    const straddle = route([[38, -77], [38.3, -76.5], [38.6, -76.9], [37.5, -77.5], [38, -122]], [2]);
    expect(routeGroups(straddle)).toEqual([[1, 2, 3], [4, 5]]);
    const sm = must(routeMap(straddle));
    expect(sm.dots.map((d) => d.text)).toEqual(['1', '2', '3', '4']);
    expect(sm.flights).toHaveLength(1);
    const [edge] = sm.focus?.edges ?? [];
    expect(sm.focus?.edges).toHaveLength(1);
    expect(edge.dash).toBeNull();
    expect(edge.plane).toBeNull();
    const sp = projected(straddle).pts;
    const B: Pt = [edge.exit.x, edge.exit.y];
    const len = Math.hypot(sp[4][0] - sp[3][0], sp[4][1] - sp[3][1]);
    const v: Pt = [(sp[4][0] - sp[3][0]) / len, (sp[4][1] - sp[3][1]) / len];
    const c = chevronPoints([B[0] - v[0], B[1] - v[1]], B, [B[0] + v[0], B[1] + v[1]], sm.box.width / 480);
    expect(edge.chevron).toBe(`M${num(c.a[0])} ${num(c.a[1])}L${num(c.tip[0])} ${num(c.tip[1])}L${num(c.b[0])} ${num(c.b[1])}`);
    // The chevron's tip is west of its arms: it points along the drive, outward.
    expect(c.tip[0]).toBeLessThan(c.a[0]);
    const out = html(straddle);
    expect(out).toMatch(/<path data-route-arc="" data-route-edge-arc="" d="[^"]*"><\/path>/);
    expect(count(out, /data-route-edge-arc=""[^>]*stroke-dasharray/g)).toBe(0);
  });

  it('RF-13 label rule: an airport gives its code, a home gives Home, 14 characters give 11 plus an ellipsis, 12 stay', () => {
    expect(must(routeMap(EAST())).focus?.edges.map((e) => e.label.text)).toEqual(['SFO', 'SFO']);
    expect(edgeLabel('Home')).toBe('Home');
    expect(edgeLabel('Zqabcdefghijkl')).toBe('Zqabcdefghi…');
    expect([...edgeLabel('Zqabcdefghijkl')]).toHaveLength(12);
    expect(edgeLabel('Zqabcdefghij')).toBe('Zqabcdefghij');
    // Code points, not UTF-16 units: an astral character counts once.
    expect(edgeLabel('Zq𝔸bcdefghij')).toBe('Zq𝔸bcdefghij');
    const home = route([[37.77, -122.42, { short: 'Home' }], ...K2, [39, -70, { short: 'Zqabcdefghijkl' }]], [0, 2]);
    expect(must(routeMap(home)).focus?.edges.map((e) => e.label.text)).toEqual(['Home', 'Zqabcdefghi…']);
  });

  it('RF-14 label fit: on every side (and through a corner) the estimated label box lies inside the viewBox; the side rule holds', () => {
    const long = { short: 'Zqlongername1' };
    const fixtures: [string, RouteStop[]][] = [
      ['right then left', route([[39, -68, long], ...K3, [39, -124, long]], [0, 3])],
      ['top', route([[39, -124], ...K3, [47.5, -97.8, long], [39, -68]], [0, 3, 4])],
      ['bottom', route([[39, -124], ...K3, [30.5, -97.8, long], [39, -68]], [0, 3, 4])],
      ['corner-ish north-east', route([[39, -124], ...K3, [45, -89, long], [39, -68]], [0, 3, 4])],
    ];
    const sides = new Set<string>();
    for (const [name, stops] of fixtures) {
      const m = must(routeMap(stops));
      expect(m.focus, name).toBeDefined();
      const u = m.box.width / 480;
      const R = innerR(m.box);
      for (const e of m.focus?.edges ?? []) {
        sides.add(e.side);
        const w = 0.65 * 14 * u * [...e.label.text].length;
        const x = Number(e.label.x);
        const y = Number(e.label.y);
        const left = e.label.anchor === 'start' ? x : e.label.anchor === 'end' ? x - w : x - w / 2;
        expect(left, name).toBeGreaterThanOrEqual(m.box.x - 0.01);
        expect(left + w, name).toBeLessThanOrEqual(m.box.x + m.box.width + 0.01);
        expect(y - 7 * u, name).toBeGreaterThanOrEqual(m.box.y - 0.01);
        expect(y + 7 * u, name).toBeLessThanOrEqual(m.box.y + m.box.height + 0.01);
        // The side rule of F7.
        const on = { left: Math.abs(e.exit.x - R.x0) < 1e-9, right: Math.abs(e.exit.x - R.x1) < 1e-9, top: Math.abs(e.exit.y - R.y0) < 1e-9, bottom: Math.abs(e.exit.y - R.y1) < 1e-9 };
        expect(on[e.side], name).toBe(true);
        expect(e.label.anchor).toBe(e.side === 'right' ? 'end' : e.side === 'left' ? 'start' : 'middle');
      }
    }
    expect([...sides].sort()).toEqual(['bottom', 'left', 'right', 'top']);
    // Exactly through a corner: given to the left or right side.
    const r = { x0: -5, y0: -5, x1: 5, y1: 5 };
    expect(edgeExit([0, 0], [10, 10], r)).toEqual({ b: [5, 5], side: 'right' });
    expect(edgeExit([0, 0], [-10, -10], r)).toEqual({ b: [-5, -5], side: 'left' });
  });

  it('RF-15 dedupe: out and back along one chord from one inside stop is one arc and one mark; two inside stops toward one far point are two', () => {
    // 1 far west, flight into A (2), two stops, back to A (5), flight out to the same far point (6).
    const chord = route([[39, -124], [40.7, -74.0], [40.9, -73.6], [40.4, -74.3], [40.7, -74.0], [39, -124]], [0, 4]);
    expect(routeGroups(chord)).toEqual([[1], [2, 3, 4, 5], [6]]);
    const m = must(routeMap(chord));
    expect(m.dots.map((d) => d.text)).toEqual(['2,5', '3', '4']);
    expect(m.focus?.edges).toHaveLength(1);
    const [e] = m.focus?.edges ?? [];
    expect(e.stops).toBe('1,6');
    expect(e.dash).not.toBeNull();
    // The plane follows the lowest arc index (1 to 2, inbound): it heads east, into the crop.
    expect(e.plane?.flip).toBe(false);
    const out = html(chord);
    expect(count(out, /data-route-edge=""/g)).toBe(1);
    expect(count(out, /data-route-edge-arc=""/g)).toBe(1);
    expect(count(out, /data-route-arc=""/g)).toBe(count(out, /data-route-dir=""/g) + count(out, /data-route-plane=""/g) + 1);
    // EAST: from Zqboston and from Zqphilly toward SFO: two marks, both labelled SFO, both 1,7.
    const east = must(routeMap(EAST()));
    expect(east.focus?.edges.map((x) => [x.stops, x.label.text, x.side])).toEqual([['1,7', 'SFO', 'left'], ['1,7', 'SFO', 'left']]);
  });
});

describe('TR1as3 locator inset', () => {
  it('RF-16 inset: one dot per distinct point, the rectangle is Gb, the land is every ring in F at 0.5 x F.width / 90, numbers at 2 decimals', () => {
    const east = EAST();
    const m = must(routeMap(east));
    const inset = m.focus?.inset;
    expect(inset).not.toBeNull();
    if (!inset) return;
    const { F, Gb } = boxes(east);
    const g = Gb as RouteBox;
    expect(inset.viewBox).toBe(`${num(F.x)} ${num(F.y)} ${num(F.width)} ${num(F.height)}`);
    // Six distinct points: SFO (stops 1 and 7) once, and the five towns.
    expect(inset.dots).toHaveLength(6);
    const { pts } = projected(east);
    expect(inset.dots[0]).toEqual({ cx: num(pts[0][0]), cy: num(pts[0][1]) });
    expect(inset.rect).toEqual({ x: num(g.x), y: num(g.y), width: num(g.width), height: num(g.height) });
    expect(inset.r).toBe(num(F.width / 60));
    expect(inset.strokeWidth).toBe(num(F.width / 90));
    const eps = (0.5 * F.width) / 90;
    const expected = [...Object.values(mapUs.outlines).map((p) => ringsInBox(pathRings(p), F, eps)), ...(mapUs.otherLand ? [ringsInBox(pathRings(mapUs.otherLand), F, eps)] : [])]
      .filter((d): d is string => d !== null).join('');
    expect(inset.land).toBe(expected);
    // Coarse: far fewer bytes than the same rings at the main map's 0.4u tolerance.
    const fine = Object.values(mapUs.outlines).map((p) => ringsInBox(pathRings(p), F, (0.4 * F.width) / 480) ?? '').join('');
    expect(inset.land.length).toBeLessThan(fine.length / 2);
    // A ring whose points all lie within eps of a line collapses.
    expect(ringText(simplifyRing([[0, 0], [eps * 10, eps / 2], [eps * 20, 0], [eps * 10, -eps / 2]], eps))).toBeNull();
    for (const n of JSON.stringify(inset).match(/-?\d+\.\d+/g) ?? []) expect(n).toMatch(/\.\d{1,2}$/);
  });

  it('RF-17 inset corner: bl when clear, br when a dot is in bl, tl when bl and br are taken, none when all three are', () => {
    // Four corners of a square about 90 map units across, centred in Kansas, and a flight east from its north-east stop.
    const TL: Pt = [41.18, -100.87];
    const TR: Pt = [41.18, -95.13];
    const BL: Pt = [36.82, -100.87];
    const BR: Pt = [36.82, -95.13];
    const E: Pt = [41, -68];
    const cases: [string, Pt[], 'bl' | 'br' | 'tl' | null][] = [
      ['top two', [TL, TR], 'bl'],
      ['bl taken', [BL, TL, TR], 'br'],
      ['bl and br taken', [BL, BR, TR], 'tl'],
      ['all three taken', [TL, BL, BR, TR], null],
    ];
    for (const [name, ground, corner] of cases) {
      const stops = route([...ground, E], [ground.length - 1]);
      const m = must(routeMap(stops));
      expect(m.focus, name).toBeDefined();
      expect(m.focus?.inset?.corner ?? null, name).toBe(corner);
      // Recompute the three candidate rectangles and which of them a dot's box meets (the negative control's premise).
      const { F } = boxes(stops);
      const b = m.box;
      const iw = 0.2 * b.width;
      const ih = (iw * F.height) / F.width;
      const mg = 0.02 * b.width;
      const c = 0.01 * b.width;
      const rect = (x: number, y: number) => ({ x0: x - c, y0: y - c, x1: x + iw + c, y1: y + ih + c });
      const rects = { bl: rect(b.x + mg, b.y + b.height - mg - ih), br: rect(b.x + b.width - mg - iw, b.y + b.height - mg - ih), tl: rect(b.x + mg, b.y + mg) };
      const r = (12 * b.width) / 480;
      const hit = (k: 'bl' | 'br' | 'tl') => m.dots.some((d) => {
        const x = Number(d.cx);
        const y = Number(d.cy);
        return x - r < rects[k].x1 && rects[k].x0 < x + r && y - r < rects[k].y1 && rects[k].y0 < y + r;
      });
      const taken = (['bl', 'br', 'tl'] as const).filter(hit);
      if (corner === 'bl') expect(taken).not.toContain('bl');
      if (corner === 'br') { expect(taken).toContain('bl'); expect(taken).not.toContain('br'); }
      if (corner === 'tl') expect(taken).toEqual(['bl', 'br']);
      if (corner === null) expect(taken).toEqual(['bl', 'br', 'tl']);
      if (corner === null) expect(html(stops)).not.toContain('data-route-inset');
    }
  });
});

describe('TR1as3 rounding, determinism, budgets', () => {
  it('RF-18 no number the focus adds has more than 2 decimals, and label positions are rounded once, not per step', () => {
    // The last three have a ground group wider than the minimum box, so u carries many decimals.
    const fixtures = [EAST(), route([[39, -68], ...K3, [39, -124]], [0, 3]), route([[39, -124], ...K3, [47.5, -97.8], [39, -68]], [0, 3, 4]),
      route([[39, -124], [39, -103], [40, -98], [39, -93.5], [39, -68]], [0, 3]),
      route([[38, -124], [38.2, -102.5], [40.1, -98.3], [39.4, -94.1], [38, -68]], [0, 3]),
      route([[40, -123], [37.9, -103.3], [40.6, -97.1], [38.8, -93.9], [40, -69]], [0, 3]),
      // Found by a search over the first town's longitude: its right-side label is one where the per-step sum differs.
      route([[39, -124], [39, -102.94], [40, -98], [39, -93.5], [39, -68]], [0, 3])];
    let differs = 0;
    for (const stops of fixtures) {
      const m = must(routeMap(stops));
      // Every emitted field (the unrounded `exit` is the tests' own, never written).
      const emitted = { ...m.focus, edges: m.focus?.edges.map(({ exit: _exit, ...e }) => e) };
      for (const n of JSON.stringify(emitted).match(/-?\d+\.\d+/g) ?? []) {
        expect(n).toMatch(/\.\d{1,2}$/);
      }
      const out = html(stops);
      const added = out.slice(out.indexOf('data-route-edge-arc'));
      for (const n of added.match(/-?\d+\.\d+/g) ?? []) expect(n).toMatch(/\.\d{1,2}$/);
      // A negative zero as a number (not a class name such as `bottom-0`).
      expect(out).not.toMatch(/(?<![\w-])-0(?![.\d])/);
      const u = m.box.width / 480;
      for (const e of m.focus?.edges ?? []) {
        if (e.side !== 'left' && e.side !== 'right') continue;
        const once = e.exit.x + (e.side === 'left' ? 10 * u : -10 * u);
        const step = Number(num(e.exit.x)) + Number(num(e.side === 'left' ? 10 * u : -10 * u));
        // Unshifted labels only (a shifted one was moved to the viewBox edge).
        if (Math.abs(Number(e.label.x) - Number(num(once))) > 0.005) continue;
        expect(e.label.x).toBe(num(once));
        if (num(step) !== num(once)) differs++;
      }
    }
    // At least one label where rounding each step would have given a different number.
    expect(differs).toBeGreaterThanOrEqual(1);
  });

  it('RF-19 determinism: two runs give identical bytes and the input stops are not mutated', () => {
    const east = EAST();
    const before = structuredClone(east);
    const a = JSON.stringify(routeMap(east));
    const b = JSON.stringify(routeMap(east));
    expect(a).toBe(b);
    expect(east).toEqual(before);
    expect(html(east)).toBe(html(EAST()));
  });

  it('RF-20 budgets: EAST whole TripRouteMap static HTML at most 60,000 bytes, inset markup at most 14,000 bytes', () => {
    const out = html(EAST());
    const a = out.indexOf('<div data-route-inset');
    const b = out.indexOf('</div>', a) + '</div>'.length;
    expect(a).toBeGreaterThan(-1);
    const inset = out.slice(a, b);
    expect(inset).toContain('data-inset-focus');
    console.log(`RF-20 EAST TripRouteMap ${Buffer.byteLength(out)} bytes, inset ${Buffer.byteLength(inset)} bytes, unfocused stripped ROAD ${Buffer.byteLength(stripRouteZoom(html(ROAD())))} bytes`);
    expect(Buffer.byteLength(out)).toBeLessThanOrEqual(60_000);
    expect(Buffer.byteLength(inset)).toBeLessThanOrEqual(14_000);
  });
});
