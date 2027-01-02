// PL7 contract cases PL7-C1 to PL7-C13, C15, C16 and the baseline PL7-B1 (plan/tasks/PL7-park-marks-state/SPEC.md "Test
// cases"); PL7-C14 lives in apps/web/lib/travel/parkStateMap.test.ts because it reads the web map module. Pure: no database,
// no clock, no network. `today` and every date are literals (2019 and 2021 for past, 2099 for upcoming); members are the
// fabricated ids 1 and 2 (3 is listed on an item but absent from `members`), the towns are fabricated (Zqtown, Zqville), and
// every park is a catalog code whose `states` the test reads back from the catalog rather than restating.

import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PLACE_PARKS } from './placesCatalog';
import { TravelMapResponseSchema, deriveTravelMap } from './travel';
import type { TravelMapItem, TravelMapMemberInput } from './travel';

const TODAY = '2027-03-10';

const item = (over: Partial<TravelMapItem> & { id: number }): TravelMapItem => ({
  periodStart: '2019-05-01',
  periodEnd: '2019-05-09',
  periodLabel: 'May 1 – May 9, 2019',
  went: false,
  needsConfirm: false,
  places: [],
  cities: [],
  memberIds: [1],
  ...over,
});

const upcoming = { periodStart: '2099-06-08', periodEnd: '2099-06-14', periodLabel: 'Jun 8 – Jun 14, 2099' };
const undated = { periodStart: null, periodEnd: null, periodLabel: 'Date unknown' };

const members: TravelMapMemberInput[] = [
  { id: 1, pinColor: 'blue' },
  { id: 2, pinColor: 'orange' },
];

const map = (items: TravelMapItem[], who: TravelMapMemberInput[] = members) => deriveTravelMap({ today: TODAY, members: who, items });
const factsOf = (items: TravelMapItem[]) => map(items).facts.map((f) => `${f.memberId}:${f.kind}:${f.code}:${f.status}`);
const park = (code: string, extra: { visitedOn?: string; visitedUntil?: string } = {}) => ({ kind: 'park' as const, code, ...extra });
const stateFacts = (items: TravelMapItem[], code: string) => map(items).facts.filter((f) => f.kind === 'state' && f.code === code);
const ZERO = { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 };

/** The catalog's `states` for a park, read back so a test never restates the catalog. */
function catalogStates(code: string): readonly string[] {
  const p = PLACE_PARKS.find((x) => x.code === code);
  if (p === undefined) throw new Error(`no catalog park ${code}`);
  return p.states;
}

describe('PL7 the catalog entries the cases rely on', () => {
  it('romo and grsa are CO only, zion UT only; yell, grsm, deva span several states; npsa and viis sit in AS and VI', () => {
    expect(catalogStates('romo')).toEqual(['CO']);
    expect(catalogStates('grsa')).toEqual(['CO']);
    expect(catalogStates('zion')).toEqual(['UT']);
    expect(catalogStates('yell').length).toBeGreaterThan(1);
    expect(catalogStates('grsm').length).toBeGreaterThan(1);
    expect(catalogStates('deva').length).toBeGreaterThan(1);
    expect(catalogStates('npsa')).toEqual(['AS']);
    expect(catalogStates('viis')).toEqual(['VI']);
    expect(PLACE_PARKS.some((p) => p.code === 'zzzz')).toBe(false);
  });
});

describe('PL7-C1 a past single-state park marks its state', () => {
  it('yields the CO fact beside the park fact, not pinless, and counts one state and one park', () => {
    const items = [item({ id: 1, places: [park('romo')] })];
    expect(factsOf(items)).toEqual(['1:state:CO:visited', '1:park:romo:visited']);
    const co = stateFacts(items, 'CO')[0];
    expect(co).toBeDefined();
    expect(Object.hasOwn(co ?? {}, 'pinless')).toBe(false);
    expect(map(items).members[0]?.counts).toEqual({ countries: 0, states: 1, parks: 1, territories: 0, cities: 0 });
  });

  it('never marks the United States or any country (negative control 3)', () => {
    const r = map([item({ id: 1, places: [park('romo')] })]);
    expect(r.facts.some((f) => f.kind === 'country')).toBe(false);
    expect(r.members[0]?.counts.countries).toBe(0);
  });
});

