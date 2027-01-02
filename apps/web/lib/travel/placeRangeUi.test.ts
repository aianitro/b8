// TR1av — a place's visit as one day or a date range, as the pages draw it and as the form and the inline editor send it
// (plan/tasks/TR1av-place-visit-range/SPEC.md R6 to R11, TR1AV-U1 to TR1AV-U10). Static render, pure functions and source
// scans only, in the style of `placeDateUi.test.ts`: no browser, no jsdom, no database. What the server stores, refuses and
// clears is `app/api/v1/trips/placeRanges.test.ts`; the predicate and the label format are the contract's
// `packages/contracts/tripPlaceRanges.test.ts`.
//
// EVERYTHING IS FABRICATED: members `ZQTR Ann` and `ZQTR Bob`, items `ZQTR1AV …`, typed places and towns `Zqville`,
// `Zqtown`, `Zqhamlet`, catalog places otherwise. No money figure. Days are literals far from any clock (2026 for a past
// period, 2099 for a future one) and `today` is always the literal `2030-06-15`, never a clock.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { TripDetail } from '@b8/contracts/trips';
import { deriveTravelMap, type TravelMapItem } from '@b8/contracts/travel';
import type { PlaceMember } from '@b8/contracts/places';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), usePathname: () => '/travel' }));

import TripItemHeader from '@/components/TripItemHeader';
import TripItemForm from '@/components/TripItemForm';
import { mapWorld } from '@/lib/places/mapWorld';
import { mapUs } from '@/lib/places/mapUs';
import { layoutPlanPins } from '@/lib/places/planPins';
import { outlineTips } from '@/lib/places/outlineTips';
import { travelHollowPins, travelPinTips, travelVisits } from '@/lib/travel/travelMap';
import {
  blankStaleDates, createItemBody, editItemBody, formValueOf, itemPlaceLines, removeFormPlace, setCityUntil, setPlaceDate,
  setPlaceUntil, type TravelItemFormValue,
} from './travelPage';
import {
  END_BEFORE_START, DATE_OUTSIDE, blurLeavesEditor, cityDate, keepFocus, offersRangeEnd, onEditorBlur, onceOnly, periodDraftOf,
  placeDate, rangeCommit, rangeDraftOf, rangeToKey, staleDateCount, staleDateSentence, withDraftStart,
} from './inlineEdit';
import { routeStops, type RouteAirport, type RouteFlight, type RoutePoint } from './routeStops';
import { cityIdentity } from '@b8/contracts/travelCities';
import { stripRegions } from '@/lib/travel/regionsStrip';

