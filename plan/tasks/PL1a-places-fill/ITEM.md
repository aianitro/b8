# PL1a — Colour visited regions on the Places map

**Origin:** owner, 2026-12-16: "need to come up with a good solution of coloring maps on Places page
where we've been". Orchestrator proposed (shade by how many went + focus on one member); owner
answered "yes" to the proposal as written. Follow-up to PL1 (`05b7780`). Outside ROADMAP §5.

**Tier: Light** (BUILD.md A8). Adds a `who` URL parameter to the /places page loader
(`apps/web/lib/places/params.ts`), so not the tweak lane. No contract, schema, migration, money or
outbound surface. Fill colours are Tailwind classes on the paths, NOT new hexes in
`packages/contracts/places.ts` (that would make it Full). Stated to the owner 2026-12-16.

## Required behaviour
1. **Everyone view (default, no `who` or an unknown `who`).** Each country (World) or state (US) with
   an outline that at least one member visited is filled from ONE neutral ramp that no member palette
   colour uses (slate family): lighter when fewer members went, darkest when every member went. With
   today's three members: 1 → light, 2 → mid, all 3 → dark. The spec settles the rule for other
   member counts (1 member; 4+ members) and keeps it deterministic. Unvisited land keeps
   `PLACE_MAP_LAND_FILL`. A small legend under the map names the steps (e.g. `1 · 2 · all 3`),
   shown only in this view and only when there is at least one visit.
2. **Focus view (`?who=<memberId>`).** That member's visited regions are filled with their palette
   colour (`PIN_PALETTE` hex for `member.pinColor`); every other region is land grey; only that
   member's pins are drawn (others' pins are not rendered). The aria-label says the view is focused on
   that member. A `who` that is not a current member's id falls back to Everyone (never errors).
3. **Pins unchanged** in Everyone view (all members, same layout, same seams). Parks stay square pins
   only (points, no fill). Countries without an outline (110m atlas) stay pin-only in both views.
4. **Chips.** Tapping a member chip toggles focus on that member (link to `?who=<id>`, keeping `map`
   and `bucket`; tapping the focused chip returns to Everyone). The focused chip is visibly marked and
   `aria-current`/`aria-pressed`. The colour picker moves off the whole chip onto the chip's swatch
   circle (the transparent native select sits over the swatch only), keeping a ≥44 px touch target
   below `sm` and `text-base sm:text-sm`. An option held by another member stays disabled.
5. **URLs keep each other.** The World/US switch and the bucket tabs keep `who`; `placesHref` carries
   it. A bad `who` never breaks the page.
6. **Legibility.** Every ramp step is distinguishable from the land fill and from its neighbouring step
   (spec sets a measurable floor, checked in a unit test with its own contrast function, as PL1-U6
   does). Pins (white ring) stay legible over the darkest step. Region strokes stay
   `PLACE_MAP_PAGE_BACKGROUND`.
7. Server component stays a server component; no geometry enters a client bundle (PL1-UI7 holds);
   no outbound request; no ledger table read. Phone: no sideways scroll at 390 px.

## Out of scope
Tooltips/popovers on regions; hiding pins where a region is filled (possible later tweak); park fills;
higher-resolution outlines for small countries; any change to visits, counts, routes or the palette.
