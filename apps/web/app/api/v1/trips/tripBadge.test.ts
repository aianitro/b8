// TR1g — the /transactions trip badge's SQL against real Postgres (TB-I1 to TB-I5): the shape of the
// `trip` value, that it never multiplies or reorders the page's rows, that a gift-masked row carries
// no trip for anyone it is hidden from, and that hidden and transfer rows keep theirs.
//
// TIER 2, collected by `vitest.integration.config.mts`. Each case runs THE PAGE'S ROW SHAPE: the same
// masked relation, the same accounts filter and the same ordering as `app/transactions/page.tsx`,
// with the shared expression from `lib/transactionTripBadge.ts` that the page itself selects, and
// restricted to this suite's own accounts. A control run of the same statement with the expression
// left out is the baseline every row list is compared with.
//
// THE HARNESS IS COPIED FROM `trips.test.ts`, not imported: an owner, a second user and a third
// enrolled through the real passkey path, gifts seeded raw. Only user ids are needed here, because
// the page's viewer is a user id; no handler is called.
//
// DATES: ledger rows use fixed 2099 literals. A gift's reveal date is relative to Postgres's
// `CURRENT_DATE`, because masking is "until the reveal date" by definition; no JS clock appears.
//
// SQL VALUES ARE INLINED, NOT BOUND. Every interpolated value is either an integer id that came back
// from Postgres or a fabricated constant of this file, so nothing outside the suite reaches the text;
// it keeps positional placeholders out of a file that acceptance #9b scans for a dollar sign before
// a digit.
//
// EVERYTHING IS FABRICATED: trips named `ZQTB …`, accounts `zqtb_…`, merchant tokens `ZQTBPLAIN` and
// `ZQTBGIFT`, and amounts that are a single whole number.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import db from '@/lib/db';
import { createTestAuthenticator } from '@/lib/webauthnTestFixtures';
import { visibleTransactions, type GiftViewer } from '@/lib/giftReadPath';
import { tripBadgeSql } from '@/lib/transactionTripBadge';
import {
  bootstrapOwner, enrolSecondUser, invitationHeader, invite, register, resetAuth, sessionTokenFrom, userIdOf,
  type EnrolledUser,
} from '../auth/secondUserTestKit';

let owner: EnrolledUser;
let two: EnrolledUser;
let three: EnrolledUser;

// ─── The world ─────────────────────────────────────────────────────────────────────────────────

const ACCT = 'zqtb_acct';
const UNTRACKED = 'zqtb_acct_untracked';
const ZQ_TXNS = `SELECT id FROM transactions WHERE account_id LIKE 'zqtb%'`;
const q = (text: string) => db.query(text);
const one = async (text: string) => (await q(text)).rows[0];
/** A fabricated constant as a SQL string literal. */
const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
let seq = 0;
const ownTransferGroups: number[] = [];

async function clearWorld(): Promise<void> {
  await q(`DELETE FROM trip_charges WHERE transaction_id IN (${ZQ_TXNS})`);
  // `%ZQTB%`, not a prefix: TB-I1 gives a trip a non-ASCII first character before the token.
  await q(`DELETE FROM trips WHERE name LIKE '%ZQTB%'`);
  await q(`DELETE FROM gift_transactions WHERE transaction_id IN (${ZQ_TXNS})`);
  await q(`DELETE FROM gifts WHERE merchant LIKE 'ZQTB%'`);
  await q(`DELETE FROM transactions WHERE account_id LIKE 'zqtb%'`);
  if (ownTransferGroups.length) await q(`DELETE FROM transfer_groups WHERE id IN (${ownTransferGroups.splice(0).join(', ')})`);
  await q(`DELETE FROM accounts WHERE id LIKE 'zqtb%'`);
  await q(`INSERT INTO accounts (id, name, type, mask, access_token, track_transactions) VALUES
             (${lit(ACCT)}, 'ZQTB Card', 'credit', NULL, NULL, TRUE),
             (${lit(UNTRACKED)}, 'ZQTB Untracked Card', 'credit', NULL, NULL, FALSE)`);
}

