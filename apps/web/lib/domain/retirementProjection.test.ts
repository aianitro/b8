// RT1 — the pure projection, cases RT1-P1 to RT1-P14 (plan/tasks/RT1-retirement-projection/SPEC.md, "Named test cases").
// Every date is a literal and every figure is fabricated; no clock is read or faked, because the function takes "today".
//
// RT2 — the drawdown, cases RT2-P1 to RT2-P17 (plan/tasks/RT2-retirement-drawdown/SPEC.md, as amended by GATES.md A0).
// Where each fact the spec names lives on the result (`projectRetirement(...)` with `ok: true`):
//   - "lasts" (T, the depletion age, or "past 100")   → `drawdown.lasts`: `{ kind: 'until', monthsAhead: T, ageMonths,
//                                                        year, month }` or `{ kind: 'past', age: 100 }`; null = unknown
//   - the end instant E = min(T, C)                     → `drawdown.endMonths` (null exactly when `lasts` is null)
//   - F and C                                           → `drawdown.firstWithdrawalMonths`, `drawdown.capMonths`
//   - B(t), the reported balance at month t             → `drawdown.monthlyCents[t]` for t in 0..E
//   - the chart points                                  → `points` (kind 'today', then 'age', then an 'end' when E is
//                                                        not a whole age); `age` is the x, `valueCents` the y
//   - the milestones                                    → `retirement` and `withdrawal` (`valueCents`, `status`)
// With no spend there is no `drawdown` key at all, so the result deep-equals RT1's.
// The hand-checked literals of the worked examples E1-E8 are written out below; none is computed from the implementation.

import { describe, expect, it } from 'vitest';
import {
  type RetirementDrawdown,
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

// ─── RT2: the drawdown ───────────────────────────────────────────────────────────────────────

/** The RT2 worked examples' common inputs: birth 1966-12 (ageMonths 720 on 2026-12-30), ages 60/65, no growth or inflation. */
const dd = (over: Partial<RetirementProjectionInput>): RetirementProjectionInput =>
  base({ birthYear: 1966, birthMonth: 12, retirementAge: 60, withdrawalAge: 65, growthBp: 0, inflationBp: 0, ...over });

function drawn(input: RetirementProjectionInput) {
  const r = ok(input);
  if (r.drawdown === undefined) throw new Error('expected a drawdown');
  return { ...r, drawdown: r.drawdown as RetirementDrawdown };
}
const T = (input: RetirementProjectionInput) => {
  const l = drawn(input).drawdown.lasts;
  return l?.kind === 'until' ? l.monthsAhead : l?.kind ?? null;
};

const E1 = dd({ startCents: 6_000_000, annualSpendCents: 2_400_000 });
const E2_UNTIL = dd({ startCents: 48_000_000, annualSpendCents: 1_200_000 });
const E2_PAST = dd({ startCents: 48_000_001, annualSpendCents: 1_200_000 });
const E3 = dd({ birthYear: 1967, inflationBp: 1200, startCents: 224_000, annualSpendCents: 1_200_000 });
const E4 = dd({ growthBp: 700, startCents: 1_200_000, annualSpendCents: 1_200_000 });
const E5 = dd({ inflationBp: 1200, startCents: 1_350_000, annualSpendCents: 1_200_000 });
const E6 = dd({ startCents: 1_000_000, annualSpendCents: 1_000_000 });
const E7 = dd({ birthYear: 1960, birthMonth: 1, startCents: 3_000_000, annualSpendCents: 1_200_000 });
const E8_FUTURE = dd({ birthYear: 1967, startCents: 0, annualSpendCents: 1_200_000 });
const E8_NOW = dd({ startCents: 0, annualSpendCents: 1_200_000 });
const LONG = dd({ growthBp: 700, inflationBp: 300, startCents: 50_000_000, annualSpendCents: 4_000_000 });

describe('RT2-P1 E1, exact, retired now', () => {
  it('RT2-P1 T = 30, exactly four points, milestones, end instant 30 and a domain end of 62.5', () => {
    const r = drawn(E1);
    expect(r.ageMonths).toBe(720);
    expect(r.drawdown).toMatchObject({ firstWithdrawalMonths: 0, capMonths: 480, endMonths: 30 });
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 30, ageMonths: 750, year: 2029, month: 6 });
    expect(r.drawdown.monthlyCents[12]).toBe(3_600_000);
    expect(r.drawdown.monthlyCents[24]).toBe(1_200_000);
    expect(r.points).toEqual([
      { kind: 'today', age: 60, monthsAhead: 0, year: 2026, month: 12, valueCents: 6_000_000 },
      { kind: 'age', age: 61, monthsAhead: 12, year: 2027, month: 12, valueCents: 3_600_000 },
      { kind: 'age', age: 62, monthsAhead: 24, year: 2028, month: 12, valueCents: 1_200_000 },
      { kind: 'end', age: 62.5, monthsAhead: 30, year: 2029, month: 6, valueCents: 0 },
    ]);
    expect(r.retirement).toMatchObject({ status: 'now', valueCents: 6_000_000 });
    expect(r.withdrawal).toMatchObject({ status: 'future', monthsAhead: 60, valueCents: 0 });
    // The marker inputs: the axis ends at the last point, so 65 (the withdrawal marker) is outside it.
    expect(r.points[r.points.length - 1].age).toBe(62.5);
    expect(r.withdrawal.age).toBeGreaterThan(62.5);
  });
});

