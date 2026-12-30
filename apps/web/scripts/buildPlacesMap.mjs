#!/usr/bin/env node
// Places (PL1, PL3) — THE MAP GENERATOR. Writes `lib/places/mapWorld.ts` and `lib/places/mapUs.ts`,
// the already-projected outline paths the travel map draws, and `lib/places/mapWorldCities.ts` and
// `lib/places/mapUsCities.ts`, the projected and thinned city labels (PL3), and, since PL4,
// `lib/places/cityList.ts`, the bundled cities a travel item may name, from geometry that ships
// in four devDependencies of @b8/web (SPEC.md S10) and one committed extract:
//
//   world-atlas      countries-50m.json    (ISC; Natural Earth 1:50m admin-0, public domain): the
//                    world outlines (PL3 D3); countries-110m.json only frames the map (see below)
//   us-atlas         states-10m.json       (ISC; US Census 2017 cartographic boundaries 1:10m, public domain)
//   topojson-client  TopoJSON to GeoJSON   (ISC)
//   d3-geo           projections and path  (ISC)
//   scripts/data/naturalEarthCities.json   a reduced extract of Natural Earth's populated places
//                    (public domain); its provenance and the command that rebuilds it are in SOURCES.md
//
//   node apps/web/scripts/buildPlacesMap.mjs            write all five files
//   node apps/web/scripts/buildPlacesMap.mjs --check    regenerate in memory and compare byte for byte
//   node apps/web/scripts/buildPlacesMap.mjs --verify   check every catalog point against the outlines
//   node apps/web/scripts/buildPlacesMap.mjs --extract-cities <raw .geojson>
//                                                       rewrite the extract from a downloaded raw file
//
// ─── WHY GENERATED ONCE AND COMMITTED, not drawn at runtime ──────────────────────────────────────
//
// The browser must make no request to a map, tile or data host (D2), and no map library may enter
// the bundle. So the projecting happens here, offline, and the app ships plain SVG path text. The
// four packages above are imported by THIS FILE ONLY; nothing the server or the browser loads
// imports them (acceptance #24 greps for it). `--check` is how a hand edit or a stale file is caught:
// it reruns the whole generation from the installed packages and fails on any byte of difference.
//
// ─── THE PIN PROJECTION IS NOT IN HERE ──────────────────────────────────────────────────────────
//
// A pin is placed at runtime from the catalog's lat/lon by `lib/places/projection.ts`, which
// re-implements the two projections used here (Equal Earth; d3's Albers USA composite with its
// Alaska and Hawaii insets) in a few lines of arithmetic, so that d3-geo stays out of the runtime.
// This file emits each projection's scale and translate into the geometry module, and before writing
// anything it projects every catalog point both ways and refuses to continue if the hand-written
// projection and d3's differ by more than a thousandth of a unit: the two cannot drift apart silently.
//
// ─── ROUNDING ─────────────────────────────────────────────────────────────────────────────────
//
// Path coordinates are rounded ONCE, here, to a hundredth of a unit, as integer hundredths (PL3 D4;
// a tenth until PL3, which looked faceted at 32x): each point's absolute position is rounded first
// and the emitted value is the difference of two rounded positions, so relative commands never
// accumulate error. At 32x a unit is about 32 px of a phone's layout, so the worst error, 0.0071 of a
// unit, is about a fifth of a pixel there. A point that rounds onto the previous one,
// or lies within MIN_STEP of it, is dropped; a ring left with fewer than three distinct points (an
// islet smaller than a pixel at this scale) is dropped; a place whose every ring is dropped simply has
// no outline and still gets its pin from the catalog's coordinates (SPEC.md "Null semantics").
//
// ─── WHAT EACH MAP HOLDS ───────────────────────────────────────────────────────────────────────
//
// World: one outline per Countries-catalog code, keyed by ISO alpha-2, from the 1:50m atlas (PL3 D3;
// until PL3 it was 1:110m with 1:50m for 30 small countries, whose coasts looked like polygons once
// zoomed). The atlas keys by ISO numeric; the table below maps them, and the generator refuses to
// run if a mapped id names a different country. Land the catalog does not list (Greenland, Western
// Sahara, Taiwan, Kosovo and the like) is drawn as one unkeyed `otherLand` path so the map has no
// holes. Antarctica was left out until PL6; since PL6 (owner 2026-12-30, D1) it is drawn in full as
// the territory outline `AQ` (see TERRITORIES below), never in otherLand.
//
// THE FRAME'S SCALE, TRANSLATE AND WIDTH ARE STILL FITTED TO THE 1:110m LAND WITHOUT ANTARCTICA.
// The projection's scale and translate come from fitting Equal Earth to the 1:110m land less
// Antarctica, exactly as before PL3, and only the outlines are drawn from 1:50m. Fitting to the finer
// land, or to land that includes Antarctica, would move the frame by a fraction of a unit, which would
// move every outline, pin anchor and city in map units (PL3-W1, PL6-M2). The top padding is therefore
// unchanged too: the northernmost land still sits PAD units below the top.
//
// THE HEIGHT (PL6). Until PL6 the height was the bottom of that same 1:110m land plus PAD. Since PL6
// it is `ceil(bottom of the 1:50m Antarctica outline + PAD)`, so the frame grows downward only, by
// about a ninth (the south pole projects to a flat edge about 474 units down; the old height was 449).
// Map-unit positions do not move; every position given as a share of the height (a pin's `top`, a
// city's `y`) does, by the ratio of the two heights. Equal Earth draws the pole as a flat line about
// 550 units long, and that line is part of Antarctica's shape: d3's antimeridian clip closes the ring
// along it, so the projected outline is the continent with a straight bottom edge, not a band across
// the map.
// US: exactly the 50 states and DC, keyed by USPS code, Alaska and Hawaii in d3's insets; the
// territories in the atlas (PR, VI, GU, AS, MP) are not drawn.
//
// ─── CITIES (PL3) ─────────────────────────────────────────────────────────────────────────────
//
// The extract holds every Natural Earth populated place with `pop_max` of at least 100000 or that is
// a national capital. Each view takes its cities (the World map all of them, the US map only `US`
// ones that Albers USA puts on the map; a point outside its three parts is dropped, never drawn at
// 0,0), projects them with the same projection and parameters as its outlines, rounds once to a
// hundredth, and checks the hand-written runtime projection against d3's for every city.
//
// Importance is the population, a national capital counting as at least 2000000. Ranked by
// importance within the view (ties by name, then longitude), a city's rank gives the earliest level
// it may appear at (SPEC-PL3 A1): on the World map ranks 1 to 60 level 1, to 300 level 2, to 900
// level 3, the rest level 4; on the US map 15, 60 and 180. Then, in rank order, each city takes the
// earliest allowed level at which its label clears every label already placed, at the phone's scale
// (`lib/places/cityLayer.ts`); one that fits no level is dropped. The thresholds come from
// `lib/places/zoomRules.ts`, the same ones the client uses to show the levels.
//
// ─── THE CITY LIST (PL4, plan/tasks/PL4-travel-cities/SPEC.md R3, R4) ───────────────────────────
//
// `lib/places/cityList.ts` is every record of the same extract that a travel item may name as a City,
// with the key, name, parent, coordinates and population the server needs; it is read on the server
// only (the search route and the item store), never by a client component. A record is kept only
// when its parent is in the catalog: a non-US record whose ISO code is one of the 195 catalog
// countries (so Kosovo, Puerto Rico and the like are left out), and a US record whose STATE can be
// derived from its point, because the extract has no state field. The state is derived against the
// same us-atlas states-10m outlines the US map is drawn from: the state whose polygon contains the
// point, or, for a point just off every outline (a harbour city whose Natural Earth point sits on
// the water), the state whose edge is nearest, when that edge is within STATE_SNAP_KM. A US record
// with neither is left out, and how many were is printed on every run (SPEC.md asks for the count,
// and PL4-L4 bounds the share). The names are normalised as the contract's `normalizePlanName` does
// (NFC, runs of white space to one space, trimmed): the extract writes "St.  Paul" with two spaces,
// and a stored name must pass the database's name CHECK. The key is SPEC.md R3's, computed from the
// extract's decimal text exactly as the contract's `cityListKey` does (a test compares the two on
// every record); two records with one key fail the run. The coordinates are the extract's own, not
// re-rounded. The module's functions (search, lookup by key, the typed-name match) are emitted from
// the fixed text CITY_LIST_CODE below, so the whole file is generated and `--check` covers it.
//
// ─── TERRITORIES (PL5, plan/tasks/PL5-travel-territories/SPEC.md R4, R5, R11) ───────────────────
//
// The 47 territories of `packages/contracts/placesTerritories.ts` (46 inhabited ones and, since PL6,
// Antarctica) are a kind of place of their own,
// beside the 195 countries. Each gets an outline keyed by its code in the same `outlines` map (a
// territory code is never a country code, the contract test proves it), taken from the 1:50m atlas
// in one of two ways: a territory the atlas draws as a feature of its own is matched by the
// feature's NAME (TERRITORY_ATLAS_NAME; several have no numeric id, Kosovo among them), and a
// territory the atlas draws inside another feature (French Guiana inside France, Svalbard inside
// Norway, Christmas Island and the Cocos Islands sharing "Indian Ocean Ter.") is CARVED out of that
// feature by boxes (TERRITORY_CARVE), with the rule `withoutBoxes` uses: a polygon is carved when
// its whole [lon, lat] box lies inside one of the territory's boxes. The carve happens on the 1:50m
// feature BEFORE the country's pieces are split by its 1:110m extent, so a carved piece is in the
// territory's outline only, never in the country's and never in otherLand. A carve box that matches
// no polygon, a polygon two territories both claim, or a carve that empties a catalog country fails
// the run. Every other piece of every country is untouched, so the 195 country outlines are the same
// strings as before PL5, with ONE exception the owner chose (PL5 A1a): Norway, whose 1:50m feature
// draws Svalbard and Jan Mayen, now ends at the mainland and its coastal islands, as PL3b did for
// France and French Guiana. A territory whose every ring falls under MIN_STEP is pin-only, exactly
// like a microstate; the list is printed into the module's header and on every run.
//
// The city list keeps a non-US record whose ISO code is a territory code, as a city of that
// territory (key letter `t`), and prints how many it kept.

