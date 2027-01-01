// TR1u contract cases TR1U-C1 to TR1U-C8 (plan/tasks/TR1u-place-visit-date/SPEC.md "Named test cases", truth tables 1 and 2).
// Every `today` and every date is a literal string; nothing here reads a clock. Fixtures are fabricated and generic.

import { describe, expect, it } from 'vitest';
import { compareTripItemPlaces, TripCreateRequestSchema, TripItemPlaceRequestSchema, TripItemPlaceSchema, TripPatchRequestSchema, tripDaysInMonth, tripPlaceDateLabel, tripPlaceDateProblem } from './trips';
import type { TripPrecision } from './trips';
import {
  TripCitiesResponseSchema,
  TripCityListRequestSchema,
  TripCityRequestSchema,
  TripCitySchema,
  TripCityTypedRequestSchema,
} from './travelCities';
import { TravelMapResponseSchema, deriveTravelMap } from './travel';
import type { TravelMapItem } from './travel';

type Period = { precision: TripPrecision; start: string; end: string };
const P = (precision: TripPrecision, start: string, end: string): Period => ({ precision, start, end });

const TODAY = '2030-06-15';

// ─── C1: truth table 1 ───────────────────────────────────────────────────────────────────────

const DAY_PERIOD = P('day', '2026-03-10', '2026-03-14');
const MONTHS_PERIOD = P('month', '2026-03', '2026-05');

// [label, period, date, expected ok]
const TABLE_1: ReadonlyArray<readonly [string, Period | null, string, boolean]> = [
  ['day period: first day', DAY_PERIOD, '2026-03-10', true],
  ['day period: last day', DAY_PERIOD, '2026-03-14', true],
  ['day period: one day before', DAY_PERIOD, '2026-03-09', false],
  ['day period: one day after', DAY_PERIOD, '2026-03-15', false],
  ['day period: inside', DAY_PERIOD, '2026-03-12', true],
  ['one-day period', P('day', '2026-03-10', '2026-03-10'), '2026-03-10', true],
  ['month period: first day of first month', MONTHS_PERIOD, '2026-03-01', true],
  ['month period: last day of last month', MONTHS_PERIOD, '2026-05-31', true],
  ['month period: before', MONTHS_PERIOD, '2026-02-28', false],
  ['month period: after', MONTHS_PERIOD, '2026-06-01', false],
  ['month period: leap day', P('month', '2024-02', '2024-02'), '2024-02-29', true],
  ['month period: last day of a non-leap February', P('month', '2025-02', '2025-02'), '2025-02-28', true],
  ['year period: first day', P('year', '2026', '2027'), '2026-01-01', true],
  ['year period: last day', P('year', '2026', '2027'), '2027-12-31', true],
  ['year period: day before', P('year', '2026', '2027'), '2025-12-31', false],
  ['year period: day after', P('year', '2026', '2027'), '2028-01-01', false],
  ['future inside a future period', P('day', '2099-01-05', '2099-01-09'), '2099-01-07', true],
  ['undated: today itself', null, '2030-06-15', true],
  ['undated: yesterday', null, '2030-06-14', true],
  ['undated: far past', null, '2001-02-28', true],
  ['undated: tomorrow', null, '2030-06-16', false],
  ['undated: far future', null, '2099-01-01', false],
  ['undated: floor', null, '1900-01-01', true],
  ['undated: below the floor', null, '1899-12-31', false],
  ['no such day (30 February)', DAY_PERIOD, '2026-02-30', false],
  ['not a leap year (29 February 2025)', null, '2025-02-29', false],
  ['leap day (29 February 2024)', null, '2024-02-29', true],
  ['wrong layout (unpadded month)', DAY_PERIOD, '2026-3-12', false],
  ['month text, not a day', DAY_PERIOD, '2026-03', false],
  ['year text, not a day', DAY_PERIOD, '2026', false],
  ['timestamp', DAY_PERIOD, '2026-03-12T00:00:00Z', false],
  ['leading space', DAY_PERIOD, ' 2026-03-12', false],
  ['empty string', DAY_PERIOD, '', false],
  ['above the ceiling', null, '2101-01-01', false],
];

