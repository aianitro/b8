// PL2a — free-form place plans through the real handlers, store and Postgres (PL2a-I1 to I14): create
// and normalise a typed name, refuse bad names and parents, the case-insensitive unique key against
// catalog plans and under concurrency, PUT switching between catalog and free-form, the extended order,
// mark-visited writing the PARENT's visit, orphans, no side effects, member deletion, auth, the page
// loader, and PL2's own behaviour left intact.
//
// TIER 2, collected by `vitest.integration.config.mts`, in the style of PL2's `plans.test.ts` beside it:
// the owner signs in through the real passkey path, a second user is enrolled as the peer, a read-scope
// token is minted, and each handler is called directly with a `NextRequest`. The config runs files one at
// a time, so emptying `place_plans` before each test cannot race PL2's file.
//
// NO JS CLOCK. Every date is produced by SQL from `current_date` (`sqlDay`, `sqlMonth`).
//
// "NOTHING CHANGED" IS A WHOLE SNAPSHOT of `place_plans`, `place_plan_members` and `place_visits` as
// JSON, before and after. The ledger, budget, trip and loyalty tables each get one fabricated row so the
// no-side-effect check (I10) is not vacuous.
//
// EVERYTHING IS FABRICATED: members named `ZQPL2A …`, generic place names, parents from the public
// catalogs. CLEANUP IS OF THIS SUITE'S OWN ROWS, in foreign-key order.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { DUPLICATE_PLAN_MESSAGE, loadPlans } from '@/lib/placePlansStore';
import { resolveWho } from '@/lib/places/params';
import { plansForWho } from '@/lib/places/planPins';
import { PlacesResponseSchema } from '@b8/contracts/places';
import {
  PlanCreateResponseSchema, PlansResponseSchema, PlanVisitedResponseSchema, comparePlans, type PlacePlan,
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
const planOf = (r: Answer): PlacePlan => PlanCreateResponseSchema.parse(r.body.data).plan;

const NOT_FOUND_BODY = '{"success":false,"error":{"code":"NOT_FOUND","message":"No such record."}}';

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

let owner: EnrolledUser;
let peer: EnrolledUser;
let readTok: { bearer: string };
let a: number, b: number, c: number;

const MEMBERS = `SELECT id FROM household_members WHERE display_name LIKE 'ZQPL2A %'`;

async function clearWorld(): Promise<void> {
  await q('DELETE FROM place_plans');
  await q(`DELETE FROM place_visits WHERE member_id IN (${MEMBERS})`);
  await q(`DELETE FROM loyalty_memberships WHERE member_id IN (${MEMBERS})`);
  await q(`DELETE FROM loyalty_programs WHERE name = 'ZQPL2A Program'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQPL2A %'`);
  await q(`DELETE FROM transactions WHERE account_id = 'zqpl2a_acct'`);
  await q(`DELETE FROM accounts WHERE id = 'zqpl2a_acct'`);
  await q(`DELETE FROM budget_categories WHERE name = 'ZQPL2A Category'`);
  await q(`DELETE FROM trips WHERE name = 'ZQPL2A Trip'`);
}

/** The tables plan code must never touch, this suite's rows of each, as JSON text (I10). */
async function otherTables(): Promise<Record<string, string[]>> {
  const tables: [string, string][] = [
    ['transactions', `account_id = 'zqpl2a_acct'`],
    ['accounts', `id = 'zqpl2a_acct'`],
    ['budget_categories', `name = 'ZQPL2A Category'`],
    ['trips', `name = 'ZQPL2A Trip'`],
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
const storedName = async (id: number) => (await one('SELECT place_name FROM place_plans WHERE id = $1', [id])).place_name as string | null;

/** A plan seeded raw: `start` is the stored day (the first of the month for a month plan); `name` NULL is a catalog plan. */
async function seedPlan(kind: string, code: string, start: string, precision: 'day' | 'month', memberIds: number[], name: string | null = null): Promise<number> {
  const id = (await one('INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision, place_name) VALUES ($1, $2, $3::date, $4, $5) RETURNING id',
    [kind, code, start, precision, name])).id;
  for (const m of memberIds) await q('INSERT INTO place_plan_members (plan_id, member_id) VALUES ($1, $2)', [id, m]);
  return id;
}
const seedVisit = (member: number, kind: string, code: string, year: number | null = null) =>
  q('INSERT INTO place_visits (member_id, place_kind, place_code, first_year) VALUES ($1, $2, $3, $4)', [member, kind, code, year]);
const plansData = async (who: Who = owner) => PlansResponseSchema.parse((await getPlans(who)).body.data);
const visitRows = async () => (await q(`SELECT member_id, place_kind, place_code, first_year FROM place_visits WHERE member_id IN (${MEMBERS}) ORDER BY member_id, place_kind, place_code`)).rows;

const EMOJI = '\u{1F600}';

let others: Record<string, string[]>;

beforeAll(async () => {
  await clearWorld();
  await resetAuth();
  owner = await bootstrapOwner();
  peer = await enrolSecondUser(owner.token);
  readTok = { bearer: (await createPersonalToken({ label: 'zqpl2a read', scope: 'read', userId: owner.userId })).token };
  a = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQPL2A Alice') RETURNING id`)).id;
  b = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQPL2A Bob') RETURNING id`)).id;
  c = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQPL2A Cleo') RETURNING id`)).id;
  // One row in each table plan code must not touch (I10).
  await q(`INSERT INTO accounts (id, name, type, access_token) VALUES ('zqpl2a_acct', 'ZQPL2A Card', 'credit', 'zqpl2a-access')`);
  await q(`INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name) VALUES ('zqpl2a-t1', 'zqpl2a_acct', DATE '2001-01-02', 4, 'ZQPL2A Shop')`);
  await q(`INSERT INTO budget_categories (name, annual_budget) VALUES ('ZQPL2A Category', 4)`);
  await q(`INSERT INTO trips (name, precision, start_text, end_text) VALUES ('ZQPL2A Trip', 'year', '2001', '2001')`);
  const program = (await one(`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQPL2A Program', 'hotel', 'points') RETURNING id`)).id;
  await q(`INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES ($1, $2, 'ZQPL2AN1')`, [a, program]);
  others = await otherTables();
}, 60_000);

beforeEach(async () => {
  await q('DELETE FROM place_plans');
  await q(`DELETE FROM place_visits WHERE member_id IN (${MEMBERS})`);
});

// I10: after every test, the other domains' rows are exactly as seeded.
afterEach(async () => {
  expect(await otherTables()).toEqual(others);
});

afterAll(async () => {
  await clearWorld();
  await resetAuth();
});

// ─── The tests ─────────────────────────────────────────────────────────────────────────────────

describe('free-form place plan routes', () => {
  it('PL2a-I1: a free-form POST answers 201 with the name and the parent, stores place_name, and a catalog plan has no name key anywhere', async () => {
    const date = await sqlDay('current_date + 400');
    const r = await post({ kind: 'country', code: 'JP', name: 'Kyoto', date, memberIds: [b, a] });
    expect(r.status).toBe(201);
    const plan = planOf(r);
    expect(plan).toEqual({ id: plan.id, kind: 'country', code: 'JP', name: 'Kyoto', date, memberIds: [a, b] });
    expect(await storedName(plan.id)).toBe('Kyoto');
    expect(Number((await one('SELECT count(*)::int AS n FROM place_plan_members WHERE plan_id = $1', [plan.id])).n)).toBe(2);
    expect((await plansData()).plans).toEqual([plan]);
    // A catalog plan: no `name` key in the POST body or the GET body, not even null.
    const cat = await post({ kind: 'country', code: 'FR', date, memberIds: [a] });
    expect(cat.status).toBe(201);
    const catPlan = (cat.body.data as { plan: Record<string, unknown> }).plan;
    expect('name' in catPlan).toBe(false);
    expect(cat.text).not.toContain('"name"');
    const got = await getPlans();
    const listed = (got.body.data as { plans: Record<string, unknown>[] }).plans;
    expect('name' in listed.find((p) => p.code === 'FR')!).toBe(false);
    expect(got.text.match(/"name"/g)).toHaveLength(1);
    expect(await storedName(catPlan.id as number)).toBeNull();
  });

  it('PL2a-I2: names are stored normalised (trim, collapse, NFC) with their case kept', async () => {
    const d1 = await sqlDay('current_date + 401');
    const d2 = await sqlDay('current_date + 402');
    const spaced = planOf(await post({ kind: 'state', code: 'CA', name: '  Big   Sur  ', date: d1, memberIds: [a] }));
    expect(spaced.name).toBe('Big Sur');
    expect(await storedName(spaced.id)).toBe('Big Sur');
    const plain = planOf(await post({ kind: 'state', code: 'CA', name: 'Big Sur', date: d2, memberIds: [a] }));
    expect(plain.name).toBe('Big Sur');
    expect(await storedName(plain.id)).toBe('Big Sur');
    // A decomposed é (e + U+0301) is stored precomposed (U+00E9).
    const cafe = planOf(await post({ kind: 'country', code: 'FR', name: 'Café', date: d1, memberIds: [a] }));
    expect(cafe.name).toBe('Café');
    expect(await storedName(cafe.id)).toBe('Café');
    expect(Number((await one(`SELECT char_length(place_name) AS n FROM place_plans WHERE id = $1`, [cafe.id])).n)).toBe(4);
    const lower = planOf(await post({ kind: 'country', code: 'IT', name: 'aMalFi', date: d1, memberIds: [a] }));
    expect(await storedName(lower.id)).toBe('aMalFi');
  });

  it('PL2a-I3: every bad name or parent is 400 INVALID_INPUT and changes nothing; exactly 60 code points is fine', async () => {
    const date = await sqlDay('current_date + 400');
    const good = { kind: 'country', code: 'JP', name: 'Kyoto', date, memberIds: [a] };
    await seedVisit(a, 'country', 'DE', 2001);
    await seedPlan('country', 'FR', date, 'day', [a]);
    const before = await planTables();
    const bodies: unknown[] = [
      { ...good, name: '' }, { ...good, name: '   ' }, { ...good, name: 'a'.repeat(61) }, { ...good, name: EMOJI.repeat(61) },
      { ...good, name: 'Ky\tto' }, { ...good, name: 'Ky\nto' }, { ...good, name: 'Ky\u0000to' }, { ...good, name: 'Ky​to' },
      { ...good, name: 'Ky‮to' }, { ...good, name: 123 }, { ...good, name: null },
      { ...good, kind: 'park', code: 'yose' }, { ...good, kind: 'city' }, { ...good, code: 'ZZ' }, { ...good, code: 'NY' },
      { ...good, note: 'x' },
    ];
    for (const body of bodies) {
      const r = await post(body);
      expect(r.status, JSON.stringify(body)).toBe(400);
      expect(r.body.error!.code).toBe('INVALID_INPUT');
    }
    expect(await planTables()).toEqual(before);
    const sixty = await post({ ...good, name: 'a'.repeat(60) });
    expect(sixty.status).toBe(201);
    const emoji = await post({ ...good, name: EMOJI.repeat(60) });
    expect(emoji.status).toBe(201);
    expect(planOf(emoji).name).toBe(EMOJI.repeat(60));
  });

  it('PL2a-I4: case and spacing variants are one plan; other names, dates, precisions, parents and catalog plans coexist; concurrent variants store one', async () => {
    const date = await sqlDay('current_date + 400');
    const first = await post({ kind: 'country', code: 'JP', name: 'Kyoto', date, memberIds: [a] });
    expect(first.status).toBe(201);
    const stored = await planTables();
    for (const name of ['Kyoto', 'kyoto', '  KYOTO ']) {
      const dup = await post({ kind: 'country', code: 'JP', name, date, memberIds: [b] });
      expect(dup.status, name).toBe(400);
      expect(dup.body.error).toEqual({ code: 'INVALID_INPUT', message: DUPLICATE_PLAN_MESSAGE });
    }
    expect(await planTables()).toEqual(stored);
    expect((await post({ kind: 'country', code: 'JP', name: 'Osaka', date, memberIds: [a] })).status).toBe(201);
    expect((await post({ kind: 'country', code: 'JP', name: 'Kyoto', date: await sqlDay('current_date + 401'), memberIds: [a] })).status).toBe(201);
    expect((await post({ kind: 'country', code: 'JP', name: 'Kyoto', date: date.slice(0, 7), memberIds: [a] })).status).toBe(201);
    expect((await post({ kind: 'country', code: 'FR', name: 'Kyoto', date, memberIds: [a] })).status).toBe(201);
    // 'Springfield' in two states is two plans.
    expect((await post({ kind: 'state', code: 'IL', name: 'Springfield', date, memberIds: [a] })).status).toBe(201);
    expect((await post({ kind: 'state', code: 'MA', name: 'Springfield', date, memberIds: [a] })).status).toBe(201);
    // A catalog plan beside an existing free-form plan, and a free-form plan beside an existing catalog plan.
    expect((await post({ kind: 'country', code: 'JP', date, memberIds: [a] })).status).toBe(201);
    expect((await post({ kind: 'country', code: 'DE', date, memberIds: [a] })).status).toBe(201);
    expect((await post({ kind: 'country', code: 'DE', name: 'Berlin', date, memberIds: [a] })).status).toBe(201);
    // Two identical catalog plans still collide (the NULL-name case).
    const catDup = await post({ kind: 'country', code: 'JP', date, memberIds: [b] });
    expect(catDup.status).toBe(400);
    expect(catDup.body.error!.message).toBe(DUPLICATE_PLAN_MESSAGE);
    // Concurrent case variants: one wins.
    const d = await sqlDay('current_date + 500');
    const both = await Promise.all([
      post({ kind: 'country', code: 'IT', name: 'Kyoto', date: d, memberIds: [a] }),
      post({ kind: 'country', code: 'IT', name: 'KYOTO', date: d, memberIds: [b] }),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 400]);
    expect(Number((await one(`SELECT count(*)::int AS n FROM place_plans WHERE place_code = 'IT'`)).n)).toBe(1);
  });

  it('PL2a-I5: PUT switches between catalog and free-form, clears the name, refuses a park, a clash and a past date, and keeps id and created_at', async () => {
    const date = await sqlDay('current_date + 400');
    const created = planOf(await post({ kind: 'country', code: 'JP', date, memberIds: [a] }));
    const born = (await one('SELECT created_at::text AS t FROM place_plans WHERE id = $1', [created.id])).t;
    // Catalog to free-form.
    const toFree = await put(created.id, { kind: 'country', code: 'JP', name: 'Kyoto', date, memberIds: [a] });
    expect(toFree.status).toBe(200);
    expect(planOf(toFree)).toEqual({ id: created.id, kind: 'country', code: 'JP', name: 'Kyoto', date, memberIds: [a] });
    expect(await storedName(created.id)).toBe('Kyoto');
    // Free-form to catalog: no name key, NULL in SQL.
    const toCat = await put(created.id, { kind: 'country', code: 'JP', date, memberIds: [a] });
    expect(toCat.status).toBe(200);
    expect('name' in (toCat.body.data as { plan: object }).plan).toBe(false);
    expect(toCat.text).not.toContain('"name"');
    expect(await storedName(created.id)).toBeNull();
    // Free-form to free-form with a new name and a new parent.
    await put(created.id, { kind: 'country', code: 'JP', name: 'Kyoto', date, memberIds: [a] });
    const moved = await put(created.id, { kind: 'state', code: 'CA', name: 'Big Sur', date, memberIds: [b] });
    expect(planOf(moved)).toEqual({ id: created.id, kind: 'state', code: 'CA', name: 'Big Sur', date, memberIds: [b] });
    let before = await planTables();
    // A park with a name.
    const park = await put(created.id, { kind: 'park', code: 'yose', name: 'Valley', date, memberIds: [b] });
    expect(park.status).toBe(400);
    expect(await planTables()).toEqual(before);
    // Onto another plan's key, by a case variant of its name.
    await post({ kind: 'country', code: 'JP', name: 'Osaka', date, memberIds: [c] });
    before = await planTables();
    const clash = await put(created.id, { kind: 'country', code: 'JP', name: 'OSAKA', date, memberIds: [b] });
    expect(clash.status).toBe(400);
    expect(clash.body.error!.message).toBe(DUPLICATE_PLAN_MESSAGE);
    expect(await planTables()).toEqual(before);
    // A case-only rename of its own name is not a duplicate of itself.
    await put(created.id, { kind: 'state', code: 'CA', name: 'big sur', date, memberIds: [b] });
    const recased = await put(created.id, { kind: 'state', code: 'CA', name: 'Big Sur', date, memberIds: [b] });
    expect(recased.status).toBe(200);
    expect(await storedName(created.id)).toBe('Big Sur');
    // A past date, an absent id.
    before = await planTables();
    expect((await put(created.id, { kind: 'state', code: 'CA', name: 'Big Sur', date: await sqlDay('current_date - 1'), memberIds: [b] })).status).toBe(400);
    expect(await planTables()).toEqual(before);
    const absent = await put(2 ** 30, { kind: 'state', code: 'CA', name: 'Big Sur', date, memberIds: [b] });
    expect(absent.status).toBe(404);
    expect(absent.text).toBe(NOT_FOUND_BODY);
    expect((await one('SELECT created_at::text AS t FROM place_plans WHERE id = $1', [created.id])).t).toBe(born);
  });

  it('PL2a-I6: GET orders the catalog plan first, then names by code point, then id; earlier keys still win', async () => {
    const d = await sqlDay('current_date + 250');
    const id: Record<string, number> = {};
    id.cat = await seedPlan('country', 'JP', d, 'day', [a]);
    id.osaka = await seedPlan('country', 'JP', d, 'day', [a], 'Osaka');
    id.kyoto = await seedPlan('country', 'JP', d, 'day', [b, a], 'Kyoto');
    id.eclair = await seedPlan('country', 'JP', d, 'day', [a], 'Éclair');
    id.alpha = await seedPlan('country', 'JP', d, 'day', [a], 'Ａlpha');
    id.fun = await seedPlan('country', 'JP', d, 'day', [a], `${EMOJI} Fun`);
    id.earlier = await seedPlan('country', 'JP', await sqlDay('current_date + 249'), 'day', [a], 'Zzz');
    const { plans } = await plansData();
    expect(plans.map((p) => p.id)).toEqual([id.earlier, id.cat, id.kyoto, id.osaka, id.eclair, id.alpha, id.fun]);
    expect([...plans].sort(comparePlans)).toEqual(plans);
    // Shuffled, the comparator gives the same order.
    expect([plans[4], plans[6], plans[0], plans[2], plans[5], plans[1], plans[3]].sort(comparePlans)).toEqual(plans);
    expect(plans.find((p) => p.id === id.kyoto)!.memberIds).toEqual([a, b]);
  });

  it('PL2a-I7: marking a past free-form plan writes visits for the PARENT, keeps an existing year, never a visit for the name', async () => {
    const start = await sqlDay('current_date - 400');
    const year = Number((await one('SELECT EXTRACT(YEAR FROM current_date - 400)::int AS y')).y);
    await seedVisit(a, 'country', 'JP', 2015);
    const id = await seedPlan('country', 'JP', start, 'day', [a, b], 'Kyoto');
    const r = await mark(id);
    expect(r.status).toBe(200);
    expect(PlanVisitedResponseSchema.parse(r.body.data)).toEqual({ marked: true, visits: [
      { memberId: a, kind: 'country', code: 'JP', year: 2015 },
      { memberId: b, kind: 'country', code: 'JP', year },
    ] });
    expect(await visitRows()).toEqual([
      { member_id: a, place_kind: 'country', place_code: 'JP', first_year: 2015 },
      { member_id: b, place_kind: 'country', place_code: 'JP', first_year: year },
    ]);
    expect(await planCount()).toBe(0);
    expect(Number((await one('SELECT count(*)::int AS n FROM place_plan_members')).n)).toBe(0);
    const places = PlacesResponseSchema.parse((await getPlaces()).body.data);
    expect(places.members.filter((m) => m.id === a || m.id === b).map((m) => m.counts.countries)).toEqual([1, 1]);
    expect((await getPlaces()).text).not.toContain('Kyoto');
    // A state parent marks a state visit and no country visit.
    const st = await seedPlan('state', 'CA', start, 'day', [c], 'Big Sur');
    expect(PlanVisitedResponseSchema.parse((await mark(st)).body.data).visits).toEqual([{ memberId: c, kind: 'state', code: 'CA', year }]);
    expect((await visitRows()).filter((v) => v.member_id === c)).toEqual([{ member_id: c, place_kind: 'state', place_code: 'CA', first_year: year }]);
    // Again: nothing.
    expect((await mark(id)).body.data).toEqual({ marked: false, visits: [] });
    // Concurrent: one marks, one visit row per member.
    const twice = await seedPlan('country', 'NZ', start, 'day', [a, b], 'Queenstown');
    const both = await Promise.all([mark(twice), mark(twice)]);
    expect(both.map((x) => (x.body.data as { marked: boolean }).marked).sort()).toEqual([false, true]);
    expect((await q(`SELECT member_id FROM place_visits WHERE place_code = 'NZ' ORDER BY member_id`)).rows.map((x) => x.member_id)).toEqual([a, b]);
  });

  it('PL2a-I8: two free-form plans in one parent for one member mark fine, leaving ONE visit row with its year', async () => {
    const start = await sqlDay('current_date - 400');
    const year = Number((await one('SELECT EXTRACT(YEAR FROM current_date - 400)::int AS y')).y);
    const kyoto = await seedPlan('country', 'JP', start, 'day', [a], 'Kyoto');
    const osaka = await seedPlan('country', 'JP', await sqlDay('current_date - 300'), 'day', [a], 'Osaka');
    const osakaRow = (await planTables()).plans.find((p) => JSON.parse(p).id === osaka);
    expect((await mark(kyoto)).body.data).toMatchObject({ marked: true });
    expect((await planTables()).plans).toEqual([osakaRow]);
    const r = await mark(osaka);
    expect(r.status).toBe(200);
    expect(PlanVisitedResponseSchema.parse(r.body.data)).toEqual({ marked: true, visits: [{ memberId: a, kind: 'country', code: 'JP', year }] });
    expect(await visitRows()).toEqual([{ member_id: a, place_kind: 'country', place_code: 'JP', first_year: year }]);
    expect(await planCount()).toBe(0);
  });

  it('PL2a-I9: today and this month are refused; an orphan parent is unlisted, refused by mark and left in place, and deletable', async () => {
    const today = await seedPlan('country', 'JP', await sqlDay('current_date'), 'day', [a], 'Kyoto');
    const month = await seedPlan('country', 'JP', await sqlDay(`date_trunc('month', current_date)`), 'month', [a], 'Osaka');
    const before = await planTables();
    for (const id of [today, month]) {
      const r = await mark(id);
      expect(r.status).toBe(400);
      expect(r.body.error!.code).toBe('INVALID_INPUT');
    }
    expect(await planTables()).toEqual(before);
    const orphan = await seedPlan('country', 'ZZ', await sqlDay('current_date - 400'), 'day', [a], 'Nowhere');
    expect((await plansData()).plans.map((p) => p.id)).not.toContain(orphan);
    expect((await getPlans()).text).not.toContain('Nowhere');
    const held = await planTables();
    expect((await mark(orphan)).status).toBe(400);
    expect(await planTables()).toEqual(held);
    expect((await del(orphan)).body.data).toEqual({ removed: true });
    expect(Number((await one('SELECT count(*)::int AS n FROM place_plans WHERE id = $1', [orphan])).n)).toBe(0);
  });

  it('PL2a-I10: no plan call changes GET /places, and no other domain\'s rows move', async () => {
    expect(Object.values(others).every((rows) => rows.length === 1)).toBe(true);
    await seedVisit(a, 'country', 'FR', 2001);
    const places = (await getPlaces()).text;
    const date = await sqlDay('current_date + 9');
    const p = planOf(await post({ kind: 'country', code: 'JP', name: 'Kyoto', date, memberIds: [a, b] }));
    expect((await getPlaces()).text).toBe(places);
    await post({ kind: 'country', code: 'JP', name: 'kyoto', date, memberIds: [a] });
    expect((await getPlaces()).text).toBe(places);
    await put(p.id, { kind: 'state', code: 'CA', name: 'Big Sur', date: await sqlMonth('current_date + 90'), memberIds: [c] });
    expect((await getPlaces()).text).toBe(places);
    await put(p.id, { kind: 'state', code: 'CA', date: await sqlMonth('current_date + 90'), memberIds: [c] });
    expect((await getPlaces()).text).toBe(places);
    await del(p.id);
    expect((await getPlaces()).text).toBe(places);
    const future = await seedPlan('country', 'IT', date, 'day', [a], 'Rome');
    await mark(future);
    expect((await getPlaces()).text).toBe(places);
    expect(await otherTables()).toEqual(others);
  });

  it('PL2a-I12: no credential is 401; a read token reads free-form plans and is refused every write; the peer does everything', async () => {
    const date = await sqlDay('current_date + 30');
    const body = { kind: 'country', code: 'JP', name: 'Kyoto', date, memberIds: [a] };
    const past = await seedPlan('country', 'JP', await sqlDay('current_date - 30'), 'day', [c], 'Osaka');
    const listed = await seedPlan('state', 'CA', date, 'day', [b], 'Big Sur');
    for (const r of [await getPlans(null), await post(body, null), await put(listed, body, null), await del(past, null), await mark(past, null)]) {
      expect(r.status).toBe(401);
    }
    const before = await planTables();
    const readable = await getPlans(readTok);
    expect(readable.status).toBe(200);
    expect(PlansResponseSchema.parse(readable.body.data).plans.map((p) => p.name)).toEqual(['Osaka', 'Big Sur']);
    for (const r of [await post(body, readTok), await put(listed, body, readTok), await del(past, readTok), await mark(past, readTok)]) {
      expect(r.status).toBe(403);
      expect(r.body.error!.code).toBe('INSUFFICIENT_SCOPE');
    }
    expect(await planTables()).toEqual(before);
    const created = await post({ ...body, memberIds: [c] }, peer);
    expect(created.status).toBe(201);
    const id = planOf(created).id;
    expect((await put(id, { ...body, name: 'Nara', memberIds: [b, c] }, peer)).status).toBe(200);
    expect((await mark(past, peer)).body.data).toMatchObject({ marked: true });
    expect((await del(id, peer)).body.data).toEqual({ removed: true });
  });

  it('PL2a-I13: the page loader returns exactly the GET body with free-form plans; who keeps the plans naming that member; a bad who is Everyone', async () => {
    await seedPlan('country', 'JP', await sqlDay('current_date + 3'), 'day', [a], 'Kyoto');
    await seedPlan('country', 'JP', await sqlDay('current_date + 4'), 'day', [b, c], 'Osaka');
    await seedPlan('country', 'JP', await sqlDay('current_date + 4'), 'day', [c]);
    await seedPlan('state', 'CA', await sqlDay('current_date - 4'), 'day', [c], 'Big Sur');
    const body = (await getPlans()).body.data;
    expect(await loadPlans()).toEqual(body);
    expect(JSON.stringify(await loadPlans())).toBe(JSON.stringify(body));
    const { plans } = PlansResponseSchema.parse(body);
    const ids = [a, b, c];
    const focused = plansForWho(plans, resolveWho({ who: String(c) }, ids));
    expect(focused.map((p) => p.name ?? p.code)).toEqual(['Big Sur', 'JP', 'Osaka']);
    expect(focused[2].memberIds).toEqual([b, c]);
    for (const junk of ['nonsense', '0', String(2 ** 30)]) expect(plansForWho(plans, resolveWho({ who: junk }, ids))).toEqual(plans);
  });

  it('PL2a-I14: PL2 behaviour intact: a catalog duplicate is the fixed 400, a catalog past plan marks with the year rule, raw NULL-name rows list without a name key', async () => {
    const date = await sqlDay('current_date + 40');
    expect((await post({ kind: 'country', code: 'FR', date, memberIds: [a] })).status).toBe(201);
    const dup = await post({ kind: 'country', code: 'FR', date, memberIds: [b] });
    expect(dup.status).toBe(400);
    expect(dup.body.error).toEqual({ code: 'INVALID_INPUT', message: DUPLICATE_PLAN_MESSAGE });
    const start = await sqlDay('current_date - 400');
    const year = Number((await one('SELECT EXTRACT(YEAR FROM current_date - 400)::int AS y')).y);
    await seedVisit(a, 'country', 'DE', 2015);
    const past = await seedPlan('country', 'DE', start, 'day', [a, b]);
    expect(PlanVisitedResponseSchema.parse((await mark(past)).body.data).visits.map((v) => [v.memberId, v.year])).toEqual([[a, 2015], [b, year]]);
    // Raw rows inserted the PL2 way (no place_name column named at all).
    const raw = (await one(`INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision) VALUES ('park', 'yose', $1::date, 'day') RETURNING id`, [date])).id;
    await q('INSERT INTO place_plan_members (plan_id, member_id) VALUES ($1, $2)', [raw, c]);
    const got = await getPlans();
    expect(got.text).not.toContain('"name"');
    for (const p of (got.body.data as { plans: object[] }).plans) expect('name' in p).toBe(false);
  });

  // Last, because it deletes a member.
  it('PL2a-I11: deleting a member removes them from a free-form plan; a plan left with another member survives, a memberless one goes', async () => {
    const d = (await one(`INSERT INTO household_members (display_name) VALUES ('ZQPL2A Dora') RETURNING id`)).id;
    const date = await sqlDay('current_date + 3');
    const shared = await seedPlan('country', 'JP', date, 'day', [a, d], 'Kyoto');
    const alone = await seedPlan('country', 'JP', date, 'day', [d], 'Osaka');
    await q('DELETE FROM household_members WHERE id = $1', [d]);
    expect((await q('SELECT id, place_name FROM place_plans ORDER BY id')).rows).toEqual([{ id: shared, place_name: 'Kyoto' }]);
    expect((await q('SELECT plan_id, member_id FROM place_plan_members ORDER BY plan_id, member_id')).rows).toEqual([{ plan_id: shared, member_id: a }]);
    expect(alone).toBeGreaterThan(0);
  });
});
