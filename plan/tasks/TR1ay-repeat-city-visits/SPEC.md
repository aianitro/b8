# TR1ay-repeat-city-visits — The same city may appear again on one travel item at different dates
**Roadmap item:** outside ROADMAP §5 (owner request 2027-01-01: "travel: remove restriction to add the same city in trip 2 or more times if it's different dates"). The brief and owner decisions D1 to D4 are in `plan/tasks/TR1ay-repeat-city-visits/ITEM.md` and are binding. This takes up the case TR1av listed as a non-goal ("several separate visits to one place on one item"), for cities only. It builds on TR1u/TR1av (`visited_on`, `visited_until`) and TR1am (`on_list`).
**Status:** FROZEN (G0 2027-01-01)
**Author:** spec-writer

## Goal
One travel item may hold the same city more than once, each copy being one visit with its own date or date range. Today the city is unique per item: the unique index `trip_places_trip_place_key` over `(trip_id, place_kind, place_code, COALESCE(parent_kind,''), COALESCE(lower(place_name),''))` and the contract's "must not name a city twice" and "strictly ascending and distinct" rules refuse a second copy. After this task, a second (third, ...) copy of a city is accepted exactly when it satisfies the **repeat rule (D2)**:

> Every copy of that city on the item has a visit start date (`visitedOn`), and no two copies' day ranges share a day. A copy's day range is `visitedOn` through `visitedUntil`, or the single day `visitedOn` when `visitedUntil` is null. The reading is inclusive at both ends: 14–18 Mar with 16–20 Mar is refused, and 14–18 Mar with 18–20 Mar is refused (both contain the 18th). 14–18 Mar with 19–20 Mar is accepted. Two undated copies, or one dated and one undated, are refused.

The rule is enforced in the contract, in the store, and in the database. Only cities (`place_kind = 'city'`, both bundled-list and typed towns) may repeat (D1). Countries, territories, states, parks and the older typed places keep "once per item" exactly as today.

What the owner sees:
- **Trip page (`/travel/[id]`):** each visit is its own line in the Places list, with its own date and its own numbered Route stop (D4). Paris, Lyon, Paris reads as three lines and three stops, in date order. The Route map draws each visit as a separate stop.
- **Adder:** the Add form and "+ Add place" let the owner pick a city already on the item. The new copy needs a date before it can be saved.
- **Period edit (D3):** when a period edit clears visit dates (TR1u/TR1av rule) and that leaves two or more undated copies of one city, they merge into one undated city in the same transaction. The Apply panel says so.
- **Everywhere else** (counts, map fill, pins, tips, `/travel` list rows, New marks) a repeated city is one city: counted once, named once on a list line, its earliest visit decides "New" and the tooltip label.

A city that appears once behaves byte for byte as before this task.

## Owner decisions (binding, from ITEM.md)
- **D1 Scope:** cities only (list cities and typed towns held in `cities`).
- **D2 Rule:** the repeat rule above; enforced in the contract AND the database.
- **D3 Period edit:** clearing that leaves two or more undated copies of one city merges them into one undated city in the same transaction; it stays on the list (`on_list`) if any copy was shown; the Apply panel says the copies merge.
- **D4 Display:** each visit is its own Places line, its own date, its own Route stop number; the Route map draws each as a separate stop in date order.

