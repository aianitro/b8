// MR1 — the "Refinance rates" icon, dialog and chart by static render and source scan (MR1-U1 to U4), in
// the style of `loyaltyHistoryUi.test.ts`. No browser: the dialog's states, tooltip, range and widths are
// proved live by the task's harness.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import MortgageRatesPopup from '@/components/MortgageRatesPopup';
import MortgageRatesChart from '@/components/charts/MortgageRatesChart';
import type { MortgageSeries, MortgageSeriesId } from '@b8/contracts/mortgageRates';
import { MORTGAGE_RATES_NOTICE, MORTGAGE_RATES_SCOPE, MORTGAGE_SERIES_INFO } from '@/lib/domain/mortgageRates';

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const PAGE = 'app/properties/page.tsx';
const POPUP = 'components/MortgageRatesPopup.tsx';
const CHART = 'components/charts/MortgageRatesChart.tsx';
const DOMAIN = 'lib/domain/mortgageRates.ts';

const parse = (f: string) => ts.createSourceFile(f, read(f), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function nodes(root: ts.Node): ts.Node[] {
  const out: ts.Node[] = [];
  const walk = (n: ts.Node) => { out.push(n); n.forEachChild(walk); };
  walk(root);
  return out;
}
const ancestors = (n: ts.Node): ts.Node[] => (n.parent ? [n.parent, ...ancestors(n.parent)] : []);
const calls = (root: ts.Node, name: string) =>
  nodes(root).filter((n): n is ts.CallExpression => ts.isCallExpression(n) && n.expression.getText() === name);

describe('the Refinance rates icon and dialog', () => {
  it('MR1-U1: the page renders the icon in its header under no condition, before Add property, and knows nothing of the source', () => {
    const popups = nodes(parse(PAGE)).filter((n) => ts.isJsxSelfClosingElement(n) && n.tagName.getText() === 'MortgageRatesPopup');
    expect(popups).toHaveLength(1);
    expect(ancestors(popups[0]).some((n) => ts.isConditionalExpression(n) || ts.isBinaryExpression(n) || ts.isIfStatement(n))).toBe(false);
    const siblings = (popups[0].parent as ts.JsxElement).children.filter((c) => !ts.isJsxText(c)).map((c) => c.getText());
    expect(siblings).toEqual(['<MortgageRatesPopup />', '<AddPropertyForm />']);

    // Built from parts: the list of files naming the fetcher is itself an acceptance check.
    const fetcher = ['mortgageRates', 'Fetch'].join('');
    for (const f of [PAGE, POPUP, CHART, DOMAIN]) {
      expect(read(f), f).not.toContain(fetcher);
      expect(read(f), f).not.toContain(['FRED', 'API', 'KEY'].join('_'));
    }
    expect(read(PAGE)).not.toMatch(/mortgage-rates|loadMortgageRates|domain\/mortgageRates/);
  });

  it('MR1-U1: the closed dialog is served without data, with the notice, terms and copyright lines in it', () => {
    const html = renderToStaticMarkup(createElement(MortgageRatesPopup));
    expect(html).toMatch(/<button type="button" aria-label="Refinance rates" title="Refinance rates" aria-haspopup="dialog" data-rates-open="true"/);
    expect(html).toMatch(/<dialog aria-label="Refinance rates" data-rates-dialog="true"/);
    for (const text of ['Loading…', MORTGAGE_RATES_SCOPE, MORTGAGE_RATES_NOTICE, ...Object.values(MORTGAGE_SERIES_INFO).map((s) => s.copyright)]) expect(html).toContain(text);
    expect(html).toContain('<a href="https://fred.stlouisfed.org/docs/api/terms_of_use.html" target="_blank" rel="noopener noreferrer"');
    expect(html).not.toMatch(/recharts|Retry|role="alert"/);
    // The status line is there before any state change, which is what makes the change announced (R2).
    expect(html.match(/<p role="status" class="sr-only">Loading…<\/p>/g)).toHaveLength(1);
  });

  it('MR1-U2: the one request is in `load`, reached only from the click and Retry handlers, never from render or an effect', () => {
    const source = parse(POPUP);
    const fetches = calls(source, 'fetch');
    expect(fetches).toHaveLength(1);
    expect(fetches[0].arguments[0].getText()).toBe(`'/api/v1/mortgage-rates'`);
    const owner = ancestors(fetches[0]).find(ts.isFunctionLike);
    expect(owner && ts.isFunctionDeclaration(owner) && owner.name?.text).toBe('load');

    // Uses of the function, not its declaration and not a property of that name (`dialog.current?.open`).
    const uses = (name: string) => nodes(source).filter((n) =>
      ts.isIdentifier(n) && n.text === name && !ts.isFunctionDeclaration(n.parent) && !ts.isPropertyAccessExpression(n.parent));
    // `load` is called inside `open` and `retry`, and each of those is only ever a click handler.
    const loadUses = uses('load').map((n) =>
      ts.isCallExpression(n.parent)
        ? ancestors(n).filter(ts.isFunctionDeclaration).map((f) => f.name?.text)[0]
        : ancestors(n).find(ts.isJsxAttribute)?.getText());
    expect(loadUses).toEqual(['open', 'retry']);
    expect(uses('retry').map((n) => ancestors(n).find(ts.isJsxAttribute)?.getText())).toEqual(['onClick={retry}']);
    expect(uses('open').map((n) => ancestors(n).find(ts.isJsxAttribute)?.getText())).toEqual(['onClick={open}']);
    for (const f of [POPUP, CHART]) expect(read(f), f).not.toMatch(/use(Layout|Insertion)?Effect\b/);
    expect(calls(parse(CHART), 'fetch')).toHaveLength(0);
    // The icon is a button and not a link, which Next could prefetch.
    expect(read(POPUP)).not.toMatch(/next\/link|onMouse|onFocus|onPointer/);
  });

  it('MR1-U3: two neutral strokes from chartColors, no status or landscape colour, and exactly one dashed line', () => {
    const text = read(CHART);
    expect(text).toMatch(/import \{ NEUTRAL_HEX, NEUTRAL_STRONG_HEX \} from '@\/lib\/chartColors'/);
    expect(text).not.toMatch(/LANDSCAPE_HEX|STATUS_HEX|CASHFLOW_HEX/);
    expect(text.match(/#[0-9a-f]{3,8}\b/gi)).toEqual(['#f0f0f0']); // the grid
    expect(read('lib/chartColors.ts')).toContain(`export const NEUTRAL_STRONG_HEX = '#475569'`);

    const lines = nodes(parse(CHART)).find((n): n is ts.VariableDeclaration => ts.isVariableDeclaration(n) && n.name.getText() === 'LINES');
    const entries = nodes(lines!).filter(ts.isObjectLiteralExpression).map((o) =>
      Object.fromEntries(o.properties.filter(ts.isPropertyAssignment).map((p) => [p.name.getText(), p.initializer.getText()])));
    expect(entries.map((e) => [e.id, e.stroke, e.dash])).toEqual([
      [`'OBMMIC30YF'`, 'NEUTRAL_STRONG_HEX', 'undefined'], [`'MORTGAGE30US'`, 'NEUTRAL_HEX', `'6 4'`],
    ]);
    // The line and its legend swatch both take the dash from that table.
    expect(text.match(/strokeDasharray=\{dash\}/g)).toHaveLength(2);
    expect(text).toContain('isAnimationActive={false}');
    expect(text).toContain('type="linear"');
  });

  it('MR1-U3: the range is a named group, and a series with no reading in the window is a note and not a legend entry', () => {
    const ok = (id: MortgageSeriesId, ...dates: string[]): MortgageSeries =>
      ({ id, status: 'ok', points: dates.map((date) => ({ date, rate: '11.111' })), lastDate: dates[dates.length - 1], staleDays: null });
    // The plot itself needs a measured width, so only the controls, the legend and the note are rendered here.
    const render = (...series: MortgageSeries[]) => renderToStaticMarkup(createElement(MortgageRatesChart, { series, phone: false }));
    const legend = (html: string) => html.match(/<ul data-rates-legend[\s\S]*?<\/ul>/)?.[0] ?? '';
    const [daily, weekly] = [MORTGAGE_SERIES_INFO.OBMMIC30YF.name, MORTGAGE_SERIES_INFO.MORTGAGE30US.name];

    const both = render(ok('OBMMIC30YF', '2001-06-08'), ok('MORTGAGE30US', '2001-06-07'));
    expect(both).toContain('role="group" aria-label="Rate history range"');
    expect(legend(both)).toContain(daily);
    expect(legend(both)).toContain(weekly);
    expect(both).not.toContain('no readings in this range');

    const old = render(ok('OBMMIC30YF', '2000-05-01'), ok('MORTGAGE30US', '2001-06-07'));
    expect(legend(old)).not.toContain(daily);
    expect(legend(old)).toContain(weekly);
    expect(old).toContain(`${daily}: no readings in this range.`);
    // Unavailable is not "no readings": its block gives the reason, and no note is added here.
    expect(render({ id: 'OBMMIC30YF', status: 'unavailable', reason: 'network' }, ok('MORTGAGE30US', '2001-06-07'))).not.toContain('no readings in this range');
  });

  it('MR1-U4: no advice, and a second home is mentioned only by the fixed sentences', () => {
    const fixed = [MORTGAGE_RATES_SCOPE, ...Object.values(MORTGAGE_SERIES_INFO).map((s) => s.coverage)];
    for (const f of [POPUP, CHART, DOMAIN]) {
      const text = read(f);
      expect(text, f).not.toMatch(/should refinance|good time|you could save|recommend/i);
      const rest = fixed.reduce((t, sentence) => t.replace(sentence, ''), text);
      expect(rest, f).not.toMatch(/second[\s-]+home/i);
    }
    expect(fixed.filter((s) => read(DOMAIN).includes(s))).toHaveLength(3);
  });
});
