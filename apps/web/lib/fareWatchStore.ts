// Fare watching (FW1, re-keyed to the travel item by TV1c) — THE STORE. Every read and write of the six fare tables
// (migrations/1794500000000_fare_watch.sql, re-keyed by migrations/1794700000000_trip_fare_watch.sql) goes through this
// file: the household's home airports, the watch on a travel item (a `trips` row), the per-item summaries, the detail
// read behind the dialog, the alert card's open deals, and, for the daily step in `lib/fareWatch.ts`, the run's inputs,
// the monthly cap counter, the recording of a check with its deal decisions, and the push notices.
//
// ─── NO CLOCK BUT THE DATABASE'S ──────────────────────────────────────────────────────────────
//
// Every "today", "past", "age", "days to outbound" and month decision reads Postgres's CURRENT_DATE as
// 'YYYY-MM-DD' inside the statement or transaction that decides, and hands it to the contract's pure
// functions (`planFareSearches`, `fareCheckDue`) and to `tripFareWatchable`. No JS clock is read here, so
// the page, the routes, the job and the tests share one calendar whatever the server's time zone.
//
// ─── "LATEST" IS AN EXPLICIT ORDER ────────────────────────────────────────────────────────────
//
// `fare_checks` is append-only. The latest check of a search is the first row by
// `(checked_at DESC, id DESC)`, written out in every read that needs it (a `DISTINCT ON` with that
// ORDER BY, or an ORDER BY with LIMIT); `id` breaks ties between checks recorded in the same instant.
// Nothing here depends on the order rows were inserted in or on what a bare SELECT happens to return.
//
// ─── ONE DEFINITION OF A SEARCH ───────────────────────────────────────────────────────────────
//
// The searches a watch asks for are `planFareSearches` (contract) over the item's START text, the watch,
// the item's member count and today's home airports — but only while the item is WATCHABLE
// (`tripFareWatchable`, SPEC-TV1c.md Q5: a day or a month, not past, not `went`, not awaiting "Did you
// go?"). The planner does not know those flags; this file asks first, in one place (`currentSearches`),
// so the job, the summary, the stale-deal close, the card and the push can never disagree about which
// item is searched. The job uses the searches to decide what to send; the summary uses them to decide
// which search keys are CURRENT, so an edited watch or item (nights, airports, members, the item's date)
// starts a fresh lineage on the line the moment it is saved. The item's end day is never read for a
// search (Q3): the return is the outbound day plus the watch's nights. The member count is a scalar
// subquery (`count(*)` over the item's `trip_members` rows), never a JOIN, so an item with three places
// and three members is never multiplied into nine passengers or into two summaries (Q4).
//
// ─── A DEAL LIVES ONLY AS LONG AS ITS SEARCH IS CURRENT (G3 A3b) ──────────────────────────────
//
// A deal belongs to one search key. Once that key stops being one of the watch's current searches (its
// outbound day is today or past, the item's date, members or flags or the watch were edited, or the home
// airports changed) nothing will ever check it again, so nothing would ever close it: the line would keep
// its Deal mark, the bell would count it, and a user who subscribes later would be pinged for a departure
// already gone. `closeStaleDeals` closes every open deal whose key is not current, one UPDATE per watch.
// It runs in the same transaction as a watch write, a home-airports write and an item edit that can change
// the searches (`closeStaleTripFareDeals`, called by `tripsStore.patchTrip`, Q11), so the deal goes the
// moment its search does, and at the start of the daily step for every watch, which is what retires a key
// that merely aged out. Closing is silent: a closed deal is never announced. It never sends a request; it
// only reads the tables and the contract's planner.
//
// ─── A WATCH WRITE IS AN UPSERT ON trip_id ────────────────────────────────────────────────────
//
// `INSERT ... ON CONFLICT (trip_id) DO UPDATE`, never a delete followed by an insert, so a replace keeps the
// watch's own id and with it its checks and deals (TV1d-R6 asserts a re-PUT keeps them). TV1c chose the upsert
// first for a provenance row that referenced the watch (CONTRACT.md, TV1c deviation 1); that table went with the
// old place model in TV1d, and the upsert stays for the checks and deals.
//
// ─── NO LEDGER DATA ───────────────────────────────────────────────────────────────────────────
//
// The fare tables, the item's own row (`trips`: its name, period columns and two flags), `trip_members` (a
// count only), `users` (for the push recipients) and nothing else. No ledger row is read or written and no
// money figure of an item is touched, so the routes and the fare block stay `no-transaction-data`.

