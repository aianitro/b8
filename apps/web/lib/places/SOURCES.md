# Places (PL1) — sources of the map geometry and the catalog coordinates

Everything below is public domain or ISC-licensed. Recorded 2026-12-16 by the PL1 implementer; the
coordinate corrections it led to were made at the PL1 G1 return (SPEC.md A3, A4) and are listed at
the end.

## Geometry shipped in the app

| Package | Version | Licence | Data inside | Used for |
|---|---|---|---|---|
| `world-atlas` | 2.0.2 | ISC (Copyright 2013-2019 Michael Bostock) | Natural Earth admin-0 countries, Natural Earth version 4.1.0, as TopoJSON at 1:110m, 1:50m and 1:10m; Natural Earth data is public domain | since PL3, `countries-50m.json` projected into `mapWorld.ts` (every outline and `otherLand`); `countries-110m.json` only to fit the map's scale and translate (without Antarctica), so pins did not move in map units; since PL6 the height ends 24 units below the 1:50m Antarctica; `countries-10m.json` only by `--verify` |
| `us-atlas` | 3.0.1 | ISC (Copyright 2013-2019 Michael Bostock) | US Census Bureau cartographic boundary files, 2017 edition, at 1:10m (one to ten million), as TopoJSON; Census data is public domain | `states-10m.json` projected into `mapUs.ts` and used by `--verify` |
| `topojson-client` | 3.1.0 | ISC (Copyright 2012-2019 Michael Bostock) | TopoJSON to GeoJSON | generator only |
| `d3-geo` | 3.1.2 | ISC (Copyright 2010-2026 Mike Bostock) | Equal Earth and Albers USA projections, path generation | generator, and the projection comparison in `placesMap.test.ts` |

The licence lines are copied from each package's `LICENSE` and `package.json` (`license: "ISC"`)
as installed. All four are `devDependencies` of `@b8/web`, installed 2026-12-16 with
`npm install -D -w @b8/web world-atlas us-atlas topojson-client d3-geo`. No file the server or the
browser loads imports them; the pin projection is re-implemented in `projection.ts` and checked
against d3-geo by the generator and by PL1-U2.

`node apps/web/scripts/buildPlacesMap.mjs --check` regenerates `mapWorld.ts`, `mapUs.ts`,
`mapWorldCities.ts` and `mapUsCities.ts` from the installed packages and the committed city extract,
offline, and fails on any byte of difference.

**Before PL3** the world outlines were 1:110m, with 1:50m for the 29 countries 1:110m does not draw
(A3) and for Vanuatu (the 1:110m outline left out Efate, where the catalog point is). Since PL3 every
outline is 1:50m, so neither special case exists any more. The fifteen catalog countries that had no
outline before PL3 stay pin-only (`PIN_ONLY` in the generator, with the reason).

## City labels (PL3)

The dots and labels that appear as the travel map is zoomed come from Natural Earth's populated
places, public domain.

- **Raw file:** `ne_10m_populated_places_simple.geojson` from the `nvkelso/natural-earth-vector`
  repository, `geojson/` directory, at tag `v5.1.2` (the tag resolves to commit
  `f1890d9f152c896d250a77557a5751a93d494776`), downloaded from
  `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_populated_places_simple.geojson`
  on 2026-12-26 (7342 features). It is NOT committed.
- raw file sha256: fd3fa867a320cbd5c5b6bb5bc550afeec2939fb2cef688e508007282a55ac42f
- **Extract** (committed): `apps/web/scripts/data/naturalEarthCities.json`, 3116 records,
  extract sha256: f6709d981322b3e93ada412912fdada3505abdc7eee8ebaaf759cd40d1961a6a
