# EVIDENCE — P8-42i5-travel-number-in-row

Implementer's evidence bundle (BUILD.md §5.4). HEAD is `36f0a68`; the working tree is uncommitted.
Checks were run under `/bin/bash` 3.2 from the repo root on the final tree. Outputs are verbatim,
except the whole-suite integration run, which is cut to its counting line and `dom=`. Data is
fabricated (`ZQ42I`).

## What changed

- `components/LoyaltyMembershipLine.tsx`: the Member cell shows the masked number
  (`memberNumberMasked`, `font-mono text-xs text-gray-400`) and the existing `LoyaltyCopyNumber`
  (a `min-h-8` target, unchanged) in a `data-cell="number"` group. That is the block under the name
  from `sm` up (`sm:flex`), and inline after the name on the phone's line two. It is drawn only when a
  number is stored, so a row with no number shows nothing there.
- `components/LoyaltyMembershipDetails.tsx`: the copy control is removed (one per row in total). The
  number's editor (an empty save sends nothing) and the confirmed `Remove number` are unchanged.
- `LoyaltyCopyNumber.tsx` is unchanged: it is still the only file naming the full-number route
  (`lib/loyalty.test.ts` 478-481 passes), and it still fetches on tap and writes straight to the
  clipboard. `LoyaltyRowExpansion.tsx` needed no change.

## Tests

`lib/loyaltyBalancesUi.test.ts` only, with assertions added to T42i-U4 (counts unchanged). The fixture's
membership A carries a full-number canary `ZQ42IFULLNUMBER0042` under a key no component reads. The
assertions:
- A's cells hold `<span data-cell="number">` with `••••0042` followed by the copy button, exactly one
  copy control, and none in A's expansion;
- every other row's cells hold no number group, no copy control and no `No number`, and no expansion
  holds a copy control;
- one copy control on the page;
- the canary and `/member-number` are nowhere in the html;
- A's expansion still holds the number editor and `Remove number` (carried assertions).

`loyaltyNits.test.ts` U1–U3 and `lib/loyalty.test.ts` pass unchanged.

## Mutations (applied by script, run, restored byte-identical)

- `T42i-U4 M30`: the copy control left only in the expansion -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U4 M31`: a number cell shown for a row with no number -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U4 M32`: a second copy control in the expansion -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U4 M33`: the full number rendered in the row -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`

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
   Start at  16:07:48
   Duration  8.31s (tests 60%, import 26%, transform 12%, worker 2%)

    Isolate  139 workers spawned · ~142ms startup each (spawn + environment, per file)
             at least ~2.67s faster with isolate: false — reuses workers across files instead of one per file
```
## Check 4 (P8-42i SPEC block #4, whole integration suite)
```
0 477 0
dom=09
```
## Check 6
```
exit=0
```
Live `node apps/web/scripts/gifts-surface-check.mjs` (run after clearing `apps/web/.next/dev`, which again
held 13 dataless iCloud conflict copies such as `routes-manifest 2.json`). Tags only:
```
H1 PASS H2 PASS H3 PASS H4 PASS H5 PASS H6 PASS H7 PASS H8 PASS H9 PASS H10 PASS H11 PASS H12 PASS H13 PASS H14 PASS H15 PASS H16 PASS H17 PASS H18 PASS H19 PASS H20 PASS H21 PASS H22 PASS
OK H1-H22
exit=0
```
H11 in full:
`H11 PASS /travel and /api/v1/loyalty as both users: 200, label and masked suffix present, the 18-character number absent in any case`

## Check 7
```
exit=0
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

## Check 8 (browser, clipboard)

The harness is a copy of `screenshots.mjs` in the session scratchpad (`travel-shots-i5.mjs`), with its
own `b8_screens` database (dropped afterwards). The fabricated number is `ZQ42I00000042` on one
membership; the others have none. Clipboard permission was granted to the page's origin with CDP
`Browser.grantPermissions` (`clipboardReadWrite`, `clipboardSanitizedWrite`). For the run only,
`next.config.ts` got `distDir` and `allowedDevOrigins`; it was restored from its copy and is not in
`git status`.

**desktop-1470**: scrollWidth 1470 <= innerWidth 1470 -> true. Full number in the DOM before the copy: false; after: false. Clipboard primed with a sentinel (`written`), then a real mouse click on the row's copy control; the button then reads `Copied`, and `navigator.clipboard.readText()` returned `ZQ42I00000042` (the fabricated full number). Console: `info: Download the React DevTools for a better dev`; `log: [HMR] connected`; `log: [Fast Refresh] rebuilding`; `log: [Fast Refresh] done in 306ms` (no hydration warning, no error).
| row | masked number in the row | visible | copy control visible | copy box w x h px | copy controls in the row | icon / camera / chevron left px |
|---|---|---|---|---|---|---|
| 3 | — | false | false | — | 0 | 1205 / 1249 / 1293 |
| 6 | — | false | false | — | 0 | 1205 / 1249 / 1293 |
| 2 | — | false | false | — | 0 | 1205 / 1249 / 1293 |
| 5 | — | false | false | — | 0 | 1205 / 1249 / 1293 |
| 4 | ••••0042 | true | true | 62x32 | 1 | 1205 / 1249 / 1293 |
| 7 | — | false | false | — | 0 | 1205 / 1249 / 1293 |
| 1 | — | false | false | — | 0 | 1205 / 1249 / 1293 |