describe('PL7-C2 an upcoming single-state park plans its state (the reported defect)', () => {
  it('yields a planned CO fact with no pinless key, and counts no state', () => {
    const items = [item({ id: 1, ...upcoming, places: [park('romo')] })];
    expect(factsOf(items)).toEqual(['1:state:CO:planned', '1:park:romo:planned']);
    const co = stateFacts(items, 'CO')[0];
    expect(co?.label).toBe('Jun 8 – Jun 14, 2099');
    expect(Object.hasOwn(co ?? {}, 'pinless')).toBe(false);
    expect(map(items).members[0]?.counts).toEqual(ZERO);
  });
});

describe('PL7-C3 past and upcoming items with the same park', () => {
  it('give CO visited and planned, one fact each, visited first', () => {
    const items = [item({ id: 1, places: [park('romo')] }), item({ id: 2, ...upcoming, places: [park('romo')] })];
    expect(factsOf(items)).toEqual(['1:state:CO:visited', '1:state:CO:planned', '1:park:romo:visited', '1:park:romo:planned']);
    expect(map(items).members[0]?.counts.states).toBe(1);
  });
});

describe('PL7-C4 two parks in one state on one item', () => {
  it('give one CO fact, one state counted and two parks', () => {
    const items = [item({ id: 1, places: [park('romo'), park('grsa')] })];
    expect(factsOf(items)).toEqual(['1:state:CO:visited', '1:park:grsa:visited', '1:park:romo:visited']);
    expect(map(items).members[0]?.counts).toEqual({ countries: 0, states: 1, parks: 2, territories: 0, cities: 0 });
  });
});

describe('PL7-C5 a park in several states marks none (yell)', () => {
  it('past and upcoming yield only the park facts and no state count', () => {
    const items = [item({ id: 1, places: [park('yell')] }), item({ id: 2, ...upcoming, places: [park('yell')] })];
    expect(factsOf(items)).toEqual(['1:park:yell:visited', '1:park:yell:planned']);
    expect(map(items).members[0]?.counts).toEqual({ countries: 0, states: 0, parks: 1, territories: 0, cities: 0 });
  });
});

describe('PL7-C6 grsm and deva mark none', () => {
  it.each(['grsm', 'deva'])('%s past and upcoming yield only the park facts', (code) => {
    const items = [item({ id: 1, places: [park(code)] }), item({ id: 2, ...upcoming, places: [park(code)] })];
    expect(factsOf(items)).toEqual([`1:park:${code}:visited`, `1:park:${code}:planned`]);
    expect(map(items).members[0]?.counts.states).toBe(0);
  });
});

describe('PL7-C7 a park whose one state code is not a catalog state marks none', () => {
  it('npsa and viis yield only their park facts, no AS or VI state, no state count', () => {
    const items = [item({ id: 1, places: [park('npsa'), park('viis')] }), item({ id: 2, ...upcoming, places: [park('npsa'), park('viis')] })];
    const r = map(items);
    expect(factsOf(items)).toEqual(['1:park:npsa:visited', '1:park:npsa:planned', '1:park:viis:visited', '1:park:viis:planned']);
    expect(r.facts.some((f) => f.kind === 'state' || f.kind === 'territory' || f.kind === 'country')).toBe(false);
    expect(r.members[0]?.counts).toEqual({ countries: 0, states: 0, parks: 2, territories: 0, cities: 0 });
  });
});

describe('PL7-C8 an orphan park code', () => {
  it('yields no fact, no count and no state', () => {
    const r = map([item({ id: 1, places: [park('zzzz')] }), item({ id: 2, ...upcoming, places: [park('zzzz')] })]);
    expect(r.facts).toEqual([]);
    expect(r.members[0]?.counts).toEqual(ZERO);
  });
});

describe('PL7-C9 a park and its state by hand on one item', () => {
  it('merge into exactly one CO fact per status, counted once', () => {
    const items = [
      item({ id: 1, places: [park('romo'), { kind: 'state', code: 'CO' }] }),
      item({ id: 2, ...upcoming, places: [{ kind: 'state', code: 'CO' }, park('romo')] }),
    ];
    expect(factsOf(items)).toEqual(['1:state:CO:visited', '1:state:CO:planned', '1:park:romo:visited', '1:park:romo:planned']);
    expect(map(items).members[0]?.counts.states).toBe(1);
  });
});

