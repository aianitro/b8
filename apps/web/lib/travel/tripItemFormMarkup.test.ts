// TR1w (plan/tasks/TR1w-trip-inline-edit/SPEC.md, prerequisite P1, acceptance #3) — the markup pin for the travel item
// form. TR1w takes Edit mode off /travel/<id> and shares the period controls and the place pickers between the Add form and
// the new inline editors. The Add form must come out of that extraction byte for byte as it was, and so must the edit
// path inside `TripItemForm` (now unreachable from the UI, kept by SPEC Q1). A string render is the one place where "the
// same markup" is checkable without a browser, so each case below is rendered with `renderToStaticMarkup` and its SHA-256
// compared with a constant measured on HEAD fafa658 BEFORE any edit to `TripItemForm.tsx` (the measuring command and its
// output are in the task's EVIDENCE.md). A class string, an attribute order, a `data-*` name or a changed initial state
// that changes the first render changes a hash, and the hash cannot be re-measured from the edited tree without that
// being visible in the diff of this file.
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
  cities: [{ name: 'Zqtown', parentKind: 'country', code: 'FR', source: 'geocoded', visitedOn: '2031-03-14' }],
  memberIds: [1],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: '12.50', budgetDifference: '12.50',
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

/** Measured on HEAD fafa658 before `TripItemForm.tsx` was touched (EVIDENCE.md, "P1 measurement"). */
const HASHES = {
  addBlank: '2c813c754a8cae1c3b791241592ad354d7fe215e4a4712f27e3648c09be5f78a',
  addWithPlaces: '77d39c69fa2df6369113a03d922c6fae098c2c38e709012f6c258e5d7904de60',
  editDated: 'e7257a1047aba9f609eb716a6ae9199d1cfe1d6fb2ab6f909c3d7f6024248084',
  editPending: '8cf12a69e9f5cbace8ad400b99cd0fd5330b623fc47f51051a0d141740bcf7ee',
  editUndated: '42f44b53eddabf559bd30acaf2e383e560a7370dfbd85644ae7d46c202634dfe',
};

describe('TR1w P1: TripItemForm renders byte for byte as at HEAD fafa658', () => {
  it('Add with nothing typed', () => {
    expect(sha(render(null))).toBe(HASHES.addBlank);
  });
  it('Add opened from "Plan a trip" with two places', () => {
    expect(sha(render(null, [{ kind: 'country', code: 'FR' }, { kind: 'country', code: 'JP' }]))).toBe(HASHES.addWithPlaces);
  });
  it('the edit path on a dated item with places, cities and a member', () => {
    expect(sha(render(DATED))).toBe(HASHES.editDated);
  });
  it('the edit path on a pending ("Did you go?") item', () => {
    expect(sha(render(PENDING))).toBe(HASHES.editPending);
  });
  it('the edit path on an undated item', () => {
    expect(sha(render(UNDATED))).toBe(HASHES.editUndated);
  });
});

if (process.env.TR1W_PRINT_HASHES === '1') {
  // The measuring hook used once at HEAD (EVIDENCE.md): prints each render's hash so the constants above can be filled in.
  console.log(JSON.stringify({
    addBlank: sha(render(null)),
    addWithPlaces: sha(render(null, [{ kind: 'country', code: 'FR' }, { kind: 'country', code: 'JP' }])),
    editDated: sha(render(DATED)),
    editPending: sha(render(PENDING)),
    editUndated: sha(render(UNDATED)),
  }));
}