describe('TR1U-C1 tripPlaceDateProblem, truth table 1', () => {
  it.each(TABLE_1)('%s', (_label, period, date, ok) => {
    const result = tripPlaceDateProblem(period, date, TODAY);
    if (ok) {
      expect(result).toBeNull();
    } else {
      expect(typeof result).toBe('string');
      expect((result as string).length).toBeGreaterThan(0);
    }
  });

  it('a refusal message never echoes the date', () => {
    for (const [, period, date, ok] of TABLE_1) {
      if (ok || date === '') continue;
      expect(tripPlaceDateProblem(period, date, TODAY)).not.toContain(date);
    }
  });

  it('with a period, today is not read (a far-future period date is fine)', () => {
    expect(tripPlaceDateProblem(P('day', '2099-01-05', '2099-01-09'), '2099-01-07', '2001-01-01')).toBeNull();
  });
});

// ─── C2: shape refusals on the request schemas ───────────────────────────────────────────────

const BAD_DATES: unknown[] = ['2025-02-29', '2026-02-30', '2026-3-12', '2026-03', '2026', '2026-03-12T00:00:00Z', ' 2026-03-12', '', 20260312, true, '1899-12-31', '2101-01-01'];

describe('TR1U-C2 a visit date must be a real YYYY-MM-DD day from 1900 to 2100', () => {
  it.each(BAD_DATES.map((d) => [JSON.stringify(d), d] as const))('catalog place refuses %s', (_l, d) => {
    expect(TripItemPlaceRequestSchema.safeParse({ kind: 'country', code: 'JP', visitedOn: d }).success).toBe(false);
  });
  it.each(BAD_DATES.map((d) => [JSON.stringify(d), d] as const))('typed place refuses %s', (_l, d) => {
    expect(TripItemPlaceRequestSchema.safeParse({ kind: 'country', code: 'JP', name: 'Zqtown', visitedOn: d }).success).toBe(false);
  });
  it.each(BAD_DATES.map((d) => [JSON.stringify(d), d] as const))('{ listKey } city refuses %s', (_l, d) => {
    expect(TripCityListRequestSchema.safeParse({ listKey: 'c:FR:4885:235', visitedOn: d }).success).toBe(false);
  });
  it.each(BAD_DATES.map((d) => [JSON.stringify(d), d] as const))('typed city refuses %s', (_l, d) => {
    expect(TripCityTypedRequestSchema.safeParse({ parentKind: 'state', code: 'IL', name: 'Zqville', visitedOn: d }).success).toBe(false);
  });
  it('the leap day and both range ends are shape-valid', () => {
    for (const d of ['2024-02-29', '1900-01-01', '2100-12-31']) {
      expect(TripItemPlaceRequestSchema.safeParse({ kind: 'country', code: 'JP', visitedOn: d }).success).toBe(true);
    }
  });
});

// ─── C3: request schemas, all four forms ─────────────────────────────────────────────────────

const FORMS: ReadonlyArray<readonly [string, (extra: Record<string, unknown>) => { success: boolean; data?: unknown }]> = [
  ['catalog place', (e) => TripItemPlaceRequestSchema.safeParse({ kind: 'country', code: 'JP', ...e })],
  ['typed place', (e) => TripItemPlaceRequestSchema.safeParse({ kind: 'country', code: 'JP', name: 'Zqtown', ...e })],
  ['{ listKey } city', (e) => TripCityRequestSchema.safeParse({ listKey: 'c:FR:4885:235', ...e })],
  ['typed city', (e) => TripCityRequestSchema.safeParse({ parentKind: 'state', code: 'IL', name: 'Zqville', ...e })],
];

