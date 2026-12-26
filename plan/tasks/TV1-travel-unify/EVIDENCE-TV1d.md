# TV1d — implementer evidence (apps/web pass, before G1b)

Sub-task TV1d of TV1-travel-unify, `apps/web` side, implemented against the UNTRIMMED contracts as amendment A1b orders.
HEAD `fc47d6d`. The frozen G1a files (`migrations/1794800000000_retire_old_places.sql`, `db/schema.sql`) and every file
under `packages/contracts/` are untouched by this pass (`git status` shows no change under `packages/contracts/`). The
contract-side checks (#5 Block X, #6 Block Y) therefore still show the old exports; their output below is the input for
the guardian at G1b. Every command was run by the implementer under `bash` from the repository root, and its output is
pasted verbatim. After G1b the implementer re-runs every command.

No visible change was made: no page, copy, redirect, URL or sidebar entry changed. The component edits are the removal
of the plans path of `PlacesMap` (the facts path renders the same markup: the PL2-UI2 hashes are unchanged and the gift
script's pin check passes), the removal of `PlacesBucketTabs` (rendered by nothing since TV1b), and comment changes.
Palette: no class was added or changed anywhere, so no slate/uiux conflict arose.

## FINAL RERUN on the final tree (after G1b and amendment A2) — this section supersedes the results below

Every acceptance command was re-run by the implementer after the guardian trimmed `packages/contracts` (G1b; CONTRACT.md
"## TV1d" lists the exports before and after) and after `PlaceVisitSchema` was un-exported (the `PlaceVisit` type
stays). A2 applies: #2 filters out contract test files, and #21's first grep excludes `fixtures/`. The dataless check
gave `0` and the scratch databases `b8_tv1d_*` were absent (`0`) before block C. Every command was run under `bash`.
The sections after this one record the earlier, pre-G1b run and the reasoning, and are kept unchanged as history.

One change on the final tree: `apps/web/lib/places/placesMap.test.ts` imported `pinInitial` and `placeYearProblem`,
which G1b removed, so the web tsc failed at line 20. Removed, each with its reason (also stated in the file's header):
- **PL1-U5** (the initial is the first code point, upper-cased, never half a surrogate pair; five assertions on
  `pinInitial`): the function is gone. Since PL1b the pins are colour-only, and `pinInitial` had no reader but this test.
- **PL1-U7** (the year ceiling is the injected current year, the floor 1900; seven assertions on `placeYearProblem`):
  the function is gone. It served only the visit routes, which were removed with the old place model.
- The `describe` title changed from "initials, palette and year (PL1-U5 to U7)" to "palette (PL1-U6; U5 and U7 removed
  in TV1d)". PL1-U6 is unchanged.

| # | Literal result |
|---|---|
| 1 | `exit=0` |
| 2 | `0` (A2 filter) |
| 3 | `exit=0`, `✖ 3 problems (0 errors, 3 warnings)`. All three are in `packages/contracts/places.ts` (guardian's G1b): `PlaceMemberSchema` (167), `PlaceVisitSchema` (176) and `PlaceMemberPatchResponseSchema` (191) "is assigned a value but only used as a type". |
| 4 | `Test Files 21 passed (21)`, `Tests 742 passed (742)`, `exit=0`; then `grep-exit=1` |
| 5 | `scan-done` only |
| 6 | `grep-exit=1`, `grep-exit=1` (nothing printed) |
| 7 | `grep-exit=1` (nothing printed) |
| 8 | `gone-check-done` |
| 9 | `kept-check-done` |
| 10 | as written `6`, `7`, `6`, `5`; A1a form `0`, `0` |
| 11 | `up1=0`, `down1=0`, `seed=0`, `backup=0`, `place_visits=4`, `place_plans=3`, `place_plan_members=4`, `trip_conversion_origins=2`, `trip_fare_watch_origins=2`, `up2=0`, `keep-diff=0`, `0`, `0`, `0`, `1\|1\|1`, `13`, `1` (and the `dropdb` NOTICE on stderr) |
| 12 | `ref-up=0`, `dn-up=0`, `dn-down=0`, `struct-diff=0`, `5` |
| 13 | `down2=0`, `0`, `restore=0`, `restore-same=0`, `t`, `up3=0` |
| 14 | `exit=0`; `1794800000000_retire_old_places` in the applied list |
| 15 | `Test Files 73 passed (73)`, `Tests 801 passed (801)`, `exit=0` |
| 16 | `Test Files 2 passed (2)`, `Tests 28 passed (28)`, `exit=0` |
| 17 | `Test Files 181 passed (181)`, `Tests 2506 passed (2506)`, `exit=0`. Against N0=182 / M0=2675: one unit file removed (`lib/places/placePlansFree.test.ts`). Tests: 20 removed and 1 added in this pass (itemised under the old #17 below), 2 removed in `placesMap.test.ts` (PL1-U5, U7), and 148 removed by the guardian's contract-test trim (890 to 742; CONTRACT.md lists them). 2675 - 20 + 1 - 2 - 148 = 2506. No flake appeared. |
| 18 | `exit=0`, `0`, `1` |
| 19 | `exit=0`, `OK H1-H28` |
| 20 | `exit=0`, `100`, `0`, `1` (R0 = 106) |
| 21 | `grep-exit=1` (nothing printed); then `0`, `1`, `1` |
| 22 | `5`, `0` |
| 23 (Block S) | `grep-exit=1` |
| 24 | `grep-exit=1` |
| 25 | `grep-exit=1` |

Final checksum files from block C and block E. Both diffs are empty:
```
== tv1d-old-before
place_visits|3|895d531c3aaf3a8a91b5a099ab4b5af0
place_plans|2|858e676f0597492508a219c6ffcb2e3b
place_plan_members|3|9ac36aa33149f2f9ededc440f3405c40
trip_conversion_origins|1|e3e1bd59b47e9fe0317101ad649ea65f
trip_fare_watch_origins|1|c1627e7a1e1fbc7ddf2fb6f37dcd87dd
== tv1d-old-after
place_visits|3|895d531c3aaf3a8a91b5a099ab4b5af0
place_plans|2|858e676f0597492508a219c6ffcb2e3b
place_plan_members|3|9ac36aa33149f2f9ededc440f3405c40
trip_conversion_origins|1|e3e1bd59b47e9fe0317101ad649ea65f
trip_fare_watch_origins|1|c1627e7a1e1fbc7ddf2fb6f37dcd87dd
== tv1d-keep-before
trips|1|61da7eeb471828478f76eeb0df069348
trip_places|1|8e1cb1c326aa2510dd435665c1eafa29
trip_members|1|3e665f0099099b78769c90634a40cded
trip_lines|1|1b441c6587593060a97deee838523bf5
trip_charges|0|empty
trip_dismissals|0|empty
trip_fare_watches|1|d7d9b287694b36e1b779ff6db401269b
fare_checks|1|3a7f81bc07dc50dbe900c22ef0082544
fare_deals|1|2c734410d0b1a7f4a7964bd29d9c8741
fare_deal_notices|1|02b540048f9884579ffb13f64a58324a
fare_settings|0|empty
fare_search_usage|0|empty
household_members|2|6ba74a9ba1d548c167bf6e1a07e16ab0
== tv1d-keep-after
trips|1|61da7eeb471828478f76eeb0df069348
trip_places|1|8e1cb1c326aa2510dd435665c1eafa29
trip_members|1|3e665f0099099b78769c90634a40cded
trip_lines|1|1b441c6587593060a97deee838523bf5
trip_charges|0|empty
trip_dismissals|0|empty
trip_fare_watches|1|d7d9b287694b36e1b779ff6db401269b
fare_checks|1|3a7f81bc07dc50dbe900c22ef0082544
fare_deals|1|2c734410d0b1a7f4a7964bd29d9c8741
fare_deal_notices|1|02b540048f9884579ffb13f64a58324a
fare_settings|0|empty
fare_search_usage|0|empty
household_members|2|6ba74a9ba1d548c167bf6e1a07e16ab0
```

The scratch databases were dropped again after the run.

## Results at a glance (pre-G1b run, superseded above)

| # | Result | Expected | Status |
|---|---|---|---|
| 1 | `exit=0` | `exit=0` | pass |
| 2 | `32` | `0` | FAIL, independent of this pass (Deviation 2) |
| 3 | `exit=0` | `exit=0` | pass |
| 4 | `exit=0` (21 files, 890 tests), then `grep-exit=1` | same | pass |
| 5 | 69 `DEAD:` lines, then `scan-done` | only `scan-done` | open until G1b (A1b); list below |
| 6 | first grep: hits in `packages/contracts/` only, `grep-exit=0`; second grep: `grep-exit=1` | nothing, 1, nothing, 1 | apps/ clean; contracts part is G1b |
| 7 | `grep-exit=1` | nothing, `grep-exit=1` | pass |
| 8 | `gone-check-done` | same | pass |
| 9 | `kept-check-done` | same | pass |
| 10 | as written `6 7 6 5`; A1a form `0 0` | A1a: `6`, `7`, `0`, `0` | pass under A1a |
| 11 | the 16 lines (plus one `dropdb` NOTICE on stderr) | the 16 lines | pass |
| 12 | `ref-up=0 dn-up=0 dn-down=0 struct-diff=0`, `5` | same | pass |
| 13 | `down2=0`, `0`, `restore=0`, `restore-same=0`, `t`, `up3=0` | same | pass |
| 14 | `exit=0`, `1794800000000_retire_old_places` applied | same | pass |
| 15 | 73 files, 801 tests, `exit=0` | `exit=0` | pass |
| 16 | 2 files, 28 tests, `exit=0` | `exit=0`, at least 24 | pass |
| 17 | 181 files, 2656 tests, `exit=0` | `exit=0` | pass (N0=182, M0=2675; difference explained under #17) |
| 18 | `exit=0`, `0`, `1` | same | pass |
| 19 | `exit=0`, `OK H1-H28` | T8's `OK H1-H28` | pass |
| 20 | `exit=0`, `100`, `0`, `1` | R0 minus 6 = 100, `0`, `1` | pass |
| 21 | first grep: only the three new TV1d fixtures match, `grep-exit=0`; then `0`, `1`, `1` | nothing, `grep-exit=1`; `0`, `1`, `1` | FAIL by spec contradiction (Deviation 1) |
| 22 | `5`, `0` | `5`, `0` | pass |
| 23 | `grep-exit=1` | same | pass |
| 24 | `grep-exit=1` | same | pass |
| 25 | `grep-exit=1` | same | pass |

## Deviations and points needing a ruling

1. **#21 contradicts T10.** T10 and blocks C and E require `tv1d-seed.sql` and `tv1d-checksums.sql`, which must name the
   old tables (they seed, back up and checksum them). #21's first grep includes `*.sql` under `apps/`, excludes only test
   files and comment lines, and so matches those fixture lines; it cannot print nothing while T10 holds. Every match is
   in `apps/web/lib/travel/fixtures/tv1d-*.sql`; no `.ts`, `.tsx` or `.mjs` line under `apps/` or `packages/` names an
   old table outside a comment. Proposed amendment: add `--exclude-dir=fixtures` (or `| grep -v '/fixtures/tv1d-'`) to
   the first grep of #21, as #25 already does for the same files. I did not disguise the table names to pass the grep.
2. **#2 is 32, not 0, on an unchanged contracts package.** No file under `packages/contracts/` differs from HEAD. All
   32 errors are Node-type resolution errors in six contract test files (`TS2591 Cannot find name 'node:fs'`, `TS2304
   Cannot find name 'URL'`, `TS2339 Property 'url' does not exist on type 'ImportMeta'`, then `TS18046`). Breakdown:
   `10 fares.test.ts`, `4 index.test.ts`, `5 loyalty.test.ts`, `4 placePlansFree.test.ts`, `4 placePlansTrip.test.ts`,
   `5 travel.test.ts`. TV1c's G1 recorded `contracts tsc 0`, so something in the environment changed since; the
   workspace `node_modules/@types/` holds iCloud conflict copies (`node 2`, `chai 2`, …), which may be the cause
   (UNCONFIRMED, not investigated further because it is outside this task's surface). It needs the orchestrator's look
   before G1b, since #2 is the guardian's own check.
3. **#10 as written** gives `6 7 6 5`; amendment A1a replaces the two hygiene counts with the Up-only form, which gives
   `0`, `0`.
4. **`PlacesMap`'s `facts` stays optional, defaulting to none** (the spec says "the facts path becomes the only path").
   It is the only path: the `plans` prop, `hollowPins` and `pinTips` are gone and hollow pins and tooltips come only from
   `facts`. Left out, `facts` is an empty list, which draws the filled pins of `visits` alone; the retained PL1 map and
   fill tests (and the PL2-UI2 byte-identical hashes) render the map that way, so making the prop required would have
   meant editing every one of those renders. `/travel` always passes it.
5. **Two older test scanners learned the `FIELD` constant** (`lib/tripsUi.test.ts` T1A-UI3, `lib/tripBudgetUi.test.ts`
   T1C-UI5). Their scanned lists named the deleted trip form, Add control and head; I replaced those three with their
   live successors (`TripItemForm`, `TripItemAddControl`, `TripItemHeader`) so the 16 px, money-math and field-count
   checks keep covering a live form with a Budget field. The successors style fields through `className={FIELD}`, which
   the old scanners could not read, so they now resolve `FIELD` exactly as `placePlansUi.test.ts` already did, with a
   new non-vacuity line in T1A-UI3 (`const FIELD = 'text-sm'` is still caught).
6. **Files edited outside the listed inventory, all inside Block S's surface:** `app/api/v1/fares/fareRun.test.ts`
   (TV1c-J9 named the deleted conversion suite in a file list; removed from the list), `app/api/v1/travel/travelMap.test.ts`
   and `app/api/v1/trips/travelTestKit.ts` (header comments named the deleted conversion suite and old tables),
   `components/PlacePlanPlace.tsx` (its header comment named the deleted `PlacePlanForm`, a Block Y name),
   `components/TripItemHeader.tsx` (comment named `TripHeader`), `lib/travel/travelMap.ts` (comment named `hollowPins`).
   `placesResponses.ts` also lost `kindFrom`, whose only caller was the removed visit route.
7. **Test palette keys read through the schema.** Block X lists `PIN_PALETTE_KEYS` as dead (its only non-test reader is
   `PinColorSchema` in its own file), so the guardian may un-export it. The two new suites read the same list as
   `PinColorSchema.options` so they survive either way; PL1-I9's assertion is otherwise verbatim.
8. **Integration counts.** TV1c's G2 recorded 75 files / 840 tests plus 31 conversion tests skipped. Six integration
   files were deleted (`places.test.ts`, `plans.test.ts`, `plansFree.test.ts`, `plansTrip.test.ts`,
   `travelConversion.test.ts`, `tripFareConversion.test.ts`) and two added (`members.test.ts`, `travelRetire.test.ts`);
   the throwaway run is 73 files / 801 tests. I did not reconcile the earlier 75 against this arithmetic (the earlier
   figure may count the conversion files differently); the orchestrator's G2 rerun is the authority.

## Deleted files

Importer search for a module, run after the deletion (an empty result means no file imports it):
`grep -rlE "from ['\"][^'\"]*/<Name>['\"]" apps packages --include=*.ts --include=*.tsx --include=*.mjs --exclude-dir=node_modules --exclude-dir=.next | grep -vE '\.test\.tsx?$'`.
Before deleting, the same search at `fc47d6d` showed that each component's only importers were other files on this list
(`PlacePlanForm` ← `TripPlaces`, `PlacePlans`, `PlacePlanRow`; `PlacePlanRow` ← `PlacePlans`; `PlacesVisitCell` ←
`PlacesList`; `TripForm` ← `TripAddControl`, `TripHeader`), that `PlacePlans`, `PlacesList`, `TripPlaces`, `TripHeader`
and `TripAddControl` had no importer at all, and that `placePlansStore` was imported only by the four plan routes.

| File | Importer search (after) | Reason |
|---|---|---|
| `app/api/v1/places/route.ts` | no non-test file names `api/v1/places/route` or imports it: empty | Q4, old GET |
| `app/api/v1/places/visits/[memberId]/[kind]/[code]/route.ts` | `places/visits`: empty | Q4 |
| `app/api/v1/places/plans/route.ts` | `places/plans`: empty | Q4 |
| `app/api/v1/places/plans/[id]/route.ts` | `places/plans`: empty | Q4 |
| `app/api/v1/places/plans/[id]/visited/route.ts` | `places/plans`: empty | Q4 |
| `app/api/v1/places/plans/[id]/trip/route.ts` | `places/plans`: empty | Q4 |
| `lib/placePlansStore.ts` | `placePlansStore`: empty | Q5 store |
| `components/PlacePlans.tsx` | `PlacePlans`: empty | Q5 |
| `components/PlacePlanForm.tsx` | `PlacePlanForm`: empty | Q5 |
| `components/PlacePlanRow.tsx` | `PlacePlanRow`: empty | Q5 |
| `components/PlacesList.tsx` | `PlacesList`: empty | Q5 |
| `components/PlacesVisitCell.tsx` | `PlacesVisitCell`: empty | Q5 |
| `components/TripPlaces.tsx` | `TripPlaces`: empty | Q5 |
| `components/TripHeader.tsx` | `TripHeader`: empty | Q5 |
| `components/TripAddControl.tsx` | `TripAddControl`: empty | Q5 |
| `components/TripForm.tsx` | `TripForm`: empty | Q5 |
| `app/api/v1/places/places.test.ts` | test | tested the removed routes; the PATCH, colour and trigger cases moved to `members/members.test.ts` |
| `app/api/v1/places/plans/plans.test.ts`, `plansFree.test.ts`, `plansTrip.test.ts` | test | every case drives a removed plan route or store function or reads an old table |
| `lib/places/placePlansFree.test.ts` | test | every case feeds the removed `hollowPins`/`plansForWho`; its layout half repeats the kept PL2-U3 and the travel typed-place case |
| `app/api/v1/trips/travelConversion.test.ts`, `tripFareConversion.test.ts` | test | need the TV1a/TV1c conversion database state, which no longer exists (Q5) |
| `lib/travel/fixtures/tv1a-checksums.sql`, `tv1a-seed.sql`, `tv1c-checksums-after.sql`, `tv1c-checksums-before.sql`, `tv1c-seed.sql` | fixtures | the same reason (Q5, T10) |

Exports removed from kept files (each verified by `grep -rnE` over `apps/` for the name, empty outside tests before
removal): `PlacesBucketTabs` (`PlacesTabs.tsx`), `visitPath` (`lib/places/client.ts`), `plansForWho`, `groupPlans`,
`hollowPins` (`lib/places/planPins.ts`, which now imports nothing from `@b8/contracts/placePlans`, so `planIsPast` and
`PlacePlan` have no reader there: the planPins trap of CONTRACT.md is resolved), `pinTips` (`lib/places/pinTips.ts`,
types only now), `loadPlaces`, `countsOf`, `currentYear`, `putVisit`, `deleteVisit` and their private helpers
(`lib/placesStore.ts`; `budget/settings/route.ts` has its own local `currentYear` and never imported this one),
`kindFrom` (`placesResponses.ts`). Registry: the six route rows removed from `lib/giftSurfaceRegistry.ts`; the members
row kept.

## Removed and moved assertions, with reasons

Moved to `app/api/v1/places/members/members.test.ts`, ids kept:
- **PL1-I8** verbatim except: the read-back through the removed `GET /api/v1/places` becomes a read of the stored
  `pin_color` (the same fact); the `place_visits` snapshot lines are removed (table dropped) and the visit seeded only for
  that snapshot is removed.
- **PL1-I9** verbatim (the palette key list read as `PinColorSchema.options`, Deviation 7).
- **PL1-I10**: the unknown-colour CHECK line kept; the five `place_visits` CHECK lines and the row count are removed
  (table dropped); a line asserting the colour is unchanged after the refusal is added.
- **PL1-I6** (PATCH part): the PATCH 404 kept; its byte comparison with the removed visit routes' 404 becomes a
  comparison with the one fixed body those routes shared; malformed ids `abc 0 -1 01 1.5` asserted on the PATCH route.
- **PL1-I12** (PATCH part): 401 with no credential, 403 `INSUFFICIENT_SCOPE` for a read token, the peer may write a
  member with no login. The GET, PUT and DELETE parts are removed with their routes.
- **PL1-I13** (PATCH part): the five-table no-side-effect check after every case and in a dedicated case.
- Removed with their routes or table: PL1-I1, I2, I3, I4, I5, I7, I11, I14's loader comparison. PL1-I14's
  `resolvePlacesParams` lines are covered by `lib/placesUi.test.ts` PL1-UI2 (kept), which asserts the same defaults and
  the same bad values.

`app/api/v1/trips/travelItems.test.ts`: TV1-I12's four cases removed (old routes, `placePlansStore`, old tables); the
`place_plans` cleanup, the old-model snapshot and the three old route imports removed.
`app/api/v1/trips/tripFareWatch.test.ts`: in "a replace is an upsert", the two `trip_fare_watch_origins` lines removed
(table dropped); the `created_at` upsert assertion kept; TV1d-R6 asserts that a re-PUT keeps checks and deals.
`app/api/v1/travel/travelPage.test.ts`: the `DELETE FROM place_plans` cleanup line removed.
`app/api/v1/fares/fareRun.test.ts` TV1c-J9: the deleted conversion file removed from its no-live-URL file list.

Unit tests:
- `lib/places/placePlans.test.ts`: PL2-U1, U2 removed (they test `hollowPins`, `plansForWho`, `groupPlans`; the facts
  rule is asserted on `travelHollowPins` in `lib/travel/travelPage.test.ts`). PL2-U3, U4 kept, their hollow pins
  written as the literal rows the removed function returned for those inputs; the line `hollowPins([], …) = []` removed.
- `lib/places/pinTips.test.ts`: the three cases kept by name and fed the equivalent travel facts through
  `travelPinTips`; removed: the plan-only wording (several planned dates joined, a typed place name in brackets), which
  has no fact equivalent. The second case's title is now "says the planned date of a hollow pin".
- `lib/placesUi.test.ts`: PL1-UI5 removed (only the removed visit cell); UI3 component floor 5 to 4 and field count 4
  to 1; UI4 filter list from the search to none; UI6 lost the `PlacesList` render and the bucket-tab lines.
- `lib/placesFillUi.test.ts`: PL1a-W6 field count 4 to 1; PL1a-W7 lost the bucket-tab lines (switch lines kept).
- `lib/placePlansUi.test.ts`: UI1 lost the plan-route source pin, its map render uses facts; UI2 hashes unchanged, its
  hollow-pin renders use facts; UI3 over `PlacePlanPlace` only (fields 9 to 3); UI4 lost the `PlacePlanRow` lines; UI5
  removed; UI6 uses facts; UI7 lost `lib/placePlansStore.ts`; UI8 keeps only the page clock rule (the form lines and the
  untouched-TripForm guard went with those files). The loader mocks of the deleted stores removed.
- `lib/placePlansFreeUi.test.ts`: UI1 fields 9 to 3; UI4 lost the plan-form lines and renders; UI2, UI3, UI6 removed.
- `lib/placePlansTripUi.test.ts`: UI1 lost the counts of the removed form and section; UI2 to UI5 removed; UI6 kept.
- `lib/fareWatchUi.test.ts` FW1-UI2d: the `PlacePlans` render and the two plan-component source scans become "the two
  files do not exist"; the item-block assertions are unchanged.
- `lib/travel/tripFareUi.test.ts` TV1c-U9: "PlacePlanRow and PlacePlans no longer import the fare block" becomes "they
  do not exist"; the page guard regex is kept.
- `lib/travel/travelPageUi.test.ts`: TB-S8's page guard kept, plus a new case that the ten old files do not exist;
  TB-S7 lost the `TripAddControl` line; the old-header lines of the `/travel?tab=` case now read `TripItemHeader`.
- `lib/travel/travelUndatedUi.test.ts`: the header cases render `TripItemHeader`; the form case renders `TripItemForm`
  for the undated item; removed: the two source pins on the old head's edit mapping (`precision: trip.precision ??
  'month'…` and `keepUndated`), whose rule for the live form is `editItemBody`'s, tested in `travelPage.test.ts`.
- `lib/tripsUi.test.ts`: scanned list uses the live successors; T1A-UI6 reads `TripItemHeader` (button text "Delete
  item" for "Delete trip"); UI3's scanner resolves `FIELD` (Deviation 5).
- `lib/tripBudgetUi.test.ts`: T1C-UI1 removed (only the removed form and callers; the live form's blank-budget rule is
  `createItemBody`/`editItemBody`'s in `travelPage.test.ts`); T1C-UI5 scans the live form and head (Deviation 5).

## New tests and fixtures

- `app/api/v1/travel/travelRetire.test.ts`: TV1d-R1 to R9, 22 cases (list under #16).
- `app/api/v1/places/members/members.test.ts`: PL1-I8, I9, I10, I6, I12, I13, 6 cases.
- `lib/travel/fixtures/tv1d-seed.sql` (ZQTV names, round fabricated values, one transaction, rows found by name),
  `tv1d-checksums.sql` (one `table|rows|md5` line per old table), `tv1d-keep-checksums.sql` (the same per retained
  table, all thirteen of block C's list).

## Command output, verbatim

### #1
```
$ npx tsc --noEmit --incremental false -p apps/web; echo "exit=$?"
exit=0
```

### #2
```
$ (cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 | grep "error TS" | grep -v " 2\.ts" | wc -l | tr -d ' ')
32
```

### #3
```
$ npx eslint $(git ls-files -m -o --exclude-standard | grep -E '\.(ts|tsx|mjs)$'); echo "exit=$?"
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0
```
The first run reported one warning, `'PlaceMember' is defined but never used` in `lib/fareWatchUi.test.ts`; the import
was removed and the rerun above reports no problem.

### #4
```
$ (cd apps/web && npx vitest run ../../packages/contracts); echo "exit=$?"
 Test Files  21 passed (21)
      Tests  890 passed (890)
exit=0
$ git diff HEAD -U0 -- packages/contracts/trips.test.ts packages/contracts/travel.test.ts packages/contracts/fares.test.ts | grep -E '^-[^-]' | grep -vE '^-\s*(import |\} from|[A-Za-z0-9_, ]+,?$)'; echo "grep-exit=$?"
grep-exit=1
```

### #5 Block X (the guardian's G1b input)
```
DEAD: packages/contracts/placePlans.ts PLACE_PLAN_PRECISIONS
DEAD: packages/contracts/placePlans.ts PlacePlanPrecisionSchema
DEAD: packages/contracts/placePlans.ts PlacePlanPrecision
DEAD: packages/contracts/placePlans.ts PLACE_PLAN_MAX_MEMBERS
DEAD: packages/contracts/placePlans.ts ParsedPlanDate
DEAD: packages/contracts/placePlans.ts planDateProblem
DEAD: packages/contracts/placePlans.ts planIsPast
DEAD: packages/contracts/placePlans.ts planStart
DEAD: packages/contracts/placePlans.ts planYear
DEAD: packages/contracts/placePlans.ts planNameKey
DEAD: packages/contracts/placePlans.ts comparePlans
DEAD: packages/contracts/placePlans.ts yearForMarkedVisit
DEAD: packages/contracts/placePlans.ts PLAN_TRIP_OPTIONS_CAP
DEAD: packages/contracts/placePlans.ts DaySpan
DEAD: packages/contracts/placePlans.ts planSpan
DEAD: packages/contracts/placePlans.ts TripPeriodPrecision
DEAD: packages/contracts/placePlans.ts spansOverlap
DEAD: packages/contracts/placePlans.ts spanDistance
DEAD: packages/contracts/placePlans.ts PlanTripOption
DEAD: packages/contracts/placePlans.ts orderTripOptions
DEAD: packages/contracts/placePlans.ts orderPlansForTrip
DEAD: packages/contracts/placePlans.ts PlanIdSchema
DEAD: packages/contracts/placePlans.ts PlanDateSchema
DEAD: packages/contracts/placePlans.ts PlanDate
DEAD: packages/contracts/placePlans.ts PlanMemberIdsSchema
DEAD: packages/contracts/placePlans.ts PlanMemberIds
DEAD: packages/contracts/placePlans.ts PlanTripRefSchema
DEAD: packages/contracts/placePlans.ts PlanTripRef
DEAD: packages/contracts/placePlans.ts PlanTripWriteRequestSchema
DEAD: packages/contracts/placePlans.ts PlanTripWriteRequest
DEAD: packages/contracts/placePlans.ts PlanWriteRequestSchema
DEAD: packages/contracts/placePlans.ts PlanWriteRequest
DEAD: packages/contracts/placePlans.ts PlanSchema
DEAD: packages/contracts/placePlans.ts PlacePlan
DEAD: packages/contracts/placePlans.ts PlansResponseSchema
DEAD: packages/contracts/placePlans.ts PlansResponse
DEAD: packages/contracts/placePlans.ts PlanCreateResponseSchema
DEAD: packages/contracts/placePlans.ts PlanCreateResponse
DEAD: packages/contracts/placePlans.ts PlanDeleteResponseSchema
DEAD: packages/contracts/placePlans.ts PlanDeleteResponse
DEAD: packages/contracts/placePlans.ts PlanVisitedResponseSchema
DEAD: packages/contracts/placePlans.ts PlanVisitedResponse
DEAD: packages/contracts/placePlans.ts PlanTripOptionSchema
DEAD: packages/contracts/placePlans.ts TripPlacesSchema
DEAD: packages/contracts/placePlans.ts TripPlaces
DEAD: packages/contracts/places.ts PLACE_YEAR_MIN
DEAD: packages/contracts/places.ts PLACE_YEAR_MAX
DEAD: packages/contracts/places.ts PIN_PALETTE_KEYS
DEAD: packages/contracts/places.ts PinPaletteEntry
DEAD: packages/contracts/places.ts PlaceEntryByKind
DEAD: packages/contracts/places.ts placeCodeShapeOk
DEAD: packages/contracts/places.ts placeYearProblem
DEAD: packages/contracts/places.ts pinInitial
DEAD: packages/contracts/places.ts PlaceCodeSchema
DEAD: packages/contracts/places.ts PlaceCodeShapeSchema
DEAD: packages/contracts/places.ts PlaceKindCodeSchema
DEAD: packages/contracts/places.ts PlaceKindCode
DEAD: packages/contracts/places.ts PlaceVisitPutRequestSchema
DEAD: packages/contracts/places.ts PlaceVisitPutRequest
DEAD: packages/contracts/places.ts PlaceMemberPatchRequest
DEAD: packages/contracts/places.ts PlaceCounts
DEAD: packages/contracts/places.ts PlaceMemberSchema
DEAD: packages/contracts/places.ts PlacesResponseSchema
DEAD: packages/contracts/places.ts PlacesResponse
DEAD: packages/contracts/places.ts PlaceVisitPutResponseSchema
DEAD: packages/contracts/places.ts PlaceVisitPutResponse
DEAD: packages/contracts/places.ts PlaceVisitDeleteResponseSchema
DEAD: packages/contracts/places.ts PlaceVisitDeleteResponse
DEAD: packages/contracts/places.ts PlaceMemberPatchResponseSchema
scan-done
```

### #6 Block Y
```
packages/contracts/placePlans.ts:7://   GET    /places/plans                 —                       → PlansResponseSchema        { today, plans }
packages/contracts/placePlans.ts:8://   POST   /places/plans                 PlanWriteRequestSchema  → PlanCreateResponseSchema   { plan }    (201)
packages/contracts/placePlans.ts:9://   PUT    /places/plans/[id]            PlanWriteRequestSchema  → PlanCreateResponseSchema   { plan }    (200; absent id 404)
packages/contracts/placePlans.ts:10://   DELETE /places/plans/[id]            —                       → PlanDeleteResponseSchema   { removed } (absent id 200, removed false)
packages/contracts/placePlans.ts:11://   POST   /places/plans/[id]/visited    (no body)               → PlanVisitedResponseSchema  { marked, visits }
packages/contracts/placePlans.ts:12://   PUT    /places/plans/[id]/trip       PlanTripWriteRequestSchema → PlanCreateResponseSchema { plan }   (200; PL2b)
packages/contracts/placePlans.ts:16:// value, not a path). A path id is validated by `PlanIdSchema`, which is PL1's `PlaceIdSchema`.
packages/contracts/placePlans.ts:35:// ORDER. `plans` are ordered by `comparePlans` (the plan's first day ascending, then a day plan before
packages/contracts/placePlans.ts:37:// Unicode code point order), then id), and `memberIds` inside a plan are ascending. The store's ORDER BY must agree with `comparePlans`; no order depends on
packages/contracts/placePlans.ts:41:// `yearForMarkedVisit`: an existing non-null year is KEPT (even when later than the plan's), otherwise
packages/contracts/placePlans.ts:280:export function planPlaceLabel(plan: Pick<PlacePlan, 'kind' | 'code' | 'name'>): string | null {
packages/contracts/placePlans.ts:286:type PlanOrderKey = Pick<PlacePlan, 'id' | 'kind' | 'code' | 'date' | 'name'>;
packages/contracts/placePlans.ts:311:export function comparePlans(a: PlanOrderKey, b: PlanOrderKey): number {
packages/contracts/placePlans.ts:336:export function yearForMarkedVisit(existingYear: number | null | undefined, planDate: string): number {
packages/contracts/placePlans.ts:347:export const PLAN_TRIP_OPTIONS_CAP = 200;
packages/contracts/placePlans.ts:458:export function orderTripOptions<T extends PlanTripOption>(options: readonly T[], planDate: string | null): T[] {
packages/contracts/placePlans.ts:484: * The order of the Add picker on a trip page: plans whose span OVERLAPS the trip's span first, in `comparePlans`
packages/contracts/placePlans.ts:485: * order; then the others by distance ascending, then `comparePlans` order. A new array; the input is not changed.
packages/contracts/placePlans.ts:488:export function orderPlansForTrip<T extends PlanOrderKey>(plans: readonly T[], trip: DaySpan): T[] {
packages/contracts/placePlans.ts:491:    if (a.distance === null && b.distance === null) return comparePlans(a.plan, b.plan);
packages/contracts/placePlans.ts:495:    return comparePlans(a.plan, b.plan);
packages/contracts/placePlans.ts:503:export const PlanIdSchema = PlaceIdSchema;
packages/contracts/placePlans.ts:533:export const PlanTripWriteRequestSchema = z.strictObject({
packages/contracts/placePlans.ts:536:export type PlanTripWriteRequest = z.infer<typeof PlanTripWriteRequestSchema>;
packages/contracts/placePlans.ts:554:export const PlanWriteRequestSchema = z
packages/contracts/placePlans.ts:572:export type PlanWriteRequest = z.infer<typeof PlanWriteRequestSchema>;
packages/contracts/placePlans.ts:582:export const PlanSchema = z
packages/contracts/placePlans.ts:618:export type PlacePlan = z.infer<typeof PlanSchema>;
packages/contracts/placePlans.ts:623:/** `GET /places/plans`: `plans` in `comparePlans` order. */
packages/contracts/placePlans.ts:624:export const PlansResponseSchema = z.strictObject({
packages/contracts/placePlans.ts:626:  plans: z.array(PlanSchema),
packages/contracts/placePlans.ts:628:export type PlansResponse = z.infer<typeof PlansResponseSchema>;
packages/contracts/placePlans.ts:631:export const PlanCreateResponseSchema = z.strictObject({ plan: PlanSchema });
packages/contracts/placePlans.ts:632:export type PlanCreateResponse = z.infer<typeof PlanCreateResponseSchema>;
packages/contracts/placePlans.ts:635:export const PlanDeleteResponseSchema = z.strictObject({ removed: z.boolean() });
packages/contracts/placePlans.ts:636:export type PlanDeleteResponse = z.infer<typeof PlanDeleteResponseSchema>;
packages/contracts/placePlans.ts:642:export const PlanVisitedResponseSchema = z
packages/contracts/placePlans.ts:652:export type PlanVisitedResponse = z.infer<typeof PlanVisitedResponseSchema>;
packages/contracts/placePlans.ts:663:export const PlanTripOptionSchema = z.strictObject({
packages/contracts/placePlans.ts:673: * trip (catalog-valid, past plans included) in `comparePlans` order; `available` are the unlinked, not-past,
packages/contracts/placePlans.ts:674: * catalog-valid plans in `orderPlansForTrip` order. Linked plans carry no `trip` key requirement: they may
packages/contracts/placePlans.ts:677:export const TripPlacesSchema = z.strictObject({
packages/contracts/placePlans.ts:679:  linked: z.array(PlanSchema),
packages/contracts/placePlans.ts:680:  available: z.array(PlanSchema),
packages/contracts/placePlans.ts:682:export type TripPlaces = z.infer<typeof TripPlacesSchema>;
packages/contracts/places.ts:6://   GET    /places                                       —                          → PlacesResponseSchema
packages/contracts/places.ts:7://   PUT    /places/visits/[memberId]/[kind]/[code]       PlaceVisitPutRequestSchema → PlaceVisitPutResponseSchema
packages/contracts/places.ts:8://   DELETE /places/visits/[memberId]/[kind]/[code]       —                          → PlaceVisitDeleteResponseSchema
packages/contracts/places.ts:217:export const PlaceVisitPutRequestSchema = z.strictObject({ year: PlaceYearSchema });
packages/contracts/places.ts:218:export type PlaceVisitPutRequest = z.infer<typeof PlaceVisitPutRequestSchema>;
packages/contracts/places.ts:259:export const PlacesResponseSchema = z.strictObject({
packages/contracts/places.ts:263:export type PlacesResponse = z.infer<typeof PlacesResponseSchema>;
packages/contracts/places.ts:266:export const PlaceVisitPutResponseSchema = z.strictObject({
packages/contracts/places.ts:270:export type PlaceVisitPutResponse = z.infer<typeof PlaceVisitPutResponseSchema>;
packages/contracts/places.ts:273:export const PlaceVisitDeleteResponseSchema = z.strictObject({
packages/contracts/places.ts:277:export type PlaceVisitDeleteResponse = z.infer<typeof PlaceVisitDeleteResponseSchema>;
grep-exit=0
grep-exit=1
```
Every hit of the first grep is in `packages/contracts/placePlans.ts` or `packages/contracts/places.ts` (G1b). No file
under `apps/` matches, comments included.

### #7 Block Z
```
grep-exit=1
```

### #8, #9
```
gone-check-done
kept-check-done
```

### #10
```
$ grep -c '^-- BACKUP: ' $MIG; grep -c '^-- RESTORE: ' $MIG; grep -ciE 'cascade' $MIG; grep -c 'household_members' $MIG
6
7
6
5
$ sed '/^-- Down Migration/,$d' $MIG | grep -ciE cascade; sed '/^-- Down Migration/,$d' $MIG | grep -v '^\s*--' | grep -c household_members
0
0
```

The header's lines (`grep '^-- BACKUP: \|^-- RESTORE: ' $MIG`):
```
-- BACKUP: mkdir -p "$BACKUP_DIR"
-- BACKUP: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy (SELECT * FROM place_visits ORDER BY id) TO '$BACKUP_DIR/place_visits.csv' CSV HEADER"
-- BACKUP: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy (SELECT * FROM place_plans ORDER BY id) TO '$BACKUP_DIR/place_plans.csv' CSV HEADER"
-- BACKUP: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy (SELECT * FROM place_plan_members ORDER BY plan_id, member_id) TO '$BACKUP_DIR/place_plan_members.csv' CSV HEADER"
-- BACKUP: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy (SELECT * FROM trip_conversion_origins ORDER BY trip_id) TO '$BACKUP_DIR/trip_conversion_origins.csv' CSV HEADER"
-- BACKUP: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy (SELECT * FROM trip_fare_watch_origins ORDER BY trip_id) TO '$BACKUP_DIR/trip_fare_watch_origins.csv' CSV HEADER"
-- RESTORE: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy place_visits FROM '$BACKUP_DIR/place_visits.csv' CSV HEADER"
-- RESTORE: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy place_plans FROM '$BACKUP_DIR/place_plans.csv' CSV HEADER"
-- RESTORE: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy place_plan_members FROM '$BACKUP_DIR/place_plan_members.csv' CSV HEADER"
-- RESTORE: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy trip_conversion_origins FROM '$BACKUP_DIR/trip_conversion_origins.csv' CSV HEADER"
-- RESTORE: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy trip_fare_watch_origins FROM '$BACKUP_DIR/trip_fare_watch_origins.csv' CSV HEADER"
-- RESTORE: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "SELECT setval(pg_get_serial_sequence('place_visits', 'id'), COALESCE((SELECT max(id) FROM place_visits), 1), (SELECT max(id) FROM place_visits) IS NOT NULL)"
-- RESTORE: psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "SELECT setval(pg_get_serial_sequence('place_plans', 'id'), COALESCE((SELECT max(id) FROM place_plans), 1), (SELECT max(id) FROM place_plans) IS NOT NULL)"
```

### #11 Block C
```
NOTICE:  database "b8_tv1d_conv" does not exist, skipping
up1=0
down1=0
seed=0
backup=0
place_visits=4
place_plans=3
place_plan_members=4
trip_conversion_origins=2
trip_fare_watch_origins=2
up2=0
keep-diff=0
0
0
0
1|1|1
13
1
```
The NOTICE is `dropdb --if-exists` on stderr for a database that did not exist yet; it is not one of the 16 lines.

The checksum files (`$TMPDIR/tv1d-*.txt`); both diffs are empty:
```
== tv1d-old-before
place_visits|3|604ca14d8aea513739f33ead94b2501e
place_plans|2|d2ec8c76152cfa46f84007587ccea93d
place_plan_members|3|9ac36aa33149f2f9ededc440f3405c40
trip_conversion_origins|1|e3e1bd59b47e9fe0317101ad649ea65f
trip_fare_watch_origins|1|c1627e7a1e1fbc7ddf2fb6f37dcd87dd
== tv1d-old-after
place_visits|3|604ca14d8aea513739f33ead94b2501e
place_plans|2|d2ec8c76152cfa46f84007587ccea93d
place_plan_members|3|9ac36aa33149f2f9ededc440f3405c40
trip_conversion_origins|1|e3e1bd59b47e9fe0317101ad649ea65f
trip_fare_watch_origins|1|c1627e7a1e1fbc7ddf2fb6f37dcd87dd
== tv1d-keep-before
trips|1|37673965aefd4a28305f51f5c4641d58
trip_places|1|8e1cb1c326aa2510dd435665c1eafa29
trip_members|1|3e665f0099099b78769c90634a40cded
trip_lines|1|f280ffa1c9c4cf3b386182cb027170c1
trip_charges|0|empty
trip_dismissals|0|empty
trip_fare_watches|1|422946a5d0a1efb758ead9bf0867cd23
fare_checks|1|5d9032a13c016260391f6f1193b555fc
fare_deals|1|a429984ef42a6f1f7932d95506aadf4e
fare_deal_notices|1|8b4e1bb56d7ed9bb479876b44515cd60
fare_settings|0|empty
fare_search_usage|0|empty
household_members|2|ef24697a8ce8820bf41f7fa4ac89478f
== tv1d-keep-after
trips|1|37673965aefd4a28305f51f5c4641d58
trip_places|1|8e1cb1c326aa2510dd435665c1eafa29
trip_members|1|3e665f0099099b78769c90634a40cded
trip_lines|1|f280ffa1c9c4cf3b386182cb027170c1
trip_charges|0|empty
trip_dismissals|0|empty
trip_fare_watches|1|422946a5d0a1efb758ead9bf0867cd23
fare_checks|1|5d9032a13c016260391f6f1193b555fc
fare_deals|1|a429984ef42a6f1f7932d95506aadf4e
fare_deal_notices|1|8b4e1bb56d7ed9bb479876b44515cd60
fare_settings|0|empty
fare_search_usage|0|empty
household_members|2|ef24697a8ce8820bf41f7fa4ac89478f
```

### #12 Block D
```
NOTICE:  database "b8_tv1d_ref" does not exist, skipping
ref-up=0
NOTICE:  database "b8_tv1d_dn" does not exist, skipping
dn-up=0
dn-down=0
struct-diff=0
5
```

### #13 Block E (run immediately after block C)
```
down2=0
0
restore=0
restore-same=0
t
up3=0
```

### #14
```
$ dropdb --if-exists b8_tv1d_throwaway; createdb b8_tv1d_throwaway && DATABASE_URL=postgresql://localhost/b8_tv1d_throwaway npx node-pg-migrate up -m migrations; echo "exit=$?"
...
> - 1794700000000_trip_fare_watch
> - 1794800000000_retire_old_places
...
Migrations complete!
exit=0
```

### #15
```
 Test Files  73 passed (73)
      Tests  801 passed (801)
exit=0
```
The first run failed one case, `app/api/v1/fares/fareRun.test.ts > TV1c-J9`, with `Error: ENOENT: no such file or
directory, open '…/app/api/v1/trips/tripFareConversion.test.ts'` (Deviation 6). After the fix the run above is green.

### #16
```
 Test Files  2 passed (2)
      Tests  28 passed (28)
exit=0
```
Verbose list:
```
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R1 old tables gone > to_regclass is null for each of the five old tables and the memberless function is absent
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R1 old tables gone > no index or sequence named after an old table remains
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R1 old tables gone > household_members.pin_color survives, and a member inserted without a colour gets a palette key (the trigger survived)
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R2 old routes gone > none of the six removed route files exists, and the members route file does
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R2 old routes gone > the ROUTES registry has no entry for them and keeps the members route as no-transaction-data
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R3 item lifecycle without the old model > create with two places (one typed inside a country), two members and a day period; read the same
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R3 item lifecycle without the old model > a PATCH replaces places and members wholesale, and a DELETE removes the item with its places and members
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R3 item lifecycle without the old model > a read-scope token is refused create, patch and delete with INSUFFICIENT_SCOPE, and the item is unchanged
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R3 item lifecycle without the old model > a typed name on a park is still refused, and nothing is stored
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R4 map > a past item answers a visited fact and an upcoming item a planned fact, with per-member counts, members by id
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R4 map access > no credential is 401 on the map; a read-scope token reads it
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R5 pending and went > an item made pending by direct insert is upcoming and planned on the map; went true clears it and the map shows visited
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R5 "We already went" and the question > needsConfirm false alone clears the question; the ended item is then past by its date and visited
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R6 fare watch > PUT on a dated upcoming item, re-PUT (an upsert that keeps checks and deals), GET, DELETE
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R6 fare watch > a watch on an undated item is refused with the TV1c sentence, and nothing is stored
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R7 picker and badge > the transaction-sheet picker lists a dated item before an undated one
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R7 picker and badge > the badge SQL returns the item and its first letter for a linked Travel charge
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R7 picker and badge > a gift-masked charge stays out of the item's figures for the recipient (negative control for eligibility)
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R8 home airports > the caller rules of placesResponses still hold: no credential 401, a read token reads and is refused the PUT
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R8 home airports > PUT stores the home airports upper-cased and GET reads them for either person; a duplicate is refused
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R9 no old surface in the page loads > the /travel and /travel/[id] modules and lib/travel import and name none of the removed stores or components
✓ app/api/v1/travel/travelRetire.test.ts > TV1d-R9 no old surface in the page loads > the kept map helpers import nothing from the place-plan contract (the planPins trap, CONTRACT.md TV1d)
✓ app/api/v1/places/members/members.test.ts > places members route (PL1, carried over by TV1d) > PL1-I8: PATCH sets a palette colour, refuses one another member holds, and changes nothing else
✓ app/api/v1/places/members/members.test.ts > places members route (PL1, carried over by TV1d) > PL1-I9: a member inserted with no colour gets the first free key, and still a key (never NULL, never an error) when all 8 are held
✓ app/api/v1/places/members/members.test.ts > places members route (PL1, carried over by TV1d) > PL1-I10: the database itself refuses an unknown colour
✓ app/api/v1/places/members/members.test.ts > places members route (PL1, carried over by TV1d) > PL1-I6: an unknown member is 404 with the one fixed body, and a malformed id is 400; nothing is written
✓ app/api/v1/places/members/members.test.ts > places members route (PL1, carried over by TV1d) > PL1-I12: no credential is 401; a read token is refused the write; the peer writes a member with no login
✓ app/api/v1/places/members/members.test.ts > places members route (PL1, carried over by TV1d) > PL1-I13: every PATCH, success and refusal, leaves the ledger, budget, trip and loyalty rows exactly as seeded
```
Mutation probe: the same suite pointed at `b8_tv1d_dn` (TV1d reverted, old tables present) with `-t "TV1d-R1"` gives
`× to_regclass is null for each of the five old tables and the memberless function is absent`, `× no index or sequence
named after an old table remains`, `Tests  2 failed | 1 passed | 19 skipped (22)`.

### #17
```
 Test Files  181 passed (181)
      Tests  2656 passed (2656)
exit=0
```
Against T9 (N0=182, M0=2675): one unit file removed (`lib/places/placePlansFree.test.ts`), so 181. Tests: 20 removed
(placePlansFree 6; placesUi PL1-UI5 1; placePlansUi PL2-UI5 1; placePlans PL2-U1, U2 2; placePlansFreeUi PL2a-UI2,
UI3, UI6 3; placePlansTripUi PL2b-UI2 to UI5 4; tripBudgetUi T1C-UI1 1; travelUndatedUi 2) and 1 added (travelPageUi
"the old-model store and components no longer exist (TV1d)"): 2675 - 20 + 1 = 2656. No known flake appeared.

### #18
```
 Test Files  1 passed (1)
      Tests  13 passed (13)
exit=0
0
1
```

### #19
```
exit=0
OK H1-H28
```

### #20
```
exit=0
100
0
1
├ ƒ /api/v1/places/members/[id]
```
R0 = 106 (T9); R0 minus 6 = 100.

### #21
```
apps/web/lib/travel/fixtures/tv1d-checksums.sql:6:SELECT 'place_visits|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM place_visits x;
apps/web/lib/travel/fixtures/tv1d-checksums.sql:7:SELECT 'place_plans|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM place_plans x;
apps/web/lib/travel/fixtures/tv1d-checksums.sql:8:SELECT 'place_plan_members|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM place_plan_members x;
apps/web/lib/travel/fixtures/tv1d-checksums.sql:9:SELECT 'trip_conversion_origins|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM trip_conversion_origins x;
apps/web/lib/travel/fixtures/tv1d-checksums.sql:10:SELECT 'trip_fare_watch_origins|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM trip_fare_watch_origins x;
apps/web/lib/travel/fixtures/tv1d-seed.sql:16:INSERT INTO place_visits (member_id, place_kind, place_code, first_year) VALUES
apps/web/lib/travel/fixtures/tv1d-seed.sql:32:INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision)
apps/web/lib/travel/fixtures/tv1d-seed.sql:35:INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision, place_name, trip_id)
apps/web/lib/travel/fixtures/tv1d-seed.sql:37:INSERT INTO place_plan_members (plan_id, member_id) VALUES
apps/web/lib/travel/fixtures/tv1d-seed.sql:38:  ((SELECT id FROM place_plans WHERE place_code = 'IT' AND plan_date = DATE '2099-05-01'), (SELECT id FROM household_members WHERE display_name = 'ZQTV Ann')),
apps/web/lib/travel/fixtures/tv1d-seed.sql:39:  ((SELECT id FROM place_plans WHERE place_code = 'IT' AND plan_date = DATE '2099-05-01'), (SELECT id FROM household_members WHERE display_name = 'ZQTV Bob')),
apps/web/lib/travel/fixtures/tv1d-seed.sql:40:  ((SELECT id FROM place_plans WHERE place_name = 'Kyoto'), (SELECT id FROM household_members WHERE display_name = 'ZQTV Bob'));
apps/web/lib/travel/fixtures/tv1d-seed.sql:55:INSERT INTO trip_conversion_origins (trip_id, source)
apps/web/lib/travel/fixtures/tv1d-seed.sql:57:INSERT INTO trip_fare_watch_origins (trip_id, plan_id)
apps/web/lib/travel/fixtures/tv1d-seed.sql:59:          (SELECT id FROM place_plans WHERE place_code = 'IT' AND plan_date = DATE '2099-05-01'));
grep-exit=0
0
1
1
```

### #22
```
5
0
```

### #23, #24, #25
```
grep-exit=1
grep-exit=1
grep-exit=1
```

## Scratch databases

`b8_tv1d_conv`, `b8_tv1d_ref`, `b8_tv1d_dn` and `b8_tv1d_throwaway` were dropped after the run, so T4 holds for the
orchestrator's rerun.
