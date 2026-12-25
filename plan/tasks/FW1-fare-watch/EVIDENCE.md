# FW1-fare-watch — EVIDENCE (implementer, 2026-12-24)

Worktree `/Users/andreianpilogov/b8-wt/fw1`, branch `fw1-fare-watch`, scratch database `b8_fw1_throwaway`.
Every command below was run by the implementer from the worktree root under `bash`, not through `rtk`.
Quoted lines are the exact last lines of each command's output. All data is fabricated (`ZQFW1` canaries,
public airport codes, round prices).

## Contract digests (G1 freeze)

`shasum -a 256 -c plan/tasks/FW1-fare-watch/G1.sha256` — all ten lines `OK`:

```
migrations/1794500000000_fare_watch.sql: OK
db/schema.sql: OK
packages/contracts/fares.ts: OK
packages/contracts/fares.test.ts: OK
packages/contracts/index.ts: OK
apps/web/lib/fares/fixtures/google-flights-empty.json: OK
apps/web/lib/fares/fixtures/google-flights-error.json: OK
apps/web/lib/fares/fixtures/google-flights-no-insights.json: OK
apps/web/lib/fares/fixtures/google-flights-odd-prices.json: OK
apps/web/lib/fares/fixtures/google-flights-ok.json: OK
```

No contract flaw blocked the work; nothing was routed around.

## Acceptance commands

| # | Result | Exact last lines |
|---|---|---|
| 1 | PASS | `exit=0` |
| 2 | PASS | `0` |
| 3 | PASS | `exit=0` (one informational line from the Next ESLint plugin about a `pages` directory precedes it; no lint problems) |
| 4 | PASS | `Test Files  1 passed (1)` / `Tests  248 passed (248)` / `exit=0` |
| 5 | PASS | `Test Files  2 passed (2)` / `Tests  20 passed (20)` / `exit=0` (serpApi 8: U1, U1b, U2, U2b, U3, U4, U5, U6; fareWatchUi 12: UI1, UI1b, UI2, UI2b, UI2c, UI2d, UI3, UI3b, UI4, UI4b, UI5, UI6) |
| 6 | PASS | `Test Files  7 passed (7)` / `Tests  247 passed (247)` / `exit=0` / `0` |
| 7 | PASS | `Migrations complete!` / `exit=0`; the log lists `### MIGRATION 1794500000000_fare_watch (UP) ###` |
| 8 | PASS | `6` |
| 9 | PASS | see Block A below, exactly the expected lines |
| 10 | PASS | `down=0` / `1\|0` / `up=0` / `0` |
| 11 | PASS | `Test Files  2 passed (2)` / `Tests  25 passed (25)` / `exit=0` (fares.test.ts 7: I1 x5, I2 x2; fareWatch.test.ts 18: I3 x3, I4 x5, I5 x2, I6 x2, I7 x2, I8 x2, I9, I10) |
| 12 | PASS | `Test Files  1 passed (1)` / `Tests  15 passed (15)` / `exit=0` (R1, R2 x2, R3, R4, R5 x2, R6, R7, R8, R9, R10, R11, R12 x2) |
| 13 | PASS (second run) | `Test Files  71 passed (71)` / `Tests  656 passed (656)` / `exit=0`. First run: `Test Files  1 failed \| 70 passed (71)`, `Tests  1 failed \| 655 passed (656)`, `exit=1` — the failure was `places.test.ts > PL1-I6` with `Error: Test timed out in 5000ms.` (it took 38711 ms). Rerun alone: `Tests  14 passed (14)` in 779 ms; then the whole suite rerun green as above. Recorded as a load timeout, not hidden. |
| 14 | PASS | `Test Files  172 passed (172)` / `Tests  2299 passed (2299)` / `exit=0` (run twice, both green). No baseline is recorded in GATES.md; by subtraction the tree before this task is 169 files and 2031 tests (the three new files hold 248 + 8 + 12 = 268 tests). No known flake appeared. |
| 15 | PASS | `Test Files  2 passed (2)` / `Tests  20 passed (20)` / `exit=0` |
| 16 | PASS | `exit=0` / `OK H1-H27`. G0 did not record the baseline line ("to be measured before G2"); FW1 adds no H scenario and does not edit the script, so `OK H1-H27` is the unchanged line. |
| 17 | PASS with a note | As written, Block S prints one line, `apps/web/app/api/v1/places/plans/[id]/fare-watch/`, then `grep-exit=0`. That line is git collapsing an untracked directory: its only file is `route.ts`, which the regex allows (`[id]/fare-watch/route.ts`). With `git status --porcelain -uall` substituted, the block prints nothing and `grep-exit=1`. The collapse disappears once the files are tracked. See Deviations. |
| 18 | PASS | `apps/web/lib/fareWatch.ts` (one line) |
| 19 | PASS | `exit=0`; route list includes `├ ƒ /api/v1/fares/settings` and `├ ƒ /api/v1/places/plans/[id]/fare-watch` plus `/api/v1/places/plans`, `/[id]`, `/[id]/trip`, `/[id]/visited`; exactly two new `api` routes |
| 20 | PASS | `FAREWATCH OK desktop`, `FAREWATCH OK phone`, `exit=0`; `git status --porcelain docs/` empty; `sips -g pixelWidth` gives `1440` and `390` |
| 21 | PASS | `grep-exit=1` |
| 22 | PASS | `apps/web/lib/fares/serpApi.ts` / `apps/web/lib/fares/serpApi.ts` |
| 23 | PASS | `grep-exit=1` |
| 24 | PASS | `grep-exit=1` |
| 25 | PASS | `1` / `1` / `1` |
| 26 | PASS | `exit=0` |
| 27 | PASS | added lines only: `+import { runFareWatchDaily } from './fareWatch';`, four comment lines, `+  await runFareWatchDaily();`; no removed line. Line numbers: `111:  await runLoyaltyAlertsDaily();`, `116:  await runFareWatchDaily();`, `158:  const delivered = await runDailyDigest();` |
| 28 (A0b) | PASS | `grep-exit=1` / `token-exit=1` |
| 29 | PASS | `42` / `6` / `30` |

