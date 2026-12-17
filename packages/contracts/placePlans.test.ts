// PL2 contract tests, cases PL2-C1 to PL2-C8 (plan/tasks/PL2-places-plans/SPEC.md). Pure: no database, no
// network, and no clock. Every `today` below is a literal string.

import { describe, expect, it } from 'vitest';
import {
  PLACE_PLAN_MAX_MEMBERS,
  PlanCreateResponseSchema,
  PlanDateSchema,
  PlanDeleteResponseSchema,
  PlanIdSchema,
  PlanMemberIdsSchema,
  PlanSchema,
  PlanVisitedResponseSchema,
  PlanWriteRequestSchema,
  PlansResponseSchema,
  comparePlans,
  formatPlanDate,
  parsePlanDate,
  planDateProblem,
  planIsPast,
  planStart,
  planYear,
  yearForMarkedVisit,
} from './placePlans';
import type { PlacePlan } from './placePlans';
import * as barrel from './index';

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

describe('PL2-C2 not-past, day', () => {
  const today = '2027-03-12';
  it('today and later are fine, earlier is a problem', () => {
    expect(planDateProblem('2027-03-12', today)).toBeNull();
    expect(planDateProblem('2027-03-13', today)).toBeNull();
    expect(planDateProblem('2027-03-11', today)).toEqual(expect.any(String));
    expect(planDateProblem('2026-12-31', today)).toEqual(expect.any(String));
  });
  it('has no off-by-one across a month end', () => {
    expect(planDateProblem('2027-02-28', '2027-03-01')).toEqual(expect.any(String));
    expect(planDateProblem('2027-03-01', '2027-03-01')).toBeNull();
    expect(planDateProblem('2027-02-28', '2027-02-28')).toBeNull();
    expect(planDateProblem('2027-03-01', '2027-02-28')).toBeNull();
  });
  it('has no off-by-one across a year end', () => {
    expect(planDateProblem('2026-12-31', '2027-01-01')).toEqual(expect.any(String));
    expect(planDateProblem('2027-01-01', '2027-01-01')).toBeNull();
    expect(planDateProblem('2027-01-01', '2026-12-31')).toBeNull();
  });
});

describe('PL2-C3 not-past, month', () => {
  it('the current month is fine and an earlier month is a problem', () => {
    const today = '2027-03-12';
    expect(planDateProblem('2027-03', today)).toBeNull();
    expect(planDateProblem('2027-04', today)).toBeNull();
    expect(planDateProblem('2027-02', today)).toEqual(expect.any(String));
    expect(planDateProblem('2026-12', today)).toEqual(expect.any(String));
  });
  it('the day of the month never makes the current month past', () => {
    expect(planDateProblem('2027-03', '2027-03-31')).toBeNull();
    expect(planDateProblem('2027-03', '2027-03-01')).toBeNull();
    expect(planDateProblem('2027-03', '2027-03-15')).toBeNull();
  });
  it('year boundary', () => {
    expect(planDateProblem('2028-01', '2027-12-31')).toBeNull();
    expect(planDateProblem('2027-12', '2027-12-31')).toBeNull();
    expect(planDateProblem('2027-11', '2027-12-31')).toEqual(expect.any(String));
    expect(planDateProblem('2026-12', '2027-01-01')).toEqual(expect.any(String));
  });
});

describe('PL2-C4 malformed input to the problem function', () => {
  it('a malformed date is a malformed problem, not a past one', () => {
    const problem = planDateProblem('2027-02-29', '2027-03-12');
    expect(problem).toEqual(expect.any(String));
    expect(problem).toContain('YYYY-MM');
    expect(problem).not.toContain('past');
    expect(planDateProblem('2027-03-12T00:00', '2027-03-12')).toContain('YYYY-MM');
    expect(planDateProblem('', '2027-03-12')).toContain('YYYY-MM');
  });
  it('a past date says so', () => {
    expect(planDateProblem('2027-03-11', '2027-03-12')).toContain('past');
  });
  it('a malformed today throws RangeError', () => {
    for (const today of ['2027-03', '', '2027-3-5', '2027-02-29', '2027-03-12T00:00']) {
      expect(() => planDateProblem('2027-03-12', today), today).toThrow(RangeError);
    }
  });
});