describe('RT2-P2 E2, the cap exact on both sides', () => {
  it('RT2-P2 start 48,000,000 lasts until exactly age 100: 41 points, the last at 100 with 0, no extra end point', () => {
    const r = drawn(E2_UNTIL);
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 480, ageMonths: 1200, year: 2066, month: 12 });
    expect(r.drawdown.endMonths).toBe(480);
    expect(r.points).toHaveLength(41);
    expect(r.points[40]).toEqual({ kind: 'age', age: 100, monthsAhead: 480, year: 2066, month: 12, valueCents: 0 });
    expect(r.points.filter((p) => p.kind === 'end')).toEqual([]);
  });

  it('RT2-P2 start 48,000,001 lasts past 100: 41 points ending at age 100 with value 1 (negative control)', () => {
    const r = drawn(E2_PAST);
    expect(r.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
    expect(r.drawdown.endMonths).toBe(480);
    expect(r.points).toHaveLength(41);
    expect(r.points[40]).toMatchObject({ kind: 'age', age: 100, valueCents: 1 });
    expect(r.withdrawal.valueCents).toBe(42_000_001);
  });
});

describe('RT2-P3 E3, spending starts in the future, inflation translated exactly', () => {
  it('RT2-P3 the month-12 value is the RT1 value, B(13) is 112,000, T = 14 (negative controls: not 124,000, not 100,000 first)', () => {
    const r = drawn(E3);
    expect(r.ageMonths).toBe(708);
    expect(r.drawdown.firstWithdrawalMonths).toBe(12);
    const rt1 = ok({ ...E3, annualSpendCents: null });
    expect(r.drawdown.monthlyCents[12]).toBe(224_000);
    expect(r.drawdown.monthlyCents[12]).toBe(rt1.retirement.valueCents);
    expect(r.retirement).toEqual(rt1.retirement);
    expect(r.drawdown.monthlyCents[13]).toBe(112_000);
    expect(r.drawdown.monthlyCents[13]).not.toBe(124_000); // the untranslated first withdrawal of 100,000
    expect(r.drawdown.monthlyCents[13]).not.toBe(224_000 - 100_000);
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 14, ageMonths: 722, year: 2028, month: 2 });
    expect(r.points.map((p) => [p.kind, p.age, p.valueCents])).toEqual([
      ['today', 59, 224_000],
      ['age', 60, 224_000],
      ['end', 722 / 12, 0],
    ]);
  });
});

