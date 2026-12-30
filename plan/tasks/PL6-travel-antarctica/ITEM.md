# PL6 — Antarctica on the travel map

**Origin:** owner, 2026-12-30: "travel: where is Antarctida?". Antarctica is left out on purpose today: the World map
generator drops it from both the drawn land and the frame (`apps/web/scripts/buildPlacesMap.mjs`, header line ~57 and
the `!== 'Antarctica'` filters ~438/~499), and the catalog header lists AQ as not included
(`packages/contracts/placesCatalog.ts:9`). It cannot be ticked, planned, shaded or tipped. Outside ROADMAP §5.

**Tier: Full** (BUILD.md A8): places catalog in `packages/contracts`, likely a DB check/migration on `trip_places`
territory codes, World map geometry and frame change. Stated to the owner 2026-12-30.

**Owner answers (2026-12-30):**
- D1 Draw the FULL OUTLINE of Antarctica on the World map (option 2 of 3: not pin-only, not left out), accepting that
  the World map grows taller (roughly a fifth) and that pin positions / map hashes move.
- D2 Antarctica counts WITH THE TERRITORIES (PL5's `territory` kind): the chip reads "n of 47 territories"; the
  Countries count stays the 195 sovereign states.

## Required behaviour
1. **Catalog:** AQ "Antarctica" added to the territory catalog (`packages/contracts/placesTerritories.ts`) with a
   verified representative point (spec picks it and its source, e.g. Natural Earth label point). It has no sovereign
   country: the spec decides how the catalog's sovereign field expresses that (nullable, or a sentinel) and checks
   every consumer of that field. Catalog header (placesCatalog.ts:9) updated so it no longer says AQ is excluded.
2. **Storage:** whatever PL5 enforces for territory codes in the DB (CHECK/trigger/lookup) admits AQ; forward
   migration only (committed migrations are immutable). No existing row changes meaning.
3. **Map (World):** Antarctica drawn as its own keyed outline (`data-outline="AQ"`) from the same Natural Earth
   source/resolution rules as other outlines, shaded by the member ramp / focused member colour like any territory,
   with outline tooltip incl. "Plan a trip" (PL1n/o/q) and pin behaviour per PL5/PL1j. The frame/viewBox now
   includes Antarctica; the spec states exactly how the frame is refitted (width and horizontal placement of all
   other land should stay put if cheap; height grows) and every hash/test that legitimately re-pins. Projection
   artefacts at the pole (a ring wrapping the antimeridian / pole line) must render as a clean shape, no stray
   horizontal band across the map. Zoom/pan (PL1c/PL3), city layer, pins, labels keep working; US map unchanged.
4. **Form/lists:** Antarctica pickable in the Territory mode of the travel item form, with its emoji flag (PL1k) in
   lists and chips. Fields `text-base sm:text-sm`.
5. **Cities:** spec states whether any bundled city falls under AQ (likely none) and whether city mode accepts AQ as
   a parent; geocoder parent check must not break on it.
6. **Counts:** Territories count denominator becomes 47 everywhere it is shown or tested.
7. Phone: no sideways scroll at 390 px; geometry stays server-only; page HTML size growth stated. No figures in
   tracked files.

## Out of scope
Fare watch destinations, the chat agent tool, other uninhabited territories (Fr. S. Antarctic Lands, Heard &
McDonald, S. Georgia, Br. Indian Ocean Ter. stay excluded), Antarctic claims or research stations as places.