/** A ledger row, seeded raw, with `token` in its merchant and name. */
async function txn(o: { amount?: string; date?: string; token?: string; account?: string; hidden?: boolean } = {}): Promise<number> {
  const token = o.token ?? 'ZQTBPLAIN';
  return (await one(
    `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category, hidden)
     VALUES (${lit(`zqtb-${++seq}`)}, ${lit(o.account ?? ACCT)}, DATE ${lit(o.date ?? '2099-04-02')}, ${lit(o.amount ?? '7')}::numeric,
             ${lit(`${token} POS`)}, ${lit(`${token} Goods`)}, 'Travel', ${o.hidden ? 'TRUE' : 'FALSE'}) RETURNING id`)).id;
}
const trip = async (name: string): Promise<number> =>
  (await one(`INSERT INTO trips (name, precision, start_text, end_text) VALUES (${lit(name)}, 'month', '2099-04', '2099-04') RETURNING id`)).id;
const line = async (tripId: number, label: string): Promise<number> =>
  (await one(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES (${tripId}, 'hotel', ${lit(label)}, '7'::numeric) RETURNING id`)).id;
const link = (tripId: number, lineId: number | null, transactionId: number) =>
  q(`INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES (${tripId}, ${lineId ?? 'NULL'}, ${transactionId})`);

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
     VALUES (${two.userId}, ${owner.userId}, 'ZQTBGIFT', CURRENT_DATE - 10, CURRENT_DATE - 9, DATE '2099-12-31', 'matched') RETURNING id`)).id as number;
  for (const r of rows) {
    await q(`INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied) VALUES (${r}, ${id}, NULL, FALSE)`);
  }
  return id;
}

// ─── The page's row shape ──────────────────────────────────────────────────────────────────────

type Trip = { id: number; name: string } | null;
type Row = { id: number; trip: Trip };

/** The page's statement with the shared expression, over this suite's accounts. */
async function pageRows(viewer: GiftViewer): Promise<Row[]> {
  return (await q(
    `SELECT t.id, ${tripBadgeSql('t')} AS trip
       FROM ${visibleTransactions(viewer)} t
       JOIN accounts a ON a.id = t.account_id
      WHERE a.track_transactions = TRUE AND t.account_id LIKE 'zqtb%'
      ORDER BY t.date DESC, t.id DESC`)).rows as Row[];
}
/** The control: the same statement with the expression left out. */
async function controlRows(viewer: GiftViewer): Promise<{ ids: number[]; count: number; sum: string }> {
  const rows = (await q(
    `SELECT t.id, t.amount::text AS amount
       FROM ${visibleTransactions(viewer)} t
       JOIN accounts a ON a.id = t.account_id
      WHERE a.track_transactions = TRUE AND t.account_id LIKE 'zqtb%'
      ORDER BY t.date DESC, t.id DESC`)).rows as { id: number; amount: string }[];
  const sum = (await one(
    `SELECT COALESCE(SUM(t.amount), 0)::text AS s
       FROM ${visibleTransactions(viewer)} t
       JOIN accounts a ON a.id = t.account_id
      WHERE a.track_transactions = TRUE AND t.account_id LIKE 'zqtb%'`)).s as string;
  return { ids: rows.map((r) => r.id), count: rows.length, sum };
}
/** The SUM over the enriched statement, to show the expression does not change a total either. */
async function enrichedSum(viewer: GiftViewer): Promise<string> {
  return (await one(
    `SELECT COALESCE(SUM(x.amount), 0)::text AS s FROM (
       SELECT t.amount, ${tripBadgeSql('t')} AS trip
         FROM ${visibleTransactions(viewer)} t
         JOIN accounts a ON a.id = t.account_id
        WHERE a.track_transactions = TRUE AND t.account_id LIKE 'zqtb%') x`)).s as string;
}
const tripOf = (rows: Row[], id: number): Trip | undefined => rows.find((r) => r.id === id)?.trip;

