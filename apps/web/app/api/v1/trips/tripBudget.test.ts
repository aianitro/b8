// TR1c — a trip's own budget through the real handlers, store and Postgres (T1C-I1 to I10): create
// and PATCH with the three states of the key (absent, null, text), the strict text rule, the exact
// budget difference beside unchanged plan figures, the year roll-up's per-trip contribution, gift
// masking reaching the budget difference, the column's own invariants, the list shape, auth, and the
// tab order. Style and helpers follow `trips.test.ts`.
//
// TIER 2, collected by `vitest.integration.config.mts`. The owner signs in through the real passkey
// path, a second and a third user through invitations, and a read-scope token is minted with
// `createPersonalToken`; handlers are called directly with a `NextRequest`. Every row is seeded raw.
//
// DATES ARE FIXED LITERALS: 2094 and 2095 for the roll-up (years no other suite uses), 2099 for
// Upcoming and 2001 for Past. The one exception is a gift's reveal date, relative to Postgres's
// calendar by definition.
//
// EVERYTHING IS FABRICATED: trips named `ZQ1C …`, the account `zq1c_acct`, merchant tokens `ZQ1CPLAIN`
// and `ZQ1CGIFT`, small figures, and no comma-grouped number or dollar sign before a digit; the one
// comma-grouped string a refusal needs is built at run time (acceptance #23).
//
// CLEANUP IS OF THIS SUITE'S OWN ROWS, in foreign-key order; a Travel budget category a case seeds is
// removed by id.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { createTestAuthenticator } from '@/lib/webauthnTestFixtures';
import { sumMoney } from '@/lib/domain/trips';
import {
  TripDetailSchema, TripListResponseSchema, TripRollupResponseSchema, type TripDetail, type TripRollupResponse, type TripSummary,
} from '@b8/contracts/trips';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import {
  bearer, bootstrapOwner, cookie, enrolSecondUser, invitationHeader, invite, ORIGIN, register, resetAuth,
  sessionTokenFrom, userIdOf, type EnrolledUser,
} from '../auth/secondUserTestKit';
import * as tripsRoute from './route';
import * as tripRoute from './[id]/route';
import * as linesRoute from './[id]/lines/route';
import * as lineRoute from './[id]/lines/[lineId]/route';
import * as rollupRoute from './rollup/route';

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
let three: EnrolledUser;
let readTok: { bearer: string };

const api = {
  list: (tab: string, who: Who = owner) => call(tripsRoute.GET, 'GET', `/api/v1/trips?tab=${tab}`, who),
  create: (body: unknown, who: Who = owner) => call(tripsRoute.POST, 'POST', '/api/v1/trips', who, {}, body),
  detail: (id: number, who: Who = owner) => call(tripRoute.GET, 'GET', `/api/v1/trips/${id}`, who, { id: String(id) }),
  patch: (id: number, body: unknown, who: Who = owner) => call(tripRoute.PATCH, 'PATCH', `/api/v1/trips/${id}`, who, { id: String(id) }, body),
  remove: (id: number, who: Who = owner) => call(tripRoute.DELETE, 'DELETE', `/api/v1/trips/${id}`, who, { id: String(id) }),
  addLine: (id: number, body: unknown, who: Who = owner) => call(linesRoute.POST, 'POST', `/api/v1/trips/${id}/lines`, who, { id: String(id) }, body),
  patchLine: (id: number, lineId: number, body: unknown, who: Who = owner) =>
    call(lineRoute.PATCH, 'PATCH', `/api/v1/trips/${id}/lines/${lineId}`, who, { id: String(id), lineId: String(lineId) }, body),
  removeLine: (id: number, lineId: number, who: Who = owner) =>
    call(lineRoute.DELETE, 'DELETE', `/api/v1/trips/${id}/lines/${lineId}`, who, { id: String(id), lineId: String(lineId) }),
  rollup: (year: string, who: Who = owner) => call(rollupRoute.GET, 'GET', `/api/v1/trips/rollup?year=${year}`, who),
};

