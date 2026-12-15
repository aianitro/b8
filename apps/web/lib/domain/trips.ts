// Trips (TR1a) — the pure half: a trip's period as days, its tab, the order of each tab, the year it
// counts in, its label, and every money figure the server derives after Postgres has summed.
//
// NO CLOCK, NO DATE OBJECT. `today` is always a parameter, and in production it is Postgres's
// `CURRENT_DATE::text` (SPEC.md S3), never the server's wall clock: a page rendered a second before
// midnight in one zone and a route answering a second after it in another must not disagree about
// which tab a trip is on. A period is text in one fixed-width layout, so every comparison here is a
// plain string comparison and every month end comes from `tripDaysInMonth`, the contract's one
// derivation. Nothing parses `new Date('2027-04')`, which is UTC midnight and prints the day (or the
// month) before anywhere west of Greenwich.
//
// MONEY IS TEXT HERE TOO. Sums arrive from Postgres as exact decimal text; a difference or a gap is
// one subtraction, done in whole cents as a BigInt (`cents` / `fromCents`, the gift matcher's exact
// pair) and handed back as two-decimal text. `0.10 - 0.30` is `-0.20` and a twelve-digit estimate
// keeps every digit, which a JS number cannot promise.

import { tripDaysInMonth, type TripPrecision, type TripTab } from '@b8/contracts/trips';
import { cents, fromCents } from './giftMatch';

// ─── The period as days (SPEC.md S2) ────────────────────────────────────────────────────────────

const pad2 = (n: number) => String(n).padStart(2, '0');

/** The first day of the start unit: the day itself, the 1st of the month, or 1 January. */
export function periodStartOf(precision: TripPrecision, start: string): string {
  if (precision === 'day') return start;
  if (precision === 'month') return `${start}-01`;
  return `${start}-01-01`;
}

/**
 * The last day of the end unit: the day itself, the month's last day (leap years honoured, so
 * `2028-02` ends on the 29th and `2100-02` on the 28th), or 31 December.
 */
export function periodEndOf(precision: TripPrecision, end: string): string {
  if (precision === 'day') return end;
  if (precision === 'year') return `${end}-12-31`;
  const year = Number(end.slice(0, 4));
  const month = Number(end.slice(5, 7));
  return `${end}-${pad2(tripDaysInMonth(year, month))}`;
}

// ─── Tabs and their order (SPEC.md S3, S4) ──────────────────────────────────────────────────────

/**
 * Upcoming while the period's last day is today or later, Past from the day after. The boundary day
 * belongs to Upcoming: a trip ending today is still being taken.
 */
export function tripTab(periodEnd: string, today: string): TripTab {
  return periodEnd >= today ? 'upcoming' : 'past';
}

/** What the ordering needs of a trip. */
export interface TripOrderKey {
  id: number;
  periodStart: string;
  periodEnd: string;
}

const cmp = (a: string | number, b: string | number) => (a < b ? -1 : a > b ? 1 : 0);

/** Upcoming: soonest start first, then the shorter period, then the older id. */
export function compareUpcoming(a: TripOrderKey, b: TripOrderKey): number {
  return cmp(a.periodStart, b.periodStart) || cmp(a.periodEnd, b.periodEnd) || cmp(a.id, b.id);
}

/** Past: the most recently ended first, then the later start, then the newer id. */
export function comparePast(a: TripOrderKey, b: TripOrderKey): number {
  return cmp(b.periodEnd, a.periodEnd) || cmp(b.periodStart, a.periodStart) || cmp(b.id, a.id);
}

/** A copy of `trips` in the tab's order. */
export function sortForTab<T extends TripOrderKey>(tab: TripTab, trips: readonly T[]): T[] {
  return [...trips].sort(tab === 'upcoming' ? compareUpcoming : comparePast);
}

/**
 * The picker's order: every Upcoming trip in Upcoming order, then every Past one in Past order. The
 * late charge of a trip already taken is the common case for a Past entry, so Past is listed, after.
 */
export function pickerOrder<T extends TripOrderKey>(trips: readonly T[], today: string): T[] {
  const upcoming = trips.filter((t) => tripTab(t.periodEnd, today) === 'upcoming');
  const past = trips.filter((t) => tripTab(t.periodEnd, today) === 'past');
  return [...sortForTab('upcoming', upcoming), ...sortForTab('past', past)];
}

// ─── The roll-up year (SPEC.md S5) ──────────────────────────────────────────────────────────────

/**
 * The one calendar year a trip's whole estimate counts in: the year of its START. A trip from
 * December into January counts in December's year and in no other, so the year totals never count
 * one trip twice and never split it (no proration, SPEC.md Non-goals).
 */
export function rollupYearOf(start: string, end: string): number {
  void end; // Given on purpose, so the rule is visibly a choice between the two ends: the start.
  return Number(start.slice(0, 4));
}

