// TR1am (plan/tasks/TR1am-city-list-toggle/SPEC.md, acceptance #6, negative controls 6 to 19) — choosing which cities the
// /travel list names. Static render (`renderToStaticMarkup`, the pattern of `coverUi.test.ts` and `newPlacesUi.test.ts`),
// pure functions and source scans only: no browser, no jsdom, no database. The route and the store are
// `app/api/v1/trips/cityList.test.ts`; the taps themselves, 390 px and the failure path in a real browser are the probe's.
//
// EVERYTHING IS FABRICATED: members `ZQ1AM Ann` and `ZQ1AM Bob`, items `ZQ1AM …`, towns `Zqville`, `Zqburg`, `Zqtown`,
// catalog codes otherwise, made-up ids, days far from any clock. No money figure.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { TripDetail, TripSummary } from '@b8/contracts/trips';
import type { TripCity } from '@b8/contracts/travelCities';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), usePathname: () => '/travel' }));

import TripItemsList, { placesGroups, placesLine, placesLines } from '@/components/TripItemsList';
import TripPlacesEdit, { CITY_LIST_FAILED } from '@/components/TripPlacesEdit';
import { cityListBody, cityAdd, cityDate, cityRemove, cityUndo, placeRemove, withCityOnList } from './inlineEdit';
import { createItemBody, editItemBody, formValueOf, groupForTab } from './travelPage';
import { newPlacesForDraft, type NewPlaceDraft, type NewPlaceItem } from './newPlaces';

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, (_m, lead: string) => lead);
const count = (s: string, needle: string) => s.split(needle).length - 1;
const flag = (cc: string) => String.fromCodePoint(...[...cc].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
const TODAY = '2030-06-15';

const MEMBERS = [{ id: 1, displayName: 'ZQ1AM Ann', pinColor: 'blue' as const }];

const ZQVILLE: TripCity = { name: 'Zqville', parentKind: 'country', code: 'FR', source: 'unresolved', visitedOn: null, onList: true };
const ZQBURG: TripCity = { name: 'Zqburg', parentKind: 'state', code: 'CA', source: 'unresolved', visitedOn: null, onList: true };
const hidden = (c: TripCity): TripCity => ({ ...c, onList: false });

/** The T7 fixture (SPEC.md T7): every kind of place line, a typed place, two shown cities, one member. */
const T7_ROW: TripSummary = {
  id: 71, name: 'ZQ1AM Item', note: null, precision: 'month', start: '2019-04', end: '2019-04',
  periodStart: '2019-04-01', periodEnd: '2019-04-30', periodLabel: 'April 2019', spansTwoYears: false, tab: 'past',
  went: true, needsConfirm: false,
  places: [{ kind: 'country', code: 'FR' }, { kind: 'state', code: 'CA' }, { kind: 'park', code: 'yose' }, { kind: 'state', code: 'IL', name: 'Zqtown' }],
  cities: [ZQVILLE, ZQBURG],
  memberIds: [1],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion: null, lineCount: 0,
  coverFocus: null, mode: null, departureAirport: null,
};
/**
 * `TripItemsList` of `[T7_ROW]`, rendered on the tree BEFORE any TR1am app edit (EVIDENCE.md, T7: HEAD 57c5d5b, SHA-256
 * below). Negative control 10: a row with no hidden city is byte for byte what it was.
 */
// Re-pinned 2027-01-01 (states implied by cities): the typed Zqtown, IL now also lists Illinois on the States line.
const T7_SHA = '2158059ab11c7efbf8e225fff53d22e76ca240d373a571d3a918665b5e0eba5c';
const T7_MARKUP = '<div data-items="past"><ul class="flex flex-col gap-3"><li data-trip-id="71" style="--flip:0" class="min-w-0 rounded-xl border border-gray-200 p-4 hover:bg-gray-50 group-data-[sort=flipped]/sort:[order:var(--flip)]"><div class="flex min-w-0 items-start gap-3"><div class="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-4"><span data-item-period="" class="block min-w-0 break-words text-sm text-gray-500 sm:w-40 sm:shrink-0">April 2019</span><div class="min-w-0 flex-1"><a data-item-link="71" class="min-w-0 break-words font-medium text-gray-900 hover:text-blue-600" href="/travel/71">ZQ1AM Item</a><div data-item-places="" class="min-w-0 break-words mt-1 text-sm text-gray-600"><p data-item-places-line="">🇫🇷 France</p><p data-item-places-line=""><span><span class="whitespace-nowrap"><svg data-state-shape="" aria-hidden="true" width="16" height="12" viewBox="0 0 19 32" class="mr-1 inline-block align-[-1px] text-slate-500"><path d="M2 0L10.5 2.5L8.5 11.5L18 25.5L18.5 28L17.5 28.5L17.5 29.5L16.5 30.5L17 30.5L16.5 31L17 31L17 32L10.5 31.5L10.5 29.5L9 27L8.5 27.5L8 26L7 26L6 24.5L3.5 23.5L4 21.5L3.5 21.5L3 19L2 18L2.5 15.5L2.5 16L1.5 15L2 13L2.5 14.5L2.5 12L2 12L2 13L1 12L1.5 11.5L1 11.5L1.5 11.5L0 9L0.5 9L0 4L1 3.5L2 0Z" fill="currentColor"></path></svg>California</span></span><span>, <span class="whitespace-nowrap"><svg data-state-shape="" aria-hidden="true" width="16" height="12" viewBox="0 0 18 32" class="mr-1 inline-block align-[-1px] text-slate-500"><path d="M0.5 13L0.5 12L2 10.5L1.5 7L4 6.5L5.5 3.5L5 3.5L5 2.5L4 2.5L4 1.5L3 0.5L15 0L14.5 1L15.5 2L16 4L16.5 4L17.5 16L17 19.5L18 20L17.5 20.5L18 21.5L17.5 21.5L17.5 22.5L16 24.5L16.5 25L16 25L16.5 25L16 26.5L15.5 26.5L16 26.5L15.5 27.5L16 29L15 29L15 29.5L14.5 29L14 30L14.5 31L12 30.5L11.5 32L9.5 30.5L10 30L9.5 28.5L10 28.5L5.5 25L5.5 24L6.5 23L6 22.5L6.5 21.5L6 21L4.5 21.5L3.5 19L0.5 17L1 16.5L0.5 16.5L0 15L0 13Z" fill="currentColor"></path></svg>Illinois</span></span></p><p data-item-places-line="">Zqtown, IL, 🇫🇷 Zqville, France, 🇺🇸 Zqburg, CA</p><p data-item-places-line=""><span><span class="whitespace-nowrap"><svg data-park-tree="" aria-hidden="true" width="9" height="12" viewBox="0 0 24 33" class="mr-1 inline-block align-[-1px] text-emerald-600"><path d="M12 1l6 9h-3l5 7h-3l5 8h-8.5v6h-3v-6H2l5-8H4l5-7H6z" fill="currentColor"></path></svg>Yosemite NP</span></span></p></div></div></div><span data-item-members="" class="flex min-w-0 flex-wrap mt-1 max-w-[5rem] shrink-0 items-center justify-end gap-1"><span data-item-member="1" role="img" aria-label="ZQ1AM Ann" title="ZQ1AM Ann" style="background-color:#2563eb;color:#ffffff" class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold leading-none ring-1 ring-white">Z</span></span></div></li></ul></div>';
const list = (rows: TripSummary[]) =>
  renderToStaticMarkup(createElement(TripItemsList, { groups: groupForTab('past', rows), tab: 'past', members: MEMBERS }));

/** The U7 fixture: a dated country with a first-time mark, a dated unresolved city, a geocoded city holding "New state". */
const U7_TRIP: TripDetail = {
  id: 72, name: 'ZQ1AM Coast', note: null, precision: 'day', start: '2019-04-01', end: '2019-04-10',
  periodStart: '2019-04-01', periodEnd: '2019-04-10', periodLabel: '1 – 10 Apr 2019', spansTwoYears: false, tab: 'past',
  went: true, needsConfirm: false,
  places: [{ kind: 'country', code: 'FR', visitedOn: '2019-04-02' }],
  cities: [
    { name: 'Zqville', parentKind: 'country', code: 'FR', source: 'unresolved', visitedOn: '2019-04-03', onList: true },
    { name: 'Zqtown', parentKind: 'state', code: 'IL', source: 'geocoded', visitedOn: null, onList: true },
  ],
  memberIds: [1, 2],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
  lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
};
const U7_HISTORY: NewPlaceItem[] = [{ id: 3, periodStart: '2010-01-01', tab: 'past', memberIds: [1], places: [{ kind: 'country', code: 'FR' }], cities: [] }];
const NAMES = new Map([[1, 'ZQ1AM Ann'], [2, 'ZQ1AM Bob']]);
const draftOf = (t: TripDetail): NewPlaceDraft => ({
  id: t.id, dated: t.precision !== null, precision: t.precision ?? 'day', start: t.start ?? '', end: t.end ?? '',
  memberIds: t.memberIds, places: t.places, cities: t.cities,
});
/** `TripPlacesEdit` of `U7_TRIP`, rendered before `TripPlacesEdit.tsx` was edited (EVIDENCE.md, TRAM-U7 baseline). */
const U7_MARKUP = '<ul data-item-places="" class="mt-1 min-w-0 space-y-1 text-sm text-gray-700"><li data-item-place="country" class="group flex min-w-0 items-center gap-2 sm:items-start"><span aria-hidden="true" class="flex h-5 w-5 shrink-0 items-center justify-center">🇫🇷</span><span class="min-w-0 break-words">France</span><span data-new-place="country:FR" style="background:#0478571f;color:#047857;box-shadow:inset 0 0 0 1px #0478574d" class="min-w-0 break-words rounded-full px-1.5 text-[11px] font-medium leading-4 tracking-wide box-decoration-clone">New for ZQ1AM Bob</span><span data-place-controls="" class="ml-auto flex shrink-0 items-center gap-1 sm:ml-0"><button type="button" aria-label="Visit date, France" data-place-date-edit="" class="min-h-11 shrink-0 rounded-md hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-0"><span data-item-place-date="" class="shrink-0 whitespace-nowrap text-xs leading-5 text-gray-500">2 Apr 2019</span></button><button type="button" aria-label="Remove France" data-place-remove="" class="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-5 sm:min-w-5 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 sm:focus-visible:opacity-100"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-x" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg></button></span></li><li data-item-city="unresolved" class="group flex min-w-0 items-center gap-2 sm:items-start"><span aria-hidden="true" class="flex h-5 w-5 shrink-0 items-center justify-center">🇫🇷</span><span class="min-w-0 break-words">Zqville, France<span data-city-unresolved="" class="ml-1 text-xs text-gray-400">(No pin of its own)</span></span><span data-place-controls="" class="ml-auto flex shrink-0 items-center gap-1 sm:ml-0"><button type="button" aria-label="Visit date, Zqville, France" data-place-date-edit="" class="min-h-11 shrink-0 rounded-md hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-0"><span data-item-place-date="" class="shrink-0 whitespace-nowrap text-xs leading-5 text-gray-500">3 Apr 2019</span></button><button type="button" aria-label="Remove Zqville, France" data-place-remove="" class="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-5 sm:min-w-5 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 sm:focus-visible:opacity-100"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-x" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg></button></span></li><li data-item-city="geocoded" class="group flex min-w-0 items-center gap-2 sm:items-start"><span aria-hidden="true" class="flex h-5 w-5 shrink-0 items-center justify-center">🇺🇸</span><span class="min-w-0 break-words">Zqtown, IL</span><span data-new-place="state:IL" style="background:#0478571f;color:#047857;box-shadow:inset 0 0 0 1px #0478574d" class="min-w-0 break-words rounded-full px-1.5 text-[11px] font-medium leading-4 tracking-wide box-decoration-clone">New state</span><span data-place-controls="" class="ml-auto flex shrink-0 items-center gap-1 sm:ml-0"><button type="button" aria-label="Add visit date, Zqtown, IL" data-place-date-add="" class="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-5 sm:min-w-5 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 sm:focus-visible:opacity-100"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-calendar-plus" aria-hidden="true"><path d="M16 19h6"></path><path d="M16 2v4"></path><path d="M19 16v6"></path><path d="M21 12.598V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8.5"></path><path d="M3 10h18"></path><path d="M8 2v4"></path></svg></button><button type="button" aria-label="Remove Zqtown, IL" data-place-remove="" class="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-5 sm:min-w-5 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 sm:focus-visible:opacity-100"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-x" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg></button></span></li></ul><button type="button" data-item-add-place-open="" aria-expanded="false" class="mt-2 inline-flex min-h-11 items-center gap-1 text-sm text-gray-500 hover:text-gray-800 sm:min-h-0"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-plus" aria-hidden="true"><path d="M5 12h14"></path><path d="M12 5v14"></path></svg> Add place</button>';

const placesEdit = (trip: TripDetail, history?: NewPlaceItem[]) => renderToStaticMarkup(createElement(TripPlacesEdit, {
  trip, today: TODAY, onRemove: async () => 'saved' as const, onRestore: () => {}, onDate: () => {}, onAddPlace: () => null, onAddCity: () => null,
  onCityList: async () => true,
  ...(history ? { newPlaces: { marks: newPlacesForDraft(history, draftOf(trip)), context: { history, draft: draftOf(trip), names: NAMES } } } : {}),
}));
const EYE_BUTTON = /<button type="button" data-city-list-toggle=""[\s\S]*?<\/button>/g;
const eyes = (html: string) => html.match(EYE_BUTTON) ?? [];
/** The `<li>` lines of the Places list, in order. */
const lis = (html: string) => [...html.matchAll(/<li [\s\S]*?<\/li>/g)].map((m) => m[0]);
const labelSpan = (li: string) => li.match(/<span class="min-w-0 break-words[^"]*">/)?.[0] ?? '';
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** An item page fixture with every kind of line: country, state, park, territory, typed place, two cities. */
const ALL_KINDS: TripDetail = {
  ...U7_TRIP,
  id: 73,
  places: [
    { kind: 'country', code: 'JP', visitedOn: null },
    { kind: 'state', code: 'CA', visitedOn: null },
    { kind: 'park', code: 'yose', visitedOn: null },
    { kind: 'territory', code: 'PR', visitedOn: null },
    { kind: 'state', code: 'IL', name: 'Zqtown', visitedOn: null },
  ],
  cities: [ZQVILLE, ZQBURG],
};

// ─── U1 to U3: the list text ─────────────────────────────────────────────────────────────────

describe('TRAM-U1: a hidden city leaves the list text, and only it', () => {
  const row = { places: T7_ROW.places, cities: [ZQVILLE, hidden(ZQBURG)] };
  it('placesGroups names the shown city and never the hidden one', () => {
    const cities = placesGroups(row).find((g) => g.kind === 'cities');
    expect(cities?.items).toEqual(['Zqtown, IL', `${flag('FR')} Zqville, France`]);
    expect(JSON.stringify(placesGroups(row))).not.toContain('Zqburg');
  });
  it('placesLines and placesLine likewise', () => {
    expect(placesLines(row).join('|')).not.toContain('Zqburg');
    expect(placesLine(row)).not.toContain('Zqburg');
    expect(placesLine(row)).toContain('Zqville');
  });
  it('the other groups keep their order and format', () => {
    const shown = placesGroups({ places: T7_ROW.places, cities: [ZQVILLE, ZQBURG] });
    const after = placesGroups(row);
    expect(after.map((g) => g.kind)).toEqual(shown.map((g) => g.kind));
    expect(after.filter((g) => g.kind !== 'cities')).toEqual(shown.filter((g) => g.kind !== 'cities'));
    expect(placesLines(row)).toEqual([`${flag('FR')} France`, 'California, Illinois', `Zqtown, IL, ${flag('FR')} Zqville, France`, 'Yosemite NP']);
  });
  it('hiding the other city keeps the "Atlanta, GA" code form of the shown one', () => {
    expect(placesLines({ places: [], cities: [hidden(ZQVILLE), ZQBURG] })).toEqual(['California', `${flag('US')} Zqburg, CA`]);
  });
  it('the rendered row no longer names the hidden city and still names the shown one', () => {
    const html = list([{ ...T7_ROW, cities: [ZQVILLE, hidden(ZQBURG)] }]);
    expect(html).not.toContain('Zqburg');
    expect(html).toContain('Zqville, France');
  });
});

describe('TRAM-U2: only onList === false hides', () => {
  it('a city with the key absent is shown', () => {
    const { onList: _o, ...bare } = ZQBURG;
    expect(placesLine({ places: [], cities: [bare as TripCity] })).toContain('Zqburg');
  });
  it.each([
    ['null', null],
    ['0', 0],
    ['an empty string', ''],
    ['the string "false"', 'false'],
    ['undefined', undefined],
  ])('%s does not hide (not falsy filtering)', (_label, value) => {
    expect(placesLine({ places: [], cities: [{ ...ZQBURG, onList: value as unknown as boolean }] })).toContain('Zqburg');
  });
  it('true shows and false hides', () => {
    expect(placesLine({ places: [], cities: [ZQBURG] })).toContain('Zqburg');
    // A hidden city still names its state (states implied by cities, 2027-01-01).
    expect(placesLine({ places: [], cities: [hidden(ZQBURG)] })).toBe('California');
  });
});

describe('TRAM-U3: an emptied group is dropped, typed places stay', () => {
  it('all cities hidden: no cities group at all, not an empty one', () => {
    const groups = placesGroups({ places: [{ kind: 'country', code: 'FR' }], cities: [hidden(ZQVILLE), hidden(ZQBURG)] });
    expect(groups.map((g) => g.kind)).toEqual(['countries', 'states']);
  });
  it('placesLines has no empty string and placesLine no dangling comma or double space', () => {
    const row = { places: [{ kind: 'country' as const, code: 'FR' }, { kind: 'park' as const, code: 'yose' }], cities: [hidden(ZQVILLE)] };
    expect(placesLines(row)).not.toContain('');
    expect(placesLine(row)).toBe(`${flag('FR')} France, Yosemite NP`);
    expect(placesLine(row)).not.toMatch(/, ,|,\s*$|^\s*,|\s{2}/);
  });
  it('a row with only hidden cities and no members renders no places element and no empty line', () => {
    // Only a city under a country: a hidden US-state city would still name its state (2027-01-01).
    const html = list([{ ...T7_ROW, places: [], memberIds: [], cities: [hidden(ZQVILLE)] }]);
    expect(html).not.toContain('data-item-places');
    expect(html).not.toContain('<p data-item-places-line=""></p>');
    expect(html).not.toContain('data-item-members');
  });
  it('a row with only hidden cities and a member keeps the member dots and draws no places box', () => {
    const html = list([{ ...T7_ROW, places: [], cities: [hidden(ZQVILLE)] }]);
    expect(html).not.toContain('data-item-places');
    expect(html).toContain('data-item-member="1"');
  });
  it('a typed place still prints when a city is hidden, even one with the same name', () => {
    const sameName: TripCity = { name: 'Zqtown', parentKind: 'state', code: 'IL', source: 'unresolved', visitedOn: null, onList: false };
    const row = { places: [{ kind: 'state' as const, code: 'IL', name: 'Zqtown' }], cities: [sameName, hidden(ZQBURG)] };
    expect(placesLines(row)).toEqual(['Illinois, California', 'Zqtown, IL']);
  });
});

// ─── U4: no change without a hidden city ─────────────────────────────────────────────────────

describe('TRAM-U4: a row with no hidden city is byte for byte the T7 baseline', () => {
  it('the markup equals the pinned literal', () => {
    expect(list([T7_ROW])).toBe(T7_MARKUP);
  });
  it('the markup hashes to the T7 SHA measured before any edit', () => {
    expect(createHash('sha256').update(list([T7_ROW])).digest('hex')).toBe(T7_SHA);
    expect(createHash('sha256').update(T7_MARKUP).digest('hex')).toBe(T7_SHA);
  });
  it('the same row with the keys absent renders the same markup', () => {
    const bare = { ...T7_ROW, cities: T7_ROW.cities.map(({ onList: _o, ...c }) => c as TripCity) };
    expect(list([bare])).toBe(T7_MARKUP);
  });
});

// ─── U5 to U7: the trip page control ─────────────────────────────────────────────────────────

describe('TRAM-U5: the eye exists only on city lines', () => {
  const html = placesEdit(ALL_KINDS);
  it('exactly two toggles for two cities', () => {
    expect(eyes(html)).toHaveLength(2);
    expect(count(html, 'data-city-list-toggle')).toBe(2);
  });
  it('each toggle sits inside a data-item-city line, none in a data-item-place line', () => {
    const lines = lis(html);
    expect(lines).toHaveLength(7);
    for (const li of lines) {
      const isCity = li.startsWith('<li data-item-city=');
      expect(count(li, 'data-city-list-toggle'), li.slice(0, 40)).toBe(isCity ? 1 : 0);
    }
    expect(lines.filter((li) => li.startsWith('<li data-item-place=')).length).toBe(5);
  });
  it('an item with no city has no toggle', () => {
    expect(placesEdit({ ...ALL_KINDS, cities: [] })).not.toContain('data-city-list-toggle');
  });
});

describe('TRAM-U6: names, state, target and icons', () => {
  const html = placesEdit({ ...ALL_KINDS, places: [], cities: [ZQVILLE, hidden(ZQBURG)] });
  const lines = lis(html);
  const shownLi = lines.find((li) => li.includes('Zqville')) ?? '';
  const hiddenLi = lines.find((li) => li.includes('Zqburg')) ?? '';
  const shownEye = eyes(shownLi)[0] ?? '';
  const hiddenEye = eyes(hiddenLi)[0] ?? '';
  it('a shown city: "Hide from list", no hidden mark, no muted label, no aria-pressed', () => {
    expect(shownEye).toContain('aria-label="Hide from list"');
    expect(shownLi).not.toContain('data-city-hidden');
    expect(labelSpan(shownLi)).not.toContain('text-gray-400');
    expect(shownEye).not.toContain('aria-pressed');
  });
  it('a hidden city: "Show on list", data-city-hidden on its li, muted label, no aria-pressed', () => {
    expect(hiddenEye).toContain('aria-label="Show on list"');
    expect(hiddenLi.slice(0, hiddenLi.indexOf('>'))).toContain('data-city-hidden=""');
    expect(labelSpan(hiddenLi)).toContain('text-gray-400');
    expect(hiddenEye).not.toContain('aria-pressed');
  });
  it('both buttons are 44 px below sm and never hidden until hover', () => {
    for (const eye of [shownEye, hiddenEye]) {
      expect(eye).toContain('min-h-11');
      expect(eye).toContain('min-w-11');
      expect(eye).not.toMatch(/(^|[\s"])(sm:)?opacity-0([\s"]|$)/);
      expect(eye).not.toContain('group-hover:opacity');
    }
  });
  it('the two states draw different icons (eye and eye-off)', () => {
    const iconOf = (eye: string) => eye.match(/<svg[\s\S]*<\/svg>/)?.[0] ?? '';
    expect(iconOf(shownEye)).toContain('lucide-eye');
    expect(iconOf(hiddenEye)).toContain('lucide-eye-off');
    expect(iconOf(shownEye)).not.toBe(iconOf(hiddenEye));
  });
  it('a hidden city is still listed, in the same position as when shown', () => {
    const shownAll = textOf(placesEdit({ ...ALL_KINDS, places: [], cities: [ZQVILLE, ZQBURG] }));
    expect(textOf(html)).toContain('Zqburg, CA');
    expect(textOf(html).indexOf('Zqburg')).toBe(shownAll.indexOf('Zqburg'));
    expect(lines.map((li) => (li.includes('Zqville') ? 'v' : 'b'))).toEqual(['v', 'b']);
  });
  it('no failure sentence is drawn before any tap', () => {
    expect(html).not.toContain('data-city-list-error');
    expect(CITY_LIST_FAILED).toBe('Could not change that city. It is back as it was.');
  });
});

describe('TRAM-U7: the rest of the line is unchanged', () => {
  const html = placesEdit(U7_TRIP, U7_HISTORY);
  it('with the toggles cut out, the list equals the pre-task markup byte for byte', () => {
    expect(eyes(html)).toHaveLength(2);
    expect(html.replace(EYE_BUTTON, '')).toBe(U7_MARKUP);
  });
  it('the date control, the remove control, the unresolved note and the first-time mark are intact', () => {
    const rest = html.replace(EYE_BUTTON, '');
    expect(rest).toContain('data-city-unresolved=""');
    expect(rest).toContain('aria-label="Visit date, Zqville, France"');
    expect(rest).toContain('aria-label="Remove Zqville, France"');
    expect(rest).toContain('data-new-place="state:IL"');
  });
  it('the toggle is the first control of its line, before the date', () => {
    const zq = lis(html).find((li) => li.includes('Zqville')) ?? '';
    const controls = zq.slice(zq.indexOf('data-place-controls'));
    expect(controls.indexOf('data-city-list-toggle')).toBeGreaterThan(0);
    expect(controls.indexOf('data-city-list-toggle')).toBeLessThan(controls.indexOf('data-place-date-edit'));
  });
  it('a hidden city line differs from its shown markup only by the toggle, the li mark and the muted label', () => {
    const one = { ...U7_TRIP, cities: [U7_TRIP.cities[0]] };
    const shownLi = lis(placesEdit(one)).find((li) => li.includes('Zqville')) ?? '';
    const hiddenLi = lis(placesEdit({ ...one, cities: [hidden(U7_TRIP.cities[0])] })).find((li) => li.includes('Zqville')) ?? '';
    const normal = (li: string) => li.replace(EYE_BUTTON, '').replace(' data-city-hidden=""', '').replace('min-w-0 break-words text-gray-400', 'min-w-0 break-words');
    expect(normal(hiddenLi)).toBe(normal(shownLi));
    expect(hiddenLi).not.toBe(shownLi);
  });
});

// ─── U8: the toggle's flow, by source ────────────────────────────────────────────────────────

describe('TRAM-U8: the toggle is one small write with optimistic state', () => {
  const edit = strip(read('components/TripPlacesEdit.tsx'));
  const head = strip(read('components/TripItemHeader.tsx'));
  const saves = strip(read('lib/travel/useTripSaves.ts'));
  const handler = edit.slice(edit.indexOf('async function toggleList'), edit.indexOf('function closeAdder'));
  const listCity = head.slice(head.indexOf('const listCity'), head.indexOf('const placeField'));
  it('the list handler shows the wanted flag at once and calls only onCityList', () => {
    expect(handler).toContain('setListing((cur) => new Map(cur).set(id, onList));');
    expect(handler).toContain('await onCityList(city, onList)');
    expect(handler).not.toMatch(/onRemove|onDate|onRestore|onAddCity|cities:/);
  });
  it('the button is disabled while its request is out and a second tap is ignored', () => {
    expect(edit).toContain('disabled={pendingFlag !== undefined}');
    expect(handler).toContain('if (listing.has(id)) return;');
  });
  it('failure restores the state (the hold is dropped) and shows the fixed sentence in an alert; success clears it', () => {
    expect(handler).toMatch(/next\.delete\(id\)/);
    expect(handler).toContain('setListFailed(!saved);');
    expect(edit).toMatch(/\{listFailed \? <p data-city-list-error="" role="alert"[^>]*>\{CITY_LIST_FAILED\}<\/p> : null\}/);
  });
  it('the head sends the one-city body to the city-list route and never a whole cities list', () => {
    expect(listCity).toContain("tripRequest<TripCityOnListResponse>('PATCH', `/api/v1/trips/${shown.id}/city-list`, cityListBody(city, onList))");
    expect(listCity).not.toMatch(/\bsave\(|cityDate|cityRemove|cityUndo|cityAdd|replaceCities|cities:/);
    expect(head).toContain('onCityList={listCity}');
  });
  it('on success the held item takes the answered flag; on failure nothing is adopted', () => {
    expect(listCity).toContain('adopt((t) => withCityOnList(t, answered.city));');
    expect(listCity.indexOf('adopt(')).toBeLessThan(listCity.indexOf('return true'));
    expect(listCity.slice(listCity.indexOf('catch'))).not.toContain('adopt(');
  });
  it('adopt folds into the held item and the queue base without a field state or a queue slot', () => {
    const adopt = saves.slice(saves.indexOf('const adopt'), saves.indexOf('let shown'));
    expect(adopt).toContain('setServer((cur) => apply(cur));');
    expect(adopt).toContain('queue.setBase(apply(queue.base()));');
    expect(adopt).not.toMatch(/setField|queue\.run|setPending/);
  });
  it('the component still makes no request of its own', () => {
    expect(edit).not.toMatch(/\bfetch\(|tripRequest/);
  });
});

// ─── U9: the client never sends a stale flag ─────────────────────────────────────────────────

describe('TRAM-U9: inline list saves carry the flag only where it must', () => {
  const item = { ...U7_TRIP, cities: [hidden(U7_TRIP.cities[0]), U7_TRIP.cities[1]] };
  const citiesOf = (out: ReturnType<typeof cityDate>) => (out.kind === 'save' ? (out.body.cities as Record<string, unknown>[]) : []);
  const neverStaleTrue = (cities: Record<string, unknown>[]) => {
    const z = cities.find((c) => c.name === 'Zqville');
    expect(z).toBeDefined();
    expect(z?.onList === undefined || z?.onList === false).toBe(true);
  };
  it('a date edit of the hidden city resends it without true', () => {
    neverStaleTrue(citiesOf(cityDate(item, item.cities[0], '2019-04-05', TODAY)));
  });
  it('a date edit of ANOTHER city resends the hidden one without true', () => {
    neverStaleTrue(citiesOf(cityDate(item, item.cities[1], '2019-04-05', TODAY)));
  });
  it('removing ANOTHER city resends the hidden one without true', () => {
    neverStaleTrue(citiesOf(cityRemove(item, item.cities[1])));
  });
  it('removing a place sends no cities at all', () => {
    const out = placeRemove(item, item.places[0]);
    expect(out.kind).toBe('save');
    expect(out.kind === 'save' ? 'cities' in out.body : true).toBe(false);
  });
  it('Undo of a removed hidden city brings it back with onList: false', () => {
    const after = { ...item, cities: [item.cities[1]] };
    const out = cityUndo(after, item.cities[0]);
    const back = citiesOf(out).find((c) => c.name === 'Zqville');
    expect(back?.onList).toBe(false);
    expect(citiesOf(out).find((c) => c.name === 'Zqtown')?.onList).toBeUndefined();
  });
  it('Undo of a removed shown city carries no flag (new on the item, so shown)', () => {
    const after = { ...item, cities: [item.cities[0]] };
    const out = cityUndo(after, item.cities[1]);
    const back = citiesOf(out).find((c) => c.name === 'Zqtown');
    expect(back).toBeDefined();
    expect(back?.onList === undefined || back?.onList === true).toBe(true);
    neverStaleTrue(citiesOf(out));
  });
  it('adding a new city carries no flag on any entry', () => {
    const out = cityAdd(item, { name: 'Zqburg', parentKind: 'state', code: 'CA' });
    expect(citiesOf(out)).toHaveLength(3);
    for (const c of citiesOf(out)) expect('onList' in c).toBe(false);
  });
  it('cityListBody is the one-city body and never a list', () => {
    expect(cityListBody(item.cities[0], true)).toEqual({ parentKind: 'country', code: 'FR', name: 'Zqville', onList: true });
    expect(cityListBody(item.cities[1], false)).toEqual({ parentKind: 'state', code: 'IL', name: 'Zqtown', onList: false });
  });
  it('withCityOnList changes that one city of the held item and nothing else', () => {
    const next = withCityOnList(U7_TRIP, { ...U7_TRIP.cities[0], name: 'ZQVILLE', onList: false });
    expect(next.cities.map((c) => c.onList)).toEqual([false, true]);
    expect(next.cities[0].name).toBe('Zqville');
    expect({ ...next, cities: U7_TRIP.cities }).toEqual(U7_TRIP);
    expect(withCityOnList(U7_TRIP, { ...ZQBURG, onList: false })).toBe(U7_TRIP);
  });
});

// ─── U10: the Add and Edit forms stay silent ─────────────────────────────────────────────────

describe('TRAM-U10: createItemBody and editItemBody never emit onList', () => {
  const withHidden = { ...U7_TRIP, cities: [hidden(U7_TRIP.cities[0]), U7_TRIP.cities[1]] };
  it('an Edit with no change is still {}', () => {
    expect(editItemBody(withHidden, formValueOf(withHidden))).toEqual({});
  });
  it('an Edit that sends the cities sends no flag on any entry', () => {
    const v = formValueOf(withHidden);
    const body = editItemBody(withHidden, { ...v, cities: v.cities.slice(1) });
    expect(Array.isArray(body.cities)).toBe(true);
    expect(JSON.stringify(body)).not.toContain('onList');
  });
  it('an Add with cities sends no flag', () => {
    const body = createItemBody({ ...formValueOf(null), name: 'ZQ1AM New', precision: 'year', start: '2026', cities: [{ name: 'Zqville', parentKind: 'country', code: 'FR' }] });
    expect(Array.isArray(body.cities)).toBe(true);
    expect(JSON.stringify(body)).not.toContain('onList');
  });
  it('the form value itself does not carry the flag', () => {
    expect(JSON.stringify(formValueOf(withHidden).cities)).not.toContain('onList');
  });
});

// ─── U11, U12: nothing else reads the flag; the tests are clean ──────────────────────────────

describe('TRAM-U11: nothing else reads the flag', () => {
  it.each([
    'lib/travel/newPlaces.ts', 'lib/travel/travelMap.ts', 'lib/places/pinTips.ts', 'lib/places/outlineTips.ts', 'lib/places/pins.ts',
    'lib/travelStore.ts',
  ])('%s never names onList or on_list', (f) => {
    expect(read(f)).not.toMatch(/onList|on_list/);
  });
  it('TripItemsList names onList only in the city filter of placesGroups', () => {
    const src = strip(read('components/TripItemsList.tsx'));
    expect(count(src, 'onList')).toBe(1);
    expect(src).toContain('if (c.onList === false) continue;');
    const groups = src.slice(src.indexOf('export function placesGroups'), src.indexOf('export function placesLine('));
    expect(groups).toContain('if (c.onList === false) continue;');
  });
});

describe('TRAM-U12: no wall clock and no real towns in the new tests', () => {
  const files = [
    join(REPO, 'packages/contracts/tripCityList.test.ts'),
    join(WEB, 'lib/travel/cityListUi.test.ts'),
    join(WEB, 'app/api/v1/trips/cityList.test.ts'),
  ];
  it.each(files)('%s reads no clock', (f) => {
    const src = readFileSync(f, 'utf8');
    expect(src).not.toMatch(new RegExp(['Date', '\\.now'].join('')));
    expect(src).not.toMatch(new RegExp(['new Date', '\\('].join('')));
  });
  it.each(files)('%s names only fabricated towns', (f) => {
    const src = readFileSync(f, 'utf8');
    const towns = [...src.matchAll(/\bname: '([^']+)'/g)].map((m) => m[1]).filter((n) => !/^ZQ/.test(n));
    for (const t of towns) expect(t, f).toMatch(/^(Zq[a-z]+|ZQ[A-Z]+|\s*Zq[a-z]*\s*|\s*|zq[a-z]+)$/i);
  });
});
