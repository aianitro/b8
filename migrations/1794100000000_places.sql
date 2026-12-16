-- Up Migration
-- Places (plan/tasks/PL1-visited-places/SPEC.md, S1, S5, S7, "Contracts touched"). Creates one table, place_visits,
-- and adds one column, pin_color, to household_members together with the rule that fills it on insert. Nothing
-- else existing is altered. Nothing here writes transactions, accounts, budget_categories, trips or any loyalty
-- table other than household_members.pin_color, and NO VISIT ROW IS EVER SEEDED here (visits are the household's
-- own data and this repository is public).
--
-- CHANGE CLASS (BUILD.md section 9.2): ADDITIVE, with one thing recorded on purpose. pin_color ends up NOT NULL,
-- which section 9.2 would call breaking for a new column, because an existing INSERT that omits it would fail.
-- It is NOT breaking here: a BEFORE INSERT trigger (below) fills the column for every insert that omits it or
-- gives NULL, and a NOT NULL constraint is checked AFTER BEFORE triggers, so no statement that is valid today
-- (the loyalty store, loyaltyInbox, every existing test fixture, evals/golden/loyalty.sql) can fail. Existing rows
-- are backfilled in this same migration before the constraint is tightened. The observable rule is that a read
-- never yields NULL for pin_color, and the NOT NULL makes the database state that rule instead of hoping.
--
-- ─── WHAT THIS ADDS ──────────────────────────────────────────────────────────────────────────
--
--   place_visits           — one row means "this household member has visited this place". Kinds: country,
--                            state (US state or DC) and park (US national park). The place is named by
--                            (place_kind, place_code), text, with NO foreign key to any catalog: the catalogs
--                            live in code (packages/contracts/placesCatalog.ts, SPEC.md S1), so a catalog change
--                            needs no migration and no seed can drift from the validator. The price: a row may
--                            name a code that a later catalog drops (an "orphan"). The contract and the routes
--                            treat an orphan as invisible (not listed, not counted) but deletable, which is why
--                            place_code has a SHAPE check and no membership check.
--   household_members.pin_color — the member's map-pin colour, a palette KEY, never a hex, so the palette's hex
--                            values can be adjusted for contrast without touching stored data. The 8 keys, in
--                            this order, are: blue, orange, green, violet, red, teal, gold, pink. Keys are never
--                            removed (a removed key would leave stored values the page cannot draw).
--
-- ─── THE INVARIANTS THE DATABASE ENFORCES, not only the route ────────────────────────────────
--
--   1. ONE ROW PER (member, kind, code). place_visits_member_place_key is UNIQUE (member_id, place_kind,
--      place_code). The route upserts in one statement (ON CONFLICT), so two concurrent PUTs for one place are
--      decided here and can never leave two rows. This unique key leads with member_id, so it also serves every
--      "all visits of one member" read and the ON DELETE CASCADE scan; that is why there is no separate index on
--      member_id.
--   2. A ROW MEANS VISITED, AND first_year NULL MEANS "VISITED, YEAR UNKNOWN". There is no visited flag (a flag
--      would allow a row that says "not visited") and the year is NEVER 0: place_visits_year_range allows only
--      1900 to 2100, so a 0 stored for "unknown" fails. A NULL passes the CHECK, as a CHECK on a NULL does.
--      The ceiling "not later than the current year" is NOT a CHECK: a CHECK that reads the date is not
--      immutable and can fail a restore or a dump and reload. It is the route's rule (Postgres CURRENT_DATE
--      there) and the contract's pure function with the year as a parameter.
--   3. KIND AND CODE SHAPE. place_visits_kind_check allows country, state and park. place_visits_code_shape
--      requires two uppercase letters for country and state (ISO 3166-1 alpha-2, USPS) and four lowercase
--      letters for park (the National Park Service unit code), so 'city', 'YELL' and 'fr' are unstorable.
--   4. DELETING A MEMBER DELETES ONLY THAT MEMBER'S VISITS (ON DELETE CASCADE). The rest of the schema says
--      nothing deletes members, but test fixtures do, and a visits table must not block them. A visit is the
--      member's own data and has no meaning without the member.
--   5. pin_color IS A PALETTE KEY. household_members_pin_color_check refuses anything else (SQLSTATE 23514).
--      Colours are NOT unique in the database: the API refuses a duplicate on a person's PATCH, and with more
--      than 8 members the colours must cycle, so a unique index could not hold.
--
-- ─── THE INSERT RULE FOR pin_color ───────────────────────────────────────────────────────────
--
-- Existing members are backfilled in id ascending order: row 1 blue, row 2 orange, and so on, cycling after 8.
-- A member inserted with no colour (or an explicit NULL) by ANY path receives the first palette key that no
-- existing member holds; when all 8 are held it receives the key at position (member count mod 8), zero-based,
-- so a ninth member gets blue, and it is never an error and never NULL. An insert with an explicit key keeps it.
-- The rule is a BEFORE INSERT row trigger rather than a column DEFAULT because a DEFAULT cannot read other rows.
-- Several rows in ONE statement are handled in turn: each row sees the rows the same statement inserted before
-- it (a volatile function takes a fresh snapshot), so a three-row insert into an empty table gets blue, orange,
-- green.
--
-- CONCURRENCY. Two concurrent inserts that both omit the colour could each read "blue is free". The trigger
-- therefore takes a transaction-scoped advisory lock first; the second insert waits for the first to commit and
-- then sees its colour. Under REPEATABLE READ or SERIALIZABLE the second would still read an older snapshot and
-- could pick the same key; that is harmless, because colours are deliberately not unique here (invariant 5) and
-- a person can change a colour from the page.
--
-- updated_at on place_visits has no trigger, matching trips and trip_lines: this repository has no updated-at
-- trigger to reuse, and the upsert sets updated_at = NOW() itself.
--
-- ─── WHAT IS DELIBERATELY NOT STORED ─────────────────────────────────────────────────────────
--
-- NO COUNT of countries, states or parks visited, and no "last updated by" column: counts are computed by the
-- server over catalog-valid rows on every read, and a stored count would go stale the moment a row changed or
-- a catalog changed. NO CACHED MAP POSITION. NO HEX COLOUR. NO "WANT TO VISIT" STATE, NOTES OR RATINGS.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The down is NOT lossless: every visit and every chosen pin colour is discarded (after a down and an up, the
-- colours are the id-order defaults again). They are the household's own entries and cannot be rebuilt from
-- anything. No ledger, trip or loyalty row is touched, so nothing else needs restoring. Back up first
-- (BUILD.md section 9.3), to a path outside the repository, printing nothing:
--
--   \copy (SELECT m.display_name, v.place_kind, v.place_code, v.first_year FROM place_visits v JOIN household_members m ON m.id = v.member_id ORDER BY m.id, v.place_kind, v.place_code) TO '<a path outside the repo>/backup-place_visits.csv' CSV HEADER
--   \copy (SELECT id, display_name, pin_color FROM household_members ORDER BY id) TO '<a path outside the repo>/backup-pin_colors.csv' CSV HEADER
--
-- Revert the application code (the page, the routes, the sidebar entry) before running the down, so nothing
-- queries a missing table or column.

