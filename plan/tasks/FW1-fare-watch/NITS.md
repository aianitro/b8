# FW1-fare-watch — open nits

- **N2 (REVIEW-2)** R14/R15's "a refused PUT closes nothing" cannot fail: both refusals fire before the
  upsert and the stale close, so the rollback of a close that already ran is never exercised. Stronger
  case: make a query after `closeStaleDeals` throw inside the transaction and assert the deal is open.
- **R1-a (REVIEW-1, unraised)** a non-200 answer's body is never read in `serpApi.ts`; under Node this can
  hold the connection until GC.
- **R1-b (REVIEW-1 #13 residual)** a stale `watched=false` page (watch created on another device) opens
  a blank form whose PUT would replace that watch; destinations must be typed first, so not silent.
- **Owner checks after deploy**: click one "Open in Google Flights" link (built by the app, unverifiable
  offline); confirm the real SerpApi monthly allowance and set `FARE_WATCH_MONTHLY_CAP` if not 200.
