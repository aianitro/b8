// Fare watching (FW1) — THE STORE. Every read and write of the six fare tables
// (migrations/1794500000000_fare_watch.sql) goes through this file: the household's home airports, the
// watch on a planned visit, the page's per-plan summaries, the detail read behind the dialog, the alert
// card's open deals, and, for the daily step in `lib/fareWatch.ts`, the run's inputs, the monthly cap
// counter, the recording of a check with its deal decisions, and the push notices.
//
// ─── NO CLOCK BUT THE DATABASE'S ──────────────────────────────────────────────────────────────
//
// Every "today", "past", "age", "days to outbound" and month decision reads Postgres's CURRENT_DATE as
// 'YYYY-MM-DD' inside the statement or transaction that decides, and hands it to the contract's pure
// functions (`planFareSearches`, `fareCheckDue`, `planIsPast`). No JS clock is read here, so the page,
// the routes, the job and the tests share one calendar whatever the server's time zone.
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
// The searches a watch asks for are `planFareSearches` (contract) over the plan's date, the watch, the
// plan's member count and today's home airports. The job uses it to decide what to send; the summary
// uses it to decide which search keys are CURRENT (SPEC.md Q8), so an edited watch (nights, airports,
// members, the plan's date) starts a fresh lineage on the row the moment it is saved. The member count is
// a scalar subquery (`count(*)` over the plan's member rows), never a JOIN, so a plan row is never
// multiplied into two summaries or into a wrong passenger count.
//
// ─── A DEAL LIVES ONLY AS LONG AS ITS SEARCH IS CURRENT (G3 A3b) ──────────────────────────────
//
// A deal belongs to one search key. Once that key stops being one of the watch's current searches (its
// outbound day is today or past, the plan's date or the watch was edited, or the home airports changed)
// nothing will ever check it again, so nothing would ever close it: the row would keep its Deal mark,
// the bell would count it, and a user who subscribes later would be pinged for a departure already gone.
// `closeStaleDeals` closes every open deal whose key is not current, one UPDATE per watch. It runs in the
// same transaction as a watch write and a home-airports write (so the deal goes the moment its search
// does), and at the start of the daily step for every watch, which is what retires a key that merely aged
// out. Closing is silent: a closed deal is never announced. It never sends a request; it only reads the
// tables and the contract's planner.
//
// ─── NO LEDGER DATA ───────────────────────────────────────────────────────────────────────────
//
// The fare tables, `place_plans`, `place_plan_members`, `users` (for the push recipients) and nothing
// else. No ledger row is read or written, so the two routes and /places stay `no-transaction-data`.

import db from './db';
import { isPlaceInCatalog, type PlaceKind } from '@b8/contracts/places';
import { planIsPast, planPlaceLabel } from '@b8/contracts/placePlans';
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
import type { PlaceResult } from './placesStore';
import { PLAN_ORPHAN_MESSAGE } from './placePlansStore';
import type { FareSearchOutcome } from './fares/serpApi';

/** Anything that runs a query: the pool, or one client inside a transaction. */
type Queryable = { query: typeof db.query };

/** The refusals of a watch write (SPEC.md Q7). The orphan sentence is PL2's own, imported. */
export const FARE_PLAN_PAST_MESSAGE = "That plan's date has passed.";
export const FARE_DESTINATION_HOME_MESSAGE = 'A destination cannot also be a home airport.';
export { PLAN_ORPHAN_MESSAGE };

const notFound = (): PlaceResult<never> => ({ ok: false, code: 'NOT_FOUND' });
const invalid = (message: string): PlaceResult<never> => ({ ok: false, code: 'INVALID_INPUT', message });

/** A refusal carried out of a transaction so it rolls back and the route still answers 400. */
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

const READ_ONLY = 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY';

/** A plan's wire date: 'YYYY-MM' for a month plan (stored as its first day), 'YYYY-MM-DD' for a day. */
const WIRE_DATE = `CASE p.plan_precision WHEN 'month' THEN to_char(p.plan_date, 'YYYY-MM') ELSE to_char(p.plan_date, 'YYYY-MM-DD') END`;
/** The plan's member count, as a scalar subquery (see the header). */
const MEMBER_COUNT = `(SELECT count(*)::int FROM place_plan_members pm WHERE pm.plan_id = p.id)`;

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

