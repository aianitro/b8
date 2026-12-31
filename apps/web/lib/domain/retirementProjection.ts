// Retirement projection (RT1) — THE PURE PROJECTION. Given the household's stored inputs (birth year and month, a
// retirement age, a first-withdrawal age, a growth rate in whole basis points), a starting value in integer cents and
// "today", it answers the value by age from today to the withdrawal age, and the two milestones the page headlines.
// No database, no clock, no `next/*`: the page and the route hand "today" in as the database's CURRENT_DATE text, so the
// age a person is shown cannot move with the server's time zone at midnight. Spec: plan/tasks/RT1-retirement-projection.
//
// ─── THE RULE, IN WHOLE CALENDAR MONTHS ───────────────────────────────────────────────────────
//
// The birth DAY is not stored and today's day is ignored, so 2026-12-01 and 2026-12-31 give the same answer:
//   ageMonths = (todayYear*12 + todayMonth) - (birthYear*12 + birthMonth)
// A person reaches age A in the birth month of year birthYear + A, so the months from now to age A are
//   n_A = 12*A - ageMonths
// and the value after n months is startCents × (1 + rate)^(n/12). That IS monthly compounding at (1+rate)^(1/12) - 1:
// exactly twelve months is exactly one annual step, and six months is its square root. The two tempting shortcuts are
// both wrong for a part-year, and the tests pin that neither is used: simple interest for the part-year (6 months at 7%
// would credit 3.5%) and "no growth until the first full year" (6 months would credit nothing).
//
// ─── ONE ROUNDING, AT THE END ─────────────────────────────────────────────────────────────────
//
// Every reported value is computed from the STARTING cents with one rounding (half away from zero), never from another
// rounded value. That is what makes the chart point at an age and the headline figure for that age the same integer: both
// are the same expression of the same `n`. A month-by-month chain that rounded at each step would drift a cent away from
// it over decades, and two places on the page would disagree. (This is a projection, not a balance that reconciles against
// a statement, so the "round at every step" rule for running balances does not apply; the spec states the one rounding.)
//
// The growth factor is `(10000 + bp) / 10000`, one correctly rounded division of two integers, so 700 bp is the double
// nearest 1.07 and a zero rate is exactly 1 (and so exactly the start at every age: no power drift). A value that would
// exceed Number.MAX_SAFE_INTEGER cents is `null`: past that bound a double cannot hold every whole cent, and a
// precision-damaged integer shown as money is worse than "—".
//
// ─── NULL IS NOT ZERO ─────────────────────────────────────────────────────────────────────────
//
// A `null` start (no linked account, or none with a reading) projects nothing: every value is null and there are no
// points, so the chart draws no series rather than a flat line at zero. A start of 0 is a real reading and projects to 0
// at every age. The sign is not touched: only non-liability investment accounts may be linked (the route's write-time
// rule), so the start is a magnitude already, and nothing here clamps or abs()es it.
//
// ─── RT2: THE DRAWDOWN (plan/tasks/RT2-retirement-drawdown, SPEC "The model, fully stated", GATES A0) ──────────
//
// With a yearly spend set (integer cents in TODAY's dollars), the projection becomes a drawdown. With the spend null
// (blank) nothing below runs and the result is exactly RT1's, key for key, so an existing row's page cannot move.
// `t` counts whole months from today, as above, and:
//   g = (1 + growth)^(1/12)   q = (1 + inflation)^(1/12)   W(t) = (spend / 12) × q^t   F = max(0, 12×R − ageMonths)
//   B(t) = start × (1 + growth)^(t/12) for t ≤ F           (the RT1 expression itself, so "At R" is unchanged)
//   B(t+1) = (B(t) − W(t)) × g for t ≥ F                    (withdraw at the START of the month, then grow)
// The order is the decision that moves the answer most: growing first would credit a month's growth on money that has
// already been spent, and the tests pin that it is not used. Inflation counts from TODAY, not from the retirement date,
// so the first withdrawal is already today's spend translated to that date, and twelve months from today the spend is
// exactly (1 + inflation) times today's. The spend is never rounded to a whole cent per month: a spend that is not a
// multiple of 12 cents leaves a fraction of a cent each month, and rounding it would end a balance that should reach
// exactly zero one month late.
//
// ONE ROUNDING, AS RT1: the recursion carries the unrounded double, and only the reported value of an instant is rounded
// (half away from zero) and clamped at 0. The reported value is normalised so it is never -0. The depletion instant `T`
// is the first t ≥ F whose REPORTED value is ≤ 0, so float dust of a balance that should be exactly zero cannot move
// it by a month. The chart ends at E = min(T, C), where C is the month the person turns `RETIREMENT_MAX_AGE`; a balance
// still positive at C "lasts past" that age. A balance beyond Number.MAX_SAFE_INTEGER at any instant up to E makes the
// whole drawdown unknown (`lasts: null`), never a precision-damaged depletion age.
//
// The first-withdrawal age (the 401k marker) never gates spending: spending starts at the retirement age (owner D1).
// RT8 keeps that for the money outside the 401k and gates ONLY the 401k pool on it (below).
//
// ─── RT8: TWO POOLS (plan/tasks/RT8-retirement-withdrawal-order, SPEC "The model, fully stated", owner D1-D4) ─────────
//
// RT8 supersedes RT5 proportional bands: the drawdown now runs two real pools instead of one lump drawn as two shares.
// K is the 401k pool (`k401StartCents`, the part of `startCents` held in 401k-subtype accounts) and O is everything else
// (`startCents - k401StartCents`). Both grow at the one rate. With V = max(0, 12×withdrawalAge − ageMonths):
//   t ≤ F           K(t) = K0 × growth^(t/12), O(t) = O0 × growth^(t/12)     (no withdrawal, the RT1 expression per pool)
//   F ≤ t < V       payK = 0, payO = min(O, W)                               (D2: the 401k is not touched)
//   t ≥ V           payK = min(K, W), payO = min(O, W − payK)                (D3: the 401k first, O completes the month)
//   then            K(t+1) = (K − payK) × g, O(t+1) = (O − payO) × g          (withdraw at the START, then grow, as RT2)
// The part of a phase-2 month's spend that O could not pay is DROPPED (D4): never taken from the 401k early, never carried
// to a later month. A month where that dropped part is at least half a cent while the 401k still reports a cent is a GAP
// month; the gap is one run from its first month to V, because an empty O stays empty and K only grows before V.
//
// ONE ROUNDING STILL: both pools are carried unrounded. The reported total is the unrounded SUM rounded once (so for
// t ≤ F it is the RT1 value of the summed start, and "At <retirement age>" cannot move). The 401k band is K rounded once;
// the other band is total minus the 401k band, so the two bands add to the total to the cent and the chart's stack top is
// the total line. Rounding the two pools apart and adding them would disagree with the total by a cent in some months.
// Depletion is still decided on the reported TOTAL: a gap month has a 401k of at least a cent, so it is never depletion.
//
// SINGLE POOL IS RT2 EXACTLY. With no 401k (K0 null or 0) K stays 0, `0 + O` is O, payK is 0 and min(O, W) withdraws the
// same double RT2's `balance − W` did until the month O runs short, where RT2 went below zero and this stops at zero:
// both report 0 at the next instant. So every RT2 value, point, milestone and depletion age is unchanged byte for byte.
//
// ─── RT9: A SOCIAL SECURITY BENEFIT REDUCES THE WITHDRAWAL (plan/tasks/RT9-retirement-ssa-benefits, SPEC "The model") ──
//
// The household types one MONTHLY benefit per possible claim age (62 to 70, integer cents, today's dollars) and picks the
// age it claims at. The amount used is the one typed for EXACTLY that age: a blank amount for the chosen age is "no
// benefit", never a neighbour's amount, because the nine figures are the owner's own reading of his statement and an
// interpolated one would be a number nobody stated. With S = 12 × claimAge − ageMonths (negative when already claiming):
//   N(t) = max(0, spend/12 − b) × inflation^(t/12)   for t ≥ S       (else W(t), RT2's spend of the month)
// The subtraction is made in TODAY's dollars and only then inflated, for two reasons. A benefit equal to the monthly spend
// then gives exactly 0, not 1e-11 of float dust that would read as a positive withdrawal or a gap month. And the benefit
// rises with the spend from today, as SSA's own cost-of-living rise is meant to track prices; inflating it from the claim
// month instead would make a later claim worth less in real terms, which is not what the owner typed. Nothing is withdrawn
// before F, so a claim before the retirement age changes nothing until F, and those earlier benefit months are not banked
// either (RT11 keeps that, owner A0-1). RT9 floored the net at 0 and let a benefit above the spend vanish; RT11 (below)
// saves that surplus into the other investments instead.
//
// The benefit is IN FORCE only with a claim age, a non-null amount for it above 0, and a spend. A typed 0 is stored and
// shown as 0 but is numerically no benefit, and it is reported as not in force so no "Claims SSA" marker is drawn for it.
// When the benefit is not in force the loop below runs the RT8 expression itself, so every RT8 figure is unchanged.
//
// THE GAP CAN NOW END BEFORE V. A gap month is still RT8's (F ≤ t < V, uncovered ≥ half a cent, the 401k reports a cent),
// but a benefit can take the net below half a cent in the middle of the stretch, and from then on nothing is uncovered.
// The gap is still ONE run (an empty O stays empty and the net only falls in today's dollars), and it ends at the first
// month after its start that is not a gap month, or at V when every month to V is one. That first non-gap month is the
// claim month (or F, if the claim came before the run began), so a gap closed by the benefit ends at the claim age on the
// card and on the chart, not at the withdrawal age.
//
// ─── RT10: WHERE EACH MONTH'S SPENDING COMES FROM (plan/tasks/RT10-retirement-tooltip-sources, SPEC "The per-month draws") ──
//
// The chart's tooltip says, for the year starting at a point, how much of the spending the 401k, Social Security, the other
// investments and nothing at all ("Uncovered") paid. So the loop below also REPORTS, per month, four amounts it already
// computes or can read off what it computes; it decides nothing new, and no figure above is derived from them:
//   K draw      payK(t), the RT8 value (0 before V)
//   O draw      payO(t)
//   SSA         the FULL benefit b × inflation^(t/12) while the benefit is in force and t ≥ max(S, F), else 0 (RT11: it
//               was the covered part min(b, spend/12) inflated; RT11 shows the whole benefit, and a surplus above the spend is
//               the deposit below)
//   Uncovered   N(t) − payO(t) in a month of the reported gap run, else 0 (never negative)
// They exist only for F ≤ t < E. Before F nothing is withdrawn, so a benefit claimed earlier covers nothing there (those
// months are not banked, RT9); at E the loop stops before withdrawing. A month in which the money simply RUNS OUT is not a
// gap month (RT8 edge rule 1: no 401k left to hold back, so it is depletion): the part the pools could not pay is in none of
// the four, and that month's four add to less than W(t) + D(t). In every other month they add to W(t) + D(t) within float
// dust, D(t) being RT11's deposit (0 whenever the benefit is at most the spend).
// Like the pools they are carried unrounded; the view rounds a year's sum once. Indexed by the same t as `monthlyCents`.
//
// ─── RT11: A SURPLUS BENEFIT IS SAVED (plan/tasks/RT11-retirement-ssa-full-benefit, SPEC "The model", owner A0) ──────────
//
// A benefit larger than the month's spend used to cover the spend and lose the rest. From the first month a benefit is in
// force AND money is being spent, t ≥ max(S, F), the surplus is now deposited into the other investments:
//   D(t) = max(0, b − spend/12) × inflation^(t/12)
// subtracted in today's dollars before inflating, exactly like the net, so a benefit equal to the monthly spend deposits
// exactly 0 and one a cent above it deposits one cent inflated. N(t) and D(t) are never both positive. The month's order is
// check (depletion and the cap, unchanged, so a total of 0 ends the drawdown BEFORE any deposit and a later benefit revives
// nothing), pay N(t) (RT8 order), deposit D(t) into O, then grow both pools: a deposit made at the start of a month earns
// that month's growth. The deposit only ever goes to O, never to the 401k pool, before or after V: the 401k band, the
// gap, "lasts" and E are therefore decided on exactly the quantities they were before (with b > spend/12 the net is
// already 0 from max(S, F), so nothing is charged after it), and only the totals and the SSA draw can move. No month
// before F receives a deposit, so the growth-only closed form up to F and "At <retirement age>" cannot move. A total
// pushed past Number.MAX_SAFE_INTEGER by deposits is the unknown drawdown, as any other overflow.