import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { feature } from 'topojson-client';
import { geoAlbersUsa, geoEqualEarth, geoPath } from 'd3-geo';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, '..');
const ROOT = resolve(WEB, '../..');
const require = createRequire(import.meta.url);

// Node runs the catalog and the runtime projection as TypeScript by stripping their types; both are
// erasable-syntax-only modules (interfaces, consts and functions), which is what makes that possible.
const { PLACE_COUNTRIES, PLACE_STATES, PLACE_PARKS } = await import(join(ROOT, 'packages/contracts/placesCatalog.ts'));
const { PLACE_TERRITORIES } = await import(join(ROOT, 'packages/contracts/placesTerritories.ts'));
const { projectWorld, projectUs } = await import(join(WEB, 'lib/places/projection.ts'));
const { CITY_ZOOMS } = await import(join(WEB, 'lib/places/zoomRules.ts'));
const { placeCities } = await import(join(WEB, 'lib/places/cityLayer.ts'));

const WORLD_OUT = join(WEB, 'lib/places/mapWorld.ts');
const US_OUT = join(WEB, 'lib/places/mapUs.ts');
const WORLD_CITIES_OUT = join(WEB, 'lib/places/mapWorldCities.ts');
const US_CITIES_OUT = join(WEB, 'lib/places/mapUsCities.ts');
const CITIES_EXTRACT = join(WEB, 'scripts/data/naturalEarthCities.json');
const CITY_LIST_OUT = join(WEB, 'lib/places/cityList.ts');

/** The map is drawn in a 960-unit-wide box; the page scales the SVG to its container. */
const WIDTH = 960;
/** Room left of and right of the land, so a row of pins at a far-east or far-west place stays on the map. */
const PAD = 24;
/**
 * Points closer than this to the previous emitted point are dropped (in map units). Lowered by PL3
 * (from 0.6 and 0.9) so the detail of the finer sources survives 32x; the page-weight budgets of
 * PL3-D3 bound how low they can go.
 */
const MIN_STEP = { world: 0.3, us: 0.3 };

// ─── Codes ────────────────────────────────────────────────────────────────────────────────────

/** ISO 3166-1 alpha-2 to numeric, for the 195 catalog countries (the atlas keys features by numeric). */
const ISO_NUMERIC = {
  AF: '004', AL: '008', DZ: '012', AD: '020', AO: '024', AG: '028', AR: '032', AM: '051', AU: '036', AT: '040',
  AZ: '031', BS: '044', BH: '048', BD: '050', BB: '052', BY: '112', BE: '056', BZ: '084', BJ: '204', BT: '064',
  BO: '068', BA: '070', BW: '072', BR: '076', BN: '096', BG: '100', BF: '854', BI: '108', KH: '116', CM: '120',
  CA: '124', CV: '132', CF: '140', TD: '148', CL: '152', CN: '156', CO: '170', KM: '174', CG: '178', CD: '180',
  CR: '188', CI: '384', HR: '191', CU: '192', CY: '196', CZ: '203', DK: '208', DJ: '262', DM: '212', DO: '214',
  EC: '218', EG: '818', SV: '222', GQ: '226', ER: '232', EE: '233', SZ: '748', ET: '231', FJ: '242', FI: '246',
  FR: '250', GA: '266', GM: '270', GE: '268', DE: '276', GH: '288', GR: '300', GD: '308', GT: '320', GN: '324',
  GW: '624', GY: '328', HT: '332', HN: '340', HU: '348', IS: '352', IN: '356', ID: '360', IR: '364', IQ: '368',
  IE: '372', IL: '376', IT: '380', JM: '388', JP: '392', JO: '400', KZ: '398', KE: '404', KI: '296', KW: '414',
  KG: '417', LA: '418', LV: '428', LB: '422', LS: '426', LR: '430', LY: '434', LI: '438', LT: '440', LU: '442',
  MG: '450', MW: '454', MY: '458', MV: '462', ML: '466', MT: '470', MH: '584', MR: '478', MU: '480', MX: '484',
  FM: '583', MD: '498', MC: '492', MN: '496', ME: '499', MA: '504', MZ: '508', MM: '104', NA: '516', NR: '520',
  NP: '524', NL: '528', NZ: '554', NI: '558', NE: '562', NG: '566', KP: '408', MK: '807', NO: '578', OM: '512',
  PK: '586', PW: '585', PS: '275', PA: '591', PG: '598', PY: '600', PE: '604', PH: '608', PL: '616', PT: '620',
  QA: '634', RO: '642', RU: '643', RW: '646', WS: '882', SM: '674', ST: '678', SA: '682', SN: '686', RS: '688',
  SC: '690', SL: '694', SG: '702', SK: '703', SI: '705', SB: '090', SO: '706', ZA: '710', KR: '410', SS: '728',
  ES: '724', LK: '144', KN: '659', LC: '662', VC: '670', SD: '729', SR: '740', SE: '752', CH: '756', SY: '760',
  TJ: '762', TZ: '834', TH: '764', TL: '626', TG: '768', TO: '776', TT: '780', TN: '788', TR: '792', TM: '795',
  TV: '798', UG: '800', UA: '804', AE: '784', GB: '826', US: '840', UY: '858', UZ: '860', VU: '548', VA: '336',
  VE: '862', VN: '704', YE: '887', ZM: '894', ZW: '716',
};

/** USPS to Census FIPS, for the 50 states and DC (us-atlas keys features by FIPS). */
const FIPS = {
  AL: '01', AK: '02', AZ: '04', AR: '05', CA: '06', CO: '08', CT: '09', DE: '10', DC: '11', FL: '12', GA: '13',
  HI: '15', ID: '16', IL: '17', IN: '18', IA: '19', KS: '20', KY: '21', LA: '22', ME: '23', MD: '24', MA: '25',
  MI: '26', MN: '27', MS: '28', MO: '29', MT: '30', NE: '31', NV: '32', NH: '33', NJ: '34', NM: '35', NY: '36',
  NC: '37', ND: '38', OH: '39', OK: '40', OR: '41', PA: '42', RI: '44', SC: '45', SD: '46', TN: '47', TX: '48',
  UT: '49', VT: '50', VA: '51', WA: '53', WV: '54', WI: '55', WY: '56',
};

/**
 * The atlas's own short name for a catalog country whose name differs from the catalog's, so the
 * id table above is checked against the data rather than trusted (a wrong numeric code fails here).
 */
