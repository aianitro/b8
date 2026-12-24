// PL2b contract tests, cases PL2b-C1 to PL2b-C8 (plan/tasks/PL2b-places-plan-trip/SPEC.md). Pure: no database, no
// network, no clock. Every date and every `today` below is a literal string. Names are generic ("Kyoto", "Spring").

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  PLAN_TRIP_OPTIONS_CAP,
  PlanCreateResponseSchema,
  PlanSchema,
  PlanTripOptionSchema,
  PlanTripWriteRequestSchema,
  PlanWriteRequestSchema,
  TripPlacesSchema,
  comparePlans,
  formatPlanDate,
  normalizePlanName,
  orderPlansForTrip,
  orderTripOptions,
  parsePlanDate,
  planDateProblem,
  planIsPast,
  planNameKey,
  planPlaceLabel,
  planSpan,
  planStart,
  planYear,
  spanDistance,
  spansOverlap,
  tripHasEnded,
  tripPeriodBounds,
  yearForMarkedVisit,
} from './placePlans';
import type { PlanTripOption } from './placePlans';

const BASE = { kind: 'country', code: 'JP', date: '2031-05-03', memberIds: [1] } as const;
const PLAN = { id: 7, kind: 'country', code: 'JP', date: '2031-05-03', memberIds: [1] } as const;

describe('PL2b-C1 PlanWriteRequestSchema tripId', () => {
  it('accepts a PL2 body with no tripId and keeps the output free of the key', () => {
    const parsed = PlanWriteRequestSchema.parse(BASE);
    expect('tripId' in parsed).toBe(false);
  });

  it('accepts a PL2a typed-name body unchanged', () => {
    const parsed = PlanWriteRequestSchema.parse({ ...BASE, name: 'Kyoto' });
    expect(parsed.name).toBe('Kyoto');
    expect('tripId' in parsed).toBe(false);
  });

  it('accepts tripId 5 and tripId null', () => {
    expect(PlanWriteRequestSchema.parse({ ...BASE, tripId: 5 }).tripId).toBe(5);
    expect(PlanWriteRequestSchema.parse({ ...BASE, tripId: null }).tripId).toBeNull();
  });

  it('accepts the largest int4', () => {
    expect(PlanWriteRequestSchema.parse({ ...BASE, tripId: 2147483647 }).tripId).toBe(2147483647);
  });

  it.each([[0], [-1], [1.5], ['5'], [true], [2147483648], [[]], [{}]])('refuses tripId %j', (tripId) => {
    expect(PlanWriteRequestSchema.safeParse({ ...BASE, tripId }).success).toBe(false);
  });

  it('refuses an extra key beside a valid tripId', () => {
    expect(PlanWriteRequestSchema.safeParse({ ...BASE, tripId: 5, extra: 1 }).success).toBe(false);
  });

  it('parses a typed-name body together with tripId', () => {
    const parsed = PlanWriteRequestSchema.parse({ kind: 'state', code: 'CA', name: 'Big Sur', date: '2031-06', memberIds: [2], tripId: 9 });
    expect(parsed.name).toBe('Big Sur');
    expect(parsed.tripId).toBe(9);
  });
});

describe('PL2b-C2 PlanSchema trip', () => {
  it('returns a plan with no trip with no trip key at all', () => {
    const parsed = PlanSchema.parse(PLAN);
    expect('trip' in parsed).toBe(false);
    expect(JSON.stringify(parsed)).not.toContain('trip');
  });

  it('accepts a linked plan', () => {
    const parsed = PlanSchema.parse({ ...PLAN, trip: { id: 5, name: 'Spring' } });
    expect(parsed.trip).toEqual({ id: 5, name: 'Spring' });
  });

  it.each([
    [null],
    [{}],
    [{ id: 0, name: 'x' }],
    [{ id: 5, name: '' }],
    [{ id: 5, name: 'x', extra: 1 }],
    [{ id: 5 }],
    [{ name: 'x' }],
  ])('refuses trip %j', (trip) => {
    expect(PlanSchema.safeParse({ ...PLAN, trip }).success).toBe(false);
  });

  it('keeps name and trip independent', () => {
    const parsed = PlanSchema.parse({ ...PLAN, name: 'Kyoto', trip: { id: 5, name: 'Spring' } });
    expect(parsed.name).toBe('Kyoto');
    expect(parsed.trip?.id).toBe(5);
    const onlyName = PlanSchema.parse({ ...PLAN, name: 'Kyoto' });
    expect('trip' in onlyName).toBe(false);
  });

  it('is carried by the create response', () => {
    const data = PlanCreateResponseSchema.parse({ plan: { ...PLAN, trip: { id: 5, name: 'Spring' } } });
    expect(data.plan.trip?.name).toBe('Spring');
  });
});

