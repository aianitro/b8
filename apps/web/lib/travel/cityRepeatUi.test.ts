// TR1ay (plan/tasks/TR1ay-repeat-city-visits/SPEC.md R7 to R11, acceptance #7, negative controls 14 to 21, TR1AY-U1 to
// TR1AY-U10) — a city held more than once on one travel item, as the pages draw it and as the adder, the form and the inline
// editor send it. Static render (`renderToStaticMarkup`), pure functions and source scans only: no browser, no jsdom, no
// database. What the server stores, refuses and merges is `app/api/v1/trips/cityRepeats.test.ts`; the rule itself is the
// contract's `packages/contracts/tripCityRepeats.test.ts`.
//
// EVERYTHING IS FABRICATED: member `ZQTR1AY Ann`, items `ZQTR1AY …`, towns `Zqparis`, `Zqlyon`, `Zqtown`, catalog codes
// otherwise. No money figure. Days are literals (2026 for a past period) and `today` is always the literal `2030-06-15`.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { TripDetail, TripSummary } from '@b8/contracts/trips';
import { CITY_REPEAT_OVERLAP_MESSAGE, CITY_REPEAT_UNDATED_MESSAGE, cityIdentity, type TripCity } from '@b8/contracts/travelCities';
import { deriveTravelMap } from '@b8/contracts/travel';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), usePathname: () => '/travel' }));

import TripItemHeader from '@/components/TripItemHeader';
import TripRouteMap from '@/components/TripRouteMap';
import TripItemForm from '@/components/TripItemForm';
import TripPlacesEdit, { CityRepeatFields } from '@/components/TripPlacesEdit';
import { placesGroups, placesLine } from '@/components/TripItemsList';
import { routeMap } from '@/lib/places/routeMap';
import { routeDots, routeShown, routeStops, type RoutePoint } from './routeStops';
import { placeLineNumber, repeatedCityLineKeys, routePlaceNumbers } from './routeNumbers';
import { cityMergePlan, cityMergeSentence, isSameVisit, mergedCities } from './cityRepeats';
import {
  addFormCity, blankStaleDates, createItemBody, editItemBody, formCityRepeat, formValueOf, itemPlaceLines, removeFormCity, setCityDate,
} from './travelPage';
import {
  CITY_DUPLICATE, PLACE_DUPLICATE, cityAdd, cityDate, cityMergeCount, cityRemove, cityUndo, periodDraftOf, placeAdd, staleDateCount,
  withCityOnList,
} from './inlineEdit';
import { markLines, newPlacesForDraft, type NewPlaceItem } from './newPlaces';
import { stripRegions } from '@/lib/travel/regionsStrip';

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
const DATE = /\d{4}-\d{2}-\d{2}|\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const TODAY = '2030-06-15';
const MEMBERS = [{ id: 1, displayName: 'ZQTR1AY Ann', pinColor: 'blue' as const }];
const ZQPARIS: TripCity = { name: 'Zqparis', parentKind: 'country', code: 'FR', source: 'geocoded', visitedOn: '2026-03-14', visitedUntil: '2026-03-16', onList: true };
const ZQLYON: TripCity = { name: 'Zqlyon', parentKind: 'country', code: 'FR', source: 'geocoded', visitedOn: '2026-03-17', onList: true };
const ZQTOWN: TripCity = { name: 'Zqtown', parentKind: 'state', code: 'IL', source: 'unresolved', visitedOn: null, onList: false };
const POINTS = new Map<string, RoutePoint>([[cityIdentity(ZQPARIS), { lat: 48.86, lon: 2.35 }], [cityIdentity(ZQLYON), { lat: 45.76, lon: 4.84 }]]);
const UNIQUE: TripDetail = {
  id: 81, name: 'ZQTR1AY Loop', note: null, precision: 'day', start: '2026-03-10', end: '2026-03-25',
  periodStart: '2026-03-10', periodEnd: '2026-03-25', periodLabel: 'Mar 10 – 25, 2026', spansTwoYears: false, tab: 'past',
  went: true, needsConfirm: false,
  places: [{ kind: 'country', code: 'FR', visitedOn: '2026-03-12' }, { kind: 'country', code: 'DE', visitedOn: '2026-03-20' }, { kind: 'park', code: 'yose', visitedOn: null }],
  cities: [ZQLYON, ZQPARIS, ZQTOWN],
  memberIds: [1],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
  lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
};
const placesList = (html: string) => html.match(/<ul data-item-places=""[\s\S]*?<\/ul>/)?.[0] ?? '';
function renderUnique() {
  const stops = routeStops(UNIQUE, POINTS);
  const numbers = routePlaceNumbers(stops, routeShown(stops), false);
  const header = stripRegions(renderToStaticMarkup(createElement(TripItemHeader, { trip: UNIQUE, members: MEMBERS, today: TODAY, stopNumbers: numbers })));
  const route = renderToStaticMarkup(createElement(TripRouteMap, { stops, map: routeMap(stops) }));
  return { header, places: placesList(header), route, numbers, stops: stops.map((s) => `${s.n}:${s.label}:${s.dateLabel ?? ''}`) };
}