const TODAY = '2030-06-15';
const WEB = fileURLToPath(new URL('../../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();

const MEMBERS = [
  { id: 1, displayName: 'ZQTR Ann', pinColor: 'blue' as const },
  { id: 2, displayName: 'ZQTR Bob', pinColor: 'orange' as const },
];

/** The TR1U-U1 fixture, verbatim (placeDateUi.test.ts): every place kind, two cities, no dates. */
const NO_DATES: TripDetail = {
  id: 41, name: 'ZQTR1U Loop', note: null, precision: 'day', start: '2026-03-10', end: '2026-03-20',
  periodStart: '2026-03-10', periodEnd: '2026-03-20', periodLabel: 'Mar 10 – 20, 2026', spansTwoYears: false, tab: 'past',
  went: true, needsConfirm: false,
  places: [
    { kind: 'country', code: 'FR', visitedOn: null },
    { kind: 'country', code: 'JP', visitedOn: null },
    { kind: 'country', code: 'JP', name: 'Zqville', visitedOn: null },
    { kind: 'state', code: 'CA', visitedOn: null },
    { kind: 'park', code: 'yose', visitedOn: null },
    { kind: 'territory', code: 'AS', visitedOn: null },
  ],
  cities: [
    { name: 'Zqtown', parentKind: 'country', code: 'FR', source: 'geocoded', visitedOn: null, onList: true },
    { name: 'Zqhamlet', parentKind: 'state', code: 'CA', source: 'unresolved', visitedOn: null, onList: true },
  ],
  memberIds: [1, 2],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
  lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
};
/** The TR1U-U2 fixture, verbatim: single days, an undated place between dated ones, ties, a city first. */
const DATED: TripDetail = {
  ...NO_DATES,
  places: [
    { kind: 'country', code: 'FR', visitedOn: '2026-03-14' },
    { kind: 'country', code: 'JP', visitedOn: null },
    { kind: 'country', code: 'JP', name: 'Zqville', visitedOn: '2026-03-12' },
    { kind: 'state', code: 'CA', visitedOn: '2026-03-12' },
    { kind: 'park', code: 'yose', visitedOn: null },
    { kind: 'territory', code: 'AS', visitedOn: '2026-03-20' },
  ],
  cities: [
    { name: 'Zqtown', parentKind: 'country', code: 'FR', source: 'geocoded', visitedOn: '2026-03-11', onList: true },
    { name: 'Zqhamlet', parentKind: 'state', code: 'CA', source: 'unresolved', visitedOn: '2026-03-14', onList: true },
  ],
};

/**
 * T6 (EVIDENCE.md): SHA-256 of `TripItemHeader` over the two fixtures above, measured on HEAD 03adb59 with every
 * application file unchanged, before any TR1av edit. Raw markup, nothing cut out.
 */
// TR1aw re-pin (plan/tasks/TR1aw-trip-mode/EVIDENCE.md): the whole header now holds the Trip type control (R11), so the two
// Full hashes changed; with that control cut out the markup equals the HEAD 03adb59 values (measured and recorded there).
// Trip type icon switch re-pin (owner 2027-01-01): only the Trip type radiogroup changed; cut out, the bytes equal the TR1aw values.
const T6 = {
  // Trip type moved under Who went (owner 2027-01-01): a pure move of the mode block (plus mt-2 to mt-3), re-pinned.
  noDatesFull: 'd2ab6b519ac1978e823dfef4604429324b7b9e141b968b698c1c79b5c349b35c',
  noDatesPlaces: '4c192bc2c4fd558d737b957ee8c74dae95afe5524f2a2f50c7da98ace09bd1ff',
  datedFull: 'cb2581447e91bb2abb6c2661cf46bb90bb5f73ddcb570d2eac5357bc1b59850c',
  datedPlaces: '49c7536ac2b9fc11a7e737d5a027041f5e3c85752b78bcb7c00c4ad141076ae1',
};

/** A day period item with the three D3 shapes, one single day, one city range and one undated place. */
const RANGED: TripDetail = {
  ...NO_DATES,
  id: 42, name: 'ZQTR1AV Loop', precision: 'year', start: '2026', end: '2027', periodStart: '2026-01-01', periodEnd: '2027-12-31',
  periodLabel: '2026 – 2027', spansTwoYears: true,
  places: [
    { kind: 'country', code: 'FR', visitedOn: '2026-03-14', visitedUntil: '2026-03-18' },
    { kind: 'country', code: 'JP', visitedOn: '2026-03-28', visitedUntil: '2026-04-02' },
    { kind: 'state', code: 'CA', visitedOn: '2026-12-30', visitedUntil: '2027-01-03' },
    { kind: 'park', code: 'yose', visitedOn: '2026-03-20', visitedUntil: null },
    { kind: 'territory', code: 'AS', visitedOn: null, visitedUntil: null },
  ],
  cities: [{ name: 'Zqtown', parentKind: 'country', code: 'FR', source: 'geocoded', visitedOn: '2026-03-15', visitedUntil: '2026-03-16', onList: true }],
};

const header = (trip: TripDetail) => stripRegions(renderToStaticMarkup(createElement(TripItemHeader, { trip, members: MEMBERS, today: TODAY })));
const form = (trip: TripDetail | null) => renderToStaticMarkup(createElement(TripItemForm, { item: trip, members: MEMBERS, today: TODAY, onDone: () => {} }));
const placesList = (html: string) => html.match(/<ul data-item-places=""[\s\S]*?<\/ul>/)?.[0] ?? '';
const lines = (html: string) => [...placesList(html).matchAll(/<li [^>]*>([\s\S]*?)<\/li>/g)].map((m) => {
  const date = m[1].match(/<span data-item-place-date=""[^>]*>([^<]*)<\/span>/)?.[1] ?? '';
  return `${textOf(m[1].replace(/<span data-item-place-date=""[^>]*>[^<]*<\/span>/, ''))} | ${date}`;
});
const attr = (tag: string, name: string) => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
const startFields = (html: string) => [...html.matchAll(/<input type="date" data-place-date=""[^>]*>/g)].map((m) => m[0]);
const endFields = (html: string) => [...html.matchAll(/<input type="date" data-place-date-until=""[^>]*>/g)].map((m) => m[0]);
const toControls = (html: string) => [...html.matchAll(/<button type="button" data-place-date-to-add=""[^>]*>\+ to<\/button>/g)].map((m) => m[0]);

// ─── U1 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AV-U1: an item with no end renders as before, byte for byte (R7, T6)', () => {
  it('the no-date fixture equals the T6 hashes, whole header and Places list', () => {
    const html = header(NO_DATES);
    expect(sha(html)).toBe(T6.noDatesFull);
    expect(sha(placesList(html))).toBe(T6.noDatesPlaces);
  });
  it('the single-day fixture equals the T6 hashes, whole header and Places list', () => {
    const html = header(DATED);
    expect(sha(html)).toBe(T6.datedFull);
    expect(sha(placesList(html))).toBe(T6.datedPlaces);
  });
  it('the same fixtures with `visitedUntil: null` on every entry render the same bytes', () => {
    const withNull = (t: TripDetail): TripDetail => ({
      ...t, places: t.places.map((p) => ({ ...p, visitedUntil: null })), cities: t.cities.map((c) => ({ ...c, visitedUntil: null })),
    });
    expect(sha(header(withNull(NO_DATES)))).toBe(T6.noDatesFull);
    expect(sha(header(withNull(DATED)))).toBe(T6.datedFull);
  });
});