describe('PL2-C5 past, P6', () => {
  const today = '2027-03-12';
  it('a day plan is past only before today', () => {
    expect(planIsPast('2027-03-11', today)).toBe(true);
    expect(planIsPast('2027-03-12', today)).toBe(false);
    expect(planIsPast('2027-03-13', today)).toBe(false);
    expect(planIsPast('2027-03-02', today)).toBe(true);
  });
  it('a month plan is past only before the current month', () => {
    expect(planIsPast('2027-02', today)).toBe(true);
    expect(planIsPast('2027-03', today)).toBe(false);
    expect(planIsPast('2027-04', today)).toBe(false);
    expect(planIsPast('2027-03', '2027-03-01')).toBe(false);
    expect(planIsPast('2027-03', '2027-03-31')).toBe(false);
    expect(planIsPast('2026-12', '2027-01-01')).toBe(true);
  });
  it('malformed input throws RangeError', () => {
    expect(() => planIsPast('2027-02-29', today)).toThrow(RangeError);
    expect(() => planIsPast('2027-03-12', '2027-03')).toThrow(RangeError);
    expect(() => planIsPast('', today)).toThrow(RangeError);
  });
  it('planIsPast and planDateProblem agree on 60 sample dates against 5 values of today', () => {
    const days = [
      '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-02-27', '2027-02-28', '2027-03-01',
      '2027-03-02', '2027-03-10', '2027-03-11', '2027-03-12', '2027-03-13', '2027-03-14', '2027-03-30',
      '2027-03-31', '2027-04-01', '2027-04-02', '2027-05-15', '2027-06-30', '2027-07-01', '2027-11-30',
      '2027-12-01', '2027-12-30', '2027-12-31', '2028-01-01', '2028-01-02', '2028-02-28', '2028-02-29',
      '2028-03-01', '2100-12-31',
    ];
    const months = [
      '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06', '2027-07',
      '2027-08', '2027-09', '2027-10', '2027-11', '2027-12', '2028-01', '2028-02', '2028-03', '2028-04',
      '2028-05', '2028-06', '2028-12', '2029-01', '2030-01', '2026-01', '2025-12', '2025-01', '2024-03',
      '2100-12', '1900-01', '2100-01',
    ];
    const todays = ['2027-03-12', '2027-03-01', '2027-03-31', '2027-01-01', '2027-12-31'];
    const dates = [...days, ...months];
    expect(dates).toHaveLength(60);
    expect(new Set(dates).size).toBe(60);
    let pairs = 0;
    for (const t of todays) {
      for (const d of dates) {
        expect(parsePlanDate(d), d).not.toBeNull();
        expect(planIsPast(d, t), `${d} vs ${t}`).toBe(planDateProblem(d, t) !== null);
        pairs += 1;
      }
    }
    expect(pairs).toBe(300);
  });
});

describe('PL2-C6 format and key', () => {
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
  it('planStart and planYear', () => {
    expect(planStart('2027-03')).toBe('2027-03-01');
    expect(planStart('2027-03-12')).toBe('2027-03-12');
    expect(planYear('2027-03')).toBe(2027);
    expect(planYear('2027-12-31')).toBe(2027);
    expect(planYear('1900-01')).toBe(1900);
  });
  it('malformed input throws RangeError', () => {
    for (const bad of ['2027-02-29', '2027-13', '', '2027', ' 2027-03']) {
      expect(() => formatPlanDate(bad), bad).toThrow(RangeError);
      expect(() => planStart(bad), bad).toThrow(RangeError);
      expect(() => planYear(bad), bad).toThrow(RangeError);
    }
  });
});

