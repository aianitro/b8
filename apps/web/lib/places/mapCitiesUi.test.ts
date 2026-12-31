// PL3 — the city layer of the travel map by static render of the real `PlacesMap` and by source scan
// (PL3-W1 to W6). No browser and no jsdom: what the layer does at each zoom in a browser, and that no
// label covers a pin on screen, is the scratch harness's H5 to H8.
//
// EVERYTHING IS FABRICATED: `ZQPL3` names and made-up ids. The cities are public Natural Earth data.
//
// W1 is the guard on everything PL3 must NOT change: the render with the city layer removed and the
// outline path data blanked is hashed and compared with the same normalisation of the render on the
// tree before PL3 (`bee709d`, SPEC-PL3 P1), so a changed class, fill, pin or attribute anywhere else
// fails here even though the outlines themselves changed.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PLACE_TERRITORY_COUNT, type PlaceMember, type PlaceVisit } from '@b8/contracts/places';
import { PLACE_COUNTRIES, PLACE_PARKS, PLACE_STATES } from '@b8/contracts/placesCatalog';
import { PLACE_TERRITORIES } from '@b8/contracts/placesTerritories';
import type { TravelMapFact } from '@b8/contracts/travel';
import PlacesMap from '@/components/PlacesMap';
import { mapWorld } from './mapWorld';
import { mapUs } from './mapUs';
import { mapWorldCities } from './mapWorldCities';
import { mapUsCities } from './mapUsCities';
import { mapLabel } from './pins';
import { projectUs, projectWorld } from './projection';
import { CITY_DOT, CITY_FONT_PX, CITY_HALO, CITY_RING, CITY_TEXT } from './cityStyle';
import type { PlaceMapGeometry } from './geometry';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');

const MEMBERS: PlaceMember[] = [
  { id: 4, displayName: 'ZQPL3 Alice', pinColor: 'blue', counts: { countries: 1, states: 1, parks: 1, territories: 0, cities: 0 } },
  { id: 9, displayName: 'ZQPL3 Bob', pinColor: 'orange', counts: { countries: 1, states: 0, parks: 0, territories: 0, cities: 0 } },
  { id: 12, displayName: 'ZQPL3 Cleo', pinColor: 'green', counts: { countries: 1, states: 0, parks: 0, territories: 0, cities: 0 } },
];
const VISITS: PlaceVisit[] = [
  { memberId: 4, kind: 'country', code: 'FR', year: null },
  { memberId: 9, kind: 'country', code: 'FR', year: null },
  { memberId: 12, kind: 'country', code: 'JP', year: null },
  { memberId: 4, kind: 'state', code: 'CA', year: null },
  { memberId: 4, kind: 'park', code: 'yose', year: null },
];
/**
 * sha256 of the W1-normalised render of this fixture on the tree before PL3 (`bee709d`), World and
 * US, Everyone and focused on member 9 (SPEC-PL3 P1).
 */
/** Owner 2026-12-29: the US map draws a grey tree per park nobody shown has been to, plus its legend; strip exactly those. */
const OPEN_PARK_MARKUP = /<span data-open-park="[a-z]+"[^>]*><svg[^>]*><path[^>]*><\/path><path[^>]*><\/path><\/svg><\/span>|<p data-open-park-legend=""[^>]*><svg[^>]*><path[^>]*><\/path><\/svg>Not visited yet<\/p>/g;
const withoutOpenParks = (html: string) => html.replace(OPEN_PARK_MARKUP, '');
const HEAD_NORMALISED: Record<string, string> = {
  // World null and US null re-pinned 2026-12-29: one split glyph per place replaced the teardrop per member
  // (pin markup only; the outlines and the city layer are untouched by that change).
  // World null and 9 re-pinned 2026-12-30 for PL6 (T10): measured with the PL6 viewBox and pin-top masks on the tree before
  // PL6's generator change, and unchanged by it. The US literals are untouched.
  'world null': '9f710f66cdd93616240487130e92bc99174bcf4d6704054e75ecbad316e2f513',
  // Re-pinned 2026-12-30: a focused map draws its member's country pins again (supersedes PL1j).
  'world 9': '37635ba99d911181a545c9572511f13a339d653db1a3692d5e52416c00abd3b0',
  'us null': 'bfca1c13b601db047849bf4ee86fd69d8265b9d74dbaee05af2c283b1281c3d7',
  'us 9': 'c515ad4b1bd0c2446c08812a4698e814c3af26507ce0146a22e45a3bb9c48cd6',
};

