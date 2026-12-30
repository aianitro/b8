// PL1 — the bundled map and the pin layout, pure (PL1-U1 to U7). No database, no browser.
//
// The geometry modules are the generator's output (`scripts/buildPlacesMap.mjs`); these tests read
// them as the page does, parse the path text back into points, and check that every pin the runtime
// projection places from the catalog's lat/lon lands on its place. A latitude/longitude swap, a lost
// minus sign or the wrong projection moves a pin far outside its outline's bounding box and fails here.
//
// d3-geo is a devDependency and may be imported by a test (never by runtime code): U2 also compares
// the hand-written projection with d3's for every catalog point.
//
// The contrast and colour-distance arithmetic in U6 is this file's own, with a self-check, so a
// mistake in the palette module's comment table cannot vouch for itself.
//
// TV1d: PL1-U5 (`pinInitial`) and PL1-U7 (`placeYearProblem`) are removed because the contract functions they tested
// were removed at G1b. `pinInitial` had no reader but its own test since PL1b made the pins colour-only, and
// `placeYearProblem` served only the visit routes that went with the old place model.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { geoAlbersUsa, geoEqualEarth } from 'd3-geo';
import {
  PIN_PALETTE, PLACE_MAP_LAND_FILL, PLACE_MAP_PAGE_BACKGROUND, type PlaceVisit,
} from '@b8/contracts/places';
import { PLACE_COUNTRIES, PLACE_PARKS, PLACE_STATES } from '@b8/contracts/placesCatalog';
import { PLACE_TERRITORIES } from '@b8/contracts/placesTerritories';
import { mapWorld } from './mapWorld';
import { mapUs } from './mapUs';
import { projectUs, projectWorld } from './projection';
import { PIN_PX, PIN_STEP_PX, anchorOf, layoutPins, openParkTipKey, openParkTips, openParks, parkOnUsMap, pinOffsets, rowPosition } from './pins';
import type { PlaceMapGeometry } from './geometry';

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const ROOT = join(WEB, '../..');

/** The absolute points of a path written as `M x,y l dx,dy dx,dy … z`, ring after ring. */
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
/** Inside the box, with half a unit of slack for the generator's rounding to a tenth. */
const inBox = ([x, y]: [number, number], b: Box) => x >= b.x0 - 0.5 && x <= b.x1 + 0.5 && y >= b.y0 - 0.5 && y <= b.y1 + 0.5;
const inView = ([x, y]: [number, number], g: PlaceMapGeometry) => x >= 0 && x <= g.width && y >= 0 && y <= g.height;

/**
 * Countries exempt from the box test, at most 6 (SPEC.md PL1-U2), each with its reason; meant for an
 * outline the antimeridian splits so oddly that its pin falls outside its box. EMPTY today: Russia
 * and Fiji are split at 180° but their boxes span both pieces and hold their pins, so the strict test
 * applies to every country. An entry added here must really fail the box test (checked below).
 */
const ANTIMERIDIAN_EXEMPT: Record<string, string> = {};

