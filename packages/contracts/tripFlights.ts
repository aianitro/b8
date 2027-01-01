// Flights on a travel item (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md). An item lists its flights by date. A flight is either
// TYPED (a date, two airports and an optional airline + flight number, stored on the item) or LINKED (a Nights & Miles flight leg,
// a `loyalty_segments` row, attached to the item and read live from the leg, never copied). The Route on the item page draws the
// airports of every flight. The endpoints, stated once (all under /api/v1; the envelope is `apiResponseSchema(...)` from
// envelope.ts, and every schema named "...ResponseSchema" below is the schema of its `data`):
//
//   GET    /trips/[id]/flights                    —                           → TripFlightListResponseSchema       { flights }
//   POST   /trips/[id]/flights                    TripFlightCreateRequestSchema → TripFlightResponseSchema          { flight } (201, typed)
//   PATCH  /trips/[id]/flights/[flightId]         TripFlightPatchRequestSchema  → TripFlightResponseSchema          { flight } (typed only)
//   DELETE /trips/[id]/flights/[flightId]         —                           → TripFlightDeleteResponseSchema     { id } (typed: removes; linked: detaches)
//   POST   /trips/[id]/flights/attach             TripFlightAttachRequestSchema → TripFlightResponseSchema          { flight } (201, linked)
//   GET    /trips/[id]/flights/candidates         —                           → TripFlightCandidatesResponseSchema { legs }
//
// Error codes are the trips' existing `INVALID_INPUT` (400) and `NOT_FOUND` (404) only, besides the platform's 401 and 403
// `INSUFFICIENT_SCOPE`. No new code. A read-scope bearer token may call the two GETs; every write refuses it. A path id (item or
// flight) is validated by `TripFlightIdSchema`, and a malformed or unknown id, or a flight id of another item, is ONE identical 404.
//
// THE REFUSAL SENTENCES are fixed (`TRIP_FLIGHT_REFUSALS`) and echo no input: no airport, date, code, id or item name is ever
// repeated back, so a refusal can never carry data the caller did not already hold.
//
// ONE ID SPACE. A typed and a linked flight share the `id` of the `trip_flights` row, ascending by creation. PATCH and DELETE
// address that id. For a CANDIDATE the `id` is the loyalty leg's id (the value `attach` takes as `segmentId`), not a flight id.
//
// ONE ORDER. Every list, and the Route, order flights by `compareTripFlights`: date ascending, then id ascending.
//
// A LINKED FLIGHT IS READ LIVE. Its date, airports, carrier and number are the leg's current values. It is not editable here
// (PATCH refuses it); it can only be detached, which never touches the leg. A leg that became `cancelled` is not listed, drawn or
// counted, but its attachment is kept.
//
// NOTHING THAT IDENTIFIES A BOOKING OR A PERSON IS HERE. A flight carries exactly `id, kind, date, origin, destination, carrier,
// flightNumber`. No confirmation code (full or masked), membership, program, member, award, state, source, evidence, time,
// fare, seat or money exists in any schema of this file, and every object is STRICT, so a reused loyalty shape cannot leak one.
// No key is added to `TripDetail`, `TripSummary` or any trips or travel response: flights are read through their own route.
//
// NULL MEANS UNKNOWN. `carrier` and `flightNumber` are null together for a flight that names no airline ("not given", never an
// empty string, never "null" as text). A linked flight always has both.
//
// DATES are text and never pass through a JS Date. The window rule below uses integer arithmetic on the text only.
//
// Layering: `zod`, `./fares` (the airport rule, imported, NOT restated) and `./trips` (day rules and the item period shape). No
// `next/*`, no `pg`, no `lib/**`, no clock.

import { z } from 'zod';
import { FareAirportSchema, normalizeFareAirport } from './fares';
import { TripIdSchema, tripDaysInMonth, tripPeriodProblem, tripUnitProblem, type TripPrecision } from './trips';

