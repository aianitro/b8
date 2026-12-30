// What a pin's tooltip says (owner 2026-12-24). Everything here is fabricated.
//
// TV1d: the function that built tips from visits and place plans went with the old place model; the
// live map's tips come from travel facts (`travelPinTips`, `lib/travel/travelMap.ts`) in the same
// `PinTip` shape. The three cases below keep their names and their shape assertions (the place name,
// one line per drawn pin in row order, the palette hex, the planned flag, the view and the person
// filter), now fed the equivalent facts. Wording that only plans produced (every planned date of one
// member joined, a typed place name in brackets) has no fact equivalent and is listed as removed in
// EVIDENCE-TV1d.md; a fact's own wording is `factDetail`'s, tested in `travelPage.test.ts`.
import { describe, expect, it } from 'vitest';
import { PIN_PALETTE, type PlaceMember } from '@b8/contracts/places';
import type { TravelMapFact } from '@b8/contracts/travel';
import { mapWorld } from './mapWorld';
import { mapUs } from './mapUs';
import { layoutPlanPins } from './planPins';
import { travelHollowPins, travelPinTips, travelVisits } from '@/lib/travel/travelMap';

const counts = { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 };
const MEMBERS: PlaceMember[] = [
  { id: 4, displayName: 'ZQ Alice', pinColor: 'blue', counts },
  { id: 9, displayName: 'ZQ Bob', pinColor: 'orange', counts },
];
const FACTS: TravelMapFact[] = [
  { memberId: 4, kind: 'country', code: 'DE', status: 'planned', itemId: 2, label: '2 Jun 2028' },
  { memberId: 4, kind: 'country', code: 'FR', status: 'visited', itemId: 5, label: '2001' },
  { memberId: 4, kind: 'country', code: 'FR', status: 'planned', itemId: 3, label: 'Jun 2028' },
  { memberId: 9, kind: 'country', code: 'DE', status: 'planned', itemId: 1, label: 'Mar 2027' },
  { memberId: 9, kind: 'country', code: 'FR', status: 'visited', itemId: 6, label: null },
  { memberId: 9, kind: 'park', code: 'yose', status: 'visited', itemId: 7, label: '2010' },
];
const tips = (geo: typeof mapWorld, who: number | null = null) => {
  const shown = travelVisits(FACTS).filter((v) => who === null || v.memberId === who);
  return travelPinTips(layoutPlanPins(geo, shown, travelHollowPins(FACTS, who)), MEMBERS, FACTS);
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

  it('says the planned date of a hollow pin', () => {
    const t = tips(mapWorld);
    expect(said(t, 'country-DE')).toEqual(['ZQ Alice: Planned 2 Jun 2028', 'ZQ Bob: Planned Mar 2027']);
    expect(t['country-DE'].lines.every((l) => l.planned)).toBe(true);
  });

  it('follows the view and the person filter', () => {
    expect(said(tips(mapUs), 'park-yose')).toEqual(['ZQ Bob: Visited 2010']);
    expect(tips(mapUs)['park-yose'].place).toBe('Yosemite NP');
    expect(said(tips(mapWorld, 9), 'country-FR')).toEqual(['ZQ Bob: Visited']);
  });
});