/**
 * T7 (EVIDENCE.md): the SHA-256 of `TripItemHeader` over `UNIQUE` (every city held once), of its Places list and of the
 * Route's markup, measured on HEAD c400e0196fa81018a9b1cdd130c5acbb62be79bf with every application file unchanged, before
 * any TR1ay edit. Raw markup, nothing cut out.
 */
const T7 = {
  header: 'd74538c118186936ed4fd086bc7b95a73577bee63216f10ffec2db74aa8a46c8',
  places: 'a76eb4b5a4aa9b76c8502d57416e7afec0a332c6039cb7c1b79958b29ea86dbf',
  route: '81a29b03a1b7a480756a6c16c1f35078ba6420c62f9326a0d2ae42fedf763db9',
};

// Paris, Lyon, Paris (D4): the same city on the 14th to 16th and on the 22nd, Lyon between them.
const PARIS_A: TripCity = { ...ZQPARIS };
const PARIS_B: TripCity = { ...ZQPARIS, visitedOn: '2026-03-22', visitedUntil: null };
const LOOP: TripDetail = { ...UNIQUE, id: 82, places: [{ kind: 'country', code: 'FR', visitedOn: '2026-03-12' }], cities: [ZQLYON, PARIS_A, PARIS_B] };
const header = (trip: TripDetail, stopNumbers?: Record<string, number>) =>
  stripRegions(renderToStaticMarkup(createElement(TripItemHeader, { trip, members: MEMBERS, today: TODAY, ...(stopNumbers ? { stopNumbers } : {}) })));
const lineTexts = (html: string) => [...placesList(html).matchAll(/<li [^>]*>([\s\S]*?)<\/li>/g)].map((m) => textOf(m[1]));
const lineTags = (html: string) => [...placesList(html).matchAll(/<li [^>]*>/g)].map((m) => m[0]);

// ─── U1 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-U1: an item with no repeated city renders as before, byte for byte (R7, T7)', () => {
  const r = renderUnique();
  it('the whole header equals the T7 hash', () => expect(sha(r.header)).toBe(T7.header));
  it('the Places list equals the T7 hash', () => expect(sha(r.places)).toBe(T7.places));
  it('the Route markup equals the T7 hash', () => expect(sha(r.route)).toBe(T7.route));
  it('the stop numbers are the T7 ones, keyed as before (no visit key for a city held once)', () => {
    expect(r.numbers).toEqual({ 'city:country:FR:Zqparis': 1, 'city:country:FR:Zqlyon': 2, 'country:DE': 3, 'park:yose': 4 });
  });
  it('no repeat control is drawn for an item without a repeat', () => {
    expect(r.header).not.toContain('data-city-repeat');
    expect(r.header).not.toContain('data-city-merge');
  });
});

// ─── U2 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-U2: Paris, Lyon, Paris reads as three city lines in date order (R7, D4)', () => {
  const html = header(LOOP);
  it('four lines: France, then Zqparis, Zqlyon, Zqparis by start', () => {
    expect(itemPlaceLines(LOOP).map((l) => (l.type === 'place' ? l.place.code : `${l.city.name} ${l.city.visitedOn}`)))
      .toEqual(['FR', 'Zqparis 2026-03-14', 'Zqlyon 2026-03-17', 'Zqparis 2026-03-22']);
  });
  it('each Zqparis line carries its own date', () => {
    const texts = lineTexts(html);
    expect(texts).toHaveLength(4);
    expect(texts[1]).toContain('14–16 Mar 2026');
    expect(texts[2]).toContain('17 Mar 2026');
    expect(texts[3]).toContain('22 Mar 2026');
    expect(texts[3]).not.toContain('14–16');
  });
  it('each copy has its own date control, remove control and eye', () => {
    const lis = [...placesList(html).matchAll(/<li [^>]*data-item-city[\s\S]*?<\/li>/g)].map((m) => m[0]);
    expect(lis).toHaveLength(3);
    for (const li of lis) {
      expect(li).toContain('data-place-date-edit=""');
      expect(li).toContain('data-place-remove=""');
      expect(li).toContain('data-city-list-toggle=""');
    }
  });
  it('a copy whose list is given in another order still draws in date order', () => {
    expect(lineTexts(header({ ...LOOP, cities: [PARIS_B, ZQLYON, PARIS_A] }))).toEqual(lineTexts(html));
  });
});