describe('RT2-P4 E4, growth 700 bp, withdraw then grow', () => {
  it('RT2-P4 B(12) is within 5 of 38,970 and T = 13 (negative controls: not near 45,970, T is not 12)', () => {
    const r = drawn(E4);
    const b12 = r.drawdown.monthlyCents[12];
    expect(Math.abs(b12 - 38_970)).toBeLessThanOrEqual(5);
    expect(Math.abs(b12 - 45_970)).toBeGreaterThan(1_000); // growth-then-withdraw ordering
    expect(r.points[1]).toMatchObject({ kind: 'age', age: 61, valueCents: b12 });
    expect(T(E4)).toBe(13);
    expect(T(E4)).not.toBe(12); // the zero-growth answer
    expect(T({ ...E4, growthBp: 0 })).toBe(12);
    expect(r.points[2]).toMatchObject({ kind: 'end', age: 733 / 12, valueCents: 0 });
  });
});

describe('RT2-P5 E5, inflation 1200 bp, growth 0', () => {
  it('RT2-P5 T = 13 and B(12) is within 30 of 85,350 (negative control: the no-inflation answer T = 14)', () => {
    const r = drawn(E5);
    expect(Math.abs(r.drawdown.monthlyCents[12] - 85_350)).toBeLessThanOrEqual(30);
    expect(T(E5)).toBe(13);
    expect(T(E5)).not.toBe(14);
    expect(T({ ...E5, inflationBp: 0 })).toBe(14);
  });
});

describe('RT2-P6 E6, no per-month rounding of the spend', () => {
  it('RT2-P6 a spend that is not a multiple of 12 reaches exactly 0 at T = 12, reported +0 (negative control: not 13)', () => {
    const r = drawn(E6);
    expect(T(E6)).toBe(12);
    expect(T(E6)).not.toBe(13);
    expect(Object.is(r.drawdown.monthlyCents[12], 0)).toBe(true); // the float dust rounds to -0; the report is +0
    // What rounding each month's withdrawal to a whole cent would leave: 4 cents, and one month more.
    expect(1_000_000 - 12 * Math.round(1_000_000 / 12)).toBe(4);
  });
});

describe('RT2-P7 E7, retirement age already passed', () => {
  it('RT2-P7 spending starts this month: five points, T = 30, both milestones passed', () => {
    const r = drawn(E7);
    expect(r.ageMonths).toBe(803);
    expect(r.retirement).toMatchObject({ status: 'passed', monthsAhead: -83, valueCents: null });
    expect(r.withdrawal).toMatchObject({ status: 'passed', monthsAhead: -23, valueCents: null });
    expect(r.drawdown.firstWithdrawalMonths).toBe(0);
    expect(r.drawdown.monthlyCents[1]).toBe(2_900_000);
    expect(r.drawdown.monthlyCents[13]).toBe(1_700_000);
    expect(r.drawdown.monthlyCents[25]).toBe(500_000);
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 30, ageMonths: 833, year: 2029, month: 6 });
    expect(r.points).toEqual([
      { kind: 'today', age: 803 / 12, monthsAhead: 0, year: 2026, month: 12, valueCents: 3_000_000 },
      { kind: 'age', age: 67, monthsAhead: 1, year: 2027, month: 1, valueCents: 2_900_000 },
      { kind: 'age', age: 68, monthsAhead: 13, year: 2028, month: 1, valueCents: 1_700_000 },
      { kind: 'age', age: 69, monthsAhead: 25, year: 2029, month: 1, valueCents: 500_000 },
      { kind: 'end', age: 833 / 12, monthsAhead: 30, year: 2029, month: 6, valueCents: 0 },
    ]);
  });
});

