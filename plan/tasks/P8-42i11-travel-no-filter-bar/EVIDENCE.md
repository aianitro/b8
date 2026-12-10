# EVIDENCE — P8-42i11-travel-no-filter-bar

Implementer's evidence bundle (BUILD.md §5.4). HEAD is `20e5b34`; the working tree is uncommitted.
Checks were run under `/bin/bash` 3.2 from the repo root on the final tree. Outputs are verbatim,
except the whole-suite integration run, which is cut to its counting line and `dom=`. Data is
fabricated.

## What changed

- **`components/TravelBalancesTable.tsx`.** The chip row is removed: the `nav` with All, the kind chips
  and Needs attention, the `Chip` component and `CHIP_LABEL`. The `filter` prop is gone, and so is the
  `Nothing matches this filter.` branch. The table follows the tabs directly. The `lucide-react` and
  `LoyaltyKindIcon` imports used only by the chips are gone; `LoyaltyKindIcon.tsx` stays, because the
  rows use it.
- **`lib/loyaltyBalancesView.ts`.**
  - Removed: `KIND_FILTERS`, `BalanceFilter`, `balanceFilter` (the parsing), `chipCounts`,
    `matchesFilter`, and the row's `attention` flag (it fed only the chip count and the attention
    filter).
  - `visibleGroups(rows, filter)` became `groupRows(rows)`.
  - Unchanged: the marks (`due`, `findings`, `lateTransfer`) and the tab parsing.
- **`components/TravelBoard.tsx`.** The `filter` prop and the `balanceFilter` import are removed.
- **`app/travel/page.tsx`.** It no longer passes `filter={params.filter}`. An old `filter=` URL is
  simply ignored: 200, every row.

## Tests

**`lib/loyaltyBalancesUi.test.ts`**

Removed assertions:
- the `chip()` helper;
- U2 (g):
  - the chip texts `All 6`, `Hotels 2`, `Airlines 2` and `Card points 2`;
  - the absent `Travel cash`, `Car` and `Other` chips;
  - `Needs attention 4`;
  - the P8-42i9 icon-chip checks: title, svg, sr-only word, count only;
  - `All` and `Needs attention` having no svg;
  - the zero-count chips `Needs attention 0` and `All 6`;
  - the count unchanged on another day;
- U3 (c):
  - the rows under `filter=hotel` (A, B) and `filter=attention` (A, D, F, E), with their unfiltered
    chip counts and the active-chip state;
  - the group-first marker on the first VISIBLE row under a filter, and the phone line-one names under
    `filter=attention`;
  - `filter=hotel` with no hotel giving `Nothing matches this filter.` and `All 4`;
  - the chip hrefs (`/travel?tab=balances`, `…&amp;filter=card_currency`, `…&amp;filter=attention`);
- U3 (d): the chip-vs-row icon comparison;
- U3 (h): the page regex `tab={params.tab} filter={params.filter}`.

Added in their place:
- **Balances, every fixture.** No `data-filter`, no `Filter memberships`, no `Needs attention`, no
  `All <n>`. The marks are still asserted per row, as before.
- **The empty household.** It renders no `data-filter` and no `data-attention`.
- **Another day.** It changes no mark.
- **Retired filter values.** `filter=hotel`, `attention`, `card_currency`, unknown `elite`, wrong-case
  `Hotel` and repeated `['hotel','car']` each render every row (A, B, C, D, F, E) with 3 group-first
  markers, no `Nothing matches this filter.` and no chips. A household with no hotel and `filter=hotel`
  renders its four rows. Tab links carry no filter.
- **Row icons.** The desktop Program cells' icons are `lucide-hotel`, `lucide-plane` and
  `lucide-credit-card` (the shared mapping, now asserted on the rows).
- **The page.** Its JSX ends `tab={params.tab} />` and contains no `params.filter`.

Two test titles changed wording; the `T42i-U2:` and `T42i-U3:` prefixes are unchanged.

**`lib/loyaltyBookingUi.test.ts` line 119 and `lib/loyaltyFlightUi.test.ts` line 167.** The page-JSX
regex no longer expects ` filter={params.filter}`. Both lines are inside P8-42i's allowed ranges (#8
prints `done`). These two files were not in the ITEM's scope list. They had to change because they
pin the page's exact JSX, which lost the prop; nothing else in them changed.

