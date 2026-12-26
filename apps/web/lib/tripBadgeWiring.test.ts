// TR1g — the trip badge on /transactions rows, by static render (TB-W1 to TB-W5) and source scan
// (TB-W6).
//
// TB-W1 to TB-W5 RENDER THE REAL TABLE, as `giftMarkWiring.test.ts` does: `renderToStaticMarkup` over
// `components/TransactionTable.tsx` with fabricated rows in the shape the page sends. The router is
// mocked because nothing navigates in a string. What the page selects for each viewer, masked or not,
// is the integration suite's job (`app/api/v1/trips/tripBadge.test.ts`); this file proves the table
// draws the badge from a row's `trip` and from nothing else, outside the sheet's button.
//
// TB-W6 walks the TypeScript AST, so a comment that mentions `charAt(0)` is not a finding and a call
// written across two lines is.
//
// EVERYTHING IS FABRICATED: ZQTB names and accounts, and amounts that are a single whole digit.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import TransactionTable from '@/components/TransactionTable';
import type { GiftHold } from './giftReadPath';
import type { TripBadgeRef } from './domain/tripBadge';

// The table's client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }) }));

const WEB = fileURLToPath(new URL('..', import.meta.url));
const occurrences = (text: string, s: string) => text.split(s).length - 1;

// ─── Fabricated rows ──────────────────────────────────────────────────────────────────────────

/** A row as other pages send it: no `trip` key at all. */
function row(id: number, merchant: string) {
  return {
    id,
    account_id: 'zqtb_card',
    date: '2099-01-01',
    amount: '7',
    name: `${merchant} POS`,
    merchant_name: merchant,
    plaid_category: null,
    mapped_category: 'ZQTB Shelf',
    transfer_group_id: null,
    group_peers: null,
    account_name: 'ZQTB Card',
    account_landscape: 'operational',
    hidden: false,
    watched_at: null,
    note: null,
    property_id: null,
    effective_property: null,
    logo_url: null,
    authorized_date: null,
    location_city: null,
    location_region: null,
    has_receipt: false,
  };
}
type Row = ReturnType<typeof row> & { gift_hold?: GiftHold; trip?: TripBadgeRef | null };

const PROPS = {
  categories: [{ name: 'ZQTB Shelf', landscape: 'operational' as const, exclude_from_budget: false }],
  accounts: [{ id: 'zqtb_card', name: 'ZQTB Card', landscape: 'operational' }],
  properties: [],
};
const render = (rows: Row[]) => renderToStaticMarkup(createElement(TransactionTable, { ...PROPS, transactions: rows }));

/** Every `<a …>…</a>` linking to a trip. */
// TV1b (SPEC-TV1b.md Q15): an item's page is /travel/<id>; the badge links there.
const tripAnchors = (html: string) => html.match(/<a [^>]*href="\/travel\/[^"]*"[^>]*>[\s\S]*?<\/a>/g) ?? [];

/**
 * Every `<button …>…</button>` span, outermost first. A depth count rather than a lazy regex, so a
 * button nested in a button (which would itself be the defect) is found inside its parent's span
 * instead of cutting that span short.
 */
function buttonSpans(html: string): string[] {
  const spans: string[] = [];
  const re = /<button\b|<\/button>/g;
  let depth = 0;
  let start = -1;
  for (let m = re.exec(html); m !== null; m = re.exec(html)) {
    if (m[0] === '</button>') {
      depth -= 1;
      if (depth === 0) spans.push(html.slice(start, m.index + m[0].length));
    } else {
      if (depth === 0) start = m.index;
      depth += 1;
    }
  }
  expect(depth).toBe(0);
  return spans;
}

