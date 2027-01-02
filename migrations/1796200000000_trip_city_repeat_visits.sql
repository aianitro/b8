-- Up Migration
-- The same CITY may appear more than once on one travel item, once per visit (plan/tasks/TR1ay-repeat-city-visits, SPEC.md R2).
-- Replaces the one-place-once-per-item unique index with (a) the same unique index restricted to NON-city rows and (b) a
-- deferrable constraint trigger that judges city rows by the repeat rule below. Adds one plain index on trip_id. Adds no column
-- and no table, rewrites no row and seeds no row. Committed migrations (1794600000000_travel_items.sql,
-- 1794900000000_trip_cities.sql, 1795400000000_trip_place_visited_on.sql, 1796000000000_trip_place_visited_until.sql) are not
-- edited; this one alters forward.
--
-- CHANGE CLASS (BUILD.md section 9.2): WIDENING. Every row valid before this migration is valid after it: before, an identity
-- existed at most once per item, and a lone row can neither overlap nor sit beside an undated sibling. The Up rewrites no row
-- and needs no CSV backup. The Down is NOT lossless: it deletes every repeated visit but the earliest of each city. Its backup
-- command is at the end of this header.
--
-- ─── THE REPEAT RULE (owner decision D2) ─────────────────────────────────────────────────────
--
-- For place_kind = 'city' rows of ONE trip and ONE city identity (place_code, COALESCE(parent_kind, ''), lower(place_name); the
-- same identity the old index used) the database refuses an INSERT or UPDATE that would leave, after the statement:
--   (a) two rows with visited_on IS NULL,
--   (b) a row with visited_on IS NULL beside a row with a start day, or
--   (c) two rows whose INCLUSIVE day ranges share a day. A row's range is [visited_on, COALESCE(visited_until, visited_on)]: a
--       NULL end is a single day (TR1av), never an open end. 14-18 Mar beside 18-20 Mar share the 18th and are refused; 14-18 Mar
--       beside 19-20 Mar are accepted.
-- A city held once is therefore exactly as before (undated, dated or ranged), and only a city whose every copy is dated and
-- disjoint may repeat. Only CITIES may repeat (D1): a country, territory, state, park or older typed place keeps "once per item"
-- through the index below, with SQLSTATE 23505 exactly as before.
--
-- ─── WHY A TRIGGER AND NOT AN EXCLUSION CONSTRAINT ───────────────────────────────────────────
--
-- An exclusion constraint over a daterange would need the btree_gist extension, which is UNCONFIRMED on the production Postgres
-- (SPEC.md T5), and it still could not say "no undated row beside a dated one" (a NULL start makes no range), so a trigger would
-- be needed anyway. A trigger needs no extension. Its cost is that it is not index-backed, which is irrelevant here: one trip
-- holds a handful of rows, and the check reads only the rows of that trip and city.
--
-- HOW THE TRIGGER IS BUILT, AND WHY
--   * CONSTRAINT TRIGGER, AFTER ROW, DEFERRABLE INITIALLY IMMEDIATE. AFTER, so that a multi-row INSERT (three visits in one
--     statement) is judged once the whole statement has landed and every row sees its siblings, whatever order they arrived in.
--     INITIALLY IMMEDIATE, so a refusal surfaces at the offending statement with nothing half-applied (the statement fails and
--     the transaction rolls back, as any constraint). DEFERRABLE, so the store can run `SET CONSTRAINTS trip_places_city_repeat
--     DEFERRED` for the period edit, which has to pass through states the rule forbids (two copies cleared to undated before they
--     are merged, a cleared copy beside a dated one before it is removed), then `SET CONSTRAINTS trip_places_city_repeat
--     IMMEDIATE` to force the check inside the transaction.
--   * It judges the WHOLE group (every row of the trip and identity) rather than comparing NEW with the others, and it pairs rows
--     by ctid (a.ctid < b.ctid) so a row is never compared with itself. The table has no primary key, and a deferred event may
--     refer to a row version a later statement replaced, so comparing "NEW against every row but itself" would be unsound.
--   * A transaction-scoped advisory lock on the trip serialises two writers that change the cities of one trip. Without it two
--     concurrent transactions, each adding a visit that overlaps the other's but not any committed row, would both pass, because
--     neither sees the other's uncommitted row. The lock is taken before the check, so under READ COMMITTED the check reads the
--     committed result of the writer that went first. It is keyed on the trip, so writers of different trips never wait.
--   * It fires on INSERT and on UPDATE OF the identity and date columns only, so the list toggle (on_list) and coordinate writes
--     stay free of it.
--   * The error is SQLSTATE 23P01 (exclusion_violation), constraint name trip_places_city_repeat, and its message carries no
--     place name and no date. The store's own validation judges the same rule first (packages/contracts/travelCities.ts), so
--     this is the backstop for a writer that bypasses it.
--
-- ─── WHAT THE STORE MUST CHANGE (ON CONFLICT) ────────────────────────────────────────────────
--
-- trip_places_trip_place_key keeps its name and columns but becomes a PARTIAL index (WHERE place_kind <> 'city'). PostgreSQL only
-- infers a partial unique index for ON CONFLICT when the statement repeats its predicate, so every INSERT that targets it by
-- columns must add `WHERE place_kind <> 'city'` after the column list, and must not be used for city rows at all (a city row can
-- no longer conflict with this index, and a conflict target written for it would not match, failing with "there is no unique or
-- exclusion constraint matching the ON CONFLICT specification"). A city INSERT needs no ON CONFLICT: a duplicate is refused by
-- the contract first and by the trigger above as 23P01, which ON CONFLICT DO NOTHING does NOT catch (it handles unique and
-- exclusion violations raised by an index, not an exception raised by a trigger). The store therefore must not rely on DO NOTHING
-- to drop a duplicate visit silently; a repeat the rule refuses is an error, never a lost row.
--
-- ─── THE INDEX ON trip_id ────────────────────────────────────────────────────────────────────
--
-- The old unique index led with trip_id and so served "the places of this item" for every row, cities included. The partial
-- index no longer covers city rows, so a plain index on trip_id takes that job (and the trigger's group read). Nothing else.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The Down restores one city per item. For every city held more than once it KEEPS THE EARLIEST visit (the smallest visited_on,
-- ties by physical row order) and DELETES the others, with their dates and ranges. Revert the application code first (store,
-- form, page, contract), so nothing writes a repeat; rolling the application back WITHOUT this Down is unsafe because old code
-- reading a repeated city would refuse its own response. Then back up the affected cities (BUILD.md section 9.3) to a path
-- outside the repository, printing nothing else:
--
--   \copy (SELECT trip_id, place_code, place_name, parent_kind, visited_on, visited_until, on_list FROM trip_places WHERE place_kind = 'city' AND (trip_id, place_code, COALESCE(parent_kind, ''), lower(place_name)) IN (SELECT trip_id, place_code, COALESCE(parent_kind, ''), lower(place_name) FROM trip_places WHERE place_kind = 'city' GROUP BY 1, 2, 3, 4 HAVING count(*) > 1)) TO '<path outside the repository>/trip_city_repeats.csv' CSV HEADER
--
-- Repeats merged by a period edit while the feature was live were never backed up and are not recoverable; that is the accepted
-- behaviour. No ledger row, account, valuation or other table is touched by either direction.

-- One place once per item for every row that is NOT a city: exactly the old index, restricted. ('' stands for "no name"; "Kyoto"
-- and "kyoto" are one.) Same name so the constraint text of every existing reference stays true.
DROP INDEX trip_places_trip_place_key;

CREATE UNIQUE INDEX trip_places_trip_place_key
  ON trip_places (trip_id, place_kind, place_code, (COALESCE(parent_kind, '')), (COALESCE(lower(place_name), '')))
  WHERE place_kind <> 'city';

CREATE INDEX trip_places_trip_id_idx ON trip_places (trip_id);

CREATE FUNCTION trip_places_city_repeat_check() RETURNS trigger
LANGUAGE plpgsql AS $fn$
BEGIN
  IF NEW.place_kind <> 'city' THEN
    RETURN NULL;
  END IF;

  -- Serialise writers of this trip's cities; see the header. Two int4 keys: a fixed namespace and the trip id.
  PERFORM pg_advisory_xact_lock(hashtext('trip_places_city_repeat'), NEW.trip_id);

  IF EXISTS (
    SELECT 1
    FROM trip_places a
    JOIN trip_places b
      ON b.trip_id = a.trip_id
     AND b.place_kind = 'city'
     AND b.place_code = a.place_code
     AND COALESCE(b.parent_kind, '') = COALESCE(a.parent_kind, '')
     AND lower(b.place_name) = lower(a.place_name)
     AND b.ctid > a.ctid
    WHERE a.trip_id = NEW.trip_id
      AND a.place_kind = 'city'
      AND a.place_code = NEW.place_code
      AND COALESCE(a.parent_kind, '') = COALESCE(NEW.parent_kind, '')
      AND lower(a.place_name) = lower(NEW.place_name)
      AND (
        a.visited_on IS NULL
        OR b.visited_on IS NULL
        OR (a.visited_on <= COALESCE(b.visited_until, b.visited_on)
            AND b.visited_on <= COALESCE(a.visited_until, a.visited_on))
      )
  ) THEN
    RAISE EXCEPTION 'a repeated city needs a separate date for every visit, and visits must not overlap'
      USING ERRCODE = '23P01', CONSTRAINT = 'trip_places_city_repeat';
  END IF;

  RETURN NULL;
END
$fn$;

CREATE CONSTRAINT TRIGGER trip_places_city_repeat
  AFTER INSERT OR UPDATE OF trip_id, place_kind, place_code, place_name, parent_kind, visited_on, visited_until
  ON trip_places
  DEFERRABLE INITIALLY IMMEDIATE
  FOR EACH ROW
  EXECUTE FUNCTION trip_places_city_repeat_check();

-- Down Migration
-- Restores one city per item. NOT lossless: every repeated city keeps only its earliest visit (the \copy backup in the header is
-- the record). The trigger goes first so the deletes below run free of it; the full unique index comes back last, after the
-- repeated rows are gone, because it cannot be built while two rows share an identity.

DROP TRIGGER trip_places_city_repeat ON trip_places;
DROP FUNCTION trip_places_city_repeat_check();

DELETE FROM trip_places t
USING (
  SELECT ctid AS row_id,
         row_number() OVER (
           PARTITION BY trip_id, place_code, COALESCE(parent_kind, ''), lower(place_name)
           ORDER BY visited_on NULLS LAST, ctid
         ) AS rn
  FROM trip_places
  WHERE place_kind = 'city'
) r
WHERE t.ctid = r.row_id
  AND r.rn > 1;

DROP INDEX trip_places_trip_id_idx;
DROP INDEX trip_places_trip_place_key;

CREATE UNIQUE INDEX trip_places_trip_place_key
  ON trip_places (trip_id, place_kind, place_code, (COALESCE(parent_kind, '')), (COALESCE(lower(place_name), '')));
