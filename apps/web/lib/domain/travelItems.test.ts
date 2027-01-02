// TV1a — the pure half of a travel item (TV1-U1 to U6, plan/tasks/TV1-travel-unify/SPEC.md): the undated period, the
// Past order with undated items last, the roll-up's undated rule, the default roll-up year, the tab of a `went` or
// pending item, the suggestion window of an undated item, and the badge letter of a converted item's name. `today` is
// always a literal; nothing here reads a clock or a database.
//
// EVERYTHING IS FABRICATED. Ids are made up, figures are small round numbers, and no currency sign appears.

import { describe, expect, it } from 'vitest';
import { TRIP_UNDATED_LABEL, TripSummarySchema, type TripPrecision } from '@b8/contracts/trips';
import {
  itemMemberIdsOf, itemPeriodOf, itemPickerOrder, itemPlacesOf, itemTab, sortItemsForTab, type ItemOrderKey,
} from './travelItems';
import { defaultRollupYear, periodEndOf, periodStartOf, sortForTab } from './trips';
import { plannedForYear } from './tripBudget';
import { itemSuggestionWindow, tripSuggestionWindow } from './tripWindow';
import { tripInitial } from './tripBadge';

const dated = (id: number, precision: TripPrecision, start: string, end = start): ItemOrderKey => ({
  id, periodStart: periodStartOf(precision, start), periodEnd: periodEndOf(precision, end),
});
const undated = (id: number): ItemOrderKey => ({ id, periodStart: null, periodEnd: null });

describe('the period of an item', () => {
  it('an all-null triple is the undated state: six nulls and the "Date unknown" label', () => {
    expect(itemPeriodOf(null, null, null)).toEqual({
      precision: null, start: null, end: null, periodStart: null, periodEnd: null,
      periodLabel: TRIP_UNDATED_LABEL, spansTwoYears: null,
    });
    expect(TRIP_UNDATED_LABEL).toBe('Date unknown');
  });

  it('a dated triple reads exactly as the pre-TV1a helpers give it', () => {
    expect(itemPeriodOf('month', '2027-02', '2027-02')).toEqual({
      precision: 'month', start: '2027-02', end: '2027-02', periodStart: '2027-02-01', periodEnd: '2027-02-28',
      periodLabel: 'February 2027', spansTwoYears: false,
    });
    expect(itemPeriodOf('year', '1984', '1984')).toMatchObject({ periodStart: '1984-01-01', periodEnd: '1984-12-31', periodLabel: '1984' });
    expect(itemPeriodOf('day', '2026-12-30', '2027-01-02')).toMatchObject({ spansTwoYears: true });
  });

  it('a half-null triple is a wrong read and throws, never "Date unknown"', () => {
    expect(() => itemPeriodOf('day', null, null)).toThrow(RangeError);
    expect(() => itemPeriodOf(null, '2027-01-01', null)).toThrow(RangeError);
    expect(() => itemPeriodOf('day', '2027-01-01', null)).toThrow(RangeError);
  });

  it('an undated summary built from it passes the contract (null together, label never null)', () => {
    const period = itemPeriodOf(null, null, null);
    const summary = {
      id: 1, name: 'ZQTV Item', note: null, ...period, went: false, needsConfirm: false, places: [], cities: [], memberIds: [],
      tab: itemTab({ periodEnd: period.periodEnd, went: false, needsConfirm: false }, '2027-03-10'),
      estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion: null, coverFocus: null, mode: null, departureAirport: null, lineCount: 0,
    };
    expect(TripSummarySchema.safeParse(summary).success).toBe(true);
  });
});

describe('TV1-U1 the Past order', () => {
  const past = [dated(4, 'day', '2001-03-01'), undated(2), dated(9, 'month', '2001-05'), undated(7), dated(1, 'year', '1999')];

  it('dated past items keep sortForTab("past") order, byte for byte', () => {
    const datedOnly = past.filter((t) => t.periodStart !== null) as Parameters<typeof sortForTab>[1];
    expect(sortItemsForTab('past', past).slice(0, 3)).toEqual(sortForTab('past', datedOnly));
  });

  it('undated items follow every dated one, newest id first', () => {
    expect(sortItemsForTab('past', past).map((t) => t.id)).toEqual([9, 4, 1, 7, 2]);
  });

  it('a dated item with a LATER id than an undated one is still before it', () => {
    expect(sortItemsForTab('past', [undated(3), dated(50, 'day', '2001-01-01')]).map((t) => t.id)).toEqual([50, 3]);
  });

  it('only undated items: by id descending', () => {
    expect(sortItemsForTab('past', [undated(1), undated(3), undated(2)]).map((t) => t.id)).toEqual([3, 2, 1]);
  });

  it('upcoming order is unchanged for dated items', () => {
    const up = [dated(5, 'month', '2099-05'), dated(2, 'day', '2099-05-10'), dated(3, 'day', '2099-04-01')];
    expect(sortItemsForTab('upcoming', up).map((t) => t.id)).toEqual(sortForTab('upcoming', up as Parameters<typeof sortForTab>[1]).map((t) => t.id));
  });

  it('the input is not mutated', () => {
    const input = [undated(1), dated(2, 'day', '2001-01-01')];
    sortItemsForTab('past', input);
    expect(input.map((t) => t.id)).toEqual([1, 2]);
  });

  it('the picker lists Upcoming first, then Past with the undated ones last', () => {
    const items = [
      { ...undated(1), tab: 'past' as const },
      { ...dated(2, 'day', '2001-01-01'), tab: 'past' as const },
      { ...dated(3, 'day', '2099-01-01'), tab: 'upcoming' as const },
      { ...dated(4, 'day', '2099-12-31'), tab: 'past' as const },
    ];
    expect(itemPickerOrder(items).map((t) => t.id)).toEqual([3, 4, 2, 1]);
  });
});

