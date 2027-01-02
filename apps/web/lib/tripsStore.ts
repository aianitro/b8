// Trips (TR1a) — the store: every read and write of `trips`, `trip_lines` and `trip_charges` (and,
// since TR1b, `trip_dismissals`), and the only place the trip routes and pages touch the ledger.
//
// ─── WHICH CHARGES EXIST FOR A VIEWER (SPEC.md S10) ───────────────────────────────────────────────
//
// Every charge this module lists, counts or sums comes through `eligibleCharges(viewer)`: the link
// rows joined to `visibleTransactions(viewer)` — never to the bare table — keeping only rows that
// are not gift-masked for this viewer, not hidden, not half of a transfer, and on an account whose
// transactions are tracked (the `/budget` filters, so a trip's actual cannot include money the budget
// ignores). A link whose row stops qualifying stays stored and simply drops out of every figure until
// the row qualifies again: a dormant link, not a deleted one.
//
// ONE SOURCE FOR THE LIST AND THE TOTALS, on purpose. A masked row left out of the list but counted
// in `chargeCount` would tell the recipient that a hidden charge exists; reading both through the same
// fragment is what keeps them from disagreeing.
//
// The category's `exclude_from_budget` and the account's landscape are NOT consulted (a trip link
// feeds no budget figure, the choice P8-42e2c made for stay charges).
//
// ─── MONEY ──────────────────────────────────────────────────────────────────────────────────────
//
// Postgres sums, in NUMERIC, and prints two decimals (`::numeric(20,2)::text`, so an empty sum's 0 is
// `0.00` and a sum wider than a column never overflows). Each difference and the roll-up's gap is
// one exact subtraction in `lib/domain/trips.ts`. The planned figure of a year is the exact sum of the
// per-trip contributions, chosen by the domain's start-year rule.
//
// THE TRIP'S OWN BUDGET (TR1c) is read as stored — `budget::text`, two decimals, or NULL for none —
// and never summed with anything here. Its difference against the viewer's actual is one exact
// subtraction in `lib/domain/tripBudget.ts`, made from the same `actual` this module already derives
// through `eligibleCharges(viewer)`, so a recipient's budget difference excludes a held gift exactly
// as their actual does, and no budget figure ever reads the ledger a second way.
//
// ─── NOTHING HERE WRITES THE LEDGER OR THE BUDGET ─────────────────────────────────────────────────
//
// No statement in this file inserts, updates or deletes a `transactions` or `budget_categories` row
// (acceptance #18 greps for it). Deleting a trip cascades to its lines and links only; deleting a line
// leaves its links on the trip with no line (the migration's `ON DELETE SET NULL (line_id)`).
//
// ─── THE TRAVEL ITEM (TV1a, plan/tasks/TV1-travel-unify/SPEC.md) ──────────────────────────────────
//
// A trip is now the travel item: its period may be absent (all three columns NULL, "Date unknown"),
// it has `trip_places` and `trip_members` rows, and two flags, `went` and `needs_confirm`. What that
// changes here, and what it deliberately does not:
//
//   - Places and members are read as SCALAR SUBQUERIES per trip (an aggregate each), never joined
//     into the trip row: a trip with three places, three members and four charges stays one row,
//     so no figure and no count can be multiplied by them (SPEC.md failure mode 6).
//   - Places and members are household data: they are read without the viewer and are the same for
//     both people. Only the money figures go through `eligibleCharges(viewer)`, exactly as before;
//     nothing about places, members or the flags enters any figure.
//   - A write that carries `places` or `memberIds` REPLACES that list in the same transaction as the
//     trip row, so a refused member or a duplicate place leaves nothing stored (the transaction
//     rolls back). An absent key leaves the stored list untouched.
//   - Past or Upcoming, the period fields, the order inside a tab and the roll-up's undated rule
//     are `./domain/travelItems.ts` and `./domain/tripBudget.ts`; this file only reads and writes.
//
// ─── CITIES (PL4, plan/tasks/PL4-travel-cities/SPEC.md R2, R6 to R13) ─────────────────────────────
//
// A city is a `trip_places` row with `place_kind = 'city'`, read in its own scalar subquery (`CITIES_OF`) and returned in
// `cities`, never in `places`; `PLACES_OF` leaves city rows out. The two lists are REPLACED INDEPENDENTLY: replacing
// `places` deletes only non-city rows, replacing `cities` only city rows, so neither can take the other with it.
//
// WHERE A CITY'S POSITION COMES FROM is decided BEFORE the write transaction (`resolveCities`), because an unlisted town
// may need the geocoder and no row lock may be held while a request is in flight (R7). In order: a `listKey` is the
// bundled city it names (an unknown key is 400); a typed city already stored on this item with a position keeps that row
// as it is (a re-save calls nobody and moves nothing, PL4-I20); a typed city the bundled list holds is that record (R6,
// no call); anything else goes to `lookupUnlistedCities` (cache, gate, at most three calls). A lookup that fails or finds
// nothing is NOT an error: the city saves `unresolved` with NULL coordinates and the request answers as usual (R11).
// Coordinates are never read from the request: the contract refuses any such key.
//
// ─── PLACE DATES (TR1u, plan/tasks/TR1u-place-visit-date/SPEC.md R1 to R5) ─────────────────────────
//
// Each place and city row may carry `visited_on`, the optional exact day of that visit. It is read as `visited_on::text`
// everywhere (node-pg turns a DATE into a JavaScript Date at local midnight, and `toISOString` then moves it a day in any
// zone east of UTC) and written as the request's `YYYY-MM-DD` text.
//
// ABSENT KEEPS, NULL CLEARS, TEXT SETS. The lists are still replaced wholesale, so a request that resends a place without
// `visitedOn` would erase its date if the insert wrote only what the request said. `replacePlaces` and `replaceCities`
// therefore read the item's stored dates INSIDE the write transaction (the trip row is already locked `FOR UPDATE`, or was
// inserted by it), before their delete, and give a resent place its stored date back when the key is absent. Identity is
// the unique index's (kind, code, lower-cased typed name; the contract's `cityIdentity` for a city), never the date.
//
// ONE RULE, TWO USES. `tripPlaceDateProblem` (the contract's predicate) decides both refusing and clearing, judged on the
// item as the request leaves it, with "today" read from Postgres (`pgToday`, the day the Upcoming / Past rule uses):
//   - a date the request STATES (a text `visitedOn`) that fails it refuses the whole request before anything is written;
//   - a date already STORED that a period edit (any of precision, start, end in the patch) leaves failing it is set to NULL
//     in the same transaction, AFTER the period and both lists are written, so a date the keep rule just carried over is
//     judged too. Dates that pass are never touched, and a patch with no period key never runs the step.
// No trigger and no CHECK does any of this: the period lives on `trips` and "today" is a read-time fact.
//
// ─── PLACE RANGES (TR1av, plan/tasks/TR1av-place-visit-range/SPEC.md R1 to R5) ─────────────────────
//
// A row may also carry `visited_until`, the last day of a visit that spans several days (NULL = a single day). It is read as
// `visited_until::text` in every select that builds a place or city, for the same time-zone reason as `visited_on`.
//
// THE RESULTING RANGE of an entry is decided in one place, `rangeToWrite`, from the request and the same place's stored row:
// the start follows TR1u (absent keeps); the end is kept when its key is absent ONLY while the resulting start equals the
// stored start, so a client that knows only single days and moves a visit never leaves a stale end behind (which would also
// be a CHECK violation when the new start is on or after it). `null` clears the end; a text sets it, and an end EQUAL to the
// resulting start is written as NULL, because the CHECK `trip_places_visited_until_after` is strict and a single day has
// exactly one spelling.
//
// REFUSING a stated end needs the stored start when the request states only the end, so the refusal step
// (`statedDateRefusal`) reads the item's stored ranges first (inside the transaction, the trip row locked or just inserted)
// and judges each entry's RESULTING range by the one predicate `tripPlaceRangeProblem`, before anything is written.
//
// CLEARING after a period edit (`clearStaleDates`) judges every stored range by the same predicate and sets BOTH columns to
// NULL in ONE statement for every row that fails: a range whose only end falls outside loses its start too (owner decision
// D2), and clearing the start alone would leave an end the CHECK refuses. Ranges that pass are never touched.
//
// ─── REPEATED CITY VISITS (TR1ay, plan/tasks/TR1ay-repeat-city-visits/SPEC.md R1 to R5) ─────────────
//
// One item may hold the same city (the contract's `cityIdentity`) once per visit, when every copy is dated and no two share a
// day (the contract's `cityRepeatProblem`; the database's constraint trigger `trip_places_city_repeat` is the backstop, SQLSTATE
// 23P01). Only cities: places keep the partial unique index `trip_places_trip_place_key` (23505, as before). No statement
// here uses ON CONFLICT on `trip_places`, so the index's new predicate needs no inference clause anywhere in this file.
//
// A STORED VISIT IS FOUND BY IDENTITY AND START DAY (R1, R3, `cityBefore`). A list entry that states a start finds the copy with
// that start; with none, it is a new visit (no end kept), except that the only entry of a city held once is still a MOVE of
// that copy (TR1av's rule: the stale end is dropped). An entry with the start absent (an old client) finds the EARLIEST
// copy and keeps its start, end and flag; the copies a list does not name are deleted by the wholesale replace, as before.
// `statedDateRefusal` and `replaceCities` use the same matching, so what is judged is what is written.
//
// ONE NAME, ONE POSITION, ONE FLAG PER CITY. `resolveCities` writes the earliest entry's spelling, source, coordinates and key
// on every copy of an identity (the response schema requires the copies to agree), looks each identity up at most once (a
// repeat never costs a second geocoder call), and judges the repeat rule across forms once list keys are resolved, before any
// outbound call. The list flag is the CITY's (R5): a whole-list write states it per entry, and the city is shown when any entry
// states true (with none stated, the stored flag stays, or true for a city new on the item); the toggle writes every copy.
//
// THE PERIOD EDIT MERGES (R4, `mergeClearedCities`). After the clearing step, in the same transaction, an identity left with an
// undated copy beside a dated one loses its undated copies, and one left with several undated copies keeps one; the survivors
// are shown when any copy was. The clearing passes through states the rule forbids, so the constraint is DEFERRED around the
// two steps and forced back to IMMEDIATE before the transaction goes on, so a violation still surfaces inside it.
//
// ─── TRIP TYPE AND DEPARTURE AIRPORT (TR1aw, plan/tasks/TR1aw-trip-mode/SPEC.md R1 to R4, DQ3 to DQ6) ─────────
//
// `trip_mode` ('air', 'car' or NULL) and `departure_airport` (three letters or NULL, only on an air item) are read in the one
// item select (`tripRows`) and in the patch's locked select, and emitted on every item as `mode` and `departureAirport`, the
// keys present even when NULL. Both are THREE-STATE in a request: ABSENT keeps the stored value, so a rename, a period, lists,
// budget, flag or member write never touches them; `null` clears; a value sets. The pair a request leaves is decided in one
// place, `modeToWrite`, from the request, the stored pair and the fare-watch home airports:
//   - a type other than 'air' (car, or null = none) stores a NULL airport; an airport stated beside it is refused;
//   - an airport stated is accepted only when the resulting type is 'air' AND it is one of the CURRENT home airports or
//     exactly the code already stored on this item (a stored code that later left fare watch is kept and may be restated,
//     DQ4); anything else is the one fixed sentence `Pick one of your home airports.`, which echoes no code;
//   - becoming 'air' (from none or car) with no airport stated writes the DEFAULT, the first home airport ascending by code,
//     or NULL with none. It is written once, here: a NULL airport is never resolved at read time, so changing fare watch never
//     silently moves an old item's Route (DQ5). 'air' restated on an item already 'air' keeps its airport.
// The home airports are read from `fare_settings` INSIDE the write transaction (FOR SHARE, the lock the fare-watch writer
// itself takes), so the check and the write see one state. `fare_settings` is only read: nothing here writes it.
import type { PoolClient } from 'pg';
import db from './db';
import { createLogger } from './logger';
import { visibleTransactions, type GiftViewer } from './giftReadPath';
import {
  TRAVEL_CATEGORY_NAME, TRIP_CANDIDATES_CAP, TRIP_MAX_LINES, TRIP_PICKER_OPTIONS_CAP, TRIP_SUGGESTIONS_CAP,
  tripPeriodProblem, tripPlaceDateProblem, tripPlaceRangeProblem, type TripCandidate, type TripCandidatesResponse, type TripDismissalResponse, type TripSuggestionsResponse, type TripCharge, type TripCreateRequest, type TripDetail, type TripLine,
  type TripLineCreateRequest, type TripLinePatchRequest, type TripLink, type TripLinkPutRequest,
  type TripLinkReadResponse, type TripListResponse, type TripPatchRequest, type TripPrecision,
  type TripRollupResponse, type TripSummary, type TripTab, type TripItemPlaceRequest, type TripMode,
} from '@b8/contracts/trips';
import {
  differenceOf, gapOf, normaliseEstimate,
} from './domain/trips';
import { budgetDifferenceOf, plannedForYear } from './domain/tripBudget';
import { itemSuggestionWindow } from './domain/tripWindow';
import { closeStaleTripFareDeals } from './fareWatchStore';
import {
  itemCitiesOf, itemMemberIdsOf, itemPeriodOf, itemPickerOrder, itemPlacesOf, itemTab, sortItemsForTab,
  type StoredItemCity, type StoredItemPlace,
} from './domain/travelItems';
import {
  CITY_REPEAT_OVERLAP_MESSAGE, CITY_REPEAT_UNDATED_MESSAGE, cityIdentity, cityRepeatMessage, cityRepeatProblem, earliestTripCity,
  type CityParentKind, type CitySource, type TripCity, type TripCityRequest,
} from '@b8/contracts/travelCities';
import { cityMergePlan } from './travel/cityRepeats';
import { cityByKey, matchListedCity } from './places/cityList';
import { lookupUnlistedCities } from './places/geocode';
import { geocodeCache } from './geocodeCacheStore';

