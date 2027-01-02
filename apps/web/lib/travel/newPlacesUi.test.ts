// TR1ae — the first-time-place marks as the real components draw them, and the wiring of the two Travel pages by their
// source (plan/tasks/TR1ae-new-place-detection/SPEC.md R6 to R15, tests NP-W1 to NP-W9). Static render and source scans
// only, in the style of `travelPageUi.test.ts`: no browser, no jsdom, no database. The pages against a database are
// `app/api/v1/travel/travelNewPlaces.test.ts`; the live clicks (a tick, a pick, dates applied) are the task's probe.
//
// THE ADD FORM'S STATE. `TripItemForm` starts from `formValueOf(null)` (nobody ticked, no period), and a static render cannot
// tick a box. So `formValueOf` is wrapped here: while `formStart.value` is set, the Add path (`item: null`) starts from it,
// exactly as if the person had ticked and typed it. Nothing else of `travelPage.ts` is replaced.
//
// EVERYTHING IS FABRICATED: members `ZQNP Ann`, `ZQNP Bob`, `ZQNP Cy`, items named `ZQNP …`, a town `Zqtown`, catalog codes
// picked for the fixture, dates far from today, no money figure.

import { stripRegions } from './regionsStrip';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import type { TripDetail, TripSummary } from '@b8/contracts/trips';
import type { TravelItemFormValue } from './travelPage';

const formStart = vi.hoisted(() => ({ value: null as Partial<TravelItemFormValue> | null }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), usePathname: () => '/travel' }));
vi.mock('@/lib/travel/travelPage', async (original) => {
  const real = await original<typeof import('./travelPage')>();
  return {
    ...real,
    formValueOf: (item: Parameters<typeof real.formValueOf>[0]) =>
      (item === null && formStart.value !== null ? { ...real.formValueOf(null), ...formStart.value } : real.formValueOf(item)),
  };
});

import TripItemsList from '@/components/TripItemsList';
import TripPlacesEdit from '@/components/TripPlacesEdit';
import TripItemHeader from '@/components/TripItemHeader';
import TripItemForm from '@/components/TripItemForm';
import { PlaceSearchOption, type PlaceOptionRow } from '@/components/TripPlaceAdder';
import { mergePlaceResults } from '@/lib/places/placeSearch';
import { groupForTab } from './travelPage';
import { firstTimePlaces, newPlaceHistory, newPlacesForDraft, type NewPlaceDraft, type NewPlaceItem } from './newPlaces';

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
const noop = () => {};
const TODAY = '2030-06-15';

const MEMBERS = [
  { id: 1, displayName: 'ZQNP Ann', pinColor: 'blue' as const },
  { id: 2, displayName: 'ZQNP Bob', pinColor: 'orange' as const },
  { id: 3, displayName: 'ZQNP Cy', pinColor: 'green' as const },
];
const NAMES = new Map(MEMBERS.map((m) => [m.id, m.displayName]));

const SUMMARY = (id: number, over: Partial<TripSummary> = {}): TripSummary => ({
  id, name: `ZQNP Item ${id}`, note: null, precision: 'month', start: '2087-03', end: '2087-03',
  periodStart: '2087-03-01', periodEnd: '2087-03-31', periodLabel: 'March 2087', spansTwoYears: false, tab: 'upcoming',
  went: false, needsConfirm: false, places: [], cities: [], memberIds: [],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion: null, coverFocus: null, mode: null, departureAirport: null, lineCount: 0,
  ...over,
});
const DETAIL = (over: Partial<TripDetail> = {}): TripDetail => ({
  id: 7, name: 'ZQNP Coast', note: null, precision: 'month', start: '2087-04', end: '2087-04',
  periodStart: '2087-04-01', periodEnd: '2087-04-30', periodLabel: 'April 2087', spansTwoYears: false, tab: 'upcoming',
  went: false, needsConfirm: false,
  places: [{ kind: 'country', code: 'NZ', visitedOn: null }],
  cities: [{ name: 'Zqtown', parentKind: 'state', code: 'VT', source: 'unresolved', visitedOn: null, onList: true }],
  memberIds: [1, 2],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
  lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
  ...over,
});
/** The draft the item page builds from a shown item (TripItemHeader's own construction). */
const draftOf = (t: TripDetail): NewPlaceDraft => ({
  id: t.id, dated: t.precision !== null, precision: t.precision ?? 'day', start: t.start ?? '', end: t.end ?? '',
  memberIds: t.memberIds, places: t.places, cities: t.cities,
});
/** Ann was in Vermont before: so `state:VT` is new for Bob only, and NZ for both. */
const W2_HISTORY: NewPlaceItem[] = [
  { id: 3, periodStart: '2080-01-01', tab: 'past', memberIds: [1], places: [{ kind: 'state', code: 'VT' }], cities: [] },
];

