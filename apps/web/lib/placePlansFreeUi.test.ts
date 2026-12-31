// PL2a — free-form plans in the /places UI, by source and by static render (PL2a-UI1 to UI6), in the
// style of PL2's `placePlansUi.test.ts`: no browser and no jsdom. What the form does when typed into at
// 1440 and 390 px is the scratch harness's (SPEC.md HARNESS).
//
// EVERYTHING IS FABRICATED: `ZQPL2A` names, made-up ids, literal dates, generic place names.
//
// TV1d: the plan list, row and form went with the old place model; the place picker `PlacePlanPlace`
// stays (the travel item form uses it). Kept, with their ids: UI1's field rules over the picker, UI4's
// source assertions about the picker, and UI5's rules over every plan component left. Removed: UI2,
// UI3 and UI6 (the plan rows and the Planned section) and UI4's lines about the plan form, each listed
// in EVIDENCE-TV1d.md.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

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

describe('free-form place plans UI (PL2a-UI1 to UI6)', () => {
  it('PL2a-UI1: every field carries text-base sm:text-sm, the total is exact, the name field has no maxLength, and the scan catches a bad field', () => {
    const scans = COMPONENTS.map((f) => fieldScan(f, read(f)));
    expect(scans.flatMap((s) => s.problems)).toEqual([]);
    const fields = scans.flatMap((s) => s.fields);
    // TV1d: the picker's kind, place and typed name (precision, day, month, year and the member checkbox were the form's).
    expect(fields).toHaveLength(3);
    const name = fields.filter((f) => f.attrs['data-plan-field'] === '"name"');
    expect(name).toHaveLength(1);
    expect(Object.keys(name[0].attrs).map((k) => k.toLowerCase())).not.toContain('maxlength');
    // The new component is one of the scanned files.
    expect(COMPONENTS).toContain('components/PlacePlanPlace.tsx');
    // The scan is not vacuous.
    expect(fieldScan('x.tsx', 'const a = <input data-plan-field="name" className="text-sm" />;').problems).toEqual(['x.tsx:1 <input>']);
    expect(fieldScan('x.tsx', 'const FIELD = \'text-sm\'; const a = <select className={FIELD} />;').problems).toEqual(['x.tsx:1 <select>']);
  });

  it('PL2a-UI4: the picker offers both modes, a name field and a parent kind list without parks', () => {
    const place = strip(read('components/PlacePlanPlace.tsx'));
    // Territories live inside the catalog Country list (2026-12-30); the typed mode's parents are still Country and State.
    expect(place).toContain("KINDS_FOR_MODE: Record<PlanPlaceMode, readonly PlaceKind[]> = { catalog: ['country', 'state', 'park'], typed: ['country', 'state'] }");
    expect(place).toContain('{KINDS_FOR_MODE[mode].map((k) =>');
    expect(place).toMatch(/data-plan-field="name"/);
    expect(place).not.toMatch(/maxLength/);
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
});
