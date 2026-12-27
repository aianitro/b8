# TR1j-travel-year-filter — Filter the Travel lists by year
**Roadmap item:** none (outside ROADMAP §5). Origin: `plan/tasks/TR1j-travel-year-filter/ITEM.md` (owner 2026-12-27, authoritative, not reopened).
**Status:** DRAFT
**Author:** spec-writer (Light tier, BUILD.md A8: G0, G2, G4 required, G3 advisory; persisted verbatim by the orchestrator, spec-writer has no Write grant)

**How figures are handled (AGENTS.md public-repo rule).** This task touches no money. Fixtures are fabricated: members `ZQTV Ann`, `ZQTV Bob`, `ZQTV Cy`, items named `ZQTV <name>`, dates far from today (2086 to 2088 for upcoming, 2019 to 2021 for past). No dollar figure is written into any tracked file.

## Goal
On `/travel`, the `year` URL parameter becomes a shared year filter with an "All years" state, and All is the default.

- **All years** (no `year`, or an empty, repeated, malformed, or out-of-range one): both the Upcoming and Past lists are unfiltered, exactly as today. The year roll-up section is NOT drawn and its data is not loaded. This replaces today's default of drawing next year's roll-up.
- **A year** (`year` is exactly four digits and 2000 to 2100): the open list keeps only items whose period overlaps that calendar year. The roll-up is drawn for that year exactly as today (same figures, same start-year counting rule, same store call).
- A **Year select** beside the Upcoming/Past tabs lets the owner choose "All years" or a year. Choosing navigates to a URL; there is no client state.
- Every link on the page that already carries `year` (the tabs, the map World/US switch, the member chips) carries the chosen year, and carries no `year` at all when All is in effect. The roll-up's ‹ › links move the shared year, so they also move the filter, and they keep `map` and `who`.
- A year with nothing in the open tab shows one plain sentence naming the year.
- The map (fills, pins, tooltips, chip counts) ignores `year` completely.

### Decisions made by this spec (ITEM.md left them open)
- **D1, All is the default view.** ITEM R1 states this as the orchestrator's default. `TravelView.year` becomes `number | null`, with `null` meaning All. `defaultRollupYear` stays in `lib/domain/trips.ts` with its own tests untouched, but `/travel` no longer calls it.
- **D2, `year` resolution.** A single string matching `^[0-9]{4}$` whose number lies in `TRIP_YEAR_MIN`..`TRIP_YEAR_MAX` (2000..2100) resolves to that number. Everything else resolves to `null`: absent, `''`, repeated (array), `' 2030'`, `'20x0'`, `'1999'`, `'2101'`, `'02030'`, `'+2030'`. Never throws, never produces an error page. A rejected value is never copied into any link. `resolveTravelYear` keeps its exported name and becomes `resolveTravelYear(raw: string | undefined): number | null`. `resolveTravelParams(params, today)` keeps its two-parameter signature and its literal call `resolveTravelParams(params, today)` in the page (three existing source-scan tests match that text, see Non-goals).
- **D3, the overlap rule.** Pure function `itemOverlapsYear(item: {periodStart: string | null; periodEnd: string | null}, year: number): boolean`. It is true iff both `periodStart` and `periodEnd` are non-null AND `periodStart <= "<year>-12-31"` AND `periodEnd >= "<year>-01-01"`. Both bounds are inclusive. These are `YYYY-MM-DD` strings compared as text. A period that is partly null (never produced by the contract, which nulls the period fields together) is treated as undated and is not in any year. An undated item is never in any year. There is no clock and no `Date` object.
  - `itemsForYear<T extends {periodStart; periodEnd}>(items: readonly T[], year: number | null): T[]` returns every item, undated ones included, in the same order when `year` is `null`. Otherwise it returns the items for which `itemOverlapsYear` is true, in the same order. It never reorders and never mutates its input.
- **D4, which years the select offers (settles ITEM R4).** `yearChoices(items, chosen): number[]`.
  - The offered years are the union, over the items of the OPEN tab AFTER the `who` focus is applied, of every calendar year in `[max(2000, startYear), min(2100, endYear)]` that the item's period touches, plus the chosen year when there is one.
  - The result is sorted descending (newest first), has no duplicates, and every value is an integer in 2000..2100.
  - An undated item adds nothing. A pre-2000 period adds nothing below 2000. A period that extends past 2100 adds nothing above 2100.
  - The chosen year is always present, even when no item touches it. Without that rule, a bookmarked empty year would show the empty-state sentence with a select that cannot show where you are.
  - "All years" is always the first option, selected when `year` is `null`.
  - Why the open tab only: only the open tab's list is loaded, and loading both lists to fill the select would add a second query for a convenience. Consequence, stated and accepted: the select never offers a year that only the other tab has. The chosen year survives switching tabs, and the empty-state sentence says so when the other tab has nothing in it.
  - Why after `who`: with a person focused, a year in which only other members travelled would be a dead choice.
- **D5, `who` composes.** A list is `groupForTab(tab, itemsForYear(itemsForWho(list.trips, who), year))`. The two filters are independent and order does not matter for the result. `groupForTab`'s order and grouping are unchanged. The "Date unknown" group is drawn exactly when `year` is `null` and there is at least one undated item, as today. While a year is chosen, the "Date unknown" heading and its items are absent.
- **D6, the Year control.** A native `<select>` with `aria-label="Year"`, rendered beside the tabs in the same row as the Upcoming/Past tabs and the Add control. The first `<option>` is `All years` (value empty). The others are the D4 years.
  - Every `<option>` carries `data-href`, the full URL that choosing it navigates to. This is a test seam. The URL is built by the page's one URL builder (`travelHref`), with the current `map`, `tab` and resolved `who`, and the option's year (no `year` for All).
  - Choosing an option navigates to its `data-href`. Nothing is kept in component state: the open year is always the URL's.
  - The `<select>` has the `data-year-filter` attribute. Its class includes `text-base sm:text-sm` (16 px below `sm`, the form-field rule) and a 44 px minimum height below `sm` (`min-h-11`). The existing static field scan TB-S5 covers it automatically if the control is in a file on its list.
  - No sideways scroll at 390 px with the tabs, the select and the Add control in one row. They wrap, they do not overflow.
  - The select is drawn on both tabs and when `year` is `null`. It is not drawn when the list failed to load (D8).
