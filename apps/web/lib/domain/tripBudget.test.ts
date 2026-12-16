// TR1c — the trip budget's pure half (T1C-U1 to U3): the budget difference, a trip's roll-up
// contribution, and the year's sum under the start-year rule. Every figure is text in and text out;
// the module is also scanned for JS-number conversions, because a float subtraction followed by
// rounding happens to print the right answer for most small amounts and is still wrong.
//
// EVERYTHING IS FABRICATED: small figures, years 2094 and 2095, no dollar sign anywhere.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { budgetDifferenceOf, plannedForYear, tripContribution, type TripRollupInput } from './tripBudget';

describe('trip budget (pure)', () => {
  it('T1C-U1 (budget difference, exact): budget minus actual by decimal text, null for no budget, never a JS number', () => {
    const cases: [string, string, string][] = [
      ['500.00', '425.75', '74.25'],
      ['100.00', '100.00', '0.00'],
      ['100.00', '125.50', '-25.50'],
      ['0.00', '0.00', '0.00'],
      ['0.00', '10.00', '-10.00'],
      ['100.00', '-40.00', '140.00'],
      ['0.10', '0.30', '-0.20'],
      ['9999999999.99', '0.01', '9999999999.98'],
      // Beyond what a float64 holds exactly (17 significant digits): a Number() subtraction loses the cents.
      ['9999999999.99', '-99999999999999.99', '100009999999999.98'],
    ];
    for (const [budget, actual, want] of cases) expect(budgetDifferenceOf(budget, actual), `${budget} - ${actual}`).toBe(want);
    // No budget is never a difference against zero, whatever was spent or refunded.
    for (const actual of ['0.00', '10.00', '-40.00']) expect(budgetDifferenceOf(null, actual)).toBeNull();
    // The module converts nothing to a JS number.
    const src = readFileSync(fileURLToPath(new URL('./tripBudget.ts', import.meta.url)), 'utf8')
      .replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const re of [/\bNumber\(/, /\bparseFloat\(/, /\bparseInt\(/, /\.toFixed\(/, /\bMath\./]) expect(src, re.source).not.toMatch(re);
  });

  it('T1C-U2 (contribution, B6): the budget when set — zero included — else the line sum; never both, never the larger', () => {
    expect(tripContribution(null, '20.10')).toBe('20.10');
    expect(tripContribution('300.00', '150.00')).toBe('300.00');
    // A zero budget wins over its lines: a truthiness test fails here.
    expect(tripContribution('0.00', '40.00')).toBe('0.00');
    expect(tripContribution('12.50', '0.00')).toBe('12.50');
    expect(tripContribution(null, '0.00')).toBe('0.00');
    expect(tripContribution('70.00', '5.00')).toBe('70.00');
  });

  it('T1C-U3 (year sum and start-year rule): the I5 case set sums to the exact figures per start year; the two-year trip counts in 2094 only', () => {
    const T = (start: string, end: string, budget: string | null, estimate: string): TripRollupInput => ({ start, end, budget, estimate });
    const trips: TripRollupInput[] = [
      T('2094-03', '2094-03', '300.00', '150.00'), // A
      T('2094-04', '2094-04', null, '20.10'), // B
      T('2094-05', '2094-05', '0.00', '40.00'), // C
      T('2094', '2094', '12.50', '0.00'), // D
      T('2094-06-01', '2094-06-02', null, '0.00'), // E
      T('2094-12', '2095-01', '70.00', '5.00'), // F
      T('2095', '2095', '10.00', '4.00'), // G
      T('2095-02', '2095-02', null, '3.33'), // H
    ];
    expect(plannedForYear(trips, 2094)).toEqual({ planned: '402.60', tripCount: 6 });
    expect(plannedForYear(trips, 2095)).toEqual({ planned: '13.33', tripCount: 2 });
    // F alone: in its start year at its budget, absent from its end year.
    expect(plannedForYear([trips[5]], 2094)).toEqual({ planned: '70.00', tripCount: 1 });
    expect(plannedForYear([trips[5]], 2095)).toEqual({ planned: '0.00', tripCount: 0 });
    expect(plannedForYear([], 2094)).toEqual({ planned: '0.00', tripCount: 0 });
    // Exact summation: ten trips of 0.10 are 1.00, where a float sum prints 0.9999999999999999.
    expect(plannedForYear(Array.from({ length: 10 }, () => T('2094', '2094', '0.10', '0.00')), 2094).planned).toBe('1.00');
  });
});