// ─── U3 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-U3: the Route draws a stop per visit, and the Places numbers are 1, 2, 3 (R7, D4)', () => {
  const stops = routeStops(LOOP, POINTS);
  const numbers = routePlaceNumbers(stops, routeShown(stops), false, repeatedCityLineKeys(LOOP.cities));
  it('three stops in date order; France holds cities so it is none', () => {
    expect(stops.map((s) => `${s.n} ${s.short} ${s.visitedOn}`)).toEqual(['1 Zqparis 2026-03-14', '2 Zqlyon 2026-03-17', '3 Zqparis 2026-03-22']);
  });
  it('both Zqparis stops sit on the one point: one dot numbered 1 and 3', () => {
    expect(routeDots(stops).map((d) => d.numbers)).toEqual([[1, 3], [2]]);
  });
  it('every visit of the repeated city is numbered under its own visit key; a city held once keeps the plain key', () => {
    expect(numbers).toEqual({ 'city:country:FR:Zqparis@2026-03-14': 1, 'city:country:FR:Zqlyon': 2, 'city:country:FR:Zqparis@2026-03-22': 3 });
  });
  it('each Places line shows its own number', () => {
    expect(itemPlaceLines(LOOP).flatMap((l) => (l.type === 'city' ? [placeLineNumber(numbers, l.city, repeatedCityLineKeys(LOOP.cities))] : []))).toEqual([1, 2, 3]);
    const html = header(LOOP, numbers);
    const stopsShown = lineTags(html).length === 4 ? [...placesList(html).matchAll(/data-place-stop="(\d*)"/g)].map((m) => m[1]) : [];
    expect(stopsShown).toEqual(['', '1', '2', '3']);
  });
  it('a tie with a flight on the same day keeps the flight first (A0-8)', () => {
    const flight = { id: 5, date: '2026-03-22', origin: { code: 'LYS', name: 'Zq Airport', city: 'Zqlyon', country: 'FR', lat: 45.72, lon: 5.08 }, destination: { code: 'ORY', name: 'Zq Airport', city: 'Zqparis', country: 'FR', lat: 48.72, lon: 2.37 } };
    const withFlight = routeStops(LOOP, POINTS, [flight]);
    expect(withFlight.map((s) => s.short)).toEqual(['Zqparis', 'Zqlyon', 'LYS', 'ORY', 'Zqparis']);
  });
  it('the Route map renders the three stops', () => {
    const out = renderToStaticMarkup(createElement(TripRouteMap, { stops, map: routeMap(stops) }));
    expect(out).toContain('Route: 1 Zqparis, 2 Zqlyon, 3 Zqparis');
  });
});

// ─── U4 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-U4: remove and Undo act on one visit; the eye flips the city (R5, R7)', () => {
  it('× on the later copy sends the list without it, the earlier copy keeping its range', () => {
    const out = cityRemove(LOOP, PARIS_B);
    expect(out).toEqual({ kind: 'save', body: { cities: [
      { parentKind: 'country', code: 'FR', name: 'Zqlyon', visitedOn: '2026-03-17', visitedUntil: null },
      { parentKind: 'country', code: 'FR', name: 'Zqparis', visitedOn: '2026-03-14', visitedUntil: '2026-03-16' },
    ] } });
  });
  it('× on the earlier copy keeps the later one', () => {
    const out = cityRemove(LOOP, PARIS_A);
    expect(out.kind === 'save' ? (out.body.cities as { name: string; visitedOn: string }[]).map((c) => `${c.name} ${c.visitedOn}`) : []).toEqual(['Zqlyon 2026-03-17', 'Zqparis 2026-03-22']);
  });
  it('Undo puts that visit back with its own date and range', () => {
    const after = { ...LOOP, cities: [ZQLYON, PARIS_B] };
    const out = cityUndo(after, PARIS_A);
    expect(out.kind === 'save' ? (out.body.cities as { name: string; visitedOn: string; visitedUntil: string | null }[]).map((c) => `${c.name} ${c.visitedOn} ${c.visitedUntil}`) : out)
      .toEqual(['Zqlyon 2026-03-17 null', 'Zqparis 2026-03-22 null', 'Zqparis 2026-03-14 2026-03-16']);
  });
  it('Undo of a visit already back is the duplicate; Undo onto a copy added meanwhile on a shared day is refused', () => {
    expect(cityUndo(LOOP, PARIS_A)).toEqual({ kind: 'refused', message: CITY_DUPLICATE });
    const meanwhile = { ...LOOP, cities: [ZQLYON, { ...PARIS_B, visitedOn: '2026-03-15' }] };
    expect(cityUndo(meanwhile, PARIS_A)).toEqual({ kind: 'refused', message: CITY_REPEAT_OVERLAP_MESSAGE });
  });
  it('a date edit on one copy leaves the other; one that would overlap is refused', () => {
    const out = cityDate(LOOP, PARIS_B, '2026-03-24', TODAY);
    expect(out.kind === 'save' ? (out.body.cities as { name: string; visitedOn: string }[]).map((c) => `${c.name} ${c.visitedOn}`) : out).toEqual(['Zqlyon 2026-03-17', 'Zqparis 2026-03-14', 'Zqparis 2026-03-24']);
    expect(cityDate(LOOP, PARIS_B, '2026-03-15', TODAY)).toEqual({ kind: 'refused', message: CITY_REPEAT_OVERLAP_MESSAGE });
    expect(cityDate(LOOP, PARIS_B, null, TODAY)).toEqual({ kind: 'refused', message: CITY_REPEAT_UNDATED_MESSAGE });
  });
  it('the stored flag lands on every copy', () => {
    const hidden = withCityOnList(LOOP, { ...PARIS_A, onList: false });
    expect(hidden.cities.map((c) => `${c.name} ${c.onList}`)).toEqual(['Zqlyon true', 'Zqparis false', 'Zqparis false']);
  });
  it('isSameVisit finds one copy by its start, and a sole copy without it', () => {
    expect(LOOP.cities.filter((c) => isSameVisit(LOOP.cities, c, PARIS_B))).toEqual([PARIS_B]);
    expect(LOOP.cities.filter((c) => isSameVisit(LOOP.cities, c, { name: 'Zqlyon', parentKind: 'country', code: 'FR' }))).toEqual([ZQLYON]);
  });
  it('a hidden repeated city shows hidden on every copy line', () => {
    const html = header({ ...LOOP, cities: LOOP.cities.map((c) => (c.name === 'Zqparis' ? { ...c, onList: false } : c)) });
    expect((placesList(html).match(/data-city-hidden=""/g) ?? [])).toHaveLength(2);
  });
});