- **D7, links keep the year.**
  - `TripsTabs`, `PlacesMapSwitch` and `PlacesMembers` build their hrefs through `placesHref`/`travelHref`. Those already omit `year` unless it is a number; their `year` prop types widen to `number | null` so `null` is legal.
  - With `year` `null` no href on the page contains `year=`, `year=null`, `year=0`, `year=NaN` or `year=undefined`. The tabs, the map switch and the chips drop it.
  - With a year, the existing parameter order is kept: `map`, `tab`, `year`, `who` last.
  - The roll-up's ‹ › links are `travelHref({map, tab, year: year ± 1, who})` when given `map`/`who`, and are byte-identical to today's `/travel?tab=<tab>&year=<y>` when `TripRollup` is given only `r` and `tab` (the existing unit tests render it that way).
  - The roll-up's ‹ is absent at 2000 and › is absent at 2100, as today.
- **D8, the empty states.**
  - A year is chosen, the list loaded, and the open tab has no row after both filters: the one sentence `No upcoming items in <year>.` (Upcoming) or `No past items in <year>.` (Past), where `<year>` is the number. That is the only content of the list area. No "Date unknown" heading appears.
  - The sentence when All is in effect is unchanged: `Nothing upcoming. Add a trip to start planning.` and `Nothing in the past yet.`
  - A list that failed to load keeps its existing red sentence and never shows an empty-state sentence (null is not zero).
  - The roll-up of a chosen year with no planned items is drawn as today (`Planned (0 items)`). The empty state is about the list, not the roll-up.
