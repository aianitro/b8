// PL4 contract cases PL4-C1 to PL4-C16 (plan/tasks/PL4-travel-cities/SPEC.md "Named test cases"). Pure: no database, no clock,
// no network. `today` and every date are literals (2001 for past, 2099 for upcoming); the towns are fabricated (Zqtown,
// Zqville), never a place from a real itinerary.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CITY_LIST_KEY_PATTERN,
  CITY_SEARCH_MAX_RESULTS,
  CITY_SEARCH_QUERY_MAX,
  CITY_SEARCH_QUERY_MIN,
  CITY_SOURCES,
  CityListKeySchema,
  CitySearchQuerySchema,
  CitySearchResponseSchema,
  CitySearchResultSchema,
  TRIP_MAX_CITIES,
  TripCitiesRequestSchema,
  TripCitiesResponseSchema,
  TripCityRequestSchema,
  TripCitySchema,
  TripCityTypedRequestSchema,
  cityIdentity,
  cityLabel,
  cityListKey,
  compareTripCities,
  parseCityListKey,
} from './travelCities';
import { planPlaceLabel, normalizePlanName } from './placePlans';
import { TravelMapResponseSchema, deriveTravelMap } from './travel';
import type { TravelMapItem } from './travel';
import { TripCreateRequestSchema, TripPatchRequestSchema, TripSummarySchema } from './trips';

const TODAY = '2027-03-10';

// ─── C1 list key ─────────────────────────────────────────────────────────────────────────────

describe('PL4-C1 the list key', () => {
  const table: Array<['country' | 'state', string, number, number, string, number, number]> = [
    ['state', 'IL', 41.85, -87.65, 's:IL:4185:-8765', 4185, -8765],
    ['country', 'FR', 48.8566, 2.3522, 'c:FR:4886:235', 4886, 235],
    ['country', 'FR', 1.005, -0.005, 'c:FR:101:-1', 101, -1],
    ['country', 'FR', -1.005, 0.005, 'c:FR:-101:1', -101, 1],
    ['country', 'FR', 0.004, -0.004, 'c:FR:0:0', 0, 0],
    ['country', 'FR', -0, -0, 'c:FR:0:0', 0, 0],
    ['country', 'FR', 31.7819, 100.1, 'c:FR:3178:10010', 3178, 10010],
    ['country', 'FR', 90, -180, 'c:FR:9000:-18000', 9000, -18000],
    ['country', 'FR', -90, 180, 'c:FR:-9000:18000', -9000, 18000],
    ['state', 'DC', 38.9, -77.04, 's:DC:3890:-7704', 3890, -7704],
    ['country', 'IL', 31.77, 35.21, 'c:IL:3177:3521', 3177, 3521],
  ];

  it.each(table)('%s %s (%f, %f) is %s', (kind, code, lat, lon, key, latE2, lonE2) => {
    expect(cityListKey(kind, code, lat, lon)).toBe(key);
    expect(CITY_LIST_KEY_PATTERN.test(key)).toBe(true);
    expect(parseCityListKey(key)).toEqual({ parentKind: kind, code, latE2, lonE2 });
    expect(CityListKeySchema.safeParse(key).success).toBe(true);
  });

  it('rounds half away from zero on the decimal text, not on a float product', () => {
    // 1.005 * 100 is 100.49999999999999 in floating point; the key must still say 101.
    expect(1.005 * 100).toBeLessThan(100.5);
    expect(cityListKey('country', 'FR', 1.005, 0)).toBe('c:FR:101:0');
    expect(cityListKey('country', 'FR', -1.005, 0)).toBe('c:FR:-101:0');
    expect(cityListKey('country', 'FR', 0.0049, 0)).toBe('c:FR:0:0');
  });

  it('never writes negative zero', () => {
    for (const v of [-0, -0.001, -0.0049]) {
      expect(cityListKey('country', 'FR', v, v)).toBe('c:FR:0:0');
    }
  });

  it('latitude is first: a swapped pair gives a different key', () => {
    expect(cityListKey('country', 'FR', 10.5, 20.25)).toBe('c:FR:1050:2025');
    expect(cityListKey('country', 'FR', 20.25, 10.5)).toBe('c:FR:2025:1050');
  });

  it('throws RangeError for a non-finite or out-of-range coordinate and for a bad parent', () => {
    for (const [lat, lon] of [[90.01, 0], [-90.01, 0], [0, 180.01], [0, -180.01], [Number.NaN, 0], [0, Number.NaN], [Infinity, 0], [0, -Infinity]]) {
      expect(() => cityListKey('country', 'FR', lat as number, lon as number)).toThrow(RangeError);
    }
    expect(() => cityListKey('country', 'ZZ', 1, 1)).toThrow(RangeError);
    expect(() => cityListKey('state', 'FR', 1, 1)).toThrow(RangeError);
    expect(() => cityListKey('country', 'US', 1, 1)).toThrow(RangeError);
    expect(() => cityListKey('state', 'il', 1, 1)).toThrow(RangeError);
  });

  it.each([
    'c:ZZ:1:1',
    '',
    's:IL:41:-87:extra',
    'c:FR:-0:5',
    'c:FR:5:-0',
    'c:FR:007:5',
    'c:FR:5:007',
    'c:US:100:100',
    's:FR:100:100',
    'c:FR:9001:0',
    'c:FR:0:18001',
    'c:FR:-9001:0',
    'C:FR:1:1',
    'c:fr:1:1',
    'c:FR:1',
    ' c:FR:1:1',
    'c:FR:1:1 ',
    'c:FR:1.5:1',
    'c:FR:+1:1',
    'x:FR:1:1',
  ])('refuses the malformed or unknown key %j', (key) => {
    expect(parseCityListKey(key)).toBeNull();
    expect(CityListKeySchema.safeParse(key).success).toBe(false);
  });

  it('refuses a non-string key without throwing', () => {
    expect(parseCityListKey(5 as unknown as string)).toBeNull();
    expect(CityListKeySchema.safeParse(5).success).toBe(false);
    expect(CityListKeySchema.safeParse(null).success).toBe(false);
  });
});

// ─── C2 request union ────────────────────────────────────────────────────────────────────────

