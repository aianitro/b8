// PL6-U1 to PL6-U8 (plan/tasks/PL6-travel-antarctica/SPEC.md "Named test cases", R2, R10, R11, R14): Antarctica in the
// travel item form, the City parent choice, the counts, the chips and the item page. The components are rendered to static
// markup with fabricated items and members; no request is made.
//
// TR1ac (plan/tasks/TR1ac-one-place-search/SPEC.md) replaced the catalog picker with one search field: U1 now asserts the
// search's Antarctica row, and U6 counts the fields of the search (`TripPlaceAdder`) and the typed-town fields.
//
// FABRICATED: towns "Zqtown" and "Zqville", members and items named `ZQPL6 …`.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PLACE_TERRITORY_COUNT, type PlaceMember } from '@b8/contracts/places';
import { PLACE_COUNTRIES } from '@b8/contracts/placesCatalog';
import { PLACE_TERRITORIES } from '@b8/contracts/placesTerritories';
import { travelPlaceLabel } from '@b8/contracts/travel';
import type { TripDetail } from '@b8/contracts/trips';
import { CITY_PARENT_TERRITORIES, CityTypedFields, TERRITORY_PARENT_PREFIX } from '@/components/CityPlacePicker';
import TripPlaceAdder, { PlaceSearchOption } from '@/components/TripPlaceAdder';
import PlacesMembers from '@/components/PlacesMembers';
import TripItemForm from '@/components/TripItemForm';
import TripItemHeader from '@/components/TripItemHeader';
import { placesLine } from '@/components/TripItemsList';
import { countryFlag, placeFlag } from './flag';
import { countsText, mapLabel } from './pins';
import { mergePlaceResults, searchCatalog } from './placeSearch';
import { stripRegions } from '@/lib/travel/regionsStrip';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const noop = () => {};
/** U+1F1E6 U+1F1F6: the regional indicators A and Q. */
const AQ_FLAG = String.fromCodePoint(0x1f1e6, 0x1f1f6);
const fields = (html: string) => html.match(/<(input|select|textarea)\b[^>]*>/g) ?? [];
const adder = () => renderToStaticMarkup(createElement(TripPlaceAdder, { busy: false, onAddPlace: () => null, onAddCity: () => null }));
const typedFields = (country: string) => renderToStaticMarkup(createElement(CityTypedFields, {
  name: '', country, state: '', busy: false, error: null, onName: noop, onCountry: noop, onState: noop, onAdd: noop,
}));
const TERRITORY_GROUP = /<optgroup label="Territories" data-city-territories="">[\s\S]*?<\/optgroup>/;
const counts = (territories: number) => ({ countries: 3, states: 1, parks: 2, territories, cities: 4 });

describe('PL6-U1: the search finds Antarctica as a territory, with its flag (TR1ac)', () => {
  it('every territory, AQ among them, is a territory hit of the search', () => {
    const found = PLACE_TERRITORIES.filter((t) => searchCatalog(t.name).some((h) => h.key === `territory:${t.code}`));
    expect(found).toHaveLength(47);
  });
  it('the row reads the flag, "Antarctica" and the word Country', () => {
    const [row] = mergePlaceResults('antarctica', null);
    expect(row.key).toBe('territory:AQ');
    const html = renderToStaticMarkup(createElement(PlaceSearchOption, { row, id: 'o', active: false, busy: false, onPick: noop }));
    expect(html).toContain(`${AQ_FLAG}</span><span class="min-w-0 flex-1 break-words">Antarctica</span><span class="shrink-0 text-xs text-gray-400">Country</span>`);
  });
  it('Antarctica is never a country row', () => {
    expect(searchCatalog('antarctica').some((h) => h.key === 'country:AQ')).toBe(false);
    expect(PLACE_COUNTRIES.some((c) => c.code === 'AQ')).toBe(false);
  });
});

describe('PL6-U2: flag and label', () => {
  it('the flag is U+1F1E6 U+1F1F6, built from the code, for the territory kind', () => {
    expect([...AQ_FLAG].map((c) => c.codePointAt(0))).toEqual([0x1f1e6, 0x1f1f6]);
    expect(placeFlag({ kind: 'territory', code: 'AQ' })).toBe(AQ_FLAG);
    expect(countryFlag('AQ')).toBe(AQ_FLAG);
  });
  it('the label is "Antarctica", in a chip and in an item list line', () => {
    expect(travelPlaceLabel({ kind: 'territory', code: 'AQ' })).toBe('Antarctica');
    expect(placesLine({ places: [{ kind: 'territory', code: 'AQ' }] })).toBe(`${AQ_FLAG} Antarctica`);
    const form = renderToStaticMarkup(createElement(TripItemForm, { item: null, members: [], today: '2050-01-01', onDone: noop, initialPlaces: [{ kind: 'territory', code: 'AQ' }] }));
    expect(form).toContain(`${AQ_FLAG}</span>Antarctica`);
  });
});

describe('PL6-U3: the City parent group omits Antarctica and keeps every other territory', () => {
  it('the rendered group', () => {
    const group = TERRITORY_GROUP.exec(typedFields(''))?.[0] ?? '';
    const values = [...group.matchAll(/<option value="([^"]+)">/g)].map((m) => m[1]);
    expect(values).not.toContain('t:AQ');
    expect(values).toContain('t:PF');
    expect(values).toContain('t:PR');
    expect(values).toHaveLength(PLACE_TERRITORY_COUNT - 1);
    expect(group).not.toContain('Antarctica');
  });
  it('the list the group is drawn from comes from the contract, in catalog order', () => {
    expect(CITY_PARENT_TERRITORIES.map((t) => t.code)).toEqual(PLACE_TERRITORIES.map((t) => t.code).filter((c) => c !== 'AQ'));
    // The picker filters by the contract's schema, not by a code of its own.
    const src = read('components/CityPlacePicker.tsx');
    expect(src).toContain('TripCityTypedRequestSchema.safeParse');
    expect(src.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '')).not.toMatch(/'AQ'/);
    expect(`${TERRITORY_PARENT_PREFIX}AQ`).toBe('t:AQ');
  });
});

