# PL6-travel-antarctica — open nits (G3 REVIEW-1, 2026-12-30)

- N1 `antarcticaMap.test.ts` PL6-M5 checks the bottom clamp against a 390 px map width; the real map box is ~358 px.
  Below a ~335 px box (≤ ~360 px viewports) the clamp lifts the AQ pin row by up to ~0.5 px. Cosmetic, within spec.
- N2 A2 loosened R6's north bound to -60 (the real coast reaches ~-60.5); the north check now only catches gross
  wraps. Ocean probes partly cover it.
- N3 Acceptance #22 at commit also counts the new tests' SQL `$1` placeholders; none is money.
