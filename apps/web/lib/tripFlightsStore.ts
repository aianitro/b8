// Travel (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md DQ1 to DQ8, DQ15, DQ16; CONTRACT.md) — the flights of a travel item:
// read, typed flights added, edited and removed, Nights & Miles legs attached and detached, and the legs an item may take.
// The one reader and writer of `trip_flights`; the routes under `app/api/v1/trips/[id]/flights/**` and the item page call it.
//
// TWO KINDS, ONE TABLE. A row is TYPED exactly when `segment_id IS NULL` (the migration's `trip_flights_kind_shape`; there is
// no kind column to disagree with). A LINKED row holds only the reference, so every read joins `loyalty_segments` and takes
// the leg's CURRENT date, airports, carrier and number (DQ5): a later mail that rewrites the leg shows at the next read,
// because nothing was copied. A leg in state `cancelled` is left out of the list and the cap count, but its row stays, so a
// re-booked leg returns and the leg still counts as attached for the one-item rule.
//
// WHAT LEAVES. Every statement names the seven columns a flight carries (`id, kind, date, origin, destination, carrier,
// flightNumber`) and nothing else of the leg: never its confirmation code, membership, program, award, state, source or
// evidence (DQ16). Each row is then parsed with the contract's STRICT schema, so a column added to a SELECT by mistake
// fails loudly here instead of reaching a response. The log lines carry counts and outcomes only.
//
// LOYALTY IS READ-ONLY HERE. `loyalty_segments` is only ever SELECTed; no statement of this file inserts, updates or deletes
// a `loyalty_*` row. Detaching deletes the attachment row, never the leg; deleting an item cascades to its attachment rows
// through `trip_flights.trip_id` and never reaches a leg (the foreign key to the leg has no ON DELETE action).
//
// NOT THE LEDGER. No statement reads `transactions` or anything derived from it, so gift masking does not apply. Who may see
// a flight is who may see its item: the routes call `callerOf` first, and the page reads flights only after `tripDetail`
// returned the item (DQ15).
//
// RULES THE DATABASE CANNOT STATE, under one lock. The date window (DQ2, DQ4) depends on the item's period, and the cap of
// 40 (DQ7) counts non-cancelled linked rows, whose state lives in another table, so neither is a CHECK. Every write
// therefore starts with `SELECT … FROM trips WHERE id = $1 FOR UPDATE`: two adds to one item queue behind each other and
// cannot both pass the count. What the database CAN state it does, and the store maps its refusals: the one-item-per-leg
// UNIQUE (`trip_flights_segment_id_key`, the race of two attaches of one leg to two items, which lock different rows) and the
// typed identity index (`trip_flights_typed_identity_key`, DQ7) both answer SQLSTATE 23505.
//
// DQ3: nothing here is called by an item's period edit, and no trigger exists, so changing an item's dates never edits,
// clears or removes a flight. A typed flight's date is checked against the window only when the date itself is written (a
// create, or a PATCH carrying `date`), so a flight stranded outside a later period keeps its other fields editable.

import type { PoolClient, QueryResult, QueryResultRow } from 'pg';
import db from '@/lib/db';
import { createLogger } from '@/lib/logger';
import type { TripFailure, TripResult } from '@/lib/tripsStore';
import type { TripPrecision } from '@b8/contracts/trips';
import {
  TRIP_FLIGHT_CANDIDATES_CAP, TRIP_FLIGHT_REFUSALS, TRIP_FLIGHTS_MAX, TripFlightCandidateSchema, TripFlightSchema, compareTripFlights,
  tripFlightDateProblem, tripFlightFieldsProblem, tripFlightWindow,
  type TripFlight, type TripFlightCandidate, type TripFlightCreateRequest, type TripFlightPatchRequest,
} from '@b8/contracts/tripFlights';

const log = createLogger('trip-flights');
const notFound = (): TripFailure => ({ ok: false, code: 'NOT_FOUND' });
/** A refusal with a fixed sentence; `undefined` gives the trips' generic "The request is not valid." */
const invalid = (message?: string): TripFailure => ({ ok: false, code: 'INVALID_INPUT', message });

/** Anything that runs a query: the pool or a transaction's client. */
type Queryable = { query<R extends QueryResultRow>(text: string, values?: unknown[]): Promise<QueryResult<R>> };

