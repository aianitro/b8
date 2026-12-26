// TV1a amendment A2, B1 — the old trip page meets an undated travel item (plan/tasks/TV1-travel-unify/SPEC.md). The
// pre-existing Ui tests may change only their fixture shape, so the three null-safety rules A2 asks for are proved here,
// by static render in the style of `lib/tripsUi.test.ts` (no browser, no jsdom):
//   1. the header of an undated item renders "Date unknown" and never throws, and a dated item's header is unchanged;
//   2. the edit form of an undated item opens with no period preset;
//   3. Suggested shows nothing for a null window.
//
// EVERYTHING IS FABRICATED: `ZQTV` names, small round figures, no currency sign.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { TRIP_UNDATED_LABEL, type TripDetail } from '@b8/contracts/trips';
import TripHeader from '@/components/TripHeader';
import TripSuggestions from '@/components/TripSuggestions';
import TripForm from '@/components/TripForm';

// The client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const DATED: TripDetail = {
  id: 21, name: 'ZQTV Dated', note: null, precision: 'day', start: '2099-12-30', end: '2100-01-02',
  periodStart: '2099-12-30', periodEnd: '2100-01-02', periodLabel: 'Dec 30, 2099 – Jan 2, 2100', spansTwoYears: true, tab: 'upcoming',
  went: false, needsConfirm: false, places: [], memberIds: [],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null,
  lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
};
const UNDATED: TripDetail = {
  ...DATED, id: 22, name: 'ZQTV Undated', precision: null, start: null, end: null, periodStart: null, periodEnd: null,
  periodLabel: TRIP_UNDATED_LABEL, spansTwoYears: null, tab: 'past',
};

describe('the header of an undated item', () => {
  it('renders "Date unknown" and no "spans two years" note, without throwing', () => {
    const text = textOf(renderToStaticMarkup(createElement(TripHeader, { trip: UNDATED })));
    expect(text).toContain('ZQTV Undated');
    expect(text).toContain('Date unknown');
    expect(text).not.toContain('spans two years');
  });

  it('a dated trip spanning two years still shows its note with the start year', () => {
    const text = textOf(renderToStaticMarkup(createElement(TripHeader, { trip: DATED })));
    expect(text).toContain('Dec 30, 2099 – Jan 2, 2100');
    expect(text).toContain('spans two years · counts in 2099');
  });
});

describe('the edit form of an undated item', () => {
  it('is built with no period preset: the form\'s default unit and blank dates', () => {
    const src = read('components/TripHeader.tsx');
    expect(src).toContain("precision: trip.precision ?? 'month', start: trip.start ?? '', end: trip.end ?? ''");
  });

  it('that initial value renders with every date field empty', () => {
    const html = renderToStaticMarkup(createElement(TripForm, {
      initial: { name: 'ZQTV Undated', note: '', precision: 'month', start: '', end: '', budget: '' },
      submitLabel: 'Save trip', onSubmit: async () => {}, onCancel: () => {},
    }));
    const values = [...html.matchAll(/<(?:input|select)[^>]*\bvalue="([^"]*)"/g)].map((m) => m[1]);
    expect(values).not.toContain('2099');
    expect(html).not.toMatch(/value="\d{4}-\d{2}(-\d{2})?"/);
  });

  it('saving it with the dates still blank leaves the period out of the request; a dated trip sends it as before', () => {
    const src = read('components/TripHeader.tsx');
    expect(src).toContain("const keepUndated = trip.precision === null && v.start === '';");
    expect(src).toContain('...(keepUndated ? {} : { precision: v.precision, start: v.start, end: v.end })');
  });
});

describe('Suggested of an undated item', () => {
  it('shows nothing for a null window', () => {
    const html = renderToStaticMarkup(createElement(TripSuggestions, {
      trip: UNDATED, data: { windowFrom: null, windowTo: null, total: 0, suggestions: [], dismissed: [] },
    }));
    expect(html).toBe('');
  });

  it('a dated window still renders the section', () => {
    const html = renderToStaticMarkup(createElement(TripSuggestions, {
      trip: DATED, data: { windowFrom: '2098-12-30', windowTo: '2100-01-09', total: 0, suggestions: [], dismissed: [] },
    }));
    expect(textOf(html)).toContain('Suggested');
  });
});

describe('the trip page', () => {
  // TV1b: the trip page is /travel/[id] and its plan-keyed Places section is gone (D3, D8). What it reads of the date is
  // the item's tab alone (an undated item is past), so a null end is never read: the fare line is for upcoming items.
  it('treats an undated item as ended for its Places section instead of reading a null end', () => {
    const page = read('app/travel/[id]/page.tsx');
    expect(page).toContain("trip.tab === 'upcoming'");
    expect(page).not.toMatch(/trip\.periodEnd|trip\.start\b|\.slice\(/);
  });
});
