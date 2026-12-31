-- Up Migration
-- Retirement Social Security benefits (plan/tasks/RT9-retirement-ssa-benefits). Adds TEN nullable columns to
-- retirement_settings and alters nothing else: no new table, no seeded row, no change to retirement_accounts, accounts,
-- account_valuations or any other table. The RT1 and RT2 migrations (1795100000000_retirement_projection.sql,
-- 1795200000000_retirement_drawdown.sql) are committed and are not edited; this one alters forward.
--
-- CHANGE CLASS (BUILD.md section 9.2): ADDITIVE. Ten new nullable columns with no default and no backfill, so no existing
-- request or response changes meaning and the existing row reads back as "no claim age, no amounts". The Up rewrites no
-- existing row and needs no CSV backup. The Down is NOT lossless; see the end of this header.
--
-- ─── WHY NOTHING HERE IS A DERIVED VALUE ─────────────────────────────────────────────────────
--
-- All ten columns are the household's typed INPUTS: the age at which a benefit is claimed, and the monthly amount the
-- household typed for each possible claim age. No net withdrawal, benefit start date, per-month figure or projected balance
-- is stored. All of those are derived on read from these inputs, the RT1 and RT2 settings, the latest account readings and
-- the database's date, so they move by themselves and can never go stale.
--
-- ─── WHY NINE COLUMNS AND NOT A TABLE OR A JSON BLOB ─────────────────────────────────────────
--
-- The set of claim ages is closed (62 to 70, whole years, as the benefit rules define them) and each amount is a single
-- bounded integer, so one named CHECK per column keeps the bounds enforced by the database and equal to the contract's. A
-- JSON blob or a list of (age, amount) rows would move that validation out of the database.
--
-- ─── MONEY AND UNITS ─────────────────────────────────────────────────────────────────────────
--
-- ssa_benefit_NN_cents is a MONTHLY benefit in INTEGER cents, in today's dollars (as the benefit is stated); the page raises
-- it with the RT2 inflation rate when it projects. The upper bound of 1000000 cents is a sanity bound that equals
-- RETIREMENT_MAX_SSA_MONTHLY_CENTS in packages/contracts/retirement.ts, kept apart from the yearly spend bound, and it fits
-- an INTEGER (maximum 2147483647), so the driver returns a JavaScript number, not a string. No float and no NUMERIC.
--
-- ─── WHAT NULL AND 0 MEAN ────────────────────────────────────────────────────────────────────
--
-- ssa_claim_age NULL means "not claiming": no benefit is used. A NULL amount means "no amount typed for that age": if it is
-- the amount for the chosen claim age, no benefit is used, and the page NEVER falls back to a neighbouring age. A stored 0
-- is a real typed value (distinct from NULL) that has the numeric effect of no benefit. NULL is not coerced to 0 anywhere.
-- A claim age whose amount is NULL is allowed on purpose: the household may choose the age before it has typed the amount.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The Down DISCARDS the saved claim age and the nine amounts. They are re-enterable on the page in under a minute, and no
-- ledger row, account, valuation or other table is touched, so no CSV restore is needed. Revert the application code first
-- (page, form, view, store, route, contract), so nothing reads or writes these columns. If a backup is wanted anyway, back
-- up (BUILD.md section 9.3) to a path outside the repository, printing nothing:
--
--   \copy (SELECT ssa_claim_age, ssa_benefit_62_cents, ssa_benefit_63_cents, ssa_benefit_64_cents, ssa_benefit_65_cents, ssa_benefit_66_cents, ssa_benefit_67_cents, ssa_benefit_68_cents, ssa_benefit_69_cents, ssa_benefit_70_cents FROM retirement_settings) TO '<a path outside the repo>/backup-retirement-ssa.csv' CSV HEADER

-- The age at which the household claims, whole years 62 to 70. NULL = not claiming. Equals RETIREMENT_SSA_MIN_AGE and
-- RETIREMENT_SSA_MAX_AGE in the contract.
ALTER TABLE retirement_settings
  ADD COLUMN ssa_claim_age INTEGER
    CONSTRAINT retirement_settings_ssa_claim_age_range
      CHECK (ssa_claim_age IS NULL OR ssa_claim_age BETWEEN 62 AND 70);

