# REVIEW-1 — P8-42e2c-loyalty-charge-match
**Verdict:** BLOCK (B1), plus nits N1–N6
**Reviewer:** adversarial-reviewer (2026-12-02, read-only)

26 hypotheses: gift safety held everywhere (ledger only via `visibleTransactions(null)`; held rows never offered,
linked, confirmed or revealed; viewer-independent answers; one refusal body; no ledger text in payloads or logs).
Matching rule, window, text rule, confident tier, pass idempotence and no re-link after unlink/reject, scheduler
order, locking and 23505 handling all refuted as defects.

## [BLOCK] B1 — `apps/web/lib/loyaltyChargeStore.ts:179`, `:292`
A confirmed link whose ledger row a later sync rewrites to zero or negative: `shown` false → no entry, no offers, no
Unlink control, and `unlink` refused (no `before`); the pass skips linked stays. The stay is stuck for good. Against
D7 and D5. → amendment A2.

## Nits
- N1 `scripts/gifts-surface-check.mjs:1437` — H20's held-row check passes without the gift filter (text signal
  already rejects it). → fixed under A2.
- N2 `loyaltyChargeStore.ts:206-216` — a stay holding a hidden link loses all offers (stricter than D9; declared).
- N3 `loyaltyCharges.test.ts:574-577` — M10 stay-key check is a raw INSERT: a schema guard, not behaviour.
- N4 `components/LoyaltyChargesSection.tsx:66,79` — Unlink / "Not this one" are permanent after one tap, no confirm.
- N5 `loyaltyChargeMatch.ts:66` — the failure log carries no SQLSTATE.
- N6 `loyaltyChargeMatch.ts:38-39` — stays and candidates read in two snapshots; a stay flipped to award between
  them can be auto-linked once (dissolved next pass).

## Inconclusive
- I1 (B1 repro) and I2 (N1 repro) — superseded by A2's tests and fixes; re-checked at the next G2/G3.