/** What `GET /fares/settings` answers and what /places shows. Home airports empty when none are set. */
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
    const watches = (await q.query<SummaryWatchRow>(`${SUMMARY_WATCHES} ORDER BY w.plan_id`)).rows;
    await closeStaleDeals(q, watches, await todayOf(q), sorted);
    return settingsOf(q, facts);
  });
}

// ─── The watch ───────────────────────────────────────────────────────────────────────────────

interface WatchRow { plan_id: number; destinations: string[]; nights: number; target_price: number | null }

const watchOf = (r: WatchRow): FareWatch => ({
  planId: Number(r.plan_id),
  destinations: r.destinations,
  nights: Number(r.nights),
  targetPrice: r.target_price === null ? null : Number(r.target_price),
});

/**
 * `PUT /places/plans/[id]/fare-watch` — creates or replaces the watch of a plan. The plan row is held FOR
 * KEY SHARE until commit, so it cannot be deleted between the checks and the write. Refused, in order: an
 * absent plan (404), a past plan, an orphan, and a destination that is also a stored home airport (each
 * 400 with its fixed sentence). A replace keeps the watch's checks and deals: a changed search makes new
 * search keys, which start new lineages (SPEC.md Q1).
 */
export async function putFareWatch(planId: number, body: FareWatchRequest): Promise<PlaceResult<FareWatchResponse>> {
  try {
    const watch = await inTransaction('BEGIN', async (q) => {
      const plan = (await q.query<{ place_kind: string; place_code: string; date: string; today: string }>(
        `SELECT p.place_kind, p.place_code, ${WIRE_DATE} AS date, to_char(CURRENT_DATE, 'YYYY-MM-DD') AS today
           FROM place_plans p WHERE p.id = $1 FOR KEY SHARE`, [planId])).rows[0];
      if (!plan) throw new Refusal(notFound());
      if (planIsPast(plan.date, plan.today)) throw new Refusal(invalid(FARE_PLAN_PAST_MESSAGE));
      if (!isPlaceInCatalog(plan.place_kind, plan.place_code)) throw new Refusal(invalid(PLAN_ORPHAN_MESSAGE));
      const home = await homeAirportsOf(q, true);
      if (body.destinations.some((d) => home.includes(d))) throw new Refusal(invalid(FARE_DESTINATION_HOME_MESSAGE));
      const r = await q.query<WatchRow>(
        `INSERT INTO plan_fare_watches (plan_id, destinations, nights, target_price) VALUES ($1, $2::text[], $3, $4)
         ON CONFLICT (plan_id) DO UPDATE SET destinations = EXCLUDED.destinations, nights = EXCLUDED.nights,
                                             target_price = EXCLUDED.target_price, updated_at = NOW()
         RETURNING plan_id, destinations, nights, target_price`,
        [planId, [...body.destinations].sort(), body.nights, body.targetPrice]);
      // The edited watch's old search keys are no longer current: their open deals close now (A3b).
      const stored = (await q.query<SummaryWatchRow>(`${SUMMARY_WATCHES} WHERE w.plan_id = $1`, [planId])).rows;
      await closeStaleDeals(q, stored, plan.today, home);
      return watchOf(r.rows[0]);
    });
    return { ok: true, value: { watch } };
  } catch (err) {
    if (err instanceof Refusal) return err.result;
    throw err;
  }
}

/** `DELETE /places/plans/[id]/fare-watch` — idempotent; its checks, deals and notices go by cascade. */
export async function deleteFareWatch(planId: number): Promise<FareWatchDeleteResponse> {
  const r = await db.query('DELETE FROM plan_fare_watches WHERE plan_id = $1', [planId]);
  return { removed: (r.rowCount ?? 0) > 0 };
}

