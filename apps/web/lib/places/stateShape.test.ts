import { describe, expect, it } from 'vitest';
import { mapUs } from './mapUs';
import { stateShape } from './stateShape';
import { placesGroups } from '@/components/TripItemsList';

describe('state icon shapes (TR1al)', () => {
  it('gives every state and DC a small shape fitted to a 32-unit grid', () => {
    const codes = Object.keys(mapUs.outlines);
    expect(codes.length).toBe(51);
    for (const c of codes) {
      const s = stateShape(c);
      expect(s, c).not.toBeNull();
      const [, , w, h] = s!.viewBox.split(' ').map(Number);
      expect(Math.max(w, h), c).toBe(32);
      expect(s!.d.startsWith('M'), c).toBe(true);
      expect(s!.d.length, c).toBeLessThan(1500);
    }
  });
  it('returns null for a code the US map does not draw', () => {
    expect(stateShape('PR')).toBeNull();
    expect(stateShape('')).toBeNull();
  });
  it('tags the states line with its codes, in order', () => {
    const g = placesGroups({ places: [{ kind: 'state', code: 'CA' }, { kind: 'state', code: 'NV' }] } as never);
    expect(g.map(({ kind, items, codes }) => ({ kind, items, codes }))).toEqual([{ kind: 'states', items: ['California', 'Nevada'], codes: ['CA', 'NV'] }]);
  });
});
