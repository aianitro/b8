// PL2b — linking a planned visit to a trip, through the real handlers, store and Postgres (PL2b-I1 to
// I16): the `trip` key on a linked plan and its absence on an unlinked one, the `tripId` write on POST
// and PUT with the ended rule and the edit exemption, the link route, the trip delete's SET NULL, plan
// delete and mark visited leaving the trip alone, the two page reads in the contract's order, the live
// trip name, joins that neither multiply nor drop, no trip figure or note leaking, auth, and races.
//
// TIER 2, collected by `vitest.integration.config.mts`, in the style of PL2's `plans.test.ts`: the owner
// signs in through the real passkey path, a second user is enrolled as the peer, a read-scope token is
// minted, and each handler is called directly with a `NextRequest`. The trips DELETE and PATCH used here
// are the real trips handlers, unedited.
//
// NO JS CLOCK. Every date and every trip period is produced by SQL from `current_date`, so the tests
// agree with the routes' calendar whatever the time zone or the hour. A trip's fabricated figure and
// note are seeded through SQL expressions and read back from SQL, so no money-looking literal is here.
//
// EVERYTHING IS FABRICATED: members and trips named `ZQPL2B …`, codes from the public catalogs, generic
// place names. CLEANUP IS OF THIS SUITE'S OWN ROWS, in foreign-key order; `place_plans` is emptied before
// each test (the scratch database's only plans are the running suite's; files run one at a time).

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import {
  DUPLICATE_PLAN_MESSAGE, PLAN_ORPHAN_MESSAGE, PLAN_PAST_LINK_MESSAGE, TRIP_ENDED_MESSAGE, TRIP_MISSING_MESSAGE,
  loadPlans, loadTripOptions, loadTripPlaces, writeFailure,
} from '@/lib/placePlansStore';
import {
  PLAN_TRIP_OPTIONS_CAP, PlanCreateResponseSchema, PlanTripOptionSchema, PlansResponseSchema, PlanVisitedResponseSchema,
  TripPlacesSchema, comparePlans, orderPlansForTrip, orderTripOptions, planIsPast, tripHasEnded, tripPeriodBounds,
  type PlacePlan, type TripPeriodPrecision,
} from '@b8/contracts/placePlans';
import { bearer, bootstrapOwner, cookie, enrolSecondUser, ORIGIN, resetAuth, type EnrolledUser } from '../../auth/secondUserTestKit';
import * as placesRoute from '../route';
import * as plansRoute from './route';
import * as planRoute from './[id]/route';
import * as visitedRoute from './[id]/visited/route';
import * as planTripRoute from './[id]/trip/route';
import * as tripRoute from '../../trips/[id]/route';

const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];

/** A day from SQL, e.g. `current_date + 30`, as 'YYYY-MM-DD'. */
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
const linkTo = async (id: number | string, body: unknown, who: Who = owner) =>
  read(await planTripRoute.PUT(req('PUT', `/places/plans/${id}/trip`, who, body), params(id)));
const getPlaces = async (who: Who = owner) => read(await placesRoute.GET(req('GET', '/places', who)));
const deleteTrip = async (id: number, who: Who = owner) => read(await tripRoute.DELETE(req('DELETE', `/trips/${id}`, who), params(id)));
const patchTrip = async (id: number, body: unknown, who: Who = owner) => read(await tripRoute.PATCH(req('PATCH', `/trips/${id}`, who, body), params(id)));

const NOT_FOUND_BODY = '{"success":false,"error":{"code":"NOT_FOUND","message":"No such record."}}';

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

let owner: EnrolledUser;
let peer: EnrolledUser;
let readTok: { bearer: string };
let a: number, b: number, c: number;

const MEMBERS = `SELECT id FROM household_members WHERE display_name LIKE 'ZQPL2B %'`;
const OWN_TRIPS = `name LIKE 'ZQPL2B%'`;
const ACCT = 'zqpl2b_acct';

async function clearWorld(): Promise<void> {
  await q('DELETE FROM place_plans');
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id = '${ACCT}')`);
  await q(`DELETE FROM gift_transactions WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id = '${ACCT}')`);
  await q(`DELETE FROM gifts WHERE merchant = 'ZQPL2B Gift'`);
  await q(`DELETE FROM transactions WHERE account_id = '${ACCT}'`);
  await q(`DELETE FROM accounts WHERE id = '${ACCT}'`);
  await q(`DELETE FROM trips WHERE ${OWN_TRIPS}`);
  await q(`DELETE FROM budget_categories WHERE name = 'ZQPL2B Category'`);
  await q(`DELETE FROM place_visits WHERE member_id IN (${MEMBERS})`);
  await q(`DELETE FROM loyalty_memberships WHERE member_id IN (${MEMBERS})`);
  await q(`DELETE FROM loyalty_programs WHERE name = 'ZQPL2B Program'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQPL2B %'`);
}

/** A trip seeded raw; `start` and `end` are SQL text expressions (built from current_date). */
async function seedTrip(name: string, precision: TripPeriodPrecision, start: string, end: string): Promise<number> {
  return (await one(`INSERT INTO trips (name, precision, start_text, end_text) VALUES ($1, $2, ${start}, ${end}) RETURNING id`, [name, precision])).id;
}
const dayText = (expr: string) => `to_char(${expr}, 'YYYY-MM-DD')`;
const monthText = (expr: string) => `to_char(${expr}, 'YYYY-MM')`;
const yearText = (expr: string) => `to_char(${expr}, 'YYYY')`;
/** A day trip from `current_date + from` to `current_date + to`. */
const dayTrip = (name: string, from: number, to: number) => seedTrip(name, 'day', dayText(`current_date + ${from}`), dayText(`current_date + ${to}`));

/** A plan seeded raw: `start` is a SQL date expression (the first of the month for a month plan). */
async function seedPlan(o: { kind?: string; code: string; start: string; precision?: 'day' | 'month'; members: number[]; trip?: number | null; name?: string }): Promise<number> {
  const id = (await one(
    `INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision, place_name, trip_id) VALUES ($1, $2, ${o.start}, $3, $4, $5) RETURNING id`,
    [o.kind ?? 'country', o.code, o.precision ?? 'day', o.name ?? null, o.trip ?? null])).id;
  for (const m of o.members) await q('INSERT INTO place_plan_members (plan_id, member_id) VALUES ($1, $2)', [id, m]);
  return id;
}
const tripIdOf = async (plan: number) => (await one('SELECT trip_id FROM place_plans WHERE id = $1', [plan]))?.trip_id ?? null;

