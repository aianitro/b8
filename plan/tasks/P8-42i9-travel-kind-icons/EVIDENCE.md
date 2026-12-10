# EVIDENCE — P8-42i9-travel-kind-icons

Implementer's evidence bundle (BUILD.md §5.4). HEAD is `629acc3`; the working tree is uncommitted.
Checks were run under `/bin/bash` 3.2 from the repo root on the final tree. Outputs are verbatim,
except the whole-suite integration run, which is cut to its counting line and `dom=`. Data is
fabricated.

## What changed

`components/TravelBalancesTable.tsx` only:
- **Kind chips.** Each program-kind chip shows a lucide icon (16 px, `aria-hidden`, the chip's text
  colour) and its count. The icons are hotel `Hotel` (present in the installed lucide), airline
  `Plane`, card points `CreditCard`, travel cash `Wallet`, car `Car` and other `Tag`.
- **The word.** It stays as a visually hidden `<span class="sr-only">` and as the chip's `title`, so
  the chip's text content and accessible name are still `<Label> <count>`.
- **Unchanged.** `All` and `Needs attention` keep their words and get no icon. The active styling and
  the `min-h-8` (32 px) target are unchanged. No dependency was added (lucide-react was already in
  use).

## Tests

In `lib/loyaltyBalancesUi.test.ts`, assertions only, so the counts are unchanged.
- **The `chip()` helper.** It now reads a chip's text content the way `textContent` does (tags
  removed, nothing added), because a kind chip's word is now inside a span. The pinned values
  (`Hotels 2`, `Needs attention 4`, `All 6` …) are asserted exactly as before.
- **New assertions in T42i-U2 (g).** Each kind chip (hotel, airline, card points):
  - has `title="<Label>"`;
  - starts with an `aria-hidden` svg;
  - holds `<span class="sr-only"><Label></span><span> <n></span>`;
  - shows only the count once the svg and the sr-only label are removed.
- `All` and `Needs attention` contain no svg and no `sr-only`.

## Mutations (applied by script, run, restored byte-identical)

- `T42i-U2 M48`: the kind word left visible -> failed `T42i-U2`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U2 M49`: the sr-only label removed -> failed `T42i-U2`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U2 M50`: an icon on All -> failed `T42i-U2`; vitest `Tests  1 failed | 2 passed (3)`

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
   Start at  08:34:22
   Duration  8.69s (tests 59%, import 27%, transform 13%, worker 1%)

    Isolate  139 workers spawned · ~154ms startup each (spawn + environment, per file)
             at least ~2.91s faster with isolate: false — reuses workers across files instead of one per file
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
The live run of the HTTP script was not done for this task (optional per the ITEM). No /travel text
an H-check reads changed: the chips' text content is unchanged.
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

The harness is a copy of `screenshots.mjs` in the session scratchpad (`travel-shots-i9.mjs`), with its
own `b8_screens` database (dropped afterwards). The fabricated data holds programs of all six kinds,
so every icon is drawn. `apps/web/.next/dev` was cleared before the run (it held 6 dataless iCloud
copies). `next.config.ts` was patched for the run, restored from its copy, and is not in `git status`.

**desktop-1470**: chip row box [252, 156, 1186, 32] (x, y, width, height px); scrollWidth 1470 <= innerWidth 1470 -> true; hovering the hotel chip: `:hover` true, title `Hotels`; console `info: Download the React DevTools for a better dev`; `log: [HMR] connected` (no hydration warning).

| chip | text content | title | aria-hidden svg | sr-only label hidden (width <= 1 px) | height px | width px | inside the viewport |
|---|---|---|---|---|---|---|---|
| all | `All 13` | — | false | — | 32 | 54 | true |
| hotel | `Hotels 4` | `Hotels` | true | true | 32 | 52 | true |
| airline | `Airlines 4` | `Airlines` | true | true | 32 | 52 | true |
| card_currency | `Card points 2` | `Card points` | true | true | 32 | 52 | true |
| travel_cash | `Travel cash 1` | `Travel cash` | true | true | 32 | 49 | true |
| car | `Car 1` | `Car` | true | true | 32 | 49 | true |
| other | `Other 1` | `Other` | true | true | 32 | 49 | true |
| attention | `Needs attention 7` | — | false | — | 32 | 122 | true |

**phone-390**: chip row box [16, 196, 358, 72] (x, y, width, height px); scrollWidth 390 <= innerWidth 390 -> true; hovering the hotel chip: `:hover` true, title `Hotels`; console `info: Download the React DevTools for a better dev`; `log: [HMR] connected` (no hydration warning).

| chip | text content | title | aria-hidden svg | sr-only label hidden (width <= 1 px) | height px | width px | inside the viewport |
|---|---|---|---|---|---|---|---|
| all | `All 13` | — | false | — | 32 | 54 | true |
| hotel | `Hotels 4` | `Hotels` | true | true | 32 | 52 | true |
| airline | `Airlines 4` | `Airlines` | true | true | 32 | 52 | true |
| card_currency | `Card points 2` | `Card points` | true | true | 32 | 52 | true |
| travel_cash | `Travel cash 1` | `Travel cash` | true | true | 32 | 49 | true |
| car | `Car 1` | `Car` | true | true | 32 | 49 | true |
| other | `Other 1` | `Other` | true | true | 32 | 49 | true |
| attention | `Needs attention 7` | — | false | — | 32 | 122 | true |

The chip `innerText` includes the sr-only word on its own line, because `innerText` counts clipped
content. On screen the word is clipped to 1 px (measured), and the screenshots show icon and count
only. A native `title` tooltip is not drawn in a headless screenshot; the hover state and the
`title` value were read from the DOM instead.

Screenshots (not committed), in `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i9/`:
- `desktop-1470-chips.png`
- `phone-390-chips.png`
- the full pages `desktop-1470-page.png` and `phone-390-page.png`

## Check 9 (scope)
```
$ git status --short
 M apps/web/components/TravelBalancesTable.tsx
 M apps/web/lib/loyaltyBalancesUi.test.ts
?? plan/tasks/P8-42i9-travel-kind-icons/
```
No separate `LoyaltyKindIcon.tsx` was needed.
