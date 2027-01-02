# TR1as3 — Route map focuses on the ground trip, far flights as edge arrows

**Origin:** owner, 2027-01-01: "suggest a better solution to represent a route map on trip's page - with
flight from west coast to east coast the road trip on east coast is quite jammed". Orchestrator proposed
focus + edge arrows + locator inset; owner answered "yes" (focus on the largest ground group; per-group
small multiples NOT wanted now). Outside ROADMAP §5.

**Tier: Light** (BUILD.md A8). No contract, schema, migration, money arithmetic or outbound surface.
Changes server geometry on the `/travel/[id]` Route section (`lib/places/routeMap.ts`,
`components/TripRouteMap.tsx`, possibly `components/TripRouteZoom.tsx`). Stated to the owner 2027-01-01.

## Problem
`cropBox` (routeMap.ts) fits one box around every stop. A cross-country flight stretches it to the whole
US frame; dots are a fixed 24 CSS px, so an East Coast road trip's stops overlap.

## Required behaviour
1. **Ground groups.** Split the ordered stops (including TR1aw home bookends and TR1at airports) into
   maximal runs joined by non-flight legs; `isFlightArc` is the separator.
2. **Focus rule.** Let F = crop of all stops (today's box) and G = crop of the ground group with the most
   stops (tie: larger span, then earliest). Focus only when there are 2+ groups and F's larger side is at
   least ~4x G's (spec fixes the exact threshold and whether span or area). Otherwise output is
   byte-identical to HEAD.
3. **Focused view.** The map is cropped to G (same padding/min-span/aspect rules); outlines clipped to that
   crop as today. Stops outside the crop are not drawn as dots.
4. **Edge arrows.** Every flight arc with one end outside the crop is drawn from the inside end to the crop
   border along the direction of the true far point, dashed like today's flight arcs, ending in an edge
   mark: plane + label of the far stop (airport IATA code when it is an airport, else short name). Arc with
   both ends outside: not drawn. Direction of travel is still readable.
5. **Locator inset.** A small inset (~90 CSS px wide at desktop, spec sizes for 390 px) in one corner that
   stays clear of the dots: the whole-trip view F at coarse simplification, all stops as tiny dots, a
   rectangle for the focused crop. Page weight budget per spec (TR1as set 60,000 B per section).
6. **Zoom.** TR1as1 zoom/pan keeps working inside the focused crop. Spec decides whether zooming out can
   reach F (it needs outlines for F) or the inset alone carries the overview; prefer the cheaper one, say
   which.
7. **Tooltips / numbering.** Stop numbers stay the trip's full order (TR1as2 Places box numbers unchanged).
   Hovering/tapping an edge mark shows the far stop's tip like a dot does (number, name, date).
8. Accessible text: svg aria-label still lists every stop in order, including ones off the crop.

## Out of scope
One map per ground group (small multiples), roads, label collision work, changes to the /travel list map.
