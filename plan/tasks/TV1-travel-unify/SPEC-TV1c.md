# TV1c-travel-fare-watch — fare watch hangs off a travel item
**Roadmap item:** outside ROADMAP.md §5. Sub-task TV1c of TV1-travel-unify. Owner decisions D1–D14 (`plan/tasks/TV1-travel-unify/ITEM.md`), TV1a's SPEC.md with amendments A0a–A2 (notably Q5, Q9, Q12) and CONTRACT.md, and TV1b's SPEC-TV1b.md (Q9, A0b) stand and are not reopened. FW1's rules (`plan/tasks/FW1-fare-watch/SPEC.md`: planner, cadence, deals, cap, push) stand and are not reopened.
**Status:** DRAFT for G0
**Author:** spec-writer (persisted verbatim by the orchestrator)
**Tier:** Full (migration, contract change, outbound surface).

## Goal
After TV1c a fare watch belongs to a travel item (a `trips` row), not to a planned visit. On `/travel/[id]` an upcoming item with a day or a month gets the full fare control back: start a watch (destination airports, nights, optional target price), edit it, turn it off, see the history and open deals, and follow "Open in Google Flights". The daily step, the stale-deal close, the deals card in the dashboard bell, the content-free push, the monthly cap (`FARE_WATCH_MONTHLY_CAP`) and the `SERPAPI_KEY` behaviour work exactly as before, but read watches by item. Home airports stay as they are. The plan-keyed key is gone from the schema: `plan_fare_watches` becomes `trip_fare_watches` keyed by `trip_id`, and `fare_checks` and `fare_deals` carry `trip_id`, not `plan_id`. Every watch that TV1a mapped to an item keeps its checks, deals, notices and search keys. Every watch that was not mapped (superseded by Q12/F2, or on a plan that became no item) is deleted with its checks, deals and notices. The control is never dead: where a watch cannot be saved (year period, undated, past, `went`, date passed) the page shows no form and says why.

## Non-goals
Enforced as defects.
- No change to FW1's rules. The following keep their behaviour and tests, adapted only for the key: the planner `planFareSearches` for a day or month date, `fareSearchKey`, cadence (`fareCadenceDays`, `fareCheckDue`), `decideFareDeals`, the search order (outbound day, then id, then search key), the cap and its atomic reserve, the advisory lock, `parseSerpResponse`, `searchFares` (`lib/fares/serpApi.ts`), `fareSearchUrl`, `fareDealPhrase`, `formatFarePrice`, the horizon, `FARE_HISTORY_LIMIT`.
- No new environment variable. `SERPAPI_KEY` and `FARE_WATCH_MONTHLY_CAP` are read only in `lib/fareWatch.ts`, as today.
- No change to home airports: `fare_settings`, `GET/PUT /api/v1/fares/settings`, `FareHomeAirports` and its place on `/travel` stay byte-identical (`apps/web/app/api/v1/fares/settings/route.ts` and `FareHomeAirports.tsx` are not in the diff).
- No change to the push: the same `sendWebPush('normal', userId)` call with exactly two arguments, no place, price, airport or trip name in the payload, opening `/dashboard`.
- No derivation of destinations from the item's places. Destinations are typed airport codes, as today. No derivation of nights from the item's end date. `nights` and `targetPrice` belong to the watch and are never rewritten by an item edit.
- No watch for a flight in Nights & Miles, no change to any loyalty table or page, no per-member passenger names, no multi-city search.
- No change to how an item's money is computed (budget, estimate, actual, roll-up, suggestions). A fare is never a trip charge, a line or a ledger row. No ledger table is read or written by any fare code (acceptance #15).
- No TV1d work: `place_plans`, `place_plan_members`, `place_visits`, the old plan and visit routes, the `/api/v1/places` shape, `PlacePlan*`, `Places*` components and the old Ui tests stay, except the exact edits named under "Old model residue" below. No new drop of any `place_*` table.
- No live outbound call in any test. Every test that reaches the daily step passes a stub `fetch` through `runFareWatchDaily({ fetch, apiKey, cap })`, and replaces `globalThis.fetch` for the test as `fareRun.test.ts` does today. No `SERPAPI_*` in the gate shell (T5).
- No redesign of `/travel` or `/travel/[id]` beyond the fare block. No change to the Upcoming/Past lists, the map, the chips or the roll-up.
- No JS clock (`new Date(`, `Date.now`, `Date.UTC`) and no `console.` in any added non-test line. Today is Postgres `CURRENT_DATE` read inside the deciding statement, or a `today` string passed to a pure function.
- No real airport list, itinerary, price, key or name in a tracked file: fixtures use `ZQTV` names and fabricated three-letter codes from the contract's own examples (`ATL`, `JFK`, `HND`, `NRT`, `LIS`, `MAD`, `BER`, `FCO`). No money figure in any tracked file (AGENTS.md); fixture prices and targets are small round integers chosen by the implementer and quoted nowhere.

## Decisions made by this spec (each defended)
- **Q1, re-key in place; no second table.** `plan_fare_watches` is renamed `trip_fare_watches` and its primary key becomes `trip_id` (FK to `trips(id)` ON DELETE CASCADE). `fare_checks` and `fare_deals` carry `trip_id` in place of `plan_id`; the one-open-deal partial unique index becomes `(trip_id, kind, search_key) WHERE closed_at IS NULL`; the history index becomes `(trip_id, search_key, checked_at DESC, id DESC)`. Defence: the check, deal and notice rows keep their ids, so every deal id, notice and search key survives with no copy step. A new table would mean copying five tables and mapping ids. The table and column names above are the observable contract the acceptance commands use; how the migration reaches them is the guardian's.
- **Q2, watches without an item are deleted.** A watch whose `trip_id` is NULL when the migration runs is deleted, with its checks, deals and notices. That covers the W3-style row superseded by TV1a Q12/F2, a watch on an orphan plan (no item exists), and any watch created through the old plan route after TV1a (the old UI never rendered a way to start one, but the route existed). Defence: TV1a Q12 already merged a superseded watch's destinations into the survivor, and leaving it would make the daily step search the same trip twice (the overlap TV1a nit N4 records). Prod has 0 watches (checked 2026-12-26). The migration header carries `\copy` backups of the watch, check, deal and notice rows and a count query the owner runs first.
- **Q3, which date feeds the search.** Item period precision `day`: the outbound day is the item's start day, and the return is the start plus the watch's `nights`; the item's end day is not used. Precision `month`: the 7th, 14th and 21st of the item's START month (a month period spanning several months searches only its first month). Precision `year`, and an undated item: no search, never an error. The planner keeps its existing rules for a day or month date (only days strictly after today and within 330 days are searched).
- **Q4, who feeds the search.** `adults` is the number of `trip_members` rows of the item, counted by a scalar subquery or equivalent, never a JOIN against `trip_places` (a join multiplies rows), clamped by the planner to 1..9. An item with no member searches as 1 adult. The members of an item are household data, equal for both users.
- **Q5, "watchable".** An item is watchable when ALL hold: its period is `day` or `month`; `tripIsPast(item, today)` (the TV1a contract rule, `packages/contracts/travel.ts`) is false; `needsConfirm` is false. So a past, `went`, undated, year, or "Did you go?"-pending item is not watchable. A watchable item may still have no current search (the month's dates have passed, or everything is beyond the horizon); that is not an error.
- **Q6, refusals of `PUT`, in this order, each 400 `INVALID_INPUT` with a fixed sentence, nothing stored.**
  (1) the item does not exist: 404 `NOT_FOUND`;
  (2) period undated or precision `year`: `Fare watching needs a trip with a day or a month.`;
  (3) not watchable for another reason (past, `went`, `needsConfirm`): `This trip is already in the past.`;
  (4) a destination equal to a stored home airport: `A destination cannot also be a home airport.` (unchanged text).
  A malformed id: 400 `The trip id is not valid.` A body that is not the strict `FareWatchRequestSchema` shape: 400 with FW1's existing body sentence (it never echoes the schema's issue). `DELETE` is allowed in every state and idempotent (`removed:false` for no watch and for an absent item, as today). `GET` is allowed in every state.
