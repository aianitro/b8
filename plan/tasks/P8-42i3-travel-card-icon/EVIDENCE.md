# EVIDENCE — P8-42i3-travel-card-icon

Implementer's evidence bundle (BUILD.md §5.4). HEAD is `64949b3`; the working tree is uncommitted.
Every check was run under `/bin/bash` 3.2 from the repo root on the final tree. Outputs are verbatim,
except the whole-suite integration run, which is cut to its counting line and `dom=`. All data is
fabricated (`ZQ42I` names, point counts as digits).

## What changed

- **D1:** the Card column is gone, both the header `Card` and the cell. `ROW_GRID`
  (`components/LoyaltyMembershipLine.tsx`) gives its share to Program (`minmax(0,2.2fr)`, it was
  1.4fr). The Card column's place at the actions end becomes a 2rem icon slot, empty when there is no
  card, so the actions stay aligned. On the phone the grid gained the same slot (`2rem` before the
  camera).
- **D2/D3:** new `components/LoyaltyCardPopup.tsx`. A linked row (`cardAccountId !== null`) gets an icon
  button `aria-label="Card: <cardAccountName>"`, `aria-haspopup="dialog"`, left of the camera. It opens
  a native `<dialog>` (`showModal()`) holding a heading with the card name, a `Close` button and
  `LoyaltyCardLink` unchanged. That is the card line with unlink, the benefit and fee watch, Set
  benefit, the earn editor and the earn line, with the same requests as before. The dialog is rendered
  closed on the server, so its content is in the /travel html. Escape is the platform's. A backdrop
  click closes it, because the click target is the `<dialog>` itself (the panel fills its box).
  `onClose` puts focus back on the icon. `m-auto` restores the modal's centring, which the CSS
  reset's zero margin removed: the first browser run showed the popup pinned at the top left, and a
  corner click then hit the panel instead of the backdrop.
- **D4:** new `components/LoyaltyLinkCard.tsx`. An unlinked row's expansion holds one `Link a card`
  button (`aria-expanded`), which reveals `LoyaltyCardLink` (picker, benefit and earn-rate controls)
  only when pressed. `components/LoyaltyRowExpansion.tsx` draws it only when `cardAccountId === null`,
  so a linked row's expansion says nothing about the card.
- `components/LoyaltyCardLink.tsx` is unchanged. The 42b rules (free cards only, one-tap unlink that
  deletes nothing, the one null-card sender) are untouched, and the carried `loyaltyCardUi` and
  `loyaltyEarnUi` tests pass.
- `apps/web/scripts/gifts-surface-check.mjs`: no change needed. H12 and H13 read the fee-watch and earn
  text from the /travel html, where the closed dialog carries it. The live run below passes.

## Tests (edited, none added)

`lib/loyaltyBalancesUi.test.ts` is the only test file changed. T42i-U3's column-floor regex was
loosened on the Program share only (it no longer pins `1.4fr`). T42i-U4's card lines were rewritten
to assert:
- no `Card` header between `Program` and the first row;
- exactly one `Card: ZQ42I Travel Card` icon button, on the linked row A, and none on B, C, D, F, E;
- one `aria-haspopup="dialog"` and one `<dialog>` on the page;
- the dialog is in row A's server markup without `open`, and holds the card name, `ZQ42I Night
  Benefit`, `Annual fee posted 2026-01-05`, `No estimate for this unit`, `Unlink card`, `Set benefit`
  and the `Close` control;
- A's expansion holds none of those, and no `Link a card`;
- each unlinked row's expansion holds exactly one `Link a card` button, collapsed, and no picker,
  `ZQ42I Spare Card`, `Set benefit` or `Set earn rates`.

Test and file counts are unchanged: 139 files, 1512 tests.

## Mutations (applied by script, run, restored byte-identical; the script asserts the restore)

- `T42i-U4 M21`: the card icon drawn on an unlinked row -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U3 M22`: the card icon missing on a linked row -> failed `T42i-U3`, `T42i-U4`; vitest `Tests  2 failed | 1 passed (3)`
- `T42i-U4 M23`: the popup content not in the server markup -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U4 M24`: the card block still in a linked row expansion -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`

## Check 1 (tsc)
```
exit=0
```

## Check 2 (lint)
```
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
```

## Check 3 (npm test)
```
 Test Files  139 passed (139)
      Tests  1512 passed (1512)
   Start at  10:00:42
   Duration  8.65s (tests 60%, import 26%, transform 12%, worker 1%)

    Isolate  139 workers spawned · ~147ms startup each (spawn + environment, per file)
             at least ~2.77s faster with isolate: false — reuses workers across files instead of one per file
```

## Check 4 (integration)
P8-42i SPEC block #4, whole suite:
```
0 477 0
dom=09
```
`app/api/v1/loyalty/loyaltyBalances.test.ts`:
```

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  10:00:51
   Duration  1.05s (import 35%, tests 35%, transform 30%)
```
Neither known flake tripped (it is the 9th, and `loyaltyRedemptions` passed in the whole-suite run).

