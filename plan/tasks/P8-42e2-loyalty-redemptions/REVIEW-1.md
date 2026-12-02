# REVIEW-1 — P8-42e2-loyalty-redemptions
**Verdict:** ACCEPT_WITH_NITS
**Reviewer:** adversarial-reviewer (2026-12-01, read-only)

35 hypotheses: 31 refuted, 3 confirmed as nits (H8, H9 → N2; H16 → N1), 1 inconclusive (H29 → I-1), plus I-2 on the
socket guard (H33). No BLOCK; no scope violation.

## Falsification log (summary)
- D3 triggers and backfill: CHECK shapes match the source columns (H1); only `award IS TRUE` fires (H2); one row per
  flight code via UNIQUE + ON CONFLICT, list uses EXISTS and a LIMIT 1 LATERAL (H3); mixed legs listed (H4); ids,
  price and link survive cancel/re-book and flag flips (H5); no app path deletes stays or legs (H6); backfill has no
  gap (H7); two raw-SQL-only residuals (H8 concurrent last-leg delete vs new award leg; H9 TRUNCATE instruments
  CASCADE) → N2; the down drops only its own objects (H10).
- Listing: LIMIT 101 / slice 100 / `hasMore` (H11); order and flight dating by earliest booked leg (H12).
- Price: text-only path, CHECK refuses not rounds, canonical regex, no zero (H13); number refused (H14); mail fills
  only an empty price on attributed applied booked mail (H15); flight cash-stated mail can fill via another award leg
  (H16) → N1.
- Screenshot: no write before confirm, refusals before the reader (H17); confirm strict, no re-read (H18).
- Instruments: never auto-linked (H19); one eligibility SQL for page and route (H20); concurrent link → one wins,
  400 for the other (H21); unlink/relink scoped, no-op keeps `used_on` (H22); cancel keeps link (H23); price+link
  atomic (H24).
- Elite: hotel-only under lock, lapses by year, null nights shows a dash (H25); same counted rule as 42e1 (H26).
- UI: no percent, total or locale formatting (H27); no client file reaches the DB (H28).
- Paid reads: schemas +2 closed keys; never-report lists → I-1 (H29); balance and 42d readers unchanged (H30).
- Privacy: no price, code or description in logs or error bodies (H31). No ledger read (H32).
- Tests: socket guard on the default export (H33, I-2, N3); deterministic, mutation-backed (H34); A2–A5 pins exact (H35).

## Findings
N1–N4 in NITS.md.

## Inconclusive — converted by the orchestrator (see GATES.md G3)
- I-1 prompt diff; I-2 SDK honours the injected `fetch`.
