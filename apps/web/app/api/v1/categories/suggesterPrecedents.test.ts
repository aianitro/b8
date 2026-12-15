// AI1 — the category suggester's precedents and corrections, against Postgres. The AI1-I tests of
// plan/tasks/AI1-suggest-precedents/SPEC.md that G0 kept: I1, I2, I3, I4, I5, I7, I10.
//
// TIER 2. Faked: the Anthropic SDK only, through the gift suites' kit, so each test reads the exact
// request the suggester would have sent to the model and parses its one batch line. Everything else
// — the reads, the gift mask, the proposal store, step 1's housekeeping — is real, on the scratch
// database.
//
// A FIXED `now` IN 2099, and every row dated in 2098–2099. The suggester asks about the newest
// unfiled rows first, so this suite's rows lead the batch whatever other suites left behind, and
// the look-back is computed from fixed dates. Only the gift mask uses Postgres' own calendar
// (`reveal_date` relative to `CURRENT_DATE`), as it must: the mask is never a JS clock.
//
// EVERYTHING IS FABRICATED. Merchants are `AI1Q…` tokens, which double as canaries: a token that
// must not reach the model is searched for, case-insensitively, in the request, the log lines and
// the stored rationales. Accounts are `91731`–`91733` with a canary in the name, institution and
// mask. Amounts are repeated digits.
//
// CLEANUP IS OF THIS SUITE'S OWN ROWS: its three accounts and everything on them, proposals about
// them, its gifts, its `AI1Q` categories, and the auth tables (`resetAuth`, as the auth suites do).

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import db from '@/lib/db';
import { suggestCategories } from '@/lib/categorySuggester';
import { createProposal, generateProposalId } from '@/lib/proposalStore';
import { resolveSession } from '@/lib/authSession';
import { bootstrapOwner, resetAuth } from '../auth/secondUserTestKit';
import { anthropicFake } from '../gifts/giftFakesTestKit';

vi.mock('@anthropic-ai/sdk', async () => (await import('../gifts/giftFakesTestKit')).anthropicModule);

const NOW = new Date('2099-06-15T12:00:00.000Z');
const DAY = '2099-06-01';
const A = '91731';
const B = '91732';
const UNTRACKED = '91733';
const ACCOUNTS = [A, B, UNTRACKED];
const IDENTITY_CANARIES = ['AI1QNAMECANARY', 'AI1QMASKC', 'AI1QBANKCANARY', 'AI1QINSTCANARY', '91731', 'account_id', 'accountId'];
const CATEGORIES = ['AI1Q Rent', 'AI1Q Dining', 'AI1Q Gifts', 'AI1Q Groceries', 'AI1Q Transfer', 'AI1Q Tutoring', 'AI1Q Held'];

let ownerId = 0;
let giverId = 0;
let ownerTokenHash = '';

/** `date` moved by `n` calendar days, in UTC arithmetic. */
function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
const ago = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);
const holds = (text: string, token: string) => text.toLowerCase().includes(token.toLowerCase());

async function clearOwn(): Promise<void> {
  await db.query(`DELETE FROM agent_proposals WHERE subject_id IN (SELECT id FROM transactions WHERE account_id = ANY($1))`, [ACCOUNTS]);
  await db.query(`DELETE FROM gift_transactions WHERE transaction_id IN (SELECT id FROM transactions WHERE account_id = ANY($1))`, [ACCOUNTS]);
  await db.query(`DELETE FROM gifts WHERE merchant LIKE 'AI1Q%'`);
  await db.query(`DELETE FROM transactions WHERE account_id = ANY($1)`, [ACCOUNTS]);
  await db.query(`DELETE FROM accounts WHERE id = ANY($1)`, [ACCOUNTS]);
  await db.query(`DELETE FROM budget_categories WHERE name LIKE 'AI1Q%'`);
}

async function seedBase(): Promise<void> {
  await db.query(
    `INSERT INTO accounts (id, name, type, mask, bank, institution_id, track_transactions) VALUES
       ($1, 'AI1QNAMECANARY Checking', 'depository', 'AI1QMASKC', 'AI1QBANKCANARY', 'AI1QINSTCANARY', TRUE),
       ($2, 'AI1Q Second', 'depository', NULL, NULL, NULL, TRUE),
       ($3, 'AI1Q Untracked', 'depository', NULL, NULL, NULL, FALSE)`,
    [A, B, UNTRACKED]);
  for (const name of CATEGORIES) await db.query(`INSERT INTO budget_categories (name, annual_budget) VALUES ($1, 0)`, [name]);
}

