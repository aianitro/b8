# P8-42i6 — gate log

Follow-up to P8-42i5 (owner request 2026-12-10); acceptance in ITEM.md; no contract surface.

## Checks — PASS 2026-12-10 (orchestrator, bash)
dataless 0 · 1 tsc `exit=0` · 2 lint `exit=0`, 5 warnings · 3 `Test Files  139 passed (139)`, `Tests  1512 passed (1512)` ·
4 integration `0 477 0` · 6 `node --check` `exit=0`, gift-surface script unchanged (implementer's live run `OK H1-H22`) ·
7 build `exit=0` · P8-42i #8 `done`, #10 four OK lines · no `new Date(`/`Date.now(` in the new view code or popup ·
9 `git status`: `LoyaltyMembershipLine.tsx`, `lib/loyaltyBalancesUi.test.ts`, `lib/loyaltyBalancesView.ts`, new
`LoyaltyCertificatePopup.tsx`, `plan/`. Mutations M35–M38 killed. Screenshots viewed: desktop dialog open (order,
amber phrase under its instrument, View all link) and phone table (icon with badge, alignment).
