# P8-42i5 — gate log

Follow-up to P8-42i4 (owner request 2026-12-09); acceptance in ITEM.md; no contract surface.

## Amendment A1 (orchestrator, 2026-12-09)
After viewing phone-390-table.png (line 2 wrapped to `· 2 days ago` alone): below `sm`, the number group sits on its
own line under line 2; line 2 stays `member · tier · age`; desktop unchanged.

## Checks on the final tree — PASS 2026-12-09 (orchestrator, bash)
dataless 0 · 1 tsc `exit=0` · 2 lint `exit=0`, 5 warnings · 3 `Test Files  139 passed (139)`, `Tests  1512 passed (1512)` ·
4 integration `0 477 0`, `dom=09` · 6 `node --check` `exit=0`, gift-surface script unchanged (implementer's live run
H11 PASS: masked suffix present, full number absent, both users) · 7 build `exit=0` · P8-42i #8 `done`, #10 four OK
lines · only `components/LoyaltyCopyNumber.tsx` names `/member-number` · 9 `git status`: `LoyaltyMembershipDetails.tsx`,
`LoyaltyMembershipLine.tsx`, `lib/loyaltyBalancesUi.test.ts`, `plan/`. Mutations M30–M34 killed. Browser: copy puts the
full fabricated number on the clipboard, never in the DOM. Screenshots viewed: desktop 1470 and phone 390 (after A1).
An earlier orchestrator run overlapped the A1 edit and is discarded.
