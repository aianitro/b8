// Travel (TR1as, plan/tasks/TR1as-trip-route-map/SPEC.md F1 to F5, D1 to D4, owner decision D3) — the geometry of a travel
// item's Route map: which frame, which crop, which outline rings, and where the dots, arcs and direction marks go. Server
// only, like `stateShape.ts`: it is the one module besides `PlacesMap` and `stateShape` that reads the bundled outlines
// (PL1-UI7, PL2-UI7), and `TripRouteMap` receives the finished model, never the geometry. The projection is the runtime one
// in `projection.ts` with each geometry module's own parameters, so a dot sits where the /travel map would put a pin.
//
// THE FRAME (F1). The US outlines only when every stop is US-kind AND lands on the Albers USA map: one Canadian town, a
// territory, or a park in American Samoa or the Virgin Islands (which Albers USA leaves off the map) puts the route on the
// World outlines.
//
// THE CROP (F2, F3). The box around the projected stops, grown by 15 % of the span on each side, never smaller than 115.2
// units a side (12 % of the 960-unit frame width, so two nearby towns do not fill the map at street scale), then held
// between square and twice as wide as tall. It is centred on the stops and not pushed back into the frame: past the
// frame's edge is blank page. A box as wide as the frame, or as tall, is replaced by the whole frame with a 3 % margin, so
// a dot at the frame's edge is never clipped.
//
// ONLY WHAT IS IN VIEW IS SENT (F4 as amended by A1). A country's path holds many rings (the mainland, each island); a ring is
// considered only when its bounding box meets the crop. The box is worked out here from the path text (the generator writes
// only absolute M, relative l and z) and memoised per outline with the ring's absolute points; a ring that starts outside the
// crop and steps into it counts, because the box is built from every accumulated point, not the first. Sending whole rings was
// measured at roughly 100 KB for a Western Europe crop (the main Russian ring alone is a quarter of it), so each ring is then
// CLIPPED to the crop grown by 5 % of its width per side (Sutherland-Hodgman: the part outside becomes a run along the
// rectangle's edge, which the margin keeps out of sight), SIMPLIFIED with Ramer-Douglas-Peucker at 0.4u (about 0.4 CSS px at
// the drawn width), and written back as `M`, relative `l` steps and `z`. A ring left with fewer than 3 points is dropped. Any
// other command in a ring is not guessed at: that ring is sent as its own text, so an unexpected path can cost bytes but
// never vanish.
//
// SIZES READ THE SAME AT ANY CROP (D1 to D3). Every mark is sized in `u`, the viewBox width over 480: the svg is drawn at
// most 480 CSS px wide, so a dot is 24 px across there whatever the crop, and shrinks with the column on a phone.
//
// ROUNDED ONCE (D4). Projection, crop and arc arithmetic run on unrounded numbers; a number is rounded to 2 decimals only
// when it is written as text (`num`). The outline text is the generator's, already in hundredths.
//
// FLIGHT ARCS (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md D2, D3, D5, D7 as amended). The stops may carry flight roles
// (`routeStops`); the arc between stop i and i + 1 is a FLIGHT arc exactly when stop i's `flightOut` is set and equals stop
// i + 1's `flightIn`, and every other arc (place to airport, airport to place, two different flights' airports, either side
// of an airport whose partner had no point) is a PLACE arc, drawn as before. A flight arc keeps the same quadratic (no great
// circle, no real path) but is dashed `6u 5u` and carries, instead of the chevron, one small plane at the same curve
// midpoint, about 14u wide, nose along the chord; a westward chord (|heading| > 90 degrees) mirrors the plane about its own
// long axis so it never flies upside-down. The model states the heading (degrees, rounded once to 2 decimals) and the flip.
// With no flight arc the model has no `flights` key at all and every other field is what it was, so a flightless section is
// byte for byte what TR1as drew (TRF-M1). This module reads no airport data: the stops arrive with their points.
//
// AN AIR TRIP'S OWN LEGS (TR1aw, plan/tasks/TR1aw-trip-mode/SPEC.md R9). The leg out of an Air item's start and the leg into its
// end belong to no real flight, so `routeStops` marks them (`bookendFlight`: 'out' on the start, 'in' on the end) where R9 draws
// them as flights. Such an arc is drawn exactly as a flight arc (dash, plane, no chevron) and listed in `flights` like one. No
// untyped or Car stop carries the mark, so their models are unchanged.