describe('PL4-C2 the request is exactly one of two forms', () => {
  const listForm = { listKey: 's:IL:4185:-8765' };
  const typedForm = { parentKind: 'state', code: 'IL', name: 'Zqtown' };

  it('accepts a list key form and a typed form', () => {
    expect(TripCityRequestSchema.safeParse(listForm).success).toBe(true);
    expect(TripCityRequestSchema.safeParse(typedForm).success).toBe(true);
  });

  it.each([
    ['lat on a typed city', { ...typedForm, lat: 1 }],
    ['lon on a typed city', { ...typedForm, lon: 2 }],
    ['lat and lon on a typed city', { ...typedForm, lat: 1, lon: 2 }],
    ['source on a typed city', { ...typedForm, source: 'list' }],
    ['cityKey on a typed city', { ...typedForm, cityKey: 's:IL:4185:-8765' }],
    ['source on a list city', { ...listForm, source: 'list' }],
    ['lat on a list city', { ...listForm, lat: 41.85 }],
    ['cityKey on a list city', { ...listForm, cityKey: 's:IL:4185:-8765' }],
    ['both forms at once', { ...typedForm, ...listForm }],
    ['an extra key', { ...typedForm, region: 'x' }],
    ['an empty object', {}],
    ['a typed city without a name', { parentKind: 'state', code: 'IL' }],
    ['a typed city without a code', { parentKind: 'state', name: 'Zqtown' }],
    ['a typed city without a parent kind', { code: 'IL', name: 'Zqtown' }],
    ['a list key that is not a string', { listKey: 5 }],
    ['a null', null],
    ['a string', 'Zqtown'],
  ])('refuses %s', (_label, body) => {
    expect(TripCityRequestSchema.safeParse(body).success).toBe(false);
  });

  it('a typed name is parsed to its normalised form', () => {
    const r = TripCityRequestSchema.safeParse({ ...typedForm, name: '  Zqtown   Hills ' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data).toEqual({ parentKind: 'state', code: 'IL', name: 'Zqtown Hills' });
  });
});

// ─── C3 parent rules ─────────────────────────────────────────────────────────────────────────

describe('PL4-C3 parent rules', () => {
  const typed = (parentKind: unknown, code: unknown) => TripCityTypedRequestSchema.safeParse({ parentKind, code, name: 'Zqtown' });

  it('a US city needs a state: the country United States is refused, with the issue on parentKind', () => {
    const r = typed('country', 'US');
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues[0]?.path).toEqual(['parentKind']);
      expect(r.error.issues[0]?.message).toBe('a US city needs a state');
    }
    expect(TripCityRequestSchema.safeParse({ parentKind: 'country', code: 'US', name: 'Zqtown' }).success).toBe(false);
  });

  it('a state is accepted for each kind of code that is in its catalog, a country code for a country', () => {
    expect(typed('state', 'IL').success).toBe(true);
    expect(typed('state', 'DC').success).toBe(true);
    expect(typed('country', 'FR').success).toBe(true);
  });

  it('the state IL and the country IL are both valid parents (the codes collide, the kinds do not)', () => {
    expect(typed('state', 'IL').success).toBe(true);
    expect(typed('country', 'IL').success).toBe(true);
  });

  it.each([
    ['a country code as a state', 'state', 'FR'],
    ['a state code outside the 51', 'state', 'PR'],
    ['a state code as a country', 'country', 'TX'],
    ['an unknown country', 'country', 'XX'],
    ['a lower-case code', 'state', 'il'],
    ['a three-letter code', 'country', 'FRA'],
    ['an empty code', 'state', ''],
  ])('refuses %s', (_label, kind, code) => {
    const r = typed(kind, code);
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.path).toEqual(['code']);
  });

  it('refuses a parent kind that is not country or state, including park and city', () => {
    for (const kind of ['park', 'city', 'region', '', 5]) expect(typed(kind, 'IL').success).toBe(false);
  });
});

// ─── C4 name rules ───────────────────────────────────────────────────────────────────────────

describe('PL4-C4 the typed name uses the typed-place rule', () => {
  const named = (name: unknown) => TripCityTypedRequestSchema.safeParse({ parentKind: 'state', code: 'IL', name });

  it('60 characters accepted, 61 refused', () => {
    expect(named('x'.repeat(60)).success).toBe(true);
    expect(named('x'.repeat(61)).success).toBe(false);
  });

  it('counts code points, not UTF-16 units', () => {
    expect(named('\u{1F600}'.repeat(60)).success).toBe(true);
    expect(named('\u{1F600}'.repeat(61)).success).toBe(false);
  });

  it.each([
    ['a tab', 'Zq\ttown'],
    ['a newline', 'Zq\ntown'],
    ['a zero-width space', 'Zq​town'],
    ['a bidi mark', 'Zq‮town'],
    ['a private-use character', 'Zqtown'],
    ['an empty string', ''],
    ['only spaces', '   '],
    ['a number', 12],
    ['null', null],
    ['undefined', undefined],
  ])('refuses %s', (_label, name) => {
    expect(named(name).success).toBe(false);
  });

  it('trims and collapses white space, and keeps the case', () => {
    const r = named('  Zqtown   Hills  ');
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.name).toBe('Zqtown Hills');
    const kept = named('ZQTOWN');
    if (kept.success) expect(kept.data.name).toBe('ZQTOWN');
  });
});

// ─── C5 identity and duplicates ──────────────────────────────────────────────────────────────