/** Anything that runs a query: the pool, or one client inside a transaction. */
type Queryable = { query: typeof db.query };

/** A refusal a route turns into a response. The messages are fixed sentences that echo nothing. */
export type TripFailure = { ok: false; code: 'INVALID_INPUT' | 'NOT_FOUND'; message?: string };
export type TripResult<T> = { ok: true; value: T } | TripFailure;

const log = createLogger('trips');
const notFound = (): TripFailure => ({ ok: false, code: 'NOT_FOUND' });
const invalid = (message: string): TripFailure => ({ ok: false, code: 'INVALID_INPUT', message });

/** Two-decimal text of a NUMERIC expression. */
const money = (expr: string) => `(${expr})::numeric(20,2)::text`;

/**
 * The visible, eligible linked charges for `viewer` — a parenthesised row source with the link's
 * trip and line, and the ledger row's id, date, amount, label and category. See the header.
 */
function eligibleCharges(viewer: GiftViewer): string {
  return `(SELECT tc.trip_id, tc.line_id, t.id AS transaction_id, t.date, t.amount,
                  COALESCE(t.merchant_name, t.name) AS merchant, t.mapped_category
             FROM trip_charges tc
             JOIN ${visibleTransactions(viewer)} t ON t.id = tc.transaction_id
             JOIN accounts a ON a.id = t.account_id
            WHERE t.gift_masked = FALSE
              AND t.hidden = FALSE
              AND t.transfer_group_id IS NULL
              AND a.track_transactions = TRUE)`;
}

/** Today on Postgres's calendar (SPEC.md S3). */
export async function pgToday(q: Queryable = db): Promise<string> {
  return (await q.query<{ d: string }>('SELECT CURRENT_DATE::text AS d')).rows[0].d;
}

/**
 * A refusal decided inside a transaction. Thrown, not returned, so `inTransaction` rolls back whatever
 * the transaction already wrote (a trip row inserted before its unknown member was found, for one);
 * `refusedOr` turns it back into the failure the route answers.
 */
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

// ─── Reading trips ──────────────────────────────────────────────────────────────────────────────

interface TripRow {
  id: number;
  name: string;
  note: string | null;
  /** The three period columns are NULL together for an undated item (TV1a). */
  precision: TripPrecision | null;
  start_text: string | null;
  end_text: string | null;
  went: boolean;
  needs_confirm: boolean;
  /** Every stored `trip_places` row of the trip, orphans included (`itemPlacesOf` drops them). */
  places: StoredItemPlace[];
  /** PL4: the trip's city rows, orphans included (`itemCitiesOf` drops them). */
  cities: StoredItemCity[];
  member_ids: number[];
  budget: string | null;
  estimate: string;
  line_count: number;
  actual: string;
  charge_count: number;
  /**
   * TR1ag: `trip_covers.version` of the item's photo, or NULL when it has none. BIGINT, so `pg` hands it over as text; it
   * is a sequence value far below 2^53, so `Number` is exact (the contract caps it at `MAX_SAFE_INTEGER` as well).
   */
  cover_version: string | null;
  /**
   * TR1aj: `trip_covers.focus_x` / `focus_y` of the item's photo as text (NUMERIC(5,2), so `pg` hands them over as strings such
   * as `'50.00'`), or NULL together with `cover_version` when there is no photo. `Number` of a two-decimal string in 0..100 is
   * the exact two-decimal double the contract's axis rule accepts, and trims the trailing zeros (`'50.00'` becomes `50`).
   */
  cover_focus_x: string | null;
  cover_focus_y: string | null;
  /** TR1aw: 'air', 'car' or NULL (no type given). */
  trip_mode: TripMode | null;
  /** TR1aw: the stored three-letter code, or NULL; never non-NULL unless `trip_mode` is 'air' (DB CHECK). */
  departure_airport: string | null;
}

/**
 * The derived core of a trip: its period as days (or the undated state), its label, its tab, its
 * places and members, its three figures and its budget pair. The figures are computed exactly as
 * before TV1a and read nothing of the period, the places, the members or the flags.
 */
function coreOf(r: TripRow, today: string) {
  const period = itemPeriodOf(r.precision, r.start_text, r.end_text);
  return {
    id: r.id,
    name: r.name,
    note: r.note,
    ...period,
    went: r.went,
    needsConfirm: r.needs_confirm,
    places: itemPlacesOf(r.places),
    cities: itemCitiesOf(r.cities),
    memberIds: itemMemberIdsOf(r.member_ids),
    tab: itemTab({ periodEnd: period.periodEnd, went: r.went, needsConfirm: r.needs_confirm }, today),
    estimate: r.estimate,
    actual: r.actual,
    difference: differenceOf(r.estimate, r.actual),
    chargeCount: r.charge_count,
    budget: r.budget,
    budgetDifference: budgetDifferenceOf(r.budget, r.actual),
    // TR1ag: null exactly when no row exists, never 0 (the sequence starts at 1).
    coverVersion: r.cover_version === null ? null : Number(r.cover_version),
    // TR1aj: null exactly when there is no photo (the three columns come from the one row, so they are null together). The
    // test is on null, never on falsiness: a `0` axis is the photo's left or top edge and must survive as 0.
    coverFocus:
      r.cover_version === null || r.cover_focus_x === null || r.cover_focus_y === null
        ? null
        : { x: Number(r.cover_focus_x), y: Number(r.cover_focus_y) },
    // TR1aw: as stored; a NULL airport stays null here (never the first home airport, DQ5).
    mode: r.trip_mode,
    departureAirport: r.departure_airport,
  };
}

/**
 * The stored places of trip `idExpr` as one JSON array (`[]` for none), and its member ids as one
 * int array (`{}` for none). Scalar subqueries, so they add a column to the trip row and never a row;
 * their order is not relied on (`itemPlacesOf` and `itemMemberIdsOf` order them by the contract).
 */
const PLACES_OF = (idExpr: string) => `(SELECT COALESCE(json_agg(json_build_object('kind', p.place_kind, 'code', p.place_code, 'name', p.place_name,
                    'visitedOn', p.visited_on::text, 'visitedUntil', p.visited_until::text)), '[]'::json)
             FROM trip_places p WHERE p.trip_id = ${idExpr} AND p.place_kind <> 'city')`;
/**
 * PL4: the city rows of trip `idExpr` as one JSON array (`[]` for none), in the database's byte order (`COLLATE "C"`),
 * which `itemCitiesOf` re-applies with the contract's own comparator. TR1ay: the copies of a repeated city follow one another
 * by start day (undated first), the order `compareTripCityVisits` gives. The coordinates are read for the map's sake and
 * dropped by `itemCitiesOf` before any item response.
 */
const CITIES_OF = (idExpr: string) => `(SELECT COALESCE(json_agg(json_build_object('name', p.place_name, 'parentKind', p.parent_kind, 'code', p.place_code,
                    'lat', p.lat, 'lon', p.lon, 'source', p.geo_source, 'visitedOn', p.visited_on::text,
                    'visitedUntil', p.visited_until::text, 'onList', p.on_list)
                    ORDER BY p.parent_kind COLLATE "C", p.place_code COLLATE "C", p.place_name COLLATE "C", p.visited_on NULLS FIRST), '[]'::json)
             FROM trip_places p WHERE p.trip_id = ${idExpr} AND p.place_kind = 'city')`;
const MEMBERS_OF = (idExpr: string) => `(SELECT COALESCE(array_agg(m.member_id), '{}'::int[]) FROM trip_members m WHERE m.trip_id = ${idExpr})`;
/**
 * TR1ag: the cover photo's cache token of trip `idExpr`, or NULL when it has none. A scalar subquery on the primary key, so
 * it adds one column to the trip row and can never multiply or drop a row of the money aggregates beside it. It reads the
 * `version` column ONLY: the image bytes stay in the table and travel solely through `GET /api/v1/trips/[id]/cover`.
 */
const COVER_OF = (idExpr: string) => `(SELECT cv.version FROM trip_covers cv WHERE cv.trip_id = ${idExpr})`;
/**
 * TR1aj: one axis (`focus_x` or `focus_y`) of the photo's focal point of trip `idExpr`, or NULL when it has none. The same
 * shape as `COVER_OF` and for the same reason: a scalar subquery on the primary key adds a column and never a row, so the
 * point is read BESIDE the money aggregates and cannot multiply `line_count` or `charge_count`. Never the image bytes.
 */
const COVER_FOCUS_OF = (idExpr: string, axis: 'focus_x' | 'focus_y') =>
  `(SELECT cv.${axis} FROM trip_covers cv WHERE cv.trip_id = ${idExpr})`;

