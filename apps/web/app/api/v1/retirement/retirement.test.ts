// RT1 — the retirement route through the real handler, store and Postgres (RT1-I1 to RT1-I14,
// plan/tasks/RT1-retirement-projection/SPEC.md and GATES.md A0-1): the settings round trip, the eligible accounts (an
// investment account that is not a liability, whatever its subtype since RT3 D1, which supersedes RT1 A0-1), each linked account's latest reading by date
// through the shared reducer, null where there is none (never a ledger running balance), refusals that echo nothing and
// write nothing, an atomic replace, a linked account that goes away, and auth and scope.
//
// TIER 2, collected by `vitest.integration.config.mts` with the scratch-database guard. The owner signs in through the real
// passkey path and a read-scope token is minted, as in `fares.test.ts`.
//
// NO JS CLOCK: valuation instants are literal timestamps, and "this month" is read from SQL where a test needs it.
//
// EVERYTHING IS FABRICATED: `zqrt1_` account ids, `ZQRT1` names, canary tokens and masks, round cents.
//
// RT2 (RT2-I1 to RT2-I10, plan/tasks/RT2-retirement-drawdown/SPEC.md as amended by GATES.md A0-1): the yearly spend and the
// inflation rate round-trip, a PUT that omits them stores null and the default, a spend of 0 is stored as 0 (never null),
// refusals echo nothing and write nothing, and the CHECKs are the backstop. Fabricated `zqrt2_` accounts.
//
// RT3 (RT3-I1 to RT3-I6, plan/tasks/RT3-retirement-any-investment/SPEC.md, owner decision D1 superseding RT1 A0-1): any
// investment account that is not a liability is offered and accepted whatever its subtype (brokerage, stock plan, NULL,
// empty), it sums exactly like a 401k, a depository or a liability of any subtype is still neither offered nor accepted,
// and eligibility is still judged at write time only. Fabricated `zqrt3_` accounts.
//
// RT9 (RT9-I1 to RT9-I8, plan/tasks/RT9-retirement-ssa-benefits/SPEC.md, GATES.md A0-1): the claim age and the nine monthly
// benefits round-trip, a PUT that omits them stores null for all ten, a 0 is stored as 0, a claim age with a null amount
// is accepted, refusals echo nothing and write nothing, and auth and scope still hold. RT1-I2's two answer-shape equality
// lines gain the two new answer fields as nulls (the only RT-earlier expectations edited). Fabricated `zqrt9_` accounts.
//
// RT12 (RT12-I1 to RT12-I8, plan/tasks/RT12-retirement-balance-at-age/SPEC.md, GATES.md A0): the balance age round-trips, a
// PUT that omits it stores 88 (never the earlier value), a row written without it reads back 88, 18 and 100 are accepted,
// a balance age before the retirement age is refused on the EFFECTIVE value (88 when omitted), refusals echo nothing and
// write nothing, and auth and scope still hold. RT1-I2's two answer-shape equality lines gain `balanceAge: 88`, the only
// earlier expectations edited. Fabricated `zqrt12_` accounts.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { RetirementSettingsResponseSchema, type RetirementSettingsResponse } from '@b8/contracts/retirement';
import { startingValue } from '@/lib/domain/retirementProjection';
import { bearer, bootstrapOwner, cookie, ORIGIN, resetAuth, type EnrolledUser } from '../auth/secondUserTestKit';
import * as route from './route';

const TOKEN_CANARY = 'ZQRT1TOKENCANARY';
const PERSIST_CANARY = 'ZQRT1PERSISTCANARY';
const MASK_CANARY = '0417';

const q = (text: string, values: unknown[] = []) => db.query(text, values);

type Who = EnrolledUser | { bearer: string } | null;
const auth = (who: Who) => (who === null ? {} : 'bearer' in who ? bearer(who.bearer) : cookie(who.token));
type Answer = { status: number; text: string; body: { success: boolean; data?: unknown; error?: { code: string; message: string } } };

function req(method: string, who: Who, body?: unknown): NextRequest {
  const headers: Record<string, string> = { host: 'localhost:3000', ...auth(who) };
  if (body !== undefined) headers['content-type'] = 'application/json';
  return new NextRequest(`${ORIGIN}/api/v1/retirement`, {
    method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  } as ConstructorParameters<typeof NextRequest>[1]);
}
async function read(r: Response): Promise<Answer> {
  const text = await r.text();
  return { status: r.status, text, body: JSON.parse(text) };
}
const get = async (who: Who = owner) => read(await route.GET(req('GET', who)));
const put = async (body: unknown, who: Who = owner) => read(await route.PUT(req('PUT', who, body)));
const data = (a: Answer) => RetirementSettingsResponseSchema.parse(a.body.data) as RetirementSettingsResponse;

/** Both tables, as text, for "nothing changed" comparisons. */
const stored = async () => ({
  settings: (await q('SELECT row_to_json(s)::text AS r FROM retirement_settings s')).rows.map((r) => r.r),
  links: (await q('SELECT account_id FROM retirement_accounts ORDER BY account_id')).rows.map((r) => r.account_id),
});

const SETTINGS = { birthYear: 1980, birthMonth: 6, retirementAge: 60, withdrawalAge: 65, growthBp: 700 };
/** RT9: what the answer carries for a row with no claim age and nothing typed. */
const NO_SSA = {
  ssaClaimAge: null,
  ssaBenefits: { age62: null, age63: null, age64: null, age65: null, age66: null, age67: null, age68: null, age69: null, age70: null },
};

async function account(id: string, over: { type?: string; subtype?: string | null; liability?: boolean; mode?: string } = {}) {
  await q(
    `INSERT INTO accounts (id, name, type, subtype, is_liability, valuation_mode, access_token, persistent_account_id, mask, landscape)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'capital')`,
    [id, `ZQRT1 ${id}`, over.type ?? 'investment', over.subtype === undefined ? '401k' : over.subtype, over.liability ?? false,
      over.mode ?? 'valuation', TOKEN_CANARY, PERSIST_CANARY, MASK_CANARY]
  );
}
const valuation = (accountId: string, value: string, valuedAt: string) =>
  q(`INSERT INTO account_valuations (account_id, value, source, valued_at) VALUES ($1, $2, 'manual', $3)`, [accountId, value, valuedAt]);

