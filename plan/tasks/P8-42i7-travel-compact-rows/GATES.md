# P8-42i7 — gate log

Follow-up to P8-42i6 (owner request 2026-12-10); acceptance in ITEM.md; no contract surface. Implementer run was cut
by a usage limit at the checks and resumed with its context; tree verified by `git status` at resume.

## Checks — PASS 2026-12-10 (orchestrator, bash)
dataless 0 · 1 tsc `exit=0` · 2 lint `exit=0`, 5 warnings · 3 `Test Files  139 passed (139)`, `Tests  1512 passed (1512)` ·
4 integration `0 477 0` · 6 `node --check` `exit=0`, gift-surface script unchanged (implementer's live run `OK H1-H22`,
H11 masked suffix present, full number absent) · 7 build `exit=0` · P8-42i #8 `done`, #10 four OK lines · only
`LoyaltyCopyNumber.tsx` names `/member-number` · 9 `git status`: `LoyaltyCopyNumber.tsx`, `LoyaltyMembershipLine.tsx`,
`lib/loyaltyBalancesUi.test.ts`, `plan/`. Mutations M39–M42 killed. Browser: desktop rows 44 px one line at 1470/1280;
phone rows without a note two lines; copy works at all widths, full number never in the DOM.

Observed by the orchestrator in desktop-1470-table.png: the Expires cell truncates a finding phrase before its count
("a certificate or …"); the full phrase is in the DOM and `title`. Raised with the owner before push.

## Amendment A1 — owner chose option 1 (2026-12-10)
The owner asked for Expires to fit before pushing. Grid-only re-balance was measured infeasible (table capped at 960 px;
660 px of fixed columns). Owner picked: `/travel` container `max-w-5xl` → `max-w-7xl`, Expires `sm:text-xs`,
`DESKTOP_GRID` re-balanced (Program 1.4fr, Tier 0.6fr, Expires 2.2fr). Implementer measured at 1470: Expires 273 px,
all four shapes untruncated, Program 174 px, rows 44 px one line; at 1280 the three finding shapes still truncate
(accepted). Mutation M43 killed.

## Checks after A1 — PASS 2026-12-10 (orchestrator, bash)
First run: #4 `14 477 0` — all 14 were 5 s timeouts in `app/api/v1/gifts/giftSync.test.ts` (untouched); that file alone
→ `Tests  16 passed (16)`; transient load. Same run: #10 `OK expiry phrase source` missing because a new comment in
`LoyaltyMembershipLine.tsx` spelled a finding phrase; the orchestrator reworded that comment only (no code). Re-run:
#10 four OK lines · 1 tsc `exit=0` · 3 `Test Files  139 passed (139)`, `Tests  1512 passed (1512)` · 4 `0 477 0` ·
lint `exit=0`, 5 warnings · 7 build `exit=0` · #8 `done` · gift-surface script unchanged (implementer's live
`OK H1-H22`). Screenshot desktop-1470-table.png viewed: every phrase whole, rows one line.
