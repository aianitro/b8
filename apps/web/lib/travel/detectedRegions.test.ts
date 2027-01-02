import { describe, expect, it } from 'vitest';
import { detectedRegions } from './detectedRegions';

describe('detectedRegions', () => {
  it('derives states from cities, typed places and single-state parks, and adds the US', () => {
    const r = detectedRegions({
      places: [{ kind: 'country', code: 'JP' }, { kind: 'park', code: 'acad' }, { kind: 'state', code: 'NV', name: 'Town' }],
      cities: [{ parentKind: 'state', code: 'CA' }, { parentKind: 'country', code: 'FR' }, { parentKind: 'state', code: 'CA' }],
    });
    expect(r.states.map((s) => s.code)).toEqual(['CA', 'ME', 'NV']);
    expect(r.countries.map((c) => c.code)).toEqual(['FR', 'JP', 'US']);
  });

  it('marks no state for a park outside the states, and draws nothing for an empty item', () => {
    expect(detectedRegions({ places: [{ kind: 'park', code: 'npsa' }] })).toEqual({ countries: [], states: [] });
    expect(detectedRegions({ places: [], cities: [] })).toEqual({ countries: [], states: [] });
  });

  it('skips codes outside the catalog and keeps territories as countries', () => {
    const r = detectedRegions({ places: [{ kind: 'country', code: 'ZZ' }, { kind: 'territory', code: 'PF' }, { kind: 'state', code: 'QQ' }] });
    expect(r).toEqual({ countries: [{ code: 'PF', name: expect.any(String) }], states: [] });
  });
});
