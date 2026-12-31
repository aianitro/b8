-- Up Migration
-- Optional visit date for each place of a travel item (plan/tasks/TR1u-place-visit-date). Adds ONE nullable column and ONE
-- range CHECK to trip_places and alters nothing else: no new table, no trigger, no index, no seeded row, and no change to
-- trip_places_trip_place_key or any existing constraint. Committed migrations (1794600000000_travel_items.sql,
-- 1794900000000_trip_cities.sql, 1795000000000_trip_territories.sql) are not edited; this one alters forward.
--
-- CHANGE CLASS (BUILD.md section 9.2): WIDENING. Every row and request valid before this migration is valid after it. The Up
-- rewrites no existing row (every existing row reads NULL afterwards) and needs no CSV backup. The Down is NOT lossless: it
-- drops every place date. Its backup command is at the end of this header.
--
-- ─── WHAT THE COLUMN MEANS ───────────────────────────────────────────────────────────────────
--
-- visited_on is the one exact day on which the household was at (or plans to be at) this place of the item. NULL means "no
-- date given": never today, never a sentinel such as 1900-01-01, never the item's period substituted in. It is set only
-- through the item write (POST /trips and PATCH /trips/[id]); nothing else writes it. It applies to EVERY place_kind, a city
-- row included, and a place inherits NOTHING from its item: an item with a period and a place with a NULL date is a place with
-- no date, not a place dated at the item's start.
--
-- ─── WHY THE DATABASE ONLY BOUNDS THE YEARS ──────────────────────────────────────────────────
--
-- Whether a date lies inside the item's period (or, on an undated item, is not after the current day) is the STORE's rule,
-- applied to refuse a date a request states and to clear a stored date a period edit leaves outside the range. It is not a
-- constraint for two reasons. First, the period lives on another table (trips) and changes independently of this row; a
-- CHECK cannot read another table. Second, "not after the current day" reads CURRENT_DATE, which a CHECK must never do (the
-- schema's own rule: the Upcoming / Past split is a read-time rule, and a clock-reading CHECK is not immutable). So there is
-- no CHECK that reads the clock, no trigger that reads trips, and no trigger that clears a date; the CHECK below bounds only
-- the years a trip period admits (1900 to 2100), so a typo cannot store a year no period could ever hold.
--
-- ─── WIRE FORMAT: READ THE COLUMN AS TEXT ────────────────────────────────────────────────────
--
-- node-pg returns a DATE column as a JavaScript Date at local midnight, and toISOString() then shifts it by a day in any
-- time zone east of UTC. Every reader must therefore select visited_on::text (YYYY-MM-DD) and every writer must pass the
-- text, never a Date object. The contract carries the value as YYYY-MM-DD text both ways.
--
-- ─── NO INDEX, NO CHANGE TO IDENTITY ─────────────────────────────────────────────────────────
--
-- The column is read only together with the rows of one item (trip_id), so it needs no index. A date is not part of a place's
-- identity: trip_places_trip_place_key is unchanged, and two rows that differ only by date are still one place and refused.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The Down DISCARDS every place date. The Up needs no backup. Revert the application code first (store, form, page,
-- contract), so nothing reads or writes the column. Then back up the dated rows (BUILD.md section 9.3) to a path outside the
-- repository, printing nothing else:
--
--   \copy (SELECT trip_id, place_kind, place_code, place_name, parent_kind, visited_on FROM trip_places WHERE visited_on IS NOT NULL) TO '<path outside the repository>/trip_place_dates.csv' CSV HEADER
--
-- Dates that a period edit cleared while the feature was live were never backed up and are not recoverable; that is the
-- accepted behaviour. No ledger row, account, valuation or other table is touched by either direction.

ALTER TABLE trip_places
  ADD COLUMN visited_on DATE;

-- The years a trip period admits. A plain boolean with the explicit IS NULL first, so no NULL passes by accident.
ALTER TABLE trip_places
  ADD CONSTRAINT trip_places_visited_on_range
    CHECK (visited_on IS NULL OR visited_on BETWEEN DATE '1900-01-01' AND DATE '2100-12-31');

-- Down Migration
-- Drops the constraint and the column. NOT lossless: every place date is discarded (the \copy backup in the header is the
-- record). The rows themselves, their names, parents, coordinates and members survive, and no other table is touched.

ALTER TABLE trip_places DROP CONSTRAINT trip_places_visited_on_range;
ALTER TABLE trip_places DROP COLUMN visited_on;
