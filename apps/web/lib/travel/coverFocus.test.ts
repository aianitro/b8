// TR1aj (plan/tasks/TR1aj-cover-reposition/SPEC.md, acceptance #9, negative controls #20 to #28) — the pure arithmetic of
// the cover's focal point. Every number the spec names is asserted exactly; no DOM, no clock, no randomness.
//
// The two signs are pinned on purpose and in opposite directions: a DRAG carries the photo (dragging down lowers `y` and
// shows the upper part), an ARROW moves the view (ArrowDown raises `y`). Neither is to be "fixed" to match the other.

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FOCUS, dragFocus, focusPosition, nudgeFocus, overflowOf, roundFocus, sameFocus,
} from './coverFocus';

const decimals = (v: number) => (String(v).split('.')[1] ?? '').length;

describe('overflowOf: the cover-scale overflow per axis', () => {
  it('a square photo in a wide frame overflows only vertically', () => {
    expect(overflowOf({ width: 400, height: 200 }, { width: 1000, height: 1000 })).toEqual({ x: 0, y: 200 });
  });
  it('a square photo in a tall frame overflows only horizontally', () => {
    expect(overflowOf({ width: 200, height: 400 }, { width: 1000, height: 1000 })).toEqual({ x: 200, y: 0 });
  });
  it('a photo of exactly the frame aspect overflows on neither axis, and a not-yet-loaded image (0 x 0) gives zeros, not NaN', () => {
    expect(overflowOf({ width: 300, height: 200 }, { width: 1500, height: 1000 })).toEqual({ x: 0, y: 0 });
    expect(overflowOf({ width: 300, height: 200 }, { width: 0, height: 0 })).toEqual({ x: 0, y: 0 });
    expect(overflowOf({ width: 0, height: 0 }, { width: 10, height: 10 })).toEqual({ x: 0, y: 0 });
  });
  it('an awkward exact fit whose float arithmetic leaves a sub-pixel tail still counts as none', () => {
    const o = overflowOf({ width: 333, height: 111 }, { width: 999, height: 333 });
    expect(o).toEqual({ x: 0, y: 0 });
  });
});

describe('#20: the photo follows the pointer (vertical)', () => {
  const overflow = overflowOf({ width: 400, height: 200 }, { width: 1000, height: 1000 });
  it('dragging down 50 px lowers y to 25 (shows the upper part)', () => {
    expect(dragFocus({ x: 50, y: 50 }, { x: 0, y: 50 }, overflow)).toEqual({ x: 50, y: 25 });
  });
  it('dragging up 50 px raises y to 75', () => {
    expect(dragFocus({ x: 50, y: 50 }, { x: 0, y: -50 }, overflow)).toEqual({ x: 50, y: 75 });
  });
  it('the sign is not inverted: a downward drag never gives 75', () => {
    expect(dragFocus({ x: 50, y: 50 }, { x: 0, y: 50 }, overflow).y).not.toBe(75);
  });
});

describe('#21: horizontal, same rule', () => {
  const overflow = overflowOf({ width: 200, height: 400 }, { width: 1000, height: 1000 });
  it('dragging right 50 px lowers x to 25; left 50 px raises it to 75', () => {
    expect(dragFocus({ x: 50, y: 50 }, { x: 50, y: 0 }, overflow)).toEqual({ x: 25, y: 50 });
    expect(dragFocus({ x: 50, y: 50 }, { x: -50, y: 0 }, overflow)).toEqual({ x: 75, y: 50 });
  });
});

describe('#22: clamp at the edges', () => {
  it('a drag past the whole overflow stops at exactly 0 and exactly 100', () => {
    const o = { x: 200, y: 200 };
    const down = dragFocus({ x: 50, y: 50 }, { x: 0, y: 900 }, o);
    const up = dragFocus({ x: 50, y: 50 }, { x: 0, y: -900 }, o);
    expect(down.y).toBe(0);
    expect(up.y).toBe(100);
    expect(dragFocus({ x: 50, y: 50 }, { x: 900, y: 0 }, o).x).toBe(0);
    expect(dragFocus({ x: 50, y: 50 }, { x: -900, y: 0 }, o).x).toBe(100);
    // Not the unclamped values a missing clamp would give.
    expect(dragFocus({ x: 50, y: 50 }, { x: 0, y: 126 }, o).y).not.toBe(-13);
    expect(dragFocus({ x: 50, y: 50 }, { x: 0, y: -109 }, o).y).not.toBe(104.5);
  });
  it('a point at {0,0} dragged toward the edge it already shows stays {0,0}', () => {
    // Dragging down/right shows the top/left, which {0,0} already does.
    expect(dragFocus({ x: 0, y: 0 }, { x: 40, y: 40 }, { x: 200, y: 200 })).toEqual({ x: 0, y: 0 });
  });
});

describe('#23: no overflow, no movement', () => {
  it('an axis with overflow 0 or negative is returned unchanged for any delta, never Infinity or NaN', () => {
    for (const o of [0, -50, Number.NaN]) {
      for (const d of [1, -1, 500, -500, 0.001]) {
        const out = dragFocus({ x: 37.5, y: 62.25 }, { x: d, y: d }, { x: o, y: o });
        expect(out).toEqual({ x: 37.5, y: 62.25 });
        expect(Number.isFinite(out.x) && Number.isFinite(out.y)).toBe(true);
      }
    }
  });
  it('only the axis without overflow stays put', () => {
    expect(dragFocus({ x: 50, y: 50 }, { x: 50, y: 50 }, { x: 0, y: 200 })).toEqual({ x: 50, y: 25 });
  });
});