import { RETIREMENT_INFLATION_DEFAULT_BP, RETIREMENT_MAX_AGE, type RetirementSettings } from '@b8/contracts/retirement';
import { cents } from './giftMatch';

/** A milestone that is behind today has no value and no marker; one exactly at today sits on today's point. */
export type MilestoneStatus = 'passed' | 'now' | 'future';

export interface RetirementMilestone {
  /** The age in whole years, as stored. */
  age: number;
  status: MilestoneStatus;
  /** Whole months from today to the month this age is reached; negative when passed. */
  monthsAhead: number;
  /** The calendar year and month this age is reached (the birth month of birthYear + age). */
  year: number;
  month: number;
  /**
   * The projected value in integer cents; null when passed, when there is no start, or beyond the safe range. With a
   * spend (RT2), the withdrawal milestone is the drawdown balance, and a real 0 once the money has run out.
   */
  valueCents: number | null;
}

export interface RetirementPoint {
  /**
   * 'today' for the first point; 'age' for every whole age after it; 'end' (RT2 only) for the depletion instant when it
   * does not fall on a whole age.
   */
  kind: 'today' | 'age' | 'end';
  /** Age in years: whole for an 'age' point, ageMonths / 12 for today's (59.5 for 59 years 6 months) and for an 'end'. */
  age: number;
  /** Whole months from today (0 for today's point). */
  monthsAhead: number;
  year: number;
  month: number;
  /** Integer cents, or null beyond the safe range. */
  valueCents: number | null;
}

