// TR1am contract cases TRAM-C1 to TRAM-C8 (plan/tasks/TR1am-city-list-toggle/SPEC.md, acceptance #4, negative controls 1 to
// 5). A city of a travel item carries one stored boolean, `onList`: REQUIRED on every response city, OPTIONAL on both city
// request forms (absent = keep), and REQUIRED on the one-city toggle body of `PATCH /trips/[id]/city-list`. Nothing on the
// map learns it.
//
// Pure: no database, no clock, no network. Towns are fabricated (Zqville, Zqburg, Zqtown); every other value is a catalog
// code or a literal. No money figure.

import { describe, expect, it } from 'vitest';
import {
  TripCitiesRequestSchema,
  TripCitiesResponseSchema,
  TripCityListRequestSchema,
  TripCityOnListRequestSchema,
  TripCityOnListResponseSchema,
  TripCityRequestSchema,
  TripCitySchema,
  TripCityTypedRequestSchema,
  cityIdentity,
} from './travelCities';
import { TravelMapCityFactSchema, TravelMapFactSchema } from './travel';
import { TripCreateRequestSchema, TripDetailSchema, TripItemPlaceSchema, TripPatchRequestSchema, TripSummarySchema } from './trips';

/** A valid response city; `onList` is set per case. */
const CITY = { name: 'Zqville', parentKind: 'country', code: 'FR', source: 'unresolved', visitedOn: null } as const;
/** A valid typed request entry and a valid list-key entry (the key's shape is the bundled list's). */
const TYPED = { parentKind: 'state', code: 'IL', name: 'Zqtown' } as const;
const LISTED = { listKey: 's:IL:4185:-8765' } as const;
/** A valid toggle body without its flag. */
const IDENTITY = { parentKind: 'country', code: 'FR', name: 'Zqville' } as const;

const parses = (schema: { safeParse: (v: unknown) => { success: boolean } }, v: unknown) => schema.safeParse(v).success;
/** The first issue's message of a refused parse ('' when it parsed). */
const firstMessage = (schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: { message: string }[] } } }, v: unknown) =>
  schema.safeParse(v).error?.issues[0]?.message ?? '';

// ─── C1: the response city's key is required and boolean ─────────────────────────────────────

describe('TRAM-C1 response city: onList is required and boolean', () => {
  it('true and false parse', () => {
    expect(parses(TripCitySchema, { ...CITY, onList: true })).toBe(true);
    expect(parses(TripCitySchema, { ...CITY, onList: false })).toBe(true);
  });
  it('a missing key is refused (an older fixture must gain it)', () => {
    expect(parses(TripCitySchema, CITY)).toBe(false);
  });
  it.each([
    ['null', null],
    ['the string "true"', 'true'],
    ['the string "false"', 'false'],
    ['0', 0],
    ['1', 1],
  ])('%s is refused', (_label, value) => {
    expect(parses(TripCitySchema, { ...CITY, onList: value })).toBe(false);
  });
  it('the parsed value is exactly the boolean sent, never coerced', () => {
    expect(TripCitySchema.parse({ ...CITY, onList: false }).onList).toBe(false);
    expect(TripCitySchema.parse({ ...CITY, onList: true }).onList).toBe(true);
  });
  it('a place entry never carries the key (strict)', () => {
    expect(parses(TripItemPlaceSchema, { kind: 'country', code: 'FR', visitedOn: null })).toBe(true);
    expect(parses(TripItemPlaceSchema, { kind: 'country', code: 'FR', visitedOn: null, onList: true })).toBe(false);
    expect(parses(TripItemPlaceSchema, { kind: 'state', code: 'IL', name: 'Zqtown', onList: false })).toBe(false);
  });
});

// ─── C2: the request key is optional boolean and not identity ────────────────────────────────

