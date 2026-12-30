# PL5-travel-territories — contract surface (G1) brief

Author: spec-writer, handed to contract-guardian. Orchestrator: open the contract lease for PL5-travel-territories BEFORE dispatching the guardian (CONTINUITY lesson, 2026-12-11). Date: 2026-12-30.

## Change class (BUILD.md §9.2)

- Migration `1795000000000_trip_territories.sql`: **widening**. Every row and request valid before is valid after. The Down is NOT lossless: it deletes territory rows and territory-parent city rows. No row is seeded or rewritten by the Up.
- `packages/contracts/placesTerritories.ts`: **additive** (new data file).
- `packages/contracts/trips.ts`, `travelCities.ts`: **additive** (a new accepted kind and a new accepted parent kind; no required key is added to any request).
- `packages/contracts/places.ts` and `travel.ts`: **breaking (controlled)**. `PlaceCountsSchema` and `TravelMapMemberSchema.counts` are strict and gain a REQUIRED `territories`; `PlaceKind` gains a member, so every exhaustive `Record<PlaceKind, ...>` and every `switch` on a kind in the repository stops compiling until the implementer follows. List the consumers (`grep -rn "PlaceKind\|PLACE_KINDS\|PlaceCounts\|counts\.\|countsText\|Record<PlaceKind" apps packages`) and state the result. If you find a consumer outside the repo, say so and stop.
- State the chosen class per file in what you return.

## Files changed

- `migrations/1795000000000_trip_territories.sql` (new; the next free timestamp after `1794900000000_trip_cities.sql`, the highest present; both `-- Up Migration` and `-- Down Migration`)
- `db/schema.sql` (mirror every changed constraint with its new text; the old `trip_places_kind_check`, `trip_places_code_shape`, `trip_places_city_shape`, `trip_places_city_key_shape` and `geocode_cache_parent_kind_check` texts must no longer appear in their old form)
- `packages/contracts/placesTerritories.ts` (new)
- `packages/contracts/places.ts`, `trips.ts`, `travel.ts`, `travelCities.ts` (edited)
- `packages/contracts/index.ts`: touched only if it does not already re-export the new module (check how `placesCatalog` is exported)
- `packages/contracts/placesTerritories.test.ts` (new; cases PL5-C1 to PL5-C14 of SPEC.md "Named test cases"); `places.test.ts`, `travel.test.ts`, `trips.test.ts`, `travelCities.test.ts` edited minimally where an assertion pins the old key set, kind list, place order or parent kinds (report each edit)

Not touched, by design: `placesCatalog.ts` (the 195 countries, 51 states and 63 parks stay byte-identical; `git diff --quiet HEAD -- packages/contracts/placesCatalog.ts` must exit 0), `placePlans.ts`, `TripItemPlaceSchema`'s typed-name rule except to refuse a name on a territory, the stores, the routes, the generator, the components (the implementer's).

## `packages/contracts/placesTerritories.ts` (new, data only, no imports)

Layering as `placesCatalog.ts`: no imports at all; the header says it is DATA ONLY and holds no visit data; it names the sources (Natural Earth 1:10m and 1:50m via world-atlas for the outlines and point verification, public capital coordinates, CLDR for names), the date, and that XK is the user-assigned code Natural Earth and CLDR use.

```ts
export interface PlaceTerritory {
  /** ISO 3166-1 alpha-2, upper case (XK is user-assigned). Never the code of a catalog country. */
  code: string;
  name: string;
  /** Code of the sovereign or administering country, one of PLACE_COUNTRIES; null where the status is disputed and the catalog asserts none (TW, XK, EH). */
  sovereign: string | null;
  lat: number; // decimal degrees, positive north, at most 4 decimals, a point ON or INSIDE the place
  lon: number; // positive east
}
export const PLACE_TERRITORIES: readonly PlaceTerritory[]; // exactly the 46 entries of SPEC.md "Final territory list", alphabetical by name under Intl.Collator('en')
```

The entries, codes, names, sovereigns and points are SPEC.md's table (the spec-writer's points are unverified; the implementer verifies with `--verify` and reports changes).

## `packages/contracts/places.ts`

- `PLACE_KINDS = ['country', 'state', 'park', 'territory']` (APPEND: the relative order of the three existing kinds, which several sorts depend on, must not change).
- `BY_CODE`, `placeLookup`, `isPlaceInCatalog` cover `territory` from `PLACE_TERRITORIES`; `PlaceEntryByKind` gains `territory`.
- `PLACE_TERRITORY_COUNT = PLACE_TERRITORIES.length` (46) beside the other three counts; `PLACE_COUNTRY_COUNT` stays 195 (it must not be derived from a combined list).
- `PlaceCountsSchema` gains a REQUIRED `territories: z.number().int().nonnegative()`; the `PlaceMember.counts` type follows. The bucket list (line 46 of the current file, `{ key: 'countries', kind: 'country' }` and its siblings) gains `{ key: 'territories', kind: 'territory' }` if that list drives the response shape; state what you found.
- No other change. `PlaceMapView`, the pin colours and the map types are untouched.