// ─── U5 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-U5: the adder re-adds a listed city, but only with a date of its own (R9)', () => {
  const sendable = (o: ReturnType<typeof cityAdd>) => (o.kind === 'save' ? (o.body.cities as { name: string; visitedOn: string | null }[]).map((c) => `${c.name} ${c.visitedOn}`) : o);
  it('a repeat with a disjoint date is saved as a third Zqparis line', () => {
    expect(sendable(cityAdd(LOOP, { name: 'Zqparis', parentKind: 'country', code: 'FR', visitedOn: '2026-03-24' }, TODAY)))
      .toEqual(['Zqlyon 2026-03-17', 'Zqparis 2026-03-14', 'Zqparis 2026-03-22', 'Zqparis 2026-03-24']);
  });
  it('a repeat with no start is refused with the undated sentence', () => {
    expect(cityAdd(LOOP, { name: 'zqparis', parentKind: 'country', code: 'FR' }, TODAY)).toEqual({ kind: 'refused', message: CITY_REPEAT_UNDATED_MESSAGE });
  });
  it('a repeat on a shared day is refused with the overlap sentence', () => {
    expect(cityAdd(LOOP, { name: 'Zqparis', parentKind: 'country', code: 'FR', visitedOn: '2026-03-16' }, TODAY)).toEqual({ kind: 'refused', message: CITY_REPEAT_OVERLAP_MESSAGE });
  });
  it('a repeat outside the item period is refused as any date is', () => {
    expect(cityAdd(LOOP, { name: 'Zqparis', parentKind: 'country', code: 'FR', visitedOn: '2026-04-30' }, TODAY).kind).toBe('refused');
  });
  it('the two sentences name neither the place nor a date', () => {
    for (const m of [CITY_REPEAT_UNDATED_MESSAGE, CITY_REPEAT_OVERLAP_MESSAGE]) {
      expect(m).not.toMatch(/zq/i);
      expect(m).not.toMatch(DATE);
    }
  });
  it('a non-city place already on the item is still refused', () => {
    expect(placeAdd(LOOP, { kind: 'country', code: 'FR' })).toEqual({ kind: 'refused', message: PLACE_DUPLICATE });
  });
  it('the repeat panel draws the undated sentence in a role=alert and a disabled Add while the start is blank', () => {
    const html = renderToStaticMarkup(createElement(CityRepeatFields, { city: { name: 'Zqparis', parentKind: 'country', code: 'FR' }, cities: LOOP.cities, bounds: { min: '2026-03-10', max: '2026-03-25' }, onAdd: () => null, onCancel: () => {} }));
    expect(html).toContain(`<p data-city-repeat-error="" role="alert" class="text-sm text-red-500">${CITY_REPEAT_UNDATED_MESSAGE}</p>`);
    expect(html).toMatch(/<button type="button" data-city-repeat-add="" disabled=""/);
    expect(html).toContain('min="2026-03-10" max="2026-03-25"');
  });
  it('the Add form adds a listed city again as a new chip with an empty date', () => {
    const v = addFormCity(formValueOf(LOOP), { name: 'Zqparis', parentKind: 'country', code: 'FR', visitedOn: '2026-03-24' });
    expect(v.cities.map((c) => `${c.name} ${c.visitedOn ?? ''} ${c.copy ?? 0}`)).toEqual(['Zqlyon 2026-03-17 0', 'Zqparis 2026-03-14 0', 'Zqparis 2026-03-22 1', 'Zqparis  2']);
    expect(formCityRepeat(v)).toEqual({ problem: 'undated', merges: 0 });
    const dated = setCityDate(v, 3, '2026-03-16');
    expect(formCityRepeat(dated)).toEqual({ problem: 'overlap', merges: 0 });
    expect(formCityRepeat(setCityDate(v, 3, '2026-03-24'))).toEqual({ problem: null, merges: 0 });
  });
  it('the form shows the sentence in a role=alert under the cities, and holds Add back', () => {
    const undated = { ...LOOP, cities: [ZQLYON, PARIS_A, { ...PARIS_B, visitedOn: null }] };
    const html = renderToStaticMarkup(createElement(TripItemForm, { item: undated, members: MEMBERS, today: TODAY, onDone: () => {} }));
    expect(html).toContain(`<p data-city-repeat-error="" role="alert" class="mt-1 text-sm text-red-500">${CITY_REPEAT_UNDATED_MESSAGE}</p>`);
    expect(html).toMatch(/<button type="submit" data-item-submit="" disabled=""/);
  });
  it('removing one chip of a repeated city keeps its sibling', () => {
    const v = formValueOf(LOOP);
    const next = removeFormCity(v, v.cities[2]);
    expect(next.cities.map((c) => `${c.name} ${c.visitedOn}`)).toEqual(['Zqlyon 2026-03-17', 'Zqparis 2026-03-14']);
    expect(Object.values(next.dateSource)).not.toContain('2026-03-22');
  });
});