const detailOf = (a: Answer, status = 200): TripDetail => {
  expect(a.status, a.text).toBe(status);
  return apiSuccessResponseSchema(TripDetailSchema).parse(a.body).data;
};
const listOf = (a: Answer): TripSummary[] => {
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TripListResponseSchema).parse(a.body).data.trips;
};
const listed = async (id: number, tab = 'upcoming', who: Who = owner): Promise<TripSummary | undefined> =>
  listOf(await api.list(tab, who)).find((t) => t.id === id);
const rollOf = (a: Answer): TripRollupResponse => {
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TripRollupResponseSchema).parse(a.body).data;
};

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const ACCT = 'zq1c_acct';
const ZQ_TXNS = `SELECT id FROM transactions WHERE account_id LIKE 'zq1c%'`;
const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
let seq = 0;
const ownBudgetRows: number[] = [];
/** A thousands-separated amount, built here so no such figure is written into this file. */
const GROUPED = ['1', '200'].join(',');
/** Every budget text the contract must refuse, each alone on an otherwise valid body. */
const BAD_BUDGETS: unknown[] = ['', ' 5', '5 ', '+5', '-1', '-0', '1e3', GROUPED, '1.005', '12345678901', 5, false];

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (${ZQ_TXNS})`);
  await q(`DELETE FROM trips WHERE name LIKE 'ZQ1C%'`);
  await q(`DELETE FROM gift_transactions WHERE transaction_id IN (${ZQ_TXNS})`);
  await q(`DELETE FROM gifts WHERE merchant LIKE 'ZQ1C%'`);
  await q(`DELETE FROM transactions WHERE account_id LIKE 'zq1c%'`);
  if (ownBudgetRows.length) await q('DELETE FROM budget_categories WHERE id = ANY($1)', [ownBudgetRows.splice(0)]);
  await q(`DELETE FROM accounts WHERE id LIKE 'zq1c%'`);
  await q(`INSERT INTO accounts (id, name, type, mask, access_token, track_transactions) VALUES
             ($1, 'ZQ1C Card', 'credit', 'QMSK', 'zq1c-secret-access-token', TRUE)`, [ACCT]);
}

/** A ledger row, seeded raw. Its text fields carry `token`, its raw Plaid object a canary. */
async function txn(amount: string, token = 'ZQ1CPLAIN'): Promise<number> {
  return (await one(
    `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category, plaid_raw)
     VALUES ($1, $2, DATE '2099-04-02', $3::numeric, $4, $5, 'Travel', $6::jsonb) RETURNING id`,
    [`zq1c-${++seq}-${Math.random()}`, ACCT, amount, `${token} POS`, `${token} Goods`, JSON.stringify({ zq: 'ZQ1CRAWCANARY' })])).id;
}
const trip = async (name: string, o: { precision?: string; start?: string; end?: string; budget?: string | null } = {}): Promise<number> => {
  const start = o.start ?? '2099-04';
  return (await one('INSERT INTO trips (name, precision, start_text, end_text, budget) VALUES ($1, $2, $3, $4, $5::numeric) RETURNING id',
    [`ZQ1C ${name}`, o.precision ?? 'month', start, o.end ?? start, o.budget ?? null])).id;
};
const line = async (tripId: number, estimate: string, label = 'ZQ1C line'): Promise<number> =>
  (await one(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, 'hotel', $2, $3::numeric) RETURNING id`, [tripId, label, estimate])).id;
const linkRaw = (tripId: number, lineId: number | null, transactionId: number) =>
  q('INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ($1, $2, $3)', [tripId, lineId, transactionId]);
/** The stored budget as Postgres prints it, or null. */
const storedBudget = async (id: number): Promise<string | null> => (await one('SELECT budget::text AS b FROM trips WHERE id = $1', [id])).b;
const rowOf = async (id: number): Promise<string> => (await one('SELECT row_to_json(t)::text AS r FROM trips t WHERE id = $1', [id])).r;
const tripsByName = async (name: string): Promise<number> => Number((await one('SELECT COUNT(*)::int AS n FROM trips WHERE name = $1', [name])).n);