/**
 * Every trip (or the one `id`) with its estimate, line count, actual and charge count, in ONE query:
 * the lines and the charges are each aggregated per trip BEFORE the join, so a trip with three lines
 * and four charges is never multiplied by either.
 */
async function tripRows(viewer: GiftViewer, id: number | null, q: Queryable = db): Promise<TripRow[]> {
  const r = await q.query<TripRow>(`
    SELECT tr.id, tr.name, tr.note, tr.precision, tr.start_text, tr.end_text, tr.went, tr.needs_confirm,
           tr.trip_mode, tr.departure_airport,
           ${PLACES_OF('tr.id')} AS places, ${CITIES_OF('tr.id')} AS cities, ${MEMBERS_OF('tr.id')} AS member_ids,
           tr.budget::text AS budget, ${COVER_OF('tr.id')}::text AS cover_version,
           ${COVER_FOCUS_OF('tr.id', 'focus_x')}::text AS cover_focus_x, ${COVER_FOCUS_OF('tr.id', 'focus_y')}::text AS cover_focus_y,
           ${money('COALESCE(l.estimate, 0)')} AS estimate, COALESCE(l.n, 0)::int AS line_count,
           ${money('COALESCE(c.actual, 0)')} AS actual, COALESCE(c.n, 0)::int AS charge_count
      FROM trips tr
      LEFT JOIN (SELECT trip_id, SUM(estimate) AS estimate, COUNT(*) AS n FROM trip_lines GROUP BY trip_id) l
             ON l.trip_id = tr.id
      LEFT JOIN (SELECT trip_id, SUM(amount) AS actual, COUNT(*) AS n FROM ${eligibleCharges(viewer)} ec GROUP BY trip_id) c
             ON c.trip_id = tr.id
     WHERE ($1::int IS NULL OR tr.id = $1)`, [id]);
  return r.rows;
}

/** `GET /trips?tab=`: the tab's trips in the tab's order, totals and counts, no charge rows. */
export async function listTrips(viewer: GiftViewer, tab: TripTab): Promise<TripListResponse> {
  const [rows, today] = await Promise.all([tripRows(viewer, null), pgToday()]);
  const trips: TripSummary[] = rows
    .map((r) => ({ ...coreOf(r, today), lineCount: r.line_count }))
    .filter((t) => t.tab === tab);
  // Dated items in the pre-TV1a order, undated ones after them, newest id first (SPEC.md Q6).
  return { tab, trips: sortItemsForTab(tab, trips) };
}

/** One trip with its lines, the unplaced figure and its visible charges; null when there is none. */
export async function tripDetail(viewer: GiftViewer, id: number, q: Queryable = db): Promise<TripDetail | null> {
  const [row] = await tripRows(viewer, id, q);
  if (!row) return null;
  const today = await pgToday(q);
  const lines = await q.query<{ id: number; kind: TripLine['kind']; label: string; estimate: string; actual: string; n: number }>(`
    SELECT l.id, l.kind, l.label, l.estimate::text AS estimate,
           ${money('COALESCE(s.actual, 0)')} AS actual, COALESCE(s.n, 0)::int AS n
      FROM trip_lines l
      LEFT JOIN (SELECT line_id, SUM(amount) AS actual, COUNT(*) AS n
                   FROM ${eligibleCharges(viewer)} ec WHERE ec.trip_id = $1 AND ec.line_id IS NOT NULL GROUP BY line_id) s
             ON s.line_id = l.id
     WHERE l.trip_id = $1
     ORDER BY l.id`, [id]);
  const unplaced = (await q.query<{ actual: string; n: number }>(`
    SELECT ${money('COALESCE(SUM(amount), 0)')} AS actual, COUNT(*)::int AS n
      FROM ${eligibleCharges(viewer)} ec WHERE ec.trip_id = $1 AND ec.line_id IS NULL`, [id])).rows[0];
  const charges = await q.query<{ transaction_id: number; line_id: number | null; date: string; amount: string; merchant: string | null; mapped_category: string | null }>(`
    SELECT ec.transaction_id, ec.line_id, ec.date::text AS date, ec.amount::text AS amount, ec.merchant, ec.mapped_category
      FROM ${eligibleCharges(viewer)} ec WHERE ec.trip_id = $1
     ORDER BY ec.date DESC, ec.transaction_id DESC`, [id]);
  return {
    ...coreOf(row, today),
    lines: lines.rows.map((l) => ({
      id: l.id, kind: l.kind, label: l.label, estimate: l.estimate, actual: l.actual,
      difference: differenceOf(l.estimate, l.actual), chargeCount: l.n,
    })),
    unplaced: { actual: unplaced.actual, chargeCount: unplaced.n },
    charges: charges.rows.map((c): TripCharge => ({
      transactionId: c.transaction_id, lineId: c.line_id, date: c.date, amount: c.amount,
      merchant: c.merchant, mappedCategory: c.mapped_category,
    })),
  };
}

const detailOrMissing = async (viewer: GiftViewer, id: number): Promise<TripResult<TripDetail>> => {
  const d = await tripDetail(viewer, id);
  return d ? { ok: true, value: d } : notFound();
};

// ─── Writing trips ──────────────────────────────────────────────────────────────────────────────

/** A CHECK violation is the request's fault; the contract refuses it first, this is the backstop. */
function fromPgError(err: unknown): TripFailure {
  if (err instanceof Refusal) return err.failure;
  const e = err as { code?: string };
  if (e?.code === '23514') return invalid('A value is outside what this field allows.');
  // TV1a: the place key (`trip_places_trip_place_key`) is the database's own word on "one place once";
  // the contract refuses a duplicate in the body first, so this is the backstop.
  if (e?.code === '23505') return invalid(DUPLICATE_PLACE_MESSAGE);
  // TR1ay: the repeat rule's constraint trigger. The contract and `replaceCities` refuse a repeat first; this is the backstop
  // for a writer that slipped past both, answered with a fixed sentence that names no place and no date.
  if (e?.code === '23P01') return invalid(CITY_REPEAT_REFUSED_MESSAGE);
  // A member deleted between the existence check and the insert: the same answer as an unknown one.
  if (e?.code === '23503') return invalid(MEMBERS_MISSING_MESSAGE);
  throw err;
}

const DUPLICATE_PLACE_MESSAGE = 'places: must not name a place twice.';
/** TR1ay: a repeat the database refused (23P01); the two precise sentences are the contract's, used where the store judges. */
const CITY_REPEAT_REFUSED_MESSAGE = `cities: ${CITY_REPEAT_UNDATED_MESSAGE} ${CITY_REPEAT_OVERLAP_MESSAGE}`;
/** TR1ay: the 400 of a repeat the store judged itself (cross-form, or on the ranges the keep rule leaves). */
const cityRepeatRefusal = (problem: 'undated' | 'overlap'): TripFailure => invalid(`cities: ${cityRepeatMessage(problem)}`);
const UNKNOWN_CITY_KEY_MESSAGE = 'cities: is not a bundled-city key.';
const MEMBERS_MISSING_MESSAGE = 'memberIds: every member must be a member of this household.';
const PERIOD_INCOMPLETE_MESSAGE = 'precision: an undated item needs precision, start and end together.';
const CONFIRM_NEEDS_DATE_MESSAGE = 'needsConfirm: answer "Did you go?" before removing the date.';
/** TR1aw R4: a well-formed airport that is neither a current home airport nor the item's own stored code. Echoes no code. */
export const NOT_HOME_AIRPORT_MESSAGE = 'Pick one of your home airports.';
/** TR1aw R2: an airport stated while the item's resulting type is not 'air'. Echoes nothing. */
const AIRPORT_NEEDS_AIR_MESSAGE = 'departureAirport: a departure airport needs an air trip.';

/** TR1aw: a stored (type, airport) pair. */
type ModePair = { mode: TripMode | null; airport: string | null };

/**
 * TR1aw: the fare-watch home airports, ascending by code (the order fare watch stores them; sorted again so the default
 * never depends on it), read through the transaction's client FOR SHARE. No row is an empty list.
 */
async function homeAirportsIn(q: Queryable): Promise<string[]> {
  const r = await q.query<{ home_airports: string[] }>('SELECT home_airports FROM fare_settings WHERE singleton FOR SHARE');
  return [...(r.rows[0]?.home_airports ?? [])].sort();
}

/**
 * TR1aw R2, R4, DQ3, DQ5, DQ6 (Truth table 1): the pair a request leaves, or a refusal. `stored` is the item's pair before the
 * write ((null, null) on create); `homeAirports` is called at most once, and only when a stated airport must be judged or a
 * default written, inside the caller's transaction. The contract has already normalised a stated airport (`' sfo '` is `SFO`)
 * and refused one beside a stated non-air type.
 */
async function modeToWrite(
  body: { mode?: TripMode | null; departureAirport?: string | null },
  stored: ModePair,
  homeAirports: () => Promise<string[]>,
): Promise<TripResult<ModePair>> {
  const mode = body.mode === undefined ? stored.mode : body.mode;
  if (typeof body.departureAirport === 'string') {
    if (mode !== 'air') return invalid(AIRPORT_NEEDS_AIR_MESSAGE);
    const code = body.departureAirport;
    // DQ3/DQ4: restating the item's own stored code is accepted even after it left fare watch.
    if (code !== stored.airport && !(await homeAirports()).includes(code)) return invalid(NOT_HOME_AIRPORT_MESSAGE);
    return { ok: true, value: { mode, airport: code } };
  }
  // DQ6: car or none holds no airport. An explicit null clears it and never takes the default (DQ5).
  if (mode !== 'air' || body.departureAirport === null) return { ok: true, value: { mode, airport: null } };
  // Absent airport on an air result: becoming air writes the default once; staying air keeps what is stored.
  if (stored.mode !== 'air') return { ok: true, value: { mode, airport: (await homeAirports())[0] ?? null } };
  return { ok: true, value: { mode, airport: stored.airport } };
}

/** TR1u: a place's identity for the keep rule, as the unique index has it (kind, code, lower-cased typed name). */
const placeIdentity = (kind: string, code: string, name: string | null | undefined) =>
  `${kind}\u0000${code}\u0000${name == null ? '' : name.toLowerCase()}`;

/** A stored visit of one place on this item, read as text: its start day and the end of its range (NULL = a single day). */
type StoredRange = { on: string | null; until: string | null };

/**
 * TR1u R2 and TR1av R2: the start and end a written row gets, from the request's two keys and what the same place had on
 * this item before the write (`stored`, undefined when it is new there).
 *   - Start: a text sets it, `null` clears it, ABSENT keeps the stored start (none when new).
 *   - End: a text sets it, `null` clears it, ABSENT keeps the stored end ONLY when the resulting start equals the stored
 *     start; a start stated different (or `null`) with the end absent drops the end.
 *   - An end equal to the resulting start is a single day and is written NULL (the DB CHECK is strict).
 * A text end with no resulting start is returned as it is, so the caller's `tripPlaceRangeProblem` refuses it; this
 * function never decides acceptability.
 */