export interface RetirementProjectionInput {
  /** The database's CURRENT_DATE as 'YYYY-MM-DD'. Only the year and month are read. */
  today: string;
  birthYear: number;
  birthMonth: number;
  retirementAge: number;
  withdrawalAge: number;
  /** Yearly growth in whole basis points (700 = 7.00%). */
  growthBp: number;
  /** The sum of the linked accounts' latest readings in integer cents, or null when there is none. */
  startCents: number | null;
  /**
   * RT8: the part of `startCents` held in 401k accounts (pool K), integer cents. `null`, absent or 0 is "no 401k": every
   * cent of the start is pool O and the result is RT2's. Ignored when `startCents` is null (nothing is projected). Pool O
   * is `startCents − k401StartCents`, so a pool with no reading is a null and never a summed zero.
   */
  k401StartCents?: number | null;
  /**
   * RT2: the yearly spend in today's dollars, integer cents. `null` or absent is "no drawdown" (the RT1 result exactly);
   * 0 is a real drawdown that withdraws nothing (GATES A0-1).
   */
  annualSpendCents?: number | null;
  /** RT2: yearly inflation of the spend in whole basis points. Read only when a spend is set. */
  inflationBp?: number;
  /**
   * RT9: the whole-year age the household claims Social Security at (62 to 70). `null` or absent is "not claiming": no
   * benefit, the RT8 result.
   */
  ssaClaimAge?: number | null;
  /**
   * RT9: the typed MONTHLY benefit for each claim age, integer cents in today's dollars, as the settings carry it. Only
   * the key of `ssaClaimAge` is read; a `null` there is "no benefit", never a neighbouring age's amount.
   */
  ssaBenefits?: RetirementSettings['ssaBenefits'] | null;
}

