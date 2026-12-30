-- Up Migration
-- Territories as travel places (plan/tasks/PL5-travel-territories/SPEC.md and CONTRACT.md). A travel item may now name a TERRITORY
-- (Puerto Rico, Greenland, French Polynesia and so on, 46 catalog entries in packages/contracts/placesTerritories.ts) as a place of
-- its own kind, and a city may have a territory as its parent. No existing row is rewritten and no row is seeded (this repository
-- is public), so every row and every request valid before is valid after.
--
-- CHANGE CLASS (BUILD.md section 9.2): WIDENING. Four CHECKs on trip_places and one on geocode_cache admit one more value; no
-- column, index or table is added or removed. The Down is NOT lossless: it deletes territory rows and territory-parent city rows
-- (see "BEFORE ANY migrate:down" below).
--
-- ─── HOW A TERRITORY IS STORED ───────────────────────────────────────────────────────────────
--
--   place_kind  'territory', place_code the territory's ISO 3166-1 alpha-2 code in upper case ('XK' for Kosovo is the
--               user-assigned code Natural Earth uses). place_name is NULL and stays NULL: a territory is never a typed place.
--               A town in a territory is a CITY (place_kind 'city') whose parent_kind is 'territory'.
--   city rows   parent_kind may now be 'territory'; place_code is then the territory's code, and the key letter of a bundled-list
--               city_key is 't' (c country, s state, t territory).
--
-- trip_places_name_parent_kind is left UNCHANGED on purpose. Its text (place_name IS NULL OR place_kind IN ('country', 'state',
-- 'city')) does not list 'territory', so the database rejects a typed name on a territory by itself; Block A line 2 of the SPEC
-- (acceptance 12) proves it. The CHECKs trip_places_name_length, trip_places_name_check and trip_places_coords_range are
-- unchanged too.
--
-- UNIQUENESS is unchanged and needs no new index. trip_places_trip_place_key is (trip_id, place_kind, place_code,
-- COALESCE(parent_kind, ''), COALESCE(lower(place_name), '')): the kind is in the key, so a territory place and a state or country
-- place of the same code (MS is Montserrat and Mississippi, NC is New Caledonia and North Carolina) are different places, and a
-- city under the territory PF and a city under a state PF are different parents. It is neither dropped nor recreated here.
--
-- WHAT THE DATABASE DOES NOT CHECK. That a territory code is in the catalog (the catalogs live in code), as for every other kind.
--
-- ─── geocode_cache ───────────────────────────────────────────────────────────────────────────
--
-- The cache's parent kind admits 'territory' (a typed town inside a territory is geocoded and cached like one inside a country or
-- state). The primary key, the shape CHECKs and the absence of any foreign key are unchanged.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- Revert the application code FIRST, so nothing reads or writes a territory. The Down is NOT lossless: it DELETES every trip_places
-- row with place_kind = 'territory' and every city row whose parent_kind = 'territory', and every geocode_cache row whose
-- parent_kind = 'territory'. Keeping them as another kind would turn a territory into a different place, so deleting, with a
-- backup, is the safer failure. Cities under a country or a state, catalog places and typed places survive. Back up first (BUILD.md
-- section 9.3), to a path outside the repository, printing nothing:
--
--   \copy trip_places TO '<a path outside the repo>/trip_places.csv' CSV HEADER
--   \copy geocode_cache TO '<a path outside the repo>/geocode_cache.csv' CSV HEADER
--
-- The Up itself rewrites no existing row, so it needs no backup.

-- ─── trip_places: the four CHECKs are dropped and added back with the wider text ─────────────
-- Every existing row satisfies the new text (it is a strict superset of the old), so the ADDs validate without error.

ALTER TABLE trip_places
  DROP CONSTRAINT trip_places_kind_check,
  DROP CONSTRAINT trip_places_code_shape,
  DROP CONSTRAINT trip_places_city_shape,
  DROP CONSTRAINT trip_places_city_key_shape;

