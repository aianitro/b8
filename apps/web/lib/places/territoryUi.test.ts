// PL5-U1 to PL5-U12 (plan/tasks/PL5-travel-territories/SPEC.md "Named test cases", R9, R10): territories in the travel
// item form, the counts, the flags and labels, and the item page. The components are rendered to static markup with
// fabricated items and members; no request is made.
//
// U10 PINS THE EXISTING MARKUP TO THE TREE BEFORE PL5 (`5b41e1c`). The hashes below are of `CityTypedFields` as it
// rendered there (rendered from `git show 5b41e1c:<file>` on 2026-12-30, the same props as here). The renders here must
// equal them once the territory addition is removed (the Territories group of the parent choice), and only that.
//
// TR1ac (plan/tasks/TR1ac-one-place-search/SPEC.md) replaced the catalog picker and the city results list with one search
// field (`TripPlaceAdder`, matching in `placeSearch.ts`): U1, U2 and U6's row now assert the territory rows of that search,
// and U10 keeps only its three `CityTypedFields` hashes, which prove the typed-town fields were reused byte for byte.
//
// FABRICATED: towns "Zqtown" and "Zqville", members and items named `ZQPL5 …`.

import { PLACE_COUNTRIES } from '@b8/contracts/placesCatalog';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PLACE_TERRITORY_COUNT, type PlaceMember } from '@b8/contracts/places';
import { PLACE_TERRITORIES } from '@b8/contracts/placesTerritories';
import { travelPlaceLabel } from '@b8/contracts/travel';
import type { TripDetail } from '@b8/contracts/trips';
import { CityTypedFields, TERRITORY_PARENT_PREFIX, typedCity } from '@/components/CityPlacePicker';
import TripPlaceAdder, { PlaceSearchOption, type PlaceOptionRow } from '@/components/TripPlaceAdder';
import PlacesMembers from '@/components/PlacesMembers';
import TripItemForm from '@/components/TripItemForm';
import TripItemHeader from '@/components/TripItemHeader';
import { placesLine } from '@/components/TripItemsList';
import { countryFlag, placeFlag } from './flag';
import { countsText, mapLabel } from './pins';
import { mergePlaceResults, searchCatalog } from './placeSearch';
import { cityFlag, cityText } from '../travel/travelPage';
import { stripRegions } from '@/lib/travel/regionsStrip';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const noop = () => {};
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const flagOf = (code: string) => String.fromCodePoint(0x1f1e6 + code.charCodeAt(0) - 65, 0x1f1e6 + code.charCodeAt(1) - 65);
const fields = (html: string) => html.match(/<(input|select|textarea)\b[^>]*>/g) ?? [];
const option = (row: PlaceOptionRow) => renderToStaticMarkup(createElement(PlaceSearchOption, { row, id: 'o', active: false, busy: false, onPick: noop }));
const adder = () => renderToStaticMarkup(createElement(TripPlaceAdder, { busy: false, onAddPlace: () => null, onAddCity: () => null }));
const typedFields = (country: string) => renderToStaticMarkup(createElement(CityTypedFields, {
  name: '', country, state: '', busy: false, error: null, onName: noop, onCountry: noop, onState: noop, onAdd: noop,
}));
const TERRITORY_GROUP = /<optgroup label="Territories" data-city-territories="">[\s\S]*?<\/optgroup>/;

const counts = (territories: number) => ({ countries: 3, states: 1, parks: 2, territories, cities: 4 });

