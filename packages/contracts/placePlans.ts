// Place plans (PL2) — planned visits on the Places page: one place (a country, US state or US national
// park from the PL1 catalog), one date that is either an exact day or a month, and one or more household
// members who intend to go. The endpoints, stated once (all under /api/v1; the envelope is
// `apiResponseSchema(...)` from envelope.ts, and every schema named "...ResponseSchema" below is the
// schema of its `data`):
//
//   GET    /places/plans                 —                       → PlansResponseSchema        { today, plans }
//   POST   /places/plans                 PlanWriteRequestSchema  → PlanCreateResponseSchema   { plan }    (201)
//   PUT    /places/plans/[id]            PlanWriteRequestSchema  → PlanCreateResponseSchema   { plan }    (200; absent id 404)
//   DELETE /places/plans/[id]            —                       → PlanDeleteResponseSchema   { removed } (absent id 200, removed false)
//   POST   /places/plans/[id]/visited    (no body)               → PlanVisitedResponseSchema  { marked, visits }
//   PUT    /places/plans/[id]/trip       PlanTripWriteRequestSchema → PlanCreateResponseSchema { plan }   (200; PL2b)
//
// Error codes are `INVALID_INPUT` (400) and `NOT_FOUND` (404) only, besides the platform's 401 and 403
// `INSUFFICIENT_SCOPE`. A member id in a request body that does not exist is 400, not 404 (it is a body
// value, not a path). A path id is validated by `PlanIdSchema`, which is PL1's `PlaceIdSchema`.
//
// WHO RECEIVES THESE SHAPES: both b8 users, as peers; plans are household data, like PL1's visits. A
// read-scope bearer token may call the GET; every write refuses it. No `userId` and no member name
// appears in any payload: the page joins names from the members it already holds.
//
// THE DATE. On the wire a plan's date is a string, `YYYY-MM-DD` (an exact day) or `YYYY-MM` (a month).
// The precision is derived from the shape and is never sent separately, so the two cannot disagree. The
// database stores a month plan as the first day of its month with precision 'month'; `planStart` is that
// stored date and the sort key. Years run 1900 to 2100, the day must exist on the Gregorian calendar
// (leap years by the 4, 100 and 400 rule), and nothing here uses the platform date object to parse,
// format or compare: the arithmetic is written out so a malformed day such as 2027-02-30 can never be
// normalised into March.
//
// NOTHING HERE READS A CLOCK. "Not in the past" depends on today, so it is NOT part of any schema: the
// route reads the database's CURRENT_DATE as a 'YYYY-MM-DD' string and passes it to `planDateProblem`
// (on every POST and PUT) and `planIsPast`. Tests inject `today` as a literal, so nothing can flake near
// midnight or a month end. A plan for today, or for the current month, is NOT past: it is upcoming.
//
// ORDER. `plans` are ordered by `comparePlans` (the plan's first day ascending, then a day plan before
// a month plan, then kind country, state, park, then code in byte order, then the name (no name first, then
// Unicode code point order), then id), and `memberIds` inside a plan are ascending. The store's ORDER BY must agree with `comparePlans`; no order depends on
// insertion order or on the database's locale.
//
// MARK VISITED writes, for each member of the plan, a PL1 visit whose first-visit year is
// `yearForMarkedVisit`: an existing non-null year is KEPT (even when later than the plan's), otherwise
// the plan's year. It then removes the plan, in one statement. A plan that is not past, or whose code is
// no longer in the catalog (an orphan), is refused with 400 and nothing is written.
//
// FREE-FORM PLANS (PL2a). A plan may carry a typed place name ("Kyoto", "Big Sur") instead of naming a
// catalog place. On the wire that is ONE optional key, `name`, on the write request and on a plan. When
// `name` is present, `kind` and `code` are the PARENT's: a catalog country or US state, never a park (there
// is no `parentKind` or `parentCode` field). When `name` is absent the plan is a catalog plan exactly as in
// PL2, and its JSON never contains a `name` key, not even `null` or `""`, so every PL2 body stays
// byte-identical. `normalizePlanName` is the one decision on a typed name (NFC, trimmed, whitespace runs
// collapsed, 1 to 60 code points, no control, format, private-use or unassigned character); the request
// schema outputs the NORMALISED name and a plan must already hold one. Two plans on one parent, date and
// precision are the same plan when their normalised names are equal after lower-casing (`planNameKey`; the
// database's lower() is the authority and the unique index place_plans_place_date_key decides). The
// endpoints, paths, envelopes, statuses and error codes above are UNCHANGED. MARK VISITED on a free-form
// plan writes the visit for the PARENT (kind, code) with the year rule above and discards the name.
//
// TRIP LINK (PL2b). A plan may be linked to at most one trip; a trip has many plans. On the wire that is three
// optional additions and nothing else changes. (1) A plan carries `trip: { id, name }` (the trip's id and its
// CURRENT name, joined at read time and never copied) ONLY when linked; an unlinked plan has no `trip` key, not
// `null`, so every PL2 and PL2a body stays byte-identical. (2) The write request accepts `tripId`, a positive int4
// or `null`; absent and `null` both mean no trip, and because a PUT replaces the whole plan, a PUT without `tripId`
// UNLINKS the plan. (3) `PUT /places/plans/[id]/trip` with `{ tripId: int | null }` changes the link only, and exists
// because a past plan cannot be edited through the PUT yet must still be unlinkable. No new error code: an unknown or
// ended trip in a body is `INVALID_INPUT` (400), like an unknown member id. The plan keeps its own date; the trip's
// dates never change it. The contract also states the ORDER of the two pickers, as pure functions: a trip's span is
// [first day, last day] of its precision (`tripPeriodBounds`), a plan's span is its day or its whole month
// (`planSpan`), spans are inclusive, two spans overlap when each starts on or before the other ends, and the
// distance of two non-overlapping spans is the whole number of days from the earlier one's last day to the later
// one's first day (`spanDistance`; null when they overlap). A trip has ENDED when its last day is strictly before
// today (`tripHasEnded`); the database's CURRENT_DATE is the only clock, as for `planIsPast`. The arithmetic is
// integer calendar arithmetic written out below; the platform date object is never used. This file does not import
// the trips contract: it re-derives what it needs from the stored period text.
//
// STRICT OBJECTS throughout, the PL1 precedent: an extra key is exactly the key that must be refused.
//
// Layering as places.ts: `zod`, `./places` and `./placesCatalog` only. No `next/*`, no `pg`, no `lib/**`.

