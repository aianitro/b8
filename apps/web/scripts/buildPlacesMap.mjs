#!/usr/bin/env node
// Places (PL1) — THE MAP GENERATOR. Writes `lib/places/mapWorld.ts` and `lib/places/mapUs.ts`, the
// already-projected outline paths the /places map draws, from geometry that ships in four
// devDependencies of @b8/web (SPEC.md S10):
//
//   world-atlas      countries-110m.json   (ISC; Natural Earth 1:110m admin-0, public domain), and
//                    countries-50m.json for the catalog countries 1:110m does not draw (SPEC.md A3)
//   us-atlas         states-10m.json       (ISC; US Census 2017 cartographic boundaries 1:10m, public domain)
//   topojson-client  TopoJSON to GeoJSON   (ISC)
//   d3-geo           projections and path  (ISC)
//
//   node apps/web/scripts/buildPlacesMap.mjs            write both files
//   node apps/web/scripts/buildPlacesMap.mjs --check    regenerate in memory and compare byte for byte
//   node apps/web/scripts/buildPlacesMap.mjs --verify   check every catalog point against the outlines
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
// Path coordinates are rounded ONCE, here, to a tenth of a unit, as integer tenths: each point's
// absolute position is rounded first and the emitted value is the difference of two rounded
// positions, so relative commands never accumulate error. A point that rounds onto the previous one,
// or lies within MIN_STEP of it, is dropped; a ring left with fewer than three distinct points (an
// islet smaller than a pixel at this scale) is dropped; a place whose every ring is dropped simply has
// no outline and still gets its pin from the catalog's coordinates (SPEC.md "Null semantics").
//
// ─── WHAT EACH MAP HOLDS ───────────────────────────────────────────────────────────────────────
//
// World: one outline per Countries-catalog code, keyed by ISO alpha-2, from the 1:110m atlas; the 29
// small countries 1:110m leaves out (microstates and island states) are taken from the 1:50m atlas
// of the same package instead (SPEC.md A3), so they get an outline rather than a bare pin. The atlas
// keys by ISO numeric; the table below maps them, and the generator refuses to run if a mapped id
// names a different country. One country 1:110m does draw takes the 1:50m outline too, because the
// 1:110m one leaves out the island its catalog point is on (`FIFTY_M_INSTEAD`, with the reason). Land the catalog does not list (Greenland,
// Western Sahara, Taiwan, Kosovo and the like) is drawn as one unkeyed `otherLand` path so the map has
// no holes; Antarctica is left out so the map does not spend a fifth of its height on it.
// US: exactly the 50 states and DC, keyed by USPS code, Alaska and Hawaii in d3's insets; the
// territories in the atlas (PR, VI, GU, AS, MP) are not drawn.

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
const { projectWorld, projectUs } = await import(join(WEB, 'lib/places/projection.ts'));

const WORLD_OUT = join(WEB, 'lib/places/mapWorld.ts');
const US_OUT = join(WEB, 'lib/places/mapUs.ts');

/** The map is drawn in a 960-unit-wide box; the page scales the SVG to its container. */
const WIDTH = 960;
/** Room left of and right of the land, so a row of pins at a far-east or far-west place stays on the map. */
const PAD = 24;
/** Points closer than this to the previous emitted point are dropped (in map units). */
const MIN_STEP = { world: 0.6, us: 0.9 };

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
 * Countries that 1:110m DOES draw but draws without the island their catalog point is on, so the pin
 * would sit off the drawn outline. They take the 1:50m outline instead, as the 29 of A3 do.
 */
const FIFTY_M_INSTEAD = {
  VU: '1:110m draws only Espiritu Santo and Malekula; the catalog point, Port Vila, is on Efate',
};

// ─── Geometry ─────────────────────────────────────────────────────────────────────────────────

function fail(message) {
  console.error(`buildPlacesMap: ${message}`);
  process.exit(1);
}