## Check 6 (HTTP script)
```
exit=0
```
Live run (own `b8_gifts_check` database and `next dev`, no `ANTHROPIC_` variable), tags only. The
detail text carries earlier steps' fixture figures, so it is not repeated here:
```
H1 PASS H2 PASS H3 PASS H4 PASS H5 PASS H6 PASS H7 PASS H8 PASS H9 PASS H10 PASS H11 PASS H12 PASS H13 PASS H14 PASS H15 PASS H16 PASS H17 PASS H18 PASS H19 PASS H20 PASS H21 PASS H22 PASS
OK H1-H22
exit=0
```
No selector changed.

## Check 7 (build)
```
exit=0
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

## Check 8 (browser)

The harness is a copy of `apps/web/scripts/screenshots.mjs` in the session scratchpad
(`travel-shots-i3.mjs`), with its own `b8_screens` database (dropped afterwards). The data is
fabricated: a `ZQ42I Atmos Rewards` program, one membership linked to `ZQ42I Travel Card` with a
benefit, a free `ZQ42I Spare Card`, and the other memberships unlinked. For the run only,
`next.config.ts` got `distDir` and `allowedDevOrigins`; it was restored from its copy, and
`git status` does not list it. Headless Chrome drives the page with real CDP mouse clicks (the icon,
then the backdrop at 4,4) and a real Escape key event. The `Close` button is pressed by script.

**desktop-1470**
- closed: open=false, focus on icon=false, focus inside dialog=false (`BODY`), dialog box 0..0 px, scrollWidth 1470 <= innerWidth 1470 -> true
- openedByClick: open=true, focus on icon=false, focus inside dialog=true (`Close`), dialog box 479..991 px, scrollWidth 1470 <= innerWidth 1470 -> true
- afterEscape: open=false, focus on icon=true, focus inside dialog=false (`Card: ZQ42I Travel Card`), dialog box 0..0 px, scrollWidth 1470 <= innerWidth 1470 -> true
- reopened: open=true, focus on icon=false, focus inside dialog=true (`Close`), dialog box 479..991 px, scrollWidth 1470 <= innerWidth 1470 -> true
- afterBackdropClick: open=false, focus on icon=true, focus inside dialog=false (`Card: ZQ42I Travel Card`), dialog box 0..0 px, scrollWidth 1470 <= innerWidth 1470 -> true
- afterCloseButton: open=false, focus on icon=true, focus inside dialog=false (`Card: ZQ42I Travel Card`), dialog box 0..0 px, scrollWidth 1470 <= innerWidth 1470 -> true
- unlinked row opened: `Link a card` controls=1, picker visible=false; after pressing it: picker visible=true, no horizontal scroll=true
- program names in the desktop Program column: `ZQ42I Atmos Rewards` lines=1, `ZQ42I Bank Points` lines=1, `ZQ42I Harbour Hotels` lines=1, `ZQ42I Very Long Program Name Rewards Club International` lines=3 (None = the column is hidden at this width)
- card icons: row 4: `Card: ZQ42I Travel Card`; every other row has none
- console: 2 lines (`React DevTools` info and `[HMR] connected`), no hydration warning, no error

**phone-390**
- closed: open=false, focus on icon=false, focus inside dialog=false (`BODY`), dialog box 0..0 px, scrollWidth 390 <= innerWidth 390 -> true
- openedByClick: open=true, focus on icon=false, focus inside dialog=true (`Close`), dialog box 16..374 px, scrollWidth 390 <= innerWidth 390 -> true
- afterEscape: open=false, focus on icon=true, focus inside dialog=false (`Card: ZQ42I Travel Card`), dialog box 0..0 px, scrollWidth 390 <= innerWidth 390 -> true
- reopened: open=true, focus on icon=false, focus inside dialog=true (`Close`), dialog box 16..374 px, scrollWidth 390 <= innerWidth 390 -> true
- afterBackdropClick: open=false, focus on icon=true, focus inside dialog=false (`Card: ZQ42I Travel Card`), dialog box 0..0 px, scrollWidth 390 <= innerWidth 390 -> true
- afterCloseButton: open=false, focus on icon=true, focus inside dialog=false (`Card: ZQ42I Travel Card`), dialog box 0..0 px, scrollWidth 390 <= innerWidth 390 -> true
- unlinked row opened: `Link a card` controls=1, picker visible=false; after pressing it: picker visible=true, no horizontal scroll=true
- program names in the desktop Program column: `ZQ42I Atmos Rewards` lines=None, `ZQ42I Bank Points` lines=None, `ZQ42I Harbour Hotels` lines=None, `ZQ42I Very Long Program Name Rewards Club International` lines=None (None = the column is hidden at this width)
- card icons: row 4: `Card: ZQ42I Travel Card`; every other row has none
- console: 2 lines (`React DevTools` info and `[HMR] connected`), no hydration warning, no error

The `ZQ42I Atmos Rewards` name (longer than `Atmos Rewards`) is one line at 1470 with the sidebar
open. At 390 the popup spans 16..374 px, inside the viewport, with no horizontal scroll.

Screenshots (not committed), in `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i3/`:
- `desktop-1470-table.png`
- `desktop-1470-popup-open.png`
- `desktop-1470-unlinked-open.png`
- `desktop-1470-unlinked-revealed.png`
- `phone-390-table.png`
- `phone-390-popup-open.png`
- `phone-390-unlinked-open.png`
- `phone-390-unlinked-revealed.png`

Noted, not changed: on the phone the icon slot takes 2rem plus a gap from line one, so a long program
name next to a seven-digit balance wraps one more time than before. The slot stays empty-but-present
per D2.

## Check 9 (scope)
```
$ git status --short
 M apps/web/components/LoyaltyMembershipLine.tsx
 M apps/web/components/LoyaltyRowExpansion.tsx
 M apps/web/components/TravelBalancesTable.tsx
 M apps/web/lib/loyaltyBalancesUi.test.ts
