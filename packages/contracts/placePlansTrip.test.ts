// PL2b contract tests, cases PL2b-C4 (trip period bounds and ended) and PL2b-C8 (layering and unchanged outputs)
// (plan/tasks/PL2b-places-plan-trip/SPEC.md), kept by TV1d for `tripPeriodBounds` and `tripHasEnded`, which the travel
// item still uses. Cases C1 to C3, C5 to C7 and the read-shape cases tested the plan request and response schemas,
// `planSpan`, `spanDistance`, `spansOverlap`, `orderTripOptions`, `orderPlansForTrip`, `PLAN_TRIP_OPTIONS_CAP` and
// `comparePlans`, which TV1d removed with the old plan model. Pure: no database, no network, no clock. Every date and
// every `today` below is a literal string.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  formatPlanDate,
  normalizePlanName,
  parsePlanDate,
  planPlaceLabel,
  tripHasEnded,
  tripPeriodBounds,
} from './placePlans';

describe('PL2b-C4 trip bounds and ended', () => {
  it.each([
    ['day', '2031-05-01', '2031-05-09', '2031-05-01', '2031-05-09'],
    ['month', '2031-06', '2031-06', '2031-06-01', '2031-06-30'],
    ['month', '2028-01', '2028-02', '2028-01-01', '2028-02-29'],
    ['month', '2100-01', '2100-02', '2100-01-01', '2100-02-28'],
    ['year', '2031', '2032', '2031-01-01', '2032-12-31'],
  ] as const)('tripPeriodBounds(%s %s %s)', (precision, s, e, start, end) => {
    expect(tripPeriodBounds(precision, s, e)).toEqual({ start, end });
  });

  it('refuses period text outside its precision or reversed', () => {
    expect(() => tripPeriodBounds('day', '2031-05', '2031-05')).toThrow(RangeError);
    expect(() => tripPeriodBounds('year', '2031-01', '2031')).toThrow(RangeError);
    expect(() => tripPeriodBounds('month', '2031-07', '2031-06')).toThrow(RangeError);
  });

  it.each([
    ['2027-03-12', '2027-03-12', false],
    ['2027-03-11', '2027-03-12', true],
    ['2027-03-13', '2027-03-12', false],
    ['2027-12-31', '2027-12-31', false],
    ['2027-12-31', '2028-01-01', true],
    ['2028-02-29', '2028-02-29', false],
    ['2028-02-29', '2028-03-01', true],
  ])('tripHasEnded(%s, today %s) is %s', (periodEnd, today, ended) => {
    expect(tripHasEnded(periodEnd, today)).toBe(ended);
  });

  it('judges each precision by its last day', () => {
    const month = tripPeriodBounds('month', '2027-02', '2027-03');
    expect(tripHasEnded(month.end, '2027-03-31')).toBe(false);
    expect(tripHasEnded(month.end, '2027-04-01')).toBe(true);
    const year = tripPeriodBounds('year', '2027', '2027');
    expect(tripHasEnded(year.end, '2027-12-31')).toBe(false);
    expect(tripHasEnded(year.end, '2028-01-01')).toBe(true);
  });

  it('throws on a malformed today or periodEnd', () => {
    expect(() => tripHasEnded('2027-03-12', '2027-03')).toThrow(RangeError);
    expect(() => tripHasEnded('2027-03', '2027-03-12')).toThrow(RangeError);
  });
});

describe('PL2b-C8 layering and unchanged PL2 outputs', () => {
  const source = readFileSync(fileURLToPath(new URL('./placePlans.ts', import.meta.url)), 'utf8');

  it('imports only ./places (and zod, if it ever returns)', () => {
    // TV1d removed the request and response schemas, so zod is no longer imported; the rule that nothing else may be is unchanged.
    const specifiers = [...source.matchAll(new RegExp("from '([^']+)'", 'g'))].map((m) => m[1]);
    expect(specifiers.length).toBeGreaterThan(0);
    for (const s of new Set(specifiers)) expect(['./places', 'zod'], String(s)).toContain(s);
  });

  it('contains no platform date object, collator or locale comparison', () => {
    for (const banned of ['new Date(', 'Date.now', 'Date.UTC', 'localeCompare', 'Intl.Collator', '.reduce(']) {
      expect(source.includes(banned), banned).toBe(false);
    }
  });

  it('does not import the trips contract', () => {
    expect(source.includes("'./trips'")).toBe(false);
    expect(source.includes("'@b8/contracts/trips'")).toBe(false);
  });

  it('keeps the PL2 and PL2a functions returning the same values', () => {
    expect(parsePlanDate('2027-02-28')?.start).toBe('2027-02-28');
    expect(parsePlanDate('2027-02-29')).toBeNull();
    expect(formatPlanDate('2027-03-02')).toBe('2 Mar 2027');
    expect(formatPlanDate('2027-03')).toBe('Mar 2027');
    expect(normalizePlanName('  Big   Sur ')).toBe('Big Sur');
    expect(normalizePlanName('')).toBeNull();
    expect(planPlaceLabel({ kind: 'country', code: 'JP' })).toBe('Japan');
    expect(planPlaceLabel({ kind: 'country', code: 'JP', name: 'Kyoto' })).toBe('Kyoto, Japan');
    expect(planPlaceLabel({ kind: 'country', code: 'ZZ' })).toBeNull();
  });
});