function rangeToWrite(
  requestedOn: string | null | undefined,
  requestedUntil: string | null | undefined,
  stored: StoredRange | undefined,
): StoredRange {
  const storedOn = stored?.on ?? null;
  const on = requestedOn === undefined ? storedOn : requestedOn;
  let until: string | null;
  if (requestedUntil !== undefined) until = requestedUntil;
  else until = on !== null && on === storedOn ? stored?.until ?? null : null;
  return { on, until: until !== null && until === on ? null : until };
}

/**
 * TR1ay: one stored copy (visit) of a city on this item, read as text: its start, the end of its range and the list flag.
 * Several copies may share an identity; `storedCityVisits` groups them.
 */
type StoredCityVisit = StoredRange & { onList: boolean };

/**
 * TR1ay: every stored city copy of `tripId` (dated or not), inside the caller's transaction, grouped by `cityIdentity` and each
 * group ascending by start (an undated copy is always a group of one). Read as text.
 */
async function storedCityVisits(q: Queryable, tripId: number): Promise<Map<string, StoredCityVisit[]>> {
  const rows = (await q.query<{ name: string; parentKind: CityParentKind; code: string; on: string | null; until: string | null; on_list: boolean }>(
    `SELECT place_name AS name, parent_kind AS "parentKind", place_code AS code, visited_on::text AS on,
            visited_until::text AS until, on_list
       FROM trip_places WHERE trip_id = $1 AND place_kind = 'city'`, [tripId])).rows;
  const out = new Map<string, StoredCityVisit[]>();
  for (const r of rows) {
    const id = cityIdentity(r);
    const visit = { on: r.on, until: r.until, onList: r.on_list };
    const held = out.get(id);
    if (held === undefined) out.set(id, [visit]);
    else held.push(visit);
  }
  for (const group of out.values()) group.sort((a, b) => ((a.on ?? '') < (b.on ?? '') ? -1 : (a.on ?? '') > (b.on ?? '') ? 1 : 0));
  return out;
}

/**
 * TR1av: the stored ranges of `tripId`, inside the caller's transaction: places keyed by `placeIdentity` (only rows with a
 * start; an end never exists without one), and TR1ay: the city copies grouped by identity (`storedCityVisits`).
 */
async function storedRanges(q: Queryable, tripId: number): Promise<{ places: Map<string, StoredRange>; cities: Map<string, StoredCityVisit[]> }> {
  const rows = (await q.query<{ kind: string; code: string; name: string | null; on: string; until: string | null }>(
    `SELECT place_kind AS kind, place_code AS code, place_name AS name, visited_on::text AS on, visited_until::text AS until
       FROM trip_places WHERE trip_id = $1 AND visited_on IS NOT NULL AND place_kind <> 'city'`, [tripId])).rows;
  const places = new Map<string, StoredRange>();
  for (const r of rows) places.set(placeIdentity(r.kind, r.code, r.name), { on: r.on, until: r.until });
  return { places, cities: await storedCityVisits(q, tripId) };
}

/**
 * TR1ay R3: the stored copy each requested city entry continues, parallel to `cities` (undefined = a new visit, or a city new
 * on the item). See the header: a stated start finds the copy with that start; otherwise a stated start is a new visit, except
 * the only entry of a city held once, which moves that copy; an absent or null start finds the earliest copy.
 */
function cityBefore(cities: readonly ResolvedCity[], stored: ReadonlyMap<string, readonly StoredCityVisit[]>): (StoredCityVisit | undefined)[] {
  const named = new Map<string, number>();
  for (const c of cities) named.set(cityIdentity(c), (named.get(cityIdentity(c)) ?? 0) + 1);
  return cities.map((c) => {
    const copies = stored.get(cityIdentity(c)) ?? [];
    if (typeof c.visitedOn === 'string') {
      const hit = copies.find((v) => v.on === c.visitedOn);
      if (hit !== undefined) return hit;
      return copies.length === 1 && named.get(cityIdentity(c)) === 1 ? copies[0] : undefined;
    }
    return earliestTripCity(copies.map((v) => ({ ...v, visitedOn: v.on })));
  });
}

/**
 * Replaces the places of `tripId` with `places` (wholesale; `[]` clears them). Inside the caller's
 * transaction, so a refused insert takes the delete back with it. TR1u: the stored dates are read
 * before the delete, so a place resent without `visitedOn` keeps its date (see the header). TR1av:
 * the stored end travels by `rangeToWrite`'s rule in the same read.
 */
async function replacePlaces(q: Queryable, tripId: number, places: readonly TripItemPlaceRequest[]): Promise<void> {
  const stored = (await storedRanges(q, tripId)).places;
  // PL4: city rows are the `cities` list's, so replacing `places` (even with `[]`) leaves them alone.
  await q.query(`DELETE FROM trip_places WHERE trip_id = $1 AND place_kind <> 'city'`, [tripId]);
  if (places.length === 0) return;
  await q.query(
    `INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, visited_on, visited_until)
     SELECT $1, x.kind, x.code, x.name, x.visited_on::date, x.visited_until::date
       FROM jsonb_to_recordset($2::jsonb) AS x(kind text, code text, name text, visited_on text, visited_until text)`,
    [tripId, JSON.stringify(places.map((p) => {
      const range = rangeToWrite(p.visitedOn, p.visitedUntil, stored.get(placeIdentity(p.kind, p.code, p.name)));
      return { kind: p.kind, code: p.code, name: p.name ?? null, visited_on: range.on, visited_until: range.until };
    }))]);
}

// ─── Cities (PL4) ────────────────────────────────────────────────────────────────────────────────

/** A city ready to store: its name and parent, and its position with where that came from (NULL together = unresolved). */
interface ResolvedCity {
  name: string;
  parentKind: CityParentKind;
  code: string;
  lat: number | null;
  lon: number | null;
  source: CitySource;
  key: string | null;
  /** TR1u: the request's `visitedOn` as it parsed: absent (keep the stored date), `null` (none) or a day. */
  visitedOn?: string | null;
  /** TR1av: the request's `visitedUntil` as it parsed: absent (keep while the start is unchanged), `null` (single day) or a day. */
  visitedUntil?: string | null;
  /** TR1am: the request's `onList` as it parsed: absent (keep the stored flag, true when new) or a boolean. */
  onList?: boolean;
}

/** The stored city rows of `tripId`, positions included (to keep a resolved one as it is on a re-save). */
async function storedCities(tripId: number): Promise<(StoredItemCity & { key: string | null })[]> {
  const r = await db.query<StoredItemCity & { key: string | null }>(
    `SELECT place_name AS name, parent_kind AS "parentKind", place_code AS code, lat, lon, geo_source AS source, city_key AS key
       FROM trip_places WHERE trip_id = $1 AND place_kind = 'city'`, [tripId]);
  return r.rows;
}

/**
 * Where each requested city is, decided before any write transaction (see the header). `stored` is the item's current
 * cities (empty on create). A refusal (an unknown key, or one city named twice once keys are resolved) is decided before
 * any outbound call. The answer is in request order.
 */
async function resolveCities(requests: readonly TripCityRequest[], stored: readonly (StoredItemCity & { key: string | null })[]): Promise<TripResult<ResolvedCity[]>> {
  type Pending = { resolved: ResolvedCity } | { unlisted: { parentKind: CityParentKind; code: string; name: string } };
  const keep = new Map(stored.filter((c) => c.lat !== null && c.lon !== null).map((c) => [cityIdentity(c), c]));
  const pending: Pending[] = [];
  for (const req of requests) {
    let entry: Pending;
    if ('listKey' in req) {
      const listed = cityByKey(req.listKey);
      if (listed === undefined) return invalid(UNKNOWN_CITY_KEY_MESSAGE);
      entry = { resolved: { name: listed.name, parentKind: listed.parentKind, code: listed.code, lat: listed.lat, lon: listed.lon, source: 'list', key: listed.key } };
    } else {
      const held = keep.get(cityIdentity(req));
      const listed = held === undefined ? matchListedCity(req.parentKind, req.code, req.name) : undefined;
      if (held !== undefined) {
        // The stored row as it is: its own spelling, position, source and key. A list key that a later regeneration of the
        // list no longer holds still stays with the row (R3: a stored city keeps its own copy).
        entry = { resolved: { name: held.name, parentKind: held.parentKind, code: held.code, lat: Number(held.lat), lon: Number(held.lon), source: held.source, key: held.key } };
      } else if (listed !== undefined) {
        // R6: the list's own record, coordinates and key; the typed spelling is replaced by the list's name.
        entry = { resolved: { name: listed.name, parentKind: listed.parentKind, code: listed.code, lat: listed.lat, lon: listed.lon, source: 'list', key: listed.key } };
      } else {
        entry = { unlisted: { parentKind: req.parentKind, code: req.code, name: req.name } };
      }
    }
    pending.push(entry);
  }
  // TR1ay R2: the repeat rule once every list key has its name, so a `{ listKey }` entry and a typed entry of one city are
  // judged as one (the contract could only compare like with like). Before any outbound call, so a refusal costs none.
  const identities = pending.map((p) => cityIdentity('resolved' in p ? p.resolved : p.unlisted));
  const problem = cityRepeatProblem(identities.map((identity, i) => ({ identity, visitedOn: requests[i].visitedOn, visitedUntil: requests[i].visitedUntil })));
  if (problem !== null) return cityRepeatRefusal(problem);
  // One lookup per unlisted IDENTITY (R3): a repeated town is asked for once and every copy takes that one answer.
  const unlistedAt = new Map<string, number>();
  const unlisted: { parentKind: CityParentKind; code: string; name: string }[] = [];
  pending.forEach((p, i) => {
    if (!('unlisted' in p) || unlistedAt.has(identities[i])) return;
    unlistedAt.set(identities[i], unlisted.length);
    unlisted.push(p.unlisted);
  });
  const found = unlisted.length === 0 ? [] : await lookupUnlistedCities(unlisted, { cache: geocodeCache });
  const resolved: ResolvedCity[] = pending.map((p, i) => {
    // TR1u: the request's date travels with the city it resolved to (request order is kept), absent stays absent.
    // TR1am: so does the list flag, by the same rule: absent stays absent, so replaceCities keeps the stored one.
    const dated = {
      ...(requests[i].visitedOn === undefined ? {} : { visitedOn: requests[i].visitedOn }),
      ...(requests[i].visitedUntil === undefined ? {} : { visitedUntil: requests[i].visitedUntil }),
      ...(requests[i].onList === undefined ? {} : { onList: requests[i].onList }),
    };
    if ('resolved' in p) return { ...p.resolved, ...dated };
    const look = found[unlistedAt.get(identities[i]) ?? -1];
    return look !== undefined && look.source === 'geocoded'
      ? { ...p.unlisted, lat: look.lat, lon: look.lon, source: 'geocoded', key: null, ...dated }
      : { ...p.unlisted, lat: null, lon: null, source: 'unresolved', key: null, ...dated };
  });
  // TR1ay: every copy of one identity carries ONE spelling, position, source and key, the earliest entry's (by start day; the
  // first given on a tie or with none dated), so the copies agree in the response and sit together in its order.
  const lead = new Map<string, ResolvedCity>();
  for (const id of new Set(identities)) {
    const copies = resolved.filter((_c, i) => identities[i] === id);
    lead.set(id, earliestTripCity(copies) ?? copies[0]);
  }
  const out = resolved.map((c, i) => {
    const l = lead.get(identities[i]) ?? c;
    return l === c ? c : { ...c, name: l.name, lat: l.lat, lon: l.lon, source: l.source, key: l.key };
  });
  return { ok: true, value: out };
}