/** A refusal decided inside a transaction: thrown so the transaction rolls back, turned back into the answer by `settle`. */
class Refusal extends Error {
  constructor(readonly failure: TripFailure) {
    super(failure.code);
  }
}

async function inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** The constraint a unique violation names, or null for any other error. */
function uniqueViolation(err: unknown): string | null {
  const e = err as { code?: string; constraint?: string } | null;
  return e?.code === '23505' ? e.constraint ?? '' : null;
}

/** A transaction's outcome as a result: a `Refusal` is its failure; anything else propagates (a failed read is not "none"). */
async function settle<T>(work: Promise<TripResult<T>>, onUnique: (constraint: string) => TripFailure | null = () => null): Promise<TripResult<T>> {
  try {
    return await work;
  } catch (err) {
    if (err instanceof Refusal) return err.failure;
    const constraint = uniqueViolation(err);
    const mapped = constraint === null ? null : onUnique(constraint);
    if (mapped !== null) return mapped;
    throw err;
  }
}

// ─── Reading ───────────────────────────────────────────────────────────────────────────────────

/**
 * The seven columns of a flight, typed or linked, with the leg's CURRENT values for a linked one. `flight_date::text` because
 * node-pg turns a DATE into a JS Date, which this code never holds.
 */
const FLIGHT_COLUMNS = `f.id,
       CASE WHEN f.segment_id IS NULL THEN 'typed' ELSE 'linked' END AS kind,
       COALESCE(f.flight_date, s.flight_date)::text AS date,
       COALESCE(f.origin, s.origin) AS origin,
       COALESCE(f.destination, s.destination) AS destination,
       COALESCE(f.carrier, s.carrier) AS carrier,
       COALESCE(f.flight_number, s.flight_number) AS "flightNumber"`;

/** A typed row, or a linked row whose leg is not cancelled: what is listed, drawn and counted (DQ5). */
const LISTED = `(f.segment_id IS NULL OR s.state = 'booked')`;

export const FLIGHTS_SQL = `SELECT ${FLIGHT_COLUMNS}
  FROM trip_flights f
  LEFT JOIN loyalty_segments s ON s.id = f.segment_id
 WHERE f.trip_id = $1 AND ${LISTED}
 ORDER BY COALESCE(f.flight_date, s.flight_date), f.id`;

const ONE_FLIGHT_SQL = `SELECT ${FLIGHT_COLUMNS}
  FROM trip_flights f
  LEFT JOIN loyalty_segments s ON s.id = f.segment_id
 WHERE f.id = $1`;

const COUNT_SQL = `SELECT COUNT(*)::int AS n
  FROM trip_flights f
  LEFT JOIN loyalty_segments s ON s.id = f.segment_id
 WHERE f.trip_id = $1 AND ${LISTED}`;

/** A row parsed by the strict contract schema (a stray column or a malformed value throws: a server defect, never a leak). */
const flightOf = (row: unknown): TripFlight => TripFlightSchema.parse(row);

/** The flights of an item as the page and `GET` show them, in the one order; no item check (the caller has one). */
export async function listFlights(tripId: number, client: Queryable = db): Promise<TripFlight[]> {
  const { rows } = await client.query(FLIGHTS_SQL, [tripId]);
  return rows.map(flightOf).sort(compareTripFlights);
}

type Period = { precision: TripPrecision; start: string; end: string } | null;

