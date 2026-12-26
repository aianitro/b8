-- Up Migration
-- Retire the old place model (plan/tasks/TV1-travel-unify/SPEC-TV1d.md, sub-task TV1d; owner decision D15). TV1a turned every
-- visit (place_visits) and every planned visit (place_plans, place_plan_members) into a travel item (a trips row with
-- trip_places and trip_members), and TV1b and TV1c moved every page, route and the fare watch onto items. Nothing reads the old
-- tables any more, so this migration drops them. It drops EXACTLY these objects and nothing else:
--
--   place_visits, place_plan_members, place_plans          the old model itself (with their indexes and id sequences)
--   place_plan_members_drop_memberless()                   the function, and its trigger on place_plan_members (the trigger
--                                                          goes with its table, the function is dropped by name)
--   trip_conversion_origins, trip_fare_watch_origins       provenance of TV1a and TV1c. Their only reader was the Down of
--                                                          those two migrations, which read the old tables; with the old
--                                                          tables gone those Downs cannot restore anything from them, and
--                                                          trip_fare_watch_origins.plan_id would point at nothing (it has
--                                                          no foreign key).
--
-- NOT TOUCHED: trips, trip_places, trip_members, trip_lines, trip_charges, trip_dismissals, trip_fare_watches, fare_checks,
-- fare_deals, fare_deal_notices, fare_settings, fare_search_usage, and the household members table. In particular
-- household_members.pin_color, its CHECK, the function household_members_default_pin_color() and the trigger
-- household_members_pin_color_default were created by migration 1794100000000 next to place_visits but are NOT part of the
-- place model: the live Travel page and PATCH /api/v1/places/members/[id] depend on them. Every DROP below names its object and
-- none uses the keyword that removes dependent objects silently, so a dependency this migration did not expect fails the Up
-- loudly instead of removing a retained object.
--
-- CHANGE CLASS (BUILD.md section 9.2): BREAKING (CONTROLLED), data-destructive. Every consumer is in this repository and is
-- updated in TV1d. The data in the dropped tables is recoverable only from the CSV backups below.
--
-- ─── BEFORE THE UP ON A REAL DATABASE (BUILD.md section 9.3) ─────────────────────────────────
--
-- Back up all five tables. The lines below are one command each, and the tests run exactly these lines. Set DATABASE_URL to
-- the database and BACKUP_DIR to a directory OUTSIDE the repository, then feed the lines to bash. Never commit the CSV files.
-- Revert nothing in the application before the Up: no running code reads these tables after this release.
--
-- BACKUP: mkdir -p "$BACKUP_DIR"
-- BACKUP: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy (SELECT * FROM place_visits ORDER BY id) TO '$BACKUP_DIR/place_visits.csv' CSV HEADER"
-- BACKUP: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy (SELECT * FROM place_plans ORDER BY id) TO '$BACKUP_DIR/place_plans.csv' CSV HEADER"
-- BACKUP: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy (SELECT * FROM place_plan_members ORDER BY plan_id, member_id) TO '$BACKUP_DIR/place_plan_members.csv' CSV HEADER"
-- BACKUP: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy (SELECT * FROM trip_conversion_origins ORDER BY trip_id) TO '$BACKUP_DIR/trip_conversion_origins.csv' CSV HEADER"
-- BACKUP: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy (SELECT * FROM trip_fare_watch_origins ORDER BY trip_id) TO '$BACKUP_DIR/trip_fare_watch_origins.csv' CSV HEADER"
--
-- ─── TO GET THE DATA BACK (after the Down below has recreated the five tables, empty) ────────
--
-- Same variables as above. The lines are in foreign-key order (plans before their members) and the last two move the serial
-- id sequences of place_visits and place_plans to their largest restored id, so the next insert cannot collide.
--
-- RESTORE: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy place_visits FROM '$BACKUP_DIR/place_visits.csv' CSV HEADER"
-- RESTORE: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy place_plans FROM '$BACKUP_DIR/place_plans.csv' CSV HEADER"
-- RESTORE: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy place_plan_members FROM '$BACKUP_DIR/place_plan_members.csv' CSV HEADER"
-- RESTORE: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy trip_conversion_origins FROM '$BACKUP_DIR/trip_conversion_origins.csv' CSV HEADER"
-- RESTORE: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy trip_fare_watch_origins FROM '$BACKUP_DIR/trip_fare_watch_origins.csv' CSV HEADER"
-- RESTORE: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "SELECT setval(pg_get_serial_sequence('place_visits', 'id'), COALESCE((SELECT max(id) FROM place_visits), 1), (SELECT max(id) FROM place_visits) IS NOT NULL)"
-- RESTORE: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "SELECT setval(pg_get_serial_sequence('place_plans', 'id'), COALESCE((SELECT max(id) FROM place_plans), 1), (SELECT max(id) FROM place_plans) IS NOT NULL)"
--
-- ─── WHAT THE DOWN DOES NOT DO ───────────────────────────────────────────────────────────────
--
-- The Down recreates the five tables, the function and the trigger EMPTY and structurally identical to their state before this
-- migration (names, columns, column order, checks, keys, indexes, the deferred trigger). It restores NO data: data returns only
-- by running the RESTORE lines against the CSV backups. Stepping below this migration further (the Downs of 1794700000000 and
-- 1794600000000) works mechanically but acts on whatever the restore put back; their own headers say what they lose. Rolling
-- back to the pre-TV1a application is not supported: its pages and routes no longer exist in any release since TV1b.
--
-- ─── LOCKS ───────────────────────────────────────────────────────────────────────────────────
--
-- The only row scan is the five counts for the notice. Each DROP is a catalog change with no table rewrite. Dropping a table
-- that holds a foreign key takes a short exclusive lock on the table it references (trips, household_members), so a long
-- transaction on either delays the Up rather than being broken by it.

