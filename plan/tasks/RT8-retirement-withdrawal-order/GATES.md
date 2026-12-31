# RT8-retirement-withdrawal-order — gate log

## Tier — Full (BUILD.md A8)
Money arithmetic (two-pool drawdown). No contract/migration expected. Stated to the owner 2026-12-30; owner chose Full.
Owner decisions D1–D4 in ITEM.md.

## G0 — checks 2026-12-30 (orchestrator)
SPEC.md from spec-writer (fresh dispatch; persisted verbatim). No contract change (spec "Contracts touched": none).
Toolchain: T1 `exit=0`; T2 `Tests 107 passed (107)`, RT8 ids `0`, N0 = `61`; T3 `0`; T4 the spec's path
`app/api/v1/travel/travelPage.test.ts` is integration-config only ("No test files found" under the unit config) — the
unit counterparts `lib/travel/travelPage.test.ts lib/travel/travelYear.test.ts` → `Tests 95 passed (95)` (H-RT3-a fixed).
Worked examples X1–X10 re-derived by an independent orchestrator simulation (scratchpad rt8sim.py): every T, gap start,
point total/K/O and the X7/X10 literals match the spec.

## G0 — A0 (owner answers 2026-12-30)
- A0-1 Owner accepted the spec defaults Q1–Q6 and edge rules 1–11 as written (one-cent shortfall is a gap; whole-years
  floored start age; no missed-amount text; 401k-only → retirement age..withdrawal age uncovered; amber `Uncovered` band).
- A0-2 T4 path corrected (see checks above). Acceptance #16 runs the unit config, which does not include `app/**`, so the
  H-PL4-a integration failures cannot appear in it; any other failure there is not tolerated unless shown on clean HEAD.

## G0 — PASS 2026-12-30 (orchestrator). Frozen.

## G1 — N/A 2026-12-30
No contract, migration or schema touched (spec "Contracts touched": none; acceptance #6 enforces it). No lease opened.

## G2 — PASS 2026-12-30 (orchestrator rerun, plain)
Implementer (fresh dispatch) touched exactly the six scoped files. Orchestrator reran: #1 `exit=0`; #3 `Tests 161 passed
(161)`, RT8-P `15`, RT8-U `9`, RT1–3 ids `61` (= N0); #5 `all-present`; #6 `0`; #7 `0`/`0`; #8 `exit=1`; #12 `0`.
From the implementer's verbatim log: #2 `exit=0`, #4 `45`, #9 `2`/`2`/`2`,`3`, #10 `0`, #11 `0`/`1`, #13 `0`, #14 `exit=0`,
#15 `exit=0` (scratchpad a15.txt tail checked), #16 `Test Files 203 passed (203)`, `Tests 3572 passed (3572)`, no failures.
RT5 assertions edited (all `k401Share` → `{k401Cents, otherCents}`, reason RT8 supersedes the share): three lines in
retirementUi.test.ts. Implementer's own mutations: K pays in phase 2 → 34 failed; total = sum of rounded pools → 1 failed
(P14); gap threshold ≥0 → 17 failed; growth before withdrawal → 4 failed. Evidence printouts X1/X2/X4/X7/X10 match the spec
and the orchestrator simulation. Spec nit: X10 O(11) prose says ≈196,330; implementation, reference and orchestrator sim
give 196,297 (not an acceptance literal; conclusion unchanged).

## G2 — visual evidence 2026-12-30 (orchestrator)
Headless probe (scratchpad rt8probe.mjs; scratch DB `b8_rt8_probe` from seed-demo, demo 401k + demo brokerage only,
dropped after; next.config.ts temporary distDir/allowedDevOrigins patch reverted). Desktop 1440 and phone 390, three
cases: gap (card line `Uncovered from age 59 to 65`, one amber ReferenceArea, `Uncovered` label clear of Retire /
Withdrawals / Runs out, two bands), no gap (no line, no area, two bands, Lasts past 100), no spend (no footnote change,
no area). scrollWidth = clientWidth on every phone shot. Visual nit V1: monotone interpolation draws the top (teal) edge
dipping toward the violet edge where other investments reach 0 just after the retirement age (each stacked series
curved separately); not a number error.

## G3 — BLOCK 2026-12-30 (cycle 1 of 3)
REVIEW.md. Orchestrator executed: I3 — mutant (drop `&& shownK >= 1`) → `Tests 161 passed (161)`: B1 CONFIRMED. I1 —
scratch vitest comparing HEAD's `projectRetirement` with the new one (`k401StartCents: null`, gap/monthlyK401Cents
removed after asserting null / all zeros) over 864 combinations (growth 0/700/2500, inflation 0/300, spend null/0/two
values, start 0/600,000/12,345,679/null, three age pairs, three births) → `Tests 1 passed (1)`: single-pool output identical.
Scratch files removed.

## A2 (orchestrator, 2026-12-30) — returned to a fresh implementer
- A2-1 (B1) Add an O-only partial-last-payment case to RT8-P5 (or P11): K null, O0 500,000, spend 2,400,000, birth
  1966-12, ages 60/62, growth 0 → gap null, T = 3; and K = 0 same; add it to the P13/P14 parameter sets. The mutant
  dropping `shownK >= 1` must then fail (orchestrator re-applies it at G3).
- A2-2 (N1) The `Uncovered` label is drawn only when the gap band is at least 8% of the chart's x-domain width; the
  amber band itself is always drawn. Unit-test it (a one-month gap on a long domain → no label; X1 → label).

## G3 — ACCEPT_WITH_NITS 2026-12-30 (cycle 2, orchestrator-verified)
Cycle-2 implementer (fresh) did A2-1 + A2-2 only. Orchestrator re-applied the B1 mutant (drop `&& shownK >= 1`) →
`Tests 5 failed | 162 passed (167)`; restored → `Tests 167 passed (167)`. B1 closed. #1 `exit=0`, #6 `0`, #7 `0`/`0`.
Implementer verbatim: #2 `exit=0`, #3 `167` / `15` / `9` / `61`, #5 `all-present`, #8 `exit=1`, #9 `2`/`2`/`5`,`2`, #12 `0`,
#15 `exit=0`, #16 `Test Files 203 passed (203)`, `Tests 3578 passed (3578)`. A2-2 label helper mutant (always true) →
1 failed. Every other reviewer hypothesis was refuted in REVIEW-1; the cycle-2 diff is test-only plus the label boolean, so
no second reviewer pass. Open nits: N2 (spec X10 prose figure), V1 (monotone top-edge dip where other investments reach 0).
N1 fixed by A2-2.

## G4 — PASS 2026-12-30 (orchestrator)
Scope: six files + plan/ (#6 `0`). tsc, lint, unit, full suite, build green as above. No contract, migration, money figure
(#12 `0`), or dependency change (#13). Awaiting the owner's go-ahead to commit and push.
