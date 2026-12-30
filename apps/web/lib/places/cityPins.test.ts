// PL4-M1 to PL4-M9 (plan/tasks/PL4-travel-cities/SPEC.md "Named test cases"): city pins on the /travel map. Pure: the pin
// layout and tips are functions of the city facts, and the map is rendered to static markup with fabricated members.
// Coordinates come from the bundled list's Chicago record (the anchor test) or are fabricated; no figure, no clock.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PlaceMember, PlaceVisit } from '@b8/contracts/places';
import type { TravelMapCityFact, TravelMapFact } from '@b8/contracts/travel';
import PlacesMap from '@/components/PlacesMap';
import { CITY_LIST } from './cityList';
import { cityAnchor, cityPinTips, cityRowKey, layoutCityPins } from './cityPins';
import { citiesClearOfPins, drawnRows } from './cityLayer';
import { mapUs } from './mapUs';
import { mapUsCities } from './mapUsCities';
import { mapWorld } from './mapWorld';
import { CITY_ZOOMS } from './zoomRules';
import { PIN_PX, PIN_STEP_PX } from './pins';
import { pinnedVisits, travelHollowPins, travelVisits } from '../travel/travelMap';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const counts = { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 };
const MEMBERS: PlaceMember[] = [
  { id: 4, displayName: 'ZQPL4 Alice', pinColor: 'blue', counts },
  { id: 9, displayName: 'ZQPL4 Bob', pinColor: 'orange', counts },
];
const CHICAGO = CITY_LIST.find((c) => c.name === 'Chicago' && c.code === 'IL');
if (CHICAGO === undefined) throw new Error('the bundled list has no Chicago');
const fact = (over: Partial<TravelMapCityFact>): TravelMapCityFact => ({
  memberId: 4, name: 'Zqtown', parentKind: 'state', code: 'IL', lat: 40.1, lon: -88.2, status: 'visited', itemId: 1, label: '2001', ...over,
});
const render = (view: 'world' | 'us', cityFacts: TravelMapCityFact[], extra: { facts?: TravelMapFact[]; visits?: PlaceVisit[]; who?: number | null } = {}) =>
  renderToStaticMarkup(createElement(PlacesMap, {
    view, members: MEMBERS, visits: extra.visits ?? [], who: extra.who ?? null, facts: extra.facts ?? [], cityFacts,
  }));

describe('PL4-M1: the Chicago anchor (latitude first) equals the generated label point', () => {
  it('projects the list record onto the US map where mapUsCities put Chicago', () => {
    const tuple = mapUsCities.cities.find((c) => c[0] === 'Chicago');
    const anchor = cityAnchor(mapUs, { parentKind: 'state', lat: CHICAGO.lat, lon: CHICAGO.lon });
    expect(tuple).toBeDefined();
    expect(anchor).not.toBeNull();
    expect(Math.abs((anchor as [number, number])[0] - (tuple?.[1] ?? NaN))).toBeLessThan(0.01);
    expect(Math.abs((anchor as [number, number])[1] - (tuple?.[2] ?? NaN))).toBeLessThan(0.01);
  });
  it('a swapped pair lands somewhere else entirely', () => {
    expect(cityAnchor(mapUs, { parentKind: 'state', lat: CHICAGO.lon, lon: CHICAGO.lat })).toBeNull();
  });
});

describe('PL4-M2: a city off the US view is not drawn there', () => {
  it('projects a non-US point to null and draws no row', () => {
    expect(cityAnchor(mapUs, { parentKind: 'state', lat: 48.86, lon: 2.35 })).toBeNull();
    expect(layoutCityPins(mapUs, [fact({ lat: 48.86, lon: 2.35 })], null)).toEqual([]);
  });
  it('never draws a country-parent city on the US view, even one near the border', () => {
    expect(layoutCityPins(mapUs, [fact({ parentKind: 'country', code: 'MX', lat: 32.5, lon: -117.0 })], null)).toEqual([]);
    expect(render('us', [fact({ parentKind: 'country', code: 'MX', lat: 32.5, lon: -117.0 })])).not.toContain('data-city-pin');
  });
});

describe('PL4-M3: the world view draws every resolved city', () => {
  it('draws state and country cities alike', () => {
    const facts = [fact({}), fact({ name: 'Zqville', parentKind: 'country', code: 'FR', lat: 45.1, lon: 4.2 }), fact({ name: 'Zqtown', parentKind: 'country', code: 'IL', lat: 31.5, lon: 34.9 })];
    const rows = layoutCityPins(mapWorld, facts, null);
    expect(rows).toHaveLength(3);
    for (const r of rows) {
      expect(Number.isFinite(r.anchorX) && Number.isFinite(r.anchorY)).toBe(true);
    }
    // Illinois and Israel do not share a row key.
    expect(new Set(rows.map((r) => r.key)).size).toBe(3);
    expect(render('world', facts).match(/data-city-pin="visited"/g)).toHaveLength(3);
  });
});