describe('#24: total delta, not per event', () => {
  it('200 moves of a running total equal one move of the whole total, to the cent', () => {
    const start = { x: 50, y: 50 };
    const o = { x: 300, y: 300 };
    // An arithmetic series of pointer positions: 0.5 px per event, 200 events, so the total is 100 px.
    let last = start;
    for (let i = 1; i <= 200; i++) last = dragFocus(start, { x: i * 0.5, y: -i * 0.5 }, o);
    expect(last).toEqual(dragFocus(start, { x: 100, y: -100 }, o));
    expect(last).toEqual({ x: 16.67, y: 83.33 });
  });
  it('and feeding each result back in as the start (the accumulating mistake) would drift, which is why it is not done', () => {
    const o = { x: 0, y: 300 };
    let acc = { x: 50, y: 50 };
    for (let i = 0; i < 200; i++) acc = dragFocus(acc, { x: 0, y: 0.5 }, o);
    expect(acc.y).not.toBe(dragFocus({ x: 50, y: 50 }, { x: 0, y: 100 }, o).y);
  });
});

describe('#25: rounded once, at the end', () => {
  it('one pixel over 300 gives 49.67, two decimals', () => {
    const out = dragFocus({ x: 50, y: 50 }, { x: 0, y: 1 }, { x: 0, y: 300 });
    expect(out.y).toBe(49.67);
    expect(decimals(out.y)).toBeLessThanOrEqual(2);
  });
  it('an exact 33.3333… comes back as 33.33 with no float tail', () => {
    // From 0, dragging up by a third of a 300 px overflow: 0 + 100/300 * 100 = 33.333…
    const out = dragFocus({ x: 0, y: 0 }, { x: 0, y: -100 }, { x: 0, y: 300 });
    expect(out.y).toBe(33.33);
    expect(String(out.y)).toBe('33.33');
  });
  it('roundFocus is Math.round(v * 100) / 100', () => {
    expect(roundFocus(33.333)).toBe(33.33);
    expect(roundFocus(66.666)).toBe(66.67);
    expect(roundFocus(0.004)).toBe(0);
    expect(roundFocus(99.996)).toBe(100);
  });
});

describe('#26: keyboard moves the view, 5 points a press', () => {
  const o = { x: 200, y: 200 };
  it('each arrow, the opposite sign of a drag', () => {
    expect(nudgeFocus({ x: 50, y: 50 }, 'ArrowRight', o)).toEqual({ x: 55, y: 50 });
    expect(nudgeFocus({ x: 50, y: 50 }, 'ArrowLeft', o)).toEqual({ x: 45, y: 50 });
    expect(nudgeFocus({ x: 50, y: 50 }, 'ArrowDown', o)).toEqual({ x: 50, y: 55 });
    expect(nudgeFocus({ x: 50, y: 50 }, 'ArrowUp', o)).toEqual({ x: 50, y: 45 });
  });
  it('clamps at the edges', () => {
    expect(nudgeFocus({ x: 98, y: 50 }, 'ArrowRight', o)).toEqual({ x: 100, y: 50 });
    expect(nudgeFocus({ x: 0, y: 0 }, 'ArrowLeft', o)).toEqual({ x: 0, y: 0 });
    expect(nudgeFocus({ x: 0, y: 0 }, 'ArrowUp', o)).toEqual({ x: 0, y: 0 });
  });
  it('an axis without overflow does not move', () => {
    expect(nudgeFocus({ x: 50, y: 50 }, 'ArrowRight', { x: 0, y: 200 })).toEqual({ x: 50, y: 50 });
    expect(nudgeFocus({ x: 50, y: 50 }, 'ArrowDown', { x: 0, y: 200 })).toEqual({ x: 50, y: 55 });
  });
  it('any other key is not claimed (null)', () => {
    for (const k of ['a', 'Enter', 'Tab', 'Escape', ' ', 'constructor', 'toString']) expect(nudgeFocus({ x: 50, y: 50 }, k, o)).toBeNull();
  });
});

describe('#27: the object-position string', () => {
  it('prints the stored value, zeros kept, no padding, no NaN', () => {
    expect(focusPosition({ x: 50, y: 50 })).toBe('50% 50%');
    expect(focusPosition({ x: 0, y: 100 })).toBe('0% 100%');
    expect(focusPosition({ x: 33.33, y: 66.67 })).toBe('33.33% 66.67%');
    expect(focusPosition(DEFAULT_FOCUS)).toBe('50% 50%');
    expect(focusPosition({ x: 0.01, y: -0 })).toBe('0.01% 0%');
    for (const s of [focusPosition({ x: 50, y: 50 }), focusPosition({ x: Number.NaN, y: 20 })]) {
      expect(s).not.toContain('50.00%');
      expect(s).not.toContain('NaN');
      expect(s).not.toMatch(/e[-+]/);
    }
  });
});

describe('#28: unchanged detection', () => {
  it('equal points are the same, a cent apart are not', () => {
    expect(sameFocus({ x: 50, y: 50 }, { x: 50, y: 50 })).toBe(true);
    expect(sameFocus({ x: 50, y: 50 }, { x: 50.01, y: 50 })).toBe(false);
    expect(sameFocus({ x: 50, y: 50 }, { x: 50, y: 49.99 })).toBe(false);
  });
});