describe('PL4-C5 identity and duplicates', () => {
  const city = (name: string, parentKind: 'country' | 'state' = 'state', code = 'IL') => ({ parentKind, code, name });

  it('a case variant or a spacing variant in one parent is the same city and is refused', () => {
    expect(TripCitiesRequestSchema.safeParse([city('Zqtown'), city('ZQTOWN')]).success).toBe(false);
    expect(TripCitiesRequestSchema.safeParse([city('Zqtown Hills'), city('zqtown   hills')]).success).toBe(false);
    expect(TripCitiesRequestSchema.safeParse([city('Zqtown'), city(' Zqtown ')]).success).toBe(false);
  });

  it('the same name under the state IL and the country IL is two cities', () => {
    expect(TripCitiesRequestSchema.safeParse([city('Zqtown', 'state', 'IL'), city('Zqtown', 'country', 'IL')]).success).toBe(true);
    expect(cityIdentity(city('Zqtown', 'state', 'IL'))).not.toBe(cityIdentity(city('Zqtown', 'country', 'IL')));
  });

  it('the same name in two different parents is two cities', () => {
    expect(TripCitiesRequestSchema.safeParse([city('Zqtown', 'state', 'IL'), city('Zqtown', 'state', 'OH')]).success).toBe(true);
  });

  it('two equal list keys are refused, two different ones are accepted', () => {
    expect(TripCitiesRequestSchema.safeParse([{ listKey: 's:IL:4185:-8765' }, { listKey: 's:IL:4185:-8765' }]).success).toBe(false);
    expect(TripCitiesRequestSchema.safeParse([{ listKey: 's:IL:4185:-8765' }, { listKey: 's:IL:3977:-8964' }]).success).toBe(true);
  });

  it('a list key and a typed form are never compared by the pure rule (the server resolves them first)', () => {
    expect(TripCitiesRequestSchema.safeParse([{ listKey: 's:IL:4185:-8765' }, city('Zqtown')]).success).toBe(true);
  });

  it('an empty list is a real value; 50 cities pass and 51 are refused', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => city(`Zq${i + 1}`));
    expect(TRIP_MAX_CITIES).toBe(50);
    expect(TripCitiesRequestSchema.safeParse([]).success).toBe(true);
    expect(TripCitiesRequestSchema.safeParse(many(50)).success).toBe(true);
    expect(TripCitiesRequestSchema.safeParse(many(51)).success).toBe(false);
  });

  it('a duplicate is refused without echoing the name', () => {
    const r = TripCitiesRequestSchema.safeParse([city('Zqtown'), city('ZQTOWN')]);
    expect(r.success).toBe(false);
    if (!r.success) expect(JSON.stringify(r.error.issues)).not.toMatch(/zqtown/i);
  });

  it('self-check: normalizePlanName is idempotent and cityIdentity separates what it must', () => {
    const names = [
      'Zqtown', 'Zqville', 'Zq Falls', 'Zq  Falls', ' Zq Falls ', 'ZQ FALLS', 'zq falls', 'Zürichville', 'Zurichville',
      'Zqville-on-Sea', 'St. Zqville', 'ST. ZQVILLE', 'Zq Falls', 'Zqtown Hills', 'Zqtown  Hills', 'Zqtown Heights',
      'Zq1', 'Zq2', 'Zq10', 'Östzq', 'Ostzq', 'Zétown', 'Zétown', 'x',
    ];
    expect(names.length).toBeGreaterThanOrEqual(20);
    for (const n of names) {
      const once = normalizePlanName(n);
      expect(once, n).not.toBeNull();
      expect(normalizePlanName(once as string), n).toBe(once);
    }
    expect(cityIdentity(city('Zq Falls'))).toBe(cityIdentity(city('ZQ FALLS')));
    expect(cityIdentity(city('Zq Falls'))).toBe(cityIdentity(city(' zq   falls ')));
    expect(cityIdentity(city('Zq Falls'))).toBe(cityIdentity(city('Zq Falls')));
    expect(cityIdentity(city('Zétown'))).toBe(cityIdentity(city('Zétown')));
    expect(cityIdentity(city('Zqtown Hills'))).toBe(cityIdentity(city('Zqtown  Hills')));
    expect(cityIdentity(city('Zqtown Hills'))).not.toBe(cityIdentity(city('Zqtown Heights')));
    expect(cityIdentity(city('Zürichville'))).not.toBe(cityIdentity(city('Zurichville')));
    expect(cityIdentity(city('Zq1'))).not.toBe(cityIdentity(city('Zq10')));
    expect(cityIdentity(city('Zqtown', 'state', 'IL'))).not.toBe(cityIdentity(city('Zqtown', 'country', 'IL')));
    expect(cityIdentity(city('Zqtown', 'state', 'IL'))).not.toBe(cityIdentity(city('Zqtown', 'state', 'OH')));
  });
});

// ─── C6 total order ──────────────────────────────────────────────────────────────────────────

describe('PL4-C6 total order', () => {
  const c = (parentKind: 'country' | 'state', code: string, name: string) => ({ parentKind, code, name });
  const ordered = [
    c('country', 'FR', 'Zqa'),
    c('country', 'FR', 'Zqb'),
    c('country', 'IL', 'Zqa'),
    c('state', 'AL', 'Zqa'),
    c('state', 'IL', 'Zqa'),
    c('state', 'IL', 'Zqb'),
    c('state', 'IL', 'zqa'),
  ];

  it('country before state, then code in byte order, then name in code point order', () => {
    for (let i = 0; i < ordered.length; i += 1) {
      for (let j = 0; j < ordered.length; j += 1) {
        expect(Math.sign(compareTripCities(ordered[i] as never, ordered[j] as never))).toBe(Math.sign(i - j));
      }
    }
  });

  it('a country sorts before a state even when its code is later', () => {
    expect(compareTripCities(c('country', 'ZW', 'a'), c('state', 'AK', 'a'))).toBeLessThan(0);
  });

  it('codes compare as bytes: DC before De', () => {
    expect(compareTripCities(c('state', 'DC', 'a'), c('state', 'De', 'a'))).toBeLessThan(0);
  });

  it('names are not case-folded: an upper-case name sorts before a lower-case one', () => {
    expect(compareTripCities(c('state', 'IL', 'Zqb'), c('state', 'IL', 'zqa'))).toBeLessThan(0);
  });

  it('names compare by code point, not by UTF-16 unit (an astral character sorts after U+FFFF)', () => {
    expect(compareTripCities(c('state', 'IL', 'a￿'), c('state', 'IL', 'a\u{1F600}'))).toBeLessThan(0);
    expect(compareTripCities(c('state', 'IL', 'a\u{1F600}'), c('state', 'IL', 'a￿'))).toBeGreaterThan(0);
  });

  it('a prefix sorts before its extension; equal cities compare 0', () => {
    expect(compareTripCities(c('state', 'IL', 'Zq'), c('state', 'IL', 'Zqa'))).toBeLessThan(0);
    expect(compareTripCities(c('state', 'IL', 'Zqa'), c('state', 'IL', 'Zqa'))).toBe(0);
  });

  it('sorting a shuffled list gives the ordered list', () => {
    const shuffled = [ordered[4], ordered[0], ordered[6], ordered[2], ordered[5], ordered[1], ordered[3]] as typeof ordered;
    expect([...shuffled].sort(compareTripCities)).toEqual(ordered);
  });
});

// ─── C7 response schema ──────────────────────────────────────────────────────────────────────