DO $$
DECLARE
  n_visits   INTEGER;
  n_plans    INTEGER;
  n_members  INTEGER;
  n_conv     INTEGER;
  n_origins  INTEGER;
BEGIN
  SELECT count(*) INTO n_visits FROM place_visits;
  SELECT count(*) INTO n_plans FROM place_plans;
  SELECT count(*) INTO n_members FROM place_plan_members;
  SELECT count(*) INTO n_conv FROM trip_conversion_origins;
  SELECT count(*) INTO n_origins FROM trip_fare_watch_origins;
  RAISE NOTICE 'retire_old_places: dropping % visit(s), % plan(s), % plan member row(s), % conversion origin(s) and % fare-watch origin(s); the CSV backups are the only copy', n_visits, n_plans, n_members, n_conv, n_origins;
END
$$;

DROP TABLE trip_fare_watch_origins;

DROP TABLE trip_conversion_origins;

-- Its deferred trigger goes with it. No row is deleted here, so no trigger event is pending.
DROP TABLE place_plan_members;

DROP FUNCTION place_plan_members_drop_memberless();

DROP TABLE place_plans;

DROP TABLE place_visits;

-- Down Migration
-- Recreates what the Up dropped, EMPTY, exactly as the objects stood after 1794700000000 (see the header: no data comes back
-- here, the RESTORE lines do that). Order: parents before children, and the function before the trigger that calls it.
-- Column order, constraint names and index names are the ones the original migrations produced, so a schema-only dump of a
-- database after up, down matches one that never ran this migration.

CREATE TABLE place_visits (
  id          SERIAL PRIMARY KEY,
  member_id   INTEGER NOT NULL REFERENCES household_members(id) ON DELETE CASCADE,
  place_kind  TEXT NOT NULL
                CONSTRAINT place_visits_kind_check CHECK (place_kind IN ('country', 'state', 'park')),
  place_code  TEXT NOT NULL,
  first_year  SMALLINT
                CONSTRAINT place_visits_year_range CHECK (first_year BETWEEN 1900 AND 2100),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT place_visits_code_shape CHECK (
    CASE place_kind
      WHEN 'country' THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'state'   THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'park'    THEN place_code ~ '^[a-z]{4}$'
      ELSE false
    END),
  CONSTRAINT place_visits_member_place_key UNIQUE (member_id, place_kind, place_code)
);