/**
 * Replaces the cities of `tripId` (wholesale; `[]` clears them), inside the caller's transaction. Only city rows are
 * deleted, so the item's places stay (R2). No money column is named here. TR1u: the stored city dates are read before the
 * delete, keyed by the contract's `cityIdentity` (resolved or not), so a city resent without `visitedOn` keeps its date.
 *
 * TR1am (plan/tasks/TR1am-city-list-toggle/SPEC.md R3): the list flag is carried the same way and in the same read. A city
 * resent without `onList` gets the flag the same identity had before the delete; a city new on the item (no stored row of
 * that identity) gets true; an explicit boolean wins. The read covers every city row, not only dated ones, because a hidden
 * city with no date must keep its flag too. The keep map is built from the rows BEFORE the delete and keyed by identity only,
 * so a city the request leaves out is gone with its flag: re-adding it later reads shown.
 */
async function replaceCities(q: Queryable, tripId: number, cities: readonly ResolvedCity[]): Promise<void> {
  // TR1ay: the stored copies grouped by identity; each entry continues the copy `cityBefore` finds for it (R3).
  const stored = await storedCityVisits(q, tripId);
  const before = cityBefore(cities, stored);
  // TR1av: the range by the same rule as a place's (`rangeToWrite`), from the same pre-delete read.
  const ranges = cities.map((c, i) => {
    const b = before[i];
    return rangeToWrite(c.visitedOn, c.visitedUntil, b === undefined ? undefined : { on: b.on, until: b.until });
  });
  // TR1ay R2: the rule again on the ranges that will be WRITTEN (a kept end can reach a sibling the request's own days did
  // not), before the delete, so a refusal writes nothing. The database trigger would refuse the same list; this answers it
  // as the 400 the contract gives, instead of the backstop's sentence.
  const problem = cityRepeatProblem(cities.map((c, i) => ({ identity: cityIdentity(c), visitedOn: ranges[i].on, visitedUntil: ranges[i].until })));
  if (problem !== null) throw new Refusal(cityRepeatRefusal(problem));
  // TR1ay R5: the flag is the city's. Entries that state it decide it (shown when any says true); with none stated the stored
  // flag stays (copies agree; shown when any copy is), and a city new on the item is shown.
  const flagOf = new Map<string, boolean>();
  for (const id of new Set(cities.map(cityIdentity))) {
    const stated = cities.filter((c) => cityIdentity(c) === id && c.onList !== undefined).map((c) => c.onList === true);
    const copies = stored.get(id) ?? [];
    flagOf.set(id, stated.length > 0 ? stated.includes(true) : copies.length > 0 ? copies.some((v) => v.onList) : true);
  }
  await q.query(`DELETE FROM trip_places WHERE trip_id = $1 AND place_kind = 'city'`, [tripId]);
  if (cities.length === 0) return;
  // A plain multi-row INSERT, never ON CONFLICT: a city row no longer meets the (partial) unique index, and a duplicate visit
  // must be an error (the trigger's 23P01), not a silently dropped row. The trigger judges after the whole statement.
  await q.query(
    `INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, parent_kind, lat, lon, geo_source, city_key, visited_on, visited_until, on_list)
     SELECT $1, 'city', x.code, x.name, x.parent_kind, x.lat, x.lon, x.source, x.key, x.visited_on::date, x.visited_until::date, x.on_list
       FROM jsonb_to_recordset($2::jsonb) AS x(code text, name text, parent_kind text, lat double precision, lon double precision, source text, key text, visited_on text, visited_until text, on_list boolean)`,
    [tripId, JSON.stringify(cities.map((c, i) => ({
      code: c.code, name: c.name, parent_kind: c.parentKind, lat: c.lat, lon: c.lon, source: c.source, key: c.key,
      visited_on: ranges[i].on,
      visited_until: ranges[i].until,
      on_list: flagOf.get(cityIdentity(c)) ?? true,
    })))]);
}

/**
 * TR1am R4: sets the list flag of ONE city of `tripId`, the one whose `cityIdentity` equals the request's, and answers that
 * city as the item responses carry it. Nothing else is written: no row is inserted or deleted, no other column of the row
 * changes (the UPDATE names `on_list` alone), no geocoder is asked (this file's only lookup is in `resolveCities`, which is
 * not called), the stale-date step and the fare-deal closing of `patchTripIn` do not run, and `trips` is only locked.
 *
 * WHY MATCH IN JS, THEN UPDATE BY THE STORED SPELLING. Identity is the contract's `cityIdentity` (normalised name,
 * lower-cased by JavaScript), the same function the replace path keys its keep map by. Letting SQL's `lower()` decide would
 * put a second definition of "the same city" beside it. The item's city rows are read inside the transaction after the trip
 * row is locked `FOR UPDATE` (the lock `patchTripIn` takes), so a concurrent whole-list save cannot delete and re-insert the
 * row between the match and the write; the UPDATE then names the stored spelling exactly, with parent kind and code, and the
 * unique index guarantees that is one row. Setting the value already stored is a no-op answered 200.
 *
 * Every refusal is NOT_FOUND: no such item, no city of that identity, or an identity that only a typed place has (those
 * rows are `place_kind <> 'city'` and are never read here). A city whose parent left the catalog is not in the item's
 * `cities` either (`itemCitiesOf`), so it is not found here.
 */
export async function setCityOnList(
  tripId: number,
  city: { parentKind: CityParentKind; code: string; name: string },
  onList: boolean,
): Promise<TripResult<TripCity>> {
  return inTransaction(async (client): Promise<TripResult<TripCity>> => {
    const trip = await client.query('SELECT id FROM trips WHERE id = $1 FOR UPDATE', [tripId]);
    if (trip.rowCount === 0) return notFound();
    const rows = (await client.query<StoredItemCity>(
      `SELECT place_name AS name, parent_kind AS "parentKind", place_code AS code, lat, lon, geo_source AS source,
              visited_on::text AS "visitedOn", visited_until::text AS "visitedUntil", on_list AS "onList"
         FROM trip_places WHERE trip_id = $1 AND place_kind = 'city'`, [tripId])).rows;
    const wanted = cityIdentity(city);
    const matching = rows.filter((r) => cityIdentity(r) === wanted);
    const row = matching[0];
    if (row === undefined) return notFound();
    // TR1ay R5: the flag is the CITY's, so every copy of the identity is written in this one statement (their stored
    // spellings, which the store keeps equal; listed all the same, so an older row spelled otherwise is not missed).
    const written = await client.query<StoredItemCity>(
      `UPDATE trip_places SET on_list = $5
        WHERE trip_id = $1 AND place_kind = 'city' AND parent_kind = $2 AND place_code = $3 AND place_name = ANY($4::text[])
        RETURNING place_name AS name, parent_kind AS "parentKind", place_code AS code, lat, lon, geo_source AS source,
                  visited_on::text AS "visitedOn", visited_until::text AS "visitedUntil", on_list AS "onList"`,
      [tripId, row.parentKind, row.code, [...new Set(matching.map((r) => r.name))], onList]);
    // The reply is the city's EARLIEST copy (R5), with the flag just stored.
    const answered = earliestTripCity(itemCitiesOf(written.rows));
    if (answered === undefined || written.rowCount !== matching.length) throw new Refusal(notFound());
    log.info('trip city list flag set', { count: 1 });
    return { ok: true, value: answered };
  }).catch((err: unknown) => fromPgError(err));
}

/** An item's period as `tripPlaceRangeProblem` reads it: the stored triple, or `null` when the item is undated. */
type DatePeriod = { precision: TripPrecision; start: string; end: string } | null;
const datePeriodOf = (precision: TripPrecision | null, start: string | null, end: string | null): DatePeriod =>
  precision === null || start === null || end === null ? null : { precision, start, end };

/**
 * TR1u R4 and TR1av R4: the refusal for the first entry in the request's places or cities whose STATED dates
 * `tripPlaceRangeProblem` rejects on the item as the request leaves it (`period`) and on Postgres's `today`, or null when
 * every stated date is acceptable. Called before anything of the request is written; `stored` is the item's ranges as they
 * are (empty maps on create), so an end stated alone is judged against the start the row will keep.
 *   - Nothing stated (both keys absent or `null`): not judged.
 *   - A text start and no text end: the start alone, exactly TR1u's rule (a kept end is the clearing step's, not a refusal).
 *   - A text end: the RESULTING range (`rangeToWrite`: the stated or kept start, and this end), so an end before the start,
 *     an end with no start and an end outside the period are all refused by the one predicate.
 * The message names the list and the rule, never the date or a place.
 */
function statedDateRefusal(
  places: readonly TripItemPlaceRequest[] | undefined,
  cities: readonly ResolvedCity[] | null | undefined,
  stored: { places: Map<string, StoredRange>; cities: Map<string, StoredCityVisit[]> },
  period: DatePeriod,
  today: string,
): TripFailure | null {
  // TR1ay: a city entry is judged against the copy it continues (`cityBefore`, the matching `replaceCities` writes by), so
  // each visit of a repeated city is judged as a single copy is.
  const cityBase = cities ? cityBefore(cities, stored.cities) : [];
  const entries = [
    ...(places ?? []).map((p) => ({ field: 'places', on: p.visitedOn, until: p.visitedUntil, before: stored.places.get(placeIdentity(p.kind, p.code, p.name)) })),
    ...(cities ?? []).map((c, i) => ({ field: 'cities', on: c.visitedOn, until: c.visitedUntil, before: cityBase[i] })),
  ];
  for (const e of entries) {
    if (typeof e.until === 'string') {
      const problem = tripPlaceRangeProblem(period, rangeToWrite(e.on, e.until, e.before).on, e.until, today);
      if (problem !== null) return invalid(`${e.field}: a visit range ${problem.startsWith('must') ? problem : `is refused: ${problem}`}.`);
    } else if (typeof e.on === 'string') {
      // A single day: `tripPlaceRangeProblem` with no end IS `tripPlaceDateProblem` (the contract pins that), so the TR1u
      // call is kept as it was and the start is judged exactly as before this task.
      const problem = tripPlaceDateProblem(period, e.on, today);
      if (problem !== null) return invalid(`${e.field}: a visit date ${problem}.`);
    }
  }
  return null;
}

/**
 * TR1u R5 and TR1av R5: after a period edit, every place and city range of THIS item that `tripPlaceRangeProblem` now
 * rejects (on the resulting `period` and Postgres's `today`) loses BOTH its start and its end, in ONE statement; every other
 * range is left exactly as it is. A range whose start passes but whose end fails is cleared whole (owner decision D2), and
 * both columns go together because the CHECK `trip_places_visited_until_after` refuses an end left without a start. Rows
 * are read as text, judged in JavaScript by the one predicate, and only the failing rows are updated, picked by the unique
 * index's own identity, so the decision is never a second comparison in SQL. Inside the patch transaction, after the writes.
 */
