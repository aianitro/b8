// TR1a — the pure half of trips (T1A-U1 to U7): period ends by precision, the tab boundary, the
// order of each tab, the roll-up year, exact money text and the labels. `today` is always injected;
// nothing here reads a clock.
//
// EVERYTHING IS FABRICATED. Figures are small, and a dollar sign never sits before a digit in this
// file: expected screen text is built from `D` at run time (acceptance #17).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  compareUpcoming, dayLabel, defaultRollupYear, differenceOf, formatMoney, formatSigned, gapOf, normaliseEstimate,
  periodEndOf, periodLabel, periodStartOf, pickerOrder, rollupYearOf, sortForTab, spansTwoYears, subtractMoney, sumMoney, tripTab,
} from './trips';
import type { TripPrecision } from '@b8/contracts/trips';

const D = '$';
const trip = (id: number, precision: TripPrecision, start: string, end: string) => ({
  id, periodStart: periodStartOf(precision, start), periodEnd: periodEndOf(precision, end),
});

describe('period as days', () => {
  it('T1A-U1 (period ends): each precision starts on its first day and ends on its last, leap years honoured', () => {
    expect([periodStartOf('day', '2027-04-12'), periodEndOf('day', '2027-04-12')]).toEqual(['2027-04-12', '2027-04-12']);
    expect([periodStartOf('month', '2027-04'), periodEndOf('month', '2027-04')]).toEqual(['2027-04-01', '2027-04-30']);
    expect(periodEndOf('month', '2028-02')).toBe('2028-02-29');
    expect(periodEndOf('month', '2027-02')).toBe('2027-02-28');
    expect(periodEndOf('month', '2100-02')).toBe('2100-02-28');
    expect(periodEndOf('month', '2027-01')).toBe('2027-01-31');
    expect(periodEndOf('month', '2027-12')).toBe('2027-12-31');
    expect([periodStartOf('year', '2027'), periodEndOf('year', '2027')]).toEqual(['2027-01-01', '2027-12-31']);
    // A month start with a month end: the last day of the END month, not of the start.
    expect([periodStartOf('month', '2027-04'), periodEndOf('month', '2027-06')]).toEqual(['2027-04-01', '2027-06-30']);
  });
});

describe('tabs and order', () => {
  it('T1A-U2 (tab boundary): the last day of the period is Upcoming, the day after is Past', () => {
    const t = '2027-04-30';
    expect(tripTab(periodEndOf('day', '2027-04-30'), t)).toBe('upcoming');
    expect(tripTab(periodEndOf('day', '2027-04-29'), t)).toBe('past');
    expect(tripTab(periodEndOf('month', '2027-04'), t)).toBe('upcoming');
    expect(tripTab(periodEndOf('month', '2027-03'), t)).toBe('past');
    expect(tripTab(periodEndOf('year', '2027'), '2027-12-31')).toBe('upcoming');
    expect(tripTab(periodEndOf('year', '2027'), '2028-01-01')).toBe('past');
    const spring = periodEndOf('month', '2027-05');
    expect(tripTab(spring, '2027-05-31')).toBe('upcoming');
    expect(tripTab(spring, '2027-06-01')).toBe('past');
    // A year trip is not Past from 1 January of its own year (the end decides, not the start).
    expect(tripTab(periodEndOf('year', '2027'), '2027-01-02')).toBe('upcoming');
  });

  it('T1A-U3 (ordering): Upcoming by start, end, id ascending; Past by end, start, id descending', () => {
    const trips = [
      trip(5, 'day', '2027-03-10', '2027-03-12'),
      trip(3, 'month', '2027-01', '2027-01'),
      trip(4, 'year', '2027', '2027'),
      trip(9, 'day', '2027-02-01', '2027-02-03'),
      trip(8, 'day', '2027-02-01', '2027-02-03'),
      trip(7, 'day', '2027-02-01', '2027-02-03'),
      trip(6, 'day', '2027-02-01', '2027-02-02'),
    ];
    // Year 2027 and month 2027-01 both start on 1 January; the month ends first.
    expect(sortForTab('upcoming', trips).map((x) => x.id)).toEqual([3, 4, 6, 7, 8, 9, 5]);
    expect(sortForTab('past', trips).map((x) => x.id)).toEqual([4, 5, 9, 8, 7, 6, 3]);
    expect(compareUpcoming(trips[0], trips[0])).toBe(0);
    // The picker: Upcoming in Upcoming order first, then Past in Past order.
    const mixed = [trip(1, 'day', '2001-01-01', '2001-01-02'), trip(2, 'day', '2099-01-01', '2099-01-02'),
      trip(3, 'day', '2002-01-01', '2002-01-02'), trip(4, 'day', '2098-01-01', '2098-01-02')];
    expect(pickerOrder(mixed, '2050-01-01').map((x) => x.id)).toEqual([4, 2, 3, 1]);
  });
});

