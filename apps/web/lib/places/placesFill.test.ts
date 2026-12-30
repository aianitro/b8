// PL1a — the region fills, the `who` parameter and the legend, pure (PL1a-U1 to U8). No database, no
// browser, no geometry.
//
// The contrast and colour-distance arithmetic in U4 and U5 is this file's own, with a self-check, so
// the reference hexes in `fill.ts` cannot vouch for themselves (the PL1-U6 precedent).
//
// EVERYTHING IS FABRICATED: bare member ids and `ZQPL1A` names.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  PIN_PALETTE, PLACE_MAP_LAND_FILL, PLACE_MAP_PAGE_BACKGROUND, type PlaceKind, type PlaceMember, type PlaceVisit,
} from '@b8/contracts/places';
import { FILL_RAMP, fillStep, focusMapLabel, legendFor, regionFills } from './fill';
import { placesHref, resolvePlacesParams, resolveWho } from './params';
import { mapLabel } from './pins';

const FILL_SOURCE = readFileSync(fileURLToPath(new URL('./fill.ts', import.meta.url)), 'utf8');

// ─── Own colour arithmetic ─────────────────────────────────────────────────────────────────────

const rgbOf = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const linear = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
/** WCAG 2 relative luminance. */
const luminance = (hex: string) => { const [r, g, b] = rgbOf(hex).map(linear); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** WCAG 2 contrast ratio, larger over smaller. */
const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** CIE L*a*b* (D65) of an sRGB hex. */
function lab(hex: string): [number, number, number] {
  const lin = rgbOf(hex).map((c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  const [r, g, b] = lin;
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
/** CIE76 colour difference. */
const deltaE = (a: string, b: string) => { const [p, q] = [lab(a), lab(b)]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

/** Every D10 floor a ramp of three hexes (lightest first) misses, as readable lines; empty when all hold. */
function floorFailures(hexes: readonly string[]): string[] {
  const out: string[] = [];
  const land = hexes.map((h) => contrast(h, PLACE_MAP_LAND_FILL));
  land.forEach((c, i) => { if (c < 1.8) out.push(`step ${i + 1} vs land ${c.toFixed(2)} < 1.8`); });
  for (let i = 0; i + 1 < hexes.length; i++) {
    const c = contrast(hexes[i], hexes[i + 1]);
    if (c < 1.5) out.push(`steps ${i + 1}-${i + 2} ${c.toFixed(2)} < 1.5`);
  }
  hexes.forEach((h, i) => {
    const c = contrast(PLACE_MAP_PAGE_BACKGROUND, h);
    const floor = i === hexes.length - 1 ? 4.5 : 2.4;
    if (c < floor) out.push(`white vs step ${i + 1} ${c.toFixed(2)} < ${floor}`);
  });
  for (let i = 0; i + 1 < land.length; i++) if (!(land[i + 1] > land[i])) out.push(`land contrast not increasing at step ${i + 2}`);
  return out;
}

const visit = (memberId: number, kind: PlaceKind, code: string): PlaceVisit => ({ memberId, kind, code, year: null });

describe('places fill (PL1a-U1 to U8)', () => {
  it('PL1a-U1: fillStep is the D2 table for n 1 to 5, darkest when everyone went, and 0 for anything that is not a share', () => {
    const table: Record<number, number[]> = { 1: [3], 2: [1, 3], 3: [1, 2, 3], 4: [1, 2, 2, 3], 5: [1, 2, 2, 2, 3] };
    for (let n = 1; n <= 5; n++) {
      expect(Array.from({ length: n }, (_, i) => fillStep(i + 1, n))).toEqual(table[n]);
    }
    // Printed once for the evidence bundle, as computed by the code.
    console.log(['PL1a-U1 fillStep(k, n)', 'n | k=1 k=2 k=3 k=4 k=5',
      ...[1, 2, 3, 4, 5].map((n) => `${n} | ${Array.from({ length: n }, (_, i) => `  ${fillStep(i + 1, n)} `).join('')}`)].join('\n'));
    for (const [k, n] of [[0, 3], [4, 3], [1, 0], [0, 0], [-1, 3], [1.5, 3], [NaN, 3], [1, NaN]]) expect(fillStep(k, n)).toBe(0);
    expect(fillStep(1, 1)).toBe(3);
    expect(fillStep(2, 5)).not.toBe(3);
    // Two numbers in, so the order of members or visits cannot reach it: the same call twice agrees.
    expect(fillStep(2, 4)).toBe(fillStep(2, 4));
  });

  it('PL1a-U2: resolveWho accepts only a single canonical id of a current member; resolvePlacesParams keeps its shape', () => {
    const ids = [3, 5, 8];
    expect(resolveWho({ who: '5' }, ids)).toBe(5);
    expect(resolveWho({ who: '8' }, ids)).toBe(8);
    const bad: (Record<string, string | string[] | undefined> | undefined)[] = [
      undefined, {}, { who: '' }, { who: 'abc' }, { who: '0' }, { who: '-5' }, { who: '05' }, { who: '5.0' }, { who: ' 5' },
      { who: '5 ' }, { who: '1e1' }, { who: '4' }, { who: '99999999999' }, { who: ['5'] }, { who: ['5', '8'] }, { who: undefined },
      { who: '5abc' }, { who: '0x5' }, { who: '2147483648' },
    ];
    for (const p of bad) expect(() => resolveWho(p, ids)).not.toThrow();
    for (const p of bad) expect(resolveWho(p, ids)).toBeNull();
    for (const p of [...bad, { who: '5' }, { who: '8' }]) expect(resolveWho(p, [])).toBeNull();
    const view = resolvePlacesParams({ map: 'us', who: '5' });
    expect(view).toEqual({ map: 'us', bucket: 'countries', kind: 'country' });
    expect(Object.keys(view)).toEqual(['map', 'bucket', 'kind']);
  });

  it('PL1a-U3: placesHref is PL1\'s without who, and carries who last as a decimal integer', () => {
    // TV1b (SPEC-TV1b.md Q15): the map lives on /travel and the bucket lists are gone (D3), so the URL is /travel's and
    // carries no bucket; everything else is as it was, who still last.
    expect(placesHref({ map: 'us', bucket: 'parks' })).toBe('/travel?map=us');
    expect(placesHref({ map: 'us', bucket: 'parks', who: null })).toBe('/travel?map=us');
    expect(placesHref({ map: 'us', bucket: 'parks', who: 3 })).toBe('/travel?map=us&who=3');
    expect(placesHref({ map: 'world', bucket: 'states', who: 12 })).toBe('/travel?map=world&who=12');
    expect(placesHref({ map: 'world', bucket: 'states', who: 12 }).split('&').pop()).toBe('who=12');
    expect(placesHref({ map: 'world', tab: 'past', year: 2031, who: 12 })).toBe('/travel?map=world&tab=past&year=2031&who=12');
  });

  it('PL1a-U4: the ramp clears the legibility floor against the land, its neighbours and the white ring', () => {
    // The arithmetic checks itself first.
    expect(Math.abs(contrast('#000000', '#ffffff') - 21)).toBeLessThan(1e-6);
    expect(contrast('#64748b', '#64748b')).toBe(1);
    const hexes = FILL_RAMP.map((s) => s.hex);
    const measured = {
      vsLand: hexes.map((h) => +contrast(h, PLACE_MAP_LAND_FILL).toFixed(2)),
      adjacent: [+contrast(hexes[0], hexes[1]).toFixed(2), +contrast(hexes[1], hexes[2]).toFixed(2)],
      vsWhite: hexes.map((h) => +contrast(PLACE_MAP_PAGE_BACKGROUND, h).toFixed(2)),
    };
    console.log(`PL1a-U4 measured contrast ${JSON.stringify(measured)}`);
    expect(floorFailures(hexes)).toEqual([]);
    // Not vacuous: slate-200 in place of the light step is too close to the land, and the same checker says so.
    expect(contrast('#e2e8f0', PLACE_MAP_LAND_FILL)).toBeLessThan(1.8);
    expect(floorFailures(['#e2e8f0', hexes[1], hexes[2]]).some((f) => f.startsWith('step 1 vs land'))).toBe(true);
  });

  it('PL1a-U5: three steps of literal slate classes, each far from every pin colour', () => {
    expect(FILL_RAMP.map((s) => s.step)).toEqual([1, 2, 3]);
    expect(FILL_RAMP.map((s) => s.fillClass)).toEqual(['fill-slate-400', 'fill-slate-500', 'fill-slate-700']);
    expect(FILL_RAMP.map((s) => s.swatchClass)).toEqual(['bg-slate-400', 'bg-slate-500', 'bg-slate-700']);
    // Tailwind generates only the classes it finds written out in the source text.
    for (const cls of [...FILL_RAMP.map((s) => s.fillClass), ...FILL_RAMP.map((s) => s.swatchClass)]) {
      expect(FILL_SOURCE).toContain(`'${cls}'`);
    }
    expect(FILL_SOURCE).not.toMatch(/(fill|bg)-slate-\$\{|['"`](fill|bg)-slate-['"`]\s*\+/);
    // The Lab arithmetic checks itself.
    expect(deltaE('#2563eb', '#2563eb')).toBe(0);
    expect(deltaE('#000000', '#ffffff')).toBeCloseTo(100, 3);
    for (const step of FILL_RAMP) {
      for (const pin of PIN_PALETTE) expect(deltaE(step.hex, pin.hex)).toBeGreaterThanOrEqual(15);
      expect(step.hex).not.toBe(PLACE_MAP_LAND_FILL);
      expect(PIN_PALETTE.map((p) => p.hex)).not.toContain(step.hex);
    }
  });

  it('PL1a-U6: regionFills counts distinct current members per region, by view, and only the focused member in focus', () => {
    const visits: PlaceVisit[] = [
      visit(1, 'country', 'FR'), visit(2, 'country', 'FR'), visit(3, 'country', 'FR'),
      visit(1, 'country', 'DE'), visit(2, 'country', 'DE'), visit(1, 'country', 'DE'),
      visit(3, 'country', 'JP'), visit(2, 'country', 'ES'),
      visit(1, 'park', 'yose'), visit(2, 'park', 'yose'),
      visit(1, 'state', 'CA'),
      visit(99, 'country', 'IT'),
    ];
    const ids = [1, 2, 3];
    const world = regionFills(visits, ids, 'world', null);
    expect(Object.fromEntries(world)).toEqual({
      FR: { visited: 3, step: 3 }, DE: { visited: 2, step: 2 }, JP: { visited: 1, step: 1 }, ES: { visited: 1, step: 1 },
    });
    for (const code of ['AU', 'yose', 'CA', 'IT']) expect(world.has(code)).toBe(false);
    expect(Object.fromEntries(regionFills(visits, ids, 'us', null))).toEqual({ CA: { visited: 1, step: 1 } });
    // Member order does not matter.
    expect(Object.fromEntries(regionFills([...visits].reverse(), [3, 1, 2], 'world', null))).toEqual(Object.fromEntries(world));
    const focus = regionFills(visits, ids, 'world', 2);
    expect(Object.fromEntries(focus)).toEqual({ FR: { visited: 1, step: 'member' }, DE: { visited: 1, step: 'member' }, ES: { visited: 1, step: 'member' } });
    expect(focus.has('JP')).toBe(false);
    expect(regionFills(visits, [...ids, 4], 'world', 4).size).toBe(0);
    // A stray kind or an orphan code never throws and never yields an entry.
    const stray = [visit(1, 'planet' as PlaceKind, 'FR'), visit(1, 'country', 'ZZ'), visit(1, 'state', 'ZZ')];
    expect(() => regionFills(stray, ids, 'world', null)).not.toThrow();
    expect(regionFills(stray, ids, 'world', null).size).toBe(0);
    expect(regionFills(stray, ids, 'us', null).size).toBe(0);
    expect(regionFills(stray, ids, 'world', 1).size).toBe(0);
  });

  it('PL1a-U7: legendFor names the steps that exist for n members', () => {
    const labels = (n: number) => legendFor(n).map((s) => s.label);
    expect(labels(1)).toEqual(['all 1']);
    expect(labels(2)).toEqual(['1', 'all 2']);
    expect(labels(3)).toEqual(['1', '2', 'all 3']);
    expect(labels(4)).toEqual(['1', '2 to 3', 'all 4']);
    expect(labels(5)).toEqual(['1', '2 to 4', 'all 5']);
    expect(legendFor(0)).toEqual([]);
    expect(legendFor(1).map((s) => s.step)).toEqual([3]);
    expect(legendFor(2).map((s) => s.step)).toEqual([1, 3]);
    expect(legendFor(5).map((s) => [s.step, s.swatchClass])).toEqual([[1, 'bg-slate-400'], [2, 'bg-slate-500'], [3, 'bg-slate-700']]);
  });

  it('PL1a-U8: the Everyone label is PL1\'s byte for byte; the focused label names the member and gives only their counts', () => {
    const members: PlaceMember[] = [
      { id: 4, displayName: 'ZQPL1A Alice', pinColor: 'blue', counts: { countries: 1, states: 0, parks: 2, territories: 0, cities: 0 } },
      { id: 9, displayName: 'ZQPL1A Bob', pinColor: 'orange', counts: { countries: 2, states: 1, parks: 0, territories: 0, cities: 0 } },
    ];
    const worldHead = 'World map of countries visited. ZQPL1A Alice: 1 of 195 countries, 0 of 46 territories. ZQPL1A Bob: 2 of 195 countries, 0 of 46 territories.';
    const usHead = 'US map of states and national parks visited. ZQPL1A Alice: 0 of 51 states, 2 of 63 parks. ZQPL1A Bob: 1 of 51 states, 0 of 63 parks.';
    expect(mapLabel('world', members)).toBe(worldHead);
    expect(mapLabel('us', members)).toBe(usHead);
    expect(focusMapLabel('world', members, null)).toBe(worldHead);
    expect(focusMapLabel('us', members, 77)).toBe(usHead);
    expect(focusMapLabel('world', members, 9)).toBe('World map of countries visited. Focused on ZQPL1A Bob. ZQPL1A Bob: 2 of 195 countries, 0 of 46 territories.');
    expect(focusMapLabel('us', members, 9)).toBe('US map of states and national parks visited. Focused on ZQPL1A Bob. ZQPL1A Bob: 1 of 51 states, 0 of 63 parks.');
  });
});
