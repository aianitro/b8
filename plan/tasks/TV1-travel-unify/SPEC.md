
# TV1-travel-unify: One Travel page; trips, planned visits and visited places become one travel item
**Roadmap item:** outside ROADMAP.md §5 (owner request 2026-12-25; decisions D1 to D10 in `plan/tasks/TV1-travel-unify/ITEM.md` stand in for the step and are not reopened). Full tier (GATES.md).
**Status:** DRAFT for G0
**Author:** spec-writer (persisted verbatim by the orchestrator; spec-writer has no Write grant)

## Decision: split into four ordered sub-tasks
One task would touch a migration with data conversion, three contract files, two stores, about 25 components, 3 pages, 3 route families, FW1's daily job and four test tiers. A reviewer cannot falsify that in one pass. The split below is recommended; each sub-task is Full tier, runs G0 to G4 and is merged in order. Owner decision D9 ("nothing is lost") is gated per sub-task, by the capability table that follows.

| Sub-task | Scope | State of the app after it merges |
|---|---|---|
| **TV1a** (this spec in full) | Data merge: one migration (new tables and columns, nullable dates, data conversion, fare-watch backfill), contracts, stores, extended `/api/v1/trips` routes, new read-only `GET /api/v1/travel/map`. Old tables, old pages and old routes are NOT touched. | Old UI works exactly as before off the old tables. The new model exists beside it, converted and readable through the API. **TV1a is committed on local `main` but NOT pushed to origin until TV1b is G4-PASS** (see Rollout), because after TV1a the two models would diverge on every owner edit. |
| **TV1b** (summary) | The Travel page `/travel` (map, Upcoming/Past lists), the detail page `/travel/[id]`, redirects, sidebar, every link, the transaction-sheet picker and `/transactions` badge re-pointed, `/travel/miles` for Nights & Miles with the `?tab=` redirects, gift-surface registry + HTTP script rows. | One Travel page, working off the new model. Old pages are redirects. Old tables still exist but nothing reads them except FW1. |
| **TV1c** (summary) | Fare watch re-keyed from plan to travel item (`/api/v1/trips/[id]/fare-watch`, daily job, summaries, dashboard card link). | FW1 works off items. |
| **TV1d** (summary) | Retire the old: remove `/api/v1/places/visits/**`, `/api/v1/places/plans/**`, old `/api/v1/places` shape, old components and tests; forward migration dropping `place_visits`, `place_plan_members`, `place_plans`, and the superseded fare-watch plan key, after CSV backups and an owner go-ahead. | End state. |

TV1b to TV1d are specified in their own SPEC.md when their turn comes; the paragraphs under "Later sub-tasks" fix only the boundaries, so TV1a is built to serve them.

## Capability inventory (D9: every current capability, where it lives afterwards)
Source of each row: files read at `1e28c1f`. "Now" = today. "After" = end state, with the sub-task that delivers it.

| # | Capability now | Lives afterwards |
|---|---|---|
| 1 | `/trips` list, tabs Upcoming/Past, year roll-up vs the Travel annual budget (`TripRollup`, `GET /api/v1/trips/rollup`) | `/travel` Upcoming/Past lists; roll-up kept on `/travel` (TV1b). Data layer: TV1a keeps `rollup` and makes it ignore undated items. |
| 2 | Add trip form (name, note, budget, day/month/year period, month-field UX) | Add control on `/travel`; period now optional (D5). Data: TV1a. UI: TV1b. |
| 3 | `/trips/[id]`: header edit/delete, figures strip (budget/planned/actual/left), planned lines CRUD, linked charges, Suggested (+ dismiss, undo), candidates "Add charges" | `/travel/[id]` (TV1b). Data: TV1a keeps every `/api/v1/trips/**` route, same paths. |
| 4 | Transaction sheet Trip picker (`TripPicker`, `PUT/DELETE /api/v1/transactions/[id]/trip`, picker options cap) | Same routes; picker lists every item including undated past ones (TV1a data, TV1b UI link `/travel/[id]`). |
| 5 | `/transactions` trip badge (`transactionTripBadge.ts`, `tripBadgeSql`, `TransactionTable` link `/trips/[id]`) | Same SQL; link becomes `/travel/[id]` (TV1b). |
| 6 | `/places` map: World/US switch, zoom/pan, pin tooltips, fill ramp, teardrop and fir-tree pins, hollow planned pins, member colour pins | `/travel` top (TV1b). Data: TV1a `GET /api/v1/travel/map` derived from items (D8). |
| 7 | Member chips with counts and `who` filter, pin colour picker (`PATCH /api/v1/places/members/[id]`) | `/travel` (TV1b). The PATCH route and `household_members.pin_color` are untouched by every sub-task (still the only colour owner). Counts: derived from items (TV1a). |
| 8 | Visited checklist: three bucket lists (countries, states, parks), tick, first-visit year (`PUT/DELETE /api/v1/places/visits/...`, `PlacesList`, `PlacesVisitCell`) | **Removed by owner decision D3.** Replaced by past items (add an item with a place, a member and a past date). Routes removed in TV1d. |
| 9 | Planned visits: country/state/park/typed name, members, day or month, duplicate refusal, orphan handling, memberless-plan trigger (`/api/v1/places/plans/**`, `PlacePlans*`) | An upcoming item with places and members (TV1a data, TV1b UI). Typed name inside a catalog country or state kept as the place's `placeName`. |
| 10 | "Did you go?" Yes / Remove | An upcoming item whose period has ended moves to Past by itself (D9); Remove = delete the item or the place. TV1a adds the `went` flag so an item the household already went on counts as Past before its period ends. |
| 11 | Plan to Trip link (`PUT /api/v1/places/plans/[id]/trip`), trip Places section on `/trips/[id]` | Places and members are the item's own children (TV1a). Section UI in TV1b. |
| 12 | FW1 fare watch on a planned visit, home airports, deals card in the dashboard bell, daily job, push, monthly cap | Watch hangs off the item (D9). TV1a only backfills the mapping; TV1c switches the code. |
| 13 | Nights & Miles page `/travel` with tabs Balances/Trips/Certificates/Inbox, and all links to it (`AccountEarnsInto`, `LoyaltyFindingsCard`, `LoyaltyCertificatePopup`, alert bell) | `/travel/miles` (TV1b); old `/travel?tab=balances|trips|certificates|inbox` redirects to `/travel/miles?tab=...`. Nothing in the loyalty data changes. |
| 14 | Chat agent tools | None read trips, places or plans (verified: only `get_loyalty_summary`). Nothing to move. |
| 15 | Push payloads | Content-free, open `/dashboard` only (`sw.js` line 124). Nothing to move. |

## Goal (TV1a)
After TV1a the database holds ONE kind of record, the travel item, which is the existing `trips` row widened: its dates may be absent ("date unknown"), it has any number of places (country, US state, national park, or a typed name inside a catalog country or state) and any number of members who went, and it has a `went` flag for "we already went although the period has not ended". All existing trip data (lines, charges, dismissals, budget) is untouched. Every visited place and every planned visit is converted into items by the rules D6 and D7 below, deterministically, without touching the old tables. The existing `/api/v1/trips/**` routes carry the new fields (places, members, `went`, nullable period). A new read-only route `GET /api/v1/travel/map` answers the map and member counts derived from items by D8. The year roll-up and the suggestion window ignore undated items. The old pages, old routes and old tables behave exactly as before.

