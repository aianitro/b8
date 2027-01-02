// TR1w (plan/tasks/TR1w-trip-inline-edit/SPEC.md, prerequisite P1, acceptance #3) — the markup pin for the travel item
// form. TR1w takes Edit mode off /travel/<id> and shares the period controls and the place pickers between the Add form and
// the new inline editors. The Add form must come out of that extraction byte for byte as it was, and so must the edit
// path inside `TripItemForm` (now unreachable from the UI, kept by SPEC Q1). A string render is the one place where "the
// same markup" is checkable without a browser, so each case below is rendered with `renderToStaticMarkup` and its SHA-256
// compared with a constant. A class string, an attribute order, a `data-*` name or a changed initial state that changes
// the first render changes a hash, and the hash cannot be re-measured from the edited tree without that being visible in
// the diff of this file.
//
// TR1ac (plan/tasks/TR1ac-one-place-search/SPEC.md, prerequisite P1, PS-22) REPLACES THE ADDER, NOT THE FORM. The place
// adder (`TripPlaceAdder`) is rewritten by design into one search field, so its markup may change; every other byte of
// the form may not. Each render therefore has its adder region (from the adder's root element up to the Places
// fieldset's close) swapped for the literal `<!--ADDER-->` before it is hashed. The constants were measured on HEAD
// 108f020 BEFORE any edit to `TripPlaceAdder.tsx`, with the OLD region regex (the old adder started at its "What to add"
// switch); the test now uses the NEW region regex (the new adder's `data-place-search` root). Each regex must match
// exactly once per render: a region that matched nothing would leave the adder inside the hash, and one that matched twice
// would mean two adders; either fails here rather than passing on a hash of the wrong thing.
//
// EVERYTHING IS FABRICATED: members `ZQTW Ann`, `ZQTW Bob`, items `ZQTW …`, typed place `Zqville`, town `Zqtown`. No money
// figure. `today` is the literal `2030-06-15`, never a clock.

import { createHash } from 'node:crypto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { TripDetail } from '@b8/contracts/trips';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), usePathname: () => '/travel' }));

import TripItemForm from '@/components/TripItemForm';

const TODAY = '2030-06-15';
const MEMBERS = [{ id: 1, displayName: 'ZQTW Ann' }, { id: 2, displayName: 'ZQTW Bob' }];

const DATED: TripDetail = {
  id: 71, name: 'ZQTW Loop', note: 'ZQTW note', precision: 'day', start: '2031-03-10', end: '2031-03-20',
  periodStart: '2031-03-10', periodEnd: '2031-03-20', periodLabel: 'Mar 10 – 20, 2031', spansTwoYears: false, tab: 'upcoming',
  went: false, needsConfirm: false,
  places: [
    { kind: 'country', code: 'FR', visitedOn: '2031-03-12' },
    { kind: 'country', code: 'JP', name: 'Zqville', visitedOn: null },
    { kind: 'park', code: 'yose', visitedOn: null },
  ],
  cities: [{ name: 'Zqtown', parentKind: 'country', code: 'FR', source: 'geocoded', visitedOn: '2031-03-14', onList: true }],
  memberIds: [1],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: '12.50', budgetDifference: '12.50', coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
  lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
};
const PENDING: TripDetail = {
  ...DATED, id: 72, name: 'ZQTW Pending', start: '2029-05-01', end: '2029-05-04', periodStart: '2029-05-01', periodEnd: '2029-05-04',
  periodLabel: 'May 1 – 4, 2029', tab: 'past', needsConfirm: true, budget: null, budgetDifference: null, note: null,
};
const UNDATED: TripDetail = {
  ...DATED, id: 73, name: 'ZQTW Undated', precision: null, start: null, end: null, periodStart: null, periodEnd: null,
  periodLabel: 'Date unknown', tab: 'past', went: true, budget: null, budgetDifference: null,
};

const render = (item: TripDetail | null, initialPlaces?: { kind: 'country'; code: string }[]) =>
  renderToStaticMarkup(createElement(TripItemForm, { item, members: MEMBERS, today: TODAY, onDone: () => {}, initialPlaces }));
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

const PLACEHOLDER = '<!--ADDER-->';
/** The adder region of TR1ac: the search's root element up to the Places fieldset's close. */
const ADDER_REGION = /<div data-place-search=""[\s\S]*?(?=<\/fieldset>)/g;
/** The adder region as it was at HEAD 108f020 (the "What to add" switch onward); used only by the measuring hook. */
const OLD_ADDER_REGION = /<div role="group" aria-label="What to add"[\s\S]*?(?=<\/fieldset>)/g;

/** The render with its one adder region replaced; throws unless the region occurs exactly once. */
function withoutAdder(html: string, region: RegExp): string {
  const hits = html.match(region) ?? [];
  if (hits.length !== 1) throw new Error(`adder region matched ${hits.length} times, expected exactly 1`);
  const out = html.replace(region, PLACEHOLDER);
  if (out.split(PLACEHOLDER).length !== 2) throw new Error('placeholder must appear exactly once');
  return out;
}

/**
 * TR1av (plan/tasks/TR1av-place-visit-range/SPEC.md R9, "Existing tests that change"): every chip whose date field holds a
 * day now carries one "+ to" control after that field, which the spec adds on purpose. Exactly `n` of them are cut out
 * before hashing, so the SAME pinned hashes prove every other byte of the form is unchanged (no constant is re-pinned).
 */