// ─── U2 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AV-U2: the Places list orders by START only (R7)', () => {
  it('a later-starting range with an earlier end sorts after an earlier-starting range', () => {
    const trip = {
      places: [
        { kind: 'country' as const, code: 'DE', visitedOn: '2026-03-12', visitedUntil: '2026-03-13' },
        { kind: 'country' as const, code: 'FR', visitedOn: '2026-03-11', visitedUntil: '2026-03-19' },
      ],
      cities: [],
    };
    expect(itemPlaceLines(trip).map((l) => (l.type === 'place' ? l.place.code : ''))).toEqual(['FR', 'DE']);
  });
  it('an undated line between dated ones goes last; two lines with the same start and different ends keep the old order', () => {
    const trip = {
      places: [
        { kind: 'country' as const, code: 'DE', visitedOn: '2026-03-12', visitedUntil: '2026-03-19' },
        { kind: 'country' as const, code: 'ES', visitedOn: null },
        { kind: 'country' as const, code: 'FR', visitedOn: '2026-03-12', visitedUntil: null },
        { kind: 'country' as const, code: 'IT', visitedOn: '2026-03-12', visitedUntil: '2026-03-13' },
      ],
      cities: [],
    };
    expect(itemPlaceLines(trip).map((l) => (l.type === 'place' ? l.place.code : ''))).toEqual(['DE', 'FR', 'IT', 'ES']);
  });
  it('the rendered list of the ranged fixture reads in start order with each range', () => {
    expect(lines(header(RANGED))).toEqual([
      '🇫🇷 France | 14–18 Mar 2026',
      '🇫🇷 Zqtown, France | 15–16 Mar 2026',
      'Yosemite | 20 Mar 2026',
      '🇯🇵 Japan | 28 Mar – 2 Apr 2026',
      'California | 30 Dec 2026 – 3 Jan 2027',
      '🇦🇸 American Samoa | ',
    ]);
  });
});

// ─── U3 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AV-U3: the date span (R6, R7)', () => {
  const spanOf = (trip: TripDetail) => placesList(header(trip)).match(/<span data-item-place-date=""[^>]*>([^<]*)<\/span>/)?.[1];
  const one = (visitedOn: string | null, visitedUntil: string | null): TripDetail => ({ ...NO_DATES, places: [{ kind: 'country', code: 'FR', visitedOn, visitedUntil }], cities: [] });
  it('same month: day–day month year, the en dash with no spaces', () => {
    expect(spanOf(one('2026-03-14', '2026-03-18'))).toBe('14–18 Mar 2026');
  });
  it('same year: day month – day month year', () => {
    expect(spanOf(one('2026-03-28', '2026-04-02'))).toBe('28 Mar – 2 Apr 2026');
  });
  it('across years: both ends whole', () => {
    expect(spanOf(one('2026-12-30', '2027-01-03'))).toBe('30 Dec 2026 – 3 Jan 2027');
  });
  it('a single day reads exactly as TR1u, and the span keeps its TR1u classes', () => {
    const html = header(one('2027-12-05', null));
    expect(html).toContain('<span data-item-place-date="" class="shrink-0 whitespace-nowrap text-xs leading-5 text-gray-500">5 Dec 2027</span>');
  });
  it('the dash is the EN DASH code point U+2013, never a hyphen-minus', () => {
    const text = spanOf(one('2026-03-14', '2026-03-18')) as string;
    expect([...text].map((c) => c.codePointAt(0))).toContain(0x2013);
    expect(text).not.toContain('-');
    for (const wrong of ['14 - 18 Mar 2026', '14-18 Mar 2026', '14 to 18 Mar 2026', '14 Mar – 18 Mar 2026', '14–18 March 2026', 'Mar 14–18, 2026']) {
      expect(text).not.toBe(wrong);
    }
  });
  it('an undated line has no span and no placeholder; a malformed stored end shows the start alone', () => {
    const html = header(one(null, null));
    expect(placesList(html)).not.toContain('data-item-place-date');
    expect(textOf(placesList(html))).not.toMatch(/—|Date unknown|null|undefined/);
    expect(spanOf(one('2026-03-14', '2026-13-40'))).toBe('14 Mar 2026');
    expect(spanOf(one('2026-03-14', '2026-03-01'))).toBe('14 Mar 2026');
  });
});

