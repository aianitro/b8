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
//
// RT8 — two pools, cases RT8-P1 to RT8-P15 (plan/tasks/RT8-retirement-withdrawal-order/SPEC.md, GATES.md A0). The input
// gains `k401StartCents` (pool K); pool O is `startCents − k401StartCents`. Where each fact the spec names lives:
//   - the per-month reported TOTAL                      → `drawdown.monthlyCents[t]` (the unrounded K + O rounded once)
//   - the per-month 401k band, bandK(t)                 → `drawdown.monthlyK401Cents[t]` (K rounded once, clamped at 0)
//   - the per-month other band, bandO(t)                → `drawdown.monthlyCents[t] − drawdown.monthlyK401Cents[t]`
//   - gap start s and gap end V                         → `drawdown.gap.startMonths`, `drawdown.gap.endMonths`; null = none
//   - "lasts"                                           → `drawdown.lasts`, as RT2 (decided on the reported total)
//   - the points                                        → `points` (totals only; the bands of a point are the two
//                                                        monthly arrays at its `monthsAhead`)
// The hand-checked literals of the worked examples X1-X10 are written out below, never computed from the implementation.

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

// ─── RT8: two pools, other investments first, the 401k from the withdrawal age ─────────────────

/**
 * An RT8 input from the two pool sums, as the view builds it: the start is their sum (null only when both are null) and
 * the 401k part is K0. Birth 1966-12 (ageMonths 720 on 2026-12-30), ages 60/62, no growth or inflation unless overridden.
 */
const two = (k0: number | null, o0: number | null, over: Partial<RetirementProjectionInput> = {}): RetirementProjectionInput =>
  dd({
    withdrawalAge: 62,
    startCents: k0 === null && o0 === null ? null : (k0 ?? 0) + (o0 ?? 0),
    k401StartCents: k0,
    annualSpendCents: 2_400_000,
    ...over,
  });

/** The reported total, 401k band and other band at month t. */
const at = (r: ReturnType<typeof drawn>, t: number) => {
  const total = r.drawdown.monthlyCents[t];
  const k = r.drawdown.monthlyK401Cents[t];
  return { total, k, o: total - k };
};
/** Every point as [age, total, K, O]. */
const triples = (r: ReturnType<typeof drawn>) =>
  r.points.map((p) => {
    const f = at(r, p.monthsAhead);
    return [p.age, f.total, f.k, f.o];
  });

const X1 = two(10_000_000, 1_000_000);
const X2 = two(500_000, 1_500_000, { withdrawalAge: 60 });
const X3 = two(3_000_000, 5_000_000);
const X4 = two(4_800_000, null);
const X5 = two(null, 600_000, { withdrawalAge: 65 });
const X6 = two(4_800_000, null, { birthYear: 1967 });
const X7 = two(1_000_000, 250_000, { birthYear: 1967, withdrawalAge: 61, growthBp: 1200, annualSpendCents: 1_200_000 });
const X8 = two(1_000_000, 2_000_000, { birthYear: 1960, birthMonth: 1, withdrawalAge: 65, annualSpendCents: 1_200_000 });
const X8_AHEAD = two(1_000_000, 100_000, { birthYear: 1963, birthMonth: 1, withdrawalAge: 65 });
const X9_EQUAL = two(3_000_000, 4_800_000);
const X9_SHORT = two(3_000_000, 4_799_999);
const X10 = two(500_000, 1_350_000, { withdrawalAge: 61, inflationBp: 1200, annualSpendCents: 1_200_000 });
const X_LONG = two(30_000_000, 10_000_000, { withdrawalAge: 65, growthBp: 700, inflationBp: 300, annualSpendCents: 4_000_000 });
// GATES A2-1 (REVIEW-1 B1): other investments only, with a PARTIAL last payment before depletion. X5 is an exact multiple
// of the monthly spend, so its last phase-2 month leaves nothing uncovered and cannot tell "the 401k must still hold a cent"
// apart from "any short month is a gap". Here O pays 200,000 at t = 0 and 1, then only its last 100,000 at t = 2, which
// leaves 100,000 uncovered while the 401k reports 0: that is depletion at t = 3, never a gap.
const X5_PARTIAL = two(null, 500_000);
const X5_PARTIAL_ZERO_K = two(0, 500_000);
const RT8_SETS = [
  ['X1', X1], ['X2', X2], ['X3', X3], ['X4', X4], ['X5', X5], ['X6', X6], ['X7', X7], ['X8', X8], ['X8 ahead', X8_AHEAD],
  ['X9 equal', X9_EQUAL], ['X9 short', X9_SHORT], ['X10', X10], ['the long horizon', X_LONG],
  ['O only, partial last payment', X5_PARTIAL], ['O only, partial last payment, K 0', X5_PARTIAL_ZERO_K],
] as const;