**phone-390**: scrollWidth 390 <= innerWidth 390 -> true. Full number in the DOM before the copy: false; after: false. Clipboard primed with a sentinel (`written`), then a real mouse click on the row's copy control; the button then reads `Copied`, and `navigator.clipboard.readText()` returned `ZQ42I00000042` (the fabricated full number). Console: `info: Download the React DevTools for a better dev`; `log: [HMR] connected` (no hydration warning, no error).
| row | masked number in the row | visible | copy control visible | copy box w x h px | copy controls in the row | icon / camera / chevron left px |
|---|---|---|---|---|---|---|
| 3 | — | false | false | — | 0 | 254 / 298 / 342 |
| 6 | — | false | false | — | 0 | 254 / 298 / 342 |
| 2 | — | false | false | — | 0 | 254 / 298 / 342 |
| 5 | — | false | false | — | 0 | 254 / 298 / 342 |
| 4 | ••••0042 | true | true | 62x32 | 1 | 254 / 298 / 342 |
| 7 | — | false | false | — | 0 | 254 / 298 / 342 |
| 1 | — | false | false | — | 0 | 254 / 298 / 342 |

The desktop console's two Fast Refresh lines are the dev server rebuilding during the run, not a
warning.

Seen in the phone screenshot, not changed: on a row with a number and a tier, the copy control's
width pushes the tier onto a third line, and that line begins with the middle-dot separator
(`· Gold · 2 days ago`). This is the existing separator wrapping, which the long-name rows already
show. Hiding the control's `Copy` text on the phone would avoid it, but would also hide its
`Copied` feedback, so I left it for the orchestrator to decide.

Screenshots (not committed), in `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i5/`:
- `desktop-1470-table.png`
- `desktop-1470-copied.png`
- `phone-390-table.png`
- `phone-390-copied.png`

## Check 9 (scope)
```
$ git status --short
 M apps/web/components/LoyaltyMembershipDetails.tsx
 M apps/web/components/LoyaltyMembershipLine.tsx
 M apps/web/lib/loyaltyBalancesUi.test.ts
?? plan/tasks/P8-42i5-travel-number-in-row/
```

## A1 (amendment: the phone number on its own line)

Below `sm`, a row with a number puts the number group (masked number and the Copy control, its text
and `Copied` feedback kept) on its own line directly under line two. Line two is back to
`member · tier · age`. A row without a number gets no extra line. Desktop is unchanged: the group is
a block under the member name.

How (`components/LoyaltyMembershipLine.tsx` only):
- the Member cell is `contents` below `sm` (and `sm:block` from `sm` up), so the name and the number
  group are items of line two's flex box;
- the group is `order-1 flex basis-full … sm:order-none`, a full-width item ordered after line two's
  own items, so it always starts a new line;
- the attention note gained `order-2` (`sm:order-none`), so it stays below the number line.

Still one copy control per row, and the full number still never in the page.

Render assertion added to T42i-U4: A's Member cell carries `contents`, `sm:block` and
`sm:col-start-2`; A's number group carries `order-1`, `basis-full`, `flex` and `sm:order-none`; the
Expires note of A, F and E carries `order-2` and `basis-full`; and line two's tier and age cells carry
no `order-` class, so they stay ahead of the number line.

Mutation, applied by script, run, and restored byte-identical:
- `T42i-U4 M34`: the number group back inline in line two (the earlier `ml-1 inline-flex` group inside an ordinary Member cell) -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`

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
   Start at  16:14:46
   Duration  10.09s (tests 59%, import 26%, transform 13%, worker 2%)

    Isolate  139 workers spawned · ~178ms startup each (spawn + environment, per file)
             at least ~3.36s faster with isolate: false — reuses workers across files instead of one per file
```
Check 7
```
exit=0
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

Browser, same harness (`travel-shots-i5a.mjs`); `next.config.ts` patched for the run, restored from
its copy, and not in `git status`.

At 390x844: scrollWidth 390 <= innerWidth 390 -> true. Copy still works: button `Copied`, clipboard `ZQ42I00000042`, full number in the DOM false/false (before/after). Console 2 lines, no hydration warning. "Line two on one line" compares the top edges of the visible line-two items (member name, tier, age):

| row | number | line two items | line two on one line | number line below line two | number in line two | icon / camera / chevron left px |
|---|---|---|---|---|---|---|
| 3 | — | ZQ42I Ana | — | true | — | false | 254 / 298 / 342 |
| 6 | — | ZQ42I Ben | Silver | 3 days ago | true | — | false | 254 / 298 / 342 |
| 2 | — | ZQ42I Ana | 12 days ago | true | — | false | 254 / 298 / 342 |
| 5 | — | ZQ42I Ben | yesterday | true | — | false | 254 / 298 / 342 |
| 4 | ••••0042 | ZQ42I Ana | Gold | 2 days ago | true | true | false | 254 / 298 / 342 |
| 7 | — | ZQ42I Ben | 13 months ago | true | — | false | 254 / 298 / 342 |
| 1 | — | ZQ42I Ana | 3 months ago | true | — | false | 254 / 298 / 342 |

At 1470x900: icon/camera/chevron at 3: 1205/1249/1293, 6: 1205/1249/1293, 2: 1205/1249/1293, 5: 1205/1249/1293, 4: 1205/1249/1293, 7: 1205/1249/1293, 1: 1205/1249/1293; scrollWidth 1470 <= 1470; the number and Copy sit under `ZQ42I Ana` in the Member cell (screenshot). Clipboard `ZQ42I00000042`.

Screenshots (not committed):
- `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i5a/phone-390-table.png`
- `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i5a/desktop-1470-table.png`

The `-copied` shots of the same run are in the same directory.
