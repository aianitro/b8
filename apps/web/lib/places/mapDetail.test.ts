// PL3 — the finer map and the bundled cities, by their generated modules (PL3-D1 to D8). No database
// and no browser: the modules are read as the page reads them and checked against the public sources
// they were made from, which a test may load (d3-geo, topojson-client and world-atlas are
// devDependencies; no runtime file imports them).
//
// Every check here has its own arithmetic (point parsing, box tests, ranking), so a mistake in the
// generator or in `lib/places/cityLayer.ts` cannot vouch for itself, and each carries a control that
// proves the check can fail.
//
// The HEAD constants were measured on the tree before PL3 (`bee709d`, SPEC-PL3 P1) and are pinned.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import * as d3 from 'd3-geo';
import { PLACE_STATES } from '@b8/contracts/placesCatalog';
import PlacesMap from '@/components/PlacesMap';
import { mapWorld } from './mapWorld';
import { mapUs } from './mapUs';
import { mapWorldCities } from './mapWorldCities';
import { mapUsCities } from './mapUsCities';
import { projectUs, projectWorld } from './projection';
import type { PlaceMapCities, PlaceMapGeometry } from './geometry';

// PlacesMap's zoom wrapper is a client component; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(import.meta.url);
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const bytes = (f: string) => Buffer.byteLength(read(f));

/** Outline vertices at HEAD, by the P1 command's regex: all outlines plus otherLand. */
const HEAD_VERTICES = { world: 9443, us: 8401 };
/** The world outline keys at HEAD (180), which must all survive. */
const HEAD_WORLD_KEYS = (
  'AD AE AF AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV ' +
  'CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GE GH GM GN GQ GR GT GW GY HN HR HT HU ID IE IL IN IQ IR IS ' +
  'IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LK LR LS LT LU LV LY MA MD ME MG MH MK ML MM MN MR MU MW MX MY MZ NA NE ' +
  'NG NI NL NO NP NZ OM PA PE PG PH PK PL PS PT PY QA RO RS RU RW SA SB SD SE SG SI SK SL SN SO SR SS ST SV SY SZ TD TG TH ' +
  'TJ TL TM TN TR TT TZ UA UG US UY UZ VE VN VU WS YE ZA ZM ZW'
).split(' ');
/** The cumulative cities by level 1 to 4 as generated (SPEC-PL3 A1: pinned, the output is deterministic). */
const CITY_COUNTS = { world: [27, 116, 316, 1179], us: [14, 49, 140, 247] };
/** SPEC-PL3 A1: the last rank of levels 1 to 3 per view, and the capital floor of D7. */
const RANK_LEVELS = { world: [60, 300, 900], us: [15, 60, 180] };
const CAPITAL_FLOOR = 2000000;
const ZOOMS = [3, 6, 12, 24];

interface ExtractRecord { name: string; iso: string; lon: number; lat: number; pop: number; cap: number }
const EXTRACT_TEXT = read('scripts/data/naturalEarthCities.json');
const EXTRACT: ExtractRecord[] = JSON.parse(EXTRACT_TEXT);

const vertexCount = (d: string) => (d.match(/-?\d*\.?\d+,-?\d*\.?\d+/g) ?? []).length;
const allVertices = (g: PlaceMapGeometry) => Object.values(g.outlines).reduce((a, d) => a + vertexCount(d), 0) + (g.otherLand ? vertexCount(g.otherLand) : 0);

/** The absolute points of a path written as `M x,y l dx,dy dx,dy … z`, ring after ring (as placesMap.test.ts). */
function pointsOf(d: string): [number, number][] {
  const out: [number, number][] = [];
  const re = /([MLlz])|(-?(?:\d+\.?\d*|\.\d+))/g;
  let cmd = '';
  const nums: number[] = [];
  let x = 0, y = 0, sx = 0, sy = 0;
  const flush = () => {
    for (let i = 0; i + 1 < nums.length; i += 2) {
      if (cmd === 'M' && i === 0) { x = nums[0]; y = nums[1]; sx = x; sy = y; }
      else if (cmd === 'l' || cmd === 'M') { x += nums[i]; y += nums[i + 1]; }
      else if (cmd === 'L') { x = nums[i]; y = nums[i + 1]; }
      out.push([x, y]);
    }
    nums.length = 0;
  };
  for (const m of d.matchAll(re)) {
    if (m[1]) { flush(); cmd = m[1]; if (cmd === 'z') { x = sx; y = sy; } }
    else nums.push(Number(m[2]));
  }
  flush();
  return out;
}
type Box = { x0: number; y0: number; x1: number; y1: number };
function boxOf(d: string): Box {
  const pts = pointsOf(d);
  return {
    x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])),
    x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])),
  };
}