describe('TR1U-C3 visitedOn on the request forms', () => {
  it.each(FORMS)('%s accepts a day text', (_n, parse) => {
    const r = parse({ visitedOn: '2026-03-14' });
    expect(r.success).toBe(true);
    expect((r.data as { visitedOn?: unknown }).visitedOn).toBe('2026-03-14');
  });
  it.each(FORMS)('%s accepts null and keeps it null (not undefined)', (_n, parse) => {
    const r = parse({ visitedOn: null });
    expect(r.success).toBe(true);
    expect('visitedOn' in (r.data as object)).toBe(true);
    expect((r.data as { visitedOn?: unknown }).visitedOn).toBeNull();
  });
  it.each(FORMS)('%s accepts the key absent and leaves it absent', (_n, parse) => {
    const r = parse({});
    expect(r.success).toBe(true);
    expect('visitedOn' in (r.data as object)).toBe(false);
  });
  it.each(FORMS)('%s still refuses an unknown key', (_n, parse) => {
    expect(parse({ visitedOn: '2026-03-14', zq: 1 }).success).toBe(false);
  });
  it('visitedOn does not select a city form: it alone is not a city', () => {
    expect(TripCityRequestSchema.safeParse({ visitedOn: '2026-03-14' }).success).toBe(false);
  });
});

// ─── C4: same-body check ─────────────────────────────────────────────────────────────────────

const issuePaths = (r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }): string[] =>
  r.success ? [] : (r.error?.issues ?? []).map((i) => i.path.map(String).join('.'));

const periodBody = { precision: 'day', start: '2026-03-10', end: '2026-03-14' };

describe('TR1U-C4 a body is judged against the period it states', () => {
  it('create: a place date outside its own period is refused on places', () => {
    const r = TripCreateRequestSchema.safeParse({ name: 'Zq', ...periodBody, places: [{ kind: 'country', code: 'JP', visitedOn: '2026-03-15' }] });
    expect(r.success).toBe(false);
    expect(issuePaths(r)[0]?.startsWith('places')).toBe(true);
    const messages = r.success ? '' : r.error.issues.map((i) => i.message).join('|');
    expect(messages.length).toBeGreaterThan(0);
    expect(messages).not.toContain('2026-03-15');
  });
  it('create: a city date outside its own period is refused on cities', () => {
    const r = TripCreateRequestSchema.safeParse({ name: 'Zq', ...periodBody, cities: [{ parentKind: 'state', code: 'IL', name: 'Zqville', visitedOn: '2026-03-09' }] });
    expect(r.success).toBe(false);
    expect(issuePaths(r)[0]?.startsWith('cities')).toBe(true);
  });
  it('create: dates on the first and last day pass', () => {
    const r = TripCreateRequestSchema.safeParse({
      name: 'Zq',
      ...periodBody,
      places: [
        { kind: 'country', code: 'JP', visitedOn: '2026-03-10' },
        { kind: 'country', code: 'FR', visitedOn: '2026-03-14' },
      ],
    });
    expect(r.success).toBe(true);
  });
  it('create: a month period admits its last day and refuses the next day', () => {
    const month = { precision: 'month', start: '2026-03', end: '2026-03' };
    expect(TripCreateRequestSchema.safeParse({ name: 'Zq', ...month, places: [{ kind: 'country', code: 'JP', visitedOn: '2026-03-31' }] }).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse({ name: 'Zq', ...month, places: [{ kind: 'country', code: 'JP', visitedOn: '2026-04-01' }] }).success).toBe(false);
  });
  it('create: null and absent dates are never judged', () => {
    const r = TripCreateRequestSchema.safeParse({
      name: 'Zq',
      ...periodBody,
      places: [{ kind: 'country', code: 'JP', visitedOn: null }, { kind: 'country', code: 'FR' }],
    });
    expect(r.success).toBe(true);
  });
  it('create: an undated body is judged on shape only (even a far-future date passes the contract)', () => {
    const r = TripCreateRequestSchema.safeParse({ name: 'Zq', places: [{ kind: 'country', code: 'JP', visitedOn: '2099-01-01' }] });
    expect(r.success).toBe(true);
  });
  it('patch: restating the whole period judges the dates in the same body', () => {
    const bad = TripPatchRequestSchema.safeParse({ ...periodBody, places: [{ kind: 'country', code: 'JP', visitedOn: '2026-03-15' }] });
    expect(bad.success).toBe(false);
    expect(issuePaths(bad)[0]?.startsWith('places')).toBe(true);
    const badCity = TripPatchRequestSchema.safeParse({ ...periodBody, cities: [{ listKey: 'c:FR:4885:235', visitedOn: '2026-03-15' }] });
    expect(badCity.success).toBe(false);
    expect(issuePaths(badCity)[0]?.startsWith('cities')).toBe(true);
    expect(TripPatchRequestSchema.safeParse({ ...periodBody, places: [{ kind: 'country', code: 'JP', visitedOn: '2026-03-12' }] }).success).toBe(true);
  });
  it('patch: only places (no period) is NOT judged by the contract', () => {
    expect(TripPatchRequestSchema.safeParse({ places: [{ kind: 'country', code: 'JP', visitedOn: '2099-01-01' }] }).success).toBe(true);
  });
  it('patch: start and end without precision are not judged by the contract', () => {
    expect(TripPatchRequestSchema.safeParse({ start: '2026-03-10', end: '2026-03-14', places: [{ kind: 'country', code: 'JP', visitedOn: '2000-01-01' }] }).success).toBe(true);
  });
  it('patch: a period and no list carries no date and is never refused for dates', () => {
    expect(TripPatchRequestSchema.safeParse(periodBody).success).toBe(true);
    expect(TripPatchRequestSchema.safeParse({ precision: null, start: null, end: null }).success).toBe(true);
  });
  it('patch: a malformed date is a shape refusal even with no period', () => {
    expect(TripPatchRequestSchema.safeParse({ places: [{ kind: 'country', code: 'JP', visitedOn: '2026-02-30' }] }).success).toBe(false);
  });
});

