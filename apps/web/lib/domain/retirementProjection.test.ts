// RT1 — the pure projection, cases RT1-P1 to RT1-P14 (plan/tasks/RT1-retirement-projection/SPEC.md, "Named test cases").
// Every date is a literal and every figure is fabricated; no clock is read or faked, because the function takes "today".

import { describe, expect, it } from 'vitest';
import {
  numericToCents,
  projectRetirement,
  startingValue,
  valueAfterMonths,
  type RetirementProjectionInput,
} from './retirementProjection';

const TODAY = '2026-12-30';
const base = (over: Partial<RetirementProjectionInput>): RetirementProjectionInput => ({
  today: TODAY,
  birthYear: 1980,
  birthMonth: 6,
  retirementAge: 60,
  withdrawalAge: 65,
  growthBp: 700,
  startCents: 10_000_000,
  ...over,
});

function ok(input: RetirementProjectionInput) {
  const r = projectRetirement(input);
  if (!r.ok) throw new Error(`expected a projection, got ${r.reason}`);
  return r;
}

const EX1 = base({ birthYear: 1967, birthMonth: 6, retirementAge: 60, withdrawalAge: 61 });
const EX2 = base({ birthYear: 1966, birthMonth: 12, retirementAge: 60, withdrawalAge: 62 });

describe('RT1-P1 worked example 1', () => {
  it('RT1-P1 milestones at 6 and 18 months are 10,344,080 and 11,068,166 cents in 2027 and 2028, with exactly 3 points', () => {
    const r = ok(EX1);
    expect(r.ageMonths).toBe(714);
    expect(r.retirement).toEqual({ age: 60, status: 'future', monthsAhead: 6, year: 2027, month: 6, valueCents: 10_344_080 });
    expect(r.withdrawal).toEqual({ age: 61, status: 'future', monthsAhead: 18, year: 2028, month: 6, valueCents: 11_068_166 });
    expect(r.points).toEqual([
      { kind: 'today', age: 59.5, monthsAhead: 0, year: 2026, month: 12, valueCents: 10_000_000 },
      { kind: 'age', age: 60, monthsAhead: 6, year: 2027, month: 6, valueCents: 10_344_080 },
      { kind: 'age', age: 61, monthsAhead: 18, year: 2028, month: 6, valueCents: 11_068_166 },
    ]);
  });

  it('RT1-P1 only the year and month of today are read: the 1st and the 31st give the same answer', () => {
    expect(ok({ ...EX1, today: '2026-12-01' })).toEqual(ok(EX1));
    expect(ok({ ...EX1, today: '2026-12-31' })).toEqual(ok(EX1));
  });
});

describe('RT1-P2 worked example 2', () => {
  it('RT1-P2 the retirement milestone is now, and the points are exactly today / 61 / 62', () => {
    const r = ok(EX2);
    expect(r.ageMonths).toBe(720);
    expect(r.retirement).toMatchObject({ status: 'now', monthsAhead: 0, valueCents: 10_000_000 });
    expect(r.withdrawal).toMatchObject({ status: 'future', monthsAhead: 24, valueCents: 11_449_000 });
    expect(r.points.map((p) => [p.kind, p.age, p.valueCents])).toEqual([
      ['today', 60, 10_000_000],
      ['age', 61, 10_700_000],
      ['age', 62, 11_449_000],
    ]);
  });
});

describe('RT1-P3 fractional-year rule (negative control)', () => {
  it('RT1-P3 six months is neither simple interest, nor no growth, nor a full year; eighteen months is not annual-then-simple', () => {
    const r = ok(EX1);
    const six = r.retirement.valueCents;
    expect(six).not.toBe(10_350_000);
    expect(six).not.toBe(10_000_000);
    expect(six).not.toBe(10_700_000);
    expect(r.withdrawal.valueCents).not.toBe(11_074_500);
    // An integer division of the exponent (6 / 12 → 0) would be the "no growth" value.
    expect(valueAfterMonths(10_000_000, 700, 6)).not.toBe(10_000_000);
  });
});

describe('RT1-P4 one rounding, at the end', () => {
  const START = 3_333_333;
  it('RT1-P4 each point is Math.round(start × 1.07^(n/12)), and the headline equals the chart point of the same age', () => {
    const r = ok(base({ startCents: START }));
    for (const p of r.points) expect(p.valueCents).toBe(Math.round(START * Math.pow(1.07, p.monthsAhead / 12)));
    const at = (age: number) => r.points.find((p) => p.kind === 'age' && p.age === age)!.valueCents;
    expect(r.retirement.valueCents).toBe(at(60));
    expect(r.withdrawal.valueCents).toBe(at(65));
  });

  it('RT1-P4 a chain rounded every month differs from the reported points', () => {
    const r = ok(base({ startCents: START }));
    const monthly = Math.pow(1.07, 1 / 12);
    const chained = new Map<number, number>();
    let v = START;
    const last = r.points[r.points.length - 1].monthsAhead;
    for (let n = 1; n <= last; n++) {
      v = Math.round(v * monthly);
      chained.set(n, v);
    }
    const differing = r.points.filter((p) => p.monthsAhead > 0 && chained.get(p.monthsAhead) !== p.valueCents);
    expect(differing.length).toBeGreaterThan(0);
  });
});

