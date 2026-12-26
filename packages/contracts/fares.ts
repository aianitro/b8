// Fare watching (FW1, re-keyed to the travel item by TV1c) — a travel item (a `trips` row) with a day or a month may
// carry a fare watch: one to six destination airport codes, a number of nights and an optional target price. The
// household types its home airports (one to six codes) once. Each morning the daily job asks a fare source for the
// cheapest round trip per watch and departure date, stores every attempt as a dated check, and decides three kinds of
// deal from it. Tables in migrations/1794500000000_fare_watch.sql, re-keyed by migrations/1794700000000_trip_fare_watch.sql.
// The endpoints, stated once (all under /api/v1; the envelope is `apiResponseSchema(...)` from envelope.ts, and every
// schema named "...ResponseSchema" below is the schema of its `data`):
//
//   GET    /fares/settings                   —                        → FareSettingsResponseSchema     { homeAirports, configured, month, used, cap }
//   PUT    /fares/settings                   FareSettingsRequestSchema → FareSettingsResponseSchema     (200; the same shape as the GET)
//   GET    /trips/[id]/fare-watch            —                        → FareWatchDetailResponseSchema  { watch, current, checks, deals }
//   PUT    /trips/[id]/fare-watch            FareWatchRequestSchema    → FareWatchResponseSchema         { watch } (200; creates or replaces)
//   DELETE /trips/[id]/fare-watch            —                        → FareWatchDeleteResponseSchema  { removed } (absent item or watch: 200, false)
//
// Error codes are `INVALID_INPUT` (400) and `NOT_FOUND` (404) only, besides the platform's 401 and 403
// `INSUFFICIENT_SCOPE`. No new code. A read-scope bearer token may call the GETs; every write refuses it. Both b8 users
// are peers: the watch and the settings are household data, so no payload carries a user id or a member name.
//
// NOTHING THAT IDENTIFIES A SECRET IS HERE. No schema can hold the source's key (the settings answer is strict and has
// no such key, only `configured`, a boolean), an error text, a request URL or a raw response.
//
// PRICES are whole US dollars, an integer 1 to `FARE_MAX_PRICE`, exactly as the source gives them. Nothing here rounds,
// converts, sums or averages: a price is compared (below, equal, above) and displayed. A value that is not a positive
// whole number is not a price: the parser drops it, it is never rounded into one. NULL means "unknown" and is never shown
// as a price.
//
// NOTHING HERE READS A CLOCK. Every "future", "age", "days to outbound" and month decision depends on today, so `today`
// is always an argument: the route or the job reads the database's CURRENT_DATE as 'YYYY-MM-DD' and passes it in. Tests
// inject literals. The calendar arithmetic is integer arithmetic written out below (the Gregorian leap rule), so a day
// that does not exist can never be normalised into another one.
//
// ONE SEARCH has a key (`fareSearchKey`): the text `outbound|return|adults|departureIds|arrivalIds`. New low, deal
// dedupe and the current fare are all judged per key, so editing the nights, the member count, the airports or the
// item's date starts a fresh lineage and never compares unlike searches.
//
// STRICT OBJECTS throughout, the PL1 precedent: an extra key is exactly the key that must be refused.
//
// Layering as placePlans.ts: `zod` and `./placePlans` only. No `next/*`, no `pg`, no `lib/**`, and no import of the
// loyalty contract: the airport rule below is stated here a second time on purpose (contracts of different features
// stay independent) and a contract test ties the two copies together.

import { z } from 'zod';
import { parsePlanDate } from './placePlans';

// ─── Constants ───────────────────────────────────────────────────────────────────────────────

/** The monthly search cap when none is configured, or the configured value is unusable. */
export const FARE_CAP_DEFAULT = 200;
/** The largest cap that is honoured; a larger configured value is clamped to it. */
export const FARE_CAP_MAX = 5000;
/** A search is sent only for a departure strictly after today and at most this many days after it. */
export const FARE_HORIZON_DAYS = 330;
/** The largest price this contract treats as a price, in whole US dollars. Equals the database CHECKs. */
export const FARE_MAX_PRICE = 99999;
/** The nights of a watch that names none. */
export const FARE_NIGHTS_DEFAULT = 7;
export const FARE_NIGHTS_MAX = 60;
/** The most passengers one search carries. */
export const FARE_MAX_ADULTS = 9;
/** The most airport codes in one list (home airports, or a watch's destinations). */
export const FARE_AIRPORTS_MAX = 6;
/** A month item is searched on these days of its (start) month; they exist in every month. */
export const FARE_MONTH_DEPARTURE_DAYS = [7, 14, 21] as const;
/** The most checks the detail read returns. */
export const FARE_HISTORY_LIMIT = 60;
/** The most airline names kept from the cheapest option, the longest one name, and the longest price-level text kept. */
const FARE_AIRLINES_MAX = 3;
const FARE_AIRLINE_CHARS_MAX = 40;
const FARE_LEVEL_CHARS_MAX = 20;

