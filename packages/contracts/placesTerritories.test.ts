// PL5 contract cases PL5-C1 to PL5-C14 (plan/tasks/PL5-travel-territories/SPEC.md "Named test cases"). Pure: no database, no
// clock, no network. `today` and every date are literals (2001 for past, 2099 for upcoming); the towns are fabricated
// (Zqtown, Zqville), never a place from a real itinerary.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLACE_TERRITORIES } from './placesTerritories';
import { PLACE_COUNTRIES, PLACE_PARKS, PLACE_STATES } from './placesCatalog';
import {
  PLACE_COUNTRY_COUNT,
  PLACE_KINDS,
  PLACE_PARK_COUNT,
  PLACE_STATE_COUNT,
  PLACE_TERRITORY_COUNT,
  PlaceCountsSchema,
  PlaceKindSchema,
  isPlaceInCatalog,
  placeLookup,
} from './places';
import {
  TripCreateRequestSchema,
  TripItemPlaceRequestSchema,
  TripItemPlaceSchema,
  TripSummarySchema,
  compareTripItemPlaces,
} from './trips';
import {
  CITY_PARENT_KINDS,
  TripCitiesRequestSchema,
  TripCitySchema,
  TripCityTypedRequestSchema,
  cityIdentity,
  cityLabel,
  cityListKey,
  compareTripCities,
  parseCityListKey,
} from './travelCities';
import { TravelMapResponseSchema, deriveTravelMap, travelPlaceLabel } from './travel';
import type { TravelMapItem } from './travel';
import { planPlaceLabel } from './placePlans';

const TODAY = '2027-03-10';
const collator = new Intl.Collator('en');
const countryCodes = new Set(PLACE_COUNTRIES.map((c) => c.code));
const territoryCodes = PLACE_TERRITORIES.map((t) => t.code);

// ─── C1 catalog shape ────────────────────────────────────────────────────────────────────────

