# REVIEW-1 — RT8-retirement-withdrawal-order (adversarial-reviewer, 2026-12-30)
**Verdict:** BLOCK (B1, test-only). 22 hypotheses; 19 refuted by reading (phase boundaries, order, partial month, no
carry-forward, gap definition, depletion on total, gap end ≤ E, overflow, bands, spend-null bands, both-positive rule,
unknown reading → O, note text, amber colour, footnote, independent reference, figures, client boundary, clock).

- **B1** retirementProjection.test.ts RT8_SETS / RT8-P5: negative controls #10/#11 cannot fail. Dropping `shownK >= 1`
  (retirementProjection.ts:377) passes the suite, because no O-only set has a partial last payment before depletion (X5
  is an exact multiple). Mutant shows "Lasts until age 60" with "Uncovered from age 60 to 62". Fix: add an O-only case
  with a partial last payment (K null, O0 500,000, spend 2,400,000, birth 1966-12, ages 60/62) asserting gap null, T 3;
  include it in the P13/P14 sets.
- **N1** RetirementProjectionChart.tsx:106-108: the `Uncovered` label (insideTopLeft) can overflow a narrow (one-month)
  band and overlap `Runs out`.
- **N2** SPEC X10 prose O(11) ≈196,330 vs 196,297 computed (already in GATES G2).
- I1 single-pool byte identity, I2 narrow-band label overlap, I3 B1 mutant run — left for execution.
