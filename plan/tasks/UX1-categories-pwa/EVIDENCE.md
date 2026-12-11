# EVIDENCE — UX1-categories-pwa

Implementer's evidence bundle (BUILD.md §5.4). HEAD is `aa6c6f7`; the working tree is uncommitted.
Checks were run from the repo root on the final tree. Outputs are verbatim. The whole integration
suite is cut to its counting lines. All data is fabricated: the demo seed, plus `UX1 …` names in
the tests.

## What changed

`components/CategoryManager.tsx` (579 lines) is split into six files, each at most about 150 lines.
`wc -l` gives:

| file | lines |
|---|---|
| `CategoryManager.tsx` | 152 |
| `CategoryControls.tsx` | 144 |
| `CategoryAddForm.tsx` | 130 |
| `CategoryPhoneRow.tsx` | 115 |
| `CategoryTable.tsx` | 101 |
| `categoryRequests.ts` | 50 |

- **`CategoryManager.tsx`** owns the state and every write. It draws:
  - the landscape tabs, with the Add button at the right end of their row (D1);
  - per group (Income, then Outcome), the desktop table and the phone list.
- **`CategoryControls.tsx`**:
  - `AccountSelect` and `ControlModeSelect`, moved unchanged;
  - `BudgetCell`, the annual click-to-edit, moved unchanged apart from an added `aria-label` on
    the input and a `data-annual-edit` hook on the span;
  - `controlIsLive`, the condition the table already used for the control column;
  - the shared `RowProps` type.
- **`CategoryTable.tsx`**: the table, unchanged (D3), inside `<div data-layout="desktop"
  class="hidden sm:block …">`. `min-w-[48rem]` stays on the `<table>`, so it applies from `sm` up
  only.
- **`CategoryPhoneRow.tsx`** (D2): below `sm`, one `<li>` per category, each with two lines:
  - line 1: the name, and the annual budget on the right in mono;
  - line 2, muted: the control mode (where it is live), the dedicated account (if any) and the
    monthly reference.

  Tapping a row opens a native `<dialog>`, built on the `LoyaltyCardPopup` pattern:
  - It is server-rendered closed and opened with `showModal()`.
  - Escape, Close and the backdrop close it, and focus returns to the row.
  - It holds control mode, account, the annual edit, the schedule editor, the income toggle and
    Remove, with the same handlers. It also has `Open category`, the link the table puts on the
    name.

  Excluded rows have no controls in the table, so their phone row has no dialog either.
- **`CategoryAddForm.tsx`** (D1): the same fields, validation, error text and POST body as the old
  always-open card, plus Cancel and a Close button.
  - The manager renders it only while `adding` is true; it starts false, so it is closed on
    arrival.
  - It is a panel under the tab row.
  - The landscape is the active tab's, and the form is keyed by the tab.
  - A successful add closes it and refreshes the page.
- **`categoryRequests.ts`**: the six request bodies (add, remove, income toggle, annual, control
  mode, account, schedule), spelled exactly as the inline `JSON.stringify` calls were, plus the one
  `fetch` helper with the same method, headers and path. The manager and the form use only these.

### Decisions and their reasons
- **The add form is a panel, not a dialog.** Its Allocation control is `MonthlyAmountsEditor`,
  whose phone sheet is portalled to `<body>`. A modal `<dialog>` makes everything outside it inert,
  so the sheet would not take taps. A panel works at both widths.
- **In the phone row dialog, the schedule editor closes the dialog first.** This happens in the
  capture phase, before the editor opens its sheet, for the same reason. The browser run checks
  that the sheet then takes the tap: `topAtSheet: true`, and its Close works.
  `MonthlyAmountsEditor.tsx` is out of scope and was not touched.
- **The Add button stays worded on the phone.** At 390 the tab row is 358 px wide. The button is
  70 px wide and ends at 374 px, the right edge of the row, so the icon-only form was not needed.
- **D4.**
  - Requests: the bodies are unchanged; U3 pins them, and the browser log shows the real
    POST/PATCH bodies.
  - The page's SQL: `app/categories/page.tsx` is untouched, so the `lib/domain/adherence.test.ts`
    pin is unaffected.
  - The gift-surface class: unchanged, since no page or route was added.
  - API: no change.
- **Palette.** The file's own `slate-*`. No new hue was introduced.

### Pins edited
None. Every existing test passes unchanged. The counts went from 140 files / 1514 tests to 141 /
1517: one new file, `lib/categoriesUi.test.ts`, with three tests.

## Unit tests (`lib/categoriesUi.test.ts`)
- **UX1-U1.**
  - The first render has no `<form>`, no add panel and none of the form's words.
  - The Add button is in the `data-header="category-tabs"` row, after both tabs, in a
    `justify-between` row.
  - Its class starts with the Add style string, which the test also checks against
    `AddAccountForm.tsx` verbatim. It has lucide `plus` at 14, the text `Add` and
    `aria-expanded="false"`.
  - Source pins check that the form opens only via `adding`, starts false, and closes on
    Cancel/Close and after a successful add.
  - The form rendered open has the same fields plus Cancel. The capital form has no Control and no
    Dedicated Account when that landscape has no accounts.
- **UX1-U2.**
  - Every visible category appears once in the desktop rows and once in the phone rows.
  - The desktop wrapper is `hidden sm:block` with the `min-w-[48rem]` table.
  - The phone `ul` is `sm:hidden`. An ancestor walk over the markup shows that no ancestor of the
    list or of a row carries `min-w-`, `hidden`, or a table tag.
  - The two lines of each phone row are checked.
  - Each editable row has one closed `<dialog>`. It holds exactly one each of the control, account,
    annual, schedule, income and remove fields; the control select appears only where it is live,
    plus the category link.
  - The excluded row has no dialog and no button.
  - The desktop row keeps its inline controls.