describe('PL7-C10 a park and a resolved city in its state', () => {
  const city = { parentKind: 'state' as const, code: 'CO', name: 'Zqtown', lat: 39.5, lon: -105.5 };

  it('give one CO fact with NO pinless key: the park support is plain', () => {
    const co = stateFacts([item({ id: 1, places: [park('romo')], cities: [city] })], 'CO');
    expect(co).toHaveLength(1);
    expect(Object.hasOwn(co[0] ?? {}, 'pinless')).toBe(false);
  });

  it('control: the resolved city alone still gives a pinless CO (PL4 unchanged)', () => {
    const co = stateFacts([item({ id: 1, cities: [city] })], 'CO');
    expect(co).toHaveLength(1);
    expect(co[0]?.pinless).toBe(true);
  });

  it('the park on one item and the city alone on another still merge to a non-pinless fact', () => {
    const co = stateFacts([item({ id: 1, cities: [city] }), item({ id: 2, periodStart: '2019-07-01', periodEnd: '2019-07-02', places: [park('romo')] })], 'CO');
    expect(co).toHaveLength(1);
    expect(Object.hasOwn(co[0] ?? {}, 'pinless')).toBe(false);
    expect(co[0]?.itemId).toBe(1);
  });
});

describe('PL7-C11 a park and an unresolved city in its state', () => {
  it('give one CO fact, not pinless', () => {
    const co = stateFacts([item({ id: 1, places: [park('romo')], cities: [{ parentKind: 'state', code: 'CO', name: 'Zqville', lat: null, lon: null }] })], 'CO');
    expect(co).toHaveLength(1);
    expect(Object.hasOwn(co[0] ?? {}, 'pinless')).toBe(false);
  });
});

describe('PL7-C12 only members listed on the item, and present in members', () => {
  it('member 2 is not on the item and gets no CO fact; member 3 is not in members and is ignored', () => {
    const r = map([item({ id: 1, memberIds: [1, 3], places: [park('romo')] })]);
    expect(r.facts.map((f) => `${f.memberId}:${f.kind}:${f.code}`)).toEqual(['1:state:CO', '1:park:romo']);
    expect(r.members.map((m) => m.counts.states)).toEqual([1, 0]);
    expect(r.members.map((m) => m.id)).toEqual([1, 2]);
  });

  it('an item with the park but no member, or members and no place, yields nothing', () => {
    expect(map([item({ id: 1, memberIds: [], places: [park('romo')] })]).facts).toEqual([]);
    expect(map([item({ id: 1, places: [] })]).facts).toEqual([]);
    expect(map([]).facts).toEqual([]);
  });
});

