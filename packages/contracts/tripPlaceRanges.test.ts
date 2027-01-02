// TR1av contract cases TR1AV-C1 to TR1AV-C9 (plan/tasks/TR1av-place-visit-range/SPEC.md "Named test cases", truth tables 1
// and 2). A place or city may carry an END day, `visitedUntil`, beside its start `visitedOn`; these cases pin the one range
// predicate (`tripPlaceRangeProblem`), the compact label (`tripPlaceRangeLabel`), the request and response shapes, the
// same-body check and the map's tooltip label. Every `today` and every day is a literal string; nothing here reads a clock.
// Fixtures are fabricated and generic (catalog places, `Zqtown`, `Zqville`); no money figure.

import { describe, expect, it } from 'vitest';
import {
  compareTripItemPlaces, TripCreateRequestSchema, TripItemPlaceRequestSchema, TripItemPlaceSchema, TripPatchRequestSchema,
  tripPlaceDateLabel, tripPlaceDateProblem, tripPlaceRangeLabel, tripPlaceRangeProblem,
} from './trips';
import type { TripPrecision } from './trips';
import { TripCitiesResponseSchema, TripCityRequestSchema, TripCitySchema } from './travelCities';
import { TravelMapResponseSchema, deriveTravelMap } from './travel';
import type { TravelMapItem } from './travel';

type Period = { precision: TripPrecision; start: string; end: string };
const P = (precision: TripPrecision, start: string, end: string): Period => ({ precision, start, end });

const TODAY = '2030-06-15';
const EN_DASH = '–';

// ─── C1: truth table 1 ───────────────────────────────────────────────────────────────────────

const DAY = P('day', '2026-03-10', '2026-03-20');
const MONTHS = P('month', '2026-03', '2026-05');
const YEARS = P('year', '2026', '2027');

// [why, period, start, end, expected ok] — the rows of the spec's truth table 1, in its order, none dropped.
const TABLE_1: ReadonlyArray<readonly [string, Period | null, string | null, string | null, boolean]> = [
  ['inside', DAY, '2026-03-12', '2026-03-15', true],
  ['both boundaries', DAY, '2026-03-10', '2026-03-20', true],
  ['start before', DAY, '2026-03-09', '2026-03-12', false],
  ['end after: D2, whole range fails', DAY, '2026-03-12', '2026-03-21', false],
  ['both outside', DAY, '2026-03-09', '2026-03-21', false],
  ['equal: accepted, the store normalises to a single day', DAY, '2026-03-12', '2026-03-12', true],
  ['end before start', DAY, '2026-03-15', '2026-03-12', false],
  ['single day', DAY, '2026-03-12', null, true],
  ['end without start', DAY, null, '2026-03-15', false],
  ['month: first day to last day', MONTHS, '2026-03-01', '2026-05-31', true],
  ['month: start before', MONTHS, '2026-02-28', '2026-03-05', false],
  ['month: end after', MONTHS, '2026-05-30', '2026-06-01', false],
  ['month: leap day', P('month', '2024-02', '2024-02'), '2024-02-28', '2024-02-29', true],
  ['month: no such day', P('month', '2025-02', '2025-02'), '2025-02-27', '2025-02-29', false],
  ['year: spans the year line', YEARS, '2026-12-30', '2027-01-03', true],
  ['year: end after', YEARS, '2027-12-30', '2028-01-02', false],
  ['undated: end is today', null, '2030-06-10', '2030-06-15', true],
  ['undated: end tomorrow', null, '2030-06-14', '2030-06-16', false],
  ['undated: future', null, '2099-01-01', '2099-01-05', false],
  ['undated: far past', null, '2001-02-28', '2001-03-02', true],
  ['undated: below floor', null, '1899-12-31', '1900-01-02', false],
  ['undated: future (and at the ceiling)', null, '2100-12-30', '2100-12-31', false],
  ['wrong layout', DAY, '2026-03-12', '2026-3-15', false],
  ['month text', DAY, '2026-03-12', '2026-03', false],
  ['empty end (the form sends null, not "")', DAY, '2026-03-12', '', false],
  ['timestamp', DAY, '2026-03-12', '2026-03-15T00:00:00Z', false],
  ['no such day', DAY, '2026-03-12', '2026-02-30', false],
  ['bad start', DAY, '2026-3-12', '2026-03-15', false],
  ['future range inside a future period', P('day', '2099-01-05', '2099-01-20'), '2099-01-07', '2099-01-10', true],
];

