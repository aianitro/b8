// FW1 — the daily fare step against a real Postgres (FW1-R1 to FW1-R15): no key means nothing, one
// request per search with nothing personal in it, only the future, the cadence bands, the monthly cap,
// isolated failures, the three deal rules and their lifecycle, per-search lineage, the content-free push,
// the alert card's loader, the lock and the scheduler wiring, and (G3 A3b) the closing of deals whose
// search is no longer current: by the daily step (R13), by a watch edit (R14) and by new home airports (R15).
//
// TIER 2, collected by `vitest.integration.config.mts` with the scratch-database guard.
//
// NO NETWORK. The step is called as `runFareWatchDaily({ fetch, apiKey, cap })` with a stub `fetch` fed
// from the fabricated fixtures (or an inline fabricated body), and `globalThis.fetch` is replaced for the
// whole file by a guard that THROWS for every URL except the fabricated push endpoints under
// `push.example.invalid`, which it records and answers 201. The push is the real `sendWebPush` signing
// with VAPID keys generated in this process (`installFabricatedVapid`), so "who was pinged" is asserted
// on the requests the real send path made.
//
// NO JS CLOCK. Item dates are SQL offsets from `current_date`; the expected search keys come from the
// contract's own planner over the SQL day. A second run on the same day is made due by moving the stored
// checks back in time (`ageChecks`), as a later morning would find them.
//
// A SHIFTED DATABASE DAY (G3 A3e). Whether the current month still has a 14th or 21st ahead depends on
// the real date: from the 21st to the month's end it has none, and "only the remaining days" would be
// tested against an empty list. So one R3 case moves the database's calendar instead of the plan: while
// `H.dayShift` is non-zero, every statement sent through `@/lib/db` (the store's and this file's alike)
// reads `CURRENT_DATE` as `(CURRENT_DATE + n)`, with `n` itself computed by SQL so that the shifted today
// is the 10th of next month. The 7th is then past and the 14th and 21st are ahead on every real date. No
// JS clock is read; the rewrite is in this test file only and is off for every other case.
//
// EVERYTHING IS FABRICATED: users and members `ZQFW1 …`, the key canary `ZQFW1KEYCANARY`, public
// airport codes, round prices. CLEANUP: the fare tables, this file's plans, members, subscriptions and
// users, in foreign-key order.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { runFareWatchDaily } from '@/lib/fareWatch';
import { loadFareDealAlerts, loadFareSummaries, pendingFareNotices } from '@/lib/fareWatchStore';
import { runDailyJob } from '@/lib/scheduler';
import { planFareSearches, type FareSearch } from '@b8/contracts/fares';
import type { FareFetch } from '@/lib/fares/serpApi';
import { bootstrapOwner, cookie, enrolSecondUser, installFabricatedVapid, ORIGIN, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import * as settingsRoute from './settings/route';
import * as watchRoute from '../trips/[id]/fare-watch/route';

const H = vi.hoisted(() => ({ throwStore: false, throwRecord: false, dayShift: 0, sendCalls: [] as unknown[][] }));

// The shifted database day of one R3 case (see the header). Off (0) everywhere else, so the module is the real one.
vi.mock('@/lib/db', async (o) => {
  const real = (await o<typeof import('@/lib/db')>()).default;
  const shift = (text: string) => (H.dayShift === 0 ? text : text.replace(/\bCURRENT_DATE\b/g, `(CURRENT_DATE + ${H.dayShift})`));
  return {
    default: {
      ...real,
      query: (text: string, values?: unknown[]) => real.query(shift(text), values),
      connect: async () => {
        const client = await real.connect();
        const query = client.query.bind(client) as (...args: unknown[]) => unknown;
        return new Proxy(client, {
          get: (target, prop, receiver) => (prop === 'query'
            ? (text: unknown, ...rest: unknown[]) => query(typeof text === 'string' ? shift(text) : text, ...rest)
            : Reflect.get(target, prop, receiver)),
        });
      },
    },
  };
});

// A store failure on demand: of the run's read, for the lock's release on a thrown error (R12), and of the
// check's write after the send, for its own log line and count (R6, G3 A3c). Everything else is real.
vi.mock('@/lib/fareWatchStore', async (o) => {
  const real = await o<typeof import('@/lib/fareWatchStore')>();
  return {
    ...real,
    loadFareRun: vi.fn(async () => { if (H.throwStore) throw new Error('ZQFW1 store failure'); return real.loadFareRun(); }),
    recordFareCheck: vi.fn(async (...args: Parameters<typeof real.recordFareCheck>) => {
      if (H.throwRecord) throw new Error('ZQFW1 store write failure');
      return real.recordFareCheck(...args);
    }),
  };
});
// `sendWebPush` stays real; its arguments are recorded so R10 can assert the step passes only an urgency and a user id.
vi.mock('@/lib/webPush', async (o) => {
  const real = await o<typeof import('@/lib/webPush')>();
  return {
    ...real,
    sendWebPush: vi.fn(async (...args: Parameters<typeof real.sendWebPush>) => { H.sendCalls.push(args); return real.sendWebPush(...args); }),
    sendWebPushIfDelivered: vi.fn(async () => {}),
  };
});
// The daily job's other steps, so `runDailyJob` (R12) runs nothing that needs Plaid or mail.
vi.mock('@/lib/sync', async (o) => ({ ...(await o<object>()), runSync: vi.fn(async () => ({})) }));
vi.mock('@/lib/dailyDigest', async (o) => ({ ...(await o<object>()), runDailyDigest: vi.fn(async () => false) }));
vi.mock('@/lib/categorySuggester', async (o) => ({ ...(await o<object>()), suggestCategories: vi.fn(async () => {}) }));
vi.mock('@/lib/receiptCaptureStore', async (o) => ({ ...(await o<object>()), watchReceipts: vi.fn(async () => {}) }));
vi.mock('@/lib/unspentStore', async (o) => ({ ...(await o<object>()), recordCloses: vi.fn(async () => {}) }));
vi.mock('@/lib/yearEndSnapshots', async (o) => ({ ...(await o<object>()), writeYearEndSnapshot: vi.fn(async () => {}) }));
vi.mock('@/lib/netWorth', async (o) => ({ ...(await o<object>()), writeNetWorthSnapshot: vi.fn(async () => {}) }));
vi.mock('@/lib/giftStore', async (o) => ({ ...(await o<object>()), runGiftSweep: vi.fn(async () => {}) }));

const KEY = 'ZQFW1KEYCANARY';
const LOCK_NAME = 'b8:fare-watch:daily';
const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
const sqlDay = async (expr: string): Promise<string> => (await one(`SELECT to_char(${expr}, 'YYYY-MM-DD') AS d`)).d;
const fixture = (name: string) => readFileSync(new URL(`../../../../lib/fares/fixtures/google-flights-${name}.json`, import.meta.url), 'utf8');

// ─── Logs ──────────────────────────────────────────────────────────────────────────────────────

const LOGS: string[] = [];
for (const s of ['log', 'info', 'warn', 'error'] as const) {
  vi.spyOn(console, s).mockImplementation((...args: unknown[]) => { LOGS.push(args.map(String).join(' ')); });
}
const fareLogs = () => LOGS.filter((l) => l.includes('"scope":"fare-'));

// ─── The network guard and the push recorder ───────────────────────────────────────────────────

interface Push { url: string; body: unknown }
const PUSHES: Push[] = [];
/** How many times a test reached the global fetch for anything but a fabricated push endpoint (TV1c-J9). */
const GUARD = { refused: 0 };
const guard = async (input: string | URL | Request, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (!url.startsWith('https://push.example.invalid/')) { GUARD.refused++; throw new Error('ZQFW1 network guard: a test reached the global fetch'); }
  PUSHES.push({ url, body: init?.body });
  return new Response(null, { status: 201 });
};

// ─── The fare source stub ──────────────────────────────────────────────────────────────────────

/** A fabricated answer with one option at `price`, and a price level when given. */
const offer = (price: number, level?: string) => JSON.stringify({
  best_flights: [{ price, flights: [{ airline: 'ZQFW1 Air' }] }],
  ...(level === undefined ? {} : { price_insights: { price_level: level } }),
});
interface Sent { url: URL }
/** A stub fetch whose answer is chosen by `pick` from the request URL; records every call. */
function serp(pick: (u: URL) => Response | Promise<Response> | string): { calls: Sent[]; fetch: FareFetch } {
  const calls: Sent[] = [];
  return {
    calls,
    fetch: async (url) => {
      const u = new URL(url);
      calls.push({ url: u });
      const r = await pick(u);
      return typeof r === 'string' ? new Response(r, { status: 200 }) : r;
    },
  };
}
const run = (s: { fetch: FareFetch }, cap = 200) => runFareWatchDaily({ fetch: s.fetch, apiKey: KEY, cap });

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

let owner: EnrolledUser;
let second: EnrolledUser;
let revokedId: number;
let alice: number, bob: number;
const ENDPOINT = { owner: 'https://push.example.invalid/zqfw1-owner', second: 'https://push.example.invalid/zqfw1-second', revoked: 'https://push.example.invalid/zqfw1-revoked' };
const subscribe = (endpoint: string, userId: number) =>
  q('INSERT INTO web_push_subscriptions (endpoint, user_id) VALUES ($1, $2) ON CONFLICT (endpoint) DO UPDATE SET revoked_at = NULL, last_error = NULL, user_id = EXCLUDED.user_id', [endpoint, userId]);
const unsubscribe = (endpoint: string) => q('DELETE FROM web_push_subscriptions WHERE endpoint = $1', [endpoint]);

/** The note every item this file seeds carries, so cleanup removes exactly them. */
const ITEM_NOTE = 'ZQFW1 fare run';
async function clearFares(): Promise<void> {
  for (const t of ['fare_deal_notices', 'fare_deals', 'fare_checks', 'trip_fare_watches', 'fare_search_usage', 'fare_settings']) await q(`DELETE FROM ${t}`);
  await q('DELETE FROM trips WHERE note = $1', [ITEM_NOTE]);
}
const setHome = (codes: string) => q(`INSERT INTO fare_settings (home_airports) VALUES ($1::text[])`, [`{${codes}}`]);
// KEYED BY THE TRAVEL ITEM (TV1c). A watch belongs to a `trips` row: `plan(...)` seeds an ITEM named after the
// country (so the card's label is still 'Japan', 'France'), dated by SQL, with its members, and `watch(...)` writes
// `trip_fare_watches`. Nothing else about the rules changed; the TV1c cases J1 to J9 are at the end. (This note sits
// here, below the key canary, so the canary keeps the line its `.gitleaksignore` fingerprint names.)
const COUNTRY: Record<string, string> = {
  JP: 'Japan', FR: 'France', DE: 'Germany', IT: 'Italy', ES: 'Spain', GB: 'United Kingdom', IE: 'Ireland', PT: 'Portugal', NL: 'Netherlands',
};
/**
 * A travel item seeded raw (TV1c), named after the country `code`: a day item at `offset` days from today, or the month
 * containing that day, with `members`. `date` is its start text, the planner's input. The end day is the start (a day)
 * or the same month: the search never reads it.
 */
async function plan(code: string, offset: number, precision: 'day' | 'month' = 'day', members: number[] = [alice]): Promise<{ id: number; date: string }> {
  const start = precision === 'day' ? await sqlDay(`CURRENT_DATE + ${offset}`) : (await sqlDay(`date_trunc('month', CURRENT_DATE + ${offset})`)).slice(0, 7);
  const id = Number((await one('INSERT INTO trips (name, note, precision, start_text, end_text) VALUES ($1, $2, $3, $4, $4) RETURNING id',
    [COUNTRY[code], ITEM_NOTE, precision, start])).id);
  for (const m of members) await q('INSERT INTO trip_members (trip_id, member_id) VALUES ($1, $2)', [id, m]);
  return { id, date: start };
}
/** Moves an item's period to the given SQL day (both ends; a day item), e.g. into the past. */
const redate = (tripId: number, expr: string) =>
  q(`UPDATE trips SET precision = 'day', start_text = to_char(${expr}, 'YYYY-MM-DD'), end_text = to_char(${expr}, 'YYYY-MM-DD') WHERE id = $1`, [tripId]);
const watch = (tripId: number, destinations: string, nights = 7, target: number | null = null) =>
  q('INSERT INTO trip_fare_watches (trip_id, destinations, nights, target_price) VALUES ($1, $2::text[], $3, $4)', [tripId, `{${destinations}}`, nights, target]);
/** The planner's searches for a plan, over Postgres's today. */
async function searchesOf(date: string, destinations: string[], home: string[], nights = 7, members = 1): Promise<FareSearch[]> {
  return planFareSearches({ today: await sqlDay('CURRENT_DATE'), planDate: date, nights, members, homeAirports: home, destinations }).searches;
}
/** Moves every stored check (or one item's) `days` back, as a later morning would find them. */
const ageChecks = (days: number, tripId?: number) =>
  q(`UPDATE fare_checks SET checked_on = checked_on - $1::int, checked_at = checked_at - make_interval(days => $1::int)
      ${tripId === undefined ? '' : 'WHERE trip_id = $2'}`, tripId === undefined ? [days] : [days, tripId]);
const checksOf = async (tripId: number) => (await q(
  `SELECT status, failure, price FROM fare_checks WHERE trip_id = $1 ORDER BY checked_at, id`, [tripId])).rows;
const dealsOf = async (tripId: number, open?: boolean) => (await q(
  `SELECT kind, price, (closed_at IS NULL) AS open FROM fare_deals WHERE trip_id = $1 ${open === undefined ? '' : open ? 'AND closed_at IS NULL' : 'AND closed_at IS NOT NULL'}
    ORDER BY id`, [tripId])).rows;
const usage = async () => (await q(`SELECT to_char(month, 'YYYY-MM-DD') AS month, used FROM fare_search_usage ORDER BY month`)).rows;
const thisMonth = () => sqlDay(`date_trunc('month', CURRENT_DATE)`);
const counts = async () => (await one(
  `SELECT (SELECT count(*) FROM fare_checks)::int AS checks, (SELECT count(*) FROM fare_search_usage)::int AS usage,
          (SELECT count(*) FROM fare_deals)::int AS deals, (SELECT count(*) FROM fare_deal_notices)::int AS notices`));

beforeAll(async () => {
  vi.stubGlobal('fetch', guard);
  installFabricatedVapid();
  await clearFares();
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQFW1 %'`);
  await resetAuth();
  owner = await bootstrapOwner();
  second = await enrolSecondUser(owner.token);
  await q(`UPDATE users SET display_name = 'ZQFW1 owner' WHERE id = $1`, [owner.userId]);
  await q(`UPDATE users SET display_name = 'ZQFW1 second' WHERE id = $1`, [second.userId]);
  revokedId = Number((await one(`INSERT INTO users (display_name, revoked_at) VALUES ('ZQFW1 revoked', NOW()) RETURNING id`)).id);
  alice = Number((await one(`INSERT INTO household_members (display_name) VALUES ('ZQFW1 Name') RETURNING id`)).id);
  bob = Number((await one(`INSERT INTO household_members (display_name) VALUES ('zqfw1member') RETURNING id`)).id);
}, 60 * 1000);
beforeEach(async () => {
  await clearFares();
  await unsubscribe(ENDPOINT.owner);
  await unsubscribe(ENDPOINT.second);
  await unsubscribe(ENDPOINT.revoked);
  PUSHES.length = 0;
  LOGS.length = 0;
  H.sendCalls.length = 0;
  H.throwStore = false;
  H.throwRecord = false;
  H.dayShift = 0;
});
afterAll(async () => {
  H.dayShift = 0;
  await clearFares();
  for (const e of Object.values(ENDPOINT)) await unsubscribe(e);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQFW1 %' OR display_name = 'zqfw1member'`);
  await resetAuth();
  delete process.env.VAPID_PRIVATE_KEY;
  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_SUBJECT;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the daily fare step (FW1-R1 to FW1-R12)', () => {
  it('FW1-R1: with no key the step resolves, calls nothing, writes nothing and logs one fixed line; with a key but no home airports the same', async () => {
    expect(process.env.SERPAPI_KEY).toBeUndefined();
    const p = await plan('JP', 30);
    await watch(p.id, 'NRT');
    const s = serp(() => fixture('ok'));
    await expect(runFareWatchDaily({ fetch: s.fetch, cap: 200 })).resolves.toBeUndefined();
    await expect(runFareWatchDaily({ fetch: s.fetch, apiKey: '   ', cap: 200 })).resolves.toBeUndefined();
    expect(s.calls).toHaveLength(0);
    expect(await counts()).toEqual({ checks: 0, usage: 0, deals: 0, notices: 0 });
    expect(fareLogs().map((l) => JSON.parse(l).message)).toEqual(['fare watch skipped, not set up', 'fare watch skipped, not set up']);
    LOGS.length = 0;
    await expect(run(s)).resolves.toBeUndefined();
    expect(s.calls).toHaveLength(0);
    expect(await counts()).toEqual({ checks: 0, usage: 0, deals: 0, notices: 0 });
    expect(fareLogs().map((l) => JSON.parse(l).message)).toEqual(['fare watch skipped, no home airports']);
  });

  it('FW1-R2: one request per search with both lists comma-joined, the member count as adults, and the OK fixture stored column by column', async () => {
    await setHome('JFK,ATL');
    const p = await plan('JP', 30, 'day', [alice, bob]);
    await watch(p.id, 'NRT,HND', 7, null);
    const s = serp(() => fixture('ok'));
    await run(s);
    expect(s.calls).toHaveLength(1);
    const u = s.calls[0].url;
    expect(u.searchParams.get('departure_id')).toBe('ATL,JFK');
    expect(u.searchParams.get('arrival_id')).toBe('HND,NRT');
    expect(u.searchParams.get('adults')).toBe('2');
    expect(u.searchParams.get('outbound_date')).toBe(await sqlDay('CURRENT_DATE + 30'));
    expect(u.searchParams.get('return_date')).toBe(await sqlDay('CURRENT_DATE + 37'));
    for (const canary of ['ZQFW1 Name', 'zqfw1member', 'Japan', 'departure_token', 'ZQFW1TOKEN']) expect(decodeURIComponent(u.href)).not.toContain(canary);
    const row = await one(
      `SELECT search_key, to_char(outbound_date, 'YYYY-MM-DD') AS outbound, to_char(return_date, 'YYYY-MM-DD') AS ret, adults, departure_ids, arrival_ids,
              status, failure, price, airlines, stops, price_level, typical_low, typical_high, (checked_on = CURRENT_DATE) AS today
         FROM fare_checks WHERE trip_id = $1`, [p.id]);
    const [expected] = await searchesOf(p.date, ['HND', 'NRT'], ['ATL', 'JFK'], 7, 2);
    expect(row).toEqual({
      search_key: expected.searchKey, outbound: expected.outboundDate, ret: expected.returnDate, adults: 2, departure_ids: 'ATL,JFK', arrival_ids: 'HND,NRT',
      status: 'ok', failure: null, price: 700, airlines: 'ZQFW1 Air, ZQFW1 Wings', stops: 1, price_level: 'low', typical_low: 800, typical_high: 1200, today: true,
    });
    const deals = await dealsOf(p.id);
    expect(deals).toEqual([{ kind: 'price_level', price: 700, open: true }]);
    // The evidence transcript (SPEC.md "Evidence required"): the request with the key redacted, the stored row, the deals.
    const redacted = u.href.replace(KEY, 'REDACTED');
    process.stdout.write(`FW1-R2 TRANSCRIPT request ${redacted}\nFW1-R2 TRANSCRIPT stored ${JSON.stringify(row)}\nFW1-R2 TRANSCRIPT deals ${JSON.stringify(deals)}\n`);
    expect(await usage()).toEqual([{ month: await thisMonth(), used: 1 }]);
  });

  it('FW1-R2: a month plan 40 days out gets exactly the planner\'s outbound days, one call each', async () => {
    await setHome('ATL');
    const p = await plan('JP', 40, 'month');
    await watch(p.id, 'NRT');
    const s = serp(() => fixture('no-insights'));
    await run(s);
    const expected = (await searchesOf(p.date, ['NRT'], ['ATL'])).map((x) => x.outboundDate);
    expect(expected.length).toBeGreaterThan(0);
    expect(s.calls.map((c) => c.url.searchParams.get('outbound_date'))).toEqual(expected);
  });

  it('FW1-R3: a plan dated yesterday or today costs nothing, and beyond 330 days costs nothing', async () => {
    await setHome('ATL');
    const yesterday = await plan('FR', -1);
    const today = await plan('DE', 0);
    const far = await plan('IT', 331);
    for (const p of [yesterday, today, far]) await watch(p.id, 'CDG');
    const s = serp(() => fixture('no-insights'));
    await run(s);
    expect(s.calls).toHaveLength(0);
    expect(await usage()).toEqual([]);
    expect((await counts()).checks).toBe(0);
  });

  it('FW1-R3 (G3 A3e): on a database day that is the 10th, the current month searches exactly its 14th and 21st, on any real date', async () => {
    // n is SQL's: the days from the real today to the 10th of next month (see the header).
    const n = Number((await one(`SELECT ((date_trunc('month', CURRENT_DATE) + interval '1 month')::date + 9 - CURRENT_DATE)::int AS n`)).n);
    expect(n).toBeGreaterThan(0);
    H.dayShift = n;
    expect((await sqlDay('CURRENT_DATE')).slice(8)).toBe('10');
    await setHome('ATL');
    const current = await plan('JP', 0, 'month');
    const yesterday = await plan('FR', -1);
    const today = await plan('DE', 0);
    await watch(current.id, 'NRT');
    for (const p of [yesterday, today]) await watch(p.id, 'CDG');
    const s = serp(() => fixture('no-insights'));
    await run(s);
    const fourteenth = await sqlDay(`date_trunc('month', CURRENT_DATE)::date + 13`);
    const twentyFirst = await sqlDay(`date_trunc('month', CURRENT_DATE)::date + 20`);
    expect(s.calls).toHaveLength(2);
    expect(s.calls.map((c) => c.url.searchParams.get('outbound_date'))).toEqual([fourteenth, twentyFirst]);
    expect(s.calls.every((c) => c.url.searchParams.get('arrival_id') === 'NRT')).toBe(true);
    // The planner agrees over the same shifted day, and the 7th is not in it.
    expect((await searchesOf(current.date, ['NRT'], ['ATL'])).map((x) => x.outboundDate)).toEqual([fourteenth, twentyFirst]);
    expect(await usage()).toEqual([{ month: await thisMonth(), used: 2 }]);
    expect((await counts()).checks).toBe(2);
    H.dayShift = 0;
  });

  it('FW1-R4: the cadence bands decide which searches are sent, and a failed attempt counts as one', async () => {
    await setHome('ATL');
    const cases: { code: string; dest: string; offset: number; since: number; status?: string; expect: boolean }[] = [
      { code: 'FR', dest: 'CDG', offset: 10, since: 1, expect: true },
      { code: 'DE', dest: 'FRA', offset: 10, since: 0, expect: false },
      { code: 'IT', dest: 'FCO', offset: 40, since: 2, expect: false },
      { code: 'ES', dest: 'MAD', offset: 40, since: 3, expect: true },
      { code: 'GB', dest: 'LHR', offset: 100, since: 6, expect: false },
      { code: 'IE', dest: 'DUB', offset: 100, since: 7, expect: true },
      { code: 'PT', dest: 'LIS', offset: 10, since: 0, status: 'failed', expect: false },
      { code: 'NL', dest: 'AMS', offset: 10, since: 0, status: 'empty', expect: false },
    ];
    for (const c of cases) {
      const p = await plan(c.code, c.offset);
      await watch(p.id, c.dest);
      const [srch] = await searchesOf(p.date, [c.dest], ['ATL']);
      const status = c.status ?? 'ok';
      await q(`INSERT INTO fare_checks (trip_id, search_key, outbound_date, return_date, adults, departure_ids, arrival_ids, checked_at, checked_on, status, failure, price)
               VALUES ($1, $2, $3::date, $4::date, 1, 'ATL', $5, NOW() - make_interval(days => $6), CURRENT_DATE - $6::int, $7, $8, $9)`,
        [p.id, srch.searchKey, srch.outboundDate, srch.returnDate, c.dest, c.since, status, status === 'failed' ? 'http' : null, status === 'ok' ? 600 : null]);
    }
    const s = serp(() => fixture('no-insights'));
    await run(s);
    expect(s.calls.map((c) => c.url.searchParams.get('arrival_id')).sort()).toEqual(cases.filter((c) => c.expect).map((c) => c.dest).sort());
  });

  it('FW1-R5: under a cap of 3 only the three soonest of five due searches are sent, a second run sends none, and the page shows used 3 of 3', async () => {
    await setHome('ATL');
    const dests = ['CDG', 'FRA', 'FCO', 'MAD', 'LHR'];
    const ids: number[] = [];
    for (let i = 0; i < 5; i++) {
      const p = await plan(['FR', 'DE', 'IT', 'ES', 'GB'][i], 24 - i);
      ids.push(p.id);
      await watch(p.id, dests[i]);
    }
    // Last month's counter at the cap does not limit this month.
    await q(`INSERT INTO fare_search_usage (month, used) VALUES ((date_trunc('month', CURRENT_DATE) - interval '1 month')::date, 3)`);
    const s = serp(() => fixture('no-insights'));
    await run(s, 3);
    expect(s.calls.map((c) => c.url.searchParams.get('arrival_id'))).toEqual(['LHR', 'MAD', 'FCO']);
    expect(await usage()).toHaveLength(2);
    expect((await one(`SELECT used FROM fare_search_usage WHERE month = date_trunc('month', CURRENT_DATE)::date`)).used).toBe(3);
    expect((await counts()).checks).toBe(3);
    expect(await checksOf(ids[0])).toEqual([]);
    expect(await checksOf(ids[1])).toEqual([]);
    const again = serp(() => fixture('no-insights'));
    await run(again, 3);
    expect(again.calls).toHaveLength(0);
    const before = process.env.FARE_WATCH_MONTHLY_CAP;
    process.env.FARE_WATCH_MONTHLY_CAP = '3';
    try {
      const r = await settingsRoute.GET(new NextRequest(`${ORIGIN}/api/v1/fares/settings`, { headers: { host: 'localhost:3000', ...cookie(owner.token) } }));
      expect(((await r.json()) as { data: { used: number; cap: number } }).data).toMatchObject({ used: 3, cap: 3 });
    } finally {
      if (before === undefined) delete process.env.FARE_WATCH_MONTHLY_CAP; else process.env.FARE_WATCH_MONTHLY_CAP = before;
    }
    // Deleting every watch and re-creating them does not reset the counter.
    await q('DELETE FROM trip_fare_watches');
    for (let i = 0; i < 5; i++) await watch(ids[i], dests[i]);
    const recreated = serp(() => fixture('no-insights'));
    await run(recreated, 3);
    expect(recreated.calls).toHaveLength(0);
    expect((await one(`SELECT used FROM fare_search_usage WHERE month = date_trunc('month', CURRENT_DATE)::date`)).used).toBe(3);
    expect(fareLogs().some((l) => JSON.parse(l).message === 'fare watch stopped, monthly search limit reached')).toBe(true);
  });

  it('FW1-R5: a cap of 0 sends nothing and writes no check; the slot is taken before the send, so a throwing stub still counts', async () => {
    await setHome('ATL');
    const p = await plan('JP', 20);
    await watch(p.id, 'NRT');
    const s = serp(() => fixture('ok'));
    await run(s, 0);
    expect(s.calls).toHaveLength(0);
    expect(await counts()).toEqual({ checks: 0, usage: 0, deals: 0, notices: 0 });
    const throwing = serp(() => { throw new Error(`ZQFW1 ${KEY}`); });
    await run(throwing, 5);
    expect(throwing.calls).toHaveLength(1);
    expect(await usage()).toEqual([{ month: await thisMonth(), used: 1 }]);
    expect(await checksOf(p.id)).toEqual([{ status: 'failed', failure: 'network', price: null }]);
  });

  it('FW1-R6: a 500, a timeout and an OK answer are three attempts, the failures stored as their words, and no key or URL is kept anywhere', async () => {
    await setHome('ATL');
    const a = await plan('FR', 10);
    const b = await plan('DE', 11);
    const c = await plan('JP', 12);
    await watch(a.id, 'CDG');
    await watch(b.id, 'FRA');
    await watch(c.id, 'NRT');
    const s = serp((u) => {
      const arr = u.searchParams.get('arrival_id');
      if (arr === 'CDG') return new Response(`ZQFW1 ${u.href}`, { status: 500 });
      if (arr === 'FRA') throw Object.assign(new Error(`ZQFW1 aborted ${u.href}`), { name: 'AbortError' });
      return fixture('ok');
    });
    await expect(run(s)).resolves.toBeUndefined();
    expect(s.calls).toHaveLength(3);
    expect(await checksOf(a.id)).toEqual([{ status: 'failed', failure: 'http', price: null }]);
    expect(await checksOf(b.id)).toEqual([{ status: 'failed', failure: 'timeout', price: null }]);
    expect(await checksOf(c.id)).toEqual([{ status: 'ok', failure: null, price: 700 }]);
    expect(await dealsOf(a.id)).toEqual([]);
    expect(await dealsOf(b.id)).toEqual([]);
    const stored = (await q('SELECT row_to_json(c)::text AS r FROM fare_checks c')).rows.map((r) => r.r).join('\n');
    expect(stored).not.toContain(KEY);
    expect(stored).not.toMatch(/https?:|serpapi|aborted/i);
    for (const line of LOGS) {
      expect(line).not.toContain(KEY);
      expect(line).not.toMatch(/https?:\/\//);
    }
    const done = fareLogs().map((l) => JSON.parse(l)).find((l) => l.message === 'fare watch pass done');
    expect(done).toMatchObject({ due: 3, sent: 3, failed: 2 });
  });

  it('FW1-R6 (G3 A3c): a check sent but not stored logs its own fixed line and is counted apart from search failures', async () => {
    await setHome('ATL');
    const a = await plan('FR', 10);
    const b = await plan('JP', 11);
    await watch(a.id, 'CDG');
    await watch(b.id, 'NRT');
    H.throwRecord = true;
    const s = serp((u) => (u.searchParams.get('arrival_id') === 'CDG' ? new Response('{}', { status: 500 }) : fixture('ok')));
    await expect(run(s)).resolves.toBeUndefined();
    // Both were sent and both slots are spent; neither attempt was stored.
    expect(s.calls).toHaveLength(2);
    expect(await usage()).toEqual([{ month: await thisMonth(), used: 2 }]);
    expect((await counts()).checks).toBe(0);
    const lines = fareLogs().map((l) => JSON.parse(l));
    expect(lines.filter((l) => l.message === 'fare check not stored')).toHaveLength(2);
    // The 500 is one search failure; the two store failures are counted on their own.
    expect(lines.find((l) => l.message === 'fare watch pass done')).toMatchObject({ sent: 2, failed: 1, unstored: 2, opened: 0 });
    expect(LOGS.join('\n')).not.toContain('ZQFW1 store write failure');
    for (const line of LOGS) expect(line).not.toContain(KEY);
  });

  it('FW1-R7: target strictly below, new low never on a first check, price level only for low, and all three from one check', async () => {
    await setHome('ATL');
    const mk = async (code: string, dest: string, target: number | null) => { const p = await plan(code, 20); await watch(p.id, dest, 7, target); return p.id; };
    const t450 = await mk('FR', 'CDG', 500);
    const t500 = await mk('DE', 'FRA', 500);
    const t499 = await mk('IT', 'FCO', 500);
    const nLow = await mk('ES', 'MAD', null);
    const nEq = await mk('GB', 'LHR', null);
    const nHigh = await mk('IE', 'DUB', null);
    const lvl = await mk('PT', 'LIS', null);
    const noLvl = await mk('NL', 'AMS', null);
    const all = await mk('JP', 'NRT', 800);
    const first: Record<string, string> = {
      CDG: offer(450), FRA: offer(500), FCO: offer(499), MAD: offer(600), LHR: offer(600), DUB: offer(600),
      LIS: fixture('ok'), AMS: fixture('no-insights'), NRT: offer(750),
    };
    await run(serp((u) => first[u.searchParams.get('arrival_id')!]));
    expect(await dealsOf(t450)).toEqual([{ kind: 'target', price: 450, open: true }]);
    expect(await dealsOf(t500)).toEqual([]);
    expect(await dealsOf(t499)).toEqual([{ kind: 'target', price: 499, open: true }]);
    for (const id of [nLow, nEq, nHigh, noLvl]) expect(await dealsOf(id)).toEqual([]);
    expect(await dealsOf(lvl)).toEqual([{ kind: 'price_level', price: 700, open: true }]);
    expect(await dealsOf(all)).toEqual([{ kind: 'target', price: 750, open: true }]);
    await ageChecks(30);
    const later: Record<string, string> = { ...first, MAD: offer(500), LHR: offer(600), DUB: offer(700), NRT: fixture('ok') };
    await run(serp((u) => later[u.searchParams.get('arrival_id')!]));
    expect(await dealsOf(nLow)).toEqual([{ kind: 'new_low', price: 500, open: true }]);
    expect(await dealsOf(nEq)).toEqual([]);
    expect(await dealsOf(nHigh)).toEqual([]);
    // One check opens three deals, each at its price; the earlier target deal at 750 is replaced at 700.
    expect(await dealsOf(all, true)).toEqual([
      { kind: 'target', price: 700, open: true }, { kind: 'new_low', price: 700, open: true }, { kind: 'price_level', price: 700, open: true },
    ]);
    const checkIds = (await q(`SELECT DISTINCT check_id FROM fare_deals WHERE trip_id = $1 AND closed_at IS NULL`, [all])).rows;
    expect(checkIds).toHaveLength(1);
  });

  it('FW1-R8: the same price twice is one deal and one notice; lower re-opens and notifies again; the target closes only at or above it; empty and failed change nothing', async () => {
    await setHome('ATL');
    await subscribe(ENDPOINT.owner, owner.userId);
    const p = await plan('JP', 20);
    await watch(p.id, 'NRT', 7, 500);
    const step = async (body: string | (() => Response)) => {
      await run(serp(() => (typeof body === 'string' ? body : body())));
      await ageChecks(30);
    };
    const notices = async () => Number((await one('SELECT count(*)::int AS n FROM fare_deal_notices WHERE user_id = $1', [owner.userId])).n);
    await step(offer(450));
    await step(offer(450));
    expect(await dealsOf(p.id)).toEqual([{ kind: 'target', price: 450, open: true }]);
    expect(await notices()).toBe(1);
    expect(PUSHES.filter((x) => x.url === ENDPOINT.owner)).toHaveLength(1);
    await step(offer(400));
    expect(await dealsOf(p.id)).toEqual([
      { kind: 'target', price: 450, open: false }, { kind: 'target', price: 400, open: true }, { kind: 'new_low', price: 400, open: true },
    ]);
    expect(await notices()).toBe(3);
    expect(PUSHES.filter((x) => x.url === ENDPOINT.owner)).toHaveLength(2);
    // An empty and a failed check between changes nothing.
    await step(fixture('empty'));
    await step(() => new Response('{}', { status: 500 }));
    expect(await dealsOf(p.id, true)).toEqual([{ kind: 'target', price: 400, open: true }, { kind: 'new_low', price: 400, open: true }]);
    // Higher but still below the target: the target deal stays, the new-low deal closes.
    await step(offer(480));
    expect(await dealsOf(p.id, true)).toEqual([{ kind: 'target', price: 400, open: true }]);
    // At the target: closed. Closing never pings.
    const pushesBefore = PUSHES.length;
    await step(offer(500));
    expect(await dealsOf(p.id, true)).toEqual([]);
    expect(PUSHES.length).toBe(pushesBefore);
  });

  it('FW1-R9: two outbound days of one month watch keep separate deals and new lows; edited nights start a fresh lineage', async () => {
    await setHome('ATL');
    const p = await plan('JP', 70, 'month');
    await watch(p.id, 'NRT');
    const [s1, s2] = await searchesOf(p.date, ['NRT'], ['ATL']);
    const price: Record<string, number> = { [s1.outboundDate]: 600, [s2.outboundDate]: 600 };
    const body = (u: URL) => offer(price[u.searchParams.get('outbound_date')!] ?? 600);
    await run(serp(body));
    await ageChecks(30);
    price[s1.outboundDate] = 500;
    await run(serp(body));
    const deals = async () => (await q(`SELECT kind, search_key, price FROM fare_deals WHERE trip_id = $1 AND closed_at IS NULL ORDER BY id`, [p.id])).rows;
    expect(await deals()).toEqual([{ kind: 'new_low', search_key: s1.searchKey, price: 500 }]);
    // A low on the second day neither closes nor satisfies the first's.
    await ageChecks(30);
    price[s2.outboundDate] = 550;
    await run(serp(body));
    expect(await deals()).toEqual([{ kind: 'new_low', search_key: s1.searchKey, price: 500 }, { kind: 'new_low', search_key: s2.searchKey, price: 550 }]);
    // Edited nights: new keys, whose first check is not a new low even at a far lower price. The old keys
    // are no longer current, so the step closes their deals before it sends anything (G3 A3b; this
    // supersedes SPEC R9's "the old key's open deal stays").
    await ageChecks(30);
    await q('UPDATE trip_fare_watches SET nights = 9 WHERE trip_id = $1', [p.id]);
    price[s1.outboundDate] = 100;
    await run(serp(body));
    expect(await deals()).toEqual([]);
    const [n1] = await searchesOf(p.date, ['NRT'], ['ATL'], 9);
    expect((await loadFareSummaries())[String(p.id)]).toMatchObject({ price: 100, deal: false });
    expect((await q('SELECT count(*)::int AS n FROM fare_deals WHERE search_key = $1', [n1.searchKey])).rows[0].n).toBe(0);
    expect((await q('SELECT count(*)::int AS n FROM fare_deals WHERE trip_id = $1 AND closed_at IS NOT NULL', [p.id])).rows[0].n).toBe(2);
  });

  it('FW1-R10: one content-free ping per active user per run, notices only when delivered, the unreached retried alone, the revoked never', async () => {
    await setHome('ATL');
    await subscribe(ENDPOINT.owner, owner.userId);
    await subscribe(ENDPOINT.revoked, revokedId);
    const p = await plan('JP', 20, 'day', [alice]);
    await watch(p.id, 'NRT', 7, 800);
    // The second run of the same search would need a later day; one check opens three deals here.
    await run(serp(() => offer(750)));
    await ageChecks(30);
    await run(serp(() => fixture('ok')));
    expect((await dealsOf(p.id, true)).map((d) => d.kind)).toEqual(['target', 'new_low', 'price_level']);
    // Owner pinged once per run with deals (run 1: target; run 2: the three); second has no device.
    expect(PUSHES.map((x) => x.url)).toEqual([ENDPOINT.owner, ENDPOINT.owner]);
    for (const push of PUSHES) {
      expect(push.body === undefined || push.body === null || push.body === '' || (push.body instanceof Uint8Array && push.body.length === 0)).toBe(true);
      expect(JSON.stringify(push)).not.toMatch(/Japan|NRT|ATL|700|750|fare|ZQFW1 Name/);
    }
    for (const call of H.sendCalls) {
      expect(call).toHaveLength(2);
      expect(call[0]).toBe('normal');
    }
    const noticeUsers = async () => (await q('SELECT DISTINCT user_id FROM fare_deal_notices ORDER BY user_id')).rows.map((r) => Number(r.user_id));
    expect(await noticeUsers()).toEqual([owner.userId]);
    // The second user subscribes: the next run pings only them, once, for all open deals.
    PUSHES.length = 0;
    await subscribe(ENDPOINT.second, second.userId);
    await run(serp(() => fixture('ok')));
    expect(PUSHES.map((x) => x.url)).toEqual([ENDPOINT.second]);
    expect(await noticeUsers()).toEqual([owner.userId, second.userId].sort((x, y) => x - y));
    expect(Number((await one('SELECT count(*)::int AS n FROM fare_deal_notices WHERE user_id = $1', [second.userId])).n)).toBe(3);
    // Nothing new: nothing sent. The revoked user was never sent anything.
    PUSHES.length = 0;
    await ageChecks(30);
    await run(serp(() => fixture('ok')));
    expect(PUSHES).toEqual([]);
    expect(H.sendCalls.every((c) => c[1] !== revokedId)).toBe(true);
  });

  it('FW1-R11: the alert loader lists open deals of plans not past, newest first, with label, price and kind, and nothing otherwise', async () => {
    expect(await loadFareDealAlerts()).toEqual([]);
    await setHome('ATL');
    const a = await plan('JP', 20);
    const b = await plan('FR', 21);
    await watch(a.id, 'NRT', 7, 800);
    await watch(b.id, 'CDG', 7, 800);
    await run(serp((u) => (u.searchParams.get('arrival_id') === 'NRT' ? offer(700) : offer(650))));
    const alerts = await loadFareDealAlerts();
    expect(alerts.map((x) => ({ tripId: x.tripId, placeLabel: x.placeLabel, kind: x.kind, price: x.price, daysSince: x.daysSince })).sort((x, y) => x.tripId - y.tripId))
      .toEqual([
        { tripId: a.id, placeLabel: 'Japan', kind: 'target', price: 700, daysSince: 0 },
        { tripId: b.id, placeLabel: 'France', kind: 'target', price: 650, daysSince: 0 },
      ].sort((x, y) => x.tripId - y.tripId));
    expect(alerts[0].id).toBeGreaterThan(alerts[1].id);
    // A plan moved into the past: its deal is no longer listed.
    await redate(a.id, 'CURRENT_DATE - 1');
    expect((await loadFareDealAlerts()).map((x) => x.tripId)).toEqual([b.id]);
    await q('UPDATE fare_deals SET closed_at = NOW()');
    expect(await loadFareDealAlerts()).toEqual([]);
    const src = readFileSync(new URL('../../../../lib/fareWatchStore.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/\btransactions\b/i);
  });

  it('FW1-R12: while another connection holds the lock the step returns at once; the lock is released on success and on a thrown store error', async () => {
    await setHome('ATL');
    const p = await plan('JP', 20);
    await watch(p.id, 'NRT');
    const holder = await db.connect();
    try {
      await holder.query(`SELECT pg_advisory_lock(hashtext($1))`, [LOCK_NAME]);
      const s = serp(() => fixture('ok'));
      await run(s);
      expect(s.calls).toHaveLength(0);
      expect(await counts()).toEqual({ checks: 0, usage: 0, deals: 0, notices: 0 });
      expect(fareLogs().map((l) => JSON.parse(l).message)).toEqual(['fare watch skipped, another run holds the lock']);
    } finally {
      await holder.query(`SELECT pg_advisory_unlock(hashtext($1))`, [LOCK_NAME]);
      holder.release();
    }
    const free = async () => {
      const c = await db.connect();
      try {
        const got = (await c.query(`SELECT pg_try_advisory_lock(hashtext($1)) AS ok`, [LOCK_NAME])).rows[0].ok as boolean;
        if (got) await c.query(`SELECT pg_advisory_unlock(hashtext($1))`, [LOCK_NAME]);
        return got;
      } finally {
        c.release();
      }
    };
    await run(serp(() => fixture('ok')));
    expect((await counts()).checks).toBe(1);
    expect(await free()).toBe(true);
    H.throwStore = true;
    LOGS.length = 0;
    await expect(run(serp(() => fixture('ok')))).resolves.toBeUndefined();
    expect(fareLogs().map((l) => JSON.parse(l).message)).toEqual(['fare watch pass failed']);
    expect(LOGS.join('\n')).not.toContain('ZQFW1 store failure');
    expect(await free()).toBe(true);
  });

  it('FW1-R12: runDailyJob with no key and the push stub makes zero fare calls, and the step runs between the loyalty alerts and the digest', async () => {
    await setHome('ATL');
    const p = await plan('JP', 20);
    await watch(p.id, 'NRT');
    await expect(runDailyJob()).resolves.toBeUndefined();
    expect(await counts()).toEqual({ checks: 0, usage: 0, deals: 0, notices: 0 });
    expect(fareLogs().map((l) => JSON.parse(l).message)).toContain('fare watch skipped, not set up');
    const src = readFileSync(new URL('../../../../lib/scheduler.ts', import.meta.url), 'utf8');
    const at = (s: string) => src.indexOf(s);
    expect(at('await runLoyaltyAlertsDaily();')).toBeGreaterThan(0);
    expect(at('await runFareWatchDaily();')).toBeGreaterThan(at('await runLoyaltyAlertsDaily();'));
    expect(at('await runDailyDigest()')).toBeGreaterThan(at('await runFareWatchDaily();'));
  });
  // ─── G3 A3b: a deal lives only as long as its search is current ────────────────────────────────

  /** A raw ok check and an open deal on `key`, as the step would have written them on an earlier day. */
  async function rawDeal(tripId: number, key: string, outbound: string, ret: string, kind = 'target', price = 450): Promise<number> {
    const check = Number((await one(
      `INSERT INTO fare_checks (trip_id, search_key, outbound_date, return_date, adults, departure_ids, arrival_ids, checked_at, checked_on, status, price)
       VALUES ($1, $2, $3::date, $4::date, 1, 'ATL', 'NRT', NOW() - interval '5 days', CURRENT_DATE - 5, 'ok', $5) RETURNING id`,
      [tripId, key, outbound, ret, price])).id);
    return Number((await one('INSERT INTO fare_deals (trip_id, kind, search_key, check_id, price) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [tripId, kind, key, check, price])).id);
  }
  const isOpen = async (dealId: number) => (await one('SELECT (closed_at IS NULL) AS open FROM fare_deals WHERE id = $1', [dealId])).open as boolean;
  type Who = EnrolledUser;
  const routeReq = (method: string, path: string, who: Who, body?: unknown) => new NextRequest(`${ORIGIN}/api/v1${path}`, {
    method, headers: { host: 'localhost:3000', ...cookie(who.token), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  } as ConstructorParameters<typeof NextRequest>[1]);

  it('FW1-R13: a deal whose departure has passed, or whose plan has passed, is closed by the step before the key check and is never announced', async () => {
    await setHome('ATL');
    await subscribe(ENDPOINT.owner, owner.userId);
    // A month plan still ahead, with one deal on a current search and one on a departure day already gone.
    const month = await plan('JP', 70, 'month');
    await watch(month.id, 'NRT');
    const [cur] = await searchesOf(month.date, ['NRT'], ['ATL']);
    const live = await rawDeal(month.id, cur.searchKey, cur.outboundDate, cur.returnDate);
    const gone = await sqlDay('CURRENT_DATE - 1');
    const goneRet = await sqlDay('CURRENT_DATE + 6');
    const aged = await rawDeal(month.id, `${gone}|${goneRet}|1|ATL|NRT`, gone, goneRet);
    // A day plan whose date has passed, with its deal still open.
    const past = await plan('FR', 20);
    await watch(past.id, 'CDG');
    const [pk] = await searchesOf(past.date, ['CDG'], ['ATL']);
    const pastDeal = await rawDeal(past.id, pk.searchKey, pk.outboundDate, pk.returnDate);
    await redate(past.id, 'CURRENT_DATE - 1');
    // Before any close, the pending notices already leave the past plan's deal out (the card's rule).
    expect((await pendingFareNotices()).get(owner.userId)).toEqual([live, aged]);
    // No key: the step closes the two stale deals, keeps the current one, sends nothing and logs only its skip line.
    const noKey = serp(() => fixture('ok'));
    await runFareWatchDaily({ fetch: noKey.fetch, cap: 200 });
    expect(noKey.calls).toHaveLength(0);
    expect([await isOpen(live), await isOpen(aged), await isOpen(pastDeal)]).toEqual([true, false, false]);
    expect(fareLogs().map((l) => JSON.parse(l).message)).toEqual(['fare watch skipped, not set up']);
    expect(PUSHES).toEqual([]);
    // With a key and a cap of 0 (so no fare request either way), the push step announces the current deal only.
    await run(serp(() => fixture('ok')), 0);
    expect(PUSHES.map((x) => x.url)).toEqual([ENDPOINT.owner]);
    expect((await q('SELECT deal_id FROM fare_deal_notices ORDER BY deal_id')).rows.map((r) => Number(r.deal_id))).toEqual([live]);
    expect(fareLogs().map((l) => JSON.parse(l)).find((l) => l.message === 'fare watch pass done')).toMatchObject({ closed: 0, sent: 0, pinged: 1 });
    // The bell card and the row's Deal mark see only the current deal.
    expect((await loadFareDealAlerts()).map((x) => x.id)).toEqual([live]);
    expect((await loadFareSummaries())[String(past.id)].deal).toBe(false);
    expect(await counts()).toMatchObject({ usage: 0 });
  });

  it('FW1-R14: a watch edit closes the old search\'s open deal at once, in the same request, and leaves a deal on the new search open', async () => {
    await setHome('ATL');
    const p = await plan('JP', 30);
    await watch(p.id, 'NRT', 7, 800);
    const [oldKey] = await searchesOf(p.date, ['NRT'], ['ATL'], 7);
    const [newKey] = await searchesOf(p.date, ['NRT'], ['ATL'], 9);
    const oldDeal = await rawDeal(p.id, oldKey.searchKey, oldKey.outboundDate, oldKey.returnDate);
    const newDeal = await rawDeal(p.id, newKey.searchKey, newKey.outboundDate, newKey.returnDate, 'new_low', 400);
    expect((await loadFareSummaries())[String(p.id)].deal).toBe(true);
    const r = await watchRoute.PUT(routeReq('PUT', `/trips/${p.id}/fare-watch`, owner, { destinations: ['NRT'], nights: 9, targetPrice: 800 }),
      { params: Promise.resolve({ id: String(p.id) }) });
    expect(r.status).toBe(200);
    // No run in between: the PUT itself closed the old key's deal; the guard saw no request and nothing was pushed.
    expect([await isOpen(oldDeal), await isOpen(newDeal)]).toEqual([false, true]);
    expect(PUSHES).toEqual([]);
    expect((await loadFareDealAlerts()).map((x) => x.id)).toEqual([newDeal]);
    // A refused edit (a destination that is a home airport) rolls back and closes nothing.
    const refused = await watchRoute.PUT(routeReq('PUT', `/trips/${p.id}/fare-watch`, owner, { destinations: ['ATL'], nights: 5 }),
      { params: Promise.resolve({ id: String(p.id) }) });
    expect(refused.status).toBe(400);
    expect(await isOpen(newDeal)).toBe(true);
  });

  it('FW1-R15: new home airports close every watch\'s deals on searches they no longer make, in the same request, with no request sent', async () => {
    await setHome('ATL');
    const a = await plan('JP', 30);
    const b = await plan('FR', 40);
    await watch(a.id, 'NRT');
    await watch(b.id, 'CDG');
    const [aOld] = await searchesOf(a.date, ['NRT'], ['ATL']);
    const [aNew] = await searchesOf(a.date, ['NRT'], ['ATL', 'JFK']);
    const [bOld] = await searchesOf(b.date, ['CDG'], ['ATL']);
    const dealAOld = await rawDeal(a.id, aOld.searchKey, aOld.outboundDate, aOld.returnDate);
    const dealANew = await rawDeal(a.id, aNew.searchKey, aNew.outboundDate, aNew.returnDate, 'new_low', 400);
    const dealBOld = await rawDeal(b.id, bOld.searchKey, bOld.outboundDate, bOld.returnDate, 'price_level', 500);
    const r = await settingsRoute.PUT(routeReq('PUT', '/fares/settings', owner, { homeAirports: ['jfk', 'ATL'] }));
    expect(r.status).toBe(200);
    expect([await isOpen(dealAOld), await isOpen(dealANew), await isOpen(dealBOld)]).toEqual([false, true, false]);
    expect(PUSHES).toEqual([]);
    expect(await counts()).toMatchObject({ usage: 0 });
    // A refused settings write (seven codes) rolls back and closes nothing.
    const refused = await settingsRoute.PUT(routeReq('PUT', '/fares/settings', owner, { homeAirports: ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF', 'GGG'] }));
    expect(refused.status).toBe(400);
    expect(await isOpen(dealANew)).toBe(true);
  });

  it('FW1-R16 (A4): a watch edit that commits while the run is checking closes the deal the run then opens on the old search, before the push step', async () => {
    await setHome('ATL');
    await subscribe(ENDPOINT.owner, owner.userId);
    const p = await plan('JP', 30);
    await watch(p.id, 'NRT', 7, 800);
    const [oldKey] = await searchesOf(p.date, ['NRT'], ['ATL'], 7);
    // The edit lands while the old search's request is out; the answer is then below the target.
    const s = serp(async () => {
      const r = await watchRoute.PUT(routeReq('PUT', `/trips/${p.id}/fare-watch`, owner, { destinations: ['NRT'], nights: 9, targetPrice: 800 }),
        { params: Promise.resolve({ id: String(p.id) }) });
      expect(r.status).toBe(200);
      return new Response(offer(500), { status: 200 });
    });
    await run(s);
    expect(s.calls).toHaveLength(1);
    expect(s.calls[0].url.searchParams.get('return_date')).toBe(oldKey.returnDate);
    // The run stored the check and opened the target deal on the old search, then closed it before announcing.
    expect(await checksOf(p.id)).toEqual([{ status: 'ok', failure: null, price: 500 }]);
    expect(await dealsOf(p.id)).toEqual([{ kind: 'target', price: 500, open: false }]);
    expect(PUSHES).toEqual([]);
    expect(await loadFareDealAlerts()).toEqual([]);
    expect((await loadFareSummaries())[String(p.id)].deal).toBe(false);
  });
});

// ─── TV1c: the daily step by travel item (TV1c-J1 to J9, SPEC-TV1c.md) ─────────────────────────────────────────

describe('the daily fare step by travel item (TV1c-J1 to J9)', () => {
  /** A raw item with any period and flags (the cases `plan` cannot make), with one member, named `ZQFW1 …`. */
  async function rawItem(name: string, period: { precision: 'day' | 'month' | 'year'; start: string } | null, flags: { went?: boolean; needsConfirm?: boolean } = {}): Promise<number> {
    const id = Number((await one(
      `INSERT INTO trips (name, note, precision, start_text, end_text, went, needs_confirm) VALUES ($1, $2, $3, $4, $4, $5, $6) RETURNING id`,
      [name, ITEM_NOTE, period?.precision ?? null, period?.start ?? null, flags.went ?? false, flags.needsConfirm ?? false])).id);
    await q('INSERT INTO trip_members (trip_id, member_id) VALUES ($1, $2)', [id, alice]);
    return id;
  }
  const arrivals = (s: { calls: Sent[] }) => s.calls.map((c) => c.url.searchParams.get('arrival_id'));
  const doneLine = () => fareLogs().map((l) => JSON.parse(l)).find((l) => l.message === 'fare watch pass done');

  it('TV1c-J1: the run goes by outbound day, then trip id ascending, then search key', async () => {
    await setHome('ATL');
    const low = await plan('FR', 20);
    const high = await plan('DE', 20);
    const sooner = await plan('IT', 15);
    expect(low.id).toBeLessThan(high.id);
    // Watches are written in the opposite order, so insertion order cannot be what decides.
    await watch(sooner.id, 'FCO');
    await watch(high.id, 'FRA');
    await watch(low.id, 'CDG');
    const month = await plan('JP', 70, 'month');
    await watch(month.id, 'NRT');
    const s = serp(() => fixture('no-insights'));
    await run(s);
    const monthDays = (await searchesOf(month.date, ['NRT'], ['ATL'])).map((x) => x.outboundDate);
    expect(arrivals(s)).toEqual(['FCO', 'CDG', 'FRA', ...monthDays.map(() => 'NRT')]);
    expect(s.calls.slice(3).map((c) => c.url.searchParams.get('outbound_date'))).toEqual(monthDays);
  });

  const J2: { label: string; make: () => Promise<number>; dest: string; overlapping?: boolean }[] = [
    { label: 'went with a future period', dest: 'MAD', make: async () => rawItem('ZQFW1 went', { precision: 'day', start: await sqlDay('CURRENT_DATE + 20') }, { went: true }) },
    { label: 'awaiting "Did you go?"', dest: 'MAD', make: async () => rawItem('ZQFW1 pending', { precision: 'day', start: await sqlDay('CURRENT_DATE + 20') }, { needsConfirm: true }) },
    { label: 'a year', dest: 'MAD', make: async () => rawItem('ZQFW1 year', { precision: 'year', start: (await sqlDay('CURRENT_DATE + 20')).slice(0, 4) }) },
    { label: 'undated', dest: 'MAD', make: async () => rawItem('ZQFW1 undated', null) },
    { label: 'past', dest: 'MAD', make: async () => rawItem('ZQFW1 past', { precision: 'day', start: await sqlDay('CURRENT_DATE - 5') }) },
    { label: 'destinations equal to every home airport', dest: 'ATL', overlapping: true, make: async () => (await plan('ES', 20)).id },
  ];
  it.each(J2)('TV1c-J2: an item that is $label sends nothing, and the run goes on to the next item', async (c) => {
    await setHome('ATL');
    const bad = await c.make();
    await watch(bad, c.dest);
    const good = await plan('JP', 21);
    await watch(good.id, 'NRT');
    const s = serp(() => fixture('no-insights'));
    await expect(run(s)).resolves.toBeUndefined();
    expect(arrivals(s)).toEqual(['NRT']);
    expect(await checksOf(bad)).toEqual([]);
    expect(doneLine()).toMatchObject({ due: 1, sent: 1, overlapping: c.overlapping ? 1 : 0 });
  });

  it('TV1c-J3: with the cap at 2 and four due searches exactly two are sent, and recreating a watch does not reset the counter', async () => {
    await setHome('ATL');
    const items: { id: number; dest: string }[] = [];
    for (const [code, dest, offset] of [['FR', 'CDG', 10], ['DE', 'FRA', 11], ['IT', 'FCO', 12], ['ES', 'MAD', 13]] as const) {
      const p = await plan(code, offset);
      await watch(p.id, dest);
      items.push({ id: p.id, dest });
    }
    const s = serp(() => fixture('no-insights'));
    await run(s, 2);
    expect(arrivals(s)).toEqual(['CDG', 'FRA']);
    expect((await one(`SELECT used FROM fare_search_usage WHERE month = date_trunc('month', CURRENT_DATE)::date`)).used).toBe(2);
    expect(fareLogs().some((l) => JSON.parse(l).message === 'fare watch stopped, monthly search limit reached')).toBe(true);
    await q('DELETE FROM trip_fare_watches WHERE trip_id = $1', [items[2].id]);
    await watch(items[2].id, 'FCO');
    const again = serp(() => fixture('no-insights'));
    await run(again, 2);
    expect(again.calls).toHaveLength(0);
    expect((await one(`SELECT used FROM fare_search_usage WHERE month = date_trunc('month', CURRENT_DATE)::date`)).used).toBe(2);
  });

  it('TV1c-J4: with no key no request is sent and one fixed line is logged', async () => {
    await setHome('ATL');
    const p = await plan('JP', 20);
    await watch(p.id, 'NRT');
    const s = serp(() => fixture('ok'));
    await runFareWatchDaily({ fetch: s.fetch, cap: 200 });
    expect(s.calls).toHaveLength(0);
    expect(fareLogs().map((l) => JSON.parse(l).message)).toEqual(['fare watch skipped, not set up']);
    expect(await counts()).toEqual({ checks: 0, usage: 0, deals: 0, notices: 0 });
  });
  it('TV1c-J4: with no home airports no request is sent and one fixed line is logged', async () => {
    const p = await plan('JP', 20);
    await watch(p.id, 'NRT');
    const s = serp(() => fixture('ok'));
    await run(s);
    expect(s.calls).toHaveLength(0);
    expect(fareLogs().map((l) => JSON.parse(l).message)).toEqual(['fare watch skipped, no home airports']);
  });

  it('TV1c-J5: a failed search is stored on its item as the class word only and does not stop the next', async () => {
    await setHome('ATL');
    const a = await plan('FR', 10);
    const b = await plan('JP', 11);
    await watch(a.id, 'CDG');
    await watch(b.id, 'NRT');
    await run(serp((u) => (u.searchParams.get('arrival_id') === 'CDG' ? new Response(`ZQFW1 ${u.href}`, { status: 502 }) : fixture('ok'))));
    expect(await checksOf(a.id)).toEqual([{ status: 'failed', failure: 'http', price: null }]);
    expect(await checksOf(b.id)).toEqual([{ status: 'ok', failure: null, price: 700 }]);
    const owners = (await q('SELECT DISTINCT trip_id FROM fare_checks ORDER BY trip_id')).rows.map((r) => Number(r.trip_id));
    expect(owners).toEqual([a.id, b.id].sort((x, y) => x - y));
    expect((await q('SELECT row_to_json(c)::text AS r FROM fare_checks c')).rows.map((r) => r.r).join('\n')).not.toMatch(/https?:|serpapi/i);
  });

  it('TV1c-J6: a target hit and a new low open deals on the item; one open deal per (trip, kind, key); a lower price closes then opens', async () => {
    await setHome('ATL');
    const p = await plan('JP', 20);
    await watch(p.id, 'NRT', 7, 800);
    await run(serp(() => offer(750)));
    expect(await dealsOf(p.id)).toEqual([{ kind: 'target', price: 750, open: true }]);
    await ageChecks(30);
    await run(serp(() => offer(600)));
    expect(await dealsOf(p.id)).toEqual([
      { kind: 'target', price: 750, open: false }, { kind: 'target', price: 600, open: true }, { kind: 'new_low', price: 600, open: true },
    ]);
    // The database refuses a second open deal of the same item, kind and key.
    const open = await one(`SELECT search_key, check_id FROM fare_deals WHERE trip_id = $1 AND kind = 'target' AND closed_at IS NULL`, [p.id]);
    await expect(q('INSERT INTO fare_deals (trip_id, kind, search_key, check_id, price) VALUES ($1, $2, $3, $4, 1)', [p.id, 'target', open.search_key, open.check_id]))
      .rejects.toThrow();
  });

  it('TV1c-J7: a deal whose item became went is closed at the start of the run and never announced', async () => {
    await setHome('ATL');
    await subscribe(ENDPOINT.owner, owner.userId);
    const p = await plan('JP', 20);
    await watch(p.id, 'NRT', 7, 800);
    await run(serp(() => offer(750)));
    expect(PUSHES.map((x) => x.url)).toEqual([ENDPOINT.owner]);
    const [deal] = (await q('SELECT id FROM fare_deals WHERE trip_id = $1', [p.id])).rows.map((r) => Number(r.id));
    await q('DELETE FROM fare_deal_notices');
    await q('UPDATE trips SET went = TRUE WHERE id = $1', [p.id]);
    PUSHES.length = 0;
    const s = serp(() => offer(500));
    await run(s);
    expect(s.calls).toHaveLength(0);
    expect((await one('SELECT (closed_at IS NOT NULL) AS closed FROM fare_deals WHERE id = $1', [deal])).closed).toBe(true);
    expect(PUSHES).toEqual([]);
    expect(await loadFareDealAlerts()).toEqual([]);
  });
  it('TV1c-J7: an item that becomes went while the run is checking has its deal closed again before the push', async () => {
    await setHome('ATL');
    await subscribe(ENDPOINT.owner, owner.userId);
    const a = await plan('FR', 10);
    const b = await plan('JP', 11);
    await watch(a.id, 'CDG', 7, 800);
    await watch(b.id, 'NRT', 7, 800);
    // The edit lands (raw, so only the run's own second close can catch it) while the first request is out.
    const s = serp(async (u) => {
      if (u.searchParams.get('arrival_id') === 'CDG') await q('UPDATE trips SET went = TRUE WHERE id = $1', [b.id]);
      return new Response(offer(500), { status: 200 });
    });
    await run(s);
    expect(arrivals(s)).toEqual(['CDG', 'NRT']);
    expect(await dealsOf(b.id)).toEqual([{ kind: 'target', price: 500, open: false }]);
    expect(await dealsOf(a.id)).toEqual([{ kind: 'target', price: 500, open: true }]);
    expect(PUSHES.map((x) => x.url)).toEqual([ENDPOINT.owner]);
    const announced = (await q('SELECT d.trip_id FROM fare_deal_notices n JOIN fare_deals d ON d.id = n.deal_id')).rows.map((r) => Number(r.trip_id));
    expect(announced).toEqual([a.id]);
  });

  it('TV1c-J8: the push is content-free, once per active user per run, recorded only when delivered, never to the revoked', async () => {
    await setHome('ATL');
    await subscribe(ENDPOINT.owner, owner.userId);
    await subscribe(ENDPOINT.revoked, revokedId);
    const a = await plan('FR', 10, 'day', [alice, bob]);
    const b = await plan('JP', 11);
    await watch(a.id, 'CDG', 7, 800);
    await watch(b.id, 'NRT', 7, 800);
    await run(serp(() => offer(500)));
    // Two deals, one ping to the one reached device; the second user has no device and is not recorded.
    expect(PUSHES.map((x) => x.url)).toEqual([ENDPOINT.owner]);
    expect(H.sendCalls.map((c) => c.length)).toEqual(H.sendCalls.map(() => 2));
    expect(H.sendCalls.every((c) => c[0] === 'normal' && c[1] !== revokedId)).toBe(true);
    expect(H.sendCalls.map((c) => c[1]).sort()).toEqual([owner.userId, second.userId].sort());
    for (const push of PUSHES) expect(JSON.stringify(push)).not.toMatch(/Japan|France|NRT|CDG|ATL|500|ZQFW1/);
    const noticed = (await q('SELECT DISTINCT user_id FROM fare_deal_notices')).rows.map((r) => Number(r.user_id));
    expect(noticed).toEqual([owner.userId]);
    expect(Number((await one('SELECT count(*)::int AS n FROM fare_deal_notices')).n)).toBe(2);
  });

  it('TV1c-J9: the stub fetch is the only network path; the throwing global is never reached and the run completes', async () => {
    await setHome('ATL');
    const p = await plan('JP', 20);
    await watch(p.id, 'NRT');
    const before = GUARD.refused;
    expect(globalThis.fetch).toBe(guard);
    const s = serp(() => fixture('ok'));
    await expect(run(s)).resolves.toBeUndefined();
    expect(s.calls).toHaveLength(1);
    expect(GUARD.refused).toBe(before);
    expect(doneLine()).toMatchObject({ sent: 1, failed: 0 });
    // The task's new test files hold no live URL at all (only this file's fabricated push endpoints and fixture bodies).
    // TV1d: the fare conversion suite was deleted with the old place model (its database state no longer exists), so
    // the two files of this task that remain are scanned.
    for (const f of ['../trips/tripFareWatch.test.ts', '../../../../lib/travel/tripFareUi.test.ts']) {
      expect(readFileSync(new URL(f, import.meta.url), 'utf8')).not.toContain('https://');
    }
  });
});