describe('PL2b-C3 PlanTripWriteRequestSchema', () => {
  it('accepts a link and an unlink', () => {
    expect(PlanTripWriteRequestSchema.parse({ tripId: 5 })).toEqual({ tripId: 5 });
    expect(PlanTripWriteRequestSchema.parse({ tripId: null })).toEqual({ tripId: null });
  });

  it.each([[{}], [{ tripId: 0 }], [{ tripId: '5' }], [{ tripId: 5, x: 1 }], [null], [[]], [{ tripId: 2147483648 }]])(
    'refuses %j',
    (body) => {
      expect(PlanTripWriteRequestSchema.safeParse(body).success).toBe(false);
    },
  );
});

describe('PL2b-C4 spans, distance and ended', () => {
  it.each([
    ['2027-03-12', '2027-03-12', '2027-03-12'],
    ['2027-02', '2027-02-01', '2027-02-28'],
    ['2028-02', '2028-02-01', '2028-02-29'],
    ['2100-02', '2100-02-01', '2100-02-28'],
    ['2027-12', '2027-12-01', '2027-12-31'],
    ['2027-04', '2027-04-01', '2027-04-30'],
  ])('planSpan(%s) is %s to %s', (date, start, end) => {
    expect(planSpan(date)).toEqual({ start, end });
  });

  it('refuses a malformed plan date', () => {
    expect(() => planSpan('2027-02-30')).toThrow(RangeError);
  });

  it.each([
    ['2027-02-20', '2027-03-12', 20],
    ['2027-02-28', '2027-03-01', 1],
    ['2028-02-28', '2028-03-01', 2],
    ['2027-12-31', '2028-01-01', 1],
    ['2027-12-31', '2029-01-01', 367],
  ])('distance from %s to %s is %i, in both argument orders', (a, b, days) => {
    expect(spanDistance({ start: a, end: a }, { start: b, end: b })).toBe(days);
    expect(spanDistance({ start: b, end: b }, { start: a, end: a })).toBe(days);
  });

  it('reports overlap as null, never a negative number, and a shared boundary day is overlap', () => {
    const trip = { start: '2027-03-10', end: '2027-03-12' };
    expect(spanDistance(trip, { start: '2027-03-12', end: '2027-03-12' })).toBeNull();
    expect(spansOverlap(trip, { start: '2027-03-12', end: '2027-03-12' })).toBe(true);
    expect(spanDistance(trip, { start: '2027-03-01', end: '2027-03-31' })).toBeNull();
    expect(spansOverlap(trip, { start: '2027-03-13', end: '2027-03-13' })).toBe(false);
  });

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

function option(id: number, periodStart: string, periodEnd: string): PlanTripOption {
  return { id, name: `ZQPL2B ${id}`, periodLabel: 'label', periodStart, periodEnd };
}

const C5 = [
  option(1, '2027-03-10', '2027-03-14'), // A
  option(2, '2027-03-12', '2027-03-12'), // B
  option(3, '2027-03-01', '2027-03-31'), // C
  option(4, '2027-04-01', '2027-04-05'), // D
  option(5, '2027-02-01', '2027-02-20'), // E
  option(6, '2027-03-20', '2027-03-25'), // F
  option(7, '2027-05-01', '2027-05-01'), // G
];

function ids(list: readonly { id: number }[]): number[] {
  return list.map((x) => x.id);
}

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  const out: T[][] = [];
  items.forEach((item, i) => {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const p of permutations(rest)) out.push([item, ...p]);
  });
  return out;
}

