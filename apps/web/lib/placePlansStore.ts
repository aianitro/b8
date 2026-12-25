// Place plans (PL2) — the store: every read and write of `place_plans` and `place_plan_members`, and
// the one write mark-visited makes to PL1's `place_visits`. The page and the three route handlers come
// through here and nowhere else. No ledger or loyalty table is read or written (SPEC.md Non-goals;
// acceptance #21 greps for it), and `household_members` is only read, to check member ids. Since PL2b
// `trips` is read too, five of its columns and no others (id, name, precision, start_text, end_text):
// the trip's name for a linked plan, and its period for the ended rule and the two pickers.
//
// ─── "TODAY" IS POSTGRES'S CALENDAR (SPEC.md P4, P6) ──────────────────────────────────────────
//
// Every past-or-not decision takes `today` as the database's CURRENT_DATE, read as a 'YYYY-MM-DD'
// string inside the same transaction as the write it guards, and hands it to the contract's pure
// `planDateProblem` and `planIsPast`. No JS clock is read here, so the page, the routes and the tests
// agree on one calendar, the one PL1 uses for its year ceiling.
//
// ─── THE CATALOG DECIDES WHAT IS LISTED (P13) ──────────────────────────────────────────────────
//
// A plan names its place by (kind, code) text with no foreign key, exactly as a visit does, so a later
// catalog may drop a code (an orphan). The read filters by catalog membership in SQL, with the three
// catalogs as parameters, so an orphan is never listed (and so never pinned). It can still be deleted by
// id; mark-visited refuses it with 400 and leaves it in place.
//
// ─── ORDER (P11) ───────────────────────────────────────────────────────────────────────────────
//
// The ORDER BY is the contract's `comparePlans` written in SQL: the stored first day, then a day plan
// before a month plan, then kind (country, state, park), then code in byte order (COLLATE "C", so the
// database's locale cannot reorder `DC` and `De`), then the typed name (PL2a SPEC.md Q5: a catalog plan,
// whose name is NULL, before any named plan; named plans by COLLATE "C", which on a UTF-8 database is
// byte order and so Unicode code point order, the order the contract's comparator writes out), then id.
// Member ids inside a plan are aggregated in id order. Nothing depends on the order rows were inserted
// in. PL2-I10 and PL2a-I6 assert the two orders agree.
//
// ─── ONE PLAN, ONE TRANSACTION ─────────────────────────────────────────────────────────────────
//
// A create or an edit writes the plan row and its member rows in one transaction, so a member id that
// does not exist leaves nothing behind (PL2-I7). The unique key decides a duplicate in the database, so
// two concurrent identical creates cannot both succeed: the second waits on the first's index entry and
// then finds the conflict.
//
// THE KEY IS AN EXPRESSION INDEX SINCE PL2a (migrations/1794300000000_place_plan_names.sql): place, date,
// precision and COALESCE(lower(place_name), ''), still named place_plans_place_date_key. An index is not a
// constraint, so the insert names it by INFERENCE, listing exactly the index's columns and expression
// (ON CONFLICT ON CONSTRAINT would fail on every create with "constraint does not exist"). The
// expression must be written as the index writes it or Postgres finds no matching index and refuses
// the statement; PL2a-I4 would fail on every create if the two drifted. A catalog plan's name key is ''
// so two catalog plans still collide; a typed name arrives already normalised by the contract, so only
// case is left for lower() to fold. An UPDATE that hits another plan's key raises 23505, which
// `writing` maps to the same sentence; an UPDATE of a plan's own name to another case of itself does
// not conflict, because a row never conflicts with its own index entry (SPEC.md Q8). An edit replaces the member set by delete
// then insert; the memberless-plan rule is a DEFERRED constraint trigger (SPEC.md A1), so the plan
// survives the moment in between and is only removed when it is still memberless at commit.
//
// ─── MARK VISITED IS ONE WRITE STATEMENT (P7) ──────────────────────────────────────────────────
//
// The plan row is locked first (FOR UPDATE), so a second, concurrent call waits and then finds the plan
// gone: it answers `marked: false` and writes nothing. Past and catalog are checked on the locked row
// with the contract's functions. Then ONE statement upserts a visit per member and deletes the plan:
// the visit is for the plan's (kind, code), which for a free-form plan is its PARENT country or state
// (PL2a D2); the typed name is read by nothing here and goes with the plan row.
// a crash can never leave the visits without the plan removed, or the reverse. The upsert keeps an
// existing non-null first year (even one later than the plan's) and fills a null or missing one with
// the plan's year, which is `yearForMarkedVisit` in SQL; PL2-I13 checks the two agree.
//
// ─── THE TRIP LINK (PL2b, SPEC.md Q1 to Q9) ────────────────────────────────────────────────────
//
// `place_plans.trip_id` names at most one trip. Every read LEFT JOINs `trips` once, on its primary key,
// so a plan has at most one trip row: an unlinked plan is never dropped and the member aggregate is
// never multiplied (PL2b-I12). The name is joined, never stored, so a renamed trip shows its new name
// on the next read. An unlinked plan gets NO `trip` key, exactly as a catalog plan gets no `name`.
//
// A write that names a trip checks it inside the write's own transaction, against the database's
// today: it must exist, and it must not have ENDED (its last day, `tripPeriodBounds(...).end`, strictly
// before today, the contract's `tripHasEnded`, which is the /trips "past" rule). The trip row is read
// FOR KEY SHARE, so a concurrent trip delete waits for this write and then clears the link through the
// foreign key's SET NULL, instead of slipping between the check and the write. Should a trip vanish
// anyway (the check skipped, a stored value), the foreign key raises 23503, and it is told apart from
// the member foreign key by the violated constraint's NAME, never by the code alone (Q3).
//
// LOCK ORDER: THE TRIP BEFORE THE PLAN (G3 return 1, REVIEW-1 N1). A trip DELETE locks the trip row
// first and then, through ON DELETE SET NULL, updates every plan that holds it. A write that locked the
// plan FOR UPDATE and only then took the trip FOR KEY SHARE formed a cycle with it whenever the plan
// already held that trip (a re-link from a stale trip page, racing the delete): each waited on the
// other and Postgres aborted one with 40P01, a 500 on either route. So every write that names a trip
// takes the trip row FOR KEY SHARE BEFORE it locks the plan, the delete's own order: the delete then
// finishes first (the link finds the trip gone and refuses with the "does not exist" sentence) or waits
// for the link to commit and clears it. The lock is taken before any decision and the refusals keep
// their order (absent plan, then orphan or past, then the trip), so taking it first changes no answer.
// An unlink names no trip and takes no trip lock. A create has no plan row to lock before its insert.
//
// THE EDIT EXEMPTION (Q7). A POST or PUT whose `tripId` equals the plan's STORED trip is not judged
// ended, so a plan whose trip has since ended can still have its date or members edited without losing
// the link. The link route (`setPlanTrip`) has no such exemption: it never needs to resend a trip.
// A PUT without `tripId` writes NULL, as a PUT without `name` clears the name (Q2).