/** This suite's ledger rows and every budget category, as text: "no write" compares two of these. */
async function ledgerSnapshot(): Promise<{ transactions: string[]; budget: string[] }> {
  return {
    transactions: (await q(`SELECT row_to_json(x)::text AS r FROM transactions x WHERE account_id LIKE 'zq1c%' ORDER BY id`)).rows.map((r) => r.r),
    budget: (await q('SELECT row_to_json(x)::text AS r FROM budget_categories x ORDER BY id')).rows.map((r) => r.r),
  };
}
/** Every trip row in the database, as text (a refused write must leave the whole table alone). */
async function tripsTable(): Promise<string[]> {
  return (await q('SELECT row_to_json(t)::text AS r FROM trips t ORDER BY id')).rows.map((r) => r.r);
}

async function enrolThird(ownerToken: string): Promise<EnrolledUser> {
  const code = await invite(ownerToken, 'Test User Three');
  const authenticator = createTestAuthenticator();
  const response = await register(authenticator, invitationHeader(code));
  if (response.status !== 200) throw new Error(`third enrolment refused: ${response.status}`);
  const token = sessionTokenFrom(response) as string;
  const userId = await userIdOf(token);
  if (userId === null) throw new Error('third session resolves to nobody');
  return { authenticator, token, userId };
}

/** A gift held by `two` for the owner, unrevealed until 2099, holding `rows`. */
async function seedGift(rows: number[]): Promise<number> {
  const id = (await one(
    `INSERT INTO gifts (giver_user_id, recipient_user_id, merchant, window_start, window_end, reveal_date, state)
     VALUES ($1, $2, 'ZQ1CGIFT', CURRENT_DATE - 10, CURRENT_DATE - 9, DATE '2099-12-31', 'matched') RETURNING id`,
    [two.userId, owner.userId])).id as number;
  for (const r of rows) {
    await q('INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied) VALUES ($1, $2, NULL, FALSE)', [r, id]);
  }
  return id;
}

beforeAll(async () => {
  for (const m of ['log', 'info', 'warn', 'debug'] as const) vi.spyOn(console, m).mockImplementation(() => {});
  // The roll-up case owns every Travel row while it runs (as TR1a's suite does).
  if ((await q(`SELECT id FROM budget_categories WHERE name = 'Travel'`)).rows.length > 0) {
    throw new Error('the scratch database already holds a Travel budget category; use a fresh one (T2)');
  }
  await resetAuth();
  owner = await bootstrapOwner();
  two = await enrolSecondUser(owner.token);
  three = await enrolThird(owner.token);
  readTok = { bearer: (await createPersonalToken({ label: 'zq1c read', scope: 'read', userId: owner.userId })).token };
}, 60_000);
beforeEach(clearWorld);
afterAll(async () => {
  await clearWorld();
  await q(`DELETE FROM accounts WHERE id LIKE 'zq1c%'`);
  await resetAuth();
  vi.restoreAllMocks();
});

// ─── The cases ─────────────────────────────────────────────────────────────────────────────────

