// Travel (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md "Editing pattern", DQ2, DQ6, DQ7; TRF-E1 to TRF-E10) — the pure rules
// of the Flights section on /travel/<id>: what an Add sends, what one field's save sends, what an Undo re-sends, and when a
// tap sends nothing at all. No DOM, no request, no clock: the client part (`TripFlightsEdit`) calls these and sends what they
// return to the flights routes. The outcome shape is TR1w's `Outcome` (`inlineEdit.ts`): `save` with a body, `none` when
// nothing changed (no request, no refresh), `refused` with the sentence shown under the section.
//
// THE CONTRACT'S RULES, NOT A COPY OF THEM. Every body is parsed by the contract's own request schemas before it is sent
// (`TripFlightCreateRequestSchema`, `TripFlightPatchRequestSchema`), and the date is judged by the contract's one window
// predicate (`tripFlightDateProblem`), so the sentence a person sees before a request is the sentence the server would
// answer, and what is sent is already normalised (an airport typed `cdg` leaves as `CDG`, a number typed `412 a` as `412A`).
// The server stays authoritative: a refusal it answers anyway (a duplicate, the cap) is shown as it comes.
//
// ONE FIELD, ITS OWN KEYS (TR1w). A field's save carries only the keys that changed: a date edit sends `{ date }`, an airline
// edit that leaves the number alone sends `{ carrier }`. The airline and the number are one field on screen because they are
// set together or not at all (DQ6): from "none" to "UA 123" both keys go, and clearing both sends both nulls.
//
// UNDO, DETACH, THE CAP. Removing a typed flight leaves an Undo that re-POSTs its five fields (a new id); if an identical
// typed flight is already back on the item the Undo is refused with the duplicate sentence instead of doubling it. A newer
// removal replaces the older Undo (one live Undo per list). Detaching a linked flight has no Undo and no confirm: nothing is
// lost (the leg stays in Nights & Miles) and attaching again is one tap. At 40 flights Add is disabled with the cap sentence.
//
// DQ3: an item's period is an INPUT to the window check of a new or re-dated flight only. Nothing here lists, filters, edits
// or clears a flight because of the period, so a period edit leaves every flight where it was.

import {
  TRIP_FLIGHT_REFUSALS, TRIP_FLIGHTS_MAX, TripFlightCreateRequestSchema, TripFlightPatchRequestSchema, tripFlightDateProblem,
  tripFlightFieldsProblem, type TripFlight, type TripFlightCreateRequest, type TripFlightPatchRequest,
} from '@b8/contracts/tripFlights';
import type { TripPrecision } from '@b8/contracts/trips';
import type { Outcome } from './inlineEdit';

/** An item's period as the window check reads it; null for an undated item. */
export type FlightPeriod = { precision: TripPrecision; start: string; end: string } | null;

/** The item's period for the window check, from its detail: null when any of the three is missing (an undated item). */
export function flightPeriodOf(item: { precision: TripPrecision | null; start: string | null; end: string | null }): FlightPeriod {
  return item.precision === null || item.start === null || item.end === null ? null : { precision: item.precision, start: item.start, end: item.end };
}

/** What the Add form holds, as typed. */
export interface FlightDraft {
  date: string;
  origin: string;
  destination: string;
  carrier: string;
  flightNumber: string;
}

export const EMPTY_DRAFT: FlightDraft = { date: '', origin: '', destination: '', carrier: '', flightNumber: '' };

/** The fields a typed flight's row edits, each saved by itself. `flight` is the airline and number together. */
export type FlightField = 'date' | 'origin' | 'destination' | 'flight';

const NONE: Outcome<never> = { kind: 'none' };
const refused = (message: string): Outcome<never> => ({ kind: 'refused', message });

/**
 * An airport input as typed, upper-cased at once (the field shows what will be sent; the server is still the judge). Only the
 * case changes: nothing is dropped, so a wrong character is refused with the sentence rather than silently removed.
 */
export function upperAsTyped(text: string): string {
  return text.toUpperCase();
}

/** The first message of a failed parse, or null. */
function firstMessage(r: { success: boolean; error?: { issues: { message: string }[] } }): string | null {
  return r.success ? null : r.error?.issues[0]?.message ?? TRIP_FLIGHT_REFUSALS.airport;
}

/** The Add button's refusal: the cap sentence at 40 flights (the control is disabled), else null. */
export function addBlocked(count: number): string | null {
  return count >= TRIP_FLIGHTS_MAX ? TRIP_FLIGHT_REFUSALS.full : null;
}

/**
 * `POST /trips/[id]/flights` from the Add form: the normalised body, or the first fixed sentence (the cap, a blank or bad
 * airport, equal airports, half an airline and number, a bad day, a day outside the window) and no request.
 */
export function addFlight(draft: FlightDraft, period: FlightPeriod, count: number): Outcome<TripFlightCreateRequest> {
  const full = addBlocked(count);
  if (full !== null) return refused(full);
  const carrier = draft.carrier.trim() === '' ? null : draft.carrier;
  const flightNumber = draft.flightNumber.trim() === '' ? null : draft.flightNumber;
  const parsed = TripFlightCreateRequestSchema.safeParse({ date: draft.date, origin: draft.origin, destination: draft.destination, carrier, flightNumber });
  if (!parsed.success) return refused(firstMessage(parsed) as string);
  const window = tripFlightDateProblem(period, parsed.data.date);
  if (window !== null) return refused(window);
  return { kind: 'save', body: parsed.data };
}

