# UX1a — Categories: no iOS zoom after adding a category

**Origin:** owner, 2026-12-11, on the live PWA (`ce2d653`): "add a category in pwa and when clicked save list view was
zoomed out and horizontal scroll showed up".

## Cause (orchestrator, by reading)
`components/CategoryAddForm.tsx:18` `INPUT = '… px-3 py-2 text-sm …'` — 14 px fields. iOS Safari auto-zooms the page when
a focused input/select/textarea has a computed font-size below 16 px, and does not zoom back after blur/submit, so the
page is left scaled with a horizontal scroll. The /travel forms already avoid it with `text-base sm:text-sm`
(`components/LoyaltyAddPanel.tsx:33`). The viewport (`app/layout.tsx:46-49`: `device-width`, `initialScale: 1`) is right
and must not get `maximumScale`/`userScalable: false` (pinch-zoom stays for accessibility).

## Decisions
- **D1** Every `<input>`, `<select>` and `<textarea>` reachable on /categories at phone width — the add form, the per-row
  dialog controls (`CategoryControls.tsx`, `CategoryPhoneRow.tsx`), the annual-budget inline edit, and the schedule
  editor (`MonthlyAmountsEditor.tsx`, which the page opens) — has a computed font-size ≥ 16 px below `sm`
  (`text-base sm:text-sm` or equivalent). Desktop sizes unchanged.
- **D2** After adding a category on a phone, nothing on the page is wider than the viewport (check fixed widths like
  `w-44`/`w-48` and the new row).
- **D3** No viewport change; no request, API or SQL change.

## Acceptance (orchestrator runs)
tsc · lint ≤5 warnings · `npm test` all pass (new assertions: every field class on the page's components has a ≥16 px
size below `sm`, e.g. a source scan for `<input|<select|<textarea` whose className lacks `text-base` (or `text-[16px]`)
before an `sm:` size) · integration `0 483 0` · build.
Mutation: one field back to plain `text-sm` → the scan fails.
Browser (harness, 390x844 with `Emulation.setDeviceMetricsOverride` mobile + iPhone UA): for every field on the page
(add form, row dialog, annual edit, schedule editor) `getComputedStyle(el).fontSize` ≥ 16px; add a fabricated category →
`document.documentElement.scrollWidth <= window.innerWidth` after the refresh; screenshots. (Headless Chrome does not
reproduce Safari's focus zoom; the computed size is the evidence.)
Scope: `components/Category*.tsx`, `components/MonthlyAmountsEditor.tsx` (field classes only), the categories test, `plan/`.