describe('RT8-P1 X1: a gap, the 401k untouched, nothing carried forward', () => {
  it('RT8-P1 T = 74, gap [5, 24), the eight points, K(24) and K(25), and the "At 62" milestone', () => {
    const r = drawn(X1);
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 74, ageMonths: 794, year: 2033, month: 2 });
    expect(r.drawdown.gap).toEqual({ startMonths: 5, endMonths: 24 });
    expect(triples(r)).toEqual([
      [60, 11_000_000, 10_000_000, 1_000_000],
      [61, 10_000_000, 10_000_000, 0],
      [62, 10_000_000, 10_000_000, 0],
      [63, 7_600_000, 7_600_000, 0],
      [64, 5_200_000, 5_200_000, 0],
      [65, 2_800_000, 2_800_000, 0],
      [66, 400_000, 400_000, 0],
      [794 / 12, 0, 0, 0],
    ]);
    expect(at(r, 4)).toEqual({ total: 10_200_000, k: 10_000_000, o: 200_000 }); // O(4) equals W: covered, not a gap month
    expect(at(r, 5)).toEqual({ total: 10_000_000, k: 10_000_000, o: 0 }); // O(5) = 0: the first gap month
    expect(at(r, 24)).toEqual({ total: 10_000_000, k: 10_000_000, o: 0 });
    expect(at(r, 25).k).toBe(9_800_000);
    expect(r.withdrawal).toMatchObject({ age: 62, status: 'future', valueCents: 10_000_000 });
    // Negative controls: the proportional drawdown runs out at 55; a gap is not depletion; K is not drawn in the gap;
    // there is no back-pay at V.
    expect(r.drawdown.lasts).not.toMatchObject({ monthsAhead: 55 });
    expect(r.drawdown.lasts).not.toMatchObject({ monthsAhead: 5 });
    expect(at(r, 24).k).not.toBe(6_200_000);
    expect(at(r, 25).k).not.toBe(6_000_000);
    expect(at(r, 12).o).toBe(0);
  });
});

describe('RT8-P2 X2: retirement age = withdrawal age, a partial month in phase 3', () => {
  it('RT8-P2 the 401k pays first; at t = 2 it pays its last 100,000 and O pays the rest; T = 10, no gap', () => {
    const r = drawn(X2);
    expect(at(r, 0)).toEqual({ total: 2_000_000, k: 500_000, o: 1_500_000 });
    expect(at(r, 1)).toEqual({ total: 1_800_000, k: 300_000, o: 1_500_000 });
    expect(at(r, 2)).toEqual({ total: 1_600_000, k: 100_000, o: 1_500_000 });
    expect(at(r, 3)).toEqual({ total: 1_400_000, k: 0, o: 1_400_000 });
    for (let t = 0; t <= 10; t++) expect(at(r, t).total).toBe(2_000_000 - 200_000 * t);
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 10, ageMonths: 730, year: 2027, month: 10 });
    expect(r.drawdown.gap).toBeNull();
    expect(triples(r)).toEqual([[60, 2_000_000, 500_000, 1_500_000], [730 / 12, 0, 0, 0]]);
    // Negative control: O is not touched at t = 0, 1, 2 (no proportional or O-first draw).
    for (const t of [0, 1, 2]) expect(at(r, t).o).toBe(1_500_000);
  });
});

