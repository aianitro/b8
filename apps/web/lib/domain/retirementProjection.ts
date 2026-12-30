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
  /** The projected value in integer cents; null when passed, when there is no start, or beyond the safe range. */
  valueCents: number | null;
}

export interface RetirementPoint {
  /** 'today' for the first point; 'age' for every whole age after it. */
  kind: 'today' | 'age';
  /** Age in years: whole for an 'age' point, ageMonths / 12 for today's (59.5 for 59 years 6 months). */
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
}

export type RetirementProjection =
  | {
      ok: true;
      /** Age today in whole months. */
      ageMonths: number;
      startCents: number | null;
      retirement: RetirementMilestone;
      withdrawal: RetirementMilestone;
      /** Today's point, then one point per whole age after today up to the withdrawal age. Empty when the start is null. */
      points: RetirementPoint[];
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

  return {
    ok: true,
    ageMonths,
    startCents,
    retirement: milestone(input.retirementAge),
    withdrawal: milestone(input.withdrawalAge),
    points,
  };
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
