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

import { RETIREMENT_INFLATION_DEFAULT_BP, RETIREMENT_MAX_AGE } from '@b8/contracts/retirement';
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
   * RT2: the yearly spend in today's dollars, integer cents. `null` or absent is "no drawdown" (the RT1 result exactly);
   * 0 is a real drawdown that withdraws nothing (GATES A0-1).
   */
  annualSpendCents?: number | null;
  /** RT2: yearly inflation of the spend in whole basis points. Read only when a spend is set. */
  inflationBp?: number;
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
  };
  const calendar = (n: number) => {
    const total = now.year * 12 + (now.month - 1) + n;
    return { year: Math.floor(total / 12), month: (total % 12) + 1 };
  };

  // A null start projects nothing, as in RT1: no points, null milestones, an unknown "lasts".
  if (startCents === null) {
    return { ok: true, ageMonths, startCents, retirement, withdrawal: rt1Withdrawal, points: [], drawdown };
  }

  const growth = (10000 + growthBp) / 10000;
  const g = Math.pow(growth, 1 / 12);
  const inflation = (10000 + inflationBp) / 10000;
  const monthly = spend / 12; // a fraction of a cent on purpose: never rounded per month
  const values: number[] = []; // the reported value of every instant 0..E
  let balance = 0;
  let overflow = false;
  let lasts: RetirementLasts | null = null;
  for (let t = 0; ; t++) {
    // Up to F the balance is the RT1 closed form of the same month, so it cannot drift from the growth-only figure.
    if (t <= F) balance = startCents * Math.pow(growth, t / 12);
    const shown = reported(balance);
    if (shown === null) {
      overflow = true;
      break;
    }
    values.push(shown);
    if (t >= F && shown <= 0) {
      const at = calendar(t);
      lasts = { kind: 'until', monthsAhead: t, ageMonths: ageMonths + t, year: at.year, month: at.month };
      break;
    }
    if (t >= C) {
      lasts = { kind: 'past', age: RETIREMENT_MAX_AGE };
      break;
    }
    if (t >= F) balance = (balance - monthly * Math.pow(inflation, t / 12)) * g;
  }

  if (overflow || lasts === null) {
    // The whole drawdown is unknown. Today's point keeps the start (it is a reading, not a projection); every later
    // value is null, so the page draws no series past today and states no depletion age.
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