describe('PL4-C7 the response entry and list', () => {
  const entry = { name: 'Zqtown', parentKind: 'state', code: 'IL', source: 'list', onList: true };

  it('accepts each source', () => {
    expect([...CITY_SOURCES]).toEqual(['list', 'geocoded', 'unresolved']);
    for (const source of CITY_SOURCES) expect(TripCitySchema.safeParse({ ...entry, source }).success).toBe(true);
  });

  it.each([
    ['lat', { lat: 41.5 }],
    ['lon', { lon: -87.5 }],
    ['cityKey', { cityKey: 's:IL:4150:-8750' }],
    ['key', { key: 's:IL:4150:-8750' }],
    ['population', { population: 5 }],
    ['an unknown source', { source: 'guess' }],
    ['a null source', { source: null }],
    ['a name that is not normalised', { name: ' Zqtown' }],
    ['a name with a double space', { name: 'Zq  town' }],
    ['an empty name', { name: '' }],
    ['a code outside the catalog', { code: 'ZZ' }],
    ['a country code under the state kind', { code: 'FR' }],
    ['the United States as a country parent', { parentKind: 'country', code: 'US' }],
  ])('refuses %s', (_label, over) => {
    expect(TripCitySchema.safeParse({ ...entry, ...over }).success).toBe(false);
  });

  it('refuses a missing source or name', () => {
    for (const key of ['name', 'parentKind', 'code', 'source']) {
      const rest: Record<string, unknown> = { ...entry };
      delete rest[key];
      expect(TripCitySchema.safeParse(rest).success, key).toBe(false);
    }
  });

  it('the list is ascending and distinct, may be empty, and holds at most 50', () => {
    const a = { ...entry, parentKind: 'country', code: 'FR', name: 'Zqville', source: 'geocoded' };
    const b = { ...entry, name: 'Zqtown' };
    const d = { ...entry, name: 'Zqtown2', source: 'unresolved' };
    expect(TripCitiesResponseSchema.safeParse([]).success).toBe(true);
    expect(TripCitiesResponseSchema.safeParse([a, b, d]).success).toBe(true);
    expect(TripCitiesResponseSchema.safeParse([b, a]).success).toBe(false);
    expect(TripCitiesResponseSchema.safeParse([a, a]).success).toBe(false);
    expect(TripCitiesResponseSchema.safeParse([d, b]).success).toBe(false);
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ ...entry, name: `Zq${String(i).padStart(3, '0')}` }));
    expect(TripCitiesResponseSchema.safeParse(many(50)).success).toBe(true);
    expect(TripCitiesResponseSchema.safeParse(many(51)).success).toBe(false);
  });

  it('a case variant of one city is refused even though the code point order would allow it', () => {
    const upper = { ...entry, name: 'ZQTOWN' };
    const lower = { ...entry, name: 'Zqtown' };
    expect(compareTripCities(upper as never, lower as never)).toBeLessThan(0);
    expect(TripCitiesResponseSchema.safeParse([upper, lower]).success).toBe(false);
  });

  it('the same name under the state IL and the country IL are two entries', () => {
    const country = { ...entry, parentKind: 'country', source: 'unresolved' };
    expect(TripCitiesResponseSchema.safeParse([country, entry]).success).toBe(true);
  });
});

// ─── trips.ts carries cities ─────────────────────────────────────────────────────────────────

describe('PL4 trips.ts: cities beside places', () => {
  const day = { name: 'ZQPL4 trip', precision: 'day', start: '2099-04-12', end: '2099-04-18' };
  const listForm = { listKey: 's:IL:4185:-8765' };
  const typedForm = { parentKind: 'state', code: 'IL', name: 'Zqtown' };

  it('create parses with and without cities; absent stays absent', () => {
    expect(TripCreateRequestSchema.safeParse(day).success).toBe(true);
    expect(TripCreateRequestSchema.parse(day).cities).toBeUndefined();
    expect(TripCreateRequestSchema.safeParse({ ...day, cities: [] }).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse({ ...day, cities: [listForm, typedForm] }).success).toBe(true);
  });

  it('create and patch refuse coordinates and a US country parent inside cities', () => {
    for (const bad of [{ ...typedForm, lat: 1, lon: 2 }, { ...listForm, source: 'list' }, { parentKind: 'country', code: 'US', name: 'Zqtown' }]) {
      expect(TripCreateRequestSchema.safeParse({ ...day, cities: [bad] }).success).toBe(false);
      expect(TripPatchRequestSchema.safeParse({ cities: [bad] }).success).toBe(false);
    }
  });

  it('a patch whose only key is cities has something to change, also an empty list', () => {
    expect(TripPatchRequestSchema.safeParse({ cities: [] }).success).toBe(true);
    expect(TripPatchRequestSchema.safeParse({ cities: [typedForm] }).success).toBe(true);
    expect(TripPatchRequestSchema.safeParse({ cities: undefined }).success).toBe(false);
  });

  it('places and cities are separate: a city is not a place and places still refuse the kind city', () => {
    expect(TripCreateRequestSchema.safeParse({ ...day, places: [{ kind: 'city', code: 'IL', name: 'Zqtown' }] }).success).toBe(false);
    expect(TripCreateRequestSchema.safeParse({ ...day, places: [{ kind: 'state', code: 'IL', name: 'Zqtown' }], cities: [typedForm] }).success).toBe(true);
  });

  const summary = {
    id: 3,
    name: 'ZQPL4 trip',
    note: null,
    precision: 'day',
    start: '2099-04-12',
    end: '2099-04-18',
    periodStart: '2099-04-12',
    periodEnd: '2099-04-18',
    periodLabel: 'Apr 12 – Apr 18, 2099',
    spansTwoYears: false,
    went: false,
    needsConfirm: false,
    places: [] as unknown[],
    cities: [] as unknown[],
    memberIds: [] as unknown[],
    tab: 'upcoming',
    estimate: '0.00',
    actual: '0.00',
    difference: '0.00',
    chargeCount: 0,
    budget: null,
    budgetDifference: null,
    lineCount: 0,
    coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
  };

  it('a response needs cities (an empty array is a real answer) and takes the entry shape', () => {
    expect(TripSummarySchema.safeParse(summary).success).toBe(true);
    const rest: Record<string, unknown> = { ...summary };
    delete rest.cities;
    expect(TripSummarySchema.safeParse(rest).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...summary, cities: [{ name: 'Zqtown', parentKind: 'state', code: 'IL', source: 'list', onList: true }] }).success).toBe(true);
    expect(TripSummarySchema.safeParse({ ...summary, cities: [{ name: 'Zqtown', parentKind: 'state', code: 'IL', source: 'list', lat: 1, onList: true }] }).success).toBe(false);
    expect(TripSummarySchema.safeParse({ ...summary, cities: null }).success).toBe(false);
  });

  it('a city inside the places list of a response is refused', () => {
    expect(TripSummarySchema.safeParse({ ...summary, places: [{ kind: 'city', code: 'IL', name: 'Zqtown' }] }).success).toBe(false);
  });
});

// ─── C8 to C14 map derivation ────────────────────────────────────────────────────────────────

