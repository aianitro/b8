// PL2 contract tests, cases PL2-C1 and PL2-C6 (plan/tasks/PL2-places-plans/SPEC.md), kept by TV1d for the two date
// functions the travel item still uses (`parsePlanDate`, `formatPlanDate`). Cases PL2-C2 to PL2-C5, PL2-C7 and PL2-C8 tested
// `planDateProblem`, `planIsPast`, `planStart`, `planYear`, `comparePlans`, `yearForMarkedVisit` and the plan request and
// response schemas, which TV1d removed with the old plan model; no assertion about a retained export was dropped.
// Pure: no database, no network, and no clock.

import { describe, expect, it } from 'vitest';
import { formatPlanDate, parsePlanDate } from './placePlans';

describe('PL2-C1 parse', () => {
  it('accepts valid days and months with the right precision', () => {
    expect(parsePlanDate('2027-03-12')).toEqual({
      precision: 'day',
      year: 2027,
      month: 3,
      day: 12,
      start: '2027-03-12',
    });
    expect(parsePlanDate('2027-03')).toEqual({
      precision: 'month',
      year: 2027,
      month: 3,
      day: null,
      start: '2027-03-01',
    });
    for (const ok of ['2028-02-29', '2000-02-29', '1900-01-01', '2100-12-31']) {
      expect(parsePlanDate(ok)?.precision, ok).toBe('day');
    }
    expect(parsePlanDate('2100-12')?.precision).toBe('month');
    expect(parsePlanDate('2100-12')?.start).toBe('2100-12-01');
    expect(parsePlanDate('1900-01')?.start).toBe('1900-01-01');
  });

  it('refuses everything else', () => {
    const bad: unknown[] = [
      '2027-02-29',
      '2100-02-29',
      '1900-02-29',
      '2027-04-31',
      '2027-13',
      '2027-00',
      '2027-00-10',
      '2027-03-00',
      '2027-03-32',
      '2027-3-5',
      '2027-03-5',
      '27-03-12',
      '2027/03/12',
      '2027-03-12T00:00',
      ' 2027-03',
      '2027-03 ',
      '2027-03-12 ',
      '2027-03\n',
      '',
      '1899-12-31',
      '1899-12',
      '2101-01',
      '2101-01-01',
      '2027',
      20270312,
      202703,
      null,
      undefined,
      {},
      ['2027-03'],
    ];
    for (const b of bad) expect(parsePlanDate(b), String(b)).toBeNull();
  });

  it('applies the leap-year rule without a platform date', () => {
    expect(parsePlanDate('2024-02-29')).not.toBeNull();
    expect(parsePlanDate('2023-02-29')).toBeNull();
    expect(parsePlanDate('2000-02-29')).not.toBeNull();
    expect(parsePlanDate('1900-02-29')).toBeNull();
    expect(parsePlanDate('2027-02-30')).toBeNull();
    expect(parsePlanDate('2027-02-28')).not.toBeNull();
  });
});

describe('PL2-C6 format', () => {
  it('formats a day without a zero pad and a month without a day', () => {
    expect(formatPlanDate('2027-03-12')).toBe('12 Mar 2027');
    expect(formatPlanDate('2027-03-05')).toBe('5 Mar 2027');
    expect(formatPlanDate('2027-03')).toBe('Mar 2027');
  });
  it('uses the twelve fixed abbreviations in order', () => {
    const abbreviations = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    abbreviations.forEach((abbr, i) => {
      const mm = String(i + 1).padStart(2, '0');
      expect(formatPlanDate(`2027-${mm}`)).toBe(`${abbr} 2027`);
      expect(formatPlanDate(`2027-${mm}-01`)).toBe(`1 ${abbr} 2027`);
    });
  });
  it('malformed input throws RangeError', () => {
    for (const bad of ['2027-02-29', '2027-13', '', '2027', ' 2027-03']) {
      expect(() => formatPlanDate(bad), bad).toThrow(RangeError);
    }
  });
});
