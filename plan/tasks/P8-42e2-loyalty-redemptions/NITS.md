# NITS — P8-42e2-loyalty-redemptions

From REVIEW-1 (G3 ACCEPT_WITH_NITS, 2026-12-01).

- **N1 — FIXED at G3 (orchestrator), untested.** `apps/web/lib/loyaltyFlightRead.ts:422`: a `flight_booked` mail with
  `award: false` that inserts a new leg could fill the booking's empty price through another award leg of the same
  code, against D11 ("a mail with award false or null … writes no price"). Guard now `b.award === true`; the same
  guard added defensively at `apps/web/lib/loyaltyBookingRead.ts:414`. Follow-up: an integration case pinning it
  (seed leg A award true, run a cash-stated mail adding leg B with a printed price, expect `cash_price_source` NULL).
- **N2** `migrations/1793400000000_loyalty_redemptions.sql` (cleanup functions) and CONTRACT.md "Stated residual" —
  two raw-SQL-only residuals not documented: (a) a raw DELETE of a code's last leg concurrent with a raw INSERT of a
  new award leg of that code can leave an award booking with no row (unlisted); (b) `TRUNCATE loyalty_instruments
  CASCADE` without memberships empties `loyalty_redemptions` while stays and segments remain. Neither is an app path;
  re-running the backfill restores both. Document beside the `session_replication_role` residual.
- **N3** `apps/web/lib/loyaltyRedemptionReader.test.ts:20-32`, `apps/web/app/api/v1/loyalty/loyaltyRedemptions.test.ts:68-78`
  — the throwing-`fetch` guard wraps only the SDK's default export; a future `import { Anthropic }` in the reader
  would build an unguarded client. Comment at the reader test :170-171 ("refused on this machine") is inaccurate.
- **N4** `apps/web/lib/loyaltyReader.ts:404` — the hotel never-report sentence was edited, not only the last
  sentence. I-1 shows it dropped only price-related items ("a price", "a rate") and added "a tax, a fee, an amount
  charged"; every other HEAD item kept. Acceptable; recorded because D11's letter names only the last sentence.

Carried: `apps/web/app/api/v1/budget/yearEndMoves.test.ts` fails on the 1st of a month (see P8-42e1c NITS).
Implementer disclosure (G2): one early M17a run may have reached the default model host with a fabricated key canary
and fabricated image bytes only; guarded since (I-2).