?? apps/web/components/LoyaltyCardPopup.tsx
?? apps/web/components/LoyaltyLinkCard.tsx
?? plan/tasks/P8-42i3-travel-card-icon/
```
All changed files are in the allowed list.

## A1 (amendment: no empty icon slot on the phone)

Below `sm`, a row with no linked card has no icon slot. Its card cell is `hidden sm:block`, and its
phone grid is `grid-cols-[minmax(0,1fr)_auto_2rem_2rem]`, one column fewer, so line one gets the width
back. Its camera and chevron move one column left and stay the row's last two columns. A linked row
keeps the 5-column phone grid with the icon left of the camera. From `sm` up every row keeps the
empty 2rem slot and the shared template, so the desktop columns still line up under the header. All
of this is in `components/LoyaltyMembershipLine.tsx` (`UNLINKED_GRID` beside `ROW_GRID`, and
`linked`-dependent column starts); nothing else changed.

Render assertion added to T42i-U4 (`lib/loyaltyBalancesUi.test.ts`): the linked row A's card slot
has no `hidden` and its phone grid is `minmax(0,1fr)_auto_2rem_2rem_2rem`. Each unlinked row's slot
carries `hidden` and `sm:block`, and its phone grid is `minmax(0,1fr)_auto_2rem_2rem`.

Mutation, applied by script, run, and restored byte-identical:
- `T42i-U4 M25`: the empty slot back on the phone for unlinked rows (slot shown, the 5-column phone grid, camera and chevron at their old columns) -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`

Re-run after A1:

Check 1
```
exit=0
```
Lint
```
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
```
Check 3
```
 Test Files  139 passed (139)
      Tests  1512 passed (1512)
   Start at  10:08:29
   Duration  8.95s (tests 60%, import 26%, transform 12%, worker 1%)

    Isolate  139 workers spawned · ~152ms startup each (spawn + environment, per file)
             at least ~2.86s faster with isolate: false — reuses workers across files instead of one per file
```
Check 7
```
exit=0
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

Browser, same harness (`travel-shots-i3a.mjs`), `next.config.ts` patched for the run, restored from
its copy, and not in `git status`. The camera and chevron positions are each button's left edge:

**phone-390**: scrollWidth 390 <= innerWidth 390 -> true; console lines 2, no hydration warning; focus back on the icon after Escape: true; closed by the backdrop click: true
| row | card icon | slot displayed | camera left px | chevron left px |
|---|---|---|---|---|
| 3 | — | false | 298 | 342 |
| 6 | — | false | 298 | 342 |
| 2 | — | false | 298 | 342 |
| 5 | — | false | 298 | 342 |
| 4 | Card: ZQ42I Travel Card | true | 298 | 342 |
| 7 | — | false | 298 | 342 |
| 1 | — | false | 298 | 342 |

**desktop-1470**: scrollWidth 1470 <= innerWidth 1470 -> true; console lines 2, no hydration warning; focus back on the icon after Escape: true; closed by the backdrop click: true
| row | card icon | slot displayed | camera left px | chevron left px |
|---|---|---|---|---|
| 3 | — | true | 1249 | 1293 |
| 6 | — | true | 1249 | 1293 |
| 2 | — | true | 1249 | 1293 |
| 5 | — | true | 1249 | 1293 |
| 4 | Card: ZQ42I Travel Card | true | 1249 | 1293 |
| 7 | — | true | 1249 | 1293 |
| 1 | — | true | 1249 | 1293 |

At 390 the camera (298) and chevron (342) line up on every row, linked or not, and only the linked
row displays the slot. At 1470 every row displays the slot and the actions line up.

Screenshots (not committed):
- `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i3a/phone-390-table.png`
- `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i3a/desktop-1470-table.png`

The popup and unlinked-row shots were retaken in the same run, in the same directory.