// ─── U4 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AV-U4: the request bodies (R9)', () => {
  const v0 = formValueOf(null);
  const draft: TravelItemFormValue = {
    ...v0, name: 'ZQTR1AV New', precision: 'day', start: '2026-03-10', end: '2026-03-20',
    places: [{ kind: 'country', code: 'FR', visitedOn: '2026-03-12', visitedUntil: '2026-03-15' }, { kind: 'country', code: 'JP', visitedOn: '2026-03-13' }, { kind: 'park', code: 'yose' }],
    cities: [{ name: 'Zqtown', parentKind: 'country', code: 'FR', visitedOn: '2026-03-14', visitedUntil: '2026-03-16' }],
  };
  it('Create sends visitedUntil only on an entry that has one (and a start)', () => {
    const body = createItemBody(draft);
    expect(body.places).toEqual([
      { kind: 'country', code: 'FR', visitedOn: '2026-03-12', visitedUntil: '2026-03-15' },
      { kind: 'country', code: 'JP', visitedOn: '2026-03-13' },
      { kind: 'park', code: 'yose' },
    ]);
    expect(body.cities).toEqual([{ parentKind: 'country', code: 'FR', name: 'Zqtown', visitedOn: '2026-03-14', visitedUntil: '2026-03-16' }]);
  });
  it('Create never sends an end with a blank start, nor an end equal to the start', () => {
    const body = createItemBody({ ...draft, places: [{ kind: 'country', code: 'FR', visitedOn: null, visitedUntil: '2026-03-15' }, { kind: 'country', code: 'JP', visitedOn: '2026-03-13', visitedUntil: '2026-03-13' }], cities: [] });
    expect(body.places).toEqual([{ kind: 'country', code: 'FR' }, { kind: 'country', code: 'JP', visitedOn: '2026-03-13' }]);
  });
  it('a Create with no date anywhere has no visitedUntil key', () => {
    expect(JSON.stringify(createItemBody({ ...draft, places: [{ kind: 'country', code: 'FR' }], cities: [] }))).not.toContain('visitedUntil');
  });
  it('an untouched Edit of a ranged item still sends {}', () => {
    expect(editItemBody(RANGED, formValueOf(RANGED))).toEqual({});
  });
  it('an end-only change sends the whole list with visitedOn and visitedUntil on EVERY entry', () => {
    const v = setPlaceUntil(formValueOf(RANGED), 0, '2026-03-19');
    const body = editItemBody(RANGED, v);
    expect(Object.keys(body)).toEqual(['places']);
    expect(body.places).toEqual([
      { kind: 'country', code: 'FR', visitedOn: '2026-03-14', visitedUntil: '2026-03-19' },
      { kind: 'country', code: 'JP', visitedOn: '2026-03-28', visitedUntil: '2026-04-02' },
      { kind: 'state', code: 'CA', visitedOn: '2026-12-30', visitedUntil: '2027-01-03' },
      { kind: 'park', code: 'yose', visitedOn: '2026-03-20', visitedUntil: null },
      { kind: 'territory', code: 'AS', visitedOn: null, visitedUntil: null },
    ]);
  });
  it('clearing an end sends visitedUntil: null, the start kept', () => {
    const body = editItemBody(RANGED, setCityUntil(formValueOf(RANGED), 0, null));
    expect(body).toEqual({ cities: [{ parentKind: 'country', code: 'FR', name: 'Zqtown', visitedOn: '2026-03-15', visitedUntil: null }] });
  });
  it('an Edit that only moves the period sends no list; one whose period the form has already blanked a range for sends it blanked whole', () => {
    const v = formValueOf(RANGED);
    // A period moved without cutting any range sends the period alone (the server's R5 step has nothing to clear).
    expect(editItemBody(RANGED, blankStaleDates({ ...v, start: '2025' }, TODAY, true))).toEqual({ precision: 'year', start: '2025', end: '2027' });
    // TR1u's form behaviour, kept (placeDateUi TR1U-U6 (d)): a range the form blanked on screen is a changed entry, so the
    // list goes with it, and the cut range goes blanked WHOLE, never a start kept alone.
    const body = editItemBody(RANGED, blankStaleDates({ ...v, end: '2026' }, TODAY, true));
    expect(Object.keys(body)).toEqual(['precision', 'start', 'end', 'places']);
    const ca = (body.places as { code: string; visitedOn: unknown; visitedUntil: unknown }[]).find((p) => p.code === 'CA');
    expect(ca).toEqual({ kind: 'state', code: 'CA', visitedOn: null, visitedUntil: null });
  });
});

// ─── U5 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AV-U5: the form state (R9)', () => {
  const shownOf = (v: TravelItemFormValue) => [...v.places, ...v.cities].map((x) => `${x.visitedOn ?? ''}|${x.visitedUntil ?? ''}`);
  it('formValueOf carries each stored range; an entry without one has no visitedUntil key', () => {
    const v = formValueOf(RANGED);
    expect(shownOf(v)).toEqual(['2026-03-14|2026-03-18', '2026-03-28|2026-04-02', '2026-12-30|2027-01-03', '2026-03-20|', '|', '2026-03-15|2026-03-16']);
    expect('visitedUntil' in v.places[3]).toBe(false);
    expect(formValueOf(DATED).places.every((p) => !('visitedUntil' in p))).toBe(true);
  });
  it('a removed place added again starts empty, end included', () => {
    let v = removeFormPlace(formValueOf(RANGED), { kind: 'country', code: 'FR' });
    v = { ...v, places: [...v.places, { kind: 'country', code: 'FR' }] };
    v = blankStaleDates({ ...v, end: '2027' }, TODAY, true);
    expect(v.places.find((p) => p.code === 'FR')).toEqual({ kind: 'country', code: 'FR', visitedOn: null });
  });
  it('a period change leaving only the END outside blanks BOTH fields, and the range returns when the period admits it again', () => {
    const v = formValueOf(RANGED);
    const cut = blankStaleDates({ ...v, end: '2026' }, TODAY, true);
    expect(shownOf(cut)[2]).toBe('|');
    const back = blankStaleDates({ ...cut, end: '2027' }, TODAY, true);
    expect(shownOf(back)[2]).toBe('2026-12-30|2027-01-03');
    expect(editItemBody(RANGED, back)).toEqual({});
  });
  it('a half-typed period changes nothing', () => {
    const v = formValueOf(RANGED);
    expect(blankStaleDates({ ...v, start: '' }, TODAY, true)).toEqual({ ...v, start: '' });
  });
  it('emptying the start clears the end with it; moving the start onto or past the end drops the end', () => {
    const v = formValueOf(RANGED);
    expect(shownOf(setPlaceDate(v, 0, null))[0]).toBe('|');
    expect(shownOf(setPlaceDate(v, 0, '2026-03-18'))[0]).toBe('2026-03-18|');
    expect(shownOf(setPlaceDate(v, 0, '2026-03-15'))[0]).toBe('2026-03-15|2026-03-18');
    // The dropped end does not come back on the next period change.
    expect(shownOf(blankStaleDates({ ...setPlaceDate(v, 0, null), end: '2027' }, TODAY, true))[0]).toBe('|');
  });
  it('an end equal to the start is a single day (no key)', () => {
    expect('visitedUntil' in setPlaceUntil(formValueOf(RANGED), 0, '2026-03-14').places[0]).toBe(false);
  });
});

