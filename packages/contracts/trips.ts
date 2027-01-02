// Trips (TR1a) — plan a trip as estimated lines, fill it with real ledger charges, and roll the
// year's estimates up beside the Travel budget. The endpoints, stated once (all under /api/v1; the
// envelope is `apiResponseSchema(...)` from envelope.ts, and every schema named "...ResponseSchema"
// below is the schema of its `data`):
//
//   GET    /trips?tab=upcoming|past             TripListQuerySchema   → TripListResponseSchema
//   POST   /trips                               TripCreateRequestSchema → TripDetailSchema (201)
//   GET    /trips/[id]                          —                     → TripDetailSchema
//   PATCH  /trips/[id]                          TripPatchRequestSchema → TripDetailSchema
//   DELETE /trips/[id]                          —                     → TripDeleteResponseSchema
//   POST   /trips/[id]/lines                    TripLineCreateRequestSchema → TripDetailSchema (201)
//   PATCH  /trips/[id]/lines/[lineId]           TripLinePatchRequestSchema → TripDetailSchema
//   DELETE /trips/[id]/lines/[lineId]           —                     → TripDetailSchema
//   PUT    /trips/[id]/cover                    raw image bytes       → TripCoverResponseSchema
//   GET    /trips/[id]/cover                    —                     → the stored image bytes (not JSON, no envelope)
//   DELETE /trips/[id]/cover                    —                     → TripCoverResponseSchema (coverVersion: null)
//   PATCH  /trips/[id]/cover                    TripCoverFocusRequestSchema → TripCoverFocusResponseSchema (TR1aj; 404 when the item has no photo, never inserts)
//   PATCH  /trips/[id]/city-list                TripCityOnListRequestSchema → TripCityOnListResponseSchema (TR1am, travelCities.ts; 404 when the item has no such city, never inserts)
//   GET    /trips/rollup?year=                TripRollupQuerySchema → TripRollupResponseSchema
//   GET    /trips/[id]/candidates               —                     → TripCandidatesResponseSchema
//   GET    /transactions/[id]/trip              —                     → TripLinkReadResponseSchema
//   PUT    /transactions/[id]/trip              TripLinkPutRequestSchema → TripLinkPutResponseSchema
//   DELETE /transactions/[id]/trip              —                     → TripLinkDeleteResponseSchema
//
// The line routes answer with the whole fresh TripDetailSchema so the caller has the new totals
// without a second request. A path id is validated by `TripIdSchema`.
//
// WHO RECEIVES THESE SHAPES: both b8 users, as peers; trips are household-wide. A read-scope bearer
// token may call the GETs; every write refuses it (`INSUFFICIENT_SCOPE`, 403) at the handler itself.
//
// MONEY IS DECIMAL TEXT END TO END, never a JSON number and never through a JS number. A request
// estimate is `TripEstimateTextSchema` (up to 10 whole digits, at most 2 decimals, never negative,
// no sign, exponent or thousands separator). EVERY money figure in a response has exactly two
// decimals (`TripMoneyTextSchema`, signed; `TripEstimateMoneyTextSchema`, never negative) and is
// emitted by Postgres (`::text`) after exact decimal arithmetic, so nothing rounds anywhere.
//
// SIGN. Ledger sign: a charge `amount` is positive when money leaves and negative when it returns, as
// `transactions.amount` and `/budget`'s spent figure. `actual` is the plain sum of the visible,
// eligible linked charges (a refund-only line is negative). `difference` = estimate − actual
// (positive means under the estimate). `gap` = budget − planned (positive means room not yet planned).
//
// NULL MEANS UNKNOWN. `budget` and `gap` of the roll-up are null when no qualifying Travel budget row
// exists, never "0.00" and never a gap against zero; they are null together. A line or trip with no
// eligible charge has `actual: "0.00"` and `chargeCount: 0`: the count, not the figure, tells "nothing
// charged" from "charges that net to zero". A trip with no lines has `estimate: "0.00"`.
//
// DATES are text and are never parsed through a JS Date: a trip stores `start` and `end` in ONE
// precision (`YYYY-MM-DD`, `YYYY-MM` or `YYYY`), and the payload carries `periodStart` and
// `periodEnd` as `YYYY-MM-DD` computed from them by the server (the first day of the start unit and
// the last day of the end unit). The helpers below do integer arithmetic only.
//
// TRIP BUDGET (TR1c). A trip has an optional typed `budget`: NULL means no budget, "0.00" is a real
// budget of zero, and the two are never conflated. It is a separate figure from `estimate`, which is
// still exactly the sum of the trip's lines. A request budget follows the estimate text rule
// (`TripEstimateTextSchema`) and is nullable: on create absent and null both mean none; on PATCH
// absent means unchanged and null clears it. A response carries `budget` and `budgetDifference`
// (= budget − actual, so positive means room left), both null or both set, never one without the
// other. The roll-up's own `budget` is the Travel CATEGORY's annual budget, a different figure.
//
// STRICT OBJECTS throughout, the gifts precedent: a stray key — an `estimate` on a trip, for
// instance, since a trip's estimate is exactly the sum of its lines — is exactly the key that must
// be refused, never carried through.
//
// TRAVEL ITEM (TV1a, plan/tasks/TV1-travel-unify/SPEC.md and its amendments A0a, A0d). A trip is now the "travel
// item": the paths and type names above are unchanged, and the shape gains six things.
//   1. The period may be ABSENT ("date unknown"). `precision`, `start`, `end`, `periodStart`, `periodEnd` and
//      `spansTwoYears` are then ALL null, and `periodLabel` is `TRIP_UNDATED_LABEL`, never null. An undated item is Past,
//      sorts after every dated past item, and counts toward no year (roll-up, suggestion window, fare search). A
//      request states it by leaving precision, start and end all absent (create) or all `null` (patch); a half-set
//      period is always refused.
//   2. A period's YEAR unit runs from `TRIP_PERIOD_YEAR_MIN` (1900) to `TRIP_YEAR_MAX`, so a visit from before 2000 keeps
//      its year. The roll-up year query and response keep `TRIP_YEAR_MIN` (2000) to `TRIP_YEAR_MAX`: a pre-2000 item is
//      simply never in a roll-up.
//   3. `went`: "we already went", although the period has not ended. A create or patch may set it.
//   4. `needsConfirm`: "Did you go?" is pending (set only by the TV1a data conversion, for a past plan nobody confirmed).
//      NO request may set it to true; a patch may send `needsConfirm: false` (keep it upcoming, not visited), and a patch
//      with `went: true` on such an item stores went true and needs_confirm false in one statement ("Yes").
//      Past = NOT needsConfirm AND (undated OR period end before today OR went); the pure rule is `tripIsPast` in
//      travel.ts. An item with `needsConfirm` is Upcoming, so its places are planned, never visited.
//   5. `places`: any number (at most `TRIP_MAX_PLACES`), each a catalog country, US state, national park or territory (PL5: a
//      territory is a catalog place of its own kind, never counted as a country and never typed), or a typed
//      name INSIDE a catalog country or state (`name`, the parent in `kind` and `code`; a park or territory never has one). Ordered by
//      `compareTripItemPlaces`. An item with no place is valid and contributes nothing to the map.
//   6. `memberIds`: the household members who went, ascending and distinct, at most `TRIP_MAX_MEMBERS`; empty is valid.
// On a write, `places` and `memberIds` REPLACE the stored list wholesale; an absent key leaves it unchanged and an empty
// array clears it. Places and members are household data: identical for both users. Only money differs per viewer.
//
// CITIES (PL4, plan/tasks/PL4-travel-cities/). Beside `places`, an item has `cities` (shapes in travelCities.ts): a city is a name
// inside a catalog country or a US state, with its own pin on the map. `places` and `cities` are REPLACED INDEPENDENTLY: on a
// write an omitted `cities` leaves the stored cities unchanged and `cities: []` removes them all; replacing `places` (even with
// `[]`) never removes a city, and replacing `cities` never removes a place. A city is never a member of `places`. COORDINATES
// NEVER TRAVEL in a request (a request entry has no `lat`, `lon`, `source` or `cityKey`; the server decides them) and never in an
// item response (an entry is `{ name, parentKind, code, source }`). Every response that carries `places` carries `cities`, an
// empty array when none.
//
// PLACE DATES (TR1u, plan/tasks/TR1u-place-visit-date/). A place and a city of an item may each carry one optional exact day,
// `visitedOn` (`YYYY-MM-DD`, text both ways, never through a JS Date). In a request the key is THREE-STATE, as `budget`: ABSENT
// keeps the date the same place (same identity) already has on the item and means no date for a place new on it, `null` clears
// the date, a text sets it. The lists are still replaced wholesale, so a place left out of a list takes its date with it. In a
// response every `places` and `cities` entry carries `visitedOn` as the text or `null` ("no date given", never "" and never the
// item's period). THE RANGE RULE is the one pure predicate `tripPlaceDateProblem`: the date is a real day from 1900 to 2100 and
// either lies inside the item's period (the first day of the start unit to the last day of the end unit) or, on an undated item,
// is not after today. A date a request STATES that fails it is refused (`400 INVALID_INPUT`, nothing written); a date already
// STORED that a period edit (or making the item undated) leaves failing it is CLEARED to null in the same transaction and the
// edit succeeds. The same predicate decides both, so refusing and clearing cannot disagree. Dates never change the order of
// `places` or `cities` and are no part of a place's identity. `tripPlaceDateLabel` is the single source of the day-first display
// text (`14 Mar 2026`) used by the item page and the map's tooltips.
//
// PLACE RANGES (TR1av, plan/tasks/TR1av-place-visit-range/). A place and a city may also carry an optional END day,
// `visitedUntil` (`YYYY-MM-DD`, text both ways), beside `visitedOn`; NULL means a single day, which is the meaning of
// `visitedOn` alone and is unchanged. In a request the key is THREE-STATE like `visitedOn`: ABSENT keeps the stored end of the
// same place ONLY while the entry's resulting start equals the stored start (a stated start that differs, or `visitedOn: null`,
// drops the end, so an old client that knows only single days can never leave a stale end), `null` clears the end, a text sets
// it. An end equal to the resulting start is a single day and the store writes NULL; an end before the start, or a text end with
// no resulting start, is refused. The one pure predicate `tripPlaceRangeProblem` decides refusing AND clearing: a range is kept
// exactly when it returns `null`, both ends must pass `tripPlaceDateProblem`, and a period edit that leaves EITHER end outside
// clears the WHOLE range (both columns) in the same transaction. Ranges never change the order of `places` or `cities`.
// `tripPlaceRangeLabel` is the single source of the compact display text ('14–18 Mar 2026'); `tripPlaceDateLabel` is unchanged.
// A same-body check judges a text `visitedUntil` of a body that restates the whole period, as it does `visitedOn`.
//
// TRIP TYPE AND DEPARTURE AIRPORT (TR1aw, plan/tasks/TR1aw-trip-mode/). An item may be an AIR trip or a CAR trip (`mode`), and an air
// trip carries the airport its Route starts and ends at (`departureAirport`). Both keys are THREE-STATE in a request, as `budget`:
// ABSENT keeps the stored value (an older client that knows neither key can never wipe them), `null` clears it, a value sets it.
// `mode: null` also clears the airport, and a type other than `air` never holds one. An airport in a request is judged by the
// fare-watch airport rule (`FareAirportSchema`, imported, not restated): trimmed, upper-cased, three letters. That it is one of the
// household's CURRENT fare-watch home airports (or the code the item already holds), and the default airport written when an item
// becomes `air`, are the STORE's rules: they read fare_settings and the stored row, which a body cannot see. A refused request
// writes nothing. In a RESPONSE `mode` and `departureAirport` are REQUIRED and nullable on every item (`null` = "no type given" /
// "no airport chosen"), the `coverVersion` precedent: an optional key would let a reply omit it and a client that replaces its copy
// with that reply would silently lose the value. `departureAirport` is never non-null with a `mode` other than `air`.
// The household's home city (the start of a CAR route) is not on an item: it is travelHome.ts.
//
// Layering: `zod`, `./places`, `./placePlans`, `./travelCities` and `./fares` only (the catalog lookups, the typed-name rule, the
// strict day parser, the city shapes and the airport rule are shared, not copied; fares.ts imports only zod and placePlans, so no
// cycle). No `next/*`, no `pg`, no `lib/**`, no clock.