describe('RT8-P3 X3: O covers the whole stretch, then the 401k', () => {
  it('RT8-P3 O(24) = 200,000 and K(24) = 3,000,000; the 401k pays from 24; T = 40; five points; no gap', () => {
    const r = drawn(X3);
    expect(at(r, 23)).toMatchObject({ k: 3_000_000, o: 400_000 });
    expect(at(r, 24)).toEqual({ total: 3_200_000, k: 3_000_000, o: 200_000 });
    expect(at(r, 39)).toEqual({ total: 200_000, k: 0, o: 200_000 });
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 40, ageMonths: 760, year: 2030, month: 4 });
    expect(r.drawdown.gap).toBeNull();
    expect(triples(r)).toEqual([
      [60, 8_000_000, 3_000_000, 5_000_000],
      [61, 5_600_000, 3_000_000, 2_600_000],
      [62, 3_200_000, 3_000_000, 200_000],
      [63, 800_000, 600_000, 200_000],
      [760 / 12, 0, 0, 0],
    ]);
  });
});

describe('RT8-P4 X4: 401k only, the whole stretch to the withdrawal age is a gap', () => {
  it('RT8-P4 gap [0, 24), K constant through it, T = 48, five points', () => {
    const r = drawn(X4);
    expect(r.drawdown.gap).toEqual({ startMonths: 0, endMonths: 24 });
    for (let t = 0; t <= 24; t++) expect(at(r, t)).toEqual({ total: 4_800_000, k: 4_800_000, o: 0 });
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 48, ageMonths: 768, year: 2030, month: 12 });
    expect(r.points.map((p) => [p.age, p.valueCents])).toEqual([
      [60, 4_800_000], [61, 4_800_000], [62, 4_800_000], [63, 2_400_000], [64, 0],
    ]);
  });
});

describe('RT8-P5 X5: no 401k, O running out is depletion, not a gap', () => {
  it('RT8-P5 T = 3, no gap, and the result deep-equals the RT2 single-pool call', () => {
    const r = drawn(X5);
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 3, ageMonths: 723, year: 2027, month: 3 });
    expect(r.drawdown.gap).toBeNull();
    expect(r.points.map((p) => [p.age, p.valueCents])).toEqual([[60, 600_000], [723 / 12, 0]]);
    const single = drawn(dd({ withdrawalAge: 65, startCents: 600_000, annualSpendCents: 2_400_000 }));
    expect(r.drawdown.lasts).toEqual(single.drawdown.lasts);
    expect(r.points).toEqual(single.points);
    expect(r.retirement).toEqual(single.retirement);
    expect(r.withdrawal).toEqual(single.withdrawal);
    expect(r.drawdown).toEqual(single.drawdown);
  });

  it('RT8-P5 O only with a partial last payment (K null and K 0): the short month at t = 2 is depletion at t = 3, not a gap', () => {
    for (const input of [X5_PARTIAL, X5_PARTIAL_ZERO_K]) {
      const r = drawn(input);
      expect(r.drawdown.gap).toBeNull();
      expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 3, ageMonths: 723, year: 2027, month: 3 });
      expect([0, 1, 2, 3].map((t) => at(r, t))).toEqual([
        { total: 500_000, k: 0, o: 500_000 },
        { total: 300_000, k: 0, o: 300_000 },
        { total: 100_000, k: 0, o: 100_000 },
        { total: 0, k: 0, o: 0 },
      ]);
    }
    expect(ok(X5_PARTIAL_ZERO_K)).toEqual(ok(X5_PARTIAL));
  });
});