// ─── U6 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AV-U6: the form fields (R8, R9)', () => {
  it('"+ to" is offered only on a chip whose start holds a day and that has no end; a ranged chip shows its end field', () => {
    const html = form(RANGED);
    expect(toControls(html).map((b) => attr(b, 'aria-label'))).toEqual(['Add end date, Yosemite']);
    expect(endFields(html).map((f) => attr(f, 'aria-label'))).toEqual([
      'Visit end date, France', 'Visit end date, Japan', 'Visit end date, California', 'Visit end date, Zqtown, France',
    ]);
    expect(endFields(html).map((f) => attr(f, 'value'))).toEqual(['2026-03-18', '2026-04-02', '2027-01-03', '2026-03-16']);
  });
  it('no "+ to" and no end field on a chip with a blank start', () => {
    const html = form(NO_DATES);
    expect(toControls(html)).toEqual([]);
    expect(endFields(html)).toEqual([]);
  });
  it('the end field min is the start day and its max the period bound: year period', () => {
    const [fr] = endFields(form(RANGED));
    expect([attr(fr, 'min'), attr(fr, 'max')]).toEqual(['2026-03-14', '2027-12-31']);
  });
  it('day and month periods bound the end like the start', () => {
    const day = endFields(form({ ...RANGED, precision: 'day', start: '2026-03-10', end: '2026-04-05', places: [RANGED.places[1]], cities: [] }))[0];
    expect([attr(day, 'min'), attr(day, 'max')]).toEqual(['2026-03-28', '2026-04-05']);
    const month = endFields(form({ ...RANGED, precision: 'month', start: '2028-01', end: '2028-02', places: [{ kind: 'country', code: 'FR', visitedOn: '2028-02-01', visitedUntil: '2028-02-03' }], cities: [] }))[0];
    expect([attr(month, 'min'), attr(month, 'max')]).toEqual(['2028-02-01', '2028-02-29']);
  });
  it('an undated item bounds the end by today', () => {
    const f = endFields(form({ ...RANGED, precision: null, start: null, end: null, periodStart: null, periodEnd: null, places: [{ kind: 'country', code: 'FR', visitedOn: '2001-05-04', visitedUntil: '2001-05-08' }], cities: [] }))[0];
    expect([attr(f, 'min'), attr(f, 'max')]).toEqual(['2001-05-04', TODAY]);
  });
  it('every end field and the start fields are 16 px and 44 px tall on a phone', () => {
    for (const f of [...endFields(form(RANGED)), ...startFields(form(RANGED))]) {
      expect(attr(f, 'class')).toContain('text-base sm:text-sm');
      expect(attr(f, 'class')).toContain('min-h-11');
    }
    for (const b of toControls(form(RANGED))) expect(attr(b, 'class')).toContain('min-h-11');
  });
  it('the inline editor source keeps the start name and gives "+ to" and the end field their names, bounds and phone sizes', () => {
    const src = read('components/TripPlacesEdit.tsx');
    expect(src).toContain('aria-label={`Visit date, ${label}`} data-place-date-field=""');
    expect(src).toContain('data-place-date-to="" aria-label={`Add end date, ${label}`}');
    expect(src).toMatch(/min=\{draft\.start\} max=\{bounds\.max\} aria-label=\{`Visit end date, \$\{label\}`\} data-place-date-until=""/);
    expect(src).toContain('{offersRangeEnd(draft) ? (');
    const endInput = src.slice(src.indexOf('data-place-date-until=""'), src.indexOf('/>', src.indexOf('data-place-date-until=""')));
    expect(endInput).toContain('text-base sm:text-sm');
    expect(endInput).toContain('min-h-11');
  });
  it('the inline editor bounds come from the STORED period: max today on an undated item', () => {
    expect(rangeDraftOf('2001-05-04', '2001-05-08')).toEqual({ start: '2001-05-04', end: '2001-05-08', endOpen: true });
    expect(offersRangeEnd(rangeDraftOf('', null))).toBe(false);
    expect(offersRangeEnd(rangeDraftOf('2001-05-04', null))).toBe(true);
    expect(offersRangeEnd(rangeDraftOf('2001-05-04', '2001-05-08'))).toBe(false);
  });
});

