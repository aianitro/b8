# TV1c-travel-fare-watch — implementer evidence

Sub-task TV1c of TV1-travel-unify (SPEC-TV1c.md with amendments A0a, A0b, A1; CONTRACT.md "## TV1c" deviations 1–4).
Run by the implementer on 2026-12-25 against HEAD `22f796c` plus the uncommitted G1 contract work and this task's
changes. Nothing was committed. Contracts, migrations and `db/schema.sql` were not edited by the implementer.

## Summary of results

| # | Result | Expected |
|---|---|---|
| T5 / T6 / T7 | `0` / `3` / `0` | `0` / `3` / `0` |
| 1 | `exit=0` | `exit=0` |
| 2 | `0` | `0` |
| 3 | `exit=0` | `exit=0` |
| 4 | `exit=0`, 295 tests (44 TV1c-C1 to C5 tests, authored at G1, frozen, not edited here) | `exit=0` |
| 5 | `up1=0 down2=0 seed-a=0 seed-c=0 up-tv1a=0 up-tv1c=0`, `fare-diff=0` | same |
| 6 | the 12 literal lines, last line `8` (A0a) | same |
| 7 | `ctl=0 dup-watch=1 bad-dest=1 dup-dest=1 bad-nights=1 no-trip=1`, `0`, `5\|3\|3`, `4\|2\|2` | same |
| 8 | `down-tv1c=0 before-restored=0 plan-keys-restored=0 reup-tv1c=0 reup-same=0` | same |
| 9 | `exit=0`, `1794700000000_trip_fare_watch` applied | same |
| 10 | `exit=0`, 12 tests (TV1c-V1 to V5) | at least 10 |
| 11 | `exit=0`, 58 tests (TV1c-R1 to R14 plus the carried FW1-I3 to I10 cases) | at least 40 |
| 12 | `exit=0`, 2 files, 44 tests (`fareRun.test.ts` 37 = 21 carried FW1 cases + 16 TV1c-J1 to J9; `fares.test.ts` 7, unedited) | at least 12 new |
| 13 | `exit=0`, 75 passed and 2 skipped files (the two conversion suites, which run only on their own databases), 840 passed and 31 skipped tests, no failed file | no failed file |
| 14 | `exit=0`, 4 files, 148 tests (`tripFareUi.test.ts` new, 28 tests) | at least 20 new |
| 15 | `exit=0`, 182 files, 2675 tests, no failed file, no flake this run | no failed file |
| 16 | **two lines printed, `grep-exit=0`**: the A1-exempt `fares.ts` import and `FareWatchDialog.tsx:47 import { formatPlanDate } from '@b8/contracts/placePlans'` | see "Needs a ruling" |
| 17 | `gone=0`, `giftSurfaceRegistry.ts:0`, `gifts-surface-check.mjs:0`, `1` | same |
| 18 | `exit=0` | same |
| 19 | `grep-exit=1` | same |
| 20 | `grep-exit=1` | same |
| 21 | prints nothing, `grep-exit=1` | same |
| 22 | prints nothing, `grep-exit=1` | same |
| 23 | **four lines printed, `grep-exit=0`**: lines 784 to 787 of `packages/contracts/fares.test.ts`, the `formatFarePrice` expectation table, present at HEAD `22f796c` (FW1) and in a frozen file this task may not edit | see "Needs a ruling" |
| 24 | `exit=0`, then `1`, `0`, `1` | same |
| 25 | `exit=0`, last line `OK H1-H28` (equal to the T8 line recorded at G0) | same |

## Needs a ruling (not worked around)

1. **#16 and the shared calendar formatter.** `components/FareWatchDialog.tsx` keeps
   `import { formatPlanDate } from '@b8/contracts/placePlans';` (the line it had before TV1c). It formats a check's dates
   as `5 Apr 2027`, which FW1-UI3 pins, and it is the one calendar formatter in the contracts; no trip-side formatter
   gives that format (`lib/domain/trips.ts` `dayLabel` gives `Apr 5, 2027`). It is the same situation as A1's ruling on
   the `parsePlanDate` import in `fares.ts`: a pure calendar helper, not a plan key, plan table or plan store. Copying
   the formatter, re-exporting it under another name, or changing the visible date format would each only hide the
   grep hit. The orchestrator can widen A1 to this line, or rule that the format changes (an owner-visible change).
2. **#23 is a whole-file scan.** Its only hits are four PRE-EXISTING lines of `packages/contracts/fares.test.ts`
   (committed with FW1, unchanged by G1 and by this task), which is frozen with the contracts. No added line of any
   file carries a money-looking figure: the one pre-existing hit in a file this task edits
   (`lib/fareWatchUi.test.ts`, a formatted thousands price inside an expected string) was rewritten to build the
   expected text with `formatFarePrice`, which `fares.test.ts` itself pins. Same shape as TV1b's #14 ruling (A1 there).

