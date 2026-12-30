# PL4-travel-cities — contract surface (G1) brief

Author: spec-writer, handed to contract-guardian. Orchestrator: open the contract lease for PL4-travel-cities BEFORE dispatching the guardian. Date: 2026-12-29.

## Change class (BUILD.md §9.2)

- Migration: **widening** (the `place_kind` CHECK admits `'city'`, the unique index gains a column) plus **additive** (five nullable columns on `trip_places`, one new table). Every row and every request valid before is valid after. The Down is NOT lossless: it deletes city rows.
- `packages/contracts/trips.ts`: **additive** (optional request key `cities`; new response key `cities` beside every `places`).
- `packages/contracts/travel.ts` and `packages/contracts/places.ts`: **breaking (controlled)**. `PlaceCountsSchema` and `TravelMapMemberSchema.counts` are strict and gain a REQUIRED `cities`; `TravelMapResponseSchema` is strict and gains a REQUIRED `cityFacts`. All consumers are in this repository; list them (`grep -rn "PlaceCounts\|counts\.\|TravelMapResponse\|deriveTravelMap\|countsText\|travelMembers" apps packages`) and state the result. If you find a consumer outside the repo, say so and stop.
- State the chosen class per file in what you return.

## Files changed

- `migrations/1794900000000_trip_cities.sql` (new; the next free timestamp after `1794800000000_retire_old_places.sql`, the highest present; both `-- Up Migration` and `-- Down Migration`)
- `db/schema.sql` (mirror `trip_places` and `geocode_cache`, with the same comments; the old `trip_places_kind_check`, `trip_places_code_shape`, `trip_places_name_parent_kind` texts and the old index text must no longer appear in their old form)
- `packages/contracts/travelCities.ts` (new)
- `packages/contracts/trips.ts`, `packages/contracts/travel.ts`, `packages/contracts/places.ts` (edited)
- `packages/contracts/index.ts`: touched only if it does not already re-export the new module (check how `trips` and `travel` are exported)
- `packages/contracts/travelCities.test.ts` (new; cases PL4-C1 to PL4-C16 of SPEC.md "Named test cases"); `travel.test.ts`, `trips.test.ts`, `places.test.ts` edited minimally only where an assertion pins the old key set or counts (report each edit)

