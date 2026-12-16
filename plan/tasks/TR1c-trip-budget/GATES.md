# TR1c-trip-budget — gate log

## Tier — Full (BUILD.md A8), stated to the owner 2026-12-15
New nullable column on trips + migration, contract change, roll-up arithmetic. Owner decision F1–F4
supersedes TR1a D4 (no typed trip budget).

## G0 — PASS 2026-12-15 (orchestrator)
Spec from spec-writer (fresh dispatch), persisted verbatim; no money-looking figures. A0.1 (toolchain
measured, superseded-assertion line refs verified). Frozen (`.frozen`).

## G1 — cycle 1 FAIL, cycle 2 PASS 2026-12-15 (orchestrator ran every check; guardian had no shell)
Class additive. Files: migrations/1794000000000_trip_budget.sql, db/schema.sql, packages/contracts/
trips.ts, trips.test.ts. #8 exit 0, only new file 1794000000000_trip_budget.sql · #9
numeric|12|2|YES|none, CHECK refuses -0.01, 0.00|false, t, DELETE 2 · #10 0 / 5 / 1 exit 0 · #11 1 ·
#22 0/0 · applied migrations untouched · contracts vitest 96/96 · contracts tsc 0 · #23 clean.
Cycle 1: #15 contracts test deletions 5 > 4 — an unintended whitespace rewrite of the `summary`
fixture line. Returned to the guardian; restored. Cycle 2: deletions 4 (max 4), vitest 96/96.
Web tsc fails in tripsStore.ts and the two S8 UI fixtures until the implementer adds the keys (expected).
Lease CLOSED — contracts frozen.

## G2 — PASS 2026-12-15 (orchestrator re-ran #1–#24 under bash from a copy of the implementer's runner,
checked line-for-line against SPEC.md numbering; outputs in scratchpad g2c-mine/)
#1 exit 0 · #2 0 · #3 exit 0 · #4 22 · #5 96/96 · #6 6 files/31 · #7 153 files/1691 · #8 exit 0, only
1794000000000_trip_budget.sql · #9 numeric|12|2|YES|none, 1, 0.00|false (A2.1), t, DELETE 2 · #10 0/5/1
exit 0 · #11 1 · #12 10/10 · #13 30/30 · #14 63 files/548 · #15 all ok (contracts 4/4, trips.test 2/3,
tripSuggest 1/2, UI fixtures 0/1, rest 0/0) · #16 0, 62 · #17 20/20, 0 · #18 OK H1-H27, 6 H27 PASS ·
#19 build exit 0 · #20 TRIPS-BUDGET OK desktop + phone, docs clean · #21 0/0 · #22 0, 0, three :0 ·
#23 1 · #24 1, 0. Screenshots viewed (sips -Z 900).
- **A2.1** #9 third line: the spec's `0.00|f` is a spec typo; `bool || text` renders `false`. Same output
  at G1. Meaning (zero stored as zero, not null) holds.
Implementer notes to G3: M1/M18 literal forms equivalent ("0.00" truthy) — applied as Number() truthiness;
contract-level mutations not possible (hook), M15 as DROP CONSTRAINT on scratch DB; budget field trims
blanks to null client-side; roll-up sums lines per trip in a subquery.

## G3 — ACCEPT_WITH_NITS 2026-12-15 (adversarial-reviewer, fresh dispatch; REVIEW-1.md)
29 attempts, no BLOCK; N1–N3 + IC2 as N4 → NITS.md. M1/M18 equivalence accepted; hook-limited mutations
acceptable. IC1 run by the orchestrator: removed lines across the five test files are exactly 7 — S1
(title + create line), S2, S3, S5 key list, S6 loop line, S7 key list; TripsList.tsx has no removed
line (unbudgeted card markup unchanged). IC2 not run (low risk) → N4.

## G4 — PASS 2026-12-15 (orchestrator)
No code change since G2 (only plan/ records), so G2's unit (153/1691), integration (63/548), gift
script (OK H1-H27), build (exit 0) and migrate down 1 / up (#10: 0 → 1, 5 trip columns kept) stand.
Cost (subagent tokens): spec-writer ~198k, contract-guardian ~120k (Sonnet, two cycles),
implementer ~260k, adversarial-reviewer ~152k.