ALTER TABLE trip_places
  ADD CONSTRAINT trip_places_kind_check CHECK (place_kind IN ('country', 'state', 'park', 'city', 'territory')),
  ADD CONSTRAINT trip_places_code_shape CHECK (
    CASE place_kind
      WHEN 'country'   THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'state'     THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'park'      THEN place_code ~ '^[a-z]{4}$'
      WHEN 'city'      THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'territory' THEN place_code ~ '^[A-Z]{2}$'
      ELSE false
    END),
  -- Every term is a plain boolean (a NULL operand is caught by an explicit IS NOT NULL first), so no comparison can evaluate to
  -- NULL and let a bad row pass by accident. A territory row falls in the ELSE: all five city columns must be NULL.
  ADD CONSTRAINT trip_places_city_shape CHECK (
    CASE
      WHEN place_kind = 'city' THEN
        place_name IS NOT NULL
        AND parent_kind IS NOT NULL AND parent_kind IN ('country', 'state', 'territory')
        AND geo_source IS NOT NULL AND geo_source IN ('list', 'geocoded', 'unresolved')
        AND ((geo_source = 'unresolved') = (lat IS NULL))
        AND ((lat IS NULL) = (lon IS NULL))
        AND ((geo_source = 'list') = (city_key IS NOT NULL))
      ELSE
        parent_kind IS NULL AND lat IS NULL AND lon IS NULL AND geo_source IS NULL AND city_key IS NULL
    END),
  -- The bundled-list key: c (country), s (state) or t (territory), the parent code, latitude and longitude times 100 as integers.
  -- The leading letter must agree with parent_kind and the code after it must equal place_code.
  ADD CONSTRAINT trip_places_city_key_shape CHECK (
    city_key IS NULL
    OR (city_key ~ '^[cst]:[A-Z]{2}:-?[0-9]{1,5}:-?[0-9]{1,6}$'
        AND left(city_key, 1) = COALESCE(CASE parent_kind WHEN 'country' THEN 'c' WHEN 'state' THEN 's' WHEN 'territory' THEN 't' END, '?')
        AND substring(city_key FROM 3 FOR 2) = place_code));

-- ─── geocode_cache ───────────────────────────────────────────────────────────────────────────

ALTER TABLE geocode_cache DROP CONSTRAINT geocode_cache_parent_kind_check;
ALTER TABLE geocode_cache
  ADD CONSTRAINT geocode_cache_parent_kind_check CHECK (parent_kind IN ('country', 'state', 'territory'));

-- Down Migration
-- Removes exactly what the Up widened, in an order that works with data present. NOT LOSSLESS: take the \copy backups in the header
-- first, and revert the application code before running this. The Down DELETES every territory row, every city row whose parent is
-- a territory, and every geocode_cache row whose parent is a territory.
--
-- 1. The rows that cannot satisfy the restored CHECKs go first. Cities under a country or a state are untouched.
-- 2. The four trip_places CHECKs and the cache CHECK are dropped and restored with the exact text 1794900000000_trip_cities.sql
--    created.

DELETE FROM trip_places WHERE place_kind = 'territory' OR parent_kind = 'territory';
DELETE FROM geocode_cache WHERE parent_kind = 'territory';

ALTER TABLE trip_places
  DROP CONSTRAINT trip_places_city_key_shape,
  DROP CONSTRAINT trip_places_city_shape,
  DROP CONSTRAINT trip_places_code_shape,
  DROP CONSTRAINT trip_places_kind_check;

ALTER TABLE trip_places
  ADD CONSTRAINT trip_places_kind_check CHECK (place_kind IN ('country', 'state', 'park', 'city')),
  ADD CONSTRAINT trip_places_code_shape CHECK (
    CASE place_kind
      WHEN 'country' THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'state'   THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'park'    THEN place_code ~ '^[a-z]{4}$'
      WHEN 'city'    THEN place_code ~ '^[A-Z]{2}$'
      ELSE false
    END),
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
  ADD CONSTRAINT trip_places_city_key_shape CHECK (
    city_key IS NULL
    OR (city_key ~ '^[cs]:[A-Z]{2}:-?[0-9]{1,5}:-?[0-9]{1,6}$'
        AND left(city_key, 1) = COALESCE(CASE parent_kind WHEN 'country' THEN 'c' WHEN 'state' THEN 's' END, '?')
        AND substring(city_key FROM 3 FOR 2) = place_code));

ALTER TABLE geocode_cache DROP CONSTRAINT geocode_cache_parent_kind_check;
ALTER TABLE geocode_cache
  ADD CONSTRAINT geocode_cache_parent_kind_check CHECK (parent_kind IN ('country', 'state'));
