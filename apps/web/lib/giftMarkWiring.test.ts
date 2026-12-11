// UX2 — the giver's gift mark on /transactions, by static render (M1, M2, M5) and source scan (M3, M4).
//
// What the page sends over real HTTP to the giver, the recipient, a third viewer and nobody is the
// surface script's H24, and the byte-identity of the recipient's render with the render before the
// mark existed is its golden diff. This file proves the two halves that can be proved without a
// server: the table draws the mark from a row's `gift_hold` and from nothing else (M1, M2, M5), and
// the source cannot have grown a JS clock, a client-side date comparison, a second way of asking who
// is looking, or a second page that draws the mark (M3, M4).
//
// M1 and M2 RENDER THE REAL TABLE, not the mark alone: `renderToStaticMarkup` over
// `components/TransactionTable.tsx` with fabricated rows, the way the loyalty UI tests render their
// boards. A row is the shape the page sends; the router is mocked because nothing navigates in a
// string. M3 and M4 walk the TypeScript AST, so a comment that mentions `new Date(` is not a finding
// and a call written across two lines is.
//
// EVERYTHING IS FABRICATED: ZQ24 names, a reveal date in 2099, and amounts that are a repeated digit.

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import TransactionTable from '@/components/TransactionTable';
import type { GiftHold } from './giftReadPath';

// The table's client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }) }));

const WEB = fileURLToPath(new URL('..', import.meta.url));
const rel = (f: string) => relative(WEB, f).split('\\').join('/');
const occurrences = (text: string, s: string) => text.split(s).length - 1;

// ─── Fabricated rows ──────────────────────────────────────────────────────────────────────────

const REVEAL = '2099-01-02';
const RECIPIENT = 'ZQ24RECIP';
const MARK = `Hidden from ${RECIPIENT} until ${REVEAL}`;