describe('PL4-M4: markup without a city is unchanged; a city pin is its own element', () => {
  it('renders byte-identically with no cityFacts and with an empty list', () => {
    const visits: PlaceVisit[] = [{ memberId: 4, kind: 'country', code: 'FR', year: null }];
    const facts: TravelMapFact[] = [{ memberId: 4, kind: 'country', code: 'FR', status: 'visited', itemId: 1, label: null }];
    for (const view of ['world', 'us'] as const) {
      const without = renderToStaticMarkup(createElement(PlacesMap, { view, members: MEMBERS, visits, who: null, facts }));
      expect(render(view, [], { visits, facts })).toBe(without);
    }
  });
  it('gives a city pin data-city-pin and never data-pin or data-plan-pin', () => {
    const html = render('us', [fact({}), fact({ memberId: 9, status: 'planned' })]);
    const pins = html.match(/<span[^>]*data-city-pin="[^"]*"[^>]*>/g) ?? [];
    expect(pins).toHaveLength(2);
    for (const p of pins) {
      expect(p).not.toMatch(/data-pin=|data-plan-pin/);
    }
    expect(html).not.toMatch(/data-pin=""/);
    expect(html).toContain('data-city-pin="planned"');
  });
});

describe('PL4-M5: a pinless parent draws no pin of its own', () => {
  it('shades the parent but draws only the city pin', () => {
    const facts: TravelMapFact[] = [{ memberId: 4, kind: 'state', code: 'IL', status: 'visited', itemId: 1, label: '2001', pinless: true }];
    const visits = travelVisits(facts);
    expect(pinnedVisits(visits, facts)).toEqual([]);
    const html = render('us', [fact({})], { visits, facts });
    expect(html).not.toMatch(/data-pin=""[^>]*data-code="IL"/);
    expect(html).toMatch(/data-outline="IL"[^>]*data-visited="1"/);
    expect(html).toContain('data-city-pin="visited"');
  });
  it('draws the parent pin when the fact is not pinless, and a pinless planned fact draws no hollow pin', () => {
    const plain: TravelMapFact[] = [{ memberId: 4, kind: 'state', code: 'IL', status: 'visited', itemId: 1, label: '2001' }];
    expect(render('us', [fact({})], { visits: travelVisits(plain), facts: plain })).toMatch(/data-pin=""[^>]*data-code="IL"/);
    const planned: TravelMapFact[] = [{ memberId: 4, kind: 'state', code: 'IL', status: 'planned', itemId: 1, label: null, pinless: true }];
    expect(travelHollowPins(planned, null)).toEqual([]);
  });
});

describe('PL4-M6: the who filter keeps only that member\'s city pins', () => {
  it('filters rows and pins', () => {
    const facts = [fact({}), fact({ memberId: 9 }), fact({ memberId: 9, name: 'Zqville', lat: 39.0, lon: -89.0 })];
    expect(layoutCityPins(mapUs, facts, 4).flatMap((r) => r.pins.map((p) => p.memberId))).toEqual([4]);
    expect(layoutCityPins(mapUs, facts, 9)).toHaveLength(2);
    const html = render('us', facts, { who: 4 });
    expect(html.match(/data-city-pin=/g)).toHaveLength(1);
    expect(html).toContain('data-member="4"');
  });
  it('dedupes visited over planned for one member, and orders a row by member id', () => {
    const facts = [fact({ memberId: 9, status: 'planned' }), fact({ memberId: 4, status: 'planned' }), fact({ memberId: 4 })];
    const [row] = layoutCityPins(mapUs, facts, null);
    expect(row.pins.map((p) => [p.memberId, p.planned === true])).toEqual([[4, false], [9, true]]);
    expect(row.pins[1].offset - row.pins[0].offset).toBe(PIN_STEP_PX);
  });
});

describe('PL4-M7: an unresolved city draws no pin and leaks no coordinates', () => {
  it('has no city fact, so no row; the map markup carries no data-city-pin', () => {
    // An unresolved city reaches the map only as its parent's regular fact (no cityFacts entry).
    const facts: TravelMapFact[] = [{ memberId: 4, kind: 'state', code: 'IL', status: 'visited', itemId: 1, label: null }];
    const html = render('us', [], { visits: travelVisits(facts), facts });
    expect(html).not.toContain('data-city-pin');
    expect(html).not.toMatch(/"lat"|"lon"/);
  });
});

