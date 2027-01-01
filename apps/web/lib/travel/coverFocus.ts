// TR1aj (plan/tasks/TR1aj-cover-reposition/SPEC.md) — where a travel item's cover photo sits in its frame: the pure
// arithmetic of the hero's move mode, with the names the spec fixes so the unit suite (`coverFocus.test.ts`) and the spec
// agree. No DOM, no request: the head measures the frame and the photo and passes pixel numbers in.
//
// THE POINT is CSS `object-position` in percent, `{ x, y }`, x first: 0 aligns the photo's left (top) edge with the frame's,
// so the left (top) of the photo shows; 100 the right (bottom); 50 is centred, which is exactly `object-cover`'s default and
// so exactly how TR1ag drew every photo. A 0 is a real value (an edge), never "unset": nothing here tests an axis for
// truthiness.
//
// THE DRAG CARRIES THE PHOTO. With the photo scaled to cover the frame (`scale = max(frameW / photoW, frameH / photoH)`) the
// part that does not fit on an axis is the overflow, `photoDim * scale - frameDim`, and `object-position: p%` slides the
// photo by `p / 100` of it. A pointer moved by `d` pixels should move the photo by `d` pixels, so the point changes by
// `-d / overflow * 100`: dragging DOWN lowers `y` and brings the photo's upper part into view, as a finger expects. The
// result is computed from the point at pointer-down plus the TOTAL delta since then, never accumulated event by event, so it
// does not depend on how many move events the browser fired; and it is rounded ONCE, at the end, to the two decimals the
// column stores (NUMERIC(5,2)), so 200 tiny moves equal one big one to the cent.
//
// THE KEYS MOVE THE VIEW, the opposite sign BY DESIGN (SPEC "Keyboard sign", A0 Q2): ArrowDown means "look further down",
// so it RAISES `y` by 5; ArrowRight raises `x`. Both rules are pinned by tests so neither gets "fixed" to match the other.
//
// AN AXIS WITH NO OVERFLOW NEVER MOVES. A photo whose aspect matches the frame on that axis (or, in theory, is smaller) has
// nothing to pan, and dividing by its overflow of 0 would give `Infinity%` or `NaN%`. Sub-pixel overflow counts as none:
// floating arithmetic turns an exact fit into something like 1e-13 px, and dividing by that would throw the point to an
// edge on the smallest move.

import type { TripCoverFocus } from '@b8/contracts/trips';

/** The point of a photo never repositioned: centred, `object-cover`'s own look. */
export const DEFAULT_FOCUS: TripCoverFocus = Object.freeze({ x: 50, y: 50 });

/** One press of an arrow key, in points (percent). */
export const NUDGE_STEP = 5;

/** A width and a height in CSS pixels. */
export interface Size {
  width: number;
  height: number;
}

/** A pixel amount per axis: a pointer delta, or an overflow. */
export interface AxisPx {
  x: number;
  y: number;
}

/** Overflow below this many pixels is treated as none (see the file comment). */
const MIN_OVERFLOW = 0.5;

/** Two decimals, rounded once: `Math.round(v * 100) / 100`, the same rule the route applies before it stores. */
export const roundFocus = (v: number): number => Math.round(v * 100) / 100;

const clamp = (v: number) => Math.min(100, Math.max(0, v));

/**
 * The pixels of the photo that do not fit the frame on each axis when it is drawn `object-cover`. 0 on an axis that fits
 * exactly (or has no measurable size yet, as before the image has loaded), never negative and never `NaN`.
 */
export function overflowOf(frame: Size, photo: Size): AxisPx {
  const ok = (n: number) => Number.isFinite(n) && n > 0;
  if (!ok(frame.width) || !ok(frame.height) || !ok(photo.width) || !ok(photo.height)) return { x: 0, y: 0 };
  const scale = Math.max(frame.width / photo.width, frame.height / photo.height);
  const over = (photoDim: number, frameDim: number) => {
    const o = photoDim * scale - frameDim;
    return o < MIN_OVERFLOW ? 0 : o;
  };
  return { x: over(photo.width, frame.width), y: over(photo.height, frame.height) };
}

/** True when an axis has something to pan. `!(o > 0)` also catches `NaN`. */
const pans = (o: number) => Number.isFinite(o) && o > 0;

/**
 * The point after a drag: `start` is the point at pointer-down, `deltaPx` the pointer's TOTAL movement since then, and
 * `overflowPx` the frame's overflow (`overflowOf`). The photo follows the pointer; the result is clamped to 0..100 and
 * rounded once to two decimals. An axis with no overflow is returned as it was.
 */
export function dragFocus(start: TripCoverFocus, deltaPx: AxisPx, overflowPx: AxisPx): TripCoverFocus {
  const axis = (from: number, d: number, o: number) => (pans(o) && Number.isFinite(d) ? roundFocus(clamp(from - (d / o) * 100)) : from);
  return { x: axis(start.x, deltaPx.x, overflowPx.x), y: axis(start.y, deltaPx.y, overflowPx.y) };
}

const NUDGES: Record<string, { axis: 'x' | 'y'; sign: 1 | -1 }> = {
  ArrowRight: { axis: 'x', sign: 1 },
  ArrowLeft: { axis: 'x', sign: -1 },
  ArrowDown: { axis: 'y', sign: 1 },
  ArrowUp: { axis: 'y', sign: -1 },
};

/**
 * The point after one arrow key, or `null` for any other key (so the caller knows not to claim it, and Tab, Enter and
 * Escape keep their own behaviour). The view moves the way the arrow points, 5 points a press, clamped 0..100, and only on
 * an axis with overflow; an arrow on an axis with none returns the point unchanged (still claimed, so the page does not
 * scroll under the banner).
 */
export function nudgeFocus(point: TripCoverFocus, key: string, overflowPx: AxisPx): TripCoverFocus | null {
  const n = Object.prototype.hasOwnProperty.call(NUDGES, key) ? NUDGES[key] : undefined;
  if (!n) return null;
  if (!pans(overflowPx[n.axis])) return { ...point };
  return { ...point, [n.axis]: roundFocus(clamp(point[n.axis] + n.sign * NUDGE_STEP)) };
}

/** One axis as CSS text: the number's own shortest form (`50`, `33.33`, `0`), never `50.00`, never `NaN`. */
const pct = (v: number) => `${Number.isFinite(v) ? roundFocus(clamp(v)) + 0 : DEFAULT_FOCUS.x}%`;

/** The `object-position` value of a point, x first: `"33.33% 50%"`. */
export const focusPosition = (point: TripCoverFocus): string => `${pct(point.x)} ${pct(point.y)}`;

/** True when two points are the same stored value; Save uses it to send nothing when nothing moved. */
export const sameFocus = (a: TripCoverFocus, b: TripCoverFocus): boolean => a.x === b.x && a.y === b.y;