let owner: EnrolledUser;
let readTok: { bearer: string };

const clear = async () => {
  await q('DELETE FROM retirement_settings'); // cascades to retirement_accounts
  await q(`DELETE FROM transactions WHERE account_id LIKE 'zqrt1\\_%'`);
  await q(`DELETE FROM account_balances WHERE account_id LIKE 'zqrt1\\_%'`);
  await q(`DELETE FROM account_valuations WHERE account_id LIKE 'zqrt1\\_%'`);
  await q(`DELETE FROM accounts WHERE id LIKE 'zqrt1\\_%'`);
  await q(`DELETE FROM account_valuations WHERE account_id LIKE 'zqrt2\\_%'`);
  await q(`DELETE FROM accounts WHERE id LIKE 'zqrt2\\_%'`);
  await q(`DELETE FROM account_valuations WHERE account_id LIKE 'zqrt3\\_%'`);
  await q(`DELETE FROM accounts WHERE id LIKE 'zqrt3\\_%'`);
  await q(`DELETE FROM account_valuations WHERE account_id LIKE 'zqrt9\\_%'`);
  await q(`DELETE FROM accounts WHERE id LIKE 'zqrt9\\_%'`);
  await q(`DELETE FROM account_valuations WHERE account_id LIKE 'zqrt12\\_%'`);
  await q(`DELETE FROM accounts WHERE id LIKE 'zqrt12\\_%'`);
};

beforeAll(async () => {
  await resetAuth();
  owner = await bootstrapOwner();
  readTok = { bearer: (await createPersonalToken({ label: 'zqrt1 read', scope: 'read', userId: owner.userId })).token };
});
beforeEach(clear);
afterEach(clear);
afterAll(async () => {
  await clear();
  await resetAuth();
});