- **Q7, a watch outlives a state change but searches stop.** When an item becomes past, `went`, undated, year or `needsConfirm`, or loses all current searches, its watch row, checks and history stay (turn it back and it resumes); the planner gives no current search, so the stale-deal close closes every open deal and the daily step sends nothing for it. An item's deals appear on the dashboard card and in a push only while the item is watchable (Q9).
- **Q8, lineage continuity.** For a watch that TV1a mapped one-to-one (same date, same member set, same home airports) the stored `search_key` of every existing check equals the key the new item-based planner produces for that item today. Where an item has more members than the plan had (several plans merged into one trip) the keys start a new lineage; this is accepted (TV1a Q12). The migration rewrites no `search_key`, price, date, status, timestamp or deal row beyond the key column.
- **Q9, deals card, push, summaries, detail.** `loadFareDealAlerts` returns open deals only of watchable items, newest first by `(opened_at, id)`, each with the ITEM NAME as `placeLabel`, the price, the kind and whole days since the opening check; `FareAlertDeal.planId` becomes `tripId`, and the card's Open link goes to `/travel/<tripId>` of the NEWEST deal (not `/travel`). `pendingFareNotices` leaves out deals of non-watchable items. `loadFareSummaries` is keyed by the trip id as text. `loadFareWatchDetail(tripId)` returns null only when the item does not exist.
- **Q10, routes.** New `GET/PUT/DELETE /api/v1/trips/[id]/fare-watch` (id validated by `TripIdSchema`), same body, same envelopes, same caller rules as the FW1 route (401 with no credential; a read-scope token 403 `INSUFFICIENT_SCOPE` on PUT and DELETE, allowed on GET; caller resolved first, then id, then body, then store). The route `/api/v1/places/plans/[id]/fare-watch` is removed (it cannot work after the re-key); a request to it is a framework 404. `PUT` answers `{ watch: { tripId, destinations, nights, targetPrice } }`.
- **Q11, item edits close stale deals at once.** A `PATCH /api/v1/trips/[id]` that changes the period, `went`, `memberIds` (so the passenger count) or `places` of an item with open deals closes every open deal of that item whose search key is no longer current, in the same transaction as the edit (as a watch write and a home-airports write do today). Deleting the item removes watch, checks, deals and notices by cascade. The daily step still closes stale deals first and again before the push.
- **Q12, page states of the fare block on `/travel/[id]`** (the page decides nothing: the server's summary, settings and the item decide).
  S1 watchable, no watch: one button `Watch fares` (`data-fare-open="<tripId>"`).
  S2 watchable, watched: the fare line (price and age, or `No fare yet`; the word `Deal` while a deal is open; `Last check failed`; the same words and format TV1b's line shows) and one button `Fares`; the dialog has the form (destinations, nights, target), Save, Turn off with confirmation `Turn off and delete this trip's fare history?`, Open deals, History with `Open in Google Flights` links.
  S3 upcoming item with precision `year`, no watch: no button, the sentence `Fare watching needs a trip with a day or a month.`
  S4 not watchable (or year) but WATCHED: the fare line and a `Fares` button whose dialog shows history, deals and Turn off only, no form and no Save (a Save there would be refused: a dead control).
  S5 `needsConfirm` item with no watch, and every item on the Past tab: no fare block, nothing.
  When the server holds no key the dialog says `Fare watching is not set up on the server.`; with no home airports `Set your home airports first.`; in both a watched item still offers Turn off (FW1 A3g). When the settings or summary read fails the fare block draws nothing and the rest of the page renders. `/travel` keeps `FareHomeAirports`.
- **Q13, old model residue (exact edits allowed).** `PlacePlanRow.tsx` and `PlacePlans.tsx` stop rendering `FareWatchSummary` and drop their `fare`/`fares` props (they are unreferenced by any page; a plan-keyed fare control cannot exist). Any `placePlans*Ui.test.ts` assertion that is about the removed fare prop is removed or re-pointed, listed one by one in GATES.md, and no other assertion is touched. `fareWatchUi.test.ts`, `fareWatch.test.ts` (moved to the trips folder), `fareRun.test.ts`, `travelPage.test.ts`, `travelPageUi.test.ts` and `app/api/v1/travel/travelPage.test.ts` are edited to follow the key, each diff reviewed: no assertion deleted or weakened.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/1794700000000_trip_fare_watch.sql` (new) | Rename `plan_fare_watches` to `trip_fare_watches` and re-key by `trip_id` (PK, FK `trips(id)` ON DELETE CASCADE); `fare_checks.trip_id` and `fare_deals.trip_id` replace `plan_id`; indexes per Q1; delete unmapped watches with checks, deals, notices (Q2); keep every other row and column; header with `\copy` backups and the pre-run count query; Down restores the TV1a shape: the mapped watches get their original `plan_id` back (same pairs as before the Up) with checks, deals and notices re-attached, and the unmapped rows deleted by the Up are NOT restored (documented loss) | **breaking (controlled)**: a table, its primary key and two foreign-key columns change; every consumer is in this repo and is updated here |
| `db/schema.sql` | in step with the migration | breaking (controlled) |
| `packages/contracts/fares.ts` | `FareWatchSchema.planId` becomes `tripId`; `FareAlertDealSchema.planId` becomes `tripId`; `FareSummariesSchema` key is a trip id; `planFareSearches` returns `{ overlap:false, searches:[] }` (no throw) for a year date (`'YYYY'`) and for a null date, still throws `RangeError` on any other malformed `planDate`; doc comments say trip, not plan; no import added | breaking (controlled) |
| `apps/web/lib/giftSurfaceRegistry.ts` | row `app/api/v1/trips/[id]/fare-watch/route.ts` `no-transaction-data`; the `places/plans/[id]/fare-watch` row removed | additive + removal of a removed route |
| `packages/contracts/fares.test.ts` | cases TV1c-C1 to C5 | additive |
| any other contract file, `trips.ts`, `travel.ts`, `places.ts`, `placePlans.ts` | none | none |

Contract-guardian authors: the migration, `db/schema.sql`, and the `fares.ts` schema/type/planner changes above. The implementer writes the stores, routes, components, fixtures and tests (including `fares.test.ts`).

## Conventions this task must honor
- **Sign:** every fare amount is a positive whole number of US dollars (1 to 99999) exactly as the source gave it, never negative, never zero; `price` is NULL when no fare was obtained and renders `No fare yet`, never `$0`. No ledger amount is read; no amount is created, summed, converted, negated or rounded by this task. A target is a strict threshold: a fare strictly below it is a deal (unchanged).
- **Rounding:** none. Integers throughout.
- **Landscape and exclusions:** not applicable. No ledger row is read or written; `operational`/`capital`, `hidden` and `exclude_from_budget` are never consulted. The deals card and the fare block are `no-transaction-data` and household-wide (same for both users).
- **Null semantics:** an undated item and a year item have no search and show the Q12 sentence or nothing, never a wrong date, never `NaN`. No fare yet is `null` price and `null` age together. An item with no watch has `watch: null`, empty lists, never an empty watch.
- **Time:** every "today", "past", "age" and "days to outbound" decision uses Postgres `CURRENT_DATE` inside the deciding statement, or a `today` string passed to a pure function. Fixtures and tests derive dates from SQL `CURRENT_DATE` plus fixed day offsets or literal `2099` dates; no test reads a JS clock.
- **Ordering:** "latest" is always `(checked_at DESC, id DESC)` written out in each read (append-only table, no insertion-order assumption). Run order: outbound day, then trip id ascending, then search key in byte order.
- **Access:** as Q10. No new error code.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Postgres on the default local socket | **yes** | existing | `psql -d postgres -Atc "select 1"` gives `1` | G0 |
| T2 | `node-pg-migrate` accepts a count: `up 1` and `down 2` | **yes** | existing | on a scratch DB: `dropdb --if-exists b8_tv1c_probe; createdb b8_tv1c_probe; DATABASE_URL=postgresql://localhost/b8_tv1c_probe npx node-pg-migrate up 1 -m migrations >/dev/null; echo "exit=$?"` gives `exit=0`; then `dropdb b8_tv1c_probe` | G0 |
| T3 | Scratch DBs `b8_tv1c_conv` and `b8_tv1c_throwaway`; integration guard accepts any name but the real one | **yes** | acceptance #5 and #9 create them | `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_tv1c_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/trips/trips.test.ts); echo "exit=$?"` gives `exit=0` after #9 | G1 |
| T4 | Unit config includes `lib/**/*.test.ts` and `../../packages/contracts/**/*.test.ts`; integration config only `app/api/v1/**/*.test.ts` | **yes** | existing | `grep -c "app/api/v1/\*\*/\*.test.ts" apps/web/vitest.integration.config.mts` gives `1` | G0 |
| T5 | No `SERPAPI_*`, `FARE_WATCH_*`, `VAPID_*`, `ANTHROPIC_*` in the gate shell | **yes** | n/a | `env \| grep -cE '^(SERPAPI_\|FARE_WATCH_\|VAPID_\|ANTHROPIC_)'` gives `0` | G0 |
| T6 | Fixtures created by the implementer: `apps/web/lib/travel/fixtures/tv1c-seed.sql`, `tv1c-checksums-before.sql`, `tv1c-checksums-after.sql` (defined below). `tv1a-seed.sql` already exists and is NOT edited | **yes, implementer creates** | per the definition below | `ls apps/web/lib/travel/fixtures/tv1c-*.sql \| wc -l \| tr -d ' '` gives `3` | implementer |
| T7 | No iCloud-evicted files | **yes** | n/a | `find apps/web packages/contracts migrations -flags +dataless -not -path '*/node_modules/*' -not -path '*/.next/*' 2>/dev/null \| wc -l` gives `0` | G0 |
| T8 | Port 3198 free; HTTP gift script green on HEAD | **yes** | existing | `lsof -nP -iTCP:3198 -sTCP:LISTEN \| wc -l` gives `0`, then `rm -rf apps/web/.next/dev; node apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"` ends `exit=0`; the orchestrator records its last `OK H1-H..` line | G0 |
| T9 | Live Plaid, SerpApi, network at test time, LLM, new npm packages, a browser | **NO** | n/a | n/a | n/a |

Known flakes, recorded as pre-existing when they appear alone: `yearEndMoves.test.ts` fails on the 1st of any month; `loyaltyRedemptions.test.ts` can trip when a log timestamp contains `22.22`; `gifts/giftSync.test.ts` and source-scan tests can time out under load. TV1a's Blocks C to F name `plan_fare_watches` and cannot be re-run verbatim at HEAD; they are historical evidence, replaced by the TV1c blocks below, which count migrations explicitly.

### The conversion fixture (T6), defined here so every expected result below is literal
`tv1c-seed.sql` is applied AFTER `tv1a-seed.sql` to a database migrated to `1794500000000_fare_watch` (TV1a and TV1c both reverted). It adds only, found by name, in one transaction:
- `fare_settings.home_airports` = `{ATL,JFK}`.
- Plan P7: country `PT`, day = `CURRENT_DATE + 40`, unlinked, members `ZQTV Ann` and `ZQTV Bob`. Watch W6 on P7: destinations `{LIS}`, nights 7. Two `ok` checks on W6 (an older and a newer one, different prices) whose `search_key` is built IN SQL as `(CURRENT_DATE+40)|(CURRENT_DATE+47)|2|ATL,JFK|LIS` in the `YYYY-MM-DD` form, with matching columns. One open deal D6 (kind `new_low`) on W6's newer check.
- Plan P8: country `ES`, month precision, date = the first day of the month of `CURRENT_DATE + 60`, unlinked, member `ZQTV Cy`. Watch W7 on P8: destinations `{MAD}`, nights 7. One `ok` check whose key is the one for the 14th of that month: `<that month>-14|<14th + 7 days>|1|ATL,JFK|MAD`, built in SQL.
- Watch W8 on the existing past plan P5 (Germany, 2020-03-01, `ZQTV Bob`): destinations `{BER}`, nights 7; one `ok` check with a fabricated key and one open deal D8 (kind `target`).
- Watch W5 on the orphan plan P6 (`ZZ`): destinations `{FCO}`, nights 7; one check; one open deal D5 (kind `target`).
- One `ok` check each on W2 (Spring) and W3 (superseded), plus an open deal D2 (kind `target`) on W2's check and D3 (kind `new_low`) on W3's check.
- One `fare_deal_notices` row per deal, `user_id` 1 (no foreign key).
Totals before TV1c: 8 watches (W1..W8), 7 checks (W2 1, W3 1, W5 1, W6 2, W7 1, W8 1), 5 deals (D2, D3, D5, D6, D8), 5 notices. After TV1c: 6 watches (W1, W2, W4, W6, W7, W8), 5 checks, 3 deals (D2, D6, D8), 3 notices; W3 and W5 and their rows are gone.
Items the six surviving watches belong to, ordered by name in byte order: `Germany`, `Italy`, `Kyoto, Japan`, `Portugal`, `Spain`, `ZQTV Spring`.
`tv1c-checksums-before.sql` (runs at the TV1a state, restricted to watches whose `trip_id IS NOT NULL`) and `tv1c-checksums-after.sql` (runs at the TV1c state, all rows) print the SAME labelled lines, each an md5 over the text of the rows ordered by id or primary key: `checks` (every column except the owner key), `check-owner` (check id with its item id), `deals` (every column except the owner key), `deal-owner`, `notices`, `watches` (item id, destinations, nights, target price, created_at, updated_at), `settings`, `usage`. Identical files prove the Up changed no surviving row.

## Acceptance commands
All run under `bash` from the repo root `/Users/andreianpilogov/Documents/b8/app`. `UC=postgresql://localhost/b8_tv1c_conv`, `PC="psql -d b8_tv1c_conv -v ON_ERROR_STOP=1 -Atq"`, `U=postgresql://localhost/b8_tv1c_throwaway`. A missing new file makes vitest exit non-zero, which is intended.

| # | Command | Expected |
|---|---|---|
| 1 | `npx tsc --noEmit --incremental false -p apps/web; echo "exit=$?"` | `exit=0` |
| 2 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l)` | `0` |
| 3 | `npx eslint $(git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs)$'); echo "exit=$?"` | `exit=0` |
| 4 | `(cd apps/web && npx vitest run ../../packages/contracts/fares.test.ts); echo "exit=$?"` | `exit=0`; every pre-existing case green and none deleted or weakened; TV1c-C1 to C5 pass (at least 14 new tests) |
| 5 | Block C (migrate, revert two, seed, up TV1a, checksum, up TV1c, checksum, diff) | `up1=0 down2=0 seed-a=0 seed-c=0 up-tv1a=0 up-tv1c=0` then `fare-diff=0` |
| 6 | Block D (shape after the Up, run on `b8_tv1c_conv` right after block C) | the 12 lines listed under the block, exactly |
| 7 | Block E (constraints and cascades, after block D) | `ctl=0 dup-watch=1 bad-dest=1 dup-dest=1 bad-nights=1 no-trip=1` then `0` then `5\|3\|3` then `4\|2\|2` |
| 8 | Block F (down one, up again, plan keys restored, same result) | `down-tv1c=0 before-restored=0 plan-keys-restored=0 reup-tv1c=0 reup-same=0` |
| 9 | `dropdb --if-exists b8_tv1c_throwaway; createdb b8_tv1c_throwaway && DATABASE_URL=$U npx node-pg-migrate up -m migrations; echo "exit=$?"` | last line `exit=0`; `1794700000000_trip_fare_watch` in the applied list |
| 10 | `(cd apps/web && DATABASE_URL=$UC npx vitest run --config vitest.integration.config.mts app/api/v1/trips/tripFareConversion.test.ts); echo "exit=$?"` (new; run on the DB left by block D, BEFORE block E mutates it; rerun block C first if block E ran) | `exit=0`; TV1c-V1 to V5 pass (at least 10 tests) |
| 11 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/tripFareWatch.test.ts); echo "exit=$?"` (new) | `exit=0`; TV1c-R1 to R14 pass (at least 40 tests) |
| 12 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/fares); echo "exit=$?"` | `exit=0`; `fareRun.test.ts` (edited for the key only) and `fares.test.ts` (unedited) green, plus TV1c-J1 to J9 inside `fareRun.test.ts` (at least 12 new tests) |
| 13 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts); echo "exit=$?"` | `exit=0`, no failed file: the whole tier-2 suite including the UNEDITED places, plans, plansFree, plansTrip, trips, travelItems, travelConversion, travelMap, tripSuggest, tripBudget, tripBadge suites |
| 14 | `(cd apps/web && npx vitest run lib/fareWatchUi.test.ts lib/travel/tripFareUi.test.ts lib/travel/travelPageUi.test.ts lib/travel/travelPage.test.ts); echo "exit=$?"` | `exit=0`; TV1c-U1 to U9 pass (`tripFareUi.test.ts` new, at least 20 tests) |
| 15 | `(cd apps/web && npx vitest run); echo "exit=$?"` | `exit=0`, no failed file; `Test Files` and `Tests` recorded against the TV1b G4 baseline in GATES.md plus the new files; flakes noted as pre-existing |
| 16 | `grep -rnE "plan_id\|planId\|place_plans\|place_plan_members\|plan_fare_watches\|placePlansStore\|placePlans'" apps/web/lib/fareWatchStore.ts apps/web/lib/fareWatch.ts apps/web/components/FareWatchSummary.tsx apps/web/components/FareWatchDialog.tsx apps/web/components/FareDealsCard.tsx apps/web/components/TripFareLine.tsx apps/web/app/api/v1/trips/\[id\]/fare-watch packages/contracts/fares.ts; echo "grep-exit=$?"` | prints nothing, then `grep-exit=1` (no plan key, plan table or plan store import remains in fare code, comments included) |
| 17 | `test ! -e "apps/web/app/api/v1/places/plans/[id]/fare-watch/route.ts"; echo "gone=$?"; grep -c "places/plans/\[id\]/fare-watch" apps/web/lib/giftSurfaceRegistry.ts apps/web/scripts/gifts-surface-check.mjs; grep -n "trips/\[id\]/fare-watch/route.ts" apps/web/lib/giftSurfaceRegistry.ts \| grep -c "no-transaction-data"` | `gone=0`, then `...giftSurfaceRegistry.ts:0` and `...gifts-surface-check.mjs:0`, then `1` |
| 18 | `(cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts); echo "exit=$?"` | `exit=0` (W4 fails on an unlisted route, so the new route must be listed) |
| 19 | `grep -rnE "new Date\(\|Date\.now\|Date\.UTC\|console\.\|dangerouslySetInnerHTML" apps/web/lib/fareWatchStore.ts apps/web/lib/fareWatch.ts apps/web/app/api/v1/trips/\[id\]/fare-watch apps/web/components/FareWatchSummary.tsx apps/web/components/FareWatchDialog.tsx apps/web/components/TripFareLine.tsx; echo "grep-exit=$?"` | `grep-exit=1` |
| 20 | `grep -rniwE "transactions\|accounts\|budget_categories\|visibleTransactions\|trip_charges\|trip_lines" apps/web/lib/fareWatchStore.ts apps/web/lib/fareWatch.ts apps/web/app/api/v1/trips/\[id\]/fare-watch --include=*.ts --exclude=*.test.ts; echo "grep-exit=$?"` | `grep-exit=1` (fare code reads no ledger table) |
| 21 | Block S (scope guard) | prints nothing, then `grep-exit=1` |
| 22 | `git status --porcelain \| awk '{print $NF}' \| grep -E 'places\.test\|placePlans\.test\|placePlansFree\.test\|placePlansTrip\.test\|trips\.test\|travelItems\.test\|travelConversion\.test\|travelMap\.test\|tripSuggest\|tripBudget\|tripBadge\|fares/settings\|FareHomeAirports\|tv1a-'; echo "grep-exit=$?"` | prints nothing, then `grep-exit=1` (named old suites, the settings route, home-airports control and the TV1a fixtures are untouched) |
| 23 | `git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs\|sql\|json)$' \| grep -v 'fixtures/' \| xargs grep -nE '[0-9]{1,3}(,[0-9]{3})+\|\$[0-9]+[.,][0-9]'; echo "grep-exit=$?"` | `grep-exit=1` (fixtures reviewed by hand at G3 for fabricated round values only) |
| 24 | `rm -rf apps/web/.next/dev; npm run build > "$TMPDIR/btv1c.txt" 2>&1; echo "exit=$?"; grep -c "/api/v1/trips/\[id\]/fare-watch" "$TMPDIR/btv1c.txt"; grep -c "/api/v1/places/plans/\[id\]/fare-watch" "$TMPDIR/btv1c.txt"; grep -c "/api/v1/fares/settings" "$TMPDIR/btv1c.txt"` | `exit=0`, then `1`, `0`, `1` |
| 25 | `node apps/web/scripts/gifts-surface-check.mjs > "$TMPDIR/htv1c.txt"; echo "exit=$?"; tail -n 1 "$TMPDIR/htv1c.txt"` | `exit=0`, last line equal to the `OK H1-H..` line measured at T8 |