const members = [
  { id: 1, pinColor: 'blue' as const },
  { id: 2, pinColor: 'orange' as const },
];
const item = (over: Partial<TravelMapItem> & { id: number }): TravelMapItem => ({
  periodStart: '2001-05-01',
  periodEnd: '2001-05-09',
  periodLabel: 'May 1 – May 9, 2001',
  went: false,
  needsConfirm: false,
  places: [],
  cities: [],
  memberIds: [1],
  ...over,
});
const upcoming = { periodStart: '2099-06-08', periodEnd: '2099-06-14', periodLabel: 'Jun 8 – Jun 14, 2099' };
const undated = { periodStart: null, periodEnd: null, periodLabel: 'Date unknown' };
const zq = { parentKind: 'state', code: 'IL', name: 'Zqtown', lat: 41.5, lon: -87.5 } as const;
const zqLost = { ...zq, lat: null, lon: null } as const;
const map = (items: TravelMapItem[]) => deriveTravelMap({ today: TODAY, members, items });

describe('PL4-C8 a resolved city', () => {
  const r = map([item({ id: 1, cities: [zq] })]);

  it('yields a city fact with its coordinates, latitude first, and the item label', () => {
    expect(r.cityFacts).toEqual([
      { memberId: 1, name: 'Zqtown', parentKind: 'state', code: 'IL', lat: 41.5, lon: -87.5, status: 'visited', itemId: 1, label: 'May 1 – May 9, 2001' },
    ]);
  });

  it('also yields the parent fact, pinless, and counts the parent and the city', () => {
    expect(r.facts).toEqual([
      { memberId: 1, kind: 'state', code: 'IL', status: 'visited', itemId: 1, label: 'May 1 – May 9, 2001', pinless: true },
    ]);
    expect(r.members[0]?.counts).toEqual({ countries: 0, states: 1, parks: 0, territories: 0, cities: 1 });
    expect(r.members[1]?.counts).toEqual({ countries: 0, states: 0, parks: 0, territories: 0, cities: 0 });
  });

  it('a city in a country parent is a country fact and a country count', () => {
    const fr = map([item({ id: 1, cities: [{ parentKind: 'country', code: 'FR', name: 'Zqville', lat: 48.5, lon: 2.5 }] })]);
    expect(fr.facts.map((f) => `${f.kind}:${f.code}:${f.pinless}`)).toEqual(['country:FR:true']);
    expect(fr.members[0]?.counts).toEqual({ countries: 1, states: 0, parks: 0, territories: 0, cities: 1 });
    expect(fr.cityFacts[0]).toMatchObject({ parentKind: 'country', code: 'FR', name: 'Zqville' });
  });

  it('each listed member gets its own city fact; a member not listed is ignored', () => {
    const two = map([item({ id: 1, cities: [zq], memberIds: [2, 1, 99] })]);
    expect(two.cityFacts.map((f) => f.memberId)).toEqual([1, 2]);
    expect(two.members.map((m) => m.counts.cities)).toEqual([1, 1]);
  });

  it('the answer parses as a map response', () => {
    expect(TravelMapResponseSchema.safeParse(r).success).toBe(true);
  });
});

describe('PL4-C9 an unresolved city', () => {
  const r = map([item({ id: 1, cities: [zqLost] })]);

  it('yields only the parent fact, not pinless, and no city fact', () => {
    expect(r.cityFacts).toEqual([]);
    expect(r.facts).toHaveLength(1);
    expect(r.facts[0]).toMatchObject({ kind: 'state', code: 'IL', status: 'visited' });
    expect('pinless' in (r.facts[0] as object)).toBe(false);
  });

  it('is counted as a visited city and as its parent', () => {
    expect(r.members[0]?.counts).toEqual({ countries: 0, states: 1, parks: 0, territories: 0, cities: 1 });
  });

  it('a planned unresolved city is not counted', () => {
    const planned = map([item({ id: 1, ...upcoming, cities: [zqLost] })]);
    expect(planned.members[0]?.counts.cities).toBe(0);
    expect(planned.facts.map((f) => f.status)).toEqual(['planned']);
  });

  it('leaks no coordinate anywhere in the answer', () => {
    const json = JSON.stringify(r);
    expect(json).not.toContain('"lat"');
    expect(json).not.toContain('"lon"');
    expect(json).not.toContain('Zqtown');
  });
});

describe('PL4-C10 pinless only when every support is a resolved city', () => {
  const pinless = (r: ReturnType<typeof map>, status: 'visited' | 'planned' = 'visited') =>
    r.facts.find((f) => f.kind === 'state' && f.code === 'IL' && f.status === status);

  it('a resolved city and the catalog parent on one item: no pinless key', () => {
    const r = map([item({ id: 1, places: [{ kind: 'state', code: 'IL' }], cities: [zq] })]);
    expect(pinless(r) && 'pinless' in pinless(r)!).toBe(false);
    expect(r.cityFacts).toHaveLength(1);
  });

  it('a resolved city and a typed place in the same parent: no pinless key', () => {
    const r = map([item({ id: 1, places: [{ kind: 'state', code: 'IL', name: 'Zqville' }], cities: [zq] })]);
    expect('pinless' in pinless(r)!).toBe(false);
  });

  it('a resolved city on one item and the catalog parent on another of the same status: no pinless key, either order', () => {
    const a = item({ id: 1, cities: [zq] });
    const b = item({ id: 2, periodStart: '2005-01-01', periodEnd: '2005-01-05', periodLabel: 'Jan 1 – Jan 5, 2005', places: [{ kind: 'state', code: 'IL' }] });
    expect('pinless' in pinless(map([a, b]))!).toBe(false);
    expect('pinless' in pinless(map([b, a]))!).toBe(false);
  });

  it('a resolved city and an unresolved one in the same parent: no pinless key, either order', () => {
    const other = { ...zqLost, name: 'Zqville' };
    expect('pinless' in pinless(map([item({ id: 1, cities: [zq, other] })]))!).toBe(false);
    expect('pinless' in pinless(map([item({ id: 1, cities: [other, zq] })]))!).toBe(false);
  });

  it('two resolved cities in one parent are pinless; the key is true, never false', () => {
    const r = map([item({ id: 1, cities: [zq, { ...zq, name: 'Zqville', lat: 40.5, lon: -88.5 }] })]);
    expect(pinless(r)?.pinless).toBe(true);
    expect(r.cityFacts).toHaveLength(2);
    expect(r.members[0]?.counts).toEqual({ countries: 0, states: 1, parks: 0, territories: 0, cities: 2 });
  });

  it('the flag is per status: a visited city is pinless while the planned catalog parent is not', () => {
    const r = map([item({ id: 1, cities: [zq] }), item({ id: 2, ...upcoming, places: [{ kind: 'state', code: 'IL' }] })]);
    expect(pinless(r, 'visited')?.pinless).toBe(true);
    expect('pinless' in pinless(r, 'planned')!).toBe(false);
  });

  it('the flag is per member: member 2 with the catalog parent is not pinless while member 1 is', () => {
    const r = map([item({ id: 1, cities: [zq] }), item({ id: 2, memberIds: [2], places: [{ kind: 'state', code: 'IL' }] })]);
    const byMember = r.facts.map((f) => [f.memberId, 'pinless' in f]);
    expect(byMember).toEqual([[1, true], [2, false]]);
  });

  it('a city fact survives next to the catalog parent (only the parent pin is the question)', () => {
    const r = map([item({ id: 1, places: [{ kind: 'state', code: 'IL' }], cities: [zq] })]);
    expect(r.cityFacts).toHaveLength(1);
  });
});

