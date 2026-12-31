// PL5-M1 to PL5-M16 (plan/tasks/PL5-travel-territories/SPEC.md "Named test cases", R4 to R9, R14): the World map's
// territories. Pure and offline: the committed generated modules (never a fresh generation), the fill, pin and tooltip
// modules, and server renders of `PlacesMap`. No database, no request, no clock.
//
// WHAT IS PINNED TO THE TREE BEFORE PL5 (`5b41e1c`). The 194 country outlines other than Norway's, through the T6
// fingerprint (G1-A1 records it; Norway is the one outline the owner chose to change, A1a), the frame, and the outline boxes
// of the three parents the carves cut (France, the Netherlands, Norway), measured on that tree and written here as literals.
//
// FABRICATED: members "ZQPL5 Ann", "ZQPL5 Bob", "ZQPL5 Cy"; item ids are small integers; labels are far-off years.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PIN_PALETTE, type PlaceKind, type PlaceMember, type PlaceVisit } from '@b8/contracts/places';
import { PLACE_COUNTRIES } from '@b8/contracts/placesCatalog';
import { PLACE_TERRITORIES } from '@b8/contracts/placesTerritories';
import type { TravelMapCityFact, TravelMapFact } from '@b8/contracts/travel';
import PlacesMap from '@/components/PlacesMap';
import { pinnedVisits, travelHollowPins, travelPinTips, travelVisits } from '@/lib/travel/travelMap';
import { mapWorld } from './mapWorld';
import { mapUs } from './mapUs';
import { projectWorld } from './projection';
import { FILL_RAMP, LEGEND_PREFIX, fillStep, legendFor, mapFill, regionFills } from './fill';
import { layoutPins, mapLabel, openParks } from './pins';
import { layoutPlanPins } from './planPins';
import { outlineTips } from './outlineTips';
import { countryFlag } from './flag';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

// ─── Fixtures ───────────────────────────────────────────────────────────────────────────────────

const counts = { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 };
const ANN: PlaceMember = { id: 4, displayName: 'ZQPL5 Ann', pinColor: 'blue', counts };
const BOB: PlaceMember = { id: 9, displayName: 'ZQPL5 Bob', pinColor: 'orange', counts };
const CY: PlaceMember = { id: 12, displayName: 'ZQPL5 Cy', pinColor: 'green', counts };
const THREE = [ANN, BOB, CY];
const visit = (memberId: number, kind: PlaceKind, code: string): PlaceVisit => ({ memberId, kind, code, year: null });
const fact = (memberId: number, kind: PlaceKind, code: string, status: 'visited' | 'planned', itemId = 1, label: string | null = '2001'): TravelMapFact =>
  ({ memberId, kind, code, status, itemId, label });
const render = (props: { view: 'world' | 'us'; members?: PlaceMember[]; visits?: PlaceVisit[]; who?: number | null; facts?: TravelMapFact[] }) =>
  renderToStaticMarkup(createElement(PlacesMap, { members: THREE, visits: [], ...props }));

const TERRITORY_CODES = PLACE_TERRITORIES.map((t) => t.code);
const COUNTRY_CODES = new Set(PLACE_COUNTRIES.map((c) => c.code));
const OUTLINED = TERRITORY_CODES.filter((c) => Object.hasOwn(mapWorld.outlines, c));
const PIN_ONLY = TERRITORY_CODES.filter((c) => !Object.hasOwn(mapWorld.outlines, c));
const territory = (code: string) => PLACE_TERRITORIES.find((t) => t.code === code)!;

/** The [x0, y0, x1, y1] box, in map units, of a generated path (absolute `M`, relative `l` steps, `z`). */
function pathBox(d: string): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const sub of d.split('M').filter(Boolean)) {
    const [head, rest = ''] = sub.split('l');
    let [x, y] = head.split(',').map(Number);
    const take = () => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
    take();
    for (const step of rest.replace(/z$/, '').split(' ').filter(Boolean)) {
      const [dx, dy] = step.split(',').map(Number);
      x += dx; y += dy; take();
    }
  }
  return [x0, y0, x1, y1];
}
/** Every first sub-path (`M…z`) of a path. */
const subPaths = (d: string) => d.split('M').filter(Boolean).map((s) => `M${s}`);
const inBox = ([x, y]: [number, number], [x0, y0, x1, y1]: number[], slack: number) =>
  x >= x0 - slack && x <= x1 + slack && y >= y0 - slack && y <= y1 + slack;
/** The map-unit box of a [lon, lat] box, sampled along its edges (Equal Earth bends meridians). */
function projectedBox([lon0, lat0, lon1, lat1]: number[]): number[] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 20; i++) {
    const lon = lon0 + ((lon1 - lon0) * i) / 20, lat = lat0 + ((lat1 - lat0) * i) / 20;
    pts.push(projectWorld(mapWorld.projection, lat0, lon), projectWorld(mapWorld.projection, lat1, lon),
      projectWorld(mapWorld.projection, lat, lon0), projectWorld(mapWorld.projection, lat, lon1));
  }
  return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
}

