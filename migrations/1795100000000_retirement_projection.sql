-- Up Migration
-- Retirement projection page (plan/tasks/RT1-retirement-projection). Adds TWO new tables and alters nothing:
-- retirement_settings (the household's one row of projection inputs) and retirement_accounts (the set of accounts whose
-- latest balance readings are summed into the projection's starting value). accounts, account_valuations and every other
-- table keep their columns, constraints, triggers and rows. NO ROW IS SEEDED: a birth month, an age and a link to a real
-- account are the household's own data and this repository is public.
--
-- CHANGE CLASS (BUILD.md section 9.2): ADDITIVE. New tables only, so no existing request or response changes meaning.
-- The Up rewrites no existing row and needs no CSV backup. The Down is NOT lossless; see the end of this header.
--
-- ─── WHY NOTHING HERE IS A "CURRENT" OR A PROJECTED VALUE ────────────────────────────────────
--
-- No balance, starting value, projected value, milestone value or age is stored. The starting value is always a derived
-- read: the latest reading of each linked account in the append-only account_valuations, reduced through the shared
-- reducer (BUILD.md section 5.3), so the projection moves by itself when a balance changes and can never go stale. The
-- projection is a pure function of these inputs and of "today", which the database supplies as CURRENT_DATE. The only things
-- kept here are the household's CHOICES: when it was born (month granularity), the two ages, the growth rate and which
-- accounts count.
--
-- ─── MONEY ───────────────────────────────────────────────────────────────────────────────────
--
-- This task stores no money. growth_bp is a RATE in whole basis points (700 means 7.00 percent), an INTEGER and never a
-- float or a NUMERIC percent, so a typed "7.35" is exactly 735 and nothing compares unequal against an unrounded
-- JavaScript number. The parsing rule lives in packages/contracts/retirement.ts.
--
-- ─── WHAT NULL MEANS ─────────────────────────────────────────────────────────────────────────
--
-- Every settings column is NOT NULL: a row exists only once the household has saved the whole form, so there is no "unknown"
-- value to represent. NO ROW in retirement_settings means "not set yet" and the page shows its empty state. The defaults
-- (retirement age 60, first-withdrawal age 65, growth 700 basis points) live in the contract and prefill the form; they are
-- deliberately not column defaults, because a column default would let a row exist that nobody chose.
--
-- ─── WHY A SINGLETON AND A LINK TABLE ────────────────────────────────────────────────────────
--
-- retirement_settings is a singleton, as fare_settings is: the primary key is a boolean that must be true, which makes a
-- second row impossible. The linked accounts are a SET, so they are a table with one row per account rather than an array
-- column, because an array cannot carry a foreign key to accounts and so could not be cleaned up when an account goes away.
--
-- "No link row without a settings row" is a DATABASE guarantee, not an application habit: every retirement_accounts row
-- carries a singleton column that must be true and references retirement_settings(singleton) ON DELETE CASCADE. Without a
-- settings row the foreign key refuses the insert, and removing the settings row removes every link in the same statement.
-- (The page never deletes the settings row: a save upserts it, deletes the old links and inserts the new set in one
-- transaction, so a failed save leaves the previous settings and links unchanged.)
--
-- account_id is the primary key, so one account cannot be linked twice. It references accounts(id) ON UPDATE CASCADE like
-- account_valuations (Plaid may re-key an account id in place) and ON DELETE CASCADE, so deleting a linked account removes
-- its link and leaves nothing dangling for the page to trip over.
--
-- ─── WHAT THE DATABASE DOES NOT CHECK ────────────────────────────────────────────────────────
--
-- Three rules are NOT constraints, on purpose:
--  * "Birth is not after today" reads CURRENT_DATE, which a CHECK cannot do safely (a restore would break). The save route
--    and the pure projection function enforce it, against the database's date.
--  * "At most 20 linked accounts" is enforced by the contract and the route. A database-side guard would need a trigger
--    that counts rows, which is not cheap and would race two overlapping saves anyway; the primary key already bounds the
--    set by the number of accounts that exist.
--  * "Only an investment account that is not a liability, with a retirement subtype (401k, IRA, Roth and the other
--    names in packages/contracts/retirement.ts), may be linked" is checked AT WRITE TIME ONLY, by the route. An account's
--    type and subtype can change later (a re-sync, a reclassification), so a database CHECK would either be impossible
--    (it spans two tables) or would break an unrelated update of the account. A linked account whose subtype later
--    leaves the list stays linked and is still summed: the household chose it, and silently dropping money from the
--    projection would be worse than keeping it.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The Down DISCARDS the saved birth month and year, the two ages, the growth rate and the account links. They are
-- re-enterable on the page in under a minute, and no ledger row, account, valuation or other table is touched, so no CSV
-- restore is needed. Revert the application code first (page, route, store, contract), so nothing reads or writes these
-- tables. If a backup is wanted anyway, back up (BUILD.md section 9.3) to a path outside the repository, printing nothing:
--
--   \copy (SELECT * FROM retirement_settings) TO '<a path outside the repo>/backup-retirement_settings.csv' CSV HEADER
--   \copy (SELECT * FROM retirement_accounts ORDER BY account_id) TO '<a path outside the repo>/backup-retirement_accounts.csv' CSV HEADER

