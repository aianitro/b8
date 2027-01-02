// TR1b — trip suggestions and "Not this trip" dismissals through the real handlers, store and Postgres
// (T1B-I1 to I14): what is suggested and what is not, the window's edges at every precision, order,
// cap and count, dismissing (idempotent, per trip, undoable, untouched by a hand link), the database's
// own invariants and cascades, gift masking for the recipient and a third user, the refusal order, ids,
// auth, and that no call writes the ledger, the budget, or a trip's lines and links.
//
// TIER 2, collected by `vitest.integration.config.mts`, in the pattern of `./trips.test.ts`: the owner
// signs in through the real passkey path, a second and a third user through invitations, a read-scope
// token comes from `createPersonalToken`, and handlers are called directly with a `NextRequest`. Every
// row is seeded raw, so each case holds exactly the state under test.
//
// DATES ARE FIXED LITERALS FAR FROM ANY CLOCK — charges in 2091 to 2096 (and 2001 for the one Past
// trip) — so the exact list equalities below never depend on today. The boundary arithmetic itself is
// proven by the pure tests (`lib/domain/tripWindow.test.ts`). The one exception is a gift's reveal date,
// which IS relative to Postgres's calendar, because masking is "until the reveal date" by definition.
//
// EVERYTHING IS FABRICATED: trips named `ZQ1B …`, accounts `zq1b_…`, merchant tokens `ZQ1BPLAIN` and
// `ZQ1BGIFT`, figures below a thousand, and no dollar sign before a digit (acceptance #23).
//
// CLEANUP IS OF THIS SUITE'S OWN ROWS, in foreign-key order, before every case and after the last. A
// `Travel` budget row made by I1 is removed by id, because TR1a's suite refuses to start beside one.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { createTestAuthenticator } from '@/lib/webauthnTestFixtures';
import {
  TripCandidatesResponseSchema, TripDetailSchema, TripDismissalResponseSchema, TripListResponseSchema,
  TripSuggestionsResponseSchema, type TripSuggestionsResponse,
} from '@b8/contracts/trips';
import { apiSuccessResponseSchema } from '@b8/contracts/envelope';
import {
  bearer, bootstrapOwner, cookie, enrolSecondUser, invitationHeader, invite, ORIGIN, register, resetAuth,
  sessionTokenFrom, userIdOf, type EnrolledUser,
} from '../auth/secondUserTestKit';
import * as tripsRoute from './route';
import * as tripRoute from './[id]/route';
import * as candidatesRoute from './[id]/candidates/route';
import * as suggestionsRoute from './[id]/suggestions/route';
import * as dismissalRoute from './[id]/dismissals/[transactionId]/route';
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

type Id = number | string;
const api = {
  suggest: (id: Id, who: Who = owner) => call(suggestionsRoute.GET, 'GET', `/api/v1/trips/${id}/suggestions`, who, { id: String(id) }),
  dismiss: (id: Id, txn: Id, who: Who = owner) =>
    call(dismissalRoute.PUT, 'PUT', `/api/v1/trips/${id}/dismissals/${txn}`, who, { id: String(id), transactionId: String(txn) }),
  undismiss: (id: Id, txn: Id, who: Who = owner) =>
    call(dismissalRoute.DELETE, 'DELETE', `/api/v1/trips/${id}/dismissals/${txn}`, who, { id: String(id), transactionId: String(txn) }),
  candidates: (id: Id, who: Who = owner) => call(candidatesRoute.GET, 'GET', `/api/v1/trips/${id}/candidates`, who, { id: String(id) }),
  detail: (id: Id, who: Who = owner) => call(tripRoute.GET, 'GET', `/api/v1/trips/${id}`, who, { id: String(id) }),
  removeTrip: (id: Id, who: Who = owner) => call(tripRoute.DELETE, 'DELETE', `/api/v1/trips/${id}`, who, { id: String(id) }),
  list: (tab: string, who: Who = owner) => call(tripsRoute.GET, 'GET', `/api/v1/trips?tab=${tab}`, who),
  putLink: (txn: Id, body: unknown, who: Who = owner) => call(linkRoute.PUT, 'PUT', `/api/v1/transactions/${txn}/trip`, who, { id: String(txn) }, body),
  deleteLink: (txn: Id, who: Who = owner) => call(linkRoute.DELETE, 'DELETE', `/api/v1/transactions/${txn}/trip`, who, { id: String(txn) }),
};

