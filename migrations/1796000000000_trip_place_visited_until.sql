-- Up Migration
-- Optional END day of a place's visit on a travel item (plan/tasks/TR1av-place-visit-range). Adds ONE nullable column and TWO
-- named CHECKs to trip_places and alters nothing else: no new table, no trigger, no index, no seeded row, and no change to
-- trip_places_trip_place_key, trip_places_visited_on_range or any other existing constraint. Committed migrations
-- (1794600000000_travel_items.sql, 1794900000000_trip_cities.sql, 1795400000000_trip_place_visited_on.sql) are not edited;
-- this one alters forward.
--
-- CHANGE CLASS (BUILD.md section 9.2): WIDENING. Every row and request valid before this migration is valid after it. The Up
-- rewrites no existing row (every existing row reads NULL afterwards, and both CHECKs are satisfied by a NULL end) and needs
-- no CSV backup. The Down is NOT lossless: it drops every range end. Its backup command is at the end of this header.
--
-- ─── WHAT THE COLUMN MEANS ───────────────────────────────────────────────────────────────────
--
-- visited_until is the last day of a visit that spans several days; visited_on is then its first day. NULL means the visit is
-- a SINGLE DAY (today's meaning of visited_on alone) or has no date at all when visited_on is also NULL. It is never today,
-- never a sentinel, and never a copy of visited_on. It applies to EVERY place_kind, a city row and a typed place included, and
-- it is set only through the item write (POST /trips and PATCH /trips/[id]). A place inherits nothing: a NULL end on a dated
-- item is a single day, not a visit lasting until the item's end.
--
-- ─── WHY TWO CHECKS, AND WHY STRICT ──────────────────────────────────────────────────────────
--
-- trip_places_visited_until_range bounds the years a trip period admits (1900 to 2100), exactly as trip_places_visited_on_range
-- does for the start, so a typo cannot store a year no period could hold. It is a plain boolean with IS NULL first.
--
-- trip_places_visited_until_after says an end is only ever stored WITH a start and STRICTLY after it. Strict on purpose: an end
-- equal to the start is a single day, and the store normalises a request that states one to NULL, so an equal pair never
-- reaches a row and there is exactly one way to write "one day". The clause is NULL end, or (start is present AND end > start).
-- Both operands are plain booleans, so no row passes by a NULL comparison: an end with a NULL start evaluates to false and is
-- refused.
--
-- ─── WHY THE DATABASE DOES NOT COMPARE THE END WITH THE PERIOD ───────────────────────────────
--
-- Whether an end lies inside the item's period (or, on an undated item, is not after the current day) is the STORE's rule, the
-- same one predicate as for the start. It is not a constraint for the two reasons given in 1795400000000: the period lives on
-- another table, and "not after the current day" reads CURRENT_DATE, which a CHECK must never do. A period edit that leaves
-- either end outside the new period clears the WHOLE range (both columns, in one statement, so the ordering CHECK above is
-- never violated between two statements). No trigger does that.
--
-- ─── WIRE FORMAT: READ THE COLUMN AS TEXT ────────────────────────────────────────────────────
--
-- node-pg returns a DATE column as a JavaScript Date at local midnight, and toISOString() then shifts it by a day in any time
-- zone east of UTC. Every reader must therefore select visited_until::text (YYYY-MM-DD) and every writer must pass the text,
-- never a Date object. The contract carries the value as YYYY-MM-DD text both ways.
--
-- ─── NO INDEX, NO CHANGE TO IDENTITY ─────────────────────────────────────────────────────────
--
-- The column is read only together with the rows of one item (trip_id), so it needs no index. An end is not part of a place's
-- identity: trip_places_trip_place_key is unchanged. A replace of an item's places or cities deletes and re-inserts the rows,
-- so the store must carry the end across that replace (an absent end in a request keeps the end the same place has while its
-- start is unchanged); the database cannot do that for it.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The Down DISCARDS every range end. The Up needs no backup. Revert the application code first (store, form, page, contract),
-- so nothing reads or writes the column. Then back up the ranged rows (BUILD.md section 9.3) to a path outside the repository,
-- printing nothing else:
--
--   \copy (SELECT trip_id, place_kind, place_code, place_name, parent_kind, visited_on, visited_until FROM trip_places WHERE visited_until IS NOT NULL) TO '<path outside the repository>/trip_place_ranges.csv' CSV HEADER
--
-- Run the Down even when only the application code is rolled back: the previous period-edit step clears visited_on alone, and
-- trip_places_visited_until_after would refuse that clear while an end remains. Ends that a period edit cleared while the
-- feature was live were never backed up and are not recoverable; that is the accepted behaviour. No ledger row, account,
-- valuation or other table is touched by either direction.

ALTER TABLE trip_places
  ADD COLUMN visited_until DATE;

-- The years a trip period admits. A plain boolean with the explicit IS NULL first, so no NULL passes by accident.
ALTER TABLE trip_places
  ADD CONSTRAINT trip_places_visited_until_range
    CHECK (visited_until IS NULL OR visited_until BETWEEN DATE '1900-01-01' AND DATE '2100-12-31');

-- An end exists only with a start, and is strictly after it (equal is a single day and is stored as NULL by the store).
ALTER TABLE trip_places
  ADD CONSTRAINT trip_places_visited_until_after
    CHECK (visited_until IS NULL OR (visited_on IS NOT NULL AND visited_until > visited_on));

-- Down Migration
-- Drops both constraints and the column. NOT lossless: every range end is discarded (the \copy backup in the header is the
-- record). The rows themselves, their names, parents, coordinates, start dates, list flags and members survive, and no other
-- table is touched. trip_places_visited_on_range is not touched.

ALTER TABLE trip_places DROP CONSTRAINT trip_places_visited_until_after;
ALTER TABLE trip_places DROP CONSTRAINT trip_places_visited_until_range;
ALTER TABLE trip_places DROP COLUMN visited_until;
