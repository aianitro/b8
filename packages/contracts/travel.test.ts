// TV1a contract cases TV1-C1, C1b and C4 to C8 (plan/tasks/TV1-travel-unify/SPEC.md "Named test cases" and amendment A0a;
// C2 and C3 live in trips.test.ts). `today` and every date are literal strings; nothing here reads a clock. Fixtures are
// fabricated.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLACE_COUNTRIES, PLACE_PARKS, PLACE_STATES } from './placesCatalog';
import { planPlaceLabel, tripPeriodBounds } from './placePlans';
import {
  TRAVEL_FACT_STATUSES,
  TravelMapResponseSchema,
  deriveTravelMap,
  travelPlaceLabel,
  tripIsPast,
} from './travel';
import type { TravelMapItem } from './travel';

const TODAY = '2027-03-10';

/** Every match of a global regex as its groups; written with exec so no newer string method or regex flag is needed. */
function allMatches(pattern: RegExp, text: string): string[][] {
  const out: string[][] = [];
  const re = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
  let m = re.exec(text);
  while (m !== null) {
    out.push(m.slice(1));
    m = re.exec(text);
  }
  return out;
}

const item = (over: Partial<TravelMapItem> & { id: number }): TravelMapItem => ({
  periodStart: '2019-01-01',
  periodEnd: '2019-12-31',
  periodLabel: '2019',
  went: false,
  needsConfirm: false,
  places: [{ kind: 'country', code: 'JP' }],
  cities: [],
  memberIds: [1],
  ...over,
});

const upcoming = { periodStart: '2099-06-08', periodEnd: '2099-06-14', periodLabel: 'Jun 8 – Jun 14, 2099' };
const undated = { periodStart: null, periodEnd: null, periodLabel: 'Date unknown' };

const members = [
  { id: 1, pinColor: 'blue' as const },
  { id: 2, pinColor: 'orange' as const },
];

const map = (items: TravelMapItem[], who = members) => deriveTravelMap({ today: TODAY, members: who, items });
const factsOf = (items: TravelMapItem[]) => map(items).facts.map((f) => `${f.memberId}:${f.kind}:${f.code}:${f.status}`);

describe('TV1-C1 the past rule (Q5)', () => {
  const past = (periodEnd: string | null, extra: { went?: boolean; needsConfirm?: boolean } = {}) =>
    tripIsPast({ periodEnd, went: extra.went ?? false, needsConfirm: extra.needsConfirm ?? false }, TODAY);

  it('a day item ending yesterday is past, ending today is upcoming', () => {
    expect(past('2027-03-09')).toBe(true);
    expect(past('2027-03-10')).toBe(false);
    expect(past('2027-03-11')).toBe(false);
  });

  it('a month item of the current month is upcoming, the month before is past', () => {
    expect(past(tripPeriodBounds('month', '2027-03', '2027-03').end)).toBe(false);
    expect(past(tripPeriodBounds('month', '2027-02', '2027-02').end)).toBe(true);
    expect(past(tripPeriodBounds('month', '2027-02', '2027-03').end)).toBe(false);
  });

  it('a year item of the current year is upcoming, the year before is past', () => {
    expect(past(tripPeriodBounds('year', '2027', '2027').end)).toBe(false);
    expect(past(tripPeriodBounds('year', '2026', '2026').end)).toBe(true);
    expect(past(tripPeriodBounds('year', '2026', '2027').end)).toBe(false);
  });

  it('the text of a year or month is never compared with a day (the prefix trap)', () => {
    // '2027' < '2027-03-10' as text; the rule works on the last day, so the current year is still upcoming.
    expect('2027' < TODAY).toBe(true);
    expect(past('2027-12-31')).toBe(false);
    expect('2027-03' < TODAY).toBe(true);
    expect(past('2027-03-31')).toBe(false);
  });

  it.each(['2000-01-01', '2027-03-10', '2099-12-31', '2100-02-28'])('an undated item is past on any today (%s)', (today) => {
    expect(tripIsPast({ periodEnd: null, went: false, needsConfirm: false }, today)).toBe(true);
  });

  it('went on an item ending far in the future is past; went on a past item is past (no flip)', () => {
    expect(past('2099-12-31', { went: true })).toBe(true);
    expect(past('2019-12-31', { went: true })).toBe(true);
    expect(past('2099-12-31', { went: false })).toBe(false);
    expect(past(null, { went: false })).toBe(true);
    expect(past(null, { went: true })).toBe(true);
  });

  it('a dated item with an end of 1984 is past (years before 2000 are valid periods)', () => {
    expect(past(tripPeriodBounds('year', '1984', '1984').end)).toBe(true);
  });

  it('a malformed today or a malformed end throws, for a dated item', () => {
    for (const bad of ['', '2027-3-10', '2027-03', '2027-02-30', 'today']) {
      expect(() => tripIsPast({ periodEnd: '2027-03-09', went: false, needsConfirm: false }, bad)).toThrow(RangeError);
    }
    expect(() => tripIsPast({ periodEnd: '2027-03', went: false, needsConfirm: false }, TODAY)).toThrow(RangeError);
  });
});

