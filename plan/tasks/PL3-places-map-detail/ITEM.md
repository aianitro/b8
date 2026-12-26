# PL3 — A sharper, easier-to-zoom travel map with cities

**Origin:** owner, 2026-12-26: "places: even possible find another free source of map - current one
hard to zoom in. Also would be great to show cities when zoomed in enough". Orchestrator offered three
sources (better offline SVG / self-hosted vector tiles / hosted free tiles); owner chose **better
offline SVG**. So PL1 D2 STANDS: the browser makes no request to any map, tile or data host, and no
map library enters the bundle. Outside ROADMAP §5.

**Tier: Light** (BUILD.md A8). No contract, schema, migration, money or outbound surface. Generator,
bundled geometry, a new bundled cities dataset and the client zoom wrapper together exceed the tweak
lane's ~300 lines. Stated to the owner 2026-12-26.

## Today (read before specifying)
- `apps/web/scripts/buildPlacesMap.mjs` projects world-atlas 1:110m (+1:50m for 30 small countries)
  and us-atlas states-10m into committed SVG path text (`lib/places/mapWorld.ts`, `mapUs.ts`,
  viewBox 960 wide), rounded to a tenth of a unit. `--check` regenerates byte for byte.
- `components/PlacesMapZoom.tsx` scales the server-rendered layer with a CSS transform, `MAX_ZOOM` 8,
  zoom by +/− buttons, ctrl/⌘-wheel or trackpad pinch, double-click, touch pinch; a plain wheel
  scrolls the page. Pins and strokes counter-scale via `--map-z`. Geometry never enters a client
  bundle (PL1-UI7).
- The map lives on `/travel` (TV1b) with the World/US switch, `who` focus (PL1a/PL1j), teardrop /
  dot / fir-tree pins (PL1e/PL1h), tooltips with drill-down (PL1g/PL1i).

## Required behaviour
1. **Easier zoom.** Zooming must not need a modifier key on desktop: a plain wheel over the map zooms
   about the pointer (the spec decides how page scrolling stays possible, e.g. the wheel at 1× zooming
   out does nothing and so scrolls the page, or another rule; it must be stated and tested). Max zoom
   raised to at least 32×. Buttons, pinch, double-click, drag-pan keep working; phone at 1× still lets
   a vertical swipe scroll the page.
2. **Sharper outlines when zoomed.** World outlines from a finer Natural Earth scale than 1:110m
   (1:50m at least) so coasts and borders do not look like polygons at high zoom. Precision of the
   emitted paths must hold up at the max zoom. The spec sets a page-weight budget for the rendered
   map HTML (World and US) and a check for it. US states already 1:10m; the spec decides whether US
   needs anything.
3. **Cities when zoomed in.** A bundled, public-domain city set (Natural Earth populated places;
   record the exact file, version and retrieval date in `lib/places/SOURCES.md`) projected by the
   generator like the outlines, emitted as committed data, drawn as a small dot + label. Cities appear
   progressively by importance as zoom grows (e.g. capitals and the largest first, more at each
   zoom step); none at 1×. Labels keep a fixed screen size (counter-scaled like pins), do not cover
   pins, and stay legible in light and dark. US map: US cities only, in the Albers USA projection
   (Alaska/Hawaii insets included). The spec picks the count per tier and the zoom thresholds.
   Cities are decoration only: not clickable, not in tooltips, no data model, the map stays one image
   to assistive technology.
4. **Nothing else changes.** Pins, fills, focus view, tooltips, drill-down links, World/US switch,
   installed-app vs browser pin styles all behave as before. Visibility by zoom is done without the
   geometry or city data entering a client bundle (e.g. server-rendered markup with tier classes, the
   client only toggles a data attribute or uses `--map-z`).
5. **Generator stays honest.** `--check` covers the new files; `--verify` still passes; the
   hand-written projection still agrees with d3-geo for city points. New source data is either an
   installed devDependency or a vendored, committed extract whose provenance is in SOURCES.md.
6. Phone: no sideways scroll at 390 px; touch targets unchanged. No outbound request from the
   browser (network log in the headless probe).

## Out of scope
Street-level detail, roads, tiles, any map library at runtime, searching cities, cities as travel
places, changing the catalog of countries/states/parks.