export const FARE_CHECK_STATUSES = ['ok', 'empty', 'failed'] as const;
/** The only things a stored failure can say. Equals `fare_checks_failure_check`. Never an error text. */
export const FARE_FAILURES = ['http', 'timeout', 'network', 'api_error', 'bad_body'] as const;
/** Equals `fare_deals_kind_check`. The order is the order deals are decided and shown in. */
export const FARE_DEAL_KINDS = ['target', 'new_low', 'price_level'] as const;

export const FareCheckStatusSchema = z.enum(FARE_CHECK_STATUSES);
export const FareFailureSchema = z.enum(FARE_FAILURES);
export const FareDealKindSchema = z.enum(FARE_DEAL_KINDS);
export type FareCheckStatus = z.infer<typeof FareCheckStatusSchema>;
export type FareFailure = z.infer<typeof FareFailureSchema>;
export type FareDealKind = z.infer<typeof FareDealKindSchema>;

// ─── The airport rule ────────────────────────────────────────────────────────────────────────

const isAirportCode = (s: string) => /^[A-Z]{3}$/.test(s);

/**
 * An airport code in a request: trimmed, upper-cased, then exactly three letters A to Z. The parsed value is the
 * stored form. Messages never echo input. Its accept and reject set equals the loyalty flight airport rule.
 */
export const FareAirportSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine(isAirportCode, 'an airport is three letters');

/** An airport code in a payload: the stored form only, no normalising. */
const FareAirportStoredSchema = z.string().refine(isAirportCode, 'expected a stored airport code');

/** The normalised code, or `null` when the input is not an airport code (a non-string included). */
export function normalizeFareAirport(raw: unknown): string | null {
  const parsed = FareAirportSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** One to six DISTINCT airport codes (distinct after trimming and upper-casing: `atl` and `ATL` are one code). */
export const FareAirportListSchema = z
  .array(FareAirportSchema)
  .min(1)
  .max(FARE_AIRPORTS_MAX)
  .superRefine((codes, ctx) => {
    if (new Set(codes).size !== codes.length) {
      ctx.addIssue({ code: 'custom', message: 'must not name an airport twice' });
    }
  });

// ─── Field schemas ───────────────────────────────────────────────────────────────────────────

const PositiveIdSchema = z.number().int().positive().max(2147483647);
/** A BIGSERIAL id as a JSON number: far below 2^53 for any household, so a plain integer is exact. */
const CheckIdSchema = z.number().int().positive();

/** A price: a whole number of US dollars, 1 to `FARE_MAX_PRICE`. */
export const FarePriceSchema = z.number().int().min(1).max(FARE_MAX_PRICE);
/** A real calendar day 'YYYY-MM-DD' (the plan contract's strict parse). */
const DaySchema = z.string().refine((s) => parsePlanDate(s)?.precision === 'day', 'must be YYYY-MM-DD');
/** The database's calendar month as 'YYYY-MM'. */
export const FareMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'must be YYYY-MM');
const AirportListTextSchema = z.string().regex(/^[A-Z]{3}(,[A-Z]{3}){0,5}$/, 'expected comma-joined airport codes');

// ─── Requests and answers ────────────────────────────────────────────────────────────────────

/** `PUT /fares/settings`: the whole list of home airports. The list is replaced, never emptied. */
export const FareSettingsRequestSchema = z.strictObject({
  homeAirports: FareAirportListSchema,
});
export type FareSettingsRequest = z.infer<typeof FareSettingsRequestSchema>;

/**
 * `GET` and `PUT /fares/settings`. `homeAirports` is empty when none are set. `configured` is true exactly when the
 * server holds a source key; the key itself is never in any answer. `month` is the database's calendar month, `used` the
 * searches already counted for it, `cap` the honoured monthly cap (0 pauses searching).
 */
export const FareSettingsResponseSchema = z.strictObject({
  homeAirports: z.array(FareAirportStoredSchema).max(FARE_AIRPORTS_MAX),
  configured: z.boolean(),
  month: FareMonthSchema,
  used: z.number().int().min(0),
  cap: z.number().int().min(0).max(FARE_CAP_MAX),
});
export type FareSettingsResponse = z.infer<typeof FareSettingsResponseSchema>;

/**
 * `PUT /trips/[id]/fare-watch`: create or replace. `nights` defaults to `FARE_NIGHTS_DEFAULT` and `targetPrice`
 * to `null` (no target) when absent; the parsed output always has both keys. A string, a decimal, zero or an
 * out-of-range number is refused for either.
 */