import db from './db';
import { PLACE_COUNTRIES, PLACE_PARKS, PLACE_STATES } from '@b8/contracts/placesCatalog';
import { isPlaceInCatalog, type PlaceKind, type PlaceVisit } from '@b8/contracts/places';
import {
  PLAN_TRIP_OPTIONS_CAP, orderPlansForTrip, orderTripOptions, parsePlanDate, planDateProblem, planIsPast, tripHasEnded,
  tripPeriodBounds,
  type PlacePlan, type PlanCreateResponse, type PlanDeleteResponse, type PlansResponse, type PlanTripOption,
  type PlanVisitedResponse, type PlanWriteRequest, type TripPeriodPrecision, type TripPlaces,
} from '@b8/contracts/placePlans';
import { periodLabel } from './domain/trips';
import type { PlaceResult } from './placesStore';

/** Anything that runs a query: the pool, or one client inside a transaction. */
type Queryable = { query: typeof db.query };

/** The one sentence a duplicate plan answers (P2). */
export const DUPLICATE_PLAN_MESSAGE = 'That place is already planned for that date. Edit that plan instead.';

/** A `tripId` that names no trip, in a body or deleted mid-request (PL2b Q3). Echoes nothing. */
export const TRIP_MISSING_MESSAGE = 'tripId: that trip does not exist.';
/** A `tripId` naming a trip whose last day is before today (PL2b Q3, Q4). */
export const TRIP_ENDED_MESSAGE = 'tripId: that trip has ended.';
/** The link route on a plan whose date has passed (PL2b Q5). */
export const PLAN_PAST_LINK_MESSAGE = "That plan's date has passed. Mark it visited or remove it instead.";
/** PL2's sentence for a plan whose place left the catalog, shared by mark visited and the link route. */
export const PLAN_ORPHAN_MESSAGE = 'That place is no longer in the list. Remove the plan instead.';
/** The member sentence, kept apart from the trip one (Q3). */
const MEMBERS_MISSING_MESSAGE = 'memberIds: every member must exist.';
/** The foreign key whose violation means the trip went, not a member (migrations/1794400000000_place_plan_trip.sql). */
const TRIP_FKEY = 'place_plans_trip_id_fkey';

