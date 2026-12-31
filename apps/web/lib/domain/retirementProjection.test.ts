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
//
// RT9 — a Social Security benefit reduces the withdrawal, cases RT9-P1 to RT9-P15
// (plan/tasks/RT9-retirement-ssa-benefits/SPEC.md, GATES.md A0-1). The input gains `ssaClaimAge` and `ssaBenefits` (the
// settings' own fields). Where each fact the spec names lives:
//   - the reported total, K band and O band at month t → `drawdown.monthlyCents[t]`, `drawdown.monthlyK401Cents[t]` and
//                                                        their difference, as RT8
//   - gap start s and gap end e                         → `drawdown.gap.startMonths`, `drawdown.gap.endMonths` (e is now
//                                                        the month after the last gap month: V, or the claim month)
//   - "lasts"                                           → `drawdown.lasts`, as RT2
//   - the points                                        → `points`, as RT8
//   - whether the benefit is in force, the claim month → `drawdown.ssa` present (absent when not in force, so a result
//                                                        with no benefit deep-equals RT8's), `drawdown.ssa.claimMonths` = S
// The hand-checked literals of S1-S9 are written out below, never computed from the implementation. Several examples
// claim at 61 so that S = 12 for a sixty-year-old; 61 is outside the contract's 62-70 range (the schema and the CHECK
// refuse it), but the pure function does not range-check an age it is handed, so the examples run as the spec states them.
// Their benefit objects are built by `ssaAt`, which types the off-range key through a cast for that reason only.
//
// RT10 — where each month's spending comes from, cases RT10-P1 to RT10-P14
// (plan/tasks/RT10-retirement-tooltip-sources/SPEC.md, GATES.md A0). The drawdown gains ONE key, `monthlyDraws`, and
// nothing else on the result changes. Where each fact the spec names lives (all unrounded cents, indexed by the same t as
// `drawdown.monthlyCents`, every array that length, all four 0 before F and at E):
//   - K draw, payK(t)                                   → `drawdown.monthlyDraws.k401[t]`
//   - SSA, the FULL benefit b × inflation^(t/12) (RT11; RT10 had the covered part min(b, spend/12))
//                                                     → `drawdown.monthlyDraws.ssa[t]`
//   - O draw, payO(t)                                   → `drawdown.monthlyDraws.other[t]`
//   - Uncovered, N(t) − payO(t) in a gap month          → `drawdown.monthlyDraws.uncovered[t]`
//   - per-point source amounts (the view's input)       → the sums of those arrays over n ≤ t < min(n + 12, E), rounded
//                                                        once (`yearSum` below; the view's own sums are RT10-U2..U6)
// The baseline for "nothing else changes" is `retirementDraws.baseline.fixture.json`, generated from the code at `0b3213e`
// BEFORE any RT10 edit; RT10-P1 strips exactly `drawdown.monthlyDraws` and deep-equals every set against it. The literals of
// the worked examples Z1-Z9 are written out by hand below, never computed from the implementation.
//
// RT11 — a surplus benefit is saved, and the SSA draw is the full benefit, cases RT11-P1 to RT11-P14
// (plan/tasks/RT11-retirement-ssa-full-benefit/SPEC.md, GATES.md A0: nothing is deposited before the retirement age). No
// key is added; two existing ones change meaning. Where each fact the spec names lives:
//   - the surplus-input rule (benefit in force, b > spend/12, a month max(S, F) ≤ t < E)
//                                                     → `isSurplusInput` below, from the input and the baseline's E; the
//                                                        fixture sets it picks are the literal `RT11_SURPLUS_SETS`
//   - the deposit D(t) = max(0, b − spend/12) × inflation^(t/12) from max(S, F)
//                                                     → not reported; recomputed from the input by `D` below, and seen in
//                                                        `drawdown.monthlyCents` (Other = total − 401k band) growing
//   - the full benefit of month t, B(t)              → `drawdown.monthlyDraws.ssa[t]` (0 before max(S, F) and at E)
//   - the SSA window of a point n, |A|, and its cents → the view's (`windowSsa` in lib/retirementView.ts, RT11-U*); here
//                                                        the window sum is `yearSum(monthlyDraws.ssa, n, E)`, rounded once
// Superseded RT9/RT10 assertions (SPEC "Superseded assertions" 1-8) are edited in place and marked "RT11 (superseded
// entry N)". No RT9_SETS entry has a benefit above the monthly spend, so RT9-P12 and RT9-P13 are unedited. The worked
// examples A1-A10 and their hand-checked literals are below; none is computed from the implementation.

import { readFileSync } from 'node:fs';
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

// ─── RT9: a Social Security benefit reduces the withdrawal ─────────────────────────────────────

/** A benefits object with every key null except the given ages' monthly cents (see the header on age 61). */
const ssaAt = (amounts: Record<number, number | null>): NonNullable<RetirementProjectionInput['ssaBenefits']> => {
  const out: Record<string, number | null> = { age62: null, age63: null, age64: null, age65: null, age66: null, age67: null, age68: null, age69: null, age70: null };
  for (const [age, cents] of Object.entries(amounts)) out[`age${age}`] = cents;
  return out as unknown as NonNullable<RetirementProjectionInput['ssaBenefits']>;
};
/** The same input with a claim age and its one typed amount. */
const claim = (input: RetirementProjectionInput, age: number, cents: number | null): RetirementProjectionInput =>
  ({ ...input, ssaClaimAge: age, ssaBenefits: ssaAt({ [age]: cents }) });
/** Every point as [age, total]. */
const pairs = (r: ReturnType<typeof drawn>) => r.points.map((p) => [p.age, p.valueCents]);

const S1_BASE = dd({ withdrawalAge: 60, startCents: 6_000_000, annualSpendCents: 2_400_000 });
const S1 = claim(S1_BASE, 62, 80_000);
const S2 = claim(X1, 61, 200_000);
const S3 = claim(X3, 62, 100_000);
const S4 = claim(X8, 62, 40_000);
const S5 = claim(dd({ withdrawalAge: 60, startCents: 2_000_000, inflationBp: 1200, annualSpendCents: 1_200_000 }), 61, 40_000);
const S6_BASE = dd({ withdrawalAge: 60, startCents: 2_400_000, annualSpendCents: 1_200_000 });
const S6_EQUAL = claim(S6_BASE, 61, 100_000);
const S6_SHORT = claim(S6_BASE, 61, 99_999);
const S7 = claim(X4, 61, 100_000);
const S8E_BASE = dd({ withdrawalAge: 60, startCents: 600_000, annualSpendCents: 2_400_000 });
const S8E = claim(S8E_BASE, 62, 80_000);
const S9_BASE = dd({ retirementAge: 65, withdrawalAge: 65, startCents: 6_000_000, annualSpendCents: 2_400_000 });
const S9 = claim(S9_BASE, 62, 80_000);
// RT9-P11: a claim before V with a partial phase-3 month. K0 450,000, O0 3,650,000, ages 60/62, claim 61 at 100,000.
const P11 = claim(two(450_000, 3_650_000), 61, 100_000);
const S_LONG = claim(X_LONG, 67, 150_000);
const RT9_SETS = [
  ['S1', S1], ['S2', S2], ['S3', S3], ['S4', S4], ['S5', S5], ['S6 equal', S6_EQUAL], ['S6 short', S6_SHORT], ['S7', S7],
  ['S8e', S8E], ['S9', S9], ['P11', P11], ['the long horizon', S_LONG],
  ['claim at the retirement age, growth and inflation', claim(two(2_000_000, 3_000_000, { growthBp: 500, inflationBp: 250 }), 62, 120_000)],
  ['S = 0, already 62', claim(dd({ birthYear: 1964, withdrawalAge: 62, startCents: 3_000_000, k401StartCents: 1_000_000, annualSpendCents: 2_400_000 }), 62, 50_000)],
] as const;

/** The result with the RT9 `ssa` fact removed, for "every other fact equals the baseline" comparisons. */
const withoutSsa = (r: ReturnType<typeof drawn>) => {
  const { ssa: _ssa, ...rest } = r.drawdown;
  return { ...r, drawdown: rest };
};

describe('RT9-P1 S1: claim after retirement, single pool', () => {
  it('RT9-P1 T = 34 ("October 2029"), four points, O(24) = 1,200,000, no gap, the benefit in force from month 24', () => {
    const r = drawn(S1);
    expect(r.drawdown.ssa).toEqual({ claimAge: 62, monthlyCents: 80_000, claimMonths: 24 });
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 34, ageMonths: 754, year: 2029, month: 10 });
    expect(pairs(r)).toEqual([[60, 6_000_000], [61, 3_600_000], [62, 1_200_000], [754 / 12, 0]]);
    expect(r.drawdown.monthlyCents[24]).toBe(1_200_000);
    expect(r.drawdown.monthlyCents[25]).toBe(1_080_000); // net 120,000 from the claim month
    expect(r.drawdown.gap).toBeNull();
    // Negative controls: the benefit ignored gives T = 30 ("June 2029"); applied from t = 0 gives T = 50 and O(24) 3,600,000.
    expect(drawn(S1_BASE).drawdown.lasts).toMatchObject({ monthsAhead: 30, year: 2029, month: 6 });
    expect(r.drawdown.lasts).not.toMatchObject({ monthsAhead: 30 });
    expect(r.drawdown.lasts).not.toMatchObject({ monthsAhead: 50 });
    expect(r.drawdown.monthlyCents[24]).not.toBe(3_600_000);
  });
});

describe('RT9-P2 S2: the benefit closes an RT8 gap and the money lasts past 100', () => {
  it('RT9-P2 gap [5, 12), "past 100", 41 points, total 10,000,000 from age 61 on, K never drawn', () => {
    const r = drawn(S2);
    expect(r.drawdown.ssa).toEqual({ claimAge: 61, monthlyCents: 200_000, claimMonths: 12 });
    expect(r.drawdown.gap).toEqual({ startMonths: 5, endMonths: 12 });
    expect(r.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
    expect(r.points).toHaveLength(41);
    expect(triples(r)[0]).toEqual([60, 11_000_000, 10_000_000, 1_000_000]);
    for (const row of triples(r).slice(1)) expect(row.slice(1)).toEqual([10_000_000, 10_000_000, 0]);
    expect(r.points[40].age).toBe(100);
    for (let t = 5; t < r.drawdown.monthlyCents.length; t++) expect(at(r, t), `t=${t}`).toEqual({ total: 10_000_000, k: 10_000_000, o: 0 });
    // Negative controls: the gap does not run to V = 24; "lasts" is not "until"; the benefit ignored is RT8 X1 (T = 74).
    expect(r.drawdown.gap!.endMonths).not.toBe(24);
    expect(r.drawdown.lasts!.kind).not.toBe('until');
    expect(drawn(X1).drawdown.lasts).toMatchObject({ monthsAhead: 74 });
  });
});

describe('RT9-P3 S3: claim exactly at the withdrawal age, partial benefit, two pools', () => {
  it('RT9-P3 net from t = 24, T = 56 ("August 2031"), six points with per-pool values, no gap', () => {
    const r = drawn(S3);
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 56, ageMonths: 776, year: 2031, month: 8 });
    expect(triples(r)).toEqual([
      [60, 8_000_000, 3_000_000, 5_000_000],
      [61, 5_600_000, 3_000_000, 2_600_000],
      [62, 3_200_000, 3_000_000, 200_000],
      [63, 2_000_000, 1_800_000, 200_000],
      [64, 800_000, 600_000, 200_000],
      [776 / 12, 0, 0, 0],
    ]);
    expect(r.drawdown.gap).toBeNull();
    // The claim month is exactly 24: K(24) untouched, K(25) one net payment lower (not the full spend, not early).
    expect(at(r, 24)).toEqual({ total: 3_200_000, k: 3_000_000, o: 200_000 });
    expect(at(r, 25).k).toBe(2_900_000);
    expect(at(r, 23).o).toBe(400_000);
    // Negative control: the benefit ignored is RT8 X3, T = 40.
    expect(r.drawdown.lasts).not.toMatchObject({ monthsAhead: 40 });
    expect(drawn(X3).drawdown.lasts).toMatchObject({ monthsAhead: 40 });
  });
});

