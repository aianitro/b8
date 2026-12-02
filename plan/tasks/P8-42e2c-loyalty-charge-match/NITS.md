# NITS — P8-42e2c-loyalty-charge-match

From REVIEW-1 (G3 BLOCK, closed by A2) and REVIEW-2 (G3 ACCEPT_WITH_NITS, 2026-12-02).

- **B1 — FIXED (A2, cycle 1).** A confirmed link whose row turned non-positive stranded the stay.
- **N1 — FIXED (A2, cycle 1).** H20's held-row check passed without the gift filter; the stay is now `Gift`.
- **N2** `apps/web/lib/loyaltyChargeStore.ts:206-216` — a stay holding a hidden (gift-held) link gets no offers at
  all, stricter than D9's "no offers drawn from the held row". Declared in EVIDENCE; amend D9 or relax later.
- **N3** `apps/web/app/api/v1/loyalty/loyaltyCharges.test.ts:574-577` — the M10 stay-key check is a raw INSERT
  proving the UNIQUE constraint (the stay lock makes it unreachable from the route): a schema guard, not behaviour.
- **N4** `apps/web/components/LoyaltyChargesSection.tsx:66`, `:79` — "Unlink" and "Not this one" write a permanent
  rejection on one tap with no confirm step and no un-reject (owner's decision for now). Follow-up: confirm step or
  restore control.
- **N5** `apps/web/lib/loyaltyChargeMatch.ts:66` — the pass's failure log carries no SQLSTATE; logging `err.code`
  would diagnose a missing migration without disclosing data.
- **N6** `apps/web/lib/loyaltyChargeMatch.ts:38-39` — stays and candidates read in two snapshots; a stay flipped to
  award between them can be auto-linked once (dissolved by the next pass).
- **N7** `apps/web/lib/loyaltyChargeStore.ts:407` — step 0 (`endNonPositiveLinks`) takes no stay lock; safe because
  the link row lock serialises DELETEs. Add a comment.

Process notes (not code): the unit suite failed twice inside the implementer's long batches (unrelated files timing
out at ~190s under load ≈ 9) and passed on quiet reruns; the orchestrator's quiet run passed first time.
H20 is syntax-checked, not run; to confirm N1 by execution, drop `NOT t.gift_masked AND ` from
`loyaltyChargeStore.ts:87`, run the surface script, expect `H20 FAIL …`, then restore.
