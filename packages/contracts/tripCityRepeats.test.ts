// TR1ay (plan/tasks/TR1ay-repeat-city-visits/SPEC.md R1, R2, R8, truth tables 1 and 2, TR1AY-C1 to TR1AY-C8) — the same city
// held more than once on one travel item, as the contract judges it: the repeat rule on request and response arrays, the
// places that still refuse a second copy, identity, the map fold and the cap.
//
// EVERYTHING IS FABRICATED: towns `Zqparis`, `Zqlyon`, `Zqtown`, catalog codes otherwise, member ids 1 and 2, days in 2026
// and 2099 written as literals (no clock is read anywhere here). No money figure.

import { describe, expect, it } from 'vitest';
import {
  CITY_REPEAT_OVERLAP_MESSAGE,
  CITY_REPEAT_UNDATED_MESSAGE,
  TRIP_MAX_CITIES,
  TripCitiesRequestSchema,
  TripCitiesResponseSchema,
  cityIdentity,
  cityRepeatMessage,
  cityRepeatProblem,
  cityVisitAddress,
  cityVisitRange,
  cityVisitsOverlap,
  compareTripCityVisits,
  earliestTripCity,
} from './travelCities';
import { TripCreateRequestSchema, TripDetailSchema, TripPatchRequestSchema } from './trips';
import { deriveTravelMap, type TravelMapItem, type TravelMapItemCity } from './travel';

type Days = { visitedOn?: string | null; visitedUntil?: string | null };
/** A typed Zqparis in the country FR with the given days; absent keys stay absent. */
const paris = (d: Days) => ({ parentKind: 'country', code: 'FR', name: 'Zqparis', ...d });
const LIST_KEY = 'c:FR:4886:235';

/** The issue of a refused parse: its path and its message; `null` when it parsed. */
function issueOf(schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } } }, v: unknown) {
  const r = schema.safeParse(v);
  if (r.success) return null;
  const first = r.error?.issues[0];
  return { path: first?.path ?? [], message: first?.message ?? '' };
}
const DATE = /\d{4}-\d{2}-\d{2}/;

/** Asserts one request case: `ok` parses; otherwise refused at the array (path [] here, `cities` in a body) echoing no name or date. */
function expectRequest(cities: unknown[], ok: boolean) {
  const issue = issueOf(TripCitiesRequestSchema, cities);
  if (ok) {
    expect(issue).toBeNull();
    return;
  }
  expect(issue).not.toBeNull();
  expect(issue?.path).toEqual([]);
  expect([CITY_REPEAT_UNDATED_MESSAGE, CITY_REPEAT_OVERLAP_MESSAGE]).toContain(issue?.message);
  expect(issue?.message).not.toMatch(/zqparis/i);
  expect(issue?.message).not.toMatch(DATE);
  // Inside a body the same refusal sits on the path `cities`.
  const inBody = issueOf(TripPatchRequestSchema, { cities });
  expect(inBody?.path[0]).toBe('cities');
  expect(inBody?.message).toBe(issue?.message);
}

