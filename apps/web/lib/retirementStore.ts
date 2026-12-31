// Retirement projection (RT1) — THE STORE. Every read and write of the two retirement tables
// (migrations/1795100000000_retirement_projection.sql) goes through this file: the household's one settings row, the set
// of linked accounts, the accounts the picker may offer, and each linked account's latest balance reading. The page and
// the route both call `loadRetirement`, so they cannot disagree about which accounts count or which reading is current.
//
// ─── "LATEST" IS THE SHARED REDUCER, NEVER A QUERY SHAPE ──────────────────────────────────────
//
// `account_valuations` is append-only. The current reading of an account is a DERIVED read: every reading of every linked
// account is fetched with no ordering at all and reduced by `latestValuationByAccount` (lib/domain/valuation.ts), the one
// newest-wins reducer the dashboard, net worth and properties already use. Nothing here sorts, limits or picks a first
// row, so a back-dated reading entered later (a higher id, a later arrival) can never pose as current, and there is no
// second reducer to drift from the first. Every source counts (manual, Plaid, derived): filtering on one would miss the
// others.
//
// The reducer is run twice over the same rows. Once with each reading's value in integer cents, which is the value. Once
// with each reading's instant in milliseconds, which is, by the reducer's own definition, the instant of the winning
// reading; its calendar day is then looked up among the rows with exactly that instant. Both answers therefore describe
// the same reading without this file ever choosing one.
//
// A ledger-mode account's running balance (its yearly starting balance plus its transactions) is NOT a reading and is never
// read here: a linked account with no valuation row reports `null`, which the page shows as "—".
//
// ─── MONEY ────────────────────────────────────────────────────────────────────────────────────
//
// A reading arrives as Postgres's own text for the NUMERIC(14,2) value and becomes integer cents by an exact decimal
// parse (`numericToCents`), per account, before anything adds it; the starting value is then a sum of integers.
//
// ─── WHICH ACCOUNTS ───────────────────────────────────────────────────────────────────────────
//
// The picker offers, and the save accepts, an account of type `investment` that is not a liability, whatever its subtype
// (RT3 D1, supersedes RT1 A0-1, which allowed only fifteen retirement subtypes). A brokerage, a stock plan, a 401k, an IRA,
// an account whose subtype is NULL or empty, and any subtype that does not exist yet are all eligible; the owner decides
// what counts as retirement money by what he links, and the page sums a brokerage exactly like a 401k. The rule is two SQL
// predicates and nothing else, applied identically in the picker query and in the write-time check, so there is no JS
// filter left to drift from either. `NOT is_liability` is the sign guard: a liability's valuation is a debt stored
// positive, and letting one in would add a debt to the starting value as if it were an asset. The subtype column is never
// compared at all, so a NULL subtype cannot fall out through `subtype = ...` or `IS NOT NULL`. The check is made at WRITE
// time only (see the migration header): an account linked while eligible stays linked, and its reading still counts, if
// its type changes or it becomes a liability later; the next save drops it, because the form no longer offers it.
//
// ─── THE SAVE IS ONE TRANSACTION ──────────────────────────────────────────────────────────────
//
// Upsert the settings row, delete the old links, insert the new set: in that order, in one transaction, after every rule
// has been checked inside it. The settings row is never deleted (its ON DELETE CASCADE would take the links with it), and a
// refused or failed save rolls back, leaving the previous settings and links exactly as they were.
//
// ─── NO CLOCK BUT THE DATABASE'S ──────────────────────────────────────────────────────────────
//
// "Birth is not after today" is judged against CURRENT_DATE read inside the saving transaction. No JS clock is read.
//
// ─── NO LEDGER DATA ───────────────────────────────────────────────────────────────────────────
//
// The two retirement tables, `accounts` (id, name, type, subtype, the liability flag) and `account_valuations`. No
// `transactions` row, category or gift is read, so the page and the route are numeric-only surfaces.
//
// ─── RT2: THE SPEND AND THE INFLATION RATE ────────────────────────────────────────────────────
//
// Two typed inputs on the same row (migrations/1795200000000_retirement_drawdown.sql). The spend is an INTEGER of cents, so
// the driver returns a number, and NULL is read back as `null` ("no drawdown"), never as 0. The save writes BOTH columns
// every time, because a PUT replaces the whole form: an omitted spend is written NULL and an omitted inflation is written
// as `RETIREMENT_INFLATION_DEFAULT_BP`, so a stale form that does not know the fields cannot silently keep an old spend.
// The column default is never relied on for a write.
//
// ─── RT9: THE CLAIM AGE AND THE NINE MONTHLY BENEFITS ─────────────────────────────────────────
//
// Ten more typed inputs on the same row (migrations/1795300000000_retirement_ssa_benefits.sql): `ssa_claim_age` and
// `ssa_benefit_62_cents` to `ssa_benefit_70_cents`, all INTEGER, so the driver returns numbers. NULL reads back as `null`
// and is never replaced by 0 or by another age's amount; a stored 0 reads back as 0. Every save writes ALL TEN, nulls
// included, for the RT2 reason: a PUT replaces the whole form, so an omitted claim age, an omitted `ssaBenefits` object
// or an omitted key inside it is written NULL and an earlier value cannot survive a form that did not send it. The column
// list is spelled out once (`SSA_COLUMNS`) and read in the same order the contract lists the ages, so the SELECT, the
// INSERT and the UPDATE cannot name different columns.
//
// ─── RT12: THE BALANCE AGE ────────────────────────────────────────────────────────────────────
//
// One more typed input on the same row (migrations/1795500000000_retirement_balance_age.sql): `balance_age`, an INTEGER
// that is NOT NULL, so it is read back as stored and never replaced on read. The default 88 is applied in exactly one
// place, the save: an omitted `balanceAge` is written as `RETIREMENT_BALANCE_AGE_DEFAULT` for the RT2 reason (a PUT
// replaces the whole form, so a stale form that does not know the field cannot keep an earlier age). The column default is
// never relied on for a write, and the read never substitutes 88 for anything: the column cannot be NULL, so there is
// nothing to substitute.

