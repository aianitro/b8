# REVIEW-1 — P8-42g-loyalty-alerts
**Verdict:** ACCEPT_WITH_NITS
**Reviewer:** adversarial-reviewer (2026-12-03, read-only)

30 hypotheses; 28 refuted, one confirmed as a nit, H22 inconclusive (never run). Thresholds crossed with `<=`, so
skipped days and late first sightings announce both; due date in the notice key re-arms moved findings; A0 retention
keeps live notices (uncapped `live`); session advisory lock plus ON CONFLICT stop double runs; notices recorded only
for a recipient whose ping reached a device; revoked users never pinged, no fallback; one ping per recipient per run;
no push body; certificate_missing only via the 42b fee watch over `visibleTransactions(null)`, same for every viewer;
dashboard card server-rendered with name and phrase only; route reads programs and writes rules only; windows in SQL
from `CURRENT_DATE`; digest untouched (I5 deep-equal); route auth, strictness, 404s; logs fixed.

## Findings
- N1 `apps/web/lib/loyaltyAlerts.ts:70` — the uncapped step read (deviation 1) is correct but ungated by any test. → A1.1.
- N2 `apps/web/lib/loyaltyAlertStore.ts:108` — a unit-only change counts as activity, beyond D2. → A1.2.
- N3 `apps/web/app/dashboard/page.tsx:212`, `:241` — the dashboard now fails whole if the loyalty loader throws
  (existing pattern for other loaders). Open.
- H22 never run (inconclusive).