### Command blocks
Block C (#5).
```
UC=postgresql://localhost/b8_tv1c_conv; PC="psql -d b8_tv1c_conv -v ON_ERROR_STOP=1 -Atq"
dropdb --if-exists b8_tv1c_conv; createdb b8_tv1c_conv
DATABASE_URL=$UC npx node-pg-migrate up -m migrations >/dev/null; echo "up1=$?"
DATABASE_URL=$UC npx node-pg-migrate down 2 -m migrations >/dev/null; echo "down2=$?"
$PC -f apps/web/lib/travel/fixtures/tv1a-seed.sql >/dev/null; echo "seed-a=$?"
$PC -f apps/web/lib/travel/fixtures/tv1c-seed.sql >/dev/null; echo "seed-c=$?"
DATABASE_URL=$UC npx node-pg-migrate up 1 -m migrations >/dev/null; echo "up-tv1a=$?"
$PC -f apps/web/lib/travel/fixtures/tv1c-checksums-before.sql > "$TMPDIR/tv1c-before.txt"
$PC -c "select string_agg(plan_id::text||':'||trip_id::text, ',' order by plan_id) from plan_fare_watches where trip_id is not null" > "$TMPDIR/tv1c-plan-keys.txt"
DATABASE_URL=$UC npx node-pg-migrate up 1 -m migrations >/dev/null; echo "up-tv1c=$?"
$PC -f apps/web/lib/travel/fixtures/tv1c-checksums-after.sql > "$TMPDIR/tv1c-after.txt"
diff "$TMPDIR/tv1c-before.txt" "$TMPDIR/tv1c-after.txt"; echo "fare-diff=$?"
```
Expected: `up1=0`, `down2=0`, `seed-a=0`, `seed-c=0`, `up-tv1a=0`, `up-tv1c=0`, `fare-diff=0`. The plan-keys file lists six `plan:trip` pairs (W3 and W5 are not in it). A stub migration that only renames a table fails #6; a migration that rewrites a price, a key or a timestamp fails `fare-diff`.

Block D (#6), on `b8_tv1c_conv` after block C. One value per line, in order:
```
$PC -c "select count(*) from trip_fare_watches"
$PC -c "select count(*) from fare_checks"
$PC -c "select count(*) from fare_deals"
$PC -c "select count(*) from fare_deal_notices"
$PC -c "select to_regclass('plan_fare_watches') is null"
$PC -c "select count(*) from information_schema.columns where table_schema = 'public' and table_name in ('trip_fare_watches','fare_checks','fare_deals') and column_name = 'plan_id'"
$PC -c "select destinations::text||'|'||nights from trip_fare_watches where trip_id = (select id from trips where name = 'ZQTV Spring')"
$PC -c "select count(*) from trip_fare_watches w where not exists (select 1 from trips t where t.id = w.trip_id)"
$PC -c "select string_agg(t.name, ';' order by t.name collate \"C\") from trip_fare_watches w join trips t on t.id = w.trip_id"
$PC -c "select count(*) from fare_checks c join trip_fare_watches w on w.trip_id = c.trip_id"
$PC -c "select count(*) from fare_deals where closed_at is null"
$PC -c "select count(*) from place_plans"
```
Expected, in order: `6`, `5`, `3`, `3`, `t`, `0`, `{HND,NRT}|7`, `0`, `Germany;Italy;Kyoto, Japan;Portugal;Spain;ZQTV Spring`, `5`, `3`, `8`.
(The last line is the fixture's six `place_plans`: P1..P6 are still present; P7 and P8 add two, so the expected value is `8`. If the implementer's fixture differs, GATES.md records the measured value and the reviewer checks it equals `6` plus the two plans of `tv1c-seed.sql`.)

Block E (#7), on `b8_tv1c_conv` after block D.
```
$PC -c "insert into trip_fare_watches (trip_id,destinations,nights) select id,'{HND}',7 from trips where name = 'ZQTV Old'" >/dev/null 2>&1; echo "ctl=$?"
$PC -c "insert into trip_fare_watches (trip_id,destinations,nights) select id,'{HND}',7 from trips where name = 'ZQTV Old'" >/dev/null 2>&1; echo "dup-watch=$?"
$PC -c "update trip_fare_watches set destinations = '{hnd}' where trip_id = (select id from trips where name = 'ZQTV Old')" >/dev/null 2>&1; echo "bad-dest=$?"
$PC -c "update trip_fare_watches set destinations = '{HND,HND}' where trip_id = (select id from trips where name = 'ZQTV Old')" >/dev/null 2>&1; echo "dup-dest=$?"
$PC -c "update trip_fare_watches set nights = 0 where trip_id = (select id from trips where name = 'ZQTV Old')" >/dev/null 2>&1; echo "bad-nights=$?"
$PC -c "insert into trip_fare_watches (trip_id,destinations,nights) values (2147483000,'{HND}',7)" >/dev/null 2>&1; echo "no-trip=$?"
$PC -c "delete from trips where name = 'ZQTV Old'" >/dev/null
$PC -c "select count(*) from trip_fare_watches where destinations = '{HND}'"
$PC -c "select (select count(*) from fare_checks)||'|'||(select count(*) from fare_deals)||'|'||(select count(*) from fare_deal_notices)"
$PC -c "delete from trips where name = 'ZQTV Spring'" >/dev/null
$PC -c "select (select count(*) from fare_checks)||'|'||(select count(*) from fare_deals)||'|'||(select count(*) from fare_deal_notices)"
```
Expected: `ctl=0 dup-watch=1 bad-dest=1 dup-dest=1 bad-nights=1 no-trip=1`, then `0` (deleting the item removed its watch), then `5|3|3`, then `4|2|2` (deleting `ZQTV Spring` removed its watch's one check, one deal and one notice by cascade, and nothing else). The `ctl` insert must succeed so `dup-watch` proves the unique rule.

Block F (#8). Fresh DB, so independent of block E.
```
UC=postgresql://localhost/b8_tv1c_conv; PC="psql -d b8_tv1c_conv -v ON_ERROR_STOP=1 -Atq"
# run block C first (it leaves tv1c-before.txt, tv1c-after.txt, tv1c-plan-keys.txt)
DATABASE_URL=$UC npx node-pg-migrate down 1 -m migrations >/dev/null; echo "down-tv1c=$?"
$PC -f apps/web/lib/travel/fixtures/tv1c-checksums-before.sql > "$TMPDIR/tv1c-before-2.txt"
diff "$TMPDIR/tv1c-before.txt" "$TMPDIR/tv1c-before-2.txt"; echo "before-restored=$?"
$PC -c "select string_agg(plan_id::text||':'||trip_id::text, ',' order by plan_id) from plan_fare_watches where trip_id is not null" > "$TMPDIR/tv1c-plan-keys-2.txt"
diff "$TMPDIR/tv1c-plan-keys.txt" "$TMPDIR/tv1c-plan-keys-2.txt"; echo "plan-keys-restored=$?"
DATABASE_URL=$UC npx node-pg-migrate up 1 -m migrations >/dev/null; echo "reup-tv1c=$?"
$PC -f apps/web/lib/travel/fixtures/tv1c-checksums-after.sql > "$TMPDIR/tv1c-after-2.txt"
diff "$TMPDIR/tv1c-after.txt" "$TMPDIR/tv1c-after-2.txt"; echo "reup-same=$?"
```
Expected: all five echoes `0`. The two unmapped watches (W3, W5) are not back after the Down (documented loss, covered by the header backup); the six mapped pairs, their checks, deals and notices are.

Block S (#21), scope guard.
```
git status --porcelain | awk '{print $NF}' | grep -vE '^(plan/|migrations/1794700000000_trip_fare_watch\.sql$|db/schema\.sql$|packages/contracts/fares(\.test)?\.ts$|apps/web/(lib/(fareWatchStore|fareWatch|giftSurfaceRegistry|tripsStore|fareWatchUi\.test|placePlans[A-Za-z]*Ui\.test)\.ts$|lib/travel/(travelPage(\.test)?\.ts|travelPageUi\.test\.ts|tripFareUi\.test\.ts|fixtures/tv1c-[a-z-]+\.sql)$|app/(travel/page|travel/\[id\]/page|dashboard/page)\.tsx$|app/api/v1/(trips/\[id\]/fare-watch/|trips/tripFare[A-Za-z]*\.test\.ts$|places/plans/\[id\]/fare-watch/|places/plans/fareWatch\.test\.ts$|fares/fareRun\.test\.ts$|travel/travelPage\.test\.ts$)|components/(TripFareLine|FareWatchSummary|FareWatchDialog|FareDealsCard|PlacePlans|PlacePlanRow)\.tsx$))'; echo "grep-exit=$?"
```
Any other changed path is a G0 amendment, not a silent edit. `places/plans/[id]/fare-watch/` and `places/plans/fareWatch.test.ts` appear in the allow list only as DELETIONS (route removed; its test moved into `trips/tripFareWatch.test.ts` with every assertion kept and re-keyed); the reviewer checks both are deleted, not edited.

### Named test cases
Every date is a literal string or derived from SQL `CURRENT_DATE`; no JS clock.

**Contract (`packages/contracts/fares.test.ts`, edited).**
- **TV1c-C1 (planner, new inputs).** With a fixed `today`, `planFareSearches` with `planDate` `'2099'` (year) and with `null` returns `{ overlap:false, searches:[] }` and does not throw; with `'2099-13'`, `'abc'`, `''` and `'2099-02-30'` it still throws `RangeError`; every pre-existing day and month case is unchanged (not edited).
- **TV1c-C2 (key shape).** `FareWatchSchema` parses `{ tripId, destinations, nights, targetPrice }` and REFUSES an object carrying `planId` (strict). `FareAlertDealSchema` likewise with `tripId`. `FareSummariesSchema` accepts a key `'7'` and refuses `'0'`, `'07'` and `'x'`.
- **TV1c-C3 (detail schema unchanged).** `FareWatchDetailResponseSchema` keeps its two cross-field rules (no watch means nothing else; a watch has a summary).
- **TV1c-C4 (request unchanged).** `FareWatchRequestSchema` defaults (`nights` 7, `targetPrice` null) and refusals (decimal, zero, string, seven destinations, duplicate destination, lower-case input normalised) stay exactly as FW1 tested.
- **TV1c-C5 (layering).** `fares.ts` imports exactly what it imported before this task; no `new Date(`, `Date.now`, `Date.UTC`, `Intl.`, `toLocale`.

**Conversion (`app/api/v1/trips/tripFareConversion.test.ts`, new, run per #10 on the DB of block D).**
- **TV1c-V1 (lineage, day item).** Through `loadFareRun()` and `loadFareWatchDetail(tripId of 'Portugal')`: the stored keys of both W6 checks are keys the item-based planner produces today (`planFareSearches` over the item's start day, nights 7, member count 2, home `{ATL,JFK}`, destinations `{LIS}`), and `adults` is 2.
- **TV1c-V2 (lineage, month item).** The stored W7 key is one of the three keys the item-based planner produces for the item `Spain` (the 14th), `adults` 1.
- **TV1c-V3 (merged watch).** `ZQTV Spring`'s detail shows destinations `['HND','NRT']`, nights 7, the one check and the one open deal of W2; no `FCO`-only watch, no W3 row anywhere (`fare_checks`, `fare_deals`, `fare_deal_notices` hold none of the superseded ids).
- **TV1c-V4 (past item).** The `Germany` item (needs-confirm) keeps its watch, its check and D8; `loadFareDealAlerts()` does NOT list D8 (item not watchable) while it lists D2 and D6 with place labels `ZQTV Spring` and `Portugal`; `pendingFareNotices()` leaves D8 out.
- **TV1c-V5 (no request for the dead ones).** Calling `runFareWatchDaily` with a counting stub fetch, a key and a cap sends searches only for `Portugal` and `Spain` (and the dated `ZQTV Spring` and `Italy`/`Kyoto, Japan` only when their 2099 dates are inside the horizon, which they are not); the stub is never asked for a `Germany`, `FCO`-only or `BER` search.

**Routes and store (`app/api/v1/trips/tripFareWatch.test.ts`, new; throwaway DB; seeds what it asserts on; names `ZQTV …`; cleans up).**
- **TV1c-R1 (access).** No credential: 401 on GET, PUT, DELETE. A read-scope token: 403 `INSUFFICIENT_SCOPE` on PUT and DELETE, 200 on GET.
- **TV1c-R2 (ids).** `abc`, `0`, `-1`, `1.5`, `99999999999`: 400 with `The trip id is not valid.` on all three methods. An absent id: GET 404, PUT 404, DELETE 200 `{ removed:false }`.
- **TV1c-R3 (create and replace).** PUT on a dated upcoming day item: 200 `{ watch }` with `tripId`, destinations stored ascending, `nights` 7 and `targetPrice` null when absent. A second PUT replaces the watch and keeps its checks and deals (the stored rows are still there; changed searches simply have other keys).
- **TV1c-R4 (refusal ladder, each stores nothing, each exact sentence).** An undated item and a year item: `Fare watching needs a trip with a day or a month.` A past item (period ended), a `went` item with a future period, and a `needsConfirm` item: `This trip is already in the past.` A destination equal to a stored home airport: `A destination cannot also be a home airport.` An extra body key, seven airports, a duplicate airport, `nights` 0 or 61, a fractional target: the fixed body sentence, with no echo of the input. The order is pinned: an undated item with a home-airport destination answers the day-or-month sentence, not the airport one. Negative control for the rule "only watchable items": each of these five states is also tried on the unrefused path and must be the only difference.
- **TV1c-R5 (detail).** GET with no watch: `{ watch:null, current:null, checks:[], deals:[] }`. With a watch: checks newest first by `(checked_at, id)` and at most 60 (seed 65, assert 60 and order), only open deals, newest first; a check inserted with an older `checked_at` but a larger id sorts by `checked_at` first.
- **TV1c-R6 (turn off).** DELETE removes the watch and its checks, deals, notices; the item remains; a second DELETE is `removed:false`.
- **TV1c-R7 (item delete).** Deleting the item through `DELETE /api/v1/trips/[id]` removes its watch, checks, deals, notices and nothing of another item.
- **TV1c-R8 (edit closes stale deals).** An item with an open deal on a search key: PATCH its period to another day, or change `memberIds` so the passenger count changes, or set `went: true`: the response and a following GET show `deals: []`; the deal row has `closed_at` set; a PATCH that changes only the name leaves the deal open (negative control).
- **TV1c-R9 (passengers).** An item with 3 places and 3 members searches for exactly 3 adults, not 9; 0 members: 1; 12 members: 9 (clamp). Asserted through `loadFareRun()` search `adults`.
- **TV1c-R10 (dates).** Day item: one search, outbound = start day, return = start + nights, end day ignored. Month item: three searches on the 7th, 14th, 21st of the START month; a month period spanning two months: only the first month's three; days not strictly after `CURRENT_DATE` or beyond 330 days dropped. Year item and undated item with a watch row inserted directly: zero searches, no throw, `current` has `price:null, ageDays:null`.
- **TV1c-R11 (summaries).** `loadFareSummaries()` is keyed by trip id as text; an unwatched item has no key; `loadTripFareSummary(id)` returns the same summary as that map.
- **TV1c-R12 (alerts).** The card read lists deals only of watchable items; a `went` item's open deal, a past item's, an undated item's: absent. Label is the item name. Items with two deals appear in `(opened_at, id)` order.
- **TV1c-R13 (push read).** `pendingFareNotices()` excludes the same non-watchable items and users revoked; a user who already has a notice for a deal is not listed for it.
- **TV1c-R14 (independence).** The same item read as the owner and as the other user gives identical watch, checks, deals, summary.

**Daily step (`app/api/v1/fares/fareRun.test.ts`, edited for the key; cases J1 to J9 added).**
- **TV1c-J1** run order: outbound day, then trip id ascending, then search key (two items with the same day: the lower trip id first).
- **TV1c-J2** negative controls, one item each, stub fetch counts zero requests: `went` with a future period, `needsConfirm`, year, undated, past, an item whose watch exists but whose destinations equal every home airport (counted as `overlapping`).
- **TV1c-J3** cap: with the cap at 2 and four due searches, exactly two requests, the run stops, the counter row holds 2; the counter is unchanged by deleting and recreating a watch.
- **TV1c-J4** no key: zero requests and the one fixed log line; no home airports: zero requests.
- **TV1c-J5** a failed search is recorded as a failed check with the class word only and never stops the next; a stored check on `trip_id`.
- **TV1c-J6** a new low and a target hit open deals; one open deal per `(trip_id, kind, search_key)`; a lower price closes then opens.
- **TV1c-J7** stale deals close at the start of the run (a deal whose item became `went`) and again before the push; closed deals are never announced.
- **TV1c-J8** push is content-free: `sendWebPush` called with exactly `('normal', userId)`; one ping per active user per run; notices recorded only when a device was reached; a revoked user is never a recipient.
- **TV1c-J9** the stub `fetch` is the only network path: `globalThis.fetch` is replaced by a stub that throws, and the run completes; no test in this task contains an `https://` URL except fabricated fixture bodies.

**UI (`lib/travel/tripFareUi.test.ts` new, `lib/fareWatchUi.test.ts` edited; static renders with `initialDetail`).**
- **TV1c-U1** S1: watchable, no watch: one `data-fare-open="<id>"` button reading `Watch fares`, no fare line.
- **TV1c-U2** S2: watched: fare line with the price and age words (`today`, `1 day ago`, `N days ago`), `No fare yet` for a null price, the word `Deal` when open, `Last check failed`; one button `Fares`.
- **TV1c-U3** S3: year item, no watch: no `data-fare-open`, the exact sentence `Fare watching needs a trip with a day or a month.`
- **TV1c-U4** S4: a watched non-watchable item: the dialog has history, deals and `data-fare-off` and has NO `[data-fare-save]`, no `<input>`, no `<form>`; "no dead controls" negative control.
- **TV1c-U5** S5: a `needsConfirm` item with no watch, and a Past-tab item: no `data-fare-open`, no `data-item-fare`, no fare sentence.
- **TV1c-U6** the dialog's request path is `/api/v1/trips/<id>/fare-watch` and contains no `places`; its Turn-off ask reads `Turn off and delete this trip's fare history?`; every history row has an `Open in Google Flights` link with `target="_blank"` and `rel="noopener noreferrer"`.
- **TV1c-U7** dialog states: no key says `Fare watching is not set up on the server.`; no home airports says `Set your home airports first.`; a watched item still has Turn off in both.
- **TV1c-U8** `FareDealsCard` with two deals renders the newest deal and `And 1 more.`; the Open link `href` is `/travel/<tripId of the newest deal>`; no deals renders nothing.
- **TV1c-U9** `/travel/[id]` page source: a failed fare settings or summary read draws no fare block and the page still renders; the page imports neither `placePlansStore`, `placesStore` nor a `PlacePlan*` component (TV1b TB-S8 preserved); `PlacePlanRow` and `PlacePlans` no longer import `FareWatchSummary`.

## Negative controls
| # | Rule | Input that must be rejected or excluded | Asserted by |
|---|---|---|---|
| 1 | Only a watchable item takes a watch | undated, year, past, `went`+future period, `needsConfirm` item; each PUT answers its fixed sentence and stores nothing | #11 R4 |
| 2 | Refusal order is fixed | undated item plus a home-airport destination answers the day-or-month sentence | #11 R4 |
| 3 | A year or undated item never searches | a watch row on such an item | #11 R10, #12 J2 |
| 4 | A `went` item with a future period never searches or alerts | `went=true`, period in 2099 | #12 J2, #11 R12/R13, #10 V4 |
| 5 | A superseded or unmapped watch is gone, not searched twice | W3 (superseded) and W5 (orphan plan) | #6 (`6` watches, `5` checks), #10 V3/V5 |
| 6 | The migration changes no surviving fare row | prices, keys, timestamps, deal and notice rows of the six kept watches | #5 `fare-diff=0` |
| 7 | One watch per item; one open deal per (item, kind, key) | second insert for one item | #7 `dup-watch=1`, #12 J6 |
| 8 | Passenger count is the member count, not a join product | 3 places times 3 members | #11 R9 |
| 9 | Month and day lineage keys are byte-identical to the plan's | Portugal and Spain stored keys | #10 V1/V2 |
| 10 | Destinations shape and nights range are database rules | `{hnd}`, `{HND,HND}`, nights 0, absent item | #7 |
| 11 | A turn-off or item delete removes only its own rows | other items' checks, deals, notices | #7 (`5\|3\|3` then `4\|2\|2`), #11 R6/R7 |
| 12 | No dead control | non-watchable watched item shows no form or Save | #14 U4 |
| 13 | Item edit closes the stale deal; a name edit does not | period, members, `went` vs name | #11 R8 |
| 14 | The card and the push never show a non-watchable item's deal | `Germany` D8 | #10 V4, #11 R12/R13 |
| 15 | No plan key remains in fare code | `plan_id`, `planId`, `place_plans`, `plan_fare_watches`, plan store imports | #16 |
| 16 | The old fare route is gone and unregistered | `places/plans/[id]/fare-watch` | #17, #24 |
| 17 | Fare code reads no ledger | `transactions`, `accounts`, `trip_charges`, `trip_lines` | #20 |
| 18 | No clock, no console, no HTML injection in added code | `new Date(`, `Date.now`, `console.` | #19 |
| 19 | The push stays content-free | any third argument to `sendWebPush` | #12 J8 |
| 20 | The cap holds and survives watch recreation | cap 2, four due searches | #12 J3 |
| 21 | Nothing outside the scope changed; old suites unedited | any other path | #21, #22 |
| 22 | No network at test time | live `fetch` | #12 J9, T5 |
| 23 | The Down restores the mapped plan keys | the six `plan:trip` pairs | #8 |

## Evidence required
- The #5 to #8 console output (the echo lines, the block D values, the block E results), pasted into GATES.md, with the two checksum files and their empty diff.
- The #9 migrate list showing `1794700000000_trip_fare_watch` applied.
- A table in the implementer's report: for each of the six surviving watches, plan id before, item name and id after, destinations, nights, number of checks, deals and notices kept, and the two deleted watches with the counts of rows deleted.
- The list, from `grep -rn "fare_checks\|fare_deals\|fare_deal_notices\|trip_fare_watches" apps/web/lib apps/web/app --include=*.ts --include=*.tsx -l`, of every file that reads or writes a fare table, each marked "keyed by trip_id" with the line, so the reviewer can check that no query still joins on `plan_id`.
- Screenshots (`sips -Z 900` before reading): `/travel/[id]` of a watchable item with a watch (S2) and of a year item (S3), desktop and 390 px.

## Failure modes to test
1. **Old key survives somewhere.** A query still joins `fare_checks.plan_id`, or the summary map is keyed by a plan id, so a watch shows no fare. Tests V1, R11, #16.
2. **Down-up drift.** The Down restores `plan_id` pairs that differ from the original, or the second Up changes a row. #8.
3. **Superseded watch searched twice.** W3 left behind, so the same trip costs two requests and splits history. V5, J2.
4. **`went` or `needsConfirm` item searched or alerted.** The planner looks only at the date, so a `went` item with a future date still sends requests and pings. J2, R12, R13. This is the likeliest bug: Q5 is a contract rule the planner does not know.
5. **Year or undated item throws.** `planFareSearches` raising `RangeError` takes the whole daily run down (one bad item stops every other watch). C1, R10, J2 (the run must continue past it).
6. **Adults wrong.** A JOIN of `trip_places` and `trip_members` multiplies the member count (3 times 3 gives 9). R9.
7. **Month span.** A month period over several months searches the end month or all months. R10.
8. **Day range.** Return computed from the item's end day instead of start plus nights. R10.
9. **Lineage broken for no reason.** Item inputs differ from the plan's for a one-to-one conversion (member count, date text, airport order), so every existing check is orphaned from its current key and a "new low" is declared on every first check. V1, V2.
10. **Stale deal after an item edit.** A date, member or `went` edit leaves an open Deal mark and a card entry until the next morning. R8, R12.
11. **Dead control.** The dialog shows a form for an item that cannot be saved (S4), or a Watch fares button on a year item. U3, U4.
12. **Wrong card link.** The card still opens `/travel`, or opens the first deal's item when it shows the newest. U8.
13. **Null vs zero.** No fare yet rendered as `$0`; a null target saved as 0; `nights` blank saved as 0 (FW1 defaults it to 7). R3, U2.
14. **Ordering assumption on an append-only table.** "Latest check" taken by id or insertion order instead of `(checked_at, id)`. R5.
15. **Migration lock or FK order.** Re-pointing `fare_checks` and `fare_deals` before the watch key exists, or leaving a deal whose `check_id` points at a deleted check; an unmapped delete that fails on the check-to-deal foreign key. #5 up with the fixture's deals.
16. **Deleted-user notice.** Notices have no user FK; a notice for a removed user must not block the Up or the Down. Covered by the `user_id` 1 rows.
17. **Time-zone drift.** An item date near midnight classed on JS time. #19 and R10 use only SQL dates.
18. **Orphan-plan watch created after TV1a.** A watch with a NULL `trip_id` created through the old route between TV1a and TV1c is deleted; the migration header's count query (owner runs it first) makes that visible. Documented loss, not a bug.
19. **PUT race with item edit.** An item becoming `went` between the check and the write; the watch write holds the item row `FOR KEY SHARE` (as FW1 held the plan row) so the item cannot be deleted mid-write, and the refusal is judged inside the same transaction. R4 concurrency case optional.
20. **Old component compile break.** `PlacePlanRow`/`PlacePlans` left importing a changed `FareWatchSummary` prop. #1 and U9.

## Rollback
- **Before pushing:** `git reset` of the local TV1c commit; the dev DB is rolled back with `npm run migrate:down` (reverts exactly `1794700000000_trip_fare_watch`). TV1a and TV1b stay as deployed.
- **After deploy:** revert the application code first (routes, store, daily step, page, components), so nothing reads the new key. Then back up outside the repository, printing nothing: `\copy (SELECT * FROM trip_fare_watches ORDER BY trip_id) TO '<path>/backup-trip_fare_watches.csv' CSV HEADER` and the same for `fare_checks`, `fare_deals`, `fare_deal_notices`. Then `npm run migrate:down`. The Down restores `plan_fare_watches` with the original plan ids for every mapped watch and re-attaches checks, deals and notices; watches created on items AFTER the Up (no plan origin) and any watch whose plan has since been deleted are not restored (documented; the CSV backup holds them). The two rows the Up deleted (unmapped watches) are not restored either; before the Up the owner takes the backups named in the migration header and runs its count query (`select count(*) from plan_fare_watches where trip_id is null`; the expected live answer is `0`).
- After TV1d drops `place_plans` the Down of this migration can no longer restore a plan key; TV1d's spec states that and requires a fresh `\copy` backup.

## Later sub-tasks
TV1d (retire the old: `place_*` tables, old routes, old components and Ui tests, the "independent models" tests) is unchanged by this spec except that its "superseded fare-watch plan key" step is already done here.

## Amendments at G0 (orchestrator)
- **A0a.** Block D's final expected literal is `8` (six TV1a plans + P7, P8); fixed in the list above.
- **A0b.** Owner said "start TV1c" with the spec's defaults standing (delete superseded/unmapped watches;
  a month span searches its start month; a day range searches the start day + typed nights; old plan
  fare-watch route removed now; past/`went` items show no fare block). The owner was told the defaults
  and may override any before G4; an override is a new amendment, not a silent edit.
- **A1 (G1 rulings).** #16: `fares.ts` keeps `import { parsePlanDate } from './placePlans'` (one calendar
  parser, C5 and the layering test require it); #16's expected output excludes that one line, and any
  other hit is still a failure. `packages/contracts/fares.test.ts` was authored by contract-guardian at G1
  and is frozen with the contracts: the implementer does not edit it. CONTRACT.md "## TV1c" deviations
  1–4 accepted: watch writes are an UPSERT on `trip_id` (never delete+insert, or the origin row cascades);
  checksum fixtures name their columns; extra literals `trip_fare_watch_origins` = `6` after block C,
  `5` after block E's Spring delete; the Up prints `trip_fare_watch: deleted 2 unmapped watch(es) with 2
  check(s), 2 deal(s) and 2 notice(s)` on the fixture.
- **A2 (G2 rulings).** #16 also exempts `apps/web/components/FareWatchDialog.tsx`'s
  `import { formatPlanDate } from '@b8/contracts/placePlans'` (the one formatter giving FW1-UI3's date
  form; same reason as A1). #23 is judged on ADDED lines only: its four hits are FW1 lines already at HEAD
  in the frozen `fares.test.ts`.
