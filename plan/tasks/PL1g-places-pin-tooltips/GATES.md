# PL1g-places-pin-tooltips — gate log

## Tier — Tweak lane (BUILD.md A12), stated to the owner 2026-12-24
Owner: "places: add tooltips over pins". UI-only; no route, loader, store, contract or migration change.

## Change
Hovering a pin (mouse) or tapping it (touch, nearest pin within 24 px) shows a card: the place, then one
line per pin drawn there with the member's colour, name and "Visited <year>" or "Planned <date> (<typed
name>)". `lib/places/pinTips.ts` builds the text on the server; `PlacesMapZoom` shows it. Pan, zoom,
Escape, leaving the map or tapping elsewhere hides it. Pin markup unchanged (PL2-UI2's hashes hold).

## Checks 2026-12-24
tsc exit 0 (root, web) · eslint (changed files) exit 0 · places unit tests 8 files / 57 tests ·
`npm run build` exit 0 · headless Chrome on the production build with its own scratch DB (dropped after):
hover at 1440, tap at 390 in browser and installed-app modes, both also zoomed about France; hide on
Escape, leave, drag, zoom, tap elsewhere; tip inside the map's width; no sideways scroll at 390.
Not tried on a real phone. `/code-review low`: no findings.
Known: at 1x, neighbouring pins overlap, so a covered pin (Switzerland under France) needs a zoom first.