export const FareWatchRequestSchema = z.strictObject({
  destinations: FareAirportListSchema,
  nights: z.number().int().min(1).max(FARE_NIGHTS_MAX).default(FARE_NIGHTS_DEFAULT),
  targetPrice: FarePriceSchema.nullable().default(null),
});
export type FareWatchRequest = z.infer<typeof FareWatchRequestSchema>;

/** A stored watch as every payload shows it. No timestamps (none is emitted), no user. */
export const FareWatchSchema = z.strictObject({
  tripId: PositiveIdSchema,
  destinations: z.array(FareAirportStoredSchema).min(1).max(FARE_AIRPORTS_MAX),
  nights: z.number().int().min(1).max(FARE_NIGHTS_MAX),
  targetPrice: FarePriceSchema.nullable(),
});
export type FareWatch = z.infer<typeof FareWatchSchema>;

/** `PUT` answers the stored watch. */
export const FareWatchResponseSchema = z.strictObject({ watch: FareWatchSchema });
export type FareWatchResponse = z.infer<typeof FareWatchResponseSchema>;

/** `DELETE` answers 200 with `removed: false` when there was nothing to remove. */
export const FareWatchDeleteResponseSchema = z.strictObject({ removed: z.boolean() });
export type FareWatchDeleteResponse = z.infer<typeof FareWatchDeleteResponseSchema>;

/**
 * One search attempt as the history shows it. Never emitted: a timestamp (`checkedOn` is the database's calendar day),
 * an error text, a URL. `failure` is the fixed class word. `price` is set exactly when `status` is `ok`, `failure`
 * exactly when it is `failed`. NULL `airlines`, `stops`, `priceLevel` and the typical range mean "the source did not say".
 */
export const FareCheckSchema = z
  .strictObject({
    id: CheckIdSchema,
    searchKey: z.string().min(1).max(200),
    outboundDate: DaySchema,
    returnDate: DaySchema,
    adults: z.number().int().min(1).max(FARE_MAX_ADULTS),
    departureIds: AirportListTextSchema,
    arrivalIds: AirportListTextSchema,
    checkedOn: DaySchema,
    status: FareCheckStatusSchema,
    failure: FareFailureSchema.nullable(),
    price: FarePriceSchema.nullable(),
    airlines: z.string().min(1).max(200).nullable(),
    stops: z.number().int().min(0).max(9).nullable(),
    priceLevel: z.string().min(1).max(FARE_LEVEL_CHARS_MAX).nullable(),
    typicalLow: FarePriceSchema.nullable(),
    typicalHigh: FarePriceSchema.nullable(),
  })
  .superRefine((c, ctx) => {
    if ((c.status === 'ok') !== (c.price !== null)) {
      ctx.addIssue({ code: 'custom', message: 'a price exists exactly when the check is ok', path: ['price'] });
    }
    if ((c.status === 'failed') !== (c.failure !== null)) {
      ctx.addIssue({ code: 'custom', message: 'a failure exists exactly when the check failed', path: ['failure'] });
    }
    if (c.returnDate <= c.outboundDate) {
      ctx.addIssue({ code: 'custom', message: 'the return is after the outbound day', path: ['returnDate'] });
    }
    if (c.typicalLow !== null && c.typicalHigh !== null && c.typicalLow > c.typicalHigh) {
      ctx.addIssue({ code: 'custom', message: 'the typical range ascends', path: ['typicalHigh'] });
    }
  });
export type FareCheck = z.infer<typeof FareCheckSchema>;

/** An OPEN deal of one watch. `price` is the price of the check that opened it; `openedOn` the database's calendar day. */
export const FareDealSchema = z.strictObject({
  id: CheckIdSchema,
  kind: FareDealKindSchema,
  searchKey: z.string().min(1).max(200),
  price: FarePriceSchema,
  openedOn: DaySchema,
});
export type FareDeal = z.infer<typeof FareDealSchema>;

/**
 * What a travel item's fare line shows (and the `current` of the detail read). `price` and `ageDays` are the current fare and
 * its age in whole days; both are null when no current search has an ok check yet ("No fare yet", never zero). `deal`
 * is true when any open deal exists for the watch. `lastFailed` is true when the watch's newest attempt overall failed.
 */
export const FareSummarySchema = z
  .strictObject({
    price: FarePriceSchema.nullable(),
    ageDays: z.number().int().min(0).nullable(),
    deal: z.boolean(),
    lastFailed: z.boolean(),
  })
  .refine((s) => (s.price === null) === (s.ageDays === null), {
    message: 'a fare and its age come together',
    path: ['ageDays'],
  });
export type FareSummary = z.infer<typeof FareSummarySchema>;

