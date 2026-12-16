// Places (PL1) — the pin projection, at runtime, without a map library.
//
// The outlines were projected offline by `scripts/buildPlacesMap.mjs` with d3-geo, which may not be
// loaded by the server or the browser (SPEC.md S10, D2). A pin is placed from the catalog's lat/lon
// here, so this file re-states the arithmetic of the two projections the generator used, with the
// scale and translate the generator wrote into each geometry module:
//
//   World — Equal Earth (Šavrič, Patterson and Jenny, 2018), unrotated, the formula d3-geo uses.
//   US    — d3-geo's Albers USA composite: a conic equal-area projection of the lower 48 states, and
//           two smaller ones for the Alaska and Hawaii insets, each with its own clip box. A point
//           that falls in none of the three boxes is not on the map (`null`), which is how American
//           Samoa and the Virgin Islands get no pin (SPEC.md S9).
//
// THE TWO CANNOT DRIFT APART QUIETLY. The generator projects every catalog point both through d3-geo
// and through these functions and refuses to write the geometry if any pair differs by more than a
// thousandth of a unit; `placesMap.test.ts` repeats that comparison against d3-geo (a devDependency,
// fine in a test).
//
// THE ARGUMENT ORDER IS (lat, lon), the catalog's reading order, and the projection takes [lon, lat]
// inside. Swapping them puts a pin in the wrong place, which PL1-U2 catches against the outlines.
//
// Nothing here rounds: a pin's SVG attributes are rounded once, at render (SPEC.md "Rounding").
// Pure, and erasable-syntax-only TypeScript so the generator can import it with Node's type stripping.

import type { ProjectionParams } from './geometry';

const RAD = Math.PI / 180;

// ─── Equal Earth ─────────────────────────────────────────────────────────────────────────────

const A1 = 1.340264;
const A2 = -0.081106;
const A3 = 0.000893;
const A4 = 0.003796;
const M = Math.sqrt(3) / 2;

function equalEarthRaw(lambda: number, phi: number): [number, number] {
  const l = Math.asin(M * Math.sin(phi));
  const l2 = l * l;
  const l6 = l2 * l2 * l2;
  return [
    (lambda * Math.cos(l)) / (M * (A1 + 3 * A2 * l2 + l6 * (7 * A3 + 9 * A4 * l2))),
    l * (A1 + A2 * l2 + l6 * (A3 + A4 * l2)),
  ];
}

/** The world map position of (lat, lon) in map units. Every point on Earth is on this map. */
export function projectWorld(p: ProjectionParams, lat: number, lon: number): [number, number] {
  const [x, y] = equalEarthRaw(wrap(lon * RAD), lat * RAD);
  return [p.translate[0] + p.scale * x, p.translate[1] - p.scale * y];
}

// ─── Albers USA ──────────────────────────────────────────────────────────────────────────────

/** A longitude in radians brought into [-π, π], as d3's rotation does. */
function wrap(lambda: number): number {
  return Math.abs(lambda) > Math.PI ? lambda - Math.round(lambda / (2 * Math.PI)) * 2 * Math.PI : lambda;
}

interface Conic {
  /** Standard parallels, degrees. */
  parallels: [number, number];
  /** d3 `rotate([λ, 0])`, degrees. */
  rotate: number;
  /** d3 `center([λ, φ])`, degrees, in the rotated frame. */
  center: [number, number];
}

const LOWER_48: Conic = { parallels: [29.5, 45.5], rotate: 96, center: [-0.6, 38.7] };
const ALASKA: Conic = { parallels: [55, 65], rotate: 154, center: [-2, 58.5] };
const HAWAII: Conic = { parallels: [8, 18], rotate: 157, center: [-3, 19.9] };

function conicEqualAreaRaw(c: Conic): (lambda: number, phi: number) => [number, number] {
  const sy0 = Math.sin(c.parallels[0] * RAD);
  const n = (sy0 + Math.sin(c.parallels[1] * RAD)) / 2;
  const k = 1 + sy0 * (2 * n - sy0);
  const r0 = Math.sqrt(k) / n;
  return (lambda, phi) => {
    const r = Math.sqrt(k - 2 * n * Math.sin(phi)) / n;
    return [r * Math.sin(lambda * n), r0 - r * Math.cos(lambda * n)];
  };
}

/** One conic part at scale `k` with its centre placed at (tx, ty). */
function conicPoint(c: Conic, k: number, tx: number, ty: number, lat: number, lon: number): [number, number] {
  const raw = conicEqualAreaRaw(c);
  const [cx, cy] = raw(c.center[0] * RAD, c.center[1] * RAD);
  const [x, y] = raw(wrap((lon + c.rotate) * RAD), lat * RAD);
  return [tx + k * (x - cx), ty - k * (y - cy)];
}

const EPSILON = 1e-6;
const within = ([x, y]: [number, number], x0: number, y0: number, x1: number, y1: number) =>
  x0 <= x && x <= x1 && y0 <= y && y <= y1;

/**
 * The US map position of (lat, lon) in map units, or `null` when the point lies in none of the three
 * parts (lower 48, Alaska inset, Hawaii inset): the same answer `geoAlbersUsa` gives.
 */
export function projectUs(p: ProjectionParams, lat: number, lon: number): [number, number] | null {
  const k = p.scale;
  const [x, y] = p.translate;
  const lower = conicPoint(LOWER_48, k, x, y, lat, lon);
  if (within(lower, x - 0.455 * k, y - 0.238 * k, x + 0.455 * k, y + 0.238 * k)) return lower;
  const alaska = conicPoint(ALASKA, k * 0.35, x - 0.307 * k, y + 0.201 * k, lat, lon);
  if (within(alaska, x - 0.425 * k + EPSILON, y + 0.12 * k + EPSILON, x - 0.214 * k - EPSILON, y + 0.234 * k - EPSILON)) return alaska;
  const hawaii = conicPoint(HAWAII, k, x - 0.205 * k, y + 0.212 * k, lat, lon);
  if (within(hawaii, x - 0.214 * k + EPSILON, y + 0.166 * k + EPSILON, x - 0.115 * k - EPSILON, y + 0.234 * k - EPSILON)) return hawaii;
  return null;
}