// ─── U6 ──────────────────────────────────────────────────────────────────────────────────────

const ROW: TripSummary = {
  id: 83, name: 'ZQTR1AY Row', note: null, precision: 'month', start: '2026-03', end: '2026-03', periodStart: '2026-03-01', periodEnd: '2026-03-31',
  periodLabel: 'March 2026', spansTwoYears: false, tab: 'past', went: true, needsConfirm: false, places: [],
  cities: [ZQLYON, PARIS_A, PARIS_B, { ...ZQTOWN, onList: true, visitedOn: '2026-03-05' }, { ...ZQTOWN, onList: true, visitedOn: '2026-03-25' }],
  memberIds: [1], estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion: null,
  coverFocus: null, mode: null, departureAirport: null, lineCount: 0,
};

describe('TR1AY-U6: a /travel row names a repeated city once (R8)', () => {
  it('the Cities line names each city once, in its identity order', () => {
    const cities = placesGroups(ROW).find((g) => g.kind === 'cities');
    expect(cities?.items).toEqual(['🇫🇷 Zqlyon, France', '🇫🇷 Zqparis, France', '🇺🇸 Zqtown, IL']);
    expect(cities?.holds).toHaveLength(3);
  });
  it('the implied state is named once', () => {
    expect(placesGroups(ROW).find((g) => g.kind === 'states')?.items).toEqual(['Illinois']);
  });
  it('a hidden repeated city is left out entirely', () => {
    const hidden = { ...ROW, cities: ROW.cities.map((c) => (c.name === 'Zqparis' ? { ...c, onList: false } : c)) };
    expect(placesLine(hidden)).not.toContain('Zqparis');
  });
  it('one New chip at most: markLines places a mark on one line of the city group', () => {
    const lines = placesGroups(ROW).find((g) => g.kind === 'cities')!.holds;
    const placed = markLines(lines, [{ kind: 'country', code: 'FR', category: 'country', memberIds: [1] }]);
    expect(placed.filter((p) => p !== null)).toHaveLength(1);
  });
});

// ─── U7 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-U7: New marks and the tooltip label follow the earliest visit (R8)', () => {
  const history: NewPlaceItem[] = [{ id: 1, periodStart: '2020-01-01', tab: 'past', memberIds: [1], places: [], cities: [] }];
  const draftOf = (t: TripDetail) => ({ id: t.id, dated: true, precision: t.precision!, start: t.start!, end: t.end!, memberIds: t.memberIds, places: [], cities: t.cities });
  it('the item\'s first France is one mark, on the earliest Zqparis line (the first line that holds France)', () => {
    const trip = { ...LOOP, places: [], cities: [PARIS_B, PARIS_A] };
    const marks = newPlacesForDraft(history, draftOf(trip));
    expect(marks.map((m) => `${m.kind}:${m.code}`)).toEqual(['country:FR']);
    const lines = itemPlaceLines(trip);
    const placed = markLines(lines, marks);
    expect(placed.map((p, i) => (p === null ? null : (lines[i].type === 'city' ? lines[i].city.visitedOn : 'place')))).toEqual(['2026-03-14', null]);
  });
  it('an earlier visit on another item means no mark at all; the later copy is never marked alone', () => {
    const before: NewPlaceItem[] = [{ id: 1, periodStart: '2020-01-01', tab: 'past', memberIds: [1], places: [], cities: [{ parentKind: 'country', code: 'FR' }] }];
    expect(newPlacesForDraft(before, draftOf({ ...LOOP, places: [], cities: [PARIS_A, PARIS_B] }))).toEqual([]);
  });
  it('the map fact of the repeated city is one, labelled by the earliest visit', () => {
    const map = deriveTravelMap({ today: TODAY, members: [{ id: 1, pinColor: 'blue' }], items: [{
      id: 82, periodStart: '2026-03-10', periodEnd: '2026-03-25', periodLabel: 'x', went: true, needsConfirm: false, places: [], memberIds: [1],
      cities: [PARIS_B, PARIS_A].map((c) => ({ parentKind: c.parentKind, code: c.code, name: c.name, lat: 48.86, lon: 2.35, visitedOn: c.visitedOn, visitedUntil: c.visitedUntil ?? null })),
    }] });
    expect(map.cityFacts.map((f) => f.label)).toEqual(['14–16 Mar 2026']);
    expect(map.members[0].counts.cities).toBe(1);
  });
});