import { z } from 'zod';
import {
  PLACE_KINDS,
  PlaceIdSchema,
  PlaceKindSchema,
  PlaceVisitSchema,
  isPlaceInCatalog,
  placeLookup,
} from './places';

// ─── Constants ───────────────────────────────────────────────────────────────────────────────

/** The two precisions of a plan's date. */
export const PLACE_PLAN_PRECISIONS = ['day', 'month'] as const;
export const PlacePlanPrecisionSchema = z.enum(PLACE_PLAN_PRECISIONS);
export type PlacePlanPrecision = z.infer<typeof PlacePlanPrecisionSchema>;

/** The most members one plan may name; far above any household, a bound against an unbounded body. */
export const PLACE_PLAN_MAX_MEMBERS = 50;

/** The longest typed place name, in Unicode code points (not UTF-16 units, not bytes). */
export const PLACE_PLAN_NAME_MAX = 60;

const PLAN_YEAR_MIN = 1900;
const PLAN_YEAR_MAX = 2100;

/** Fixed English abbreviations, never a locale formatter, so the text cannot differ between machines. */
const MONTH_ABBREVIATIONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

const DAY_SHAPE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_SHAPE = /^(\d{4})-(\d{2})$/;

const DATE_MESSAGE = 'must be YYYY-MM-DD or YYYY-MM';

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