import { z } from 'zod';
import { PlaceKindSchema, isPlaceInCatalog, type PlaceKind } from './places';
import { PLACE_PLAN_NAME_MAX, normalizePlanName } from './placePlans';
import { PlaceVisitedOnSchema, TripCitiesRequestSchema, TripCitiesResponseSchema } from './travelCities';
import { FareAirportSchema, normalizeFareAirport } from './fares';

// ─── Constants ───────────────────────────────────────────────────────────────────────────────

/**
 * The category a trip's charges are filed under, matched against `transactions.mapped_category` by
 * exact string equality (that is how `/budget` joins). A candidate filter and a picker-visibility
 * rule only; the server never requires a linked row to have it (a link survives a category change).
 */
export const TRAVEL_CATEGORY_NAME = 'Travel';

/** A trip holds at most this many planned lines; the next is `400 INVALID_INPUT`. */
export const TRIP_MAX_LINES = 50;
/** `GET /trips/[id]/candidates` returns at most this many rows, newest first. */
export const TRIP_CANDIDATES_CAP = 100;
/** The transaction sheet's picker lists at most this many trips. */
export const TRIP_PICKER_OPTIONS_CAP = 200;

export const TRIP_NAME_MAX = 80;
export const TRIP_NOTE_MAX = 500;
export const TRIP_LINE_LABEL_MAX = 80;
/** The roll-up year runs from this to `TRIP_YEAR_MAX` inclusive. It is NOT the floor of a period's year (TV1a A0d). */
export const TRIP_YEAR_MIN = 2000;
export const TRIP_YEAR_MAX = 2100;
/** A period's year unit runs from this to `TRIP_YEAR_MAX` inclusive (a visit from the 1980s keeps its year). */
export const TRIP_PERIOD_YEAR_MIN = 1900;

/** `periodLabel` of an undated item. Never null: the label is always text. */
export const TRIP_UNDATED_LABEL = 'Date unknown';
/** An item holds at most this many places. */
export const TRIP_MAX_PLACES = 50;
/** An item names at most this many members; far above any household, a bound against an unbounded body. */
export const TRIP_MAX_MEMBERS = 50;

export const TRIP_LINE_KINDS = ['flight', 'hotel', 'car_rental', 'tickets', 'other'] as const;
export const TripLineKindSchema = z.enum(TRIP_LINE_KINDS);
export type TripLineKind = z.infer<typeof TripLineKindSchema>;

export const TRIP_PRECISIONS = ['day', 'month', 'year'] as const;
export const TripPrecisionSchema = z.enum(TRIP_PRECISIONS);
export type TripPrecision = z.infer<typeof TripPrecisionSchema>;

/** TR1aw: the two kinds of journey an item can be. No value means "no type given" (`null`); there is no 'none' word. Equals `trips_trip_mode_check`. */
export const TRIP_MODES = ['air', 'car'] as const;
export const TripModeSchema = z.enum(TRIP_MODES);
export type TripMode = z.infer<typeof TripModeSchema>;

/**
 * TR1aw: a departure airport as STORED and carried in a response: exactly what `FareAirportSchema` would produce (trimmed,
 * upper-case, three letters), with no normalising. Derived from `normalizeFareAirport` so the airport rule exists once.
 */
const TripDepartureAirportStoredSchema = z
  .string()
  .refine((s) => normalizeFareAirport(s) === s, 'expected a stored airport code');

