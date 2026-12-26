# TV1d-travel-retire-old — drop the old place model; one Travel record remains
**Roadmap item:** outside ROADMAP.md §5. Sub-task TV1d of TV1-travel-unify. Owner decisions D1–D15 (`plan/tasks/TV1-travel-unify/ITEM.md`; D15 is the owner's go-ahead for the table drop after server-side CSV backups the owner runs), TV1a SPEC.md (A0a–A2) + CONTRACT.md, SPEC-TV1b.md, SPEC-TV1c.md stand and are not reopened. HEAD is `fc47d6d`.
**Status:** DRAFT for G0
**Author:** spec-writer (persisted verbatim by the orchestrator)
**Tier:** Full (migration that destroys data, contract removals, removal of public API routes).

## Goal
After TV1d the old place model no longer exists anywhere. The database has no `place_visits`, `place_plans`, `place_plan_members`, `trip_conversion_origins` or `trip_fare_watch_origins` table, no `place_plan_members_drop_memberless` function and no index or sequence belonging to them. The routes `GET /api/v1/places`, `/api/v1/places/visits/**` and `/api/v1/places/plans/**` are gone (a request is a framework 404). The stores, components, lib modules, contract exports, tests, fixtures and registry rows that only the old model used are gone. Everything the live Travel page does keeps working: the `/travel` map, chips, `who` focus, pin-colour picker (`PATCH /api/v1/places/members/[id]`), lists, roll-up, `/travel/[id]` with lines, charges, suggestions, places and members, "Did you go?", "We already went", the fare watch and home airports, the transaction-sheet Trip picker, the `/transactions` badge, Nights & Miles and every redirect. The migration header carries paste-ready backup commands for every table it drops, and the push does not happen until the owner confirms the backups ran.

## Non-goals
Enforced as defects.
- **No visible change anywhere.** No page, component output, copy, sidebar entry, redirect or URL changes. `next.config.ts`, the redirect table (H28), `app/trips/**`, `app/places/**` redirect behaviour and the `bucket` query parameter (kept in the URL by the redirect, ignored by the page) are untouched.
- **No change to `trips`, `trip_places`, `trip_members`, `trip_lines`, `trip_charges`, `trip_dismissals`, `trip_fare_watches`, `fare_checks`, `fare_deals`, `fare_deal_notices`, `fare_settings`, `fare_search_usage`, `household_members`.** Not a column, not a constraint, not a row. In particular `household_members.pin_color`, its CHECK, the function `household_members_default_pin_color` and the trigger `household_members_pin_color_default` (created by migration 1794100000000, NOT part of the place tables) must survive. A `DROP ... CASCADE` anywhere in the migration is forbidden.
- **No edit to any committed migration** (`migrations/1794100000000` to `1794700000000`). History stays; TV1d adds one migration.
- **No new route, no new table, no new column, no new npm dependency.** `GET /api/v1/travel/map`, `/api/v1/trips/**`, `/api/v1/fares/**`, `/api/v1/transactions/[id]/trip` and `PATCH /api/v1/places/members/[id]` change in no observable way.
- **No rename of retained components or modules** (`PlacesMap`, `PlacesMapZoom`, `PlacesMembers`, `PlacePlanPlace`, `placesStore.ts`, `placesResponses.ts` stay under their names even though "place plan" is a misnomer now). Renaming is churn that hides defects in the diff.
- **Not deleted, because live:** `components/FareWatchSummary.tsx`, `FareWatchDialog.tsx`, `TripFareLine.tsx`, `FareDealsCard.tsx`, `FareHomeAirports.tsx`, `TripsList.tsx` (its `TripMoneyBlock` is imported by `TripItemsList`), `PlacesTabs.tsx` (only `PlacesMapSwitch` is used; its `PlacesBucketTabs` goes), `lib/places/{fill,pins,params,geometry,projection,mapWorld,mapUs,planPins (the types and `layoutPlanPins`, `drawsHollowPin` only),pinTips (the types only),client (placesRequest only)}.ts`, `lib/places/SOURCES.md`, `packages/contracts/placesCatalog.ts`.
- **No weakening of a surviving assertion.** A test file is deleted only when it tests only removed things. Any assertion in a deleted or trimmed file about a retained thing (the members PATCH route, `pin_color`, the default-colour trigger, `fares/settings`, map rendering, pin layout, fill, params, trip/fare behaviour) is preserved, moved with its case id, and each removal is listed with its reason in the implementer's report (as TV1b's EVIDENCE did).
- **No attempt to make the backups from code or tests of the app.** The backups are the owner's, on the server, by the owner's `!` command. No script in the repo connects to the live database.
- **No change to loyalty, gifts, budget, ledger code.** No money figure, real name or place in any tracked file (AGENTS.md). No JS clock (`new Date(`, `Date.now`, `Date.UTC`) and no `console.` in any added non-test line.
- **No data is created or converted.** The TV1a conversion is final; the migration does not read an old table except to count rows for its notice.

