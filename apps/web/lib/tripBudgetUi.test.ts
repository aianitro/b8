// TR1c — the trip budget in the UI by its source and by static render (T1C-UI1 to UI5), in the style
// of `tripsUi.test.ts`: no browser and no jsdom. What the pages look like at 1440 and 390 px, and that
// the form really sends what it should, is the scratch harness's (acceptance #20).
//
// EVERYTHING IS FABRICATED: `ZQ1C` names and small figures. The currency sign is joined at run time,
// so no dollar figure is written into this tracked file (acceptance #23).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import type { TripDetail, TripRollupResponse, TripSummary } from '@b8/contracts/trips';
import TripForm, { budgetForRequest, type TripFormValue } from '@/components/TripForm';
import TripsList from '@/components/TripsList';
import TripFigures from '@/components/TripFigures';
import TripRollup from '@/components/TripRollup';

// The client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const USD = '$';
const code = (src: string) => src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');

/** The components this task added or changed, and the trip page that draws the strip. */
const CHANGED = [
  'components/TripForm.tsx', 'components/TripAddControl.tsx', 'components/TripHeader.tsx', 'components/TripsList.tsx',
  // TV1b: the trip pages moved to /travel and /travel/[id].
  'components/TripRollup.tsx', 'components/TripFigures.tsx', 'app/travel/[id]/page.tsx',
];
const NO_SUGGEST = ['components/TripsList.tsx', 'components/TripRollup.tsx', 'app/travel/page.tsx'];

const SUMMARY = (over: Partial<TripSummary> = {}): TripSummary => ({
  id: 11, name: 'ZQ1C Trip Coast', note: null, precision: 'month', start: '2094-04', end: '2094-04',
  periodStart: '2094-04-01', periodEnd: '2094-04-30', periodLabel: 'April 2094', spansTwoYears: false, tab: 'upcoming',
  // TV1a (A2): every trip payload carries the travel-item keys; a dated trip with no places or members.
  went: false, needsConfirm: false, places: [], memberIds: [],
  estimate: '150.00', actual: '120.00', difference: '30.00', chargeCount: 2, lineCount: 2,
  budget: '300.00', budgetDifference: '180.00', ...over,
});
const DETAIL = (over: Partial<TripDetail> = {}): TripDetail => ({
  id: 12, name: 'ZQ1C Trip Ridge', note: null, precision: 'month', start: '2094-05', end: '2094-05',
  periodStart: '2094-05-01', periodEnd: '2094-05-31', periodLabel: 'May 2094', spansTwoYears: false, tab: 'upcoming',
  // TV1a (A2): every trip payload carries the travel-item keys; a dated trip with no places or members.
  went: false, needsConfirm: false, places: [], memberIds: [],
  estimate: '150.00', actual: '120.00', difference: '30.00', chargeCount: 2,
  budget: '300.00', budgetDifference: '180.00',
  lines: [{ id: 1, kind: 'hotel', label: 'ZQ1C Hotel', estimate: '150.00', actual: '120.00', difference: '30.00', chargeCount: 2 }],
  unplaced: { actual: '0.00', chargeCount: 0 },
  charges: [],
  ...over,
});
const FORM = (budget: string): TripFormValue => ({ name: 'ZQ1C Trip', note: '', precision: 'month', start: '2094-04', end: '', budget });

const card = (t: TripSummary) => renderToStaticMarkup(createElement(TripsList, { trips: [t], tab: 'upcoming' }));
const figure = (html: string, name: string) => {
  const m = new RegExp(`<dd[^>]*data-figure="${name}"[^>]*>([^<]*)</dd>`).exec(html);
  return m ? { text: m[1], tag: m[0] } : null;
};
/** The label (`<dt>`) just before a figure. */
const labelOf = (html: string, name: string) => {
  const i = html.indexOf(`data-figure="${name}"`);
  const dt = html.slice(0, i).match(/<dt[^>]*>([^<]*)<\/dt>/g)?.pop() ?? '';
  return textOf(dt);
};

