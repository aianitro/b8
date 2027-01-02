// TV1b — the pure rules of the Travel page (plan/tasks/TV1-travel-unify/SPEC-TV1b.md, TB-U1 to TB-U8): the URL, the Past
// order and the "Date unknown" group, the `who` filter, the roll-up words, the map adaptation, the request bodies and the
// visible controls. No database, no browser and no clock: every "today" is a literal.
//
// EVERYTHING IS FABRICATED: members `ZQTV Ann`, `ZQTV Bob`, `ZQTV Cy`, items named `ZQTV ...`, small figures, made-up ids.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { deriveTravelMap, type TravelMapItem, type TravelMapResponse } from '@b8/contracts/travel';
import type { TripDetail, TripRollupResponse, TripSummary } from '@b8/contracts/trips';
import { PIN_PALETTE } from '@b8/contracts/places';
import { defaultRollupYear } from '@/lib/domain/trips';
import { mapWorld } from '@/lib/places/mapWorld';
import { mapFill } from '@/lib/places/fill';
import { layoutPlanPins } from '@/lib/places/planPins';
import { fareAgeText } from '@/components/FareWatchSummary';
import TripRollup from '@/components/TripRollup';
import PlacesMembers from '@/components/PlacesMembers';
import {
  ROLLUP_FOOTNOTE, YES_BODY, comparePastItems, createItemBody, editItemBody, fareAgeWords, formValueOf, groupForTab,
  itemsForWho, legacyMilesTarget, offersAlreadyWent, offersNoDate, resolveTravelParams, resolveTravelWho, resolveTravelYear,
  rollupCountLabel, rollupYearHref, showsMoney, travelHref, type TravelItemFormValue,
} from './travelPage';
import { factDetail, travelHollowPins, travelMembers, travelPinTips, travelVisits } from './travelMap';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const TODAY = '2026-12-25';
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// ─── TB-U1 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-U1: the URL parameters (Q1)', () => {
  const DEF = defaultRollupYear(TODAY);
  it('accepts the two tabs and defaults everything else to Upcoming', () => {
    expect(resolveTravelParams({ tab: 'upcoming' }, TODAY).tab).toBe('upcoming');
    expect(resolveTravelParams({ tab: 'past' }, TODAY).tab).toBe('past');
    for (const tab of [undefined, '', 'PAST', 'balances', ['past', 'upcoming']]) {
      expect(resolveTravelParams({ tab }, TODAY).tab, String(tab)).toBe('upcoming');
    }
  });
  it('accepts world and us for the map and defaults the rest to world', () => {
    expect(resolveTravelParams({ map: 'us' }, TODAY).map).toBe('us');
    expect(resolveTravelParams({ map: 'world' }, TODAY).map).toBe('world');
    for (const map of ['moon', ['us', 'world'], '', 'US']) expect(resolveTravelParams({ map }, TODAY).map).toBe('world');
  });
  it('accepts who only as a single decimal id of a current member', () => {
    const ids = [2, 7];
    expect(resolveTravelWho({ who: '2' }, ids)).toBe(2);
    expect(resolveTravelWho({ who: '7' }, ids)).toBe(7);
    for (const who of ['2abc', ' 2', '1e1', '007', '-2', '3', ['2', '7'], '', '99999999999']) {
      expect(resolveTravelWho({ who }, ids), String(who)).toBeNull();
    }
    expect(resolveTravelWho(undefined, ids)).toBeNull();
  });
  it('accepts years 2000 to 2100 and everything else is All (null)', () => {
    expect(DEF).toBe(2027);
    expect(resolveTravelParams({ year: '2000' }, TODAY).year).toBe(2000);
    expect(resolveTravelParams({ year: '2100' }, TODAY).year).toBe(2100);
    for (const year of ['1999', '2101', '20x0', ['2030', '2031'], '', ' 2030']) {
      expect(resolveTravelParams({ year }, TODAY).year, String(year)).toBeNull();
    }
    expect(resolveTravelYear(undefined)).toBeNull();
  });
  it('ignores bucket and never throws on anything', () => {
    expect(resolveTravelParams({ bucket: 'states' }, TODAY)).toEqual(resolveTravelParams({}, TODAY));
    expect(resolveTravelParams(undefined, TODAY)).toEqual({ tab: 'upcoming', map: 'world', year: null });
    expect(() => resolveTravelParams({ tab: ['x'], map: ['y'], year: ['z'], who: ['w'] }, TODAY)).not.toThrow();
  });
  it('redirects only a single, exactly spelled legacy tab, keeping every parameter in order', () => {
    for (const tab of ['balances', 'trips', 'certificates', 'inbox']) {
      expect(legacyMilesTarget({ tab })).toBe(`/travel/miles?tab=${tab}`);
    }
    expect(legacyMilesTarget({ tab: 'inbox', z: '1' })).toBe('/travel/miles?tab=inbox&z=1');
    expect(legacyMilesTarget({ z: '1', tab: 'trips', x: ['1', '2'] })).toBe('/travel/miles?z=1&tab=trips&x=1&x=2');
    for (const tab of [undefined, 'upcoming', 'past', 'Balances', ['trips', 'past'], ['past', 'trips'], 'garbage', '']) {
      expect(legacyMilesTarget({ tab }), String(tab)).toBeNull();
    }
    expect(legacyMilesTarget(undefined)).toBeNull();
  });
  it('builds the Travel URL with the map first and who last', () => {
    expect(travelHref({ map: 'us', tab: 'past', year: 2031, who: 3 })).toBe('/travel?map=us&tab=past&year=2031&who=3');
    expect(travelHref({ map: 'world', tab: 'upcoming', who: null })).toBe('/travel?map=world&tab=upcoming');
    expect(travelHref({ map: 'world', tab: 'upcoming', who: 0 })).toBe('/travel?map=world&tab=upcoming');
  });
});