describe('PL4-C11 one city on a past and an upcoming item', () => {
  const r = map([item({ id: 1, cities: [zq] }), item({ id: 2, ...upcoming, cities: [zq] })]);

  it('gives a visited and a planned city fact, visited first', () => {
    expect(r.cityFacts.map((f) => `${f.status}:${f.itemId}`)).toEqual(['visited:1', 'planned:2']);
  });

  it('counts the city once, and only for the visited fact', () => {
    expect(r.members[0]?.counts.cities).toBe(1);
  });

  it('the same city on three past items counts once', () => {
    const three = map([item({ id: 1, cities: [zq] }), item({ id: 2, ...undated, cities: [zq] }), item({ id: 3, periodStart: '2003-01-01', periodEnd: '2003-01-02', periodLabel: 'Jan 1 – Jan 2, 2003', cities: [zq] })]);
    expect(three.members[0]?.counts.cities).toBe(1);
    expect(three.cityFacts).toHaveLength(1);
  });

  it('two different cities count twice; the same name in the state IL and the country IL are two', () => {
    const two = map([item({ id: 1, cities: [zq, { ...zq, name: 'Zqville' }] })]);
    expect(two.members[0]?.counts.cities).toBe(2);
    const israel = map([item({ id: 1, cities: [zq, { parentKind: 'country', code: 'IL', name: 'Zqtown', lat: 31.5, lon: 35.5 }] })]);
    expect(israel.members[0]?.counts.cities).toBe(2);
    expect(israel.cityFacts.map((f) => f.parentKind)).toEqual(['country', 'state']);
  });

  it('a case variant of the name on another item is the same city', () => {
    const v = map([item({ id: 1, cities: [zq] }), item({ id: 2, periodStart: '2002-01-01', periodEnd: '2002-01-02', periodLabel: 'Jan 1 – Jan 2, 2002', cities: [{ ...zq, name: 'ZQTOWN' }] })]);
    expect(v.cityFacts).toHaveLength(1);
    expect(v.members[0]?.counts.cities).toBe(1);
  });
});

describe('PL4-C12 earliest dated item wins, an undated item only when no dated one exists', () => {
  it('the earlier period wins whatever the ids and the input order; its coordinates are used', () => {
    const later = item({ id: 1, periodStart: '2005-01-01', periodEnd: '2005-01-02', periodLabel: 'Jan 1 – Jan 2, 2005', cities: [{ ...zq, lat: 10, lon: 20 }] });
    const earlier = item({ id: 2, cities: [{ ...zq, lat: 11, lon: 21 }] });
    for (const items of [[later, earlier], [earlier, later]]) {
      const r = map(items);
      expect(r.cityFacts).toHaveLength(1);
      expect(r.cityFacts[0]).toMatchObject({ itemId: 2, lat: 11, lon: 21, label: 'May 1 – May 9, 2001' });
    }
  });

  it('an undated item loses to a dated one, whatever the ids', () => {
    for (const [dated, none] of [[5, 1], [1, 5]] as const) {
      const r = map([item({ id: none, ...undated, cities: [zq] }), item({ id: dated, cities: [zq] })]);
      expect(r.cityFacts[0]).toMatchObject({ itemId: dated, label: 'May 1 – May 9, 2001' });
    }
  });

  it('only an undated item: the label is null, never 0 and never the placeholder text', () => {
    const r = map([item({ id: 3, ...undated, cities: [zq] })]);
    expect(r.cityFacts[0]).toMatchObject({ itemId: 3, label: null });
  });

  it('equal periods: the lower id wins', () => {
    const r = map([item({ id: 8, cities: [{ ...zq, lat: 1, lon: 2 }] }), item({ id: 7, cities: [{ ...zq, lat: 3, lon: 4 }] })]);
    expect(r.cityFacts[0]).toMatchObject({ itemId: 7, lat: 3, lon: 4 });
  });

  it('two upcoming items: the earlier planned date wins', () => {
    const a = item({ id: 1, ...upcoming, cities: [zq] });
    const b = item({ id: 2, periodStart: '2098-01-01', periodEnd: '2098-01-02', periodLabel: 'Jan 1 – Jan 2, 2098', cities: [zq] });
    expect(map([a, b]).cityFacts[0]?.itemId).toBe(2);
  });
});

describe('PL4-C13 an orphan parent yields nothing', () => {
  it.each([
    ['a state code outside the catalog', { parentKind: 'state', code: 'ZZ', name: 'Zqtown', lat: 1, lon: 2 }],
    ['a country code outside the catalog', { parentKind: 'country', code: 'ZZ', name: 'Zqtown', lat: 1, lon: 2 }],
    ['a state code as a country', { parentKind: 'country', code: 'TX', name: 'Zqtown', lat: 1, lon: 2 }],
    ['the United States as a country parent', { parentKind: 'country', code: 'US', name: 'Zqtown', lat: 1, lon: 2 }],
    ['an unresolved city with an orphan parent', { parentKind: 'state', code: 'ZZ', name: 'Zqtown', lat: null, lon: null }],
  ])('%s: no fact, no city fact, no count', (_label, city) => {
    const r = map([item({ id: 1, cities: [city as never] })]);
    expect(r.facts).toEqual([]);
    expect(r.cityFacts).toEqual([]);
    expect(r.members[0]?.counts).toEqual({ countries: 0, states: 0, parks: 0, territories: 0, cities: 0 });
  });

  it('an item with cities and no member, and an item with a member and no place, yield nothing', () => {
    expect(map([item({ id: 1, cities: [zq], memberIds: [] })]).cityFacts).toEqual([]);
    expect(map([item({ id: 1, cities: [zq], memberIds: [99] })]).cityFacts).toEqual([]);
  });

  it('a pending "Did you go?" item makes its city planned, never visited', () => {
    const r = map([item({ id: 1, needsConfirm: true, cities: [zq] })]);
    expect(r.cityFacts.map((f) => f.status)).toEqual(['planned']);
    expect(r.members[0]?.counts.cities).toBe(0);
  });
});