describe('PL4-M8: city pin rows count as drawn rows for label avoidance', () => {
  it('moves or drops the Chicago label from level 1 when a city pin sits on it', () => {
    const rows = layoutCityPins(mapUs, [fact({ name: 'Chicago', lat: CHICAGO.lat, lon: CHICAGO.lon })], null);
    const clear = citiesClearOfPins(mapUsCities.cities, drawnRows(rows, new Set([4, 9])), CITY_ZOOMS, PIN_PX, PIN_STEP_PX);
    const chicago = clear.find((c) => c[0] === 'Chicago');
    expect(chicago === undefined || chicago[3] > 1).toBe(true);
    const tier1 = (html: string) => html.slice(html.indexOf('data-tier="1"'), html.indexOf('data-tier="2"'));
    expect(tier1(render('us', []))).toContain('>Chicago<');
    expect(tier1(render('us', [fact({ name: 'Chicago', lat: CHICAGO.lat, lon: CHICAGO.lon })]))).not.toContain('>Chicago<');
  });
});

describe('PL4-M9: city pins are outside the level-gated label groups', () => {
  it('sits after the city layer, never inside a data-tier group, and shows from city level 1 up', () => {
    const html = render('world', [fact({})]);
    const layerEnd = html.indexOf('</svg>', html.indexOf('data-city-layer'));
    expect(html.indexOf('data-city-pin')).toBeGreaterThan(layerEnd);
    expect(html.slice(html.indexOf('data-city-layer'), layerEnd)).not.toContain('data-city-pin');
    const row = html.match(/<span[^>]*data-city-row=""[^>]*>/)?.[0] ?? '';
    expect(row).toMatch(/\bhidden\b/);
    for (const level of [1, 2, 3, 4]) expect(row).toContain(`[[data-city-level=&#x27;${level}&#x27;]_&amp;]:flex`);
    expect(row).not.toContain('[[data-city-level=&#x27;0&#x27;]');
    expect(row).toContain('[scale:calc(1/var(--map-z,1))]');
  });
  it('gives each row a tooltip naming the city and linking each member\'s item', () => {
    const facts = [fact({}), fact({ memberId: 9, status: 'planned', itemId: 7, label: 'Jun 2099' })];
    const rows = layoutCityPins(mapUs, facts, null);
    const tips = cityPinTips(rows, MEMBERS, facts);
    expect(Object.keys(tips)).toEqual([cityRowKey(facts[0])]);
    expect(tips[cityRowKey(facts[0])]).toMatchObject({
      place: 'Zqtown, Illinois',
      lines: [{ memberId: 4, detail: 'Visited 2001', itemId: 1, planned: false }, { memberId: 9, detail: 'Planned Jun 2099', itemId: 7, planned: true }],
    });
    expect(cityRowKey({ parentKind: 'state', code: 'IL', name: 'Zq"town\\' })).not.toMatch(/["\\]/);
  });
});

describe('PL4-M2/M3: the US view keeps its insets, and every view keeps a planned city', () => {
  it('draws a city in an Alaska inset on the US view', () => {
    const anchorage = CITY_LIST.find((c) => c.name === 'Anchorage' && c.code === 'AK');
    expect(anchorage).toBeDefined();
    const rows = layoutCityPins(mapUs, [fact({ name: 'Anchorage', code: 'AK', lat: anchorage?.lat ?? 0, lon: anchorage?.lon ?? 0 })], null);
    expect(rows).toHaveLength(1);
  });
  it('draws a planned-only city as a hollow pin on the world view', () => {
    const [row] = layoutCityPins(mapWorld, [fact({ status: 'planned' })], null);
    expect(row.pins).toEqual([{ memberId: 4, offset: 0, planned: true }]);
  });
});

describe('PL4-M4: the diamond markup', () => {
  it('fills a visited pin and outlines a planned one, in the member colour, rotated', () => {
    const html = render('world', [fact({}), fact({ memberId: 9, status: 'planned' })]);
    expect(html).toMatch(/data-city-pin="visited"[^>]*><span aria-hidden="true" style="background-color:#[0-9a-f]{6}"[^>]*rotate-45/);
    expect(html).toMatch(/data-city-pin="planned"[^>]*><span aria-hidden="true" style="border-color:#[0-9a-f]{6}"[^>]*rotate-45[^"]*border-\[2.5px\]/);
  });
  it('sizes the pin box 16 px, the same as every pin', () => {
    const html = render('world', [fact({})]);
    expect(html).toMatch(/data-city-pin="visited"[^>]*class="flex h-4 w-4 shrink-0/);
    expect(PIN_PX).toBe(16);
  });
});