// The public sources, loaded once. `lib/places/d3-geo.d.ts` types only the two projections, and
// topojson-client ships no types, so the rest is typed here, as narrowly as this file uses it.
type Projection = ReturnType<typeof d3.geoEqualEarth>;
interface Feature { id?: string; properties: { name: string } | null; geometry: unknown }
interface PathContext { moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; closePath(): void; arc(): void; beginPath(): void }
const { geoAlbersUsa, geoEqualEarth } = d3;
const geoPath = (d3 as unknown as { geoPath: (p: Projection, c: PathContext) => (g: Feature) => void }).geoPath;
const { feature } = require('topojson-client') as { feature: (topo: unknown, object: unknown) => { features: Feature[] } };
const countriesOf = (file: string) => {
  const topo = require(`world-atlas/${file}`) as { objects: { countries: unknown } };
  return feature(topo, topo.objects.countries).features;
};
const W50 = countriesOf('countries-50m.json');
const W110 = countriesOf('countries-110m.json');
const STATES = (() => {
  const topo = require('us-atlas/states-10m.json') as { objects: { states: unknown } };
  return feature(topo, topo.objects.states).features;
})();
const world = () => geoEqualEarth().scale(mapWorld.projection.scale).translate(mapWorld.projection.translate);
const us = () => geoAlbersUsa().scale(mapUs.projection.scale).translate(mapUs.projection.translate);

/** Every vertex d3 emits for a geometry under a projection, unrounded (with its resampling and clipping). */
function sourceVertices(geo: Feature, projection: Projection): [number, number][] {
  const out: [number, number][] = [];
  const context: PathContext = {
    moveTo(x, y) { out.push([x, y]); }, lineTo(x, y) { out.push([x, y]); },
    closePath() {}, arc() {}, beginPath() {},
  };
  geoPath(projection, context)(geo);
  return out;
}

/** The share of `points` within `tol` of some point of `source` (a grid hash, so it runs in linear time). */
function shareNear(points: [number, number][], source: [number, number][], tol: number): number {
  const cell = tol * 2;
  const grid = new Map<string, [number, number][]>();
  for (const p of source) {
    const k = `${Math.floor(p[0] / cell)},${Math.floor(p[1] / cell)}`;
    (grid.get(k) ?? grid.set(k, []).get(k)!).push(p);
  }
  let near = 0;
  for (const [x, y] of points) {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    let hit = false;
    for (let i = -1; i <= 1 && !hit; i++) for (let j = -1; j <= 1 && !hit; j++) {
      hit = (grid.get(`${cx + i},${cy + j}`) ?? []).some((p) => Math.hypot(p[0] - x, p[1] - y) <= tol);
    }
    if (hit) near++;
  }
  return near / points.length;
}

/** The share of the numbers in path text that are written with exactly two decimals. */
function twoDecimalShare(text: string): number {
  const nums = text.match(/-?\d*\.?\d+/g) ?? [];
  return nums.filter((n) => /\.\d\d$/.test(n)).length / nums.length;
}

const importanceOf = (r: ExtractRecord) => (r.cap === 1 ? Math.max(r.pop, CAPITAL_FLOOR) : r.pop);
const byCode = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The extract's records of a view that the view's projection puts on the map, with their map points. */
function viewRecords(view: 'world' | 'us') {
  const projection = view === 'us' ? us() : world();
  return EXTRACT.filter((r) => view === 'world' || r.iso === 'US')
    .map((r) => ({ r, p: projection([r.lon, r.lat]) }))
    .filter((e): e is { r: ExtractRecord; p: [number, number] } => e.p !== null);
}

/**
 * Each emitted city of a module matched to the extract record it came from: the record of the same
 * name nearest to it under d3, and how far it is from d3's and from the runtime projection's point.
 */