describe('TV1-C1b a pending "Did you go?" is upcoming (A0a)', () => {
  it('needsConfirm on an item whose date has passed is upcoming', () => {
    expect(tripIsPast({ periodEnd: '2020-03-01', went: false, needsConfirm: true }, TODAY)).toBe(false);
  });

  it('needsConfirm on a future item is upcoming', () => {
    expect(tripIsPast({ periodEnd: '2099-03-01', went: false, needsConfirm: true }, TODAY)).toBe(false);
  });

  it('answering Yes (went true, needsConfirm false) makes it past', () => {
    expect(tripIsPast({ periodEnd: '2020-03-01', went: true, needsConfirm: false }, TODAY)).toBe(true);
  });

  it('answering No (needsConfirm false) keeps a past-dated item past by its date', () => {
    expect(tripIsPast({ periodEnd: '2020-03-01', went: false, needsConfirm: false }, TODAY)).toBe(true);
  });

  it('on the map a pending item is planned for its members, never visited', () => {
    const f = factsOf([item({ id: 9, periodStart: '2020-03-01', periodEnd: '2020-03-01', periodLabel: 'Mar 1, 2020', needsConfirm: true })]);
    expect(f).toEqual(['1:country:JP:planned']);
  });
});

describe('TV1-C4 map derivation (Q9)', () => {
  it('one member on one past item: visited, not planned', () => {
    expect(factsOf([item({ id: 1 })])).toEqual(['1:country:JP:visited']);
  });

  it('the same place also on an upcoming item: both facts, visited first', () => {
    expect(factsOf([item({ id: 1 }), item({ id: 2, ...upcoming })])).toEqual(['1:country:JP:visited', '1:country:JP:planned']);
  });

  it('a place on an upcoming item only: planned only, and not counted as visited', () => {
    const r = map([item({ id: 2, ...upcoming })]);
    expect(r.facts.map((f) => f.status)).toEqual(['planned']);
    expect(r.members[0]?.counts).toEqual({ countries: 0, states: 0, parks: 0, territories: 0, cities: 0 });
  });

  it('a member not on the item gets no fact', () => {
    expect(factsOf([item({ id: 1, memberIds: [2] })])).toEqual(['2:country:JP:visited']);
    expect(factsOf([item({ id: 1, memberIds: [] })])).toEqual([]);
  });

  it('a member id that is not in the member list is ignored', () => {
    expect(factsOf([item({ id: 1, memberIds: [1, 99] })])).toEqual(['1:country:JP:visited']);
  });

  it('two past items, one dated and one undated: the fact carries the dated one, whatever the ids', () => {
    for (const [dated, none] of [[5, 1], [1, 5]]) {
      const r = map([item({ id: none as number, ...undated }), item({ id: dated as number })]);
      expect(r.facts).toHaveLength(1);
      expect(r.facts[0]).toMatchObject({ itemId: dated, label: '2019' });
    }
  });

  it('only an undated past item: the fact has label null (never 0, never the placeholder text)', () => {
    const r = map([item({ id: 3, ...undated })]);
    expect(r.facts).toEqual([{ memberId: 1, kind: 'country', code: 'JP', status: 'visited', itemId: 3, label: null }]);
  });

  it('two dated past items: the earlier one wins, ties go to the lower id', () => {
    const later = item({ id: 1, periodStart: '2021-01-01', periodEnd: '2021-12-31', periodLabel: '2021' });
    const earlier = item({ id: 2 });
    expect(map([later, earlier]).facts[0]?.itemId).toBe(2);
    expect(map([earlier, later]).facts[0]?.itemId).toBe(2);
    expect(map([item({ id: 8 }), item({ id: 7 })]).facts[0]?.itemId).toBe(7);
  });

  it('two upcoming items for one place: the earlier planned date wins', () => {
    const a = item({ id: 1, ...upcoming });
    const b = item({ id: 2, periodStart: '2098-01-01', periodEnd: '2098-01-02', periodLabel: 'Jan 1 – Jan 2, 2098' });
    expect(map([a, b]).facts[0]?.itemId).toBe(2);
  });

  it('an item with went and a future end is visited, not planned', () => {
    expect(factsOf([item({ id: 1, ...upcoming, went: true })])).toEqual(['1:country:JP:visited']);
  });

  it('a typed name inside a country on a past item: the parent is visited and counted once', () => {
    const r = map([item({ id: 1, places: [{ kind: 'country', code: 'JP', name: 'Kyoto' }] })]);
    expect(r.facts.map((f) => `${f.kind}:${f.code}`)).toEqual(['country:JP']);
    expect(r.members[0]?.counts.countries).toBe(1);
  });

  it('a typed name and its parent on one item are one fact; a typed name on another item is still the same place', () => {
    const r = map([
      item({ id: 1, places: [{ kind: 'country', code: 'JP' }, { kind: 'country', code: 'JP', name: 'Kyoto' }] }),
      item({ id: 2, places: [{ kind: 'country', code: 'JP', name: 'Osaka' }] }),
    ]);
    expect(r.facts).toHaveLength(1);
    expect(r.members[0]?.counts.countries).toBe(1);
  });

  it('an item with places but no members yields no fact', () => {
    expect(map([item({ id: 1, memberIds: [] })]).facts).toEqual([]);
  });

  it('an item with members but no places yields no fact', () => {
    expect(map([item({ id: 1, places: [] })]).facts).toEqual([]);
  });

  it('an orphan code yields no fact and no count', () => {
    const r = map([item({ id: 1, places: [{ kind: 'country', code: 'ZZ' }, { kind: 'state', code: 'ZZ' }] })]);
    expect(r.facts).toEqual([]);
    expect(r.members[0]?.counts).toEqual({ countries: 0, states: 0, parks: 0, territories: 0, cities: 0 });
  });

  it('a state and a country with one code are two places', () => {
    const r = map([item({ id: 1, places: [{ kind: 'country', code: 'DE' }, { kind: 'state', code: 'DE' }] })]);
    expect(r.facts.map((f) => `${f.kind}:${f.code}`)).toEqual(['country:DE', 'state:DE']);
    expect(r.members[0]?.counts).toEqual({ countries: 1, states: 1, parks: 0, territories: 0, cities: 0 });
  });

  it('a code of the wrong kind is an orphan (a state code listed as a country)', () => {
    expect(factsOf([item({ id: 1, places: [{ kind: 'country', code: 'TX' }] })])).toEqual([]);
  });

  it('facts come out by member, then kind, then code in byte order, then status', () => {
    const r = map([
      item({
        id: 1,
        memberIds: [2, 1],
        places: [{ kind: 'park', code: 'yell' }, { kind: 'state', code: 'TX' }, { kind: 'country', code: 'JP' }, { kind: 'country', code: 'DE' }],
      }),
      item({ id: 2, ...upcoming, memberIds: [1], places: [{ kind: 'country', code: 'DE' }] }),
    ]);
    expect(r.facts.map((f) => `${f.memberId}:${f.kind}:${f.code}:${f.status}`)).toEqual([
      '1:country:DE:visited',
      '1:country:DE:planned',
      '1:country:JP:visited',
      '1:state:TX:visited',
      '1:park:yell:visited',
      '2:country:DE:visited',
      '2:country:JP:visited',
      '2:state:TX:visited',
      '2:park:yell:visited',
    ]);
  });

  it('members come out ascending by id whatever the input order, with their pin colour key', () => {
    const r = map([], [members[1] as (typeof members)[number], members[0] as (typeof members)[number]]);
    expect(r.members.map((m) => [m.id, m.pinColor])).toEqual([[1, 'blue'], [2, 'orange']]);
    expect(r.facts).toEqual([]);
  });

  it('no members and no items is an empty answer, not an error', () => {
    expect(deriveTravelMap({ today: TODAY, members: [], items: [] })).toEqual({ members: [], facts: [], cityFacts: [] });
  });

  it('the answer does not depend on the order of the items or of the places', () => {
    const items = [
      item({ id: 1, places: [{ kind: 'country', code: 'JP' }, { kind: 'state', code: 'TX' }] }),
      item({ id: 2, ...upcoming, places: [{ kind: 'country', code: 'FR' }], memberIds: [1, 2] }),
      item({ id: 3, ...undated, places: [{ kind: 'park', code: 'yell' }], memberIds: [2] }),
    ];
    const forward = map(items);
    const backward = map([...items].reverse().map((i) => ({ ...i, places: [...i.places].reverse() })));
    expect(backward).toEqual(forward);
  });

  it('a result always parses as a map response', () => {
    const r = map([item({ id: 1 }), item({ id: 2, ...upcoming, memberIds: [1, 2] }), item({ id: 3, ...undated, memberIds: [2] })]);
    expect(TravelMapResponseSchema.safeParse(r).success).toBe(true);
  });

  it('the derivation reads no money, name or note: an item of exactly the fields it declares is enough', () => {
    expect(Object.keys(item({ id: 1 })).sort()).toEqual(
      ['cities', 'id', 'memberIds', 'needsConfirm', 'periodEnd', 'periodLabel', 'periodStart', 'places', 'went'],
    );
  });

  it('the statuses are visited then planned', () => {
    expect([...TRAVEL_FACT_STATUSES]).toEqual(['visited', 'planned']);
  });
});