// ─── TB-U2, TB-U3 ────────────────────────────────────────────────────────────────────────────

type Key = { id: number; periodStart: string | null; periodEnd: string | null; name: string };
const k = (id: number, name: string, periodStart: string | null, periodEnd: string | null): Key => ({ id, name, periodStart, periodEnd });
const A = k(10, 'A', '2026-11-02', '2026-11-05');
const B = k(11, 'B', '2026-08-10', '2026-08-14');
const C = k(12, 'C', '2026-01-01', '2026-12-31');
const D = k(13, 'D', '2025-06-01', '2025-06-30');
const E = k(14, 'E', '2019-01-01', '2019-12-31');
const F = k(15, 'F', '2026-12-01', '2026-12-31');
const G = k(5, 'G', null, null);
const H = k(9, 'H', null, null);

describe('TB-U2: the Past order of the page (Q4, N1)', () => {
  it('orders by start day newest first, then the undated group by id', () => {
    const g = groupForTab('past', [C, G, A, E, H, B, F, D]);
    expect(g.dated.map((t) => t.name)).toEqual(['F', 'A', 'B', 'C', 'D', 'E']);
    expect(g.undated.map((t) => t.name)).toEqual(['H', 'G']);
  });
  it('does not put the converted this-year visit before a trip of the same year that began later', () => {
    const order = groupForTab('past', [C, B]).dated.map((t) => t.name);
    expect(order.indexOf('C')).toBeGreaterThan(order.indexOf('B'));
  });
  it('breaks a tie on the start by the later end first, then the higher id first', () => {
    const x = k(20, 'X', '2024-05-01', '2024-05-03');
    const y = k(21, 'Y', '2024-05-01', '2024-05-09');
    const z = k(22, 'Z', '2024-05-01', '2024-05-03');
    expect([x, y, z].sort(comparePastItems).map((t) => t.name)).toEqual(['Y', 'Z', 'X']);
  });
  it('puts any undated item after any dated one, whatever the ids', () => {
    expect(comparePastItems(G, E)).toBeGreaterThan(0);
    expect(comparePastItems(E, G)).toBeLessThan(0);
    expect(comparePastItems(H, G)).toBeLessThan(0);
  });
});

