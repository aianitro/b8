# PL1f-places-drop-show-switch — gate log

## Tier — Tweak lane (BUILD.md A12), stated to the owner 2026-12-24
Owner: "places: remove duplicate filter (above map)". UI-only removal of PL1d's `PlacesWhoSwitch`;
no route, loader, store, contract or migration change.

## Change
The "Show: Everyone | member" switch beside World/US is gone; the member chips under the map stay
the one person filter (same `who` param). Their helper line again says "Tap a name to show only their
places". PL1d-1 test removed with the component.

## Checks 2026-12-24
tsc exit 0 · eslint (changed files) exit 0 · places unit tests 6 files / 46 tests · `npm run build`
exit 0 · scratch harness (scratchpad probe.mjs, own DB b8_probe_ux with three fabricated members,
dropped after): no `data-who-link` on /places, World/US present, 3 chips, no sideways scroll at 1440
and 390 · desktop screenshot viewed (sips -Z 900).
`/code-review low`: no findings.
