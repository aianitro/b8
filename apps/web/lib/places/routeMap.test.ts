// TR1as — the Route map's geometry (plan/tasks/TR1as-trip-route-map/SPEC.md F1 to F5, D1 to D4, amendment A1 in GATES.md;
// RM-1 to RM-16). The stops come from `routeStops` over fabricated items; the expected numbers are recomputed here from the
// projection, not copied from the module.
//
// TWO WHOLE-FRAME FIXTURES DIFFER FROM THE SPEC'S EXAMPLES (RM-4). Lisbon and Fiji span only about 480 of the world frame's
// 960 units (1.3 x that is under the frame), and a Hawaii + Maine pair about 650 of the US frame's, so neither reaches the
// whole-frame case. The cases use a Samoa town with Fiji (the date line's two sides) and Hawaii + Maine + Key West (taller
// than the US frame once padded), which do, and assert that the spec's pairs do not.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { cityIdentity, type CityParentKind, type TripCity } from '@b8/contracts/travelCities';
import type { TripItemPlace } from '@b8/contracts/trips';
import TripRouteMap from '@/components/TripRouteMap';
import { routeStops, type RoutePoint } from '@/lib/travel/routeStops';
import { mapUs } from './mapUs';
import { mapWorld } from './mapWorld';
import { projectUs, projectWorld } from './projection';
import {
  arcControl, chevronPoints, clipBoxOf, num, pathRings, ringsInBox, routeMap, ROUTE_MIN_SPAN, type RouteBox, type RouteMapModel,
} from './routeMap';

type CityIn = [name: string, parentKind: CityParentKind, code: string, lat: number, lon: number, visitedOn?: string];

function stopsOf(places: TripItemPlace[], cities: CityIn[]) {
  const trip = {
    places,
    cities: cities.map(([name, parentKind, code, , , visitedOn]): TripCity => ({ name, parentKind, code, source: 'list', visitedOn: visitedOn ?? null, onList: true })),
  };
  const points = new Map<string, RoutePoint>(cities.map(([name, parentKind, code, lat, lon]) => [cityIdentity({ name, parentKind, code }), { lat, lon }]));
  return routeStops(trip, points);
}

const EUROPE: CityIn[] = [['Paris', 'country', 'FR', 48.86, 2.35, '2087-06-01'], ['Lyon', 'country', 'FR', 45.76, 4.84, '2087-06-03'], ['Rome', 'country', 'IT', 41.9, 12.5, '2087-06-05']];
const US: CityIn[] = [['Chicago', 'state', 'IL', 41.88, -87.63, '2087-07-01'], ['Denver', 'state', 'CO', 39.74, -104.99, '2087-07-02'], ['Austin', 'state', 'TX', 30.27, -97.74, '2087-07-03']];
const WORLD: CityIn[] = [['Lisbon', 'country', 'PT', 38.72, -9.14, '2087-05-01'], ['Tokyo', 'country', 'JP', 35.68, 139.69, '2087-05-10']];
const WORLD_PLACES: TripItemPlace[] = [{ kind: 'country', code: 'FJ' }, { kind: 'park', code: 'yell' }];

const must = (m: RouteMapModel | null): RouteMapModel => { if (m === null) throw new Error('no map'); return m; };
const frameOf = (places: TripItemPlace[], cities: CityIn[]) => must(routeMap(stopsOf(places, cities))).frame;
const html = (places: TripItemPlace[], cities: CityIn[]) => {
  const stops = stopsOf(places, cities);
  return renderToStaticMarkup(createElement(TripRouteMap, { stops, map: routeMap(stops) }));
};
const vb = (m: RouteMapModel) => m.viewBox.split(' ').map(Number);
const inBox = (x: number, y: number, b: RouteBox, tol = 0.006) => x >= b.x - tol && x <= b.x + b.width + tol && y >= b.y - tol && y <= b.y + b.height + tol;