describe('trip budget UI', () => {
  it('T1C-UI1 (form): a Budget field, optional, 16 px on a phone, decimal keypad, pre-filled; both callers send budget, a blank as null', () => {
    const html = renderToStaticMarkup(createElement(TripForm, { initial: FORM('1200.50'), submitLabel: 'Save trip', onSubmit: async () => {}, onCancel: () => {} }));
    const field = /<input[^>]*aria-label="Budget"[^>]*>/.exec(html)?.[0] ?? '';
    expect(field).not.toBe('');
    expect(field).toMatch(/class="[^"]*(^|\s)text-base sm:text-sm(\s|")/);
    expect(field).toMatch(/inputMode="decimal"/i);
    expect(field).toContain('value="1200.50"');
    expect(textOf(html)).toContain('Budget (optional)');
    const empty = renderToStaticMarkup(createElement(TripForm, { initial: FORM(''), submitLabel: 'Add trip', onSubmit: async () => {}, onCancel: () => {} }));
    expect(/<input[^>]*aria-label="Budget"[^>]*>/.exec(empty)?.[0]).toContain('value=""');
    // A blank (or spaces only) is null, never "" and never "0"; a zero is sent as typed.
    expect(budgetForRequest('')).toBeNull();
    expect(budgetForRequest('   ')).toBeNull();
    expect(budgetForRequest('0')).toBe('0');
    expect(budgetForRequest('1200.5')).toBe('1200.5');
    // Both request bodies carry the key, through the one mapping.
    for (const f of ['components/TripAddControl.tsx', 'components/TripHeader.tsx']) {
      const src = code(read(f));
      const at = src.search(/await tripRequest(<TripDetail>)?\('(POST|PATCH)'/);
      expect(at, f).toBeGreaterThan(0);
      const call = src.slice(at, src.indexOf(');', at));
      expect(call, f).toContain('budget: budgetForRequest(v.budget)');
      expect(src, f).not.toMatch(/budget:\s*v\.budget\b/);
    }
    expect(code(read('components/TripForm.tsx'))).toMatch(/return t === '' \? null : t;/);
  });

  it('T1C-UI2 (card with a budget): Budget, Actual and the headline replace Estimate and Difference; over is absolute and red; zero is a figure', () => {
    const left = card(SUMMARY());
    const t = textOf(left);
    for (const s of ['Budget', 'Actual', 'Left of budget', `${USD}300.00`, `${USD}120.00`, `${USD}180.00`]) expect(t).toContain(s);
    for (const s of ['Estimate', 'Difference', `${USD}150.00`, 'Over budget']) expect(t).not.toContain(s);

    const over = card(SUMMARY({ budget: '100.00', actual: '125.50', budgetDifference: '-25.50' }));
    expect(labelOf(over, 'headline')).toBe('Over budget');
    const head = figure(over, 'headline');
    expect(head?.text).toBe(`${USD}25.50`);
    expect(head?.tag).toContain('text-red-600');
    for (const sign of ['-', '−']) expect(textOf(over)).not.toContain(`${sign}${USD}`);

    const zero = card(SUMMARY({ budget: '0.00', chargeCount: 0, actual: '0.00', budgetDifference: '0.00' }));
    expect(figure(zero, 'budget')?.text).toBe(`${USD}0.00`);
    expect(figure(zero, 'actual')?.text).toBe('—');
    expect(labelOf(zero, 'headline')).toBe('Left of budget');
    expect(figure(zero, 'headline')?.text).toBe(`${USD}0.00`);
    expect(figure(zero, 'headline')?.tag).not.toContain('text-red-600');

    const unspent = card(SUMMARY({ budget: '50.00', chargeCount: 0, actual: '0.00', budgetDifference: '50.00' }));
    expect(figure(unspent, 'actual')?.text).toBe('—');
    expect(labelOf(unspent, 'headline')).toBe('Left of budget');
    expect(figure(unspent, 'headline')?.text).toBe(`${USD}50.00`);
  });

  it("T1C-UI3 (card without a budget is TR1a's): Estimate, Actual, Difference and no budget words; a zero budget is still a budget", () => {
    const plain = textOf(card(SUMMARY({ budget: null, budgetDifference: null })));
    for (const s of ['Estimate', 'Actual', 'Difference', `${USD}150.00`]) expect(plain).toContain(s);
    for (const s of ['Budget', 'Left of budget', 'Over budget']) expect(plain).not.toContain(s);
    const empty = textOf(card(SUMMARY({ budget: null, budgetDifference: null, lineCount: 0, estimate: '0.00', chargeCount: 0, actual: '0.00', difference: '0.00' })));
    expect(empty).toContain('No planned items yet.');
    expect(empty).toContain('Estimate — Actual — Difference —');
    // "0.00" is a set budget, never "no budget".
    const zero = textOf(card(SUMMARY({ budget: '0.00', budgetDifference: '-120.00' })));
    expect(zero).toContain('Budget');
    expect(zero).toContain('Over budget');
    expect(zero).not.toContain('Estimate');
    const zeroNoLines = textOf(card(SUMMARY({ budget: '0.00', budgetDifference: '0.00', lineCount: 0, chargeCount: 0, actual: '0.00' })));
    expect(zeroNoLines).toContain('No planned items yet.');
    expect(zeroNoLines).toContain(`Budget ${USD}0.00`);
  });

  it('T1C-UI4 (trip page strip, and the roll-up text): Budget, Planned, Actual, headline in order; nothing without a budget; the new footnote', () => {
    const src = read('lib/tripsUi.test.ts');
    expect(src).toContain("'components/TripFigures.tsx',");
    // TV1b: the item page's head is TripItemHeader (TripHeader with places, members and the item form).
    const page = read('app/travel/[id]/page.tsx');
    expect(page.indexOf('<TripItemHeader trip={trip}')).toBeLessThan(page.indexOf('<TripFigures trip={trip} />'));
    expect(page.indexOf('<TripItemHeader trip={trip}')).toBeGreaterThan(0);
    expect(page.indexOf('<TripFigures trip={trip} />')).toBeLessThan(page.indexOf('<TripLines trip={trip} />'));

    const strip = renderToStaticMarkup(createElement(TripFigures, { trip: DETAIL() }));
    expect(strip).toContain('data-trip-figures');
    expect(textOf(strip)).toBe(`Budget ${USD}300.00 Planned ${USD}150.00 Actual ${USD}120.00 Left of budget ${USD}180.00`);
    const order = ['budget', 'planned', 'actual', 'headline'].map((n) => strip.indexOf(`data-figure="${n}"`));
    expect(order.every((i, k) => i > 0 && (k === 0 || i > order[k - 1]))).toBe(true);

    const bare = renderToStaticMarkup(createElement(TripFigures, { trip: DETAIL({ lines: [], estimate: '0.00', difference: '0.00', chargeCount: 0, actual: '0.00', budget: '0.00', budgetDifference: '0.00' }) }));
    expect(textOf(bare)).toBe(`Budget ${USD}0.00 Planned — Actual — Left of budget ${USD}0.00`);

    const over = renderToStaticMarkup(createElement(TripFigures, { trip: DETAIL({ budget: '100.00', actual: '135.25', budgetDifference: '-35.25' }) }));
    expect(labelOf(over, 'headline')).toBe('Over budget');
    expect(figure(over, 'headline')?.text).toBe(`${USD}35.25`);
    expect(figure(over, 'headline')?.tag).toContain('text-red-600');
    expect(figure(strip, 'headline')?.tag).not.toContain('text-red-600');

    expect(renderToStaticMarkup(createElement(TripFigures, { trip: DETAIL({ budget: null, budgetDifference: null }) }))).toBe('');

    const r: TripRollupResponse = { year: 2094, planned: '402.60', tripCount: 6, budget: null, gap: null };
    const roll = textOf(renderToStaticMarkup(createElement(TripRollup, { r, tab: 'upcoming' })));
    // TV1b (Q5): the roll-up counts travel items, and says an undated one never counts.
    expect(roll).toContain('An item counts in the year it starts, with its budget when it has one, otherwise its planned items. An item with no date is never counted.');
    expect(roll).not.toContain('whole estimate');
    expect(roll).toContain('Planned for 2094');
    expect(roll).toContain('Planned (6 items)');
  });

  it('T1C-UI5 (hygiene): every field 16 px on a phone, no money math, no "suggest" in the guarded files', () => {
    const parse = (file: string, text: string) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let fields = 0;
    const problems: string[] = [];
    for (const f of CHANGED) {
      const sf = parse(f, read(f));
      const visit = (n: ts.Node): void => {
        if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && ['input', 'select', 'textarea'].includes(n.tagName.getText(sf))) {
          fields += 1;
          const cls = n.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(sf) === 'className');
          const value = cls && ts.isJsxAttribute(cls) ? cls.initializer?.getText(sf) ?? '' : '';
          if (!/(^|[\s"'`])text-base sm:text-sm([\s"'`]|$)/.test(value)) problems.push(`${f} <${n.tagName.getText(sf)}>`);
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(problems).toEqual([]);
    // The Budget field is among them (TripForm had five fields before TR1c).
    expect(fields).toBeGreaterThanOrEqual(6);
    const math = CHANGED.flatMap((f) => [/\.reduce\(/, /\+=/, /\bNumber\(/, /\bparseFloat\(/].filter((re) => re.test(code(read(f)))).map((re) => `${f}: ${re.source}`));
    expect(math).toEqual([]);
    for (const f of NO_SUGGEST) expect(read(f), f).not.toMatch(/suggest/i);
  });
});