describe('PL5-C1 the territories catalog', () => {
  it('has exactly 47 entries with unique upper-case two-letter codes', () => {
    expect(PLACE_TERRITORIES).toHaveLength(47);
    expect(new Set(territoryCodes).size).toBe(47);
    for (const t of PLACE_TERRITORIES) expect(t.code).toMatch(/^[A-Z]{2}$/);
  });

  it('names are non-empty and unique ignoring case', () => {
    for (const t of PLACE_TERRITORIES) expect(t.name.length).toBeGreaterThan(0);
    expect(new Set(PLACE_TERRITORIES.map((t) => t.name.toLowerCase())).size).toBe(47);
  });

  it.each(PLACE_TERRITORIES.map((t) => [t.code, t.name, t] as const))('%s %s shares no code with a Countries-catalog entry', (code) => {
    expect(countryCodes.has(code)).toBe(false);
  });

  it('every non-null sovereign is a Countries-catalog code', () => {
    for (const t of PLACE_TERRITORIES) {
      if (t.sovereign !== null) expect(countryCodes.has(t.sovereign), `${t.code} -> ${t.sovereign}`).toBe(true);
    }
  });

  it('exactly AQ, TW, XK and EH have no sovereign', () => {
    expect(PLACE_TERRITORIES.filter((t) => t.sovereign === null).map((t) => t.code).sort()).toEqual(['AQ', 'EH', 'TW', 'XK']);
  });

  it('is in order by name under Intl.Collator("en")', () => {
    for (let i = 1; i < PLACE_TERRITORIES.length; i += 1) {
      const prev = PLACE_TERRITORIES[i - 1];
      const cur = PLACE_TERRITORIES[i];
      expect(collator.compare(prev!.name, cur!.name), `${prev!.name} before ${cur!.name}`).toBeLessThanOrEqual(0);
    }
  });

  it('coordinates are in range with at most 4 decimals, latitude first', () => {
    const decimals = (n: number) => (String(n).split('.')[1] ?? '').length;
    for (const t of PLACE_TERRITORIES) {
      expect(Math.abs(t.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(t.lon)).toBeLessThanOrEqual(180);
      expect(decimals(t.lat), `${t.code} lat`).toBeLessThanOrEqual(4);
      expect(decimals(t.lon), `${t.code} lon`).toBeLessThanOrEqual(4);
    }
  });

  it('anchors: Puerto Rico, Greenland, Taipei and Papeete sit where they should (a swapped pair would not)', () => {
    const near = (code: string, lat: number, lon: number) => {
      const t = placeLookup('territory', code);
      expect(t, code).toBeDefined();
      expect(Math.abs(t!.lat - lat), `${code} lat`).toBeLessThanOrEqual(1.5);
      expect(Math.abs(t!.lon - lon), `${code} lon`).toBeLessThanOrEqual(1.5);
    };
    near('PR', 18.4, -66.1);
    near('GL', 64.2, -51.7);
    near('TW', 25.0, 121.5);
    near('PF', -17.5, -149.6);
    near('HK', 22.3, 114.2);
  });

  it('the data file names no kind and has no imports (data only)', () => {
    const source = readFileSync(resolve(__dirname, 'placesTerritories.ts'), 'utf8');
    expect(source.includes("'territory'")).toBe(false);
    expect(/^import /m.test(source)).toBe(false);
  });
});

// ─── C2 counts and sizes ─────────────────────────────────────────────────────────────────────

describe('PL5-C2 counts and sizes', () => {
  it('the territory count is 47 and the Countries count stays 195', () => {
    expect(PLACE_TERRITORY_COUNT).toBe(47);
    expect(PLACE_TERRITORY_COUNT).toBe(PLACE_TERRITORIES.length);
    expect(PLACE_COUNTRY_COUNT).toBe(195);
    expect(PLACE_COUNTRIES).toHaveLength(195);
    expect(PLACE_STATES).toHaveLength(PLACE_STATE_COUNT);
    expect(PLACE_PARKS).toHaveLength(PLACE_PARK_COUNT);
  });

  it('no territory code is in the Countries catalog, and none of the old exclusions moved into it', () => {
    for (const code of territoryCodes) expect(PLACE_COUNTRIES.some((c) => c.code === code), code).toBe(false);
    for (const code of ['PR', 'HK', 'GL', 'TW', 'XK']) expect(PLACE_COUNTRIES.some((c) => c.code === code)).toBe(false);
  });
});

// ─── C3 kind order and lookups ───────────────────────────────────────────────────────────────

describe('PL5-C3 the kind and its lookups', () => {
  it('territory is appended: the first three keep their relative order', () => {
    expect([...PLACE_KINDS]).toEqual(['country', 'state', 'park', 'territory']);
    expect(PlaceKindSchema.safeParse('territory').success).toBe(true);
    expect(PlaceKindSchema.safeParse('island').success).toBe(false);
  });

  it('isPlaceInCatalog and placeLookup know territories, case-sensitively', () => {
    expect(isPlaceInCatalog('territory', 'PR')).toBe(true);
    expect(isPlaceInCatalog('territory', 'XK')).toBe(true);
    for (const bad of ['pr', 'PRI', 'ZZ', '', 'FR', 'TX']) expect(isPlaceInCatalog('territory', bad), bad).toBe(false);
    expect(placeLookup('territory', 'PR')?.name).toBe('Puerto Rico');
    expect(placeLookup('territory', 'pr')).toBeUndefined();
  });

  it('a country or state code is not a territory, and a territory code is not a country', () => {
    expect(isPlaceInCatalog('territory', 'JP')).toBe(false);
    expect(isPlaceInCatalog('country', 'PR')).toBe(false);
    expect(isPlaceInCatalog('state', 'PR')).toBe(false);
  });

  it('MS and NC resolve per kind (Montserrat or Mississippi, New Caledonia or North Carolina)', () => {
    expect(placeLookup('territory', 'MS')?.name).toBe('Montserrat');
    expect(placeLookup('state', 'MS')?.name).toBe('Mississippi');
    expect(placeLookup('territory', 'NC')?.name).toBe('New Caledonia');
    expect(placeLookup('state', 'NC')?.name).toBe('North Carolina');
  });
});

// ─── C4 and C5 the place request ─────────────────────────────────────────────────────────────

describe('PL5-C4 a territory place in a request', () => {
  const parse = (body: unknown) => TripItemPlaceRequestSchema.safeParse(body);

  it('accepts every catalog code', () => {
    for (const code of territoryCodes) expect(parse({ kind: 'territory', code }).success, code).toBe(true);
  });

  it.each([
    ['an unknown code', { kind: 'territory', code: 'XX' }],
    ['a lower-case code', { kind: 'territory', code: 'pf' }],
    ['a country code', { kind: 'territory', code: 'FR' }],
    ['a state code that is not a territory', { kind: 'territory', code: 'TX' }],
    ['an empty code', { kind: 'territory', code: '' }],
    ['a three-letter code', { kind: 'territory', code: 'PRI' }],
  ])('refuses %s, with the issue on code', (_label, body) => {
    const r = parse(body);
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.path).toEqual(['code']);
  });

  it('refuses a territory code under the country kind', () => {
    expect(parse({ kind: 'country', code: 'PR' }).success).toBe(false);
  });

  it('a create body accepts a territory place beside the other kinds', () => {
    const day = { name: 'ZQPL5 trip', precision: 'day', start: '2099-04-12', end: '2099-04-18' };
    const places = [{ kind: 'country', code: 'FR' }, { kind: 'territory', code: 'PF' }];
    expect(TripCreateRequestSchema.safeParse({ ...day, places }).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse({ ...day, places: [{ kind: 'territory', code: 'XX' }] }).success).toBe(false);
  });
});