// ─── M1: country outlines, frame, otherLand ─────────────────────────────────────────────────────

describe('PL5-M1: the country outlines and the frame are the ones before PL5', () => {
  it('the 194 outlines other than Norway hash to the fingerprint of the tree before PL5 (G1-A1)', () => {
    const o = PLACE_COUNTRIES.filter((c) => c.code !== 'NO').filter((c) => mapWorld.outlines[c.code])
      .map((c) => `${c.code}=${mapWorld.outlines[c.code]}`).join('\n');
    expect(`${PLACE_COUNTRIES.length} ${sha(o)}`).toBe('195 9b1a8fd84f831cdd29334118a43d19c4f9eb96872705118eda16fa024a909d52');
  });
  // PL6 (2026-12-30): Antarctica made the frame taller and only taller; width, scale and translate stay byte-identical.
  it('the frame is byte-identical: width, height, viewBox, scale and translate', () => {
    expect(mapWorld.width).toBe(960);
    expect(mapWorld.height).toBe(499);
    expect(mapWorld.viewBox).toBe('0 0 960 499');
    expect(mapWorld.projection).toEqual({ scale: 171.688022, translate: [480, 248.126431] });
  });
  it('the unkeyed land is exactly the land the exclusions name', () => {
    const header = read('lib/places/mapWorld.ts').split('\n').slice(0, 10).join('\n');
    expect(header).toContain('drawn unkeyed as otherLand: Br. Indian Ocean Ter., Fr. S. Antarctic Lands, Heard I. and McDonald Is., N. Cyprus, S. Geo. and the Is., Siachen Glacier, Somaliland.');
    // France, the Netherlands and Norway no longer leave any piece in otherLand: their far pieces are territories now.
    const detached = /pieces lying outside their country's 1:110m extent, of: ([^\n]*)\./.exec(header)?.[1].split(', ') ?? [];
    for (const parent of ['France', 'Netherlands', 'Norway']) expect(detached).not.toContain(parent);
    expect(detached).toContain('Denmark');
  });
});

// ─── M2: the outline set ────────────────────────────────────────────────────────────────────────

describe('PL5-M2: the territory outline set', () => {
  const REQUIRED = ['GL', 'TW', 'PR', 'NC', 'PF', 'FK', 'EH', 'XK', 'GF', 'RE', 'GU', 'CW', 'AW', 'HK', 'BM', 'FO', 'SJ']; // MO is pin-only (A1c)
  it('has the seventeen required outlines', () => {
    for (const c of REQUIRED) expect(mapWorld.outlines[c], c).toBeTruthy();
  });
  it('has at most 20 pin-only territories, and the header lists exactly them', () => {
    expect(PIN_ONLY.length).toBeLessThanOrEqual(20);
    expect(read('lib/places/mapWorld.ts')).toContain(`Territories pin-only (no ring survives MIN_STEP), ${PIN_ONLY.length}: ${[...PIN_ONLY].sort().join(' ')}.`);
    expect(read('lib/places/mapWorld.ts')).toContain(`Territory outlines (PL5), ${OUTLINED.length}: ${[...OUTLINED].sort().join(' ')}.`);
    expect(PIN_ONLY).toContain('MO');
  });
  it('keys only countries and territories: no exclusion is keyed', () => {
    const territoryCodes = new Set(TERRITORY_CODES);
    expect(Object.keys(mapWorld.outlines).filter((k) => !COUNTRY_CODES.has(k) && !territoryCodes.has(k))).toEqual([]);
    // PL6: 'AQ' left this list; Antarctica is a keyed territory outline now.
    for (const absent of ['TF', 'HM', 'GS', 'IO', 'GI', 'TK', 'BV', 'CP', 'SO-', 'NCY']) expect(mapWorld.outlines).not.toHaveProperty(absent);
  });
  it('no territory outline is an empty path', () => {
    for (const c of OUTLINED) expect(mapWorld.outlines[c]).toMatch(/^M[-.0-9]+,[-.0-9]+l/);
  });
  it('every first sub-path of a territory is absent from otherLand, from every country and from every other territory', () => {
    const otherLand = mapWorld.otherLand ?? '';
    for (const c of OUTLINED) {
      const first = subPaths(mapWorld.outlines[c])[0];
      expect(otherLand.includes(first), `${c} in otherLand`).toBe(false);
      for (const [k, d] of Object.entries(mapWorld.outlines)) if (k !== c) expect(d.includes(first), `${c} in ${k}`).toBe(false);
    }
  });
});

// ─── M3: the catalog points ─────────────────────────────────────────────────────────────────────

/**
 * Outlined territories whose catalog point lies off the drawn outline's box, each with the reason: the island of the main
 * settlement is smaller than MIN_STEP at this scale and vanished, while another island of the same code survived. The
 * point is right (--verify finds it on the 1:10m outline); the map draws the other island. A territory that stops being
 * off its box fails the test, so the list cannot go stale.
 */
