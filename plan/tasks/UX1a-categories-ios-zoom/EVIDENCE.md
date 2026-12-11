# EVIDENCE — UX1a-categories-ios-zoom

Implementer's evidence bundle (BUILD.md §5.4). HEAD is `ce2d653`; the working tree is uncommitted.
Checks were run from the repo root on the final tree. Outputs are verbatim. Data is fabricated: the
demo seed, plus `UX1a Probe …` names.

## What changed (D1, D3)

Each field below now carries `text-base` (16 px) below `sm` and its old size from `sm` up, so the
desktop sizes are unchanged.

| file | field | before | after |
|---|---|---|---|
| `components/CategoryAddForm.tsx` | `INPUT`: Name, Annual budget, Control, Dedicated Account | `text-sm` | `text-base sm:text-sm` |
| `components/CategoryControls.tsx` | `AccountSelect` (table and row dialog) | `text-xs` | `text-base sm:text-xs` |
| `components/CategoryControls.tsx` | `ControlModeSelect` (table and row dialog) | `text-xs` | `text-base sm:text-xs` |
| `components/CategoryControls.tsx` | `BudgetCell` annual input | `text-sm` | `text-base sm:text-sm` |
| `components/MonthlyAmountsEditor.tsx` | month fields, sheet (`roomy`) | `text-sm` | `text-base sm:text-sm` |
| `components/MonthlyAmountsEditor.tsx` | month fields, popover | `text-xs` | `text-base sm:text-xs` |

- **`MonthlyAmountsEditor.tsx`** changed in the field class string only: one line. Its popover opens
  only from `sm` up, so the `text-base` there is a guard that never applies.
- **Comments.** `CategoryAddForm.tsx` and `CategoryControls.tsx` each gained a comment saying why
  (the iOS focus zoom), with the `/travel` precedent `text-base sm:text-sm` (`LoyaltyAddPanel.tsx`).
- **D3.**
  - The viewport is untouched: `git diff -- apps/web/app/layout.tsx` is empty, with no
    `maximumScale` and no `userScalable`.
  - There is no request, API or SQL change.
- **D2.** The fixed widths (`w-44`, `w-48`, `w-40`, `w-32` and the row content) fit at 390. After an
  add, `scrollWidth` 390 = `innerWidth` 390, and the right-most box of any visible element is at
  390 (browser run, below).

## Test (`lib/categoriesUi.test.ts`, new `UX1a-U4`)

1. **Source scan.** The test scans every `<input`, `<select` and `<textarea` in `CategoryManager`,
   `CategoryAddForm`, `CategoryControls`, `CategoryPhoneRow`, `CategoryTable` and
   `MonthlyAmountsEditor`. How the scan works:
   - Comment lines are skipped.
   - The opening tag is cut at its first `>` outside braces and strings.
   - `${CONST}` string constants are resolved.
   - Each quoted alternative in a template branch is checked with the fixed part.

   The rule is that every class has `text-base` (or `text-[16px]`) and no bare `text-xs`,
   `text-sm` or `text-[10-15px]`. The scan finds exactly 8 fields: the add form's 4, the 2 row
   selects, the annual input and the month input.
2. **Rendered markup.** The same rule is checked on every field rendered by the page, the open add
   form and an annual edit in progress: more than 10 fields, and none without a class.

The counts went from 141 files / 1517 tests to 141 / 1518. No existing test was edited.

## Mutations (`mut/mutUX1a.py` in the session scratchpad: apply, run, restore, prove byte-identical)
```
== UX1a-M1 the add form fields back to plain text-sm
    × UX1a-U4: every input, select and textarea the page can show is 16 px below sm, in the source and in the markup 5ms
    Tests  1 failed | 3 passed (4)
    reverted byte-identical: True
== UX1a-M2 the annual inline edit back to plain text-sm
    × UX1a-U4: every input, select and textarea the page can show is 16 px below sm, in the source and in the markup 5ms
    Tests  1 failed | 3 passed (4)
    reverted byte-identical: True
== UX1a-M3 the schedule sheet month fields back to plain text-sm
    × UX1a-U4: every input, select and textarea the page can show is 16 px below sm, in the source and in the markup 6ms
    Tests  1 failed | 3 passed (4)
    reverted byte-identical: True
```

