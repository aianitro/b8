// Travel (TR1al, owner 2027-01-01) — a US state's own outline as a small icon for the /travel list rows, where a country
// has its flag and a park its fir tree but a state had nothing (Unicode has no state flags). Built on the server from the
// bundled US map (`mapUs.ts`): the state's projected path is fitted to its own bounding box, so a small state (RI, DE, DC)
// fills the icon like a large one, then snapped to a coarse grid so a row carries a few hundred bytes, not the map's
// detail. Islands smaller than a grid step vanish at that size anyway and are dropped.

import { mapUs } from './mapUs';

/** The icon's grid: the longer side of every shape spans this many units. */
const GRID = 32;
/** A ring whose snapped box is under this many units on both sides is a speck at icon size and is left out. */
const MIN_RING = 1.5;
/** Simplification tolerance in grid units: under half a unit is below a pixel at icon size. */
const EPS = 0.4;

export interface StateShape {
  /** SVG path text in the `viewBox` units. */
  d: string;
  viewBox: string;
  /** Width over height, so the caller can size the icon without distorting it. */
  aspect: number;
}

type Pt = [number, number];

/** Ramer-Douglas-Peucker: drop points closer than `eps` to the line their neighbours keep. */
function simplify(pts: Pt[], eps: number): Pt[] {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0];
  const [bx, by] = pts[pts.length - 1];
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  let far = 0;
  let at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i];
    const dist = len === 0 ? Math.hypot(px - ax, py - ay) : Math.abs(dy * px - dx * py + bx * ay - by * ax) / len;
    if (dist > far) { far = dist; at = i; }
  }
  if (far <= eps) return [pts[0], pts[pts.length - 1]];
  return [...simplify(pts.slice(0, at + 1), eps).slice(0, -1), ...simplify(pts.slice(at), eps)];
}

/** The path's rings as absolute points. The generator writes only M (absolute), l (relative) and z. */
function rings(path: string): Pt[][] {
  const out: Pt[][] = [];
  let cur: Pt[] = [];
  let x = 0;
  let y = 0;
  for (const seg of path.match(/[MmLlZz][^MmLlZz]*/g) ?? []) {
    const cmd = seg[0];
    if (cmd === 'z' || cmd === 'Z') {
      if (cur.length > 0) out.push(cur);
      cur = [];
      continue;
    }
    const n = (seg.slice(1).match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    for (let i = 0; i + 1 < n.length; i += 2) {
      const moveStart = (cmd === 'M' || cmd === 'm') && i === 0;
      const relative = cmd === 'l' || (cmd === 'm' && i > 0) || (cmd === 'm' && i === 0);
      if (moveStart && cur.length > 0) { out.push(cur); cur = []; }
      x = relative ? x + n[i] : n[i];
      y = relative ? y + n[i + 1] : n[i + 1];
      cur.push([x, y]);
    }
  }
  if (cur.length > 0) out.push(cur);
  return out;
}

const cache = new Map<string, StateShape | null>();

/** The state's icon shape by USPS code, or `null` for a code the US map does not draw. */
export function stateShape(code: string): StateShape | null {
  const hit = cache.get(code);
  if (hit !== undefined) return hit;
  const path = mapUs.outlines[code];
  let shape: StateShape | null = null;
  if (path !== undefined) {
    const rs = rings(path);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const r of rs) for (const [px, py] of r) {
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (py < minY) minY = py; if (py > maxY) maxY = py;
    }
    const w = maxX - minX;
    const h = maxY - minY;
    if (rs.length > 0 && w > 0 && h > 0) {
      const k = GRID / Math.max(w, h);
      const W = Math.ceil(w * k);
      const H = Math.ceil(h * k);
      const parts: string[] = [];
      for (const r of rs) {
        const pts: Pt[] = [];
        for (const [px, py] of r) {
          const p: Pt = [Math.round((px - minX) * k * 2) / 2, Math.round((py - minY) * k * 2) / 2];
          const last = pts[pts.length - 1];
          if (last === undefined || last[0] !== p[0] || last[1] !== p[1]) pts.push(p);
        }
        const kept = simplify(pts, EPS);
        if (kept.length < 3) continue;
        const xs = pts.map((p) => p[0]);
        const ys = pts.map((p) => p[1]);
        if (Math.max(...xs) - Math.min(...xs) < MIN_RING && Math.max(...ys) - Math.min(...ys) < MIN_RING) continue;
        parts.push(`M${kept.map((p) => `${p[0]} ${p[1]}`).join('L')}Z`);
      }
      if (parts.length > 0) shape = { d: parts.join(''), viewBox: `0 0 ${W} ${H}`, aspect: W / H };
    }
  }
  cache.set(code, shape);
  return shape;
}