// ─── C1 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-C1: truth table 1, the repeat rule on a request', () => {
  const rows: [string, Days, Days, boolean][] = [
    ['disjoint', { visitedOn: '2026-03-14', visitedUntil: '2026-03-18' }, { visitedOn: '2026-03-20', visitedUntil: '2026-03-22' }, true],
    ['adjacent, no shared day', { visitedOn: '2026-03-14', visitedUntil: '2026-03-18' }, { visitedOn: '2026-03-19', visitedUntil: null }, true],
    ['adjacent before', { visitedOn: '2026-03-14', visitedUntil: '2026-03-18' }, { visitedOn: '2026-03-12', visitedUntil: '2026-03-13' }, true],
    ['two single days', { visitedOn: '2026-03-14', visitedUntil: null }, { visitedOn: '2026-03-15', visitedUntil: null }, true],
    ['overlap inside', { visitedOn: '2026-03-14', visitedUntil: '2026-03-18' }, { visitedOn: '2026-03-16', visitedUntil: '2026-03-20' }, false],
    ['share the 18th (inclusive)', { visitedOn: '2026-03-14', visitedUntil: '2026-03-18' }, { visitedOn: '2026-03-18', visitedUntil: '2026-03-20' }, false],
    ['share the 14th', { visitedOn: '2026-03-14', visitedUntil: '2026-03-18' }, { visitedOn: '2026-03-10', visitedUntil: '2026-03-14' }, false],
    ['single day at the start of a range', { visitedOn: '2026-03-14', visitedUntil: '2026-03-18' }, { visitedOn: '2026-03-14', visitedUntil: null }, false],
    ['single day inside a range', { visitedOn: '2026-03-14', visitedUntil: '2026-03-18' }, { visitedOn: '2026-03-16', visitedUntil: null }, false],
    ['same single day', { visitedOn: '2026-03-14', visitedUntil: null }, { visitedOn: '2026-03-14', visitedUntil: null }, false],
    ['dated beside undated', { visitedOn: '2026-03-14', visitedUntil: '2026-03-18' }, { visitedOn: null }, false],
    ['absent is undated for the rule', { visitedOn: '2026-03-14', visitedUntil: '2026-03-18' }, {}, false],
    ['two undated (absent)', {}, {}, false],
    ['two undated (null)', { visitedOn: null }, { visitedOn: null }, false],
  ];
  for (const [why, a, b, ok] of rows) {
    it(`${ok ? 'accepts' : 'refuses'}: ${why}`, () => expectRequest([paris(a), paris(b)], ok));
    it(`${ok ? 'accepts' : 'refuses'} in the other order: ${why}`, () => expectRequest([paris(b), paris(a)], ok));
  }
  it('accepts three visits on single days 2026-03-01, 2026-03-10, 2026-03-20', () => {
    expectRequest([paris({ visitedOn: '2026-03-01' }), paris({ visitedOn: '2026-03-10' }), paris({ visitedOn: '2026-03-20' })], true);
  });
  it('refuses three copies whose third duplicates the second', () => {
    expectRequest([paris({ visitedOn: '2026-03-01' }), paris({ visitedOn: '2026-03-10' }), paris({ visitedOn: '2026-03-10' })], false);
  });
  it('accepts a list-key copy beside a typed copy, both dated and disjoint (cross-form is the server\'s, I-tests)', () => {
    expectRequest([{ listKey: LIST_KEY, visitedOn: '2026-03-01' }, paris({ visitedOn: '2026-03-10' })], true);
  });
  it('refuses two list-key entries with the same key and the same dates', () => {
    expectRequest([{ listKey: LIST_KEY, visitedOn: '2026-03-01' }, { listKey: LIST_KEY, visitedOn: '2026-03-01' }], false);
  });
  it('accepts Zqparis in the country FR and in the state IL on the same dates: two cities', () => {
    expectRequest([paris({ visitedOn: '2026-03-01' }), { parentKind: 'state', code: 'IL', name: 'Zqparis', visitedOn: '2026-03-01' }], true);
  });
  it('refuses Zqparis and ZQPARIS overlapping: one city, case-insensitive', () => {
    expectRequest([paris({ visitedOn: '2026-03-01', visitedUntil: '2026-03-05' }), { ...paris({ visitedOn: '2026-03-04' }), name: 'ZQPARIS' }], false);
  });
  it('refuses 51 entries in all, even when they are distinct visits', () => {
    const many = Array.from({ length: TRIP_MAX_CITIES + 1 }, (_v, i) => ({ parentKind: 'country', code: 'FR', name: `Zqtown${i}` }));
    expect(issueOf(TripCitiesRequestSchema, many)).not.toBeNull();
  });
  it('names the undated problem before the overlap and the right sentence each', () => {
    expect(issueOf(TripCitiesRequestSchema, [paris({}), paris({ visitedOn: '2026-03-01' })])?.message).toBe(CITY_REPEAT_UNDATED_MESSAGE);
    expect(issueOf(TripCitiesRequestSchema, [paris({ visitedOn: '2026-03-01' }), paris({ visitedOn: '2026-03-01' })])?.message).toBe(CITY_REPEAT_OVERLAP_MESSAGE);
  });
});