describe('RT2-P8 a null spend is RT1, and inflation alone does nothing', () => {
  it.each([0, 300, 2500])('RT2-P8 spend null at inflation %i bp deep-equals the RT1 result, 19 age points, no "lasts" fact', (inflationBp) => {
    const rt1 = ok(base({}));
    const r = ok(base({ annualSpendCents: null, inflationBp }));
    expect(r).toEqual(rt1);
    expect('drawdown' in r).toBe(false);
    expect(r.points.filter((p) => p.kind === 'age')).toHaveLength(19);
  });

  it('RT2-P8 with a spend starting in the future, every point and the retirement milestone before F equal RT1 (negative control)', () => {
    const input = base({ annualSpendCents: 6_000_000, inflationBp: 300 });
    const rt1 = ok(base({}));
    const r = drawn(input);
    const F = r.drawdown.firstWithdrawalMonths;
    expect(F).toBe(162);
    const early = r.points.filter((p) => p.monthsAhead <= F);
    expect(early.length).toBeGreaterThan(10);
    for (const p of early) expect(p).toEqual(rt1.points.find((q) => q.monthsAhead === p.monthsAhead));
    expect(r.retirement).toEqual(rt1.retirement);
    for (let t = 0; t <= F; t++) expect(r.drawdown.monthlyCents[t]).toBe(valueAfterMonths(10_000_000, 700, t));
  });
});

describe('RT2-P9 the first-withdrawal age does not gate spending', () => {
  it('RT2-P9 the balance at 61 is already reduced, and moving the withdrawal age from 65 to 70 changes no value or T', () => {
    const at65 = drawn(dd({ birthYear: 1967, growthBp: 500, inflationBp: 300, startCents: 20_000_000, annualSpendCents: 2_400_000 }));
    const at70 = drawn(dd({ birthYear: 1967, growthBp: 500, inflationBp: 300, startCents: 20_000_000, annualSpendCents: 2_400_000, withdrawalAge: 70 }));
    const growthOnly61 = valueAfterMonths(20_000_000, 500, 24)!;
    expect(at65.points.find((p) => p.age === 61)!.valueCents!).toBeLessThan(growthOnly61);
    expect(at70.points).toEqual(at65.points);
    expect(at70.drawdown.monthlyCents).toEqual(at65.drawdown.monthlyCents);
    expect(at70.drawdown.lasts).toEqual(at65.drawdown.lasts);
    expect(at70.retirement).toEqual(at65.retirement);
    expect(at70.withdrawal.age).toBe(70);
    expect(at70.withdrawal).not.toEqual(at65.withdrawal);
  });
});

describe('RT2-P10 start 0 and start null with a spend', () => {
  it('RT2-P10 start 0: T = F, real zeros (E8, both variants)', () => {
    const future = drawn(E8_FUTURE);
    expect(future.drawdown.lasts).toMatchObject({ kind: 'until', monthsAhead: 12, ageMonths: 720 });
    expect(future.points.map((p) => [p.kind, p.age, p.valueCents])).toEqual([['today', 59, 0], ['age', 60, 0]]);
    expect(future.retirement.valueCents).toBe(0);
    expect(future.withdrawal.valueCents).toBe(0);
    const now = drawn(E8_NOW);
    expect(now.drawdown.lasts).toMatchObject({ kind: 'until', monthsAhead: 0, ageMonths: 720 });
    expect(now.points).toEqual([{ kind: 'today', age: 60, monthsAhead: 0, year: 2026, month: 12, valueCents: 0 }]);
  });

  it('RT2-P10 start null: no points, "lasts" unknown, no throw; it differs from start 0 (negative control)', () => {
    const none = drawn({ ...E8_FUTURE, startCents: null });
    expect(none.points).toEqual([]);
    expect(none.drawdown.lasts).toBeNull();
    expect(none.drawdown.endMonths).toBeNull();
    expect(none.retirement.valueCents).toBeNull();
    expect(none.withdrawal.valueCents).toBeNull();
    expect(none).not.toEqual(drawn(E8_FUTURE));
  });
});

const TWELVE = [
  E1, E2_UNTIL, E2_PAST, E3, E4, E5, E6, E7, E8_FUTURE, LONG,
  dd({ startCents: 2_000_000, annualSpendCents: 0 }),
  base({ growthBp: 500, inflationBp: 250, startCents: 10_000_000, annualSpendCents: 600_000 }),
];

