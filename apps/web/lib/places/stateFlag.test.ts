import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mapUs } from './mapUs';
import { stateFlagSrc } from './stateFlag';
import { placesGroups } from '@/components/TripItemsList';

describe('state flags on /travel list rows', () => {
  it('has a bundled flag for every state and DC the US map draws', () => {
    const codes = Object.keys(mapUs.outlines);
    expect(codes.length).toBe(51);
    for (const c of codes) {
      const src = stateFlagSrc(c);
      expect(src, c).not.toBeNull();
      expect(existsSync(join(__dirname, '../../public', src!)), c).toBe(true);
    }
  });
  it('returns null for a code with no flag', () => {
    expect(stateFlagSrc('PR')).toBeNull();
    expect(stateFlagSrc('')).toBeNull();
  });
  it('tags the states line with its codes, in order', () => {
    const g = placesGroups({ places: [{ kind: 'state', code: 'CA' }, { kind: 'state', code: 'NV' }] } as never);
    expect(g.map(({ kind, items, codes }) => ({ kind, items, codes }))).toEqual([{ kind: 'states', items: ['California', 'Nevada'], codes: ['CA', 'NV'] }]);
  });
});