/** The item's period (null when undated), or undefined when no such item exists; `lock` takes the row lock of every write. */
async function periodOf(client: Queryable, tripId: number, lock: boolean): Promise<Period | undefined> {
  const { rows } = await client.query<{ precision: TripPrecision | null; start: string | null; end: string | null }>(
    `SELECT precision, start_text AS start, end_text AS "end" FROM trips WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [tripId]);
  if (rows.length === 0) return undefined;
  const r = rows[0];
  return r.precision === null || r.start === null || r.end === null ? null : { precision: r.precision, start: r.start, end: r.end };
}

/** `GET /trips/[id]/flights`: the item's flights, or the one 404 when the item does not exist. */
export async function tripFlights(tripId: number): Promise<TripResult<TripFlight[]>> {
  if ((await periodOf(db, tripId, false)) === undefined) return notFound();
  return { ok: true, value: await listFlights(tripId) };
}

/**
 * The legs item `tripId` may take (DQ4): booked, attached to no item, flight date inside the typed window, date then leg id
 * ascending, at most 25. `NOT EXISTS`, not a join, so a leg is never listed twice. An undated item has none.
 */
const CANDIDATES_SQL = `SELECT s.id, 'linked' AS kind, s.flight_date::text AS date, s.origin, s.destination, s.carrier,
       s.flight_number AS "flightNumber"
  FROM loyalty_segments s
 WHERE s.state = 'booked'
   AND s.flight_date BETWEEN $1::date AND $2::date
   AND NOT EXISTS (SELECT 1 FROM trip_flights f WHERE f.segment_id = s.id)
 ORDER BY s.flight_date, s.id
 LIMIT ${TRIP_FLIGHT_CANDIDATES_CAP}`;

/** `GET /trips/[id]/flights/candidates`. */
export async function flightCandidates(tripId: number): Promise<TripResult<TripFlightCandidate[]>> {
  const period = await periodOf(db, tripId, false);
  if (period === undefined) return notFound();
  const window = tripFlightWindow(period);
  if (window === null) return { ok: true, value: [] };
  const { rows } = await db.query(CANDIDATES_SQL, [window.from, window.to]);
  return { ok: true, value: rows.map((r) => TripFlightCandidateSchema.parse(r)) };
}

// ─── Writing ───────────────────────────────────────────────────────────────────────────────────

/** Refuses the next flight when the item already holds 40 (typed plus non-cancelled linked), under the item's row lock. */
async function refuseWhenFull(client: Queryable, tripId: number): Promise<void> {
  const { rows } = await client.query<{ n: number }>(COUNT_SQL, [tripId]);
  if (rows[0].n >= TRIP_FLIGHTS_MAX) throw new Refusal(invalid(TRIP_FLIGHT_REFUSALS.full));
}

async function readBack(client: Queryable, id: number): Promise<TripFlight> {
  const { rows } = await client.query(ONE_FLIGHT_SQL, [id]);
  return flightOf(rows[0]);
}

/** The typed identity (DQ7) answered as its fixed sentence; the segment key as the one-item sentence (DQ1). */
function uniqueRefusal(constraint: string): TripFailure | null {
  if (constraint === 'trip_flights_typed_identity_key') return invalid(TRIP_FLIGHT_REFUSALS.duplicate);
  if (constraint === 'trip_flights_segment_id_key') return invalid(TRIP_FLIGHT_REFUSALS.legAttached);
  return null;
}

/** `POST /trips/[id]/flights`: a typed flight, already normalised by the contract; the window and the cap checked here. */
export async function addTypedFlight(tripId: number, body: TripFlightCreateRequest): Promise<TripResult<TripFlight>> {
  return settle(inTransaction(async (client): Promise<TripResult<TripFlight>> => {
    const period = await periodOf(client, tripId, true);
    if (period === undefined) return notFound();
    const dateProblem = tripFlightDateProblem(period, body.date);
    if (dateProblem !== null) return invalid(dateProblem);
    await refuseWhenFull(client, tripId);
    // ON CONFLICT names the partial expression index by inference (the index has no constraint name ON CONFLICT could use).
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO trip_flights (trip_id, flight_date, origin, destination, carrier, flight_number)
       VALUES ($1, $2::date, $3, $4, $5, $6)
       ON CONFLICT (trip_id, flight_date, origin, destination, (COALESCE(carrier, '')), (COALESCE(flight_number, '')))
         WHERE segment_id IS NULL DO NOTHING
       RETURNING id`,
      [tripId, body.date, body.origin, body.destination, body.carrier, body.flightNumber]);
    if (rows.length === 0) return invalid(TRIP_FLIGHT_REFUSALS.duplicate);
    log.info('trip flight added', { kind: 'typed' });
    return { ok: true, value: await readBack(client, rows[0].id) };
  }), uniqueRefusal);
}

/**
 * `PATCH /trips/[id]/flights/[flightId]`: a typed flight of THIS item, one or more keys; the cross-field rules on the merged
 * flight; the window only when the date is written (DQ3). A linked flight is refused (it is read live, never edited here).
 */