async function clearStaleDates(q: Queryable, tripId: number, period: DatePeriod, today: string): Promise<void> {
  const rows = (await q.query<{ k: string; visited_on: string; visited_until: string | null }>(
    `SELECT json_build_array(place_kind, place_code, COALESCE(parent_kind, ''), COALESCE(lower(place_name), ''), visited_on::text)::text AS k,
            visited_on::text AS visited_on, visited_until::text AS visited_until
       FROM trip_places WHERE trip_id = $1 AND visited_on IS NOT NULL`, [tripId])).rows;
  // A single day keeps TR1u's call (with no end the range predicate IS `tripPlaceDateProblem`, pinned by the contract); a
  // range is judged whole by `tripPlaceRangeProblem`.
  const stale = rows.filter((r) => (r.visited_until === null
    ? tripPlaceDateProblem(period, r.visited_on, today)
    : tripPlaceRangeProblem(period, r.visited_on, r.visited_until, today)) !== null).map((r) => r.k);
  if (stale.length === 0) return;
  await q.query(
    `UPDATE trip_places SET visited_on = NULL, visited_until = NULL
      WHERE trip_id = $1
        AND json_build_array(place_kind, place_code, COALESCE(parent_kind, ''), COALESCE(lower(place_name), ''), visited_on::text)::text = ANY($2::text[])`,
    [tripId, stale]);
}

/**
 * TR1ay R4 (owner decisions D3, D5): after `clearStaleDates`, in the same transaction, every city of THIS item left with an
 * undated copy beside a sibling is merged by `cityMergePlan` (the one decision the Apply panel announces): the undated copies
 * beside a dated one are removed, several undated copies become one, and the survivors are shown when any copy was. Rows are
 * picked by `ctid`, read after the clearing (the table has no key, and copies may share every other column). Other items, the
 * places and every city the plan does not name are untouched. The caller defers the repeat constraint around both steps.
 */
async function mergeClearedCities(q: Queryable, tripId: number): Promise<void> {
  const rows = (await q.query<{ tid: string; name: string; parentKind: CityParentKind; code: string; visitedOn: string | null; onList: boolean }>(
    `SELECT ctid::text AS tid, place_name AS name, parent_kind AS "parentKind", place_code AS code,
            visited_on::text AS "visitedOn", on_list AS "onList"
       FROM trip_places WHERE trip_id = $1 AND place_kind = 'city'
      ORDER BY visited_on NULLS FIRST, ctid`, [tripId])).rows;
  const plan = cityMergePlan(rows);
  if (plan.removed.length === 0) return;
  const gone = new Set(plan.removed);
  await q.query(`DELETE FROM trip_places WHERE trip_id = $1 AND ctid = ANY($2::tid[])`, [tripId, plan.removed.map((i) => rows[i].tid)]);
  const reflag = rows.filter((r, i) => !gone.has(i) && plan.onList.has(cityIdentity(r)) && plan.onList.get(cityIdentity(r)) !== r.onList);
  for (const flag of [true, false]) {
    const tids = reflag.filter((r) => plan.onList.get(cityIdentity(r)) === flag).map((r) => r.tid);
    if (tids.length > 0) await q.query(`UPDATE trip_places SET on_list = $3 WHERE trip_id = $1 AND ctid = ANY($2::tid[])`, [tripId, tids, flag]);
  }
  log.info('trip city visits merged', { count: plan.removed.length });
}

/**
 * Replaces the members of `tripId` with `memberIds` (wholesale; `[]` clears them). Every id must name
 * an existing household member: the insert selects from `household_members`, so an unknown id inserts
 * nothing for itself, and a row count short of the list is the refusal (the placePlansStore idiom).
 */
async function replaceMembers(q: Queryable, tripId: number, memberIds: readonly number[]): Promise<void> {
  await q.query('DELETE FROM trip_members WHERE trip_id = $1', [tripId]);
  if (memberIds.length === 0) return;
  const r = await q.query(
    `INSERT INTO trip_members (trip_id, member_id)
     SELECT $1, m.id FROM household_members m WHERE m.id = ANY($2::int[])`, [tripId, memberIds]);
  if (r.rowCount !== memberIds.length) throw new Refusal(invalid(MEMBERS_MISSING_MESSAGE));
}

/**
 * A request budget as the column takes it: `null` stays `null` (no budget), a text becomes exact
 * two-decimal text (`"1200.5"` → `"1200.50"`, `"0"` → `"0.00"`). The contract has already refused
 * `""` and every malformed text, so there is no third case.
 */
const budgetForColumn = (budget: string | null): string | null => (budget === null ? null : normaliseEstimate(budget));

/**
 * A new trip, with its places and members when the body names them, in ONE transaction: a refused
 * member or place leaves no trip behind. A body with no period (all three absent or `null`, the
 * contract's undated case) stores all three columns NULL; the contract has already refused a
 * half-set period, so the three are passed as they parsed. `went` defaults to false and
 * `needs_confirm` is never set here (only the TV1a migration sets it).
 */
export async function createTrip(viewer: GiftViewer, body: TripCreateRequest): Promise<TripResult<TripDetail>> {
  // PL4: positions first, outside any transaction (R7).
  let cities: ResolvedCity[] | null = null;
  if (body.cities !== undefined) {
    const resolved = await resolveCities(body.cities, []);
    if (!resolved.ok) return resolved;
    cities = resolved.value;
  }
  let id: number;
  try {
    id = await inTransaction(async (client) => {
      // TR1u R4: the stated dates, judged on the body's own period (the contract already did, for a dated body) or, for an
      // undated one, against Postgres's today, which only the store can read. Before the insert, so a refusal leaves nothing.
      // TR1av: a new item has no stored range, so an end is judged against the start its own entry states.
      const refused = statedDateRefusal(body.places, cities, { places: new Map(), cities: new Map() },
        datePeriodOf(body.precision ?? null, body.start ?? null, body.end ?? null), await pgToday(client));
      if (refused !== null) throw new Refusal(refused);
      // TR1aw: a new item has no stored pair; the home airports are read in this transaction only when needed.
      const pair = await modeToWrite(body, { mode: null, airport: null }, () => homeAirportsIn(client));
      if (!pair.ok) throw new Refusal(pair);
      // An absent budget and an explicit `null` are the same on create: no budget, stored as NULL.
      const created = (await client.query<{ id: number }>(
        `INSERT INTO trips (name, note, precision, start_text, end_text, budget, went, trip_mode, departure_airport)
         VALUES ($1, $2, $3, $4, $5, $6::numeric, $7, $8, $9) RETURNING id`,
        [body.name, body.note ?? null, body.precision ?? null, body.start ?? null, body.end ?? null,
          budgetForColumn(body.budget ?? null), body.went ?? false, pair.value.mode, pair.value.airport])).rows[0].id;
      if (body.places !== undefined) await replacePlaces(client, created, body.places);
      if (cities !== null) await replaceCities(client, created, cities);
      if (body.memberIds !== undefined) await replaceMembers(client, created, body.memberIds);
      return created;
    });
  } catch (err) {
    return fromPgError(err);
  }
  log.info('trip created', { count: 1 });
  return detailOrMissing(viewer, id);
}

/**
 * A PATCH merged with the stored trip, then validated as a whole: a request carrying only `end`
 * cannot know the stored precision, so `tripPeriodProblem` runs on the merged triple here (the
 * contract checks the request alone). The row is locked so two edits cannot interleave.
 */
export async function patchTrip(viewer: GiftViewer, id: number, body: TripPatchRequest): Promise<TripResult<TripDetail>> {
  // PL4: positions first, outside any transaction (R7). An unknown item is answered before anything is looked up.
  let cities: ResolvedCity[] | null = null;
  if (body.cities !== undefined) {
    const exists = await db.query('SELECT 1 FROM trips WHERE id = $1', [id]);
    if (exists.rowCount === 0) return notFound();
    const resolved = await resolveCities(body.cities, await storedCities(id));
    if (!resolved.ok) return resolved;
    cities = resolved.value;
  }
  let outcome: TripResult<null>;
  try {
    outcome = await inTransaction((client) => patchTripIn(client, id, body, cities));
  } catch (err) {
    return fromPgError(err);
  }
  return outcome.ok ? detailOrMissing(viewer, id) : outcome;
}

/**
 * The merged period of a PATCH (TV1a), or a refusal. Three cases, decided on the request together
 * with the stored row: `precision: null` (the contract guarantees start and end null too) makes the
 * item undated; a precision restates the whole period; `start` or `end` alone keep the STORED
 * precision, which an undated item does not have, so on an undated item they are refused (there is
 * no unit to read them in). Nothing in the request keeps the stored period.
 */
function mergedPeriod(
  body: TripPatchRequest,
  cur: { precision: TripPrecision | null; start_text: string | null; end_text: string | null },
): TripResult<{ precision: TripPrecision | null; start: string | null; end: string | null }> {
  if (body.precision === null) return { ok: true, value: { precision: null, start: null, end: null } };
  const restated = body.precision !== undefined || body.start !== undefined || body.end !== undefined;
  if (!restated) return { ok: true, value: { precision: cur.precision, start: cur.start_text, end: cur.end_text } };
  const precision = body.precision ?? cur.precision;
  const start = body.start ?? cur.start_text;
  const end = body.end ?? cur.end_text;
  if (precision === null || start === null || end === null) return invalid(PERIOD_INCOMPLETE_MESSAGE);
  const problem = tripPeriodProblem(precision, start, end);
  if (problem) return invalid(`${problem.field}: ${problem.message}`);
  return { ok: true, value: { precision, start, end } };
}

