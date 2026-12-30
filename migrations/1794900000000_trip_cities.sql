-- Up Migration
-- Cities as travel places (plan/tasks/PL4-travel-cities/SPEC.md and CONTRACT.md). A travel item may now hold a CITY: one
-- trip_places row with place_kind = 'city', pinned at its own coordinates on the /travel map. Existing rows are NOT rewritten
-- and no row is seeded (this repository is public), so every row and every request valid before is valid after.
--
-- CHANGE CLASS (BUILD.md section 9.2): WIDENING plus ADDITIVE. The place_kind CHECK admits 'city' and the unique index gains a
-- column (widening); five nullable columns on trip_places and one new table, geocode_cache, are additive. The Down is NOT
-- lossless: it deletes the city rows (see "BEFORE ANY migrate:down" below).
--
-- ─── HOW A CITY IS STORED ────────────────────────────────────────────────────────────────────
--
--   place_kind  'city'.
--   place_code  the PARENT's code, not the city's. A city is either inside a catalog country (any country but the United
--               States) or inside a US state, and parent_kind says which. The two code spaces collide (Illinois and Israel
--               are both IL), so the code alone cannot say; this column can.
--   place_name  the city's normalised name, always set for a city (1 to 60 characters, the existing name rules apply).
--   parent_kind 'country' or 'state'; set ONLY on a city row.
--   lat, lon    decimal degrees (DOUBLE PRECISION: a position, never money). NULL means UNRESOLVED ("no coordinates is
--               known"), never 0: (0, 0) is a real spot in the ocean and must never stand for "unknown". Both NULL or both
--               set. Latitude is positive north, longitude positive east, and the pair is always (lat, lon).
--   geo_source  'list' (the bundled Natural Earth list), 'geocoded' (a validated geocoder answer) or 'unresolved' (the lookup
--               failed, found nothing, or was skipped; the city is pinned on its parent like a typed place). Set ONLY on
--               a city row. (geo_source = 'unresolved') exactly when lat IS NULL.
--   city_key    the bundled-list key, set exactly when geo_source = 'list' (its shape is checked, and it must agree with
--               parent_kind and place_code). The key is a convenience copy; a stored city keeps its own name, parent and
--               coordinates even if the bundled list is regenerated and no longer has that key.
--
-- A city is never part of a catalog place: isPlaceInCatalog does not know 'city', and the contract returns cities in their own
-- array beside places. A typed place (place_name set on a country or state row, TV1a) is NOT a city and is not converted.
--
-- UNIQUENESS. One place once per item. The unique index is widened with COALESCE(parent_kind, ''): for every existing row
-- parent_kind is NULL, so uniqueness is exactly what it was. For cities the index makes the state IL and the country IL
-- different parents (so a city of one name may sit in both), while "Zqtown" and "ZQTOWN" in one parent collide.
--
-- WHAT THE DATABASE DOES NOT CHECK. That a parent code is in the catalog (the catalogs live in code), that a name is NFC and
-- free of invisible characters (the contract's normalizePlanName), and that a stored coordinate lies inside its parent (the
-- server validates a geocoder answer before it writes one).
--
-- ─── geocode_cache ───────────────────────────────────────────────────────────────────────────
--
-- One definitive answer per (parent kind, parent code, lower-cased normalised name): 'found' with coordinates or 'no_match'
-- without. A transient failure is never written. The app computes name_key with SQL lower($n), never with JavaScript, so the
-- key equals the one the unique index above uses. There is deliberately NO foreign key and no item, member, note or money
-- column: a cached town survives the deletion of every item that used it and carries no household data beyond a town name.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- Revert the application code FIRST, so nothing reads or writes the new columns or the cache. The Down is NOT lossless: it
-- DELETES every row of trip_places with place_kind = 'city' (a city cannot exist in the old shape, and keeping it as a typed
-- place on its parent would turn it into a different place and could collide with a typed place that already exists), and it
-- drops geocode_cache. Catalog places and typed places survive unchanged. Back up first (BUILD.md section 9.3), to a path
-- outside the repository, printing nothing:
--
--   \copy trip_places TO '<a path outside the repo>/trip_places.csv' CSV HEADER
--   \copy geocode_cache TO '<a path outside the repo>/geocode_cache.csv' CSV HEADER
--
-- The Up itself rewrites no existing row, so it needs no backup.

-- ─── trip_places: the old CHECKs and the old index come off ──────────────────────────────────

ALTER TABLE trip_places
  DROP CONSTRAINT trip_places_kind_check,
  DROP CONSTRAINT trip_places_code_shape,
  DROP CONSTRAINT trip_places_name_parent_kind;

DROP INDEX trip_places_trip_place_key;

-- ─── five nullable columns, no defaults ──────────────────────────────────────────────────────

ALTER TABLE trip_places
  ADD COLUMN parent_kind  TEXT,
  ADD COLUMN lat          DOUBLE PRECISION,
  ADD COLUMN lon          DOUBLE PRECISION,
  ADD COLUMN geo_source   TEXT,
  ADD COLUMN city_key     TEXT;

-- ─── the widened CHECKs and the new ones ─────────────────────────────────────────────────────

ALTER TABLE trip_places
  ADD CONSTRAINT trip_places_kind_check CHECK (place_kind IN ('country', 'state', 'park', 'city')),
  -- For a city the code is its PARENT's, so it has the country and state shape.
  ADD CONSTRAINT trip_places_code_shape CHECK (
    CASE place_kind
      WHEN 'country' THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'state'   THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'park'    THEN place_code ~ '^[a-z]{4}$'
      WHEN 'city'    THEN place_code ~ '^[A-Z]{2}$'
      ELSE false
    END),
  -- A park still cannot carry a name; a city must (trip_places_city_shape).
  ADD CONSTRAINT trip_places_name_parent_kind CHECK (place_name IS NULL OR place_kind IN ('country', 'state', 'city')),
  -- Every term is a plain boolean (a NULL operand is caught by an explicit IS NOT NULL first), so no comparison can evaluate
  -- to NULL and let a bad row pass by accident.
  ADD CONSTRAINT trip_places_city_shape CHECK (
    CASE
      WHEN place_kind = 'city' THEN
        place_name IS NOT NULL
        AND parent_kind IS NOT NULL AND parent_kind IN ('country', 'state')
        AND geo_source IS NOT NULL AND geo_source IN ('list', 'geocoded', 'unresolved')
        AND ((geo_source = 'unresolved') = (lat IS NULL))
        AND ((lat IS NULL) = (lon IS NULL))
        AND ((geo_source = 'list') = (city_key IS NOT NULL))
      ELSE
        parent_kind IS NULL AND lat IS NULL AND lon IS NULL AND geo_source IS NULL AND city_key IS NULL
    END),
  ADD CONSTRAINT trip_places_coords_range CHECK (
    (lat IS NULL OR lat BETWEEN -90 AND 90)
    AND (lon IS NULL OR lon BETWEEN -180 AND 180)),
  -- The bundled-list key: c (country) or s (state), the parent code, latitude and longitude times 100 as integers.
  ADD CONSTRAINT trip_places_city_key_shape CHECK (
    city_key IS NULL
    OR (city_key ~ '^[cs]:[A-Z]{2}:-?[0-9]{1,5}:-?[0-9]{1,6}$'
        AND left(city_key, 1) = COALESCE(CASE parent_kind WHEN 'country' THEN 'c' WHEN 'state' THEN 's' END, '?')
        AND substring(city_key FROM 3 FOR 2) = place_code));

-- One place once per item. An expression index, not a constraint (a constraint cannot hold an expression), so a duplicate
-- raises SQLSTATE 23505. The leading trip_id also serves "the places of this item".
CREATE UNIQUE INDEX trip_places_trip_place_key
  ON trip_places (trip_id, place_kind, place_code, (COALESCE(parent_kind, '')), (COALESCE(lower(place_name), '')));

-- ─── geocode_cache ───────────────────────────────────────────────────────────────────────────

CREATE TABLE geocode_cache (
  parent_kind  TEXT NOT NULL
                 CONSTRAINT geocode_cache_parent_kind_check CHECK (parent_kind IN ('country', 'state')),
  parent_code  TEXT NOT NULL
                 CONSTRAINT geocode_cache_parent_code_shape CHECK (parent_code ~ '^[A-Z]{2}$'),
  name_key     TEXT NOT NULL
                 CONSTRAINT geocode_cache_name_key_shape CHECK (
                   char_length(name_key) BETWEEN 1 AND 60 AND name_key = lower(name_key)),
  outcome      TEXT NOT NULL
                 CONSTRAINT geocode_cache_outcome_check CHECK (outcome IN ('found', 'no_match')),
  lat          DOUBLE PRECISION,
  lon          DOUBLE PRECISION,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT geocode_cache_pkey PRIMARY KEY (parent_kind, parent_code, name_key),
  CONSTRAINT geocode_cache_found_has_coords CHECK ((outcome = 'found') = (lat IS NOT NULL)),
  CONSTRAINT geocode_cache_coords_together CHECK ((lat IS NULL) = (lon IS NULL)),
  CONSTRAINT geocode_cache_coords_range CHECK (
    (lat IS NULL OR lat BETWEEN -90 AND 90)
    AND (lon IS NULL OR lon BETWEEN -180 AND 180))
);

-- Down Migration
-- Removes exactly what the Up added, in an order that works with data present. NOT LOSSLESS: take the \copy backups in the
-- header first, and revert the application code before running this. The Down DELETES every city row.
--
-- 1. City rows go first: they cannot satisfy the restored CHECKs (kind, code shape) or the old index.
-- 2. The new CHECKs and the widened index are dropped, then the five columns.
-- 3. The three old CHECKs and the old unique index are restored with the exact text 1794600000000_travel_items.sql created.
-- 4. geocode_cache is dropped.

DELETE FROM trip_places WHERE place_kind = 'city';

DROP INDEX trip_places_trip_place_key;

ALTER TABLE trip_places
  DROP CONSTRAINT trip_places_city_key_shape,
  DROP CONSTRAINT trip_places_coords_range,
  DROP CONSTRAINT trip_places_city_shape,
  DROP CONSTRAINT trip_places_name_parent_kind,
  DROP CONSTRAINT trip_places_code_shape,
  DROP CONSTRAINT trip_places_kind_check;

ALTER TABLE trip_places
  DROP COLUMN city_key,
  DROP COLUMN geo_source,
  DROP COLUMN lon,
  DROP COLUMN lat,
  DROP COLUMN parent_kind;

ALTER TABLE trip_places
  ADD CONSTRAINT trip_places_kind_check CHECK (place_kind IN ('country', 'state', 'park')),
  ADD CONSTRAINT trip_places_code_shape CHECK (
    CASE place_kind
      WHEN 'country' THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'state'   THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'park'    THEN place_code ~ '^[a-z]{4}$'
      ELSE false
    END),
  ADD CONSTRAINT trip_places_name_parent_kind CHECK (place_name IS NULL OR place_kind IN ('country', 'state'));

CREATE UNIQUE INDEX trip_places_trip_place_key
  ON trip_places (trip_id, place_kind, place_code, (COALESCE(lower(place_name), '')));

DROP TABLE geocode_cache;