/**
 * How long the money lasts (RT2). `until`: the reported balance first reaches 0 at `monthsAhead` (= T) months from today,
 * when the person is `ageMonths` old, in calendar `year`/`month`. `past`: it is still above zero at `RETIREMENT_MAX_AGE`.
 */
export type RetirementLasts =
  | { kind: 'until'; monthsAhead: number; ageMonths: number; year: number; month: number }
  | { kind: 'past'; age: number };

/** The drawdown facts (RT2), present on a result only when a spend is set. */
export interface RetirementDrawdown {
  annualSpendCents: number;
  inflationBp: number;
  /** F: whole months from today to the first withdrawal (0 when the retirement age is today or behind it). */
  firstWithdrawalMonths: number;
  /** C: whole months from today to `RETIREMENT_MAX_AGE` (0 when already that old). */
  capMonths: number;
  /** "Lasts until" or "lasts past"; null when nothing is projected (null start) or the balance leaves the safe range. */
  lasts: RetirementLasts | null;
  /** E = min(T, C): the instant of the last point, in months from today; null exactly when `lasts` is null. */
  endMonths: number | null;
  /**
   * The reported (once-rounded, clamped) balance at every month 0..E, so `monthlyCents[t]` is B(t) as the page would show
   * it. Empty when `lasts` is null. The points and the withdrawal milestone are read from this same array.
   */
  monthlyCents: number[];
  /**
   * RT8: the reported 401k band at every month 0..E (pool K rounded once, clamped at 0), the same length as
   * `monthlyCents`. The other-investments band of month t is `monthlyCents[t] − monthlyK401Cents[t]`, never rounded on
   * its own, so the two bands add to the total exactly. Empty when `lasts` is null.
   */
  monthlyK401Cents: number[];
  /**
   * RT8 (D4): the uncovered stretch, in months from today. `startMonths` is the first gap month s, `endMonths` the month
   * after its last gap month: the month the 401k starts paying (V, capped at C), or (RT9) the month a Social Security
   * benefit takes the net withdrawal below half a cent, when that comes first. The months s..endMonths−1 withdrew less than
   * the spend and that shortfall is not carried forward. Null when there is no gap month or `lasts` is null.
   */
  gap: { startMonths: number; endMonths: number } | null;
  /**
   * RT9: the Social Security benefit, present ONLY when it is in force (a claim age, a typed amount above 0 for exactly that
   * age, and a spend). Absent, not null, otherwise, so a result with no benefit deep-equals RT8's. `claimMonths` is S, the
   * month from today the benefit starts reducing the withdrawal (negative when the claim age is behind today: then it is
   * in force from today's month, and before F nothing is withdrawn anyway). `monthlyCents` is the typed amount, today's
   * dollars.
   */
  ssa?: { claimAge: number; monthlyCents: number; claimMonths: number };
  /**
   * RT10: what paid the spending of every month 0..E (see the RT10 header), unrounded cents, each array the same length as
   * `monthlyCents` and indexed by the same t. All four are 0 before F and at E itself. Empty exactly when `monthlyCents` is
   * (an unknown drawdown). None is ever negative.
   */
  monthlyDraws: RetirementMonthlyDraws;
}