describe('TR1AV-C1 tripPlaceRangeProblem, truth table 1', () => {
  it.each(TABLE_1)('%s', (_why, period, start, end, ok) => {
    const result = tripPlaceRangeProblem(period, start, end, TODAY);
    if (ok) {
      expect(result).toBeNull();
    } else {
      expect(typeof result).toBe('string');
      expect((result as string).length).toBeGreaterThan(0);
    }
  });

  it('a refusal message never echoes a date', () => {
    for (const [, period, start, end, ok] of TABLE_1) {
      if (ok) continue;
      const message = tripPlaceRangeProblem(period, start, end, TODAY) as string;
      // The day rule's own wording names the 1900 to 2100 bounds; the stated days themselves never appear.
      for (const day of [start, end]) if (day !== null && day !== '') expect(message).not.toContain(day);
      expect(message.replace('from 1900 to 2100', '')).not.toMatch(/[0-9]{4}/);
    }
  });

  it('with end null, it equals tripPlaceDateProblem on the start for every row of the table', () => {
    for (const [, period, start] of TABLE_1) {
      if (start === null) continue;
      expect(tripPlaceRangeProblem(period, start, null, TODAY)).toBe(tripPlaceDateProblem(period, start, TODAY));
    }
  });

  it('an absent (undefined) end is the same as null', () => {
    expect(tripPlaceRangeProblem(DAY, '2026-03-12', undefined, TODAY)).toBeNull();
    expect(tripPlaceRangeProblem(DAY, '2026-03-09', undefined, TODAY)).toBe(tripPlaceDateProblem(DAY, '2026-03-09', TODAY));
  });

  it('a JSON number or a boolean end is refused by the same day rule', () => {
    expect(tripPlaceRangeProblem(DAY, '2026-03-12', 20260315 as unknown as string, TODAY)).not.toBeNull();
    expect(tripPlaceRangeProblem(DAY, '2026-03-12', true as unknown as string, TODAY)).not.toBeNull();
  });

  it('with a period, today is not read (a far-future range inside its period passes against a past today)', () => {
    expect(tripPlaceRangeProblem(P('day', '2099-01-05', '2099-01-20'), '2099-01-07', '2099-01-10', '2001-01-01')).toBeNull();
  });
});

// ─── C2: truth table 2 ───────────────────────────────────────────────────────────────────────

// [start, end, label]. The EN DASH (U+2013) is written literally in every range label below (acceptance #21).
const TABLE_2: ReadonlyArray<readonly [string, string | null, string]> = [
  ['2026-03-14', '2026-03-18', '14–18 Mar 2026'],
  ['2026-03-28', '2026-04-02', '28 Mar – 2 Apr 2026'],
  ['2026-12-30', '2027-01-03', '30 Dec 2026 – 3 Jan 2027'],
  ['2026-03-14', null, '14 Mar 2026'],
  ['2026-03-14', '2026-03-14', '14 Mar 2026'],
  ['2024-02-28', '2024-02-29', '28–29 Feb 2024'],
  ['2026-03-09', '2026-03-10', '9–10 Mar 2026'],
  ['2026-09-30', '2026-10-01', '30 Sep – 1 Oct 2026'],
  ['2026-01-01', '2026-12-31', '1 Jan – 31 Dec 2026'],
  ['2099-12-31', '2100-01-01', '31 Dec 2099 – 1 Jan 2100'],
  ['2027-12-05', '2027-12-09', '5–9 Dec 2027'],
  ['2026-10-10', '2026-10-12', '10–12 Oct 2026'],
];