describe('PL2b-C5 orderTripOptions, day plan', () => {
  it('orders overlap first by start, then by distance, ties by start then id', () => {
    // C, A, B overlap; F is 8 days away; E and D are 20 days away (E first, earlier start); G is 50.
    expect(ids(orderTripOptions(C5, '2027-03-12'))).toEqual([3, 1, 2, 6, 5, 4, 7]);
  });

  it('gives one order for every permutation of a shuffled input', () => {
    const small = [C5[0], C5[1], C5[3], C5[4], C5[5]] as PlanTripOption[];
    const expected = ids(orderTripOptions(small, '2027-03-12'));
    for (const p of permutations(small)) expect(ids(orderTripOptions(p, '2027-03-12'))).toEqual(expected);
  });

  it('orders two trips with identical dates by id', () => {
    const twins = [option(9, '2027-03-12', '2027-03-13'), option(4, '2027-03-12', '2027-03-13')];
    expect(ids(orderTripOptions(twins, '2027-03-12'))).toEqual([4, 9]);
    const far = [option(9, '2027-08-12', '2027-08-13'), option(4, '2027-08-12', '2027-08-13')];
    expect(ids(orderTripOptions(far, '2027-03-12'))).toEqual([4, 9]);
  });

  it('does not mutate its input', () => {
    const input = [...C5];
    const before = JSON.stringify(input);
    orderTripOptions(input, '2027-03-12');
    expect(JSON.stringify(input)).toBe(before);
  });
});

describe('PL2b-C6 orderTripOptions, month plan and no date', () => {
  it('treats a trip starting on the last day of the month as overlapping', () => {
    const list = [option(1, '2027-04-01', '2027-04-02'), option(2, '2027-03-31', '2027-04-03')];
    expect(ids(orderTripOptions(list, '2027-03'))).toEqual([2, 1]);
  });

  it('breaks a distance tie by the earlier periodStart', () => {
    const list = [option(1, '2027-04-01', '2027-04-02'), option(2, '2027-02-28', '2027-02-28')];
    expect(ids(orderTripOptions(list, '2027-03'))).toEqual([2, 1]);
  });

  it('orders by periodStart, periodEnd, id with null and with an unparseable date', () => {
    const list = [
      option(3, '2027-03-12', '2027-03-20'),
      option(2, '2027-03-12', '2027-03-13'),
      option(1, '2027-03-12', '2027-03-13'),
      option(4, '2027-01-01', '2027-12-31'),
    ];
    expect(ids(orderTripOptions(list, null))).toEqual([4, 1, 2, 3]);
    expect(ids(orderTripOptions(list, ''))).toEqual([4, 1, 2, 3]);
    expect(ids(orderTripOptions(list, '2027-02-30'))).toEqual([4, 1, 2, 3]);
    expect(ids(orderTripOptions(list, '2027-3'))).toEqual([4, 1, 2, 3]);
  });

  it('returns an empty list for an empty list', () => {
    expect(orderTripOptions([], '2027-03-12')).toEqual([]);
    expect(orderTripOptions([], null)).toEqual([]);
  });
});

function plan(id: number, date: string) {
  return { id, kind: 'country' as const, code: 'JP', date };
}

describe('PL2b-C7 orderPlansForTrip', () => {
  const trip = { start: '2027-06-10', end: '2027-06-20' };
  const plans = [
    plan(1, '2027-06-15'),
    plan(2, '2027-06'),
    plan(3, '2027-06-21'),
    plan(4, '2027-06-05'),
    plan(5, '2027-07'),
    plan(6, '2027-05-01'),
  ];

  it('puts overlapping plans first in comparePlans order, then by distance', () => {
    expect(ids(orderPlansForTrip(plans, trip))).toEqual([2, 1, 3, 4, 5, 6]);
  });

  it('gives one order for the reversed input and does not mutate it', () => {
    const reversed = [...plans].reverse();
    const before = JSON.stringify(reversed);
    expect(ids(orderPlansForTrip(reversed, trip))).toEqual([2, 1, 3, 4, 5, 6]);
    expect(JSON.stringify(reversed)).toBe(before);
  });

  it('breaks an equal distance by comparePlans (earlier first day, then id)', () => {
    const tie = [plan(8, '2027-06-22'), plan(3, '2027-06-22'), plan(5, '2027-06-09')];
    // 2027-06-22 is 2 days after the trip's end; 2027-06-09 is 1 day before its start.
    expect(ids(orderPlansForTrip(tie, trip))).toEqual([5, 3, 8]);
  });

  it('returns an empty list for an empty list', () => {
    expect(orderPlansForTrip([], trip)).toEqual([]);
  });

  it('keeps the plans themselves, with every field', () => {
    const out = orderPlansForTrip([{ ...plan(1, '2027-06-15'), name: 'Kyoto', memberIds: [1] }], trip);
    expect(out[0]).toEqual({ ...plan(1, '2027-06-15'), name: 'Kyoto', memberIds: [1] });
  });
});

