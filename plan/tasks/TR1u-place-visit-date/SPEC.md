# TR1u-place-visit-date — Optional visit date for each place on a travel item
**Roadmap item:** outside ROADMAP §5 (owner request 2026-12-30: "travel: add optional date for each visited place on a trip"). The item brief and owner decisions D1 to D3 are in `plan/tasks/TR1u-place-visit-date/ITEM.md` and are binding.
**Status:** DRAFT
**Author:** spec-writer

## Goal
A place on a travel item (a catalog country, US state, national park, territory, a typed place inside a country or state, or a city) may carry one optional exact day, `visitedOn` (ISO `YYYY-MM-DD`), stored in a new nullable column `trip_places.visited_on`. The date is written through the existing item create and patch requests, read back on every item response, and enforced server-side: when the item has a period the date must lie inside it (start day to end day inclusive; for a month or year period, from the first day of the first unit to the last day of the last unit), and when the item is undated the date must not be after the database's current day. When a later edit of the period (or making the item undated) leaves a stored date outside what is allowed, the edit succeeds and that date is cleared in the same transaction; a date the request itself states and that is outside the resulting period is refused. The travel item form shows a date field per place and per city; the item page's Places list shows the date beside each place and orders dated places first by date; the map tooltips (pin tips and outline tips, which read the travel map facts' `label`) say `Visited 14 Mar 2026` or `Planned 14 Mar 2099` with the place's own date instead of the item's period label whenever the place has one. A place with no date behaves exactly as before this task, byte for byte. Visited and planned counting, the map fill, pins, which item a fact comes from, fare watch, the chat agent tool and every money figure are unchanged.

## A0a. Owner answers, 2026-12-30 (binding; they override the first draft)
- **Q1, period edits clear:** when a period edit, or making the item undated, leaves stored place or city dates outside the new range (or in the future on an undated item), the edit SUCCEEDS and those dates are set to NULL in the same transaction; dates still in range are kept. Requested dates outside the requested period are still refused with 400.
- **Q6, date format:** day-first, `14 Mar 2026` (no leading zero on the day: `5 Dec 2027`), for the place date on the item page and in tooltips. Existing period labels (`periodLabel`, `dayLabel`) are NOT changed anywhere; a new formatter is added (`tripPlaceDateLabel`).
- **Q9:** one merged list on the item page (R7). **Q7:** earliest date among the supporting places (R8).
- **Q2, Q3, Q4, Q5, Q8, Q10, Q11, Q12:** the spec-writer's defaults stand. Q3 means: the database-day boundary (today accepted, tomorrow refused) is proven by the pure function with a literal `today` and by a source scan that the store reads `pgToday`, not by an integration test (it would need the wall clock).

## Non-goals
- A date for a member, a time of day, a date range per place, or a precision other than exact day (owner D1). No month-only or year-only place date.
- Any change to the item's own period model, its precision, the Upcoming / Past / Ongoing rule, `went`, `needsConfirm`, or the item's `periodLabel`. Any change to `dayLabel`, `periodLabel` or any other existing date formatter (the new place-date format is a new function).
- Any change to which item a map fact comes from (`itemBefore`: earliest period start, undated last, then lowest id), to `counts`, to the fill ramp, to pin glyphs, to `pinless`, or to what counts as visited. A place date NEVER makes an Upcoming item's place "visited" and never moves a place to another item.
- Any date-based rule beyond the two in R4 and the clearing in R5: no "first visit" year, no ordering of items by place dates, no check between places of one item, no check against the member.
- A notice, flag or counter in any response saying that dates were cleared (the response simply shows the dates gone), and any warning dialog before a period edit.
- Fare watch (`fareWatch.ts`, `fareWatchStore.ts`, search windows, destinations), the chat agent tool, loyalty, trip money (budget, lines, charges, suggestions), the roll-up, the Year / Upcoming / Past / All / Ongoing switch, the `/travel` list rows, the map's geometry and `PlacesMapZoom.tsx`.
- A new route. The date travels in the existing `POST /api/v1/trips` and `PATCH /api/v1/trips/[id]` bodies only. No change to `giftSurfaceRegistry.ts` or `gifts-surface-check.mjs`.
- A database trigger or a CHECK that compares `visited_on` with the item's period or with `CURRENT_DATE` (the schema's own rule: no CHECK reads the clock). The clearing is the store's, not a trigger's. The DB gets a range CHECK only.
- Editing a committed migration, touching `db/schema.sql` outside the mirror of the new column and its CHECK, any new npm dependency, any change to `globals.css`.
- Owner trip names or real places in tracked files or tests: fixtures use generic names (`Zqtown`, `Zqville`) and catalog places only.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/1795400000000_trip_place_visited_on.sql` | `trip_places.visited_on DATE NULL`, no default, one range CHECK; Down drops the column | widening (Up; every row and request valid before is valid after, existing rows read NULL); Down is lossy and carries a `\copy` backup in its header |
| `db/schema.sql` | mirror of the column, the CHECK and the explanatory comment on `trip_places` | additive |
| `packages/contracts/trips.ts` | `visitedOn` on the place request (optional, nullable) and on the place response (nullable); new pure `tripPlaceDateProblem` and `tripPlaceDateLabel`; request-schema check of requested dates against the period stated in the same body; header comment | additive |
| `packages/contracts/travelCities.ts` | `visitedOn` on both city request forms (optional, nullable) and on the city response (nullable) | additive |
| `packages/contracts/travel.ts` | `TravelMapItem` places and cities may carry `visitedOn`; `deriveTravelMap` builds `label` per R8; `TravelMapFactSchema` and `TravelMapCityFactSchema` unchanged (`label` is already a nullable string) | additive |
Details are in CONTRACT.md. No required key is added to any request.

## The rules (numbered; acceptance commands reference these ids)
R1. **Storage.** `trip_places.visited_on` is a `DATE`, nullable, no default. NULL means "no date given", never "today" and never a sentinel. It may be set on any `place_kind` (country, state, park, city, territory, and a typed place, which is a country or state row with a `place_name`). A CHECK admits only 1900-01-01 to 2100-12-31 (the years a trip period admits). Every row that exists before the migration reads NULL afterwards. The value is always read and written as `YYYY-MM-DD` text (never through a JavaScript `Date`), so no time zone can move it a day.
R2. **Write semantics (three states, as `budget`).** In a `places` entry and in a `cities` entry (both the `{ listKey }` and the typed form), `visitedOn` is: absent = KEEP the date the same place already has on this item (same identity: kind, code, lower-cased typed name for a place; the contract's city identity for a city), and no date if the place is new on the item; `null` = no date (clears a stored one); a text = set it. The lists are still replaced wholesale (a place left out of a `places` list is removed, with its date), `places` and `cities` are still replaced independently, and an omitted `places` or `cities` key leaves that whole list, dates included, unchanged (subject to R5). The keep applies to a stored city whether or not it is resolved. A request that repeats a stored place without `visitedOn` must not erase its date (subject to R5).
R3. **Read.** Every item response that carries `places` or `cities` (create, patch, `GET /trips/[id]`, `GET /trips`) carries `visitedOn` on every entry: the `YYYY-MM-DD` text or `null`. The order of `places` (`compareTripItemPlaces`) and of `cities` (`compareTripCities`) is unchanged: the response never sorts by date. The map answer (`GET /api/v1/travel/map`) gains no new key.
R4. **The range rule (owner D2) for dates the request states.** A date is acceptable only when it is a real calendar day of the form `YYYY-MM-DD` in years 1900 to 2100 AND, judged on the item as the request would leave it:
 (a) the item has a period: `periodStart <= date <= periodEnd`, where `periodStart` is the first day of the start unit and `periodEnd` the last day of the end unit (day: the day itself; month: the 1st and the last day of that month, leap years honoured; year: 1 January and 31 December). The item being Upcoming, Past, `went` or pending "Did you go?" changes nothing here: a date in the future is acceptable when the period is.
 (b) the item is undated: `date <=` the database's current day (`CURRENT_DATE`, as `pgToday` reads it, never a JavaScript clock). Today itself is acceptable, tomorrow is not.
 A text `visitedOn` in the request that is not acceptable is refused: `400 INVALID_INPUT`, nothing written (create leaves no trip behind; patch leaves every column, place, city, member and date as it was, and clears nothing), and the message names the field (`places` or `cities`) without echoing a place name or the date. This is the one rule used for both refusing and clearing (R5): a date is kept exactly when `tripPlaceDateProblem` returns `null` for it.
R5. **Editing the period clears stale dates (owner Q1).** A patch that carries any of `precision`, `start`, `end` (so it restates the period, changes it, or clears it to undated) is followed, inside the same transaction and after the period, the places and the cities have been written, by this step: every place and city row of THIS item whose `visited_on` is not acceptable under R4 for the resulting item is set to NULL; every acceptable date is left exactly as it is. Consequences, all asserted: the patch returns 200 and the new period is saved; the rows themselves, their ids' count, names, parents, coordinates and members are unchanged; only the `visitedOn` of rows that failed the test changes, in places AND cities, whether or not the request carried those lists; a date that is still in range is never touched; other items are never touched; a patch that restates the identical period clears nothing; a month or year period keeps the dates on its first and last day; making a dated item undated clears the dates after today and keeps the ones on or before today. Dates the request itself states in `places` / `cities` text are judged by R4 BEFORE anything is stored: one outside the resulting period makes the whole request 400 and the clearing never runs. A request that states a date inside the new period and leaves other stored dates outside it (absent key, or lists omitted) keeps the stated date and clears the others. A patch with no period key (a rename, a note, a budget, `memberIds`, `went`, `needsConfirm`, or only `places` / `cities`) never runs the clearing step and never fails because of stored dates; its stated dates are still judged by R4 against the stored period.
R6. **Form.** Each place chip and each city chip in the travel item form (Add and Edit) has a date field: `<input type="date">` with the attribute `data-place-date`, an accessible name that contains the place's label, `text-base sm:text-sm` (16 px on a phone), and `min-h-11` on a phone. Its `min` and `max` follow the form's current period: for a dated item `min` is the first day and `max` the last day of the period as typed (a month or year unit expanded to its first and last day; blank while the start is still blank); for an undated item there is no `min` and `max` is the form's `today` prop (the database day). Clearing the field removes the date (sends `null`). It works for catalog places, typed places and cities. A new place starts with an empty field. WHEN THE USER CHANGES A PERIOD FIELD (precision, start, end, or switches to No date), the form blanks, visibly and at once, every place and city date that is no longer acceptable under R4 for the typed period (the same rule, so what the user sees is what will be sent; the user may type a new one). This keeps an Edit that moves the period and also changes a place from sending a stored date the server would refuse. The request builders follow R2: whenever the `places` list is sent, EVERY entry carries `visitedOn` (text or `null`); whenever `cities` is sent, EVERY entry does; a changed date alone (nothing else on the item changed) counts as a change and sends the list; an Edit with no change at all still sends `{}`; an Edit that only moves the period sends no list (the server clears per R5). Create sends `visitedOn` only on a place that has one. The form shows the server's refusal message from R4 and stores nothing.
R7. **Item page.** In the Places list of `/travel/[id]` (`data-item-places`), a place or city with a date shows it in a span `data-item-place-date` beside its label in the format `14 Mar 2026` (produced by `tripPlaceDateLabel`); a place without a date has no such span and no placeholder (not "—", not "Date unknown"). Order: places and cities with a date first, ascending by date; then places and cities without one. Within equal dates and among the undated, the existing order is kept (places in `compareTripItemPlaces` order, then cities in `compareTripCities` order, a place before a city on the same date). One list, as today. An item with no date on any place renders the same markup as before this task, byte for byte. At 390 px nothing scrolls sideways and the date does not overlap the label.
R8. **Tooltips.** A map fact's `label` is built by `deriveTravelMap`. Selection of the item behind a fact is unchanged. For the chosen item, collect the places that support the fact (the place itself, a typed place whose parent it is, and each city whose parent it is). If at least one of them has a date, `label` is the EARLIEST of those dates, formatted by `tripPlaceDateLabel` (`14 Mar 2026`); otherwise `label` is exactly what it was (the item's period label, or `null` for an undated item). A city fact's `label` is its own date when it has one, else as before. So a tip reads `Visited 14 Mar 2026` or `Planned 14 Mar 2099`; an undated item whose place has a date now reads `Visited <date>` (before: just `Visited`). Pin tips (`travelPinTips`) and outline tips (`outlineTips`) need no rule of their own: they print the fact's `label` through `factDetail`; the existing links to `/travel/<itemId>` are unchanged.
R9. **Untouched surfaces and masking.** Place dates are household data, identical for both users, like places and period. No gift-masked or money surface reads or returns `visited_on`: `fareWatch.ts`, `fareWatchStore.ts`, the loyalty files and the chat tool files contain no `visited_on` or `visitedOn`; `travelStore.ts` still names no ledger table; no route file is added or edited.
R10. **Privacy and money.** No money figure in any tracked file or commit message. No amount, budget or transaction is read or written by any new code path; an item's budget, planned lines and charges are byte-identical across a save that sets, changes, clears or auto-clears place dates (asserted).

## Conventions this task must honor
- **Sign:** no money. No amount or sign is read, written or shown.
- **Rounding:** none. Dates are exact days, compared as `YYYY-MM-DD` text (fixed width, so text order is chronological; the contract's `tripUnitProblem('day', ...)` decides that a day exists in its month: 2024-02-29 is real, 2025-02-29 is not). A month or year period is expanded to its first and last day before the comparison, once.
- **Landscape and exclusions:** not applicable; no transaction, `hidden` or `exclude_from_budget` flag is read.
- **Null semantics:** `visitedOn: null` means "no date given", rendered as nothing. Never `""`, never `0`, never the item's period or today substituted into the stored column. An absent `visitedOn` in a request means keep (R2), `null` means clear; the two must be distinguishable in the contract and in the store. A cleared date (R5) is NULL, indistinguishable from never set.
- **Time:** "today" is the database's `CURRENT_DATE` (`pgToday`), the same day `tripIsPast` is judged on. Pure functions take `today` as a parameter; tests use literal days far from any clock (2001 for the past, 2099 and 2100 for the future) and a literal `today` such as `2030-06-15`. No `Date.now()` and no `new Date()` in the new date check or in any test.
- **Wire format:** `YYYY-MM-DD` text both ways. The SQL reads the column as `visited_on::text` (or a JSON build that yields the same text). A node-pg `Date` object must never reach a response. The DISPLAY format `14 Mar 2026` is produced only by `tripPlaceDateLabel`, from the text, by string mapping, never through `Date` or `Intl`.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Postgres on localhost with `psql`, `createdb`, `dropdb` on PATH | **yes** | existing local Postgres | `psql -d postgres -Atc "select 1"` prints `1` | filled at G0 |
| T2 | node-pg-migrate runs on a throwaway DB on the tree before the task | **yes** | `npx node-pg-migrate` (devDependency) | `createdb b8_tr1u_probe && DATABASE_URL=postgresql://localhost/b8_tr1u_probe npx node-pg-migrate up -m migrations >/dev/null; echo "exit=$?"; dropdb b8_tr1u_probe` prints `exit=0` | filled at G0 |
| T3 | Integration guard accepts `b8_tr1u_throwaway` | **yes** | existing `apps/web/lib/testDbGuard.setup.ts` and `apps/web/vitest.integration.config.mts` | `dropdb --if-exists b8_tr1u_throwaway; createdb b8_tr1u_throwaway && DATABASE_URL=postgresql://localhost/b8_tr1u_throwaway npx node-pg-migrate up -m migrations >/dev/null && (cd apps/web && DATABASE_URL=postgresql://localhost/b8_tr1u_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/trips/travelCities.test.ts); echo "exit=$?"` prints `exit=0` | filled at G0 |
| T4 | The new column does not exist yet and no TR1u test file exists | **yes** (created by this task) | n/a | `grep -rc "visited_on" db/schema.sql migrations/1795300000000_retirement_ssa_benefits.sql \| grep -vc ":0"` prints `0`; and `ls packages/contracts/tripPlaceDates.test.ts apps/web/lib/travel/placeDateUi.test.ts apps/web/app/api/v1/trips/placeDates.test.ts 2>&1 \| grep -c "No such file"` prints `3` | filled at G0 |
| T5 | The last migration is `1795300000000_retirement_ssa_benefits` so `1795400000000` is free and highest | **yes** | existing file | `ls migrations \| tail -1` prints `1795300000000_retirement_ssa_benefits.sql` | filled at G0 |
| T6 | HEAD baseline of the item page markup for an item with no place date (R7 byte-identity) | **yes** | the implementer renders the fixture of TR1U-U1 on the unchanged tree FIRST, pastes its SHA-256 into `EVIDENCE.md` with `git rev-parse HEAD`, and the test pins it | the test `TR1U-U1` fails only on the literal until pinned; the pinned value equals the value measured before any edit | filled by the implementer before any other edit |
| T7 | Network access | **NO** | no command may need it (no geocoder call: cities in tests are bundled-list keys or stored rows) | n/a | n/a |