// ─── Constants ───────────────────────────────────────────────────────────────────────────────

/** An item holds at most this many flights (typed plus non-cancelled linked); the next is `400 INVALID_INPUT`. */
export const TRIP_FLIGHTS_MAX = 40;
/** `GET /trips/[id]/flights/candidates` returns at most this many legs. */
export const TRIP_FLIGHT_CANDIDATES_CAP = 25;
/** A flight may lie this many days before the first day, and after the last day, of a dated item's period. */
export const TRIP_FLIGHT_WINDOW_DAYS = 3;

export const TRIP_FLIGHT_KINDS = ['typed', 'linked'] as const;
export const TripFlightKindSchema = z.enum(TRIP_FLIGHT_KINDS);
export type TripFlightKind = z.infer<typeof TripFlightKindSchema>;

/**
 * The fixed refusal sentences, one per rule. Exactly these ten; none interpolates input. The route answers `400 INVALID_INPUT`
 * with the sentence as the message.
 */
export const TRIP_FLIGHT_REFUSALS = {
  airport: 'An airport is three letters.',
  airportsDiffer: 'The two airports must differ.',
  day: 'Pick a day.',
  window: 'That date is more than 3 days outside the dates of this item.',
  carrierNumberPair: 'Add the airline and the flight number together, or neither.',
  duplicate: 'That flight is already on this item.',
  full: 'An item holds at most 40 flights.',
  legAttached: 'That flight is already on an item.',
  undatedAttach: 'Give this item dates to attach a flight.',
  legOutsideWindow: 'That flight is not near the dates of this item.',
} as const;

/**
 * Not in `TRIP_FLIGHT_REFUSALS`: the spec's frozen list has no sentence for a carrier or a number that has the wrong SHAPE, or for
 * a patch with no key. These two are the schema's own messages (they echo nothing); the route may pass them through.
 */
export const TRIP_FLIGHT_CARRIER_MESSAGE = 'An airline is two letters or digits.';
export const TRIP_FLIGHT_NUMBER_MESSAGE = 'A flight number is one to four digits and an optional letter.';
export const TRIP_FLIGHT_EMPTY_PATCH_MESSAGE = 'Nothing to change.';

// ─── Field rules ─────────────────────────────────────────────────────────────────────────────

// The carrier and number shapes are stated HERE ONCE (`loyalty.ts` keeps its own copies private), and a contract test ties them to
// the loyalty flight leg on a fixed table of cases. The airport rule is NOT stated here: it is `FareAirportSchema`.
const CARRIER_SHAPE = /^[A-Z0-9]{2}$/;
const NUMBER_SHAPE = /^[0-9]{1,4}[A-Z]?$/;

/** A request value that parses to `T` or is refused with ONE fixed message (a missing, null or wrongly typed value included). */
function fixed<T>(message: string, parse: (v: unknown) => T | null) {
  return z.unknown().transform((v, ctx) => {
    const out = parse(v);
    if (out === null) {
      ctx.addIssue({ code: 'custom', message });
      return z.NEVER;
    }
    return out;
  });
}

const PositiveIdSchema = z.number().int().positive().max(2147483647);

/** A path id (item or flight). The same rule as the trips' path id. */
export const TripFlightIdSchema = TripIdSchema;

/** A real calendar day 'YYYY-MM-DD' from 1900 to 2100 (the trips' day rule); no trimming, no month or year form. */
const isDay = (v: unknown): v is string => typeof v === 'string' && tripUnitProblem('day', v) === null;

/** An airport in a request: the shared rule (trim, upper-case, three letters A to Z); the stored form is the parsed value. */
const AirportRequestSchema = fixed(TRIP_FLIGHT_REFUSALS.airport, (v) => {
  const r = FareAirportSchema.safeParse(v);
  return r.success ? r.data : null;
});

const DayRequestSchema = fixed(TRIP_FLIGHT_REFUSALS.day, (v) => (isDay(v) ? v : null));

