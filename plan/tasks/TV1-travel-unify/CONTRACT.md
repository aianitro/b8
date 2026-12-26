# TV1a contract surface (contract-guardian, G1)

Sub-task TV1a of TV1-travel-unify. Authority: SPEC.md and its amendments A0a (needs_confirm), A0d (period year floor 1900,
fixture V9), A0e (explicit ids, `#8` is `1|1`, embedded name table). No shell was available to the guardian: nothing below
was executed. The orchestrator runs the commands in the last section.

## Change classification (BUILD.md section 9.2)

**Breaking (controlled).** Three `trips` columns (`precision`, `start_text`, `end_text`) go from NOT NULL to nullable and
every trip payload gains `went`, `needsConfirm`, `places`, `memberIds` with the period fields nullable. Every consumer is in
this repository; the implementer updates them in TV1a. New tables and columns are additive. `db/schema.sql` is in step.
No old table is dropped. The only writes to an old table are `plan_fare_watches.trip_id` (new column) and the
`destinations` of the one surviving watch on a trip that had several.

## Rationale

- **The item is the `trips` row (Q1).** Widening keeps the transaction link, the badge, the picker, dismissals and the roll-up.
- **Dates are nullable together (D5).** Three columns, one CHECK (`trips_period_all_or_none`), so a half-set period is
  unstorable and "unknown" is never an empty string or a sentinel year.
- **Year floor 1900 for periods (A0d).** `place_visits.first_year` allows 1900 to 2100 and real data holds visits from the
  1980s. The roll-up keeps 2000 to 2100 through the unchanged `TRIP_YEAR_MIN`; the period floor is the new
  `TRIP_PERIOD_YEAR_MIN`.
- **`went` and `needs_confirm` are stored, Past/Upcoming is not.** Past depends on `CURRENT_DATE` and changes every midnight.
  `went` exists because a visit of the current year is a year-period item that ends on 31 December. `needs_confirm` is the D11
  "Did you go?" state; only the migration sets it.
- **Places and members are child tables with cascades.** An item may have none of either (every existing trip).
- **No stored count, no stored map, no stored "current".** The map and per-member counts are derived (`deriveTravelMap`).
- **Explicit ids (A0e).** The conversion inserts `max(id)+row_number()` in the stated order and moves the sequence to at least
  the largest id; the Down moves it back to the remaining maximum. Up, down, up therefore yields the same ids.

## Files (all inside the contract surface)

| File | Change |
|---|---|
| `migrations/1794600000000_travel_items.sql` (new) | Up and Down, header with backups, conversion Q10/Q11/Q12, A0a, A0d, A0e |
| `db/schema.sql` | `trips` columns and CHECKs, `plan_fare_watches.trip_id` and its unique index, `trip_places`, `trip_members`, `trip_conversion_origins` |
| `packages/contracts/trips.ts` | nullable period, `went`, `needsConfirm`, `places`, `memberIds`, create/patch rules, suggestions window nullable, new constants and `compareTripItemPlaces` |
| `packages/contracts/travel.ts` (new) | `tripIsPast`, `travelPlaceLabel`, `deriveTravelMap`, the map schemas |
| `packages/contracts/index.ts` | one `export * from './travel'` line |
| `packages/contracts/travel.test.ts` (new) | TV1-C1, C1b, C4, C5, C6 (incl. migration name table vs catalog), C7, C8 |
| `packages/contracts/trips.test.ts` | adapted fixture, A0d year case, new TV1-C2 and TV1-C3 describes |
| `plan/tasks/TV1-travel-unify/CONTRACT.md` (new) | this file |

Not touched: `places.ts`, `placePlans.ts`, `fares.ts`, `placesCatalog.ts`, any committed migration, any store, route, component,
page or fixture file. `apps/web/lib/giftSurfaceRegistry.ts` (the one `travel/map` row) is the implementer's, not the contract's.

## Deviations from the spec, each with its reason

1. **New table `trip_conversion_origins (trip_id, source)`.** The spec leaves "the migration's own provenance" to the guardian.
   The Down must delete exactly the items the Up created and nothing the owner made before or after; ids alone cannot say
   that. The table records a past fact, not a derived value. Not read at run time; TV1d may drop it.
2. **Extra CHECK `trips_confirm_needs_date` (needs_confirm requires a date).** Without it "pending, upcoming, undated" is
   storable and contradicts Q5 (undated is past on every day). Consequence for the implementer: a PATCH that makes an item
   undated while `needs_confirm` is true must clear the flag in the same statement or answer 400; the database refuses
   otherwise. Also `trips_went_confirm_exclusive` as A0a states.