describe('TB-U3: Upcoming and the group shape', () => {
  it('keeps the API order on Upcoming and draws no undated group there', () => {
    const items = [B, A, F];
    const g = groupForTab('upcoming', items);
    expect(g.dated).toEqual(items);
    expect(g.undated).toEqual([]);
  });
  it('has the undated group exactly when an undated item is on Past, and drops no row', () => {
    expect(groupForTab('past', [A, B]).undated).toEqual([]);
    const g = groupForTab('past', [A, G, B]);
    expect(g.undated).toEqual([G]);
    expect(g.dated.length + g.undated.length).toBe(3);
  });
  it('never drops a row at scale', () => {
    const many = Array.from({ length: 130 }, (_, i) => k(i + 1, `N${i}`, i < 80 ? null : `20${String(10 + (i % 15)).padStart(2, '0')}-01-01`, i < 80 ? null : `20${String(10 + (i % 15)).padStart(2, '0')}-12-31`));
    const g = groupForTab('past', many);
    expect(g.dated).toHaveLength(50);
    expect(g.undated).toHaveLength(80);
  });
});

// ─── TB-U4 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-U4: the who filter (Q8)', () => {
  const items = [{ id: 1, memberIds: [1, 2] }, { id: 2, memberIds: [3] }, { id: 3, memberIds: [] }, { id: 4, memberIds: [2] }];
  it('keeps only the items that list the member, in order', () => {
    expect(itemsForWho(items, 2).map((t) => t.id)).toEqual([1, 4]);
    expect(itemsForWho(items, 3).map((t) => t.id)).toEqual([2]);
  });
  it('drops a memberless item under a focus and keeps it for Everyone', () => {
    expect(itemsForWho(items, 1).map((t) => t.id)).toEqual([1]);
    expect(itemsForWho(items, null).map((t) => t.id)).toEqual([1, 2, 3, 4]);
  });
  it('leaves the roll-up input alone: the page passes the roll-up straight from the store', () => {
    // The roll-up is a store answer for the whole household; the filter has no roll-up parameter at all.
    expect(itemsForWho.length).toBe(2);
  });
});

// ─── TB-U5 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-U5: the roll-up words (Q5)', () => {
  it('counts items, not trips', () => {
    expect(rollupCountLabel(0)).toBe('Planned (0 items)');
    expect(rollupCountLabel(1)).toBe('Planned (1 item)');
    expect(rollupCountLabel(2)).toBe('Planned (2 items)');
  });
  const roll = (over: Partial<TripRollupResponse> = {}) =>
    textOf(renderToStaticMarkup(createElement(TripRollup, { r: { year: 2031, planned: '40.00', tripCount: 2, budget: null, gap: null, ...over }, tab: 'past' })));
  it('says nowhere "trip" and that an undated item is never counted', () => {
    const t = roll();
    expect(t).not.toMatch(/trip/i);
    expect(t).toContain('An item with no date is never counted.');
    expect(t).toContain(ROLLUP_FOOTNOTE);
  });
  it('shows no budget as a dash and a sentence, never a gap against zero', () => {
    const t = roll();
    expect(t).toContain('No Travel budget set');
    expect(t).toMatch(/Travel budget \(current annual figure\) —/);
  });
  it('links the years keeping the tab and nothing else', () => {
    expect(rollupYearHref('past', 2030)).toBe('/travel?tab=past&year=2030');
    const html = renderToStaticMarkup(createElement(TripRollup, { r: { year: 2031, planned: '0.00', tripCount: 0, budget: null, gap: null }, tab: 'past' }));
    expect([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(['/travel?tab=past&amp;year=2030', '/travel?tab=past&amp;year=2032']);
  });
});

// ─── TB-U6 ───────────────────────────────────────────────────────────────────────────────────