describe('PL6-U4: countsText reads "n of 47 territories"', () => {
  it('a real count and a real 0', () => {
    expect(countsText({ counts: counts(1) }).territories).toBe('1 of 47 territories');
    expect(countsText({ counts: counts(0) }).territories).toBe('0 of 47 territories');
    expect(countsText({ counts: counts(1) }).countries).toBe('4 of 242 countries');
  });
  it('"of 47" is derived from the catalog, never typed in the code', () => {
    expect(PLACE_TERRITORY_COUNT).toBe(PLACE_TERRITORIES.length);
    expect(read('lib/places/pins.ts').replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\b4[67]\b/);
  });
});

describe('PL6-U5: chips and screen-reader text', () => {
  const members: PlaceMember[] = [{ id: 4, displayName: 'ZQPL6 Ann', pinColor: 'blue', counts: counts(1) }];
  it('the chip shows the count after the countries, short and in full', () => {
    const html = renderToStaticMarkup(createElement(PlacesMembers, { members }));
    expect(html).toMatch(/<span aria-hidden="true" class="[^"]*">4 · 1 · 2<\/span><span data-counts="4" class="sr-only">4 of 242 countries · 1 of 51 states · 2 of 63 parks<\/span>/);
  });
  it('the World name carries it, the US name does not', () => {
    expect(mapLabel('world', members)).toContain('4 of 242 countries.');
    expect(mapLabel('us', members)).not.toContain('territor');
  });
});

describe('PL6-U6: no new field; the fields touched keep text-base sm:text-sm', () => {
  it('the typed-town fields hold 3 fields (name, country, state) and the search 1 (TR1ac); the old picker is gone', () => {
    const count = (f: string) => (read(f).match(/<(input|select|textarea)\b/g) ?? []).length;
    expect(count('components/CityPlacePicker.tsx')).toBe(3);
    expect(count('components/TripPlaceAdder.tsx')).toBe(1);
    expect(existsSync(join(WEB, 'components', 'PlacePlanPlace.tsx'))).toBe(false);
  });
  it('every rendered field of the search, the parent choice and the form is 16 px on a phone', () => {
    const form = renderToStaticMarkup(createElement(TripItemForm, { item: null, members: [], today: '2050-01-01', onDone: noop, initialPlaces: [{ kind: 'territory', code: 'AQ' }] }));
    const all = [...fields(adder()), ...fields(typedFields('t:PF')), ...fields(form)];
    expect(all.length).toBeGreaterThanOrEqual(5);
    for (const f of all) expect(f).toContain('text-base sm:text-sm');
  });
});

describe('PL6-U7: an item page lists Antarctica among the territories', () => {
  it('after parks, with its flag', () => {
    const trip: TripDetail = {
      id: 7, name: 'ZQPL6 Item', note: null, precision: 'year', start: '2001', end: '2001',
      periodStart: '2001-01-01', periodEnd: '2001-12-31', periodLabel: '2001', spansTwoYears: false, tab: 'past',
      went: false, needsConfirm: false,
      places: [{ kind: 'country', code: 'CL' }, { kind: 'park', code: 'yose' }, { kind: 'territory', code: 'AQ' }, { kind: 'territory', code: 'FK' }],
      cities: [], memberIds: [], estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
      lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
    };
    const html = stripRegions(renderToStaticMarkup(createElement(TripItemHeader, { trip, members: [], today: '2050-01-01' })));
    const text = html.replace(/<[^>]+>/g, '|');
    const order = ['Chile', 'Yosemite', 'Antarctica', 'Falkland'].map((n) => text.indexOf(n));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain(`${AQ_FLAG}</span><span class="min-w-0 break-words">Antarctica</span>`);
  });
});

describe('PL6-U8: the new test files name no owner town', () => {
  const FILES = ['lib/places/antarcticaMap.test.ts', 'lib/places/antarcticaUi.test.ts', 'app/api/v1/trips/antarctica.test.ts'];
  const problems = (src: string): string[] => {
    const out: string[] = [];
    for (const m of src.matchAll(/(?:name|city|town|displayName): '([^']+)'/g)) {
      const v = m[1];
      const ok = /^Zq/i.test(v) || /^ZQPL[0-9A-Z]* /.test(v) || PLACE_TERRITORIES.some((t) => t.name === v)
        || PLACE_COUNTRIES.some((c) => c.name === v) || v === 'Town'
        // The one bundled city the integration test names: a capital of the public extract, never a household's town.
        || v === 'Papeete';
      if (!ok) out.push(v);
    }
    if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/.test(src)) out.push('an e-mail address');
    return out;
  };
  for (const f of FILES) {
    it(f, () => {
      expect(problems(read(f)), f).toEqual([]);
    });
  }
  it('the scan sees a real town', () => {
    // Built from parts, so this file's own scan does not see the control.
    const q = "'";
    expect(problems(`const x = { name: ${q}Springfield${q} };`)).toEqual(['Springfield']);
  });
});