// ─── C2 ──────────────────────────────────────────────────────────────────────────────────────

/** A response city with the given days. */
const rParis = (visitedOn: string | null, visitedUntil: string | null = null) =>
  ({ name: 'Zqparis', parentKind: 'country', code: 'FR', source: 'geocoded', visitedOn, visitedUntil, onList: true }) as const;
const rLyon = (visitedOn: string | null) => ({ name: 'Zqlyon', parentKind: 'country', code: 'FR', source: 'list', visitedOn, onList: true }) as const;
const okResponse = (v: unknown[]) => TripCitiesResponseSchema.safeParse(v).success;

describe('TR1AY-C2: truth table 2, the response side', () => {
  it('accepts two Zqparis copies adjacent, ascending and disjoint', () => expect(okResponse([rParis('2026-03-14', '2026-03-18'), rParis('2026-03-20')])).toBe(true));
  it('refuses the same two descending', () => expect(okResponse([rParis('2026-03-20'), rParis('2026-03-14', '2026-03-18')])).toBe(false));
  it('refuses copies separated by another city', () => {
    // Zqlyon sorts before Zqparis; a Zqtown after; a copy of Zqlyon after Zqparis is not adjacent.
    expect(okResponse([rLyon('2026-03-01'), rParis('2026-03-05'), rLyon('2026-03-10')])).toBe(false);
  });
  it('refuses two undated copies', () => expect(okResponse([rParis(null), rParis(null)])).toBe(false));
  it('refuses one dated and one undated copy', () => {
    expect(okResponse([rParis(null), rParis('2026-03-14')])).toBe(false);
    expect(okResponse([rParis('2026-03-14'), rParis(null)])).toBe(false);
  });
  it('refuses overlapping copies', () => expect(okResponse([rParis('2026-03-14', '2026-03-18'), rParis('2026-03-18')])).toBe(false));
  it('accepts one copy of each of two identities in compareTripCities order (unchanged)', () => {
    expect(okResponse([rLyon(null), rParis(null)])).toBe(true);
    expect(okResponse([rParis(null), rLyon(null)])).toBe(false);
  });
  it('accepts a single undated city (unchanged)', () => expect(okResponse([rParis(null)])).toBe(true));
  it('refuses copies that disagree on the list flag or the source', () => {
    expect(okResponse([rParis('2026-03-14'), { ...rParis('2026-03-20'), onList: false }])).toBe(false);
    expect(okResponse([rParis('2026-03-14'), { ...rParis('2026-03-20'), source: 'unresolved' }])).toBe(false);
  });
  it('a detail with a repeated city parses whole', () => {
    const detail = {
      id: 1, name: 'ZQTR1AY Loop', note: null, precision: 'month', start: '2026-03', end: '2026-03',
      periodStart: '2026-03-01', periodEnd: '2026-03-31', periodLabel: 'March 2026', spansTwoYears: false, tab: 'past',
      went: true, needsConfirm: false, places: [], cities: [rLyon('2026-03-10'), rParis('2026-03-05'), rParis('2026-03-20')],
      memberIds: [], estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null,
      coverVersion: null, coverFocus: null, mode: null, departureAirport: null, lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
    };
    expect(TripDetailSchema.safeParse(detail).success).toBe(true);
  });
});

// ─── C3 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-C3: places still refuse a second entry of one identity', () => {
  const cases: [string, object][] = [
    ['country', { kind: 'country', code: 'FR' }],
    ['territory', { kind: 'territory', code: 'PR' }],
    ['state', { kind: 'state', code: 'CA' }],
    ['park', { kind: 'park', code: 'yose' }],
    ['typed place', { kind: 'state', code: 'IL', name: 'Zqtown' }],
  ];
  for (const [kind, p] of cases) {
    it(`a second ${kind} with a different date is refused on create`, () => {
      const body = { name: 'ZQ', precision: 'month', start: '2026-03', end: '2026-03', places: [{ ...p, visitedOn: '2026-03-01' }, { ...p, visitedOn: '2026-03-20' }] };
      expect(TripCreateRequestSchema.safeParse(body).success).toBe(false);
    });
    it(`a second ${kind} with a different date is refused on patch`, () => {
      expect(TripPatchRequestSchema.safeParse({ places: [{ ...p, visitedOn: '2026-03-01' }, { ...p, visitedOn: '2026-03-20' }] }).success).toBe(false);
    });
  }
});

