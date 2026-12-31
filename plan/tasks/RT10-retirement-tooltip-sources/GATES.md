# RT10-retirement-tooltip-sources — gate log

## Tier — Full (BUILD.md A8)
Money arithmetic (per-pool withdrawals summed per year for the tooltip's Source section). Stated to the owner
2026-12-31; owner chose "All Full tier" over splitting Balances into the tweak lane. Owner decisions D1–D5 and proposed
defaults in ITEM.md.

## G0 — checks 2026-12-31 (orchestrator)
SPEC.md from spec-writer (fresh dispatch), persisted verbatim. Orchestrator hand-checked Z1, Z2, Z3 (E = 456), Z4
(shares 42/58, E = 74), Z5 (≈1,264,650 by geometric sum) and Z8 spend-null total: all consistent.
- T1 tsc `--incremental false`: `exit=0`.
- T2 baseline: `Tests 236 passed (236)`; RT10 ids `0`; **N0 = `109`**.
- T3 dataless under touched trees: `0`.
- T4 HEAD `0b3213e`; retirement files diff vs base `0`; fixture absent ("No such file or directory").
- T5 `travelPage.test.ts` under the unit config: exit 0, no failing lines (its known fails are integration-config).
- T6 `screenshots.mjs` present: `exit=0`.

## G0 — A0 (owner answers 2026-12-31)
- A0-1 Owner accepted all eight open-question defaults Q1–Q8 as written.
- A0-2 Q3 confirmed explicitly: the unpaid part of the final run-out month shows in no line; only RT8 gap months are Uncovered.

## G0 — PASS 2026-12-31 (orchestrator). Frozen.

## G1 — n/a (no contract, migration or schema change; SPEC "Contracts touched" none, stop rule applies).

## G2 — PASS 2026-12-31 (orchestrator rerun; implementer's verbatim outputs in EVIDENCE.md)
- #1 tsc `exit=0`. #3 `Tests 382 passed (382)`; RT10-P `14`, RT10-U `11`, RT1/2/8/9 ids `109` (= N0).
- #7 `0` then the one allowed line: `-    expect(src).toMatch(/<Tooltip[\s\S]*?formatter=/);` (RT1-U1, replaced by a `content=` check; title unchanged).
- #8 ReferenceLine `3`. #11 `0` (no helper file; `RetirementTipBody` is a named export in the chart file). #12 `0`.
- #16 full unit suite: `Test Files 205 passed (205)`, `Tests 4012 passed (4012)` (baseline 3866 + 146). No tolerated failures.
- Fixture: 46 projection sets, 25 view sets, `baseSha` 0b3213e; `$` escaped as `$` in JSON (acceptance #12), restored by JSON.parse.
- Probe (orchestrator, scratch DB `b8_rt10_probe` from seed-demo, fabricated data only, dropped after; temporary
  distDir/allowedDevOrigins patch reverted): scenarios gap / ssa / nospend × desktop 1440 / phone 390 × hover at 2%, 50%,
  97% of the plot. Every tooltip visible and inside the viewport (phone max right 382 of 390), scrollWidth = clientWidth
  everywhere, no row taller than 20 px (none wrapped). Before-F points show Balances only; gap year shows Uncovered;
  claim years show 401k + Social Security; no-spend shows Balances only. Screenshots in the session scratchpad `shots/`.
- Observation for G3/owner: in a claim year the Source "Social Security" yearly amount (12 inflated months forward) reads
  slightly higher than the existing "Social Security: … a year" sentence (that month's benefit × 12). Per spec; flagged.

## G3 — ACCEPT_WITH_NITS 2026-12-31 (adversarial-reviewer, fresh dispatch). REVIEW.md; N1–N6 in NITS.md.
I1 fixture regenerated from a `0b3213e` worktree: `identical`. I3 mutations a–d each red (4/6/2/6 failed), files
restored (cmp). I4 = G2 probe.

## G4 — PASS 2026-12-31 (orchestrator)
tsc `exit=0`, eslint (5 files) `exit=0`, two RT files `382 passed`, full unit suite `205 files / 4012 tests passed`, build
`exit=0` (implementer, after final edits, EVIDENCE.md #15). Scope: five named files + fixture + plan/. No contract,
migration, page or route change. Cost: spec-writer ~143k, implementer ~243k, reviewer ~158k subagent tokens.