function withoutRangeControls(html: string, n: number): string {
  const to = html.match(/<button type="button" data-place-date-to-add=""[^>]*>\+ to<\/button>/g) ?? [];
  expect(to.length).toBe(n);
  // TR1av G3 B2: each chip's date-and-remove span now wraps inside the chip (`min-w-0 max-w-full flex-wrap`) and each chip
  // date field gained `max-w-full`, so a range never leaves the chip's border on a phone. Exactly those two class strings
  // are put back to their old text (one span and one field per chip, counted) before hashing, so the same pinned hashes
  // still prove every other byte is unchanged.
  const chips = (html.match(/<li [^>]*rounded-2xl/g) ?? []).length;
  const span = 'class="flex min-w-0 max-w-full flex-wrap items-center gap-1"';
  expect(html.split(span).length - 1).toBe(chips);
  const field = 'min-h-11 min-w-0 max-w-full rounded-md border border-gray-200';
  expect(html.split(`data-place-date="" `).length - 1).toBe(chips);
  // G3 N5: the field restore is counted too, so it cannot absorb a new element carrying the same class string.
  const dateInputs = html.split(`data-place-date="" `).length - 1 + html.split(`data-place-date-until="" `).length - 1;
  expect(html.split(`${field} bg-white px-2 text-base`).length - 1).toBe(dateInputs);
  return to.reduce((h, b) => h.replace(b, ''), html)
    .replaceAll(span, 'class="flex items-center gap-1"')
    .replaceAll(`${field} bg-white px-2 text-base`, 'min-h-11 min-w-0 rounded-md border border-gray-200 bg-white px-2 text-base');
}

const CASES = {
  addBlank: () => render(null),
  addWithPlaces: () => withoutRangeControls(render(null, [{ kind: 'country', code: 'FR' }, { kind: 'country', code: 'JP' }]), 0),
  // TR1av: each of the three items has two dated chips (France and Zqtown), so two "+ to" controls; the Add form's two
  // chips have no date, so none.
  editDated: () => withoutRangeControls(render(DATED), 2),
  editPending: () => withoutRangeControls(render(PENDING), 2),
  editUndated: () => withoutRangeControls(render(UNDATED), 2),
} as const;

/** Measured on HEAD 108f020 before `TripPlaceAdder.tsx` was touched (TR1ac EVIDENCE.md, "P1 measurement"). */
// TR1aw re-pin (plan/tasks/TR1aw-trip-mode/EVIDENCE.md): the two Add cases now hold the Trip type control (R12); with it cut
// out they equal the HEAD 108f020 values (measured and recorded there). The Edit cases draw no control and are unchanged.
// Trip type icon switch re-pin (owner 2027-01-01): only the Trip type radiogroup changed; cut out, the bytes equal the TR1aw values.
// Trip type moved below Who went (owner 2027-01-01): a pure move of the Trip type block; Edit cases unchanged.
const HASHES: Record<keyof typeof CASES, string> = {
  addBlank: 'ce2467e97915dfbbdca1403501683bd2caf161a793fd6cf3fbb3d08a06ced05b',
  addWithPlaces: '775759a58b26075233f7e517f7fd4b317f33de85bb4f38632b8e0e2605e71c86',
  editDated: '6e5b6ff8f7f925f323e8a71fdd771b58d1e6c9faac59410c838a24b9b63d830a',
  editPending: 'a59ae8c6e336fd3172122e21a9af33bf647577b658d91aa5598988714a8f00a5',
  editUndated: '817f47a97be410f3960fad1c67d47ce7dea2a8b6e4ce669d39e11a9eb2a1a0c1',
};

describe('TR1ac P1: TripItemForm renders byte for byte as at HEAD 108f020 outside the place adder', () => {
  it('Add with nothing typed', () => {
    expect(sha(withoutAdder(CASES.addBlank(), ADDER_REGION))).toBe(HASHES.addBlank);
  });
  it('Add opened from "Plan a trip" with two places', () => {
    expect(sha(withoutAdder(CASES.addWithPlaces(), ADDER_REGION))).toBe(HASHES.addWithPlaces);
  });
  it('the edit path on a dated item with places, cities and a member', () => {
    expect(sha(withoutAdder(CASES.editDated(), ADDER_REGION))).toBe(HASHES.editDated);
  });
  it('the edit path on a pending ("Did you go?") item', () => {
    expect(sha(withoutAdder(CASES.editPending(), ADDER_REGION))).toBe(HASHES.editPending);
  });
  it('the edit path on an undated item', () => {
    expect(sha(withoutAdder(CASES.editUndated(), ADDER_REGION))).toBe(HASHES.editUndated);
  });
  it('the region check itself refuses a render with no adder or with two', () => {
    const html = CASES.addBlank();
    expect(() => withoutAdder(html.replace(ADDER_REGION, ''), ADDER_REGION)).toThrow(/matched 0 times/);
    const doubled = html.replace(/<\/fieldset>/, `</fieldset><fieldset><div data-place-search="">x</div></fieldset>`);
    expect(() => withoutAdder(doubled, ADDER_REGION)).toThrow(/matched 2 times/);
  });
});

if (process.env.TR1AC_PRINT_HASHES === '1') {
  // The measuring hook (EVIDENCE.md). `old` uses the HEAD region regex and was run once at HEAD 108f020 to fill in the
  // constants above; `new` uses the current region regex and is run on the edited tree to show the same values.
  const region = process.env.TR1AC_REGION === 'old' ? OLD_ADDER_REGION : ADDER_REGION;
  console.log(JSON.stringify(Object.fromEntries(Object.entries(CASES).map(([k, f]) => [k, sha(withoutAdder(f(), region))]))));
}