// ─── U8 ──────────────────────────────────────────────────────────────────────────────────────

/** A month item March to April 2026 with Zqparis twice (flags as given) and Zqlyon once, as the server's I12/I13 seed. */
const MONTHS = (a: boolean, b: boolean): TripDetail => ({
  ...UNIQUE, id: 84, precision: 'month', start: '2026-03', end: '2026-04', periodStart: '2026-03-01', periodEnd: '2026-04-30', places: [],
  cities: [{ ...ZQLYON, visitedOn: '2026-04-20' }, { ...ZQPARIS, visitedOn: '2026-03-10', visitedUntil: '2026-03-12', onList: a }, { ...ZQPARIS, visitedOn: '2026-04-10', visitedUntil: null, onList: b }, { ...ZQTOWN, onList: true }],
});
const draft = (t: TripDetail, start: string, end: string) => ({ ...periodDraftOf(t), start, end, spans: start !== end });

describe('TR1AY-U8: the Apply panel names the merge by the server\'s predicate (R10)', () => {
  it('both copies cleared: 3 dates cleared, 1 repeated visit merges', () => {
    const t = MONTHS(true, true);
    expect(staleDateCount(t, draft(t, '2026-06', '2026-06'), TODAY)).toBe(3);
    expect(cityMergeCount(t, draft(t, '2026-06', '2026-06'), TODAY)).toBe(1);
  });
  it('one copy cleared beside a dated one: it is removed, 1 merges', () => {
    const t = MONTHS(true, true);
    expect(cityMergeCount(t, draft(t, '2026-03', '2026-03'), TODAY)).toBe(1);
  });
  it('nothing cleared: nothing merges, and the sentence is not drawn', () => {
    const t = MONTHS(true, true);
    expect(cityMergeCount(t, draft(t, '2026-02', '2026-04'), TODAY)).toBe(0);
  });
  it('a city held once and cleared merges nothing', () => {
    const t = { ...MONTHS(true, true), cities: [{ ...ZQLYON, visitedOn: '2026-04-20' }] };
    expect(staleDateCount(t, draft(t, '2026-06', '2026-06'), TODAY)).toBe(1);
    expect(cityMergeCount(t, draft(t, '2026-06', '2026-06'), TODAY)).toBe(0);
  });
  it('the plan keeps the first undated copy, or every dated one, and shows the survivors when any copy was shown', () => {
    const copies = [
      { name: 'Zqparis', parentKind: 'country' as const, code: 'FR', visitedOn: null, onList: false },
      { name: 'Zqparis', parentKind: 'country' as const, code: 'FR', visitedOn: null, onList: true },
    ];
    expect(cityMergePlan(copies)).toEqual({ removed: [1], onList: new Map([[cityIdentity(copies[0]), true]]) });
    expect(mergedCities(copies)).toEqual([{ ...copies[0], onList: true }]);
    const mixed = [{ ...copies[0], visitedOn: '2026-03-01' }, copies[1]];
    expect(cityMergePlan(mixed).removed).toEqual([1]);
  });
  it('the sentence: "N repeated visit(s) will merge."', () => {
    expect(cityMergeSentence(1)).toBe('1 repeated visit will merge.');
    expect(cityMergeSentence(2)).toBe('2 repeated visits will merge.');
  });
  it('the panel draws it as its own sentence beside the date count', () => {
    const src = read('components/TripDatesEdit.tsx');
    expect(src).toContain('{merging > 0 ? <p data-city-merge="" className="text-sm text-amber-600">{cityMergeSentence(merging)}</p> : null}');
    expect(src).toContain('{stale > 0 ? <p data-stale-dates="" className="text-sm text-amber-600">{staleDateSentence(stale)}</p> : null}');
  });
});

