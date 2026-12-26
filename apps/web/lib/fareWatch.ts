// Fare watching (FW1, re-keyed to the travel item by TV1c) — THE DAILY STEP. Once a day, after the loyalty
// alerts and before the morning mail (`scheduler.ts`), it asks the fare source for the cheapest round trip of
// every watched travel item that is watchable and due, stores each answer as a dated check with its deal
// decisions, and then pings every active user who has a new open deal with the existing content-free push.
//
// ─── THE TWO SETTINGS LIVE HERE AND NOWHERE ELSE ──────────────────────────────────────────────
//
// `SERPAPI_KEY` (the source's key) and `FARE_WATCH_MONTHLY_CAP` (the monthly search cap) are read in
// this file only (acceptance #18). The settings route and /travel need two facts about them, whether a
// key is set and the honoured cap, and get them from `fareServerFacts`, which never hands out the key.
// The cap rule itself is the contract's `parseFareCap`, so the page and the job cannot disagree.
//
// ─── WHAT IS SENT, AND HOW MUCH ───────────────────────────────────────────────────────────────
//
// The searches are the store's `loadFareRun` (the contract's planner over each watch whose item is
// watchable; an item that is past, `went`, undated, a year or awaiting "Did you go?" contributes none, and
// a year or undated item never makes the planner throw, so one such item cannot stop the run), kept when
// `fareCheckDue` says so, and sent in the order FW1 SPEC.md Q2 fixes: outbound day ascending, then trip id,
// then search key, one at a time. Before each request one slot of the month's cap is taken atomically
// (`reserveFareSearch`); when none is left the run stops sending and the rest wait for the next run.
// The slot is taken before the send and kept whatever happens after it, so a failing or crashing
// request can never be free. A failure of one search is recorded as a failed check and never stops the
// next. A failed attempt counts as an attempt, so a failing search is retried by the cadence, never in a
// loop inside one run.
//
// A check that was sent but could not be STORED (G3 A3c) is a different failure: the slot is spent, no
// attempt row exists, so the cadence will find the search due again on the next run. It is logged on its
// own fixed line (`fare check not stored`) and counted apart (`unstored`) in the run's summary line, so a
// store fault that keeps spending the cap shows up as itself and not as a flaky source.
//
// ─── FIRST, STALE DEALS CLOSE (G3 A3b) ────────────────────────────────────────────────────────
//
// Before anything else, for every watch, the open deals whose search key is no longer current are closed
// (`closeStaleFareDeals`; the store's header says why). It runs before the key and cap checks, so a
// departure that has gone stops showing as a Deal even on a server with no key, and before the push, so a
// stale deal is never announced. It reads the tables and the contract's planner only; it never sends a
// request and needs neither the key nor the lock. A failure there is one fixed line and the step goes on:
// the close is repeated by every later run and by every watch or home-airports write.
//
// ─── NO KEY, NO HOME AIRPORTS: NO REQUEST ─────────────────────────────────────────────────────
//
// With the key blank the step logs one fixed line and returns before the lock, any request and any use of
// the cap. With no home airports it does the same after reading the settings.
//
// ─── THE PUSH IS CONTENT-FREE ─────────────────────────────────────────────────────────────────
//
// As in the loyalty alerts (P8-42g): each active user with at least one open deal they have not been
// told about gets ONE ping per run, however many deals, through `sendWebPush('normal', userId)` with
// nothing else passed, so no place, price, airport or name can reach a device. Their notices are
// recorded only when the ping reached at least one device; a user not reached is retried alone on a
// later run. A revoked user is never a recipient (the store's read).
//
// ─── ONE RUN AT A TIME, AND IT NEVER REJECTS ──────────────────────────────────────────────────
//
// An advisory lock on a dedicated client, under a name no other feature uses; not obtained means return
// at once. Released on every path. Every failure is a fixed log line with counts only: a driver's
// message can quote a stored value, and a fetch error can quote the request URL with the key in it, so
// no error's text is ever logged.

import type { PoolClient } from 'pg';
import db from './db';
import { createLogger } from './logger';
import { sendWebPush } from './webPush';
import { fareCheckDue, parseFareCap } from '@b8/contracts/fares';
import { searchFares, type FareFetch, type FareSearchOutcome } from './fares/serpApi';
import { closeStaleFareDeals, loadFareRun, pendingFareNotices, recordFareCheck, recordFareNotices, reserveFareSearch, type FareRunSearch, type FareServerFacts } from './fareWatchStore';

const log = createLogger('fare-watch');

/** The advisory lock's key: Postgres's hash of a name no other feature uses. */
const LOCK_SQL = `hashtext('b8:fare-watch:daily')`;

/** Whether the server holds a source key, and the honoured monthly cap. The key itself never leaves this file. */
export function fareServerFacts(): FareServerFacts {
  return { configured: (process.env.SERPAPI_KEY ?? '').trim() !== '', cap: parseFareCap(process.env.FARE_WATCH_MONTHLY_CAP) };
}

