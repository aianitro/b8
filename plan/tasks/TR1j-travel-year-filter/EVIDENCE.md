# TR1j-travel-year-filter — evidence bundle (implementer)

Written by the implementer on 2026-12-27. Every block below is the command's output captured to a file and pasted
verbatim (long vitest runs are shown as their summary lines; the full logs are in the session scratchpad
`/private/tmp/claude-501/s/839491972174/scratchpad/ev/`). No money figure appears in this file.

## Headline

- **#9 FAILS.** One existing integration case, `TB-P5 > counts the dated items starting in the year, never the undated
  one, whatever the who` (`app/api/v1/travel/travelPage.test.ts:309`), fails. It asserts that the roll-up section rendered
  for `?year=2087&who=<Cy>` contains, byte for byte, the roll-up section rendered for `?year=2087`. SPEC D7 (and TY-W4,
  H4, M8) requires the roll-up's ‹ › links to carry `who`, so the two sections necessarily differ in their two hrefs
  (`…&year=2086&who=<Cy>` against `…&year=2086`). The spec also forbids editing that test (Non-goals, #9, #11). The two
  requirements cannot both hold: this is a spec contradiction, not an implementation defect, and it needs an orchestrator
  decision. Options: (a) amend to permit editing TB-P5's line 309 (for example comparing the section with its hrefs
  stripped, or only its figures and text); or (b) drop `who` from the roll-up links (D7 and ITEM R5 say "should"), which
  would also change TY-W4, H4 and M8. The implementation follows D7 as written; nothing was worked around.
- Every other acceptance command passes as specified. All fourteen mutations (plus one extra, M7b) are killed.

## Baselines (A0 (2): measured on untouched HEAD `d7e862e` before the first edit)

T8, unit run on HEAD (finished before any file was edited): **F0 = 185 files, N0 = 2527 tests.**

```
 Test Files  185 passed (185)
      Tests  2527 passed (2527)
exit=0
```

T7, gift-surface script on HEAD: **`OK H1-H28`**, so `<N0>` = 28.

```
OK H1-H28
exit=0
```

Honesty note on T7: the script was started on the untouched tree, but it runs a live `next dev` for several minutes and
my first source edits landed while it was still running. Its result (`OK H1-H28`) is the same line #18 reports on the
finished tree below, and the H-line count did not change.

T1 (psql), T5 (dataless files: 0) and the port check were recorded by the orchestrator at G0; T5 and port 3198 were
re-checked before starting (`0`, `0`).

## Acceptance commands

### #1 tsc
```
$ npx tsc --noEmit --incremental false -p apps/web; echo "exit=$?"
exit=0
```

### #2 eslint
Deviation (allowed by the row's "plus every other file the diff touches"): the list also names the new
`apps/web/components/TravelYearSelect.tsx` and the edited `apps/web/lib/travel/travelPage.test.ts`. Zero errors, zero
warnings; the one line is eslint-config-next's notice that there is no `pages/` directory, which every run prints.
```
$ npx eslint apps/web/app/travel/page.tsx apps/web/lib/travel/travelPage.ts apps/web/lib/places/params.ts apps/web/components/TripsTabs.tsx apps/web/components/TripRollup.tsx apps/web/components/TripItemsList.tsx apps/web/components/PlacesMembers.tsx apps/web/components/PlacesTabs.tsx apps/web/lib/travel/travelYear.test.ts apps/web/lib/travel/travelYearUi.test.ts apps/web/app/api/v1/travel/travelYear.test.ts apps/web/components/TravelYearSelect.tsx apps/web/lib/travel/travelPage.test.ts; echo "exit=$?"
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0
```

### #3 pure tests (39 pass; describe titles TY-U1 to TY-U7)
```
 Test Files  1 passed (1)
      Tests  39 passed (39)
   Start at  14:07:31
   Duration  225ms (transform 50%, import 42%, tests 6%, worker 2%)
exit=0
```

### #4 static render and source scan (22 pass; describe titles TY-W1 to TY-W7)
```
 Test Files  1 passed (1)
      Tests  22 passed (22)
   Start at  14:15:18
   Duration  513ms (import 51%, transform 39%, tests 10%)
