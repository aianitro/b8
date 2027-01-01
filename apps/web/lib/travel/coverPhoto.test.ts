// TR1ag (plan/tasks/TR1ag-trip-cover-photo/SPEC.md, acceptance #6, negative control #24) — the pure parts of the cover photo's
// browser side: the size a photo is redrawn at before it is sent, and the URL the page asks for. The redraw itself needs a
// canvas and is exercised by the headless probe (EVIDENCE.md), not here.

import { describe, expect, it } from 'vitest';
import { COVER_LONG_EDGE, coverSize, coverUrl } from './coverPhoto';

describe('coverSize: at most 2000 px on the long edge, never upscaled, never 0', () => {
  it.each([
    [4000, 3000, 2000, 1500],
    [3000, 4000, 1500, 2000],
    [2000, 2000, 2000, 2000],
    [1000, 500, 1000, 500],
    [10000, 1, 2000, 1],
    [1, 10000, 1, 2000],
    [1, 1, 1, 1],
    // A 12-megapixel phone photo (4032 x 3024) lands on 2000 x 1500, rounded to whole pixels.
    [4032, 3024, 2000, 1500],
    // Rounding, not truncation: 3001 x 2001 scales by 2000/3001, and 2001 of it is 1333.55..., so 1334.
    [3001, 2001, 2000, 1334],
  ])('%i x %i becomes %i x %i', (w, h, ew, eh) => {
    expect(coverSize(w, h)).toEqual({ width: ew, height: eh });
  });

  it('keeps the long edge at the bound for anything larger, whichever side is long', () => {
    for (const [w, h] of [[2001, 10], [10, 2001], [9999, 9998], [6000, 4000]]) {
      const out = coverSize(w, h);
      expect(Math.max(out.width, out.height)).toBe(COVER_LONG_EDGE);
      expect(Math.min(out.width, out.height)).toBeGreaterThanOrEqual(1);
    }
  });

  it('leaves everything at or under the bound exactly as it is', () => {
    for (const [w, h] of [[2000, 1], [1999, 1999], [640, 480], [1, 2000]]) expect(coverSize(w, h)).toEqual({ width: w, height: h });
  });
});

describe('coverUrl', () => {
  it('names the item and carries the version, so a replaced photo has a new URL', () => {
    expect(coverUrl(12, 7)).toBe('/api/v1/trips/12/cover?v=7');
    expect(coverUrl(12, 8)).not.toBe(coverUrl(12, 7));
  });
});
