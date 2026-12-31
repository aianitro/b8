// Travel (owner 2026-12-28) — the switch per year and the Ongoing tab: `itemIsOngoing`, `listViewFor`, `itemsForTab`,
// the `ongoing` URL value, and TripsTabs drawing the tabs it is given (or none).

import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import TripsTabs from '@/components/TripsTabs';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), usePathname: () => '/travel' }));
import { groupForTab, itemIsOngoing, itemsForTab, listViewFor, resolveTravelParams, yearEmptySentence } from './travelPage';

const TODAY = '2026-12-28';
type Item = { id: number; periodStart: string | null; periodEnd: string | null; precision: string | null; tab: 'upcoming' | 'past' };
const item = (id: number, precision: string | null, periodStart: string | null, periodEnd: string | null, tab: Item['tab'] = 'upcoming'): Item =>
  ({ id, precision, periodStart, periodEnd, tab });

const DAY_NOW = item(1, 'day', '2026-12-20', '2027-01-03');
const MONTH_NOW = item(2, 'month', '2026-12-01', '2026-12-31');
const YEAR_NOW = item(3, 'year', '2026-01-01', '2026-12-31');
const LATER = item(4, 'day', '2027-02-01', '2027-02-10');
const PAST = item(5, 'day', '2026-06-01', '2026-06-10', 'past');
const ENDS_TODAY = item(6, 'day', '2026-12-25', TODAY);
const STARTS_TODAY = item(7, 'day', TODAY, '2026-12-30');
const WENT_NOW = item(8, 'day', '2026-12-20', '2027-01-03', 'past');

describe('TO-U1: itemIsOngoing', () => {
  it('is true for a day or month item on Upcoming whose period includes today, both ends inclusive', () => {
    for (const t of [DAY_NOW, MONTH_NOW, ENDS_TODAY, STARTS_TODAY]) expect(itemIsOngoing(t, TODAY)).toBe(true);
  });
  it('is false for a year-only item, an item not yet started or already past, a went item and an undated one', () => {
    for (const t of [YEAR_NOW, LATER, PAST, WENT_NOW, item(9, null, null, null)]) expect(itemIsOngoing(t, TODAY)).toBe(false);
  });
});

describe('TO-U2: listViewFor', () => {
  it('the current year and All years draw the switch, with Ongoing only when something is under way', () => {
    expect(listViewFor('upcoming', 2026, [DAY_NOW, PAST], TODAY)).toEqual({ tab: 'upcoming', tabs: ['upcoming', 'ongoing', 'past', 'all'] });
    expect(listViewFor('past', null, [DAY_NOW, PAST], TODAY)).toEqual({ tab: 'past', tabs: ['upcoming', 'ongoing', 'past', 'all'] });
    expect(listViewFor('upcoming', 2026, [YEAR_NOW, LATER, PAST], TODAY)).toEqual({ tab: 'upcoming', tabs: ['upcoming', 'past', 'all'] });
  });
  it('asked for Ongoing with nothing ongoing, the list is Upcoming', () => {
    expect(listViewFor('ongoing', 2026, [LATER, PAST], TODAY)).toEqual({ tab: 'upcoming', tabs: ['upcoming', 'past', 'all'] });
    expect(listViewFor('ongoing', 2026, [MONTH_NOW], TODAY).tab).toBe('ongoing');
  });
  it('with only Past or only Upcoming beside All (owner 2026-12-31) no switch is drawn and the list is All', () => {
    for (const asked of ['upcoming', 'ongoing', 'past', 'all'] as const) {
      expect(listViewFor(asked, 2026, [PAST], TODAY)).toEqual({ tab: 'all', tabs: null });
      expect(listViewFor(asked, null, [], TODAY)).toEqual({ tab: 'all', tabs: null });
      expect(listViewFor(asked, null, [YEAR_NOW, LATER], TODAY)).toEqual({ tab: 'all', tabs: null });
    }
  });
  it('with nothing on Past but something ongoing the switch is Upcoming | Ongoing | All, and asking for Past opens Upcoming', () => {
    expect(listViewFor('past', null, [DAY_NOW], TODAY)).toEqual({ tab: 'upcoming', tabs: ['upcoming', 'ongoing', 'all'] });
    expect(listViewFor('upcoming', 2026, [DAY_NOW, LATER], TODAY)).toEqual({ tab: 'upcoming', tabs: ['upcoming', 'ongoing', 'all'] });
  });
  it('a past or a future year draws no switch and lists everything, whatever the asked tab', () => {
    for (const asked of ['upcoming', 'ongoing', 'past', 'all'] as const) {
      expect(listViewFor(asked, 2025, [PAST], TODAY)).toEqual({ tab: 'all', tabs: null });
      expect(listViewFor(asked, 2027, [DAY_NOW, LATER], TODAY)).toEqual({ tab: 'all', tabs: null });
    }
  });
});

describe('TO-U3: itemsForTab and the Ongoing grouping', () => {
  const all = [DAY_NOW, LATER, MONTH_NOW, PAST, YEAR_NOW];
  it('picks each tab\'s rows in their given order', () => {
    expect(itemsForTab('upcoming', all, TODAY).map((t) => t.id)).toEqual([1, 4, 2, 3]);
    expect(itemsForTab('past', all, TODAY).map((t) => t.id)).toEqual([5]);
    expect(itemsForTab('ongoing', all, TODAY).map((t) => t.id)).toEqual([1, 2]);
    expect(itemsForTab('all', all, TODAY).map((t) => t.id)).toEqual([1, 4, 2, 5, 3]);
  });
  it('Ongoing keeps the Upcoming order and has no undated group', () => {
    expect(groupForTab('ongoing', [MONTH_NOW, DAY_NOW])).toEqual({ dated: [MONTH_NOW, DAY_NOW], undated: [] });
    expect(yearEmptySentence('ongoing', 2026)).toBe('Nothing ongoing in 2026.');
  });
});

describe('TO-U4: the URL and the switch', () => {
  it('`tab=ongoing` resolves; other spellings stay Upcoming', () => {
    expect(resolveTravelParams({ tab: 'ongoing' }, TODAY).tab).toBe('ongoing');
    expect(resolveTravelParams({ tab: 'Ongoing' }, TODAY).tab).toBe('upcoming');
  });
  it('TripsTabs draws the tabs it is given, and none for `null` while the Year select keeps the URL tab', () => {
    const four = renderToStaticMarkup(createElement(TripsTabs, { tab: 'ongoing', tabs: ['upcoming', 'ongoing', 'past', 'all'], year: 2026, map: 'world', years: [2026] }));
    expect(four).toMatch(/data-tab="ongoing" aria-current="page"/);
    expect([...four.matchAll(/data-tab="(\w+)"/g)].map((m) => m[1])).toEqual(['upcoming', 'ongoing', 'past', 'all']);
    const none = renderToStaticMarkup(createElement(TripsTabs, { tab: 'past', tabs: null, year: 2025, map: 'world', years: [2026, 2025] }));
    expect(none).not.toContain('data-tab=');
    expect(none).toContain('tab=past');
    expect(renderToStaticMarkup(createElement(TripsTabs, { tab: 'upcoming', year: null }))).not.toContain('data-tab="ongoing"');
  });
});