## Non-goals
- Repeating countries, territories, states, national parks or typed places (`place_kind <> 'city'`). `trip_places_trip_place_key` semantics for those rows must be unchanged and a second copy must still be refused with today's message and status.
- Per-member visit dates, times of day, or a visit length cap.
- Any change to what counts as visited or planned, the fill ramp, `pinless`, `itemBefore`, or which item a map fact comes from. A repeated city yields the same facts, counts and pins as the same city held once at its earliest visit.
- A second pin, a second label or a second tooltip line per visit on the world/US map. Pins and tips stay one per city per member.
- Changing the item period model, precision, Upcoming/Past/Ongoing rule, `went` or `needsConfirm`.
- Changing `tripPlaceDateLabel`, `tripPlaceRangeLabel`, `tripPlaceRangeProblem`, `tripPlaceDateProblem` (reused unchanged, not re-implemented).
- Fare watch, flights, loyalty, chat tool, gift masking/registry, money (budget, lines, charges, suggestions), the roll-up, cover photo, trip mode/home city, geocoder behaviour. A repeated copy of an unresolved city never triggers a second geocoder call for the same identity within one request.
- A new route file, a new npm dependency, a change to `globals.css`, `PlacesMapZoom.tsx`, map geometry or any `package.json`.
- Editing a committed migration. `db/schema.sql` changes only to mirror the new migration.
- A notice or toast telling the owner a repeat was refused beyond the one-sentence form/inline message named in R9.
- Owner trip names or real towns in tracked files. Fixtures use `Zqtown`, `Zqville`, `Zqparis`, `Zqlyon` and catalog places only. No money figure in any tracked file or commit message.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/1796200000000_trip_city_repeat_visits.sql` (proposed name; newest existing is `1796100000000_trip_mode_home.sql`) | Replaces the one-city-per-item uniqueness with the repeat rule for city rows only (DB-enforced per R2); non-city rows keep today's uniqueness exactly. Down restores the old uniqueness, and must succeed while repeated copies exist by keeping the earliest copy of each repeated city (lossy; `\copy` backup command in the header) | Up widens the accepted set for city rows (every row valid before is valid after); Down lossy |
| `db/schema.sql` | mirror of the changed index/constraint/trigger for `trip_places` | additive |
| `packages/contracts/travelCities.ts` | `TripCitiesRequestSchema` and `TripCitiesResponseSchema` replace the unconditional "no identity twice" with the repeat rule (requests: pure rule over `visitedOn`/`visitedUntil`; responses: copies of one identity adjacent, ascending by `visitedOn`, rule holds); new pure exported helper(s) for the rule and for the visit order, names free; `cityIdentity`, `compareTripCities` keep their meaning; header comment | additive on the wire (accepts strictly more), behaviour-changing for the two array schemas |
| `packages/contracts/trips.ts` | only if the same-body refine of create/patch needs to see the repeat rule (the date rules per entry stay `tripPlaceRangeProblem`); otherwise none. `places` rules untouched | additive or none |
| `packages/contracts/travel.ts` | `deriveTravelMap` folds repeated city entries of one item into one city fact per member per status, label from the earliest visit (R8); schemas unchanged | additive |

No request or response key is added or made required. `TripCityOnListRequestSchema` and `TripCityOnListResponseSchema` are unchanged (R5). Exported helper names are not pinned by this spec; tests import what the implementer exports and acceptance #5 only counts test ids.

## Rules (numbered; acceptance commands cite these ids)

**R1. Visit address.** Because the same city may now appear several times, a stored copy of a city is addressed by **city identity plus its start day** (`cityIdentity` of the entry and its `visitedOn`). Within an item that pair is unique (guaranteed by the repeat rule: two copies cannot share a start day). An undated copy is addressed by identity alone and can exist only when it is the city's sole copy.

**R2. Repeat rule, three layers.**
- **Contract, request:** `cities` in a create or patch body may name one identity more than once only when every entry of that identity states `visitedOn` as text (not absent, not null) and no two entries' inclusive day ranges overlap. An entry's range is `[visitedOn, visitedUntil ?? visitedOn]`. An entry whose `visitedUntil` is absent is judged as a single day for THIS check (the stored end is never looked up by the pure rule). A violation is `400 INVALID_INPUT` on the path `cities`, message neither echoing a city name nor a date. Two `{ listKey }` entries with the same key and two typed entries with the same identity follow the same rule. A `{ listKey }` entry and a typed entry naming the same city (cross-form) are judged by the server after resolution by the same rule.
- **Contract, response:** `cities` in a response may hold one identity more than once only when the same condition holds on the stored values; copies of one identity appear adjacent, ascending by `visitedOn` text; across identities the order is `compareTripCities` unchanged; the array is still capped at `TRIP_MAX_CITIES` (50) entries counting every visit.
- **Database:** for `place_kind = 'city'` rows of one trip and one city identity (`place_code`, `COALESCE(parent_kind,'')`, `lower(place_name)`), the database itself refuses an INSERT or UPDATE that would leave (a) two rows with `visited_on IS NULL`, (b) a row with `visited_on IS NULL` beside a row with a start day, or (c) two rows whose inclusive day ranges `[visited_on, COALESCE(visited_until, visited_on)]` share a day. Non-city rows keep the old unique index semantics exactly (a second country FR on one item is still SQLSTATE 23505). The mechanism (index, exclusion constraint, trigger) is the implementer's choice, with one hard requirement: a DELETE-then-INSERT replace of an item's cities inside one transaction must work, and a refused write must leave no partial state. If `btree_gist` is used it must be created by the migration and Down must not drop an extension another object needs (see T5).

**R3. Write semantics of `cities` entries (TR1u/TR1av keep-on-absent, extended).** Lists are still replaced wholesale. For each entry the store finds "the same stored visit" as follows.
- **Entry states `visitedOn` as text** and a stored copy of the same identity has that exact start: that copy is the match; `visitedUntil` absent keeps its stored end (TR1av R2 unchanged); `onList` absent keeps its flag.
- **Entry states `visitedOn` as text** and no stored copy of the identity has that start: a new visit. It keeps no end (`visitedUntil` absent = single day), and its `onList` absent means the city's current flag if the city has a stored copy, else true. **Exception (move, TR1av R2 unchanged):** if the identity has exactly ONE stored copy and the entry is the only entry of that identity, it is a move of that copy: the stored end is dropped when `visitedUntil` is absent, as today.
- **Entry leaves `visitedOn` absent** and the identity has stored copies: it matches the stored copy with the EARLIEST start day (an undated sole copy when that is all there is); start, end and flag are kept from it. An entry of a repeated identity that leaves `visitedOn` absent is refused by R2 when the body names the identity twice. A city with no stored copy and `visitedOn` absent is undated, as today.
- **`visitedOn: null`** clears the start and the end, as today; refused by R2 when the identity appears twice in the body.
- A copy of a stored city that is not named in the new list is deleted with its range and flag, as today. Naming only one of two stored copies in a request deletes the other.
- The keep applies whether or not the city is geocoded; coordinates, `source` and list key are shared by every copy of one identity. A repeat never triggers a second geocoder lookup for an identity already stored or already resolved in the same request.
- Each copy is validated by the existing date rules (`tripPlaceDateProblem`, `tripPlaceRangeProblem`) against the resulting item period exactly as a single copy is today. The repeat rule (R2) and the date rules are both judged before anything is written; a refused request writes nothing.

**R4. Period edit (TR1u/TR1av clearing + D3 merge).** A patch carrying any of `precision`, `start`, `end` keeps today's clearing step unchanged, and, in the same transaction and after it, runs the merge step:
- Every city identity of THIS item that now has two or more copies with `visited_on IS NULL` is reduced to ONE undated copy. The survivor keeps the city's coordinates, `source` and key (identical across copies), and its `on_list` is true if ANY merged copy was shown, false only if every merged copy was hidden.
- If the identity also still has one or more dated copies after the clear (default **A0-1**), the undated copies are removed entirely (not merged into one) and the dated copies keep their dates, ranges and flags; the dated copies' `on_list` becomes true if any removed undated copy or any dated copy was shown. Rationale: the database (R2b) forbids an undated copy beside a dated one, and the city is still visited on its dated copies.
- Other items, and identities with one or zero undated copies and no dated copies, are untouched. A patch with no period key runs neither step. Restating the identical period clears and merges nothing.
- The merge runs for every path that can clear: a period edit, and making a dated item undated.

**R5. City-list toggle (`PATCH /api/v1/trips/[id]/city-list`), default A0-2.** The flag is a property of the city, not of one visit. The existing body `{ parentKind, code, name, onList }` is unchanged (no date key, no new key). It writes `on_list` on EVERY copy of that identity on the item in one statement and nothing else. The reply `{ city }` carries the city's EARLIEST copy (by start day) with its stored `onList`. 404 conditions are unchanged; an identity with several copies is one city, not ambiguous. When a whole-list write states `onList` differently for copies of one identity, the city is on the list if ANY of its entries states true, and the stored value is written to every copy.

**R6. Reads.** Every item response that carries `cities` (create, patch, `GET /trips/[id]`, `GET /trips`, the city-list reply where it names one city) lists each visit as its own entry with its own `visitedOn`, `visitedUntil`, and the shared `onList`, `source`, `name`, `parentKind`, `code`. `visited_on`/`visited_until` keep being read as text (`::text`), never as a JS `Date`. The order of copies inside one identity is ascending by `visitedOn`; an undated sole copy has no siblings. `GET /api/v1/travel/map` gains no new key.

**R7. Trip page and Route (D4).** In `/travel/[id]`:
- The Places list (`data-item-places`) has one line per visit: each copy of a repeated city has its own `data-item-city` line, its own date/range text (`tripPlaceRangeLabel`), its own remove control and its own date control. Lines order as today: dated lines ascending by `visitedOn`, ties and undated lines in the old order; copies of one city are therefore interleaved with other places by date.
- A repeated city's eye toggle (TR1am) appears on every copy of it; pressing any flips the city's flag for all copies (R5), and every copy's icon updates.
- "× with Undo" on one copy removes and restores THAT visit only (its date, range and the city flag); the other copies stay.
- Each line's Route stop number (`routeNumbers.ts`) is its own; the Route map (`routeStops.ts`, `routePoints.ts`) draws one stop per visit in date order (ties: the existing equal-date rule), at the city's single point, so Paris, Lyon, Paris yields three numbered stops. Arc legs between consecutive stops follow the existing rules and need no other new drawing.
- An item with no repeated city renders byte for byte as before this task (Places list markup, Route markup, stop numbers).

**R8. Counts, map, tips, New marks (brief items 4, 5, 6).**
- A repeated city is ONE city for: `counts.cities` (distinct city identities), the parent country/state shading, the pin and the tooltip. Its tooltip `label` is that of its EARLIEST visit (`tripPlaceRangeLabel` of the copy with the earliest start; an undated sole copy keeps today's label). The later visits add no pin, no line and no count.
- First-time-place marks (`newPlaces.ts`, TR1ae) treat a repeated city as one place whose date is its earliest visit's start. The New mark appears once, on the city, when that earliest visit is the member's first visit to it. A later copy is never "New" on its own.
- `/travel` list rows (`placesGroups`, `placesLines`, `placesLine`, `markLines`): a repeated city is named ONCE on its line, in the place its identity sorts today, with at most one New chip. Hidden (`onList === false`) still omits the city entirely. A state inferred from a city (TR1ak2) is named once.
- Gift masking, chat tool, fare watch, loyalty: unchanged (non-goal).

**R9. Adder and form.** The Add form (`TripItemForm`) and the item page's "+ Add place" (`TripPlaceAdder`/`PlaceSearch`):
- A city already on the item stays selectable in the place search and can be added again (today it is shown as already on the item and not re-addable). Picking it appends a new copy with an empty start date.
- A copy that is, or would make, a repeat cannot be saved while any copy of that city has no start date, or while any two copies' ranges overlap. The client says so in one sentence without naming the place: "A repeated city needs a separate date for every visit." on an undated copy, and "Visits to the same city can't overlap." on an overlap. The sentence is in a `role="alert"` element with `data-city-repeat-error`. Save/Apply stays disabled, or the request is not sent, while the rule is broken; the server's 400 is the backstop and is shown by the page's existing error path.
- Every date, "+ to" and range field of the new copy keeps `text-base sm:text-sm` and `min-h-11` below `sm` (TR1av R8/R9).
- Non-city places keep today's behaviour (a second country is refused; the search offers it as already added).
- A period change that blanks a copy's range (TR1u/TR1av form rule) can leave two undated copies: the form then shows the merge notice of R10 instead of the error, and sends the list with the copies as the user sees them.
- Request builders: Create sends each copy with `visitedOn` (and `visitedUntil` when present); Edit, whenever it sends a list, sends every city entry with both `visitedOn` and `visitedUntil` (text or `null`), so the address of R1 is always explicit. An untouched Edit still sends `{}`. A period-only Edit sends no list.

**R10. Apply panel (TR1w inline period edit).** The existing sentence `N visit date(s) will be cleared` is unchanged. When the period change would leave two or more undated copies of one city (or an undated copy beside dated ones) and R4 would therefore merge or remove copies, the panel also names the merge, default wording **A0-3**: `N repeated visit(s) will merge.` where N is the number of copies that disappear (merged into the survivor or removed into dated siblings). It uses the same predicate as the server, shows nothing when nothing merges, and is a separate sentence (the date-cleared count is unchanged).

**R11. Phone and privacy.** At 390 px `/travel/[id]` and the Add form do not scroll sideways with a city repeated five times and a long place name (`document.documentElement.scrollWidth <= 390`). New fields 16 px below `sm`. No money figure in any tracked file. Budget, planned lines, charges and suggestions are byte-identical across any save in this task.

## Conventions this task must honor
- **Sign:** no money. No amount, sign or transaction is read, written or shown.
- **Rounding:** none. Days are exact `YYYY-MM-DD` text, compared as text (fixed width) or as DATE by the database; never through a JavaScript `Date`.
- **Landscape and exclusions:** not applicable; no `hidden`/`exclude_from_budget` flag is read. (`onList` is a presentation flag of the trip, unrelated.)
- **Null semantics:** an undated copy is `visitedOn: null`, never "" and never the item start. `visitedUntil: null` means a single day. An empty `cities` array is valid.
- **Time:** "today" is the database `CURRENT_DATE` (`pgToday`) wherever the existing date rules need it; the new pure rules take no clock. Tests use literal days; no `Date.now()` and no `new Date(` in the new tests.
- **Identity:** `cityIdentity` (parent kind, parent code, normalised name lower-cased) stays the identity; "Zqparis" and "ZQPARIS" are one city; the same name under the state IL and the country IL are two.
- **Order of writes:** inside the store's transaction, refusals (R2, R3 date rules) are judged before any write; the merge step (R4) runs after the clearing step.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Postgres on localhost with `psql`, `createdb`, `dropdb` on PATH | **yes** | existing | `psql -d postgres -Atc "select 1"` prints `1` | filled at G0 |
| T2 | node-pg-migrate runs on a throwaway DB on the tree before the task | **yes** | devDependency | `createdb b8_tr1ay_probe && DATABASE_URL=postgresql://localhost/b8_tr1ay_probe npx node-pg-migrate up -m migrations >/dev/null; echo "exit=$?"; dropdb b8_tr1ay_probe` prints `exit=0` | filled at G0 |
| T3 | Integration guard accepts `b8_tr1ay_throwaway` | **yes** | existing `apps/web/lib/testDbGuard.setup.ts`, `apps/web/vitest.integration.config.mts` | `dropdb --if-exists b8_tr1ay_throwaway; createdb b8_tr1ay_throwaway && DATABASE_URL=postgresql://localhost/b8_tr1ay_throwaway npx node-pg-migrate up -m migrations >/dev/null && (cd apps/web && DATABASE_URL=postgresql://localhost/b8_tr1ay_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/trips/cityList.test.ts); echo "exit=$?"` prints `exit=0` | filled at G0 |
| T4 | None of the new test files exist yet (this task creates them) | **yes** | n/a | `ls packages/contracts/tripCityRepeats.test.ts apps/web/lib/travel/cityRepeatUi.test.ts apps/web/app/api/v1/trips/cityRepeats.test.ts 2>&1 \| grep -c "No such file"` prints `3` | filled at G0 |
| T5 | `btree_gist` is available on the dev DB AND on prod PG, IF the implementer uses an exclusion constraint. If not used (trigger-based rule), this row is moot | **NO** (conditional) | n/a | local: `psql -d postgres -Atc "select count(*) from pg_available_extensions where name='btree_gist'"` prints `1`; prod: the same query read-only over the documented ssh+psql path prints `1`. UNCONFIRMED for prod until run. If the migration creates the extension and prod prints `0`, the push is blocked | filled at G0 (local), at push time (prod) |
| T6 | Newest migration is `1796100000000_trip_mode_home.sql` | **yes** | existing | `ls migrations \| tail -1` prints `1796100000000_trip_mode_home.sql` | filled at G0 |
| T7 | HEAD baseline of the item page markup for an item with no repeated city (byte identity, R7) | **yes** | the implementer renders the existing TR1AV/TR1AM fixtures on the UNCHANGED tree first, pastes the SHA-256 and `git rev-parse HEAD` into `EVIDENCE.md`, and TR1AY-U1 pins it | TR1AY-U1 fails only on the literal until pinned | filled before any other edit |
| T8 | Network access | **NO** | no command may need it (cities in tests are bundled-list keys or stored rows; no geocoder call) | n/a | n/a |

## Acceptance commands
Bash from the repo root `/Users/andreianpilogov/Documents/b8/app`. Set once: `U=postgresql://localhost/b8_tr1ay_throwaway`. Files marked (new) are created by this task; a missing file makes vitest exit non-zero, which is intended. Test ids are `TR1AY-<kind><n>`. Counts are read from the vitest summary line. Every new test seeds and asserts on fabricated data with literal days.

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` | `exit=0` |
| 2 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l)` | `0` |
| 3 | `npm run lint; echo "exit=$?"` | `exit=0` |
| 4 | `(cd apps/web && npx vitest run ../../packages/contracts/tripCityRepeats.test.ts); echo "exit=$?"` | `exit=0`; TR1AY-C1..C8 pass (new, at least 60 tests); each table row is its own assertion |
| 5 | `grep -c "TR1AY-C" packages/contracts/tripCityRepeats.test.ts` | at least `8` |
| 6 | `(cd apps/web && npx vitest run ../../packages/contracts/travelCities.test.ts ../../packages/contracts/trips.test.ts ../../packages/contracts/travel.test.ts ../../packages/contracts/tripCityList.test.ts ../../packages/contracts/tripPlaceRanges.test.ts ../../packages/contracts/tripPlaceDates.test.ts); echo "exit=$?"` | `exit=0`; edits to existing assertions limited to those under "Existing tests that change" |
| 7 | `(cd apps/web && npx vitest run lib/travel/cityRepeatUi.test.ts); echo "exit=$?"` | `exit=0`; TR1AY-U1..U10 pass (new, at least 35 tests) |
| 8 | `(cd apps/web && npx vitest run lib/travel/placeRangeUi.test.ts lib/travel/inlineEdit.test.ts lib/travel/travelPage.test.ts lib/travel/routeStops.test.ts lib/travel/routeFlights.test.ts lib/travel/routeMapUi.test.ts lib/travel/newPlaces.test.ts lib/travel/newPlacesUi.test.ts lib/travel/cityListUi.test.ts lib/travel/tripItemFormMarkup.test.ts lib/places/pinTips.test.ts lib/places/outlineTips.test.ts lib/places/placeSearchUi.test.ts lib/domain/travelItems.test.ts); echo "exit=$?"` | `exit=0`; edits to existing tests limited to the named list |
| 9 | Block A (database up / down / up, repeat rule, non-city uniqueness, lossy Down) | prints exactly the expected lines |
| 10 | `dropdb --if-exists b8_tr1ay_throwaway; createdb b8_tr1ay_throwaway && DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/cityRepeats.test.ts); echo "exit=$?"` | `exit=0`; TR1AY-I1..I18 pass (new, at least 45 tests) |
| 11 | `(cd apps/web && TZ=Pacific/Kiritimati DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/cityRepeats.test.ts -t "TR1AY-I15"); echo "exit=$?"; (cd apps/web && TZ=America/Adak DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/cityRepeats.test.ts -t "TR1AY-I15"); echo "exit=$?"` | `exit=0` twice; repeated-visit days are time-zone independent |
| 12 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips app/api/v1/travel); echo "exit=$?"` | `exit=0`, no failed file; TR1u `placeDates.test.ts`, TR1av `placeRanges.test.ts`, TR1am `cityList.test.ts` and `travelCities.test.ts` green unedited unless listed in "Existing tests that change". Recorded as known pre-existing and nothing else: `travelYear.test.ts` (H-PL4-a), `travelPage.test.ts` TB-P3/TB-P7/TB-P10 and the cookies-outside-request-scope group (H-TR1ae-a, H-TR1u-a) |
| 13 | `(cd apps/web && npx vitest run); echo "exit=$?"` | `exit=0`, no failed file; record exact `Test Files` and `Tests` counts against the GATES.md baseline plus new files. Known: `yearEndMoves.test.ts` on the 1st of a month; `loyaltyRedemptions.test.ts` `22.22` flake; source-scan timeouts under load pass on retry |
| 14 | `git status --porcelain -- migrations \| grep -c "1796200000000_trip_city_repeat_visits.sql"; git status --porcelain -- migrations \| wc -l; git diff --quiet HEAD -- $(git ls-files migrations); echo "exit=$?"` | `1`, then `1`, then `exit=0` (exactly one new migration; no committed migration edited). The orchestrator may substitute the real file name if the implementer picks a different one and records why |
| 15 | `git diff --quiet HEAD -- db/schema.sql; echo "exit=$?"; dropdb --if-exists b8_tr1ay_schema; createdb b8_tr1ay_schema && S="psql -d b8_tr1ay_schema -v ON_ERROR_STOP=1 -Atq" && $S -f db/schema.sql >/dev/null && $S -c "INSERT INTO trips (name) VALUES ('ZQS')" && for v in "'2001-05-04','2001-05-08'" "'2001-05-10','2001-05-12'" "'2001-05-08','2001-05-09'" "NULL,NULL"; do $S -c "INSERT INTO trip_places (trip_id,place_kind,place_code,place_name,parent_kind,geo_source,visited_on,visited_until) SELECT id,'city','FR','Zqparis','country','unresolved',$v FROM trips WHERE name='ZQS'" >/dev/null 2>&1; echo -n "$? "; done; echo; dropdb b8_tr1ay_schema` | `exit=1` (schema.sql is modified), then `0 0 1 1 ` (the schema file alone enforces the repeat rule: disjoint copy accepted, overlap and undated-beside-dated refused) |
| 16 | `grep -rl "cityRepeat\|repeatedCity\|repeat_visit" apps/web/lib/fareWatch.ts apps/web/lib/fareWatchStore.ts packages/contracts/tripFlights.ts apps/web/components/TripFlights.tsx apps/web/components/TripFlightsEdit.tsx 2>/dev/null \| wc -l; grep -rl "cityRepeat\|repeatedCity" apps/web/lib/loyalty* apps/web/lib/agent* apps/web/lib/chat* 2>/dev/null \| wc -l` | `0`, then `0` |
| 17 | `git diff --quiet HEAD -- apps/web/lib/giftSurfaceRegistry.ts apps/web/scripts/gifts-surface-check.mjs apps/web/app/globals.css apps/web/components/PlacesMapZoom.tsx packages/contracts/places.ts packages/contracts/placesCatalog.ts packages/contracts/tripFlights.ts; echo "exit=$?"; git status --porcelain -- apps/web/app/api \| grep -E "route\.ts" \| wc -l` | `exit=0`, then `0` (no route file added or edited; the city-list PATCH route changes only in the store it calls) |
| 18 | `git diff --stat HEAD -- package.json apps/web/package.json packages/contracts/package.json package-lock.json \| wc -l` | `0` |
| 19 | `git status --porcelain \| grep -v "^??" \| awk '{print $2}' \| grep -E "\.(ts\|tsx\|sql\|md\|mjs)$" \| xargs grep -nE "[$][0-9]" \| wc -l` | `0` (no money figure in a modified tracked file) |
| 20 | `grep -rn "Date.now\|new Date(" packages/contracts/tripCityRepeats.test.ts apps/web/lib/travel/cityRepeatUi.test.ts apps/web/app/api/v1/trips/cityRepeats.test.ts \| wc -l` | `0` |
| 21 | `npm run build; echo "exit=$?"` | `exit=0` |

**Truth table 1: the repeat rule, request side** (TR1AY-C1; every row one separate `TripCitiesRequestSchema` assertion on fabricated entries `{ parentKind: 'country', code: 'FR', name: 'Zqparis', visitedOn, visitedUntil }`; `ok` = parses, `no` = refused with issue path `cities` and a message containing neither `Zqparis` nor a date; none may be dropped or weakened):

| Copy A (start, until) | Copy B (start, until) | Result | Why |
|---|---|---|---|
| 2026-03-14, 2026-03-18 | 2026-03-20, 2026-03-22 | ok | disjoint |
| 2026-03-14, 2026-03-18 | 2026-03-19, null | ok | adjacent, no shared day |
| 2026-03-14, 2026-03-18 | 2026-03-12, 2026-03-13 | ok | adjacent before |
| 2026-03-14, null | 2026-03-15, null | ok | two single days |
| 2026-03-14, 2026-03-18 | 2026-03-16, 2026-03-20 | no | overlap inside |
| 2026-03-14, 2026-03-18 | 2026-03-18, 2026-03-20 | no | share the 18th (inclusive) |
| 2026-03-14, 2026-03-18 | 2026-03-10, 2026-03-14 | no | share the 14th |
| 2026-03-14, 2026-03-18 | 2026-03-14, null | no | single day at the start of a range |
| 2026-03-14, 2026-03-18 | 2026-03-16, null | no | single day inside a range |
| 2026-03-14, null | 2026-03-14, null | no | same single day |
| 2026-03-14, 2026-03-18 | visitedOn null | no | dated beside undated |
| 2026-03-14, 2026-03-18 | visitedOn absent | no | absent is undated for the rule |
| visitedOn absent | visitedOn absent | no | two undated |
| visitedOn null | visitedOn null | no | two undated |
| three copies, single days 2026-03-01, 2026-03-10, 2026-03-20 | | ok | three visits |
| three copies, single days 2026-03-01, 2026-03-10, 2026-03-10 | | no | third duplicates the second |
| A as `{ listKey }` of Zqparis's key; B typed Zqparis, both dated disjoint | | ok | cross-form is judged again by the server (I-tests) |
| two `{ listKey }` entries with the SAME key, same dates | | no | same rule for list keys |
| Zqparis in the country FR and Zqparis in the state IL, same dates | | ok | two cities |
| `Zqparis` and `ZQPARIS`, overlapping | | no | one city, case-insensitive |
| 51 entries in all, at most 50 distinct visits allowed | | no | the cap counts visits |

**Truth table 2: response side** (TR1AY-C2; `TripCitiesResponseSchema`):
- Two `Zqparis` copies adjacent, ascending by `visitedOn`, disjoint: ok.
- The same two descending: no.
- Copies separated by another city: no.
- Two undated copies: no.
- One dated and one undated: no.
- Overlapping copies: no.
- One copy of each of two identities in `compareTripCities` order: ok (unchanged).
- A response with a single undated city: ok (unchanged).

**Block A (database)**
```
U=postgresql://localhost/b8_tr1ay_throwaway
P="psql -d b8_tr1ay_throwaway -v ON_ERROR_STOP=1 -Atq"
dropdb --if-exists b8_tr1ay_throwaway; createdb b8_tr1ay_throwaway
DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null
DATABASE_URL=$U npx node-pg-migrate down 1 -m migrations >/dev/null
$P -c "INSERT INTO trips (name) VALUES ('ZQTR1AY')"
$P -c "INSERT INTO trip_places (trip_id,place_kind,place_code) SELECT id,'country','DE' FROM trips WHERE name='ZQTR1AY'"
$P -c "INSERT INTO trip_places (trip_id,place_kind,place_code,place_name,parent_kind,geo_source) SELECT id,'city','FR','Zqold','country','unresolved' FROM trips WHERE name='ZQTR1AY'"
DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null
$P -c "SELECT count(*) || '|' || count(visited_on) FROM trip_places"
ic(){ $P -c "INSERT INTO trip_places (trip_id,place_kind,place_code,visited_on,visited_until) SELECT id,'country',$1 FROM trips WHERE name='ZQTR1AY'" >/dev/null 2>&1; echo -n "$? "; }
ci(){ $P -c "INSERT INTO trip_places (trip_id,place_kind,place_code,place_name,parent_kind,geo_source,visited_on,visited_until) SELECT id,'city',$1 FROM trips WHERE name='ZQTR1AY'" >/dev/null 2>&1; echo -n "$? "; }
ic "'FR','2001-05-04',NULL"                                           # a
ic "'FR','2001-06-04',NULL"                                           # b: second country refused
ci "'FR','Zqparis','country','unresolved','2001-05-04','2001-05-08'"  # c
ci "'FR','Zqparis','country','unresolved','2001-05-10','2001-05-12'"  # d: disjoint repeat ok
ci "'FR','Zqparis','country','unresolved','2001-05-08','2001-05-09'"  # e: shares the 8th, refused
ci "'FR','zqparis','country','unresolved','2001-05-11',NULL"          # f: inside d, refused (lower-case name is the same city)
ci "'FR','Zqparis','country','unresolved','2001-05-09',NULL"          # g: adjacent single day ok
ci "'FR','Zqparis','country','unresolved',NULL,NULL"                  # h: undated beside dated, refused
ci "'FR','Zqlyon','country','unresolved',NULL,NULL"                   # i: sole undated ok
ci "'FR','Zqlyon','country','unresolved',NULL,NULL"                   # j: second undated refused
ci "'FR','Zqlyon','country','unresolved','2001-07-01',NULL"           # k: dated beside undated refused
ci "'IL','Zqparis','state','unresolved','2001-05-04','2001-05-08'"    # l: same name, other parent: another city, ok
echo
$P -c "SELECT count(*) FROM trip_places"
$P -c "UPDATE trip_places SET visited_on='2001-05-06' WHERE place_name='Zqparis' AND visited_on='2001-05-10'" >/dev/null 2>&1; echo $?
$P -c "SELECT count(*) FROM trip_places WHERE visited_on='2001-05-06'"
DATABASE_URL=$U npx node-pg-migrate down 1 -m migrations >/dev/null
$P -c "SELECT count(*) FROM trip_places"
$P -c "SELECT count(*) FROM trip_places WHERE place_name='Zqparis' AND parent_kind='country'"
ci "'FR','Zqparis','country','unresolved','2001-09-01',NULL"
echo
DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null
ci "'FR','Zqparis','country','unresolved','2001-09-01',NULL"
echo
$P -c "SELECT count(*) FROM trip_places WHERE place_name='Zqparis' AND parent_kind='country'"
```
Expected output, one line each, in this order: `2|0`; `0 1 0 0 1 1 0 1 0 1 1 0 ` (twelve statuses a through l); `8`; `1`; `0`; `6`; `1`; `1 ` (a duplicate city refused again after Down); `0 ` (allowed again after the second Up); `2`.

Meaning:
- The two pre-existing rows (country DE and the undated city Zqold) survive the Up with no date.
- Eight rows exist after the inserts: DE, Zqold, country FR (a), Zqparis FR copies c, d and g, Zqlyon (i), Zqparis IL (l).
- The refused UPDATE (moving copy d into copy c's range) exits 1 and leaves no row at 2001-05-06.
- The Down keeps the earliest copy of the repeated city and every other row: 8 rows become 6, and Zqparis under the country FR drops from three copies to `1`.
- After the Down the old uniqueness is back (a second Zqparis FR is refused, status `1`); after the Up it is allowed again (status `0`), leaving `2` Zqparis FR copies.

A migration that changes nothing prints `0 1 0 1 1 1 1 1 0 1 1 0` on the second line (d refused by the old index). A migration that only drops the unique index prints `0 0 0 0 0 0 0 0 0 0 0 0`, so it refuses nothing. A migration that lets a dated copy sit beside an undated one prints `0` at h or k. A migration that does not keep non-city rows unique prints `0` at b. A Down that fails on repeated rows aborts at the first `down`.

## Existing tests that change (each edit reported in EVIDENCE.md; nothing else in an existing test changes)
- `packages/contracts/travelCities.test.ts`, `tripCityList.test.ts`, `trips.test.ts`: assertions that a duplicate city identity is refused (request and response side) are replaced by the R2 truth tables; the refusal of a same-identity pair with an undated or overlapping copy stays. The `places` duplicate assertions are unchanged and still refuse.
- `packages/contracts/travel.test.ts`: `deriveTravelMap` fixtures with one city per item still give identical facts; new cases go in the new test.
- `apps/web/lib/domain/travelItems.test.ts`: any expectation that cities are distinct by identity becomes "distinct by identity and start".
- `apps/web/app/api/v1/trips/travelCities.test.ts` and `trips.test.ts` (integration): the test that a second copy of a city is `400` becomes the matching R2 case (disjoint dated copy accepted, undated or overlapping refused). A test that a duplicate country is refused stays.
- `lib/travel/cityListUi.test.ts`, `placeSearchUi.test.ts`, `tripItemFormMarkup.test.ts`, `travelPage.test.ts`, `inlineEdit.test.ts`: expectations that a city already on the item is not re-addable change per R9; SSR hash re-pins are allowed ONLY where the hashed region contains the place-search "already on the item" markup, each with its reason. The item page's Places list markup for an item with no repeated city is NOT re-pinnable (R7 byte identity).
- `routeStops.test.ts`, `routeFlights.test.ts`, `routeMapUi.test.ts`: change only if a fixture is built from a repeated city; expected objects for single-copy fixtures stay byte-identical.

## Negative controls
| # | Rule | Input that must be rejected or excluded | Asserted by |
|---|---|---|---|
| 1 | Overlap refused, inclusive (R2) | two `Zqparis` copies 14–18 Mar and 16–20 Mar; 14–18 and 18–20; a single day inside a range; the same single day twice; in the request schema, the store and the DB | #4 (C1), #12 (I2), #9 (Block A e, f), #15 |
| 2 | Undated repeat refused (R2) | two undated copies; one dated plus one undated in either order; an entry with `visitedOn` absent beside a dated entry; a `visitedOn: null` entry beside a dated one | #4 (C1), #10 (I3), #9 (Block A h, j, k), #15 |
| 3 | Only cities repeat (D1) | a second country, territory, state, park or typed place with a different date on one item: still `400` (contract) and SQLSTATE 23505 (DB) | #4 (C3), #10 (I4), #9 (Block A b) |
| 4 | Cities are identified case-insensitively and per parent (R1) | `zqparis` against `Zqparis` (one city, overlap refused); `Zqparis` in the state IL against the country IL (two cities, both accepted on the same dates) | #4 (C4), #9 (Block A f, l), #10 (I5) |
| 5 | Refused request writes nothing (R3) | a patch with one valid repeat and one overlapping repeat leaves the item's old cities, flags and dates exactly as before; the same for a create (no trip created) | #10 (I6) |
| 6 | Keep-on-absent does not wipe (R3) | a patch re-sending a city stored twice with `visitedOn` absent on its only entry: attaches to the EARLIEST stored copy, keeps its range and flag, and the later copy is deleted only because it is not named; never a 500, never a stale end; a patch naming both copies by start keeps both ends and flags | #10 (I7, I8) |
| 7 | Move of the sole copy still drops the stale end (R3 exception) | a city stored once with a range, resent once with a different `visitedOn` and no `visitedUntil`: end NULL | #10 (I9) |
| 8 | New visit keeps no end (R3) | a new copy with a start that matches no stored copy and no `visitedUntil` is a single day, never inheriting a sibling's end | #10 (I9) |
| 9 | Flag is the city's, not the visit's (R5) | toggle `onList` on a city with two copies: both copies change, no other column anywhere changes; reply carries the earliest copy; one entry stated false and another true in one body stores true on both | #10 (I10, I11) |
| 10 | Period edit merge (D3, R4) | a month-period item with `Zqparis` twice, copies dated in two months; period moved so both dates fall outside: one undated `Zqparis` remains, `on_list` true when either copy was shown, false only when both were hidden, coordinates and source unchanged, other cities and other items untouched | #10 (I12) |
| 11 | Merge with a dated survivor (R4, A0-1) | period moved so one copy keeps its date and one is cleared: the cleared copy is removed, not left undated beside the dated one (the database would refuse it); the dated copy's range and flag stay | #10 (I13) |
| 12 | No merge without a period patch (R4) | rename, note, budget, members, `went`, a lists-only patch and a patch restating the identical period never merge or clear repeated visits | #10 (I14) |
| 13 | Response carries every visit (R6) | an item with a repeated city answering `cities` with one entry only, or with copies out of start order, or with a JS-`Date`-shifted day under `TZ=Pacific/Kiritimati` and `TZ=America/Adak` | #10 (I15), #11 |
| 14 | One city on the map, counts and list (R8) | `counts.cities` incremented by a later copy; a second pin, a second tooltip line or a second label for a repeated city; a later copy's range as the tooltip label; the city named twice on a list row; two New chips | #4 (C5, C6), #7 (U6, U7) |
| 15 | New mark by the earliest visit (R8) | a repeated city whose EARLIER visit is on an item that is not the member's first: no mark; a later copy never marked alone | #7 (U7) |
| 16 | Trip page is one line per visit with its own number (R7, D4) | Paris, Lyon, Paris rendering two Paris lines with one number, or three lines with numbers other than 1, 2, 3; a Route with a missing stop; a stop ordered by the list instead of the date | #7 (U2, U3) |
| 17 | Item without a repeat is byte-identical (R7) | any extra element, attribute, reorder or changed number for an item whose cities are unique | #7 (U1, equal to the T7 literal) |
| 18 | Remove/Undo is per visit (R7) | removing one copy removes both, or Undo restoring the wrong copy's date | #7 (U4), #10 (I16) |
| 19 | Adder demands a date for a repeat (R9) | saving a repeat with a blank start; saving overlapping copies; the messages naming the city or a date; a non-city place re-addable | #7 (U5) |
| 20 | Apply panel names the merge (R10) | panel with no merge sentence when copies would merge; a merge sentence when none would; counts disagreeing with the server's merge | #7 (U8), #10 (I12) |
| 21 | Old writers stay safe (R3, R9) | an old-shape body (one entry per city, no `visitedUntil`) resending a city stored twice wipes no date and merges nothing except by deleting the unnamed copy; an Edit with no change sends `{}` | #10 (I7), #7 (U9) |
| 22 | No other surface carries repeats (R8, non-goals) | fare watch, flights, loyalty, chat tool, gift registry, route files referencing repeats | #16, #17 |
| 23 | Money and geocoder untouched | budget, planned lines, charges changed by a repeat save; a second geocoder call for an identity already resolved in the same request | #10 (I17, I18) |
| 24 | Non-repeat data unchanged | a city held once keeps `on_list`, `visited_on`, `visited_until`, order and coordinates across every path | #10 (I1) |
| 25 | No wall clock in tests | `Date.now` or `new Date(` in the new tests | #20 |
| 26 | Schema file alone enforces the rule | `db/schema.sql` left unmirrored (an overlap or undated-beside-dated accepted on a DB built from it) | #15 |

## Named test cases
Contract, `packages/contracts/tripCityRepeats.test.ts`:
- TR1AY-C1: truth table 1.
- TR1AY-C2: truth table 2.
- TR1AY-C3: non-city rows (`places`) still refuse a second entry of one identity on create and patch.
- TR1AY-C4: identity collisions (case, parent kind, code, cross-form).
- TR1AY-C5: `deriveTravelMap` folds a repeated city to one fact per member per status, label from the earliest visit; counts and fill unchanged.
- TR1AY-C6: `deriveTravelMap` invariants: facts, counts, `pinless`, order and chosen `itemId` for a fixture with a repeat equal those for the same city held once at its earliest visit.
- TR1AY-C7: response schemas keep their order rule across identities; a single city unchanged.
- TR1AY-C8: the cap of 50 counts visits; error messages echo no name or date.

UI, `apps/web/lib/travel/cityRepeatUi.test.ts`:
- TR1AY-U1: Places list and Route markup for an item with no repeat equals the T7 literal.
- TR1AY-U2: Paris, Lyon, Paris: three lines, own dates, ordering by start.
- TR1AY-U3: Route stops and the Places-list numbers 1, 2, 3; repeated visits at one point; ties.
- TR1AY-U4: per-visit remove and Undo; toggle flips all copies.
- TR1AY-U5: adder: a listed city is re-addable, a blank-start repeat cannot be saved, overlap cannot, sentences contain no name or date, non-city places not re-addable.
- TR1AY-U6: `/travel` list row names a repeated city once, one New chip, hidden city omitted.
- TR1AY-U7: New marks and tooltip label by the earliest visit; later copy never marked.
- TR1AY-U8: Apply panel merge sentence and its count against the server's predicate.
- TR1AY-U9: request builders (`createItemBody`, `editItemBody`): every city entry carries `visitedOn` and `visitedUntil`; untouched Edit `{}`; period-only Edit no list.
- TR1AY-U10: fields `text-base sm:text-sm` and `min-h-11` for the repeat copy; no sideways overflow markup.

Integration, `apps/web/app/api/v1/trips/cityRepeats.test.ts` (scratch DB; each test seeds what it asserts):
- TR1AY-I1: a city held once behaves as before (flags, dates, order, coordinates).
- TR1AY-I2: overlapping copies refused on create and patch (inclusive boundary both sides).
- TR1AY-I3: undated repeats refused (all four shapes).
- TR1AY-I4: non-city duplicates still refused.
- TR1AY-I5: identity collisions (case, IL state vs IL country, listKey vs typed after resolution).
- TR1AY-I6: refusal atomicity.
- TR1AY-I7: keep-on-absent to the earliest copy; old-shape body.
- TR1AY-I8: a body naming both copies by start keeps both ends and flags.
- TR1AY-I9: sole-copy move drops the stale end; new visit keeps none.
- TR1AY-I10: toggle writes every copy; reply is the earliest copy.
- TR1AY-I11: conflicting `onList` in one body stores true on all copies.
- TR1AY-I12: period edit merges undated copies; flag rule; other items untouched.
- TR1AY-I13: partial clear removes the undated copy (A0-1).
- TR1AY-I14: non-period patches never clear or merge.
- TR1AY-I15: every reply shape carries every visit as text days, independent of `TZ`.
- TR1AY-I16: remove of one copy and re-add.
- TR1AY-I17: money byte-identical across a repeat save.
- TR1AY-I18: no second geocoder call for an identity resolved in the same request (stubbed lookup counts calls); source scan: store refuse/clear paths call the shared date predicates and contain no `new Date(` or `Date.now(`.

## Evidence required
- Block A output verbatim with its commands, and the #15 output.
- The T7 hash measured on the unchanged tree (with `git rev-parse HEAD`) and equal after the change.
- One sample `GET /api/v1/trips/<id>` body over fabricated data (a dated item with Zqparis twice, Zqlyon once, one typed town once, one undated sole city) validated by `TripDetailSchema`, and the matching `GET /api/v1/travel/map` body validated by `TravelMapResponseSchema` showing one city fact for Zqparis with the earliest visit's label.
- A before/after pair for R4 over fabricated data: a month-period item with (a) a city repeated twice, both cleared by a period edit; (b) a city repeated twice, one cleared; (c) a city repeated twice, none cleared; (d) a city held once and cleared. The PATCH, the response, and the stored rows after, showing merged/removed/kept per the rules, including `on_list`.
- The refusal messages of R2 and R9, verbatim, showing none echoes a city name or a date.
- The Route stop list for Zqparis, Zqlyon, Zqparis (three stops, numbers 1 to 3) and the Places-list numbers next to them.
- A headless probe at 390 px and desktop width on a fabricated DB: the Add form and the item page adder picking an already-listed city, the blocked save with the sentence, a valid repeat saved, the three-line Paris/Lyon/Paris list with Route numbers, Undo of one copy, the Apply panel merge sentence, `document.documentElement.scrollWidth <= 390`, computed font size of the new date field (16 px at 390 px). One screenshot shrunk with `sips -Z 900` before reading.
- The list of existing tests edited, each with its reason, and the list of hashes re-pinned.

## Failure modes to test
- **Unique-index inference.** The store writes cities with `ON CONFLICT` index inference on `trip_places_trip_place_key` (PL2a). Replacing that index or constraint with another shape makes the INSERT fail with "no unique or exclusion constraint matching the ON CONFLICT specification", or makes a duplicate city silently `DO NOTHING` and drop a visit. Every path that inserts a city (create, patch lists, typed-place replace, Undo) must be exercised on the new shape.
- **Delete-then-insert ordering.** The replace deletes all cities then inserts; a constraint that checks at statement level against rows of the same statement (two copies in one multi-row INSERT) or a trigger that sees the old rows can refuse a valid list or accept an invalid one. Exercise a list that re-sends copies in a different order and a list of three copies inserted in one statement.
- **Inclusive range boundary.** Off by one at the shared day (`daterange` is half-open by default: 14–18 stored as `[14,18)` misses the 18th; the rule is inclusive). Test end-equals-start and end-equals-next-start both ways, and a single day inside a range.
- **Single day vs null end.** A single-day copy (`visited_until IS NULL`) treated as an empty or open-ended range; a range with `visited_until = visited_on` assumed (the TR1av CHECK forbids equal ends).
- **Undated sibling.** A dated copy beside an undated one created by the period clear (the most likely regression): the clear sets `visited_on` NULL on a copy while another stays dated, the database refuses, and the whole patch 500s. R4 A0-1 must handle it inside the same transaction.
- **Merge data loss.** Merge keeping the wrong survivor (different coordinates or source), losing `on_list` true when one copy was hidden and one shown, or deleting every copy of the city.
- **Merge scope.** The merge touching other cities, other items, or non-city rows; a restated period clearing and merging nothing; a patch without a period key merging.
- **Keep-on-absent identity.** A stale old client resending a repeated city as one entry with no dates wiping the visit it did not name, or picking the wrong copy (not the earliest); two entries of one identity both matching the same stored copy.
- **Flag divergence.** `on_list` differing between copies of one city after any path (toggle, whole-list write, Undo, merge), so the list shows a city both hidden and shown; the toggle reply built from a later copy instead of the earliest.
- **Counting twice.** `counts.cities`, the city fact, pins, tooltip lines, the New mark or the list text naming a repeated city once per visit; the tooltip label from the latest visit; the earliest-visit decision taken from a different item.
- **Identity collisions.** `zqparis` against `Zqparis`; the same name under state IL and country IL (two cities that may share dates); typed against bundled-list form of one city (cross-form).
- **Cap.** The 50-city cap must count visits; the 51st visit is refused even if it repeats a city.
- **Route numbering.** Two Paris lines sharing a number, or a number skipped; a Route stop ordered by list position instead of date; an undated sole city ordered before dated stops.
- **Undo.** Undo restoring a removed visit's flag from a sibling, or re-adding the removed copy with a date that now overlaps a later-added copy (must be refused, not swallowed).
- **Time zone.** A DATE read as a JS `Date` for a repeated copy (`visited_on::text` in every select) shifting a day and creating a phantom overlap or gap under `TZ=Pacific/Kiritimati` or `America/Adak`.
- **Null vs 0.** A city with coordinates at 0,0 still resolves; an unresolved city never gets coordinates from a sibling.
- **Phone.** Five repeated visits with long date labels overflowing at 390 px; new date/"+ to" fields under 16 px.
- **Older rows.** A typed place (non-city row in `places`) repeated with different dates: still refused.

## Rollback
The Down restores the one-city-per-item uniqueness, so it must first reduce any repeated city to its earliest copy (lossy: later visits are deleted). Before running it, back up to a path outside the repository (the migration header carries the command):
`\copy (SELECT trip_id, place_code, place_name, parent_kind, visited_on, visited_until, on_list FROM trip_places WHERE place_kind = 'city' AND (trip_id, place_code, COALESCE(parent_kind,''), lower(place_name)) IN (SELECT trip_id, place_code, COALESCE(parent_kind,''), lower(place_name) FROM trip_places WHERE place_kind = 'city' GROUP BY 1,2,3,4 HAVING count(*) > 1)) TO '<path outside the repository>/trip_city_repeats.csv' CSV HEADER`
Revert the application code first (`git revert` of the task commit returns contract, store, form, page and tests together), so nothing writes a repeat. Rolling the application back WITHOUT the Down is unsafe: old code reading repeated copies sees duplicate identities and refuses the response in its own schema, so run the Down too. Repeats merged by R4 while live are not recoverable, which is the accepted behaviour.

## Open questions as spec defaults (recommendation each; these are what this spec states)
- **A0-1 Partial clear leaves an undated copy beside dated ones.** D3 only covers two or more undated copies. If a period edit clears one copy and another stays dated, D2 forbids an undated copy beside a dated one. Default: the cleared (undated) copy is removed and the dated copies stay (R4). Alternatives: refuse the period edit; keep the undated copy and drop the dated ones. Recommendation: removal, because the city is still visited on its dated copies and nothing dated is lost.
- **A0-2 `on_list` is the city's flag.** The toggle PATCH sets every copy; the reply is the earliest copy; when a whole-list body disagrees between copies, shown wins. Alternative: per-visit flag. Rejected: the /travel list names a city once, so a per-visit flag has no meaning there, and D3 already speaks of "any copy was shown".
- **A0-3 Apply-panel wording:** `N repeated visit(s) will merge.` as its own sentence; the existing `N visit date(s) will be cleared` is unchanged.
- **A0-4 Old-client keep:** an entry with `visitedOn` absent attaches to the city's EARLIEST stored copy (never wipes, never 500). The copies not named are deleted by the wholesale replace.
- **A0-5 Tooltip/pin:** one pin and one tooltip line per city, labelled by the earliest visit; later visits add nothing on the map. Alternative: one tooltip line per visit. Rejected as a map change the owner did not ask for (brief item 4: "a repeated city counts once").
- **A0-6 Adder messages:** `A repeated city needs a separate date for every visit.` and `Visits to the same city can't overlap.`, neither names the place.
- **A0-7 DB mechanism:** implementer's choice (exclusion constraint with `btree_gist`, or triggers) provided Block A and #15 pass; prefer no new extension, because prod availability is UNCONFIRMED (T5). Note that an exclusion constraint alone cannot express "undated beside dated", so a trigger or equivalent is needed either way.
- **A0-8 Route ties:** two visits on an equal date keep the existing equal-date rule (flight first, then list order); repeats of one city cannot share a day (R2) so they never tie with each other.
