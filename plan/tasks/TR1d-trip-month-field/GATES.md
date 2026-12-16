# TR1d-trip-month-field — gate log

## Tier — Tweak lane (BUILD.md A12), stated to the owner 2026-12-15
Owner: "allow user to select just a month, not in form of from/to". UI-only, one component
(`components/TripForm.tsx`), no route/loader/store/contract change. Orchestrator edits directly.

## Change
Month precision: ONE "Month" field (month list + four-digit year), "+ Spans several months" reveals
From/To, "Just one month" removes the end. Year precision: ONE "Year" field, same toggle. Exact days:
From/To as before. Native `type="month"` dropped (desktop Safari/Firefox render a bare text box).
An edited trip whose end differs from its start opens with the end shown. Submit still sends end = start
when the end is blank (unchanged).

## Checks 2026-12-15
tsc exit 0 · eslint exit 0 · tripsUi + tripBudgetUi + tripSuggestUi 16/16 (first run failed T1A-UI3 and
T1C-UI5: a shared class constant hid `text-base sm:text-sm` from the literal scan; classes inlined) ·
`npm run build` exit 0 · scratch harness (TR1c harness + month steps, scratchpad tr1d-harness.mjs):
TRIPS-MONTH OK desktop + phone (one Year field; one Month field; spans toggle on/off; stored
`month 2027-04 2027-04`; fields >= 16px; no sideways scroll at 390) · screenshot viewed (sips -Z 900).
`/code-review low`: no findings (TripForm.tsx read; level skips verification).
