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
//
// FOCUS ON THE GROUND TRIP (TR1as3, plan/tasks/TR1as3-route-focus/SPEC.md G1 to G4, F1 to F10, L1 to L5). A west-coast start,
// a flight east and a road trip of close East Coast stops used to stretch the crop to the whole US frame, where the fixed-size
// dots of the road trip sat on top of each other. The stops are split into ground groups wherever a leg is drawn as a flight
// (`isFlightLeg`, the one predicate the dashing also uses); the group with the most stops is G. Only when there are two or
// more groups, G has two or more stops, and the whole route's crop is at least 5 times as wide as G's (width, not area; 5x
// rather than the ~4x first proposed because an existing Alpha fixture measures about 3.5x and must not move), the map is
// cropped to G. Far stops then get no dot; a leg with one end in view is a straight edge arc toward the far stop's TRUE
// point, ending at the crop's border in a plane or chevron and the far stop's short name, and a small inset in a free corner
// shows the whole route with a rectangle for the crop. Stop numbers stay the trip's. Otherwise nothing of this runs: the
// model has no `focus` key and is HEAD's byte for byte. Zoom never reaches outside the crop; the inset alone is the overview,
// so no outline set for the whole route is sent at full detail.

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
  /**
   * TR1as3: present only when the focus rule fired (G3), last so every other key keeps its place; absent, the model is
   * TR1as's and TR1at's exactly. When present, `viewBox`, `box`, `land`, `arcs`, `chevrons`, `flights` and `dots` describe
   * the focused crop: only arcs with both ends inside, only dots inside.
   */
  focus?: RouteFocusModel;
}

/** TR1as3 F5, F6: one arc that leaves or enters the focused crop, with the mark at the crop's border. */
export interface RouteEdgeMark {
  /** The straight segment from the inside dot's centre to the exit point: `M P L B`, each number rounded once. */
  d: string;
  /** `6u 5u` when the leg is drawn as a flight (G1), else null (a solid segment). */
  dash: string | null;
  /** The far point's stop numbers, ascending, joined by `,`: what a dot there would carry, and the tooltip's key. */
  stops: string;
  /** The side of the inner rectangle R that the exit point lies on; a corner counts as left or right (F7). */
  side: 'left' | 'right' | 'top' | 'bottom';
  /** The unrounded exit point B, for the tests. */
  exit: { x: number; y: number };
  /** A flight leg's plane at B, pointing along the direction of travel; null for a ground leg. */
  plane: RoutePlaneMark | null;
  /** A ground leg's chevron at B (`M a L tip L b`), pointing along the direction of travel; null for a flight leg. */
  chevron: string | null;
  /** The far stop's short name (at most 12 code points) and where it is written, already shifted inside the viewBox. */
  label: { text: string; x: string; y: string; anchor: 'start' | 'middle' | 'end' };
}

/** TR1as3 L1: the locator inset: the whole-trip view, one tiny dot per distinct point, and the focused crop as a rectangle. */
export interface RouteInsetMark {
  /** The free corner it sits in (L4); the top right belongs to the zoom buttons. */
  corner: 'bl' | 'br' | 'tl';
  /** The whole-trip view F: the viewBox HEAD would have drawn. */
  viewBox: string;
  /** Every land ring in F, coarsely simplified (L2), as one path. */
  land: string;
  dots: { cx: string; cy: string }[];
  r: string;
  /** The focused crop, in the same frame coordinates. */
  rect: { x: string; y: string; width: string; height: string };
  strokeWidth: string;
}