/** RT10: the four per-month amounts of the spending, in unrounded cents (see the RT10 header for each one's rule). */
export interface RetirementMonthlyDraws {
  /** payK(t): what the 401k paid. */
  k401: number[];
  /** RT11: the FULL Social Security benefit of the month, inflated from today, for max(S, F) ≤ t < E (else 0). */
  ssa: number[];
  /** payO(t): what the other investments paid. */
  other: number[];
  /** The dropped part of an RT8 gap month (N − payO). Never the unpaid part of a month in which the money runs out. */
  uncovered: number[];
}

export type RetirementProjection =
  | {
      ok: true;
      /** Age today in whole months. */
      ageMonths: number;
      startCents: number | null;
      retirement: RetirementMilestone;
      withdrawal: RetirementMilestone;
      /**
       * Today's point, then one point per whole age after today up to the withdrawal age. Empty when the start is null.
       * With a spend (RT2) the points run to `drawdown.endMonths` instead, ending with an 'end' point when that instant is
       * not a whole age.
       */
      points: RetirementPoint[];
      /** RT2 only: absent (not undefined-valued) when no spend is set, so a null spend deep-equals the RT1 result. */
      drawdown?: RetirementDrawdown;
    }
  /** `invalid-birth`: the birth year-month is after today's. `age-order`: retirement age is after the withdrawal age. */
  | { ok: false; reason: 'invalid-birth' | 'age-order' | 'invalid-today' };

/** RT9: the `ssaBenefits` key of a claim age (62 is `age62`). */
export function ssaKey(age: number): keyof RetirementSettings['ssaBenefits'] {
  return `age${age}` as keyof RetirementSettings['ssaBenefits'];
}

/** Half away from zero, which is Math.round for the normal non-negative case. */
function roundHalfAwayFromZero(x: number): number {
  return x < 0 ? -Math.round(-x) : Math.round(x);
}

/**
 * The value after `monthsAhead` months: ONE rounding of startCents × factor^(n/12). Null when it leaves the range a double
 * holds exactly. `monthsAhead / 12` is a float division on purpose; an integer division would credit no growth for a
 * part-year.
 */
export function valueAfterMonths(startCents: number, growthBp: number, monthsAhead: number): number | null {
  const factor = (10000 + growthBp) / 10000;
  const raw = startCents * Math.pow(factor, monthsAhead / 12);
  if (!Number.isFinite(raw)) return null;
  const rounded = roundHalfAwayFromZero(raw);
  return Math.abs(rounded) > Number.MAX_SAFE_INTEGER ? null : rounded;
}

/** The year and month of an ISO date's first seven characters, or null when it is not 'YYYY-MM-…'. */
function yearMonthOf(today: string): { year: number; month: number } | null {
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(today);
  if (!m) return null;
  const month = Number(m[2]);
  return month >= 1 && month <= 12 ? { year: Number(m[1]), month } : null;
}