/** The airline and number as the row shows them for editing: `['UA', '123']`, or two empty strings when none. */
export function flightCodeFields(f: Pick<TripFlight, 'carrier' | 'flightNumber'>): [string, string] {
  return [f.carrier ?? '', f.flightNumber ?? ''];
}

/**
 * One field's save of a typed flight (`PATCH /trips/[id]/flights/[flightId]`): only the changed keys, checked on the flight
 * as it would be after the save (the pair rule, the two airports differ) and, for a date, against the window. For `flight`,
 * `value` is `[carrier, number]` as typed; both blank clears both.
 */
export function fieldSave(
  stored: TripFlight,
  field: FlightField,
  value: string | readonly [string, string],
  period: FlightPeriod,
): Outcome<TripFlightPatchRequest> {
  const raw: Record<string, unknown> = {};
  if (field === 'flight') {
    const [c, n] = value as readonly [string, string];
    raw.carrier = c.trim() === '' ? null : c;
    raw.flightNumber = n.trim() === '' ? null : n;
  } else {
    raw[field] = value as string;
  }
  const parsed = TripFlightPatchRequestSchema.safeParse(raw);
  if (!parsed.success) return refused(firstMessage(parsed) as string);
  // Only what changed: an untouched field sends nothing, and the airline alone sends only `carrier`.
  const body: TripFlightPatchRequest = {};
  const p = parsed.data;
  if (p.date !== undefined && p.date !== stored.date) body.date = p.date;
  if (p.origin !== undefined && p.origin !== stored.origin) body.origin = p.origin;
  if (p.destination !== undefined && p.destination !== stored.destination) body.destination = p.destination;
  if (p.carrier !== undefined && p.carrier !== stored.carrier) body.carrier = p.carrier;
  if (p.flightNumber !== undefined && p.flightNumber !== stored.flightNumber) body.flightNumber = p.flightNumber;
  if (Object.keys(body).length === 0) return NONE;
  const merged = {
    origin: body.origin ?? stored.origin,
    destination: body.destination ?? stored.destination,
    carrier: body.carrier === undefined ? stored.carrier : body.carrier,
    flightNumber: body.flightNumber === undefined ? stored.flightNumber : body.flightNumber,
  };
  const problem = tripFlightFieldsProblem(merged);
  if (problem !== null) return refused(problem);
  if (body.date !== undefined) {
    const window = tripFlightDateProblem(period, body.date);
    if (window !== null) return refused(window);
  }
  return { kind: 'save', body };
}

/** The five fields of a typed flight, as its Undo re-POSTs them. */
export type RemovedFlight = Pick<TripFlight, 'date' | 'origin' | 'destination' | 'carrier' | 'flightNumber'>;

/**
 * What removing a flight leaves: an Undo holding a typed flight's five fields, or null for a linked flight (detach: no Undo,
 * no confirm). Never a confirmation of any kind.
 */
export function removalUndo(f: TripFlight): RemovedFlight | null {
  if (f.kind === 'linked') return null;
  return { date: f.date, origin: f.origin, destination: f.destination, carrier: f.carrier, flightNumber: f.flightNumber };
}

/** One live Undo per list: a newer removal replaces the older one (the older can no longer be undone). */
export function nextUndo(_current: RemovedFlight | null, newer: RemovedFlight | null): RemovedFlight | null {
  return newer;
}

/**
 * The Undo's request: the same five fields re-POSTed (the flight comes back with a new id). Refused with the duplicate sentence
 * when an identical typed flight is already on the item again, so the Undo never doubles it.
 */
export function undoFlight(removed: RemovedFlight, current: readonly TripFlight[]): Outcome<TripFlightCreateRequest> {
  const same = current.some((f) => f.kind === 'typed' && f.date === removed.date && f.origin === removed.origin
    && f.destination === removed.destination && f.carrier === removed.carrier && f.flightNumber === removed.flightNumber);
  if (same) return refused(TRIP_FLIGHT_REFUSALS.duplicate);
  return { kind: 'save', body: { ...removed } };
}

/**
 * The candidate list after an attach: the attached leg leaves it on success; on a refusal the list is left exactly as it was
 * and the server's sentence is shown.
 */
export function afterAttach<T extends { id: number }>(
  legs: readonly T[],
  segmentId: number,
  outcome: { ok: true } | { ok: false; message: string },
): { legs: readonly T[]; message: string | null } {
  if (!outcome.ok) return { legs, message: outcome.message };
  return { legs: legs.filter((l) => l.id !== segmentId), message: null };
}

/** The row's airline and number as shown: `UA 123`, or null when the flight names none (rendered as nothing). */
export function flightCodeLabel(f: Pick<TripFlight, 'carrier' | 'flightNumber'>): string | null {
  return f.carrier === null || f.flightNumber === null ? null : `${f.carrier} ${f.flightNumber}`;
}