/** A 200 suggestions body, parsed with the contract schema. */
const sugOf = (a: Answer): TripSuggestionsResponse => {
  expect(a.status, a.text).toBe(200);
  return apiSuccessResponseSchema(TripSuggestionsResponseSchema).parse(a.body).data;
};
const sug = async (id: number, who: Who = owner) => sugOf(await api.suggest(id, who));
const ids = (list: { transactionId: number }[]) => list.map((c) => c.transactionId);

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const ACCT = 'zq1b_acct';
const UNTRACKED = 'zq1b_acct_untracked';
const CAPITAL = 'zq1b_acct_capital';
const ZQ_TXNS = `SELECT id FROM transactions WHERE account_id LIKE 'zq1b%'`;
const q = (text: string, values: unknown[] = []) => db.query(text, values);
const one = async (text: string, values: unknown[] = []) => (await q(text, values)).rows[0];
let seq = 0;
const ownBudgetRows: number[] = [];
const ownTransferGroups: number[] = [];

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trip_dismissals WHERE transaction_id IN (${ZQ_TXNS}) OR trip_id IN (SELECT id FROM trips WHERE name LIKE 'ZQ1B%')`);
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (${ZQ_TXNS})`);
  await q(`DELETE FROM trips WHERE name LIKE 'ZQ1B%'`);
  await q(`DELETE FROM gift_transactions WHERE transaction_id IN (${ZQ_TXNS})`);
  await q(`DELETE FROM gifts WHERE merchant LIKE 'ZQ1B%'`);
  await q(`DELETE FROM transactions WHERE account_id LIKE 'zq1b%'`);
  if (ownTransferGroups.length) await q('DELETE FROM transfer_groups WHERE id = ANY($1)', [ownTransferGroups.splice(0)]);
  if (ownBudgetRows.length) await q('DELETE FROM budget_categories WHERE id = ANY($1)', [ownBudgetRows.splice(0)]);
  await q(`DELETE FROM accounts WHERE id LIKE 'zq1b%'`);
  await q(`INSERT INTO accounts (id, name, type, mask, access_token, track_transactions, landscape) VALUES
             ($1, 'ZQ1B Card', 'credit', 'QMSK', 'zq1b-secret-access-token', TRUE, 'operational'),
             ($2, 'ZQ1B Untracked Card', 'credit', NULL, NULL, FALSE, 'operational'),
             ($3, 'ZQ1B Brokerage', 'investment', NULL, NULL, TRUE, 'capital')`, [ACCT, UNTRACKED, CAPITAL]);
}

/** A ledger row, seeded raw. Its text fields carry `token`, its raw Plaid object a canary. */
async function txn(o: { amount?: string; date: string; token?: string; category?: string | null; account?: string; hidden?: boolean }): Promise<number> {
  const token = o.token ?? 'ZQ1BPLAIN';
  return (await one(
    `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category, hidden, plaid_raw)
     VALUES ($1, $2, $3::date, $4::numeric, $5, $6, $7, $8, $9::jsonb) RETURNING id`,
    [`zq1b-${++seq}-${Math.random()}`, o.account ?? ACCT, o.date, o.amount ?? '10.00', `${token} POS`, `${token} Goods`,
      o.category === undefined ? 'Travel' : o.category, o.hidden ?? false, JSON.stringify({ zq: 'ZQ1BRAWCANARY' })])).id;
}
const trip = async (name: string, precision: string, start: string, end = start): Promise<number> =>
  (await one('INSERT INTO trips (name, precision, start_text, end_text) VALUES ($1, $2, $3, $4) RETURNING id', [`ZQ1B ${name}`, precision, start, end])).id;
const line = async (tripId: number, label: string, estimate: string): Promise<number> =>
  (await one(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ($1, 'hotel', $2, $3::numeric) RETURNING id`, [tripId, label, estimate])).id;
const linkRaw = (tripId: number, lineId: number | null, transactionId: number) =>
  q('INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ($1, $2, $3)', [tripId, lineId, transactionId]);
const dismissRaw = (tripId: number, transactionId: number) =>
  q('INSERT INTO trip_dismissals (trip_id, transaction_id) VALUES ($1, $2)', [tripId, transactionId]);
const pairCount = async (tripId: number, transactionId: number) =>
  Number((await one('SELECT COUNT(*)::int AS n FROM trip_dismissals WHERE trip_id = $1 AND transaction_id = $2', [tripId, transactionId])).n);
const rowCountFor = async (transactionId: number) =>
  Number((await one('SELECT COUNT(*)::int AS n FROM trip_dismissals WHERE transaction_id = $1', [transactionId])).n);
async function transferOf(transactionId: number): Promise<void> {
  const group = (await one('INSERT INTO transfer_groups DEFAULT VALUES RETURNING id')).id;
  ownTransferGroups.push(group);
  await q('UPDATE transactions SET transfer_group_id = $1 WHERE id = $2', [group, transactionId]);
}
/** `n` days after `day`, by Postgres's calendar (fixture dates only; the window is the pure code's). */
const plus = async (day: string, n: number): Promise<string> => (await one(`SELECT ($1::date + $2::int)::text AS d`, [day, n])).d;

/** The whole dismissal table, as text. */
const dismissalSnapshot = async () =>
  (await q('SELECT row_to_json(d)::text AS r FROM trip_dismissals d ORDER BY trip_id, transaction_id')).rows.map((r) => r.r);
/** The suite's ledger rows, every budget category, and the suite's trips' lines and links, as text. */
async function sideSnapshot() {
  const rows = async (sql: string) => (await q(sql)).rows.map((r) => r.r);
  return {
    transactions: await rows(`SELECT row_to_json(x)::text AS r FROM transactions x WHERE account_id LIKE 'zq1b%' ORDER BY id`),
    budget: await rows('SELECT row_to_json(x)::text AS r FROM budget_categories x ORDER BY id'),
    charges: await rows(`SELECT row_to_json(c)::text AS r FROM trip_charges c JOIN trips t ON t.id = c.trip_id WHERE t.name LIKE 'ZQ1B%' ORDER BY c.id`),
    lines: await rows(`SELECT row_to_json(l)::text AS r FROM trip_lines l JOIN trips t ON t.id = l.trip_id WHERE t.name LIKE 'ZQ1B%' ORDER BY l.id`),
  };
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
     VALUES ($1, $2, 'ZQ1BGIFT', CURRENT_DATE - 10, CURRENT_DATE - 9, DATE '2099-12-31', 'matched') RETURNING id`,
    [two.userId, owner.userId])).id as number;
  for (const r of rows) {
    await q('INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied) VALUES ($1, $2, NULL, FALSE)', [r, id]);
  }
  return id;
}