const ATLAS_NAME = {
  AG: 'Antigua and Barb.', BA: 'Bosnia and Herz.', CF: 'Central African Rep.', CG: 'Congo', CD: 'Dem. Rep. Congo',
  CI: "Côte d'Ivoire", DO: 'Dominican Rep.', GQ: 'Eq. Guinea', SZ: 'eSwatini', MH: 'Marshall Is.', FM: 'Micronesia',
  MM: 'Myanmar', MK: 'Macedonia', ST: 'São Tomé and Principe', SB: 'Solomon Is.', SS: 'S. Sudan',
  KN: 'St. Kitts and Nevis', LC: 'Saint Lucia', VC: 'St. Vin. and Gren.', TT: 'Trinidad and Tobago', TR: 'Turkey',
  US: 'United States of America', VA: 'Vatican', CV: 'Cabo Verde', CZ: 'Czechia',
};

/**
 * PL5: the atlas's own name of each territory drawn as a feature of its own. The 1:50m and the 1:10m
 * atlases name them alike, so the one table serves the outlines and `--verify`. Matched by name, not
 * by numeric id: Kosovo has none, and an id can repeat (see the Australia note in `worldMap`).
 */
const TERRITORY_ATLAS_NAME = {
  AX: 'Åland', AS: 'American Samoa', AI: 'Anguilla', AW: 'Aruba', BM: 'Bermuda', VG: 'British Virgin Is.',
  KY: 'Cayman Is.', CK: 'Cook Is.', CW: 'Curaçao', FK: 'Falkland Is.', FO: 'Faeroe Is.', PF: 'Fr. Polynesia',
  GL: 'Greenland', GU: 'Guam', GG: 'Guernsey', HK: 'Hong Kong', IM: 'Isle of Man', JE: 'Jersey', XK: 'Kosovo',
  MO: 'Macao', MS: 'Montserrat', NC: 'New Caledonia', NU: 'Niue', NF: 'Norfolk Island', MP: 'N. Mariana Is.',
  PN: 'Pitcairn Is.', PR: 'Puerto Rico', SX: 'Sint Maarten', BL: 'St-Barthélemy', SH: 'Saint Helena',
  MF: 'St-Martin', PM: 'St. Pierre and Miquelon', TW: 'Taiwan', TC: 'Turks and Caicos Is.',
  VI: 'U.S. Virgin Is.', WF: 'Wallis and Futuna Is.', EH: 'W. Sahara',
  // PL6: Antarctica, the whole feature, at the same scale and MIN_STEP as every other outline (owner D1).
  AQ: 'Antarctica',
};

/**
 * PL5: the territories the atlas draws inside another feature, carved out of it by [lon, lat] boxes
 * (`[lonMin, latMin, lonMax, latMax]`, as EXTENT_EXCLUDE). `from` is the atlas name of the feature.
 * The boxes are SPEC.md's, unchanged: each was checked against both atlas scales (every polygon it
 * takes is one of the territory's islands and nothing else). Svalbard's box ends at 81 N and starts
 * at 74 N, so Bear Island is in it and Norway's North Cape (71.2 N) is not; Jan Mayen's box lies
 * entirely in the sea west of Norway.
 */
const TERRITORY_CARVE = {
  BQ: { from: 'Netherlands', boxes: [[-69.2, 11.9, -67.9, 12.5], [-63.4, 17.2, -62.8, 17.7]] }, // Bonaire; Sint Eustatius and Saba
  CX: { from: 'Indian Ocean Ter.', boxes: [[105.0, -11.0, 106.5, -10.0]] },
  CC: { from: 'Indian Ocean Ter.', boxes: [[96.0, -13.0, 97.5, -11.5]] },
  GF: { from: 'France', boxes: [[-55, 1, -51, 6.5]] }, // the box EXTENT_EXCLUDE already uses
  GP: { from: 'France', boxes: [[-62.0, 15.7, -60.9, 16.6]] },
  MQ: { from: 'France', boxes: [[-61.3, 14.3, -60.7, 14.95]] },
  YT: { from: 'France', boxes: [[44.9, -13.1, 45.4, -12.5]] },
  RE: { from: 'France', boxes: [[55.0, -21.5, 56.0, -20.7]] },
  SJ: { from: 'Norway', boxes: [[9, 74, 35, 81], [-10, 70.5, -7, 71.5]] }, // Svalbard and Bear Island; Jan Mayen
};

// Before PL3 fifteen microstates and small island states were drawn pin-only. Since PL3a (owner
// 2026-12-26) every catalog country whose 1:50m rings survive MIN_STEP gets an outline: nine of the
// fifteen now do (AG GD LC LI MT PW SC TO VC). MC MV NR SM TV VA still vanish at this scale and keep
// their pin from the catalog.

// ─── Geometry ─────────────────────────────────────────────────────────────────────────────────

function fail(message) {
  console.error(`buildPlacesMap: ${message}`);
  process.exit(1);
}

/** Hundredths of a unit as text: `-12.34`, `.4`, `-.05`, `0`. The leading zero is dropped to save bytes. */
function hundredths(t) {
  if (t === 0) return '0';
  const s = (Math.abs(t) / 100).toString().replace(/^0\./, '.');
  return t < 0 ? `-${s}` : s;
}

/**
 * SVG path text for a GeoJSON object under `projection`: absolute `M` per ring, then relative `l`
 * steps between rounded points, `z` to close. Degenerate rings are dropped (see the header).
 */
function pathText(geo, projection, minStep) {
  const rings = [];
  let ring = null;
  const context = {
    moveTo(x, y) { ring = [[Math.round(x * 100), Math.round(y * 100)]]; },
    lineTo(x, y) {
      const p = [Math.round(x * 100), Math.round(y * 100)];
      const last = ring[ring.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) < minStep * 100) return;
      ring.push(p);
    },
    closePath() { if (ring) rings.push(ring); ring = null; },
    arc() {},
    beginPath() {},
  };
  geoPath(projection, context)(geo);
  if (ring) rings.push(ring);
  let out = '';
  for (const r of rings) {
    if (r.length < 3) continue;
    out += `M${hundredths(r[0][0])},${hundredths(r[0][1])}l`;
    const steps = [];
    for (let i = 1; i < r.length; i++) steps.push(`${hundredths(r[i][0] - r[i - 1][0])},${hundredths(r[i][1] - r[i - 1][1])}`);
    out += `${steps.join(' ')}z`;
  }
  return out;
}

