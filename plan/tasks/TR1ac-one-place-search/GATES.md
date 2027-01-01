# TR1ac gates

**Tier: Light** (A8), 2026-12-31. Four-part test: no contract surface, no migration, no outbound
surface, no money arithmetic. Not tweak lane: three components rewritten + pinned-markup tests, > ~300
lines. Stated to the owner in the first reply. G3 advisory.

| Gate | Result | Notes |
|---|---|---|
| G0 | ✅ 2026-12-31 | Spec by spec-writer; orchestrator fixed two stray phrases (PR-6, PR-12). Decisions taken in spec: cap 8 + typed row, Enter picks highlighted (first by default), editing search closes the typed panel, cities keep server order, no alias matching. |
| G2 | ✅ 2026-12-31 | Implementer: #1–#12 pass (full suite 4312, probe `PROBE OK 83 checks`, build green). Orchestrator re-ran #6, #10, tsc, placeSearch/placeSearchUi/tripItemFormMarkup (47 pass) and read both shrunk screenshots. A1 (orchestrator): the "+ Add …" row drew a plus icon before text already starting with "+" ("+ + Add"); icon removed, PS-15 assertion flipped to absence; tsc, lint, 41 tests green. T3 not met: two ignored `packages/contracts/loyalty 2.ts` copies (scope guard blocks moving them; known). G3 skipped (Light, advisory). |
| G4 | ✅ 2026-12-31 | Owner go-ahead to commit and push. |

## Acceptance #6–#9 unescaped for the shell
```sh
test ! -e apps/web/components/PlacePlanPlace.tsx && ! grep -rIEn "PlacePlanPlace|KINDS_FOR_MODE|COUNTRY_AND_TERRITORY_OPTIONS|TERRITORY_VALUE_PREFIX|data-place-what|data-plan-mode|data-plan-field|data-item-add-place=|data-city-picker|data-city-typed-toggle|data-city-none|CityResults" apps/web/components apps/web/app --include='*.ts' --include='*.tsx' --exclude='*.test.ts'
! grep -rIEn "components/PlacePlanPlace|CityResults|KINDS_FOR_MODE" apps/web/lib --include='*.test.ts' | grep -v '^\S*:[0-9]*:\s*//'
! grep -nE "places/cityList|places/geocode|geocodeCacheStore" apps/web/components/TripPlaceAdder.tsx apps/web/components/CityPlacePicker.tsx apps/web/lib/places/placeSearch.ts && grep -c "/api/v1/travel/cities/search" apps/web/components/TripPlaceAdder.tsx
! git diff -U0 HEAD -- apps/web/lib packages/contracts | grep -E "^\+.*\b(it|describe|test)\.(skip|todo|only)\b"
```

## Existing tests changed (implementer, G2)