const list = (items: TripSummary[], newPlaces?: ReturnType<typeof firstTimePlaces>) =>
  renderToStaticMarkup(createElement(TripItemsList, { groups: groupForTab('upcoming', items), tab: 'upcoming', members: MEMBERS, ...(newPlaces ? { newPlaces } : {}) }));
const rowOf = (html: string, id: number) => {
  const at = html.indexOf(`data-trip-id="${id}"`);
  return at < 0 ? '' : html.slice(at, html.indexOf('</li>', at));
};
const placesEdit = (trip: TripDetail, history?: NewPlaceItem[]) => renderToStaticMarkup(createElement(TripPlacesEdit, {
  trip, today: TODAY, onRemove: async () => 'saved' as const, onRestore: noop, onDate: noop, onAddPlace: () => null, onAddCity: () => null,
  ...(history ? { newPlaces: { marks: newPlacesForDraft(history, draftOf(trip)), context: { history, draft: draftOf(trip), names: NAMES } } } : {}),
}));
const header = (trip: TripDetail, history?: NewPlaceItem[] | null) =>
  renderToStaticMarkup(createElement(TripItemHeader, { trip, members: MEMBERS, today: TODAY, ...(history !== undefined ? { history } : {}) }));
const addForm = (start: Partial<TravelItemFormValue> | null, history?: NewPlaceItem[] | null) => {
  formStart.value = start;
  try {
    return renderToStaticMarkup(createElement(TripItemForm, { item: null, members: MEMBERS, today: TODAY, onDone: noop, ...(history !== undefined ? { history } : {}) }));
  } finally {
    formStart.value = null;
  }
};
/** Every mark as `identity | text`, in document order. */
const marks = (html: string) => [...html.matchAll(/<span data-new-place="([^"]*)"[^>]*>([^<]*)<\/span>/g)].map((m) => `${m[1]} | ${m[2]}`);
const option = (row: PlaceOptionRow, extra: object = {}) =>
  renderToStaticMarkup(createElement(PlaceSearchOption, { row, id: `o-${row.key}`, active: false, busy: false, onPick: noop, ...extra }));
const catalogRow = (query: string, key: string): PlaceOptionRow => {
  const row = mergePlaceResults(query, null).find((r) => r.key === key);
  if (row === undefined) throw new Error(`no ${key} for ${query}`);
  return row;
};
const CITY_ROW: PlaceOptionRow = mergePlaceResults('Zqtown', [{ key: 's:VT:4400:-7250', name: 'Zqtown', parentKind: 'state', code: 'VT', label: 'Zqtown, Vermont' }])
  .find((r) => r.type === 'city') as PlaceOptionRow;
const NEW_ROW: PlaceOptionRow = { type: 'new', key: 'new', text: 'Zqtown' };

/** Every rendered surface of this file, for the word checks (NP-W6). */
const rendered: string[] = [];
const keep = (html: string) => { rendered.push(html); return html; };