describe('PL2b read shapes', () => {
  it('accepts a trip option with exactly five keys and refuses extras', () => {
    const good = { id: 3, name: 'Spring', periodLabel: 'May 2031', periodStart: '2031-05-01', periodEnd: '2031-05-31' };
    expect(PlanTripOptionSchema.parse(good)).toEqual(good);
    expect(PlanTripOptionSchema.safeParse({ ...good, note: 'x' }).success).toBe(false);
    expect(PlanTripOptionSchema.safeParse({ ...good, periodEnd: '2031-05' }).success).toBe(false);
  });

  it('accepts the trip page read and refuses extras', () => {
    const body = { today: '2031-05-03', linked: [{ ...PLAN, trip: { id: 5, name: 'Spring' } }], available: [PLAN] };
    expect(TripPlacesSchema.parse(body)).toEqual(body);
    expect(TripPlacesSchema.safeParse({ ...body, extra: 1 }).success).toBe(false);
    expect(TripPlacesSchema.safeParse({ ...body, today: '2031-05' }).success).toBe(false);
  });
});

describe('PL2b-C8 layering and unchanged PL2 outputs', () => {
  const source = readFileSync(fileURLToPath(new URL('./placePlans.ts', import.meta.url)), 'utf8');

  it('imports only zod, ./places and ./placesCatalog', () => {
    const specifiers = [...source.matchAll(new RegExp("from '([^']+)'", 'g'))].map((m) => m[1]);
    expect([...new Set(specifiers)].sort()).toEqual(['./places', 'zod']);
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

  it('caps the trip options at 200', () => {
    expect(PLAN_TRIP_OPTIONS_CAP).toBe(200);
  });

  it('keeps the PL2 and PL2a functions returning the same values', () => {
    expect(parsePlanDate('2027-02-28')?.start).toBe('2027-02-28');
    expect(parsePlanDate('2027-02-29')).toBeNull();
    expect(planDateProblem('2027-03-11', '2027-03-12')).toBe('may not be in the past');
    expect(planDateProblem('2027-03', '2027-03-12')).toBeNull();
    expect(planIsPast('2027-03-11', '2027-03-12')).toBe(true);
    expect(planIsPast('2027-03', '2027-03-31')).toBe(false);
    expect(planStart('2027-03')).toBe('2027-03-01');
    expect(planYear('2027-03-12')).toBe(2027);
    expect(formatPlanDate('2027-03-02')).toBe('2 Mar 2027');
    expect(formatPlanDate('2027-03')).toBe('Mar 2027');
    expect(yearForMarkedVisit(null, '2027-03')).toBe(2027);
    expect(yearForMarkedVisit(2031, '2027-03')).toBe(2031);
    expect(normalizePlanName('  Big   Sur ')).toBe('Big Sur');
    expect(normalizePlanName('')).toBeNull();
    expect(planNameKey('Kyoto')).toBe('kyoto');
    expect(planPlaceLabel({ kind: 'country', code: 'JP' })).toBe('Japan');
    expect(planPlaceLabel({ kind: 'country', code: 'JP', name: 'Kyoto' })).toBe('Kyoto, Japan');
    expect(planPlaceLabel({ kind: 'country', code: 'ZZ' })).toBeNull();
    expect(comparePlans({ ...plan(1, '2027-03-12') }, { ...plan(2, '2027-03-12') })).toBeLessThan(0);
    expect(comparePlans({ ...plan(1, '2027-03-12') }, { ...plan(2, '2027-03') })).toBeGreaterThan(0);
  });
});