describe('RT9-P4 S4: already claiming', () => {
  it('RT9-P4 a claim age behind today applies from t = 0; the partial month at t = 16; T = 50 ("February 2031"); seven points', () => {
    const r = drawn(S4);
    expect(r.drawdown.ssa).toEqual({ claimAge: 62, monthlyCents: 40_000, claimMonths: -59 });
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 50, ageMonths: 853, year: 2031, month: 2 });
    expect(at(r, 16)).toEqual({ total: 2_040_000, k: 40_000, o: 2_000_000 });
    expect(at(r, 17)).toEqual({ total: 1_980_000, k: 0, o: 1_980_000 });
    expect(triples(r)).toEqual([
      [803 / 12, 3_000_000, 1_000_000, 2_000_000],
      [67, 2_940_000, 940_000, 2_000_000],
      [68, 2_220_000, 220_000, 2_000_000],
      [69, 1_500_000, 0, 1_500_000],
      [70, 780_000, 0, 780_000],
      [71, 60_000, 0, 60_000],
      [853 / 12, 0, 0, 0],
    ]);
    expect(r.drawdown.gap).toBeNull();
    // Negative control: the claim ignored because S < 0 would be RT8 X8, T = 30.
    expect(r.drawdown.lasts).not.toMatchObject({ monthsAhead: 30 });
    expect(drawn(X8).drawdown.lasts).toMatchObject({ monthsAhead: 30 });
  });
});

describe('RT9-P5 S5: the benefit inflates from today with the spend', () => {
  it('RT9-P5 O(12) ≈ 735,350, the net at t = 12 is 67,200, O(13) ≈ 668,150; the reference agrees', () => {
    const r = drawn(S5);
    const ref = rt9Reference(S5);
    expect(Math.abs(r.drawdown.monthlyCents[12] - 735_350)).toBeLessThanOrEqual(30);
    expect(Math.abs(r.drawdown.monthlyCents[13] - 668_150)).toBeLessThanOrEqual(30);
    expect(Math.abs(r.drawdown.monthlyCents[12] - r.drawdown.monthlyCents[13] - 67_200)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.drawdown.monthlyCents[12] - Math.round(ref.O[12]))).toBeLessThanOrEqual(1);
    expect(Math.abs(r.drawdown.monthlyCents[13] - Math.round(ref.O[13]))).toBeLessThanOrEqual(1);
    // Negative controls: uninflated (net 72,000 → about 663,350), inflated from the claim month (net 60,000 → about
    // 675,350), ignored (about 623,350).
    for (const wrong of [663_350, 675_350, 623_350]) expect(Math.abs(r.drawdown.monthlyCents[13] - wrong)).toBeGreaterThan(1000);
  });
});

describe('RT9-P6 S6: a benefit equal to the spend, and one cent short', () => {
  it('RT9-P6 equal: exactly 1,200,000 at every age from 61 to 100, "past 100", 41 points (no float dust)', () => {
    const r = drawn(S6_EQUAL);
    expect(r.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
    expect(pairs(r)[0]).toEqual([60, 2_400_000]);
    expect(r.points).toHaveLength(41);
    for (const [, v] of pairs(r).slice(1)) expect(v).toBe(1_200_000);
    for (let t = 12; t < r.drawdown.monthlyCents.length; t++) expect(r.drawdown.monthlyCents[t]).toBe(1_200_000);
  });

  it('RT9-P6 one cent short: 468 one-cent payments leave 1,199,532 at age 100, still "past 100" (negative control)', () => {
    const r = drawn(S6_SHORT);
    expect(r.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
    expect(r.points[40]).toMatchObject({ age: 100, valueCents: 1_199_532 });
    expect(r.points[40].valueCents).not.toBe(1_200_000);
  });
});

describe('RT9-P7 S7: a partial benefit does not close the gap', () => {
  it('RT9-P7 gap [0, 24) unchanged, T = 72 ("December 2032"), seven points', () => {
    const r = drawn(S7);
    expect(r.drawdown.gap).toEqual({ startMonths: 0, endMonths: 24 });
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 72, ageMonths: 792, year: 2032, month: 12 });
    expect(pairs(r)).toEqual([
      [60, 4_800_000], [61, 4_800_000], [62, 4_800_000], [63, 3_600_000], [64, 2_400_000], [65, 1_200_000], [66, 0],
    ]);
    // Negative control: the gap is not shortened to the claim month.
    expect(r.drawdown.gap!.endMonths).not.toBe(12);
  });
});

describe('RT9-P8 S8: no benefit in force, nothing moves', () => {
  const baseline = ok(X3);
  it('RT9-P8 (a) claim 65 with its amount blank and 62 / 70 filled deep-equals RT8 X3 (no fallback to a neighbour)', () => {
    const r = ok({ ...X3, ssaClaimAge: 65, ssaBenefits: ssaAt({ 62: 100_000, 70: 150_000 }) });
    expect(r).toEqual(baseline);
    expect(r.drawdown?.ssa).toBeUndefined();
  });
  it('RT9-P8 (b) amounts filled, claim age null, deep-equals RT8 X3', () => {
    expect(ok({ ...X3, ssaClaimAge: null, ssaBenefits: ssaAt({ 62: 100_000, 65: 120_000, 70: 150_000 }) })).toEqual(baseline);
  });
  it('RT9-P8 (c) claim 62 with a stored 0 deep-equals RT8 X3 and is not in force', () => {
    const r = ok(claim(X3, 62, 0));
    expect(r).toEqual(baseline);
    expect(r.drawdown?.ssa).toBeUndefined();
  });
  it('RT9-P8 (d) spend null with claim 62 and 100,000 deep-equals RT1: no drawdown key at all', () => {
    const rt1 = ok({ ...X3, annualSpendCents: null });
    const r = ok(claim({ ...X3, annualSpendCents: null }, 62, 100_000));
    expect(r).toEqual(rt1);
    expect('drawdown' in r).toBe(false);
  });
  it('RT9-P8 (e) money runs out before the claim month: every fact is RT8 X5\'s, T = 3, the claim beyond the end', () => {
    const r = drawn(S8E);
    expect(withoutSsa(r)).toEqual(drawn(S8E_BASE));
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 3, ageMonths: 723, year: 2027, month: 3 });
    expect(r.drawdown.ssa!.claimMonths).toBeGreaterThan(r.drawdown.endMonths!);
  });
});

describe('RT9-P9 S9: claim before the retirement age; the benefit is not banked', () => {
  it('RT9-P9 nothing withdrawn before F = 60, O(60) exactly 6,000,000, T = 110 ("February 2036"), eleven points', () => {
    const r = drawn(S9);
    for (let t = 0; t <= 60; t++) expect(r.drawdown.monthlyCents[t], `t=${t}`).toBe(6_000_000);
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 110, ageMonths: 830, year: 2036, month: 2 });
    expect(pairs(r)).toEqual([
      [60, 6_000_000], [61, 6_000_000], [62, 6_000_000], [63, 6_000_000], [64, 6_000_000], [65, 6_000_000],
      [66, 4_560_000], [67, 3_120_000], [68, 1_680_000], [69, 240_000], [830 / 12, 0],
    ]);
    // Negative controls: the benefit ignored gives T = 90; banked benefit months would push T past 110.
    expect(drawn(S9_BASE).drawdown.lasts).toMatchObject({ monthsAhead: 90 });
    expect(r.drawdown.lasts).not.toMatchObject({ monthsAhead: 90 });
  });
});

describe('RT9-P10 the gap end rule', () => {
  // K present, O absent, ages 60 / 62 (V = 24), claim 61 (S = 12), no growth or inflation.
  const kOnly = (spend: number, benefit: number, over: Partial<RetirementProjectionInput> = {}) =>
    drawn(claim(two(4_800_000, null, { annualSpendCents: spend, ...over }), 61, benefit));
  it('RT9-P10 the end is V when the net stays positive to V, and the claim month when the benefit takes it to 0 first', () => {
    expect(drawn(S7).drawdown.gap).toEqual({ startMonths: 0, endMonths: 24 });
    expect(drawn(S2).drawdown.gap).toEqual({ startMonths: 5, endMonths: 12 });
    expect(kOnly(1_200_000, 100_000).drawdown.gap).toEqual({ startMonths: 0, endMonths: 12 });
  });
  it('RT9-P10 a net below half a cent is not a gap month; a net of one cent is', () => {
    // Yearly spend 1,200,004: the monthly spend is 100,000.33, so a 100,000 benefit leaves 0.33 of a cent.
    expect(kOnly(1_200_004, 100_000).drawdown.gap).toEqual({ startMonths: 0, endMonths: 12 });
    // A 99,999 benefit on a 100,000 monthly spend leaves exactly one cent: every month to V is a gap month.
    expect(kOnly(1_200_000, 99_999).drawdown.gap).toEqual({ startMonths: 0, endMonths: 24 });
  });
  it('RT9-P10 the gap is one run: a sub-half-cent net that inflates back above half a cent before V starts no second run', () => {
    // At 2500 bp the 0.33-cent net passes half a cent near t = 22, still before V = 24; the reported gap stays [0, 12).
    const r = kOnly(1_200_004, 100_000, { inflationBp: 2500 });
    expect(r.drawdown.gap).toEqual({ startMonths: 0, endMonths: 12 });
    expect(rt9Reference(claim(two(4_800_000, null, { annualSpendCents: 1_200_004, inflationBp: 2500 }), 61, 100_000)).gap).toEqual({ s: 0, e: 12 });
  });
});

describe('RT9-P11 two-pool order with a benefit', () => {
  it('RT9-P11 K untouched before V, K first from V, the partial month at t = 28 completed from O, T = 29, no gap', () => {
    const r = drawn(P11);
    for (let t = 0; t <= 24; t++) expect(at(r, t).k, `t=${t}`).toBe(450_000);
    expect(at(r, 12)).toEqual({ total: 1_700_000, k: 450_000, o: 1_250_000 });
    expect(at(r, 24)).toEqual({ total: 500_000, k: 450_000, o: 50_000 });
    expect(at(r, 25)).toEqual({ total: 400_000, k: 350_000, o: 50_000 });
    expect(at(r, 28)).toEqual({ total: 100_000, k: 50_000, o: 50_000 });
    expect(at(r, 29)).toEqual({ total: 0, k: 0, o: 0 });
    expect(r.drawdown.lasts).toMatchObject({ kind: 'until', monthsAhead: 29 });
    expect(r.drawdown.gap).toBeNull();
    // Negative control: paying K and O in step from V would leave O(25) below 50,000.
    expect(at(r, 25).o).not.toBeLessThan(50_000);
  });
});

/** The same input with no benefit, for "the benefit never lowers a total". */
const noBenefit = (input: RetirementProjectionInput): RetirementProjectionInput => ({ ...input, ssaClaimAge: null });

describe('RT9-P12 invariants', () => {
  it.each(RT9_SETS)('RT9-P12 set %s: integer non-negative bands, bands add to the total, never below the no-benefit total, never above growth-only, K untouched before V', (_n, input) => {
    const r = drawn(input);
    const without = drawn(noBenefit(input));
    const V = Math.max(0, 12 * input.withdrawalAge - r.ageMonths);
    const growth = (10000 + input.growthBp) / 10000;
    const k0 = input.k401StartCents ?? 0;
    r.drawdown.monthlyCents.forEach((_v, t) => {
      const { total, k, o } = at(r, t);
      for (const x of [total, k, o]) {
        expect(Number.isSafeInteger(x), `t=${t}`).toBe(true);
        expect(x, `t=${t}`).toBeGreaterThanOrEqual(0);
      }
      expect(k + o).toBe(total);
      const before = t < without.drawdown.monthlyCents.length ? without.drawdown.monthlyCents[t] : 0;
      expect(total, `t=${t}`).toBeGreaterThanOrEqual(before - 1);
      expect(total, `t=${t}`).toBeLessThanOrEqual(Math.round(input.startCents! * Math.pow(growth, t / 12)) + 1);
      if (t <= V) expect(Math.abs(k - Math.round(k0 * Math.pow(growth, t / 12))), `t=${t}`).toBeLessThanOrEqual(1);
    });
  });
});