/** A carrier in a request: trimmed and upper-cased, then two characters A to Z or 0 to 9. */
const CarrierRequestSchema = fixed(TRIP_FLIGHT_CARRIER_MESSAGE, (v) => {
  if (typeof v !== 'string') return null;
  const t = v.trim().toUpperCase();
  return CARRIER_SHAPE.test(t) ? t : null;
});

/** A flight number in a request: ALL whitespace removed, upper-cased, then one to four digits and an optional letter. Leading zeros stay. */
const NumberRequestSchema = fixed(TRIP_FLIGHT_NUMBER_MESSAGE, (v) => {
  if (typeof v !== 'string') return null;
  const t = v.replace(/\s+/g, '').toUpperCase();
  return NUMBER_SHAPE.test(t) ? t : null;
});

/**
 * The cross-field rules of a flight's own fields, returned as the first fixed sentence or `null`: the two airports differ, and the
 * carrier and number are both set or both null. THE one function for a create body, a PATCH merged with the stored flight, and a
 * response, so the three cannot disagree. Pure.
 */
export function tripFlightFieldsProblem(f: {
  origin: string;
  destination: string;
  carrier: string | null;
  flightNumber: string | null;
}): string | null {
  if (f.origin === f.destination) return TRIP_FLIGHT_REFUSALS.airportsDiffer;
  if ((f.carrier === null) !== (f.flightNumber === null)) return TRIP_FLIGHT_REFUSALS.carrierNumberPair;
  return null;
}

// ─── The date window (integer arithmetic on text; no Date, no clock) ─────────────────────────

const pad = (n: number, width: number): string => String(n).padStart(width, '0');

/** The day before (`-1`) or after (`1`) a 'YYYY-MM-DD' text; leap years honoured; a year below 1900 or above 2100 is allowed here. */
function stepDay(day: string, delta: 1 | -1): string {
  let y = Number(day.slice(0, 4));
  let m = Number(day.slice(5, 7));
  let d = Number(day.slice(8, 10));
  if (delta === 1) {
    if (d < tripDaysInMonth(y, m)) {
      d += 1;
    } else {
      d = 1;
      if (m === 12) {
        m = 1;
        y += 1;
      } else {
        m += 1;
      }
    }
  } else if (d > 1) {
    d -= 1;
  } else {
    if (m === 1) {
      m = 12;
      y -= 1;
    } else {
      m -= 1;
    }
    d = tripDaysInMonth(y, m);
  }
  return `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}`;
}

function shiftDays(day: string, n: number): string {
  let out = day;
  for (let i = 0; i < Math.abs(n); i += 1) out = stepDay(out, n < 0 ? -1 : 1);
  return out;
}

const FLIGHT_DAY_MIN = '1900-01-01';
const FLIGHT_DAY_MAX = '2100-12-31';

/**
 * The first and last day of a dated item's period, widened by `TRIP_FLIGHT_WINDOW_DAYS` each way and clamped into 1900-01-01 to
 * 2100-12-31 (both inclusive), or `null` when the item is undated or its period is not valid. The first day of the start unit and
 * the last day of the end unit are expanded here because `trips.ts` keeps its own expansion private; the window is a SUPERSET of
 * `tripPlaceDateProblem`'s range, and a contract test ties the two on a fixed table of periods.
 */
export function tripFlightWindow(
  period: { precision: TripPrecision; start: string; end: string } | null,
): { from: string; to: string } | null {
  if (period === null || tripPeriodProblem(period.precision, period.start, period.end) !== null) return null;
  const first =
    period.precision === 'day' ? period.start : period.precision === 'month' ? `${period.start}-01` : `${period.start}-01-01`;
  const last =
    period.precision === 'day'
      ? period.end
      : period.precision === 'year'
        ? `${period.end}-12-31`
        : `${period.end}-${pad(tripDaysInMonth(Number(period.end.slice(0, 4)), Number(period.end.slice(5, 7))), 2)}`;
  const from = shiftDays(first, -TRIP_FLIGHT_WINDOW_DAYS);
  const to = shiftDays(last, TRIP_FLIGHT_WINDOW_DAYS);
  return { from: from < FLIGHT_DAY_MIN ? FLIGHT_DAY_MIN : from, to: to > FLIGHT_DAY_MAX ? FLIGHT_DAY_MAX : to };
}

