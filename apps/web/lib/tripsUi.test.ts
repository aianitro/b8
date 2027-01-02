// TR1a — the trips UI by its source and by static render (T1A-UI1 to UI6), in the style of
// `loyaltyBalancesUi.test.ts`: no browser and no jsdom here. What the pages serve over real HTTP is
// the surface script's H26; what they look like at 1440 and 390 px is the scratch harness's.
//
// EVERYTHING IS FABRICATED: `ZQ1A` names, small figures, ids made up here, and no dollar sign before
// a digit anywhere in this file (acceptance #17).
//
// TV1d: the old trip form, its Add control and the old trip head went with the old place model. Their
// live successors (`TripItemForm`, `TripItemAddControl`, `TripItemHeader`, which "keeps its rules")
// take their places in the scanned list, and T1A-UI6's delete-behind-a-confirmation assertions now read
// `TripItemHeader`, whose button says "Delete item" where the old one said "Delete trip".

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import type { TripDetail } from '@b8/contracts/trips';
import { showsTripPicker } from '@/components/TripPicker';
import TripItemHeader from '@/components/TripItemHeader';
import TripLines from '@/components/TripLines';
import TripsTabs from '@/components/TripsTabs';

// The client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** Every component this task added, and the two pages. */
const TRIP_COMPONENTS = [
  // TV1d: the travel item form, Add control and head replace the removed trip form, Add control and head.
  'components/TripItemForm.tsx', 'components/TripItemAddControl.tsx', 'components/TripsTabs.tsx', 'components/TripRollup.tsx',
  'components/TripsList.tsx', 'components/TripItemHeader.tsx', 'components/TripLines.tsx', 'components/TripCharges.tsx',
  'components/TripCandidates.tsx', 'components/TripPicker.tsx', 'components/TripSuggestions.tsx',
  'components/TripFigures.tsx',
  // TR1w: the inline editors of the item page, and the period controls and pickers shared with the Add form.
  'components/TripPeriodFields.tsx', 'components/TripPlaceAdder.tsx', 'components/TripFieldStatus.tsx',
  'components/TripNameEdit.tsx', 'components/TripNoteEdit.tsx', 'components/TripDatesEdit.tsx',
  'components/TripPlacesEdit.tsx', 'components/TripMembersEdit.tsx', 'components/TripBudgetEdit.tsx',
];
// TV1b: /trips and /trips/[id] moved to /travel and /travel/[id] (the old URLs redirect).
const TRIP_PAGES = ['app/travel/page.tsx', 'app/travel/[id]/page.tsx'];

const parse = (file: string, text: string) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}

