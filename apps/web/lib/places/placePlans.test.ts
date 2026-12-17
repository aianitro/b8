// PL2 — which plans a view lists and which hollow pins it draws, pure (PL2-U1 to U4). No database, no
// browser, no clock: every `today` is a literal.
//
// The geometry modules are imported here, as PL1's `placesMap.test.ts` does, because the row layout
// needs the real anchors: a swapped latitude/longitude would move an anchor, and PL1-U2 already checks
// the projection against every catalog point.
//
// EVERYTHING IS FABRICATED: made-up member ids and plan ids, places from the public catalogs.

import { describe, expect, it } from 'vitest';
import type { PlaceVisit } from '@b8/contracts/places';
import type { PlacePlan } from '@b8/contracts/placePlans';
import { mapWorld } from './mapWorld';
import { mapUs } from './mapUs';
import { PIN_STEP_PX, layoutPins, pinOffsets } from './pins';
import { drawsHollowPin, groupPlans, hollowPins, layoutPlanPins, plansForWho } from './planPins';

const plan = (id: number, kind: PlacePlan['kind'], code: string, date: string, memberIds: number[]): PlacePlan => ({ id, kind, code, date, memberIds });
const visit = (memberId: number, kind: PlaceVisit['kind'], code: string, year: number | null = null): PlaceVisit => ({ memberId, kind, code, year });