async function patchTripIn(client: PoolClient, id: number, body: TripPatchRequest, cities: readonly ResolvedCity[] | null): Promise<TripResult<null>> {
  const cur = (await client.query<{
    name: string; note: string | null; precision: TripPrecision | null; start_text: string | null; end_text: string | null;
    budget: string | null; went: boolean; needs_confirm: boolean; trip_mode: TripMode | null; departure_airport: string | null;
  }>(
    `SELECT name, note, precision, start_text, end_text, budget::text AS budget, went, needs_confirm, trip_mode, departure_airport
       FROM trips WHERE id = $1 FOR UPDATE`, [id])).rows[0];
  if (!cur) return notFound();
  const period = mergedPeriod(body, cur);
  if (!period.ok) return period;
  const { precision, start, end } = period.value;
  // THE TWO FLAGS (SPEC.md A0a). `went` absent keeps the stored one. "Did you go?" stays pending
  // unless the request answers it: `needsConfirm: false` ("no, keep it upcoming") or `went: true`
  // ("yes"), both stored in this one UPDATE, so `trips_went_confirm_exclusive` can never see the
  // pair half-changed. A pending question cannot lose its date (`trips_confirm_needs_date`): that
  // would turn an unanswered plan into a visited place, the accident owner decision D11 forbids, so
  // it is refused rather than silently answered.
  const went = body.went ?? cur.went;
  const needsConfirm = cur.needs_confirm && body.needsConfirm !== false && !went;
  if (needsConfirm && precision === null) return invalid(CONFIRM_NEEDS_DATE_MESSAGE);
  const name = body.name ?? cur.name;
  const note = body.note === undefined ? cur.note : body.note;
  // THREE STATES, decided here and not by SQL: absent keeps the stored budget, `null` clears it,
  // a text sets it. A `COALESCE($7, budget)` would make "clear" impossible, and writing the request
  // value unconditionally would null the budget on a rename, so the merged value is computed first
  // and written whole, as the other fields are.
  const budget = body.budget === undefined ? cur.budget : budgetForColumn(body.budget);
  // TR1u R4: a date the request states is judged on the MERGED period (a patch carrying only `end`, or only `places`, is
  // judged against the stored rest), before anything is written, so a refusal leaves every row and date as it was.
  const datePeriod = datePeriodOf(precision, start, end);
  const today = await pgToday(client);
  // TR1av: an end stated without its start is judged against the stored start, read here under the row lock.
  const stored = body.places !== undefined || cities !== null ? await storedRanges(client, id) : { places: new Map(), cities: new Map() };
  const refused = statedDateRefusal(body.places, cities, stored, datePeriod, today);
  if (refused !== null) return refused;
  // TR1aw: the merged (type, airport), judged before anything is written; both keys absent keep the stored pair as it is.
  const pair = await modeToWrite(body, { mode: cur.trip_mode, airport: cur.departure_airport }, () => homeAirportsIn(client));
  if (!pair.ok) return pair;
  // A CHECK or key violation aborts the transaction; it propagates to `patchTrip`, which answers it
  // after the rollback (`fromPgError`), so nothing of this request is stored.
  await client.query(
    `UPDATE trips SET name = $2, note = $3, precision = $4, start_text = $5, end_text = $6, budget = $7::numeric,
                      went = $8, needs_confirm = $9, trip_mode = $10, departure_airport = $11, updated_at = NOW() WHERE id = $1`,
    [id, name, note, precision, start, end, budget, went, needsConfirm, pair.value.mode, pair.value.airport]);
  if (body.places !== undefined) await replacePlaces(client, id, body.places);
  if (cities !== null) await replaceCities(client, id, cities);
  if (body.memberIds !== undefined) await replaceMembers(client, id, body.memberIds);
  // TR1u R5: a patch that carries any period key may have moved the range under stored dates (lists omitted, or a place
  // resent without `visitedOn` whose kept date the new period no longer admits). Run after both lists are written; a patch
  // with no period key never clears.
  const periodEdited = body.precision !== undefined || body.start !== undefined || body.end !== undefined;
  if (periodEdited) {
    // TR1ay R4: the clear can leave a city's copies in a state the repeat rule forbids until the merge tidies it, so the
    // constraint waits for both steps and is forced again before anything else in this transaction.
    await client.query('SET CONSTRAINTS trip_places_city_repeat DEFERRED');
    await clearStaleDates(client, id, datePeriod, today);
    await mergeClearedCities(client, id);
    await client.query('SET CONSTRAINTS trip_places_city_repeat IMMEDIATE');
  }
  // TV1c (SPEC-TV1c.md Q11): an edit that can change the item's fare searches — its period, its flags, its members
  // (the passenger count) or its places — closes, in this same transaction, every open fare deal of the item whose
  // search the edited item no longer makes, so a Deal mark and a bell entry never outlive their search until the next
  // morning. A rename, a note or a budget changes no search and is left out, so it closes nothing. The fare store
  // owns the rule; nothing about fares is decided here.
  const searchesMayChange = body.precision !== undefined || body.start !== undefined || body.end !== undefined
    || body.went !== undefined || body.needsConfirm !== undefined || body.memberIds !== undefined || body.places !== undefined;
  if (searchesMayChange) await closeStaleTripFareDeals(client, id);
  return { ok: true, value: null };
}

/**
 * Deletes the trip, its lines and its links (the foreign keys cascade); no ledger row is touched.
 * TV1a: its places, members and dismissals cascade too; TV1c: so do its fare watch (`trip_fare_watches`) and that
 * watch's checks, deals and notices.
 */
export async function deleteTrip(id: number): Promise<TripResult<{ id: number }>> {
  const r = await db.query<{ id: number }>('DELETE FROM trips WHERE id = $1 RETURNING id', [id]);
  if (r.rowCount === 0) return notFound();
  log.info('trip deleted', { count: 1 });
  return { ok: true, value: { id } };
}

// ─── Lines ──────────────────────────────────────────────────────────────────────────────────────

/**
 * Adds a planned line. The trip row is locked first, so two concurrent adds cannot both count 49
 * and leave 51; the 51st is refused with nothing stored.
 */
