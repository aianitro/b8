# PL6-travel-antarctica — contract surface (G1) brief

Author: spec-writer, handed to contract-guardian. Orchestrator: open the contract lease for PL6-travel-antarctica BEFORE dispatching the guardian (CONTINUITY lesson, 2026-12-11). Date: 2026-12-30.

## Change class (BUILD.md §9.2)

- `packages/contracts/placesTerritories.ts`: **additive** (one more entry in a data array, and a header wording change).
- `packages/contracts/travelCities.ts`: **narrowing (controlled)**. `parentIsValid` stops accepting the pair (territory, AQ). No stored row, key or request can hold that pair before this task, because AQ is not in the catalog until this task adds it; state this reasoning in your return.
- `packages/contracts/placesCatalog.ts`: **none, comment only**. The header comment on line 9 lists AQ as excluded from the Countries catalog's neighbourhood ("no PR, HK, GL, GU, AQ, EH, XK or TW"); reword it so it no longer claims AQ is absent from the places catalogs (a territory, including Antarctica, is in `placesTerritories.ts`, not here). No code line changes; `git diff -U0` of this file shows only `//` lines.
- NOT touched, by design: `places.ts` (`PLACE_TERRITORY_COUNT = PLACE_TERRITORIES.length` and the kind-keyed lookups derive from the array), `trips.ts` (place request and response schemas test `isPlaceInCatalog('territory', code)`), `travel.ts` (`deriveTravelMap` uses `isPlaceInCatalog`), every migration and `db/schema.sql`. If you find a reader that hard-codes 46 or switches on territory codes in these files, say so and stop; at spec time none was found (`grep -n "46" packages/contracts/places.ts trips.ts travel.ts` finds no territory count).
- State the chosen class per file in what you return.

## Files changed

- `packages/contracts/placesTerritories.ts`: add `{ code: 'AQ', name: 'Antarctica', sovereign: null, lat: -78, lon: 0 }` between Anguilla and Aruba (alphabetical by name under `Intl.Collator('en')`; the contract test is the authority). `sovereign: null`, as for TW, XK and EH: "no sovereign asserted", and the header's list "(Taiwan, Kosovo, Western Sahara)" gains Antarctica. The header's "inhabited territories" wording becomes "inhabited territories, plus Antarctica by owner decision (no permanent population)". The header's size sentence says 47 entries. The point is the spec-writer's unverified choice (see SPEC.md "The new catalog entry"); the implementer verifies it with `--verify` and may change it, so write it exactly as SPEC.md gives it and let the implementer report any change. `lat` is NEGATIVE.
- `packages/contracts/travelCities.ts`: `parentIsValid(parentKind, code)` returns false for `parentKind === 'territory' && code === 'AQ'`, beside the existing `country`+`US` rule. Consequences you must confirm hold without further edits: `cityListKey('territory','AQ',lat,lon)` throws `RangeError` (it already throws for an invalid parent), `parseCityListKey` returns null for a `t:AQ:…` key (it already returns null for an invalid parent), and the `TripCitiesRequestSchema` issue path at line ~259 refuses `{ parentKind:'territory', code:'AQ', … }`. No change to the key pattern, the key letters, `cityLabel` or `cityIdentity`. Add one sentence to the header comment: Antarctica is a territory but not a city parent (no towns in the data, no geocoder country code).
- `packages/contracts/placesCatalog.ts`: line 9 comment only (above).
- `packages/contracts/placesTerritories.test.ts` (and `travelCities.test.ts` only if it enumerates the valid parents): follow SPEC.md "Existing tests that change" for the contract-side tests and add cases PL6-C1 to PL6-C6 from SPEC.md "Named test cases". Report every edit to an existing assertion. These are the implementer's if the lease is closed; you write them only if your grant covers tests, otherwise specify them in your return.

## Database requirements

None. State, with evidence, that PL5's constraints already admit `('territory', 'AQ')`: `trip_places_code_shape` has `WHEN 'territory' THEN place_code ~ '^[A-Z]{2}$'`, `trip_places_kind_check` lists `territory`, `trip_places_name_parent_kind` keeps a name off a territory, and no constraint lists territory codes (`migrations/1795000000000_trip_territories.sql` header: "What the database does not check: that a territory code is in the catalog"). No migration, no `db/schema.sql` change. Block A of SPEC.md (acceptance #17) is the proof. Do not add a migration "for safety".

## Rationale per invariant

- **AQ is a territory, not a country.** D2 of the item: the Countries count keeps meaning the 195 sovereign states. Putting AQ in `PLACE_COUNTRIES` would break the length, the alphabetical test, the generator's `ISO_NUMERIC` one-to-one check and the denominator.
- **`sovereign: null`.** The catalog asserts no sovereign for Antarctica (the treaty system is not a sovereign). Null already exists for TW, XK and EH and means "none asserted", never "unknown". At spec time the only readers of `sovereign` are `placesTerritories.test.ts` (membership and the null set) and none at run time; the null needs no consumer change.
- **Not a city parent.** The bundled city extract has no record for AQ, Nominatim has no `country_code` for it, so a typed town can never resolve; refusing it in the contract is cheaper than a guaranteed-unresolved row and a wasted call. It is a narrowing of an accepted set to which no value could yet belong.
- **No new kind, no new migration.** The kind `territory` and its storage already exist (PL5); one more code in a data array is a code change, not a schema change (SPEC.md R12, PL5 R1).

## Verification (run by you if you have a shell; otherwise specified for the orchestrator and recorded as NOT RUN)

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx vitest run ../../packages/contracts/placesTerritories.test.ts ../../packages/contracts/places.test.ts ../../packages/contracts/travel.test.ts ../../packages/contracts/trips.test.ts ../../packages/contracts/travelCities.test.ts)` | passes once the implementer's test edits are in; before them, only the assertions that pin 46 or the old null set fail (record which) |
| 2 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l)` | `0` |
| 3 | `git diff -U0 HEAD -- packages/contracts/placesCatalog.ts \| grep -E '^[+-]' \| grep -vE '^(\+\+\+\|---)' \| grep -vE '^[+-][[:space:]]*//' \| wc -l` | `0` |
| 4 | `git status --porcelain -- migrations db \| wc -l` | `0` |
| 5 | `git diff --quiet HEAD -- packages/contracts/places.ts packages/contracts/trips.ts packages/contracts/travel.ts; echo "exit=$?"` | `exit=0` |
| 6 | `node --input-type=module -e "const {PLACE_TERRITORIES:T}=await import('./packages/contracts/placesTerritories.ts'); const c=await import('./packages/contracts/travelCities.ts'); let thrown=false; try{c.cityListKey('territory','AQ',-78,0)}catch(e){thrown=e instanceof RangeError} console.log(T.length, T.filter(t=>t.sovereign===null).map(t=>t.code).sort().join(','), thrown, c.parseCityListKey('t:AQ:-7800:0'), typeof c.cityListKey('territory','PF',-17.54,-149.57))"` | `47 AQ,EH,TW,XK true null string` |

Check first: that `cityListKey` and `parseCityListKey` are exported under those names from `travelCities.ts` and that `cityListKey` throws on an invalid parent (line ~104 of the current file does); if either name differs, adjust command 6 and say so. Check that no code in `packages/contracts` reads `PLACE_TERRITORIES.length` as 46.