- **UX1-U3.**
  - All six bodies are pinned exactly, including the key order of the add body.
  - No `fetch(` appears in the five components.
  - Every write in the manager and the form is pinned to its body helper.

## Mutations (`mut/mutUX1.py` in the session scratchpad: apply, run, restore, prove byte-identical)
```
== UX1-M1 add form open on arrival
    × UX1-U1: the add form is closed on arrival, behind an Add button in the app style at the end of the tab row 27ms
    Tests  1 failed | 2 passed (3)
    reverted byte-identical: True
== UX1-M2 a control missing from the phone dialog (account)
    × UX1-U2: every row on both layouts; the phone list has no min-width or hidden ancestor; each phone dialog is closed and holds the row controls 10ms
    Tests  1 failed | 2 passed (3)
    reverted byte-identical: True
== UX1-M3 the phone list inside the min-width
    × UX1-U2: every row on both layouts; the phone list has no min-width or hidden ancestor; each phone dialog is closed and holds the row controls 9ms
    Tests  1 failed | 2 passed (3)
    reverted byte-identical: True
```
- **M1** sets `useState(true)` for `adding`.
- **M2** removes the Account field from the phone dialog.
- **M3** puts `min-w-[48rem]` on the group wrapper that holds both layouts.

## Checks
```
$ (cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")
exit=0
$ O="$(mktemp)"; npm run lint > "$O" 2>&1; echo "exit=$?"; tail -4 "$O"
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
$ npm test 2>&1 | tail -8   (first two lines)
 Test Files  141 passed (141)
      Tests  1517 passed (1517)
$ P8-42i block #4 (whole integration suite)
0 483 0
dom=10
$ (cd apps/web && npm run build; echo "exit=$?")   # tail
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
$ node --check apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"
exit=0
```
The 5 lint warnings are the same five as before, in files this task does not touch.

## Browser (scratch DB with the demo seed)

The harness is `categories-shots-ux1.mjs` in the session scratchpad, a copy of `screenshots.mjs`.
Setup:
- Its own database, `b8_screens`, dropped afterwards, holding `seed-demo.mjs` plus a minted
  session.
- `apps/web/.next/dev` and `.next/probe` were cleared first.
- `next.config.ts` was patched with `distDir` and `allowedDevOrigins` for the run, restored from
  its copy, and is not in `git status`.
- Requests to `/api/v1/categories` were recorded from CDP.
- DB values were read with `psql`.

The run was repeated once to add the schedule-sheet step. The values below are from the final run.

**At 1470x900:**
- Arrival: `scrollWidth` 1470 = `innerWidth` 1470.
- 19 desktop rows visible, 0 phone rows visible, 2 tables visible.
- The add panel is absent, there is no `<form>`, and Add has `aria-expanded="false"`, 70x38 px,
  its right edge at the tab row's right end (1389 = 1389).
- Add opens the panel (`aria-expanded="true"`, no horizontal scroll), and Cancel closes it.
- 0 hydration warnings and no console errors.
- The table looks as before (`desktop-1470-arrival.png`).

**At 390x844:**
- Arrival: `scrollWidth` 390 = `innerWidth` 390, 0 tables visible, 19 phone rows visible.
- There is no add panel and no form. Add is 70x38 px, ending at 374 = the row's right end.
- Add opens the form, and Cancel closes it.
- **The add:** Add, then name `UX1 Probe phone-390`, 600, then submit.
  - The panel closed.
  - The row is listed.
  - The DB has `UX1 Probe phone-390,600.00,operational,fixed`.
  - The request was
    `POST {"name":"UX1 Probe phone-390","annual_budget":600,"landscape":"operational","is_income":false,"control_mode":"fixed","dedicated_account_id":null,"monthly_amounts":null}`.
  - There is still no horizontal scroll.
- **The row dialog:** tapping the new row opened its dialog, with the fields `control, account,
  annual, schedule, income, remove`.
- **The control mode change:** setting Discretionary sent `PATCH {"id":22,"control_mode":"discretionary"}`.
  - The DB has `discretionary`.
  - The dialog stayed open.
  - The row's line 2 reads `Discretionary · $50/mo`.
- Escape closes the dialog, and so does a backdrop tap.
- **Schedule from the dialog:** the dialog closed and the sheet opened.
  - `topAtSheet: true`: the sheet's Close button is the topmost element at its point, so it is not
    inert.
  - Its Close closed it.
- 0 hydration warnings and no console errors.

Screenshots (not committed), in `/private/tmp/claude-501/s/882329914714/scratchpad/shots-ux1/`:
- `desktop-1470-arrival.png`
- `desktop-1470-add-open.png`
- `phone-390-arrival.png`
- `phone-390-add-open.png`
- `phone-390-after-add.png`
- `phone-390-row-dialog.png`
- `phone-390-row-dialog-changed.png`
- `phone-390-schedule-sheet.png`
- `phone-390-list-after.png`

## Scope (`git status --short`)
```
 M apps/web/components/CategoryManager.tsx
 M plan/QUEUE.md
?? apps/web/components/CategoryAddForm.tsx
?? apps/web/components/CategoryControls.tsx
?? apps/web/components/CategoryPhoneRow.tsx
?? apps/web/components/CategoryTable.tsx
?? apps/web/components/categoryRequests.ts
?? apps/web/lib/categoriesUi.test.ts
?? plan/tasks/UX1-categories-pwa/
```
- `plan/QUEUE.md` was already modified before this task, by the orchestrator. I did not edit it.
- There is no contract, route, SQL or migration change.
- The demo seed's figures appear only in the uncommitted screenshots, never in a tracked file.