export async function patchTypedFlight(tripId: number, flightId: number, patch: TripFlightPatchRequest): Promise<TripResult<TripFlight>> {
  return settle(inTransaction(async (client): Promise<TripResult<TripFlight>> => {
    const period = await periodOf(client, tripId, true);
    if (period === undefined) return notFound();
    const found = await client.query<{ segmentId: number | null }>(
      'SELECT segment_id AS "segmentId" FROM trip_flights WHERE id = $1 AND trip_id = $2', [flightId, tripId]);
    if (found.rows.length === 0) return notFound();
    if (found.rows[0].segmentId !== null) return invalid();
    const stored = await readBack(client, flightId);
    const merged = {
      date: patch.date ?? stored.date,
      origin: patch.origin ?? stored.origin,
      destination: patch.destination ?? stored.destination,
      carrier: patch.carrier === undefined ? stored.carrier : patch.carrier,
      flightNumber: patch.flightNumber === undefined ? stored.flightNumber : patch.flightNumber,
    };
    const fieldsProblem = tripFlightFieldsProblem(merged);
    if (fieldsProblem !== null) return invalid(fieldsProblem);
    if (patch.date !== undefined) {
      const dateProblem = tripFlightDateProblem(period, merged.date);
      if (dateProblem !== null) return invalid(dateProblem);
    }
    await client.query(
      `UPDATE trip_flights SET flight_date = $3::date, origin = $4, destination = $5, carrier = $6, flight_number = $7
        WHERE id = $1 AND trip_id = $2 AND segment_id IS NULL`,
      [flightId, tripId, merged.date, merged.origin, merged.destination, merged.carrier, merged.flightNumber]);
    log.info('trip flight edited', { keys: Object.keys(patch).length });
    return { ok: true, value: await readBack(client, flightId) };
  }), uniqueRefusal);
}

/** `DELETE /trips/[id]/flights/[flightId]`: removes a typed flight or detaches a leg (the leg is never touched). */
export async function removeFlight(tripId: number, flightId: number): Promise<TripResult<{ id: number }>> {
  return settle(inTransaction(async (client): Promise<TripResult<{ id: number }>> => {
    if ((await periodOf(client, tripId, true)) === undefined) return notFound();
    const { rows } = await client.query<{ id: number; linked: boolean }>(
      'DELETE FROM trip_flights WHERE id = $1 AND trip_id = $2 RETURNING id, segment_id IS NOT NULL AS linked', [flightId, tripId]);
    if (rows.length === 0) return notFound();
    log.info(rows[0].linked ? 'trip flight detached' : 'trip flight removed', { count: 1 });
    return { ok: true, value: { id: rows[0].id } };
  }));
}

/**
 * `POST /trips/[id]/flights/attach`: a leg onto item `tripId`, accepting exactly what the candidates rule lists (DQ4): a dated
 * item, a booked leg attached to no item, its date inside the window, room under the cap. An unknown leg id is the one 404;
 * a cancelled leg is refused with the generic sentence (it is simply not attachable). The UNIQUE key settles a race.
 */
export async function attachLeg(tripId: number, segmentId: number): Promise<TripResult<TripFlight>> {
  return settle(inTransaction(async (client): Promise<TripResult<TripFlight>> => {
    const period = await periodOf(client, tripId, true);
    if (period === undefined) return notFound();
    if (period === null) return invalid(TRIP_FLIGHT_REFUSALS.undatedAttach);
    const leg = await client.query<{ state: string; date: string }>(
      'SELECT state, flight_date::text AS date FROM loyalty_segments WHERE id = $1', [segmentId]);
    if (leg.rows.length === 0) return notFound();
    const held = await client.query('SELECT 1 FROM trip_flights WHERE segment_id = $1', [segmentId]);
    if (held.rows.length > 0) return invalid(TRIP_FLIGHT_REFUSALS.legAttached);
    if (leg.rows[0].state !== 'booked') return invalid();
    if (tripFlightDateProblem(period, leg.rows[0].date) !== null) return invalid(TRIP_FLIGHT_REFUSALS.legOutsideWindow);
    await refuseWhenFull(client, tripId);
    const { rows } = await client.query<{ id: number }>(
      'INSERT INTO trip_flights (trip_id, segment_id) VALUES ($1, $2) RETURNING id', [tripId, segmentId]);
    log.info('trip flight added', { kind: 'linked' });
    return { ok: true, value: await readBack(client, rows[0].id) };
  }), uniqueRefusal);
}
