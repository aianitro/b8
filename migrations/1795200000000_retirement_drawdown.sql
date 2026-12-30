-- Up Migration
-- Retirement drawdown (plan/tasks/RT2-retirement-drawdown). Adds TWO columns to retirement_settings and alters nothing
-- else: no new table, no seeded row, no change to retirement_accounts, accounts, account_valuations or any other table.
-- The RT1 migration (1795100000000_retirement_projection.sql) is committed and is not edited; this one alters forward.
--
-- CHANGE CLASS (BUILD.md section 9.2): ADDITIVE. Two new columns, one nullable and one with a default, so no existing
-- request or response changes meaning. The Up rewrites no existing row's meaning (the existing row backfills to "no
-- drawdown, 3 percent inflation") and needs no CSV backup. The Down is NOT lossless; see the end of this header.
--
-- ─── WHY NOTHING HERE IS A DERIVED VALUE ─────────────────────────────────────────────────────
--
-- Both columns are the household's typed INPUTS. No depletion age, no "lasts until", no per-month or per-point balance and
-- no projected value is stored. All of those are derived on read from these two inputs, the RT1 settings, the latest
-- account readings and the database's date, so they move by themselves and can never go stale. annual_spend_cents is a
-- planning figure the household chose, not a reading of any account and not a balance.
--
-- ─── MONEY ───────────────────────────────────────────────────────────────────────────────────
--
-- annual_spend_cents is INTEGER cents, in today's dollars (the page raises it with inflation when it projects). The bound of
-- 1000000000 cents is a sanity bound that equals RETIREMENT_MAX_ANNUAL_SPEND_CENTS in packages/contracts/retirement.ts, and
-- it fits an INTEGER (maximum 2147483647), so the driver returns a JavaScript number, not a string. No float and no
-- NUMERIC: a typed "1234.5" is exactly 123450 cents by the exact text parse in the contract.
-- inflation_bp is a RATE in whole basis points (300 means 3.00 percent), an INTEGER and never a float or a NUMERIC percent,
-- the same as growth_bp. Its bound of 0 to 2500 equals RETIREMENT_MAX_INFLATION_BP.
--
-- ─── WHAT NULL AND 0 MEAN ────────────────────────────────────────────────────────────────────
--
-- annual_spend_cents NULL means "no drawdown": the page behaves exactly as RT1 does, with growth only and no withdrawal. It
-- never means a spend of 0. A stored 0 (allowed by the CHECK, owner decision A0-1 of this task) is a real drawdown with
-- nothing withdrawn, so the two are different and consumers must tell them apart. NULL is not coerced to 0 anywhere.
--
-- ─── WHY inflation_bp HAS A DEFAULT ALTHOUGH RT1 DELIBERATELY HAD NONE ───────────────────────
--
-- RT1 gave no settings column a default, so that a row could exist only once the household had chosen every value. Here
-- the table already holds a row (if the household saved the form), and ADD COLUMN ... NOT NULL needs a value for it that
-- nobody chose. 300 (3 percent) is that stand-in, and it has no effect while annual_spend_cents is NULL (inflation does
-- nothing without a spend), so the existing row's page is unchanged. The default is KEPT after the backfill, so that
-- db/schema.sql and the migrated database agree on the column default; the store always writes the value explicitly, and a
-- save that omits it stores 300 (a PUT replaces the whole form).
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The Down DISCARDS the saved spend and inflation rate. They are re-enterable on the page in under a minute, and no ledger
-- row, account, valuation or other table is touched, so no CSV restore is needed. Revert the application code first (page,
-- form, view, store, route, contract), so nothing reads or writes these columns. If a backup is wanted anyway, back up
-- (BUILD.md section 9.3) to a path outside the repository, printing nothing:
--
--   \copy (SELECT annual_spend_cents, inflation_bp FROM retirement_settings) TO '<a path outside the repo>/backup-retirement-drawdown.csv' CSV HEADER

-- The household's typed yearly spend in today's dollars, integer cents. NULL = no drawdown (RT1 behaviour); 0 = a drawdown
-- that withdraws nothing. Not a balance and not a reading of any account.
ALTER TABLE retirement_settings
  ADD COLUMN annual_spend_cents INTEGER
    CONSTRAINT retirement_settings_annual_spend_range
      CHECK (annual_spend_cents IS NULL OR annual_spend_cents BETWEEN 0 AND 1000000000);

-- Yearly inflation in whole basis points: 300 = 3.00 percent, 0 to 2500. A rate, not money. The default backfills the
-- existing row (see the header) and is kept; it has no effect while annual_spend_cents is NULL.
ALTER TABLE retirement_settings
  ADD COLUMN inflation_bp INTEGER NOT NULL DEFAULT 300
    CONSTRAINT retirement_settings_inflation_bp_range CHECK (inflation_bp BETWEEN 0 AND 2500);

-- Down Migration
-- Drops the two columns; their CHECK constraints go with them. retirement_accounts, accounts, account_valuations and every
-- other table are not touched. NOT lossless: it discards the saved spend and inflation rate (re-enterable on the page; see
-- the header).

ALTER TABLE retirement_settings DROP COLUMN inflation_bp;

ALTER TABLE retirement_settings DROP COLUMN annual_spend_cents;