// ─── Summaries (SPEC.md Q8) ──────────────────────────────────────────────────────────────────

interface SummaryWatchRow extends WatchRow { date: string; members: number }

const SUMMARY_WATCHES = `SELECT w.plan_id, w.destinations, w.nights, w.target_price, ${WIRE_DATE} AS date, ${MEMBER_COUNT} AS members
                           FROM plan_fare_watches w JOIN place_plans p ON p.id = w.plan_id`;

/** The current search keys of a watch: the planner's, over today's home airports. */
function currentSearches(w: SummaryWatchRow, today: string, home: readonly string[]): FareSearch[] {
  return planFareSearches({ today, planDate: w.date, nights: Number(w.nights), members: Number(w.members), homeAirports: home, destinations: w.destinations }).searches;
}

/**
 * Closes every open deal of the given watches whose search key is not among the watch's current ones
 * (see the header), one UPDATE per watch, and returns how many it closed. A watch with no current search
 * (its plan is past, every date is beyond the horizon, its destinations cover every home airport, or no
 * home airport is set) has all its open deals closed: `NOT (key = ANY('{}'))` is true. Nothing is sent
 * and nothing is announced. Watches are taken in the order given, which every caller makes plan id
 * ascending, so two closes running at once lock deal rows in the same order.
 */