### Block A (#9), verbatim output

```
seed=0
plan=0
watch=0
badcode=1
empty=1
badnights=1
dupwatch=1
check=0
okNoPrice=1
failedPrice=1
zeroPrice=1
deal=0
dupdeal=1
reopen=0
notice=0
planDelete=0
0|0|0|0
s1=0
s2=1
s3=1
s4=1
u1=0
u2=1
```

### Block B (#10), verbatim output

```
down=0
1|0
up=0
0
```

## FW1-R2 sample run (stub transcript from the test's own output, key redacted)

```
FW1-R2 TRANSCRIPT request https://serpapi.com/search?engine=google_flights&departure_id=ATL%2CJFK&arrival_id=HND%2CNRT&outbound_date=2027-01-23&return_date=2027-01-30&type=1&adults=2&currency=USD&hl=en&gl=us&api_key=REDACTED
FW1-R2 TRANSCRIPT stored {"search_key":"2027-01-23|2027-01-30|2|ATL,JFK|HND,NRT","outbound":"2027-01-23","ret":"2027-01-30","adults":2,"departure_ids":"ATL,JFK","arrival_ids":"HND,NRT","status":"ok","failure":null,"price":700,"airlines":"ZQFW1 Air, ZQFW1 Wings","stops":1,"price_level":"low","typical_low":800,"typical_high":1200,"today":true}
FW1-R2 TRANSCRIPT deals [{"kind":"price_level","price":700,"open":true}]
```

## Cadence outcomes (Q2), from FW1-C6 and FW1-R4

| Days to outbound | Band | Days since latest attempt | Due |
|---|---|---|---|
| 10 | daily | 1 | yes |
| 10 | daily | 0 | no |
| 40 | every 3 days | 2 | no |
| 40 | every 3 days | 3 | yes |
| 100 | every 7 days | 6 | no |
| 100 | every 7 days | 7 | yes |
| 10 | daily | 0, attempt `failed` | no (a failed attempt counts) |
| 10 | daily | 0, attempt `empty` | no |
| any of 1 or more | — | no attempt yet | yes |
| 0 or less | — | any | never |

## Deal lifecycle (Q4 with A1), from FW1-R8 (one watch, target 500)

| Step | Check | Open deals after | Notices for the subscribed user |
|---|---|---|---|
| 1 | ok, price 450 | target at 450 | 1 (one ping) |
| 2 | ok, price 450 again | target at 450 (no new deal) | 1 (no ping) |
| 3 | ok, price 400 | target at 400 (the 450 one closed), new_low at 400 | 3 (one ping for both) |
| 4 | empty | unchanged | 3 |
| 5 | failed (`http`) | unchanged | 3 |
| 6 | ok, price 480 | target at 400 (still below target, kept); new_low closed (higher price) | 3 |
| 7 | ok, price 500 | none (target closed at the target; closing never pings) | 3 |

## Screenshots (#20 harness)

