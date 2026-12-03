# NITS — P8-42g-loyalty-alerts

From REVIEW-1 (G3 ACCEPT_WITH_NITS) and REVIEW-2 (cycle 1, ACCEPT_WITH_NITS), 2026-12-03.

- **N1 — FIXED (A1, cycle 1).** The uncapped step read was ungated; I4 now seeds past the display cap.
- **N2 — FIXED (A1, cycle 1).** A unit-only change counted as activity; `changedOn` compares balance only.
- **N3** `apps/web/app/dashboard/page.tsx:212`, `:241` — the dashboard now fails whole if the loyalty loader or the
  fee-watch query throws (the same pattern its other loaders follow). Follow-up: isolate the card's load.
- **H22** `apps/web/scripts/gifts-surface-check.mjs` — syntax-checked only, never run against a live server.

Process notes: two first-attempt mutants in cycle 0 (M7a, M7c) and one in cycle 1 (M-A1b, two-reading version)
survived for stated reasons and were replaced; all runs kept in EVIDENCE. M21 (a migration mutation) was not run in
the implementer's role; the migration was read in full at G3.
