# EVIDENCE — P8-42i13-travel-add-in-tab-row

Implementer's evidence bundle (BUILD.md §5.4). HEAD is `2673496`; the working tree is uncommitted.
Checks were run from the repo root on the final tree. Outputs are verbatim, except that the
whole-suite integration run is cut to its counting line and `dom=`. Data is fabricated.

## What changed

- **`components/TravelBoard.tsx` (D1).**
  - The title line holds the title and the count only.
  - A new tab row `<div data-header="tabs" class="mb-4 flex items-center justify-between gap-2">`
    holds `TravelTabs` on the left and `LoyaltyAddPanel` at the right end, in a `shrink-0` wrapper.
  - The row is drawn on every tab.
- **`components/LoyaltyAddPanel.tsx` (D2, D3).**
  - The opener's class is `ADD_STYLE`, exported from this file. It is the app's add style copied
    verbatim from `AddAccountForm.tsx`/`AddPropertyForm.tsx`: `flex items-center gap-1 px-3 py-2
    text-sm text-slate-500 hover:text-slate-700 border border-slate-200 hover:border-slate-300
    rounded-lg transition-colors`. Below `sm` it adds `max-sm:size-9 max-sm:justify-center
    max-sm:p-0`.
  - Content: lucide `<Plus size={14} />`, then `<span class="max-sm:sr-only">Add</span>`, with
    `aria-label="Add"` at every width.
  - `aria-expanded` and `aria-haspopup`, the menu (Person · Program · Membership · Certificate), the
    four forms, their POST paths and their body keys are unchanged.
  - The menu and the form are still `absolute right-0 mt-2` under the button.
  - The header comment explains the placement and the phone icon.
- **`components/TravelTabs.tsx`.**
  - The `mb-4` moved to the row.
  - Below `sm`:
    - the nav is `min-w-0 flex-1 grid-cols-[repeat(4,auto)]`;
    - the tab links use `px-2`.
  - From `sm` up it is unchanged: `sm:inline-grid sm:grid-cols-4`, `sm:px-3`, `sm:flex-none`.
  - Reason: equal columns, or `px-3` on the phone, leave no room for the Add icon without cutting a
    label (see D3 below).
- **D4.** No other page changed. `AddAccountForm` and `AddPropertyForm` are only read.

**Palette note.** The Add opener is `slate-*`, because D2 requires the app's add style verbatim. The
tab pill next to it stays `gray-*`, as `TravelTabs.tsx` already was. The two are separate controls,
not one row of cells. The rendered colours of the /travel Add match /accounts' Add exactly (Check 8).

## D3: which phone layout applies (measured at 390x844)

- The row is 358 px wide.
- The narrowest the four tabs can be at `px-2` is 289 px (nav at `width: max-content`, padding
  included).
- A worded `+ Add` button in the app style is 69.6 px.
- Adding the 8 px gap gives 366.6 px, which is more than 358. A worded button does not fit, so the
  **icon-only** button applies below `sm`.
- The icon button is 36x36 px, with `aria-label="Add"` and the same outline.
- With it, every tab label is untruncated: `scrollWidth <= clientWidth` for Balances 83/83, Trips
  54/54, Certificates 98/98 and Inbox 59/59.
- At the old `px-3` the tabs alone would need 32 px more, so even the icon would not fit (365 > 358).
  That is why the phone padding is `px-2`.

From `sm` up the worded button fits easily (navMin 420 + 8 + 69.6 against a row of 1186 at 1470), so
the label shows.

## Tests (`lib/loyaltyBalancesUi.test.ts`, T42i-U4)

Edited pins on the old button:
- `occurrences(html, '>Add</button>')` became `'>Add</span></button>'`. The label is now in its span.
- The opener regex `…aria-haspopup="menu"[^>]*>Add</button>` became the full opener match below.

Added:
- The opener's class starts with the app style string verbatim, and has the three `max-sm:` tokens.
- It has no `bg-gray-900`, `text-white` or `hover:bg-gray-700`.
- Its svg is `lucide-plus` at 14x14, and the label span is `max-sm:sr-only`.
- `LoyaltyAddPanel.tsx` exports `ADD_STYLE` with that exact string.
- The title line (from the `h1` to the end of its container) contains no `<button`.
- The `data-header="tabs"` row is `flex items-center justify-between`. It holds the tabs' `nav` and
  then the Add opener.
- The same holds on the trips, certificates and inbox tabs.
- The menu's choices are read from the source:
  - exactly one `role="menuitem"` button;
  - mapped over every `TITLE` key, with no filter.

  The closed menu is not in the static markup, so the source is the only place to check them.

Unchanged: the four POST paths and body keys, and the `TITLE` record. No test was removed, so the
counts stay at 139 files and 1512 tests.

## Mutations (script `mut13.sh` in the scratchpad: apply, run, restore, prove byte-identical)

```
== M1 Add left in the title row
1
     × T42i-U4: no expandable section in any row; one screenshot control per row; the row's own controls; one Add control 103ms
      Tests  1 failed | 2 passed (3)
== M2 the old dark style back
     × T42i-U4: no expandable section in any row; one screenshot control per row; the row's own controls; one Add control 94ms
      Tests  1 failed | 2 passed (3)
== M3 a menu choice dropped (Certificate)
     × T42i-U4: no expandable section in any row; one screenshot control per row; the row's own controls; one Add control 97ms
      Tests  1 failed | 2 passed (3)
REVERTED byte-identical
```