## Decisions made by this spec
- **Q1, what the migration drops.** The five tables above, plus the function and trigger and every index and sequence owned by them. Nothing else. `trip_conversion_origins` and `trip_fare_watch_origins` go now: they are provenance whose only reader is the Down of TV1a and TV1c, both of which read the old tables; with `place_plans` gone those Downs cannot restore anything, and `trip_fare_watch_origins.plan_id` would dangle (it has no foreign key). The "superseded fare-watch plan key" of ITEM D15 is already gone (TV1c re-keyed it).
- **Q2, honest Down.** The Down recreates the five tables, the function and the trigger **empty and structurally identical** to their pre-TV1d state, so `migrate:down` can step below TV1d without an error. It restores NO data. Data returns only by the owner running the header's `RESTORE` lines against the CSV backups. Stepping below TV1d further (TV1c's and TV1a's Downs) works mechanically but acts on whatever the restore put back; their own headers describe their losses. Rolling back to the pre-TV1a application is not supported by TV1d (the old pages and routes no longer exist in any release since TV1b).
- **Q3, header format (so the orchestrator can hand one `!` command and the tests can run the same lines).** The migration's header comment carries, one command per line, two kinds of line, each beginning exactly `-- BACKUP: ` or `-- RESTORE: ` followed by a self-contained shell command that uses only `psql`, `$DATABASE_URL` and `$BACKUP_DIR`. BACKUP: first `mkdir -p "$BACKUP_DIR"`, then five `psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "\copy (SELECT * FROM <table> ORDER BY <primary key>) TO '$BACKUP_DIR/<table>.csv' CSV HEADER"` lines for `place_visits`, `place_plans`, `place_plan_members`, `trip_conversion_origins`, `trip_fare_watch_origins` (file name is exactly `<table>.csv`; `place_plan_members` is ordered by `plan_id, member_id`). That is 6 BACKUP lines. RESTORE: five `\copy <table> FROM '$BACKUP_DIR/<table>.csv' CSV HEADER` lines in foreign-key order (`place_visits`, `place_plans`, `place_plan_members`, `trip_conversion_origins`, `trip_fare_watch_origins`), then two `SELECT setval(...)` lines moving the serial sequences of `place_visits` and `place_plans` to their maximum id. That is 7 RESTORE lines. The header also states: revert nothing before the Up (no running code reads these tables after this release), keep the CSV files outside the repository and never commit them, and what the Down does not do (Q2).
- **Q4, removed routes.** Route files removed: `app/api/v1/places/route.ts` (the old GET shape; nothing reads it, the map reads `GET /api/v1/travel/map` and names come from the household-members read), `places/visits/[memberId]/[kind]/[code]/route.ts`, `places/plans/route.ts`, `places/plans/[id]/route.ts`, `places/plans/[id]/visited/route.ts`, `places/plans/[id]/trip/route.ts`. Kept: `places/members/[id]/route.ts`, `places/placesResponses.ts`. Six route files, so the build's `ƒ /api/v1/` line count drops by exactly 6. A read-scope API token that called the removed GET now gets a 404; the owner accepted removal of the old place and plan API paths in TV1 (ITEM "Defaults accepted").
- **Q5, the inventory is by reference, not by this list.** Delete a file only when no retained non-test file imports or renders it. The candidate list at `fc47d6d`, which the implementer must re-verify with Grep before deleting and which the reviewer re-checks: components `PlacePlans`, `PlacePlanForm`, `PlacePlanRow`, `PlacesList`, `PlacesVisitCell`, `TripPlaces`, `TripHeader`, `TripAddControl`, `TripForm` (only `TripHeader` and `TripAddControl` import it; the comment references in `TripItemForm` go), and `PlacesBucketTabs` (an export inside `PlacesTabs.tsx`); stores `lib/placePlansStore.ts` and, from `lib/placesStore.ts`, `loadPlaces`, `putVisit`, `deleteVisit`, `countsOf`, `currentYear` and anything else only they use (`setPinColor`, `PlaceResult`, `PlaceFailure` stay; `currentYear` and `countsOf` are also named in `budget/settings/route.ts`, so check by reference before removing); `lib/places/planPins.ts` functions `plansForWho`, `groupPlans`, `hollowPins`; `lib/places/pinTips.ts` function `pinTips`; `lib/places/client.ts` `visitPath`; the old-branch props and code of `PlacesMap.tsx` (`plans`, `hollowPins(plans, …)`, `pinTips(…plans)`; the `facts` path becomes the only path); old tests `app/api/v1/places/places.test.ts`, `places/plans/{plans,plansFree,plansTrip}.test.ts`, `lib/{placesUi,placesFillUi,placePlansUi,placePlansFreeUi,placePlansTripUi}.test.ts`, `lib/places/{placePlans,placePlansFree,pinTips}.test.ts` (trimmed or deleted as Q-rule says), `app/api/v1/trips/{travelConversion,tripFareConversion}.test.ts` and fixtures `lib/travel/fixtures/tv1a-*.sql`, `tv1c-*.sql` (they need a database state that no longer exists), the TV1-I12 "independent models" cases in `trips/travelItems.test.ts`, the `loadTripOptions`/`loadTripPlaces` cases there, the origin-row case in `trips/tripFareWatch.test.ts`, the `DELETE FROM place_plans` cleanup in `app/api/v1/travel/travelPage.test.ts`, `fareWatchUi.test.ts`'s `PlacePlan` fixtures, and the "not.toMatch(/…PlacePlan…/)" guards in `travelPageUi.test.ts` and `tripFareUi.test.ts` (the guard becomes a check that the old files do not exist, which acceptance #8 already does).
- **Q6, contracts.** `packages/contracts/placePlans.ts` and `places.ts` lose every export only the old model used: the plan and visit request/response schemas and types, `PlacePlan` and its helpers (`comparePlans`, `orderTripOptions`, `orderPlansForTrip`, `yearForMarkedVisit`, `PLAN_TRIP_OPTIONS_CAP`, `PlanIdSchema`, …), the visit schemas. The exports live code needs stay importable: from `places`: `PlaceKindSchema`, `isPlaceInCatalog`, `placeLookup`, `PIN_PALETTE`, `PinColorSchema`, `PlaceCountsSchema`, `PlaceMemberPatchRequestSchema`, `PLACE_MAP_VIEWS`, `PLACE_KINDS` and the types `PlaceMember`, `PlaceMapView`, `PinColor`, `PlaceKind` (and `PlaceVisit` only if the map components still take that shape); from `placePlans` (or wherever the contract-guardian re-homes them): `parsePlanDate` (imported by `fares.ts`), `formatPlanDate` (`FareWatchDialog`), `planPlaceLabel` and `tripHasEnded` (`travel.ts`, `travelPage.ts`), `tripPeriodBounds` (`TripItemForm`), `normalizePlanName` and `PLACE_PLAN_NAME_MAX` (`trips.ts`). Whether those survive in a slimmed `placePlans.ts` or move to a neutral file is the guardian's call; the observable rules are acceptance #5 to #7. `fares.ts` still parses a calendar date by the same single parser (TV1c A1 reason); `fares.test.ts` assertions are not weakened.
- **Q7, the live map keeps working off facts.** `PlacesMap` called by `/travel` renders exactly the same markup for the same facts before and after (filled pins, hollow pins, tooltips, fill ramp, legend). The existing `travelPage.test.ts`, `travelPageUi.test.ts`, `placesMap.test.ts`, `placesFill.test.ts` map and fill cases stay and pass.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/1794800000000_retire_old_places.sql` (new) | Up: drop the five tables, the function, the trigger and owned indexes/sequences; header per Q3. Down: recreate the same objects empty (Q2). No `CASCADE`. | **breaking (controlled)**: data-destructive; every consumer is in this repo and is updated here; recoverable only from the CSV backups |
| `db/schema.sql` | In step: the five `CREATE TABLE`, the function and the trigger removed; `household_members_default_pin_color` and its trigger stay. | breaking (controlled) |
| `packages/contracts/placePlans.ts`, `places.ts` (and `index.ts` re-exports if a file is re-homed or removed) | Remove old-model exports; keep the live set of Q6. | breaking (controlled): in-repo consumers only |
| `packages/contracts/{placePlans,placePlansFree,placePlansTrip,places}.test.ts` | Trimmed or deleted to match; cases about retained exports kept with their ids. `trips.test.ts`, `travel.test.ts`, `fares.test.ts`: import-line edits only. | additive/removal |
| `apps/web/lib/giftSurfaceRegistry.ts` | Remove the rows for the six removed route files. | removal |
| `packages/contracts/{trips,travel,fares}.ts` | Import lines only, if a helper is re-homed. | none |

**Contract-guardian authors (G1, under a lease the orchestrator opens first):** the migration file with its header (Q3), `db/schema.sql`, and every file under `packages/contracts/` including tests. **Implementer writes:** everything under `apps/web` (routes, stores, components, lib, tests, fixtures), including the new fixtures and tests named below, and re-points imports to wherever the guardian leaves the retained helpers.

## Conventions this task must honor
- **Sign:** no amount is read, created, converted or negated. Fare prices, budgets, estimates and charge amounts keep their stored sign and text form; the retained-table checksum (acceptance #11, `keep-diff=0`) proves no money column changed.
- **Rounding:** none.
- **Landscape and exclusions:** not applicable; no ledger row is read. Eligibility of a trip's charges (`eligibleCharges`: not gift-masked for the viewer, not hidden, not half of a transfer, tracked account) is unchanged; `operational`/`capital` and `exclude_from_budget` remain unconsulted for a trip link, as in TV1a.
- **Null semantics:** unchanged. An undated item still shows `Date unknown`; a fact with `label: null` still shows no date; a failed load is a sentence, never zeros.
- **Time:** unchanged; no JS clock in added code.
- **Access:** `PATCH /api/v1/places/members/[id]` keeps its caller rules (no credential 401; a read-scope token 403 `INSUFFICIENT_SCOPE`). A removed route answers the framework's 404, not a handler error.
- **Public repository:** AGENTS.md figure rule; fixtures use `ZQTV` names (members `ZQTV Ann`, `ZQTV Bob`, trip `ZQTV Trip`), fabricated round numbers, quoted nowhere.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Postgres on the default local socket | **yes** | existing | `psql -d postgres -Atc "select 1"` gives `1` | G0 |
| T2 | `pg_dump` on PATH | **yes** | existing | `pg_dump --version \| wc -l \| tr -d ' '` gives `1` | G0 |
| T3 | The newest migration at HEAD is TV1c's | **yes** | existing | `ls migrations \| tail -n 1` gives `1794700000000_trip_fare_watch.sql` | G0 |
| T4 | Scratch DBs `b8_tv1d_conv`, `b8_tv1d_ref`, `b8_tv1d_dn`, `b8_tv1d_throwaway` (created by the commands; no real DB named so) | **yes** | acceptance blocks | `psql -d postgres -Atc "select count(*) from pg_database where datname like 'b8_tv1d_%'"` gives `0` before #11 | G0 |
| T5 | Unit config includes `lib/**/*.test.ts` and `../../packages/contracts/**/*.test.ts`; integration config only `app/api/v1/**/*.test.ts` | **yes** | existing | `grep -c "app/api/v1/\*\*/\*.test.ts" apps/web/vitest.integration.config.mts` gives `1` | G0 |
| T6 | No `SERPAPI_*`, `FARE_WATCH_*`, `VAPID_*`, `ANTHROPIC_*` in the gate shell | **yes** | n/a | `env \| grep -cE '^(SERPAPI_\|FARE_WATCH_\|VAPID_\|ANTHROPIC_)'` gives `0` | G0 |
| T7 | No iCloud-evicted files | **yes** | n/a | `find apps/web packages/contracts migrations -flags +dataless -not -path '*/node_modules/*' -not -path '*/.next/*' 2>/dev/null \| wc -l \| tr -d ' '` gives `0` | G0 |
| T8 | Port 3198 free; gift HTTP script green on HEAD | **yes** | existing | `lsof -nP -iTCP:3198 -sTCP:LISTEN \| wc -l \| tr -d ' '` gives `0`, then `rm -rf apps/web/.next/dev; node apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"` ends `exit=0`; orchestrator records the last `OK H1-H..` line (expected `OK H1-H28`) | G0 |
| T9 | Baselines on HEAD, recorded by the orchestrator: unit `Test Files`/`Tests` (N0, M0) and `npm run build 2>&1 \| grep -c "ƒ /api/v1/"` (R0) | **yes** | orchestrator runs once | `(cd apps/web && npx vitest run 2>&1 \| tail -n 6)`; `npm run build 2>&1 \| grep -c "ƒ /api/v1/"` | G0 |
| T10 | Fixtures created by the implementer: `apps/web/lib/travel/fixtures/tv1d-seed.sql`, `tv1d-checksums.sql` (labelled md5 line per OLD table), `tv1d-keep-checksums.sql` (labelled md5 line per RETAINED table) | **yes, implementer creates** | per the definition below | `ls apps/web/lib/travel/fixtures/tv1d-*.sql \| wc -l \| tr -d ' '` gives `3`; `ls apps/web/lib/travel/fixtures/tv1a-* apps/web/lib/travel/fixtures/tv1c-* 2>/dev/null \| wc -l \| tr -d ' '` gives `0` | implementer |
| T11 | Live Plaid, SerpApi, network, LLM, a browser, the production database | **NO** | n/a | n/a | n/a |

