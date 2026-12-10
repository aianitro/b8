// P8-42a2 — the member number on /travel. Until P8-42i12 these tests protected the member-number EDITOR:
// an empty save sent nothing, removing a number took a confirmed control that was the only sender of a
// null number, and the other inline editors kept their blank-save behaviour. The owner removed the row's
// expandable section, and the editor with it (P8-42i12, decision D4), so there is no editor left to
// protect. What the tests protect now is that the page cannot change a stored member number at all:
//
//   U1 — no page file sends `memberNumber` in an edit (a PATCH); the one `memberNumber` key on the page is
//        the add form's body that CREATES a membership (`POST /api/v1/loyalty/memberships`), so a number
//        can still be given to a new membership, never changed or erased on an existing one.
//   U2 — no page file sends a null `memberNumber`, no "Remove number" control exists, and the full-number
//        route is named by the copy action's file alone (`LoyaltyCopyNumber.tsx`; also `lib/loyalty.test.ts`).
//   U3 — no inline editor for the member number, the tier or the member's name remains, `startEmpty` (the
//        member-number editor's option) has no user, and `LoyaltyInlineText` itself is unchanged (the
//        certificates list still uses it).
//
// NO RENDERER EXISTS in this repo, so the page is checked over its SOURCE with the TypeScript compiler
// API. Every checker is also run against fabricated violating sources and a clean one, so a checker that
// matches nothing cannot pass the real tree by accident. Every name below is fabricated (`ZQ42A`).

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const WEB = fileURLToPath(new URL('..', import.meta.url));
const rel = (f: string) => relative(WEB, f).split('\\').join('/');
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');

