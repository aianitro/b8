# TV1a — implementer's evidence bundle

Sub-task TV1a of TV1-travel-unify, on `main` at `1e28c1f` plus the frozen G1 contract work. Every acceptance command was
run by the implementer on 2026-12-25 from `/Users/andreianpilogov/Documents/b8/app` under `bash`, in one script, in the
order #1–#5, #6 (block C), #7 (block D), #10, #11, #8 (block E), #9 (block F), #12–#18, #20–#25; #3 and #19 were run
separately (#19 needs port 3198 and must not overlap anything else). Output below is verbatim; where a command prints
hundreds of lines (vitest's per-test lines, the node-pg-migrate SQL echo of #12, the build's route table) the decisive
part is quoted and the cut is marked `[…]`.

This is the SECOND run, after G2 return 1 and amendment A2 (SPEC.md). The first run's blockers B1–B4 and A2's new B5 are
resolved as below; the first run's results are superseded and kept only in the "First run" note at the end.

## Verdict

**Green under A2.** Every command gives its expected result, with three literal outputs that A2 changes:

- #16, #20 and #21 now print the files A2 exempts, and only those (see "A2 exemptions" below). The commands were run as
  written in SPEC.md; A2 exempts the listed paths rather than rewriting the commands.
- #7's last query is A2's subquery form (B3), and its JP undated row names `ZQTV Cy,ZQTV Dee` (B2).

| # | Result |
|---|---|
| 1 | `exit=0` |
| 2 | `0` |
| 3 | `exit=0` |
| 4 | `exit=0`, 223 tests |
| 5 | `exit=0`, 28 tests |
| 6 | `up1=0 down=0 seed=0 up2=0 old-tables-diff=0` |
| 7 | 12 values, `---`, `Germany`, 9 rows: all as CONTRACT.md post-V9 with A2 B2/B3 |
| 8 | `half-null=1 name-on-park=1 dup-place=1 bad-code=1 dup-member=1 dup-watch=1`, `0\|0`, `1\|1` |
| 9 | `down2=0 trips-after-down=0 up3=0 same=0` |
| 10 | `exit=0`, 19 tests |
| 11 | `exit=0`, 18 tests |
| 12 | `exit=0`, `1794600000000_travel_items` applied |
| 13 | `exit=0`, 45 tests |
| 14 | `exit=0`, 74 files passed, 1 skipped; 733 tests passed, 19 skipped |
| 15 | `exit=0`, 179 files, 2498 tests |
| 16 | the three A2-exempt Ui tests, `grep-exit=0` |
| 17 | `exit=0`, 13 tests |
| 18 | `1`, `1` |
| 19 | see #19 below |
| 20 | the seven A2-exempt paths, `grep-exit=0` |
| 21 | `exit=1`, the diff is exactly the four A2-exempt files |
| 22 | `grep-exit=1` |
| 23 | `grep-exit=1` |
| 24 | `grep-exit=1` |
| 25 | `exit=0`, `ƒ /api/v1/travel/map` listed |

## A2 exemptions, and what changed in each

All four blockers came back with amendment A2. Each A2 file changed only as A2 allows:

- **B1, null-safety and fixture shape only.**
  - `apps/web/app/trips/[id]/page.tsx`: the Places section's `ended` treats `periodEnd === null` as ended.
  - `apps/web/components/TripHeader.tsx`:
    - The edit form of an undated item opens with no period preset (`precision ?? 'month'`, blank dates).
    - Saving it with the dates still blank leaves the period out of the PATCH. Without that, every save of an undated
      item would be refused; a dated trip sends exactly what it sent before.
    - The "spans two years" badge is guarded by `trip.start !== null`.
  - `apps/web/components/TripSuggestions.tsx`: renders nothing (`null`) for a null window.
  - `apps/web/lib/tripBudgetUi.test.ts`, `lib/tripSuggestUi.test.ts`, `lib/tripsUi.test.ts`: the fixtures gain
    `went: false, needsConfirm: false, places: [], memberIds: []`. No assertion changed.
  - The pre-existing Ui tests may change only their fixture shape, so A2's three B1 behaviours are proved in a new unit
    file inside the scope guard, `apps/web/lib/travel/travelUndatedUi.test.ts` (8 tests, static render). It covers:
    - the header of an undated item renders "Date unknown" and never throws;
    - a dated header is unchanged;
    - the form opens with blank dates;
    - Suggested renders nothing for a null window, and a dated window still renders the section.
- **B2.** Fixture V3 belongs to `ZQTV Dee`, as already done. Block D's JP undated row is `country:JP::-:-:false:ZQTV Cy,ZQTV Dee`.
- **B3.** Block D's last query is run in A2's subquery form.
- **B4.** In `apps/web/lib/placePlansStore.ts` the trip row type has a nullable period, and a type guard `isDated` is
  added.
  - `loadTripOptions` selects `WHERE precision IS NOT NULL`.
  - `judgeTrip` refuses an undated trip with the existing `TRIP_ENDED_MESSAGE`. That covers `setPlanTrip`, the plan
    create and the plan update.
  - `loadTripPlaces` answers an undated item with its linked plans and `available: []` instead of throwing.
  - TV1-I12 is unchanged and now passes. A new test shows `loadTripPlaces` of an undated item answers with nothing
    available, and that a plan create naming it is refused with a 400.
- **B5.** The picker already ordered undated items after every dated one: `itemPickerOrder` puts Upcoming first, then
  Past through `sortItemsForTab`, with undated items last. The 200 cap is applied after that ordering.
  - New test in `travelItems.test.ts` (TV1-I9): 250 undated items plus one dated past trip and one dated upcoming trip.
    Both dated trips are in the at most 200 options, and every undated option sits after every dated one.
  - The dated PAST trip is the case at risk, because Past is listed after Upcoming.

### Other notes

- A PATCH that removes the date of a pending ("Did you go?") item is refused with 400 (`needsConfirm: answer "Did you
  go?" before removing the date.`) unless the same request answers it (`went: true` or `needsConfirm: false`).
  CONTRACT.md deviation 2 allowed either clearing the flag or a 400. I chose the 400, because clearing the flag would
  make an unanswered plan a visited place, which owner decision D11 forbids. Tested in TV1-I11b.
- Shape-only edits to pre-existing route tests, each commented, with no assertion removed:
  - `trips.test.ts` T1A-I1, `tripBudget.test.ts` T1C-I8 and `tripSuggest.test.ts` T1B-I14: the key sets gain the four
    new keys.
  - `trips.test.ts` T1A-I14: the out-of-range year is now `1899`, not `1999` (A0d; CONTRACT.md deviation 14).
- `travelConversion.test.ts` runs only when `current_database()` is `b8_tv1a_conv`. Elsewhere it is skipped as a whole;
  these are the 19 skipped tests in #14. On `b8_tv1a_conv` a missing fixture fails `beforeAll`.
- The two suites on the conversion database cannot use `resetAuth`. Its `TRUNCATE users … CASCADE` cascades through
  `household_members.user_id` into the fixture. `app/api/v1/trips/travelTestKit.ts` makes an owner only when none
  exists, and removes exactly the users, credentials and tokens it created.
- No UI was written beyond A2's null-safety edits, so no palette decision arose. `AGENTS.md` was not dirtied.

## The conversion table (SPEC "Evidence required")

From block C's database (`b8_tv1a_conv`), read by the query labelled "converted items" in the #7 output. Seeded trips
are ids 1 (`ZQTV Spring`) and 2 (`ZQTV Old`). "Source" is the fixture's row name.

| Item id | Source rows | Name | Period | Members | went | needs_confirm |
|---|---|---|---|---|---|---|
| 3 | V7 (Cy FR, current year) | France | year, the current year | ZQTV Cy | true | false |
| 4 | V9 (Bob GB 1984) | United Kingdom | year 1984 | ZQTV Bob | false | false |
| 5 | V1 + V2 (Ann, Bob JP 2019) | Japan | year 2019 | ZQTV Ann, ZQTV Bob | false | false |
| 6 | V3 + V4 (Dee, Cy JP, year unknown; A2 B2) | Japan | none ("Date unknown") | ZQTV Cy, ZQTV Dee | false | false |
| 7 | V5 (Ann TX 2023) | Texas | year 2023 | ZQTV Ann | false | false |
| 8 | V6 (Bob yell 2021) | Yellowstone | year 2021 | ZQTV Bob | false | false |
| 9 | P1 (IT 2099-05, unlinked) | Italy | month 2099-05 | ZQTV Ann, ZQTV Bob | false | false |
| 10 | P4 (JP "Kyoto" 2099-07-01, unlinked) | Kyoto, Japan | day 2099-07-01 | ZQTV Bob | false | false |
| 11 | P5 (DE 2020-03-01, unlinked, past) | Germany | day 2020-03-01 | ZQTV Bob | false | true |
| (1) | P2 (CA, Cy) + P3 (MX, Ann), linked | ZQTV Spring, unchanged | day 2099-06-08 to 2099-06-14, unchanged | gained ZQTV Ann, ZQTV Cy | false | false |
| — | V8, P6 (country ZZ, orphans) | nothing converted | — | — | — | — |

Fare watches: W1 (P1) → item 9, W4 (P4) → item 10, W2 (P2) → item 1 with destinations `{HND,NRT}` and its own nights
7; W3 (P3) keeps `trip_id` NULL.

## Consumers of a trip's period (SPEC "Evidence required")

`grep -rn "trips\b" apps/web/lib apps/web/app --include=*.ts -l`, non-test files, each marked:

| File | Reads precision/start_text/end_text? | Status |
|---|---|---|
| `lib/tripsStore.ts` | yes | handles NULL: `coreOf` line 166 and `pickerOptions` line 685 via `itemPeriodOf`; `mergedPeriod` lines 369–379 (patch); undated-pending refusal line 403; `rollup` line 497 via `plannedForYear`; `suggestions` line 553 via `itemSuggestionWindow` |
| `lib/travelStore.ts` (new) | yes | handles NULL: line 59 via `itemPeriodOf` |
| `lib/domain/travelItems.ts` (new) | yes | handles NULL: `itemPeriodOf` lines 43–50 (all-null = undated; half-null throws) |
| `lib/domain/tripWindow.ts` | yes | handles NULL: `itemSuggestionWindow` lines 81–88 |
| `lib/domain/tripBudget.ts` | start/end only | handles NULL: `plannedForYear` line 60 drops undated items |
| `lib/domain/trips.ts` | no (pure helpers take dated text only; called only after `itemPeriodOf`) | unchanged |
| `lib/domain/tripBadge.ts`, `lib/transactionTripBadge.ts` | no (id and name only) | unchanged; an undated item gets its badge (TV1-I9) |
| `lib/tripsClient.ts` | no | unchanged |
| `lib/placePlansStore.ts` | yes | handles NULL (A2 B4): `isDated` guard; `loadTripOptions` `WHERE precision IS NOT NULL`; `judgeTrip` refuses undated as ended; `loadTripPlaces` answers `available: []` |
| `lib/fareWatchStore.ts`, `lib/fareWatch.ts` | no (`trips` is not read; plan dates only) | unaffected |
| `lib/loyaltyBalancesView.ts`, `lib/digestImage.ts`, `lib/domain/digest*.ts`, `lib/giftSurfaceRegistry.ts` | no (the word "trips" in prose or a loyalty sense) | unaffected |
| `app/api/v1/trips/**/route.ts`, `app/api/v1/transactions/[id]/trip/route.ts`, `app/api/v1/travel/map/route.ts` | no (call the store) | unchanged except the new map route |
| `.tsx` consumers (not in the grep): `app/trips/[id]/page.tsx`, `components/TripHeader.tsx`, `components/TripSuggestions.tsx` | yes | handles NULL (A2 B1), see above |

## Files changed by this task

New:
- `apps/web/lib/domain/travelItems.ts`, `apps/web/lib/domain/travelItems.test.ts`
- `apps/web/lib/travelStore.ts`
- `apps/web/app/api/v1/travel/map/route.ts`, `apps/web/app/api/v1/travel/travelMap.test.ts`
- `apps/web/app/api/v1/trips/travelItems.test.ts`, `apps/web/app/api/v1/trips/travelConversion.test.ts`,
  `apps/web/app/api/v1/trips/travelTestKit.ts`
- `apps/web/lib/travel/fixtures/tv1a-seed.sql`, `apps/web/lib/travel/fixtures/tv1a-checksums.sql`,
  `apps/web/lib/travel/travelUndatedUi.test.ts`
- this file

Edited:
- `apps/web/lib/tripsStore.ts`, `apps/web/lib/domain/tripBudget.ts`, `apps/web/lib/domain/tripWindow.ts`
- `apps/web/lib/giftSurfaceRegistry.ts` (one row)
- shape-only adaptations in `apps/web/app/api/v1/trips/trips.test.ts`, `tripBudget.test.ts` and `tripSuggest.test.ts`
- the A2 files listed above

The contracts, the migration and the schema were not edited by me (they are G1's files). No HTTP-script row was
needed: the script has no per-route table, and `no-transaction-data` routes need no probe.

## Command output (second run, after A2)

### #1
```
exit=0
```

### #2
```
       0
```

### #3
```
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0
```

### #4
```
 Test Files  2 passed (2)
      Tests  223 passed (223)
   Start at  11:22:30
   Duration  226ms (transform 48%, import 33%, tests 17%, worker 2%)

exit=0
```

### #5
```
 Test Files  1 passed (1)
      Tests  28 passed (28)
   Start at  11:22:31
   Duration  239ms (transform 55%, import 38%, tests 5%, worker 1%)

exit=0
```

### #6 (block C), with both checksum files (identical; the diff printed nothing)
```
up1=0
down=0
seed=0
up2=0
old-tables-diff=0
--- before.txt
place_visits 9e36199f7a3a75d42614764a12e6421a
place_plans cfbb8e38b988b58294479b05f8de88e1
place_plan_members 1ca4b3858b7b65699b955910e58f3ff5
trip_lines 6c8a08841f6ca29ef0aa0f26cb0c4f92
trip_charges e238b8c2df4b7e5b6b778a6341e39c8d
trip_dismissals 6781cad5649381850daa7b59770b5b08
fare_checks empty
fare_deals empty
fare_deal_notices empty
fare_settings empty
fare_search_usage empty
plan_fare_watches 7dcf3a47bc5a59aada1d7e5cf502d9b8
trips 79678df6e7e0e0144a6a3da411ae589f
--- after.txt
place_visits 9e36199f7a3a75d42614764a12e6421a
place_plans cfbb8e38b988b58294479b05f8de88e1
place_plan_members 1ca4b3858b7b65699b955910e58f3ff5
trip_lines 6c8a08841f6ca29ef0aa0f26cb0c4f92
trip_charges e238b8c2df4b7e5b6b778a6341e39c8d
trip_dismissals 6781cad5649381850daa7b59770b5b08
fare_checks empty
fare_deals empty
fare_deal_notices empty
fare_settings empty
fare_search_usage empty
plan_fare_watches 7dcf3a47bc5a59aada1d7e5cf502d9b8
trips 79678df6e7e0e0144a6a3da411ae589f
```

### #7 (block D; the A0a line; the last query in A2 B3 subquery form; then the converted-items listing used for the table above)
```
11
1
1
0
0
country:MX,state:CA
ZQTV Ann,ZQTV Cy
3
1
{HND,NRT}|7
9
6
---
--- (A0a line)
Germany
--- (A2 B3 subquery form)
country:DE::day:2020-03-01:false:ZQTV Bob
country:FR::year:CY:true:ZQTV Cy
country:GB::year:1984:false:ZQTV Bob
country:IT::month:2099-05:false:ZQTV Ann,ZQTV Bob
country:JP::-:-:false:ZQTV Cy,ZQTV Dee
country:JP::year:2019:false:ZQTV Ann,ZQTV Bob
country:JP:Kyoto:day:2099-07-01:false:ZQTV Bob
park:yell::year:2021:false:ZQTV Bob
state:TX::year:2023:false:ZQTV Ann
--- converted items (id, name, precision, start, went, needs_confirm, source, members)
3|France|year|2026|true|false|visit|ZQTV Cy
4|United Kingdom|year|1984|false|false|visit|ZQTV Bob
5|Japan|year|2019|false|false|visit|ZQTV Ann,ZQTV Bob
6|Japan|-|-|false|false|visit|ZQTV Cy,ZQTV Dee
7|Texas|year|2023|false|false|visit|ZQTV Ann
8|Yellowstone|year|2021|false|false|visit|ZQTV Bob
9|Italy|month|2099-05|false|false|plan|ZQTV Ann,ZQTV Bob
10|Kyoto, Japan|day|2099-07-01|false|false|plan|ZQTV Bob
11|Germany|day|2020-03-01|false|true|plan|ZQTV Bob
```

### #10 (run after #7, before #8)
```
 Test Files  1 passed (1)
      Tests  19 passed (19)
   Start at  11:22:36
   Duration  456ms (import 48%, transform 35%, tests 15%, setup 1%)

exit=0
```

### #11 (same database, before #8)
```
 Test Files  1 passed (1)
      Tests  18 passed (18)
   Start at  11:22:37
   Duration  547ms (tests 39%, import 34%, transform 26%, setup 1%)

exit=0
```

### #8 (block E)
```
half-null=1
name-on-park=1
dup-place=1
bad-code=1
dup-member=1
dup-watch=1
0|0
1|1
```

### #9 (block F)
```
down2=0
trips-after-down=0
up3=0
same=0
```

### #12
```
[… node-pg-migrate's SQL echo of every migration …]
 WHERE w.plan_id = x.plan_id;
;
INSERT INTO "public"."pgmigrations" (name, run_on) VALUES ('1794600000000_travel_items', NOW());

Migrations complete!
exit=0
```

### #13
```
 Test Files  1 passed (1)
      Tests  45 passed (45)
   Start at  11:22:41
   Duration  1.16s (tests 62%, import 19%, transform 18%, setup 1%)

exit=0
```

### #14
```
[… other suites' own console output omitted: deprecation warnings and fixture transcripts, some of which print fabricated figures, which AGENTS.md keeps out of tracked files …]

 Test Files  74 passed | 1 skipped (75)
      Tests  733 passed | 19 skipped (752)
   Start at  11:22:43
   Duration  79.30s (tests 75%, import 21%, transform 3%)

    Isolate  75 workers spawned · ~106ms startup each (spawn + environment, per file)

exit=0
```

### #15
```
 Test Files  179 passed (179)
      Tests  2498 passed (2498)
   Start at  11:24:03
   Duration  11.21s (tests 53%, import 33%, transform 13%, worker 1%)

    Isolate  179 workers spawned · ~139ms startup each (spawn + environment, per file)

exit=0
```

### #16
```
apps/web/lib/tripBudgetUi.test.ts
apps/web/lib/tripSuggestUi.test.ts
apps/web/lib/tripsUi.test.ts
grep-exit=0
```

### #17
```
 Test Files  1 passed (1)
      Tests  13 passed (13)
   Start at  11:24:14
   Duration  1.88s (tests 88%, import 9%, transform 3%)

exit=0
```

### #18
```
1
1
```

### #19 (run alone; port 3198 free, `.next/dev` removed)
```
exit=0
OK H1-H27
```

Equal to the T8 line recorded at G0 (`OK H1-H27`).

### #20
```
apps/web/app/trips/[id]/page.tsx
apps/web/components/TripHeader.tsx
apps/web/components/TripSuggestions.tsx
apps/web/lib/placePlansStore.ts
apps/web/lib/tripBudgetUi.test.ts
apps/web/lib/tripSuggestUi.test.ts
apps/web/lib/tripsUi.test.ts
grep-exit=0
```

### #21
```
exit=1
```

### #22
```
grep-exit=1
```

### #23
```
grep-exit=1
```

### #24
```
grep-exit=1
```

#21: `git diff --stat` over the same paths lists exactly `apps/web/app/trips/[id]/page.tsx`, `apps/web/components/TripHeader.tsx`, `apps/web/components/TripSuggestions.tsx`, `apps/web/lib/placePlansStore.ts` (35 insertions, 10 deletions), the four A2-exempt files.

### #25
```
> b8@0.1.0 build
> npm run build -w @b8/web

> @b8/web@0.1.0 build
> next build

▲ Next.js 16.3.0 (Turbopack)
- Environments: .env.local
✓ Running next.config.ts took 67ms

  Creating an optimized production build ...
✓ Compiled successfully in 2.1s
[… route table, the relevant rows: …]
├ ƒ /api/v1/places
├ ƒ /api/v1/places/members/[id]
├ ƒ /api/v1/places/plans
├ ƒ /api/v1/places/plans/[id]
├ ƒ /api/v1/places/plans/[id]/fare-watch
├ ƒ /api/v1/places/plans/[id]/trip
├ ƒ /api/v1/places/plans/[id]/visited
├ ƒ /api/v1/places/visits/[memberId]/[kind]/[code]
├ ƒ /api/v1/travel/map
├ ƒ /api/v1/trips
├ ƒ /api/v1/trips/[id]
├ ƒ /api/v1/trips/[id]/candidates
├ ƒ /api/v1/trips/[id]/dismissals/[transactionId]
├ ƒ /api/v1/trips/[id]/lines
├ ƒ /api/v1/trips/[id]/lines/[lineId]
├ ƒ /api/v1/trips/[id]/suggestions
├ ƒ /api/v1/trips/rollup
├ ƒ /places
├ ƒ /travel
├ ƒ /trips
└ ƒ /trips/[id]
[…]
exit=0
```

Exactly one new `api` route against HEAD (`ƒ /api/v1/travel/map`); every `/api/v1/places/**` route, `/places`, `/trips`, `/trips/[id]` and `/travel` are still listed.

## Toolchain checks run by the implementer

- T7: `find apps/web packages/contracts migrations -flags +dataless -not -path '*/node_modules/*' -not -path '*/.next/*' 2>/dev/null | wc -l` gave `0` before the gate run.
- T8: `lsof -nP -iTCP:3198 -sTCP:LISTEN | wc -l` gave `0`; `apps/web/.next/dev` removed before #19.
- `AGENTS.md` was not dirtied.

## First run (superseded)

Before A2, the first run gave #1 `exit=2`, #13 `exit=1` (42/43), #14 `exit=1` (1 failed | 730 passed), #25 `exit=1`.
Block D's literal last query errored with `ERROR:  collations are not supported by type integer`, and the seed as
specified failed on `place_visits_member_place_key`. Those were blockers B1–B4, returned to the orchestrator, and are
resolved by A2 as described above.
