// PL4-U1 to PL4-U8 (plan/tasks/PL4-travel-cities/SPEC.md "Named test cases"): the City mode of the travel item form, the
// counts and labels, the item page's unresolved sentence, and that no client file reaches the list or the geocoder. The
// components are rendered to static markup with fabricated items and members; no request is made (the search component's
// effect does not run in a static render, and its parts are rendered directly).
//
// TR1ac (plan/tasks/TR1ac-one-place-search/SPEC.md) folded the City mode into one "Add a place" search (`TripPlaceAdder`):
// U1 and U2 now render that search's field and rows, U7's route check reads the adder, and U8 asserts that the old mode
// switches are gone. U3 to U6 are unchanged.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { TripDetail } from '@b8/contracts/trips';
import { CityTypedFields } from '@/components/CityPlacePicker';
import TripPlaceAdder, { PlaceSearchOption, PlaceSearchResults } from '@/components/TripPlaceAdder';
import TripItemForm from '@/components/TripItemForm';
import TripItemHeader from '@/components/TripItemHeader';
import { placesLine } from '@/components/TripItemsList';
import { countsText } from './pins';
import { mergePlaceResults } from './placeSearch';
import { CITY_UNRESOLVED_TEXT, cityFlag, cityText, createItemBody, editItemBody, formValueOf } from '../travel/travelPage';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const noop = () => {};
const US = String.fromCodePoint(0x1f1fa, 0x1f1f8);
const FRANCE = String.fromCodePoint(0x1f1eb, 0x1f1f7);

const DETAIL: TripDetail = {
  id: 7, name: 'ZQPL4 Item', note: null, precision: 'year', start: '2001', end: '2001',
  periodStart: '2001-01-01', periodEnd: '2001-12-31', periodLabel: '2001', spansTwoYears: false, tab: 'past',
  went: false, needsConfirm: false, places: [{ kind: 'country', code: 'JP' }],
  cities: [
    { name: 'Zqville', parentKind: 'country', code: 'FR', source: 'geocoded', onList: true },
    { name: 'Zqtown', parentKind: 'state', code: 'IL', source: 'unresolved', onList: true },
  ],
  memberIds: [1], estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
  lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
};

/** Every opening tag of a form field in the markup. */
const fields = (html: string) => html.match(/<(input|select|textarea)\b[^>]*>/g) ?? [];

const SPRINGFIELDS = [
  { key: 's:IL:3979:-8964', name: 'Springfield', parentKind: 'state' as const, code: 'IL', label: 'Springfield, Illinois' },
  { key: 's:MO:3718:-9332', name: 'Springfield', parentKind: 'state' as const, code: 'MO', label: 'Springfield, Missouri' },
];
/** The result list as the adder draws it for `query`, with the given city answer. */
const list = (query: string, cities: typeof SPRINGFIELDS) => renderToStaticMarkup(createElement(PlaceSearchResults, {},
  ...mergePlaceResults(query, cities).map((row) => createElement(PlaceSearchOption, { key: row.key, row, id: row.key, active: false, busy: false, onPick: noop }))));

describe('PL4-U1: the search field and typed fields are 16 px on a phone and the rows 44 px', () => {
  it('the search field, the typed fields and the result rows', () => {
    const search = renderToStaticMarkup(createElement(TripPlaceAdder, { busy: false, onAddPlace: () => null, onAddCity: () => null }));
    const typed = renderToStaticMarkup(createElement(CityTypedFields, {
      name: '', country: 'US', state: '', busy: false, error: null, onName: noop, onCountry: noop, onState: noop, onAdd: noop,
    }));
    const all = [...fields(search), ...fields(typed)];
    expect(all.length).toBe(4);
    for (const f of all) expect(f).toContain('text-base sm:text-sm');
    const results = list('chicago', [{ key: 's:IL:4185:-8764', name: 'Chicago', parentKind: 'state', code: 'IL', label: 'Chicago, Illinois' }]);
    const buttons = [...(results.match(/<button\b[^>]*>/g) ?? []), ...(typed.match(/<button\b[^>]*>/g) ?? []), ...(search.match(/<button\b[^>]*>/g) ?? [])];
    expect(buttons.length).toBeGreaterThanOrEqual(2);
    for (const b of buttons) expect(b).toContain('min-h-11');
  });
  it('the form has none of the old mode switches or pickers (TR1ac R1)', () => {
    const html = renderToStaticMarkup(createElement(TripItemForm, { item: null, members: [], today: '2050-01-01', onDone: noop }));
    expect(html.match(/data-place-search=""/g)).toHaveLength(1);
    for (const gone of ['data-place-what', 'data-plan-mode', 'data-plan-field', 'data-item-add-place=""', 'data-city-picker', 'data-city-field="search"', 'data-city-typed-toggle', 'From the list', 'Type a place', 'Find a city', 'Not in the list? Type the town', '>Add place</button>', 'Country, state or park</button>']) {
      expect(html, gone).not.toContain(gone);
    }
  });
});

describe('PL4-U2: the search results are an in-flow list', () => {
  it('is a plain ul, not positioned over the page, labelled by flag and label', () => {
    const html = list('springfield', SPRINGFIELDS);
    const ul = html.match(/<ul[^>]*data-place-results[^>]*>/)?.[0] ?? '';
    expect(ul).not.toBe('');
    expect(ul).not.toMatch(/absolute|fixed|z-\d/);
    expect(html).toContain('Springfield, Illinois');
    expect(html).toContain('Springfield, Missouri');
    expect(html).toContain(US);
    // No "no city matches" sentence any more: the "+ Add …" row after the results takes its place.
    expect(html).not.toContain('data-city-none');
  });
});

