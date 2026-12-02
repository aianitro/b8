-- Up Migration
-- Redemptions and elite targets (ROADMAP.md §5 Phase 8 step 42e, the redemption and elite-progress
-- halves; plan/tasks/P8-42e2-loyalty-redemptions/SPEC.md, "Contracts touched", D1 to D13). Creates
-- two tables, three trigger functions and four triggers, and fills the first table from the award
-- rows that already exist. NOTHING EXISTING IS ALTERED: no column, constraint or index of any
-- existing table is added, changed or dropped. The triggers on loyalty_stays and loyalty_segments
-- write only to loyalty_redemptions and never to the row that fired them.
--
-- ─── WHAT THIS ADDS ──────────────────────────────────────────────────────────────────────────
--
--   loyalty_redemptions   — one row per award BOOKING: a stay, or an airline program plus a
--                           normalised confirmation code (however many legs it has). Holds the
--                           three facts a booking cannot: its cash price, where that price came
--                           from, and the instrument the person said paid for it.
--   loyalty_elite_targets — one row per hotel membership: the nights the program states as the
--                           year's target, and the calendar year it was stated in.
--
-- ─── THE INVARIANT (SPEC.md D3), AND WHY IT IS ENFORCED HERE ─────────────────────────────────
--
-- A redemption must exist for every booking whose award flag is exactly true, however the row got
-- its flag: the typed routes, the mail passes, place on a held item, or a raw INSERT or UPDATE.
-- Production already holds award rows (the flag has been stored since 42e1 and 42e1b), and the
-- write paths are many, so a mechanism in the application would be defeated by the first path
-- someone forgot. The database is the one place every path goes through:
--
--   1. AFTER INSERT OR UPDATE triggers on loyalty_stays and loyalty_segments, each row-level and
--      guarded by WHEN (NEW.award IS TRUE), insert the booking's redemption with ON CONFLICT DO
--      NOTHING. They fire on every write that leaves a row with award true, so a flag that flips
--      false and back to true, a cancel and re-book, or a third leg added to a two-leg code all
--      find the existing row and change nothing: the redemption's id is stable (SPEC.md D1).
--   2. The triggers are created BEFORE the backfill, in the same transaction. CREATE TRIGGER takes
--      a lock that blocks writes to its table until this migration commits, so no award row can be
--      written between the backfill's read and the trigger's existence.
--   3. The backfill inserts a redemption for every award stay and every award flight booking that
--      exists now, so they appear at deploy without anyone touching them.
--
-- A REDEMPTION ROW IS NEVER DELETED BECAUSE ITS FLAG OR STATE CHANGED. Whether it is LISTED is a
-- read-time rule (SPEC.md D2), applied to the current rows of loyalty_stays and loyalty_segments:
-- award exactly true, and booked (a stay in state booked; a flight booking with at least one leg
-- booked). Nothing here stores "listed", "current" or "eligible": a stored copy of a derived fact
-- goes stale silently. A booking that stops being an award, or is cancelled, keeps its row, its
-- price and its instrument link, and gets all three back when it returns (SPEC.md D2, D6, D10).
-- So the set of rows is a SUPERSET of the listed set, and the listed set equals D2's rule exactly.
--
-- The only way a redemption row goes away is the booking itself going away, which no application
-- path does (stays and segments are never deleted): a raw DELETE of the stay cascades to it, and a
-- raw DELETE (or TRUNCATE) of the last leg of a flight code removes it by trigger. A typed or
-- confirmed price is then lost with the booking it described.
--
-- NULL SEMANTICS. A null cash price is "unknown" and is shown as a dash, never as zero; zero is
-- refused outright (a cash price is strictly positive). A null instrument is "the person has not
-- said". The award flag's own null ("not stated") never produces a redemption; neither does false.
--
-- NO FULL CODE IS COPIED BEYOND THE REFERENCE TO THE BOOKING. A stay's redemption holds only the
-- stay id. A flight booking has no row of its own (a segment is a leg), so its redemption's
-- reference IS (program_id, confirmation_code), stored in the same normal form as the legs and
-- masked in every payload, exactly as loyalty_segments stores it.
--
-- NO LEDGER COLUMN. Nothing here references, matches or compares with a ledger row; matching a
-- stay to its charge is 42e2c.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The down is NOT lossless: every typed, mail-printed and screenshot-confirmed cash price, every
-- redemption-to-instrument link and every elite target is discarded. Typed and confirmed values
-- cannot be rebuilt from anything; a mail price only from the thirty days of mail still kept, and
-- only for bookings applied again. Back up first (SPEC.md Rollback, BUILD.md §9.3), to a path
-- outside the repository, printing nothing:
--
--   \copy loyalty_redemptions TO '<a path outside the repo>/loyalty_redemptions.csv' CSV HEADER
--   \copy loyalty_elite_targets TO '<a path outside the repo>/loyalty_elite_targets.csv' CSV HEADER
--
-- The down does NOT clear used_on on instruments a link marked used: those dates are ordinary
-- instrument data and stay. The backup's instrument_id column says which were linked, so the
-- person can clear them with the existing instrument edit. Revert the application code before
-- running the down, so nothing queries a missing table.