const POINT_OFF_DRAWN_PIECE: Record<string, { reason: string; maxUnits: number }> = {
  SH: { reason: 'St. Helena island vanished under MIN_STEP; the drawn piece is Ascension Island', maxUnits: 40 },
  TC: { reason: 'Grand Turk vanished under MIN_STEP; the drawn pieces are the Caicos Islands', maxUnits: 2 },
  WF: { reason: 'Wallis vanished under MIN_STEP; the drawn piece is Futuna', maxUnits: 5 },
};

describe('PL5-M3: every territory point is on its territory, and a swapped point is not', () => {
  for (const t of PLACE_TERRITORIES) {
    it(`${t.code} projects inside the frame and onto its own place`, () => {
      const p = projectWorld(mapWorld.projection, t.lat, t.lon);
      expect(p[0] >= 0 && p[0] <= mapWorld.width && p[1] >= 0 && p[1] <= mapWorld.height).toBe(true);
      const d = mapWorld.outlines[t.code];
      // A pin-only territory has no piece on the map at all (it vanished under MIN_STEP), so its point is checked by
      // --verify against the 1:10m outline; here it must at least not sit on a country of the map.
      if (d === undefined) return;
      const box = pathBox(d);
      const off = POINT_OFF_DRAWN_PIECE[t.code];
      expect(inBox(p, box, 0.5), off?.reason).toBe(off === undefined);
      if (off !== undefined) expect(inBox(p, box, off.maxUnits), off.reason).toBe(true);
      // Swapped: a latitude beyond 90 is no point at all; otherwise it must land outside the outline's box.
      if (Math.abs(t.lon) <= 90) expect(inBox(projectWorld(mapWorld.projection, t.lon, t.lat), box, 0.5)).toBe(false);
    });
  }
  it('Papeete is in the South Pacific; its swap is not', () => {
    const pf = territory('PF');
    const [x, y] = projectWorld(mapWorld.projection, pf.lat, pf.lon);
    expect(x).toBeLessThan(120);
    expect(y).toBeGreaterThan(mapWorld.projection.translate[1]);
    expect(Math.abs(pf.lon)).toBeGreaterThan(90); // as a latitude the swap is impossible
  });
});

// ─── M4: the carves ─────────────────────────────────────────────────────────────────────────────

describe('PL5-M4: the carved territories', () => {
  const CARVES: Record<string, number[][]> = {
    BQ: [[-69.2, 11.9, -67.9, 12.5], [-63.4, 17.2, -62.8, 17.7]], CX: [[105.0, -11.0, 106.5, -10.0]], CC: [[96.0, -13.0, 97.5, -11.5]],
    GF: [[-55, 1, -51, 6.5]], GP: [[-62.0, 15.7, -60.9, 16.6]], MQ: [[-61.3, 14.3, -60.7, 14.95]], YT: [[44.9, -13.1, 45.4, -12.5]],
    RE: [[55.0, -21.5, 56.0, -20.7]], SJ: [[9, 74, 35, 81], [-10, 70.5, -7, 71.5]],
  };
  it('the generator carries exactly these boxes', () => {
    const src = read('scripts/buildPlacesMap.mjs');
    for (const [code, boxes] of Object.entries(CARVES)) {
      const line = src.split('\n').find((l) => l.trimStart().startsWith(`${code}: { from:`)) ?? '';
      const text = /boxes: (\[\[.*?\]\]) \}/.exec(line)?.[1] ?? 'null';
      expect(JSON.parse(text), code).toEqual(boxes);
    }
  });
  for (const [code, boxes] of Object.entries(CARVES)) {
    it(`${code}: every sub-path lies inside one of its carve boxes`, () => {
      const d = mapWorld.outlines[code];
      if (d === undefined) { expect(PIN_ONLY).toContain(code); return; }
      const projected = boxes.map(projectedBox);
      for (const sub of subPaths(d)) {
        const b = pathBox(sub);
        expect(projected.some((pb) => inBox([b[0], b[1]], pb, 0.05) && inBox([b[2], b[3]], pb, 0.05)), `${code} ${sub.slice(0, 20)}`).toBe(true);
      }
    });
  }
  it('the parents are not larger than before PL5, and Norway now ends at the mainland', () => {
    const HEAD: Record<string, number[]> = {
      FR: [469.82, 83.6, 501.56, 110.77], NL: [487.05, 77.27, 494.93, 84.45], NO: [489.24, 26.5, 534.4, 65.94],
    };
    for (const [code, head] of Object.entries(HEAD)) {
      const b = pathBox(mapWorld.outlines[code]);
      expect(b[0] >= head[0] - 0.005 && b[1] >= head[1] - 0.005 && b[2] <= head[2] + 0.005 && b[3] <= head[3] + 0.005, code).toBe(true);
    }
    // Svalbard (78 N) is gone from Norway; the mainland's North Cape (about 71 N) is kept.
    const no = pathBox(mapWorld.outlines.NO);
    expect(no[1]).toBeGreaterThan(projectWorld(mapWorld.projection, 74, 20)[1]);
    expect(no[1]).toBeLessThan(projectWorld(mapWorld.projection, 70.5, 25)[1]);
  });
});

