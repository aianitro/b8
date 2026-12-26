// PL2a — free-form plans in the /places UI, by source and by static render (PL2a-UI1 to UI6), in the
// style of PL2's `placePlansUi.test.ts`: no browser and no jsdom. What the form does when typed into at
// 1440 and 390 px is the scratch harness's (SPEC.md HARNESS).
//
// EVERYTHING IS FABRICATED: `ZQPL2A` names, made-up ids, literal dates, generic place names.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import type { PlaceMember } from '@b8/contracts/places';
import type { PlacePlan } from '@b8/contracts/placePlans';
import PlacePlans from '@/components/PlacePlans';
import PlacePlanForm from '@/components/PlacePlanForm';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
const COMPONENTS = readdirSync(join(WEB, 'components')).filter((f) => /^PlacePlan[A-Za-z]*\.tsx$/.test(f)).map((f) => `components/${f}`);

const parse = (file: string, text: string) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}
type Field = { where: string; attrs: Record<string, string> };
/** Every `<input>`, `<select>` and `<textarea>` in `text` with its attributes as source text, and the ones missing the 16 px class. */
function fieldScan(file: string, text: string): { fields: Field[]; problems: string[] } {
  const sf = parse(file, text);
  const fields: Field[] = [];
  const problems: string[] = [];
  walk(sf, (n) => {
    if (!ts.isJsxSelfClosingElement(n) && !ts.isJsxOpeningElement(n)) return;
    const tag = n.tagName.getText(sf);
    if (!['input', 'select', 'textarea'].includes(tag)) return;
    const where = `${file}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} <${tag}>`;
    const attrs: Record<string, string> = {};
    for (const p of n.attributes.properties) if (ts.isJsxAttribute(p)) attrs[p.name.getText(sf)] = p.initializer?.getText(sf) ?? '';
    fields.push({ where, attrs });
    const raw = attrs.className ?? '';
    // A className built from the file's FIELD constant carries the classes through it.
    const value = raw.includes('FIELD') ? `${raw} ${text.match(/const FIELD = '([^']*)'/)?.[1] ?? ''}` : raw;
    if (!/(^|[\s"'`])text-base sm:text-sm([\s"'`]|$)/.test(value)) problems.push(where);
  });
  return { fields, problems };
}

const MEMBERS: PlaceMember[] = [
  { id: 4, displayName: 'ZQPL2A Alice', pinColor: 'blue', counts: { countries: 1, states: 0, parks: 0 } },
  { id: 9, displayName: 'ZQPL2A Bob', pinColor: 'orange', counts: { countries: 0, states: 0, parks: 0 } },
];
const plan = (id: number, kind: PlacePlan['kind'], code: string, date: string, memberIds: number[]): PlacePlan => ({ id, kind, code, date, memberIds });
const TODAY = '2027-03-12';
const rowOf = (html: string, id: number) => {
  const start = html.indexOf(`data-plan-row="${id}"`);
  return html.slice(start, html.indexOf('</li>', start));
};
const placeText = (row: string) => row.match(/<span data-plan-place=""[^>]*>([^<]*)<\/span>/)?.[1];

describe('free-form place plans UI (PL2a-UI1 to UI6)', () => {
  it('PL2a-UI1: every field carries text-base sm:text-sm, the total is exact, the name field has no maxLength, and the scan catches a bad field', () => {
    const scans = COMPONENTS.map((f) => fieldScan(f, read(f)));
    expect(scans.flatMap((s) => s.problems)).toEqual([]);
    const fields = scans.flatMap((s) => s.fields);
    // PL2's seven (kind, place, precision, day, month, year, member checkbox) and the typed name.
    expect(fields).toHaveLength(9);
    const name = fields.filter((f) => f.attrs['data-plan-field'] === '"name"');
    expect(name).toHaveLength(1);
    expect(Object.keys(name[0].attrs).map((k) => k.toLowerCase())).not.toContain('maxlength');
    // The new component is one of the scanned files.
    expect(COMPONENTS).toContain('components/PlacePlanPlace.tsx');
    // The scan is not vacuous.
    expect(fieldScan('x.tsx', 'const a = <input data-plan-field="name" className="text-sm" />;').problems).toEqual(['x.tsx:1 <input>']);
    expect(fieldScan('x.tsx', 'const FIELD = \'text-sm\'; const a = <select className={FIELD} />;').problems).toEqual(['x.tsx:1 <select>']);
  });

  it('PL2a-UI2: a free-form row shows "Kyoto, Japan" with data-plan-name, a catalog row has none, and every button names the label', () => {
    const plans: PlacePlan[] = [
      { id: 1, kind: 'country', code: 'JP', name: 'Kyoto', date: '2027-03-02', memberIds: [4] },
      plan(2, 'country', 'FR', '2027-03-02', [4]),
      { id: 3, kind: 'state', code: 'CA', name: 'Big Sur', date: '2027-05-01', memberIds: [9] },
      { id: 4, kind: 'country', code: 'JP', name: 'Japan', date: '2027-05-02', memberIds: [9] },
    ];
    const html = renderToStaticMarkup(createElement(PlacePlans, { today: TODAY, plans, members: MEMBERS, who: null }));
    expect(placeText(rowOf(html, 1))).toBe('Kyoto, Japan');
    expect(rowOf(html, 1)).toMatch(/data-plan-place="" data-plan-name="Kyoto"/);
    expect(placeText(rowOf(html, 2))).toBe('France');
    expect(rowOf(html, 2)).not.toContain('data-plan-name');
    expect(placeText(rowOf(html, 3))).toBe('Big Sur, California');
    expect(placeText(rowOf(html, 4))).toBe('Japan, Japan');
    // Plan 1 is past (the "Did you go?" group): Yes and Remove. Plan 3 is upcoming: Edit and Remove.
    const labels = (row: string) => [...row.matchAll(/<button [^>]*aria-label="([^"]*)"/g)].map((m) => m[1]);
    expect(labels(rowOf(html, 1))).toEqual(['Yes, we went to Kyoto, Japan', 'Remove the plan for Kyoto, Japan']);
    expect(labels(rowOf(html, 3))).toEqual(['Edit the plan for Big Sur, California', 'Remove the plan for Big Sur, California']);
  });

  it('PL2a-UI3: a typed name is text, never markup, in the row and in its labels', () => {
    const plans: PlacePlan[] = [{ id: 7, kind: 'country', code: 'JP', name: '<b>x</b>&amp;', date: '2027-05-02', memberIds: [4] }];
    const row = rowOf(renderToStaticMarkup(createElement(PlacePlans, { today: TODAY, plans, members: MEMBERS, who: null })), 7);
    expect(row).toContain('&lt;b&gt;x&lt;/b&gt;&amp;amp;, Japan');
    expect(row).not.toMatch(/<b>/);
    expect(row).not.toMatch(/<b[\s>]/);
    expect(row).toContain('aria-label="Edit the plan for &lt;b&gt;x&lt;/b&gt;&amp;amp;, Japan"');
    expect(row).toContain('data-plan-name="&lt;b&gt;x&lt;/b&gt;&amp;amp;"');
  });

  it('PL2a-UI4: the form offers both modes, a name field, a parent kind list without parks, resets the place on a mode change, and disables submit on a blank name', () => {
    const place = strip(read('components/PlacePlanPlace.tsx'));
    const form = strip(read('components/PlacePlanForm.tsx'));
    expect(place).toContain("KINDS_FOR_MODE: Record<PlanPlaceMode, readonly PlaceKind[]> = { catalog: ['country', 'state', 'park'], typed: ['country', 'state'] }");
    expect(place).toContain('{KINDS_FOR_MODE[mode].map((k) =>');
    expect(place).toMatch(/data-plan-field="name"/);
    expect(place).not.toMatch(/maxLength/);
    expect(form).toMatch(/function switchMode\(next: PlanPlaceMode\) \{\s*setMode\(next\);\s*setCode\(''\);\s*if \(next === 'typed' && kind === 'park'\) setKind\('country'\);/);
    expect(form).toContain("const ready = code !== '' && date !== '' && chosen.size > 0 && (mode === 'catalog' || !nameBlank);");
    expect(form).toContain("const body = mode === 'typed' ? { kind, code, name, date, memberIds } : { kind, code, date, memberIds };");
    // Rendered: a new plan opens in the list mode (three kinds, no name field); a stored free-form plan
    // opens typed with its name, its parent and only two kinds.
    const fresh = renderToStaticMarkup(createElement(PlacePlanForm, { today: TODAY, members: MEMBERS, defaultMemberIds: [4], onDone: () => {} }));
    expect(fresh).toMatch(/data-plan-mode="catalog" aria-pressed="true"/);
    expect(fresh).toMatch(/data-plan-mode="typed" aria-pressed="false"/);
    expect(fresh).not.toContain('data-plan-field="name"');
    expect(fresh).toContain('<option value="park">National park</option>');
    expect(fresh).toMatch(/data-plan-submit="" disabled=""/);
    const stored: PlacePlan = { id: 3, kind: 'country', code: 'JP', name: 'Kyoto', date: '2027-05-02', memberIds: [4] };
    const edit = renderToStaticMarkup(createElement(PlacePlanForm, { today: TODAY, members: MEMBERS, plan: stored, defaultMemberIds: [4], onDone: () => {} }));
    expect(edit).toMatch(/data-plan-mode="typed" aria-pressed="true"/);
    expect(edit).toMatch(/<input data-plan-field="name" [^>]*value="Kyoto"/);
    expect(edit).not.toMatch(/<input data-plan-field="name" [^>]*maxLength/i);
    const kindSelect = edit.match(/<select data-plan-field="kind"[\s\S]*?<\/select>/)![0];
    expect([...kindSelect.matchAll(/<option value="(\w+)"/g)].map((m) => m[1])).toEqual(['country', 'state']);
    expect(edit).toMatch(/<option value="JP" selected="">Japan<\/option>/);
    expect(edit).toMatch(/data-plan-submit=""[^>]*>Save plan</);
    expect(edit).not.toMatch(/data-plan-submit="" disabled/);
    // The same stored plan with a blank name (a hand-made fixture; the contract never stores one): submit disabled.
    for (const blank of ['', '   ', '\u00a0\u3000']) {
      const html = renderToStaticMarkup(createElement(PlacePlanForm, { today: TODAY, members: MEMBERS, plan: { ...stored, name: blank }, defaultMemberIds: [4], onDone: () => {} }));
      expect(html, JSON.stringify(blank)).toMatch(/data-plan-submit="" disabled=""/);
    }
  });

  it('PL2a-UI5: PL2\'s UI rules hold for the new code', () => {
    for (const f of COMPONENTS) {
      const code = strip(read(f));
      expect(code, f).not.toMatch(/\.reduce\(/);
      expect(code, f).not.toMatch(/window\.confirm|(^|[^.\w])confirm\(/);
      expect(code, f).not.toMatch(/dangerouslySetInnerHTML/);
      expect(read(f), f).not.toMatch(/mapWorld|mapUs/);
      for (const m of code.matchAll(/\.length\b(?!\s*(?:===\s*0|>\s*0|\?))/g)) expect(`${f}: .length at ${m.index}`).toBe('no .length shown as a figure');
    }
    // TV1b: the map's page is /travel.
    expect(strip(read('app/travel/page.tsx'))).not.toMatch(/Date\.now/);
  });

  it('PL2a-UI6: with no free-form plan the Planned section renders byte-identically to PL2', () => {
    const plans = [
      plan(1, 'country', 'AU', '2027-03-02', [4, 9]),
      plan(2, 'country', 'DE', '2027-02', [9]),
      plan(3, 'country', 'JP', '2027-03', [9]),
      plan(4, 'park', 'yose', '2027-03-12', [4]),
    ];
    const members: PlaceMember[] = [
      { id: 4, displayName: 'ZQPL2 Alice', pinColor: 'blue', counts: { countries: 1, states: 0, parks: 0 } },
      { id: 9, displayName: 'ZQPL2 Bob', pinColor: 'orange', counts: { countries: 0, states: 0, parks: 0 } },
    ];
    // sha256 of this render taken on the tree before PL2a (HEAD b1e1b22's components), for Everyone and focused on 9.
    for (const who of [null, 9]) {
      const html = renderToStaticMarkup(createElement(PlacePlans, { today: TODAY, plans, members, who }));
      expect(createHash('sha256').update(html).digest('hex')).toBe('abd000da2e0e68263988789f608ac0dc3c1caf6e7ab81c89d57e0fccbf9cb80a');
      expect(html).not.toContain('data-plan-name');
    }
  });
});