/** Whether the period's start and end fall in different years; the UI says "spans two years". */
export function spansTwoYears(start: string, end: string): boolean {
  return start.slice(0, 4) !== end.slice(0, 4);
}

/** The roll-up year shown by default: the year after today's, on Postgres's calendar. */
export function defaultRollupYear(today: string): number {
  return Number(today.slice(0, 4)) + 1;
}

// ─── Money text (SPEC.md S14, "Rounding") ───────────────────────────────────────────────────────

function centsOf(text: string): bigint {
  const c = cents(text);
  if (c === null) throw new Error('trips: not a decimal amount');
  return c;
}

/** A request estimate (`"1200.5"`) as the two-decimal text the database stores (`"1200.50"`). */
export function normaliseEstimate(text: string): string {
  return fromCents(centsOf(text));
}

/** `a - b`, exactly, as two-decimal text. */
export function subtractMoney(a: string, b: string): string {
  return fromCents(centsOf(a) - centsOf(b));
}

/** The sum of decimal texts, exactly, as two-decimal text; `"0.00"` for none. */
export function sumMoney(values: readonly string[]): string {
  return fromCents(values.reduce((acc, v) => acc + centsOf(v), BigInt(0)));
}

/**
 * Estimate minus actual: positive is room left under the estimate, negative is over it — the sign of
 * `/budget`'s "remaining". A refund-only actual (`"-40.00"`) makes the difference larger than the
 * estimate, as it should: money came back.
 */
export function differenceOf(estimate: string, actual: string): string {
  return subtractMoney(estimate, actual);
}

/**
 * Budget minus planned: positive is budget not yet planned, negative is planning beyond it. NO
 * BUDGET IS NOT A ZERO BUDGET: with no qualifying Travel row the gap is `null`, never a gap computed
 * against zero (which would read as "everything planned is over budget").
 */
export function gapOf(budget: string | null, planned: string): string | null {
  return budget === null ? null : subtractMoney(budget, planned);
}

/**
 * A money figure for the screen: dollars and cents with a thousands separator, never rounded to
 * whole dollars (a trip reconciles against the bank row by row). Pure string mapping of the decimal
 * text the payload carries; no JS number is ever made of it.
 */
export function formatMoney(text: string): string {
  const m = /^(-?)(\d+)\.(\d{2})$/.exec(text);
  if (!m) return text;
  const grouped = m[2].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${m[1] === '-' ? '−' : ''}$${grouped}.${m[3]}`;
}

/** A difference or gap with an explicit sign, as `/budget` shows remaining: `+`, `−`, or none for zero. */
export function formatSigned(text: string): string {
  if (/^0\.00$/.test(text)) return formatMoney(text);
  return text.startsWith('-') ? formatMoney(text) : `+${formatMoney(text)}`;
}

/** Whether a two-decimal text is below zero (the red one). */
export const isNegative = (text: string) => text.startsWith('-');

// ─── Labels (SPEC.md "Dates") ───────────────────────────────────────────────────────────────────

const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const monthIndex = (text: string) => Number(text.slice(5, 7)) - 1;
const dayOf = (text: string) => String(Number(text.slice(8, 10)));

/**
 * The period as words, by string mapping alone: `Apr 12 – Apr 18, 2027`, `Apr 12, 2027`,
 * `April 2027`, `Apr – Jun 2027`, `Dec 2026 – Jan 2027`, `2027`, `2026 – 2027`. One unit reads as
 * that unit, never as a range from a day to itself.
 */
export function periodLabel(precision: TripPrecision, start: string, end: string): string {
  const sy = start.slice(0, 4);
  const ey = end.slice(0, 4);
  if (precision === 'year') return start === end ? sy : `${sy} – ${ey}`;
  if (precision === 'month') {
    if (start === end) return `${LONG[monthIndex(start)]} ${sy}`;
    return sy === ey
      ? `${SHORT[monthIndex(start)]} – ${SHORT[monthIndex(end)]} ${ey}`
      : `${SHORT[monthIndex(start)]} ${sy} – ${SHORT[monthIndex(end)]} ${ey}`;
  }
  const dayText = (t: string) => `${SHORT[monthIndex(t)]} ${dayOf(t)}`;
  if (start === end) return `${dayText(start)}, ${sy}`;
  return sy === ey ? `${dayText(start)} – ${dayText(end)}, ${ey}` : `${dayText(start)}, ${sy} – ${dayText(end)}, ${ey}`;
}

/** A ledger day (`2027-04-12`) as `Apr 12, 2027`, by string mapping. */
export function dayLabel(day: string): string {
  return `${SHORT[monthIndex(day)]} ${dayOf(day)}, ${day.slice(0, 4)}`;
}