/** The page read: a summary per WATCHED item, keyed by the trip id as text. An unwatched item has no key. Page data, not a route. */
export const FareSummariesSchema = z.record(z.string().regex(/^[1-9]\d*$/, 'a trip id'), FareSummarySchema);
export type FareSummaries = z.infer<typeof FareSummariesSchema>;

/**
 * `GET /trips/[id]/fare-watch`. With no watch: `watch`, `current` null and both lists empty. With a watch,
 * `current` is its summary, `checks` are newest first by (checked_at, id) and at most `FARE_HISTORY_LIMIT`, and `deals`
 * are the open ones.
 */
export const FareWatchDetailResponseSchema = z
  .strictObject({
    watch: FareWatchSchema.nullable(),
    current: FareSummarySchema.nullable(),
    checks: z.array(FareCheckSchema).max(FARE_HISTORY_LIMIT),
    deals: z.array(FareDealSchema),
  })
  .superRefine((d, ctx) => {
    if (d.watch === null && (d.current !== null || d.checks.length > 0 || d.deals.length > 0)) {
      ctx.addIssue({ code: 'custom', message: 'no watch, nothing else', path: ['watch'] });
    }
    if (d.watch !== null && d.current === null) {
      ctx.addIssue({ code: 'custom', message: 'a watch has a summary', path: ['current'] });
    }
  });
export type FareWatchDetailResponse = z.infer<typeof FareWatchDetailResponseSchema>;

/**
 * One open deal as the alert card shows it (page data, not a route): the item's name, the price, the kind and the
 * whole days since the check that opened it. The in-app card may carry detail; a push never does.
 */
export const FareAlertDealSchema = z.strictObject({
  id: CheckIdSchema,
  tripId: PositiveIdSchema,
  placeLabel: z.string().min(1),
  kind: FareDealKindSchema,
  price: FarePriceSchema,
  daysSince: z.number().int().min(0),
});
export type FareAlertDeal = z.infer<typeof FareAlertDealSchema>;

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

function dayText(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

/** Days in all years before `year`, so January 1 of `year` is ordinal this plus one. */
function daysBeforeYear(year: number): number {
  const y = year - 1;
  return 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400);
}

function ordinalOf(year: number, month: number, day: number): number {
  let n = daysBeforeYear(year);
  for (let m = 1; m < month; m += 1) n += daysInMonth(year, m);
  return n + day;
}

function fromOrdinal(n: number): { year: number; month: number; day: number } {
  let year = Math.floor((n - 1) / 366) + 1;
  while (daysBeforeYear(year + 1) < n) year += 1;
  let rest = n - daysBeforeYear(year);
  let month = 1;
  while (rest > daysInMonth(year, month)) {
    rest -= daysInMonth(year, month);
    month += 1;
  }
  return { year, month, day: rest };
}

function mustDay(text: unknown, what: string): { year: number; month: number; day: number } {
  const p = parsePlanDate(text);
  if (p === null || p.precision !== 'day' || p.day === null) {
    throw new RangeError(`${what} is not a YYYY-MM-DD day`);
  }
  return { year: p.year, month: p.month, day: p.day };
}

/**
 * `date` ('YYYY-MM-DD', years 1900 to 2100, a real day) plus `days` (a whole number, negative allowed) as
 * 'YYYY-MM-DD'. Integer arithmetic only: 2028-02-26 plus 7 is 2028-03-04, 2027-12-28 plus 7 is 2028-01-04, 2100-02-28
 * plus 1 is 2100-03-01 (2100 is not a leap year). A malformed date or a non-integer `days` throws `RangeError`, and so
 * does a result outside years 1 to 9999. The input is a string and is never changed.
 */
export function fareAddDays(date: string, days: number): string {
  const p = mustDay(date, 'date');
  if (!Number.isSafeInteger(days) || Math.abs(days) > 365 * 1000) throw new RangeError('days must be a whole number');
  const n = ordinalOf(p.year, p.month, p.day) + days;
  if (n < 1) throw new RangeError('the result is before year 1');
  const r = fromOrdinal(n);
  if (r.year > 9999) throw new RangeError('the result is after year 9999');
  return dayText(r.year, r.month, r.day);
}

/** Whole days from `from` to `to` (both 'YYYY-MM-DD'); negative when `to` is earlier. Malformed input throws `RangeError`. */
export function fareDaysBetween(from: string, to: string): number {
  const a = mustDay(from, 'from');
  const b = mustDay(to, 'to');
  return ordinalOf(b.year, b.month, b.day) - ordinalOf(a.year, a.month, a.day);
}

// ─── The search planner and the search key ───────────────────────────────────────────────────

/** The parts of one search that its key is made of. The id lists are comma-joined, ascending, with no spaces. */
export interface FareSearchParts {
  outboundDate: string;
  returnDate: string;
  adults: number;
  departureIds: string;
  arrivalIds: string;
}

