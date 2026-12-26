// PL2 — how the hollow pins are laid out with the filled ones, pure (PL2-U3, U4). No database, no
// browser, no clock.
//
// TV1d: PL2-U1 and PL2-U2 tested which plans a view lists and which members get a hollow pin, through
// the plan functions that went with the old place model (`lib/places/planPins.ts` keeps only the
// layout). The same "no hollow pin where the member visited" rule for the live map is asserted on
// travel facts in `lib/travel/travelPage.test.ts` (`travelHollowPins`). U3 and U4 test the kept layout
// and are unchanged except that their hollow pins are written out as the literal rows the removed
// function returned for those inputs.
//
// The geometry modules are imported here, as PL1's `placesMap.test.ts` does, because the row layout
// needs the real anchors: a swapped latitude/longitude would move an anchor, and PL1-U2 already checks
// the projection against every catalog point.
//
// EVERYTHING IS FABRICATED: made-up member ids and plan ids, places from the public catalogs.

import { describe, expect, it } from 'vitest';
import type { PlaceVisit } from '@b8/contracts/places';
import { mapWorld } from './mapWorld';
import { mapUs } from './mapUs';
import { PIN_STEP_PX, layoutPins, pinOffsets } from './pins';
import { drawsHollowPin, layoutPlanPins, type HollowPin } from './planPins';

const hollow = (kind: HollowPin['kind'], code: string, memberId: number): HollowPin => ({ kind, code, memberId });
const visit = (memberId: number, kind: PlaceVisit['kind'], code: string, year: number | null = null): PlaceVisit => ({ memberId, kind, code, year });

describe('place pins layout, pure (PL2-U3, U4)', () => {
  it('PL2-U3: filled and hollow pins at one place share one row in member-id order with PL1\'s offsets; a view draws only its kinds', () => {
    const rows = layoutPlanPins(mapWorld, [visit(1, 'country', 'FR')], [hollow('country', 'FR', 2), hollow('country', 'FR', 3)]);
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
    const only = layoutPlanPins(mapWorld, [], [hollow('country', 'JP', 2)]);
    expect(only.map((r) => `${r.kind}-${r.code}`)).toEqual(['country-JP']);
    // Kinds a view does not draw: a state on the World map, a country on the US map, a far park.
    const mixed = [hollow('country', 'FR', 1), hollow('state', 'CA', 1), hollow('park', 'npsa', 1), hollow('park', 'viis', 1), hollow('park', 'yose', 1)];
    expect(layoutPlanPins(mapWorld, [], mixed).map((r) => `${r.kind}-${r.code}`)).toEqual(['country-FR']);
    expect(layoutPlanPins(mapUs, [], mixed).map((r) => `${r.kind}-${r.code}`)).toEqual(['state-CA', 'park-yose']);
    expect(layoutPlanPins(mapUs, [], mixed).map((r) => r.shape)).toEqual(['circle', 'square']);
  });

  it('PL2-U4: with no plans the rows are PL1\'s layoutPins output, field for field, and no hollow pin is drawn', () => {
    const visits = [visit(4, 'country', 'FR', 2001), visit(4, 'country', 'JP'), visit(4, 'state', 'CA'), visit(9, 'country', 'FR'), visit(9, 'park', 'yose'), visit(9, 'park', 'npsa')];
    for (const geo of [mapWorld, mapUs]) {
      const rows = layoutPlanPins(geo, visits, []);
      expect(rows).toStrictEqual(layoutPins(geo, visits));
      expect(drawsHollowPin(rows)).toBe(false);
    }
  });
});