## Acceptance commands
Bash, from the repo root `/Users/andreianpilogov/Documents/b8/app`. Set once: `U=postgresql://localhost/b8_tr1u_throwaway`. Files marked (new) are created by this task; a missing file makes vitest exit non-zero, which is intended. Test ids are `TR1U-<kind><n>`. Minimum counts are read from the vitest summary line `Tests  <n> passed`.

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` | `exit=0` |
| 2 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l)` | `0` |
| 3 | `npm run lint; echo "exit=$?"` | `exit=0` |
| 4 | `(cd apps/web && npx vitest run ../../packages/contracts/tripPlaceDates.test.ts); echo "exit=$?"` | `exit=0`; TR1U-C1 to TR1U-C8 pass (new, at least 45 tests); includes the truth tables below, each row a separate assertion |
| 5 | `(cd apps/web && npx vitest run ../../packages/contracts/trips.test.ts ../../packages/contracts/travel.test.ts ../../packages/contracts/travelCities.test.ts ../../packages/contracts/places.test.ts); echo "exit=$?"` | `exit=0`; edits to existing assertions limited to those named under "Existing tests that change" |
| 6 | `grep -c "TR1U-C" packages/contracts/tripPlaceDates.test.ts` | at least `8` |
| 7 | `(cd apps/web && npx vitest run lib/travel/placeDateUi.test.ts); echo "exit=$?"` | `exit=0`; TR1U-U1 to TR1U-U9 pass (new, at least 22 tests) |
| 8 | `(cd apps/web && npx vitest run lib/travel/travelPage.test.ts lib/travel/travelPageUi.test.ts lib/places/pinTips.test.ts lib/places/outlineTips.test.ts lib/domain/travelItems.test.ts); echo "exit=$?"` | `exit=0`; edits to existing tests limited to those named under "Existing tests that change" |
| 9 | Block A (database, up / down / up, backfill NULL, range CHECK) | prints exactly the expected lines |
| 10 | `dropdb --if-exists b8_tr1u_throwaway; createdb b8_tr1u_throwaway && DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/placeDates.test.ts); echo "exit=$?"` | `exit=0`; TR1U-I1 to TR1U-I19 pass (new, at least 34 tests) |
| 11 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts); echo "exit=$?"` | `exit=0`, no failed file. Known pre-existing, recorded as such and nothing else: the `travelYear.test.ts` failures (H-PL4-a) |
| 12 | `(cd apps/web && npx vitest run); echo "exit=$?"` | `exit=0`, no failed file; record the exact `Test Files` and `Tests` counts against the GATES.md baseline plus the new files. Known pre-existing: `yearEndMoves.test.ts` fails on the 1st of a month; `loyaltyRedemptions.test.ts` can trip on a log timestamp containing `22.22`; source-scan tests may time out under load and pass on retry |
| 13 | `git status --porcelain -- migrations \| grep -c "1795400000000_trip_place_visited_on.sql"; git status --porcelain -- migrations \| wc -l; git diff --quiet HEAD -- $(git ls-files migrations); echo "exit=$?"` | `1`, then `1` (exactly one new migration and nothing else under `migrations/`), then `exit=0` (no committed migration edited) |
| 14 | `grep -c "visited_on" db/schema.sql; grep -c "trip_places_visited_on_range" db/schema.sql migrations/1795400000000_trip_place_visited_on.sql` | at least `2`; then each file at least `1` |
| 15 | `grep -rln "visited_on\|visitedOn" apps/web/lib/fareWatch.ts apps/web/lib/fareWatchStore.ts apps/web/lib/loyalty* apps/web/lib/agent* apps/web/lib/chat* 2>/dev/null \| wc -l` | `0` |
| 16 | `git diff --quiet HEAD -- apps/web/lib/giftSurfaceRegistry.ts apps/web/scripts/gifts-surface-check.mjs apps/web/app/globals.css apps/web/components/PlacesMapZoom.tsx packages/contracts/places.ts packages/contracts/placesCatalog.ts packages/contracts/placePlans.ts; echo "exit=$?"; git status --porcelain -- apps/web/app/api \| grep -E "route\.ts" \| wc -l` | `exit=0`, then `0` (no route file added or edited; if the implementer finds one is needed, they report an amendment instead of editing silently) |
| 17 | `grep -cE "ledger\|transactions\|budget_categories" apps/web/lib/travelStore.ts` | the same number as at HEAD (record it at G0; the column adds no ledger name) |
| 18 | `git diff --stat HEAD -- package.json apps/web/package.json packages/contracts/package.json package-lock.json \| wc -l` | `0` |
| 19 | `git status --porcelain \| grep -v "^??" \| awk '{print $2}' \| grep -E "\.(ts\|tsx\|sql\|md\|mjs)$" \| xargs grep -nE "[$][0-9]" \| wc -l` | `0` (no money-looking figure in any tracked file) |
| 20 | `grep -rn "Date.now\|new Date(" packages/contracts/tripPlaceDates.test.ts apps/web/lib/travel/placeDateUi.test.ts apps/web/app/api/v1/trips/placeDates.test.ts \| wc -l` | `0` |
| 21 | `npm run build; echo "exit=$?"` | `exit=0` |
| 22 | `git diff --quiet HEAD -- apps/web/lib/domain/trips.ts; echo "exit=$?"` | `exit=0` (`dayLabel`, `periodLabel` and every existing label are byte-identical; the new format lives elsewhere) |

**Truth table 1: `tripPlaceDateProblem(period, date, today)`** (contract test TR1U-C1; each row a separate assertion; `today` = `2030-06-15`; `ok` = returns `null`, `no` = returns a non-empty string). A row may not be dropped or weakened. The same function decides refusing (R4) and clearing (R5): a date is kept exactly when it returns `null`.
| Period | Date | Result | Why |
|---|---|---|---|
| day 2026-03-10 to 2026-03-14 | 2026-03-10 | ok | first day |
| same | 2026-03-14 | ok | last day |
| same | 2026-03-09 | no | one day before |
| same | 2026-03-15 | no | one day after |
| same | 2026-03-12 | ok | inside |
| day 2026-03-10 to 2026-03-10 | 2026-03-10 | ok | one-day period |
| month 2026-03 to 2026-05 | 2026-03-01 | ok | first day of first month |
| same | 2026-05-31 | ok | last day of last month |
| same | 2026-02-28 | no | before |
| same | 2026-06-01 | no | after |
| month 2024-02 to 2024-02 | 2024-02-29 | ok | leap day |
| month 2025-02 to 2025-02 | 2025-02-28 | ok | last day of a non-leap February |
| year 2026 to 2027 | 2026-01-01 | ok | |
| same | 2027-12-31 | ok | |
| same | 2025-12-31 | no | |
| same | 2028-01-01 | no | |
| day 2099-01-05 to 2099-01-09 (Upcoming) | 2099-01-07 | ok | future inside a future period |
| null (undated) | 2030-06-15 | ok | today itself |
| null | 2030-06-14 | ok | yesterday |
| null | 2001-02-28 | ok | far past |
| null | 2030-06-16 | no | tomorrow |
| null | 2099-01-01 | no | far future |
| null | 1900-01-01 | ok | floor |
| null | 1899-12-31 | no | below the floor |
| day 2026-03-10 to 2026-03-14 | 2026-02-30 | no | no such day |
| null | 2025-02-29 | no | not a leap year |
| null | 2024-02-29 | ok | leap day |
| day 2026-03-10 to 2026-03-14 | 2026-3-12 | no | wrong layout |
| same | 2026-03 | no | month text, not a day |
| same | 2026 | no | year text, not a day |
| same | 2026-03-12T00:00:00Z | no | timestamp |
| same | ` 2026-03-12` | no | leading space |
| same | `` (empty) | no | the form sends `null`, not `""` |
| null | 2101-01-01 | no | above the ceiling (also future) |

**Truth table 2: `tripPlaceDateLabel(day)`** (contract test TR1U-C7; each row a separate assertion; exact string equality). Month words are the English three-letter forms Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec; the day has no leading zero; one space between parts; no comma.
| Day | Label |
|---|---|
| 2026-03-14 | `14 Mar 2026` |
| 2027-12-05 | `5 Dec 2027` |
| 2024-02-29 | `29 Feb 2024` |
| 1900-01-01 | `1 Jan 1900` |
| 2100-12-31 | `31 Dec 2100` |
| 2026-09-09 | `9 Sep 2026` |
| 2026-10-10 | `10 Oct 2026` |
Plus: for every day of 2024 and 2025 the label's month word equals the three-letter month of its `MM` and its day number equals `Number(DD)`; and the label never contains a comma, never equals `Mar 14, 2026`-style text, and never starts with `0`.

**Block A (database)**
```
U=postgresql://localhost/b8_tr1u_throwaway
P="psql -d b8_tr1u_throwaway -v ON_ERROR_STOP=1 -Atq"
dropdb --if-exists b8_tr1u_throwaway; createdb b8_tr1u_throwaway
DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null
DATABASE_URL=$U npx node-pg-migrate down 1 -m migrations >/dev/null
$P -c "SELECT count(*) FROM information_schema.columns WHERE table_name='trip_places' AND column_name='visited_on'"
$P -c "INSERT INTO trips (name) VALUES ('ZQTR1U')"
$P -c "INSERT INTO trip_places (trip_id,place_kind,place_code) SELECT id,'country','FR' FROM trips WHERE name='ZQTR1U'"
DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null
$P -c "SELECT count(*) || '|' || count(visited_on) FROM trip_places"
$P -c "SELECT data_type || '|' || is_nullable || '|' || coalesce(column_default,'none') FROM information_schema.columns WHERE table_name='trip_places' AND column_name='visited_on'"
ins(){ $P -c "INSERT INTO trip_places (trip_id,place_kind,place_code,visited_on) SELECT id,$1 FROM trips WHERE name='ZQTR1U'" >/dev/null 2>&1; echo -n "$? "; }
ins "'country','DE','2001-05-04'"      # valid
ins "'country','IT','1899-12-31'"      # below the floor
ins "'country','ES','2101-01-01'"      # above the ceiling
ins "'park','yose','2099-01-01'"       # a future date is the store's rule, not the database's: valid here
echo
$P -c "SELECT count(*) FROM trip_places WHERE visited_on IS NOT NULL"
DATABASE_URL=$U npx node-pg-migrate down 1 -m migrations >/dev/null
$P -c "SELECT count(*) FROM information_schema.columns WHERE table_name='trip_places' AND column_name='visited_on'"
$P -c "SELECT count(*) FROM trip_places"
DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null
$P -c "SELECT count(*) FROM information_schema.columns WHERE table_name='trip_places' AND column_name='visited_on'"
```
Expected output, one line each, in this order: `0`, `1|0`, `date|YES|none`, `0 1 1 0 `, `2`, `0`, `3`, `1`. Meaning: the first Down removed the column; the pre-existing row survived the Up and reads NULL (never a default); the column is a nullable date with no default; the valid row and the 2099 park row were accepted and the two out-of-range rows refused; two rows carry a date; the second Down removed the column again; the Down lost dates but kept all three rows; the third Up restored the column. A stub that adds no CHECK prints `0 0 0 0 ` on the fourth line; one that defaults to today prints `1|1` on the second; one whose Down is missing fails at the first `down`.

## Existing tests that change (each edit reported in EVIDENCE.md; nothing else in an existing test changes)
- `packages/contracts/trips.test.ts`, `travelCities.test.ts`: any assertion that pins the exact key set of a place or city (request or response) gains `visitedOn`; strict-object refusal assertions for an unknown key still refuse an unknown key (only `visitedOn` is newly known).
- `packages/contracts/travel.test.ts`: fixtures that build `TravelMapItem` places still compile and give identical facts when no place has a date (assert equality with the previous literal outputs, unchanged).
- `apps/web/lib/domain/travelItems.test.ts`: `itemPlacesOf` / `itemCitiesOf` expectations gain `visitedOn: null`; the order assertions are unchanged.
- `apps/web/lib/travel/travelPage.test.ts`, `travelPageUi.test.ts`: `editItemBody` / `createItemBody` / `formValueOf` expectations that compare whole bodies gain `visitedOn` per R6 (an Edit with no change still equals `{}`; a Create with no date anywhere still has no `visitedOn` key); the item-page markup assertions for an item with no dates are unchanged (R7).
- Nothing in `pinTips.test.ts` or `outlineTips.test.ts` changes unless a fixture literal builds a fact label from a dated place; a new case is added instead.

## Negative controls
| # | Rule | Input that must be rejected or excluded | Asserted by |
|---|---|---|---|
| 1 | A stated date inside a dated item's period (R4a) | day period 2026-03-10 to 2026-03-14 with place date 2026-03-09 and with 2026-03-15; month period 2026-03 with 2026-04-01; year period 2026 with 2027-01-01, each sent on create AND on patch: 400 | #4 (C1 table), #10 (I2) |
| 2 | Undated item accepts no stated date in the future (R4b) | undated item with place date 2099-01-01 (route); `today`-relative: tomorrow refused, today accepted (pure) | #4 (C1), #10 (I3) |
| 3 | A real calendar day in `YYYY-MM-DD` only (R4) | `2025-02-29`, `2026-02-30`, `2026-3-12`, `2026-03`, `2026`, a timestamp, a padded string, `""`, a JSON number, a boolean | #4 (C2), #10 (I4) |
| 4 | Years 1900 to 2100 (R1, R4) | `1899-12-31`, `2101-01-01` refused by contract AND by the database CHECK | #4 (C1), #9 (Block A), #10 (I4) |
| 5 | A refused request writes nothing and clears nothing (R4, R5) | create with one good place and one out-of-range place leaves no trip row; a patch that restates a period AND states a place date outside it is 400 and leaves the OLD period, every old date (including stored dates that the new period would have cleared) and every row | #10 (I5, I13) |
| 6 | Absent means keep, null means clear (R2) | patch `places` repeating a dated stored place WITHOUT `visitedOn` (no period key) must leave the date; the same with `visitedOn: null` must clear it; a place not stored before and sent without the key has no date | #10 (I6, I7) |
| 7 | Replacing one list never touches the other (R2) | patch `places` with new dates leaves every city date; patch `cities` leaves every place date; patch with neither leaves both | #10 (I8) |
| 8 | A place left out of the list takes its date with it (R2) | patch `places: []` then re-add the same place with no key: no date comes back | #10 (I9) |
| 9 | Stale dates are cleared, never refused, and nothing in range is touched (R5) | period moved away from stored dates (places and cities, lists omitted): 200, new period saved, out-of-range dates NULL, in-range dates (including first and last day of a month and year period) identical, row count and every other column identical, another item's dates identical | #10 (I10) |
| 10 | Making an item undated clears only the future (R5) | dated item with stored dates before, on and after today made undated (`precision`, `start`, `end` all `null`): 200; after-today dates NULL, on-or-before-today kept | #10 (I11) |
| 11 | Combined edit keeps stated in-range dates (R5) | patch restating the period and the lists with text dates inside the new period: all kept; the same patch with one stated date outside the new period: 400 and nothing changes (negative control 5) | #10 (I12, I13) |
| 12 | A stated in-range date survives while an absent-key stored date is cleared in the same patch (R5) | one patch: new period, `places` list with place A stated inside it and place B without the key whose stored date is outside | #10 (I14) |
| 13 | Clearing runs only on a period patch (R5) | a rename, note, budget, `memberIds`, `went`, `needsConfirm: false` or a lists-only patch never clears a date or fails because of stored dates; a patch restating the identical period clears nothing | #10 (I15) |
| 14 | Dates are never read through a JS `Date` (R1, Conventions) | a stored 2026-03-12 read back as `2026-03-11` or `2026-03-12T00:00:00.000Z`; the response parses under `TripDetailSchema` with `visitedOn` a `YYYY-MM-DD` string in a server running with `TZ` set to a zone far from UTC | #10 (I16, run with `TZ=Pacific/Kiritimati` and `TZ=America/Adak`) |
| 15 | Response order is not changed by dates (R3) | places with dates in reverse alphabetical order still come back in `compareTripItemPlaces` order | #4 (C5), #10 (I17) |
| 16 | The item page lists dated places first, ascending, undated after in the old order (R7) | a fixture where a later-sorting place has the earlier date, an undated place between two dated ones, two places on one date, a city dated before a place | #7 (U2, U3) |
| 17 | An item with no dates renders as before (R7) | any extra element, attribute, placeholder ("—", "Date unknown") or reorder in the list when no place has a date | #7 (U1, byte-identical to the T6 literal) |
| 18 | The place date has the owner's format and no other label changed (A0a Q6, R7, R8) | `Mar 14, 2026`, `14 March 2026`, `14/03/2026`, `2026-03-14`, `05 Dec 2027`, or a comma, in a page span or a tooltip; any diff in `dayLabel` / `periodLabel` | #4 (C7), #7 (U3, U7), #22 |
| 19 | The tooltip uses the place date only when there is one (R8) | a dated place whose tip still says the item's period label; an undated place whose tip changed; a tip that says `Visited Date unknown`; an undated item with an undated place whose tip is no longer bare `Visited` | #4 (C6), #8 (pinTips and outlineTips cases), #7 (U7) |
| 20 | The fact's item is chosen as before (R8, non-goal) | a later item with a dated place winning over an earlier item with an undated place; counts or fill changed by any date | #4 (C6, C8) |
| 21 | A date never turns Upcoming into visited (non-goal) | an Upcoming item whose place date is before `today` produces a `planned` fact, not `visited`, and counts nothing | #4 (C8) |
| 22 | The form sends `visitedOn` on every entry when it sends a list (R6) | a `places` body with one entry missing the key (which would keep a stale date the user cleared); a date-only edit that sends `{}`; an untouched Edit that sends anything; a period-only edit that sends a list | #7 (U5, U6) |
| 23 | The form never sends a stored date the server would refuse after the user moves the period (R6) | edit that moves the period out from under a stored place date and adds one place: the stored date's field is blank and the body carries `visitedOn: null` for it, not the old text | #7 (U6) |
| 24 | The form's bounds follow the period (R6) | a dated item whose `min` / `max` are blank, today, or the wrong unit expansion; an undated item with a `min`, or whose `max` is not `today` | #7 (U4) |
| 25 | No other surface carries the field (R9) | `visited_on` or `visitedOn` in fare watch, loyalty, chat tool files, route files, gift registry; a route file added or edited | #15, #16 |
| 26 | Money is untouched (R10) | budget, planned lines, charges, links changed by any date save or auto-clear | #10 (I18) |
| 27 | No wall clock (Conventions) | `Date.now` or `new Date(` in the new tests | #20 |
| 28 | One rule for refusing and clearing (R4, R5) | the store deciding "keep or clear" with its own comparison instead of `tripPlaceDateProblem` | #10 (I19, source scan) |

## Evidence required
- Block A output verbatim with its commands.
- The T6 hash measured on the unchanged tree (with `git rev-parse HEAD`) and equal after the change.
- One sample `GET /api/v1/trips/<id>` body over fabricated data (a dated item, three places with three different dates, one city with a date, one place without) validated by `TripDetailSchema`, and one `GET /api/v1/travel/map` body from the same data validated by `TravelMapResponseSchema` showing the facts' `label` as `14 Mar 2026`-style text.
- A before/after pair for R5 over fabricated data: an item with a month period and five dated rows (two in range, two outside, one on the last day of the period, one city), then the PATCH that moves the period and the response showing exactly the out-of-range dates NULL and the rest unchanged; and the same for making the item undated.
- The server-side refusal messages for R4 (dated and undated), verbatim, to show none echoes a place name or a date.
- A headless probe at 390 px and at desktop width on a fabricated database: the Add form and Edit form with the date fields (including `min` / `max` attributes read from the DOM), the fields going blank when the period field is changed past a date, the item page Places list with dated and undated places, a map pin tip and an outline tip for a dated place, and `/travel/[id]` for an item with no dates. It states `document.documentElement.scrollWidth <= 390` and the computed font size of a date field (16px at 390 px). One screenshot, shrunk with `sips -Z 900` before reading.
- The list of existing tests edited, each with its reason.

## Failure modes to test
- **Wipe on re-save.** `replacePlaces` / `replaceCities` delete and re-insert; a store that inserts only the request's fields erases every date on any edit that resends the list (for example adding one place). R2 and I6 to I9.
- **Clearing before the write, or outside the transaction.** The clearing step run before `replacePlaces` / `replaceCities` so a kept stored date is re-inserted afterwards; or run after COMMIT, so a failure leaves the new period with stale dates; or a clear that runs when a later statement fails and is not rolled back.
- **Over-clearing.** A clear that nulls every date of the item, or of every item (missing `WHERE trip_id`), or only the places and not the cities, or a date on the boundary day of a month or year period; clearing on a patch that carries no period key; clearing when the identical period is restated.
- **Under-clearing.** Only dates that came through the request judged, so lists-omitted dates survive outside the new period; an undated switch that clears nothing because "today" was read from a JavaScript clock.
- **The form-resend trap.** The form resending a stored, now out-of-range date as text together with a moved period, so the user's own edit is refused 400 (R6 must blank it first).
- **Absent treated as null (or null as absent).** A patch that resends a place without the key clearing its date, or `null` failing to clear it.
- **Off by one from a time zone.** node-pg returns `DATE` as a JS `Date` at local midnight; `toISOString()` shifts it a day in zones east of UTC. The value must be read as text. Run I16 under two `TZ` values.
- **Period expansion.** A month period compared by text (`'2026-03-31' <= '2026-03'` is false) so the last days of the last month are refused or cleared; a year period's end taken as 1 January; February 29 of a leap year refused, or 2025-02-29 accepted.
- **Validation on the request alone.** A patch that sends only `end` (period shrinks) or only `places` is judged without the stored counterpart, so a stated date is judged against the wrong period.
- **Order of operations in the transaction.** Dates checked before the period UPDATE and the places replacement, i.e. against the old period.
- **Clock source.** A JavaScript clock used for "not in the future"; the database day is the one the Upcoming / Past rule uses. The check must read `pgToday` (source scan in I19).
- **Future date on an Upcoming item refused or cleared,** because the "not in the future" rule was applied to every item instead of undated ones only.
- **Format drift.** A place date shown as `Mar 14, 2026` by reusing `dayLabel`, zero-padded, comma-separated, or built through `toLocaleDateString` (locale-dependent); the existing labels changed to match.
- **Identity mismatch for keep.** A typed place spelled `kyoto` against stored `Kyoto`, or a list-key city that resolves to a stored city, losing the date; a city's parent kind `state` and `country` with one code (Illinois and Israel are both `IL`) confused.
- **Duplicate and ordering.** The unique index `trip_places_trip_place_key` unchanged; sorting by date breaking the response order or the `places` schema order check; a stable sort that is not stable for equal dates on the page.
- **Tooltips.** Label built from a place of a different item than the chosen one; the earliest date chosen among ALL places of the item rather than those supporting the fact; a city's date leaking onto an unrelated country; `label` for an undated item with a dated place left null; a date shown for a `pinless` parent fact wrongly (it must follow the support rule in R8).
- **Form.** `min` / `max` computed from the stored item instead of the form's typed period; `max` today taken from the browser clock instead of the `today` prop; clearing the field sending `""`; the field below 16 px on a phone; the chip row overflowing sideways at 390 px; a date lost when the user removes and re-adds a place (it starts empty, as a new place).
- **Null as text.** The page printing `null`, `undefined`, `—` or "Date unknown" for a place with no date.
- **Fare watch.** A date-only edit, or an auto-clear, changing a fare search or closing deals (the search never reads the column).
- **Masking.** The field appearing in a response of a surface that is not item-detail or map (grep in #15 and #16).

## Scope guard (files allowed)
Create or edit:
- contract surface (contract-guardian, lease open first): `migrations/1795400000000_trip_place_visited_on.sql`, `db/schema.sql`, `packages/contracts/trips.ts`, `packages/contracts/travelCities.ts`, `packages/contracts/travel.ts`, their existing tests named above, and the new `packages/contracts/tripPlaceDates.test.ts`
- `apps/web/lib/tripsStore.ts`, `apps/web/lib/travelStore.ts`, `apps/web/lib/domain/travelItems.ts` and its test
- `apps/web/lib/travel/travelPage.ts` (form value, request builders, period-change blanking, ordering helper for the page), `apps/web/lib/travel/travelMap.ts` only if `factDetail` needs a change, which it should not
- `apps/web/components/TripItemForm.tsx`, `apps/web/components/TripItemHeader.tsx`
- new tests `apps/web/lib/travel/placeDateUi.test.ts`, `apps/web/app/api/v1/trips/placeDates.test.ts`; edits to the existing tests named in "Existing tests that change"
Not allowed: any route file, `apps/web/lib/domain/trips.ts`, `giftSurfaceRegistry.ts`, `gifts-surface-check.mjs`, fare watch, loyalty, chat tool files, `PlacesMapZoom.tsx`, `globals.css`, map geometry, `places.ts`, `placesCatalog.ts`, `placePlans.ts`, any `package.json`, lockfile or `.gitleaksignore`, `.claude/**`, `plan/**` other than this task's own folder.

## Named test cases
Contract, `packages/contracts/tripPlaceDates.test.ts`: TR1U-C1 truth table 1 (`tripPlaceDateProblem`); C2 shape refusals (every Negative control 3 input) on the place and city request schemas; C3 request schema: `visitedOn` accepted as a day text or `null` or absent on all four request forms (catalog place, typed place, `{ listKey }` city, typed city), refused as anything else; an unknown key still refused; C4 same-body check: a create body whose place or city date is outside its own period is refused with the issue path on `places` (or `cities`), and a patch body that restates the whole period is judged on it; a patch with only `places` is NOT judged by the contract (the store does); a patch that restates the period WITHOUT any list carries no date and is never refused for dates; C5 response schemas: `visitedOn` nullable on `TripItemPlaceSchema` and `TripCitySchema`, order rules unchanged; C6 `deriveTravelMap` label rules of R8 (own date; earliest of several supporting places; typed place and city support the parent; unrelated city does not; undated place keeps the period label or `null`; undated item with a dated place gets the date); C7 truth table 2 (`tripPlaceDateLabel`); C8 `deriveTravelMap` invariants: facts, counts, `pinless`, order and chosen `itemId` byte-identical to the no-date input for every fixture, and an Upcoming item with a past-dated place stays `planned`.
UI, `apps/web/lib/travel/placeDateUi.test.ts`: TR1U-U1 item page markup with no dates equals the T6 literal; U2 ordering (dated ascending, undated after in the old order, ties, city vs place); U3 date span format `14 Mar 2026` and absence when null; U4 form fields: one `data-place-date` per place and per city chip, `min` / `max` for day, month, year and undated, `text-base sm:text-sm`, accessible name; U5 `createItemBody` / `editItemBody` per R6 (including date-only change, period-only change sending no list, and the no-change `{}`); U6 form state: `formValueOf` carries stored dates, a re-added place starts empty, and changing a period field blanks exactly the dates no longer acceptable (kept ones stay) and the resulting body carries `visitedOn: null` for them; U7 tooltip text through `travelPinTips` and `outlineTips` for a dated place, an undated place, and an undated item with a dated place, in `14 Mar 2026` form; U8 no `—`, `null`, `undefined`, "Date unknown" in any new text; U9 source scan: no owner trip name or real town in the three new test files.
Integration, `apps/web/app/api/v1/trips/placeDates.test.ts` (scratch database, `TZ` set by the command in I16): TR1U-I1 create with a valid date on each place kind (country, state, park, territory, typed place, bundled-list city); I2 out-of-period stated dates refused on create and patch for day, month, year periods; I3 undated item: a 2001 date accepted, a 2099 date refused, no wall clock; I4 shape and range refusals (Negative controls 3 and 4); I5 refusal atomicity; I6 absent keeps; I7 null clears and a new place has no date; I8 independence of `places` and `cities`; I9 removed place loses its date; I10 period moved away: new period saved, stale place AND city dates NULL, in-range (including boundary days) kept, rows and other columns identical, another item untouched; I11 made undated: after-today cleared, today and earlier kept; I12 combined period + lists with stated dates in the new period: kept; I13 a stated date outside the stated period: 400, old period and every old date intact; I14 stated in-range date kept while an absent-key stored date outside is cleared in the same patch; I15 non-period patches (rename, note, budget, `memberIds`, `went`, `needsConfirm: false`, lists only) never clear and never fail, and the identical period restated clears nothing; I16 `TZ` independence and text wire format; I17 response order; I18 budget, lines and charges byte-identical across date saves and auto-clears; I19 source scan: the store's keep/clear decision calls `tripPlaceDateProblem`, reads `pgToday(`, and contains no `new Date(` or `Date.now(`.

## Open questions for the owner (answered or proposed defaults)
1. Q1 answered (clear, A0a). 2. Q6 answered (day-first, A0a). 3. Q9, Q7 answered (defaults). 4. Q2, Q3, Q4, Q5, Q8, Q10, Q11, Q12 defaults accepted. 5. New, proposed default: the form blanks out-of-range place dates at once when a period field changes (R6), so nothing is silently dropped at save time; there is no extra warning text. Say if you want a one-line notice under the period fields.

## Rollback
The Down drops `visited_on`, which deletes every place date. Before it: `\copy (SELECT trip_id, place_kind, place_code, place_name, parent_kind, visited_on FROM trip_places WHERE visited_on IS NOT NULL) TO '<path outside the repository>/trip_place_dates.csv' CSV HEADER` (the migration header carries this command). Then `git revert` the commit: the contracts, stores, form, page and tests return together, and old clients (which never send `visitedOn`) keep working because the key is optional. Restoring dates afterwards means re-entering them through the app (the CSV is the record; dates cleared by R5 were never backed up and are not recoverable, which is the owner's accepted behaviour). Because the key is additive and nullable, rolling back the application WITHOUT running the Down is safe: the old code ignores the column.