const NAMES = [{ id: 1, displayName: 'ZQTV Ann' }, { id: 2, displayName: 'ZQTV Bob' }, { id: 3, displayName: 'ZQTV Cy' }];
const item = (id: number, over: Partial<TravelMapItem>): TravelMapItem => ({
  id, periodStart: '2019-01-01', periodEnd: '2019-12-31', periodLabel: '2019', went: false, needsConfirm: false, places: [], cities: [], memberIds: [], ...over,
});
const MAP_ITEMS: TravelMapItem[] = [
  // France visited by Ann and Bob (2 of 3); Italy visited by all three; Japan visited by Ann with the typed Kyoto too.
  item(1, { places: [{ kind: 'country', code: 'FR' }], memberIds: [1, 2] }),
  item(2, { places: [{ kind: 'country', code: 'IT' }], memberIds: [1, 2, 3] }),
  item(3, { places: [{ kind: 'country', code: 'JP' }, { kind: 'country', code: 'JP', name: 'Kyoto' }], memberIds: [1] }),
  // Planned: Spain by Bob only; Japan by Ann (already visited) and Cy (not visited); an undated past item for Cy in Peru.
  item(4, { periodStart: '2099-06-01', periodEnd: '2099-06-30', periodLabel: 'Jun 2099', places: [{ kind: 'country', code: 'ES' }], memberIds: [2] }),
  item(5, { periodStart: null, periodEnd: null, periodLabel: 'Date unknown', places: [{ kind: 'country', code: 'PE' }], memberIds: [3] }),
  item(6, { periodStart: '2099-07-01', periodEnd: '2099-07-31', periodLabel: 'Jul 2099', places: [{ kind: 'country', code: 'JP' }], memberIds: [1, 3] }),
  // Mexico on an item nobody went on: no fact at all.
  item(7, { periodStart: '2099-08-01', periodEnd: '2099-08-31', periodLabel: 'Aug 2099', places: [{ kind: 'country', code: 'MX' }], memberIds: [] }),
];
const MAP: TravelMapResponse = deriveTravelMap({
  today: TODAY,
  members: [{ id: 1, pinColor: 'blue' }, { id: 2, pinColor: 'orange' }, { id: 3, pinColor: 'green' }],
  items: MAP_ITEMS,
});
const MEMBERS = travelMembers(MAP, NAMES);
const VISITS = travelVisits(MAP.facts);

