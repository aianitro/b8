# REVIEW-1 — RT10-retirement-tooltip-sources
**Verdict:** ACCEPT_WITH_NITS (adversarial-reviewer, fresh dispatch, 2026-12-31)

28 hypotheses tried by reading. 26 were REFUTED, covering: Uncovered in the run-out month, Uncovered = N not N − payO, Uncovered after
an early gap close, full benefit counted, SSA before F, spend 0 / typed 0, draw index off by one, window length / end
point / age 100, today window ignoring F, per-month rounding, shares not 100 or wrong tie, 49-cent line in base, NaN,
float 101, Balances zero line / Total rules, other rounded separately, single-pool naming, no-spend drawdown key,
undefined keys, vacuous additivity test, generator aliasing, fixture coverage, echoing tests, P7 discrimination, non-goals,
SSA sentence, server/client boundary, clock). Two needed execution:
- I1 fixture provenance: orchestrator regenerated from a detached worktree of `0b3213e` → `projection 46 view 25`,
  `identical`; sha256 `6fa8c69288669fa4fb49a87636bdf09d5a1d3592aaefa21660f21e25a9962507`.
- I4 phone layout: orchestrator probe (GATES G2), all boxes inside 390 px, no wrap, no sideways scroll.
I2 (acceptance re-runs) done at G2. I3 negative-control mutations (orchestrator, files restored by cmp):
- (a) Uncovered also in run-out month → `4 failed` (RT10-P6, P7, P12, P13)
- (b) full `typed` instead of covered → `6 failed` (RT10-P4, P7, P12, P14, U5)
- (c) window `n + 12` unclipped → `2 failed` (RT10-U2, U4)
- (d) single Balances line gets a Total → `6 failed` (RT10-U3–U7)

Findings: nits N1–N5 only (NITS.md). No scope violations.