describe('PL4-C14 an item with no city produces what it produced before', () => {
  it('the facts are the old facts, with no pinless key; cityFacts is empty and counts.cities is 0', () => {
    const r = map([item({ id: 1, places: [{ kind: 'country', code: 'JP' }, { kind: 'state', code: 'TX' }, { kind: 'park', code: 'yell' }] })]);
    expect(r.facts).toEqual([
      { memberId: 1, kind: 'country', code: 'JP', status: 'visited', itemId: 1, label: 'May 1 – May 9, 2001' },
      { memberId: 1, kind: 'state', code: 'TX', status: 'visited', itemId: 1, label: 'May 1 – May 9, 2001' },
      { memberId: 1, kind: 'park', code: 'yell', status: 'visited', itemId: 1, label: 'May 1 – May 9, 2001' },
    ]);
    expect(JSON.stringify(r)).not.toContain('pinless');
    expect(r.cityFacts).toEqual([]);
    expect(r.members.map((m) => m.counts.cities)).toEqual([0, 0]);
  });

  it('a typed place is not a city: not in cityFacts, not counted', () => {
    const r = map([item({ id: 1, places: [{ kind: 'state', code: 'IL', name: 'Zqville' }] })]);
    expect(r.cityFacts).toEqual([]);
    expect(r.members[0]?.counts).toEqual({ countries: 0, states: 1, parks: 0, territories: 0, cities: 0 });
    expect('pinless' in (r.facts[0] as object)).toBe(false);
  });

  it('no items and no members is an empty answer with an empty cityFacts', () => {
    expect(deriveTravelMap({ today: TODAY, members: [], items: [] })).toEqual({ members: [], facts: [], cityFacts: [] });
  });

  it('the answer does not depend on the order of the items or of the cities', () => {
    const items = [
      item({ id: 1, places: [{ kind: 'country', code: 'JP' }], cities: [zq, { ...zq, name: 'Zqville', lat: 40, lon: -88 }] }),
      item({ id: 2, ...upcoming, memberIds: [1, 2], cities: [{ parentKind: 'country', code: 'FR', name: 'Zqville', lat: 48, lon: 2 }, zqLost] }),
      item({ id: 3, ...undated, memberIds: [2], cities: [zq] }),
    ];
    const forward = map(items);
    const backward = map([...items].reverse().map((i) => ({ ...i, cities: [...i.cities].reverse() })));
    expect(backward).toEqual(forward);
    expect(TravelMapResponseSchema.safeParse(forward).success).toBe(true);
  });

  it('the derivation reads no name or note: the item declares exactly its fields, now with cities', () => {
    expect(Object.keys(item({ id: 1 })).sort()).toEqual(
      ['cities', 'id', 'memberIds', 'needsConfirm', 'periodEnd', 'periodLabel', 'periodStart', 'places', 'went'],
    );
  });
});

// ─── C15 label ───────────────────────────────────────────────────────────────────────────────

describe('PL4-C15 the label', () => {
  it.each([
    [{ name: 'Zqtown', parentKind: 'state', code: 'IL' }, 'Zqtown, Illinois'],
    [{ name: 'Zqville', parentKind: 'country', code: 'FR' }, 'Zqville, France'],
    [{ name: 'Zqtown', parentKind: 'country', code: 'IL' }, 'Zqtown, Israel'],
    [{ name: 'Zqtown', parentKind: 'state', code: 'DC' }, 'Zqtown, District of Columbia'],
  ] as const)('%j reads %s', (city, label) => {
    expect(cityLabel(city)).toBe(label);
  });

  it('is null when the parent is not in the catalog', () => {
    expect(cityLabel({ name: 'Zqtown', parentKind: 'state', code: 'ZZ' })).toBeNull();
    expect(cityLabel({ name: 'Zqtown', parentKind: 'country', code: 'TX' })).toBeNull();
    expect(cityLabel({ name: 'Zqtown', parentKind: 'state', code: 'il' })).toBeNull();
  });

  it('is exactly planPlaceLabel, so a city and a typed place read alike', () => {
    for (const c of [
      { name: 'Zqtown', parentKind: 'state', code: 'IL' },
      { name: 'Zqville', parentKind: 'country', code: 'FR' },
      { name: 'Zq', parentKind: 'state', code: 'ZZ' },
    ] as const) {
      expect(cityLabel(c)).toBe(planPlaceLabel({ kind: c.parentKind, code: c.code, name: c.name }));
    }
  });
});

// ─── C16 map response schema ─────────────────────────────────────────────────────────────────