## Non-goals
Enforced as defects.
- No UI of any kind: no page, no component, no sidebar entry, no link, no redirect, no text on any page. Not even a hidden field. (The existing pages must render unchanged because they still use the old tables; `lib/*Ui.test.ts` files stay unedited.)
- No change to `app/trips/**`, `app/places/**`, `app/travel/**` pages; no change to `PlacePlans*`, `Places*`, `Trip*` components, `Sidebar.tsx`, `TransactionTable.tsx`, `TripPicker.tsx`.
- No change to `/api/v1/places/**` routes, to `placesStore.ts`, `placePlansStore.ts`, `fareWatchStore.ts`, `fareWatch.ts`, `scheduler.ts`, or to `packages/contracts/places.ts`, `placePlans.ts`, `fares.ts`. The daily fare job keeps reading `place_plans`.
- No drop, delete, update or truncate of `place_visits`, `place_plans`, `place_plan_members`, `fare_checks`, `fare_deals`, `fare_deal_notices`, `fare_settings`, `fare_search_usage` rows. The only write allowed to any old table is filling the new nullable column `plan_fare_watches.trip_id`, and (merge rule F2) the destinations list of the one surviving watch on a trip.
- No new route other than `GET /api/v1/travel/map`; places and members travel inside the existing trip create and patch bodies. No `/api/v1/trips/[id]/fare-watch` (TV1c).
- No change to how a trip's money is computed: `estimate`, `actual`, `difference`, `budget`, `budgetDifference`, eligibility (`eligibleCharges`: not gift-masked for the viewer, not hidden, not half of a transfer, account tracked), the Travel category budget lookup, and the roll-up rule "counted in the year of its start, at its budget when it has one, else the sum of its lines" are unchanged for every dated item. Landscape and `exclude_from_budget` stay unconsulted for a trip link, as today.
- No rename of the `trips` table, of `/api/v1/trips` paths, of `trip_lines`, `trip_charges`, `trip_dismissals`, or of the `TripSummary`/`TripDetail` type names.
- No conversion of a row whose (kind, code) is not in `packages/contracts/placesCatalog.ts` (an orphan). It stays only in the old tables.
- No new npm dependency. No JS clock (`new Date(`, `Date.now`, `Date.UTC`) in any added non-test line: today is Postgres `CURRENT_DATE` read inside the deciding statement, or a string parameter in a pure function.
- No `console.` in added non-test lines. No real name, place, price, key or trip in any tracked file: fixtures are fabricated (members `ZQTV Ann`, `ZQTV Bob`, `ZQTV Cy`; trips `ZQTV Spring`, `ZQTV Old`).
- No money figure in any tracked file (AGENTS.md). Fixture budget and line amounts are fabricated round numbers chosen by the implementer; the checks compare before against after by checksum and never quote a figure.

## Decisions made by this spec (ITEM.md left them open; each defended)
- **Q1, the item is the `trips` row.** Renaming it would break the transaction link, the badge, the picker, the dismissals, the roll-up and every test that names `trips`. Widening keeps all of them.
- **Q2, detail URL (for TV1b): `/travel/[id]`.** A static segment `miles` beats a dynamic one in Next's router and `TripIdSchema` rejects non-numeric text, so `/travel/miles` and `/travel/7` cannot collide. `/travel/trips/[id]` would add a path segment for nothing. (Stated here so TV1a's contract comments do not invent another.)
- **Q3, API paths: kept.** `/api/v1/trips/**` stays the item's API (the item is a trip with more fields); `/api/v1/transactions/[id]/trip` stays. Moving paths would break read-scope token clients for no owner-visible gain. The place and visit routes die in TV1d.
- **Q4, Nights & Miles' own "Trips" tab (loyalty stays and flights):** label and `?tab=trips` value are unchanged by all four sub-tasks (the owner has not been asked). TV1b must make its redirect target explicit (`/travel/miles?tab=trips`), so the old link keeps reaching Nights & Miles and not the item list.
- **Q5, the Past/Upcoming rule (D5, D8).** An item is **past** when any of: it is undated, or its period end is before the database's `CURRENT_DATE`, or its `went` flag is true. Otherwise **upcoming**. Today and the current month/year are not past, exactly as `tripTab` and `planIsPast` already say. `went` exists because D6 converts a visit with first-visit year equal to the current year to a year-period item, and a year period ends on 31 December, so without a flag a place visited this year would turn into a hollow "planned" pin until January.
- **Q6, order inside Past.** Dated past items keep today's `sortForTab('past')` order byte for byte; undated items follow all dated ones, ordered by id descending ("Date unknown", D5). Upcoming order is unchanged (an upcoming item is never undated, so no rule is needed).
- **Q7, an item may have zero places and zero members.** Existing trips have none, and a trip with no place must stay valid. Such an item contributes nothing to the map. (The memberless-plan trigger of PL2 does NOT apply to items.)
- **Q8, name of a converted item (D6, D7).** The item's name is the place label exactly as `planPlaceLabel` renders it today: the catalog name for a catalog place (`Japan`), `Kyoto, Japan` for a typed name inside a catalog parent. A migration is SQL and cannot read the TypeScript catalog; how the implementer solves that is theirs, but the observable result is gated by acceptance #13 through the store's own read.
- **Q9, map derivation (D8).** For each member and each place of kind country, state, park: **visited** when the place is on at least one past item that lists the member; **planned** when it is on at least one upcoming item that lists the member. Both can hold at once (a place already visited and planned again); they are independent facts, as in today's model. A typed-name place counts and pins as its parent place (PL2a D1/D2). Counts per member: the number of distinct catalog places visited, per kind, a typed name never counted separately from its parent. Each fact carries the item id and the item's period label; for a place on several items the earliest dated item wins, an undated one only when no dated one exists (`label: null` then). There is no "first-visit year" field.
- **Q10, converted visits (D6).** One past item per (place, first-visit year): members who share the place and the year are combined onto one item. Year known: precision `year`, start = end = that year. Year unknown: one undated item per place holding every member whose year is unknown. A visit whose year is at or after the current year gets `went = true`.
- **Q11, converted plans (D7).** A plan linked to a trip: its place (with its typed name, if any) and its members are added to that trip; the trip's own name, period, budget, lines and charges are unchanged. An unlinked plan: its own item with the plan's date (`day` or `month`, start = end) and the plan's members; it is upcoming or past by Q5 (a never-confirmed past plan becomes a past item, which is owner decision D9's "an upcoming item that has ended moves to Past").
- **Q12, fare-watch backfill (F1/F2, for TV1c).** `plan_fare_watches` gains a nullable `trip_id` naming the item the watch's plan became (the linked trip, or the new item). It is unique where not null. Several plans linked to ONE trip may each carry a watch: the watch of the **lowest plan id** keeps `trip_id`; its `destinations` become the distinct union of all those watches' destinations, ascending, at most six (the first six); its `nights` and `target_price` are its own; the other watches keep `trip_id` NULL and are superseded (their rows and checks stay until TV1d, the daily job still reads them by plan id). Search keys of a watch that merged into a trip with other dates or members start a new lineage; this is accepted and said here so nobody reads it as a bug.
- **Q13, suggestions for an undated item.** `GET /api/v1/trips/[id]/suggestions` answers 200 with `windowFrom` and `windowTo` null, `total` 0 and both lists empty (there is no date to window on). Candidates (`/candidates`) and manual linking work for an undated item exactly as for any other.
- **Q14, roll-up.** An undated item is never counted in any year's `planned` or `tripCount`, whatever its budget or lines. A dated item counts exactly as today.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/1794600000000_travel_items.sql` (new) | `trips.precision`, `start_text`, `end_text` become nullable **together** (all three NULL or none; shape CHECKs accept the all-NULL case); `trips.went BOOLEAN NOT NULL DEFAULT FALSE`; new tables `trip_places(trip_id, place_kind, place_code, place_name)` and `trip_members(trip_id, member_id)` with the shape, name, uniqueness and cascade rules in Q-schema below; `plan_fare_watches.trip_id` nullable unique FK; data conversion Q10, Q11, Q12; down reverses it (see Rollback). No old table is dropped. | **breaking (controlled)**: widening NOT NULL to nullable changes the read shape of `trips`; every consumer is in this repo and is updated in this task. New tables and columns are additive. |
| `db/schema.sql` | In step with the migration. | breaking (controlled) |
| `packages/contracts/trips.ts` | `TripCoreShape`: `precision`, `start`, `end`, `periodStart`, `periodEnd`, `spansTwoYears` become nullable together with `periodLabel` (`'Date unknown'` when undated, never null); new `went`; new `places` (`{ kind, code, name? }`, ordered) and `memberIds` (ascending, distinct); `TripCreateRequestSchema` and `TripPatchRequestSchema` accept optional `places`, `memberIds`, `went`, and an explicit undated period; `TripSuggestionsResponseSchema` window nullable together; `TRIP_TABS` stays `upcoming`, `past`. | breaking (controlled) |
| `packages/contracts/travel.ts` (new) + one line in `index.ts` | The map payload schema, the pure past/upcoming rule (Q5), the pure map derivation (Q9), the place-label rule shared with `planPlaceLabel`. Imports `zod`, `./places`, `./placePlans` and `./trips` only. | additive |
| `packages/contracts/travel.test.ts` (new), `packages/contracts/trips.test.ts` (edited) | Cases TV1-C1 to C8. | additive |
| `apps/web/lib/giftSurfaceRegistry.ts` | One row `app/api/v1/travel/map/route.ts`, `no-transaction-data`. | additive |
| `places.ts`, `placePlans.ts`, `fares.ts`, `placesCatalog.ts` | None. | none |

The guardian writes the migration and the types. The implementer writes stores, routes and tests.