The first run of M3 survived, because the test did not yet read the menu's choices. The
`role="menuitem"` source assertions were added, and the whole script was re-run. The log above is the
re-run.

## Check 1 (tsc)
```
$ (cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")
exit=0
```
## Check 2 (lint)
```
$ O="$(mktemp)"; npm run lint > "$O" 2>&1; echo "exit=$?"; tail -4 "$O"
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
```
## Check 3 (npm test)
```
$ unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; npm test 2>&1 | tail -8
 Test Files  139 passed (139)
      Tests  1512 passed (1512)
   Start at  14:24:44
   Duration  8.11s (tests 60%, import 26%, transform 12%, worker 1%)

    Isolate  139 workers spawned · ~141ms startup each (spawn + environment, per file)
             at least ~2.66s faster with isolate: false — reuses workers across files instead of one per file
```
## Check 4 (integration, P8-42i block #4)
```
0 477 0
dom=10
```
## Check 5 (unit)
```
$ (cd apps/web && npx vitest run lib/loyaltyBalancesUi.test.ts 2>&1 | tail -6)

 Test Files  1 passed (1)
      Tests  3 passed (3)
   Start at  14:25:58
   Duration  676ms (tests 44%, transform 32%, import 23%)
```
## Check 6 (gift-surface syntax)
```
$ node --check apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"
exit=0
```
The script does not read the Add button (`grep -n ">Add<\|aria-haspopup=\"menu\"" apps/web/scripts/gifts-surface-check.mjs` prints nothing).
## Check 7 (build)

**The first build on the final tree failed with `exit=1`.** Only npm's own tail was captured
(`npm error command sh -c next build`), so the cause is not known. Just before it, iCloud had made
conflict copies of the mutation script's backup files, `apps/web/.b 2.bak` and `apps/web/.p 2.bak`.
Those copies were deleted. A plain rerun printed TypeScript as finished with no error. The captured
rerun:
```
$ (cd apps/web && npm run build; echo "exit=$?")   # tail
exit=0
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```
## P8-42i block #8
```
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
error: Could not access 'b18a610'
done
```
The one out-of-range hunk is in `loyaltyReadUi.test.ts` lines 55 and 56. It comes from P8-42i12,
already committed in `2673496`. This task does not touch that file.
## P8-42i block #10
```
OK removed headings
OK removed components
OK add forms intact
OK expiry phrase source
```

## Check 8 (browser)

The harness is a copy of `screenshots.mjs` in the session scratchpad (`travel-shots-i13.mjs`). It used
its own `b8_screens` database, dropped afterwards, and fabricated data. `apps/web/.next/dev` was
cleared first. `next.config.ts` was patched for the run, restored from its copy, and is not in
`git status`.

| size | Add in tab row / in title line | Add box px (left-right, w x h) | Add vs tab pill centre offset px | Add right = content right | tab labels scroll/client | other tabs: Add in row, labels untruncated | menu box, inside viewport, choices | Membership form box, inside viewport | scroll width <= viewport | /travel Add vs /accounts Add (colour, border, background, radius) | /accounts class | console |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| desktop-1470 | true / false | 1368-1438, 69.6 x 38 | 0 | 1438 = 1438 | Balances 100/100, Trips 100/100, Certificates 100/100, Inbox 100/100 | trips: true, true; certificates: true, true; inbox: true, true | 1262-1438 x 147-285, true, Person · Program · Membership · Certificate | 926-1438 x 147-349, true | true (1470/1470); menu 1470/1470; form 1470/1470 | identical: true (Add height 38 vs 38) | `flex items-center gap-1 px-3 py-2 text-sm text-slate-500 hover:text-slate-700 border border-slate-200 hover:border-slate-300 rounded-lg transition-colors` | 15 lines, 0 hydration warnings, 0 errors |
| phone-390 | true / false | 338-374, 36 x 36 | 0 | 374 = 374 | Balances 83/83, Trips 54/54, Certificates 98/98, Inbox 59/59 | trips: true, true; certificates: true, true; inbox: true, true | 198-374 x 186-324, true, Person · Program · Membership · Certificate | 16-374 x 186-534, true | true (390/390); menu 390/390; form 390/390 | identical: true (Add height 36 vs 38) | `flex items-center gap-1 px-3 py-2 text-sm text-slate-500 hover:text-slate-700 border border-slate-200 hover:border-slate-300 rounded-lg transition-colors` | 11 lines, 0 hydration warnings, 0 errors |

Screenshots (not committed), in `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i13/`:
- `desktop-1470-menu-closed.png`
- `desktop-1470-menu-open.png`
- `desktop-1470-form-open.png` (the Membership form)
- `desktop-1470-accounts-add.png`
- `phone-390-menu-closed.png`
- `phone-390-menu-open.png`
- `phone-390-form-open.png`
- `phone-390-accounts-add.png`

## Check 9 (scope)
```
$ git status --short
 M apps/web/components/LoyaltyAddPanel.tsx
 M apps/web/components/TravelBoard.tsx
 M apps/web/components/TravelTabs.tsx
 M apps/web/lib/loyaltyBalancesUi.test.ts
?? plan/tasks/P8-42i13-travel-add-in-tab-row/
```
All four changed files are in the ITEM's list: `LoyaltyAddPanel.tsx`, `TravelBoard.tsx`,
`TravelTabs.tsx`, and the test that pins them.
