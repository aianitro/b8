// TR1aw contract cases TR1AW-C1 to TR1AW-C7 (plan/tasks/TR1aw-trip-mode/SPEC.md "Named test cases", Truth table 1 rows marked
// C, negative controls 2, 3 and 10). Fixtures are fabricated: `ZQ…` names, days in 2099, no figure that reads as money beyond
// the zero text the response shape needs. `SFO` is a public airport fact used for the normalisation row only.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  TRIP_MODES, TripCreateRequestSchema, TripDetailSchema, TripItemPlaceSchema, TripModeSchema, TripPatchRequestSchema, TripSummarySchema,
} from './trips';
import { TRAVEL_HOME_INVALID_MESSAGE, TravelHomePutRequestSchema, TravelHomeResponseSchema } from './travelHome';
import { CitySearchResultSchema, TripCitySchema } from './travelCities';
import { TripFlightCreateRequestSchema, TripFlightSchema } from './tripFlights';
import { FareSettingsRequestSchema, FareSettingsResponseSchema, FareWatchRequestSchema, FareWatchSchema } from './fares';
import * as contracts from './index';

const core = {
  id: 3, name: 'ZQTR1AW Trip', note: null, precision: 'day', start: '2099-04-12', end: '2099-04-18',
  periodStart: '2099-04-12', periodEnd: '2099-04-18', periodLabel: 'Apr 12 – Apr 18, 2099', spansTwoYears: false, tab: 'upcoming',
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null,
  went: false, needsConfirm: false, places: [] as unknown[], cities: [] as unknown[], memberIds: [] as unknown[],
  coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
};
const summary = { ...core, lineCount: 0 };
const detail = { ...core, lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [] };
const create = (extra: Record<string, unknown>) => TripCreateRequestSchema.safeParse({ name: 'ZQTR1AW New', ...extra });
const patch = (body: Record<string, unknown>) => TripPatchRequestSchema.safeParse(body);
const paths = (r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) => (r.error?.issues ?? []).map((i) => i.path.join('.'));
const keysOf = (s: { shape: Record<string, unknown> }) => Object.keys(s.shape).sort();

describe('TR1AW-C1 TRIP_MODES and TripModeSchema', () => {
  it('the modes are exactly air and car, in that order', () => expect(TRIP_MODES).toEqual(['air', 'car']));
  it.each(['air', 'car'])('accepts %s', (m) => expect(TripModeSchema.parse(m)).toBe(m));
  it.each(['AIR', 'Car', 'boat', '', ' air', null, undefined, 0, 1, true, false, {}])('refuses %j in the bare schema', (m) => {
    expect(TripModeSchema.safeParse(m).success).toBe(false);
  });
});

describe('TR1AW-C2 request schemas', () => {
  it.each([{}, { mode: null }, { mode: 'air' }, { mode: 'car' }, { mode: null, departureAirport: null }, { mode: 'air', departureAirport: 'SFO' }])(
    'create accepts %j', (extra) => expect(create(extra).success).toBe(true));
  it.each(['AIR', 'boat', '', 1, true])('row 17: create and patch refuse mode %j', (m) => {
    expect(create({ mode: m }).success).toBe(false);
    expect(patch({ mode: m }).success).toBe(false);
  });
  it.each(['SF', '', 'SFOX', 7, 'S1O'])('row 19: create and patch refuse departureAirport %j', (a) => {
    expect(create({ mode: 'air', departureAirport: a }).success).toBe(false);
    expect(patch({ departureAirport: a }).success).toBe(false);
  });
  it('row 18: " sfo " is normalised to SFO by the imported fare-watch rule, on create and patch', () => {
    expect(create({ mode: 'air', departureAirport: ' sfo ' }).data?.departureAirport).toBe('SFO');
    expect(patch({ departureAirport: ' sfo ' }).data?.departureAirport).toBe('SFO');
  });
  it('row 6: { mode: car, departureAirport: SFO } is refused on departureAirport, create and patch', () => {
    expect(paths(create({ mode: 'car', departureAirport: 'SFO' }))).toContain('departureAirport');
    expect(paths(patch({ mode: 'car', departureAirport: 'SFO' }))).toContain('departureAirport');
  });
  it('row 16: { mode: null, departureAirport: SFO } is refused on patch (and on create)', () => {
    expect(paths(patch({ mode: null, departureAirport: 'SFO' }))).toContain('departureAirport');
    expect(paths(create({ mode: null, departureAirport: 'SFO' }))).toContain('departureAirport');
  });
  it('row 21: a create with an airport and no type is refused', () => {
    expect(paths(create({ departureAirport: 'SFO' }))).toContain('departureAirport');
  });
  it('row 7 is the store\'s: a patch of only an airport passes the contract (the stored type decides)', () => {
    expect(patch({ departureAirport: 'SFO' }).success).toBe(true);
  });
  it('row 22: { mode: null } alone is a change on patch, not "nothing to change"', () => {
    expect(patch({ mode: null }).success).toBe(true);
    expect(patch({ departureAirport: null }).success).toBe(true);
    expect(patch({}).success).toBe(false);
  });
  it.each([[{ unknownKey: 1 }], [{ mode: 'car', extra: 1 }]])('row 23: patch stays strict: %j refused', (body) => {
    expect(patch(body).success).toBe(false);
  });
  it('create stays strict too', () => expect(create({ mode: 'car', extra: 1 }).success).toBe(false));
  it('the refusal never echoes the airport', () => {
    const r = create({ mode: 'car', departureAirport: 'SFO' });
    expect(JSON.stringify(r.error?.issues.map((i) => i.message))).not.toContain('SFO');
  });
  it('an airport refusal does not hide a period problem (the check falls through)', () => {
    const r = patch({ mode: 'car', departureAirport: 'SFO', precision: 'day', start: '2099-04-18', end: '2099-04-12' });
    expect(paths(r)).toContain('departureAirport');
    expect(paths(r).length).toBeGreaterThan(1);
  });
  it('the airport rule is imported, not restated (source scan)', () => {
    const src = readFileSync(resolve(__dirname, 'trips.ts'), 'utf8');
    expect(src).toContain("import { FareAirportSchema, normalizeFareAirport } from './fares';");
    expect(src).not.toMatch(/\[A-Z\]\{3\}/);
  });
});