export const TRIP_TABS = ['upcoming', 'past'] as const;
export const TripTabSchema = z.enum(TRIP_TABS);
export type TripTab = z.infer<typeof TripTabSchema>;

// ─── Period arithmetic (integers and text only; no Date, no clock) ───────────────────────────

/** Days in a month, leap years honoured (2100 is not a leap year). `month` is 1 to 12. */
export function tripDaysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return leap ? 29 : 28;
  }
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

const DAY_SHAPE = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/;
const MONTH_SHAPE = /^([0-9]{4})-([0-9]{2})$/;
const YEAR_SHAPE = /^([0-9]{4})$/;

/**
 * Why `text` is not a valid unit of `precision`, or `null` when it is. A unit is valid when it has the
 * precision's exact layout, a year from 1900 to 2100, a month from 1 to 12 and (for a day) a day
 * that exists in that month (the 30th of February does not).
 */
export function tripUnitProblem(precision: TripPrecision, text: string): string | null {
  const shape = precision === 'day' ? DAY_SHAPE : precision === 'month' ? MONTH_SHAPE : YEAR_SHAPE;
  const m = shape.exec(text);
  if (!m) {
    const layout = precision === 'day' ? 'YYYY-MM-DD' : precision === 'month' ? 'YYYY-MM' : 'YYYY';
    return `must be ${layout} for a ${precision} trip`;
  }
  const year = Number(m[1]);
  if (year < TRIP_PERIOD_YEAR_MIN || year > TRIP_YEAR_MAX) {
    return `year must be ${TRIP_PERIOD_YEAR_MIN} to ${TRIP_YEAR_MAX}`;
  }
  if (precision === 'year') return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return 'month must be 01 to 12';
  if (precision === 'month') return null;
  const day = Number(m[3]);
  if (day < 1 || day > tripDaysInMonth(year, month)) return 'that day does not exist in that month';
  return null;
}

/**
 * The first reason a (precision, start, end) triple is not a trip period, or `null`. Each end is a
 * valid unit of the one precision, and the end is not before the start (equal is allowed). Within one
 * precision the fixed-width digit layout makes text order chronological. Route handlers call this on
 * the MERGED result of a PATCH too, because a request that carries only `start` cannot know the
 * stored precision.
 */
export function tripPeriodProblem(
  precision: TripPrecision,
  start: string,
  end: string,
): { field: 'start' | 'end'; message: string } | null {
  const a = tripUnitProblem(precision, start);
  if (a) return { field: 'start', message: a };
  const b = tripUnitProblem(precision, end);
  if (b) return { field: 'end', message: b };
  if (end < start) return { field: 'end', message: 'the end may not be before the start' };
  return null;
}

const PLACE_DATE_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** The first day (`YYYY-MM-DD`) of a valid period unit: a month or a year is expanded to its 1st. */
function unitFirstDay(precision: TripPrecision, start: string): string {
  return precision === 'day' ? start : precision === 'month' ? `${start}-01` : `${start}-01-01`;
}

/** The last day (`YYYY-MM-DD`) of a valid period unit: the last day of the month, or 31 December. Leap years honoured. */
function unitLastDay(precision: TripPrecision, end: string): string {
  if (precision === 'day') return end;
  if (precision === 'year') return `${end}-12-31`;
  const last = tripDaysInMonth(Number(end.slice(0, 4)), Number(end.slice(5, 7)));
  return `${end}-${last < 10 ? `0${last}` : String(last)}`;
}

/**
 * Why `date` may not be a place's visit date on an item with `period`, or `null` when it may. THE one predicate for refusing a
 * date a request states and for deciding which stored dates a period edit clears (a date is kept exactly when this returns
 * `null`). `date` must be a real `YYYY-MM-DD` day from 1900 to 2100 (not a month, a year, a timestamp or an empty string). With
 * a period it must satisfy `first day of the start unit <= date <= last day of the end unit` (day, month and year units; leap
 * years honoured). With `null` (an undated item) it must not be after `today` (equal is allowed), `today` being the database's
 * `YYYY-MM-DD` day passed in by the caller. The message never echoes the date or a place. Pure: no Date, no clock. An invalid
 * `period` is a programming error and also returns a message (never throws).
 */
export function tripPlaceDateProblem(
  period: { precision: TripPrecision; start: string; end: string } | null,
  date: string,
  today: string,
): string | null {
  if (typeof date !== 'string' || tripUnitProblem('day', date) !== null) {
    return 'must be a real day, YYYY-MM-DD, from 1900 to 2100';
  }
  if (period === null) {
    return date > today ? 'must not be after today' : null;
  }
  if (tripPeriodProblem(period.precision, period.start, period.end) !== null) return 'the trip period is not valid';
  if (date < unitFirstDay(period.precision, period.start) || date > unitLastDay(period.precision, period.end)) {
    return 'must be inside the trip period';
  }
  return null;
}

/**
 * The place date as shown to a person: day-first, three-letter English month, no leading zero on the day, one space between
 * parts, no comma, four-digit year ('2026-03-14' is '14 Mar 2026'). A string mapping of the `YYYY-MM-DD` text: no Date, no
 * Intl, no locale. Throws `RangeError` for text that is not `YYYY-MM-DD` with a month 01 to 12 (callers pass validated days).
 * Distinct from `dayLabel` on purpose ('Apr 12, 2027' elsewhere); the item page and the map import this one function.
 */
export function tripPlaceDateLabel(day: string): string {
  const m = typeof day === 'string' ? DAY_SHAPE.exec(day) : null;
  const month = m === null ? 0 : Number(m[2]);
  if (m === null || month < 1 || month > 12) throw new RangeError('day must be YYYY-MM-DD');
  return `${Number(m[3])} ${PLACE_DATE_MONTHS[month - 1]} ${m[1]}`;
}

/**
 * TR1av: why the range (`start`, `end`) may not be a place's visit on an item with `period`, or `null` when it may. THE one
 * predicate for refusing a range a request states AND for deciding which stored ranges a period edit clears (a range is kept
 * exactly when this returns `null`, and a cleared range loses BOTH ends). With `end` null (or absent) it IS
 * `tripPlaceDateProblem` on the start, so a single day is judged exactly as before. With an `end`: a `start` is required, both
 * ends must pass `tripPlaceDateProblem` (each a real day from 1900 to 2100, inside the period, or on an undated item not after
 * `today`), and the end may not be before the start. An end EQUAL to the start is accepted here (the store writes it as a single
 * day). The message never echoes a date or a place. Pure: no Date, no clock; `today` is the database's `YYYY-MM-DD` day.
 */
export function tripPlaceRangeProblem(
  period: { precision: TripPrecision; start: string; end: string } | null,
  start: string | null,
  end: string | null | undefined,
  today: string,
): string | null {
  if (end === null || end === undefined) return tripPlaceDateProblem(period, start ?? '', today);
  if (start === null) return 'an end day needs a start day';
  const startProblem = tripPlaceDateProblem(period, start, today);
  if (startProblem !== null) return startProblem;
  const endProblem = tripPlaceDateProblem(period, end, today);
  if (endProblem !== null) return endProblem;
  return end < start ? 'the end may not be before the start' : null;
}

/**
 * TR1av: a visit as shown to a person, compact. `end` null or equal to `start` is exactly `tripPlaceDateLabel(start)`
 * ('14 Mar 2026'). Within one month the month and year are said once ('14–18 Mar 2026', EN DASH U+2013, no spaces); within one
 * year the year is said once at the end ('28 Mar – 2 Apr 2026', EN DASH with a space each side); across years both ends are
 * whole ('30 Dec 2026 – 3 Jan 2027'). A string mapping of `YYYY-MM-DD` text: no Date, no Intl, no locale, never a hyphen-minus
 * and never the word "to". Throws `RangeError` for text that is not `YYYY-MM-DD` with a month 01 to 12, and for an `end` before
 * `start` (callers pass validated days).
 */