describe('PL5-U1: territories are found by the one search and read as countries (PL5a, TR1ac)', () => {
  it('every one of the 47 territories is reachable by its name, as a territory hit', () => {
    for (const t of PLACE_TERRITORIES) {
      expect(searchCatalog(t.name).some((h) => h.key === `territory:${t.code}` && h.kind === 'territory' && h.code === t.code), t.code).toBe(true);
    }
    expect(PLACE_TERRITORIES).toHaveLength(PLACE_TERRITORY_COUNT);
  });
  it('countries and territories are merged by name in one group', () => {
    const keys = searchCatalog('fr').map((h) => h.key);
    expect(keys.slice(0, 3)).toEqual(['country:FR', 'territory:GF', 'territory:PF']);
  });
  it('the territory:PF row shows the PF flag and the word Country', () => {
    const [row] = mergePlaceResults('french polynesia', null);
    expect(row.key).toBe('territory:PF');
    const html = option(row);
    expect(html).toContain('data-place-result="territory:PF"');
    expect(html).toContain('data-place-result-kind="country"');
    expect(html).toContain(`${flagOf('PF')}</span><span class="min-w-0 flex-1 break-words">French Polynesia</span><span class="shrink-0 text-xs text-gray-400">Country</span>`);
    expect(html).not.toContain('Territory');
  });
});

describe('PL5-U2: a territory is sent as a territory, never as a country', () => {
  it('no territory code comes back as a country hit', () => {
    for (const t of PLACE_TERRITORIES) expect(searchCatalog(t.name).some((h) => h.key === `country:${t.code}` && h.name === t.name)).toBe(false);
  });
  it('a catalog pick sends the hit\'s own kind (source)', () => {
    expect(readFileSync(join(WEB, 'components/TripPlaceAdder.tsx'), 'utf8')).toContain('onAddPlace({ kind: row.kind, code: row.code })');
  });
});

describe('PL5-U3: countsText reads "N of 47 territories", right after the countries', () => {
  it('a real count and a real 0', () => {
    expect(countsText({ counts: counts(2) }).territories).toBe('2 of 47 territories');
    expect(countsText({ counts: counts(0) }).territories).toBe('0 of 47 territories');
  });
  it('the other texts keep their wording, and territories is the key after countries', () => {
    const t = countsText({ counts: counts(2) });
    expect(Object.keys(t)).toEqual(['countries', 'territories', 'states', 'parks', 'cities']);
    expect(t.countries).toBe('5 of 242 countries');
    expect([t.states, t.parks, t.cities]).toEqual(['1 of 51 states', '2 of 63 parks', '4 cities']);
  });
});

describe('PL5-U4: chips and the map name show the territory count', () => {
  const members: PlaceMember[] = [{ id: 4, displayName: 'ZQPL5 Ann', pinColor: 'blue', counts: counts(2) }];
  it('the chip shows it after the countries, short and in full', () => {
    const html = renderToStaticMarkup(createElement(PlacesMembers, { members }));
    expect(html).toMatch(/<span aria-hidden="true" class="[^"]*">5 · 1 · 2<\/span><span data-counts="4" class="sr-only">5 of 242 countries · 1 of 51 states · 2 of 63 parks<\/span>/);
    expect(html).not.toContain('Counts are');
  });
  it('the World name carries it and the US name does not', () => {
    expect(mapLabel('world', members)).toContain('5 of 242 countries.');
    expect(mapLabel('us', members)).not.toContain('territor');
  });
});

describe('PL5-U5: flag and label strings for a territory', () => {
  it('placeFlag gives a territory its own flag, as a country', () => {
    expect(placeFlag({ kind: 'territory', code: 'PF' })).toBe(flagOf('PF'));
    expect(placeFlag({ kind: 'territory', code: 'XK' })).toBe(flagOf('XK'));
    expect(countryFlag('XK')).toBe(flagOf('XK'));
    expect(placeFlag({ kind: 'state', code: 'MS' })).toBeNull();
  });
  it('the label is the catalog name, with no typed part', () => {
    expect(travelPlaceLabel({ kind: 'territory', code: 'PF' })).toBe('French Polynesia');
    expect(travelPlaceLabel({ kind: 'territory', code: 'MS' })).toBe('Montserrat');
    expect(travelPlaceLabel({ kind: 'state', code: 'MS' })).toBe('Mississippi');
    expect(placesLine({ places: [{ kind: 'territory', code: 'CW' }] })).toBe(`${flagOf('CW')} Curaçao`);
  });
});