## Conventions this task must honor
- **Sign:** no amount is created, converted or negated. Every money field (`budget`, `estimate`, `actual`, `difference`, `budgetDifference`, a charge `amount`) keeps its current sign and decimal-text form: a charge amount carries the ledger's sign as stored (a refund is negative), estimates and budgets are never negative, `difference = estimate − actual`, `budgetDifference = budget − actual` (positive = room left). The conversion touches no money column; acceptance #9 proves it by checksum.
- **Rounding:** none added. NUMERIC(12,2) text stays exact; roll-up and figures keep their current one-time rounding at the database.
- **Landscape and exclusions:** unchanged and unconsulted for a trip link, as `tripsStore.ts` line 17 states. A trip's actual still comes only through `eligibleCharges(viewer)`, so a gift-masked, hidden, transfer or untracked-account row is never in any figure of any item, converted or not. The map and the counts read no ledger row (`no-transaction-data`).
- **Null semantics:** a missing date is `null`, never `''`, never `0000`, never the epoch. An undated item shows `periodLabel` `Date unknown` and is excluded from every year (roll-up, suggestion window, fare planner). An item with no budget keeps `budget: null` (not `0.00`). A place visited with no known year has `label: null` on the map fact, never `0`. A count of 0 is a real count; a failed read is an error, never zeros.
- **Time:** every past/upcoming decision uses the database's `CURRENT_DATE` or a `today` string passed to a pure function. Tests derive dates from SQL or from literals.
- **Ordering:** list order Q6; converted-item ids are assigned in a deterministic order (visit items by place kind, code, year ascending with undated last; then plan items by plan id ascending) so migration up, down, up produces the same table.
- **Access:** every new or extended route resolves the caller first as the existing trips routes do (401 with no credential; a read-scope token is 403 `INSUFFICIENT_SCOPE` on writes, allowed on GETs). No new error code. A malformed id or body is 400 `INVALID_INPUT` with a sentence that echoes nothing back.
- **Public repository:** AGENTS.md figure rule.

### Schema facts the acceptance commands rely on (observable names; how they are built is the guardian's)
- `trips`: columns `precision`, `start_text`, `end_text` all NULL or all NOT NULL; `went` boolean not null default false; every existing CHECK still refuses a half-null triple, a wrong-precision text and an end before the start.
- `trip_places(trip_id → trips ON DELETE CASCADE, place_kind in country/state/park, place_code, place_name NULL)`: code shape as `place_plans` (two capitals for country and state, four lower-case letters for park); `place_name` only for country or state, 1 to 60 characters, trimmed, no double space, no control character (the PL2a rules); one row per (trip, kind, code, lower(coalesce(place_name,''))).
- `trip_members(trip_id → trips ON DELETE CASCADE, member_id → household_members ON DELETE CASCADE)`: primary key (trip_id, member_id).
- `plan_fare_watches.trip_id`: nullable, FK to `trips(id)` ON DELETE CASCADE, unique where not null.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Postgres on the default local socket | **yes** | existing | `psql -d postgres -Atc "select 1"` gives `1` | filled at G0 |
| T2 | Scratch DBs `b8_tv1a_conv` (conversion checks) and `b8_tv1a_throwaway` (integration suite) | **yes** | acceptance #6 and #14 create them | after #6: `psql -d b8_tv1a_conv -Atc "select count(*) from information_schema.tables where table_name in ('trip_places','trip_members')"` gives `2` | filled at G1 |
| T3 | Integration guard accepts any DB name except the real one | **yes** | existing `apps/web/lib/testDbGuard.setup.ts` | after #14: `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_tv1a_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/trips/trips.test.ts); echo "exit=$?"` gives `exit=0` | filled at G0 |
| T4 | Unit config includes `lib/**/*.test.ts` and `../../packages/contracts/**/*.test.ts`; integration config includes only `app/api/v1/**/*.test.ts` | **yes** | existing | `grep -c "app/api/v1/\*\*/\*.test.ts" apps/web/vitest.integration.config.mts` gives `1` | filled at G0 |
| T5 | No `SERPAPI_*`, `FARE_WATCH_*`, `VAPID_*`, `ANTHROPIC_*` in the gate shell | **yes** | n/a | `env \| grep -cE '^(SERPAPI_\|FARE_WATCH_\|VAPID_\|ANTHROPIC_)'` gives `0` | filled at G0 |
| T6 | Fixture files, created by the implementer: `apps/web/lib/travel/fixtures/tv1a-seed.sql` (the fixture below, SQL only, applied to a DB migrated up to `1794500000000_fare_watch`), `apps/web/lib/travel/fixtures/tv1a-checksums.sql` (prints the checksum lines below) | **yes, implementer creates** | per the fixture definition | `ls apps/web/lib/travel/fixtures/tv1a-*.sql \| wc -l \| tr -d ' '` gives `2` | implementer |
| T7 | No iCloud-evicted files | **yes** | n/a | `find apps/web packages/contracts migrations -flags +dataless -not -path '*/node_modules/*' -not -path '*/.next/*' 2>/dev/null \| wc -l` gives `0` | filled at G0 |
| T8 | Port 3198 free; HTTP gift script green on HEAD | **yes** | existing | `lsof -nP -iTCP:3198 -sTCP:LISTEN \| wc -l` gives `0`, then `node apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"` ends `exit=0`; the orchestrator records its last `OK H1-H..` line | filled at G0 |
| T9 | Live Plaid, network at test time, LLM access, new npm packages, a browser | **NO** | n/a | n/a | n/a |

Known flakes, recorded as pre-existing when they appear alone: `yearEndMoves.test.ts` fails on the 1st of any month; `loyaltyRedemptions.test.ts` can trip when a log timestamp contains `22.22`; `gifts/giftSync.test.ts` and source-scan tests can time out under load (a retry that passes alone is recorded, not hidden). Anything else failing is this task's.

### The conversion fixture (T6), defined here so every expected result below is literal
Seeded into a DB migrated to `1794500000000` (the TV1a migration reverted), by `tv1a-seed.sql`. The seed uses only ids it creates and refers to rows by name.
- Members `ZQTV Ann`, `ZQTV Bob`, `ZQTV Cy`.
- `place_visits`: V1 Ann country `JP` 2019; V2 Bob country `JP` 2019; V3 Ann country `JP` year NULL; V4 Cy country `JP` year NULL; V5 Ann state `TX` 2023; V6 Bob park `yell` 2021; V7 Cy country `FR` year = the current year (`extract(year from current_date)`); V8 Ann country `ZZ` 2020 (orphan, not in the catalog).
- Trips: `ZQTV Spring` (day period 2099-06-08 to 2099-06-14, a budget, one `hotel` line, one `trip_charges` row on an existing or seeded transaction, one `trip_dismissals` row) and `ZQTV Old` (month period 2024-03, no budget, no lines). The charge and dismissal rows exist only to prove they survive; the seed may insert whatever minimal `transactions` row the existing integration helpers insert.
- `place_plans` (ids ascending in this order): P1 country `IT` month 2099-05, members Ann and Bob, unlinked; P2 state `CA` day 2099-06-10, member Cy, linked to `ZQTV Spring`; P3 country `MX` day 2099-06-10, member Ann, linked to `ZQTV Spring`; P4 country `JP` name `Kyoto` day 2099-07-01, member Bob, unlinked; P5 country `DE` day 2020-03-01, member Bob, unlinked (past); P6 country `ZZ` day 2099-08-01, member Ann, unlinked (orphan).
- `plan_fare_watches`: W1 on P1 (destinations `{FCO}`); W2 on P2 (`{HND}`, nights 7); W3 on P3 (`{HND,NRT}`, nights 9); W4 on P4 (`{NRT}`). No checks or deals are required.