describe('retirement route (RT1-I)', () => {
  it('RT1-I1 GET with no row answers settings null, no readings, and the eligible list', async () => {
    await account('zqrt1_k', { subtype: '401k' });
    const r = await get();
    expect(r.status).toBe(200);
    const d = data(r);
    expect(d.settings).toBeNull();
    expect(d.readings).toEqual([]);
    expect(d.accounts.map((a) => a.id)).toContain('zqrt1_k');
  });

  it('RT1-I2 PUT then GET round-trips every field; a second PUT replaces (one row, links replaced)', async () => {
    await account('zqrt1_a', { subtype: '401k' });
    await account('zqrt1_b', { subtype: 'IRA' });
    await account('zqrt1_c', { subtype: 'roth' });
    const first = await put({ ...SETTINGS, accountIds: ['zqrt1_b', 'zqrt1_a'] });
    expect(first.status).toBe(200);
    expect(data(first).settings).toEqual({ ...SETTINGS, annualSpendCents: null, inflationBp: 300, ...NO_SSA, balanceAge: 88, accountIds: ['zqrt1_a', 'zqrt1_b'] });
    expect(data(await get()).settings).toEqual(data(first).settings);
    const next = { birthYear: 1975, birthMonth: 2, retirementAge: 62, withdrawalAge: 67, growthBp: 735 };
    const second = await put({ ...next, accountIds: ['zqrt1_c'] });
    expect(second.status).toBe(200);
    expect(data(await get()).settings).toEqual({ ...next, annualSpendCents: null, inflationBp: 300, ...NO_SSA, balanceAge: 88, accountIds: ['zqrt1_c'] });
    expect((await q('SELECT count(*)::int AS n FROM retirement_settings')).rows[0].n).toBe(1);
    expect((await stored()).links).toEqual(['zqrt1_c']);
  });

  it('RT1-I3 the start is the LATEST reading by valued_at, not the last inserted (negative control)', async () => {
    await account('zqrt1_a');
    // B: the newer date, inserted FIRST (lower id). A: an older date, inserted SECOND (higher id).
    await valuation('zqrt1_a', '2000.00', '2026-11-30T12:00:00Z');
    await valuation('zqrt1_a', '1000.00', '2026-10-01T12:00:00Z');
    const d = data(await put({ ...SETTINGS, accountIds: ['zqrt1_a'] }));
    expect(d.readings).toEqual([{ accountId: 'zqrt1_a', valueCents: 200_000, valuedAt: '2026-11-30' }]);
    expect(d.readings[0].valueCents).not.toBe(100_000); // what last-inserted-wins would give
    expect(data(await get()).readings).toEqual(d.readings);
  });

  it('RT1-I4 two linked accounts: the start is the integer sum of each account\'s own latest reading', async () => {
    await account('zqrt1_a');
    await account('zqrt1_b', { subtype: 'ira' });
    await valuation('zqrt1_a', '0.10', '2026-12-01T12:00:00Z');
    await valuation('zqrt1_a', '999.99', '2026-01-01T12:00:00Z');
    await valuation('zqrt1_b', '0.20', '2026-12-02T12:00:00Z');
    await valuation('zqrt1_b', '0.20', '2026-12-02T12:00:00Z'); // a duplicate reading must not double the account
    const d = data(await put({ ...SETTINGS, accountIds: ['zqrt1_a', 'zqrt1_b'] }));
    expect(d.readings.map((r) => [r.accountId, r.valueCents])).toEqual([['zqrt1_a', 10], ['zqrt1_b', 20]]);
    expect(startingValue(d.readings).startCents).toBe(30);
  });

  it('RT1-I5 a depository, a liability investment and a missing id are each refused, store nothing and echo nothing (negative control; RT3 D1 made brokerage, stock plan and no-subtype eligible)', async () => {
    await account('zqrt1_ok');
    await account('zqrt1_dep', { type: 'depository', subtype: 'checking' });
    await account('zqrt1_liab', { liability: true });
    await put({ ...SETTINGS, accountIds: ['zqrt1_ok'] });
    const before = await stored();
    const messages = new Set<string>();
    for (const bad of ['zqrt1_dep', 'zqrt1_liab', 'zqrt1_missing']) {
      const r = await put({ ...SETTINGS, growthBp: 900, accountIds: ['zqrt1_ok', bad] });
      expect(r.status, bad).toBe(400);
      expect(r.body.error?.code).toBe('INVALID_INPUT');
      expect(r.text).not.toContain(bad);
      messages.add(r.body.error!.message);
    }
    expect(messages.size).toBe(1);
    expect(await stored()).toEqual(before);
  });

  it('RT1-I6 a linked investment account with no reading is null, not 0; the others still sum', async () => {
    await account('zqrt1_a');
    await account('zqrt1_none', { subtype: 'roth' });
    await valuation('zqrt1_a', '500.00', '2026-12-01T12:00:00Z');
    const d = data(await put({ ...SETTINGS, accountIds: ['zqrt1_a', 'zqrt1_none'] }));
    expect(d.readings).toEqual([
      { accountId: 'zqrt1_a', valueCents: 50_000, valuedAt: '2026-12-01' },
      { accountId: 'zqrt1_none', valueCents: null, valuedAt: null },
    ]);
    expect(startingValue(d.readings)).toEqual({ startCents: 50_000, withoutReading: 1, linked: 2 });
  });

  it('RT1-I7 a ledger-mode account with a starting balance and transactions but no valuation reads null, not its running balance', async () => {
    await account('zqrt1_ledger', { mode: 'ledger' });
    await q(`INSERT INTO account_balances (account_id, year, beginning_balance) VALUES ('zqrt1_ledger', 2026, 1234.00)`);
    await q(
      `INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name)
       VALUES ('zqrt1-tx-1', 'zqrt1_ledger', '2026-06-01', -100.00, 'ZQRT1 deposit'),
              ('zqrt1-tx-2', 'zqrt1_ledger', '2026-07-01', -50.00, 'ZQRT1 deposit')`
    );
    const d = data(await put({ ...SETTINGS, accountIds: ['zqrt1_ledger'] }));
    expect(d.readings).toEqual([{ accountId: 'zqrt1_ledger', valueCents: null, valuedAt: null }]);
    expect(startingValue(d.readings).startCents).toBeNull();
  });

  it('RT1-I8 retirement 66 over withdrawal 65, birth year 2999, birth month 13, rate 2501, a birth next month and junk are each 400, no row written (negative control)', async () => {
    const thisMonth = (await q(`SELECT extract(year FROM CURRENT_DATE)::int AS y, extract(month FROM CURRENT_DATE)::int AS m`)).rows[0];
    const nextMonth = thisMonth.m === 12 ? { birthYear: thisMonth.y + 1, birthMonth: 1 } : { birthYear: thisMonth.y, birthMonth: thisMonth.m + 1 };
    const bodies: unknown[] = [
      { ...SETTINGS, retirementAge: 66, withdrawalAge: 65, accountIds: [] },
      { ...SETTINGS, birthYear: 2999, accountIds: [] },
      { ...SETTINGS, birthMonth: 13, accountIds: [] },
      { ...SETTINGS, growthBp: 2501, accountIds: [] },
      { ...SETTINGS, ...nextMonth, accountIds: [] },
      { ...SETTINGS, accountIds: [], zqrt1extra: 1 },
      'not json',
    ];
    for (const body of bodies) {
      const r = await put(body);
      expect(r.status).toBe(400);
      expect(r.body.error?.code).toBe('INVALID_INPUT');
      expect(r.text).not.toMatch(/zqrt1extra|2999|2501/);
    }
    expect(await stored()).toEqual({ settings: [], links: [] });
    // Born this month is age zero, which is allowed.
    expect((await put({ ...SETTINGS, birthYear: thisMonth.y, birthMonth: thisMonth.m, accountIds: [] })).status).toBe(200);
  });

  it('RT1-I9 401 with no credential, 403 for a read-scope token on PUT, 200 for a read-scope GET', async () => {
    expect((await get(null)).status).toBe(401);
    expect((await put({ ...SETTINGS, accountIds: [] }, null)).status).toBe(401);
    expect((await get(readTok)).status).toBe(200);
    const refused = await put({ ...SETTINGS, accountIds: [] }, readTok);
    expect(refused.status).toBe(403);
    expect(refused.body.error?.code).toBe('INSUFFICIENT_SCOPE');
    expect(await stored()).toEqual({ settings: [], links: [] });
  });

  it('RT1-I10 the account list holds every non-liability investment account, brokerage, stock plan and no-subtype included; checking and liability are absent (negative control)', async () => {
    await account('zqrt1_k', { subtype: '401k' });
    await account('zqrt1_i', { subtype: 'IRA' });
    await account('zqrt1_chk', { type: 'depository', subtype: 'checking' });
    await account('zqrt1_liab', { liability: true });
    await account('zqrt1_brok', { subtype: 'brokerage' });
    await account('zqrt1_stock', { subtype: 'stock plan' });
    await account('zqrt1_null', { subtype: null });
    const ours = data(await get()).accounts.filter((a) => a.id.startsWith('zqrt1_'));
    expect(ours.map((a) => a.id).sort()).toEqual(['zqrt1_brok', 'zqrt1_i', 'zqrt1_k', 'zqrt1_null', 'zqrt1_stock']);
    for (const a of data(await get()).accounts) expect(a.type).toBe('investment');
  });

  it('RT1-I11 a PUT with zero accounts is accepted and the start is null', async () => {
    const r = await put({ ...SETTINGS, accountIds: [] });
    expect(r.status).toBe(200);
    const d = data(r);
    expect(d.settings?.accountIds).toEqual([]);
    expect(d.readings).toEqual([]);
    expect(startingValue(d.readings).startCents).toBeNull();
  });

  it('RT1-I12 PUT is atomic: an invalid third account leaves the previous settings and links unchanged', async () => {
    await account('zqrt1_a');
    await account('zqrt1_b', { subtype: 'ira' });
    await put({ ...SETTINGS, accountIds: ['zqrt1_a'] });
    const before = await stored();
    const r = await put({ ...SETTINGS, birthYear: 1970, growthBp: 500, accountIds: ['zqrt1_a', 'zqrt1_b', 'zqrt1_missing'] });
    expect(r.status).toBe(400);
    expect(await stored()).toEqual(before);
  });

  it('RT1-I13 deleting a linked account leaves no dangling link and GET answers 200', async () => {
    await account('zqrt1_a');
    await account('zqrt1_b', { subtype: 'ira' });
    await valuation('zqrt1_a', '100.00', '2026-12-01T12:00:00Z');
    await put({ ...SETTINGS, accountIds: ['zqrt1_a', 'zqrt1_b'] });
    // The app has no account delete that takes valuations with it, so the test removes the row directly.
    await q(`DELETE FROM account_valuations WHERE account_id = 'zqrt1_a'`);
    await q(`DELETE FROM accounts WHERE id = 'zqrt1_a'`);
    expect((await stored()).links).toEqual(['zqrt1_b']);
    const r = await get();
    expect(r.status).toBe(200);
    expect(data(r).settings?.accountIds).toEqual(['zqrt1_b']);
    expect(data(r).readings).toEqual([{ accountId: 'zqrt1_b', valueCents: null, valuedAt: null }]);
  });

  it('RT1-I14 no answer carries an account number, token or persistent id; only ids, names, types, subtypes, cents and dates', async () => {
    await account('zqrt1_a');
    await valuation('zqrt1_a', '321.00', '2026-12-01T12:00:00Z');
    const answers = [await put({ ...SETTINGS, accountIds: ['zqrt1_a'] }), await get(), await get(readTok)];
    for (const a of answers) {
      expect(a.status).toBe(200);
      for (const canary of [TOKEN_CANARY, PERSIST_CANARY, MASK_CANARY]) expect(a.text).not.toContain(canary);
      const d = data(a);
      for (const c of d.accounts) expect(Object.keys(c).sort()).toEqual(['id', 'name', 'subtype', 'type']);
      for (const r of d.readings) expect(Object.keys(r).sort()).toEqual(['accountId', 'valueCents', 'valuedAt']);
    }
  });
});

