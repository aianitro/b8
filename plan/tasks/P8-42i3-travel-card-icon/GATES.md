# P8-42i3 — gate log

Follow-up to P8-42i/42i2 (owner request 2026-12-09); acceptance in ITEM.md; no contract surface.

## Checks — PASS 2026-12-09 (orchestrator, bash), before and after A1
1 tsc `exit=0` · 2 lint `exit=0`, 5 warnings · 3 `Test Files  139 passed (139)`, `Tests  1512 passed (1512)` ·
4 integration `0 477 0`, `dom=09` · 6 `node --check` `exit=0`, `gifts-surface-check.mjs` unchanged (implementer's live
run: `OK H1-H22`) · 7 build `exit=0` · P8-42i blocks #8 `done`, #10 four OK lines · 9 `git status`: only
`LoyaltyMembershipLine.tsx`, `LoyaltyRowExpansion.tsx`, `TravelBalancesTable.tsx`, `lib/loyaltyBalancesUi.test.ts`,
new `LoyaltyCardPopup.tsx`, `LoyaltyLinkCard.tsx`, and `plan/`.
Mutations M21–M25 killed (EVIDENCE.md). Screenshots viewed by the orchestrator: desktop popup centred and complete at
1470; phone table at 390.

## Amendment A1 (orchestrator, 2026-12-09)
On a phone an unlinked row has no empty icon slot (line 1 gets the width back); a linked row keeps the icon left of
the camera; from `sm` up every row keeps the 2rem slot. Supersedes D2's "empty slot keeps the actions aligned" for
phone only. Camera and chevron left edges identical across rows at 390 (298/342) and 1470 (1249/1293).