import db from './db';
import type { TripPrecision } from '@b8/contracts/trips';
import {
  FARE_HISTORY_LIMIT,
  decideFareDeals,
  planFareSearches,
  type FareAlertDeal,
  type FareCheck,
  type FareDeal,
  type FareDealKind,
  type FareSearch,
  type FareSettingsResponse,
  type FareSummaries,
  type FareSummary,
  type FareWatch,
  type FareWatchDeleteResponse,
  type FareWatchDetailResponse,
  type FareWatchRequest,
  type FareWatchResponse,
} from '@b8/contracts/fares';
import type { TripFailure, TripResult } from './tripsStore';
import { itemPeriodOf } from './domain/travelItems';
import { FARE_NEEDS_DATE_SENTENCE, tripFareWatchable } from './travel/travelPage';
import type { FareSearchOutcome } from './fares/serpApi';

/** Anything that runs a query: the pool, or one client inside a transaction. */
type Queryable = { query: typeof db.query };

/**
 * The refusals of a watch write (SPEC-TV1c.md Q6), in the order they are tried, each a fixed sentence. The page shows
 * the first one as its own sentence on a year item (Q12 S3), so the route and the page cannot word it twice.
 */
export const FARE_NEEDS_DATE_MESSAGE = FARE_NEEDS_DATE_SENTENCE;
export const FARE_TRIP_PAST_MESSAGE = 'This trip is already in the past.';
export const FARE_DESTINATION_HOME_MESSAGE = 'A destination cannot also be a home airport.';

const notFound = (): TripFailure => ({ ok: false, code: 'NOT_FOUND' });
const invalid = (message: string): TripFailure => ({ ok: false, code: 'INVALID_INPUT', message });