describe('TV1-C5 counts', () => {
  it('a member with two countries, one state and no park gets 2, 1, 0', () => {
    const r = map([
      item({ id: 1, places: [{ kind: 'country', code: 'JP' }, { kind: 'country', code: 'FR' }, { kind: 'state', code: 'TX' }] }),
    ]);
    expect(r.members[0]?.counts).toEqual({ countries: 2, states: 1, parks: 0, territories: 0, cities: 0 });
  });

  it('a member with none gets zeros, not absent keys', () => {
    const r = map([item({ id: 1 })]);
    expect(r.members[1]).toEqual({ id: 2, pinColor: 'orange', counts: { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 } });
  });

  it('the same country on three items counts once', () => {
    const r = map([item({ id: 1 }), item({ id: 2, ...undated }), item({ id: 3, periodStart: '2021-01-01', periodEnd: '2021-12-31', periodLabel: '2021' })]);
    expect(r.members[0]?.counts.countries).toBe(1);
  });

  it('parks count under parks, and a planned place is never counted', () => {
    const r = map([
      item({ id: 1, places: [{ kind: 'park', code: 'yell' }, { kind: 'park', code: 'zion' }] }),
      item({ id: 2, ...upcoming, places: [{ kind: 'country', code: 'FR' }] }),
    ]);
    // PL7: zion lies in one catalog state (UT), so it also marks and counts Utah; yell spans several states and marks none.
    expect(r.members[0]?.counts).toEqual({ countries: 0, states: 1, parks: 2, territories: 0, cities: 0 });
  });

  it('a pending "Did you go?" item and an item that has not happened are not counted', () => {
    const r = map([item({ id: 1, needsConfirm: true, periodStart: '2020-03-01', periodEnd: '2020-03-01', periodLabel: 'Mar 1, 2020' })]);
    expect(r.members[0]?.counts.countries).toBe(0);
  });

  it('members are counted separately', () => {
    const r = map([item({ id: 1, memberIds: [1] }), item({ id: 2, memberIds: [2], places: [{ kind: 'country', code: 'FR' }] })]);
    expect(r.members.map((m) => m.counts.countries)).toEqual([1, 1]);
    expect(r.facts.map((f) => `${f.memberId}:${f.code}`)).toEqual(['1:JP', '2:FR']);
  });
});