/** The text `outbound|return|adults|departureIds|arrivalIds`, e.g. `2031-05-03|2031-05-10|2|ATL,JFK|HND,NRT`. */
export function fareSearchKey(parts: FareSearchParts): string {
  return `${parts.outboundDate}|${parts.returnDate}|${parts.adults}|${parts.departureIds}|${parts.arrivalIds}`;
}

export interface FarePlanInput {
  /** The database's CURRENT_DATE, 'YYYY-MM-DD'. */
  today: string;
  /**
   * The item's START text: 'YYYY-MM-DD' (an exact day) or 'YYYY-MM' (a month; a period over several months searches only
   * its first). 'YYYY' (a year) and null (undated) are accepted and give no search, never an error.
   */
  planDate: string | null;
  /** The watch's nights, a whole number 1 to `FARE_NIGHTS_MAX`. The item's end day is not used. */
  nights: number;
  /** How many members are on the item (a count of its members, not a join product); clamped to 1 to `FARE_MAX_ADULTS` for the search. */
  members: number;
  /** The household's home airports, any order, stored form. */
  homeAirports: readonly string[];
  /** The watch's destinations, any order, stored form. */
  destinations: readonly string[];
}

export interface FareSearch extends FareSearchParts {
  /** Whole days from today to the outbound day, 1 to `FARE_HORIZON_DAYS`. */
  daysToOutbound: number;
  searchKey: string;
}

export interface FarePlan {
  /** True when every home airport is also a destination, so no departure code is left and nothing can be searched. */
  overlap: boolean;
  /** The searches due to be considered, outbound ascending; empty when `overlap`, when there is no airport, or when no date is in range. */
  searches: FareSearch[];
}

/** A year-only date text, years 1900 to 2100 (the period years of a travel item). */
const YEAR_ONLY = /^(19[0-9]{2}|20[0-9]{2}|2100)$/;

