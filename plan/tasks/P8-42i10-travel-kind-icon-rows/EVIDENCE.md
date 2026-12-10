# EVIDENCE — P8-42i10-travel-kind-icon-rows

Implementer's evidence bundle (BUILD.md §5.4). HEAD is `368e37b`; the working tree is uncommitted.
Checks were run under `/bin/bash` 3.2 from the repo root on the final tree. Outputs are verbatim,
except the whole-suite integration run, which is cut to its counting line and `dom=`. Data is
fabricated.

## What changed

- New `components/LoyaltyKindIcon.tsx`, the one source for the mapping:
  - `KIND_ICON`: hotel `Hotel`, airline `Plane`, card points `CreditCard`, travel cash `Wallet`, car
    `Car`, other `Tag`;
  - `KIND_WORD`: the singular words (`Hotel`, `Airline`, `Card points`, `Travel cash`, `Car`, `Other`);
  - a component that draws the icon (16 px, `text-gray-400`, `shrink-0`, `aria-hidden`, `data-kind`)
    followed by `<span class="sr-only">` with the word.
- `components/TravelBalancesTable.tsx`: the chips take their icons from `KIND_ICON`. Chip markup is
  unchanged.
- `components/LoyaltyMembershipLine.tsx`: the desktop Program cell (group-first rows) and the phone
  line-one name (every row) are each a flex line: kind icon, hidden word, then the name in
  `<span class="min-w-0 truncate">`. The icon never shrinks and the name truncates. The `title` (the
  program name) is unchanged.

## Tests (assertions only; counts unchanged)

`lib/loyaltyBalancesUi.test.ts`:
- **Pins changed because the cell's markup changed:** the `phoneProgram` helper reads the name from
  the last span, and the exact Program-cell assertion now includes the icon and the hidden word.
- **New `kindLead` helper.** It requires a cell to start with an `aria-hidden` svg carrying
  `text-gray-400 shrink-0` and `data-kind`, then the sr-only word, then the name span. Asserted for:
  - every phone line-one name (all six rows: hotel/`Hotel`, airline/`Airline`, card points/`Card points`);
  - every desktop group-first Program cell (A, C, F);
  - later rows of a group, which have no Program cell.
- **Same mapping as the chips.** The hotel chip still starts with the `lucide-hotel` svg, and the row's
  icon is the same lucide icon as the chip's.

## Mutations (applied by script, run, restored byte-identical)

- `T42i-U3 M51`: the kind icon missing on the phone rows -> failed `T42i-U3`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U3 M52`: the wrong kind's icon (an airline's plane on a hotel) -> failed `T42i-U3`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U3 M53`: the sr-only kind word removed -> failed `T42i-U3`; vitest `Tests  1 failed | 2 passed (3)`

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
   Start at  08:54:37
   Duration  8.73s (tests 60%, import 26%, transform 12%, worker 1%)

    Isolate  139 workers spawned · ~151ms startup each (spawn + environment, per file)
             at least ~2.85s faster with isolate: false — reuses workers across files instead of one per file