export function tripPlaceRangeLabel(start: string, end: string | null | undefined): string {
  const first = tripPlaceDateLabel(start);
  if (end === null || end === undefined) return first;
  const last = tripPlaceDateLabel(end);
  if (end < start) throw new RangeError('the end may not be before the start');
  if (end === start) return first;
  const a = DAY_SHAPE.exec(start) as RegExpExecArray;
  const b = DAY_SHAPE.exec(end) as RegExpExecArray;
  if (a[1] !== b[1]) return `${first} – ${last}`;
  const monthWord = PLACE_DATE_MONTHS[Number(a[2]) - 1];
  if (a[2] === b[2]) return `${Number(a[3])}–${Number(b[3])} ${monthWord} ${a[1]}`;
  return `${Number(a[3])} ${monthWord} – ${Number(b[3])} ${PLACE_DATE_MONTHS[Number(b[2]) - 1]} ${a[1]}`;
}

// ─── Field schemas ───────────────────────────────────────────────────────────────────────────

/** A path id: a positive decimal integer in the int4 range with no sign, no leading zero, no fraction. */
export const TripIdSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,9}$/, 'must be a positive whole number')
  .transform((s) => Number(s))
  .refine((n) => n <= 2147483647, 'must be a positive whole number');

const PositiveIdSchema = z.number().int().positive().max(2147483647);

export const TripNameSchema = z.string().trim().min(1).max(TRIP_NAME_MAX);
/** Empty (after trimming) becomes `null`: the database never stores an empty note. */
export const TripNoteSchema = z
  .string()
  .trim()
  .max(TRIP_NOTE_MAX)
  .transform((s) => (s === '' ? null : s))
  .nullable();
export const TripLineLabelSchema = z.string().trim().min(1).max(TRIP_LINE_LABEL_MAX);

/**
 * A request estimate: a decimal string of up to 10 whole digits and at most 2 decimals, zero
 * allowed. Refused: empty, negative, exponent form, a thousands separator, a third decimal, an
 * eleventh whole digit, a leading plus, and any non-string (a JSON number).
 */
export const TRIP_ESTIMATE_PATTERN = /^[0-9]{1,10}(\.[0-9]{1,2})?$/;
export const TripEstimateTextSchema = z
  .string()
  .regex(TRIP_ESTIMATE_PATTERN, 'must be a plain amount with at most two decimals');

/**
 * A request trip budget: the estimate text rule, or `null` for "no budget". An empty string is
 * refused (the UI sends `null` for a blank field), and zero is a real budget, not "none".
 */
export const TripBudgetRequestSchema = TripEstimateTextSchema.nullable();

/** A response money figure that may be negative: exactly two decimals, no leading zero, never `-0.00`. */
export const TripMoneyTextSchema = z
  .string()
  .regex(/^-?(0|[1-9][0-9]{0,14})\.[0-9]{2}$/, 'must be decimal text with exactly two decimals')
  .refine((s) => s !== '-0.00', 'must not be negative zero');

/** A response money figure that is never negative (an estimate, a planned total). */
export const TripEstimateMoneyTextSchema = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,14})\.[0-9]{2}$/, 'must be non-negative decimal text with exactly two decimals');

const DayTextSchema = z.string().regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/);

// ─── Places and members of an item (TV1a) ────────────────────────────────────────────────────

const ITEM_PLACE_NAME_MESSAGE = `must be 1 to ${PLACE_PLAN_NAME_MAX} characters with no control or invisible characters`;

/** Unicode code point order (UTF-16 order differs for astral characters, and the database does not use it). */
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

// PL5: territory sorts last, matching PLACE_KINDS; the store's ORDER BY must agree.
const PLACE_KIND_ORDER: readonly PlaceKind[] = ['country', 'state', 'park', 'territory'];

export interface TripItemPlaceKey {
  kind: PlaceKind;
  code: string;
  /** Present only on a typed place; `kind` and `code` are then the parent's. */
  name?: string | undefined;
  /**
   * TR1u: the place's own visit day (`YYYY-MM-DD`), when it has one. Carried for the map's tooltip text only; it is NOT part of
   * `compareTripItemPlaces` or of `itemPlaceKey`, so it never changes an order or an identity.
   */
  visitedOn?: string | null | undefined;
  /** TR1av: the end of the place's visit range, when it has one; read only for the map's tooltip text, like `visitedOn`. */
  visitedUntil?: string | null | undefined;
}

/**
 * The total order of an item's `places`: kind (country, state, park, territory), then code in byte order (so `DC` before `De`), then
 * the name (no name BEFORE any named place; named places by code point order, not locale order and not case-folded). The
 * store's ORDER BY must equal this (`COLLATE "C"`). Two places that compare 0 are the same place.
 */
export function compareTripItemPlaces(a: TripItemPlaceKey, b: TripItemPlaceKey): number {
  const ka = PLACE_KIND_ORDER.indexOf(a.kind);
  const kb = PLACE_KIND_ORDER.indexOf(b.kind);
  if (ka !== kb) return ka - kb;
  if (a.code !== b.code) return a.code < b.code ? -1 : 1;
  if (a.name === b.name) return 0;
  if (a.name === undefined) return -1;
  if (b.name === undefined) return 1;
  return compareCodePoints(a.name, b.name);
}

/** The identity of a place on an item: kind, code and the lower-cased typed name (none = ''), as the unique index. */
function itemPlaceKey(p: TripItemPlaceKey): string {
  const name = p.name === undefined ? '' : (normalizePlanName(p.name) ?? p.name).toLowerCase();
  return `${p.kind}\u0000${p.code}\u0000${name}`;
}

/**
 * The two per-place rules, shared by the request and the response schema: catalog membership, no typed name on a park or a
 * territory (PL5: a town in a territory is a City, never a typed place).
 */
function itemPlaceProblems(
  v: TripItemPlaceKey,
  add: (message: string, path: string) => void,
): void {
  if (!isPlaceInCatalog(v.kind, v.code)) add('is not in that catalog', 'code');
  if (v.name !== undefined && (v.kind === 'park' || v.kind === 'territory')) add('a typed place needs a country or state', 'kind');
}

/** A typed place name in a request: refused unless `normalizePlanName` accepts it; parsed to the normalised form. */
const ItemPlaceNameRequestSchema = z
  .string()
  .refine((s) => normalizePlanName(s) !== null, ITEM_PLACE_NAME_MESSAGE)
  .transform((s) => normalizePlanName(s) ?? s);

/** One place in a create or patch body. `name` absent = a catalog place; present = typed, inside the parent in kind/code. */
export const TripItemPlaceRequestSchema = z
  .strictObject({
    kind: PlaceKindSchema,
    code: z.string(),
    name: ItemPlaceNameRequestSchema.optional(),
    // TR1u: absent = keep the stored date (none if the place is new), null = no date, text = set it. Never transformed, so the
    // parsed value tells absent from null.
    visitedOn: PlaceVisitedOnSchema.nullable().optional(),
    // TR1av: absent = keep the stored end while the start is unchanged, null = a single day, text = set it. Never transformed.
    visitedUntil: PlaceVisitedOnSchema.nullable().optional(),
  })
  .superRefine((v, ctx) => {
    itemPlaceProblems(v, (message, path) => ctx.addIssue({ code: 'custom', message, path: [path] }));
  });
export type TripItemPlaceRequest = z.infer<typeof TripItemPlaceRequestSchema>;

/**
 * One stored place of an item whose code is in its catalog (an orphan is not listed). `name` is present ONLY on a typed
 * place, already normalised; a catalog place has no `name` key at all, not `null` and not `""`.
 */
