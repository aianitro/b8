# P8-42e2c — Nights & miles: a stay matched to its ledger charge

**Origin:** `plan/LOYALTY-ROADMAP.md` §6 42e ("a stay matched to its ledger charge"), §7 guardrails; ROADMAP.md §5
Phase 8 step 42e; split out of P8-42e2 by the owner on 2026-12-01 (piece C of that task's draft spec). The owner asked
for it on 2026-12-01, after P8-42e2 (`16e7353`). Five-agent pipeline.

## The request

1. **Match a hotel stay to the ledger charge that paid for it.** A booked hotel stay (42e1) is linked to one ledger
   transaction when the match is confident; otherwise it is left unmatched or offered for one-tap confirmation, never
   guessed. The spec decides the rule (merchant text against the property or program, a date window around check-out,
   the membership's linked card from 42b, sign and amount sanity), what "confident" means, how a match is confirmed,
   rejected and undone, and what happens when a stay is cancelled or its dates change after a match.
2. **Award stays.** A stay that is a redemption (42e2) may have no cash charge, or only a tax/fee charge; the spec
   decides whether those are matched at all.
3. **Shown on /travel.** A matched stay shows that it is matched. The spec decides what, if anything, of the ledger
   row is shown on `/travel` (merchant, date, amount), given gift handling.
4. **Flights.** The spec decides whether flight bookings are matched in this task or later, and says so.

## Constraints

- **First ledger read in the loyalty booking code: gift-sensitive.** Every ledger read goes through the existing
  visibility rules (`visibleTransactions`, `giftReadPath`, the gift mask); no new path around them. The spec decides
  `/travel`'s gift class and whether it changes, and every new route is registered in `giftSurfaceRegistry.ts` and
  covered by the surface script. No ledger row is written or changed; the link lives on the loyalty side.
- **Public repo (AGENTS.md).** No money-looking figure in code, comments, fixtures, tests, logs or commit messages;
  fabricated `ZQ42E` data only. Amounts in tests are built so they never read as real figures.
- 42e1, 42e1b, 42e1c and 42e2 behaviour is unchanged except where the spec names the change with an exact-diff check
  on any pinned test (including route-count and response-list pins, which 42e2 showed are easy to miss).
- Out of scope: transfers (42f); alerts and digest (42g); the agent tool (42h); the open nits of earlier tasks unless
  one blocks this work (42e2 N1 needs a pinning test — the spec may take it on if it touches the same file).
