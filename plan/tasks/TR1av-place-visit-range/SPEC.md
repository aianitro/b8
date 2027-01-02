# TR1av-place-visit-range — A place's visit may be one day or a date range
**Roadmap item:** outside ROADMAP §5 (owner request 2027-01-01: "travel: places visited can be just single date (as now) or date range"). The brief and owner decisions D1 to D3 are in `plan/tasks/TR1av-place-visit-range/ITEM.md` and are binding. This extends TR1u (`bd8d36c`, `plan/tasks/TR1u-place-visit-date/SPEC.md`).
**Status:** FROZEN (G0 2027-01-01)
**Author:** spec-writer

## Goal
A place or city on a travel item may carry an optional end day, `visitedUntil` (ISO `YYYY-MM-DD`), next to the existing optional start day `visitedOn`. It is stored in a new nullable column `trip_places.visited_until`. NULL end means the visit is a single day, which is today's meaning, unchanged. The end is written through the existing item create and patch requests. It is read back on every place and city of every response that carries them. It is enforced server-side like the start.
- **Range rule:** both ends must lie inside the item's period. On an undated item, neither end may be after the database's current day.
- **Period edits:** a period edit (or making the item undated) that leaves EITHER end outside clears the WHOLE range (both columns), in the same transaction.
- **Display:** a range is shown compactly. `14–18 Mar 2026`, `28 Mar – 2 Apr 2026` and `30 Dec 2026 – 3 Jan 2027` are the three owner examples. A single day stays `14 Mar 2026`.
- **Ordering:** the item page's Places list, the Route map and the tooltips' choice of "earliest" use the START day.
- **Form:** the Add/Edit form and the inline place date on `/travel/[id]` keep one date field and gain a small "+ to" control that reveals an end field. Clearing the end makes the visit a single day again.

A place with no end behaves byte for byte as before this task. Counting, map fill, pins, which item a fact comes from, flights, fare watch, the chat agent tool, gift masking and every money figure are unchanged.

## Owner decisions (binding, from ITEM.md)
- **D1:** one date field as today; a small "+ to" control reveals an end date; clearing the end makes a single day again. Applies to the Add/Edit form and the /travel/[id] inline place date.
- **D2:** a period edit that leaves either end outside the new period clears the WHOLE range (same as TR1u Q1). The period Apply panel names what it would clear, as it does today.
- **D3:** compact display with the three literal examples above. Trip page Places list and Route map order by START date. Tooltips that pick the earliest supporting date (TR1u R8 / Q7) use the start date and show the range.