function sortedDistinct(codes: readonly string[], what: string): string[] {
  for (const code of codes) {
    if (!isAirportCode(code)) throw new RangeError(`${what} holds a value that is not an airport code`);
  }
  return Array.from(new Set(codes)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * The searches a watch asks for today, the one definition the job, the page summary and the tests share.
 *
 * ONE request per watch and outbound day covers every destination and every home airport: the departure ids are the
 * home airports (ascending, distinct) minus any code that is also a destination, the arrival ids the destinations
 * (ascending, distinct), both comma-joined. An exact-day item searches that day; a month item searches the 7th, 14th and
 * 21st of its (start) month. A year item and an undated item (`planDate` 'YYYY' or null) give `{ overlap: false,
 * searches: [] }`: whether an item may be searched at all (not past, not went, not awaiting "Did you go?") is the
 * caller's rule, because it depends on flags this function is not given. The return day is the outbound day plus `nights`. Only an outbound day STRICTLY after `today` and
 * at most `FARE_HORIZON_DAYS` after it is kept: today itself, the past and a far future cost nothing and are not errors.
 * `adults` is the member count clamped to 1 to `FARE_MAX_ADULTS`.
 *
 * With no home airport or no destination there is nothing to search and `overlap` is false. A `today`, a `planDate`
 * that is neither a day, a month, a year nor null, `nights`, `members` or airport code that is malformed throws `RangeError`.
 */
export function planFareSearches(input: FarePlanInput): FarePlan {
  mustDay(input.today, 'today');
  // An undated item (null) and a year item ('YYYY', years 1900 to 2100) have no search: not an error, so one such item
  // never takes the whole daily run down. Any other text that is not a day or a month still throws.
  const undatable = input.planDate === null || (typeof input.planDate === 'string' && YEAR_ONLY.test(input.planDate));
  const plan = undatable ? null : parsePlanDate(input.planDate);
  if (!undatable && plan === null) throw new RangeError('planDate is not a plan date');
  if (!Number.isInteger(input.nights) || input.nights < 1 || input.nights > FARE_NIGHTS_MAX) {
    throw new RangeError('nights must be a whole number from 1 to 60');
  }
  if (!Number.isInteger(input.members)) throw new RangeError('members must be a whole number');
  const adults = Math.min(FARE_MAX_ADULTS, Math.max(1, input.members));
  const home = sortedDistinct(input.homeAirports, 'homeAirports');
  const destinations = sortedDistinct(input.destinations, 'destinations');
  if (plan === null) return { overlap: false, searches: [] };
  if (home.length === 0 || destinations.length === 0) return { overlap: false, searches: [] };
  const departures = home.filter((code) => !destinations.includes(code));
  if (departures.length === 0) return { overlap: true, searches: [] };
  const departureIds = departures.join(',');
  const arrivalIds = destinations.join(',');

  const candidates: string[] =
    plan.precision === 'day'
      ? [plan.start]
      : FARE_MONTH_DEPARTURE_DAYS.map((d) => dayText(plan.year, plan.month, d));

  const searches: FareSearch[] = [];
  for (const outboundDate of candidates) {
    const daysToOutbound = fareDaysBetween(input.today, outboundDate);
    if (daysToOutbound < 1 || daysToOutbound > FARE_HORIZON_DAYS) continue;
    const returnDate = fareAddDays(outboundDate, input.nights);
    const parts: FareSearchParts = { outboundDate, returnDate, adults, departureIds, arrivalIds };
    searches.push({ ...parts, daysToOutbound, searchKey: fareSearchKey(parts) });
  }
  return { overlap: false, searches };
}

// ─── Cadence and cap ─────────────────────────────────────────────────────────────────────────

/**
 * How many days must pass after a search's latest attempt before it is due again, by its days to outbound `d`: `d` 1 to
 * 14 every day (1), 15 to 60 every 3 days, 61 and beyond every 7 days; `null` for `d` of 0 or less (never due). A
 * non-integer `d` throws `RangeError`.
 */
export function fareCadenceDays(daysToOutbound: number): number | null {
  if (!Number.isInteger(daysToOutbound)) throw new RangeError('daysToOutbound must be a whole number');
  if (daysToOutbound < 1) return null;
  if (daysToOutbound <= 14) return 1;
  if (daysToOutbound <= 60) return 3;
  return 7;
}

/**
 * Whether a search is due. `daysSinceLastAttempt` is whole days from the latest attempt's `checked_on` (ANY status: a
 * failed attempt counts) to today, or `null` when there is no attempt yet. No attempt yet is due at every `d` of 1 or
 * more; `d` of 0 or less is never due. A non-integer argument throws `RangeError`.
 */
export function fareCheckDue(daysToOutbound: number, daysSinceLastAttempt: number | null): boolean {
  const band = fareCadenceDays(daysToOutbound);
  if (band === null) return false;
  if (daysSinceLastAttempt === null) return true;
  if (!Number.isInteger(daysSinceLastAttempt)) throw new RangeError('daysSinceLastAttempt must be a whole number');
  return daysSinceLastAttempt >= band;
}

/**
 * The honoured monthly cap from the configured text. Unset, empty, not made of digits only, or negative (a minus sign
 * is not a digit) gives `FARE_CAP_DEFAULT`; `0` is valid and pauses searching; a larger value is clamped to
 * `FARE_CAP_MAX`. The one definition, so the page and the job can never disagree about the cap.
 */
export function parseFareCap(raw: unknown): number {
  if (typeof raw !== 'string') return FARE_CAP_DEFAULT;
  const text = raw.trim();
  if (!/^[0-9]+$/.test(text)) return FARE_CAP_DEFAULT;
  if (text.length > 9) return FARE_CAP_MAX;
  return Math.min(FARE_CAP_MAX, Number(text));
}

// ─── The source's answer, parsed defensively ─────────────────────────────────────────────────

export interface FareParsedOk {
  status: 'ok';
  price: number;
  airlines: string | null;
  stops: number | null;
  /** The source's rating as received, trimmed, at most 20 characters; null when absent, not text, empty or longer. */
  priceLevel: string | null;
  typicalLow: number | null;
  typicalHigh: number | null;
}
export type FareParseResult =
  | FareParsedOk
  | { status: 'empty' }
  | { status: 'failed'; failure: 'api_error' | 'bad_body' };

function asRecord(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

/** A price only when a finite number that is a whole positive number not above `FARE_MAX_PRICE`; never rounded. */
function validPrice(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 1 && v <= FARE_MAX_PRICE;
}

/**
 * Source text with every U+0000 removed. Postgres TEXT refuses a NUL byte, so a stored string must never hold one; the
 * removal comes BEFORE the trim and the cut, so a string that is only NULs is empty afterwards and counts as absent.
 */
function withoutNul(text: string): string {
  return text.replace(/\u0000/g, '');
}

function airlinesOf(flights: unknown): string | null {
  if (!Array.isArray(flights)) return null;
  const names: string[] = [];
  for (const leg of flights) {
    const name = asRecord(leg)?.airline;
    if (typeof name !== 'string') continue;
    const cut = Array.from(withoutNul(name).trim()).slice(0, FARE_AIRLINE_CHARS_MAX).join('');
    if (cut === '' || names.includes(cut)) continue;
    names.push(cut);
    if (names.length === FARE_AIRLINES_MAX) break;
  }
  return names.length === 0 ? null : names.join(', ');
}

/** A stop count the database accepts (0 to 9, `fare_checks_stops_range`); anything else is unknown, never clamped. */
function stopCount(n: number): number | null {
  return Number.isSafeInteger(n) && n >= 0 && n <= 9 ? n : null;
}

function stopsOf(option: Record<string, unknown>): number | null {
  if (Array.isArray(option.layovers)) return stopCount(option.layovers.length);
  if (Array.isArray(option.flights)) return stopCount(Math.max(0, option.flights.length - 1));
  return null;
}

/**
 * Parses the body of a 200 answer from the fare source. Every field may be absent; nothing throws.
 *
 *   not a plain object (text, a list, null, a number)  → failed, `bad_body`
 *   an `error` that is text                            → failed, `api_error` (the text is never returned)
 *   no usable price in `best_flights` then `other_flights` (each read only when it is a list) → empty
 *   otherwise                                          → ok, with the LOWEST valid price; a tie keeps the first
 *
 * The cheapest option also gives `airlines` (its distinct airline names, at most three, each trimmed and cut to 40
 * characters, joined by a comma and a space) and `stops` (the number of its layovers, else its legs minus one, floored
 * at 0, else null). `price_insights` gives `priceLevel` and, only when `typical_price_range` is a two-element list of
 * valid prices in ascending order, `typicalLow` and `typicalHigh`.
 */
export function parseSerpResponse(body: unknown): FareParseResult {
  const root = asRecord(body);
  if (root === null) return { status: 'failed', failure: 'bad_body' };
  if (typeof root.error === 'string') return { status: 'failed', failure: 'api_error' };

  let best: Record<string, unknown> | null = null;
  let bestPrice = 0;
  for (const list of [root.best_flights, root.other_flights]) {
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      const option = asRecord(entry);
      if (option === null) continue;
      const price = option.price;
      if (!validPrice(price)) continue;
      if (best === null || price < bestPrice) {
        best = option;
        bestPrice = price;
      }
    }
  }
  if (best === null) return { status: 'empty' };

  const insights = asRecord(root.price_insights);
  let priceLevel: string | null = null;
  if (insights !== null && typeof insights.price_level === 'string') {
    const level = withoutNul(insights.price_level).trim();
    if (level !== '' && Array.from(level).length <= FARE_LEVEL_CHARS_MAX) priceLevel = level;
  }
  let typicalLow: number | null = null;
  let typicalHigh: number | null = null;
  const range = insights === null ? null : insights.typical_price_range;
  if (Array.isArray(range) && range.length === 2) {
    const [low, high] = range as unknown[];
    if (validPrice(low) && validPrice(high) && low <= high) {
      typicalLow = low;
      typicalHigh = high;
    }
  }
  return {
    status: 'ok',
    price: bestPrice,
    airlines: airlinesOf(best.flights),
    stops: stopsOf(best),
    priceLevel,
    typicalLow,
    typicalHigh,
  };
}

// ─── Deals ───────────────────────────────────────────────────────────────────────────────────

/** Whether the source's rating is the word `low`: trimmed, compared case-insensitively. Any other value, or a non-text value, is not low. */
export function fareIsLowLevel(level: unknown): boolean {
  return typeof level === 'string' && level.trim().toLowerCase() === 'low';
}

/** The facts of the check being judged. Only an `ok` check with a price can open or close anything. */
export interface FareDealCheck {
  searchKey: string;
  status: FareCheckStatus;
  price: number | null;
  priceLevel: string | null;
}

/** An earlier `ok` price of some search; only those of the judged check's own search key count. */
export interface FarePriorPrice {
  searchKey: string;
  price: number;
}

/** An open deal; only those of the judged check's own search key count. */
export interface FareOpenDeal {
  searchKey: string;
  kind: FareDealKind;
  price: number;
}

export interface FareDealKindsInput {
  check: FareDealCheck;
  /** Earlier `ok` checks of the watch (the judged check itself is NOT among them). */
  prior: readonly FarePriorPrice[];
  /** The watch's target price, or null for none. */
  targetPrice: number | null;
}

export interface FareDealInput extends FareDealKindsInput {
  openDeals: readonly FareOpenDeal[];
}

export interface FareDealDecision {
  /** Kinds whose open deal must be closed, in `FARE_DEAL_KINDS` order. Closing never alerts. */
  close: FareDealKind[];
  /** Deals to open at the check's price, in `FARE_DEAL_KINDS` order. Each is NEW and alerts; all alert as one push. */
  open: { kind: FareDealKind; price: number }[];
}

/**
 * Which of the three rules hold for a check, each on its own, in `FARE_DEAL_KINDS` order. Only an `ok` check with a
 * price decides anything; `empty` and `failed` hold none.
 *
 *   target       — a target exists and the price is STRICTLY below it (equal is not a deal).
 *   new_low      — an earlier `ok` price of the SAME search key exists and the price is strictly below the lowest of
 *                  them. The first ok check of a search key is never a new low; an equal price is not one.
 *   price_level  — the source's rating is the word `low` (`fareIsLowLevel`).
 */
export function fareDealKinds(input: FareDealKindsInput): FareDealKind[] {
  const { check, prior, targetPrice } = input;
  if (check.status !== 'ok' || check.price === null) return [];
  const price = check.price;
  const kinds: FareDealKind[] = [];
  if (targetPrice !== null && price < targetPrice) kinds.push('target');
  const earlier = prior.filter((p) => p.searchKey === check.searchKey).map((p) => p.price);
  if (earlier.length > 0 && price < Math.min(...earlier)) kinds.push('new_low');
  if (fareIsLowLevel(check.priceLevel)) kinds.push('price_level');
  return kinds;
}

/**
 * Opens and closes deals after one check. Per kind, among the open deals of the SAME search key (at most one is open per
 * kind, the database's rule):
 *
 *   rule holds, no open deal                  → open at this price (a new deal, alerts)
 *   rule holds, open deal, price strictly lower → close it and open at the lower price (alerts again)
 *   rule holds, open deal, price equal or higher → nothing (no repeat alert)
 *   rule does not hold, open deal:
 *       target       → closed (the price is no longer below the target)
 *       price_level  → closed (the rating is no longer low)
 *       new_low      → closed only when the price is strictly higher than the deal's price; kept otherwise
 *
 * A target or price_level deal therefore survives a higher price that still satisfies its rule; only `new_low` is
 * closed by a higher price alone. An `empty` or `failed` check decides nothing. Deals and earlier prices of another
 * search key never affect the result.
 */
export function decideFareDeals(input: FareDealInput): FareDealDecision {
  const decision: FareDealDecision = { close: [], open: [] };
  const { check } = input;
  if (check.status !== 'ok' || check.price === null) return decision;
  const price = check.price;
  const holding = fareDealKinds(input);
  for (const kind of FARE_DEAL_KINDS) {
    const existing = input.openDeals.find((d) => d.kind === kind && d.searchKey === check.searchKey);
    if (holding.includes(kind)) {
      if (existing === undefined) {
        decision.open.push({ kind, price });
      } else if (price < existing.price) {
        decision.close.push(kind);
        decision.open.push({ kind, price });
      }
    } else if (existing !== undefined) {
      if (kind !== 'new_low' || price > existing.price) decision.close.push(kind);
    }
  }
  return decision;
}

// ─── Display helpers ─────────────────────────────────────────────────────────────────────────

/**
 * A price as text: a dollar sign and the digits grouped in threes by commas, with no decimals and no locale machinery,
 * so the text cannot differ between machines. A value that is not a price (a decimal, zero, a negative, above
 * `FARE_MAX_PRICE`, not a number) throws `RangeError`: a price is never rounded into shape for display.
 */
export function formatFarePrice(price: number): string {
  if (!FarePriceSchema.safeParse(price).success) throw new RangeError('not a price');
  const digits = String(price);
  let grouped = '';
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) grouped += ',';
    grouped += digits.charAt(i);
  }
  return `$${grouped}`;
}

