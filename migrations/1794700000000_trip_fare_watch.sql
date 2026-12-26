-- Up Migration
-- A fare watch belongs to a travel item, not to a planned visit (plan/tasks/TV1-travel-unify/SPEC-TV1c.md, sub-task TV1c).
-- plan_fare_watches becomes trip_fare_watches, keyed by trip_id (the trips row that TV1a made the "travel item"), and
-- fare_checks and fare_deals carry trip_id in place of plan_id. Check, deal and notice rows keep their ids, so every deal
-- id, every notice and every search_key of a watch that TV1a mapped to an item survives with no copy step. place_plans and
-- every other table keep their columns, constraints, triggers and rows.
--
-- CHANGE CLASS (BUILD.md section 9.2): BREAKING (CONTROLLED). A table is renamed, its primary key changes, and two foreign-key
-- columns are replaced. Every consumer is in this repository and is updated in TV1c (store, daily step, routes, page,
-- components). One table is added (trip_fare_watch_origins, below).
--
-- ─── WHAT THE UP DOES, IN ORDER ──────────────────────────────────────────────────────────────
--
-- 1. Records, for every MAPPED watch (plan_fare_watches.trip_id IS NOT NULL), which plan it came from, in the new table
--    trip_fare_watch_origins. The Down needs this to give each mapped watch its original plan id back; nothing else can say
--    it (a plan that became an item has no link to it in any column).
-- 2. DELETES every UNMAPPED watch (trip_id IS NULL), with its checks, deals and notices, by the existing cascades. Three
--    kinds of row are unmapped: a watch superseded by TV1a (several plans on one trip each carried a watch; the lowest plan
--    id kept the mapping and the union of the destinations, so the others are redundant, and searching both would ask the
--    same question twice), a watch on an orphan plan (no catalog place, so no item exists), and any watch created through
--    the old plan route after TV1a ran. A RAISE NOTICE prints how many rows went.
-- 3. Re-keys: fare_checks.trip_id and fare_deals.trip_id are filled from the watch they belonged to, the plan_id columns are
--    dropped, the primary key of the watch table moves from plan_id to trip_id, the table is renamed, and its constraints
--    and the two fare indexes are renamed to match. Only the key columns change: no search_key, price, date, status,
--    timestamp, deal or notice value is rewritten.
--
-- ─── WHAT STAYS TRUE ─────────────────────────────────────────────────────────────────────────
--
-- Nothing "current" is stored; fare_checks is still append-only and the fare a row shows is still a derived read. NULL
-- price still means "no fare was obtained", never zero; NULL target_price still means "no target". Prices are INTEGER whole
-- US dollars, 1 to 99999, as before. One watch per item (the primary key), at most one open deal per item, kind and
-- search_key (the partial unique index). Deleting an item deletes its watch, checks, deals and notices by cascade, as
-- deleting a plan did. fare_search_usage and fare_settings are untouched (the monthly cap survives watch re-creation).
--
-- trip_fare_watch_origins (trip_id, plan_id) is PROVENANCE: a fact about the past that cannot be recomputed, like
-- trip_conversion_origins. Nothing reads it at run time. trip_id references the watch with ON DELETE CASCADE, so a watch
-- that is turned off or whose item is deleted loses its origin row with it. plan_id is a plain integer with NO foreign key:
-- the plan may be deleted later (TV1d drops place_plans), and the Down restores a watch only while its plan still exists.
-- A watch created after the Up has no origin row. IMPLEMENTER NOTE: a watch write must be an upsert on trip_id
-- (INSERT ... ON CONFLICT (trip_id) DO UPDATE), never a delete followed by an insert, or the origin row cascades away and
-- the Down cannot restore that watch.
--
-- ─── BEFORE THE UP ON A REAL DATABASE (BUILD.md section 9.3) ─────────────────────────────────
--
-- Run the count the Up will act on, then back up, to a path outside the repository, printing nothing:
--
--   SELECT count(*) FROM plan_fare_watches WHERE trip_id IS NULL;      -- watches the Up deletes (live answer expected: 0)
--
--   \copy (SELECT * FROM plan_fare_watches ORDER BY plan_id) TO '<a path outside the repo>/backup-plan_fare_watches.csv' CSV HEADER
--   \copy (SELECT * FROM fare_checks ORDER BY id) TO '<a path outside the repo>/backup-fare_checks.csv' CSV HEADER
--   \copy (SELECT * FROM fare_deals ORDER BY id) TO '<a path outside the repo>/backup-fare_deals.csv' CSV HEADER
--   \copy (SELECT * FROM fare_deal_notices ORDER BY deal_id, user_id) TO '<a path outside the repo>/backup-fare_deal_notices.csv' CSV HEADER
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The Down is NOT lossless. It restores plan_fare_watches with the ORIGINAL plan id of every watch that has an origin row
-- whose plan still exists, re-attaches its checks, deals and notices, and DELETES every other watch (with its checks, deals
-- and notices): a watch created after the Up, and a watch whose plan has since been deleted. The watches the Up deleted
-- (unmapped) are NOT restored; the backup above holds them. After TV1d drops place_plans no watch can be restored and the
-- Down deletes them all, so take a fresh backup first. Revert the application code first (routes, store, daily step, page,
-- components), so nothing reads or writes these tables, then back up, to a path outside the repository, printing nothing:
--
--   \copy (SELECT * FROM trip_fare_watches ORDER BY trip_id) TO '<a path outside the repo>/backup-trip_fare_watches.csv' CSV HEADER
--   \copy (SELECT * FROM fare_checks ORDER BY id) TO '<a path outside the repo>/backup-fare_checks.csv' CSV HEADER
--   \copy (SELECT * FROM fare_deals ORDER BY id) TO '<a path outside the repo>/backup-fare_deals.csv' CSV HEADER
--   \copy (SELECT * FROM fare_deal_notices ORDER BY deal_id, user_id) TO '<a path outside the repo>/backup-fare_deal_notices.csv' CSV HEADER
--   \copy (SELECT * FROM trip_fare_watch_origins ORDER BY trip_id) TO '<a path outside the repo>/backup-trip_fare_watch_origins.csv' CSV HEADER

