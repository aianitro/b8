// TR1u — the visit date of each place on a travel item, as the pages draw it and as the form sends it
// (plan/tasks/TR1u-place-visit-date/SPEC.md R6, R7, R8; TR1U-U1 to TR1U-U9). Static render and pure functions only, in the
// style of `travelPageUi.test.ts`: no browser, no jsdom, no database. What the server stores and refuses is
// `app/api/v1/trips/placeDates.test.ts`; the predicate and the label format themselves are the contract's
// `packages/contracts/tripPlaceDates.test.ts`.
//
// EVERYTHING IS FABRICATED: members `ZQTR Ann` and `ZQTR Bob`, items `ZQTR1U …`, typed places and towns `Zqville`, `Zqtown`,
// `Zqhamlet`, catalog places only otherwise. No money figure. Days are literals far from any clock (2026 for a past period,
// 2099 for a future one) and `today` is always the literal `2030-06-15`, never a clock.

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
import { stripRegions } from '@/lib/travel/regionsStrip';
import {
  blankStaleDates, createItemBody, editItemBody, formValueOf, itemPlaceLines, placeDateBounds, removeFormPlace, setCityDate,
  setPlaceDate, type TravelItemFormValue,
} from './travelPage';

const TODAY = '2030-06-15';
const WEB = fileURLToPath(new URL('../../', import.meta.url));
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();

const MEMBERS = [
  { id: 1, displayName: 'ZQTR Ann', pinColor: 'blue' as const },
  { id: 2, displayName: 'ZQTR Bob', pinColor: 'orange' as const },
];

/**
 * The T6 fixture: an item with places of every kind (a typed place among them) and two cities, one unresolved, every
 * `visitedOn` null. Its markup was measured on the tree BEFORE any TR1u app edit (EVIDENCE.md, T6) and pinned below.
 */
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
/**
 * SHA-256 of `NO_DATES` rendered by `TripItemHeader`. Measured at HEAD b87a73c before any TR1u edit (T6); re-pinned ONCE by
 * TR1w (plan/tasks/TR1w-trip-inline-edit/SPEC.md, "Must change"), whose inline controls (the name, dates and note buttons,
 * the member chips, the icon-only place controls, "+ Add place", the More menu) necessarily change the head's markup. The
 * TR1U-U1 tests after this one, TR1U-U2's lines and TR1U-U3's byte-equal date span are unchanged, so the visible text and
 * spans of an item with no dates are proven the same.
 */
// TR1aw re-pin (plan/tasks/TR1aw-trip-mode/EVIDENCE.md): the head now holds the Trip type control (R11); with that control
// cut out the markup equals the value pinned before (measured and recorded there).
// Trip type icon switch re-pin (owner 2027-01-01): only the Trip type radiogroup changed; cut out, the bytes equal the TR1aw values.
// Trip type moved under Who went (owner 2027-01-01): a pure move of the mode block (plus mt-2 to mt-3), re-pinned.
const T6_SHA = '8c26f8556bd1d9dc444b9dbb89f07cefb77c9efc5fc310c110097be3e9aa2fdb';

/** The same item with dates: a later-sorting place on an earlier day, an undated place between dated ones, ties, a city first. */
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

const header = (trip: TripDetail) => stripRegions(renderToStaticMarkup(createElement(TripItemHeader, { trip, members: MEMBERS, today: TODAY })));
const form = (trip: TripDetail | null) => renderToStaticMarkup(createElement(TripItemForm, { item: trip, members: MEMBERS, today: TODAY, onDone: () => {} }));
/** The `<ul data-item-places>` of a rendered header. */
const placesList = (html: string) => html.match(/<ul data-item-places=""[\s\S]*?<\/ul>/)?.[0] ?? '';
/** Each line of the Places list as `label | date` (the date '' when the line has none). */
const lines = (html: string) => [...placesList(html).matchAll(/<li [^>]*>([\s\S]*?)<\/li>/g)].map((m) => {
  const date = m[1].match(/<span data-item-place-date=""[^>]*>([^<]*)<\/span>/)?.[1] ?? '';
  return `${textOf(m[1].replace(/<span data-item-place-date=""[^>]*>[^<]*<\/span>/, ''))} | ${date}`;
});
/** Every date field of a rendered form as its attributes. */
const dateFields = (html: string) => [...html.matchAll(/<input type="date" data-place-date=""[^>]*>/g)].map((m) => m[0]);
const attr = (tag: string, name: string) => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1];

