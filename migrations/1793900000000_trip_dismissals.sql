-- Up Migration
-- Trip suggestion dismissals (plan/tasks/TR1b-trips-suggest/SPEC.md, "Contracts touched", S6, S7). Creates ONE
-- table and one index and nothing else. NOTHING EXISTING IS ALTERED, and nothing here ever writes
-- transactions, trip_charges or trip_lines.
--
-- ─── WHAT THIS ADDS ──────────────────────────────────────────────────────────────────────────
--
--   trip_dismissals — "Not this trip": one row per (trip, transaction) pair the household has said is not
--                     part of that trip. A suggestion for that trip is suppressed while the row exists; the
--                     same charge can still be suggested for other trips, still appears in the full
--                     candidates list and can still be linked by hand. Removing the row is "Suggest again".
--
-- ─── THE INVARIANTS THE DATABASE ENFORCES, not only the route ────────────────────────────────
--
--   1. ONE ROW PER PAIR. The primary key is (trip_id, transaction_id). PUT /trips/[id]/dismissals/[tid] is
--      idempotent and race-safe because the key decides (INSERT ... ON CONFLICT DO NOTHING), never a
--      read-then-insert: five concurrent PUTs leave one row.
--   2. TRIP DELETED -> its dismissals go (ON DELETE CASCADE). No other trip's dismissal of the same charge
--      is touched.
--   3. TRANSACTION DELETED (a sync removal) -> its dismissals go with it and no error is raised. The reverse
--      direction does not exist: no foreign key here cascades from a dismissal, or from a trip, towards
--      transactions.
--
-- ─── WHAT IS DELIBERATELY NOT STORED ─────────────────────────────────────────────────────────
--
-- NO USER COLUMN, and none may be added. Dismissals are household-wide, like trips and trip links: a
-- dismissal made by either person applies to what both see. The one per-viewer difference is gift masking,
-- which is evaluated at read time through the gift read path, so a dismissal of a held gift row is stored
-- but is only listed for a viewer the row is not masked from.
--
-- NO COPY OF THE LEDGER ROW OR OF THE WINDOW: no amount, date, merchant or category, and no stored suggestion
-- window. Whether the charge is still Travel, eligible, unlinked and inside the window is derived on every
-- read. A dismissal whose charge is linked to a trip, hidden, a transfer, untracked, masked or outside the
-- window stays stored and dormant, and is listed again when the charge qualifies again. There is no expiry.
--
-- NO "CURRENT" OR "LATEST" ANYTHING.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The down is NOT lossless: every dismissal is discarded. They are a person's own choices ("not this trip")
-- and cannot be rebuilt from anything, so after a rollback the dismissed charges are suggested again. No
-- transaction row, trip, line or link is touched. Back up first (BUILD.md section 9.3), to a path outside the
-- repository, printing nothing:
--
--   \copy trip_dismissals TO '<a path outside the repo>/trip_dismissals.csv' CSV HEADER
--
-- Revert the application code (the suggestions section and both routes) before running the down, so nothing
-- queries a missing table.

CREATE TABLE trip_dismissals (
  trip_id         INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  transaction_id  INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trip_dismissals_pkey PRIMARY KEY (trip_id, transaction_id)
);

-- The primary key serves the per-trip read (leading column trip_id). This one serves the ON DELETE CASCADE
-- when a transaction is deleted, which would otherwise scan the table.
CREATE INDEX trip_dismissals_transaction ON trip_dismissals (transaction_id);

-- Down Migration
-- Drops the one table (its index and constraints go with it) and nothing else: no transaction, trip, line or
-- link is touched. NOT LOSSLESS: take the \copy backup in the header first, and revert the application code
-- before running this.

DROP TABLE trip_dismissals;
