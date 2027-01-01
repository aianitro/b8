// TR1ae — the pure first-time-place rule (plan/tasks/TR1ae-new-place-detection/SPEC.md R1 to R14, tests NP-U1 to NP-U12).
// Every fixture is fabricated: bare integer ids, members 1 (`ZQNP Ann`), 2 (`ZQNP Bob`), 3 (`ZQNP Cy`), dates far from today.
// The place codes are catalog codes picked for the fixture; `CODES` asserts each one is in its catalog, so a typo cannot
// turn a "no mark" expectation into a vacuous pass.

import { describe, expect, it } from 'vitest';
import { isPlaceInCatalog, type PlaceKind } from '@b8/contracts/places';
import type { TripSummary, TripTab } from '@b8/contracts/trips';
import type { CityParentKind } from '@b8/contracts/travelCities';
import {
  draftPeriodStart, firstTimePlaces, markLines, newMarkText, newPlaceHistory, newPlaceSummary, newPlacesForDraft, wouldBeNew,
  type NewCityHold, type NewPlaceDraft, type NewPlaceHold, type NewPlaceItem, type NewPlaceLine, type NewPlaceMark,
} from './newPlaces';

const ANN = 1;
const BOB = 2;
const CY = 3;
const NAMES = new Map([[ANN, 'ZQNP Ann'], [BOB, 'ZQNP Bob'], [CY, 'ZQNP Cy']]);

const NZ: NewPlaceHold = { kind: 'country', code: 'NZ' };
const IS: NewPlaceHold = { kind: 'country', code: 'IS' };
const PF: NewPlaceHold = { kind: 'territory', code: 'PF' };
const WY: NewPlaceHold = { kind: 'state', code: 'WY' };
const VT: NewPlaceHold = { kind: 'state', code: 'VT' };
const YOSE: NewPlaceHold = { kind: 'park', code: 'yose' };
const US: NewPlaceHold = { kind: 'country', code: 'US' };
const city = (parentKind: CityParentKind, code: string): NewCityHold => ({ parentKind, code });

const CODES: [PlaceKind, string][] = [['country', 'NZ'], ['country', 'IS'], ['territory', 'PF'], ['state', 'WY'], ['state', 'VT'], ['park', 'yose'], ['country', 'US']];

/** An item of the rule's shape. */
function item(id: number, periodStart: string | null, tab: TripTab, memberIds: number[], places: NewPlaceHold[] = [], cities: NewCityHold[] = []): NewPlaceItem {
  return { id, periodStart, tab, memberIds, places, cities };
}
/** The marks of one item in a whole-list run, `[]` (never `undefined`) when it has none. */
function marksOf(items: readonly NewPlaceItem[], id: number): NewPlaceMark[] {
  return firstTimePlaces(items).get(id) ?? [];
}
/** The identities of one item's marks. */
const keysOf = (items: readonly NewPlaceItem[], id: number) => marksOf(items, id).map((m) => `${m.kind}:${m.code}`);
/** The member ids of one identity's mark on an item, `[]` when not marked. */
const whoOf = (items: readonly NewPlaceItem[], id: number, key: string) => marksOf(items, id).find((m) => `${m.kind}:${m.code}` === key)?.memberIds ?? [];

function deepFreeze<T>(o: T): T {
  if (o !== null && typeof o === 'object') {
    for (const v of Object.values(o)) deepFreeze(v);
    Object.freeze(o);
  }
  return o;
}

describe('the fixture codes', () => {
  it('are all in their catalogs', () => {
    for (const [kind, code] of CODES) expect(isPlaceInCatalog(kind, code), `${kind}:${code}`).toBe(true);
    expect(isPlaceInCatalog('country', 'ZQ')).toBe(false);
  });
});