describe('TV1-C6 the place label (Q8)', () => {
  it.each([
    [{ kind: 'country', code: 'JP' }, 'Japan'],
    [{ kind: 'country', code: 'JP', name: 'Kyoto' }, 'Kyoto, Japan'],
    [{ kind: 'country', code: 'DE' }, 'Germany'],
    [{ kind: 'state', code: 'DE' }, 'Delaware'],
    [{ kind: 'state', code: 'CA' }, 'California'],
    [{ kind: 'country', code: 'CA' }, 'Canada'],
    [{ kind: 'state', code: 'TX' }, 'Texas'],
    [{ kind: 'park', code: 'yell' }, 'Yellowstone'],
    [{ kind: 'country', code: 'GB' }, 'United Kingdom'],
    [{ kind: 'state', code: 'CA', name: 'Big Sur' }, 'Big Sur, California'],
  ] as const)('%j is %s', (place, label) => {
    expect(travelPlaceLabel(place)).toBe(label);
  });

  it.each([
    [{ kind: 'country', code: 'ZZ' }],
    [{ kind: 'state', code: 'ZZ' }],
    [{ kind: 'park', code: 'zzzz' }],
    [{ kind: 'country', code: 'TX' }],
    [{ kind: 'country', code: 'jp' }],
  ] as const)('%j has no label (an orphan)', (place) => {
    expect(travelPlaceLabel(place)).toBeNull();
  });

  it('is exactly planPlaceLabel for a fixed candidate list (the two cannot drift)', () => {
    const candidates = [
      { kind: 'country', code: 'JP' },
      { kind: 'country', code: 'JP', name: 'Kyoto' },
      { kind: 'country', code: 'JP', name: 'Japan' },
      { kind: 'country', code: 'DE' },
      { kind: 'state', code: 'DE' },
      { kind: 'state', code: 'DC', name: 'Georgetown' },
      { kind: 'park', code: 'yell' },
      { kind: 'park', code: 'grsm' },
      { kind: 'country', code: 'ZZ' },
      { kind: 'state', code: 'PR' },
      { kind: 'country', code: 'CI' },
      { kind: 'country', code: 'ST', name: 'Roça' },
    ] as const;
    for (const c of candidates) expect(travelPlaceLabel(c)).toBe(planPlaceLabel(c));
  });

  it('every catalog entry has a label equal to its catalog name', () => {
    for (const e of PLACE_COUNTRIES) expect(travelPlaceLabel({ kind: 'country', code: e.code })).toBe(e.name);
    for (const e of PLACE_STATES) expect(travelPlaceLabel({ kind: 'state', code: e.code })).toBe(e.name);
    for (const e of PLACE_PARKS) expect(travelPlaceLabel({ kind: 'park', code: e.code })).toBe(e.name);
  });
});

