import { describe, expect, it } from 'vitest';
import { band, glyphSlices, wedge } from './pinGlyph';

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
  it('a tree is cut into horizontal bands top to bottom, equal crown area, trunk in the last', () => {
    expect(glyphSlices([A, B, A], true).map((x) => x.clip)).toEqual([band(0, 3), band(1, 3), band(2, 3)]);
    expect(band(0, 3)).toBe('M0 0H24V14.86H0Z');
    expect(band(1, 3)).toBe('M0 14.86H24V20.6H0Z');
    expect(band(2, 3)).toBe('M0 20.6H24V33H0Z');
    expect(band(0, 2)).toBe('M0 0H24V17.97H0Z');
  });
});