/** Projects the start forward. Refuses (never swaps or clamps) a retirement age after the withdrawal age and a future birth. */
export function projectRetirement(input: RetirementProjectionInput): RetirementProjection {
  const now = yearMonthOf(input.today);
  if (now === null) return { ok: false, reason: 'invalid-today' };
  if (input.retirementAge > input.withdrawalAge) return { ok: false, reason: 'age-order' };
  const ageMonths = now.year * 12 + now.month - (input.birthYear * 12 + input.birthMonth);
  if (ageMonths < 0) return { ok: false, reason: 'invalid-birth' };

  const { startCents, growthBp } = input;
  const valueAt = (n: number): number | null => (startCents === null ? null : valueAfterMonths(startCents, growthBp, n));

  const milestone = (age: number): RetirementMilestone => {
    const monthsAhead = 12 * age - ageMonths;
    const status: MilestoneStatus = monthsAhead < 0 ? 'passed' : monthsAhead === 0 ? 'now' : 'future';
    return {
      age,
      status,
      monthsAhead,
      year: input.birthYear + age,
      month: input.birthMonth,
      valueCents: status === 'passed' ? null : valueAt(monthsAhead),
    };
  };

  // Today's point, then every whole age strictly after today up to the withdrawal age. An age reached exactly this month
  // is today's point itself (n = 0), not a second point at the same x. When the withdrawal age is behind today, the loop
  // adds nothing and only today's point remains.
  const points: RetirementPoint[] = [];
  if (startCents !== null) {
    points.push({ kind: 'today', age: ageMonths / 12, monthsAhead: 0, year: now.year, month: now.month, valueCents: valueAt(0) });
    for (let age = Math.floor(ageMonths / 12) + 1; age <= input.withdrawalAge; age++) {
      const n = 12 * age - ageMonths;
      points.push({ kind: 'age', age, monthsAhead: n, year: input.birthYear + age, month: input.birthMonth, valueCents: valueAt(n) });
    }
  }

  const spend = input.annualSpendCents;
  if (spend === null || spend === undefined) {
    return {
      ok: true,
      ageMonths,
      startCents,
      retirement: milestone(input.retirementAge),
      withdrawal: milestone(input.withdrawalAge),
      points,
    };
  }
  return projectDrawdown(input, now, ageMonths, spend, input.inflationBp ?? RETIREMENT_INFLATION_DEFAULT_BP, milestone);
}

/** The reported value of an unrounded balance: one rounding, clamped at 0, never -0. Null beyond the safe range. */
function reported(raw: number): number | null {
  if (!(raw <= Number.MAX_SAFE_INTEGER)) return null; // also catches NaN and +Infinity
  const rounded = roundHalfAwayFromZero(raw);
  return rounded > 0 ? rounded : 0;
}

/**
 * The drawdown result (see the RT2 header). The retirement milestone and every instant up to F are the RT1 expression;
 * from F on, the recursion carries the unrounded balance and only reports a rounded one.
 */