// ─── U7 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AV-U7: the Route (R7)', () => {
  const CDG: RouteAirport = { code: 'CDG', name: 'Zq Field', city: 'Zqparis', country: 'FR', lat: 49.009, lon: 2.5541 };
  const FCO: RouteAirport = { code: 'FCO', name: 'Zq Field Two', city: 'Zqrome', country: 'IT', lat: 41.8045, lon: 12.252 };
  const LYON: RoutePoint = { lat: 45.76, lon: 4.84 };
  const trip = {
    places: [{ kind: 'country' as const, code: 'IS', visitedOn: '2087-06-01', visitedUntil: null }],
    cities: [{ name: 'Zqlyon', parentKind: 'country' as const, code: 'FR', source: 'list' as const, visitedOn: '2087-06-02', visitedUntil: '2087-06-09', onList: true }],
  };
  const points = new Map([[cityIdentity(trip.cities[0]), LYON]]);
  const flight: RouteFlight = { id: 1, date: '2087-06-05', origin: CDG, destination: FCO };
  it('a range is ONE stop at its start; a flight dated inside the range does not split it', () => {
    const stops = routeStops(trip, points, [flight]);
    expect(stops.map((s) => (s.kind === 'airport' ? s.code : s.short))).toEqual(['Iceland', 'Zqlyon', 'CDG', 'FCO']);
    expect(stops.filter((s) => s.short === 'Zqlyon')).toHaveLength(1);
  });
  it('the stop keeps visitedOn as the start and labels the range', () => {
    const stop = routeStops(trip, points, [flight]).find((s) => s.short === 'Zqlyon');
    expect([stop?.visitedOn, stop?.visitedUntil, stop?.dateLabel]).toEqual(['2087-06-02', '2087-06-09', '2–9 Jun 2087']);
  });
  it('a stop without a range carries no visitedUntil key, and a flight on the start day still goes first', () => {
    const stops = routeStops(trip, points, [{ ...flight, date: '2087-06-02' }]);
    expect(stops.map((s) => (s.kind === 'airport' ? s.code : s.short))).toEqual(['Iceland', 'CDG', 'FCO', 'Zqlyon']);
    expect('visitedUntil' in stops[0]).toBe(false);
  });
});

// ─── U8 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AV-U8: tooltips print the range (R11)', () => {
  const counts = { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 };
  const PM: PlaceMember[] = [{ id: 1, displayName: 'ZQTR Ann', pinColor: 'blue', counts }, { id: 2, displayName: 'ZQTR Bob', pinColor: 'orange', counts }];
  const base = { went: false, needsConfirm: false, cities: [] } as const;
  const ITEMS: TravelMapItem[] = [
    { ...base, id: 1, periodStart: '2026-03-01', periodEnd: '2026-04-30', periodLabel: 'Mar – Apr 2026', memberIds: [1],
      places: [{ kind: 'country', code: 'FR', visitedOn: '2026-03-14', visitedUntil: '2026-03-18' }, { kind: 'country', code: 'DE', visitedOn: '2026-03-20', visitedUntil: null }] },
    { ...base, id: 2, periodStart: null, periodEnd: null, periodLabel: 'Date unknown', memberIds: [2],
      places: [{ kind: 'country', code: 'IT', visitedOn: '2001-12-30', visitedUntil: '2002-01-03' }] },
    { ...base, id: 3, periodStart: '2099-01-05', periodEnd: '2099-04-09', periodLabel: 'Jan 5 – Apr 9, 2099', memberIds: [2],
      places: [{ kind: 'park', code: 'yose', visitedOn: '2099-03-28', visitedUntil: '2099-04-02' }] },
  ];
  const map = deriveTravelMap({ today: TODAY, members: PM.map((m) => ({ id: m.id, pinColor: m.pinColor })), items: ITEMS });
  const shown = travelVisits(map.facts);
  const pinTips = (geo: typeof mapWorld) => travelPinTips(layoutPlanPins(geo, shown, travelHollowPins(map.facts, null)), PM, map.facts);
  const said = (t: ReturnType<typeof pinTips>, key: string) => t[key].lines.map((l) => `${l.name}: ${l.detail}`);
  it('a pin tip says the range of a ranged place and the single day of another', () => {
    const t = pinTips(mapWorld);
    expect(said(t, 'country-FR')).toEqual(['ZQTR Ann: Visited 14–18 Mar 2026']);
    expect(said(t, 'country-DE')).toEqual(['ZQTR Ann: Visited 20 Mar 2026']);
  });
  it('an undated item with a ranged place reads Visited <range> across the year line', () => {
    expect(said(pinTips(mapWorld), 'country-IT')).toEqual(['ZQTR Bob: Visited 30 Dec 2001 – 3 Jan 2002']);
  });
  it('a planned park reads Planned <range>', () => {
    expect(said(pinTips(mapUs), 'park-yose')).toEqual(['ZQTR Bob: Planned 28 Mar – 2 Apr 2099']);
  });
  it('an outline tip prints the same text, and its link still names the item', () => {
    const t = outlineTips('world', mapWorld, PM, shown, map.facts, null);
    expect(t['outline-FR'].lines.map((l) => `${l.name}: ${l.detail}`)).toEqual(['ZQTR Ann: Visited 14–18 Mar 2026']);
    expect(t['outline-IT'].lines.map((l) => `${l.name}: ${l.detail}`)).toEqual(['ZQTR Bob: Visited 30 Dec 2001 – 3 Jan 2002']);
    expect(JSON.stringify(t['outline-FR'])).toContain('1');
  });
});

// ─── U9 ──────────────────────────────────────────────────────────────────────────────────────