describe('PL4-U3: the typed path shows a State choice only for the United States', () => {
  const typed = (country: string) => renderToStaticMarkup(createElement(CityTypedFields, {
    name: 'Zqtown', country, state: '', busy: false, error: null, onName: noop, onCountry: noop, onState: noop, onAdd: noop,
  }));
  it('shows it for US, not for France or nothing', () => {
    expect(typed('US')).toContain('data-city-field="state"');
    expect(typed('FR')).not.toContain('data-city-field="state"');
    expect(typed('')).not.toContain('data-city-field="state"');
  });
  it('sends a US town with its state as the parent', () => {
    const body = createItemBody({ ...formValueOf(null), name: 'ZQPL4 New', cities: [{ name: 'Zqtown', parentKind: 'state', code: 'IL' }] });
    expect(body.cities).toEqual([{ parentKind: 'state', code: 'IL', name: 'Zqtown' }]);
    const picked = createItemBody({ ...formValueOf(null), name: 'ZQPL4 New', cities: [{ name: 'Chicago', parentKind: 'state', code: 'IL', listKey: 's:IL:4185:-8764' }] });
    expect(picked.cities).toEqual([{ listKey: 's:IL:4185:-8764' }]);
  });
  it('edits send cities only when they changed, and never with places', () => {
    const same = formValueOf(DETAIL);
    expect(editItemBody(DETAIL, same)).toEqual({});
    expect(editItemBody(DETAIL, { ...same, places: [] })).toEqual({ places: [] });
    expect(editItemBody(DETAIL, { ...same, cities: [] })).toEqual({ cities: [] });
  });
});

describe('PL4-U4: counts text includes Cities, 0 shown', () => {
  it('reads N cities after parks', () => {
    expect(countsText({ counts: { countries: 1, states: 2, parks: 3, territories: 0, cities: 0 } }).cities).toBe('0 cities');
    expect(countsText({ counts: { countries: 1, states: 2, parks: 3, territories: 0, cities: 4 } }).cities).toBe('4 cities');
    expect(countsText({ counts: { countries: 1, states: 2, parks: 3, territories: 0, cities: 1 } }).cities).toBe('1 city');
  });
});

describe('PL4-U5: label and flag for a state parent and a country parent', () => {
  it('uses the parent catalog name and the parent country flag; a US state shows the US flag', () => {
    expect(cityText({ name: 'Zqtown', parentKind: 'state', code: 'IL' })).toBe(`${US} Zqtown, Illinois`);
    expect(cityText({ name: 'Zqville', parentKind: 'country', code: 'FR' })).toBe(`${FRANCE} Zqville, France`);
    expect(cityFlag({ parentKind: 'country', code: 'IL' })).toBe(String.fromCodePoint(0x1f1ee, 0x1f1f1));
    expect(placesLine(DETAIL)).toBe(`${String.fromCodePoint(0x1f1ef, 0x1f1f5)} Japan, Illinois, ${FRANCE} Zqville, France, ${US} Zqtown, IL`);
  });
});

describe('PL4-U6: the item page says an unresolved city has no pin of its own', () => {
  it('marks the unresolved city only', () => {
    const html = renderToStaticMarkup(createElement(TripItemHeader, { trip: DETAIL, members: [], today: '2050-01-01' }));
    expect(CITY_UNRESOLVED_TEXT).toBe('No pin of its own');
    expect(html.match(/data-city-unresolved/g)).toHaveLength(1);
    expect(html).toContain('Zqtown, IL<span data-city-unresolved="" class="ml-1 text-xs text-gray-400">(No pin of its own)</span>');
    expect(html).toContain(`${FRANCE}</span><span class="min-w-0 break-words">Zqville, France</span>`);
  });
});

describe('PL4-U7: no client file imports the list or the geocoder', () => {
  it('finds no "use client" importer', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.tsx?$/.test(name)) files.push(full);
      }
    };
    walk(join(WEB, 'components'));
    walk(join(WEB, 'app'));
    const offenders = files
      .filter((f) => /['"]use client['"]/.test(readFileSync(f, 'utf8')))
      .filter((f) => /places\/cityList|places\/geocode|geocodeCacheStore/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(WEB, f));
    expect(offenders).toEqual([]);
    // TR1ac: the search route is asked from the one search field.
    expect(readFileSync(join(WEB, 'components/TripPlaceAdder.tsx'), 'utf8')).toContain('/api/v1/travel/cities/search');
  });
});

describe('PL4-U8: the typed-place mode is gone (TR1ac R1, R7)', () => {
  // PL2a's typed places are no longer created from the form; the old mode switch, its labels and its Add button are gone.
  it('the form renders no mode switch, no "From the list", no "Type a place" and no Add place button', () => {
    const html = renderToStaticMarkup(createElement(TripItemForm, { item: null, members: [], today: '2050-01-01', onDone: noop }));
    expect(html).not.toContain('data-plan-mode');
    expect(html).not.toContain('>From the list</button>');
    expect(html).not.toContain('>Type a place</button>');
    expect(html).not.toContain('>Add place</button>');
    expect(html).toContain('>Add a place</label>');
  });
});