describe('TR1U-U1: an item with no dates renders as before, byte for byte', () => {
  it('equals the T6 hash measured before any edit', () => {
    // TR1ag (plan/tasks/TR1ag-trip-cover-photo/SPEC.md, GATES.md): an item with no cover photo now carries exactly one
    // "Add cover photo" button and its hidden file input beside ⋯, which the spec adds on purpose. Both are cut out before
    // hashing, so the SAME pinned hash proves everything else in the head is still byte for byte what it was.
    const html = header(NO_DATES);
    const add = html.match(/<button type="button" data-cover-add=""[\s\S]*?<\/button>/g) ?? [];
    const file = html.match(/<input type="file"[^>]*\/>/g) ?? [];
    expect([add.length, file.length]).toEqual([1, 1]);
    // TR1ai2 (owner 2026-12-31): a town in a US state reads "Zqhamlet, CA" on the trip page. Put the old label back before
    // hashing, so the SAME pinned hash proves that label is the only change.
    expect(html).toContain('Zqhamlet, CA');
    // TR1am (plan/tasks/TR1am-city-list-toggle/SPEC.md R6): each of the two city lines now carries one list toggle (an eye),
    // which the spec adds on purpose. Both are cut out before hashing, so the SAME pinned hash proves the rest of each line
    // is unchanged.
    const eyes = html.match(/<button type="button" data-city-list-toggle=""[\s\S]*?<\/button>/g) ?? [];
    expect(eyes.length).toBe(2);
    const rest = eyes.reduce((h, eye) => h.replace(eye, ''), html.replace(add[0] ?? '', '').replace(file[0] ?? '', '')).replaceAll('Zqhamlet, CA', 'Zqhamlet, California');
    expect(createHash('sha256').update(rest).digest('hex')).toBe(T6_SHA);
  });
  it('has no date span and no placeholder', () => {
    const html = header(NO_DATES);
    expect(html).not.toContain('data-item-place-date');
    expect(textOf(placesList(html))).not.toMatch(/—|Date unknown|null|undefined/);
  });
  it('an item whose response omits the key (an older fixture) renders the same markup', () => {
    const bare: TripDetail = {
      ...NO_DATES,
      places: NO_DATES.places.map(({ visitedOn: _v, ...p }) => p),
      cities: NO_DATES.cities.map(({ visitedOn: _v, ...c }) => c),
    };
    expect(header(bare)).toBe(header(NO_DATES));
  });
});

describe('TR1U-U2: the Places list order (R7)', () => {
  it('lists dated lines first by date, ties in the old order (a place before a city), undated after in the old order', () => {
    expect(lines(header(DATED))).toEqual([
      '🇫🇷 Zqtown, France | 11 Mar 2026',
      '🇯🇵 Zqville, Japan | 12 Mar 2026',
      'California | 12 Mar 2026',
      '🇫🇷 France | 14 Mar 2026',
      '🇺🇸 Zqhamlet, CA (No pin of its own) | 14 Mar 2026',
      '🇦🇸 American Samoa | 20 Mar 2026',
      '🇯🇵 Japan | ',
      'Yosemite | ',
    ]);
  });
  it('itemPlaceLines keeps the response order exactly when nothing is dated', () => {
    const order = itemPlaceLines(NO_DATES).map((l) => (l.type === 'place' ? `${l.place.kind}:${l.place.code}:${l.place.name ?? ''}` : `city:${l.city.name}`));
    expect(order).toEqual(['country:FR:', 'country:JP:', 'country:JP:Zqville', 'state:CA:', 'park:yose:', 'territory:AS:', 'city:Zqtown', 'city:Zqhamlet']);
  });
  it('is stable for two places on one date, and treats an empty text as no date', () => {
    const trip = { places: [{ kind: 'country' as const, code: 'DE', visitedOn: '2026-03-12' }, { kind: 'country' as const, code: 'FR', visitedOn: '' }, { kind: 'country' as const, code: 'IT', visitedOn: '2026-03-12' }], cities: [] };
    expect(itemPlaceLines(trip).map((l) => (l.type === 'place' ? l.place.code : ''))).toEqual(['DE', 'IT', 'FR']);
  });
});

