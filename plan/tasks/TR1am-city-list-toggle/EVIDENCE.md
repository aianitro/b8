# TR1am-city-list-toggle — implementer evidence

## T7 — list-row baseline, measured before any implementation edit

Measured 2027-01-01 on the unchanged tree (only the G1 contract files and the migration differ from HEAD; no file under
`apps/web` had been touched yet).

```
$ git rev-parse HEAD
57c5d5b348458c99bbfecd0c70f51144744bebcc
$ git status --porcelain
 M db/schema.sql
 M packages/contracts/travelCities.ts
 M packages/contracts/trips.ts
 M plan/QUEUE.md
?? migrations/1795800000000_trip_city_on_list.sql
?? plan/tasks/TR1am-city-list-toggle/
```

Method: a temporary vitest file (deleted right after) rendered `TripItemsList` with
`groupForTab('past', [T7_ROW])` and one member, by `renderToStaticMarkup`, and wrote the markup to the session
scratchpad. `T7_ROW` is the fixture TRAM-U4 uses verbatim (`apps/web/lib/travel/cityListUi.test.ts`): item 71
"ZQ1AM Item", April 2019, places France, California, Yosemite and the typed place "Zqtown" in state IL, cities Zqville
(country FR) and Zqburg (state CA), both `onList: true`, member 1.

```
$ shasum -a 256 t7.html
eb57ef98a5e4d5f2dd89c4e0d685f0b94436b5c99670cf85099010966e32ef3e  t7.html
```

TRAM-U4 pins this SHA-256 and also the markup literal itself.

## TRAM-U7 baseline — the Places list line markup, measured before `TripPlacesEdit.tsx` was edited

Same tree state as T7 (store, route and `placesGroups` filter written; `TripPlacesEdit.tsx`, `TripItemHeader.tsx` and
`inlineEdit.ts` still as at HEAD). A temporary vitest file (deleted right after) rendered `TripPlacesEdit` for the U7
fixture (`U7_TRIP` in `cityListUi.test.ts`: France dated, Zqville unresolved and dated, Zqtown in IL geocoded with the
"New state" first-time mark, France marked new for one member) and wrote the markup to the scratchpad.

```
$ shasum -a 256 u7.html
525b65ab7d91a64cc61f2392a966d06a9e815f71bff2f2360e8b8ee68b843155  u7.html
```

TRAM-U7 pins the markup literal; with the toggle button removed by a regex, the shown lines equal it byte for byte.

## What changed (implementation)

- `apps/web/lib/tripsStore.ts`: `CITIES_OF` reads `on_list` as `onList`; `ResolvedCity` carries the request's optional
  `onList` (absent stays absent, like TR1u `visitedOn`); `replaceCities` reads every stored city row (not only dated ones)
  before its delete and writes `request ?? stored-by-cityIdentity ?? true`; new `setCityOnList(tripId, identity, onList)`:
  one transaction, trip row locked `FOR UPDATE`, city rows matched in JS by `cityIdentity`, one UPDATE naming `on_list`
  only, answered from `RETURNING` through `itemCitiesOf`; every miss is NOT_FOUND.
- `apps/web/lib/domain/travelItems.ts` (the producer at line 174): `StoredItemCity.onList?` (optional because the map read
  in `travelStore.ts` does not select it); `itemCitiesOf` emits `onList: r.onList !== false`.
- `apps/web/app/api/v1/trips/[id]/city-list/route.ts` (new): PATCH only; `callerOf` first, malformed id 404, body by
  `TripCityOnListRequestSchema` (400), store result (404 / 200 `{ city }`).
- `apps/web/lib/giftSurfaceRegistry.ts`: one ROUTES entry, class `no-transaction-data`.
- `apps/web/components/TripItemsList.tsx`: `placesGroups` skips a city whose `onList === false`.
- `apps/web/components/TripPlacesEdit.tsx`: an eye / eye-off button first in each city line's controls
  (`data-city-list-toggle`, "Hide from list" / "Show on list", no `aria-pressed`, `min-h-11 min-w-11`, never
  `opacity-0`, `disabled:opacity-50` while pending); hidden line gets `data-city-hidden` and a `text-gray-400` label;
  optimistic hold by identity, button disabled while pending, failure drops the hold and shows the fixed sentence in
  `role="alert"` `data-city-list-error`, success clears it. The `controls` element became a function taking an optional
  first child so place lines render byte for byte as before. New optional prop `onCityList` (see deviations).