export const TripItemPlaceSchema = z
  .strictObject({
    kind: PlaceKindSchema,
    code: z.string().min(1),
    name: z.string().optional(),
    // TR1u: the server always sends it (text, or null = no date given); optional here so older fixtures still parse.
    visitedOn: PlaceVisitedOnSchema.nullable().optional(),
    // TR1av: the server always sends it (text, or null = a single day or no date); optional here so older fixtures still parse.
    visitedUntil: PlaceVisitedOnSchema.nullable().optional(),
  })
  .superRefine((v, ctx) => {
    itemPlaceProblems(v, (message, path) => ctx.addIssue({ code: 'custom', message, path: [path] }));
    if (v.name !== undefined && normalizePlanName(v.name) !== v.name) {
      ctx.addIssue({ code: 'custom', message: ITEM_PLACE_NAME_MESSAGE, path: ['name'] });
    }
  });
export type TripItemPlace = z.infer<typeof TripItemPlaceSchema>;

/** `places` in a body: at most `TRIP_MAX_PLACES`, no place twice (a duplicate is refused without echoing it). */
export const TripItemPlacesRequestSchema = z
  .array(TripItemPlaceRequestSchema)
  .max(TRIP_MAX_PLACES)
  .superRefine((places, ctx) => {
    const seen = new Set<string>();
    for (const p of places) {
      const key = itemPlaceKey(p);
      if (seen.has(key)) {
        ctx.addIssue({ code: 'custom', message: 'must not name a place twice' });
        return;
      }
      seen.add(key);
    }
  });

/** `places` in a response: strictly ascending by `compareTripItemPlaces` (so also distinct), at most `TRIP_MAX_PLACES`. */
const TripItemPlacesResponseSchema = z
  .array(TripItemPlaceSchema)
  .max(TRIP_MAX_PLACES)
  .superRefine((places, ctx) => {
    for (let i = 1; i < places.length; i += 1) {
      const cur = places[i];
      const prev = places[i - 1];
      if (cur === undefined || prev === undefined || compareTripItemPlaces(prev, cur) >= 0) {
        ctx.addIssue({ code: 'custom', message: 'must be in the fixed order and distinct' });
        return;
      }
    }
    if (new Set(places.map(itemPlaceKey)).size !== places.length) {
      ctx.addIssue({ code: 'custom', message: 'must not name a place twice' });
    }
  });

/** `memberIds` in a body: at most `TRIP_MAX_MEMBERS` distinct positive int4 ids, any order, empty allowed. */
export const TripMemberIdsRequestSchema = z
  .array(PositiveIdSchema)
  .max(TRIP_MAX_MEMBERS)
  .superRefine((ids, ctx) => {
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', message: 'must not name a member twice' });
    }
  });

/** `memberIds` in a response: ascending and distinct, at most `TRIP_MAX_MEMBERS`; empty is a real answer ("nobody named"). */
const TripMemberIdsResponseSchema = z
  .array(PositiveIdSchema)
  .max(TRIP_MAX_MEMBERS)
  .superRefine((ids, ctx) => {
    for (let i = 1; i < ids.length; i += 1) {
      const cur = ids[i];
      const prev = ids[i - 1];
      if (cur === undefined || prev === undefined || cur <= prev) {
        ctx.addIssue({ code: 'custom', message: 'must be ascending and distinct' });
        return;
      }
    }
  });

// ─── Requests ────────────────────────────────────────────────────────────────────────────────

type DateIssueCtx = { addIssue: (issue: { code: 'custom'; message: string; path: (string | number)[] }) => void };

/**
 * TR1u: judge every TEXT `visitedOn` of a body's `places` and `cities` against the period THE SAME BODY states, with
 * `tripPlaceDateProblem` (the one predicate; `today` is unused when a period is given). The issue path is the entry's
 * (`places`/`cities`, its index, `visitedOn`) and the message never echoes the date or a place. `null` and absent dates are never
 * judged. Called only with a complete, valid period; a body that does not restate the period is the store's to judge, because
 * only the store can see the stored period and the database's day.
 */
function bodyDateIssues(
  lists: {
    places?: readonly { visitedOn?: string | null | undefined; visitedUntil?: string | null | undefined }[] | undefined;
    cities?: readonly { visitedOn?: string | null | undefined; visitedUntil?: string | null | undefined }[] | undefined;
  },
  period: { precision: TripPrecision; start: string; end: string },
  ctx: DateIssueCtx,
): void {
  for (const field of ['places', 'cities'] as const) {
    const list = lists[field];
    if (!Array.isArray(list)) continue;
    list.forEach((entry, i) => {
      const date = entry?.visitedOn;
      const startProblem = typeof date === 'string' ? tripPlaceDateProblem(period, date, '') : null;
      if (startProblem !== null) ctx.addIssue({ code: 'custom', message: startProblem, path: [field, i, 'visitedOn'] });
      // TR1av: a text end is judged with the one range predicate. With a stated start that already failed, the issue is on
      // `visitedOn` and is not repeated. With the start stated `null` there is no start, so a text end is refused. With the start
      // ABSENT the stored start is unknown here, so only the end's own day rule is judged (its order against the stored start
      // is the store's).
      const until = entry?.visitedUntil;
      if (typeof until !== 'string' || startProblem !== null) return;
      const problem =
        date === null
          ? tripPlaceRangeProblem(period, null, until, '')
          : typeof date === 'string'
            ? tripPlaceRangeProblem(period, date, until, '')
            : tripPlaceDateProblem(period, until, '');
      if (problem !== null) ctx.addIssue({ code: 'custom', message: problem, path: [field, i, 'visitedUntil'] });
    });
  }
}

/**
 * `POST /trips`. `note` is optional (absent means none). `start` and `end` are in `precision`'s
 * format and the end is not before the start; the issue is reported on the field at fault.
 */
export const TripCreateRequestSchema = z
  .strictObject({
    name: TripNameSchema,
    note: TripNoteSchema.optional(),
    budget: TripBudgetRequestSchema.optional(),
    // TV1a: the period is all-or-nothing. All three absent (or null) = undated; all three set = a period; anything else
    // is refused on the first missing field.
    precision: TripPrecisionSchema.nullable().optional(),
    start: z.string().nullable().optional(),
    end: z.string().nullable().optional(),
    went: z.boolean().optional(),
    places: TripItemPlacesRequestSchema.optional(),
    // PL4: absent means none on create.
    cities: TripCitiesRequestSchema.optional(),
    memberIds: TripMemberIdsRequestSchema.optional(),
    // TR1aw: absent or null = no type / no airport on create. An airport is accepted only with `mode: 'air'`.
    mode: TripModeSchema.nullable().optional(),
    departureAirport: FareAirportSchema.nullable().optional(),
  })
  .superRefine((v, ctx) => {
    if (typeof v.departureAirport === 'string' && v.mode !== 'air') {
      ctx.addIssue({ code: 'custom', message: 'a departure airport needs an air trip', path: ['departureAirport'] });
    }
    const given = [v.precision, v.start, v.end].filter((x) => x !== undefined && x !== null).length;
    if (given === 0) return;
    if (given !== 3) {
      const missing = v.precision == null ? 'precision' : v.start == null ? 'start' : 'end';
      ctx.addIssue({ code: 'custom', message: 'a period needs precision, start and end together', path: [missing] });
      return;
    }
    const problem = tripPeriodProblem(v.precision as TripPrecision, v.start as string, v.end as string);
    if (problem) {
      ctx.addIssue({ code: 'custom', message: problem.message, path: [problem.field] });
      return;
    }
    // TR1u: a complete period lets the contract judge the dates in this body. An undated body is judged on shape only (the
    // "not after today" half needs the database's day, so it is the store's).
    bodyDateIssues(v, { precision: v.precision as TripPrecision, start: v.start as string, end: v.end as string }, ctx);
  });
export type TripCreateRequest = z.infer<typeof TripCreateRequestSchema>;