export interface ParsedPlanDate {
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

/** The month number counted from year 0, so two months compare as plain integers. */
function monthIndex(p: ParsedPlanDate): number {
  return p.year * 12 + (p.month - 1);
}

/**
 * Whether `p` lies before `today`: a day plan when its date is before today, a month plan when its month
 * is before the month of today. Today and the current month are NOT before.
 */
function isBefore(p: ParsedPlanDate, today: ParsedPlanDate): boolean {
  if (p.precision === 'day') return p.start < today.start;
  return monthIndex(p) < monthIndex(today);
}

/**
 * Why `date` may not be a NEW plan's date given `today` ('YYYY-MM-DD', the database's CURRENT_DATE), or
 * `null`. An unparseable `date` is a "malformed" problem. A day is a problem when it is before today
 * (today itself is fine); a month is a problem when it is before the month of today (the current month is
 * fine, whatever the day of the month). A `today` that does not parse as a day throws `RangeError`.
 */
export function planDateProblem(date: string, today: string): string | null {
  const t = mustParseToday(today);
  const p = parsePlanDate(date);
  if (p === null) return DATE_MESSAGE;
  return isBefore(p, t) ? 'may not be in the past' : null;
}

/**
 * Whether an existing plan is past (the "Did you go?" state): a day plan when its date is before today, a
 * month plan when its month is before the month of today. Today and the current month are NOT past. A
 * malformed `date` or `today` throws `RangeError`.
 */
export function planIsPast(date: string, today: string): boolean {
  const t = mustParseToday(today);
  return isBefore(mustParse(date, 'date'), t);
}

/** The plan's sort key and the stored date, 'YYYY-MM-DD'; a month plan gives its first day. */
export function planStart(date: string): string {
  return mustParse(date, 'date').start;
}

/** The calendar year of the plan; the year a marked visit gets when none exists. */
export function planYear(date: string): number {
  return mustParse(date, 'date').year;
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
 * The contract's statement of the uniqueness comparison: the normalised name, lower-cased. The database's
 * lower() is the authority (a test pins the two equal on its fixtures); this is not full Unicode
 * case-folding. Throws `RangeError` for a name `normalizePlanName` refuses.
 */
export function planNameKey(name: string): string {
  const normalised = normalizePlanName(name);
  if (normalised === null) throw new RangeError('name is not a plan name');
  return normalised.toLowerCase();
}

/**
 * The place label shown for a plan: 'Kyoto, Japan' (the typed name, a comma, the parent's catalog name) for
 * a free-form plan, the catalog name for a catalog plan; `null` when (kind, code) is not in the catalog (an
 * orphan). A name equal to its parent's is shown as is ('Japan, Japan').
 */
export function planPlaceLabel(plan: Pick<PlacePlan, 'kind' | 'code' | 'name'>): string | null {
  const entry = placeLookup(plan.kind, plan.code);
  if (entry === undefined) return null;
  return plan.name === undefined ? entry.name : `${plan.name}, ${entry.name}`;
}

type PlanOrderKey = Pick<PlacePlan, 'id' | 'kind' | 'code' | 'date' | 'name'>;

/** Unicode code point order. UTF-16 order differs from it for astral characters, and the database does not use it. */
function compareCodePoints(a: string, b: string): number {
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const ca = a.codePointAt(i) as number;
    const cb = b.codePointAt(j) as number;
    if (ca !== cb) return ca < cb ? -1 : 1;
    i += ca > 0xffff ? 2 : 1;
    j += cb > 0xffff ? 2 : 1;
  }
  if (i < a.length) return 1;
  if (j < b.length) return -1;
  return 0;
}

/**
 * The total order of `plans`: the plan's first day ascending, then a day plan before a month plan, then
 * kind (country, state, park), then code in byte order (so `DC` comes before `De`), then the name (a plan
 * with no name BEFORE any named plan; named plans by the stored name in Unicode code point order, not
 * locale order and not case-folded), then id. The store's ORDER BY must equal this (`COLLATE "C"` on a
 * UTF-8 database orders by code point).
 */
export function comparePlans(a: PlanOrderKey, b: PlanOrderKey): number {
  const pa = mustParse(a.date, 'date');
  const pb = mustParse(b.date, 'date');
  if (pa.start !== pb.start) return pa.start < pb.start ? -1 : 1;
  if (pa.precision !== pb.precision) return pa.precision === 'day' ? -1 : 1;
  const ka = PLACE_KINDS.indexOf(a.kind);
  const kb = PLACE_KINDS.indexOf(b.kind);
  if (ka !== kb) return ka - kb;
  // Plain code-unit comparison, never a locale collator: the database orders with COLLATE "C".
  if (a.code !== b.code) return a.code < b.code ? -1 : 1;
  if (a.name !== b.name) {
    if (a.name === undefined) return -1;
    if (b.name === undefined) return 1;
    const byName = compareCodePoints(a.name, b.name);
    if (byName !== 0) return byName;
  }
  return a.id - b.id;
}

/**
 * The first-visit year a marked visit ends with: `existingYear` when it is an integer 1900 to 2100 (an
 * existing year is NEVER overwritten, even when later than the plan's), otherwise `planYear(planDate)`.
 * `null` or `undefined` means no year. Any other value (0, a fraction, a string) throws `RangeError`.
 * The SQL of mark-visited must agree: the existing non-null year, then the plan's year.
 */
export function yearForMarkedVisit(existingYear: number | null | undefined, planDate: string): number {
  if (existingYear === null || existingYear === undefined) return planYear(planDate);
  if (!Number.isInteger(existingYear) || existingYear < PLAN_YEAR_MIN || existingYear > PLAN_YEAR_MAX) {
    throw new RangeError('existingYear must be null or a whole year from 1900 to 2100');
  }
  return existingYear;
}

// ─── Trip links (PL2b): spans, distance, ended, picker order ─────────────────────────────────

/** The most trip options the /places form is offered; when more exist, the 200 with the smallest (periodStart, id). */
export const PLAN_TRIP_OPTIONS_CAP = 200;

/** An inclusive range of calendar days, both ends 'YYYY-MM-DD'. */
export interface DaySpan {
  start: string;
  end: string;
}

/** Days from year 1, January 1 as day 1; integer arithmetic only, so a leap day and a year end cannot drift. */
function dayNumber(year: number, month: number, day: number): number {
  const y = year - 1;
  let n = 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400);
  for (let m = 1; m < month; m += 1) n += daysInMonth(year, m);
  return n + day;
}