describe('retirement route, drawdown (RT2-I)', () => {
  const spendRow = async () =>
    (await q('SELECT annual_spend_cents, inflation_bp, count(*) OVER ()::int AS n FROM retirement_settings')).rows;

  it('RT2-I1 a row inserted with only the RT1 columns reads back with spend null and inflation 300, and parses the schema', async () => {
    await q(
      `INSERT INTO retirement_settings (singleton, birth_year, birth_month, retirement_age, withdrawal_age, growth_bp)
       VALUES (TRUE, 1980, 6, 60, 65, 700)`
    );
    const r = await get();
    expect(r.status).toBe(200);
    expect(RetirementSettingsResponseSchema.safeParse(r.body.data).success).toBe(true);
    expect(data(r).settings).toMatchObject({ annualSpendCents: null, inflationBp: 300 });
  });

  it('RT2-I2 spend 4,800,000 at 250 bp round-trips exactly; a second PUT with spend null stores NULL, still one row', async () => {
    const first = await put({ ...SETTINGS, annualSpendCents: 4_800_000, inflationBp: 250, accountIds: [] });
    expect(first.status).toBe(200);
    expect(data(first).settings).toMatchObject({ annualSpendCents: 4_800_000, inflationBp: 250 });
    expect(data(await get()).settings).toEqual(data(first).settings);
    expect(await spendRow()).toEqual([{ annual_spend_cents: 4_800_000, inflation_bp: 250, n: 1 }]);
    const cleared = await put({ ...SETTINGS, annualSpendCents: null, inflationBp: 250, accountIds: [] });
    expect(cleared.status).toBe(200);
    expect(data(await get()).settings?.annualSpendCents).toBeNull();
    expect(await spendRow()).toEqual([{ annual_spend_cents: null, inflation_bp: 250, n: 1 }]);
  });

  it('RT2-I2 a spend of 0 is accepted and stored as 0, never null (GATES A0-1)', async () => {
    const r = await put({ ...SETTINGS, annualSpendCents: 0, inflationBp: 300, accountIds: [] });
    expect(r.status).toBe(200);
    expect(data(await get()).settings?.annualSpendCents).toBe(0);
    expect(await spendRow()).toEqual([{ annual_spend_cents: 0, inflation_bp: 300, n: 1 }]);
  });

  it('RT2-I3 a PUT that omits both new fields stores spend NULL and inflation 300; the earlier spend is not kept (negative control)', async () => {
    await put({ ...SETTINGS, annualSpendCents: 4_800_000, inflationBp: 500, accountIds: [] });
    const r = await put({ ...SETTINGS, accountIds: [] });
    expect(r.status).toBe(200);
    expect(data(r).settings).toMatchObject({ annualSpendCents: null, inflationBp: 300 });
    expect(await spendRow()).toEqual([{ annual_spend_cents: null, inflation_bp: 300, n: 1 }]);
  });

  it('RT2-I4 out-of-range, fractional and string values are each 400 and the stored row is unchanged (negative control)', async () => {
    await put({ ...SETTINGS, annualSpendCents: 4_800_000, inflationBp: 250, accountIds: [] });
    const before = await stored();
    const bodies = [
      { annualSpendCents: -1 },
      { annualSpendCents: 1.5 },
      { annualSpendCents: 1_000_000_001 },
      { annualSpendCents: '5' },
      { inflationBp: -1 },
      { inflationBp: 2501 },
      { inflationBp: 2.5 },
    ];
    for (const extra of bodies) {
      const r = await put({ ...SETTINGS, accountIds: [], ...extra });
      expect(r.status, JSON.stringify(extra)).toBe(400);
      expect(r.body.error?.code).toBe('INVALID_INPUT');
    }
    expect(await stored()).toEqual(before);
  });

  it('RT2-I5 a refused spend is not echoed in the answer', async () => {
    const r = await put({ ...SETTINGS, annualSpendCents: 1_000_000_777, accountIds: [] });
    expect(r.status).toBe(400);
    expect(r.text).not.toContain('1000000777');
    expect(r.text).not.toContain('777');
  });

  it('RT2-I6 a valid spend with an ineligible account is refused with the fixed sentence; spend, inflation and links are unchanged', async () => {
    await account('zqrt2_ok');
    await account('zqrt2_dep', { type: 'depository', subtype: 'checking' });
    await put({ ...SETTINGS, annualSpendCents: 1_200_000, inflationBp: 300, accountIds: ['zqrt2_ok'] });
    const before = await stored();
    const r = await put({ ...SETTINGS, annualSpendCents: 4_800_000, inflationBp: 900, accountIds: ['zqrt2_ok', 'zqrt2_dep'] });
    expect(r.status).toBe(400);
    expect(r.body.error?.message).toBe('Only an investment account that is not a liability can be linked.');
    expect(await stored()).toEqual(before);
    expect(await spendRow()).toEqual([{ annual_spend_cents: 1_200_000, inflation_bp: 300, n: 1 }]);
  });

  it('RT2-I7 the maximum values (spend 1,000,000,000, inflation 2500) round-trip exactly', async () => {
    const r = await put({ ...SETTINGS, annualSpendCents: 1_000_000_000, inflationBp: 2500, accountIds: [] });
    expect(r.status).toBe(200);
    expect(data(await get()).settings).toMatchObject({ annualSpendCents: 1_000_000_000, inflationBp: 2500 });
    expect(await spendRow()).toEqual([{ annual_spend_cents: 1_000_000_000, inflation_bp: 2500, n: 1 }]);
  });

  it('RT2-I8 401 with no credential, 403 for a read-scope PUT with a spend, 200 for a read-scope GET carrying both fields', async () => {
    await put({ ...SETTINGS, annualSpendCents: 2_400_000, inflationBp: 300, accountIds: [] });
    expect((await put({ ...SETTINGS, annualSpendCents: 1, accountIds: [] }, null)).status).toBe(401);
    const refused = await put({ ...SETTINGS, annualSpendCents: 1, accountIds: [] }, readTok);
    expect(refused.status).toBe(403);
    expect(refused.body.error?.code).toBe('INSUFFICIENT_SCOPE');
    const r = await get(readTok);
    expect(r.status).toBe(200);
    expect(data(r).settings).toMatchObject({ annualSpendCents: 2_400_000, inflationBp: 300 });
  });

  it('RT2-I9 the database is the backstop: a negative spend and an inflation of 2501 raise check violations', async () => {
    await put({ ...SETTINGS, accountIds: [] });
    await expect(q('UPDATE retirement_settings SET annual_spend_cents = -1')).rejects.toMatchObject({
      code: '23514', constraint: 'retirement_settings_annual_spend_range',
    });
    await expect(q('UPDATE retirement_settings SET inflation_bp = 2501')).rejects.toMatchObject({
      code: '23514', constraint: 'retirement_settings_inflation_bp_range',
    });
    // A zero spend is allowed by the CHECK (GATES A0-1).
    expect((await q('UPDATE retirement_settings SET annual_spend_cents = 0')).rowCount).toBe(1);
  });

  it('RT2-I10 with a spend stored, the account list is unchanged by the spend and the start is still the latest reading', async () => {
    await account('zqrt2_k', { subtype: '401k' });
    await account('zqrt2_brok', { subtype: 'brokerage' });
    await valuation('zqrt2_k', '2000.00', '2026-11-30T12:00:00Z');
    await valuation('zqrt2_k', '1000.00', '2026-10-01T12:00:00Z');
    const d = data(await put({ ...SETTINGS, annualSpendCents: 1_200_000, inflationBp: 300, accountIds: ['zqrt2_k'] }));
    expect(d.accounts.filter((a) => a.id.startsWith('zqrt2_')).map((a) => a.id)).toEqual(['zqrt2_brok', 'zqrt2_k']);
    expect(d.readings).toEqual([{ accountId: 'zqrt2_k', valueCents: 200_000, valuedAt: '2026-11-30' }]);
  });
});

