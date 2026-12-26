// Places (PL3) — the zoom rules of the travel map, pure. No DOM, no clock, no geometry: the client
// wrapper (`components/PlacesMapZoom.tsx`) imports this module and nothing else of the map's data, so
// the rules can be tested as plain functions and the city list never reaches a client bundle.
//
// THE WHEEL (SPEC-PL3 D1). A plain mouse wheel over the map zooms it, but the page must still
// scroll. The rule that makes both possible: at 1x a wheel DOWN is not the map's (there is nothing to
// zoom out of), so the browser scrolls the page; a wheel UP at 1x zooms in, unless the page itself
// scrolled in the last 300 ms, which is trackpad momentum from a page scroll coming to rest with the
// pointer over the map rather than a wish to zoom. Once zoomed (z > 1) every vertical wheel is the
// map's, in and out, until the map is back at 1x; the one wheel-down that lands within 250 ms of the
// last captured one is swallowed, so a zoom-out gesture that reaches 1x does not jerk the page.
// A ctrl/⌘ wheel (a trackpad pinch, or the browser's zoom gesture) is always the map's, unclamped, as
// before PL3. A shifted or mostly horizontal wheel is never the map's: horizontal scroll stays the
// page's.
//
// The time inputs are differences of event timestamps measured by the caller (`Event.timeStamp`),
// so this module reads no clock and the same input always gives the same answer.
//
// THE CITY LEVELS (D8). Cities come in four levels by importance; `cityLevel` says which are shown at
// a zoom. The thresholds double like the + button does (2, 4, 8, 16, 32), so each click of + past 2x
// brings the next level.

/** The deepest zoom (D2): five clicks of the x2 button from 1x. */
export const MAX_ZOOM = 32;

/** The zoom at which each city level appears, level 1 first (D8). */
export const CITY_ZOOMS = [3, 6, 12, 24] as const;

/** Which city levels show at zoom `z`: every level up to the returned one; 0 shows none. Never throws. */
export function cityLevel(z: number): 0 | 1 | 2 | 3 | 4 {
  if (!(z >= CITY_ZOOMS[0])) return 0; // NaN, 0, negatives and anything below 3
  if (z < CITY_ZOOMS[1]) return 1;
  if (z < CITY_ZOOMS[2]) return 2;
  if (z < CITY_ZOOMS[3]) return 3;
  return 4;
}

export interface WheelInput {
  deltaX: number;
  deltaY: number;
  /** `WheelEvent.deltaMode`: 0 pixels, 1 lines, 2 pages. */
  deltaMode: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  /** The map's current scale. */
  z: number;
  /** Milliseconds since the window last scrolled (a large number when it never did). */
  msSinceWindowScroll: number;
  /** Milliseconds since the map last captured a wheel event (a large number when it never did). */
  msSinceCapture: number;
}

export interface WheelDecision {
  /** Whether the map takes the event (and so calls `preventDefault`, which stops the page scrolling). */
  capture: boolean;
  /** The scale to multiply the current zoom by; 1 for no change. */
  factor: number;
}

/** A line is 16 px and a page 100 px, so Firefox's line-mode wheel zooms like everyone else's. */
const DELTA_PX = [1, 16, 100];
/** Momentum guard: a page scroll this recent means a wheel-up at 1x is the page's, not the map's. */
const SCROLL_QUIET_MS = 300;
/** A wheel-down this soon after the last captured wheel is the tail of a zoom-out gesture. */
const CAPTURE_TAIL_MS = 250;
/** A plain wheel notch counts at most this many pixels, so a high-resolution wheel cannot leap. */
const PLAIN_CLAMP_PX = 100;
/** Zoom per pixel of plain wheel: a 100 px notch zooms by exp(0.25), about 1.284. */
const PLAIN_RATE = 0.0025;
/** Zoom per pixel of a ctrl/⌘ wheel (pinch), as before PL3. */
const PINCH_RATE = 0.01;

const NOT_OURS: WheelDecision = { capture: false, factor: 1 };

/** What the map does with one wheel event (D1). Pure: reads only its input and never changes it. */
export function wheelDecision(input: WheelInput): WheelDecision {
  const unit = DELTA_PX[input.deltaMode] ?? 1;
  const dy = input.deltaY * unit;
  const dx = input.deltaX * unit;
  if (input.ctrlKey || input.metaKey) return { capture: true, factor: Math.exp(-dy * PINCH_RATE) };
  if (input.shiftKey || Math.abs(dx) > Math.abs(dy) || dy === 0) return NOT_OURS;
  const factor = Math.exp(-Math.min(PLAIN_CLAMP_PX, Math.max(-PLAIN_CLAMP_PX, dy)) * PLAIN_RATE);
  if (dy < 0) {
    if (input.z <= 1 && input.msSinceWindowScroll < SCROLL_QUIET_MS) return NOT_OURS;
    // At or near the cap the event is still the map's, so the page does not scroll under a map that
    // cannot zoom further; the factor stops at the cap instead of asking `apply` to clamp it.
    return { capture: true, factor: Math.min(factor, MAX_ZOOM / Math.max(1, input.z)) };
  }
  if (input.z > 1) return { capture: true, factor };
  return input.msSinceCapture < CAPTURE_TAIL_MS ? { capture: true, factor: 1 } : NOT_OURS;
}
