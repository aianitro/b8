// MR1 contract tests. Every rate and date here is fabricated and deliberately implausible.

import { describe, expect, it } from 'vitest';
import {
  MortgageRatesResponseSchema,
  MortgageRatesSchema,
  MortgageSeriesReasonSchema,
} from './mortgageRates';

const POINTS = [
  { date: '1996-02-29', rate: '11.111' },
  { date: '2001-06-08', rate: '12.222' },
];

const okSeries = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  status: 'ok',
  points: POINTS,
  lastDate: '2001-06-08',
  staleDays: null,
  ...over,
});

const downSeries = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  status: 'unavailable',
  reason: 'network',
  ...over,
});

const daily = (over: Record<string, unknown> = {}) => okSeries('OBMMIC30YF', over);
const weekly = (over: Record<string, unknown> = {}) => okSeries('MORTGAGE30US', over);
const loaded = (...series: unknown[]) => ({ state: 'loaded', series });
const accepts = (value: unknown) => MortgageRatesSchema.safeParse(value).success;
const withPoints = (points: unknown[], lastDate = '2001-06-08') => loaded(daily({ points, lastDate }), weekly());

describe('mortgage rates contract', () => {
  it('MR1-C1 accepts loaded values in every availability mix, and not_configured', () => {
    expect(accepts(loaded(daily(), weekly({ staleDays: 25 })))).toBe(true);
    expect(accepts(loaded(downSeries('OBMMIC30YF'), weekly()))).toBe(true);
    expect(accepts(loaded(daily(), downSeries('MORTGAGE30US')))).toBe(true);
    expect(accepts(loaded(downSeries('OBMMIC30YF'), downSeries('MORTGAGE30US')))).toBe(true);
    expect(accepts({ state: 'not_configured' })).toBe(true);
    for (const reason of MortgageSeriesReasonSchema.options) {
      expect(accepts(loaded(downSeries('OBMMIC30YF', { reason }), weekly()))).toBe(true);
    }
    const envelope = { success: true, data: { state: 'not_configured' } };
    expect(MortgageRatesResponseSchema.safeParse(envelope).success).toBe(true);
  });

  it('MR1-C2 refuses extra keys at every level', () => {
    expect(accepts({ state: 'not_configured', series: [] })).toBe(false);
    expect(accepts({ ...loaded(daily(), weekly()), url: 'x' })).toBe(false);
    expect(accepts(loaded(daily({ message: 'x' }), weekly()))).toBe(false);
    expect(accepts(loaded(daily({ reason: 'network' }), weekly()))).toBe(false);
    for (const extra of [{ message: 'x' }, { url: 'x' }, { apiKey: 'x' }, { points: POINTS }]) {
      expect(accepts(loaded(downSeries('OBMMIC30YF', extra), weekly()))).toBe(false);
      expect(accepts(loaded(daily(), downSeries('MORTGAGE30US', extra)))).toBe(false);
    }
    expect(accepts(withPoints([{ date: '2001-06-08', rate: '11.111', realtime_start: '2001-06-08' }]))).toBe(false);
    const envelope = { success: true, data: { state: 'not_configured' }, url: 'x' };
    expect(MortgageRatesResponseSchema.safeParse(envelope).success).toBe(false);
  });

  it('MR1-C3 refuses a wrong pair, an unknown reason and inconsistent points', () => {
    expect(accepts(loaded(daily()))).toBe(false);
    expect(accepts(loaded(daily(), weekly(), weekly()))).toBe(false);
    expect(accepts(loaded(weekly(), daily()))).toBe(false);
    expect(accepts(loaded(daily(), daily()))).toBe(false);
    expect(accepts(loaded(downSeries('OBMMIC30YF', { reason: 'other' }), weekly()))).toBe(false);
    expect(accepts(withPoints([]))).toBe(false);
    expect(accepts(withPoints([...POINTS].reverse(), '1996-02-29'))).toBe(false);
    expect(accepts(withPoints([POINTS[1], POINTS[1]]))).toBe(false);
    expect(accepts(loaded(daily({ lastDate: '1996-02-29' }), weekly()))).toBe(false);
    for (const staleDays of [0, -1, 1.5]) {
      expect(accepts(loaded(daily({ staleDays }), weekly()))).toBe(false);
    }
  });

  it('MR1-C3 bounds the number of points at 100000', () => {
    // Distinct ascending days, built by arithmetic: 28 days a month, so every one of them exists.
    const many = Array.from({ length: 100_001 }, (_, i) => {
      const year = 1000 + Math.floor(i / 336);
      const month = String(Math.floor((i % 336) / 28) + 1).padStart(2, '0');
      const day = String((i % 28) + 1).padStart(2, '0');
      return { date: `${year}-${month}-${day}`, rate: '11.111' };
    });
    const atCap = many.slice(0, 100_000);
    expect(accepts(withPoints(atCap, atCap[atCap.length - 1]?.date))).toBe(true);
    expect(accepts(withPoints(many, many[many.length - 1]?.date))).toBe(false);
  });

  it('MR1-C4 refuses values that are not a published positive percent, and impossible dates', () => {
    const rate = (value: unknown) => accepts(withPoints([{ date: '2001-06-08', rate: value }]));
    for (const good of ['11.111', '33.000', '7', '0.000001']) expect(rate(good)).toBe(true);
    for (const bad of ['.', '', '0', '00.000', '-1', '1e1', '100', ' 11.111', '11.111\n', '11.1111111', 11.111]) {
      expect(rate(bad)).toBe(false);
    }
    for (const date of ['2001-02-30', '1900-02-29', '2001-13-01', '2001-06-00', '2001-6-8']) {
      expect(accepts(withPoints([{ date, rate: '11.111' }], date))).toBe(false);
    }
  });
});