let seq = 0;
async function tx(r: { account: string; date: string; amount: number; name: string; merchant?: string | null; category?: string | null; hidden?: boolean }): Promise<number> {
  seq += 1;
  return (await db.query<{ id: number }>(
    `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category, hidden)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [`ai1q-${seq}`, r.account, r.date, r.amount, r.name, r.merchant ?? null, r.category ?? null, r.hidden ?? false])).rows[0].id;
}

/** Hold `transactionId` by a matched gift revealed `revealIn` days from Postgres' today. */
async function hold(transactionId: number, revealIn: number): Promise<void> {
  const g = (await db.query<{ id: number }>(
    `INSERT INTO gifts (giver_user_id, recipient_user_id, merchant, window_start, window_end, reveal_date, state)
     VALUES ($1, $2, 'AI1Q gift criterion', CURRENT_DATE - 10, CURRENT_DATE - 10, CURRENT_DATE + $3::int, 'matched') RETURNING id`,
    [giverId, ownerId, revealIn])).rows[0].id;
  await db.query(`INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied) VALUES ($1, $2, NULL, FALSE)`, [transactionId, g]);
}

/** A categorize proposal written as the suggester (proposed_by NULL) would have left it. */
async function proposal(subjectId: number, p: { suggested: string; created: Date; expires: Date; decided?: Date; decision?: 'rejected' | 'confirmed' }): Promise<string> {
  const id = generateProposalId();
  await db.query(
    `INSERT INTO agent_proposals (id, kind, subject_id, proposed, observed, rationale, created_at, expires_at, decided_at, decision)
     VALUES ($1, 'categorize_transaction', $2, $3, '{"category":null}', 'Suggested by AI.', $4, $5, $6, $7)`,
    [id, subjectId, JSON.stringify({ category: p.suggested }), p.created, p.expires, p.decided ?? null, p.decision ?? null]);
  return id;
}

type BatchRow = {
  id: number; precedents: Array<Record<string, unknown>>; corrections: Array<Record<string, unknown>>;
} & Record<string, unknown>;

/** Run the suggester with a key and a fake model, capturing every log line. */
async function run() {
  const lines: string[] = [];
  const spies = [
    ...(['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { lines.push(a.map(String).join(' ')); })),
    vi.spyOn(process.stdout, 'write').mockImplementation((c: unknown) => { lines.push(String(c)); return true; }),
    vi.spyOn(process.stderr, 'write').mockImplementation((c: unknown) => { lines.push(String(c)); return true; }),
  ];
  anthropicFake.requests.length = 0;
  process.env.ANTHROPIC_API_KEY = 'ai1q-fake-key';
  let result: { history: number; model: number };
  try {
    result = await suggestCategories(NOW);
  } finally {
    for (const s of spies) s.mockRestore();
    delete process.env.ANTHROPIC_API_KEY;
  }
  const request = JSON.stringify(anthropicFake.requests);
  const prompt = anthropicFake.requests.length
    ? String((anthropicFake.requests[0].messages as Array<{ content: string }>)[0].content) : '';
  const batchLines = prompt.split('\n').filter((l) => l.startsWith('[{"id":'));
  const batch: BatchRow[] = batchLines.length === 1 ? JSON.parse(batchLines[0]) : [];
  const rowOf = (id: number) => {
    const r = batch.find((x) => x.id === id);
    if (!r) throw new Error(`row ${id} not in the batch`);
    return r;
  };
  return { result, request, prompt, batch, batchLine: batchLines[0] ?? '', rowOf, logs: lines.join('\n') };
}

async function rationales(): Promise<string> {
  return (await db.query<{ rationale: string | null }>(
    `SELECT rationale FROM agent_proposals WHERE subject_id IN (SELECT id FROM transactions WHERE account_id = ANY($1))`, [ACCOUNTS],
  )).rows.map((r) => r.rationale ?? '').join('\n');
}

beforeAll(async () => {
  await clearOwn();
  await resetAuth();
  const owner = await bootstrapOwner();
  ownerId = owner.userId;
  ownerTokenHash = (await resolveSession(owner.token))!.tokenHash;
  giverId = (await db.query<{ id: number }>(`INSERT INTO users (display_name) VALUES ('AI1Q Giver') RETURNING id`)).rows[0].id;
});

beforeEach(async () => {
  await clearOwn();
  await seedBase();
  anthropicFake.script = () => ({ content: [{ type: 'text', text: '[]' }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } });
});

afterAll(async () => {
  await clearOwn();
  await resetAuth();
  delete process.env.ANTHROPIC_API_KEY;
});

describe('AI1: the suggester shows each row its precedents and corrections', () => {
  it('AI1-I1 rent: same-amount same-account precedents fill the row, and the one-off from the same app gets none marked sameAmount', async () => {
    const rent = await tx({ account: A, date: DAY, amount: -2222.22, name: 'AI1QPAY' });
    const oneOff = await tx({ account: A, date: DAY, amount: -616.16, name: 'AI1QPAY' });
    // Six months of it, on about the first of the month.
    for (const date of ['2099-05-01', '2099-04-02', '2099-03-01', '2099-02-02', '2099-01-01', '2098-12-02']) {
      await tx({ account: A, date, amount: -2222.22, name: 'AI1QPAY', category: 'AI1Q Rent' });
    }
    // Twelve MORE RECENT rows from the same app, other amounts, split across two categories and both accounts.
    for (let i = 0; i < 12; i++) {
      await tx({ account: i % 2 ? A : B, date: addDays(DAY, -(5 + i)), amount: -Number((11.11 * (i + 1)).toFixed(2)), name: 'AI1QPAY', category: i % 2 ? 'AI1Q Dining' : 'AI1Q Gifts' });
    }
    // The one-off's magnitude in the OTHER direction on the same account, under another name: money
    // out is never "the same amount" as money in, so it is no precedent of the one-off — were it
    // compared by magnitude alone it would rank first there as same-amount, same-account.
    await tx({ account: A, date: '2099-05-01', amount: 616.16, name: 'AI1QREFUND', category: 'AI1Q Gifts' });
    const r = await run();
    const p = r.rowOf(rent).precedents;
    expect(p).toHaveLength(5);
    expect(p.map((x) => [x.category, x.amount, x.sameAmount, x.sameAccount])).toEqual(Array(5).fill(['AI1Q Rent', -2222.22, true, true]));
    expect(Object.keys(p[0])).toEqual(['date', 'amount', 'description', 'merchant', 'category', 'sameAccount', 'sameAmount']);
    const q = r.rowOf(oneOff).precedents;
    expect(q).toHaveLength(5);
    expect(q.every((x) => x.sameAmount === false)).toBe(true);
    expect(q.some((x) => x.description === 'AI1QREFUND')).toBe(false);
    // History stayed silent on the split app, so both rows were asked about.
    expect(r.result.history).toBe(0);
    // The rows line for the rent row, for the evidence bundle (E4). Fabricated values only.
    console.log(`AI1-I1 rent row: ${JSON.stringify(r.rowOf(rent))}`);
  });

  it('AI1-I2 gift: a held row is no precedent, no unfiled row and no correction subject; a row revealed today is a precedent; no canary anywhere', async () => {
    const u = await tx({ account: A, date: DAY, amount: -33.33, name: 'AI1QGIFTPAY' });
    const held = await tx({ account: A, date: addDays(DAY, -30), amount: -33.33, name: 'AI1QHELDCANARY POS', merchant: 'AI1QHELDCANARY Shop', category: 'AI1Q Held' });
    await hold(held, 1);
    const revealed = await tx({ account: A, date: addDays(DAY, -29), amount: -33.33, name: 'AI1QREVEALED POS', merchant: 'AI1QREVEALED Shop', category: 'AI1Q Dining' });
    await hold(revealed, 0);
    const heldUnfiled = await tx({ account: A, date: DAY, amount: -12.12, name: 'AI1QHELDUNFILED POS', merchant: 'AI1QHELDUNFILED Shop' });
    await hold(heldUnfiled, 1);
    const heldSubject = await tx({ account: A, date: addDays(DAY, -28), amount: -33.33, name: 'AI1QHELDCORR POS', merchant: 'AI1QHELDCORR Shop', category: 'AI1Q Tutoring' });
    await hold(heldSubject, 1);
    await proposal(heldSubject, { suggested: 'AI1Q Transfer', created: ago(12), expires: ago(5), decided: ago(6), decision: 'rejected' });

    const r = await run();
    const row = r.rowOf(u);
    expect(row.precedents.map((x) => x.merchant)).toEqual(['AI1QREVEALED Shop']);
    expect(row.precedents.some((x) => x.category === 'AI1Q Held' || x.description === 'Gift')).toBe(false);
    expect(row.corrections).toEqual([]);
    expect(r.batch.some((x) => x.id === heldUnfiled)).toBe(false);
    const stored = await rationales();
    for (const canary of ['AI1QHELDCANARY', 'AI1QHELDUNFILED', 'AI1QHELDCORR', 'AI1Q gift criterion']) {
      expect({ canary, request: holds(r.request, canary), logs: holds(r.logs, canary), rationales: holds(stored, canary) })
        .toEqual({ canary, request: false, logs: false, rationales: false });
    }
    expect(holds(r.request, 'AI1QREVEALED')).toBe(true);
  });

  it('AI1-I3 hidden, untracked, 401 days back, same-day, later and removed-category rows are not precedents; 400 days back is', async () => {
    const u = await tx({ account: A, date: DAY, amount: -45.45, name: 'AI1QWINDOW' });
    const base = { amount: -45.45, name: 'AI1QWINDOW' };
    await tx({ ...base, account: A, date: addDays(DAY, -400), category: 'AI1Q Dining' });
    await tx({ ...base, account: A, date: addDays(DAY, -401), category: 'AI1Q Gifts' });
    await tx({ ...base, account: A, date: DAY, category: 'AI1Q Groceries' });
    await tx({ ...base, account: A, date: addDays(DAY, 1), category: 'AI1Q Tutoring' });
    await tx({ ...base, account: A, date: addDays(DAY, -10), category: 'AI1Q Rent', hidden: true });
    await tx({ ...base, account: UNTRACKED, date: addDays(DAY, -11), category: 'AI1Q Transfer' });
    await tx({ ...base, account: A, date: addDays(DAY, -12), category: 'AI1Q Gone' });
    const r = await run();
    expect(r.rowOf(u).precedents.map((x) => [x.date, x.category])).toEqual([[addDays(DAY, -400), 'AI1Q Dining']]);
  });

  it('AI1-I4 no account id, name, institution or mask reaches the request, a log line or a rationale; only sameAccount', async () => {
    const u = await tx({ account: A, date: DAY, amount: -51.51, name: 'AI1QIDPAY' });
    await tx({ account: A, date: addDays(DAY, -31), amount: -51.51, name: 'AI1QIDPAY', category: 'AI1Q Dining' });
    await tx({ account: B, date: addDays(DAY, -61), amount: -51.51, name: 'AI1QIDPAY', category: 'AI1Q Gifts' });
    // A merchant filed the same way three times, so a history rationale is stored and checked too.
    for (let i = 1; i <= 3; i++) await tx({ account: A, date: addDays(DAY, -7 * i), amount: -6.66, name: 'AI1QHIST', category: 'AI1Q Dining' });
    await tx({ account: A, date: DAY, amount: -6.66, name: 'AI1QHIST' });
    const r = await run();
    expect(r.rowOf(u).precedents.map((x) => x.sameAccount)).toEqual([true, false]);
    expect(r.result.history).toBe(1);
    const stored = await rationales();
    expect(stored).toContain('You filed 3 of 3 earlier AI1QHIST transactions as AI1Q Dining.');
    expect(r.logs).toContain('model suggestions');
    for (const canary of IDENTITY_CANARIES) {
      expect({ canary, request: holds(r.request, canary), logs: holds(r.logs, canary), rationales: holds(stored, canary) })
        .toEqual({ canary, request: false, logs: false, rationales: false });
    }
  });

  it('AI1-I5 corrections: only this suggester\'s rejected proposals filed differently within 90 days, including one closed by the run itself', async () => {
    const u = await tx({ account: B, date: DAY, amount: 44.44, name: 'AI1QZPAY' });
    const s = (date: number, category: string | null) => tx({ account: B, date: addDays(DAY, -date), amount: 44.44, name: 'AI1QZPAY', category });
    // Eligible: rejected by the owner ten days ago, filed differently.
    const eligible = await s(12, 'AI1Q Tutoring');
    await proposal(eligible, { suggested: 'AI1Q Transfer', created: ago(14), expires: ago(7), decided: ago(10), decision: 'rejected' });
    // A chat proposal (made by a session), rejected and filed differently: not this suggester's.
    const chat = await s(13, 'AI1Q Gifts');
    const made = await createProposal({
      subjectId: chat, proposed: { category: 'AI1Q Transfer' }, observed: { category: null }, rationale: null,
      proposedBy: { tokenHash: ownerTokenHash, userId: ownerId }, now: ago(20), ttlMs: 60 * 60 * 1000,
    });
    await db.query(`UPDATE agent_proposals SET decided_at = $2, decision = 'rejected' WHERE id = $1`, [made.view.id, ago(9)]);
    // Confirmed, not rejected.
    const confirmed = await s(14, 'AI1Q Dining');
    await proposal(confirmed, { suggested: 'AI1Q Transfer', created: ago(14), expires: ago(7), decided: ago(8), decision: 'confirmed' });
    // Rejected (closed by housekeeping) but filed exactly as proposed: no disagreement.
    const same = await s(15, 'AI1Q Transfer');
    await proposal(same, { suggested: 'AI1Q Transfer', created: ago(14), expires: ago(7), decided: ago(8), decision: 'rejected' });
    // Rejected, still unfiled.
    const unfiled = await s(16, null);
    await proposal(unfiled, { suggested: 'AI1Q Transfer', created: ago(14), expires: ago(7), decided: ago(7), decision: 'rejected' });
    // Rejected 91 days ago.
    const old = await s(17, 'AI1Q Groceries');
    await proposal(old, { suggested: 'AI1Q Transfer', created: ago(95), expires: ago(92), decided: ago(91), decision: 'rejected' });
    // Pending and lapsed, its row since filed differently: the run's own step 1 closes it.
    const lapsed = await s(18, 'AI1Q Rent');
    const lapsedId = await proposal(lapsed, { suggested: 'AI1Q Transfer', created: ago(8), expires: ago(1) });

    const r = await run();
    expect(r.rowOf(u).corrections.map((x) => [x.suggested, x.filedAs, x.date, x.sameAmount, x.sameAccount])).toEqual([
      ['AI1Q Transfer', 'AI1Q Rent', addDays(DAY, -18), true, true],
      ['AI1Q Transfer', 'AI1Q Tutoring', addDays(DAY, -12), true, true],
    ]);
    expect(Object.keys(r.rowOf(u).corrections[0])).toEqual(['suggested', 'filedAs', 'date', 'amount', 'description', 'sameAccount', 'sameAmount']);
    const closed = (await db.query(`SELECT decision, decided_at FROM agent_proposals WHERE id = $1`, [lapsedId])).rows[0];
    expect([closed.decision, new Date(closed.decided_at).toISOString()]).toEqual(['rejected', NOW.toISOString()]);
  });

  it('AI1-I7 the model throws: the run resolves and the history proposals of that run are still made', async () => {
    for (let i = 1; i <= 3; i++) await tx({ account: A, date: addDays(DAY, -7 * i), amount: -6.66, name: 'AI1QHIST', category: 'AI1Q Dining' });
    const hist = await tx({ account: A, date: DAY, amount: -6.66, name: 'AI1QHIST' });
    await tx({ account: A, date: DAY, amount: -8.88, name: 'AI1QMODELROW' });
    anthropicFake.script = () => { throw new Error('ai1q fabricated outage'); };
    const r = await run();
    expect(r.result).toEqual({ history: 1, model: 0 });
    expect(anthropicFake.requests).toHaveLength(1);
    const made = (await db.query(
      `SELECT proposed->>'category' AS category, rationale, proposed_by, decided_at, expires_at FROM agent_proposals WHERE subject_id = $1`, [hist])).rows;
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ category: 'AI1Q Dining', rationale: 'You filed 3 of 3 earlier AI1QHIST transactions as AI1Q Dining.', proposed_by: null, decided_at: null });
    expect(new Date(made[0].expires_at).toISOString()).toBe(new Date(NOW.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString());
    expect(r.logs).toContain('model suggestions failed');
  });

  it('AI1-I10 two unfiled rows each receive only their own precedents', async () => {
    const alpha = await tx({ account: A, date: DAY, amount: -61.61, name: 'AI1QALPHA' });
    const bravo = await tx({ account: B, date: DAY, amount: 72.72, name: 'AI1QBRAVO' });
    await tx({ account: A, date: addDays(DAY, -30), amount: -1.11, name: 'AI1QALPHA', category: 'AI1Q Dining' });
    await tx({ account: B, date: addDays(DAY, -30), amount: 2.22, name: 'AI1QBRAVO', category: 'AI1Q Gifts' });
    const r = await run();
    expect(r.rowOf(alpha).precedents.map((x) => [x.description, x.category])).toEqual([['AI1QALPHA', 'AI1Q Dining']]);
    expect(r.rowOf(bravo).precedents.map((x) => [x.description, x.category])).toEqual([['AI1QBRAVO', 'AI1Q Gifts']]);
  });
});
