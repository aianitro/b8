# EVIDENCE — P8-42i8-travel-inline-balance

Implementer's evidence bundle (BUILD.md §5.4). HEAD is `f7b6b47`; the working tree is uncommitted.
Checks were run under `/bin/bash` 3.2 from the repo root on the final tree. Outputs are verbatim,
except the whole-suite integration run, which is cut to its counting line and `dom=`. Data is
fabricated.

## What changed

- New `components/LoyaltyInlineBalance.tsx`.
  - **The cell button.** It is named `Edit balance: <shown balance>`, or `Enter a balance` when there
    is no reading. Its content is the row's own read-only branch, so the literal
    `m.balance === null ? <span …>—</span>` stays in `LoyaltyMembershipLine.tsx`
    (`lib/loyalty.test.ts:517` passes).
  - **Opening.** A tap swaps the button for an input in the same place, labelled
    `New balance for <program> · <member>`, with `inputMode="decimal"`. It is prefilled through
    `inlinePrefill`, which returns the stored text (plain digits; a cash balance keeps its decimals,
    and empty means no reading), and it opens focused and selected. The input is 20 px tall on the
    phone (16 px font, so iOS does not zoom) and 28 px on desktop, so the row keeps its height.
  - **Saving.**
    - Only Enter saves. The pure `inlineBalanceRequest` builds the request:
      `POST /api/v1/loyalty/memberships/<id>/observations`, with body
      `{ asOf: localIsoDate(), balance: <typed, trimmed>, unit: <membership unit ?? program default>, source: 'typed' }`.
      It returns `null` for an empty or unchanged value.
    - `saveInlineBalance(send, …)` sends the request and reports `{ sent, error }`. After a successful
      save the component calls `router.refresh()`.
    - Escape and blur call `cancel`, which never sends.
  - **While saving.** The input is disabled, and blur is ignored (disabling the field blurs it).
  - **A refusal.** The input stays open and gets the focus back once it is enabled again (a ref flag
    read in an effect). The server's message shows under the row.