3. **Response schemas enforce coherence** (`checkTripCore`): undated or `went` implies tab `past`; `needsConfirm` implies tab
   `upcoming`; the label is `Date unknown` exactly when undated; both flags never true. Places must be in
   `compareTripItemPlaces` order and members ascending. This makes the store's ordering and flag handling checkable.
4. **Create accepts explicit `null` for precision/start/end** as well as absence (both mean undated); any other combination
   is refused on the first missing field. Patch undates with all three `null` and refuses every half-null, including a lone
   `start: null`.
5. **`needsConfirm` is accepted in a PATCH only as the literal `false`;** a create body refuses the key (strict object). So a
   request with `needsConfirm: true` fails on both.
6. **`TripSuggestionsResponseSchema`:** both window ends null together, and then `total` is 0 and both lists empty (Q13).
7. **Map members carry no display name** (`{ id, pinColor, counts }`), because C7 forbids a member name in the answer. The old
   `/places` answer carried names. TV1b/TV1d must give the page its names from somewhere else before `/api/v1/places` goes.
8. **`tripIsPast` takes the period's last day (`periodEnd`), `went`, `needsConfirm`** and today as a string; callers derive the
   last day with `tripPeriodBounds` or the stored `periodEnd`. This avoids a second end-of-month implementation.
9. **`travelPlaceLabel` delegates to `planPlaceLabel`** instead of copying it, so the two cannot drift (C6 still compares them).
10. **A converted name is cut to 80 characters** (then trimmed) when "typed name, parent name" is longer, because a trips name
    is limited to 80 and a typed name may be 60. The full typed name stays in `trip_places.place_name`.
11. **A watch alone on its item keeps its stored destination order.** Only a merge (several watches on one trip) sorts and
    unions. The spec's F2 says the union is ascending; for a single watch nothing is merged, so nothing is rewritten.
