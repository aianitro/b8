
# TR1ae-new-place-detection — Mark the first-time countries, states and parks of a travel item
**Roadmap item:** none in ROADMAP.md §5. `plan/tasks/TR1ae-new-place-detection/ITEM.md` (owner 2026-12-31; decisions D1 to D3 frozen, not reopened) stands in for the §5 step. Tier: Light (BUILD.md A8).
**Status:** DRAFT
**Author:** spec-writer (persisted verbatim by the orchestrator)

**How figures are handled (AGENTS.md public-repo rule).** This task touches no money. Fixtures are fabricated: members `ZQNP Ann`, `ZQNP Bob`, `ZQNP Cy`, items named `ZQNP <letter>`, dates far from today. Place codes are catalog codes picked for the fixture (no item of the owner's is copied). No dollar figure is written into any tracked file.

## Goal
Travel items say when they hold a place a member has never been to before. For one travel item and one member, a country (territories count as countries), US state or national park is **new** when no earlier item that the member went on holds it. It is derived at read time from the travel items the page already loads; nothing is stored. It is shown on three surfaces:

1. **/travel/[id], the Places box:** a "New" mark on the line of each first-time place, naming the member(s) when it is not new for all of the item's members.
2. **/travel list rows:** one short line, for example `New: 1 country, 2 states, 1 park`.
3. **While adding a place** (the Add form on /travel and "+ Add place" on /travel/[id], both through the shared `TripPlaceAdder`): a catalog result row carries a "New" badge when picking it would make it a first time for a selected member, and the chip or line the pick creates carries the same mark at once, with no save or reload in between.

No contract, route, migration or schema change. If the implementer finds a contract type must change, that is an escalation (the tier becomes Full), not a licence.

## The rules (decided here; ITEM.md "Defaults" confirmed with a stated rule, or raised in "Open questions")

**R1 What an item holds.** An item *holds* these places, each as one identity `<kind>:<code>` (kind is `country`, `territory`, `state` or `park`):
- every catalog place in `places` (`kind`, `code`) that `isPlaceInCatalog` accepts;
- a typed place (a `places` entry with a `name`) counts as its PARENT (`kind`, `code`), exactly as the map does;
- every city counts as its PARENT (`parentKind`, `code`): a city in a state holds that state, a city in a country holds that country, a city in a territory holds that territory. A city is never a kind of its own and is never itself "new". A city whose parent is the United States as a country, or whose parent is not in the catalog, holds nothing (the map's orphan rule, `deriveTravelMap`);
- a state or a park does NOT make its country held, and a park does not make its state held. Holding `state:VT` says nothing about `country:US` (the map derives nothing across kinds);
- two entries that give the same identity on one item are one place.

**R2 Categories for words.** For counts and words a `territory` is a `country`. The three categories are `country` (kinds `country` and `territory`), `state`, `park`. Identity stays `<kind>:<code>`.

**R3 Which items count as a previous visit.** Item Y can make a place "not new" for a member only when ALL hold: Y is on the Past tab (`tab === 'past'`: undated, or marked went, or ended before today, and not pending "Did you go?"); the member is in Y's `memberIds`; Y holds the place (R1). An item on the Upcoming tab (including one pending "Did you go?", even though its date has passed) is never a previous visit. A Past item with a future date (marked "We already went") does count. "Today" is the database's `CURRENT_DATE`, already folded into each item's `tab` by the server; the detection code takes `tab` as given and reads no clock.

**R4 "Earlier" (the ordering).** The sort key of an item is `periodStart` (`'YYYY-MM-DD'` text, the first day of its period: a day item's day, a month item's first of the month, a year item's 1 January). Item Y is *earlier than* item X exactly when:
- Y is undated (`periodStart === null`) and X is dated; or
- both are dated and `Y.periodStart < X.periodStart` compared as text.

Otherwise Y is NOT earlier. So the end date, the precision and the id are never consulted. Two items on the same `periodStart` are not earlier than each other. Two undated items are not earlier than each other. A dated item is never earlier than an undated one. An item is never earlier than itself. A month item `2087-03` and a day item `2087-03-01` tie. A year item `2087` starts 1 January and is earlier than a day item of 5 March 2087. A place's own `visitedOn` date is never consulted (item-level ordering only).

**R5 New.** A place P is **new on item X for member M** exactly when: X is dated (`periodStart !== null`); M is in X's `memberIds`; X holds P; and there is NO item Y, Y different from X, that is earlier than X (R4), is a previous visit (R3) for M and holds P. Consequences that must hold:
- an undated item has no new place for anyone;
- an item with no members has no new place;
- an Upcoming item still gets its own marks;
- two items on the same date that both hold the place, with no earlier previous visit, are BOTH new;
- two Upcoming items holding the same place with no earlier Past one are BOTH new (neither is a previous visit);
- a Past item dated later than X never affects X.

**R6 Per member.** Newness is decided for each member of the item separately. The mark names who. When the place is new for every member of the item (including an item with one member), the text is `New`. When it is new for only some, the text is `New for <names>`, the names in ascending member id order joined by `, ` (for example `New for ZQNP Ann` or `New for ZQNP Ann, ZQNP Bob`). A member id with no known name is left out of the names; if that leaves none, the text is `New`. A place new for nobody has no mark.

**R7 Where a mark sits on /travel/[id].** One mark per new identity per item, never two. It goes on the line that is the catalog place itself when the item has one. Otherwise it goes on the first typed-place or city line (in the box's displayed order, `itemPlaceLines`) that holds the identity. On a typed-place or city line the text names the category after "New": `New country`, `New state`, `New park` and, with a subset, `New state for ZQNP Ann`. A catalog place line reads plain `New` or `New for <names>`. The mark is text in the line's flow (`data-new-place`), not a button, not absolutely positioned, with `min-w-0` and `break-words`, so a long label plus a mark wraps at 390 px instead of widening the page.

**R8 The list row summary.** A row whose item has at least one new place (for any member) shows one line `data-new-summary`: `New: ` then the non-zero counts in the order country, state, park, joined by `, `, each `<n> country|countries`, `<n> state|states`, `<n> park|parks` (`1 country`, `2 countries`). The count is of distinct new identities on the item (union over members, a territory counted as a country). A row with none shows no such element and no text `New`. The summary does not name members and is not narrowed by the `who` focus. It sits with the row's other small text, wraps, and never widens the row.

**R9 The history is the whole household list, not the page's view.** Detection runs over every item of both tabs that `listTrips` returns for the viewer, as loaded. It is NEVER run over a list already narrowed by the `year` filter, the `who` focus, the tab or the Ongoing view. An item hidden by a filter still counts as a previous visit; an item hidden by a filter gets no marks it would not show. Places and members are household data, the same for both viewers, so no gift masking applies to this task.

**R10 The item page gets the same history.** `/travel/[id]` loads both lists the way `/travel` does (the same store calls) so its Places box can mark places. The item being shown is excluded from the history by id and replaced by its live state. After an inline edit (a place removed, a place added, a member added or removed, the dates applied) the marks follow the edit at once, with no reload. The dates applied on the page change `periodStart`, and the marks follow that too.

**R11 Adding a place (the Add form).** The draft item has no id and is never part of the history. Its members are the form's ticked "Who went" members. Its sort key is `periodStartOf(precision, start)` of the typed period when "No date" is off and the period is complete and valid. Its held places are the form's chips (places and cities). While the period is incomplete or invalid, or "No date" is ticked, or no member is ticked, nothing on the draft is new and no mark and no badge is drawn (unknown is not "new", and not "old" either). Ticking or unticking a member, or changing the period, updates the marks and badges at once. A draft is never "previous" for anything. For the item page's "+ Add place" the draft is the item itself (R10). Editing an existing item through the form (`item` not null) excludes that item's id from the history in the same way.

**R12 The adder's result rows.** Only catalog rows (country, territory, state, park) carry the badge: text `New` or `New for <names>` (R6), computed as if that place were added to the draft, with the same R5 rule. City rows and the "+ Add … as a new place…" row carry no badge. A row whose place is already on the draft carries none (the existing duplicate refusal is unchanged). The badge sits inside the row's existing text flow, does not change the row's `min-h-11` height, and never widens the row at 390 px.

**R13 Failure is not "new".** If the history cannot be read (a failed `listTrips` on the item page), the page draws NO mark, NO badge and no error text about it, and the rest of the page renders as today. It never treats an unknown history as an empty history (which would mark everything new). On /travel a failed list already shows the list error sentence; the Add form then gets no history and draws no badge.

**R14 Nothing extra travels.** The history handed to any client component carries, per item, only: `id`, `periodStart`, `tab`, `memberIds` and the held place keys (`kind`, `code`, and `name` only where a typed place needs it to be recognised as a parent; a city as `parentKind` and `code`). No item name, note, budget, estimate, actual, period label, charge or city name. No new fetch from the browser.

**R15 No change where nothing is new.** For any item with no new place, and for any render with no history supplied, the markup of `TripItemsList` rows, `TripPlacesEdit`, `TripItemForm` (chips) and `TripPlaceAdder` (rows) is byte-identical to HEAD. The existing unedited tests (`tripItemFormMarkup.test.ts` hashes, `placeDateUi.test.ts`, `travelPageUi.test.ts`, `tripsUi.test.ts`, the `placeSearch*` tests) prove it.

### Exact strings
`New` · `New for <names>` · `New country` · `New state` · `New park` · `New country for <names>` (and so on) · summary `New: 1 country, 2 states, 1 park`. Separators are an ASCII comma and one space. No other new visible word. Attribute seams: `data-new-place` (each mark and badge; its value is the identity `<kind>:<code>`, for example `country:NZ`, `territory:PF`, `state:VT`) and `data-new-summary` (the list line).

## Non-goals
The reviewer enforces each as a defect if present.
- **No contract, schema, route, migration or store change.** Nothing under `packages/contracts/`, `migrations/`, `db/schema.sql`, `apps/web/app/api/**` (the one new integration test file under `apps/web/app/api/v1/travel/` is a test, not a route). `lib/tripsStore.ts`, `lib/travelStore.ts`, `lib/domain/**`, `lib/travel/travelPage.ts` and the map derivation (`deriveTravelMap`) are not edited. `TripSummary` and `TripDetail` types are not widened.
- **No transaction, charge or ledger data anywhere.** Detection is from trips only (owner, 2026-12-31). No read of `transactions`, no merchant, no category, no `hidden` or `exclude_from_budget` logic, no landscape.
- **No stored flag.** No column, cache table, cookie, `localStorage`, or server memory remembers "new". Every page load recomputes.
- **No map change.** No pin, fill, legend, chip count, tooltip or outline text changes (`PlacesMap.tsx`, `travelMap.ts`, `pins.ts`, `outlineTips.ts`, `pinTips.ts` are not edited).
- **Cities are not a kind** (ITEM). No "new city" mark, no city count in the summary, no badge on a city result row.
- **No per-place visit date ordering.** `visitedOn` on a place or city is never used to order visits (R4).
- **No cross-kind inference.** A state does not make the country held; a park does not make its state held (R1).
- **No change to the Upcoming/Past rule, the year filter, the switch, the sort icon, the roll-up, the Ongoing view or the money toggle.** `tripIsPast`, `listViewFor`, `itemsForYear` and `groupForTab` are not edited.
- **No new route, page, tab, dialog, button or setting.** No "first visits" page, no counter in the header, no push notification, no digest line, no agent tool, no alert bell card.
- **No naming of members in the list summary** (R8) and no per-member breakdown beyond R6.
- **No change to `TripPlaceAdder`'s search, ranking, keyboard, Esc/Enter handling, cap of 8 rows, or its 16 px and 44 px rules** (TR1ac). The badge is an addition inside a row only.
- **No new `'use client'` file beyond what the adder, form and places-box wiring strictly need.** The pure module is server/client neutral and imports no React.
- **No edit to an existing test file.** Any existing assertion that breaks is an escalation to the orchestrator, not an edit (R15 is the reason).
- **No wall clock.** No `new Date(` or `Date.now(` in any added line. "Today" stays Postgres's `CURRENT_DATE`.
- **No real place names from the owner's trips** in any tracked file (tests, probe, comments, task notes). Fixtures use the generic `ZQNP` names and arbitrary catalog codes.

## Contracts touched
None. No file under `packages/contracts/`, no migration, no `db/schema.sql`. Expected class: none. The inputs the module needs (`periodStart`, `tab`, `memberIds`, `places`, `cities` of `TripSummary`) already exist in the contract.

## Conventions this task must honor
- **Sign:** not applicable. No amount is read, shown or computed.
- **Rounding:** not applicable.
- **Landscape and exclusion flags:** not applicable. No ledger row is read. `hidden` and `exclude_from_budget` do not enter.
- **Null semantics:** unknown is neither new nor old. An undated item, an item with no members, an incomplete draft period, a failed history read: NO mark (never `New`, never "Not new", never a zero count). A list row with nothing new shows nothing (no `New: 0 …`). No text, attribute or count ever contains `null`, `undefined` or `NaN`.
- **Ordering:** input arrays are never mutated or reordered by the module. Marks come out in a fixed order: category country, state, park; within one category by `<kind>:<code>` text ascending; members ascending. The Places box's line order (`itemPlaceLines`) and the list's row order are unchanged.
- **Time:** text comparison of `'YYYY-MM-DD'`; no `Date`.
- **Fields and touch (repo rule):** nothing new is an input. Every existing input/select keeps `text-base sm:text-sm`. The marks are not controls, so no 44 px rule applies to them, but they must not shrink any control. No sideways scroll at 390 px for any combination of marks, long labels and member names (`min-w-0`, `break-words`, `flex-wrap`).
- **Privacy:** public repo; see the figures paragraph. Member display names appear in a mark only as the page already shows them.
- **Next.js:** this Next.js differs from training data. Read the relevant guide in `apps/web/node_modules/next/dist/docs/` before changing a server component's props or loads.
- **UI:** starts from `.claude/skills/uiux-promax/SKILL.md`. Mark style: small muted-green text (`text-xs`), in the same family as the existing small labels; the implementer decides and records it in EVIDENCE.md.

### Required seams (names are the contract between code and tests; the implementer may add more)
New pure module `apps/web/lib/travel/newPlaces.ts` (imports only contracts, `@/lib/domain/trips`, `@/lib/places/*` catalog helpers and types; no React, no `next/*`, no `db`):
- `firstTimePlaces(items)` returning, per item id, the list of new places `{ kind, code, category, memberIds }` (R5, R6; `memberIds` ascending, never empty);
- `newPlacesForDraft(history, draft)` returning the same shape for a draft item (R11);
- `wouldBeNew(history, draft, place)` returning the ascending member ids for whom adding `place` to the draft makes it new (R12; `[]` for none);
- `newPlaceSummary(marks)` returning the R8 string, or `''` for none;
- `newMarkText(mark, itemMemberIds, names, { category? })` returning the R6/R7 text;
- `newPlaceHistory(trips)` returning the slim history of R14.

Markup seams: `data-new-place`, `data-new-summary`.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Node + repo deps; `npx tsc`, `npx eslint`, `npx vitest` run from the repo root | **yes** | n/a | `npx tsc --version && npx eslint --version && npx vitest --version` | |
| T2 | No iCloud-evicted files under the touched trees | **yes** | `brctl download` | `find apps/web/components apps/web/lib apps/web/app packages/contracts -flags +dataless \| head -1` prints nothing | |
| T3 | No stale `* 2.ts(x)` iCloud copies in `apps/web` (they break source-scan tests and tsc). Known and not this task's: two ignored `packages/contracts/loyalty 2.ts` copies | **yes** | delete to scratchpad | `find apps/web -name '* 2.*' -not -path '*/node_modules/*' -not -path '*/.next/*' \| head -1` prints nothing | |
| T4 | Postgres on the default local socket able to create databases (acceptance #6, #7, #8, and the probe) | **yes** | existing local install | `psql -d postgres -Atc "select 1"` prints `1` | |
| T5 | Integration guard accepts any DB name but the real one | **yes** | existing | `grep -c "app/api/v1/\*\*/\*.test.ts" apps/web/vitest.integration.config.mts` prints `1` | |
| T6 | Google Chrome and free ports 3199 and 9339 (the probe, #14 only) | **yes** for #14 | existing | `test -x "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" && ! lsof -i :3199 -i :9339` | |
| T7 | `apps/web/.next/dev` removed before the probe or `next build` | **yes** | `rm -rf apps/web/.next/dev` | `test ! -e apps/web/.next/dev` | |
| T8 | Baselines measured on the UNTOUCHED HEAD tree before the first edit, written at the top of EVIDENCE.md: (a) unit file and test counts, `(cd apps/web && npx vitest run 2>&1 \| tail -n 6)`; (b) the names of failing tests, if any, of the integration files `app/api/v1/travel/travelPage.test.ts` and `app/api/v1/travel/travelYear.test.ts` on the scratch DB (known pre-existing holds H-PL4-a and H-TR1u-a); (c) the final `OK H1-H<n>` line of `node apps/web/scripts/gifts-surface-check.mjs` | **yes** | implementer, before any edit | the three outputs exist in EVIDENCE.md | |
| T9 | A live Plaid, Anthropic, IMAP, SerpApi or geocoder call, the dev or production database, a JS wall clock | **NO** | not needed | n/a | n/a |

### Prerequisites the implementer must create (each is a deliverable)
- **P1:** `apps/web/lib/travel/newPlaces.ts` (seams above) and three new test files: `apps/web/lib/travel/newPlaces.test.ts` (pure, ids `NP-U1` to `NP-U12`), `apps/web/lib/travel/newPlacesUi.test.ts` (static render and source scan, ids `NP-W1` to `NP-W9`), and `apps/web/app/api/v1/travel/travelNewPlaces.test.ts` (route-handler tier on a throwaway DB, ids `NP-P1` to `NP-P6`). The last is modelled on `apps/web/app/api/v1/travel/travelYear.test.ts`: wrappers around `@/lib/tripsStore`, `pageViewer` mocked, render to string, seeds what it asserts on, starts and ends by deleting all `trips` rows.
- **P2:** `plan/tasks/TR1ae-new-place-detection/probe.mjs`, modelled on `plan/tasks/TR1ac-one-place-search/probe.mjs`: throwaway DB `b8_tr1ae_screens` created and dropped by name, demo seed, minted session, headless Chrome over CDP, web port 3199, CDP 9339, fabricated `ZQNP` members and items, PNGs to a temp dir and never the repo. It exits 0 and prints `PROBE OK <n> checks` only after every check PR-1 to PR-9 passed at both 1440 px and 390 px (touch, installed-app display mode on the 390 run).

## The seed shared by the page tests and the probe
Members `ZQNP Ann` (id 1 in prose below), `ZQNP Bob` (2), `ZQNP Cy` (3). Codes are catalog codes: countries `NZ`, `IS`; territory `PF`; state `WY`, `VT`; all chosen by the fixture and checked against the catalog by the test.

| Item | Tab | periodStart | Members | Holds |
|---|---|---|---|---|
| `ZQNP A` | Past (went, future date) | `2084-01-01` (year item) | Ann | `country:NZ` |
| `ZQNP B` | Past (went, future date) | `2086-05-01` (month item) | Ann, Bob | `country:NZ`, `state:WY` |
| `ZQNP C` | Past (undated) | none | Cy | `country:IS` |
| `ZQNP D` | Upcoming | `2087-03-10` (day item) | Ann, Bob, Cy | `country:NZ`, `country:IS`, `territory:PF`, a city whose parent is `state:VT` |
| `ZQNP E` | Upcoming | `2088-01-15` (day item) | Bob | `territory:PF` |

Hand-derived answers from the rules (the tests assert exactly these):
- **A:** `NZ` new for Ann (nothing earlier holds it with Ann): mark `New`; summary `New: 1 country`.
- **B:** `NZ`: Ann is cleared by A, Bob is not, so new for Bob only: `New for ZQNP Bob`. `WY` new for Ann and Bob: `New`. Summary `New: 1 country, 1 state`.
- **C:** undated, no marks, no summary.
- **D:** `NZ`: Ann cleared by A and B, Bob cleared by B, Cy has no Past visit to it, so new for Cy only: `New for ZQNP Cy`. `IS`: Cy cleared by C (undated counts as earlier), new for Ann and Bob: `New for ZQNP Ann, ZQNP Bob`. `PF`: new for all three: `New`. City in `VT`: `state:VT` new for all three, on the city line: `New state`. Summary `New: 3 countries, 1 state`.
- **E:** `PF`: D is Upcoming and is not a previous visit, so new for Bob (its only member): `New`. Summary `New: 1 country`.

## Acceptance commands
All run from the repo root `/Users/andreianpilogov/Documents/b8/app`. Let `U=postgresql://localhost/b8_tr1ae_throwaway`. In table cells `\|` stands for a plain `|`; type it as `|` in the shell.

| # | Command | Expected |
|---|---|---|
| 1 | `npx tsc --noEmit --incremental false -p apps/web/tsconfig.json; echo "exit=$?"` | `exit=0`, no other output |
| 2 | `npx eslint apps/web/lib/travel/newPlaces.ts apps/web/lib/travel/newPlaces.test.ts apps/web/lib/travel/newPlacesUi.test.ts apps/web/app/api/v1/travel/travelNewPlaces.test.ts apps/web/app/travel/page.tsx 'apps/web/app/travel/[id]/page.tsx' apps/web/components/TripItemsList.tsx apps/web/components/TripPlacesEdit.tsx apps/web/components/TripItemHeader.tsx apps/web/components/TripItemForm.tsx apps/web/components/TripItemAddControl.tsx apps/web/components/TripPlaceAdder.tsx; echo "exit=$?"` (plus every other file the diff touches; run in the background, it can take minutes) | `exit=0`, 0 errors, warnings no higher than HEAD |
| 3 | `npm run test -w @b8/web -- lib/travel/newPlaces.test.ts lib/travel/newPlacesUi.test.ts; echo "exit=$?"` | `exit=0`, both files pass, 0 failed, 0 skipped; at least 30 tests in `newPlaces.test.ts` and 12 in `newPlacesUi.test.ts`; titles contain `NP-U1` to `NP-U12` and `NP-W1` to `NP-W9` |
| 4 | `npm run test -w @b8/web -- lib/travel lib/places lib/tripsUi.test.ts lib/tripBudgetUi.test.ts lib/placePlansFreeUi.test.ts lib/placePlansTripUi.test.ts lib/placePlansUi.test.ts; echo "exit=$?"` | `exit=0`, no failed file. Every pre-existing file passes unedited (`tripItemFormMarkup.test.ts` hashes, `placeDateUi.test.ts`, `travelPageUi.test.ts`, `travelYear*.test.ts`, `placeSearch*.test.ts`) |
| 5 | `npm run test -w @b8/web; echo "exit=$?"` | `exit=0`; file count equals the T8(a) baseline plus 2 and the test count the baseline plus the new tests. Known and not this task's: `yearEndMoves.test.ts` fails on the 1st of a month; under load some source-scan files time out at 5 s once: rerun that file alone and record both runs in GATES.md |
| 6 | `dropdb --if-exists b8_tr1ae_throwaway; createdb b8_tr1ae_throwaway && (cd apps/web && DATABASE_URL=$U npx node-pg-migrate up -m ../../migrations); echo "exit=$?"` | last line `exit=0`; `psql -d b8_tr1ae_throwaway -Atc "select count(*) from information_schema.tables where table_name in ('trips','trip_places','trip_members')"` prints `3` |
| 7 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/travel/travelNewPlaces.test.ts; echo "exit=$?")` | `exit=0`; at least 10 tests pass; titles contain `NP-P1` to `NP-P6` |
| 8 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/travel app/api/v1/trips; echo "exit=$?")` | the failing test names are exactly the T8(b) baseline set (or empty); no new failure, no file fails to load |
| 9 | Changed-file allowlist: `git status --porcelain \| awk '{print $NF}' \| grep -vE '^(plan/\|apps/web/lib/travel/(newPlaces\|newPlaces\.test\|newPlacesUi\.test)\.ts$\|apps/web/app/api/v1/travel/travelNewPlaces\.test\.ts$\|apps/web/app/travel/page\.tsx$\|apps/web/app/travel/\[id\]/page\.tsx$\|apps/web/components/(TripItemsList\|TripPlacesEdit\|TripItemHeader\|TripItemForm\|TripItemAddControl\|TripPlaceAdder)\.tsx$)'; echo "grep-exit=$?"` (a small new component file under `apps/web/components/` for the mark is allowed; add it to this pattern in GATES.md and justify it) | prints nothing, then `grep-exit=1` |
| 10 | Nothing frozen touched: `git diff --name-only HEAD -- packages/contracts db migrations apps/web/app/api apps/web/lib/tripsStore.ts apps/web/lib/travelStore.ts apps/web/lib/domain apps/web/lib/travel/travelMap.ts apps/web/lib/travel/travelPage.ts apps/web/components/PlacesMap.tsx apps/web/lib/giftSurfaceRegistry.ts \| wc -l \| tr -d ' '; git status --porcelain -- packages migrations db \| wc -l \| tr -d ' '` | `0` then `0` |
| 11 | No existing test edited, none skipped: `git diff --name-only HEAD -- '*.test.ts' '*.test.tsx' \| wc -l \| tr -d ' '; ! git diff -U0 HEAD \| grep -E "^\+.*\b(it\|describe\|test)\.(skip\|todo\|only)\b"; echo "skip-exit=$?"` | `0`, then `skip-exit=0` (the grep found nothing). The three new test files are untracked, so GATES.md also records `grep -nE "\.(skip\|todo\|only)\b"` over them printing nothing |
| 12 | No clock, no browser fetch, no stored state in the new module and added lines: `! grep -nE "new Date\(\|Date\.now\(\|fetch\(\|localStorage\|sessionStorage\|document\.cookie\|from 'react'\|from 'next/\|from '@/lib/db'" apps/web/lib/travel/newPlaces.ts; git diff -U0 HEAD -- apps/web/app apps/web/components \| grep -E '^\+' \| grep -vE '^\+\+\+' \| grep -nE "new Date\(\|Date\.now\(\|localStorage\|sessionStorage\|document\.cookie"; echo "grep-exit=$?"` | first part exit 0 (nothing found); second prints nothing, then `grep-exit=1` |
| 13 | Public-repo figure check on new and changed source: `git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs)$' \| xargs grep -nE '[0-9]{1,3}(,[0-9]{3})+\|\$[0-9]+[.,][0-9]'; echo "grep-exit=$?"` | prints nothing, then `grep-exit=1`; every item name in the new test files and the probe begins `ZQNP` (`grep -c "ZQNP"` on each is at least 1) |
| 14 | `rm -rf apps/web/.next/dev && node plan/tasks/TR1ae-new-place-detection/probe.mjs; echo "exit=$?"` | `exit=0`, last line `PROBE OK <n> checks`, n at least 40, covering PR-1 to PR-9 at BOTH 1440 px and 390 px; `git status --porcelain docs/` prints nothing afterwards |
| 15 | `rm -rf apps/web/.next/dev && npm run build; echo "exit=$?"` | `exit=0`, `/travel` and `/travel/[id]` in the route list |
| 16 | `rm -rf apps/web/.next/dev; node apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"` | `exit=0`, final line equals the T8(c) baseline `OK H1-H<n>` (the H26 scenario for `/travel/[id]` still passes with the history loaded) |

**Non-vacuity.** A stub `firstTimePlaces` returning an empty map fails NP-U2 to NP-U10 and NP-P1 (they assert exact marks). One returning everything as new fails NP-U3, NP-U4 and NP-P1. A no-op wiring fails #7 and #14 (they look for the mark in rendered output). #10 fails if the task drifted into a contract, store or route. #4 fails if a mark leaks into markup where nothing is new. #8 fails if the page change broke the existing page tests.

## The tests
All fixtures fabricated: `ZQNP` names, ids bare integers in pure tests. Codes are catalog codes chosen by the test; the test asserts each chosen code is accepted by the catalog so a typo cannot make a case vacuous. "Item" below is `{id, periodStart, tab, memberIds, places, cities}`. Every case names the broken implementation it kills.

**`apps/web/lib/travel/newPlaces.test.ts` (pure, new).**

| Test id | What it asserts | Kills |
|---|---|---|
| NP-U1 | Ordering (R4) over a table: one place `NZ`, member Ann on all items, all Past. X dated `2087-06-10`. Y `2087-06-09` Past holding `NZ`: `NZ` is NOT new on X. Y `2087-06-11`: `NZ` IS new on X (a later item never counts). Y with the same `periodStart` `2087-06-10`: `NZ` is new on BOTH X and Y (tie rule). Y undated holding `NZ`: `NZ` is not new on X (undated is earliest and counts). X undated: no new place at all even when alone. Two undated items: no marks on either. Month item `2087-06-01` vs day item `2087-06-01`: tie, both new. Year item (`periodStart` `2087-01-01`) vs day `2087-03-05`: the year item is earlier, so `NZ` is not new on the day item and is new on the year item. `periodEnd` is given a misleading value on Y (ends after X starts) and changes nothing. | sorting by end date or id, `<=` for ties, undated last, a later item suppressing an earlier one |
| NP-U2 | Previous visits (R3). Y holds `NZ`, earlier than X, member shared: with `tab: 'past'` `NZ` is not new on X; with `tab: 'upcoming'` it IS new on X. A pending item (`tab: 'upcoming'` with a past date) is not a previous visit. An Upcoming X still gets its own marks. Two Upcoming items `2087-01` and `2088-01` both holding `NZ` with no Past item: `NZ` is new on BOTH. A Past item with a FUTURE date counts as a previous visit for a later X. | counting Upcoming items, calling pending items previous, dropping a went-future item |
| NP-U3 | Per member (R5, R6). Y Past `2086`, members Ann, holds `NZ`. X `2087`, members Ann + Bob, holds `NZ`: `NZ` is new on X for `[Bob]` only. X with members Ann only: no mark. X with members Bob + Cy: new for `[Bob, Cy]`. X with no members: no mark. Y with members Cy only: `NZ` is then new on X for `[Ann, Bob]` (Cy's visit does not clear theirs). Member ids come out ascending whatever the input order. | treating the household as one person, clearing for any member, unsorted ids |
| NP-U4 | What an item holds (R1). A city in state `VT` holds `state:VT`; a city in `NZ` holds `country:NZ`; a city in territory `PF` holds `territory:PF`; a typed place named inside `NZ` holds `country:NZ`. A city whose parent is country `US`, and a city or place with a code not in the catalog, hold nothing (no mark, no throw). A state `WY` on Y does NOT make `country:US` old, and a state does not make a park inside it old (X holding park `yose` is new even when Y held a state). An earlier Past item holding only a CITY in `NZ` does make `NZ` not new on X. Two entries for one identity give one mark. | cities counted as kinds, typed places ignored, US country inferred from a state, orphans throwing |
| NP-U5 | Categories (R2). A territory `PF` new on X gets `category: 'country'` and identity `territory:PF`. An item with `NZ`, `PF`, `WY`, `VT` and `yose` all new lists marks in order country (`country:NZ`, `territory:PF` by identity text), state (`state:VT`, `state:WY`), park. | territories as a fourth word, unstable order |
| NP-U6 | Summary words (R8). One country mark gives `New: 1 country`. Two give `New: 2 countries`. Two country-category marks (one a territory), two states and one park give `New: 2 countries, 2 states, 1 park`. Zero marks gives exactly `''` (not `New: 0 countries`). Only non-zero parts appear, in country, state, park order. An identity new for two members is counted once. | "New: 0 …", plural slips, per-member double counting |
| NP-U7 | Mark text (R6, R7). New for all of the item's members (including a one-member item): `New`. New for a strict subset, names `{1:'ZQNP Ann', 2:'ZQNP Bob', 3:'ZQNP Cy'}`: `New for ZQNP Bob`; two names in ascending id order `New for ZQNP Ann, ZQNP Bob`. A subset member with no name in the map is dropped; if none remain, `New`. With the category option: `New state`, `New country for ZQNP Bob`. The text never contains `null` or `undefined`. | naming everyone when all are new, id order, a missing name printing `undefined` |
| NP-U8 | Line assignment (R7), a helper over the Places box lines. An item holding catalog `NZ`, a typed place inside `NZ`, and a city in `NZ`, all new: exactly ONE mark, on the catalog line. Remove the catalog line: exactly one mark, on the first typed-or-city line in displayed order. An item with only a city in state `VT`: one mark on the city line reading `New state`. | two marks for one identity, no mark when only a city holds it |
| NP-U9 | Draft (R11). A draft with no period, an incomplete period (`start: ''`), an invalid period, or undated gives `[]` from `newPlacesForDraft` and `wouldBeNew` even when every place is unseen. A draft with a valid month period, members `[1]`, and history holding a Past earlier item with `NZ` and member 1: `wouldBeNew(..., NZ)` is `[]`; the same history with member 2 only on the history item: `[1]`. A draft with no members: `[]`. A history item with the draft's own id is ignored (editing). A history item on the same `periodStart` as the draft does not clear (tie). `wouldBeNew` for a place already on the draft returns `[]`. | unknown treated as new, the edited item clearing itself |
| NP-U10 | Slim history (R14). `newPlaceHistory(trips)` over a full `TripSummary`-shaped fixture (with name, note, budget, estimate, actual, periodLabel) returns objects whose keys are exactly `id`, `periodStart`, `tab`, `memberIds`, `places`, `cities` (the test asserts the key set), and no value anywhere equals the fixture's name, note or any money text (serialize to JSON and search for the fixture's marker strings). City entries carry no name. | leaking names or money into a client payload |
| NP-U11 | Whole-list purity (R9). `firstTimePlaces(all)` on a 6-item fixture gives, for each item, the same result whatever the input order; the input array and its objects are deep-frozen and nothing throws or changes. Running it on only the year-2087 subset gives a DIFFERENT answer for an item whose previous visit is in 2086, so the test proves the filtered call is wrong (NP-P2 mirrors this at page level). | order dependence, mutation, computing on a filtered list |
| NP-U12 | Checker self-test: the test file's own `marksOf` helper, handed a fixture where a place is new for nobody, returns `[]` and NOT `undefined`. The tie rule of NP-U1 is also asserted with a deliberately wrong expectation written `expect(...).not.toEqual(...)`, so the table is shown to bite. | a vacuous negative check |

**`apps/web/lib/travel/newPlacesUi.test.ts` (static render of the real components; new).** Mocks `next/navigation` as `travelPageUi.test.ts` does.

| Test id | What it asserts | Kills |
|---|---|---|
| NP-W1 | `TripItemsList` row for a fabricated summary whose item has new places `NZ` and `PF` (country category) and `WY` (state): the row contains one element with `data-new-summary` whose text is exactly `New: 2 countries, 1 state`. A row with nothing new has no `data-new-summary`, and its row markup is byte-identical to the same render with no history supplied. The whole output never contains `New: 0`. | summary on every row, zero line |
| NP-W2 | `TripPlacesEdit` (Places box) for an item with `NZ` (catalog) and a city in `VT`, member ids `[1,2]` with names `{1:'ZQNP Ann',2:'ZQNP Bob'}`, history making `NZ` new for both and `state:VT` new for member 2 only: the `NZ` line has `data-new-place="country:NZ"` with text `New`; the city line has `data-new-place="state:VT"` with text `New state for ZQNP Bob`; no other `data-new-place`. With no history supplied the whole markup is byte-identical to the same component rendered with the prop omitted (the test captures both). | marks on old places, wrong words |
| NP-W3 | The mark's markup: a `<span>` (not `<button>` or `<a>`), inside the line's flow, has `min-w-0` and `break-words`, has no `absolute`, `fixed`, `whitespace-nowrap`, and no `z-` class. | overflow at 390 px, absolute positioning |
| NP-W4 | `TripItemForm` (Add, `item: null`) with history, ticked member Ann, a valid month period, initial places `NZ` and `IS`, history holding a Past Ann trip with `NZ`: the `IS` chip carries `data-new-place="country:IS"` text `New`; the `NZ` chip carries none. With "No date" no chip carries a mark. With no member ticked none carries a mark. With `history` omitted the form renders byte-identically to HEAD (the existing `tripItemFormMarkup.test.ts` hashes pass unedited: #4). | marks while the period is unknown |
| NP-W5 | `TripPlaceAdder` result row renderer (the same row function `placeSearchUi.test.ts` uses, or the component driven with a test-only initial-state prop as TR1ac's PS-15 does) given a `newFor` prop: a catalog row for `IS` with one selected member and `newFor=[1]` carries `data-new-place="country:IS"` text `New`; with two selected members and `newFor=[2]` text `New for ZQNP Bob`; a city row and the "+ Add “…” as a new place…" row never carry one, even when `newFor` is given; without the prop the row markup is byte-identical to HEAD's. The row keeps `min-h-11`. | badge on city rows, badge changing row height |
| NP-W6 | Words: no rendered text on any surface contains `null`, `undefined`, `NaN`, `New: 0`, `Not new`, `First time`, `first visit`, `territor`, or a second `New` inside one mark. | stray words |
| NP-W7 | Wiring (source scan, comments stripped, as `travelPageUi.test.ts` does). `app/travel/[id]/page.tsx` calls `listTrips` for `'upcoming'` and for `'past'`, each `.catch(...)` to a fixed-line log and a `null` history; the history is passed down only through `newPlaceHistory(`; the page has no `.filter(` over the list before that call. `app/travel/page.tsx` computes marks from `list.trips` (the unfiltered list), and the scan asserts none of `itemsForWho`, `itemsForYear`, `itemsForTab`, `groupForTab` appears inside the argument of the `firstTimePlaces(` or `newPlaceHistory(` call. A fixture string that computes from `forYear` is flagged by the same scan helper (the scan bites). | computing on a filtered list |
| NP-W8 | Field and phone rules by source scan of every changed component file: every `<input>` and `<select>` still carries `text-base sm:text-sm` (AST scan as in `tripsUi.test.ts`, with its non-vacuity self-check on a bad field); no `dangerouslySetInnerHTML`, no `.reduce(`, no `confirm(`; no `useEffect` or `fetch(` added for the history. | 14 px fields, a fetch from the browser |
| NP-W9 | Source scan of `newPlaces.ts`: imports only from `@b8/contracts/*`, `@/lib/domain/trips` and `@/lib/places/*` catalog helpers (no `react`, `next/*`, `@/lib/db`, `tripsStore`, `travelStore`); no `new Date(`, `Date.now(`, `Math.random(`. | clock, db, React in the pure module |

**`apps/web/app/api/v1/travel/travelNewPlaces.test.ts` (route-handler tier, throwaway DB; new).** Calls the page functions as `travelYear.test.ts` does (mocked `pageViewer`, wrapped `listTrips`, rendered to string). Seeds the table in "The seed" above (A and B created with `went` true so they are Past although dated in the future), and starts and ends by deleting all `trips` rows.

| Test id | What it asserts | Kills |
|---|---|---|
| NP-P1 | `/travel` (All years): the summaries equal the hand-derived ones exactly: A `New: 1 country`, B `New: 1 country, 1 state`, C none, D `New: 3 countries, 1 state`, E `New: 1 country`. The member-by-member table is in a comment in the test. | wrong member-level newness, Upcoming counted as previous |
| NP-P2 | The history is not the view. `/travel?year=2087` lists only D, yet D's summary is still `New: 3 countries, 1 state` (A and B are hidden by the filter but still count). `/travel?who=<Bob>` lists B, D, E with the same summaries as NP-P1 (not narrowed to Bob). `/travel?tab=past` gives A, B, C the same strings. | marks computed on the filtered list |
| NP-P3 | A load failure injected once into `listTrips` on `/travel`: the page shows `data-list-error`, and no `data-new-summary` and no `data-new-place` appear anywhere (the add control gets no history). | a failed list read as "nothing is new" or "everything new" |
| NP-P4 | `/travel/<D>` rendered to string: the marks are exactly four, by identity and text: `country:NZ` `New for ZQNP Cy`; `country:IS` `New for ZQNP Ann, ZQNP Bob`; `territory:PF` `New`; `state:VT` (on the city line) `New state`. No mark on any other line. The recorded `listTrips` wrapper shows exactly two calls (`'upcoming'`, `'past'`) for this render. | wrong names, wrong line, a list read per line |
| NP-P5 | `/travel/<D>` with `listTrips` failing once on the upcoming read, and again (separate run) once on the past read: the page renders the item (its name present) with NO `data-new-place` anywhere and no sentence about the failure. | unknown history treated as empty |
| NP-P6 | `/travel/<C>` (undated) has no mark; `/travel/<A>` has one mark `country:NZ` `New`. The markup of an item with no new place is byte-identical with and without the history load (captured from the same render with `listTrips` failing). | marks on undated items, markup drift |

## Probe checks (acceptance #14; at 1440 px and at 390 px, touch, standalone on the 390 run)
Uses the seed above. Requests to `/api/v1/trips` are recorded as `{method, path, body}` by a `fetch` wrapper installed before page scripts.
- **PR-1** /travel: each row shows the hand-derived `data-new-summary` (A `New: 1 country`, B `New: 1 country, 1 state`, D `New: 3 countries, 1 state`, E `New: 1 country`); row C has none.
- **PR-2** /travel/D: the `[data-new-place]` set equals `country:NZ` `New for ZQNP Cy`, `country:IS` `New for ZQNP Ann, ZQNP Bob`, `territory:PF` `New`, `state:VT` `New state`, one mark per identity, none else.
- **PR-3** Add form on /travel: tick Ann only, choose month `2087-09`, open the adder, type `iceland`: the `country:IS` row carries the badge `New`. Type `zealand`: the `country:NZ` row carries none (Ann has been, via A and B). Pick `IS`: its chip carries `New` at once and no POST or PATCH is recorded. Untick Ann and tick Cy: the chip's mark disappears (C cleared it for Cy). Untick Cy and tick Bob: the mark returns. Tick "No date": every mark and badge disappears; set the month again: they return.
- **PR-4** Item page D, "+ Add place": type a catalog place that no seed item holds: its row shows `New`. Pick it: the new line has a mark at once, exactly one PATCH is recorded, and the mark is still there after the refresh settles. Remove that line (×): its mark goes with it. Remove `IS`: the remaining marks are unchanged.
- **PR-5** Item page dates: apply to D a date that puts it before B but after A (a month in `2085`): marks recompute; `NZ` becomes `New for ZQNP Bob, ZQNP Cy` (B is no longer earlier). The other marks are unchanged. Restore the date: back to PR-2's set.
- **PR-6** Add form with no member ticked: no badge, no mark; the existing `data-no-member-note` shows once a place is present.
- **PR-7** Adder regressions (TR1ac behaviours re-asserted once): Enter with text never submits the Add form (no POST), Esc with text clears the field without closing the item page adder, the list caps at 8 rows plus the typed row, every result row is at least 44 px tall at 390 px and the field's computed font-size is `16px`.
- **PR-8** 390 px only: `document.documentElement.scrollWidth <= window.innerWidth` on /travel (rows with summaries), /travel/D with a subset mark naming a member whose name is `ZQNP ` plus 30 letters, the Add form with badges and chips, and the adder open with 8 badged rows. Every `[data-new-place]` and `[data-new-summary]` has its right edge at most 390 px.
- **PR-9** 1440 px only: the same pages have no sideways scroll; a mark shares a line with its label when it fits (same `offsetTop`); no mark's bounding box intersects a date or remove control's.

## Negative controls
| # | Rule | Input that must be rejected or excluded | Asserted by |
|---|---|---|---|
| 1 | An earlier Past item clears a place; a later one does not | Y `2087-06-11` vs X `2087-06-10` (later Y must NOT clear X) | NP-U1 |
| 2 | Same date is a tie: both are new | two items on one `periodStart` both holding the place | NP-U1 |
| 3 | Undated items are never where a place is new, but do count as previous | an undated X with marks; an undated Y failing to clear a later X (C clearing IS for Cy on D) | NP-U1, NP-P1, NP-P4, NP-P6 |
| 4 | Only Past items are previous visits | an Upcoming or pending item clearing a later item (D clearing PF on E) | NP-U2, NP-P1 |
| 5 | Newness is per member | Ann's visit clearing Bob's first time (NZ on B for Bob) | NP-U3, NP-P4, PR-5 |
| 6 | An item with no members has no marks | a memberless item with places | NP-U3 |
| 7 | A city counts as its parent only; the US as a country never | a city in `country:US`; a "new city" mark; a state making the US old | NP-U4, NP-W1 |
| 8 | Territories are counted and worded as countries | the word `territor` in a mark or summary | NP-U5, NP-U6, NP-W6 |
| 9 | Nothing new shows nothing | `New: 0 …`, a `New` on a row with no new place, a changed byte of existing markup | NP-U6, NP-W1, NP-W6, #4 |
| 10 | One mark per identity | two marks for a catalog place, a typed place and a city all in `NZ` | NP-U8 |
| 11 | The history is the whole list, not the view | marks computed from a year-, who- or tab-filtered list | NP-U11, NP-W7, NP-P2 |
| 12 | Unknown is not new | an incomplete or undated draft period, no member ticked, or a failed history read drawing a mark | NP-U9, NP-P3, NP-P5, PR-3, PR-6 |
| 13 | The edited item does not clear itself | the item's stored version counted as its own previous visit | NP-U9, PR-4 |
| 14 | Adder badges only on catalog rows | a badge on a city row or the "+ Add …" row | NP-W5 |
| 15 | No names or money leave the server in the history | item name, note, budget, city name in the client payload | NP-U10 |
| 16 | No clock, no browser fetch, no db in the pure module | `new Date(`, `fetch(`, `from '@/lib/db'` | NP-W8, NP-W9, #12 |
| 17 | No contract, route, store, migration or map change | a touched frozen path | #10 |
| 18 | No existing test edited to pass | any changed `*.test.ts` in the tracked diff | #11 |
| 19 | Phone: no sideways scroll, marks wrap | a mark wider than the viewport, `whitespace-nowrap`, `absolute` | NP-W3, PR-8 |
| 20 | Fields stay 16 px | an input without `text-base sm:text-sm` | NP-W8, PR-7 |
| 21 | Public repo: no figures, no real trip places | a dollar amount, or a non-`ZQNP` item name, in a new file | #13 |

## Evidence required
- `EVIDENCE.md` in the task directory, with the T8 baselines at the top, then the output with exit codes of #1 to #16, the exact pass counts of #3 and #7, and the full-run summary of #5.
- A printed table, as computed by the code, of the marks for the seed (item, identity, member ids, text) and of the NP-U1 ordering rows.
- `PROBE OK <n> checks` at both viewports with the PROBE lines, and one PNG per viewport shrunk with `sips -Z 900` before it is read: /travel list with summaries at 390 px, and /travel/D Places box with marks at 1440 px.
- **Mutation log (BUILD.md A9/A10, run by the implementer, file restored after each; a mutation no test catches is a G2 failure):**
  - M1 `<=` instead of `<` in "earlier" (ties clear each other). Killed by NP-U1, NP-P1.
  - M2 undated treated as latest, not earliest. Killed by NP-U1, NP-P4.
  - M3 Upcoming items count as previous visits. Killed by NP-U2, NP-P1.
  - M4 newness decided for the household, not per member. Killed by NP-U3, NP-P4.
  - M5 a city ignored as a holder of its parent. Killed by NP-U4.
  - M6 a state makes `country:US` old. Killed by NP-U4.
  - M7 detection run on the year-filtered list. Killed by NP-U11, NP-P2, NP-W7.
  - M8 a failed history read treated as an empty history. Killed by NP-P3, NP-P5.
  - M9 the edited item left in its own history. Killed by NP-U9, PR-4.
  - M10 badge drawn on city rows. Killed by NP-W5.
  - M11 summary drawn with zero counts. Killed by NP-U6, NP-W1.
  - M12 an incomplete draft period treated as dated. Killed by NP-U9, PR-3.
  - M13 mark given `whitespace-nowrap`. Killed by NP-W3, PR-8.
  - M14 item name included in the slim history. Killed by NP-U10.

## Failure modes to test
- **Tie rule off by one** (`<=`): two same-day items both hold the place and neither is marked, or one is and one is not. NP-U1.
- **Ordering by end date or id**, so an overlapping earlier-starting trip is missed. NP-U1.
- **Undated item treated as latest** (the natural `null` sort), so it never clears a later trip and itself gets marks. NP-U1, NP-P4, NP-P6.
- **Upcoming or pending item counted as a visit**, so a planned trip clears a later trip; or a pending item's own marks vanish. NP-U2, NP-P1.
- **Household-level newness**: Ann's visit clears Bob's first time, or a shared-item mark names everyone when only some are new. NP-U3, NP-U7, NP-P4.
- **Compute on the filtered list** (year filter, `who`, tab, Ongoing), so marks change when the filter changes. NP-U11, NP-P2, NP-W7.
- **Cities counted as a kind**, or a US city making the United States new or old, or an orphan code throwing. NP-U4.
- **Territory given its own word** or counted apart from countries. NP-U5, NP-U6, NP-W6.
- **Empty collections**: no items, no members, no places, no history give no output, no crash, no `New: 0`. NP-U6, NP-U9, NP-P3.
- **`null` vs `0`**: a failed read drawing "nothing new" or marking everything new; an undated draft period drawing badges. NP-P3, NP-P5, NP-U9.
- **Double marks** when a catalog place, a typed place and a city all hold one identity. NP-U8.
- **Stale marks in the UI** after an inline edit (place removed or added, member toggled, dates applied). PR-3, PR-4, PR-5.
- **Badge changes the row height or the keyboard behaviour of the adder** (Enter submits, Esc closes). NP-W5, PR-7.
- **Sideways scroll at 390 px** from a long label, a long member-name mark or eight badged rows. NP-W3, PR-8.
- **Client payload leaks names or money** through the history prop. NP-U10.
- **Existing markup drifts** where nothing is new, breaking the pinned hashes. #4, NP-W1, NP-W2, NP-W4, NP-W5.
- **The item page reads the list once per line instead of once per render** (call record in NP-P4 is exactly two `listTrips` calls).
- **Existing tests edited to pass.** #11.

## Rollback
`git revert <commit>`. No migration, no stored data, no contract, no route. After the revert no mark, summary or badge appears and every page renders as at HEAD.

## Open questions, defaults taken (orchestrator may override at G0; each has a stated rule above)
1. **Upcoming items are not previous visits** (ITEM default). Consequence stated and accepted: two planned trips to the same never-visited place are both marked New, and the marks change the day a trip becomes Past. R3.
2. **A state does not make its country old, a park does not make its state old, and a state does not make `US` new or old.** The owner's three kinds are independent, as on the map chips. R1.
3. **`visitedOn` (a place's own date) is ignored**; only the item's `periodStart` orders visits (ITEM D3 talks about items). R4.
4. **The list summary is the union over members and does not name them.** On a list row "New: 1 country" may be new for one member only; the Places box on the item page says who. R8.
5. **The adder shows the badge on catalog result rows before the pick** (and the chip or line after), not only after. It reads the currently ticked members and the typed period. Cities get no badge. R12.
6. **Memberless and undated items get no marks.** R5.
7. **A typed place (PL2a, existing data) counts as its parent.** R1.
8. **On a typed-place or city line the mark names the category** (`New state`) so it is not read as "this city is new". R7.

## Amendments
None yet.