| File | Actual edit | Why |
|---|---|---|
| `apps/web/lib/travel/tripItemFormMarkup.test.ts` | Header rewritten; each of the five renders now has its adder region (`/<div data-place-search=""[\s\S]*?(?=<\/fieldset>)/`) replaced by `<!--ADDER-->` before hashing, through a helper that throws unless the region matches exactly once and the placeholder appears once; the five `HASHES` are the P1 values measured on HEAD `108f020` with the OLD region regex before `TripPlaceAdder.tsx` was touched (EVIDENCE.md); a sixth case proves the helper refuses a render with no region or two; the measuring hook is now `TR1AC_PRINT_HASHES=1` (`TR1AC_REGION=old` for the HEAD regex). | The adder's markup changes by design (TR1w acceptance #3 pinned it byte for byte); every byte of the form outside the adder stays pinned. |
| `apps/web/lib/places/territoryUi.test.ts` | Imports of `PlacePlanPlace`, `KINDS_FOR_MODE` and the old city results list removed; PL5-U1 now asserts that all 47 territories are territory hits of `searchCatalog`, that countries and territories merge by name (`fr` gives France, French Guiana, French Polynesia), and the `territory:PF` row markup (PF flag, word `Country`, kind `country`); PL5-U2 now asserts that no territory comes back as a `country:` hit and that a catalog pick sends the hit's own kind (source); PL5-U6's row test renders a Papeete city row of the new search; PL5-U9 first test scans the search field instead of `picker('catalog','territory')`; PL5-U10 drops its five `PlacePlanPlace` hash cases and their `HEAD` keys and keeps the three `CityTypedFields` hashes unchanged. | `PlacePlanPlace` and the old results list no longer exist; the three kept hashes prove `CityTypedFields` was reused byte for byte. |
| `apps/web/lib/places/antarcticaUi.test.ts` | PL6-U1 re-pointed at the search (every territory reachable, the `territory:AQ` row with the AQ flag and word `Country`, never a `country:AQ` hit); PL6-U6 field counts are now `CityPlacePicker.tsx` 3 and `TripPlaceAdder.tsx` 1, and `PlacePlanPlace.tsx` must not exist; its second test scans the search field instead of `picker(...)`. | The picker was deleted and the search input moved files. |
| `apps/web/lib/places/travelCitiesUi.test.ts` | PL4-U1 renders `TripPlaceAdder` + `CityTypedFields` (4 fields, all 16 px) and the new rows (44 px); its second test now asserts the absence of every old marker (R1); PL4-U2 reads `data-place-results` with the no-`absolute|fixed|z-` rule and asserts `data-city-none` is gone; PL4-U7's route assertion reads `TripPlaceAdder.tsx`; PL4-U8 inverted into absence checks (no `data-plan-mode`, "From the list", "Type a place", "Add place" button) plus the new label; the unused `execFileSync` import went with it. U3 to U6 unchanged. | The old components and markers are gone by requirement; the no-list-in-client guard (U7) keeps working. |
| `apps/web/lib/placePlansFreeUi.test.ts` | `COMPONENTS` is now `TripPlaceAdder.tsx` + `CityPlacePicker.tsx`; UI1 asserts no `PlacePlan*.tsx` file remains, 4 fields all 16 px, the only `maxLength` is `{CITY_SEARCH_QUERY_MAX}` on the search field, and the typed town name has none; UI4 removed; UI5's rules run over the two files, with one exact string (`country.slice(TERRITORY_PARENT_PREFIX.length)` in `typedCity`, which the spec pins unchanged) taken out before the length rule and asserted to occur exactly once; a self-check proves the length rule catches a shown count. The "scan is not vacuous" cases stay. | `PlacePlanPlace.tsx` deleted; an empty list would make every scan vacuous. |
| `apps/web/lib/placePlansTripUi.test.ts` | PL2b-UI1: `PLAN_COMPONENTS` must now be `[]`, and the field scan and the total (4) run over the two files; PL2b-UI6 runs over the two files with the same one-string slice exemption, and its "no import from the trips contract" rule exempts `TripPlaceAdder.tsx`, which imports `TripItemPlaceKey` (it did at HEAD too). | Same as above. |
| `apps/web/lib/placePlansUi.test.ts` | PL2-UI3: no `PlacePlan*.tsx` left, scans and the total (4) over the two files; PL2-UI4 `countingProblems` over the two files with the same one-string slice exemption (asserted once). PL2-UI7's `mapWorld|mapUs` loop now also reads the two files. | Same as above. |
| `apps/web/app/api/v1/travel/travelRetire.test.ts`, `lib/tripsUi.test.ts`, `lib/tripBudgetUi.test.ts`, `lib/travel/travelPageUi.test.ts`, `lib/places/cityPins.test.ts`, `mapCitiesUi.test.ts`, `territoryMap.test.ts`, `antarcticaMap.test.ts` | Not edited. | Verified unchanged and passing (acceptance #4 and #5). |


**Cost:** spec-writer 45 tool calls / ~147K subagent tokens; implementer 94 tool calls / ~267K subagent tokens; session not yet in token-usage.py output.