import db from './db';
import { latestValuationByAccount } from './domain/valuation';
import { numericToCents, ssaKey } from './domain/retirementProjection';
import {
  RETIREMENT_BALANCE_AGE_DEFAULT,
  RETIREMENT_INFLATION_DEFAULT_BP,
  RETIREMENT_SSA_AGES,
  type RetirementAccountChoice,
  type RetirementReading,
  type RetirementSettings,
  type RetirementSettingsRequest,
  type RetirementSettingsResponse,
} from '@b8/contracts/retirement';

type Queryable = { query: typeof db.query };

/**
 * RT9: the nine benefit columns in claim-age order, each paired with its contract key. Spelled out rather than built from
 * the age, so a search for a column name finds every statement that reads or writes it.
 */
const SSA_COLUMN_NAMES = [
  'ssa_benefit_62_cents', 'ssa_benefit_63_cents', 'ssa_benefit_64_cents', 'ssa_benefit_65_cents', 'ssa_benefit_66_cents',
  'ssa_benefit_67_cents', 'ssa_benefit_68_cents', 'ssa_benefit_69_cents', 'ssa_benefit_70_cents',
] as const;
const SSA_COLUMNS = RETIREMENT_SSA_AGES.map((age, i) => ({ age, key: ssaKey(age), column: SSA_COLUMN_NAMES[i] }));

/** Why a save was refused. The route turns each into a fixed sentence that echoes nothing of the input. */
export type RetirementSaveRefusal = 'BIRTH_AFTER_TODAY' | 'ACCOUNT_NOT_ELIGIBLE';

export type RetirementSaveResult = { ok: true; value: RetirementSettingsResponse } | { ok: false; refusal: RetirementSaveRefusal };

/** A refusal carried out of the transaction so it rolls back and the route still answers 400. */
class Refusal extends Error {
  constructor(readonly refusal: RetirementSaveRefusal) { super('refused'); }
}

