-- Up Migration
-- Trips (plan/tasks/TR1a-trips/SPEC.md, "Contracts touched", S1, S8, S9, S11). Creates three tables
-- and their constraints and indexes, and nothing else. NOTHING EXISTING IS ALTERED: no column,
-- constraint, index or trigger of any existing table is added, changed or dropped, and nothing here
-- ever writes transactions or budget_categories.
--
-- ─── WHAT THIS ADDS ──────────────────────────────────────────────────────────────────────────
--
--   trips        — one row per trip: a name, a period with ONE precision (day, month or year), an
--                  optional note. Household-wide: there is no user column and none may be added, as
--                  with the budget tables (SPEC.md S8).
--   trip_lines   — the PLANNED items of a trip: a kind, a label and an estimate.
--   trip_charges — the link from one ledger transaction to one trip and, optionally, to one line of
--                  that trip. A link stores two ids and nothing copied from the ledger: the amount,
--                  date and text are read at request time through the gift read path, so a masked row
--                  is masked at read time and a changed ledger row is never stale here.
--
-- ─── WHAT IS DELIBERATELY NOT STORED ─────────────────────────────────────────────────────────
--
-- NO TRIP ESTIMATE, ACTUAL OR DIFFERENCE COLUMN. A trip's estimate is exactly the sum of its lines'
-- estimates (SPEC.md Non-goals: no separately typed trip budget), its actual is the sum of its
-- visible, eligible linked charges, and the difference is estimate minus actual. All three are
-- derived on every read; a stored copy would go stale the moment a line was edited or a charge synced.
--
-- NO PERIOD-AS-DATES COLUMN. periodStart and periodEnd (the first and last day of the stored units,
-- SPEC.md S2) and the Upcoming or Past tab (S3, which depends on today's date) are derived on read.
-- Past-ness in particular must never be stored: it changes every midnight.
--
-- NO "CURRENT" OR "LATEST" ANYTHING, and no CHECK that compares a column with CURRENT_DATE (not
-- immutable, and a CHECK a restore can fail on is a trap).
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The down is NOT lossless: every trip, planned line and charge link is discarded. They are a
-- person's own planning and assignments and cannot be rebuilt from anything. No transaction row is
-- touched, so no ledger data needs restoring. Back up first (BUILD.md section 9.3), to a path
-- outside the repository, printing nothing:
--
--   \copy trips TO '<a path outside the repo>/trips.csv' CSV HEADER
--   \copy trip_lines TO '<a path outside the repo>/trip_lines.csv' CSV HEADER
--   \copy trip_charges TO '<a path outside the repo>/trip_charges.csv' CSV HEADER
--
-- Revert the application code (the pages, the routes and the transaction sheet's picker) before
-- running the down, so nothing queries a missing table.

-- ─── trips: one row per trip ─────────────────────────────────────────────────────────────────
--
--   precision    — day, month or year. ONE precision per trip: start_text and end_text are both in it
--                  (SPEC.md S1), which is what the two format CHECKs below state.
--   start_text,
--   end_text     — TEXT, not DATE, on purpose: a month or a year is not a day, and storing "April 2027"
--                  as 2027-04-01 would make a month trip indistinguishable from a day trip on the first
--                  of the month. Formats are YYYY-MM-DD, YYYY-MM and YYYY, with the year 2000 to 2100.
--                  The month and day ranges are checked here; whether a day exists in its month
--                  (the 30th of February) is not expressible as a stable CHECK and is the contract's
--                  and the route's rule. Because every value in a column has one fixed-width digit
--                  layout, plain text comparison is chronological, so end_text >= start_text is a CHECK.
--                  Start equal to end is allowed (a one-day, one-month or one-year trip).
--   note         — NULL = none. Never '': an empty note is stored as NULL by the route.
CREATE TABLE trips (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL
                CONSTRAINT trips_name_trimmed CHECK (
                  name = btrim(name, E' \t\n\r\f\x0B')
                  AND char_length(name) BETWEEN 1 AND 80),
  note        TEXT
                CONSTRAINT trips_note_trimmed CHECK (
                  note IS NULL
                  OR (note = btrim(note, E' \t\n\r\f\x0B')
                      AND char_length(note) BETWEEN 1 AND 500)),
  precision   TEXT NOT NULL
                CONSTRAINT trips_precision_check CHECK (precision IN ('day', 'month', 'year')),
  start_text  TEXT NOT NULL,
  end_text    TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Both ends are in the trip's one precision. A start and an end in different precisions are
  -- unstorable.
  CONSTRAINT trips_start_text_shape CHECK (
    CASE precision
      WHEN 'day'   THEN start_text ~ '^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
      WHEN 'month' THEN start_text ~ '^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])$'
      WHEN 'year'  THEN start_text ~ '^(20[0-9]{2}|2100)$'
      ELSE false
    END),
  CONSTRAINT trips_end_text_shape CHECK (
    CASE precision
      WHEN 'day'   THEN end_text ~ '^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
      WHEN 'month' THEN end_text ~ '^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])$'
      WHEN 'year'  THEN end_text ~ '^(20[0-9]{2}|2100)$'
      ELSE false
    END),
  CONSTRAINT trips_end_not_before_start CHECK (end_text >= start_text)
);

-- Serves the roll-up's "trips that START in year y" (SPEC.md S5): the year is the first four
-- characters of start_text in every precision. Also gives the Upcoming and Past lists their order.
CREATE INDEX trips_start_text ON trips (start_text, end_text, id);

-- ─── trip_lines: the planned items ───────────────────────────────────────────────────────────
--
--   trip_id  — ON DELETE CASCADE: deleting a trip deletes its lines (SPEC.md S11).
--   kind     — flight, hotel, car_rental, tickets or other.
--   estimate — NUMERIC(12,2), never floating point: two decimals, zero allowed (a line planned at
--              zero is a real estimate), never negative. Estimates are never refunds; a refund is a
--              charge with a negative amount.
--
-- The cap of 50 lines per trip is the route's rule (a CHECK cannot count rows of its own table).
--
-- UNIQUE (id, trip_id) refuses nothing (id is already unique). It exists only as the key that
-- trip_charges' composite foreign key references, so a charge cannot sit on a line of another trip.
CREATE TABLE trip_lines (
  id          SERIAL PRIMARY KEY,
  trip_id     INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL
                CONSTRAINT trip_lines_kind_check
                  CHECK (kind IN ('flight', 'hotel', 'car_rental', 'tickets', 'other')),
  label       TEXT NOT NULL
                CONSTRAINT trip_lines_label_trimmed CHECK (
                  label = btrim(label, E' \t\n\r\f\x0B')
                  AND char_length(label) BETWEEN 1 AND 80),
  estimate    NUMERIC(12, 2) NOT NULL
                CONSTRAINT trip_lines_estimate_nonnegative CHECK (estimate >= 0),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trip_lines_id_trip_key UNIQUE (id, trip_id)
);

CREATE INDEX trip_lines_trip ON trip_lines (trip_id, id);

-- ─── trip_charges: ledger transaction to trip, and optionally to one line ────────────────────
--
-- THE TWO INVARIANTS THE DATABASE ENFORCES, not only the route (SPEC.md S9; a read-then-write in the
-- route would let two concurrent requests link one transaction twice, so the constraint decides):
--
--   1. A transaction has AT MOST ONE link. trip_charges_transaction_key is UNIQUE (transaction_id).
--      Moving a charge to another trip is one UPDATE of this row (or a delete and an insert in one
--      statement block), never a second row.
--   2. A link's line, when set, BELONGS TO THE SAME TRIP. The composite foreign key
--      (line_id, trip_id) -> trip_lines (id, trip_id) refuses a line of another trip. With line_id
--      NULL the key is not checked (MATCH SIMPLE), which is exactly the unplaced case.
--
--   line_id — NULL = UNPLACED on the trip. NOT an inheriting column: NULL never means "some default
--             line". It is also what a deleted line leaves behind (below).
--
-- DELETE BEHAVIOUR (SPEC.md S11):
--   trip deleted  -> its lines and its links go (both foreign keys to trips cascade).
--   line deleted  -> ON DELETE SET NULL (line_id) sets ONLY line_id to NULL: the charge stays on the
--                    trip, unplaced. A plain SET NULL would also try to null trip_id, which is NOT NULL
--                    and would make deleting a line impossible; the column list (PostgreSQL 15 and
--                    later) is what leaves the trip in place.
--   transaction deleted (a sync removal) -> the link goes with it, so no orphan appears in a total
--                    and no error is raised. The reverse direction does not exist: nothing in this
--                    task deletes, updates or inserts a transactions row, and no foreign key here
--                    cascades from a trip towards transactions.
--
-- A link whose transaction later becomes ineligible (hidden, a transfer, an untracked account, or
-- gift-masked for a viewer) stays stored and is simply not listed or summed until it is eligible
-- again (SPEC.md S10). Eligibility and the Travel category are read-time rules, never constraints.
CREATE TABLE trip_charges (
  id              SERIAL PRIMARY KEY,
  trip_id         INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  line_id         INTEGER,
  transaction_id  INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trip_charges_transaction_key UNIQUE (transaction_id),
  CONSTRAINT trip_charges_line_same_trip_fkey
    FOREIGN KEY (line_id, trip_id) REFERENCES trip_lines (id, trip_id) ON DELETE SET NULL (line_id)
);

-- Serves a trip's charge list and the per-line sums. The line_id lookup also serves the ON DELETE
-- SET NULL action when a line is deleted.
CREATE INDEX trip_charges_trip_line ON trip_charges (trip_id, line_id);
CREATE INDEX trip_charges_line ON trip_charges (line_id) WHERE line_id IS NOT NULL;

-- Down Migration
-- Drops the three tables, links first, then lines, then trips, and nothing else: no transaction, budget
-- category or any other row is touched. Indexes and constraints go with their tables. NOT LOSSLESS:
-- take the \copy backups in the header first, and revert the application code before running this.

DROP TABLE trip_charges;
DROP TABLE trip_lines;
DROP TABLE trips;
