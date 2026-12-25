// TV1a — the travel item through the real trips handlers, the map handler, the stores and Postgres (TV1-I1 to I12, with
// I11b from amendment A0a; plan/tasks/TV1-travel-unify/SPEC.md): an undated item, a dated item that reads as before,
// adding and removing a date, places and members, the country/state code collision, deletion and cascades, money that
// places and members never touch, suggestions and linking for an undated item, the picker and the badge, auth, the
// `went` and "Did you go?" flags, and the independence of the old place model until TV1b.
//
// TIER 2, collected by `vitest.integration.config.mts`, on the scratch database `b8_tv1a_throwaway` (acceptance #13).
// The owner signs in through the real passkey path, a second user through an invitation (the gift giver), and a
// read-scope token is minted with `createPersonalToken`; handlers are called directly with a `NextRequest`.
//
// DATES ARE LITERALS FAR FROM ANY CLOCK (2001 for Past, 2097 to 2099 for Upcoming) except where the rule itself is about
// today: the roll-up year of "now" and the plan dates the old routes require to be in the future are read from
// Postgres's CURRENT_DATE, never from a JS clock.
//
// EVERYTHING IS FABRICATED: items `ZQTV …`, members `ZQTV …`, accounts `zqtv_…`, merchant tokens `ZQTVPLAIN` and
// `ZQTVGIFT`, small round figures, and no currency sign before a digit. Cleanup removes this suite's own rows only.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { visibleTransactions } from '@/lib/giftReadPath';
import { tripBadgeSql } from '@/lib/transactionTripBadge';
import { tripInitial } from '@/lib/domain/tripBadge';
import { loadTripOptions, loadTripPlaces } from '@/lib/placePlansStore';
import {
  TRIP_UNDATED_LABEL, TripDetailSchema, TripLinkReadResponseSchema, TripListResponseSchema, TripRollupResponseSchema,
  TripSuggestionsResponseSchema, type TripDetail,
} from '@b8/contracts/trips';
import { TravelMapResponseSchema, travelPlaceLabel, type TravelMapResponse } from '@b8/contracts/travel';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import { bearer, bootstrapOwner, cookie, enrolSecondUser, ORIGIN, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import * as tripsRoute from './route';
import * as tripRoute from './[id]/route';
import * as linesRoute from './[id]/lines/route';
import * as rollupRoute from './rollup/route';
import * as candidatesRoute from './[id]/candidates/route';
import * as suggestionsRoute from './[id]/suggestions/route';
import * as linkRoute from '../transactions/[id]/trip/route';
import * as mapRoute from '../travel/map/route';
import * as plansRoute from '../places/plans/route';
import * as planTripRoute from '../places/plans/[id]/trip/route';
import * as visitRoute from '../places/visits/[memberId]/[kind]/[code]/route';

// ─── Requests ──────────────────────────────────────────────────────────────────────────────────

type Who = EnrolledUser | { bearer: string } | null;
const auth = (who: Who) => (who === null ? {} : 'bearer' in who ? bearer(who.bearer) : cookie(who.token));
type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
interface Answer { status: number; text: string; body: { success?: boolean; data?: unknown; error?: { code: string; message: string } } }

async function call(handler: unknown, method: string, path: string, who: Who, params: Record<string, string> = {}, body?: unknown): Promise<Answer> {
  const req = new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers: { host: 'localhost:3000', 'content-type': 'application/json', ...auth(who) },
    body: body === undefined ? undefined : JSON.stringify(body),
  } as ConstructorParameters<typeof NextRequest>[1]);
  const r = await (handler as Handler)(req, { params: Promise.resolve(params) });
  const text = await r.text();
  let parsed = {};
  try { parsed = JSON.parse(text); } catch { /* no body */ }
  return { status: r.status, text, body: parsed };
}

let owner: EnrolledUser;
let two: EnrolledUser;
let readTok: { bearer: string };

const api = {
  list: (tab: string, who: Who = owner) => call(tripsRoute.GET, 'GET', `/api/v1/trips?tab=${tab}`, who),
  create: (body: unknown, who: Who = owner) => call(tripsRoute.POST, 'POST', '/api/v1/trips', who, {}, body),
  detail: (id: number, who: Who = owner) => call(tripRoute.GET, 'GET', `/api/v1/trips/${id}`, who, { id: String(id) }),
  patch: (id: number, body: unknown, who: Who = owner) => call(tripRoute.PATCH, 'PATCH', `/api/v1/trips/${id}`, who, { id: String(id) }, body),
  remove: (id: number, who: Who = owner) => call(tripRoute.DELETE, 'DELETE', `/api/v1/trips/${id}`, who, { id: String(id) }),
  addLine: (id: number, body: unknown, who: Who = owner) => call(linesRoute.POST, 'POST', `/api/v1/trips/${id}/lines`, who, { id: String(id) }, body),
  rollup: (year: number, who: Who = owner) => call(rollupRoute.GET, 'GET', `/api/v1/trips/rollup?year=${year}`, who),
  candidates: (id: number, who: Who = owner) => call(candidatesRoute.GET, 'GET', `/api/v1/trips/${id}/candidates`, who, { id: String(id) }),
  suggestions: (id: number, who: Who = owner) => call(suggestionsRoute.GET, 'GET', `/api/v1/trips/${id}/suggestions`, who, { id: String(id) }),
  readLink: (txn: number, who: Who = owner) => call(linkRoute.GET, 'GET', `/api/v1/transactions/${txn}/trip`, who, { id: String(txn) }),
  putLink: (txn: number, body: unknown, who: Who = owner) => call(linkRoute.PUT, 'PUT', `/api/v1/transactions/${txn}/trip`, who, { id: String(txn) }, body),
  deleteLink: (txn: number, who: Who = owner) => call(linkRoute.DELETE, 'DELETE', `/api/v1/transactions/${txn}/trip`, who, { id: String(txn) }),
  map: (who: Who = owner, query = '') => call(mapRoute.GET, 'GET', `/api/v1/travel/map${query}`, who),
  postPlan: (body: unknown, who: Who = owner) => call(plansRoute.POST, 'POST', '/api/v1/places/plans', who, {}, body),
  planTrip: (id: number, body: unknown, who: Who = owner) =>
    call(planTripRoute.PUT, 'PUT', `/api/v1/places/plans/${id}/trip`, who, { id: String(id) }, body),
  putVisit: (memberId: number, kind: string, code: string, body: unknown, who: Who = owner) =>
    call(visitRoute.PUT, 'PUT', `/api/v1/places/visits/${memberId}/${kind}/${code}`, who, { memberId: String(memberId), kind, code }, body),
};