// ─── C5: response schemas ────────────────────────────────────────────────────────────────────

describe('TR1U-C5 response schemas', () => {
  it('a place carries visitedOn as text or null, and old fixtures without it still parse', () => {
    expect(TripItemPlaceSchema.safeParse({ kind: 'country', code: 'JP', visitedOn: '2026-03-14' }).success).toBe(true);
    expect(TripItemPlaceSchema.safeParse({ kind: 'country', code: 'JP', visitedOn: null }).success).toBe(true);
    expect(TripItemPlaceSchema.safeParse({ kind: 'country', code: 'JP' }).success).toBe(true);
  });
  it('a place refuses an empty or malformed visitedOn', () => {
    expect(TripItemPlaceSchema.safeParse({ kind: 'country', code: 'JP', visitedOn: '' }).success).toBe(false);
    expect(TripItemPlaceSchema.safeParse({ kind: 'country', code: 'JP', visitedOn: '2026-3-14' }).success).toBe(false);
  });
  it('a city carries visitedOn as text or null, and old fixtures without it still parse', () => {
    const base = { name: 'Zqville', parentKind: 'state', code: 'IL', source: 'list', onList: true };
    expect(TripCitySchema.safeParse({ ...base, visitedOn: '2026-03-14' }).success).toBe(true);
    expect(TripCitySchema.safeParse({ ...base, visitedOn: null }).success).toBe(true);
    expect(TripCitySchema.safeParse(base).success).toBe(true);
    expect(TripCitySchema.safeParse({ ...base, visitedOn: '' }).success).toBe(false);
  });
  it('a date does not change the place order', () => {
    const a = { kind: 'country' as const, code: 'AA', visitedOn: '2030-01-01' };
    const b = { kind: 'country' as const, code: 'BB', visitedOn: '2001-01-01' };
    expect(compareTripItemPlaces(a, b)).toBeLessThan(0);
    expect(compareTripItemPlaces({ ...a, visitedOn: null }, b)).toBeLessThan(0);
    expect(compareTripItemPlaces(a, { ...a, visitedOn: '2001-01-01' })).toBe(0);
  });
  it('the cities order is by compareTripCities whatever the dates say', () => {
    const early = { name: 'Zqaville', parentKind: 'state', code: 'IL', source: 'list', visitedOn: '2030-01-01', onList: true };
    const late = { name: 'Zqbville', parentKind: 'state', code: 'IL', source: 'list', visitedOn: '2001-01-01', onList: true };
    expect(TripCitiesResponseSchema.safeParse([early, late]).success).toBe(true);
    expect(TripCitiesResponseSchema.safeParse([late, early]).success).toBe(false);
  });
});