const notFound = (): PlaceResult<never> => ({ ok: false, code: 'NOT_FOUND' });
const invalid = (message: string): PlaceResult<never> => ({ ok: false, code: 'INVALID_INPUT', message });

/** The three catalogs' codes, as the first three parameters of the filtered read. */
const CATALOG_PARAMS: [string[], string[], string[]] = [
  PLACE_COUNTRIES.map((c) => c.code),
  PLACE_STATES.map((s) => s.code),
  PLACE_PARKS.map((p) => p.code),
];

/** Rows of `place_plans` aliased `p` whose code is in its kind's catalog ($1, $2, $3). */
const IN_CATALOG = `((p.place_kind = 'country' AND p.place_code = ANY($1::text[]))
                  OR (p.place_kind = 'state' AND p.place_code = ANY($2::text[]))
                  OR (p.place_kind = 'park' AND p.place_code = ANY($3::text[])))`;

/** A plan's wire date: 'YYYY-MM' for a month plan (stored as its first day), 'YYYY-MM-DD' for a day. */
const WIRE_DATE = `CASE p.plan_precision WHEN 'month' THEN to_char(p.plan_date, 'YYYY-MM') ELSE to_char(p.plan_date, 'YYYY-MM-DD') END`;

/**
 * The plan columns every read selects, members aggregated in id order. Plans with no member row drop out.
 * The trip is a LEFT JOIN on its primary key (at most one row per plan, so the member aggregate is not
 * multiplied and an unlinked plan stays); every read groups by `PLAN_GROUP` so the joined name is allowed.
 */
const PLAN_SELECT = `SELECT p.id, p.place_kind, p.place_code, p.place_name, ${WIRE_DATE} AS date,
                            array_agg(pm.member_id ORDER BY pm.member_id) AS member_ids,
                            t.id AS trip_id, t.name AS trip_name
                       FROM place_plans p
                       JOIN place_plan_members pm ON pm.plan_id = p.id
                       LEFT JOIN trips t ON t.id = p.trip_id`;

/** `trips.id` is that table's primary key, so grouping by it makes `t.name` a grouped column. */
const PLAN_GROUP = 'GROUP BY p.id, t.id';

/** `comparePlans` in SQL (see the header). */
const PLAN_ORDER = `ORDER BY p.plan_date, (p.plan_precision = 'month'),
                             array_position(ARRAY['country', 'state', 'park']::text[], p.place_kind),
                             p.place_code COLLATE "C", (p.place_name IS NOT NULL), p.place_name COLLATE "C", p.id`;

