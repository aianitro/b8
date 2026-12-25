// MR1 — the pure rules of the "Refinance rates" dialog (MR1-D1 to D4): which rows are readings, when a
// series is stale, what a range shows, and how the axes are fitted. Every rate and date is fabricated
// and deliberately implausible.

import { describe, expect, it } from 'vitest';
import type { MortgageSeries, MortgageSeriesId } from '@b8/contracts/mortgageRates';
import {
  dateTicks, parseObservations, rateTicks, ratesChartView, staleDaysOf, type RatesChartView,
} from './mortgageRates';

const body = (rows: unknown[], count: unknown = rows.length) => ({ count, observations: rows });
const obs = (date: unknown, value: unknown) => ({ date, value });
const pointsOf = (rows: unknown[]) => {
  const parsed = parseObservations(body(rows));
  return parsed.ok ? parsed.points.map((p) => `${p.date}=${p.rate}`) : parsed.reason;
};

const ok = (id: MortgageSeriesId, points: [string, string][]): MortgageSeries => ({
  id, status: 'ok', points: points.map(([date, rate]) => ({ date, rate })), lastDate: points[points.length - 1][0], staleDays: null,
});
const down = (id: MortgageSeriesId): MortgageSeries => ({ id, status: 'unavailable', reason: 'network' });
const view = (series: MortgageSeries[], range: '1y' | '5y' | 'all'): RatesChartView => {
  const v = ratesChartView(series, range);
  if (v === null) throw new Error('expected a view');
  return v;
};
const dates = (v: RatesChartView) => v.rows.map((r) => r.date);