function parseText(file: string, text: string): ts.SourceFile {
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}
function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}
const filesUnder = (dir: string) =>
  existsSync(join(WEB, dir))
    ? (readdirSync(join(WEB, dir), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => rel(join(WEB, dir, f)))
    : [];

/** Every page-side file: all of `components/` and `app/travel/`. */
const PAGE_FILES = [...filesUnder('components'), ...filesUnder('app/travel')].filter((f) => !/\.test\.tsx?$/.test(f));
type Src = { file: string; text: string };
const realSources = (): Src[] => PAGE_FILES.map((file) => ({ file, text: read(file) }));

const isMemberNumberProp = (n: ts.Node): n is ts.PropertyAssignment =>
  ts.isPropertyAssignment(n) && (ts.isIdentifier(n.name) || ts.isStringLiteral(n.name)) && n.name.text === 'memberNumber';
const unwrap = (e: ts.Expression): ts.Expression => (ts.isParenthesizedExpression(e) ? unwrap(e.expression) : e);

/** The `memberNumber` keys of the sources, with the file and the text of the call or array that holds them. */
function memberNumberKeys(sources: Src[]): { file: string; prop: ts.PropertyAssignment; sf: ts.SourceFile }[] {
  const out: { file: string; prop: ts.PropertyAssignment; sf: ts.SourceFile }[] = [];
  for (const { file, text } of sources) {
    const sf = parseText(file, text);
    walk(sf, (n) => { if (isMemberNumberProp(n)) out.push({ file, prop: n, sf }); });
  }
  return out;
}

/**
 * Every way the sources send a member number other than in the add form's create body: a `memberNumber`
 * key anywhere but `LoyaltyAddPanel.tsx`'s POST to `/api/v1/loyalty/memberships`, or in a PATCH.
 */
function memberNumberSendProblems(sources: Src[]): string[] {
  const out: string[] = [];
  for (const { file, prop, sf } of memberNumberKeys(sources)) {
    // The enclosing `[path, body]` pair or `send(...)` call decides what the body is for.
    let p: ts.Node | undefined = prop.parent;
    let context = '';
    while (p && !ts.isSourceFile(p)) {
      if (ts.isArrayLiteralExpression(p) || ts.isCallExpression(p)) { context = p.getText(sf); break; }
      p = p.parent;
    }
    const createsMembership = file === 'components/LoyaltyAddPanel.tsx' && context.startsWith("['/api/v1/loyalty/memberships',");
    if (!createsMembership) out.push(`${file}: sends memberNumber (${prop.getText(sf)})`);
    if (/'PATCH'|patch\(/.test(context)) out.push(`${file}: memberNumber in an edit`);
  }
  return out;
}

/** Every way the sources could erase a number: a null `memberNumber`, or a "Remove number" control. */
function erasureProblems(sources: Src[]): string[] {
  const out: string[] = [];
  for (const { file, prop } of memberNumberKeys(sources)) {
    if (unwrap(prop.initializer).kind === ts.SyntaxKind.NullKeyword) out.push(`${file}: sends memberNumber: null`);
  }
  for (const { file, text } of sources) {
    if (/>\s*Remove number\s*</.test(text) || text.includes("'Remove number'")) out.push(`${file}: draws "Remove number"`);
    if (file !== 'components/LoyaltyCopyNumber.tsx' && text.includes('/member-number')) out.push(`${file}: names /member-number`);
  }
  return out;
}

/** The labels of the inline editors the sources draw, and every element with `startEmpty`. */
function inlineEditors(sources: Src[]): { labels: string[]; startEmpty: string[] } {
  const labels: string[] = [];
  const startEmpty: string[] = [];
  for (const { file, text } of sources) {
    const sf = parseText(file, text);
    walk(sf, (n) => {
      if (!(ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n))) return;
      const attrs = n.attributes.properties.filter(ts.isJsxAttribute);
      if (n.tagName.getText(sf) === 'LoyaltyInlineText') {
        const label = attrs.find((a) => a.name.getText(sf) === 'label');
        labels.push(label?.initializer && ts.isStringLiteral(label.initializer) ? label.initializer.text : '?');
      }
      if (attrs.some((a) => a.name.getText(sf) === 'startEmpty')) startEmpty.push(`${file}:${n.tagName.getText(sf)}`);
    });
  }
  return { labels, startEmpty };
}

const ADD_PANEL_OK: Src = {
  file: 'components/LoyaltyAddPanel.tsx',
  text: `const [path, body] = mode === 'membership' ? ['/api/v1/loyalty/memberships', { memberId: 1, programId: 2, memberNumber: optional('memberNumber'), tier: null }] : ['/x', {}];`,
};

describe('no member-number editor on /travel (P8-42a2, after P8-42i12)', () => {
  it('T42a2-U1: no page file sends memberNumber except the add form that creates a membership', () => {
    expect(PAGE_FILES.length).toBeGreaterThanOrEqual(10);
    const real = realSources();
    expect(memberNumberSendProblems(real)).toEqual([]);
    // The one key on the page is the create body, and it is there (so the check is not vacuous).
    expect(memberNumberKeys(real).map((k) => k.file)).toEqual(['components/LoyaltyAddPanel.tsx']);
    // The checker on fabricated sources: the create body passes; an edit, a second sender, a create from another file fail.
    expect(memberNumberSendProblems([ADD_PANEL_OK])).toEqual([]);
    const patch = { file: 'components/LoyaltyZqLine.tsx', text: "async function f(m, t) { await patch(`/api/v1/loyalty/memberships/${m.id}`, { memberNumber: t }); }" };
    expect(memberNumberSendProblems([ADD_PANEL_OK, patch]).join('\n')).toMatch(/LoyaltyZqLine\.tsx: sends memberNumber[\s\S]*memberNumber in an edit/);
    const send = { file: 'components/LoyaltyZqOther.tsx', text: "const go = () => send('PATCH', '/x', { memberNumber: 'ZQ42A-1' });" };
    expect(memberNumberSendProblems([ADD_PANEL_OK, send]).join('\n')).toMatch(/memberNumber in an edit/);
    const elsewhere = { file: 'components/LoyaltyZqAdd.tsx', text: ADD_PANEL_OK.text };
    expect(memberNumberSendProblems([elsewhere])).toEqual([`components/LoyaltyZqAdd.tsx: sends memberNumber (memberNumber: optional('memberNumber'))`]);
  });

  it('T42a2-U2: nothing can erase a member number: no null sender, no "Remove number", and the full-number route named by the copy action alone', () => {
    expect(erasureProblems(realSources())).toEqual([]);
    expect(read('components/LoyaltyCopyNumber.tsx')).toContain('/member-number');
    // The checker on fabricated sources.
    expect(erasureProblems([ADD_PANEL_OK])).toEqual([]);
    const nullSender = { file: 'components/LoyaltyZqLine.tsx', text: "const f = () => patch('/x', { memberNumber: null });" };
    expect(erasureProblems([nullSender])).toEqual(['components/LoyaltyZqLine.tsx: sends memberNumber: null']);
    const remover = { file: 'components/LoyaltyZqLine.tsx', text: 'export const R = () => <button type="button">Remove number</button>;' };
    expect(erasureProblems([remover])).toEqual(['components/LoyaltyZqLine.tsx: draws "Remove number"']);
    const route = { file: 'components/LoyaltyZqRoute.tsx', text: "export const p = '/api/v1/loyalty/memberships/1/member-number';" };
    expect(erasureProblems([route])).toEqual(['components/LoyaltyZqRoute.tsx: names /member-number']);
  });

  it('T42a2-U3: no inline editor for the number, the tier or the name remains, startEmpty has no user, and the inline editor itself is unchanged', () => {
    const { labels, startEmpty } = inlineEditors(realSources());
    for (const gone of ['member number', 'tier', 'member name']) expect(labels, gone).not.toContain(gone);
    expect(startEmpty).toEqual([]);
    // The certificates list still uses the inline editor, which keeps its options.
    expect(labels.length).toBeGreaterThan(0);
    const inline = read('components/LoyaltyInlineText.tsx');
    expect(inline).toMatch(/startEmpty = false/);
    expect(inline).toMatch(/setDraft\(startEmpty \? '' : value \?\? ''\)/);
    // The checker on fabricated sources.
    const numberEditor = { file: 'components/A.tsx', text: '<LoyaltyInlineText label="member number" startEmpty onSave={(t) => null} />' };
    expect(inlineEditors([numberEditor])).toEqual({ labels: ['member number'], startEmpty: ['components/A.tsx:LoyaltyInlineText'] });
  });
});