// ─── C6 / C8: deriveTravelMap ────────────────────────────────────────────────────────────────

const item = (over: Partial<TravelMapItem> & { id: number }): TravelMapItem => ({
  periodStart: '2019-01-01',
  periodEnd: '2019-12-31',
  periodLabel: '2019',
  went: false,
  needsConfirm: false,
  places: [{ kind: 'country', code: 'JP' }],
  cities: [],
  memberIds: [1],
  ...over,
});
const undatedItem = { periodStart: null, periodEnd: null, periodLabel: 'Date unknown' };
const upcomingItem = { periodStart: '2099-06-08', periodEnd: '2099-06-14', periodLabel: 'Jun 8 – Jun 14, 2099' };
const members = [{ id: 1, pinColor: 'blue' as const }];
const derive = (items: TravelMapItem[]) => deriveTravelMap({ today: TODAY, members, items });
const factOf = (items: TravelMapItem[], kind: string, code: string, status = 'visited') =>
  derive(items).facts.find((f) => f.kind === kind && f.code === code && f.status === status);
const city = (over: Partial<TravelMapItem['cities'][number]> = {}): TravelMapItem['cities'][number] => ({
  parentKind: 'state',
  code: 'IL',
  name: 'Zqville',
  lat: 40.5,
  lon: -89.5,
  ...over,
});