/** Every table the link may never change beyond `trip_id` and `updated_at`, plus this suite's trips, as JSON text. */
async function snapshot(): Promise<Record<string, string[]>> {
  const all = async (sql: string) => (await q(`SELECT row_to_json(x)::text AS r FROM (${sql}) x ORDER BY 1`)).rows.map((r) => r.r);
  return {
    plans: await all('SELECT * FROM place_plans'),
    members: await all('SELECT * FROM place_plan_members'),
    visits: await all('SELECT * FROM place_visits'),
    trips: await all(`SELECT * FROM trips WHERE ${OWN_TRIPS}`),
  };
}
/** The plan columns a link must never touch. */
const planFacts = async () => (await q(
  `SELECT row_to_json(x)::text AS r FROM (SELECT id, place_kind, place_code, place_name, plan_date, plan_precision, created_at FROM place_plans) x ORDER BY 1`)).rows.map((r) => r.r);
const memberRows = async () => (await q('SELECT row_to_json(x)::text AS r FROM place_plan_members x ORDER BY 1')).rows.map((r) => r.r);
const tripRow = async (id: number) => (await one('SELECT row_to_json(t)::text AS r FROM trips t WHERE id = $1', [id]))?.r ?? null;
const plansData = async (who: Who = owner) => PlansResponseSchema.parse((await getPlans(who)).body.data);
const rawPlanText = (text: string, id: number) => {
  const plans = (JSON.parse(text) as { data: { plans: unknown[] } }).data.plans as { id: number }[];
  return JSON.stringify(plans.find((p) => p.id === id));
};
/** The SQL "periodEnd >= CURRENT_DATE" for a stored trip: the Q4 rule computed independently of the store. */
async function sqlNotEnded(id: number): Promise<boolean> {
  return (await one(
    `SELECT (CASE precision WHEN 'day' THEN end_text::date
                            WHEN 'month' THEN (to_date(end_text, 'YYYY-MM') + interval '1 month' - interval '1 day')::date
                            ELSE make_date(end_text::int, 12, 31) END) >= current_date AS ok
       FROM trips WHERE id = $1`, [id])).ok;
}
const noTrip = async () => (await one('SELECT coalesce(max(id), 0) + 1000 AS id FROM trips')).id as number;

let d30: string;

beforeAll(async () => {
  await clearWorld();
  await resetAuth();
  owner = await bootstrapOwner();
  peer = await enrolSecondUser(owner.token);
  readTok = { bearer: (await createPersonalToken({ label: 'zqpl2b read', scope: 'read', userId: owner.userId })).token };
  a = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQPL2B Alice') RETURNING id`)).id;
  b = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQPL2B Bob') RETURNING id`)).id;
  c = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQPL2B Cleo') RETURNING id`)).id;
  d30 = await sqlDay('current_date + 30');
}, 60_000);

beforeEach(async () => {
  await q('DELETE FROM place_plans');
  await q(`DELETE FROM place_visits WHERE member_id IN (${MEMBERS})`);
  await q(`DELETE FROM trips WHERE ${OWN_TRIPS}`);
});

afterAll(async () => {
  await clearWorld();
  await resetAuth();
});

// ─── The tests ─────────────────────────────────────────────────────────────────────────────────