describe('the badge is drawn from the row\'s trip, outside the sheet button (TR1g)', () => {
  it('TB-W1: a linked row renders exactly one anchor to its trip, named and titled with the full name, showing the initial', () => {
    const html = render([{ ...row(1, 'ZQTBPLAIN Goods'), trip: { id: 7, name: 'ZQTB Lisbon' } }]);
    const anchors = tripAnchors(html);
    expect(anchors).toHaveLength(1);
    const a = anchors[0] ?? '';
    expect(a).toContain('href="/travel/7"');
    expect(a).toContain('aria-label="ZQTB Lisbon"');
    expect(a).toContain('title="ZQTB Lisbon"');
    expect(a.replace(/<[^>]*>/g, '')).toBe('Z');
    expect(occurrences(html, '/travel/')).toBe(1);
  });

  it('TB-W2: with every button span removed the anchor remains, and no removed span holds an anchor or a button', () => {
    const html = render([{ ...row(1, 'ZQTBPLAIN Goods'), trip: { id: 7, name: 'ZQTB Lisbon' } }]);
    const spans = buttonSpans(html);
    expect(spans.length).toBeGreaterThan(0);
    // The sheet's button is among them: it holds the merchant name.
    expect(spans.some((s) => s.includes('ZQTBPLAIN Goods'))).toBe(true);
    let rest = html;
    for (const s of spans) {
      const inner = s.slice(s.indexOf('>') + 1, -'</button>'.length);
      expect(inner).not.toContain('<a ');
      expect(inner).not.toContain('<button');
      rest = rest.replace(s, '');
    }
    expect(tripAnchors(rest)).toHaveLength(1);
    expect(tripAnchors(rest)[0]).toContain('href="/travel/7"');
  });

  it('TB-W3: a null trip and an absent key render byte-identical markup, with no trip link', () => {
    const absent = render([row(1, 'ZQTBPLAIN Goods'), row(2, 'ZQTBGIFT Goods')]);
    const nulled = render([{ ...row(1, 'ZQTBPLAIN Goods'), trip: null }, { ...row(2, 'ZQTBGIFT Goods'), trip: null }]);
    expect(nulled).toBe(absent);
    expect(absent).not.toContain('/travel/');
  });

  it('TB-W4: receipt, gift hold and trip all render on one row, the trip anchor outside the button; two rows on one trip give two anchors', () => {
    const full: Row = {
      ...row(1, 'ZQTBPLAIN Goods'),
      has_receipt: true,
      gift_hold: { recipient: 'ZQTBRECIP', reveal: '2099-01-02' },
      trip: { id: 9, name: 'ZQTB Porto' },
    };
    const html = render([full]);
    expect(occurrences(html, 'aria-label="Receipt attached"')).toBe(1);
    expect(occurrences(html, 'lucide-gift')).toBe(1);
    expect(tripAnchors(html)).toHaveLength(1);
    const sheetButton = buttonSpans(html).find((s) => s.includes('ZQTBPLAIN Goods'))!;
    expect(sheetButton).toContain('Receipt attached');
    expect(sheetButton).toContain('lucide-gift');
    expect(sheetButton).not.toContain('/travel/');

    const two = render([
      { ...row(1, 'ZQTBPLAIN Goods'), trip: { id: 9, name: 'ZQTB Porto' } },
      { ...row(2, 'ZQTBPLAIN Goods'), trip: { id: 9, name: 'ZQTB Porto' } },
    ]);
    expect(tripAnchors(two)).toHaveLength(2);
    expect(occurrences(two, 'href="/travel/9"')).toBe(2);
  });

  it('TB-W5: a trip name with markup characters is escaped in the label, the title and the text', () => {
    const html = render([{ ...row(1, 'ZQTBPLAIN Goods'), trip: { id: 4, name: '<b>"&ZQTB' } }]);
    expect(html).not.toContain('<b>');
    const a = tripAnchors(html)[0] ?? '';
    expect(a).toContain('aria-label="&lt;b&gt;&quot;&amp;ZQTB"');
    expect(a).toContain('title="&lt;b&gt;&quot;&amp;ZQTB"');
    // The initial of `<b>…` is `<`, shown as text.
    expect(a).toMatch(/>&lt;<\/a>$/);
  });
});

// ─── Source scan ───────────────────────────────────────────────────────────────────────────────