describe('places map geometry (PL1-U1, U3)', () => {
  it('PL1-U1: the world map has at least 170 outlines keyed by Countries codes, the US map exactly the 51 States codes; every path parses', () => {
    // PL5: a World outline is keyed by a Countries code or a territory code (placesTerritories.ts), never anything else.
    const countryCodes = new Set([...PLACE_COUNTRIES.map((c) => c.code), ...PLACE_TERRITORIES.map((t) => t.code)]);
    const worldKeys = Object.keys(mapWorld.outlines).filter((k) => PLACE_COUNTRIES.some((c) => c.code === k));
    expect(worldKeys.length).toBeGreaterThanOrEqual(170);
    expect(Object.keys(mapWorld.outlines).filter((k) => !countryCodes.has(k))).toEqual([]);
    expect(Object.keys(mapUs.outlines).sort()).toEqual(PLACE_STATES.map((s) => s.code).sort());
    expect(mapUs.outlines).not.toHaveProperty('PR');
    for (const g of [mapWorld, mapUs]) {
      expect(g.width).toBeGreaterThan(0);
      expect(g.height).toBeGreaterThan(0);
      expect(g.viewBox).toBe(`0 0 ${g.width} ${g.height}`);
      for (const [code, d] of Object.entries(g.outlines)) {
        expect(d.startsWith('M'), code).toBe(true);
        expect(pointsOf(d).length, code).toBeGreaterThanOrEqual(3);
      }
    }
    expect(mapWorld.view).toBe('world');
    expect(mapUs.view).toBe('us');
    // The parser reads relative steps: a unit square comes back with its four corners.
    expect(pointsOf('M1,1l1,0 0,1 -1,0z')).toEqual([[1, 1], [2, 1], [2, 2], [1, 2]]);
  });

  it('PL1-U3: each geometry module and the catalog stay under their byte budgets and hold no URL', () => {
    const size = (f: string) => Buffer.byteLength(readFileSync(f, 'utf8'));
    // Re-pinned 480000 to 540000 by PL6 R13 (2026-12-30): Antarctica's full outline (owner D1).
    expect(size(join(WEB, 'lib/places/mapWorld.ts'))).toBeLessThanOrEqual(540000);
    expect(size(join(WEB, 'lib/places/mapUs.ts'))).toBeLessThanOrEqual(300000);
    for (const f of ['mapWorldCities', 'mapUsCities']) expect(size(join(WEB, `lib/places/${f}.ts`))).toBeLessThanOrEqual(220000);
    expect(size(join(ROOT, 'packages/contracts/placesCatalog.ts'))).toBeLessThanOrEqual(80000);
    for (const f of ['lib/places/mapWorld.ts', 'lib/places/mapUs.ts']) expect(readFileSync(join(WEB, f), 'utf8')).not.toContain('http');
  });
});

describe('pins land on their place (PL1-U2)', () => {
  it('PL1-U2: every state pin lies inside its own outline’s box', () => {
    const outside = PLACE_STATES.filter((s) => {
      const a = anchorOf(mapUs, 'state', s.code);
      return !a || !inBox(a, boxOf(mapUs.outlines[s.code]));
    }).map((s) => s.code);
    expect(outside).toEqual([]);
  });

  it('PL1-U2: every park pin lies inside the box of one of its states; American Samoa and the Virgin Islands get no pin', () => {
    const outside = PLACE_PARKS.filter((p) => !['npsa', 'viis'].includes(p.code)).filter((p) => {
      const a = anchorOf(mapUs, 'park', p.code);
      return !a || !p.states.some((s) => mapUs.outlines[s] && inBox(a, boxOf(mapUs.outlines[s])));
    }).map((p) => p.code);
    expect(outside).toEqual([]);
    expect(anchorOf(mapUs, 'park', 'npsa')).toBeNull();
    expect(anchorOf(mapUs, 'park', 'viis')).toBeNull();
    const far: PlaceVisit[] = [{ memberId: 1, kind: 'park', code: 'npsa', year: null }, { memberId: 1, kind: 'park', code: 'viis', year: null }];
    expect(layoutPins(mapUs, far)).toEqual([]);
    // The world view draws no state or park, and the US view no country.
    expect(layoutPins(mapWorld, [{ memberId: 1, kind: 'state', code: 'CA', year: null }])).toEqual([]);
    expect(layoutPins(mapUs, [{ memberId: 1, kind: 'country', code: 'FR', year: null }])).toEqual([]);
  });

  it('PL1-U2: every country with an outline has its pin inside the outline’s box (≤ 6 documented exemptions); the rest are inside the view', () => {
    expect(Object.keys(ANTIMERIDIAN_EXEMPT).length).toBeLessThanOrEqual(6);
    const outside: string[] = [];
    for (const c of PLACE_COUNTRIES) {
      const a = anchorOf(mapWorld, 'country', c.code);
      expect(a, c.code).not.toBeNull();
      if (!a || !inView(a, mapWorld)) { outside.push(`${c.code} out of view`); continue; }
      const d = mapWorld.outlines[c.code];
      if (d && !ANTIMERIDIAN_EXEMPT[c.code] && !inBox(a, boxOf(d))) outside.push(c.code);
    }
    expect(outside).toEqual([]);
    // Every exemption is needed: its pin really is outside its box.
    for (const code of Object.keys(ANTIMERIDIAN_EXEMPT)) {
      expect(inBox(anchorOf(mapWorld, 'country', code)!, boxOf(mapWorld.outlines[code])), code).toBe(false);
    }
    // The split countries are drawn at both edges, and their pins still pass.
    for (const code of ['RU', 'FJ']) {
      const b = boxOf(mapWorld.outlines[code]);
      expect(b.x1 - b.x0, code).toBeGreaterThan(mapWorld.width * 0.5);
    }
  });

  it('PL1-U2: a swapped latitude and longitude, or a lost minus sign, lands outside the box', () => {
    const ca = PLACE_STATES.find((s) => s.code === 'CA')!;
    const box = boxOf(mapUs.outlines.CA);
    const swapped = projectUs(mapUs.projection, ca.lon, ca.lat);
    expect(swapped === null || !inBox(swapped, box)).toBe(true);
    expect(projectUs(mapUs.projection, ca.lat, -ca.lon)).toBeNull();
    const fr = PLACE_COUNTRIES.find((c) => c.code === 'FR')!;
    expect(inBox(projectWorld(mapWorld.projection, fr.lon, fr.lat), boxOf(mapWorld.outlines.FR))).toBe(false);
  });

  it('PL1-U2: the runtime projection agrees with d3-geo for every catalog point, on the map or off it', () => {
    const world = geoEqualEarth().scale(mapWorld.projection.scale).translate(mapWorld.projection.translate);
    const us = geoAlbersUsa().scale(mapUs.projection.scale).translate(mapUs.projection.translate);
    let worst = 0;
    for (const c of PLACE_COUNTRIES) {
      const a = world([c.lon, c.lat])!;
      const b = projectWorld(mapWorld.projection, c.lat, c.lon);
      worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1]));
    }
    for (const p of [...PLACE_STATES, ...PLACE_PARKS]) {
      const a = us([p.lon, p.lat]);
      const b = projectUs(mapUs.projection, p.lat, p.lon);
      expect(a === null, p.code).toBe(b === null);
      if (a && b) worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1]));
    }
    expect(worst).toBeLessThan(1e-6);
  });
});