describe('RT8-P6 X6: the gap starts at the first withdrawal month', () => {
  it('RT8-P6 gap [12, 36), T = 60, six points, no gap month before the retirement age', () => {
    const r = drawn(X6);
    expect(r.drawdown.gap).toEqual({ startMonths: 12, endMonths: 36 });
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 60, ageMonths: 768, year: 2031, month: 12 });
    expect(r.points.map((p) => [p.age, p.valueCents])).toEqual([
      [59, 4_800_000], [60, 4_800_000], [61, 4_800_000], [62, 4_800_000], [63, 2_400_000], [64, 0],
    ]);
  });
});

describe('RT8-P7 X7: growth 1200 bp with a gap', () => {
  it('RT8-P7 gap start 14, K(24) = 1,254,400 ±2, total(13) = 1,312,335 ±5, K(25) = 1,165,354 ±5, and the reference agrees', () => {
    const r = drawn(X7);
    expect(at(r, 12)).toEqual({ total: 1_400_000, k: 1_120_000, o: 280_000 });
    expect(Math.abs(at(r, 13).total - 1_312_335)).toBeLessThanOrEqual(5);
    expect(r.drawdown.gap).toEqual({ startMonths: 14, endMonths: 24 });
    expect(Math.abs(at(r, 24).k - 1_254_400)).toBeLessThanOrEqual(2);
    expect(Math.abs(at(r, 24).total - 1_254_400)).toBeLessThanOrEqual(2);
    expect(at(r, 24).o).toBe(0);
    expect(Math.abs(at(r, 25).k - 1_165_354)).toBeLessThanOrEqual(5);
    const ref = rt8Reference(X7);
    expect(ref.gapStart).toBe(14);
    expect(Math.abs(Math.round(ref.K[24]) - 1_254_400)).toBeLessThanOrEqual(2);
    expect(Math.abs(Math.round(ref.K[13] + ref.O[13]) - 1_312_335)).toBeLessThanOrEqual(5);
    expect(Math.abs(Math.round(ref.K[25]) - 1_165_354)).toBeLessThanOrEqual(5);
    // Negative control: a 401k drawn in the gap would sit well below its grown value at 24.
    expect(at(r, 24).k).toBeGreaterThan(1_254_400 - 3);
  });
});

describe('RT8-P8 X8: both ages already passed, the 401k first from today', () => {
  it('RT8-P8 T = 30, five points, no gap, both milestones passed', () => {
    const r = drawn(X8);
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 30, ageMonths: 833, year: 2029, month: 6 });
    expect(r.drawdown.gap).toBeNull();
    expect(triples(r)).toEqual([
      [803 / 12, 3_000_000, 1_000_000, 2_000_000],
      [67, 2_900_000, 900_000, 2_000_000],
      [68, 1_700_000, 0, 1_700_000],
      [69, 500_000, 0, 500_000],
      [833 / 12, 0, 0, 0],
    ]);
    expect(at(r, 10)).toEqual({ total: 2_000_000, k: 0, o: 2_000_000 });
    expect(r.retirement.status).toBe('passed');
    expect(r.withdrawal.status).toBe('passed');
  });

  it('RT8-P8 retirement passed, withdrawal ahead (birth 1963-01, ages 60/65): the gap starts today, s = 0', () => {
    const r = drawn(X8_AHEAD);
    expect(r.ageMonths).toBe(767);
    expect(r.drawdown.firstWithdrawalMonths).toBe(0);
    expect(r.drawdown.gap).toEqual({ startMonths: 0, endMonths: 13 });
    expect(at(r, 13)).toEqual({ total: 1_000_000, k: 1_000_000, o: 0 });
  });
});