12. **An orphan plan linked to an existing trip contributes neither its place nor its members** (Q11: "its place and members
    are added"; with no valid place there is nothing to add, and a members-only link would claim a trip nobody can see).
13. **`trips.ts` now imports `./places` and `./placePlans`** (catalog lookup and the typed-name rule, shared not copied). Its
    layering comment is updated. If the repository has a layering test that pins `trips.ts` to `zod` only, it will fail and
    needs the same update; the guardian could not search for one.
14. **Period year-range message changed** from `year must be 2000 to 2100` to `year must be 1900 to 2100` (built from the
    constants). A route test or UI test that asserts the old text must be adapted by the implementer.
15. **The visit-item order uses kind order country, state, park** (the contract's `PLACE_KINDS` order), not alphabetical kind.

## Changes to pre-existing test cases (authorised by A0d, recorded as the spec requires)

- `trips.test.ts` case "refuses years outside 2000 to 2100" becomes "refuses period years outside 1900 to 2100": 1899 and
  2101 refused, 1900, 1984, 2000 and 2100 accepted. The roll-up cases (`1999` refused for the query and the response) are
  untouched and a new case pins them.
- The shared `core` fixture gains `went`, `needsConfirm`, `places`, `memberIds` (every trip payload now carries them).
  No assertion was deleted or weakened.

## Fixture and literal-count changes (A0d, A0a), for the implementer's `tv1a-seed.sql` and `tv1a-checksums.sql`

Add visit **V9: Bob, country `GB`, first year 1984** to the seed. Nothing else in the seed changes. New literal results:

| Quantity | Was | Now |
|---|---|---|
| `trips` rows after conversion | 10 | **11** (2 seeded + 6 visit items + 3 plan items) |
| undated items | 1 | 1 |
| items with `went` | 1 | 1 (`France`) |
| items with `needs_confirm` | (not in spec body) | 1 (`Germany`, from P5) |
| `place_visits` rows | 8 | **9** |
| `place_plans` rows | 6 | 6 |
| fare watches with `trip_id` / without | 3 / 1 | 3 / 1 |
| block D detail rows | 8 | **9**, one more: `country:GB::year:1984:false:ZQTV Bob` (sorts between FR and IT) |
| converted ids | 3 to 10 | **3 to 11** |
| acceptance #8 last line | `1\|2` in the table | **`1\|1`** (A0e; block E already said so) |

Converted ids follow the Ordering rule (visit items by kind country, state, park, then code in byte order, then year
ascending with undated last; then plan items by plan id), so with seeded trips 1 and 2 the six visit items are 3 to 8 in
the order country FR (3), GB (4), JP 2019 (5), JP undated (6); state TX (7); park yell (8); the plan items P1, P4, P5
are 9, 10 and 11. No command asserts an individual id; block F `same` compares two runs.

## Known open points for the orchestrator and the implementer

- Acceptance #1 (`tsc -p apps/web`) is expected to FAIL after this G1 step: consumers of `TripSummary` and `TripDetail`
  (stores, client, routes, components) still assume a non-null period and lack the four new keys. That is implementer work.
- The Down is not lossless: it deletes converted items and anything added to them since, every undated item, every dated item
  with a year before 2000, and all places, members and fare-watch mappings. The destinations of a merged watch are not split
  back. The header lists the `\copy` backups.
- After a Down, ids of removed items are issued again (the sequence goes back to the remaining maximum).

## G1 commands for the orchestrator (run from `/Users/andreianpilogov/Documents/b8/app`)

See the report that delivered this file for the literal list and expected output; it is repeated in `SPEC.md` terms below.

1. `(cd apps/web && npx vitest run ../../packages/contracts); echo "exit=$?"` expects `exit=0` (whole contracts suite, catches a
   layering test that pins `trips.ts`).
2. `(cd apps/web && npx vitest run ../../packages/contracts/travel.test.ts ../../packages/contracts/trips.test.ts); echo "exit=$?"`
   expects `exit=0`, `travel.test.ts` at least 40 tests, `trips.test.ts` every pre-existing case green.
3. `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 | grep "error TS" | grep -v "\.test\.ts" | grep -v " 2\.ts" | wc -l)` expects `0`.
4. `npx eslint packages/contracts/trips.ts packages/contracts/travel.ts packages/contracts/index.ts packages/contracts/trips.test.ts packages/contracts/travel.test.ts; echo "exit=$?"` expects `exit=0`.
5. Spec blocks C, D, E, F and #12 with the literal results in the table above.

---

## TV1c (contract-guardian, G1)

Sub-task TV1c of TV1-travel-unify. Authority: SPEC-TV1c.md and its amendments A0a, A0b. No shell was available to the
guardian: nothing below was executed. The orchestrator runs the commands in the last subsection.

### Change classification (BUILD.md section 9.2)

**Breaking (controlled).** `plan_fare_watches` is renamed `trip_fare_watches` and its primary key moves from `plan_id` to
`trip_id`; `fare_checks` and `fare_deals` swap their `plan_id` column for `trip_id`; in the contract `FareWatchSchema.planId`
and `FareAlertDealSchema.planId` become `tripId`, and `planFareSearches` accepts a year text and null. Every consumer is in
this repository and the implementer updates them in TV1c. One table is added (`trip_fare_watch_origins`, deviation 1).
`db/schema.sql` is in step. No committed migration was edited.

### Rationale

- **Re-key in place (Q1), no second table.** Check, deal and notice rows keep their ids, so every deal id, notice and
  `search_key` of a mapped watch survives; the Up only replaces the key columns and rewrites no price, key text, date,
  status, timestamp, deal or notice value.
- **Unmapped watches are deleted (Q2)** with their checks, deals and notices, by the existing cascades, in one `DELETE`; a
  `RAISE NOTICE` prints the four counts. The header carries the count query and the `\copy` backups the owner takes first.
- **The planner never throws for an item that cannot be searched.** A year item or an undated item is an ordinary state of a
  watched item (Q7), so `planFareSearches` returns `{ overlap: false, searches: [] }` for `'YYYY'` (1900 to 2100) and for
  `null`, and still throws `RangeError` for any other malformed date, so a typo is not silently swallowed. Whether a dated
  item is watchable (not past, not `went`, not `needsConfirm`) needs flags the planner does not hold; that rule stays with the
  caller (Q5), and the doc comment says so.
- **Column order follows the migration, not taste.** `trip_id` is last in the three re-keyed tables in `db/schema.sql`
  (as TV1a put it last in `plan_fare_watches`), so a `pg_dump` of a migrated database and `db/schema.sql` agree.

### Files (all inside the contract surface)

| File | Change |
|---|---|
| `migrations/1794700000000_trip_fare_watch.sql` (new) | Up and Down, header with the count query and the `\copy` backups |
| `db/schema.sql` | `trip_fare_watches`, `trip_fare_watch_origins`, `trip_id` on `fare_checks` and `fare_deals`, the two indexes, the section comments |
| `packages/contracts/fares.ts` | `tripId` on `FareWatchSchema` and `FareAlertDealSchema`, summaries key comment, planner accepts `'YYYY'` and `null`, `planDate` typed `string \| null`, doc comments say item and `/trips/[id]/fare-watch` |
| `packages/contracts/fares.test.ts` | pre-existing `planId` literals re-keyed to `tripId` (five lines, no assertion deleted or weakened); new describes TV1c-C1 to C5 |
| `plan/tasks/TV1-travel-unify/CONTRACT.md` | this section |

Not touched: `trips.ts`, `travel.ts`, `places.ts`, `placePlans.ts`, `index.ts`, any committed migration, any store, route,
component, page or fixture.

### Deviations from the spec, each with its reason

1. **New table `trip_fare_watch_origins (trip_id PK, plan_id UNIQUE NOT NULL)`.** The spec requires the Down to give every
   mapped watch its original plan id (Block F, `plan-keys-restored`), and requires zero `plan_id` columns on the three fare
   tables (Block D line 6). Only a separate record can satisfy both: after TV1a a plan that became an item is linked to it by
   no column. The table is provenance (a past fact that cannot be recomputed), like `trip_conversion_origins`; nothing reads
   it at run time; `trip_id` references the watch with `ON DELETE CASCADE`; `plan_id` has no foreign key because TV1d drops
   `place_plans`. The Down restores a watch only while an origin row exists AND its plan still exists, and deletes the others
   (a watch created after the Up, a watch whose plan was deleted). This matches the spec's Rollback text.
   **Implementer rule:** a watch write must be an upsert on `trip_id`, never delete then insert, or the origin row cascades
   away and the Down cannot restore that watch.
2. **Constraint and index names are renamed with the table** (`trip_fare_watches_*`, `fare_checks_trip_id_fkey`,
   `fare_deals_trip_id_fkey`, `fare_checks_trip_search_idx`; `fare_deals_one_open_idx` keeps its name). A table rename alone
   leaves the old `plan_fare_watches_*` names on a table that no longer has plans. The Down renames them back so TV1a's own
   Down (`DROP CONSTRAINT plan_fare_watches_trip_id_fkey`, `DROP INDEX plan_fare_watches_trip_key`) still finds them.
3. **The Down puts `plan_id` last in column order** on the three tables (it re-adds the column). Column ORDER differs from a
   database that never ran TV1c; names, types and constraints are identical. The checksum fixtures must name their columns
   (they do: "every column except the owner key" is a list, not `SELECT *` in positional order); a `row(t.*)` hash would differ.
4. **Spec contradiction, #16 against the C5 layering rule (needs an orchestrator ruling).** C5 and the existing layering test
   say `fares.ts` imports exactly `zod` and `./placePlans` (the strict calendar parse `parsePlanDate` is shared, not copied,
   which is the point of this role). Acceptance #16 greps `fares.ts` for `placePlans'` and expects no output, which that one
   import line (`import { parsePlanDate } from './placePlans';`) matches. The guardian kept the import (copying a second
   calendar parser is exactly the drift this role exists to prevent) and recommends amending #16 to ignore that one line, for
   example by dropping `placePlans'` from #16's pattern for `fares.ts` only. If the owner prefers the opposite, TV1d moving
   `parsePlanDate` into a neutral contract file removes the import; that is not TV1c's change.
5. **Spec says the implementer writes `fares.test.ts`; the task brief assigns the contract-level tests to the guardian.**
   They are in `packages/contracts/**`, so the guardian wrote them (44 new tests) and re-keyed the five pre-existing
   `planId` literals the contract change itself breaks. The implementer must not rewrite them.
6. **`FarePlanInput.planDate` keeps its field name** although it now carries an item's start text; renaming it would ripple
   into every caller for no gain. Its doc comment says what it holds.

### Exact expected literals changed by this shape

The spec's Block D and E literals stand unchanged (`6`, `5`, `3`, `3`, `t`, `0`, `{HND,NRT}|7`, `0`,
`Germany;Italy;Kyoto, Japan;Portugal;Spain;ZQTV Spring`, `5`, `3`, `8`; and `ctl=0 dup-watch=1 bad-dest=1 dup-dest=1
bad-nights=1 no-trip=1`, `0`, `5|3|3`, `4|2|2`). The origin table adds these, which the orchestrator may add to the block
run (they are not in the spec): after block C `select count(*) from trip_fare_watch_origins` gives `6`, and
`select count(*) from trip_fare_watch_origins o where not exists (select 1 from trip_fare_watches w where w.trip_id = o.trip_id)`
gives `0`; after the `ZQTV Spring` delete of block E the first count is `5`.
The migration prints one notice on the fixture: `trip_fare_watch: deleted 2 unmapped watch(es) with 2 check(s), 2 deal(s) and 2 notice(s)`.

### Known open points for the orchestrator and the implementer

- Web `tsc` (acceptance #1) is expected to FAIL after this G1 step: the store, routes, components and pages still read
  `plan_id`, `planId` and the old route. That is implementer work. The contracts-only `tsc` must be clean.
- The migration was not executed. Every statement was read against `1794500000000_fare_watch.sql` and
  `1794600000000_travel_items.sql`; constraint names assumed are the PostgreSQL defaults (`fare_checks_plan_id_fkey`,
  `fare_deals_plan_id_fkey`, `plan_fare_watches_pkey`, `plan_fare_watches_plan_id_fkey`). A wrong name fails loudly at the Up.
- The Down is not lossless (header lists what it deletes). After TV1d drops `place_plans` it deletes every watch.

### G1 commands for the orchestrator (run from `/Users/andreianpilogov/Documents/b8/app`)

1. `(cd apps/web && npx vitest run ../../packages/contracts/fares.test.ts); echo "exit=$?"` expects `exit=0`, every
   pre-existing case green, 44 new tests (TV1c-C1 to C5).
2. `(cd apps/web && npx vitest run ../../packages/contracts); echo "exit=$?"` expects `exit=0`.
3. `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 | grep "error TS" | grep -v "\.test\.ts" | grep -v " 2\.ts" | wc -l)` expects `0`.
4. `npx eslint packages/contracts/fares.ts packages/contracts/fares.test.ts; echo "exit=$?"` expects `exit=0`.
5. Fresh-DB round trip, `dropdb --if-exists b8_tv1c_g1; createdb b8_tv1c_g1`, then with `U=postgresql://localhost/b8_tv1c_g1`:
   `DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; echo "up=$?"` then `DATABASE_URL=$U npx node-pg-migrate down 1 -m migrations >/dev/null; echo "down=$?"`
   then `DATABASE_URL=$U npx node-pg-migrate up 1 -m migrations >/dev/null; echo "reup=$?"` then
   `DATABASE_URL=$U npx node-pg-migrate down 2 -m migrations >/dev/null; echo "down2=$?"` then
   `DATABASE_URL=$U npx node-pg-migrate up 2 -m migrations >/dev/null; echo "up2=$?"`; expects `up=0`, `down=0`, `reup=0`, `down2=0`, `up2=0`.
6. Shape after step 5: `psql -d b8_tv1c_g1 -Atc "select to_regclass('trip_fare_watches') is not null, to_regclass('plan_fare_watches') is null, to_regclass('trip_fare_watch_origins') is not null"` expects `t|t|t`;
   `psql -d b8_tv1c_g1 -Atc "select count(*) from information_schema.columns where table_schema = 'public' and table_name in ('trip_fare_watches','fare_checks','fare_deals') and column_name = 'plan_id'"` expects `0`.
7. Down shape: `DATABASE_URL=$U npx node-pg-migrate down 1 -m migrations >/dev/null; psql -d b8_tv1c_g1 -Atc "select to_regclass('plan_fare_watches') is not null, to_regclass('trip_fare_watches') is null, to_regclass('trip_fare_watch_origins') is null"` expects `t|t|t`; then `DATABASE_URL=$U npx node-pg-migrate up 1 -m migrations >/dev/null; echo "up3=$?"` expects `up3=0`.
8. Data round trip: spec blocks C, D, E, F (#5 to #8) once the implementer's fixtures exist, and `dropdb b8_tv1c_g1` afterwards.

---

## TV1d (contract-guardian, G1 then G1b) — migration and db/schema.sql (G1), packages/contracts trimmed (G1b)

Sub-task TV1d of TV1-travel-unify. Authority: SPEC-TV1d.md and its amendments A0a to A0c. The guardian had Read, Edit and Write only
(no shell, no search tool). Nothing below was executed. Status of each assigned file is stated honestly in the table.

### Change classification (BUILD.md section 9.2)

**Breaking (controlled), data-destructive.** Five tables, one function and its trigger are dropped. Every consumer is in this
repository and is updated by the implementer in TV1d. The data is recoverable only from the CSV backups in the migration header.

### Rationale

- **Exactly the five tables go (Q1).** `trip_conversion_origins` and `trip_fare_watch_origins` are provenance whose only reader was the
  Down of TV1a and TV1c, and those Downs read tables that no longer exist after this migration.
- **No keyword that removes dependent objects silently.** Every DROP names its object, so an unexpected dependency fails the Up loudly
  instead of removing a retained object. `household_members.pin_color`, its CHECK, `household_members_default_pin_color()` and the
  trigger `household_members_pin_color_default` are untouched (born in migration 1794100000000, not part of the place model).
- **The Down restores structure, not data (Q2).** It recreates the five tables, the function (byte-identical body, because the structure
  check compares its md5) and the deferred trigger, empty, in the column order and with the constraint and index names that the original
  migrations produced. Data returns only through the header's RESTORE lines.
- **The header is executable (Q3).** Six `-- BACKUP: ` lines and seven `-- RESTORE: ` lines, each a self-contained shell command using
  only `psql`, `$DATABASE_URL` and `$BACKUP_DIR`. The two `setval` lines pass `is_called` as `max(id) IS NOT NULL`, so an empty table
  keeps its sequence at the start.

### Files

| File | Status |
|---|---|
| `migrations/1794800000000_retire_old_places.sql` (new) | DONE. Up: a notice with the five row counts, then DROP of `trip_fare_watch_origins`, `trip_conversion_origins`, `place_plan_members`, the function, `place_plans`, `place_visits`. Down: recreates all of them empty. |
| `db/schema.sql` | DONE. The place_visits, place_plans, place_plan_members, function, trigger, `trip_fare_watch_origins` and `trip_conversion_origins` definitions are removed and replaced by one retirement comment; two comments that named `place_plans` as a rule source were reworded. `household_members` is untouched. |
| `packages/contracts/placePlans.ts`, `places.ts` | DONE at G1b, see "G1b: contracts trim". `index.ts` is unchanged (`export *` keeps working). |
| `packages/contracts/{placePlans,placePlansFree,placePlansTrip,places}.test.ts` | DONE at G1b, trimmed with case ids kept. No file is empty, so none needs deleting. |

### Spec contradiction found (needs an orchestrator ruling)

Acceptance #10 expects `grep -ciE 'cascade' $MIG` to be `0`, and the A0a form `grep -v '^\s*--' $MIG | grep -c 'household_members'` to be
`0`. Both are impossible for a Down that recreates the tables "structurally identical" (Q2): `place_visits` and `place_plan_members` have
`REFERENCES household_members(id) ON DELETE CASCADE`, `place_plan_members.plan_id` and the origin tables cascade too, and the function body
(whose md5 block D compares) contains the word "cascade" in a comment. Proposed amendment: run both counts on the Up section only,
`sed '/^-- Down Migration/,$d' $MIG | ...`. On that scope the file gives `0` and `0`; the BACKUP and RESTORE counts (`6`, `7`) hold on the whole file.

### G1b: contracts trim (A1b, A2a; the exports to remove came from the orchestrator's Block X output)

Rule applied: an export Block X reported dead is deleted when nothing else in its own file uses it, and kept with the `export`
keyword dropped when a live export in the same file still uses it. `index.ts` needed no edit.

**`placePlans.ts` after** (7 exports): `parsePlanDate` (fares.ts, and travel/trips code), `formatPlanDate` (FareWatchDialog),
`planPlaceLabel` (travel.ts, travelPage.ts; its parameter type no longer names `PlacePlan`, it is
`{ kind: PlaceKind; code: string; name?: string | undefined }`), `tripHasEnded` (travel.ts, travelPage.ts), `tripPeriodBounds`
(TripItemForm), `normalizePlanName` and `PLACE_PLAN_NAME_MAX` (trips.ts). Importers are those named in SPEC-TV1d Q6; the
orchestrator's Block Z and the web `tsc` confirm them.
**`placePlans.ts` before** (46 more): every name in the coordinator's G1b list.
- Deleted outright: `PLACE_PLAN_PRECISIONS`, `PlacePlanPrecisionSchema`, `PLACE_PLAN_MAX_MEMBERS`, `planDateProblem`, `planIsPast`,
  `planStart`, `planYear`, `planNameKey`, `comparePlans`, `yearForMarkedVisit`, `PLAN_TRIP_OPTIONS_CAP`, `spansOverlap`, `spanDistance`,
  `PlanTripOption`, `orderTripOptions`, `orderPlansForTrip`, `PlanIdSchema`, `PlanDateSchema`, `PlanDate`, `PlanMemberIdsSchema`,
  `PlanMemberIds`, `PlanTripRefSchema`, `PlanTripRef`, `PlanTripWriteRequestSchema`, `PlanTripWriteRequest`, `PlanWriteRequestSchema`,
  `PlanWriteRequest`, `PlanSchema`, `PlacePlan`, `PlansResponseSchema`, `PlansResponse`, `PlanCreateResponseSchema`,
  `PlanCreateResponse`, `PlanDeleteResponseSchema`, `PlanDeleteResponse`, `PlanVisitedResponseSchema`, `PlanVisitedResponse`,
  `PlanTripOptionSchema`, `TripPlacesSchema`, `TripPlaces`, and the helpers only they used (`isBefore`, `monthIndex`, `dayNumber`,
  `dayNumberOf`, `compareCodePoints`, `PlanOrderKey`, `TodaySchema`, `DaySchema`, `PositiveIdSchema`, `NAME_MESSAGE`, `DATE_MESSAGE`).
  The `zod` import went with them.
- Kept, `export` dropped (still used inside the file): `PlacePlanPrecision` (now a plain `'day' | 'month'` type), `ParsedPlanDate`
  (return type of `parsePlanDate`), `DaySpan` and `TripPeriodPrecision` (types of `tripPeriodBounds`), `planSpan` (used by
  `tripPeriodBounds`). If a contracts `tsconfig` ever turns on `declaration`, TS4058 could flag the un-exported return types; it is
  off today, so #2 is expected clean.

**`places.ts` after** (exports): `PLACE_KINDS`, `PlaceKindSchema`, `PlaceKind`, `PLACE_BUCKETS`, `PlaceBucketKey` (params.ts),
`PLACE_MAP_VIEWS`, `PlaceMapView`, `PLACE_COUNTRY_COUNT`, `PLACE_STATE_COUNT`, `PLACE_PARK_COUNT` (pins.ts),
`PLACE_MAP_LAND_FILL`, `PLACE_MAP_PAGE_BACKGROUND`, `PinColorSchema`, `PinColor`, `PIN_PALETTE` (pinTips.ts, PlacesMembers),
`placeLookup`, `isPlaceInCatalog` (fill.ts), `PlaceIdSchema` (params.ts), `PlaceMemberPatchRequestSchema` (members route),
`PlaceCountsSchema`, `PlaceMember`, `PlaceVisitSchema`, `PlaceVisit`, `PlaceMemberPatchResponse` (placesStore.ts).
**`places.ts` before** (24 more): every name in the coordinator's G1b list.
- Deleted outright: `placeCodeShapeOk`, `placeYearProblem`, `pinInitial`, `PlaceCodeSchema`, `PlaceCodeShapeSchema`,
  `PlaceKindCodeSchema`, `PlaceKindCode`, `PlaceVisitPutRequestSchema`, `PlaceVisitPutRequest`, `PlaceMemberPatchRequest`,
  `PlaceCounts`, `PlacesResponseSchema`, `PlacesResponse`, `PlaceVisitPutResponseSchema`, `PlaceVisitPutResponse`,
  `PlaceVisitDeleteResponseSchema`, `PlaceVisitDeleteResponse`.
- Kept, `export` dropped: `PLACE_YEAR_MIN`, `PLACE_YEAR_MAX` (bound `PlaceVisitSchema`'s year), `PIN_PALETTE_KEYS` (backs
  `PinColorSchema`), `PinPaletteEntry` (type of `PIN_PALETTE`), `PlaceEntryByKind` (typing of `placeLookup`), `PlaceMemberSchema`
  (backs `PlaceMember`), `PlaceMemberPatchResponseSchema` (backs `PlaceMemberPatchResponse`).

**Tests.** `placePlans.test.ts` keeps PL2-C1 and the `formatPlanDate` cases of PL2-C6; `placePlansFree.test.ts` keeps PL2a-C1, C4,
C7 (parse and format parts) and C9; `placePlansTrip.test.ts` keeps PL2b-C4 (`tripPeriodBounds`, `tripHasEnded`) and PL2b-C8;
`places.test.ts` keeps PL1-C1 to C4, the patch-request part of C5, the lookup and membership parts of C6 and the counts, visit and
palette parts of C7. Removed because the code they test is gone: PL2-C2 to C5, C7, C8, the `planStart`/`planYear` cases, PL2a-C2,
C3, C5, C6, C8, PL2b-C1 to C3, C5 to C7 and the read-shape cases, the `PlaceVisitPutRequestSchema`, `placeYearProblem`,
`PlaceCodeSchema` and `pinInitial` cases.
Deliberate adjustments to surviving assertions, each forced by a removal: (1) the layering cases (PL2a-C9, PL2b-C8) allowed
`zod`, `./places`, `./placesCatalog` or exactly `['./places','zod']`; placePlans.ts no longer imports `zod`, so PL2b-C8 now checks
every import is one of `./places` and `zod` rather than equality; (2) the barrel case in PL2a-C9 lost its `planNameKey` line;
(3) `PIN_PALETTE_KEYS` became `PinColorSchema.options` in two cases; (4) the PL1-C6 `PlaceCodeSchema` checks became the same checks
through `isPlaceInCatalog`; (5) PL2a-C1 table rows that held invisible characters are rewritten as `\u` escapes with the same inputs
and outputs; (6) COVERAGE LOSS: the `PlaceMemberSchema` strict-object and null-pin-colour checks and the
`PlaceMemberPatchResponseSchema` extra-key check in PL1-C7 cannot be written against an un-exported schema.
`trips.test.ts`, `travel.test.ts` and `fares.test.ts` import only `./trips`, `./travel`, `./fares`, `./loyalty`, `./placesCatalog` and the
kept names `planPlaceLabel`, `tripPeriodBounds`; they needed no edit (the guardian could not search, so the orchestrator's #4 diff
check and the run confirm it).

### Open points

1. (Historical, from G1; resolved by G1b above.) **Contracts (Q6) not done.** The guardian cannot search the repository, so it cannot prove which exports of `places.ts` and `placePlans.ts` have
   a live non-test importer (block X needs that proof), and trimming the four test files needs full reads of several thousand lines plus the
   deletion of whole files, which no tool available to it can do. Facts established from the files read: the old-model-only exports of
   `placePlans.ts` are `PlanWriteRequestSchema`, `PlansResponseSchema`, `PlanCreateResponseSchema`, `PlanDeleteResponseSchema`,
   `PlanVisitedResponseSchema`, `PlanTripWriteRequestSchema`, `PlanTripOptionSchema`, `TripPlacesSchema`, `PlanSchema`, `PlacePlan`, `PlanIdSchema`,
   `comparePlans`, `orderTripOptions`, `orderPlansForTrip`, `yearForMarkedVisit`, `PLAN_TRIP_OPTIONS_CAP` and the schemas and types that only they use.
   Live and to be kept there: `parsePlanDate`, `formatPlanDate`, `planPlaceLabel` (its parameter type must stop naming `PlacePlan`), `tripPeriodBounds`,
   `tripHasEnded`, `normalizePlanName`, `PLACE_PLAN_NAME_MAX`, and whatever they call. In `places.ts` the old-only exports are the visit request
   and response schemas, `PlacesResponseSchema` and the visit path helpers; `PLACE_BUCKETS`/`PlaceBucketKey` and `PlaceIdSchema` are still imported by
   `apps/web/lib/places/params.ts`, `PLACE_COUNTRY_COUNT`, `PLACE_STATE_COUNT`, `PLACE_PARK_COUNT` by `lib/places/pins.ts`, `PIN_PALETTE` by
   `lib/places/pinTips.ts`, `isPlaceInCatalog` by `lib/places/fill.ts`, `placeYearProblem` only by the old `placesStore.ts` functions the implementer removes.
   `lib/places/planPins.ts` (kept for `layoutPlanPins` and `drawsHollowPin`) imports `planIsPast` and the `PlacePlan` type today, so the implementer
   must re-home those two before the contract type goes.
2. The next contract-guardian run needs a shell or a search tool, then removes the exports above, runs block X, trims the tests with case ids kept, and
   writes the before and after export list with each kept name's importer in this section.
3. Acceptance #1 and #2 are not expected to be green until open point 1 and the implementer's work are done.

### G1 commands for the orchestrator (run from `/Users/andreianpilogov/Documents/b8/app`)

Migration and schema only, because the contracts are untouched:

1. `MIG=$(ls migrations/1794800000000_*.sql); grep -c '^-- BACKUP: ' $MIG; grep -c '^-- RESTORE: ' $MIG; sed '/^-- Down Migration/,$d' $MIG | grep -ciE 'cascade'; sed '/^-- Down Migration/,$d' $MIG | grep -v '^\s*--' | grep -c 'household_members'` expects `6`, `7`, `0`, `0`.
2. Spec block D (the Down recreates the structure) expects `ref-up=0 dn-up=0 dn-down=0 struct-diff=0` then `5`.
3. Spec block C expects its 16 lines once the implementer's fixtures exist; the `keep-diff=0`, `13` and `1|1|1` lines are the ones this migration controls.
4. `diff <(git show HEAD:db/schema.sql | grep -oE '^CREATE TABLE [a-z_0-9]+' | sort) <(grep -oE '^CREATE TABLE [a-z_0-9]+' db/schema.sql | sort) | grep -c '^<'` expects `5`, then the same with `'^>'` expects `0`.

## TV1e

Classification: non-breaking and type-only. No exported type name or shape changes, and no runtime behaviour changes.

- `packages/contracts/places.ts`: `PlaceMember`, `PlaceVisit` and `PlaceMemberPatchResponse` are now plain exported TypeScript types of the same names and shapes, instead of `z.infer` of three schemas that were not exported and were used only for their types. `PlaceCounts` is exported again as `z.infer<typeof PlaceCountsSchema>` because `PlaceMember` names it. The un-exported helpers that only the three schemas used (`PositiveIdSchema`, `PlaceYearSchema`, `PLACE_YEAR_MIN`, `PLACE_YEAR_MAX`) are removed. The catalog check that `PlaceVisitSchema` carried in a `superRefine` is not part of the type; the code is expected to be in its catalog and that is checked where visits are read (`isPlaceInCatalog`).
- N3: `placePlansTrip.test.ts` PL2b-C8 again asserts exact layering, `['./places']` and nothing else, restoring what TV1d adjustment 1 had loosened. TV1d removed the schemas from `placePlans.ts`, so zod is no longer imported there.
- N4: the three schemas were runtime-dead, so TV1d adjustment 6 (the coverage loss in PL1-C7, where their strict-object, null-pin-colour and extra-key checks could not be written against un-exported schemas) no longer applies. There is nothing left to cover.