// ─── NP-U1 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-U1: "earlier" compares the first day as text, undated first, ties both new', () => {
  const X = (over: Partial<NewPlaceItem> = {}) => ({ ...item(10, '2087-06-10', 'past', [ANN], [NZ]), ...over });
  it('an earlier Past item clears the place', () => {
    const items = [X(), item(11, '2087-06-09', 'past', [ANN], [NZ])];
    expect(keysOf(items, 10)).toEqual([]);
    expect(keysOf(items, 11)).toEqual(['country:NZ']);
  });
  it('a later item never clears an earlier one', () => {
    const items = [X(), item(11, '2087-06-11', 'past', [ANN], [NZ])];
    expect(keysOf(items, 10)).toEqual(['country:NZ']);
    expect(keysOf(items, 11)).toEqual([]);
  });
  it('two items on the same first day are both new (the tie rule)', () => {
    const items = [X(), item(11, '2087-06-10', 'past', [ANN], [NZ])];
    expect(keysOf(items, 10)).toEqual(['country:NZ']);
    expect(keysOf(items, 11)).toEqual(['country:NZ']);
  });
  it('an undated Past item is earlier than every dated one and clears it', () => {
    const items = [X(), item(11, null, 'past', [ANN], [NZ])];
    expect(keysOf(items, 10)).toEqual([]);
    expect(keysOf(items, 11)).toEqual([]);
  });
  it('an undated item has no new place even alone, and two undated items mark nothing', () => {
    expect(keysOf([item(10, null, 'past', [ANN], [NZ])], 10)).toEqual([]);
    const two = [item(10, null, 'past', [ANN], [NZ]), item(11, null, 'past', [ANN], [NZ])];
    expect(keysOf(two, 10)).toEqual([]);
    expect(keysOf(two, 11)).toEqual([]);
  });
  it('a month item and a day item on the 1st tie: both new', () => {
    const items = [item(10, '2087-06-01', 'past', [ANN], [NZ]), item(11, '2087-06-01', 'past', [ANN], [NZ])];
    expect(keysOf(items, 10)).toEqual(['country:NZ']);
    expect(keysOf(items, 11)).toEqual(['country:NZ']);
  });
  it('a year item starts on 1 January and is earlier than a March day', () => {
    const items = [item(10, '2087-01-01', 'past', [ANN], [NZ]), item(11, '2087-03-05', 'past', [ANN], [NZ])];
    expect(keysOf(items, 10)).toEqual(['country:NZ']);
    expect(keysOf(items, 11)).toEqual([]);
  });
  it('ignores the end date and the id: a misleading periodEnd and a higher id change nothing', () => {
    const y = { ...item(99, '2087-06-09', 'past', [ANN], [NZ]), periodEnd: '2087-07-30' };
    const items = [X({ id: 5 }), y];
    expect(keysOf(items, 5)).toEqual([]);
    expect(keysOf(items, 99)).toEqual(['country:NZ']);
  });
});

// ─── NP-U2 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-U2: only Past items are previous visits', () => {
  it('an earlier Past item clears, an earlier Upcoming one does not', () => {
    const x = item(10, '2087-06-10', 'upcoming', [ANN], [NZ]);
    expect(keysOf([x, item(11, '2087-01-01', 'past', [ANN], [NZ])], 10)).toEqual([]);
    expect(keysOf([x, item(11, '2087-01-01', 'upcoming', [ANN], [NZ])], 10)).toEqual(['country:NZ']);
  });
  it('a pending item (Upcoming with a date that has passed) is not a previous visit, and keeps its own marks', () => {
    const pending = item(11, '2019-05-01', 'upcoming', [ANN], [NZ]);
    const x = item(10, '2087-06-10', 'past', [ANN], [NZ]);
    expect(keysOf([x, pending], 10)).toEqual(['country:NZ']);
    expect(keysOf([x, pending], 11)).toEqual(['country:NZ']);
  });
  it('two Upcoming items holding one place with no Past one are both new', () => {
    const items = [item(10, '2087-01-01', 'upcoming', [ANN], [NZ]), item(11, '2088-01-01', 'upcoming', [ANN], [NZ])];
    expect(keysOf(items, 10)).toEqual(['country:NZ']);
    expect(keysOf(items, 11)).toEqual(['country:NZ']);
  });
  it('a Past item with a future date ("We already went") counts for a later item', () => {
    const items = [item(10, '2087-06-10', 'past', [ANN], [NZ]), item(11, '2088-01-15', 'upcoming', [ANN], [NZ])];
    expect(keysOf(items, 11)).toEqual([]);
  });
});

