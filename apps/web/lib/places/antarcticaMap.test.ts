// PL6-M1 to PL6-M16 (plan/tasks/PL6-travel-antarctica/SPEC.md "Named test cases", R3 to R9, R11, R13): Antarctica on the
// World map. Pure and offline: the committed generated modules (never a fresh generation), the fill, pin and tooltip
// modules, and server renders of `PlacesMap`. No database, no request, no clock.
//
// WHAT IS PINNED TO THE TREE BEFORE PL6 (`9d5af31`). The Block F fingerprint of GATES.md T6 (every outline but AQ,
// `otherLand`, the projection, the width, and every other catalog point's map-unit anchor), the T7 weights, the T10 masked
// render hashes, and the hashes of the two city modules, each measured on that tree and written here as a literal. A test
// that recomputed them from the current tree would prove nothing.
//
// THE SHAPE CHECKS WORK IN MAP UNITS, WITHOUT d3. Equal Earth's y depends on the latitude alone and its x is widest at the
// antimeridian, so a vertex's latitude is found by bisection on `projectWorld(…, lat, 0)` and the sphere's half-width at
// that latitude is `projectWorld(…, lat, 180)`. The checks run on the generated path text and are fed a control path with
// a full-width band added, which they must flag.
//
// FABRICATED: members "ZQPL6 Ann", "ZQPL6 Bob", "ZQPL6 Cy"; item ids are small integers; labels are far-off years.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PIN_PALETTE, PLACE_TERRITORY_COUNT, type PlaceKind, type PlaceMember, type PlaceVisit } from '@b8/contracts/places';
import { PLACE_COUNTRIES } from '@b8/contracts/placesCatalog';
import { PLACE_TERRITORIES } from '@b8/contracts/placesTerritories';
import type { TravelMapFact } from '@b8/contracts/travel';
import PlacesMap from '@/components/PlacesMap';
import { travelHollowPins, travelPinTips } from '@/lib/travel/travelMap';
import { mapWorld } from './mapWorld';
import { mapUs } from './mapUs';
import { mapWorldCities } from './mapWorldCities';
import { CITY_LIST, CITY_LIST_TERRITORY_KEPT } from './cityList';
import { projectWorld } from './projection';
import { fillStep, mapFill, regionFills } from './fill';
import { layoutPins, mapLabel, rowPosition } from './pins';
import { layoutPlanPins } from './planPins';
import { outlineTips } from './outlineTips';
import { countryFlag } from './flag';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

// ─── Fixtures ───────────────────────────────────────────────────────────────────────────────────

const counts = { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 };
const ANN: PlaceMember = { id: 4, displayName: 'ZQPL6 Ann', pinColor: 'blue', counts };
const BOB: PlaceMember = { id: 9, displayName: 'ZQPL6 Bob', pinColor: 'orange', counts };
const CY: PlaceMember = { id: 12, displayName: 'ZQPL6 Cy', pinColor: 'green', counts };
const THREE = [ANN, BOB, CY];
const visit = (memberId: number, kind: PlaceKind, code: string): PlaceVisit => ({ memberId, kind, code, year: null });
const fact = (memberId: number, kind: PlaceKind, code: string, status: 'visited' | 'planned', itemId = 1, label: string | null = '2001'): TravelMapFact =>
  ({ memberId, kind, code, status, itemId, label });
const render = (props: { view: 'world' | 'us'; members?: PlaceMember[]; visits?: PlaceVisit[]; who?: number | null; facts?: TravelMapFact[] }) =>
  renderToStaticMarkup(createElement(PlacesMap, { members: THREE, visits: [], ...props }));

const AQ = PLACE_TERRITORIES.find((t) => t.code === 'AQ')!;
const P = mapWorld.projection;
const AQ_PATH = mapWorld.outlines.AQ;