const render = (props: { view: 'world' | 'us'; members?: PlaceMember[]; visits?: PlaceVisit[]; who?: number | null; facts?: TravelMapFact[] }) =>
  renderToStaticMarkup(createElement(PlacesMap, { members: MEMBERS, visits: [], ...props }));

const LAYER = /<svg data-city-layer=""[^>]*>[\s\S]*?<\/svg>/g;

/** The nine countries PL3a (owner 2026-12-26) gave an outline; before it they were pin-only. */
const PL3A_OUTLINES = /<path data-outline="(?:AG|GD|LC|LI|MT|PW|SC|TO|VC)"[^>]*?(?:\/>|><\/path>)/g;

/**
 * W1's normalisation: no city layer, none of PL3a's nine new outline elements, no outline path data
 * (the keyed outlines and otherLand). Removing the nine elements returns the render to the HEAD hashes
 * below, so PL3a can add exactly those elements and nothing else. World only: on the US map SC and MT
 * are South Carolina and Montana.
 */
/**
 * PL5 (2026-12-30): the territory outlines the generator now keys on the World map, named here so a stray element cannot
 * hide (W1 asserts the set equals the territory keys of `mapWorld.outlines` and that exactly this many are stripped).
 * PL6 (2026-12-30) adds Antarctica, `AQ`: 36 codes.
 */
const PL5_TERRITORY_OUTLINE_CODES = [
  'AI', 'AQ', 'AS', 'AW', 'AX', 'BM', 'BQ', 'CK', 'CW', 'CX', 'EH', 'FK', 'FO', 'GF', 'GG', 'GL', 'GP', 'GU', 'HK', 'IM', 'KY', 'MQ', 'NC',
  'NU', 'PF', 'PM', 'PR', 'RE', 'SH', 'SJ', 'TC', 'TW', 'VI', 'WF', 'XK', 'YT',
] as const;
const PL5_TERRITORY_OUTLINES = new RegExp(`<path data-outline="(?:${PL5_TERRITORY_OUTLINE_CODES.join('|')})"[^>]*?(?:\\/>|><\\/path>)`, 'g');
/**
 * PL5 R9: the World map's accessible name gains each member's territory count after the country count. The fixture has no
 * territory visit, so the part is always ", 0 of <PLACE_TERRITORY_COUNT> territories" (47 since PL6 added Antarctica);
 * stripping exactly that returns the label to HEAD's. The denominator is read from the contract, not typed, so the mask
 * cannot hide a label whose count disagrees with the catalog.
 */
const PL5_TERRITORY_LABEL = new RegExp(`, 0 of ${PLACE_TERRITORY_COUNT} territories`, 'g');
/**
 * PL6 (2026-12-30): Antarctica made the World frame taller and only taller (width, scale and translate unchanged), so the
 * viewBox height and every pin row's vertical percentage legitimately change while every map-unit position stays put. The
 * two masks below replace exactly those numbers with placeholders: the main map's `viewBox="0 0 960 <h>"` (the pin glyphs'
 * own `0 0 24 …` viewBoxes are not touched) and the percentage inside each `top:clamp(…px, X%, calc(…))`. The horizontal
 * `left` percentages are NOT masked, because the width did not change. The literals below were measured with these masks on
 * the tree before PL6's generator change (T10), so they prove the World markup moved nowhere else.
 */