-- The household's projection inputs: a singleton. No row means "not set" (the page asks for them).
CREATE TABLE retirement_settings (
  singleton        BOOLEAN PRIMARY KEY DEFAULT TRUE
                     CONSTRAINT retirement_settings_singleton_check CHECK (singleton),
  -- Birth year and month, whole numbers; the birth DAY is deliberately not stored (the projection counts whole calendar
  -- months). The upper bound is a sanity bound only; "not after today" is the route's and the function's rule.
  birth_year       INTEGER NOT NULL
                     CONSTRAINT retirement_settings_birth_year_range CHECK (birth_year BETWEEN 1900 AND 2200),
  birth_month      INTEGER NOT NULL
                     CONSTRAINT retirement_settings_birth_month_range CHECK (birth_month BETWEEN 1 AND 12),
  -- Ages in whole years. The contract's defaults (60 and 65) are not column defaults (see the header).
  retirement_age   INTEGER NOT NULL
                     CONSTRAINT retirement_settings_retirement_age_range CHECK (retirement_age BETWEEN 18 AND 100),
  withdrawal_age   INTEGER NOT NULL
                     CONSTRAINT retirement_settings_withdrawal_age_range CHECK (withdrawal_age BETWEEN 18 AND 100),
  -- Yearly growth in whole basis points: 700 = 7.00 percent, 0 to 2500. A rate, not money.
  growth_bp        INTEGER NOT NULL
                     CONSTRAINT retirement_settings_growth_bp_range CHECK (growth_bp BETWEEN 0 AND 2500),
  -- Equal ages are allowed; retiring after the first withdrawal is not (the projection is never silently reordered).
  CONSTRAINT retirement_settings_age_order CHECK (retirement_age <= withdrawal_age)
);

-- The accounts whose latest balance readings are summed into the starting value. See the header for the foreign keys.
CREATE TABLE retirement_accounts (
  account_id  TEXT PRIMARY KEY REFERENCES accounts(id) ON UPDATE CASCADE ON DELETE CASCADE,
  -- Always true; exists only so the foreign key below ties every link to the one settings row.
  singleton   BOOLEAN NOT NULL DEFAULT TRUE
                CONSTRAINT retirement_accounts_singleton_check CHECK (singleton)
                REFERENCES retirement_settings(singleton) ON DELETE CASCADE
);

-- Down Migration
-- Drops the two tables, the links first so no foreign key blocks a drop. Their constraints go with them. accounts,
-- account_valuations and every other table are not touched. NOT lossless: it discards the saved settings and the links
-- (re-enterable on the page; see the header).

DROP TABLE retirement_accounts;

DROP TABLE retirement_settings;