/** The [lon, lat] box of a geometry's rings, `null` for one that spans the antimeridian (more than 180° wide). */
function lonLatBox(geometry) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const poly of polygonsOf(geometry)) {
    for (const [x, y] of poly[0]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  return x1 - x0 > 180 ? null : [x0, y0, x1, y1];
}

/** Degrees of slack round a 1:110m extent before a 1:50m piece counts as lying outside it. */
const EXTENT_SLACK = 1;

/**
 * Overseas pieces that the 1:110m atlas draws INSIDE a catalog country's feature, as [lon, lat] boxes
 * to leave out of that country's extent. Without this, 1:110m France includes French Guiana, its box
 * spans the Atlantic, and the 1:50m French Guiana stays in France's outline: anyone with France
 * ticked got French Guiana filled too (owner 2026-12-28). Left out of the extent, the 1:50m piece
 * lies outside it and is drawn as unkeyed otherLand, like Réunion and the Antilles.
 */
const EXTENT_EXCLUDE = {
  FR: [[-55, 1, -51, 6.5]], // French Guiana
};

/** A 1:110m feature's geometry without the polygons that lie wholly inside one of `boxes`. */
function withoutBoxes(geometry, boxes) {
  if (!boxes) return geometry;
  const inside = (poly) => {
    const b = lonLatBox({ type: 'Polygon', coordinates: poly });
    return b && boxes.some(([x0, y0, x1, y1]) => b[0] >= x0 && b[1] >= y0 && b[2] <= x1 && b[3] <= y1);
  };
  const polys = polygonsOf(geometry);
  const kept = polys.filter((p) => !inside(p));
  if (kept.length === polys.length) fail(`EXTENT_EXCLUDE box matched no 1:110m polygon`);
  return { type: 'MultiPolygon', coordinates: kept };
}

/** Whether a polygon's whole [lon, lat] box lies inside one of `boxes` (the rule of `withoutBoxes`). */
function polygonInBoxes(poly, boxes) {
  const b = lonLatBox({ type: 'Polygon', coordinates: poly });
  return !!b && boxes.some(([x0, y0, x1, y1]) => b[0] >= x0 && b[1] >= y0 && b[2] <= x1 && b[3] <= y1);
}

/**
 * PL5: the atlas features with every territory of TERRITORY_CARVE cut out of its parent. Returns the
 * features with each parent replaced by what is left of it (dropped when nothing is), and the carved
 * pieces per territory code, as features of their own. Fails on a parent the atlas lacks, a box that
 * takes nothing, a polygon two territories claim, and a catalog country emptied by its carves.
 */
function carveTerritories(features, countryNames) {
  const carved = new Map();
  const byParent = new Map();
  for (const [code, { from, boxes }] of Object.entries(TERRITORY_CARVE)) {
    byParent.set(from, [...(byParent.get(from) ?? []), [code, boxes]]);
  }
  const out = [];
  for (const f of features) {
    const cuts = byParent.get(f.properties.name);
    if (!cuts) { out.push(f); continue; }
    byParent.delete(f.properties.name);
    let rest = polygonsOf(f.geometry);
    for (const [code, boxes] of cuts) {
      const mine = rest.filter((p) => polygonInBoxes(p, boxes));
      if (!mine.length) fail(`the carve boxes of ${code} match no polygon of ${f.properties.name}`);
      rest = rest.filter((p) => !mine.includes(p));
      carved.set(code, { type: 'Feature', id: undefined, properties: { name: f.properties.name }, geometry: { type: 'MultiPolygon', coordinates: mine } });
    }
    if (!rest.length && countryNames.has(f.properties.name)) fail(`the territory carves empty the country ${f.properties.name}`);
    if (rest.length) out.push({ ...f, geometry: { type: 'MultiPolygon', coordinates: rest } });
  }
  if (byParent.size) fail(`no atlas feature named ${[...byParent.keys()].join(', ')} to carve from`);
  return { features: out, carved };
}

/**
 * A 1:50m country split into the polygons that touch its 1:110m extent (padded by `EXTENT_SLACK`) and
 * those that lie wholly outside it. A `null` extent (antimeridian) keeps everything.
 */
function splitByExtent(f, box) {
  if (!box) return { kept: f, away: null };
  const touches = (poly) => {
    const b = lonLatBox({ type: 'Polygon', coordinates: poly });
    return !b || (b[0] <= box[2] + EXTENT_SLACK && b[2] >= box[0] - EXTENT_SLACK && b[1] <= box[3] + EXTENT_SLACK && b[3] >= box[1] - EXTENT_SLACK);
  };
  const polys = polygonsOf(f.geometry);
  const near = polys.filter(touches);
  const far = polys.filter((p) => !touches(p));
  if (!far.length || !near.length) return { kept: f, away: null };
  const piece = (coordinates) => ({ type: 'Feature', id: f.id, properties: f.properties, geometry: { type: 'MultiPolygon', coordinates } });
  return { kept: piece(near), away: piece(far) };
}

/** A planar point-in-ring test on [lon, lat] rings; orientation-independent (even-odd). */
function inRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function polygonsOf(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

/** Whether [lon, lat] lies inside any polygon of the geometry (outer ring, not in a hole). */
function contains(geometry, lon, lat) {
  return polygonsOf(geometry).some(([outer, ...holes]) => inRing(lon, lat, outer) && !holes.some((h) => inRing(lon, lat, h)));
}

/** Approximate distance in km from [lon, lat] to the nearest edge of the geometry (equirectangular). */
function kmToEdge(geometry, lon, lat) {
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180);
  const ky = 110.57;
  let best = Infinity;
  for (const poly of polygonsOf(geometry)) {
    for (const ring of poly) {
      for (let i = 1; i < ring.length; i++) {
        const ax = (ring[i - 1][0] - lon) * kx, ay = (ring[i - 1][1] - lat) * ky;
        const bx = (ring[i][0] - lon) * kx, by = (ring[i][1] - lat) * ky;
        const dx = bx - ax, dy = by - ay;
        const len = dx * dx + dy * dy;
        const t = len === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len));
        best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
      }
    }
  }
  return best;
}

// ─── The two maps ─────────────────────────────────────────────────────────────────────────────

function worldMap() {
  // The frame (see the header): scale and translate fitted to the 1:110m land without Antarctica, as
  // before PL3, so no outline, pin anchor or city moves in map units. Nothing of 1:110m is drawn. The
  // height is NOT taken from this land any more: it is set below from the 1:50m Antarctica (PL6).
  const topo110 = require('world-atlas/countries-110m.json');
  const frameLand = feature(topo110, topo110.objects.countries).features.filter((f) => f.properties.name !== 'Antarctica');
  const projection = geoEqualEarth().fitWidth(WIDTH - 2 * PAD, { type: 'FeatureCollection', features: frameLand });
  const [tx, ty] = projection.translate();
  projection.translate([tx + PAD, ty + PAD]);
  const [[, y0]] = geoPath(projection).bounds({ type: 'FeatureCollection', features: frameLand });
  if (Math.abs(y0 - PAD) > 1) fail(`world map top is ${y0}, expected ${PAD}`);

  const topo = require('world-atlas/countries-50m.json');
  const atlas = feature(topo, topo.objects.countries).features;
  // PL5: the territories first. A carved one leaves its parent here, before anything below reads the
  // parent, so the piece can never also land in the country's outline or in otherLand (see the header).
  const countryNames = new Set(PLACE_COUNTRIES.map((c) => ATLAS_NAME[c.code] ?? c.name));
  const { features: all, carved } = carveTerritories(atlas, countryNames);
  const territoryFeatures = new Map(carved);
  const ownTerritory = new Set();
  for (const t of PLACE_TERRITORIES) {
    if (TERRITORY_CARVE[t.code]) continue;
    const name = TERRITORY_ATLAS_NAME[t.code];
    if (!name) fail(`territory ${t.code} is in neither TERRITORY_ATLAS_NAME nor TERRITORY_CARVE`);
    const same = all.filter((f) => f.properties.name === name);
    if (same.length !== 1) fail(`territory ${t.code}: ${same.length} 1:50m features named "${name}", expected 1`);
    territoryFeatures.set(t.code, same[0]);
    ownTerritory.add(same[0]);
  }
  const territoryCodes = new Set(PLACE_TERRITORIES.map((t) => t.code));
  for (const code of [...Object.keys(TERRITORY_ATLAS_NAME), ...Object.keys(TERRITORY_CARVE)]) {
    if (!territoryCodes.has(code)) fail(`${code} is in a territory table but not in PLACE_TERRITORIES`);
  }
  const wanted = new Map(PLACE_COUNTRIES.map((c) => [ISO_NUMERIC[c.code], c]));
  if (wanted.size !== PLACE_COUNTRIES.length || PLACE_COUNTRIES.some((c) => !ISO_NUMERIC[c.code])) fail('ISO_NUMERIC does not cover the Countries catalog one to one');
  // A numeric id can repeat in the finer atlases (036 is Australia and also the Ashmore and Cartier
  // Islands), so a catalog country takes the feature of its id whose name is the expected one; an id
  // that names no expected country is a wrong table entry and fails the run.
  const byId = new Map();
  for (const [id, c] of wanted) {
    const same = all.filter((f) => f.id === id);
    if (!same.length) continue;
    const f = same.find((g) => g.properties.name === (ATLAS_NAME[c.code] ?? c.name));
    if (!f) fail(`atlas id ${id} is "${same.map((g) => g.properties.name).join('", "')}", expected ${c.code} ${c.name}`);
    byId.set(id, f);
  }
  // Pieces of a country that 1:110m did not draw at all and that lie far outside its 1:110m extent
  // (France's Réunion and the Antilles, the Caribbean Netherlands and the like) are drawn, but as part
  // of the unkeyed otherLand rather than the country's outline. Kept in the outline they would stretch
  // the country's box across an ocean, and the PL1-U2 box tests, which PL3 does not change, rely on a
  // country's box being about where it was: a swapped latitude and longitude must still land outside
  // France's. A country 1:110m does not draw keeps every piece. See `splitByExtent`.
  const extent110 = new Map();
  const excludeById = new Map(Object.entries(EXTENT_EXCLUDE).map(([code, boxes]) => [ISO_NUMERIC[code], boxes]));
  for (const f of feature(topo110, topo110.objects.countries).features) {
    if (f.id !== undefined && !extent110.has(f.id)) extent110.set(f.id, lonLatBox(withoutBoxes(f.geometry, excludeById.get(f.id))));
  }
  const detached = [];
  for (const [id, f] of byId) {
    const box = extent110.get(id);
    if (!box) continue;
    const { kept, away } = splitByExtent(f, box);
    byId.set(id, kept);
    if (away) detached.push(away);
  }
  // PL6: Antarctica is a territory outline now (TERRITORY_ATLAS_NAME.AQ), so it is in `ownTerritory`
  // and never reaches otherLand below. It is the lowest land, and the frame ends PAD units under it,
  // rounded up once. The guard checks that no other land reaches lower, which would mean the frame cut it.
  const land = all;
  const antarctica = territoryFeatures.get('AQ');
  if (!antarctica) fail('no 1:50m Antarctica feature for the territory AQ');
  const bottom = geoPath(projection).bounds(antarctica)[1][1];
  const height = Math.ceil(bottom + PAD);
  const landBottom = geoPath(projection).bounds({ type: 'FeatureCollection', features: land })[1][1];
  if (landBottom > bottom) fail(`the 1:50m land reaches ${landBottom}, below Antarctica's ${bottom}`);
  const outlines = {};
  for (const c of PLACE_COUNTRIES) {
    // Islets below MIN_STEP at this scale still vanish, and such a country keeps its pin from the catalog.
    const f = byId.get(ISO_NUMERIC[c.code]);
    if (!f) continue;
    const d = pathText(f, projection, MIN_STEP.world);
    if (d) outlines[c.code] = d;
  }
  // PL5: a territory's outline, or nothing when every ring falls under MIN_STEP (pin-only).
  const territoryOutlined = [];
  const territoryPinOnly = [];
  for (const t of PLACE_TERRITORIES) {
    const d = pathText(territoryFeatures.get(t.code), projection, MIN_STEP.world);
    if (d) { outlines[t.code] = d; territoryOutlined.push(t.code); } else territoryPinOnly.push(t.code);
  }
  // Unkeyed: land no country takes and no territory takes. A pin-only territory's feature is left out
  // too: its rings vanish under MIN_STEP either way, and it belongs to no unkeyed land.
  const unkeyed = land.filter((f) => !wanted.has(f.id) && !ownTerritory.has(f));
  const other = [...unkeyed, ...detached];
  const otherLand = pathText({ type: 'FeatureCollection', features: other }, projection, MIN_STEP.world);
  return {
    projection,
    params: { scale: projection.scale(), translate: projection.translate() },
    width: WIDTH, height, outlines, otherLand,
    otherNames: unkeyed.map((f) => f.properties.name).sort(),
    detachedNames: detached.map((f) => f.properties.name).sort(),
    territoryOutlined: territoryOutlined.sort(byCode),
    territoryPinOnly: territoryPinOnly.sort(byCode),
  };
}

