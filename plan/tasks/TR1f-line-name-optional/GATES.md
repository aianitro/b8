# TR1f-line-name-optional — gate log

## Tier — Tweak lane (BUILD.md A12), stated to the owner 2026-12-15
Owner: "make name for air/car rental/hotel optional … it could be only one car rental". Owner chose
"kind as name" over a nullable label (which would need a contract + migration, Full tier). UI-only:
`components/TripLines.tsx`. No route, store, contract or migration change; the label stays required
in the contract and the database.

## Change
The planned-item name field is optional (placeholder "Name (optional)", not required). A blank name is
sent as the kind's word (`KIND_LABEL`, e.g. "Car rental"). A line whose label equals its kind's word is
shown once (no "Car rental · " prefix in the sub-line), and its edit form opens with the name blank, so a
later kind change renames it. A typed name is kept as typed. Known edge: a typed name that happens to
equal the kind's word behaves the same way (intended).

## Checks 2026-12-15
tsc exit 0 · eslint exit 0 · full unit suite 153 files / 1691 tests · `npm run build` exit 0 · scratch
harness (scratchpad tr1f-harness.mjs): TRIPS-LINENAME OK desktop + phone (blank name stored as
`car_rental|Car rental`, row "Car rental" / "0 charges · Edit Remove", edit opens blank, kind → hotel
stores `hotel|Hotel`). First two runs failed on the harness's own row selector (matched the `unplaced`
and `total` rows); selector fixed, not the code · screenshot viewed (sips -Z 900).
`/code-review low`: no findings.