describe('TB-U6: the map adaptation (Q17)', () => {
  it('ramps a region by the members who visited it', () => {
    const fill = mapFill('world', MEMBERS, VISITS, null);
    expect(fill.regions.get('FR')?.step).toBe(2);
    expect(fill.regions.get('IT')?.step).toBe(3);
    expect(fill.regions.get('JP')?.step).toBe(1);
  });
  it('gives a planned-only place a hollow pin and no fill', () => {
    expect(mapFill('world', MEMBERS, VISITS, null).regions.get('ES')).toBeUndefined();
    expect(travelHollowPins(MAP.facts, null)).toContainEqual({ kind: 'country', code: 'ES', memberId: 2 });
  });
  it('draws one filled pin and no hollow one for a member who visited and planned the same place', () => {
    const hollow = travelHollowPins(MAP.facts, null);
    expect(hollow).not.toContainEqual({ kind: 'country', code: 'JP', memberId: 1 });
    expect(VISITS.filter((v) => v.code === 'JP').map((v) => v.memberId)).toEqual([1]);
  });
  it('gives a member who planned a place another visited a hollow pin, and the fill counts only the visitor', () => {
    expect(travelHollowPins(MAP.facts, null)).toContainEqual({ kind: 'country', code: 'JP', memberId: 3 });
    expect(mapFill('world', MEMBERS, VISITS, null).regions.get('JP')?.visited).toBe(1);
  });
  it('draws nothing for a place on an item nobody went on', () => {
    expect(MAP.facts.some((f) => f.code === 'MX')).toBe(false);
  });
  it('pins a typed place at its parent and never as a row of its own', () => {
    const rows = layoutPlanPins(mapWorld, VISITS, travelHollowPins(MAP.facts, null));
    const keys = rows.map((r) => `${r.kind}-${r.code}`);
    expect(keys).toContain('country-JP');
    expect(keys.filter((x) => x === 'country-JP')).toHaveLength(1);
    expect(keys.some((x) => /kyoto/i.test(x))).toBe(false);
  });
  it('focus view: only that member\'s pins, the fill in their colour', () => {
    const fill = mapFill('world', MEMBERS, VISITS, 3);
    expect(fill.shown.every((v) => v.memberId === 3)).toBe(true);
    expect(travelHollowPins(MAP.facts, 3).every((h) => h.memberId === 3)).toBe(true);
    expect(fill.regions.get('IT')?.step).toBe('member');
    expect(fill.regions.get('FR')).toBeUndefined();
    expect(fill.regions.get('PE')?.step).toBe('member');
    expect(PIN_PALETTE.find((c) => c.key === MEMBERS[2].pinColor)?.key).toBe('green');
  });
  it('shows the answer\'s counts verbatim on the chips, a member with none as 0 · 0 · 0', () => {
    const lone = travelMembers({ members: [{ id: 9, pinColor: 'pink', counts: { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 } }], facts: [], cityFacts: [] }, [{ id: 9, displayName: 'ZQTV Cy' }]);
    const html = renderToStaticMarkup(createElement(PlacesMembers, { members: lone }));
    expect(html).toContain('>0 · 0 · 0<');
    const all = renderToStaticMarkup(createElement(PlacesMembers, { members: MEMBERS }));
    for (const m of MAP.members) expect(all).toContain(`>${m.counts.countries + m.counts.territories} · ${m.counts.states} · ${m.counts.parks}<`);
  });
  it('leaves out a member the names read does not hold', () => {
    expect(travelMembers(MAP, NAMES.slice(0, 2)).map((m) => m.id)).toEqual([1, 2]);
  });
  it('words a tooltip line from the fact label, with nothing for a null label', () => {
    expect(factDetail('visited', '2019')).toBe('Visited 2019');
    expect(factDetail('visited', null)).toBe('Visited');
    expect(factDetail('planned', 'Jun 2099')).toBe('Planned Jun 2099');
    expect(factDetail('planned', null)).toBe('Planned');
  });
  it('lists a visited and a planned member at one place in member-id order', () => {
    const rows = layoutPlanPins(mapWorld, VISITS, travelHollowPins(MAP.facts, null));
    const tips = travelPinTips(rows, MEMBERS, MAP.facts);
    expect(tips['country-JP'].lines.map((l) => [l.memberId, l.detail])).toEqual([[1, 'Visited 2019'], [3, 'Planned Jul 2099']]);
    expect(tips['country-PE'].lines.map((l) => l.detail)).toEqual(['Visited']);
    expect(tips['country-ES'].lines.map((l) => l.detail)).toEqual(['Planned Jun 2099']);
    expect(tips['country-JP'].place).toBe('Japan');
  });
});

// ─── TB-U7 ───────────────────────────────────────────────────────────────────────────────────

const STORED: TripDetail = {
  id: 7, name: 'ZQTV Coast', note: null, precision: 'month', start: '2099-04', end: '2099-04',
  periodStart: '2099-04-01', periodEnd: '2099-04-30', periodLabel: 'April 2099', spansTwoYears: false, tab: 'upcoming',
  went: false, needsConfirm: false, places: [{ kind: 'country', code: 'JP' }], cities: [], memberIds: [1, 2],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: '20.00', budgetDifference: '20.00', coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
  lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
};
const edit = (over: Partial<TravelItemFormValue>) => editItemBody(STORED, { ...formValueOf(STORED), ...over });
const blank = (over: Partial<TravelItemFormValue>): TravelItemFormValue => ({ ...formValueOf(null), name: 'ZQTV New', ...over });