// ─── M5: the US view ignores territories ────────────────────────────────────────────────────────

describe('PL5-M5: the US view ignores territories', () => {
  const visits = [visit(4, 'territory', 'PR'), visit(4, 'territory', 'GU'), visit(4, 'territory', 'AS')];
  it('layoutPins draws no row', () => {
    expect(layoutPins(mapUs, visits)).toEqual([]);
  });
  it('regionFills holds no territory code', () => {
    expect([...regionFills(visits, [4], 'us', null).keys()]).toEqual([]);
    expect([...regionFills(visits, [4], 'us', 4).keys()]).toEqual([]);
  });
  it('the rendered US map has no territory row, even in focus view', () => {
    for (const who of [null, 4]) {
      const html = render({ view: 'us', visits, who, facts: visits.map((v) => fact(v.memberId, v.kind, v.code, 'visited')) });
      expect(html).not.toContain('territory-');
    }
  });
});

// ─── M6: fills ──────────────────────────────────────────────────────────────────────────────────

describe('PL5-M6: fills', () => {
  const FRENCH = ['GF', 'RE', 'GP', 'MQ', 'YT', 'BQ', 'SJ', 'PF', 'NC', 'WF', 'BL', 'MF', 'PM'];
  it('France alone fills FR and none of its (or any) territory, Everyone and focus', () => {
    for (const who of [null, 4]) {
      const fills = regionFills([visit(4, 'country', 'FR')], [4, 9], 'world', who);
      expect([...fills.keys()]).toEqual(['FR']);
      for (const c of FRENCH) expect(fills.has(c)).toBe(false);
    }
  });
  for (const code of TERRITORY_CODES) {
    it(`${code} alone fills exactly ${code} and no country`, () => {
      const fills = regionFills([visit(9, 'territory', code)], [4, 9], 'world', null);
      expect([...fills.keys()]).toEqual([code]);
      expect(fills.get(code)).toEqual({ visited: 1, step: 1 });
    });
  }
  it('Greenland leaves Denmark unfilled; Hong Kong leaves China unfilled', () => {
    expect(regionFills([visit(4, 'territory', 'GL')], [4], 'world', null).has('DK')).toBe(false);
    expect(regionFills([visit(4, 'territory', 'HK')], [4], 'world', null).has('CN')).toBe(false);
  });
  it('the ramp counts members per territory as for a country: 1, 2 and all of 3', () => {
    const fills = regionFills([
      visit(4, 'territory', 'PF'), visit(4, 'territory', 'CW'), visit(9, 'territory', 'CW'),
      visit(4, 'territory', 'GL'), visit(9, 'territory', 'GL'), visit(12, 'territory', 'GL'), visit(12, 'territory', 'GL'),
    ], [4, 9, 12], 'world', null);
    expect(fills.get('PF')).toEqual({ visited: 1, step: fillStep(1, 3) });
    expect(fills.get('CW')).toEqual({ visited: 2, step: fillStep(2, 3) });
    expect(fills.get('GL')).toEqual({ visited: 3, step: 3 });
  });
  it('focus view fills only the focused member\'s territories in their colour', () => {
    const fills = regionFills([visit(4, 'territory', 'PF'), visit(9, 'territory', 'CW')], [4, 9], 'world', 9);
    expect([...fills.entries()]).toEqual([['CW', { visited: 1, step: 'member' }]]);
    const html = render({ view: 'world', visits: [visit(4, 'territory', 'PF'), visit(9, 'territory', 'CW')], who: 9 });
    expect(html).toMatch(new RegExp(`<path data-outline="CW" d="[^"]*" fill="${PIN_PALETTE[1].hex}"`));
    expect(html).toMatch(/<path data-outline="PF" d="[^"]*" fill="#e5e7eb"/);
  });
  it('the rendered Everyone map paints a visited territory with the ramp class', () => {
    const html = render({ view: 'world', members: [ANN], visits: [visit(4, 'territory', 'PF')] });
    expect(html).toMatch(new RegExp(`<path data-outline="PF" d="[^"]*" stroke="#ffffff" stroke-width="0.5" data-visited="1" data-fill-step="3" class="${FILL_RAMP[2].fillClass}"`));
    expect(html).toMatch(/<path data-outline="FR" d="[^"]*" fill="#e5e7eb"[^>]*data-visited="0"/);
  });
});

// ─── M7, M8: pins ───────────────────────────────────────────────────────────────────────────────