/** The unique index's columns and expression, for ON CONFLICT inference (see the header). */
const PLAN_KEY = `(place_kind, place_code, plan_date, plan_precision, (COALESCE(lower(place_name), '')))`;

const TODAY = `SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD') AS today`;

interface PlanRow {
  id: number; place_kind: PlaceKind; place_code: string; place_name: string | null; date: string; member_ids: number[];
  trip_id: number | null; trip_name: string | null;
}

/**
 * A row as the wire plan. A catalog plan (NULL name) gets NO `name` key at all, not `name: null` and not
 * `name: undefined`, so its JSON is byte-identical to PL2's (SPEC.md Q2; PL2a-I1 and I14 read the raw text).
 * An unlinked plan gets no `trip` key either, for the same reason (PL2b Q2); a linked one carries the
 * trip's id and its current name, last, after the PL2 keys.
 */
const planOf = (r: PlanRow): PlacePlan => {
  const base: PlacePlan = r.place_name === null
    ? { id: r.id, kind: r.place_kind, code: r.place_code, date: r.date, memberIds: r.member_ids.map(Number) }
    : { id: r.id, kind: r.place_kind, code: r.place_code, name: r.place_name, date: r.date, memberIds: r.member_ids.map(Number) };
  return r.trip_id === null || r.trip_name === null ? base : { ...base, trip: { id: Number(r.trip_id), name: r.trip_name } };
};

/** A refusal carried out of a transaction so the wrapper rolls back and the route still answers 400. */
class Refusal extends Error {
  constructor(readonly result: PlaceResult<never>) { super('refused'); }
}

