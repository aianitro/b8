// TR1b — the Suggested section by its source and by static render (T1B-UI1 to UI5), in the style of
// `tripsUi.test.ts`: no browser and no jsdom. What the page serves over real HTTP is the surface
// script's H27; what it looks like at 1440 and 390 px, and what its buttons do, is the scratch harness's.
//
// EVERYTHING IS FABRICATED: `ZQ1B` names, small figures, ids made up here, and no dollar sign before a
// digit anywhere in this file (acceptance #23).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import type { TripCandidate, TripDetail, TripSuggestionsResponse } from '@b8/contracts/trips';
import TripSuggestions from '@/components/TripSuggestions';

// The client component asks for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
const COMPONENT = 'components/TripSuggestions.tsx';
// The currency sign is joined at run time, so no dollar figure is written into this tracked file (#23).
const USD = '$';

const DETAIL: TripDetail = {
  id: 7, name: 'ZQ1B Trip Harbour', note: null, precision: 'month', start: '2027-04', end: '2027-04',
  periodStart: '2027-04-01', periodEnd: '2027-04-30', periodLabel: 'April 2027', spansTwoYears: false, tab: 'upcoming',
  // TV1a (A2): every trip payload carries the travel-item keys; a dated trip with no places or members.
  went: false, needsConfirm: false, places: [], cities: [], memberIds: [],
  estimate: '100.00', actual: '0.00', difference: '100.00', chargeCount: 0,
  budget: null, budgetDifference: null, coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
  lines: [{ id: 1, kind: 'hotel', label: 'ZQ1B Hotel', estimate: '100.00', actual: '0.00', difference: '100.00', chargeCount: 0 }],
  unplaced: { actual: '0.00', chargeCount: 0 },
  charges: [],
};
const ITEM = (id: number, over: Partial<TripCandidate> = {}): TripCandidate => ({
  transactionId: id, date: '2027-03-10', amount: '12.50', merchant: `ZQ1BPLAIN ${id}`, mappedCategory: 'Travel', ...over,
});
const DATA = (over: Partial<TripSuggestionsResponse> = {}): TripSuggestionsResponse => ({
  windowFrom: '2026-04-01', windowTo: '2027-05-07', total: 0, suggestions: [], dismissed: [], ...over,
});
const render = (data: TripSuggestionsResponse) => renderToStaticMarkup(createElement(TripSuggestions, { trip: DETAIL, data }));