/** TR1as3: what a fired focus adds to the model. */
export interface RouteFocusModel {
  /** The chosen ground group G's stop numbers, in order. */
  group: number[];
  /** Deduplicated (F8), in the order of the lowest arc index each one stands for. */
  edges: RouteEdgeMark[];
  /** Null when no candidate corner is clear of the dots and marks (L4): the inset is omitted, never drawn overlapping. */
  inset: RouteInsetMark | null;
  /** The edge labels' font size (14u) and their white halo's width (3u). */
  labelSize: string;
  halo: string;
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
 * TR1as3 G1: whether the leg from `a` to `b` is DRAWN as a flight: one real flight (TR1at) or an Air item's own outbound or
 * return leg (TR1aw R9). The drawing loop dashes an arc by this and the focus rule splits the ground groups by it; it is one
 * function so the two can never disagree (an Air item whose bookend legs did not split would have one group and never focus).
 */
export function isFlightLeg(a: RouteStop, b: RouteStop): boolean {
  return isFlightArc(a, b) || a.bookendFlight === 'out' || b.bookendFlight === 'in';
}

/**
 * The Route map of a set of numbered stops, or null when fewer than two (the section is not drawn). Deterministic: the same
 * stops give the same model, byte for byte.
 */
export function routeMap(stops: readonly RouteStop[]): RouteMapModel | null {
  if (stops.length < 2) return null;
  const { frame, geo, points } = frameOf(stops);
  const box = cropBox(points, geo.width, geo.height);
  // TR1as3 G3: a ground trip tiny next to the whole route is drawn focused; every other route takes the TR1as path below,
  // untouched, so its model and markup are HEAD's byte for byte (G4).
  const group = focusGroup(stops, points);
  if (group !== null) {
    const gb = cropBox(group.map((i) => points[i]), geo.width, geo.height);
    if (box.width >= ROUTE_FOCUS_RATIO * gb.width) return focusedMap(stops, frame, geo, points, box, gb, group);
  }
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
    if (isFlightLeg(stops[i], stops[i + 1])) {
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

// ─── TR1as3: focus on the ground trip ────────────────────────────────────────────────────────

/** G3: the whole route's crop must be at least this many times as wide as the chosen ground group's for focus to fire. */
export const ROUTE_FOCUS_RATIO = 5;

/**
 * G1: the stops' indexes split into ground groups: maximal runs joined by legs that are not drawn as flights. Counted in
 * stops after the S5 collapse, so a point visited twice in one run counts twice.
 */
function groupIndexes(stops: readonly RouteStop[]): number[][] {
  const groups: number[][] = [[0]];
  for (let i = 0; i + 1 < stops.length; i++) {
    if (isFlightLeg(stops[i], stops[i + 1])) groups.push([i + 1]);
    else groups[groups.length - 1].push(i + 1);
  }
  return groups;
}

/** G1, for the tests and the reader: the ground groups as stop numbers. */
export function routeGroups(stops: readonly RouteStop[]): number[][] {
  return groupIndexes(stops).map((g) => g.map((i) => stops[i].n));
}

/** The larger side of the points' own bounding box, unrounded (G2's first tie-break). */
function spanOf(points: readonly Pt[]): number {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return Math.max(maxX - minX, maxY - minY);
}

/**
 * G2: the group with the most stops; on a tie the larger projected span; on a tie again the earlier one (groups come in
 * route order and only a strictly better one replaces the best so far). Null when there is only one group, or when no group
 * has two stops: a single stop is never a ground trip to focus on.
 */
function focusGroup(stops: readonly RouteStop[], points: readonly Pt[]): number[] | null {
  const groups = groupIndexes(stops);
  if (groups.length < 2) return null;
  let best: number[] | null = null;
  let bestSpan = -Infinity;
  for (const g of groups) {
    if (g.length < 2) continue;
    const span = spanOf(g.map((i) => points[i]));
    if (best === null || g.length > best.length || (g.length === best.length && span > bestSpan)) {
      best = g;
      bestSpan = span;
    }
  }
  return best;
}

/** The land of one frame that meets a box, clipped and simplified at `eps`, one entry per outline (the TR1as rule). */
function landIn(frame: 'world' | 'us', geo: PlaceMapGeometry, box: RouteBox, eps: number): { key: string; d: string }[] {
  const land: { key: string; d: string }[] = [];
  for (const [key, path] of Object.entries(geo.outlines)) {
    const d = ringsInBox(ringsOf(frame, key, path), box, eps);
    if (d !== null) land.push({ key, d });
  }
  if (geo.otherLand !== undefined) {
    const d = ringsInBox(ringsOf(frame, 'otherLand', geo.otherLand), box, eps);
    if (d !== null) land.push({ key: 'otherLand', d });
  }
  return land;
}

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** F6: a label of at most 12 code points; a longer name keeps its first 11 and an ellipsis. */
export function edgeLabel(short: string): string {
  const cps = [...short];
  return cps.length <= 12 ? short : `${cps.slice(0, 11).join('')}…`;
}

/** F7's width estimate of a label: 0.65 of the font size per character. */
const LABEL_CHAR = 0.65;

/**
 * F5: where the ray from P (inside R) toward the far point T leaves R, and which side it leaves by. T is the true projected
 * point, unrounded, however far outside the frame it lies, so the segment keeps the true direction. A ray leaving through a
 * corner exactly is given to the left or right side (F7).
 */
export function edgeExit(p: Pt, t: Pt, r: Rect): { b: Pt; side: RouteEdgeMark['side'] } {
  const dx = t[0] - p[0];
  const dy = t[1] - p[1];
  const tx = dx > 0 ? (r.x1 - p[0]) / dx : dx < 0 ? (r.x0 - p[0]) / dx : Infinity;
  const ty = dy > 0 ? (r.y1 - p[1]) / dy : dy < 0 ? (r.y0 - p[1]) / dy : Infinity;
  if (tx <= ty) return { b: [dx > 0 ? r.x1 : r.x0, p[1] + tx * dy], side: dx > 0 ? 'right' : 'left' };
  return { b: [p[0] + ty * dx, dy > 0 ? r.y1 : r.y0], side: dy > 0 ? 'bottom' : 'top' };
}

/**
 * The focused model (F1 to F9, L1 to L5): the crop is G's box; dots and arcs are kept by whether their ends lie inside R,
 * the crop inset by 12u (a dot there is drawn whole, r = 12u); an arc with one end inside becomes an edge arc toward its far
 * stop, one with neither end inside is not drawn. The frame is the whole trip's, so the projection, and every point, is
 * the one HEAD computed.
 */
function focusedMap(
  stops: readonly RouteStop[],
  frame: 'world' | 'us',
  geo: PlaceMapGeometry,
  points: readonly Pt[],
  whole: RouteBox,
  box: RouteBox,
  group: readonly number[],
): RouteMapModel {
  const u = box.width / ROUTE_DRAWN_WIDTH;
  const land = landIn(frame, geo, box, 0.4 * u);
  const pad = 12 * u;
  const r: Rect = { x0: box.x + pad, y0: box.y + pad, x1: box.x + box.width - pad, y1: box.y + box.height - pad };
  // Inclusive, on unrounded points: a dot exactly on R's edge still lies wholly in the viewBox.
  const inside = points.map(([x, y]) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1);
  const allDots = routeDots(stops);
  // The stop numbers drawn at each stop's point (a dot's `text`), so an edge mark carries every visit of its far point.
  const numbersAt = new Map<number, string>();
  for (const d of allDots) for (const n of d.numbers) numbersAt.set(n - 1, d.numbers.join(','));
  const dash = `${num(6 * u)} ${num(5 * u)}`;

  const arcs: string[] = [];
  const chevrons: string[] = [];
  const flights: RouteFlightMark[] = [];
  // F8: one edge per (inside point, far point), in the order of its lowest arc index; a flight among them dashes it.
  const edgeLegs = new Map<string, { inner: number; far: number; outward: boolean; flight: boolean }>();
  for (let i = 0; i + 1 < points.length; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const flight = isFlightLeg(stops[i], stops[i + 1]);
    if (inside[i] && inside[i + 1]) {
      // F4: both ends inside: the TR1as / TR1at arc, unchanged.
      const c = arcControl(p0, p1);
      arcs.push(`M${pt(p0)}Q${pt(c)} ${pt(p1)}`);
      if (flight) {
        flights.push({ arc: arcs.length - 1, dash, plane: planeMark(p0, c, p1, u) });
        continue;
      }
      const { tip, a, b } = chevronPoints(p0, c, p1, u);
      chevrons.push(`M${pt(a)}L${pt(tip)}L${pt(b)}`);
      continue;
    }
    if (!inside[i] && !inside[i + 1]) continue;
    const inner = inside[i] ? i : i + 1;
    const far = inside[i] ? i + 1 : i;
    const key = `${points[inner][0]},${points[inner][1]}|${points[far][0]},${points[far][1]}`;
    const hit = edgeLegs.get(key);
    if (hit !== undefined) { hit.flight = hit.flight || flight; continue; }
    edgeLegs.set(key, { inner, far, outward: inside[i], flight });
  }

  const labelW = LABEL_CHAR * 14 * u;
  // The label's height is taken as a 1.2 line box, a little more than the font size, so the fit is never optimistic.
  const labelHalfH = 0.6 * 14 * u;
  const obstacles: Rect[] = [];
  const edges: RouteEdgeMark[] = [];
  for (const leg of edgeLegs.values()) {
    const P = points[leg.inner];
    const T = points[leg.far];
    const { b: B, side } = edgeExit(P, T, r);
    // The direction of TRAVEL: out of the crop toward B when the inside stop is the leg's origin, back toward P otherwise.
    const len = Math.hypot(T[0] - P[0], T[1] - P[1]);
    const s = leg.outward ? 1 : -1;
    const v: Pt = [(s * (T[0] - P[0])) / len, (s * (T[1] - P[1])) / len];
    const before: Pt = [B[0] - v[0], B[1] - v[1]];
    const after: Pt = [B[0] + v[0], B[1] + v[1]];
    let chevron: string | null = null;
    let plane: RoutePlaneMark | null = null;
    if (leg.flight) plane = planeMark(before, B, after, u);
    else {
      const { tip, a, b } = chevronPoints(before, B, after, u);
      chevron = `M${pt(a)}L${pt(tip)}L${pt(b)}`;
    }
    const text = edgeLabel(stops[leg.far].short);
    const w = labelW * [...text].length;
    let anchor: 'start' | 'middle' | 'end';
    let lx = B[0];
    let ly = B[1];
    if (side === 'right') { anchor = 'end'; lx -= 10 * u; }
    else if (side === 'left') { anchor = 'start'; lx += 10 * u; }
    else { anchor = 'middle'; ly += side === 'top' ? 16 * u : -16 * u; }
    // F7: shift the estimated box inward until it lies wholly inside the viewBox.
    const left = () => (anchor === 'start' ? lx : anchor === 'end' ? lx - w : lx - w / 2);
    if (left() < box.x) lx += box.x - left();
    if (left() + w > box.x + box.width) lx -= left() + w - (box.x + box.width);
    if (ly - labelHalfH < box.y) ly = box.y + labelHalfH;
    if (ly + labelHalfH > box.y + box.height) ly = box.y + box.height - labelHalfH;
    obstacles.push({ x0: B[0] - 7 * u, y0: B[1] - 7 * u, x1: B[0] + 7 * u, y1: B[1] + 7 * u });
    obstacles.push({ x0: left(), y0: ly - labelHalfH, x1: left() + w, y1: ly + labelHalfH });
    edges.push({
      d: `M${pt(P)}L${pt(B)}`,
      dash: leg.flight ? dash : null,
      stops: numbersAt.get(leg.far) ?? String(stops[leg.far].n),
      side,
      exit: { x: B[0], y: B[1] },
      plane,
      chevron,
      label: { text, x: num(lx), y: num(ly), anchor },
    });
  }

  const dots: RouteDotMark[] = [];
  for (const d of allDots) {
    if (!inside[d.numbers[0] - 1]) continue;
    const [cx, cy] = points[d.numbers[0] - 1];
    const text = d.numbers.join(',');
    const many = d.numbers.length > 1;
    dots.push({ cx: num(cx), cy: num(cy), r: num(12 * u), text, fontSize: num((many ? 10 : 14) * u), stops: many ? text : null });
    obstacles.push({ x0: cx - 12 * u, y0: cy - 12 * u, x1: cx + 12 * u, y1: cy + 12 * u });
  }

  return {
    frame,
    viewBox: `${num(box.x)} ${num(box.y)} ${num(box.width)} ${num(box.height)}`,
    box,
    land,
    arcs,
    chevrons,
    ...(flights.length > 0 ? { flights } : {}),
    dots,
    strokeWidth: num(2 * u),
    landStrokeWidth: num(0.5 * u),
    focus: {
      group: group.map((i) => stops[i].n),
      edges,
      inset: insetOf(frame, geo, points, whole, box, allDots, obstacles),
      labelSize: num(14 * u),
      halo: num(3 * u),
    },
  };
}

/**
 * L1 to L4: the locator inset, or null when no corner is free. Its svg draws the whole-trip view F at a coarse tolerance
 * (half a CSS px at a 90 px inset), so the overview costs a few KB, not the whole outline set. It is 20 % of the main svg's
 * width, with a 2 %-of-width margin; a candidate corner must clear every drawn dot and edge mark by a further 1 %.
 */
function insetOf(
  frame: 'world' | 'us',
  geo: PlaceMapGeometry,
  points: readonly Pt[],
  whole: RouteBox,
  box: RouteBox,
  allDots: ReturnType<typeof routeDots>,
  obstacles: readonly Rect[],
): RouteInsetMark | null {
  const iw = 0.2 * box.width;
  const ih = (iw * whole.height) / whole.width;
  const m = 0.02 * box.width;
  const c = 0.01 * box.width;
  const left = box.x + m;
  const right = box.x + box.width - m - iw;
  const top = box.y + m;
  const bottom = box.y + box.height - m - ih;
  const candidates: [RouteInsetMark['corner'], number, number][] = [['bl', left, bottom], ['br', right, bottom], ['tl', left, top]];
  let corner: RouteInsetMark['corner'] | null = null;
  for (const [name, x, y] of candidates) {
    const area: Rect = { x0: x - c, y0: y - c, x1: x + iw + c, y1: y + ih + c };
    if (obstacles.every((o) => !overlaps(area, o))) { corner = name; break; }
  }
  if (corner === null) return null;
  const land = landIn(frame, geo, whole, (0.5 * whole.width) / 90).map((l) => l.d).join('');
  return {
    corner,
    viewBox: `${num(whole.x)} ${num(whole.y)} ${num(whole.width)} ${num(whole.height)}`,
    land,
    dots: allDots.map((d) => {
      const [cx, cy] = points[d.numbers[0] - 1];
      return { cx: num(cx), cy: num(cy) };
    }),
    r: num(whole.width / 60),
    rect: { x: num(box.x), y: num(box.y), width: num(box.width), height: num(box.height) },
    strokeWidth: num(whole.width / 90),
  };
}
