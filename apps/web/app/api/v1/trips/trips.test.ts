// TR1a — every trips endpoint through the real handler, store and Postgres (T1A-I1 to I16): the
// shapes, the exact arithmetic, the tabs, the year roll-up beside the Travel budget, linking and
// moving a charge, the database's own invariants, gift masking for the recipient and a third user,
// the eligibility rules, the candidate list, deletion, validation and caps, auth, and that no call
// ever writes the ledger or the budget.
//
// TIER 2, collected by `vitest.integration.config.mts`. The owner signs in through the real passkey
// path (`../auth/secondUserTestKit.ts`), a second and a third user through invitations, and a
// read-scope token is minted with `createPersonalToken`; handlers are called directly with a
// `NextRequest`. Every row is seeded raw, so each case holds exactly the state under test.
//
// DATES ARE FIXED LITERALS FAR FROM ANY CLOCK — 2001 for Past and 2097 to 2099 for Upcoming — so no
// case here depends on today's date; the boundary itself is proven by the pure tests with `today`
// injected. The one exception is a gift's reveal date, which IS relative to Postgres's calendar,
// because masking is "until the reveal date" by definition.
//
// EVERYTHING IS FABRICATED: trips named `ZQ1A …`, accounts `zq1a_…`, merchant tokens `ZQ1APLAIN` and
// `ZQ1AGIFT`, figures below a thousand, and no dollar sign before a digit (acceptance #17).
//
// CLEANUP IS OF THIS SUITE'S OWN ROWS, in foreign-key order. Trips are household-wide, so another
// suite's trips may share the scratch database: list assertions look at this suite's names only.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { createTestAuthenticator } from '@/lib/webauthnTestFixtures';
import { sumMoney } from '@/lib/domain/trips';
import {
  TripCandidatesResponseSchema, TripDetailSchema, TripLinkReadResponseSchema, TripListResponseSchema,
  TripRollupResponseSchema, type TripDetail,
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
import * as candidatesRoute from './[id]/candidates/route';
import * as linkRoute from '../transactions/[id]/trip/route';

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
  list: (tab: string | null, who: Who = owner) => call(tripsRoute.GET, 'GET', tab === null ? '/api/v1/trips' : `/api/v1/trips?tab=${tab}`, who),
  create: (body: unknown, who: Who = owner) => call(tripsRoute.POST, 'POST', '/api/v1/trips', who, {}, body),
  detail: (id: number | string, who: Who = owner) => call(tripRoute.GET, 'GET', `/api/v1/trips/${id}`, who, { id: String(id) }),
  patch: (id: number | string, body: unknown, who: Who = owner) => call(tripRoute.PATCH, 'PATCH', `/api/v1/trips/${id}`, who, { id: String(id) }, body),
  remove: (id: number | string, who: Who = owner) => call(tripRoute.DELETE, 'DELETE', `/api/v1/trips/${id}`, who, { id: String(id) }),
  addLine: (id: number | string, body: unknown, who: Who = owner) => call(linesRoute.POST, 'POST', `/api/v1/trips/${id}/lines`, who, { id: String(id) }, body),
  patchLine: (id: number | string, lineId: number | string, body: unknown, who: Who = owner) =>
    call(lineRoute.PATCH, 'PATCH', `/api/v1/trips/${id}/lines/${lineId}`, who, { id: String(id), lineId: String(lineId) }, body),
  removeLine: (id: number | string, lineId: number | string, who: Who = owner) =>
    call(lineRoute.DELETE, 'DELETE', `/api/v1/trips/${id}/lines/${lineId}`, who, { id: String(id), lineId: String(lineId) }),
  rollup: (year: string | null, who: Who = owner) => call(rollupRoute.GET, 'GET', year === null ? '/api/v1/trips/rollup' : `/api/v1/trips/rollup?year=${year}`, who),
  candidates: (id: number | string, who: Who = owner) => call(candidatesRoute.GET, 'GET', `/api/v1/trips/${id}/candidates`, who, { id: String(id) }),
  readLink: (txn: number | string, who: Who = owner) => call(linkRoute.GET, 'GET', `/api/v1/transactions/${txn}/trip`, who, { id: String(txn) }),
  putLink: (txn: number | string, body: unknown, who: Who = owner) => call(linkRoute.PUT, 'PUT', `/api/v1/transactions/${txn}/trip`, who, { id: String(txn) }, body),
  deleteLink: (txn: number | string, who: Who = owner) => call(linkRoute.DELETE, 'DELETE', `/api/v1/transactions/${txn}/trip`, who, { id: String(txn) }),
};