describe('PL5-M7: pin rows for visited and planned territories', () => {
  it('a visited territory row is keyed territory-<code>, a circle at the catalog point, after the countries', () => {
    const rows = layoutPins(mapWorld, [visit(9, 'territory', 'PF'), visit(4, 'territory', 'PF'), visit(4, 'country', 'FR')]);
    expect(rows.map((r) => `${r.kind}-${r.code}`)).toEqual(['country-FR', 'territory-PF']);
    const pf = rows[1];
    expect(pf.shape).toBe('circle');
    expect(pf.pins.map((p) => p.memberId)).toEqual([4, 9]);
    const [x, y] = projectWorld(mapWorld.projection, territory('PF').lat, territory('PF').lon);
    expect([pf.anchorX, pf.anchorY]).toEqual([x, y]);
  });
  it('a planned territory draws a hollow pin, in Everyone and focus view, with the member colour', () => {
    const facts = [fact(9, 'territory', 'NC', 'planned', 7, 'Mar 2099')];
    for (const who of [null, 9]) {
      const html = render({ view: 'world', visits: [], who, facts });
      expect(html).toContain(`<span data-plan-pin="" data-member="9" data-kind="territory" data-code="NC" style="border-color:${PIN_PALETTE[1].hex}"`);
      expect(html).toContain('data-pin-row="territory-NC"');
    }
  });
  it('a visited territory\'s filled pin carries the member colour', () => {
    const html = render({ view: 'world', visits: [visit(12, 'territory', 'GL')], facts: [fact(12, 'territory', 'GL', 'visited')] });
    expect(html).toContain(`<span data-pin="" data-member="12" data-kind="territory" data-code="GL" data-fill="${PIN_PALETTE[2].hex}"`);
  });
  it('Montserrat and Mississippi, New Caledonia and North Carolina are four rows, never two', () => {
    const v = [visit(4, 'territory', 'MS'), visit(4, 'territory', 'NC'), visit(4, 'state', 'MS'), visit(4, 'state', 'NC')];
    expect(layoutPlanPins(mapWorld, v, []).map((r) => `${r.kind}-${r.code}`)).toEqual(['territory-MS', 'territory-NC']);
    expect(layoutPlanPins(mapUs, v, []).map((r) => `${r.kind}-${r.code}`)).toEqual(['state-MS', 'state-NC']);
  });
  it('tiny neighbours keep a row each: Sint Maarten, St. Martin, Anguilla and the two Virgin Islands', () => {
    const codes = ['SX', 'MF', 'AI', 'VG', 'VI'];
    const rows = layoutPins(mapWorld, codes.map((c) => visit(4, 'territory', c)));
    expect(rows.map((r) => r.code).sort()).toEqual([...codes].sort());
    expect(new Set(rows.map((r) => `${r.anchorX},${r.anchorY}`)).size).toBe(codes.length);
  });
});

describe('PL5-M8: a pin-only territory is never invisible; an outlined one has no filled pin in focus view', () => {
  for (const code of PIN_ONLY) {
    it(`${code} (pin-only) draws its filled pin in focus view`, () => {
      const html = render({ view: 'world', visits: [visit(9, 'territory', code)], who: 9, facts: [fact(9, 'territory', code, 'visited')] });
      expect(html).toContain(`data-pin-row="territory-${code}"`);
      expect(html).toContain(`<span data-pin="" data-member="9" data-kind="territory" data-code="${code}"`);
    });
  }
  it('Greenland (outlined) in focus view: filled outline, no filled pin', () => {
    const html = render({ view: 'world', visits: [visit(9, 'territory', 'GL')], who: 9, facts: [fact(9, 'territory', 'GL', 'visited')] });
    expect(html).not.toContain('data-pin-row="territory-GL"');
    expect(html).toMatch(new RegExp(`<path data-outline="GL" d="[^"]*" fill="${PIN_PALETTE[1].hex}"`));
  });
  it('mapFill without the outlines argument counts every territory as pin-only (never invisible)', () => {
    const fill = mapFill('world', THREE, [visit(9, 'territory', 'GL')], 9);
    expect(fill.pinned.map((v) => v.code)).toEqual(['GL']);
    expect(mapFill('world', THREE, [visit(9, 'territory', 'GL')], 9, mapWorld.outlines).pinned).toEqual([]);
  });
});