-- ─── loyalty_redemptions: one row per award booking ──────────────────────────────────────────
--
--   stay_id           — the stay this redeems. Set exactly for a stay's redemption. UNIQUE: at most
--                       one redemption per stay. ON DELETE CASCADE: the redemption describes the
--                       booking and has no meaning without it (no application path deletes a stay).
--   program_id,
--   confirmation_code — the flight booking this redeems: every loyalty_segments row with this
--                       program and normalised code is one of its legs. Set exactly for a flight
--                       booking's redemption, together. UNIQUE together: at most one redemption per
--                       booking, however many legs. Not a foreign key to loyalty_segments, which has
--                       no row per booking; the delete trigger below keeps it from outliving its
--                       last leg. The membership is not stored: it is the legs' (or the stay's), so
--                       it cannot disagree with them.
--   cash_price        — the displaced cost of paying in cash, US dollars, STRICTLY POSITIVE, never
--                       negated, never a ledger amount. NUMERIC with scale exactly 2 and fewer than
--                       seven integer digits. Unconstrained NUMERIC plus a scale CHECK, as
--                       loyalty_observations does, rather than NUMERIC(8,2): a typmod would silently
--                       ROUND a three-decimal value to two, and this column must refuse it instead
--                       (SPEC.md D4: nothing rounds anywhere). So cash_price::text is always the one
--                       canonical spelling, two decimals included. NULL = unknown, never zero.
--   cash_price_source — typed (the PATCH route), email (the paid mail read; only ever fills an empty
--                       price), screenshot (the confirm route). Present exactly when the price is.
--                       Never chosen by a request body.
--   instrument_id     — the certificate, free night, companion fare or credit the person tapped as
--                       having paid for this booking. NULL = not said. Never set automatically.
--                       UNIQUE: an instrument pays for at most one booking, so two concurrent links
--                       of one instrument end with exactly one holder (the loser gets 23505). A
--                       redemption that stops being listed KEEPS its link; linking that instrument
--                       elsewhere therefore moves the link (the application clears this row's
--                       instrument_id in the same transaction). ON DELETE SET NULL: no route deletes
--                       an instrument, and a deleted one cannot be holding a link.
CREATE TABLE loyalty_redemptions (
  id                 SERIAL PRIMARY KEY,
  stay_id            INTEGER REFERENCES loyalty_stays(id) ON DELETE CASCADE,
  program_id         INTEGER REFERENCES loyalty_programs(id),
  confirmation_code  TEXT
                       CONSTRAINT loyalty_redemptions_confirmation_code_shape
                         CHECK (confirmation_code IS NULL OR confirmation_code ~ '^[A-Z0-9]{4,20}$'),
  cash_price         NUMERIC
                       CONSTRAINT loyalty_redemptions_cash_price_range
                         CHECK (cash_price IS NULL
                                OR (cash_price > 0 AND cash_price < 1e6 AND scale(cash_price) = 2)),
  cash_price_source  TEXT
                       CONSTRAINT loyalty_redemptions_cash_price_source_check
                         CHECK (cash_price_source IS NULL
                                OR cash_price_source IN ('typed', 'email', 'screenshot')),
  instrument_id      INTEGER REFERENCES loyalty_instruments(id) ON DELETE SET NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Exactly one kind per row: a stay, or a flight booking (program and code together).
  CONSTRAINT loyalty_redemptions_one_booking
    CHECK ((stay_id IS NOT NULL) <> (program_id IS NOT NULL)),
  CONSTRAINT loyalty_redemptions_flight_reference_pair
    CHECK ((program_id IS NULL) = (confirmation_code IS NULL)),
  -- The price is one fact: an amount and where it came from, or neither.
  CONSTRAINT loyalty_redemptions_cash_price_pair
    CHECK ((cash_price IS NULL) = (cash_price_source IS NULL)),
  CONSTRAINT loyalty_redemptions_stay_key UNIQUE (stay_id),
  CONSTRAINT loyalty_redemptions_flight_key UNIQUE (program_id, confirmation_code),
  CONSTRAINT loyalty_redemptions_instrument_key UNIQUE (instrument_id)
);

