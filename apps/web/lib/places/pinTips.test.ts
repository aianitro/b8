// What a pin's tooltip says (owner 2026-12-24). Everything here is fabricated.
import { describe, expect, it } from 'vitest';
import { PIN_PALETTE, type PlaceMember, type PlaceVisit } from '@b8/contracts/places';
import type { PlacePlan } from '@b8/contracts/placePlans';
import { mapWorld } from './mapWorld';
import { mapUs } from './mapUs';
import { hollowPins, layoutPlanPins } from './planPins';
import { pinTips } from './pinTips';

const counts = { countries: 0, states: 0, parks: 0 };
const MEMBERS: PlaceMember[] = [
  { id: 4, displayName: 'ZQ Alice', pinColor: 'blue', counts },
  { id: 9, displayName: 'ZQ Bob', pinColor: 'orange', counts },
];
const VISITS: PlaceVisit[] = [
  { memberId: 9, kind: 'country', code: 'FR', year: null },
  { memberId: 4, kind: 'country', code: 'FR', year: 2001 },
  { memberId: 9, kind: 'park', code: 'yose', year: 2010 },
];
const PLANS: PlacePlan[] = [
  { id: 1, kind: 'country', code: 'DE', date: '2027-03', memberIds: [9], name: 'ZQ Town' },
  { id: 2, kind: 'country', code: 'DE', date: '2028-06-02', memberIds: [4, 9] },
  { id: 3, kind: 'country', code: 'FR', date: '2028-06', memberIds: [4] },
];
const tips = (geo: typeof mapWorld, who: number | null = null) => {
  const shown = VISITS.filter((v) => who === null || v.memberId === who);
  return pinTips(layoutPlanPins(geo, shown, hollowPins(PLANS, VISITS, who)), MEMBERS, VISITS, PLANS);
};
const said = (t: ReturnType<typeof tips>, key: string) => t[key].lines.map((l) => `${l.name}: ${l.detail}`);

describe('pin tooltips', () => {
  it('names the place and each drawn pin\'s member in row order, with the year when there is one', () => {
    const t = tips(mapWorld);
    expect(Object.keys(t).sort()).toEqual(['country-DE', 'country-FR']);
    expect(t['country-FR'].place).toBe('France');
    // Alice also plans France again; her pin there is the filled one, so the tip says visited.
    expect(said(t, 'country-FR')).toEqual(['ZQ Alice: Visited 2001', 'ZQ Bob: Visited']);
    expect(t['country-FR'].lines.map((l) => [l.hex, l.planned])).toEqual([[PIN_PALETTE[0].hex, false], [PIN_PALETTE[1].hex, false]]);
  });

  it('says every planned date of a hollow pin, with a typed place name', () => {
    const t = tips(mapWorld);
    expect(said(t, 'country-DE')).toEqual(['ZQ Alice: Planned 2 Jun 2028', 'ZQ Bob: Planned Mar 2027 (ZQ Town), 2 Jun 2028']);
    expect(t['country-DE'].lines.every((l) => l.planned)).toBe(true);
  });

  it('follows the view and the person filter', () => {
    expect(said(tips(mapUs), 'park-yose')).toEqual(['ZQ Bob: Visited 2010']);
    expect(said(tips(mapWorld, 9), 'country-FR')).toEqual(['ZQ Bob: Visited']);
  });
});