## Checks
```
$ (cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")
exit=0
$ O="$(mktemp)"; npm run lint > "$O" 2>&1; echo "exit=$?"; tail -4 "$O"
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
$ unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; npm test 2>&1 | tail -8
 Test Files  141 passed (141)
      Tests  1518 passed (1518)
   Start at  21:08:19
   Duration  9.69s (tests 61%, import 26%, transform 11%, worker 1%)

    Isolate  141 workers spawned · ~153ms startup each (spawn + environment, per file)
             at least ~2.92s faster with isolate: false — reuses workers across files instead of one per file
$ P8-42i block #4 (whole integration suite)
0 483 0
dom=10
$ (cd apps/web && npm run build; echo "exit=$?")   # tail
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
```
The 5 lint warnings are the same five as before, in files this task does not touch.

## Browser (harness `categories-shots-ux1a.mjs` in the session scratchpad; scratch DB `b8_screens` with the demo seed, dropped afterwards)

Setup:
- Phone: `Emulation.setDeviceMetricsOverride` 390x844, `mobile: true`, scale 2, with an iPhone
  Safari user agent (`navigator.userAgent` read back as `Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like …`),
  touch emulation, and `display-mode: standalone`.
- Desktop: 1470x900.
- `apps/web/.next/dev` and `.next/probe` were cleared first.
- `next.config.ts` was patched for the run, restored from its copy, and is not in `git status`.

Headless Chrome does not reproduce Safari's focus zoom. The computed size is the evidence.

`getComputedStyle(el).fontSize` of every visible field:

| where | phone 390 | desktop 1470 (unchanged) |
|---|---|---|
| add form (2 inputs, 2 selects) | 16, 16, 16, 16 | 14, 14, 14, 14 |
| row dialog (control, account) | 16, 16 | n/a; table row selects 12, 12 |
| annual inline edit | 16 | 14 |
| schedule sheet / popover (12 month inputs) | all 16 | all 12 (popover) |

The add, on the phone:
- The fabricated `UX1a Probe phone-390` was added; the DB has `UX1a Probe phone-390,900.00`.
- The panel closed and the row is listed.
- After the refresh, `scrollWidth` 390 = `innerWidth` 390, and the right-most visible box is at
  390. The same holds after the dialog, annual-edit and sheet steps.
- 0 hydration warnings and no console errors at either size.

Screenshots (not committed), in `/private/tmp/claude-501/s/882329914714/scratchpad/shots-ux1a/`:
- `phone-390-add-open.png`
- `phone-390-after-add.png`
- `phone-390-row-dialog.png`
- `phone-390-annual-edit.png`
- `phone-390-schedule-sheet.png`
- `desktop-1470-add-open.png`
- `desktop-1470-after-add.png`

**A harness trap, found and fixed, reported plainly.** The first runs of this harness measured the
old sizes (14 and 12 px) and logged a hydration mismatch.
- **Cause.** A headless Chrome from the UX1 run (started 8:04 PM, profile `b8-screens-*`) was still
  listening on the CDP port 9339. The new Chrome could not bind, so the harness drove the old one.
- **Effect.** That instance's service worker served the UX1 dev chunks cache-first (`public/sw.js`;
  dev chunk names do not change between edits). The dev server's own chunks were new: checked by
  grepping `.next/probe`.
- **Fix.**
  - I killed only the processes whose arguments contain `b8-screens-`.
  - The harness now refuses to start if the CDP port is taken, and kills Chrome with `SIGKILL`.
  - The rerun above passes with 0 hydration warnings.
- **The UX1 evidence is not affected.** Its browser run was that same 8:04 PM instance, on the
  then-current code, with 0 hydration warnings.
- While chasing this, I also deleted `apps/web/.next` (build output only). The build above
  regenerated it.

## Scope (`git status --short`)
```
 M apps/web/components/CategoryAddForm.tsx
 M apps/web/components/CategoryControls.tsx
 M apps/web/components/MonthlyAmountsEditor.tsx
 M apps/web/lib/categoriesUi.test.ts
 M plan/QUEUE.md
?? plan/tasks/UX1a-categories-ios-zoom/
```
`plan/QUEUE.md` is the orchestrator's change, already present when I started. I did not edit it.