// ─── NP-U3 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-U3: newness is decided per member', () => {
  const y = item(1, '2086-01-01', 'past', [ANN], [NZ]);
  it('an item shared by Ann and Bob is new for Bob only', () => {
    expect(whoOf([y, item(2, '2087-01-01', 'past', [ANN, BOB], [NZ])], 2, 'country:NZ')).toEqual([BOB]);
  });
  it('Ann alone has no mark; Bob and Cy are both new', () => {
    expect(keysOf([y, item(2, '2087-01-01', 'past', [ANN], [NZ])], 2)).toEqual([]);
    expect(whoOf([y, item(2, '2087-01-01', 'past', [BOB, CY], [NZ])], 2, 'country:NZ')).toEqual([BOB, CY]);
  });
  it('an item with no members has no mark', () => {
    expect(marksOf([y, item(2, '2087-01-01', 'past', [], [NZ, IS])], 2)).toEqual([]);
  });
  it("Cy's visit does not clear Ann's or Bob's first time", () => {
    const cy = item(1, '2086-01-01', 'past', [CY], [NZ]);
    expect(whoOf([cy, item(2, '2087-01-01', 'past', [ANN, BOB], [NZ])], 2, 'country:NZ')).toEqual([ANN, BOB]);
  });
  it('member ids come out ascending whatever the input order', () => {
    expect(whoOf([item(2, '2087-01-01', 'past', [CY, ANN, BOB], [NZ])], 2, 'country:NZ')).toEqual([ANN, BOB, CY]);
  });
});

// ─── NP-U4 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-U4: what an item holds', () => {
  it('a city holds its parent state, country or territory; a typed place holds its parent', () => {
    expect(keysOf([item(1, '2087-01-01', 'past', [ANN], [], [city('state', 'VT')])], 1)).toEqual(['state:VT']);
    expect(keysOf([item(1, '2087-01-01', 'past', [ANN], [], [city('country', 'NZ')])], 1)).toEqual(['country:NZ']);
    expect(keysOf([item(1, '2087-01-01', 'past', [ANN], [], [city('territory', 'PF')])], 1)).toEqual(['territory:PF']);
    expect(keysOf([item(1, '2087-01-01', 'past', [ANN], [{ kind: 'country', code: 'NZ', name: 'Zqtown' }])], 1)).toEqual(['country:NZ']);
  });
  it('a city in the US as a country and a code outside the catalog hold nothing, and never throw', () => {
    const items = [item(1, '2087-01-01', 'past', [ANN], [{ kind: 'country', code: 'ZQ' }], [city('country', 'US'), city('state', 'ZQ')])];
    expect(() => firstTimePlaces(items)).not.toThrow();
    expect(marksOf(items, 1)).toEqual([]);
  });
  it('a state does not make the US country old, and does not make a park old', () => {
    const y = item(1, '2086-01-01', 'past', [ANN], [WY, { kind: 'state', code: 'CA' }]);
    const x = item(2, '2087-01-01', 'past', [ANN], [US, YOSE]);
    expect(keysOf([y, x], 2)).toEqual(['country:US', 'park:yose']);
  });
  it('an earlier Past item holding only a city in NZ makes NZ not new', () => {
    const y = item(1, '2086-01-01', 'past', [ANN], [], [city('country', 'NZ')]);
    expect(keysOf([y, item(2, '2087-01-01', 'past', [ANN], [NZ])], 2)).toEqual([]);
  });
  it('a catalog place, a typed place and a city giving one identity are one mark', () => {
    const x = item(1, '2087-01-01', 'past', [ANN], [NZ, { kind: 'country', code: 'NZ', name: 'Zqtown' }], [city('country', 'NZ')]);
    expect(keysOf([x], 1)).toEqual(['country:NZ']);
  });
});

// ─── NP-U5 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-U5: categories and the fixed order', () => {
  it('a territory is a country by category and keeps its own identity', () => {
    expect(marksOf([item(1, '2087-01-01', 'past', [ANN], [PF])], 1)).toEqual([{ kind: 'territory', code: 'PF', category: 'country', memberIds: [ANN] }]);
  });
  it('lists country, state, park; by identity text inside each', () => {
    const x = item(1, '2087-01-01', 'past', [ANN], [YOSE, WY, PF, VT, NZ]);
    expect(marksOf([x], 1).map((m) => [`${m.kind}:${m.code}`, m.category])).toEqual([
      ['country:NZ', 'country'], ['territory:PF', 'country'], ['state:VT', 'state'], ['state:WY', 'state'], ['park:yose', 'park'],
    ]);
  });
});