describe('PL2-C7 order and marked-visit year', () => {
  type Fixture = Pick<PlacePlan, 'id' | 'kind' | 'code' | 'date'>;
  const a: Fixture = { id: 1, kind: 'country', code: 'FR', date: '2027-03-01' };
  const b: Fixture = { id: 2, kind: 'country', code: 'FR', date: '2027-03' };
  const c: Fixture = { id: 3, kind: 'state', code: 'CA', date: '2027-03-01' };
  const d: Fixture = { id: 4, kind: 'park', code: 'yose', date: '2027-03-01' };
  const e: Fixture = { id: 5, kind: 'country', code: 'DC', date: '2027-03-02' };
  const f: Fixture = { id: 6, kind: 'country', code: 'De', date: '2027-03-02' };
  const g: Fixture = { id: 7, kind: 'country', code: 'DC', date: '2027-03-02' };
  const h: Fixture = { id: 8, kind: 'country', code: 'AU', date: '2026-12-31' };
  const expected = [8, 1, 3, 4, 2, 5, 7, 6];

  it('a month plan sorts before a later day of its month and after a day plan on its first', () => {
    const month: Fixture = { id: 1, kind: 'country', code: 'FR', date: '2027-03' };
    const laterDay: Fixture = { id: 2, kind: 'country', code: 'FR', date: '2027-03-02' };
    const firstDay: Fixture = { id: 3, kind: 'country', code: 'FR', date: '2027-03-01' };
    expect(comparePlans(month, laterDay)).toBeLessThan(0);
    expect(comparePlans(laterDay, month)).toBeGreaterThan(0);
    expect(comparePlans(firstDay, month)).toBeLessThan(0);
    expect(comparePlans(month, firstDay)).toBeGreaterThan(0);
    expect(comparePlans(month, month)).toBe(0);
  });
  it('kind order, then byte order of the code, then id', () => {
    expect(comparePlans(a, c)).toBeLessThan(0);
    expect(comparePlans(c, d)).toBeLessThan(0);
    expect(comparePlans(d, a)).toBeGreaterThan(0);
    expect(comparePlans(e, f)).toBeLessThan(0);
    expect(comparePlans(f, e)).toBeGreaterThan(0);
    expect(comparePlans(e, g)).toBeLessThan(0);
    expect(comparePlans(g, e)).toBeGreaterThan(0);
  });
  it('sorting a shuffled fixture of 8 plans gives the one expected order', () => {
    const shuffles = [
      [f, d, h, b, g, a, e, c],
      [c, e, a, g, b, h, d, f],
      [h, g, f, e, d, c, b, a],
      [a, b, c, d, e, f, g, h],
    ];
    for (const s of shuffles) {
      expect([...s].sort(comparePlans).map((p) => p.id)).toEqual(expected);
    }
  });
  it('the order is total: no two distinct ids compare equal', () => {
    const all = [a, b, c, d, e, f, g, h];
    for (const x of all) {
      for (const y of all) {
        if (x.id !== y.id) expect(comparePlans(x, y)).not.toBe(0);
        // `+ 0` turns -0 into 0: for x === y the two signs are 0 and -0, which Object.is tells apart.
        expect(Math.sign(comparePlans(x, y)) + 0).toBe(-Math.sign(comparePlans(y, x)) + 0);
      }
    }
  });
  it('yearForMarkedVisit keeps an existing year and otherwise takes the plan year', () => {
    expect(yearForMarkedVisit(null, '2026-08-01')).toBe(2026);
    expect(yearForMarkedVisit(undefined, '2026-08-01')).toBe(2026);
    expect(yearForMarkedVisit(null, '2026-08')).toBe(2026);
    expect(yearForMarkedVisit(2015, '2026-08')).toBe(2015);
    expect(yearForMarkedVisit(2031, '2026-08')).toBe(2031);
    expect(yearForMarkedVisit(1900, '2026-08-01')).toBe(1900);
    expect(yearForMarkedVisit(2100, '2026-08-01')).toBe(2100);
  });
  it('yearForMarkedVisit throws RangeError on an impossible existing year or a malformed date', () => {
    for (const bad of [0, 1899, 2101, 2001.5, Number.NaN, '2001' as unknown as number]) {
      expect(() => yearForMarkedVisit(bad, '2026-08-01'), String(bad)).toThrow(RangeError);
    }
    expect(() => yearForMarkedVisit(null, '2026-02-30')).toThrow(RangeError);
    expect(() => yearForMarkedVisit(2015, '2026-02-30')).not.toThrow();
  });
});