/** Every day of `year` as `YYYY-MM-DD`, by counting months and days (no Date). */
function daysOf(year: number): string[] {
  const out: string[] = [];
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const lengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  lengths.forEach((n, m) => {
    for (let d = 1; d <= n; d += 1) out.push(`${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  });
  return out;
}

describe('TR1AV-C2 tripPlaceRangeLabel, truth table 2', () => {
  it.each(TABLE_2)('%s to %s reads %s', (start, end, label) => {
    expect(tripPlaceRangeLabel(start, end)).toBe(label);
  });

  it('the range labels carry the EN DASH code point U+2013 and never a hyphen-minus', () => {
    for (const [, end, label] of TABLE_2) {
      if (end === null || label === '14 Mar 2026') continue;
      expect(label).toContain(EN_DASH);
      expect([...label].some((ch) => ch.codePointAt(0) === 0x2013)).toBe(true);
    }
  });

  it('no label contains a comma, a hyphen-minus, the word "to", or a leading zero', () => {
    for (const [start, end] of TABLE_2) {
      const label = tripPlaceRangeLabel(start, end);
      expect(label).not.toContain(',');
      expect(label).not.toContain('-');
      expect(label).not.toMatch(/\bto\b/);
      expect(label).not.toMatch(/(^|[\s–])0[0-9]/);
    }
  });

  it('with end null it equals tripPlaceDateLabel for every day of 2024 and 2025', () => {
    for (const day of [...daysOf(2024), ...daysOf(2025)]) expect(tripPlaceRangeLabel(day, null)).toBe(tripPlaceDateLabel(day));
  });

  it('an end before the start throws RangeError', () => {
    expect(() => tripPlaceRangeLabel('2026-03-18', '2026-03-14')).toThrow(RangeError);
  });

  it('non-day text throws RangeError, as the start or as the end', () => {
    for (const bad of ['2026-3-14', '2026-03', '', '2026-13-01', 'Zqtown']) {
      expect(() => tripPlaceRangeLabel(bad, null)).toThrow(RangeError);
      expect(() => tripPlaceRangeLabel('2026-03-14', bad)).toThrow(RangeError);
    }
  });
});

// ─── C3: request shapes, all four forms ──────────────────────────────────────────────────────

const FORMS: ReadonlyArray<readonly [string, (extra: Record<string, unknown>) => { success: boolean; data?: unknown }]> = [
  ['catalog place', (e) => TripItemPlaceRequestSchema.safeParse({ kind: 'country', code: 'JP', visitedOn: '2026-03-14', ...e })],
  ['typed place', (e) => TripItemPlaceRequestSchema.safeParse({ kind: 'country', code: 'JP', name: 'Zqtown', visitedOn: '2026-03-14', ...e })],
  ['{ listKey } city', (e) => TripCityRequestSchema.safeParse({ listKey: 'c:FR:4885:235', visitedOn: '2026-03-14', ...e })],
  ['typed city', (e) => TripCityRequestSchema.safeParse({ parentKind: 'state', code: 'IL', name: 'Zqville', visitedOn: '2026-03-14', ...e })],
];
// Negative control 5: every shape an end may not take.
const BAD_ENDS: unknown[] = ['2025-02-29', '2026-02-30', '2026-3-15', '2026-03', '2026', '2026-03-15T00:00:00Z', ' 2026-03-15', '', 20260315, true];

describe('TR1AV-C3 visitedUntil on the request forms', () => {
  it.each(FORMS)('%s accepts a day text', (_n, parse) => {
    const r = parse({ visitedUntil: '2026-03-18' });
    expect(r.success).toBe(true);
    expect((r.data as { visitedUntil?: unknown }).visitedUntil).toBe('2026-03-18');
  });
  it.each(FORMS)('%s accepts null and keeps it null (not undefined)', (_n, parse) => {
    const r = parse({ visitedUntil: null });
    expect(r.success).toBe(true);
    expect('visitedUntil' in (r.data as object)).toBe(true);
    expect((r.data as { visitedUntil?: unknown }).visitedUntil).toBeNull();
  });
  it.each(FORMS)('%s accepts the key absent and leaves it absent', (_n, parse) => {
    const r = parse({});
    expect(r.success).toBe(true);
    expect('visitedUntil' in (r.data as object)).toBe(false);
  });
  it.each(FORMS)('%s still refuses an unknown key', (_n, parse) => {
    expect(parse({ visitedUntil: '2026-03-18', zq: 1 }).success).toBe(false);
  });
  for (const [name, parse] of FORMS) {
    it.each(BAD_ENDS.map((d) => [JSON.stringify(d), d] as const))(`${name} refuses the end %s`, (_l, d) => {
      expect(parse({ visitedUntil: d }).success).toBe(false);
    });
  }
  it('visitedUntil alone does not make a city', () => {
    expect(TripCityRequestSchema.safeParse({ visitedUntil: '2026-03-18' }).success).toBe(false);
  });
});

// ─── C4: same-body check ─────────────────────────────────────────────────────────────────────

const issuePaths = (r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }): string[] =>
  r.success ? [] : (r.error?.issues ?? []).map((i) => i.path.map(String).join('.'));
const periodBody = { precision: 'day', start: '2026-03-10', end: '2026-03-20' };

describe('TR1AV-C4 a body is judged against the period it states', () => {
  it('a create whose place end is outside its own period is refused on places.i.visitedUntil', () => {
    const r = TripCreateRequestSchema.safeParse({ name: 'Zq', ...periodBody, places: [{ kind: 'country', code: 'JP', visitedOn: '2026-03-12', visitedUntil: '2026-03-21' }] });
    expect(r.success).toBe(false);
    expect(issuePaths(r)).toEqual(['places.0.visitedUntil']);
  });
  it('a create whose city end is before its start is refused on cities.i.visitedUntil', () => {
    const r = TripCreateRequestSchema.safeParse({ name: 'Zq', ...periodBody, cities: [{ parentKind: 'state', code: 'IL', name: 'Zqville', visitedOn: '2026-03-15', visitedUntil: '2026-03-12' }] });
    expect(r.success).toBe(false);
    expect(issuePaths(r)).toEqual(['cities.0.visitedUntil']);
  });
  it('a create with an end and a start stated null is refused', () => {
    const r = TripCreateRequestSchema.safeParse({ name: 'Zq', ...periodBody, places: [{ kind: 'country', code: 'JP', visitedOn: null, visitedUntil: '2026-03-15' }] });
    expect(issuePaths(r)).toEqual(['places.0.visitedUntil']);
  });
  it('a create with a range inside its own period, and with an equal end, is accepted', () => {
    expect(TripCreateRequestSchema.safeParse({ name: 'Zq', ...periodBody, places: [{ kind: 'country', code: 'JP', visitedOn: '2026-03-12', visitedUntil: '2026-03-20' }] }).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse({ name: 'Zq', ...periodBody, places: [{ kind: 'country', code: 'JP', visitedOn: '2026-03-12', visitedUntil: '2026-03-12' }] }).success).toBe(true);
  });
  it('a failing start is reported once, on visitedOn, not repeated on the end', () => {
    const r = TripCreateRequestSchema.safeParse({ name: 'Zq', ...periodBody, places: [{ kind: 'country', code: 'JP', visitedOn: '2026-03-09', visitedUntil: '2026-03-21' }] });
    expect(issuePaths(r)).toEqual(['places.0.visitedOn']);
  });
  it('a month period keeps its last day and refuses the day after', () => {
    const month = { precision: 'month', start: '2026-03', end: '2026-03' };
    expect(TripCreateRequestSchema.safeParse({ name: 'Zq', ...month, places: [{ kind: 'country', code: 'JP', visitedOn: '2026-03-30', visitedUntil: '2026-03-31' }] }).success).toBe(true);
    expect(TripCreateRequestSchema.safeParse({ name: 'Zq', ...month, places: [{ kind: 'country', code: 'JP', visitedOn: '2026-03-30', visitedUntil: '2026-04-01' }] }).success).toBe(false);
  });
  it('a year period refuses an end on the next 1 January', () => {
    const year = { precision: 'year', start: '2026', end: '2026' };
    expect(TripCreateRequestSchema.safeParse({ name: 'Zq', ...year, places: [{ kind: 'country', code: 'JP', visitedOn: '2026-12-30', visitedUntil: '2027-01-01' }] }).success).toBe(false);
  });
  it('a patch restating the whole period is judged on it', () => {
    const bad = TripPatchRequestSchema.safeParse({ ...periodBody, places: [{ kind: 'country', code: 'JP', visitedOn: '2026-03-12', visitedUntil: '2026-03-25' }] });
    expect(issuePaths(bad)).toEqual(['places.0.visitedUntil']);
    const badCity = TripPatchRequestSchema.safeParse({ ...periodBody, cities: [{ listKey: 'c:FR:4885:235', visitedOn: '2026-03-12', visitedUntil: '2026-03-25' }] });
    expect(issuePaths(badCity)).toEqual(['cities.0.visitedUntil']);
  });
  it('a patch with only places is NOT judged by the contract (the store knows the period and the stored start)', () => {
    expect(TripPatchRequestSchema.safeParse({ places: [{ kind: 'country', code: 'JP', visitedOn: '2099-01-01', visitedUntil: '2099-01-09' }] }).success).toBe(true);
    expect(TripPatchRequestSchema.safeParse({ places: [{ kind: 'country', code: 'JP', visitedUntil: '2026-03-12' }] }).success).toBe(true);
  });
  it('a patch restating the period with no list is never refused for ranges', () => {
    expect(TripPatchRequestSchema.safeParse(periodBody).success).toBe(true);
  });
  it('an end stated with the start absent is judged by its own day rule only', () => {
    expect(TripPatchRequestSchema.safeParse({ ...periodBody, places: [{ kind: 'country', code: 'JP', visitedUntil: '2026-03-15' }] }).success).toBe(true);
    expect(issuePaths(TripPatchRequestSchema.safeParse({ ...periodBody, places: [{ kind: 'country', code: 'JP', visitedUntil: '2026-03-25' }] }))).toEqual(['places.0.visitedUntil']);
  });
});

// ─── C6: response schemas ────────────────────────────────────────────────────────────────────

describe('TR1AV-C6 response schemas', () => {
  it('a place carries visitedUntil as text or null, and older fixtures without it still parse', () => {
    expect(TripItemPlaceSchema.safeParse({ kind: 'country', code: 'JP', visitedOn: '2026-03-14', visitedUntil: '2026-03-18' }).success).toBe(true);
    expect(TripItemPlaceSchema.safeParse({ kind: 'country', code: 'JP', visitedOn: '2026-03-14', visitedUntil: null }).success).toBe(true);
    expect(TripItemPlaceSchema.safeParse({ kind: 'country', code: 'JP', visitedOn: null }).success).toBe(true);
  });
  it('a place refuses an empty or malformed visitedUntil', () => {
    expect(TripItemPlaceSchema.safeParse({ kind: 'country', code: 'JP', visitedOn: '2026-03-14', visitedUntil: '' }).success).toBe(false);
    expect(TripItemPlaceSchema.safeParse({ kind: 'country', code: 'JP', visitedOn: '2026-03-14', visitedUntil: '2026-3-18' }).success).toBe(false);
  });
  it('a city carries visitedUntil as text or null, and older fixtures without it still parse', () => {
    const base = { name: 'Zqville', parentKind: 'state', code: 'IL', source: 'list', visitedOn: '2026-03-14', onList: true };
    expect(TripCitySchema.safeParse({ ...base, visitedUntil: '2026-03-18' }).success).toBe(true);
    expect(TripCitySchema.safeParse({ ...base, visitedUntil: null }).success).toBe(true);
    expect(TripCitySchema.safeParse(base).success).toBe(true);
    expect(TripCitySchema.safeParse({ ...base, visitedUntil: '' }).success).toBe(false);
  });
  it('a range does not change the place order (reverse alphabetical ranges still sort by the comparator)', () => {
    const a = { kind: 'country' as const, code: 'AA', visitedOn: '2030-01-01', visitedUntil: '2030-01-09' };
    const b = { kind: 'country' as const, code: 'BB', visitedOn: '2001-01-01', visitedUntil: '2001-01-02' };
    expect(compareTripItemPlaces(a, b)).toBeLessThan(0);
    expect(compareTripItemPlaces(a, { ...a, visitedUntil: null })).toBe(0);
  });
  it('the cities order is by compareTripCities whatever the ranges say', () => {
    const early = { name: 'Zqaville', parentKind: 'state', code: 'IL', source: 'list', visitedOn: '2030-01-01', visitedUntil: '2030-01-05', onList: true };
    const late = { name: 'Zqbville', parentKind: 'state', code: 'IL', source: 'list', visitedOn: '2001-01-01', visitedUntil: '2001-01-03', onList: true };
    expect(TripCitiesResponseSchema.safeParse([early, late]).success).toBe(true);
    expect(TripCitiesResponseSchema.safeParse([late, early]).success).toBe(false);
  });
});

// ─── C5 / C9: deriveTravelMap ────────────────────────────────────────────────────────────────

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

describe('TR1AV-C5 the fact label of a range (R11)', () => {
  it('a ranged place labels its fact with its own range', () => {
    const f = factOf([item({ id: 1, places: [{ kind: 'country', code: 'JP', visitedOn: '2019-03-14', visitedUntil: '2019-03-18' }] })], 'country', 'JP');
    expect(f?.label).toBe('14–18 Mar 2019');
  });
  it('the supporter with the earliest start wins, and its own end is shown (never another place end)', () => {
    const f = factOf([item({
      id: 1,
      places: [
        { kind: 'country', code: 'JP', visitedOn: '2019-03-20', visitedUntil: '2019-04-30' },
        { kind: 'country', code: 'JP', name: 'Zqtown', visitedOn: '2019-03-14', visitedUntil: '2019-03-16' },
      ],
    })], 'country', 'JP');
    expect(f?.label).toBe('14–16 Mar 2019');
  });
  it('a later start with a later end does not lend its end to the earlier single day', () => {
    const f = factOf([item({
      id: 1,
      places: [
        { kind: 'country', code: 'JP', visitedOn: '2019-03-14' },
        { kind: 'country', code: 'JP', name: 'Zqtown', visitedOn: '2019-03-15', visitedUntil: '2019-03-20' },
      ],
    })], 'country', 'JP');
    expect(f?.label).toBe('14 Mar 2019');
  });
  it('on a tie of starts the one with the latest end wins (a single day ends on its start)', () => {
    const f = factOf([item({
      id: 1,
      places: [
        { kind: 'country', code: 'JP', visitedOn: '2019-03-14', visitedUntil: '2019-03-16' },
        { kind: 'country', code: 'JP', name: 'Zqtown', visitedOn: '2019-03-14', visitedUntil: '2019-04-02' },
        { kind: 'country', code: 'JP', name: 'Zqville', visitedOn: '2019-03-14' },
      ],
    })], 'country', 'JP');
    expect(f?.label).toBe('14 Mar – 2 Apr 2019');
  });
  it('a city supports its parent and its own city fact with its own range', () => {
    const items = [item({ id: 1, places: [{ kind: 'state', code: 'IL', visitedOn: '2019-06-01' }], cities: [city({ visitedOn: '2019-02-02', visitedUntil: '2019-02-05' })] })];
    expect(factOf(items, 'state', 'IL')?.label).toBe('2–5 Feb 2019');
    expect(derive(items).cityFacts[0]?.label).toBe('2–5 Feb 2019');
  });
  it('an unrelated city does not lend its range to another place', () => {
    const items = [item({ id: 1, places: [{ kind: 'country', code: 'JP' }], cities: [city({ visitedOn: '2019-02-02', visitedUntil: '2019-02-05' })] })];
    expect(factOf(items, 'country', 'JP')?.label).toBe('2019');
  });
  it('an undated place keeps the period label; on an undated item it stays null', () => {
    expect(factOf([item({ id: 1 })], 'country', 'JP')?.label).toBe('2019');
    expect(factOf([item({ id: 1, ...undatedItem })], 'country', 'JP')?.label).toBeNull();
  });
  it('an undated item with a ranged place gets the range', () => {
    const f = factOf([item({ id: 1, ...undatedItem, places: [{ kind: 'country', code: 'JP', visitedOn: '2001-12-30', visitedUntil: '2002-01-03' }] })], 'country', 'JP');
    expect(f?.label).toBe('30 Dec 2001 – 3 Jan 2002');
  });
  it('a malformed, equal or earlier stored end is ignored and the start alone shows, never thrown on', () => {
    for (const bad of ['2019-13-40', 'Zq', '2019-03-14', '2019-03-01', '']) {
      const f = factOf([item({ id: 1, places: [{ kind: 'country', code: 'JP', visitedOn: '2019-03-14', visitedUntil: bad }] })], 'country', 'JP');
      expect(f?.label).toBe('14 Mar 2019');
    }
    const c = derive([item({ id: 1, places: [], cities: [city({ visitedOn: '2019-02-02', visitedUntil: 'Zq' })] })]);
    expect(c.cityFacts[0]?.label).toBe('2 Feb 2019');
  });
  it('an end without a usable start is ignored (the period label stands)', () => {
    const f = factOf([item({ id: 1, places: [{ kind: 'country', code: 'JP', visitedOn: null, visitedUntil: '2019-03-18' }] })], 'country', 'JP');
    expect(f?.label).toBe('2019');
  });
  it('the response still parses under the strict schema', () => {
    const r = derive([item({ id: 1, places: [{ kind: 'country', code: 'JP', visitedOn: '2019-03-14', visitedUntil: '2019-03-18' }], cities: [city({ visitedOn: '2019-04-04', visitedUntil: '2019-04-09' })] })]);
    expect(TravelMapResponseSchema.safeParse(r).success).toBe(true);
  });
});

describe('TR1AV-C7 tripPlaceDateLabel outputs are unchanged', () => {
  it.each([
    ['2026-03-14', '14 Mar 2026'],
    ['2027-12-05', '5 Dec 2027'],
    ['2024-02-29', '29 Feb 2024'],
    ['1900-01-01', '1 Jan 1900'],
    ['2100-12-31', '31 Dec 2100'],
  ] as const)('%s reads %s', (day, label) => {
    expect(tripPlaceDateLabel(day)).toBe(label);
  });
});

describe('TR1AV-C8 the three owner examples (ITEM.md D3)', () => {
  it('"14–18 Mar 2026"', () => {
    expect(tripPlaceRangeLabel('2026-03-14', '2026-03-18')).toBe('14–18 Mar 2026');
  });
  it('"28 Mar – 2 Apr 2026"', () => {
    expect(tripPlaceRangeLabel('2026-03-28', '2026-04-02')).toBe('28 Mar – 2 Apr 2026');
  });
  it('"30 Dec 2026 – 3 Jan 2027"', () => {
    expect(tripPlaceRangeLabel('2026-12-30', '2027-01-03')).toBe('30 Dec 2026 – 3 Jan 2027');
  });
  it('a single day stays "14 Mar 2026"', () => {
    expect(tripPlaceRangeLabel('2026-03-14', null)).toBe('14 Mar 2026');
  });
});

describe('TR1AV-C9 ranges change the label and nothing else', () => {
  const withRanges: TravelMapItem[] = [
    item({ id: 1, places: [{ kind: 'country', code: 'JP', visitedOn: '2019-03-14', visitedUntil: '2019-03-18' }, { kind: 'country', code: 'FR' }], cities: [city({ visitedOn: '2019-02-02', visitedUntil: '2019-02-09' })] }),
    item({ id: 2, periodStart: '2021-01-01', periodEnd: '2021-12-31', periodLabel: '2021', places: [{ kind: 'country', code: 'JP', visitedOn: '2021-02-02', visitedUntil: '2021-11-30' }, { kind: 'country', code: 'DE' }] }),
    item({ id: 3, ...undatedItem, places: [{ kind: 'country', code: 'IT', visitedOn: '2001-01-01', visitedUntil: '2001-02-01' }] }),
    item({ id: 4, ...upcomingItem, places: [{ kind: 'country', code: 'JP', visitedOn: '2001-01-01', visitedUntil: '2001-01-05' }, { kind: 'country', code: 'ES' }] }),
  ];
  const stripEnds = (items: TravelMapItem[]): TravelMapItem[] =>
    items.map((i) => ({
      ...i,
      places: i.places.map(({ visitedUntil: _u, ...rest }) => rest),
      cities: i.cities.map(({ visitedUntil: _u, ...rest }) => rest),
    }));
  const withoutLabels = (r: ReturnType<typeof derive>) => ({
    members: r.members,
    facts: r.facts.map(({ label: _l, ...rest }) => rest),
    cityFacts: r.cityFacts.map(({ label: _l, ...rest }) => rest),
  });

  it('facts, counts, pinless, order and chosen item are identical to the no-end input apart from label', () => {
    expect(withoutLabels(derive(withRanges))).toEqual(withoutLabels(derive(stripEnds(withRanges))));
  });
  it('the no-end input gives exactly the TR1u single-day labels', () => {
    expect(factOf(stripEnds(withRanges), 'country', 'JP')?.label).toBe('14 Mar 2019');
    expect(factOf(withRanges, 'country', 'JP')?.label).toBe('14–18 Mar 2019');
  });
  it('a later item with a longer range does not win over the earlier item', () => {
    expect(factOf(withRanges, 'country', 'JP')?.itemId).toBe(1);
  });
  it('an Upcoming item whose range lies before today stays planned and counts nothing', () => {
    const items = [item({ id: 4, ...upcomingItem, places: [{ kind: 'country', code: 'ES', visitedOn: '2001-01-01', visitedUntil: '2001-01-09' }] })];
    const r = derive(items);
    expect(r.facts.map((f) => `${f.kind}:${f.code}:${f.status}`)).toEqual(['country:ES:planned']);
    expect(r.members[0]?.counts.countries).toBe(0);
    expect(r.facts[0]?.label).toBe('1–9 Jan 2001');
  });
});