function projectDrawdown(
  input: RetirementProjectionInput,
  now: { year: number; month: number },
  ageMonths: number,
  spend: number,
  inflationBp: number,
  milestone: (age: number) => RetirementMilestone
): RetirementProjection & { ok: true } {
  const { startCents, growthBp } = input;
  const F = Math.max(0, 12 * input.retirementAge - ageMonths);
  const V = Math.max(0, 12 * input.withdrawalAge - ageMonths);
  const C = Math.max(0, 12 * RETIREMENT_MAX_AGE - ageMonths);
  const retirement = milestone(input.retirementAge);
  const rt1Withdrawal = milestone(input.withdrawalAge);
  const drawdown: RetirementDrawdown = {
    annualSpendCents: spend,
    inflationBp,
    firstWithdrawalMonths: F,
    capMonths: C,
    lasts: null,
    endMonths: null,
    monthlyCents: [],
    monthlyK401Cents: [],
    gap: null,
    monthlyDraws: { k401: [], ssa: [], other: [], uncovered: [] },
  };
  // RT9: the benefit, only when in force (see the header). `benefit` is 0 otherwise, and then the loop is RT8's.
  const claimAge = input.ssaClaimAge ?? null;
  const typed = claimAge === null ? null : (input.ssaBenefits?.[ssaKey(claimAge)] ?? null);
  const S = claimAge === null ? 0 : 12 * claimAge - ageMonths;
  const inForce = claimAge !== null && typed !== null && typed > 0;
  if (inForce) drawdown.ssa = { claimAge, monthlyCents: typed, claimMonths: S };
  const calendar = (n: number) => {
    const total = now.year * 12 + (now.month - 1) + n;
    return { year: Math.floor(total / 12), month: (total % 12) + 1 };
  };

  // A null start projects nothing, as in RT1: no points, null milestones, an unknown "lasts".
  if (startCents === null) {
    return { ok: true, ageMonths, startCents, retirement, withdrawal: rt1Withdrawal, points: [], drawdown };
  }

  // The two starting pools (RT8). A null 401k part is a 401k of 0, which is the RT2 single pool.
  const k0 = input.k401StartCents ?? 0;
  const o0 = startCents - k0;
  const growth = (10000 + growthBp) / 10000;
  const g = Math.pow(growth, 1 / 12);
  const inflation = (10000 + inflationBp) / 10000;
  const monthly = spend / 12; // a fraction of a cent on purpose: never rounded per month
  // RT9: the net of a claimed month in today's dollars, floored at 0 BEFORE inflating, so a benefit equal to the monthly
  // spend is exactly 0 (no float dust). Not rounded to a cent either.
  const claimedMonthly = inForce ? Math.max(0, monthly - typed) : monthly;
  // RT11: the surplus of a claimed month in today's dollars, the mirror of the net and floored the same way, so at most one
  // of the two is positive and a benefit equal to the spend deposits exactly 0.
  const surplusMonthly = inForce ? Math.max(0, typed - monthly) : 0;
  const values: number[] = []; // the reported total of every instant 0..E
  const k401Values: number[] = []; // the reported 401k band of every instant 0..E
  const draws: RetirementMonthlyDraws = { k401: [], ssa: [], other: [], uncovered: [] }; // RT10, every instant 0..E
  const noDraw = () => {
    draws.k401.push(0);
    draws.ssa.push(0);
    draws.other.push(0);
    draws.uncovered.push(0);
  };
  let k = 0;
  let o = 0;
  let gapStart: number | null = null;
  let gapEnd: number | null = null;
  let overflow = false;
  let lasts: RetirementLasts | null = null;
  for (let t = 0; ; t++) {
    // Up to F each pool is the RT1 closed form of the same month, and the total is the RT1 value of the summed start
    // itself (not the sum of the two pools' powers), so the growth-only figure cannot drift by a cent.
    if (t <= F) {
      k = k0 * Math.pow(growth, t / 12);
      o = o0 * Math.pow(growth, t / 12);
    }
    const shown = reported(t <= F ? startCents * Math.pow(growth, t / 12) : k + o);
    if (shown === null) {
      overflow = true;
      break;
    }
    // K ≤ K + O, so a total inside the safe range has a 401k inside it too.
    const shownK = reported(k) ?? 0;
    values.push(shown);
    k401Values.push(shownK);
    if (t >= F && shown <= 0) {
      const at = calendar(t);
      lasts = { kind: 'until', monthsAhead: t, ageMonths: ageMonths + t, year: at.year, month: at.month };
      noDraw(); // E itself: the loop stops before withdrawing
      break;
    }
    if (t >= C) {
      lasts = { kind: 'past', age: RETIREMENT_MAX_AGE };
      noDraw();
      break;
    }
    if (t >= F) {
      const claimed = inForce && t >= S;
      const inflate = Math.pow(inflation, t / 12);
      const due = (claimed ? claimedMonthly : monthly) * inflate;
      // RT11: the deposit of the month (0 unless the benefit is above the spend), into O only, after the withdrawal.
      const deposit = claimed ? surplusMonthly * inflate : 0;
      // Phase 2 (before the withdrawal age) never touches the 401k; phase 3 takes it first and O completes the month.
      const payK = t >= V ? Math.min(k, due) : 0;
      const payO = Math.min(o, due - payK);
      // The uncovered part of a phase-2 month is dropped. It is a gap month only when it would show as a cent and the
      // 401k, which the rule keeps closed, still holds a reported cent; otherwise an empty O with no 401k is depletion.
      let inGap = false;
      if (t < V) {
        const gapMonth = due - payO >= 0.5 && shownK >= 1;
        if (gapStart === null && gapMonth) gapStart = t;
        // RT9: the run ends at its first covered month (the benefit took the net below half a cent); one run only, so a
        // later month is never a second start.
        else if (gapStart !== null && gapEnd === null && !gapMonth) gapEnd = t;
        // RT10: a month of the reported run [gapStart, gapEnd), which is every month from its start until it closes.
        inGap = gapStart !== null && gapEnd === null;
      }
      draws.k401.push(payK);
      draws.ssa.push(claimed ? typed * inflate : 0);
      draws.other.push(payO);
      // payK is 0 before V, so this is N − payO; the clamp only keeps float dust from reading as a negative amount.
      draws.uncovered.push(inGap ? Math.max(0, due - payK - payO) : 0);
      k = (k - payK) * g;
      o = (o - payO + deposit) * g;
    } else {
      noDraw(); // before F nothing is withdrawn
    }
  }

  if (overflow || lasts === null) {
    // The whole drawdown is unknown. Today's point keeps the start (it is a reading, not a projection); every later
    // value is null, so the page draws no series past today and states no depletion age, and no gap is claimed.
    const points: RetirementPoint[] = [
      { kind: 'today', age: ageMonths / 12, monthsAhead: 0, year: now.year, month: now.month, valueCents: valueAfterMonths(startCents, growthBp, 0) },
    ];
    for (let age = Math.floor(ageMonths / 12) + 1; age <= input.withdrawalAge; age++) {
      const n = 12 * age - ageMonths;
      points.push({ kind: 'age', age, monthsAhead: n, year: input.birthYear + age, month: input.birthMonth, valueCents: null });
    }
    const withdrawal = rt1Withdrawal.status === 'passed' ? rt1Withdrawal : { ...rt1Withdrawal, valueCents: null };
    return { ok: true, ageMonths, startCents, retirement, withdrawal, points, drawdown };
  }

  const E = values.length - 1;
  drawdown.lasts = lasts;
  drawdown.endMonths = E;
  drawdown.monthlyCents = values;
  drawdown.monthlyK401Cents = k401Values;
  drawdown.monthlyDraws = draws;
  // V ≤ C because the withdrawal age is at most RETIREMENT_MAX_AGE; the min only keeps a band off the far side of the axis.
  drawdown.gap = gapStart === null ? null : { startMonths: gapStart, endMonths: gapEnd ?? Math.min(V, C) };

  // Today's point, every whole age strictly after today up to E, then E itself when it is not already one of them.
  const points: RetirementPoint[] = [{ kind: 'today', age: ageMonths / 12, monthsAhead: 0, year: now.year, month: now.month, valueCents: values[0] }];
  for (let age = Math.floor(ageMonths / 12) + 1; 12 * age - ageMonths <= E; age++) {
    const n = 12 * age - ageMonths;
    points.push({ kind: 'age', age, monthsAhead: n, year: input.birthYear + age, month: input.birthMonth, valueCents: values[n] });
  }
  if (E > 0 && (ageMonths + E) % 12 !== 0) {
    const at = calendar(E);
    points.push({ kind: 'end', age: (ageMonths + E) / 12, monthsAhead: E, year: at.year, month: at.month, valueCents: values[E] });
  }

  // "At W" is the drawdown balance while money remains and a real 0 from T on. W ≤ RETIREMENT_MAX_AGE, so n ≤ C, and an
  // n beyond E can only be at or after T.
  const n = rt1Withdrawal.monthsAhead;
  const withdrawal: RetirementMilestone =
    rt1Withdrawal.status === 'passed' ? rt1Withdrawal : { ...rt1Withdrawal, valueCents: n <= E ? values[n] : 0 };

  return { ok: true, ageMonths, startCents, retirement, withdrawal, points, drawdown };
}