describe('the roll-up year', () => {
  it('T1A-U4 (roll-up year): a trip counts in its start year only; the default is next year on the injected calendar', () => {
    expect(rollupYearOf('2026-12', '2027-01')).toBe(2026);
    expect(rollupYearOf('2026-12', '2027-01')).not.toBe(2027);
    expect(rollupYearOf('2027', '2027')).toBe(2027);
    expect(rollupYearOf('2027-04-12', '2027-04-18')).toBe(2027);
    expect(rollupYearOf('2026-12-30', '2027-01-02')).toBe(2026);
    expect(defaultRollupYear('2026-12-31')).toBe(2027);
    expect(defaultRollupYear('2027-01-01')).toBe(2028);
    expect(spansTwoYears('2026-12', '2027-01')).toBe(true);
    expect(spansTwoYears('2027', '2027')).toBe(false);
  });
});

describe('money text', () => {
  it('T1A-U5 (money text): estimates normalise to two decimals and differences are exact decimal arithmetic', () => {
    expect(normaliseEstimate('1200.5')).toBe('1200.50');
    expect(normaliseEstimate('0')).toBe('0.00');
    expect(normaliseEstimate('7')).toBe('7.00');
    expect(differenceOf('0.10', '0.30')).toBe('-0.20');
    expect(subtractMoney('123456789012.34', '0.01')).toBe('123456789012.33');
    // Sixteen significant digits, which a double cannot hold: Number() and toFixed(2) give .97 here.
    expect(differenceOf('99999999999999.99', '0.01')).toBe('99999999999999.98');
    expect(differenceOf('100.00', '60.00')).toBe('40.00');
    expect(differenceOf('0.00', '-40.00')).toBe('40.00');
    expect(differenceOf('250.50', '300.50')).toBe('-50.00');
    expect(differenceOf('5.00', '5.00')).toBe('0.00');
    // 0.1 + 0.2 in a JS number is 0.30000000000000004; the exact sum is not.
    expect(sumMoney(['0.10', '0.20'])).toBe('0.30');
    expect(sumMoney([])).toBe('0.00');
    expect(sumMoney(['99999999999.99', '0.01'])).toBe('100000000000.00');
    // The screen text: cents always, a thousands separator, the sign in front of the dollar.
    // Comma-grouped expectations are joined at run time (SPEC.md A0.1), so no such literal is in the file.
    expect(formatMoney('1234.50')).toBe(`${D}${['1', '234.50'].join(',')}`);
    expect(formatMoney('0.00')).toBe(`${D}0.00`);
    expect(formatMoney('-40.00')).toBe(`−${D}40.00`);
    expect(formatMoney('123456789012.34')).toBe(`${D}${['123', '456', '789', '012.34'].join(',')}`);
    expect(formatSigned('40.00')).toBe(`+${D}40.00`);
    expect(formatSigned('-0.20')).toBe(`−${D}0.20`);
    expect(formatSigned('0.00')).toBe(`${D}0.00`);
  });

  it('T1A-U6 (gap): budget minus planned, and no budget is no gap', () => {
    expect(gapOf('900.00', '750.50')).toBe('149.50');
    expect(gapOf('500.00', '750.50')).toBe('-250.50');
    expect(gapOf('750.50', '750.50')).toBe('0.00');
    expect(gapOf(null, '750.50')).toBeNull();
    expect(gapOf(null, '0.00')).toBeNull();
  });
});

describe('labels', () => {
  it('T1A-U7 (labels): each precision as words, one unit and several, by string mapping alone', () => {
    expect(periodLabel('day', '2027-04-12', '2027-04-18')).toBe('Apr 12 – Apr 18, 2027');
    expect(periodLabel('day', '2027-04-12', '2027-04-12')).toBe('Apr 12, 2027');
    expect(periodLabel('day', '2026-12-28', '2027-01-03')).toBe('Dec 28, 2026 – Jan 3, 2027');
    expect(periodLabel('month', '2027-04', '2027-04')).toBe('April 2027');
    expect(periodLabel('month', '2027-04', '2027-06')).toBe('Apr – Jun 2027');
    expect(periodLabel('month', '2026-12', '2027-01')).toBe('Dec 2026 – Jan 2027');
    expect(periodLabel('year', '2027', '2027')).toBe('2027');
    expect(periodLabel('year', '2026', '2027')).toBe('2026 – 2027');
    // New Year's Day stays New Year's Day: no zone can move it to the 31st.
    expect(periodLabel('day', '2027-01-01', '2027-01-01')).toBe('Jan 1, 2027');
    expect(periodLabel('day', '2027-01-01', '2027-01-01')).not.toContain('Dec 31');
    expect(dayLabel('2027-01-01')).toBe('Jan 1, 2027');
    // No Date parse and no clock anywhere in the module: the labels are string mapping.
    const source = readFileSync(fileURLToPath(new URL('./trips.ts', import.meta.url)), 'utf8').replace(/\/\/[^\n]*/g, '');
    expect(source).not.toMatch(/\bDate\s*[.(]|new Date|Date\.now/);
  });
});