describe('TV1-U2 the roll-up ignores undated items', () => {
  const undatedRich = { start: null, end: null, budget: '100.00', estimate: '50.00' };

  it('an undated item with a budget and a line is in no year from 2000 to 2100', () => {
    for (let year = 2000; year <= 2100; year += 1) {
      expect(plannedForYear([undatedRich], year)).toEqual({ planned: '0.00', tripCount: 0 });
    }
  });

  it('a dated item with the same data counts in its start year', () => {
    expect(plannedForYear([{ ...undatedRich, start: '2099-06', end: '2099-06' }], 2099)).toEqual({ planned: '100.00', tripCount: 1 });
  });

  it('beside a dated item, the undated one adds nothing and is not counted', () => {
    const datedItem = { start: '2099', end: '2099', budget: null, estimate: '30.00' };
    expect(plannedForYear([datedItem, undatedRich], 2099)).toEqual({ planned: '30.00', tripCount: 1 });
  });

  it('a pre-2000 item is in its own year only, never in a roll-up year of 2000 to 2100', () => {
    const old = { start: '1984', end: '1984', budget: '10.00', estimate: '0.00' };
    expect(plannedForYear([old], 2000)).toEqual({ planned: '0.00', tripCount: 0 });
  });
});

describe('TV1-U3 the default roll-up year', () => {
  it('is unchanged: the year after today', () => {
    expect(defaultRollupYear('2027-03-10')).toBe(2028);
    expect(defaultRollupYear('2026-12-31')).toBe(2027);
  });
});

describe('TV1-U4 the tab of a went or pending item', () => {
  const today = '2027-03-10';

  it('went on an item ending in 2099 is past', () => {
    expect(itemTab({ periodEnd: '2099-12-31', went: true, needsConfirm: false }, today)).toBe('past');
  });

  it('went false on the same item is upcoming', () => {
    expect(itemTab({ periodEnd: '2099-12-31', went: false, needsConfirm: false }, today)).toBe('upcoming');
  });

  it('a pending "Did you go?" with a past date is upcoming', () => {
    expect(itemTab({ periodEnd: '2020-03-01', went: false, needsConfirm: true }, today)).toBe('upcoming');
  });

  it('undated is past, and the day the period ends is still upcoming', () => {
    expect(itemTab({ periodEnd: null, went: false, needsConfirm: false }, today)).toBe('past');
    expect(itemTab({ periodEnd: today, went: false, needsConfirm: false }, today)).toBe('upcoming');
    expect(itemTab({ periodEnd: '2027-03-09', went: false, needsConfirm: false }, today)).toBe('past');
  });

  it('the current year and month are upcoming (no text-prefix comparison)', () => {
    expect(itemTab({ periodEnd: periodEndOf('year', '2027'), went: false, needsConfirm: false }, today)).toBe('upcoming');
    expect(itemTab({ periodEnd: periodEndOf('month', '2027-03'), went: false, needsConfirm: false }, today)).toBe('upcoming');
  });
});

describe('TV1-U5 the suggestion window', () => {
  it('of an undated item is null at both ends', () => {
    expect(itemSuggestionWindow(null, null, null)).toEqual({ windowFrom: null, windowTo: null });
  });

  it('of a dated item is exactly the pre-TV1a window', () => {
    expect(itemSuggestionWindow('month', '2027-04', '2027-04')).toEqual(tripSuggestionWindow('month', '2027-04', '2027-04'));
    expect(itemSuggestionWindow('day', '2028-03-01', '2028-03-05')).toEqual({ windowFrom: '2027-03-01', windowTo: '2028-03-12' });
  });

  it('of a half-null triple throws', () => {
    expect(() => itemSuggestionWindow('day', null, null)).toThrow(RangeError);
  });
});

describe('TV1-U6 the badge letter of a converted item', () => {
  it('is the first letter of its derived name', () => {
    for (const name of ['Japan', 'Kyoto, Japan', 'Yellowstone', 'Türkiye', 'São Tomé & Príncipe', 'Côte d’Ivoire']) {
      expect(tripInitial(name)).toBe(name.slice(0, 1).toUpperCase());
    }
  });
});

describe('places and members as stored', () => {
  it('drops orphans, keeps a typed name, and orders by the contract comparator', () => {
    expect(itemPlacesOf([
      { kind: 'park', code: 'yell', name: null },
      { kind: 'country', code: 'ZZ', name: null },
      { kind: 'state', code: 'DE', name: null },
      { kind: 'country', code: 'JP', name: 'Kyoto' },
      { kind: 'country', code: 'JP', name: null },
      { kind: 'country', code: 'DE', name: null },
    ])).toEqual([
      { kind: 'country', code: 'DE', visitedOn: null, visitedUntil: null },
      { kind: 'country', code: 'JP', visitedOn: null, visitedUntil: null },
      { kind: 'country', code: 'JP', name: 'Kyoto', visitedOn: null, visitedUntil: null },
      { kind: 'state', code: 'DE', visitedOn: null, visitedUntil: null },
      { kind: 'park', code: 'yell', visitedOn: null, visitedUntil: null },
    ]);
  });

  it('a catalog place carries no name key at all', () => {
    expect(Object.keys(itemPlacesOf([{ kind: 'country', code: 'FR', name: null }])[0])).toEqual(['kind', 'code', 'visitedOn', 'visitedUntil']);
  });

  it('member ids come back ascending and distinct', () => {
    expect(itemMemberIdsOf([3, 1, 2, 3])).toEqual([1, 2, 3]);
    expect(itemMemberIdsOf([])).toEqual([]);
  });
});
