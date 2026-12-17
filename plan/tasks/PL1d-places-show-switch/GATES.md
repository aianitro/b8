# PL1d-places-show-switch — gate log

## Tier — Tweak lane (BUILD.md A12), stated to the owner 2026-12-16
Owner: "places: filter map by a person". The filter already existed (PL1a: tap a member chip sets
`?who=<id>`); the owner chose an explicit control over the hidden chip tap. UI-only: `PlacesTabs.tsx`
(new `PlacesWhoSwitch`), `app/places/page.tsx` (renders it beside World/US), `PlacesMembers.tsx`
(helper line). Writes the same `who` param; no route, loader, store, contract or migration change.

## Change
"Show: Everyone | <member> …" segmented control beside the World/US switch; each member option
carries their pin colour as a dot; the current one is `aria-current="page"` and keeps map and bucket.
Desktop: one row with World/US. Phone: wraps to its own line and scrolls sideways inside itself, the
page does not. The chips still focus a member on tap; their helper line now only mentions the dot.

## Checks 2026-12-16
tsc exit 0 · eslint (changed files) exit 0 · full unit suite 160 files / 1779 tests (new PL1d-1 in
placesFillUi.test.ts) · `npm run build` exit 0 · scratch harness (scratchpad probe.mjs, own DB
b8_pl1d_throwaway, dropped after): 14/14 OK desktop + phone (links all+3 members, Everyone current,
no sideways scroll at 1440 and 390, member click → `who`, chip focused, World→US keeps `who`,
Everyone clears it) · screenshots viewed (sips -Z 900). Phone: a third long name is cut off at the
edge until scrolled. `/code-review low`: no findings.