import { mapUs } from './mapUs';
import { mapWorld } from './mapWorld';
import type { PlaceMapGeometry } from './geometry';
import { projectUs, projectWorld } from './projection';
import { routeDots, type RouteStop } from '@/lib/travel/routeStops';

/** The padded box's smallest side, in map units: 12 % of the frame's 960-unit width. */
export const ROUTE_MIN_SPAN = 0.12 * 960;
/** The whole-frame margin, in map units: 3 % of 960. */
const FRAME_MARGIN = 0.03 * 960;
/** The svg's widest drawn size in CSS px; `u` is the viewBox width over this. */
export const ROUTE_DRAWN_WIDTH = 480;

export interface RouteBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RouteDotMark {
  cx: string;
  cy: string;
  r: string;
  /** The numbers on the dot, joined by `,` ("1,3"). */
  text: string;
  fontSize: string;
  /** The joined numbers when the point is visited more than once (`data-stops`), else null. */
  stops: string | null;
}

/** TR1at: the plane of one flight arc, as the component draws it (a fixed glyph placed by one transform). */
export interface RoutePlaneMark {
  /** The curve midpoint, rounded once. */
  x: string;
  y: string;
  /** The chord's direction in degrees, screen axes (0 = east, 90 = south), rounded once to 2 decimals. */
  heading: string;
  /** Whether the glyph is mirrored about its long axis (a westward chord), so it is never upside-down. */
  flip: boolean;
  /** `translate(x y) rotate(heading) scale(u ±u)`: every number in it rounded once. */
  transform: string;
  /** The glyph's path in its own 14-unit frame (`ROUTE_PLANE_PATH`). */
  d: string;
}

/** TR1at: one flight arc: which arc (index into `arcs`), its dash pattern and its plane. */
export interface RouteFlightMark {
  arc: number;
  /** `stroke-dasharray`: `6u 5u`, each number rounded once. */
  dash: string;
  plane: RoutePlaneMark;
}

export interface RouteMapModel {
  frame: 'world' | 'us';
  viewBox: string;
  /** The unrounded box, for the tests. */
  box: RouteBox;
  /** The outline rings in view, one entry per outline that has any: the key (`otherLand` for the world's unkeyed land). */
  land: { key: string; d: string }[];
  arcs: string[];
  /** One per PLACE arc, in arc order (with no flight, one per arc). */
  chevrons: string[];
  /** TR1at: the flight arcs, in arc order; the key is absent when there is none, so a flightless model is TR1as's. */
  flights?: RouteFlightMark[];
  dots: RouteDotMark[];
  /** The route's stroke width in viewBox units (2u). */
  strokeWidth: string;
  /** The hairline between land outlines in viewBox units (0.5u). */
  landStrokeWidth: string;
}

/** A number written once, to 2 decimals, with no negative zero. */
export function num(x: number): string {
  const r = Math.round(x * 100) / 100;
  return String(r === 0 ? 0 : r);
}

// ─── Rings: parse, filter, clip, simplify, emit (A1) ─────────────────────────────────────────

type Pt = [number, number];