## `packages/contracts/trips.ts`

- Place request and response schemas accept `kind: 'territory'` with a catalog territory code (`isPlaceInCatalog('territory', code)`), and refuse a `name` on it: the typed-place guard that now refuses a name for `kind === 'park'` also refuses it for `kind === 'territory'` with the issue on `kind` ("a typed place needs a country or state").
- `PLACE_KIND_ORDER` (line 272 of the current file) becomes `['country', 'state', 'park', 'territory']`, and the response `places` comparator and the store's `ORDER BY` agree (tell the implementer; the store test PL5-I8 asserts equality with `COLLATE "C"`).
- No change to `cities`, `TripCitiesRequestSchema` or any response key other than the new accepted kind.
- Header comment gains one sentence: a territory is a catalog place of its own kind, never counted as a country, never typed.

## `packages/contracts/travelCities.ts`

- `CityParentKindSchema = z.enum(['country', 'state', 'territory'])`; `CITY_PARENT_KINDS` order country, state, territory (so `compareTripCities` puts territory last; the store `ORDER BY` must agree).
- `parentIsValid`: `territory` valid when `isPlaceInCatalog('territory', code)`; `country` + `US` still refused; `country` with a territory code still refused (it is not in the Countries catalog).
- List key: `^[cst]:[A-Z]{2}:-?[0-9]{1,5}:-?[0-9]{1,6}$`; `cityListKey('territory', code, lat, lon)` writes `t:<code>:<lat×100>:<lon×100>` with the PL4 rounding; `parseCityListKey` reads it back and refuses a key whose letter and code are not a valid (parent kind, code) pair. Every existing `c:` and `s:` key is produced exactly as before.
- `cityLabel` and `cityIdentity` accept `territory` (identity includes the parent kind, so `PF` as a territory and as a state do not collide).
- Header comment updated: a city's parent may be a territory.

## `packages/contracts/travel.ts`

- Fact kinds are `PlaceKindSchema`, so `territory` is accepted automatically; confirm `compareFacts` orders by `PLACE_KINDS.indexOf` (it does today) and that the order of existing facts is unchanged.
- `TravelMapMemberSchema.counts` has the REQUIRED `territories` (via `PlaceCountsSchema`).
- `deriveTravelMap` emits a regular fact for a territory place, counts distinct visited territory codes in `counts.territories`, ignores a territory code outside the catalog, and treats a city whose `parentKind` is `territory` exactly as PL4 treats a country parent (parent fact flagged `pinless: true` under the same rule, city counted in `counts.cities`). The orphan check for city parents uses `isPlaceInCatalog(parentKind, code)`; the `country`+`US` skip is unchanged.
- Items with no territory produce the same facts as before, `counts.territories` 0.
- Header comment gains the territory paragraph (kind, count, US view ignores them).

## Database requirements

### `trip_places` (existing constraints after PL4: `trip_places_kind_check`, `trip_places_code_shape`, `trip_places_name_parent_kind`, `trip_places_name_length`, `trip_places_name_check`, `trip_places_city_shape`, `trip_places_coords_range`, `trip_places_city_key_shape`; unique index `trip_places_trip_place_key`)

