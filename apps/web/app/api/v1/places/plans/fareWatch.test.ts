// FW1 — a planned visit's fare watch through the real handlers, store and Postgres (FW1-I3 to FW1-I10):
// create and replace, refusals that change nothing, the history read, the four removal paths (D4), the
// current fare of SPEC.md Q8, the page loader, two users as peers, and the registry rows.
//
// TIER 2, collected by `vitest.integration.config.mts`, in the style of PL2's `plans.test.ts`: the owner
// signs in through the real passkey path, a second user is enrolled as the peer, a read-scope token is
// minted, and each handler is called directly with a `NextRequest`.
//
// NO JS CLOCK. Every date is produced by SQL from `current_date`, and the search keys a check row must
// carry are built with the contract's own planner over that SQL day, so the test and the store agree on
// "current" by construction rather than by a second copy of the rule.
//
// FARE ROWS ARE SEEDED RAW (checks and deals), as the daily job would write them, because no route
// writes them. "NOTHING CHANGED" is a whole snapshot of the six fare tables and the plan tables as JSON.
//
// EVERYTHING IS FABRICATED: members `ZQFW1 …`, public catalog codes, the airports ATL, JFK, HND, NRT and
// SEA, round prices. CLEANUP IS OF THIS SUITE'S OWN ROWS, in foreign-key order.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { loadFareSummaries } from '@/lib/fareWatchStore';
import { ROUTES } from '@/lib/giftSurfaceRegistry';
import { FareWatchDetailResponseSchema, FareWatchResponseSchema, planFareSearches } from '@b8/contracts/fares';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bearer, bootstrapOwner, cookie, enrolSecondUser, ORIGIN, resetAuth, type EnrolledUser } from '../../auth/secondUserTestKit';
import * as plansRoute from './route';
import * as planRoute from './[id]/route';
import * as visitedRoute from './[id]/visited/route';
import * as watchRoute from './[id]/fare-watch/route';
import * as settingsRoute from '../../fares/settings/route';

const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
const sqlDay = async (expr: string): Promise<string> => (await one(`SELECT to_char(${expr}, 'YYYY-MM-DD') AS d`)).d;
const sqlMonth = async (expr: string): Promise<string> => (await one(`SELECT to_char(date_trunc('month', ${expr}), 'YYYY-MM') AS d`)).d;

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

type Who = EnrolledUser | { bearer: string } | null;
const auth = (who: Who) => (who === null ? {} : 'bearer' in who ? bearer(who.bearer) : cookie(who.token));
type Answer = { status: number; text: string; body: { success: boolean; data?: unknown; error?: { code: string; message: string } } };

function req(method: string, path: string, who: Who, body?: unknown): NextRequest {
  const headers: Record<string, string> = { host: 'localhost:3000', ...auth(who) };
  if (body !== undefined) headers['content-type'] = 'application/json';
  return new NextRequest(`${ORIGIN}/api/v1${path}`, {
    method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  } as ConstructorParameters<typeof NextRequest>[1]);
}
async function read(r: Response): Promise<Answer> {
  const text = await r.text();
  return { status: r.status, text, body: JSON.parse(text) };
}
const params = (id: number | string) => ({ params: Promise.resolve({ id: String(id) }) });
const path = (id: number | string) => `/places/plans/${id}/fare-watch`;
const putWatch = async (id: number | string, body: unknown, who: Who = owner) => read(await watchRoute.PUT(req('PUT', path(id), who, body), params(id)));
const getWatch = async (id: number | string, who: Who = owner) => read(await watchRoute.GET(req('GET', path(id), who), params(id)));
const delWatch = async (id: number | string, who: Who = owner) => read(await watchRoute.DELETE(req('DELETE', path(id), who), params(id)));
const getPlans = async () => read(await plansRoute.GET(req('GET', '/places/plans', owner)));
const putSettings = async (homeAirports: unknown, who: Who = owner) =>
  read(await settingsRoute.PUT(req('PUT', '/fares/settings', who, { homeAirports })));