exit=0
```

### #5 travel, places and trips UI files (19 files, 275 tests, no failure)
```
      Tests  275 passed (275)
   Start at  14:15:19
   Duration  1.65s (import 44%, tests 28%, transform 26%, worker 1%)
  Transform  transforming modules took 2.12s · 26% of tracked time, re-done on every run
             persist transforms across runs with fsModuleCache: true
             learn more: https://vitest.dev/guide/improving-performance#caching-between-reruns
exit=0
```
`lib/travel/travelPage.test.ts` differs from HEAD only in the two named TB-U1 cases (see #11).

### #6 full unit run: 187 files = F0 + 2, 2588 tests = N0 + 61 new (39 TY-U + 22 TY-W); the two edited cases keep their count
```
 Test Files  187 passed (187)
      Tests  2588 passed (2588)
   Start at  14:15:21
   Duration  14.20s (tests 51%, import 36%, transform 11%, worker 1%)
    Isolate  187 workers spawned · ~169ms startup each (spawn + environment, per file)
             at least ~4.35s faster with isolate: false — reuses workers across files instead of one per file
exit=0
```
No `yearEndMoves.test.ts` failure (today is not the 1st) and no source-scan timeout in this run.

### #7 scratch database
Run exactly as written in the spec (from `apps/web`, `-m ../../migrations`); it worked, so the SPEC-TV1b form was not needed.
```
$ dropdb --if-exists b8_tr1j_throwaway; createdb b8_tr1j_throwaway && (cd apps/web && DATABASE_URL=$U npx node-pg-migrate up -m ../../migrations); echo "exit=$?"
Migrations complete!
exit=0
$ psql -d b8_tr1j_throwaway -Atc "select count(*) from information_schema.tables where table_name in ('trips','trip_places','trip_members')"
3
```

### #8 new integration file (22 pass; describe titles TY-P1 to TY-P7)
```
 Test Files  1 passed (1)
      Tests  22 passed (22)
   Start at  14:15:36
   Duration  1.61s (tests 60%, transform 20%, import 19%)
exit=0
```

### #9 travel and trips integration suites: **FAIL (1 of 257)**, see the headline
```
     × counts the dated items starting in the year, never the undated one, whatever the who 52ms
 FAIL  app/api/v1/travel/travelPage.test.ts > TB-P5: the roll-up > counts the dated items starting in the year, never the undated one, whatever the who
AssertionError: expected '<div class="p-4 sm:p-8 max-w-5xl mx-a…' to contain 'data-rollup="2087" aria-label="Year r…'
 ❯ app/api/v1/travel/travelPage.test.ts:309:61
 Test Files  1 failed | 9 passed (10)
      Tests  1 failed | 256 passed (257)