// ─── NP-W1 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-W1: the list row chips (owner 2027-01-01, supersedes the summary line)', () => {
  const items = [
    SUMMARY(1, { memberIds: [1], places: [{ kind: 'country', code: 'NZ' }, { kind: 'territory', code: 'PF' }, { kind: 'state', code: 'WY' }] }),
    SUMMARY(2, { memberIds: [1], places: [{ kind: 'country', code: 'IS' }], tab: 'past', went: true, periodStart: '2080-01-01', start: '2080-01', end: '2080-01' }),
    SUMMARY(4, { memberIds: [1], periodStart: '2088-01-01', start: '2088-01', end: '2088-01', places: [{ kind: 'country', code: 'IS' }] }),
  ];
  const marked = firstTimePlaces(items);
  it('draws a New chip after each new place on the row, and no summary line', () => {
    const html = keep(list(items, marked));
    const row = rowOf(html, 1);
    expect(marks(row)).toEqual(['country:NZ | New', 'territory:PF | New', 'state:WY | New']);
    expect(html).not.toContain('data-new-summary');
  });
  it('a place not new for everyone reads New, the member named in its title; the state of a city takes the chip on the States line', () => {
    const two = [
      SUMMARY(5, { memberIds: [1], tab: 'past', went: true, periodStart: '2080-01-01', start: '2080-01', end: '2080-01', places: [{ kind: 'state', code: 'VT' }] }),
      SUMMARY(6, { memberIds: [1, 2], places: [{ kind: 'country', code: 'NZ' }], cities: [{ name: 'Zqtown', parentKind: 'state', code: 'VT', source: 'unresolved', visitedOn: null, onList: true }] }),
    ];
    const row = rowOf(keep(list(two, firstTimePlaces(two))), 6);
    expect(marks(row)).toEqual([`country:NZ | New`, `state:VT | New`]);
    expect(row).toContain(`title="New for ${NAMES.get(2)}" aria-label="New for ${NAMES.get(2)}"`);
  });
  it('names a state only when it is new for someone; a States line with none is dropped (owner 2027-01-01)', () => {
    const three = [
      SUMMARY(7, { memberIds: [1], tab: 'past', went: true, periodStart: '2080-01-01', start: '2080-01', end: '2080-01', places: [{ kind: 'state', code: 'VT' }] }),
      SUMMARY(8, { memberIds: [1], places: [{ kind: 'state', code: 'VT' }, { kind: 'state', code: 'WY' }] }),
      SUMMARY(9, { memberIds: [1], periodStart: '2088-01-01', start: '2088-01', end: '2088-01', places: [{ kind: 'country', code: 'NZ' }, { kind: 'state', code: 'VT' }] }),
    ];
    const html = keep(list(three, firstTimePlaces(three)));
    const mixed = rowOf(html, 8);
    expect(mixed).toContain('Wyoming');
    expect(mixed).not.toContain('Vermont');
    const none = rowOf(html, 9);
    expect(none).not.toContain('Vermont');
    expect(none).not.toContain('data-state-flag');
    expect(none.match(/data-item-places-line/g)).toHaveLength(1);
  });
  it('a row with nothing new has no summary and is byte-identical to the render with no marks at all', () => {
    const withMarks = keep(list(items, marked));
    const without = keep(list(items));
    expect(rowOf(withMarks, 4)).not.toContain('data-new-summary');
    expect(rowOf(withMarks, 4)).toBe(rowOf(without, 4));
    expect(without).not.toContain('data-new-summary');
    expect(withMarks).not.toContain('New: 0');
  });
});

// ─── NP-W2 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-W2: the Places box of the item page', () => {
  it('marks NZ New on its line and state:VT "New state for ZQNP Bob" on the city line, nothing else', () => {
    const html = keep(placesEdit(DETAIL(), W2_HISTORY));
    expect(marks(html)).toEqual(['country:NZ | New', 'state:VT | New state for ZQNP Bob']);
    const lines = [...html.matchAll(/<li [^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[0]);
    expect(lines[0]).toContain('data-item-place="country"');
    expect(lines[0]).toContain('data-new-place="country:NZ"');
    expect(lines[1]).toContain('data-item-city="unresolved"');
    expect(lines[1]).toContain('data-new-place="state:VT"');
  });
  it('with no history the markup is byte-identical to the prop omitted', () => {
    const omitted = placesEdit(DETAIL());
    const undef = renderToStaticMarkup(createElement(TripPlacesEdit, {
      trip: DETAIL(), today: TODAY, onRemove: async () => 'saved' as const, onRestore: noop, onDate: noop, onAddPlace: () => null, onAddCity: () => null, newPlaces: undefined,
    }));
    expect(undef).toBe(omitted);
    expect(omitted).not.toContain('data-new-place');
  });
  it('the head derives the same marks from a history, and draws none for a null history (byte-identical to none given)', () => {
    expect(marks(stripRegions(keep(header(DETAIL(), W2_HISTORY))))).toEqual(['country:NZ | New', 'state:VT | New state for ZQNP Bob']);
    // Owner 2027-01-02: the regions strip under the cover carries the same state mark as a plain "New" chip.
    const strip = header(DETAIL(), W2_HISTORY).match(/<section data-item-regions=""[\s\S]*?<\/section>/)?.[0] ?? '';
    expect(marks(strip)).toEqual(['state:VT | New']);
    expect(strip).toContain('title="New for ZQNP Bob"');
    expect(header(DETAIL(), null)).toBe(header(DETAIL()));
    expect(header(DETAIL(), null)).not.toContain('data-new-place');
  });
  it("the head leaves the item's own stored copy out of the history", () => {
    const self: NewPlaceItem = { id: 7, periodStart: '2080-01-01', tab: 'past', memberIds: [1, 2], places: [{ kind: 'country', code: 'NZ' }], cities: [] };
    expect(marks(stripRegions(header(DETAIL(), [self])))).toEqual(['country:NZ | New', 'state:VT | New state']);
  });
});