-- ─── 1. provenance of the mapped watches ─────────────────────────────────────────────────────

CREATE TABLE trip_fare_watch_origins (
  trip_id  INTEGER PRIMARY KEY,
  plan_id  INTEGER NOT NULL
             CONSTRAINT trip_fare_watch_origins_plan_key UNIQUE
);

INSERT INTO trip_fare_watch_origins (trip_id, plan_id)
SELECT trip_id, plan_id FROM plan_fare_watches WHERE trip_id IS NOT NULL;

-- ─── 2. the unmapped watches go, with everything under them ──────────────────────────────────
-- One DELETE: fare_checks and fare_deals reference the watch with ON DELETE CASCADE, fare_deals also reference the check,
-- and fare_deal_notices reference the deal, so the cascade order is whatever the database picks and every path ends at the
-- same empty set. The counts are taken first so the notice can say what was removed.

DO $$
DECLARE
  n_watches  INTEGER;
  n_checks   INTEGER;
  n_deals    INTEGER;
  n_notices  INTEGER;
BEGIN
  SELECT count(*) INTO n_watches FROM plan_fare_watches WHERE trip_id IS NULL;
  SELECT count(*) INTO n_checks FROM fare_checks c JOIN plan_fare_watches w ON w.plan_id = c.plan_id WHERE w.trip_id IS NULL;
  SELECT count(*) INTO n_deals FROM fare_deals d JOIN plan_fare_watches w ON w.plan_id = d.plan_id WHERE w.trip_id IS NULL;
  SELECT count(*) INTO n_notices
    FROM fare_deal_notices n
    JOIN fare_deals d ON d.id = n.deal_id
    JOIN plan_fare_watches w ON w.plan_id = d.plan_id
   WHERE w.trip_id IS NULL;
  DELETE FROM plan_fare_watches WHERE trip_id IS NULL;
  RAISE NOTICE 'trip_fare_watch: deleted % unmapped watch(es) with % check(s), % deal(s) and % notice(s)', n_watches, n_checks, n_deals, n_notices;
END
$$;