Known flakes, recorded as pre-existing when they appear alone: `yearEndMoves.test.ts` on the 1st of a month; `loyaltyRedemptions.test.ts` when a log timestamp contains `22.22`; `gifts/giftSync.test.ts` and source-scan tests can time out under load.

### The TV1d fixture (T10)
`tv1d-seed.sql` is applied to a database migrated through TV1c (TV1d reverted). It inserts, found by name, in one transaction:
- members `ZQTV Ann`, `ZQTV Bob`;
- `place_visits`: three rows (Ann country `JP` 2019; Ann state `TX` year NULL; Bob park `yell` 2021);
- `place_plans`: P1 country `IT` month 2099-05 with members Ann and Bob; P2 country `JP`, typed name `Kyoto`, day 2099-07-01, member Bob, linked to the trip below;
- trip `ZQTV Trip` (day period 2099-07-01 to 2099-07-05, a fabricated round budget, one `hotel` line), one `trip_places` row (country `JP`), one `trip_members` row (Ann);
- one `trip_fare_watches` row on that trip (destinations `{HND}`, nights 7) with one `ok` `fare_checks` row, one open `fare_deals` row and one `fare_deal_notices` row;
- one `trip_conversion_origins` row (that trip, source `visit`) and one `trip_fare_watch_origins` row (that trip, plan id of P1).
Expected counts: `place_visits` 3, `place_plans` 2, `place_plan_members` 3, `trip_conversion_origins` 1, `trip_fare_watch_origins` 1.

