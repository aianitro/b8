// PL2a — free-form plans on the map and in the Show filter, pure (PL2a-U1 to U6). No database, no
// browser, no clock: every date is a literal.
//
// A free-form plan's (kind, code) is its PARENT, so `planPins.ts` has no rule of its own for it; these
// cases pin that down. The geometry modules are imported for the real anchors, as PL2's own pure test
// does, so a free-form plan is shown to land exactly where a catalog plan of the parent lands.
//
// EVERYTHING IS FABRICATED: made-up member ids and plan ids, generic place names ("Kyoto", "Osaka",
// "Big Sur"), parents from the public catalogs.

import { describe, expect, it } from 'vitest';
import type { PlaceVisit } from '@b8/contracts/places';
import type { PlacePlan } from '@b8/contracts/placePlans';
import { mapWorld } from './mapWorld';
import { mapUs } from './mapUs';
import { PIN_STEP_PX, pinOffsets } from './pins';
import { drawsHollowPin, hollowPins, layoutPlanPins, plansForWho } from './planPins';

const plan = (id: number, kind: PlacePlan['kind'], code: string, date: string, memberIds: number[]): PlacePlan => ({ id, kind, code, date, memberIds });
const free = (id: number, kind: 'country' | 'state', code: string, name: string, date: string, memberIds: number[]): PlacePlan =>
  ({ id, kind, code, name, date, memberIds });
const visit = (memberId: number, kind: PlaceVisit['kind'], code: string, year: number | null = null): PlaceVisit => ({ memberId, kind, code, year });