## Non-goals
- Per-member dates, times of day, several separate visits to one place on one item, a range longer or shorter than the item period allows, or changing the item period model, precision, Upcoming/Past/Ongoing rule, `went` or `needsConfirm`.
- Changing what counts as visited or planned, the fill ramp, pins, `pinless`, counts, `itemBefore`, or which item a map fact comes from. A range NEVER makes an Upcoming item's place "visited" and never moves a place to another item.
- Changing `dayLabel`, `periodLabel`, `tripPlaceDateLabel` (its output stays byte-identical) or any existing formatter. Flight legs keep `tripPlaceDateLabel` (`TripFlights.tsx`, `TripFlightsEdit.tsx`) and are untouched; flights take no range.
- Any change to `newPlaces.ts` or the New-place marks. The module reads no place date, so "New" is not changed.
- A new route, a route file edit, a new npm dependency, a change to `globals.css`, `giftSurfaceRegistry.ts`, `gifts-surface-check.mjs`, `PlacesMapZoom.tsx`, map geometry, fare watch, loyalty, the chat tool, money (budget, lines, charges, suggestions), the roll-up or the `/travel` list rows.
- Editing a committed migration, or touching `db/schema.sql` beyond mirroring the new column and its two CHECKs.
- A DB CHECK or trigger that compares the end with the item period or with `CURRENT_DATE`. The DB gets range and ordering CHECKs only.
- A notice saying ranges were cleared, or a warning dialog before a period edit beyond the existing Apply-panel sentence.
- Owner trip names or real towns in tracked files. Fixtures use `Zqtown`, `Zqville` and catalog places only. No money figures.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/1796000000000_trip_place_visited_until.sql` | `trip_places.visited_until DATE NULL`, no default; CHECK `trip_places_visited_until_range` (NULL or 1900-01-01..2100-12-31); CHECK `trip_places_visited_until_after` (NULL, or `visited_on IS NOT NULL AND visited_until > visited_on`); Down drops both CHECKs and the column | widening (Up: every row and request valid before is valid after; existing rows read NULL); Down lossy, `\copy` backup in the header |
| `db/schema.sql` | mirror of the column, both CHECKs and the comment | additive |
| `packages/contracts/trips.ts` | `visitedUntil` on the place request (optional, nullable) and place response (nullable); new pure `tripPlaceRangeProblem` and `tripPlaceRangeLabel`; same-body request check also judges `visitedUntil`; header comment | additive |
| `packages/contracts/travelCities.ts` | `visitedUntil` on both city request forms (optional, nullable) and the city response (nullable) | additive |
| `packages/contracts/travel.ts` | `TravelMapItem` places and cities may carry `visitedUntil`; `deriveTravelMap` builds `label` from the range; `TravelMapFact` and `TravelMapCityFact` schemas unchanged (`label` is already a nullable string) | additive |
No required key is added to any request. Exported names `tripPlaceRangeProblem(period, start, end, today)` and `tripPlaceRangeLabel(start, end)` are pinned only so tests can import them.

## Rules (numbered; acceptance commands reference these ids)
**R1. Storage.**
- `trip_places.visited_until` is a nullable `DATE`, no default. NULL means single day (or no date, when `visited_on` is also NULL).
- It may be set on any `place_kind`, a city row and a typed place included.
- The CHECKs of the Contracts table apply. So a stored end is strictly after a stored start, and the DB never stores an end without a start.
- Every row that exists before the migration reads NULL afterwards. The value is always read as `visited_until::text` and written as text, never through a JavaScript `Date`.

**R2. Write semantics.** In a `places` entry and in a `cities` entry (all four request forms: catalog place, typed place, `{ listKey }` city, typed city), `visitedUntil` is three-state:
- **Absent:** keep the stored end of the same place (same identity as `visitedOn`: kind, code, lower-cased typed name; the contract's `cityIdentity` for a city). The keep applies ONLY when the entry's resulting start equals the stored start. That means `visitedOn` is absent, or stated equal to the stored start.
- **Start stated different:** a stated start that differs from the stored one (or `visitedOn: null`), with `visitedUntil` absent, drops the end to NULL. Otherwise an old client that only knows single days could never move a visit without a stale end surviving.
- **`null`:** no end (clears a stored one).
- **Text:** set it.

Further write rules:
- A stated end EQUAL to the resulting start is stored as NULL (a single day), not refused. Equal is accepted by the contract and normalised by the store.
- A stated end BEFORE the resulting start is refused (R4). A stated text end with no resulting start (`visitedOn` null, or absent with none stored) is refused.
- `visitedOn: null` with `visitedUntil` absent clears both.
- Lists are still replaced wholesale, `places` and `cities` independently. An omitted list key leaves that list, ranges included, unchanged (subject to R5). The keep applies to a stored city whether or not it is resolved.

**R3. Read.**
- Every item response that carries `places` or `cities` (create, patch, `GET /trips/[id]`, `GET /trips`, and the city-list patch reply) carries `visitedUntil` on every entry: text or `null`. The optionality in the schema follows `visitedOn`'s exactly; server bodies always carry the key.
- The order of `places` and `cities` is unchanged; a range never sorts a response.
- `GET /api/v1/travel/map` gains no new key.

**R4. The range rule (D2) for values a request states.** A stated `visitedUntil` is acceptable only when all of these hold.
- It is a real `YYYY-MM-DD` day in 1900 to 2100.
- Judged on the item as the request leaves it, it is a day on which `tripPlaceDateProblem` accepts it (the start rule of TR1u: inside the period, first day of the start unit to last day of the end unit; undated item: not after `CURRENT_DATE`, today accepted, tomorrow refused).
- It is not before the resulting start.

The start keeps TR1u's rule. Either end failing refuses the request: `400 INVALID_INPUT`, nothing written, and the message names the field (`places` or `cities`) without echoing a name or a date. The single predicate `tripPlaceRangeProblem(period, start, end, today)` decides refusing AND clearing (R5): a range is kept exactly when it returns `null`. It is pure and reads no clock. With `end` null it equals `tripPlaceDateProblem` on the start.

**R5. Period edit clears the whole range.** A patch carrying any of `precision`, `start`, `end` is followed, inside the same transaction and after the period and both lists are written, by this step.
- Every place and city row of THIS item whose stored range fails `tripPlaceRangeProblem` on the resulting item has `visited_on` AND `visited_until` set to NULL in one statement.
- A row whose start fails clears both. A row whose start passes but whose end fails ALSO clears both. The start is not kept alone.
- A range whose ends both pass is untouched. Single days behave exactly as TR1u.
- A month or year period keeps ranges whose ends lie on its first or last day.
- Making a dated item undated clears ranges whose end (or start) is after today and keeps ranges whose end is on or before today.
- Other items are never touched. A patch restating the identical period clears nothing.
- A patch with no period key never runs the step and never fails because of stored ranges.
- Stated values outside the resulting period are judged by R4 BEFORE anything is stored. They make the whole request 400, and the clearing never runs.

**R6. Display formatter (D3).** `tripPlaceRangeLabel(start, end)` is the one source of the compact text, by string mapping, with no `Date`, no `Intl` and no locale.
- `end` null or equal to `start` gives exactly `tripPlaceDateLabel(start)`.
- Same month and year: `14–18 Mar 2026` (EN DASH U+2013, no spaces around it, month and year once).
- Same year, different month: `28 Mar – 2 Apr 2026` (EN DASH with one space each side, year once at the end).
- Different year: `30 Dec 2026 – 3 Jan 2027`.
- Day without leading zero, English three-letter months, no comma, never a hyphen-minus, never the word "to".
- It throws `RangeError` for non-day text or `end` before `start` (callers pass validated days).
- `tripPlaceDateLabel` output is byte-identical to before.

**R7. Trip page, Route, ordering.**
- In the Places list of `/travel/[id]` (`data-item-places`), the `data-item-place-date` span shows `tripPlaceRangeLabel(visitedOn, visitedUntil)`. A single day reads exactly as before. A line without a date has no span and no placeholder.
- The list orders by START only: dated lines first ascending by `visitedOn`, ties and undated lines in the old order. `visitedUntil` never enters the sort key or a tie-break.
- The Route map (`routeStops.ts`) places a range stop at ONE position by its start date, and only at the start. A flight dated inside the range does not split it. The stop's `dateLabel` is the range label; `visitedOn` stays the start.
- The Route's equal-date rule (flight first on an equal date) is unchanged.
- No markup changes for an item whose places have no end, except the form (R9).

**R8. Inline place date on `/travel/[id]`** (`TripPlacesEdit.tsx`, `inlineEdit.ts`, `TripItemHeader.tsx`).
- The date field keeps its name, `Visit date, <label>`.
- Beside it, once the start has a value, a "+ to" control (`data-place-date-to`, accessible name `Add end date, <label>`) reveals an end field (`data-place-date-until`, accessible name `Visit end date, <label>`). Its `min` is the start day and its `max` follows the stored period, or is `today` on an undated item.
- Fields are `text-base sm:text-sm` and `min-h-11` on a phone.
- A line that already has an end shows the end field directly. Emptying the end and saving sends `visitedUntil: null` (single day again). Emptying the start clears both (`visitedOn: null`) and hides the end.
- Enter or leaving BOTH fields saves once; Esc cancels and saves nothing. Moving focus between the start and end fields of the same line does NOT save.
- The saved whole-list body gives EVERY entry both `visitedOn` and `visitedUntil` (text or `null`). The client refuses, before sending, a range outside the stored period bounds (same as the start today). An end earlier than the start is refused in the client too.

**R9. Add/Edit form** (`TripItemForm.tsx`, `travelPage.ts`).
- Each place and city chip's date field (`data-place-date`) gains the same "+ to" control (`data-place-date-to-add`, name `Add end date, <label>`) and an end field (`data-place-date-until`, name `Visit end date, <label>`).
- The end field's `min` is the start day and `max` is the period bound as TR1u's start (`today` prop on an undated item). The "+ to" control is not offered while the start is blank.
- Period changes blank any range whose start or end is no longer acceptable under the typed period, whole (both fields), visibly and at once. A range blanked by a half-typed period returns when the period admits it again (the `dateSource` behaviour of TR1u, now carrying both ends).
- Request builders:
  - Create sends `visitedUntil` only on an entry that has one (and a start).
  - Edit, whenever it sends a list, sends `visitedOn` and `visitedUntil` on EVERY entry, as text or `null`.
  - A change in only an end counts as a change and sends the list.
  - An Edit with no change at all still sends `{}`.
  - An Edit that only moves the period sends no list (the server clears per R5).

**R10. Apply panel** (`inlineEdit.ts` `staleDateCount`, `staleDateSentence`).
- The count is of place and city entries whose date or range would be cleared. A range counts ONCE, and a range whose only end falls outside counts ONCE (the whole range is cleared).
- The sentence keeps its existing wording, `N visit date(s) will be cleared` (open question Q5).
- It shows nothing when nothing would be cleared, and uses the same predicate as the server.

**R11. Tooltips.** `deriveTravelMap`'s `label` for a fact, after TR1u item selection (unchanged):
- Of the supporting places that have a date (the place itself, a typed place with that parent, each city with that parent), take the one with the EARLIEST start.
- If several share that start, prefer the one with the latest end (a single day counts as ending on its start).
- `label` is `tripPlaceRangeLabel` of that place. A city fact uses its own range.
- With no dated support, `label` is exactly as before. Pin and outline tips print `label`, so `Visited 14–18 Mar 2026` or `Planned 28 Mar – 2 Apr 2026` results. The links to `/travel/<itemId>` are unchanged.
- A usable end requires a usable start. A malformed stored end is ignored and the start alone shows; it is never thrown on.

**R12. Untouched surfaces and masking.** `visited_until` and `visitedUntil` appear in no fare watch, loyalty, chat tool, gift registry or route file, and in no money or masked response. The new field is household data, identical for both users. `travelStore.ts` still names no ledger table. `newPlaces.ts`, `TripFlights*.tsx` and `tripFlights.ts` are byte-identical to HEAD.

**R13. Phone.** At 390 px `/travel/[id]` and the Add/Edit form do not scroll sideways (`document.documentElement.scrollWidth <= 390`). This holds with the longest label (`30 Dec 2026 – 3 Jan 2027` or the year-spanning worst case) beside a long place name; the label wraps rather than overflowing.

**R14. Privacy and money.** No money figure in any tracked file or commit message. No amount, budget or transaction is read or written by any new path. Budget, planned lines and charges are byte-identical across a save that sets, changes, clears or auto-clears ranges.

## Conventions this task must honor
- **Sign:** no money. No amount or sign is read, written or shown.
- **Rounding:** none. Days are exact and compared as `YYYY-MM-DD` text (fixed width). Month and year periods are expanded to first and last day once, by the existing helpers.
- **Landscape and exclusions:** not applicable; no transaction, `hidden` or `exclude_from_budget` flag is read.
- **Null semantics:**
  - `visitedUntil: null` means "single day". It is never "" and never 0, and the start is never substituted.
  - Absent means keep (subject to R2); `null` means clear. The two must be distinguishable in the contract and the store.
  - An end is never shown without a start, and a cleared range is NULL in both columns.
- **Time:** "today" is the database's `CURRENT_DATE` (`pgToday`). Pure functions take `today` as a parameter. Tests use literal days (`2030-06-15` as today; 2001 past; 2099 and 2100 future). No `Date.now()` and no `new Date()` in the new check or any new test.
- **Wire format:** `YYYY-MM-DD` text both ways. SQL reads `visited_until::text`. A node-pg `Date` must never reach a response.
- **Display dash:** the EN DASH character U+2013 only. A test asserts the code point.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Postgres on localhost with `psql`, `createdb`, `dropdb` on PATH | **yes** | existing | `psql -d postgres -Atc "select 1"` prints `1` | filled at G0 |
| T2 | node-pg-migrate runs on a throwaway DB on the tree before the task | **yes** | devDependency | `createdb b8_tr1av_probe && DATABASE_URL=postgresql://localhost/b8_tr1av_probe npx node-pg-migrate up -m migrations >/dev/null; echo "exit=$?"; dropdb b8_tr1av_probe` prints `exit=0` | filled at G0 |
| T3 | Integration guard accepts `b8_tr1av_throwaway` | **yes** | existing `apps/web/lib/testDbGuard.setup.ts`, `apps/web/vitest.integration.config.mts` | `dropdb --if-exists b8_tr1av_throwaway; createdb b8_tr1av_throwaway && DATABASE_URL=postgresql://localhost/b8_tr1av_throwaway npx node-pg-migrate up -m migrations >/dev/null && (cd apps/web && DATABASE_URL=postgresql://localhost/b8_tr1av_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/trips/placeDates.test.ts); echo "exit=$?"` prints `exit=0` | filled at G0 |
| T4 | No range column or new test file exists yet | **yes** (created by this task) | n/a | `grep -c "visited_until" db/schema.sql` prints `0`; `ls packages/contracts/tripPlaceRanges.test.ts apps/web/lib/travel/placeRangeUi.test.ts apps/web/app/api/v1/trips/placeRanges.test.ts 2>&1 \| grep -c "No such file"` prints `3` | filled at G0 |
| T5 | Newest migration is `1795900000000_trip_flights.sql` | **yes** | existing | `ls migrations \| tail -1` prints `1795900000000_trip_flights.sql` | filled at G0 |
| T6 | HEAD baseline of the item page markup for an item with single-day and no dates (byte identity, R7) | **yes** | the implementer renders the existing TR1U-U1 fixture on the UNCHANGED tree FIRST, pastes its SHA-256 and `git rev-parse HEAD` into `EVIDENCE.md`, and TR1AV-U1 pins it | TR1AV-U1 fails only on the literal until pinned | filled before any other edit |
| T7 | Network access | **NO** | no command may need it (no geocoder call; cities in tests are bundled-list keys or stored rows) | n/a | n/a |