describe('retirement route, any investment account (RT3-I)', () => {
  // Explicit names, so the picker's `ORDER BY name, id` is visible: name order differs from id order, and zqrt3_k and
  // zqrt3_null share a name so the id tie-break shows too. Single upper-case letters after a common prefix sort the same
  // under every collation.
  const named = async (id: string, name: string, over: Parameters<typeof account>[1]) => {
    await account(id, over);
    await q('UPDATE accounts SET name = $2 WHERE id = $1', [id, name]);
  };
  const eligibleSix = async () => {
    await named('zqrt3_brok', 'ZQRT3 F', { subtype: 'brokerage' });
    await named('zqrt3_stock', 'ZQRT3 A', { subtype: 'stock plan' });
    await named('zqrt3_null', 'ZQRT3 C', { subtype: null });
    await named('zqrt3_k', 'ZQRT3 C', { subtype: '401k' });
    await named('zqrt3_ira', 'ZQRT3 E', { subtype: 'IRA' });
    await named('zqrt3_empty', 'ZQRT3 B', { subtype: '' });
  };
  // Every field set explicitly: a type, a subtype and a liability flag, so no default decides what the control proves.
  const ineligibleFive = async () => {
    await account('zqrt3_dep', { type: 'depository', subtype: '401k', liability: false });
    await account('zqrt3_depnull', { type: 'depository', subtype: null, liability: false });
    await account('zqrt3_lib_k', { type: 'investment', subtype: '401k', liability: true });
    await account('zqrt3_lib_null', { type: 'investment', subtype: null, liability: true });
    await account('zqrt3_lib_brok', { type: 'investment', subtype: 'brokerage', liability: true });
  };
  const ours = (d: RetirementSettingsResponse) => d.accounts.filter((a) => a.id.startsWith('zqrt3_'));

  it('RT3-I1 the picker offers every non-liability investment account, whatever its subtype, in name then id order', async () => {
    await eligibleSix();
    const r = await get();
    expect(r.status).toBe(200);
    expect(ours(data(r)).map((a) => [a.id, a.subtype])).toEqual([
      ['zqrt3_stock', 'stock plan'],
      ['zqrt3_empty', ''],
      ['zqrt3_k', '401k'],
      ['zqrt3_null', null],
      ['zqrt3_ira', 'IRA'],
      ['zqrt3_brok', 'brokerage'],
    ]);
  });

  it('RT3-I2 a brokerage, a stock plan and a no-subtype account are accepted and stored', async () => {
    await eligibleSix();
    const r = await put({ ...SETTINGS, accountIds: ['zqrt3_stock', 'zqrt3_null', 'zqrt3_brok'] });
    expect(r.status).toBe(200);
    expect(data(r).settings?.accountIds).toEqual(['zqrt3_brok', 'zqrt3_null', 'zqrt3_stock']);
    expect((await stored()).links).toEqual(['zqrt3_brok', 'zqrt3_null', 'zqrt3_stock']);
  });

  it('RT3-I3 the newly eligible accounts sum like a 401k: latest reading wins, cents are exact, no reading is null', async () => {
    await eligibleSix();
    // The newer date inserted FIRST, the older one SECOND, so last-inserted-wins would pick the wrong one.
    await valuation('zqrt3_brok', '2000.00', '2026-11-30T12:00:00Z');
    await valuation('zqrt3_brok', '1000.00', '2026-10-01T12:00:00Z');
    await valuation('zqrt3_stock', '500.50', '2026-12-01T12:00:00Z');
    const d = data(await put({ ...SETTINGS, accountIds: ['zqrt3_brok', 'zqrt3_stock', 'zqrt3_null'] }));
    expect(d.readings).toEqual([
      { accountId: 'zqrt3_brok', valueCents: 200_000, valuedAt: '2026-11-30' },
      { accountId: 'zqrt3_null', valueCents: null, valuedAt: null },
      { accountId: 'zqrt3_stock', valueCents: 50_050, valuedAt: '2026-12-01' },
    ]);
    expect(startingValue(d.readings).startCents).toBe(250_050);
    expect(data(await get()).readings).toEqual(d.readings);
  });

  it('RT3-I4 a depository of any subtype and a liability of any subtype are never offered (negative control)', async () => {
    await eligibleSix();
    await ineligibleFive();
    const d = data(await get());
    const ids = ours(d).map((a) => a.id);
    for (const bad of ['zqrt3_dep', 'zqrt3_depnull', 'zqrt3_lib_k', 'zqrt3_lib_null', 'zqrt3_lib_brok']) expect(ids, bad).not.toContain(bad);
    expect(ids).toHaveLength(6);
    for (const a of d.accounts) expect(a.type).toBe('investment');
  });

  it('RT3-I5 a depository, a liability of any subtype and a missing id are each refused with the one sentence, write nothing and echo nothing (negative control)', async () => {
    await eligibleSix();
    await ineligibleFive();
    expect((await put({ ...SETTINGS, accountIds: ['zqrt3_brok'] })).status).toBe(200);
    const before = await stored();
    const messages = new Set<string>();
    for (const bad of ['zqrt3_dep', 'zqrt3_depnull', 'zqrt3_lib_k', 'zqrt3_lib_null', 'zqrt3_lib_brok', 'zqrt3_missing']) {
      const r = await put({ ...SETTINGS, growthBp: 900, accountIds: ['zqrt3_brok', bad] });
      expect(r.status, bad).toBe(400);
      expect(r.body.error?.code, bad).toBe('INVALID_INPUT');
      expect(r.body.error?.message, bad).toBe('Only an investment account that is not a liability can be linked.');
      expect(r.text, bad).not.toContain(bad);
      messages.add(r.body.error!.message);
      expect(await stored(), bad).toEqual(before);
    }
    expect(messages.size).toBe(1);
  });

  it('RT3-I6 a stored link survives a later change to a liability until the next save, which cannot keep it', async () => {
    await eligibleSix();
    await valuation('zqrt3_brok', '300.00', '2026-12-01T12:00:00Z');
    expect((await put({ ...SETTINGS, accountIds: ['zqrt3_brok', 'zqrt3_k'] })).status).toBe(200);
    await q(`UPDATE accounts SET is_liability = true WHERE id = 'zqrt3_brok'`);
    // Write-time only: the link and its reading still count, but the picker no longer offers the account.
    const d = data(await get());
    expect(d.settings?.accountIds).toEqual(['zqrt3_brok', 'zqrt3_k']);
    expect(d.readings).toContainEqual({ accountId: 'zqrt3_brok', valueCents: 30_000, valuedAt: '2026-12-01' });
    expect(ours(d).map((a) => a.id)).not.toContain('zqrt3_brok');
    // Echoing the old link is refused and changes nothing; a save without it drops the link.
    const before = await stored();
    const echoed = await put({ ...SETTINGS, accountIds: ['zqrt3_brok', 'zqrt3_k'] });
    expect(echoed.status).toBe(400);
    expect(echoed.body.error?.message).toBe('Only an investment account that is not a liability can be linked.');
    expect(await stored()).toEqual(before);
    const dropped = await put({ ...SETTINGS, accountIds: ['zqrt3_k'] });
    expect(dropped.status).toBe(200);
    expect((await stored()).links).toEqual(['zqrt3_k']);
  });
});