## Acceptance commands
All run under `bash` from the repo root `/Users/andreianpilogov/Documents/b8/app`. `MIG=$(ls migrations/1794800000000_*.sql)`. Files marked (new) are created by this task; a missing file makes vitest exit non-zero, which is intended.

| # | Command | Expected |
|---|---|---|
| 1 | `npx tsc --noEmit --incremental false -p apps/web; echo "exit=$?"` | `exit=0` |
| 2 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v " 2\.ts" \| wc -l \| tr -d ' ')` | `0` (tests included: a test importing a removed export fails here) |
| 3 | `npx eslint $(git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs)$'); echo "exit=$?"` | `exit=0` |
| 4 | `(cd apps/web && npx vitest run ../../packages/contracts); echo "exit=$?"` then `git diff HEAD -U0 -- packages/contracts/trips.test.ts packages/contracts/travel.test.ts packages/contracts/fares.test.ts \| grep -E '^-[^-]' \| grep -vE '^-\s*(import \|\} from\|[A-Za-z0-9_, ]+,?$)'; echo "grep-exit=$?"` | `exit=0` (every surviving contract case green); then nothing and `grep-exit=1` (no assertion line removed from the three suites; only import lines change) |
| 5 | Dead-export scan, block X below | prints only `scan-done` |
| 6 | Removed-names scan, block Y below | prints nothing, then `grep-exit=1` |
| 7 | Retained-names check, block Z below | prints nothing, then `grep-exit=1` |
| 8 | `for f in "apps/web/app/api/v1/places/route.ts" "apps/web/app/api/v1/places/visits" "apps/web/app/api/v1/places/plans" apps/web/lib/placePlansStore.ts apps/web/components/PlacePlans.tsx apps/web/components/PlacePlanForm.tsx apps/web/components/PlacePlanRow.tsx apps/web/components/PlacesList.tsx apps/web/components/PlacesVisitCell.tsx apps/web/components/TripPlaces.tsx apps/web/components/TripHeader.tsx apps/web/components/TripAddControl.tsx apps/web/components/TripForm.tsx; do test -e "$f" && echo "STILL: $f"; done; echo "gone-check-done"` | prints only `gone-check-done` |
| 9 | `for f in "apps/web/app/api/v1/places/members/[id]/route.ts" apps/web/app/api/v1/places/placesResponses.ts apps/web/lib/placesStore.ts apps/web/lib/places/client.ts apps/web/components/PlacesMap.tsx apps/web/components/PlacesMapZoom.tsx apps/web/components/PlacesMembers.tsx apps/web/components/PlacePlanPlace.tsx apps/web/components/TripsList.tsx apps/web/components/FareWatchSummary.tsx apps/web/components/FareWatchDialog.tsx apps/web/components/TripFareLine.tsx apps/web/components/FareDealsCard.tsx apps/web/components/FareHomeAirports.tsx; do test -e "$f" \|\| echo "MISSING: $f"; done; echo "kept-check-done"` | prints only `kept-check-done` |
| 10 | Migration header and hygiene: `grep -c '^-- BACKUP: ' $MIG; grep -c '^-- RESTORE: ' $MIG; grep -ciE 'cascade' $MIG; grep -c 'household_members' $MIG` | `6`, `7`, `0`, `0` (the migration never mentions `household_members` outside the header text is NOT allowed to matter: the count is of lines, and must be `0` so no statement touches it; a header line naming it is rewritten without the table name) |
| 11 | Block C (drop, backups run from the header lines, retained tables unchanged) | the 16 lines listed under the block |
| 12 | Block D (the Down recreates the structure exactly) | `ref-up=0 dn-up=0 dn-down=0 struct-diff=0` then `5` |
| 13 | Block E (restore from the CSVs; run immediately after block C) | the 6 lines listed under the block |
| 14 | `dropdb --if-exists b8_tv1d_throwaway; createdb b8_tv1d_throwaway && DATABASE_URL=postgresql://localhost/b8_tv1d_throwaway npx node-pg-migrate up -m migrations; echo "exit=$?"` | last line `exit=0`; `1794800000000_retire_old_places` in the applied list |
| 15 | `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_tv1d_throwaway npx vitest run --config vitest.integration.config.mts); echo "exit=$?"` | `exit=0`, no failed file, on a database that has NO old table: any surviving query against an old table fails here |
| 16 | `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_tv1d_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/travel/travelRetire.test.ts app/api/v1/places/members/members.test.ts); echo "exit=$?"` (both new) | `exit=0`; cases TV1d-R1 to R9 and the moved PL1 cases pass (at least 24 tests together) |
| 17 | `(cd apps/web && npx vitest run); echo "exit=$?"` | `exit=0`, no failed file; `Test Files` and `Tests` recorded against T9 (N0, M0) with the removed files listed; known flakes noted as pre-existing |
| 18 | `(cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts); echo "exit=$?"; grep -cE "app/api/v1/places/(route\|visits\|plans)" apps/web/lib/giftSurfaceRegistry.ts; grep -n "places/members/\[id\]/route.ts" apps/web/lib/giftSurfaceRegistry.ts \| grep -c "no-transaction-data"` | `exit=0`, then `0`, then `1` |
| 19 | `rm -rf apps/web/.next/dev; node apps/web/scripts/gifts-surface-check.mjs > "$TMPDIR/htv1d.txt"; echo "exit=$?"; tail -n 1 "$TMPDIR/htv1d.txt"` | `exit=0`; last line equal to the `OK H1-H..` line measured at T8 (H28 redirects, H2 `/travel` and `/travel/[id]`, the pin check all still pass) |
| 20 | `rm -rf apps/web/.next/dev; npm run build > "$TMPDIR/btv1d.txt" 2>&1; echo "exit=$?"; grep -c "ƒ /api/v1/" "$TMPDIR/btv1d.txt"; grep -E "ƒ /api/v1/places" "$TMPDIR/btv1d.txt" \| grep -vc 'members/\[id\]'; grep -c 'ƒ /api/v1/places/members/\[id\]' "$TMPDIR/btv1d.txt"` | `exit=0`; then R0 minus 6 (R0 from T9); then `0`; then `1` |
| 21 | SQL and source residue: `grep -rnE "place_visits\|place_plans\|place_plan_members\|trip_conversion_origins\|trip_fare_watch_origins\|plan_fare_watches" apps packages --include=*.ts --include=*.tsx --include=*.mjs --include=*.sql --exclude=*.test.ts --exclude=*.test.tsx --exclude-dir=node_modules --exclude-dir=.next \| grep -vE ':[0-9]+:\s*(//\|\*\|/\*\|#\|--)'; echo "grep-exit=$?"` then `grep -cE "CREATE TABLE (place_visits\|place_plans\|place_plan_members\|trip_conversion_origins\|trip_fare_watch_origins)\b\|CREATE FUNCTION place_plan_members_drop_memberless" db/schema.sql; grep -c "CREATE FUNCTION household_members_default_pin_color" db/schema.sql; grep -c "CREATE TRIGGER household_members_pin_color_default" db/schema.sql` | nothing and `grep-exit=1` (no non-comment source line names an old table); then `0`, `1`, `1` |
| 22 | Schema table list moved by exactly the five: `diff <(git show HEAD:db/schema.sql \| grep -oE '^CREATE TABLE [a-z_0-9]+' \| sort) <(grep -oE '^CREATE TABLE [a-z_0-9]+' db/schema.sql \| sort) \| grep -c '^<'; diff <(git show HEAD:db/schema.sql \| grep -oE '^CREATE TABLE [a-z_0-9]+' \| sort) <(grep -oE '^CREATE TABLE [a-z_0-9]+' db/schema.sql \| sort) \| grep -c '^>'` | `5` then `0` |
| 23 | Block S (scope guard) | prints nothing, then `grep-exit=1` |
| 24 | `git diff HEAD -U0 -- . ':!*.test.ts' ':!*.test.tsx' ':!plan' \| grep -E '^\+[^+]' \| grep -E "new Date\(\|Date\.now\|Date\.UTC\|console\.\|dangerouslySetInnerHTML"; echo "grep-exit=$?"` | nothing, `grep-exit=1` |
| 25 | `git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs\|sql\|json)$' \| grep -v 'fixtures/' \| xargs grep -nE '[0-9]{1,3}(,[0-9]{3})+\|\$[0-9]+[.,][0-9]'; echo "grep-exit=$?"` | nothing, `grep-exit=1` (the fixtures are read by hand at G3 for fabricated round values) |