describe('RT2-P11 never below zero', () => {
  it.each(TWELVE.map((input, i) => [i, input] as const))('RT2-P11 parameter set %i: values ≥ 0, ages increasing, last age E/12, ≥ 1 before T', (_i, input) => {
    const r = drawn(input);
    const E = r.drawdown.endMonths!;
    for (const p of r.points) expect(p.valueCents!).toBeGreaterThanOrEqual(0);
    for (const v of r.drawdown.monthlyCents) expect(v).toBeGreaterThanOrEqual(0);
    for (let i = 1; i < r.points.length; i++) expect(r.points[i].age).toBeGreaterThan(r.points[i - 1].age);
    expect(r.points[r.points.length - 1].age).toBeCloseTo((r.ageMonths + E) / 12, 12);
    const l = r.drawdown.lasts!;
    const before = l.kind === 'until' ? l.monthsAhead : E + 1;
    for (let t = r.drawdown.firstWithdrawalMonths; t < before && t <= E; t++) expect(r.drawdown.monthlyCents[t]).toBeGreaterThanOrEqual(1);
  });
});

/**
 * The reference for RT2-P12: a plain month-by-month loop over doubles, written apart from the implementation and with no
 * closed form: from the start, every month withdraws (from F on) the spend of that month and then multiplies by the
 * monthly growth factor. It reports the rounded, clamped balance and the first t ≥ F whose report is ≤ 0.
 */
function reference(input: RetirementProjectionInput) {
  const [y, m] = input.today.split('-').map(Number);
  const age = y * 12 + m - (input.birthYear * 12 + input.birthMonth);
  const F = Math.max(0, 12 * input.retirementAge - age);
  const C = Math.max(0, 12 * 100 - age);
  const g = Math.pow(1 + input.growthBp! / 10000, 1 / 12);
  const q = Math.pow(1 + input.inflationBp! / 10000, 1 / 12);
  const out: number[] = [];
  let b = input.startCents!;
  for (let t = 0; t <= C; t++) {
    const shown = Math.max(0, Math.round(b));
    out.push(shown);
    if (t >= F && shown <= 0) return { values: out, T: t };
    if (t >= F) b -= (input.annualSpendCents! / 12) * Math.pow(q, t);
    b *= g;
  }
  return { values: out, T: null };
}

describe('RT2-P12 an independent reference iteration', () => {
  it.each([['E1', E1], ['E3', E3], ['E4', E4], ['E5', E5], ['E7', E7], ['the long horizon', LONG]] as const)('RT2-P12 set %s matches the reference within 1 cent at every month, with the same T', (_n, input) => {
    const r = drawn(input);
    const ref = reference(input);
    expect(r.drawdown.monthlyCents).toHaveLength(ref.values.length);
    r.drawdown.monthlyCents.forEach((v, t) => expect(Math.abs(v - ref.values[t]), `t=${t}`).toBeLessThanOrEqual(1));
    const l = r.drawdown.lasts!;
    expect(l.kind === 'until' ? l.monthsAhead : null).toBe(ref.T);
    if (l.kind === 'until') {
      expect(r.drawdown.monthlyCents[l.monthsAhead]).toBe(0);
      if (l.monthsAhead > 0) expect(r.drawdown.monthlyCents[l.monthsAhead - 1]).toBeGreaterThanOrEqual(1);
    }
  });

  it('RT2-P12 the long horizon (start 50,000,000, spend 4,000,000, 700 bp growth, 300 bp inflation) runs out before 100', () => {
    const l = drawn(LONG).drawdown.lasts!;
    expect(l.kind).toBe('until');
    expect(reference(LONG).T).not.toBeNull();
  });
});