/**
 * The reference for RT9-P13: a plain month-by-month loop over doubles, written apart from the implementation. It keeps two
 * pools and, from F on, withdraws the month's net: before the claim month the spend translated from today by the monthly
 * inflation factor; from the claim month on, the spend minus the benefit (both monthly, today's dollars), floored at zero,
 * translated the same way. Before V only O pays; from V, K first, then O. The gap is the run of phase-2 months whose
 * shortfall is at least half a cent while K still rounds to a cent, ending at its first month that is not one (or at V).
 */
function rt9Reference(input: RetirementProjectionInput) {
  const [y, m] = input.today.split('-').map(Number);
  const age = y * 12 + m - (input.birthYear * 12 + input.birthMonth);
  const F = Math.max(0, 12 * input.retirementAge - age);
  const V = Math.max(0, 12 * input.withdrawalAge - age);
  const C = Math.max(0, 12 * 100 - age);
  const claimAge = input.ssaClaimAge ?? null;
  const b = claimAge === null ? null : ((input.ssaBenefits as Record<string, number | null> | null | undefined)?.[`age${claimAge}`] ?? null);
  const S = claimAge === null ? Infinity : 12 * claimAge - age;
  const g = Math.pow(1 + input.growthBp / 10000, 1 / 12);
  const q = Math.pow(1 + (input.inflationBp ?? 0) / 10000, 1 / 12);
  let k = input.k401StartCents ?? 0;
  let o = (input.startCents ?? 0) - k;
  const K: number[] = [];
  const O: number[] = [];
  const totals: number[] = [];
  let s: number | null = null;
  let e: number | null = null;
  for (let t = 0; t <= C; t++) {
    K.push(k);
    O.push(o);
    const shown = Math.max(0, Math.round(k + o));
    totals.push(shown);
    if (t >= F && shown <= 0) return { K, O, totals, T: t as number | null, gap: s === null ? null : { s, e: e ?? V } };
    if (t === C) break;
    if (t >= F) {
      let perMonth = input.annualSpendCents! / 12;
      if (b !== null && b > 0 && t >= S) perMonth = perMonth > b ? perMonth - b : 0;
      let want = perMonth * Math.pow(q, t);
      if (t >= V) {
        const fromK = k < want ? k : want;
        k -= fromK;
        want -= fromK;
      }
      const fromO = o < want ? o : want;
      o -= fromO;
      if (t < V) {
        const short = want - fromO >= 0.5 && Math.round(K[t]) >= 1;
        if (s === null && short) s = t;
        else if (s !== null && e === null && !short) e = t;
      }
    }
    k *= g;
    o *= g;
  }
  return { K, O, totals, T: null as number | null, gap: s === null ? null : { s, e: e ?? Math.min(V, C) } };
}

describe('RT9-P13 an independent reference iteration', () => {
  it.each(RT9_SETS)('RT9-P13 set %s: total, K and O within 1 cent at every month, the same T, gap start and gap end', (_n, input) => {
    const r = drawn(input);
    const ref = rt9Reference(input);
    expect(r.drawdown.monthlyCents).toHaveLength(ref.totals.length);
    r.drawdown.monthlyCents.forEach((_v, t) => {
      const { total, k, o } = at(r, t);
      expect(Math.abs(total - ref.totals[t]), `total t=${t}`).toBeLessThanOrEqual(1);
      expect(Math.abs(k - Math.max(0, Math.round(ref.K[t]))), `K t=${t}`).toBeLessThanOrEqual(1);
      expect(Math.abs(o - Math.max(0, Math.round(ref.O[t]))), `O t=${t}`).toBeLessThanOrEqual(1);
    });
    const l = r.drawdown.lasts!;
    expect(l.kind === 'until' ? l.monthsAhead : null).toBe(ref.T);
    const gap = r.drawdown.gap;
    expect(gap === null ? null : { s: gap.startMonths, e: gap.endMonths }).toEqual(ref.gap);
  });
});