Not touched, by design: `placesCatalog.ts`, `PlaceKind`, `PLACE_KINDS`, `isPlaceInCatalog`, `placePlans.ts` (reused: `normalizePlanName`, `PLACE_PLAN_NAME_MAX`, `planPlaceLabel`), `TripItemPlaceSchema`, `TripItemPlaceRequestSchema`, the stores, the routes, the components (the implementer's).

## Database requirements

### `trip_places` (existing: `trip_id`, `place_kind`, `place_code`, `place_name`; existing constraints `trip_places_kind_check`, `trip_places_code_shape`, `trip_places_name_parent_kind`, `trip_places_name_length`, `trip_places_name_check`; unique index `trip_places_trip_place_key`)

New columns, all nullable, no defaults:
- `parent_kind TEXT` — `'country'` or `'state'`; set only on city rows.
- `lat DOUBLE PRECISION`, `lon DOUBLE PRECISION` — decimal degrees, set only on resolved city rows; NULL means unresolved (never 0).
- `geo_source TEXT` — `'list'`, `'geocoded'` or `'unresolved'`; set only on city rows.
- `city_key TEXT` — the bundled-list key; set only when `geo_source = 'list'`.

Constraint changes (drop and recreate under the same names where the name exists; every existing row satisfies the new text):
- `trip_places_kind_check`: `place_kind IN ('country', 'state', 'park', 'city')`.
- `trip_places_code_shape`: unchanged for the three old kinds, plus `WHEN 'city' THEN place_code ~ '^[A-Z]{2}$'` (for a city the code is its PARENT's).
- `trip_places_name_parent_kind`: `place_name IS NULL OR place_kind IN ('country', 'state', 'city')` (a park still cannot carry a name).
- New `trip_places_city_shape`: for `place_kind = 'city'`: `place_name IS NOT NULL`, `parent_kind IN ('country', 'state')`, `geo_source IN ('list', 'geocoded', 'unresolved')`, `(geo_source = 'unresolved') = (lat IS NULL)`, `(lat IS NULL) = (lon IS NULL)`, `(geo_source = 'list') = (city_key IS NOT NULL)`; for every other kind: `parent_kind`, `lat`, `lon`, `geo_source`, `city_key` all NULL. Write it so no comparison can evaluate to NULL and pass by accident.
- New `trip_places_coords_range`: `lat IS NULL OR lat BETWEEN -90 AND 90` and `lon IS NULL OR lon BETWEEN -180 AND 180`.
- New `trip_places_city_key_shape`: `city_key IS NULL OR city_key ~ '^[cs]:[A-Z]{2}:-?[0-9]{1,5}:-?[0-9]{1,6}$'` and the leading letter agrees with `parent_kind` (`c` country, `s` state) and the code after it equals `place_code`.
- The name length and name check constraints already apply to a city's `place_name` unchanged (1 to 60 characters, trimmed, no double space, no control character).

Unique index: replace `trip_places_trip_place_key` (same name) with a unique expression index on `(trip_id, place_kind, place_code, COALESCE(parent_kind, ''), COALESCE(lower(place_name), ''))`. Existing rows have NULL `parent_kind`, so their uniqueness is exactly as before. The code `IL` as a state and as a country therefore do not collide for cities, and `Zqtown` / `ZQTOWN` in one parent do. `apps/web/lib/tripsStore.ts` maps SQLSTATE 23505 and uses no `ON CONFLICT` inference on this index (checked: only `fromPgError`); say if you find otherwise.

Lookups: the existing index serves "places of this item"; add no other index.

### `geocode_cache` (new)

Columns: `parent_kind TEXT NOT NULL CHECK IN ('country','state')`, `parent_code TEXT NOT NULL CHECK ~ '^[A-Z]{2}$'`, `name_key TEXT NOT NULL CHECK (char_length BETWEEN 1 AND 60 AND name_key = lower(name_key))`, `outcome TEXT NOT NULL CHECK IN ('found','no_match')`, `lat DOUBLE PRECISION`, `lon DOUBLE PRECISION`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`. Primary key `(parent_kind, parent_code, name_key)`. CHECKs: `(outcome = 'found') = (lat IS NOT NULL)`, `(lat IS NULL) = (lon IS NULL)`, the same range CHECKs as above. `name_key` is the database's `lower()` of the normalised typed name (the app computes it with SQL `lower($n)`, never JavaScript). NO foreign key to `trips`, no item id, no member id, no free text beyond `name_key`: the cache must survive item deletion and carries no household data beyond a town name.

### Up and Down

Up: add the columns, replace the constraints, recreate the index, create `geocode_cache`, in an order that works with data present. No row is seeded and no existing row is rewritten (the header says so).

Down (works with data present): delete rows with `place_kind = 'city'`, drop the new constraints and the new index, drop the five columns, restore the old `trip_places_kind_check`, `trip_places_code_shape` and `trip_places_name_parent_kind` text exactly as `1794600000000_travel_items.sql` created them, recreate the old unique index `(trip_id, place_kind, place_code, (COALESCE(lower(place_name), '')))`, drop `geocode_cache`. The header must carry the `\copy` backups of `trip_places` and `geocode_cache` (SPEC.md "Rollback"), and the sentence that the Down deletes city rows, plus: the Up itself needs no backup.

Check first: `psql -Atc "show server_version"` (the syntax you use must work on the repo's Postgres); `grep -rn "trip_places" migrations db apps/web/lib packages --include=*.sql --include=*.ts` (find every reader of the table: `tripsStore.ts` `PLACES_OF`, `travelStore.ts`, `giftSurfaceRegistry.ts` comments; the readers that select explicit columns are unaffected, tell the implementer which select `*`).

## `packages/contracts/travelCities.ts` (new)

Layering as `travel.ts`: `zod`, `./places`, `./placesCatalog`, `./placePlans` and `./trips` only. No `next/*`, no `pg`, no `lib/**`, no clock, no `Intl.Collator`, no `localeCompare`.

Constants: `TRIP_MAX_CITIES = 50`; `CITY_SEARCH_MAX_RESULTS = 8`; `CITY_SEARCH_QUERY_MIN = 2`, `CITY_SEARCH_QUERY_MAX = 60`.

Types and schemas (all `z.strictObject`):
- `CityParentKindSchema = z.enum(['country', 'state'])`.
- `CityListKeySchema`: the key of SPEC.md R3, `^[cs]:[A-Z]{2}:-?[0-9]{1,5}:-?[0-9]{1,6}$`.
- `CitySourceSchema = z.enum(['list', 'geocoded', 'unresolved'])`.
- `TripCityRequestSchema`: a union of exactly two strict forms, `{ listKey: CityListKey }` and `{ parentKind, code, name }`. In the typed form the name is parsed with `normalizePlanName` (output is the normalised name, refused when it returns null), `code` is a catalog country code when `parentKind` is `'country'` and a catalog state code when `'state'`, and `parentKind: 'country'` with `code: 'US'` is refused with the issue on `parentKind` ("a US city needs a state"). `lat`, `lon`, `source`, `cityKey` or any other key is refused (strict). Typed exports `TripCityRequest`.
- `TripCitiesRequestSchema`: array of `TripCityRequestSchema`, max `TRIP_MAX_CITIES`, no identity twice (a `listKey` form has no name until resolved, so the pure duplicate rule covers the typed forms and two equal `listKey`s; the server rejects the cross-form duplicate after resolution with the same 400 message).
- `TripCitySchema` (response entry): `{ name, parentKind, code, source }`; `name` already normalised (`normalizePlanName(name) === name`), `code` in the catalog for `parentKind`, no coordinates, no key.
- `TripCitiesResponseSchema`: array of `TripCitySchema`, max `TRIP_MAX_CITIES`, strictly ascending by `compareTripCities`, identities distinct.
- `CitySearchResultSchema`: `{ key, name, parentKind, code, label }`; `CitySearchResponseSchema`: `{ cities: array max CITY_SEARCH_MAX_RESULTS }`; `CitySearchQuerySchema`: the trimmed string of 2 to 60 characters.

Pure functions (none reads a clock):
```ts
/** The key of a bundled city: parent letter (c country, s state), parent code, lat×100 and lon×100 rounded half away from zero, '-0' written '0'. Throws RangeError on a non-finite or out-of-range coordinate or a code not in the parent catalog. */
export function cityListKey(parentKind: 'country' | 'state', code: string, lat: number, lon: number): string;
export function parseCityListKey(key: string): { parentKind: 'country' | 'state'; code: string; latE2: number; lonE2: number } | null;
/** Identity of a city on an item or a map: parentKind, code and the normalised name lower-cased (as the database index and `itemPlaceKey` do). */
export function cityIdentity(c: { parentKind: 'country' | 'state'; code: string; name: string }): string;
/** Total order: parentKind (country, state), code byte order, name code-point order, no case-folding. Must equal the store's ORDER BY ... COLLATE "C". */
export function compareTripCities(a: ..., b: ...): number;
/** 'Zqtown, Illinois': name, comma, the parent's catalog name; null when the parent is not in the catalog. Reuses planPlaceLabel. */
export function cityLabel(c: Pick<TripCity, 'name' | 'parentKind' | 'code'>): string | null;
```
`cityListKey` and `parseCityListKey` round-trip (a test pins it over a table including negative, zero and rounding-boundary values such as `.005` and `-.005`).

## `packages/contracts/trips.ts`

- The create and patch request schemas gain an OPTIONAL `cities: TripCitiesRequestSchema`; absent means unchanged on patch and empty on create. A request with no `cities` parses exactly as today.
- Every response schema that holds `places` (find them: `grep -n "places:" packages/contracts/trips.ts`; line 586 is the detail) gains a sibling REQUIRED `cities: TripCitiesResponseSchema` (an empty array when none). `places` and its schemas are unchanged: a city is never a member of `places`.
- Header comment gains one paragraph stating: `places` and `cities` are replaced independently; omitted means unchanged; coordinates never travel in a request or in an item response.

## `packages/contracts/travel.ts` and `places.ts`

- `places.ts`: `PlaceCountsSchema` gains `cities: z.number().int().nonnegative()`; the `PlaceMember.counts` type follows; no other change.
- `travel.ts`: `TravelMapMemberSchema.counts` now has `cities`; `TravelMapFactSchema` gains an OPTIONAL `pinless: z.literal(true)` (the key is absent, never `false` or `undefined`, when not pinless); `TravelMapCityFactSchema` (new): `{ memberId, name, parentKind, code, lat, lon, status, itemId, label }` with `lat` and `lon` finite numbers in range, `label` as in `TravelMapFactSchema` (non-empty string or null), the parent code in the catalog for `parentKind`; `TravelMapResponseSchema` gains REQUIRED `cityFacts: array of TravelMapCityFactSchema`, ordered by member id, then `compareTripCities` of (parentKind, code, name), then status (visited before planned), distinct, every member listed (same superRefine style as `facts`).
- `TravelMapItem` gains `cities: readonly { parentKind; code; name; lat: number | null; lon: number | null }[]` (null both or neither); `deriveTravelMap` implements SPEC.md R14 exactly: a resolved city yields a city fact and ALSO the parent's regular fact, flagged `pinless: true` when every supporting place of that (member, kind, code, status) is a resolved city; an unresolved city yields only the parent's regular fact (not pinless); orphan parent yields nothing; `counts.cities` is the distinct city identities of VISITED city facts and unresolved visited cities; the earliest-dated-item and undated-last rules are the places' own (`itemBefore`). Items with no cities produce the same facts as before, with `cityFacts: []` and `counts.cities: 0`.
- `deriveTravelMap`'s sort order, `compareFacts`, `TRAVEL_FACT_STATUSES` and `tripIsPast` are unchanged.
- Header comment gains the paragraph for cities (one place, stated once), and states that `GET /travel/map` still takes no parameter.

## Endpoints stated in the header of `travelCities.ts` (one line each; the implementer builds them)

- `GET /api/v1/travel/cities/search?q=` → `CitySearchResponseSchema`; 400 `INVALID_INPUT`, 401, read-scope allowed.
- `POST /api/v1/trips` and `PATCH /api/v1/trips/[id]`: paths, envelopes, statuses and error codes unchanged; the bodies gain `cities`; a geocoder failure is never an error status.

## Test file `packages/contracts/travelCities.test.ts`

Cases PL4-C1 to PL4-C16 of SPEC.md "Named test cases", every `today` a literal, no clock, fabricated names only (`Zqtown`, `Zqville`). A self-check: for a table of at least 20 names, `normalizePlanName` is idempotent and `cityIdentity` is equal for case or spacing variants and different for different names and for different parent kinds with the same code. The existing `travel.test.ts`, `trips.test.ts` and `places.test.ts` run green; the edits to them are the minimum needed for the new required keys and are reported.

## Rationale per invariant

- **A separate `cities` array, not a new `PlaceKind`.** `PLACE_KINDS`, `isPlaceInCatalog`, the catalog lookups, the fill, the park/state/country pins and every `kind`-keyed map in the code stay valid; a city is not a catalog place and must not pass `isPlaceInCatalog`.
- **Parent in `place_code`, kind in `parent_kind`.** One code shape, one sort order, the existing flag and label functions apply to the parent; the column makes the country/state collision (`IL`) harmless.
- **The server decides coordinates.** The request has no `lat`/`lon`, so a client cannot place a pin anywhere, and a stored coordinate is always from the bundled list or from a result the validator accepted.
- **NULL coordinates mean unresolved.** `(0, 0)` is a real place in the ocean and must never stand for "unknown".
- **The cache is a table of its own with no foreign key.** A cached town survives the deletion of every item that used it, and holds nothing about the household.
- **`pinless` is absent, not false.** Existing map bodies stay byte-identical for items without cities.
- **Down deletes city rows.** The alternative, keeping them as typed places on the parent, would turn a city into a different place and could collide with an existing typed place; loss with a documented backup is the safer failure.

## Verification (run by you if you have a shell; otherwise specified for the orchestrator and recorded as NOT RUN)

| # | Command | Expected |
|---|---|---|
| 1 | `dropdb --if-exists b8_pl4_g1; createdb b8_pl4_g1; DATABASE_URL=postgresql://localhost/b8_pl4_g1 npx node-pg-migrate up -m migrations; echo "exit=$?"` | `exit=0`, `1794900000000_trip_cities` applied |
| 2 | SPEC.md acceptance #10 (Block A) and #11 (Block B) against `b8_pl4_g1` (substitute the database name in `U` and `P`) | the expected lines of SPEC.md |
| 3 | `(cd apps/web && npx vitest run ../../packages/contracts/travelCities.test.ts ../../packages/contracts/travel.test.ts ../../packages/contracts/trips.test.ts ../../packages/contracts/places.test.ts)` | passes |
| 4 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 | grep "error TS" | grep -v "\.test\.ts" | grep -v " 2\.ts" | wc -l)` | `0` (consumers outside the contracts, such as `pins.ts`, `travelMap.ts` and the stores, will not compile until the implementer follows; record the list of broken consumers, do not fix them) |
| 5 | `git diff --quiet HEAD -- packages/contracts/placesCatalog.ts packages/contracts/placePlans.ts; echo "exit=$?"` | `exit=0` |
| 6 | `grep -c "trip_places_trip_place_key" db/schema.sql` | `1` (one definition, the new text; the old index text does not appear) |
| 7 | `dropdb b8_pl4_g1` | exit 0 |

Check first: `psql -Atc "show server_version"`; that `parent_kind`, `lat`, `lon`, `geo_source`, `city_key` are unused column names on `trip_places` and `geocode_cache` is an unused table name; that the zod 4 `strictObject`, `union`, `superRefine`, `literal` and `String.prototype.normalize` forms typecheck as in the rest of `packages/contracts`.
