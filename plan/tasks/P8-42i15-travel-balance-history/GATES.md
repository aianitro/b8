# P8-42i15-travel-balance-history — gate log

## Tier — Full (BUILD.md A8)
New read route + response schema in `packages/contracts/loyalty.ts` (contracts touched). No
migration expected. Stated to the owner 2026-12-15 with the UI defaults in ITEM.md.

## G0 — PASS 2026-12-15 (orchestrator)
Spec from spec-writer (fresh dispatch; no Write grant, persisted verbatim). A0.1: note that `\|` in
table cells is the Markdown escape of `|`. Deviations accepted: D1 (GET in the existing
observations route, registry class stays `numeric-only`, proved by new H25 instead of a registry
change), D10 (dialog fetches on open, excepting the uiux-promax chart-fetch rule). Toolchain T1–T6
measured: psql ok; scratch `b8_p42i15_throwaway` migrated; loyaltyDelete 6/6; port 3198 free; gift
script `OK H1-H24` exit 0; Chrome present; dataless 0 after removing `.next/dev`. Baselines: lint 5
warnings and 140 unit files from P8-42i14 G4 (unit files now 144). Frozen (`.frozen`).

## G1 — PASS 2026-12-15 (orchestrator; contract-guardian on Sonnet, fresh dispatch, lease opened first)
Additive: `LOYALTY_OBSERVATION_HISTORY_CAP`, three history schemas + types, header route line, C1–C4
(CONTRACT.md). First run: T42a-U7 pin 19 → needed 20; guardian fixed. Re-run: contract tests 13/13,
apps/web tsc exit 0, contracts-only tsc 9 errors all in `*.test.ts` (same on HEAD; A1.1). Amendments
A1.1–A1.3 in SPEC.md. Lease CLOSED.

## G2 — PASS 2026-12-15 (orchestrator, bash)
Implementer (fresh dispatch). Orchestrator re-ran: #1 tsc 0; #2 0 non-test errors (A2.2); contract +
history + UI + wiring + loyalty pins 5 files / 42 tests; whole unit 146 files / 1564 tests; whole
integration on scratch DB 60 files / 508 tests; #14 added lines: only an SQL `$1` placeholder
(A2.3); #15 n=0. Implementer's #10 (`OK H1-H25`, 5 H25 PASS), #12 build 0, #13 `DIALOG OK` desktop
+ phone, mutations M1–M13 all killed (M6 survives U2, killed by U5) in EVIDENCE.md. Screenshots
viewed (desktop, phone): step chart, tooltip date/balance/source, mixed-unit note, table newest
first with change and source, no sideways scroll at 390. A2.1 accepted (JS sort with the shared
comparator; guard T42a-U4 not weakened).

## G3 — ACCEPT_WITH_NITS 2026-12-15 (adversarial-reviewer, fresh dispatch; REVIEW-1.md)
28 falsification attempts; no data/privacy/auth/order/cap/decimal defect. INC-1..3 run by the
implementer (same task) against HEAD: all three were regressions (phone cert row 366/358 overflow,
desktop Expires truncated 254/252, same-date tooltip unreachable); fixed (phone gap 4 px, Expires
2.4fr, same-day plot step) and re-measured: 358/358, 263/263, both tooltips distinct. Nits in NITS.md.

## G4 — PASS 2026-12-15 (orchestrator)
tsc 0; eslint 0 on all changed files; unit 146 files / 1564 tests; integration (scratch DB) 60 files
/ 508 tests; gift script `OK H1-H25`, 5 H25 PASS; `next build` 0; no money figure in added lines; no
migration/db/docs change. Phone cert row PNG viewed vs HEAD. Awaiting owner go-ahead to commit/push.
Cost: one spec-writer, one guardian (two turns), one implementer (two turns), one reviewer.
Owner go-ahead to commit and push given 2026-12-15.