// ─── C4 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-C4: identity collisions', () => {
  it('case variants are one identity and one address per start day', () => {
    expect(cityIdentity(paris({}) as never)).toBe(cityIdentity({ ...paris({}), name: 'ZQPARIS' } as never));
    expect(cityVisitAddress({ parentKind: 'country', code: 'FR', name: 'Zqparis', visitedOn: '2026-03-01' }))
      .toBe(cityVisitAddress({ parentKind: 'country', code: 'FR', name: 'zqparis', visitedOn: '2026-03-01' }));
    expect(cityVisitAddress({ parentKind: 'country', code: 'FR', name: 'Zqparis', visitedOn: '2026-03-01' }))
      .not.toBe(cityVisitAddress({ parentKind: 'country', code: 'FR', name: 'Zqparis', visitedOn: '2026-03-02' }));
  });
  it('the same name under the state IL and the country IL are two identities', () => {
    expect(cityIdentity({ parentKind: 'state', code: 'IL', name: 'Zqparis' })).not.toBe(cityIdentity({ parentKind: 'country', code: 'IL', name: 'Zqparis' }));
  });
  it('the same name under two country codes are two identities', () => {
    expect(cityIdentity({ parentKind: 'country', code: 'FR', name: 'Zqparis' })).not.toBe(cityIdentity({ parentKind: 'country', code: 'BE', name: 'Zqparis' }));
  });
  it('a list key and a typed entry are not compared by the pure rule (the server judges them after resolution)', () => {
    expectRequest([{ listKey: LIST_KEY, visitedOn: '2026-03-01' }, paris({ visitedOn: '2026-03-01' })], true);
  });
  it('the pure rule judges any tag it is given, in any order', () => {
    expect(cityRepeatProblem([{ identity: 'a', visitedOn: '2026-03-01' }, { identity: 'a', visitedOn: '2026-03-01' }])).toBe('overlap');
    expect(cityRepeatProblem([{ identity: 'a', visitedOn: '2026-03-01' }, { identity: 'b', visitedOn: '2026-03-01' }])).toBeNull();
    expect(cityRepeatProblem([{ identity: 'a' }])).toBeNull();
    expect(cityRepeatProblem([])).toBeNull();
  });
  it('ranges and overlap are inclusive and read no end that is not after the start', () => {
    expect(cityVisitRange({ visitedOn: '2026-03-14', visitedUntil: '2026-03-18' })).toEqual({ from: '2026-03-14', to: '2026-03-18' });
    expect(cityVisitRange({ visitedOn: '2026-03-14' })).toEqual({ from: '2026-03-14', to: '2026-03-14' });
    expect(cityVisitRange({ visitedOn: null })).toBeNull();
    expect(cityVisitsOverlap({ visitedOn: '2026-03-14', visitedUntil: '2026-03-18' }, { visitedOn: '2026-03-18' })).toBe(true);
    expect(cityVisitsOverlap({ visitedOn: '2026-03-14', visitedUntil: '2026-03-18' }, { visitedOn: '2026-03-19' })).toBe(false);
    expect(cityVisitsOverlap({ visitedOn: null }, { visitedOn: '2026-03-19' })).toBe(false);
  });
  it('visits order by city, then start; the earliest is the smallest start, dated before undated', () => {
    const v = [rParis('2026-03-20'), rLyon('2026-03-30'), rParis('2026-03-05')];
    expect([...v].sort(compareTripCityVisits).map((c) => `${c.name} ${c.visitedOn}`)).toEqual(['Zqlyon 2026-03-30', 'Zqparis 2026-03-05', 'Zqparis 2026-03-20']);
    expect(earliestTripCity([rParis('2026-03-20'), rParis('2026-03-05')])?.visitedOn).toBe('2026-03-05');
    expect(earliestTripCity([rParis(null), rParis('2026-03-05')])?.visitedOn).toBe('2026-03-05');
    expect(earliestTripCity([])).toBeUndefined();
  });
});

