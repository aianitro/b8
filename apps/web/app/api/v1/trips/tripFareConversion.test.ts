// TV1c — the re-keyed fare watches read back through the app (TV1c-V1 to V5, plan/tasks/TV1-travel-unify/SPEC-TV1c.md
// acceptance #10). Block C has run the TV1a and TV1c migrations over `lib/travel/fixtures/tv1a-seed.sql` and
// `tv1c-seed.sql` on `b8_tv1c_conv`; this suite reads the result through the fare store (`loadFareRun`,
// `loadFareWatchDetail`, `loadFareDealAlerts`, `pendingFareNotices`) and the daily step, and checks it LITERALLY against
// the fixture: the stored search keys of the one-to-one watches are the keys the item-based planner makes today
// (lineage, Q8), the merged watch is W2's, the superseded and orphan watches are gone, the past item keeps its history
// but is never alerted or searched.
//
// ONLY ON THE CONVERSION DATABASE. The suite is collected by every tier-2 run, including the full one on
// `b8_tv1c_throwaway` (acceptance #13), where the fixture does not exist. It runs when the database is `b8_tv1c_conv` and
// is skipped, as a whole and visibly, anywhere else; ON `b8_tv1c_conv` a missing fixture is a failure, never a skip.
//
// LEAVES THE DATABASE AS FOUND. It runs between blocks D and E, which assert on the same rows. V1 to V4 only read. V5
// runs the daily step for real (stub fetch, fabricated key, push mocked to reach no device), which appends checks, may
// open deals, takes cap slots and closes the stale deals; it records the state first and restores it afterwards (the
// new checks are deleted, which takes any deal they opened with them by cascade; the deals it closed are reopened; the
// usage counter is put back). The only other rows it touches are its own auth rows (`travelTestKit.ts`).
//
// NO NETWORK. The fare source is a stub passed to `runFareWatchDaily({ fetch, apiKey, cap })`, and `globalThis.fetch`
// throws for every URL for the whole file, so a missed stub fails loudly. `sendWebPush` is mocked to reach no device.
//
// EVERYTHING IS FABRICATED: the fixture's `ZQTV` names and example airport codes, the key canary, round prices.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import db from '@/lib/db';
import { runFareWatchDaily } from '@/lib/fareWatch';
import { loadFareDealAlerts, loadFareRun, loadFareWatchDetail, pendingFareNotices } from '@/lib/fareWatchStore';
import { FareWatchDetailResponseSchema, planFareSearches, type FareWatchDetailResponse } from '@b8/contracts/fares';
import type { FareFetch } from '@/lib/fares/serpApi';
import { conversionAuth, releaseConversionAuth, type ConversionAuth } from './travelTestKit';

const H = vi.hoisted(() => ({ pushes: [] as unknown[][] }));
vi.mock('@/lib/webPush', async (o) => ({
  ...(await o<object>()),
  sendWebPush: vi.fn(async (...args: unknown[]) => { H.pushes.push(args); return 0; }),
}));

const ON_CONVERSION_DB = (await db.query<{ d: string }>('SELECT current_database() AS d')).rows[0].d === 'b8_tv1c_conv';

const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
const HOME = ['ATL', 'JFK'];

let auth: ConversionAuth | undefined;
let today: string;
const trip: Record<string, number> = {};
const detail: Record<string, FareWatchDetailResponse> = {};
/** The fixture's deals, by the item they belong to (each item of the fixture holds at most one). */
const deal: Record<string, number> = {};

/** An item's start text as stored, the planner's `planDate`. */
const startOf = async (id: number): Promise<string> => (await one('SELECT start_text FROM trips WHERE id = $1', [id])).start_text;

