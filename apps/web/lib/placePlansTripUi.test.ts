// PL2b — the trip link in the /places UI and the Places section of /trips/[id], by source and by static
// render (PL2b-UI1 to UI6), in the style of PL2's `placePlansUi.test.ts` and PL2a's
// `placePlansFreeUi.test.ts`: no browser and no jsdom. What the controls do when tapped at 1440 and 390 px
// is the scratch harness's (SPEC.md HARNESS).
//
// EVERYTHING IS FABRICATED: `ZQPL2B` names, made-up ids, literal dates, generic place names.
//
// TV1d: the plan form with its Trip select, the plan rows and the old trip page's Places section
// (`TripPlaces`) went with the old place model. Kept, with their ids: UI1's field rule over the plan
// component left (`PlacePlanPlace`) and UI6's rules over it and over both Travel pages. Removed: UI2 to
// UI5 (the trip link on a plan row, the Trip select, the trip page section) and UI1's counts of the
// removed files, each listed in EVIDENCE-TV1d.md.
//
// TR1ac (plan/tasks/TR1ac-one-place-search/SPEC.md): `PlacePlanPlace` was deleted with the old place picker, so the
// PlacePlan* file list would be empty and every scan over it vacuous. The scans now name the two files that took over
// adding a place: the one search field (`TripPlaceAdder`) and the typed-town fields (`CityPlacePicker`). One line of
// `CityPlacePicker` slices a string by a prefix's length (`typedCity`, pinned unchanged by the spec); it is not a figure
// on screen, so that exact text, and only it, is taken out before the length rule reads the file. The rule that a plan
// component imports nothing from the trips contract does not apply to the adder, which hands trip item places over
// (`TripItemPlaceKey`) and did so before TR1ac.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
const PLAN_COMPONENTS = readdirSync(join(WEB, 'components')).filter((f) => /^PlacePlan[A-Za-z]*\.tsx$/.test(f)).map((f) => `components/${f}`);
const COMPONENTS = ['components/TripPlaceAdder.tsx', 'components/CityPlacePicker.tsx'];
/** The one string slice in the scanned files (see the header); never a figure. */
const SLICE_NOT_A_FIGURE = 'country.slice(TERRITORY_PARENT_PREFIX.length)';
/** The adder adds trip item places, so it reads the trips contract's place key (see the header). */
const READS_TRIPS = ['components/TripPlaceAdder.tsx'];

const parse = (file: string, text: string) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}
/** Every `<input>`, `<select>` and `<textarea>` in `text` (by its line), and the ones missing the 16 px class. */
function fieldScan(file: string, text: string): { fields: string[]; problems: string[] } {
  const sf = parse(file, text);
  const fields: string[] = [];
  const problems: string[] = [];
  walk(sf, (n) => {
    if (!ts.isJsxSelfClosingElement(n) && !ts.isJsxOpeningElement(n)) return;
    const tag = n.tagName.getText(sf);
    if (!['input', 'select', 'textarea'].includes(tag)) return;
    const where = `${file}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} <${tag}>`;
    fields.push(where);
    const cls = n.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(sf) === 'className');
    const raw = cls && ts.isJsxAttribute(cls) ? cls.initializer?.getText(sf) ?? '' : '';
    // A className built from the file's FIELD constant carries the classes through it.
    const value = raw.includes('FIELD') ? `${raw} ${text.match(/const FIELD = '([^']*)'/)?.[1] ?? ''}` : raw;
    if (!/(^|[\s"'`])text-base sm:text-sm([\s"'`]|$)/.test(value)) problems.push(where);
  });
  return { fields, problems };
}

describe('trip link UI (PL2b-UI1 to UI6)', () => {
  it('PL2b-UI1: every field carries text-base sm:text-sm, the new totals are exact, and the scan catches a bad field', () => {
    const scans = COMPONENTS.map((f) => fieldScan(f, read(f)));
    expect(scans.flatMap((s) => s.problems)).toEqual([]);
    // TR1ac: no PlacePlan* component is left; the search field and the three typed-town fields are the total.
    expect(PLAN_COMPONENTS).toEqual([]);
    expect(COMPONENTS.flatMap((f) => fieldScan(f, read(f)).fields)).toHaveLength(4);
    // The scan is not vacuous.
    expect(fieldScan('x.tsx', 'const a = <select data-plan-field="trip" className="text-sm" />;').problems).toEqual(['x.tsx:1 <select>']);
    expect(fieldScan('x.tsx', 'const FIELD = \'text-sm\'; const a = <select className={FIELD} />;').problems).toEqual(['x.tsx:1 <select>']);
  });

  it('PL2b-UI6: the PL2 UI rules hold for the new code, neither page reads a clock, and both stay server components', () => {
    expect(COMPONENTS.map((f) => read(f).split(SLICE_NOT_A_FIGURE).length - 1)).toEqual([0, 1]);
    for (const f of COMPONENTS) {
      const code = strip(read(f)).replace(SLICE_NOT_A_FIGURE, '');
      expect(code, f).not.toMatch(/\.reduce\(/);
      expect(code, f).not.toMatch(/window\.confirm|(^|[^.\w])confirm\(/);
      expect(code, f).not.toMatch(/dangerouslySetInnerHTML/);
      expect(read(f), f).not.toMatch(/mapWorld|mapUs/);
      if (!READS_TRIPS.includes(f)) expect(read(f), f).not.toMatch(/from '@b8\/contracts\/trips'|from '\.\/trips'/);
      expect(code, f).not.toMatch(/new Date\(|Date\.now|Date\.UTC/);
      for (const m of code.matchAll(/\.length\b(?!\s*(?:===\s*0|>\s*0|\?))/g)) expect(`${f}: .length at ${m.index}`).toBe('no .length shown as a figure');
    }
    // TV1b: /places and /trips/[id] became /travel and /travel/[id]; neither renders the old plan-keyed Places section
    // or the plan form's trip options any more (D3, D8), so the three source pins on them are gone with it.
    for (const page of ['app/travel/page.tsx', 'app/travel/[id]/page.tsx']) {
      expect(strip(read(page)), page).not.toMatch(/Date\.now|new Date\(/);
      expect(read(page).trimStart().startsWith("'use client'"), page).toBe(false);
      expect(read(page), page).not.toMatch(/^['"]use client['"]/m);
    }
    expect(read('app/travel/[id]/page.tsx')).not.toMatch(/loadTripPlaces|<TripPlaces/);
    expect(read('app/travel/page.tsx')).not.toMatch(/loadTripOptions/);
  });
});