describe('TRAM-C2 request city entries: onList is optional boolean and no part of the identity', () => {
  it.each([
    ['absent', {}],
    ['true', { onList: true }],
    ['false', { onList: false }],
  ])('%s parses on the typed form and the list-key form', (_label, extra) => {
    expect(parses(TripCityTypedRequestSchema, { ...TYPED, ...extra })).toBe(true);
    expect(parses(TripCityListRequestSchema, { ...LISTED, ...extra })).toBe(true);
    expect(parses(TripCityRequestSchema, { ...TYPED, ...extra })).toBe(true);
    expect(parses(TripCityRequestSchema, { ...LISTED, ...extra })).toBe(true);
  });
  it.each([
    ['the string "false"', 'false'],
    ['null', null],
    ['0', 0],
  ])('%s is refused on both forms', (_label, value) => {
    expect(parses(TripCityTypedRequestSchema, { ...TYPED, onList: value })).toBe(false);
    expect(parses(TripCityListRequestSchema, { ...LISTED, onList: value })).toBe(false);
  });
  it('an absent key stays absent after parsing (absent means keep, never false)', () => {
    expect('onList' in TripCityTypedRequestSchema.parse(TYPED)).toBe(false);
    expect('onList' in TripCityListRequestSchema.parse(LISTED)).toBe(false);
  });
  it('cityIdentity of two entries differing only in onList is equal', () => {
    expect(cityIdentity({ ...TYPED, onList: true } as typeof TYPED)).toBe(cityIdentity({ ...TYPED, onList: false } as typeof TYPED));
    const shownCity = { ...CITY, onList: true };
    const hiddenCity = { ...CITY, onList: false };
    expect(cityIdentity(shownCity)).toBe(cityIdentity(hiddenCity));
  });
  it('one city named twice is a duplicate whatever its flags say', () => {
    expect(parses(TripCitiesRequestSchema, [{ ...TYPED, onList: true }, { ...TYPED, onList: false }])).toBe(false);
    expect(parses(TripCitiesRequestSchema, [{ ...LISTED, onList: true }, { ...LISTED, onList: false }])).toBe(false);
    expect(parses(TripCitiesRequestSchema, [{ ...TYPED, onList: false }, { ...IDENTITY, onList: false }])).toBe(true);
  });
  it('create and patch bodies accept the key on a city entry', () => {
    expect(parses(TripCreateRequestSchema, { name: 'ZQ1AM Item', cities: [{ ...TYPED, onList: false }] })).toBe(true);
    expect(parses(TripPatchRequestSchema, { cities: [{ ...TYPED, onList: false }, LISTED] })).toBe(true);
    expect(parses(TripPatchRequestSchema, { cities: [{ ...TYPED, onList: 'no' }] })).toBe(false);
  });
});

// ─── C3, C4: the toggle body ─────────────────────────────────────────────────────────────────

describe('TRAM-C3 toggle body: the shape', () => {
  it('the same identity with true and with false parses', () => {
    expect(parses(TripCityOnListRequestSchema, { ...IDENTITY, onList: true })).toBe(true);
    expect(parses(TripCityOnListRequestSchema, { ...IDENTITY, onList: false })).toBe(true);
    expect(parses(TripCityOnListRequestSchema, { ...TYPED, onList: false })).toBe(true);
  });
  it.each([
    ['an empty object', {}],
    ['an array', []],
    ['null', null],
    ['the flag alone', { onList: false }],
    ['the identity with no flag', IDENTITY],
    ['a string flag', { ...IDENTITY, onList: 'true' }],
    ['a null flag', { ...IDENTITY, onList: null }],
    ['a numeric flag', { ...IDENTITY, onList: 0 }],
    ['an extra key', { ...IDENTITY, onList: true, visitedOn: null }],
    ['a list key instead of the identity', { ...LISTED, onList: true }],
    ['no parent kind', { code: 'FR', name: 'Zqville', onList: true }],
    ['no code', { parentKind: 'country', name: 'Zqville', onList: true }],
    ['no name', { parentKind: 'country', code: 'FR', onList: true }],
  ])('%s is refused', (_label, body) => {
    expect(parses(TripCityOnListRequestSchema, body)).toBe(false);
  });
  it('the name is normalised as in a typed city request', () => {
    expect(TripCityOnListRequestSchema.parse({ ...IDENTITY, name: '  Zqville  ', onList: false }).name).toBe('Zqville');
  });
});