describe('side by side (PL1-U4)', () => {
  it('PL1-U4: k members at one place give k offsets summing to 0, increasing in member-id order, at least a pin apart', () => {
    for (let k = 1; k <= 8; k++) {
      const ids = Array.from({ length: k }, (_, i) => 100 - i * 7); // deliberately descending
      const row = pinOffsets(ids, PIN_STEP_PX);
      expect(row.map((r) => r.memberId)).toEqual([...ids].sort((a, b) => a - b));
      expect(Math.abs(row.reduce((s, r) => s + r.offset, 0))).toBeLessThan(1e-9);
      // A pin is PIN_PX wide with a 2 px white ring on each side: the step leaves the rings apart.
      for (let i = 1; i < row.length; i++) expect(row[i].offset - row[i - 1].offset).toBeGreaterThanOrEqual(PIN_PX + 4);
      if (k === 1) expect(row[0].offset).toBe(0);
    }
  });

  it('PL1-U4: the layout orders a row by member id, not by name or the order visits arrive in, and keeps it on the map', () => {
    const visits: PlaceVisit[] = [3, 1, 2].map((memberId) => ({ memberId, kind: 'country', code: 'FR', year: null }));
    const rows = layoutPins(mapWorld, visits);
    expect(rows).toHaveLength(1);
    expect(rows[0].pins.map((p) => p.memberId)).toEqual([1, 2, 3]);
    const xs = rows[0].pins.map((p) => p.offset);
    expect(xs[1] - xs[0]).toBeCloseTo(xs[2] - xs[1], 9);
    expect(xs[1] - xs[0]).toBe(PIN_STEP_PX);
    // The row is placed at its anchor, as a share of the map box, its centre kept half a row from
    // each edge: eight members at Tonga, near the right edge, still draw inside the map, in order.
    const fr = rowPosition(mapWorld, rows[0]);
    expect(fr.left).toMatch(/^clamp\(\d+(\.\d+)?px, \d+(\.\d{1,2})?%, calc\(100% - \d+(\.\d+)?px\)\)$/);
    expect(Number(/, ([\d.]+)%/.exec(fr.left)![1])).toBeCloseTo((rows[0].anchorX / mapWorld.width) * 100, 1);
    const tonga = layoutPins(mapWorld, Array.from({ length: 8 }, (_, i) => ({ memberId: 8 - i, kind: 'country' as const, code: 'TO', year: null })));
    expect(tonga[0].pins.map((p) => p.memberId)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const half = (7 * PIN_STEP_PX + PIN_PX) / 2;
    expect(rowPosition(mapWorld, tonga[0]).left).toContain(`calc(100% - ${half + 2}px)`);
  });

  it('PL1-U4: two different places never share an anchor', () => {
    for (const [geo, visits] of [
      [mapWorld, PLACE_COUNTRIES.map((c) => ({ memberId: 1, kind: 'country' as const, code: c.code, year: null }))],
      [mapUs, [...PLACE_STATES.map((s) => ({ memberId: 1, kind: 'state' as const, code: s.code, year: null })),
        ...PLACE_PARKS.map((p) => ({ memberId: 1, kind: 'park' as const, code: p.code, year: null }))]],
    ] as const) {
      const rows = layoutPins(geo, visits);
      const anchors = new Set(rows.map((p) => `${p.anchorX.toFixed(2)},${p.anchorY.toFixed(2)}`));
      expect(anchors.size).toBe(rows.length);
    }
  });
});

describe('palette (PL1-U6; U5 and U7 removed in TV1d)', () => {
  // WCAG 2 relative luminance and contrast; CIE76 in Lab under D65. This file's own arithmetic.
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = (hex: string) => { const [r, g, b] = rgb(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const lab = (hex: string) => {
    const [r, g, b] = rgb(hex).map(lin);
    const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
    const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
    const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
  };
  const dE = (a: string, b: string) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

  it('PL1-U6: every fill has 3:1 on the land and the page, every ink 4.5:1 on its fill, every pair ΔE76 ≥ 20', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 6);
    expect(dE('#2563eb', '#2563eb')).toBe(0);
    expect(PLACE_MAP_LAND_FILL).toBe('#e5e7eb');
    expect(PLACE_MAP_PAGE_BACKGROUND).toBe('#ffffff');
    expect(new Set(PIN_PALETTE.map((p) => p.key)).size).toBe(8);
    expect(new Set(PIN_PALETTE.map((p) => p.hex.toLowerCase())).size).toBe(8);
    for (const p of PIN_PALETTE) {
      expect(contrast(p.hex, PLACE_MAP_LAND_FILL), p.key).toBeGreaterThanOrEqual(3);
      expect(contrast(p.hex, PLACE_MAP_PAGE_BACKGROUND), p.key).toBeGreaterThanOrEqual(3);
      expect(contrast(p.ink, p.hex), p.key).toBeGreaterThanOrEqual(4.5);
    }
    for (let i = 0; i < PIN_PALETTE.length; i++) {
      for (let j = i + 1; j < PIN_PALETTE.length; j++) {
        expect(dE(PIN_PALETTE[i].hex, PIN_PALETTE[j].hex), `${PIN_PALETTE[i].key}/${PIN_PALETTE[j].key}`).toBeGreaterThanOrEqual(20);
      }
    }
  });
});

describe('open parks (owner 2026-12-29: show the national parks nobody has been to on the US map)', () => {
  const onMap = PLACE_PARKS.filter((p) => parkOnUsMap(p.code)).map((p) => p.code);
  it('lists every on-map park no drawn row covers, in catalog order, at its anchor; the World view lists none', () => {
    const all = openParks(mapUs, [], new Set([4]));
    expect(all.map((p) => p.code)).toEqual(onMap);
    expect([all[0].anchorX, all[0].anchorY]).toEqual(anchorOf(mapUs, 'park', all[0].code));
    expect(openParks(mapWorld, [], new Set([4]))).toEqual([]);
  });
  it('leaves out a park a known member went to or planned, but not one whose only member is unknown', () => {
    const rows = [
      { kind: 'park' as const, code: 'yose', pins: [{ memberId: 4 }] },
      { kind: 'park' as const, code: 'zion', pins: [{ memberId: 99 }] },
      { kind: 'state' as const, code: 'CA', pins: [{ memberId: 4 }] },
    ];
    const codes = openParks(mapUs, rows, new Set([4])).map((p) => p.code);
    expect(codes).not.toContain('yose');
    expect(codes).toContain('zion');
    expect(codes).toHaveLength(onMap.length - 1);
  });
  it('tips each open park with its "NP" name and a Plan a trip for that park, keyed apart from pin rows', () => {
    const tips = openParkTips([{ code: 'yose' }]);
    expect(Object.keys(tips)).toEqual([openParkTipKey('yose')]);
    expect(openParkTipKey('yose')).not.toBe('park-yose');
    expect(tips[openParkTipKey('yose')]).toEqual({ place: 'Yosemite NP', lines: [], plan: { kind: 'park', code: 'yose' } });
  });
});