describe('TR1U-U3: the date span (R7, A0a Q6)', () => {
  it('reads day-first, no leading zero, no comma, beside its label', () => {
    const html = header({ ...NO_DATES, places: [{ kind: 'country', code: 'FR', visitedOn: '2027-12-05' }], cities: [] });
    expect(html).toContain('<span data-item-place-date="" class="shrink-0 whitespace-nowrap text-xs leading-5 text-gray-500">5 Dec 2027</span>');
    for (const wrong of ['Dec 5, 2027', '05 Dec 2027', '2027-12-05', '5 December 2027', '05/12/2027']) expect(html).not.toContain(wrong);
  });
  it('is absent on the undated lines of a dated list', () => {
    const html = header(DATED);
    expect((placesList(html).match(/data-item-place-date/g) ?? []).length).toBe(6);
  });
});

describe('TR1U-U4: the date fields of the form (R6)', () => {
  it('has one date field per place chip and per city chip, 16 px and 44 px tall on a phone, named after its place', () => {
    const fields = dateFields(form(DATED));
    expect(fields).toHaveLength(8);
    for (const f of fields) {
      expect(attr(f, 'class')).toContain('text-base sm:text-sm');
      expect(attr(f, 'class')).toContain('min-h-11');
      expect(attr(f, 'class')).toContain('sm:min-h-0');
    }
    expect(fields.map((f) => attr(f, 'aria-label'))).toEqual([
      'Visit date, France (optional)', 'Visit date, Japan (optional)', 'Visit date, Zqville, Japan (optional)',
      'Visit date, California (optional)', 'Visit date, Yosemite (optional)', 'Visit date, American Samoa (optional)',
      'Visit date, Zqtown, France (optional)', 'Visit date, Zqhamlet, California (optional)',
    ]);
    expect(fields.map((f) => attr(f, 'value'))).toEqual(['2026-03-14', '', '2026-03-12', '2026-03-12', '', '2026-03-20', '2026-03-11', '2026-03-14']);
  });
  it('bounds a day period by its first and last day', () => {
    const [f] = dateFields(form(DATED));
    expect([attr(f, 'min'), attr(f, 'max')]).toEqual(['2026-03-10', '2026-03-20']);
  });
  it('expands a month period to its first and last day (leap year honoured)', () => {
    const [f] = dateFields(form({ ...DATED, precision: 'month', start: '2028-01', end: '2028-02' }));
    expect([attr(f, 'min'), attr(f, 'max')]).toEqual(['2028-01-01', '2028-02-29']);
    const [g] = dateFields(form({ ...DATED, precision: 'month', start: '2026-03', end: '2026-03' }));
    expect([attr(g, 'min'), attr(g, 'max')]).toEqual(['2026-03-01', '2026-03-31']);
  });
  it('expands a year period to 1 January and 31 December', () => {
    const [f] = dateFields(form({ ...DATED, precision: 'year', start: '2026', end: '2027' }));
    expect([attr(f, 'min'), attr(f, 'max')]).toEqual(['2026-01-01', '2027-12-31']);
  });
  it('gives an undated item no min and today as max (the prop, never a clock)', () => {
    const [f] = dateFields(form({ ...DATED, precision: null, start: null, end: null }));
    expect(attr(f, 'min')).toBeUndefined();
    expect(attr(f, 'max')).toBe(TODAY);
  });
  it('placeDateBounds follows the period as typed, and is blank while the start is blank or the period half typed', () => {
    const v = formValueOf(null);
    expect(placeDateBounds(v, TODAY)).toEqual({});
    expect(placeDateBounds({ ...v, precision: 'year', start: '202' }, TODAY)).toEqual({});
    expect(placeDateBounds({ ...v, precision: 'month', start: '2026-03' }, TODAY)).toEqual({ min: '2026-03-01', max: '2026-03-31' });
    expect(placeDateBounds({ ...v, precision: 'day', start: '2026-03-10', end: '' }, TODAY)).toEqual({ min: '2026-03-10', max: '2026-03-10' });
    expect(placeDateBounds({ ...v, dated: false }, TODAY)).toEqual({ max: TODAY });
  });
});