## Deviations and decisions made while implementing

- **Two staged deletions.** `apps/web/app/api/v1/places/plans/[id]/fare-watch/route.ts` and
  `apps/web/app/api/v1/places/plans/fareWatch.test.ts` are removed with `git rm` (staged), because `git ls-files -m`
  lists an unstaged deletion as modified and #3 would then hand eslint two missing paths. Nothing else is staged.
- **The watchable rule has one copy**, `tripFareWatchable` in `lib/travel/travelPage.ts` (pure, client-safe), used by
  the store before the planner (job, summaries, stale-deal close, alert card, push read) and by the page through
  `tripFareBlock`. The S3 sentence is the constant `FARE_NEEDS_DATE_SENTENCE` there; the store's
  `FARE_NEEDS_DATE_MESSAGE` is that constant, so the route's 400 and the page's sentence cannot drift.
- **Q11 (item edits)**: `tripsStore.patchTripIn` calls `closeStaleTripFareDeals(client, id)` in the edit's own
  transaction when the body carries any of `precision`, `start`, `end`, `went`, `needsConfirm`, `memberIds` or
  `places`; a rename, note or budget edit does not call it (R8 negative control).
- **Watch writes are an UPSERT on `trip_id`** (CONTRACT.md TV1c deviation 1). R3 proves it: a provenance row in
  `trip_fare_watch_origins` survives a replace and `created_at` is unchanged.
- **The fare block** is `FareWatchSummary` (re-purposed, no longer a client module): it draws `TripFareLine` (the line,
  unchanged in words; its bottom margin moved to the block) and `FareWatchDialog` per the five states. The dialog gained
  `editable` (false for S4: no form, field or Save; a sentence `Fares are not checked for this trip now.` and Turn off).
  A failed summary OR settings read draws no fare block at all (`undefined` is a failed read, `null` no watch).
- **Old FW1 removal paths re-pointed, not deleted** (tripFareWatch.test.ts header says so): marking an item `went` and
  removing its last member KEEP the watch and its history (Q7); FW1 asserted removal for the plan equivalents.
- **`fareRun.test.ts`**: `plan(...)` now seeds a travel item named after the country (so `placeLabel` stays `Japan` /
  `France`), `watch(...)` writes `trip_fare_watches`, `plan_id` became `trip_id`, and moving an item into the past is a
  period update. The explanatory comment was placed BELOW the key canary so the canary stays on line 100, the line its
  `.gitleaksignore` fingerprint names (`gitleaks detect` on the file: no leaks found).
- **Palette**: the item page is gray; the dialog keeps its existing gray body and the app's slate outlined Save (FW1 G3
  A3f). No new colour was introduced.

## Assertion edits in pre-existing test files (none deleted or weakened in intent)

- `lib/fareWatchUi.test.ts`: `planId`/`place` props became `tripId`/`name`; the deal-card href expectation moved from
  `/travel` to `/travel/7` (Q9, U8); the page import expectation became
  `import { loadFareSettings, loadTripFareSummary } from '@/lib/fareWatchStore';`; the thousands-price expectation is
  built with `formatFarePrice`; **FW1-UI2d re-pointed** (Q13): it asserted that PlacePlans rows draw fare lines, which
  cannot exist any more; it now asserts that a plan row draws no fare node and that the item block draws the line only
  for a watched item.
- `lib/travel/travelPageUi.test.ts`: the card test uses `tripId` and expects `/travel/2`; TB-S8's ban list drops
  `FareWatchSummary|FareWatchDialog` (they are trip-keyed now and the item page draws them) and a new test asserts the
  three fare components name no plan and request `/api/v1/trips/${tripId}/fare-watch`. TB-S10 is unchanged and green.
- `app/api/v1/travel/travelPage.test.ts` (TB-P13): seeds the watch on the item (`trip_fare_watches`) and its check on
  `trip_id`; the first item is dated CURRENT_DATE + 30 so its key is current; the line text assertion is unchanged;
  added assertions for the Fares / Watch fares control, the S3 sentence and a failed settings read.
- `app/api/v1/places/plans/fareWatch.test.ts` was moved into `app/api/v1/trips/tripFareWatch.test.ts`; every FW1 case
  is there re-keyed (FW1-I3 to I10 named in the describe titles).
- No `placePlans*Ui.test.ts` assertion was touched: none referred to the removed fare prop.

## The six surviving watches and the two deleted ones (fixture, after block C)