describe('TR1U-C6 the fact label follows the place date', () => {
  it('a dated place labels its fact with its own date, day-first', () => {
    const f = factOf([item({ id: 1, places: [{ kind: 'country', code: 'JP', visitedOn: '2019-03-14' }] })], 'country', 'JP');
    expect(f?.label).toBe('14 Mar 2019');
  });
  it('the earliest date among the supporting places wins (a typed place and a catalog place of one parent)', () => {
    const f = factOf(
      [
        item({
          id: 1,
          places: [
            { kind: 'country', code: 'JP', visitedOn: '2019-07-01' },
            { kind: 'country', code: 'JP', name: 'Zqtown', visitedOn: '2019-05-01' },
          ],
        }),
      ],
      'country',
      'JP',
    );
    expect(f?.label).toBe('1 May 2019');
  });
  it('a city with that parent supports the parent fact and its own city fact', () => {
    const items = [item({ id: 1, places: [{ kind: 'state', code: 'IL', visitedOn: '2019-06-01' }], cities: [city({ visitedOn: '2019-02-02' })] })];
    expect(factOf(items, 'state', 'IL')?.label).toBe('2 Feb 2019');
    expect(derive(items).cityFacts[0]?.label).toBe('2 Feb 2019');
  });
  it('a city with no date of its own keeps the item period label while the parent takes the place date', () => {
    const items = [item({ id: 1, places: [{ kind: 'state', code: 'IL', visitedOn: '2019-06-01' }], cities: [city()] })];
    expect(factOf(items, 'state', 'IL')?.label).toBe('1 Jun 2019');
    expect(derive(items).cityFacts[0]?.label).toBe('2019');
  });
  it('an unrelated city does not label another place', () => {
    const items = [item({ id: 1, places: [{ kind: 'country', code: 'JP' }], cities: [city({ visitedOn: '2019-02-02' })] })];
    expect(factOf(items, 'country', 'JP')?.label).toBe('2019');
  });
  it('a place of another parent does not label this one', () => {
    const items = [
      item({
        id: 1,
        places: [
          { kind: 'country', code: 'JP', visitedOn: '2019-03-14' },
          { kind: 'country', code: 'FR', visitedOn: '2019-01-01' },
        ],
      }),
    ];
    expect(factOf(items, 'country', 'JP')?.label).toBe('14 Mar 2019');
    expect(factOf(items, 'country', 'FR')?.label).toBe('1 Jan 2019');
  });
  it('an unresolved dated city labels its parent and has no city fact', () => {
    const items = [item({ id: 1, places: [], cities: [city({ lat: null, lon: null, visitedOn: '2019-02-02' })] })];
    expect(factOf(items, 'state', 'IL')?.label).toBe('2 Feb 2019');
    expect(derive(items).cityFacts).toEqual([]);
  });
  it('an undated place keeps the period label; on an undated item it stays null', () => {
    expect(factOf([item({ id: 1 })], 'country', 'JP')?.label).toBe('2019');
    expect(factOf([item({ id: 1, ...undatedItem })], 'country', 'JP')?.label).toBeNull();
  });
  it('an undated item with a dated place gets the date', () => {
    const f = factOf([item({ id: 1, ...undatedItem, places: [{ kind: 'country', code: 'JP', visitedOn: '2001-12-05' }] })], 'country', 'JP');
    expect(f?.label).toBe('5 Dec 2001');
  });
  it('a null date is the same as no date', () => {
    const f = factOf([item({ id: 1, places: [{ kind: 'country', code: 'JP', visitedOn: null }] })], 'country', 'JP');
    expect(f?.label).toBe('2019');
  });
  it('a malformed stored date is ignored, never thrown on or shown', () => {
    const f = factOf([item({ id: 1, places: [{ kind: 'country', code: 'JP', visitedOn: '2019-13-40' }] })], 'country', 'JP');
    expect(f?.label).toBe('2019');
  });
  it('the response still parses under the strict schema', () => {
    const r = derive([item({ id: 1, places: [{ kind: 'country', code: 'JP', visitedOn: '2019-03-14' }], cities: [city({ visitedOn: '2019-04-04' })] })]);
    expect(TravelMapResponseSchema.safeParse(r).success).toBe(true);
  });
});