describe('TB-U7: the request bodies (Q10, Q11)', () => {
  it('create with no date sends no period key', () => {
    const body = createItemBody(blank({ dated: false, precision: 'day', start: '2020-01-01' }));
    expect(Object.keys(body).filter((key) => ['precision', 'start', 'end'].includes(key))).toEqual([]);
  });
  it('create with a day period sends the three together', () => {
    expect(createItemBody(blank({ dated: true, precision: 'day', start: '2099-01-02', end: '' }))).toEqual({ name: 'ZQTV New', precision: 'day', start: '2099-01-02', end: '2099-01-02' });
  });
  it('create sends places, sorted members, a typed budget and went only when set', () => {
    expect(createItemBody(blank({ dated: false, places: [{ kind: 'country', code: 'JP', name: 'Kyoto' }], memberIds: [3, 1], budget: ' 12 ', went: true })))
      .toEqual({ name: 'ZQTV New', budget: '12', places: [{ kind: 'country', code: 'JP', name: 'Kyoto' }], memberIds: [1, 3], went: true });
  });
  it('an unchanged form sends nothing', () => {
    expect(edit({})).toEqual({});
  });
  it('a renamed item sends exactly the name', () => {
    expect(edit({ name: 'ZQTV Bay' })).toEqual({ name: 'ZQTV Bay' });
  });
  it('clearing the date sends the three nulls together', () => {
    expect(edit({ dated: false })).toEqual({ precision: null, start: null, end: null });
  });
  it('a changed period restates all three', () => {
    expect(edit({ start: '2099-05', end: '2099-06' })).toEqual({ precision: 'month', start: '2099-05', end: '2099-06' });
  });
  it('places go as a whole list only when changed, and an emptied list as []', () => {
    expect(edit({ places: [{ kind: 'country', code: 'JP' }] })).toEqual({});
    expect(edit({ places: [{ kind: 'country', code: 'JP' }, { kind: 'state', code: 'TX' }] })).toEqual({ places: [{ kind: 'country', code: 'JP', visitedOn: null, visitedUntil: null }, { kind: 'state', code: 'TX', visitedOn: null, visitedUntil: null }] });
    expect(edit({ places: [] })).toEqual({ places: [] });
  });
  it('members go as a whole list only when changed, and an emptied list as []', () => {
    expect(edit({ memberIds: [2, 1] })).toEqual({});
    expect(edit({ memberIds: [2] })).toEqual({ memberIds: [2] });
    expect(edit({ memberIds: [] })).toEqual({ memberIds: [] });
  });
  it('a blank budget clears a stored one and is omitted when there was none', () => {
    expect(edit({ budget: '' })).toEqual({ budget: null });
    expect(editItemBody({ ...STORED, budget: null }, { ...formValueOf({ ...STORED, budget: null }), budget: '  ' })).toEqual({});
  });
  it('ticking and unticking "We already went" send exactly the flag beside other changes', () => {
    expect(edit({ went: true })).toEqual({ went: true });
    expect(edit({ went: true, name: 'ZQTV Bay' })).toEqual({ name: 'ZQTV Bay', went: true });
    expect(editItemBody({ ...STORED, went: true }, { ...formValueOf({ ...STORED, went: true }), went: false })).toEqual({ went: false });
  });
  it('the Yes answer is exactly {went: true}', () => {
    expect(YES_BODY).toEqual({ went: true });
    expect(JSON.stringify(YES_BODY)).toBe('{"went":true}');
  });
  it('no body ever carries needsConfirm', () => {
    const bodies = [YES_BODY, edit({ dated: false }), edit({ went: true }), createItemBody(blank({ went: true })), edit({ places: [], memberIds: [] })];
    for (const b of bodies) expect(Object.keys(b)).not.toContain('needsConfirm');
  });
  it('G3 N1: changing the start of a one-unit month or year moves the end with it, never a span or a hidden-end 400', () => {
    expect(formValueOf(STORED).end).toBe('');
    expect(edit({ start: '2099-03' })).toEqual({ precision: 'month', start: '2099-03', end: '2099-03' });
    expect(edit({ start: '2099-05' })).toEqual({ precision: 'month', start: '2099-05', end: '2099-05' });
    const year = { ...STORED, precision: 'year' as const, start: '2019', end: '2019' };
    expect(editItemBody(year, { ...formValueOf(year), start: '2018' })).toEqual({ precision: 'year', start: '2018', end: '2018' });
    expect(editItemBody(year, { ...formValueOf(year), start: '2020' })).toEqual({ precision: 'year', start: '2020', end: '2020' });
    const span = { ...STORED, start: '2099-04', end: '2099-06' };
    expect(formValueOf(span).end).toBe('2099-06');
    const day = { ...STORED, precision: 'day' as const, start: '2099-04-02', end: '2099-04-02' };
    expect(formValueOf(day).end).toBe('2099-04-02');
  });
  it('an undated item opens with no period preset', () => {
    const v = formValueOf({ ...STORED, precision: null, start: null, end: null });
    expect(v.dated).toBe(false);
    expect(v.start).toBe('');
    expect(v.end).toBe('');
  });
});