/**
 * The link out to the fare source's own page for one stored check: a Google Flights search whose text is built from the
 * stored airport codes and the two dates only. `departureIds` and `arrivalIds` are the comma-joined stored lists. The
 * key, any name and any other text are never in it. The source documents no link of its own, so this URL is built here
 * and only its string is pinned by tests. A malformed code list or date throws `RangeError`.
 */
export function fareSearchUrl(parts: {
  departureIds: string;
  arrivalIds: string;
  outboundDate: string;
  returnDate: string;
}): string {
  const codes = (text: string, what: string): string => {
    if (!AirportListTextSchema.safeParse(text).success) throw new RangeError(`${what} is not an airport list`);
    return text.split(',').join(' or ');
  };
  mustDay(parts.outboundDate, 'outboundDate');
  mustDay(parts.returnDate, 'returnDate');
  const text =
    `Flights from ${codes(parts.departureIds, 'departureIds')} to ${codes(parts.arrivalIds, 'arrivalIds')}` +
    ` on ${parts.outboundDate} through ${parts.returnDate}`;
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(text)}`;
}

const DEAL_PHRASES: Record<FareDealKind, string> = {
  target: 'below your target price',
  new_low: 'lowest price seen for this search',
  price_level: 'rated low for these dates',
};

/** The fixed phrase for a deal kind, lower case with no final stop, so it reads after a place and a price. */
export function fareDealPhrase(kind: FareDealKind): string {
  return DEAL_PHRASES[kind];
}