describe('mortgage rate rules', () => {
  it('MR1-D1: only a real date with a positive decimal string is a reading; everything else is absent, never 0', () => {
    const good = obs('2001-06-08', '11.111');
    for (const value of ['.', '', 'abc', '1e1', '-1', '0', '0.000', '100', ' 11.111', '11.111 ', '11abc', '11.', '.5', 11.111, null, undefined, ['11.111']]) {
      expect(pointsOf([obs('2001-06-07', value), good]), JSON.stringify(value)).toEqual(['2001-06-08=11.111']);
    }
    for (const date of ['2001-02-30', '2001-13-01', '2001-6-7', '2001-06-07T00:00', '', 20010607, null, undefined]) {
      expect(pointsOf([obs(date, '12.222'), good]), JSON.stringify(date)).toEqual(['2001-06-08=11.111']);
    }
    expect(pointsOf([null, 'x', 7, [], {}, good])).toEqual(['2001-06-08=11.111']);
    // The published string survives as it is, trailing zeros included.
    expect(pointsOf([obs('2001-06-08', '11.10')])).toEqual(['2001-06-08=11.10']);
    // A usable row beside an unusable one for the same date is still that date's reading.
    expect(pointsOf([obs('2001-06-08', '.'), good])).toEqual(['2001-06-08=11.111']);
  });

  it('MR1-D1: points come out by date whatever order they came in, and conflicting values for a date drop it in either order', () => {
    const rows = [obs('2001-06-08', '13.333'), obs('2001-06-04', '12.222'), obs('2000-12-31', '11.111')];
    const sorted = ['2000-12-31=11.111', '2001-06-04=12.222', '2001-06-08=13.333'];
    expect(pointsOf(rows)).toEqual(sorted);
    expect(pointsOf([...rows].reverse())).toEqual(sorted);

    const conflict = [obs('2001-06-06', '14.444'), obs('2001-06-06', '15.555')];
    expect(pointsOf([...rows, ...conflict])).toEqual(sorted);
    expect(pointsOf([...conflict.reverse(), ...rows])).toEqual(sorted);
    // A third row repeating one of the two does not bring the date back.
    expect(pointsOf([obs('2001-06-06', '14.444'), obs('2001-06-06', '15.555'), obs('2001-06-06', '15.555'), ...rows])).toEqual(sorted);
    expect(pointsOf([obs('2001-06-06', '14.444'), obs('2001-06-06', '14.444')])).toEqual(['2001-06-06=14.444']);
  });

  it('MR1-D1: the body shape and the raw row count are judged before any row', () => {
    const rows = [obs('2001-06-08', '11.111'), obs('2001-06-07', '.')];
    for (const bad of [null, 'x', 7, [], {}, { count: 1 }, { count: 0, observations: {} }, body(rows, '2'), body(rows, 2.5), body([], -1), body(rows, null), body(rows, 1)]) {
      expect(parseObservations(bad), JSON.stringify(bad)).toEqual({ ok: false, reason: 'bad_response' });
    }
    expect(parseObservations(body(rows, 3))).toEqual({ ok: false, reason: 'truncated' });
    // Two raw rows and a count of two is whole, although one of them is not a reading.
    expect(parseObservations(body(rows, 2))).toEqual({ ok: true, points: [{ date: '2001-06-08', rate: '11.111' }] });
    expect(pointsOf([])).toBe('no_data');
    expect(pointsOf([obs('2001-06-08', '.')])).toBe('no_data');
  });

  it('MR1-D2: daily is stale from 8 days, weekly from 11, a future date never, and the age crosses months and years', () => {
    expect(staleDaysOf('OBMMIC30YF', '2001-06-01', '2001-06-08')).toBeNull();
    expect(staleDaysOf('OBMMIC30YF', '2001-06-01', '2001-06-09')).toBe(8);
    expect(staleDaysOf('MORTGAGE30US', '2001-06-01', '2001-06-11')).toBeNull();
    expect(staleDaysOf('MORTGAGE30US', '2001-06-01', '2001-06-12')).toBe(11);
    for (const id of ['OBMMIC30YF', 'MORTGAGE30US'] as const) {
      expect(staleDaysOf(id, '2001-06-01', '2001-06-01')).toBeNull();
      expect(staleDaysOf(id, '2001-06-01', '2001-05-01')).toBeNull();
      expect(staleDaysOf(id, '2000-02-20', '2000-03-10')).toBe(19); // over a 29 February
      expect(staleDaysOf(id, '2000-12-25', '2001-01-14')).toBe(20); // over a year end
      expect(staleDaysOf(id, '2001-03-25', '2001-04-10')).toBe(16); // over a clock change
      expect(staleDaysOf(id, '2000-06-01', '2001-06-01')).toBe(365);
    }
  });

  it('MR1-D3: a range keeps its boundary date and drops the day before', () => {
    const series = [ok('OBMMIC30YF', [
      ['1990-01-04', '33.000'], ['1996-06-14', '19.000'], ['1996-06-15', '18.000'], ['2000-06-14', '14.000'], ['2000-06-15', '11.000'], ['2001-06-15', '12.000'],
    ]), down('MORTGAGE30US')];
    expect(dates(view(series, '1y'))).toEqual(['2000-06-15', '2001-06-15']);
    expect(dates(view(series, '5y'))).toEqual(['1996-06-15', '2000-06-14', '2000-06-15', '2001-06-15']);
    expect(dates(view(series, 'all'))).toHaveLength(6);
  });

  it('MR1-D3: a 29 February anchor starts its window on 28 February', () => {
    const series = [ok('OBMMIC30YF', [
      ['1995-02-27', '11.000'], ['1995-02-28', '11.100'], ['1999-02-27', '11.200'], ['1999-02-28', '11.300'], ['2000-02-29', '11.400'],
    ]), down('MORTGAGE30US')];
    expect(dates(view(series, '1y'))).toEqual(['1999-02-28', '2000-02-29']);
    expect(dates(view(series, '5y'))[0]).toBe('1995-02-28');
  });

  it('MR1-D3: the window ends at the newest reading of either available series, and an unavailable one does not count', () => {
    const old = ok('OBMMIC30YF', [['1994-03-01', '11.111'], ['1995-03-01', '12.222']]);
    const newer = ok('MORTGAGE30US', [['1995-06-01', '13.333'], ['1996-02-01', '14.444']]);
    expect(dates(view([old, newer], '1y'))).toEqual(['1995-03-01', '1995-06-01', '1996-02-01']);
    // Long out of date, and still a full last year rather than an empty plot.
    expect(dates(view([old, down('MORTGAGE30US')], '1y'))).toEqual(['1994-03-01', '1995-03-01']);
    expect(ratesChartView([down('OBMMIC30YF'), down('MORTGAGE30US')], 'all')).toBeNull();
  });

  it('MR1-D3: one row per date, each series only where it published, with the published text', () => {
    const v = view([ok('OBMMIC30YF', [['2001-06-06', '11.110'], ['2001-06-07', '11.222'], ['2001-06-08', '11.333']]), ok('MORTGAGE30US', [['2001-06-07', '12.50'], ['2001-06-09', '12.60']])], '1y');
    expect(v.rows).toStrictEqual([
      { x: Date.UTC(2001, 5, 6), date: '2001-06-06', daily: { y: 11.11, text: '11.110' } },
      { x: Date.UTC(2001, 5, 7), date: '2001-06-07', daily: { y: 11.222, text: '11.222' }, weekly: { y: 12.5, text: '12.50' } },
      { x: Date.UTC(2001, 5, 8), date: '2001-06-08', daily: { y: 11.333, text: '11.333' } },
      { x: Date.UTC(2001, 5, 9), date: '2001-06-09', weekly: { y: 12.6, text: '12.60' } },
    ]);
  });

  it('MR1-D4: the axes fit the window, are never flat, never below zero and never of zero width', () => {
    const flat = view([ok('OBMMIC30YF', [['2001-06-07', '12.000'], ['2001-06-08', '12.000']]), down('MORTGAGE30US')], '1y');
    expect(flat.yDomain).toEqual([11.75, 12.25]);
    expect(flat.xDomain).toEqual([Date.UTC(2001, 5, 7), Date.UTC(2001, 5, 8)]);

    const high = view([ok('OBMMIC30YF', [['2001-06-07', '20.000'], ['2001-06-08', '30.000']]), down('MORTGAGE30US')], '1y');
    expect(high.yDomain).toEqual([19, 31]);
    const low = view([ok('OBMMIC30YF', [['2001-06-07', '0.100'], ['2001-06-08', '0.200']]), down('MORTGAGE30US')], '1y');
    expect(low.yDomain[0]).toBe(0);
    // A value outside the window does not stretch its axis.
    const spike = view([ok('OBMMIC30YF', [['1990-01-01', '90.000'], ['2001-06-07', '20.000'], ['2001-06-08', '30.000']]), down('MORTGAGE30US')], '1y');
    expect(spike.yDomain).toEqual([19, 31]);

    const single = view([ok('OBMMIC30YF', [['2001-06-08', '12.000']]), ok('MORTGAGE30US', [['2001-06-08', '13.000']])], 'all');
    expect(single.rows).toHaveLength(1);
    expect(single.xDomain[0]).toBeLessThan(single.rows[0].x);
    expect(single.xDomain[1]).toBeGreaterThan(single.rows[0].x);
  });

  it('MR1-D4: ticks sit on round values inside the domain, with no label twice and no float tail', () => {
    const labels = (ticks: { label: string }[]) => ticks.map((t) => t.label);
    const x = (from: string, to: string): [number, number] => [Date.parse(from), Date.parse(to)];
    expect(labels(dateTicks(x('2000-06-15', '2001-06-15')))).toEqual(['Jul 2000', 'Sep 2000', 'Nov 2000', 'Jan 2001', 'Mar 2001', 'May 2001']);
    expect(labels(dateTicks(x('1996-06-15', '2001-06-15')))).toEqual(['1997', '1998', '1999', '2000', '2001']);
    expect(labels(dateTicks(x('1971-04-02', '2001-06-15')))).toEqual(['1980', '1990', '2000']);
    expect(labels(dateTicks(x('2001-06-07', '2001-06-09')))).toEqual(['Jun 7, 2001', 'Jun 9, 2001']);
    expect(dateTicks(x('1996-06-15', '2001-06-15'))[0].value).toBe(Date.UTC(1997, 0, 1));

    expect(labels(rateTicks([11.75, 12.25]))).toEqual(['11.8%', '11.9%', '12%', '12.1%', '12.2%']);
    expect(labels(rateTicks([10.7, 14.3]))).toEqual(['11%', '12%', '13%', '14%']);
    expect(labels(rateTicks([0, 0.5]))).toEqual(['0%', '0.1%', '0.2%', '0.3%', '0.4%', '0.5%']);
    for (const domain of [[8.8, 35.2], [0, 99], [11.07, 13.95]] as [number, number][]) {
      const ticks = rateTicks(domain);
      expect(ticks.length).toBeGreaterThanOrEqual(3);
      expect(new Set(labels(ticks)).size).toBe(ticks.length);
      for (const t of ticks) expect(t.value >= domain[0] && t.value <= domain[1]).toBe(true);
    }
  });
});