/** A row as the page sends it, with no `gift_hold` key — the shape every non-giver receives. */
function row(id: number, merchant: string) {
  return {
    id,
    account_id: 'zq24_card',
    date: '2099-01-01',
    amount: '2.22',
    name: `${merchant} POS`,
    merchant_name: merchant,
    plaid_category: null,
    mapped_category: 'ZQ24 Shelf',
    transfer_group_id: null,
    group_peers: null,
    account_name: 'ZQ24 Card',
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
type Row = ReturnType<typeof row> & { gift_hold?: GiftHold };

const PROPS = {
  categories: [{ name: 'ZQ24 Shelf', landscape: 'operational' as const, exclude_from_budget: false }],
  accounts: [{ id: 'zq24_card', name: 'ZQ24 Card', landscape: 'operational' }],
  properties: [],
};
const render = (rows: Row[]) => renderToStaticMarkup(createElement(TransactionTable, { ...PROPS, transactions: rows }));
const held = (hold: GiftHold): Row => ({ ...row(1, 'ZQ24ROW Goods'), gift_hold: hold });

/** Every `<svg …>…</svg>` in `html` whose class names the lucide gift icon. */
const giftSvgs = (html: string) => html.match(/<svg[^>]*lucide-gift[^>]*>[\s\S]*?<\/svg>/g) ?? [];

describe("the giver's mark is drawn from the row's hold (UX2 M1, M2)", () => {
  it('UX2-M1: a held row for its giver carries exactly one gift icon, named and titled with the recipient and the reveal date', () => {
    const html = render([held({ recipient: RECIPIENT, reveal: REVEAL }), row(2, 'ZQ24PLAIN Goods')]);
    expect(html).toContain('ZQ24ROW Goods');
    expect(html).toContain('ZQ24PLAIN Goods');
    expect(occurrences(html, `aria-label="${MARK}"`)).toBe(1);
    expect(occurrences(html, `<title>${MARK}</title>`)).toBe(1);
    expect(occurrences(html, 'lucide-gift')).toBe(1);
    const [svg] = giftSvgs(html);
    expect(svg).toMatch(/role="img"/);
    expect(svg).toContain(`aria-label="${MARK}"`);
    // The mark sits in the held row, not the plain one.
    const rows = html.split('<tr').slice(1);
    const heldRow = rows.find((r) => r.includes('ZQ24ROW Goods'))!;
    const plainRow = rows.find((r) => r.includes('ZQ24PLAIN Goods'))!;
    expect(heldRow).toContain('lucide-gift');
    expect(plainRow).not.toContain('lucide-gift');
    expect(plainRow).not.toContain('Hidden from');
    // The category control still shows the row's category: the mark hides nothing.
    expect(heldRow).toContain('ZQ24 Shelf');
  });

  it('UX2-M2: a row with no hold key renders byte-identically to the same row before the mark existed, and the mark adds only itself', () => {
    const plain = render([row(1, 'ZQ24ROW Goods'), row(2, 'ZQ24PLAIN Goods')]);
    expect(plain).not.toContain('lucide-gift');
    expect(plain).not.toContain('Hidden from');
    expect(plain).not.toContain(REVEAL);
    expect(plain).not.toContain(RECIPIENT);
    // The same row data, the hold removed the way the page removes a NULL one: no key at all.
    const { gift_hold: _dropped, ...stripped } = held({ recipient: RECIPIENT, reveal: REVEAL });
    void _dropped;
    expect('gift_hold' in stripped).toBe(false);
    expect(render([stripped, row(2, 'ZQ24PLAIN Goods')])).toBe(plain);
    // With the hold, the only difference is the one svg element.
    const marked = render([held({ recipient: RECIPIENT, reveal: REVEAL }), row(2, 'ZQ24PLAIN Goods')]);
    const svgs = giftSvgs(marked);
    expect(svgs).toHaveLength(1);
    expect(marked.replace(svgs[0] ?? '', '')).toBe(plain);
  });
});

describe('a recipient with no usable name never prints null, undefined or a double space (UX2 M5, N12)', () => {
  it('UX2-M5: an empty, blank, null or undefined recipient name reads "the recipient"; an awkward one is escaped, not dropped', () => {
    for (const recipient of ['', '   ', null, undefined] as unknown as string[]) {
      const html = render([held({ recipient, reveal: REVEAL })]);
      const expected = `Hidden from the recipient until ${REVEAL}`;
      expect(occurrences(html, `aria-label="${expected}"`)).toBe(1);
      expect(occurrences(html, `<title>${expected}</title>`)).toBe(1);
      expect(html).not.toMatch(/Hidden from (null|undefined)/i);
      expect(html).not.toMatch(/Hidden from\s{2,}until/);
      expect(html).not.toContain('Hidden from  ');
    }
    const odd = render([held({ recipient: `ZQ24 "Q" <b>O'Neil</b> 🎁`, reveal: REVEAL })]);
    expect(odd).not.toContain('<b>O');
    expect(odd).toContain('Hidden from ZQ24 &quot;Q&quot; &lt;b&gt;O&#x27;Neil&lt;/b&gt; 🎁 until 2099-01-02');
  });
});

// ─── Source scans ──────────────────────────────────────────────────────────────────────────────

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

const COMPARISONS = new Set([
  ts.SyntaxKind.LessThanToken, ts.SyntaxKind.LessThanEqualsToken, ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.GreaterThanEqualsToken, ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken,
]);

/**
 * JS clocks and client-side reveal comparisons in `sf`: `new Date`, `Date.now`, `.toISOString`, and
 * any comparison one side of which names a reveal or the hold (`reveal`, `reveal_date`, `gift_hold`
 * or a property of it). `scope`, when given, limits the scan to the function declarations so named.
 */
function clockFindings(sf: ts.SourceFile, scope?: string[]): string[] {
  const out: string[] = [];
  const roots: ts.Node[] = scope
    ? sf.statements.filter((s): s is ts.FunctionDeclaration => ts.isFunctionDeclaration(s) && !!s.name && scope.includes(s.name.text))
    : [sf];
  if (scope) expect(roots.map((r) => (r as ts.FunctionDeclaration).name!.text).sort()).toEqual([...scope].sort());
  for (const root of roots) {
    walk(root, (n) => {
      if (ts.isNewExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'Date') out.push('new Date');
      if (ts.isCallExpression(n)) {
        const callee = n.expression.getText(sf);
        if (/^Date\.now$/.test(callee)) out.push('Date.now');
        if (/(^|\.)toISOString$/.test(callee)) out.push('toISOString');
      }
      if (ts.isBinaryExpression(n) && COMPARISONS.has(n.operatorToken.kind)) {
        // A presence test (`gift_hold === null`) is not a date comparison; anything else naming a
        // reveal or the hold is.
        const absent = (e: ts.Expression) => e.kind === ts.SyntaxKind.NullKeyword || (ts.isIdentifier(e) && e.text === 'undefined');
        let reveal = false;
        for (const side of [n.left, n.right]) {
          walk(side, (m) => {
            if (!(ts.isIdentifier(m) || ts.isStringLiteralLike(m))) return;
            if (/reveal/i.test(m.text) || (/gift_hold/i.test(m.text) && !absent(n.left) && !absent(n.right))) reveal = true;
          });
        }
        if (reveal) out.push(`compares a reveal: ${n.getText(sf).slice(0, 60)}`);
      }
    });
  }
  return out;
}

const PAGE = 'app/transactions/page.tsx';
const TABLE = 'components/TransactionTable.tsx';
const MARK_FILE = 'components/GiftHoldMark.tsx';

describe('the mark is computed by Postgres for the viewer pageViewer names (UX2 M3)', () => {
  it('UX2-M3: no JS clock or reveal comparison in the mark, the table, the read path or the page\'s data function, and the viewer comes only from pageViewer', () => {
    // The checker first, on fabricated sources, so a checker that matches nothing cannot pass.
    expect(clockFindings(fake('const d = new Date(); const n = Date.now(); const s = d.toISOString();'))).toEqual(['new Date', 'Date.now', 'toISOString']);
    expect(clockFindings(fake('const show = hold.reveal > today;'))).toHaveLength(1);
    expect(clockFindings(fake("const show = row.gift_hold !== null && row.reveal_date >= '2099-01-01';"))).toHaveLength(1);
    expect(clockFindings(fake("const show = row.gift_hold > today;"))).toHaveLength(1);
    expect(clockFindings(fake('const show = row.gift_hold === null;'))).toEqual([]);
    expect(clockFindings(fake('const ok = a.slice(0, 4) === b.slice(0, 4);'))).toEqual([]);

    for (const f of [MARK_FILE, TABLE, 'lib/giftReadPath.ts']) expect({ f, found: clockFindings(parse(f)) }).toEqual({ f, found: [] });

    // The page: its data function, where the hold is selected and shaped, has neither. The page's two
    // pre-existing `new Date().getFullYear()` calls (a budget drilldown's year, outside the gift
    // path) are pinned so a third clock cannot join them unnoticed.
    const page = parse(PAGE);
    expect(clockFindings(page, ['getData'])).toEqual([]);
    const pageClocks: string[] = [];
    walk(page, (n) => { if (ts.isNewExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'Date') pageClocks.push(n.parent.getText(page)); });
    expect(pageClocks).toEqual(['new Date().getFullYear', 'new Date().getFullYear']);
    expect(clockFindings(page).filter((x) => x !== 'new Date')).toEqual([]);

    // The SQL compares the reveal with CURRENT_DATE, strictly, for the giver only.
    const readPath = readFileSync(join(WEB, 'lib/giftReadPath.ts'), 'utf8');
    const holdSql = /export function giftHoldSql[\s\S]*?\n}/.exec(readPath)?.[0] ?? '';
    expect(holdSql).toMatch(/g\.reveal_date > CURRENT_DATE/);
    expect(holdSql).not.toMatch(/reveal_date >= /);
    expect(holdSql).toMatch(/g\.giver_user_id = \$\{viewerLiteral\(viewer\)\}::int/);
    expect(holdSql).not.toMatch(/recipient_user_id = \$\{/);

    // Who is looking: one `pageViewer('/transactions')`, no request API of the page's own, and the
    // hold selected for that same viewer.
    const pageText = readFileSync(join(WEB, PAGE), 'utf8');
    expect(occurrences(pageText, "pageViewer('/transactions')")).toBe(1);
    const imports = page.statements.filter(ts.isImportDeclaration).map((d) => (d.moduleSpecifier as ts.StringLiteral).text);
    expect(imports).not.toContain('next/headers');
    const calls: string[] = [];
    walk(page, (n) => { if (ts.isCallExpression(n)) calls.push(n.expression.getText(page)); });
    for (const c of ['cookies', 'headers', 'credentialFrom', 'viewerOf']) expect(calls).not.toContain(c);
    expect(calls.filter((c) => c === 'giftHoldSql')).toHaveLength(1);
    expect(pageText).toMatch(/\$\{giftHoldSql\('t', viewer\)\} AS gift_hold/);
    // A NULL hold is removed as a key, not passed on as `gift_hold: null`.
    expect(pageText).toMatch(/\(\{ gift_hold, \.\.\.row \}\)[^\n]*gift_hold === null \? row : \{ \.\.\.row, gift_hold \}/);
  });
});

describe('only the transaction table draws the mark (UX2 M4)', () => {
  it('UX2-M4: the mark module is imported by components/TransactionTable.tsx alone, and the hold is selected by /transactions alone', () => {
    const sources = ['app', 'components', 'lib']
      .flatMap((d) => (readdirSync(join(WEB, d), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => join(WEB, d, f)))
      .filter((f) => !/\.test\.tsx?$/.test(f));
    const importers: string[] = [];
    const holdReaders: string[] = [];
    for (const f of sources) {
      const sf = ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      for (const s of sf.statements) {
        if (!ts.isImportDeclaration(s)) continue;
        const spec = (s.moduleSpecifier as ts.StringLiteral).text;
        if (/(^|\/)GiftHoldMark$/.test(spec)) importers.push(rel(f));
        if (/giftReadPath$/.test(spec) && s.importClause?.namedBindings && ts.isNamedImports(s.importClause.namedBindings)
          && s.importClause.namedBindings.elements.some((e) => (e.propertyName ?? e.name).text === 'giftHoldSql')) holdReaders.push(rel(f));
      }
    }
    expect(importers).toEqual([TABLE]);
    expect(holdReaders).toEqual([PAGE]);
  });
});