// G3 B1 (REVIEW-1, A3): a pin-only territory known only through a city. Its fact is pinless (PL4: the city carries the
// pin), but a pin-only territory has no outline to shade and the city's own row is hidden below the first city zoom
// (CITY_PIN_ROW_GATE), so without its own row it would draw nothing at the default zoom. R7: it ALWAYS draws its pin.
// An outlined territory keeps the PL4 rule (its outline is shaded; no region pin), as do countries and states.
describe('PL5-M8b: a pin-only territory supported only by a city keeps its pin row at every zoom (G3 B1)', () => {
  const city = (over: Partial<TravelMapCityFact>): TravelMapCityFact => ({
    memberId: 9, name: 'Zqtown', parentKind: 'territory', code: 'MO', lat: territory('MO').lat, lon: territory('MO').lon,
    status: 'visited', itemId: 1, label: '2001', ...over,
  });
  const pinlessFact = (code: string, status: 'visited' | 'planned'): TravelMapFact => ({ ...fact(9, 'territory', code, status), pinless: true });
  const renderCity = (facts: TravelMapFact[], cityFacts: TravelMapCityFact[], who: number | null) =>
    renderToStaticMarkup(createElement(PlacesMap, {
      view: 'world', members: THREE, visits: travelVisits(facts), who, facts, cityFacts,
    }));
  /** The opening tag of the row keyed `key`, or undefined when the map has no such row. */
  const rowTag = (html: string, key: string) => html.match(new RegExp(`<span[^>]*data-pin-row="${key}"[^>]*>`))?.[0];
  // Any `data-city-level` variant in a row's class is the city gate (the markup escapes its quotes and ampersand).
  const GATE = 'data-city-level';

  for (const who of [null, 9] as const) {
    it(`Macao visited through a city only: a filled territory-MO row with no city gate (${who === null ? 'Everyone' : 'focus'} view)`, () => {
      const html = renderCity([pinlessFact('MO', 'visited')], [city({})], who);
      const row = rowTag(html, 'territory-MO');
      expect(row).toBeDefined();
      expect(row).not.toContain(GATE);
      expect(row).not.toContain('data-city-row');
      expect(html).toContain('<span data-pin="" data-member="9" data-kind="territory" data-code="MO"');
      expect(html).not.toContain('data-plan-pin="" data-member="9" data-kind="territory" data-code="MO"');
      // The city keeps its own row, gated to the city zooms as PL4 drew it.
      const cityRow = html.match(/<span[^>]*data-city-row=""[^>]*>/)?.[0];
      expect(cityRow).toBeDefined();
      expect(cityRow).toContain(GATE);
    });
    it(`Macao planned through a city only: a hollow territory-MO row with no city gate (${who === null ? 'Everyone' : 'focus'} view)`, () => {
      const html = renderCity([pinlessFact('MO', 'planned')], [city({ status: 'planned', label: null })], who);
      const row = rowTag(html, 'territory-MO');
      expect(row).toBeDefined();
      expect(row).not.toContain(GATE);
      expect(html).toContain('<span data-plan-pin="" data-member="9" data-kind="territory" data-code="MO"');
      expect(html).not.toContain('<span data-pin="" data-member="9" data-kind="territory" data-code="MO"');
    });
  }
  it('every pin-only territory keeps its row in focus view when its only fact is pinless', () => {
    for (const code of PIN_ONLY) {
      const t = territory(code);
      const html = renderCity([pinlessFact(code, 'visited')], [city({ code, lat: t.lat, lon: t.lon })], 9);
      expect(rowTag(html, `territory-${code}`), code).toBeDefined();
    }
  });
  it('visited and planned by the same member through cities: the filled pin alone, as for any place', () => {
    const facts = [pinlessFact('MO', 'visited'), { ...pinlessFact('MO', 'planned'), itemId: 2 }];
    expect(travelHollowPins(facts, null, mapWorld.outlines)).toEqual([]);
    const html = renderCity(facts, [city({})], null);
    expect(html).toContain('<span data-pin="" data-member="9" data-kind="territory" data-code="MO"');
    expect(html).not.toContain('data-plan-pin="" data-member="9" data-kind="territory" data-code="MO"');
  });
  it('an outlined territory (French Polynesia) with a pinless fact still draws no region pin, filled or hollow', () => {
    const pf = territory('PF');
    for (const who of [null, 9] as const) {
      for (const status of ['visited', 'planned'] as const) {
        const html = renderCity([pinlessFact('PF', status)], [city({ code: 'PF', lat: pf.lat, lon: pf.lon, status })], who);
        expect(rowTag(html, 'territory-PF'), `${status} ${who}`).toBeUndefined();
      }
    }
  });
  it('the US view still draws no territory pin, though no territory has a US outline', () => {
    const facts = [pinlessFact('MO', 'visited'), { ...pinlessFact('MP', 'planned'), itemId: 2 }];
    const html = renderToStaticMarkup(createElement(PlacesMap, {
      view: 'us', members: THREE, visits: travelVisits(facts), who: null, facts, cityFacts: [city({})],
    }));
    expect(html).not.toContain('data-pin-row="territory-');
    expect(html).not.toContain('data-kind="territory"');
  });
  it('the pure rules: only with the outlines handed in, and only for a territory without an outline', () => {
    const facts = [pinlessFact('MO', 'visited'), pinlessFact('PF', 'visited')];
    const visits = travelVisits(facts);
    expect(pinnedVisits(visits, facts, mapWorld.outlines).map((v) => v.code)).toEqual(['MO']);
    // No outlines handed in: the PL4 rule every older caller relies on, no pinless fact keeps its pin.
    expect(pinnedVisits(visits, facts)).toEqual([]);
    const planned = [pinlessFact('MO', 'planned'), pinlessFact('PF', 'planned')];
    expect(travelHollowPins(planned, null, mapWorld.outlines)).toEqual([{ kind: 'territory', code: 'MO', memberId: 9 }]);
    expect(travelHollowPins(planned, null)).toEqual([]);
    // A pin-only COUNTRY (Monaco) is out of scope (G2 N2): its pinless fact still draws no pin.
    const mc: TravelMapFact[] = [{ ...fact(9, 'country', 'MC', 'visited'), pinless: true }];
    expect(Object.hasOwn(mapWorld.outlines, 'MC')).toBe(false);
    expect(pinnedVisits(travelVisits(mc), mc, mapWorld.outlines)).toEqual([]);
  });
});