function dayNumberOf(isoDay: string): number {
  const p = mustParse(isoDay, 'day');
  if (p.precision !== 'day') throw new RangeError('day is not a YYYY-MM-DD day');
  return dayNumber(p.year, p.month, p.day ?? 1);
}

/** 'YYYY-MM-DD' for the last day of (year, month). */
function lastDayOfMonth(year: number, month: number): string {
  const y = String(year).padStart(4, '0');
  return `${y}-${pad2(month)}-${pad2(daysInMonth(year, month))}`;
}

/**
 * The span a plan occupies: a day plan is [date, date]; a month plan is [first day, last day] of its month (leap
 * years honoured: 2028-02 ends on the 29th, 2100-02 on the 28th). Throws `RangeError` for a malformed date.
 */
export function planSpan(date: string): DaySpan {
  const p = mustParse(date, 'date');
  if (p.precision === 'day') return { start: p.start, end: p.start };
  return { start: p.start, end: lastDayOfMonth(p.year, p.month) };
}

/** A trip's stored precision, as in the trips table. */
export type TripPeriodPrecision = 'day' | 'month' | 'year';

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

/** Whether two inclusive spans share at least one day (a trip ending on a plan's first day overlaps it). */
export function spansOverlap(a: DaySpan, b: DaySpan): boolean {
  return a.start <= b.end && b.start <= a.end;
}

/**
 * The whole number of days from the earlier span's last day to the later span's first day (a trip ending 28
 * February and a plan on 1 March are 1 day apart), or `null` when the spans overlap: an overlap is never a
 * negative or zero distance. Symmetric.
 */