const detailOf = (a: Answer): TripDetail => {
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TripDetailSchema).parse(a.body).data;
};

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const ACCT = 'zq1a_acct';
const UNTRACKED = 'zq1a_acct_untracked';
const ZQ_TXNS = `SELECT id FROM transactions WHERE account_id LIKE 'zq1a%'`;
const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
let seq = 0;
const ownBudgetRows: number[] = [];
const ownTransferGroups: number[] = [];

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (${ZQ_TXNS})`);
  await q(`DELETE FROM trips WHERE name LIKE 'ZQ1A%'`);
  await q(`DELETE FROM gift_transactions WHERE transaction_id IN (${ZQ_TXNS})`);
  await q(`DELETE FROM gifts WHERE merchant LIKE 'ZQ1A%'`);
  await q(`DELETE FROM transactions WHERE account_id LIKE 'zq1a%'`);
  if (ownTransferGroups.length) await q('DELETE FROM transfer_groups WHERE id = ANY($1)', [ownTransferGroups.splice(0)]);
  if (ownBudgetRows.length) await q('DELETE FROM budget_categories WHERE id = ANY($1)', [ownBudgetRows.splice(0)]);
  await q(`DELETE FROM budget_categories WHERE name LIKE 'ZQ1A%'`);
  await q(`DELETE FROM accounts WHERE id LIKE 'zq1a%'`);
  await q(`INSERT INTO accounts (id, name, type, mask, access_token, track_transactions) VALUES
             ($1, 'ZQ1A Card', 'credit', 'QMSK', 'zq1a-secret-access-token', TRUE),
             ($2, 'ZQ1A Untracked Card', 'credit', NULL, NULL, FALSE)`, [ACCT, UNTRACKED]);
}

/** A ledger row, seeded raw. Its text fields carry `token`, its raw Plaid object a canary. */
async function txn(o: { amount: string; date?: string; token?: string; category?: string | null; account?: string; hidden?: boolean }): Promise<number> {
  const token = o.token ?? 'ZQ1APLAIN';
  return (await one(
    `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category, hidden, plaid_raw)
     VALUES ($1, $2, $3::date, $4::numeric, $5, $6, $7, $8, $9::jsonb) RETURNING id`,
    [`zq1a-${++seq}-${Math.random()}`, o.account ?? ACCT, o.date ?? '2099-04-02', o.amount, `${token} POS`, `${token} Goods`,
      o.category === undefined ? 'Travel' : o.category, o.hidden ?? false, JSON.stringify({ zq: 'ZQ1ARAWCANARY' })])).id;
}
const trip = async (name: string, precision = 'month', start = '2099-04', end = start): Promise<number> =>
  (await one('INSERT INTO trips (name, precision, start_text, end_text) VALUES ($1, $2, $3, $4) RETURNING id', [`ZQ1A ${name}`, precision, start, end])).id;
const line = async (tripId: number, label: string, estimate: string, kind = 'hotel'): Promise<number> =>
  (await one('INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, $2, $3, $4::numeric) RETURNING id', [tripId, kind, label, estimate])).id;
const linkRaw = (tripId: number, lineId: number | null, transactionId: number) =>
  q('INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ($1, $2, $3)', [tripId, lineId, transactionId]);
const linkCount = async (transactionId: number) =>
  Number((await one('SELECT COUNT(*)::int AS n FROM trip_charges WHERE transaction_id = $1', [transactionId])).n);

/** The suite's ledger rows and every budget category, as text: "no write" compares two of these. */
async function ledgerSnapshot(): Promise<{ transactions: string[]; budget: string[] }> {
  return {
    transactions: (await q(`SELECT row_to_json(x)::text AS r FROM transactions x WHERE account_id LIKE 'zq1a%' ORDER BY id`)).rows.map((r) => r.r),
    budget: (await q('SELECT row_to_json(x)::text AS r FROM budget_categories x ORDER BY id')).rows.map((r) => r.r),
  };
}
/** The suite's trips, lines and links, as text. */
async function tripSnapshot(): Promise<string[]> {
  return (await q(`
    SELECT row_to_json(x)::text AS r FROM (
      SELECT 'trip' AS k, t.id, row_to_json(t)::text AS v FROM trips t WHERE t.name LIKE 'ZQ1A%'
      UNION ALL SELECT 'line', l.id, row_to_json(l)::text FROM trip_lines l JOIN trips t ON t.id = l.trip_id WHERE t.name LIKE 'ZQ1A%'
      UNION ALL SELECT 'link', c.id, row_to_json(c)::text FROM trip_charges c JOIN trips t ON t.id = c.trip_id WHERE t.name LIKE 'ZQ1A%'
    ) x ORDER BY 1`)).rows.map((r) => r.r);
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
     VALUES ($1, $2, 'ZQ1AGIFT', CURRENT_DATE - 10, CURRENT_DATE - 9, DATE '2099-12-31', 'matched') RETURNING id`,
    [two.userId, owner.userId])).id as number;
  for (const r of rows) {
    await q('INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied) VALUES ($1, $2, NULL, FALSE)', [r, id]);
  }
  return id;
}

beforeAll(async () => {
  for (const m of ['log', 'info', 'warn', 'debug'] as const) vi.spyOn(console, m).mockImplementation(() => {});
  const travelRows = (await q(`SELECT id FROM budget_categories WHERE name = 'Travel'`)).rows;
  // The roll-up cases own every Travel row while they run; a scratch database that already has one
  // would make "no qualifying row" untestable, so say so rather than delete someone else's row.
  if (travelRows.length > 0) throw new Error('the scratch database already holds a Travel budget category; use a fresh one (T2)');
  await resetAuth();
  owner = await bootstrapOwner();
  two = await enrolSecondUser(owner.token);
  three = await enrolThird(owner.token);
  readTok = { bearer: (await createPersonalToken({ label: 'zq1a read', scope: 'read', userId: owner.userId })).token };
}, 60_000);
beforeEach(clearWorld);
afterAll(async () => {
  await clearWorld();
  await q(`DELETE FROM accounts WHERE id LIKE 'zq1a%'`);
  await resetAuth();
  vi.restoreAllMocks();
});

// ─── The cases ─────────────────────────────────────────────────────────────────────────────────

