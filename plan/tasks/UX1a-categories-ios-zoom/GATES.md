# UX1a — gate log

Owner bug report 2026-12-11 (iOS PWA left zoomed after adding a category); acceptance in ITEM.md.

## Checks — PASS 2026-12-11 (orchestrator, bash)
dataless 0, no conflict copies · tsc `exit=0` · lint `exit=0`, 5 warnings · `Test Files  141 passed (141)`,
`Tests  1518 passed (1518)` (+1: UX1a-U4 field-size scan; no existing test edited) · integration `0 483 0` · build
`exit=0` · `app/layout.tsx` unchanged (no `maximumScale`/`userScalable`) · `git status`: `CategoryAddForm.tsx`,
`CategoryControls.tsx`, `MonthlyAmountsEditor.tsx` (one class line: `text-base sm:text-sm|xs`), the test, `plan/`.
`MonthlyAmountsEditor` is used only by Category* components (grep), so no other page is affected. Mutations
UX1a-M1..M3 killed. Implementer's browser run (mobile emulation, iPhone UA): every field 16 px below `sm`, desktop sizes
unchanged, `scrollWidth 390 = innerWidth 390` after an add. Headless Chrome cannot reproduce Safari's focus zoom; the
computed sizes are the evidence. A stale headless Chrome from the UX1 run had been holding the debugging port; the
harness now refuses a taken port.