// ─── NP-U6 ───────────────────────────────────────────────────────────────────────────────────

const mark = (kind: PlaceKind, code: string, memberIds: number[] = [ANN]): NewPlaceMark =>
  ({ kind, code, category: kind === 'territory' ? 'country' : kind, memberIds });

describe('NP-U6: the list summary', () => {
  it('singular and plural', () => {
    expect(newPlaceSummary([mark('country', 'NZ')])).toBe('New: 1 country');
    expect(newPlaceSummary([mark('country', 'NZ'), mark('country', 'IS')])).toBe('New: 2 countries');
  });
  it('counts a territory as a country, in country, state, park order', () => {
    expect(newPlaceSummary([mark('park', 'yose'), mark('state', 'WY'), mark('territory', 'PF'), mark('state', 'VT'), mark('country', 'NZ')]))
      .toBe('New: 2 countries, 2 states, 1 park');
  });
  it('is exactly the empty string for no marks, and never a zero count', () => {
    expect(newPlaceSummary([])).toBe('');
    expect(newPlaceSummary([mark('state', 'WY')])).toBe('New: 1 state');
    expect(newPlaceSummary([mark('park', 'yose')])).not.toMatch(/\b0\b/);
  });
  it('counts an identity new for two members once', () => {
    expect(newPlaceSummary([mark('country', 'NZ', [ANN, BOB]), mark('country', 'NZ', [CY])])).toBe('New: 1 country');
  });
});

// ─── NP-U7 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-U7: the words of a mark', () => {
  it('New when new for every member of the item, a one-member item included', () => {
    expect(newMarkText(mark('country', 'NZ', [ANN, BOB]), [ANN, BOB], NAMES)).toBe('New');
    expect(newMarkText(mark('country', 'NZ', [BOB]), [BOB], NAMES)).toBe('New');
  });
  it('names a strict subset in ascending id order', () => {
    expect(newMarkText(mark('country', 'NZ', [BOB]), [ANN, BOB, CY], NAMES)).toBe('New for ZQNP Bob');
    expect(newMarkText(mark('country', 'NZ', [BOB, ANN]), [ANN, BOB, CY], NAMES)).toBe('New for ZQNP Ann, ZQNP Bob');
    expect(newMarkText(mark('country', 'NZ', [BOB]), [ANN, BOB], { 1: 'ZQNP Ann', 2: 'ZQNP Bob' })).toBe('New for ZQNP Bob');
  });
  it('drops a member with no name, and falls back to New when none is left', () => {
    expect(newMarkText(mark('country', 'NZ', [BOB, 7]), [ANN, BOB, 7], NAMES)).toBe('New for ZQNP Bob');
    expect(newMarkText(mark('country', 'NZ', [7]), [ANN, 7], NAMES)).toBe('New');
  });
  it('names the category when asked', () => {
    expect(newMarkText(mark('state', 'VT', [ANN]), [ANN], NAMES, { category: true })).toBe('New state');
    expect(newMarkText(mark('territory', 'PF', [BOB]), [ANN, BOB], NAMES, { category: true })).toBe('New country for ZQNP Bob');
    expect(newMarkText(mark('park', 'yose', [ANN]), [ANN], NAMES, { category: true })).toBe('New park');
  });
  it('never prints null or undefined', () => {
    for (const text of [newMarkText(mark('country', 'NZ', [9]), [1, 9], new Map()), newMarkText(mark('state', 'WY', [2]), [1, 2], {}, { category: true })]) {
      expect(text).not.toMatch(/null|undefined/);
    }
  });
});

