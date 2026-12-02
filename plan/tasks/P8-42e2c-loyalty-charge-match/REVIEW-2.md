# REVIEW-2 — P8-42e2c-loyalty-charge-match (cycle 1)
**Verdict:** ACCEPT_WITH_NITS
**Reviewer:** adversarial-reviewer (2026-12-02, read-only)

B1 closed: `endNonPositiveLinks` (loyaltyChargeStore.ts:407-413) ends any visible non-gift link with amount <= 0, no
rejection; unlink refuses only no-link or a gift-held link. No new gift leak: held-link and no-link refusals take the
same reads and return the same body, write nothing; step 0 never touches a gift-held row (`gift_masked` decides,
amount is `keep` in the mask). No double count (step 0 deletes before the auto-dissolve reads); no new race (the link
row lock serialises concurrent DELETEs; confirm only links positive offered rows); idempotent. M17, M18, M19 caught by
I2/I4. N1 fixed: H20 now relies on the gift filter alone.

## Findings
No BLOCK. N2–N6 carried, none worse. New N7: step 0 takes no stay lock — safe today, worth a comment.