beforeAll(async () => {
  for (const m of ['log', 'info', 'warn', 'debug'] as const) vi.spyOn(console, m).mockImplementation(() => {});
  await resetAuth();
  owner = await bootstrapOwner();
  two = await enrolSecondUser(owner.token);
  three = await enrolThird(owner.token);
}, 60_000);
beforeEach(clearWorld);
afterAll(async () => {
  await clearWorld();
  await q(`DELETE FROM accounts WHERE id LIKE 'zqtb%'`);
  await resetAuth();
  vi.restoreAllMocks();
});

// ─── The cases ─────────────────────────────────────────────────────────────────────────────────

describe('the /transactions trip badge expression (TR1g)', () => {
  it('TB-I1 (shape): a linked row carries exactly {id, name}, an unlinked row null; a rename shows the new name and a deleted trip none', async () => {
    const t = await trip('ZQTB Lisbon');
    const linked = await txn();
    const unlinked = await txn();
    await link(t, null, linked);

    let rows = await pageRows(owner.userId);
    const got = tripOf(rows, linked);
    expect(got).toEqual({ id: t, name: 'ZQTB Lisbon' });
    expect(Object.keys(got as object).sort()).toEqual(['id', 'name']);
    expect(typeof got?.id).toBe('number');
    expect(tripOf(rows, unlinked)).toBeNull();

    // A name with a non-ASCII first character comes back as stored.
    await q(`UPDATE trips SET name = 'ÉZQTB Évora 🌴' WHERE id = ${t}`);
    rows = await pageRows(owner.userId);
    expect(tripOf(rows, linked)).toEqual({ id: t, name: 'ÉZQTB Évora 🌴' });
    await q(`UPDATE trips SET name = 'ZQTB Lisbon Renamed' WHERE id = ${t}`);
    expect(tripOf(await pageRows(owner.userId), linked)).toEqual({ id: t, name: 'ZQTB Lisbon Renamed' });

    await q(`DELETE FROM trips WHERE id = ${t}`);
    rows = await pageRows(owner.userId);
    expect(tripOf(rows, linked)).toBeNull();
    expect(rows.map((r) => r.id).sort()).toEqual([linked, unlinked].sort());
  });

  it('TB-I2 (no multiplication): one trip, two lines, several links; the id list, count and total equal the control before and after', async () => {
    const ids: number[] = [];
    for (let i = 0; i < 7; i++) ids.push(await txn({ amount: String(i + 1), date: `2099-04-0${(i % 3) + 1}` }));
    const before = await controlRows(owner.userId);
    const enrichedBefore = await pageRows(owner.userId);
    expect(enrichedBefore.map((r) => r.id)).toEqual(before.ids);

    const t = await trip('ZQTB Multi');
    const l1 = await line(t, 'ZQTB Line One');
    const l2 = await line(t, 'ZQTB Line Two');
    for (const id of ids.slice(0, 3)) await link(t, l1, id);
    await link(t, l2, ids[3]);
    await link(t, null, ids[4]);

    const after = await controlRows(owner.userId);
    const enriched = await pageRows(owner.userId);
    expect(after).toEqual(before);
    expect(enriched.map((r) => r.id)).toEqual(before.ids);
    expect(enriched).toHaveLength(7);
    expect(new Set(enriched.map((r) => r.id)).size).toBe(7);
    expect(await enrichedSum(owner.userId)).toBe(before.sum);
    for (const id of ids.slice(0, 5)) expect(tripOf(enriched, id)).toEqual({ id: t, name: 'ZQTB Multi' });
    for (const id of ids.slice(5)) expect(tripOf(enriched, id)).toBeNull();
  });

  it('TB-I3 (masking): a held row carries no trip for the recipient, a third user or nobody, and does for the giver and after the reveal', async () => {
    const secret = await trip('ZQTBSECRETTRIP');
    const other = await trip('ZQTB Open');
    const held = await txn({ token: 'ZQTBGIFT' });
    const heldUnlinked = await txn({ token: 'ZQTBGIFT' });
    const plain = await txn();
    await link(secret, null, held);
    await link(other, null, plain);
    const giftId = await seedGift([held, heldUnlinked]);

    const counts: number[] = [];
    for (const viewer of [owner.userId, three.userId, null] as GiftViewer[]) {
      const rows = await pageRows(viewer);
      counts.push(rows.length);
      expect(tripOf(rows, held)).toBeNull();
      expect(tripOf(rows, heldUnlinked)).toBeNull();
      expect(tripOf(rows, plain)).toEqual({ id: other, name: 'ZQTB Open' });
      const serialised = JSON.stringify(rows);
      expect(serialised).not.toContain('ZQTBSECRETTRIP');
      expect(rows.some((r) => r.trip?.id === secret)).toBe(false);
    }

    // The giver sees the link on the row they hold.
    const giver = await pageRows(two.userId);
    counts.push(giver.length);
    expect(tripOf(giver, held)).toEqual({ id: secret, name: 'ZQTBSECRETTRIP' });

    // Revealed yesterday by Postgres's calendar: the recipient sees it now.
    await q(`UPDATE gifts SET reveal_date = CURRENT_DATE - 1 WHERE id = ${giftId}`);
    const revealed = await pageRows(owner.userId);
    counts.push(revealed.length);
    expect(tripOf(revealed, held)).toEqual({ id: secret, name: 'ZQTBSECRETTRIP' });

    // Held again: back to nothing.
    await q(`UPDATE gifts SET reveal_date = DATE '2099-12-31' WHERE id = ${giftId}`);
    const again = await pageRows(owner.userId);
    counts.push(again.length);
    expect(tripOf(again, held)).toBeNull();
    expect(JSON.stringify(again)).not.toContain('ZQTBSECRETTRIP');

    // Masking changes what a row says, never how many rows there are.
    expect(new Set(counts)).toEqual(new Set([3]));
  });

  it('TB-I4 (ineligible rows keep their link): a hidden row and a transfer half show their trip; a row on an untracked account is not listed', async () => {
    const t = await trip('ZQTB Ineligible');
    const hidden = await txn({ hidden: true });
    const transfer = await txn();
    const untracked = await txn({ account: UNTRACKED });
    const group = (await one('INSERT INTO transfer_groups DEFAULT VALUES RETURNING id')).id as number;
    ownTransferGroups.push(group);
    await q(`UPDATE transactions SET transfer_group_id = ${group} WHERE id = ${transfer}`);
    for (const id of [hidden, transfer, untracked]) await link(t, null, id);

    const rows = await pageRows(owner.userId);
    expect(tripOf(rows, hidden)).toEqual({ id: t, name: 'ZQTB Ineligible' });
    expect(tripOf(rows, transfer)).toEqual({ id: t, name: 'ZQTB Ineligible' });
    expect(rows.some((r) => r.id === untracked)).toBe(false);
    await q(`UPDATE transactions SET transfer_group_id = NULL WHERE id = ${transfer}`);
  });

  it('TB-I5 (identity): two trips with one name each give their own id; a trip with ten rows gives the same id and no extra rows', async () => {
    const a = await trip('ZQTB Twin');
    const b = await trip('ZQTB Twin');
    const ra = await txn();
    const rb = await txn();
    await link(a, null, ra);
    await link(b, null, rb);
    let rows = await pageRows(owner.userId);
    expect(tripOf(rows, ra)).toEqual({ id: a, name: 'ZQTB Twin' });
    expect(tripOf(rows, rb)).toEqual({ id: b, name: 'ZQTB Twin' });

    const big = await trip('ZQTB Ten');
    const ten: number[] = [];
    for (let i = 0; i < 10; i++) ten.push(await txn());
    for (const id of ten) await link(big, null, id);
    rows = await pageRows(owner.userId);
    expect(rows).toHaveLength(12);
    expect(new Set(rows.map((r) => r.id)).size).toBe(12);
    for (const id of ten) expect(tripOf(rows, id)).toEqual({ id: big, name: 'ZQTB Ten' });
    expect((await controlRows(owner.userId)).ids).toEqual(rows.map((r) => r.id));
  });
});