describe('TV1-C6 the migration name table agrees with the catalog (A0e)', () => {
  const sql = readFileSync(resolve(__dirname, '../../migrations/1794600000000_travel_items.sql'), 'utf8');
  const rows = allMatches(/^\('(country|state|park)', '([^']+)', '([^']+)'\)[,;]$/gm, sql).map((m) => ({
    kind: m[0] as string,
    code: m[1] as string,
    name: m[2] as string,
  }));

  it('lists exactly the catalog: 195 countries, 51 states and 63 parks', () => {
    expect(rows.filter((r) => r.kind === 'country')).toHaveLength(PLACE_COUNTRIES.length);
    expect(rows.filter((r) => r.kind === 'state')).toHaveLength(PLACE_STATES.length);
    expect(rows.filter((r) => r.kind === 'park')).toHaveLength(PLACE_PARKS.length);
    expect(rows).toHaveLength(195 + 51 + 63);
  });

  it('every row has the catalog code and the catalog name, byte for byte', () => {
    for (const r of rows) {
      const label = travelPlaceLabel({ kind: r.kind as 'country' | 'state' | 'park', code: r.code });
      expect(label, `${r.kind} ${r.code}`).toBe(r.name);
    }
  });

  it('has no (kind, code) twice', () => {
    expect(new Set(rows.map((r) => `${r.kind}:${r.code}`)).size).toBe(rows.length);
  });

  it('is in the catalog order within each kind', () => {
    const kinds = ['country', 'state', 'park'] as const;
    const catalogs = { country: PLACE_COUNTRIES, state: PLACE_STATES, park: PLACE_PARKS };
    for (const k of kinds) {
      expect(rows.filter((r) => r.kind === k).map((r) => r.code)).toEqual(catalogs[k].map((e) => e.code));
    }
  });
});