const detailOf = (a: Answer, status = 200): TripDetail => {
  expect(a.status, a.text).toBe(status);
  return apiSuccessResponseSchema(TripDetailSchema).parse(a.body).data;
};
const listOf = (a: Answer) => {
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TripListResponseSchema).parse(a.body).data.trips;
};
const mapOf = (a: Answer): TravelMapResponse => {
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TravelMapResponseSchema).parse(a.body).data;
};
const rollupOf = async (year: number) => apiSuccessResponseSchema(TripRollupResponseSchema).parse((await api.rollup(year)).body).data;
const refused = (a: Answer) => expect([a.status, a.body.error?.code], a.text).toEqual([400, 'INVALID_INPUT']);

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const ACCT = 'zqtv_acct';
const UNTRACKED = 'zqtv_acct_untracked';
const ZQ_TXNS = `SELECT id FROM transactions WHERE account_id LIKE 'zqtv%'`;
const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
let seq = 0;
const ownTransferGroups: number[] = [];
let ann: number, bob: number, cy: number;
let thisYear: number;

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (${ZQ_TXNS})`);
  await q(`DELETE FROM trips WHERE name LIKE 'ZQTV%'`);
  await q(`DELETE FROM place_plans WHERE id IN (SELECT plan_id FROM place_plan_members pm JOIN household_members m ON m.id = pm.member_id WHERE m.display_name LIKE 'ZQTV %')`);
  await q(`DELETE FROM gift_transactions WHERE transaction_id IN (${ZQ_TXNS})`);
  await q(`DELETE FROM gifts WHERE merchant LIKE 'ZQTV%'`);
  await q(`DELETE FROM transactions WHERE account_id LIKE 'zqtv%'`);
  if (ownTransferGroups.length) await q('DELETE FROM transfer_groups WHERE id = ANY($1)', [ownTransferGroups.splice(0)]);
  await q(`DELETE FROM accounts WHERE id LIKE 'zqtv%'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQTV %'`);
  await q(`INSERT INTO accounts (id, name, type, track_transactions) VALUES ($1, 'ZQTV Card', 'credit', TRUE), ($2, 'ZQTV Untracked', 'credit', FALSE)`,
    [ACCT, UNTRACKED]);
  const member = async (name: string) => (await one('INSERT INTO household_members (display_name) VALUES ($1) RETURNING id', [name])).id as number;
  ann = await member('ZQTV Ann');
  bob = await member('ZQTV Bob');
  cy = await member('ZQTV Cy');
}

async function txn(o: { amount: string; date?: string; token?: string; category?: string | null; account?: string; hidden?: boolean }): Promise<number> {
  const token = o.token ?? 'ZQTVPLAIN';
  return (await one(
    `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category, hidden)
     VALUES ($1, $2, $3::date, $4::numeric, $5, $6, $7, $8) RETURNING id`,
    [`zqtv-${++seq}-${Math.random()}`, o.account ?? ACCT, o.date ?? '2099-04-02', o.amount, `${token} POS`, `${token} Goods`,
      o.category === undefined ? 'Travel' : o.category, o.hidden ?? false])).id;
}
const rawTrip = async (name: string, precision: string | null = 'month', start: string | null = '2099-04', end = start): Promise<number> =>
  (await one('INSERT INTO trips (name, precision, start_text, end_text) VALUES ($1, $2, $3, $4) RETURNING id', [`ZQTV ${name}`, precision, start, end])).id;