exit=1
```
Every other file passes (9 of 10 files; 256 tests), including the trips suites and TB-P1 to TB-P13 apart from the one
TB-P5 case.

### #10 changed-file allowlist
```
grep-exit=1
```

### #11 hunks of the old test
```
@@ -57 +57 @@ describe('TB-U1: the URL parameters (Q1)', () => {
@@ -62 +62 @@ describe('TB-U1: the URL parameters (Q1)', () => {
@@ -64 +64 @@ describe('TB-U1: the URL parameters (Q1)', () => {
@@ -68 +68 @@ describe('TB-U1: the URL parameters (Q1)', () => {
```
All four hunks (old lines 57, 62, 64, 68) lie inside HEAD lines 57 to 70, the two named TB-U1 cases. Case (a) keeps the
line `expect(DEF).toBe(2027);`: `DEF` is declared outside the two cases (line 35), so dropping its last use would leave
an unused constant whose removal is outside the permitted hunks.

### #12 frozen paths
```
0
```
(The diff stat printed nothing; the second command printed `0`.)

### #13 no clock, no client state
```
grep-exit=1
grep-exit=1
```

### #14 public-repo figure check
```
grep-exit=1
```

### #15 production build (`/travel` in the route list)
```
├ ƒ /api/v1/travel/map
├ ƒ /travel
├ ƒ /travel/[id]
└ ƒ /travel/miles
exit=0
```

### #16 DOM harness
Scratch harness: `/private/tmp/claude-501/s/839491972174/scratchpad/harness/travel-year.mjs` (outside the repo).
```
$ rm -rf apps/web/.next/dev; node /private/tmp/claude-501/s/839491972174/scratchpad/harness/travel-year.mjs; echo "exit=$?"
H1 PASS {"rollup":false,"planned":false,"value":"","label":"All years","yearLinks":[],"font":"14px"}
  shot /private/tmp/claude-501/s/839491972174/scratchpad/shots/desktop-all.png
H2 PASS query {"map":"us","tab":"upcoming","year":"2087","who":"1"} rows [1]
  shot /private/tmp/claude-501/s/839491972174/scratchpad/shots/desktop-2087-ann.png
H3 PASS query {"map":"us","tab":"upcoming","who":"1"} rows [3,1]
H4 PASS next /travel?map=us&tab=upcoming&year=2088&who=1, landed {"map":"us","tab":"upcoming","year":"2088","who":"1"} rows []
H5 PASS 7 links carry year=2087, 7 carry none at All; Past tab landed {"map":"world","tab":"past","year":"2087"}
H6 PASS {"sentences":1,"rows":0,"items":false,"undated":false,"overflow":false}
  shot /private/tmp/claude-501/s/839491972174/scratchpad/shots/desktop-2090-empty.png
H7 PASS pins 2, plan pins 3, 189 outline fill steps equal across 3 loads
  shot /private/tmp/claude-501/s/839491972174/scratchpad/shots/desktop-2087-roll.png
TRAVEL-YEAR OK desktop
H8 PASS /travel {"scroll":390,"inner":390,"selectH":44,"font":16,"rights":[113,110.5,205,374],"coarse":true}
  shot /private/tmp/claude-501/s/839491972174/scratchpad/shots/phone-all.png
H8 PASS /travel?year=2087 {"scroll":390,"inner":390,"selectH":44,"font":16,"rights":[113,110.5,205,374],"coarse":true}
  shot /private/tmp/claude-501/s/839491972174/scratchpad/shots/phone-2087.png
H8 PASS /travel?tab=past&year=2019&who=1 {"scroll":390,"inner":390,"selectH":44,"font":16,"rights":[113,110.5,205,374],"coarse":true}
H8 PASS /travel?year=2090 {"scroll":390,"inner":390,"selectH":44,"font":16,"rights":[113,110.5,205,374],"coarse":true}
  shot /private/tmp/claude-501/s/839491972174/scratchpad/shots/phone-2090-empty.png
H8 PASS /travel?map=us&year=2087 {"scroll":390,"inner":390,"selectH":44,"font":16,"rights":[113,110.5,205,374],"coarse":true}
TRAVEL-YEAR OK phone
exit=0
```
Harness deviations, each to stay inside the frozen surface:
- The dev server listens on `localhost:3197` and the browser loads `http://localhost:3197`. Loading it as `127.0.0.1`
  needs `allowedDevOrigins` in `next.config.ts`, which #12 freezes; on `localhost` the page hydrates with no config
  change (the hydration wait checks React's props on the select before any assertion).
- Touch emulation plus the `pointer: coarse` media feature at 390 px (the 16 px field rule in `globals.css` keys on it).
- The seed is the TY-P fixture plus a country on two past items (`P1` IT, `P2` ES), so H7 has filled pins and filled
  regions as well as hollow plan pins. The integration file seeds the same two places for the same reason (see M6).
- At 390 px the select wraps to a second line under the tabs and the Add control stays at the right edge (H8: right
  edges 113, 110.5, 205 and 374 px, no sideways scroll). The Add control is vertically centred across the two lines
  because `TripItemAddControl`'s row is `items-center`; that file is outside the allowlist and was not changed.

PNG paths (full size; only the two marked were shrunk with `sips -Z 900` and viewed):
- `/private/tmp/claude-501/s/839491972174/scratchpad/shots/desktop-all.png` (1440, All years, select beside the tabs)
- `/private/tmp/claude-501/s/839491972174/scratchpad/shots/desktop-2087-ann.png` (1440, 2087 chosen for Ann; viewed as `desktop-2087-ann-s.png`)
- `/private/tmp/claude-501/s/839491972174/scratchpad/shots/desktop-2087-roll.png` (1440)
- `/private/tmp/claude-501/s/839491972174/scratchpad/shots/desktop-2090-empty.png` (1440, empty-state sentence)
- `/private/tmp/claude-501/s/839491972174/scratchpad/shots/phone-all.png` (390, All years)
- `/private/tmp/claude-501/s/839491972174/scratchpad/shots/phone-2087.png` (390, roll-up and narrowed list; viewed as `phone-2087-s.png`)
- `/private/tmp/claude-501/s/839491972174/scratchpad/shots/phone-2090-empty.png` (390, empty-state sentence)

### #17 docs untouched
```
$ git status --porcelain docs/; echo "exit=$?"
exit=0
```

### #18 gift-surface script (final line equals the T7 baseline)
```
$ rm -rf apps/web/.next/dev; node apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"
H28 PASS 9 URLs answer 200 with no Location; /travel/miles?tab=trips shows Bookings; /travel links Nights & Miles and draws the seeded item's filled pin
OK H1-H28
exit=0
```

## Tables computed by the code
Printed by `/private/tmp/claude-501/s/839491972174/scratchpad/harness/tables.ts` (run with `npx tsx`), importing the real
`lib/travel/travelPage.ts`:
```
itemOverlapsYear, year 2031 (TY-U1 boundary rows):
  2030-11-01 .. 2031-01-01  true
  2031-12-31 .. 2032-01-05  true
  2030-12-01 .. 2030-12-31  false
  2032-01-01 .. 2032-01-03  false
  2030-12-28 .. 2031-01-03  true
  2031-12-30 .. 2032-01-02  true
  2029-05-01 .. 2033-05-01  true
  null       .. null        false
  2031-01-01 .. null        false
  null       .. 2031-12-31  false
yearChoices, TY-U4 fixture:
  chosen null  [2100,2099,2031,2030,2000]
  chosen 2050  [2100,2099,2050,2031,2030,2000]
  chosen 2031  [2100,2099,2031,2030,2000]
  no items, chosen null  []
  no items, chosen 2031  [2031]
```

## Mutation log (BUILD.md A9/A10)
Runner: `/private/tmp/claude-501/s/839491972174/scratchpad/harness/mutate.py`. Each mutation is one textual replacement
in one file, the named suites are run, and the file is written back and compared byte for byte (`restored`). The unit
suites ran under `vitest.config.mts`; the integration file against `b8_tr1j_throwaway`. The DOM harness was NOT re-run
per mutation (H1, H2, H4, H5, H7, H8 are listed by the spec as additional killers; each mutation is killed by a vitest
case without them).

| Mutation | Change | Killed by |
|---|---|---|
| M1 | overlap by start year only | TY-U1 (6 cases), TY-U2, TY-P2, TY-P6, TY-P7 |
| M2 | exclusive bounds | TY-U1 (5 cases), TY-P2, TY-P3 |
| M3 | `itemsForYear` keeps undated under a year | TY-U2, TY-P3, TY-P6 (not TY-U1 as the spec lists: TY-U1 tests `itemOverlapsYear`, which M3 does not touch) |
| M4 | missing year falls back to `defaultRollupYear` | TY-U3, TY-P1, TY-P2, TY-P3, TY-P4, TY-P6 |
| M5 | roll-up always loaded (`rollup(view.year ?? 2027)`), only hidden | TY-W7, TY-P1 |
| M6 | map visits filtered by year | TY-P5 (after adding the two past places to the seed: the first run, with no visited place seeded, SURVIVED; see below) |
| M7 | tab links drop `year` | TY-W1 (new case "keeps the chosen year in both tab links") |
| M7b | (extra) `placesHref` writes `year=` unconditionally, so All keeps `year=` | TY-U6, TY-W1, TY-W5 |
| M8 | roll-up links drop `map`/`who` | TY-W4 |
| M9 | `yearChoices` without the 2000 floor | TY-U4 |
| M10 | `yearChoices` built from both tabs | TY-P4 |
| M11 | failed list also renders the empty sentence | TY-P7 |
| M12 | select font `text-sm` only | TY-W2 |
| M13 | repeated `year` takes its first value | TY-U3, TY-P1 |
| M14 | `who` dropped from the options' `data-href` | TY-W1, TY-P4 |

Two test additions came out of the log. M6 first survived: the integration seed had no visited place, so filtering the
map's visits changed no tag. `TY-P5` now seeds IT and ES on two past items and asserts a filled IT pin and a non-zero IT
fill step before comparing, and the rerun is killed. M7 (on the `map`-given path of `TripsTabs`) was covered only by H5,
so TY-W1 gained a case asserting both tab links carry `year=2031`.

Runner output (verbatim):
```
M1 [lib/travel/travelYear.test.ts] exit=1 Tests  7 failed | 32 passed (39)
    killed-by: TY-U1: itemOverlapsYear is the inclusive overlap rule > counts a 2029-2033 span in every year between, ends included
    killed-by: TY-U1: itemOverlapsYear is the inclusive overlap rule > counts a Dec-Jan item in both of its years and in no other
    killed-by: TY-U1: itemOverlapsYear is the inclusive overlap rule > keeps a Dec-Jan span into the year (kills the start-year rule)
    killed-by: TY-U1: itemOverlapsYear is the inclusive overlap rule > keeps a ends on 1 January (kills an exclusive end bound)
    killed-by: TY-U1: itemOverlapsYear is the inclusive overlap rule > keeps a multi-year span covering the year (kills the start-year rule)
    killed-by: TY-U1: itemOverlapsYear is the inclusive overlap rule > works at the 2000 and 2100 edges (no off-by-one year)
    killed-by: TY-U2: itemsForYear filters without sorting or mutating > keeps only the overlapping items, in input order (ids 5 then 2, not re
M1 [.integration.config.mts app/api/v1/travel/travelYear.test.ts] exit=1 Tests  3 failed | 19 passed (22)
    killed-by: TY-P2: the Upcoming list keeps the items overlapping the year > keeps A and B in 2087, in the unfiltered order, and never C, D or E
    killed-by: TY-P6: who and year compose; the roll-up ignores who > ANDs the two filters
    killed-by: TY-P7: an empty year is not a failed load > draws no roll-up and no error when the roll-up fails, and still lists
M1 restored
M2 [lib/travel/travelYear.test.ts] exit=1 Tests  5 failed | 34 passed (39)
    killed-by: TY-U1: itemOverlapsYear is the inclusive overlap rule > keeps a ends on 1 January (kills an exclusive end bound)
    killed-by: TY-U1: itemOverlapsYear is the inclusive overlap rule > keeps a starts on 31 December (kills an exclusive start bound)
    killed-by: TY-U1: itemOverlapsYear is the inclusive overlap rule > keeps a the one day 1 January
    killed-by: TY-U1: itemOverlapsYear is the inclusive overlap rule > keeps a the one day 31 December
    killed-by: TY-U1: itemOverlapsYear is the inclusive overlap rule > works at the 2000 and 2100 edges (no off-by-one year)
M2 [.integration.config.mts app/api/v1/travel/travelYear.test.ts] exit=1 Tests  2 failed | 20 passed (22)
    killed-by: TY-P2: the Upcoming list keeps the items overlapping the year > keeps A and C in 2086, and D alone in 2088
    killed-by: TY-P3: the Past list keeps the year boundaries and hides the undated > keeps P2 alone in 2020, P3 alone in 2021 and P1 alone in 2019
M2 restored
M3 [lib/travel/travelYear.test.ts] exit=1 Tests  2 failed | 37 passed (39)
    killed-by: TY-U2: itemsForYear filters without sorting or mutating > drops the undated item while a year is chosen
    killed-by: TY-U2: itemsForYear filters without sorting or mutating > keeps only the overlapping items, in input order (ids 5 then 2, not re
M3 [.integration.config.mts app/api/v1/travel/travelYear.test.ts] exit=1 Tests  3 failed | 19 passed (22)
    killed-by: TY-P3: the Past list keeps the year boundaries and hides the undated > keeps P2 alone in 2020, P3 alone in 2021 and P1 alone in 2019
    killed-by: TY-P3: the Past list keeps the year boundaries and hides the undated > shows no Date unknown heading and no undated row under a year
    killed-by: TY-P6: who and year compose; the roll-up ignores who > shows the memberless E only for Everyone with All years (on Past)
M3 restored
M4 [lib/travel/travelYear.test.ts] exit=1 Tests  2 failed | 37 passed (39)
    killed-by: TY-U3: the year parameter resolves to a number or to All (null) > defaults to All, not to the year after today (the old default)
    killed-by: TY-U3: the year parameter resolves to a number or to All (null) > makes a repeated year null rather than taking its first value
M4 [.integration.config.mts app/api/v1/travel/travelYear.test.ts] exit=1 Tests  12 failed | 10 passed (22)
    killed-by: TY-P1: All years draws and loads no roll-up > has no roll-up and no rollup() call with no year
    killed-by: TY-P1: All years draws and loads no roll-up > treats an invalid, empty or repeated year as All years
    killed-by: TY-P2: the Upcoming list keeps the items overlapping the year > keeps A and B in 2087, in the unfiltered order, and never C, D or E
    killed-by: TY-P2: the Upcoming list keeps the items overlapping the year > keeps A and C in 2086, and D alone in 2088
    killed-by: TY-P2: the Upcoming list keeps the items overlapping the year > lists a pending past-dated item on Upcoming in its own year only
    killed-by: TY-P3: the Past list keeps the year boundaries and hides the undated > lists every dated row, then one Date unknown heading over the undated,
    killed-by: TY-P4: the Year select offers the open tab's years > gives every option the request's tab, map and who, and its own year
    killed-by: TY-P4: the Year select offers the open tab's years > offers 2021, 2020, 2019 on Past
    killed-by: TY-P4: the Year select offers the open tab's years > offers 2088, 2087, 2086 on Upcoming with All selected, and no past yea
    killed-by: TY-P4: the Year select offers the open tab's years > offers only the focused person's years
    killed-by: TY-P6: who and year compose; the roll-up ignores who > ANDs the two filters
    killed-by: TY-P6: who and year compose; the roll-up ignores who > shows the memberless E only for Everyone with All years (on Past)
M4 restored
M5 [lib/travel/travelYearUi.test.ts] exit=1 Tests  1 failed | 21 passed (22)
    killed-by: TY-W7: the page loads the roll-up only for a year, and keeps no year in client state > calls rollup( exactly once, on the non-null branch of a view.year chec
M5 [.integration.config.mts app/api/v1/travel/travelYear.test.ts] exit=1 Tests  2 failed | 20 passed (22)
    killed-by: TY-P1: All years draws and loads no roll-up > has no roll-up and no rollup() call with no year
    killed-by: TY-P1: All years draws and loads no roll-up > treats an invalid, empty or repeated year as All years
M5 restored
M6 [.integration.config.mts app/api/v1/travel/travelYear.test.ts] exit=0 Tests  22 passed (22)
    SURVIVED this run
M6 restored
M7 [lib/travel/travelYearUi.test.ts] exit=1 Tests  1 failed | 21 passed (22)
    killed-by: TY-W1: the Year select beside the tabs > keeps the chosen year in both tab links
M7 restored
M7b [ib/travel/travelYear.test.ts lib/travel/travelYearUi.test.ts] exit=1 Tests  5 failed | 56 passed (61)
    killed-by: TY-U6: the URLs carry a year only when there is one > keeps the TV1b URL with a year and drops year for null or undefined
    killed-by: TY-U6: the URLs carry a year only when there is one > never writes a junk year over the whole matrix
    killed-by: TY-W1: the Year select beside the tabs > gives every option the builder's URL for the same map, tab and who, wi
    killed-by: TY-W1: the Year select beside the tabs > selects All years and keeps year out of the tab links when the year is
    killed-by: TY-W5: the map switch and the chips carry the year only when there is one > writes no year at all for null
M7b restored
M8 [lib/travel/travelYearUi.test.ts] exit=1 Tests  3 failed | 19 passed (22)
    killed-by: TY-W4: the roll-up links move the shared year and keep map and who > has no who with who null
    killed-by: TY-W4: the roll-up links move the shared year and keep map and who > has no ‹ at 2000 and no › at 2100
    killed-by: TY-W4: the roll-up links move the shared year and keep map and who > keeps map and who, one year down and one up
M8 restored
M9 [lib/travel/travelYear.test.ts] exit=1 Tests  4 failed | 35 passed (39)
    killed-by: TY-U4: yearChoices offers the touched years, newest first, inside 2000..2100 > adds nothing for a period wholly before 2000 or after 2100
    killed-by: TY-U4: yearChoices offers the touched years, newest first, inside 2000..2100 > always offers the chosen year, in order, even when no item touches it
    killed-by: TY-U4: yearChoices offers the touched years, newest first, inside 2000..2100 > bounds a 100-year span to at most 101 distinct years
    killed-by: TY-U4: yearChoices offers the touched years, newest first, inside 2000..2100 > gives [2100, 2099, 2031, 2030, 2000] with nothing chosen
M9 restored
M10 [.integration.config.mts app/api/v1/travel/travelYear.test.ts] exit=1 Tests  5 failed | 17 passed (22)
    killed-by: TY-P4: the Year select offers the open tab's years > gives every option the request's tab, map and who, and its own year
    killed-by: TY-P4: the Year select offers the open tab's years > offers 2021, 2020, 2019 on Past
    killed-by: TY-P4: the Year select offers the open tab's years > offers 2088, 2087, 2086 on Upcoming with All selected, and no past yea
    killed-by: TY-P4: the Year select offers the open tab's years > offers and selects a chosen year with nothing in it
    killed-by: TY-P4: the Year select offers the open tab's years > offers only the focused person's years
M10 restored
M11 [.integration.config.mts app/api/v1/travel/travelYear.test.ts] exit=1 Tests  1 failed | 21 passed (22)
    killed-by: TY-P7: an empty year is not a failed load > says the red sentence, no empty sentence and no select when the list f
M11 restored
M12 [lib/travel/travelYearUi.test.ts] exit=1 Tests  2 failed | 20 passed (22)
    killed-by: TY-W2: the select is 16 px and 44 px tall on touch > carries text-base sm:text-sm and min-h-11 on the select tag, outside a
    killed-by: TY-W2: the select is 16 px and 44 px tall on touch > passes the field scan over the new file, which finds the select
M12 restored
M13 [lib/travel/travelYear.test.ts] exit=1 Tests  1 failed | 38 passed (39)
    killed-by: TY-U3: the year parameter resolves to a number or to All (null) > makes a repeated year null rather than taking its first value
M13 [.integration.config.mts app/api/v1/travel/travelYear.test.ts] exit=1 Tests  1 failed | 21 passed (22)
    killed-by: TY-P1: All years draws and loads no roll-up > treats an invalid, empty or repeated year as All years
M13 restored
M14 [lib/travel/travelYearUi.test.ts] exit=1 Tests  1 failed | 21 passed (22)
    killed-by: TY-W1: the Year select beside the tabs > gives every option the builder's URL for the same map, tab and who, wi
M14 [.integration.config.mts app/api/v1/travel/travelYear.test.ts] exit=1 Tests  1 failed | 21 passed (22)
    killed-by: TY-P4: the Year select offers the open tab's years > gives every option the request's tab, map and who, and its own year
M14 restored
M6 [.integration.config.mts app/api/v1/travel/travelYear.test.ts] exit=1 Tests  1 failed | 21 passed (22)
    killed-by: TY-P5: the map ignores the year > draws byte-identical outlines and pins whatever the year
M6 restored
```
(The M6 block in the first output is the surviving run, before the seed change; the last block is the rerun.)

## Notes for the reviewer
- `TB-S5` (`travelPageUi.test.ts`) does not list `components/TravelYearSelect.tsx`, and that test may not be edited, so the
  scan does not cover the select "automatically"; TY-W2 runs the same scan over the new file and proves it bites.
- `resolveTravelParams` keeps its second parameter as `_today` (unused since TR1j) so the page's literal call
  `resolveTravelParams(params, today)`, pinned by three source scans, is unchanged.
- `placesHref` now writes `year` only for an integer, so `NaN` can never reach a link either.
- The select is a client component (`TravelYearSelect.tsx`) that navigates with `router.push(href, { scroll: false })`,
  following `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-router.md`; it follows only hrefs
  starting `/travel?`, per that guide's warning about unsanitised URLs. It is uncontrolled and keyed by the year.
- Palette: the select uses the gray field tokens of the tabs beside it and of `TripItemForm`'s `FIELD`.
- `AGENTS.md` did not reappear dirty. Nothing was committed or pushed.
