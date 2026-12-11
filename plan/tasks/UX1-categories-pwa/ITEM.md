# UX1 — Categories page for the phone (PWA)

**Origin:** owner, 2026-12-11: "revise Categories page for PWA (its a long horizontal scroll) especially 'Add new
category' section which opens up once user lands on Categories page. Added new category should [be] behind a button as
user might come just to view existing categories." Outside the ROADMAP §5 steps; a UX task like the P8-42i follow-ups.

## Today (read by the orchestrator)
`app/categories/page.tsx` → `components/CategoryManager.tsx` (579 lines): landscape tabs (operational / capital), then an
always-open "Add <Landscape> Category" form card, then a table (`min-w-[48rem]`, so a phone scrolls sideways) whose
rows carry inline controls: landscape, control mode, dedicated account, annual budget (click to edit), monthly ref,
schedule editor, income toggle, delete.

## Decisions (orchestrator, from the owner's words)
- **D1 Add behind a button.** The add form is closed on arrival. An `Add` button in the app's Add style
  (`components/AddAccountForm.tsx:72-79`: outlined slate, lucide `Plus` 14, label `Add`; on a phone icon-only ≥ 36 px with
  `aria-label="Add category"` if the tab row has no room) sits at the right end of the landscape tab row. It opens the
  same form (same fields, same POST body, same validation and errors) in a panel under the tab row or a dialog — pick
  the one that fits both widths; Cancel closes it; a successful add closes it and refreshes. The form's landscape
  defaults to the active tab, as today.
- **D2 No horizontal scroll on a phone.** Below `sm`, the table becomes a list: each category one row of two lines —
  line 1 name + annual budget (right, mono); line 2 muted: control mode · dedicated account (if any) · monthly ref.
  Income and expense groups stay separated as today. Editing on a phone: tapping a row opens a dialog (native
  `<dialog>`, closed by default, Escape/close/backdrop) holding that row's existing controls — control mode, account,
  annual edit, schedule editor, income toggle, delete — with the same handlers and API calls. No control is lost.
- **D3 Desktop (sm and up)** keeps today's table and inline controls; only the Add form moves behind the button.
  The `min-w-[48rem]` stays for desktop only; the page never scrolls sideways at 390 px.
- **D4 No behaviour change** to any request, the API, the page's SQL (`lib/domain/adherence.test.ts:104` pins the
  page's explicit-column SELECT) or the gift-surface class (`no-transaction-data`).

## Acceptance (orchestrator runs; bash, repo root)
tsc (`--incremental false`) · lint ≤5 warnings · `npm test` all pass (state counts; list any pin edited) · integration
`0 483 0` (known flakes aside) · build · `node --check apps/web/scripts/gifts-surface-check.mjs`.
Unit (new test file, e.g. `lib/categoriesUi.test.ts`, static render like the T42i tests): the add form is not in the
initial markup as an open panel (closed dialog/hidden), the Add button has the app style and label; every category row
renders on both layouts; the phone list has no `min-w-[48rem]` ancestor; each phone row's dialog contains the controls
listed in D2; the request bodies of add/patch/delete are unchanged (pure helpers or source pins).
Mutations (applied, seen failing, reverted, in EVIDENCE.md): add form open on arrival; a control missing from the phone
dialog; the phone list inside the min-width table.
Browser (scratch DB with the demo seed, harness copy): at 390x844 — no horizontal scroll (`scrollWidth <= innerWidth`),
Add opens and closes the form, add a fabricated category and see it listed, open a row dialog and change its control
mode; at 1470x900 — table as before, Add closed on arrival; screenshots of each; no hydration warning.
Scope: `components/CategoryManager.tsx` (split into smaller components is welcome, ~150 lines each per uiux-promax),
new components, the new test file, `plan/`.

## Constraints
No contract, route or SQL change; fabricated data only; no money figures in tracked files.