function usMap() {
  const topo = require('us-atlas/states-10m.json');
  const all = feature(topo, topo.objects.states).features;
  const byId = new Map(all.map((f) => [f.id, f]));
  const states = [];
  for (const s of PLACE_STATES) {
    const f = byId.get(FIPS[s.code]);
    if (!f) fail(`no atlas outline for ${s.code}`);
    if (f.properties.name !== s.name) fail(`atlas FIPS ${FIPS[s.code]} is "${f.properties.name}", expected ${s.name}`);
    states.push([s.code, f]);
  }
  const fc = { type: 'FeatureCollection', features: states.map(([, f]) => f) };
  const projection = geoAlbersUsa().fitWidth(WIDTH - 2 * PAD, fc);
  const [tx, ty] = projection.translate();
  projection.translate([tx + PAD, ty + PAD]);
  const [[, y0], [, y1]] = geoPath(projection).bounds(fc);
  const height = Math.ceil(y1 + PAD);
  if (Math.abs(y0 - PAD) > 1) fail(`US map top is ${y0}, expected ${PAD}`);
  const outlines = {};
  for (const [code, f] of states) {
    const d = pathText(f, projection, MIN_STEP.us);
    if (!d) fail(`the outline of ${code} came out empty`);
    outlines[code] = d;
  }
  return { projection, params: { scale: projection.scale(), translate: projection.translate() }, width: WIDTH, height, outlines, states };
}

/** The hand-written runtime projection must agree with d3's for every catalog point. */
function crossCheck(world, us) {
  let worst = 0;
  for (const c of [...PLACE_COUNTRIES, ...PLACE_TERRITORIES]) {
    const a = world.projection([c.lon, c.lat]);
    const b = projectWorld(world.params, c.lat, c.lon);
    worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  const usPoints = [...PLACE_STATES, ...PLACE_PARKS];
  for (const p of usPoints) {
    const a = us.projection([p.lon, p.lat]);
    const b = projectUs(us.params, p.lat, p.lon);
    if ((a === null) !== (b === null)) fail(`projectUs and d3 disagree on whether ${p.code} is on the map`);
    if (a && b) worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  if (worst > 1e-3) fail(`the runtime projection differs from d3-geo by ${worst} units`);
  return worst;
}

const num = (n) => Number(n.toFixed(6));

function moduleText({ name, constName, source, view, map, extraDoc, extra }) {
  const keys = Object.keys(map.outlines).sort();
  const lines = [
    `// GENERATED by apps/web/scripts/buildPlacesMap.mjs from ${source}. DO NOT EDIT BY HAND:`,
    '// acceptance #6 (`node apps/web/scripts/buildPlacesMap.mjs --check`) regenerates this file and fails',
    '// on any difference. Projected SVG path text, a hundredth of a unit, relative steps; see the generator.',
    ...extraDoc.map((l) => `// ${l}`),
    '',
    "import type { PlaceMapGeometry } from './geometry';",
    '',
    `export const ${constName}: PlaceMapGeometry = {`,
    `  view: '${view}',`,
    `  width: ${map.width},`,
    `  height: ${map.height},`,
    `  viewBox: '0 0 ${map.width} ${map.height}',`,
    `  projection: { scale: ${num(map.params.scale)}, translate: [${num(map.params.translate[0])}, ${num(map.params.translate[1])}] },`,
    '  outlines: {',
    ...keys.map((k) => `    ${k}: '${map.outlines[k]}',`),
    '  },',
    ...extra,
    '};',
    '',
  ];
  void name;
  return lines.join('\n');
}

function build() {
  const world = worldMap();
  const us = usMap();
  // The projection parameters are written rounded to six decimals; project with exactly those.
  world.params = { scale: num(world.params.scale), translate: world.params.translate.map(num) };
  us.params = { scale: num(us.params.scale), translate: us.params.translate.map(num) };
  world.projection.scale(world.params.scale).translate(world.params.translate);
  us.projection.scale(us.params.scale).translate(us.params.translate);
  const worst = crossCheck(world, us);
  const worldText = moduleText({
    name: 'world', constName: 'mapWorld', view: 'world',
    source: 'world-atlas countries-50m.json (Natural Earth 1:50m, public domain), Equal Earth projection',
    map: world,
    extraDoc: [
      'The frame (scale, translate) is fitted to the land of the 1:110m atlas without Antarctica, as before PL3; since PL6 the',
      `height ends ${PAD} units below the 1:50m Antarctica (outline AQ), so the map grows downward only (height ${world.height}).`,
      `Land not in the Countries catalog, drawn unkeyed as otherLand: ${world.otherNames.join(', ')}.`,
      `Also in otherLand, the pieces lying outside their country's 1:110m extent, of: ${world.detachedNames.join(', ')}.`,
      `Territory outlines (PL5), ${world.territoryOutlined.length}: ${world.territoryOutlined.join(' ')}.`,
      `Territories pin-only (no ring survives MIN_STEP), ${world.territoryPinOnly.length}: ${world.territoryPinOnly.join(' ')}.`,
    ],
    extra: [`  otherLand: '${world.otherLand}',`],
  });
  const usText = moduleText({
    name: 'us', constName: 'mapUs', view: 'us',
    source: 'us-atlas states-10m.json (US Census 2017 cartographic boundaries 1:10m, public domain), d3 Albers USA',
    map: us,
    extraDoc: ['The 50 states and DC only; Alaska and Hawaii in the Albers USA insets; no territory is drawn.'],
    extra: [],
  });
  const extract = readExtract();
  const worldCities = cityLevels('world', extract, world);
  const usCities = cityLevels('us', extract, us);
  const worldCitiesText = cityModuleText('mapWorldCities', 'world', 'every city of the extract, Equal Earth projection with the mapWorld.ts parameters', worldCities);
  const usCitiesText = cityModuleText('mapUsCities', 'us', "the extract's US cities that d3 Albers USA puts on the map, with the mapUs.ts parameters", usCities);
  const cityList = cityListRecords(extract, us);
  const cityListText = cityListModuleText(cityList);
  return { world, us, worldText, usText, worst, worldCities, usCities, worldCitiesText, usCitiesText, cityList, cityListText };
}

// ─── Cities (PL3) ─────────────────────────────────────────────────────────────────────────────

/**
 * Natural Earth writes `-99` for the ISO code of a place in a country without one. The extract maps
 * the two that occur among the kept records to a code, so every record has two capital letters:
 * Kosovo to `XK` (the code in common use, which Natural Earth itself gives Kosovo elsewhere) and
 * Somaliland to `SO`, its sovereign state in Natural Earth (SPEC-PL3 A1). Any other `-99` fails the
 * extract, so a new one is looked at rather than guessed.
 */
const MINUS_99_ISO = { Kosovo: 'XK', Somaliland: 'SO' };

const byCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** --extract-cities: the committed extract from a raw `ne_10m_populated_places_simple.geojson`. */
function extractCities(rawPath) {
  const raw = JSON.parse(readFileSync(rawPath, 'utf8'));
  const features = raw?.features;
  if (!Array.isArray(features)) fail(`${rawPath} is not a GeoJSON FeatureCollection`);
  for (const k of ['name', 'iso_a2', 'pop_max', 'adm0cap', 'adm0name']) {
    if (!features.every((f) => f?.properties && k in f.properties)) fail(`a feature of ${rawPath} has no "${k}"`);
  }
  const r4 = (n) => Number(n.toFixed(4));
  const out = [];
  for (const f of features) {
    const p = f.properties;
    if (!(p.pop_max >= 100000 || p.adm0cap === 1)) continue;
    let iso = p.iso_a2;
    if (iso === '-99') {
      iso = MINUS_99_ISO[p.adm0name];
      if (!iso) fail(`${p.name} has iso_a2 -99 in "${p.adm0name}", which has no entry in MINUS_99_ISO`);
    }
    if (!/^[A-Z]{2}$/.test(iso)) fail(`${p.name} has iso_a2 "${iso}"`);
    // The point's own geometry, which is where the catalog's capitals were taken from.
    const [lon, lat] = f.geometry?.type === 'Point' ? f.geometry.coordinates : [NaN, NaN];
    if (!(Math.abs(lon) <= 180 && Math.abs(lat) <= 90)) fail(`${p.name} has no usable point`);
    if (!Number.isInteger(p.pop_max) || p.pop_max < 0) fail(`${p.name} has pop_max ${p.pop_max}`);
    if (typeof p.name !== 'string' || !p.name) fail('a kept feature has no name');
    out.push({ name: p.name, iso, lon: r4(lon), lat: r4(lat), pop: p.pop_max, cap: p.adm0cap === 1 ? 1 : 0 });
  }
  out.sort((a, b) => byCode(a.iso, b.iso) || byCode(a.name, b.name) || a.lon - b.lon);
  const keys = new Set(out.map((r) => `${r.name} ${r.lon} ${r.lat}`));
  if (keys.size !== out.length) fail('two kept records share a name and a point');
  return `${JSON.stringify(out)}\n`;
}

function readExtract() {
  return JSON.parse(readFileSync(CITIES_EXTRACT, 'utf8'));
}

/** A capital counts as a city of at least this many people, so every capital shows early (D7). */
const CAPITAL_FLOOR = 2000000;
/** The last rank of each of the first three levels, per view (SPEC-PL3 A1); later ranks are level 4. */
const RANK_LEVELS = { world: [60, 300, 900], us: [15, 60, 180] };

const hundredth = (n) => Math.round(n * 100) / 100;

/** The cities of one view, projected, ranked and thinned (see the header). */
function cityLevels(view, extract, map) {
  const runtime = view === 'us' ? projectUs : projectWorld;
  const candidates = [];
  let worst = 0;
  for (const r of extract) {
    if (view === 'us' && r.iso !== 'US') continue;
    const a = map.projection([r.lon, r.lat]);
    const b = runtime(map.params, r.lat, r.lon);
    if ((a === null) !== (b === null)) fail(`the runtime projection and d3 disagree on whether ${r.name} is on the ${view} map`);
    if (a === null) continue; // outside Albers USA's three parts: not on the map, never at 0,0
    worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1]));
    candidates.push({ name: r.name, lon: r.lon, x: hundredth(a[0]), y: hundredth(a[1]), importance: r.cap === 1 ? Math.max(r.pop, CAPITAL_FLOOR) : r.pop });
  }
  if (worst > 1e-3) fail(`the runtime projection differs from d3-geo by ${worst} units for a ${view} city`);
  candidates.sort((a, b) => b.importance - a.importance || byCode(a.name, b.name) || a.lon - b.lon);
  const [l1, l2, l3] = RANK_LEVELS[view];
  candidates.forEach((c, i) => { c.minLevel = i < l1 ? 1 : i < l2 ? 2 : i < l3 ? 3 : 4; });
  const placed = placeCities(candidates, CITY_ZOOMS);
  // By level, then in rank order: the order placeCities kept within each level.
  return [1, 2, 3, 4].flatMap((level) => placed.filter((c) => c.level === level));
}