describe('PL7-C13 the state label', () => {
  it('takes the park visit day when nothing else on the item carries one', () => {
    const items = [item({ id: 1, places: [park('romo', { visitedOn: '2019-03-14' })], periodStart: '2019-03-01', periodEnd: '2019-03-31', periodLabel: 'Mar 2019' })];
    expect(stateFacts(items, 'CO')[0]?.label).toBe('14 Mar 2019');
    expect(map(items).facts.find((f) => f.kind === 'park')?.label).toBe('14 Mar 2019');
  });

  it('takes a park visit range the same way, and the earliest start among the supports', () => {
    const items = [item({ id: 1, places: [park('romo', { visitedOn: '2019-05-06', visitedUntil: '2019-05-08' }), park('grsa', { visitedOn: '2019-05-03' })] })];
    expect(stateFacts(items, 'CO')[0]?.label).toBe('3 May 2019');
    const ranged = [item({ id: 1, places: [park('romo', { visitedOn: '2019-05-06', visitedUntil: '2019-05-08' })] })];
    expect(stateFacts(ranged, 'CO')[0]?.label).toBe('6–8 May 2019');
  });

  it('a multi-state park on the item never supplies the state label', () => {
    const items = [item({ id: 1, places: [park('romo'), park('yell', { visitedOn: '2019-05-02' })] })];
    expect(stateFacts(items, 'CO')[0]?.label).toBe('May 1 – May 9, 2019');
  });

  it('with no visit day is the item period label, and null for an undated item', () => {
    expect(stateFacts([item({ id: 1, places: [park('romo')] })], 'CO')[0]?.label).toBe('May 1 – May 9, 2019');
    const r = map([item({ id: 1, ...undated, places: [park('romo')] })]);
    expect(r.facts.map((f) => [f.kind, f.code, f.label])).toEqual([['state', 'CO', null], ['park', 'romo', null]]);
  });

  it('a malformed park visit end does not throw and is read as no end', () => {
    const items = [item({ id: 1, places: [park('romo', { visitedOn: '2019-05-06', visitedUntil: 'nope' })] })];
    expect(() => map(items)).not.toThrow();
    expect(stateFacts(items, 'CO')[0]?.label).toBe('6 May 2019');
  });

  it('the park fact label is unchanged by the state support', () => {
    const items = [item({ id: 1, places: [park('romo'), { kind: 'state', code: 'CO', visitedOn: '2019-05-02' }] })];
    expect(stateFacts(items, 'CO')[0]?.label).toBe('2 May 2019');
    expect(map(items).facts.find((f) => f.kind === 'park')?.label).toBe('May 1 – May 9, 2019');
  });

  it('across two past items the 2019 item wins over the 2021 one, whichever is listed first', () => {
    const y2021 = item({ id: 1, periodStart: '2021-08-01', periodEnd: '2021-08-05', periodLabel: 'Aug 1 – Aug 5, 2021', places: [park('romo')] });
    const y2019 = item({ id: 2, places: [park('romo')] });
    expect(stateFacts([y2021, y2019], 'CO')[0]?.itemId).toBe(2);
    expect(stateFacts([y2019, y2021], 'CO')[0]?.itemId).toBe(2);
  });
});

describe('PL7-C15 the order of facts', () => {
  it('country, state by code, park by code, visited before planned', () => {
    const places = [{ kind: 'country' as const, code: 'FR' }, park('romo'), park('zion'), { kind: 'state' as const, code: 'AZ' }];
    const items = [item({ id: 1, ...upcoming, places }), item({ id: 2, places })];
    expect(factsOf(items)).toEqual([
      '1:country:FR:visited',
      '1:country:FR:planned',
      '1:state:AZ:visited',
      '1:state:AZ:planned',
      '1:state:CO:visited',
      '1:state:CO:planned',
      '1:state:UT:visited',
      '1:state:UT:planned',
      '1:park:romo:visited',
      '1:park:romo:planned',
      '1:park:zion:visited',
      '1:park:zion:planned',
    ]);
  });

  it('is the same whichever order the item lists its places or the items come in', () => {
    const a = [item({ id: 1, places: [park('zion'), park('romo')] }), item({ id: 2, ...upcoming, places: [park('romo')] })];
    const b = [item({ id: 2, ...upcoming, places: [park('romo')] }), item({ id: 1, places: [park('romo'), park('zion')] })];
    expect(JSON.stringify(map(a))).toBe(JSON.stringify(map(b)));
  });
});

describe('PL7-C16 the answer shape', () => {
  const cases: Array<[string, TravelMapItem[]]> = [
    ['past romo', [item({ id: 1, places: [park('romo')] })]],
    ['upcoming romo', [item({ id: 1, ...upcoming, places: [park('romo')] })]],
    ['undated romo with a city', [item({ id: 1, ...undated, places: [park('romo')], cities: [{ parentKind: 'state', code: 'CO', name: 'Zqtown', lat: 39.5, lon: -105.5 }] })]],
    ['past yell and viis', [item({ id: 1, places: [park('yell'), park('viis')] })]],
  ];

  it.each(cases)('%s parses as TravelMapResponseSchema', (_name, items) => {
    expect(TravelMapResponseSchema.safeParse(map(items)).success).toBe(true);
  });

  it('a park-derived state fact has exactly the six keys, none undefined', () => {
    for (const items of [cases[0]?.[1] ?? [], cases[1]?.[1] ?? []]) {
      const co = stateFacts(items, 'CO')[0];
      expect(Object.keys(co ?? {})).toEqual(['memberId', 'kind', 'code', 'status', 'itemId', 'label']);
      expect(Object.values(co ?? {}).some((v) => v === undefined)).toBe(false);
    }
  });
});

