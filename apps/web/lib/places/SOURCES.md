# Places (PL1) — sources of the map geometry and the catalog coordinates

Everything below is public domain or ISC-licensed. Recorded 2026-12-16 by the PL1 implementer; the
coordinate corrections it led to were made at the PL1 G1 return (SPEC.md A3, A4) and are listed at
the end.

## Geometry shipped in the app

| Package | Version | Licence | Data inside | Used for |
|---|---|---|---|---|
| `world-atlas` | 2.0.2 | ISC (Copyright 2013-2019 Michael Bostock) | Natural Earth admin-0 countries, Natural Earth version 4.1.0, as TopoJSON at 1:110m, 1:50m and 1:10m; Natural Earth data is public domain | `countries-110m.json` projected into `mapWorld.ts`; `countries-50m.json` for the 29 countries 1:110m does not draw (A3) and for Vanuatu (see below); `countries-10m.json` only by `--verify` |
| `us-atlas` | 3.0.1 | ISC (Copyright 2013-2019 Michael Bostock) | US Census Bureau cartographic boundary files, 2017 edition, 1:10,000,000, as TopoJSON; Census data is public domain | `states-10m.json` projected into `mapUs.ts` and used by `--verify` |
| `topojson-client` | 3.1.0 | ISC (Copyright 2012-2019 Michael Bostock) | TopoJSON to GeoJSON | generator only |
| `d3-geo` | 3.1.2 | ISC (Copyright 2010-2026 Mike Bostock) | Equal Earth and Albers USA projections, path generation | generator, and the projection comparison in `placesMap.test.ts` |

The licence lines are copied from each package's `LICENSE` and `package.json` (`license: "ISC"`)
as installed. All four are `devDependencies` of `@b8/web`, installed 2026-12-16 with
`npm install -D -w @b8/web world-atlas us-atlas topojson-client d3-geo`. No file the server or the
browser loads imports them; the pin projection is re-implemented in `projection.ts` and checked
against d3-geo by the generator and by PL1-U2.

`node apps/web/scripts/buildPlacesMap.mjs --check` regenerates `mapWorld.ts` and `mapUs.ts` from the
installed packages, offline, and fails on any byte of difference.

**Vanuatu (`VU`) uses the 1:50m outline as well**, beyond A3's 29: the 1:110m outline draws only
Espiritu Santo and Malekula, and the catalog point (Port Vila) is on Efate, so the pin sat outside
the drawn outline's box. The generator names it in `FIFTY_M_INSTEAD` with that reason.

## Catalog sources (packages/contracts/placesCatalog.ts)

- **Country codes and names:** ISO 3166-1 alpha-2 codes; English short names from Unicode CLDR,
  checked through Node's ICU (`Intl.DisplayNames('en', { type: 'region' })`, ICU 78.3, CLDR 48.0):
  194 of 195 equal; `PS` "Palestine" is CLDR's short alternative of "Palestinian Territories".
  Membership: the 193 UN member states and the two UN observer states.
- **Country points:** Natural Earth admin-0 capitals from `ne_10m_populated_places_simple.geojson`
  (the `nvkelso/natural-earth-vector` repository, branch master, VERSION 5.2.0-pre, retrieved
  2026-12-16, public domain), or a point inside the Natural Earth 1:10m outline where the capital is
  not used: 164 of 195 lie within 10 km of a Natural Earth capital of their code; the other 31 are
  chosen interior points (for example the United States near its geographic centre).
- **State points:** US Census centroids moved inside the state where needed; all 51 lie inside their
  Census cartographic boundary outline (us-atlas 3.0.1).
- **National parks:** the National Park Service (public domain). NPS Land Resources Division
  boundary data service, ArcGIS feature service
  `NPS_Land_Resources_Division_Boundary_and_Tract_Data_Service`, layers `nps_boundary` (full-precision
  unit polygons) and `nps_boundary_centroids`, data last edited 2026-10-16, retrieved 2026-12-16.
  The list of 63 was checked against that service on 2026-12-16: 62 units carry the type "National
  Parks" and match the catalog codes exactly; the 63rd, `neri`, is typed "National Preserves" there
  because its unit is "New River Gorge National Park and Preserve". No catalog park code is wrong.

## How the coordinates were verified

1. `node apps/web/scripts/buildPlacesMap.mjs --verify`: every country point against its Natural
   Earth 1:10m outline, every state point against its Census outline, every park point against its
   primary state's Census outline (American Samoa and the Virgin Islands against their 1:10m Natural
   Earth outlines); planar even-odd point-in-polygon plus the distance to the nearest edge. It exits
   0 only when the points outside are exactly the accepted list below.
2. Every park point against its own NPS unit boundary (full-precision polygons), point in polygon.
3. Every country point against the Natural Earth capitals, by distance.
4. PL1-U2 (`placesMap.test.ts`) against the generated geometry: every state pin inside its outline's
   box, every park pin inside one of its states' boxes, every country pin inside its outline's box
   with no exemption, and the runtime projection equal to d3-geo's within a millionth of a unit.

## Results (after the G1 corrections)

- Countries: 195 checked, 186 inside their 1:10m outline. Nine accepted outside (A3, A4): DK, GD,
  LR, MH, NR, SB, TO, TV are capitals on a coast or an atoll 0.1 to 1.6 km off an outline drawn at
  1:10m; VA's 1:10m polygon is degenerate (a line), and its point is Natural Earth's Vatican City.
- States: 51 checked, 51 inside.
- Parks: 63 checked, 63 inside their NPS unit boundary. Against the primary state's Census outline
  59 are inside; four accepted outside (A4): `npsa`, `bisc`, `jeff`, `isro` lie on water or an island
  0.2 to 0.8 km off the Census shoreline while inside their NPS boundary.

## The corrections adopted at G1 (2026-12-16)

| Code | Was | Now | Source of the new value |
|---|---|---|---|
| CY | 35.17, 33.36 (UN buffer zone) | 34.92, 32.89 | point inside the Natural Earth 1:10m Cyprus outline |
| IL | 31.77, 35.22 (inside the Natural Earth Palestine outline) | 32.08, 34.78 | point inside the Natural Earth 1:10m Israel outline |
| KI | 1.45, 173.03 (sea) | 1.3382, 173.0176 | Natural Earth admin-0 capital, Tarawa |
| VA | 41.90, 12.45 (Rome) | 41.9033, 12.4534 | Natural Earth admin-0 capital, Vatican City |
| bisc | 25.65, -80.08 | 25.4697, -80.2183 | NPS unit centroid, inside the NPS boundary |
| jeff | 38.62, -90.19 | 38.6235, -90.1754 | NPS unit centroid, inside the NPS boundary |
| hosp | 34.51, -93.05 | 34.5292, -93.03 | NPS unit centroid, inside the NPS boundary |
| neri | 37.9, -81.0 | 37.897, -81.0429 | NPS unit centroid, inside the NPS boundary |
| noca | 48.7, -121.2 | 48.8284, -121.3501 | NPS unit centroid, inside the NPS boundary |
| sagu | 32.25, -110.5 | 32.1707, -110.6184 | NPS unit centroid, inside the NPS boundary |
| shen | 38.53, -78.35 | 38.4724, -78.464 | NPS unit centroid, inside the NPS boundary |

Observations kept as they are by the orchestrator's decision: NPS lists Gateway Arch's states as
"MO-IL" while the catalog lists `MO`; NPS spells "Hawai'i Volcanoes" while the catalog writes
"Hawaii Volcanoes".