describe('retirement route, Social Security benefits (RT9-I)', () => {
  const SSA_COLS =
    'ssa_claim_age, ssa_benefit_62_cents, ssa_benefit_63_cents, ssa_benefit_64_cents, ssa_benefit_65_cents, ssa_benefit_66_cents, ssa_benefit_67_cents, ssa_benefit_68_cents, ssa_benefit_69_cents, ssa_benefit_70_cents';
  const ssaRow = async () => (await q(`SELECT ${SSA_COLS}, count(*) OVER ()::int AS n FROM retirement_settings`)).rows;
  const ALL_NULL = {
    ssa_claim_age: null, ssa_benefit_62_cents: null, ssa_benefit_63_cents: null, ssa_benefit_64_cents: null, ssa_benefit_65_cents: null,
    ssa_benefit_66_cents: null, ssa_benefit_67_cents: null, ssa_benefit_68_cents: null, ssa_benefit_69_cents: null, ssa_benefit_70_cents: null,
  };

  it('RT9-I1 a row inserted with only the RT1 and RT2 columns reads back with no claim age and nine null amounts, and parses', async () => {
    await q(
      `INSERT INTO retirement_settings (singleton, birth_year, birth_month, retirement_age, withdrawal_age, growth_bp, annual_spend_cents, inflation_bp)
       VALUES (TRUE, 1980, 6, 60, 65, 700, 2400000, 250)`
    );
    const r = await get();
    expect(r.status).toBe(200);
    expect(RetirementSettingsResponseSchema.safeParse(r.body.data).success).toBe(true);
    expect(data(r).settings).toMatchObject({ ...NO_SSA, annualSpendCents: 2_400_000, inflationBp: 250 });
  });

  it('RT9-I2 claim 65 with amounts for 62, 65 and 70 round-trips exactly; the six omitted ages are null; one row', async () => {
    const body = { ...SETTINGS, annualSpendCents: 2_400_000, ssaClaimAge: 65, ssaBenefits: { age62: 120_000, age65: 160_000, age70: 210_000 }, accountIds: [] };
    const first = await put(body);
    expect(first.status).toBe(200);
    const expected = { ...NO_SSA.ssaBenefits, age62: 120_000, age65: 160_000, age70: 210_000 };
    expect(data(first).settings).toMatchObject({ ssaClaimAge: 65, ssaBenefits: expected });
    expect(data(await get()).settings).toEqual(data(first).settings);
    expect(await ssaRow()).toEqual([{ ...ALL_NULL, ssa_claim_age: 65, ssa_benefit_62_cents: 120_000, ssa_benefit_65_cents: 160_000, ssa_benefit_70_cents: 210_000, n: 1 }]);
  });

  it('RT9-I3 a second PUT omitting both fields stores null for all ten; the earlier values are not kept (negative control)', async () => {
    await put({ ...SETTINGS, ssaClaimAge: 67, ssaBenefits: { age62: 100_000, age67: 150_000 }, accountIds: [] });
    const r = await put({ ...SETTINGS, accountIds: [] });
    expect(r.status).toBe(200);
    expect(data(r).settings).toMatchObject(NO_SSA);
    expect(await ssaRow()).toEqual([{ ...ALL_NULL, n: 1 }]);
    // An object with some keys omitted writes those keys null too, never the stored value.
    await put({ ...SETTINGS, ssaClaimAge: 67, ssaBenefits: { age62: 100_000, age67: 150_000 }, accountIds: [] });
    await put({ ...SETTINGS, ssaClaimAge: 67, ssaBenefits: { age67: 150_000 }, accountIds: [] });
    expect(await ssaRow()).toEqual([{ ...ALL_NULL, ssa_claim_age: 67, ssa_benefit_67_cents: 150_000, n: 1 }]);
  });

  it('RT9-I4 amounts of 0 and 1,000,000 are accepted and stored; 0 reads back as 0, never null', async () => {
    const r = await put({ ...SETTINGS, ssaClaimAge: 62, ssaBenefits: { age62: 0, age70: 1_000_000 }, accountIds: [] });
    expect(r.status).toBe(200);
    const s = data(await get()).settings!;
    expect(s.ssaBenefits.age62).toBe(0);
    expect(s.ssaBenefits.age62).not.toBeNull();
    expect(s.ssaBenefits.age70).toBe(1_000_000);
    expect(await ssaRow()).toEqual([{ ...ALL_NULL, ssa_claim_age: 62, ssa_benefit_62_cents: 0, ssa_benefit_70_cents: 1_000_000, n: 1 }]);
  });

  it('RT9-I5 a claim age of 61, amounts of -1, 1,000,001, a fraction, a string and an age71 key are each 400, change nothing, echo nothing', async () => {
    await put({ ...SETTINGS, ssaClaimAge: 66, ssaBenefits: { age66: 140_000 }, accountIds: [] });
    const before = await stored();
    const bodies: Array<{ extra: Record<string, unknown>; canary: string }> = [
      { extra: { ssaClaimAge: 61 }, canary: '61' },
      { extra: { ssaBenefits: { age62: -1 } }, canary: '-1' },
      { extra: { ssaBenefits: { age63: 1_000_777 } }, canary: '1000777' },
      { extra: { ssaBenefits: { age64: 777.5 } }, canary: '777.5' },
      { extra: { ssaBenefits: { age65: '7770' } }, canary: '7770' },
      { extra: { ssaBenefits: { age71: 777_001 } }, canary: 'age71' },
    ];
    for (const { extra, canary } of bodies) {
      const r = await put({ ...SETTINGS, accountIds: [], ...extra });
      expect(r.status, JSON.stringify(extra)).toBe(400);
      expect(r.body.error?.code).toBe('INVALID_INPUT');
      expect(r.text, JSON.stringify(extra)).not.toContain(canary);
    }
    expect(await stored()).toEqual(before);
    expect(await ssaRow()).toEqual([{ ...ALL_NULL, ssa_claim_age: 66, ssa_benefit_66_cents: 140_000, n: 1 }]);
  });

  it('RT9-I6 a claim age of 65 whose amount is null is accepted and stored as such', async () => {
    const r = await put({ ...SETTINGS, ssaClaimAge: 65, ssaBenefits: { age62: 100_000, age65: null }, accountIds: [] });
    expect(r.status).toBe(200);
    expect(data(r).settings).toMatchObject({ ssaClaimAge: 65, ssaBenefits: { ...NO_SSA.ssaBenefits, age62: 100_000 } });
    expect(await ssaRow()).toEqual([{ ...ALL_NULL, ssa_claim_age: 65, ssa_benefit_62_cents: 100_000, n: 1 }]);
  });

  it('RT9-I7 a PUT with refused SSA input leaves the links and the other settings unchanged (atomic)', async () => {
    await account('zqrt9_a');
    await account('zqrt9_b', { subtype: 'brokerage' });
    await put({ ...SETTINGS, annualSpendCents: 1_200_000, ssaClaimAge: 62, ssaBenefits: { age62: 90_000 }, accountIds: ['zqrt9_a'] });
    const before = await stored();
    const r = await put({
      ...SETTINGS, birthYear: 1970, growthBp: 500, annualSpendCents: 4_800_000, ssaClaimAge: 63, ssaBenefits: { age63: 1_000_001 },
      accountIds: ['zqrt9_a', 'zqrt9_b'],
    });
    expect(r.status).toBe(400);
    expect(await stored()).toEqual(before);
    expect(before.links).toEqual(['zqrt9_a']);
  });

  it('RT9-I8 401 with no credential, 403 for a read-scope PUT, 200 for a read-scope GET carrying the new fields', async () => {
    await put({ ...SETTINGS, ssaClaimAge: 68, ssaBenefits: { age68: 170_000 }, accountIds: [] });
    expect((await get(null)).status).toBe(401);
    expect((await put({ ...SETTINGS, ssaClaimAge: 62, accountIds: [] }, null)).status).toBe(401);
    const refused = await put({ ...SETTINGS, ssaClaimAge: 62, accountIds: [] }, readTok);
    expect(refused.status).toBe(403);
    expect(refused.body.error?.code).toBe('INSUFFICIENT_SCOPE');
    const r = await get(readTok);
    expect(r.status).toBe(200);
    expect(data(r).settings).toMatchObject({ ssaClaimAge: 68, ssaBenefits: { ...NO_SSA.ssaBenefits, age68: 170_000 } });
  });
});