// ─── U9 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-U9: the request builders address every visit (R9)', () => {
  it('Create sends each copy with its own visitedOn, and visitedUntil on a range', () => {
    const v = { ...formValueOf(LOOP), name: 'ZQTR1AY new' };
    expect(createItemBody(v).cities).toEqual([
      { parentKind: 'country', code: 'FR', name: 'Zqlyon', visitedOn: '2026-03-17' },
      { parentKind: 'country', code: 'FR', name: 'Zqparis', visitedOn: '2026-03-14', visitedUntil: '2026-03-16' },
      { parentKind: 'country', code: 'FR', name: 'Zqparis', visitedOn: '2026-03-22' },
    ]);
  });
  it('an untouched Edit sends {}', () => expect(editItemBody(LOOP, formValueOf(LOOP))).toEqual({}));
  it('a period-only Edit sends no list', () => {
    // A wider period blanks no date, so the lists are untouched and none is sent.
    const body = editItemBody(LOOP, blankStaleDates({ ...formValueOf(LOOP), precision: 'day', start: '2026-03-10', end: '2026-03-30' }, TODAY, true));
    expect(body).toEqual({ precision: 'day', start: '2026-03-10', end: '2026-03-30' });
  });
  it('an Edit that changes one copy\'s date sends every entry with both keys', () => {
    const v = setCityDate(formValueOf(LOOP), 2, '2026-03-24');
    expect(editItemBody(LOOP, v).cities).toEqual([
      { parentKind: 'country', code: 'FR', name: 'Zqlyon', visitedOn: '2026-03-17', visitedUntil: null },
      { parentKind: 'country', code: 'FR', name: 'Zqparis', visitedOn: '2026-03-14', visitedUntil: '2026-03-16' },
      { parentKind: 'country', code: 'FR', name: 'Zqparis', visitedOn: '2026-03-24', visitedUntil: null },
    ]);
  });
  it('a period change that blanks both copies shows the merge, not the error, and Create sends one copy', () => {
    const v = blankStaleDates({ ...formValueOf(LOOP), name: 'ZQTR1AY new', start: '2026-05-01', end: '2026-05-05' }, TODAY, true);
    expect(formCityRepeat(v)).toEqual({ problem: null, merges: 1 });
    expect(createItemBody(v).cities).toEqual([{ parentKind: 'country', code: 'FR', name: 'Zqlyon' }, { parentKind: 'country', code: 'FR', name: 'Zqparis' }]);
  });
});

// ─── U10 ─────────────────────────────────────────────────────────────────────────────────────