describe('trip budget (TR1c)', () => {
  it('T1C-I1 (create): a typed budget is stored to two decimals; absent and null are no budget; zero is a budget; detail and list agree', async () => {
    const bodies: string[] = [];
    const base = { precision: 'month', start: '2099-04', end: '2099-04' };
    const make = async (name: string, extra: Record<string, unknown>) => {
      const r = await api.create({ name, ...base, ...extra });
      bodies.push(r.text);
      return detailOf(r, 201);
    };
    const typed = await make('ZQ1C I1 typed', { budget: '1200.5' });
    expect([typed.budget, typed.budgetDifference]).toEqual(['1200.50', '1200.50']);
    expect(await storedBudget(typed.id)).toBe('1200.50');
    const absent = await make('ZQ1C I1 absent', {});
    expect([absent.budget, absent.budgetDifference]).toEqual([null, null]);
    expect(await storedBudget(absent.id)).toBeNull();
    const explicit = await make('ZQ1C I1 null', { budget: null });
    expect([explicit.budget, explicit.budgetDifference]).toEqual([null, null]);
    expect(await storedBudget(explicit.id)).toBeNull();
    const zero = await make('ZQ1C I1 zero', { budget: '0' });
    expect([zero.budget, zero.budgetDifference]).toEqual(['0.00', '0.00']);
    expect((await one('SELECT budget IS NOT NULL AS set FROM trips WHERE id = $1', [zero.id])).set).toBe(true);
    const widest = await make('ZQ1C I1 widest', { budget: '9999999999.99' });
    expect(widest.budget).toBe('9999999999.99');
    // The plan figures of a new trip are untouched by its budget.
    expect([typed.estimate, typed.actual, typed.difference]).toEqual(['0.00', '0.00', '0.00']);
    // The same trip read by GET and by the list carries the identical pair.
    for (const d of [typed, absent, explicit, zero, widest]) {
      const read = await api.detail(d.id);
      bodies.push(read.text);
      const again = detailOf(read);
      const row = await listed(d.id);
      expect([again.budget, again.budgetDifference]).toEqual([d.budget, d.budgetDifference]);
      expect([row?.budget, row?.budgetDifference]).toEqual([d.budget, d.budgetDifference]);
    }
    bodies.push((await api.list('upcoming')).text);
    for (const b of bodies) {
      for (const secret of ['plaid_raw', 'ZQ1CRAWCANARY', 'zq1c-secret-access-token', 'access_token']) expect(b).not.toContain(secret);
    }
  });

  it('T1C-I2 (create refusals): every malformed budget is 400 INVALID_INPUT and stores nothing', async () => {
    for (const budget of BAD_BUDGETS) {
      const name = `ZQ1C I2 ${JSON.stringify(budget)}`.slice(0, 80);
      const r = await api.create({ name, precision: 'month', start: '2099-04', end: '2099-04', budget });
      expect([r.status, r.body.error?.code], JSON.stringify(budget)).toEqual([400, 'INVALID_INPUT']);
      expect(await tripsByName(name.trim())).toBe(0);
    }
    expect(Number((await one(`SELECT COUNT(*)::int AS n FROM trips WHERE name LIKE 'ZQ1C I2%'`)).n)).toBe(0);
  });

  it('T1C-I3 (patch): set, change, keep on a rename, clear with null, zero is not null, kept across a period change; refusals change nothing', async () => {
    const t = await trip('I3');
    const set = detailOf(await api.patch(t, { budget: '250' }));
    expect([set.budget, set.budgetDifference]).toEqual(['250.00', '250.00']);
    const changed = detailOf(await api.patch(t, { budget: '275.4' }));
    expect(changed.budget).toBe('275.40');
    expect(await storedBudget(t)).toBe('275.40');
    // A rename alone leaves the budget byte-identical (a write of the absent key as NULL fails here).
    const renamed = detailOf(await api.patch(t, { name: 'ZQ1C I3 renamed' }));
    expect([renamed.name, renamed.budget]).toEqual(['ZQ1C I3 renamed', '275.40']);
    expect(await storedBudget(t)).toBe('275.40');
    // `null` clears (a COALESCE that ignores null fails here).
    const cleared = detailOf(await api.patch(t, { budget: null }));
    expect([cleared.budget, cleared.budgetDifference]).toEqual([null, null]);
    expect(await storedBudget(t)).toBeNull();
    // `null` on a trip with no budget: 200, nothing about the budget changes.
    const again = await api.patch(t, { budget: null });
    expect(again.status, again.text).toBe(200);
    expect(await storedBudget(t)).toBeNull();
    const zero = detailOf(await api.patch(t, { budget: '0' }));
    expect([zero.budget, zero.budgetDifference]).toEqual(['0.00', '0.00']);
    expect(await storedBudget(t)).toBe('0.00');
    detailOf(await api.patch(t, { budget: '80.00' }));
    const moved = detailOf(await api.patch(t, { precision: 'day', start: '2099-05-01', end: '2099-05-03' }));
    expect([moved.periodLabel, moved.budget]).toEqual(['May 1 – May 3, 2099', '80.00']);
    // Every refused text, and an empty body, leave the row byte-identical.
    const was = await rowOf(t);
    for (const body of [...BAD_BUDGETS.map((budget) => ({ budget })), {}]) {
      const r = await api.patch(t, body);
      expect([r.status, r.body.error?.code], JSON.stringify(body)).toEqual([400, 'INVALID_INPUT']);
      expect(await rowOf(t)).toBe(was);
    }
    expect((await api.patch(2 ** 30, { budget: '5' })).status).toBe(404);
  });

  it('T1C-I4 (arithmetic): budget minus the viewer actual, exactly; estimate, actual, difference and lines never move; line edits never touch the budget', async () => {
    const t = await trip('I4', { budget: '500.00' });
    const first = await line(t, '300.00', 'ZQ1C first');
    await line(t, '100.00', 'ZQ1C second');
    await linkRaw(t, first, await txn('100.00'));
    await linkRaw(t, first, await txn('-40.00'));
    await linkRaw(t, null, await txn('75.25'));
    const d = detailOf(await api.detail(t));
    expect([d.estimate, d.actual, d.difference, d.budget, d.budgetDifference]).toEqual(['400.00', '135.25', '264.75', '500.00', '364.75']);
    expect(d.lines.find((l) => l.id === first)).toMatchObject({ estimate: '300.00', actual: '60.00', difference: '240.00', chargeCount: 2 });
    const row = await listed(t);
    expect(row).toMatchObject({ estimate: '400.00', actual: '135.25', difference: '264.75', budget: '500.00', budgetDifference: '364.75' });

    await q('UPDATE trips SET budget = 100.00 WHERE id = $1', [t]);
    const over = detailOf(await api.detail(t));
    expect(over.budgetDifference).toBe('-35.25');
    expect([over.estimate, over.actual, over.difference, over.lines, over.unplaced]).toEqual([d.estimate, d.actual, d.difference, d.lines, d.unplaced]);
    expect(await listed(t)).toMatchObject({ budget: '100.00', budgetDifference: '-35.25', estimate: '400.00', actual: '135.25', difference: '264.75' });

    const refund = await trip('I4 refund', { budget: '10.00' });
    await linkRaw(refund, null, await txn('-40.00'));
    expect(detailOf(await api.detail(refund)).budgetDifference).toBe('50.00');

    const zero = await trip('I4 zero', { budget: '0' });
    await linkRaw(zero, null, await txn('10.00'));
    expect(detailOf(await api.detail(zero)).budgetDifference).toBe('-10.00');

    const noLines = await trip('I4 no lines', { budget: '42.00' });
    await linkRaw(noLines, null, await txn('2.50'));
    const nl = detailOf(await api.detail(noLines));
    expect([nl.estimate, nl.actual, nl.difference, nl.budgetDifference]).toEqual(['0.00', '2.50', '-2.50', '39.50']);

    const none = await trip('I4 none');
    await line(none, '9.00');
    await linkRaw(none, null, await txn('30.00'));
    const nd = detailOf(await api.detail(none));
    expect([nd.budget, nd.budgetDifference, nd.estimate, nd.actual, nd.difference]).toEqual([null, null, '9.00', '30.00', '-21.00']);
    expect(await listed(none)).toMatchObject({ budget: null, budgetDifference: null });

    // Adding, changing and deleting a line leave the budget byte-identical.
    const before = await storedBudget(t);
    const added = detailOf(await api.addLine(t, { kind: 'other', label: 'ZQ1C added', estimate: '7' }), 201);
    expect(added.budget).toBe(before);
    expect(await storedBudget(t)).toBe(before);
    const newLine = added.lines[added.lines.length - 1].id;
    expect(detailOf(await api.patchLine(t, newLine, { estimate: '8' })).budget).toBe(before);
    expect(await storedBudget(t)).toBe(before);
    const removed = detailOf(await api.removeLine(t, newLine));
    expect([removed.budget, removed.estimate]).toEqual([before, '400.00']);
    expect(await storedBudget(t)).toBe(before);
  });

  it('T1C-I5 (roll-up, exact): each trip at its budget when set, else its lines, in its start year only; the Travel figure and the gap unchanged', async () => {
    const before94 = rollOf(await api.rollup('2094'));
    const before95 = rollOf(await api.rollup('2095'));
    const A = await trip('I5 A', { start: '2094-03', budget: '300.00' });
    await line(A, '100.00');
    await line(A, '50.00');
    const B = await trip('I5 B', { start: '2094-04' });
    await line(B, '20.00');
    await line(B, '0.10');
    const C = await trip('I5 C', { start: '2094-05', budget: '0' });
    await line(C, '40.00');
    await trip('I5 D', { precision: 'year', start: '2094', budget: '12.50' });
    await trip('I5 E', { precision: 'day', start: '2094-06-01', end: '2094-06-02' });
    const F = await trip('I5 F', { start: '2094-12', end: '2095-01', budget: '70.00' });
    await line(F, '5.00');
    const G = await trip('I5 G', { precision: 'year', start: '2095', budget: '10.00' });
    await line(G, '4.00');
    const H = await trip('I5 H', { start: '2095-02' });
    await line(H, '3.33');

    let snap = await ledgerSnapshot();
    const roll = async (y: string) => {
      const r = rollOf(await api.rollup(y));
      expect(await ledgerSnapshot()).toEqual(snap);
      return r;
    };
    const p94 = sumMoney([before94.planned, '402.60']);
    expect(await roll('2094')).toEqual({ year: 2094, planned: p94, tripCount: before94.tripCount + 6, budget: null, gap: null });
    expect(await roll('2095')).toEqual({ year: 2095, planned: sumMoney([before95.planned, '13.33']), tripCount: before95.tripCount + 2, budget: null, gap: null });

    detailOf(await api.patch(A, { budget: null }));
    const p94a = sumMoney([p94, '-150.00']);
    expect((await roll('2094')).planned).toBe(p94a);
    detailOf(await api.patch(B, { budget: '5.00' }));
    const p94b = sumMoney([p94a, '-15.10']);
    const afterB = await roll('2094');
    expect([afterB.planned, afterB.tripCount]).toEqual([p94b, before94.tripCount + 6]);

    // The Travel CATEGORY figure beside it: its gap is category budget minus the exact planned.
    const travel = (await one(`INSERT INTO budget_categories (name, annual_budget, landscape) VALUES ('Travel', 1000.00, 'operational') RETURNING id`)).id;
    ownBudgetRows.push(travel);
    snap = await ledgerSnapshot();
    expect(await roll('2094')).toEqual({ year: 2094, planned: p94b, tripCount: before94.tripCount + 6, budget: '1000.00', gap: sumMoney(['1000.00', `-${p94b}`]) });
    await q('UPDATE budget_categories SET annual_budget = 100.00 WHERE id = $1', [travel]);
    snap = await ledgerSnapshot();
    const low = await roll('2094');
    expect(low.gap).toBe(sumMoney(['100.00', `-${p94b}`]));
    expect(low.gap?.startsWith('-')).toBe(true);
    await q('DELETE FROM budget_categories WHERE id = $1', [ownBudgetRows.splice(0)[0]]);
    snap = await ledgerSnapshot();
    expect(await roll('2094')).toEqual({ year: 2094, planned: p94b, tripCount: before94.tripCount + 6, budget: null, gap: null });
    expect(await roll('2050')).toEqual({ year: 2050, planned: '0.00', tripCount: 0, budget: null, gap: null });
  });

  it('T1C-I6 (gift masked): the budget difference uses the viewer masked actual — recipient and third user, giver, after and before the reveal', async () => {
    const t = await trip('I6', { budget: '500.00' });
    const plain = await txn('20.00');
    const gift = await txn('41.35', 'ZQ1CGIFT');
    const giftId = await seedGift([gift]);
    await linkRaw(t, null, plain);
    await linkRaw(t, null, gift);
    for (const who of [owner, three]) {
      const d = await api.detail(t, who);
      const l = await api.list('upcoming', who);
      expect(d.text).not.toContain('ZQ1CGIFT');
      expect(l.text).not.toContain('ZQ1CGIFT');
      expect(detailOf(d)).toMatchObject({ actual: '20.00', budget: '500.00', budgetDifference: '480.00' });
      expect(listOf(l).find((x) => x.id === t)).toMatchObject({ actual: '20.00', budgetDifference: '480.00' });
    }
    expect(detailOf(await api.detail(t, two))).toMatchObject({ actual: '61.35', budgetDifference: '438.65' });
    expect(await listed(t, 'upcoming', two)).toMatchObject({ actual: '61.35', budgetDifference: '438.65' });
    await q('UPDATE gifts SET reveal_date = CURRENT_DATE - 1 WHERE id = $1', [giftId]);
    expect(detailOf(await api.detail(t, owner)).budgetDifference).toBe('438.65');
    expect((await listed(t, 'upcoming', owner))?.budgetDifference).toBe('438.65');
    await q(`UPDATE gifts SET reveal_date = DATE '2099-12-31' WHERE id = $1`, [giftId]);
    const masked = await api.detail(t, owner);
    expect(masked.text).not.toContain('ZQ1CGIFT');
    expect(detailOf(masked).budgetDifference).toBe('480.00');
  });

  it('T1C-I7 (database): numeric(12,2), nullable; a negative is 23514, eleven whole digits 22003; zero reads 0.00; no budget stays NULL', async () => {
    const col = await one(`SELECT data_type, numeric_precision, numeric_scale, is_nullable, column_default FROM information_schema.columns WHERE table_name = 'trips' AND column_name = 'budget'`);
    expect(col).toEqual({ data_type: 'numeric', numeric_precision: 12, numeric_scale: 2, is_nullable: 'YES', column_default: null });
    const t = await trip('I7');
    await expect(q('UPDATE trips SET budget = -0.01 WHERE id = $1', [t])).rejects.toMatchObject({ code: '23514' });
    await expect(q('UPDATE trips SET budget = 12345678901 WHERE id = $1', [t])).rejects.toMatchObject({ code: '22003' });
    expect(await storedBudget(t)).toBeNull();
    await q('UPDATE trips SET budget = 0 WHERE id = $1', [t]);
    expect(await storedBudget(t)).toBe('0.00');
    const raw = (await one(`INSERT INTO trips (name, precision, start_text, end_text) VALUES ('ZQ1C I7 raw', 'year', '2099', '2099') RETURNING (budget IS NULL) AS n`)).n;
    expect(raw).toBe(true);
  });

  it('T1C-I8 (list shape, nothing else): TR1a keys plus the budget pair; deleting a budgeted trip keeps its ledger rows; no call writes the ledger or the budget', async () => {
    const t = await trip('I8', { budget: '60.00' });
    const l = await line(t, '20.00');
    const rowA = await txn('5.00');
    const rowB = await txn('6.00');
    await linkRaw(t, l, rowA);
    await linkRaw(t, null, rowB);
    await trip('I8 plain');
    const seeded = await ledgerSnapshot();
    const KEYS = ['actual', 'budget', 'budgetDifference', 'chargeCount', 'difference', 'end', 'estimate', 'id', 'lineCount', 'name', 'note',
      'periodEnd', 'periodLabel', 'periodStart', 'precision', 'spansTwoYears', 'start', 'tab',
      // TV1a: every trip payload also carries the travel-item keys (plan/tasks/TV1-travel-unify/CONTRACT.md).
      'went', 'needsConfirm', 'places', 'memberIds',
      // PL4: and the item's cities, beside its places (plan/tasks/PL4-travel-cities/CONTRACT.md).
      'cities',
      // TR1ag: and the cover photo's token (plan/tasks/TR1ag-trip-cover-photo/CONTRACT.md).
      'coverVersion',
      // TR1aj: and its focal point, null exactly when the token is (plan/tasks/TR1aj-cover-reposition/CONTRACT.md).
      'coverFocus', 'mode', 'departureAirport'].sort();
    for (const tab of ['upcoming', 'past']) {
      const r = await api.list(tab);
      expect(await ledgerSnapshot()).toEqual(seeded);
      for (const item of listOf(r)) expect(Object.keys(item).sort()).toEqual(KEYS);
      expect(r.text).not.toMatch(/suggest/i);
    }
    // Every kind of call this task touches, and the ledger and the budget categories never move.
    const created = detailOf(await api.create({ name: 'ZQ1C I8 new', precision: 'year', start: '2099', end: '2099', budget: '3' }), 201);
    const calls: (() => Promise<Answer>)[] = [
      () => api.detail(t), () => api.patch(t, { budget: '61' }), () => api.patch(t, { budget: null }), () => api.patch(t, { budget: '60.00' }),
      () => api.patch(created.id, { name: 'ZQ1C I8 newer' }), () => api.addLine(t, { kind: 'other', label: 'ZQ1C x', estimate: '1' }),
      () => api.rollup('2099'), () => api.remove(created.id),
    ];
    for (const c of calls) {
      const r = await c();
      expect(r.status, r.text).toBeLessThan(300);
      expect(await ledgerSnapshot()).toEqual(seeded);
    }
    // Delete the budgeted trip: its lines and links go, its ledger rows stay byte-identical.
    const removed = await api.remove(t);
    expect([removed.status, removed.body.data]).toEqual([200, { id: t }]);
    expect(Number((await one('SELECT COUNT(*)::int AS n FROM trip_lines WHERE trip_id = $1', [t])).n)).toBe(0);
    expect(Number((await one('SELECT COUNT(*)::int AS n FROM trip_charges WHERE transaction_id = ANY($1)', [[rowA, rowB]])).n)).toBe(0);
    expect(await ledgerSnapshot()).toEqual(seeded);
    expect((await api.detail(t)).status).toBe(404);
  });

  it('T1C-I9 (auth): no credential is 401 and a read token 403 on a budget write, nothing changed; reads carry the pair; the second user is a peer', async () => {
    const t = await trip('I9', { budget: '15.00' });
    const before = await tripsTable();
    for (const r of [await api.create({ name: 'ZQ1C I9 anon', precision: 'year', start: '2099', end: '2099', budget: '1' }, null), await api.patch(t, { budget: '2' }, null)]) {
      expect([r.status, r.body.error?.code]).toEqual([401, 'UNAUTHENTICATED']);
      expect(await tripsTable()).toEqual(before);
    }
    const d = detailOf(await api.detail(t, readTok));
    expect([d.budget, d.budgetDifference]).toEqual(['15.00', '15.00']);
    expect(await listed(t, 'upcoming', readTok)).toMatchObject({ budget: '15.00', budgetDifference: '15.00' });
    for (const r of [await api.create({ name: 'ZQ1C I9 read', precision: 'year', start: '2099', end: '2099', budget: '1' }, readTok), await api.patch(t, { budget: '2' }, readTok), await api.patch(t, { budget: null }, readTok)]) {
      expect([r.status, r.body.error?.code]).toEqual([403, 'INSUFFICIENT_SCOPE']);
      expect(await tripsTable()).toEqual(before);
    }
    const peer = detailOf(await api.create({ name: 'ZQ1C I9 by two', precision: 'year', start: '2099', end: '2099', budget: '4.5' }, two), 201);
    expect(peer.budget).toBe('4.50');
    expect(detailOf(await api.patch(t, { budget: '16' }, two)).budget).toBe('16.00');
    expect(detailOf(await api.patch(t, { budget: null }, two)).budget).toBeNull();
    expect(await storedBudget(t)).toBeNull();
  });

  it('T1C-I10 (tabs and order unaffected): same-period trips keep S4 order by id whatever their budgets; zero and null budgets are both listed', async () => {
    const up1 = await trip('I10 up one', { start: '2099-06', budget: '900.00' });
    const up2 = await trip('I10 up two', { start: '2099-06' });
    const up3 = await trip('I10 up three', { start: '2099-06', budget: '0' });
    const p1 = await trip('I10 past one', { precision: 'year', start: '2001' });
    const p2 = await trip('I10 past two', { precision: 'year', start: '2001', budget: '1.00' });
    const mine = async (tab: string) => listOf(await api.list(tab)).filter((x) => x.name.startsWith('ZQ1C I10')).map((x) => x.id);
    // Upcoming: start, end, then the older id first. Past: end, start, then the newer id first.
    expect(await mine('upcoming')).toEqual([up1, up2, up3]);
    expect(await mine('past')).toEqual([p2, p1]);
    const zero = await listed(up3);
    const none = await listed(up2);
    expect([zero?.budget, zero?.budgetDifference, zero?.tab]).toEqual(['0.00', '0.00', 'upcoming']);
    expect([none?.budget, none?.budgetDifference, none?.tab]).toEqual([null, null, 'upcoming']);
    // Swapping the budgets moves nothing.
    await q('UPDATE trips SET budget = NULL WHERE id = $1', [up1]);
    await q('UPDATE trips SET budget = 900.00 WHERE id = $1', [up2]);
    await q('UPDATE trips SET budget = 5.00 WHERE id = $1', [p1]);
    await q('UPDATE trips SET budget = NULL WHERE id = $1', [p2]);
    expect(await mine('upcoming')).toEqual([up1, up2, up3]);
    expect(await mine('past')).toEqual([p2, p1]);
  });
});