Harness: `/Users/andreianpilogov/b8-wt/fw1-harness/harness.mjs` (outside the repository; export it as
`FW1_HARNESS`). It seeds fabricated rows by SQL into `b8_fw1_throwaway`, serves the #19 build with
`next start` on port 3197 with the scheduler off, never calls the fare source, and removes its rows at the
end. PNGs (full size) in `/Users/andreianpilogov/b8-wt/fw1-harness/shots/`: `desktop-places-row.png`,
`desktop-home-airports.png`, `desktop-dialog.png`, `desktop-dashboard-bell.png`, `desktop-not-set-up.png`,
`phone-places-row.png`, `phone-home-airports.png`, `phone-dialog.png`; 900-px copies in `shots/small/`.

The harness caught one real layout defect, fixed in this task: at 390 px the Nights / Target grid let the
number field overflow the dialog's right edge (the dialog clips, so page `scrollWidth` stayed 390). The
inputs now carry `w-full min-w-0`. A field-inside-dialog assertion was added; on the old build it printed
`FAIL phone: every dialog field sits inside the dialog`, on the rebuilt one `ok`.

## Mutation probe

Removing the cap guard (`WHERE u.used < $1::int`) from `reserveFareSearch` made FW1-R5 fail
(`Tests  1 failed | 14 passed (15)`); restored, green.

## Deviations and notes