describe('RT8-P9 X9: the boundary of a gap month', () => {
  it('RT8-P9 O0 4,800,000 makes O(23) equal W: covered, no gap, T = 39', () => {
    const r = drawn(X9_EQUAL);
    expect(at(r, 23)).toMatchObject({ o: 200_000 });
    expect(at(r, 24)).toMatchObject({ k: 3_000_000, o: 0 });
    expect(r.drawdown.gap).toBeNull();
    expect(T(X9_EQUAL)).toBe(39);
  });

  it('RT8-P9 O0 4,799,999 leaves a one-cent shortfall at t = 23: a one-month gap [23, 24) and T = 39 still', () => {
    const r = drawn(X9_SHORT);
    expect(r.drawdown.gap).toEqual({ startMonths: 23, endMonths: 24 });
    expect(T(X9_SHORT)).toBe(39);
    expect(at(r, 24)).toEqual({ total: 3_000_000, k: 3_000_000, o: 0 });
    expect(at(r, 39)).toEqual({ total: 0, k: 0, o: 0 });
  });
});

describe('RT8-P10 X10: inflation counted from today in the 401k phase', () => {
  it('RT8-P10 O(12) within 30 of 85,350, K(12) = 500,000, K(13) = 388,000, no gap (negative control: not 400,000)', () => {
    const r = drawn(X10);
    expect(r.drawdown.gap).toBeNull();
    expect(Math.abs(at(r, 12).o - 85_350)).toBeLessThanOrEqual(30);
    expect(at(r, 12).k).toBe(500_000);
    expect(at(r, 13).k).toBe(388_000);
    expect(at(r, 13).k).not.toBe(400_000);
    const ref = rt8Reference(X10);
    expect(Math.abs(Math.round(ref.O[12]) - 85_350)).toBeLessThanOrEqual(30);
    expect(Math.round(ref.K[13])).toBe(388_000);
  });
});

describe('RT8-P11 a null pool versus a zero pool', () => {
  it('RT8-P11 O null equals O 0 (X4), K null equals K 0 (X5); both null projects nothing; both 0 gives T = F; one null differs from both null', () => {
    expect(ok(two(4_800_000, 0))).toEqual(ok(X4));
    expect(ok(two(0, 600_000, { withdrawalAge: 65 }))).toEqual(ok(X5));
    const none = drawn(two(null, null));
    expect(none.points).toEqual([]);
    expect(none.drawdown.lasts).toBeNull();
    expect(none.drawdown.gap).toBeNull();
    const zero = drawn(two(0, 0));
    expect(zero.drawdown.lasts).toMatchObject({ kind: 'until', monthsAhead: 0 });
    expect(zero.drawdown.gap).toBeNull();
    expect(at(zero, 0)).toEqual({ total: 0, k: 0, o: 0 });
    expect(ok(X4)).not.toEqual(ok(two(null, null)));
    expect(ok(X5)).not.toEqual(ok(two(null, null)));
  });
});