describe('TRAM-C4 toggle body: the identity rules of a typed city', () => {
  it.each([
    ['a park parent', { parentKind: 'park', code: 'yose', name: 'Zqtown', onList: false }],
    ['the United States as a country parent', { parentKind: 'country', code: 'US', name: 'Zqtown', onList: false }],
    ['Antarctica as a parent', { parentKind: 'territory', code: 'AQ', name: 'Zqtown', onList: false }],
    ['an empty name', { ...IDENTITY, name: '', onList: false }],
    ['an all-space name', { ...IDENTITY, name: '    ', onList: false }],
    ['a country code outside the catalog', { parentKind: 'country', code: 'ZZ', name: 'Zqtown', onList: false }],
    ['a state code outside the catalog', { parentKind: 'state', code: 'ZZ', name: 'Zqtown', onList: false }],
  ])('%s is refused', (_label, body) => {
    expect(parses(TripCityOnListRequestSchema, body)).toBe(false);
  });
  it('refuses with the typed request\'s own sentences', () => {
    const us = { parentKind: 'country', code: 'US', name: 'Zqtown' };
    const aq = { parentKind: 'territory', code: 'AQ', name: 'Zqtown' };
    const zz = { parentKind: 'country', code: 'ZZ', name: 'Zqtown' };
    expect(firstMessage(TripCityOnListRequestSchema, { ...us, onList: false })).toBe('a US city needs a state');
    expect(firstMessage(TripCityOnListRequestSchema, { ...aq, onList: false })).toBe('Antarctica is not a city parent');
    expect(firstMessage(TripCityOnListRequestSchema, { ...zz, onList: false })).toBe('is not in that catalog');
    expect(firstMessage(TripCityOnListRequestSchema, { ...us, onList: false })).toBe(firstMessage(TripCityTypedRequestSchema, us));
    expect(firstMessage(TripCityOnListRequestSchema, { ...aq, onList: false })).toBe(firstMessage(TripCityTypedRequestSchema, aq));
    expect(firstMessage(TripCityOnListRequestSchema, { ...zz, onList: false })).toBe(firstMessage(TripCityTypedRequestSchema, zz));
  });
  it('a state parent and a country parent with one code are two identities', () => {
    const state = TripCityOnListRequestSchema.parse({ parentKind: 'state', code: 'IL', name: 'Zqtown', onList: false });
    const country = TripCityOnListRequestSchema.parse({ parentKind: 'country', code: 'IL', name: 'Zqtown', onList: false });
    expect(cityIdentity(state)).not.toBe(cityIdentity(country));
  });
  it('the name case does not change the identity', () => {
    const lower = TripCityOnListRequestSchema.parse({ ...IDENTITY, name: 'zqville', onList: true });
    const stored = { ...CITY, onList: true };
    expect(cityIdentity(lower)).toBe(cityIdentity(stored));
  });
});

// ─── C5: the toggle answer ───────────────────────────────────────────────────────────────────

describe('TRAM-C5 toggle answer: { city }', () => {
  it('{ city } with a valid city parses, in both states', () => {
    expect(parses(TripCityOnListResponseSchema, { city: { ...CITY, onList: false } })).toBe(true);
    expect(parses(TripCityOnListResponseSchema, { city: { ...CITY, onList: true } })).toBe(true);
  });
  it.each([
    ['an empty object', {}],
    ['a null city', { city: null }],
    ['a city with no flag', { city: CITY }],
    ['a city with a string flag', { city: { ...CITY, onList: 'false' } }],
    ['an extra key beside city', { city: { ...CITY, onList: true }, ok: true }],
    ['the city bare, not wrapped', { ...CITY, onList: true }],
  ])('%s is refused', (_label, body) => {
    expect(parses(TripCityOnListResponseSchema, body)).toBe(false);
  });
});

// ─── C6: nothing on the map learns the flag ──────────────────────────────────────────────────

describe('TRAM-C6 the map schemas do not take the flag', () => {
  const fact = { memberId: 1, kind: 'country', code: 'FR', status: 'visited', itemId: 1, label: null };
  const cityFact = { memberId: 1, name: 'Zqville', parentKind: 'country', code: 'FR', lat: 1, lon: 2, status: 'visited', itemId: 1, label: null };
  it('a place fact refuses an onList key and keeps its pre-task key set', () => {
    expect(parses(TravelMapFactSchema, fact)).toBe(true);
    expect(parses(TravelMapFactSchema, { ...fact, onList: true })).toBe(false);
    expect(parses(TravelMapFactSchema, { ...fact, onList: false })).toBe(false);
    expect(Object.keys(TravelMapFactSchema.parse({ ...fact, pinless: true })).sort())
      .toEqual(['code', 'itemId', 'kind', 'label', 'memberId', 'pinless', 'status']);
  });
  it('a city fact refuses an onList key and keeps its pre-task key set', () => {
    expect(parses(TravelMapCityFactSchema, cityFact)).toBe(true);
    expect(parses(TravelMapCityFactSchema, { ...cityFact, onList: true })).toBe(false);
    expect(parses(TravelMapCityFactSchema, { ...cityFact, onList: false })).toBe(false);
    expect(Object.keys(TravelMapCityFactSchema.parse(cityFact)).sort())
      .toEqual(['code', 'itemId', 'label', 'lat', 'lon', 'memberId', 'name', 'parentKind', 'status']);
  });
});

// ─── C7: every item response carries the key on every city ───────────────────────────────────

