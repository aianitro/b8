# UX2 — gate log

## G0 — spec gate — PASS 2026-12-11 (orchestrator)
Spec by spec-writer (136 lines), amendments A0.1–A0.5 appended. Prereqs: T1 `psql -d postgres` → `1`; T3 port 3198
free; T4 `git cat-file -t be88ff4` → `commit`; T7 no dataless source files (only `.next` conflict copies → A0.3).
Checklist: goal and non-goals explicit (other pages, API routes, masking helpers untouched); contracts "none"; conventions
state viewer identity (fail closed), reveal on Postgres `CURRENT_DATE` with `>`, absent-not-null flag, ≥16px phone
text; acceptance literal with a golden byte-diff of the recipient and third-viewer render against `be88ff4` and an H24
over real HTTP for giver, recipient, third viewer and anonymous; 14 negative controls incl. the reveal boundary both
sides and serialization leaks; vacuity guarded (command 4 must fail on HEAD + test only; H24 asserts its own canaries
and a plain row in every view). Frozen.

## G1 — n/a (contracts none)

## G2 — build gate — PASS 2026-12-11 (orchestrator, bash; cycle 0)
1 tsc `exit=0` · 2 lint `exit=0`, 5 warnings · 3 `Tests  34 passed (34)` (+ `giftSurfaces.test.ts` under the integration
config `Tests  15 passed (15)`; it is outside the unit include) · 4 `Tests  5 passed (5)` (implementer showed 5 failed at
`be88ff4` + test only) · 5 `exit=0`, `H24 PASS …`, `OK H1-H24`, 24 PASS lines · 6 orchestrator's OWN golden: fresh
`be88ff4` worktree in the scratchpad, `npm ci`, the current script copied in, `GIFTS_CHECK_DUMP_DIR` dumps from both
trees, `normalize.mjs`, `diff -r` over recipient/third/anonymous/revoked HTML and recipient/third RSC → empty, `exit=0`
(baseline run ended `H24 FAIL the giver's page has 0 aria-labels for the mark`, as expected); worktree removed ·
7 second run `OK H1-H24`, 24 PASS · 8 `Test Files  142 passed (142)`, `Tests  1523 passed (1523)` (G0 baseline 1518) ·
9 empty · 10 declared surface plus `apps/web/lib/loyalty.test.ts` · 11 `0 483 0` · build `exit=0`.
Rulings: (R1) `lib/loyalty.test.ts` T42a-U8 pin `OK H1-H23` → `OK H1-H24` accepted (every H-task bumps it: `ea4e9d8`,
`d89e60f`, `aa6c6f7`). (R2) Screenshots moved out of the repo to the session scratchpad: they show fabricated dollar
amounts, and AGENTS.md bars money-looking figures from tracked files. (R3) The giver's RSC carries `{reveal, recipient}`
rather than the composed sentence (client table) — giver-only, and the golden proves non-givers unchanged.

## G3 — adversarial gate — ACCEPT_WITH_NITS 2026-12-11 (cycle 0)
REVIEW-1.md: 18 hypotheses, 0 BLOCK, nits N1–N4 → NITS.md. Inconclusive #13 (aria-hidden on the mark) resolved from the
orchestrator's G2 giver dump: 2 marks, 0 `aria-hidden`.

## G4 — integration gate — PASS 2026-12-11
No source change since G2 (only EVIDENCE.md text and these records), so G2's full runs stand: `npm test` 1523 passed,
integration `0 483 0`, tsc, lint (5 warnings), build `exit=0`, live script `OK H1-H24` twice, golden diff empty against a
fresh `be88ff4` build. No migration. No real data in the diff (screenshots moved out of the repo, R2).
