# NITS — P8-42f-loyalty-transfers

From REVIEW-1 (G3 ACCEPT_WITH_NITS, 2026-12-02).

- **N1** `apps/web/app/api/v1/loyalty/loyaltyResponses.ts:105-107` (carried helper) — a strict-body refusal builds
  its message from the first zod issue, so an unknown key the client sent is named back. Not an id, amount, name or
  date; every loyalty route already does this. Follow-up across all loyalty routes, not this task.
- **N2** `apps/web/lib/loyaltyTransferStore.ts:423-424` — the loser of a `pair` race on a credit-only transfer gets
  404 (its row was merged away), where I10 tests only the departure-side race (400). State is correct; D12 says
  "one success and one refusal".
- **N3** `apps/web/lib/domain/loyaltyTransfer.test.ts:129-133` — the large-amount cases kill int4 truncation; a plain
  `Number` product is exact at that size and is caught only by U2's source scan. Recorded in EVIDENCE.
- **N4** `apps/web/lib/loyaltyTransferRead.ts:421-422` — mail bytes purged between selection and read leave the read
  row in `retry` with a counted attempt and nothing recorded, until the retention purge. Harmless, silent.

Process notes: the implementer's first #3 run failed with its cause cut off by `tail -8`; its reruns and the
orchestrator's quiet run passed. H21 is syntax-checked, not run.