function cityModuleText(constName, view, what, cities) {
  const counts = [1, 2, 3, 4].map((u) => cities.filter((c) => c.level <= u).length);
  return [
    `// GENERATED by apps/web/scripts/buildPlacesMap.mjs from apps/web/scripts/data/naturalEarthCities.json`,
    '// (Natural Earth populated places, public domain; see lib/places/SOURCES.md). DO NOT EDIT BY HAND:',
    '// `node apps/web/scripts/buildPlacesMap.mjs --check` regenerates this file and fails on any difference.',
    `// Holds ${what}.`,
    '// Each city is [name, x, y, level, importance]: map units rounded once to a hundredth, the level it',
    '// first shows at (1 to 4), and its population with a capital counted as at least the capital floor.',
    '// By level, then by descending importance.',
    `// Cumulative cities by level 1 to 4: ${counts.join(', ')}. Read on the server only, by PlacesMap.`,
    '',
    "import type { PlaceMapCities } from './geometry';",
    '',
    `export const ${constName}: PlaceMapCities = {`,
    `  view: '${view}',`,
    '  cities: [',
    ...cities.map((c) => `    [${JSON.stringify(c.name)}, ${c.x}, ${c.y}, ${c.level}, ${c.importance}],`),
    '  ],',
    '};',
    '',
  ].join('\n');
}

// ─── The city list (PL4) ──────────────────────────────────────────────────────────────────────

/**
 * How far, in km, a US record's point may lie outside every state outline and still be given the
 * nearest state. Natural Earth puts a harbour city's point on its waterfront, which a 1:10m outline
 * can miss by a few km; 15 km is well under the distance between two states' cities and catches them.
 */
const STATE_SNAP_KM = 15;

/**
 * The name as the contract's `normalizePlanName` writes it: NFC, white-space runs to one space, trimmed.
 * Invisible format characters (Unicode Cf) are removed first: the extract writes both Granadas with a
 * trailing left-to-right mark, which the contract refuses in a typed name and which no one could type
 * to match. Any other control or unassigned character fails the run.
 */
function normaliseCityName(raw) {
  const visible = raw.replace(new RegExp('\\p{Cf}', 'gu'), '');
  if (new RegExp('\\p{C}', 'u').test(visible)) return null;
  const name = visible.normalize('NFC').replace(new RegExp('\\p{White_Space}+', 'gu'), ' ').replace(/^ | $/g, '');
  return name === '' || Array.from(name).length > 60 ? null : name;
}

/**
 * Degrees times 100 rounded half away from zero, from the DECIMAL TEXT of the number, negative zero
 * as 0: the same arithmetic as the contract's `cityListKey` (PL4-L1 compares them on every record).
 */
function keyHundredths(degrees) {
  const magnitude = Math.abs(degrees);
  const text = String(magnitude);
  let scaled;
  if (text.includes('e')) {
    scaled = Math.round(magnitude * 100);
  } else {
    const [whole = '0', fraction = ''] = text.split('.');
    const padded = `${fraction}000`;
    scaled = Number(whole) * 100 + Number(padded.slice(0, 2));
    if (padded.charAt(2) >= '5') scaled += 1;
  }
  return degrees < 0 && scaled !== 0 ? -scaled : scaled;
}