describe('TR1U-U5: the request bodies (R6)', () => {
  const add = (over: Partial<TravelItemFormValue>) => createItemBody({ ...formValueOf(null), name: 'ZQTR1U New', precision: 'year', start: '2026', ...over });
  it('a Create with no date anywhere carries no visitedOn key', () => {
    const body = add({ places: [{ kind: 'country', code: 'FR' }, { kind: 'state', code: 'CA', visitedOn: null }], cities: [{ name: 'Zqtown', parentKind: 'country', code: 'FR' }] });
    expect(body.places).toEqual([{ kind: 'country', code: 'FR' }, { kind: 'state', code: 'CA' }]);
    expect(body.cities).toEqual([{ parentKind: 'country', code: 'FR', name: 'Zqtown' }]);
  });
  it('a Create sends visitedOn only on a place or city that has one', () => {
    const body = add({
      places: [{ kind: 'country', code: 'FR', visitedOn: '2026-05-04' }, { kind: 'country', code: 'JP', visitedOn: '' }],
      cities: [{ name: 'Zqtown', parentKind: 'country', code: 'FR', visitedOn: '2026-05-05' }, { name: 'Zqville', parentKind: 'state', code: 'CA', listKey: 's:CA:1:1' }],
    });
    expect(body.places).toEqual([{ kind: 'country', code: 'FR', visitedOn: '2026-05-04' }, { kind: 'country', code: 'JP' }]);
    expect(body.cities).toEqual([{ parentKind: 'country', code: 'FR', name: 'Zqtown', visitedOn: '2026-05-05' }, { listKey: 's:CA:1:1' }]);
  });
  it('an untouched Edit sends {}', () => {
    expect(editItemBody(DATED, formValueOf(DATED))).toEqual({});
    expect(editItemBody(NO_DATES, formValueOf(NO_DATES))).toEqual({});
  });
  it('a date-only change sends the whole list with visitedOn on every entry, and leaves the other list out', () => {
    const v = formValueOf(DATED);
    const body = editItemBody(DATED, { ...v, places: v.places.map((p) => (p.code === 'JP' && p.name === undefined ? { ...p, visitedOn: '2026-03-15' } : p)) });
    expect(Object.keys(body)).toEqual(['places']);
    expect(body.places).toEqual([
      { kind: 'country', code: 'FR', visitedOn: '2026-03-14', visitedUntil: null },
      { kind: 'country', code: 'JP', visitedOn: '2026-03-15', visitedUntil: null },
      { kind: 'country', code: 'JP', name: 'Zqville', visitedOn: '2026-03-12', visitedUntil: null },
      { kind: 'state', code: 'CA', visitedOn: '2026-03-12', visitedUntil: null },
      { kind: 'park', code: 'yose', visitedOn: null, visitedUntil: null },
      { kind: 'territory', code: 'AS', visitedOn: '2026-03-20', visitedUntil: null },
    ]);
  });
  it('a cleared date is sent as null, never as an empty text', () => {
    const v = formValueOf(DATED);
    const body = editItemBody(DATED, { ...v, cities: v.cities.map((c) => (c.name === 'Zqtown' ? { ...c, visitedOn: null } : c)) });
    expect(Object.keys(body)).toEqual(['cities']);
    expect(body.cities).toEqual([
      { parentKind: 'country', code: 'FR', name: 'Zqtown', visitedOn: null, visitedUntil: null },
      { parentKind: 'state', code: 'CA', name: 'Zqhamlet', visitedOn: '2026-03-14', visitedUntil: null },
    ]);
  });
  it('a period-only change sends no list', () => {
    const body = editItemBody(DATED, { ...formValueOf(DATED), start: '2026-03-12' });
    expect(body).toEqual({ precision: 'day', start: '2026-03-12', end: '2026-03-20' });
  });
  it('an added place sends the list with every stored date restated and null on the new place', () => {
    const v = formValueOf(NO_DATES);
    const body = editItemBody(NO_DATES, { ...v, places: [...v.places, { kind: 'country', code: 'DE' }] });
    expect((body.places as { visitedOn?: unknown }[]).every((p) => 'visitedOn' in p && p.visitedOn === null)).toBe(true);
  });
});