describe('TR1AY-U10: the repeat fields are 16 px and 44 px on a phone and cannot widen the page (R9, R11)', () => {
  const panel = renderToStaticMarkup(createElement(CityRepeatFields, { city: { name: 'Zqparis with a very long name indeed', parentKind: 'country', code: 'FR' }, cities: LOOP.cities, bounds: {}, onAdd: () => null, onCancel: () => {} }));
  it('the start field is text-base sm:text-sm and min-h-11', () => {
    const field = panel.match(/<input type="date"[^>]*data-city-repeat-date=""[^>]*>/)?.[0] ?? '';
    expect(field).toContain('text-base sm:text-sm');
    expect(field).toContain('min-h-11');
    expect(field).toContain('min-w-0 max-w-full');
  });
  it('the source draws the end field with the same classes, and the buttons min-h-11', () => {
    const src = read('components/TripPlacesEdit.tsx');
    const fn = src.slice(src.indexOf('export function CityRepeatFields'), src.indexOf('/** The icon column of a places line'));
    expect(fn).toContain('data-city-repeat-until="" value={end} min={start} max={bounds.max} aria-label={`Visit end date, ${label}`}');
    expect(fn).toContain("const FIELD = 'min-h-11 min-w-0 max-w-full rounded-md border border-gray-200 bg-white px-2 text-base sm:text-sm");
    expect((fn.match(/min-h-11/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
  it('the panel wraps: min-w-0, break-words on the label, flex-wrap on the fields', () => {
    expect(panel).toContain('class="mt-2 min-w-0 space-y-2 rounded-lg border border-gray-200 p-3"');
    expect(panel).toContain('class="min-w-0 break-words text-sm text-gray-700"');
    expect(panel).toContain('class="flex min-w-0 flex-wrap items-center gap-2"');
  });
  it('the Add form chip of a repeat uses the existing 16 px date field', () => {
    const html = renderToStaticMarkup(createElement(TripItemForm, { item: LOOP, members: MEMBERS, today: TODAY, onDone: () => {} }));
    const fields = [...html.matchAll(/<input type="date" data-place-date=""[^>]*>/g)].map((m) => m[0]);
    expect(fields.length).toBe(4);
    for (const f of fields) expect(f).toContain('text-base sm:text-sm');
  });
  it('the item page Places box of five copies renders five city lines, each min-w-0', () => {
    const five = ['2026-03-11', '2026-03-13', '2026-03-15', '2026-03-17', '2026-03-19'].map((d) => ({ ...ZQPARIS, name: 'Zqparis with a very long name indeed', visitedOn: d, visitedUntil: null }));
    const html = renderToStaticMarkup(createElement(TripPlacesEdit, { trip: { ...LOOP, cities: five }, today: TODAY, onRemove: async () => 'saved' as const, onRestore: () => {}, onDate: () => {}, onAddPlace: () => null, onAddCity: () => null }));
    const lis = [...html.matchAll(/<li [^>]*data-item-city[^>]*>/g)].map((m) => m[0]);
    expect(lis).toHaveLength(5);
    for (const li of lis) expect(li).toContain('min-w-0');
  });
});

// ─── G3 cycle 1: B1 (absorbed visits), D6 (back-to-back visits), N2 (Undo flag) ─────────────────

/** The stop column of a TripPlacesEdit render, one entry per line ('' for a line that is no stop). */
const stopColumn = (trip: TripDetail, numbers: Record<string, number>) => {
  const html = renderToStaticMarkup(createElement(TripPlacesEdit, { trip, today: TODAY, onRemove: async () => 'saved' as const, onRestore: () => {}, onDate: () => {}, onAddPlace: () => null, onAddCity: () => null, stopNumbers: numbers }));
  return [...html.matchAll(/<li [^>]*>[\s\S]*?data-place-stop="(\d*)"/g)].map((m) => m[1]);
};

describe('TR1AY-U3 (G3 B1): a visit absorbed by the home bookend shows no number', () => {
  const ZQMARSEILLE: TripCity = { name: 'Zqmarseille', parentKind: 'country', code: 'FR', source: 'geocoded', visitedOn: '2026-03-25', onList: true };
  const trip: TripDetail = { ...LOOP, places: [], mode: 'car', cities: [ZQLYON, ZQMARSEILLE, PARIS_A, PARIS_B] };
  const points = new Map<string, RoutePoint>([...POINTS, [cityIdentity(ZQMARSEILLE), { lat: 43.3, lon: 5.37 }]]);
  const home = { mode: 'car' as const, name: 'Zqparis', parentKind: 'country' as const, code: 'FR', lat: 48.86, lon: 2.35 };
  const stops = routeStops(trip, points, [], home);
  const numbers = routePlaceNumbers(stops, routeShown(stops), true, repeatedCityLineKeys(trip.cities));
  it('home absorbs the first Zqparis; Zqlyon 2, the second Zqparis 3, Zqmarseille 4, home again 5', () => {
    expect(stops.map((s) => `${s.n} ${s.short}`)).toEqual(['1 Home', '2 Zqlyon', '3 Zqparis', '4 Zqmarseille', '5 Home']);
  });
  it('the Places lines read none, 2, 3, 4', () => {
    expect(itemPlaceLines(trip).map((l) => (l.type === 'city' ? `${l.city.name} ${l.city.visitedOn}` : ''))).toEqual(['Zqparis 2026-03-14', 'Zqlyon 2026-03-17', 'Zqparis 2026-03-22', 'Zqmarseille 2026-03-25']);
    expect(stopColumn(trip, numbers)).toEqual(['', '2', '3', '4']);
  });
});

describe('TR1AY-U3 (D6): back-to-back visits to one city stay one stop; the later line shows no number', () => {
  const P20: TripCity = { ...ZQPARIS, visitedOn: '2026-03-20', visitedUntil: null };
  const L22: TripCity = { ...ZQLYON, visitedOn: '2026-03-22' };
  const trip: TripDetail = { ...LOOP, places: [], cities: [L22, { ...ZQPARIS, visitedUntil: null }, P20] };
  const stops = routeStops(trip, POINTS);
  const numbers = routePlaceNumbers(stops, routeShown(stops), false, repeatedCityLineKeys(trip.cities));
  it('two stops: Zqparis (the 14th) and Zqlyon', () => {
    expect(stops.map((s) => `${s.n} ${s.short} ${s.visitedOn}`)).toEqual(['1 Zqparis 2026-03-14', '2 Zqlyon 2026-03-22']);
  });
  it('the lines read 1, none, 2', () => {
    expect(stopColumn(trip, numbers)).toEqual(['1', '', '2']);
  });
});

describe('TR1AY-U4 (G3 N2): Undo of a removed copy keeps the city\'s current flag', () => {
  const hidden = (c: TripCity): TripCity => ({ ...c, onList: false });
  const start: TripDetail = { ...LOOP, cities: [ZQLYON, hidden(PARIS_A), hidden(PARIS_B)] };
  it('remove the later copy of a hidden city, show the city by its eye, Undo: nothing states it hidden again', () => {
    const removed = start.cities[2];
    const afterRemove = { ...start, cities: start.cities.filter((c) => c !== removed) };
    const shown = withCityOnList(afterRemove, { ...afterRemove.cities[1], onList: true });
    expect(shown.cities.map((c) => `${c.name} ${c.onList}`)).toEqual(['Zqlyon true', 'Zqparis true']);
    const out = cityUndo(shown, removed);
    expect(out.kind).toBe('save');
    const sent = out.kind === 'save' ? (out.body.cities as { name: string; onList?: boolean }[]) : [];
    expect(sent.map((c) => `${c.name} ${'onList' in c ? c.onList : 'kept'}`)).toEqual(['Zqlyon kept', 'Zqparis kept', 'Zqparis kept']);
  });
  it('with no copy left, the snapshot\'s hidden flag still comes back (TR1am R8)', () => {
    const only = { ...LOOP, cities: [ZQLYON] };
    const out = cityUndo(only, hidden(PARIS_A));
    const sent = out.kind === 'save' ? (out.body.cities as { name: string; onList?: boolean }[]) : [];
    expect(sent.find((c) => c.name === 'Zqparis')?.onList).toBe(false);
  });
});