/** Every `<input>`, `<select>` and `<textarea>` whose className lacks `text-base sm:text-sm` (the TR1a scan). */
function fieldClassProblems(file: string, text: string): string[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: string[] = [];
  const walk = (n: ts.Node): void => {
    if (ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) {
      const tag = n.tagName.getText(sf);
      if (['input', 'select', 'textarea'].includes(tag)) {
        const cls = n.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(sf) === 'className');
        const value = cls && ts.isJsxAttribute(cls) ? cls.initializer?.getText(sf) ?? '' : '';
        if (!/(^|[\s"'`])text-base sm:text-sm([\s"'`]|$)/.test(value)) out.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} <${tag}>`);
      }
    }
    ts.forEachChild(n, walk);
  };
  walk(sf);
  return out;
}

/** Every `tripRequest('<METHOD>', \`<path>\`…)` in a source, as `METHOD path` with the template kept. */
function requestsIn(src: string): string[] {
  return [...stripComments(src).matchAll(/tripRequest(?:<[^>]*>)?\(\s*'([A-Z]+)',\s*`([^`]*)`/g)].map((m) => `${m[1]} ${m[2]}`);
}

describe('trip suggestions UI (TR1b)', () => {
  it('T1B-UI1: the trip page renders TripSuggestions after TripCharges and before TripCandidates, for pageViewer, with no Date', () => {
    const page = read('app/travel/[id]/page.tsx'); // TV1b: the trip page moved to /travel/[id]
    const at = (s: string) => page.indexOf(s);
    expect(at('<TripCharges')).toBeGreaterThan(0);
    expect(at('<TripSuggestions')).toBeGreaterThan(at('<TripCharges'));
    expect(at('<TripCandidates')).toBeGreaterThan(at('<TripSuggestions'));
    expect(page).toMatch(/const viewer = await pageViewer\(/);
    expect(page).toMatch(/suggestions\(viewer, id\)/);
    expect(stripComments(page)).not.toMatch(/new Date/);
  });

  it('T1B-UI2: fields are 16 px on touch, no money math, the literal texts and markers are present, and the component is in TRIP_COMPONENTS', () => {
    const src = read(COMPONENT);
    expect(fieldClassProblems(COMPONENT, src)).toEqual([]);
    expect((src.match(/<(input|select|textarea)\b/g) ?? []).length).toBeGreaterThanOrEqual(1);
    expect(fieldClassProblems('x.tsx', 'const a = <select className="text-sm" />;')).toEqual(['x.tsx:1 <select>']);
    const code = stripComments(src);
    for (const re of [/\.reduce\(/, /\+=/, /\bNumber\(/, /\bparseFloat\(/]) expect({ re: re.source, hit: re.test(code) }).toEqual({ re: re.source, hit: false });
    for (const literal of ['Not this trip', 'Add to trip', 'Suggest again', 'data-suggestion-id', 'data-dismissed-id']) expect(src).toContain(literal);
    expect(read('lib/tripsUi.test.ts')).toContain(`'${COMPONENT}'`);
  });

  it('T1B-UI3: heading, caption from the window, rows with signed amounts, overflow sentence, Dismissed disclosure, and the empty sentence', () => {
    const rows = Array.from({ length: 25 }, (_, i) => ITEM(100 + i));
    rows[1] = ITEM(101, { amount: '-40.00', merchant: 'ZQ1BPLAIN refund' });
    rows[2] = ITEM(102, { merchant: null });
    const html = render(DATA({ total: 30, suggestions: rows, dismissed: [ITEM(200), ITEM(201)] }));
    const text = textOf(html);
    expect(html).toContain('>Suggested</h2>');
    expect(text).toContain('Travel charges on no trip, dated from Apr 1, 2026 to May 7, 2027.');
    expect(text).not.toContain('Mar 31');
    expect((html.match(/data-suggestion-id=/g) ?? []).length).toBe(25);
    const row = (id: number) => {
      const at = html.lastIndexOf('<li', html.indexOf(`data-suggestion-id="${id}"`));
      return html.slice(at, html.indexOf('</li>', at));
    };
    expect(textOf(row(100))).toContain(`ZQ1BPLAIN 100 Mar 10, 2027 ${USD}12.50`);
    expect(textOf(row(100))).toContain('Not on a planned item');
    expect(textOf(row(100))).toContain('ZQ1B Hotel');
    expect(textOf(row(100))).toMatch(/Add to trip Not this trip$/);
    expect(textOf(row(101))).toContain(`+${USD}40.00`);
    expect(row(101)).toMatch(/text-green-600[^>]*>\+\$40\.00/);
    expect(textOf(row(102)).startsWith('Transaction ')).toBe(true);
    expect(text).toContain('Showing the newest 25 of 30. The rest are in Add charges below.');
    expect(text).toContain('Dismissed (2)');
    expect(html).toMatch(/<details[^>]*>/);
    expect(html).not.toMatch(/<details[^>]*\bopen/);
    expect((html.match(/data-dismissed-id=/g) ?? []).length).toBe(2);
    expect((text.match(/Suggest again/g) ?? []).length).toBe(2);
    expect(text).not.toContain('No Travel charges near these dates');

    // Exactly 25 and total 25: no overflow sentence.
    expect(textOf(render(DATA({ total: 25, suggestions: rows })))).not.toContain('Showing the newest');

    // Both lists empty: the sentence, no list, no disclosure.
    const empty = render(DATA());
    expect(textOf(empty)).toBe('Suggested Travel charges on no trip, dated from Apr 1, 2026 to May 7, 2027. No Travel charges near these dates are waiting for a trip.');
    expect(empty).not.toContain('<ul');
    expect(empty).not.toContain('<details');
  });

  it('T1B-UI4: Not this trip only PUTs a dismissal, Suggest again only DELETEs one, and Add to trip is the existing link PUT', () => {
    const src = read(COMPONENT);
    expect(requestsIn(src).sort()).toEqual([
      'DELETE /api/v1/trips/${trip.id}/dismissals/${c.transactionId}',
      'PUT /api/v1/transactions/${c.transactionId}/trip',
      'PUT /api/v1/trips/${trip.id}/dismissals/${c.transactionId}',
    ].sort());
    const code = stripComments(src);
    const body = (name: string) => code.slice(code.indexOf(`const ${name} = `), code.indexOf('\n', code.indexOf(`const ${name} = `)));
    expect(body('dismiss')).toMatch(/tripRequest\('PUT', `\/api\/v1\/trips\/[^`]*\/dismissals\//);
    expect(body('undo')).toMatch(/tripRequest\('DELETE', `\/api\/v1\/trips\/[^`]*\/dismissals\//);
    expect(body('add')).toContain("tripRequest('PUT', `/api/v1/transactions/${c.transactionId}/trip`");
    // The only mention of the transactions API is that one link PUT, and no other fetch.
    expect((code.match(/\/api\/v1\/transactions\//g) ?? []).length).toBe(1);
    expect(code).not.toMatch(/\bfetch\(/);
    expect(requestsIn("tripRequest('GET', `/x`)")).toEqual(['GET /x']);
  });

  it('T1B-UI5: the /trips list, its roll-up and its page carry no word "suggest"', () => {
    // TV1b: the list is /travel's, drawn by TripItemsList.
    for (const f of ['components/TripsList.tsx', 'components/TripRollup.tsx', 'app/travel/page.tsx', 'components/TripItemsList.tsx']) {
      expect({ f, hit: /suggest/i.test(read(f)) }).toEqual({ f, hit: false });
    }
  });
});