describe('PL5-U6: City mode offers the territories as a third group of parents', () => {
  // PL6: every territory but Antarctica, which is a territory and not a city parent.
  it('the parent choice holds the countries, then a Territories group with every territory but AQ as t:<code>', () => {
    const html = typedFields('');
    const group = TERRITORY_GROUP.exec(html)?.[0] ?? '';
    expect([...group.matchAll(/<option value="([^"]+)">/g)].map((m) => m[1]))
      .toEqual(PLACE_TERRITORIES.filter((t) => t.code !== 'AQ').map((t) => `${TERRITORY_PARENT_PREFIX}${t.code}`));
    expect(html.indexOf('<option value="ZW">')).toBeLessThan(html.indexOf('<optgroup label="Territories"'));
    expect(group).toContain(`<option value="t:PF">${flagOf('PF')} French Polynesia</option>`);
  });
  it('a territory city row of the search is at least 44 px tall on a phone, with its flag (TR1ac)', () => {
    const [row] = mergePlaceResults('papeete', [{ key: 't:PF:-1753:-14957', name: 'Papeete', parentKind: 'territory', code: 'PF', label: 'Papeete, French Polynesia' }]);
    const html = option(row);
    expect(html).toMatch(/<button type="button" role="option" id="o" data-place-result="city:t:PF:-1753:-14957" data-place-result-kind="city" aria-selected="false" class="[^"]*min-h-11[^"]*">/);
    expect(html).toContain(`${flagOf('PF')}</span><span class="min-w-0 flex-1 break-words">Papeete, French Polynesia</span><span class="shrink-0 text-xs text-gray-400">City</span>`);
  });
  it('choosing a territory opens no US state choice', () => {
    expect(typedFields('t:PR')).not.toContain('data-city-field="state"');
    expect(typedFields('US')).toContain('data-city-field="state"');
  });
});

describe('PL5-U7: a US city still needs a state; a territory parent is its own kind', () => {
  it('typedCity', () => {
    expect(typedCity('Zqtown', 'US', '')).toBeNull();
    expect(typedCity('Zqtown', 'US', 'IL')).toEqual({ name: 'Zqtown', parentKind: 'state', code: 'IL' });
    expect(typedCity('Zqtown', 't:PR', '')).toEqual({ name: 'Zqtown', parentKind: 'territory', code: 'PR' });
    expect(typedCity('Zqtown', 't:MS', '')).toEqual({ name: 'Zqtown', parentKind: 'territory', code: 'MS' });
    expect(typedCity('Zqtown', 'FR', '')).toEqual({ name: 'Zqtown', parentKind: 'country', code: 'FR' });
    expect(typedCity('Zqtown', '', '')).toBeNull();
  });
  it('Puerto Rico is never offered as a country', () => {
    expect(typedFields('')).not.toContain('<option value="PR">');
  });
});

describe('PL5-U8: a city under a territory reads "<name>, <territory name>" with its flag', () => {
  it('cityText and cityFlag', () => {
    expect(cityText({ name: 'Zqtown', parentKind: 'territory', code: 'PF' })).toBe(`${flagOf('PF')} Zqtown, French Polynesia`);
    expect(cityFlag({ parentKind: 'territory', code: 'GL' })).toBe(flagOf('GL'));
    expect(cityText({ name: 'Zqville', parentKind: 'territory', code: 'MS' })).toBe(`${flagOf('MS')} Zqville, Montserrat`);
  });
});

describe('PL5-U9: fields are text-base sm:text-sm', () => {
  it('in the search field and in the parent choice', () => {
    const all = [...fields(adder()), ...fields(typedFields('t:PF'))];
    expect(all.length).toBeGreaterThanOrEqual(3);
    for (const f of all) expect(f).toContain('text-base sm:text-sm');
  });
  it('the form renders every field 16 px on a phone', () => {
    const html = renderToStaticMarkup(createElement(TripItemForm, { item: null, members: [], today: '2050-01-01', onDone: noop, initialPlaces: [{ kind: 'territory', code: 'PF' }] }));
    for (const f of fields(html)) expect(f).toContain('text-base sm:text-sm');
    expect(html).toContain(`${flagOf('PF')}</span>French Polynesia`);
  });
});

describe('PL5-U10: the typed-town (city) markup is byte-identical', () => {
  const HEAD: Record<string, string> = {
    'city ""': 'e0705e2e50510b361d7f52365c84684cd55f64958751fb79ca1fa387344a5daf',
    'city "FR"': '163562e16e515c028e2792f771a1f8ad4f8baba148bc899e379d745f2f6f9413',
    'city "US"': 'fb349e20297e91f4dc50dab1c64b8099611094cb41518de87d9b413b09f928f6',
  };
  for (const country of ['', 'FR', 'US']) {
    it(`CityTypedFields with country ${JSON.stringify(country)}`, () => {
      const html = typedFields(country);
      expect(TERRITORY_GROUP.test(html)).toBe(true);
      // The United States is pinned first under the placeholder; put it back in catalog order before hashing.
      const us = /<option value="US"(?: selected="")?>[^<]*<\/option>/.exec(html)?.[0] ?? '';
      expect(html.indexOf(us)).toBe(html.indexOf('Choose a country</option>') + 'Choose a country</option>'.length);
      const next = PLACE_COUNTRIES[PLACE_COUNTRIES.findIndex((c) => c.code === 'US') + 1].code;
      const catalogOrder = html.replace(us, '').replace(`<option value="${next}">`, `${us}<option value="${next}">`);
      expect(sha(catalogOrder.replace(TERRITORY_GROUP, ''))).toBe(HEAD[`city ${JSON.stringify(country)}`]);
    });
  }
});

describe('PL5-U11: the item page lists territories after parks', () => {
  it('in the contract order', () => {
    const trip: TripDetail = {
      id: 7, name: 'ZQPL5 Item', note: null, precision: 'year', start: '2001', end: '2001',
      periodStart: '2001-01-01', periodEnd: '2001-12-31', periodLabel: '2001', spansTwoYears: false, tab: 'past',
      went: false, needsConfirm: false,
      places: [{ kind: 'country', code: 'FR' }, { kind: 'state', code: 'MS' }, { kind: 'park', code: 'yose' }, { kind: 'territory', code: 'MS' }, { kind: 'territory', code: 'PF' }],
      cities: [{ name: 'Zqtown', parentKind: 'territory', code: 'PF', source: 'unresolved', onList: true }],
      memberIds: [], estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
      lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
    };
    const html = stripRegions(renderToStaticMarkup(createElement(TripItemHeader, { trip, members: [], today: '2050-01-01' })));
    const text = html.replace(/<[^>]+>/g, '|');
    const order = ['France', 'Mississippi', 'Yosemite', 'Montserrat', 'French Polynesia'].map((n) => text.indexOf(n));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain(`${flagOf('PF')}</span><span class="min-w-0 break-words">French Polynesia</span>`);
  });
});

describe('PL5-U12: the new test files name no real town and no contact', () => {
  it('source scan', () => {
    const files = [
      'lib/places/territoryMap.test.ts', 'lib/places/territoryUi.test.ts', 'app/api/v1/trips/territories.test.ts',
    ];
    for (const f of files) {
      const src = readFileSync(join(WEB, f), 'utf8');
      // Every typed town is a fabricated Zq… name, a territory's own name or a famous bundled city.
      for (const m of src.matchAll(/(?:name|city|town): '([^']+)'/g)) {
        const v = m[1];
        // Bundled-list cities named are famous capitals and main cities of the extract, never a household's town.
        const famous = ['Papeete', 'San Juan', 'Hong Kong', 'Taipei', 'Pristina'].includes(v);
        const fabricated = /^Zq/i.test(v) || /^ZQPL5 /.test(v) || famous || PLACE_TERRITORIES.some((t) => t.name === v);
        expect(fabricated, `${f}: ${v}`).toBe(true);
      }
      expect(src, f).not.toMatch(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/);
      expect(src, f).not.toMatch(/User-Agent['"]?\s*[:,]\s*['"][^'"]*(?:@|https?:)/i);
    }
  });
});
