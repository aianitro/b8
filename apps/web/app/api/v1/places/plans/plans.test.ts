// PL2 — the place-plan routes through the real handlers, store and Postgres (PL2-I1 to I18): the read's
// shape and order, create and its not-past rule on Postgres's calendar, validation, the database's
// duplicate key under concurrency, atomic create, replace, delete, orphans, mark-visited with its year
// rule, refusals and idempotence, no side effects on any other table, member deletion, auth and scope,
// and the page loader agreeing with the API.
//
// TIER 2, collected by `vitest.integration.config.mts`, in the style of PL1's `../places.test.ts`: the
// owner signs in through the real passkey path, a second user is enrolled as the peer, a read-scope
// token is minted, and each handler is called directly with a `NextRequest`.
//
// NO JS CLOCK. Every date is produced by SQL from `current_date` (`sqlDay`, `sqlMonth`), so the tests
// agree with the routes' calendar whatever the time zone or the hour.
//
// "NOTHING CHANGED" IS A WHOLE SNAPSHOT of `place_plans`, `place_plan_members` and `place_visits` as
// JSON, before and after. The ledger, budget, trip and loyalty tables each get one fabricated row so the
// no-side-effect check (I15) is not vacuous.
//
// EVERYTHING IS FABRICATED: members named `ZQPL2 …`, codes from the public catalogs. CLEANUP IS OF THIS
// SUITE'S OWN ROWS, in foreign-key order; `place_plans` is emptied before each test (the scratch
// database's only plans are this suite's).

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { DUPLICATE_PLAN_MESSAGE, loadPlans } from '@/lib/placePlansStore';
import { resolveWho } from '@/lib/places/params';
import { plansForWho } from '@/lib/places/planPins';
import { PlacesResponseSchema } from '@b8/contracts/places';
import {
  PlanCreateResponseSchema, PlanDeleteResponseSchema, PlansResponseSchema, PlanVisitedResponseSchema,
  comparePlans, planYear, yearForMarkedVisit, type PlacePlan,
} from '@b8/contracts/placePlans';
import { bearer, bootstrapOwner, cookie, enrolSecondUser, ORIGIN, resetAuth, type EnrolledUser } from '../../auth/secondUserTestKit';
import * as placesRoute from '../route';
import * as plansRoute from './route';
import * as planRoute from './[id]/route';
import * as visitedRoute from './[id]/visited/route';

const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];

/** A day from SQL, e.g. `current_date + 400`, as 'YYYY-MM-DD'. */
const sqlDay = async (expr: string): Promise<string> => (await one(`SELECT to_char(${expr}, 'YYYY-MM-DD') AS d`)).d;
/** The month of a SQL date expression, as 'YYYY-MM'. */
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
const getPlans = async (who: Who = owner) => read(await plansRoute.GET(req('GET', '/places/plans', who)));
const post = async (body: unknown, who: Who = owner) => read(await plansRoute.POST(req('POST', '/places/plans', who, body)));
const put = async (id: number | string, body: unknown, who: Who = owner) => read(await planRoute.PUT(req('PUT', `/places/plans/${id}`, who, body), params(id)));
const del = async (id: number | string, who: Who = owner) => read(await planRoute.DELETE(req('DELETE', `/places/plans/${id}`, who), params(id)));
const mark = async (id: number | string, who: Who = owner) => read(await visitedRoute.POST(req('POST', `/places/plans/${id}/visited`, who), params(id)));
const getPlaces = async (who: Who = owner) => read(await placesRoute.GET(req('GET', '/places', who)));

const NOT_FOUND_BODY = '{"success":false,"error":{"code":"NOT_FOUND","message":"No such record."}}';

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

let owner: EnrolledUser;
let peer: EnrolledUser;
let readTok: { bearer: string };
let a: number, b: number, c: number;

const MEMBERS = `SELECT id FROM household_members WHERE display_name LIKE 'ZQPL2 %'`;