describe('trips (TR1a)', () => {
  it('T1A-I1 (create and shape): day, month and year trips are created and read back in exactly the contract shape, with no secret in any body', async () => {
    const bodies: string[] = [];
    const cases = [
      { body: { name: ' ZQ1A Day ', precision: 'day', start: '2099-04-12', end: '2099-04-18', note: '  ' }, period: ['2099-04-12', '2099-04-18'], label: 'Apr 12 – Apr 18, 2099' },
      { body: { name: 'ZQ1A Month', precision: 'month', start: '2099-02', end: '2099-02', note: 'ZQ1A note' }, period: ['2099-02-01', '2099-02-28'], label: 'February 2099' },
      { body: { name: 'ZQ1A Year', precision: 'year', start: '2001', end: '2001' }, period: ['2001-01-01', '2001-12-31'], label: '2001' },
    ];
    for (const c of cases) {
      const created = await api.create(c.body);
      expect(created.status, created.text).toBe(201);
      bodies.push(created.text);
      const d = apiSuccessResponseSchema(TripDetailSchema).parse(created.body).data;
      const read = detailOf(await api.detail(d.id));
      bodies.push(JSON.stringify(read));
      expect(read).toEqual(d);
      expect([read.periodStart, read.periodEnd, read.periodLabel]).toEqual([...c.period, c.label]);
      expect(read.tab).toBe(c.period[1] < '2050-01-01' ? 'past' : 'upcoming');
      expect(read.name).toBe(c.body.name.trim());
      expect(Object.keys(read).sort()).toEqual(['actual', 'budget', 'budgetDifference', 'chargeCount', 'charges', 'difference', 'end', 'estimate', 'id', 'lines', 'name', 'note',
        'periodEnd', 'periodLabel', 'periodStart', 'precision', 'spansTwoYears', 'start', 'tab', 'unplaced',
        // TV1a: every trip payload also carries the travel-item keys (plan/tasks/TV1-travel-unify/CONTRACT.md).
        'went', 'needsConfirm', 'places', 'memberIds',
      // PL4: and the item's cities, beside its places (plan/tasks/PL4-travel-cities/CONTRACT.md).
      'cities',
      // TR1ag: and the cover photo's token, null for a new item (plan/tasks/TR1ag-trip-cover-photo/CONTRACT.md).
      'coverVersion',
      // TR1aj: and its focal point, null exactly when the token is (plan/tasks/TR1aj-cover-reposition/CONTRACT.md).
      'coverFocus', 'mode', 'departureAirport'].sort());
      expect([read.estimate, read.actual, read.difference, read.chargeCount, read.lines, read.charges]).toEqual(['0.00', '0.00', '0.00', 0, [], []]);
    }
    expect(detailOf(await api.detail(apiSuccessResponseSchema(TripDetailSchema).parse(JSON.parse(bodies[0])).data.id)).note).toBeNull();
    // A charge on one of them, so a ledger row's fields pass through the answer at least once.
    const t = await trip('Shape', 'month', '2099-05');
    await linkRaw(t, null, await txn({ amount: '12.00' }));
    const withCharge = await api.detail(t);
    bodies.push(withCharge.text);
    expect(detailOf(withCharge).charges).toEqual([expect.objectContaining({ amount: '12.00', merchant: 'ZQ1APLAIN Goods', mappedCategory: 'Travel', date: '2099-04-02', lineId: null })]);
    for (const b of bodies) {
      for (const secret of ['plaid_raw', 'ZQ1ARAWCANARY', 'zq1a-secret-access-token', 'QMSK', 'access_token']) expect(b).not.toContain(secret);
    }
  });

  it('T1A-I2 (arithmetic): exact line, unplaced and trip figures net of refunds, never multiplied by a join', async () => {
    const t = await trip('Arithmetic');
    const a = await line(t, 'ZQ1A A', '500.00');
    const b = await line(t, 'ZQ1A B', '250.50');
    const c = await line(t, 'ZQ1A C', '0');
    for (const [l, amount] of [[a, '100.00'], [a, '-40.00'], [b, '300.50'], [null, '75.25'], [null, '-10.00']] as const) {
      await linkRaw(t, l, await txn({ amount }));
    }
    const d = detailOf(await api.detail(t));
    const byId = new Map(d.lines.map((l) => [l.id, l]));
    expect(byId.get(a)).toMatchObject({ estimate: '500.00', actual: '60.00', difference: '440.00', chargeCount: 2 });
    expect(byId.get(b)).toMatchObject({ estimate: '250.50', actual: '300.50', difference: '-50.00', chargeCount: 1 });
    expect(byId.get(c)).toMatchObject({ estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0 });
    expect(d.unplaced).toEqual({ actual: '65.25', chargeCount: 2 });
    expect([d.estimate, d.actual, d.difference, d.chargeCount]).toEqual(['750.50', '425.75', '324.75', 5]);
    expect(d.actual).toBe(sumMoney([...d.lines.map((l) => l.actual), d.unplaced.actual]));
    expect(d.estimate).toBe(sumMoney(d.lines.map((l) => l.estimate)));
    expect(d.charges).toHaveLength(5);
    // The list carries the same figures with no charge rows.
    const listed = apiSuccessResponseSchema(TripListResponseSchema).parse((await api.list('upcoming')).body).data.trips.find((x) => x.id === t);
    expect(listed).toMatchObject({ estimate: '750.50', actual: '425.75', difference: '324.75', chargeCount: 5, lineCount: 3 });
  });

  it('T1A-I3 (refund-only is negative, not zero): a refund-only line is negative with one charge; a netted line is zero with two; an empty line is zero with none', async () => {
    const t = await trip('Refunds');
    const refund = await line(t, 'ZQ1A Refund', '10.00');
    const netted = await line(t, 'ZQ1A Netted', '10.00');
    const empty = await line(t, 'ZQ1A Empty', '10.00');
    await linkRaw(t, refund, await txn({ amount: '-40.00' }));
    await linkRaw(t, netted, await txn({ amount: '25.00' }));
    await linkRaw(t, netted, await txn({ amount: '-25.00' }));
    const lines = new Map(detailOf(await api.detail(t)).lines.map((l) => [l.id, l]));
    expect(lines.get(refund)).toMatchObject({ actual: '-40.00', chargeCount: 1, difference: '50.00' });
    expect(lines.get(netted)).toMatchObject({ actual: '0.00', chargeCount: 2 });
    expect(lines.get(empty)).toMatchObject({ actual: '0.00', chargeCount: 0 });
  });

  it('T1A-I4 (tabs): Upcoming holds exactly the 2099 trips and Past exactly the 2001 trips, each in its order; a missing or unknown tab is 400', async () => {
    const A = await trip('I4 A', 'day', '2099-05-01', '2099-05-03');
    const B = await trip('I4 B', 'month', '2099-03');
    const C = await trip('I4 C', 'day', '2099-03-01', '2099-03-01');
    const P1 = await trip('I4 P1', 'day', '2001-06-10', '2001-06-12');
    const P2 = await trip('I4 P2', 'year', '2001');
    const P3 = await trip('I4 P3', 'month', '2001-06');
    const mine = (a: Answer) => apiSuccessResponseSchema(TripListResponseSchema).parse(a.body).data.trips.filter((x) => x.name.startsWith('ZQ1A I4')).map((x) => x.id);
    const up = await api.list('upcoming');
    const past = await api.list('past');
    expect(mine(up)).toEqual([C, B, A]);
    expect(mine(past)).toEqual([P2, P3, P1]);
    expect(mine(up).filter((id) => mine(past).includes(id))).toEqual([]);
    for (const bad of [null, 'other', '', 'UPCOMING']) {
      const r = await api.list(bad);
      expect(r.status, String(bad)).toBe(400);
      expect(r.body.error?.code).toBe('INVALID_INPUT');
    }
  });

  it('T1A-I5 (roll-up): start-year estimates beside the summed, filtered Travel budget; null without one; strict years; the budget never written', async () => {
    const base = async (y: string) => apiSuccessResponseSchema(TripRollupResponseSchema).parse((await api.rollup(y)).body).data;
    const before98 = await base('2098');
    const before99 = await base('2099');
    const t1 = await trip('I5 One', 'month', '2098-03');
    const t2 = await trip('I5 Two', 'day', '2098-07-01', '2098-07-02');
    const span = await trip('I5 Span', 'month', '2098-12', '2099-01');
    const t4 = await trip('I5 Late', 'year', '2099');
    await line(t1, 'ZQ1A x', '100.00');
    await line(t1, 'ZQ1A y', '0.10');
    await line(t2, 'ZQ1A x', '50.25');
    await line(span, 'ZQ1A x', '20.00');
    await line(t4, 'ZQ1A x', '7.00');
    // The span trip is marked, and counts in its start year only.
    expect(detailOf(await api.detail(span)).spansTwoYears).toBe(true);

    let snap = await ledgerSnapshot();
    const roll = async (y: string) => {
      const r = await api.rollup(y);
      expect(r.status, r.text).toBe(200);
      expect(await ledgerSnapshot()).toEqual(snap);
      return apiSuccessResponseSchema(TripRollupResponseSchema).parse(r.body).data;
    };
    const planned98 = sumMoney([before98.planned, '100.10', '50.25', '20.00']);
    const planned99 = sumMoney([before99.planned, '7.00']);
    expect(await roll('2098')).toEqual({ year: 2098, planned: planned98, tripCount: before98.tripCount + 3, budget: null, gap: null });
    expect(await roll('2099')).toEqual({ year: 2099, planned: planned99, tripCount: before99.tripCount + 1, budget: null, gap: null });
    expect(await roll('2050')).toEqual({ year: 2050, planned: '0.00', tripCount: 0, budget: null, gap: null });

    // One Travel row, then a second in the other landscape (summed), then each filter excluding it.
    const op = (await one(`INSERT INTO budget_categories (name, annual_budget, landscape) VALUES ('Travel', 900.00, 'operational') RETURNING id`)).id;
    ownBudgetRows.push(op);
    snap = await ledgerSnapshot();
    expect(await roll('2098')).toMatchObject({ budget: '900.00', gap: sumMoney(['900.00', `-${planned98}`]) });
    const cap = (await one(`INSERT INTO budget_categories (name, annual_budget, landscape) VALUES ('Travel', 100.00, 'capital') RETURNING id`)).id;
    ownBudgetRows.push(cap);
    snap = await ledgerSnapshot();
    const both = await roll('2098');
    expect(both).toMatchObject({ budget: '1000.00', planned: planned98 });
    expect(both.gap).toBe(sumMoney(['1000.00', `-${planned98}`]));
    await q('UPDATE budget_categories SET exclude_from_budget = TRUE WHERE id = $1', [cap]);
    snap = await ledgerSnapshot();
    expect((await roll('2098')).budget).toBe('900.00');
    await q('UPDATE budget_categories SET exclude_from_budget = FALSE, is_income = TRUE WHERE id = $1', [cap]);
    snap = await ledgerSnapshot();
    expect((await roll('2098')).budget).toBe('900.00');
    // A budget below the plan gives a negative gap.
    await q('UPDATE budget_categories SET annual_budget = 100.00 WHERE id = $1', [op]);
    snap = await ledgerSnapshot();
    expect((await roll('2098')).gap).toBe(sumMoney(['100.00', `-${planned98}`]));
    expect((await roll('2098')).gap?.startsWith('-')).toBe(true);
    // No qualifying row again: null and null, the plan unchanged.
    await q('DELETE FROM budget_categories WHERE id = ANY($1)', [[op, cap]]);
    snap = await ledgerSnapshot();
    expect(await roll('2098')).toMatchObject({ planned: planned98, budget: null, gap: null });

    for (const bad of ['1999', '2101', 'abc', '2027.5', null, '']) {
      const r = await api.rollup(bad);
      expect(r.status, String(bad)).toBe(400);
      expect(r.body.error?.code).toBe('INVALID_INPUT');
    }
  });

  it('T1A-I6 (link, move, unplace): a PUT links, a second PUT moves, a line of another trip is refused, and there is always one link row', async () => {
    const x = await trip('I6 X');
    const y = await trip('I6 Y');
    const xa = await line(x, 'ZQ1A X a', '10.00');
    const yb = await line(y, 'ZQ1A Y b', '10.00');
    const row = await txn({ amount: '33.00' });
    const put1 = await api.putLink(row, { tripId: x, lineId: xa });
    expect(put1.status, put1.text).toBe(200);
    expect(put1.body.data).toEqual({ link: { tripId: x, tripName: 'ZQ1A I6 X', lineId: xa, lineLabel: 'ZQ1A X a' } });
    expect(await linkCount(row)).toBe(1);
    expect(detailOf(await api.detail(x)).charges).toEqual([expect.objectContaining({ transactionId: row, lineId: xa })]);
    // The same PUT again is a no-op, not an error.
    expect((await api.putLink(row, { tripId: x, lineId: xa })).status).toBe(200);
    expect(await linkCount(row)).toBe(1);
    // Moving it while it still carries X's line to Y: refused, nothing changed.
    const bad = await api.putLink(row, { tripId: y, lineId: xa });
    expect([bad.status, bad.body.error?.code]).toEqual([400, 'INVALID_INPUT']);
    expect((await api.readLink(row)).body.data).toMatchObject({ link: { tripId: x, lineId: xa } });
    expect(await linkCount(row)).toBe(1);
    // A move to Y, unplaced.
    expect((await api.putLink(row, { tripId: y, lineId: null })).status).toBe(200);
    expect(await linkCount(row)).toBe(1);
    expect(detailOf(await api.detail(x)).charges).toEqual([]);
    expect(detailOf(await api.detail(y)).charges).toEqual([expect.objectContaining({ transactionId: row, lineId: null })]);
    expect(detailOf(await api.detail(y)).unplaced).toEqual({ actual: '33.00', chargeCount: 1 });
    // A line of another trip, from Y unplaced: refused, the previous link read back unchanged.
    const other = await api.putLink(row, { tripId: y, lineId: xa });
    expect([other.status, other.body.error?.code]).toEqual([400, 'INVALID_INPUT']);
    expect((await api.readLink(row)).body.data).toMatchObject({ link: { tripId: y, tripName: 'ZQ1A I6 Y', lineId: null, lineLabel: null } });
    // Placed on Y's own line.
    expect((await api.putLink(row, { tripId: y, lineId: yb })).status).toBe(200);
    expect(await linkCount(row)).toBe(1);
    // An unknown trip is 404 and changes nothing.
    expect((await api.putLink(row, { tripId: 2 ** 30, lineId: null })).status).toBe(404);
    expect((await api.readLink(row)).body.data).toMatchObject({ link: { tripId: y, lineId: yb } });
  });

  it('T1A-I7 (database refuses what the route would): a second link row and a link to another trip\'s line both fail in Postgres', async () => {
    const x = await trip('I7 X');
    const y = await trip('I7 Y');
    const yLine = await line(y, 'ZQ1A Y line', '1.00');
    const row = await txn({ amount: '5.00' });
    await linkRaw(x, null, row);
    await expect(linkRaw(y, null, row)).rejects.toMatchObject({ code: '23505', constraint: 'trip_charges_transaction_key' });
    const row2 = await txn({ amount: '6.00' });
    await expect(linkRaw(x, yLine, row2)).rejects.toMatchObject({ code: '23503', constraint: 'trip_charges_line_same_trip_fkey' });
    expect(await linkCount(row)).toBe(1);
    expect(await linkCount(row2)).toBe(0);
  });

  it('T1A-I8 (link survives a category change): a re-filed or uncategorised linked row keeps its link and its sum; the server links any category', async () => {
    const t = await trip('I8');
    const linked = await txn({ amount: '44.00' });
    expect((await api.putLink(linked, { tripId: t, lineId: null })).status).toBe(200);
    for (const category of ['Dining', null]) {
      await q('UPDATE transactions SET mapped_category = $1 WHERE id = $2', [category, linked]);
      const d = detailOf(await api.detail(t));
      expect(d.charges.map((c) => [c.transactionId, c.mappedCategory])).toEqual([[linked, category]]);
      expect([d.actual, d.chargeCount]).toEqual(['44.00', 1]);
      const r = await api.readLink(linked);
      expect(apiSuccessResponseSchema(TripLinkReadResponseSchema).parse(r.body).data.link).toEqual({ tripId: t, tripName: 'ZQ1A I8', lineId: null, lineLabel: null });
    }
    // A Travel row with no link: no link, and the options.
    const travel = await txn({ amount: '1.00' });
    const r = apiSuccessResponseSchema(TripLinkReadResponseSchema).parse((await api.readLink(travel)).body).data;
    expect(r.link).toBeNull();
    expect(r.options.some((o) => o.id === t && o.name === 'ZQ1A I8' && o.tab === 'upcoming')).toBe(true);
    // A non-Travel row with no link may still be linked: the category rule is the sheet's only.
    const dining = await txn({ amount: '2.00', category: 'Dining' });
    expect((await api.putLink(dining, { tripId: t, lineId: null })).status).toBe(200);
    expect(await linkCount(dining)).toBe(1);
  });

  it('T1A-I9 (gift masked, recipient): the recipient and a third user neither see, count, sum nor link the held charge, and its 404 is a missing row\'s', async () => {
    const t = await trip('I9');
    const l = await line(t, 'ZQ1A I9 line', '200.00');
    const plain = await txn({ amount: '30.15', token: 'ZQ1APLAIN' });
    const gift = await txn({ amount: '41.35', token: 'ZQ1AGIFT' });
    const giftLoose = await txn({ amount: '13.57', token: 'ZQ1AGIFT' });
    await seedGift([gift, giftLoose]);
    // The giver links both to the trip.
    expect((await api.putLink(plain, { tripId: t, lineId: l }, two)).status).toBe(200);
    expect((await api.putLink(gift, { tripId: t, lineId: l }, two)).status).toBe(200);

    // What the ordinary row alone gives.
    const onlyPlain = { actual: '30.15', chargeCount: 1, difference: '169.85' };
    const missingPut = await api.putLink(2 ** 30, { tripId: t, lineId: null });
    const missingDelete = await api.deleteLink(2 ** 30);
    expect(missingPut.status).toBe(404);
    for (const who of [owner, three, readTok]) {
      const texts: string[] = [];
      const d = await api.detail(t, who);
      texts.push(d.text);
      const detail = detailOf(d);
      expect(detail.charges.map((c) => c.transactionId)).toEqual([plain]);
      expect(detail).toMatchObject(onlyPlain);
      expect(detail.lines[0]).toMatchObject(onlyPlain);
      const listed = await api.list('upcoming', who);
      texts.push(listed.text);
      expect(apiSuccessResponseSchema(TripListResponseSchema).parse(listed.body).data.trips.find((x) => x.id === t)).toMatchObject(onlyPlain);
      const cands = await api.candidates(t, who);
      texts.push(cands.text);
      expect(apiSuccessResponseSchema(TripCandidatesResponseSchema).parse(cands.body).data.candidates.map((c) => c.transactionId)).not.toContain(giftLoose);
      const readGift = await api.readLink(gift, who);
      texts.push(readGift.text);
      expect(readGift.status).toBe(404);
      expect(readGift.text).toBe(missingPut.text);
      texts.push((await api.readLink(plain, who)).text);
      if (who !== readTok) {
        for (const id of [gift, giftLoose]) {
          const put = await api.putLink(id, { tripId: t, lineId: null }, who);
          expect([put.status, put.text]).toEqual([404, missingPut.text]);
          const del = await api.deleteLink(id, who);
          expect([del.status, del.text]).toEqual([404, missingDelete.text]);
        }
        expect(await linkCount(giftLoose)).toBe(0);
        expect(await linkCount(gift)).toBe(1);
      }
      for (const text of texts) {
        expect(text).not.toContain('ZQ1AGIFT');
        expect(text).not.toContain('"merchant":"Gift"');
        expect(text).not.toContain('41.35');
      }
    }
  });

  it('T1A-I10 (gift masked, giver, and after reveal): the giver sees and sums the held charge; the recipient does from the reveal date and not again once it moves back', async () => {
    const t = await trip('I10');
    const plain = await txn({ amount: '30.15' });
    const gift = await txn({ amount: '41.35', token: 'ZQ1AGIFT' });
    const giftId = await seedGift([gift]);
    await linkRaw(t, null, plain);
    await linkRaw(t, null, gift);
    const giver = await api.detail(t, two);
    expect(giver.text).toContain('ZQ1AGIFT');
    expect(detailOf(giver)).toMatchObject({ actual: '71.50', chargeCount: 2 });
    expect(detailOf(await api.detail(t, owner))).toMatchObject({ actual: '30.15', chargeCount: 1 });
    await q('UPDATE gifts SET reveal_date = CURRENT_DATE - 1 WHERE id = $1', [giftId]);
    const revealed = await api.detail(t, owner);
    expect(revealed.text).toContain('ZQ1AGIFT');
    expect(detailOf(revealed)).toMatchObject({ actual: '71.50', chargeCount: 2 });
    expect(detailOf(await api.detail(t, three))).toMatchObject({ actual: '71.50', chargeCount: 2 });
    await q(`UPDATE gifts SET reveal_date = DATE '2099-12-31' WHERE id = $1`, [giftId]);
    const masked = await api.detail(t, owner);
    expect(masked.text).not.toContain('ZQ1AGIFT');
    expect(detailOf(masked)).toMatchObject({ actual: '30.15', chargeCount: 1 });
  });

  it('T1A-I11 (ineligible rows): hidden, transfer and untracked rows are refused and, if linked raw, dormant until eligible again; an excluded category still counts', async () => {
    const t = await trip('I11');
    const hidden = await txn({ amount: '1.00', hidden: true });
    const transfer = await txn({ amount: '2.00' });
    const group = (await one('INSERT INTO transfer_groups DEFAULT VALUES RETURNING id')).id;
    ownTransferGroups.push(group);
    await q('UPDATE transactions SET transfer_group_id = $1 WHERE id = $2', [group, transfer]);
    const untracked = await txn({ amount: '4.00', account: UNTRACKED });
    for (const id of [hidden, transfer, untracked]) {
      const r = await api.putLink(id, { tripId: t, lineId: null });
      expect([r.status, r.body.error?.code], String(id)).toEqual([400, 'INVALID_INPUT']);
      expect(await linkCount(id)).toBe(0);
      await linkRaw(t, null, id);
    }
    const dormant = detailOf(await api.detail(t));
    expect([dormant.charges, dormant.chargeCount, dormant.actual, dormant.unplaced]).toEqual([[], 0, '0.00', { actual: '0.00', chargeCount: 0 }]);
    await q('UPDATE transactions SET hidden = FALSE WHERE id = $1', [hidden]);
    await q('UPDATE transactions SET transfer_group_id = NULL WHERE id = $1', [transfer]);
    await q('UPDATE accounts SET track_transactions = TRUE WHERE id = $1', [UNTRACKED]);
    const back = detailOf(await api.detail(t));
    expect(back.charges.map((c) => c.transactionId).sort()).toEqual([hidden, transfer, untracked].sort());
    expect([back.actual, back.chargeCount]).toEqual(['7.00', 3]);
    // A category excluded from the budget does not matter here.
    await q(`INSERT INTO budget_categories (name, annual_budget, exclude_from_budget) VALUES ('ZQ1A Excluded', 0, TRUE)`);
    const excluded = await txn({ amount: '8.00', category: 'ZQ1A Excluded' });
    expect((await api.putLink(excluded, { tripId: t, lineId: null })).status).toBe(200);
    expect(detailOf(await api.detail(t))).toMatchObject({ actual: '15.00', chargeCount: 4 });
  });

  it('T1A-I12 (candidates): Travel, visible, eligible and on no trip, newest first by date then id, at most 100, never ranked by the trip\'s dates', async () => {
    const t = await trip('I12', 'month', '2099-02');
    const other = await trip('I12 Other');
    const ids: { id: number; date: string }[] = [];
    for (let i = 0; i < 101; i++) {
      const date = (await one(`SELECT (DATE '2099-01-01' + $1::int)::text AS d`, [i])).d as string;
      ids.push({ id: await txn({ amount: '1.00', date }), date });
    }
    // Two on the same day, so the id order is exercised.
    const twin = await txn({ amount: '1.00', date: ids[100].date });
    const onThis = await txn({ amount: '1.00', date: '2099-12-30' });
    const onOther = await txn({ amount: '1.00', date: '2099-12-30' });
    const dining = await txn({ amount: '1.00', date: '2099-12-31', category: 'Dining' });
    const hidden = await txn({ amount: '1.00', date: '2099-12-31', hidden: true });
    await linkRaw(t, null, onThis);
    await linkRaw(other, null, onOther);
    const r = await api.candidates(t);
    expect(r.status).toBe(200);
    const list = apiSuccessResponseSchema(TripCandidatesResponseSchema).parse(r.body).data.candidates;
    expect(list).toHaveLength(100);
    const got = list.map((c) => c.transactionId);
    for (const absent of [onThis, onOther, dining, hidden, ids[0].id, ids[1].id]) expect(got).not.toContain(absent);
    expect(got[0]).toBe(twin);
    expect(got[1]).toBe(ids[100].id);
    for (let i = 1; i < list.length; i++) {
      const [a, b] = [list[i - 1], list[i]];
      expect(a.date > b.date || (a.date === b.date && a.transactionId > b.transactionId)).toBe(true);
    }
    // A row inside the trip's month (February) comes after a newer one outside it.
    const inside = ids.find((x) => x.date === '2099-02-10')!.id;
    const newer = ids.find((x) => x.date === '2099-04-01')!.id;
    expect(got.indexOf(newer)).toBeLessThan(got.indexOf(inside));
    expect(list.every((c) => c.mappedCategory === 'Travel')).toBe(true);
    expect((await api.candidates(2 ** 30)).status).toBe(404);
  });

  it('T1A-I13 (deletion): a line delete leaves its charges unplaced; a trip delete removes lines and links, never a transaction, and leaves the roll-up short by its estimate', async () => {
    const t = await trip('I13', 'year', '2097');
    const keep = await line(t, 'ZQ1A keep', '33.00');
    const gone = await line(t, 'ZQ1A gone', '20.00');
    const c1 = await txn({ amount: '10.00' });
    const c2 = await txn({ amount: '5.00' });
    await linkRaw(t, gone, c1);
    await linkRaw(t, null, c2);
    const before = detailOf(await api.detail(t));
    const removed = await api.removeLine(t, gone);
    const after = detailOf(removed);
    expect(after.lines.map((l) => l.id)).toEqual([keep]);
    expect(after.unplaced).toEqual({ actual: '15.00', chargeCount: 2 });
    expect([after.actual, after.chargeCount]).toEqual([before.actual, before.chargeCount]);
    expect(after.estimate).toBe('33.00');

    // A line of another trip is the same 404 as an unknown one, and survives.
    const y = await trip('I13 Y');
    const yLine = await line(y, 'ZQ1A Y line', '1.00');
    expect((await api.removeLine(t, yLine)).status).toBe(404);
    expect((await api.patchLine(t, yLine, { label: 'ZQ1A moved' })).status).toBe(404);
    expect((await one('SELECT label FROM trip_lines WHERE id = $1', [yLine])).label).toBe('ZQ1A Y line');
    expect((await api.removeLine(t, 2 ** 30)).status).toBe(404);
    expect((await api.removeLine(2 ** 30, yLine)).status).toBe(404);

    const rollBefore = apiSuccessResponseSchema(TripRollupResponseSchema).parse((await api.rollup('2097')).body).data;
    const rows = async () => (await q('SELECT row_to_json(x)::text AS r FROM transactions x WHERE id = ANY($1) ORDER BY id', [[c1, c2]])).rows.map((r) => r.r);
    const rowsBefore = await rows();
    const del = await api.remove(t);
    expect([del.status, del.body.data]).toEqual([200, { id: t }]);
    expect(Number((await one('SELECT COUNT(*)::int AS n FROM trip_lines WHERE trip_id = $1', [t])).n)).toBe(0);
    expect(Number((await one('SELECT COUNT(*)::int AS n FROM trip_charges WHERE trip_id = $1', [t])).n)).toBe(0);
    expect(await rows()).toEqual(rowsBefore);
    expect(rowsBefore).toHaveLength(2);
    const rollAfter = apiSuccessResponseSchema(TripRollupResponseSchema).parse((await api.rollup('2097')).body).data;
    expect(rollAfter.planned).toBe(sumMoney([rollBefore.planned, '-33.00']));
    expect(rollAfter.tripCount).toBe(rollBefore.tripCount - 1);
    // A second delete, and an unknown id.
    expect((await api.remove(t)).status).toBe(404);
    expect((await api.detail(t)).status).toBe(404);
    // Removing a link from a visible row that has none: 200, nothing changed.
    const snap = await ledgerSnapshot();
    const none = await api.deleteLink(c1);
    expect([none.status, none.body.data]).toEqual([200, { link: null }]);
    expect(await ledgerSnapshot()).toEqual(snap);
  });

  it('T1A-I14 (validation and caps): malformed ids, 50 lines and no more, strict estimate text, and a PATCH that would break the period', async () => {
    for (const bad of ['abc', '0', '-1', '01', '1.5']) {
      for (const r of [await api.detail(bad), await api.candidates(bad), await api.readLink(bad), await api.remove(bad), await api.removeLine(bad, 1), await api.removeLine(1, bad)]) {
        expect([r.status, r.body.error?.code], bad).toEqual([400, 'INVALID_INPUT']);
      }
    }
    expect((await api.detail(2 ** 30)).status).toBe(404);
    expect((await api.readLink(2 ** 30)).status).toBe(404);

    const t = await trip('I14', 'month', '2099-03', '2099-04');
    for (let i = 1; i <= 50; i++) {
      const r = await api.addLine(t, { kind: 'other', label: `ZQ1A line ${i}`, estimate: '1' });
      expect(r.status, r.text).toBe(201);
    }
    const lineCount = async () => Number((await one('SELECT COUNT(*)::int AS n FROM trip_lines WHERE trip_id = $1', [t])).n);
    const fifty = await api.addLine(t, { kind: 'other', label: 'ZQ1A line 51', estimate: '1' });
    expect([fifty.status, fifty.body.error?.code]).toEqual([400, 'INVALID_INPUT']);
    expect(await lineCount()).toBe(50);
    expect(detailOf(await api.detail(t)).estimate).toBe('50.00');

    const u = await trip('I14 estimates');
    const grouped = ['1', '200'].join(',');
    for (const estimate of ['', '-1', '1e3', grouped, '1.005', 1200, '12345678901', '+5', ' 5']) {
      const r = await api.addLine(u, { kind: 'flight', label: 'ZQ1A est', estimate });
      expect([r.status, r.body.error?.code], String(estimate)).toEqual([400, 'INVALID_INPUT']);
    }
    expect(Number((await one('SELECT COUNT(*)::int AS n FROM trip_lines WHERE trip_id = $1', [u])).n)).toBe(0);
    for (const estimate of ['0', '1200', '1200.5', '1200.50', '9999999999.99']) {
      expect((await api.addLine(u, { kind: 'flight', label: 'ZQ1A est', estimate })).status, estimate).toBe(201);
    }
    const estimates = detailOf(await api.detail(u)).lines.map((l) => l.estimate);
    expect(estimates).toEqual(['0.00', '1200.00', '1200.50', '1200.50', '9999999999.99']);

    const stored = async () => (await one('SELECT row_to_json(t)::text AS r FROM trips t WHERE id = $1', [t])).r;
    const was = await stored();
    for (const body of [{ end: '2099-02' }, { precision: 'day', start: '2099-03', end: '2099-04' }, { precision: 'year' }, { start: '2099-03-01' }, {}]) {
      const r = await api.patch(t, body);
      expect([r.status, r.body.error?.code], JSON.stringify(body)).toEqual([400, 'INVALID_INPUT']);
      expect(await stored()).toBe(was);
    }
    const ok = detailOf(await api.patch(t, { precision: 'day', start: '2099-03-01', end: '2099-03-01', note: 'ZQ1A x' }));
    expect([ok.precision, ok.periodLabel, ok.note]).toEqual(['day', 'Mar 1, 2099', 'ZQ1A x']);
    expect((await api.patch(2 ** 30, { name: 'ZQ1A x' })).status).toBe(404);
    // A create in two precisions, a non-calendar day, an end before the start, a year below the period floor (TV1a
    // amendment A0d moved the floor from 2000 to 1900, so the out-of-range year here is 1899; the roll-up keeps 2000).
    for (const body of [{ name: 'ZQ1A b', precision: 'month', start: '2027-04-15', end: '2027-04-15' }, { name: 'ZQ1A b', precision: 'day', start: '2027-02-30', end: '2027-02-30' },
      { name: 'ZQ1A b', precision: 'year', start: '2028', end: '2027' }, { name: 'ZQ1A b', precision: 'year', start: '1899', end: '1899' }, { name: '', precision: 'year', start: '2027', end: '2027' }]) {
      expect((await api.create(body)).status, JSON.stringify(body)).toBe(400);
    }
  });

  it('T1A-I15 (auth): no credential is 401 everywhere; a read-scope token reads and is refused every write with nothing changed; the second user is a peer', async () => {
    const t = await trip('I15');
    const l = await line(t, 'ZQ1A I15 line', '9.00');
    const row = await txn({ amount: '3.00' });
    await linkRaw(t, l, row);
    const reads = [
      () => api.list('upcoming', readTok), () => api.detail(t, readTok), () => api.rollup('2099', readTok),
      () => api.candidates(t, readTok), () => api.readLink(row, readTok),
    ];
    for (const r of reads) expect((await r()).status).toBe(200);
    const writes = (who: Who) => [
      () => api.create({ name: 'ZQ1A I15 new', precision: 'year', start: '2099', end: '2099' }, who),
      () => api.patch(t, { name: 'ZQ1A I15 renamed' }, who),
      () => api.remove(t, who),
      () => api.addLine(t, { kind: 'other', label: 'ZQ1A x', estimate: '1' }, who),
      () => api.patchLine(t, l, { label: 'ZQ1A y' }, who),
      () => api.removeLine(t, l, who),
      () => api.putLink(row, { tripId: t, lineId: null }, who),
      () => api.deleteLink(row, who),
    ];
    const before = await tripSnapshot();
    expect(before.length).toBe(3);
    for (const w of writes(readTok)) {
      const r = await w();
      expect([r.status, r.body.error?.code]).toEqual([403, 'INSUFFICIENT_SCOPE']);
      expect(await tripSnapshot()).toEqual(before);
    }
    const anonymous = [
      () => api.list('upcoming', null), () => api.detail(t, null), () => api.rollup('2099', null), () => api.candidates(t, null), () => api.readLink(row, null),
      ...writes(null),
    ];
    for (const a of anonymous) {
      const r = await a();
      expect([r.status, r.body.error?.code]).toEqual([401, 'UNAUTHENTICATED']);
    }
    expect(await tripSnapshot()).toEqual(before);
    // The second user reads and edits the owner's trip.
    expect(detailOf(await api.detail(t, two)).charges.map((c) => c.transactionId)).toEqual([row]);
    expect(detailOf(await api.patch(t, { name: 'ZQ1A I15 by two' }, two)).name).toBe('ZQ1A I15 by two');
    expect((await api.putLink(row, { tripId: t, lineId: null }, two)).status).toBe(200);
  });

  it('T1A-I16 (no side effects): no call writes a ledger row or a budget category, and the picker lists Upcoming first, capped', async () => {
    const up = await trip('I16 Up');
    const past = await trip('I16 Past', 'year', '2001');
    const l = await line(up, 'ZQ1A I16 line', '5.00');
    const row = await txn({ amount: '7.00' });
    const loose = await txn({ amount: '8.00' });
    const ops = await one(`INSERT INTO budget_categories (name, annual_budget, landscape) VALUES ('Travel', 50.00, 'operational') RETURNING id`);
    ownBudgetRows.push(ops.id);
    const snap = await ledgerSnapshot();
    const calls: (() => Promise<Answer>)[] = [
      () => api.list('upcoming'), () => api.list('past'), () => api.rollup('2099'), () => api.detail(up),
      () => api.candidates(up), () => api.putLink(row, { tripId: up, lineId: l }), () => api.putLink(row, { tripId: past, lineId: null }),
      () => api.putLink(loose, { tripId: up, lineId: null }), () => api.readLink(row), () => api.deleteLink(row),
      () => api.addLine(up, { kind: 'tickets', label: 'ZQ1A tickets', estimate: '3' }), () => api.patchLine(up, l, { estimate: '6' }),
      () => api.patch(up, { note: 'ZQ1A n' }), () => api.removeLine(up, l), () => api.create({ name: 'ZQ1A I16 New', precision: 'year', start: '2098', end: '2098' }),
      () => api.remove(past),
    ];
    for (const c of calls) {
      const r = await c();
      expect(r.status, r.text).toBeLessThan(300);
      expect(await ledgerSnapshot()).toEqual(snap);
    }
    const options = apiSuccessResponseSchema(TripLinkReadResponseSchema).parse((await api.readLink(loose)).body).data.options;
    expect(options.length).toBeLessThanOrEqual(200);
    const firstPast = options.findIndex((o) => o.tab === 'past');
    if (firstPast >= 0) expect(options.slice(firstPast).every((o) => o.tab === 'past')).toBe(true);
    expect(options.some((o) => o.id === up && o.tab === 'upcoming')).toBe(true);
  });
});
