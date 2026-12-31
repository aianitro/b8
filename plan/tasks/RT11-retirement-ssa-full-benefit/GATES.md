# RT11-retirement-ssa-full-benefit — gate log

## Tier — Full (BUILD.md A8)
Projection money arithmetic (SSA surplus saved into Other) and one SSA basis everywhere; supersedes RT9 default 3.
Stated to the owner 2026-12-31. Owner decisions D1–D3 in ITEM.md.

## G0 — checks 2026-12-31 (orchestrator)
SPEC.md from spec-writer (fresh dispatch), persisted verbatim from its report (lines from the title on).
T1 tsc `exit=0`. T2 `Tests 382 passed (382)`, RT11 ids `0`, **N0 = `134`**. T3 dataless `0`. T4 HEAD `f0f672c`,
retirement files diff `0`, fixture baseSha `0b3213e`. T5/T6 as measured for RT10 the same day (no change since).

## G0 — A0 (owner answers 2026-12-31)
- A0-1 Q1: benefit claimed before the retirement age is NOT deposited (spec default 2 and 8 stand).
- A0-2 Q2: partial windows accepted ("over the next N months", lower track value, no figure at E).
- A0-3 Q3, Q4 accepted (zero total ends the drawdown, no revival; surplus year reads Social Security 100%).

## G0 — PASS 2026-12-31 (orchestrator). Frozen.

## G1 — n/a (no contract, migration or schema change; stop rule applies).

## G2 — A1 (orchestrator amendment 2026-12-31)
Spec omission: RT10-U11 (`retirementUi.test.ts`, VS3 / RT9 S3 loop) asserted `ssa` present at every point from age 62,
including the end point (n = E), which spec default 12 and owner A0-2 say carries no SSA figure. Superseded-assertion
list gains entry 13: that line becomes `.toBe(p.age < 62 || p === v.points.at(-1))`, marked "RT11 (GATES A1)".
Acceptance #7 therefore allows this one extra edited `expect` line in the UI test file.

## G2 — PASS 2026-12-31 (orchestrator rerun, with A1)
- Two RT files `Tests 496 passed (496)` after A1 (implementer saw 1 failed, RT10-U11, before A1).
- tsc `exit=0`; full unit suite `Test Files 205 passed (205)`, `Tests 4126 passed (4126)`; scope: five named files +
  plan/ only; fixture untouched; `[$][0-9]` scan `0`; iCloud copies `0`. Implementer: eslint `exit=0`, build `exit=0`.
- Probe (scratch DB `b8_rt11_probe`, seed-demo fabricated data, dropped; config patch reverted): scenarios ssa (benefit
  below spend) and surplus (benefit above spend), desktop + 390 px, 2/50/97% of the plot. Source "Social Security"
  amount equals the sentence's yearly amount at every hovered point; surplus points read Social Security 100% with Other
  growing; every box inside the viewport (phone max right 381), no row wrapped, no sideways scroll.

## G3 — REVIEW-1 ACCEPT_WITH_NITS 2026-12-31 (adversarial-reviewer, fresh dispatch); N1–N7 in NITS.md
Orchestrator executed the inconclusives: (1) every removed `expect(` line in both test files maps to a listed superseded
entry or to A1 (13 lines); (3) N1 confirmed: deposit-after-growth mutation left `Tests 496 passed (496)`, file restored
(cmp); (4) `.next/probe` gitignored (`exit=0`); fixture unchanged vs `f0f672c` (`exit=0`).
A2: N1 (surplus set with growth > 0, inflation > 0, S > 0 + both mutations red) and N4 (no `?? 0` on the monthly
figure) returned to the implementer in cycle.

## G3 — cycle 2, A2 applied 2026-12-31: ACCEPT_WITH_NITS (N1, N4 fixed; N2, N3, N5–N7 open)
Orchestrator re-ran the deposit-after-growth mutation: `Tests 2 failed | 534 passed (536)`, restored (cmp); unmodified
`Tests 536 passed (536)`.

## G4 — PASS 2026-12-31 (orchestrator)
tsc `exit=0`; eslint `exit=0` (implementer); two RT files `536 passed`; full unit suite `205 files / 4166 tests passed`
(implementer, after A2); `npm run build` `exit=0` (orchestrator, after A2); `[$][0-9]` scan `0`; scope five files +
plan/; fixture unchanged. Cost: spec-writer ~205k, implementer ~270k, reviewer ~180k subagent tokens.