/** A refusal carried out of a transaction so it rolls back and the route still answers 400. */
class Refusal extends Error {
  constructor(readonly result: TripFailure) { super('refused'); }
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

const READ_ONLY = 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY';

/**
 * What every fare read needs of the item `t`: its period columns as stored (`start_text` is 'YYYY-MM-DD' for a day,
 * 'YYYY-MM' for a month, 'YYYY' for a year, NULL when undated, exactly the text the planner takes) and its two flags.
 */
const ITEM_COLUMNS = 't.precision, t.start_text, t.end_text, t.went, t.needs_confirm';
/** The item's member count, as a scalar subquery (see the header). */
const MEMBER_COUNT = '(SELECT count(*)::int FROM trip_members m WHERE m.trip_id = t.id)';

/** The item columns `ITEM_COLUMNS` reads. */
interface ItemFlags {
  precision: TripPrecision | null;
  start_text: string | null;
  end_text: string | null;
  went: boolean;
  needs_confirm: boolean;
}

/** Whether the item may be searched on `today` (Q5): the one rule, `tripFareWatchable`, over the stored columns. */
function watchableOn(item: ItemFlags, today: string): boolean {
  const period = itemPeriodOf(item.precision, item.start_text, item.end_text);
  return tripFareWatchable({ precision: item.precision, periodEnd: period.periodEnd, went: item.went, needsConfirm: item.needs_confirm }, today);
}

async function todayOf(q: Queryable): Promise<string> {
  return (await q.query<{ today: string }>(`SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD') AS today`)).rows[0].today;
}

/**
 * The stored home airports. `lock` holds the settings row FOR SHARE until commit, used by the watch write:
 * a concurrent home-airports write then waits for it (or it for that write), so the stale-deal close of
 * each sees the other's committed state and the two can never close against a mix of old and new.
 */
async function homeAirportsOf(q: Queryable, lock = false): Promise<string[]> {
  const r = await q.query<{ home_airports: string[] }>(`SELECT home_airports FROM fare_settings WHERE singleton${lock ? ' FOR SHARE' : ''}`);
  return r.rows[0]?.home_airports ?? [];
}

// ─── Settings ────────────────────────────────────────────────────────────────────────────────

/** The server-side facts the settings answer carries besides the stored list; `lib/fareWatch.ts` reads them. */
export interface FareServerFacts { configured: boolean; cap: number }

async function settingsOf(q: Queryable, facts: FareServerFacts): Promise<FareSettingsResponse> {
  const homeAirports = await homeAirportsOf(q);
  const r = await q.query<{ month: string; used: number }>(
    `SELECT to_char(CURRENT_DATE, 'YYYY-MM') AS month,
            COALESCE((SELECT used FROM fare_search_usage WHERE month = date_trunc('month', CURRENT_DATE)::date), 0)::int AS used`);
  return { homeAirports, configured: facts.configured, month: r.rows[0].month, used: Number(r.rows[0].used), cap: facts.cap };
}

/** What `GET /fares/settings` answers and what /travel shows. Home airports empty when none are set. */
export async function loadFareSettings(facts: FareServerFacts): Promise<FareSettingsResponse> {
  return inTransaction(READ_ONLY, (q) => settingsOf(q, facts));
}

/**
 * Replaces the home airports (stored ascending; the request schema has already trimmed, upper-cased and
 * refused duplicates) and answers the settings. The list is replaced, never emptied: the schema refuses
 * an empty list before this is called.
 */
export async function saveHomeAirports(codes: readonly string[], facts: FareServerFacts): Promise<FareSettingsResponse> {
  const sorted = [...codes].sort();
  return inTransaction('BEGIN', async (q) => {
    await q.query(
      `INSERT INTO fare_settings (singleton, home_airports) VALUES (TRUE, $1::text[])
       ON CONFLICT (singleton) DO UPDATE SET home_airports = EXCLUDED.home_airports`, [sorted]);
    // New home airports change the departure ids, and so the search keys, of every watch (A3b).
    const watches = (await q.query<SummaryWatchRow>(`${SUMMARY_WATCHES} ORDER BY w.trip_id`)).rows;
    await closeStaleDeals(q, watches, await todayOf(q), sorted);
    return settingsOf(q, facts);
  });
}

// ─── The watch ───────────────────────────────────────────────────────────────────────────────

interface WatchRow { trip_id: number; destinations: string[]; nights: number; target_price: number | null }

const watchOf = (r: WatchRow): FareWatch => ({
  tripId: Number(r.trip_id),
  destinations: r.destinations,
  nights: Number(r.nights),
  targetPrice: r.target_price === null ? null : Number(r.target_price),
});

/**
 * `PUT /trips/[id]/fare-watch` — creates or replaces the watch of an item, as an upsert on `trip_id` (see the
 * header). The item row is held FOR KEY SHARE until commit, so it cannot be deleted between the checks and the
 * write, and the refusals are judged inside the same transaction as the write. Refused, in order (Q6): an absent
 * item (404); an undated or year item (`FARE_NEEDS_DATE_MESSAGE`); an item that is otherwise not watchable — past,
 * `went`, or awaiting "Did you go?" (`FARE_TRIP_PAST_MESSAGE`); a destination that is also a stored home airport.
 * Each is 400 with its fixed sentence and stores nothing. A replace keeps the watch's checks and deals: a changed
 * search makes new search keys, which start new lineages, and the old keys' open deals close in this transaction.
 */
export async function putFareWatch(tripId: number, body: FareWatchRequest): Promise<TripResult<FareWatchResponse>> {
  try {
    const watch = await inTransaction('BEGIN', async (q) => {
      const item = (await q.query<ItemFlags & { today: string }>(
        `SELECT ${ITEM_COLUMNS}, to_char(CURRENT_DATE, 'YYYY-MM-DD') AS today
           FROM trips t WHERE t.id = $1 FOR KEY SHARE`, [tripId])).rows[0];
      if (!item) throw new Refusal(notFound());
      if (item.precision !== 'day' && item.precision !== 'month') throw new Refusal(invalid(FARE_NEEDS_DATE_MESSAGE));
      if (!watchableOn(item, item.today)) throw new Refusal(invalid(FARE_TRIP_PAST_MESSAGE));
      const home = await homeAirportsOf(q, true);
      if (body.destinations.some((d) => home.includes(d))) throw new Refusal(invalid(FARE_DESTINATION_HOME_MESSAGE));
      const r = await q.query<WatchRow>(
        `INSERT INTO trip_fare_watches (trip_id, destinations, nights, target_price) VALUES ($1, $2::text[], $3, $4)
         ON CONFLICT (trip_id) DO UPDATE SET destinations = EXCLUDED.destinations, nights = EXCLUDED.nights,
                                             target_price = EXCLUDED.target_price, updated_at = NOW()
         RETURNING trip_id, destinations, nights, target_price`,
        [tripId, [...body.destinations].sort(), body.nights, body.targetPrice]);
      // The edited watch's old search keys are no longer current: their open deals close now (A3b).
      const stored = (await q.query<SummaryWatchRow>(`${SUMMARY_WATCHES} WHERE w.trip_id = $1`, [tripId])).rows;
      await closeStaleDeals(q, stored, item.today, home);
      return watchOf(r.rows[0]);
    });
    return { ok: true, value: { watch } };
  } catch (err) {
    if (err instanceof Refusal) return err.result;
    throw err;
  }
}

/**
 * `DELETE /trips/[id]/fare-watch` — allowed in every state of the item and idempotent (`removed: false` for an item
 * with no watch and for an absent item); its checks, deals and notices go by cascade, the item stays.
 */
export async function deleteFareWatch(tripId: number): Promise<FareWatchDeleteResponse> {
  const r = await db.query('DELETE FROM trip_fare_watches WHERE trip_id = $1', [tripId]);
  return { removed: (r.rowCount ?? 0) > 0 };
}

// ─── Summaries (FW1 SPEC.md Q8, SPEC-TV1c.md Q9) ─────────────────────────────────────────────

interface SummaryWatchRow extends WatchRow, ItemFlags { members: number }

const SUMMARY_WATCHES = `SELECT w.trip_id, w.destinations, w.nights, w.target_price, ${ITEM_COLUMNS}, ${MEMBER_COUNT} AS members
                           FROM trip_fare_watches w JOIN trips t ON t.id = w.trip_id`;

/**
 * The current searches of a watch: none while its item is not watchable (Q5, Q7: the watch row and its history stay,
 * the searches stop), otherwise the planner's over the item's start text and today's home airports. A year or undated
 * item never reaches the planner here, and the planner would answer it with no search rather than throw anyway.
 */
function currentPlan(w: SummaryWatchRow, today: string, home: readonly string[]): { overlap: boolean; searches: FareSearch[] } {
  if (!watchableOn(w, today)) return { overlap: false, searches: [] };
  return planFareSearches({ today, planDate: w.start_text, nights: Number(w.nights), members: Number(w.members), homeAirports: home, destinations: w.destinations });
}
const currentSearches = (w: SummaryWatchRow, today: string, home: readonly string[]): FareSearch[] => currentPlan(w, today, home).searches;

/**
 * The item-level close of Q11, for `tripsStore.patchTrip`: inside the edit's own transaction (`q` is its client, the
 * item row already held FOR UPDATE), every open deal of item `tripId` whose search key the edited item no longer
 * makes is closed. Reads the home airports FOR SHARE, as a watch write does, so it cannot interleave with a
 * home-airports write. An item with no watch closes nothing. Returns how many deals it closed.
 */
export async function closeStaleTripFareDeals(q: Queryable, tripId: number): Promise<number> {
  const watches = (await q.query<SummaryWatchRow>(`${SUMMARY_WATCHES} WHERE w.trip_id = $1`, [tripId])).rows;
  if (watches.length === 0) return 0;
  const home = await homeAirportsOf(q, true);
  return closeStaleDeals(q, watches, await todayOf(q), home);
}

/**
 * Closes every open deal of the given watches whose search key is not among the watch's current ones
 * (see the header), one UPDATE per watch, and returns how many it closed. A watch with no current search
 * (its item is not watchable, every date is beyond the horizon, its destinations cover every home airport,
 * or no home airport is set) has all its open deals closed: `NOT (key = ANY('{}'))` is true. Nothing is
 * sent and nothing is announced. Watches are taken in the order given, which every caller makes trip id
 * ascending, so two closes running at once lock deal rows in the same order.
 */
async function closeStaleDeals(q: Queryable, watches: readonly SummaryWatchRow[], today: string, home: readonly string[]): Promise<number> {
  let closed = 0;
  for (const w of watches) {
    const keys = currentSearches(w, today, home).map((s) => s.searchKey);
    const r = await q.query(
      `UPDATE fare_deals SET closed_at = NOW()
        WHERE trip_id = $1 AND closed_at IS NULL AND NOT (search_key = ANY($2::text[]))`, [Number(w.trip_id), keys]);
    closed += r.rowCount ?? 0;
  }
  return closed;
}

/**
 * The daily step's close (A3b): every watch, against Postgres's today and the stored home airports, in one
 * transaction. Runs before the step looks at the key or the cap, so a key that aged out is retired even on
 * a server with no key set, and before the push, so a stale deal is never announced.
 */
export async function closeStaleFareDeals(): Promise<number> {
  return inTransaction('BEGIN', async (q) => {
    const today = await todayOf(q);
    const home = await homeAirportsOf(q);
    const watches = (await q.query<SummaryWatchRow>(`${SUMMARY_WATCHES} ORDER BY w.trip_id`)).rows;
    return closeStaleDeals(q, watches, today, home);
  });
}

/**
 * The summary of each given watch, in one snapshot. Per current search key, its latest `ok` check; the
 * current fare is the lowest of those prices, a tie going to the earlier outbound day; its age is whole
 * days from that check's `checked_on` to today. `lastFailed` is whether the watch's newest attempt of any
 * key failed; `deal` whether any deal of the watch is open.
 */
async function summarize(q: Queryable, watches: readonly SummaryWatchRow[], today: string, home: readonly string[]): Promise<Map<number, FareSummary>> {
  const out = new Map<number, FareSummary>();
  if (watches.length === 0) return out;
  const ids = watches.map((w) => Number(w.trip_id));
  const [latestOk, newest, deals] = await Promise.all([
    q.query<{ trip_id: number; search_key: string; price: number; outbound: string; age: number }>(
      `SELECT DISTINCT ON (trip_id, search_key) trip_id, search_key, price, to_char(outbound_date, 'YYYY-MM-DD') AS outbound,
              (CURRENT_DATE - checked_on)::int AS age
         FROM fare_checks WHERE trip_id = ANY($1::int[]) AND status = 'ok'
        ORDER BY trip_id, search_key, checked_at DESC, id DESC`, [ids]),
    q.query<{ trip_id: number; status: string }>(
      `SELECT DISTINCT ON (trip_id) trip_id, status FROM fare_checks WHERE trip_id = ANY($1::int[])
        ORDER BY trip_id, checked_at DESC, id DESC`, [ids]),
    q.query<{ trip_id: number }>(`SELECT DISTINCT trip_id FROM fare_deals WHERE trip_id = ANY($1::int[]) AND closed_at IS NULL`, [ids]),
  ]);
  const okByKey = new Map(latestOk.rows.map((r) => [`${Number(r.trip_id)} ${r.search_key}`, r]));
  const failedTrips = new Set(newest.rows.filter((r) => r.status === 'failed').map((r) => Number(r.trip_id)));
  const dealTrips = new Set(deals.rows.map((r) => Number(r.trip_id)));
  for (const w of watches) {
    const tripId = Number(w.trip_id);
    let best: { price: number; outbound: string; age: number } | null = null;
    for (const s of currentSearches(w, today, home)) {
      const r = okByKey.get(`${tripId} ${s.searchKey}`);
      if (!r) continue;
      const price = Number(r.price);
      if (best === null || price < best.price || (price === best.price && r.outbound < best.outbound)) {
        best = { price, outbound: r.outbound, age: Number(r.age) };
      }
    }
    out.set(tripId, {
      price: best === null ? null : best.price,
      ageDays: best === null ? null : best.age,
      deal: dealTrips.has(tripId),
      lastFailed: failedTrips.has(tripId),
    });
  }
  return out;
}

/** A summary per WATCHED item, keyed by the trip id as text (Q9). An unwatched item has no key. Page data, not a route. */
export async function loadFareSummaries(): Promise<FareSummaries> {
  return inTransaction(READ_ONLY, async (q) => {
    const today = await todayOf(q);
    const home = await homeAirportsOf(q);
    const watches = (await q.query<SummaryWatchRow>(`${SUMMARY_WATCHES} ORDER BY w.trip_id`)).rows;
    const map = await summarize(q, watches, today, home);
    const out: FareSummaries = {};
    for (const [tripId, summary] of map) out[String(tripId)] = summary;
    return out;
  });
}

// ─── The detail read ─────────────────────────────────────────────────────────────────────────

interface CheckRow {
  id: string; search_key: string; outbound: string; ret: string; adults: number; departure_ids: string; arrival_ids: string;
  checked_on: string; status: FareCheck['status']; failure: FareCheck['failure']; price: number | null; airlines: string | null;
  stops: number | null; price_level: string | null; typical_low: number | null; typical_high: number | null;
}

const num = (v: number | string | null): number | null => (v === null ? null : Number(v));

const checkOf = (r: CheckRow): FareCheck => ({
  id: Number(r.id), searchKey: r.search_key, outboundDate: r.outbound, returnDate: r.ret, adults: Number(r.adults),
  departureIds: r.departure_ids, arrivalIds: r.arrival_ids, checkedOn: r.checked_on, status: r.status, failure: r.failure,
  price: num(r.price), airlines: r.airlines, stops: num(r.stops), priceLevel: r.price_level,
  typicalLow: num(r.typical_low), typicalHigh: num(r.typical_high),
});

/**
 * `GET /trips/[id]/fare-watch`, allowed in every state of the item. `null` only when the item does not exist (the
 * route's 404). With no watch: everything empty. With one: the watch, its summary, its newest `FARE_HISTORY_LIMIT`
 * checks by `(checked_at, id)` descending, and its open deals, newest first. The stored failure is the fixed class
 * word; no error text exists to be returned.
 */
export async function loadFareWatchDetail(tripId: number): Promise<FareWatchDetailResponse | null> {
  return inTransaction(READ_ONLY, async (q) => {
    if ((await q.query('SELECT 1 FROM trips WHERE id = $1', [tripId])).rowCount === 0) return null;
    const watches = (await q.query<SummaryWatchRow>(`${SUMMARY_WATCHES} WHERE w.trip_id = $1`, [tripId])).rows;
    if (watches.length === 0) return { watch: null, current: null, checks: [], deals: [] };
    const today = await todayOf(q);
    const home = await homeAirportsOf(q);
    const current = (await summarize(q, watches, today, home)).get(tripId) ?? null;
    const checks = await q.query<CheckRow>(
      `SELECT id::text, search_key, to_char(outbound_date, 'YYYY-MM-DD') AS outbound, to_char(return_date, 'YYYY-MM-DD') AS ret,
              adults, departure_ids, arrival_ids, to_char(checked_on, 'YYYY-MM-DD') AS checked_on, status, failure, price,
              airlines, stops, price_level, typical_low, typical_high
         FROM fare_checks WHERE trip_id = $1 ORDER BY checked_at DESC, id DESC LIMIT $2`, [tripId, FARE_HISTORY_LIMIT]);
    const deals = await q.query<{ id: string; kind: FareDealKind; search_key: string; price: number; opened_on: string }>(
      `SELECT id::text, kind, search_key, price, to_char(opened_at::date, 'YYYY-MM-DD') AS opened_on
         FROM fare_deals WHERE trip_id = $1 AND closed_at IS NULL ORDER BY opened_at DESC, id DESC`, [tripId]);
    return {
      watch: watchOf(watches[0]),
      current,
      checks: checks.rows.map(checkOf),
      deals: deals.rows.map((d): FareDeal => ({ id: Number(d.id), kind: d.kind, searchKey: d.search_key, price: Number(d.price), openedOn: d.opened_on })),
    };
  });
}

// ─── The alert card (FW1 SPEC.md Q6, SPEC-TV1c.md Q9) ────────────────────────────────────────

/**
 * The open deals the dashboard's bell shows, newest first by `(opened_at, id)`: only of items that are watchable
 * today (`watchableOn` against Postgres's today, the same rule the job and the summary use), each with the ITEM'S
 * NAME as its label, the price, the kind and the whole days since the check that opened it. Empty when nothing is
 * open. A `went`, past, undated, year or "Did you go?" item's deal is left out even before the daily close retires it.
 */
export async function loadFareDealAlerts(): Promise<FareAlertDeal[]> {
  return inTransaction(READ_ONLY, async (q) => {
    const today = await todayOf(q);
    const r = await q.query<ItemFlags & { id: string; trip_id: number; kind: FareDealKind; price: number; since: number; name: string }>(
      `SELECT d.id::text, d.trip_id, d.kind, d.price, (CURRENT_DATE - c.checked_on)::int AS since, t.name, ${ITEM_COLUMNS}
         FROM fare_deals d
         JOIN fare_checks c ON c.id = d.check_id
         JOIN trips t ON t.id = d.trip_id
        WHERE d.closed_at IS NULL
        ORDER BY d.opened_at DESC, d.id DESC`);
    const out: FareAlertDeal[] = [];
    for (const row of r.rows) {
      if (!watchableOn(row, today)) continue;
      out.push({ id: Number(row.id), tripId: Number(row.trip_id), placeLabel: row.name, kind: row.kind, price: Number(row.price), daysSince: Math.max(0, Number(row.since)) });
    }
    return out;
  });
}

// ─── The daily run ───────────────────────────────────────────────────────────────────────────

/** One search the run may send, with what the order and the cadence need. */
export interface FareRunSearch extends FareSearch {
  tripId: number;
  /** Whole days from the search's latest attempt (any status) to today, or null when it has none. */
  daysSinceLastAttempt: number | null;
}

export interface FareRunState {
  today: string;
  homeAirports: string[];
  /** Every current search of every watch, before the cadence filter. Overlapping watches contribute none. */
  searches: FareRunSearch[];
  /** How many watches were skipped because every home airport is also one of their destinations. */
  overlapping: number;
}

/**
 * The run's inputs in one snapshot: today, the home airports, and each watch's current searches (none for an
 * item that is not watchable) with the days since that search's latest attempt (the first row by `(checked_at, id)` descending, its
 * `checked_on` counted on Postgres's calendar).
 */
export async function loadFareRun(): Promise<FareRunState> {
  return inTransaction(READ_ONLY, async (q) => {
    const today = await todayOf(q);
    const homeAirports = await homeAirportsOf(q);
    const watches = (await q.query<SummaryWatchRow>(`${SUMMARY_WATCHES} ORDER BY w.trip_id`)).rows;
    const latest = await q.query<{ trip_id: number; search_key: string; since: number }>(
      `SELECT DISTINCT ON (trip_id, search_key) trip_id, search_key, (CURRENT_DATE - checked_on)::int AS since
         FROM fare_checks ORDER BY trip_id, search_key, checked_at DESC, id DESC`);
    const sinceByKey = new Map(latest.rows.map((r) => [`${Number(r.trip_id)} ${r.search_key}`, Number(r.since)]));
    const searches: FareRunSearch[] = [];
    let overlapping = 0;
    for (const w of watches) {
      // A watch whose item is not watchable contributes no search and is not counted as overlapping (Q5, Q7).
      const plan = currentPlan(w, today, homeAirports);
      if (plan.overlap) overlapping++;
      const tripId = Number(w.trip_id);
      for (const s of plan.searches) {
        const since = sinceByKey.get(`${tripId} ${s.searchKey}`);
        searches.push({ ...s, tripId, daysSinceLastAttempt: since === undefined ? null : since });
      }
    }
    return { today, homeAirports, searches, overlapping };
  });
}

/**
 * Takes one slot of this month's cap, atomically, BEFORE a request is sent: the counter row of the
 * database's current month is created at 1 or incremented by 1, and only while `used` is below `cap`.
 * True when the slot was taken. A cap of 0 never takes one. The counter belongs to no watch, so deleting
 * or re-creating watches cannot reset it, and a request that then fails keeps its slot.
 */
export async function reserveFareSearch(cap: number): Promise<boolean> {
  const r = await db.query(
    `INSERT INTO fare_search_usage AS u (month, used)
     SELECT date_trunc('month', CURRENT_DATE)::date, 1 WHERE $1::int > 0
     ON CONFLICT (month) DO UPDATE SET used = u.used + 1 WHERE u.used < $1::int
     RETURNING used`, [cap]);
  return (r.rowCount ?? 0) > 0;
}

/**
 * Records one attempt and, for an `ok` one, decides its deals (contract `decideFareDeals`) in the same
 * transaction: the earlier `ok` prices of the same search key, its open deals (held FOR UPDATE) and the
 * watch's target are read, the deals to close are closed BEFORE the new ones are inserted (the partial
 * unique index allows one open deal per item, kind and search key), and the new ones carry the check's
 * price. Returns how many deals were opened. A watch deleted meanwhile makes the insert fail on its
 * foreign key and nothing is written.
 */
export async function recordFareCheck(search: FareRunSearch, outcome: FareSearchOutcome): Promise<{ opened: number }> {
  return inTransaction('BEGIN', async (q) => {
    const ok = outcome.status === 'ok' ? outcome : null;
    const inserted = await q.query<{ id: string }>(
      `INSERT INTO fare_checks (trip_id, search_key, outbound_date, return_date, adults, departure_ids, arrival_ids, status, failure,
                                price, airlines, stops, price_level, typical_low, typical_high)
       VALUES ($1, $2, $3::date, $4::date, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING id::text`,
      [search.tripId, search.searchKey, search.outboundDate, search.returnDate, search.adults, search.departureIds, search.arrivalIds,
        outcome.status, outcome.status === 'failed' ? outcome.failure : null,
        ok?.price ?? null, ok?.airlines ?? null, ok?.stops ?? null, ok?.priceLevel ?? null, ok?.typicalLow ?? null, ok?.typicalHigh ?? null]);
    if (ok === null) return { opened: 0 };
    const checkId = inserted.rows[0].id;
    const target = (await q.query<{ target_price: number | null }>(
      'SELECT target_price FROM trip_fare_watches WHERE trip_id = $1 FOR SHARE', [search.tripId])).rows[0]?.target_price ?? null;
    const prior = await q.query<{ price: number }>(
      `SELECT price FROM fare_checks WHERE trip_id = $1 AND search_key = $2 AND status = 'ok' AND id <> $3::bigint`,
      [search.tripId, search.searchKey, checkId]);
    const open = await q.query<{ kind: FareDealKind; price: number }>(
      `SELECT kind, price FROM fare_deals WHERE trip_id = $1 AND search_key = $2 AND closed_at IS NULL FOR UPDATE`,
      [search.tripId, search.searchKey]);
    const decision = decideFareDeals({
      check: { searchKey: search.searchKey, status: 'ok', price: ok.price, priceLevel: ok.priceLevel },
      prior: prior.rows.map((p) => ({ searchKey: search.searchKey, price: Number(p.price) })),
      targetPrice: target === null ? null : Number(target),
      openDeals: open.rows.map((d) => ({ searchKey: search.searchKey, kind: d.kind, price: Number(d.price) })),
    });
    if (decision.close.length > 0) {
      await q.query(
        `UPDATE fare_deals SET closed_at = NOW() WHERE trip_id = $1 AND search_key = $2 AND closed_at IS NULL AND kind = ANY($3::text[])`,
        [search.tripId, search.searchKey, decision.close]);
    }
    for (const d of decision.open) {
      await q.query('INSERT INTO fare_deals (trip_id, kind, search_key, check_id, price) VALUES ($1, $2, $3, $4::bigint, $5)',
        [search.tripId, d.kind, search.searchKey, checkId, d.price]);
    }
    return { opened: decision.open.length };
  });
}

// ─── Push notices ────────────────────────────────────────────────────────────────────────────

/**
 * For every active (non-revoked) user, the ids of the open deals with no notice for that user, ascending.
 * A user with none is absent. A revoked user is never a recipient. A deal of an item that is not watchable
 * today is left out, as the alert card leaves it out (`watchableOn` against Postgres's today, the card's
 * rule): the daily close has normally retired it already, and this keeps a ping from ever announcing a deal
 * the card would hide, whatever order the two ran in.
 */
export async function pendingFareNotices(): Promise<Map<number, number[]>> {
  const r = await db.query<ItemFlags & { user_id: number; deal_id: string; today: string }>(
    `SELECT u.id AS user_id, d.id::text AS deal_id, ${ITEM_COLUMNS}, to_char(CURRENT_DATE, 'YYYY-MM-DD') AS today
       FROM users u
       JOIN fare_deals d ON d.closed_at IS NULL
       JOIN trips t ON t.id = d.trip_id
      WHERE u.revoked_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM fare_deal_notices n WHERE n.deal_id = d.id AND n.user_id = u.id)
      ORDER BY u.id, d.id`);
  const out = new Map<number, number[]>();
  for (const row of r.rows) {
    if (!watchableOn(row, row.today)) continue;
    const userId = Number(row.user_id);
    const ids = out.get(userId);
    if (ids === undefined) out.set(userId, [Number(row.deal_id)]);
    else ids.push(Number(row.deal_id));
  }
  return out;
}

/** Records that `dealIds` reached `userId`; a notice already present is skipped, never doubled. */
export async function recordFareNotices(userId: number, dealIds: readonly number[]): Promise<number> {
  if (dealIds.length === 0) return 0;
  const r = await db.query(
    `INSERT INTO fare_deal_notices (deal_id, user_id) SELECT d, $2::int FROM unnest($1::bigint[]) AS d
     ON CONFLICT ON CONSTRAINT fare_deal_notices_pkey DO NOTHING`, [dealIds, userId]);
  return r.rowCount ?? 0;
}

// ─── The fare line of one travel item ─────────────────────────────────────────────────────────

/**
 * The summary of the fare watch of travel item `tripId`, or `null` when the item has no watch. Page data for
 * `/travel/[id]`: the same `summarize` every other read uses, in one snapshot, so the fare, its age and the Deal mark
 * are exactly what `loadFareSummaries` holds for the item. Whether to DRAW the block (an upcoming item only, and in
 * which state) is the page's; nothing is written here and no deal is closed.
 */
export async function loadTripFareSummary(tripId: number): Promise<FareSummary | null> {
  return inTransaction(READ_ONLY, async (q) => {
    const today = await todayOf(q);
    const home = await homeAirportsOf(q);
    const watches = (await q.query<SummaryWatchRow>(`${SUMMARY_WATCHES} WHERE w.trip_id = $1`, [tripId])).rows;
    if (watches.length === 0) return null;
    const map = await summarize(q, watches, today, home);
    return map.get(tripId) ?? null;
  });
}