// ─── PL7-B1 baseline ─────────────────────────────────────────────────────────────────────────
//
// No park here has exactly one catalog state, so the answer must be the one HEAD gave before PL7. The pin below was computed
// ONCE by running HEAD's travel.ts (`git show HEAD:packages/contracts/travel.ts`, commit 70f09fc, in a throwaway worktree
// outside the repo) over this very fixture, per GATES.md A0.2; it is never recomputed from the new code. The full JSON text is
// in plan/tasks/PL7-park-marks-state/EVIDENCE.md.

const B1_PINNED_SHA256 = 'f79cde5ef1c9a377d32a9a12eb2d19ac567d1002fcddd86b8eeb7d74e8627103';
const B1_PINNED_LENGTH = 2565;

const b1Base = { periodStart: '2019-05-01', periodEnd: '2019-05-09', periodLabel: 'May 1 – May 9, 2019', went: false, needsConfirm: false, cities: [] };
const b1Up = { periodStart: '2099-06-08', periodEnd: '2099-06-14', periodLabel: 'Jun 8 – Jun 14, 2099' };
const B1_ITEMS: TravelMapItem[] = [
  // a past multi-member item with three multi-state parks, one with a visit day
  { ...b1Base, id: 11, memberIds: [1, 2], places: [{ kind: 'park', code: 'yell', visitedOn: '2019-05-03' }, { kind: 'park', code: 'grsm' }, { kind: 'park', code: 'deva' }] },
  // an upcoming item with the two territory-code parks
  { ...b1Base, ...b1Up, id: 12, memberIds: [1], places: [{ kind: 'park', code: 'npsa' }, { kind: 'park', code: 'viis' }] },
  // a past item with a country, a typed place in it, a state and a territory
  { ...b1Base, id: 13, memberIds: [1], places: [{ kind: 'country', code: 'JP' }, { kind: 'country', code: 'JP', name: 'Zqkyoto' }, { kind: 'state', code: 'TX' }, { kind: 'territory', code: 'GU' }] },
  // a past item with a resolved city in a state and an unresolved city in a country
  { ...b1Base, id: 14, memberIds: [2], places: [], cities: [{ parentKind: 'state', code: 'IL', name: 'Zqtown', lat: 41.5, lon: -87.5 }, { parentKind: 'country', code: 'FR', name: 'Zqville', lat: null, lon: null }] },
  // an undated item
  { ...b1Base, periodStart: null, periodEnd: null, periodLabel: 'Date unknown', id: 15, memberIds: [1, 2], places: [{ kind: 'country', code: 'FR' }, { kind: 'park', code: 'yell' }] },
  // a `went` item whose period has not ended
  { ...b1Base, ...b1Up, went: true, id: 16, memberIds: [1], places: [{ kind: 'state', code: 'NV' }, { kind: 'park', code: 'deva' }] },
  // an upcoming item listing a member (3) who is not in `members`
  { ...b1Base, ...b1Up, id: 17, memberIds: [1, 2, 3], places: [{ kind: 'park', code: 'yell' }, { kind: 'country', code: 'IT' }, { kind: 'park', code: 'grsm' }] },
  // an orphan park code beside a multi-state park
  { ...b1Base, id: 18, memberIds: [2], places: [{ kind: 'park', code: 'zzzz' }, { kind: 'park', code: 'deva' }] },
];

describe('PL7-B1 input with no single-state catalog park is byte-identical to HEAD', () => {
  it('every park in the fixture has several states or a non-catalog one', () => {
    for (const i of B1_ITEMS) {
      for (const p of i.places) {
        if (p.kind !== 'park' || p.code === 'zzzz') continue;
        const states = catalogStates(p.code);
        expect(states.length !== 1 || states[0] === 'AS' || states[0] === 'VI').toBe(true);
      }
    }
  });

  it('the JSON text equals the value pinned from HEAD', () => {
    const text = JSON.stringify(deriveTravelMap({ today: TODAY, members, items: B1_ITEMS }));
    expect(text.length).toBe(B1_PINNED_LENGTH);
    expect(createHash('sha256').update(text).digest('hex')).toBe(B1_PINNED_SHA256);
  });
});
