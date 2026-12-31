-- Up Migration
-- Retirement "Balance at N" card (plan/tasks/RT12-retirement-balance-at-age). Adds ONE column to retirement_settings and
-- alters nothing else: no new table, no change to retirement_accounts, accounts, account_valuations or any other table. The
-- RT1, RT2 and RT9 migrations (1795100000000_retirement_projection.sql, 1795200000000_retirement_drawdown.sql,
-- 1795300000000_retirement_ssa_benefits.sql) are committed and are not edited; this one alters forward.
--
-- CHANGE CLASS (BUILD.md section 9.2): ADDITIVE. One new NOT NULL column with a default, so no existing request or response
-- changes meaning; the existing row reads back with a balance age that is valid under the contract's rule (see the backfill
-- below). The only row rewrite is that backfill, and it touches only the new column, so no CSV backup is needed. The Down
-- is NOT lossless; see the end of this header.
--
-- ─── WHY THIS IS A TYPED INPUT AND NOT A DERIVED VALUE ───────────────────────────────────────
--
-- balance_age is the age the household asks to see a balance at. The balance at that age is never stored: it is derived on
-- read from the readings and the other settings, so it moves by itself and cannot go stale.
--
-- ─── WHY NOT NULL WITH A DEFAULT OF 88 ───────────────────────────────────────────────────────
--
-- The card always has an age, so "no balance age" is not a state worth a NULL that every reader must then interpret. 88
-- equals RETIREMENT_BALANCE_AGE_DEFAULT in packages/contracts/retirement.ts, and an omitted request field is stored as 88
-- by the store (PUT replaces the whole form), not read back as 88 on SELECT. The bounds 18 to 100 equal the other age
-- columns and RETIREMENT_MIN_AGE / RETIREMENT_MAX_AGE. No CHECK ties balance_age to retirement_age: the contract and the
-- route refuse a balance age below the retirement age, in the same way they own the other cross-field rules.
--
-- ─── BACKFILL ────────────────────────────────────────────────────────────────────────────────
--
-- The contract refuses a balance age below the retirement age, and the column default is 88. An existing row whose
-- retirement_age is above 88 would therefore read back a balance age the contract refuses, and the page would fail to parse
-- it. The UPDATE sets such a row's balance_age to its retirement_age (the smallest valid value). A row at or below 88 keeps
-- the default. No other column of any row is touched.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The Down DISCARDS the saved balance age. It is NOT lossless, but the value is re-enterable on the page in seconds, and no
-- ledger row, account, valuation or other table is touched, so no CSV restore is needed. Revert the application code first
-- (page, form, view, store, contract), so nothing reads or writes this column. If a backup is wanted anyway, back up
-- (BUILD.md section 9.3) to a path outside the repository, printing nothing:
--
--   \copy (SELECT balance_age FROM retirement_settings) TO '<a path outside the repo>/backup-retirement-balance-age.csv' CSV HEADER

-- The whole-year age at which the card "Balance at N" is shown. Equals RETIREMENT_BALANCE_AGE_DEFAULT (88) in the contract
-- for the default, and RETIREMENT_MIN_AGE / RETIREMENT_MAX_AGE for the bounds.
ALTER TABLE retirement_settings
  ADD COLUMN balance_age INTEGER NOT NULL DEFAULT 88
    CONSTRAINT retirement_settings_balance_age_range
      CHECK (balance_age BETWEEN 18 AND 100);

-- Keep every existing row valid under "balance age is not before the retirement age" (see the header).
UPDATE retirement_settings SET balance_age = retirement_age WHERE retirement_age > 88;

-- Down Migration
-- Drops the column; its CHECK constraint goes with it. retirement_accounts, accounts, account_valuations and every other
-- table are not touched. NOT lossless: it discards the saved balance age (re-enterable on the page; see the header).

ALTER TABLE retirement_settings DROP COLUMN balance_age;
