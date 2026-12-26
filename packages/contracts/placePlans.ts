// Calendar and place-name helpers shared by the travel item (TV1d). This file began as the planned-visit contract (PL2, PL2a,
// PL2b): the request and response schemas of /places/plans, the ordering of plans and of the trip pickers, the "not in the
// past" rules and the marked-visit year rule. TV1a turned every plan into a travel item (a trips row) and TV1d removed the old
// model, so what is left is exactly what the live code still imports, under the old file name so no import line changes:
//
//   parsePlanDate        the one strict calendar parser (fares.ts reuses it so two parsers can never disagree)
//   formatPlanDate       '12 Mar 2027' / 'Mar 2027', fixed English abbreviations, no locale formatter
//   planPlaceLabel       the place label of an item's place: 'Kyoto, Japan' or the catalog name; null for an orphan
//   normalizePlanName    the one decision on a typed place name (trips.ts uses it for trip_places names)
//   PLACE_PLAN_NAME_MAX  the longest typed place name, in code points
//   tripPeriodBounds     a period's first and last day from its stored text
//   tripHasEnded         whether a period's last day is strictly before today
//
// THE DATE. A date is a string, `YYYY-MM-DD` (an exact day) or `YYYY-MM` (a month); the precision is derived from the shape.
// Years run 1900 to 2100 and the day must exist on the Gregorian calendar (leap years by the 4, 100 and 400 rule). Nothing here
// uses the platform date object to parse, format or compare: the arithmetic is written out so a malformed day such as
// 2027-02-30 can never be normalised into March.
//
// NOTHING HERE READS A CLOCK. `tripHasEnded` takes today as a 'YYYY-MM-DD' string (the database's CURRENT_DATE); tests inject
// it as a literal. A trip ending today has NOT ended.
//
// Layering as places.ts: `./places` only (and its catalog through it). No `next/*`, no `pg`, no `lib/**`. This file does not
// import the trips contract: it re-derives what it needs from the stored period text.

import { placeLookup } from './places';
import type { PlaceKind } from './places';

// ─── Constants ───────────────────────────────────────────────────────────────────────────────

/** The two precisions of a parsed plan date. */
type PlacePlanPrecision = 'day' | 'month';

/** The longest typed place name, in Unicode code points (not UTF-16 units, not bytes). */
export const PLACE_PLAN_NAME_MAX = 60;

const PLAN_YEAR_MIN = 1900;
const PLAN_YEAR_MAX = 2100;

/** Fixed English abbreviations, never a locale formatter, so the text cannot differ between machines. */
const MONTH_ABBREVIATIONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

const DAY_SHAPE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_SHAPE = /^(\d{4})-(\d{2})$/;

// ─── Calendar arithmetic (no platform date object) ───────────────────────────────────────────

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

// ─── Pure functions ──────────────────────────────────────────────────────────────────────────

interface ParsedPlanDate {
  /** 'day' for YYYY-MM-DD, 'month' for YYYY-MM. */
  precision: PlacePlanPrecision;
  /** 1900 to 2100. */
  year: number;
  /** 1 to 12. */
  month: number;
  /** The day of the month; null for a month plan. */
  day: number | null;
  /** 'YYYY-MM-DD': the day itself, or the first of the month for a month plan. */
  start: string;
}

/**
 * Strict parse. Accepts exactly `YYYY-MM-DD` and `YYYY-MM`, years 1900 to 2100, and a real Gregorian
 * calendar day (leap years by the 4, 100 and 400 rule). Anything else is `null`: surrounding spaces, a
 * time part, an unpadded month or day, month 00 or 13, day 00, 2027-02-29, 2100-02-29, a year outside
 * the range, and a value that is not a string.
 */
export function parsePlanDate(date: unknown): ParsedPlanDate | null {
  if (typeof date !== 'string') return null;
  const dayMatch = DAY_SHAPE.exec(date);
  if (dayMatch) {
    const year = Number(dayMatch[1]);
    const month = Number(dayMatch[2]);
    const day = Number(dayMatch[3]);
    if (year < PLAN_YEAR_MIN || year > PLAN_YEAR_MAX) return null;
    if (month < 1 || month > 12) return null;
    if (day < 1 || day > daysInMonth(year, month)) return null;
    return { precision: 'day', year, month, day, start: date };
  }
  const monthMatch = MONTH_SHAPE.exec(date);
  if (monthMatch) {
    const year = Number(monthMatch[1]);
    const month = Number(monthMatch[2]);
    if (year < PLAN_YEAR_MIN || year > PLAN_YEAR_MAX) return null;
    if (month < 1 || month > 12) return null;
    return { precision: 'month', year, month, day: null, start: `${monthMatch[1]}-${monthMatch[2]}-01` };
  }
  return null;
}

function mustParse(date: unknown, what: string): ParsedPlanDate {
  const parsed = parsePlanDate(date);
  if (parsed === null) throw new RangeError(`${what} is not a plan date`);
  return parsed;
}

/** `today` must be a real `YYYY-MM-DD` day; a month, a blank or an unpadded value is a programming error. */
function mustParseToday(today: unknown): ParsedPlanDate {
  const parsed = parsePlanDate(today);
  if (parsed === null || parsed.precision !== 'day') throw new RangeError('today must be a YYYY-MM-DD day');
  return parsed;
}