/**
 * One window case: a trip, one charge on each listed day, and the exact in/out split and window text.
 * The days are given oldest first; `inside` marks the ones the window must hold.
 */
async function edgeCase(name: string, precision: string, start: string, end: string, window: [string, string], days: [string, boolean][]): Promise<void> {
  await clearWorld();
  const t = await trip(name, precision, start, end);
  const seeded: { id: number; date: string; inside: boolean }[] = [];
  for (const [date, inside] of days) seeded.push({ id: await txn({ date }), date, inside });
  const s = await sug(t);
  expect({ name, from: s.windowFrom, to: s.windowTo }).toEqual({ name, from: window[0], to: window[1] });
  const expected = seeded.filter((x) => x.inside).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id)).map((x) => x.id);
  expect({ name, got: ids(s.suggestions), total: s.total }).toEqual({ name, got: expected, total: expected.length });
}

beforeAll(async () => {
  for (const m of ['log', 'info', 'warn', 'debug'] as const) vi.spyOn(console, m).mockImplementation(() => {});
  await resetAuth();
  owner = await bootstrapOwner();
  two = await enrolSecondUser(owner.token);
  three = await enrolThird(owner.token);
  readTok = { bearer: (await createPersonalToken({ label: 'zq1b read', scope: 'read', userId: owner.userId })).token };
}, 60_000);
beforeEach(clearWorld);
afterAll(async () => {
  await clearWorld();
  await q(`DELETE FROM accounts WHERE id LIKE 'zq1b%'`);
  await resetAuth();
  vi.restoreAllMocks();
});

// ─── The cases ─────────────────────────────────────────────────────────────────────────────────