describe('PL5-C5 a territory is never a typed place', () => {
  it('a name on a territory is refused, with the issue on kind', () => {
    const r = TripItemPlaceRequestSchema.safeParse({ kind: 'territory', code: 'PF', name: 'Zqtown' });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues[0]?.path).toEqual(['kind']);
      expect(r.error.issues[0]?.message).toBe('a typed place needs a country or state');
    }
  });

  it('a name on a country or a state is still accepted', () => {
    expect(TripItemPlaceRequestSchema.safeParse({ kind: 'country', code: 'FR', name: 'Zqtown' }).success).toBe(true);
    expect(TripItemPlaceRequestSchema.safeParse({ kind: 'state', code: 'IL', name: 'Zqtown' }).success).toBe(true);
  });

  it('the stored shape refuses a named territory too', () => {
    expect(TripItemPlaceSchema.safeParse({ kind: 'territory', code: 'PF' }).success).toBe(true);
    expect(TripItemPlaceSchema.safeParse({ kind: 'territory', code: 'PF', name: 'Zqtown' }).success).toBe(false);
  });
});

// ─── C6 place order ──────────────────────────────────────────────────────────────────────────

describe('PL5-C6 places are ordered country, state, park, territory, then code in byte order', () => {
  const ordered = [
    { kind: 'country', code: 'FR' },
    { kind: 'state', code: 'MS' },
    { kind: 'park', code: 'yell' },
    { kind: 'territory', code: 'GL' },
    { kind: 'territory', code: 'MS' },
    { kind: 'territory', code: 'PR' },
  ] as const;

  it('the comparator agrees pairwise with that order', () => {
    for (let i = 0; i < ordered.length; i += 1) {
      for (let j = 0; j < ordered.length; j += 1) {
        expect(Math.sign(compareTripItemPlaces(ordered[i]!, ordered[j]!))).toBe(Math.sign(i - j));
      }
    }
  });

  it('a state and a territory with one code are two places, the state first', () => {
    expect(compareTripItemPlaces({ kind: 'state', code: 'MS' }, { kind: 'territory', code: 'MS' })).toBeLessThan(0);
  });

  it('a response lists them in that order and refuses another', () => {
    const summary = {
      id: 3,
      name: 'ZQPL5 trip',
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
      places: ordered.map((p) => ({ ...p })),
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
    expect(TripSummarySchema.safeParse(summary).success).toBe(true);
    expect(TripSummarySchema.safeParse({ ...summary, places: [...summary.places].reverse() }).success).toBe(false);
  });
});

// ─── C7 city key ─────────────────────────────────────────────────────────────────────────────

describe('PL5-C7 the territory city key', () => {
  it('writes t:<code>:<lat x 100>:<lon x 100> and parses it back', () => {
    const key = cityListKey('territory', 'PR', 18.47, -66.1);
    expect(key).toBe('t:PR:1847:-6610');
    expect(parseCityListKey(key)).toEqual({ parentKind: 'territory', code: 'PR', latE2: 1847, lonE2: -6610 });
  });

  it('every territory code round-trips', () => {
    // Antarctica (PL6) is a territory but not a city parent, so it has no key.
    for (const t of PLACE_TERRITORIES.filter((x) => x.code !== 'AQ')) {
      const key = cityListKey('territory', t.code, t.lat, t.lon);
      expect(key.startsWith(`t:${t.code}:`)).toBe(true);
      expect(parseCityListKey(key)?.parentKind).toBe('territory');
    }
  });

  it('existing c: and s: keys are produced exactly as before', () => {
    expect(cityListKey('country', 'FR', 48.8566, 2.3522)).toBe('c:FR:4886:235');
    expect(cityListKey('state', 'IL', 41.85, -87.65)).toBe('s:IL:4185:-8765');
  });

  it.each([
    ['a country letter on a territory code', 'c:PR:1847:-6610'],
    ['a state letter on a territory code', 's:PR:1847:-6610'],
    ['a t key on a country code', 't:FR:1847:-6610'],
    ['a t key on a state code', 't:TX:1847:-6610'],
    ['a t key on the United States', 't:US:1847:-6610'],
    ['a lower-case code', 't:pr:1847:-6610'],
    ['negative zero', 't:PR:-0:5'],
    ['an out-of-range latitude', 't:PR:9001:0'],
  ])('refuses %s', (_label, key) => {
    expect(parseCityListKey(key)).toBeNull();
  });

  it('throws RangeError for a territory parent outside the catalog or a code of another kind', () => {
    expect(() => cityListKey('territory', 'FR', 1, 1)).toThrow(RangeError);
    expect(() => cityListKey('territory', 'ZZ', 1, 1)).toThrow(RangeError);
    expect(() => cityListKey('country', 'PR', 1, 1)).toThrow(RangeError);
    expect(() => cityListKey('state', 'PR', 1, 1)).toThrow(RangeError);
  });

  it('MS keeps both letters: s:MS is Mississippi, t:MS is Montserrat', () => {
    expect(parseCityListKey('s:MS:3200:-9000')?.parentKind).toBe('state');
    expect(parseCityListKey('t:MS:1679:-6221')?.parentKind).toBe('territory');
  });
});

// ─── C8 city parent rules ────────────────────────────────────────────────────────────────────

describe('PL5-C8 city parent rules', () => {
  const typed = (parentKind: unknown, code: unknown) => TripCityTypedRequestSchema.safeParse({ parentKind, code, name: 'Zqtown' });

  it('the parent kinds are country, state, territory in that order', () => {
    expect([...CITY_PARENT_KINDS]).toEqual(['country', 'state', 'territory']);
  });

  it('a territory is an accepted parent for a catalog code', () => {
    expect(typed('territory', 'PR').success).toBe(true);
    expect(typed('territory', 'MS').success).toBe(true);
    expect(typed('territory', 'XK').success).toBe(true);
  });

  it('a territory code under another kind, and another kind under territory, are refused on code', () => {
    for (const [kind, code] of [['country', 'PR'], ['state', 'PR'], ['territory', 'FR'], ['territory', 'TX'], ['territory', 'ZZ'], ['territory', 'pr']]) {
      const r = typed(kind, code);
      expect(r.success, `${kind} ${code}`).toBe(false);
      if (!r.success) expect(r.error.issues[0]?.path).toEqual(['code']);
    }
  });

  it('a US city still needs a state, and Puerto Rico is not the US', () => {
    const us = typed('country', 'US');
    expect(us.success).toBe(false);
    if (!us.success) expect(us.error.issues[0]?.path).toEqual(['parentKind']);
    expect(typed('state', 'IL').success).toBe(true);
    expect(typed('state', 'PR').success).toBe(false);
  });

  it('a list-key request for a territory city is accepted by the request union', () => {
    expect(TripCitiesRequestSchema.safeParse([{ listKey: 't:PR:1847:-6610' }]).success).toBe(true);
  });

  it('the identity includes the parent kind: Montserrat and Mississippi do not collide', () => {
    const t = { parentKind: 'territory', code: 'MS', name: 'Zqtown' } as const;
    const s = { parentKind: 'state', code: 'MS', name: 'Zqtown' } as const;
    expect(cityIdentity(t)).not.toBe(cityIdentity(s));
    expect(TripCitiesRequestSchema.safeParse([t, s]).success).toBe(true);
    expect(TripCitiesRequestSchema.safeParse([t, { ...t, name: 'ZQTOWN' }]).success).toBe(false);
  });

  it('cities sort country, state, then territory', () => {
    const c = (parentKind: 'country' | 'state' | 'territory', code: string) => ({ parentKind, code, name: 'Zqa' });
    expect(compareTripCities(c('state', 'ZZ'), c('territory', 'AA'))).toBeLessThan(0);
    expect(compareTripCities(c('country', 'ZW'), c('territory', 'AA'))).toBeLessThan(0);
    expect(compareTripCities(c('territory', 'GL'), c('territory', 'PR'))).toBeLessThan(0);
  });

  it('a response entry under a territory parent is accepted, one outside the catalog is not', () => {
    expect(TripCitySchema.safeParse({ name: 'Zqtown', parentKind: 'territory', code: 'PR', source: 'list', onList: true }).success).toBe(true);
    expect(TripCitySchema.safeParse({ name: 'Zqtown', parentKind: 'territory', code: 'FR', source: 'list', onList: true }).success).toBe(false);
  });
});

// ─── C9 to C11 map derivation ────────────────────────────────────────────────────────────────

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
const map = (items: TravelMapItem[]) => deriveTravelMap({ today: TODAY, members, items });

describe('PL5-C9 territory facts and counts', () => {
  it('a territory place is a regular fact of its own kind and counts under territories, never countries', () => {
    const r = map([item({ id: 1, places: [{ kind: 'territory', code: 'PF' }, { kind: 'country', code: 'FR' }] })]);
    expect(r.facts.map((f) => `${f.kind}:${f.code}`)).toEqual(['country:FR', 'territory:PF']);
    expect(r.members[0]?.counts).toEqual({ countries: 1, states: 0, parks: 0, territories: 1, cities: 0 });
    expect(r.members[1]?.counts).toEqual({ countries: 0, states: 0, parks: 0, territories: 0, cities: 0 });
  });

  it('a territory code outside the catalog or of the wrong kind yields nothing', () => {
    for (const p of [{ kind: 'territory', code: 'ZZ' }, { kind: 'territory', code: 'pf' }, { kind: 'territory', code: 'FR' }, { kind: 'country', code: 'PF' }] as const) {
      const r = map([item({ id: 1, places: [p] })]);
      expect(r.facts).toEqual([]);
      expect(r.members[0]?.counts).toEqual({ countries: 0, states: 0, parks: 0, territories: 0, cities: 0 });
    }
  });

  it('a territory and a state with one code are two places', () => {
    const r = map([item({ id: 1, places: [{ kind: 'state', code: 'NC' }, { kind: 'territory', code: 'NC' }] })]);
    expect(r.facts.map((f) => `${f.kind}:${f.code}`)).toEqual(['state:NC', 'territory:NC']);
    expect(r.members[0]?.counts).toMatchObject({ states: 1, territories: 1, countries: 0 });
  });

  it('items with no territory produce the same facts as before, with territories 0', () => {
    const r = map([item({ id: 1, places: [{ kind: 'country', code: 'JP' }, { kind: 'park', code: 'yell' }] })]);
    expect(r.facts).toEqual([
      { memberId: 1, kind: 'country', code: 'JP', status: 'visited', itemId: 1, label: 'May 1 – May 9, 2001' },
      { memberId: 1, kind: 'park', code: 'yell', status: 'visited', itemId: 1, label: 'May 1 – May 9, 2001' },
    ]);
    expect(r.members[0]?.counts.territories).toBe(0);
  });

  it('a result parses as a map response', () => {
    const r = map([item({ id: 1, places: [{ kind: 'territory', code: 'GL' }] })]);
    expect(TravelMapResponseSchema.safeParse(r).success).toBe(true);
  });

  it('travelPlaceLabel names a territory and null for an orphan', () => {
    expect(travelPlaceLabel({ kind: 'territory', code: 'PR' })).toBe('Puerto Rico');
    expect(travelPlaceLabel({ kind: 'territory', code: 'FR' })).toBeNull();
  });
});

describe('PL5-C10 a city under a territory', () => {
  const zq = { parentKind: 'territory', code: 'PR', name: 'Zqtown', lat: 18.4, lon: -66.1 } as const;
  const zqLost = { ...zq, lat: null, lon: null } as const;

  it('yields a city fact, a pinless territory parent, and counts the parent and the city once each', () => {
    const r = map([item({ id: 1, cities: [zq] })]);
    expect(r.cityFacts).toEqual([
      { memberId: 1, name: 'Zqtown', parentKind: 'territory', code: 'PR', lat: 18.4, lon: -66.1, status: 'visited', itemId: 1, label: 'May 1 – May 9, 2001' },
    ]);
    expect(r.facts).toEqual([
      { memberId: 1, kind: 'territory', code: 'PR', status: 'visited', itemId: 1, label: 'May 1 – May 9, 2001', pinless: true },
    ]);
    expect(r.members[0]?.counts).toEqual({ countries: 0, states: 0, parks: 0, territories: 1, cities: 1 });
    expect(TravelMapResponseSchema.safeParse(r).success).toBe(true);
  });

  it('an unresolved city yields only the parent, not pinless, and still counts', () => {
    const r = map([item({ id: 1, cities: [zqLost] })]);
    expect(r.cityFacts).toEqual([]);
    expect('pinless' in (r.facts[0] as object)).toBe(false);
    expect(r.members[0]?.counts).toMatchObject({ territories: 1, cities: 1 });
  });

  it('the territory parent is not pinless when the catalog place is on the same item', () => {
    const r = map([item({ id: 1, places: [{ kind: 'territory', code: 'PR' }], cities: [zq] })]);
    expect('pinless' in (r.facts[0] as object)).toBe(false);
    expect(r.cityFacts).toHaveLength(1);
  });

  it('a city whose territory parent is outside the catalog yields nothing', () => {
    const r = map([item({ id: 1, cities: [{ ...zq, code: 'FR' }] })]);
    expect(r.facts).toEqual([]);
    expect(r.cityFacts).toEqual([]);
  });

  it('a Puerto Rico city never marks the United States as visited', () => {
    const r = map([item({ id: 1, cities: [zq] })]);
    expect(r.facts.some((f) => f.code === 'US')).toBe(false);
  });
});

describe('PL5-C11 a territory on a past and an upcoming item', () => {
  it('gives a visited and a planned fact, visited first, and counts it once', () => {
    const r = map([
      item({ id: 1, places: [{ kind: 'territory', code: 'GL' }] }),
      item({ id: 2, ...upcoming, places: [{ kind: 'territory', code: 'GL' }] }),
    ]);
    expect(r.facts.map((f) => `${f.kind}:${f.code}:${f.status}`)).toEqual(['territory:GL:visited', 'territory:GL:planned']);
    expect(r.members[0]?.counts.territories).toBe(1);
  });

  it('a planned territory alone is not counted', () => {
    const r = map([item({ id: 2, ...upcoming, places: [{ kind: 'territory', code: 'GL' }] })]);
    expect(r.facts.map((f) => f.status)).toEqual(['planned']);
    expect(r.members[0]?.counts.territories).toBe(0);
  });
});

// ─── C12 counts schema ───────────────────────────────────────────────────────────────────────

describe('PL5-C12 PlaceCountsSchema carries territories', () => {
  const counts = { countries: 1, states: 0, parks: 2, territories: 3, cities: 0 };

  it('accepts the five-key shape', () => {
    expect(PlaceCountsSchema.safeParse(counts).success).toBe(true);
  });

  it('territories is required: the four-key shape is refused', () => {
    const rest: Record<string, unknown> = { ...counts };
    delete rest.territories;
    expect(PlaceCountsSchema.safeParse(rest).success).toBe(false);
  });

  it('territories is a non-negative integer, never null or text', () => {
    for (const bad of [null, '1', -1, 1.5]) expect(PlaceCountsSchema.safeParse({ ...counts, territories: bad }).success).toBe(false);
  });

  it('an extra key is still refused', () => {
    expect(PlaceCountsSchema.safeParse({ ...counts, regions: 0 }).success).toBe(false);
  });
});

// ─── C13 map response schema ─────────────────────────────────────────────────────────────────

describe('PL5-C13 the map response accepts territory facts in order', () => {
  const fact = (kind: string, code: string) => ({ memberId: 1, kind, code, status: 'visited', itemId: 4, label: '2001' });
  const ok = {
    members: [{ id: 1, pinColor: 'blue', counts: { countries: 0, states: 0, parks: 1, territories: 1, cities: 0 } }],
    facts: [fact('park', 'yell'), fact('territory', 'PR')],
    cityFacts: [] as unknown[],
  };

  it('parses a territory fact after the park fact', () => {
    expect(TravelMapResponseSchema.safeParse(ok).success).toBe(true);
  });

  it('refuses a territory fact before a park fact, and an unknown kind', () => {
    expect(TravelMapResponseSchema.safeParse({ ...ok, facts: [fact('territory', 'PR'), fact('park', 'yell')] }).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse({ ...ok, facts: [fact('island', 'PR')] }).success).toBe(false);
  });

  it('refuses a territory fact for a code outside the catalog or of another kind', () => {
    expect(TravelMapResponseSchema.safeParse({ ...ok, facts: [fact('territory', 'FR')] }).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse({ ...ok, facts: [fact('country', 'PR')] }).success).toBe(false);
  });

  it('refuses a member whose counts lack territories', () => {
    const noTerritories = { ...ok, members: [{ id: 1, pinColor: 'blue', counts: { countries: 0, states: 0, parks: 1, cities: 0 } }] };
    expect(TravelMapResponseSchema.safeParse(noTerritories).success).toBe(false);
  });

  it('a territory city fact is accepted and a country city fact for a territory code is not', () => {
    const city = { memberId: 1, name: 'Zqtown', parentKind: 'territory', code: 'PR', lat: 18.4, lon: -66.1, status: 'visited', itemId: 4, label: '2001' };
    expect(TravelMapResponseSchema.safeParse({ ...ok, cityFacts: [city] }).success).toBe(true);
    expect(TravelMapResponseSchema.safeParse({ ...ok, cityFacts: [{ ...city, parentKind: 'country' }] }).success).toBe(false);
  });
});

// ─── C14 labels ──────────────────────────────────────────────────────────────────────────────

describe('PL5-C14 labels', () => {
  it('a city under a territory reads "<name>, <territory name>"', () => {
    expect(cityLabel({ name: 'Zqtown', parentKind: 'territory', code: 'PR' })).toBe('Zqtown, Puerto Rico');
    expect(cityLabel({ name: 'Zqtown', parentKind: 'territory', code: 'XK' })).toBe('Zqtown, Kosovo');
  });

  it('is null when the territory is not in the catalog', () => {
    expect(cityLabel({ name: 'Zqtown', parentKind: 'territory', code: 'FR' })).toBeNull();
    expect(cityLabel({ name: 'Zqtown', parentKind: 'territory', code: 'pr' })).toBeNull();
  });

  it('is exactly planPlaceLabel for a territory, and a territory place reads its catalog name', () => {
    expect(cityLabel({ name: 'Zqtown', parentKind: 'territory', code: 'GL' })).toBe(
      planPlaceLabel({ kind: 'territory', code: 'GL', name: 'Zqtown' }),
    );
    for (const t of PLACE_TERRITORIES) expect(planPlaceLabel({ kind: 'territory', code: t.code })).toBe(t.name);
  });
});

// ─── PL6 Antarctica (plan/tasks/PL6-travel-antarctica/SPEC.md "Named test cases") ────────────

describe('PL6-C1 Antarctica in the catalog', () => {
  const aq = PLACE_TERRITORIES.find((t) => t.code === 'AQ');

  it('is present with no sovereign, and the null set is exactly AQ, EH, TW, XK', () => {
    expect(PLACE_TERRITORIES).toHaveLength(47);
    expect(aq).toBeDefined();
    expect(aq?.name).toBe('Antarctica');
    expect(aq?.sovereign).toBeNull();
    expect(PLACE_TERRITORIES.filter((t) => t.sovereign === null).map((t) => t.code).sort()).toEqual(['AQ', 'EH', 'TW', 'XK']);
  });

  it('sits between Anguilla and Aruba in collator order', () => {
    const names = PLACE_TERRITORIES.map((t) => t.name);
    const i = names.indexOf('Antarctica');
    expect(names[i - 1]).toBe('Anguilla');
    expect(names[i + 1]).toBe('Aruba');
  });

  it('latitude is negative (south) and the coordinates are in range', () => {
    expect(aq!.lat).toBeLessThan(0);
    expect(aq!.lat).toBeLessThan(-70);
    expect(aq!.lat).toBeGreaterThan(-89);
    expect(Math.abs(aq!.lon)).toBeLessThanOrEqual(180);
  });
});

describe('PL6-C2 counts', () => {
  it('the territory count is 47, the Countries count stays 195, and AQ is in no other catalog', () => {
    expect(PLACE_TERRITORY_COUNT).toBe(47);
    expect(PLACE_COUNTRY_COUNT).toBe(195);
    expect(PLACE_COUNTRIES.some((c) => c.code === 'AQ')).toBe(false);
    expect(PLACE_STATES.some((s) => s.code === 'AQ')).toBe(false);
    expect(isPlaceInCatalog('territory', 'AQ')).toBe(true);
    expect(isPlaceInCatalog('country', 'AQ')).toBe(false);
    expect(isPlaceInCatalog('state', 'AQ')).toBe(false);
  });
});

describe('PL6-C3 Antarctica in a place request', () => {
  const parse = (body: unknown) => TripItemPlaceRequestSchema.safeParse(body);

  it('accepts the territory', () => {
    expect(parse({ kind: 'territory', code: 'AQ' }).success).toBe(true);
  });

  it.each([
    ['a country AQ', { kind: 'country', code: 'AQ' }],
    ['a state AQ', { kind: 'state', code: 'AQ' }],
    ['a named territory AQ', { kind: 'territory', code: 'AQ', name: 'Zqtown' }],
  ])('refuses %s', (_label, body) => {
    expect(parse(body).success).toBe(false);
  });
});

describe('PL6-C4 Antarctica is not a city parent', () => {
  it('the typed and listed request shapes refuse it', () => {
    expect(TripCityTypedRequestSchema.safeParse({ parentKind: 'territory', code: 'AQ', name: 'Zqville' }).success).toBe(false);
    expect(TripCitiesRequestSchema.safeParse([{ parentKind: 'territory', code: 'AQ', name: 'Zqville' }]).success).toBe(false);
    expect(TripCitiesRequestSchema.safeParse([{ listKey: 't:AQ:-7800:0' }]).success).toBe(false);
  });

  it('cityListKey throws RangeError and parseCityListKey returns null', () => {
    expect(() => cityListKey('territory', 'AQ', -78, 0)).toThrow(RangeError);
    expect(parseCityListKey('t:AQ:-7800:0')).toBeNull();
  });

  it('every other territory stays a valid parent', () => {
    for (const code of ['PF', 'PR']) {
      expect(TripCityTypedRequestSchema.safeParse({ parentKind: 'territory', code, name: 'Zqville' }).success, code).toBe(true);
    }
    for (const t of PLACE_TERRITORIES.filter((x) => x.code !== 'AQ')) {
      expect(parseCityListKey(cityListKey('territory', t.code, t.lat, t.lon)), t.code).not.toBeNull();
    }
  });
});

describe('PL6-C5 deriveTravelMap with Antarctica', () => {
  it('a visit gives a territory fact, counts territories 1 and countries 0', () => {
    const r = map([item({ id: 1, places: [{ kind: 'territory', code: 'AQ' }] })]);
    expect(r.facts.map((f) => `${f.kind}:${f.code}:${f.status}`)).toEqual(['territory:AQ:visited']);
    expect(r.members[0]?.counts).toEqual({ countries: 0, states: 0, parks: 0, territories: 1, cities: 0 });
  });

  it('a planned Antarctica gives a planned fact and no count', () => {
    const r = map([item({ id: 2, ...upcoming, places: [{ kind: 'territory', code: 'AQ' }] })]);
    expect(r.facts.map((f) => `${f.kind}:${f.code}:${f.status}`)).toEqual(['territory:AQ:planned']);
    expect(r.members[0]?.counts.territories).toBe(0);
  });

  it('a country or state code AQ yields nothing', () => {
    for (const p of [{ kind: 'country', code: 'AQ' }, { kind: 'state', code: 'AQ' }] as const) {
      const r = map([item({ id: 1, places: [p] })]);
      expect(r.facts).toEqual([]);
    }
  });
});

describe('PL6-C6 the map response accepts an Antarctica fact in order', () => {
  const fact = (kind: string, code: string) => ({ memberId: 1, kind, code, status: 'visited', itemId: 4, label: '2001' });
  const ok = {
    members: [{ id: 1, pinColor: 'blue', counts: { countries: 0, states: 0, parks: 0, territories: 2, cities: 0 } }],
    facts: [fact('territory', 'AQ'), fact('territory', 'AW')],
    cityFacts: [] as unknown[],
  };

  it('parses AQ before AW', () => {
    expect(TravelMapResponseSchema.safeParse(ok).success).toBe(true);
  });

  it('refuses AQ as a country fact', () => {
    expect(TravelMapResponseSchema.safeParse({ ...ok, facts: [fact('country', 'AQ')] }).success).toBe(false);
  });
});

describe('PL5 layering', () => {
  it('places.ts imports only zod and its sibling catalogs', () => {
    const source = readFileSync(resolve(__dirname, 'places.ts'), 'utf8');
    const imports: string[] = [];
    const re = /^import[^;]*?from '([^']+)';$/gm;
    for (let m = re.exec(source); m !== null; m = re.exec(source)) imports.push(m[1] as string);
    for (const spec of imports) expect(['zod', './placesCatalog', './placesTerritories']).toContain(spec);
  });
});
