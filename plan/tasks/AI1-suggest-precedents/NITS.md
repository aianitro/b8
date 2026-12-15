# AI1-suggest-precedents — open nits (from REVIEW-1, accepted at G3 2026-12-15)

- **N1 — FIXED 2026-12-15 (tweak lane, owner's call).** Corrections de-duplicate by proposal, not by subject: a row whose Transfer proposal lapsed
  weekly for three weeks before being filed fills all three correction slots with the same fact.
  This is the owner's own pattern. Follow-up: de-duplicate by subject id.
- **N2** The corrections read's `hidden = FALSE` and tracked-account filters have no test (the code has
  them). Follow-up: seed a hidden and an untracked correction subject in AI1-I5.
- **N3** 90-day window: SQL calendar days in the session TZ vs JS fixed 24h days; ≤1 hour at a DST
  boundary. Negligible if prod DB sessions run UTC.
- **N4** Known trade from the G2 guidance bullet: a recurring amount that changes (rent rises at
  renewal) now gets null instead of the old category. Candidate eval case.
- **N5** Zero-amount rows never qualify as precedents (no direction). Benign, disclosed.