function matchCities(mod: PlaceMapCities) {
  const records = viewRecords(mod.view);
  const byName = new Map<string, typeof records>();
  for (const e of records) (byName.get(e.r.name) ?? byName.set(e.r.name, []).get(e.r.name)!).push(e);
  const runtime = mod.view === 'us' ? (r: ExtractRecord) => projectUs(mapUs.projection, r.lat, r.lon) : (r: ExtractRecord) => projectWorld(mapWorld.projection, r.lat, r.lon);
  return mod.cities.map((c) => {
    const [name, x, y] = c;
    let best: (typeof records)[number] | undefined;
    let d3Off = Infinity;
    for (const e of byName.get(name) ?? []) {
      const off = Math.hypot(e.p[0] - x, e.p[1] - y);
      if (off < d3Off) { d3Off = off; best = e; }
    }
    const rt = best ? runtime(best.r) : null;
    return { city: c, record: best?.r, d3Off, runtimeOff: rt ? Math.hypot(rt[0] - x, rt[1] - y) : Infinity };
  });
}

/** PL3-D6's check: the cities whose emitted point is more than a hundredth off either projection. */
function projectionProblems(mod: PlaceMapCities): string[] {
  return matchCities(mod).filter((m) => !m.record || m.d3Off > 0.01 || m.runtimeOff > 0.01).map((m) => m.city[0]);
}

/** D9's padded label box, this file's own: screen px at zoom z, 0.36 px per unit per z. */
function labelBox(x: number, y: number, name: string, z: number): Box {
  const s = 0.36 * z;
  const left = x * s - 4, top = y * s - 7;
  return { x0: left - 3, y0: top - 3, x1: left + 8 + 6 * name.length + 3, y1: top + 14 + 3 };
}
const overlap = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** PL3-D8's check: every pair of cities shown together at some level whose boxes intersect there. */
function collisions(cities: readonly (readonly [string, number, number, number, ...unknown[]])[]): string[] {
  const out: string[] = [];
  for (let u = 1; u <= 4; u++) {
    const shown = cities.filter((c) => c[3] <= u);
    const boxes = shown.map((c) => labelBox(c[1], c[2], c[0], ZOOMS[u - 1]));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      if (overlap(boxes[i], boxes[j])) out.push(`level ${u}: ${shown[i][0]} / ${shown[j][0]}`);
    }
  }
  return out;
}

const cumulative = (mod: PlaceMapCities) => [1, 2, 3, 4].map((u) => mod.cities.filter((c) => c[3] <= u).length);
const names = (mod: PlaceMapCities) => new Set(mod.cities.map((c) => c[0]));

