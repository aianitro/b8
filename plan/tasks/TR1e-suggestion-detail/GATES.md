# TR1e-suggestion-detail — gate log

## Tier — Tweak lane (BUILD.md A12), stated to the owner 2026-12-15
Owner: "ability to open transaction details from suggested charges list (to view details)". UI-only:
`components/TripSuggestions.tsx` (merchant wrapped in the existing `TransactionDetailButton`) and
`components/TransactionDetailSheet.tsx` (optional `onClosed` prop on the button, additive). No route,
loader, store or contract change; the sheet reads through the existing transaction route.

## Change
On /trips/[id], the merchant of each Suggested and Dismissed row is a button that opens the detail
sheet (category read-only: no category list passed). The sheet's Trip picker can link the row, so the
page calls `router.refresh()` when the sheet closes. Other users of the button are unchanged.

## Checks 2026-12-15
tsc exit 0 · eslint exit 0 · trip UI tests 16/16 · full unit suite 153 files / 1691 tests · `npm run
build` exit 0 · scratch harness (TR1b harness + a sheet step, scratchpad tr1e-harness.mjs): TRIPS-SHEET
OK desktop + phone (merchant opens the sheet, Trip picker present, no sideways scroll with the sheet open,
Close keeps the row; first run's check misread the CSS-uppercased label, check fixed, not the code) ·
screenshot viewed (sips -Z 900).
`/code-review low`: no findings.