describe('place plans, pure (PL2-U1 to U4)', () => {
  it('PL2-U1: a member who visited a place gets no hollow pin there; two plans for one member at one place draw one pin', () => {
    const plans = [plan(1, 'country', 'FR', '2030-01-01', [1, 2])];
    expect(hollowPins(plans, [visit(1, 'country', 'FR', 2001)], null)).toEqual([{ kind: 'country', code: 'FR', memberId: 2 }]);
    const twice = [plan(1, 'country', 'JP', '2030-01-01', [2]), plan(2, 'country', 'JP', '2031-05', [2])];
    expect(hollowPins(twice, [], null)).toEqual([{ kind: 'country', code: 'JP', memberId: 2 }]);
    // A place the visits do not mention: every member hollow.
    expect(hollowPins([plan(3, 'state', 'CA', '2030-01', [3, 1])], [visit(1, 'country', 'FR')], null))
      .toEqual([{ kind: 'state', code: 'CA', memberId: 1 }, { kind: 'state', code: 'CA', memberId: 3 }]);
    // A visit by member 2 elsewhere, or by another member here, does not suppress member 2's pin.
    expect(hollowPins([plan(4, 'country', 'AU', '2030-01-01', [2])], [visit(2, 'country', 'DE'), visit(1, 'country', 'AU')], null))
      .toEqual([{ kind: 'country', code: 'AU', memberId: 2 }]);
    // The same code under another kind is another place.
    expect(hollowPins([plan(5, 'state', 'DE', '2030-01-01', [2])], [visit(2, 'country', 'DE')], null))
      .toEqual([{ kind: 'state', code: 'DE', memberId: 2 }]);
  });

  it('PL2-U2: who keeps the plans naming that member, each still with all its members, and only their hollow pins', () => {
    const plans = [
      plan(1, 'park', 'yose', '2030-01-01', [3]),
      plan(2, 'country', 'JP', '2030-02-01', [2, 3]),
      plan(3, 'state', 'CA', '2030-03', [1]),
    ];
    const kept = plansForWho(plans, 3);
    expect(kept.map((p) => p.id)).toEqual([1, 2]);
    expect(kept[1].memberIds).toEqual([2, 3]);
    expect(kept[1]).toBe(plans[1]);
    expect(plansForWho(plans, null)).toEqual(plans);
    expect(plansForWho(plans, 99)).toEqual([]);
    expect(hollowPins(plans, [], 3)).toEqual([{ kind: 'country', code: 'JP', memberId: 3 }, { kind: 'park', code: 'yose', memberId: 3 }]);
    expect(hollowPins(plans, [], null)).toHaveLength(4);
    // Grouping keeps the server's order and uses the contract's past rule (today and this month are not past).
    const dated = [plan(1, 'country', 'AU', '2027-03-11', [1]), plan(2, 'country', 'FR', '2027-02', [1]),
      plan(3, 'country', 'JP', '2027-03', [1]), plan(4, 'country', 'DE', '2027-03-12', [1])];
    const g = groupPlans(dated, '2027-03-12');
    expect(g.past.map((p) => p.id)).toEqual([1, 2]);
    expect(g.upcoming.map((p) => p.id)).toEqual([3, 4]);
  });

  it('PL2-U3: filled and hollow pins at one place share one row in member-id order with PL1\'s offsets; a view draws only its kinds', () => {
    const plans = [plan(1, 'country', 'FR', '2030-01-01', [3, 2])];
    const rows = layoutPlanPins(mapWorld, [visit(1, 'country', 'FR')], hollowPins(plans, [visit(1, 'country', 'FR')], null));
    expect(rows).toHaveLength(1);
    const pins = rows[0].pins;
    expect(pins.map((p) => p.memberId)).toEqual([1, 2, 3]);
    expect(pins.map((p) => p.offset)).toEqual(pinOffsets([1, 2, 3], PIN_STEP_PX).map((p) => p.offset));
    let sum = 0;
    for (const p of pins) sum += p.offset;
    expect(Math.abs(sum)).toBeLessThan(1e-9);
    for (let i = 1; i < pins.length; i += 1) expect(pins[i].offset - pins[i - 1].offset).toBeGreaterThanOrEqual(PIN_STEP_PX);
    expect(pins.map((p) => p.planned === true)).toEqual([false, true, true]);
    expect('planned' in pins[0]).toBe(false);
    expect(drawsHollowPin(rows)).toBe(true);
    // The anchor is PL1's, so a swapped latitude/longitude would differ here as it does in PL1-U2.
    const pl1 = layoutPins(mapWorld, [visit(1, 'country', 'FR')])[0];
    expect([rows[0].anchorX, rows[0].anchorY]).toEqual([pl1.anchorX, pl1.anchorY]);
    // Only planned members: still a row.
    const only = layoutPlanPins(mapWorld, [], hollowPins([plan(2, 'country', 'JP', '2030-01-01', [2])], [], null));
    expect(only.map((r) => `${r.kind}-${r.code}`)).toEqual(['country-JP']);
    // Kinds a view does not draw: a state on the World map, a country on the US map, a far park.
    const mixed = [plan(1, 'state', 'CA', '2030-01', [1]), plan(2, 'country', 'FR', '2030-01', [1]),
      plan(3, 'park', 'npsa', '2030-01', [1]), plan(4, 'park', 'viis', '2030-01', [1]), plan(5, 'park', 'yose', '2030-01', [1])];
    const hollow = hollowPins(mixed, [], null);
    expect(layoutPlanPins(mapWorld, [], hollow).map((r) => `${r.kind}-${r.code}`)).toEqual(['country-FR']);
    expect(layoutPlanPins(mapUs, [], hollow).map((r) => `${r.kind}-${r.code}`)).toEqual(['state-CA', 'park-yose']);
    expect(layoutPlanPins(mapUs, [], hollow).map((r) => r.shape)).toEqual(['circle', 'square']);
  });

  it('PL2-U4: with no plans the rows are PL1\'s layoutPins output, field for field, and no hollow pin is drawn', () => {
    const visits = [visit(4, 'country', 'FR', 2001), visit(4, 'country', 'JP'), visit(4, 'state', 'CA'), visit(9, 'country', 'FR'), visit(9, 'park', 'yose'), visit(9, 'park', 'npsa')];
    for (const geo of [mapWorld, mapUs]) {
      const rows = layoutPlanPins(geo, visits, hollowPins([], visits, null));
      expect(rows).toStrictEqual(layoutPins(geo, visits));
      expect(drawsHollowPin(rows)).toBe(false);
    }
    expect(hollowPins([], visits, null)).toEqual([]);
  });
});