export function spanDistance(a: DaySpan, b: DaySpan): number | null {
  if (spansOverlap(a, b)) return null;
  if (a.end < b.start) return dayNumberOf(b.start) - dayNumberOf(a.end);
  return dayNumberOf(a.start) - dayNumberOf(b.end);
}

/** One trip the plan form may offer; the store builds it from five trips columns and nothing else. */
export interface PlanTripOption {
  id: number;
  name: string;
  /** The trip's period as text for display, e.g. 'May 2031'. */
  periodLabel: string;
  /** First day of the trip, 'YYYY-MM-DD'. */
  periodStart: string;
  /** Last day of the trip, 'YYYY-MM-DD'. */
  periodEnd: string;
}

/**
 * The order of the trip picker on /places for a plan whose form date is `planDate` ('YYYY-MM-DD' or 'YYYY-MM';
 * `null` or an unparseable string means no valid date yet). Trips whose span OVERLAPS the plan's span come
 * first, by periodStart, periodEnd, id ascending; then the others by distance ascending, periodStart ascending,
 * id ascending. With no valid date the whole list is by periodStart, periodEnd, id. A new array is returned and
 * the input is not changed. Ties always end in `id`, so no order depends on input order, locale or the clock.
 */
export function orderTripOptions<T extends PlanTripOption>(options: readonly T[], planDate: string | null): T[] {
  const byPeriod = (a: T, b: T): number => {
    if (a.periodStart !== b.periodStart) return a.periodStart < b.periodStart ? -1 : 1;
    if (a.periodEnd !== b.periodEnd) return a.periodEnd < b.periodEnd ? -1 : 1;
    return a.id - b.id;
  };
  const copy = [...options];
  const parsed = planDate === null ? null : parsePlanDate(planDate);
  if (parsed === null || planDate === null) return copy.sort(byPeriod);
  const plan = planSpan(planDate);
  const keyed = copy.map((option) => ({
    option,
    distance: spanDistance({ start: option.periodStart, end: option.periodEnd }, plan),
  }));
  keyed.sort((a, b) => {
    if (a.distance === null && b.distance === null) return byPeriod(a.option, b.option);
    if (a.distance === null) return -1;
    if (b.distance === null) return 1;
    if (a.distance !== b.distance) return a.distance - b.distance;
    if (a.option.periodStart !== b.option.periodStart) return a.option.periodStart < b.option.periodStart ? -1 : 1;
    return a.option.id - b.option.id;
  });
  return keyed.map((k) => k.option);
}

/**
 * The order of the Add picker on a trip page: plans whose span OVERLAPS the trip's span first, in `comparePlans`
 * order; then the others by distance ascending, then `comparePlans` order. A new array; the input is not changed.
 * `trip` is the trip's period as days (`tripPeriodBounds`).
 */
export function orderPlansForTrip<T extends PlanOrderKey>(plans: readonly T[], trip: DaySpan): T[] {
  const keyed = plans.map((plan) => ({ plan, distance: spanDistance(planSpan(plan.date), trip) }));
  keyed.sort((a, b) => {
    if (a.distance === null && b.distance === null) return comparePlans(a.plan, b.plan);
    if (a.distance === null) return -1;
    if (b.distance === null) return 1;
    if (a.distance !== b.distance) return a.distance - b.distance;
    return comparePlans(a.plan, b.plan);
  });
  return keyed.map((k) => k.plan);
}

// ─── Field schemas ───────────────────────────────────────────────────────────────────────────

/** A path id: `PlaceIdSchema` itself (a positive int4 from path text), reused rather than duplicated. */
export const PlanIdSchema = PlaceIdSchema;

const PositiveIdSchema = z.number().int().positive().max(2147483647);

/** `YYYY-MM-DD` or `YYYY-MM`, a real calendar day, years 1900 to 2100. Holds no today-dependent rule. */
export const PlanDateSchema = z.string().refine((s) => parsePlanDate(s) !== null, DATE_MESSAGE);
export type PlanDate = z.infer<typeof PlanDateSchema>;