describe('PL2-C8 schemas are strict', () => {
  const dayBody = { kind: 'country', code: 'FR', date: '2027-03-12', memberIds: [1, 2] };
  const plan = { id: 1, kind: 'country', code: 'FR', date: '2027-03-12', memberIds: [1, 2] };
  const w = (over: Record<string, unknown>) => PlanWriteRequestSchema.safeParse({ ...dayBody, ...over }).success;

  it('the write request accepts a day and a month', () => {
    expect(PlanWriteRequestSchema.safeParse(dayBody).success).toBe(true);
    expect(PlanWriteRequestSchema.safeParse({ ...dayBody, date: '2027-03' }).success).toBe(true);
    expect(PlanWriteRequestSchema.safeParse({ kind: 'state', code: 'DC', date: '2027-03', memberIds: [3] }).success).toBe(true);
    expect(PlanWriteRequestSchema.safeParse({ kind: 'park', code: 'yell', date: '2027-03-12', memberIds: [3] }).success).toBe(true);
  });
  it('the write request refuses a missing key, an extra key and an empty body', () => {
    for (const key of Object.keys(dayBody)) {
      const rest: Record<string, unknown> = { ...dayBody };
      delete rest[key];
      expect(PlanWriteRequestSchema.safeParse(rest).success, `missing ${key}`).toBe(false);
    }
    expect(w({ extra: 1 })).toBe(false);
    expect(PlanWriteRequestSchema.safeParse({}).success).toBe(false);
    expect(PlanWriteRequestSchema.safeParse(null).success).toBe(false);
  });
  it('the write request refuses bad members', () => {
    expect(w({ memberIds: [] })).toBe(false);
    expect(w({ memberIds: [1, 1] })).toBe(false);
    expect(w({ memberIds: [0] })).toBe(false);
    expect(w({ memberIds: [-1] })).toBe(false);
    expect(w({ memberIds: [1.5] })).toBe(false);
    expect(w({ memberIds: ['1'] })).toBe(false);
    expect(w({ memberIds: [2147483648] })).toBe(false);
    const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
    expect(w({ memberIds: ids(PLACE_PLAN_MAX_MEMBERS) })).toBe(true);
    expect(w({ memberIds: ids(51) })).toBe(false);
    expect(PLACE_PLAN_MAX_MEMBERS).toBe(50);
  });
  it('the write request refuses a bad kind or a code outside the catalog', () => {
    expect(w({ kind: 'city' })).toBe(false);
    expect(w({ code: 'fr' })).toBe(false);
    expect(w({ code: 'FRA' })).toBe(false);
    expect(w({ code: 'ZZ' })).toBe(false);
    expect(w({ kind: 'state', code: 'PR' })).toBe(false);
    expect(w({ kind: 'park', code: 'YELL' })).toBe(false);
    expect(w({ kind: 'park', code: 'muwo' })).toBe(false);
    expect(w({ kind: 'park', code: 'FR' })).toBe(false);
  });
  it('the write request refuses a bad date', () => {
    expect(w({ date: '2027-02-29' })).toBe(false);
    expect(w({ date: '2027-03-12T00:00' })).toBe(false);
    expect(w({ date: 20270312 })).toBe(false);
    expect(w({ date: '' })).toBe(false);
    expect(w({ date: '2101-01' })).toBe(false);
  });
  it('the date schema holds no today-dependent rule', () => {
    expect(PlanDateSchema.safeParse('1900-01-01').success).toBe(true);
    expect(PlanDateSchema.safeParse('2100-12').success).toBe(true);
    expect(PlanDateSchema.safeParse('2027-02-29').success).toBe(false);
  });
  it('a duplicate member id is refused without echoing the value', () => {
    const r = PlanMemberIdsSchema.safeParse([4242, 4242]);
    expect(r.success).toBe(false);
    if (!r.success) expect(JSON.stringify(r.error.issues)).not.toContain('4242');
  });

  it('the plan accepts a stored plan and refuses bad ones', () => {
    expect(PlanSchema.safeParse(plan).success).toBe(true);
    expect(PlanSchema.safeParse({ ...plan, date: '2027-03' }).success).toBe(true);
    const bad: Record<string, unknown>[] = [
      { extra: 1 },
      { userId: 3 },
      { memberIds: [] },
      { memberIds: [2, 1] },
      { memberIds: [1, 1] },
      { memberIds: [0] },
      { id: 0 },
      { id: 1.5 },
      { code: 'ZZ' },
      { kind: 'city' },
      { date: '2027-02-29' },
    ];
    for (const over of bad) expect(PlanSchema.safeParse({ ...plan, ...over }).success, JSON.stringify(over)).toBe(false);
    const noId: Record<string, unknown> = { ...plan };
    delete noId.id;
    expect(PlanSchema.safeParse(noId).success).toBe(false);
  });
  it('GET response: { today, plans } is strict, today is a calendar day', () => {
    expect(PlansResponseSchema.safeParse({ today: '2027-03-12', plans: [] }).success).toBe(true);
    expect(PlansResponseSchema.safeParse({ today: '2027-03-12', plans: [plan] }).success).toBe(true);
    expect(PlansResponseSchema.safeParse({ today: '2027-03-12', plans: [], extra: 1 }).success).toBe(false);
    expect(PlansResponseSchema.safeParse({ today: '2027-03-12', plans: [{ ...plan, extra: 1 }] }).success).toBe(false);
    expect(PlansResponseSchema.safeParse({ plans: [] }).success).toBe(false);
    expect(PlansResponseSchema.safeParse({ today: '2027-03-12' }).success).toBe(false);
    for (const today of ['2027-03', '2027-02-29', '2027-3-5', '', '2027-03-12T00:00', 20270312]) {
      expect(PlansResponseSchema.safeParse({ today, plans: [] }).success, String(today)).toBe(false);
    }
  });
  it('create/update, delete and visited responses are strict', () => {
    expect(PlanCreateResponseSchema.safeParse({ plan }).success).toBe(true);
    expect(PlanCreateResponseSchema.safeParse({ plan, extra: 1 }).success).toBe(false);
    expect(PlanCreateResponseSchema.safeParse({}).success).toBe(false);
    expect(PlanDeleteResponseSchema.safeParse({ removed: true }).success).toBe(true);
    expect(PlanDeleteResponseSchema.safeParse({ removed: false }).success).toBe(true);
    expect(PlanDeleteResponseSchema.safeParse({ removed: true, extra: 1 }).success).toBe(false);
    expect(PlanDeleteResponseSchema.safeParse({ removed: 'yes' }).success).toBe(false);
    expect(PlanDeleteResponseSchema.safeParse({}).success).toBe(false);
  });
  it('visited response: visits parse with PlaceVisitSchema, empty when not marked', () => {
    const visit = { memberId: 1, kind: 'country', code: 'FR', year: 2026 };
    expect(PlanVisitedResponseSchema.safeParse({ marked: true, visits: [visit, { ...visit, memberId: 2, year: null }] }).success).toBe(true);
    expect(PlanVisitedResponseSchema.safeParse({ marked: false, visits: [] }).success).toBe(true);
    expect(PlanVisitedResponseSchema.safeParse({ marked: false, visits: [visit] }).success).toBe(false);
    expect(PlanVisitedResponseSchema.safeParse({ marked: true, visits: [], extra: 1 }).success).toBe(false);
    expect(PlanVisitedResponseSchema.safeParse({ marked: true, visits: [{ ...visit, year: 0 }] }).success).toBe(false);
    expect(PlanVisitedResponseSchema.safeParse({ marked: true, visits: [{ ...visit, code: 'ZZ' }] }).success).toBe(false);
    expect(PlanVisitedResponseSchema.safeParse({ marked: true, visits: [{ ...visit, extra: 1 }] }).success).toBe(false);
    expect(PlanVisitedResponseSchema.safeParse({ marked: true }).success).toBe(false);
  });
  it('the path id is the PL1 id schema', () => {
    expect(PlanIdSchema.safeParse('12').success).toBe(true);
    for (const bad of ['abc', '0', '-1', '01', '1.5', '', '2147483648']) {
      expect(PlanIdSchema.safeParse(bad).success, bad).toBe(false);
    }
  });
  it('the barrel exports the plan functions and not the PL1 ones twice', () => {
    expect(barrel.planDateProblem).toBe(planDateProblem);
    expect(barrel.planIsPast).toBe(planIsPast);
    expect(barrel.PlanWriteRequestSchema).toBe(PlanWriteRequestSchema);
    expect(typeof barrel.comparePlans).toBe('function');
  });
});