/**
 * Why `date` may not be the date of a typed flight (or of an attached leg) on an item with `period`, or `null` when it may. A
 * fixed sentence: `day` when it is not a real day from 1900 to 2100; `window` when the item is dated and the day lies outside the
 * window (an invalid period counts as outside). An UNDATED item (`period` null) accepts any real day. THE one predicate for the
 * typed-flight route, the attach route's leg check and the client, so none can disagree. Pure.
 */
export function tripFlightDateProblem(
  period: { precision: TripPrecision; start: string; end: string } | null,
  date: string,
): string | null {
  if (!isDay(date)) return TRIP_FLIGHT_REFUSALS.day;
  if (period === null) return null;
  const w = tripFlightWindow(period);
  if (w === null || date < w.from || date > w.to) return TRIP_FLIGHT_REFUSALS.window;
  return null;
}

/** The one order of flights: date ascending, then id ascending. Used by the list, the candidates' siblings and the Route. */
export function compareTripFlights(a: { date: string; id: number }, b: { date: string; id: number }): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  return a.id === b.id ? 0 : a.id < b.id ? -1 : 1;
}

// ─── Requests ────────────────────────────────────────────────────────────────────────────────

/**
 * `POST /trips/[id]/flights` (typed). `carrier` and `flightNumber` are optional and default to null; the parsed output always has
 * both keys. Strict: any other key (a member, a price, a code, a time) is refused. Whether the date lies in the item's window is
 * the route's rule (`tripFlightDateProblem`), because only the route knows the item.
 */
export const TripFlightCreateRequestSchema = z
  .strictObject({
    date: DayRequestSchema,
    origin: AirportRequestSchema,
    destination: AirportRequestSchema,
    carrier: CarrierRequestSchema.nullable().default(null),
    flightNumber: NumberRequestSchema.nullable().default(null),
  })
  .superRefine((v, ctx) => {
    const problem = tripFlightFieldsProblem(v);
    if (problem !== null) ctx.addIssue({ code: 'custom', message: problem });
  });
export type TripFlightCreateRequest = z.infer<typeof TripFlightCreateRequestSchema>;

/**
 * `PATCH /trips/[id]/flights/[flightId]` (typed only): at least one key, each optional. `carrier` and `flightNumber` may be null
 * (clear). The cross-field rules and the window are checked by the route on the MERGED result with the stored flight
 * (`tripFlightFieldsProblem`, `tripFlightDateProblem`), because a patch that carries only one key cannot know the others.
 */
export const TripFlightPatchRequestSchema = z
  .strictObject({
    date: DayRequestSchema.optional(),
    origin: AirportRequestSchema.optional(),
    destination: AirportRequestSchema.optional(),
    carrier: CarrierRequestSchema.nullable().optional(),
    flightNumber: NumberRequestSchema.nullable().optional(),
  })
  .superRefine((v, ctx) => {
    if (!Object.values(v).some((x) => x !== undefined)) {
      ctx.addIssue({ code: 'custom', message: TRIP_FLIGHT_EMPTY_PATCH_MESSAGE });
    }
  });
export type TripFlightPatchRequest = z.infer<typeof TripFlightPatchRequestSchema>;

/** `POST /trips/[id]/flights/attach`: the id of the loyalty leg (a candidate's `id`). Nothing else may be sent. */
export const TripFlightAttachRequestSchema = z.strictObject({ segmentId: PositiveIdSchema });
export type TripFlightAttachRequest = z.infer<typeof TripFlightAttachRequestSchema>;

// ─── Responses ───────────────────────────────────────────────────────────────────────────────

