-- Up Migration
-- Trip type and departure airport on a travel item, and the household's one home city (plan/tasks/TR1aw-trip-mode). Adds TWO
-- nullable columns and THREE named CHECKs to trips, and ONE new singleton table travel_settings with ONE named CHECK beside its
-- singleton CHECK. It alters nothing else: no existing constraint, trigger, index or row changes, and fare_settings is not
-- touched. NO ROW IS SEEDED: a home city is the household's own and this repository is public. Committed migrations
-- (1793800000000_trips.sql, 1794600000000_travel_items.sql, 1794500000000_fare_watch.sql) are not edited; this one alters
-- forward.
--
-- CHANGE CLASS (BUILD.md section 9.2): ADDITIVE. Every row and request valid before this migration is valid after it. The Up
-- rewrites no existing row (every existing trip reads NULL in both new columns, and every new CHECK is satisfied by NULLs) and
-- needs no CSV backup. The Down is NOT lossless: it drops every stored trip type, departure airport and the home city. Its
-- backup commands are at the end of this header.
--
-- ─── WHAT THE COLUMNS MEAN ───────────────────────────────────────────────────────────────────
--
-- trips.trip_mode is the kind of journey the item was: 'air', 'car', or NULL. NULL means "no type given" (every item that
-- existed before this migration, and any item a person leaves untyped); it is never a default, never a guess from flights or
-- places, and an untyped item's Route is exactly what it was before. No DEFAULT: a default of 'car' would type every old row.
--
-- trips.departure_airport is the three-letter airport an AIR item's Route starts and ends at, or NULL. NULL means "none chosen
-- yet"; it is never turned into "the first home airport" at read time (that would silently move an old item's Route whenever
-- fare watch changes). The default airport is written by the STORE when an item becomes 'air', once, at write time. Stored
-- upper-case, exactly the shape of the airport columns on trip_flights and the codes in fare_settings. It is NOT a foreign key:
-- there is no airports table (the bundled airport data is a file), and a code that later leaves fare watch is still a real
-- airport and is kept.
--
-- travel_settings.home_city_key is the household's ONE home city, stored as its BUNDLED-LIST KEY ONLY (the shape
-- cityListKey writes: c:<ISO2>, s:<STATE> or t:<CODE>, then latitude and longitude times 100). Nothing else about the city is
-- stored: the name, the label and the point are derived from the bundled list on every read, so the home point is, by
-- construction, the point a listed city on an item stores. NULL and "no row" both mean "not set". A key the bundled list no
-- longer holds reads as "not set" (the store's rule); the database cannot know the list, so it checks only the shape.
--
-- ─── WHY THREE CHECKS ON trips, AND WHY THE THIRD USES COALESCE ───────────────────────────────
--
-- trips_trip_mode_check admits NULL, 'air' and 'car' and nothing else (lower-case words on the wire and in the row).
--
-- trips_departure_airport_shape admits NULL or exactly three upper-case letters A to Z. The contract trims and upper-cases
-- input before it reaches the database.
--
-- trips_departure_needs_air says an airport exists only on an AIR item. It is written (departure_airport IS NULL OR
-- COALESCE(trip_mode = 'air', FALSE)) on purpose. The obvious form, departure_airport IS NULL OR trip_mode = 'air', is WRONG:
-- with trip_mode NULL the comparison is NULL, so the OR is NULL, and a CHECK that evaluates to NULL PASSES. That form would
-- accept an airport on an untyped item. COALESCE turns the unknown into FALSE, so every term is a plain boolean and no row
-- passes by a NULL comparison. The store writes a NULL airport whenever the type is not 'air' (changing the type clears the
-- airport); this CHECK is the backstop, not the mechanism.
--
-- ─── WHAT THE DATABASE DOES NOT CHECK ────────────────────────────────────────────────────────
--
-- "The airport is one of the current fare-watch home airports (or the code this item already holds)" spans fare_settings and is
-- the store's rule, judged inside the transaction of the write. "The home key names a city the bundled list holds" depends on a
-- file the database cannot see. The same two items are therefore the store's, not constraints.
--
-- ─── WHY A SINGLETON TABLE ───────────────────────────────────────────────────────────────────
--
-- travel_settings uses the boolean primary key of fare_settings: the primary key on a boolean that must be true (CHECK
-- travel_settings_singleton_check) makes a second row impossible. Both household users read the same home city; there is no
-- user column and none may be added. fare_settings is not altered: the fare-watch home airports and the home city have nothing
-- else in common, and changing one must never touch the other.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The Down DISCARDS every stored trip type, every departure airport and the home city. Trips, their places, flights, lines,
-- charges, covers and every other table survive. The Up needs no backup. Revert the application code first (store, route, page,
-- components, contract), so nothing reads or writes the columns or the table. Then back up (BUILD.md section 9.3) to a path
-- outside the repository, printing nothing else:
--
--   \copy (SELECT id, trip_mode, departure_airport FROM trips WHERE trip_mode IS NOT NULL) TO '<path outside the repository>/trip_modes.csv' CSV HEADER
--   \copy (SELECT singleton, home_city_key FROM travel_settings) TO '<path outside the repository>/travel_settings.csv' CSV HEADER
--
-- Rolling the application back WITHOUT running the Down is safe: the previous code ignores both columns and the table. Run the
-- Down too when the columns should go. Fare watch data (fare_settings, watches, checks, deals) is never touched by either
-- direction.

ALTER TABLE trips
  ADD COLUMN trip_mode TEXT,
  ADD COLUMN departure_airport TEXT;

ALTER TABLE trips
  ADD CONSTRAINT trips_trip_mode_check
    CHECK (trip_mode IS NULL OR trip_mode IN ('air', 'car'));

ALTER TABLE trips
  ADD CONSTRAINT trips_departure_airport_shape
    CHECK (departure_airport IS NULL OR departure_airport ~ '^[A-Z]{3}$');

-- An airport only on an air item. COALESCE on purpose: see the header (a bare trip_mode = 'air' is NULL for an untyped item, and a
-- CHECK that is NULL passes).
ALTER TABLE trips
  ADD CONSTRAINT trips_departure_needs_air
    CHECK (departure_airport IS NULL OR COALESCE(trip_mode = 'air', FALSE));

-- The household's home city: a singleton. No row, or a NULL key, means "not set". The shape is CITY_LIST_KEY_PATTERN of the
-- contract (travelCities.ts); whether the key names a bundled city is the store's rule.
CREATE TABLE travel_settings (
  singleton      BOOLEAN PRIMARY KEY DEFAULT TRUE
                   CONSTRAINT travel_settings_singleton_check CHECK (singleton),
  home_city_key  TEXT
                   CONSTRAINT travel_settings_home_city_key_shape CHECK (
                     home_city_key IS NULL OR home_city_key ~ '^[cst]:[A-Z]{2}:-?[0-9]{1,5}:-?[0-9]{1,6}$')
);

-- Down Migration
-- Drops the table, the three trips CHECKs and both columns. NOT lossless: every stored trip type, departure airport and the home
-- city are discarded (the \copy backups in the header are the record). The trips themselves, their places, cities, flights,
-- lines, charges, covers, dismissals and fare watches survive, and no other table is touched.

DROP TABLE travel_settings;

ALTER TABLE trips DROP CONSTRAINT trips_departure_needs_air;
ALTER TABLE trips DROP CONSTRAINT trips_departure_airport_shape;
ALTER TABLE trips DROP CONSTRAINT trips_trip_mode_check;
ALTER TABLE trips DROP COLUMN departure_airport;
ALTER TABLE trips DROP COLUMN trip_mode;