/** Every `<input>`, `<select>` and `<textarea>` in `text` whose className lacks `text-base sm:text-sm`. */
function fieldClassProblems(file: string, text: string): string[] {
  const sf = parse(file, text);
  const out: string[] = [];
  walk(sf, (n) => {
    if (!ts.isJsxSelfClosingElement(n) && !ts.isJsxOpeningElement(n)) return;
    const tag = n.tagName.getText(sf);
    if (!['input', 'select', 'textarea'].includes(tag)) return;
    const cls = n.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(sf) === 'className');
    const raw = cls && ts.isJsxAttribute(cls) ? cls.initializer?.getText(sf) ?? '' : '';
    // TV1d: a className built from the file's FIELD constant carries the classes through it (the travel
    // item form, scanned here since the old trip form went, styles its fields that way; the same rule as
    // `placePlansUi.test.ts`).
    const value = raw.includes('FIELD') ? `${raw} ${text.match(/const FIELD = '([^']*)'/)?.[1] ?? ''}` : raw;
    if (!/(^|[\s"'`])text-base sm:text-sm([\s"'`]|$)/.test(value)) {
      out.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} <${tag}>`);
    }
  });
  return out;
}

/** Money arithmetic in a component: a reduce, a `+=`, a Number() or parseFloat() anywhere in it. */
function moneyMathProblems(file: string, text: string): string[] {
  const code = text.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  return [/\.reduce\(/, /\+=/, /\bNumber\(/, /\bparseFloat\(/]
    .filter((re) => re.test(code)).map((re) => `${file}: ${re.source}`);
}

const LINE = (id: number, over: Partial<TripDetail['lines'][number]> = {}): TripDetail['lines'][number] => ({
  id, kind: 'hotel', label: `ZQ1A Line ${id}`, estimate: '100.00', actual: '0.00', difference: '100.00', chargeCount: 0, ...over,
});
const DETAIL: TripDetail = {
  id: 7, name: 'ZQ1A Trip Harbour', note: null, precision: 'month', start: '2099-04', end: '2099-04',
  periodStart: '2099-04-01', periodEnd: '2099-04-30', periodLabel: 'April 2099', spansTwoYears: false, tab: 'upcoming',
  // TV1a (A2): every trip payload carries the travel-item keys; a dated trip with no places or members.
  went: false, needsConfirm: false, places: [], cities: [], memberIds: [],
  estimate: '350.00', actual: '60.00', difference: '290.00', chargeCount: 2,
  budget: null, budgetDifference: null, coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
  lines: [LINE(1), LINE(2, { kind: 'flight', estimate: '250.00', actual: '60.00', difference: '190.00', chargeCount: 2 })],
  unplaced: { actual: '0.00', chargeCount: 0 },
  charges: [],
};

describe('trips UI', () => {
  // TV1b (D13): one Travel entry replaces Trips (and Places); Nights & Miles is a child page with no entry of its own.
  it('T1A-UI1: the sidebar has Trips at /trips, and Budget and Nights & Miles are still there by their labels', () => {
    const src = read('components/Sidebar.tsx');
    expect(src).toMatch(/\{ href: '\/travel',\s+label: 'Travel',/);
    expect(src).not.toMatch(/\{ href: '\/trips',/);
    expect(src).not.toMatch(/label: 'Nights & Miles'/);
    expect(src).toMatch(/\{ href: '\/budget',\s+label: 'Budget',/);
  });

  it('T1A-UI2: /trips reads its tab from searchParams with Upcoming the default, renders both tabs, and takes today from Postgres', () => {
    // TV1b: the list is /travel's; its tab is resolved by lib/travel/travelPage.ts, Upcoming unless exactly `past`, `all`
    // or (owner 2026-12-28) `ongoing`.
    const page = read('app/travel/page.tsx');
    expect(page).toMatch(/await searchParams/);
    expect(page).toContain('const view = resolveTravelParams(params, today);');
    expect(read('lib/travel/travelPage.ts')).toContain(`const tab: TravelTab = asked0 === 'past' || asked0 === 'all' || asked0 === 'ongoing' ? asked0 : 'upcoming';`);
    expect(page).toContain('CURRENT_DATE');
    const code = page.replace(/\/\/[^\n]*/g, '');
    expect(code).not.toMatch(/new Date|Date\.now/);
    const tabs = renderToStaticMarkup(createElement(TripsTabs, { tab: 'upcoming', year: 2099 }));
    expect(tabs).toContain('href="/travel?tab=upcoming&amp;year=2099"');
    expect(tabs).toContain('href="/travel?tab=past&amp;year=2099"');
    expect(textOf(tabs)).toBe('Upcoming Past All');
    expect(tabs).toMatch(/data-tab="upcoming" aria-current="page"/);
  });

  it('T1A-UI3: every input, select and textarea in the trips components carries text-base sm:text-sm, and the scan catches one that does not', () => {
    const problems = [...TRIP_COMPONENTS, ...TRIP_PAGES].flatMap((f) => fieldClassProblems(f, read(f)));
    expect(problems).toEqual([]);
    // The scan finds fields at all (it is not vacuous), and flags a fabricated bad one.
    const fields = TRIP_COMPONENTS.map((f) => (read(f).match(/<(input|select|textarea)\b/g) ?? []).length).reduce((a, b) => a + b, 0);
    expect(fields).toBeGreaterThanOrEqual(10);
    expect(fieldClassProblems('x.tsx', 'const a = <input className="text-sm border" />;')).toEqual(['x.tsx:1 <input>']);
    expect(fieldClassProblems('x.tsx', 'const a = <select className="w-full text-base sm:text-sm" />;')).toEqual([]);
    expect(fieldClassProblems('x.tsx', 'const FIELD = \'text-sm\'; const a = <select className={FIELD} />;')).toEqual(['x.tsx:1 <select>']);
  });

  it('T1A-UI4: the sheet renders the Trip picker by Travel OR an existing link, never by category alone, and keeps its category picker', () => {
    expect(showsTripPicker('Travel', null)).toBe(true);
    const link = { tripId: 1, tripName: 'ZQ1A Trip', lineId: null, lineLabel: null };
    expect(showsTripPicker('Dining', link)).toBe(true);
    expect(showsTripPicker(null, link)).toBe(true);
    expect(showsTripPicker('Dining', null)).toBe(false);
    expect(showsTripPicker(null, null)).toBe(false);
    // The exact name, not a case-folded or trimmed one.
    expect(showsTripPicker('travel', null)).toBe(false);
    expect(showsTripPicker('Travel ', null)).toBe(false);
    const picker = read('components/TripPicker.tsx');
    expect(picker).toContain('if (!read || !showsTripPicker(category, read.link)) return null;');
    const sheet = read('components/TransactionDetailSheet.tsx');
    // The picker follows the category saved in this sheet, not the one it opened with: picking
    // Travel shows the Trip picker straight away.
    expect(sheet).toContain('const [savedCategory, setSavedCategory] = useState(d.budgetCategory);');
    expect(sheet).toContain('<TripPicker transactionId={d.id} category={savedCategory} onSaved={onChanged} />');
    expect(sheet).toContain('<CategoryPicker d={d} categories={categories} suggested={suggested} onSaved={(next) => { setSavedCategory(next); onChanged(); }} />');
    expect(sheet).toContain('onSaved(next || null);');
    expect(sheet).toContain('await setCategory(d.id, next || null);');
    // The picker writes only its own route; it never sends a category.
    expect(picker).not.toMatch(/setCategory|mapped_category|budgetCategory:/);
  });

  it('T1A-UI5: no component of the trips UI adds, reduces or converts a money figure', () => {
    expect([...TRIP_COMPONENTS, ...TRIP_PAGES].flatMap((f) => moneyMathProblems(f, read(f)))).toEqual([]);
    expect(moneyMathProblems('x.tsx', 'const t = lines.reduce((a, l) => a + Number(l.actual), 0);')).toEqual(['x.tsx: \\.reduce\\(', 'x.tsx: \\bNumber\\(']);
    // A charge-less line reads "—" and a charged one its cents, from the payload as it is.
    const html = renderToStaticMarkup(createElement(TripLines, { trip: DETAIL }));
    const row = (id: string) => html.slice(html.indexOf(`data-line-id="${id}"`), html.indexOf('</tr>', html.indexOf(`data-line-id="${id}"`)));
    expect(textOf(row('1'))).toContain('— +');
    expect(textOf(row('2'))).toMatch(/60\.00 \+.190\.00$/);
    expect(html).not.toContain('data-line-id="unplaced"');
    expect(html).not.toContain('Not on a planned item');
  });

  it('T1A-UI6: deleting a trip is behind a confirmation; the first control only asks', () => {
    const src = read('components/TripItemHeader.tsx');
    const sf = parse('TripItemHeader.tsx', src);
    // The DELETE request lives in `remove`, and `remove` is wired only inside the confirming branch.
    let confirmingBranch = '';
    let otherBranch = '';
    walk(sf, (n) => {
      if (ts.isConditionalExpression(n) && n.condition.getText(sf) === 'confirming') {
        confirmingBranch = n.whenTrue.getText(sf);
        otherBranch = n.whenFalse.getText(sf);
      }
    });
    expect(confirmingBranch).toContain('onClick={remove}');
    expect(otherBranch).not.toContain('remove');
    expect(otherBranch).toContain('setConfirming(true)');
    expect(src.split('onClick={remove}').length - 1).toBe(1);
    const html = renderToStaticMarkup(createElement(TripItemHeader, { trip: DETAIL, members: [], today: '2099-01-01' }));
    // TR1w: Delete sits behind the closed "More" (⋯) menu, so the head as served names the menu button, not Delete.
    expect(html).toMatch(/<button [^>]*aria-label="More"/);
    expect(html).not.toContain('data-confirm="delete-trip"');
    expect(textOf(html)).not.toContain('Delete item');
  });
});