### Command blocks
Block X (#5). A name exported by `placePlans.ts` or `places.ts` that no non-test file outside its own file uses must not stay exported.
```
for f in packages/contracts/placePlans.ts packages/contracts/places.ts; do
  [ -f "$f" ] || continue
  grep -oE '^export (const|function|type|interface) [A-Za-z0-9_]+' "$f" | awk '{print $3}' | while read n; do
    c=$(grep -rlw "$n" apps packages --include=*.ts --include=*.tsx --exclude=*.test.ts --exclude=*.test.tsx --exclude-dir=node_modules --exclude-dir=.next | grep -vxF "$f" | wc -l | tr -d ' ')
    [ "$c" = 0 ] && echo "DEAD: $f $n"
  done
done; echo "scan-done"
```
A stub that deletes nothing fails this (the old schemas have no outside importer once the old routes and components are gone).

Block Y (#6). Names that exist only for the old model; none may appear in any non-test source file, comments included. Each is bounded so a retained name (`PlacePlanPlace`, `travelPinTips`, `layoutPlanPins`) does not match.
```
NAMES='PlanWriteRequestSchema|PlansResponseSchema|PlanCreateResponseSchema|PlanDeleteResponseSchema|PlanVisitedResponseSchema|PlanTripWriteRequestSchema|PlanTripOptionSchema|TripPlacesSchema|PlanSchema|PlacePlan|PlanIdSchema|orderTripOptions|orderPlansForTrip|comparePlans|yearForMarkedVisit|PLAN_TRIP_OPTIONS_CAP|PlaceVisitPutRequestSchema|PlaceVisitPutResponseSchema|PlaceVisitDeleteResponseSchema|PlacesResponseSchema|plansForWho|groupPlans|hollowPins|visitPath|loadPlaces|loadPlans|loadTripOptions|loadTripPlaces|createPlan|replacePlan|deletePlan|markPlanVisited|setPlanTrip|putVisit|deleteVisit|PlacesBucketTabs|PlacesList|PlacesVisitCell|PlacePlans|PlacePlanForm|PlacePlanRow|TripPlaces|TripHeader|TripAddControl|TripForm'
grep -rnE "(^|[^A-Za-z0-9_])($NAMES)([^A-Za-z0-9_]|$)" apps packages --include=*.ts --include=*.tsx --include=*.mjs --exclude=*.test.ts --exclude=*.test.tsx --exclude-dir=node_modules --exclude-dir=.next; echo "grep-exit=$?"
grep -rnE "(^|[^A-Za-z0-9_])pinTips\(" apps packages --include=*.ts --include=*.tsx --exclude=*.test.ts --exclude=*.test.tsx --exclude-dir=node_modules --exclude-dir=.next; echo "grep-exit=$?"
```
Expected: nothing, `grep-exit=1`, nothing, `grep-exit=1`. (`TripsList` is deliberately absent: it stays. `PlacePlan` followed by a letter is a different identifier, so `PlacePlanPlace` is safe.)

Block Z (#7). The exports live code imports must still exist (each exactly once, outside tests).
```
for n in PlaceKindSchema isPlaceInCatalog placeLookup PIN_PALETTE PinColorSchema PlaceCountsSchema PlaceMemberPatchRequestSchema PLACE_MAP_VIEWS PLACE_KINDS parsePlanDate formatPlanDate planPlaceLabel tripPeriodBounds tripHasEnded normalizePlanName PLACE_PLAN_NAME_MAX; do
  printf '%s=%s\n' "$n" "$(grep -rlE "export (const|function|type|interface) $n\b" packages/contracts --include=*.ts --exclude=*.test.ts | wc -l | tr -d ' ')"
done | grep -v '=1$'; echo "grep-exit=$?"
```
Expected: nothing, `grep-exit=1`. A deletion that over-reaches (removes `parsePlanDate`, which `fares.ts` needs) fails here and in #1.

Block C (#11). Applies every migration (TV1d included), reverts TV1d, seeds, checksums, runs the header's own BACKUP lines, re-applies TV1d, checks.
```
UC=postgresql://localhost/b8_tv1d_conv; PC="psql -d b8_tv1d_conv -v ON_ERROR_STOP=1 -Atq"
MIG=$(ls migrations/1794800000000_*.sql)
dropdb --if-exists b8_tv1d_conv; createdb b8_tv1d_conv
DATABASE_URL=$UC npx node-pg-migrate up -m migrations >/dev/null; echo "up1=$?"
DATABASE_URL=$UC npx node-pg-migrate down 1 -m migrations >/dev/null; echo "down1=$?"
$PC -f apps/web/lib/travel/fixtures/tv1d-seed.sql >/dev/null; echo "seed=$?"
$PC -f apps/web/lib/travel/fixtures/tv1d-checksums.sql > "$TMPDIR/tv1d-old-before.txt"
$PC -f apps/web/lib/travel/fixtures/tv1d-keep-checksums.sql > "$TMPDIR/tv1d-keep-before.txt"
BACKUP_DIR="$TMPDIR/tv1d-bk"; rm -rf "$BACKUP_DIR"
grep -E '^-- BACKUP: ' $MIG | sed 's/^-- BACKUP: //' | DATABASE_URL=$UC BACKUP_DIR="$BACKUP_DIR" bash -e >/dev/null; echo "backup=$?"
for t in place_visits place_plans place_plan_members trip_conversion_origins trip_fare_watch_origins; do printf '%s=%s\n' $t "$(wc -l < "$BACKUP_DIR/$t.csv" | tr -d ' ')"; done
DATABASE_URL=$UC npx node-pg-migrate up 1 -m migrations >/dev/null; echo "up2=$?"
$PC -f apps/web/lib/travel/fixtures/tv1d-keep-checksums.sql > "$TMPDIR/tv1d-keep-after.txt"
diff "$TMPDIR/tv1d-keep-before.txt" "$TMPDIR/tv1d-keep-after.txt"; echo "keep-diff=$?"
$PC -c "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r','p') and c.relname in ('place_visits','place_plans','place_plan_members','trip_conversion_origins','trip_fare_watch_origins')"
$PC -c "select count(*) from pg_proc where proname = 'place_plan_members_drop_memberless'"
$PC -c "select count(*) from pg_class where relkind in ('i','S') and relname ~ '^(place_visits|place_plans|place_plan_members|trip_conversion_origins|trip_fare_watch_origins)'"
$PC -c "select (select count(*) from information_schema.columns where table_name = 'household_members' and column_name = 'pin_color')||'|'||(select count(*) from pg_trigger where tgname = 'household_members_pin_color_default' and not tgisinternal)||'|'||(select count(*) from pg_proc where proname = 'household_members_default_pin_color')"
$PC -c "select count(*) from pg_class where relkind = 'r' and relname in ('trips','trip_places','trip_members','trip_lines','trip_charges','trip_dismissals','trip_fare_watches','fare_checks','fare_deals','fare_deal_notices','fare_settings','fare_search_usage','household_members')"
$PC -c "select count(*) from trips where name = 'ZQTV Trip'"
```
Expected, in order (16 lines): `up1=0`, `down1=0`, `seed=0`, `backup=0`, `place_visits=4`, `place_plans=3`, `place_plan_members=4`, `trip_conversion_origins=2`, `trip_fare_watch_origins=2`, `up2=0`, `keep-diff=0`, `0`, `0`, `0`, `1|1|1`, `13`, then `1`. (The CSV line counts are header plus rows from the fixture. `keep-diff=0` proves no retained row changed, including the fare tables; a migration with `CASCADE` or an extra drop fails it or the `13`. A stub migration that drops nothing fails the three zeros. One that also drops the pin-colour function fails `1|1|1`.)

Block D (#12). The Down gives back the exact structure, compared with a database that never ran TV1d.
```
N=$(ls migrations | grep -c '^[0-9]')
dropdb --if-exists b8_tv1d_ref; createdb b8_tv1d_ref
DATABASE_URL=postgresql://localhost/b8_tv1d_ref npx node-pg-migrate up $((N-1)) -m migrations >/dev/null; echo "ref-up=$?"
dropdb --if-exists b8_tv1d_dn; createdb b8_tv1d_dn
DATABASE_URL=postgresql://localhost/b8_tv1d_dn npx node-pg-migrate up -m migrations >/dev/null; echo "dn-up=$?"
DATABASE_URL=postgresql://localhost/b8_tv1d_dn npx node-pg-migrate down 1 -m migrations >/dev/null; echo "dn-down=$?"
for db in ref dn; do
  pg_dump -s -d b8_tv1d_$db -t place_visits -t place_plans -t place_plan_members -t trip_conversion_origins -t trip_fare_watch_origins | grep -vE '^\\(un)?restrict ' > "$TMPDIR/tv1d-$db.sql"
  psql -d b8_tv1d_$db -Atc "select md5(pg_get_functiondef('place_plan_members_drop_memberless'::regproc))" >> "$TMPDIR/tv1d-$db.sql"
done
diff "$TMPDIR/tv1d-ref.sql" "$TMPDIR/tv1d-dn.sql"; echo "struct-diff=$?"
grep -c 'CREATE TABLE' "$TMPDIR/tv1d-dn.sql"
```
Expected: `ref-up=0`, `dn-up=0`, `dn-down=0`, `struct-diff=0`, `5`. (The `5` makes a Down that recreates nothing fail even if both dumps were empty.)

Block E (#13). Restore from the backups with the header's own RESTORE lines, on the database block C left (TV1d applied). Run immediately after block C.
```
UC=postgresql://localhost/b8_tv1d_conv; PC="psql -d b8_tv1d_conv -v ON_ERROR_STOP=1 -Atq"
MIG=$(ls migrations/1794800000000_*.sql); BACKUP_DIR="$TMPDIR/tv1d-bk"
DATABASE_URL=$UC npx node-pg-migrate down 1 -m migrations >/dev/null; echo "down2=$?"
$PC -c "select (select count(*) from place_visits)+(select count(*) from place_plans)+(select count(*) from place_plan_members)+(select count(*) from trip_conversion_origins)+(select count(*) from trip_fare_watch_origins)"
grep -E '^-- RESTORE: ' $MIG | sed 's/^-- RESTORE: //' | DATABASE_URL=$UC BACKUP_DIR="$BACKUP_DIR" bash -e >/dev/null; echo "restore=$?"
$PC -f apps/web/lib/travel/fixtures/tv1d-checksums.sql > "$TMPDIR/tv1d-old-after.txt"
diff "$TMPDIR/tv1d-old-before.txt" "$TMPDIR/tv1d-old-after.txt"; echo "restore-same=$?"
$PC -c "select (select max(id) from place_plans) <= (select last_value from place_plans_id_seq) and (select max(id) from place_visits) <= (select last_value from place_visits_id_seq)"
DATABASE_URL=$UC npx node-pg-migrate up 1 -m migrations >/dev/null; echo "up3=$?"
```
Expected: `down2=0`, `0` (the recreated tables are empty: the Down restores no data), `restore=0`, `restore-same=0` (every old row, timestamps included, is back byte for byte), `t` (the sequences were moved past the restored ids), `up3=0`. This is the executable form of the rollback story.

Block S (#23), scope guard.
```
git status --porcelain | awk '{print $NF}' | grep -vE '^(plan/|migrations/1794800000000_[a-z_]+\.sql$|db/schema\.sql$|packages/contracts/|apps/web/(app/(api/v1/(places|trips|travel|fares)/|travel/)|components/|lib/(places/|travel/|placesStore\.ts$|placePlansStore\.ts$|fareWatchStore\.ts$|giftSurfaceRegistry\.ts$|[A-Za-z]+(Ui|Wiring|Fill)\.test\.ts$|placePlans[A-Za-z]*\.test\.ts$)))'; echo "grep-exit=$?"
```
Any other changed path is a G0 amendment, not a silent edit. Changes under `app/travel/` and `lib/travel/` other than import lines, deletions of old-model tests and the three new fixtures are reviewed line by line at G3.

### Named test cases
Dates are literals or SQL `CURRENT_DATE`; nothing reads a JS clock. Every case seeds what it asserts on, names are `ZQTV ...`, and cleans up. They run on the migrated-to-HEAD throwaway database, which has no old table.
**Integration, `app/api/v1/travel/travelRetire.test.ts` (new).**
- **TV1d-R1 (old tables gone).** `to_regclass` is null for each of the five tables and for `place_plan_members_drop_memberless` as a function; `household_members.pin_color` exists and a member inserted without a colour gets a palette key (the trigger survived).
- **TV1d-R2 (old routes gone).** None of the six removed route files exists; the `ROUTES` registry has no entry for them; the members route file does.
- **TV1d-R3 (item lifecycle without the old model).** Create an item with two places (one typed name inside a country), two members and a day period; read it; patch places and members wholesale; delete it. Each answer matches TV1a's behaviour; no query touches an old table (the database has none, so a stray query fails the case).
- **TV1d-R4 (map).** `GET /api/v1/travel/map` for a past item and an upcoming item answers a visited and a planned fact; counts per member; member order by id.
- **TV1d-R5 (pending and went).** An item made pending by direct insert answers upcoming and the map shows planned; PATCH `{ "went": true }` clears it and the map shows visited.
- **TV1d-R6 (fare watch).** PUT a watch on a dated upcoming item, re-PUT it (an upsert; checks and deals stay), GET it, DELETE it; a watch on an undated item is refused with the TV1c sentence. Re-PUT keeps its checks (this replaces the removed origin-row case).
- **TV1d-R7 (picker and badge).** The transaction-sheet Trip picker lists a dated item and an undated item (dated first); the badge SQL returns the item's first letter for a linked Travel charge; a gift-masked charge stays out of the item's figures (negative control for eligibility).
- **TV1d-R8 (home airports).** `GET`/`PUT /api/v1/fares/settings` still work (it imports `placesResponses`), with the same caller rules.
- **TV1d-R9 (no old surface in the page loads).** The `/travel` and `/travel/[id]` page modules import none of the removed stores or components (source scan over `app/travel/**` and `lib/travel/**` for the Block Y names, tests excluded).
**Integration, `app/api/v1/places/members/members.test.ts` (new).** PL1-I8 (PATCH sets a palette colour, refuses one another member holds, changes nothing else), PL1-I9 (a member inserted with no colour gets the first free key, and still a key, never NULL or an error, when all 8 are held), the unknown-colour database CHECK from PL1-I10, and the PATCH route's auth cases (no credential 401; read-scope token 403 `INSUFFICIENT_SCOPE`) — each carried over from `places.test.ts` with its assertions and id.
**Unit.** The retained map, fill, pin-layout and params cases (`placesMap.test.ts`, `placesFill.test.ts`, `travelPage.test.ts`, `travelPageUi.test.ts`, `tripFareUi.test.ts`, `pinTips`' tooltip-shape cases that use facts) stay and pass.

## Negative controls
| # | Rule | Input that must be rejected or excluded | Asserted by |
|---|---|---|---|
| 1 | Exactly the five old tables go | Any retained table dropped or altered; `CASCADE` in the migration | #10 (`cascade` count `0`), #11 (`keep-diff=0`, `13`) |
| 2 | The pin-colour column, function and trigger survive (they were born in the places migration) | A migration that drops them with the place tables | #11 `1|1|1`, #21 (schema.sql), TV1d-R1, members.test |
| 3 | The Down restores structure, not data | A Down that recreates nothing, or recreates different constraints | #12 `struct-diff=0` and `5`, #13 `0` |
| 4 | The header's backup and restore lines work as written | A header whose lines fail, miss a table, or restore out of foreign-key order | #10 (`6`, `7`), #11 `backup=0` and the five line counts, #13 `restore-same=0` |
| 5 | Restored data does not collide with new ids | Sequences left at 1 | #13 `t` |
| 6 | Old-model names do not survive in source | Any Block Y name in a non-test file | #6 |
| 7 | Live exports are not over-deleted | `parsePlanDate`, `formatPlanDate`, `planPlaceLabel`, `tripHasEnded`, `tripPeriodBounds`, `normalizePlanName`, `PLACE_PLAN_NAME_MAX` removed | #7, #1, #2 |
| 8 | No dead export is left behind | An export with no outside non-test importer | #5 |
| 9 | Retained components are not deleted by pattern | `FareWatch*`, `TripFareLine`, `FareDealsCard`, `PlacePlanPlace`, `TripsList` gone | #9, #1 |
| 10 | The six old routes are gone and unregistered, the PATCH route stays | A leftover route file or registry row | #8, #18, #20, TV1d-R2 |
| 11 | No old table is read by any code path | A surviving query against a dropped table | #15 on a database without them, #21 |
| 12 | The old assertions about retained things are not lost | PL1-I8, PL1-I9, CHECK on colours, PATCH auth | #16 (members.test.ts), #4 |
| 13 | Nothing else in the repository changed | A changed path outside the guard | #23 |
| 14 | No visible change | A moved redirect, page or copy | #19 (H28, H2), #17 |
| 15 | No money figure, clock or console enters | Added line matching the patterns | #24, #25 |
| 16 | The ledger is not touched | Fare and trip money columns | #11 `keep-diff=0` |

## Evidence required
- The #11 to #13 console output (echo lines, counts, diffs), pasted into GATES.md, with the three checksum files and their empty diffs.
- The `grep -n '^-- BACKUP: \|^-- RESTORE: ' $MIG` listing, pasted, so the owner's command is reviewable.
- A table in the implementer's report of every file deleted, with the importer search (Grep command and its empty result) that justified it, and every removed assertion with its reason (Q5, Non-goals).
- The #20 route counts (R0, R0 minus 6) and the `ƒ /api/v1/places/members/[id]` line.
- A before/after listing of `packages/contracts/placePlans.ts` and `places.ts` exports from the guardian, each kept name tagged with its live importer.
- At G4, in GATES.md: the owner's own message confirming the backups ran, and the orchestrator's read-only server check that each CSV exists and that its line count minus one equals the live `count(*)` of its table at that moment.

## Failure modes to test
1. **Over-deletion.** A helper deleted with `placePlans.ts` that `fares.ts`, `trips.ts`, `travel.ts`, `TripItemForm` or `FareWatchDialog` imports; or `FareWatch*` deleted because TV1b's EVIDENCE called them unreferenced (TV1c made them live). #1, #2, #7, #9.
2. **The pin-colour trigger dropped with the places migration's tables.** Newly added household members then get no colour and the insert fails (`pin_color` is NOT NULL). #11 `1|1|1`, R1.
3. **`DROP ... CASCADE` silently removing a retained object** (a foreign key from `trip_places` or a view). #10, #11.
4. **Down that is not the inverse** (missing the deferred memberless trigger, the unique expression index, `place_plans_trip_id_fkey ON DELETE SET NULL`, the `lower(place_name)` index). #12.
5. **Restore order and ids.** Members restored before plans (foreign-key error); sequences not advanced so the next insert collides. #13.
6. **A test that still touches an old table** (`DELETE FROM place_plans` cleanup in `travelPage.test.ts`; the origin-row case in `tripFareWatch.test.ts`), failing only on a database that has none. #15.
7. **Weakened survivors.** A trimmed Ui test loses a map, fill or pin-layout assertion; the moved PL1 cases lose their ids. #4, #16, G3 diff review.
8. **Map regression.** `PlacesMap` loses its facts path while removing the plans path; pins vanish on `/travel`. #17, #19 (the HTTP script asserts at least one pin).
9. **Registry drift.** A removed route left in `giftSurfaceRegistry.ts` (wiring test W4 fails) or the members row deleted by pattern. #18.
10. **Comment and docs rot.** The `fareWatchStore.ts` comment on the origin-row cascade rule and `placesResponses.ts` text still describe plans; Block Y and #21 catch names, the reviewer reads the comments. The upsert-on-`trip_id` behaviour itself stays (a re-PUT must keep checks and deals).
11. **Deploy race.** Migration lands while an old release's old routes are still served; harmless because no UI calls them, but a request to a removed table during the window returns 500 not 404. Accepted; stated so nobody reads it as a bug.
12. **Mid-migration lock.** The drops wait on a lock held by the daily scheduler or the loyalty poll; the migration must not hold another table's lock longer than the drop itself (no table rewrite, no data scan beyond the notice's counts).
13. **Backups not taken.** Nothing in code can know. The control is the Rollout.

## Rollout (orchestrator; the push waits for the owner)
1. Commit TV1d on local `main` after G4. **Do NOT push.** The server polls `main` and deploys, running the migration, a few minutes after CI is green, so a push is a drop.
2. The orchestrator builds ONE `!`-prefixed ssh command from the migration's `-- BACKUP: ` lines (as shown by #10's listing): it sets `DATABASE_URL` from the server's `apps/web/.env.local`, sets `BACKUP_DIR` to a directory outside the repository on the server (for example under the owner's home), and runs the six lines. It hands that command to the owner and says what each CSV is.
3. The owner runs it and says so in a message. The orchestrator then checks read-only over ssh (reads are allowed): five CSV files exist, and each file's line count minus one equals the live row count of its table at that moment. It records both in GATES.md.
4. Only after step 3 does the orchestrator ask for or use the owner's go-ahead to push. If any count differs, the owner re-runs the backup first.
5. After the deploy: read-only check that the five tables are absent, that `trips` and `household_members` counts are unchanged from step 3, and that `/travel` loads.

## Rollback
- **Before pushing:** `git reset` of the local TV1d commit; the dev database is rolled back with `npm run migrate:down` (the Down recreates the empty tables). Nothing was deployed.
- **After the deploy:** the old tables' data exists only in the CSV backups. To go back: revert the TV1d application code (git), run `npm run migrate:down` on the host (recreates the five tables, the function and the trigger, empty), then run the migration header's `-- RESTORE: ` lines with the same `DATABASE_URL` and `BACKUP_DIR`. The restored rows are the snapshot taken at step 3; nothing done in the new Travel model after that is in them.
- **What does NOT come back by any means:** old rows created or changed after the backup (there are none from the UI, since no page writes them after TV1b); and the pre-TV1a application, whose pages and routes were removed in TV1b and TV1d. Stepping below TV1d to TV1c's and TV1a's Downs is mechanically possible and acts on whatever was restored; their headers say what they lose.
- The CSV backups stay on the server outside the repository and are never committed; the owner decides when to delete them.

## Amendments at G0 (orchestrator)
- **A0a (#10 hygiene).** The `household_members` count in #10 counts NON-comment lines only:
  `grep -v '^\s*--' $MIG | grep -c 'household_members'` gives `0`. Header prose may name the table.
- **A0b (owner defaults).** Owner pre-authorised the drop (ITEM D15) and the push once G3 passes, subject
  to the Rollout: the push waits for the owner's backup confirmation and the orchestrator's read-only CSV
  count check. Open questions take their defaults: both provenance tables drop now; `GET /api/v1/places`
  is removed.
- **A0c (server path, checked 2026-12-26).** The server's `DATABASE_URL` comes from
  `~/b8/apps/web/.env.local` and `psql` from `~/opt/pg16/bin` (used successfully for the TV1a–TV1c live
  checks this session).
- **A1 (G1 return, orchestrator).** (a) #10's two hygiene counts run on the Up part only:
  `sed '/^-- Down Migration/,$d' $MIG | grep -ciE cascade` and `... | grep -v '^\s*--' | grep -c household_members`
  give `0`, `0` (the structurally identical Down legitimately names `household_members ... ON DELETE
  CASCADE`). (b) Order changes: the migration and `db/schema.sql` freeze now (G1a). The implementer then
  does all of apps/web against UNTRIMMED contracts (old exports simply become dead; Block X is not run
  yet), re-homing `planIsPast` / the `PlacePlan` type uses out of the kept `lib/places/planPins.ts`. Then
  G1b: lease reopens, contract-guardian trims packages/contracts using the orchestrator's Block X dead-export
  output and the guardian's own list in CONTRACT.md "## TV1d"; the orchestrator performs any file deletions
  the guardian names (it cannot delete). Then the implementer re-runs every acceptance command.
- **A2 (implementer pass rulings).** (a) #2 keeps the filter every earlier gate used:
  `... | grep "error TS" | grep -v "\.test\.ts" | grep -v " 2\.ts" | wc -l` gives `0`. Contract test files
  never type-checked under the contracts tsconfig (no Node types: 32 pre-existing errors at HEAD with no
  contracts file changed); they are type-checked by running them (#4). (b) #21's first grep excludes
  `--exclude-dir=fixtures` (T10's fixtures must name the old tables, as #25 already excludes them).