export interface FareWatchRunOptions {
  /** The fetch used for the source; the platform's when absent. The tests' only seam. */
  fetch?: FareFetch;
  /** The source's key; the environment's when absent. */
  apiKey?: string;
  /** The monthly cap; the environment's (through `parseFareCap`) when absent. */
  cap?: number;
}

async function takeLock(): Promise<PoolClient | null> {
  const client = await db.connect();
  try {
    const r = await client.query<{ locked: boolean }>(`SELECT pg_try_advisory_lock(${LOCK_SQL}) AS locked`);
    if (r.rows[0].locked) return client;
    client.release();
    return null;
  } catch (err) {
    client.release(true);
    throw err;
  }
}

async function releaseLock(client: PoolClient): Promise<void> {
  try {
    await client.query(`SELECT pg_advisory_unlock(${LOCK_SQL})`);
    client.release();
  } catch {
    // Destroyed rather than returned to the pool still holding the lock; closing its session frees it.
    client.release(true);
  }
}

/** Q2's processing order: outbound day, then trip id, then search key (byte order). */
function byRunOrder(a: FareRunSearch, b: FareRunSearch): number {
  if (a.outboundDate !== b.outboundDate) return a.outboundDate < b.outboundDate ? -1 : 1;
  if (a.tripId !== b.tripId) return a.tripId - b.tripId;
  return a.searchKey < b.searchKey ? -1 : a.searchKey > b.searchKey ? 1 : 0;
}

interface RunCounts { due: number; sent: number; failed: number; unstored: number; opened: number; capped: boolean; overlapping: number }

/** The checks under the lock. Resolves with counts; a store read failing at the start rejects (the caller logs it). */
async function check(fetcher: FareFetch, apiKey: string, cap: number): Promise<RunCounts | null> {
  const state = await loadFareRun();
  if (state.homeAirports.length === 0) return null;
  const due = state.searches.filter((s) => fareCheckDue(s.daysToOutbound, s.daysSinceLastAttempt)).sort(byRunOrder);
  const counts: RunCounts = { due: due.length, sent: 0, failed: 0, unstored: 0, opened: 0, capped: false, overlapping: state.overlapping };
  for (const search of due) {
    let reserved: boolean;
    try {
      reserved = await reserveFareSearch(cap);
    } catch {
      counts.failed++;
      continue;
    }
    if (!reserved) {
      counts.capped = true;
      break;
    }
    counts.sent++;
    let outcome: FareSearchOutcome;
    try {
      outcome = await searchFares({ fetch: fetcher, apiKey, search });
    } catch {
      counts.failed++;
      continue;
    }
    if (outcome.status === 'failed') counts.failed++;
    try {
      const { opened } = await recordFareCheck(search, outcome);
      counts.opened += opened;
    } catch {
      // A3c: sent, but no attempt row. Its own fixed line, never the driver's message.
      counts.unstored++;
      log.error('fare check not stored');
    }
  }
  return counts;
}

/** The push: one ping per active user with unannounced open deals; notices only when a device was reached. */
async function announce(): Promise<{ pinged: number; recorded: number }> {
  let pinged = 0;
  let recorded = 0;
  for (const [userId, dealIds] of await pendingFareNotices()) {
    const delivered = await sendWebPush('normal', userId);
    if (delivered > 0) {
      pinged++;
      recorded += await recordFareNotices(userId, dealIds);
    }
  }
  return { pinged, recorded };
}

/**
 * The scheduler's hook. Resolves with undefined on every path and never rejects. `options` is the test
 * seam described in SPEC.md Q13; production passes nothing.
 */
export async function runFareWatchDaily(options: FareWatchRunOptions = {}): Promise<void> {
  let closed = 0;
  try {
    closed = await closeStaleFareDeals();
  } catch {
    log.error('fare watch stale deals not closed');
  }
  const apiKey = (options.apiKey ?? process.env.SERPAPI_KEY ?? '').trim();
  if (apiKey === '') {
    log.info('fare watch skipped, not set up');
    return;
  }
  const cap = options.cap ?? fareServerFacts().cap;
  const fetcher: FareFetch = options.fetch ?? ((url, init) => fetch(url, init));
  let client: PoolClient | null;
  try {
    client = await takeLock();
  } catch {
    log.error('fare watch pass failed');
    return;
  }
  if (client === null) {
    log.info('fare watch skipped, another run holds the lock');
    return;
  }
  try {
    const counts = await check(fetcher, apiKey, cap);
    if (counts === null) {
      log.info('fare watch skipped, no home airports');
    } else {
      if (counts.capped) log.info('fare watch stopped, monthly search limit reached');
      // Again before the push: a watch or home-airports edit that committed while this run was
      // checking leaves deals on searches it no longer makes, and those must not be announced.
      closed += await closeStaleFareDeals();
      const { pinged, recorded } = await announce();
      log.info('fare watch pass done', {
        closed, due: counts.due, sent: counts.sent, failed: counts.failed, unstored: counts.unstored, opened: counts.opened, overlapping: counts.overlapping, pinged, recorded,
      });
    }
  } catch {
    log.error('fare watch pass failed');
  } finally {
    await releaseLock(client);
  }
}