describe('TR1U-C8 dates change the label and nothing else', () => {
  const withDates: TravelMapItem[] = [
    item({ id: 1, places: [{ kind: 'country', code: 'JP', visitedOn: '2019-03-14' }, { kind: 'country', code: 'FR' }], cities: [city({ visitedOn: '2019-02-02' })] }),
    item({ id: 2, periodStart: '2021-01-01', periodEnd: '2021-12-31', periodLabel: '2021', places: [{ kind: 'country', code: 'JP', visitedOn: '2021-02-02' }, { kind: 'country', code: 'DE' }], memberIds: [1] }),
    item({ id: 3, ...undatedItem, places: [{ kind: 'country', code: 'IT', visitedOn: '2001-01-01' }] }),
    item({ id: 4, ...upcomingItem, places: [{ kind: 'country', code: 'JP', visitedOn: '2001-01-01' }, { kind: 'country', code: 'ES' }] }),
  ];
  const stripDates = (items: TravelMapItem[]): TravelMapItem[] =>
    items.map((i) => ({
      ...i,
      places: i.places.map(({ visitedOn: _v, ...rest }) => rest),
      cities: i.cities.map(({ visitedOn: _v, ...rest }) => rest),
    }));
  const withoutLabels = (r: ReturnType<typeof derive>) => ({
    members: r.members,
    facts: r.facts.map(({ label: _l, ...rest }) => rest),
    cityFacts: r.cityFacts.map(({ label: _l, ...rest }) => rest),
  });

  it('facts, counts, pinless, order and chosen item are identical to the no-date input apart from label', () => {
    expect(withoutLabels(derive(withDates))).toEqual(withoutLabels(derive(stripDates(withDates))));
  });
  it('an undated input gives exactly the previous labels', () => {
    const r = derive(stripDates(withDates));
    expect(factOf(stripDates(withDates), 'country', 'JP')?.label).toBe('2019');
    expect(r.facts.every((f) => f.label === null || /^[0-9]{4}$|^Jun 8/.test(f.label))).toBe(true);
  });
  it('an Upcoming item with a past-dated place stays planned and counts nothing', () => {
    const items = [item({ id: 4, ...upcomingItem, places: [{ kind: 'country', code: 'ES', visitedOn: '2001-01-01' }] })];
    const r = derive(items);
    expect(r.facts.map((f) => `${f.kind}:${f.code}:${f.status}`)).toEqual(['country:ES:planned']);
    expect(r.members[0]?.counts.countries).toBe(0);
    expect(r.facts[0]?.label).toBe('1 Jan 2001');
  });
  it('a later item with a dated place does not win over an earlier item with an undated place', () => {
    const items = [
      item({ id: 1, places: [{ kind: 'country', code: 'JP' }] }),
      item({ id: 2, periodStart: '2021-01-01', periodEnd: '2021-12-31', periodLabel: '2021', places: [{ kind: 'country', code: 'JP', visitedOn: '2021-02-02' }] }),
    ];
    const f = factOf(items, 'country', 'JP');
    expect(f?.itemId).toBe(1);
    expect(f?.label).toBe('2019');
  });
  it('the earliest-date rule reads only the chosen item, not other items of the same fact', () => {
    const items = [
      item({ id: 1, places: [{ kind: 'country', code: 'JP', visitedOn: '2019-09-09' }] }),
      item({ id: 2, periodStart: '2021-01-01', periodEnd: '2021-12-31', periodLabel: '2021', places: [{ kind: 'country', code: 'JP', visitedOn: '2000-01-01' }] }),
    ];
    expect(factOf(items, 'country', 'JP')?.label).toBe('9 Sep 2019');
  });
});

// ─── C7: truth table 2 ───────────────────────────────────────────────────────────────────────

const TABLE_2: ReadonlyArray<readonly [string, string]> = [
  ['2026-03-14', '14 Mar 2026'],
  ['2027-12-05', '5 Dec 2027'],
  ['2024-02-29', '29 Feb 2024'],
  ['1900-01-01', '1 Jan 1900'],
  ['2100-12-31', '31 Dec 2100'],
  ['2026-09-09', '9 Sep 2026'],
  ['2026-10-10', '10 Oct 2026'],
];

describe('TR1U-C7 tripPlaceDateLabel, truth table 2', () => {
  it.each(TABLE_2)('%s is %s', (day, label) => {
    expect(tripPlaceDateLabel(day)).toBe(label);
  });

  it('every day of 2024 and 2025: month word, day number, year', () => {
    const words = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
    let checked = 0;
    for (const year of [2024, 2025]) {
      for (let month = 1; month <= 12; month += 1) {
        for (let day = 1; day <= tripDaysInMonth(year, month); day += 1) {
          const label = tripPlaceDateLabel(`${year}-${pad(month)}-${pad(day)}`);
          expect(label).toBe(`${day} ${words[month - 1]} ${year}`);
          expect(label.includes(',')).toBe(false);
          expect(label.startsWith('0')).toBe(false);
          checked += 1;
        }
      }
    }
    expect(checked).toBe(366 + 365);
  });

  it('is never the dayLabel style', () => {
    expect(tripPlaceDateLabel('2026-03-14')).not.toBe('Mar 14, 2026');
  });

  it.each(['2026-3-14', '', '2026-13-01', '2026-00-10', '14 Mar 2026', '2026-03', '2026-03-14T00:00:00Z', ' 2026-03-14'])(
    'throws RangeError on %j',
    (bad) => {
      expect(() => tripPlaceDateLabel(bad)).toThrow(RangeError);
    },
  );
});