// ─── M9, M10: tooltips ──────────────────────────────────────────────────────────────────────────

describe('PL5-M9: pin tips', () => {
  it('a territory row tip is keyed territory-<code>, names the territory and links the item', () => {
    const facts = [fact(4, 'territory', 'MS', 'visited', 31, '2001'), fact(9, 'territory', 'MS', 'planned', 32, 'Mar 2099')];
    const rows = layoutPlanPins(mapWorld, [visit(4, 'territory', 'MS')], travelHollowPins(facts, null));
    const tips = travelPinTips(rows, THREE, facts);
    expect(Object.keys(tips)).toEqual(['territory-MS']);
    expect(tips['territory-MS'].place).toBe('Montserrat');
    expect(tips['territory-MS'].lines.map((l) => [l.memberId, l.detail, l.itemId])).toEqual([[4, 'Visited 2001', 31], [9, 'Planned Mar 2099', 32]]);
  });
  it('the rendered World map hands the tips to the zoom wrapper (outline and pin tips both present)', () => {
    const facts = [fact(4, 'territory', 'PF', 'visited', 5)];
    const html = render({ view: 'world', members: [ANN], visits: [visit(4, 'territory', 'PF')], facts });
    expect(html).toContain('data-pin-row="territory-PF"');
    expect(html).toContain('data-outline="PF"');
  });
});

describe('PL5-M10: outline tips', () => {
  it('a visited territory outline lists its lines and offers no plan', () => {
    const facts = [fact(4, 'territory', 'PF', 'visited', 5)];
    const tips = outlineTips('world', mapWorld, THREE, [visit(4, 'territory', 'PF')], facts, null);
    expect(tips['outline-PF'].place).toBe('French Polynesia');
    expect(tips['outline-PF'].lines.map((l) => l.itemId)).toEqual([5]);
    expect(tips['outline-PF'].plan).toBeUndefined();
  });
  it('a territory outline nobody visited or planned offers "Plan a trip" with kind territory', () => {
    const tips = outlineTips('world', mapWorld, THREE, [], [], null);
    expect(tips['outline-GL']).toEqual({ place: 'Greenland', flag: countryFlag('GL'), lines: [], plan: { kind: 'territory', code: 'GL' } });
    expect(tips['outline-NC']).toEqual({ place: 'New Caledonia', flag: countryFlag('NC'), lines: [], plan: { kind: 'territory', code: 'NC' } });
    expect(tips['outline-FR'].plan).toEqual({ kind: 'country', code: 'FR' });
  });
  it('country and territory tips carry their flag; state tips carry none (owner 2026-12-30)', () => {
    expect(outlineTips('world', mapWorld, THREE, [], [], null)['outline-FR'].flag).toBe(countryFlag('FR'));
    expect(outlineTips('us', mapUs, THREE, [], [], null)['outline-CA'].flag).toBeUndefined();
  });
  it('a planned territory outline lists the hollow line; focus view lists only the focused member', () => {
    const facts = [fact(9, 'territory', 'TW', 'planned', 8, 'Jun 2098'), fact(4, 'territory', 'TW', 'visited', 6)];
    const all = outlineTips('world', mapWorld, THREE, [visit(4, 'territory', 'TW')], facts, null);
    expect(all['outline-TW'].lines.map((l) => [l.memberId, l.planned])).toEqual([[4, false], [9, true]]);
    const focused = outlineTips('world', mapWorld, THREE, [], facts, 9);
    expect(focused['outline-TW'].lines.map((l) => l.memberId)).toEqual([9]);
  });
  it('every outline of the World map has a tip, territories included, and the US map has no territory tip', () => {
    const world = outlineTips('world', mapWorld, THREE, [], [], null);
    expect(Object.keys(world).length).toBe(Object.keys(mapWorld.outlines).length);
    for (const c of OUTLINED) expect(world[`outline-${c}`].place).toBe(territory(c).name);
    const us = outlineTips('us', mapUs, THREE, [], [], null);
    expect(us['outline-NC'].place).toBe('North Carolina');
    expect(us['outline-NC'].plan).toEqual({ kind: 'state', code: 'NC' });
  });
});

// ─── M11 to M13 ─────────────────────────────────────────────────────────────────────────────────