describe('plan trip links', () => {
  it('PL2b-I1: a POST with a live trip stores and answers the link; without one, or with null, no trip key anywhere', async () => {
    const t = await dayTrip('ZQPL2B Spring', 20, 40);
    const r = await post({ kind: 'country', code: 'JP', date: d30, memberIds: [a], tripId: t });
    expect(r.status).toBe(201);
    const created = PlanCreateResponseSchema.parse(r.body.data).plan;
    expect(created.trip).toEqual({ id: t, name: 'ZQPL2B Spring' });
    expect(await tripIdOf(created.id)).toBe(t);
    const without = await post({ kind: 'country', code: 'FR', date: d30, memberIds: [a] });
    const withNull = await post({ kind: 'country', code: 'DE', date: d30, memberIds: [a], tripId: null });
    for (const x of [without, withNull]) {
      expect(x.status).toBe(201);
      expect(x.text).not.toContain('"trip"');
      expect(await tripIdOf((x.body.data as { plan: PlacePlan }).plan.id)).toBeNull();
    }
    const list = await getPlans();
    const listed = PlansResponseSchema.parse(list.body.data).plans;
    expect(listed.find((p) => p.id === created.id)).toEqual(created);
    expect(rawPlanText(list.text, (without.body.data as { plan: PlacePlan }).plan.id)).not.toContain('trip');
    expect(rawPlanText(list.text, (withNull.body.data as { plan: PlacePlan }).plan.id)).not.toContain('trip');
  });

  it('PL2b-I2: an unknown trip and an ended trip are 400 with their fixed sentences, echo nothing, and change nothing', async () => {
    const ended = await dayTrip('ZQPL2B Gone', -30, -20);
    const missing = await noTrip();
    const before = await snapshot();
    const unknown = await post({ kind: 'country', code: 'JP', date: d30, memberIds: [a], tripId: missing });
    expect(unknown.status).toBe(400);
    expect(unknown.body.error).toEqual({ code: 'INVALID_INPUT', message: TRIP_MISSING_MESSAGE });
    expect(TRIP_MISSING_MESSAGE).toBe('tripId: that trip does not exist.');
    expect(await snapshot()).toEqual(before);
    const over = await post({ kind: 'country', code: 'JP', date: d30, memberIds: [a], tripId: ended });
    expect(over.status).toBe(400);
    expect(over.body.error).toEqual({ code: 'INVALID_INPUT', message: TRIP_ENDED_MESSAGE });
    expect(TRIP_ENDED_MESSAGE).toBe('tripId: that trip has ended.');
    expect(await snapshot()).toEqual(before);
    for (const [x, id] of [[unknown, missing], [over, ended]] as const) {
      expect(x.text).not.toContain(String(id));
      expect(x.text).not.toContain('ZQPL2B');
      expect(x.text).not.toContain('memberIds');
    }
  });

  it('PL2b-I3: the ended rule on every precision, the today boundary, and a leap February', async () => {
    const plan = await seedPlan({ code: 'JP', start: 'current_date + 5', members: [a] });
    const cases: [string, Promise<number>, boolean][] = [
      ['day ending today', dayTrip('ZQPL2B D0', -2, 0), true],
      ['day ending yesterday', dayTrip('ZQPL2B D-1', -3, -1), false],
      ['month this month', seedTrip('ZQPL2B M0', 'month', monthText('current_date'), monthText('current_date')), true],
      ['month last month', seedTrip('ZQPL2B M-1', 'month', monthText("current_date - interval '1 month'"), monthText("current_date - interval '1 month'")), false],
      ['month ending this month', seedTrip('ZQPL2B M-2..0', 'month', monthText("current_date - interval '2 months'"), monthText('current_date')), true],
      ['year this year', seedTrip('ZQPL2B Y0', 'year', yearText('current_date'), yearText('current_date')), true],
      ['year last year', seedTrip('ZQPL2B Y-1', 'year', yearText("current_date - interval '1 year'"), yearText("current_date - interval '1 year'")), false],
      ['day ending tomorrow', dayTrip('ZQPL2B D+1', 0, 1), true],
    ];
    for (const [label, idPromise, live] of cases) {
      const id = await idPromise;
      expect(await sqlNotEnded(id), label).toBe(live);
      const r = await linkTo(plan, { tripId: id });
      expect(r.status, label).toBe(live ? 200 : 400);
      if (!live) expect(r.body.error?.message, label).toBe(TRIP_ENDED_MESSAGE);
      else expect(await tripIdOf(plan), label).toBe(id);
      // The same answer through POST (a fresh place each time, so no duplicate).
      const p = await post({ kind: 'state', code: 'CA', date: await sqlDay('current_date + 7'), memberIds: [a], tripId: id });
      expect(p.status, `${label} POST`).toBe(live ? 201 : 400);
      if (live) await q('DELETE FROM place_plans WHERE id = $1', [(p.body.data as { plan: PlacePlan }).plan.id]);
    }
    // A month trip ending in February of a leap year ends on the 29th, in the store as in SQL.
    const leap = await seedTrip('ZQPL2B Leap', 'month', `'2028-02'`, `'2028-02'`);
    const option = (await loadTripOptions()).find((t) => t.id === leap)!;
    expect(option.periodEnd).toBe('2028-02-29');
    expect(option.periodEnd).toBe(await sqlDay(`(to_date('2028-02', 'YYYY-MM') + interval '1 month' - interval '1 day')::date`));
  });

  it('PL2b-I4: the link route links, moves, repeats, unlinks and repeats, changing only the link', async () => {
    const t1 = await dayTrip('ZQPL2B One', 20, 40);
    const t2 = await dayTrip('ZQPL2B Two', 50, 60);
    const plan = await seedPlan({ code: 'JP', start: 'current_date + 30', members: [a, b], name: 'Kyoto' });
    const facts = await planFacts();
    const members = await memberRows();
    const places = (await getPlaces()).text;
    const linked = await linkTo(plan, { tripId: t1 });
    expect(linked.status).toBe(200);
    expect(PlanCreateResponseSchema.parse(linked.body.data).plan.trip).toEqual({ id: t1, name: 'ZQPL2B One' });
    const moved = await linkTo(plan, { tripId: t2 });
    expect(moved.status).toBe(200);
    expect((await q('SELECT trip_id FROM place_plans WHERE id = $1', [plan])).rows).toEqual([{ trip_id: t2 }]);
    const again = await linkTo(plan, { tripId: t2 });
    expect(again.status).toBe(200);
    expect(again.body.data).toEqual(moved.body.data);
    const cleared = await linkTo(plan, { tripId: null });
    expect(cleared.status).toBe(200);
    expect(cleared.text).not.toContain('"trip"');
    expect(await tripIdOf(plan)).toBeNull();
    const twice = await linkTo(plan, { tripId: null });
    expect(twice.status).toBe(200);
    expect(twice.body.data).toEqual(cleared.body.data);
    expect(await planFacts()).toEqual(facts);
    expect(await memberRows()).toEqual(members);
    expect((await getPlaces()).text).toBe(places);
  });

  it('PL2b-I5: the link route refuses absent, malformed, unknown, ended, past and orphan cases, each changing nothing', async () => {
    const live = await dayTrip('ZQPL2B Live', 20, 40);
    const ended = await dayTrip('ZQPL2B Ended', -30, -20);
    const plan = await seedPlan({ code: 'JP', start: 'current_date + 30', members: [a] });
    const heldEnded = await seedPlan({ code: 'FR', start: 'current_date + 30', members: [a], trip: ended });
    const past = await seedPlan({ code: 'DE', start: 'current_date - 400', members: [a] });
    const orphan = await seedPlan({ code: 'ZZ', start: 'current_date + 30', members: [a] });
    const absent = (await one('SELECT coalesce(max(id), 0) + 1000 AS id FROM place_plans')).id;
    const before = await snapshot();
    const absentAnswer = await linkTo(absent, { tripId: await noTrip() });
    expect(absentAnswer.status).toBe(404);
    expect(absentAnswer.text).toBe(NOT_FOUND_BODY);
    for (const bad of ['abc', '0', '-1', '01', '1.5']) expect((await linkTo(bad, { tripId: live })).status, bad).toBe(400);
    for (const body of [{}, { tripId: '1' }, { tripId: 0 }, { tripId: live, x: 1 }, null, [], 'x']) {
      expect((await linkTo(plan, body)).status, JSON.stringify(body)).toBe(400);
    }
    const unknown = await linkTo(plan, { tripId: await noTrip() });
    expect([unknown.status, unknown.body.error?.message]).toEqual([400, TRIP_MISSING_MESSAGE]);
    const over = await linkTo(plan, { tripId: ended });
    expect([over.status, over.body.error?.message]).toEqual([400, TRIP_ENDED_MESSAGE]);
    // No exemption on the link route, even for the ended trip the plan already holds.
    const same = await linkTo(heldEnded, { tripId: ended });
    expect([same.status, same.body.error?.message]).toEqual([400, TRIP_ENDED_MESSAGE]);
    const pastAnswer = await linkTo(past, { tripId: live });
    expect([pastAnswer.status, pastAnswer.body.error?.message]).toEqual([400, "That plan's date has passed. Mark it visited or remove it instead."]);
    expect(PLAN_PAST_LINK_MESSAGE).toBe("That plan's date has passed. Mark it visited or remove it instead.");
    const orphanAnswer = await linkTo(orphan, { tripId: live });
    expect([orphanAnswer.status, orphanAnswer.body.error?.message]).toEqual([400, 'That place is no longer in the list. Remove the plan instead.']);
    expect(PLAN_ORPHAN_MESSAGE).toBe('That place is no longer in the list. Remove the plan instead.');
    expect(await snapshot()).toEqual(before);
  });

  it('PL2b-I6: unlink always answers 200 and keeps the plan: past, orphan and ended-trip plans', async () => {
    const live = await dayTrip('ZQPL2B Live', 20, 40);
    const ended = await dayTrip('ZQPL2B Ended', -30, -20);
    const today = await sqlDay('current_date');
    const past = await seedPlan({ code: 'DE', start: 'current_date - 400', members: [a], trip: ended });
    const orphan = await seedPlan({ code: 'ZZ', start: 'current_date + 30', members: [a], trip: live });
    const onEnded = await seedPlan({ code: 'FR', start: 'current_date + 30', members: [b], trip: ended });
    const bystander = await seedPlan({ code: 'JP', start: 'current_date + 30', members: [c], trip: live });
    const visits = (await snapshot()).visits;
    const others = await q('SELECT row_to_json(x)::text AS r FROM place_plans x WHERE id = $1', [bystander]);
    for (const id of [past, orphan, onEnded]) {
      const members = (await q('SELECT member_id FROM place_plan_members WHERE plan_id = $1', [id])).rows;
      const r = await linkTo(id, { tripId: null });
      expect(r.status).toBe(200);
      expect(await tripIdOf(id)).toBeNull();
      expect((await q('SELECT member_id FROM place_plan_members WHERE plan_id = $1', [id])).rows).toEqual(members);
    }
    const pastPlan = (await plansData()).plans.find((p) => p.id === past)!;
    expect(planIsPast(pastPlan.date, today)).toBe(true);
    expect(pastPlan.trip).toBeUndefined();
    expect((await snapshot()).visits).toEqual(visits);
    expect((await q('SELECT row_to_json(x)::text AS r FROM place_plans x WHERE id = $1', [bystander])).rows).toEqual(others.rows);
  });

  it('PL2b-I7: an edit keeps a stored ended trip, refuses a new ended one, unlinks without tripId, and a cleared link is not exempt', async () => {
    const ended = await dayTrip('ZQPL2B Ended', -30, -20);
    const ended2 = await dayTrip('ZQPL2B Ended Two', -50, -40);
    const plan = await seedPlan({ code: 'JP', start: 'current_date + 30', members: [a], trip: ended });
    const d31 = await sqlDay('current_date + 31');
    const kept = await put(plan, { kind: 'country', code: 'JP', date: d31, memberIds: [a, b], tripId: ended });
    expect(kept.status).toBe(200);
    expect(PlanCreateResponseSchema.parse(kept.body.data).plan).toMatchObject({ date: d31, memberIds: [a, b], trip: { id: ended, name: 'ZQPL2B Ended' } });
    const other = await put(plan, { kind: 'country', code: 'JP', date: d31, memberIds: [a], tripId: ended2 });
    expect([other.status, other.body.error?.message]).toEqual([400, TRIP_ENDED_MESSAGE]);
    expect(await tripIdOf(plan)).toBe(ended);
    const cleared = await put(plan, { kind: 'country', code: 'JP', date: d31, memberIds: [a], tripId: null });
    expect(cleared.status).toBe(200);
    expect(cleared.text).not.toContain('"trip"');
    const back = await put(plan, { kind: 'country', code: 'JP', date: d31, memberIds: [a], tripId: ended });
    expect([back.status, back.body.error?.message]).toEqual([400, TRIP_ENDED_MESSAGE]);
    // A PUT with no tripId key unlinks (the whole plan is replaced).
    const live = await dayTrip('ZQPL2B Live', 20, 40);
    expect((await linkTo(plan, { tripId: live })).status).toBe(200);
    const noKey = await put(plan, { kind: 'country', code: 'JP', date: d31, memberIds: [a] });
    expect(noKey.status).toBe(200);
    expect(await tripIdOf(plan)).toBeNull();
    // The past-date refusal is PL2's, trip or not.
    const pastDay = await sqlDay('current_date - 1');
    expect((await put(plan, { kind: 'country', code: 'JP', date: pastDay, memberIds: [a], tripId: live })).status).toBe(400);
  });

  it('PL2b-I8: deleting a trip keeps every plan and clears only its links; the trip\'s lines go as before', async () => {
    const t = await dayTrip('ZQPL2B Doomed', 20, 40);
    const other = await dayTrip('ZQPL2B Other', 20, 40);
    await q(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, 'hotel', 'ZQPL2B Line', length('ZQPL2B'))`, [t]);
    const p1 = await seedPlan({ code: 'JP', start: 'current_date + 30', members: [a], trip: t });
    const p2 = await seedPlan({ code: 'JP', start: 'current_date + 31', members: [b], trip: t, name: 'Osaka' });
    const p3 = await seedPlan({ code: 'FR', start: 'current_date + 32', members: [a, c], trip: t });
    const p4 = await seedPlan({ code: 'DE', start: 'current_date + 33', members: [a], trip: other });
    const facts = await planFacts();
    const members = await memberRows();
    const visits = (await snapshot()).visits;
    const r = await deleteTrip(t);
    expect(r.status).toBe(200);
    expect(r.body.data).toEqual({ id: t });
    expect(await planFacts()).toEqual(facts);
    expect(await memberRows()).toEqual(members);
    expect((await snapshot()).visits).toEqual(visits);
    expect((await q('SELECT id, trip_id FROM place_plans ORDER BY id')).rows).toEqual([
      { id: p1, trip_id: null }, { id: p2, trip_id: null }, { id: p3, trip_id: null }, { id: p4, trip_id: other },
    ]);
    expect(Number((await one('SELECT count(*) AS n FROM trip_lines WHERE trip_id = $1', [t])).n)).toBe(0);
    const listed = (await plansData()).plans;
    expect(listed.map((p) => p.id).sort((x, y) => x - y)).toEqual([p1, p2, p3, p4]);
    for (const p of listed) expect(p.trip === undefined).toBe(p.id !== p4);
  });

  it('PL2b-I9: deleting, marking visited and the memberless trigger remove the plan and leave the trip as it was', async () => {
    const t = await dayTrip('ZQPL2B Keep', -400, 40);
    const trip = await tripRow(t);
    const p1 = await seedPlan({ code: 'JP', start: 'current_date + 30', members: [a], trip: t });
    const p2 = await seedPlan({ code: 'FR', start: 'current_date + 30', members: [a], trip: t });
    expect((await del(p1)).body.data).toEqual({ removed: true });
    expect(await tripRow(t)).toBe(trip);
    expect(await tripIdOf(p2)).toBe(t);
    // Mark visited on a linked past plan writes what an unlinked past plan writes.
    const linkedPast = await seedPlan({ code: 'DE', start: 'current_date - 400', members: [b], trip: t });
    // The same place and date as a second, unlinked plan needs a typed name (the unique key); its visit
    // is the parent's, so the two write the same (kind, code) with the same year rule.
    const unlinkedPast = await seedPlan({ code: 'DE', start: 'current_date - 400', members: [c], name: 'Berlin' });
    const m1 = PlanVisitedResponseSchema.parse((await mark(linkedPast)).body.data);
    const m2 = PlanVisitedResponseSchema.parse((await mark(unlinkedPast)).body.data);
    expect(m1.marked && m2.marked).toBe(true);
    expect(m1.visits.map((v) => v.year)).toEqual(m2.visits.map((v) => v.year));
    expect(m1.visits.map((v) => v.memberId)).toEqual([b]);
    expect(await one('SELECT id FROM place_plans WHERE id = $1', [linkedPast])).toBeUndefined();
    expect(await tripRow(t)).toBe(trip);
    // The memberless trigger: the plan's only member goes, the plan goes, the trip stays.
    const lone = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQPL2B Lone') RETURNING id`)).id;
    const p3 = await seedPlan({ code: 'IT', start: 'current_date + 30', members: [lone], trip: t });
    await q('DELETE FROM household_members WHERE id = $1', [lone]);
    expect(await one('SELECT id FROM place_plans WHERE id = $1', [p3])).toBeUndefined();
    expect(await tripRow(t)).toBe(trip);
    expect(await tripIdOf(p2)).toBe(t);
  });

  it('PL2b-I10: the trip options and the trip page read, in the contract\'s order, with the cap', async () => {
    const live = [
      await dayTrip('ZQPL2B D0', -2, 0),
      await seedTrip('ZQPL2B M0', 'month', monthText('current_date'), monthText('current_date')),
      await seedTrip('ZQPL2B Y0', 'year', yearText('current_date'), yearText('current_date')),
      await dayTrip('ZQPL2B Near', 20, 25),
    ];
    const gone = [
      await dayTrip('ZQPL2B D-1', -3, -1),
      await seedTrip('ZQPL2B M-1', 'month', monthText("current_date - interval '1 month'"), monthText("current_date - interval '1 month'")),
      await seedTrip('ZQPL2B Y-1', 'year', yearText("current_date - interval '1 year'"), yearText("current_date - interval '1 year'")),
    ];
    const today = await sqlDay('current_date');
    const options = await loadTripOptions();
    for (const o of options) {
      expect(Object.keys(o).sort()).toEqual(['id', 'name', 'periodEnd', 'periodLabel', 'periodStart']);
      PlanTripOptionSchema.parse(o);
      expect(tripHasEnded(o.periodEnd, today)).toBe(false);
    }
    const ids = options.map((o) => o.id);
    for (const id of live) expect(ids).toContain(id);
    for (const id of gone) expect(ids).not.toContain(id);
    expect(options).toEqual(orderTripOptions(options, null));
    const d22 = await sqlDay('current_date + 22');
    const ordered = orderTripOptions(options, d22);
    expect(ordered[0].id).toBe(live[3]);
    // The cap: 205 more live trips; exactly 200 come back, the ones with the smallest (periodStart, id).
    // All 205 share one day, so the cut falls inside a tie and only the id decides it. The lower half of
    // their ids is then rewritten in place, which moves those rows to the end of the table's heap, so
    // the database hands them over in an order that is NOT id order: a cap that leaned on the read's
    // order (no id in its comparator) would keep the wrong trips.
    await q(`INSERT INTO trips (name, precision, start_text, end_text)
             SELECT 'ZQPL2B Many ' || g, 'day', to_char(current_date + 500, 'YYYY-MM-DD'), to_char(current_date + 500, 'YYYY-MM-DD')
               FROM generate_series(1, 205) g`);
    await q(`UPDATE trips SET updated_at = updated_at WHERE name LIKE 'ZQPL2B Many %'
               AND id < (SELECT min(id) + 100 FROM trips WHERE name LIKE 'ZQPL2B Many %')`);
    const capped = await loadTripOptions();
    expect(capped).toHaveLength(PLAN_TRIP_OPTIONS_CAP);
    const everyLive = (await q('SELECT id, name, precision, start_text, end_text FROM trips')).rows
      .map((t) => ({ id: t.id, ...tripPeriodBounds(t.precision, t.start_text, t.end_text) }))
      .filter((t) => !tripHasEnded(t.end, today))
      .sort((x, y) => (x.start !== y.start ? (x.start < y.start ? -1 : 1) : x.id - y.id))
      .slice(0, PLAN_TRIP_OPTIONS_CAP).map((t) => t.id).sort((x, y) => x - y);
    expect(capped.map((t) => t.id).sort((x, y) => x - y)).toEqual(everyLive);
    expect(Number((await one(`SELECT count(*) AS n FROM trips WHERE ${OWN_TRIPS}`)).n)).toBeGreaterThan(PLAN_TRIP_OPTIONS_CAP);
    await q(`DELETE FROM trips WHERE name LIKE 'ZQPL2B Many %'`);

    // The trip page read for the near trip (current_date + 20 .. + 25).
    const near = live[3];
    const elsewhere = live[2];
    const linkedA = await seedPlan({ code: 'JP', start: 'current_date + 22', members: [a], trip: near });
    const linkedPast = await seedPlan({ code: 'IT', start: 'current_date - 30', members: [a], trip: near });
    const linkedOrphan = await seedPlan({ code: 'ZZ', start: 'current_date + 22', members: [a], trip: near });
    const overlapping = await seedPlan({ code: 'FR', start: 'current_date + 24', members: [b] });
    const nearer = await seedPlan({ code: 'DE', start: 'current_date + 26', members: [c] });
    const farther = await seedPlan({ code: 'ES', start: 'current_date + 60', members: [c] });
    const monthOverlap = await seedPlan({ code: 'PT', start: "date_trunc('month', current_date + 22)::date", precision: 'month', members: [a] });
    await seedPlan({ code: 'GR', start: 'current_date + 22', members: [a], trip: elsewhere });
    await seedPlan({ code: 'NO', start: 'current_date - 30', members: [a] });
    await seedPlan({ code: 'ZY', start: 'current_date + 22', members: [a] });
    const read = TripPlacesSchema.parse(await loadTripPlaces(near));
    expect(read.today).toBe(today);
    const all = (await plansData()).plans;
    const linkedExpected = all.filter((p) => p.trip?.id === near).sort(comparePlans).map((p) => p.id);
    expect(read.linked.map((p) => p.id)).toEqual(linkedExpected);
    expect(read.linked.map((p) => p.id).sort((x, y) => x - y)).toEqual([linkedA, linkedPast].sort((x, y) => x - y));
    expect(await tripIdOf(linkedOrphan)).toBe(near);
    const span = tripPeriodBounds('day', await sqlDay('current_date + 20'), await sqlDay('current_date + 25'));
    const candidates = all.filter((p) => p.trip === undefined && !planIsPast(p.date, today));
    expect(read.available.map((p) => p.id)).toEqual(orderPlansForTrip(candidates, span).map((p) => p.id));
    expect(read.available.map((p) => p.id).sort((x, y) => x - y)).toEqual([overlapping, nearer, farther, monthOverlap].sort((x, y) => x - y));
    // An overlapping plan comes before a nearer non-overlapping one, then by distance.
    const order = read.available.map((p) => p.id);
    expect(order.indexOf(overlapping)).toBeLessThan(order.indexOf(nearer));
    expect(order.indexOf(nearer)).toBeLessThan(order.indexOf(farther));
    expect(await loadTripPlaces((await noTrip()))).toBeNull();
  });

  it('PL2b-I11: the trip name is live: a rename shows on the next read, and an 80-character name is carried whole', async () => {
    const t = await dayTrip('ZQPL2B Before', 20, 40);
    const p1 = await seedPlan({ code: 'JP', start: 'current_date + 30', members: [a], trip: t });
    const p2 = await seedPlan({ code: 'FR', start: 'current_date + 30', members: [b], trip: t });
    expect((await patchTrip(t, { name: 'ZQPL2B After' })).status).toBe(200);
    const listed = (await plansData()).plans;
    for (const id of [p1, p2]) expect(listed.find((p) => p.id === id)?.trip).toEqual({ id: t, name: 'ZQPL2B After' });
    const columns = (await q(`SELECT column_name FROM information_schema.columns WHERE table_name = 'place_plans'`)).rows.map((r) => r.column_name);
    expect(columns.filter((n: string) => /name/.test(n))).toEqual(['place_name']);
    const long = `ZQPL2B${'x'.repeat(74)}`;
    expect(long).toHaveLength(80);
    expect((await patchTrip(t, { name: long })).status).toBe(200);
    expect((await plansData()).plans.find((p) => p.id === p1)?.trip?.name).toBe(long);
  });

  it('PL2b-I12: the trip join never multiplies members nor drops unlinked plans, and the order stays comparePlans', async () => {
    const t = await dayTrip('ZQPL2B Join', 20, 40);
    const t2 = await dayTrip('ZQPL2B Join Two', 20, 40);
    const three = await seedPlan({ code: 'JP', start: 'current_date + 30', members: [c, a, b], trip: t });
    const unlinked = await seedPlan({ code: 'JP', start: 'current_date + 31', members: [a] });
    // Two plans identical but for their trip (different names so the unique key allows both).
    const same1 = await seedPlan({ code: 'FR', start: 'current_date + 40', members: [a], trip: t2, name: 'Big Sur' });
    const same2 = await seedPlan({ code: 'FR', start: 'current_date + 40', members: [a], trip: t, name: 'Big Surf' });
    await seedPlan({ code: 'DE', start: "date_trunc('month', current_date + 30)::date", precision: 'month', members: [b], trip: t });
    await seedPlan({ code: 'DE', start: 'current_date + 30', members: [b] });
    await seedPlan({ kind: 'state', code: 'CA', start: 'current_date + 30', members: [a, c], name: 'Big Sur', trip: t2 });
    await seedPlan({ kind: 'state', code: 'CA', start: 'current_date + 30', members: [a] });
    await seedPlan({ kind: 'park', code: 'yose', start: 'current_date + 30', members: [c], trip: t });
    await seedPlan({ code: 'JP', start: 'current_date + 30', members: [a], name: 'Kyoto' });
    await seedPlan({ code: 'JP', start: 'current_date + 30', members: [b], name: 'Osaka', trip: t2 });
    await seedPlan({ code: 'AU', start: 'current_date - 10', members: [a, b], trip: t });
    const r = await getPlans();
    const plans = PlansResponseSchema.parse(r.body.data).plans;
    expect(plans).toHaveLength(12);
    expect(plans.filter((p) => p.id === three)).toHaveLength(1);
    expect(plans.find((p) => p.id === three)?.memberIds).toEqual([a, b, c].sort((x, y) => x - y));
    expect(plans.some((p) => p.id === unlinked)).toBe(true);
    expect(plans.map((p) => p.id)).toEqual([...plans].sort(comparePlans).map((p) => p.id));
    expect(plans.map((p) => p.id).indexOf(same1)).toBeLessThan(plans.map((p) => p.id).indexOf(same2));
    // The response's whole ordered array, for the evidence bundle.
    console.info(`PL2b-I12 GET /places/plans: ${r.text}`);
  });

  it('PL2b-I13: no trip figure, note, line or charge reaches a places read, no other table moves, and both viewers get the same bytes', async () => {
    // Seeded so the check is not vacuous: a ledger account and row, a category, a loyalty membership,
    // a trip with a figure and a note, a line, a charge on the gift-masked row.
    await q(`INSERT INTO accounts (id, name, type, mask, access_token, track_transactions) VALUES ('${ACCT}', 'ZQPL2B Card', 'credit', NULL, NULL, TRUE)`);
    const txn = (await one(
      `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category)
       VALUES ('zqpl2b-t1', '${ACCT}', current_date - 3, length('ZQPL2B'), 'ZQPL2B POS', 'ZQPL2B Goods', 'Travel') RETURNING id`)).id;
    await q(`INSERT INTO budget_categories (name, annual_budget) VALUES ('ZQPL2B Category', length('ZQPL2B'))`);
    const program = (await one(`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQPL2B Program', 'hotel', 'points') RETURNING id`)).id;
    await q(`INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES ($1, $2, 'ZQPL2BN1')`, [a, program]);
    const t = await dayTrip('ZQPL2B Secretive', 20, 40);
    const figureSql = `length('ZQPL2B') * 111`;
    await q(`UPDATE trips SET note = 'ZQPL2B NOTE', budget = ${figureSql} WHERE id = $1`, [t]);
    const stored = (await one('SELECT budget::text AS v FROM trips WHERE id = $1', [t])).v as string;
    const line = (await one(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, 'hotel', 'ZQPL2B Line', length('ZQPL2B')) RETURNING id`, [t])).id;
    await q('INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ($1, $2, $3)', [t, line, txn]);
    const gift = (await one(
      `INSERT INTO gifts (giver_user_id, recipient_user_id, merchant, window_start, window_end, reveal_date, state)
       VALUES ($1, $2, 'ZQPL2B Gift', current_date - 10, current_date - 9, DATE '2099-12-31', 'matched') RETURNING id`, [peer.userId, owner.userId])).id;
    await q('INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied) VALUES ($1, $2, NULL, FALSE)', [txn, gift]);
    const tables: [string, string][] = [
      ['transactions', `account_id = '${ACCT}'`], ['accounts', `id = '${ACCT}'`], ['budget_categories', `name = 'ZQPL2B Category'`],
      ['trip_lines', `trip_id = ${t}`], ['trip_charges', `trip_id = ${t}`], ['loyalty_memberships', `member_id IN (${MEMBERS})`],
      ['gift_transactions', `gift_id = ${gift}`], ['gifts', `id = ${gift}`],
    ];
    const others = async () => {
      const out: Record<string, string[]> = {};
      for (const [name, where] of tables) out[name] = (await q(`SELECT row_to_json(x)::text AS r FROM ${name} x WHERE ${where} ORDER BY 1`)).rows.map((r) => r.r);
      return out;
    };
    const before = await others();
    for (const rows of Object.values(before)) expect(rows.length > 0).toBe(true);
    const plan = await seedPlan({ code: 'JP', start: 'current_date + 30', members: [a] });
    const texts: string[] = [];
    texts.push((await linkTo(plan, { tripId: t })).text);
    texts.push((await getPlans(owner)).text);
    texts.push(JSON.stringify(await loadTripOptions()));
    texts.push(JSON.stringify(await loadTripPlaces(t)));
    texts.push((await linkTo(plan, { tripId: null })).text);
    texts.push((await linkTo(plan, { tripId: t })).text);
    for (const text of texts) {
      expect(text).not.toContain('ZQPL2B NOTE');
      expect(text).not.toContain(stored);
      expect(text).not.toMatch(/"(budget|note|estimate|actual|lines|charges)"/);
      expect(text).not.toContain('ZQPL2B Goods');
    }
    expect(await others()).toEqual(before);
    // The giver and the recipient read the same bytes.
    expect((await getPlans(peer)).text).toBe((await getPlans(owner)).text);
    expect(JSON.stringify(await loadTripPlaces(t))).toBe(texts[3]);
    expect(JSON.stringify(await loadPlans())).toBe(JSON.stringify((await getPlans(peer)).body.data));
    await clearLedger();
  });

  it('PL2b-I14: no credential is 401, a read-scope token reads but cannot link or write a tripId, the peer can link, move and unlink', async () => {
    const t = await dayTrip('ZQPL2B Auth', 20, 40);
    const t2 = await dayTrip('ZQPL2B Auth Two', 20, 40);
    const plan = await seedPlan({ code: 'JP', start: 'current_date + 30', members: [a], trip: t });
    const before = await snapshot();
    expect((await linkTo(plan, { tripId: null }, null)).status).toBe(401);
    const readList = await getPlans(readTok);
    expect(readList.status).toBe(200);
    expect(PlansResponseSchema.parse(readList.body.data).plans[0].trip).toEqual({ id: t, name: 'ZQPL2B Auth' });
    for (const r of [
      await linkTo(plan, { tripId: null }, readTok),
      await post({ kind: 'country', code: 'FR', date: d30, memberIds: [a], tripId: t }, readTok),
      await put(plan, { kind: 'country', code: 'JP', date: d30, memberIds: [a], tripId: t2 }, readTok),
    ]) {
      expect(r.status).toBe(403);
      expect(r.body.error?.code).toBe('INSUFFICIENT_SCOPE');
    }
    expect(await snapshot()).toEqual(before);
    expect((await linkTo(plan, { tripId: t2 }, peer)).status).toBe(200);
    expect(await tripIdOf(plan)).toBe(t2);
    expect((await linkTo(plan, { tripId: null }, peer)).status).toBe(200);
    expect(await tripIdOf(plan)).toBeNull();
  });

  it('PL2b-I15: a link racing a trip delete ends unlinked with no 500, and two racing links leave exactly one trip', async () => {
    const plan = await seedPlan({ code: 'JP', start: 'current_date + 30', members: [a] });
    for (let i = 0; i < 20; i += 1) {
      const t = await dayTrip(`ZQPL2B Race ${i}`, 20, 40);
      const [linked, deleted] = await Promise.all([linkTo(plan, { tripId: t }), deleteTrip(t)]);
      expect(deleted.status, `iteration ${i}`).toBe(200);
      if (linked.status !== 200) expect([linked.status, linked.body.error?.message], `iteration ${i}`).toEqual([400, TRIP_MISSING_MESSAGE]);
      expect(linked.text).not.toContain('every member must exist');
      expect(await tripIdOf(plan), `iteration ${i}`).toBeNull();
      expect(await one('SELECT id FROM trips WHERE id = $1', [t])).toBeUndefined();
    }
    const t1 = await dayTrip('ZQPL2B Left', 20, 40);
    const t2 = await dayTrip('ZQPL2B Right', 20, 40);
    const [x, y] = await Promise.all([linkTo(plan, { tripId: t1 }), linkTo(plan, { tripId: t2 })]);
    expect([x.status, y.status]).toEqual([200, 200]);
    expect([t1, t2]).toContain(await tripIdOf(plan));
    // The trip foreign key's 23503 maps to the trip sentence, not the member one. The routes hold the trip
    // FOR KEY SHARE, so the race above never raises it; the real violation is forced by a raw write and
    // handed to the store's mapping, beside a real member violation.
    const err = await q('UPDATE place_plans SET trip_id = $2 WHERE id = $1', [plan, await noTrip()]).catch((e: { code?: string; constraint?: string }) => e);
    expect(err).toMatchObject({ code: '23503', constraint: 'place_plans_trip_id_fkey' });
    expect(writeFailure(err)).toEqual({ ok: false, code: 'INVALID_INPUT', message: TRIP_MISSING_MESSAGE });
    // And the member foreign key's own 23503 keeps the member sentence.
    const memberErr = await q('INSERT INTO place_plan_members (plan_id, member_id) VALUES ($1, $2)', [plan, (await one('SELECT coalesce(max(id), 0) + 1000 AS id FROM household_members')).id])
      .catch((e: { code?: string; constraint?: string }) => e);
    expect(memberErr).toMatchObject({ code: '23503' });
    expect((memberErr as { constraint?: string }).constraint).not.toBe('place_plans_trip_id_fkey');
    expect(writeFailure(memberErr)).toEqual({ ok: false, code: 'INVALID_INPUT', message: 'memberIds: every member must exist.' });
  });

  it('PL2b-I15b: a re-link to the trip the plan already holds, racing that trip\'s delete, never deadlocks or answers 500', async () => {
    // REVIEW-1 N1 (G3 return 1): the plan already holds T, so the delete's SET NULL must update the plan
    // row while the link holds locks. A link that locked the plan before the trip deadlocked here (40P01,
    // a 500 on one side); the link now takes the trip first, the delete's own order.
    const plan = await seedPlan({ code: 'JP', start: 'current_date + 30', members: [a] });
    for (let i = 0; i < 20; i += 1) {
      const t = await dayTrip(`ZQPL2B Held ${i}`, 20, 40);
      await q('UPDATE place_plans SET trip_id = $2 WHERE id = $1', [plan, t]);
      const [linked, deleted] = await Promise.all([linkTo(plan, { tripId: t }), deleteTrip(t)]);
      expect(deleted.status, `iteration ${i}: ${deleted.text}`).toBe(200);
      expect([200, 400], `iteration ${i}: ${linked.text}`).toContain(linked.status);
      if (linked.status === 400) expect(linked.body.error?.message, `iteration ${i}`).toBe(TRIP_MISSING_MESSAGE);
      expect(await tripIdOf(plan), `iteration ${i}`).toBeNull();
      expect(await one('SELECT id FROM trips WHERE id = $1', [t])).toBeUndefined();
    }
  });

  it('PL2b-I16: PL2 and PL2a behaviour holds with trips: duplicates, past dates, 404, the year rule, typed places', async () => {
    const t = await dayTrip('ZQPL2B Old', 20, 40);
    const t2 = await dayTrip('ZQPL2B New', 20, 40);
    const first = await post({ kind: 'country', code: 'JP', date: d30, memberIds: [a], tripId: t });
    expect(first.status).toBe(201);
    const firstPlan = (first.body.data as { plan: PlacePlan }).plan;
    const dup = await post({ kind: 'country', code: 'JP', date: d30, memberIds: [b], tripId: t2 });
    expect([dup.status, dup.body.error?.message]).toEqual([400, DUPLICATE_PLAN_MESSAGE]);
    expect((await plansData()).plans).toEqual([firstPlan]);
    const pastDay = await sqlDay('current_date - 1');
    expect((await post({ kind: 'country', code: 'FR', date: pastDay, memberIds: [a], tripId: t })).status).toBe(400);
    const absent = (await one('SELECT coalesce(max(id), 0) + 1000 AS id FROM place_plans')).id;
    expect((await put(absent, { kind: 'country', code: 'FR', date: d30, memberIds: [a], tripId: t })).text).toBe(NOT_FOUND_BODY);
    // Mark visited's year rule, on a linked past plan: the plan's year.
    const past = await seedPlan({ code: 'DE', start: 'current_date - 400', members: [a], trip: t });
    const year = Number((await one(`SELECT EXTRACT(YEAR FROM current_date - 400)::int AS y`)).y);
    expect(PlanVisitedResponseSchema.parse((await mark(past)).body.data).visits).toEqual([{ memberId: a, kind: 'country', code: 'DE', year }]);
    // A typed plan can be linked, and an edit that switches it to the list keeps its trip when sent.
    const typed = await post({ kind: 'country', code: 'JP', name: 'Kyoto', date: d30, memberIds: [a] });
    const typedId = (typed.body.data as { plan: PlacePlan }).plan.id;
    expect((await linkTo(typedId, { tripId: t2 })).status).toBe(200);
    const switched = await put(typedId, { kind: 'country', code: 'FR', date: d30, memberIds: [a], tripId: t2 });
    expect(switched.status).toBe(200);
    const after = PlanCreateResponseSchema.parse(switched.body.data).plan;
    expect(after.name).toBeUndefined();
    expect(after.trip).toEqual({ id: t2, name: 'ZQPL2B New' });
    expect(await sqlMonth('current_date')).toMatch(/^\d{4}-\d{2}$/);
  });
});

/** Removes I13's ledger, category and loyalty rows so later tests start from the plain world. */
async function clearLedger(): Promise<void> {
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id = '${ACCT}')`);
  await q(`DELETE FROM gift_transactions WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id = '${ACCT}')`);
  await q(`DELETE FROM gifts WHERE merchant = 'ZQPL2B Gift'`);
  await q(`DELETE FROM transactions WHERE account_id = '${ACCT}'`);
  await q(`DELETE FROM accounts WHERE id = '${ACCT}'`);
  await q(`DELETE FROM budget_categories WHERE name = 'ZQPL2B Category'`);
  await q(`DELETE FROM loyalty_memberships WHERE member_id IN (${MEMBERS})`);
  await q(`DELETE FROM loyalty_programs WHERE name = 'ZQPL2B Program'`);
}