describe.skipIf(!ON_CONVERSION_DB)('TV1c fare re-key (b8_tv1c_conv only)', () => {
  beforeAll(async () => {
    vi.stubGlobal('fetch', async () => { throw new Error('ZQTV network guard: a test reached the global fetch'); });
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation(() => {});
    const fixture = Number((await one(`SELECT COUNT(*)::int AS n FROM trips WHERE name IN ('ZQTV Spring', 'Portugal', 'Spain', 'Germany')`)).n);
    if (fixture !== 4) throw new Error('this database does not hold the TV1c conversion fixture; run block C first (acceptance #5)');
    today = (await one(`SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD') AS d`)).d;
    for (const name of ['ZQTV Spring', 'Italy', 'Kyoto, Japan', 'Portugal', 'Spain', 'Germany']) {
      trip[name] = Number((await one('SELECT id FROM trips WHERE name = $1', [name])).id);
      const d = await loadFareWatchDetail(trip[name]);
      detail[name] = FareWatchDetailResponseSchema.parse(d);
    }
    for (const r of (await q('SELECT d.id, t.name FROM fare_deals d JOIN trips t ON t.id = d.trip_id')).rows) deal[r.name] = Number(r.id);
    auth = await conversionAuth('zqtv fare conversion');
  }, 60_000);
  afterAll(async () => {
    await releaseConversionAuth(auth);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('TV1c-V1 lineage of a day item', () => {
    it('both stored Portugal checks carry the one key the item-based planner makes today, for 2 adults', async () => {
      const start = await startOf(trip.Portugal);
      const plan = planFareSearches({ today, planDate: start, nights: 7, members: 2, homeAirports: HOME, destinations: ['LIS'] });
      expect(plan.searches).toHaveLength(1);
      const d = detail.Portugal;
      expect(d.watch).toEqual({ tripId: trip.Portugal, destinations: ['LIS'], nights: 7, targetPrice: null });
      expect(d.checks).toHaveLength(2);
      expect(new Set(d.checks.map((c) => c.searchKey))).toEqual(new Set([plan.searches[0].searchKey]));
      expect(d.checks.every((c) => c.adults === 2)).toBe(true);
    });
    it('the daily run plans exactly that key for the item, with adults 2', async () => {
      const run = await loadFareRun();
      const mine = run.searches.filter((s) => s.tripId === trip.Portugal);
      expect(mine.map((s) => [s.searchKey, s.adults])).toEqual([[detail.Portugal.checks[0].searchKey, 2]]);
      expect(run.homeAirports).toEqual(HOME);
    });
    it('the current fare is the newer check (the lineage is live, not orphaned)', () => {
      expect(detail.Portugal.current).toMatchObject({ price: detail.Portugal.checks[0].price, deal: true });
      expect(detail.Portugal.current?.ageDays).not.toBeNull();
    });
  });

  describe('TV1c-V2 lineage of a month item', () => {
    it('the stored Spain key is the planner\'s key for the 14th of the item\'s month, for 1 adult', async () => {
      const start = await startOf(trip.Spain);
      expect(start).toMatch(/^\d{4}-\d{2}$/);
      const keys = planFareSearches({ today, planDate: start, nights: 7, members: 1, homeAirports: HOME, destinations: ['MAD'] }).searches;
      expect(keys.map((s) => s.outboundDate)).toEqual([`${start}-07`, `${start}-14`, `${start}-21`]);
      expect(detail.Spain.checks.map((c) => c.searchKey)).toEqual([keys[1].searchKey]);
      expect(detail.Spain.checks[0].adults).toBe(1);
    });
    it('the daily run plans the same three keys with adults 1', async () => {
      const mine = (await loadFareRun()).searches.filter((s) => s.tripId === trip.Spain);
      expect(mine).toHaveLength(3);
      expect(mine.every((s) => s.adults === 1)).toBe(true);
      expect(mine.map((s) => s.searchKey)).toContain(detail.Spain.checks[0].searchKey);
    });
  });

  describe('TV1c-V3 the merged watch', () => {
    it('ZQTV Spring keeps W2: both destinations, 7 nights, its one check and its one open deal', () => {
      const d = detail['ZQTV Spring'];
      expect(d.watch).toEqual({ tripId: trip['ZQTV Spring'], destinations: ['HND', 'NRT'], nights: 7, targetPrice: null });
      expect(d.checks.map((c) => c.arrivalIds)).toEqual(['HND']);
      expect(d.deals.map((x) => [x.id, x.kind])).toEqual([[deal['ZQTV Spring'], 'target']]);
    });
    it('no row of the superseded W3 or the orphan W5 is left in any fare table', async () => {
      expect(Number((await one(`SELECT count(*)::int AS n FROM fare_checks WHERE arrival_ids IN ('HND,NRT', 'FCO')`)).n)).toBe(0);
      // The one FCO-only watch left is Italy's own W1; W5 (the orphan plan's) is gone.
      expect((await q(`SELECT trip_id FROM trip_fare_watches WHERE destinations = '{FCO}'`)).rows.map((r) => Number(r.trip_id))).toEqual([trip.Italy]);
      expect(Number((await one(`SELECT count(*)::int AS n FROM fare_deals WHERE kind = 'new_low' AND search_key LIKE '%|HND,NRT'`)).n)).toBe(0);
      expect(Number((await one(`SELECT count(*)::int AS n FROM fare_deal_notices n WHERE NOT EXISTS (SELECT 1 FROM fare_deals d WHERE d.id = n.deal_id)`)).n)).toBe(0);
      expect(Number((await one('SELECT count(*)::int AS n FROM fare_deal_notices')).n)).toBe(3);
    });
    it('the other two mapped watches (Italy, Kyoto, Japan) are kept with no history', () => {
      expect(detail.Italy.watch).toEqual({ tripId: trip.Italy, destinations: ['FCO'], nights: 5, targetPrice: null });
      expect(detail['Kyoto, Japan'].watch).toEqual({ tripId: trip['Kyoto, Japan'], destinations: ['NRT'], nights: 5, targetPrice: null });
      expect(detail.Italy.checks).toEqual([]);
      expect(detail['Kyoto, Japan'].checks).toEqual([]);
    });
  });

  describe('TV1c-V4 the past item', () => {
    it('Germany (awaiting "Did you go?") keeps its watch, its check and D8', async () => {
      expect(Number((await one('SELECT count(*)::int AS n FROM trips WHERE id = $1 AND needs_confirm', [trip.Germany])).n)).toBe(1);
      const d = detail.Germany;
      expect(d.watch?.destinations).toEqual(['BER']);
      expect(d.checks).toHaveLength(1);
      expect(d.deals.map((x) => x.id)).toEqual([deal.Germany]);
      // Not watchable: no current search, so no current fare, but the history is all there.
      expect(d.current).toMatchObject({ price: null, ageDays: null, deal: true });
    });
    it('the alert card lists D2 and D6 by their item names and not D8', async () => {
      const alerts = await loadFareDealAlerts();
      expect(alerts.map((a) => [a.id, a.tripId, a.placeLabel]).sort((x, y) => Number(x[0]) - Number(y[0]))).toEqual(
        [[deal['ZQTV Spring'], trip['ZQTV Spring'], 'ZQTV Spring'], [deal.Portugal, trip.Portugal, 'Portugal']]);
      expect(alerts.map((a) => a.id)).not.toContain(deal.Germany);
    });
    it('the push read leaves D8 out for every active user, and user 1 (already told of every deal) is absent', async () => {
      const pending = await pendingFareNotices();
      const active = (await q('SELECT id FROM users WHERE revoked_at IS NULL ORDER BY id')).rows.map((r) => Number(r.id));
      expect(active.some((id) => id !== 1)).toBe(true);
      for (const id of active) {
        if (id === 1) expect(pending.has(1)).toBe(false);
        else expect(pending.get(id)).toEqual([deal['ZQTV Spring'], deal.Portugal].sort((x, y) => x - y));
      }
    });
  });

  describe('TV1c-V5 the daily step asks only for the live items', () => {
    it('sends searches for Portugal and Spain only, never Germany, an FCO-only or a BER search, then the database is restored', async () => {
      const maxCheck = Number((await one('SELECT COALESCE(max(id), 0) AS m FROM fare_checks')).m);
      const openBefore = (await q('SELECT id FROM fare_deals WHERE closed_at IS NULL ORDER BY id')).rows.map((r) => Number(r.id));
      const usageBefore = (await q(`SELECT to_char(month, 'YYYY-MM-DD') AS month, used FROM fare_search_usage ORDER BY month`)).rows;
      const calls: URL[] = [];
      const stub: FareFetch = async (url) => {
        const u = new URL(url);
        calls.push(u);
        return new Response(JSON.stringify({ best_flights: [{ price: 300, flights: [{ airline: 'ZQTV Air' }] }] }), { status: 200 });
      };
      try {
        await runFareWatchDaily({ fetch: stub, apiKey: 'ZQTVKEYCANARY', cap: 50 });
        const arrivals = calls.map((u) => u.searchParams.get('arrival_id'));
        expect(new Set(arrivals)).toEqual(new Set(['LIS', 'MAD']));
        for (const u of calls) {
          expect(u.searchParams.get('adults')).toBe(u.searchParams.get('arrival_id') === 'LIS' ? '2' : '1');
          expect(u.searchParams.get('departure_id')).toBe('ATL,JFK');
        }
        expect(arrivals).not.toContain('FCO');
        expect(arrivals).not.toContain('BER');
        expect(arrivals.filter((a) => a !== 'LIS' && a !== 'MAD')).toEqual([]);
        // Every check the run stored is on Portugal or Spain.
        const stored = (await q('SELECT DISTINCT trip_id FROM fare_checks WHERE id > $1', [maxCheck])).rows.map((r) => Number(r.trip_id)).sort((x, y) => x - y);
        expect(stored).toEqual([trip.Portugal, trip.Spain].sort((x, y) => x - y));
        // The stale-deal close retired Germany's D8 (not watchable) and Spring's D2 (its key is beyond the horizon); D6
        // closed by FW1's own deal rule, because the run's lower Portugal fare is a new low that replaces it.
        const closed = (await q('SELECT id FROM fare_deals WHERE id = ANY($1) AND closed_at IS NOT NULL ORDER BY id', [openBefore])).rows.map((r) => Number(r.id));
        expect(closed).toEqual([deal['ZQTV Spring'], deal.Portugal, deal.Germany].sort((x, y) => x - y));
        expect((await q(`SELECT kind FROM fare_deals WHERE trip_id = $1 AND closed_at IS NULL`, [trip.Portugal])).rows.map((r) => r.kind)).toEqual(['new_low']);
      } finally {
        await q('DELETE FROM fare_checks WHERE id > $1', [maxCheck]);
        await q('UPDATE fare_deals SET closed_at = NULL WHERE id = ANY($1)', [openBefore]);
        await q('DELETE FROM fare_search_usage');
        for (const u of usageBefore) await q('INSERT INTO fare_search_usage (month, used) VALUES ($1::date, $2)', [u.month, u.used]);
      }
      expect((await q('SELECT id FROM fare_deals WHERE closed_at IS NULL ORDER BY id')).rows.map((r) => Number(r.id))).toEqual(openBefore);
      expect(Number((await one('SELECT count(*)::int AS n FROM fare_checks')).n)).toBe(5);
      // The push reached no device (mocked), so no notice was recorded.
      expect(Number((await one('SELECT count(*)::int AS n FROM fare_deal_notices')).n)).toBe(3);
      for (const call of H.pushes) expect(call).toHaveLength(2);
    });
  });
});