const line = async (tripId: number, estimate: string): Promise<number> =>
  (await one(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, 'hotel', 'ZQTV Line', $2::numeric) RETURNING id`, [tripId, estimate])).id;
const linkRaw = (tripId: number, lineId: number | null, transactionId: number) =>
  q('INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ($1, $2, $3)', [tripId, lineId, transactionId]);
const created = async (body: Record<string, unknown>): Promise<TripDetail> => detailOf(await api.create(body), 201);
const count = async (sql: string, values: unknown[] = []) => Number((await one(sql, values)).n);

/** Every `place_*` row as text: "no write to the old model" compares two of these. */
async function oldModelSnapshot(): Promise<string[]> {
  return (await q(`
    SELECT 'v' || row_to_json(v)::text AS r FROM place_visits v
    UNION ALL SELECT 'p' || row_to_json(p)::text FROM place_plans p
    UNION ALL SELECT 'm' || row_to_json(m)::text FROM place_plan_members m
    ORDER BY 1`)).rows.map((r) => r.r);
}
/** Every `trips`, `trip_places` and `trip_members` row as text. */
async function newModelSnapshot(): Promise<string[]> {
  return (await q(`
    SELECT 't' || row_to_json(t)::text AS r FROM trips t
    UNION ALL SELECT 'p' || row_to_json(p)::text FROM trip_places p
    UNION ALL SELECT 'm' || row_to_json(m)::text FROM trip_members m
    ORDER BY 1`)).rows.map((r) => r.r);
}

async function seedGift(rows: number[]): Promise<void> {
  const id = (await one(
    `INSERT INTO gifts (giver_user_id, recipient_user_id, merchant, window_start, window_end, reveal_date, state)
     VALUES ($1, $2, 'ZQTVGIFT', CURRENT_DATE - 10, CURRENT_DATE - 9, DATE '2099-12-31', 'matched') RETURNING id`,
    [two.userId, owner.userId])).id as number;
  for (const r of rows) {
    await q('INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied) VALUES ($1, $2, NULL, FALSE)', [r, id]);
  }
}

beforeAll(async () => {
  for (const m of ['log', 'info', 'warn', 'debug'] as const) vi.spyOn(console, m).mockImplementation(() => {});
  await resetAuth();
  owner = await bootstrapOwner();
  two = await enrolSecondUser(owner.token);
  readTok = { bearer: (await createPersonalToken({ label: 'zqtv read', scope: 'read', userId: owner.userId })).token };
  thisYear = Number((await one(`SELECT EXTRACT(YEAR FROM CURRENT_DATE)::int AS y`)).y);
}, 60_000);
beforeEach(clearWorld);
afterAll(async () => {
  await clearWorld();
  await q(`DELETE FROM accounts WHERE id LIKE 'zqtv%'`);
  await q(`DELETE FROM household_members WHERE display_name LIKE 'ZQTV %'`);
  await resetAuth();
  vi.restoreAllMocks();
});

const NEW_KEYS = ['went', 'needsConfirm', 'places', 'memberIds'];

// ─── The cases ─────────────────────────────────────────────────────────────────────────────────

describe('TV1-I1 create undated', () => {
  it('a name and no period answers 201, past, "Date unknown", six null period fields and empty lists', async () => {
    const d = await created({ name: 'ZQTV Undated' });
    expect([d.precision, d.start, d.end, d.periodStart, d.periodEnd, d.spansTwoYears]).toEqual([null, null, null, null, null, null]);
    expect([d.periodLabel, d.tab, d.went, d.needsConfirm, d.places, d.memberIds]).toEqual([TRIP_UNDATED_LABEL, 'past', false, false, [], []]);
    expect(detailOf(await api.detail(d.id))).toEqual(d);
  });

  it('explicit null precision, start and end are the same undated item', async () => {
    const d = await created({ name: 'ZQTV Nulls', precision: null, start: null, end: null });
    expect([d.precision, d.periodLabel, d.tab]).toEqual([null, TRIP_UNDATED_LABEL, 'past']);
  });

  it('a half-set period on create is 400 and nothing is stored', async () => {
    const before = await count(`SELECT COUNT(*) AS n FROM trips WHERE name LIKE 'ZQTV%'`);
    refused(await api.create({ name: 'ZQTV Half', precision: 'day', start: '2099-01-01' }));
    refused(await api.create({ name: 'ZQTV Half', start: '2099-01-01', end: '2099-01-01' }));
    expect(await count(`SELECT COUNT(*) AS n FROM trips WHERE name LIKE 'ZQTV%'`)).toBe(before);
  });

  it('it is in ?tab=past after every dated past item, even one with a later id, and absent from ?tab=upcoming', async () => {
    const u = (await created({ name: 'ZQTV Undated A' })).id;
    const datedLater = await rawTrip('Dated 2001', 'year', '2001');
    const datedOlder = await rawTrip('Dated 2001-03', 'month', '2001-03');
    const u2 = (await created({ name: 'ZQTV Undated B' })).id;
    const past = listOf(await api.list('past')).filter((t) => t.name.startsWith('ZQTV')).map((t) => t.id);
    expect(past).toEqual([datedLater, datedOlder, u2, u]);
    expect(listOf(await api.list('upcoming')).map((t) => t.id)).not.toContain(u);
  });

  it('it is not in the roll-up of the current year or of 2099, although it has a budget and a line', async () => {
    const [nowBefore, farBefore] = [await rollupOf(thisYear), await rollupOf(2099)];
    const d = await created({ name: 'ZQTV Budgeted', budget: '40' });
    detailOf(await api.addLine(d.id, { kind: 'hotel', label: 'ZQTV Hotel', estimate: '25' }), 201);
    expect(await rollupOf(thisYear)).toEqual(nowBefore);
    expect(await rollupOf(2099)).toEqual(farBefore);
  });
});

describe('TV1-I2 a dated item stays dated', () => {
  it('a dated trip with no places, no members and went false answers its pre-TV1a fields plus the four new keys, empty', async () => {
    const t = await rawTrip('Dated', 'day', '2099-04-12', '2099-04-18');
    const d = detailOf(await api.detail(t));
    const old = Object.fromEntries(Object.entries(d).filter(([k]) => !NEW_KEYS.includes(k)));
    expect(old).toEqual({
      id: t, name: 'ZQTV Dated', note: null, precision: 'day', start: '2099-04-12', end: '2099-04-18',
      periodStart: '2099-04-12', periodEnd: '2099-04-18', periodLabel: 'Apr 12 – Apr 18, 2099', spansTwoYears: false, tab: 'upcoming',
      estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null,
      lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
    });
    expect([d.went, d.needsConfirm, d.places, d.memberIds]).toEqual([false, false, [], []]);
  });

  it('the list row of the same trip has the summary keys plus the same four, empty', async () => {
    const t = await rawTrip('Listed', 'month', '2099-04');
    const row = listOf(await api.list('upcoming')).find((x) => x.id === t)!;
    expect(Object.keys(row).sort()).toEqual(['actual', 'budget', 'budgetDifference', 'chargeCount', 'difference', 'end', 'estimate', 'id', 'lineCount', 'name', 'note',
      'periodEnd', 'periodLabel', 'periodStart', 'precision', 'spansTwoYears', 'start', 'tab', ...NEW_KEYS].sort());
    expect([row.went, row.needsConfirm, row.places, row.memberIds]).toEqual([false, false, [], []]);
  });
});

describe('TV1-I3 adding and removing a date', () => {
  it('a day period moves an undated item to Upcoming and into its start year\'s roll-up; nulls reverse both', async () => {
    const d = await created({ name: 'ZQTV Dateless', budget: '30' });
    const before = await rollupOf(2098);
    const dated = detailOf(await api.patch(d.id, { precision: 'day', start: '2098-05-01', end: '2098-05-03' }));
    expect([dated.tab, dated.periodLabel]).toEqual(['upcoming', 'May 1 – May 3, 2098']);
    expect((await rollupOf(2098)).tripCount).toBe(before.tripCount + 1);
    const back = detailOf(await api.patch(d.id, { precision: null, start: null, end: null }));
    expect([back.tab, back.periodLabel, back.precision]).toEqual(['past', TRIP_UNDATED_LABEL, null]);
    expect(await rollupOf(2098)).toEqual(before);
  });

  it('a past day period moves it to Past by its date', async () => {
    const d = await created({ name: 'ZQTV Dateless Past' });
    expect(detailOf(await api.patch(d.id, { precision: 'year', start: '1984', end: '1984' }))).toMatchObject({ tab: 'past', periodLabel: '1984' });
  });

  it('only start on an undated item is 400 and changes nothing; so is precision null with a start', async () => {
    const d = await created({ name: 'ZQTV Start Only' });
    refused(await api.patch(d.id, { start: '2099-01-01' }));
    refused(await api.patch(d.id, { end: '2099-01-01' }));
    refused(await api.patch(d.id, { precision: null, start: '2099-01-01', end: null }));
    expect(detailOf(await api.detail(d.id))).toEqual(d);
  });
});

describe('TV1-I4 places and members', () => {
  it('a create with two places and two members lists them in the fixed order, and GET reads the same', async () => {
    const d = await created({
      name: 'ZQTV Places', places: [{ kind: 'park', code: 'yell' }, { kind: 'country', code: 'JP', name: ' Kyoto ' }],
      memberIds: [bob, ann],
    });
    expect(d.places).toEqual([{ kind: 'country', code: 'JP', name: 'Kyoto' }, { kind: 'park', code: 'yell' }]);
    expect(d.memberIds).toEqual([ann, bob].sort((a, b) => a - b));
    expect(detailOf(await api.detail(d.id))).toEqual(d);
  });

  it('a PATCH replaces both lists wholesale', async () => {
    const d = await created({ name: 'ZQTV Replace', places: [{ kind: 'country', code: 'FR' }], memberIds: [ann] });
    const p = detailOf(await api.patch(d.id, { places: [{ kind: 'state', code: 'TX' }], memberIds: [cy] }));
    expect([p.places, p.memberIds]).toEqual([[{ kind: 'state', code: 'TX' }], [cy]]);
  });

  it('an absent key leaves the list unchanged, an empty array clears it', async () => {
    const d = await created({ name: 'ZQTV Keep', places: [{ kind: 'country', code: 'FR' }], memberIds: [ann, bob] });
    const renamed = detailOf(await api.patch(d.id, { name: 'ZQTV Kept' }));
    expect([renamed.places, renamed.memberIds]).toEqual([d.places, d.memberIds]);
    const cleared = detailOf(await api.patch(d.id, { places: [] }));
    expect([cleared.places, cleared.memberIds]).toEqual([[], d.memberIds]);
    expect(detailOf(await api.patch(d.id, { memberIds: [] })).memberIds).toEqual([]);
  });

  it('refusals of places are 400 with nothing stored: duplicate, typed name on a park, orphan, lower-case country, upper-case park', async () => {
    const before = await count(`SELECT COUNT(*) AS n FROM trips WHERE name LIKE 'ZQTV%'`);
    for (const places of [
      [{ kind: 'country', code: 'IT' }, { kind: 'country', code: 'IT' }],
      [{ kind: 'country', code: 'JP', name: 'Kyoto' }, { kind: 'country', code: 'JP', name: 'kyoto' }],
      [{ kind: 'park', code: 'yell', name: 'Old Faithful' }],
      [{ kind: 'country', code: 'ZZ' }],
      [{ kind: 'country', code: 'jp' }],
      [{ kind: 'park', code: 'YELL' }],
    ]) {
      const r = await api.create({ name: 'ZQTV Refused', places });
      refused(r);
      expect(r.text).not.toContain('Old Faithful');
    }
    expect(await count(`SELECT COUNT(*) AS n FROM trips WHERE name LIKE 'ZQTV%'`)).toBe(before);
  });

  it('an unknown member id is 400 on create (no trip left behind) and on patch (lists unchanged)', async () => {
    const missing = (await one('SELECT COALESCE(MAX(id), 0) + 1000 AS id FROM household_members')).id as number;
    const before = await count(`SELECT COUNT(*) AS n FROM trips WHERE name LIKE 'ZQTV%'`);
    refused(await api.create({ name: 'ZQTV Ghost', memberIds: [ann, missing], places: [{ kind: 'country', code: 'FR' }] }));
    expect(await count(`SELECT COUNT(*) AS n FROM trips WHERE name LIKE 'ZQTV%'`)).toBe(before);
    expect(await count(`SELECT COUNT(*) AS n FROM trip_places p JOIN trips t ON t.id = p.trip_id WHERE t.name = 'ZQTV Ghost'`)).toBe(0);
    const d = await created({ name: 'ZQTV Real', memberIds: [ann], places: [{ kind: 'country', code: 'FR' }] });
    refused(await api.patch(d.id, { memberIds: [missing], places: [{ kind: 'state', code: 'TX' }], name: 'ZQTV Renamed' }));
    expect(detailOf(await api.detail(d.id))).toEqual(d);
  });

  it('51 members, duplicate members and a non-positive id are refused', async () => {
    refused(await api.create({ name: 'ZQTV Crowd', memberIds: Array.from({ length: 51 }, (_, i) => i + 1) }));
    refused(await api.create({ name: 'ZQTV Twice', memberIds: [ann, ann] }));
    refused(await api.create({ name: 'ZQTV Zero', memberIds: [0] }));
  });

  it('the same item read by both people has identical places, members, flags and period', async () => {
    const d = await created({ name: 'ZQTV Shared', places: [{ kind: 'country', code: 'FR' }], memberIds: [cy], went: true, precision: 'day', start: '2099-02-02', end: '2099-02-02' });
    const pick = (x: TripDetail) => [x.places, x.memberIds, x.went, x.needsConfirm, x.periodStart, x.periodEnd, x.tab];
    expect(pick(detailOf(await api.detail(d.id, two)))).toEqual(pick(detailOf(await api.detail(d.id, owner))));
  });

  it('a stored orphan is invisible on the item and the map, and a PATCH of places removes it', async () => {
    const d = await created({ name: 'ZQTV Orphan', places: [{ kind: 'country', code: 'FR' }], memberIds: [ann] });
    await q(`INSERT INTO trip_places (trip_id, place_kind, place_code) VALUES ($1, 'country', 'ZZ')`, [d.id]);
    expect(detailOf(await api.detail(d.id)).places).toEqual([{ kind: 'country', code: 'FR' }]);
    expect(mapOf(await api.map()).facts.filter((f) => f.code === 'ZZ')).toEqual([]);
    detailOf(await api.patch(d.id, { places: [{ kind: 'country', code: 'FR' }] }));
    expect(await count('SELECT COUNT(*) AS n FROM trip_places WHERE trip_id = $1', [d.id])).toBe(1);
  });
});

describe('TV1-I5 the same code in two kinds', () => {
  it('country DE and state DE are two places, labelled Germany and Delaware', async () => {
    const d = await created({ name: 'ZQTV DE', places: [{ kind: 'state', code: 'DE' }, { kind: 'country', code: 'DE' }] });
    expect(d.places).toEqual([{ kind: 'country', code: 'DE' }, { kind: 'state', code: 'DE' }]);
    expect(d.places.map(travelPlaceLabel)).toEqual(['Germany', 'Delaware']);
  });

  it('a duplicate of either is refused', async () => {
    refused(await api.create({ name: 'ZQTV DE2', places: [{ kind: 'state', code: 'DE' }, { kind: 'country', code: 'DE' }, { kind: 'state', code: 'DE' }] }));
    refused(await api.create({ name: 'ZQTV DE3', places: [{ kind: 'country', code: 'DE' }, { kind: 'state', code: 'DE' }, { kind: 'country', code: 'DE' }] }));
  });
});

describe('TV1-I6 delete', () => {
  it('deleting an item removes its places, members, lines, charges and dismissals and no other item\'s rows', async () => {
    const gone = await created({ name: 'ZQTV Gone', places: [{ kind: 'country', code: 'FR' }], memberIds: [ann] });
    const kept = await created({ name: 'ZQTV Kept', places: [{ kind: 'country', code: 'FR' }], memberIds: [ann] });
    const l = await line(gone.id, '10');
    const charged = await txn({ amount: '5' });
    const dismissed = await txn({ amount: '6' });
    await linkRaw(gone.id, l, charged);
    await q('INSERT INTO trip_dismissals (trip_id, transaction_id) VALUES ($1, $2)', [gone.id, dismissed]);
    const keptBefore = (await newModelSnapshot()).filter((r) => r.includes(`"trip_id":${kept.id},`) || r.includes(`"id":${kept.id},`));
    expect((await api.remove(gone.id)).status).toBe(200);
    for (const table of ['trip_places', 'trip_members', 'trip_lines', 'trip_charges', 'trip_dismissals']) {
      expect(await count(`SELECT COUNT(*) AS n FROM ${table} WHERE trip_id = $1`, [gone.id]), table).toBe(0);
    }
    expect((await newModelSnapshot()).filter((r) => r.includes(`"trip_id":${kept.id},`) || r.includes(`"id":${kept.id},`))).toEqual(keptBefore);
    expect(await count('SELECT COUNT(*) AS n FROM transactions WHERE id = ANY($1)', [[charged, dismissed]])).toBe(2);
  });

  it('deleting a household member removes only that membership; the item survives', async () => {
    const d = await created({ name: 'ZQTV Member Gone', memberIds: [ann, bob] });
    await q('DELETE FROM household_members WHERE id = $1', [bob]);
    expect(detailOf(await api.detail(d.id)).memberIds).toEqual([ann]);
  });
});

describe('TV1-I7 money untouched', () => {
  it('estimate, actual, difference, budget, budgetDifference and chargeCount are identical before and after places, members and went', async () => {
    const t = await rawTrip('Money', 'day', '2099-03-01', '2099-03-04');
    await q(`UPDATE trips SET budget = 90 WHERE id = $1`, [t]);
    const l = await line(t, '60');
    await linkRaw(t, l, await txn({ amount: '25' }));
    await linkRaw(t, null, await txn({ amount: '-5' }));
    const money = (d: TripDetail) => [d.estimate, d.actual, d.difference, d.budget, d.budgetDifference, d.chargeCount, d.lines, d.unplaced];
    const before = money(detailOf(await api.detail(t)));
    expect(before.slice(0, 6)).toEqual(['60.00', '20.00', '40.00', '90.00', '70.00', 2]);
    const after = detailOf(await api.patch(t, { places: [{ kind: 'country', code: 'FR' }, { kind: 'state', code: 'TX' }, { kind: 'park', code: 'yell' }], memberIds: [ann, bob, cy], went: true }));
    expect(money(after)).toEqual(before);
    const row = listOf(await api.list('past')).find((x) => x.id === t)!;
    expect([row.estimate, row.actual, row.chargeCount, row.lineCount]).toEqual(['60.00', '20.00', 2, 1]);
  });

  it('an item with three places and three members counts once in the roll-up', async () => {
    const before = await rollupOf(2097);
    await created({ name: 'ZQTV Once', precision: 'year', start: '2097', end: '2097', budget: '15',
      places: [{ kind: 'country', code: 'FR' }, { kind: 'country', code: 'IT' }, { kind: 'country', code: 'ES' }], memberIds: [ann, bob, cy] });
    const after = await rollupOf(2097);
    expect(after.tripCount).toBe(before.tripCount + 1);
  });

  it('a gift-masked, hidden, transfer or untracked-account charge is in no figure of an undated item; an eligible one is', async () => {
    const d = await created({ name: 'ZQTV Eligibility' });
    const plain = await txn({ amount: '7' });
    const gift = await txn({ amount: '11', token: 'ZQTVGIFT' });
    const hidden = await txn({ amount: '13', hidden: true });
    const transfer = await txn({ amount: '17' });
    const group = (await one('INSERT INTO transfer_groups DEFAULT VALUES RETURNING id')).id;
    ownTransferGroups.push(group);
    await q('UPDATE transactions SET transfer_group_id = $1 WHERE id = $2', [group, transfer]);
    const untracked = await txn({ amount: '19', account: UNTRACKED });
    for (const id of [plain, gift, hidden, transfer, untracked]) await linkRaw(d.id, null, id);
    await seedGift([gift]);
    const masked = await api.detail(d.id, owner);
    expect(detailOf(masked)).toMatchObject({ actual: '7.00', chargeCount: 1, unplaced: { actual: '7.00', chargeCount: 1 } });
    expect(masked.text).not.toContain('ZQTVGIFT');
    expect(detailOf(await api.detail(d.id, two))).toMatchObject({ actual: '18.00', chargeCount: 2 });
  });
});

describe('TV1-I8 suggestions and linking for an undated item', () => {
  it('suggestions answer 200 with a null window, total 0 and both lists empty, though a Travel charge is waiting', async () => {
    const d = await created({ name: 'ZQTV No Window' });
    await txn({ amount: '9', date: '2001-06-01' });
    const r = await api.suggestions(d.id);
    expect(r.status, r.text).toBe(200);
    expect(apiSuccessResponseSchema(TripSuggestionsResponseSchema).parse(r.body).data)
      .toEqual({ windowFrom: null, windowTo: null, total: 0, suggestions: [], dismissed: [] });
  });

  it('a dated item keeps its window', async () => {
    const t = await rawTrip('Window', 'month', '2099-04');
    const s = apiSuccessResponseSchema(TripSuggestionsResponseSchema).parse((await api.suggestions(t)).body).data;
    expect([s.windowFrom, s.windowTo]).toEqual(['2098-04-01', '2099-05-07']);
  });

  it('candidates list Travel charges, and PUT /transactions/[id]/trip links one to the undated item and DELETE unlinks it', async () => {
    const d = await created({ name: 'ZQTV Linkable' });
    const row = await txn({ amount: '8' });
    const cands = (await api.candidates(d.id)).body.data as { candidates: { transactionId: number }[] };
    expect(cands.candidates.map((c) => c.transactionId)).toContain(row);
    const put = await api.putLink(row, { tripId: d.id, lineId: null });
    expect(put.status, put.text).toBe(200);
    expect(detailOf(await api.detail(d.id))).toMatchObject({ actual: '8.00', chargeCount: 1 });
    expect((await api.deleteLink(row)).status).toBe(200);
    expect(detailOf(await api.detail(d.id))).toMatchObject({ actual: '0.00', chargeCount: 0 });
  });
});

describe('TV1-I9 picker and badge', () => {
  it('the picker lists an undated item, on Past, labelled "Date unknown", after the dated past items', async () => {
    const dated = await rawTrip('Picker Past', 'year', '2001');
    const d = await created({ name: 'ZQTV Picker Undated' });
    const up = await rawTrip('Picker Up', 'month', '2099-04');
    const row = await txn({ amount: '3' });
    const options = apiSuccessResponseSchema(TripLinkReadResponseSchema).parse((await api.readLink(row)).body).data.options;
    const mine = options.filter((o) => o.name.startsWith('ZQTV'));
    expect(mine.map((o) => o.id)).toEqual([up, dated, d.id]);
    expect(mine[2]).toMatchObject({ tab: 'past', periodLabel: TRIP_UNDATED_LABEL });
  });

  // Amendment A2, B5: the picker is capped (200) AFTER ordering, and the real ledger converts to hundreds of undated
  // visit items. Undated items are ordered after every dated one, so they can fill only the tail of the list and never
  // push a dated trip off it. A dated PAST trip is the case at risk (Past is listed after Upcoming), so it is the one here.
  it('with 250 undated items, one dated past trip and one dated upcoming trip are both still in the capped options', async () => {
    await q(`INSERT INTO trips (name) SELECT 'ZQTV Undated ' || g FROM generate_series(1, 250) g`);
    const datedPast = await rawTrip('Cap Past', 'year', '2001');
    const datedUp = await rawTrip('Cap Up', 'month', '2099-04');
    const row = await txn({ amount: '3' });
    const options = apiSuccessResponseSchema(TripLinkReadResponseSchema).parse((await api.readLink(row)).body).data.options;
    expect(options.length).toBeLessThanOrEqual(200);
    const ids = options.map((o) => o.id);
    expect(ids).toContain(datedPast);
    expect(ids).toContain(datedUp);
    const firstUndated = options.findIndex((o) => o.periodLabel === TRIP_UNDATED_LABEL);
    expect(options.slice(firstUndated).every((o) => o.periodLabel === TRIP_UNDATED_LABEL)).toBe(true);
  });

  it('the badge SQL gives a linked row its undated item, and the letter is the name\'s first', async () => {
    const d = await created({ name: 'ZQTV Badge' });
    const row = await txn({ amount: '4' });
    await linkRaw(d.id, null, row);
    const r = await one(`SELECT ${tripBadgeSql('t')} AS trip FROM ${visibleTransactions(owner.userId)} t WHERE t.id = $1`, [row]);
    expect(r.trip).toEqual({ id: d.id, name: 'ZQTV Badge' });
    expect(tripInitial(r.trip.name)).toBe('Z');
  });
});

describe('TV1-I10 auth', () => {
  it('no credential is 401 on every method and on the map', async () => {
    const d = await created({ name: 'ZQTV Auth' });
    for (const r of [await api.list('past', null), await api.create({ name: 'ZQTV X' }, null), await api.patch(d.id, { name: 'ZQTV Y' }, null),
      await api.remove(d.id, null), await api.detail(d.id, null), await api.map(null)]) {
      expect(r.status, r.text).toBe(401);
    }
  });

  it('a read-scope token is 403 INSUFFICIENT_SCOPE on create, patch and delete, with nothing changed', async () => {
    const d = await created({ name: 'ZQTV Read Only', memberIds: [ann] });
    const before = await newModelSnapshot();
    for (const r of [await api.create({ name: 'ZQTV Z', memberIds: [ann] }, readTok), await api.patch(d.id, { went: true, memberIds: [] }, readTok),
      await api.remove(d.id, readTok)]) {
      expect([r.status, r.body.error?.code], r.text).toEqual([403, 'INSUFFICIENT_SCOPE']);
    }
    expect(await newModelSnapshot()).toEqual(before);
  });

  it('a read-scope token may GET the list, the detail and the map', async () => {
    const d = await created({ name: 'ZQTV Readable' });
    expect((await api.list('past', readTok)).status).toBe(200);
    expect(detailOf(await api.detail(d.id, readTok)).id).toBe(d.id);
    mapOf(await api.map(readTok));
  });
});

describe('TV1-I11 went', () => {
  it('went on a future item makes it past and its places visited, not planned; went false restores planned', async () => {
    const d = await created({ name: 'ZQTV Went', precision: 'day', start: '2099-09-01', end: '2099-09-02', places: [{ kind: 'country', code: 'PT' }], memberIds: [ann] });
    const facts = async () => mapOf(await api.map()).facts.filter((f) => f.memberId === ann && f.code === 'PT').map((f) => f.status);
    expect([d.tab, await facts()]).toEqual(['upcoming', ['planned']]);
    const went = detailOf(await api.patch(d.id, { went: true }));
    expect([went.tab, went.went, await facts()]).toEqual(['past', true, ['visited']]);
    const back = detailOf(await api.patch(d.id, { went: false }));
    expect([back.tab, await facts()]).toEqual(['upcoming', ['planned']]);
  });

  it('a went item created that way is listed on Past', async () => {
    const d = await created({ name: 'ZQTV Went Create', went: true, precision: 'month', start: '2099-10', end: '2099-10' });
    expect(listOf(await api.list('past')).map((t) => t.id)).toContain(d.id);
  });
});

describe('TV1-I11b "Did you go?"', () => {
  async function pending(): Promise<number> {
    const t = await rawTrip('Pending', 'day', '2001-03-01', '2001-03-01');
    await q('UPDATE trips SET needs_confirm = TRUE WHERE id = $1', [t]);
    await q(`INSERT INTO trip_places (trip_id, place_kind, place_code) VALUES ($1, 'country', 'DE')`, [t]);
    await q('INSERT INTO trip_members (trip_id, member_id) VALUES ($1, $2)', [t, bob]);
    return t;
  }

  it('a pending item with a past date is upcoming, and its place is planned, never visited', async () => {
    const t = await pending();
    const d = detailOf(await api.detail(t));
    expect([d.tab, d.needsConfirm, d.went]).toEqual(['upcoming', true, false]);
    expect(mapOf(await api.map()).facts.filter((f) => f.memberId === bob && f.code === 'DE').map((f) => f.status)).toEqual(['planned']);
  });

  it('needsConfirm: true is refused on patch and on create', async () => {
    const t = await pending();
    refused(await api.patch(t, { needsConfirm: true }));
    refused(await api.create({ name: 'ZQTV Ask', needsConfirm: true }));
    expect(detailOf(await api.detail(t)).needsConfirm).toBe(true);
  });

  it('went: true is "Yes": went set, the question cleared, the item past and its place visited', async () => {
    const t = await pending();
    const d = detailOf(await api.patch(t, { went: true }));
    expect([d.went, d.needsConfirm, d.tab]).toEqual([true, false, 'past']);
    expect(mapOf(await api.map()).facts.filter((f) => f.memberId === bob && f.code === 'DE').map((f) => f.status)).toEqual(['visited']);
  });

  it('needsConfirm: false alone clears the question; the ended item is then past by its date', async () => {
    const t = await pending();
    const d = detailOf(await api.patch(t, { needsConfirm: false }));
    expect([d.needsConfirm, d.went, d.tab]).toEqual([false, false, 'past']);
  });

  it('removing the date of a pending item is refused (it would turn visited by accident) and changes nothing', async () => {
    const t = await pending();
    const before = detailOf(await api.detail(t));
    refused(await api.patch(t, { precision: null, start: null, end: null }));
    expect(detailOf(await api.detail(t))).toEqual(before);
    const answered = detailOf(await api.patch(t, { precision: null, start: null, end: null, went: true }));
    expect([answered.precision, answered.needsConfirm, answered.tab]).toEqual([null, false, 'past']);
  });
});

describe('TV1-I12 the old model is independent until TV1b', () => {
  it('a write through the old plan and visit routes changes no trips, trip_places or trip_members row', async () => {
    await created({ name: 'ZQTV Bystander', places: [{ kind: 'country', code: 'FR' }], memberIds: [ann] });
    const day = (await one(`SELECT (CURRENT_DATE + 30)::text AS d`)).d as string;
    const before = await newModelSnapshot();
    const plan = await api.postPlan({ kind: 'country', code: 'IT', date: day, memberIds: [ann] });
    expect(plan.status, plan.text).toBe(201);
    const visit = await api.putVisit(bob, 'country', 'JP', { year: 2019 });
    expect(visit.status, visit.text).toBe(200);
    expect(await newModelSnapshot()).toEqual(before);
  });

  it('a write through the new fields changes no place_visits, place_plans or place_plan_members row', async () => {
    const before = await oldModelSnapshot();
    const d = await created({ name: 'ZQTV New Only', places: [{ kind: 'country', code: 'JP' }], memberIds: [bob] });
    detailOf(await api.patch(d.id, { went: true, places: [{ kind: 'country', code: 'IT' }], memberIds: [ann, bob] }));
    await api.remove(d.id);
    expect(await oldModelSnapshot()).toEqual(before);
  });

  // SPEC.md failure mode 5. The old plan form still reads `trips` through `placePlansStore.ts`, which TV1a may not edit.
  // With an undated item present it must keep working: the undated item is not offered, and a plan cannot be linked to
  // it (a 400 refusal, never a crash), while a dated upcoming trip is still offered and linkable.
  it('the old plan-to-trip link still works with an undated item present: the undated one is neither offered nor linkable', async () => {
    const undatedItem = (await created({ name: 'ZQTV Old Form Undated' })).id;
    const live = await rawTrip('Old Form Live', 'month', '2099-04');
    const options = await loadTripOptions();
    expect(options.map((o) => o.id)).toContain(live);
    expect(options.map((o) => o.id)).not.toContain(undatedItem);
    const day = (await one(`SELECT (CURRENT_DATE + 30)::text AS d`)).d as string;
    const plan = await api.postPlan({ kind: 'country', code: 'IT', date: day, memberIds: [ann] });
    const planId = (plan.body.data as { plan: { id: number } }).plan.id;
    expect((await api.planTrip(planId, { tripId: live })).status).toBe(200);
    refused(await api.planTrip(planId, { tripId: undatedItem }));
  });

  // Amendment A2, B4: the trip page's Places section reads `loadTripPlaces`; for an undated item it must answer, not
  // throw, and offer nothing to add (a link to it is refused as ended).
  it('loadTripPlaces of an undated item answers with nothing available, and the create form refuses it as ended', async () => {
    const undatedItem = (await created({ name: 'ZQTV Places Undated' })).id;
    const day = (await one(`SELECT (CURRENT_DATE + 30)::text AS d`)).d as string;
    await api.postPlan({ kind: 'country', code: 'IT', date: day, memberIds: [ann] });
    const places = await loadTripPlaces(undatedItem);
    expect(places?.available).toEqual([]);
    expect(places?.linked).toEqual([]);
    refused(await api.postPlan({ kind: 'country', code: 'FR', date: day, memberIds: [ann], tripId: undatedItem }));
  });
});