export interface Ring {
  /** The ring's absolute points, in order, without the closing repeat of the first (`z` closes it). */
  points: Pt[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** The ring's own text when it holds a command other than M, m, L, l and z; such a ring is sent as it is, never guessed. */
  raw: string | null;
}

/**
 * The rings of one path text with their absolute points and bounding boxes. A ring starts at each M or m and runs to the
 * next; `l` steps and a relative `m` are accumulated, and after `z` the current point returns to the ring's start, as SVG
 * defines. A ring with any other command gets an infinite box and keeps its text, so the filter always keeps it and it is
 * emitted unchanged: an unexpected path can cost bytes but never vanish.
 */
export function pathRings(path: string): Ring[] {
  const out: Ring[] = [];
  const starts: number[] = [];
  for (let i = 0; i < path.length; i++) if (path[i] === 'M' || path[i] === 'm') starts.push(i);
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  for (let s = 0; s < starts.length; s++) {
    const text = path.slice(starts[s], s + 1 < starts.length ? starts[s + 1] : path.length);
    const points: Pt[] = [];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let unknown = false;
    for (const seg of text.match(/[A-Za-z][^A-Za-z]*/g) ?? []) {
      const cmd = seg[0];
      if (cmd === 'z' || cmd === 'Z') { x = sx; y = sy; continue; }
      if (cmd !== 'M' && cmd !== 'm' && cmd !== 'l' && cmd !== 'L') { unknown = true; continue; }
      const n = (seg.slice(1).match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? []).map(Number);
      for (let i = 0; i + 1 < n.length; i += 2) {
        const relative = cmd === 'l' || cmd === 'm';
        x = relative ? x + n[i] : n[i];
        y = relative ? y + n[i + 1] : n[i + 1];
        if ((cmd === 'M' || cmd === 'm') && i === 0) { sx = x; sy = y; }
        points.push([x, y]);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (unknown) out.push({ points, minX: -Infinity, minY: -Infinity, maxX: Infinity, maxY: Infinity, raw: text });
    else out.push({ points, minX, minY, maxX, maxY, raw: null });
  }
  return out;
}

const ringCache = new Map<string, Ring[]>();

/** The memoised rings of one outline of one frame: the geometry is parsed once per server process, not per request. */
function ringsOf(frame: 'world' | 'us', key: string, path: string): Ring[] {
  const id = `${frame}:${key}`;
  const hit = ringCache.get(id);
  if (hit !== undefined) return hit;
  const rings = pathRings(path);
  ringCache.set(id, rings);
  return rings;
}

/** Whether a ring's box meets a box; touching edges count. */
export function ringMeets(r: Pick<Ring, 'minX' | 'minY' | 'maxX' | 'maxY'>, b: RouteBox): boolean {
  return r.maxX >= b.x && r.minX <= b.x + b.width && r.maxY >= b.y && r.minY <= b.y + b.height;
}

/** The clip rectangle of A1: the viewBox grown by 5 % of its width on every side, so a coastline runs off the edge cleanly. */
export function clipBoxOf(box: RouteBox): RouteBox {
  const g = 0.05 * box.width;
  return { x: box.x - g, y: box.y - g, width: box.width + 2 * g, height: box.height + 2 * g };
}

/**
 * Sutherland-Hodgman: the polygon clipped to the rectangle, one edge at a time (left, right, top, bottom). The result is a
 * closed polygon again; where the ring ran outside, it now runs along the rectangle's edge. Empty when nothing is inside.
 */
export function clipRing(points: readonly Pt[], b: RouteBox): Pt[] {
  const x0 = b.x;
  const x1 = b.x + b.width;
  const y0 = b.y;
  const y1 = b.y + b.height;
  const edges: { inside: (p: Pt) => boolean; cut: (p: Pt, q: Pt) => Pt }[] = [
    { inside: (p) => p[0] >= x0, cut: (p, q) => [x0, p[1] + ((q[1] - p[1]) * (x0 - p[0])) / (q[0] - p[0])] },
    { inside: (p) => p[0] <= x1, cut: (p, q) => [x1, p[1] + ((q[1] - p[1]) * (x1 - p[0])) / (q[0] - p[0])] },
    { inside: (p) => p[1] >= y0, cut: (p, q) => [p[0] + ((q[0] - p[0]) * (y0 - p[1])) / (q[1] - p[1]), y0] },
    { inside: (p) => p[1] <= y1, cut: (p, q) => [p[0] + ((q[0] - p[0]) * (y1 - p[1])) / (q[1] - p[1]), y1] },
  ];
  let out: Pt[] = [...points];
  for (const e of edges) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const cur = input[i];
      const prev = input[(i + input.length - 1) % input.length];
      const curIn = e.inside(cur);
      if (curIn) {
        if (!e.inside(prev)) out.push(e.cut(prev, cur));
        out.push(cur);
      } else if (e.inside(prev)) {
        out.push(e.cut(prev, cur));
      }
    }
    if (out.length === 0) break;
  }
  return out;
}

/**
 * Ramer-Douglas-Peucker over the ring's points (first to last; `z` closes it): a point closer than `eps` to the line its kept
 * neighbours span is dropped. Iterative, so a long coastline cannot overflow the stack.
 */
export function simplifyRing(points: readonly Pt[], eps: number): Pt[] {
  const n = points.length;
  if (n < 3) return [...points];
  const keep = new Array<boolean>(n).fill(false);
  keep[0] = true;
  keep[n - 1] = true;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length > 0) {
    const [lo, hi] = stack.pop() as [number, number];
    const [ax, ay] = points[lo];
    const [bx, by] = points[hi];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    let far = -1;
    let at = -1;
    for (let i = lo + 1; i < hi; i++) {
      const [px, py] = points[i];
      const d = len === 0 ? Math.hypot(px - ax, py - ay) : Math.abs(dy * px - dx * py + bx * ay - by * ax) / len;
      if (d > far) { far = d; at = i; }
    }
    if (at !== -1 && far > eps) {
      keep[at] = true;
      stack.push([lo, at], [at, hi]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** A number in hundredths as compact path text: no leading zero ('.5', '-.5'). */
function hundredthsText(h: number): string {
  const t = num(h / 100);
  return t.startsWith('0.') ? t.slice(1) : t.startsWith('-0.') ? `-${t.slice(2)}` : t;
}

/**
 * A ring as path text: `M x y`, then relative `l` steps, then `z`. Each absolute point is rounded ONCE to hundredths and the
 * steps are differences of those rounded points, so the drawn ring has no drift and no number more than 2 decimals. A step
 * that rounds to nothing is left out. `null` when fewer than 3 distinct points remain.
 */
export function ringText(points: readonly Pt[]): string | null {
  const h: [number, number][] = [];
  for (const [x, y] of points) {
    const p: [number, number] = [Math.round(x * 100), Math.round(y * 100)];
    const last = h[h.length - 1];
    if (last === undefined || last[0] !== p[0] || last[1] !== p[1]) h.push(p);
  }
  if (h.length > 1 && h[0][0] === h[h.length - 1][0] && h[0][1] === h[h.length - 1][1]) h.pop();
  if (h.length < 3) return null;
  let s = `M${hundredthsText(h[0][0])} ${hundredthsText(h[0][1])}l`;
  for (let i = 1; i < h.length; i++) {
    for (const v of [h[i][0] - h[i - 1][0], h[i][1] - h[i - 1][1]]) {
      const t = hundredthsText(v);
      // A separator only where the next number could not start one itself ('-' starts a new number).
      if (!s.endsWith('l') && !t.startsWith('-')) s += ' ';
      s += t;
    }
  }
  return `${s}z`;
}

/**
 * The rings of one outline that meet the box, clipped to the grown box, simplified at `eps`, and written back as one path
 * text (A1); `null` when none survives.
 */
export function ringsInBox(rings: readonly Ring[], box: RouteBox, eps: number): string | null {
  const clip = clipBoxOf(box);
  const parts: string[] = [];
  for (const r of rings) {
    if (!ringMeets(r, box)) continue;
    if (r.raw !== null) { parts.push(r.raw); continue; }
    const text = ringText(simplifyRing(clipRing(r.points, clip), eps));
    if (text !== null) parts.push(text);
  }
  return parts.length === 0 ? null : parts.join('');
}

// ─── Frame and crop ──────────────────────────────────────────────────────────────────────────

/** The US frame and its points when every stop is US-kind and on the Albers USA map; else the World frame (F1). */
function frameOf(stops: readonly RouteStop[]): { frame: 'world' | 'us'; geo: PlaceMapGeometry; points: Pt[] } {
  if (stops.every((s) => s.usKind)) {
    const us: Pt[] = [];
    for (const s of stops) {
      const p = projectUs(mapUs.projection, s.lat, s.lon);
      if (p === null) break;
      us.push(p);
    }
    if (us.length === stops.length) return { frame: 'us', geo: mapUs, points: us };
  }
  return { frame: 'world', geo: mapWorld, points: stops.map((s) => projectWorld(mapWorld.projection, s.lat, s.lon)) };
}

/** The crop box of F2, or the whole frame with its margin (F3), from unrounded projected points. */
export function cropBox(points: readonly Pt[], frameWidth: number, frameHeight: number): RouteBox {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  let w = Math.max(1.3 * (maxX - minX), ROUTE_MIN_SPAN);
  let h = Math.max(1.3 * (maxY - minY), ROUTE_MIN_SPAN);
  if (w < h) w = h;
  if (w > 2 * h) h = w / 2;
  if (w >= frameWidth || h >= frameHeight) {
    return { x: -FRAME_MARGIN, y: -FRAME_MARGIN, width: frameWidth + 2 * FRAME_MARGIN, height: frameHeight + 2 * FRAME_MARGIN };
  }
  return { x: (minX + maxX) / 2 - w / 2, y: (minY + maxY) / 2 - h / 2, width: w, height: h };
}

// ─── Arcs and marks ──────────────────────────────────────────────────────────────────────────

/** The quadratic's control point: the chord midpoint moved 0.2 x the chord to the LEFT of travel on screen (y down). */
export function arcControl(p0: Pt, p1: Pt): Pt {
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  return [(p0[0] + p1[0]) / 2 + 0.2 * dy, (p0[1] + p1[1]) / 2 - 0.2 * dx];
}

/** The chevron's half-angle: each arm leaves the tip this far off the reverse of the direction. */
const CHEVRON_HALF_ANGLE = (40 * Math.PI) / 180;

/**
 * The direction mark of one arc (D3): a chevron of two 6u arms whose centre sits on the curve's midpoint
 * (0.25 P0 + 0.5 C + 0.25 P1) and whose tip points along the chord, from the first stop to the second.
 */
export function chevronPoints(p0: Pt, c: Pt, p1: Pt, u: number): { tip: Pt; a: Pt; b: Pt; mid: Pt } {
  const mid: Pt = [0.25 * p0[0] + 0.5 * c[0] + 0.25 * p1[0], 0.25 * p0[1] + 0.5 * c[1] + 0.25 * p1[1]];
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const len = Math.hypot(dx, dy);
  const [tx, ty] = len > 0 ? [dx / len, dy / len] : [1, 0];
  const arm = 6 * u;
  const back = arm * Math.cos(CHEVRON_HALF_ANGLE);
  const side = arm * Math.sin(CHEVRON_HALF_ANGLE);
  // The tip is half the chevron's depth ahead of the midpoint, the arm ends half behind it, so the mark is centred on it.
  const tip: Pt = [mid[0] + (tx * back) / 2, mid[1] + (ty * back) / 2];
  const a: Pt = [tip[0] - tx * back - ty * side, tip[1] - ty * back + tx * side];
  const b: Pt = [tip[0] - tx * back + ty * side, tip[1] - ty * back - tx * side];
  return { tip, a, b, mid };
}

const pt = (p: Pt) => `${num(p[0])} ${num(p[1])}`;

/**
 * TR1at: the plane glyph, nose toward +x, centred on its own origin, 14 units from tail (-7) to nose (7) and 12 across the
 * wings, drawn at `scale(u)`. Whole and half numbers only, so the path text itself carries no rounding; written with relative
 * steps because every flight repeats it and F5 counts its bytes.
 */
export const ROUTE_PLANE_PATH = 'M7 0l-4-1-4-5h-1.5l2 5h-4l-1.5-1.5h-1l1 2.5-1 2.5h1l1.5-1.5h4l-2 5h1.5l4-5z';

/**
 * TR1at D3: the plane of a flight arc: at the curve midpoint (the chevron's `mid`), turned to the chord's heading, mirrored
 * for a westward chord. The heading is decided on the unrounded angle and written once.
 */
export function planeMark(p0: Pt, c: Pt, p1: Pt, u: number): RoutePlaneMark {
  const { mid } = chevronPoints(p0, c, p1, u);
  const deg = (Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180) / Math.PI;
  const flip = Math.abs(deg) > 90;
  const x = num(mid[0]);
  const y = num(mid[1]);
  const heading = num(deg);
  const s = num(u);
  return { x, y, heading, flip, transform: `translate(${x} ${y}) rotate(${heading}) scale(${s} ${flip ? num(-u) : s})`, d: ROUTE_PLANE_PATH };
}

/** TR1at D2: whether the arc from `a` to `b` is one flight: `a` is that flight's origin and `b` its destination. */
export function isFlightArc(a: Pick<RouteStop, 'flightOut'>, b: Pick<RouteStop, 'flightIn'>): boolean {
  return a.flightOut !== undefined && a.flightOut === b.flightIn;
}

/**
 * The Route map of a set of numbered stops, or null when fewer than two (the section is not drawn). Deterministic: the same
 * stops give the same model, byte for byte.
 */
export function routeMap(stops: readonly RouteStop[]): RouteMapModel | null {
  if (stops.length < 2) return null;
  const { frame, geo, points } = frameOf(stops);
  const box = cropBox(points, geo.width, geo.height);
  const u = box.width / ROUTE_DRAWN_WIDTH;
  // A1: the simplification tolerance, 0.4u, is about 0.4 CSS px at the drawn width, under what the eye can see.
  const eps = 0.4 * u;

  const land: { key: string; d: string }[] = [];
  for (const [key, path] of Object.entries(geo.outlines)) {
    const d = ringsInBox(ringsOf(frame, key, path), box, eps);
    if (d !== null) land.push({ key, d });
  }
  if (geo.otherLand !== undefined) {
    const d = ringsInBox(ringsOf(frame, 'otherLand', geo.otherLand), box, eps);
    if (d !== null) land.push({ key: 'otherLand', d });
  }

  const arcs: string[] = [];
  const chevrons: string[] = [];
  const flights: RouteFlightMark[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const c = arcControl(p0, p1);
    arcs.push(`M${pt(p0)}Q${pt(c)} ${pt(p1)}`);
    // TR1at D3: a flight arc has its plane instead of the chevron; a place arc keeps its chevron.
    if (isFlightArc(stops[i], stops[i + 1]) || stops[i].bookendFlight === 'out' || stops[i + 1].bookendFlight === 'in') {
      flights.push({ arc: i, dash: `${num(6 * u)} ${num(5 * u)}`, plane: planeMark(p0, c, p1, u) });
      continue;
    }
    const { tip, a, b } = chevronPoints(p0, c, p1, u);
    chevrons.push(`M${pt(a)}L${pt(tip)}L${pt(b)}`);
  }

  // A stop's index in `stops` is its number minus one, so a dot takes the point of its first stop.
  const dots = routeDots(stops).map((d): RouteDotMark => {
    const [cx, cy] = points[d.numbers[0] - 1];
    const text = d.numbers.join(',');
    const many = d.numbers.length > 1;
    return { cx: num(cx), cy: num(cy), r: num(12 * u), text, fontSize: num((many ? 10 : 14) * u), stops: many ? text : null };
  });

  return {
    frame,
    viewBox: `${num(box.x)} ${num(box.y)} ${num(box.width)} ${num(box.height)}`,
    box,
    land,
    arcs,
    chevrons,
    // Spread only when there is one, so a flightless model has no `flights` key (TRF-M1 compares it whole).
    ...(flights.length > 0 ? { flights } : {}),
    dots,
    strokeWidth: num(2 * u),
    landStrokeWidth: num(0.5 * u),
  };
}