/** The records of the city list, with the US state derivation's counts (see the header). */
function cityListRecords(extract, us) {
  const countries = new Set(PLACE_COUNTRIES.map((c) => c.code));
  const territories = new Set(PLACE_TERRITORIES.map((t) => t.code));
  const records = [];
  let territoryKept = 0;
  let usKept = 0;
  let usDropped = 0;
  let usSnapped = 0;
  for (const r of extract) {
    const name = normaliseCityName(r.name);
    if (name === null) fail(`the extract's name "${r.name}" does not normalise to a city name`);
    let parentKind;
    let code;
    if (r.iso === 'US') {
      const inside = us.states.filter(([, f]) => contains(f.geometry, r.lon, r.lat));
      if (inside.length > 1) fail(`${name} lies inside ${inside.length} state outlines`);
      if (inside.length === 1) {
        code = inside[0][0];
      } else {
        let best = null;
        for (const [stateCode, f] of us.states) {
          const km = kmToEdge(f.geometry, r.lon, r.lat);
          if (km <= STATE_SNAP_KM && (best === null || km < best.km)) best = { code: stateCode, km };
        }
        if (best === null) { usDropped += 1; continue; }
        code = best.code;
        usSnapped += 1;
      }
      parentKind = 'state';
      usKept += 1;
    } else if (countries.has(r.iso)) {
      parentKind = 'country';
      code = r.iso;
    } else if (territories.has(r.iso)) {
      // PL5: a city of a territory (San Juan, Hong Kong, Nuuk, Papeete), keyed `t:`. Territory and
      // country codes are disjoint, so no record moves between the two branches.
      parentKind = 'territory';
      code = r.iso;
      territoryKept += 1;
    } else {
      continue; // a parent the catalog does not have: not offered
    }
    const key = `${{ country: 'c', state: 's', territory: 't' }[parentKind]}:${code}:${keyHundredths(r.lat)}:${keyHundredths(r.lon)}`;
    records.push({ key, name, lat: r.lat, lon: r.lon, pop: r.pop });
  }
  records.sort((a, b) => byCode(a.key, b.key));
  for (let i = 1; i < records.length; i++) {
    if (records[i].key === records[i - 1].key) fail(`two city list records share the key ${records[i].key}`);
  }
  return { records, usKept, usDropped, usSnapped, territoryKept };
}

/**
 * The fixed functions of `lib/places/cityList.ts`, emitted after the data. Kept here, not in a second
 * hand-written module, so the city list is one generated server-only file the `--check` covers.
 */
const CITY_LIST_CODE = `
/** One bundled city: the list key (SPEC.md R3), the normalised name, the parent, the extract's coordinates, the population. */
export interface BundledCity {
  key: string;
  name: string;
  parentKind: CityParentKind;
  code: string;
  lat: number;
  lon: number;
  pop: number;
}

/**
 * A name folded for comparison (SPEC.md R5, R10): NFKD, combining marks removed, lower case, runs of white space to one
 * space, trimmed. "Zürich" and "zurich " fold alike. The search, the typed-name match and the geocoder's name check all use
 * this one function.
 */
export function foldCityName(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(new RegExp('\\\\p{M}', 'gu'), '')
    .toLowerCase()
    .replace(new RegExp('\\\\p{White_Space}+', 'gu'), ' ')
    .replace(/^ | $/g, '');
}

/** Every bundled city, in key order. */
export const CITY_LIST: readonly BundledCity[] = ROWS.map(([key, name, lat, lon, pop]) => ({
  key, name, parentKind: key.charAt(0) === 'c' ? 'country' : key.charAt(0) === 's' ? 'state' : 'territory', code: key.slice(2, 4), lat, lon, pop,
}));

const BY_KEY = new Map(CITY_LIST.map((c) => [c.key, c]));
const FOLDED = CITY_LIST.map((c) => foldCityName(c.name));

/** The bundled city of a list key, or undefined for a key the list does not hold. */
export function cityByKey(key: string): BundledCity | undefined {
  return BY_KEY.get(key);
}

/**
 * The bundled city a typed (parent, name) names (SPEC.md R6): the same parent and the same folded name. When several
 * records match, the highest population, then the lowest key. Undefined when none does.
 */
export function matchListedCity(parentKind: CityParentKind, code: string, name: string): BundledCity | undefined {
  const folded = foldCityName(name);
  let best: BundledCity | undefined;
  CITY_LIST.forEach((c, i) => {
    if (c.parentKind !== parentKind || c.code !== code || FOLDED[i] !== folded) return;
    if (best === undefined || c.pop > best.pop || (c.pop === best.pop && c.key < best.key)) best = c;
  });
  return best;
}

/**
 * The search (SPEC.md R5): the folded query as plain text (no pattern, so "(", "%" and "\\\\" are literal), names that
 * START with it before names that merely contain it, then population descending, then key ascending, at most
 * CITY_SEARCH_MAX_RESULTS. No coordinates and no population leave this function.
 */
export function searchCities(query: string): CitySearchResult[] {
  const q = foldCityName(query);
  if (q === '') return [];
  const hits: { c: BundledCity; rank: number }[] = [];
  CITY_LIST.forEach((c, i) => {
    const at = FOLDED[i].indexOf(q);
    if (at >= 0) hits.push({ c, rank: at === 0 ? 0 : 1 });
  });
  hits.sort((a, b) => a.rank - b.rank || b.c.pop - a.c.pop || (a.c.key < b.c.key ? -1 : a.c.key > b.c.key ? 1 : 0));
  const out: CitySearchResult[] = [];
  for (const { c } of hits) {
    if (out.length === CITY_SEARCH_MAX_RESULTS) break;
    const label = cityLabel(c);
    if (label === null) continue;
    out.push({ key: c.key, name: c.name, parentKind: c.parentKind, code: c.code, label });
  }
  return out;
}
`;

function cityListModuleText(list) {
  return [
    '// GENERATED by apps/web/scripts/buildPlacesMap.mjs from apps/web/scripts/data/naturalEarthCities.json',
    '// (Natural Earth populated places, public domain; see lib/places/SOURCES.md) and the us-atlas state outlines.',
    '// DO NOT EDIT BY HAND: `node apps/web/scripts/buildPlacesMap.mjs --check` regenerates this file and fails on any',
    '// difference. PL4 (plan/tasks/PL4-travel-cities/SPEC.md R3 to R6): the cities a travel item may name from the list.',
    '// SERVER ONLY: the search route and the item store read it; no client component may import it (acceptance #18).',
    `// ${list.records.length} records. US records: ${list.usKept} kept (${list.usSnapped} on the nearest state within ${STATE_SNAP_KM} km),`,
    `// ${list.usDropped} left out with no derivable state. Territory records (PL5, key letter t): ${list.territoryKept}.`,
    '// Each row is [key, name, lat, lon, population], in key order.',
    '',
    "import { CITY_SEARCH_MAX_RESULTS, cityLabel, type CityParentKind, type CitySearchResult } from '@b8/contracts/travelCities';",
    '',
    '/** How many US records of the extract were kept and left out (PL4-L4 bounds the share left out). */',
    `export const CITY_LIST_US_KEPT = ${list.usKept};`,
    `export const CITY_LIST_US_DROPPED = ${list.usDropped};`,
    '/** PL5: how many records name a territory as their parent (PL5-L5). */',
    `export const CITY_LIST_TERRITORY_KEPT = ${list.territoryKept};`,
    '',
    'const ROWS: readonly (readonly [key: string, name: string, lat: number, lon: number, pop: number])[] = [',
    ...list.records.map((r) => `  [${JSON.stringify(r.key)}, ${JSON.stringify(r.name)}, ${r.lat}, ${r.lon}, ${r.pop}],`),
    '];',
    CITY_LIST_CODE,
  ].join('\n');
}