describe('PL4-C16 the map response schema with city facts', () => {
  const cityFact = { memberId: 1, name: 'Zqtown', parentKind: 'state', code: 'IL', lat: 41.5, lon: -87.5, status: 'visited', itemId: 4, label: '2001' };
  const ok = {
    members: [
      { id: 1, pinColor: 'blue', counts: { countries: 0, states: 1, parks: 0, territories: 0, cities: 1 } },
      { id: 2, pinColor: 'orange', counts: { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 } },
    ],
    facts: [{ memberId: 1, kind: 'state', code: 'IL', status: 'visited', itemId: 4, label: '2001', pinless: true }],
    cityFacts: [cityFact] as unknown[],
  };
  const withCities = (cityFacts: unknown[]) => ({ ...ok, cityFacts });

  it('parses a city fact, an undated label of null, and an empty cityFacts', () => {
    expect(TravelMapResponseSchema.safeParse(ok).success).toBe(true);
    expect(TravelMapResponseSchema.safeParse(withCities([{ ...cityFact, label: null }])).success).toBe(true);
    expect(TravelMapResponseSchema.safeParse(withCities([])).success).toBe(true);
  });

  it('cityFacts is required, and a member count of cities is required', () => {
    const rest: Record<string, unknown> = { ...ok };
    delete rest.cityFacts;
    expect(TravelMapResponseSchema.safeParse(rest).success).toBe(false);
    const noCount = { ...ok, members: [{ id: 1, pinColor: 'blue', counts: { countries: 0, states: 1, parks: 0 } }] };
    expect(TravelMapResponseSchema.safeParse(noCount).success).toBe(false);
  });

  it('refuses an extra key on a city fact and at the top', () => {
    expect(TravelMapResponseSchema.safeParse(withCities([{ ...cityFact, population: 5 }])).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse(withCities([{ ...cityFact, source: 'list' }])).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse({ ...ok, cities: [] }).success).toBe(false);
  });

  it.each([
    ['latitude 91', { lat: 91 }],
    ['latitude -91', { lat: -91 }],
    ['longitude 181', { lon: 181 }],
    ['longitude -181', { lon: -181 }],
    ['a text latitude', { lat: '41.5' }],
    ['a null latitude', { lat: null }],
    ['a null longitude', { lon: null }],
    ['an infinite latitude', { lat: Infinity }],
    ['a NaN longitude', { lon: Number.NaN }],
    ['an unknown status', { status: 'went' }],
    ['a zero item id', { itemId: 0 }],
    ['an empty label', { label: '' }],
    ['an empty name', { name: '' }],
    ['a parent code outside the catalog', { code: 'ZZ' }],
    ['a country code under the state kind', { code: 'FR' }],
    ['the United States as a country parent', { parentKind: 'country', code: 'US' }],
    ['a member that is not listed', { memberId: 7 }],
  ])('refuses %s', (_label, over) => {
    expect(TravelMapResponseSchema.safeParse(withCities([{ ...cityFact, ...over }])).success).toBe(false);
  });

  it('accepts the poles and the antimeridian (the ranges are inclusive)', () => {
    for (const [lat, lon] of [[90, 180], [-90, -180], [0.5, 0.5]]) {
      expect(TravelMapResponseSchema.safeParse(withCities([{ ...cityFact, lat, lon }])).success).toBe(true);
    }
  });

  it('city facts are ordered by member, then country before state, then code, then name, then visited before planned', () => {
    const fr = { ...cityFact, parentKind: 'country', code: 'FR', name: 'Zqville' };
    const planned = { ...cityFact, status: 'planned', itemId: 5 };
    const other = { ...cityFact, name: 'Zqvilla' };
    const two = { ...cityFact, memberId: 2 };
    const sorted = [fr, cityFact, planned, other, two];
    // other (Zqvilla) sorts before Zqtown? 'Zqti' < 'Zqvi', so Zqtown first.
    expect(TravelMapResponseSchema.safeParse(withCities(sorted)).success).toBe(true);
    expect(TravelMapResponseSchema.safeParse(withCities([cityFact, fr])).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse(withCities([planned, cityFact])).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse(withCities([two, cityFact])).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse(withCities([other, cityFact])).success).toBe(false);
  });

  it('refuses the same city twice, also as a case variant of the name', () => {
    expect(TravelMapResponseSchema.safeParse(withCities([cityFact, cityFact])).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse(withCities([{ ...cityFact, name: 'ZQTOWN' }, cityFact])).success).toBe(false);
  });

  it('a place fact accepts pinless true and refuses false, a string and a number', () => {
    const fact = ok.facts[0] as object;
    const body = (f: object) => ({ ...ok, facts: [f] });
    expect(TravelMapResponseSchema.safeParse(body(fact)).success).toBe(true);
    const bare: Record<string, unknown> = { ...fact };
    delete bare.pinless;
    expect(TravelMapResponseSchema.safeParse(body(bare)).success).toBe(true);
    for (const bad of [false, 'true', 1, null]) {
      expect(TravelMapResponseSchema.safeParse(body({ ...fact, pinless: bad })).success).toBe(false);
    }
  });
});

// ─── Search schemas and layering ─────────────────────────────────────────────────────────────

describe('PL4 search schemas and constants', () => {
  const result = { key: 's:IL:4185:-8765', name: 'Zqtown', parentKind: 'state', code: 'IL', label: 'Zqtown, Illinois' };

  it('states the caps', () => {
    expect(CITY_SEARCH_MAX_RESULTS).toBe(8);
    expect(CITY_SEARCH_QUERY_MIN).toBe(2);
    expect(CITY_SEARCH_QUERY_MAX).toBe(60);
  });

  it('the query is trimmed and must be 2 to 60 characters', () => {
    expect(CitySearchQuerySchema.parse('  zq ')).toBe('zq');
    expect(CitySearchQuerySchema.safeParse('zq').success).toBe(true);
    expect(CitySearchQuerySchema.safeParse('x'.repeat(60)).success).toBe(true);
    for (const bad of ['', ' ', 'z', ' z ', 'x'.repeat(61), 5, null]) {
      expect(CitySearchQuerySchema.safeParse(bad).success).toBe(false);
    }
  });

  it('a result has exactly key, name, parentKind, code and label; coordinates and population are refused', () => {
    expect(CitySearchResultSchema.safeParse(result).success).toBe(true);
    expect(Object.keys(result).sort()).toEqual(['code', 'key', 'label', 'name', 'parentKind']);
    for (const extra of [{ lat: 1 }, { lon: 1 }, { pop: 5 }, { population: 5 }]) {
      expect(CitySearchResultSchema.safeParse({ ...result, ...extra }).success).toBe(false);
    }
    expect(CitySearchResultSchema.safeParse({ ...result, key: 'c:ZZ:1:1' }).success).toBe(false);
  });

  it('the response holds at most 8 results, and none is a real answer', () => {
    expect(CitySearchResponseSchema.safeParse({ cities: [] }).success).toBe(true);
    expect(CitySearchResponseSchema.safeParse({ cities: Array.from({ length: 8 }, () => result) }).success).toBe(true);
    expect(CitySearchResponseSchema.safeParse({ cities: Array.from({ length: 9 }, () => result) }).success).toBe(false);
    expect(CitySearchResponseSchema.safeParse({ cities: [], total: 0 }).success).toBe(false);
    expect(CitySearchResponseSchema.safeParse({}).success).toBe(false);
  });
});

describe('PL4 layering', () => {
  const source = readFileSync(resolve(__dirname, 'travelCities.ts'), 'utf8');
  const imports: string[] = [];
  const re = /^import[^;]*?from '([^']+)';$/gm;
  for (let m = re.exec(source); m !== null; m = re.exec(source)) imports.push(m[1] as string);

  it('imports only zod, ./places and ./placePlans (trips.ts and travel.ts import this file, so never the reverse)', () => {
    expect(imports.length).toBeGreaterThan(0);
    for (const spec of imports) expect(['zod', './places', './placePlans']).toContain(spec);
  });

  it.each(['new Date(', 'Date.now', 'Date.UTC', 'Intl.', 'toLocale', 'localeCompare', 'console.', 'dangerouslySetInnerHTML', 'process.env'])(
    'does not contain %s',
    (needle) => {
      expect(source.includes(needle)).toBe(false);
    },
  );

  it('does not import trips or travel', () => {
    expect(imports.some((s) => s.includes('trips') || s.includes('travel'))).toBe(false);
  });
});