describe('finer outlines (PL3-D1 to D3)', () => {
  it('PL3-D1: 1:50m outlines, no key lost, at least 3x the world and 1.4x the US vertices of HEAD', () => {
    expect(allVertices(mapWorld)).toBeGreaterThanOrEqual(3 * HEAD_VERTICES.world);
    // The spec's floor is 3x. This generation emits about 5.4x, and MIN_STEP back at 0.6 still
    // emits about 3.2x, so the 3x floor alone would not notice that; 5x does (mutation M5).
    expect(allVertices(mapWorld)).toBeGreaterThanOrEqual(5 * HEAD_VERTICES.world);
    expect(allVertices(mapUs)).toBeGreaterThanOrEqual(1.4 * HEAD_VERTICES.us);
    expect(HEAD_WORLD_KEYS).toHaveLength(180);
    expect(HEAD_WORLD_KEYS.filter((k) => !mapWorld.outlines[k])).toEqual([]);
    const header = read('lib/places/mapWorld.ts').split('\n')[0];
    expect(header).toContain('from world-atlas countries-50m.json');
    expect(read('lib/places/mapWorld.ts')).not.toContain('countries-110m.json');
    expect(Object.keys(mapUs.outlines).sort()).toEqual(PLACE_STATES.map((s) => s.code).sort());
    expect(mapUs.outlines).not.toHaveProperty('PR');
    for (const code of ['FR', 'IT', 'NZ', 'ID', 'GR', 'NO', 'CL', 'JP']) expect(mapWorld.outlines[code], code).toBeTruthy();
    // The coarse control: Italy at 1:110m, every vertex kept, has under a third of the emitted vertices.
    const italy110 = W110.find((f) => f.id === '380')!;
    expect(italy110.properties!.name).toBe('Italy');
    const coarse = sourceVertices(italy110, world()).length;
    expect(coarse * 3).toBeLessThanOrEqual(vertexCount(mapWorld.outlines.IT));
  });

  it('PL3-D2: emitted vertices sit on the source within a hundredth, and hundredths are really written', () => {
    const cases: [string, Feature, Projection, string][] = [
      ...(['IT', 'NZ', 'GR', 'CL'] as const).map((code) => {
        const id = { IT: '380', NZ: '554', GR: '300', CL: '152' }[code];
        return [code, W50.find((f) => f.id === id)!, world(), mapWorld.outlines[code]] as [string, Feature, Projection, string];
      }),
      ['HI', STATES.find((f) => f.id === '15')!, us(), mapUs.outlines.HI],
    ];
    for (const [code, source, projection, d] of cases) {
      const emitted = pointsOf(d);
      expect(emitted.length, code).toBeGreaterThan(20);
      expect(shareNear(emitted, sourceVertices(source, projection), 0.01), code).toBeGreaterThanOrEqual(0.98);
    }
    // A shifted outline is caught by the same check (it is not vacuous).
    const shifted = pointsOf(mapWorld.outlines.IT).map(([x, y]): [number, number] => [x + 0.05, y]);
    expect(shareNear(shifted, sourceVertices(cases[0][1], world()), 0.01)).toBeLessThan(0.98);
    const text = [...Object.values(mapWorld.outlines), mapWorld.otherLand ?? ''].join('');
    expect(twoDecimalShare(text)).toBeGreaterThanOrEqual(0.3);
    // Control: the same text rounded to tenths fails the statistic.
    const tenths = text.replace(/-?\d*\.?\d+/g, (n) => String(Math.round(Number(n) * 10) / 10));
    expect(twoDecimalShare(tenths)).toBeLessThan(0.3);
  });

  it('PL3-D3: the modules and the rendered maps stay inside the weight budgets, and above the floors', () => {
    // World module 480000 to 540000 and World raw 600000 to 660000, re-pinned by PL6 R13 (2026-12-30): Antarctica's full
    // outline (owner D1). The gzip caps, the US caps and the floors are unchanged.
    expect(bytes('lib/places/mapWorld.ts')).toBeLessThanOrEqual(540000);
    expect(bytes('lib/places/mapUs.ts')).toBeLessThanOrEqual(300000);
    expect(bytes('lib/places/mapWorldCities.ts')).toBeLessThanOrEqual(220000);
    expect(bytes('lib/places/mapUsCities.ts')).toBeLessThanOrEqual(220000);
    const measured: Record<string, number> = {};
    for (const [view, raw, gz, floor] of [['world', 660000, 200000, 150000], ['us', 400000, 130000, 60000]] as const) {
      const html = renderToStaticMarkup(createElement(PlacesMap, { view, members: [], visits: [] }));
      measured[`${view} raw`] = Buffer.byteLength(html);
      measured[`${view} gzip`] = gzipSync(html, { level: 9 }).length;
      expect(measured[`${view} raw`], view).toBeLessThanOrEqual(raw);
      expect(measured[`${view} gzip`], view).toBeLessThanOrEqual(gz);
      expect(measured[`${view} raw`], view).toBeGreaterThanOrEqual(floor);
    }
    console.log('PL3-D3 measured', JSON.stringify(measured));
    for (const f of ['mapWorld', 'mapUs', 'mapWorldCities', 'mapUsCities', 'zoomRules', 'cityLayer', 'cityStyle']) {
      expect(read(`lib/places/${f}.ts`), f).not.toContain('http');
    }
  });
});