/** One to 50 distinct positive int4 member ids. A duplicate is refused without echoing the value. */
export const PlanMemberIdsSchema = z
  .array(PositiveIdSchema)
  .min(1)
  .max(PLACE_PLAN_MAX_MEMBERS)
  .superRefine((ids, ctx) => {
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', message: 'must not name a member twice' });
    }
  });
export type PlanMemberIds = z.infer<typeof PlanMemberIdsSchema>;

// ─── Requests ────────────────────────────────────────────────────────────────────────────────

/** The linked trip as a plan carries it: its id and its CURRENT name (1 to 80 characters, as the trips table). */
export const PlanTripRefSchema = z.strictObject({
  id: PositiveIdSchema,
  name: z.string().min(1).max(80),
});
export type PlanTripRef = z.infer<typeof PlanTripRefSchema>;

/** `PUT /places/plans/[id]/trip`: link (a positive int4) or unlink (`null`). The key is required. */
export const PlanTripWriteRequestSchema = z.strictObject({
  tripId: PositiveIdSchema.nullable(),
});
export type PlanTripWriteRequest = z.infer<typeof PlanTripWriteRequestSchema>;

const NAME_MESSAGE = `must be 1 to ${PLACE_PLAN_NAME_MAX} characters with no control or invisible characters`;

/** A typed place name in a request: refused unless `normalizePlanName` accepts it, and parsed to the normalised form. */
const PlanNameRequestSchema = z
  .string()
  .refine((s) => normalizePlanName(s) !== null, NAME_MESSAGE)
  .transform((s) => normalizePlanName(s) ?? s);

/**
 * `POST /places/plans` and `PUT /places/plans/[id]` (a PUT replaces the whole plan). `kind`, `code`, `date`
 * and `memberIds` are required; the code must be in the kind's catalog (the issue is reported on `code`).
 * `name` is OPTIONAL: absent means a catalog plan; present means a free-form plan whose `kind` and `code`
 * are the parent's, so `kind` must be `country` or `state` (the issue is reported on `kind`). `name: null`,
 * `name: ''` and a non-string `name` are refused. That the date is not in the past is the route's check,
 * through `planDateProblem`.
 */
export const PlanWriteRequestSchema = z
  .strictObject({
    kind: PlaceKindSchema,
    code: z.string(),
    name: PlanNameRequestSchema.optional(),
    date: PlanDateSchema,
    memberIds: PlanMemberIdsSchema,
    // PL2b: absent and null both mean no trip. A PUT replaces the whole plan, so a PUT without it unlinks.
    tripId: PositiveIdSchema.nullable().optional(),
  })
  .superRefine((v, ctx) => {
    if (!isPlaceInCatalog(v.kind, v.code)) {
      ctx.addIssue({ code: 'custom', message: 'is not in that catalog', path: ['code'] });
    }
    if (v.name !== undefined && v.kind === 'park') {
      ctx.addIssue({ code: 'custom', message: 'a typed place needs a country or state', path: ['kind'] });
    }
  });
export type PlanWriteRequest = z.infer<typeof PlanWriteRequestSchema>;

// ─── Responses ───────────────────────────────────────────────────────────────────────────────

/**
 * One stored plan whose code is in its catalog. `memberIds` are ascending, distinct and never empty. No
 * `userId`, no member names. `name` is present ONLY on a free-form plan (already normalised, `kind` country
 * or state, `kind` and `code` the parent's); a catalog plan has no `name` key at all, so its JSON is
 * byte-identical to PL2's.
 */
