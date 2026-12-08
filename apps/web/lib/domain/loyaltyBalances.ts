// The /travel balances table (P8-42i) — the one piece of arithmetic the table does: how long ago a
// membership's balance was read, as words for its Updated cell. Pure: both dates arrive as arguments,
// so a test fixes them and nothing here reads a clock.
//
// ─── THE AGE IS A DISPLAY, NEVER A RULE ───────────────────────────────────────────────────────
//
// Whether a balance is old enough to need a screenshot is the server's decision
// (`overview.inboxRead.screenshotDue`, decided in Postgres from the inbox coverage and the silence
// constant). These words decide nothing: not the amber dot, not a chip, not a count. A reading the
// server does not list stays unmarked however many years these words say it is.
//
// ─── CALENDAR DAYS, NO TIME OF DAY ────────────────────────────────────────────────────────────
//
// Both dates are `YYYY-MM-DD` text: the as-of date as Postgres stored it, and "today" as the device's
// calendar day (`localIsoDate`). Each is turned into a day number by civil-calendar arithmetic on its
// three fields, with no Date object, so no time zone and no daylight-saving hour can move the count
// by one. The day-number formula is the proleptic Gregorian one (eras of 400 years, March-based years
// so the leap day is the last day of its year), which makes the leap day and the year boundary
// ordinary subtraction.

import type { LoyaltyObservationSource } from '@b8/contracts/loyalty';

/** The source words, the same as the old per-membership source badge. */
export const SOURCE_WORD: Record<LoyaltyObservationSource, string> = {
  typed: 'typed',
  import: 'imported',
  email: 'email',
  screenshot: 'screenshot',
};

/** Days since 1970-01-01 of a `YYYY-MM-DD` calendar date, by civil arithmetic alone. */
function dayNumber(iso: string): number {
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yearOfEra = y - era * 400;
  const dayOfYear = Math.floor((153 * ((month + 9) % 12) + 2) / 5) + day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

/**
 * How long before `today` the reading dated `asOf` was taken, in words.
 *
 * Whole calendar days `d`: up to zero is `today` (the server accepts a reading dated up to one day
 * ahead, so a negative count is today, never "-1 days ago"); one is `yesterday`; two to 59 are days;
 * 60 to 729 are whole months of thirty days, rounded down; 730 and over are whole years of 365 days,
 * rounded down. Rounding down means an age never reads as more than it is.
 */
export function relativeAge(asOf: string, today: string): string {
  const d = dayNumber(today) - dayNumber(asOf);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d <= 59) return `${d} days ago`;
  if (d <= 729) return `${Math.floor(d / 30)} months ago`;
  return `${Math.floor(d / 365)} years ago`;
}

/**
 * The Updated cell's text: `<age> · <source>` for a reading, and the dash for a membership with no
 * reading (never a zero, never an empty cell). With no `today` known yet — the server's render, before
 * the device's day is read (see `TravelBalancesTable`) — the as-of date itself stands in for the age.
 */
export function updatedText(asOf: string | null, source: LoyaltyObservationSource | null, today: string | null): string {
  if (asOf === null || source === null) return '—';
  return `${today === null ? asOf : relativeAge(asOf, today)} · ${SOURCE_WORD[source]}`;
}
