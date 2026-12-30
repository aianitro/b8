import { describe, expect, it } from 'vitest';
import { glyphSlices, stripe, wedge } from './pinGlyph';

const A = { hex: '#2563eb', planned: false };
const B = { hex: '#c2410c', planned: true };

describe('place pin glyph slices (owner 2026-12-29)', () => {
  it('one member owns the whole glyph: no clip', () => {
    expect(glyphSlices([A], false)).toEqual([{ ...A, clip: null }]);
    expect(glyphSlices([B], true)).toEqual([{ ...B, clip: null }]);
  });
  it('a dot is cut into pie wedges clockwise from twelve o\'clock, in the order given', () => {
    const s = glyphSlices([A, B], false);
    expect(s.map((x) => x.hex)).toEqual([A.hex, B.hex]);
    expect(s[0].clip).toBe(wedge(0, 2, 12, 12, 24));
    expect(wedge(0, 2, 12, 12, 24)).toBe('M12 12L12.00 -12.00A24 24 0 0 1 12.00 36.00Z');
  });
  it('a tree is cut into vertical stripes left to right', () => {
    expect(glyphSlices([A, B, A], true).map((x) => x.clip)).toEqual([stripe(0, 3, 33), stripe(1, 3, 33), stripe(2, 3, 33)]);
    expect(stripe(1, 3, 33)).toBe('M8 0H16V33H8Z');
  });
});