// ─── NP-U8 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-U8: one mark per identity, on the right line', () => {
  const typed: NewPlaceHold = { kind: 'country', code: 'NZ', name: 'Zqtown' };
  it('goes on the catalog line when the item has one', () => {
    const lines: NewPlaceLine[] = [{ type: 'place', place: typed }, { type: 'place', place: NZ }, { type: 'city', city: city('country', 'NZ') }];
    const at = markLines(lines, [mark('country', 'NZ')]);
    expect(at.map((a) => (a === null ? null : a.category))).toEqual([null, false, null]);
  });
  it('goes on the first typed-place or city line otherwise, naming the category', () => {
    const lines: NewPlaceLine[] = [{ type: 'city', city: city('country', 'NZ') }, { type: 'place', place: typed }];
    const at = markLines(lines, [mark('country', 'NZ')]);
    expect(at.map((a) => (a === null ? null : a.category))).toEqual([true, null]);
  });
  it('an item with only a city in VT: one mark on the city line reading New state', () => {
    const lines: NewPlaceLine[] = [{ type: 'city', city: city('state', 'VT') }];
    const at = markLines(lines, [mark('state', 'VT')]);
    expect(at).toHaveLength(1);
    expect(at[0] === null ? null : newMarkText(at[0].mark, [ANN], NAMES, { category: at[0].category })).toBe('New state');
  });
});

// ─── NP-U9 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-U9: the draft of the Add form and the item page', () => {
  const draft = (over: Partial<NewPlaceDraft> = {}): NewPlaceDraft =>
    ({ id: null, dated: true, precision: 'month', start: '2087-09', end: '', memberIds: [ANN], places: [IS], cities: [], ...over });
  const hist = [item(1, '2086-05-01', 'past', [ANN], [NZ])];
  it('unknown periods mark nothing: undated, incomplete, invalid', () => {
    for (const d of [draft({ dated: false }), draft({ start: '' }), draft({ start: '2087-13' }), draft({ start: '2087-09', end: '2087-01' })]) {
      expect(draftPeriodStart(d)).toBeNull();
      expect(newPlacesForDraft([], d)).toEqual([]);
      expect(wouldBeNew([], d, NZ)).toEqual([]);
    }
  });
  it('a valid month draft: NZ is old for Ann, new once the history names only Bob', () => {
    expect(draftPeriodStart(draft())).toBe('2087-09-01');
    expect(wouldBeNew(hist, draft(), NZ)).toEqual([]);
    expect(wouldBeNew([item(1, '2086-05-01', 'past', [BOB], [NZ])], draft(), NZ)).toEqual([ANN]);
    expect(newPlacesForDraft(hist, draft()).map((m) => `${m.kind}:${m.code}`)).toEqual(['country:IS']);
  });
  it('a draft with no members marks nothing', () => {
    expect(newPlacesForDraft([], draft({ memberIds: [] }))).toEqual([]);
    expect(wouldBeNew([], draft({ memberIds: [] }), NZ)).toEqual([]);
  });
  it("the draft's own id is left out of the history (editing an item)", () => {
    const stored = item(5, '2087-01-01', 'past', [ANN], [NZ]);
    expect(wouldBeNew([stored], draft({ id: 5, precision: 'day', start: '2087-09-01' }), NZ)).toEqual([ANN]);
    expect(wouldBeNew([stored], draft({ id: null, precision: 'day', start: '2087-09-01' }), NZ)).toEqual([]);
  });
  it('a history item on the same first day does not clear the draft (tie)', () => {
    expect(wouldBeNew([item(1, '2087-09-01', 'past', [ANN], [NZ])], draft(), NZ)).toEqual([ANN]);
  });
  it('a place already on the draft offers nothing', () => {
    expect(wouldBeNew([], draft(), IS)).toEqual([]);
    expect(wouldBeNew([], draft(), NZ)).toEqual([ANN]);
  });
});

// ─── NP-U10 ──────────────────────────────────────────────────────────────────────────────────

