# PL2a-places-free-plans — open nits (from REVIEW-1, 2026-12-24)

- N1 PlacePlanForm.tsx:89-90 — submit enabled for a name that normalises to null but is not blank (zero-width only); route answers 400. Use `normalizePlanName(name) === null`.
- N2 migration :101 — non-ASCII case folding follows DB `LC_CTYPE`. Local and production are `en_US.UTF-8` (checked 2026-12-24), so no live divergence; would matter on a `C`-ctype DB.
- N3 placePlansFreeUi.test.ts:120-121 — UI4 asserts exact source strings; brittle.
- N4 placePlansStore.ts:55-57 — broken sentence in the header comment.
- N5 placePlansStore.ts:185-190 — rows not re-validated through `PlanSchema` on read; hand-written NBSP/Cf rows served as-is.