- **D9, other readers of `TravelView.year`.** Verified by search: only `apps/web/app/travel/page.tsx` reads it. `/travel/[id]`, `/travel/miles`, `legacyMilesTarget`, `Sidebar` and the redirects in `next.config.ts` do not. `/trips` and `/places` redirect to `/travel` keeping their query, so `/trips?tab=past&year=2031` lands on the 2031 filter and roll-up, and a bare `/trips` lands on All years (previously next year's roll-up). The gift-surface script's H28 redirect table (`/trips?tab=past&year=2031` to `/travel?tab=past&year=2031`) is unchanged and still holds.
- **D10, the roll-up is not filtered by `who` and not shown for All.** Unchanged from today: the roll-up is the household's. Only whether it is drawn changes, and with it whether `rollup()` is called.

## Non-goals
The reviewer enforces each as a defect if present.
- **No map change.** No filter by year on the map: fills, pins (`data-pin`, `data-plan-pin`, `data-pin-row`), tooltips, chip counts, the focus view, and the `data-fill-step`/`data-visited` attributes are byte-identical for the same `who`/`map` whatever `year` is. `PlacesMap.tsx` and `lib/travel/travelMap.ts` are not edited.
- **No change to `/travel/miles` or `/travel/[id]`.** They do not read `year` and do not gain a filter. The item page's back link and post-delete push keep going to `/travel?tab=<tab>` with no year.
- **No range of years, no month filter, no search.** One year or All.
- **No change to the roll-up's rule or figures.** An item still counts in the year it starts; its budget-else-planned-items rule, `ROLLUP_FOOTNOTE`, the Travel annual budget, the gap text and `rollup(year)` are untouched. `lib/tripsStore.ts`, `lib/domain/tripBudget.ts` and `lib/domain/trips.ts` are not edited. The list uses the OVERLAP rule and the roll-up uses the START rule: these deliberately differ and the page does not reconcile them (the footnote text stays).
- **No API route, contract, migration or schema change.** Nothing under `packages/contracts/`, `migrations/`, `db/schema.sql`, `apps/web/app/api/**`. No change to `listTrips` or its SQL: the year filter is applied in the page on the list the store already returns.
- **No client-side state, `localStorage` or fetch for the year.** The URL is the only state. No `useState` holds the year, no `useEffect` reads it.
- **No second query to fill the year select.** The years come from the one list the page already loads.
- **No second URL builder.** Hrefs come from `travelHref`/`placesHref`, so the tabs, the switch, the chips, the select and the roll-up cannot disagree.
- **No new tab, no new page, no new route.**
- **No edit to an existing test**, except the two named cases in `apps/web/lib/travel/travelPage.test.ts` listed under "Tests" (their assertions encode the old default year and must change). Every other existing test must pass byte-unchanged, in particular `tripsUi.test.ts` (TripsTabs hrefs for `year: 2099` with no `map`, and the literal `const view = resolveTravelParams(params, today);`), `placesUi.test.ts` and `placesFillUi.test.ts` (the literal `resolveTravelParams(params, today)`), `travelPageUi.test.ts`, `tripBudgetUi.test.ts`, and the integration `app/api/v1/travel/travelPage.test.ts` (TB-P5 requests explicit years).
- **No wall clock.** No `new Date(` or `Date.now(` in any added line. "Today" stays Postgres's `CURRENT_DATE` read by the page, and it no longer decides a default year.
- **No gift-surface registry change.** `/travel` stays `numeric-only` in `lib/giftSurfaceRegistry.ts` and in the HTTP script's PAGES table. The only new text is a year number and fixed words. No ledger text, no item text is added to the page.
- **No new `'use client'` file beyond what the select needs.** The Year select may be a client component to navigate on change. Nothing else on the page becomes one, and the map stays a server component.

## Contracts touched
None. No file under `packages/contracts/`, no migration, no `db/schema.sql`. `TravelView.year` becomes `number | null`: `TravelView` is a page-internal type in `apps/web/lib/travel/travelPage.ts` (not in contracts), and its only consumer is the page. If the implementer finds the work cannot be done without touching contracts, that is an escalation to the orchestrator, not a licence.

## Conventions this task must honor
- **Sign:** not applicable. No amount is read, computed or formatted by new code. The roll-up's figures come from the store as text and are drawn by existing code unchanged.
- **Rounding:** not applicable.
- **Landscape + exclusions:** not applicable. No `transactions` row is read by the new code. The list is the store's list for this viewer as today, including its gift masking. `hidden` and `exclude_from_budget` do not enter.
- **Null semantics:** `year === null` means "All years", never a default year, never `0`, never `NaN`. No href, label or sentence ever contains `null`, `undefined`, `NaN` or `0000`. An undated item is not "year unknown, therefore included": it is excluded while a year is chosen and included under All. A failed list load is not an empty list.
- **Ordering:** filtering never reorders. `groupForTab` order (Upcoming: the API's order; Past: start day descending, end day descending, id descending) is unchanged. The select's years are strictly descending.
- **Time:** no JS clock. Year bounds are text comparisons of `YYYY-MM-DD`.
- **Fields and touch:** the select is `text-base sm:text-sm` and at least 44 px tall below `sm`; no sideways scroll at 390 px for any combination of `tab`, `map`, `who` and `year`. UI starts from `.claude/skills/uiux-promax/SKILL.md` (existing segmented tabs, `text-xs text-gray-400` helper text, existing field styling).
- **Next.js:** this Next.js differs from training data. Read the relevant guide in `apps/web/node_modules/next/dist/docs/` before writing the select's navigation (client navigation, `searchParams` as a Promise in a page).

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Postgres on the default local socket, able to create databases | **yes** | existing local install | `psql -d postgres -Atc "select 1"` prints `1` | filled at G0 |
| T2 | Scratch DB `b8_tr1j_throwaway` migrated to HEAD | **yes** | acceptance #8 creates it, with the same `createdb` and `node-pg-migrate up -m migrations` form as `plan/tasks/TV1-travel-unify/SPEC-TV1b.md` acceptance #5 | after #8: `psql -d b8_tr1j_throwaway -Atc "select count(*) from information_schema.tables where table_name in ('trips','trip_places','trip_members')"` prints `3` | filled at G2 |
| T3 | Integration guard accepts any DB name except the real one | **yes** | existing `apps/web/lib/testDbGuard.setup.ts` | `grep -c "app/api/v1/\*\*/\*.test.ts" apps/web/vitest.integration.config.mts` prints `1` | filled at G0 |
| T4 | Unit config collects `lib/**/*.test.ts` | **yes** | existing | `grep -c "lib/\*\*/\*.test.ts" apps/web/vitest.config.mts` prints `1` | filled at G0 |
| T5 | No iCloud-evicted files | **yes** | n/a | `find apps/web packages/contracts migrations -flags +dataless -not -path '*/node_modules/*' -not -path '*/.next/*' 2>/dev/null \| wc -l \| tr -d ' '` prints `0` | filled at G0 |
| T6 | Google Chrome for the DOM harness | **yes** | existing | `test -x "${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"; echo "exit=$?"` prints `exit=0` | filled at G0 |
| T7 | Port 3198 free, and the HTTP gift script green on HEAD (orchestrator records its final `OK H1-H<n>` line as the baseline `<N0>`) | **yes** | existing | `lsof -nP -iTCP:3198 -sTCP:LISTEN \| wc -l \| tr -d ' '` prints `0`; then `rm -rf apps/web/.next/dev; node apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"` ends `exit=0` | filled at G0 |
| T8 | Baseline unit counts on HEAD (files F0, tests N0) and integration counts for `app/api/v1/travel` and `app/api/v1/trips` | **yes** | orchestrator runs once before the implementer starts | `(cd apps/web && npx vitest run 2>&1 \| tail -n 6)` | filled at G0 |
| T9 | New seam names the new tests rely on. In `apps/web/lib/travel/travelPage.ts`: `itemOverlapsYear`, `itemsForYear`, `yearChoices`, `yearEmptySentence(tab, year)` (returns the D8 sentence), and `resolveTravelYear(raw)` returning `number \| null`. Component props: `TripsTabs` takes `year: number \| null` and an optional `years: readonly number[]`; `TripRollup` takes optional `map` and `who`; `TripItemsList` takes an optional `year: number \| null`; `PlacesMapSwitch` and `PlacesMembers` accept `year: number \| null`. Markup seams: `data-year-filter` on the select, `data-href` on each option. Names are the contract between code and tests; the implementer may add more | **yes** | implementer creates | `grep -c "export function itemOverlapsYear" apps/web/lib/travel/travelPage.ts` prints `1`; same for `itemsForYear`, `yearChoices`, `yearEmptySentence` | implementer |
| T10 | Three new test files: `apps/web/lib/travel/travelYear.test.ts` (pure, ids `TY-U1` to `TY-U7`), `apps/web/lib/travel/travelYearUi.test.ts` (static render and source scan, ids `TY-W1` to `TY-W7`), `apps/web/app/api/v1/travel/travelYear.test.ts` (route-handler tier, throwaway DB, ids `TY-P1` to `TY-P7`) | **yes** | implementer creates | `test -f` on each | implementer |
| T11 | A scratch copy of `apps/web/scripts/screenshots.mjs` OUTSIDE the repo: database `b8_tr1j_throwaway`, output in a scratch directory, never reads `DATABASE_URL` from the environment, never writes `docs/screenshots`, with assertions H1 to H8 below. Path recorded in EVIDENCE.md | **yes, implementer creates** | copy, edit | `git status --porcelain docs/` is empty after the run | implementer |
| T12 | Live Plaid, Anthropic, IMAP, SerpApi, any network host, the dev or production database, a JS wall clock | **NO** | n/a | n/a | n/a |

## Acceptance commands
All run from the repo root `/Users/andreianpilogov/Documents/b8/app`. In table cells `\|` is the Markdown escape of a plain `|`; type it as `|` in the shell. Let `U=postgresql://localhost/b8_tr1j_throwaway`.

| # | Command | Expected |
|---|---|---|
| 1 | `npx tsc --noEmit --incremental false -p apps/web; echo "exit=$?"` | `exit=0`, no other output |
| 2 | `npx eslint apps/web/app/travel/page.tsx apps/web/lib/travel/travelPage.ts apps/web/lib/places/params.ts apps/web/components/TripsTabs.tsx apps/web/components/TripRollup.tsx apps/web/components/TripItemsList.tsx apps/web/components/PlacesMembers.tsx apps/web/components/PlacesTabs.tsx apps/web/lib/travel/travelYear.test.ts apps/web/lib/travel/travelYearUi.test.ts apps/web/app/api/v1/travel/travelYear.test.ts; echo "exit=$?"` (plus every other file the diff touches, including any new Year select component) | `exit=0`, 0 errors, warnings no higher than on HEAD |
| 3 | `(cd apps/web && npx vitest run lib/travel/travelYear.test.ts; echo "exit=$?")` | `exit=0`; at least 25 tests pass; titles contain `TY-U1` to `TY-U7` |
| 4 | `(cd apps/web && npx vitest run lib/travel/travelYearUi.test.ts; echo "exit=$?")` | `exit=0`; at least 14 tests pass; titles contain `TY-W1` to `TY-W7` |
| 5 | `(cd apps/web && npx vitest run lib/travel lib/places lib/tripsUi.test.ts lib/tripBudgetUi.test.ts lib/tripSuggestUi.test.ts lib/placesUi.test.ts lib/placesFillUi.test.ts; echo "exit=$?")` | `exit=0`, no failed file. Every pre-existing file passes; in `lib/travel/travelPage.test.ts` only the two cases named under "Tests" differ from HEAD (checked by #9) |
| 6 | `(cd apps/web && npx vitest run; echo "exit=$?")` | `exit=0`; file count is `F0` + 2 and test count is `N0` + the new tests (the two edited cases keep their count). Known and not this task's: `yearEndMoves.test.ts` fails on the 1st of a month; under load some source-scan files time out once, re-run that file alone and record both runs |
| 7 | `dropdb --if-exists b8_tr1j_throwaway; createdb b8_tr1j_throwaway && (cd apps/web && DATABASE_URL=$U npx node-pg-migrate up -m ../../migrations); echo "exit=$?"` (use exactly the form of SPEC-TV1b #5 if its path form differs) | last line `exit=0`; the T2 verification prints `3` |
| 8 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/travel/travelYear.test.ts; echo "exit=$?")` | `exit=0`; at least 14 tests pass; titles contain `TY-P1` to `TY-P7` |
| 9 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/travel app/api/v1/trips; echo "exit=$?")` | `exit=0`, no failed file: the UNEDITED `travelPage.test.ts` (TB-P1 to TB-P13, including TB-P5's explicit-year roll-up cases) and the trips suites still pass |
| 10 | Changed-file allowlist: `git status --porcelain \| awk '{print $NF}' \| grep -vE '^(plan/\|apps/web/app/travel/page\.tsx$\|apps/web/lib/travel/travelPage\.ts$\|apps/web/lib/places/params\.ts$\|apps/web/components/(TripsTabs\|TripRollup\|TripItemsList\|PlacesMembers\|PlacesTabs)\.tsx$\|apps/web/components/TravelYear[A-Za-z]*\.tsx$\|apps/web/lib/travel/(travelPage\|travelYear\|travelYearUi)\.test\.ts$\|apps/web/app/api/v1/travel/travelYear\.test\.ts$)'; echo "grep-exit=$?"` | prints nothing, then `grep-exit=1` |
| 11 | Only the two named cases of the old test change: `git diff HEAD -U0 -- apps/web/lib/travel/travelPage.test.ts \| grep -E '^@@'` | every hunk header's old-side line range lies inside `it('accepts years 2000 to 2100 …')` and `it('ignores bucket and never throws on anything', …)` of `TB-U1` (currently lines 57 to 70 of HEAD); no hunk elsewhere. The orchestrator compares against `git show HEAD:apps/web/lib/travel/travelPage.test.ts` |
| 12 | Nothing frozen touched: `git diff --stat HEAD -- packages migrations db apps/web/app/api apps/web/lib/tripsStore.ts apps/web/lib/domain apps/web/lib/travel/travelMap.ts apps/web/components/PlacesMap.tsx apps/web/lib/giftSurfaceRegistry.ts apps/web/scripts apps/web/app/globals.css apps/web/next.config.ts; git status --porcelain -- packages migrations db \| wc -l \| tr -d ' '` | first command prints nothing (the new integration file is untracked, so it does not appear in a tracked diff); second prints `0` |
| 13 | No clock and no client state added: `git diff HEAD -- apps/web/app/travel apps/web/lib/travel/travelPage.ts apps/web/components/TripsTabs.tsx apps/web/components/TripRollup.tsx apps/web/components/TripItemsList.tsx \| grep -E '^\+' \| grep -vE '^\+\+\+' \| grep -nE 'new Date\(\|Date\.now\(\|localStorage\|fetch\(\|useEffect'; echo "grep-exit=$?"`; repeat for any new `TravelYear*.tsx` with `grep -nE ... < file` | `grep-exit=1` each time |
| 14 | Public-repo figure check on changed and new source files: `git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs)$' \| xargs grep -nE '[0-9]{1,3}(,[0-9]{3})+\|\$[0-9]+[.,][0-9]'; echo "grep-exit=$?"` | prints nothing, then `grep-exit=1` |
| 15 | `rm -rf apps/web/.next/dev; npm run build; echo "exit=$?"` | `exit=0`, `/travel` in the route list |
| 16 | `rm -rf apps/web/.next/dev; node <scratch harness path from T11>; echo "exit=$?"` | `exit=0`, last two lines `TRAVEL-YEAR OK desktop` and `TRAVEL-YEAR OK phone`; PNGs at 1440 and 390 px. This is a gate, not just evidence: any failed assertion prints its id and exits non-zero |
| 17 | `git status --porcelain docs/; echo "exit=$?"` after #16 | prints nothing |
| 18 | `rm -rf apps/web/.next/dev; node apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"` | `exit=0`, final line equals the baseline `OK H1-H<N0>` recorded in T7 (the gift surface, including H28's redirect rows, is unchanged) |

### The tests
All fixtures fabricated. `ZQTV` names; ids are bare integers in pure tests.

**`apps/web/lib/travel/travelYear.test.ts` (pure, new).** Every case that names an input names the broken implementation it kills.

| Test id | What it asserts | Kills |
|---|---|---|
| TY-U1 | `itemOverlapsYear` over a table with year 2031. True: day item `2031-06-10`..`2031-06-12`; month item `2031-06-01`..`2031-06-30`; year item `2031-01-01`..`2031-12-31`; a Dec-Jan span `2030-12-28`..`2031-01-03` (in 2030 AND 2031); a span `2031-12-30`..`2032-01-02` (in 2031 AND 2032); a span `2029-05-01`..`2033-05-01` (in every year between, ends included). BOUNDARIES (inclusive): ends on `2031-01-01` is in 2031; starts on `2031-12-31` is in 2031. FALSE: ends `2030-12-31` is NOT in 2031; starts `2032-01-01` is NOT in 2031; item entirely in 2019. UNDATED: `{null, null}` is in no year; `{'2031-01-01', null}` and `{null, '2031-12-31'}` are in no year (partial null is undated). Same function with year 2000 and 2100 (edges). | start-year rule (`periodStart` year only: kills Dec-Jan and the 2029-2033 span), exclusive bounds (`<`/`>`: kills the four boundary cases), undated included, off-by-one year |
| TY-U2 | `itemsForYear`: `null` returns all items including undated, same order, and not the same array object (a copy); a year keeps only overlapping items in input order (a shuffled fixture proves no re-sorting: ids `[5,1,9,2]` in, subset in the same relative order out); an empty list gives `[]`; input is not mutated (`Object.freeze` the array). | sorting inside the filter, mutation, `null` dropping undated |
| TY-U3 | `resolveTravelYear`: `'2000'`, `'2031'`, `'2100'` give numbers. `undefined`, `''`, `'1999'`, `'2101'`, `'20x0'`, `' 2030'`, `'2030 '`, `'02030'`, `'+2030'`, `'2030.0'`, `'2e3'`, `'٢٠٣٠'` (non-ASCII digits) give `null`. `resolveTravelParams({year: ['2030','2031']}, TODAY).year` is `null`. `resolveTravelParams(undefined, TODAY)` equals `{tab:'upcoming', map:'world', year:null}`. `resolveTravelParams({tab:['x'], map:['y'], year:['z'], who:['w']}, TODAY)` does not throw. With `TODAY = '2026-12-25'`, a missing `year` is `null` and NOT 2027 (the old default). | old default (next year), `Number()`/`parseInt` leniency, array accepted, `0` as All sentinel |
| TY-U4 | `yearChoices` (D4). Items on the open tab: `2031-06-01..2031-06-05`, Dec-Jan `2030-12-28..2031-01-03`, undated, pre-2000 `1998-03-01..1998-03-05`, a span `1999-12-30..2000-01-02`, a span `2099-12-30..2101-01-02`. With `chosen = null`: `[2100, 2099, 2031, 2030, 2000]`: descending, no 1998, no 1999, no 2101, the undated adds nothing, 2031 appears once. With `chosen = 2050` (no item touches it): `2050` is present and the order is still descending. With no items and `chosen = null`: `[]`. With no items and `chosen = 2031`: `[2031]`. Every returned value is an integer in 2000..2100 (assert for each). A 100-year span returns at most 101 years and no duplicates. | years outside 2000..2100, `NaN` from undated, duplicates, ascending order, chosen year missing |
| TY-U5 | `yearEmptySentence('upcoming', 2031)` is exactly `No upcoming items in 2031.`; `yearEmptySentence('past', 2031)` is exactly `No past items in 2031.`. Neither contains `null`, `undefined` or `NaN`. | wrong wording, year `0` |
| TY-U6 | `travelHref` and `rollupYearHref` with a year: `travelHref({map:'us', tab:'past', year:2031, who:3})` is `/travel?map=us&tab=past&year=2031&who=3` (unchanged). With `year: null` it is `/travel?map=us&tab=past&who=3`. With `year: undefined` the same. `travelHref({map:'world', tab:'upcoming', year:null, who:null})` is `/travel?map=world&tab=upcoming`. No call produces `year=null`, `year=0`, `year=NaN` or `year=undefined` (assert with a regex over a matrix of `year` in `[null, undefined, 2000, 2100]` and `who` in `[null, 0, 3]`). `rollupYearHref('past', 2030)` is still `/travel?tab=past&year=2030`. | `year=null` leaking into URLs |
| TY-U7 | Checker self-test: the test's own "no year in this href" helper flags `/travel?tab=past&year=null`, `/travel?year=0`, and `/travel?year=` and passes `/travel?tab=past`. | a vacuous negative check |

**`apps/web/lib/travel/travelYearUi.test.ts` (static render of the real components; new).** Mocks `next/navigation` as `travelPageUi.test.ts` does.

| Test id | What it asserts | Kills |
|---|---|---|
| TY-W1 | `TripsTabs` with `tab='past'`, `year=2031`, `map='us'`, `who=3`, `years=[2032,2031,2030]` renders a `<select data-year-filter>` with `aria-label="Year"` whose options are exactly `All years` then `2032`, `2031`, `2030` in that order; the `2031` option is `selected`. Each option's `data-href` equals `travelHref` for the same `map`, `tab` and `who` with that year (All has none: `/travel?map=us&tab=past&who=3`). With `year=null` the `All years` option is the selected one and the tabs' two hrefs contain no `year=`. | select not selected by the URL's year, All carrying a year, options reordered |
| TY-W2 | The select's tag in the markup has `text-base sm:text-sm` and a 44 px minimum-height token below `sm` (`min-h-11` or larger, named by the test), and it is not inside an `<a>`. The existing field scan (TB-S5 style) run over the new component file reports no problem and finds the select. A fixture string with a `<select className="text-sm">` is flagged (the scan bites). | 14 px select (iOS focus zoom), tiny touch target |
| TY-W3 | Existing renders unchanged: `TripsTabs` with `{tab:'upcoming', year:2099}` (no `map`, no `years`) still has `href="/travel?tab=upcoming&amp;year=2099"` and `href="/travel?tab=past&amp;year=2099"`, `data-tab="upcoming" aria-current="page"`, and draws no select. `TripRollup` with only `{r, tab:'past'}` still has hrefs `/travel?tab=past&amp;year=2030` and `/travel?tab=past&amp;year=2032` (copied from the existing test, not an edit to it). | breaking existing callers' markup |
| TY-W4 | `TripRollup` with `{r: year 2031, tab:'past', map:'us', who:3}`: ‹ href is `/travel?map=us&tab=past&year=2030&who=3`, › href is `/travel?map=us&tab=past&year=2032&who=3`. With `who: null` neither has `who=`. At `r.year = 2000` there is no ‹ link; at `2100` there is no › link. | roll-up links dropping `map`/`who`, moving the wrong direction |
| TY-W5 | `PlacesMapSwitch` and `PlacesMembers` given `year={null}`: no href contains `year=`; given `year={2031}`: every href contains `&year=2031` before `who`. | switch or chips keeping a stale year, `year=null` |
| TY-W6 | `TripItemsList` with empty `groups`, `tab='past'`, `year=2031`: the whole output's text is exactly `No past items in 2031.` and it has no `data-undated` and no `Date unknown`. With `tab='upcoming'`, `year=2031`: `No upcoming items in 2031.`. With `year=null` the old sentences `Nothing upcoming. Add a trip to start planning.` and `Nothing in the past yet.` appear byte-identical. With `year` omitted (existing callers) the same old sentences. | wrong sentence under All, year `0`/`null` printed, Date unknown shown while filtering |
| TY-W7 | Source scan of `app/travel/page.tsx` (comments stripped, as `travelPageUi.test.ts` does) and the new select file: the page contains the literal `resolveTravelParams(params, today)`; it no longer imports or calls `defaultRollupYear`; the roll-up call is conditional on `view.year` being non-null (the test parses the AST and asserts the `rollup(` call sits in a branch gated on a `view.year` `null` check, so a bare `rollup(view.year ?? 2027)` or an unconditional call fails); no `useState` and no `localStorage` holds the year; `PlacesMap.tsx` is not in the changed set. A fixture string with an unconditional `rollup(view.year)` is flagged by the same scan helper (the scan bites). | an always-on roll-up with a fallback year, client state |

**`apps/web/app/api/v1/travel/travelYear.test.ts` (route-handler tier, throwaway DB; new).** Calls the page function the way `travelPage.test.ts` does and renders the returned element. Mocks: `pageViewer`, and wrappers (as `failing(...)` does there) around `@/lib/tripsStore` `rollup` and `listTrips` that record calls and can fail once on request. The file seeds what it asserts on and starts and ends by deleting all `trips` rows (the DB is a scratch DB and the guard refuses the real name). Seed (members `ZQTV Ann`, `ZQTV Bob`, `ZQTV Cy`):
- `A` "Dec-Jan" day item `2086-12-28`..`2087-01-03`, members Ann + Bob, place JP.
- `B` "Mid 2087" month item `2087-06`, member Cy, place FR.
- `C` "Year 2086" year item `2086`, member Ann.
- `D` "Starts next" day item `2088-01-01`, member Bob.
- `E` "Undated upcoming-ish" undated, no members.
- Past tab: `P1` year item `2019`, member Ann; `P2` day item `2020-12-31`, member Bob; `P3` day item `2021-01-01`, member Cy; `P4` undated, member Ann.

| Test id | What it asserts | Kills |
|---|---|---|
| TY-P1 | No `year`: the rendered page has NO `data-rollup` attribute and no text `Planned for`; the recorded `rollup` call count is 0. With `year=2087` it has `data-rollup="2087"` and the count is 1 with argument `2087`. With `year=abc`, `year=1999`, `year=` and a repeated `year` the page is the All view (no roll-up, count 0). | roll-up hidden by CSS only (markup absent), default year still loaded, `rollup` called then discarded |
| TY-P2 | Upcoming, `year=2087`: rows are exactly `A` (the Dec-Jan item, ordered by the API order) and `B`, not `C` (2086 only), not `D` (starts 2088-01-01), not `E`. `year=2086`: `A` and `C`. `year=2088`: `D` only. `year=2087` rows are in the same relative order as in the unfiltered render. No `Date unknown` heading while a year is chosen. | start-year rule (loses A in 2087 and 2086), boundary off-by-one (D leaks into 2087), undated kept |
| TY-P3 | Past, `year=2020`: `P2` only (`2020-12-31` is in 2020; `P3` on `2021-01-01` is not). `year=2021`: `P3` only. `year=2019`: `P1`. Past with All years: `P1`, `P2`, `P3` and the `Date unknown` heading once, after the dated rows, over `P4`. `year=2019` shows no `Date unknown` heading and not `P4`. | exclusive end, undated shown under a year |
| TY-P4 | Select options. Upcoming with All: the options are `All years`, `2088`, `2087`, `2086` and no `2019`/`2020`/`2021`; the `All years` option is selected. Past with All: `All years`, `2021`, `2020`, `2019`. Upcoming with `year=2050` (no item): the options include `2050` and it is selected. With `who=<Cy>` on Upcoming: only `2087` plus the chosen year (Cy has only item `B`). Every `data-href` of every option equals the URL built from the request's `tab`, `map` (default `world`) and resolved `who`: for `?tab=past&map=us&who=<Bob>` each option's `data-href` carries `map=us`, `tab=past`, `who=<Bob>` and its own year, and the All option has no `year=`. | years from the other tab, dead years under `who`, chosen year missing, links dropping tab/map/who |
| TY-P5 | The map is untouched: for the requests `{}`, `{year:'2087'}`, `{year:'2019'}`, `{tab:'past', year:'2020'}` and `{who:<Ann>, year:'2086'}` vs `{who:<Ann>}`, the concatenated tags carrying `data-outline`, `data-pin`, `data-plan-pin` or `data-pin-row` are byte-identical for equal `who`/`map` regardless of `year`. The test first asserts that the collected set is non-empty and includes the pin of Ann at `JP` (`A`) so equality is not vacuous. | the map filtered by year, pins dropped when the list empties |
| TY-P6 | `who` composes: `year=2087&who=<Cy>` lists `B` only; `year=2087&who=<Ann>` lists `A` only; `who=<Ann>` with no year lists `A`, `C` and (Upcoming) no `E`... the memberless `E` shows only under Everyone with All years. `year=2088&who=<Cy>` is the empty state `No upcoming items in 2088.`; the roll-up for 2088 is still drawn (the roll-up is the household's and ignores `who`). | year ANDed incorrectly, roll-up filtered by `who` |
| TY-P7 | Empty vs failed. `year=2090` on Upcoming: the list area is exactly the sentence `No upcoming items in 2090.` and `2090` is in the select. A load failure injected once into `listTrips` (as the existing suite does for the map) with `year=2087`: the page renders `data-list-error` and does NOT contain `No upcoming items in 2087.`, and the select is absent. A roll-up failure injected once with `year=2087` draws no roll-up and no error text and the list still renders. | a failed load shown as "nothing in that year" |

**Edits permitted to the existing `apps/web/lib/travel/travelPage.test.ts`** (TB-U1), and only these two cases: (a) `accepts years 2000 to 2100 and defaults the rest to the year after today` becomes "accepts years 2000 to 2100 and everything else is All (null)", asserting `null` where it asserted `DEF`, and dropping the `DEF` toBe(2027) line only if `DEF` becomes unused; `resolveTravelYear(undefined, TODAY)` becomes `resolveTravelYear(undefined)` returning `null`; (b) `ignores bucket and never throws on anything` has its `toEqual({ tab: 'upcoming', map: 'world', year: DEF })` become `year: null`. No other line of that file changes; acceptance #11 checks it.

### Harness (acceptance #16)
Scratch copy of `screenshots.mjs` (T11), run once at 1440 px and once at 390 px wide with `pointer: coarse` touch emulation, against a fresh `b8_tr1j_throwaway` seeded with the same `ZQTV` fixture as TY-P (members, items A to E and P1 to P4). Every assertion reads the live DOM. The harness prints `TRAVEL-YEAR OK desktop` and `TRAVEL-YEAR OK phone` only if all hold.
- **H1 default is All.** `/travel`: no `[data-rollup]` element, no text `Planned for`; the `select[data-year-filter]` value is empty and its selected option's text is `All years`; no `a[href]` on the page contains `year=`.
- **H2 choosing a year navigates and filters.** Start at `/travel?map=us&tab=upcoming&who=<Ann>`. Programmatically choose `2087` in the real select (set the value and dispatch `change`, as a browser does). The page lands on a URL whose query has `map=us`, `tab=upcoming`, `who=<Ann>` and `year=2087`; `[data-rollup="2087"]` exists; the visible rows are exactly the seeded ones for Ann overlapping 2087 (`A`); the select's value is `2087`.
- **H3 All returns.** From H2 choose `All years`: the URL has no `year`, `map`, `tab` and `who` are kept, `[data-rollup]` is gone, and the rows are those of Ann's All view.
- **H4 roll-up links.** From `?year=2087&who=<Ann>&map=us`: the roll-up's `Next year` link href contains `year=2088`, `map=us`, `who=<Ann>`; following it lands on 2088 with the same `map` and `who`, the list narrowed to 2088, and the select showing `2088`.
- **H5 tabs, switch and chips keep the year.** At `?year=2087`: the Past tab, the World/US switch and every member chip link carry `year=2087`; at the All view none does. Following the Past tab lands on `tab=past&year=2087` and shows `No past items in 2087.`.
- **H6 empty state.** `/travel?year=2090`: the one sentence `No upcoming items in 2090.` and nothing else in the list area; no horizontal overflow.
- **H7 map unchanged.** For `/travel`, `/travel?year=2087` and `/travel?year=2019`: the count of `[data-pin]`, the count of `[data-plan-pin]`, and the sequence of `data-fill-step` values over all `[data-outline]` paths are equal across the three loads. The count of pins is non-zero (precondition).
- **H8 phone.** At 390 px with touch emulation, for `/travel`, `/travel?year=2087`, `/travel?tab=past&year=2019&who=<Ann>`, `/travel?year=2090` and `/travel?map=us&year=2087`: `document.documentElement.scrollWidth <= window.innerWidth`; the select's bounding box is at least 44 px tall; its computed `font-size` is at least 16 px; the select, the two tab links and the Add control are all inside the viewport width (right edge at most 390 px). At 1440 px the select's computed `font-size` is 14 px (`sm:text-sm`).

## Negative controls
| # | Rule | Input that must be rejected or excluded | Asserted by |
|---|---|---|---|
| 1 | A period overlaps a year only when it intersects it; a neighbour year's boundary day does not count | an item ending `2030-12-31` in 2031; an item starting `2032-01-01` in 2031; `D` (starts `2088-01-01`) under 2087; `P3` (`2021-01-01`) under 2020 | #3 TY-U1, #8 TY-P2, TY-P3 |
| 2 | A Dec-Jan item is in both years (overlap, not start-year) | `A` missing from 2087 or 2086 | #3 TY-U1, #8 TY-P2 |
| 3 | An undated item is hidden while a year is chosen and shown under All | `E` and `P4` under a year; the `Date unknown` heading under a year | #3 TY-U1, TY-U2, #8 TY-P2, TY-P3, #16 H2 |
| 4 | `year` is four digits in 2000..2100, single; all else is All, never a default year | `year=1999`, `2101`, `20x0`, ` 2030`, `02030`, a repeated `year`, an empty one | #3 TY-U3, #8 TY-P1 |
| 5 | All years draws no roll-up and does not load it | `data-rollup` or `Planned for` in the markup; any `rollup()` call | #8 TY-P1, #4 TY-W7, #16 H1 |
| 6 | The select never offers a year outside 2000..2100, never a year only the other tab has, never a duplicate | `1998`, `1999`, `2101`; `2019` on Upcoming; two `2031` options | #3 TY-U4, #8 TY-P4 |
| 7 | No href carries a junk or stale year | `year=null`, `year=0`, `year=NaN`, `year=undefined`, any `year=` under All | #3 TY-U6, TY-U7, #4 TY-W1, TY-W3, TY-W5, #16 H1, H5 |
| 8 | The roll-up's links keep `map` and `who`; the select keeps `tab`, `map` and `who` | a ‹ › or `data-href` without them | #4 TY-W1, TY-W4, #8 TY-P4, #16 H2, H4 |
| 9 | The map ignores `year` | any pin or fill changing with `year` | #8 TY-P5, #16 H7 |
| 10 | A failed list is not an empty year | `No upcoming items in 2087.` when `listTrips` failed | #8 TY-P7 |
| 11 | `who` and `year` compose; the roll-up ignores `who` | a year narrowing by `who`'s items in the roll-up; `who` ignored in the list | #8 TY-P6 |
| 12 | The filter never reorders and never drops a row inside its year | a re-sorted or shortened list | #3 TY-U2, #8 TY-P2 |
| 13 | The select is 16 px on touch, 44 px tall, no sideways scroll | `text-sm` only, `min-h-8` only, overflow | #4 TY-W2, #16 H8 |
| 14 | Existing callers and tests are unchanged | a changed href in `tripsUi.test.ts`/`travelPageUi.test.ts` renders; edited tests beyond the two named | #5, #9, #11 |
| 15 | No contract, schema, route, store, domain or map change; no clock; no client state | any diff in those paths | #10, #12, #13, #4 TY-W7 |
| 16 | Public repo: no figures in tracked files | a dollar amount or thousands-separated number in a new file | #14 |

## Evidence required
- `EVIDENCE.md` in the task directory: the output (with exit codes) of #1 to #18; the exact pass counts of #3, #4, #8 and #9; the full-run summary of #6; the scratch harness path; both PNG paths (desktop 1440 and phone 390), each shrunk with `sips -Z 900` before viewing: the All view with the select beside the tabs, a chosen year with the roll-up and a narrowed list, and the empty-state sentence.
- A printed table of `yearChoices` for the TY-U4 fixture and of `itemOverlapsYear` for the TY-U1 boundary rows, as computed by the code.
- **Mutation log (BUILD.md A9/A10).** Each mutation applied to one file, the named test shown failing, the file restored. A mutation no test catches is a G2 failure.
  - M1: overlap uses the START year only. Killed by TY-U1, TY-P2.
  - M2: overlap bounds exclusive (`<`/`>`). Killed by TY-U1, TY-P2, TY-P3.
  - M3: `itemsForYear` keeps undated items when a year is chosen. Killed by TY-U1, TY-P2, TY-P3.
  - M4: a missing `year` resolves to next year again (`defaultRollupYear`). Killed by TY-U3, TY-P1, H1.
  - M5: the roll-up is hidden with a CSS class but still in the markup. Killed by TY-P1, TY-W7.
  - M6: the map's visits are filtered by year. Killed by TY-P5, H7.
  - M7: the tab links drop `year` (or All keeps `year=`). Killed by TY-W1, TY-W5, H5.
  - M8: the roll-up links drop `who`/`map`. Killed by TY-W4, H4.
  - M9: `yearChoices` includes years below 2000 or `NaN` for undated. Killed by TY-U4.
  - M10: `yearChoices` built from both tabs. Killed by TY-P4.
  - M11: a failed list renders the empty sentence. Killed by TY-P7.
  - M12: the select font reverted to `text-sm`. Killed by TY-W2, H8.
  - M13: `resolveTravelYear` accepts a repeated `year` (takes the first). Killed by TY-U3, TY-P1.
  - M14: the `who` filter applied after the year filter but `who` dropped from `data-href`. Killed by TY-P4, H2.

## Failure modes to test
- **Start-year rule copied from the roll-up into the list**, so a Dec-Jan trip vanishes from one of its two years: TY-U1, TY-P2.
- **Off-by-one on the year boundary** (`<` for `<=`, `2031-12-31` against `2032-01-01`): TY-U1, TY-P2, TY-P3.
- **Undated item shown or counted under a year, or "Date unknown" heading left drawn over an empty group:** TY-P2, TY-P3, TY-W6.
- **`null` rendered as a year** (`year=null`, `in null`, `year=0`): TY-U6, TY-W5, TY-W6.
- **Old default survives** (next year's roll-up still loaded for a bare `/travel`): TY-U3, TY-P1.
- **Roll-up drawn for a year the URL did not ask for, or hidden under CSS:** TY-P1, TY-W7.
- **Failed load reads as "No items in 2087":** TY-P7.
- **Select offers years of the wrong tab, pre-2000, post-2100, duplicates, ascending order, or omits the chosen year:** TY-U4, TY-P4.
- **Select navigation loses `tab`, `map` or `who`; or All keeps the old year:** TY-W1, TY-P4, H2, H3.
- **Chip or map-switch links keep a stale year after All is chosen:** TY-W5, H5.
- **The roll-up's ‹ › links drop `who`/`map`, or go the wrong way, or show › at 2100:** TY-W4, H4.
- **`TravelView.year` is `null` and a caller still does arithmetic on it** (`view.year + 1`, `rollup(null)`): `tsc` (acceptance #1) and TY-P1.
- **A repeated or array `year` parsed by its first value:** TY-U3.
- **Sort changes while filtering** (Past order, Upcoming API order): TY-U2, TY-P2.
- **A pending "Did you go?" item with a past date on Upcoming is filtered out of its own year:** covered by the overlap rule on its dates; TY-P2 includes `A` with dates that stay in the future, and the implementer must additionally pin one pending item (`needsConfirm`, `2024-03`) in TY-P2 under `year=2024` on Upcoming (it must be listed) and under `year=2025` (must not be).
- **Map markup changes with `year`** (pins dropped when the list empties, chip counts recomputed): TY-P5, H7.
- **Select 14 px or under 44 px, sideways scroll with tabs + select + Add in one row at 390 px:** TY-W2, H8.
- **Existing tests edited to pass** (beyond the two named TB-U1 cases): acceptance #9, #11.
- **Second URL builder drifting from `travelHref`:** TY-W1 and TY-P4 compare each option's `data-href` with the builder's output for the same inputs.
- **Select rendered when the list failed to load, or the select shows years from a stale list:** TY-P7.

## Rollback
Revert the commit. No migration, no schema change, no stored data, no contract. After the revert `/travel` again defaults to next year's roll-up and ignores `year` for the lists; old bookmarks (`/travel?tab=past&year=2031`) keep working because the parameter already existed.

## Open questions, defaults taken (orchestrator may override at G0)
1. **Default view is All years** (ITEM R1's default). Alternative: default to the current year; rejected because ITEM says All hides the roll-up and the owner's phrase was "All years state".
2. **Which years the select offers (D4).** Every year the open tab's items (after `who`) touch, plus the chosen year, newest first. Alternative rejected: a fixed window (this year +/- N), which would offer empty years and hide old ones.
3. **Roll-up ‹ › keep `map` and `who`** (ITEM says "should"); the existing two-argument form is unchanged for existing callers.
4. **Empty-state sentence** is `No upcoming items in <year>.` / `No past items in <year>.` Alternative wording is cosmetic; the sentence is pinned so the tests can assert it.
5. **The Year select may be a small client component** (navigates on change). A no-JS form submit is allowed instead if it satisfies every option `data-href` and H2/H3.
6. **The item page's back link drops the year** (non-goal): returning from `/travel/<id>` lands on the tab with All years.

## Amendments
- **A0 (orchestrator, G0, 2026-12-27).** (1) An undated item is never on Upcoming: `tripIsPast` (packages/contracts/travel.ts) makes every undated, non-pending item Past. Seed `E` is therefore a PAST item (in the Past "Date unknown" group with `P4`), not an Upcoming one. Read TY-P2/TY-P3/TY-P6/H2 accordingly: Upcoming never lists `E`; the assertion "memberless `E` shows only under Everyone with All years" is checked on the Past tab. TY-P4's Upcoming year list is unaffected. (2) T7 and T8 baselines (gift-script final line `OK H1-H<N0>`, unit file/test counts `F0`/`N0`) are measured by the implementer on the untouched HEAD tree BEFORE the first edit and recorded at the top of EVIDENCE.md. (3) Open-question defaults 1 to 6 accepted; default 1 (All years by default) was stated to the owner on 2026-12-27.
- **A1 (orchestrator, G2 return, 2026-12-27).** D7 (roll-up links keep `who`) contradicts the unedited TB-P5 case `counts the dated items starting in the year, never the undated one, whatever the who` (`app/api/v1/travel/travelPage.test.ts`), which compared the focused roll-up section byte for byte with the unfocused one. D7 stands. The last assertion of that one case may change to: the focused section with its `&amp;who=<id>` removed equals the unfocused section, which keeps its intent (the roll-up's figures and words ignore `who`). No other line of that file changes.