**`app/api/v1/loyalty/loyaltyBalances.test.ts` (T42i-I1).** The chip assertion
`data-filter="attention" … Needs attention <marked>` is replaced by: no `data-filter`, no `Needs
attention`. The marked-row count is still computed from the row marks and must be at least 3.

Counts are unchanged: 139 files and 1512 tests; the integration file has 2 tests.

## Mutations (applied by script, run, restored byte-identical)

- `T42i-U2 M54`: the chip row still rendered -> failed `T42i-U2`, `T42i-U3`; vitest `Tests  2 failed | 1 passed (3)`
- `T42i-U3 M55`: filter=hotel still filtering the rows -> failed `T42i-U3`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U3 M56`: the empty-state sentence still reachable -> failed `T42i-U3`; vitest `Tests  1 failed | 2 passed (3)`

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
   Start at  09:30:38
   Duration  8.53s (tests 62%, import 26%, transform 11%, worker 1%)

    Isolate  139 workers spawned · ~145ms startup each (spawn + environment, per file)
             at least ~2.73s faster with isolate: false — reuses workers across files instead of one per file
```
## Check 4
Whole integration suite (P8-42i block #4):
```
0 477 0
dom=10
```
`loyaltyBalances.test.ts`:
```

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  09:31:52
   Duration  1.11s (tests 35%, import 34%, transform 30%)
```
## Check 6
```
exit=0
```
(The gift-surface script never used `filter=`: `grep -n "filter=" apps/web/scripts/gifts-surface-check.mjs` prints nothing.)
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

The harness is a copy of `screenshots.mjs` in the session scratchpad (`travel-shots-i11.mjs`), with its
own `b8_screens` database (dropped afterwards) and fabricated data. `apps/web/.next/dev` was cleared
before the run. `next.config.ts` was patched for the run, restored from its copy, and is not in
`git status`.

| size | URL | rows | chips (`[data-filter]`) | `Nothing matches this filter.` | `Needs attention` | tabs-to-table gap px | row heights px | scroll width <= viewport | console |
|---|---|---|---|---|---|---|---|---|---|
| desktop-1470 | `/travel` | 11 | 0 | false | false | 16 | 44, 44, 44, 44, 44, 44, 44, 44, 44, 44, 44 | true | 2 lines, no hydration warning |
| desktop-1470 | `/travel?tab=balances&filter=hotel` | 11 | 0 | false | false | 16 | 44, 44, 44, 44, 44, 44, 44, 44, 44, 44, 44 | true | 2 lines, no hydration warning |
| desktop-1470 | `/travel?tab=balances&filter=attention` | 11 | 0 | false | false | 16 | 44, 44, 44, 44, 44, 44, 44, 44, 44, 44, 44 | true | 2 lines, no hydration warning |
| phone-390 | `/travel` | 11 | 0 | false | false | 16 | 64, 52, 64, 64, 52, 52, 70, 71, 64, 52, 52 | true | 2 lines, no hydration warning |
| phone-390 | `/travel?tab=balances&filter=hotel` | 11 | 0 | false | false | 16 | 64, 52, 64, 64, 52, 52, 70, 71, 64, 52, 52 | true | 2 lines, no hydration warning |
| phone-390 | `/travel?tab=balances&filter=attention` | 11 | 0 | false | false | 16 | 64, 52, 64, 64, 52, 52, 70, 71, 64, 52, 52 | true | 2 lines, no hydration warning |

The table now starts 16 px under the tabs. The old filter URLs render the same 11 rows as `/travel`.
Rows are still 44 px on desktop and 52 to 71 px on the phone, as before this change.

Screenshots (not committed), in `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i11/`:
- `desktop-1470-plain.png`
- `desktop-1470-old-filter-hotel.png`
- `phone-390-plain.png`
- `phone-390-old-filter-hotel.png`

## Check 9 (scope)
```
$ git status --short
 M apps/web/app/api/v1/loyalty/loyaltyBalances.test.ts
 M apps/web/app/travel/page.tsx
 M apps/web/components/TravelBalancesTable.tsx
 M apps/web/components/TravelBoard.tsx
 M apps/web/lib/loyaltyBalancesUi.test.ts
 M apps/web/lib/loyaltyBalancesView.ts
 M apps/web/lib/loyaltyBookingUi.test.ts
 M apps/web/lib/loyaltyFlightUi.test.ts
?? plan/tasks/P8-42i11-travel-no-filter-bar/
```
