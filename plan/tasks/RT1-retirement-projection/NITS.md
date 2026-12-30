# RT1-retirement-projection — nits (G3 ACCEPT_WITH_NITS, 2026-12-30)

- N1 FIXED in-cycle: "both ages reached" notice said "only today's value is shown" when today's value is "—";
  now gated on a start value (`retirementView.ts`).
- N2 open: `linkedReadings` (retirementStore.ts) ignores its `accountIds` argument in SQL and reads the stored link
  set; same result for every current caller.
- N3 open: reading date `(valued_at::date)::text` follows the DB session time zone; display-only, not rendered.
- N4 open: projection result has an extra `invalid-today` reason mapped to the birth-month sentence; unreachable
  (today comes from CURRENT_DATE::text).
- H-RT1-a (inconclusive, unexecuted): chart with a degenerate x domain `[x,x]` (both ages passed) not screenshotted;
  d3's linear scale maps an equal domain to the range midpoint, so no NaN expected.