describe('NP-U10: the slim history carries no name, note or money', () => {
  const full = {
    id: 4, name: 'ZQNP Marker Name', note: 'ZQNP marker note', precision: 'month', start: '2087-03', end: '2087-03',
    periodStart: '2087-03-01', periodEnd: '2087-03-31', periodLabel: 'ZQNP marker label', spansTwoYears: false, went: false,
    needsConfirm: false, places: [{ kind: 'country', code: 'NZ', visitedOn: null }, { kind: 'country', code: 'IS', name: 'Zqmarkertown', visitedOn: null }],
    cities: [{ name: 'Zqmarkercity', parentKind: 'state', code: 'VT', source: 'list', visitedOn: null }], memberIds: [1, 2], tab: 'upcoming',
    estimate: '9.87', actual: '6.54', difference: '3.33', chargeCount: 0, budget: '1.23', budgetDifference: '1.23', lineCount: 0,
  } as unknown as TripSummary;
  it('has exactly the six keys, and no marker string anywhere', () => {
    const [slim] = newPlaceHistory([full]);
    expect(Object.keys(slim).sort()).toEqual(['cities', 'id', 'memberIds', 'periodStart', 'places', 'tab']);
    const json = JSON.stringify(slim);
    for (const marker of ['Marker', 'marker', '9.87', '6.54', '1.23', '3.33']) expect(json).not.toContain(marker);
    expect(slim.cities).toEqual([{ parentKind: 'state', code: 'VT' }]);
    expect(slim.places).toEqual([{ kind: 'country', code: 'NZ' }, { kind: 'country', code: 'IS' }]);
  });
  it('still judges the same as the full item', () => {
    const later = { ...full, id: 5, periodStart: '2088-01-01', tab: 'upcoming' as const, memberIds: [1] };
    const past = { ...full, tab: 'past' as const };
    expect(firstTimePlaces(newPlaceHistory([past, later])).get(5)).toEqual(firstTimePlaces([past, later]).get(5));
  });
});

// ─── NP-U11 ──────────────────────────────────────────────────────────────────────────────────

describe('NP-U11: the whole list, in any order, untouched', () => {
  const all = (): NewPlaceItem[] => [
    item(1, '2086-02-01', 'past', [ANN], [NZ]),
    item(2, '2087-03-01', 'past', [ANN, BOB], [NZ, WY]),
    item(3, null, 'past', [CY], [IS]),
    item(4, '2087-07-10', 'upcoming', [ANN, BOB, CY], [NZ, IS, PF], [city('state', 'VT')]),
    item(5, '2088-01-15', 'upcoming', [BOB], [PF]),
    item(6, '2087-07-10', 'past', [CY], [YOSE]),
  ];
  it('gives the same answer per item whatever the input order', () => {
    const base = firstTimePlaces(all());
    const reversed = firstTimePlaces([...all()].reverse());
    const shuffled = firstTimePlaces([3, 6, 1, 5, 2, 4].map((id) => all().find((t) => t.id === id) as NewPlaceItem));
    for (const id of [1, 2, 3, 4, 5, 6]) {
      expect(reversed.get(id), String(id)).toEqual(base.get(id));
      expect(shuffled.get(id), String(id)).toEqual(base.get(id));
    }
  });
  it('never mutates a deep-frozen input', () => {
    const frozen = deepFreeze(all());
    const before = JSON.stringify(frozen);
    expect(() => firstTimePlaces(frozen)).not.toThrow();
    expect(() => newPlaceHistory(frozen)).not.toThrow();
    expect(JSON.stringify(frozen)).toBe(before);
  });
  it('a year-filtered list gives a different (wrong) answer for an item whose earlier visit is in 2086', () => {
    const whole = firstTimePlaces(all());
    const only2087 = firstTimePlaces(all().filter((t) => t.periodStart?.startsWith('2087')));
    expect(whole.get(2)?.find((m) => m.code === 'NZ')?.memberIds).toEqual([BOB]);
    expect(only2087.get(2)?.find((m) => m.code === 'NZ')?.memberIds).toEqual([ANN, BOB]);
  });
});

// ─── NP-U12 ──────────────────────────────────────────────────────────────────────────────────

describe('NP-U12: the checks bite', () => {
  it('marksOf returns [] (not undefined) for an item with nothing new, and for an unknown id', () => {
    const items = [item(1, '2086-01-01', 'past', [ANN], [NZ]), item(2, '2087-01-01', 'past', [ANN], [NZ])];
    expect(marksOf(items, 2)).toEqual([]);
    expect(marksOf(items, 2)).not.toBeUndefined();
    expect(marksOf(items, 999)).toEqual([]);
  });
  it('the tie rule is not the "<=" rule', () => {
    const items = [item(10, '2087-06-10', 'past', [ANN], [NZ]), item(11, '2087-06-10', 'past', [ANN], [NZ])];
    // What `<=` would give: each clears the other, so neither is marked.
    expect(keysOf(items, 10)).not.toEqual([]);
    expect(keysOf(items, 11)).not.toEqual([]);
  });
});