1. **Block S (#17)** prints the collapsed untracked directory `apps/web/app/api/v1/places/plans/[id]/fare-watch/`
   because `git status --porcelain` lists a new directory, not its file. The only file in it is the in-scope
   `route.ts`. With `-uall` the block is clean. Nothing outside the declared surface was touched.
2. **The typed place name in the harness is 60 unbroken characters, not 80**: `place_plans_name_length` caps a
   typed name at 60, so an 80-character name cannot be stored. 60 is the longest the row can ever show.
3. **Palette and formatting.** /places is gray (`gray-*`), and the new controls follow it; the home-airports
   Save button uses the app's outlined slate Add style, as `PlacePlans` does for Add plan. Prices use the
   contract's `formatFarePrice`, not `Intl.NumberFormat` as the uiux-promax skill says: the contract and
   FW1-C9 forbid `Intl` so the text is the same on every machine. The deal mark is a green badge with the
   word `Deal`.
4. **`FareWatchDialog.tsx` is about 260 lines**, above the skill's ~150 guideline. The spec's file list allows
   exactly four new components, so the history row is a function inside that file rather than its own file.
5. **Overlap sentence.** `Home and destination airports overlap.` shows in the dialog of a watch whose
   destinations cover every home airport. The watch PUT already refuses any destination that is a home
   airport, so this can only arise after the home airports are changed. The summary contract has no overlap
   field, so the row itself does not say it.
6. **Dashboard read failure.** `loadFareDealAlerts()` is wrapped in `.catch(() => [])` on the dashboard, so a
   failed fare read hides the card instead of failing the whole dashboard (commented in the page).
7. **`fareServerFacts()`** in `lib/fareWatch.ts` is the one reader of the two environment names; the settings
   route and /places call it (#18 stays one file).

## Cycle 2 (G3 return, amendments A3b to A3g), implementer, 2026-12-24

Same worktree, same scratch database, every command run plainly under `bash` (no `rtk`), each one's full
output kept in a scratch file and its exact last lines quoted below. A3a (the parser) is the contract's and
was done at G1 cycle 2; it is not touched here.

### What changed

- **A3b (N2, stale deals close).** `lib/fareWatchStore.ts` gains `closeStaleDeals` (one
  `UPDATE fare_deals SET closed_at = NOW() WHERE plan_id = $1 AND closed_at IS NULL AND NOT (search_key = ANY($2::text[]))`
  per watch, the keys from the contract's `planFareSearches` over Postgres's today, the stored home airports
  and the watch as stored) and the exported `closeStaleFareDeals` (every watch, one transaction). It runs:
  (i) first in `runFareWatchDaily`, before the key check, the lock, the cap and the push, so it also runs
  with no key; a failure is the fixed line `fare watch stale deals not closed` and the step carries on; the
  count is `closed` in the `fare watch pass done` line; (ii) inside the `putFareWatch` transaction after the
  upsert; (iii) inside the `saveHomeAirports` transaction after the upsert, for every watch. The watch write
  now reads the settings row `FOR SHARE`, so a concurrent home-airports write and a watch write serialise
  and each closes against the other's committed state. `pendingFareNotices` also leaves out a deal whose
  plan date has passed (`planIsPast`, the alert card's rule). The close only reads tables and runs the pure
  planner; it never sends a request.
- **A3c (N1 store half).** In the step, a check that was sent but whose `recordFareCheck` threw logs the
  fixed line `fare check not stored` and is counted as `unstored`, apart from `failed` (search failures).
- **A3d (N3).** The dashboard's fare read catch logs `fare deals load failed` through
  `createLogger('dashboard')` with the error's class only, then hides the card as before.
- **A3e (N4).** R3 is split. The first case keeps yesterday, today and beyond 330 days at zero calls and no
  usage. The second shifts the database's calendar for that one case: a test-only `vi.mock('@/lib/db')` in
  `fareRun.test.ts` rewrites `CURRENT_DATE` to `(CURRENT_DATE + n)` while `H.dayShift` is non-zero, with `n`
  computed by SQL so the shifted today is the 10th of next month. The current month plan then searches
  exactly two days, its 14th and 21st (asserted against SQL-built dates and the planner), with usage 2, on
  any real date. No JS clock is read; nothing in the scanned files changed for this.
- **A3f (N5, N6).** The dialog's Save uses the page's outlined Add style (`border border-slate-200
  text-slate-500 hover:border-slate-300 hover:text-slate-700`, as `PlacePlans` Add plan; `FareHomeAirports`
  Save is the same outlined slate shape). Only the price span is `font-mono`; `No fares found` and
  `Check failed` are in the body font. Palette note: /places is `gray-*` and the outlined buttons are
  `slate-*`, which is what the page's own Add plan button already does; I followed the file.
- **A3g (unraised note).** A watched plan's form is drawn only once its stored watch has been read; while
  the read is in flight there is no form, and a failed read shows the fixed sentence
  `This fare watch could not be loaded. Close it and try again.` (`FARE_DETAIL_FAILED`) and no form, never
  the server's text. With no key on the server, and also with no home airports, a watched plan's dialog
  still shows Turn off (with its in-dialog confirmation). The home-airports case is the same code path and
  the same reasoning; it was not named in A3g, so I record it here.

### Tests added or changed

- `apps/web/app/api/v1/fares/fareRun.test.ts`: new FW1-R13 (a deal on a departure already gone and a deal on
  a past plan close in a run with no key, zero fetch calls, only the skip line logged; a key with cap 0 then
  pings only for the current deal; `pendingFareNotices` leaves the past plan out even before any close; bell
  and summary see only the current deal), FW1-R14 (watch PUT through the route closes the old key's deal in
  the same request, a deal on the new key stays open, no push; a refused PUT closes nothing), FW1-R15
  (settings PUT through the route closes the old-departure-ids deals of two watches, keeps the deal on the
  new key; a refused PUT closes nothing). All three run under the file's throwing `globalThis.fetch` guard
  and assert `PUSHES` empty. New FW1-R6 (G3 A3c) case and the split FW1-R3 (G3 A3e) case described above.
  FW1-R9's last step changed: after the raw nights edit the run now closes both old-key deals, the summary
  says `deal: false` (A3b supersedes SPEC R9's "the old key's open deal stays").
- `apps/web/lib/fareWatchUi.test.ts`: new FW1-UI3c (only the prices are monospace), FW1-UI3d (Save is the
  outlined style, no `bg-*`, no `text-white`), FW1-UI4c (watched with no read answer: no field, no submit;
  the failure sentence is a constant and the read's catch shows no server text; with no key or no home
  airports Turn off is present; nothing to turn off on an unwatched plan); FW1-UI6 gains the A3d source
  check. FW1-UI2's button list lost the dialog's blank `Watch fares` submit, which is exactly what A3g removes.

### Mutation probes (each restored from a byte copy; `cmp` confirmed)

| Mutation | Result on #12 |
|---|---|
| Daily close call replaced by `closed = 0` | `Tests  2 failed \| 18 passed (20)` (R9, R13) |
| Close removed from the watch PUT | `Tests  1 failed \| 19 passed (20)` (R14) |
| Close removed from the settings PUT | `Tests  1 failed \| 19 passed (20)` (R15) |
| Past-plan filter removed from `pendingFareNotices` | `Tests  1 failed \| 19 passed (20)` (R13) |
| `fare check not stored` log line removed | `Tests  1 failed \| 19 passed (20)` (R6 A3c) |

### Acceptance commands, cycle 2

| # | Result | Exact last lines |
|---|---|---|
| G1 digests | PASS | `shasum -a 256 -c plan/tasks/FW1-fare-watch/G1.sha256`: all ten lines `OK`, then `exit=0` |
| 1 | PASS | `exit=0` |
| 3 | PASS | `exit=0` (preceded only by the Next ESLint plugin's informational `Pages directory cannot be found` line) |
| 4 | PASS | `Test Files  1 passed (1)` / `Tests  251 passed (251)` / `exit=0` |
| 5 | PASS | `Test Files  2 passed (2)` / `Tests  23 passed (23)` / `exit=0` (serpApi 8, fareWatchUi 15) |
| 6 | PASS | `Test Files  7 passed (7)` / `Tests  247 passed (247)` / `exit=0` / `0` |
| 11 | PASS | `Test Files  2 passed (2)` / `Tests  25 passed (25)` / `exit=0` |
| 12 | PASS | `Test Files  1 passed (1)` / `Tests  20 passed (20)` / `exit=0` (R1, R2 x2, R3 x2, R4, R5 x2, R6 x2, R7, R8, R9, R10, R11, R12 x2, R13, R14, R15) |
| 13 | PASS (first run) | `Test Files  71 passed (71)` / `Tests  661 passed (661)` / `exit=0` |
| 14 | PASS (first run) | `Test Files  172 passed (172)` / `Tests  2305 passed (2305)` / `exit=0` (cycle 1 was 2299: plus 3 contract tests from A3a and 3 UI tests here) |
| 15 | PASS | `Test Files  2 passed (2)` / `Tests  20 passed (20)` / `exit=0` |
| 17 (A2, `-uall`) | PASS | prints nothing, then `grep-exit=1` |
| 18 | PASS | `apps/web/lib/fareWatch.ts` (one line) |
| 19 | PASS | `exit=0`; route list still has `├ ƒ /api/v1/fares/settings`, `├ ƒ /api/v1/places/plans/[id]/fare-watch` and the four place-plan routes (`/api/v1/places/plans`, `/[id]`, `/[id]/trip`, `/[id]/visited`) |
| 20 | PASS (after one harness fix) | `FAREWATCH OK desktop` / `FAREWATCH OK phone` / `exit=0`; `git status --porcelain docs/` empty; `sips -g pixelWidth` gives `1440` and `390` |
| 21 | PASS | `grep-exit=1` |
| 22 | PASS | `apps/web/lib/fares/serpApi.ts` / `apps/web/lib/fares/serpApi.ts` |
| 23 | PASS | `grep-exit=1` |
| 24 | PASS | `grep-exit=1` |
| 25 | PASS | `1` / `1` / `1` |
| 26 | PASS | `exit=0` |
| 27 | PASS | added lines unchanged from cycle 1 (the import, four comment lines, the call); `111:  await runLoyaltyAlertsDaily();`, `116:  await runFareWatchDaily();`, `158:  const delivered = await runDailyDigest();` |
| 28 (A0b) | PASS | `grep-exit=1` / `token-exit=1` |

Not rerun in this cycle: #2, #7 to #10, #16 and #29 (no contract, migration, schema or gift-script change
here; #2, #4 and #28 were rerun by the guardian at G1 cycle 2). #16 was not in the list handed back.

### Harness (#20) additions

New DOM checks in `/Users/andreianpilogov/b8-wt/fw1-harness/harness.mjs` (outside the repository), each `ok`
on both widths where it applies:
- `dialog Save is outlined (bg rgba(0, 0, 0, 0), border 1px)` (desktop and phone);
- `only the price is monospace, got ["$450=mono","Check failed=body","No fares found=body","$600=mono"]` (fabricated
  harness prices; desktop and phone);
- desktop: with the page's `fetch` made to reject, `a failed read shows the fixed sentence and no form`;
- no-key server: `not-set-up: no form, Turn off present and works` (the watch is turned off through the
  dialog and the row's button then reads `Watch fares`).

The first harness run after the change printed `FAIL ... only the price is monospace, got ["none", ...]`:
the check's own price regex lost its backslash inside the harness's template literal, so it matched no
price span. Fixed in the harness (not the app), rerun green as above. New shot:
`shots/desktop-dialog-read-failed.png`; 900-px copies of it and `desktop-dialog.png` in `shots/small/`.

### Known limits, stated plainly

- A daily run that loaded its searches before a watch edit committed can still record a check under the
  old key after the edit and open a deal on it; the next daily run's close retires it before that run's
  push, but the same run's push can announce it once. Closing this would need `recordFareCheck` to re-check
  that its key is current; not in A3b and not done.
- The R3 shifted-day case relies on every store statement spelling the database day as `CURRENT_DATE`
  (upper case). The store and the migration's defaults do; the column default `checked_on DEFAULT
  CURRENT_DATE` is evaluated by Postgres and is not shifted, which that case does not depend on.