// Payload forms: the stored shape only, no normalising (a payload that is not already normalised is a server defect).
const StoredAirportSchema = z.string().refine((s) => normalizeFareAirport(s) === s, 'expected a stored airport code');
const StoredDaySchema = z.string().refine((s) => tripUnitProblem('day', s) === null, 'must be YYYY-MM-DD');
const StoredCarrierSchema = z.string().regex(CARRIER_SHAPE, 'expected a stored carrier');
const StoredNumberSchema = z.string().regex(NUMBER_SHAPE, 'expected a stored flight number');

/**
 * A flight as every payload shows it: typed or linked, the same seven keys. `carrier` and `flightNumber` are null together (a typed
 * flight may name no airline) and never null on a linked flight. Strict: a linked flight with a confirmation code, membership,
 * program, award, state or source is refused, which is the leak guard for anything that reuses a loyalty shape.
 */
export const TripFlightSchema = z
  .strictObject({
    id: PositiveIdSchema,
    kind: TripFlightKindSchema,
    date: StoredDaySchema,
    origin: StoredAirportSchema,
    destination: StoredAirportSchema,
    carrier: StoredCarrierSchema.nullable(),
    flightNumber: StoredNumberSchema.nullable(),
  })
  .superRefine((v, ctx) => {
    const problem = tripFlightFieldsProblem(v);
    if (problem !== null) ctx.addIssue({ code: 'custom', message: problem });
    if (v.kind === 'linked' && v.carrier === null) {
      ctx.addIssue({ code: 'custom', path: ['carrier'], message: 'a linked flight always has its airline and number' });
    }
  });
export type TripFlight = z.infer<typeof TripFlightSchema>;

/**
 * One attachable leg. Exactly the keys of a linked flight and no others; `id` is the LEG's id (the `segmentId` `attach` takes), and
 * `kind` is always 'linked'. Never a confirmation code, even masked.
 */
export const TripFlightCandidateSchema = z
  .strictObject({
    id: PositiveIdSchema,
    kind: z.literal('linked'),
    date: StoredDaySchema,
    origin: StoredAirportSchema,
    destination: StoredAirportSchema,
    carrier: StoredCarrierSchema,
    flightNumber: StoredNumberSchema,
  })
  .superRefine((v, ctx) => {
    if (v.origin === v.destination) {
      ctx.addIssue({ code: 'custom', path: ['destination'], message: TRIP_FLIGHT_REFUSALS.airportsDiffer });
    }
  });
export type TripFlightCandidate = z.infer<typeof TripFlightCandidateSchema>;

/** `GET /trips/[id]/flights`: in `compareTripFlights` order; cancelled legs are not included. */
export const TripFlightListResponseSchema = z.strictObject({
  flights: z.array(TripFlightSchema).max(TRIP_FLIGHTS_MAX),
});
export type TripFlightListResponse = z.infer<typeof TripFlightListResponseSchema>;

/** `POST` (typed or attach, 201) and `PATCH`. */
export const TripFlightResponseSchema = z.strictObject({ flight: TripFlightSchema });
export type TripFlightResponse = z.infer<typeof TripFlightResponseSchema>;

/** `DELETE`: the id that was removed (typed) or detached (linked). */
export const TripFlightDeleteResponseSchema = z.strictObject({ id: PositiveIdSchema });
export type TripFlightDeleteResponse = z.infer<typeof TripFlightDeleteResponseSchema>;

/** `GET /trips/[id]/flights/candidates`: date ascending then leg id ascending, at most `TRIP_FLIGHT_CANDIDATES_CAP`; empty for an undated item. */
export const TripFlightCandidatesResponseSchema = z.strictObject({
  legs: z.array(TripFlightCandidateSchema).max(TRIP_FLIGHT_CANDIDATES_CAP),
});
export type TripFlightCandidatesResponse = z.infer<typeof TripFlightCandidatesResponseSchema>;