const PL6_VIEWBOX = /viewBox="0 0 960 \d+"/g;
const PL6_PIN_TOP = /(top:clamp\(\d+px, )-?[\d.]+%/g;
const normalise = (html: string, view: 'world' | 'us' = 'world') => html.replace(LAYER, '')
  .replace(view === 'world' ? PL3A_OUTLINES : /(?!)/g, '')
  .replace(view === 'world' ? PL5_TERRITORY_OUTLINES : /(?!)/g, '')
  // Owner 2026-12-30: territories count as countries in the label; the fixture has none, so map back first.
  .replace(view === 'world' ? / of 242 countries/g : /(?!)/g, ' of 195 countries')
  .replace(view === 'world' ? PL5_TERRITORY_LABEL : /(?!)/g, '')
  .replace(view === 'world' ? PL6_VIEWBOX : /(?!)/g, 'viewBox="0 0 960 H"')
  .replace(view === 'world' ? PL6_PIN_TOP : /(?!)/g, (_all: string, head: string) => `${head}T%`)
  .replace(/(<path data-outline="[A-Z]{2}" d=")[^"]*"/g, '$1"')
  .replace(/(<svg viewBox="[^"]*" aria-hidden="true" class="[^"]*"><path d=")[^"]*"/, '$1"');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/** The one city layer of a render, and the render without it. */
function layerOf(html: string): { layer: string; rest: string } {
  const layers = html.match(LAYER) ?? [];
  expect(layers).toHaveLength(1);
  return { layer: layers[0] ?? '', rest: html.replace(LAYER, '') };
}

const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** The cities a render's layer draws: name, the level group it is in, and its position in percent. */
function citiesIn(html: string): { name: string; level: number; px: number; py: number }[] {
  const { layer } = layerOf(html);
  const out: { name: string; level: number; px: number; py: number }[] = [];
  for (const tier of layer.split('<g data-tier="').slice(1)) {
    const level = Number(tier[0]);
    for (const m of tier.matchAll(/<text x="([\d.]+)%" y="([\d.]+)%">([^<]*)<\/text>/g)) {
      out.push({ name: decode(m[3]), level, px: Number(m[1]), py: Number(m[2]) });
    }
  }
  return out;
}
const levelsByCity = (html: string) => new Map(citiesIn(html).map((c) => [`${c.name} ${c.px} ${c.py}`, c.level]));
const shown = (html: string, name: string) => citiesIn(html).some((c) => c.name === name);

// The test's own D9/D10 boxes, in screen px at zoom z on the phone scale (0.36 px per unit per z).
type Box = { x0: number; y0: number; x1: number; y1: number };
const ZOOMS = [3, 6, 12, 24];
const labelBox = (x: number, y: number, name: string, z: number): Box => {
  const s = 0.36 * z;
  return { x0: x * s - 7, y0: y * s - 10, x1: x * s - 4 + 8 + 6 * name.length + 3, y1: y * s + 10 };
};
const rowBox = (x: number, y: number, n: number, z: number): Box => {
  const s = 0.36 * z;
  const half = ((n - 1) * 22 + 16) / 2;
  return { x0: x * s - half - 3, y0: y * s - 26, x1: x * s + half + 3, y1: y * s + 4 };
};
const overlap = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** The pin rows a render draws: their place and how many pins (filled or hollow) each holds. */
function drawnRows(html: string, geo: PlaceMapGeometry): { x: number; y: number; n: number }[] {
  const parts = html.split('<span data-pin-row="').slice(1);
  return parts.map((p) => {
    const [kind, code] = p.slice(0, p.indexOf('"')).split(/-(.+)/);
    const n = (p.match(/data-pin=""|data-plan-pin=""/g) ?? []).length;
    // PL5: a `territory-<code>` row looks its place up in the territory catalog.
    const list: readonly { code: string; lat: number; lon: number }[] = kind === 'country' ? PLACE_COUNTRIES : kind === 'state' ? PLACE_STATES
      : kind === 'territory' ? PLACE_TERRITORIES : PLACE_PARKS;
    const place = list.find((c) => c.code === code)!;
    const anchor = geo.view === 'world' ? projectWorld(geo.projection, place.lat, place.lon) : projectUs(geo.projection, place.lat, place.lon)!;
    return { x: anchor[0], y: anchor[1], n };
  });
}

/** Every drawn city whose label box covers a drawn pin row at its own level's zoom. */
function labelsOnPins(html: string, geo: PlaceMapGeometry): string[] {
  const rows = drawnRows(html, geo);
  return citiesIn(html).filter((c) => {
    const z = ZOOMS[c.level - 1];
    const x = (c.px / 100) * geo.width, y = (c.py / 100) * geo.height;
    return rows.some((r) => overlap(labelBox(x, y, c.name, z), rowBox(r.x, r.y, r.n, z)));
  }).map((c) => c.name);
}

const planned = (code: string, memberId: number): TravelMapFact => ({ memberId, kind: 'country', code, status: 'planned', itemId: 1, label: null });
const kmBetween = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const kx = 111.32 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot((a.lon - b.lon) * kx, (a.lat - b.lat) * 110.57);
};
const EXTRACT: { name: string; iso: string; lon: number; lat: number; cap: number }[] = JSON.parse(read('scripts/data/naturalEarthCities.json'));

describe('the city layer (PL3-W1 to W6)', () => {
  it('PL3-W1: outside the city layer and the outline path data, the render is byte-identical to before PL3', () => {
    for (const view of ['world', 'us'] as const) {
      for (const who of [null, 9]) {
        const html = render({ view, visits: VISITS, who });
        // One layer, no svg nested in it, after the outlines' </svg> and before the first pin row.
        const { layer } = layerOf(html);
        expect(layer.slice(1).includes('<svg')).toBe(false);
        const at = html.indexOf(layer);
        expect(html.slice(0, at).endsWith('</svg>')).toBe(true);
        const firstRow = html.indexOf('data-pin-row');
        expect(firstRow === -1 || firstRow > at + layer.length).toBe(true);
        expect((html.match(PL3A_OUTLINES) ?? []).length, `${view} ${who} PL3a outlines`).toBe(view === 'world' ? 9 : 2); // US: the SC and MT states
        if (view === 'world') {
          // PL5: exactly one stripped element per territory outline of the geometry, and no other.
          expect((html.match(PL5_TERRITORY_OUTLINES) ?? []).length, `${view} ${who} PL5 outlines`).toBe(PL5_TERRITORY_OUTLINE_CODES.length);
          expect(Object.keys(mapWorld.outlines).filter((k) => !PLACE_COUNTRIES.some((c) => c.code === k)).sort()).toEqual([...PL5_TERRITORY_OUTLINE_CODES]);
        }
        expect(sha(normalise(withoutOpenParks(html), view)), `${view} ${who}`).toBe(HEAD_NORMALISED[`${view} ${who}`]);
      }
    }
    // Control: a different fill, or a different class on the zoom layer, fails the same comparison.
    const html = render({ view: 'world', visits: VISITS, who: null });
    expect(sha(normalise(html.replace('fill="#e5e7eb"', 'fill="#e5e7ea"')))).not.toBe(HEAD_NORMALISED['world null']);
    expect(sha(normalise(html.replace('data-zoom-layer="" class="relative', 'data-zoom-layer="" class="absolute')))).not.toBe(HEAD_NORMALISED['world null']);
    // PL6 controls on the masks. The Antarctica element left in (renamed out of the stripped set) fails the comparison; so
    // does a pin's horizontal percentage or the pixel bound of its vertical clamp, which no mask covers. Only the number the
    // pin-top mask names is free: changing it alone leaves the hash as it was, which proves the mask is that number and no more.
    expect(html).toContain('<path data-outline="AQ"');
    expect(sha(normalise(html.replace('<path data-outline="AQ"', '<path data-outline="ZQ"')))).not.toBe(HEAD_NORMALISED['world null']);
    const top = /top:clamp\((\d+)px, ([\d.]+)%/.exec(html)!;
    expect(sha(normalise(html.replace(top[0], `top:clamp(${top[1]}px, ${Number(top[2]) + 1}%`)))).toBe(HEAD_NORMALISED['world null']);
    expect(sha(normalise(html.replace(top[0], `top:clamp(${Number(top[1]) + 1}px, ${top[2]}%`)))).not.toBe(HEAD_NORMALISED['world null']);
    const left = /left:clamp\((\d+)px, ([\d.]+)%/.exec(html)!;
    expect(sha(normalise(html.replace(left[0], `left:clamp(${left[1]}px, ${Number(left[2]) + 1}%`)))).not.toBe(HEAD_NORMALISED['world null']);
    expect(sha(normalise(html.replace(/viewBox="0 0 960 \d+"/, 'viewBox="0 0 961 499"')))).not.toBe(HEAD_NORMALISED['world null']);
  });

  it('PL3-W2: the layer is decoration only, its names never leave it, and it starts level-less', () => {
    const outsideNames = ['Paris', 'Tokyo', 'Toronto', 'Honolulu', 'Ulaanbaatar', 'Cairo', 'Lagos', 'Sydney', 'Moscow', 'Chicago'];
    for (const [view, mod] of [['world', mapWorldCities], ['us', mapUsCities]] as const) {
      const html = render({ view, visits: VISITS });
      const { layer, rest } = layerOf(html);
      expect(layer).toMatch(/^<svg data-city-layer="" aria-hidden="true" class="[^"]*\bpointer-events-none\b/);
      for (const bad of ['<a', '<button', 'tabindex', 'role=', 'title=']) expect(layer, bad).not.toContain(bad);
      // The counter-zoom: the layer is --map-z times the map's size and scaled back by 1/--map-z, so
      // its 11 px labels stay 11 px on screen.
      expect(layer).toMatch(/^<svg [^>]*style="width:calc\(100% \* var\(--map-z, 1\)\);height:calc\(100% \* var\(--map-z, 1\)\);transform:scale\(calc\(1 \/ var\(--map-z, 1\)\)\);transform-origin:0 0;font-size:11px"/);
      for (const n of outsideNames) expect(rest, n).not.toContain(n);
      const label = /<div data-map="[a-z]+" role="img" aria-label="([^"]*)"/.exec(html)![1];
      expect(decode(label)).toBe(mapLabel(view, MEMBERS));
      // No element carries the attribute (the level groups' classes name it in their selectors only).
      expect(html).not.toMatch(/\sdata-city-level=/);
      expect('<g data-city-level="2">').toMatch(/\sdata-city-level=/);
      // At least the level-1 cities of the view less those this render's pins push out, and none
      // that the view's module does not hold.
      const drawn = citiesIn(html);
      const moduleNames = new Set(mod.cities.map((c) => c[0]));
      expect(drawn.filter((c) => !moduleNames.has(c.name)).map((c) => c.name)).toEqual([]);
      const level1 = mod.cities.filter((c) => c[3] === 1);
      const geo = view === 'us' ? mapUs : mapWorld;
      const pushed = level1.filter((c) => drawnRows(html, geo).some((r) => overlap(labelBox(c[1], c[2], c[0], 3), rowBox(r.x, r.y, r.n, 3))));
      expect(drawn.filter((c) => c.level === 1).length).toBeGreaterThanOrEqual(level1.length - pushed.length);
      // With no member and no visit every city of the module is drawn, at its own level.
      const bare = citiesIn(renderToStaticMarkup(createElement(PlacesMap, { view, members: [], visits: [] })));
      expect(bare.map((c) => `${c.name} ${c.level}`)).toEqual(mod.cities.map((c) => `${c[0]} ${c[3]}`));
    }
    expect(shown(render({ view: 'us' }), 'Toronto')).toBe(false);
    expect(shown(render({ view: 'world' }), 'Toronto')).toBe(true);
  });

  it('PL3-W3: a pin row pushes the labels it would cover to a later level, or out (Paris under France)', () => {
    // The precondition: the France pin sits on Paris (the catalog point is within 1 km of the extract's Paris).
    const fr = PLACE_COUNTRIES.find((c) => c.code === 'FR')!;
    const paris = EXTRACT.find((r) => r.name === 'Paris' && r.iso === 'FR')!;
    expect(kmBetween(fr, paris)).toBeLessThan(1);
    const pinned = render({ view: 'world', visits: VISITS });
    const bare = render({ view: 'world' });
    expect(shown(pinned, 'Paris')).toBe(false);
    expect(shown(bare, 'Paris')).toBe(true);
    const before = levelsByCity(bare);
    const after = levelsByCity(pinned);
    for (const [key, level] of after) expect(level, key).toBeGreaterThanOrEqual(before.get(key)!);
    expect([...before].some(([key, level]) => after.get(key) !== level)).toBe(true);
    expect(labelsOnPins(pinned, mapWorld)).toEqual([]);
    expect(labelsOnPins(render({ view: 'us', visits: VISITS }), mapUs)).toEqual([]);
    // The check itself sees a covered label: the bare render's Paris under the pinned render's rows.
    const parisRow = pinned.slice(pinned.indexOf('<span data-pin-row="country-FR"'));
    expect(labelsOnPins(bare + parisRow, mapWorld)).toContain('Paris');
  });

  it('PL3-W4: only drawn rows suppress: focus view, hollow pins, and a park on the US map', () => {
    const bobFrance: PlaceVisit[] = [{ memberId: 9, kind: 'country', code: 'FR', year: null }];
    // Focused on Bob, his France keeps its pin (owner 2026-12-30), so Paris yields to it in both views.
    expect(render({ view: 'world', visits: bobFrance, who: 9 })).toContain('data-pin-row="country-FR"');
    expect(shown(render({ view: 'world', visits: bobFrance, who: 9 }), 'Paris')).toBe(false);
    expect(shown(render({ view: 'world', visits: bobFrance }), 'Paris')).toBe(false);
    // A hollow (planned) pin is a drawn row too.
    const hollow = render({ view: 'world', facts: [planned('FR', 9)] });
    expect(hollow).toContain('data-plan-pin=""');
    expect(shown(hollow, 'Paris')).toBe(false);
    // A park's tree hides only the labels it would cover.
    const park: PlaceVisit[] = [{ memberId: 4, kind: 'park', code: 'yose', year: null }];
    const withPark = render({ view: 'us', visits: park });
    const without = render({ view: 'us' });
    const a = levelsByCity(without), b = levelsByCity(withPark);
    const moved = [...a.keys()].filter((k) => b.get(k) !== a.get(k));
    expect(moved.length).toBeGreaterThan(0);
    const yose = PLACE_PARKS.find((p) => p.code === 'yose')!;
    const [yx, yy] = projectUs(mapUs.projection, yose.lat, yose.lon)!;
    for (const key of moved) {
      const c = citiesIn(without).find((e) => `${e.name} ${e.px} ${e.py}` === key)!;
      const z = ZOOMS[c.level - 1];
      expect(overlap(labelBox((c.px / 100) * mapUs.width, (c.py / 100) * mapUs.height, c.name, z), rowBox(yx, yy, 1, z)), key).toBe(true);
    }
    const boston = [...a.keys()].find((k) => k.startsWith('Boston '))!;
    expect(b.get(boston)).toBe(a.get(boston));
  });

  it('PL3-W5: the label colours are defined once in lib/places and stay legible on any fill', () => {
    const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    expect(Math.abs(contrast('#000000', '#ffffff') - 21)).toBeLessThan(1e-6);
    expect(contrast('#374151', '#374151')).toBe(1);
    expect(contrast(CITY_TEXT, CITY_HALO)).toBeGreaterThanOrEqual(7);
    expect(contrast(CITY_DOT, CITY_RING)).toBeGreaterThanOrEqual(7);
    expect(contrast('#9ca3af', '#ffffff')).toBeLessThan(7);
    expect(CITY_FONT_PX).toBeGreaterThanOrEqual(11);
    const component = strip(read('components/PlacesMap.tsx'));
    expect(component.match(/#[0-9a-fA-F]{6}\b/g) ?? []).toEqual([]);
    // The scan sees an inline hex.
    expect(`${component} const x = '#1f2937';`.match(/#[0-9a-fA-F]{6}\b/g)).toEqual(['#1f2937']);
    // The rendered layer carries the constants.
    const { layer } = layerOf(render({ view: 'world' }));
    for (const hex of [CITY_TEXT, CITY_DOT, CITY_HALO, CITY_RING]) expect(layer, hex).toContain(hex);
  });

  it('PL3-W6: no city or geometry enters a client file; the wrapper obeys the wheel rule; touch-action unchanged', () => {
    const files: string[] = [];
    const scan = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (['node_modules', '.next'].includes(e.name)) continue;
        const p = join(dir, e.name);
        if (e.isDirectory()) scan(p);
        else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.ts$/.test(e.name)) files.push(relative(WEB, p));
      }
    };
    for (const d of ['components', 'lib']) scan(join(WEB, d));
    const isClient = (src: string) => /^\s*(?:\/\/[^\n]*\n|\s)*['"]use client['"]/.test(src);
    const FORBIDDEN = /from '[^']*\/(?:map(?:World|Us)\w*|naturalEarthCities(?:\.json)?|cityLayer)'|from '(?:leaflet|maplibre-gl|mapbox-gl|ol|d3-geo|topojson-client|world-atlas|us-atlas)[^']*'/;
    const clientImportsData = (src: string) => isClient(src) && FORBIDDEN.test(src);
    const clients = files.filter((f) => isClient(read(f)));
    expect(clients).toContain('components/PlacesMapZoom.tsx');
    expect(clients.filter((f) => clientImportsData(read(f)))).toEqual([]);
    // The scan is not vacuous.
    expect(clientImportsData("'use client';\nimport { mapUsCities } from '@/lib/places/mapUsCities';")).toBe(true);
    expect(clientImportsData("'use client';\nimport { feature } from 'topojson-client';")).toBe(true);
    expect(clientImportsData("import { mapUsCities } from '@/lib/places/mapUsCities';")).toBe(false);
    const map = read('components/PlacesMap.tsx');
    expect(isClient(map)).toBe(false);
    for (const m of ['mapWorld', 'mapUs', 'mapWorldCities', 'mapUsCities']) expect(map, m).toContain(`from '@/lib/places/${m}'`);
    // One layer per map, however many members and pins.
    expect((render({ view: 'world', visits: VISITS }).match(/data-city-layer=""/g) ?? [])).toHaveLength(1);
    // The wheel: a window scroll listener feeds msSinceWindowScroll, and preventDefault is called once,
    // after the decision's capture guard.
    const zoom = strip(read('components/PlacesMapZoom.tsx'));
    const wheelProblems = (code: string): string[] => {
      const out: string[] = [];
      if (!/window\.addEventListener\('scroll', onScroll/.test(code)) out.push('no window scroll listener');
      if (!/msSinceWindowScroll: e\.timeStamp - lastScroll/.test(code)) out.push('msSinceWindowScroll not fed by the scroll time');
      const prevents = [...code.matchAll(/\.preventDefault\(\)/g)].map((m) => m.index!);
      const guard = code.search(/if \(!decision\.capture\) return;/);
      const decide = code.search(/= wheelDecision\(/);
      if (prevents.length !== 1 || guard === -1 || decide === -1 || !(decide < guard && guard < prevents[0])) out.push('preventDefault not behind the capture guard');
      return out;
    };
    expect(wheelProblems(zoom)).toEqual([]);
    expect(wheelProblems(zoom.replace('if (!decision.capture) return;', ''))).toEqual(['preventDefault not behind the capture guard']);
    expect(wheelProblems(zoom.replace("window.addEventListener('scroll', onScroll", "window.addEventListener('resize', onScroll"))).toEqual(['no window scroll listener']);
    expect(zoom).toContain("vp.style.touchAction = nz > 1 ? 'none' : 'pan-y';");
    expect(zoom).toContain("vp.style.touchAction = 'pan-y';");
  });
});