describe('retirement route, balance age (RT12-I)', () => {
  const balanceAgeOf = async () => (await q('SELECT balance_age FROM retirement_settings')).rows.map((r) => Number(r.balance_age));

  it('RT12-I1 a row written with only RT1 and RT2 columns reads back balanceAge 88 and parses the answer schema', async () => {
    await q(
      `INSERT INTO retirement_settings (singleton, birth_year, birth_month, retirement_age, withdrawal_age, growth_bp, annual_spend_cents, inflation_bp)
       VALUES (TRUE, 1980, 6, 60, 65, 700, NULL, 300)`
    );
    const r = await get();
    expect(r.status).toBe(200);
    expect(RetirementSettingsResponseSchema.safeParse(r.body.data).success).toBe(true);
    expect(data(r).settings?.balanceAge).toBe(88);
  });

  it('RT12-I2 PUT with balanceAge 92 then GET round-trips it exactly, in one row', async () => {
    await account('zqrt12_a', { subtype: 'brokerage' });
    const first = await put({ ...SETTINGS, balanceAge: 92, accountIds: ['zqrt12_a'] });
    expect(first.status).toBe(200);
    expect(data(first).settings?.balanceAge).toBe(92);
    expect(data(await get()).settings).toEqual({ ...SETTINGS, annualSpendCents: null, inflationBp: 300, ...NO_SSA, balanceAge: 92, accountIds: ['zqrt12_a'] });
    expect(await balanceAgeOf()).toEqual([92]);
  });

  it('RT12-I3 a second PUT omitting balanceAge stores 88; the earlier 92 is not kept (negative control)', async () => {
    await put({ ...SETTINGS, balanceAge: 92, accountIds: [] });
    expect(await balanceAgeOf()).toEqual([92]);
    const second = await put({ ...SETTINGS, accountIds: [] });
    expect(second.status).toBe(200);
    expect(data(second).settings?.balanceAge).toBe(88);
    expect(data(await get()).settings?.balanceAge).toBe(88);
    expect(await balanceAgeOf()).toEqual([88]);
  });

  it('RT12-I4 18 (with retirement age 18) and 100 are accepted and stored', async () => {
    const low = await put({ ...SETTINGS, retirementAge: 18, withdrawalAge: 18, balanceAge: 18, accountIds: [] });
    expect(low.status).toBe(200);
    expect(await balanceAgeOf()).toEqual([18]);
    const high = await put({ ...SETTINGS, balanceAge: 100, accountIds: [] });
    expect(high.status).toBe(200);
    expect(await balanceAgeOf()).toEqual([100]);
    expect(data(await get()).settings?.balanceAge).toBe(100);
  });

  it('RT12-I5 17, 101, 88.5, "88", null, and 59 against retirement age 60 are each 400; nothing written, nothing echoed', async () => {
    await put({ ...SETTINGS, balanceAge: 90, accountIds: [] });
    const before = await stored();
    for (const v of [17, 101, 88.5, '88', null, 59]) {
      const r = await put({ ...SETTINGS, birthYear: 1971, balanceAge: v, accountIds: [] });
      expect(r.status, String(v)).toBe(400);
      expect(r.body.success).toBe(false);
      expect(await stored(), String(v)).toEqual(before);
      if (typeof v === 'number') expect(r.text, String(v)).not.toContain(String(v));
      expect(r.text).not.toContain('1971');
    }
    expect(await balanceAgeOf()).toEqual([90]);
  });

  it('RT12-I6 retirement age 95 with balanceAge omitted is 400 and writes nothing (links and other settings unchanged)', async () => {
    await account('zqrt12_a', { subtype: 'brokerage' });
    await account('zqrt12_b', { subtype: '401k' });
    await put({ ...SETTINGS, accountIds: ['zqrt12_a'] });
    const before = await stored();
    const r = await put({ ...SETTINGS, retirementAge: 95, withdrawalAge: 95, growthBp: 500, accountIds: ['zqrt12_a', 'zqrt12_b'] });
    expect(r.status).toBe(400);
    expect(await stored()).toEqual(before);
    expect(before.links).toEqual(['zqrt12_a']);
  });

  it('RT12-I7 401 with no credential, 403 for a read-scope PUT, 200 for a read-scope GET carrying balanceAge', async () => {
    await put({ ...SETTINGS, balanceAge: 91, accountIds: [] });
    expect((await get(null)).status).toBe(401);
    expect((await put({ ...SETTINGS, balanceAge: 70, accountIds: [] }, null)).status).toBe(401);
    const refused = await put({ ...SETTINGS, balanceAge: 70, accountIds: [] }, readTok);
    expect(refused.status).toBe(403);
    expect(refused.body.error?.code).toBe('INSUFFICIENT_SCOPE');
    expect(await balanceAgeOf()).toEqual([91]);
    const r = await get(readTok);
    expect(r.status).toBe(200);
    expect(data(r).settings?.balanceAge).toBe(91);
  });

  it('RT12-I8 raising the retirement age above 88 without sending balanceAge is refused: the effective 88 is judged, not the stored value', async () => {
    await put({ ...SETTINGS, balanceAge: 95, accountIds: [] });
    expect(await balanceAgeOf()).toEqual([95]);
    const before = await stored();
    // The stored 95 would allow retirement at 90; the omitted field is 88, which does not.
    const r = await put({ ...SETTINGS, retirementAge: 90, withdrawalAge: 90, accountIds: [] });
    expect(r.status).toBe(400);
    expect(await stored()).toEqual(before);
    // Sent explicitly, the same raise is accepted.
    expect((await put({ ...SETTINGS, retirementAge: 90, withdrawalAge: 90, balanceAge: 95, accountIds: [] })).status).toBe(200);
  });
});