describe('TR1U-U6: the form state (R6)', () => {
  it('formValueOf carries each stored date into its field', () => {
    const v = formValueOf(DATED);
    expect(v.places.map((p) => p.visitedOn)).toEqual(['2026-03-14', null, '2026-03-12', '2026-03-12', null, '2026-03-20']);
    expect(v.cities.map((c) => c.visitedOn)).toEqual(['2026-03-11', '2026-03-14']);
  });
  it('a place removed and added again starts with no date', () => {
    const v = formValueOf(DATED);
    const readded = { ...v, places: [...v.places.filter((p) => p.code !== 'FR'), { kind: 'country' as const, code: 'FR' }] };
    const body = editItemBody(DATED, readded);
    expect((body.places as { code: string; visitedOn?: string | null }[]).find((p) => p.code === 'FR')?.visitedOn).toBeNull();
  });
  it('a period change blanks exactly the dates the new period no longer admits, places and cities alike', () => {
    const v = formValueOf(DATED);
    const moved = blankStaleDates({ ...v, start: '2026-03-12', end: '2026-03-14' }, TODAY);
    expect(moved.places.map((p) => p.visitedOn)).toEqual(['2026-03-14', null, '2026-03-12', '2026-03-12', null, null]);
    expect(moved.cities.map((c) => c.visitedOn)).toEqual([null, '2026-03-14']);
  });
  it('a month or year period keeps its first and last day', () => {
    const base = { ...formValueOf(null), places: [{ kind: 'country' as const, code: 'FR', visitedOn: '2026-03-01' }, { kind: 'country' as const, code: 'DE', visitedOn: '2026-03-31' }, { kind: 'country' as const, code: 'IT', visitedOn: '2026-04-01' }] };
    expect(blankStaleDates({ ...base, precision: 'month', start: '2026-03', end: '' }, TODAY).places.map((p) => p.visitedOn)).toEqual(['2026-03-01', '2026-03-31', null]);
    expect(blankStaleDates({ ...base, precision: 'year', start: '2026', end: '' }, TODAY).places.map((p) => p.visitedOn)).toEqual(['2026-03-01', '2026-03-31', '2026-04-01']);
  });
  it('switching to No date blanks only the dates after today', () => {
    const base = { ...formValueOf(null), places: [{ kind: 'country' as const, code: 'FR', visitedOn: TODAY }, { kind: 'country' as const, code: 'DE', visitedOn: '2030-06-16' }, { kind: 'country' as const, code: 'IT', visitedOn: '2001-02-28' }] };
    expect(blankStaleDates({ ...base, dated: false }, TODAY).places.map((p) => p.visitedOn)).toEqual([TODAY, null, '2001-02-28']);
  });
  it('an incomplete period blanks nothing yet', () => {
    const v = formValueOf(DATED);
    expect(blankStaleDates({ ...v, precision: 'year', start: '', end: '' }, TODAY)).toEqual({ ...v, precision: 'year', start: '', end: '' });
    expect(blankStaleDates({ ...v, precision: 'year', start: '20', end: '' }, TODAY).places.map((p) => p.visitedOn)).toEqual(v.places.map((p) => p.visitedOn));
  });
  it('an Edit that moves the period away from a stored date and adds a place sends null for that date, not the old text', () => {
    const v = formValueOf(DATED);
    const moved = blankStaleDates({ ...v, start: '2026-04-01', end: '2026-04-05' }, TODAY);
    const body = editItemBody(DATED, { ...moved, places: [...moved.places, { kind: 'country', code: 'DE' }] });
    expect(body.precision).toBe('day');
    expect((body.places as { visitedOn?: string | null }[]).every((p) => p.visitedOn === null)).toBe(true);
    expect((body.cities as { visitedOn?: string | null }[]).every((c) => c.visitedOn === null)).toBe(true);
  });
});