```
## Check 4 (P8-42i SPEC block #4, whole integration suite)
```
0 477 0
dom=10
```
## Check 6
```
exit=0
```
## Check 7
```
exit=0
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```
## P8-42i block #8
```
done
```
## P8-42i block #10
```
OK removed headings
OK removed components
OK add forms intact
OK expiry phrase source
```

## Check 8 (browser)

The harness is a copy of `screenshots.mjs` in the session scratchpad (`travel-shots-i10.mjs`), with its
own `b8_screens` database (dropped afterwards) and the short and long fabricated names of P8-42i7.
`apps/web/.next/dev` was cleared before the run. `next.config.ts` was patched for the run, restored
from its copy, and is not in `git status`.

Text lines are counted without the sr-only word: its 1 px clipped box sits at its own vertical offset
and would otherwise count as a line.

**desktop-1470**: scrollWidth 1470 <= innerWidth 1470 -> true; copy still works (check true, clipboard `ZQ42I00000042`); console 2 lines, no hydration warning.

| row | program | height px | text lines (sr-only excluded) | note | icon (data-kind, lucide, px) | hidden word | name truncated | icon left of the name |
|---|---|---|---|---|---|---|---|---|
| 9 | Aurora Stays | 44 | 1 | false | hotel, lucide-hotel, 16x16 | `Hotel` | false | true |
| 11 | HotelAurora Stays | 44 | 1 | false | — (later row of the group: no Program cell on desktop) | — | — | — |
| 8 | Skyline Air | 44 | 1 | false | airline, lucide-plane, 16x16 | `Airline` | false | true |
| 10 | AirlineSkyline Air | 44 | 1 | false | — (later row of the group: no Program cell on desktop) | — | — | — |
| 3 | ZQ42I Atmos Rewards | 44 | 1 | false | airline, lucide-plane, 16x16 | `Airline` | false | true |
| 6 | AirlineZQ42I Atmos Rewards | 44 | 1 | false | — (later row of the group: no Program cell on desktop) | — | — | — |
| 2 | ZQ42I Bank Points | 44 | 1 | true | card_currency, lucide-credit-card, 16x16 | `Card points` | false | true |
| 5 | Card pointsZQ42I Bank Points | 44 | 1 | true | — (later row of the group: no Program cell on desktop) | — | — | — |
| 4 | ZQ42I Harbour Hotels | 44 | 1 | false | hotel, lucide-hotel, 16x16 | `Hotel` | false | true |
| 7 | HotelZQ42I Harbour Hotels | 44 | 1 | false | — (later row of the group: no Program cell on desktop) | — | — | — |
| 1 | ZQ42I Very Long Program Name Rewards Club International | 44 | 1 | false | other, lucide-tag, 16x16 | `Other` | true | true |

**desktop-1280**: scrollWidth 1280 <= innerWidth 1280 -> true; copy still works (check true, clipboard `ZQ42I00000042`); console 2 lines, no hydration warning.

| row | program | height px | text lines (sr-only excluded) | note | icon (data-kind, lucide, px) | hidden word | name truncated | icon left of the name |
|---|---|---|---|---|---|---|---|---|
| 9 | Aurora Stays | 44 | 1 | false | hotel, lucide-hotel, 16x16 | `Hotel` | false | true |
| 11 | HotelAurora Stays | 44 | 1 | false | — (later row of the group: no Program cell on desktop) | — | — | — |
| 8 | Skyline Air | 44 | 1 | false | airline, lucide-plane, 16x16 | `Airline` | false | true |
| 10 | AirlineSkyline Air | 44 | 1 | false | — (later row of the group: no Program cell on desktop) | — | — | — |
| 3 | ZQ42I Atmos Rewards | 44 | 1 | false | airline, lucide-plane, 16x16 | `Airline` | true | true |
| 6 | AirlineZQ42I Atmos Rewards | 44 | 1 | false | — (later row of the group: no Program cell on desktop) | — | — | — |
| 2 | ZQ42I Bank Points | 44 | 1 | true | card_currency, lucide-credit-card, 16x16 | `Card points` | true | true |
| 5 | Card pointsZQ42I Bank Points | 44 | 1 | true | — (later row of the group: no Program cell on desktop) | — | — | — |
| 4 | ZQ42I Harbour Hotels | 44 | 1 | false | hotel, lucide-hotel, 16x16 | `Hotel` | true | true |
| 7 | HotelZQ42I Harbour Hotels | 44 | 1 | false | — (later row of the group: no Program cell on desktop) | — | — | — |
| 1 | ZQ42I Very Long Program Name Rewards Club International | 44 | 1 | false | other, lucide-tag, 16x16 | `Other` | true | true |

**phone-390**: scrollWidth 390 <= innerWidth 390 -> true; copy still works (check true, clipboard `ZQ42I00000042`); console 2 lines, no hydration warning.

| row | program | height px | text lines (sr-only excluded) | note | icon (data-kind, lucide, px) | hidden word | name truncated | icon left of the name |
|---|---|---|---|---|---|---|---|---|
| 9 | Aurora Stays | 64 | 2 | false | hotel, lucide-hotel, 16x16 | `Hotel` | true | true |
| 11 | Aurora Stays | 52 | 2 | false | hotel, lucide-hotel, 16x16 | `Hotel` | false | true |
| 8 | Skyline Air | 64 | 2 | false | airline, lucide-plane, 16x16 | `Airline` | false | true |
| 10 | Skyline Air | 64 | 2 | false | airline, lucide-plane, 16x16 | `Airline` | false | true |
| 3 | ZQ42I Atmos Rewards | 52 | 2 | false | airline, lucide-plane, 16x16 | `Airline` | false | true |
| 6 | ZQ42I Atmos Rewards | 52 | 2 | false | airline, lucide-plane, 16x16 | `Airline` | true | true |
| 2 | ZQ42I Bank Points | 70 | 3 | true | card_currency, lucide-credit-card, 16x16 | `Card points` | true | true |
| 5 | ZQ42I Bank Points | 70.8 | 3 | true | card_currency, lucide-credit-card, 16x16 | `Card points` | true | true |
| 4 | ZQ42I Harbour Hotels | 64 | 2 | false | hotel, lucide-hotel, 16x16 | `Hotel` | true | true |
| 7 | ZQ42I Harbour Hotels | 52 | 2 | false | hotel, lucide-hotel, 16x16 | `Hotel` | true | true |
| 1 | ZQ42I Very Long Program Name Rewards Club International | 52 | 2 | false | other, lucide-tag, 16x16 | `Other` | true | true |

Every desktop row is 44 px and one line. On the phone, rows without a note are two lines (52 or 64 px)
and rows with a note three (70 px), the same heights as before this change. There is no horizontal
scroll.

On the phone, line one is 24 px narrower (the icon and its gap), so `Aurora Stays` now truncates
beside a five-digit balance. That is the truncation D3 accepts.

Screenshots (not committed), in `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i10/`:
- `desktop-1470-table.png`
- `desktop-1280-table.png`
- `phone-390-table.png`

The `-copied` shots and `warm-up-*` are from the same run.

## Check 9 (scope)
```
$ git status --short
 M apps/web/components/LoyaltyMembershipLine.tsx
 M apps/web/components/TravelBalancesTable.tsx
 M apps/web/lib/loyaltyBalancesUi.test.ts
?? apps/web/components/LoyaltyKindIcon.tsx
?? plan/tasks/P8-42i10-travel-kind-icon-rows/
```