/** '12 Mar 2027' for a day (the day without a zero pad), 'Mar 2027' for a month. */
export function formatPlanDate(date: string): string {
  const p = mustParse(date, 'date');
  const name = MONTH_ABBREVIATIONS[p.month - 1];
  return p.day === null ? `${name} ${p.year}` : `${p.day} ${name} ${p.year}`;
}

/**
 * The one decision on a typed place name. Returns the NORMALISED name or `null` (refused).
 *
 * Refused: a non-string; any code point of the ORIGINAL input in Unicode category C (Cc, Cf, Cs, Co, Cn),
 * so a tab or newline is refused rather than collapsed to a space, and a zero-width or bidi character, a
 * private-use or unassigned code point and a lone surrogate are refused; a result that is empty; a result
 * of more than `PLACE_PLAN_NAME_MAX` code points.
 *
 * Normalised: NFC; every run of Unicode White_Space (so the no-break and ideographic spaces count)
 * collapsed to one U+0020; leading and trailing space removed. Case is preserved. Idempotent. Length is
 * counted in code points so 60 emoji pass and 61 fail.
 */
export function normalizePlanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // Built with RegExp, not literals: the web tsconfig target rejects the u flag on a literal (TS1501).
  if (new RegExp('\\p{C}', 'u').test(raw)) return null;
  const name = raw
    .normalize('NFC')
    .replace(new RegExp('\\p{White_Space}+', 'gu'), ' ')
    .replace(/^ | $/g, '');
  if (name === '') return null;
  if (Array.from(name).length > PLACE_PLAN_NAME_MAX) return null;
  return name;
}

/**
 * The place label shown for an item's place: 'Kyoto, Japan' (the typed name, a comma, the parent's catalog name) for a typed
 * place, the catalog name for a catalog place; `null` when (kind, code) is not in the catalog (an orphan). A name equal to its
 * parent's is shown as is ('Japan, Japan').
 */
export function planPlaceLabel(place: { kind: PlaceKind; code: string; name?: string | undefined }): string | null {
  const entry = placeLookup(place.kind, place.code);
  if (entry === undefined) return null;
  return place.name === undefined ? entry.name : `${place.name}, ${entry.name}`;
}

// ─── Trip periods: bounds and ended ──────────────────────────────────────────────────────────

/** An inclusive range of calendar days, both ends 'YYYY-MM-DD'. */
interface DaySpan {
  start: string;
  end: string;
}

/** A trip's stored precision, as in the trips table. */
type TripPeriodPrecision = 'day' | 'month' | 'year';

/** 'YYYY-MM-DD' for the last day of (year, month). */
function lastDayOfMonth(year: number, month: number): string {
  const y = String(year).padStart(4, '0');
  return `${y}-${pad2(month)}-${pad2(daysInMonth(year, month))}`;
}

/**
 * The span a date occupies: a day is [date, date]; a month is [first day, last day] of its month (leap years honoured:
 * 2028-02 ends on the 29th, 2100-02 on the 28th). Throws `RangeError` for a malformed date.
 */
function planSpan(date: string): DaySpan {
  const p = mustParse(date, 'date');
  if (p.precision === 'day') return { start: p.start, end: p.start };
  return { start: p.start, end: lastDayOfMonth(p.year, p.month) };
}

function periodPartBounds(precision: TripPeriodPrecision, text: string): DaySpan {
  if (precision === 'year') {
    const m = new RegExp('^(\\d{4})$').exec(text);
    const year = m === null ? 0 : Number(m[1]);
    if (m === null || year < PLAN_YEAR_MIN || year > PLAN_YEAR_MAX) throw new RangeError('period is not a year');
    return { start: `${m[1]}-01-01`, end: `${m[1]}-12-31` };
  }
  const p = parsePlanDate(text);
  if (p === null || p.precision !== precision) throw new RangeError(`period is not a ${precision}`);
  return planSpan(text);
}

/**
 * A trip's period as days: `start` is the first day of its start text (the day itself, the first of the month,
 * 1 January) and `end` is the LAST day of its end text (the end day, the last day of the end month, 31 December).
 * Throws `RangeError` for text that is not in the precision's shape or whose start is after its end.
 */
export function tripPeriodBounds(precision: TripPeriodPrecision, startText: string, endText: string): DaySpan {
  const first = periodPartBounds(precision, startText);
  const last = periodPartBounds(precision, endText);
  if (last.end < first.start) throw new RangeError('period ends before it starts');
  return { start: first.start, end: last.end };
}

/**
 * Whether a trip has ENDED: its last day (`periodEnd`, 'YYYY-MM-DD') is strictly before `today` (the database's
 * CURRENT_DATE as 'YYYY-MM-DD'). A trip ending today has NOT ended. Throws `RangeError` for a malformed argument.
 */
export function tripHasEnded(periodEnd: string, today: string): boolean {
  const t = mustParseToday(today);
  const e = mustParse(periodEnd, 'periodEnd');
  if (e.precision !== 'day') throw new RangeError('periodEnd must be a YYYY-MM-DD day');
  return e.start < t.start;
}