// ─── NP-W3 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-W3: a mark is wrapping text in the flow', () => {
  it('is a span with min-w-0 and break-words, and no positioning, nowrap or z class', () => {
    const html = placesEdit(DETAIL(), W2_HISTORY);
    const tags = [...html.matchAll(/<(\w+) data-new-place="[^"]*"[^>]*>/g)];
    expect(tags.length).toBe(2);
    for (const [tag, name] of tags) {
      expect(name).toBe('span');
      const cls = tag.match(/class="([^"]*)"/)?.[1] ?? '';
      expect(cls.split(/\s+/)).toEqual(expect.arrayContaining(['min-w-0', 'break-words']));
      expect(cls).not.toMatch(/(^|\s)(absolute|fixed|whitespace-nowrap|z-\S+)(\s|$)/);
    }
  });
});

// ─── NP-W4 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-W4: the Add form chips', () => {
  const history: NewPlaceItem[] = [{ id: 1, periodStart: '2086-05-01', tab: 'past', memberIds: [1], places: [{ kind: 'country', code: 'NZ' }], cities: [] }];
  const typed: Partial<TravelItemFormValue> = {
    dated: true, precision: 'month', start: '2087-09', end: '', memberIds: [1],
    places: [{ kind: 'country', code: 'NZ' }, { kind: 'country', code: 'IS' }],
  };
  it('marks IS New and not NZ (Ann has been)', () => {
    const html = keep(addForm(typed, history));
    expect(marks(html)).toEqual(['country:IS | New']);
  });
  it('marks nothing with "No date", with nobody ticked, or with an incomplete month', () => {
    expect(marks(addForm({ ...typed, dated: false }, history))).toEqual([]);
    expect(marks(addForm({ ...typed, memberIds: [] }, history))).toEqual([]);
    expect(marks(addForm({ ...typed, start: '2087' }, history))).toEqual([]);
  });
  it('names who when only some ticked members are new, and puts a city mark on the city chip with its category', () => {
    const html = keep(addForm({ ...typed, memberIds: [1, 2], cities: [{ name: 'Zqtown', parentKind: 'state', code: 'VT' }] }, history));
    expect(marks(html)).toEqual(['country:NZ | New for ZQNP Bob', 'country:IS | New', 'state:VT | New state']);
  });
  it('with no history (or null) the form is byte-identical to the render without the prop', () => {
    expect(addForm(typed, null)).toBe(addForm(typed));
    expect(addForm(typed)).not.toContain('data-new-place');
    expect(addForm(null, history)).toBe(addForm(null));
  });
});

// ─── NP-W5 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-W5: the adder result rows', () => {
  const IS_ROW = catalogRow('iceland', 'country:IS');
  it('a catalog row carries New for one selected member, and names Bob among two', () => {
    const one = keep(option(IS_ROW, { newFor: [1], newOf: { memberIds: [1], names: NAMES } }));
    expect(marks(one)).toEqual(['country:IS | New']);
    const two = keep(option(IS_ROW, { newFor: [2], newOf: { memberIds: [1, 2], names: NAMES } }));
    expect(marks(two)).toEqual(['country:IS | New for ZQNP Bob']);
    expect(two).toMatch(/class="[^"]*\bmin-h-11\b[^"]*"/);
    expect(two).toContain('<span class="min-w-0 flex-1 break-words">Iceland<span data-new-place="country:IS"');
  });
  it('a territory row is worded as a country row, identity kept', () => {
    expect(marks(option(catalogRow('french polynesia', 'territory:PF'), { newFor: [1], newOf: { memberIds: [1], names: NAMES } }))).toEqual(['territory:PF | New']);
  });
  it('city rows and the "+ Add …" row never carry one, even given newFor', () => {
    for (const row of [CITY_ROW, NEW_ROW]) {
      const html = keep(option(row, { newFor: [1], newOf: { memberIds: [1], names: NAMES } }));
      expect(html, row.key).not.toContain('data-new-place');
      expect(html, row.key).toBe(option(row));
    }
  });
  it('without the prop, or with newFor empty, the row is as before', () => {
    expect(option(IS_ROW, { newFor: [], newOf: { memberIds: [1], names: NAMES } })).toBe(option(IS_ROW));
    expect(option(IS_ROW)).toContain('<span class="min-w-0 flex-1 break-words">Iceland</span><span class="shrink-0 text-xs text-gray-400">Country</span>');
  });
});