- `apps/web/components/TripItemHeader.tsx`: `listCity` sends `cityListBody` to the city-list route with `tripRequest` and,
  on success, folds the answered city into the held item (`adopt(withCityOnList)`).
- `apps/web/lib/travel/useTripSaves.ts`: new `adopt(apply)`: updates `server` and the save queue's base, then refreshes the
  route; no field state, no queue slot, so it never waits for or alters another save.
- `apps/web/lib/travel/inlineEdit.ts`: `cityUndo` adds `onList: false` to the returning entry only when the removed city
  was hidden; new pure `cityListBody` and `withCityOnList`. No other builder sends the key (so never a stale `true`).
- New tests: `packages/contracts/tripCityList.test.ts` (TRAM-C1 to C8, 70 tests), `apps/web/lib/travel/cityListUi.test.ts`
  (TRAM-U1 to U12, 66 tests), `apps/web/app/api/v1/trips/cityList.test.ts` (TRAM-I1 to I20, 73 tests).

Palette: `TripPlacesEdit.tsx` is gray-* throughout (its line controls are `text-gray-400 hover:text-gray-700`), so the eye
follows the file, not slate. The error line uses the skill's `text-red-500 text-sm`.

## Existing tests edited, with the reason

Fixture key only (the response city's `onList` is now REQUIRED, G1 A1); every edit adds `onList: true` to a city object and
nothing else:
- `apps/web/lib/places/territoryUi.test.ts` line 204; `apps/web/lib/places/travelCitiesUi.test.ts` lines 38, 39;
  `apps/web/lib/travel/inlineEdit.test.ts` lines 31, 32, 168; `apps/web/lib/travel/newPlacesUi.test.ts` line 69;
  `apps/web/lib/travel/placeDateUi.test.ts` lines 62, 63, 90, 91, 317, 351; `apps/web/lib/travel/placesLinesUi.test.ts`
  line 19; `apps/web/lib/travel/tripItemFormMarkup.test.ts` line 44 (all found by `tsc`).
- Untyped runtime contract fixtures (found by `npm test`): `packages/contracts/travelCities.test.ts` lines 368, 493, 494;
  `packages/contracts/placesTerritories.test.ts` lines 375, 376; `packages/contracts/tripPlaceDates.test.ts` (TR1U-C5: the
  `base` city and the `early` / `late` cities). For the entries that must still be refused (placesTerritories 376,
  travelCities 494) the key was added so they are refused for their own reason, not for the missing key.

Exact-key pins gaining `onList: true` on a response city (integration, #8): `apps/web/app/api/v1/trips/antarctica.test.ts`
lines 189, 192; `placeDates.test.ts` lines 175, 184; `territories.test.ts` lines 169, 225, 235; `travelCities.test.ts` lines
146, 155, 198.

One hash pin kept, with the new markup cut out first: `apps/web/lib/travel/placeDateUi.test.ts` TR1U-U1 ("equals the T6
hash"). R6 adds one eye button to each of the fixture's two city lines on purpose; the test now asserts exactly two
`data-city-list-toggle` buttons and removes them before hashing, so the SAME pinned `T6_SHA` proves the rest of the head is
unchanged (the pattern TR1ag and TR1ai2 used on this test). No assertion was deleted or weakened.

`newPlacesUi.test.ts` NP-W8 per-component pins (useEffect counts, no fetch) needed no change: the eye adds no effect and
`TripPlacesEdit.tsx` makes no request of its own.

## Acceptance commands (run 2027-01-01, `DATABASE_URL=postgresql://localhost/b8_tr1am_throwaway` for #7 to #9)

#3 (Block A) not re-run by the implementer: verified by the orchestrator at G1, as instructed.

### #1 `npx tsc --noEmit --incremental false -p apps/web`
```
EXIT 0
```
(no output; an earlier run failed on three excess-property literals in the new tripCityList.test.ts, fixed before this run)

### #2 `npm test`
```
 Test Files  221 passed (221)
      Tests  4625 passed (4625)
EXIT 0
```
Vitest 5's default reporter prints no per-file lines, so the same suite was run once more with the verbose reporter
(`npm test -- -- --reporter=verbose`) to show the two new files passed:
```
 Test Files  221 passed (221)
      Tests  4625 passed (4625)
EXIT 0
tripCityList.test.ts: 72 passed lines, 0 failed lines
cityListUi.test.ts: 66 passed lines, 0 failed lines
```

### #4 `npm test -w @b8/web -- ../../packages/contracts/tripCityList.test.ts`
```
 Test Files  1 passed (1)
      Tests  70 passed (70)
EXIT 0
```

### #5 `npm test -w @b8/web -- ../../packages/contracts/trips.test.ts ../../packages/contracts/travelCities.test.ts ../../packages/contracts/travel.test.ts`
```
 Test Files  3 passed (3)
      Tests  434 passed (434)
EXIT 0
```
`trips.test.ts` and `travel.test.ts` needed no edit; `travelCities.test.ts` edits are listed above.

### #6 `npm test -w @b8/web -- lib/travel/cityListUi.test.ts`
```
 Test Files  1 passed (1)
      Tests  66 passed (66)
EXIT 0
```

### #7 `dropdb --if-exists b8_tr1am_throwaway; createdb b8_tr1am_throwaway && npx node-pg-migrate up -m migrations >/dev/null && npm exec -w @b8/web -- vitest run --config vitest.integration.config.mts app/api/v1/trips/cityList.test.ts`
```
 Test Files  1 passed (1)
      Tests  73 passed (73)
EXIT 0
```

### #8 `npm exec -w @b8/web -- vitest run --config vitest.integration.config.mts app/api/v1/trips/`
```
 Test Files  13 passed (13)
      Tests  348 passed (348)
EXIT 0
```
The known cookie-scope failures (H-PL4-a, H-TR1ae-a) live in `app/api/v1/travel/travelPage.test.ts` and
`travelYear.test.ts`, outside this folder, so #8 itself is fully green. Run separately for the record:
`npm exec -w @b8/web -- vitest run --config vitest.integration.config.mts app/api/v1/travel/`:
```
⎯⎯⎯⎯⎯⎯ Failed Tests 54 ⎯⎯⎯⎯⎯⎯⎯
 Test Files  2 failed | 4 passed (6)
      Tests  54 failed | 83 passed (137)
EXIT 1
```
All 54 failures are in those two files (32 travelPage, 22 travelYear). Every failure reports the cookie-scope error
("`cookies` was called outside a request scope"; vitest groups several failures under one error block, and one case
asserts that same message is null), which is the H-TR1ae-a hold with its count of 54 exactly. The other four travel
files pass.

### #9 `npm exec -w @b8/web -- vitest run --config vitest.integration.config.mts proxy.test.ts`
```
 Test Files  1 passed (1)
      Tests  8 passed (8)
EXIT 0
```

### #10 (the ten UI files)
```
 Test Files  10 passed (10)
      Tests  237 passed (237)
EXIT 0
```

### #11
```
$ grep -c "city-list/route.ts" apps/web/lib/giftSurfaceRegistry.ts
1
$ git diff --name-only HEAD -- apps/web/scripts/gifts-surface-check.mjs
(end)
```

### #12
```
$ ls migrations | tail -1; git status --porcelain -- migrations; grep -c "on_list" db/schema.sql; grep -c "trip_places_on_list_city_only" db/schema.sql migrations/1795800000000_trip_city_on_list.sql
1795800000000_trip_city_on_list.sql
?? migrations/1795800000000_trip_city_on_list.sql
2
db/schema.sql:1
migrations/1795800000000_trip_city_on_list.sql:2
```

### #13 — NOT empty (spec conflict, see Deviations)
```
$ git diff --name-only HEAD -- (the #13 list)
apps/web/lib/places/territoryUi.test.ts
apps/web/lib/places/travelCitiesUi.test.ts
(end)
```

### #14 — prints 2, not 0 (spec conflict, see Deviations)
Run under bash (zsh aborts the whole grep on the unmatched `apps/web/lib/agent*` glob and `wc -l` then prints a vacuous 0):
```
$ bash -c 'grep -rlE "onList|on_list" <the #14 list> 2>/dev/null | wc -l'
       2
apps/web/lib/places/travelCitiesUi.test.ts
apps/web/lib/places/territoryUi.test.ts
```
No source file under the #14 list names the flag; the two hits are the fixture-key edits `tsc` requires.

### #15 `npm run lint` and `npm run build`
```
✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.

EXIT 0
```
(the five warnings are in `lib/domain/digest.ts`, `public/sw.js` and `scripts/seed-demo.mjs`, none touched)
```
✓ Compiled successfully in 8.5s
├ ƒ /api/v1/trips/[id]/city-list
EXIT 0
```

### #16 — first count is 25, not 0 (spec conflict, see Deviations); second is 0
```
$ grep -rnE "[$][0-9]" <the five files> | wc -l; grep -rnE "Date\.now|new Date\(" <the three test files> | wc -l
      25
       0
```
All 25 hits are node-pg positional parameters (`$1` to `$6`) in the SQL of `apps/web/app/api/v1/trips/cityList.test.ts`, as
in every other integration suite; no currency figure. The other four files count 0 (`cityListUi.test.ts` had one `'$1'` regex
replacement string, rewritten as a replacer function).

## Deviations and gaps (stated plainly)

1. **#13 and #14 are not clean, and cannot be while #1 passes.** The only hits are two TEST files under `apps/web/lib/places`
   (`travelCitiesUi.test.ts`, `territoryUi.test.ts`), each edited only to add `onList: true` to a typed `TripCity` fixture.
   G1's check list names both as fixtures `tsc` requires, so #1 (`tsc` exit 0) and #13/#14 (no diff, no mention under
   `lib/places`) contradict each other for test files. No source file under `lib/places`, `travelStore.ts`, `travel.ts`,
   `newPlaces.ts`, `travelMap.ts` or the fare files changed or names the flag. Needs an orchestrator amendment (for example,
   exclude `*.test.ts` from #13/#14, as the commands' own comment says they are about the map tips and pins).
2. **#16's first count is 25.** Every hit is a node-pg `$n` parameter in the integration suite's SQL. RT12's spec already
   excluded SQL placeholders from the same grep for the same reason. Not worked around (rewriting the SQL with string
   interpolation to dodge a grep would be worse code). Needs an amendment.
3. **`onCityList` is an optional prop** on `TripPlacesEdit` (default: a handler that answers "failed"). Made optional so the
   existing static-render tests (`newPlacesUi`, `placeDateUi`, `placeSearchUi`) need no new prop; the one real caller,
   `TripItemHeader`, always passes it.
4. **`useTripSaves.ts` gained `adopt`** (not named in the spec's file list) because the held item lives there; it is the
   "update the held item on success" step of R7. It also refreshes the route once, as every other save does.
5. **Known race, not fixed:** if a whole-list save to the same item is in flight and its transaction commits BEFORE the
   toggle, its answer (carrying the old flag) can land after `adopt` and the trip page shows the old icon until the refresh
   that `adopt` starts brings new props. The database is right either way (the replace keeps the stored flag when the key is
   absent, and no builder ever sends `true`).
6. **Not produced:** Block A (#3, orchestrator's at G1, as instructed); the headless probe (optional per the dispatch); the
   sample `GET /trips/<id>` and `GET /travel/map` bodies listed under "Evidence required" (their content is asserted by
   TRAM-I1, I16, I17 and I20 instead).
7. **Bundled city in the integration suite** is picked by position (the first bundled city under a US state), not named, so
   no real town is written in the test; the spec's "Zqville, Zqburg, Zqtown and catalog codes only" rule is otherwise kept.
