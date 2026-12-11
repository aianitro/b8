# REVIEW-1 — P8-42i14-travel-delete-membership
**Verdict:** ACCEPT_WITH_NITS (adversarial-reviewer, 16 hypotheses, 15 refuted, #16 confirmed as route-unreachable nit)

Refuted (file:line evidence in the reviewer's log): every FK to memberships/observations/instruments is deleted, cascaded
or refused (`loyaltyStore.ts:792-811`); each CONTRACT.md reference checked on the right columns incl. inbox reads by
`observation_id` and redemptions by `instrument_id`; one transaction, `FOR UPDATE` before the checks, 23503 → 409;
rollback on mid-transaction failure (I4); write scope enforced like PATCH; same-site cookie and preflight as PATCH;
ids validated, every statement keyed on the membership; person/program/card untouched; Cancel/Escape/backdrop/double
click send no or one DELETE; 409 text carries no identifiers; dialog closed by default with Cancel focused; test pins only
gained exact values; integration tests snapshot whole tables before/after each refusal and assert others untouched; log
line carries a count only; certificate count includes used ones.

## Nits
- **N1** `loyaltyStore.ts:825-831` — the redemption `instrument_id` refusal is not race-safe (SET NULL FK, not under the
  membership lock); reachable only by raw SQL today. Fix: lock the membership's instruments `FOR UPDATE` before the checks.
- **N2** `LoyaltyDeleteMembership.tsx:51-52` — a lost 204 then a retry answers 404 and the dialog shows "No such record."
  with the deleted row still on screen. Fix: treat 404 on delete as success (close, refresh).
- **N3** `gifts-surface-check.mjs:1781-1799` — H23 deletes as the owner only; the second person's DELETE is not exercised.
- **N4** `LoyaltyDeleteMembership.tsx:59` — "All its balance readings" instead of an exact count (needs a payload field).

## Inconclusive
Optional live demonstration of N1 on the throwaway DB (reviewer gave the steps); moot if A1 fixes N1.