-- ─── household_members.pin_color: add nullable, backfill, install the rule, then tighten ─────
--
-- Added nullable first so existing rows can be filled in id order; made NOT NULL last, after the trigger is in
-- place, so no insert that omits the column can fail in between or afterwards.
ALTER TABLE household_members
  ADD COLUMN pin_color TEXT
    CONSTRAINT household_members_pin_color_check CHECK (
      pin_color IN ('blue', 'orange', 'green', 'violet', 'red', 'teal', 'gold', 'pink'));

-- Backfill in id ascending order, cycling after 8. This writes only the new column.
UPDATE household_members m
   SET pin_color = (ARRAY['blue', 'orange', 'green', 'violet', 'red', 'teal', 'gold', 'pink'])[((r.n - 1) % 8) + 1]
  FROM (SELECT id, row_number() OVER (ORDER BY id) AS n FROM household_members) r
 WHERE r.id = m.id;

CREATE FUNCTION household_members_default_pin_color() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  palette TEXT[] := ARRAY['blue', 'orange', 'green', 'violet', 'red', 'teal', 'gold', 'pink'];
  picked  TEXT;
  taken   BIGINT;
BEGIN
  -- One member at a time may choose, so two concurrent inserts cannot both take the same free key.
  PERFORM pg_advisory_xact_lock(hashtext('household_members.pin_color'));

  -- The first palette key (in palette order) that no existing member holds.
  SELECT p.key INTO picked
    FROM unnest(palette) WITH ORDINALITY AS p(key, ord)
   WHERE NOT EXISTS (SELECT 1 FROM household_members m WHERE m.pin_color = p.key)
   ORDER BY p.ord
   LIMIT 1;

  -- All 8 are held: cycle by member count (zero-based position), so the ninth member gets the first key.
  IF picked IS NULL THEN
    SELECT count(*) INTO taken FROM household_members;
    picked := palette[(taken % 8)::int + 1];
  END IF;

  NEW.pin_color := picked;
  RETURN NEW;
END;
$$;

-- WHEN (NEW.pin_color IS NULL): an insert with an explicit key keeps it. Fires for every insert path,
-- including INSERT ... SELECT, ON CONFLICT and COPY, because it is a row trigger on the table.
CREATE TRIGGER household_members_pin_color_default
  BEFORE INSERT ON household_members
  FOR EACH ROW WHEN (NEW.pin_color IS NULL)
  EXECUTE FUNCTION household_members_default_pin_color();

-- Safe only now: every existing row has a key and every future insert gets one from the trigger. An UPDATE that
-- sets the column to NULL is refused, which is the point.
ALTER TABLE household_members ALTER COLUMN pin_color SET NOT NULL;

-- ─── place_visits ────────────────────────────────────────────────────────────────────────────
--
--   member_id  — ON DELETE CASCADE (invariant 4).
--   place_kind — country, state or park.
--   place_code — country: ISO 3166-1 alpha-2, upper case. state: USPS code (and DC), upper case. park: the
--                National Park Service four-letter unit code, lower case. Shape checked, membership not.
--   first_year — the year of FIRST visit. NULL = visited, year unknown; never 0 (invariant 2). SMALLINT is
--                ample for 1900 to 2100.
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

-- Down Migration
-- Drops the visits table, then the insert rule, then the column (its CHECK and NOT NULL go with it), in an order
-- that works with data present: place_visits references household_members, so it goes first, and the trigger
-- goes before the function it calls. Nothing else on household_members or any other table is touched. NOT
-- LOSSLESS: take the \copy backups in the header first, and revert the application code before running this.

DROP TABLE place_visits;
DROP TRIGGER household_members_pin_color_default ON household_members;
DROP FUNCTION household_members_default_pin_color();
ALTER TABLE household_members DROP COLUMN pin_color;