| Plan id before | Item after (id) | Destinations | Nights | Checks kept | Deals kept | Notices kept |
|---|---|---|---|---|---|---|
| 1 (P1) | Italy (9) | FCO | 5 | 0 | 0 | 0 |
| 2 (P2) | ZQTV Spring (1) | HND, NRT | 7 | 1 | 1 | 1 |
| 4 (P4) | Kyoto, Japan (10) | NRT | 5 | 0 | 0 | 0 |
| 5 (P5) | Germany (11) | BER | 7 | 1 | 1 | 1 |
| 7 (P7) | Portugal (12) | LIS | 7 | 2 | 1 | 1 |
| 8 (P8) | Spain (13) | MAD | 7 | 1 | 0 | 0 |

Deleted by the Up: W3 (plan 3, superseded on ZQTV Spring) with 1 check, 1 deal, 1 notice; W5 (plan 6, orphan ZZ) with
1 check, 1 deal, 1 notice. Origins rows: `6` after block C, `0` without a watch, `5` after block E's Spring delete.
The migration's RAISE NOTICE line is not shown by `node-pg-migrate` on stdout and was not captured.

## Every file that reads or writes a fare table

From `grep -rln "fare_checks\|fare_deals\|fare_deal_notices\|trip_fare_watches" apps/web/lib apps/web/app --include='*.ts' --include='*.tsx'`:

- `apps/web/lib/fareWatchStore.ts` — keyed by `trip_id` throughout (52 lines name `trip_id`), e.g.
  `FROM trip_fare_watches w JOIN trips t ON t.id = w.trip_id` (SUMMARY_WATCHES), `ON CONFLICT (trip_id) DO UPDATE`,
  `FROM fare_checks WHERE trip_id = $1 ORDER BY checked_at DESC, id DESC LIMIT $2`; no `plan_id` (#16).
- `apps/web/lib/tripsStore.ts` — a comment only (the delete cascade); it calls `closeStaleTripFareDeals`, which is in
  the fare store.
- Tests: `app/api/v1/fares/fareRun.test.ts`, `app/api/v1/trips/tripFareWatch.test.ts`,
  `app/api/v1/trips/tripFareConversion.test.ts`, `app/api/v1/travel/travelPage.test.ts` — all on `trip_id`.

## Phone and desktop probe (390 px and 1440 px)

A copy of `scripts/screenshots.mjs` in the implementer's scratchpad: its own scratch DB `b8_tv1c_probe` (demo seed plus
fabricated `ZQTV` items, dropped afterwards), a minted session, `next dev` on `localhost:3197` with no `SERPAPI_KEY` (so
the dialog shows the not-set-up sentence and no request can leave the machine), headless Chrome over CDP, 390×844 with
touch, `pointer: coarse` and `display-mode: standalone`. Item 1 is a watched day item (S2), item 2 an upcoming year
item (S3), item 3 a watchable month item with no watch (S1). The fabricated price on the line is elided here.

```
390px /travel/1 scrollWidth=390 openers=["Fares"] line="Fare<price> 2 days agoDeal" sentence=null
390px /travel/1 scrollWidth=390 openers=["Fares"] line="Fare<price> 2 days agoDeal" sentence=null dialog={"w":358,"left":16,"sw":390,"form":false,"off":true,"hist":2,"fs":null}
390px /travel/2 scrollWidth=390 openers=[] line=null sentence="Fare watching needs a trip with a day or a month."
390px /travel/3 scrollWidth=390 openers=["Watch fares"] line=null sentence=null dialog={"w":358,"left":16,"sw":390,"form":false,"off":false,"hist":0,"fs":null}
1440px /travel/1 scrollWidth=1440 openers=["Fares"] line="Fare<price> 2 days agoDeal" sentence=null
1440px /travel/2 scrollWidth=1440 openers=[] line=null sentence="Fare watching needs a trip with a day or a month."
```

