// PL2 — the planned-visits UI on /places by its source and by static render (PL2-UI1 to UI8), in the
// style of `placesUi.test.ts`: no browser and no jsdom. What the page does in a browser at 1440 and
// 390 px is the scratch harness's (SPEC.md HARNESS).
//
// EVERYTHING IS FABRICATED: `ZQPL2` names, made-up ids, and literal dates; `today` is always injected.
//
// TV1d: the plan list, row and form components, the plan store and the plan routes went with the old
// place model, and `PlacesMap` draws hollow pins from travel facts only. Kept, with their ids: the map's
// byte-identical render with nothing planned (the PL2-UI2 hashes, unchanged), the hollow-pin markup,
// the legend rule and the focus rule, each now fed the planned facts equivalent to the plans they used;
// the page checks of UI1; the field and counting scans of UI3 and UI4 over the one plan component left
// (`PlacePlanPlace`); the geometry rule of UI7; the page clock rule of UI8. Removed: UI5 (the Planned
// section) and every line about the removed components, routes and store, each listed in
// EVIDENCE-TV1d.md.
//
// TR1ac (plan/tasks/TR1ac-one-place-search/SPEC.md): `PlacePlanPlace` was deleted with the old place picker, so the
// PlacePlan* file list would be empty and every scan over it vacuous. The scans now name the two files that took over
// adding a place: the one search field (`TripPlaceAdder`) and the typed-town fields (`CityPlacePicker`). One line of
// `CityPlacePicker` slices a string by a prefix's length (`typedCity`, pinned unchanged by the spec); it is not a figure
// on screen, so that exact text, and only it, is taken out before the length rule reads the file.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import { PIN_PALETTE, type PlaceKind, type PlaceMember, type PlaceVisit } from '@b8/contracts/places';
import type { TravelMapFact } from '@b8/contracts/travel';
import PlacesMap from '@/components/PlacesMap';

// The client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');

const PLAN_FILES = readdirSync(join(WEB, 'components')).filter((f) => /^PlacePlan[A-Za-z]*\.tsx$/.test(f));
const COMPONENTS = ['components/TripPlaceAdder.tsx', 'components/CityPlacePicker.tsx'];
/** The one string slice in the scanned files (see the header); never a figure. */
const SLICE_NOT_A_FIGURE = 'country.slice(TERRITORY_PARENT_PREFIX.length)';

const parse = (file: string, text: string) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}

/** Every `<input>`, `<select>` and `<textarea>` in `text`, and the ones whose className lacks `text-base sm:text-sm`. */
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
    // A className built from the shared FIELD constant carries the classes through it.
    const value = raw.includes('FIELD') ? `${raw} ${text.match(/const FIELD = '([^']*)'/)?.[1] ?? ''}` : raw;
    if (!/(^|[\s"'`])text-base sm:text-sm([\s"'`]|$)/.test(value)) problems.push(where);
  });
  return { fields, problems };
}