Expected after conversion (all literal, used by #9 to #13): 10 `trips` rows (the 2 above plus 8 new: five from visits V1+V2, V3+V4, V5, V6, V7; three from plans P1, P4, P5); 1 undated item; 1 item with `went`; `ZQTV Spring` gains places `country:MX,state:CA` and members `ZQTV Ann,ZQTV Cy` and keeps every other column; orphans V8 and P6 converted to nothing.

## Acceptance commands
All run under `bash` from the repo root `/Users/andreianpilogov/Documents/b8/app`. `UC=postgresql://localhost/b8_tv1a_conv`, `PC="psql -d b8_tv1a_conv -v ON_ERROR_STOP=1 -Atq"`, `U=postgresql://localhost/b8_tv1a_throwaway`. Files marked (new) are created by this task; a missing file makes vitest exit non-zero, which is intended.

| # | Command | Expected |
|---|---|---|
| 1 | `npx tsc --noEmit --incremental false -p apps/web; echo "exit=$?"` | `exit=0` |
| 2 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l)` | `0` |
| 3 | `npx eslint $(git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs)$'); echo "exit=$?"` | `exit=0` |
| 4 | `(cd apps/web && npx vitest run ../../packages/contracts/travel.test.ts ../../packages/contracts/trips.test.ts); echo "exit=$?"` | `exit=0`; TV1-C1 to C8 pass (new file at least 40 tests; `trips.test.ts` keeps every pre-existing case green, none deleted or weakened) |
| 5 | `(cd apps/web && npx vitest run lib/domain/travelItems.test.ts); echo "exit=$?"` | `exit=0`; TV1-U1 to U6 pass (new file, at least 20 tests, pure functions, no database) |
| 6 | Command block C (up all, down one, seed, checksums, up) | prints `up1=0 down=0 seed=0 up2=0` then `trips-unchanged-by-down=0` then the diff of old-table checksums as empty, see block |
| 7 | Command block D (shape of the converted data) | the 12 output lines listed under the block, exactly |
| 8 | Command block E (constraints and cascades) | `half-null=1 name-on-park=1 dup-place=1 bad-code=1 dup-member=1 dup-watch=1` then `0\|0` then `1\|2` |
| 9 | Command block F (up, down, up, same result) | `down2=0 trips-after-down=0 up3=0 same=0` |
| 10 | `(cd apps/web && DATABASE_URL=$UC npx vitest run --config vitest.integration.config.mts app/api/v1/trips/travelConversion.test.ts); echo "exit=$?"` (new file; run immediately after #6/#7, before #9) | `exit=0`; TV1-V1 to V6 pass (at least 12 tests): through the store reads `listTrips`, `tripDetail` and the `travel/map` route handler, the converted items carry the names `Japan`, `Japan`, `Texas`, `Yellowstone`, `France`, `Italy`, `Kyoto, Japan`, `Germany`; the state and country with the same code `DE`/`CA` are not confused (`Germany` not `Delaware`, state `CA` stays `California` on the merged trip's place label); the undated item is in the Past list after every dated past item |
| 11 | `(cd apps/web && DATABASE_URL=$UC npx vitest run --config vitest.integration.config.mts app/api/v1/travel/travelMap.test.ts); echo "exit=$?"` (new; same DB as #10, but the test seeds and cleans its own `ZQTVMAP` rows and asserts only on them) | `exit=0`; TV1-M1 to M8 pass (at least 16 tests) |
| 12 | `dropdb --if-exists b8_tv1a_throwaway; createdb b8_tv1a_throwaway && DATABASE_URL=$U npx node-pg-migrate up -m migrations; echo "exit=$?"` | last line `exit=0`; `1794600000000_travel_items` in the applied list |
| 13 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/travelItems.test.ts); echo "exit=$?"` (new) | `exit=0`; TV1-I1 to I12 pass (at least 30 tests) |
| 14 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts); echo "exit=$?"` | `exit=0`, no failed file: the whole tier-2 suite including the UNEDITED places, plans, plansFree, plansTrip, fareWatch, fareRun, trips, tripSuggest, tripBudget, tripBadge suites |
| 15 | `(cd apps/web && npx vitest run); echo "exit=$?"` | `exit=0`, no failed file; record the `Test Files` and `Tests` counts against the GATES.md baseline plus the new unit files; known flakes noted as pre-existing |
| 16 | `git status --porcelain \| awk '{print $NF}' \| grep -E 'placePlansUi\|placePlansFreeUi\|placePlansTripUi\|placesUi\|placesFillUi\|fareWatchUi\|tripsUi\|tripBudgetUi\|tripSuggestUi\|tripBadgeWiring\|placePlans\.test\|placePlansFree\.test\|placePlansTrip\.test\|places\.test\|fares\.test'; echo "grep-exit=$?"` | prints nothing then `grep-exit=1` (no pre-existing places, plans, fares or UI test file is edited) |
| 17 | `(cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts); echo "exit=$?"` | `exit=0` (the one new route is listed; wiring test W4 fails on an unlisted route) |
| 18 | `grep -c "app/api/v1/travel/map/route.ts" apps/web/lib/giftSurfaceRegistry.ts; grep -n "travel/map/route.ts" apps/web/lib/giftSurfaceRegistry.ts \| grep -c "no-transaction-data"` | `1` then `1` |
| 19 | `rm -rf apps/web/.next/dev; node apps/web/scripts/gifts-surface-check.mjs > "$TMPDIR/htv1a.txt"; echo "exit=$?"; tail -n 1 "$TMPDIR/htv1a.txt"` | `exit=0`, last line equal to the `OK H1-H..` line measured at T8 (unchanged: TV1a changes no page) |
| 20 | Command block S (scope guard) | prints nothing, then `grep-exit=1` |
| 21 | `git diff --quiet HEAD -- apps/web/app/trips apps/web/app/places apps/web/app/travel apps/web/app/api/v1/places apps/web/lib/placesStore.ts apps/web/lib/placePlansStore.ts apps/web/lib/fareWatchStore.ts apps/web/lib/fareWatch.ts apps/web/lib/scheduler.ts apps/web/components apps/web/public packages/contracts/places.ts packages/contracts/placePlans.ts packages/contracts/fares.ts packages/contracts/placesCatalog.ts apps/web/scripts; echo "exit=$?"` | `exit=0` (no UI, no old route, no old store, no FW1 code touched) |
| 22 | `grep -rnE "new Date\(\|Date\.now\|Date\.UTC\|console\.\|dangerouslySetInnerHTML" packages/contracts/travel.ts apps/web/lib/domain/travelItems.ts apps/web/lib/travelStore.ts apps/web/app/api/v1/travel; echo "grep-exit=$?"` | `grep-exit=1` |
| 23 | `grep -rnwiE "transactions\|accounts\|budget_categories\|visibleTransactions\|trip_charges" packages/contracts/travel.ts apps/web/lib/travelStore.ts apps/web/app/api/v1/travel --include=*.ts --exclude=*.test.ts; echo "grep-exit=$?"` | `grep-exit=1` (the map reads no ledger table) |
| 24 | `git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs\|sql\|json)$' \| grep -v 'fixtures/' \| xargs grep -nE '[0-9]{1,3}(,[0-9]{3})+\|\$[0-9]+[.,][0-9]'; echo "grep-exit=$?"` | `grep-exit=1` (no money-looking figure outside fixtures; the fixture files are reviewed by hand at G3 for fabricated round values only) |
| 25 | `npm run build; echo "exit=$?"` | `exit=0`; route list includes `ƒ /api/v1/travel/map` and still every `/api/v1/places/**` route and `/places`, `/trips`, `/trips/[id]`, `/travel` pages; exactly one new `api` route |

### Command blocks
Block C (#6). Applies every migration, reverts only the TV1a one, seeds the fixture, records checksums, re-applies.
```
dropdb --if-exists b8_tv1a_conv; createdb b8_tv1a_conv
DATABASE_URL=$UC npx node-pg-migrate up -m migrations >/dev/null; echo "up1=$?"
DATABASE_URL=$UC npx node-pg-migrate down -m migrations >/dev/null; echo "down=$?"
PC="psql -d b8_tv1a_conv -v ON_ERROR_STOP=1 -Atq"
$PC -f apps/web/lib/travel/fixtures/tv1a-seed.sql >/dev/null; echo "seed=$?"
$PC -f apps/web/lib/travel/fixtures/tv1a-checksums.sql > "$TMPDIR/tv1a-before.txt"
$PC -c "select md5(string_agg(t::text, '|' order by id)) from trips t" > "$TMPDIR/tv1a-trips-before.txt"
DATABASE_URL=$UC npx node-pg-migrate up -m migrations >/dev/null; echo "up2=$?"
$PC -f apps/web/lib/travel/fixtures/tv1a-checksums.sql > "$TMPDIR/tv1a-after.txt"
diff "$TMPDIR/tv1a-before.txt" "$TMPDIR/tv1a-after.txt"; echo "old-tables-diff=$?"
```
`tv1a-checksums.sql` prints, one line each, an md5 of the whole text of every row (ordered by id or primary key) of: `place_visits`, `place_plans`, `place_plan_members`, `trip_lines`, `trip_charges`, `trip_dismissals`, `fare_checks`, `fare_deals`, `fare_deal_notices`, `fare_settings`, `fare_search_usage`; and of `plan_fare_watches` over every column EXCEPT `trip_id` and `destinations`; and of `trips` over the columns `id, name, note, precision, start_text, end_text, budget` restricted to the two seeded trips `ZQTV Spring` and `ZQTV Old`. Expected output of block C: `up1=0`, `down=0`, `seed=0`, `up2=0`, then `old-tables-diff=0` (the diff is empty, so the migration changed no old row, no money column, no line, no charge, no dismissal, and left the two seeded trips' own columns identical). A stub migration that only creates tables passes this line but fails #7, so the pair is not vacuous.

Block D (#7). Run on `b8_tv1a_conv` right after block C. Each query prints one value. The items converted from visits and plans are the trips that are neither seeded trip.
```
PC="psql -d b8_tv1a_conv -v ON_ERROR_STOP=1 -Atq"
$PC -c "select count(*) from trips"
$PC -c "select count(*) from trips where precision is null and start_text is null and end_text is null"
$PC -c "select count(*) from trips where went"
$PC -c "select count(*) from trip_places where place_code = 'ZZ'"
$PC -c "select count(*) from trip_places where trip_id = (select id from trips where name = 'ZQTV Old')"
$PC -c "select string_agg(place_kind||':'||place_code, ',' order by place_kind, place_code) from trip_places where trip_id = (select id from trips where name = 'ZQTV Spring')"
$PC -c "select string_agg(m.display_name, ',' order by m.display_name) from trip_members tm join household_members m on m.id = tm.member_id where tm.trip_id = (select id from trips where name = 'ZQTV Spring')"
$PC -c "select count(*) from plan_fare_watches where trip_id is not null"
$PC -c "select count(*) from plan_fare_watches where trip_id is null"
$PC -c "select destinations::text||'|'||nights from plan_fare_watches where trip_id = (select id from trips where name = 'ZQTV Spring')"
$PC -c "select count(*) from place_visits"
$PC -c "select count(*) from place_plans"
echo ---
$PC -c "select p.place_kind||':'||p.place_code||':'||coalesce(p.place_name,'')||':'||coalesce(t.precision,'-')||':'||case when t.start_text = to_char(current_date,'YYYY') then 'CY' else coalesce(t.start_text,'-') end||':'||t.went||':'||(select string_agg(m.display_name, ',' order by m.display_name) from trip_members tm join household_members m on m.id = tm.member_id where tm.trip_id = t.id) from trip_places p join trips t on t.id = p.trip_id where t.name not in ('ZQTV Spring','ZQTV Old') order by 1 collate \"C\""
```
Expected, in order (12 single-value lines, then `---`, then 8 lines):
```
10
1
1
0
0
country:MX,state:CA
ZQTV Ann,ZQTV Cy
3
1
{HND,NRT}|7
8
6
---
country:DE::day:2020-03-01:false:ZQTV Bob
country:FR::year:CY:true:ZQTV Cy
country:IT::month:2099-05:false:ZQTV Ann,ZQTV Bob
country:JP::-:-:false:ZQTV Ann,ZQTV Cy
country:JP::year:2019:false:ZQTV Ann,ZQTV Bob
country:JP:Kyoto:day:2099-07-01:false:ZQTV Bob
park:yell::year:2021:false:ZQTV Bob
state:TX::year:2023:false:ZQTV Ann
```
(Block D result for `trips` count is 10; "3" fare watches carry a `trip_id`, W1, W4 and W2; W3 keeps NULL; the union on `ZQTV Spring`'s watch is `{HND,NRT}` with W2's nights 7, not W3's 9.)

Block E (#8). Constraint and cascade checks on `b8_tv1a_conv`, after block D.
```
PC="psql -d b8_tv1a_conv -v ON_ERROR_STOP=1 -Atq"
$PC -c "update trips set start_text = null where name = 'ZQTV Old'" >/dev/null 2>&1; echo "half-null=$?"
$PC -c "insert into trip_places (trip_id,place_kind,place_code,place_name) select id,'park','yell','X' from trips where name = 'ZQTV Old'" >/dev/null 2>&1; echo "name-on-park=$?"
$PC -c "insert into trip_places (trip_id,place_kind,place_code) select id,'country','IT' from trips where name = 'ZQTV Old'"
$PC -c "insert into trip_places (trip_id,place_kind,place_code) select id,'country','IT' from trips where name = 'ZQTV Old'" >/dev/null 2>&1; echo "dup-place=$?"
$PC -c "insert into trip_places (trip_id,place_kind,place_code) select id,'country','jp' from trips where name = 'ZQTV Old'" >/dev/null 2>&1; echo "bad-code=$?"
$PC -c "insert into trip_members (trip_id,member_id) select t.id, m.id from trips t, household_members m where t.name = 'ZQTV Spring' and m.display_name = 'ZQTV Ann'" >/dev/null 2>&1; echo "dup-member=$?"
$PC -c "update plan_fare_watches set trip_id = (select id from trips where name = 'ZQTV Spring') where trip_id is null" >/dev/null 2>&1; echo "dup-watch=$?"
$PC -c "delete from trips where name = 'ZQTV Old'"
$PC -c "select (select count(*) from trip_places where trip_id not in (select id from trips))||'|'||(select count(*) from trip_members where trip_id not in (select id from trips))"
$PC -c "delete from household_members where display_name = 'ZQTV Cy'"
$PC -c "select (select count(*) from trips where name = 'ZQTV Spring')||'|'||(select count(*) from trip_members where trip_id = (select id from trips where name = 'ZQTV Spring'))"
```
Expected: `half-null=1`, `name-on-park=1`, `dup-place=1`, `bad-code=1`, `dup-member=1`, `dup-watch=1`, then `0|0` (deleting a trip removed its places and members, no orphan rows), then `1|1` (deleting a member removed only that member's membership: the trip survives, Ann remains). Note the first `insert` of `IT` on `ZQTV Old` is the control for `dup-place`: it must succeed (no echo, no error) so the second one proves the unique rule.

Block F (#9). Down, up again, same result (determinism and reversal).
```
PC="psql -d b8_tv1a_conv -v ON_ERROR_STOP=1 -Atq"
dropdb --if-exists b8_tv1a_conv; createdb b8_tv1a_conv
DATABASE_URL=$UC npx node-pg-migrate up -m migrations >/dev/null
DATABASE_URL=$UC npx node-pg-migrate down -m migrations >/dev/null
$PC -f apps/web/lib/travel/fixtures/tv1a-seed.sql >/dev/null
$PC -c "select md5(string_agg(t::text, '|' order by id)) from trips t" > "$TMPDIR/tv1a-trips-before.txt"
$PC -c "select md5(string_agg(x, '|' order by x)) from (select p.place_kind||p.place_code||coalesce(p.place_name,'')||coalesce(t.start_text,'-') as x from trip_places p join trips t on t.id = p.trip_id) s" 2>/dev/null
DATABASE_URL=$UC npx node-pg-migrate up -m migrations >/dev/null
$PC -c "select md5(string_agg(p.place_kind||p.place_code||coalesce(p.place_name,'')||coalesce(t.start_text,'-')||t.went::text||t.id::text, '|' order by t.id, p.place_kind, p.place_code, coalesce(p.place_name,'')) ) from trip_places p join trips t on t.id = p.trip_id" > "$TMPDIR/tv1a-conv-1.txt"
DATABASE_URL=$UC npx node-pg-migrate down -m migrations >/dev/null; echo "down2=$?"
$PC -c "select md5(string_agg(t::text, '|' order by id)) from trips t" > "$TMPDIR/tv1a-trips-after-down.txt"
diff "$TMPDIR/tv1a-trips-before.txt" "$TMPDIR/tv1a-trips-after-down.txt"; echo "trips-after-down=$?"
DATABASE_URL=$UC npx node-pg-migrate up -m migrations >/dev/null; echo "up3=$?"
$PC -c "select md5(string_agg(p.place_kind||p.place_code||coalesce(p.place_name,'')||coalesce(t.start_text,'-')||t.went::text||t.id::text, '|' order by t.id, p.place_kind, p.place_code, coalesce(p.place_name,'')) ) from trip_places p join trips t on t.id = p.trip_id" > "$TMPDIR/tv1a-conv-2.txt"
diff "$TMPDIR/tv1a-conv-1.txt" "$TMPDIR/tv1a-conv-2.txt"; echo "same=$?"
```
Expected: `down2=0`, `trips-after-down=0` (after the down the `trips` table is byte-identical to its state before the first up: the eight converted items are gone, the two seeded trips are as seeded, and the old model reads as before), `up3=0`, `same=0` (the second conversion has the same ids, places, years and flags as the first). A down that leaves converted items behind fails `trips-after-down`; a conversion whose order depends on row insertion order fails `same`. (The one `trip_places` md5 line printed with `2>/dev/null` is a harmless probe on a DB where the tables do not exist; the implementer may drop it from the block, the expected output lines above are the four `echo` lines only.)

Block S (#20). The scope guard.
```
git status --porcelain | awk '{print $NF}' | grep -vE '^(plan/|migrations/1794600000000_travel_items\.sql$|db/schema\.sql$|packages/contracts/(travel\.ts|travel\.test\.ts|trips\.ts|trips\.test\.ts|index\.ts)$|apps/web/(lib/(travelStore\.ts|tripsStore\.ts|tripsClient\.ts|giftSurfaceRegistry\.ts|domain/(travelItems\.ts|travelItems\.test\.ts|trips\.ts|tripBudget\.ts|tripWindow\.ts|tripBadge\.ts)|transactionTripBadge\.ts|travel/)|app/api/v1/(trips/|travel/|transactions/\[id\]/trip/)))'; echo "grep-exit=$?"
```
Any other changed path is a G0 amendment, not a silent edit. Existing test files under `apps/web/app/api/v1/trips/` that must change because a response shape changed (nullable fields) are edited only to adapt the shape, never to delete or weaken an assertion; the reviewer diffs each.

### Named test cases
**Contract tests, `packages/contracts/travel.test.ts` (new) and `trips.test.ts` (edited).** `today` and every date are literal strings; no clock.
- **TV1-C1 (past/upcoming rule, Q5).** With today `2027-03-10`: day item ending `2027-03-09` is past, ending `2027-03-10` is upcoming; month item `2027-03` is upcoming (not past), `2027-02` past; year item `2027` upcoming, `2026` past; undated is past with every `today`; `went: true` on an item ending `2099-12-31` is past; `went: true` on a dated past item is past (no flip); `went: false` and undated is still past.
- **TV1-C2 (trip schemas).** A create body with no `precision`, `start`, `end` parses (undated); with `precision` but no `start` or no `end` is refused; a half-set patch is refused; every pre-existing period case (wrong format, 30 February, end before start, year out of 2000 to 2100) stays refused; `places` refuses duplicates, a typed name on a park, a name over 60, a lower-case country code, an upper-case park code; `memberIds` refuses duplicates and non-positive ids; at most 50 members and a documented cap of places (the contract states it); `TripSummary` of an undated item parses with `periodStart`/`periodEnd` null and `periodLabel` `Date unknown`; a summary with `periodStart` null but `periodEnd` set is refused (null together).
- **TV1-C3 (suggestion response).** `windowFrom` and `windowTo` null together parse; one null refused; the dated case parses unchanged.
- **TV1-C4 (map derivation, Q9).** One member on one past item with place JP: visited, not planned; the same place also on an upcoming item: both facts; a place on an upcoming item only: planned only; a member not on the item: no fact; two past items, one dated 2019 one undated: the fact carries the 2019 item; only an undated past item: fact with `label: null`; an item with `went` and a future end: visited; a typed name inside JP on a past item: the member has JP visited and the count of countries is 1 (the name never counted separately); an item with places but no members: no fact; an orphan code: no fact and no count.
- **TV1-C5 (counts).** A member with visits to 2 countries, 1 state, 0 parks gets `{2,1,0}`; a member with none gets `{0,0,0}` (zero, not absent); the same country on three items counts once.
- **TV1-C6 (label rule).** The shared label function returns `Japan` for country JP, `Kyoto, Japan` for country JP with name `Kyoto`, `Germany` for country DE and `Delaware` for state DE, `Texas`, `Yellowstone`; `null` for `ZZ`; and for a fixed candidate list returns exactly what `planPlaceLabel` returns (the two copies cannot drift).
- **TV1-C7 (map schema).** Strict: an extra key refused; `visited` and `planned` facts parse; no member name, no note and no figure key can appear (a key named `budget`, `estimate`, `actual`, `note` or `memberName` is refused).
- **TV1-C8 (layering).** `travel.ts` imports only `zod`, `./places`, `./placePlans`, `./trips`; contains none of `new Date(`, `Date.now`, `Date.UTC`, `Intl.`, `toLocale`.

**Pure web tests, `apps/web/lib/domain/travelItems.test.ts` (new).**
- **TV1-U1** the Past order: dated past items in the pre-existing order, undated after them by id descending, with a dated item that has a LATER id than an undated one still placed before it. **U2** the roll-up filter: an undated item with a budget and a line is not in `planned` or `tripCount` for any year in 2000 to 2100; a dated item with the same data is. **U3** `defaultRollupYear` unchanged. **U4** the tab of a `went` item. **U5** the suggestion window of an undated item is null, of a dated item unchanged. **U6** the trip-badge first letter of an item with a derived name equals the first letter of the name.

**Integration tests (database `b8_tv1a_throwaway`, `app/api/v1/trips/travelItems.test.ts` new).** Each seeds what it asserts on; names are `ZQTV ...`; everything is cleaned up.
- **TV1-I1 (create undated).** `POST /api/v1/trips` with a name and no period: 201; `tab` is `past`; `periodLabel` is `Date unknown`; it is in `GET /trips?tab=past` after every dated past item and absent from `?tab=upcoming`; absent from `GET /trips/rollup?year=Y` for the current year and for 2099 even though it has a budget and a line.
- **TV1-I2 (dated stays dated).** Every pre-existing request still gives the same response bytes for a dated trip that has no places, no members and `went` false, except the three new keys (`went`, `places`, `memberIds`) with their empty values (asserted by key set and values).
- **TV1-I3 (add a date).** PATCH of an undated item with a day period: the item moves to Upcoming or Past by its date, is counted by the roll-up in its start year; PATCH back to undated (explicit nulls) is accepted and reverses it; PATCH with only `start` is 400.
- **TV1-I4 (places and members).** Create with two places (one catalog, one typed name inside a country) and two members: the answer lists them in a fixed order and `GET /trips/[id]` reads the same; PATCH replaces both lists wholesale; an absent key leaves the list unchanged; `places: []` clears it. Refusals, each 400 `INVALID_INPUT` and nothing stored: duplicate place, typed name on a park, orphan code `ZZ`, lower-case code, unknown member id, 51 members.
- **TV1-I5 (same code, two kinds).** An item with country `DE` and state `DE` stores both; a label is `Germany` and `Delaware`; a duplicate of either is refused.
- **TV1-I6 (delete).** `DELETE /trips/[id]` removes places, members, lines, charges and dismissals; no other item's rows change; deleting a household member removes only that membership.
- **TV1-I7 (money untouched).** For a dated item with a budget, a line and a charge: `estimate`, `actual`, `difference`, `budget`, `budgetDifference`, `chargeCount` are identical before and after adding places, members and `went`. A charge that is gift-masked for the viewer, hidden, half of a transfer or on an untracked account is in no figure and not counted, for an undated item too (negative control for eligibility).
- **TV1-I8 (suggestions).** For an undated item: 200, `windowFrom` and `windowTo` null, `total` 0, both lists `[]`; `candidates` lists Travel charges and `PUT /transactions/[id]/trip` links one to the undated item and unlinks it.
- **TV1-I9 (picker and badge).** The trip picker options and the badge SQL include an undated item; its badge letter is the first letter of its name.
- **TV1-I10 (auth).** No credential 401; a read-scope token on create/patch/delete 403 `INSUFFICIENT_SCOPE`; read-scope GET 200.
- **TV1-I11 (went).** `went: true` on an item with a future period: tab `past`, map fact visited, not planned, and not counted in the "planned" side; `went: false` restores.
- **TV1-I12 (old model independent).** A write through the old routes (`POST /places/plans`, `PUT /places/visits/...`) after the migration changes NO `trips` row and no `trip_places` row; a write through the new fields changes no `place_*` row. (Proves the two models are independent until TV1b.)

**Conversion tests (`travelConversion.test.ts`, run per #10).** **TV1-V1** names and kinds of the 8 converted items as in #10. **V2** the undated item is the last of `?tab=past`. **V3** `ZQTV Spring` detail: places `MX` then `CA` per the fixed order, members Ann and Cy, every other field as seeded. **V4** the `France` item has `went`, tab `past`, and the map shows France visited for Cy, not planned. **V5** no item and no map fact for `ZZ`. **V6** the map's per-member counts for the fixture: Ann `{countries 1 (JP), states 1 (TX), parks 0}` through visits plus plans only if their items are past: the test states the expected counts literally from the fixture and recomputes none of them in code.

**Map tests (`app/api/v1/travel/travelMap.test.ts`, new).** **TV1-M1** auth as I10. **M2** an empty database answers `{ members: [], facts: [] }` shape with zero counts for members, never an error. **M3** a past item and an upcoming item for the same place and member give both facts. **M4** `who` is not a parameter of this route (the page filters); a query string changes nothing. **M5** no key of the answer contains a trip name, note, line, budget or amount (assert by exact key set). **M6** a gift-masked charge on an item changes nothing in the answer (the route reads no ledger). **M7** member order is by id; facts by member id, then kind order country, state, park, then code in byte order. **M8** a member with `pin_color` has it in the answer as the palette key, never a hex.

## Negative controls
| # | Rule | Input that must be rejected or excluded | Asserted by |
|---|---|---|---|
| 1 | An undated item never counts toward any year's roll-up | An undated item with a budget and a line | #5 U2, #13 I1 |
| 2 | Past = undated or ended or `went` only | A month item in the current month; a year item in the current year; each must be upcoming | #4 C1 |
| 3 | A visit made this year must not turn into a planned pin | Fixture V7 (year = current year) | #7 (`went` count 1, `FR` row `true`), #10 V4 |
| 4 | Orphan codes are not converted | V8 (country `ZZ`) and P6 (country `ZZ`) | #7 (`ZZ` count 0) |
| 5 | Country and state with the same code are different places | Country `DE` (Germany) vs state `DE` (Delaware); state `CA` vs country `CA` | #10 V1/V3, #13 I5, #4 C6 |
| 6 | A typed name is allowed only inside a country or state | Typed name on park `yell` | #8 `name-on-park=1`, #13 I4 |
| 7 | One place once per item | Second `country:IT` on one item | #8 `dup-place=1` |
| 8 | Dates are all-or-nothing | `start_text` null with precision set | #8 `half-null=1`, #4 C2 |
| 9 | Members who share place and year are combined, members with different years are not | JP 2019 {Ann,Bob} vs JP undated {Ann,Cy} must be two items | #7 rows 4 and 5 |
| 10 | A plan linked to a trip does not create an item and does not change the trip's own columns | P2, P3 → `ZQTV Spring` | #7 (count 10), #6 old-tables-diff (trips columns) |
| 11 | The conversion never writes an old row, a money column, a line, a charge or a dismissal | Checksums before and after | #6 `old-tables-diff=0` |
| 12 | Two watches on one trip: only one keeps `trip_id`; destinations union capped at six | W2 and W3 | #7 lines 8 to 10, #8 `dup-watch=1` |
| 13 | The map reads no ledger and no money | A gift-masked charge; any key named budget/estimate/actual | #11 M5/M6, #23 |
| 14 | Money figures of an item are independent of its places, members and `went` | Adding all three | #13 I7 |
| 15 | Ineligible charges stay out of every figure, undated items included | Gift-masked, hidden, transfer, untracked-account charge | #13 I7 |
| 16 | The old model keeps working and is independent | A write to old routes must not touch new tables and vice versa | #14 (all old suites unedited), #13 I12, #16, #21 |
| 17 | No UI, no old route, no FW1 code is changed | Any diff in those paths | #21, #20 |
| 18 | No JS clock in added code | `new Date(`, `Date.now` | #22 |
| 19 | The migration's down removes exactly what up created | Eight converted items | #9 `trips-after-down=0` |
| 20 | Conversion is deterministic | Two runs | #9 `same=0` |

## Evidence required
- The #6 to #9 console output (up/down/up log with the four `echo` lines, the block D values and the block E results), pasted into GATES.md.
- The two checksum files from block C (before and after) and their empty diff.
- A table in the implementer's report: for each of the 8 converted items, source rows (visit ids or plan ids) and resulting item id, name, period, members, `went`.
- The list, produced by `grep -rn "trips\b" apps/web/lib apps/web/app --include=*.ts -l`, of every file that reads `precision`, `start_text` or `end_text` of a trip, each marked "handles NULL" with the line, so the reviewer can check that no consumer assumes a date (known consumers to start from: `tripsStore.ts`, `tripsClient.ts`, `domain/trips.ts`, `domain/tripBudget.ts`, `domain/tripWindow.ts`, `domain/tripBadge.ts`, `transactionTripBadge.ts`, `placePlansStore.ts` `loadTripOptions`/`loadTripPlaces`/`setPlanTrip`, `fareWatchStore.ts`). A consumer outside the scope guard that must change is a G0 amendment, not a silent edit; for the old files (`placePlansStore.ts`, `fareWatchStore.ts`) that read `trips`, the implementer demonstrates they still pass with an undated item present (it is excluded from `loadTripOptions` and `setPlanTrip` refuses it with the existing TRIP_ENDED_MESSAGE or a documented equivalent; see failure mode 5) WITHOUT editing them, or raises an amendment.

## Failure modes to test
1. **Nullable period leaks a crash.** A consumer that does `periodEnd >= today` on null (JS gives `false`, SQL gives NULL and the row silently drops out of a `WHERE`). Undated items vanishing from lists or the picker is the likeliest bug. Tests: I1, I8, I9, U1.
2. **`tripTab` with a `went` item** returns upcoming because only the period was read.
3. **Visit with the current year becomes a hollow planned pin.** V7 control.
4. **Year-only vs month-only precision mixed.** A year item whose `start_text` and `end_text` are different lengths; the shape CHECK must refuse it (existing CHECKs).
5. **Old code meets an undated item.** `loadTripOptions` (the plan form's Trip picker) and `setPlanTrip` read `trips.precision/start_text/end_text` and may throw or offer an item with null dates. After TV1a undated and converted items exist in `trips` while the old page still runs. Test: the old suites stay green on a DB that also holds an undated item (add one inside the I12 test and re-run the plan-to-trip link).
6. **Double count of an item in two places.** A JOIN of `trip_places` and `trip_members` multiplies rows; counts of members or of the roll-up come out too big. Use EXISTS or aggregate before join. Test: an item with 3 places and 3 members counts once in roll-up and in `tripCount`.
7. **Map fact for a member not on the item**, or for every member when the item has none.
8. **Typed name counted as a second country**; a typed name pinned at its own coordinates.
9. **Country/state code collision** (`DE`, `CA`, and any other shared two-letter code): a label lookup ignoring the kind.
10. **Plan→trip merge changes the trip.** The merge must add places and members only; name, note, budget, period untouched (checksum).
11. **Two plans merged into one trip with the same place** (e.g. two linked plans both `MX`): the item must hold the place once, members unioned.
12. **Fixture order dependence.** Ids of converted items depend on insertion order of source rows; the rule order in Ordering must be applied in SQL, not left to scan order.
13. **Float or text-sort artifacts** in year handling: year text `2019` vs `2023` compared as text is fine only within one precision; comparing a year item's `start_text` to a day `today` as text (`'2026' < '2026-12-25'` is true by prefix) wrongly classifies the current year as past or the current month as past. Test C1 boundary cases (year item of the current year is upcoming, current month is upcoming).
14. **`went` default true by accident**, or set for every converted visit.
15. **Down migration deletes the owner's own items** created after the up (not converted): acceptable ONLY for converted ones; the test is `trips-after-down=0` on a DB where an extra trip created before the first up is present (the seeded `ZQTV Old`) and on one created through the API after up in the integration suite (documented loss: items created after up with places/members lose them on down; an undated item created after up has no home in the old model; the down states what happens to it, per Rollback).
16. **Gift masking differences per viewer in the new fields**: places and members are household data, same for both users; only money figures differ per viewer. Test: the same item read as owner and as the other user has identical places, members, `went`, period.
17. **Orphan visibility.** A catalog change that later drops a code leaves an orphan on an item: it must be invisible on the map and in counts but deletable from the item (a patch replacing `places` with the visible set removes it).
18. **Map for a member with zero items** is `{0,0,0}` not missing; for zero members the answer is an empty list, not an error.

## Rollout (orchestrator, not the implementer)
Commit TV1a on local `main`; do NOT push to origin until TV1b is G4-PASS and committed, because between the two the old pages edit the old tables and the new model stops matching. If the owner insists on pushing TV1a alone, the conversion must be re-run by a forward "reconcile" migration, which is outside this spec. The deploy that carries TV1b applies migration `1794600000000_travel_items` against the real database; the owner takes the backups in the migration header first (see below). The real database's visit and plan counts are expected to convert without hand work, since orphans are skipped and counted in a migration NOTICE.

## Rollback
- **Before pushing anything:** `git reset` of the local TV1a commit; the dev DB is rolled back with `npm run migrate:down` (reverts exactly `1794600000000_travel_items`, see below). Nothing else changed, so the old app is intact.
- **After TV1b is deployed:** revert TV1b and TV1a code (git), then `npm run migrate:down` on the host. The down: removes `trip_places`, `trip_members`, `trips.went`, `plan_fare_watches.trip_id`; deletes the items the up created (identifiable by the migration's own provenance, the implementer's choice) and every undated item (it cannot exist in the restored NOT NULL columns; its places and members are lost with it, its lines, charges, links and dismissals go with the row by the existing cascades, so the down header says so and requires a `\copy` backup of `trips`, `trip_lines`, `trip_charges`, `trip_dismissals`, `trip_places`, `trip_members` first); then restores the NOT NULL and the shape CHECKs on the period columns. Because the old tables are never touched by TV1a/TV1b, a rollback loses only what the owner typed on the new model after the deploy (new items, edits to places and members); the old visits, plans, watches, checks and deals are all still there. After TV1d drops the old tables the rollback is restore-from-CSV only; TV1d's own spec states that and its migration header requires `\copy` backups of `place_visits`, `place_plans` and `place_plan_members` before it may run.
- The migration header carries the `\copy` backup commands to a path outside the repository and the instruction to revert application code before any `migrate:down`.

## Later sub-tasks (boundaries only; each gets its own SPEC.md)
- **TV1b, the Travel page, the detail page, redirects.** `/travel` becomes the Travel page (map on top with chips, `who`, World/US switch, zoom, tooltips, fills and pins from `GET /api/v1/travel/map`; tabs Upcoming/Past, "Date unknown" group at the bottom of Past; roll-up; add item; Nights & Miles button). `/travel/[id]` replaces `/trips/[id]` (figures, lines, charges, Suggested, candidates, places and members editing, `went` control "We already went", fare watch section left on its old plan-based UI until TV1c: a link from the item to its places is enough). `/travel/miles` is the old Nights & Miles page with a back link; `/travel?tab=balances|trips|certificates|inbox` redirects to `/travel/miles?tab=...`; `/trips`, `/trips/[id]`, `/places` redirect to `/travel`, `/travel/[id]`, `/travel` keeping query params (an old `/places?who=3&map=us` keeps `who` and `map`); every in-app link and the picker/badge links re-pointed; sidebar: Travel replaces Trips and Places, "Nights & Miles" leaves the sidebar (reached by the button) unless the owner wants both; gift-surface registry and HTTP script rows for `app/travel/page.tsx` (numeric-only), `app/travel/[id]/page.tsx` (text-bearing, H26 re-pointed), `app/travel/miles/page.tsx` (numeric-only, H11 to H21 URLs re-pointed to `/travel/miles`), and removal of the three old page rows; every Ui test and the `loyalty.test.ts` sidebar tests migrated. The item form's Add control writes through the extended trips routes. No data change.
- **TV1c, fare watch on items.** `GET/PUT/DELETE /api/v1/trips/[id]/fare-watch` replace the plan route; the daily job's planner reads item dates (day: that day; month: the 7th, 14th, 21st; year or undated: no search, with a page sentence) and `adults` = member count (at least 1, at most 9), keeps `nights`, cap, cadence, deals and push unchanged; summaries and the dashboard card link to `/travel/[id]`; the watch is removed when the item is deleted (FK) and closed when the item becomes past (a past item's open deals are not shown); `plan_fare_watches` is keyed by `trip_id`; search keys for a plan converted one to one (same day, same member count, same airports) must be byte-identical to before, so history continues. Gate: one `fareRun` suite run unedited except for its keying.
- **TV1d, retire the old.** Remove the old routes, components, stores, tests and the `place_*` tables by a forward migration with `\copy` backups; remove the TV1a "independent models" tests (I12); sweep `giftSurfaceRegistry` rows and docs. Needs the owner's go-ahead after living on TV1b/c for a while.


## Amendments at G0 (orchestrator, from owner answers D11–D14 in ITEM.md)

- **A0a (D11, supersedes the parenthesis in Q11 and extends Q5, Q9, the contract table and the fixture).**
  New column `trips.needs_confirm BOOLEAN NOT NULL DEFAULT FALSE` ("Did you go?" pending), with
  `CHECK (NOT (went AND needs_confirm))`. The migration sets it TRUE only on an item converted from an
  UNLINKED plan whose date (day: the day; month: the month's last day) is before `CURRENT_DATE`; every
  other row FALSE. **Q5 becomes:** an item is past when `NOT needs_confirm` AND (undated OR period end
  before `CURRENT_DATE` OR `went`); otherwise upcoming. **Q9:** a `needs_confirm` item is upcoming, so
  its places are planned, never visited. **Contracts:** `TripCoreShape` gains `needsConfirm: boolean`;
  no request schema accepts `needsConfirm: true` (only the migration sets it); a PATCH with
  `went: true` on a `needs_confirm` item stores `went = true, needs_confirm = false` in one statement
  (this is "Yes"); delete is "Remove"; a PATCH `needsConfirm: false` alone (keep it upcoming, not
  visited) is also accepted. Down migration drops the column.
  **Fixture P5** (DE 2020-03-01, Bob) now converts to an item with `needs_confirm = true`, tab
  `upcoming`, map: DE planned for Bob, not visited. Expected after conversion adds "1 item with
  `needs_confirm` (`Germany`)". The #9 row line `country:DE::day:2020-03-01:false:ZQTV Bob` is
  unchanged (it prints `went`); the implementer adds one acceptance line
  `$PC -c "select name from trips where needs_confirm"` giving exactly `Germany`, and tests
  **TV1-C1b** (needs_confirm dated in the past is upcoming; with `went` impossible by CHECK),
  **TV1-V4b** (Germany in `?tab=upcoming`, absent from `?tab=past`, DE planned not visited for Bob),
  **TV1-I11b** (PATCH `went: true` clears `needs_confirm`; request with `needsConfirm: true` → 400).
  Failure mode added: needs_confirm set on a LINKED plan's trip, or on a future plan.
- **A0b (D14, supersedes Q4's label clause for TV1b only):** TV1b relabels Nights & Miles' "Trips" tab
  "Bookings"; `?tab=trips` value unchanged. No TV1a effect.
- **A0c (D13):** TV1b sidebar: one Travel row (replaces Trips and Places), no Nights & Miles row. No
  TV1a effect.
- **A0d (G1 return B1, orchestrator decision under D9).** Real data (read 2026-12-25): visits with a
  first-visit year below 2000 exist (earliest in the 1980s); most visits are undated. Option (a):
  a trip period's year unit widens to 1900–2100 in `trips_start_text_shape` / `trips_end_text_shape`
  and the `trips.ts` period functions (new constant for the period floor); the roll-up year query keeps
  2000–2100 through its own constant. TV1-C2's "year out of 2000 to 2100 refused" becomes "year out of
  1900 to 2100 refused"; add a case that a 1984 year period is accepted and a 1899 one refused, and that
  `GET /trips/rollup?year=1999` is still 400. Fixture gains V9: Bob country `GB` 1984 → item
  `United Kingdom`, precision year, `1984`, past (expected-after-conversion counts grow by one item;
  the guardian updates the literal counts and the #9 rows, recording each change in CONTRACT.md).
- **A0e (G1 return, minor).** #8's last expected line is `1|1` (not `1|2`). Converted items get explicit
  ids `max(id)+row_number()` in the Ordering rule's order, then `setval`; the down `setval`s to the
  remaining max (or 1, `is_called=false` when empty) so Block F `same=0` holds. Q8 names come from a
  `VALUES` table (countries, states, parks) embedded in the migration, scoped to the conversion; C6 and
  #10 pin its agreement with `placesCatalog.ts`.
- **A1 (G1 outcome).** Where SPEC literals and CONTRACT.md's post-V9 expected results differ, CONTRACT.md
  wins: Block D = 12 lines `11,1,1,0,0,country:MX,state:CA,ZQTV Ann,ZQTV Cy,3,1,{HND,NRT}|7,9,6`, `---`,
  then 9 rows (adds `country:GB::year:1984:false:ZQTV Bob`); `select name from trips where needs_confirm`
  = `Germany`; Block E last line `1|1`; Block F converted ids 3–11. Seed adds V9 only. Web consumers of
  TripSummary/TripDetail must be adapted (tsc -p apps/web red at G1 by design); period-year error text is
  now `year must be 1900 to 2100`.
- **A2 (G2 return 1, orchestrator).**
  - B1: #16/#21 exempt `app/trips/[id]/page.tsx`, `components/TripHeader.tsx`,
    `components/TripSuggestions.tsx` and the three `lib/trip*Ui.test.ts` fixtures, for null-safety and
    fixture-shape fixes ONLY: an undated item's trip page renders "Date unknown" and never throws; the
    edit form of an undated item opens without a period preset; Suggested shows nothing for a null
    window. No other visible change to dated trips.
  - B2: fixture V3 moves to a fourth member `ZQTV Dee` (place_visits is unique per member+place); the
    Block D line becomes `country:JP::-:-:false:ZQTV Cy,ZQTV Dee`. Accepted.
  - B3: Block D's final query is replaced by the subquery form `order by x collate "C"`; same rows.
  - B4: `lib/placePlansStore.ts` is in scope for: `loadTripOptions` excludes undated items;
    `judgeTrip` / `loadTripPlaces` / `setPlanTrip` treat an undated item as ended (link refused 400, no
    500). TV1-I12 stays as written.
  - B5 (new, prod risk): the transaction-sheet Trip picker (cap 200) must order undated items AFTER every
    dated one, so converted undated visits never push a dated trip off the list. Test: with 250 undated
    items and one dated trip, the dated trip is in the options.