// ─── TB-U8 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-U8: the visible controls (Q10)', () => {
  it('offers "We already went" for a dated item that has not ended', () => {
    expect(offersAlreadyWent({ periodEnd: '2099-04-30', went: false, needsConfirm: false }, TODAY)).toBe(true);
  });
  it('offers it whenever went is already true, so it can be unticked', () => {
    expect(offersAlreadyWent({ periodEnd: '2001-04-30', went: true, needsConfirm: false }, TODAY)).toBe(true);
    expect(offersAlreadyWent({ periodEnd: null, went: true, needsConfirm: false }, TODAY)).toBe(true);
  });
  it('does not offer it for undated, ended or pending items', () => {
    expect(offersAlreadyWent({ periodEnd: null, went: false, needsConfirm: false }, TODAY)).toBe(false);
    expect(offersAlreadyWent({ periodEnd: '2020-01-01', went: false, needsConfirm: false }, TODAY)).toBe(false);
    expect(offersAlreadyWent({ periodEnd: '2099-01-01', went: false, needsConfirm: true }, TODAY)).toBe(false);
  });
  it('treats an item ending today as not ended and one ending yesterday as ended', () => {
    expect(offersAlreadyWent({ periodEnd: '2026-12-25', went: false, needsConfirm: false }, TODAY)).toBe(true);
    expect(offersAlreadyWent({ periodEnd: '2026-12-24', went: false, needsConfirm: false }, TODAY)).toBe(false);
  });
  it('never offers "No date" on a pending item', () => {
    expect(offersNoDate({ needsConfirm: true })).toBe(false);
    expect(offersNoDate({ needsConfirm: false })).toBe(true);
    expect(offersNoDate(null)).toBe(true);
  });
});

// ─── Q3, Q9 helpers ──────────────────────────────────────────────────────────────────────────

describe('the row money rule and the fare words', () => {
  const s = (over: Partial<TripSummary>) => ({ budget: null, lineCount: 0, chargeCount: 0, ...over });
  it('shows money only with a budget, a line or a charge; a zero budget is a budget', () => {
    expect(showsMoney(s({}))).toBe(false);
    expect(showsMoney(s({ budget: '0.00' }))).toBe(true);
    expect(showsMoney(s({ lineCount: 1 }))).toBe(true);
    expect(showsMoney(s({ chargeCount: 1 }))).toBe(true);
  });
  it('words a fare age exactly as the old fare line did', () => {
    for (const days of [-1, 0, 1, 2, 9, 400]) expect(fareAgeWords(days)).toBe(fareAgeText(days));
  });
});

describe('the All tab (owner 2026-12-27)', () => {
  it('resolves tab=all and keeps anything else on Upcoming', async () => {
    const { resolveTravelParams } = await import('./travelPage');
    expect(resolveTravelParams({ tab: 'all' }, '2026-12-27').tab).toBe('all');
    expect(resolveTravelParams({ tab: 'ALL' }, '2026-12-27').tab).toBe('upcoming');
  });
  it('groups Upcoming first in API order, then Past in the Past order, undated last', async () => {
    const { groupForTab } = await import('./travelPage');
    const it_ = (id: number, tab: 'upcoming' | 'past', s: string | null) => ({ id, tab, periodStart: s, periodEnd: s });
    const g = groupForTab('all', [it_(1, 'upcoming', '2027-03-01'), it_(2, 'upcoming', '2027-05-01'), it_(3, 'past', '2020-01-01'), it_(4, 'past', null), it_(5, 'past', '2024-01-01')]);
    expect(g.dated.map((t) => t.id)).toEqual([1, 2, 5, 3]);
    expect(g.undated.map((t) => t.id)).toEqual([4]);
  });
});