const getSettings = async (who: Who = owner) => read(await settingsRoute.GET(req('GET', '/fares/settings', who)));

const NOT_FOUND_BODY = '{"success":false,"error":{"code":"NOT_FOUND","message":"No such record."}}';

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

let owner: EnrolledUser;
let peer: EnrolledUser;
let readTok: { bearer: string };
let a: number, b: number;

const MEMBERS = `SELECT id FROM household_members WHERE display_name LIKE 'ZQFW1 %'`;
const FARE_TABLES = ['fare_deal_notices', 'fare_deals', 'fare_checks', 'plan_fare_watches', 'fare_search_usage', 'fare_settings'];

async function clearWorld(): Promise<void> {
  for (const t of FARE_TABLES) await q(`DELETE FROM ${t}`);
  await q('DELETE FROM place_plans');
  await q(`DELETE FROM place_visits WHERE member_id IN (${MEMBERS})`);
}
async function snapshot(): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const t of [...FARE_TABLES, 'place_plans', 'place_plan_members']) {
    out[t] = (await q(`SELECT row_to_json(x)::text AS r FROM ${t} x ORDER BY 1`)).rows.map((r) => r.r);
  }
  return out;
}
/** A plan seeded raw: `start` is the stored day (the first of the month for a month plan). */
async function seedPlan(code: string, start: string, precision: 'day' | 'month', memberIds: number[], kind = 'country'): Promise<number> {
  const id = (await one('INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision) VALUES ($1, $2, $3::date, $4) RETURNING id',
    [kind, code, start, precision])).id;
  for (const m of memberIds) await q('INSERT INTO place_plan_members (plan_id, member_id) VALUES ($1, $2)', [id, m]);
  return Number(id);
}
const rawWatch = (planId: number, destinations = '{NRT}', nights = 7, target: number | null = null) =>
  q('INSERT INTO plan_fare_watches (plan_id, destinations, nights, target_price) VALUES ($1, $2::text[], $3, $4)', [planId, destinations, nights, target]);

interface SeedCheck {
  key: string; outbound: string; ret: string; status?: 'ok' | 'empty' | 'failed'; price?: number | null;
  /** Seconds before now for `checked_at`. */
  ago?: number; onOffset?: number; failure?: string | null;
}
async function seedCheck(planId: number, c: SeedCheck): Promise<number> {
  const status = c.status ?? 'ok';
  return Number((await one(
    `INSERT INTO fare_checks (plan_id, search_key, outbound_date, return_date, adults, departure_ids, arrival_ids, checked_at, checked_on, status, failure, price)
     VALUES ($1, $2, $3::date, $4::date, 2, 'ATL,JFK', 'NRT', NOW() - make_interval(secs => $5), CURRENT_DATE - $6::int, $7, $8, $9) RETURNING id`,
    [planId, c.key, c.outbound, c.ret, c.ago ?? 0, c.onOffset ?? 0, status, status === 'failed' ? (c.failure ?? 'http') : null,
      status === 'ok' ? (c.price ?? 450) : null])).id);
}
const seedDeal = async (planId: number, key: string, checkId: number, kind = 'target', price = 450) =>
  Number((await one('INSERT INTO fare_deals (plan_id, kind, search_key, check_id, price) VALUES ($1, $2, $3, $4, $5) RETURNING id', [planId, kind, key, checkId, price])).id);
const countsFor = async (planId: number) => (await one(
  `SELECT (SELECT count(*) FROM plan_fare_watches WHERE plan_id = $1)::int AS w, (SELECT count(*) FROM fare_checks WHERE plan_id = $1)::int AS c,
          (SELECT count(*) FROM fare_deals WHERE plan_id = $1)::int AS d,
          (SELECT count(*) FROM fare_deal_notices n JOIN fare_deals d ON d.id = n.deal_id WHERE d.plan_id = $1)::int AS n`, [planId]));
