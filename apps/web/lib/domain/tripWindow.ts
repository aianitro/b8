// Trips (TR1b) — the suggestion window: from twelve calendar months before a trip's first day through
// seven days after its last, both ends inclusive (SPEC.md S1 to S3).
//
// NO CLOCK, NO DATE OBJECT, as `./trips.ts`. A day is `YYYY-MM-DD` text and every step here is integer
// arithmetic on its three parts, with month lengths from the contract's `tripDaysInMonth` (leap years
// honoured, 2100 not one). The window does not depend on today, on the tab or on the trip's lines: only
// on `periodStart` and `periodEnd`, which the caller derives with `periodStartOf` / `periodEndOf`, so a
// month trip's window starts on the 1st and a year trip's on 1 January, never on the unit's text.
//
// TWELVE CALENDAR MONTHS IS NOT 365 DAYS. `2028-03-01` minus twelve months is `2027-03-01`; 365 days
// would give `2027-03-02` because 2028 holds a 29 February. The "from" end is therefore the same month
// and day of the earlier year, and the only day that cannot exist there — 29 February into a common
// year — is clamped to the last day of that month, `02-28`, never rolled into March and never emitted
// as an impossible `02-29`.
//
// There is no floor or ceiling on the result: the trip years are bounded (2000 to 2100), the charge
// dates are not, so `2000-01-01` gives `1999-01-01` and `2100-12-31` gives `2101-01-07`.

import { TRIP_SUGGESTION_DAYS_AFTER, TRIP_SUGGESTION_MONTHS_BEFORE, tripDaysInMonth, type TripPrecision } from '@b8/contracts/trips';
import { periodEndOf, periodStartOf } from './trips';

const pad = (n: number, width: number) => String(n).padStart(width, '0');
const dayText = (y: number, m: number, d: number) => `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}`;
const partsOf = (day: string): [number, number, number] =>
  [parseInt(day.slice(0, 4), 10), parseInt(day.slice(5, 7), 10), parseInt(day.slice(8, 10), 10)];

/**
 * `day` minus `months` calendar months: the same day number in the earlier month, clamped to that
 * month's last day when it has fewer days (only `02-29` into a common year, for twelve months).
 */
export function monthsBefore(day: string, months: number): string {
  const [y, m, d] = partsOf(day);
  const index = y * 12 + (m - 1) - months;
  const year = Math.floor(index / 12);
  const month = index - year * 12 + 1;
  return dayText(year, month, Math.min(d, tripDaysInMonth(year, month)));
}

/** The calendar day after `day`, carrying across month and year ends. */
export function nextDay(day: string): string {
  const [y, m, d] = partsOf(day);
  if (d < tripDaysInMonth(y, m)) return dayText(y, m, d + 1);
  return m < 12 ? dayText(y, m + 1, 1) : dayText(y + 1, 1, 1);
}

/** `day` plus `days` calendar days, one day at a time (seven steps at most here). */
export function daysAfter(day: string, days: number): string {
  let out = day;
  for (let i = 0; i < days; i++) out = nextDay(out);
  return out;
}

/** The window's first day: twelve calendar months before the trip's `periodStart`. */
export function suggestionWindowFrom(periodStart: string): string {
  return monthsBefore(periodStart, TRIP_SUGGESTION_MONTHS_BEFORE);
}

/** The window's last day: seven calendar days after the trip's `periodEnd`. */
export function suggestionWindowTo(periodEnd: string): string {
  return daysAfter(periodEnd, TRIP_SUGGESTION_DAYS_AFTER);
}

/** Both ends of a trip's suggestion window, inclusive, as day text. */
export function suggestionWindow(periodStart: string, periodEnd: string): { windowFrom: string; windowTo: string } {
  return { windowFrom: suggestionWindowFrom(periodStart), windowTo: suggestionWindowTo(periodEnd) };
}

/**
 * A stored trip's window, from its precision and unit texts: the window of its first and last DAY
 * (`periodStartOf` / `periodEndOf`), so `2027-04` starts from `2027-04-01` and `2027` from `2027-01-01`.
 */
export function tripSuggestionWindow(precision: TripPrecision, start: string, end: string): { windowFrom: string; windowTo: string } {
  return suggestionWindow(periodStartOf(precision, start), periodEndOf(precision, end));
}

/**
 * A travel item's window (TV1a SPEC.md Q13): `tripSuggestionWindow` for a dated item, unchanged, and
 * both ends `null` for an undated one, which has no date to window on (the contract then requires
 * `total` 0 and both lists empty). The triple is null together or not at all, as the database stores it; a half-null one throws.
 */
export function itemSuggestionWindow(
  precision: TripPrecision | null,
  start: string | null,
  end: string | null,
): { windowFrom: string; windowTo: string } | { windowFrom: null; windowTo: null } {
  if (precision === null && start === null && end === null) return { windowFrom: null, windowTo: null };
  // A half-null triple is unstorable (`trips_period_all_or_none`); meeting one is a wrong read, not "no date".
  if (precision === null || start === null || end === null) throw new RangeError('tripWindow: a stored period is half null');
  return tripSuggestionWindow(precision, start, end);
}