describe('TRAM-C7 item responses: every city carries onList', () => {
  const core = {
    id: 3, name: 'ZQ1AM Item', note: null, precision: 'day', start: '2099-04-12', end: '2099-04-18',
    periodStart: '2099-04-12', periodEnd: '2099-04-18', periodLabel: 'Apr 12 – Apr 18, 2099', spansTwoYears: false,
    went: false, needsConfirm: false, places: [], memberIds: [], tab: 'upcoming',
    estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null,
    coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
  };
  const summary = { ...core, lineCount: 0 };
  const detail = { ...core, lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [] };
  const two = [{ ...CITY, onList: true }, { ...CITY, name: 'Zqburg', parentKind: 'state', code: 'CA', onList: false }];
  it('a summary and a detail with flagged cities parse', () => {
    expect(parses(TripSummarySchema, { ...summary, cities: two })).toBe(true);
    expect(parses(TripDetailSchema, { ...detail, cities: two })).toBe(true);
  });
  it('a summary or a detail with a city missing the flag is refused', () => {
    expect(parses(TripSummarySchema, { ...summary, cities: [CITY] })).toBe(false);
    expect(parses(TripDetailSchema, { ...detail, cities: [CITY] })).toBe(false);
    expect(parses(TripDetailSchema, { ...detail, cities: [two[0], { ...CITY, name: 'Zqwille' }] })).toBe(false);
    expect(parses(TripDetailSchema, { ...detail, cities: [two[0], { ...CITY, name: 'Zqwille', onList: true }] })).toBe(true);
    expect(parses(TripSummarySchema, { ...summary, cities: [{ ...CITY, onList: null }] })).toBe(false);
  });
  it('the cities order is compareTripCities whatever the flags say', () => {
    const a = { ...CITY, name: 'Zqaville', onList: false };
    const b = { ...CITY, name: 'Zqbville', onList: true };
    expect(parses(TripCitiesResponseSchema, [a, b])).toBe(true);
    expect(parses(TripCitiesResponseSchema, [b, a])).toBe(false);
    expect(parses(TripCitiesResponseSchema, [{ ...a, onList: true }, { ...b, onList: false }])).toBe(true);
  });
  it('one city twice is refused even when its two copies differ only in the flag', () => {
    expect(parses(TripCitiesResponseSchema, [{ ...CITY, onList: true }, { ...CITY, onList: false }])).toBe(false);
  });
});

// ─── C8: the typed request is unchanged by sharing its rules with the toggle body ─────────────

describe('TRAM-C8 the typed city request accepts and refuses exactly as before', () => {
  it.each([
    ['a country parent', { parentKind: 'country', code: 'FR', name: 'Zqville' }, true],
    ['a state parent', { parentKind: 'state', code: 'IL', name: 'Zqtown' }, true],
    ['a territory parent', { parentKind: 'territory', code: 'PR', name: 'Zqtown' }, true],
    ['a dated entry', { parentKind: 'country', code: 'FR', name: 'Zqville', visitedOn: '2026-03-14' }, true],
    ['a cleared date', { parentKind: 'country', code: 'FR', name: 'Zqville', visitedOn: null }, true],
    ['the United States as a country', { parentKind: 'country', code: 'US', name: 'Zqtown' }, false],
    ['Antarctica', { parentKind: 'territory', code: 'AQ', name: 'Zqtown' }, false],
    ['a code outside the catalog', { parentKind: 'state', code: 'ZZ', name: 'Zqtown' }, false],
    ['a park parent', { parentKind: 'park', code: 'yose', name: 'Zqtown' }, false],
    ['a blank name', { parentKind: 'country', code: 'FR', name: '   ' }, false],
    ['coordinates', { parentKind: 'country', code: 'FR', name: 'Zqville', lat: 1, lon: 2 }, false],
    ['a source', { parentKind: 'country', code: 'FR', name: 'Zqville', source: 'list' }, false],
  ])('%s → %s', (_label, body, ok) => {
    expect(parses(TripCityTypedRequestSchema, body)).toBe(ok);
  });
  it('the refusal paths are the old ones (parentKind for a US country, code for Antarctica and the catalog)', () => {
    const pathOf = (v: unknown) => TripCityTypedRequestSchema.safeParse(v).error?.issues[0]?.path.join('.');
    expect(pathOf({ parentKind: 'country', code: 'US', name: 'Zqtown' })).toBe('parentKind');
    expect(pathOf({ parentKind: 'territory', code: 'AQ', name: 'Zqtown' })).toBe('code');
    expect(pathOf({ parentKind: 'state', code: 'ZZ', name: 'Zqtown' })).toBe('code');
  });
});