async function inTransaction<T>(begin: string, work: (q: Queryable) => Promise<T>): Promise<T> {
  const client = await db.connect();
  try {
    await client.query(begin);
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** The database's date as 'YYYY-MM-DD'. The page and the save both read "today" here, never from a JS clock. */
export async function databaseToday(q: Queryable = db): Promise<string> {
  return (await q.query<{ d: string }>(`SELECT CURRENT_DATE::text AS d`)).rows[0].d;
}

/**
 * The accounts the picker may offer, by name: every non-liability investment account, whatever its subtype (RT3 D1,
 * supersedes RT1 A0-1). The WHERE clause is the whole rule; its two predicates must stay the same as the write-time check in
 * `saveRetirement`, and the ORDER BY is the picker's order, because nothing re-sorts the list afterwards.
 */
async function eligibleAccounts(q: Queryable): Promise<RetirementAccountChoice[]> {
  const rows = (
    await q.query<{ id: string; name: string; type: string; subtype: string | null }>(
      `SELECT id, name, type, subtype FROM accounts
        WHERE type = 'investment' AND NOT is_liability
        ORDER BY name, id`
    )
  ).rows;
  return rows.map((r) => ({ id: r.id, name: r.name, type: r.type, subtype: r.subtype }));
}

/** The latest reading of every linked account, null where an account has none (see the header). */
async function linkedReadings(q: Queryable, accountIds: readonly string[]): Promise<RetirementReading[]> {
  if (accountIds.length === 0) return [];
  const rows = (
    await q.query<{ account_id: string; value: string; valued_at: Date; valued_on: string }>(
      `SELECT account_id, value::text AS value, valued_at, (valued_at::date)::text AS valued_on
         FROM account_valuations
        WHERE account_id IN (SELECT account_id FROM retirement_accounts)`
    )
  ).rows;
  const usable = rows.flatMap((r) => {
    const valueCents = numericToCents(r.value);
    return valueCents === null ? [] : [{ ...r, valueCents }];
  });
  const valueOf = latestValuationByAccount(usable.map((r) => ({ accountId: r.account_id, value: r.valueCents, valuedAt: r.valued_at })));
  const instantOf = latestValuationByAccount(usable.map((r) => ({ accountId: r.account_id, value: r.valued_at.getTime(), valuedAt: r.valued_at })));
  return accountIds.map((accountId) => {
    const valueCents = valueOf.get(accountId);
    const instant = instantOf.get(accountId);
    if (valueCents === undefined || instant === undefined) return { accountId, valueCents: null, valuedAt: null };
    const day = usable.find((r) => r.account_id === accountId && r.valued_at.getTime() === instant)!.valued_on;
    return { accountId, valueCents, valuedAt: day };
  });
}

async function readAll(q: Queryable): Promise<RetirementSettingsResponse> {
  const settingsRow = (
    await q.query<{
      birth_year: number;
      birth_month: number;
      retirement_age: number;
      withdrawal_age: number;
      growth_bp: number;
      annual_spend_cents: number | null;
      inflation_bp: number;
      ssa_claim_age: number | null;
      balance_age: number;
    } & Record<string, number | null>>(
      `SELECT birth_year, birth_month, retirement_age, withdrawal_age, growth_bp, annual_spend_cents, inflation_bp,
              ssa_claim_age, ${SSA_COLUMNS.map((c) => c.column).join(', ')}, balance_age
         FROM retirement_settings`
    )
  ).rows[0];
  const accounts = await eligibleAccounts(q);
  if (settingsRow === undefined) return { settings: null, accounts, readings: [] };
  const accountIds = (await q.query<{ account_id: string }>(`SELECT account_id FROM retirement_accounts ORDER BY account_id`)).rows.map(
    (r) => r.account_id
  );
  const settings: RetirementSettings = {
    birthYear: Number(settingsRow.birth_year),
    birthMonth: Number(settingsRow.birth_month),
    retirementAge: Number(settingsRow.retirement_age),
    withdrawalAge: Number(settingsRow.withdrawal_age),
    growthBp: Number(settingsRow.growth_bp),
    annualSpendCents: settingsRow.annual_spend_cents === null ? null : Number(settingsRow.annual_spend_cents),
    inflationBp: Number(settingsRow.inflation_bp),
    ssaClaimAge: settingsRow.ssa_claim_age === null ? null : Number(settingsRow.ssa_claim_age),
    ssaBenefits: Object.fromEntries(
      SSA_COLUMNS.map((c) => [c.key, settingsRow[c.column] === null ? null : Number(settingsRow[c.column])])
    ) as RetirementSettings['ssaBenefits'],
    balanceAge: Number(settingsRow.balance_age),
    accountIds,
  };
  return { settings, accounts, readings: await linkedReadings(q, accountIds) };
}

/** `GET /retirement` and the page: the settings (or null), the eligible accounts and each linked account's reading. */
export async function loadRetirement(): Promise<RetirementSettingsResponse> {
  return inTransaction('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY', readAll);
}

/**
 * `PUT /retirement`: replaces the settings and the link set, or refuses with nothing written. The body has already passed
 * the contract schema (bounds, distinct ids, age order); the two rules that need the database are judged here, inside the
 * transaction that writes.
 */
export async function saveRetirement(body: RetirementSettingsRequest): Promise<RetirementSaveResult> {
  try {
    const value = await inTransaction('BEGIN', async (q) => {
      const [todayYear, todayMonth] = (await databaseToday(q)).split('-').map(Number);
      if (body.birthYear * 12 + body.birthMonth > todayYear * 12 + todayMonth) throw new Refusal('BIRTH_AFTER_TODAY');

      if (body.accountIds.length > 0) {
        // The same rule as `eligibleAccounts`, in SQL only (RT3 D1, supersedes RT1 A0-1): type `investment` and not a
        // liability, subtype never consulted. The schema has already refused a repeated id, so every requested id that
        // exists and is eligible yields exactly one row, and a count short of the request means at least one id is
        // missing, of another type or a liability; which one is never said. FOR KEY SHARE holds each account until
        // commit, so one cannot be deleted between this check and the link insert.
        const found = (
          await q.query<{ id: string }>(
            `SELECT id FROM accounts
              WHERE id = ANY($1::text[]) AND type = 'investment' AND NOT is_liability
              FOR KEY SHARE`,
            [body.accountIds]
          )
        ).rows;
        if (found.length !== body.accountIds.length) throw new Refusal('ACCOUNT_NOT_ELIGIBLE');
      }

      // RT9: the claim age is the eighth parameter and the nine amounts follow it, in SSA_COLUMNS order. `?? null` turns an omitted field into
      // NULL (PUT replaces the whole form); it never turns a null into a number. RT12: the balance age is the last parameter
      // ($18), after the nine amounts; an omitted one is written as the default, for the same whole-form reason.
      await q.query(
        `INSERT INTO retirement_settings
           (singleton, birth_year, birth_month, retirement_age, withdrawal_age, growth_bp, annual_spend_cents, inflation_bp,
            ssa_claim_age, ${SSA_COLUMNS.map((c) => c.column).join(', ')}, balance_age)
         VALUES (TRUE, $1, $2, $3, $4, $5, $6, $7, $8, ${SSA_COLUMNS.map((_c, i) => `$${i + 9}`).join(', ')},
                 $${SSA_COLUMNS.length + 9})
         ON CONFLICT (singleton) DO UPDATE SET
           birth_year = EXCLUDED.birth_year, birth_month = EXCLUDED.birth_month,
           retirement_age = EXCLUDED.retirement_age, withdrawal_age = EXCLUDED.withdrawal_age,
           growth_bp = EXCLUDED.growth_bp,
           annual_spend_cents = EXCLUDED.annual_spend_cents, inflation_bp = EXCLUDED.inflation_bp,
           ssa_claim_age = EXCLUDED.ssa_claim_age,
           ${SSA_COLUMNS.map((c) => `${c.column} = EXCLUDED.${c.column}`).join(', ')},
           balance_age = EXCLUDED.balance_age`,
        [
          body.birthYear,
          body.birthMonth,
          body.retirementAge,
          body.withdrawalAge,
          body.growthBp,
          body.annualSpendCents ?? null,
          body.inflationBp ?? RETIREMENT_INFLATION_DEFAULT_BP,
          body.ssaClaimAge ?? null,
          ...SSA_COLUMNS.map((c) => body.ssaBenefits?.[c.key] ?? null),
          body.balanceAge ?? RETIREMENT_BALANCE_AGE_DEFAULT,
        ]
      );
      await q.query(`DELETE FROM retirement_accounts`);
      if (body.accountIds.length > 0) {
        await q.query(`INSERT INTO retirement_accounts (account_id) SELECT unnest($1::text[])`, [body.accountIds]);
      }
      return readAll(q);
    });
    return { ok: true, value };
  } catch (err) {
    if (err instanceof Refusal) return { ok: false, refusal: err.refusal };
    throw err;
  }
}