describe('PL5-M11: open parks and park trees are unaffected', () => {
  it('the World map draws no open park; the US map draws the same open parks with or without territory visits', () => {
    expect(openParks(mapWorld, [], new Set([4]))).toEqual([]);
    const without = render({ view: 'us' });
    const withTerr = render({ view: 'us', visits: [visit(4, 'territory', 'PR')], facts: [fact(4, 'territory', 'PR', 'visited')] });
    expect((withTerr.match(/data-open-park="/g) ?? []).length).toBe((without.match(/data-open-park="/g) ?? []).length);
    expect(withTerr).toBe(without);
  });
});

describe('PL5-M12: the legend text is unchanged', () => {
  it('a territory visit draws the same legend as a country visit', () => {
    const country = render({ view: 'world', visits: [visit(4, 'country', 'FR')] });
    const terr = render({ view: 'world', visits: [visit(4, 'territory', 'PF')] });
    const legend = (html: string) => /<p data-legend=""[\s\S]*?<\/p>/.exec(html)?.[0];
    expect(legend(terr)).toBeDefined();
    expect(legend(terr)).toBe(legend(country));
    expect(legend(terr)).toContain(LEGEND_PREFIX);
    expect(legendFor(3).map((s) => s.label)).toEqual(['1', '2', 'all 3']);
  });
});

describe('PL5-M13: accessible names', () => {
  const members: PlaceMember[] = [{ ...ANN, counts: { countries: 3, states: 1, parks: 2, territories: 2, cities: 0 } }];
  it('the World name gains the territory count after the country count', () => {
    expect(mapLabel('world', members)).toBe('World map of countries visited. ZQPL5 Ann: 5 of 242 countries.');
  });
  it('the US name is byte-identical to before PL5', () => {
    expect(mapLabel('us', members)).toBe('US map of states and national parks visited. ZQPL5 Ann: 1 of 51 states, 2 of 63 parks.');
  });
});

// ─── M14 to M16 ─────────────────────────────────────────────────────────────────────────────────

describe('PL5-M14: weight', () => {
  /**
   * T7 at G0 of PL6: the World map's raw HTML on the tree before PL6 (plan/tasks/PL6-travel-antarctica/GATES.md G0). Re-pinned
   * by PL6 R13 from PL5's own figure, with the caps: module 480000 to 540000, raw 600000 to 660000, growth 40000 to 62000
   * over this figure (Antarctica's full outline, owner D1); the gzip cap is unchanged.
   */
  const HEAD_WORLD_RAW = 588883;
  it('the module and the rendered World map stay inside the PL3-D3 budgets and within 62000 bytes of the figure before PL6', () => {
    expect(Buffer.byteLength(read('lib/places/mapWorld.ts'))).toBeLessThanOrEqual(540000);
    const html = renderToStaticMarkup(createElement(PlacesMap, { view: 'world', members: [], visits: [] }));
    expect(Buffer.byteLength(html)).toBeLessThanOrEqual(660000);
    expect(gzipSync(html, { level: 9 }).length).toBeLessThanOrEqual(200000);
    expect(Buffer.byteLength(html)).toBeLessThanOrEqual(HEAD_WORLD_RAW + 62000);
  });
});

describe('PL5-M15: geometry stays server-only', () => {
  it('no client file imports mapWorld', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(p);
      }
    };
    walk(join(WEB, 'components'));
    walk(join(WEB, 'app'));
    walk(join(WEB, 'lib'));
    const offenders = files
      .filter((f) => /['"]use client['"]/.test(readFileSync(f, 'utf8')) && /places\/mapWorld['"]/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(WEB, f));
    expect(offenders).toEqual([]);
    expect(files.filter((f) => /places\/mapWorld['"]/.test(readFileSync(f, 'utf8'))).map((f) => relative(WEB, f))).toEqual(['components/PlacesMap.tsx']);
  });
});

describe('PL5-M16: a World map with no territory visit differs from before PL5 only in the territory outlines and path data', () => {
  // PL6 (2026-12-30): PL3-W1's normaliser also masks the viewBox height and every pin `top` percentage (the frame grew
  // downward), so its World literals were re-measured once on the tree before PL6's generator change (T10) and pinned here.
  it('PL3-W1 strips exactly the territory outline elements and the territory count, and keeps its hashes from before PL5', () => {
    const src = read('lib/places/mapCitiesUi.test.ts');
    expect(src).toContain("'world null': '9f710f66cdd93616240487130e92bc99174bcf4d6704054e75ecbad316e2f513'");
    expect(src).toContain("'world 9': '6d4da8037d96097326b70c43e85be4f143ec2254c63ef79e07a6513a8044f7c4'");
    expect(src).toContain(`'${[...OUTLINED].sort().slice(0, 4).join("', '")}'`);
  });
  it('the rendered outline elements are the countries with an outline plus exactly the territory outlines', () => {
    const html = render({ view: 'world' });
    const drawn = [...html.matchAll(/<path data-outline="([A-Z]{2})"/g)].map((m) => m[1]).sort();
    const expected = [...PLACE_COUNTRIES.filter((c) => mapWorld.outlines[c.code]).map((c) => c.code), ...OUTLINED].sort();
    expect(drawn).toEqual(expected);
  });
});