-- ─── 3. re-key ───────────────────────────────────────────────────────────────────────────────
-- The foreign keys onto the watch's primary key and the three indexes that mention plan_id go first, so the primary key and
-- the columns can be replaced. The names below are the ones PostgreSQL gave them in 1794500000000_fare_watch.sql.

ALTER TABLE fare_checks DROP CONSTRAINT fare_checks_plan_id_fkey;

ALTER TABLE fare_deals DROP CONSTRAINT fare_deals_plan_id_fkey;

DROP INDEX fare_checks_plan_search_idx;

DROP INDEX fare_deals_one_open_idx;

DROP INDEX plan_fare_watches_trip_key;

ALTER TABLE fare_checks ADD COLUMN trip_id INTEGER;

ALTER TABLE fare_deals ADD COLUMN trip_id INTEGER;

UPDATE fare_checks c SET trip_id = w.trip_id FROM plan_fare_watches w WHERE w.plan_id = c.plan_id;

UPDATE fare_deals d SET trip_id = w.trip_id FROM plan_fare_watches w WHERE w.plan_id = d.plan_id;

ALTER TABLE fare_checks ALTER COLUMN trip_id SET NOT NULL, DROP COLUMN plan_id;

ALTER TABLE fare_deals ALTER COLUMN trip_id SET NOT NULL, DROP COLUMN plan_id;

-- Dropping the primary key and then the column removes the plan_id foreign key to place_plans with it.
ALTER TABLE plan_fare_watches DROP CONSTRAINT plan_fare_watches_pkey;

ALTER TABLE plan_fare_watches ALTER COLUMN trip_id SET NOT NULL, DROP COLUMN plan_id;

ALTER TABLE plan_fare_watches ADD CONSTRAINT trip_fare_watches_pkey PRIMARY KEY (trip_id);

ALTER TABLE plan_fare_watches RENAME TO trip_fare_watches;

ALTER TABLE trip_fare_watches RENAME CONSTRAINT plan_fare_watches_destinations_shape TO trip_fare_watches_destinations_shape;

ALTER TABLE trip_fare_watches RENAME CONSTRAINT plan_fare_watches_destinations_distinct TO trip_fare_watches_destinations_distinct;

ALTER TABLE trip_fare_watches RENAME CONSTRAINT plan_fare_watches_nights_range TO trip_fare_watches_nights_range;

ALTER TABLE trip_fare_watches RENAME CONSTRAINT plan_fare_watches_target_range TO trip_fare_watches_target_range;

ALTER TABLE trip_fare_watches RENAME CONSTRAINT plan_fare_watches_trip_id_fkey TO trip_fare_watches_trip_id_fkey;

ALTER TABLE fare_checks
  ADD CONSTRAINT fare_checks_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES trip_fare_watches(trip_id) ON DELETE CASCADE;

ALTER TABLE fare_deals
  ADD CONSTRAINT fare_deals_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES trip_fare_watches(trip_id) ON DELETE CASCADE;

ALTER TABLE trip_fare_watch_origins
  ADD CONSTRAINT trip_fare_watch_origins_trip_id_fkey FOREIGN KEY (trip_id) REFERENCES trip_fare_watches(trip_id) ON DELETE CASCADE;

-- Serves the latest-attempt read per search (cadence), the current-fare read and the history read, newest first by the same
-- (checked_at, id) order the application uses.
CREATE INDEX fare_checks_trip_search_idx ON fare_checks (trip_id, search_key, checked_at DESC, id DESC);

-- At most one OPEN deal per item, kind and search key, decided by the database so overlapping runs cannot race two in.
CREATE UNIQUE INDEX fare_deals_one_open_idx ON fare_deals (trip_id, kind, search_key) WHERE closed_at IS NULL;

-- Down Migration
-- Restores the TV1a shape: plan_fare_watches keyed by plan_id with trip_id as the nullable, unique mapping column. NOT
-- LOSSLESS; see the header. Back up first and revert the application code first.
--
-- 1. Every watch with no restorable plan is deleted, with its checks, deals and notices, by the cascades: one created after
--    the Up (no origin row), or one whose plan has since been deleted (the foreign key to place_plans could not hold it).
-- 2. The foreign keys onto the watch's primary key and the two fare indexes are dropped; plan_id columns are added to the
--    watch, its checks and its deals and filled from the origin table; the trip_id columns of checks and deals are dropped.
-- 3. The watch's primary key moves back to plan_id, trip_id becomes nullable again with its partial unique index, the table
--    and its constraints get their TV1a names back, the plan foreign keys and the plan indexes are re-created, and the
--    origin table is dropped. The watches the Up deleted are not brought back.