export const PlanSchema = z
  .strictObject({
    id: PositiveIdSchema,
    kind: PlaceKindSchema,
    code: z.string().min(1),
    name: z.string().optional(),
    // PL2b: present ONLY on a linked plan (the trip's id and its current name); never null, never {}.
    trip: PlanTripRefSchema.optional(),
    date: PlanDateSchema,
    memberIds: z
      .array(PositiveIdSchema)
      .min(1)
      .superRefine((ids, ctx) => {
        for (let i = 1; i < ids.length; i += 1) {
          const cur = ids[i];
          const prev = ids[i - 1];
          if (cur === undefined || prev === undefined || cur <= prev) {
            ctx.addIssue({ code: 'custom', message: 'must be ascending and distinct' });
            return;
          }
        }
      }),
  })
  .superRefine((v, ctx) => {
    if (!isPlaceInCatalog(v.kind, v.code)) {
      ctx.addIssue({ code: 'custom', message: 'is not in that catalog', path: ['code'] });
    }
    if (v.name !== undefined) {
      if (normalizePlanName(v.name) !== v.name) {
        ctx.addIssue({ code: 'custom', message: NAME_MESSAGE, path: ['name'] });
      }
      if (v.kind === 'park') {
        ctx.addIssue({ code: 'custom', message: 'a typed place needs a country or state', path: ['kind'] });
      }
    }
  });
export type PlacePlan = z.infer<typeof PlanSchema>;

/** `today`: the database's calendar day as 'YYYY-MM-DD', so the page never needs a clock. */
const TodaySchema = z.string().refine((s) => parsePlanDate(s)?.precision === 'day', 'must be YYYY-MM-DD');

/** `GET /places/plans`: `plans` in `comparePlans` order. */
export const PlansResponseSchema = z.strictObject({
  today: TodaySchema,
  plans: z.array(PlanSchema),
});
export type PlansResponse = z.infer<typeof PlansResponseSchema>;

/** `POST` (201) and `PUT` (200) answer the stored plan. */
export const PlanCreateResponseSchema = z.strictObject({ plan: PlanSchema });
export type PlanCreateResponse = z.infer<typeof PlanCreateResponseSchema>;

/** `DELETE` answers 200 with `removed: false` when there was no plan, `true` when one was removed. */
export const PlanDeleteResponseSchema = z.strictObject({ removed: z.boolean() });
export type PlanDeleteResponse = z.infer<typeof PlanDeleteResponseSchema>;

/**
 * `POST /places/plans/[id]/visited` answers the visits it wrote or kept, ordered by `memberId`; an absent
 * plan (a retry, a concurrent second call) is `{ marked: false, visits: [] }`.
 */
export const PlanVisitedResponseSchema = z
  .strictObject({
    marked: z.boolean(),
    visits: z.array(PlaceVisitSchema),
  })
  .superRefine((v, ctx) => {
    if (!v.marked && v.visits.length > 0) {
      ctx.addIssue({ code: 'custom', message: 'must be empty when nothing was marked', path: ['visits'] });
    }
  });
export type PlanVisitedResponse = z.infer<typeof PlanVisitedResponseSchema>;

// ─── Trip link reads (PL2b): page data, not routes ───────────────────────────────────────────

/** A day, 'YYYY-MM-DD' (a trip's first or last day). */
const DaySchema = z.string().refine((s) => parsePlanDate(s)?.precision === 'day', 'must be YYYY-MM-DD');

/**
 * One trip offered by the plan form on /places: exactly these five keys, never a trip's note or any figure
 * (the store reads five columns of trips and no others).
 */
export const PlanTripOptionSchema = z.strictObject({
  id: PositiveIdSchema,
  name: z.string().min(1).max(80),
  periodLabel: z.string().min(1),
  periodStart: DaySchema,
  periodEnd: DaySchema,
});

/**
 * What the trip page reads: `today` is the database's calendar day; `linked` are the plans linked to this
 * trip (catalog-valid, past plans included) in `comparePlans` order; `available` are the unlinked, not-past,
 * catalog-valid plans in `orderPlansForTrip` order. Linked plans carry no `trip` key requirement: they may
 * include it, and it names this trip.
 */
export const TripPlacesSchema = z.strictObject({
  today: TodaySchema,
  linked: z.array(PlanSchema),
  available: z.array(PlanSchema),
});
export type TripPlaces = z.infer<typeof TripPlacesSchema>;