/** The rings of a generated path (absolute `M`, relative `l` steps, `z`) as absolute points in map units. */
function ringsOf(d: string): [number, number][][] {
  return d.split('M').filter(Boolean).map((sub) => {
    const [head, rest = ''] = sub.split('l');
    let [x, y] = head.split(',').map(Number);
    const ring: [number, number][] = [[x, y]];
    for (const step of rest.replace(/z$/, '').split(' ').filter(Boolean)) {
      const [dx, dy] = step.split(',').map(Number);
      x += dx; y += dy;
      ring.push([x, y]);
    }
    return ring;
  });
}
/** Even-odd: whether a map-unit point is inside the path (any number of rings, any winding). */
function insidePath(d: string, [px, py]: [number, number]): boolean {
  let inside = false;
  for (const ring of ringsOf(d)) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

const POLE_Y = projectWorld(P, -90, 0)[1];
const POLE_X0 = projectWorld(P, -90, -180)[0];
const POLE_X1 = projectWorld(P, -90, 180)[0];
/** The latitude whose parallel is drawn at map-unit y (Equal Earth's y depends on the latitude only). */
function latitudeAt(y: number): number {
  let lo = -90, hi = 90;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (projectWorld(P, mid, 0)[1] > y) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
/** Half the width of the Equal Earth sphere at latitude `lat`, in map units. */
const halfWidthAt = (lat: number) => projectWorld(P, lat, 180)[0] - P.translate[0];

/**
 * The northernmost latitude a vertex of the Antarctic outline may reach. SPEC.md R6 named the -63.5 parallel; the 1:50m
 * Natural Earth "Antarctica" feature reaches the South Orkney Islands at about -60.5, and the Antarctic Peninsula and the
 * South Shetlands lie north of -63.5 as well, so the full outline (owner D1) cannot meet -63.5. The bound used is the
 * -60 parallel, the line the feature itself stops at (reported as an amendment in EVIDENCE.md). It still bites on the
 * failure it was written for: an inverted or wrapped ring reaches the top of the map.
 */
const NORTH_LIMIT_LAT = -60;

/** Every R6 problem of a path: the band control below must produce some, the generated outline none. */
function shapeProblems(d: string): string[] {
  const out: string[] = [];
  const yNorth = projectWorld(P, NORTH_LIMIT_LAT, 0)[1];
  const poleLine = POLE_X1 - POLE_X0;
  for (const ring of ringsOf(d)) {
    for (const [x, y] of ring) {
      if (y < yNorth - 0.01) out.push(`vertex ${x},${y} north of ${NORTH_LIMIT_LAT}`);
      if (y > POLE_Y + 0.01) { out.push(`vertex ${x},${y} below the pole line`); continue; }
      if (Math.abs(x - P.translate[0]) > halfWidthAt(latitudeAt(y)) + 0.02) out.push(`vertex ${x},${y} outside the sphere`);
    }
    // Horizontal runs at the pole line: consecutive vertices on it, summed while they stay on it.
    let run = 0;
    for (let i = 1; i <= ring.length; i++) {
      const a = ring[i - 1], b = ring[i % ring.length];
      if (Math.abs(a[1] - POLE_Y) < 0.02 && Math.abs(b[1] - POLE_Y) < 0.02) run += Math.abs(b[0] - a[0]);
      else run = 0;
      if (run > poleLine + 0.5) { out.push(`bottom run ${run.toFixed(2)} longer than the pole line`); break; }
    }
  }
  const probes: [string, [number, number]][] = [
    ['Southern Ocean 55S 0', projectWorld(P, -55, 0)],
    ['Southern Ocean 58S 90E', projectWorld(P, -58, 90)],
    ['Southern Ocean 58S 150W', projectWorld(P, -58, -150)],
    ['Southern Ocean 50S 40W', projectWorld(P, -50, -40)],
    ['bottom-left corner', [2, mapWorld.height - 2]],
    ['bottom-right corner', [mapWorld.width - 2, mapWorld.height - 2]],
    ['under the pole line', [P.translate[0], POLE_Y + 5]],
  ];
  for (const [name, pt] of probes) if (insidePath(d, pt)) out.push(`${name} inside`);
  return out;
}

// ─── M1: the frame ──────────────────────────────────────────────────────────────────────────────

describe('PL6-M1: the frame grows downward only', () => {
  it('width, scale and translate are the literals before PL6', () => {
    expect(mapWorld.width).toBe(960);
    expect(mapWorld.projection).toEqual({ scale: 171.688022, translate: [480, 248.126431] });
  });
  it('the height is in 497..500 and the viewBox agrees with it', () => {
    expect(mapWorld.height).toBeGreaterThanOrEqual(497);
    expect(mapWorld.height).toBeLessThanOrEqual(500);
    expect(mapWorld.viewBox).toBe(`0 0 960 ${mapWorld.height}`);
  });
  it('the gap under the lowest Antarctic vertex is at least 24 and under 25 units (ceil, not floor)', () => {
    const bottom = Math.max(...ringsOf(AQ_PATH).flat().map((p) => p[1]));
    expect(mapWorld.height - bottom).toBeGreaterThanOrEqual(24);
    expect(mapWorld.height - bottom).toBeLessThan(25);
  });
  it('the top padding is still 24: the northernmost land sits 24 units below the top', () => {
    const top = Math.min(...Object.values(mapWorld.outlines).flatMap((d) => ringsOf(d).flat().map((p) => p[1])));
    expect(Math.abs(top - 24)).toBeLessThan(1);
  });
});

// ─── M2, M16: the fingerprint ───────────────────────────────────────────────────────────────────

/** GATES.md T6: Block F on the tree before PL6. */
const T6 = '224 89571005663ae21754b19cfa7c1ae66aa9670a413698d1040848481f0527d629 91f1a3c1cc6e8c05b1a8ae1bff8ddb23579ec99dc4e63ae0ef0c1e2ee3049a13 {"scale":171.688022,"translate":[480,248.126431]} 960 fa49a9e68dd9244a6d7fb029cc6f950fd0b91b5dd1c56215df0cf929d8ea4367';
const otherKeys = () => Object.keys(mapWorld.outlines).filter((k) => k !== 'AQ').sort();
/**
 * The anchors rounded to a millionth of a map unit before hashing: the raw floats differ in the last bit between
 * platforms (macOS arm64 vs CI Linux x64 `Math.sin`/`Math.cos`), so T6's raw anchor hash is reproducible only on the
 * machine that measured it. The rounded hash was measured at `3840cdf`, where `projection.ts`, the projection
 * parameters and every non-AQ catalog point are unchanged from `9d5af31` (checked with git diff).
 */
const ANCHORS_ROUNDED = 'c95a966ea4b2ac4656f506bf5fdcef56c1fa281aa72c3ddd09482b208c34e75d';
const anchorsText = () => [...PLACE_COUNTRIES, ...PLACE_TERRITORIES.filter((t) => t.code !== 'AQ')]
  .map((p) => p.code + projectWorld(P, p.lat, p.lon).map((v) => v.toFixed(6)).join(',')).join(';');

describe('PL6-M2: nothing but AQ changed in the outlines', () => {
  it('the Block F line equals the T6 fingerprint', () => {
    const keys = otherKeys();
    const line = [keys.length, sha(keys.map((k) => `${k}=${mapWorld.outlines[k]}`).join('\n')), sha(mapWorld.otherLand ?? ''),
      JSON.stringify(mapWorld.projection), mapWorld.width].join(' ');
    expect(line).toBe(T6.split(' ').slice(0, -1).join(' '));
    expect(sha(anchorsText())).toBe(ANCHORS_ROUNDED);
  });
  it('the outline keys are those before PL6 plus exactly AQ', () => {
    expect(Object.keys(mapWorld.outlines).length).toBe(225);
    expect(otherKeys()).toHaveLength(224);
    expect(Object.hasOwn(mapWorld.outlines, 'AQ')).toBe(true);
  });
});

describe('PL6-M16: every other catalog point keeps its map-unit anchor', () => {
  it('the anchors of the 195 countries and 46 other territories hash to T6', () => {
    expect(sha(anchorsText())).toBe(ANCHORS_ROUNDED);
  });
  it('only the percentage moves: a pin top is the anchor over the new height, its left is unchanged', () => {
    const fr = PLACE_COUNTRIES.find((c) => c.code === 'FR')!;
    const [x, y] = projectWorld(P, fr.lat, fr.lon);
    const pos = rowPosition(mapWorld, { anchorX: x, anchorY: y, pins: [1] });
    expect(pos.top).toContain(`${Math.round((y / mapWorld.height) * 10000) / 100}%`);
    expect(pos.left).toContain(`${Math.round((x / 960) * 10000) / 100}%`);
    // No position is computed against the old height.
    expect(pos.top).not.toContain(`${Math.round((y / 449) * 10000) / 100}%`);
  });
});

// ─── M3: the shape ──────────────────────────────────────────────────────────────────────────────

describe('PL6-M3: the Antarctic outline is a clean shape', () => {
  it('is closed sub-paths only, at most 50000 characters', () => {
    expect(AQ_PATH.length).toBeLessThanOrEqual(50000);
    expect(AQ_PATH).toMatch(/^M[-.0-9]+,[-.0-9]+l/);
    expect(AQ_PATH.split('M').filter(Boolean).every((s) => s.endsWith('z'))).toBe(true);
  });
  it('has no shape problem: nothing north of -60, nothing outside the sphere, no band, no ocean filled', () => {
    expect(shapeProblems(AQ_PATH)).toEqual([]);
  });
  it('keeps the pole edge: its mainland ring runs along the pole line for most of its length', () => {
    const main = ringsOf(AQ_PATH).sort((a, b) => b.length - a.length)[0];
    const onPole = main.filter((p) => Math.abs(p[1] - POLE_Y) < 0.02).map((p) => p[0]);
    expect(Math.max(...onPole) - Math.min(...onPole)).toBeGreaterThan(0.95 * (POLE_X1 - POLE_X0));
    expect(Math.max(...onPole) - Math.min(...onPole)).toBeLessThanOrEqual(POLE_X1 - POLE_X0 + 0.02);
  });
  it('the checks bite: a full-width band along the bottom is flagged', () => {
    const band = `${AQ_PATH}M0,${POLE_Y - 4}l960,0 0,${mapWorld.height - POLE_Y + 4} -960,0z`;
    const problems = shapeProblems(band);
    expect(problems.some((p) => p.includes('outside the sphere'))).toBe(true);
    expect(problems.some((p) => p.includes('corner inside'))).toBe(true);
  });
  it('the checks bite: an inverted ring (the whole map but Antarctica) and a too-long pole run are flagged', () => {
    const inverted = `M0,0l960,0 0,${mapWorld.height} -960,0z${AQ_PATH}`;
    expect(shapeProblems(inverted).some((p) => p.includes(`north of ${NORTH_LIMIT_LAT}`))).toBe(true);
    const long = `M${POLE_X0 - 20},${POLE_Y}l${POLE_X1 - POLE_X0 + 40},0 0,-10z`;
    expect(shapeProblems(long).some((p) => p.startsWith('bottom run'))).toBe(true);
  });
});

// ─── M4: the point ──────────────────────────────────────────────────────────────────────────────

describe('PL6-M4: the catalog point is on the continent, and the sign matters', () => {
  it('(-78, 0) is inside the generated AQ outline', () => {
    expect([AQ.lat, AQ.lon]).toEqual([-78, 0]);
    expect(insidePath(AQ_PATH, projectWorld(P, AQ.lat, AQ.lon))).toBe(true);
  });
  it('the dropped minus (78, 0) and the swapped pair (0, -78) are outside it', () => {
    expect(insidePath(AQ_PATH, projectWorld(P, 78, 0))).toBe(false);
    expect(insidePath(AQ_PATH, projectWorld(P, 0, -78))).toBe(false);
  });
});

// ─── M5: the pin row ────────────────────────────────────────────────────────────────────────────

describe('PL6-M5: the AQ pin row', () => {
  it('sits at least 25 units above the bottom edge, so the phone clamp never displaces it', () => {
    const [, y] = projectWorld(P, AQ.lat, AQ.lon);
    expect(y).toBeLessThanOrEqual(mapWorld.height - 25);
    // At 390 px the bottom clamp is 10 px from the edge; the point is further up than that.
    const px = 390 / mapWorld.width;
    expect((mapWorld.height - y) * px).toBeGreaterThan(10);
  });
  it('is keyed territory-AQ, a circle at the catalog point', () => {
    const rows = layoutPins(mapWorld, [visit(4, 'territory', 'AQ'), visit(9, 'territory', 'AQ')]);
    expect(rows.map((r) => `${r.kind}-${r.code}`)).toEqual(['territory-AQ']);
    expect(rows[0].shape).toBe('circle');
    expect([rows[0].anchorX, rows[0].anchorY]).toEqual(projectWorld(P, AQ.lat, AQ.lon));
  });
  it('the rendered Everyone map draws the visited row and a planned hollow pin', () => {
    const visited = render({ view: 'world', visits: [visit(4, 'territory', 'AQ')], facts: [fact(4, 'territory', 'AQ', 'visited')] });
    expect(visited).toContain('data-pin-row="territory-AQ"');
    const planned = render({ view: 'world', facts: [fact(9, 'territory', 'AQ', 'planned', 7, 'Jan 2099')] });
    expect(planned).toContain(`<span data-plan-pin="" data-member="9" data-kind="territory" data-code="AQ" style="border-color:${PIN_PALETTE[1].hex}"`);
  });
});

// ─── M6: fills ──────────────────────────────────────────────────────────────────────────────────

describe('PL6-M6: fills', () => {
  it('AQ alone fills exactly AQ, Everyone and focus', () => {
    expect([...regionFills([visit(9, 'territory', 'AQ')], [4, 9], 'world', null).entries()]).toEqual([['AQ', { visited: 1, step: 1 }]]);
    expect([...regionFills([visit(9, 'territory', 'AQ')], [4, 9], 'world', 9).entries()]).toEqual([['AQ', { visited: 1, step: 'member' }]]);
  });
  it('a country or another territory fills no AQ', () => {
    for (const v of [visit(4, 'country', 'CL'), visit(4, 'country', 'AR'), visit(4, 'territory', 'FK'), visit(4, 'country', 'NZ')]) {
      expect(regionFills([v], [4], 'world', null).has('AQ')).toBe(false);
    }
  });
  it('the ramp counts members on AQ as on any place: 1, 2 and all of 3', () => {
    for (const [ids, step] of [[[4], fillStep(1, 3)], [[4, 9], fillStep(2, 3)], [[4, 9, 12], 3]] as const) {
      expect(regionFills(ids.map((id) => visit(id, 'territory', 'AQ')), [4, 9, 12], 'world', null).get('AQ')).toEqual({ visited: ids.length, step });
    }
  });
  it('focus view fills the focused member\'s AQ in their colour; nobody\'s AQ stays land grey', () => {
    const focus = render({ view: 'world', visits: [visit(9, 'territory', 'AQ')], who: 9, facts: [fact(9, 'territory', 'AQ', 'visited')] });
    expect(focus).toMatch(new RegExp(`<path data-outline="AQ" d="[^"]*" fill="${PIN_PALETTE[1].hex}"`));
    expect(render({ view: 'world' })).toMatch(/<path data-outline="AQ" d="[^"]*" fill="#e5e7eb"/);
  });
  it('focus view keeps the filled AQ pin (owner 2026-12-30) and the hollow planned pin', () => {
    const focus = render({ view: 'world', visits: [visit(9, 'territory', 'AQ')], who: 9, facts: [fact(9, 'territory', 'AQ', 'visited')] });
    expect(focus).toContain('data-pin-row="territory-AQ"');
    expect(mapFill('world', THREE, [visit(9, 'territory', 'AQ')], 9).pinned.map((v) => v.code)).toEqual(['AQ']);
    const planned = render({ view: 'world', who: 9, facts: [fact(9, 'territory', 'AQ', 'planned', 7, 'Jan 2099')] });
    expect(planned).toContain('data-pin-row="territory-AQ"');
    expect(planned).toContain('data-plan-pin="" data-member="9" data-kind="territory" data-code="AQ"');
  });
});

// ─── M7: tooltips ───────────────────────────────────────────────────────────────────────────────

describe('PL6-M7: tips', () => {
  it('the outline tip names Antarctica and lists visited and planned lines', () => {
    const facts = [fact(4, 'territory', 'AQ', 'visited', 31, '2001'), fact(9, 'territory', 'AQ', 'planned', 32, 'Jan 2099')];
    const tips = outlineTips('world', mapWorld, THREE, [visit(4, 'territory', 'AQ')], facts, null);
    expect(tips['outline-AQ'].place).toBe('Antarctica');
    expect(tips['outline-AQ'].lines.map((l) => [l.memberId, l.itemId, l.planned])).toEqual([[4, 31, false], [9, 32, true]]);
    expect(tips['outline-AQ'].plan).toBeUndefined();
  });
  it('an AQ nobody visited or planned offers "Plan a trip" with kind territory, never country', () => {
    expect(outlineTips('world', mapWorld, THREE, [], [], null)['outline-AQ']).toEqual({ place: 'Antarctica', flag: countryFlag('AQ'), lines: [], plan: { kind: 'territory', code: 'AQ' } });
  });
  it('the pin tip is keyed territory-AQ and links the item', () => {
    const facts = [fact(4, 'territory', 'AQ', 'visited', 31, '2001')];
    const rows = layoutPlanPins(mapWorld, [visit(4, 'territory', 'AQ')], travelHollowPins(facts, null));
    const tips = travelPinTips(rows, THREE, facts);
    expect(Object.keys(tips)).toEqual(['territory-AQ']);
    expect(tips['territory-AQ'].place).toBe('Antarctica');
    expect(tips['territory-AQ'].lines.map((l) => l.itemId)).toEqual([31]);
  });
});

// ─── M8, M9: the US view and the labels ─────────────────────────────────────────────────────────

describe('PL6-M8: the US view ignores AQ', () => {
  it('no row, no fill, no tip', () => {
    const v = [visit(4, 'territory', 'AQ')];
    expect(layoutPins(mapUs, v)).toEqual([]);
    expect([...regionFills(v, [4], 'us', null).keys()]).toEqual([]);
    const html = render({ view: 'us', visits: v, facts: [fact(4, 'territory', 'AQ', 'visited')] });
    expect(html).not.toContain('territory-AQ');
    expect(html).not.toContain('data-outline="AQ"');
    expect(Object.keys(outlineTips('us', mapUs, THREE, v, [], null))).not.toContain('outline-AQ');
  });
});

describe('PL6-M9: labels', () => {
  const members: PlaceMember[] = [{ ...ANN, counts: { countries: 3, states: 1, parks: 2, territories: 1, cities: 0 } }];
  it('the World name reads "n of 47 territories", the denominator from the catalog', () => {
    expect(PLACE_TERRITORY_COUNT).toBe(47);
    expect(mapLabel('world', members)).toBe('World map of countries visited. ZQPL6 Ann: 4 of 242 countries.');
    expect(mapLabel('world', [ANN])).toBe('World map of countries visited. ZQPL6 Ann: 0 of 242 countries.');
  });
  it('the US name is byte-identical to before PL6', () => {
    expect(mapLabel('us', members)).toBe('US map of states and national parks visited. ZQPL6 Ann: 1 of 51 states, 2 of 63 parks.');
  });
});

// ─── M10: masked render ─────────────────────────────────────────────────────────────────────────

/** PL3-W1's fixture and normaliser (lib/places/mapCitiesUi.test.ts), restated: a test file cannot import another. */
const W1_MEMBERS: PlaceMember[] = [
  { id: 4, displayName: 'ZQPL3 Alice', pinColor: 'blue', counts: { countries: 1, states: 1, parks: 1, territories: 0, cities: 0 } },
  { id: 9, displayName: 'ZQPL3 Bob', pinColor: 'orange', counts: { countries: 1, states: 0, parks: 0, territories: 0, cities: 0 } },
  { id: 12, displayName: 'ZQPL3 Cleo', pinColor: 'green', counts: { countries: 1, states: 0, parks: 0, territories: 0, cities: 0 } },
];
const W1_VISITS: PlaceVisit[] = [
  { memberId: 4, kind: 'country', code: 'FR', year: null },
  { memberId: 9, kind: 'country', code: 'FR', year: null },
  { memberId: 12, kind: 'country', code: 'JP', year: null },
  { memberId: 4, kind: 'state', code: 'CA', year: null },
  { memberId: 4, kind: 'park', code: 'yose', year: null },
];
const W1_TERRITORY_CODES = [
  'AI', 'AQ', 'AS', 'AW', 'AX', 'BM', 'BQ', 'CK', 'CW', 'CX', 'EH', 'FK', 'FO', 'GF', 'GG', 'GL', 'GP', 'GU', 'HK', 'IM', 'KY', 'MQ',
  'NC', 'NU', 'PF', 'PM', 'PR', 'RE', 'SH', 'SJ', 'TC', 'TW', 'VI', 'WF', 'XK', 'YT',
];
const w1Normalise = (html: string) => html.replace(/<svg data-city-layer=""[^>]*>[\s\S]*?<\/svg>/g, '')
  .replace(/<path data-outline="(?:AG|GD|LC|LI|MT|PW|SC|TO|VC)"[^>]*?(?:\/>|><\/path>)/g, '')
  .replace(new RegExp(`<path data-outline="(?:${W1_TERRITORY_CODES.join('|')})"[^>]*?(?:\\/>|><\\/path>)`, 'g'), '')
  .replace(new RegExp(`, 0 of ${PLACE_TERRITORY_COUNT} territories`, 'g'), '')
  // Owner 2026-12-30: territories count as countries in the label ("of 242 countries"); the fixture has none, so map back.
  .replace(/ of 242 countries/g, ' of 195 countries')
  .replace(/viewBox="0 0 960 \d+"/g, 'viewBox="0 0 960 H"')
  .replace(/(top:clamp\(\d+px, )-?[\d.]+%/g, '$1T%')
  .replace(/(<path data-outline="[A-Z]{2}" d=")[^"]*"/g, '$1"')
  .replace(/(<svg viewBox="[^"]*" aria-hidden="true" class="[^"]*"><path d=")[^"]*"/, '$1"');
/** T10: measured on the tree before PL6's generator change (EVIDENCE.md). */
const T10: Record<string, string> = {
  'world null': '8b7c847770d4e0fd24b56e4ba979730532ddf05e5743aa529fc57359467a9705',
  // Re-pinned 2026-12-30: a focused map draws its member's country pins again (supersedes PL1j).
  'world 9': '37635ba99d911181a545c9572511f13a339d653db1a3692d5e52416c00abd3b0',
};

describe('PL6-M10: the masked World render equals the T10 literals', () => {
  for (const who of [null, 9]) {
    it(`Everyone and focus: world ${who}`, () => {
      const html = renderToStaticMarkup(createElement(PlacesMap, { view: 'world', members: W1_MEMBERS, visits: W1_VISITS, who }));
      expect(W1_TERRITORY_CODES).toEqual(Object.keys(mapWorld.outlines).filter((k) => !PLACE_COUNTRIES.some((c) => c.code === k)).sort());
      expect(sha(w1Normalise(html))).toBe(T10[`world ${who}`]);
    });
  }
});

// ─── M11, M12: weight and server-only ───────────────────────────────────────────────────────────

/** GATES.md T7: before PL6. */
const HEAD = { module: 458970, raw: 588883, gzip: 173198 };

describe('PL6-M11: weight (R13)', () => {
  const html = renderToStaticMarkup(createElement(PlacesMap, { view: 'world', members: [], visits: [] }));
  const moduleBytes = Buffer.byteLength(read('lib/places/mapWorld.ts'));
  it('the module is at most 540000 bytes and at most 55000 larger than before', () => {
    expect(moduleBytes).toBeLessThanOrEqual(540000);
    expect(moduleBytes - HEAD.module).toBeLessThanOrEqual(55000);
  });
  it('the World raw HTML is at most 660000 bytes and at most 62000 larger than before', () => {
    expect(Buffer.byteLength(html)).toBeLessThanOrEqual(660000);
    expect(Buffer.byteLength(html) - HEAD.raw).toBeLessThanOrEqual(62000);
  });
  it('its gzip is at most 200000 bytes and at most 22000 larger than before', () => {
    const gz = gzipSync(html, { level: 9 }).length;
    expect(gz).toBeLessThanOrEqual(200000);
    expect(gz - HEAD.gzip).toBeLessThanOrEqual(22000);
  });
});

describe('PL6-M12: geometry stays server-only', () => {
  it('no client file imports mapWorld', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(p);
      }
    };
    for (const d of ['components', 'app', 'lib']) walk(join(WEB, d));
    const isClient = (src: string) => /^\s*(?:\/\/[^\n]*\n|\s)*['"]use client['"]/.test(src);
    const importsWorld = (src: string) => /places\/mapWorld['"]/.test(src);
    expect(files.filter((f) => { const s = readFileSync(f, 'utf8'); return isClient(s) && importsWorld(s); }).map((f) => relative(WEB, f))).toEqual([]);
    // The scan sees an offender.
    const bad = "'use client';\nimport { mapWorld } from '@/lib/places/mapWorld';";
    expect(isClient(bad) && importsWorld(bad)).toBe(true);
  });
});

// ─── M13 to M15: the header, otherLand, the cities ──────────────────────────────────────────────

describe('PL6-M13: the generated header', () => {
  const header = read('lib/places/mapWorld.ts').split('\n').slice(0, 10).join('\n');
  it('lists AQ among 36 territory outlines and the 11 pin-only territories of PL5', () => {
    expect(header).toContain('// Territory outlines (PL5), 36: AI AQ AS AW AX BM');
    expect(header).toContain('// Territories pin-only (no ring survives MIN_STEP), 11: BL CC JE MF MO MP MS NF PN SX VG.');
  });
  it('no longer says "so pins do not move", and names Antarctica', () => {
    expect(read('lib/places/mapWorld.ts')).not.toContain('so pins do not move');
    expect(header).toContain('Antarctica');
    expect(read('scripts/buildPlacesMap.mjs')).not.toContain('Antarctica is left out');
  });
});

describe('PL6-M14: Antarctica is in one path only', () => {
  it('otherLand is unchanged and its unkeyed list names no Antarctica', () => {
    expect(sha(mapWorld.otherLand ?? '')).toBe(T6.split(' ')[2]);
    const unkeyed = /drawn unkeyed as otherLand: ([^\n]*)\./.exec(read('lib/places/mapWorld.ts'))?.[1] ?? '';
    expect(unkeyed).not.toBe('');
    expect(unkeyed.split(', ')).not.toContain('Antarctica');
    // The other far-south places stay unkeyed otherLand.
    for (const n of ['Fr. S. Antarctic Lands', 'Heard I. and McDonald Is.', 'S. Geo. and the Is.', 'Br. Indian Ocean Ter.']) expect(unkeyed).toContain(n);
    for (const k of ['TF', 'HM', 'GS', 'IO', 'BV']) expect(Object.hasOwn(mapWorld.outlines, k)).toBe(false);
  });
  it('the first sub-path of AQ is in no other outline and not in otherLand', () => {
    const first = `M${AQ_PATH.split('M').filter(Boolean)[0]}`;
    expect((mapWorld.otherLand ?? '').includes(first)).toBe(false);
    for (const [k, d] of Object.entries(mapWorld.outlines)) if (k !== 'AQ') expect(d.includes(first), k).toBe(false);
  });
});

describe('PL6-M15: the city modules are unchanged and hold no Antarctic city', () => {
  it('mapWorldCities.ts and cityList.ts hash to their literals before PL6', () => {
    expect(sha(read('lib/places/mapWorldCities.ts'))).toBe('3e28604d84f3123edf56359ff7f94feaa51baa82fb399d39609e0f625029c527');
    expect(sha(read('lib/places/cityList.ts'))).toBe('35ccd9d29bcc9420522d4eed8bdb87f069a6b237d2b954129e7d995de655288e');
    expect(CITY_LIST_TERRITORY_KEPT).toBe(37);
  });
  it('no city is south of -60 and no list key names AQ', () => {
    const southY = projectWorld(P, -60, 0)[1];
    expect(mapWorldCities.cities.filter((c) => c[2] > southY)).toEqual([]);
    expect(CITY_LIST.filter((c) => c.key.startsWith('t:AQ:') || c.lat < -60)).toEqual([]);
  });
});