DELETE FROM trip_fare_watches w
 WHERE NOT EXISTS (
   SELECT 1
     FROM trip_fare_watch_origins o
     JOIN place_plans p ON p.id = o.plan_id
    WHERE o.trip_id = w.trip_id);

ALTER TABLE trip_fare_watch_origins DROP CONSTRAINT trip_fare_watch_origins_trip_id_fkey;

ALTER TABLE fare_checks DROP CONSTRAINT fare_checks_trip_id_fkey;

ALTER TABLE fare_deals DROP CONSTRAINT fare_deals_trip_id_fkey;

DROP INDEX fare_checks_trip_search_idx;

DROP INDEX fare_deals_one_open_idx;

ALTER TABLE fare_checks ADD COLUMN plan_id INTEGER;

ALTER TABLE fare_deals ADD COLUMN plan_id INTEGER;

ALTER TABLE trip_fare_watches ADD COLUMN plan_id INTEGER;

UPDATE fare_checks c SET plan_id = o.plan_id FROM trip_fare_watch_origins o WHERE o.trip_id = c.trip_id;

UPDATE fare_deals d SET plan_id = o.plan_id FROM trip_fare_watch_origins o WHERE o.trip_id = d.trip_id;

UPDATE trip_fare_watches w SET plan_id = o.plan_id FROM trip_fare_watch_origins o WHERE o.trip_id = w.trip_id;

ALTER TABLE fare_checks ALTER COLUMN plan_id SET NOT NULL, DROP COLUMN trip_id;

ALTER TABLE fare_deals ALTER COLUMN plan_id SET NOT NULL, DROP COLUMN trip_id;

ALTER TABLE trip_fare_watches DROP CONSTRAINT trip_fare_watches_pkey;

ALTER TABLE trip_fare_watches ALTER COLUMN plan_id SET NOT NULL, ALTER COLUMN trip_id DROP NOT NULL;

ALTER TABLE trip_fare_watches ADD CONSTRAINT plan_fare_watches_pkey PRIMARY KEY (plan_id);

ALTER TABLE trip_fare_watches RENAME TO plan_fare_watches;

ALTER TABLE plan_fare_watches RENAME CONSTRAINT trip_fare_watches_destinations_shape TO plan_fare_watches_destinations_shape;

ALTER TABLE plan_fare_watches RENAME CONSTRAINT trip_fare_watches_destinations_distinct TO plan_fare_watches_destinations_distinct;

ALTER TABLE plan_fare_watches RENAME CONSTRAINT trip_fare_watches_nights_range TO plan_fare_watches_nights_range;

ALTER TABLE plan_fare_watches RENAME CONSTRAINT trip_fare_watches_target_range TO plan_fare_watches_target_range;

ALTER TABLE plan_fare_watches RENAME CONSTRAINT trip_fare_watches_trip_id_fkey TO plan_fare_watches_trip_id_fkey;

ALTER TABLE plan_fare_watches
  ADD CONSTRAINT plan_fare_watches_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES place_plans(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX plan_fare_watches_trip_key ON plan_fare_watches (trip_id) WHERE trip_id IS NOT NULL;

ALTER TABLE fare_checks
  ADD CONSTRAINT fare_checks_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES plan_fare_watches(plan_id) ON DELETE CASCADE;

ALTER TABLE fare_deals
  ADD CONSTRAINT fare_deals_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES plan_fare_watches(plan_id) ON DELETE CASCADE;

CREATE INDEX fare_checks_plan_search_idx ON fare_checks (plan_id, search_key, checked_at DESC, id DESC);

CREATE UNIQUE INDEX fare_deals_one_open_idx ON fare_deals (plan_id, kind, search_key) WHERE closed_at IS NULL;

DROP TABLE trip_fare_watch_origins;