- `components/LoyaltyMembershipLine.tsx`: the Balance cell wraps its existing content in
  `LoyaltyInlineBalance`. The row shows a refusal as `<p role="alert" data-cell="balance-error"
  class="… text-sm text-red-500">` under the grid (the design system's error pattern). The opened
  row's `Enter a new balance` (unit and as-of date) is unchanged.
- No route, contract or loader changed. Observations stay append-only.

## Tests

Assertions were added to T42i-U4 in `lib/loyaltyBalancesUi.test.ts`; the test became `async`. No new
test file was added, so the counts are unchanged (139 files, 1512 tests). The assertions:
- the Balance cell markup: A `Edit balance: 5 points` wrapping the read-only span; C `Enter a balance`
  wrapping the dash; four `Edit balance` and two `Enter a balance` on the page;
- with a recording fake `send`, `' 12 '` sends exactly
  `POST /api/v1/loyalty/memberships/11/observations {asOf: TODAY, balance: '12', unit: 'points', source: 'typed'}`;
- empty, blank, `'5'` and `' 5 '` (the value it opened with) send nothing;
- a refusal returns `{ sent: true, error: 'ZQ42I refused.' }`;
- the membership's unit wins over the program default, and the default is used only with no unit;
- `inlinePrefill` returns the stored text (`'1234567'`, `'12.50'`, `''`), and a large balance saved
  unchanged sends nothing;
- source pins: Enter is the only save path, Escape and `onBlur={cancel}` cancel, `cancel` holds no
  send, the save uses `localIsoDate()` and `send`, and a refusal sets the refocus flag that the effect
  reads.

## Mutations (applied by script, run, restored byte-identical)

- `T42i-U4 M44`: save on blur -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U4 M45`: group separators sent to the server (the field prefilled with the grouped display) -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U4 M46`: the unit taken from the program default although the membership has one -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`
- `T42i-U4 M47`: a request sent for an unchanged value -> failed `T42i-U4`; vitest `Tests  1 failed | 2 passed (3)`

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
   Start at  21:15:17
   Duration  9.35s (tests 61%, import 26%, transform 12%, worker 1%)

    Isolate  139 workers spawned · ~157ms startup each (spawn + environment, per file)
             at least ~2.96s faster with isolate: false — reuses workers across files instead of one per file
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
Live run on the final tree, after clearing `apps/web/.next/dev`. Tags only:
```
H1 PASS H2 PASS H3 PASS H4 PASS H5 PASS H6 PASS H7 PASS H8 PASS H9 PASS H10 PASS H11 PASS H12 PASS H13 PASS H14 PASS H15 PASS H16 PASS H17 PASS H18 PASS H19 PASS H20 PASS H21 PASS H22 PASS
OK H1-H22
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

The harness is a copy of `screenshots.mjs` in the session scratchpad (`travel-shots-i8.mjs`), with its
own `b8_screens` database (dropped afterwards) and fabricated data. All input is real CDP: mouse
clicks, `Input.insertText` and key events. Network requests were recorded through
`Network.requestWillBeSent` and counted for `/observations`. For the run only, `next.config.ts` got
`distDir` and `allowedDevOrigins`; it was restored from its copy and is not in `git status`.
- At 1470 the target is `Skyline Air · Ana` (48,000 miles, typed to 52000).
- At 390 the target is `Skyline Air · Ben` (750 miles, typed to 900).
- Each run then tried `1.5` miles.

**desktop-1470**

| step | row height px | field (value, focused, all selected, disabled) | button name | Updated | error under the row | observation requests | scroll width <= viewport |
|---|---|---|---|---|---|---|---|
| before | 44 | — | `Edit balance: 48,000 miles` | yesterday | — | — | true |
| opened | 44 | `48000`, true, true, false | — | yesterday | — | — | true |
| afterEscape | 44 | — | `Edit balance: 48,000 miles` | yesterday | — | 0 | true |
| afterBlur | 44 | — | `Edit balance: 48,000 miles` | yesterday | — | 0 | true |
| afterUnchangedEnter | 44 | — | `Edit balance: 48,000 miles` | yesterday | — | 0 | true |
| typed | 44 | `52000`, true, false, false | — | yesterday | — | — | true |
| afterSave | 44 | — | `Edit balance: 52,000 miles` | today | — | 1 | true |
| refused | 44 | `1.5`, true, true, false | — | today | `balance: the balance is not valid for its unit` | 1 | true |
| afterRefusedEscape | 44 | — | `Edit balance: 52,000 miles` | today | — | — | true |

Input label: `New balance for Skyline Air · Ana`. Requests seen for the save: ['POST /api/v1/loyalty/memberships/8/observations']. Newest observation of the row in the database after the save (`as_of = CURRENT_DATE`, balance, unit, source): `t|52000|miles|typed`. Console: `info: Download the React DevTools for a better development experience:`; `log: [HMR] connected`; `log: [Fast Refresh] rebuilding`; `log: [Fast Refresh] done in 533ms`; `log error: Failed to load resource: the server responded with a status`. There is no hydration warning; the `400 (Bad Request)` line is the browser logging the refused POST of `1.5` miles, which the step asked for.

**phone-390**

| step | row height px | field (value, focused, all selected, disabled) | button name | Updated | error under the row | observation requests | scroll width <= viewport |
|---|---|---|---|---|---|---|---|
| before | 64 | — | `Edit balance: 750 miles` | 20 days ago | — | — | true |
| opened | 64 | `750`, true, true, false | — | 20 days ago | — | — | true |
| afterEscape | 64 | — | `Edit balance: 750 miles` | 20 days ago | — | 0 | true |
| afterBlur | 64 | — | `Edit balance: 750 miles` | 20 days ago | — | 0 | true |
| afterUnchangedEnter | 64 | — | `Edit balance: 750 miles` | 20 days ago | — | 0 | true |
| typed | 64 | `900`, true, false, false | — | 20 days ago | — | — | true |
| afterSave | 64 | — | `Edit balance: 900 miles` | today | — | 1 | true |
| refused | 64 | `1.5`, true, true, false | — | today | `balance: the balance is not valid for its unit` | 1 | true |
| afterRefusedEscape | 64 | — | `Edit balance: 900 miles` | today | — | — | true |

Input label: `New balance for Skyline Air · Ben`. Requests seen for the save: ['POST /api/v1/loyalty/memberships/10/observations']. Newest observation of the row in the database after the save (`as_of = CURRENT_DATE`, balance, unit, source): `t|900|miles|typed`. Console: `info: Download the React DevTools for a better development experience:`; `log: [HMR] connected`; `log error: Failed to load resource: the server responded with a status`. There is no hydration warning; the `400 (Bad Request)` line is the browser logging the refused POST of `1.5` miles, which the step asked for.

The first browser runs found two defects, both fixed before this run:
- **Row height on the phone.** A 28 px field made the row grow 64 → 72 px. Fix: 20 px on the phone.
- **Focus after a refusal.** The field lost its focus to the disable, so Escape did nothing. A
  `setTimeout` refocus did not take effect. The fix is the effect described above; a `setState`-based
  version tripped the `react-hooks/set-state-in-effect` lint rule.

Screenshots (not committed), in `/private/tmp/claude-501/s/882329914714/scratchpad/shots-i8/`:
- `desktop-1470-editor-open.png`
- `desktop-1470-after-save.png`
- `desktop-1470-refused.png`
- `phone-390-editor-open.png`
- `phone-390-after-save.png`
- `phone-390-refused.png`

## Check 9 (scope)
```
$ git status --short
 M apps/web/components/LoyaltyMembershipLine.tsx
 M apps/web/lib/loyaltyBalancesUi.test.ts
?? apps/web/components/LoyaltyInlineBalance.tsx
?? plan/tasks/P8-42i8-travel-inline-balance/
```
The tests are in `lib/loyaltyBalancesUi.test.ts` (no new test file).
