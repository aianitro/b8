# EVIDENCE — P8-42i4-travel-card-icon-everywhere

Implementer's evidence bundle (BUILD.md §5.4). HEAD is `c0bf4cf`; the working tree is uncommitted.
Checks were run under `/bin/bash` 3.2 from the repo root on the final tree. Outputs are verbatim,
except the whole-suite integration run, which is cut to its counting line and `dom=`. Data is
fabricated (`ZQ42I`).

## What changed

- `components/LoyaltyCardPopup.tsx` now serves every row. A linked row's icon is highlighted:
  `bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200 hover:bg-blue-100`, named
  `Card: <cardAccountName>`. An unlinked row's icon is muted: `text-gray-400 hover:bg-gray-100
  hover:text-gray-600`, with no fill and no ring, named `Link a card`. The two states therefore differ
  by a filled, ringed background as well as by hue. `data-card-state` is `linked` or `unlinked`.
  - The colours are the design system's badge pair (`bg-blue-50 text-blue-700`). The skill's table
    lists blue as "operational"; the ITEM names this pair explicitly, and the badge row of the skill
    already uses it as an "on" chip, so I followed the ITEM.
  - The same native `<dialog>` (closed, server-rendered) holds `LoyaltyCardLink` unchanged. Its
    heading is the card name when linked and `Link a card` otherwise. Linked rows show details and
    Unlink; unlinked rows show the picker, `Set benefit` and the earn-rate controls.
- `components/LoyaltyMembershipLine.tsx`: one grid for all rows (the A1 `UNLINKED_GRID` and the
  `linked` column switches are gone). Every row draws the icon in the slot left of the camera.
- `components/LoyaltyRowExpansion.tsx`: nothing about a card. `LoyaltyLinkCard` and the
  `cardChoices` prop are removed.
- `components/LoyaltyLinkCard.tsx`: deleted.
- `LoyaltyCardLink.tsx` and `gifts-surface-check.mjs` are unchanged. The 42b rules hold; the carried
  card and earn tests pass.

## Tests

`lib/loyaltyBalancesUi.test.ts` only. T42i-U4's card block was rewritten to assert:
- no `Card` header;
- for every row, exactly one icon button in its cells: A highlighted (`bg-blue-50`, `text-blue-700`,
  `ring-1`, `ring-blue-200`; no `text-gray-400`) named `Card: ZQ42I Travel Card`; every other row muted
  (`text-gray-400`; no `bg-blue-50`, `ring-1` or `text-blue-700`) named `Link a card`;
- one closed `<dialog>` per row with a Close control;
- A's dialog holds the card name, `ZQ42I Night Benefit`, `Annual fee posted 2026-01-05`,
  `No estimate for this unit`, `Unlink card` and `Set benefit`, and no picker;
- each unlinked dialog holds the picker, `ZQ42I Spare Card`, `Set benefit` and `Set earn rates`, and
  no `Unlink card`;
- no expansion contains `Link a card`, the picker, `Set benefit`, `Set earn rates`, `Unlink`, a card
  name or a `<dialog>`;
- six icons and six dialogs on the page;
- every row's phone grid is `minmax(0,1fr)_auto_2rem_2rem_2rem`.

The A1 slot assertions were replaced. The counts are unchanged (139 files, 1512 tests).

## Mutations (applied by script, run, restored byte-identical)

- `T42i-U4 M26`: the card icon missing on an unlinked row -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U4 M27`: linked and unlinked icons identical -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U4 M28`: a card control left in an unlinked row expansion -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U4 M29`: the unlinked dialog without the picker -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`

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
   Start at  15:31:06
   Duration  8.60s (tests 61%, import 25%, transform 12%, worker 1%)

    Isolate  139 workers spawned · ~144ms startup each (spawn + environment, per file)
             at least ~2.72s faster with isolate: false — reuses workers across files instead of one per file
```
## Check 4
P8-42i SPEC block #4, whole suite:
```
0 477 0
dom=09
```
`loyaltyBalances.test.ts`:
```

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  15:32:23
   Duration  1.11s (import 35%, transform 32%, tests 32%)
```
## Check 6
```
exit=0
```
Live run of `node apps/web/scripts/gifts-surface-check.mjs`, tags only (the detail lines carry other
steps' fixture figures):
```
H1 PASS H2 PASS H3 PASS H4 PASS H5 PASS H6 PASS H7 PASS H8 PASS H9 PASS H10 PASS H11 PASS H12 PASS H13 PASS H14 PASS H15 PASS H16 PASS H17 PASS H18 PASS H19 PASS H20 PASS H21 PASS H22 PASS
OK H1-H22
exit=0
```
The first two attempts failed before any step: `H1 FAIL timed out waiting for http://127.0.0.1:3198/login`
both times. The dev server never answered. The cause was in the dev build cache:
`apps/web/.next/dev/cache` held iCloud conflict copies (`cache 2`, `00000078 2.sst`, ...) that were
dataless placeholders (`find .next -flags +dataless`). I deleted `apps/web/.next/dev` (a gitignored
build cache) and the third run passed as shown. No source file was involved.

## Check 7
```
exit=0
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

## Check 8 (browser)

The harness is a copy of `screenshots.mjs` in the session scratchpad (`travel-shots-i4.mjs`), with its
own `b8_screens` database (dropped afterwards). The data: `ZQ42I Travel Card` linked to one
membership, `ZQ42I Spare Card` free. Real CDP mouse clicks on the icons, a real Escape key, and a
click on the backdrop at 4,4. For the run only, `next.config.ts` got `distDir` and
`allowedDevOrigins`; it was restored from its copy and is not in `git status`.

**phone-390**: scrollWidth 390 <= innerWidth 390 -> true; console: `info: Download the React DevTools for a better development e`; `log: [HMR] connected` (no hydration warning, no error)
| row | icon name | state | icon background | ring | icon / camera / chevron left px | expansion mentions a card |
|---|---|---|---|---|---|---|
| 3 | Link a card | unlinked | none | false | 254 / 298 / 342 | false |
| 6 | Link a card | unlinked | none | false | 254 / 298 / 342 | false |
| 2 | Link a card | unlinked | none | false | 254 / 298 / 342 | false |
| 5 | Link a card | unlinked | none | false | 254 / 298 / 342 | false |
| 4 | Card: ZQ42I Travel Card | linked | filled | true | 254 / 298 / 342 | false |
| 7 | Link a card | unlinked | none | false | 254 / 298 / 342 | false |
| 1 | Link a card | unlinked | none | false | 254 / 298 / 342 | false |
- linked dialog, openedByClick: open=true, focus on icon=false, focus inside dialog=true (`Close`), dialog 16..374 px, no horizontal scroll=true
- linked dialog, afterEscape: open=false, focus on icon=true, focus inside dialog=false (`Card: ZQ42I Travel Card`), dialog 0..0 px, no horizontal scroll=true
- linked dialog, afterBackdropClick: open=false, focus on icon=true, focus inside dialog=false (`Card: ZQ42I Travel Card`), dialog 0..0 px, no horizontal scroll=true
- unlinked dialog, openedByClick: open=true, focus on icon=false, focus inside dialog=true (`Close`), dialog 16..374 px, no horizontal scroll=true
- unlinked dialog, afterEscape: open=false, focus on icon=true, focus inside dialog=false (`Link a card`), dialog 0..0 px, no horizontal scroll=true
- unlinked dialog, afterBackdropClick: open=false, focus on icon=true, focus inside dialog=false (`Link a card`), dialog 0..0 px, no horizontal scroll=true

**desktop-1470**: scrollWidth 1470 <= innerWidth 1470 -> true; console: `info: Download the React DevTools for a better development e`; `log: [HMR] connected`; `log: [Fast Refresh] rebuilding`; `log: [Fast Refresh] done in 515ms` (no hydration warning, no error)
| row | icon name | state | icon background | ring | icon / camera / chevron left px | expansion mentions a card |
|---|---|---|---|---|---|---|
| 3 | Link a card | unlinked | none | false | 1205 / 1249 / 1293 | false |
| 6 | Link a card | unlinked | none | false | 1205 / 1249 / 1293 | false |
| 2 | Link a card | unlinked | none | false | 1205 / 1249 / 1293 | false |
| 5 | Link a card | unlinked | none | false | 1205 / 1249 / 1293 | false |
| 4 | Card: ZQ42I Travel Card | linked | filled | true | 1205 / 1249 / 1293 | false |
| 7 | Link a card | unlinked | none | false | 1205 / 1249 / 1293 | false |
| 1 | Link a card | unlinked | none | false | 1205 / 1249 / 1293 | false |
- linked dialog, openedByClick: open=true, focus on icon=false, focus inside dialog=true (`Close`), dialog 479..991 px, no horizontal scroll=true
- linked dialog, afterEscape: open=false, focus on icon=true, focus inside dialog=false (`Card: ZQ42I Travel Card`), dialog 0..0 px, no horizontal scroll=true
- linked dialog, afterBackdropClick: open=false, focus on icon=true, focus inside dialog=false (`Card: ZQ42I Travel Card`), dialog 0..0 px, no horizontal scroll=true
- unlinked dialog, openedByClick: open=true, focus on icon=false, focus inside dialog=true (`Close`), dialog 479..991 px, no horizontal scroll=true
- unlinked dialog, afterEscape: open=false, focus on icon=true, focus inside dialog=false (`Link a card`), dialog 0..0 px, no horizontal scroll=true
- unlinked dialog, afterBackdropClick: open=false, focus on icon=true, focus inside dialog=false (`Link a card`), dialog 0..0 px, no horizontal scroll=true
- link flow: row 3 before: `Link a card`, state unlinked. `ZQ42I Spare Card` was chosen in its dialog's picker (a real `change` event on the select, so the component's existing PATCH ran). After `router.refresh()`: icon `Card: ZQ42I Spare Card`, state linked, background filled, dialog still open and now showing `Unlink card`=true. After Escape: closed, focus on the icon=true. Database: `card_account_id` = `zq42i-spare`.

Icon, camera and chevron share one left edge per column across every row at both widths
(254/298/342 at 390, 1205/1249/1293 at 1470).

Screenshots (not committed), in `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i4/`:
- `phone-390-table.png`
- `phone-390-linked-dialog-open.png`
- `phone-390-unlinked-dialog-open.png`
- `desktop-1470-table.png`
- `desktop-1470-linked-dialog-open.png`
- `desktop-1470-unlinked-dialog-open.png`
- `desktop-1470-link-flow-dialog.png`
- `desktop-1470-after-link.png`

## Check 9 (scope)
```
$ git status --short
 M apps/web/components/LoyaltyCardPopup.tsx
 D apps/web/components/LoyaltyLinkCard.tsx
 M apps/web/components/LoyaltyMembershipLine.tsx
 M apps/web/components/LoyaltyRowExpansion.tsx
 M apps/web/lib/loyaltyBalancesUi.test.ts
?? plan/tasks/P8-42i4-travel-card-icon-everywhere/
```