Screenshots (full size, in the implementer's scratchpad, not durable): `phone-s2.png`, `phone-s2-dialog.png`,
`phone-s3.png`, `phone-s1-dialog.png`, `desktop-s2.png`, `desktop-s3.png`. Read shrunk (`sips -Z 900`): on the phone the
fare line and Fares sit on one row under the places box; the dialog is 358 px wide inside 390, with the not-set-up
sentence, Turn off, the open deal and two history rows, each with Open in Google Flights. Not probed live: the form at
390 px with a key set (the dev server would run the daily step against the real source); its 16 px field class is
covered by FW1-UI1 and its markup by TV1c-U4 and FW1-UI4b.

## Verbatim acceptance output

Run by `bash` from the repo root through a scratch script that runs each spec command exactly; the block scripts are
the spec's blocks C, D, E, F and S verbatim. Order: C, D, #10, D again (V5 restores what it ran), C, D, E, C, F, then
#9 and the rest. JSON log lines that the integration suites print were filtered from this transcript; the four figures
of #23 are elided per AGENTS.md.

```
### T5
0
### T6
3
### T7
       0
### 1
exit=0
### 2
       0
### 3
exit=0
### 4

 Test Files  1 passed (1)
      Tests  295 passed (295)
   Start at  17:23:31
   Duration  303ms (transform 52%, import 34%, tests 13%, worker 1%)

exit=0
### 5 (block C, first run)
up1=0
down2=0
seed-a=0
seed-c=0
up-tv1a=0
up-tv1c=0
fare-diff=0
plan-keys: 1:9,2:1,4:10,5:11,7:12,8:13
origins: 6 orphan-origins: 0
--- tv1c-before.txt
checks f8aaaf1667fc01a4e31b0ac94eb393ed
check-owner 181bc6ae645860370a325233f5bd51d5
deals 4233562d903b0222aee9418ffcf00a12
deal-owner 0033adb367a98425d96e70b9ed63f1fb
notices c30481b2b46723e7000b3f2faa8dd88d
watches 02a9045ca45a145e736c2ba276bff2c0
settings 41a30f26e8e4cbef4bf297becb9bb74d
usage empty
--- tv1c-after.txt
checks f8aaaf1667fc01a4e31b0ac94eb393ed
check-owner 181bc6ae645860370a325233f5bd51d5
deals 4233562d903b0222aee9418ffcf00a12
deal-owner 0033adb367a98425d96e70b9ed63f1fb
notices c30481b2b46723e7000b3f2faa8dd88d
watches 02a9045ca45a145e736c2ba276bff2c0
settings 41a30f26e8e4cbef4bf297becb9bb74d
usage empty
### 6 (block D)
6
5
3
3
t
0
{HND,NRT}|7
0
Germany;Italy;Kyoto, Japan;Portugal;Spain;ZQTV Spring
5
3
8
### 10 (on the DB left by block D)
 Test Files  1 passed (1)
      Tests  12 passed (12)
exit=0
### 6 again after #10 (DB restored by V5)
6 5 3 3 t 0 {HND,NRT}|7 0 Germany;Italy;Kyoto, Japan;Portugal;Spain;ZQTV Spring 5 3 8 
### 5 (block C, rerun before E)
up1=0
down2=0
seed-a=0
seed-c=0
up-tv1a=0
up-tv1c=0
fare-diff=0
### 6 (block D, rerun)
6 5 3 3 t 0 {HND,NRT}|7 0 Germany;Italy;Kyoto, Japan;Portugal;Spain;ZQTV Spring 5 3 8 
### 7 (block E)
ctl=0
dup-watch=1
bad-dest=1
dup-dest=1
bad-nights=1
no-trip=1
0
5|3|3
4|2|2
origins after Spring delete: 5
### 5 (block C, rerun before F)
up1=0
down2=0
seed-a=0
seed-c=0
up-tv1a=0
up-tv1c=0
fare-diff=0
### 8 (block F)
down-tv1c=0
before-restored=0
plan-keys-restored=0
reup-tv1c=0
reup-same=0
### 9
### MIGRATION 1794500000000_fare_watch (UP) ###
### MIGRATION 1794600000000_travel_items (UP) ###
### MIGRATION 1794700000000_trip_fare_watch (UP) ###
Migrations complete!
exit=0
1794700000000_trip_fare_watch
1794600000000_travel_items
1794500000000_fare_watch
### 11
exit=0
 Test Files  1 passed (1)
      Tests  58 passed (58)
### 12
exit=0
 Test Files  2 passed (2)
      Tests  44 passed (44)
### 13
exit=0
 Test Files  75 passed | 2 skipped (77)
      Tests  840 passed | 31 skipped (871)
### 14
exit=0
 Test Files  4 passed (4)
      Tests  148 passed (148)
### 15
exit=0
 Test Files  182 passed (182)
      Tests  2675 passed (2675)
### 16
apps/web/components/FareWatchDialog.tsx:47:import { formatPlanDate } from '@b8/contracts/placePlans';
packages/contracts/fares.ts:43:import { parsePlanDate } from './placePlans';
grep-exit=0
### 17
gone=0
apps/web/lib/giftSurfaceRegistry.ts:0
apps/web/scripts/gifts-surface-check.mjs:0
1
### 18
 Test Files  1 passed (1)
      Tests  13 passed (13)
exit=0
### 19
grep-exit=1
### 20
grep-exit=1
### 21
grep-exit=1
### 22
grep-exit=1
### 23
packages/contracts/fares.test.ts:784:    [<figure elided: AGENTS.md>]
packages/contracts/fares.test.ts:785:    [<figure elided: AGENTS.md>]
packages/contracts/fares.test.ts:786:    [<figure elided: AGENTS.md>]
packages/contracts/fares.test.ts:787:    [<figure elided: AGENTS.md>]
grep-exit=0
### END
```

#24 and #25 (run separately, after the probe):

```
exit=0
1
0
1
```

```
exit=0
OK H1-H28
```