async function clearWorld(): Promise<void> {
  await q('DELETE FROM place_plans');
  await q(`DELETE FROM place_visits WHERE member_id IN (${MEMBERS})`);
  await q(`DELETE FROM loyalty_memberships WHERE member_id IN (${MEMBERS})`);
  await q(`DELETE FROM loyalty_programs WHERE name = 'ZQPL2 Program'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQPL2 %'`);
  await q(`DELETE FROM transactions WHERE account_id = 'zqpl2_acct'`);
  await q(`DELETE FROM accounts WHERE id = 'zqpl2_acct'`);
  await q(`DELETE FROM budget_categories WHERE name = 'ZQPL2 Category'`);
  await q(`DELETE FROM trips WHERE name = 'ZQPL2 Trip'`);
}

/** The tables plan code must never touch, this suite's rows of each, as JSON text (I15). */
async function otherTables(): Promise<Record<string, string[]>> {
  const tables: [string, string][] = [
    ['transactions', `account_id = 'zqpl2_acct'`],
    ['accounts', `id = 'zqpl2_acct'`],
    ['budget_categories', `name = 'ZQPL2 Category'`],
    ['trips', `name = 'ZQPL2 Trip'`],
    ['loyalty_memberships', `member_id IN (${MEMBERS})`],
  ];
  const out: Record<string, string[]> = {};
  for (const [t, where] of tables) out[t] = (await q(`SELECT row_to_json(x)::text AS r FROM ${t} x WHERE ${where} ORDER BY 1`)).rows.map((r) => r.r);
  return out;
}
/** The three places tables in full, as JSON text: "the tables are byte-identical". */
async function planTables(): Promise<Record<string, string[]>> {
  const all = async (t: string) => (await q(`SELECT row_to_json(x)::text AS r FROM ${t} x ORDER BY 1`)).rows.map((r) => r.r);
  return { plans: await all('place_plans'), members: await all('place_plan_members'), visits: await all('place_visits') };
}
const planCount = async () => Number((await one('SELECT count(*)::int AS n FROM place_plans')).n);

/** A plan seeded raw: `start` is the stored day (the first of the month for a month plan). */
async function seedPlan(kind: string, code: string, start: string, precision: 'day' | 'month', memberIds: number[]): Promise<number> {
  const id = (await one('INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision) VALUES ($1, $2, $3::date, $4) RETURNING id',
    [kind, code, start, precision])).id;
  for (const m of memberIds) await q('INSERT INTO place_plan_members (plan_id, member_id) VALUES ($1, $2)', [id, m]);
  return id;
}
const seedVisit = (member: number, kind: string, code: string, year: number | null = null) =>
  q('INSERT INTO place_visits (member_id, place_kind, place_code, first_year) VALUES ($1, $2, $3, $4)', [member, kind, code, year]);
const yearOf = async (member: number, kind: string, code: string) =>
  (await q('SELECT first_year FROM place_visits WHERE member_id = $1 AND place_kind = $2 AND place_code = $3', [member, kind, code])).rows.map((r) => r.first_year);
const plansData = async (who: Who = owner) => PlansResponseSchema.parse((await getPlans(who)).body.data);

let others: Record<string, string[]>;

beforeAll(async () => {
  await clearWorld();
  await resetAuth();
  owner = await bootstrapOwner();
  peer = await enrolSecondUser(owner.token);
  readTok = { bearer: (await createPersonalToken({ label: 'zqpl2 read', scope: 'read', userId: owner.userId })).token };
  a = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQPL2 Alice') RETURNING id`)).id;
  b = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQPL2 Bob') RETURNING id`)).id;
  c = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQPL2 Cleo') RETURNING id`)).id;
  // One row in each table plan code must not touch (I15).
  await q(`INSERT INTO accounts (id, name, type, access_token) VALUES ('zqpl2_acct', 'ZQPL2 Card', 'credit', 'zqpl2-access')`);
  await q(`INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name) VALUES ('zqpl2-t1', 'zqpl2_acct', DATE '2001-01-02', 4, 'ZQPL2 Shop')`);
  await q(`INSERT INTO budget_categories (name, annual_budget) VALUES ('ZQPL2 Category', 4)`);
  await q(`INSERT INTO trips (name, precision, start_text, end_text) VALUES ('ZQPL2 Trip', 'year', '2001', '2001')`);
  const program = (await one(`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQPL2 Program', 'hotel', 'points') RETURNING id`)).id;
  await q(`INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES ($1, $2, 'ZQPL2N1')`, [a, program]);
  others = await otherTables();
}, 60_000);