- **Keep rule:** a feature is kept when `pop_max >= 100000` or `adm0cap == 1`.
- **Fields per record:** `name` (the file's UTF-8 `name`), `iso` (`iso_a2`), `lon` and `lat` (the
  point's own GeoJSON coordinates, rounded to 4 decimals; they are the coordinates the catalog's
  capitals were taken from, while the file's `latitude`/`longitude` columns can differ by a few km),
  `pop` (`pop_max`), `cap` (1 when `adm0cap == 1`, else 0). Sorted by `iso`, `name`, `lon`, written with
  `JSON.stringify` and a trailing newline.
- **`-99` codes:** Natural Earth gives seven kept places no ISO code (`iso_a2` `-99`). The extract
  step maps them by a fixed table: Kosovo (Pristina, Prizren, Pec) to `XK`, and Somaliland (Hargeisa,
  Burco, Berbera, Ceerigaabo) to `SO`, its sovereign state in Natural Earth. Any other `-99` record
  fails the extract step.
- **Command** (from the repo root, with the raw file in a scratch directory):
  `node apps/web/scripts/buildPlacesMap.mjs --extract-cities <path to ne_10m_populated_places_simple.geojson>`
  then `node apps/web/scripts/buildPlacesMap.mjs` to regenerate the two city modules.

The columns `name`, `iso_a2`, `pop_max`, `adm0cap` and `adm0name` were checked to exist on every
feature of the raw file before the extract was written; the generator checks them again on every run
of `--extract-cities`.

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

## The bundled city list (PL4, 2026-12-29)

`lib/places/cityList.ts` is generated by `scripts/buildPlacesMap.mjs` from the same Natural Earth
extract (`scripts/data/naturalEarthCities.json`), with no new source and no record added by hand.
It keeps a record when its parent is in the catalog: a non-US record whose ISO code is a catalog
country, and a US record whose state is derived from its point against the us-atlas states-10m
outlines (the polygon that contains it, or the nearest state edge within 15 km). The generator
prints how many US records it kept and left out on every run. Names are normalised as the
contract's typed names are (NFC, one space, trimmed), and invisible format characters are removed
(the extract writes both Granadas with a trailing left-to-right mark). A typed town that the list
does not hold is looked up on OpenStreetMap Nominatim once, at save (`lib/places/geocode.ts`);
its answer is stored in the `geocode_cache` table, not in any file here.

## Territories (PL5, 2026-12-30)

`packages/contracts/placesTerritories.ts` lists 46 inhabited territories (47 entries since PL6, which adds Antarctica) as a place kind of their own
(the Countries catalog is unchanged). Their outlines come from the same `world-atlas` 1:50m file, with
no new source: a territory the atlas draws as a feature of its own is matched by the feature's name,
and nine are carved out of a parent feature by `[lon, lat]` boxes before the parent is split by its
1:110m extent (French Guiana, Guadeloupe, Martinique, Mayotte and Réunion out of France; the
Caribbean Netherlands out of the Netherlands; Svalbard and Jan Mayen out of Norway; Christmas Island
and the Cocos Islands out of "Indian Ocean Ter."). The boxes are the spec's, unchanged; each takes
only its territory's islands at both scales. Norway's outline therefore ends at the mainland and its
coastal islands (owner decision PL5 A1a); every other country outline is byte-identical. Thirty-five
territories keep at least one ring above the step filter and get an outline; eleven are pin-only
(BL CC JE MF MO MP MS NF PN SX VG). For three outlined territories the island of the main settlement
is below the step filter while another island survives (St. Helena: Ascension is drawn; Turks and
Caicos: Grand Turk vanishes, the Caicos are drawn; Wallis and Futuna: Futuna is drawn), so their pin
sits off the drawn piece; `territoryMap.test.ts` names the three.

Points: the 46 PL5 points were checked with `--verify` against the 1:10m atlas (a carved territory
against its 1:10m parent restricted to the same boxes): 38 inside, 8 accepted outside as coastal
capitals 0.2 to 2.1 km off the 1:10m outline (AW CX CC GL GP JE YT SJ, PL5 A1d). The Western Sahara
point was moved at G1 to Tifariti, inside the 1:10m and 1:50m outlines (PL5 A1b).

Cities: the city list keeps the extract's records whose ISO code is a territory, under the territory
(key letter `t`); the generator prints the count (37 at PL5). Nuuk is not in the extract (it is below
the population floor and not a national capital), so a town in Greenland is added as "not in the list".

## Antarctica (PL6, 2026-12-30)

Owner decisions D1 (draw the full outline) and D2 (count it with the territories): `AQ` "Antarctica" is the
47th territory, with no sovereign asserted. Its outline is the whole 1:50m "Antarctica" feature of the same
`world-atlas` file, at the same step as every other outline; no new source. The World frame keeps its scale,
translate and width (still fitted to the 1:110m land without Antarctica), so nothing else moves in map units;
only the height grows, to 24 units below the projected continent (499, from 449). Equal Earth draws the pole as
a flat bottom edge, and that edge is part of the drawn shape. The feature reaches north to the South Orkney
Islands (about 60.5 S), so the outline's northernmost vertex lies near the -60 parallel, not further south.

Point: (-78, 0), a point inside the East Antarctic ice sheet in the middle of the drawn strip; not Natural Earth's
label point and not a station. `--verify` finds it inside the 1:10m "Antarctica" feature. No bundled city lies in
Antarctica, and it is not accepted as a city parent.