-- ─── The D3 mechanism: triggers that keep a redemption under every award booking ─────────────

-- A stay written with award true, by any path, has a redemption. Idempotent: a second write finds
-- the row and does nothing, so the id never changes.
CREATE FUNCTION loyalty_redemptions_from_stay() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO loyalty_redemptions (stay_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NULL;
END;
$$;

-- A leg written with award true, by any path, gives its booking (program, code) a redemption. A
-- booking whose legs are mixed (some true, some false or null) is an award booking (SPEC.md D1).
CREATE FUNCTION loyalty_redemptions_from_segment() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO loyalty_redemptions (program_id, confirmation_code)
    VALUES (NEW.program_id, NEW.confirmation_code)
    ON CONFLICT DO NOTHING;
  RETURN NULL;
END;
$$;

-- A flight booking's redemption lives exactly as long as at least one leg of its code does. Fired
-- on DELETE, and on an UPDATE that moves a leg to another program or code (no application path
-- does either; a raw statement can). A leg leaving its code while another leg remains changes
-- nothing. On TRUNCATE (statement level, no OLD row) every leg is gone, so every flight booking's
-- redemption goes with them; a stay's redemption is untouched.
CREATE FUNCTION loyalty_redemptions_drop_unbooked_flight() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'TRUNCATE' THEN
    DELETE FROM loyalty_redemptions WHERE program_id IS NOT NULL;
    RETURN NULL;
  END IF;
  DELETE FROM loyalty_redemptions r
   WHERE r.program_id = OLD.program_id
     AND r.confirmation_code = OLD.confirmation_code
     AND NOT EXISTS (SELECT 1 FROM loyalty_segments s
                      WHERE s.program_id = OLD.program_id
                        AND s.confirmation_code = OLD.confirmation_code);
  RETURN NULL;
END;
$$;

-- Fired on every write that leaves award true, not only on writes of the award column: a raw
-- UPDATE of the code, or a re-booking, must also land on (or create) the right redemption.
CREATE TRIGGER loyalty_stays_redemption
  AFTER INSERT OR UPDATE ON loyalty_stays
  FOR EACH ROW WHEN (NEW.award IS TRUE)
  EXECUTE FUNCTION loyalty_redemptions_from_stay();

CREATE TRIGGER loyalty_segments_redemption
  AFTER INSERT OR UPDATE ON loyalty_segments
  FOR EACH ROW WHEN (NEW.award IS TRUE)
  EXECUTE FUNCTION loyalty_redemptions_from_segment();

CREATE TRIGGER loyalty_segments_redemption_cleanup
  AFTER DELETE OR UPDATE OF program_id, confirmation_code ON loyalty_segments
  FOR EACH ROW
  EXECUTE FUNCTION loyalty_redemptions_drop_unbooked_flight();

CREATE TRIGGER loyalty_segments_redemption_truncate
  AFTER TRUNCATE ON loyalty_segments
  FOR EACH STATEMENT
  EXECUTE FUNCTION loyalty_redemptions_drop_unbooked_flight();

-- ─── The backfill: award bookings that exist at deploy ───────────────────────────────────────
--
-- Runs after the triggers exist (see the header, point 2). Ordered by the booking's first row id
-- so the redemption ids follow the order the bookings were first recorded; nothing depends on it.
-- Ignores state on purpose: a cancelled award booking gets its row too, unlisted, exactly as the
-- trigger would have given it one when it was written.
INSERT INTO loyalty_redemptions (stay_id)
SELECT id FROM loyalty_stays WHERE award IS TRUE ORDER BY id
ON CONFLICT DO NOTHING;

INSERT INTO loyalty_redemptions (program_id, confirmation_code)
SELECT program_id, confirmation_code
  FROM loyalty_segments
 WHERE award IS TRUE
 GROUP BY program_id, confirmation_code
 ORDER BY min(id)
ON CONFLICT DO NOTHING;

-- ─── loyalty_elite_targets: one typed target per hotel membership ────────────────────────────
--
-- The target is TYPED by the person and comes from nowhere else (SPEC.md D13). It is progress only
-- in the calendar year it was stated in: the read compares stated_year with the year of Postgres's
-- CURRENT_DATE, and a target from an earlier year is simply not shown (it lapses on January 1; it is
-- not deleted). A null target is no row: the route deletes the row to clear it. The counted nights
-- are NOT stored here or anywhere; they are 42e1's figure, summed on every read.
--
-- "Hotel memberships only" is the route's rule (400 for any other program kind), not a CHECK: the
-- kind lives on loyalty_programs, and enforcing it here would need a new index on that existing
-- table, which this migration does not alter.
--
--   membership_id — the membership; the primary key, so one target per membership and a later write
--                   replaces it. ON DELETE CASCADE: a target has no meaning without its membership.
--   target_nights — whole nights, 1 through 365. Never zero (no target is no row).
--   stated_year   — the calendar year of CURRENT_DATE when the target was written. No CHECK compares
--                   it with CURRENT_DATE (not immutable; a CHECK a restore can fail on is a trap).
CREATE TABLE loyalty_elite_targets (
  membership_id  INTEGER PRIMARY KEY REFERENCES loyalty_memberships(id) ON DELETE CASCADE,
  target_nights  SMALLINT NOT NULL
                   CONSTRAINT loyalty_elite_targets_target_nights_range CHECK (target_nights BETWEEN 1 AND 365),
  stated_year    INTEGER NOT NULL
                   CONSTRAINT loyalty_elite_targets_stated_year_range CHECK (stated_year BETWEEN 1 AND 9999),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Down Migration
-- Drops the four triggers, their three functions and the two tables, and nothing else: no stay,
-- segment, read row, membership, program, instrument or ledger row is touched, and no instrument's
-- used_on is cleared. Constraints go with their tables. NOT LOSSLESS: take the \copy backups in the
-- header first, and revert the application code before running this. Triggers go first, so no write
-- to loyalty_stays or loyalty_segments can reach a dropped function or table.

DROP TRIGGER loyalty_segments_redemption_truncate ON loyalty_segments;
DROP TRIGGER loyalty_segments_redemption_cleanup ON loyalty_segments;
DROP TRIGGER loyalty_segments_redemption ON loyalty_segments;
DROP TRIGGER loyalty_stays_redemption ON loyalty_stays;
DROP FUNCTION loyalty_redemptions_drop_unbooked_flight();
DROP FUNCTION loyalty_redemptions_from_segment();
DROP FUNCTION loyalty_redemptions_from_stay();
DROP TABLE loyalty_elite_targets;
DROP TABLE loyalty_redemptions;