/**
 * `PATCH /trips/[id]`: every field optional, at least one present. `precision` travels with BOTH
 * `start` and `end` (a precision change restates the whole period, validated here); `start` or
 * `end` without `precision` keep the stored precision, which only the handler can check, so the
 * handler validates the merged triple with `tripPeriodProblem`. `budget` absent leaves the stored
 * budget unchanged; `budget: null` clears it and counts as a change (so `{ budget: null }` alone is
 * accepted); a text sets it.
 */
export const TripPatchRequestSchema = z
  .strictObject({
    name: TripNameSchema.optional(),
    note: TripNoteSchema.optional(),
    budget: TripBudgetRequestSchema.optional(),
    // TV1a: `precision: null` with `start: null` and `end: null` makes the item undated. Any other null is refused.
    precision: TripPrecisionSchema.nullable().optional(),
    start: z.string().nullable().optional(),
    end: z.string().nullable().optional(),
    went: z.boolean().optional(),
    // Only `false` is accepted: the question is answered "no, keep it upcoming". The migration alone sets it to true.
    needsConfirm: z.literal(false).optional(),
    places: TripItemPlacesRequestSchema.optional(),
    // PL4: absent leaves the stored cities unchanged; [] removes them all; a patch whose only key is `cities` has something to change.
    cities: TripCitiesRequestSchema.optional(),
    memberIds: TripMemberIdsRequestSchema.optional(),
    // TR1aw: THREE-STATE. Absent keeps the stored value; null clears it (`mode: null` also clears the airport); a value sets it.
    // `{ mode: null }` or `{ departureAirport: null }` alone is a change, not "nothing to change".
    mode: TripModeSchema.nullable().optional(),
    departureAirport: FareAirportSchema.nullable().optional(),
  })
  .superRefine((v, ctx) => {
    if (Object.values(v).every((x) => x === undefined)) {
      ctx.addIssue({ code: 'custom', message: 'nothing to change' });
      return;
    }
    // TR1aw: a type stated as anything but `air` (car, or null = none) holds no airport, so a stated airport beside it is refused.
    // With `mode` ABSENT the stored type decides, which only the store can see. Falls through: the period rules below still run.
    if (typeof v.departureAirport === 'string' && v.mode !== undefined && v.mode !== 'air') {
      ctx.addIssue({ code: 'custom', message: 'a departure airport needs an air trip', path: ['departureAirport'] });
    }
    if (v.precision === null) {
      if (v.start !== null || v.end !== null) {
        ctx.addIssue({
          code: 'custom',
          message: 'clearing the period needs precision, start and end all null',
          path: [v.start !== null ? 'start' : 'end'],
        });
      }
      return;
    }
    if (v.precision !== undefined) {
      if (v.start == null || v.end == null) {
        ctx.addIssue({
          code: 'custom',
          message: 'a precision change must restate both start and end',
          path: [v.start == null ? 'start' : 'end'],
        });
        return;
      }
      const problem = tripPeriodProblem(v.precision, v.start, v.end);
      if (problem) {
        ctx.addIssue({ code: 'custom', message: problem.message, path: [problem.field] });
        return;
      }
      // TR1u: the patch restates the WHOLE period, so a text date in its own lists is judged against it here. A patch that
      // carries only `places` / `cities` (or only part of a period) cannot see the stored period or the stored dates, so the
      // store judges it. A patch that carries a period and NO list is never refused for dates: the stored dates it leaves
      // outside the new period are CLEARED by the store, not refused.
      bodyDateIssues(v, { precision: v.precision, start: v.start, end: v.end }, ctx);
      return;
    }
    // No precision: start or end alone keep the stored precision (the handler checks the merged triple), but a null here
    // would clear half of a period.
    if (v.start === null || v.end === null) {
      ctx.addIssue({
        code: 'custom',
        message: 'clearing the period needs precision, start and end all null',
        path: [v.start === null ? 'start' : 'end'],
      });
    }
  });
export type TripPatchRequest = z.infer<typeof TripPatchRequestSchema>;

/** `POST /trips/[id]/lines`. The 51st line is the handler's `400 INVALID_INPUT` (`TRIP_MAX_LINES`). */
export const TripLineCreateRequestSchema = z.strictObject({
  kind: TripLineKindSchema,
  label: TripLineLabelSchema,
  estimate: TripEstimateTextSchema,
});
export type TripLineCreateRequest = z.infer<typeof TripLineCreateRequestSchema>;

/** `PATCH /trips/[id]/lines/[lineId]`: every field optional, at least one present. */
export const TripLinePatchRequestSchema = z
  .strictObject({
    kind: TripLineKindSchema.optional(),
    label: TripLineLabelSchema.optional(),
    estimate: TripEstimateTextSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), 'nothing to change');
export type TripLinePatchRequest = z.infer<typeof TripLinePatchRequestSchema>;

/** `GET /trips?tab=`: required; a missing or unknown tab is `400 INVALID_INPUT`. */
export const TripListQuerySchema = z.strictObject({ tab: TripTabSchema });
export type TripListQuery = z.infer<typeof TripListQuerySchema>;

/** `GET /trips/rollup?year=`: four digits, 2000 to 2100. `abc`, `2027.5`, `1999` and `2101` are refused. */
export const TripRollupQuerySchema = z.strictObject({
  year: z
    .string()
    .regex(/^[0-9]{4}$/, 'must be a four-digit year')
    .transform((s) => Number(s))
    .refine((n) => n >= TRIP_YEAR_MIN && n <= TRIP_YEAR_MAX, `year must be ${TRIP_YEAR_MIN} to ${TRIP_YEAR_MAX}`),
});
export type TripRollupQuery = z.infer<typeof TripRollupQuerySchema>;

/**
 * `PUT /transactions/[id]/trip`. `lineId` is required and is a number or `null` (null = unplaced on
 * the trip). Assigning an already-linked transaction MOVES it.
 */
export const TripLinkPutRequestSchema = z.strictObject({
  tripId: PositiveIdSchema,
  lineId: PositiveIdSchema.nullable(),
});
export type TripLinkPutRequest = z.infer<typeof TripLinkPutRequestSchema>;

// ─── Responses ───────────────────────────────────────────────────────────────────────────────

/** One planned line with its totals. `chargeCount` 0 means nothing charged; "0.00" with a count above 0 nets to zero. */
export const TripLineSchema = z.strictObject({
  id: PositiveIdSchema,
  kind: TripLineKindSchema,
  label: z.string().min(1),
  estimate: TripEstimateMoneyTextSchema,
  actual: TripMoneyTextSchema,
  difference: TripMoneyTextSchema,
  chargeCount: z.number().int().nonnegative(),
});
export type TripLine = z.infer<typeof TripLineSchema>;

/** Charges on the trip that sit on no line. */
export const TripUnplacedSchema = z.strictObject({
  actual: TripMoneyTextSchema,
  chargeCount: z.number().int().nonnegative(),
});
export type TripUnplaced = z.infer<typeof TripUnplacedSchema>;

/** A visible, eligible charge on a trip. `amount` is the ledger's own signed text, unchanged. */
export const TripChargeSchema = z.strictObject({
  transactionId: PositiveIdSchema,
  lineId: PositiveIdSchema.nullable(),
  date: DayTextSchema,
  amount: TripMoneyTextSchema,
  merchant: z.string().nullable(),
  mappedCategory: z.string().nullable(),
});
export type TripCharge = z.infer<typeof TripChargeSchema>;

/** The opaque cache token of a stored cover (`trip_covers.version`, a sequence value): a positive whole number, compared for equality only. */
export const TripCoverVersionSchema = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

/** `PUT` answers the new token; `DELETE` answers `coverVersion: null` (also when there was no photo). Both 200. */
export const TripCoverResponseSchema = z.strictObject({ coverVersion: TripCoverVersionSchema.nullable() });
export type TripCoverResponse = z.infer<typeof TripCoverResponseSchema>;

