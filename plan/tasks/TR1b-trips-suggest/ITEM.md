# TR1b — Trips: suggest unassigned Travel charges near a trip's dates

**Origin:** owner, 2026-12-15 (TR1 answer 2A, second half). Builds on TR1a `593e64e`. Outside ROADMAP §5.

**Tier: Full** (BUILD.md A8). New table + migration (dismissals), additive contract change (suggestion
payload), new routes, a gift-sensitive read surface. G1 and G3 blocking.

## Owner decisions (2026-12-15)
- **E1 Window:** a charge is "near" a trip when its date falls from 12 months before the trip's
  `periodStart` through 7 days after its `periodEnd` (period per TR1a S2). The spec fixes the exact
  arithmetic (month subtraction at month ends, leap days) as pure text/integer logic with `today`
  injected where relevant.
- **E2 Dismiss:** "Not this trip" on a suggestion stores a dismissal for (trip, transaction); that
  charge is no longer suggested for THAT trip, but can still be suggested for other trips and still
  appears in the full candidates list and can be added by hand. Assigning a dismissed charge to the
  trip by hand is allowed. Dismissals go with their trip on trip delete and with the transaction on
  transaction delete; the spec states whether a dismissal can be undone and how.

## Required behaviour
1. On `/trips/[id]`, a **Suggested** section above the full "Add charges" list: Travel-category
   charges that are visible and eligible (TR1a S10), on no trip, inside the E1 window, and not
   dismissed for this trip. Each with Add (onto a chosen line or unplaced, as the existing add) and
   Not this trip. Empty state in words. The spec fixes ordering (e.g. by date) and a cap.
2. The full candidates list (TR1a) is unchanged in content and order; TR1a's negative control #24
   ("candidates are not date-ranked") still holds for that list.
3. A charge inside the windows of two trips is suggested for both until it is placed on one.
4. Optional per the spec: a count of suggestions on the `/trips` list rows (spec decides; if added,
   it must be computed in one query, no N+1, and gift-masked rows never counted).

## Constraints
- Gift rows: all reads through `visibleTransactions(viewer)`, masked rows never suggested, counted or
  dismissable; a masked id on dismiss answers the same 404 as an unknown id. New routes registered in
  the gift-surface registry, HTTP script (new step H27) and X1/C1 probes as TR1a did.
- No write to `transactions` or the budget; no auto-assignment.
- Auth as TR1a (read-scope token 403 on writes, both users peers, household-wide dismissals).
- `text-base sm:text-sm` on any new field; no sideways scroll at 390 px.
- No money figures in tracked files; fabricated `ZQ1B` data.
- Non-goals: merchant/amount matching, AI suggestions, loyalty stays/flights into trips, fixing TR1a
  nits N1–N9 (except where the spec must touch the same code and says so).