describe('RT1-P5 zero rate and zero start', () => {
  it('RT1-P5 a zero rate keeps every value exactly at the start', () => {
    const r = ok(base({ growthBp: 0, startCents: 1_234_567 }));
    for (const p of r.points) expect(p.valueCents).toBe(1_234_567);
    expect(r.retirement.valueCents).toBe(1_234_567);
    expect(r.withdrawal.valueCents).toBe(1_234_567);
  });

  it('RT1-P5 a zero start is 0 everywhere, not null', () => {
    const r = ok(base({ startCents: 0 }));
    expect(r.points.length).toBeGreaterThan(1);
    for (const p of r.points) expect(p.valueCents).toBe(0);
    expect(r.retirement.valueCents).toBe(0);
  });
});

describe('RT1-P6 null versus 0 (negative control)', () => {
  it('RT1-P6 a null start gives null milestones and no points; a zero start gives zeros; the two differ', () => {
    const none = ok(base({ startCents: null }));
    const zero = ok(base({ startCents: 0 }));
    expect(none.retirement.valueCents).toBeNull();
    expect(none.withdrawal.valueCents).toBeNull();
    expect(none.points).toEqual([]);
    expect(zero.retirement.valueCents).toBe(0);
    expect(zero.points.length).toBeGreaterThan(0);
    expect(none).not.toEqual(zero);
  });
});

describe('RT1-P7 both milestones passed', () => {
  it('RT1-P7 birth 1960-01 at ages 60 and 65: both passed with null values and only today\'s point', () => {
    const r = ok(base({ birthYear: 1960, birthMonth: 1 }));
    expect(r.retirement).toMatchObject({ status: 'passed', valueCents: null });
    expect(r.withdrawal).toMatchObject({ status: 'passed', valueCents: null });
    expect(r.points).toEqual([{ kind: 'today', age: r.ageMonths / 12, monthsAhead: 0, year: 2026, month: 12, valueCents: 10_000_000 }]);
  });
});

describe('RT1-P8 retirement passed, withdrawal ahead', () => {
  it('RT1-P8 birth 1963-01: retirement passed, withdrawal 13 months ahead, points today / 64 (n = 1) / 65', () => {
    const r = ok(base({ birthYear: 1963, birthMonth: 1 }));
    expect(r.retirement).toMatchObject({ status: 'passed', valueCents: null });
    expect(r.withdrawal).toMatchObject({ status: 'future', monthsAhead: 13 });
    expect(r.points.map((p) => [p.kind, p.kind === 'today' ? 'today' : p.age, p.monthsAhead])).toEqual([
      ['today', 'today', 0],
      ['age', 64, 1],
      ['age', 65, 13],
    ]);
  });
});

describe('RT1-P9 equal ages', () => {
  it('RT1-P9 retirement = withdrawal = 65 gives one point at 65 and the same value on both milestones', () => {
    const r = ok(base({ retirementAge: 65, withdrawalAge: 65 }));
    expect(r.points.filter((p) => p.kind === 'age' && p.age === 65)).toHaveLength(1);
    expect(r.retirement.valueCents).not.toBeNull();
    expect(r.retirement.valueCents).toBe(r.withdrawal.valueCents);
  });
});

describe('RT1-P10 age order (negative control)', () => {
  it('RT1-P10 a retirement age after the withdrawal age is refused, never swapped', () => {
    expect(projectRetirement(base({ retirementAge: 66, withdrawalAge: 65 }))).toEqual({ ok: false, reason: 'age-order' });
  });
});

describe('RT1-P11 future birth (negative control)', () => {
  it('RT1-P11 a birth year-month after today is an invalid-birth result, never a negative age', () => {
    expect(projectRetirement(base({ birthYear: 2027, birthMonth: 1 }))).toEqual({ ok: false, reason: 'invalid-birth' });
    expect(projectRetirement(base({ birthYear: 2999, birthMonth: 1 }))).toEqual({ ok: false, reason: 'invalid-birth' });
    // Born this month is age 0, not invalid.
    expect(ok(base({ birthYear: 2026, birthMonth: 12, retirementAge: 60, withdrawalAge: 65 })).ageMonths).toBe(0);
  });
});