/** --verify: every catalog point against the finest outlines the packages carry. */
function verify() {
  const w10 = require('world-atlas/countries-10m.json');
  const countries = feature(w10, w10.objects.countries).features;
  // The 1:10m atlas repeats id 036 (Australia, and the Ashmore and Cartier Islands); pick by name.
  const byIdName = (id, name) => countries.filter((f) => f.id === id).find((f) => !name || f.properties.name === name) ?? countries.find((f) => f.id === id);
  const usTopo = require('us-atlas/states-10m.json');
  const stateById = new Map(feature(usTopo, usTopo.objects.states).features.map((f) => [f.id, f]));
  const territory = { AS: '016', VI: '850' };
  const rows = [];
  for (const c of PLACE_COUNTRIES) {
    const f = byIdName(ISO_NUMERIC[c.code], ATLAS_NAME[c.code] ?? c.name);
    rows.push({ kind: 'country', code: c.code, inside: !!f && contains(f.geometry, c.lon, c.lat), km: f ? kmToEdge(f.geometry, c.lon, c.lat) : NaN, against: f ? `10m ${f.properties.name}` : 'none' });
  }
  for (const s of PLACE_STATES) {
    const f = stateById.get(FIPS[s.code]);
    rows.push({ kind: 'state', code: s.code, inside: contains(f.geometry, s.lon, s.lat), km: kmToEdge(f.geometry, s.lon, s.lat), against: `states-10m ${f.properties.name}` });
  }
  for (const p of PLACE_PARKS) {
    const primary = p.states[0];
    const f = FIPS[primary] ? stateById.get(FIPS[primary]) : byIdName(territory[primary]);
    rows.push({ kind: 'park', code: p.code, inside: contains(f.geometry, p.lon, p.lat), km: kmToEdge(f.geometry, p.lon, p.lat), against: `${primary} ${f.properties.name}` });
  }
  // PL5: a territory against its own 1:10m feature, or, when carved, against its 1:10m parent
  // restricted to the same carve boxes (so a point on the parent's mainland is still outside).
  for (const t of PLACE_TERRITORIES) {
    const carve = TERRITORY_CARVE[t.code];
    const name = carve ? carve.from : TERRITORY_ATLAS_NAME[t.code];
    const f = countries.find((g) => g.properties.name === name);
    if (!f) fail(`--verify: no 1:10m feature named "${name}" for territory ${t.code}`);
    const geometry = carve ? { type: 'MultiPolygon', coordinates: polygonsOf(f.geometry).filter((p) => polygonInBoxes(p, carve.boxes)) } : f.geometry;
    if (!polygonsOf(geometry).length) fail(`--verify: the carve boxes of ${t.code} match no 1:10m polygon of ${name}`);
    rows.push({ kind: 'territory', code: t.code, inside: contains(geometry, t.lon, t.lat), km: kmToEdge(geometry, t.lon, t.lat), against: `10m ${name}${carve ? ' (carve boxes)' : ''}` });
  }
  return rows;
}

/**
 * The points `--verify` may find outside their outline, each accepted at G1 (SPEC.md A3, A4) with
 * the reason. Anything else outside, or anything here found inside after a catalog change (the
 * list would then be stale), fails the run.
 */
const ACCEPTED_OUTSIDE = {
  'country DK': 'Copenhagen on the coast, about 0.1 km off a 1:10m outline',
  'country GD': "St. George's on the coast, under 1 km off a 1:10m outline",
  'country LR': 'Monrovia on the coast, under 1 km off a 1:10m outline',
  'country MH': 'Majuro atoll, about 1 km off a 1:10m outline',
  'country NR': 'Nauru coast, under 1 km off a 1:10m outline',
  'country SB': 'Honiara on the coast, under 1 km off a 1:10m outline',
  'country TO': "Nuku'alofa on the coast, under 2 km off a 1:10m outline",
  'country TV': 'Funafuti atoll, under 1 km off a 1:10m outline',
  'country VA': "the 1:10m Vatican polygon is degenerate (a line); the point is Natural Earth's Vatican City point",
  'park npsa': 'inside the NPS unit boundary; under 1 km off the Census American Samoa outline',
  'park bisc': 'inside the NPS unit boundary, which is mostly water; off the Census Florida shoreline',
  'park jeff': 'inside the NPS unit boundary on the river front; just off the Census Missouri outline',
  'park isro': 'inside the NPS unit boundary, an island in Lake Superior; off the Census Michigan outline',
  // PL5 A1d: each point is the main settlement's public coordinate, on a coast the 1:10m outline draws
  // a little inland; measured 0.2 to 2.1 km off at G1, and inside the territory's carve box or feature box.
  'territory AW': 'coastal capital just offshore of the 1:10m outline: Oranjestad',
  'territory CX': 'coastal capital just offshore of the 1:10m outline: Flying Fish Cove',
  'territory CC': 'coastal capital just offshore of the 1:10m outline: West Island',
  'territory GL': 'coastal capital just offshore of the 1:10m outline: Nuuk',
  'territory GP': 'coastal capital just offshore of the 1:10m outline: Basse-Terre',
  'territory JE': 'coastal capital just offshore of the 1:10m outline: St Helier',
  'territory YT': 'coastal capital just offshore of the 1:10m outline: Mamoudzou',
  'territory SJ': 'coastal capital just offshore of the 1:10m outline: Longyearbyen',
};

const mode = process.argv[2];
if (mode === '--verify') {
  const rows = verify();
  const outside = rows.filter((x) => !x.inside);
  for (const r of outside) {
    const why = ACCEPTED_OUTSIDE[`${r.kind} ${r.code}`];
    console.log(`${why ? 'ACCEPTED' : 'OUTSIDE'} ${r.kind} ${r.code} ${r.km.toFixed(1)} km from ${r.against}${why ? ` (${why})` : ''}`);
  }
  const by = (k) => rows.filter((r) => r.kind === k);
  for (const k of ['country', 'state', 'park', 'territory']) console.log(`${k}: ${by(k).length} checked, ${by(k).filter((r) => r.inside).length} inside`);
  const unexpected = outside.filter((r) => !ACCEPTED_OUTSIDE[`${r.kind} ${r.code}`]);
  const stale = Object.keys(ACCEPTED_OUTSIDE).filter((k) => !outside.some((r) => `${r.kind} ${r.code}` === k));
  if (unexpected.length || stale.length) {
    fail(`verify: ${unexpected.length} point(s) outside and not accepted, ${stale.length} accepted entr(ies) no longer outside: ${[...unexpected.map((r) => `${r.kind} ${r.code}`), ...stale].join(', ')}`);
  }
  console.log(`buildPlacesMap: verify OK, ${outside.length} accepted points outside their outline, none unexpected`);
  process.exit(0);
}

if (mode === '--extract-cities') {
  const rawPath = process.argv[3];
  if (!rawPath) fail('--extract-cities needs the path of the raw ne_10m_populated_places_simple.geojson');
  const text = extractCities(resolve(rawPath));
  writeFileSync(CITIES_EXTRACT, text);
  console.log(`buildPlacesMap: wrote scripts/data/naturalEarthCities.json (${JSON.parse(text).length} records, ${Buffer.byteLength(text)} bytes)`);
  process.exit(0);
}

const { world, us, worldText, usText, worst, worldCities, usCities, worldCitiesText, usCitiesText, cityList, cityListText } = build();
// SPEC.md asks for this count on every run: the US records left out of the city list for want of a state.
console.log(`buildPlacesMap: city list ${cityList.records.length} records; US records ${cityList.usKept} kept, ${cityList.usDropped} dropped with no derivable state (${cityList.usSnapped} placed on the nearest state within ${STATE_SNAP_KM} km); territory records ${cityList.territoryKept} kept`);
// PL5 (SPEC.md R5) asks for the territory outlines and the pin-only list on every run.
console.log(`buildPlacesMap: territory outlines ${world.territoryOutlined.length}: ${world.territoryOutlined.join(' ')}`);
console.log(`buildPlacesMap: territories pin-only ${world.territoryPinOnly.length}: ${world.territoryPinOnly.join(' ')}`);
const outputs = [
  ['lib/places/mapWorld.ts', WORLD_OUT, worldText],
  ['lib/places/mapUs.ts', US_OUT, usText],
  ['lib/places/mapWorldCities.ts', WORLD_CITIES_OUT, worldCitiesText],
  ['lib/places/mapUsCities.ts', US_CITIES_OUT, usCitiesText],
  ['lib/places/cityList.ts', CITY_LIST_OUT, cityListText],
];
const cityCounts = (cities) => [1, 2, 3, 4].map((u) => cities.filter((c) => c.level <= u).length).join('/');
if (mode === '--check') {
  const stale = outputs.filter(([, file, text]) => { try { return readFileSync(file, 'utf8') !== text; } catch { return true; } }).map(([name]) => name);
  if (stale.length) fail(`${stale.join(' and ')} differ from a fresh generation; rerun without --check and review the diff`);
  console.log(`buildPlacesMap: mapWorld.ts, mapUs.ts, mapWorldCities.ts, mapUsCities.ts and cityList.ts match a fresh generation (world ${Object.keys(world.outlines).length} outlines, US ${Object.keys(us.outlines).length}; cities by level world ${cityCounts(worldCities)}, US ${cityCounts(usCities)}; projection agreement ${worst.toExponential(1)})`);
} else {
  for (const [, file, text] of outputs) writeFileSync(file, text);
  console.log(`buildPlacesMap: wrote ${outputs.map(([name, , text]) => `${name} (${Buffer.byteLength(text)} bytes)`).join(', ')}; world ${Object.keys(world.outlines).length} outlines, US ${Object.keys(us.outlines).length}; cities by level world ${cityCounts(worldCities)}, US ${cityCounts(usCities)}`);
}
