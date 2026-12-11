# P8-42i14 — gate log

## G0 — n/a as a separate spec (orchestrator-written ITEM.md with owner decisions and acceptance; data-deleting, so G3 is required)

## G1 — contract gate — PASS 2026-12-11 (orchestrator)
- Lease: the orchestrator failed to open it before the first guardian dispatch; scope-guard blocked the guardian's edits
  (correct). Lease opened, guardian re-dispatched, edits applied.
- Diff: `packages/contracts/loyalty.ts` adds `'MEMBERSHIP_IN_USE'` (409) to `LoyaltyErrorCodeSchema`, its documentation
  (exact refusing references incl. inbox reads by `observation_id` and redemptions by `instrument_id`), and the header
  route line (DELETE, 204, no body). `loyalty.test.ts`: three exact-list pins gain the code. Change class: additive.
- No migration: `git status -- migrations db` clean; `grep -rln` over `migrations/` shows no FK beyond `db/schema.sql`.
- `npx vitest run packages/contracts` → `Test Files  13 passed (13)`, `Tests  107 passed (107)` (first run failed
  T42c2-U1 on a missed pin; guardian fixed it).
- Consumers: `tsc` → 2 errors, both `app/api/v1/loyalty/loyaltyResponses.ts` exhaustive `Record` maps (status, message)
  lacking the new code; `npm test` → 6 app test files pin the old twelve-code list. These are consumer updates outside the
  contract surface, assigned to the implementer as its first step; not a contract flaw.
- Frozen digests: 4974d5f8bfb1 packages/contracts/loyalty.ts
31c4d4822014 packages/contracts/loyalty.test.ts
- Lease closed.

## G2 — build gate — PASS 2026-12-11 (orchestrator, bash)
Frozen contract digests unchanged (`4974d5f8bfb1` loyalty.ts, `31c4d4822014` loyalty.test.ts) · dataless 0, no conflict
copies · tsc `exit=0` · lint `exit=0`, 5 warnings · `Test Files  140 passed (140)`, `Tests  1514 passed (1514)` ·
integration `0 482 0` (477 + 5 new), `loyaltyDelete.test.ts` `Tests  5 passed (5)` · build `exit=0` · `node --check`
`exit=0` (implementer's live run `OK H1-H23`) · P8-42i #10 four OK lines · `git status` reviewed line by line: route,
store, responses, request helper, two components, the table, the gift script (H23), new tests, the six G1 pin files +
`loyaltyBalancesUi.test.ts` + `loyalty.test.ts` (H22→H23 pin), contracts (G1, unchanged since). Screenshot
desktop-1470-dialog.png viewed.
Partial: the dialog cannot show an exact readings count (not in the payload; contract frozen) — shows "All its balance
readings" / "No balance readings"; certificate count exact. Raised to the owner.

## G3 — adversarial gate — ACCEPT_WITH_NITS 2026-12-11 (cycle 0)
REVIEW-1.md: 16 hypotheses, 0 BLOCK, nits N1–N4. Orchestrator sends N1 and N2 back as amendment A1 before G4 (data
deletion: close the raw-SQL race and the lost-response retry); N3, N4 recorded in NITS.md.

## Amendment A1 — N1, N2 (implementer, 2026-12-11)
N1: instruments locked `FOR UPDATE` after the membership lock and before the reference check; new integration case I6
(two connections) — the delete waits, answers 409, the redemption keeps its `instrument_id`. N2: a 404 on DELETE closes
the dialog and refreshes. Mutations A1-M1, A1-M2 killed.

## G4 — integration gate — PASS 2026-12-11 (orchestrator, bash)
Contract digests unchanged (`4974d5f8bfb1`, `31c4d4822014`) · dataless 0, no conflict copies · tsc `exit=0` ·
`Test Files  140 passed (140)`, `Tests  1514 passed (1514)` · integration `0 483 0`, `dom=10` ·
`loyaltyDelete.test.ts` five consecutive runs `Tests  6 passed (6)` each (I6 timing stable) · P8-42i #10 four OK lines ·
`node --check` `exit=0` (live run `OK H1-H23` is the implementer's, pre-A1; A1 touches no route shape) · lint `exit=0`,
5 warnings · build `exit=0` · migration round-trip n/a (`git status -- migrations db` clean) · no real data: fixtures
fabricated.