describe('TR1AW-C3 response schemas', () => {
  it.each([[TripSummarySchema, summary], [TripDetailSchema, detail]] as const)('parses (null, null), (car, null), (air, null), (air, SFO)', (schema, base) => {
    for (const pair of [[null, null], ['car', null], ['air', null], ['air', 'SFO']]) {
      expect(schema.safeParse({ ...base, mode: pair[0], departureAirport: pair[1] }).success).toBe(true);
    }
  });
  it.each([[TripSummarySchema, summary], [TripDetailSchema, detail]] as const)('refuses an airport with a type other than air', (schema, base) => {
    expect(paths(schema.safeParse({ ...base, mode: 'car', departureAirport: 'SFO' }))).toContain('departureAirport');
    expect(paths(schema.safeParse({ ...base, mode: null, departureAirport: 'SFO' }))).toContain('departureAirport');
  });
  it.each([[TripSummarySchema, summary], [TripDetailSchema, detail]] as const)('refuses a missing mode or a missing departureAirport', (schema, base) => {
    for (const key of ['mode', 'departureAirport']) {
      const rest: Record<string, unknown> = { ...base };
      delete rest[key];
      expect(schema.safeParse(rest).success).toBe(false);
    }
  });
  it.each(['sfo', ' SFO', 'SFOX', 'SF', ''])('the response airport is the stored form only: refuses %j', (a) => {
    expect(TripSummarySchema.safeParse({ ...summary, mode: 'air', departureAirport: a }).success).toBe(false);
  });
  it('refuses an unknown mode in a response', () => {
    expect(TripSummarySchema.safeParse({ ...summary, mode: 'boat' }).success).toBe(false);
  });
});

describe('TR1AW-C4 the summary and detail key sets', () => {
  const OLD_SUMMARY = [
    'actual', 'budget', 'budgetDifference', 'chargeCount', 'cities', 'coverFocus', 'coverVersion', 'difference', 'end', 'estimate',
    'id', 'lineCount', 'memberIds', 'name', 'needsConfirm', 'note', 'periodEnd', 'periodLabel', 'periodStart', 'places', 'precision',
    'spansTwoYears', 'start', 'tab', 'went',
  ];
  const OLD_DETAIL = [
    'actual', 'budget', 'budgetDifference', 'chargeCount', 'charges', 'cities', 'coverFocus', 'coverVersion', 'difference', 'end',
    'estimate', 'id', 'lines', 'memberIds', 'name', 'needsConfirm', 'note', 'periodEnd', 'periodLabel', 'periodStart', 'places',
    'precision', 'spansTwoYears', 'start', 'tab', 'unplaced', 'went',
  ];
  it('the summary is the old key set plus exactly mode and departureAirport', () => {
    expect(keysOf(TripSummarySchema)).toEqual([...OLD_SUMMARY, 'departureAirport', 'mode'].sort());
  });
  it('the detail is the old key set plus exactly mode and departureAirport', () => {
    expect(keysOf(TripDetailSchema)).toEqual([...OLD_DETAIL, 'departureAirport', 'mode'].sort());
  });
  it('the requests gained exactly the two keys', () => {
    expect(keysOf(TripCreateRequestSchema)).toEqual(['budget', 'cities', 'departureAirport', 'end', 'memberIds', 'mode', 'name', 'note', 'places', 'precision', 'start', 'went']);
    expect(keysOf(TripPatchRequestSchema)).toEqual(['budget', 'cities', 'departureAirport', 'end', 'memberIds', 'mode', 'name', 'needsConfirm', 'note', 'places', 'precision', 'start', 'went']);
  });
});