describe('trip suggestions (TR1b)', () => {
  it('T1B-I1 (what is suggested): exact Travel, visible, eligible, on no trip and in the window; landscape and exclude_from_budget are not consulted', async () => {
    const up = await trip('I1 Up', 'month', '2094-04');
    const other = await trip('I1 Other', 'month', '2094-04');
    const past = await trip('I1 Past', 'year', '2001');
    const pastCharge = await txn({ date: '2001-06-15' });
    // A Travel category excluded from the budget: still suggested.
    const excluded = await one(`INSERT INTO budget_categories (name, annual_budget, landscape, exclude_from_budget) VALUES ('Travel', 0, 'operational', TRUE) RETURNING id`);
    ownBudgetRows.push(excluded.id);
    const ok = await txn({ date: '2094-04-10' });
    const capital = await txn({ date: '2094-04-11', account: CAPITAL });
    const notSuggested = {
      lower: await txn({ date: '2094-04-12', category: 'travel' }),
      space: await txn({ date: '2094-04-12', category: 'Travel ' }),
      dining: await txn({ date: '2094-04-12', category: 'Dining' }),
      none: await txn({ date: '2094-04-12', category: null }),
      hidden: await txn({ date: '2094-04-12', hidden: true }),
      transfer: await txn({ date: '2094-04-12' }),
      untracked: await txn({ date: '2094-04-12', account: UNTRACKED }),
      onOther: await txn({ date: '2094-04-12' }),
      onThis: await txn({ date: '2094-04-12' }),
      outside: await txn({ date: '2094-05-08' }),
    };
    await transferOf(notSuggested.transfer);
    await linkRaw(other, null, notSuggested.onOther);
    await linkRaw(up, null, notSuggested.onThis);

    const r = await api.suggest(up);
    const s = sugOf(r);
    expect(Object.keys(r.body.data as object).sort()).toEqual(['dismissed', 'suggestions', 'total', 'windowFrom', 'windowTo']);
    expect([s.windowFrom, s.windowTo]).toEqual(['2093-04-01', '2094-05-07']);
    expect(ids(s.suggestions)).toEqual([capital, ok]);
    expect([s.total, s.dismissed]).toEqual([2, []]);
    expect(s.suggestions[1]).toEqual({ transactionId: ok, date: '2094-04-10', amount: '10.00', merchant: 'ZQ1BPLAIN Goods', mappedCategory: 'Travel' });
    for (const secret of ['plaid_raw', 'ZQ1BRAWCANARY', 'zq1b-secret-access-token', 'QMSK', 'access_token']) expect(r.text).not.toContain(secret);
    // The other trip of the same month gets the same suggestions (its own link excluded, as is this trip's).
    expect(ids((await sug(other)).suggestions)).toEqual([capital, ok]);
    // A Past trip gets suggestions too.
    const pastDetail = apiSuccessResponseSchema(TripDetailSchema).parse((await api.detail(past)).body).data;
    expect(pastDetail.tab).toBe('past');
    const p = await sug(past);
    expect([p.windowFrom, p.windowTo, ids(p.suggestions), p.total]).toEqual(['2000-01-01', '2002-01-07', [pastCharge], 1]);
    const upDetail = apiSuccessResponseSchema(TripDetailSchema).parse((await api.detail(up)).body).data;
    expect(upDetail.tab).toBe('upcoming');
  });

  it('T1B-I2 (window edges, day precision): twelve calendar months before, seven days after, both ends inclusive, the leap day clamped', async () => {
    await edgeCase('I2a', 'day', '2093-06-10', '2093-06-12', ['2092-06-10', '2093-06-19'],
      [['2092-06-09', false], ['2092-06-10', true], ['2093-06-19', true], ['2093-06-20', false]]);
    await edgeCase('I2b', 'day', '2096-03-01', '2096-03-03', ['2095-03-01', '2096-03-10'],
      [['2095-02-28', false], ['2095-03-01', true], ['2096-03-10', true], ['2096-03-11', false]]);
    await edgeCase('I2c', 'day', '2096-02-29', '2096-02-29', ['2095-02-28', '2096-03-07'],
      [['2095-02-27', false], ['2095-02-28', true], ['2096-03-07', true], ['2096-03-08', false]]);
  });

  it('T1B-I3 (window edges, month and year precision): first and last day of the unit, month, year and leap ends', async () => {
    await edgeCase('I3a', 'month', '2094-04', '2094-04', ['2093-04-01', '2094-05-07'],
      [['2093-03-31', false], ['2093-04-01', true], ['2094-05-07', true], ['2094-05-08', false]]);
    await edgeCase('I3b', 'year', '2095', '2095', ['2094-01-01', '2096-01-07'],
      [['2093-12-31', false], ['2094-01-01', true], ['2096-01-07', true], ['2096-01-08', false]]);
    await edgeCase('I3c', 'day', '2092-02-20', '2092-02-22', ['2091-02-20', '2092-02-29'],
      [['2091-02-19', false], ['2091-02-20', true], ['2092-02-29', true], ['2092-03-01', false]]);
    await edgeCase('I3d', 'month', '2093-11', '2094-01', ['2092-11-01', '2094-02-07'],
      [['2092-10-31', false], ['2092-11-01', true], ['2094-02-07', true], ['2094-02-08', false]]);
  });

  it('T1B-I4 (order, cap, total, sign): newest first by date then id, 25 shown, total before the cap, a refund unchanged, empty is [] and 0', async () => {
    const t = await trip('I4', 'month', '2095-06');
    const rows: { id: number; date: string }[] = [];
    for (let i = 0; i < 25; i++) {
      const date = await plus('2095-06-10', i);
      rows.push({ id: await txn({ date, amount: i === 12 ? '-40.00' : '10.00' }), date });
    }
    // A second row on the newest date: the id decides between the two.
    const twin = await txn({ date: rows[24].date });
    const s = await sug(t);
    expect(s.total).toBe(26);
    expect(s.suggestions).toHaveLength(25);
    const got = ids(s.suggestions);
    expect(got[0]).toBe(twin);
    expect(got[1]).toBe(rows[24].id);
    expect(got).not.toContain(rows[0].id);
    expect(got).toEqual([twin, ...rows.slice(1).reverse().map((r) => r.id)]);
    // A newer row dated after the trip (July) comes before an older one inside it (June).
    const july = rows.find((r) => r.date === '2095-07-04')!.id;
    const june = rows.find((r) => r.date === '2095-06-15')!.id;
    expect(got.indexOf(july)).toBeLessThan(got.indexOf(june));
    expect(s.suggestions.find((c) => c.transactionId === rows[12].id)?.amount).toBe('-40.00');
    // Exactly 25 qualifying: total 25, nothing held back.
    await q('UPDATE transactions SET hidden = TRUE WHERE id = $1', [rows[0].id]);
    const exact = await sug(t);
    expect([exact.total, exact.suggestions.length]).toEqual([25, 25]);
    // None in the window: empty, not null.
    const empty = await sug(await trip('I4 Empty', 'day', '2096-10-10'));
    expect([empty.suggestions, empty.total, empty.dismissed]).toEqual([[], 0, []]);
  });

  it('T1B-I5 (dismiss): idempotent and race-safe, the charge moves to dismissed, the candidates list is byte-identical, and a hand link keeps the dismissal', async () => {
    const t = await trip('I5', 'month', '2093-08');
    const a = await txn({ date: '2093-08-05' });
    const b = await txn({ date: '2093-08-06' });
    const c = await txn({ date: '2093-08-07' });
    const candidatesBefore = (await api.candidates(t)).text;
    expect(ids(apiSuccessResponseSchema(TripCandidatesResponseSchema).parse(JSON.parse(candidatesBefore)).data.candidates)).toEqual([c, b, a]);
    expect((await sug(t)).total).toBe(3);
    const put = await api.dismiss(t, b);
    expect(put.status).toBe(200);
    expect(put.body).toEqual({ success: true, data: { tripId: t, transactionId: b, dismissed: true } });
    expect(TripDismissalResponseSchema.parse(put.body.data)).toEqual({ tripId: t, transactionId: b, dismissed: true });
    const after = await sug(t);
    expect([ids(after.suggestions), after.total, ids(after.dismissed)]).toEqual([[c, a], 2, [b]]);
    expect((await api.candidates(t)).text).toBe(candidatesBefore);
    // A repeat, then five at once: 200 each, one row.
    expect((await api.dismiss(t, b)).status).toBe(200);
    expect(await pairCount(t, b)).toBe(1);
    const burst = await Promise.all(Array.from({ length: 5 }, () => api.dismiss(t, b)));
    expect(burst.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect(await pairCount(t, b)).toBe(1);
    // Still added by hand, and the dismissal stays.
    expect((await api.putLink(b, { tripId: t, lineId: null })).status).toBe(200);
    expect(apiSuccessResponseSchema(TripDetailSchema).parse((await api.detail(t)).body).data.charges.map((x) => x.transactionId)).toEqual([b]);
    expect(await pairCount(t, b)).toBe(1);
  });

  it('T1B-I6 (per trip, and what a link does): a dismissal for A leaves B alone; a placed charge is in no list; unplaced, it returns to dismissed', async () => {
    const A = await trip('I6 A', 'month', '2092-05');
    const B = await trip('I6 B', 'month', '2092-06');
    const x = await txn({ date: '2092-05-20' });
    expect((await api.dismiss(A, x)).status).toBe(200);
    let [sa, sb] = [await sug(A), await sug(B)];
    expect([ids(sa.suggestions), ids(sa.dismissed), ids(sb.suggestions), ids(sb.dismissed)]).toEqual([[], [x], [x], []]);
    expect((await api.dismiss(B, x)).status).toBe(200);
    expect([await pairCount(A, x), await pairCount(B, x)]).toEqual([1, 1]);
    expect((await api.putLink(x, { tripId: B, lineId: null })).status).toBe(200);
    [sa, sb] = [await sug(A), await sug(B)];
    expect([ids(sa.suggestions), ids(sa.dismissed), ids(sb.suggestions), ids(sb.dismissed)]).toEqual([[], [], [], []]);
    expect((await api.deleteLink(x)).status).toBe(200);
    [sa, sb] = [await sug(A), await sug(B)];
    expect([ids(sa.suggestions), ids(sa.dismissed), ids(sb.suggestions), ids(sb.dismissed)]).toEqual([[], [x], [], [x]]);
    expect([await pairCount(A, x), await pairCount(B, x)]).toEqual([1, 1]);
  });

  it('T1B-I7 (undo): DELETE brings the charge back, is idempotent, changes nothing when nothing was dismissed, and touches no other trip', async () => {
    const A = await trip('I7 A', 'month', '2092-09');
    const B = await trip('I7 B', 'month', '2092-10');
    const x = await txn({ date: '2092-09-15' });
    const y = await txn({ date: '2092-09-16' });
    await api.dismiss(A, x);
    await api.dismiss(B, x);
    const del = await api.undismiss(A, x);
    expect(del.status).toBe(200);
    expect(del.body).toEqual({ success: true, data: { tripId: A, transactionId: x, dismissed: false } });
    const s = await sug(A);
    expect([ids(s.suggestions), ids(s.dismissed)]).toEqual([[y, x], []]);
    expect(await pairCount(A, x)).toBe(0);
    expect((await api.undismiss(A, x)).status).toBe(200);
    expect(await pairCount(A, x)).toBe(0);
    const before = await dismissalSnapshot();
    const never = await api.undismiss(A, y);
    expect([never.status, never.body.data]).toEqual([200, { tripId: A, transactionId: y, dismissed: false }]);
    expect(await dismissalSnapshot()).toEqual(before);
    expect(await pairCount(B, x)).toBe(1);
  });

  it('T1B-I8 (cascade): a trip delete takes only its own dismissals; a transaction delete takes its dismissals without error; no ledger row changes', async () => {
    const A = await trip('I8 A', 'month', '2091-09');
    const B = await trip('I8 B', 'month', '2091-10');
    const x = await txn({ date: '2091-09-10' });
    const linked = await txn({ date: '2091-09-11' });
    const y = await txn({ date: '2091-09-12' });
    await linkRaw(A, null, linked);
    await dismissRaw(A, x);
    await dismissRaw(A, linked);
    await dismissRaw(B, x);
    await dismissRaw(B, y);
    const rowsOf = async (list: number[]) => (await q('SELECT row_to_json(t)::text AS r FROM transactions t WHERE id = ANY($1) ORDER BY id', [list])).rows.map((r) => r.r);
    const ledgerBefore = await rowsOf([x, linked, y]);
    expect((await api.removeTrip(A)).status).toBe(200);
    expect(Number((await one('SELECT COUNT(*)::int AS n FROM trip_dismissals WHERE trip_id = $1', [A])).n)).toBe(0);
    expect([await pairCount(B, x), await pairCount(B, y)]).toEqual([1, 1]);
    expect(await rowsOf([x, linked, y])).toEqual(ledgerBefore);
    // A sync removal of a dismissed row: no error, its dismissals go, nothing else does.
    await q('DELETE FROM transactions WHERE id = $1', [x]);
    expect(await rowCountFor(x)).toBe(0);
    expect(await pairCount(B, y)).toBe(1);
    expect(await rowsOf([linked, y])).toEqual(ledgerBefore.slice(1));
  });

  it('T1B-I9 (database invariants, household-wide): the pair is unique, both keys must exist, no user column, and either person\'s dismissal applies to both', async () => {
    const t = await trip('I9', 'month', '2091-03');
    const x = await txn({ date: '2091-03-03' });
    await dismissRaw(t, x);
    const codeOf = async (work: Promise<unknown>) => work.then(() => 'none', (e: { code?: string }) => e.code);
    expect(await codeOf(dismissRaw(t, x))).toBe('23505');
    expect(await codeOf(dismissRaw(2 ** 30, x))).toBe('23503');
    expect(await codeOf(dismissRaw(t, 2 ** 30))).toBe('23503');
    const columns = (await q(`SELECT column_name FROM information_schema.columns WHERE table_name = 'trip_dismissals' ORDER BY column_name`)).rows.map((r) => r.column_name);
    expect(columns).toEqual(['created_at', 'transaction_id', 'trip_id']);
    expect(Number((await one(`SELECT COUNT(*)::int AS n FROM information_schema.columns WHERE table_name = 'trip_dismissals' AND column_name IN ('user_id', 'created_by', 'viewer_id')`)).n)).toBe(0);
    await q('DELETE FROM trip_dismissals WHERE trip_id = $1', [t]);
    // Peers: the owner dismisses, the second user sees it dismissed and undoes it for both.
    expect((await api.dismiss(t, x, owner)).status).toBe(200);
    const seenByTwo = await sug(t, two);
    expect([ids(seenByTwo.suggestions), ids(seenByTwo.dismissed)]).toEqual([[], [x]]);
    expect((await api.undismiss(t, x, two)).status).toBe(200);
    const seenByOwner = await sug(t, owner);
    expect([ids(seenByOwner.suggestions), ids(seenByOwner.dismissed)]).toEqual([[x], []]);
  });

  it('T1B-I10 (gift masked): the held row is never suggested, counted, listed as dismissed or dismissable for the recipient or a third user; the giver sees it; masking is read-time', async () => {
    const t = await trip('I10', 'month', '2091-07');
    const plain = await txn({ date: '2091-07-03' });
    const gift = await txn({ date: '2091-07-04', token: 'ZQ1BGIFT' });
    const giftId = await seedGift([gift]);
    const unknownTxn = await api.dismiss(t, 2 ** 30);
    expect(unknownTxn.status).toBe(404);
    for (const who of [owner, three]) {
      const r = await api.suggest(t, who);
      const s = sugOf(r);
      expect([ids(s.suggestions), s.total, ids(s.dismissed)]).toEqual([[plain], 1, []]);
      expect(r.text).not.toContain('ZQ1BGIFT');
      const put = await api.dismiss(t, gift, who);
      const del = await api.undismiss(t, gift, who);
      const unknownBoth = await api.dismiss(2 ** 30, gift, who);
      expect([put.status, del.status, unknownBoth.status]).toEqual([404, 404, 404]);
      expect(put.text).toBe(unknownTxn.text);
      expect(del.text).toBe(unknownTxn.text);
      expect(unknownBoth.text).toBe(unknownTxn.text);
      for (const a of [put, del, unknownBoth]) expect(a.text).not.toContain('ZQ1BGIFT');
      expect(await rowCountFor(gift)).toBe(0);
    }
    const giver = await api.suggest(t, two);
    const g = sugOf(giver);
    expect([ids(g.suggestions), g.total]).toEqual([[gift, plain], 2]);
    expect(giver.text).toContain('ZQ1BGIFT');
    // The giver dismisses it: nothing changes for the recipient.
    const recipientBefore = (await api.suggest(t, owner)).text;
    expect((await api.dismiss(t, gift, two)).status).toBe(200);
    expect((await api.suggest(t, owner)).text).toBe(recipientBefore);
    expect((await api.suggest(t, three)).text).toBe(recipientBefore);
    // Revealed: the recipient sees it, dismissed (the giver's dismissal is household-wide).
    await q('UPDATE gifts SET reveal_date = CURRENT_DATE - 1 WHERE id = $1', [giftId]);
    const revealed = await sug(t, owner);
    expect([ids(revealed.suggestions), ids(revealed.dismissed), revealed.total]).toEqual([[plain], [gift], 1]);
    // Moved back: masked again, out of the recipient's dismissed list.
    await q(`UPDATE gifts SET reveal_date = DATE '2099-12-31' WHERE id = $1`, [giftId]);
    const remasked = await api.suggest(t, owner);
    expect(remasked.text).toBe(recipientBefore);
    expect(ids(sugOf(remasked).dismissed)).toEqual([]);
  });

  it('T1B-I11 (ineligible and refusal order): hidden, transfer and untracked rows are 400 and store nothing; dormant dismissals return when the row qualifies; 404 before 400; no category rule', async () => {
    const t = await trip('I11', 'month', '2092-12');
    const hidden = await txn({ date: '2092-12-05', hidden: true });
    const transfer = await txn({ date: '2092-12-06' });
    await transferOf(transfer);
    const untracked = await txn({ date: '2092-12-07', account: UNTRACKED });
    const refiled = await txn({ date: '2092-12-08' });
    for (const id of [hidden, transfer, untracked]) {
      const r = await api.dismiss(t, id);
      expect([r.status, r.body.error?.code], String(id)).toEqual([400, 'INVALID_INPUT']);
      expect(await rowCountFor(id)).toBe(0);
      await dismissRaw(t, id);
    }
    await dismissRaw(t, refiled);
    await q(`UPDATE transactions SET mapped_category = 'Dining' WHERE id = $1`, [refiled]);
    const dormant = await sug(t);
    expect([dormant.suggestions, dormant.dismissed, dormant.total]).toEqual([[], [], 0]);
    await q('UPDATE transactions SET hidden = FALSE WHERE id = $1', [hidden]);
    await q('UPDATE transactions SET transfer_group_id = NULL WHERE id = $1', [transfer]);
    await q('UPDATE accounts SET track_transactions = TRUE WHERE id = $1', [UNTRACKED]);
    await q(`UPDATE transactions SET mapped_category = 'Travel' WHERE id = $1`, [refiled]);
    const back = await sug(t);
    expect([ids(back.suggestions), ids(back.dismissed)]).toEqual([[], [refiled, untracked, transfer, hidden]]);
    // An ineligible row with an unknown trip is the 404, not the 400.
    const hidden2 = await txn({ date: '2092-12-09', hidden: true });
    const r404 = await api.dismiss(2 ** 30, hidden2);
    expect([r404.status, r404.body.error?.code]).toEqual([404, 'NOT_FOUND']);
    // DELETE has no eligibility rule.
    await q('UPDATE transactions SET hidden = TRUE WHERE id = $1', [hidden]);
    expect((await api.undismiss(t, hidden)).status).toBe(200);
    expect(await pairCount(t, hidden)).toBe(0);
    // No category rule: a visible eligible Dining row is dismissable and never listed.
    const dining = await txn({ date: '2092-12-10', category: 'Dining' });
    expect((await api.dismiss(t, dining)).status).toBe(200);
    expect(await pairCount(t, dining)).toBe(1);
    const final = await sug(t);
    expect([...ids(final.suggestions), ...ids(final.dismissed)]).not.toContain(dining);
  });

  it('T1B-I12 (ids): malformed ids are 400, unknown ids are 404, and nothing changes', async () => {
    const t = await trip('I12', 'month', '2091-11');
    const x = await txn({ date: '2091-11-11' });
    await dismissRaw(t, x);
    const before = await dismissalSnapshot();
    const side = await sideSnapshot();
    for (const bad of ['abc', '0', '-1', '01', '1.5']) {
      for (const r of [await api.suggest(bad), await api.dismiss(bad, x), await api.dismiss(t, bad), await api.undismiss(bad, x), await api.undismiss(t, bad)]) {
        expect([bad, r.status, r.body.error?.code]).toEqual([bad, 400, 'INVALID_INPUT']);
      }
    }
    for (const r of [await api.suggest(2 ** 30), await api.dismiss(2 ** 30, x), await api.undismiss(2 ** 30, x), await api.dismiss(t, 2 ** 30), await api.undismiss(t, 2 ** 30)]) {
      expect([r.status, r.body.error?.code]).toEqual([404, 'NOT_FOUND']);
    }
    expect(await dismissalSnapshot()).toEqual(before);
    expect(await sideSnapshot()).toEqual(side);
  });

  it('T1B-I13 (auth): no credential is 401; a read-scope token reads and is refused both writes with nothing changed; the second user is a peer', async () => {
    const t = await trip('I13', 'month', '2091-05');
    const x = await txn({ date: '2091-05-05' });
    const y = await txn({ date: '2091-05-06' });
    await dismissRaw(t, y);
    const before = await dismissalSnapshot();
    for (const r of [await api.suggest(t, null), await api.dismiss(t, x, null), await api.undismiss(t, y, null)]) {
      expect([r.status, r.body.error?.code]).toEqual([401, 'UNAUTHENTICATED']);
    }
    expect(await dismissalSnapshot()).toEqual(before);
    expect((await api.suggest(t, readTok)).status).toBe(200);
    for (const r of [await api.dismiss(t, x, readTok), await api.undismiss(t, y, readTok)]) {
      expect([r.status, r.body.error?.code]).toEqual([403, 'INSUFFICIENT_SCOPE']);
      expect(await dismissalSnapshot()).toEqual(before);
    }
    expect(ids((await sug(t, two)).suggestions)).toEqual([x]);
    expect((await api.dismiss(t, x, two)).status).toBe(200);
    expect((await api.undismiss(t, y, two)).status).toBe(200);
    const s = await sug(t, owner);
    expect([ids(s.suggestions), ids(s.dismissed)]).toEqual([[y], [x]]);
  });

  it('T1B-I14 (no side effects, no list count): only the dismissal table changes, the /trips list keeps TR1a\'s keys, and a GET is pure', async () => {
    const up = await trip('I14 Up', 'month', '2096-05');
    const past = await trip('I14 Past', 'year', '2001');
    const l = await line(up, 'ZQ1B I14 line', '5.00');
    const placed = await txn({ date: '2096-05-02' });
    await linkRaw(up, l, placed);
    const x = await txn({ date: '2096-05-03' });
    const hidden = await txn({ date: '2096-05-04', hidden: true });
    await txn({ date: '2001-02-02' });
    const side = await sideSnapshot();
    const calls: (() => Promise<Answer>)[] = [
      () => api.suggest(up), () => api.suggest(past), () => api.dismiss(up, x), () => api.dismiss(up, x), () => api.suggest(up),
      () => api.undismiss(up, x), () => api.undismiss(up, x), () => api.dismiss(up, hidden), () => api.dismiss(past, x),
      () => api.undismiss(past, x), () => api.dismiss(up, placed), () => api.undismiss(up, placed),
    ];
    for (const c of calls) {
      const r = await c();
      expect(r.status, r.text).toBeLessThan(500);
      expect(await sideSnapshot()).toEqual(side);
    }
    // The list rows carry exactly TR1a's keys and no word "suggest".
    const SUMMARY_KEYS = ['actual', 'chargeCount', 'difference', 'end', 'estimate', 'id', 'lineCount', 'name', 'note', 'periodEnd', 'periodLabel',
      'periodStart', 'precision', 'spansTwoYears', 'start', 'tab', 'budget', 'budgetDifference',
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
      const trips = apiSuccessResponseSchema(TripListResponseSchema).parse(r.body).data.trips;
      expect(trips.some((t) => t.id === (tab === 'upcoming' ? up : past))).toBe(true);
      for (const t of trips) expect(Object.keys(t).sort()).toEqual(SUMMARY_KEYS);
      expect(r.text).not.toMatch(/suggest/i);
    }
    // A GET changes nothing and answers the same body twice.
    const dismissals = await dismissalSnapshot();
    const first = (await api.suggest(up)).text;
    const second = (await api.suggest(up)).text;
    expect(second).toBe(first);
    expect(await dismissalSnapshot()).toEqual(dismissals);
    expect(await sideSnapshot()).toEqual(side);
  });
});
