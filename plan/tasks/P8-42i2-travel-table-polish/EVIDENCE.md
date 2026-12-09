# EVIDENCE — P8-42i2-travel-table-polish

Implementer's evidence bundle (BUILD.md §5.4). HEAD is `b587837`; the working tree is uncommitted.
Every check was run under `/bin/bash` 3.2 from the repo root on the final tree. Outputs are verbatim,
except the whole-suite integration run, which is cut to its counting line and `dom=`. Fixtures are
fabricated (`ZQ42I` names, point counts written as digits, no `$`, no cents).

## What changed

- D1: `updatedText(asOf, today)` in `apps/web/lib/domain/loyaltyBalances.ts` returns the age words
  alone (or `—`, or the as-of date before the device's day is known). `SOURCE_WORD` is deleted; nothing
  else used it. The stored `source`, the contract and every route are unchanged.
- D2: in `apps/web/components/LoyaltyMembershipLine.tsx`, `ROW_GRID`'s Balance column is
  `minmax(9.5rem,0.9fr)` and its Updated column `minmax(7.5rem,1fr)` (they were `minmax(0,…)`). The
  Balance cell is `whitespace-nowrap`, and the Updated cell is `sm:whitespace-nowrap`. Every row is its
  own grid, so `auto` columns would misalign rows; a floor on the shared template is what keeps a long
  balance inside its column. The header row uses the same template.
- `apps/web/components/TravelBalancesTable.tsx` did not need a change.
- Tests: the pins in the three T42i files now expect the bare age. T42i-U3 asserts the negative: the
  four rows with a reading carry all four sources (A email, B screenshot, E typed, F import), and none
  of the four words is in any row's cells (the desktop cells and the phone line two are the same
  elements; the camera button's own label `Update from screenshot` is excluded), nor any ` · ` in the
  Updated cell. U3 also renders a long balance (`1,234,567 points`, fabricated), asserts the nowrap
  classes and the column floors, and T42i-I2 asserts no source word on the Postgres-dated rows. No
  test was added or removed, so the counts are unchanged.

## Mutations (applied, run, restored byte-identical by script)

- `T42i-U3 M19`: the source word appended to the Updated cell again -> failed `T42i-U3`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U3 M20`: Balance and Updated columns back to a zero floor (`minmax(0,0.9fr)_minmax(0,1.3fr)`) -> failed `T42i-U3`; vitest `Tests  1 failed | 2 passed (3)`

M20 is caught by a class assertion: a string render cannot measure. The measurements below are the
real check of D2.

## Check 1

```
exit=0
```

## Check 2 (lint)

```
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
```

## Check 3

```
 Test Files  139 passed (139)
      Tests  1512 passed (1512)
   Start at  09:19:50
   Duration  9.31s (tests 61%, import 26%, transform 12%, worker 1%)

    Isolate  139 workers spawned · ~146ms startup each (spawn + environment, per file)
             at least ~2.75s faster with isolate: false — reuses workers across files instead of one per file
```

## Check 4

`apps/web/app/api/v1/loyalty/loyaltyBalances.test.ts`:
```

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  09:20:00
   Duration  1.05s (tests 36%, import 35%, transform 29%)
```
The whole integration suite (P8-42i's block #4):
```
0 477 0
dom=09
```

## Check 5

```
$ grep -nE "SOURCE_WORD|· \$\{|source\]" apps/web/lib/domain/loyaltyBalances.ts apps/web/components/LoyaltyMembershipLine.tsx apps/web/components/TravelBalancesTable.tsx; echo "grep exit=$?"
grep exit=1
```
(Not vacuous: the same pattern finds 2 lines in `b587837`'s `loyaltyBalances.ts`.)

## Check 6

```
$ grep -rnE "· (typed|email|screenshot|imported)'" apps/web/lib apps/web/app/api/v1/loyalty --include='*.test.ts'; echo "grep exit=$?"
grep exit=1
```
The negative assertions are described under "What changed" (T42i-U3 and T42i-I2).

## Check 7

```
exit=0
ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

## Check 8 (browser, scratch database)

Harness: a copy of `apps/web/scripts/screenshots.mjs` in the session scratchpad
(`travel-shots-i2.mjs`), with its own `b8_screens` database (dropped afterwards) and fabricated
`ZQ42I` rows. The rows include `10,505 points` read 2 days ago by screenshot (the owner's case),
`1,234,567 points` read 400 days ago (`13 months ago`, with the dot), and `2,345,678 miles`. For the
run only, `apps/web/next.config.ts` got `distDir` and `allowedDevOrigins`; it was restored from a copy
straight after, and `git status` does not list it. Headless Chrome; desktop sizes with the sidebar
open, as the owner saw it.

Method, per row, read back from the DOM. The Updated text node's Range `getClientRects().length`, and
the Updated element's `scrollHeight <= lineHeight * 1.5`. Whether the amber dot's centre is on the age
text's line. The balance text node's rect count. The gap is the age text's left edge minus the balance
text's right edge, measured when both are on one line (desktop). On the phone they are on different
lines by design (balance on line one, age on line two), so there is no gap to measure there.

desktop-1470: scrollWidth 1470 <= innerWidth 1470 -> true; console lines 2 (DevTools info and HMR connected), no hydration warning
| row | balance | updated | updated text rects | updated scrollHeight / lineHeight | one line | dot on the age's line | balance text rects | balance and updated on one line | gap px (updated left - balance right) |
|---|---|---|---|---|---|---|---|---|---|
| 2 | 0 points | 12 days ago | 1 | 20 / 20 | true | — | 1 | true | 12 |
| 5 | 33 points | yesterday | 1 | 20 / 20 | true | — | 1 | true | 12 |
| 4 | 10,505 points | 2 days ago | 1 | 20 / 20 | true | — | 1 | true | 12 |
| 7 | 1,234,567 points | 13 months ago | 1 | 20 / 20 | true | true | 1 | true | 12 |
| 1 | 9 points | 3 months ago | 1 | 20 / 20 | true | true | 1 | true | 12 |
| 3 | — | — | 1 | 20 / 20 | true | true | 1 | true | 12 |
| 6 | 2,345,678 miles | 3 days ago | 1 | 20 / 20 | true | — | 1 | true | 12 |

desktop-1280: scrollWidth 1280 <= innerWidth 1280 -> true; console lines 2 (DevTools info and HMR connected), no hydration warning
| row | balance | updated | updated text rects | updated scrollHeight / lineHeight | one line | dot on the age's line | balance text rects | balance and updated on one line | gap px (updated left - balance right) |
|---|---|---|---|---|---|---|---|---|---|
| 2 | 0 points | 12 days ago | 1 | 20 / 20 | true | — | 1 | true | 12 |
| 5 | 33 points | yesterday | 1 | 20 / 20 | true | — | 1 | true | 12 |
| 4 | 10,505 points | 2 days ago | 1 | 20 / 20 | true | — | 1 | true | 12 |
| 7 | 1,234,567 points | 13 months ago | 1 | 20 / 20 | true | true | 1 | true | 12 |
| 1 | 9 points | 3 months ago | 1 | 20 / 20 | true | true | 1 | true | 12 |
| 3 | — | — | 1 | 20 / 20 | true | true | 1 | true | 12 |
| 6 | 2,345,678 miles | 3 days ago | 1 | 20 / 20 | true | — | 1 | true | 12 |

phone-390: scrollWidth 390 <= innerWidth 390 -> true; console lines 2 (DevTools info and HMR connected), no hydration warning
| row | balance | updated | updated text rects | updated scrollHeight / lineHeight | one line | dot on the age's line | balance text rects | balance and updated on one line | gap px (updated left - balance right) |
|---|---|---|---|---|---|---|---|---|---|
| 2 | 0 points | 12 days ago | 1 | 16 / 16 | true | — | 1 | false | n/a (different lines) |
| 5 | 33 points | yesterday | 1 | 16 / 16 | true | — | 1 | false | n/a (different lines) |
| 4 | 10,505 points | 2 days ago | 1 | 16 / 16 | true | — | 1 | false | n/a (different lines) |
| 7 | 1,234,567 points | 13 months ago | 1 | 16 / 16 | true | true | 1 | false | n/a (different lines) |
| 1 | 9 points | 3 months ago | 1 | 16 / 16 | true | true | 1 | false | n/a (different lines) |
| 3 | — | — | 1 | 16 / 16 | true | true | 1 | false | n/a (different lines) |
| 6 | 2,345,678 miles | 3 days ago | 1 | 16 / 16 | true | — | 1 | false | n/a (different lines) |

Every Updated text is one line at all three sizes. Every balance is one line. At both desktop sizes
the gap is 12 px for every row, which is the grid's column gap (`gap-x-3`) and at least the 8 px asked
for. Screenshots (not committed):
- `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i2/desktop-1470.png`
- `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i2/desktop-1280.png`
- `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i2/phone-390.png`

## Check 9 (scope)

```
$ git status --short
 M apps/web/app/api/v1/loyalty/loyaltyBalances.test.ts
 M apps/web/components/LoyaltyMembershipLine.tsx
 M apps/web/lib/domain/loyaltyBalances.test.ts
 M apps/web/lib/domain/loyaltyBalances.ts
 M apps/web/lib/loyaltyBalancesUi.test.ts
 M plan/QUEUE.md
?? plan/tasks/P8-42i2-travel-table-polish/
```
Only the allowed files changed: `apps/web/lib/domain/loyaltyBalances.ts`, `apps/web/components/LoyaltyMembershipLine.tsx`
and the three T42i test files, plus `plan/`.