describe('RT1-P12 the point set', () => {
  it('RT1-P12 birth 1980-06, defaults: ages increase, nothing at or before today but today, ends at 65, holds 60, 47 is in 2027', () => {
    const r = ok(base({ birthYear: 1980, birthMonth: 6 }));
    const ages = r.points.map((p) => p.age);
    for (let i = 1; i < ages.length; i++) expect(ages[i]).toBeGreaterThan(ages[i - 1]);
    expect(r.points.filter((p) => p.monthsAhead <= 0).map((p) => p.kind)).toEqual(['today']);
    expect(r.points[r.points.length - 1].age).toBe(65);
    expect(ages).toContain(60);
    expect(r.points.find((p) => p.age === 47)!.year).toBe(2027);
    // SPEC.md names the set as "today + ages 47..65". Ages 47 to 65 inclusive are 19 points, so with today's that is 20.
    // The spec's "exactly 19" miscounts its own enumeration (reported in EVIDENCE.md); this asserts the enumeration.
    expect(r.points.map((p) => (p.kind === 'today' ? 'today' : p.age))).toEqual([
      'today', 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65,
    ]);
    expect(r.points.filter((p) => p.kind === 'age')).toHaveLength(19);
  });
});

describe('RT1-P13 overflow', () => {
  it('RT1-P13 a value beyond Number.MAX_SAFE_INTEGER cents is null, not a damaged integer', () => {
    const r = ok(base({ birthYear: 2000, birthMonth: 1, startCents: 900_000_000_000_000, growthBp: 2500 }));
    expect(r.points[0].valueCents).toBe(900_000_000_000_000);
    const beyond = r.points.filter((p) => p.valueCents === null);
    expect(beyond.length).toBeGreaterThan(0);
    expect(r.withdrawal.valueCents).toBeNull();
    for (const p of r.points) if (p.valueCents !== null) expect(Number.isSafeInteger(p.valueCents)).toBe(true);
  });
});

describe('RT1-P14 integer cents', () => {
  it('RT1-P14 readings of 0.10 and 0.20 sum to exactly 30 cents', () => {
    const a = numericToCents('0.10');
    const b = numericToCents('0.20');
    expect([a, b]).toEqual([10, 20]);
    expect(startingValue([{ valueCents: a }, { valueCents: b }])).toEqual({ startCents: 30, withoutReading: 0, linked: 2 });
    expect(0.1 + 0.2).not.toBe(0.3); // the float sum this avoids
  });

  it('RT1-P14 an account with no reading is counted apart, never as 0; none with a reading is null', () => {
    expect(startingValue([{ valueCents: 1_000 }, { valueCents: null }])).toEqual({ startCents: 1_000, withoutReading: 1, linked: 2 });
    expect(startingValue([{ valueCents: null }])).toEqual({ startCents: null, withoutReading: 1, linked: 1 });
    expect(startingValue([])).toEqual({ startCents: null, withoutReading: 0, linked: 0 });
    expect(startingValue([{ valueCents: 0 }])).toEqual({ startCents: 0, withoutReading: 0, linked: 1 });
    expect(numericToCents('12.5')).toBe(1250);
    expect(numericToCents('12.345')).toBeNull();
  });
});

// Cases beyond the spec's named list, from its "Failure modes to test".

describe('RT1-P15 the milestone month is the birth month', () => {
  it('RT1-P15 one month either side of example 1 moves n by exactly one month, never by a year or zero', () => {
    const at = (birthMonth: number) => ok({ ...EX1, birthMonth }).retirement;
    expect(at(5)).toMatchObject({ monthsAhead: 5, year: 2027, month: 5 });
    expect(at(6)).toMatchObject({ monthsAhead: 6, year: 2027, month: 6 });
    expect(at(7)).toMatchObject({ monthsAhead: 7, year: 2027, month: 7 });
  });
});

describe('RT1-P16 twelve months is exactly one annual step', () => {
  it.each([100, 700, 2500])('RT1-P16 at %i bp, 12 months from 10,000,000 cents is exactly start × (1 + rate)', (bp) => {
    expect(valueAfterMonths(10_000_000, bp, 12)).toBe(10_000_000 + bp * 1000);
  });
});

describe('RT1-P17 a malformed today', () => {
  it.each(['2026-13-01', '2026/12/30', '', '2026-12'])('RT1-P17 today %j is refused, never read as some other month', (today) => {
    expect(projectRetirement(base({ today }))).toEqual({ ok: false, reason: 'invalid-today' });
  });
});

describe('RT1-P18 the sign is not touched', () => {
  it('RT1-P18 a negative start is neither clamped nor abs()ed, and rounds half away from zero', () => {
    expect(valueAfterMonths(-10_000_000, 700, 6)).toBe(-10_344_080);
    expect(valueAfterMonths(-1, 0, 6)).toBe(-1);
  });
});