/** A tenth of a unit as text: `-12.3`, `.4`, `-.4`, `0`. The leading zero is dropped to save bytes. */
function tenths(t) {
  if (t === 0) return '0';
  const s = (Math.abs(t) / 10).toString().replace(/^0\./, '.');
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
    moveTo(x, y) { ring = [[Math.round(x * 10), Math.round(y * 10)]]; },
    lineTo(x, y) {
      const p = [Math.round(x * 10), Math.round(y * 10)];
      const last = ring[ring.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) < minStep * 10) return;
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
    out += `M${tenths(r[0][0])},${tenths(r[0][1])}l`;
    const steps = [];
    for (let i = 1; i < r.length; i++) steps.push(`${tenths(r[i][0] - r[i - 1][0])},${tenths(r[i][1] - r[i - 1][1])}`);
    out += `${steps.join(' ')}z`;
  }
  return out;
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
  const topo = require('world-atlas/countries-110m.json');
  const all = feature(topo, topo.objects.countries).features;
  const byId = new Map();
  for (const f of all) if (f.id !== undefined) byId.set(f.id, f);
  const wanted = new Map(PLACE_COUNTRIES.map((c) => [ISO_NUMERIC[c.code], c]));
  if (wanted.size !== PLACE_COUNTRIES.length || PLACE_COUNTRIES.some((c) => !ISO_NUMERIC[c.code])) fail('ISO_NUMERIC does not cover the Countries catalog one to one');
  for (const [id, c] of wanted) {
    const f = byId.get(id);
    if (f && f.properties.name !== (ATLAS_NAME[c.code] ?? c.name)) fail(`atlas id ${id} is "${f.properties.name}", expected ${c.code} ${c.name}`);
  }
  const topo50 = require('world-atlas/countries-50m.json');
  const fill = new Map();
  for (const f of feature(topo50, topo50.objects.countries).features) if (f.id !== undefined && !fill.has(f.id)) fill.set(f.id, f);
  const land = all.filter((f) => f.properties.name !== 'Antarctica');
  const projection = geoEqualEarth().fitWidth(WIDTH - 2 * PAD, { type: 'FeatureCollection', features: land });
  const [tx, ty] = projection.translate();
  projection.translate([tx + PAD, ty + PAD]);
  const [[, y0], [, y1]] = geoPath(projection).bounds({ type: 'FeatureCollection', features: land });
  const height = Math.ceil(y1 + PAD);
  if (Math.abs(y0 - PAD) > 1) fail(`world map top is ${y0}, expected ${PAD}`);
  const outlines = {};
  for (const c of PLACE_COUNTRIES) {
    // 1:110m first; the 1:50m outline only where 1:110m has none (A3). Islets below MIN_STEP at
    // this scale still vanish, and such a country keeps its pin from the catalog.
    const f = (FIFTY_M_INSTEAD[c.code] ? undefined : byId.get(ISO_NUMERIC[c.code])) ?? fill.get(ISO_NUMERIC[c.code]);
    if (!f) continue;
    const d = pathText(f, projection, MIN_STEP.world);
    if (d) outlines[c.code] = d;
  }
  const other = land.filter((f) => !wanted.has(f.id));
  const otherLand = pathText({ type: 'FeatureCollection', features: other }, projection, MIN_STEP.world);
  return {
    projection,
    params: { scale: projection.scale(), translate: projection.translate() },
    width: WIDTH, height, outlines, otherLand,
    otherNames: other.map((f) => f.properties.name).sort(),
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
  return { projection, params: { scale: projection.scale(), translate: projection.translate() }, width: WIDTH, height, outlines };
}

/** The hand-written runtime projection must agree with d3's for every catalog point. */
function crossCheck(world, us) {
  let worst = 0;
  for (const c of PLACE_COUNTRIES) {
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
    '// on any difference. Projected SVG path text, a tenth of a unit, relative steps; see the generator.',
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
    source: 'world-atlas countries-110m.json, small countries from countries-50m.json (Natural Earth, public domain), Equal Earth projection',
    map: world,
    extraDoc: [`Land not in the Countries catalog, drawn unkeyed as otherLand: ${world.otherNames.join(', ')}.`],
    extra: [`  otherLand: '${world.otherLand}',`],
  });
  const usText = moduleText({
    name: 'us', constName: 'mapUs', view: 'us',
    source: 'us-atlas states-10m.json (US Census 2017 cartographic boundaries 1:10m, public domain), d3 Albers USA',
    map: us,
    extraDoc: ['The 50 states and DC only; Alaska and Hawaii in the Albers USA insets; no territory is drawn.'],
    extra: [],
  });
  return { world, us, worldText, usText, worst };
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
  for (const k of ['country', 'state', 'park']) console.log(`${k}: ${by(k).length} checked, ${by(k).filter((r) => r.inside).length} inside`);
  const unexpected = outside.filter((r) => !ACCEPTED_OUTSIDE[`${r.kind} ${r.code}`]);
  const stale = Object.keys(ACCEPTED_OUTSIDE).filter((k) => !outside.some((r) => `${r.kind} ${r.code}` === k));
  if (unexpected.length || stale.length) {
    fail(`verify: ${unexpected.length} point(s) outside and not accepted, ${stale.length} accepted entr(ies) no longer outside: ${[...unexpected.map((r) => `${r.kind} ${r.code}`), ...stale].join(', ')}`);
  }
  console.log(`buildPlacesMap: verify OK, ${outside.length} accepted points outside their outline, none unexpected`);
  process.exit(0);
}

const { world, us, worldText, usText, worst } = build();
if (mode === '--check') {
  const stale = [];
  if (readFileSync(WORLD_OUT, 'utf8') !== worldText) stale.push('lib/places/mapWorld.ts');
  if (readFileSync(US_OUT, 'utf8') !== usText) stale.push('lib/places/mapUs.ts');
  if (stale.length) fail(`${stale.join(' and ')} differ from a fresh generation; rerun without --check and review the diff`);
  console.log(`buildPlacesMap: both geometry files match a fresh generation (world ${Object.keys(world.outlines).length} outlines, US ${Object.keys(us.outlines).length}; projection agreement ${worst.toExponential(1)})`);
} else {
  writeFileSync(WORLD_OUT, worldText);
  writeFileSync(US_OUT, usText);
  console.log(`buildPlacesMap: wrote world (${Object.keys(world.outlines).length} outlines, ${worldText.length} bytes) and US (${Object.keys(us.outlines).length} outlines, ${usText.length} bytes)`);
}
