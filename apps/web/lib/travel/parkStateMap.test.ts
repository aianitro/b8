// PL7-C14 (plan/tasks/PL7-park-marks-state/SPEC.md "Test cases"): the state a single-state catalog park now supports reaches
// the /travel map through the existing translation in `travelMap.ts`, which PL7 leaves unchanged. Pure: the facts come from
// the contract's `deriveTravelMap`, so this checks the real answer, not a hand-written fact. Fabricated members 1 and 2, the
// catalog park `romo` (Colorado only) and the multi-state `yell`; `today` is the literal `2027-03-10`, never a clock.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { deriveTravelMap, type TravelMapItem } from '@b8/contracts/travel';
import { pinnedVisits, travelHollowPins, travelVisits } from './travelMap';

const TODAY = '2027-03-10';
const members = [
  { id: 1, pinColor: 'blue' as const },
  { id: 2, pinColor: 'orange' as const },
];
const item = (over: Partial<TravelMapItem> & { id: number }): TravelMapItem => ({
  periodStart: '2019-05-01',
  periodEnd: '2019-05-09',
  periodLabel: 'May 1 – May 9, 2019',
  went: false,
  needsConfirm: false,
  places: [{ kind: 'park', code: 'romo' }],
  cities: [],
  memberIds: [1],
  ...over,
});
const upcoming = { periodStart: '2099-06-08', periodEnd: '2099-06-14', periodLabel: 'Jun 8 – Jun 14, 2099' };
const facts = (items: TravelMapItem[]) => deriveTravelMap({ today: TODAY, members, items }).facts;

describe('PL7-C14 a park-derived state on the map', () => {
  it('a planned-only romo draws a hollow pin on CO beside the park', () => {
    expect(travelHollowPins(facts([item({ id: 1, ...upcoming })]), null)).toEqual([
      { kind: 'state', code: 'CO', memberId: 1 },
      { kind: 'park', code: 'romo', memberId: 1 },
    ]);
  });

  it('the hollow CO pin follows the person filter', () => {
    const f = facts([item({ id: 1, ...upcoming, memberIds: [1, 2] })]);
    expect(travelHollowPins(f, 2)).toEqual([
      { kind: 'state', code: 'CO', memberId: 2 },
      { kind: 'park', code: 'romo', memberId: 2 },
    ]);
  });

  it('a visited romo keeps CO in the pinned visits and in the fill', () => {
    const f = facts([item({ id: 1 })]);
    const visits = travelVisits(f);
    expect(visits).toContainEqual({ memberId: 1, kind: 'state', code: 'CO', year: null });
    expect(pinnedVisits(visits, f)).toEqual(visits);
  });

  it('a visited CO elsewhere still hides the planned hollow pin (existing rule)', () => {
    const f = facts([item({ id: 1 }), item({ id: 2, ...upcoming })]);
    expect(travelHollowPins(f, null)).toEqual([]);
  });

  it('a multi-state park draws no state pin', () => {
    const f = facts([item({ id: 1, ...upcoming, places: [{ kind: 'park', code: 'yell' }] })]);
    expect(travelHollowPins(f, null)).toEqual([{ kind: 'park', code: 'yell', memberId: 1 }]);
  });

  it('travelMap.ts carries no PL7 rule of its own: the state comes from the facts', () => {
    const src = readFileSync(join(fileURLToPath(new URL('.', import.meta.url)), 'travelMap.ts'), 'utf8');
    expect(src.includes('PL7')).toBe(false);
  });
});