export async function addLine(viewer: GiftViewer, tripId: number, body: TripLineCreateRequest): Promise<TripResult<TripDetail>> {
  const outcome = await inTransaction(async (client): Promise<TripResult<null>> => {
    const trip = await client.query('SELECT id FROM trips WHERE id = $1 FOR UPDATE', [tripId]);
    if (trip.rowCount === 0) return notFound();
    const n = (await client.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM trip_lines WHERE trip_id = $1', [tripId])).rows[0].n;
    if (n >= TRIP_MAX_LINES) return invalid(`A trip holds at most ${TRIP_MAX_LINES} planned items.`);
    try {
      await client.query('INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, $2, $3, $4)',
        [tripId, body.kind, body.label, normaliseEstimate(body.estimate)]);
    } catch (err) {
      return fromPgError(err);
    }
    return { ok: true, value: null };
  });
  return outcome.ok ? detailOrMissing(viewer, tripId) : outcome;
}

/** Changes a line of THIS trip; a line id of another trip is the same 404 as an unknown one. */
export async function patchLine(viewer: GiftViewer, tripId: number, lineId: number, body: TripLinePatchRequest): Promise<TripResult<TripDetail>> {
  try {
    const r = await db.query(
      `UPDATE trip_lines
          SET kind = COALESCE($3, kind), label = COALESCE($4, label), estimate = COALESCE($5::numeric, estimate), updated_at = NOW()
        WHERE id = $1 AND trip_id = $2`,
      [lineId, tripId, body.kind ?? null, body.label ?? null, body.estimate === undefined ? null : normaliseEstimate(body.estimate)]);
    if (r.rowCount === 0) return notFound();
  } catch (err) {
    return fromPgError(err);
  }
  return detailOrMissing(viewer, tripId);
}

/**
 * Deletes a line of THIS trip. Its charges stay on the trip, unplaced: the migration's
 * `ON DELETE SET NULL (line_id)` nulls the line and nothing else, so no link is released here.
 */
export async function deleteLine(viewer: GiftViewer, tripId: number, lineId: number): Promise<TripResult<TripDetail>> {
  const r = await db.query('DELETE FROM trip_lines WHERE id = $1 AND trip_id = $2', [lineId, tripId]);
  if (r.rowCount === 0) return notFound();
  return detailOrMissing(viewer, tripId);
}

// ─── The roll-up (SPEC.md S5, S6) ───────────────────────────────────────────────────────────────

/**
 * The planned total of the trips that START in `year`, beside the Travel category's current annual
 * budget. Each trip counts at its own budget when it has one, else at the sum of its lines (TR1c
 * SPEC.md B6, `plannedForYear`). The lines are summed PER TRIP in a subquery before the join, so the
 * trip row — and the budget on it — appears once, never once per line. The budget is the SUM over every qualifying `Travel` row (`UNIQUE (name, landscape)` allows
 * one per landscape), with `/budget`'s expense filters; no qualifying row is `null`, never `0.00`.
 * Read only: nothing here writes `budget_categories`.
 */
export async function rollup(year: number): Promise<TripRollupResponse> {
  // An undated item has NULL start and end and is dropped by `plannedForYear` (SPEC.md Q14).
  const trips = await db.query<{ start_text: string | null; end_text: string | null; budget: string | null; estimate: string }>(`
    SELECT tr.start_text, tr.end_text, tr.budget::text AS budget, ${money('COALESCE(l.estimate, 0)')} AS estimate
      FROM trips tr
      LEFT JOIN (SELECT trip_id, SUM(estimate) AS estimate FROM trip_lines GROUP BY trip_id) l ON l.trip_id = tr.id`);
  const { planned, tripCount } = plannedForYear(
    trips.rows.map((t) => ({ start: t.start_text, end: t.end_text, budget: t.budget, estimate: t.estimate })), year);
  const budget = (await db.query<{ budget: string | null }>(`
    SELECT ${money('SUM(annual_budget)')} AS budget
      FROM budget_categories
     WHERE name = $1 AND exclude_from_budget = FALSE AND is_income = FALSE`, [TRAVEL_CATEGORY_NAME])).rows[0].budget;
  return { year, planned, tripCount, budget, gap: gapOf(budget, planned) };
}

// ─── Candidates ─────────────────────────────────────────────────────────────────────────────────

/**
 * Travel-category charges this viewer can see, eligible, and on no trip at all, newest first, capped.
 * Not ranked or filtered by the trip's dates: suggesting by date is TR1b.
 */
export async function candidates(viewer: GiftViewer, tripId: number): Promise<TripResult<TripCandidatesResponse>> {
  const trip = await db.query('SELECT id FROM trips WHERE id = $1', [tripId]);
  if (trip.rowCount === 0) return notFound();
  const r = await db.query<{ id: number; date: string; amount: string; merchant: string | null; mapped_category: string | null }>(`
    SELECT t.id, t.date::text AS date, t.amount::text AS amount, COALESCE(t.merchant_name, t.name) AS merchant, t.mapped_category
      FROM ${visibleTransactions(viewer)} t
      JOIN accounts a ON a.id = t.account_id
     WHERE t.gift_masked = FALSE AND t.hidden = FALSE AND t.transfer_group_id IS NULL AND a.track_transactions = TRUE
       AND t.mapped_category = $1
       AND NOT EXISTS (SELECT 1 FROM trip_charges tc WHERE tc.transaction_id = t.id)
     ORDER BY t.date DESC, t.id DESC
     LIMIT ${TRIP_CANDIDATES_CAP}`, [TRAVEL_CATEGORY_NAME]);
  return {
    ok: true,
    value: { candidates: r.rows.map((c) => ({ transactionId: c.id, date: c.date, amount: c.amount, merchant: c.merchant, mappedCategory: c.mapped_category })) },
  };
}

// ─── Suggestions and dismissals (TR1b) ──────────────────────────────────────────────────────────

/**
 * `GET /trips/[id]/suggestions` (TR1b SPEC.md S4, S5): the Travel charges this viewer can see,
 * eligible, on no trip at all and dated inside the trip's window, split by whether a dismissal exists
 * for THIS trip. Both lists are newest first (date, then id, descending — never ranked by closeness to
 * the trip) and capped; `total` counts the undismissed ones before the cap.
 *
 * ONE QUERY, ONE READ PATH. The qualifying rows are read once, through `visibleTransactions(viewer)`
 * with `gift_masked = FALSE`, and the lists and the count are window functions over that one set, so
 * the count can never include a row the list leaves out (a masked row counted would disclose it). The
 * cap is applied per list AFTER the split, so dismissed rows never eat the suggestions' 25 slots.
 * Membership tests (on a trip, dismissed for this trip) are `EXISTS`, never a join, so no row is
 * repeated and `total` is never inflated.
 *
 * The eligibility predicate repeats `candidates`' (TR1a nit N5, deliberately not fixed here): the same
 * four conditions in the same words, so a row suggested here is one `PUT /transactions/[id]/trip`
 * accepts. Landscape and `exclude_from_budget` are not consulted, as TR1a S10.
 */
export async function suggestions(viewer: GiftViewer, tripId: number): Promise<TripResult<TripSuggestionsResponse>> {
  const trip = (await db.query<{ precision: TripPrecision | null; start_text: string | null; end_text: string | null }>(
    'SELECT precision, start_text, end_text FROM trips WHERE id = $1', [tripId])).rows[0];
  if (!trip) return notFound();
  const window = itemSuggestionWindow(trip.precision, trip.start_text, trip.end_text);
  // TV1a (SPEC.md Q13): an undated item has no date to window on. No ledger row is read for it, so
  // nothing can be counted or listed; candidates and manual linking still work as for any item.
  if (window.windowFrom === null) {
    return { ok: true, value: { windowFrom: null, windowTo: null, total: 0, suggestions: [], dismissed: [] } };
  }
  const { windowFrom, windowTo } = window;
  const r = await db.query<{ id: number; date: string; amount: string; merchant: string | null; mapped_category: string | null; dismissed: boolean; n: number }>(`
    WITH waiting AS (
      SELECT t.id, t.date, t.amount, COALESCE(t.merchant_name, t.name) AS merchant, t.mapped_category,
             EXISTS (SELECT 1 FROM trip_dismissals d WHERE d.trip_id = $2 AND d.transaction_id = t.id) AS dismissed
        FROM ${visibleTransactions(viewer)} t
        JOIN accounts a ON a.id = t.account_id
       WHERE t.gift_masked = FALSE AND t.hidden = FALSE AND t.transfer_group_id IS NULL AND a.track_transactions = TRUE
         AND t.mapped_category = $1
         AND NOT EXISTS (SELECT 1 FROM trip_charges tc WHERE tc.transaction_id = t.id)
         AND t.date BETWEEN $3::date AND $4::date
    ), ranked AS (
      SELECT w.*, ROW_NUMBER() OVER (PARTITION BY w.dismissed ORDER BY w.date DESC, w.id DESC) AS rn,
             COUNT(*) OVER (PARTITION BY w.dismissed)::int AS n
        FROM waiting w
    )
    SELECT id, date::text AS date, amount::text AS amount, merchant, mapped_category, dismissed, n
      FROM ranked
     WHERE rn <= ${TRIP_SUGGESTIONS_CAP}
     ORDER BY date DESC, id DESC`, [TRAVEL_CATEGORY_NAME, tripId, windowFrom, windowTo]);
  const item = (c: (typeof r.rows)[number]): TripCandidate =>
    ({ transactionId: c.id, date: c.date, amount: c.amount, merchant: c.merchant, mappedCategory: c.mapped_category });
  const open = r.rows.filter((c) => !c.dismissed);
  return {
    ok: true,
    value: {
      windowFrom, windowTo,
      total: open.length === 0 ? 0 : open[0].n,
      suggestions: open.map(item),
      dismissed: r.rows.filter((c) => c.dismissed).map(item),
    },
  };
}

/**
 * Whether the pair may be touched by `viewer`: an unknown trip, and an unknown OR gift-masked row,
 * are one and the same 404 (whichever is checked, the answer is byte-identical), so the order of the
 * two lookups cannot reveal a masked row. Both run before any eligibility rule (SPEC.md S6).
 */
async function dismissalStanding(viewer: GiftViewer, tripId: number, transactionId: number): Promise<'missing' | 'ineligible' | 'eligible'> {
  const [trip, standing] = await Promise.all([
    db.query('SELECT 1 FROM trips WHERE id = $1', [tripId]),
    rowStanding(viewer, transactionId),
  ]);
  return trip.rowCount === 0 ? 'missing' : standing;
}

/**
 * `PUT /trips/[id]/dismissals/[transactionId]`: "Not this trip". The primary key decides — an insert
 * that does nothing on conflict, never a read-then-insert — so a repeat or five concurrent requests
 * leave exactly one row and all answer 200. A visible row that is hidden, a transfer or untracked is
 * refused (it could never be suggested); there is no category rule, as TR1a has none for links.
 */
export async function putDismissal(viewer: GiftViewer, tripId: number, transactionId: number): Promise<TripResult<TripDismissalResponse>> {
  const standing = await dismissalStanding(viewer, tripId, transactionId);
  if (standing === 'missing') return notFound();
  if (standing === 'ineligible') return invalid('A hidden row, a transfer or a row on an untracked account cannot be dismissed.');
  try {
    await db.query(
      'INSERT INTO trip_dismissals (trip_id, transaction_id) VALUES ($1, $2) ON CONFLICT (trip_id, transaction_id) DO NOTHING',
      [tripId, transactionId]);
  } catch (err) {
    // The trip or the row was deleted between the check and the write: the foreign key refuses it,
    // and the answer is the one an unknown id gets.
    if ((err as { code?: string })?.code === '23503') return notFound();
    throw err;
  }
  return { ok: true, value: { tripId, transactionId, dismissed: true } };
}

/**
 * `DELETE /trips/[id]/dismissals/[transactionId]`: "Suggest again". Removes this one pair and nothing
 * else; 200 also when there was nothing to remove. No eligibility rule, so a dormant dismissal of a row
 * that later became ineligible can still be cleared.
 */
export async function deleteDismissal(viewer: GiftViewer, tripId: number, transactionId: number): Promise<TripResult<TripDismissalResponse>> {
  if ((await dismissalStanding(viewer, tripId, transactionId)) === 'missing') return notFound();
  await db.query('DELETE FROM trip_dismissals WHERE trip_id = $1 AND transaction_id = $2', [tripId, transactionId]);
  return { ok: true, value: { tripId, transactionId, dismissed: false } };
}

// ─── A transaction's link (the sheet's picker) ─────────────────────────────────────────────────

/**
 * How the row `transactionId` stands for `viewer`: missing (no such row, OR masked for this viewer —
 * the same answer, so a masked row's existence never leaks), ineligible (hidden, a transfer, an
 * untracked account), or eligible.
 */
async function rowStanding(viewer: GiftViewer, transactionId: number, q: Queryable = db): Promise<'missing' | 'ineligible' | 'eligible'> {
  const r = (await q.query<{ gift_masked: boolean; eligible: boolean }>(`
    SELECT t.gift_masked,
           (t.hidden = FALSE AND t.transfer_group_id IS NULL AND a.track_transactions = TRUE) AS eligible
      FROM ${visibleTransactions(viewer)} t JOIN accounts a ON a.id = t.account_id
     WHERE t.id = $1`, [transactionId])).rows[0];
  if (!r || r.gift_masked) return 'missing';
  return r.eligible ? 'eligible' : 'ineligible';
}

async function linkOf(transactionId: number, q: Queryable = db): Promise<TripLink | null> {
  const r = (await q.query<{ trip_id: number; trip_name: string; line_id: number | null; line_label: string | null }>(`
    SELECT tc.trip_id, tr.name AS trip_name, tc.line_id, l.label AS line_label
      FROM trip_charges tc JOIN trips tr ON tr.id = tc.trip_id LEFT JOIN trip_lines l ON l.id = tc.line_id
     WHERE tc.transaction_id = $1`, [transactionId])).rows[0];
  return r ? { tripId: r.trip_id, tripName: r.trip_name, lineId: r.line_id, lineLabel: r.line_label } : null;
}

/**
 * The picker's options: every trip with its lines, Upcoming first in S4 order, then Past, capped.
 * TV1a: an undated item is listed (a late charge of a trip whose date nobody typed must still be
 * linkable), at the end of Past, and a `went` or pending item is on its own tab (`itemTab`).
 */
async function pickerOptions(): Promise<TripLinkReadResponse['options']> {
  const [trips, lines, today] = await Promise.all([
    db.query<{ id: number; name: string; precision: TripPrecision | null; start_text: string | null; end_text: string | null; went: boolean; needs_confirm: boolean }>(
      'SELECT id, name, precision, start_text, end_text, went, needs_confirm FROM trips'),
    db.query<{ id: number; trip_id: number; kind: TripLine['kind']; label: string }>(
      'SELECT id, trip_id, kind, label FROM trip_lines ORDER BY id'),
    pgToday(),
  ]);
  const byTrip = new Map<number, { id: number; kind: TripLine['kind']; label: string }[]>();
  for (const l of lines.rows) {
    const list = byTrip.get(l.trip_id) ?? [];
    list.push({ id: l.id, kind: l.kind, label: l.label });
    byTrip.set(l.trip_id, list);
  }
  const keyed = trips.rows.map((t) => {
    const period = itemPeriodOf(t.precision, t.start_text, t.end_text);
    const tab = itemTab({ periodEnd: period.periodEnd, went: t.went, needsConfirm: t.needs_confirm }, today);
    return {
      id: t.id, periodStart: period.periodStart, periodEnd: period.periodEnd, tab,
      option: { id: t.id, name: t.name, periodLabel: period.periodLabel, tab, lines: byTrip.get(t.id) ?? [] },
    };
  });
  return itemPickerOrder(keyed).slice(0, TRIP_PICKER_OPTIONS_CAP).map((k) => k.option);
}

/** `GET /transactions/[id]/trip`. A link on an ineligible row is still shown: a link is never invisible. */
export async function readLink(viewer: GiftViewer, transactionId: number): Promise<TripResult<TripLinkReadResponse>> {
  if ((await rowStanding(viewer, transactionId)) === 'missing') return notFound();
  const [link, options] = await Promise.all([linkOf(transactionId), pickerOptions()]);
  return { ok: true, value: { link, options } };
}

/**
 * `PUT /transactions/[id]/trip`: link, or MOVE, in one statement. The unique key on `transaction_id`
 * decides — an upsert, never a read-then-insert, so two concurrent requests cannot leave the row on
 * two trips. A line of another trip is refused before the write (and the composite foreign key
 * refuses it again should a line move under the request), leaving the previous link as it was. No
 * category rule: the server links a row of any category (SPEC.md S9).
 */
export async function putLink(viewer: GiftViewer, transactionId: number, body: TripLinkPutRequest): Promise<TripResult<TripLink>> {
  const standing = await rowStanding(viewer, transactionId);
  if (standing === 'missing') return notFound();
  if (standing === 'ineligible') return invalid('A hidden row, a transfer or a row on an untracked account cannot be put on a trip.');
  const trip = await db.query('SELECT id FROM trips WHERE id = $1', [body.tripId]);
  if (trip.rowCount === 0) return notFound();
  if (body.lineId !== null) {
    const line = await db.query('SELECT 1 FROM trip_lines WHERE id = $1 AND trip_id = $2', [body.lineId, body.tripId]);
    if (line.rowCount === 0) return invalid('That planned item is not on that trip.');
  }
  try {
    await db.query(
      `INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ($1, $2, $3)
       ON CONFLICT (transaction_id) DO UPDATE SET trip_id = EXCLUDED.trip_id, line_id = EXCLUDED.line_id`,
      [body.tripId, body.lineId, transactionId]);
  } catch (err) {
    const e = err as { code?: string };
    if (e?.code === '23503') return invalid('That planned item is not on that trip.');
    throw err;
  }
  const link = await linkOf(transactionId);
  return link ? { ok: true, value: link } : notFound();
}

/** `DELETE /transactions/[id]/trip`: the link goes, the row stays; no link is 200 with nothing changed. */
export async function deleteLink(viewer: GiftViewer, transactionId: number): Promise<TripResult<{ link: null }>> {
  if ((await rowStanding(viewer, transactionId)) === 'missing') return notFound();
  await db.query('DELETE FROM trip_charges WHERE transaction_id = $1', [transactionId]);
  return { ok: true, value: { link: null } };
}