Drop and recreate under the same names (every existing row satisfies the new text):
- `trip_places_kind_check`: `place_kind IN ('country', 'state', 'park', 'city', 'territory')`.
- `trip_places_code_shape`: unchanged, plus `WHEN 'territory' THEN place_code ~ '^[A-Z]{2}$'`.
- `trip_places_name_parent_kind`: UNCHANGED text (`place_name IS NULL OR place_kind IN ('country', 'state', 'city')`): a territory cannot carry a name. State that you left it alone on purpose, and that Block A line 2 proves it.
- `trip_places_city_shape`: for `place_kind = 'city'`, `parent_kind IN ('country', 'state', 'territory')`; every other term as written by PL4; for every other kind (now including `territory`) `parent_kind`, `lat`, `lon`, `geo_source` and `city_key` are all NULL. No comparison may evaluate to NULL and pass by accident (PL4's plain-boolean style).
- `trip_places_city_key_shape`: the key regex `^[cst]:[A-Z]{2}:-?[0-9]{1,5}:-?[0-9]{1,6}$`; the leading letter agrees with `parent_kind` (`c` country, `s` state, `t` territory) and the code after it equals `place_code`.
- `trip_places_trip_place_key` unique expression index: unchanged. `(trip_id, place_kind, place_code, COALESCE(parent_kind, ''), COALESCE(lower(place_name), ''))` already separates a territory place from a state or country of the same code, and a territory-parent city from a state-parent one. Say so in the header; do not recreate it. Check that `tripsStore.ts` uses no `ON CONFLICT` inference on this index (PL4 found none; re-verify).
- No new column, no new index.

### `geocode_cache`

- `geocode_cache_parent_kind_check` becomes `parent_kind IN ('country', 'state', 'territory')`. Nothing else changes (primary key, shape CHECKs, no foreign key to anything).

### Up and Down

Up: drop the four constraints and the cache check, add them back with the new text, in an order that works with data present. No row is rewritten (the header says so).

Down (works with data present): first `DELETE FROM trip_places WHERE place_kind = 'territory' OR parent_kind = 'territory'` and `DELETE FROM geocode_cache WHERE parent_kind = 'territory'`; then drop the changed constraints and restore the PL4 texts exactly as `1794900000000_trip_cities.sql` created them. Cities under a country or a state survive. The header carries the `\copy` backups of `trip_places` and `geocode_cache`, the sentence that the Down deletes territory rows and territory-parent city rows, and that the Up needs no backup.

Check first: `psql -Atc "show server_version"`; `grep -rn "trip_places\|geocode_cache" migrations db apps/web/lib packages --include=*.sql --include=*.ts` to find every reader (`tripsStore.ts` `PLACES_OF`, `travelStore.ts` line ~54 selects `place_kind <> 'city'` for `places`, so territory rows join `places` automatically; `domain/travelItems.ts`; `geocodeCacheStore.ts`; `giftSurfaceRegistry.ts` comments) and tell the implementer which of them switch on a kind or `parent_kind`.

## Rationale per invariant

- **A new kind, not territory codes inside Countries.** D2 says the Countries count keeps meaning 195. Putting territory codes in `PLACE_COUNTRIES` would change its length, its alphabetical test, the generator's `ISO_NUMERIC` one-to-one check and every place that reads the countries denominator. A separate kind keeps every country path byte-identical and lets the count be separate by construction.
- **A data file of its own.** `placesCatalog.ts` stays byte-identical, so a diff proves the Countries catalog did not move.
- **Disjoint codes, identity (kind, code).** Countries and territories never share a code; territories and states may (MS, NC), as countries and states already do (IL), so the kind is always part of the identity.
- **No typed names on a territory.** A typed place pins and counts as its parent (TV1a); a territory has a city mode for "a town in it", and the database `name_parent_kind` CHECK is left unchanged so it rejects a name by itself.
- **City parent kind `territory`, key letter `t`.** The parent code space is the territory catalog; the letter keeps a stored key readable and the CHECK can verify letter, kind and code agree.
- **Append to `PLACE_KINDS`.** Existing sorts compare `indexOf`, so appending cannot reorder an existing fact; a territory sorts last.
- **Down deletes territory rows.** Keeping them as another kind would turn a territory into a different place; loss with a documented backup is the safer failure.

## Verification (run by you if you have a shell; otherwise specified for the orchestrator and recorded as NOT RUN)

| # | Command | Expected |
|---|---|---|
| 1 | `dropdb --if-exists b8_pl5_g1; createdb b8_pl5_g1; DATABASE_URL=postgresql://localhost/b8_pl5_g1 npx node-pg-migrate up -m migrations; echo "exit=$?"` | `exit=0`, `1795000000000_trip_territories` applied |
| 2 | SPEC.md acceptance #12 (Block A) and #13 (Block B) against `b8_pl5_g1` (substitute the database name in `U` and `P`) | the expected lines of SPEC.md |
| 3 | `(cd apps/web && npx vitest run ../../packages/contracts/placesTerritories.test.ts ../../packages/contracts/places.test.ts ../../packages/contracts/travel.test.ts ../../packages/contracts/trips.test.ts ../../packages/contracts/travelCities.test.ts)` | passes |
| 4 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l)` | `0` (consumers outside the contracts, such as `pins.ts`, `fill.ts`, `PlacePlanPlace.tsx` and the stores, will not compile until the implementer follows; record the list of broken consumers, do not fix them) |
| 5 | `git diff --quiet HEAD -- packages/contracts/placesCatalog.ts packages/contracts/placePlans.ts; echo "exit=$?"` | `exit=0` |
| 6 | `grep -c "trip_places_trip_place_key" db/schema.sql` | `1` |
| 7 | `grep -c "'territory'" db/schema.sql` | at least `4` (kind check, city shape, city key shape, cache check mirror the migration) |
| 8 | `dropdb b8_pl5_g1` | exit 0 |

Check first: `psql -Atc "show server_version"`; that the constraint names above exist in the PL4 migration (they do, read at spec time); that the zod 4 forms you use typecheck as in the rest of `packages/contracts`; and that no code in `packages/contracts` reads `PLACE_KINDS.length` as 3.