describe('TV1-C7 the map response schema', () => {
  const ok = {
    members: [{ id: 1, pinColor: 'blue', counts: { countries: 1, states: 0, parks: 0, territories: 0, cities: 0 } }],
    facts: [{ memberId: 1, kind: 'country', code: 'JP', status: 'visited', itemId: 4, label: '2019' }],
    cityFacts: [] as unknown[],
  };

  it('parses visited and planned facts, an undated label of null, and an empty answer', () => {
    expect(TravelMapResponseSchema.safeParse(ok).success).toBe(true);
    const both = { ...ok, facts: [ok.facts[0], { ...ok.facts[0], status: 'planned', itemId: 5, label: null }] };
    expect(TravelMapResponseSchema.safeParse(both).success).toBe(true);
    expect(TravelMapResponseSchema.safeParse({ members: [], facts: [], cityFacts: [] }).success).toBe(true);
  });

  it('refuses an extra key at the top, on a member and on a fact', () => {
    expect(TravelMapResponseSchema.safeParse({ ...ok, today: TODAY }).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse({ ...ok, members: [{ ...(ok.members[0] as object), userId: 1 }] }).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse({ ...ok, facts: [{ ...(ok.facts[0] as object), extra: 1 }] }).success).toBe(false);
  });

  it.each(['budget', 'estimate', 'actual', 'note', 'memberName', 'displayName', 'name', 'tripName', 'amount'])(
    'refuses a key named %s anywhere',
    (key) => {
      expect(TravelMapResponseSchema.safeParse({ ...ok, [key]: 'x' }).success).toBe(false);
      expect(TravelMapResponseSchema.safeParse({ ...ok, members: [{ ...(ok.members[0] as object), [key]: 'x' }] }).success).toBe(false);
      expect(TravelMapResponseSchema.safeParse({ ...ok, facts: [{ ...(ok.facts[0] as object), [key]: 'x' }] }).success).toBe(false);
    },
  );

  it('a pin colour is a palette key, never a hex', () => {
    expect(TravelMapResponseSchema.safeParse({ ...ok, members: [{ ...(ok.members[0] as object), pinColor: '#2563eb' }] }).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse({ ...ok, members: [{ ...(ok.members[0] as object), pinColor: 'navy' }] }).success).toBe(false);
  });

  it('a count is a non-negative integer, never absent or null', () => {
    for (const bad of [-1, 1.5, null, '1']) {
      expect(TravelMapResponseSchema.safeParse({ ...ok, members: [{ ...(ok.members[0] as object), counts: { countries: bad, states: 0, parks: 0, territories: 0, cities: 0 } }] }).success).toBe(false);
    }
    expect(TravelMapResponseSchema.safeParse({ ...ok, members: [{ id: 1, pinColor: 'blue', counts: { countries: 0, states: 0, parks: 0, cities: 0 } }] }).success).toBe(false);
  });

  it('a fact refuses a status outside visited and planned, a zero id and a year in place of the label', () => {
    const fact = (over: object) => ({ ...ok, facts: [{ ...(ok.facts[0] as object), ...over }] });
    expect(TravelMapResponseSchema.safeParse(fact({ status: 'went' })).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse(fact({ itemId: 0 })).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse(fact({ memberId: 0 })).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse(fact({ label: 2019 })).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse(fact({ label: '' })).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse(fact({ year: 2019 })).success).toBe(false);
  });

  it('a fact for a code outside the catalog is refused', () => {
    expect(TravelMapResponseSchema.safeParse({ ...ok, facts: [{ ...(ok.facts[0] as object), code: 'ZZ' }] }).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse({ ...ok, facts: [{ ...(ok.facts[0] as object), kind: 'state', code: 'JP' }] }).success).toBe(false);
  });

  it('members must ascend, facts must be in the fixed order and distinct, and a fact must name a listed member', () => {
    const two = { id: 2, pinColor: 'orange', counts: { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 } };
    expect(TravelMapResponseSchema.safeParse({ ...ok, members: [two, ok.members[0]] }).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse({ ...ok, members: [ok.members[0], ok.members[0]] }).success).toBe(false);
    const fr = { ...(ok.facts[0] as object), code: 'FR' };
    expect(TravelMapResponseSchema.safeParse({ ...ok, facts: [ok.facts[0], fr] }).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse({ ...ok, facts: [fr, ok.facts[0]] }).success).toBe(true);
    expect(TravelMapResponseSchema.safeParse({ ...ok, facts: [ok.facts[0], ok.facts[0]] }).success).toBe(false);
    expect(TravelMapResponseSchema.safeParse({ ...ok, facts: [{ ...(ok.facts[0] as object), memberId: 7 }] }).success).toBe(false);
  });

  it('a planned fact sorts after the visited fact of the same place', () => {
    const visited = ok.facts[0] as object;
    const planned = { ...visited, status: 'planned', itemId: 5 };
    expect(TravelMapResponseSchema.safeParse({ ...ok, facts: [visited, planned] }).success).toBe(true);
    expect(TravelMapResponseSchema.safeParse({ ...ok, facts: [planned, visited] }).success).toBe(false);
  });
});