describe('RT8-P12 a null spend and a zero spend', () => {
  it('RT8-P12 X11: spend null is the RT1 result of the sum; each pool grown is 1,000,000 / 1,120,000 / 1,254,400 and 500,000 / 560,000 / 627,200', () => {
    const input = two(1_000_000, 500_000, { growthBp: 1200, annualSpendCents: null });
    const r = ok(input);
    expect('drawdown' in r).toBe(false);
    expect(r.points.map((p) => [p.age, p.valueCents])).toEqual([[60, 1_500_000], [61, 1_680_000], [62, 1_881_600]]);
    for (const p of r.points) expect(p.valueCents).toBe(valueAfterMonths(1_500_000, 1200, p.monthsAhead));
    expect([0, 12, 24].map((n) => valueAfterMonths(1_000_000, 1200, n))).toEqual([1_000_000, 1_120_000, 1_254_400]);
    // The other band is the total minus the 401k grown alone, which is the other pool grown alone.
    expect(r.points.map((p) => p.valueCents! - valueAfterMonths(1_000_000, 1200, p.monthsAhead)!)).toEqual([500_000, 560_000, 627_200]);
    expect(r).toEqual(ok({ ...input, k401StartCents: null }));
  });

  it('RT8-P12 spend 0: no gap and "past 100" for a positive start, the 401k band grown on its own', () => {
    const r = drawn(two(1_000_000, 500_000, { growthBp: 1200, annualSpendCents: 0 }));
    expect(r.drawdown.gap).toBeNull();
    expect(r.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
    expect(at(r, 24)).toEqual({ total: 1_881_600, k: 1_254_400, o: 627_200 });
  });
});

describe('RT8-P13 invariants', () => {
  it.each(RT8_SETS)('RT8-P13 set %s: integer non-negative bands adding to the total, K untouched before V, gap months hold money', (_n, input) => {
    const r = drawn(input);
    const age = r.ageMonths;
    const V = Math.max(0, 12 * input.withdrawalAge - age);
    const growth = (10000 + input.growthBp) / 10000;
    const k0 = input.k401StartCents ?? 0;
    r.drawdown.monthlyCents.forEach((_v, t) => {
      const { total, k, o } = at(r, t);
      for (const x of [total, k, o]) {
        expect(Number.isSafeInteger(x), `t=${t}`).toBe(true);
        expect(x, `t=${t}`).toBeGreaterThanOrEqual(0);
      }
      expect(k + o).toBe(total);
      if (t <= V) expect(Math.abs(k - Math.round(k0 * Math.pow(growth, t / 12))), `t=${t}`).toBeLessThanOrEqual(1);
    });
    const gap = r.drawdown.gap;
    if (gap !== null) {
      expect(gap.endMonths).toBe(V);
      expect(gap.startMonths).toBeLessThan(V);
      for (let t = gap.startMonths; t < gap.endMonths; t++) expect(at(r, t).total, `t=${t}`).toBeGreaterThanOrEqual(1);
    }
  });
});

/**
 * The reference for RT8-P14: a plain month-by-month loop over doubles, written apart from the implementation and with no
 * closed form. Both pools start at their sums and are multiplied by the monthly factor every month; from F on, each month
 * first withdraws (only from O before V; from K first, then O, from V on) the spend of that month, translated from today
 * by the monthly inflation factor raised to t. It keeps the unrounded pools of every month, reports the rounded clamped
 * total, the first t ≥ F whose total is ≤ 0, and the first phase-2 month whose shortfall is at least half a cent while K
 * still rounds to a cent.
 */
function rt8Reference(input: RetirementProjectionInput) {
  const [y, m] = input.today.split('-').map(Number);
  const age = y * 12 + m - (input.birthYear * 12 + input.birthMonth);
  const F = Math.max(0, 12 * input.retirementAge - age);
  const V = Math.max(0, 12 * input.withdrawalAge - age);
  const C = Math.max(0, 12 * 100 - age);
  const g = Math.pow(1 + input.growthBp / 10000, 1 / 12);
  const q = Math.pow(1 + (input.inflationBp ?? 0) / 10000, 1 / 12);
  let k = input.k401StartCents ?? 0;
  let o = (input.startCents ?? 0) - k;
  const K: number[] = [];
  const O: number[] = [];
  const totals: number[] = [];
  let gapStart: number | null = null;
  for (let t = 0; t <= C; t++) {
    K.push(k);
    O.push(o);
    const shown = Math.max(0, Math.round(k + o));
    totals.push(shown);
    if (t >= F && shown <= 0) return { K, O, totals, T: t, gapStart };
    if (t === C) break;
    if (t >= F) {
      let want = (input.annualSpendCents! / 12) * Math.pow(q, t);
      if (t >= V) {
        const fromK = k < want ? k : want;
        k -= fromK;
        want -= fromK;
      }
      const fromO = o < want ? o : want;
      o -= fromO;
      if (t < V && gapStart === null && want - fromO >= 0.5 && Math.round(K[t]) >= 1) gapStart = t;
    }
    k *= g;
    o *= g;
  }
  return { K, O, totals, T: null as number | null, gapStart };
}

describe('RT8-P14 an independent reference iteration', () => {
  it.each(RT8_SETS)('RT8-P14 set %s: total, K and O within 1 cent at every month, the same T and the same gap start', (_n, input) => {
    const r = drawn(input);
    const ref = rt8Reference(input);
    expect(r.drawdown.monthlyCents).toHaveLength(ref.totals.length);
    r.drawdown.monthlyCents.forEach((_v, t) => {
      const { total, k, o } = at(r, t);
      expect(Math.abs(total - ref.totals[t]), `total t=${t}`).toBeLessThanOrEqual(1);
      expect(Math.abs(k - Math.max(0, Math.round(ref.K[t]))), `K t=${t}`).toBeLessThanOrEqual(1);
      expect(Math.abs(o - Math.max(0, Math.round(ref.O[t]))), `O t=${t}`).toBeLessThanOrEqual(1);
    });
    const l = r.drawdown.lasts!;
    expect(l.kind === 'until' ? l.monthsAhead : null).toBe(ref.T);
    expect(r.drawdown.gap?.startMonths ?? null).toBe(ref.gapStart);
  });

  it('RT8-P14 the sample is discriminating: some month has round(K) + round(O) ≠ round(K + O), and the total there is the rounded sum', () => {
    const away = (x: number) => Math.abs((x - Math.floor(x)) - 0.5) > 0.01; // clear of a half, so reference dust cannot flip it
    let found = 0;
    for (const [, input] of RT8_SETS) {
      const r = drawn(input);
      const ref = rt8Reference(input);
      r.drawdown.monthlyCents.forEach((_v, t) => {
        const K = ref.K[t];
        const O = ref.O[t];
        if (!away(K) || !away(O) || !away(K + O)) return;
        if (Math.round(K) + Math.round(O) === Math.round(K + O)) return;
        found++;
        expect(at(r, t).total, `t=${t}`).toBe(Math.round(K + O));
        expect(at(r, t).total, `t=${t}`).not.toBe(Math.round(K) + Math.round(O));
      });
    }
    expect(found).toBeGreaterThan(0);
  });
});

describe('RT8-P15 overflow, refusals and the cap', () => {
  it('RT8-P15 a start near 9,000,000,000,000,000 at 2500 bp is the unknown result with no gap and no throw', () => {
    const input = base({
      birthYear: 2000, birthMonth: 1, startCents: 9_000_000_000_000_000, k401StartCents: 4_000_000_000_000_000, growthBp: 2500,
      annualSpendCents: 1_200_000,
    });
    const r = drawn(input);
    expect(r.drawdown.lasts).toBeNull();
    expect(r.drawdown.gap).toBeNull();
    expect(r.drawdown.monthlyCents).toEqual([]);
    expect(r.drawdown.monthlyK401Cents).toEqual([]);
    expect(r.points.slice(1).every((p) => p.valueCents === null)).toBe(true);
  });

  it('RT8-P15 age order, a future birth and a malformed today are refused exactly as before', () => {
    expect(projectRetirement(two(1_000_000, 1_000_000, { retirementAge: 63 }))).toEqual({ ok: false, reason: 'age-order' });
    expect(projectRetirement(two(1_000_000, 1_000_000, { birthYear: 2027, birthMonth: 1 }))).toEqual({ ok: false, reason: 'invalid-birth' });
    expect(projectRetirement(two(1_000_000, 1_000_000, { today: '2026-13-01' }))).toEqual({ ok: false, reason: 'invalid-today' });
  });

  it('RT8-P15 the gap end never exceeds the cap month: a 401k only with the withdrawal age at 100', () => {
    const r = drawn(two(4_800_000, null, { withdrawalAge: 100 }));
    expect(r.drawdown.capMonths).toBe(480);
    expect(r.drawdown.gap).toEqual({ startMonths: 0, endMonths: 480 });
    expect(r.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
    expect(r.drawdown.gap!.endMonths).toBeLessThanOrEqual(r.drawdown.capMonths);
  });
});