describe('TR1AW-C5 the home city schemas', () => {
  const home = { key: 'c:FR:4885:235', name: 'Zqville', parentKind: 'country', code: 'FR', label: 'Zqville, France' };
  it('the response takes a search result or null', () => {
    expect(TravelHomeResponseSchema.safeParse({ home }).success).toBe(true);
    expect(TravelHomeResponseSchema.safeParse({ home: null }).success).toBe(true);
  });
  it('the response reuses CitySearchResultSchema: no coordinates, strict', () => {
    expect(TravelHomeResponseSchema.shape.home.unwrap()).toBe(CitySearchResultSchema);
    expect(TravelHomeResponseSchema.safeParse({ home: { ...home, lat: 48.85 } }).success).toBe(false);
    expect(TravelHomeResponseSchema.safeParse({ home, extra: 1 }).success).toBe(false);
    expect(TravelHomeResponseSchema.safeParse({}).success).toBe(false);
  });
  it.each(['c:FR:4885:235', 's:NV:3953:-11981', 't:PR:1846:-6611', null])('the PUT accepts key %j', (key) => {
    expect(TravelHomePutRequestSchema.safeParse({ key }).success).toBe(true);
  });
  it.each(['', 'paris', 'c:fr:1:1', 'x:FR:1:1', 'c:FR:1', 7, true])('the PUT refuses key %j', (key) => {
    expect(TravelHomePutRequestSchema.safeParse({ key }).success).toBe(false);
  });
  it('the PUT refuses an extra key and an empty body', () => {
    expect(TravelHomePutRequestSchema.safeParse({ key: null, extra: 1 }).success).toBe(false);
    expect(TravelHomePutRequestSchema.safeParse({}).success).toBe(false);
  });
  it('the refusal sentence is fixed', () => expect(TRAVEL_HOME_INVALID_MESSAGE).toBe('Pick a city from the list.'));
});

describe('TR1AW-C6 no other contract changes (pinned key sets)', () => {
  it('TripCitySchema', () => expect(keysOf(TripCitySchema)).toEqual(['code', 'name', 'onList', 'parentKind', 'source', 'visitedOn', 'visitedUntil']));
  it('TripItemPlaceSchema', () => expect(keysOf(TripItemPlaceSchema)).toEqual(['code', 'kind', 'name', 'visitedOn', 'visitedUntil']));
  it('flights', () => {
    expect(keysOf(TripFlightSchema)).toEqual(['carrier', 'date', 'destination', 'flightNumber', 'id', 'kind', 'origin']);
    expect(keysOf(TripFlightCreateRequestSchema)).toEqual(['carrier', 'date', 'destination', 'flightNumber', 'origin']);
  });
  it('fares', () => {
    expect(keysOf(FareSettingsRequestSchema)).toEqual(['homeAirports']);
    expect(keysOf(FareSettingsResponseSchema)).toEqual(['cap', 'configured', 'homeAirports', 'month', 'used']);
    expect(keysOf(FareWatchSchema)).toEqual(['destinations', 'nights', 'targetPrice', 'tripId']);
    expect(keysOf(FareWatchRequestSchema)).toEqual(['destinations', 'nights', 'targetPrice']);
  });
  // PL7 (2027-01-01) dropped travel.ts from this TR1aw-time guard: PL7 changes its derivation on purpose.
  it('fares.ts and tripFlights.ts are byte-identical to HEAD', () => {
    const root = resolve(__dirname, '../..');
    for (const f of ['packages/contracts/fares.ts', 'packages/contracts/tripFlights.ts']) {
      expect(() => execFileSync('git', ['diff', '--quiet', 'HEAD', '--', f], { cwd: root }), f).not.toThrow();
    }
  });
});

describe('TR1AW-C7 index.ts', () => {
  it('exports travelHome', () => {
    expect(contracts.TravelHomeResponseSchema).toBe(TravelHomeResponseSchema);
    expect(contracts.TravelHomePutRequestSchema).toBe(TravelHomePutRequestSchema);
    expect(contracts.TRAVEL_HOME_INVALID_MESSAGE).toBe(TRAVEL_HOME_INVALID_MESSAGE);
    expect(contracts.TRIP_MODES).toBe(TRIP_MODES);
  });
  it('removed nothing: every line of HEAD\'s index.ts is still there', () => {
    const root = resolve(__dirname, '../..');
    const before = execFileSync('git', ['show', 'HEAD:packages/contracts/index.ts'], { cwd: root, encoding: 'utf8' }).split('\n');
    const now = new Set(readFileSync(resolve(__dirname, 'index.ts'), 'utf8').split('\n'));
    expect(before.filter((l) => !now.has(l))).toEqual([]);
  });
  it('the one added export line', () => {
    expect(readFileSync(resolve(__dirname, 'index.ts'), 'utf8')).toContain("export * from './travelHome';");
  });
});
