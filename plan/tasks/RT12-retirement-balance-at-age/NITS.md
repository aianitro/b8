# RT12 — open nits (G3 2026-12-31)
- N1 (low) retirementUi.test.ts RT12-U5/U10 compare `formatCents` whole-dollar strings, so "card = chart point to the cent" is asserted only to the dollar (code reads the same array, so no live defect).
- N2 (low) RT12-U9 omits B2 from its chart-unchanged set; the two-pool fixture stands in.
- N3 (low) start 0 with a balance age before the retirement age shows `$0` + month, not "Ran out" — allowed by the spec's branch order (a real zero reading).
