# TR1as — Route map on a travel item's page

**Origin:** owner, 2027-01-01: "travel: on a particular trip page add map of travel from place to
place". Outside ROADMAP §5. Owner answers (2027-01-01), all four recommended options:

- **D1 order:** stops in visit-date order (`visitedOn`), then undated stops in the order the Places box
  lists them. No stored order, no drag to reorder.
- **D2 stops = most specific:** every resolved city and every national park is a stop; a country,
  state or territory is a stop only when none of the item's cities lies inside it
  ("France, Paris, Lyon" draws Paris → Lyon).
- **D3 look:** the existing bundled World or US outlines, cropped to fit the stops with padding;
  stops as numbered dots joined in order by curved arcs with a direction mark.
- **D4 shown:** only when the item has two or more stops; otherwise nothing is drawn (no empty box).

**Tier: Light** (BUILD.md A8). No contract, schema, migration, money arithmetic or outbound surface:
the item detail already carries places (catalog kind + code, coordinates from `placeLookup`), cities
(`lat`/`lon`, `parentKind`/`code`) and `visitedOn`. Not tweak lane: a new section and server-side
geometry work on the `/travel/[id]` route. Stated to the owner 2027-01-01.

## Required behaviour
1. A "Route" section on `/travel/[id]`, placed after the item header (its Places box) and before the
   fare watch / Expenses blocks.
2. Stops derived by a pure, unit-tested function in `apps/web/lib/travel/` from the trip detail
   (D1, D2). Rules the spec must fix: ties on the same date keep list order; a city with no
   coordinates (unresolved) is not a stop and does not suppress its parent; a typed place (PL2a)
   counts as a stop at its parent only when the parent would be a stop anyway (no duplicate); a
   place whose point is unknown is skipped; two consecutive stops at the same point collapse.
3. Frame: the US outlines when every stop projects on the Albers USA map, else the World outlines.
   Crop via the SVG viewBox around the stops with padding and a minimum span (so two nearby cities
   do not fill the frame at street scale); keep the map's aspect sane on phone (390 px) and desktop.
   Only outlines that intersect the crop are sent, to keep page weight down (PL3 noted /travel's HTML
   size); geometry stays server-only (PL1 D2 / no d3-geo at runtime).
4. Drawing: numbered dots (1, 2, 3 …) in a neutral route colour, arcs (quadratic curves bowing to one
   side) in order with a small arrowhead or mid-arc chevron; strokes and dots sized so they read the
   same at any crop. A revisit of an earlier stop reuses a dot with both numbers (or the spec's
   equivalent), never two overlapping dots. An ordered legend list under the map (number, flag or
   tree icon, name, date when set) doubles as the accessible text; the SVG gets a role + label.
5. Editing places, dates or cities on the page (TR1w inline edit) updates the route after the save's
   existing refresh; no new route, loader or API.
6. Gift masking, member visibility and date handling follow what `tripDetail(viewer, id)` already
   returns; no new query.

## Out of scope
Manual reordering, real travel paths (roads, flights), zoom/pan on this map, map on /travel list rows.