/**
 * TR1aj: one axis of a cover's focal point as STORED and as carried in a payload: a finite number from 0 to 100 with at most two
 * decimals (`trip_covers.focus_x` / `focus_y` are NUMERIC(5,2)). CSS `object-position` percentages: 0 shows the photo's left (top)
 * edge, 100 the right (bottom), 50 is centred. 0 is a real value, never "unset". The two-decimal test rounds once and compares, so
 * `33.33` passes and `50.123` does not.
 */
export const TripCoverFocusAxisSchema = z
  .number()
  .min(0)
  .max(100)
  .refine((n) => Math.round(n * 100) / 100 === n, 'must have at most two decimals');

/**
 * A cover's focal point as carried in a payload: `{ x, y }`, x first, strict. `null` in a payload means there is no photo.
 */
export const TripCoverFocusSchema = z.strictObject({ x: TripCoverFocusAxisSchema, y: TripCoverFocusAxisSchema });
export type TripCoverFocus = z.infer<typeof TripCoverFocusSchema>;

/**
 * `PATCH /trips/[id]/cover` body: the FULL point, both keys, strict (a partial body or an extra key is `400 INVALID_INPUT`). Unlike
 * the stored axis, a request axis may carry more than two decimals: the server rounds ONCE, to two decimals, when it stores, and
 * answers the stored value. Non-numbers (a string, null, a boolean) and anything outside 0 to 100 are refused.
 */
export const TripCoverFocusRequestSchema = z.strictObject({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
});
export type TripCoverFocusRequest = z.infer<typeof TripCoverFocusRequestSchema>;

/** `PATCH` answers the point as stored (two decimals), never null: the route answers 404 when there is no photo. */
export const TripCoverFocusResponseSchema = z.strictObject({ coverFocus: TripCoverFocusSchema });
export type TripCoverFocusResponse = z.infer<typeof TripCoverFocusResponseSchema>;

const TripCoreShape = {
  id: PositiveIdSchema,
  name: z.string().min(1),
  note: z.string().nullable(),
  // The six period fields are null TOGETHER (an undated item); `periodLabel` is then `TRIP_UNDATED_LABEL`, never null.
  precision: TripPrecisionSchema.nullable(),
  start: z.string().min(1).nullable(),
  end: z.string().min(1).nullable(),
  periodStart: DayTextSchema.nullable(),
  periodEnd: DayTextSchema.nullable(),
  periodLabel: z.string().min(1),
  /** True when the start year differs from the end year; the trip still counts in its start year only. Null when undated. */
  spansTwoYears: z.boolean().nullable(),
  /** "We already went" although the period has not ended (an item with this flag is Past). */
  went: z.boolean(),
  /** "Did you go?" is pending: the item is Upcoming whatever its date, and its places are planned, never visited. */
  needsConfirm: z.boolean(),
  /** Catalog-valid places in `compareTripItemPlaces` order; empty is valid. Household data, the same for every viewer. */
  places: TripItemPlacesResponseSchema,
  /** PL4: the item's cities in `compareTripCities` order; empty is valid. A city is never inside `places`. No coordinates. */
  cities: TripCitiesResponseSchema,
  /** The members who went, ascending and distinct; empty is valid. */
  memberIds: TripMemberIdsResponseSchema,
  tab: TripTabSchema,
  estimate: TripEstimateMoneyTextSchema,
  actual: TripMoneyTextSchema,
  difference: TripMoneyTextSchema,
  chargeCount: z.number().int().nonnegative(),
  /** The typed budget, never negative; `null` = no budget (not zero; "0.00" is a budget of zero). */
  budget: TripEstimateMoneyTextSchema.nullable(),
  /** `budget − actual` (positive = room left); `null` exactly when `budget` is `null`. */
  budgetDifference: TripMoneyTextSchema.nullable(),
  /**
   * TR1ag: the cover photo's cache token, or `null` when the item has no photo (never 0, never absent). It changes on every
   * successful upload, is the same in the list and the detail, and is stable across reads. The photo is fetched from
   * `/api/v1/trips/<id>/cover?v=<coverVersion>`; the bytes never travel in these payloads. REQUIRED on purpose: an optional key
   * would let a PATCH or line reply omit it, and a client that replaces its copy with that reply would silently lose the banner.
   */
  coverVersion: TripCoverVersionSchema.nullable(),
  /**
   * TR1aj: the cover's focal point, `{ x, y }` (CSS `object-position` percentages, 50/50 = centred), or `null` exactly when
   * `coverVersion` is `null` (no photo). With a photo it is never null: a photo never repositioned reads `{ x: 50, y: 50 }`. A
   * reposition changes THIS and never `coverVersion`, so the browser keeps its cached image. REQUIRED for the reason `coverVersion`
   * is: an optional key would let a reply omit it and the client would lose the point. `checkTripCore` enforces the pairing.
   */
  coverFocus: TripCoverFocusSchema.nullable(),
  /**
   * TR1aw: the kind of journey, or `null` = no type given (every item that existed before the feature). REQUIRED on purpose, for
   * the reason `coverVersion` is: an optional key would let a reply omit it and the client would silently lose the type.
   */
  mode: TripModeSchema.nullable(),
  /**
   * TR1aw: the airport an air item's Route starts and ends at, or `null` = none chosen. Never non-null unless `mode` is `air`
   * (`checkTripCore`). REQUIRED, as `mode`. Stored at write time; never resolved to a fare-watch airport at read time.
   */
  departureAirport: TripDepartureAirportStoredSchema.nullable(),
};

interface TripCoreChecked {
  mode: TripMode | null;
  departureAirport: string | null;
  coverVersion: number | null;
  coverFocus: unknown;
  budget: string | null;
  budgetDifference: string | null;
  precision: string | null;
  start: string | null;
  end: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  spansTwoYears: boolean | null;
  periodLabel: string;
  went: boolean;
  needsConfirm: boolean;
  tab: TripTab;
}

/**
 * The cross-field rules every trip payload obeys: budget and budgetDifference are null together; the six period fields are
 * null together and an undated item carries `TRIP_UNDATED_LABEL` (a dated one never does); an undated item is Past; a
 * `went` item is Past; a `needsConfirm` item is Upcoming, has a date, and is never also `went`.
 */
function checkTripCore(v: TripCoreChecked, ctx: { addIssue: (issue: { code: 'custom'; message: string; path?: string[] }) => void }) {
  if (v.departureAirport !== null && v.mode !== 'air') {
    ctx.addIssue({ code: 'custom', message: 'a departure airport belongs to an air trip only', path: ['departureAirport'] });
  }
  if ((v.coverVersion === null) !== (v.coverFocus === null)) {
    ctx.addIssue({ code: 'custom', message: 'coverVersion and coverFocus are null together', path: ['coverFocus'] });
  }
  if ((v.budget === null) !== (v.budgetDifference === null)) {
    ctx.addIssue({ code: 'custom', message: 'budget and budgetDifference are null together' });
  }
  const nulls = [v.precision, v.start, v.end, v.periodStart, v.periodEnd, v.spansTwoYears].map((x) => x === null);
  const undated = nulls.every(Boolean);
  if (!undated && nulls.some(Boolean)) {
    ctx.addIssue({ code: 'custom', message: 'the period fields are null together', path: ['periodStart'] });
    return;
  }
  if (undated !== (v.periodLabel === TRIP_UNDATED_LABEL)) {
    ctx.addIssue({ code: 'custom', message: 'periodLabel is "Date unknown" exactly when the period is null', path: ['periodLabel'] });
  }
  if (v.went && v.needsConfirm) {
    ctx.addIssue({ code: 'custom', message: 'went and needsConfirm are never both true', path: ['needsConfirm'] });
  }
  if (v.needsConfirm && undated) {
    ctx.addIssue({ code: 'custom', message: 'a pending "Did you go?" needs a date', path: ['needsConfirm'] });
  }
  if (v.needsConfirm && v.tab !== 'upcoming') {
    ctx.addIssue({ code: 'custom', message: 'a pending "Did you go?" is upcoming', path: ['tab'] });
  }
  if ((undated || v.went) && v.tab !== 'past') {
    ctx.addIssue({ code: 'custom', message: 'an undated or "went" item is past', path: ['tab'] });
  }
}