// ─── NP-W6 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-W6: no stray words', () => {
  it('no rendered surface says null, undefined, NaN, New: 0, Not new, First time, first visit or territor, and no mark says New twice', () => {
    expect(rendered.length).toBeGreaterThan(10);
    for (const html of rendered) {
      const text = textOf(html);
      for (const bad of ['null', 'undefined', 'NaN', 'New: 0', 'Not new', 'First time', 'first visit', 'territor']) expect(text).not.toContain(bad);
      for (const m of marks(html)) expect(m.split(' | ')[1].split('New').length - 1).toBe(1);
    }
  });
});

// ─── NP-W7 ───────────────────────────────────────────────────────────────────────────────────

/** The argument text of every call to `fn` in a source. */
function callArgs(src: string, fn: string): string[] {
  const sf = ts.createSourceFile('x.tsx', src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: string[] = [];
  const walk = (n: ts.Node) => {
    if (ts.isCallExpression(n) && n.expression.getText(sf) === fn) out.push(n.arguments.map((a) => a.getText(sf)).join(', '));
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return out;
}
const NARROWED = /\b(itemsForWho|itemsForYear|itemsForTab|groupForTab|forWho|forYear|listGroups)\b/;
/** What is wrong with a page's marks wiring: a call missing, or a narrowed list inside its argument. */
function wiringProblems(src: string, fns: string[]): string[] {
  const out: string[] = [];
  for (const fn of fns) {
    const args = callArgs(src, fn);
    if (args.length === 0) out.push(`no ${fn}(`);
    for (const a of args) if (NARROWED.test(a) || /\.filter\(/.test(a)) out.push(`${fn}(${a})`);
  }
  return out;
}

describe('NP-W7: the pages compute on the whole list', () => {
  it('/travel computes both from list.trips, never a narrowed list', () => {
    const src = strip(read('app/travel/page.tsx'));
    expect(wiringProblems(src, ['firstTimePlaces', 'newPlaceHistory'])).toEqual([]);
    expect(callArgs(src, 'firstTimePlaces')).toEqual(['list.trips']);
    expect(callArgs(src, 'newPlaceHistory')).toEqual(['list.trips']);
  });
  it('the scan flags a call on forYear, itemsForWho(...) or a filter (the scan bites)', () => {
    expect(wiringProblems('const m = firstTimePlaces(forYear);', ['firstTimePlaces'])).toEqual(['firstTimePlaces(forYear)']);
    expect(wiringProblems('const h = newPlaceHistory(itemsForWho(list.trips, who));', ['newPlaceHistory'])).toHaveLength(1);
    expect(wiringProblems('const h = newPlaceHistory(list.trips.filter((t) => t.tab === "past"));', ['newPlaceHistory'])).toHaveLength(1);
    expect(wiringProblems('const h = 1;', ['newPlaceHistory'])).toEqual(['no newPlaceHistory(']);
  });
  it("/travel/[id] reads both tabs, each with its own catch to a fixed log line and null, and passes them only through newPlaceHistory", () => {
    const src = strip(read('app/travel/[id]/page.tsx'));
    expect(callArgs(src, 'listTrips')).toEqual(["viewer, 'upcoming'", "viewer, 'past'"]);
    for (const tab of ['upcoming', 'past']) {
      expect(src).toMatch(new RegExp(`listTrips\\(viewer, '${tab}'\\)\\.catch\\(\\(err: unknown\\): TripListResponse \\| null => \\{ logFailure\\('travel history load failed', err\\); return null; \\}\\)`));
    }
    expect(wiringProblems(src, ['newPlaceHistory'])).toEqual([]);
    expect(callArgs(src, 'newPlaceHistory')).toEqual(['[...upcoming.trips, ...past.trips]']);
    expect(src).not.toMatch(/\.filter\(/);
    expect(src).toContain('history={history}');
    expect(src).toContain('upcoming === null || past === null ? null');
  });
});

// ─── NP-W8 ───────────────────────────────────────────────────────────────────────────────────

const CHANGED = ['TripItemsList', 'TripPlacesEdit', 'TripItemHeader', 'TripItemForm', 'TripItemAddControl', 'TripPlaceAdder'].map((c) => `components/${c}.tsx`);
/** The `<input>` and `<select>` tags whose classes lack `text-base sm:text-sm` (a `FIELD` constant resolved). */
function smallFields(file: string, text: string): { fields: number; problems: string[] } {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const field = text.match(/const FIELD = '([^']*)'/)?.[1] ?? '';
  let fields = 0;
  const problems: string[] = [];
  const walk = (n: ts.Node) => {
    if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && ['input', 'select'].includes(n.tagName.getText(sf))) {
      fields += 1;
      const cls = n.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(sf) === 'className');
      const raw = cls && ts.isJsxAttribute(cls) ? cls.initializer?.getText(sf) ?? '' : '';
      const value = raw.includes('FIELD') ? `${raw} ${field}` : raw;
      if (!/(^|[\s"'`])text-base sm:text-sm([\s"'`]|$)/.test(value)) problems.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`);
    }
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return { fields, problems };
}
/** `useEffect(` per file, as measured on HEAD before TR1ae: the marks add none. */
const EFFECTS: Record<string, number> = {
  'components/TripItemsList.tsx': 0, 'components/TripPlacesEdit.tsx': 1, 'components/TripItemHeader.tsx': 1,
  'components/TripItemForm.tsx': 0, 'components/TripItemAddControl.tsx': 2, 'components/TripPlaceAdder.tsx': 1,
};

describe('NP-W8: fields, phone and no browser fetch', () => {
  it('every input and select of the changed components is 16 px on a phone', () => {
    let total = 0;
    for (const f of CHANGED) {
      const { fields, problems } = smallFields(f, read(f));
      total += fields;
      expect(problems, f).toEqual([]);
    }
    expect(total).toBeGreaterThan(3);
  });
  it('the field check bites on a 14 px field', () => {
    expect(smallFields('bad.tsx', 'const x = <input className="text-sm" />;').problems).toEqual(['bad.tsx:1']);
    expect(smallFields('ok.tsx', 'const x = <select className="text-base sm:text-sm" />;').problems).toEqual([]);
  });
  it('no dangerouslySetInnerHTML, reduce, confirm or fetch, and no effect added for the history', () => {
    for (const f of CHANGED) {
      const src = strip(read(f));
      expect(src, f).not.toMatch(/dangerouslySetInnerHTML|\.reduce\(|\bconfirm\(|\bfetch\(/);
      expect(src.split('useEffect(').length - 1, f).toBe(EFFECTS[f]);
    }
  });
});

// ─── NP-W9 ───────────────────────────────────────────────────────────────────────────────────

describe('NP-W9: the pure module', () => {
  const src = read('lib/travel/newPlaces.ts');
  it('imports only contracts, the trips domain and the places helpers', () => {
    const froms = [...src.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    expect(froms.length).toBeGreaterThan(0);
    for (const f of froms) expect(f, f).toMatch(/^(@b8\/contracts\/[\w-]+|@\/lib\/domain\/trips|@\/lib\/places\/[\w-]+)$/);
    expect(src).not.toMatch(/from '(react|next\/[^']*|@\/lib\/db|@\/lib\/tripsStore|@\/lib\/travelStore)'/);
  });
  it('reads no clock and no randomness', () => {
    expect(strip(src)).not.toMatch(/new Date\(|Date\.now\(|Math\.random\(/);
  });
  it('the history handed to the form is the slim one', () => {
    const [slim] = newPlaceHistory([SUMMARY(9, { name: 'ZQNP Secret' })]);
    expect(JSON.stringify(slim)).not.toContain('ZQNP Secret');
  });
});
