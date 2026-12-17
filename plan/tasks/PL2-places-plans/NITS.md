# PL2-places-plans — open nits

- **N1 (G3).** Possible deadlock (40P01 → 500) when a household member is deleted at the same moment as a PUT, DELETE or mark-visited on a plan that member belongs to: the cascade row-locks the membership row, and the deferred trigger's `FOR UPDATE` on the plan meets the route's lock. No corruption, retryable, and nothing in the app deletes members today. Fix later: map 40P01/40001 to a retry in `writing()` (`apps/web/lib/placePlansStore.ts`). Repro: REVIEW-1.md "Inconclusive".
- **N3 (G3).** PUT checks the date before existence: an absent id with a past date answers 400, not 404. Conforms (the spec does not order them); recorded precedence.
- **N4 (G2).** Unused `pad2` in frozen `packages/contracts/placePlans.ts` (one lint warning).
- **N5 (G2).** With the deferred trigger, a TRUNCATE in the same transaction as a member-row delete fails ("pending trigger events"). Only a harness did that.
- G2 note: Chrome ignores emulated `display-mode: standalone`; the harness injects the standalone CSS (screenshots.mjs fallback).