describe('TV1-C8 layering', () => {
  const source = readFileSync(resolve(__dirname, 'travel.ts'), 'utf8');

  it('imports only zod, ./places, ./placePlans, ./trips and ./travelCities', () => {
    const imports = allMatches(/^import[^;]*?from '([^']+)';$/gm, source).map((m) => m[0]);
    expect(imports.length).toBeGreaterThan(0);
    for (const spec of imports) expect(['zod', './places', './placePlans', './trips', './travelCities']).toContain(spec);
  });

  it.each(['new Date(', 'Date.now', 'Date.UTC', 'Intl.', 'toLocale', 'console.', 'dangerouslySetInnerHTML'])(
    'does not contain %s',
    (needle) => {
      expect(source.includes(needle)).toBe(false);
    },
  );

  it('does not name a ledger table or the budget-category table (the map reads no ledger row)', () => {
    for (const word of ['transactions', 'accounts', 'budget_categories', 'visibleTransactions', 'trip_charges']) {
      expect(new RegExp(`\\b${word}\\b`, 'i').test(source), word).toBe(false);
    }
  });

  // TR1aw: trips.ts also imports ./fares for the one airport rule (FareAirportSchema), as its layering line now says.
  it('trips.ts imports only zod, ./places, ./placePlans, ./travelCities and ./fares', () => {
    const trips = readFileSync(resolve(__dirname, 'trips.ts'), 'utf8');
    const imports = allMatches(/^import[^;]*?from '([^']+)';$/gm, trips).map((m) => m[0]);
    expect(imports.length).toBeGreaterThan(0);
    for (const spec of imports) expect(['zod', './places', './placePlans', './travelCities', './fares']).toContain(spec);
  });
});