function parse(file: string): ts.SourceFile {
  return ts.createSourceFile(file, readFileSync(join(WEB, file), 'utf8'), ts.ScriptTarget.Latest, true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}
function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}
function fake(text: string): ts.SourceFile {
  return ts.createSourceFile('fake.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

/** `name[0]`, `name.charAt(0)` or `name.slice(0, 1)` / `substring(0, 1)` on anything naming a trip. */
function inlineInitials(sf: ts.SourceFile): string[] {
  const out: string[] = [];
  const onTrip = (e: ts.Expression) => /trip/i.test(e.getText(sf));
  const isLit = (e: ts.Expression | undefined, v: string) => !!e && ts.isNumericLiteral(e) && e.text === v;
  walk(sf, (n) => {
    if (ts.isElementAccessExpression(n) && isLit(n.argumentExpression, '0') && onTrip(n.expression)) out.push(n.getText(sf));
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && onTrip(n.expression.expression)) {
      const m = n.expression.name.text;
      if (m === 'charAt' && isLit(n.arguments[0], '0')) out.push(n.getText(sf));
      if ((m === 'slice' || m === 'substring' || m === 'substr') && isLit(n.arguments[0], '0') && isLit(n.arguments[1], '1')) out.push(n.getText(sf));
    }
  });
  return out;
}

describe('the initial and the expression each have one home (TR1g)', () => {
  it('TB-W6: the table imports tripInitial and computes no initial inline; the page imports the shared expression and adds no clock', () => {
    // The checker first, on fabricated sources, so a checker that matches nothing cannot pass.
    expect(inlineInitials(fake('const a = trip.name[0]; const b = t.trip.name.charAt(0); const c = trip.name.slice(0, 1);'))).toHaveLength(3);
    expect(inlineInitials(fake('const ok = row.name.slice(0, 1); const fine = tripInitial(trip.name);'))).toEqual([]);

    const table = parse('components/TransactionTable.tsx');
    const tableImports = table.statements.filter(ts.isImportDeclaration);
    const fromDomain = tableImports.find((d) => (d.moduleSpecifier as ts.StringLiteral).text === '@/lib/domain/tripBadge');
    const bindings = fromDomain?.importClause?.namedBindings;
    expect(bindings && ts.isNamedImports(bindings) && bindings.elements.some((e) => !e.isTypeOnly && e.name.text === 'tripInitial')).toBe(true);
    const calls: string[] = [];
    walk(table, (n) => { if (ts.isCallExpression(n)) calls.push(n.expression.getText(table)); });
    expect(calls).toContain('tripInitial');
    expect(inlineInitials(table)).toEqual([]);

    const page = parse('app/transactions/page.tsx');
    const pageImports = page.statements.filter(ts.isImportDeclaration).map((d) => (d.moduleSpecifier as ts.StringLiteral).text);
    expect(pageImports).toContain('@/lib/transactionTripBadge');
    const pageCalls: string[] = [];
    walk(page, (n) => { if (ts.isCallExpression(n)) pageCalls.push(n.expression.getText(page)); });
    expect(pageCalls.filter((c) => c === 'tripBadgeSql')).toHaveLength(1);
    // No clock in the data function that selects the trip. The page's two pre-existing
    // `getFullYear` calls (the budget drilldown's year, outside the row query) are pinned, so a third
    // cannot join them unnoticed; `giftMarkWiring` UX2-M3 pins the same two.
    const getData = page.statements.find((s): s is ts.FunctionDeclaration => ts.isFunctionDeclaration(s) && s.name?.text === 'getData');
    expect(getData).toBeDefined();
    const clocksIn = (root: ts.Node) => {
      const found: string[] = [];
      // Each Date construction is recorded by the member read off it, so this file never spells the
      // constructor call that acceptance #9b greps test files for.
      walk(root, (n) => {
        if (ts.isNewExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'Date') {
          found.push(ts.isPropertyAccessExpression(n.parent) ? n.parent.name.text : '(bare)');
        }
      });
      return found;
    };
    expect(clocksIn(getData!)).toEqual([]);
    expect(clocksIn(page)).toEqual(['getFullYear', 'getFullYear']);
  });
});
