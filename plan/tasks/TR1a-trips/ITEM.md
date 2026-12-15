# TR1 — Trips: plan a trip as a folder of estimates, then fill it with real charges

**Origin:** owner, 2026-12-15. "A Trips page with Upcoming and Past tabs, used in planning and in
transactions when the Travel category is selected. A list of folders: the parent describes the
destination, dates (year/month allowed, not exact) and budget; the children are the transactions for
car rental, tickets, hotels etc. It will help compile the travel budget for 2027." Outside ROADMAP §5.

**Split (orchestrator):** TR1a (this task) = trips, planned items, assignment from the transaction
sheet and from the trip, estimate vs actual, the yearly roll-up. TR1b (queued) = suggesting unassigned
Travel charges near a trip's dates for one-tap confirm (owner answer 2A, second half).

**Tier: Full** (BUILD.md A8). New tables + migration, new contracts, new write routes on a
transaction's link to a trip, money arithmetic (estimate/actual/roll-up). G1 and G3 blocking.

## Owner decisions (2026-12-15, answers 1A/2A/3A after a clarification round)
- **D1 Placement:** a new `/trips` page with its own sidebar entry, tabs **Upcoming** and **Past**.
  `/travel` (loyalty, including its own "Trips" tab of stays/flights) is untouched.
- **D2 Budget link (1A):** trip estimates roll up per year and are shown next to the Travel
  category's budget with the difference ("planned X of the Travel budget, Y not yet planned").
  Trips never write the category budget. NOTE [CODE]: `budget_categories.annual_budget` is one figure
  per category, not per year; the spec states exactly what the roll-up compares against.
- **D3 Assigning (2A):** a Trip picker in the transaction detail sheet when the row's category is
  Travel; also assign from the trip's own view. Suggestions by date are TR1b, not here.
- **D4 Planned items (3A):** a trip holds estimated lines by kind (flight, hotel, car rental,
  tickets, other), each with a label and an estimate, before anything is charged. A real charge
  assigned to the trip can be placed on one of its lines; each line shows estimate vs actual. The
  trip's budget is the sum of its line estimates (no separate typed budget).

## Required behaviour
1. **Trip (parent):** destination/name; start and end with a precision of exact day, month, or year
   only (e.g. "April 2027", "2027"); optional note. Upcoming vs Past is decided from the end of the
   trip's period against today (a month-precision trip ends at month end, a year-precision one at
   year end); the spec fixes the rule and the ordering of each tab.
2. **Lines (children, planned):** add/edit/remove; kind, label, estimate. A line with charges on it
   shows its actual.
3. **Charges (children, real):** a transaction belongs to at most one trip and, within it, to at most
   one line or to none ("unplaced"). Assign, move, remove from the sheet picker and from the trip.
   The picker shows when the row's category is Travel, and also when the row is already on a trip
   (so a link is never invisible). A link survives a category change. The spec states this.
4. **Totals:** per line and per trip: estimate, actual, difference. Actual is net of refunds, same
   sign convention as `/budget`'s `ytd_spent` (money leaving counts, money returning reduces it).
5. **Roll-up (D2):** on /trips, for a chosen year (default: next calendar year), the sum of estimates
   for trips in that year beside the Travel category's budget, and the gap. A trip whose period spans
   two years: the spec decides which year it counts in.
6. A row can be deleted only if the spec says what happens to its links (lines go with it; charge
   links are released, the transactions themselves are never deleted).

## Constraints the spec must make testable
- **Gift rows:** charges are read through `visibleTransactions(...)` / `NOT gift_masked` as elsewhere;
  a gift-masked row is never listed, totalled or assignable. New page → gift surface check (registry
  AND the HTTP script's PAGES table; new routes in ROUTES, X1 probe if text-bearing).
- Household scope: trips are household-wide like the budget (UNCONFIRMED with the owner; the spec
  states it).
- API under `/api/v1/...`, zod contracts in `packages/contracts` (additive). Contract lease opened
  BEFORE dispatching contract-guardian.
- Every new form field `text-base sm:text-sm` (16px on touch). Phone layout: no sideways scroll at
  390 px. UI from the `uiux-promax` skill.
- No money figures in tracked files; fabricated data in tests.
- Non-goals: TR1b suggestions; loyalty stays/flights/redemptions linked into trips; changing the
  Budget page; per-year category budgets; agent chat tool for trips.