describe('RT2-P13 a milestone after depletion', () => {
  it('RT2-P13 E1 "At 65" is a real 0 with status future; a milestone before T is the drawdown balance, not RT1\'s', () => {
    const r = drawn(E1);
    expect(r.withdrawal.status).toBe('future');
    expect(r.withdrawal.valueCents).toBe(0);
    expect(r.withdrawal.valueCents).not.toBeNull();
    expect(Object.is(r.withdrawal.valueCents, 0)).toBe(true);
    const input = dd({ growthBp: 500, startCents: 50_000_000, annualSpendCents: 1_200_000 });
    const lasting = drawn(input);
    const rt1 = ok({ ...input, annualSpendCents: null });
    expect(lasting.withdrawal.valueCents).toBe(lasting.drawdown.monthlyCents[60]);
    expect(lasting.withdrawal.valueCents).not.toBe(rt1.withdrawal.valueCents);
    expect(lasting.withdrawal.valueCents!).toBeGreaterThan(0);
  });
});

describe('RT2-P14 already past 100', () => {
  it('RT2-P14 birth 1900-01 with a positive start and a spend lasts past 100 with C = 0 and one point (negative control: no negative E)', () => {
    const r = drawn(dd({ birthYear: 1900, birthMonth: 1, startCents: 100_000, annualSpendCents: 1_200_000 }));
    expect(r.drawdown.capMonths).toBe(0);
    expect(r.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
    expect(r.drawdown.endMonths).toBe(0);
    expect(r.points).toHaveLength(1);
    expect(r.points[0]).toMatchObject({ kind: 'today', valueCents: 100_000 });
  });
});

describe('RT2-P15 refusals are unchanged with a spend', () => {
  it('RT2-P15 age order, a future birth and a malformed today are refused exactly as RT1 refuses them', () => {
    const spend = { annualSpendCents: 1_200_000, inflationBp: 300 };
    expect(projectRetirement(base({ ...spend, retirementAge: 66, withdrawalAge: 65 }))).toEqual({ ok: false, reason: 'age-order' });
    expect(projectRetirement(base({ ...spend, birthYear: 2027, birthMonth: 1 }))).toEqual({ ok: false, reason: 'invalid-birth' });
    expect(projectRetirement(base({ ...spend, today: '2026-13-01' }))).toEqual({ ok: false, reason: 'invalid-today' });
  });
});

describe('RT2-P16 overflow with a spend', () => {
  it('RT2-P16 a start near the safe-integer bound at 2500 bp gives the unknown result, not a depletion age or a damaged integer', () => {
    const r = drawn(base({ birthYear: 2000, birthMonth: 1, startCents: 9_000_000_000_000_000, growthBp: 2500, annualSpendCents: 1_200_000 }));
    expect(r.drawdown.lasts).toBeNull();
    expect(r.drawdown.endMonths).toBeNull();
    expect(r.drawdown.monthlyCents).toEqual([]);
    expect(r.withdrawal.valueCents).toBeNull();
    for (const p of r.points) if (p.valueCents !== null) expect(Number.isSafeInteger(p.valueCents)).toBe(true);
    expect(r.points.slice(1).every((p) => p.valueCents === null)).toBe(true);
  });
});

describe('RT2-P17 a spend of 0 (GATES A0-1)', () => {
  it('RT2-P17 spend 0 with a positive start never runs out: E = C, last point age 100 with value start; differs from spend null', () => {
    const input = dd({ startCents: 2_000_000, annualSpendCents: 0 });
    const r = drawn(input);
    expect(r.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
    expect(r.drawdown.endMonths).toBe(r.drawdown.capMonths);
    expect(r.drawdown.endMonths).toBe(480);
    expect(r.points[r.points.length - 1]).toMatchObject({ kind: 'age', age: 100, valueCents: 2_000_000 });
    const none = ok({ ...input, annualSpendCents: null });
    expect('drawdown' in none).toBe(false);
    expect(none.points[none.points.length - 1].age).toBe(65);
    expect(r).not.toEqual(none);
    // Start 0 with spend 0 is the unchanged rule: T = F.
    expect(drawn({ ...input, startCents: 0 }).drawdown.lasts).toMatchObject({ kind: 'until', monthsAhead: 0 });
  });
});