-- The typed MONTHLY benefit for each claim age, integer cents in today's dollars. NULL = nothing typed for that age (never
-- 0, never copied from another age); 0 is a real typed zero.
ALTER TABLE retirement_settings
  ADD COLUMN ssa_benefit_62_cents INTEGER
    CONSTRAINT retirement_settings_ssa_benefit_62_range
      CHECK (ssa_benefit_62_cents IS NULL OR ssa_benefit_62_cents BETWEEN 0 AND 1000000);
ALTER TABLE retirement_settings
  ADD COLUMN ssa_benefit_63_cents INTEGER
    CONSTRAINT retirement_settings_ssa_benefit_63_range
      CHECK (ssa_benefit_63_cents IS NULL OR ssa_benefit_63_cents BETWEEN 0 AND 1000000);
ALTER TABLE retirement_settings
  ADD COLUMN ssa_benefit_64_cents INTEGER
    CONSTRAINT retirement_settings_ssa_benefit_64_range
      CHECK (ssa_benefit_64_cents IS NULL OR ssa_benefit_64_cents BETWEEN 0 AND 1000000);
ALTER TABLE retirement_settings
  ADD COLUMN ssa_benefit_65_cents INTEGER
    CONSTRAINT retirement_settings_ssa_benefit_65_range
      CHECK (ssa_benefit_65_cents IS NULL OR ssa_benefit_65_cents BETWEEN 0 AND 1000000);
ALTER TABLE retirement_settings
  ADD COLUMN ssa_benefit_66_cents INTEGER
    CONSTRAINT retirement_settings_ssa_benefit_66_range
      CHECK (ssa_benefit_66_cents IS NULL OR ssa_benefit_66_cents BETWEEN 0 AND 1000000);
ALTER TABLE retirement_settings
  ADD COLUMN ssa_benefit_67_cents INTEGER
    CONSTRAINT retirement_settings_ssa_benefit_67_range
      CHECK (ssa_benefit_67_cents IS NULL OR ssa_benefit_67_cents BETWEEN 0 AND 1000000);
ALTER TABLE retirement_settings
  ADD COLUMN ssa_benefit_68_cents INTEGER
    CONSTRAINT retirement_settings_ssa_benefit_68_range
      CHECK (ssa_benefit_68_cents IS NULL OR ssa_benefit_68_cents BETWEEN 0 AND 1000000);
ALTER TABLE retirement_settings
  ADD COLUMN ssa_benefit_69_cents INTEGER
    CONSTRAINT retirement_settings_ssa_benefit_69_range
      CHECK (ssa_benefit_69_cents IS NULL OR ssa_benefit_69_cents BETWEEN 0 AND 1000000);
ALTER TABLE retirement_settings
  ADD COLUMN ssa_benefit_70_cents INTEGER
    CONSTRAINT retirement_settings_ssa_benefit_70_range
      CHECK (ssa_benefit_70_cents IS NULL OR ssa_benefit_70_cents BETWEEN 0 AND 1000000);

-- Down Migration
-- Drops the ten columns; their CHECK constraints go with them. retirement_accounts, accounts, account_valuations and every
-- other table are not touched. NOT lossless: it discards the saved claim age and the nine typed amounts (re-enterable on
-- the page; see the header).

ALTER TABLE retirement_settings DROP COLUMN ssa_benefit_70_cents;
ALTER TABLE retirement_settings DROP COLUMN ssa_benefit_69_cents;
ALTER TABLE retirement_settings DROP COLUMN ssa_benefit_68_cents;
ALTER TABLE retirement_settings DROP COLUMN ssa_benefit_67_cents;
ALTER TABLE retirement_settings DROP COLUMN ssa_benefit_66_cents;
ALTER TABLE retirement_settings DROP COLUMN ssa_benefit_65_cents;
ALTER TABLE retirement_settings DROP COLUMN ssa_benefit_64_cents;
ALTER TABLE retirement_settings DROP COLUMN ssa_benefit_63_cents;
ALTER TABLE retirement_settings DROP COLUMN ssa_benefit_62_cents;
ALTER TABLE retirement_settings DROP COLUMN ssa_claim_age;
