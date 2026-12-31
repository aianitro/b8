// What an outline's tooltip says (owner 2026-12-29). Everything here is fabricated.
import { describe, expect, it } from 'vitest';
import type { PlaceMember } from '@b8/contracts/places';
import { deriveTravelMap, type TravelMapFact, type TravelMapItem } from '@b8/contracts/travel';
import { mapWorld } from './mapWorld';
import { mapUs } from './mapUs';
import { outlineTips } from './outlineTips';
import { travelVisits } from '@/lib/travel/travelMap';

const counts = { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 };
const MEMBERS: PlaceMember[] = [
  { id: 4, displayName: 'ZQ Alice', pinColor: 'blue', counts },
  { id: 9, displayName: 'ZQ Bob', pinColor: 'orange', counts },
];
const FACTS: TravelMapFact[] = [
  { memberId: 4, kind: 'country', code: 'FR', status: 'visited', itemId: 5, label: '2001' },
  { memberId: 9, kind: 'country', code: 'DE', status: 'planned', itemId: 1, label: 'Mar 2027' },
  { memberId: 9, kind: 'state', code: 'CA', status: 'visited', itemId: 7, label: '2010' },
];
const shown = (who: number | null) => travelVisits(FACTS).filter((v) => who === null || v.memberId === who);
const said = (t: ReturnType<typeof outlineTips>, key: string) => t[key].lines.map((l) => `${l.name}: ${l.detail}`);

describe('outline tooltips', () => {
  it('gives every outline of the view a named tip, keyed apart from pin rows', () => {
    const t = outlineTips('world', mapWorld, MEMBERS, shown(null), FACTS, null);
    expect(Object.keys(t).length).toBe(Object.keys(mapWorld.outlines).length);
    expect(Object.keys(t).every((k) => k.startsWith('outline-'))).toBe(true);
    expect(t['outline-FR'].place).toBe('France');
    expect(t['outline-JP'].lines).toEqual([]);
  });

  it('lists who went and who plans to, each line linking its travel item', () => {
    const t = outlineTips('world', mapWorld, MEMBERS, shown(null), FACTS, null);
    expect(said(t, 'outline-FR')).toEqual(['ZQ Alice: Visited 2001']);
    expect(t['outline-DE'].lines.map((l) => l.planned)).toEqual([true]);
    expect(t['outline-FR'].lines.map((l) => l.itemId)).toEqual([5]);
    expect(t['outline-DE'].lines.map((l) => l.itemId)).toEqual([1]);
  });

  it('keeps a focused member\'s filled region in its tip though it draws no pin', () => {
    const t = outlineTips('world', mapWorld, MEMBERS, shown(4), FACTS, 4);
    expect(said(t, 'outline-FR')).toEqual(['ZQ Alice: Visited 2001']);
    expect(t['outline-DE'].lines).toEqual([]);
  });

  it('names states on the US map', () => {
    const t = outlineTips('us', mapUs, MEMBERS, shown(null), FACTS, null);
    expect(t['outline-CA'].place).toBe('California');
    expect(said(t, 'outline-CA')).toEqual(['ZQ Bob: Visited 2010']);
    expect(t['outline-FR']).toBeUndefined();
  });

  it('offers "Plan a trip" only where nobody went or plans to', () => {
    const t = outlineTips('world', mapWorld, MEMBERS, shown(null), FACTS, null);
    expect(t['outline-JP'].plan).toEqual({ kind: 'country', code: 'JP' });
    expect(t['outline-FR'].plan).toBeUndefined();
    expect(t['outline-DE'].plan).toBeUndefined();
    const us = outlineTips('us', mapUs, MEMBERS, shown(null), FACTS, null);
    expect(us['outline-NY'].plan).toEqual({ kind: 'state', code: 'NY' });
    expect(us['outline-CA'].plan).toBeUndefined();
  });

  it('judges "nobody" by the focused member alone', () => {
    const t = outlineTips('world', mapWorld, MEMBERS, shown(4), FACTS, 4);
    expect(t['outline-DE'].plan).toEqual({ kind: 'country', code: 'DE' });
    expect(t['outline-FR'].plan).toBeUndefined();
  });
});

// TR1u (SPEC.md R8): an outline tip prints the same label, so a dated place reads its own day.
describe('outline tooltips with a place date (TR1u)', () => {
  const items: TravelMapItem[] = [
    { id: 1, periodStart: '2026-03-01', periodEnd: '2026-03-31', periodLabel: 'Mar 2026', went: false, needsConfirm: false, memberIds: [4], cities: [],
      places: [{ kind: 'country', code: 'FR', visitedOn: '2026-03-14' }, { kind: 'country', code: 'DE', visitedOn: null }] },
  ];
  const facts = deriveTravelMap({ today: '2030-06-15', members: [{ id: 4, pinColor: 'blue' }], items }).facts;
  it('says the place date when set and the period label when not', () => {
    const t = outlineTips('world', mapWorld, MEMBERS, travelVisits(facts), facts, null);
    expect(said(t, 'outline-FR')).toEqual(['ZQ Alice: Visited 14 Mar 2026']);
    expect(said(t, 'outline-DE')).toEqual(['ZQ Alice: Visited Mar 2026']);
  });
});