describe('TR1U-U6 (G3 B1): a half-finished period edit never loses a date the period admits again', () => {
  /** Month 2026-03 to 2026-05 with France on 10 April and a town on 20 May; opened in Edit, its To field shown. */
  const MONTHS: TripDetail = {
    ...NO_DATES, precision: 'month', start: '2026-03', end: '2026-05', periodStart: '2026-03-01', periodEnd: '2026-05-31',
    places: [{ kind: 'country', code: 'FR', visitedOn: '2026-04-10' }, { kind: 'country', code: 'DE', visitedOn: null }],
    cities: [{ name: 'Zqtown', parentKind: 'country', code: 'FR', source: 'geocoded', visitedOn: '2026-05-20', onList: true }],
  };
  const shown = (v: TravelItemFormValue) => [...v.places.map((p) => p.visitedOn ?? null), ...v.cities.map((c) => c.visitedOn ?? null)];

  it('(a) month To year backspaced then retyped: nothing blanks while To is open and blank, and the body sends no list', () => {
    const v = formValueOf(MONTHS);
    // The To year loses a digit: MonthField sends '' and the To field is still shown (endOpen).
    const half = blankStaleDates({ ...v, end: '' }, TODAY, true);
    expect(shown(half)).toEqual(['2026-04-10', null, '2026-05-20']);
    expect(placeDateBounds({ ...v, end: '' }, TODAY, true)).toEqual({});
    const back = blankStaleDates({ ...half, end: '2026-05' }, TODAY, true);
    expect(shown(back)).toEqual(['2026-04-10', null, '2026-05-20']);
    expect(editItemBody(MONTHS, back)).toEqual({});
  });
  it('(a, collapsed) even when a blank To reads as one month, the hidden dates return once the period admits them', () => {
    const v = formValueOf(MONTHS);
    const collapsed = blankStaleDates({ ...v, end: '' }, TODAY, false);
    expect(shown(collapsed)).toEqual([null, null, null]);
    const back = blankStaleDates({ ...collapsed, end: '2026-05' }, TODAY, true);
    expect(shown(back)).toEqual(['2026-04-10', null, '2026-05-20']);
    expect(editItemBody(MONTHS, back)).toEqual({});
  });
  it('(b) a day To segment cleared then retyped restores the date and sends nothing', () => {
    const item: TripDetail = { ...DATED, places: [{ kind: 'country', code: 'FR', visitedOn: '2026-03-13' }], cities: [] };
    const v = formValueOf(item);
    const cleared = blankStaleDates({ ...v, end: '' }, TODAY, true);
    expect(shown(cleared)).toEqual([null]);
    const back = blankStaleDates({ ...cleared, end: '2026-03-20' }, TODAY, true);
    expect(shown(back)).toEqual(['2026-03-13']);
    expect(editItemBody(item, back)).toEqual({});
  });
  it('(c) No date ticked then unticked on an Upcoming item restores its future dates', () => {
    const item: TripDetail = {
      ...NO_DATES, precision: 'day', start: '2099-01-05', end: '2099-01-09', periodStart: '2099-01-05', periodEnd: '2099-01-09', tab: 'upcoming',
      went: false, places: [{ kind: 'country', code: 'FR', visitedOn: '2099-01-07' }], cities: [{ name: 'Zqtown', parentKind: 'country', code: 'FR', source: 'geocoded', visitedOn: '2099-01-08', onList: true }],
    };
    const v = formValueOf(item);
    const ticked = blankStaleDates({ ...v, dated: false }, TODAY, true);
    expect(shown(ticked)).toEqual([null, null]);
    const unticked = blankStaleDates({ ...ticked, dated: true }, TODAY, true);
    expect(shown(unticked)).toEqual(['2099-01-07', '2099-01-08']);
    expect(editItemBody(item, unticked)).toEqual({});
  });
  it('(d) a period genuinely narrowed still blanks at once and the body sends null for that date', () => {
    const v = formValueOf(MONTHS);
    const narrowed = blankStaleDates({ ...v, end: '2026-04' }, TODAY, true);
    expect(shown(narrowed)).toEqual(['2026-04-10', null, null]);
    expect(editItemBody(MONTHS, narrowed)).toEqual({
      precision: 'month', start: '2026-03', end: '2026-04',
      cities: [{ parentKind: 'country', code: 'FR', name: 'Zqtown', visitedOn: null, visitedUntil: null }],
    });
  });
  it('a date the user cleared, and a place removed and added again, stay empty across later period changes', () => {
    let v = setCityDate(formValueOf(MONTHS), 0, null);
    v = removeFormPlace(v, { kind: 'country', code: 'FR' });
    v = { ...v, places: [...v.places, { kind: 'country', code: 'FR' }] };
    v = blankStaleDates({ ...v, end: '2026-04' }, TODAY, true);
    v = blankStaleDates({ ...v, end: '2026-05' }, TODAY, true);
    expect(shown(v)).toEqual([null, null, null]);
    expect(Object.keys(v.dateSource)).toEqual([]);
  });
  it('a date typed while the period hides it becomes the source the next period change judges', () => {
    let v = blankStaleDates({ ...formValueOf(MONTHS), end: '2026-04' }, TODAY, true);
    v = setPlaceDate(v, 1, '2026-04-02');
    v = blankStaleDates({ ...v, start: '2026-04' }, TODAY, true);
    expect(shown(v)).toEqual(['2026-04-10', '2026-04-02', null]);
    v = blankStaleDates({ ...v, end: '2026-05' }, TODAY, true);
    expect(shown(v)).toEqual(['2026-04-10', '2026-04-02', '2026-05-20']);
  });
});

