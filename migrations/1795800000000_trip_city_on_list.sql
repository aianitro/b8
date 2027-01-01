-- Up Migration
-- Whether a city of a travel item is named on the /travel list (plan/tasks/TR1am-city-list-toggle). Adds ONE column and ONE
-- named CHECK to trip_places and alters nothing else: no new table, no trigger, no index, no seeded row, and no change to
-- trip_places_trip_place_key or any existing constraint. Committed migrations (1794600000000_travel_items.sql,
-- 1794900000000_trip_cities.sql, 1795400000000_trip_place_visited_on.sql) are not edited; this one alters forward.
--
-- CHANGE CLASS (BUILD.md section 9.2): ADDITIVE. Every row and request valid before this migration is valid after it. The Up
-- backfills every existing row to true through the column default in the same statement (no UPDATE), and the CHECK is
-- satisfied by every existing row, so it needs no CSV backup. The Down is NOT lossless: it discards every hidden flag, and all
-- cities read shown again. Its backup command is at the end of this header.
--
-- ─── WHAT THE COLUMN MEANS ───────────────────────────────────────────────────────────────────
--
-- on_list is a typed choice of the owner, not a derived value: true means the city is named in the places text of the item's
-- row on the /travel list, false means it is left out of that text only. It is a presentation flag of the list and nothing
-- else reads it: the map pins, city labels, tooltips, counts and first-time-place detection ignore it, and the trip page still
-- lists a hidden city. Nothing is computed from other rows, so storing it cannot go stale.
--
-- NOT NULL DEFAULT true, NOT NULLABLE. A city that was never touched is shown, which is how /travel drew every city before this
-- column, so true is the truth for every existing row. There is no "unknown" state: a NULL would force every reader to decide
-- what it means. Non-city rows carry true too (the column is on the whole table), and the CHECK below keeps them there.
--
-- ─── WHY A CHECK ─────────────────────────────────────────────────────────────────────────────
--
-- Only a city can be hidden from the list. A country, territory, state, park or older typed place has no such choice, so
-- `place_kind = 'city' OR on_list` refuses false on any other row. Both operands are plain booleans on a NOT NULL column and a
-- NOT NULL place_kind, so no row passes by a NULL comparison. The route never writes a non-city row; the CHECK is the backstop
-- for a value that bypasses it.
--
-- ─── NO INDEX, NO CHANGE TO IDENTITY ─────────────────────────────────────────────────────────
--
-- The column is read only together with the rows of one item (trip_id), so it needs no index. The flag is not part of a city's
-- identity: trip_places_trip_place_key is unchanged, and two rows that differ only by flag are still one city and refused.
-- A replace of an item's cities deletes and re-inserts the rows, so the store must carry the flag across that replace (an
-- absent flag in a request keeps the flag the same city already has); the database cannot do that for it.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The Down DISCARDS every hidden flag. The Up needs no backup. Revert the application code first (store, route, page,
-- contract), so nothing reads or writes the column. Then back up the hidden cities (BUILD.md section 9.3) to a path outside the
-- repository, printing nothing else:
--
--   \copy (SELECT trip_id, place_code, place_name, parent_kind FROM trip_places WHERE NOT on_list) TO '<path outside the repository>/trip_city_hidden.csv' CSV HEADER
--
-- No ledger row, account, valuation or other table is touched by either direction.

ALTER TABLE trip_places
  ADD COLUMN on_list BOOLEAN NOT NULL DEFAULT true;

-- Only a city can be stored hidden.
ALTER TABLE trip_places
  ADD CONSTRAINT trip_places_on_list_city_only
    CHECK (place_kind = 'city' OR on_list);

-- Down Migration
-- Drops the constraint and the column. NOT lossless: every hidden flag is discarded (the \copy backup in the header is the
-- record). The rows themselves, their names, parents, coordinates, dates and members survive, and no other table is touched.

ALTER TABLE trip_places DROP CONSTRAINT trip_places_on_list_city_only;
ALTER TABLE trip_places DROP COLUMN on_list;