async function closeStaleDeals(q: Queryable, watches: readonly SummaryWatchRow[], today: string, home: readonly string[]): Promise<number> {
  let closed = 0;
  for (const w of watches) {
    const keys = currentSearches(w, today, home).map((s) => s.searchKey);
    const r = await q.query(
      `UPDATE fare_deals SET closed_at = NOW()
        WHERE plan_id = $1 AND closed_at IS NULL AND NOT (search_key = ANY($2::text[]))`, [Number(w.plan_id), keys]);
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
    const watches = (await q.query<SummaryWatchRow>(`${SUMMARY_WATCHES} ORDER BY w.plan_id`)).rows;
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
  const ids = watches.map((w) => Number(w.plan_id));
  const [latestOk, newest, deals] = await Promise.all([
    q.query<{ plan_id: number; search_key: string; price: number; outbound: string; age: number }>(
      `SELECT DISTINCT ON (plan_id, search_key) plan_id, search_key, price, to_char(outbound_date, 'YYYY-MM-DD') AS outbound,
              (CURRENT_DATE - checked_on)::int AS age
         FROM fare_checks WHERE plan_id = ANY($1::int[]) AND status = 'ok'
        ORDER BY plan_id, search_key, checked_at DESC, id DESC`, [ids]),
    q.query<{ plan_id: number; status: string }>(
      `SELECT DISTINCT ON (plan_id) plan_id, status FROM fare_checks WHERE plan_id = ANY($1::int[])
        ORDER BY plan_id, checked_at DESC, id DESC`, [ids]),
    q.query<{ plan_id: number }>(`SELECT DISTINCT plan_id FROM fare_deals WHERE plan_id = ANY($1::int[]) AND closed_at IS NULL`, [ids]),
  ]);
  const okByKey = new Map(latestOk.rows.map((r) => [`${Number(r.plan_id)} ${r.search_key}`, r]));
  const failedPlans = new Set(newest.rows.filter((r) => r.status === 'failed').map((r) => Number(r.plan_id)));
  const dealPlans = new Set(deals.rows.map((r) => Number(r.plan_id)));
  for (const w of watches) {
    const planId = Number(w.plan_id);
    let best: { price: number; outbound: string; age: number } | null = null;
    for (const s of currentSearches(w, today, home)) {
      const r = okByKey.get(`${planId} ${s.searchKey}`);
      if (!r) continue;
      const price = Number(r.price);
      if (best === null || price < best.price || (price === best.price && r.outbound < best.outbound)) {
        best = { price, outbound: r.outbound, age: Number(r.age) };
      }
    }
    out.set(planId, {
      price: best === null ? null : best.price,
      ageDays: best === null ? null : best.age,
      deal: dealPlans.has(planId),
      lastFailed: failedPlans.has(planId),
    });
  }
  return out;
}

/** The /places page read: a summary per WATCHED plan, keyed by the plan id as text. Page data, not a route. */
export async function loadFareSummaries(): Promise<FareSummaries> {
  return inTransaction(READ_ONLY, async (q) => {
    const today = await todayOf(q);
    const home = await homeAirportsOf(q);
    const watches = (await q.query<SummaryWatchRow>(`${SUMMARY_WATCHES} ORDER BY w.plan_id`)).rows;
    const map = await summarize(q, watches, today, home);
    const out: FareSummaries = {};
    for (const [planId, summary] of map) out[String(planId)] = summary;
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
 * `GET /places/plans/[id]/fare-watch`. `null` when the plan does not exist (the route's 404). With no
 * watch: everything empty. With one: the watch, its summary, its newest `FARE_HISTORY_LIMIT` checks by
 * `(checked_at, id)` descending, and its open deals, newest first. The stored failure is the fixed class
 * word; no error text exists to be returned.
 */
export async function loadFareWatchDetail(planId: number): Promise<FareWatchDetailResponse | null> {
  return inTransaction(READ_ONLY, async (q) => {
    if ((await q.query('SELECT 1 FROM place_plans WHERE id = $1', [planId])).rowCount === 0) return null;
    const watches = (await q.query<SummaryWatchRow>(`${SUMMARY_WATCHES} WHERE w.plan_id = $1`, [planId])).rows;
    if (watches.length === 0) return { watch: null, current: null, checks: [], deals: [] };
    const today = await todayOf(q);
    const home = await homeAirportsOf(q);
    const current = (await summarize(q, watches, today, home)).get(planId) ?? null;
    const checks = await q.query<CheckRow>(
      `SELECT id::text, search_key, to_char(outbound_date, 'YYYY-MM-DD') AS outbound, to_char(return_date, 'YYYY-MM-DD') AS ret,
              adults, departure_ids, arrival_ids, to_char(checked_on, 'YYYY-MM-DD') AS checked_on, status, failure, price,
              airlines, stops, price_level, typical_low, typical_high
         FROM fare_checks WHERE plan_id = $1 ORDER BY checked_at DESC, id DESC LIMIT $2`, [planId, FARE_HISTORY_LIMIT]);
    const deals = await q.query<{ id: string; kind: FareDealKind; search_key: string; price: number; opened_on: string }>(
      `SELECT id::text, kind, search_key, price, to_char(opened_at::date, 'YYYY-MM-DD') AS opened_on
         FROM fare_deals WHERE plan_id = $1 AND closed_at IS NULL ORDER BY opened_at DESC, id DESC`, [planId]);
    return {
      watch: watchOf(watches[0]),
      current,
      checks: checks.rows.map(checkOf),
      deals: deals.rows.map((d): FareDeal => ({ id: Number(d.id), kind: d.kind, searchKey: d.search_key, price: Number(d.price), openedOn: d.opened_on })),
    };
  });
}

// ─── The alert card (SPEC.md Q6) ─────────────────────────────────────────────────────────────

/**
 * The open deals the dashboard's bell shows, newest first by `(opened_at, id)`: only of plans whose date
 * is not past (`planIsPast` against Postgres's today), each with the plan's place label, the price, the
 * kind and the whole days since the check that opened it. Empty when nothing is open.
 */
export async function loadFareDealAlerts(): Promise<FareAlertDeal[]> {
  return inTransaction(READ_ONLY, async (q) => {
    const today = await todayOf(q);
    const r = await q.query<{ id: string; plan_id: number; kind: FareDealKind; price: number; since: number; place_kind: PlaceKind; place_code: string; place_name: string | null; date: string }>(
      `SELECT d.id::text, d.plan_id, d.kind, d.price, (CURRENT_DATE - c.checked_on)::int AS since,
              p.place_kind, p.place_code, p.place_name, ${WIRE_DATE} AS date
         FROM fare_deals d
         JOIN fare_checks c ON c.id = d.check_id
         JOIN place_plans p ON p.id = d.plan_id
        WHERE d.closed_at IS NULL
        ORDER BY d.opened_at DESC, d.id DESC`);
    const out: FareAlertDeal[] = [];
    for (const row of r.rows) {
      if (planIsPast(row.date, today)) continue;
      const label = planPlaceLabel({ kind: row.place_kind, code: row.place_code, name: row.place_name ?? undefined }) ?? row.place_code;
      out.push({ id: Number(row.id), planId: Number(row.plan_id), placeLabel: label, kind: row.kind, price: Number(row.price), daysSince: Math.max(0, Number(row.since)) });
    }
    return out;
  });
}

// ─── The daily run ───────────────────────────────────────────────────────────────────────────

/** One search the run may send, with what the order and the cadence need. */
export interface FareRunSearch extends FareSearch {
  planId: number;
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
 * The run's inputs in one snapshot: today, the home airports, and each watch's current searches with the
 * days since that search's latest attempt (the first row by `(checked_at, id)` descending, its
 * `checked_on` counted on Postgres's calendar).
 */
export async function loadFareRun(): Promise<FareRunState> {
  return inTransaction(READ_ONLY, async (q) => {
    const today = await todayOf(q);
    const homeAirports = await homeAirportsOf(q);
    const watches = (await q.query<SummaryWatchRow>(`${SUMMARY_WATCHES} ORDER BY w.plan_id`)).rows;
    const latest = await q.query<{ plan_id: number; search_key: string; since: number }>(
      `SELECT DISTINCT ON (plan_id, search_key) plan_id, search_key, (CURRENT_DATE - checked_on)::int AS since
         FROM fare_checks ORDER BY plan_id, search_key, checked_at DESC, id DESC`);
    const sinceByKey = new Map(latest.rows.map((r) => [`${Number(r.plan_id)} ${r.search_key}`, Number(r.since)]));
    const searches: FareRunSearch[] = [];
    let overlapping = 0;
    for (const w of watches) {
      const plan = planFareSearches({ today, planDate: w.date, nights: Number(w.nights), members: Number(w.members), homeAirports, destinations: w.destinations });
      if (plan.overlap) overlapping++;
      const planId = Number(w.plan_id);
      for (const s of plan.searches) {
        const since = sinceByKey.get(`${planId} ${s.searchKey}`);
        searches.push({ ...s, planId, daysSinceLastAttempt: since === undefined ? null : since });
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
 * unique index allows one open deal per watch, kind and search key), and the new ones carry the check's
 * price. Returns how many deals were opened. A watch deleted meanwhile makes the insert fail on its
 * foreign key and nothing is written.
 */
export async function recordFareCheck(search: FareRunSearch, outcome: FareSearchOutcome): Promise<{ opened: number }> {
  return inTransaction('BEGIN', async (q) => {
    const ok = outcome.status === 'ok' ? outcome : null;
    const inserted = await q.query<{ id: string }>(
      `INSERT INTO fare_checks (plan_id, search_key, outbound_date, return_date, adults, departure_ids, arrival_ids, status, failure,
                                price, airlines, stops, price_level, typical_low, typical_high)
       VALUES ($1, $2, $3::date, $4::date, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING id::text`,
      [search.planId, search.searchKey, search.outboundDate, search.returnDate, search.adults, search.departureIds, search.arrivalIds,
        outcome.status, outcome.status === 'failed' ? outcome.failure : null,
        ok?.price ?? null, ok?.airlines ?? null, ok?.stops ?? null, ok?.priceLevel ?? null, ok?.typicalLow ?? null, ok?.typicalHigh ?? null]);
    if (ok === null) return { opened: 0 };
    const checkId = inserted.rows[0].id;
    const target = (await q.query<{ target_price: number | null }>(
      'SELECT target_price FROM plan_fare_watches WHERE plan_id = $1 FOR SHARE', [search.planId])).rows[0]?.target_price ?? null;
    const prior = await q.query<{ price: number }>(
      `SELECT price FROM fare_checks WHERE plan_id = $1 AND search_key = $2 AND status = 'ok' AND id <> $3::bigint`,
      [search.planId, search.searchKey, checkId]);
    const open = await q.query<{ kind: FareDealKind; price: number }>(
      `SELECT kind, price FROM fare_deals WHERE plan_id = $1 AND search_key = $2 AND closed_at IS NULL FOR UPDATE`,
      [search.planId, search.searchKey]);
    const decision = decideFareDeals({
      check: { searchKey: search.searchKey, status: 'ok', price: ok.price, priceLevel: ok.priceLevel },
      prior: prior.rows.map((p) => ({ searchKey: search.searchKey, price: Number(p.price) })),
      targetPrice: target === null ? null : Number(target),
      openDeals: open.rows.map((d) => ({ searchKey: search.searchKey, kind: d.kind, price: Number(d.price) })),
    });
    if (decision.close.length > 0) {
      await q.query(
        `UPDATE fare_deals SET closed_at = NOW() WHERE plan_id = $1 AND search_key = $2 AND closed_at IS NULL AND kind = ANY($3::text[])`,
        [search.planId, search.searchKey, decision.close]);
    }
    for (const d of decision.open) {
      await q.query('INSERT INTO fare_deals (plan_id, kind, search_key, check_id, price) VALUES ($1, $2, $3, $4::bigint, $5)',
        [search.planId, d.kind, search.searchKey, checkId, d.price]);
    }
    return { opened: decision.open.length };
  });
}

// ─── Push notices ────────────────────────────────────────────────────────────────────────────

/**
 * For every active (non-revoked) user, the ids of the open deals with no notice for that user, ascending.
 * A user with none is absent. A revoked user is never a recipient. A deal of a plan whose date has passed
 * is left out, as the alert card leaves it out (`planIsPast` against Postgres's today, the card's rule):
 * the daily close has normally retired it already, and this keeps a ping from ever announcing a deal the
 * card would hide, whatever order the two ran in.
 */
export async function pendingFareNotices(): Promise<Map<number, number[]>> {
  const r = await db.query<{ user_id: number; deal_id: string; date: string; today: string }>(
    `SELECT u.id AS user_id, d.id::text AS deal_id, ${WIRE_DATE} AS date, to_char(CURRENT_DATE, 'YYYY-MM-DD') AS today
       FROM users u
       JOIN fare_deals d ON d.closed_at IS NULL
       JOIN place_plans p ON p.id = d.plan_id
      WHERE u.revoked_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM fare_deal_notices n WHERE n.deal_id = d.id AND n.user_id = u.id)
      ORDER BY u.id, d.id`);
  const out = new Map<number, number[]>();
  for (const row of r.rows) {
    if (planIsPast(row.date, row.today)) continue;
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

// ─── TV1b: the read-only fare line of a travel item (added; nothing above changes) ───────────────────────────────

/**
 * The summary of the fare watch mapped to travel item `tripId` (`plan_fare_watches.trip_id`, TV1a Q12), or `null` when no
 * watch is mapped to it. Read-only page data for `/travel/[id]` (TV1b SPEC-TV1b.md Q9a): the same `summarize` the old
 * /places line used, in one snapshot, so the fare, its age and the Deal mark are exactly what that line showed. The
 * mapping is unique per item; the lowest plan id is taken all the same, so a second mapped row (which the unique index
 * forbids) could never make the answer depend on the order rows come back in. Whether to DRAW the line (an upcoming item
 * only) is the page's decision; nothing is written here and no deal is closed.
 */
export async function loadTripFareSummary(tripId: number): Promise<FareSummary | null> {
  return inTransaction(READ_ONLY, async (q) => {
    const today = await todayOf(q);
    const home = await homeAirportsOf(q);
    const watches = (await q.query<SummaryWatchRow>(`${SUMMARY_WATCHES} WHERE w.trip_id = $1 ORDER BY w.plan_id LIMIT 1`, [tripId])).rows;
    if (watches.length === 0) return null;
    const map = await summarize(q, watches, today, home);
    return map.get(Number(watches[0].plan_id)) ?? null;
  });
}