describe('the bundled cities (PL3-D4 to D8)', () => {
  it('PL3-D4: the extract is well formed, sorted, kept by the rule, and its sha256 is in SOURCES.md', () => {
    expect(EXTRACT.length).toBeGreaterThan(1000);
    for (const r of EXTRACT) {
      expect(Object.keys(r).sort(), r.name).toEqual(['cap', 'iso', 'lat', 'lon', 'name', 'pop']);
      expect(typeof r.name === 'string' && r.name.length > 0, r.name).toBe(true);
      expect(r.iso, r.name).toMatch(/^[A-Z]{2}$/);
      expect(r.lon >= -180 && r.lon <= 180 && r.lat >= -90 && r.lat <= 90, r.name).toBe(true);
      expect(Number(r.lon.toFixed(4)) === r.lon && Number(r.lat.toFixed(4)) === r.lat, r.name).toBe(true);
      expect(Number.isInteger(r.pop) && r.pop >= 0, r.name).toBe(true);
      expect([0, 1]).toContain(r.cap);
      expect(r.pop >= 100000 || r.cap === 1, r.name).toBe(true);
    }
    for (let i = 1; i < EXTRACT.length; i++) {
      const a = EXTRACT[i - 1], b = EXTRACT[i];
      expect(byCode(a.iso, b.iso) || byCode(a.name, b.name) || Math.sign(a.lon - b.lon), `${a.name} / ${b.name}`).toBeLessThanOrEqual(0);
    }
    expect(new Set(EXTRACT.map((r) => `${r.name} ${r.lon} ${r.lat}`)).size).toBe(EXTRACT.length);
    expect(EXTRACT.filter((r) => r.cap === 1).length).toBeGreaterThanOrEqual(150);
    const has = (name: string, iso?: string) => EXTRACT.some((r) => r.name === name && (!iso || r.iso === iso));
    for (const n of ['Paris', 'Tokyo', 'Honolulu', 'Anchorage', 'Ulaanbaatar', 'Toronto', 'Mexico City']) expect(has(n), n).toBe(true);
    expect(has('San Juan', 'PR')).toBe(true);
    // The -99 table (SPEC-PL3 A1): Kosovo and Somaliland carry XK and SO.
    expect(has('Pristina', 'XK')).toBe(true);
    expect(has('Hargeisa', 'SO')).toBe(true);
    expect(EXTRACT_TEXT.endsWith(']\n')).toBe(true);
    const sha = createHash('sha256').update(EXTRACT_TEXT).digest('hex');
    expect(read('lib/places/SOURCES.md')).toContain(sha);
  });

  it('PL3-D5: the US map holds US cities only, in its insets, and nothing Albers USA leaves off the map', () => {
    const matched = matchCities(mapUsCities);
    expect(matched.filter((m) => m.record?.iso !== 'US').map((m) => m.city[0])).toEqual([]);
    const usNames = names(mapUsCities);
    const usText = mapUsCities.cities.map((c) => c[0]).join('\n');
    for (const n of ['Honolulu', 'Anchorage', 'New York']) expect(usNames.has(n), n).toBe(true);
    expect(usText).toMatch(/^Washington/m);
    for (const n of ['Toronto', 'Vancouver', 'Mexico City', 'Tijuana', 'San Juan', 'Havana']) expect(usNames.has(n), n).toBe(false);
    const worldNames = names(mapWorldCities);
    for (const n of ['Toronto', 'Havana']) expect(worldNames.has(n), n).toBe(true);
    // Albers USA's null: no US record it leaves off the map is emitted, and San Juan (PR) is such a point.
    const projection = us();
    const offMap = EXTRACT.filter((r) => r.iso === 'US' && projection([r.lon, r.lat]) === null);
    for (const r of offMap) expect(matched.some((m) => m.record === r), r.name).toBe(false);
    const sanJuan = EXTRACT.find((r) => r.name === 'San Juan' && r.iso === 'PR')!;
    expect(projection([sanJuan.lon, sanJuan.lat])).toBeNull();
    // The insets: Honolulu in Hawaii's box and Anchorage in Alaska's, each where d3 puts it.
    for (const [name, state] of [['Honolulu', 'HI'], ['Anchorage', 'AK']] as const) {
      const m = matched.find((e) => e.city[0] === name)!;
      const b = boxOf(mapUs.outlines[state]);
      const [, x, y] = m.city;
      expect(x >= b.x0 - 40 && x <= b.x1 + 40 && y >= b.y0 - 40 && y <= b.y1 + 40, name).toBe(true);
      expect(m.d3Off, name).toBeLessThanOrEqual(0.01);
    }
  });

  it('PL3-D6: every city sits where d3 and the runtime projection put it, within a hundredth', () => {
    expect(projectionProblems(mapWorldCities)).toEqual([]);
    expect(projectionProblems(mapUsCities)).toEqual([]);
    // Every city lies inside its view box.
    for (const [mod, g] of [[mapWorldCities, mapWorld], [mapUsCities, mapUs]] as const) {
      expect(mod.cities.filter((c) => !(c[1] >= 0 && c[1] <= g.width && c[2] >= 0 && c[2] <= g.height)).map((c) => c[0])).toEqual([]);
    }
    // Control: half a unit off is caught.
    const [first, ...rest] = mapWorldCities.cities;
    const moved: PlaceMapCities = { view: 'world', cities: [[first[0], first[1] + 0.5, first[2], first[3], first[4]], ...rest] };
    expect(projectionProblems(moved)).toEqual([first[0]]);
  });

  it('PL3-D7: levels follow the importance rank, counts are pinned and inside the A1 ranges', () => {
    expect(cumulative(mapWorldCities)).toEqual(CITY_COUNTS.world);
    expect(cumulative(mapUsCities)).toEqual(CITY_COUNTS.us);
    for (const [view, mod] of [['world', mapWorldCities], ['us', mapUsCities]] as const) {
      const c = cumulative(mod);
      for (let i = 1; i < 4; i++) expect(c[i], `${view} level ${i + 1}`).toBeGreaterThan(c[i - 1]);
      expect(mod.cities.every((x) => [1, 2, 3, 4].includes(x[3]))).toBe(true);
      // Within a level, descending importance; and levels never go back.
      for (let i = 1; i < mod.cities.length; i++) {
        const a = mod.cities[i - 1], b = mod.cities[i];
        expect(a[3] < b[3] || (a[3] === b[3] && a[4] >= b[4]), `${a[0]} / ${b[0]}`).toBe(true);
      }
      // The rank of each city, computed here from the extract, gives its earliest level.
      const ranked = viewRecords(view).map((e) => e.r)
        .sort((a, b) => importanceOf(b) - importanceOf(a) || byCode(a.name, b.name) || a.lon - b.lon);
      const [l1, l2, l3] = RANK_LEVELS[view];
      const minLevel = new Map(ranked.map((r, i) => [r, i < l1 ? 1 : i < l2 ? 2 : i < l3 ? 3 : 4]));
      const early = matchCities(mod).filter((m) => !m.record || m.city[3] < minLevel.get(m.record)! || m.city[4] !== importanceOf(m.record));
      expect(early.map((m) => m.city[0]), view).toEqual([]);
    }
    expect(cumulative(mapWorldCities)[0]).toBeGreaterThanOrEqual(25);
    expect(cumulative(mapWorldCities)[3]).toBeGreaterThanOrEqual(800);
    expect(cumulative(mapWorldCities)[3]).toBeLessThanOrEqual(2500);
    expect(cumulative(mapUsCities)[0]).toBeGreaterThanOrEqual(8);
    expect(cumulative(mapUsCities)[3]).toBeGreaterThanOrEqual(150);
    expect(cumulative(mapUsCities)[3]).toBeLessThanOrEqual(400);
    expect(mapWorldCities.cities.find((c) => c[0] === 'Tokyo')?.[3]).toBe(1);
    expect(mapUsCities.cities.find((c) => c[0] === 'New York')?.[3]).toBe(1);
  });

  it('PL3-D8: no two labels shown together overlap at the phone scale, at any level', () => {
    // The box test's own self-check: boxes sharing an edge overlap once padded; 7 px apart they do not.
    const a = labelBox(0, 0, 'Ab', 1);
    const width = 8 + 6 * 2;
    const touching = labelBox(width / 0.36, 0, 'Ab', 1);
    expect(touching.x0 - a.x0).toBeCloseTo(width, 9);
    expect(overlap(a, touching)).toBe(true);
    const apart = labelBox((width + 7) / 0.36, 0, 'Ab', 1);
    expect(overlap(a, apart)).toBe(false);
    expect(collisions(mapWorldCities.cities)).toEqual([]);
    expect(collisions(mapUsCities.cities)).toEqual([]);
    // Controls: two cities a unit apart in one level overlap; and a city the generator dropped,
    // put back at level 4, overlaps a kept one.
    expect(collisions([['Aaa', 100, 100, 1], ['Bbb', 101, 100, 1]])).toHaveLength(4);
    const kept = new Set(matchCities(mapWorldCities).map((m) => m.record));
    const dropped = viewRecords('world').find((e) => !kept.has(e.r))!;
    expect(dropped).toBeDefined();
    const back = [...mapWorldCities.cities, [dropped.r.name, Math.round(dropped.p[0] * 100) / 100, Math.round(dropped.p[1] * 100) / 100, 4] as const];
    expect(collisions(back).filter((c) => c.includes(dropped.r.name)).length).toBeGreaterThan(0);
  });
});