describe('free-form place plans, pure (PL2a-U1 to U6)', () => {
  it('PL2a-U1: several plans of one member in one parent, named or not, draw ONE hollow pin', () => {
    const plans = [
      free(1, 'country', 'JP', 'Kyoto', '2030-01-01', [2]),
      free(2, 'country', 'JP', 'Osaka', '2030-01-01', [2]),
      plan(3, 'country', 'JP', '2030-02', [2]),
    ];
    expect(hollowPins(plans, [], null)).toEqual([{ kind: 'country', code: 'JP', memberId: 2 }]);
    // One free-form and one catalog plan for the same member and parent: still one.
    expect(hollowPins([free(4, 'state', 'CA', 'Big Sur', '2030-01-01', [5]), plan(5, 'state', 'CA', '2031-01', [5])], [], null))
      .toEqual([{ kind: 'state', code: 'CA', memberId: 5 }]);
    // Other members of the same plans still each get theirs.
    expect(hollowPins([free(1, 'country', 'JP', 'Kyoto', '2030-01-01', [1, 2]), free(2, 'country', 'JP', 'Osaka', '2030-01-01', [2, 3])], [], null))
      .toEqual([1, 2, 3].map((memberId) => ({ kind: 'country', code: 'JP', memberId })));
  });

  it('PL2a-U2: a member who visited the PARENT gets no hollow pin from a free-form plan; a visit elsewhere does not suppress it', () => {
    const plans = [free(1, 'country', 'JP', 'Kyoto', '2030-01-01', [1, 2])];
    expect(hollowPins(plans, [visit(1, 'country', 'JP', 2001)], null).map((h) => h.memberId)).toEqual([2]);
    expect(hollowPins(plans, [visit(1, 'country', 'FR', 2001)], null).map((h) => h.memberId)).toEqual([1, 2]);
    // A state parent and a country visit with the same letters are different places.
    expect(hollowPins([free(2, 'state', 'DE', 'Springfield', '2030-01-01', [1])], [visit(1, 'country', 'DE')], null).map((h) => h.memberId)).toEqual([1]);
  });

  it('PL2a-U3: a free-form plan pins at its parent in the view that draws the parent\'s kind, with PL1\'s offsets, one row per parent', () => {
    const kyoto = [free(1, 'country', 'JP', 'Kyoto', '2030-01-01', [2, 3])];
    const catalogJp = [plan(9, 'country', 'JP', '2030-01-01', [2, 3])];
    const world = layoutPlanPins(mapWorld, [], hollowPins(kyoto, [], null));
    expect(world.map((r) => `${r.kind}-${r.code}`)).toEqual(['country-JP']);
    expect(world[0].pins.every((p) => p.planned === true)).toBe(true);
    expect(world[0].pins.map((p) => p.offset)).toEqual(pinOffsets([2, 3], PIN_STEP_PX).map((p) => p.offset));
    // Exactly the row a catalog plan of the parent draws, anchor and all.
    expect(world).toStrictEqual(layoutPlanPins(mapWorld, [], hollowPins(catalogJp, [], null)));
    // A country parent is not on the US map.
    expect(layoutPlanPins(mapUs, [], hollowPins(kyoto, [], null))).toEqual([]);
    // A state parent: no World row, one US row at the state's anchor.
    const bigSur = [free(2, 'state', 'CA', 'Big Sur', '2030-01-01', [3])];
    expect(layoutPlanPins(mapWorld, [], hollowPins(bigSur, [], null))).toEqual([]);
    const us = layoutPlanPins(mapUs, [], hollowPins(bigSur, [], null));
    expect(us.map((r) => `${r.kind}-${r.code}`)).toEqual(['state-CA']);
    expect(us).toStrictEqual(layoutPlanPins(mapUs, [], hollowPins([plan(8, 'state', 'CA', '2030-01-01', [3])], [], null)));
    // A catalog and a free-form JP plan together: one row, never two.
    const both = layoutPlanPins(mapWorld, [visit(1, 'country', 'JP')], hollowPins([...kyoto, ...catalogJp], [visit(1, 'country', 'JP')], null));
    expect(both).toHaveLength(1);
    expect(both[0].pins.map((p) => [p.memberId, p.planned === true])).toEqual([[1, false], [2, true], [3, true]]);
    expect(drawsHollowPin(both)).toBe(true);
  });

  it('PL2a-U4: who keeps a free-form plan naming that member, with all its members, and only their pin', () => {
    const plans = [free(1, 'country', 'JP', 'Kyoto', '2030-01-01', [1, 2]), free(2, 'country', 'JP', 'Osaka', '2030-01-01', [3])];
    const kept = plansForWho(plans, 2);
    expect(kept.map((p) => p.id)).toEqual([1]);
    expect(kept[0].memberIds).toEqual([1, 2]);
    expect(kept[0].name).toBe('Kyoto');
    expect(plansForWho(plans, 3).map((p) => p.id)).toEqual([2]);
    expect(plansForWho(plans, null)).toEqual(plans);
    expect(hollowPins(plans, [], 2)).toEqual([{ kind: 'country', code: 'JP', memberId: 2 }]);
  });

  it('PL2a-U5: plans with no name give exactly PL2\'s output, field by field', () => {
    const catalog = [plan(1, 'country', 'FR', '2030-01-01', [1, 2]), plan(2, 'state', 'CA', '2030-01', [3]), plan(3, 'park', 'yose', '2030-02', [1])];
    const visits = [visit(1, 'country', 'FR', 2001)];
    const pins = hollowPins(catalog, visits, null);
    expect(pins).toStrictEqual([
      { kind: 'country', code: 'FR', memberId: 2 },
      { kind: 'state', code: 'CA', memberId: 3 },
      { kind: 'park', code: 'yose', memberId: 1 },
    ]);
    // Adding a name to a plan changes no pin when its parent and members are the same.
    const named = [free(1, 'country', 'FR', 'Paris', '2030-01-01', [1, 2]), catalog[1], catalog[2]];
    expect(hollowPins(named, visits, null)).toStrictEqual(pins);
    for (const geo of [mapWorld, mapUs]) {
      expect(layoutPlanPins(geo, visits, hollowPins(named, visits, null))).toStrictEqual(layoutPlanPins(geo, visits, pins));
    }
  });

  it('PL2a-U6: the name is not a pin key and never reaches a pin entry', () => {
    const plans = [free(1, 'country', 'JP', 'Kyoto', '2030-01-01', [4]), free(2, 'country', 'JP', 'Osaka', '2030-01-01', [4])];
    const pins = hollowPins(plans, [], null);
    expect(pins).toHaveLength(1);
    expect(Object.keys(pins[0]).sort()).toEqual(['code', 'kind', 'memberId']);
    const rows = layoutPlanPins(mapWorld, [], pins);
    expect(rows).toHaveLength(1);
    expect(rows[0].pins).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toMatch(/Kyoto|Osaka|"name"/);
  });
});
