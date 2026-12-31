// PL5-U1 to PL5-U12 (plan/tasks/PL5-travel-territories/SPEC.md "Named test cases", R9, R10): territories in the travel
// item form, the counts, the flags and labels, and the item page. The components are rendered to static markup with
// fabricated items and members; no request is made.
//
// U10 PINS THE EXISTING MARKUP TO THE TREE BEFORE PL5 (`5b41e1c`). The hashes below are of `PlacePlanPlace` and
// `CityTypedFields` as they rendered there (rendered from `git show 5b41e1c:<file>` on 2026-12-30, the same props as here).
// The renders here must equal them once the territory additions are removed (the Territory kind option, the Territories
// group of the parent choice), and only those.
//
// FABRICATED: towns "Zqtown" and "Zqville", members and items named `ZQPL5 …`.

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
import { CityResults, CityTypedFields, TERRITORY_PARENT_PREFIX, typedCity } from '@/components/CityPlacePicker';
import PlacePlanPlace, { KINDS_FOR_MODE } from '@/components/PlacePlanPlace';
import PlacesMembers from '@/components/PlacesMembers';
import TripItemForm from '@/components/TripItemForm';
import TripItemHeader from '@/components/TripItemHeader';
import { placesLine } from '@/components/TripItemsList';
import { countryFlag, placeFlag } from './flag';
import { countsText, mapLabel } from './pins';
import { cityFlag, cityText } from '../travel/travelPage';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const noop = () => {};
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const flagOf = (code: string) => String.fromCodePoint(0x1f1e6 + code.charCodeAt(0) - 65, 0x1f1e6 + code.charCodeAt(1) - 65);
const fields = (html: string) => html.match(/<(input|select|textarea)\b[^>]*>/g) ?? [];
const picker = (mode: 'catalog' | 'typed', kind: 'country' | 'state' | 'park' | 'territory') => renderToStaticMarkup(createElement(PlacePlanPlace, {
  mode, kind, code: '', name: '', busy: false, onMode: noop, onKind: noop, onCode: noop, onName: noop,
}));
const typedFields = (country: string) => renderToStaticMarkup(createElement(CityTypedFields, {
  name: '', country, state: '', busy: false, error: null, onName: noop, onCountry: noop, onState: noop, onAdd: noop,
}));
const TERRITORY_OPTION = '<option value="territory">Territory</option>';
const TERRITORY_GROUP = /<optgroup label="Territories" data-city-territories="">[\s\S]*?<\/optgroup>/;

const counts = (territories: number) => ({ countries: 3, states: 1, parks: 2, territories, cities: 4 });

describe('PL5-U1: territories sit in the catalog Country list (owner 2026-12-30, supersedes the Territory kind)', () => {
  it('catalog mode lists Country, US state, National park', () => {
    const html = picker('catalog', 'country');
    expect([...html.matchAll(/<option value="(country|state|park|territory)"[^>]*>([^<]+)<\/option>/g)].map((m) => m[2]))
      .toEqual(['Country', 'US state', 'National park']);
  });
  it('the Country list holds the 47 territories as t:<code>, with their flags, merged by name', () => {
    const html = picker('catalog', 'country');
    const terr = [...html.matchAll(/<option value="t:([A-Z]{2})">([^<]+)<\/option>/g)];
    expect(terr.map((m) => m[1]).sort()).toEqual(PLACE_TERRITORIES.map((t) => t.code).sort());
    expect(terr).toHaveLength(PLACE_TERRITORY_COUNT);
    expect(terr.find((m) => m[1] === 'PF')?.[2]).toBe(`${flagOf('PF')} French Polynesia`);
    const names = [...html.matchAll(/<option value="(?:t:)?[A-Z]{2}">(?:\S+ )?([^<]+)<\/option>/g)].map((m) => m[1]);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')));
    expect(names.slice(names.indexOf('France'), names.indexOf('France') + 3)).toEqual(['France', 'French Guiana', 'French Polynesia']);
  });
  it('a territory kind renders the same list, the territory selected and the Kind shown as Country', () => {
    const html = renderToStaticMarkup(createElement(PlacePlanPlace, {
      mode: 'catalog', kind: 'territory', code: 'PF', name: '', busy: false, onMode: noop, onKind: noop, onCode: noop, onName: noop,
    }));
    expect(html).toContain('<option value="t:PF" selected="">');
    expect(html).toContain('<option value="country" selected="">Country</option>');
  });
});