CREATE TABLE place_plans (
  id              SERIAL PRIMARY KEY,
  place_kind      TEXT NOT NULL
                    CONSTRAINT place_plans_kind_check CHECK (place_kind IN ('country', 'state', 'park')),
  place_code      TEXT NOT NULL,
  plan_date       DATE NOT NULL
                    CONSTRAINT place_plans_date_range CHECK (plan_date BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
  plan_precision  TEXT NOT NULL
                    CONSTRAINT place_plans_precision_check CHECK (plan_precision IN ('day', 'month')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  place_name      TEXT,
  trip_id         INTEGER
                    CONSTRAINT place_plans_trip_id_fkey REFERENCES trips(id) ON DELETE SET NULL,
  CONSTRAINT place_plans_code_shape CHECK (
    CASE place_kind
      WHEN 'country' THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'state'   THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'park'    THEN place_code ~ '^[a-z]{4}$'
      ELSE false
    END),
  CONSTRAINT place_plans_month_first_day CHECK (plan_precision = 'day' OR EXTRACT(DAY FROM plan_date) = 1),
  CONSTRAINT place_plans_name_parent_kind CHECK (place_name IS NULL OR place_kind IN ('country', 'state')),
  CONSTRAINT place_plans_name_length CHECK (place_name IS NULL OR char_length(place_name) BETWEEN 1 AND 60),
  CONSTRAINT place_plans_name_check CHECK (
    place_name IS NULL
    OR (place_name = btrim(place_name, ' ')
        AND place_name !~ '  '
        AND place_name !~ '[[:cntrl:]]'))
);

CREATE UNIQUE INDEX place_plans_place_date_key
  ON place_plans (place_kind, place_code, plan_date, plan_precision, (COALESCE(lower(place_name), '')));

CREATE INDEX place_plans_trip_idx ON place_plans (trip_id) WHERE trip_id IS NOT NULL;

CREATE TABLE place_plan_members (
  plan_id    INTEGER NOT NULL REFERENCES place_plans(id) ON DELETE CASCADE,
  member_id  INTEGER NOT NULL REFERENCES household_members(id) ON DELETE CASCADE,
  CONSTRAINT place_plan_members_pkey PRIMARY KEY (plan_id, member_id)
);

CREATE INDEX place_plan_members_member_idx ON place_plan_members (member_id);

-- The body is byte for byte the one 1794200000000_place_plans.sql created (the structure check compares its md5).
CREATE FUNCTION place_plan_members_drop_memberless() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  -- Lock the plan first (see the header): waits for a transaction that is adding a member, and finds nothing
  -- when the plan itself is being deleted (its row is already gone), which ends the cascade quietly.
  PERFORM 1 FROM place_plans WHERE id = OLD.plan_id FOR UPDATE;
  IF FOUND AND NOT EXISTS (SELECT 1 FROM place_plan_members WHERE plan_id = OLD.plan_id) THEN
    DELETE FROM place_plans WHERE id = OLD.plan_id;
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER place_plan_members_drop_memberless
  AFTER DELETE ON place_plan_members
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION place_plan_members_drop_memberless();

CREATE TABLE trip_conversion_origins (
  trip_id  INTEGER PRIMARY KEY REFERENCES trips(id) ON DELETE CASCADE,
  source   TEXT NOT NULL CONSTRAINT trip_conversion_origins_source_check CHECK (source IN ('visit', 'plan'))
);

CREATE TABLE trip_fare_watch_origins (
  trip_id  INTEGER PRIMARY KEY
             CONSTRAINT trip_fare_watch_origins_trip_id_fkey REFERENCES trip_fare_watches(trip_id) ON DELETE CASCADE,
  plan_id  INTEGER NOT NULL
             CONSTRAINT trip_fare_watch_origins_plan_key UNIQUE
);