beforeEach(async () => {
  await q('DELETE FROM place_plans');
  await q(`DELETE FROM place_visits WHERE member_id IN (${MEMBERS})`);
});

// I15: after every test, the other domains' rows are exactly as seeded.
afterEach(async () => {
  expect(await otherTables()).toEqual(others);
});

afterAll(async () => {
  await clearWorld();
  await resetAuth();
});

// ─── The tests ─────────────────────────────────────────────────────────────────────────────────

describe('place plan routes', () => {
  it('PL2-I1: GET answers Postgres\'s today and no plans, strictly shaped, with nothing about logins', async () => {
    const r = await getPlans();
    expect(r.status).toBe(200);
    const data = PlansResponseSchema.parse(r.body.data);
    expect(data).toEqual({ today: await sqlDay('current_date'), plans: [] });
    expect(r.text).not.toMatch(/user_?id|userId|token|session/i);
    expect(r.text).not.toContain(owner.token);
  });

  it('PL2-I2: POST of an exact day answers 201 with ascending member ids and stores one plan with two member rows', async () => {
    const date = await sqlDay('current_date + 400');
    const r = await post({ kind: 'country', code: 'FR', date, memberIds: [b, a] });
    expect(r.status).toBe(201);
    const { plan } = PlanCreateResponseSchema.parse(r.body.data);
    expect(plan).toEqual({ id: plan.id, kind: 'country', code: 'FR', date, memberIds: [a, b] });
    const row = await one(`SELECT plan_precision, to_char(plan_date, 'YYYY-MM-DD') AS d FROM place_plans WHERE id = $1`, [plan.id]);
    expect(row).toEqual({ plan_precision: 'day', d: date });
    expect(Number((await one('SELECT count(*)::int AS n FROM place_plan_members WHERE plan_id = $1', [plan.id])).n)).toBe(2);
    expect(await planCount()).toBe(1);
    expect((await plansData()).plans).toEqual([plan]);
  });

  it('PL2-I3: POST of a month stores the first of the month with precision month and reads back as YYYY-MM', async () => {
    const month = await sqlMonth('current_date + 400');
    const r = await post({ kind: 'state', code: 'CA', date: month, memberIds: [c] });
    expect(r.status).toBe(201);
    const { plan } = PlanCreateResponseSchema.parse(r.body.data);
    expect(plan.date).toBe(month);
    const row = await one(`SELECT plan_precision, to_char(plan_date, 'YYYY-MM-DD') AS d FROM place_plans WHERE id = $1`, [plan.id]);
    expect(row).toEqual({ plan_precision: 'month', d: `${month}-01` });
    expect((await plansData()).plans.map((p) => p.date)).toEqual([month]);
  });

  it('PL2-I4: today, the current month and the last day of this month are accepted; yesterday, last month, 1899 and 2101 are refused and change nothing', async () => {
    expect((await post({ kind: 'country', code: 'FR', date: await sqlDay('current_date'), memberIds: [a] })).status).toBe(201);
    expect((await post({ kind: 'country', code: 'DE', date: await sqlMonth('current_date'), memberIds: [a] })).status).toBe(201);
    const last = await sqlDay(`(date_trunc('month', current_date) + interval '1 month - 1 day')::date`);
    expect((await post({ kind: 'country', code: 'JP', date: last, memberIds: [a] })).status).toBe(201);
    const before = await planTables();
    for (const date of [await sqlDay('current_date - 1'), await sqlMonth(`current_date - interval '1 month'`), '1899-12-31', '2101-01-01']) {
      const r = await post({ kind: 'country', code: 'IT', date, memberIds: [a] });
      expect(r.status).toBe(400);
      expect(r.body.error!.code).toBe('INVALID_INPUT');
    }
    expect(await planTables()).toEqual(before);
  });

  it('PL2-I5: every malformed body is 400 INVALID_INPUT and writes nothing', async () => {
    const date = await sqlDay('current_date + 400');
    const good = { kind: 'country', code: 'FR', date, memberIds: [a] };
    await seedVisit(a, 'country', 'DE', 2001);
    const before = await planTables();
    const bodies: unknown[] = [
      { ...good, memberIds: [] }, { ...good, memberIds: [a, a] }, { ...good, memberIds: [0] }, { ...good, memberIds: [2 ** 30] },
      { ...good, kind: 'city' }, { ...good, code: 'fr' }, { ...good, kind: 'state', code: 'PR' }, { ...good, kind: 'park', code: 'muwo' },
      { ...good, code: 'ZZ' }, { ...good, date: '2027-02-29' }, { ...good, date: '2027-03-12T00:00' }, { ...good, note: 'x' },
      { kind: 'country', code: 'FR', date }, '', '{"kind":',
    ];
    for (const body of bodies) {
      const r = body === '' ? await read(await plansRoute.POST(req('POST', '/places/plans', owner))) : await post(body);
      expect(r.status, JSON.stringify(body)).toBe(400);
      expect(r.body.error!.code).toBe('INVALID_INPUT');
    }
    expect(await planTables()).toEqual(before);
  });

  it('PL2-I6: the same place, date and precision twice is the fixed 400; other dates, the month and other places are fine; two concurrent creates store one', async () => {
    const date = await sqlDay('current_date + 400');
    const first = await post({ kind: 'country', code: 'FR', date, memberIds: [a] });
    expect(first.status).toBe(201);
    const stored = await planTables();
    const dup = await post({ kind: 'country', code: 'FR', date, memberIds: [b] });
    expect(dup.status).toBe(400);
    expect(dup.body.error).toEqual({ code: 'INVALID_INPUT', message: DUPLICATE_PLAN_MESSAGE });
    expect(DUPLICATE_PLAN_MESSAGE).toBe('That place is already planned for that date. Edit that plan instead.');
    expect(await planTables()).toEqual(stored);
    expect((await post({ kind: 'country', code: 'FR', date: await sqlDay('current_date + 401'), memberIds: [a] })).status).toBe(201);
    expect((await post({ kind: 'country', code: 'FR', date: date.slice(0, 7), memberIds: [a] })).status).toBe(201);
    expect((await post({ kind: 'country', code: 'DE', date, memberIds: [a] })).status).toBe(201);
    // A day plan on the first of a month and a month plan for that month share a stored date and
    // differ only by precision: both are allowed (P2), which a key without the precision would refuse.
    const monthStart = await sqlDay(`date_trunc('month', current_date + 500)::date`);
    expect((await post({ kind: 'country', code: 'ES', date: monthStart, memberIds: [a] })).status).toBe(201);
    expect((await post({ kind: 'country', code: 'ES', date: monthStart.slice(0, 7), memberIds: [a] })).status).toBe(201);
    const same ={ kind: 'country', code: 'IT', date, memberIds: [a, b] };
    const both = await Promise.all([post(same), post(same)]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 400]);
    expect(Number((await one(`SELECT count(*)::int AS n FROM place_plans WHERE place_code = 'IT'`)).n)).toBe(1);
  });

  it('PL2-I7: a create whose second member does not exist leaves no plan row', async () => {
    const before = await planCount();
    const r = await post({ kind: 'country', code: 'FR', date: await sqlDay('current_date + 400'), memberIds: [a, 2 ** 30] });
    expect(r.status).toBe(400);
    expect(r.body.error!.code).toBe('INVALID_INPUT');
    expect(await planCount()).toBe(before);
    expect(Number((await one('SELECT count(*)::int AS n FROM place_plan_members')).n)).toBe(0);
  });

  it('PL2-I8: PUT replaces place, date and members under the same id; past, absent, colliding and malformed ids are refused', async () => {
    const created = PlanCreateResponseSchema.parse((await post({ kind: 'country', code: 'FR', date: await sqlDay('current_date + 400'), memberIds: [a, b] })).body.data).plan;
    const month = await sqlMonth('current_date + 500');
    const r = await put(created.id, { kind: 'park', code: 'yose', date: month, memberIds: [c] });
    expect(r.status).toBe(200);
    expect(PlanCreateResponseSchema.parse(r.body.data).plan).toEqual({ id: created.id, kind: 'park', code: 'yose', date: month, memberIds: [c] });
    expect((await q('SELECT member_id FROM place_plan_members WHERE plan_id = $1 ORDER BY member_id', [created.id])).rows.map((x) => x.member_id)).toEqual([c]);
    expect(await planCount()).toBe(1);
    let before = await planTables();
    const past = await put(created.id, { kind: 'park', code: 'yose', date: await sqlDay('current_date - 1'), memberIds: [c] });
    expect(past.status).toBe(400);
    expect(await planTables()).toEqual(before);
    const absent = await put(2 ** 30, { kind: 'park', code: 'yose', date: month, memberIds: [c] });
    expect(absent.status).toBe(404);
    expect(absent.text).toBe(NOT_FOUND_BODY);
    // Onto another plan's key.
    const other = PlanCreateResponseSchema.parse((await post({ kind: 'country', code: 'DE', date: month, memberIds: [a] })).body.data).plan;
    before = await planTables();
    const clash = await put(created.id, { kind: 'country', code: 'DE', date: month, memberIds: [b] });
    expect(clash.status).toBe(400);
    expect(clash.body.error!.message).toBe(DUPLICATE_PLAN_MESSAGE);
    expect(await planTables()).toEqual(before);
    expect(other.id).not.toBe(created.id);
    for (const bad of ['abc', '0', '-1', '01', '1.5']) {
      const x = await put(bad, { kind: 'park', code: 'yose', date: month, memberIds: [c] });
      expect(x.status).toBe(400);
      expect(x.body.error!.code).toBe('INVALID_INPUT');
    }
    // A PUT that names a member who does not exist changes nothing either.
    const ghost = await put(created.id, { kind: 'park', code: 'yose', date: month, memberIds: [a, 2 ** 30] });
    expect(ghost.status).toBe(400);
    expect(await planTables()).toEqual(before);
  });

  it('PL2-I9: DELETE removes the plan and its member rows and no visit; again is removed false; a bad id is 400', async () => {
    await seedVisit(a, 'country', 'FR', 2001);
    const id = await seedPlan('country', 'JP', await sqlDay('current_date + 10'), 'day', [a, b]);
    const visits = (await planTables()).visits;
    const r = await del(id);
    expect(r.status).toBe(200);
    expect(PlanDeleteResponseSchema.parse(r.body.data)).toEqual({ removed: true });
    expect(await planCount()).toBe(0);
    expect(Number((await one('SELECT count(*)::int AS n FROM place_plan_members WHERE plan_id = $1', [id])).n)).toBe(0);
    expect((await planTables()).visits).toEqual(visits);
    expect((await del(id)).body.data).toEqual({ removed: false });
    expect((await del('abc')).status).toBe(400);
  });

  it('PL2-I10: GET orders plans by first day, day before month, kind, code in byte order, then id, with member ids ascending', async () => {
    const id: Record<string, number> = {};
    id.today = await seedPlan('country', 'FR', await sqlDay('current_date'), 'day', [a]);
    id.thisMonth = await seedPlan('country', 'DE', await sqlDay(`date_trunc('month', current_date)`), 'month', [b, a]);
    id.d30 = await seedPlan('country', 'JP', await sqlDay('current_date + 30'), 'day', [c]);
    id.d200 = await seedPlan('country', 'AU', await sqlDay('current_date + 200'), 'day', [a]);
    id.futureMonth = await seedPlan('country', 'IT', await sqlDay(`date_trunc('month', current_date + 400)`), 'month', [a]);
    id.pastDay = await seedPlan('country', 'ES', await sqlDay('current_date - 400'), 'day', [a]);
    id.pastMonth = await seedPlan('country', 'PT', await sqlDay(`date_trunc('month', current_date - 200)`), 'month', [a]);
    const pairStart = await sqlDay(`date_trunc('month', current_date + 100)`);
    id.pairMonth = await seedPlan('country', 'NZ', pairStart, 'month', [a]);
    id.pairDay = await seedPlan('country', 'NZ', pairStart, 'day', [a]);
    const d250 = await sqlDay('current_date + 250');
    id.park = await seedPlan('park', 'acad', d250, 'day', [a]);
    id.state = await seedPlan('state', 'AK', d250, 'day', [a]);
    id.CA = await seedPlan('country', 'CA', d250, 'day', [a]);
    id.BR = await seedPlan('country', 'BR', d250, 'day', [a]);
    const firstOfMonth = (await one('SELECT EXTRACT(DAY FROM current_date)::int = 1 AS f')).f as boolean;
    const expected = [
      id.pastDay, id.pastMonth,
      ...(firstOfMonth ? [id.today, id.thisMonth] : [id.thisMonth, id.today]),
      id.d30, id.pairDay, id.pairMonth, id.d200, id.BR, id.CA, id.state, id.park, id.futureMonth,
    ];
    const { plans } = await plansData();
    expect(plans.map((p) => p.id)).toEqual(expected);
    expect([...plans].sort(comparePlans)).toEqual(plans);
    expect(plans.find((p) => p.id === id.thisMonth)!.memberIds).toEqual([a, b]);
    // Byte order, never the locale's: a code pair where they disagree, compared by the contract.
    expect(comparePlans({ id: 1, kind: 'state', code: 'DC', date: '2030-01-01' }, { id: 2, kind: 'state', code: 'De', date: '2030-01-01' })).toBeLessThan(0);
  });

  it('PL2-I11: an orphan plan is not listed, is refused by mark-visited and left in place, and can be deleted', async () => {
    const orphan = await seedPlan('country', 'ZZ', await sqlDay('current_date - 400'), 'day', [a]);
    const kept = await seedPlan('country', 'FR', await sqlDay('current_date + 5'), 'day', [a]);
    expect((await plansData()).plans.map((p) => p.id)).toEqual([kept]);
    const before = await planTables();
    const r = await mark(orphan);
    expect(r.status).toBe(400);
    expect(r.body.error!.code).toBe('INVALID_INPUT');
    expect(await planTables()).toEqual(before);
    expect((await del(orphan)).body.data).toEqual({ removed: true });
    expect(Number((await one('SELECT count(*)::int AS n FROM place_plans WHERE id = $1', [orphan])).n)).toBe(0);
  });

  it('PL2-I12: marking a past plan visited writes one visit per member with the plan\'s year and removes the plan', async () => {
    const id = await seedPlan('country', 'FR', await sqlDay('current_date - 400'), 'day', [b, a]);
    const year = Number((await one('SELECT EXTRACT(YEAR FROM current_date - 400)::int AS y')).y);
    const r = await mark(id);
    expect(r.status).toBe(200);
    const data = PlanVisitedResponseSchema.parse(r.body.data);
    expect(data).toEqual({ marked: true, visits: [
      { memberId: a, kind: 'country', code: 'FR', year },
      { memberId: b, kind: 'country', code: 'FR', year },
    ] });
    expect((await q(`SELECT member_id, first_year FROM place_visits WHERE member_id IN (${MEMBERS}) ORDER BY member_id`)).rows)
      .toEqual([{ member_id: a, first_year: year }, { member_id: b, first_year: year }]);
    expect(await planCount()).toBe(0);
    expect(Number((await one('SELECT count(*)::int AS n FROM place_plan_members')).n)).toBe(0);
    const places = PlacesResponseSchema.parse((await getPlaces()).body.data);
    expect(places.members.filter((m) => m.id === a || m.id === b).map((m) => m.counts.countries)).toEqual([1, 1]);
  });

  it('PL2-I13: an existing year is kept (even a later one), a null or missing year takes the plan\'s, one row per member; month plans take their month\'s year', async () => {
    const start = await sqlDay('current_date - 400');
    const planY = planYear(start);
    await seedVisit(a, 'country', 'DE', 2015);
    await seedVisit(b, 'country', 'DE', null);
    const id = await seedPlan('country', 'DE', start, 'day', [a, b, c]);
    const r = PlanVisitedResponseSchema.parse((await mark(id)).body.data);
    expect(r.visits.map((v) => [v.memberId, v.year])).toEqual([[a, 2015], [b, planY], [c, planY]]);
    expect(await yearOf(a, 'country', 'DE')).toEqual([2015]);
    expect(await yearOf(b, 'country', 'DE')).toEqual([planY]);
    expect(await yearOf(c, 'country', 'DE')).toEqual([planY]);
    // The SQL agrees with the contract's rule, member by member.
    expect([yearForMarkedVisit(2015, start), yearForMarkedVisit(null, start), yearForMarkedVisit(undefined, start)]).toEqual([2015, planY, planY]);
    // A later existing year is kept too.
    await seedVisit(a, 'country', 'JP', 2031);
    const later = await seedPlan('country', 'JP', start, 'day', [a]);
    expect(PlanVisitedResponseSchema.parse((await mark(later)).body.data).visits).toEqual([{ memberId: a, kind: 'country', code: 'JP', year: yearForMarkedVisit(2031, start) }]);
    expect(await yearOf(a, 'country', 'JP')).toEqual([2031]);
    // A past month plan takes that month's year; December of last year takes last year.
    const monthStart = await sqlDay(`date_trunc('month', current_date) - interval '1 month'`);
    const m = await seedPlan('country', 'IT', monthStart, 'month', [b]);
    expect(PlanVisitedResponseSchema.parse((await mark(m)).body.data).visits[0].year).toBe(Number(monthStart.slice(0, 4)));
    const december = await sqlDay(`make_date(EXTRACT(YEAR FROM current_date)::int - 1, 12, 1)`);
    const dec = await seedPlan('country', 'ES', december, 'month', [c]);
    const lastYear = Number((await one('SELECT EXTRACT(YEAR FROM current_date)::int - 1 AS y')).y);
    expect(PlanVisitedResponseSchema.parse((await mark(dec)).body.data).visits).toEqual([{ memberId: c, kind: 'country', code: 'ES', year: lastYear }]);
    expect(Number((await one(`SELECT count(*)::int AS n FROM place_visits WHERE member_id IN (${MEMBERS}) GROUP BY member_id, place_kind, place_code ORDER BY 1 DESC LIMIT 1`)).n)).toBe(1);
  });

  it('PL2-I14: today, this month and a future plan are refused; a retry and a concurrent second call mark nothing; absent and bad ids', async () => {
    const today = await seedPlan('country', 'FR', await sqlDay('current_date'), 'day', [a]);
    const month = await seedPlan('country', 'DE', await sqlDay(`date_trunc('month', current_date)`), 'month', [a]);
    const future = await seedPlan('country', 'JP', await sqlDay('current_date + 1'), 'day', [a]);
    const before = await planTables();
    for (const id of [today, month, future]) {
      const r = await mark(id);
      expect(r.status).toBe(400);
      expect(r.body.error!.code).toBe('INVALID_INPUT');
    }
    expect(await planTables()).toEqual(before);
    const past = await seedPlan('country', 'AU', await sqlDay('current_date - 1'), 'day', [a, b]);
    expect((await mark(past)).body.data).toMatchObject({ marked: true });
    const after = await planTables();
    expect((await mark(past)).body.data).toEqual({ marked: false, visits: [] });
    expect(await planTables()).toEqual(after);
    // Concurrent: exactly one marks, one visit row per member.
    const pastMonth = await seedPlan('country', 'NZ', await sqlDay(`date_trunc('month', current_date) - interval '1 month'`), 'month', [a, b]);
    const both = await Promise.all([mark(pastMonth), mark(pastMonth)]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect(both.map((r) => (r.body.data as { marked: boolean }).marked).sort()).toEqual([false, true]);
    expect((await q(`SELECT member_id FROM place_visits WHERE place_code = 'NZ' ORDER BY member_id`)).rows.map((r) => r.member_id)).toEqual([a, b]);
    expect((await mark(2 ** 30)).body.data).toEqual({ marked: false, visits: [] });
    for (const bad of ['abc', '0', '-1']) expect((await mark(bad)).status).toBe(400);
  });

  it('PL2-I15: creating, editing and deleting plans never changes GET /places, and no other domain\'s rows move', async () => {
    expect(Object.values(others).every((rows) => rows.length === 1)).toBe(true);
    await seedVisit(a, 'country', 'FR', 2001);
    const places = (await getPlaces()).text;
    const p = PlanCreateResponseSchema.parse((await post({ kind: 'country', code: 'JP', date: await sqlDay('current_date + 9'), memberIds: [a, b] })).body.data).plan;
    expect((await getPlaces()).text).toBe(places);
    await put(p.id, { kind: 'state', code: 'CA', date: await sqlMonth('current_date + 90'), memberIds: [c] });
    expect((await getPlaces()).text).toBe(places);
    await del(p.id);
    expect((await getPlaces()).text).toBe(places);
    await post({ kind: 'country', code: 'FR', date: '1899-12-31', memberIds: [a] });
    await mark(2 ** 30);
    await getPlans(readTok);
    expect(await otherTables()).toEqual(others);
  });

  it('PL2-I17: no credential is 401 everywhere; a read token reads and is refused every write; the peer does everything', async () => {
    const date = await sqlDay('current_date + 30');
    const body = { kind: 'country', code: 'FR', date, memberIds: [a] };
    const past = await seedPlan('country', 'DE', await sqlDay('current_date - 30'), 'day', [c]);
    for (const r of [await getPlans(null), await post(body, null), await put(past, body, null), await del(past, null), await mark(past, null)]) {
      expect(r.status).toBe(401);
    }
    const before = await planTables();
    expect((await getPlans(readTok)).status).toBe(200);
    for (const r of [await post(body, readTok), await put(past, body, readTok), await del(past, readTok), await mark(past, readTok)]) {
      expect(r.status).toBe(403);
      expect(r.body.error!.code).toBe('INSUFFICIENT_SCOPE');
    }
    expect(await planTables()).toEqual(before);
    // The peer, for the owner's household and a member with no login.
    expect((await one('SELECT user_id FROM household_members WHERE id = $1', [c])).user_id).toBeNull();
    expect((await getPlans(peer)).status).toBe(200);
    const created = await post({ ...body, memberIds: [c] }, peer);
    expect(created.status).toBe(201);
    const id = (created.body.data as { plan: PlacePlan }).plan.id;
    expect((await put(id, { ...body, memberIds: [b, c] }, peer)).status).toBe(200);
    expect((await mark(past, peer)).body.data).toMatchObject({ marked: true });
    expect((await del(id, peer)).body.data).toEqual({ removed: true });
  });

  it('PL2-I18: the page loader returns exactly the GET body; who filters through planPins; a bad who is Everyone', async () => {
    await seedPlan('country', 'FR', await sqlDay('current_date + 3'), 'day', [a]);
    await seedPlan('country', 'JP', await sqlDay('current_date + 4'), 'day', [b, c]);
    await seedPlan('park', 'yose', await sqlDay('current_date - 4'), 'day', [c]);
    const body = (await getPlans()).body.data;
    expect(await loadPlans()).toEqual(body);
    const { plans } = PlansResponseSchema.parse(body);
    const ids = [a, b, c];
    const focused = plansForWho(plans, resolveWho({ who: String(c) }, ids));
    expect(focused.map((p) => p.code)).toEqual(['yose', 'JP']);
    expect(focused[1].memberIds).toEqual([b, c]);
    for (const junk of ['nonsense', '0', String(2 ** 30), ' 1']) expect(plansForWho(plans, resolveWho({ who: junk }, ids))).toEqual(plans);
  });

  // Last, because it deletes a member.
  it('PL2-I16: deleting a member removes their plan rows; a plan with another member survives, a plan left memberless goes', async () => {
    const d = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQPL2 Dora') RETURNING id`)).id;
    const shared = await seedPlan('country', 'FR', await sqlDay('current_date + 3'), 'day', [a, d]);
    const alone = await seedPlan('country', 'JP', await sqlDay('current_date + 3'), 'day', [d]);
    const untouched = await seedPlan('country', 'DE', await sqlDay('current_date + 3'), 'day', [b]);
    await seedVisit(a, 'country', 'FR', 2001);
    const visits = (await planTables()).visits;
    await q('DELETE FROM household_members WHERE id = $1', [d]);
    expect((await q('SELECT id FROM place_plans ORDER BY id')).rows.map((r) => r.id)).toEqual([shared, untouched]);
    expect((await q('SELECT plan_id, member_id FROM place_plan_members ORDER BY plan_id, member_id')).rows)
      .toEqual([{ plan_id: shared, member_id: a }, { plan_id: untouched, member_id: b }]);
    expect((await planTables()).visits).toEqual(visits);
    expect(alone).toBeGreaterThan(0);
  });
});