/** The watch's current searches, by the contract's planner over Postgres's today. */
async function searchesOf(planDate: string, nights: number, members: number, home: string[], destinations: string[]) {
  const today = await sqlDay('CURRENT_DATE');
  return planFareSearches({ today, planDate, nights, members, homeAirports: home, destinations }).searches;
}

beforeAll(async () => {
  await clearWorld();
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQFW1 %'`);
  await resetAuth();
  owner = await bootstrapOwner();
  peer = await enrolSecondUser(owner.token);
  readTok = { bearer: (await createPersonalToken({ label: 'zqfw1 read', scope: 'read', userId: owner.userId })).token };
  a = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQFW1 Alice') RETURNING id`)).id;
  b = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQFW1 Bob') RETURNING id`)).id;
});
beforeEach(clearWorld);
afterAll(async () => {
  await clearWorld();
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQFW1 %'`);
  await resetAuth();
});

describe('plan fare watch routes (FW1-I3 to FW1-I10)', () => {
  it('FW1-I3: PUT creates the watch with codes ascending upper-case, a second PUT replaces it, and nights defaults to 7', async () => {
    const id = await seedPlan('JP', await sqlDay('CURRENT_DATE + 30'), 'day', [a, b]);
    const plansBefore = (await getPlans()).text;
    const r = await putWatch(id, { destinations: ['nrt', 'hnd'], nights: 10, targetPrice: 500 });
    expect(r.status).toBe(200);
    expect(FareWatchResponseSchema.parse(r.body.data)).toEqual({ watch: { planId: id, destinations: ['HND', 'NRT'], nights: 10, targetPrice: 500 } });
    expect((await q('SELECT array_to_string(destinations, \',\') AS d, nights, target_price FROM plan_fare_watches')).rows)
      .toEqual([{ d: 'HND,NRT', nights: 10, target_price: 500 }]);
    const again = await putWatch(id, { destinations: ['NRT'] });
    expect(again.status).toBe(200);
    expect((again.body.data as { watch: unknown }).watch).toEqual({ planId: id, destinations: ['NRT'], nights: 7, targetPrice: null });
    expect(Number((await one('SELECT count(*)::int AS n FROM plan_fare_watches')).n)).toBe(1);
    // The plan's own JSON is byte-identical, with no fare key.
    const plansAfter = (await getPlans()).text;
    expect(plansAfter).toBe(plansBefore);
    expect(plansAfter).not.toMatch(/fare|watch/i);
  });

  it('FW1-I3: a replace keeps the earlier checks and deals', async () => {
    const id = await seedPlan('JP', await sqlDay('CURRENT_DATE + 30'), 'day', [a]);
    await rawWatch(id);
    const c = await seedCheck(id, { key: 'zqfw1-old', outbound: await sqlDay('CURRENT_DATE + 30'), ret: await sqlDay('CURRENT_DATE + 37') });
    await seedDeal(id, 'zqfw1-old', c);
    expect((await putWatch(id, { destinations: ['HND'], nights: 5 })).status).toBe(200);
    expect(await countsFor(id)).toMatchObject({ w: 1, c: 1, d: 1 });
  });

  it('FW1-I4: an absent plan is 404 with the one body on PUT and GET, and DELETE answers removed false', async () => {
    const missing = (await one('SELECT COALESCE(max(id), 0) + 1000 AS id FROM place_plans')).id;
    const before = await snapshot();
    const p = await putWatch(missing, { destinations: ['NRT'] });
    expect([p.status, p.text]).toEqual([404, NOT_FOUND_BODY]);
    const g = await getWatch(missing);
    expect([g.status, g.text]).toEqual([404, NOT_FOUND_BODY]);
    const d = await delWatch(missing);
    expect([d.status, d.body.data]).toEqual([200, { removed: false }]);
    expect(await snapshot()).toEqual(before);
  });

  it('FW1-I4: a malformed id or body is 400 with a fixed sentence that echoes nothing, and nothing is stored', async () => {
    const id = await seedPlan('JP', await sqlDay('CURRENT_DATE + 30'), 'day', [a]);
    const before = await snapshot();
    for (const bad of ['abc', '0', '-1', '01', '1.5']) {
      for (const r of [await putWatch(bad, { destinations: ['NRT'] }), await getWatch(bad), await delWatch(bad)]) {
        expect(r.status).toBe(400);
        expect(r.body.error?.code).toBe('INVALID_INPUT');
      }
    }
    const bodies: unknown[] = [{}, { destinations: [] }, { destinations: ['NR'] }, { destinations: ['NRT'], zqfw1x: 1 }, { destinations: ['NRT'], nights: 0 },
      { destinations: ['NRT'], targetPrice: 0 }, { destinations: ['NRT'], nights: '7' }, { destinations: ['NRT'], targetPrice: 450.5 }, 'not json'];
    const messages = new Set<string>();
    for (const body of bodies) {
      const r = await putWatch(id, body);
      expect(r.status).toBe(400);
      expect(r.body.error?.code).toBe('INVALID_INPUT');
      expect(r.text).not.toMatch(/zqfw1x|"NR"/);
      messages.add(r.body.error!.message);
    }
    expect(messages.size).toBe(1);
    expect(await snapshot()).toEqual(before);
  });

  it('FW1-I4: a past plan, an orphan plan and a destination that is a home airport are refused with their sentences, changing nothing', async () => {
    const past = await seedPlan('FR', await sqlDay('CURRENT_DATE - 400'), 'day', [a]);
    const orphan = await seedPlan('ZZ', await sqlDay('CURRENT_DATE + 30'), 'day', [a]);
    const future = await seedPlan('JP', await sqlDay('CURRENT_DATE + 30'), 'day', [a]);
    await putSettings(['ATL', 'JFK']);
    const before = await snapshot();
    const p = await putWatch(past, { destinations: ['CDG'] });
    expect([p.status, p.body.error?.message]).toEqual([400, "That plan's date has passed."]);
    const o = await putWatch(orphan, { destinations: ['CDG'] });
    expect(o.status).toBe(400);
    expect(o.body.error?.message).toMatch(/^That place is no longer in the list\./);
    const h = await putWatch(future, { destinations: ['NRT', 'jfk'] });
    expect([h.status, h.body.error?.message]).toEqual([400, 'A destination cannot also be a home airport.']);
    expect(await snapshot()).toEqual(before);
  });

  it('FW1-I4: a read-scope token is refused on PUT and DELETE and may GET; no credential is 401', async () => {
    const id = await seedPlan('JP', await sqlDay('CURRENT_DATE + 30'), 'day', [a]);
    await rawWatch(id);
    const before = await snapshot();
    const p = await putWatch(id, { destinations: ['HND'] }, readTok);
    expect([p.status, p.body.error?.code]).toEqual([403, 'INSUFFICIENT_SCOPE']);
    const d = await delWatch(id, readTok);
    expect([d.status, d.body.error?.code]).toEqual([403, 'INSUFFICIENT_SCOPE']);
    expect((await getWatch(id, readTok)).status).toBe(200);
    for (const r of [await putWatch(id, { destinations: ['HND'] }, null), await delWatch(id, null), await getWatch(id, null)]) expect(r.status).toBe(401);
    expect(await snapshot()).toEqual(before);
  });

  it('FW1-I5: GET answers the watch, its current fare, the newest 60 checks by (checked_at, id) and the open deals, and nothing of another plan', async () => {
    const day = await sqlDay('CURRENT_DATE + 30');
    const ret = await sqlDay('CURRENT_DATE + 37');
    const id = await seedPlan('JP', day, 'day', [a]);
    const other = await seedPlan('FR', day, 'day', [a]);
    await rawWatch(id);
    await rawWatch(other);
    const ids: number[] = [];
    // 70 rows over two keys; every pair shares a checked_at, so `id` must break the tie.
    for (let i = 0; i < 70; i++) {
      const status = i % 7 === 3 ? 'failed' : i % 7 === 5 ? 'empty' : 'ok';
      ids.push(await seedCheck(id, { key: i % 2 === 0 ? 'zqfw1-a' : 'zqfw1-b', outbound: day, ret, status, price: 400 + i, ago: 1000 - Math.floor(i / 2), failure: 'timeout' }));
    }
    await seedCheck(other, { key: 'zqfw1-other', outbound: day, ret, price: 111 });
    const open = await seedDeal(id, 'zqfw1-a', ids[68]);
    const closed = await seedDeal(id, 'zqfw1-b', ids[67], 'new_low');
    await q('UPDATE fare_deals SET closed_at = NOW() WHERE id = $1', [closed]);
    const r = await getWatch(id);
    expect(r.status).toBe(200);
    const detail = FareWatchDetailResponseSchema.parse(r.body.data);
    expect(detail.watch).toEqual({ planId: id, destinations: ['NRT'], nights: 7, targetPrice: null });
    expect(detail.checks).toHaveLength(60);
    expect(detail.checks.map((c) => c.id)).toEqual([...ids].reverse().slice(0, 60));
    expect(detail.checks.some((c) => c.price === 111)).toBe(false);
    expect(detail.deals.map((d) => d.id)).toEqual([open]);
    const failed = detail.checks.find((c) => c.status === 'failed')!;
    expect(failed).toMatchObject({ failure: 'timeout', price: null });
    expect(detail.current).not.toBeNull();
    expect(detail.current!.deal).toBe(true);
    // No home airports are stored, so no search is current and no fare is shown, whatever the history holds.
    expect(detail.current).toMatchObject({ price: null, ageDays: null });
    // A plan with no watch: everything empty.
    const bare = await seedPlan('DE', day, 'day', [a]);
    expect((await getWatch(bare)).body.data).toEqual({ watch: null, current: null, checks: [], deals: [] });
  });

  it('FW1-I6: turning the watch off, deleting the plan, marking it visited and deleting its last member each remove every fare row', async () => {
    const future = await sqlDay('CURRENT_DATE + 30');
    const pastDay = await sqlDay('CURRENT_DATE - 30');
    const ret = await sqlDay('CURRENT_DATE + 37');
    const unrelated = await seedPlan('IT', future, 'day', [a, b]);
    await rawWatch(unrelated);
    await seedCheck(unrelated, { key: 'zqfw1-u', outbound: future, ret });
    const lone = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQFW1 Lone') RETURNING id`)).id;
    const watched = async (code: string, start: string, members: number[]) => {
      const id = await seedPlan(code, start, 'day', members);
      await rawWatch(id);
      const c = await seedCheck(id, { key: `zqfw1-${code}`, outbound: future, ret });
      const d = await seedDeal(id, `zqfw1-${code}`, c);
      await q('INSERT INTO fare_deal_notices (deal_id, user_id) VALUES ($1, $2)', [d, owner.userId]);
      expect(await countsFor(id)).toEqual({ w: 1, c: 1, d: 1, n: 1 });
      return id;
    };
    // 1. DELETE of the watch: removed true, the plan stays.
    const p1 = await watched('JP', future, [a]);
    expect((await delWatch(p1)).body.data).toEqual({ removed: true });
    expect((await delWatch(p1)).body.data).toEqual({ removed: false });
    expect(await countsFor(p1)).toEqual({ w: 0, c: 0, d: 0, n: 0 });
    expect(Number((await one('SELECT count(*)::int AS n FROM place_plans WHERE id = $1', [p1])).n)).toBe(1);
    // 2. DELETE of the plan.
    const p2 = await watched('DE', future, [a]);
    expect((await read(await planRoute.DELETE(req('DELETE', `/places/plans/${p2}`, owner), params(p2)))).body.data).toEqual({ removed: true });
    expect(await countsFor(p2)).toEqual({ w: 0, c: 0, d: 0, n: 0 });
    // 3. Did you go? Yes: the visits are exactly those of an unwatched twin.
    const p3 = await watched('FR', pastDay, [a, b]);
    const twin = await seedPlan('ES', pastDay, 'day', [a, b]);
    const m3 = await read(await visitedRoute.POST(req('POST', `/places/plans/${p3}/visited`, owner), params(p3)));
    const mt = await read(await visitedRoute.POST(req('POST', `/places/plans/${twin}/visited`, owner), params(twin)));
    expect(m3.status).toBe(200);
    const strip = (v: unknown) => JSON.parse(JSON.stringify(v).replace(/"FR"|"ES"/g, '"X"'));
    expect(strip(m3.body.data)).toEqual(strip(mt.body.data));
    expect(await countsFor(p3)).toEqual({ w: 0, c: 0, d: 0, n: 0 });
    // 4. The memberless-plan trigger.
    const p4 = await watched('GB', future, [lone]);
    await q('DELETE FROM household_members WHERE id = $1', [lone]);
    expect(Number((await one('SELECT count(*)::int AS n FROM place_plans WHERE id = $1', [p4])).n)).toBe(0);
    expect(await countsFor(p4)).toEqual({ w: 0, c: 0, d: 0, n: 0 });
    // The unrelated watch is untouched.
    expect(await countsFor(unrelated)).toEqual({ w: 1, c: 1, d: 0, n: 0 });
  });

  it('FW1-I7: the current fare is the lowest latest ok price over current keys, a later failure sets lastFailed, stale and past keys are ignored', async () => {
    await putSettings(['ATL', 'JFK']);
    const month = await sqlMonth('CURRENT_DATE + 70');
    const id = await seedPlan('JP', `${month}-01`, 'month', [a, b]);
    await rawWatch(id, '{HND,NRT}', 7, null);
    const [s1, s2, s3] = await searchesOf(month, 7, 2, ['ATL', 'JFK'], ['HND', 'NRT']);
    expect(s3).toBeDefined();
    // s1: an older 300 then a newer 450 (the latest wins, not the lowest); s2: 400, two days old.
    await seedCheck(id, { key: s1.searchKey, outbound: s1.outboundDate, ret: s1.returnDate, price: 300, ago: 500, onOffset: 5 });
    await seedCheck(id, { key: s1.searchKey, outbound: s1.outboundDate, ret: s1.returnDate, price: 450, ago: 400, onOffset: 4 });
    await seedCheck(id, { key: s2.searchKey, outbound: s2.outboundDate, ret: s2.returnDate, price: 400, ago: 300, onOffset: 2 });
    // A key that is not current (nights edited) with a lower price, and one whose outbound is today.
    const today = await sqlDay('CURRENT_DATE');
    await seedCheck(id, { key: `${s1.outboundDate}|${s1.returnDate}|2|ATL,JFK|HND,NRT|zqfw1-stale`, outbound: s1.outboundDate, ret: s1.returnDate, price: 100, ago: 200 });
    await seedCheck(id, { key: `${today}|${s1.returnDate}|2|ATL,JFK|HND,NRT`, outbound: today, ret: s1.returnDate, price: 50, ago: 150 });
    const summaries = await loadFareSummaries();
    expect(summaries[String(id)]).toEqual({ price: 400, ageDays: 2, deal: false, lastFailed: false });
    // A later failed attempt for s2 keeps 400 current and sets lastFailed.
    await seedCheck(id, { key: s2.searchKey, outbound: s2.outboundDate, ret: s2.returnDate, status: 'failed', ago: 10 });
    expect((await loadFareSummaries())[String(id)]).toEqual({ price: 400, ageDays: 2, deal: false, lastFailed: true });
    // Editing nights makes every stored key stale: no fare yet.
    await q('UPDATE plan_fare_watches SET nights = 9 WHERE plan_id = $1', [id]);
    expect((await loadFareSummaries())[String(id)]).toEqual({ price: null, ageDays: null, deal: false, lastFailed: true });
    // The detail read's `current` is the same summary.
    await q('UPDATE plan_fare_watches SET nights = 7 WHERE plan_id = $1', [id]);
    expect(FareWatchDetailResponseSchema.parse((await getWatch(id)).body.data).current).toEqual({ price: 400, ageDays: 2, deal: false, lastFailed: true });
  });

  it('FW1-I7: equal prices on two current keys go to the earlier outbound day', async () => {
    await putSettings(['ATL']);
    const month = await sqlMonth('CURRENT_DATE + 70');
    const id = await seedPlan('JP', `${month}-01`, 'month', [a]);
    await rawWatch(id, '{NRT}', 7, null);
    const [s1, s2] = await searchesOf(month, 7, 1, ['ATL'], ['NRT']);
    await seedCheck(id, { key: s2.searchKey, outbound: s2.outboundDate, ret: s2.returnDate, price: 400, onOffset: 1 });
    await seedCheck(id, { key: s1.searchKey, outbound: s1.outboundDate, ret: s1.returnDate, price: 400, onOffset: 3 });
    expect((await loadFareSummaries())[String(id)]).toMatchObject({ price: 400, ageDays: 3 });
  });

  it('FW1-I8: the page loader returns a summary only for watched plans, deal true exactly when a deal is open, and the store names no ledger table', async () => {
    const day = await sqlDay('CURRENT_DATE + 30');
    const ret = await sqlDay('CURRENT_DATE + 37');
    const watched = await seedPlan('JP', day, 'day', [a]);
    const dealt = await seedPlan('FR', day, 'day', [a, b]);
    const unwatched = await seedPlan('DE', day, 'day', [a]);
    await rawWatch(watched);
    await rawWatch(dealt);
    const c = await seedCheck(dealt, { key: 'zqfw1-d', outbound: day, ret });
    const closedDeal = await seedDeal(dealt, 'zqfw1-d', c, 'new_low');
    await q('UPDATE fare_deals SET closed_at = NOW() WHERE id = $1', [closedDeal]);
    expect(Object.keys(await loadFareSummaries()).sort()).toEqual([String(watched), String(dealt)].sort());
    expect((await loadFareSummaries())[String(dealt)].deal).toBe(false);
    await seedDeal(dealt, 'zqfw1-d', c);
    const s = await loadFareSummaries();
    expect(s[String(dealt)].deal).toBe(true);
    expect(s[String(watched)].deal).toBe(false);
    expect(s[String(unwatched)]).toBeUndefined();
    const src = readFileSync(fileURLToPath(new URL('../../../../../lib/fareWatchStore.ts', import.meta.url)), 'utf8');
    expect(src).not.toMatch(/\b(transactions|accounts|budget_categories|visibleTransactions)\b/i);
  });

  it('FW1-I9: both users see and edit the one household watch and the settings; a revoked user is refused', async () => {
    const id = await seedPlan('JP', await sqlDay('CURRENT_DATE + 30'), 'day', [a]);
    expect((await putSettings(['SEA'], peer)).status).toBe(200);
    expect(((await getSettings(owner)).body.data as { homeAirports: string[] }).homeAirports).toEqual(['SEA']);
    expect((await putWatch(id, { destinations: ['NRT'] }, owner)).status).toBe(200);
    expect(((await getWatch(id, peer)).body.data as { watch: { destinations: string[] } }).watch.destinations).toEqual(['NRT']);
    expect((await putWatch(id, { destinations: ['HND'] }, peer)).status).toBe(200);
    expect(((await getWatch(id, owner)).body.data as { watch: { destinations: string[] } }).watch.destinations).toEqual(['HND']);
    await q('UPDATE users SET revoked_at = NOW() WHERE id = $1', [peer.userId]);
    try {
      const before = await snapshot();
      for (const r of [await getWatch(id, peer), await putWatch(id, { destinations: ['NRT'] }, peer), await delWatch(id, peer), await putSettings(['ATL'], peer)]) {
        expect(r.status).toBe(401);
      }
      expect(await snapshot()).toEqual(before);
    } finally {
      await q('UPDATE users SET revoked_at = NULL WHERE id = $1', [peer.userId]);
    }
  });

  it('FW1-I3: a plan for the current month is not past, so it may be watched; so may a plan dated tomorrow', async () => {
    const month = await sqlDay(`date_trunc('month', CURRENT_DATE)`);
    const id = await seedPlan('JP', month, 'month', [a]);
    expect((await putWatch(id, { destinations: ['NRT'], targetPrice: 99999 })).status).toBe(200);
    const tomorrow = await seedPlan('FR', await sqlDay('CURRENT_DATE + 1'), 'day', [a]);
    expect((await putWatch(tomorrow, { destinations: ['CDG'], nights: 60, targetPrice: 1 })).status).toBe(200);
  });

  it('FW1-I4: a plan dated today is not past, a plan dated yesterday is, and DELETE of a plan with no watch is removed false', async () => {
    const today = await seedPlan('JP', await sqlDay('CURRENT_DATE'), 'day', [a]);
    expect((await putWatch(today, { destinations: ['NRT'] })).status).toBe(200);
    const yesterday = await seedPlan('FR', await sqlDay('CURRENT_DATE - 1'), 'day', [a]);
    expect((await putWatch(yesterday, { destinations: ['CDG'] })).body.error?.message).toBe("That plan's date has passed.");
    const bare = await seedPlan('DE', await sqlDay('CURRENT_DATE + 3'), 'day', [a]);
    expect((await delWatch(bare)).body.data).toEqual({ removed: false });
  });

  it('FW1-I5: a watch with no check yet answers No fare yet as nulls, not zeros, and empty lists', async () => {
    await putSettings(['ATL']);
    const id = await seedPlan('JP', await sqlDay('CURRENT_DATE + 30'), 'day', [a]);
    await putWatch(id, { destinations: ['NRT'] });
    const r = await getWatch(id);
    expect(FareWatchDetailResponseSchema.parse(r.body.data)).toEqual({
      watch: { planId: id, destinations: ['NRT'], nights: 7, targetPrice: null },
      current: { price: null, ageDays: null, deal: false, lastFailed: false }, checks: [], deals: [],
    });
  });

  it('FW1-I6: turning a watch off leaves the monthly search counter as it was', async () => {
    const id = await seedPlan('JP', await sqlDay('CURRENT_DATE + 30'), 'day', [a]);
    await rawWatch(id);
    await q(`INSERT INTO fare_search_usage (month, used) VALUES (date_trunc('month', CURRENT_DATE)::date, 4)`);
    expect((await delWatch(id)).body.data).toEqual({ removed: true });
    expect((await one('SELECT used FROM fare_search_usage')).used).toBe(4);
  });

  it('FW1-I8: one summary per watched plan however many members it has (no member JOIN multiplies it)', async () => {
    await putSettings(['ATL']);
    const day = await sqlDay('CURRENT_DATE + 30');
    const id = await seedPlan('JP', day, 'day', [a, b]);
    await rawWatch(id);
    const [s1] = await searchesOf(day, 7, 2, ['ATL'], ['NRT']);
    expect(s1.adults).toBe(2);
    await seedCheck(id, { key: s1.searchKey, outbound: s1.outboundDate, ret: s1.returnDate, price: 650, onOffset: 1 });
    expect(await loadFareSummaries()).toEqual({ [String(id)]: { price: 650, ageDays: 1, deal: false, lastFailed: false } });
  });

  it('FW1-I10: both new route files are in the registry as no-transaction-data', () => {
    for (const file of ['app/api/v1/fares/settings/route.ts', 'app/api/v1/places/plans/[id]/fare-watch/route.ts']) {
      expect(ROUTES.filter((r) => r.file === file)).toEqual([{ file, classes: ['no-transaction-data'] }]);
    }
  });
});