/** Client-side counting or filtering in a component: a reduce, a `.length` not used as a condition, a filter over plans or visits. */
function countingProblems(file: string, text: string): string[] {
  const code = strip(text);
  const out: string[] = [];
  if (/\.reduce\(/.test(code)) out.push(`${file}: .reduce(`);
  for (const m of code.matchAll(/\.length\b(?!\s*(?:===\s*0|>\s*0|\?))/g)) out.push(`${file}: .length at ${m.index}`);
  for (const m of code.matchAll(/(\w+)\.filter\(/g)) if (/visit|plan|past|upcoming/i.test(m[1])) out.push(`${file}: ${m[1]}.filter(`);
  if (/window\.confirm|(^|[^.\w])confirm\(/.test(code)) out.push(`${file}: confirm(`);
  return out;
}

// The PL1-UI6 fixture, verbatim.
const MEMBERS: PlaceMember[] = [
  { id: 4, displayName: 'ZQPL1 Alice', pinColor: 'blue', counts: { countries: 2, states: 1, parks: 0, territories: 0, cities: 0 } },
  { id: 9, displayName: 'ZQPL1 Bob', pinColor: 'orange', counts: { countries: 1, states: 0, parks: 1, territories: 0, cities: 0 } },
];
const VISITS: PlaceVisit[] = [
  { memberId: 4, kind: 'country', code: 'FR', year: 2001 },
  { memberId: 4, kind: 'country', code: 'JP', year: null },
  { memberId: 4, kind: 'state', code: 'CA', year: null },
  { memberId: 9, kind: 'country', code: 'FR', year: null },
  { memberId: 9, kind: 'park', code: 'npsa', year: null },
];
/**
 * sha256 of `PlacesMap`'s static render of that fixture, taken on the tree before PL2 (HEAD 7df8bf9)
 * for World and US, Everyone and focused on member 9. A different render with no plans fails here.
 */
/** Owner 2026-12-29: the US map draws a grey tree per park nobody shown has been to, plus its legend; strip exactly those. */
const OPEN_PARK_MARKUP = /<span data-open-park="[a-z]+"[^>]*><svg[^>]*><path[^>]*><\/path><path[^>]*><\/path><\/svg><\/span>|<p data-open-park-legend=""[^>]*><svg[^>]*><path[^>]*><\/path><\/svg>Not visited yet<\/p>/g;
// Owner 2026-12-30: territories count as countries in the World label ("of 242 countries"); the fixture has no
// territory visit, so mapping back to the PL5 wording restores the pinned render exactly.
const withoutOpenParks = (html: string) => html.replace(OPEN_PARK_MARKUP, '')
  .replace(/ of 242 countries/g, ` of 195 countries, 0 of 47 territories`);
const BEFORE: Record<string, string> = {
  // Re-pinned for PL3 (2026-12-26): all four renders now carry the city layer and the finer outline
  // path data. PL3-W1 (lib/places/mapCitiesUi.test.ts) proves that nothing else in them changed: it
  // hashes the render without the layer and the path data against the tree before PL3.
  // World re-pinned again for PL3a (2026-12-26): nine new country outlines; PL3-W1 strips exactly those
  // nine elements and still matches the tree before PL3.
  // World null and US null re-pinned 2026-12-29: one split glyph per place replaced the teardrop per member.
  // World null and 9 re-pinned 2026-12-30 for PL5: 35 territory outline elements, the new path data (Norway without
  // Svalbard and Jan Mayen, the carved and keyed territories out of otherLand) and the territory count in the World map's
  // accessible name. PL3-W1 strips exactly those and still matches its HEAD hashes.
  // World null and 9 re-pinned 2026-12-30 for PL6: the Antarctica outline element and its path data, the taller viewBox,
  // every pin's vertical percentage and the territory count's 47 in the accessible name. PL3-W1 masks exactly those and
  // still matches the literals it measured on the tree before PL6's generator change.
  'world null': 'c517bb6748acdbba8f0f077d9768310e14c1634f86ab98edf7db91981831d11b',
  // World null and 9 re-pinned 2026-12-28: French Guiana left France's outline for otherLand (EXTENT_EXCLUDE).
  // Re-pinned 2026-12-26: a focused map draws no filled country/state pin (its fill marks them).
  // Re-pinned 2026-12-30: a focused map draws its member's country pins again (supersedes PL1j).
  'world 9': '089c3089482104820aa490611f4e94de282bf5b424e21ac581515cf47fc1e88c',
  'us null': '7bda941dc70421450f0649c294b43ef5c942203bcf6fc53c4528c8b0104bbc1e',
  'us 9': '3e2bb2167d5be88ba36a28596e4a6489a3b4a077827596074e15dad9adc07a7d',
};

const PL2_MEMBERS: PlaceMember[] = [
  { id: 4, displayName: 'ZQPL2 Alice', pinColor: 'blue', counts: { countries: 1, states: 0, parks: 0, territories: 0, cities: 0 } },
  { id: 9, displayName: 'ZQPL2 Bob', pinColor: 'orange', counts: { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 } },
];
/**
 * The travel facts equivalent to a set of plans (TV1d): one `planned` fact per plan member and place,
 * plus one `visited` fact per visit of the fixture, because the facts path suppresses a hollow pin by
 * the visited facts (as the page builds its visits from the same facts).
 */
const planned = (kind: PlaceKind, code: string, memberIds: number[], itemId: number): TravelMapFact[] =>
  memberIds.map((memberId) => ({ memberId, kind, code, status: 'planned', itemId, label: null }));
const visitedFacts = (visits: readonly PlaceVisit[]): TravelMapFact[] =>
  visits.map((v, i) => ({ memberId: v.memberId, kind: v.kind, code: v.code, status: 'visited', itemId: 100 + i, label: null }));
const PLANNED: TravelMapFact[] = [
  ...planned('country', 'AU', [4, 9], 1),
  ...planned('country', 'DE', [9], 2),
  ...planned('country', 'JP', [9], 3),
  ...planned('park', 'yose', [4], 4),
];

describe('place plans UI (PL2-UI1 to UI8)', () => {
  // TV1b (SPEC-TV1b.md Q17, D3, D8): /places became /travel, which draws the map from the travel items and lists no plans;
  // the Planned section, its rows and its failed-load sentence are gone with the plan form (removed assertions listed in
  // the TV1b evidence). What stays of PL2-UI1: the map's page imports no geometry, reads no clock and hands the resolved
  // `who` to the map, the plans route still calls the store, and a focused map draws only that member's hollow pins.
  it('PL2-UI1: the page imports no geometry, reads no clock and hands the resolved who on; a focused map draws only that member\'s hollow pins', async () => {
    const page = read('app/travel/page.tsx');
    expect(page).toContain("import { loadTravelPageMap, type TravelPageMap } from '@/lib/travelStore';");
    expect(page).not.toMatch(/mapWorld|mapUs/);
    expect(strip(page)).not.toMatch(/new Date\(/);
    // PL4: the map also takes the travel map's resolved cities, after the facts.
    expect(page).toMatch(/<PlacesMap [^>]*who=\{who\} facts=\{mapData\.map\.facts\} cityFacts=\{mapData\.map\.cityFacts\} \/>/);
    expect(page).toContain('who={who} tab={view.tab} year={view.year} />');
    // Rendered: focused on member 9, the map draws only 9's hollow pins.
    const visits: PlaceVisit[] = [{ memberId: 4, kind: 'country', code: 'FR', year: 2001 }];
    const focused = renderToStaticMarkup(createElement(PlacesMap, { view: 'world', members: PL2_MEMBERS, visits, who: 9, facts: [...visitedFacts(visits), ...PLANNED] }));
    expect([...focused.matchAll(/data-plan-pin="" data-member="(\d+)" data-kind="country" data-code="(\w+)"/g)].map((m) => `${m[1]} ${m[2]}`))
      .toEqual(['9 AU', '9 DE', '9 JP']);
  });

  it('PL2-UI2: with no plans the map renders byte-identically to before PL2; hollow pins are outlined, filled pins never carry the hollow seams', () => {
    for (const view of ['world', 'us'] as const) {
      for (const who of [null, 9]) {
        const without = renderToStaticMarkup(createElement(PlacesMap, { view, members: MEMBERS, visits: VISITS, who }));
        expect(without.match(OPEN_PARK_MARKUP)?.length ?? 0, `${view} ${who} open parks`).toBe(view === 'us' ? 62 : 0); // npsa, the fixture's one park, is off the US map
        expect(createHash('sha256').update(withoutOpenParks(without)).digest('hex')).toBe(BEFORE[`${view} ${who}`]);
        expect(renderToStaticMarkup(createElement(PlacesMap, { view, members: MEMBERS, visits: VISITS, who, facts: [] }))).toBe(without);
      }
    }
    const facts = [...visitedFacts(VISITS), ...planned('country', 'FR', [4, 9], 1), ...planned('country', 'DE', [9], 2), ...planned('park', 'yose', [4], 3)];
    const world = renderToStaticMarkup(createElement(PlacesMap, { view: 'world', members: MEMBERS, visits: VISITS, facts }));
    // Member 4 and 9 both visited FR: no hollow pin there. DE for 9 is hollow; the park is not on the World map.
    const hollow = [...world.matchAll(/<span data-plan-pin="" data-member="(\d+)" data-kind="(\w+)" data-code="(\w+)" style="border-color:(#[0-9a-f]+)" class="([^"]+)"><\/span>/g)];
    expect(hollow.map((h) => `${h[1]} ${h[2]} ${h[3]}`)).toEqual(['9 country DE']);
    expect(hollow[0][4]).toBe(PIN_PALETTE[1].hex);
    expect(hollow[0][5]).not.toMatch(/(^|\s)bg-/);
    expect(world).not.toMatch(/data-plan-pin="[^>]*background-color/);
    const glyph = world.match(/<svg data-plan-pin-glyph=""[^>]*>([\s\S]*?)<\/svg>/)!;
    const glyphPaths = [...glyph[1].matchAll(/<path [^>]*>/g)].map((m) => m[0]);
    expect(glyphPaths.length > 0).toBe(true);
    for (const p of glyphPaths) {
      expect(p).toContain('fill="none"');
      expect(p).toContain(`stroke="${PIN_PALETTE[1].hex}"`);
    }
    expect(world).not.toMatch(/data-pin=""[^>]*data-plan-pin|data-plan-pin=""[^>]*data-pin=""/);
    expect([...world.matchAll(/data-pin=""/g)]).toHaveLength(3);
    // The US map: the yose hollow pin for member 4 is square.
    const us = renderToStaticMarkup(createElement(PlacesMap, { view: 'us', members: MEMBERS, visits: VISITS, facts }));
    expect(us).toMatch(/data-plan-pin="" data-member="4" data-kind="park" data-code="yose"[^>]*class="[^"]*rounded-\[3px\]/);
    // A planned region is never shaded: DE stays land grey.
    expect(world).toMatch(/<path data-outline="DE"[^>]*data-fill-step="0"/);
  });

  it('PL2-UI3: every field in the plan components carries text-base sm:text-sm, the field count is exact, and the scan catches a bad field', () => {
    // TR1ac: the place picker went too; the adder and the typed-town fields are scanned instead.
    expect(PLAN_FILES).toEqual([]);
    const scans = COMPONENTS.map((f) => fieldScan(f, read(f)));
    expect(scans.flatMap((s) => s.problems)).toEqual([]);
    // The search field, then the town name, country and US state.
    expect(scans.flatMap((s) => s.fields)).toHaveLength(4);
    expect(fieldScan('x.tsx', 'const a = <input className="text-sm border" />;').problems).toEqual(['x.tsx:1 <input>']);
    expect(fieldScan('x.tsx', 'const FIELD = \'text-sm\'; const a = <select className={FIELD} />;').problems).toEqual(['x.tsx:1 <select>']);
  });

  it('PL2-UI4: the components count and filter nothing and never call confirm', () => {
    expect(COMPONENTS.map((f) => read(f).split(SLICE_NOT_A_FIGURE).length - 1)).toEqual([0, 1]);
    expect(COMPONENTS.flatMap((f) => countingProblems(f, read(f).replace(SLICE_NOT_A_FIGURE, '')))).toEqual([]);
    expect(countingProblems('x.tsx', 'const n = plans.filter((p) => p.x).length; window.confirm("x");'))
      .toEqual(['x.tsx: .length at 34', 'x.tsx: plans.filter(', 'x.tsx: confirm(']);
    expect(countingProblems('x.tsx', 'const n = rows.reduce((a) => a + 1, 0); if (confirm("y")) {}')).toEqual(['x.tsx: .reduce(', 'x.tsx: confirm(']);
  });

  it('PL2-UI6: the Planned legend shows only when the map draws a hollow pin', () => {
    const base = visitedFacts(VISITS);
    const withPin = renderToStaticMarkup(createElement(PlacesMap, { view: 'world', members: MEMBERS, visits: VISITS, facts: [...base, ...planned('country', 'DE', [9], 1)] }));
    expect(withPin).toMatch(/<p data-plan-legend=""[^>]*>[\s\S]*?Planned<\/p>/);
    expect(withPin).toMatch(/data-plan-legend=""[^>]*><span aria-hidden="true" class="[^"]*border-2[^"]*"/);
    // A plan whose members all visited the place, or a plan this view does not draw: no hollow pin, no legend.
    for (const plans of [planned('country', 'FR', [4, 9], 1), planned('state', 'NY', [4], 2)]) {
      const html = renderToStaticMarkup(createElement(PlacesMap, { view: 'world', members: MEMBERS, visits: VISITS, facts: [...base, ...plans] }));
      expect(html).not.toContain('data-plan-legend');
      expect(html).not.toContain('data-plan-pin');
    }
    // Focused on a member with no plan here: no legend either.
    expect(renderToStaticMarkup(createElement(PlacesMap, { view: 'world', members: MEMBERS, visits: VISITS, who: 4, facts: [...base, ...planned('country', 'DE', [9], 1)] })))
      .not.toContain('data-plan-legend');
  });

  it('PL2-UI7: only the map component imports the geometry; no plan component does', () => {
    const files: string[] = [];
    const scan = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (['node_modules', '.next'].includes(e.name)) continue;
        const p = join(dir, e.name);
        if (e.isDirectory()) scan(p);
        else if (/\.(ts|tsx|mjs)$/.test(e.name) && !/\.test\.ts$/.test(e.name)) files.push(relative(WEB, p));
      }
    };
    for (const d of ['app', 'components', 'lib']) scan(join(WEB, d));
    // TR1al: the state icon builder reads the US outlines too, on the server only.
    expect(files.filter((f) => /from '[^']*\/map(World|Us)'/.test(read(f)))).toEqual(['components/PlacesMap.tsx', 'lib/places/routeMap.ts', 'lib/places/stateShape.ts']);
    for (const f of [...COMPONENTS, 'lib/places/planPins.ts']) expect(read(f)).not.toMatch(/mapWorld|mapUs/);
  });

  // TV1d: the trip form and the plan form went (the travel item form is the one form now), so of UI8 only
  // the page's clock rule stays; the form lines and the untouched-TripForm guard are listed as removed.
  it('PL2-UI8: no clock on the page', () => {
    expect(strip(read('app/travel/page.tsx'))).not.toMatch(/Date\.now|new Date\(/);
  });
});