async function inTransaction<T>(begin: string, work: (q: Queryable) => Promise<T>): Promise<T> {
  const client = await db.connect();
  try {
    await client.query(begin);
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

/**
 * The 400 a database error on a plan write answers, or `null` for one that is not a refusal (it then
 * throws, a 500). 23505: the (kind, code, date, precision, name) key, decided by the database (P2).
 * 23503: a member or (PL2b) the trip deleted between the check and the write, told apart by the violated
 * constraint's NAME (Q3), never by the code alone; the whole request writes nothing either way. Exported
 * so PL2b-I15 can hand it the real errors Postgres raises for each foreign key: the trip check holds the
 * trip row FOR KEY SHARE, so a race through the routes never reaches the trip branch.
 */
export function writeFailure(err: unknown): PlaceResult<never> | null {
  const code = typeof err === 'object' && err !== null && 'code' in err ? (err as { code: unknown }).code : undefined;
  if (code === '23505') return invalid(DUPLICATE_PLAN_MESSAGE);
  if (code === '23503') {
    const constraint = (err as { constraint?: unknown }).constraint;
    return invalid(constraint === TRIP_FKEY ? TRIP_MISSING_MESSAGE : MEMBERS_MISSING_MESSAGE);
  }
  return null;
}

/** Runs a write; a `Refusal`, a duplicate key, a vanished member or trip becomes its 400, anything else throws. */
async function writing<T>(work: (q: Queryable) => Promise<T>): Promise<PlaceResult<T>> {
  try {
    return { ok: true, value: await inTransaction('BEGIN', work) };
  } catch (err) {
    if (err instanceof Refusal) return err.result;
    const refusal = writeFailure(err);
    if (refusal) return refusal;
    throw err;
  }
}

async function todayOf(q: Queryable): Promise<string> {
  return (await q.query<{ today: string }>(TODAY)).rows[0].today;
}

async function planById(q: Queryable, id: number): Promise<PlacePlan | null> {
  const r = await q.query<PlanRow>(`${PLAN_SELECT} WHERE p.id = $1 ${PLAN_GROUP}`, [id]);
  return r.rows[0] ? planOf(r.rows[0]) : null;
}

/** Inserts the member rows of a plan; every id must name an existing member, or the request is refused. */
async function insertMembers(q: Queryable, planId: number, memberIds: readonly number[]): Promise<void> {
  const r = await q.query(
    `INSERT INTO place_plan_members (plan_id, member_id)
     SELECT $1, m.id FROM household_members m WHERE m.id = ANY($2::int[])`, [planId, memberIds]);
  if (r.rowCount !== memberIds.length) throw new Refusal(invalid(MEMBERS_MISSING_MESSAGE));
}

/**
 * A `trips` row as this file reads it. Since TV1a (plan/tasks/TV1-travel-unify/SPEC.md amendment A2, B4) the three period
 * columns are NULL together for an undated travel item; `DatedTripRow` is the same row once that case is ruled out.
 */
interface TripPeriodRow { id: number; name: string; precision: TripPeriodPrecision | null; start_text: string | null; end_text: string | null }
type DatedTripRow = TripPeriodRow & { precision: TripPeriodPrecision; start_text: string; end_text: string };

/**
 * Whether the trip has a period. AN UNDATED ITEM COUNTS AS ENDED HERE (TV1a A2, B4): it is Past by the travel rule, it has
 * no day a plan's date could overlap, and the contract's `tripPeriodBounds` cannot expand it. So the plan form never offers
 * it, a link to it is the "has ended" 400, and the trip page's Places section offers nothing to add.
 */
const isDated = (t: TripPeriodRow): t is DatedTripRow => t.precision !== null && t.start_text !== null && t.end_text !== null;

/** A trip's first and last day and its label, from the three period columns (the contract's rule). */
const optionOf = (t: DatedTripRow): PlanTripOption => {
  const bounds = tripPeriodBounds(t.precision, t.start_text, t.end_text);
  return { id: Number(t.id), name: t.name, periodLabel: periodLabel(t.precision, t.start_text, t.end_text), periodStart: bounds.start, periodEnd: bounds.end };
};

/**
 * Takes the trip row a write names FOR KEY SHARE, held until commit, and returns it, or `null` when there
 * is no such trip. Called BEFORE the write locks any plan row (the lock order in the header); it decides
 * nothing, so the caller can still answer an absent plan before an absent trip.
 */
async function lockTrip(q: Queryable, tripId: number): Promise<TripPeriodRow | null> {
  const r = await q.query<TripPeriodRow>(
    'SELECT id, name, precision, start_text, end_text FROM trips WHERE id = $1 FOR KEY SHARE', [tripId]);
  return r.rows[0] ?? null;
}

/** The trip rule on a row `lockTrip` returned: absent is the "does not exist" refusal, ended the "has ended" one. */
function judgeTrip(trip: TripPeriodRow | null, today: string): void {
  if (!trip) throw new Refusal(invalid(TRIP_MISSING_MESSAGE));
  if (!isDated(trip) || tripHasEnded(optionOf(trip).periodEnd, today)) throw new Refusal(invalid(TRIP_ENDED_MESSAGE));
}

/** Locks and judges a trip in one step, for a write that holds no plan row yet (a create). */
async function checkTrip(q: Queryable, tripId: number, today: string): Promise<void> {
  judgeTrip(await lockTrip(q, tripId), today);
}

/** The date's "not in the past" rule against Postgres's today, as a refusal. */
function dateRefusal(date: string, today: string): PlaceResult<never> | null {
  const problem = planDateProblem(date, today);
  return problem ? invalid(`date ${problem}.`) : null;
}

// ─── Reads ─────────────────────────────────────────────────────────────────────────────────────

/**
 * What `GET /places/plans` answers and what the page lists: Postgres's today and every catalog-valid
 * plan in the order of the header. Both reads see one snapshot.
 */
export async function loadPlans(): Promise<PlansResponse> {
  return inTransaction('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY', async (q) => {
    const today = await todayOf(q);
    const plans = await q.query<PlanRow>(`${PLAN_SELECT} WHERE ${IN_CATALOG} ${PLAN_GROUP} ${PLAN_ORDER}`, CATALOG_PARAMS);
    return { today, plans: plans.rows.map(planOf) };
  });
}

/**
 * The trips the /places plan form may offer (PL2b Q6, Q9): every trip that has not ended on the
 * database's today, at most `PLAN_TRIP_OPTIONS_CAP` of them, the ones with the smallest (periodStart,
 * id) when more exist, delivered in the no-date order (`orderTripOptions` with `null`). The form reorders
 * them by its date with the same contract function. Five columns of `trips` are read and nothing else;
 * the ended rule and the cap are applied after the period is expanded, never by a SQL LIMIT that could
 * cut before the expansion.
 */
export async function loadTripOptions(): Promise<PlanTripOption[]> {
  return inTransaction('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY', async (q) => {
    const today = await todayOf(q);
    // An undated item is never offered (TV1a A2, B4): it is ended by `isDated`'s rule, and filtered in SQL so it is
    // never expanded at all.
    const rows = await q.query<DatedTripRow>('SELECT id, name, precision, start_text, end_text FROM trips WHERE precision IS NOT NULL');
    const live = rows.rows.filter(isDated).map(optionOf).filter((t) => !tripHasEnded(t.periodEnd, today));
    const bySmallest = live.sort((a, b) => (a.periodStart !== b.periodStart ? (a.periodStart < b.periodStart ? -1 : 1) : a.id - b.id));
    return orderTripOptions(bySmallest.slice(0, PLAN_TRIP_OPTIONS_CAP), null);
  });
}

/**
 * What the Places section of /trips/[id] lists (PL2b Q9): Postgres's today; `linked`, the catalog-valid
 * plans linked to this trip, past ones included, in `comparePlans` order (the SQL order of the header);
 * `available`, the unlinked, not-past, catalog-valid plans of every member, in `orderPlansForTrip` order
 * against the trip's period, at most `PLAN_TRIP_OPTIONS_CAP` AFTER ordering (so the nearest are kept).
 * An orphan is in neither list and its stored link is untouched. `null` when the trip does not exist.
 * All reads see one snapshot.
 */
export async function loadTripPlaces(tripId: number): Promise<TripPlaces | null> {
  return inTransaction('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY', async (q) => {
    const today = await todayOf(q);
    const trip = (await q.query<TripPeriodRow>(
      'SELECT id, name, precision, start_text, end_text FROM trips WHERE id = $1', [tripId])).rows[0];
    if (!trip) return null;
    const linked = await q.query<PlanRow>(
      `${PLAN_SELECT} WHERE ${IN_CATALOG} AND p.trip_id = $4 ${PLAN_GROUP} ${PLAN_ORDER}`, [...CATALOG_PARAMS, tripId]);
    // An undated item offers nothing to add (TV1a A2, B4): a link to it is refused as ended, and there is no period to
    // order the open plans against. Its linked plans, if any, are still listed.
    if (!isDated(trip)) return { today, linked: linked.rows.map(planOf), available: [] };
    const { periodStart, periodEnd } = optionOf(trip);
    const unlinked = await q.query<PlanRow>(
      `${PLAN_SELECT} WHERE ${IN_CATALOG} AND p.trip_id IS NULL ${PLAN_GROUP} ${PLAN_ORDER}`, CATALOG_PARAMS);
    const open = unlinked.rows.map(planOf).filter((p) => !planIsPast(p.date, today));
    const available = orderPlansForTrip(open, { start: periodStart, end: periodEnd }).slice(0, PLAN_TRIP_OPTIONS_CAP);
    return { today, linked: linked.rows.map(planOf), available };
  });
}

// ─── Writes ────────────────────────────────────────────────────────────────────────────────────

/**
 * Create a plan. The body has passed `PlanWriteRequestSchema`, so a `name` is already the normalised one
 * and its kind is a country or state; this checks the date against today. No `name` stores NULL. A
 * `tripId` must name a trip that exists and has not ended (a new plan has no stored trip to exempt).
 */
export async function createPlan(body: PlanWriteRequest): Promise<PlaceResult<PlanCreateResponse>> {
  const parsed = parsePlanDate(body.date);
  if (!parsed) return invalid('date must be YYYY-MM-DD or YYYY-MM.');
  return writing(async (q) => {
    const today = await todayOf(q);
    const refusal = dateRefusal(body.date, today);
    if (refusal) throw new Refusal(refusal);
    const tripId = body.tripId ?? null;
    if (tripId !== null) await checkTrip(q, tripId, today);
    const r = await q.query<{ id: number }>(
      `INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision, place_name, trip_id) VALUES ($1, $2, $3::date, $4, $5, $6)
       ON CONFLICT ${PLAN_KEY} DO NOTHING
       RETURNING id`, [body.kind, body.code, parsed.start, parsed.precision, body.name ?? null, tripId]);
    if (!r.rows[0]) throw new Refusal(invalid(DUPLICATE_PLAN_MESSAGE));
    await insertMembers(q, r.rows[0].id, body.memberIds);
    return { plan: (await planById(q, r.rows[0].id))! };
  });
}

/**
 * Replace a plan (P5): place, typed name, date and member set. The body's date must not be past, on every
 * PUT, even one that leaves an already-past date as it was. An absent id is 404; landing on another plan's
 * key is the duplicate 400. A body without `name` makes the plan a catalog plan and CLEARS a stored name
 * (PL2a Q8): the column is always written, never left as it was. `trip_id` is written the same way: a
 * body without `tripId` (or with `null`) UNLINKS (PL2b Q2), and a `tripId` equal to the stored one is not
 * judged ended (Q7); any other must exist and not have ended.
 */
export async function replacePlan(id: number, body: PlanWriteRequest): Promise<PlaceResult<PlanCreateResponse>> {
  const parsed = parsePlanDate(body.date);
  if (!parsed) return invalid('date must be YYYY-MM-DD or YYYY-MM.');
  return writing(async (q) => {
    const today = await todayOf(q);
    const refusal = dateRefusal(body.date, today);
    if (refusal) throw new Refusal(refusal);
    const tripId = body.tripId ?? null;
    // The trip before the plan (header, lock order); whether it is judged waits for the stored value.
    const trip = tripId === null ? null : await lockTrip(q, tripId);
    const held = await q.query<{ trip_id: number | null }>('SELECT trip_id FROM place_plans WHERE id = $1 FOR UPDATE', [id]);
    if (!held.rows[0]) throw new Refusal(notFound());
    const stored = held.rows[0].trip_id === null ? null : Number(held.rows[0].trip_id);
    if (tripId !== null && tripId !== stored) judgeTrip(trip, today);
    await q.query(
      `UPDATE place_plans SET place_kind = $2, place_code = $3, plan_date = $4::date, plan_precision = $5, place_name = $6,
              trip_id = $7, updated_at = NOW()
        WHERE id = $1`, [id, body.kind, body.code, parsed.start, parsed.precision, body.name ?? null, tripId]);
    await q.query('DELETE FROM place_plan_members WHERE plan_id = $1', [id]);
    await insertMembers(q, id, body.memberIds);
    return { plan: (await planById(q, id))! };
  });
}

/** Delete a plan by id, an orphan included. Deleting one that is not there is `removed: false`. */
export async function deletePlan(id: number): Promise<PlaceResult<PlanDeleteResponse>> {
  const r = await db.query('DELETE FROM place_plans WHERE id = $1', [id]);
  return { ok: true, value: { removed: (r.rowCount ?? 0) > 0 } };
}

/**
 * Mark a past plan visited (P7, see the header). For a free-form plan the visit is the parent's. An absent plan, including one a concurrent call has
 * just marked, is `{ marked: false, visits: [] }`. A plan that is not past, or an orphan, is refused and
 * nothing changes. The answer lists the plan's members' visits at the place, by member id, as stored.
 */
export async function markPlanVisited(id: number): Promise<PlaceResult<PlanVisitedResponse>> {
  return writing(async (q) => {
    const held = await q.query<{ place_kind: PlaceKind; place_code: string; date: string; today: string }>(
      `SELECT p.place_kind, p.place_code, ${WIRE_DATE} AS date, to_char(CURRENT_DATE, 'YYYY-MM-DD') AS today
         FROM place_plans p WHERE p.id = $1 FOR UPDATE`, [id]);
    const plan = held.rows[0];
    if (!plan) return { marked: false, visits: [] };
    if (!isPlaceInCatalog(plan.place_kind, plan.place_code)) throw new Refusal(invalid(PLAN_ORPHAN_MESSAGE));
    if (!planIsPast(plan.date, plan.today)) throw new Refusal(invalid('Only a plan whose date has passed can be marked visited.'));
    const written = await q.query<{ member_id: number }>(
      `WITH members AS (SELECT member_id FROM place_plan_members WHERE plan_id = $1),
            up AS (INSERT INTO place_visits (member_id, place_kind, place_code, first_year)
                   SELECT m.member_id, p.place_kind, p.place_code, EXTRACT(YEAR FROM p.plan_date)::int
                     FROM members m, place_plans p WHERE p.id = $1
                   ON CONFLICT (member_id, place_kind, place_code)
                   DO UPDATE SET first_year = EXCLUDED.first_year, updated_at = NOW()
                   WHERE place_visits.first_year IS NULL
                   RETURNING member_id),
            gone AS (DELETE FROM place_plans WHERE id = $1 RETURNING id)
       SELECT member_id FROM members`, [id]);
    const memberIds = written.rows.map((r) => r.member_id);
    const visits = await q.query<{ member_id: number; first_year: number | null }>(
      `SELECT member_id, first_year FROM place_visits
        WHERE member_id = ANY($1::int[]) AND place_kind = $2 AND place_code = $3
        ORDER BY member_id`, [memberIds, plan.place_kind, plan.place_code]);
    const out: PlaceVisit[] = visits.rows.map((v) => ({ memberId: v.member_id, kind: plan.place_kind, code: plan.place_code, year: v.first_year }));
    return { marked: true, visits: out };
  });
}

/**
 * Link a plan to a trip, move it to another, or unlink it (`PUT /places/plans/[id]/trip`, PL2b Q5). Only
 * `trip_id` and `updated_at` change; place, name, date, members and visits are never touched. An absent
 * plan is 404. `null` unlinks ANY plan, past or orphan included, and is idempotent. A trip id is refused
 * when the plan is an orphan or past (`planIsPast`, today and the current month are not past), and when
 * the trip does not exist or has ended, with no exemption for the trip the plan already holds (Q7 is the
 * edit form's, not this route's). Linking to the trip already held answers the plan unchanged.
 */
export async function setPlanTrip(id: number, tripId: number | null): Promise<PlaceResult<PlanCreateResponse>> {
  return writing(async (q) => {
    // The trip before the plan (header, lock order), judged only after the plan's own refusals.
    const trip = tripId === null ? null : await lockTrip(q, tripId);
    const held = await q.query<{ place_kind: PlaceKind; place_code: string; date: string; today: string }>(
      `SELECT p.place_kind, p.place_code, ${WIRE_DATE} AS date, to_char(CURRENT_DATE, 'YYYY-MM-DD') AS today
         FROM place_plans p WHERE p.id = $1 FOR UPDATE`, [id]);
    const plan = held.rows[0];
    if (!plan) throw new Refusal(notFound());
    if (tripId !== null) {
      if (!isPlaceInCatalog(plan.place_kind, plan.place_code)) throw new Refusal(invalid(PLAN_ORPHAN_MESSAGE));
      if (planIsPast(plan.date, plan.today)) throw new Refusal(invalid(PLAN_PAST_LINK_MESSAGE));
      judgeTrip(trip, plan.today);
    }
    await q.query('UPDATE place_plans SET trip_id = $2, updated_at = NOW() WHERE id = $1', [id, tripId]);
    return { plan: (await planById(q, id))! };
  });
}