describe('RT9-P14 no spend and spend 0', () => {
  it('RT9-P14 spend null with a claim and an amount deep-equals RT1, so the benefit is not in force', () => {
    const rt1 = ok(dd({ startCents: 3_000_000 }));
    const r = ok(claim(dd({ startCents: 3_000_000 }), 62, 100_000));
    expect(r).toEqual(rt1);
    expect(r.drawdown).toBeUndefined();
  });
  it('RT9-P14 spend 0 with a benefit lasts past 100 for a positive start, with no gap, and withdraws nothing', () => {
    const r = drawn(claim(two(1_000_000, 500_000, { annualSpendCents: 0 }), 62, 100_000));
    expect(r.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
    expect(r.drawdown.gap).toBeNull();
    // RT11 (superseded entry 1): nothing is withdrawn, but from the claim month S = 24 the whole benefit is surplus and is
    // saved into the other investments, so the total stays 1,500,000 up to S and then rises by 100,000 a month.
    r.drawdown.monthlyCents.forEach((v, t) => expect(v, `t=${t}`).toBe(t <= 24 ? 1_500_000 : 1_500_000 + 100_000 * (t - 24)));
  });
});

describe('RT9-P15 failures and overflow', () => {
  it('RT9-P15 age order, an invalid birth and an invalid today are refused as before with a benefit', () => {
    expect(projectRetirement(claim(two(1_000_000, 1_000_000, { retirementAge: 63 }), 62, 100_000))).toEqual({ ok: false, reason: 'age-order' });
    expect(projectRetirement(claim(two(1_000_000, 1_000_000, { birthYear: 2027, birthMonth: 1 }), 62, 100_000))).toEqual({ ok: false, reason: 'invalid-birth' });
    expect(projectRetirement(claim(two(1_000_000, 1_000_000, { today: '2026-13-01' }), 62, 100_000))).toEqual({ ok: false, reason: 'invalid-today' });
  });
  it('RT9-P15 a start near 9,000,000,000,000,000 at 2500 bp is the unknown result with no gap and no throw', () => {
    const input = claim(base({
      birthYear: 2000, birthMonth: 1, startCents: 9_000_000_000_000_000, k401StartCents: 4_000_000_000_000_000, growthBp: 2500,
      annualSpendCents: 1_200_000,
    }), 62, 1_000_000);
    const r = drawn(input);
    expect(r.drawdown.lasts).toBeNull();
    expect(r.drawdown.gap).toBeNull();
    expect(r.drawdown.monthlyCents).toEqual([]);
    expect(r.points.slice(1).every((p) => p.valueCents === null)).toBe(true);
  });
});

// ─── RT10: where each month's spending comes from ────────────────────────────────────────────

/** The baseline fixture: every set's full result at `0b3213e`, before RT10 (see the header). */
interface BaselineFixture {
  baseSha: string;
  projection: { name: string; input: RetirementProjectionInput; result: unknown }[];
  view: { name: string; input: unknown; result: unknown }[];
}
const FIXTURE_TEXT = readFileSync(new URL('./retirementDraws.baseline.fixture.json', import.meta.url), 'utf8');
const FIXTURE = JSON.parse(FIXTURE_TEXT) as BaselineFixture;
/** The keys RT10 adds to a projection result, and the only ones RT10-P1 strips. */
const RT10_DRAWDOWN_KEYS = ['monthlyDraws'] as const;
const stripRt10 = (r: ReturnType<typeof projectRetirement>) => {
  if (!r.ok || r.drawdown === undefined) return r;
  const drawdown: Record<string, unknown> = { ...r.drawdown };
  for (const k of RT10_DRAWDOWN_KEYS) delete drawdown[k];
  return { ...r, drawdown };
};

const Z1 = X3;
const Z2 = claim(two(600_000, 3_000_000, { birthYear: 1964, retirementAge: 62, withdrawalAge: 62, annualSpendCents: 1_800_000 }), 62, 50_000);
const Z3 = claim(two(null, 1_000_000, { birthYear: 1964, retirementAge: 62, withdrawalAge: 62, annualSpendCents: 1_200_000 }), 62, 150_000);
const Z4 = X1;
const Z4B = claim(X1, 62, 100_000);
const Z5 = two(null, 10_000_000, { withdrawalAge: 60, inflationBp: 1200, annualSpendCents: 1_200_000 });
const Z6 = two(null, 5_000_000, { birthYear: 1967, birthMonth: 6, withdrawalAge: 60 });
const Z6_LATE = two(null, 5_000_000, { birthYear: 1967, birthMonth: 6, retirementAge: 62, withdrawalAge: 62 });
const Z7 = X5_PARTIAL;
/** A claim age behind today (birth 1960-01, age 66 years 11 months) with the retirement age still ahead (F = 13). */
const CLAIM_BEHIND_F = claim(two(1_000_000, 2_000_000, { birthYear: 1960, birthMonth: 1, retirementAge: 68, withdrawalAge: 68 }), 62, 60_000);
const RT10_SETS = [
  ['Z1', Z1], ['Z2', Z2], ['Z3', Z3], ['Z4', Z4], ['Z4b', Z4B], ['Z5', Z5], ['Z6', Z6], ['Z6 late', Z6_LATE], ['Z7', Z7],
  ['X2', X2], ['X4', X4], ['X5', X5], ['X6', X6], ['X7', X7], ['X8', X8], ['X8 ahead', X8_AHEAD], ['X9 equal', X9_EQUAL],
  ['X9 short', X9_SHORT], ['X10', X10], ['the long horizon', X_LONG], ['S2', S2], ['S3', S3], ['S4', S4], ['S5', S5],
  ['S9', S9], ['S long', S_LONG], ['claim behind today, F ahead', CLAIM_BEHIND_F],
] as const;

/** The four amounts of month t. */
const draw = (r: ReturnType<typeof drawn>, t: number) => {
  const d = r.drawdown.monthlyDraws;
  return { k: d.k401[t], s: d.ssa[t], o: d.other[t], u: d.uncovered[t] };
};
/** A source's year from month n: the unrounded amounts of n ≤ t < min(n + 12, E), rounded once. */
const yearSum = (a: readonly number[], n: number, e: number) => {
  let s = 0;
  for (let t = n; t < Math.min(n + 12, e); t++) s += a[t];
  return Math.round(s);
};
/** The full spend due at month t, W(t) = (spend/12) × inflation^(t/12). */
const W = (input: RetirementProjectionInput, t: number) =>
  (input.annualSpendCents! / 12) * Math.pow((10000 + (input.inflationBp ?? 0)) / 10000, t / 12);
/** RT11: today's age in whole months, F and S of an input, recomputed from the input alone (never read off a result). */
const ageMonthsOf = (input: RetirementProjectionInput) => {
  const [y, m] = input.today.split('-').map(Number);
  return y * 12 + m - (input.birthYear * 12 + input.birthMonth);
};
const typedOf = (input: RetirementProjectionInput): number | null =>
  input.ssaClaimAge == null ? null : ((input.ssaBenefits as Record<string, number | null> | null | undefined)?.[`age${input.ssaClaimAge}`] ?? null);
/** RT11: the benefit is in force (a claim age, a typed amount above 0 for it, a spend). */
const inForceOf = (input: RetirementProjectionInput) => {
  const b = typedOf(input);
  return b !== null && b > 0 && input.annualSpendCents != null;
};
/** RT11: max(S, F), the first month a benefit is both in force and spent. */
const firstBenefitMonth = (input: RetirementProjectionInput) => {
  const age = ageMonthsOf(input);
  return Math.max(12 * input.ssaClaimAge! - age, Math.max(0, 12 * input.retirementAge - age));
};
/** RT11: the full benefit of month t, B(t) = b × inflation^(t/12) from max(S, F), else 0. */
const B = (input: RetirementProjectionInput, t: number) =>
  inForceOf(input) && t >= firstBenefitMonth(input) ? typedOf(input)! * Math.pow((10000 + (input.inflationBp ?? 0)) / 10000, t / 12) : 0;
/** RT11: the deposit of month t, D(t) = max(0, b − spend/12) × inflation^(t/12) from max(S, F), else 0. */
const D = (input: RetirementProjectionInput, t: number) =>
  inForceOf(input) && t >= firstBenefitMonth(input)
    ? Math.max(0, typedOf(input)! - input.annualSpendCents! / 12) * Math.pow((10000 + (input.inflationBp ?? 0)) / 10000, t / 12)
    : 0;
/**
 * RT11: the fixture sets that satisfy the surplus-input rule (a benefit in force above spend/12, and a month
 * max(S, F) ≤ t < E). Written out by hand; RT11-P1 checks the rule picks exactly these. RT10-P1 skips them.
 */
const RT11_SURPLUS_SETS: readonly string[] = ['Z3 (benefit above spend)'];

describe('RT10-P1 additivity against the 0b3213e baseline', () => {
  it('RT10-P1 every fixture set, stripped of exactly `monthlyDraws`, deep-equals the baseline; the fixture is real and lacks the key', () => {
    expect(FIXTURE.baseSha).toBe('0b3213e');
    expect(FIXTURE.projection.length).toBeGreaterThanOrEqual(30);
    expect(RT10_DRAWDOWN_KEYS.length).toBeGreaterThan(0);
    for (const k of RT10_DRAWDOWN_KEYS) expect(FIXTURE_TEXT).not.toContain(`"${k}"`);
    let withDrawdown = 0;
    for (const { name, input, result } of FIXTURE.projection) {
      const r = projectRetirement(input);
      // RT11 (superseded entry 3): a surplus set saves its surplus, so its totals move; RT11-P1 compares it key by key.
      if (!RT11_SURPLUS_SETS.includes(name)) expect(stripRt10(r), name).toEqual(result);
      if (r.ok && r.drawdown !== undefined) {
        withDrawdown++;
        // The stripped key really is on the new result: a stub that adds nothing would pass the deep-equal alone.
        for (const k of RT10_DRAWDOWN_KEYS) expect(k in r.drawdown, name).toBe(true);
      }
    }
    expect(withDrawdown).toBeGreaterThanOrEqual(30);
  });
  it('RT10-P1 NEGATIVE: a result with one altered monthlyCents entry, or the new key left in, fails the comparison', () => {
    const entry = FIXTURE.projection.find((e) => e.name === 'X1 (Z4)')!;
    const r = drawn(entry.input);
    const altered = { ...r, drawdown: { ...r.drawdown, monthlyCents: r.drawdown.monthlyCents.map((v, t) => (t === 7 ? v + 1 : v)) } };
    expect(stripRt10(altered)).not.toEqual(entry.result);
    expect(r).not.toEqual(entry.result);
    expect(stripRt10(r)).toEqual(entry.result);
  });
});

describe('RT10-P2 Z1: other investments first, then the 401k, a partial last year', () => {
  it('RT10-P2 per-month K, SSA, O and Uncovered at t = 0, 11, 12, 23, 24, 35, 36, 38, 39; all 0 at t = 40 = E', () => {
    const r = drawn(Z1);
    expect(r.drawdown.endMonths).toBe(40);
    for (const a of Object.values(r.drawdown.monthlyDraws)) expect(a).toHaveLength(41);
    const expected: [number, { k: number; s: number; o: number; u: number }][] = [
      [0, { k: 0, s: 0, o: 200_000, u: 0 }], [11, { k: 0, s: 0, o: 200_000, u: 0 }], [12, { k: 0, s: 0, o: 200_000, u: 0 }],
      [23, { k: 0, s: 0, o: 200_000, u: 0 }], [24, { k: 200_000, s: 0, o: 0, u: 0 }], [35, { k: 200_000, s: 0, o: 0, u: 0 }],
      [36, { k: 200_000, s: 0, o: 0, u: 0 }], [38, { k: 200_000, s: 0, o: 0, u: 0 }], [39, { k: 0, s: 0, o: 200_000, u: 0 }],
      [40, { k: 0, s: 0, o: 0, u: 0 }],
    ];
    for (const [t, d] of expected) expect(draw(r, t), `t=${t}`).toEqual(d);
    // The pools at the points the tooltip shows: 401k 3,000,000 / other 5,000,000 (total 8,000,000) today, other
    // 2,600,000 at 61, other 200,000 at 62 (total 3,200,000), 401k 600,000 and other 200,000 at 63 (total 800,000).
    expect([0, 12, 24, 36].map((t) => [r.drawdown.monthlyCents[t], r.drawdown.monthlyK401Cents[t]])).toEqual([
      [8_000_000, 3_000_000], [5_600_000, 3_000_000], [3_200_000, 3_000_000], [800_000, 600_000],
    ]);
    expect(r.drawdown.monthlyCents[12] - r.drawdown.monthlyK401Cents[12]).toBe(2_600_000);
    expect(r.drawdown.monthlyCents[0] - r.drawdown.monthlyK401Cents[0]).toBe(5_000_000);
  });
});

describe('RT10-P3 Z4: the gap is the Uncovered line', () => {
  it('RT10-P3 Uncovered 200,000 at t = 5..23, 0 at 4 (equal is covered) and at 24; K 0 before 24; 3,800,000 over the gap', () => {
    const r = drawn(Z4);
    expect(r.drawdown.gap).toEqual({ startMonths: 5, endMonths: 24 });
    for (let t = 5; t <= 23; t++) expect(draw(r, t).u, `t=${t}`).toBe(200_000);
    expect(draw(r, 4)).toEqual({ k: 0, s: 0, o: 200_000, u: 0 });
    expect(draw(r, 24).u).toBe(0);
    for (let t = 0; t < 24; t++) expect(draw(r, t).k, `t=${t}`).toBe(0);
    expect(r.drawdown.monthlyDraws.uncovered.reduce((s, x) => s + x, 0)).toBe(3_800_000);
  });
  it('RT10-P3 NEGATIVE: Uncovered is 0 at every month outside the reported gap', () => {
    const r = drawn(Z4);
    r.drawdown.monthlyDraws.uncovered.forEach((u, t) => {
      if (t < 5 || t >= 24) expect(u, `t=${t}`).toBe(0);
    });
  });
});

describe('RT10-P4 Social Security covers only the spend', () => {
  it('RT10-P4 Z2 covers 50,000 a month through t = 35; Z3 covers 100,000 (not 150,000) and draws nothing from either pool', () => {
    const z2 = drawn(Z2);
    expect(z2.drawdown.endMonths).toBe(36);
    for (let t = 0; t <= 35; t++) expect(draw(z2, t).s, `t=${t}`).toBe(50_000);
    expect(draw(z2, 36).s).toBe(0);
    const z3 = drawn(Z3);
    expect(z3.drawdown.endMonths).toBe(456);
    expect(z3.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
    // RT11 (superseded entry 4): the SSA draw is the FULL benefit, 150,000, never the covered 100,000.
    for (let t = 0; t < 456; t++) expect(draw(z3, t), `t=${t}`).toEqual({ k: 0, s: 150_000, o: 0, u: 0 });
    expect(z3.drawdown.monthlyDraws.ssa).not.toContain(100_000);
  });
  it('RT10-P4 NEGATIVE: covered never exceeds W(t) in any set; before F it is 0 even for a claim age behind today', () => {
    for (const [name, input] of RT10_SETS) {
      const r = drawn(input);
      // RT11 (superseded entry 4): the draw never exceeds the benefit B(t), and the old bound W(t) is now W(t) + D(t).
      r.drawdown.monthlyDraws.ssa.forEach((s, t) => {
        expect(s, `${name} t=${t}`).toBeLessThanOrEqual(W(input, t) + D(input, t) + 1e-6);
        expect(s, `${name} t=${t}`).toBeLessThanOrEqual(B(input, t) + 1e-6);
      });
    }
    const r = drawn(CLAIM_BEHIND_F);
    expect(r.drawdown.ssa!.claimMonths).toBeLessThan(0);
    expect(r.drawdown.firstWithdrawalMonths).toBe(13);
    for (let t = 0; t < 13; t++) expect(draw(r, t), `t=${t}`).toEqual({ k: 0, s: 0, o: 0, u: 0 });
    expect(draw(r, 13).s).toBe(60_000);
  });
});

describe('RT10-P5 Z4b: the benefit reduces the 401k draw from the claim month', () => {
  it('RT10-P5 SSA covered 0 before t = 24 and 100,000 from it; K draws 100,000 from 24; Uncovered 0 from 24', () => {
    const r = drawn(Z4B);
    const E = r.drawdown.endMonths!;
    expect(E).toBe(124);
    for (let t = 0; t < 24; t++) expect(draw(r, t).s, `t=${t}`).toBe(0);
    for (let t = 24; t < E; t++) expect(draw(r, t), `t=${t}`).toEqual({ k: 100_000, s: 100_000, o: 0, u: 0 });
    // Before the claim month it is Z4 exactly: Other 1,000,000 then Uncovered 1,400,000 in the first year.
    expect(yearSum(r.drawdown.monthlyDraws.other, 0, E)).toBe(1_000_000);
    expect(yearSum(r.drawdown.monthlyDraws.uncovered, 0, E)).toBe(1_400_000);
  });
});

describe('RT10-P6 Z7: the money runs out mid-year', () => {
  it('RT10-P6 O pays 200,000, 200,000 and its last 100,000; the unpaid 100,000 is in no amount; Uncovered is 0', () => {
    const r = drawn(Z7);
    expect(r.drawdown.endMonths).toBe(3);
    expect(r.drawdown.gap).toBeNull();
    expect([0, 1, 2, 3].map((t) => draw(r, t))).toEqual([
      { k: 0, s: 0, o: 200_000, u: 0 }, { k: 0, s: 0, o: 200_000, u: 0 }, { k: 0, s: 0, o: 100_000, u: 0 }, { k: 0, s: 0, o: 0, u: 0 },
    ]);
    const d = r.drawdown.monthlyDraws;
    const all = [...d.k401, ...d.ssa, ...d.other, ...d.uncovered].reduce((s, x) => s + x, 0);
    expect(all).toBe(500_000);
  });
});

describe('RT10-P7 conservation', () => {
  it.each(RT10_SETS)('RT10-P7 set %s: K + SSA + O + Uncovered is W(t) within half a cent, except the final month of an "until" drawdown; never negative', (name, input) => {
    const r = drawn(input);
    const E = r.drawdown.endMonths!;
    const F = r.drawdown.firstWithdrawalMonths;
    const d = r.drawdown.monthlyDraws;
    for (const a of Object.values(d)) {
      expect(a).toHaveLength(E + 1);
      for (const x of a) expect(x, name).toBeGreaterThanOrEqual(0);
    }
    for (let t = F; t < E; t++) {
      const sum = d.k401[t] + d.ssa[t] + d.other[t] + d.uncovered[t];
      const last = r.drawdown.lasts?.kind === 'until' && t === E - 1;
      // RT11 (superseded entry 5): the four add to the spend plus the month's deposit D(t) (0 unless b > spend/12).
      if (last) expect(sum, `${name} t=${t}`).toBeLessThanOrEqual(W(input, t) + D(input, t) + 0.5);
      else expect(Math.abs(sum - W(input, t) - D(input, t)), `${name} t=${t}`).toBeLessThanOrEqual(0.5);
    }
  });
  it('RT10-P7 the sample is discriminating: in some set the final month pays strictly less than W(t)', () => {
    const short = RT10_SETS.filter(([, input]) => {
      const r = drawn(input);
      const E = r.drawdown.endMonths!;
      if (r.drawdown.lasts?.kind !== 'until' || E === 0) return false;
      const t = E - 1;
      const d = r.drawdown.monthlyDraws;
      return d.k401[t] + d.ssa[t] + d.other[t] + d.uncovered[t] < W(input, t) + D(input, t) - 0.5;
    }).map(([n]) => n);
    expect(short).toContain('Z7');
  });
});

describe('RT10-P8 the draws are the pools the projection reported', () => {
  it.each(RT10_SETS)('RT10-P8 set %s: rebuilding K and O from the start and the draws gives monthlyCents and monthlyK401Cents', (name, input) => {
    const r = drawn(input);
    const E = r.drawdown.endMonths!;
    const F = r.drawdown.firstWithdrawalMonths;
    const growth = (10000 + input.growthBp) / 10000;
    const g = Math.pow(growth, 1 / 12);
    const k0 = input.k401StartCents ?? 0;
    const o0 = input.startCents! - k0;
    const d = r.drawdown.monthlyDraws;
    const shown = (x: number) => Math.max(0, Math.round(x));
    let k = 0;
    let o = 0;
    for (let t = 0; t < E; t++) {
      if (t <= F) {
        k = k0 * Math.pow(growth, t / 12);
        o = o0 * Math.pow(growth, t / 12);
      }
      if (t < F) continue;
      k = (k - d.k401[t]) * g;
      // RT11 (superseded entry 6): the month's deposit, recomputed here from the inputs, goes into O before it grows.
      o = (o - d.other[t] + D(input, t)) * g;
      expect(shown(k + o), `${name} t=${t + 1}`).toBe(r.drawdown.monthlyCents[t + 1]);
      expect(shown(k), `${name} t=${t + 1}`).toBe(r.drawdown.monthlyK401Cents[t + 1]);
    }
  });
});

describe('RT10-P9 Uncovered lines up with the reported gap', () => {
  it('RT10-P9 Uncovered is nonzero exactly in the gap months; a benefit that closes the gap early (S2) zeroes it from gap.endMonths', () => {
    for (const input of [X1, X4, X6, X7, X8_AHEAD, X9_SHORT, S2, S7]) {
      const r = drawn(input);
      const gap = r.drawdown.gap!;
      expect(gap).not.toBeNull();
      r.drawdown.monthlyDraws.uncovered.forEach((u, t) => {
        expect(u > 0, `t=${t}`).toBe(t >= gap.startMonths && t < gap.endMonths);
      });
    }
    const s2 = drawn(S2);
    expect(s2.drawdown.gap).toEqual({ startMonths: 5, endMonths: 12 });
    for (let t = 12; t <= s2.drawdown.endMonths!; t++) expect(draw(s2, t).u, `t=${t}`).toBe(0);
    // X9 short: the one-cent shortfall at t = 23 is a gap month, and its Uncovered is that cent.
    expect(draw(drawn(X9_SHORT), 23).u).toBeCloseTo(1, 6);
  });
});

describe('RT10-P10 unknown drawdown, no start, no spend', () => {
  it('RT10-P10 an overflow start and a null start report empty draws and throw nothing; no spend has no drawdown at all', () => {
    const named = (n: string) => FIXTURE.projection.find((e) => e.name === n)!;
    for (const n of ['overflow start', 'null start']) {
      const r = drawn(named(n).input);
      expect(r.drawdown.lasts).toBeNull();
      expect(r.drawdown.monthlyDraws).toEqual({ k401: [], ssa: [], other: [], uncovered: [] });
      expect(stripRt10(r)).toEqual(named(n).result);
    }
    const none = ok(named('X11 (no spend)').input);
    expect('drawdown' in none).toBe(false);
    expect(none).toEqual(named('X11 (no spend)').result);
  });
});

describe('RT10-P11 empty and boundary', () => {
  it('RT10-P11 spend 0 draws nothing; start 0 with a spend has E = F and no draw; the month at E never draws', () => {
    const zero = drawn(two(1_000_000, 500_000, { annualSpendCents: 0 }));
    for (const a of Object.values(zero.drawdown.monthlyDraws)) expect(a.every((x: number) => x === 0)).toBe(true);
    for (const input of [two(0, 0), two(0, 0, { birthYear: 1967 })]) {
      const r = drawn(input);
      expect(r.drawdown.endMonths).toBe(r.drawdown.firstWithdrawalMonths);
      for (const a of Object.values(r.drawdown.monthlyDraws)) expect(a.every((x: number) => x === 0)).toBe(true);
    }
    for (const [name, input] of RT10_SETS) {
      const r = drawn(input);
      expect(draw(r, r.drawdown.endMonths!), name).toEqual({ k: 0, s: 0, o: 0, u: 0 });
    }
  });
});

/**
 * The reference for RT10-P12: a plain month-by-month loop over doubles, written apart from the implementation and with no
 * closed form: the pools grow by the monthly factor every month, and the spend and the benefit are inflated by multiplying
 * a running factor by the monthly inflation step. From F it withdraws the month's net: the spend, or after the claim month
 * the spend minus the benefit floored at zero, both monthly in today's dollars; before V only O pays, from V K first, then
 * O. Social Security's amount of a claimed month is the FULL benefit (RT11, superseded entry 7; RT10 had min(benefit,
 * spend/12)); the pools here carry no deposit, so this reference is only used where the four amounts agree without one. A phase-2 month whose shortfall is at least half a
 * cent while K still rounds to a cent is a gap month; the gap is one run, ended by its first month that is not one.
 */
function rt10Reference(input: RetirementProjectionInput) {
  const [y, m] = input.today.split('-').map(Number);
  const ageMonths = y * 12 + m - (input.birthYear * 12 + input.birthMonth);
  const F = Math.max(0, 12 * input.retirementAge - ageMonths);
  const V = Math.max(0, 12 * input.withdrawalAge - ageMonths);
  const C = Math.max(0, 12 * 100 - ageMonths);
  const gStep = Math.pow((10000 + input.growthBp) / 10000, 1 / 12);
  const qStep = Math.pow((10000 + (input.inflationBp ?? 0)) / 10000, 1 / 12);
  const spendM = input.annualSpendCents! / 12;
  const typed = input.ssaClaimAge == null ? null : (input.ssaBenefits?.[`age${input.ssaClaimAge}` as 'age62'] ?? null);
  const benefit = typed !== null && typed > 0 ? typed : 0;
  const S = input.ssaClaimAge == null ? 0 : 12 * input.ssaClaimAge - ageMonths;
  let K = input.k401StartCents ?? 0;
  let O = input.startCents! - K;
  let infl = 1;
  const out = { k401: [] as number[], ssa: [] as number[], other: [] as number[], uncovered: [] as number[] };
  let gapS: number | null = null;
  let gapE: number | null = null;
  let T = 0;
  for (let t = 0; ; t++) {
    const done = (t >= F && Math.round(K + O) <= 0) || t >= C;
    if (done) {
      out.k401.push(0); out.ssa.push(0); out.other.push(0); out.uncovered.push(0);
      T = t;
      break;
    }
    let pk = 0;
    let po = 0;
    let ss = 0;
    let un = 0;
    if (t >= F) {
      const claimed = benefit > 0 && t >= S;
      const net = (claimed ? Math.max(0, spendM - benefit) : spendM) * infl;
      ss = claimed ? benefit * infl : 0;
      pk = t >= V ? Math.min(K, net) : 0;
      po = Math.min(O, net - pk);
      if (t < V) {
        const isGap = net - po >= 0.5 && Math.round(K) >= 1;
        if (gapS === null && isGap) gapS = t;
        else if (gapS !== null && gapE === null && !isGap) gapE = t;
        if (gapS !== null && gapE === null) un = net - po;
      }
      K -= pk;
      O -= po;
    }
    out.k401.push(pk); out.ssa.push(ss); out.other.push(po); out.uncovered.push(un);
    K *= gStep;
    O *= gStep;
    infl *= qStep;
  }
  return { draws: out, T, gap: gapS === null ? null : { startMonths: gapS, endMonths: gapE ?? Math.min(V, C) } };
}

describe('RT10-P12 an independent reference iteration', () => {
  it.each(RT10_SETS)('RT10-P12 set %s: every month\'s four amounts within 0.01 cent; the end and the gap identical', (name, input) => {
    const r = drawn(input);
    const ref = rt10Reference(input);
    expect(ref.T, name).toBe(r.drawdown.endMonths);
    expect(ref.gap, name).toEqual(r.drawdown.gap);
    for (const key of ['k401', 'ssa', 'other', 'uncovered'] as const) {
      ref.draws[key].forEach((x, t) => expect(Math.abs(x - r.drawdown.monthlyDraws[key][t]), `${name} ${key} t=${t}`).toBeLessThanOrEqual(0.01));
    }
  });
  it('RT10-P12 Z5 is in nominal dollars: about 1,264,650 then 1,416,408 (±200), never 1,200,000; the reference agrees to a cent', () => {
    const r = drawn(Z5);
    const ref = rt10Reference(Z5);
    const E = r.drawdown.endMonths!;
    const today = yearSum(r.drawdown.monthlyDraws.other, 0, E);
    const at61 = yearSum(r.drawdown.monthlyDraws.other, 12, E);
    expect(Math.abs(today - 1_264_650)).toBeLessThanOrEqual(200);
    expect(Math.abs(at61 - 1_416_408)).toBeLessThanOrEqual(200);
    expect(today).not.toBe(1_200_000);
    expect(at61).not.toBe(1_200_000);
    expect(at61).not.toBe(1_264_650);
    expect(Math.abs(today - yearSum(ref.draws.other, 0, E))).toBeLessThanOrEqual(1);
    expect(Math.abs(at61 - yearSum(ref.draws.other, 12, E))).toBeLessThanOrEqual(1);
    // Rounding each month first would not be the one rounding the spec states; the sum of rounded months differs here.
    const perMonth = r.drawdown.monthlyDraws.other.slice(12, 24).reduce((s, x) => s + Math.round(x), 0);
    expect(perMonth).not.toBe(at61);
  });
});

describe('RT10-P13 yearly sums per window', () => {
  const sources = (input: RetirementProjectionInput, n: number) => {
    const r = drawn(input);
    const E = r.drawdown.endMonths!;
    const d = r.drawdown.monthlyDraws;
    return { k: yearSum(d.k401, n, E), s: yearSum(d.ssa, n, E), o: yearSum(d.other, n, E), u: yearSum(d.uncovered, n, E) };
  };
  it('RT10-P13 Z1: Other 2,400,000 at 0 and 12; 401k 2,400,000 at 24; 401k 600,000 + Other 200,000 over the 4 months at 36', () => {
    expect(sources(Z1, 0)).toEqual({ k: 0, s: 0, o: 2_400_000, u: 0 });
    expect(sources(Z1, 12)).toEqual({ k: 0, s: 0, o: 2_400_000, u: 0 });
    expect(sources(Z1, 24)).toEqual({ k: 2_400_000, s: 0, o: 0, u: 0 });
    expect(sources(Z1, 36)).toEqual({ k: 600_000, s: 0, o: 200_000, u: 0 });
    expect(sources(Z1, 40)).toEqual({ k: 0, s: 0, o: 0, u: 0 });
  });
  it('RT10-P13 Z2: three thirds of 600,000 today; Other 1,200,000 and SSA 600,000 at 63 and 64', () => {
    expect(sources(Z2, 0)).toEqual({ k: 600_000, s: 600_000, o: 600_000, u: 0 });
    expect(sources(Z2, 12)).toEqual({ k: 0, s: 600_000, o: 1_200_000, u: 0 });
    expect(sources(Z2, 24)).toEqual({ k: 0, s: 600_000, o: 1_200_000, u: 0 });
    // Balances beside them: 401k 600,000 + other 3,000,000 = 3,600,000 today, other 2,400,000 alone at 63.
    expect(drawn(Z2).drawdown.monthlyCents[0]).toBe(3_600_000);
    expect(drawn(Z2).drawdown.monthlyK401Cents[12]).toBe(0);
  });
  it('RT10-P13 Z4: Other 1,000,000 + Uncovered 1,400,000 today; Uncovered 2,400,000 at 61; 401k 2,400,000 at 62; 401k 400,000 at 66', () => {
    expect(sources(Z4, 0)).toEqual({ k: 0, s: 0, o: 1_000_000, u: 1_400_000 });
    expect(sources(Z4, 12)).toEqual({ k: 0, s: 0, o: 0, u: 2_400_000 });
    expect(sources(Z4, 24)).toEqual({ k: 2_400_000, s: 0, o: 0, u: 0 });
    expect(sources(Z4, 72)).toEqual({ k: 400_000, s: 0, o: 0, u: 0 });
    // Balances: 401k 10,000,000 + other 1,000,000 = 11,000,000 today; the 401k alone (other 0) at 61.
    expect([drawn(Z4).drawdown.monthlyCents[0], drawn(Z4).drawdown.monthlyK401Cents[0]]).toEqual([11_000_000, 10_000_000]);
    expect(drawn(Z4).drawdown.monthlyCents[12]).toBe(drawn(Z4).drawdown.monthlyK401Cents[12]);
  });
  it('RT10-P13 Z6: today\'s window counts only months 6..11 (1,200,000, not 2,400,000); the age-60 window is a full 2,400,000; the late variant has none', () => {
    expect(sources(Z6, 0)).toEqual({ k: 0, s: 0, o: 1_200_000, u: 0 });
    expect(sources(Z6, 6)).toEqual({ k: 0, s: 0, o: 2_400_000, u: 0 });
    expect(sources(Z6_LATE, 0)).toEqual({ k: 0, s: 0, o: 0, u: 0 });
    expect(sources(Z6_LATE, 6)).toEqual({ k: 0, s: 0, o: 0, u: 0 });
  });
  it('RT10-P13 Z7: Other 500,000 over the 3 months left; no Uncovered', () => {
    expect(sources(Z7, 0)).toEqual({ k: 0, s: 0, o: 500_000, u: 0 });
  });
});

describe('RT10-P14 the 401k waits for V; the benefit covers min(typed, spend/12) inflated', () => {
  it.each(RT10_SETS)('RT10-P14 set %s: K draw 0 before V; SSA covered from max(S, F) is min(typed, spend/12) × inflation^(t/12)', (name, input) => {
    const r = drawn(input);
    const E = r.drawdown.endMonths!;
    const V = Math.max(0, 12 * input.withdrawalAge - r.ageMonths);
    const d = r.drawdown.monthlyDraws;
    for (let t = 0; t < Math.min(V, E + 1); t++) expect(d.k401[t], `${name} t=${t}`).toBe(0);
    const ssa = r.drawdown.ssa;
    if (ssa === undefined) {
      expect(d.ssa.every((x) => x === 0), name).toBe(true);
      return;
    }
    const from = Math.max(ssa.claimMonths, r.drawdown.firstWithdrawalMonths);
    const q = (10000 + (input.inflationBp ?? 0)) / 10000;
    for (let t = 0; t < E; t++) {
      // RT11 (superseded entry 8): the full typed benefit, no longer min(typed, spend/12).
      const expected = t >= from ? ssa.monthlyCents * Math.pow(q, t / 12) : 0;
      expect(d.ssa[t], `${name} t=${t}`).toBeCloseTo(expected, 6);
    }
  });
});

// ─── RT11: a surplus benefit is saved, and the SSA draw is the full benefit ───────────────────

const A1 = Z2;
const A2 = Z3;
const A3A = S9;
const A3B = claim(S9_BASE, 62, 300_000);
const A4 = claim(X1, 61, 300_000);
const A5 = claim(two(null, 1_000_000, { withdrawalAge: 60, annualSpendCents: 0 }), 62, 100_000);
const A6 = claim(two(null, 5_000_000, { withdrawalAge: 60, inflationBp: 1200 }), 60, 300_000);
const A7 = claim(two(3_000_000, null, { annualSpendCents: 1_200_000 }), 61, 150_000);
const A8_EQUAL = S6_EQUAL;
const A8_SHORT = S6_SHORT;
const A8_ABOVE = claim(S6_BASE, 61, 100_001);
const A9 = claim(S8E_BASE, 62, 300_000);
/**
 * REVIEW-1 N1: an A4-shaped surplus set with growth AND inflation AND a claim after today (S = 12). Every other surplus
 * set has growth 0 (so a deposit made after the growth step reads the same) or S = 0 (so a deposit inflated from the claim
 * month instead of from today reads the same); this one tells both apart.
 */
const A4_GROWTH = claim(two(10_000_000, 1_000_000, { growthBp: 500, inflationBp: 300 }), 61, 300_000);
const RT11_EXAMPLES = [
  ['A1', A1], ['A2', A2], ['A3 (a)', A3A], ['A3 (b)', A3B], ['A4', A4], ['A5', A5], ['A6', A6], ['A7', A7],
  ['A4 with growth and inflation', A4_GROWTH],
] as const;
/** RT11-P8 and RT11-P9 run over every RT10 set plus the worked examples (at least fourteen). */
const RT11_SETS = [...RT10_SETS, ...RT11_EXAMPLES] as const;
/** RT11: the surplus-input rule of the spec, decided from the input and the end month E. */
const isSurplusInput = (input: RetirementProjectionInput, E: number | null) =>
  inForceOf(input) && typedOf(input)! > input.annualSpendCents! / 12 && E !== null && firstBenefitMonth(input) < E;

/**
 * RT11-P1's key-by-key comparison of a surplus set against its baseline: every key the spec says cannot move must deep-equal
 * the baseline, the totals must be at least the baseline everywhere and above it somewhere, and the SSA draw must differ.
 * Returns the broken rules, so a negative control can show that a mutated result is caught.
 */
function surplusProblems(r: ReturnType<typeof drawn>, baseline: Record<string, unknown>): string[] {
  const out: string[] = [];
  const base = baseline as { ageMonths: number; retirement: unknown; drawdown: Record<string, unknown> };
  const d = r.drawdown as unknown as Record<string, unknown>;
  for (const k of ['lasts', 'endMonths', 'gap', 'ssa', 'monthlyK401Cents', 'firstWithdrawalMonths'] as const) {
    if (JSON.stringify(d[k]) !== JSON.stringify(base.drawdown[k])) out.push(k);
  }
  if (r.ageMonths !== base.ageMonths) out.push('ageMonths');
  if (JSON.stringify(r.retirement) !== JSON.stringify(base.retirement)) out.push('retirement');
  const baseCents = base.drawdown.monthlyCents as number[];
  if (r.drawdown.monthlyCents.length !== baseCents.length) out.push('monthlyCents length');
  else {
    if (r.drawdown.monthlyCents.some((v, t) => v < baseCents[t])) out.push('monthlyCents below baseline');
    if (!r.drawdown.monthlyCents.some((v, t) => v > baseCents[t])) out.push('monthlyCents never above baseline');
  }
  return out;
}

describe('RT11-P1 additivity against the 0b3213e baseline', () => {
  it('RT11-P1 non-surplus sets deep-equal the baseline without monthlyDraws; surplus sets differ only in the totals and the SSA draw', () => {
    const surplus: string[] = [];
    let noBenefit = 0;
    for (const { name, input, result } of FIXTURE.projection) {
      const r = projectRetirement(input);
      const base = result as { ok: boolean; drawdown?: { endMonths: number | null } };
      if (!r.ok || r.drawdown === undefined || base.drawdown === undefined) {
        expect(stripRt10(r), name).toEqual(result);
        continue;
      }
      if (!isSurplusInput(input, base.drawdown.endMonths)) {
        expect(stripRt10(r), name).toEqual(result);
        if (!inForceOf(input)) {
          noBenefit++;
          expect(r.drawdown.monthlyDraws.ssa.every((x) => x === 0), name).toBe(true);
        }
        continue;
      }
      surplus.push(name);
      const dr = drawn(input);
      expect(surplusProblems(dr, result as Record<string, unknown>), name).toEqual([]);
      // The three other draws are the RT10 ones: recomputed by RT10's own reference, which carries no deposit.
      const ref = rt10Reference(input);
      for (const key of ['k401', 'other', 'uncovered'] as const) {
        ref.draws[key].forEach((x, t) => expect(Math.abs(x - dr.drawdown.monthlyDraws[key][t]), `${name} ${key} t=${t}`).toBeLessThanOrEqual(0.01));
      }
      // The SSA draw is the full benefit, not RT10's covered part.
      const covered = Math.min(typedOf(input)!, input.annualSpendCents! / 12);
      expect(dr.drawdown.monthlyDraws.ssa.some((x) => x > covered + 0.5), name).toBe(true);
    }
    expect(surplus).toEqual([...RT11_SURPLUS_SETS]);
    expect(surplus).toContain('Z3 (benefit above spend)');
    expect(noBenefit).toBeGreaterThanOrEqual(20);
  });
  it('RT11-P1 NEGATIVE: an altered 401k band, a stub that deposits nothing, and a stub that rewrites every key all fail', () => {
    const entry = FIXTURE.projection.find((e) => e.name === 'Z3 (benefit above spend)')!;
    const r = drawn(entry.input);
    const base = entry.result as Record<string, unknown>;
    expect(surplusProblems(r, base)).toEqual([]);
    const altered = { ...r, drawdown: { ...r.drawdown, monthlyK401Cents: r.drawdown.monthlyK401Cents.map((v, t) => (t === 3 ? v + 1 : v)) } };
    expect(surplusProblems(altered, base)).toContain('monthlyK401Cents');
    // A stub that deposits nothing is the baseline itself: never strictly above it.
    const flat = { ...r, drawdown: { ...r.drawdown, monthlyCents: [...((base.drawdown as { monthlyCents: number[] }).monthlyCents)] } };
    expect(surplusProblems(flat, base)).toContain('monthlyCents never above baseline');
    const rewritten = { ...r, drawdown: { ...r.drawdown, lasts: { kind: 'until' as const, monthsAhead: 1, ageMonths: 745, year: 2027, month: 1 }, endMonths: 1 } };
    expect(surplusProblems(rewritten, base)).toEqual(expect.arrayContaining(['lasts', 'endMonths']));
  });
});

describe('RT11-P2 A2: a benefit larger than the spend', () => {
  it('RT11-P2 Other grows by 50,000 a month from today; the SSA draw is 150,000; conservation with the deposit; "past 100"', () => {
    const r = drawn(A2);
    expect(r.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
    expect(r.drawdown.endMonths).toBe(456);
    expect(r.drawdown.gap).toBeNull();
    const expected: [number, number][] = [[0, 1_000_000], [11, 1_550_000], [12, 1_600_000], [444, 23_200_000], [455, 23_750_000], [456, 23_800_000]];
    for (const [t, v] of expected) {
      expect(r.drawdown.monthlyCents[t], `t=${t}`).toBe(v);
      expect(r.drawdown.monthlyK401Cents[t], `t=${t}`).toBe(0);
    }
    for (const t of [0, 11, 12, 444, 455]) {
      expect(draw(r, t), `t=${t}`).toEqual({ k: 0, s: 150_000, o: 0, u: 0 });
      expect(draw(r, t).s, `t=${t}`).toBe(W(A2, t) + D(A2, t));
    }
    expect(draw(r, 456)).toEqual({ k: 0, s: 0, o: 0, u: 0 });
    // The points: today (62), then 63..100, 39 in all; 64 reads 2,200,000.
    expect(r.points).toHaveLength(39);
    expect(r.points.map((p) => p.valueCents)).toEqual(Array.from({ length: 39 }, (_x, i) => 1_000_000 + 50_000 * 12 * i));
    expect(r.points[2].valueCents).toBe(2_200_000);
    // The SSA window from today and from 99 is the full benefit of 12 months, 1,800,000.
    expect(yearSum(r.drawdown.monthlyDraws.ssa, 0, 456)).toBe(1_800_000);
    expect(yearSum(r.drawdown.monthlyDraws.ssa, 444, 456)).toBe(1_800_000);
  });
  it('RT11-P2 NEGATIVE: the SSA draw is never the covered 100,000, and Other is not flat at 1,000,000', () => {
    const r = drawn(A2);
    expect(r.drawdown.monthlyDraws.ssa).not.toContain(100_000);
    expect(yearSum(r.drawdown.monthlyDraws.ssa, 0, 456)).not.toBe(1_200_000);
    expect(r.drawdown.monthlyCents[456]).not.toBe(1_000_000);
  });
});

describe('RT11-P3 A3: a claim before the retirement age', () => {
  it('RT11-P3 (a) benefit below the spend: pools are RT9 S9\'s, T = 110, Other 4,560,000 at 66; SSA only from F = 60', () => {
    const r = drawn(A3A);
    const E = r.drawdown.endMonths!;
    expect(E).toBe(110);
    expect(r.drawdown.monthlyCents[72]).toBe(4_560_000);
    for (const n of [0, 12, 24, 36, 48]) expect(yearSum(r.drawdown.monthlyDraws.ssa, n, E), `n=${n}`).toBe(0);
    expect(yearSum(r.drawdown.monthlyDraws.ssa, 60, E)).toBe(960_000);
    expect(yearSum(r.drawdown.monthlyDraws.other, 60, E)).toBe(1_440_000);
  });
  it('RT11-P3 (b) benefit above the spend: no deposit before 60, O(60) exactly 6,000,000, then 7,200,000, 12,000,000, 48,000,000', () => {
    const r = drawn(A3B);
    expect(r.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
    const at = (t: number) => r.drawdown.monthlyCents[t];
    for (let t = 0; t <= 60; t++) expect(at(t), `t=${t}`).toBe(6_000_000);
    expect([at(60), at(72), at(120), at(480)]).toEqual([6_000_000, 7_200_000, 12_000_000, 48_000_000]);
    for (let t = 0; t < 60; t++) expect(draw(r, t), `t=${t}`).toEqual({ k: 0, s: 0, o: 0, u: 0 });
    expect(draw(r, 60).s).toBe(300_000);
    expect(yearSum(r.drawdown.monthlyDraws.ssa, 60, 480)).toBe(3_600_000);
    for (const n of [0, 12, 24, 36, 48]) expect(yearSum(r.drawdown.monthlyDraws.ssa, n, 480), `n=${n}`).toBe(0);
    // NEGATIVE: banking the 36 benefit months 24..59 would put 16,800,000 at age 65.
    expect(at(60)).not.toBe(16_800_000);
  });
});

describe('RT11-P4 A4: a claim during an RT8 gap', () => {
  it('RT11-P4 gap [5, 12) unchanged, Other revived at t = 13, the 401k exactly 10,000,000 throughout, "past 100"', () => {
    const r = drawn(A4);
    expect(r.drawdown.gap).toEqual({ startMonths: 5, endMonths: 12 });
    expect(r.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
    for (const k of r.drawdown.monthlyK401Cents) expect(k).toBe(10_000_000);
    for (const x of r.drawdown.monthlyDraws.k401) expect(x).toBe(0);
    expect(r.drawdown.monthlyCents[12]).toBe(10_000_000);
    expect(r.drawdown.monthlyCents[13]).toBe(10_100_000);
    expect(r.drawdown.monthlyCents[24]).toBe(11_200_000);
    const E = r.drawdown.endMonths!;
    expect(yearSum(r.drawdown.monthlyDraws.other, 0, E)).toBe(1_000_000);
    expect(yearSum(r.drawdown.monthlyDraws.uncovered, 0, E)).toBe(1_400_000);
    expect(yearSum(r.drawdown.monthlyDraws.ssa, 0, E)).toBe(0);
    expect(yearSum(r.drawdown.monthlyDraws.ssa, 12, E)).toBe(3_600_000);
    // NEGATIVE: the gap does not run to V = 24, and the deposit is not credited to the 401k.
    expect(r.drawdown.gap!.endMonths).not.toBe(24);
    expect(r.drawdown.monthlyCents[24] - r.drawdown.monthlyK401Cents[24]).toBe(1_200_000);
  });
});

describe('RT11-P5 A5: spend 0, and spend null', () => {
  it('RT11-P5 spend 0 with a benefit saves all of it from the claim month: 1,000,000 to 24, 2,200,000 at 36, 46,600,000 at 100', () => {
    const r = drawn(A5);
    expect(r.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
    expect(r.drawdown.gap).toBeNull();
    expect([0, 12, 24, 36, 480].map((t) => r.drawdown.monthlyCents[t])).toEqual([1_000_000, 1_000_000, 1_000_000, 2_200_000, 46_600_000]);
    const E = r.drawdown.endMonths!;
    expect(yearSum(r.drawdown.monthlyDraws.ssa, 0, E)).toBe(0);
    expect(yearSum(r.drawdown.monthlyDraws.ssa, 12, E)).toBe(0);
    expect(yearSum(r.drawdown.monthlyDraws.ssa, 24, E)).toBe(1_200_000);
  });
  it('RT11-P5 spend null with a benefit deep-equals RT1; spend 0 with no benefit draws and deposits nothing', () => {
    const rt1 = ok({ ...A5, annualSpendCents: null, ssaClaimAge: null });
    const r = ok({ ...A5, annualSpendCents: null });
    expect(r).toEqual(rt1);
    expect('drawdown' in r).toBe(false);
    const none = drawn({ ...A5, ssaClaimAge: null });
    for (const v of none.drawdown.monthlyCents) expect(v).toBe(1_000_000);
    for (const a of Object.values(none.drawdown.monthlyDraws)) expect(a.every((x: number) => x === 0)).toBe(true);
  });
});

describe('RT11-P6 A6: inflation', () => {
  it('RT11-P6 the benefit and the surplus inflate from today: SSA about 3,793,950 then 4,249,224; Other about 6,264,650 then 7,681,058', () => {
    const r = drawn(A6);
    const E = r.drawdown.endMonths!;
    const today = yearSum(r.drawdown.monthlyDraws.ssa, 0, E);
    const at61 = yearSum(r.drawdown.monthlyDraws.ssa, 12, E);
    expect(Math.abs(today - 3_793_950)).toBeLessThanOrEqual(600);
    expect(Math.abs(at61 - 4_249_224)).toBeLessThanOrEqual(700);
    expect(Math.abs(Math.round(today / 12) - 316_163)).toBeLessThanOrEqual(50);
    expect(Math.abs(Math.round(at61 / 12) - 354_102)).toBeLessThanOrEqual(60);
    expect(r.drawdown.monthlyCents[0]).toBe(5_000_000);
    expect(Math.abs(r.drawdown.monthlyCents[12] - 6_264_650)).toBeLessThanOrEqual(200);
    expect(Math.abs(r.drawdown.monthlyCents[24] - 7_681_058)).toBeLessThanOrEqual(400);
    // The draws agree with the totals: Other at 61 is the start plus the first year's deposits, to the cent.
    let deposits = 0;
    for (let t = 0; t < 12; t++) deposits += D(A6, t);
    expect(Math.abs(r.drawdown.monthlyCents[12] - (5_000_000 + deposits))).toBeLessThanOrEqual(1);
    // NEGATIVE: an uninflated benefit (3,600,000 today) or an uninflated surplus (6,200,000 at 61) is not the answer, and
    // neither is the sum of per-month rounded benefits.
    expect(Math.abs(today - 3_600_000)).toBeGreaterThan(1000);
    expect(Math.abs(r.drawdown.monthlyCents[12] - 6_200_000)).toBeGreaterThan(1000);
    const rounded = r.drawdown.monthlyDraws.ssa.slice(0, 12).reduce((s, x) => s + Math.round(x), 0);
    expect(Math.abs(rounded - today)).toBeGreaterThanOrEqual(1);
  });
});

describe('RT11-P7 A7: the surplus goes to Other, never to the 401k', () => {
  it('RT11-P7 the 401k is exactly 3,000,000 at every month; Other 600,000 at 24 and 23,400,000 at 480; gap [0, 12)', () => {
    const r = drawn(A7);
    expect(r.drawdown.gap).toEqual({ startMonths: 0, endMonths: 12 });
    expect(r.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
    for (const k of r.drawdown.monthlyK401Cents) expect(k).toBe(3_000_000);
    for (const x of r.drawdown.monthlyDraws.k401) expect(x).toBe(0);
    const o = (t: number) => r.drawdown.monthlyCents[t] - r.drawdown.monthlyK401Cents[t];
    expect(o(12)).toBe(0);
    expect(o(24)).toBe(600_000);
    expect(o(480)).toBe(23_400_000);
    expect(r.drawdown.monthlyCents[480]).toBe(26_400_000);
    expect(yearSum(r.drawdown.monthlyDraws.uncovered, 0, 480)).toBe(1_200_000);
    expect(yearSum(r.drawdown.monthlyDraws.ssa, 12, 480)).toBe(1_800_000);
  });
});

describe('RT11-P8 conservation with the deposit', () => {
  it.each(RT11_SETS)('RT11-P8 set %s: K + SSA + O + Uncovered is W(t) + D(t) within half a cent, ≤ in the final month of "until"; never negative', (name, input) => {
    const r = drawn(input);
    const E = r.drawdown.endMonths!;
    const F = r.drawdown.firstWithdrawalMonths;
    const d = r.drawdown.monthlyDraws;
    for (const a of Object.values(d)) for (const x of a) expect(x, name).toBeGreaterThanOrEqual(0);
    for (let t = F; t < E; t++) {
      const sum = d.k401[t] + d.ssa[t] + d.other[t] + d.uncovered[t];
      const due = W(input, t) + D(input, t);
      if (r.drawdown.lasts?.kind === 'until' && t === E - 1) expect(sum, `${name} t=${t}`).toBeLessThanOrEqual(due + 0.5);
      else expect(Math.abs(sum - due), `${name} t=${t}`).toBeLessThanOrEqual(0.5);
    }
  });
  it('RT11-P8 the sample is discriminating: at least fourteen sets, one with a deposit and one with a short final month', () => {
    expect(RT11_SETS.length).toBeGreaterThanOrEqual(14);
    const withDeposit = RT11_SETS.filter(([, input]) => {
      const E = drawn(input).drawdown.endMonths!;
      for (let t = 0; t < E; t++) if (D(input, t) > 0) return true;
      return false;
    }).map(([n]) => n);
    expect(withDeposit).toEqual(expect.arrayContaining(['Z3', 'A2', 'A3 (b)', 'A4', 'A5', 'A6', 'A7']));
    const short = RT11_SETS.filter(([, input]) => {
      const r = drawn(input);
      const E = r.drawdown.endMonths!;
      if (r.drawdown.lasts?.kind !== 'until' || E === 0) return false;
      const d = r.drawdown.monthlyDraws;
      const t = E - 1;
      return d.k401[t] + d.ssa[t] + d.other[t] + d.uncovered[t] < W(input, t) + D(input, t) - 0.5;
    }).map(([n]) => n);
    expect(short).toContain('Z7');
    // A sum without the deposit misses by the whole surplus in a surplus month.
    const z3 = drawn(Z3);
    expect(Math.abs(draw(z3, 0).s - W(Z3, 0))).toBe(50_000);
  });
});

/**
 * The reference for RT11-P9: a plain month-by-month loop over doubles, written apart from the implementation, with no
 * closed form. The pools grow by the monthly factor every month and the spend and the benefit inflate by multiplying a
 * running factor by the monthly inflation step. From F, at the start of the month: stop when the rounded total is 0 or the
 * cap is reached; otherwise the net (the spend, or from the claim month the spend minus the benefit floored at 0, in
 * today's dollars) is paid, before V from O only, from V from K first and then O; the surplus (the benefit minus the spend
 * floored at 0, in today's dollars) is then added to O; then both pools grow. Social Security's amount of a claimed month
 * is the whole benefit. A phase-2 month whose shortfall is at least half a cent while K still rounds to a cent is a gap
 * month; the gap is one run, ended by its first month that is not one.
 */
function rt11Reference(input: RetirementProjectionInput) {
  const ageMonths = ageMonthsOf(input);
  const F = Math.max(0, 12 * input.retirementAge - ageMonths);
  const V = Math.max(0, 12 * input.withdrawalAge - ageMonths);
  const C = Math.max(0, 12 * 100 - ageMonths);
  const gStep = Math.pow((10000 + input.growthBp) / 10000, 1 / 12);
  const qStep = Math.pow((10000 + (input.inflationBp ?? 0)) / 10000, 1 / 12);
  const spendM = input.annualSpendCents! / 12;
  const typed = typedOf(input);
  const benefit = typed !== null && typed > 0 ? typed : 0;
  const S = input.ssaClaimAge == null ? 0 : 12 * input.ssaClaimAge - ageMonths;
  let K = input.k401StartCents ?? 0;
  let O = input.startCents! - K;
  let infl = 1;
  const Ks: number[] = [];
  const Os: number[] = [];
  const totals: number[] = [];
  const out = { k401: [] as number[], ssa: [] as number[], other: [] as number[], uncovered: [] as number[] };
  let gapS: number | null = null;
  let gapE: number | null = null;
  let T = 0;
  for (let t = 0; ; t++) {
    Ks.push(K);
    Os.push(O);
    totals.push(Math.max(0, Math.round(K + O)));
    if ((t >= F && Math.round(K + O) <= 0) || t >= C) {
      out.k401.push(0); out.ssa.push(0); out.other.push(0); out.uncovered.push(0);
      T = t;
      break;
    }
    let pk = 0;
    let po = 0;
    let ss = 0;
    let un = 0;
    if (t >= F) {
      const claimed = benefit > 0 && t >= S;
      const net = (claimed ? Math.max(0, spendM - benefit) : spendM) * infl;
      const extra = claimed ? Math.max(0, benefit - spendM) * infl : 0;
      ss = claimed ? benefit * infl : 0;
      pk = t >= V ? Math.min(K, net) : 0;
      po = Math.min(O, net - pk);
      if (t < V) {
        const isGap = net - po >= 0.5 && Math.round(K) >= 1;
        if (gapS === null && isGap) gapS = t;
        else if (gapS !== null && gapE === null && !isGap) gapE = t;
        if (gapS !== null && gapE === null) un = net - po;
      }
      K -= pk;
      O = O - po + extra;
    }
    out.k401.push(pk); out.ssa.push(ss); out.other.push(po); out.uncovered.push(un);
    K *= gStep;
    O *= gStep;
    infl *= qStep;
  }
  return { K: Ks, O: Os, totals, draws: out, T, gap: gapS === null ? null : { startMonths: gapS, endMonths: gapE ?? Math.min(V, C) } };
}

describe('RT11-P9 an independent reference iteration with the deposit', () => {
  const sets = [...RT11_SETS, ['A8 equal', A8_EQUAL], ['A8 short', A8_SHORT], ['A8 above', A8_ABOVE]] as const;
  it.each(sets)('RT11-P9 set %s: totals, K and O within 1 cent, the four draws within 0.01 cent, T and the gap identical', (name, input) => {
    const r = drawn(input);
    const ref = rt11Reference(input);
    expect(ref.T, name).toBe(r.drawdown.endMonths);
    expect(ref.gap, name).toEqual(r.drawdown.gap);
    expect(r.drawdown.monthlyCents).toHaveLength(ref.totals.length);
    r.drawdown.monthlyCents.forEach((total, t) => {
      const k = r.drawdown.monthlyK401Cents[t];
      expect(Math.abs(total - ref.totals[t]), `${name} total t=${t}`).toBeLessThanOrEqual(1);
      expect(Math.abs(k - Math.max(0, Math.round(ref.K[t]))), `${name} K t=${t}`).toBeLessThanOrEqual(1);
      expect(Math.abs(total - k - Math.max(0, Math.round(ref.O[t]))), `${name} O t=${t}`).toBeLessThanOrEqual(1);
    });
    for (const key of ['k401', 'ssa', 'other', 'uncovered'] as const) {
      ref.draws[key].forEach((x, t) => expect(Math.abs(x - r.drawdown.monthlyDraws[key][t]), `${name} ${key} t=${t}`).toBeLessThanOrEqual(0.01));
    }
  });
});

describe('RT11-P10 monotone and isolated', () => {
  const surplusSets = [['Z3', Z3], ['A2', A2], ['A3 (b)', A3B], ['A4', A4], ['A5', A5], ['A6', A6], ['A7', A7], ['A8 above', A8_ABOVE]] as const;
  it.each(surplusSets)('RT11-P10 set %s: the total is at least the run with the benefit cut to the spend; the 401k band and K draw identical', (name, input) => {
    const r = drawn(input);
    const m = input.annualSpendCents! / 12;
    const cut = drawn(claim(input, input.ssaClaimAge!, m));
    expect(r.drawdown.monthlyCents.length, name).toBe(cut.drawdown.monthlyCents.length);
    r.drawdown.monthlyCents.forEach((v, t) => expect(v, `${name} t=${t}`).toBeGreaterThanOrEqual(cut.drawdown.monthlyCents[t]));
    expect(r.drawdown.monthlyCents.some((v, t) => v > cut.drawdown.monthlyCents[t]), name).toBe(true);
    expect(r.drawdown.monthlyK401Cents, name).toEqual(cut.drawdown.monthlyK401Cents);
    expect(r.drawdown.monthlyDraws.k401, name).toEqual(cut.drawdown.monthlyDraws.k401);
  });
  it('RT11-P10 a benefit at most the spend gives exactly the baseline totals (no surplus to save)', () => {
    let checked = 0;
    for (const { name, input, result } of FIXTURE.projection) {
      if (!inForceOf(input) || typedOf(input)! > input.annualSpendCents! / 12) continue;
      const base = result as { drawdown: { monthlyCents: number[] } };
      expect(drawn(input).drawdown.monthlyCents, name).toEqual(base.drawdown.monthlyCents);
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(10);
  });
});

describe('RT11-P11 A9: a claim after the money ran out', () => {
  it('RT11-P11 nothing is deposited, T = 3, no SSA draw, and every fact but the typed amount equals the RT10 (S8e) result', () => {
    const r = drawn(A9);
    expect(r.drawdown.lasts).toEqual({ kind: 'until', monthsAhead: 3, ageMonths: 723, year: 2027, month: 3 });
    expect(r.drawdown.endMonths).toBe(3);
    expect(r.drawdown.monthlyDraws.ssa.every((x) => x === 0)).toBe(true);
    const s8e = drawn(S8E);
    expect(withoutSsa(r)).toEqual(withoutSsa(s8e));
    expect(r.drawdown.ssa).toEqual({ ...s8e.drawdown.ssa!, monthlyCents: 300_000 });
  });
});

describe('RT11-P12 A10: a zero start', () => {
  it('RT11-P12 a start of 0 with a benefit above the spend gives E = F, no draw and no deposit, both with F = 0 and F ahead', () => {
    for (const input of [claim(two(0, 0), 60, 300_000), claim(two(0, 0, { birthYear: 1967 }), 60, 300_000)]) {
      const r = drawn(input);
      expect(r.drawdown.endMonths).toBe(r.drawdown.firstWithdrawalMonths);
      expect(r.drawdown.lasts?.kind).toBe('until');
      for (const v of r.drawdown.monthlyCents) expect(v).toBe(0);
      for (const a of Object.values(r.drawdown.monthlyDraws)) expect(a.every((x: number) => x === 0)).toBe(true);
    }
    // F ahead: the claim month S = 0 is before F = 12, and the zero total at F still ends the drawdown there.
    const ahead = drawn(claim(two(0, 0, { birthYear: 1967 }), 60, 300_000));
    expect(ahead.drawdown.firstWithdrawalMonths).toBe(12);
    expect(ahead.drawdown.endMonths).toBe(12);
  });
});

describe('RT11-P13 A8: the boundary', () => {
  it('RT11-P13 b = m deposits nothing (exactly 1,200,000 from 61 on); b = m − 1 ends at 1,199,532; b = m + 1 at 1,200,468', () => {
    const equal = drawn(A8_EQUAL);
    for (let t = 12; t <= 480; t++) expect(equal.drawdown.monthlyCents[t], `t=${t}`).toBe(1_200_000);
    for (let t = 0; t < 480; t++) expect(D(A8_EQUAL, t), `t=${t}`).toBe(0);
    expect(drawn(A8_SHORT).drawdown.monthlyCents[480]).toBe(1_199_532);
    const above = drawn(A8_ABOVE);
    expect(above.drawdown.monthlyCents[12]).toBe(1_200_000);
    expect(above.drawdown.monthlyCents[24]).toBe(1_200_012);
    expect(above.drawdown.monthlyCents[480]).toBe(1_200_468);
    expect(above.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
  });
});

describe('RT11-P14 overflow and empty', () => {
  it('RT11-P14 a surplus that pushes a total past the safe bound gives the unknown drawdown, with empty draws and no throw', () => {
    const near = claim(two(null, 9_007_199_254_000_000, { withdrawalAge: 60, annualSpendCents: 1_200_000 }), 60, 200_000);
    const r = drawn(near);
    expect(r.drawdown.lasts).toBeNull();
    expect(r.drawdown.endMonths).toBeNull();
    expect(r.drawdown.monthlyCents).toEqual([]);
    expect(r.drawdown.monthlyDraws).toEqual({ k401: [], ssa: [], other: [], uncovered: [] });
    expect(r.points.slice(1).every((p) => p.valueCents === null)).toBe(true);
    // The same start with the benefit at the spend stays inside the bound: the surplus is what crossed it.
    expect(drawn(claim(near, 60, 100_000)).drawdown.lasts).toEqual({ kind: 'past', age: 100 });
  });
  it('RT11-P14 a null start and an overflow start have empty draws; no spend has no drawdown key', () => {
    for (const input of [claim(two(null, null), 62, 300_000), FIXTURE.projection.find((e) => e.name === 'overflow start')!.input]) {
      const r = drawn(input);
      expect(r.drawdown.lasts).toBeNull();
      expect(r.drawdown.monthlyDraws).toEqual({ k401: [], ssa: [], other: [], uncovered: [] });
    }
    expect('drawdown' in ok({ ...A2, annualSpendCents: null })).toBe(false);
  });
});

describe('RT11-P15 the pools rebuilt from the draws and the deposit (REVIEW-1 N1)', () => {
  it.each(RT11_SETS)('RT11-P15 set %s: K and O rebuilt from the start, the draws and D(t) give monthlyCents and monthlyK401Cents', (name, input) => {
    // RT10-P8's rebuild with the month's order of the spec written out: pay, deposit D(t) (inflated from TODAY), then grow.
    const r = drawn(input);
    const E = r.drawdown.endMonths!;
    const F = r.drawdown.firstWithdrawalMonths;
    const growth = (10000 + input.growthBp) / 10000;
    const g = Math.pow(growth, 1 / 12);
    const k0 = input.k401StartCents ?? 0;
    const o0 = input.startCents! - k0;
    const d = r.drawdown.monthlyDraws;
    const shown = (x: number) => Math.max(0, Math.round(x));
    let k = 0;
    let o = 0;
    for (let t = 0; t < E; t++) {
      if (t <= F) {
        k = k0 * Math.pow(growth, t / 12);
        o = o0 * Math.pow(growth, t / 12);
      }
      if (t < F) continue;
      k = (k - d.k401[t]) * g;
      o = (o - d.other[t] + D(input, t)) * g;
      expect(shown(k + o), `${name} t=${t + 1}`).toBe(r.drawdown.monthlyCents[t + 1]);
      expect(shown(k), `${name} t=${t + 1}`).toBe(r.drawdown.monthlyK401Cents[t + 1]);
    }
  });
  it('RT11-P15 the growth-and-inflation set really discriminates: S > 0, growth and inflation above 0, a deposit every month from S', () => {
    const r = drawn(A4_GROWTH);
    expect(r.drawdown.ssa!.claimMonths).toBe(12);
    expect(A4_GROWTH.growthBp).toBeGreaterThan(0);
    expect(A4_GROWTH.inflationBp).toBeGreaterThan(0);
    expect(r.drawdown.lasts).toEqual({ kind: 'past', age: 100 });
    for (let t = 12; t < r.drawdown.endMonths!; t++) expect(D(A4_GROWTH, t), `t=${t}`).toBeGreaterThan(100_000);
    // A deposit after the growth step, or one inflated from the claim month, would be off by far more than a cent here.
    const g = Math.pow(1.05, 1 / 12);
    expect(D(A4_GROWTH, 12) * (g - 1)).toBeGreaterThan(100);
    expect(D(A4_GROWTH, 12) - D(A4_GROWTH, 12) / Math.pow(1.03, 1)).toBeGreaterThan(100);
  });
});