/** One trip in a list: totals and counts, no charge rows. */
export const TripSummarySchema = z
  .strictObject({
    ...TripCoreShape,
    lineCount: z.number().int().nonnegative(),
  })
  .superRefine(checkTripCore);
export type TripSummary = z.infer<typeof TripSummarySchema>;

/** One trip with its lines, the unplaced total and its visible charges. */
export const TripDetailSchema = z
  .strictObject({
    ...TripCoreShape,
    lines: z.array(TripLineSchema).max(TRIP_MAX_LINES),
    unplaced: TripUnplacedSchema,
    charges: z.array(TripChargeSchema),
  })
  .superRefine(checkTripCore);
export type TripDetail = z.infer<typeof TripDetailSchema>;

export const TripListResponseSchema = z.strictObject({
  tab: TripTabSchema,
  trips: z.array(TripSummarySchema),
});
export type TripListResponse = z.infer<typeof TripListResponseSchema>;

export const TripDeleteResponseSchema = z.strictObject({ id: PositiveIdSchema });
export type TripDeleteResponse = z.infer<typeof TripDeleteResponseSchema>;

/**
 * The roll-up of one year: the sum of the estimates of trips that START in `year`, beside the Travel
 * category's CURRENT annual budget. `budget` and `gap` are `null` together when no qualifying Travel
 * row exists (never "0.00"); `gap` = budget − planned.
 */
export const TripRollupResponseSchema = z
  .strictObject({
    year: z.number().int().min(TRIP_YEAR_MIN).max(TRIP_YEAR_MAX),
    planned: TripEstimateMoneyTextSchema,
    tripCount: z.number().int().nonnegative(),
    budget: TripMoneyTextSchema.nullable(),
    gap: TripMoneyTextSchema.nullable(),
  })
  .refine((v) => (v.budget === null) === (v.gap === null), 'budget and gap are null together');
export type TripRollupResponse = z.infer<typeof TripRollupResponseSchema>;

/** A Travel-category charge on no trip. The list is capped at `TRIP_CANDIDATES_CAP`, newest first. */
export const TripCandidateSchema = z.strictObject({
  transactionId: PositiveIdSchema,
  date: DayTextSchema,
  amount: TripMoneyTextSchema,
  merchant: z.string().nullable(),
  mappedCategory: z.string().nullable(),
});
export type TripCandidate = z.infer<typeof TripCandidateSchema>;

export const TripCandidatesResponseSchema = z.strictObject({
  candidates: z.array(TripCandidateSchema).max(TRIP_CANDIDATES_CAP),
});
export type TripCandidatesResponse = z.infer<typeof TripCandidatesResponseSchema>;

// ─── Suggestions and dismissals (TR1b) ───────────────────────────────────────────────────────
//
//   GET    /trips/[id]/suggestions                    —  → TripSuggestionsResponseSchema
//   PUT    /trips/[id]/dismissals/[transactionId]     —  → TripDismissalResponseSchema (dismissed: true)
//   DELETE /trips/[id]/dismissals/[transactionId]     —  → TripDismissalResponseSchema (dismissed: false)
//
// Ids are validated by `TripIdSchema`. Both writes are idempotent and refuse a read-scope token. A
// suggestion is a `TripCandidate` (a Travel charge on no trip); the window is twelve calendar months
// before `periodStart` through seven days after `periodEnd`, both ends inclusive, computed by the server
// as text arithmetic. Empty lists are `[]` and `total` is 0, never null. `total` is a COUNT of the
// qualifying charges before the cap (no money arithmetic exists here), never counting a masked row.

/** `GET /trips/[id]/suggestions` returns at most this many rows in each list, newest first. */
export const TRIP_SUGGESTIONS_CAP = 25;
/** The suggestion window starts this many calendar months before the trip's `periodStart`. */
export const TRIP_SUGGESTION_MONTHS_BEFORE = 12;
/** The suggestion window ends this many calendar days after the trip's `periodEnd`. */
export const TRIP_SUGGESTION_DAYS_AFTER = 7;

/**
 * `suggestions`: charges that qualify and are not dismissed for this trip. `dismissed`: charges dismissed
 * for this trip that would otherwise qualify. `total`: qualifying, undismissed charges before the cap.
 */
export const TripSuggestionsResponseSchema = z
  .strictObject({
    // TV1a (Q13): both null when the item is undated (there is no date to window on); then `total` is 0 and both lists are
    // empty. One null without the other is refused.
    windowFrom: DayTextSchema.nullable(),
    windowTo: DayTextSchema.nullable(),
    total: z.number().int().nonnegative(),
    suggestions: z.array(TripCandidateSchema).max(TRIP_SUGGESTIONS_CAP),
    dismissed: z.array(TripCandidateSchema).max(TRIP_SUGGESTIONS_CAP),
  })
  .superRefine((v, ctx) => {
    if ((v.windowFrom === null) !== (v.windowTo === null)) {
      ctx.addIssue({ code: 'custom', message: 'windowFrom and windowTo are null together', path: ['windowTo'] });
      return;
    }
    if (v.windowFrom === null && (v.total !== 0 || v.suggestions.length > 0 || v.dismissed.length > 0)) {
      ctx.addIssue({ code: 'custom', message: 'an undated item has no suggestions', path: ['total'] });
    }
  });
export type TripSuggestionsResponse = z.infer<typeof TripSuggestionsResponseSchema>;

/** `PUT` answers `dismissed: true`, `DELETE` answers `dismissed: false`; both 200, also when nothing changed. */
export const TripDismissalResponseSchema = z.strictObject({
  tripId: PositiveIdSchema,
  transactionId: PositiveIdSchema,
  dismissed: z.boolean(),
});
export type TripDismissalResponse = z.infer<typeof TripDismissalResponseSchema>;

/** A transaction's current link; `lineId` and `lineLabel` are `null` together (unplaced). */
export const TripLinkSchema = z
  .strictObject({
    tripId: PositiveIdSchema,
    tripName: z.string().min(1),
    lineId: PositiveIdSchema.nullable(),
    lineLabel: z.string().nullable(),
  })
  .refine((v) => (v.lineId === null) === (v.lineLabel === null), 'lineId and lineLabel are null together');
export type TripLink = z.infer<typeof TripLinkSchema>;

export const TripPickerLineSchema = z.strictObject({
  id: PositiveIdSchema,
  kind: TripLineKindSchema,
  label: z.string().min(1),
});
export type TripPickerLine = z.infer<typeof TripPickerLineSchema>;

/** One trip in the sheet's picker, with the lines a charge can be placed on. */
export const TripPickerOptionSchema = z.strictObject({
  id: PositiveIdSchema,
  name: z.string().min(1),
  periodLabel: z.string().min(1),
  tab: TripTabSchema,
  lines: z.array(TripPickerLineSchema).max(TRIP_MAX_LINES),
});
export type TripPickerOption = z.infer<typeof TripPickerOptionSchema>;

/** `GET /transactions/[id]/trip`: the current link (or `null`) and the picker options, Upcoming first. */
export const TripLinkReadResponseSchema = z.strictObject({
  link: TripLinkSchema.nullable(),
  options: z.array(TripPickerOptionSchema).max(TRIP_PICKER_OPTIONS_CAP),
});
export type TripLinkReadResponse = z.infer<typeof TripLinkReadResponseSchema>;

export const TripLinkPutResponseSchema = z.strictObject({ link: TripLinkSchema });
export type TripLinkPutResponse = z.infer<typeof TripLinkPutResponseSchema>;

/** Deleting a link answers 200 with `link: null`, also when the transaction had none. */
export const TripLinkDeleteResponseSchema = z.strictObject({ link: z.null() });
export type TripLinkDeleteResponse = z.infer<typeof TripLinkDeleteResponseSchema>;