## Acceptance commands
Bash from the repo root `/Users/andreianpilogov/Documents/b8/app`. Set once: `U=postgresql://localhost/b8_tr1av_throwaway`. Files marked (new) are created by this task; a missing file makes vitest exit non-zero, which is intended. Test ids are `TR1AV-<kind><n>`. Counts are read from the vitest summary line.

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` | `exit=0` |
| 2 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l)` | `0` |
| 3 | `npm run lint; echo "exit=$?"` | `exit=0` |
| 4 | `(cd apps/web && npx vitest run ../../packages/contracts/tripPlaceRanges.test.ts); echo "exit=$?"` | `exit=0`; TR1AV-C1..C9 pass (new, at least 50 tests); each table row is its own assertion |
| 5 | `grep -c "TR1AV-C" packages/contracts/tripPlaceRanges.test.ts` | at least `9` |
| 6 | `(cd apps/web && npx vitest run ../../packages/contracts/trips.test.ts ../../packages/contracts/travel.test.ts ../../packages/contracts/travelCities.test.ts ../../packages/contracts/tripPlaceDates.test.ts ../../packages/contracts/tripCityList.test.ts ../../packages/contracts/tripFlights.test.ts); echo "exit=$?"` | `exit=0`; edits to existing assertions limited to those under "Existing tests that change" |
| 7 | `(cd apps/web && npx vitest run lib/travel/placeRangeUi.test.ts); echo "exit=$?"` | `exit=0`; TR1AV-U1..U10 pass (new, at least 30 tests) |
| 8 | `(cd apps/web && npx vitest run lib/travel/placeDateUi.test.ts lib/travel/inlineEdit.test.ts lib/travel/travelPage.test.ts lib/travel/routeStops.test.ts lib/travel/routeFlights.test.ts lib/travel/routeMapUi.test.ts lib/travel/newPlaces.test.ts lib/travel/newPlacesUi.test.ts lib/travel/cityListUi.test.ts lib/travel/tripItemFormMarkup.test.ts lib/places/pinTips.test.ts lib/places/outlineTips.test.ts lib/places/routeMap.test.ts lib/places/routeMapFlights.test.ts lib/places/placeSearchUi.test.ts lib/domain/travelItems.test.ts); echo "exit=$?"` | `exit=0`; existing-test edits limited to the named list |
| 9 | Block A (database up / down / up, backfill NULL, both CHECKs) | prints exactly the expected lines |
| 10 | `dropdb --if-exists b8_tr1av_throwaway; createdb b8_tr1av_throwaway && DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/placeRanges.test.ts); echo "exit=$?"` | `exit=0`; TR1AV-I1..I20 pass (new, at least 40 tests) |
| 11 | `(cd apps/web && TZ=Pacific/Kiritimati DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/placeRanges.test.ts -t "TR1AV-I17"); echo "exit=$?"; (cd apps/web && TZ=America/Adak DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/placeRanges.test.ts -t "TR1AV-I17"); echo "exit=$?"` | `exit=0` twice; wire text is time-zone independent |
| 12 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips app/api/v1/travel); echo "exit=$?"` | `exit=0`, no failed file, TR1u `placeDates.test.ts` included and green. Recorded as known pre-existing and nothing else: `travelYear.test.ts` (H-PL4-a), `travelPage.test.ts` TB-P3/TB-P7/TB-P10 and the cookies-outside-request-scope group (H-TR1ae-a, H-TR1u-a) |
| 13 | `(cd apps/web && npx vitest run); echo "exit=$?"` | `exit=0`, no failed file; record exact `Test Files` and `Tests` counts against the GATES.md baseline plus new files. Known: `yearEndMoves.test.ts` on the 1st of a month (today is the 1st: a failure there is pre-existing, record it); `loyaltyRedemptions.test.ts` `22.22` flake; source-scan timeouts under load pass on retry |
| 14 | `git status --porcelain -- migrations \| grep -c "1796000000000_trip_place_visited_until.sql"; git status --porcelain -- migrations \| wc -l; git diff --quiet HEAD -- $(git ls-files migrations); echo "exit=$?"` | `1`, then `1`, then `exit=0` (exactly one new migration; no committed migration edited) |
| 15 | `grep -c "visited_until" db/schema.sql; grep -c "trip_places_visited_until_range" db/schema.sql migrations/1796000000000_trip_place_visited_until.sql; grep -c "trip_places_visited_until_after" db/schema.sql migrations/1796000000000_trip_place_visited_until.sql` | at least `3`; then each file `>=1`; then each file `>=1` |
| 16 | `grep -rl "visited_until\|visitedUntil" apps/web/lib/fareWatch.ts apps/web/lib/fareWatchStore.ts apps/web/lib/travel/newPlaces.ts packages/contracts/tripFlights.ts apps/web/components/TripFlights.tsx apps/web/components/TripFlightsEdit.tsx 2>/dev/null \| wc -l; grep -rl "visited_until\|visitedUntil" apps/web/lib/loyalty* apps/web/lib/agent* apps/web/lib/chat* 2>/dev/null \| wc -l` | `0`, then `0` |
| 17 | `git diff --quiet HEAD -- apps/web/lib/giftSurfaceRegistry.ts apps/web/scripts/gifts-surface-check.mjs apps/web/app/globals.css apps/web/components/PlacesMapZoom.tsx packages/contracts/places.ts packages/contracts/placesCatalog.ts apps/web/lib/domain/trips.ts apps/web/lib/travel/newPlaces.ts packages/contracts/tripFlights.ts; echo "exit=$?"; git status --porcelain -- apps/web/app/api \| grep -E "route\.ts" \| wc -l` | `exit=0`, then `0` (no route file added or edited) |
| 18 | `git diff --stat HEAD -- package.json apps/web/package.json packages/contracts/package.json package-lock.json \| wc -l` | `0` |
| 19 | `git status --porcelain \| grep -v "^??" \| awk '{print $2}' \| grep -E "\.(ts\|tsx\|sql\|md\|mjs)$" \| xargs grep -nE "[$][0-9]" \| wc -l` | `0` |
| 20 | `grep -rn "Date.now\|new Date(" packages/contracts/tripPlaceRanges.test.ts apps/web/lib/travel/placeRangeUi.test.ts apps/web/app/api/v1/trips/placeRanges.test.ts \| wc -l` | `0` |
| 21 | `grep -c $'\xe2\x80\x93' packages/contracts/tripPlaceRanges.test.ts` | at least `8` (the EN DASH appears literally in the formatter table) |
| 22 | `npm run build; echo "exit=$?"` | `exit=0` |

**Truth table 1: `tripPlaceRangeProblem(period, start, end, today)`** (TR1AV-C1; `today` = `2030-06-15`; `ok` = returns `null`, `no` = returns a non-empty string; every row a separate assertion; none may be dropped or weakened; message never contains the dates).

| Period | Start | End | Result | Why |
|---|---|---|---|---|
| day 2026-03-10..2026-03-20 | 2026-03-12 | 2026-03-15 | ok | inside |
| same | 2026-03-10 | 2026-03-20 | ok | both boundaries |
| same | 2026-03-09 | 2026-03-12 | no | start before |
| same | 2026-03-12 | 2026-03-21 | no | end after: D2, whole range fails |
| same | 2026-03-09 | 2026-03-21 | no | both outside |
| same | 2026-03-12 | 2026-03-12 | ok | equal: accepted, the store normalises to a single day |
| same | 2026-03-15 | 2026-03-12 | no | end before start |
| same | 2026-03-12 | null | ok | single day |
| same | null | 2026-03-15 | no | end without start |
| month 2026-03..2026-05 | 2026-03-01 | 2026-05-31 | ok | first day to last day |
| same | 2026-02-28 | 2026-03-05 | no | start before |
| same | 2026-05-30 | 2026-06-01 | no | end after |
| month 2024-02..2024-02 | 2024-02-28 | 2024-02-29 | ok | leap day |
| month 2025-02..2025-02 | 2025-02-27 | 2025-02-29 | no | no such day |
| year 2026..2027 | 2026-12-30 | 2027-01-03 | ok | spans the year line |
| same | 2027-12-30 | 2028-01-02 | no | end after |
| null (undated) | 2030-06-10 | 2030-06-15 | ok | end is today |
| null | 2030-06-14 | 2030-06-16 | no | end tomorrow |
| null | 2099-01-01 | 2099-01-05 | no | future |
| null | 2001-02-28 | 2001-03-02 | ok | far past |
| null | 1899-12-31 | 1900-01-02 | no | below floor |
| null | 2100-12-30 | 2100-12-31 | no | future (and at the ceiling) |
| day 2026-03-10..2026-03-20 | 2026-03-12 | `2026-3-15` | no | wrong layout |
| same | 2026-03-12 | `2026-03` | no | month text |
| same | 2026-03-12 | `` (empty) | no | the form sends `null`, not `""` |
| same | 2026-03-12 | `2026-03-15T00:00:00Z` | no | timestamp |
| same | 2026-03-12 | `2026-02-30` | no | no such day |
| same | `2026-3-12` | 2026-03-15 | no | bad start |
| day 2099-01-05..2099-01-20 | 2099-01-07 | 2099-01-10 | ok | future range inside a future period |
A row is `ok` exactly when the date rules hold for BOTH ends. Truth table 1 also includes a property assertion: for every row with `end` null, `tripPlaceRangeProblem(p, s, null, t)` equals `tripPlaceDateProblem(p, s, t)`.

**Truth table 2: `tripPlaceRangeLabel(start, end)`** (TR1AV-C2; exact string equality; `–` is U+2013):

| Start | End | Label |
|---|---|---|
| 2026-03-14 | 2026-03-18 | `14–18 Mar 2026` |
| 2026-03-28 | 2026-04-02 | `28 Mar – 2 Apr 2026` |
| 2026-12-30 | 2027-01-03 | `30 Dec 2026 – 3 Jan 2027` |
| 2026-03-14 | null | `14 Mar 2026` |
| 2026-03-14 | 2026-03-14 | `14 Mar 2026` |
| 2024-02-28 | 2024-02-29 | `28–29 Feb 2024` |
| 2026-03-09 | 2026-03-10 | `9–10 Mar 2026` |
| 2026-09-30 | 2026-10-01 | `30 Sep – 1 Oct 2026` |
| 2026-01-01 | 2026-12-31 | `1 Jan – 31 Dec 2026` |
| 2099-12-31 | 2100-01-01 | `31 Dec 2099 – 1 Jan 2100` |
| 2027-12-05 | 2027-12-09 | `5–9 Dec 2027` |
| 2026-10-10 | 2026-10-12 | `10–12 Oct 2026` |

Plus property assertions:
- No label contains a comma, a hyphen-minus `-`, the word "to", or a leading zero.
- Labels with end null equal `tripPlaceDateLabel(start)` for every day of 2024 and 2025.
- `tripPlaceDateLabel` outputs are byte-identical to the TR1u table (`14 Mar 2026`, `5 Dec 2027`, `29 Feb 2024`).
- `tripPlaceRangeLabel('2026-03-18','2026-03-14')` and non-day text throw `RangeError`.

**Block A (database)**
```
U=postgresql://localhost/b8_tr1av_throwaway
P="psql -d b8_tr1av_throwaway -v ON_ERROR_STOP=1 -Atq"
dropdb --if-exists b8_tr1av_throwaway; createdb b8_tr1av_throwaway
DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null
DATABASE_URL=$U npx node-pg-migrate down 1 -m migrations >/dev/null
$P -c "SELECT count(*) FROM information_schema.columns WHERE table_name='trip_places' AND column_name='visited_until'"
$P -c "INSERT INTO trips (name) VALUES ('ZQTR1AV')"
$P -c "INSERT INTO trip_places (trip_id,place_kind,place_code,visited_on) SELECT id,'country','FR','2001-05-04' FROM trips WHERE name='ZQTR1AV'"
$P -c "INSERT INTO trip_places (trip_id,place_kind,place_code) SELECT id,'country','DE' FROM trips WHERE name='ZQTR1AV'"
DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null
$P -c "SELECT count(*) || '|' || count(visited_on) || '|' || count(visited_until) FROM trip_places"
$P -c "SELECT data_type || '|' || is_nullable || '|' || coalesce(column_default,'none') FROM information_schema.columns WHERE table_name='trip_places' AND column_name='visited_until'"
ins(){ $P -c "INSERT INTO trip_places (trip_id,place_kind,place_code,visited_on,visited_until) SELECT id,$1 FROM trips WHERE name='ZQTR1AV'" >/dev/null 2>&1; echo -n "$? "; }
ins "'country','IT','2001-05-04','2001-05-08'"   # valid range
ins "'country','ES','2001-05-04','2001-05-04'"   # equal ends: refused
ins "'country','PT','2001-05-04','2001-05-03'"   # end before start: refused
ins "'country','NL',NULL,'2001-05-08'"           # end without start: refused
ins "'country','BE','2001-05-04','2101-01-01'"   # above the ceiling: refused
ins "'country','AT','2001-05-04','2100-12-31'"   # at the ceiling: valid
ins "'park','yose','2099-01-01','2099-01-05'"    # future range: valid here, the store's rule not the DB's
echo
$P -c "SELECT count(*) FROM trip_places WHERE visited_until IS NOT NULL"
DATABASE_URL=$U npx node-pg-migrate down 1 -m migrations >/dev/null
$P -c "SELECT count(*) FROM information_schema.columns WHERE table_name='trip_places' AND column_name='visited_until'"
$P -c "SELECT count(*) || '|' || count(visited_on) FROM trip_places"
DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null
$P -c "SELECT count(*) FROM information_schema.columns WHERE table_name='trip_places' AND column_name='visited_until'"
$P -c "SELECT count(*) FROM pg_constraint WHERE conname IN ('trip_places_visited_until_range','trip_places_visited_until_after','trip_places_visited_on_range')"
```
Expected output, one line each, in this order: `0`, `2|1|0`, `date|YES|none`, `0 1 1 1 1 0 0 `, `3`, `0`, `5|4`, `1`, `3`.

Meaning:
- The first Down removed the column.
- Both pre-existing rows survived the Up, the dated one keeping its date and neither getting an end.
- The column is a nullable date with no default.
- Valid ranges IT, AT and the 2099 park were stored. Equal, reversed, start-less and above-ceiling rows were refused.
- Three rows carry an end.
- The second Down removed the column but kept all 5 rows and their 4 starts.
- The third Up restored the column.
- All three constraints exist (the TR1u one kept).

A stub that adds no CHECKs prints `0 0 0 0 0 0 0 ` on line 4. A migration with no ordering CHECK prints `0 0 ...` for equal and reversed. A default-today column prints `2|1|2` on line 2. A missing Down fails at the first `down`.

## Existing tests that change (each edit reported in EVIDENCE.md; nothing else in an existing test changes)
- `packages/contracts/trips.test.ts`, `travelCities.test.ts`, `tripPlaceDates.test.ts`, `tripCityList.test.ts`: any assertion pinning the exact key set of a place or city (request or response) gains `visitedUntil`. Unknown-key refusal assertions still refuse an unknown key.
- `packages/contracts/travel.test.ts`: fixtures building `TravelMapItem` places still compile and give identical facts with no range.
- `apps/web/lib/domain/travelItems.test.ts`: `itemPlacesOf` and `itemCitiesOf` expectations gain `visitedUntil: null`; order assertions unchanged.
- `apps/web/lib/travel/travelPage.test.ts`, `inlineEdit.test.ts`, `placeDateUi.test.ts`: whole-body expectations gain `visitedUntil` per R8/R9 (`{}` for an untouched Edit stays `{}`; a Create with no date anywhere has no `visitedUntil` key).
- `tripItemFormMarkup.test.ts`, `cityListUi.test.ts`, `placeSearchUi.test.ts` and any SSR hash that covers the Add form markup: the form gains the "+ to" control, so re-pins are allowed ONLY where the region hashed contains the form's place-date chip. Each re-pin is listed with its reason. A re-pin of the item page's Places list markup for an item WITHOUT an end is NOT allowed (R7 byte-identity).
- `routeStops.test.ts`, `routeFlights.test.ts`, `routeMapUi.test.ts`: stop fixtures gain `visitedUntil: null` in expected objects only.
- `pinTips.test.ts` and `outlineTips.test.ts` change only if a fixture literal builds a label from a dated place; range cases are added as new cases.
- `apps/web/app/api/v1/trips/placeDates.test.ts` (TR1u, integration) stays green unedited. If it must change, the change is reported in EVIDENCE.md with the reason.

## Negative controls
| # | Rule | Input that must be rejected or excluded | Asserted by |
|---|---|---|---|
| 1 | Range rule, start and end (R4) | day period 2026-03-10..2026-03-20 with (03-09..03-12), (03-12..03-21) and (03-09..03-21); month period 2026-03 with an end 2026-04-01; year period 2026 with an end 2027-01-01; each on create AND patch: 400 | #4 (C1), #10 (I2) |
| 2 | Undated item accepts no end after today (R4) | undated with start 2001-05-04 and end 2099-01-05 (route); `today`-relative: end tomorrow refused, end today accepted (pure) | #4 (C1), #10 (I3) |
| 3 | End not before start (R4) | end earlier than start on create, patch, and against a STORED start with the end stated alone: 400 | #4 (C1), #10 (I4) |
| 4 | End needs a start (R2, R4) | text `visitedUntil` with `visitedOn: null`; text `visitedUntil` on a place with no stored start and no stated start: 400; the DB CHECK also refuses `(NULL, end)` | #10 (I4), #9 (Block A) |
| 5 | Shape (R4) | `2025-02-29`, `2026-02-30`, `2026-3-15`, `2026-03`, `2026`, timestamp, padded, `""`, a JSON number, a boolean for `visitedUntil` | #4 (C3), #10 (I5) |
| 6 | Equal ends store as a single day (R2) | stated end == start: stored `visited_until IS NULL`, response `visitedUntil: null`; the DB refuses an equal pair directly | #10 (I6), #9 |
| 7 | Absent keeps only while the start is unchanged (R2) | patch repeating a ranged place with NO `visitedUntil` and NO `visitedOn`: range kept; with `visitedOn` stated equal: kept; with `visitedOn` stated DIFFERENT and no end: end becomes NULL (never a stale end, never a CHECK violation 500); with `visitedOn: null`: both NULL | #10 (I7, I8) |
| 8 | `null` clears the end, not the start (R2) | `visitedUntil: null` with start stated or kept: single day, start untouched | #10 (I9) |
| 9 | Refused request writes nothing (R4) | create with one good range and one bad end leaves no trip; a patch restating a period AND stating an out-of-period end is 400 and leaves the OLD period and every old range, including ones the new period would have cleared | #10 (I10) |
| 10 | Period edit clears the WHOLE range (R5, D2) | stored range with start in the new period and end outside: after the patch BOTH columns NULL (a surviving start alone is a defect); start outside and end inside: both NULL; both inside: untouched including first and last day of month and year periods; rows, ids, names, parents, coordinates and members unchanged; another item's ranges untouched; cities and places both | #10 (I11) |
| 11 | Making an item undated (R5) | dated item with ranges before today, ending today, and ending after today made undated: the after-today one cleared whole, the others kept | #10 (I12) |
| 12 | Clearing only on a period patch (R5) | rename, note, budget, `memberIds`, `went`, `needsConfirm: false` or lists-only patches never clear a range or fail because of stored ranges; restating the identical period clears nothing | #10 (I13) |
| 13 | Combined period + lists (R5) | stated range inside the new period kept while an absent-key stored range outside it is cleared in the same patch | #10 (I14) |
| 14 | Lists independent (R2) | patch `places` with ranges leaves every city range; patch `cities` leaves every place range | #10 (I15) |
| 15 | Removed place loses its range (R2) | `places: []` then re-add with no keys: no start, no end come back | #10 (I16) |
| 16 | Text wire format, no JS Date (R1, Conventions) | stored range read back as a day earlier, or with `T00:00:00.000Z`, under `TZ=Pacific/Kiritimati` and `TZ=America/Adak` | #11 (I17) |
| 17 | Response order unchanged (R3) | places with ranges in reverse alphabetical order still come back in `compareTripItemPlaces` order | #4 (C6), #10 (I18) |
| 18 | Compact format (R6, D3) | `14 - 18 Mar 2026`, `14-18 Mar 2026` (hyphen-minus), `14 to 18 Mar 2026`, `14 Mar – 18 Mar 2026`, `28 Mar-2 Apr 2026`, `14–18 March 2026`, `Mar 14–18, 2026`, a comma, a zero-padded day, `28 Mar – 2 Apr` without the year | #4 (C2), #7 (U3) |
| 19 | Display uses the start only for order (R7) | a later-starting range with an earlier end sorting before an earlier-starting range; undated line between dated ones; two lines with the same start but different ends (old order kept) | #7 (U2) |
| 20 | Item with no range renders as before (R7) | any extra element, attribute, placeholder, or reorder on the Places list when no place has an end | #7 (U1, byte-identical to the T6 literal) |
| 21 | Route orders by start and keeps one stop (R7) | a range stop appearing twice, or split by a flight dated inside its range, or positioned by its end | #8 (`routeStops.test.ts`), #7 (U7) |
| 22 | Tooltip label is the range of the right place (R11) | a tip showing only the start of a ranged place; a tip taking the end from a different place than the earliest start; a tip with a range from an unrelated city; a malformed stored end throwing | #4 (C5), #7 (U8) |
| 23 | Chosen item and counts unchanged (R11, non-goal) | a later item with a longer range winning; counts or fill changed by any end; an Upcoming item whose range lies before `today` producing `visited` instead of `planned` | #4 (C5, C9) |
| 24 | Form sends ends correctly (R9) | a list body with an entry missing `visitedUntil`; an end-only change sending `{}`; an untouched Edit sending anything; a period-only edit sending a list; an end sent with a blank start | #7 (U4, U5) |
| 25 | Form blanks the whole range (R9) | period moved so only the end is out of range: BOTH fields blank and the body carries `visitedOn: null, visitedUntil: null`; the range returns when the period admits it again | #7 (U5) |
| 26 | "+ to" gating and bounds (R8, R9) | "+ to" offered with a blank start; end `min` not equal to the start; an undated item's end `max` not equal to `today`; fields under 16 px on a phone; `min-h-11` missing | #7 (U6) |
| 27 | Inline editor saves once, not on moving between fields (R8) | a blur of the start field onto the end field of the same line triggering a save; two saves for one edit; Esc saving | #7 (U9) |
| 28 | Apply panel counts entries, not ends (R10) | a range counted twice; a range whose only end falls outside not counted; a kept range counted | #7 (U10) |
| 29 | No other surface carries the field (R12) | `visited_until` or `visitedUntil` in fare watch, loyalty, chat tool, gift registry, route files, `newPlaces.ts`, flights files | #16, #17 |
| 30 | Money untouched (R14) | budget, planned lines, charges or links changed by any range save or auto-clear | #10 (I19) |
| 31 | One rule for refusing and clearing (R4, R5) | the store deciding keep-or-clear, or refusing, with its own comparison instead of `tripPlaceRangeProblem`; a `new Date(` or `Date.now(` in the store's date code | #10 (I20, source scan) |
| 32 | No wall clock in tests | `Date.now` or `new Date(` in the new tests | #20 |

## Evidence required
- Block A output verbatim with its commands.
- The T6 hash measured on the unchanged tree (with `git rev-parse HEAD`) and equal after the change.
- One sample `GET /api/v1/trips/<id>` body over fabricated data (a dated item with three places of three ranges of the three D3 shapes, one single-day place, one city with a range, one place without a date) validated by `TripDetailSchema`. One `GET /api/v1/travel/map` body from the same data validated by `TravelMapResponseSchema` with the facts' `label` in range form.
- A before/after pair for R5 over fabricated data: a month-period item with six rows (range fully inside; range with start inside and end outside; range with start outside and end inside; a range on the first and last day; a single day outside; a city range). Then the PATCH that moves the period, and the response showing the exact set cleared with BOTH columns NULL, and the rest unchanged. The same for making the item undated.
- The refusal messages of R4, verbatim, to show none echoes a place name or a date.
- The Route stop list for a fixture with a range and a flight dated inside it, showing one stop at the start date.
- A headless probe at 390 px and at desktop width on a fabricated database: the Add form and the /travel/[id] inline editor with "+ to" opened, the `min`/`max` attributes read from the DOM, the fields going blank as the period changes past an end, the Places list with the three label shapes and a long place name, a pin tip and an outline tip for a ranged place. It states `document.documentElement.scrollWidth <= 390` and the computed font size of the end field (16px at 390 px). One screenshot, shrunk with `sips -Z 900` before reading.
- The list of existing tests edited, each with its reason, and the list of hashes re-pinned.

## Failure modes to test
- **Stale end on a moved start.** A patch that changes the start and omits `visitedUntil` keeps the old end, giving end at or before start (a CHECK violation surfacing as a 500) or a range the user never asked for. R2 and I7/I8.
- **Wipe on re-save.** `replacePlaces` and `replaceCities` delete and re-insert; a store that writes only what the request said loses every end on any list resend. Also the reverse: the keep restoring an end after `visitedUntil: null`.
- **Half-clear.** The period step clearing only `visited_on` (leaving an orphan end, which the CHECK then refuses as a 500 rolling the whole edit back) or clearing only the out-of-range end and keeping the start. D2 says the whole range goes. Also clearing the start but forgetting places vs cities, or using two statements where a failure between them leaves one column set.
- **Over- and under-clearing.** A missing `WHERE trip_id`; clearing on a patch with no period key; clearing a range that sits exactly on a month or year boundary; judging only the start, so a range whose end is outside survives (most likely regression); judging only the end.
- **Equal ends.** Stored as equal (CHECK violation, 500), refused with a 400 the form cannot produce by ordinary use, or equal stored and shown as `14–14 Mar 2026`.
- **Only the end is judged against the request.** A patch stating only `visitedUntil` is judged against the request alone instead of the stored start; an end stated while the start is stated null accepted.
- **Validation order.** Ends checked against the old period because they are judged before the period UPDATE and the list writes.
- **Clock source.** A JavaScript clock for "not after today" on the end; the database day (`pgToday`) is the only source.
- **Month and year expansion on the end.** The last month's last days refused; year end taken as 1 January; leap day 2024-02-29 refused or 2025-02-29 accepted.
- **Off by one from a time zone.** node-pg returns a DATE as a JS `Date`; `visited_until` must be selected as text in EVERY select that builds a place or city: the detail and summary JSON (`tripsStore.ts`, two places), the replace writers, the city-list patch reply, the clear step, and the map items in `travelStore.ts`.
- **Format drift.** A hyphen-minus in place of the en dash; spaces around the dash in the same-month case; the year repeated in the same-year case; the month in the same-month case; using `toLocaleDateString`; the end shown when the start is blank; `tripPlaceDateLabel` changed for flights.
- **Ordering.** Sorting by end or by (start, end), which changes the old tie order; a range stop drawn at its end on the Route; a flight dated inside the range splitting the stop.
- **Tooltips.** The end taken from a different place than the one with the earliest start; the earliest start taken across ALL places rather than the supporting ones; a city's range leaking to an unrelated country; an `undefined` end throwing in `deriveTravelMap`.
- **Inline editor and form.** Blur of the start field saving before the user reaches the end field; Enter saving twice; the end field opening with the whole `min`/`max` of the item rather than start-based `min`; the end kept in state after the start is cleared and sent with a null start; "+ to" shown with a blank start; the end field under 16 px (iOS zoom); the range label overflowing at 390 px next to a long place name.
- **Apply panel.** The panel counting a ranged entry twice, or not at all when only the end is outside, or disagreeing with the server's clearing because it uses a different comparison.
- **Null as text.** The page printing `null`, `undefined`, `—`, a stray dash or "Date unknown" for an absent end.
- **Other surfaces.** Fare watch, flights, loyalty or the chat tool changing because a range was saved; a gift-masked response carrying the field; a route file edited.
- **Keep identity.** A typed place spelled `kyoto` against stored `Kyoto`, or Illinois against Israel (`IL`), losing or mis-assigning a stored end.
- **Old clients.** A client that sends `visitedOn` and no `visitedUntil` while a range is stored, taken as a request to keep the old end against a new start. Covered by R2's start-change rule.

## Scope guard (files allowed)
Create or edit:
- contract surface (contract-guardian, lease opened BEFORE dispatch): `migrations/1796000000000_trip_place_visited_until.sql`, `db/schema.sql`, `packages/contracts/trips.ts`, `packages/contracts/travelCities.ts`, `packages/contracts/travel.ts`, their existing tests named above, and the new `packages/contracts/tripPlaceRanges.test.ts`.
- `apps/web/lib/tripsStore.ts`, `apps/web/lib/travelStore.ts`, `apps/web/lib/domain/travelItems.ts` and its test.
- `apps/web/lib/travel/travelPage.ts`, `apps/web/lib/travel/inlineEdit.ts`, `apps/web/lib/travel/routeStops.ts`.
- `apps/web/components/TripItemForm.tsx`, `apps/web/components/TripItemHeader.tsx`, `apps/web/components/TripPlacesEdit.tsx`.
- new tests `apps/web/lib/travel/placeRangeUi.test.ts`, `apps/web/app/api/v1/trips/placeRanges.test.ts`; edits to the existing tests named in "Existing tests that change".

Not allowed: any route file, `apps/web/lib/domain/trips.ts`, `newPlaces.ts`, flights files, `giftSurfaceRegistry.ts`, `gifts-surface-check.mjs`, fare watch, loyalty, chat tool, `PlacesMapZoom.tsx`, `globals.css`, map geometry, `places.ts`, `placesCatalog.ts`, any `package.json`, lockfile, `.gitleaksignore`, `.claude/**`, `plan/**` other than this task's own folder.

## Named test cases
Contract, `packages/contracts/tripPlaceRanges.test.ts`:
- TR1AV-C1: table 1, plus the end-null equals `tripPlaceDateProblem` property.
- TR1AV-C2: table 2 and its properties.
- TR1AV-C3: shape refusals of Negative control 5 on all four request forms. `visitedUntil` accepted as day text, `null` or absent; an unknown key still refused.
- TR1AV-C4: same-body check. A create body whose end is outside its own period, or before its start, is refused with the issue path on `places` (or `cities`). A patch restating the whole period is judged on it. A patch with only `places` is NOT judged by the contract. A patch that restates the period with no list is never refused for ranges.
- TR1AV-C5: `deriveTravelMap` label rules (R11). Own range; earliest start among supporters; tie on start prefers the later end; typed place and city support the parent, an unrelated city does not; an undated place keeps the period label or null; an undated item with a ranged place gets the range; a malformed end is ignored.
- TR1AV-C6: response schemas. `visitedUntil` nullable on `TripItemPlaceSchema` and `TripCitySchema`; order rules unchanged.
- TR1AV-C7: `tripPlaceDateLabel` outputs unchanged (regression table).
- TR1AV-C8: the three owner examples as literal assertions, quoted from ITEM.md.
- TR1AV-C9: `deriveTravelMap` invariants. Facts, counts, `pinless`, order and chosen `itemId` are byte-identical to the no-end input for every fixture, and an Upcoming item with a past-dated range stays `planned`.

UI, `apps/web/lib/travel/placeRangeUi.test.ts`:
- TR1AV-U1: Places list markup, no ends, equals the T6 literal (covers single-day and no-date lines).
- TR1AV-U2: ordering by start (ties, undated, ranges vs single days).
- TR1AV-U3: span text in the three D3 shapes, single day and absence; the en dash code point.
- TR1AV-U4: `createItemBody` and `editItemBody` (R9), including end-only change, period-only change and the untouched `{}`.
- TR1AV-U5: form state. `formValueOf` carries ranges; a re-added place starts empty; period change blanks the whole range and it returns when the period admits it again.
- TR1AV-U6: form fields. "+ to" only with a start; `min`/`max` for day, month, year and undated; `text-base sm:text-sm`; accessible names.
- TR1AV-U7: Route. One stop at the start; flight inside the range does not split it; `dateLabel` is the range.
- TR1AV-U8: tooltip text through `travelPinTips` and `outlineTips` for range, single day, and an undated item with a ranged place.
- TR1AV-U9: inline editor. Focus moving start to end does not save; leaving both saves once; Esc saves nothing; emptying the end sends `visitedUntil: null`; emptying the start sends both null.
- TR1AV-U10: Apply panel count (range once; end-only-outside once; kept ranges zero) and the unchanged sentence.

Integration, `apps/web/app/api/v1/trips/placeRanges.test.ts` (scratch DB; each test seeds what it asserts):
- TR1AV-I1: create with a range on each place kind (country, state, park, territory, typed place, bundled-list city).
- TR1AV-I2: out-of-period ends refused (day, month, year; create and patch).
- TR1AV-I3: undated item (2001 accepted, 2099 refused).
- TR1AV-I4: end before start, and end with no start (including against a stored start).
- TR1AV-I5: shape refusals.
- TR1AV-I6: equal ends stored as NULL.
- TR1AV-I7: absent keeps while the start is unchanged.
- TR1AV-I8: start changed with end absent drops the end; `visitedOn: null` clears both.
- TR1AV-I9: `visitedUntil: null` clears the end only.
- TR1AV-I10: refusal atomicity.
- TR1AV-I11: period moved away clears whole ranges (all cases of control 10).
- TR1AV-I12: made undated.
- TR1AV-I13: non-period patches never clear.
- TR1AV-I14: combined patch.
- TR1AV-I15: lists independent.
- TR1AV-I16: removed place loses its range.
- TR1AV-I17: `TZ` independence and text wire format, in every reply shape (create, patch, GET detail, GET list, city-list patch, map).
- TR1AV-I18: response order.
- TR1AV-I19: money byte-identical.
- TR1AV-I20: source scan. The store's refuse and clear paths call `tripPlaceRangeProblem(`, read `pgToday(`, and contain no `new Date(` or `Date.now(`. The store's read SELECTs name `visited_until::text`.

## Open questions for the owner (recommended default each; defaults are what this spec states)
1. **Equal start and end:** stored as NULL (a single day), not refused. The DB CHECK stays strict (`>`), so equal never reaches a row. Alternative: a 400. Default chosen because picking the same day in the native date field is an ordinary slip.
2. **Start changed, end absent:** the end drops to NULL (R2). Alternative: keep the end if still valid. Rejected because an old client, which only knows single days, must never leave a stale end.
3. **Length of a range:** no cap beyond the item period (or today).
4. **Apply-panel wording (R10):** keep `N visit date(s) will be cleared`, a range counted once. Alternative: `N visit dates or ranges`.
5. **Tooltip tie-break:** earliest start; on a tie the place with the latest end.
6. **Brief item 5 says "New-place rules use the start date":** `newPlaces.ts` reads no place date, so nothing changes there (non-goal, control 29). Confirm that is the intent.
7. **Flights:** a flight date inside a range does not split the Route stop; the stop sits at the start. Flights take no range.
8. **Display on phone:** the range label may wrap onto a second line beside a long place name (R13) instead of forcing a horizontal scroll.

## Rollback
The Down drops both CHECKs and `visited_until`, which discards every range end. The starts (`visited_on`) and all rows survive. Before it, back up to a path outside the repository:
`\copy (SELECT trip_id, place_kind, place_code, place_name, parent_kind, visited_on, visited_until FROM trip_places WHERE visited_until IS NOT NULL) TO '<path outside the repository>/trip_place_ranges.csv' CSV HEADER`
(the migration header carries this command). Revert the application code first (`git revert` of the task commit returns the contracts, stores, form, page and tests together), so nothing reads or writes the column. Old clients never send `visitedUntil`, and the key is optional, so they keep working. Rolling the application back WITHOUT running the Down is safe: the old code ignores the column, and the old period-edit step only clears `visited_on`. In that one case, run the Down too, or the CHECK `trip_places_visited_until_after` would refuse the old clear (clearing a start while an end remains). Ranges cleared by R5 while live were never backed up and are not recoverable, which is the accepted behaviour.