describe('TR1AV-U9: the inline editor saves once, not on moving between its fields (R8)', () => {
  const group = { contains: (n: never) => (n as unknown) === 'start' || (n as unknown) === 'to' || (n as unknown) === 'end' };
  it('focus moving start to "+ to" to end stays inside and does not save; focus leaving the group, or to nothing, saves', () => {
    expect(blurLeavesEditor(group, 'to')).toBe(false);
    expect(blurLeavesEditor(group, 'end')).toBe(false);
    expect(blurLeavesEditor(group, 'start')).toBe(false);
    expect(blurLeavesEditor(group, 'elsewhere')).toBe(true);
    expect(blurLeavesEditor(group, null)).toBe(true);
    expect(blurLeavesEditor(null, 'end')).toBe(true);
  });
  it('the editor ends once: Enter then its blur, or Esc then unmount, call the handler exactly once', () => {
    const calls: unknown[] = [];
    const finish = onceOnly((x: unknown) => calls.push(x));
    finish({ day: '2026-03-14', until: null });
    finish(undefined);
    expect(calls).toEqual([{ day: '2026-03-14', until: null }]);
  });
  it('Esc (undefined) and an unchanged edit save nothing', () => {
    expect(rangeCommit({ day: '2026-03-14', until: '2026-03-18' }, rangeDraftOf('2026-03-14', '2026-03-18'))).toBeUndefined();
    expect(rangeCommit({ day: null, until: null }, rangeDraftOf(null, null))).toBeUndefined();
  });
  it('emptying the end sends visitedUntil: null; emptying the start sends both null and hides the end', () => {
    const d = rangeDraftOf('2026-03-14', '2026-03-18');
    expect(rangeCommit({ day: '2026-03-14', until: '2026-03-18' }, { ...d, end: '' })).toEqual({ day: '2026-03-14', until: null });
    const cleared = withDraftStart(d, '');
    expect(cleared).toEqual({ start: '', end: '', endOpen: false });
    expect(rangeCommit({ day: '2026-03-14', until: '2026-03-18' }, cleared)).toEqual({ day: null, until: null });
  });
  it('an end equal to the start commits as a single day', () => {
    expect(rangeCommit({ day: '2026-03-14', until: null }, { start: '2026-03-14', end: '2026-03-14', endOpen: true })).toBeUndefined();
  });
  it('the save sends EVERY entry with visitedOn and visitedUntil; an end before the start or outside the period is refused', () => {
    const out = placeDate(RANGED, RANGED.places[3], '2026-03-20', TODAY, '2026-03-22');
    expect(out).toEqual({ kind: 'save', body: { places: [
      { kind: 'country', code: 'FR', visitedOn: '2026-03-14', visitedUntil: '2026-03-18' },
      { kind: 'country', code: 'JP', visitedOn: '2026-03-28', visitedUntil: '2026-04-02' },
      { kind: 'state', code: 'CA', visitedOn: '2026-12-30', visitedUntil: '2027-01-03' },
      { kind: 'park', code: 'yose', visitedOn: '2026-03-20', visitedUntil: '2026-03-22' },
      { kind: 'territory', code: 'AS', visitedOn: null, visitedUntil: null },
    ] } });
    expect(placeDate(RANGED, RANGED.places[3], '2026-03-20', TODAY, '2026-03-19')).toEqual({ kind: 'refused', message: END_BEFORE_START });
    expect(placeDate(RANGED, RANGED.places[3], '2026-03-20', TODAY, '2028-01-01')).toEqual({ kind: 'refused', message: DATE_OUTSIDE });
    expect(cityDate(RANGED, RANGED.cities[0], null, TODAY, null)).toEqual({ kind: 'save', body: { cities: [{ parentKind: 'country', code: 'FR', name: 'Zqtown', visitedOn: null, visitedUntil: null }] } });
  });
  it('a caller stating only the start keeps the end while the start is unchanged and drops it when it moves', () => {
    expect(placeDate(RANGED, RANGED.places[0], '2026-03-14', TODAY)).toEqual({ kind: 'none' });
    const moved = placeDate(RANGED, RANGED.places[0], '2026-03-15', TODAY);
    expect(moved.kind === 'save' ? (moved.body.places as object[])[0] : null).toEqual({ kind: 'country', code: 'FR', visitedOn: '2026-03-15', visitedUntil: null });
  });
  it('the component wires the group blur, the once-only ending, Enter and Esc', () => {
    const src = read('components/TripPlacesEdit.tsx');
    const field = src.slice(src.indexOf('function DateField('), src.indexOf('\n}\n', src.indexOf('function DateField(')));
    expect(field).toContain('onBlur={() => onEditorBlur((fn) => { setTimeout(fn, 0); }, () => group.current, () => document.activeElement, commit)}');
    expect(field).toContain('useRef(onceOnly(onDone))');
    expect(field).toContain('rangeCommit({ day, until }, latest.current)');
    expect(field).toContain("if (e.key === 'Enter') { e.preventDefault(); commit(); }");
    expect(field).toContain("if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(undefined); }");
    // No field saves on its own blur: the only onBlur is the group's.
    expect(field.match(/onBlur=/g)).toHaveLength(1);
  });
});