// ─── C5, C6 ──────────────────────────────────────────────────────────────────────────────────

const TODAY = '2099-06-15';
const MEMBERS = [{ id: 1, pinColor: 'blue' as const }, { id: 2, pinColor: 'orange' as const }];
const mapCity = (visitedOn: string | null, visitedUntil: string | null = null, resolved = true): TravelMapItemCity =>
  ({ parentKind: 'country', code: 'FR', name: 'Zqparis', lat: resolved ? 48.86 : null, lon: resolved ? 2.35 : null, visitedOn, visitedUntil });
const item = (id: number, cities: TravelMapItemCity[], extra: Partial<TravelMapItem> = {}): TravelMapItem => ({
  id, periodStart: '2026-03-01', periodEnd: '2026-03-31', periodLabel: 'March 2026', went: true, needsConfirm: false,
  places: [], cities, memberIds: [1, 2], ...extra,
});
const derive = (items: TravelMapItem[]) => deriveTravelMap({ today: TODAY, members: MEMBERS, items });

describe('TR1AY-C5: a repeated city folds to one fact per member per status', () => {
  const repeated = derive([item(7, [mapCity('2026-03-20', '2026-03-22'), mapCity('2026-03-05', '2026-03-07'), mapCity('2026-03-12')])]);
  it('one city fact per member, labelled by the earliest visit', () => {
    expect(repeated.cityFacts).toHaveLength(2);
    for (const f of repeated.cityFacts) expect(f.label).toBe('5–7 Mar 2026');
  });
  it('counts the city once per member and keeps the parent count and fill', () => {
    for (const m of repeated.members) {
      expect(m.counts.cities).toBe(1);
      expect(m.counts.countries).toBe(1);
    }
    expect(repeated.facts.filter((f) => f.kind === 'country' && f.code === 'FR')).toHaveLength(2);
  });
  it('a planned repeated city is one planned fact per member too', () => {
    const planned = deriveTravelMap({ today: '2026-01-01', members: MEMBERS, items: [item(8, [mapCity('2026-03-20'), mapCity('2026-03-05')], { went: false })] });
    expect(planned.cityFacts.map((f) => `${f.memberId} ${f.status} ${f.label}`)).toEqual(['1 planned 5 Mar 2026', '2 planned 5 Mar 2026']);
  });
  it('the response with a repeated city parses', async () => {
    const { TravelMapResponseSchema } = await import('./travel');
    expect(TravelMapResponseSchema.safeParse(repeated).success).toBe(true);
  });
});

describe('TR1AY-C6: a repeat derives exactly what the city held once at its earliest visit derives', () => {
  const fixtures: [string, TravelMapItem[], TravelMapItem[]][] = [
    ['resolved copies in one item',
      [item(7, [mapCity('2026-03-20'), mapCity('2026-03-05', '2026-03-07')])],
      [item(7, [mapCity('2026-03-05', '2026-03-07')])]],
    ['unresolved copies (pinless stays false)',
      [item(7, [mapCity('2026-03-20', null, false), mapCity('2026-03-05', null, false)])],
      [item(7, [mapCity('2026-03-05', null, false)])]],
    ['a repeat beside another item holding the city (the chosen item is the earlier one)',
      [item(7, [mapCity('2026-03-20'), mapCity('2026-03-05')]), item(9, [mapCity('2026-05-01')], { periodStart: '2026-05-01', periodEnd: '2026-05-31', periodLabel: 'May 2026' })],
      [item(7, [mapCity('2026-03-05')]), item(9, [mapCity('2026-05-01')], { periodStart: '2026-05-01', periodEnd: '2026-05-31', periodLabel: 'May 2026' })]],
    ['a repeat with a country place beside it',
      [item(7, [mapCity('2026-03-20'), mapCity('2026-03-05')], { places: [{ kind: 'country', code: 'FR' }] })],
      [item(7, [mapCity('2026-03-05')], { places: [{ kind: 'country', code: 'FR' }] })]],
    ['the copies given in another order',
      [item(7, [mapCity('2026-03-05'), mapCity('2026-03-20')])],
      [item(7, [mapCity('2026-03-05')])]],
  ];
  for (const [why, withRepeat, once] of fixtures) {
    it(`facts, city facts, counts, pinless, order and item: ${why}`, () => {
      expect(derive(withRepeat)).toEqual(derive(once));
    });
  }
});

