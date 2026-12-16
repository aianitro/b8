# TR1g-trip-badge — gate log

## Tier — Light (BUILD.md A8), G1 n/a, G3 advisory
Loader change on /transactions (row query gains the linked trip) plus a row badge. No contracts,
schema, migration, money or outbound surface. Loader change, so not the tweak lane. Stated to the
owner 2026-12-15; owner confirmed Light and "every linked row".

## G0 — PASS 2026-12-15 (orchestrator)
Spec from spec-writer (fresh dispatch, persisted by the orchestrator). Open questions settled by
default (see SPEC.md end). Amendment A0: #8 expected = empty output, run before `git add`.
Toolchain: scratch DB `b8_tr1g_throwaway` migrated, trips integration 16/16 on HEAD; tsc exit 0.
Frozen (`.frozen`).

## G2 — PASS 2026-12-15 (orchestrator, bash)
Implementer (fresh dispatch): page.tsx +12/−1, TransactionTable.tsx +105/−42 (mostly re-indent),
new `lib/transactionTripBadge.ts`, `lib/domain/tripBadge.ts`, three test files. Orchestrator re-ran:
tsc 0; eslint 0; unit #3/#4/#6 61 passed; integration #5 + trips 21 passed; #7a/7b/7c/8/9b no
output; `next build` 0. Before/after (EVIDENCE.md): mask ignored → TB-I3 fails. Deviation accepted:
TB-W6 pins HEAD's two `new Date().getFullYear()` in page.tsx instead of "none" (spec wording was
wrong). No dark mode exists in the app, so no dark capture. Diff read: scalar subquery under
`NOT t.gift_masked`, badge is the button's sibling. Screenshots (prod build, demo seed, 1470 and
390 px): badge `L` with title on both linked rows, not inside a button, scrollWidth = viewport.
Observed: on desktop a linked row's merchant name can wrap where unlinked rows fit on one line
(badge takes ~22 px of the Merchant column) — N1, reported to the owner. Scratch DBs dropped.

## G3 — advisory, skipped (Light tier). Orchestrator diff read above in its place.

## G2 return A1 (N1) — PASS 2026-12-15 (orchestrator)
Badge moved to an absolutely positioned corner over MerchantMark (sibling of the sheet button), so
it takes no width or height; fill slate-200 so it shows over a logo-less initial box. Implementer
re-ran #1–#10 green; orchestrator re-ran tsc 0 and wiring tests 11 passed. DOM check: merchant line
count and button height equal on linked and unlinked rows at 1470 and 390 px. N1's original wrap
was the Merchant column width on HEAD (unlinked rows wrap the same in a HEAD build and in the new
1470 px capture), not the badge; the badge no longer contributes either way.

## G4 — PASS 2026-12-15 (orchestrator)
Owner go-ahead to commit and push given 2026-12-15. No migration. Cost: token-usage script listed no
row for this session yet (UNCONFIRMED).