describe('TR1AV-U9b (G3 B1, N1, N2): Safari and Firefox focus, a start past the end, Enter on "+ to"', () => {
  const src = read('components/TripPlacesEdit.tsx');
  const field = src.slice(src.indexOf('function DateField('), src.indexOf('\n}\n', src.indexOf('function DateField(')));
  const toButton = field.slice(field.indexOf('data-place-date-to=""'), field.indexOf('+ to</button>'));
  const group = { contains: (n: never) => (n as unknown) === 'start' || (n as unknown) === 'end' };
  it('a click on "+ to" in Safari (blur with no relatedTarget, focus back inside a tick later) does not commit', () => {
    let pending: (() => void) | null = null;
    let active: unknown = null; // at blur time Safari reports nothing focused
    const commits: string[] = [];
    onEditorBlur((fn) => { pending = fn; }, () => group, () => active, () => commits.push('commit'));
    expect(commits).toEqual([]); // nothing decided synchronously, unlike the old relatedTarget check
    active = 'end'; // the end field "+ to" revealed has taken the focus
    (pending as unknown as () => void)();
    expect(commits).toEqual([]);
  });
  it('the same blur commits once the focus really left the group', () => {
    let pending: (() => void) | null = null;
    const commits: string[] = [];
    onEditorBlur((fn) => { pending = fn; }, () => group, () => 'elsewhere', () => commits.push('commit'));
    (pending as unknown as () => void)();
    expect(commits).toEqual(['commit']);
  });
  it('the old wiring would have committed on that Safari blur (the control)', () => {
    expect(blurLeavesEditor(group, null)).toBe(true);
    expect(field).not.toContain('e.relatedTarget');
  });
  it('"+ to" cancels its pointerdown and mousedown, so it never takes the focus from the start field', () => {
    let prevented = 0;
    keepFocus({ preventDefault: () => { prevented += 1; } });
    expect(prevented).toBe(1);
    expect(toButton).toContain('onPointerDown={keepFocus} onMouseDown={keepFocus}');
  });
  it('Enter on "+ to" is not the editor\'s (the button reveals the end field); only Escape cancels there', () => {
    expect(rangeToKey('Enter')).toBeNull();
    expect(rangeToKey(' ')).toBeNull();
    expect(rangeToKey('Escape')).toBe('cancel');
    expect(toButton).not.toContain('onKeyDown={keys}');
    expect(toButton).toContain("if (rangeToKey(e.key) === 'cancel')");
    expect(toButton).toContain('onClick={() => setDraft((d) => ({ ...d, endOpen: true }))}');
  });
  it('a start moved onto or past the end drops the end and offers "+ to" again; an earlier start keeps it', () => {
    const d = rangeDraftOf('2026-03-14', '2026-03-18');
    expect(withDraftStart(d, '2026-03-18')).toEqual({ start: '2026-03-18', end: '', endOpen: false });
    expect(withDraftStart(d, '2026-03-20')).toEqual({ start: '2026-03-20', end: '', endOpen: false });
    expect(offersRangeEnd(withDraftStart(d, '2026-03-20'))).toBe(true);
    expect(withDraftStart(d, '2026-03-15')).toEqual({ start: '2026-03-15', end: '2026-03-18', endOpen: true });
    expect(rangeCommit({ day: '2026-03-14', until: '2026-03-18' }, withDraftStart(d, '2026-03-20'))).toEqual({ day: '2026-03-20', until: null });
  });
  it('the Add form chip keeps its range inside its border: the span wraps and the date fields are max-w-full', () => {
    const html = form(RANGED);
    const chips = [...html.matchAll(/<li [^>]*rounded-2xl[\s\S]*?<\/li>/g)].map((m) => m[0]);
    expect(chips.length).toBe(6);
    for (const c of chips) expect(c).toContain('<span class="flex min-w-0 max-w-full flex-wrap items-center gap-1">');
    for (const f of [...startFields(html), ...endFields(html)]) expect(attr(f, 'class')).toContain('max-w-full');
  });
});

// ─── U10 ─────────────────────────────────────────────────────────────────────────────────────

describe('TR1AV-U10: the Apply panel counts entries, not ends (R10)', () => {
  const p = (over: Partial<ReturnType<typeof periodDraftOf>>) => ({ ...periodDraftOf(RANGED), ...over });
  it('a range whose only end falls outside counts once', () => {
    expect(staleDateCount(RANGED, p({ end: '2026', spans: true }), TODAY)).toBe(1);
  });
  it('a range with both ends outside counts once, with every other cleared entry', () => {
    // A day period of 2026-03-15 .. 2026-03-20: France (starts 14), Japan, California go; Yosemite (20) and Zqtown (15-16) stay.
    expect(staleDateCount(RANGED, { dated: true, precision: 'day', start: '2026-03-15', end: '2026-03-20', spans: true }, TODAY)).toBe(3);
  });
  it('kept ranges count zero, and the sentence keeps its TR1u wording', () => {
    expect(staleDateCount(RANGED, p({}), TODAY)).toBe(0);
    expect(staleDateCount(RANGED, p({ start: '2025' }), TODAY)).toBe(0);
    expect(staleDateSentence(1)).toBe('1 visit date will be cleared');
    expect(staleDateSentence(3)).toBe('3 visit dates will be cleared');
  });
  it('making the item undated keeps ranges on or before today (all of them here)', () => {
    expect(staleDateCount(RANGED, p({ dated: false }), TODAY)).toBe(0);
  });
});

describe('TR1AV: no owner trip name or real town in the new test files', () => {
  it('every typed name, member name and item name in them is a fabricated Zq name', () => {
    const files = ['lib/travel/placeRangeUi.test.ts', 'app/api/v1/trips/placeRanges.test.ts', '../../packages/contracts/tripPlaceRanges.test.ts'];
    for (const f of files) {
      const src = read(f);
      const names = [...src.matchAll(/(?:\bname|displayName|city): '([^']+)'/g)].map((m) => m[1]);
      for (const n of names) expect(n, `${f}: ${n}`).toMatch(/^zq/i);
    }
  });
});