describe('routeMap', () => {
  it('RM-1 frame: US only when every stop is US-kind and on the Albers USA map', () => {
    expect(frameOf([{ kind: 'park', code: 'yell' }], US.slice(0, 2))).toBe('us');
    expect(frameOf([{ kind: 'park', code: 'yell' }], [...US.slice(0, 2), ['Zqtoronto', 'country', 'CA', 43.65, -79.38]])).toBe('world');
    // Toronto lands on the Albers lower-48 box, so the US-kind rule is what sends it to the world frame.
    expect(projectUs(mapUs.projection, 43.65, -79.38)).not.toBeNull();
    expect(frameOf([{ kind: 'park', code: 'npsa' }], US.slice(0, 1))).toBe('world');
    expect(frameOf([], [US[0], ['Zqhonolulu', 'state', 'HI', 21.31, -157.86]])).toBe('us');
    expect(frameOf([{ kind: 'territory', code: 'PR' }], US.slice(0, 1))).toBe('world');
    expect(frameOf([{ kind: 'country', code: 'US' }, { kind: 'state', code: 'CO' }], [])).toBe('us');
  });

  it('RM-2 the Western Europe crop: padded, minimum span, centred, aspect in [1, 2], stops clear of the edges', () => {
    const m = must(routeMap(stopsOf([], EUROPE)));
    const pts = EUROPE.map(([, , , lat, lon]) => projectWorld(mapWorld.projection, lat, lon));
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const w = Math.max(...xs) - Math.min(...xs);
    const [x, y, W, H] = vb(m);
    expect(Math.abs(W - Math.max(1.3 * w, ROUTE_MIN_SPAN))).toBeLessThan(0.01);
    expect(Math.abs(x + W / 2 - (Math.min(...xs) + Math.max(...xs)) / 2)).toBeLessThan(0.01);
    expect(Math.abs(y + H / 2 - (Math.min(...ys) + Math.max(...ys)) / 2)).toBeLessThan(0.01);
    expect(W / H).toBeGreaterThanOrEqual(1);
    expect(W / H).toBeLessThanOrEqual(2);
    const u = W / 480;
    for (const [px, py] of pts) {
      expect(Math.min(px - x, x + W - px, py - y, y + H - py)).toBeGreaterThanOrEqual(14 * u);
    }
  });

  it('RM-3 two stops half a degree apart get the 115.2 x 115.2 minimum, square', () => {
    const m = must(routeMap(stopsOf([], [['Zqa', 'country', 'FR', 46, 2], ['Zqb', 'country', 'FR', 46.5, 2.2]])));
    expect(m.viewBox.split(' ').slice(2)).toEqual(['115.2', '115.2']);
  });

  it('RM-4 whole frame with a 3 % margin, never the frame\'s own viewBox', () => {
    const world = must(routeMap(stopsOf([{ kind: 'country', code: 'FJ' }], [['Zqapia', 'country', 'WS', -13.83, -171.76, '2087-01-01']])));
    expect(world.viewBox).toBe('-28.8 -28.8 1017.6 556.6');
    const us = must(routeMap(stopsOf([], [['Zqhilo', 'state', 'HI', 19.72, -155.08, '2087-01-01'], ['Zqeastport', 'state', 'ME', 44.9, -66.98, '2087-01-02'], ['Zqkeywest', 'state', 'FL', 24.55, -81.78, '2087-01-03']])));
    expect(us.frame).toBe('us');
    expect(us.viewBox).toBe('-28.8 -28.8 1017.6 639.6');
    // The spec's two example pairs are narrower than their frame, so they crop (see the header).
    expect(must(routeMap(stopsOf([{ kind: 'country', code: 'FJ' }], [WORLD[0]]))).viewBox).not.toBe('-28.8 -28.8 1017.6 556.6');
    expect(must(routeMap(stopsOf([], [['Zqhilo', 'state', 'HI', 19.72, -155.08], ['Zqeastport', 'state', 'ME', 44.9, -66.98]]))).viewBox).not.toBe('-28.8 -28.8 1017.6 639.6');
  });

  it('RM-5 aspect clamp: a tall fixture is widened to 1:1, a flat one heightened to 2:1', () => {
    const tall = must(routeMap(stopsOf([], [['Zqoslo', 'country', 'NO', 59.9, 10.75], ['Zqtunis', 'country', 'TN', 36.8, 10.18]])));
    const [, , tw, th] = vb(tall);
    expect(tw).toBe(th);
    const flat = must(routeMap(stopsOf([], [['Zqlisbon', 'country', 'PT', 38.72, -9.14], ['Zqbeijing', 'country', 'CN', 39.9, 116.4]])));
    const [, , fw, fh] = vb(flat);
    expect(fw / fh).toBeCloseTo(2, 2);
    expect(fw).toBeLessThan(960);
  });

  it('RM-6 outlines: Europe sends France and Italy clipped to the grown box and nothing from BR AU CN US GF; US sends no HI or AK', () => {
    const m = must(routeMap(stopsOf([], EUROPE)));
    const keys = m.land.map((l) => l.key);
    expect(keys).toContain('FR');
    expect(keys).toContain('IT');
    for (const k of ['BR', 'AU', 'CN', 'US', 'GF']) expect(keys).not.toContain(k);
    const grown = clipBoxOf(m.box);
    for (const l of m.land) for (const r of pathRings(l.d)) {
      expect(r.points.length).toBeGreaterThanOrEqual(3);
      for (const [x, y] of r.points) expect(inBox(x, y, grown)).toBe(true);
      expect(r.maxX >= m.box.x - 0.01 && r.minX <= m.box.x + m.box.width + 0.01 && r.maxY >= m.box.y - 0.01 && r.minY <= m.box.y + m.box.height + 0.01).toBe(true);
    }
    const us = must(routeMap(stopsOf([], US)));
    const usKeys = us.land.map((l) => l.key);
    expect(usKeys).not.toContain('HI');
    expect(usKeys).not.toContain('AK');
    expect(usKeys).toContain('IL');
  });

  it('RM-7 ring filter on synthetic text: inside kept, outside dropped, a crossing ring clipped to the edge, a speck dropped', () => {
    const box: RouteBox = { x: 0, y: 0, width: 100, height: 100 };
    const steps = pathRings('M90 90l5 0 5 0 5 0 0 5z');
    expect(steps[0].points).toEqual([[90, 90], [95, 90], [100, 90], [105, 90], [105, 95]]);
    expect([steps[0].minX, steps[0].maxX, steps[0].minY, steps[0].maxY]).toEqual([90, 105, 90, 95]);
    const inside = 'M10 10l10 0 0 10 -10 0z';
    const outside = 'M200 200l10 0 0 10 -10 0z';
    // Starts outside on the right and steps in: its first point alone would be judged outside.
    const crossing = 'M150 50l-100 0 0 10 100 0z';
    expect(ringsInBox(pathRings(inside + outside), box, 0.1)).toBe('M10 10l10 0 0 10-10 0z');
    expect(ringsInBox(pathRings(outside), box, 0.1)).toBeNull();
    const clipped = ringsInBox(pathRings(crossing), box, 0.1);
    expect(clipped).not.toBeNull();
    const pts = pathRings(clipped as string)[0].points;
    expect(Math.max(...pts.map((p) => p[0]))).toBe(105);
    expect(pts.filter((p) => p[0] === 105)).toHaveLength(2);
    expect(pts.some((p) => p[0] === 50)).toBe(true);
    expect(ringsInBox(pathRings('M50 50l.01 0 0 .01 -.01 0z'), box, 1)).toBeNull();
    // An outline whose rings all fall away is omitted from the model: no key without a ring.
    const m = must(routeMap(stopsOf([], EUROPE)));
    expect(m.land.every((l) => l.d.length > 0)).toBe(true);
  });

  it('RM-8 arcs bow to the left of travel on screen; the way back bows the other way; n - 1 arcs', () => {
    expect(arcControl([0, 0], [10, 0])).toEqual([5, -2]);
    expect(arcControl([10, 0], [0, 0])).toEqual([5, 2]);
    const there = must(routeMap(stopsOf([], [EUROPE[0], EUROPE[2]])));
    const back = must(routeMap(stopsOf([], [['Paris', 'country', 'FR', 48.86, 2.35, '2087-06-09'], EUROPE[2]])));
    expect(there.arcs).toHaveLength(1);
    expect(back.arcs).toHaveLength(1);
    expect(back.arcs[0]).not.toBe(there.arcs[0]);
    expect(must(routeMap(stopsOf([], EUROPE))).arcs).toHaveLength(2);
  });

  it('RM-9 one direction mark per arc, centred on the curve midpoint and pointing along the chord', () => {
    const p0: [number, number] = [0, 0];
    const p1: [number, number] = [40, 30];
    const c = arcControl(p0, p1);
    const { tip, a, b, mid } = chevronPoints(p0, c, p1, 1);
    expect(mid[0]).toBeCloseTo(0.25 * p0[0] + 0.5 * c[0] + 0.25 * p1[0], 9);
    expect(mid[1]).toBeCloseTo(0.25 * p0[1] + 0.5 * c[1] + 0.25 * p1[1], 9);
    const base = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    expect((tip[0] + base[0]) / 2).toBeCloseTo(mid[0], 9);
    expect((tip[1] + base[1]) / 2).toBeCloseTo(mid[1], 9);
    const dir = [tip[0] - base[0], tip[1] - base[1]];
    expect(dir[0] * 30 - dir[1] * 40).toBeCloseTo(0, 9);
    expect(dir[0] * 40 + dir[1] * 30).toBeGreaterThan(0);
    expect(Math.hypot(tip[0] - a[0], tip[1] - a[1])).toBeCloseTo(6, 9);
    const m = must(routeMap(stopsOf([], EUROPE)));
    expect(m.chevrons).toHaveLength(m.arcs.length);
  });

  it('RM-10 one dot per distinct point; a revisit is one dot numbered 1,3 in smaller text', () => {
    const m = must(routeMap(stopsOf([], [EUROPE[0], EUROPE[1], ['Zqparis2', 'country', 'FR', 48.86, 2.35, '2087-06-04']])));
    expect(m.dots).toHaveLength(2);
    const u = m.box.width / 480;
    expect(m.dots[0]).toMatchObject({ text: '1,3', stops: '1,3', fontSize: num(10 * u) });
    expect(m.dots[1]).toMatchObject({ text: '2', stops: null, fontSize: num(14 * u), r: num(12 * u) });
    const out = html([], [EUROPE[0], EUROPE[1], ['Zqparis2', 'country', 'FR', 48.86, 2.35, '2087-06-04']]);
    expect(out.match(/data-route-dot=""/g)).toHaveLength(2);
    expect(out).toContain('data-stops="1,3"');
  });

  it('RM-11 every emitted number has at most 2 decimals and is rounded once, at the end', () => {
    const out = html([], EUROPE);
    const svg = out.slice(out.indexOf('<svg'), out.indexOf('</svg>'));
    for (const n of svg.match(/-?\d*\.\d+/g) ?? []) expect(n.split('.')[1].length).toBeLessThanOrEqual(2);
    const p0 = projectWorld(mapWorld.projection, 48.86, 2.35);
    const p1 = projectWorld(mapWorld.projection, 45.76, 4.84);
    const once = arcControl(p0, p1).map(num).join(' ');
    const r2 = (p: [number, number]): [number, number] => [Number(num(p[0])), Number(num(p[1]))];
    const perStep = arcControl(r2(p0), r2(p1)).map(num).join(' ');
    expect(perStep).not.toBe(once);
    const m = must(routeMap(stopsOf([], EUROPE)));
    expect(m.arcs[0]).toContain(`Q${once} `);
  });

  it('RM-12 two renders of the same input are byte-identical', () => {
    expect(html(WORLD_PLACES, WORLD)).toBe(html(WORLD_PLACES, WORLD));
    expect(JSON.stringify(routeMap(stopsOf([], US)))).toBe(JSON.stringify(routeMap(stopsOf([], US))));
  });

  it('RM-13 byte budgets: Europe and US sections at most 60,000 bytes; a world-spanning one at most everything once + 4,000', () => {
    const eu = Buffer.byteLength(html([], EUROPE));
    const us = Buffer.byteLength(html([], US));
    const world = Buffer.byteLength(html(WORLD_PLACES, WORLD));
    let all = mapWorld.otherLand?.length ?? 0;
    for (const d of Object.values(mapWorld.outlines)) all += d.length;
    expect(eu).toBeLessThanOrEqual(60000);
    expect(us).toBeLessThanOrEqual(60000);
    expect(world).toBeLessThanOrEqual(all + 4000);
  });

  it('RM-14 a single distinct point is never drawn', () => {
    const stops = stopsOf([], [EUROPE[0], ['Zqparis2', 'country', 'FR', 48.86, 2.35, '2087-06-04']]);
    expect(stops).toHaveLength(1);
    expect(routeMap(stops)).toBeNull();
    expect(renderToStaticMarkup(createElement(TripRouteMap, { stops, map: routeMap(stops) }))).toBe('');
  });

  it('RM-15 a point at latitude 0 and longitude 0 is projected and drawn', () => {
    const m = must(routeMap(stopsOf([{ kind: 'country', code: 'JP' }], [['Zqnull', 'country', 'GH', 0, 0]])));
    const [x, y] = projectWorld(mapWorld.projection, 0, 0);
    expect(m.dots.map((d) => `${d.cx} ${d.cy}`)).toContain(`${num(x)} ${num(y)}`);
  });

  it('RM-16 the module imports only mapWorld and mapUs of the geometry; the svg has no text but the dot numbers', () => {
    const src = readFileSync(join(__dirname, 'routeMap.ts'), 'utf8');
    const geo = [...src.matchAll(/from '([^']*\/map[A-Za-z]*)'/g)].map((x) => x[1]).sort();
    expect(geo).toEqual(['./mapUs', './mapWorld']);
    expect(src).not.toMatch(/Cities'/);
    const out = html([], [EUROPE[0], EUROPE[1], ['Zqparis2', 'country', 'FR', 48.86, 2.35, '2087-06-04']]);
    const svg = out.slice(out.indexOf('<svg'), out.indexOf('</svg>'));
    expect([...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((x) => x[1])).toEqual(['1,3', '2']);
  });
});
