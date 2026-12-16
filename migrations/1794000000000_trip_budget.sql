-- Up Migration
-- A trip's own typed budget (plan/tasks/TR1c-trip-budget/SPEC.md, B1). Adds ONE nullable column to trips and
-- changes nothing else. Existing rows get NULL, which means "no budget". Nothing here writes transactions,
-- budget_categories, trip_lines, trip_charges or trip_dismissals.
--
-- ─── WHAT THIS ADDS ──────────────────────────────────────────────────────────────────────────
--
--   trips.budget — NUMERIC(12,2), nullable, NO DEFAULT. The amount the household decided to spend on the
--                  trip, typed by a person; it is not derived from the trip's lines and is never filled in
--                  from them. Scale 2 is stated so a value compared against unrounded text never mismatches:
--                  Postgres rounds to two decimals on write, and the contract and the route refuse a third
--                  decimal before it gets here.
--
-- ─── THE INVARIANTS THE DATABASE ENFORCES, not only the route ────────────────────────────────
--
--   1. NULL IS "NO BUDGET", ZERO IS A BUDGET OF ZERO. The two are different facts and every reader must tell
--      them apart. There is deliberately no DEFAULT: a default of zero would make every existing trip read
--      as having a zero budget, and NOT NULL would force the same. A reader that tests truthiness instead of
--      IS NOT NULL is a bug; the CHECK below allows zero on purpose.
--   2. NEVER NEGATIVE. The named CHECK trips_budget_nonnegative refuses a value below zero (SQLSTATE 23514).
--      A NULL passes it, as a CHECK on a NULL does. A value with more than 10 whole digits is refused by the
--      column type itself (SQLSTATE 22003).
--
-- ─── WHAT IS DELIBERATELY NOT STORED ─────────────────────────────────────────────────────────
--
-- NO BUDGET DIFFERENCE, NO "LEFT" OR "OVER" FLAG. The difference between the budget and what was spent is
-- derived on every read from the viewer's own visible charges (gift masking differs per viewer), so a stored
-- copy would go stale silently and would leak a masked amount to the wrong viewer. The year roll-up counts a
-- trip at its budget when it has one and otherwise at the sum of its lines, also computed at read time.
-- NO HISTORY of past budgets, and no per-line budget.
-- NO USER COLUMN. Trips are household-wide, so the budget is too.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The down is NOT lossless: every typed budget is discarded. They are a person's own entries and cannot be
-- rebuilt from anything, so after a rollback every trip reads as having no budget again. No trip, line, link
-- or dismissal is touched. Back up first (BUILD.md section 9.3), to a path outside the repository, printing
-- nothing:
--
--   \copy (SELECT id, name, budget FROM trips WHERE budget IS NOT NULL) TO '<a path outside the repo>/trip_budgets.csv' CSV HEADER
--
-- Revert the application code (the budget field, the figures strip and the roll-up rule) before running the
-- down, so nothing selects a missing column.

ALTER TABLE trips
  ADD COLUMN budget NUMERIC(12, 2)
    CONSTRAINT trips_budget_nonnegative CHECK (budget >= 0);

-- Down Migration
-- Drops the one column; its CHECK constraint goes with it, and nothing else on trips or any other table is
-- touched. NOT LOSSLESS: take the \copy backup in the header first, and revert the application code before
-- running this.

ALTER TABLE trips DROP COLUMN budget;