describe('PL5-U2: the typed-place mode offers Country and State only', () => {
  it('KINDS_FOR_MODE keeps the typed parents', () => {
    expect(KINDS_FOR_MODE.typed).toEqual(['country', 'state']);
    expect(KINDS_FOR_MODE.catalog).toEqual(['country', 'state', 'park']);
  });
  it('the typed mode renders no Territory option and no territory in its Country list', () => {
    expect(picker('typed', 'country')).not.toContain(TERRITORY_OPTION);
    expect(picker('typed', 'country')).not.toContain('value="t:');
  });
  it('switching to the typed mode moves a territory kind back to Country (source)', () => {
    // TR1w: the place picker's state moved, unchanged, from TripItemForm into TripPlaceAdder (shared with the item page).
    expect(readFileSync(join(WEB, 'components/TripPlaceAdder.tsx'), 'utf8'))
      .toContain("if (next === 'typed' && (kind === 'park' || kind === 'territory')) setKind('country');");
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
    expect(html).toContain('Counts are countries · states · parks.');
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
  it('a territory search result is an in-flow row at least 44 px tall on a phone, with its flag', () => {
    const html = renderToStaticMarkup(createElement(CityResults, {
      results: [{ key: 't:PF:-1753:-14957', name: 'Papeete', parentKind: 'territory', code: 'PF', label: 'Papeete, French Polynesia' }], busy: false, onPick: noop,
    }));
    expect(html).toContain('<ul data-city-results=""');
    expect(html).toMatch(/<button type="button" data-city-result="t:PF:-1753:-14957" class="[^"]*min-h-11[^"]*">/);
    expect(html).toContain(`${flagOf('PF')}</span><span class="min-w-0 break-words">Papeete, French Polynesia</span>`);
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
  it('in the picker with Territory and in the parent choice', () => {
    const all = [...fields(picker('catalog', 'territory')), ...fields(typedFields('t:PF'))];
    expect(all.length).toBeGreaterThanOrEqual(4);
    for (const f of all) expect(f).toContain('text-base sm:text-sm');
  });
  it('the form renders every field 16 px on a phone', () => {
    const html = renderToStaticMarkup(createElement(TripItemForm, { item: null, members: [], today: '2050-01-01', onDone: noop, initialPlaces: [{ kind: 'territory', code: 'PF' }] }));
    for (const f of fields(html)) expect(f).toContain('text-base sm:text-sm');
    expect(html).toContain(`${flagOf('PF')}</span>French Polynesia`);
  });
});

describe('PL5-U10: the existing country, state, park and city markup is byte-identical', () => {
  const HEAD: Record<string, string> = {
    'catalog country': 'baf85fedb31458f8cb51c4ad742fd1c4d1a9c3c87c895470dae48c20a3bdb679',
    'catalog state': 'f4ef0fb2b10af03454c538169bcd50083d9e4bf54e4a34f800d31977c64f5ac8',
    'catalog park': 'f8b979e94fa88bf1ba6eedfadb4d7f045f4f022a60970de27701f2c2e09e60ad',
    'typed country': '1578053eb64a300c1c453dfcb2fd15658957e1f20d19ff3526fae7a078c3a306',
    'typed state': '49ac12430f2993486913734704f764255e538c3cc109d73ca7748eb8e41976b9',
    'city ""': 'e0705e2e50510b361d7f52365c84684cd55f64958751fb79ca1fa387344a5daf',
    'city "FR"': '163562e16e515c028e2792f771a1f8ad4f8baba148bc899e379d745f2f6f9413',
    'city "US"': 'fb349e20297e91f4dc50dab1c64b8099611094cb41518de87d9b413b09f928f6',
  };
  for (const [mode, kind] of [['catalog', 'country'], ['catalog', 'state'], ['catalog', 'park'], ['typed', 'country'], ['typed', 'state']] as const) {
    it(`PlacePlanPlace ${mode} ${kind}`, () => {
      const html = picker(mode, kind);
      // Since 2026-12-30 the catalog Country list carries the territories as t:<code> options; nothing else changed.
      expect(html).not.toContain(TERRITORY_OPTION);
      expect(sha(html.replace(/<option value="t:[A-Z]{2}">[^<]*<\/option>/g, ''))).toBe(HEAD[`${mode} ${kind}`]);
    });
  }
  for (const country of ['', 'FR', 'US']) {
    it(`CityTypedFields with country ${JSON.stringify(country)}`, () => {
      const html = typedFields(country);
      expect(TERRITORY_GROUP.test(html)).toBe(true);
      expect(sha(html.replace(TERRITORY_GROUP, ''))).toBe(HEAD[`city ${JSON.stringify(country)}`]);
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
      cities: [{ name: 'Zqtown', parentKind: 'territory', code: 'PF', source: 'unresolved' }],
      memberIds: [], estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null,
      lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
    };
    const html = renderToStaticMarkup(createElement(TripItemHeader, { trip, members: [], today: '2050-01-01' }));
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