// ─── C7 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-C7: response order across identities, and a city held once', () => {
  it('a repeat sits where its identity sorts among other cities', () => {
    const town = { name: 'Zqtown', parentKind: 'country', code: 'FR', source: 'unresolved', visitedOn: null, onList: true } as const;
    expect(okResponse([rLyon(null), rParis('2026-03-05'), rParis('2026-03-20'), town])).toBe(true);
    expect(okResponse([rLyon(null), town, rParis('2026-03-05'), rParis('2026-03-20')])).toBe(false);
  });
  it('the old order message is what a non-adjacent repeat reads', () => {
    expect(issueOf(TripCitiesResponseSchema, [rLyon('2026-03-01'), rParis('2026-03-05'), rLyon('2026-03-10')])?.message).toBe('must be in the fixed order and distinct');
  });
  it('a single city with a range is unchanged', () => expect(okResponse([rParis('2026-03-14', '2026-03-18')])).toBe(true));
  it('one city per identity in order is unchanged, and out of order is refused', () => {
    expect(okResponse([rLyon('2026-03-30'), rParis('2026-03-01')])).toBe(true);
    expect(okResponse([rParis('2026-03-01'), rLyon('2026-03-30')])).toBe(false);
  });
});

// ─── C8 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-C8: the cap counts visits; messages echo nothing', () => {
  const days = (n: number) => Array.from({ length: n }, (_v, i) => {
    const d = new Intl.NumberFormat('en', { minimumIntegerDigits: 2 }).format((i % 28) + 1);
    const m = new Intl.NumberFormat('en', { minimumIntegerDigits: 2 }).format(Math.floor(i / 28) + 1);
    return `2026-${m}-${d}`;
  });
  it('50 visits of one city are accepted on a request', () => {
    expect(TripCitiesRequestSchema.safeParse(days(TRIP_MAX_CITIES).map((d) => paris({ visitedOn: d }))).success).toBe(true);
  });
  it('the 51st visit is refused even though it repeats a city', () => {
    expect(TripCitiesRequestSchema.safeParse(days(TRIP_MAX_CITIES + 1).map((d) => paris({ visitedOn: d }))).success).toBe(false);
  });
  it('50 visits are accepted on a response and 51 refused', () => {
    expect(okResponse(days(TRIP_MAX_CITIES).map((d) => rParis(d)))).toBe(true);
    expect(okResponse(days(TRIP_MAX_CITIES + 1).map((d) => rParis(d)))).toBe(false);
  });
  it('the two sentences are fixed and name no place or date', () => {
    expect(CITY_REPEAT_UNDATED_MESSAGE).toBe('A repeated city needs a separate date for every visit.');
    expect(CITY_REPEAT_OVERLAP_MESSAGE).toBe("Visits to the same city can't overlap.");
    expect(cityRepeatMessage('undated')).toBe(CITY_REPEAT_UNDATED_MESSAGE);
    expect(cityRepeatMessage('overlap')).toBe(CITY_REPEAT_OVERLAP_MESSAGE);
    for (const m of [CITY_REPEAT_UNDATED_MESSAGE, CITY_REPEAT_OVERLAP_MESSAGE]) {
      expect(m).not.toMatch(DATE);
      expect(m).not.toMatch(/zq/i);
    }
  });
  it('a refused response message names no place or date either', () => {
    for (const bad of [[rParis(null), rParis(null)], [rParis('2026-03-14', '2026-03-18'), rParis('2026-03-18')]]) {
      const m = issueOf(TripCitiesResponseSchema, bad)?.message ?? '';
      expect(m).not.toBe('');
      expect(m).not.toMatch(DATE);
      expect(m).not.toMatch(/zqparis/i);
    }
  });
});
