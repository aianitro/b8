// P8-42i15 — the pure rules of the balance history dialog (T42i15-U1 to U5): the source words, the
// exact change between two readings, the charted set and its note, the table's order, and large and
// zero balances. No database and no clock.
//
// EVERYTHING IS FABRICATED: dates in 2001, whole balances below 100 and cash below ten (plus one
// twenty-digit count built from a digit pattern, to prove no digit is lost). A dollar figure is never
// written as a literal here: the expected text is built from `CASH`, the dollar sign, so this file holds
// no money-looking string (acceptance #14).

import { describe, expect, it } from 'vitest';
import type { LoyaltyObservationHistoryReading } from '@b8/contracts/loyalty';
import { changeText, dayValue, historyView, sourceLabel, tickLabel } from './loyaltyHistory';

const CASH = '$';
type R = LoyaltyObservationHistoryReading;
const r = (asOf: string, balance: string, unit: R['unit'] = 'points', source: R['source'] = 'typed'): R => ({ asOf, balance, unit, source });

describe('the balance history rules (P8-42i15)', () => {
  it('T42i15-U1 (labels): the four sources have their words, anything else is Other', () => {
    expect(sourceLabel('email')).toBe('Email');
    expect(sourceLabel('typed')).toBe('Manual');
    expect(sourceLabel('screenshot')).toBe('Screenshot');
    expect(sourceLabel('import')).toBe('Import');
    for (const odd of ['ocr', '', 'Typed', 'constructor', 'toString', '__proto__']) expect(sourceLabel(odd), odd).toBe('Other');
    // The table carries the word for every row.
    const view = historyView([r('2001-01-01', '4', 'points', 'email'), r('2001-01-02', '5', 'points', 'typed'),
      r('2001-01-03', '6', 'points', 'screenshot'), r('2001-01-04', '7', 'points', 'import')]);
    expect(view.rows.map((x) => x.source)).toEqual(['Import', 'Screenshot', 'Manual', 'Email']);
    expect(view.chart!.points.map((p) => p.source)).toEqual(['Email', 'Manual', 'Screenshot', 'Import']);
  });

  it('T42i15-U2 (change): exact, signed current minus previous, unsigned zero, and a dash with no same-unit predecessor', () => {
    expect(changeText(r('2001-01-02', '44'), r('2001-01-01', '4'))).toBe('+40 points');
    expect(changeText(r('2001-01-02', '4'), r('2001-01-01', '44'))).toBe('-40 points');
    expect(changeText(r('2001-01-02', '7', 'nights'), r('2001-01-01', '7', 'nights'))).toBe('0 nights');
    expect(changeText(r('2001-01-02', '9', 'miles'), r('2001-01-01', '10', 'miles'))).toBe('-1 miles');
    // Cash: two decimals, exact to the cent, never a binary-float artefact.
    expect(changeText(r('2001-01-02', '2.50', 'usd'), r('2001-01-01', '1.00', 'usd'))).toBe(`+${CASH}1.50`);
    expect(changeText(r('2001-01-02', '0.30', 'usd'), r('2001-01-01', '0.10', 'usd'))).toBe(`+${CASH}0.20`);
    expect(changeText(r('2001-01-02', '0.10', 'usd'), r('2001-01-01', '0.30', 'usd'))).toBe(`-${CASH}0.20`);
    expect(changeText(r('2001-01-02', '4.00', 'usd'), r('2001-01-01', '4.00', 'usd'))).toBe(`${CASH}0.00`);
    expect(changeText(r('2001-01-02', '9.05', 'usd'), r('2001-01-01', '0.50', 'usd'))).toBe(`+${CASH}8.55`);
    // No predecessor, or one in another unit: a dash, never a zero and never a cross-unit difference.
    expect(changeText(r('2001-01-01', '4'), null)).toBe('—');
    expect(changeText(r('2001-01-02', '44', 'points'), r('2001-01-01', '4', 'miles'))).toBe('—');
    // In a whole history, the change is against the IMMEDIATE predecessor, not the nearest same-unit one.
    const view = historyView([r('2001-01-01', '10', 'points'), r('2001-01-02', '20', 'miles'), r('2001-01-03', '30', 'points')]);
    expect(view.rows.map((x) => x.change)).toEqual(['—', '—', '—']);
  });

  it('T42i15-U3 (chart set): only the current unit is charted, and the note says so only when another unit exists', () => {
    const mixed = historyView([r('2001-01-01', '10', 'miles'), r('2001-01-05', '20', 'miles'), r('2001-02-01', '30', 'points')]);
    expect(mixed.chart!.unit).toBe('points');
    expect(mixed.chart!.points.map((p) => [p.asOf, p.balance])).toEqual([['2001-02-01', '30 points']]);
    expect(mixed.note).toBe('Earlier readings in miles are listed below, not charted.');
    expect(mixed.rows).toHaveLength(3);
    // The reverse: miles current, points earlier.
    const back = historyView([r('2001-01-01', '10', 'points'), r('2001-01-02', '20', 'miles'), r('2001-01-03', '25', 'miles')]);
    expect(back.chart!.points.map((p) => p.y)).toEqual([20, 25]);
    expect(back.note).toBe('Earlier readings in points are listed below, not charted.');
    // Two other units are both named.
    expect(historyView([r('2001-01-01', '1.00', 'usd'), r('2001-01-02', '3', 'nights'), r('2001-01-03', '5')]).note)
      .toBe('Earlier readings in dollars and nights are listed below, not charted.');
    // One unit: no note, every reading charted, placed in time (x proportional to the calendar day).
    const one = historyView([r('2001-01-01', '10'), r('2001-01-02', '12'), r('2001-04-02', '15')]);
    expect(one.note).toBeNull();
    expect(one.chart!.points).toHaveLength(3);
    const [a, b, c] = one.chart!.points.map((p) => p.x);
    expect((c - b) / (b - a)).toBe(90);
    expect(dayValue('2001-01-02') - dayValue('2001-01-01')).toBe(86_400_000);
    // Ticks in UTC, whatever the device's zone.
    expect(tickLabel(dayValue('2001-03-01'), false)).toBe('Mar 1');
    expect(tickLabel(dayValue('2001-03-01'), true)).toBe('Mar 1, 2001');
    // Domains are never zero-width: one reading, and two readings on one date with equal balances.
    for (const view of [historyView([r('2001-01-01', '7')]), historyView([r('2001-01-01', '7'), r('2001-01-01', '7')])]) {
      const ch = view.chart!;
      expect(ch.xDomain[1] - ch.xDomain[0]).toBeGreaterThan(0);
      expect(ch.yDomain[1] - ch.yDomain[0]).toBeGreaterThan(0);
      expect(ch.yDomain[0]).toBeLessThan(7);
      expect(ch.yDomain[1]).toBeGreaterThan(7);
    }
    // Both readings on one date stay two points, each reachable (REVIEW-1 INC-3): the later one is
    // plotted a small step to the right, in payload order, while both keep their own date.
    const twin = historyView([r('2001-01-01', '7'), r('2001-01-01', '9')]).chart!.points;
    expect(twin).toHaveLength(2);
    expect(twin.map((p) => p.asOf)).toEqual(['2001-01-01', '2001-01-01']);
    expect(twin[1].x).toBeGreaterThan(twin[0].x);
    expect(twin[0].x).toBe(dayValue('2001-01-01'));
    const spread = historyView([r('2001-01-01', '1'), r('2001-04-15', '2'), r('2001-04-15', '3'), r('2001-04-15', '4'), r('2001-12-31', '5')]).chart!.points;
    const [, s1, s2, s3, last] = spread.map((p) => p.x);
    expect(s1).toBe(dayValue('2001-04-15'));
    expect(s2 - s1).toBeGreaterThan(0);
    expect(s3 - s2).toBe(s2 - s1);
    expect(s3 - s1).toBeLessThan(86_400_000 * 12); // a few pixels, never past the next real date
    expect(last).toBe(dayValue('2001-12-31'));
    // No readings: no chart, no note, no rows.
    expect(historyView([])).toEqual({ chart: null, note: null, rows: [] });
  });

  it('T42i15-U4 (table order): newest first is the exact reverse of the payload, same-day pairs included', () => {
    const payload = [r('2001-01-01', '1'), r('2001-01-03', '2', 'points', 'email'), r('2001-01-03', '3', 'points', 'screenshot'), r('2001-01-09', '4')];
    const view = historyView(payload);
    expect(view.rows.map((x) => [x.asOf, x.balance, x.source])).toEqual([
      ['2001-01-09', '4 points', 'Manual'],
      ['2001-01-03', '3 points', 'Screenshot'],
      ['2001-01-03', '2 points', 'Email'],
      ['2001-01-01', '1 points', 'Manual'],
    ]);
    expect(view.rows.map((x) => x.change)).toEqual(['+1 points', '+1 points', '+1 points', '—']);
    // The chart keeps the payload's order.
    expect(view.chart!.points.map((p) => p.balance)).toEqual(['1 points', '2 points', '3 points', '4 points']);
  });

  it('T42i15-U5 (large and zero values): twenty digits survive the change and the display; zero is a reading', () => {
    const big = '9'.repeat(20);
    const bigPlus = '1' + '0'.repeat(20);
    const view = historyView([r('2001-01-01', big), r('2001-01-02', bigPlus)]);
    const digits = (s: string) => s.replace(/[^0-9]/g, '');
    expect(digits(view.rows[0].balance)).toBe(bigPlus);
    expect(digits(view.rows[1].balance)).toBe(big);
    expect(view.rows[0].change).toBe('+1 points');
    expect(changeText(r('2001-01-02', '1' + '2'.repeat(19)), r('2001-01-01', '1')).replace(/[^0-9]/g, '')).toBe('1' + '2'.repeat(18) + '1');
    for (const row of view.rows) expect(row.balance + row.change).not.toMatch(/e\+|Infinity|NaN/);
    // Zero is listed and plotted, never dropped and never a dash.
    const zero = historyView([r('2001-01-01', '0'), r('2001-01-02', '4'), r('2001-01-03', '0')]);
    expect(zero.rows.map((x) => x.balance)).toEqual(['0 points', '4 points', '0 points']);
    expect(zero.rows.map((x) => x.change)).toEqual(['-4 points', '+4 points', '—']);
    expect(zero.chart!.points.map((p) => p.y)).toEqual([0, 4, 0]);
    expect(zero.chart!.yDomain[0]).toBe(0);
    const cash = historyView([r('2001-01-01', '0.00', 'usd')]);
    expect(cash.rows).toEqual([{ asOf: '2001-01-01', balance: `${CASH}0.00`, source: 'Manual', change: '—' }]);
    expect(cash.chart!.points).toHaveLength(1);
  });
});