describe('TR1U-U7: tooltips print the place date (R8)', () => {
  const counts = { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 };
  const PM: PlaceMember[] = [{ id: 1, displayName: 'ZQTR Ann', pinColor: 'blue', counts }, { id: 2, displayName: 'ZQTR Bob', pinColor: 'orange', counts }];
  const base = { went: false, needsConfirm: false, cities: [] } as const;
  const ITEMS: TravelMapItem[] = [
    // A dated past item: France with its own date, Germany without one.
    { ...base, id: 1, periodStart: '2026-03-01', periodEnd: '2026-03-31', periodLabel: 'Mar 2026', memberIds: [1],
      places: [{ kind: 'country', code: 'FR', visitedOn: '2026-03-14' }, { kind: 'country', code: 'DE', visitedOn: null }] },
    // An undated item: Italy dated, Spain bare.
    { ...base, id: 2, periodStart: null, periodEnd: null, periodLabel: 'Date unknown', memberIds: [2],
      places: [{ kind: 'country', code: 'IT', visitedOn: '2001-02-28' }, { kind: 'country', code: 'ES', visitedOn: null }] },
    // An Upcoming item with a dated park.
    { ...base, id: 3, periodStart: '2099-01-05', periodEnd: '2099-01-09', periodLabel: 'Jan 5 – 9, 2099', memberIds: [2],
      places: [{ kind: 'park', code: 'yose', visitedOn: '2099-01-07' }] },
  ];
  const map = deriveTravelMap({ today: TODAY, members: PM.map((m) => ({ id: m.id, pinColor: m.pinColor })), items: ITEMS });
  const shown = travelVisits(map.facts);
  const pinTips = (geo: typeof mapWorld) => travelPinTips(layoutPlanPins(geo, shown, travelHollowPins(map.facts, null)), PM, map.facts);
  const said = (t: ReturnType<typeof pinTips>, key: string) => t[key].lines.map((l) => `${l.name}: ${l.detail}`);

  it('a pin tip says the place date for a dated place and the period label for an undated one', () => {
    const t = pinTips(mapWorld);
    expect(said(t, 'country-FR')).toEqual(['ZQTR Ann: Visited 14 Mar 2026']);
    expect(said(t, 'country-DE')).toEqual(['ZQTR Ann: Visited Mar 2026']);
  });
  it('an undated item with a dated place reads Visited <date>; its bare place stays bare Visited', () => {
    const t = pinTips(mapWorld);
    expect(said(t, 'country-IT')).toEqual(['ZQTR Bob: Visited 28 Feb 2001']);
    expect(said(t, 'country-ES')).toEqual(['ZQTR Bob: Visited']);
  });
  it('a planned park reads Planned <date>', () => {
    expect(said(pinTips(mapUs), 'park-yose')).toEqual(['ZQTR Bob: Planned 7 Jan 2099']);
  });
  it('an outline tip prints the same text', () => {
    const t = outlineTips('world', mapWorld, PM, shown, map.facts, null);
    expect(t['outline-FR'].lines.map((l) => `${l.name}: ${l.detail}`)).toEqual(['ZQTR Ann: Visited 14 Mar 2026']);
    expect(t['outline-DE'].lines.map((l) => `${l.name}: ${l.detail}`)).toEqual(['ZQTR Ann: Visited Mar 2026']);
    expect(t['outline-IT'].lines.map((l) => `${l.name}: ${l.detail}`)).toEqual(['ZQTR Bob: Visited 28 Feb 2001']);
  });
});

describe('TR1U-U8: no placeholder text anywhere new', () => {
  it('the page list, the form fields and the tips never say a dash, null, undefined or Date unknown for a date', () => {
    const page = textOf(placesList(header(DATED)));
    expect(page).not.toMatch(/—|\bnull\b|\bundefined\b|Date unknown/);
    for (const f of dateFields(form(DATED))) expect(f).not.toMatch(/value="(null|undefined|—)"/);
    for (const f of dateFields(form(NO_DATES))) expect(attr(f, 'value')).toBe('');
  });
});

describe('TR1U-U9: no owner trip name or real town in the new test files', () => {
  it('every typed name, member name and item name in them is a fabricated Zq name', () => {
    const files = [
      'lib/travel/placeDateUi.test.ts', 'app/api/v1/trips/placeDates.test.ts', '../../packages/contracts/tripPlaceDates.test.ts',
    ];
    for (const f of files) {
      const src = readFileSync(join(WEB, f), 'utf8');
      const names = [...src.matchAll(/(?:\bname|displayName): '([^']+)'/g)].map((m) => m[1]);
      for (const n of names) expect(n, `${f}: ${n}`).toMatch(/^zq/i);
    }
  });
});
