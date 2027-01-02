import { describe, expect, it } from 'vitest';
import { detectedRegions, newStatesForStrip, stripRegions, usFirstVisit } from './detectedRegions';
import type { NewPlaceDraft, NewPlaceItem } from './newPlaces';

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

  const past = (id: number, start: string, memberIds: number[], state: string): NewPlaceItem => ({
    id, periodStart: start, tab: 'past', memberIds, places: [{ kind: 'state', code: state }], cities: [],
  });
  const draft = (memberIds: number[], cities: NewPlaceDraft['cities'], places: NewPlaceDraft['places'] = []): NewPlaceDraft => ({
    id: 9, dated: true, precision: 'day', start: '2026-05-01', end: '', memberIds, places, cities,
  });

  it('finds a first US visit through a state or a US city, per member', () => {
    const history = [past(1, '2025-03-01', [1], 'NV')];
    expect(usFirstVisit(history, draft([1, 2], [{ parentKind: 'state', code: 'CA' }]))).toEqual([2]);
    expect(usFirstVisit(history, draft([1], [{ parentKind: 'state', code: 'CA' }]))).toEqual([]);
    expect(usFirstVisit(history, draft([1], [], [{ kind: 'country', code: 'JP' }]))).toEqual([]);
    expect(usFirstVisit(null, draft([2], [{ parentKind: 'state', code: 'CA' }]))).toEqual([]);
  });

  it('marks a strip state new per member, through a city or a single-state park, and none for a null history', () => {
    const history = [past(1, '2025-03-01', [1], 'CA'), { ...past(2, '2025-04-01', [2], 'NV'), places: [{ kind: 'park' as const, code: 'acad' }] }];
    const marks = newStatesForStrip(history, draft([1, 2], [{ parentKind: 'state', code: 'CA' }], [{ kind: 'park', code: 'acad' }]));
    expect(Object.fromEntries(marks)).toEqual({ CA: [2], ME: [1] });
    expect(newStatesForStrip(null, draft([1], [{ parentKind: 'state', code: 'CA' }])).size).toBe(0);
  });

  it('drops the US chip beside states unless the US is new; keeps it when no state is shown', () => {
    const r = detectedRegions({ places: [{ kind: 'country', code: 'MX' }], cities: [{ parentKind: 'state', code: 'CA' }] });
    expect(stripRegions(r, false).countries.map((c) => c.code)).toEqual(['MX']);
    expect(stripRegions(r, true).countries.map((c) => c.code)).toEqual(['MX', 'US']);
    const only = detectedRegions({ places: [{ kind: 'country', code: 'US' }] });
    expect(stripRegions(only, false).countries.map((c) => c.code)).toEqual(['US']);
  });
});