// ─── The starting value ──────────────────────────────────────────────────────────────────────

/**
 * A NUMERIC(14,2) value as Postgres prints it ('1234.50') to integer cents, by an exact decimal parse of the text (the
 * shared `cents` of giftMatch.ts), never through `Number(text) * 100`. Null for anything that is not a plain decimal with
 * at most two fraction digits, which a NUMERIC(14,2) column never prints. The magnitude stays far below 2^53 at 14 digits,
 * so the bigint converts to a number exactly.
 */
export function numericToCents(text: string): number | null {
  const c = cents(text);
  return c === null ? null : Number(c);
}

/** The latest reading of one linked account in integer cents, or null when it has none. */
export interface LinkedReading {
  valueCents: number | null;
}

export interface StartingValue {
  /** The integer sum of the readings that exist; null when no linked account has one. */
  startCents: number | null;
  /** How many linked accounts have no reading yet (counted, never summed as 0). */
  withoutReading: number;
  linked: number;
}

/**
 * Sums the linked accounts' readings as integers. An account with no reading is counted in `withoutReading` and is not a
 * zero in the sum; when none has a reading the start is null, so "no balance yet" never renders as a projection of 0.
 */
export function startingValue(readings: readonly LinkedReading[]): StartingValue {
  let sum = 0;
  let counted = 0;
  for (const r of readings) {
    if (r.valueCents === null) continue;
    sum += r.valueCents;
    counted++;
  }
  return { startCents: counted === 0 ? null : sum, withoutReading: readings.length - counted, linked: readings.length };
}
