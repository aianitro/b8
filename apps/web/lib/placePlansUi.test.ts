// PL2 — the planned-visits UI on /places by its source and by static render (PL2-UI1 to UI8), in the
// style of `placesUi.test.ts`: no browser and no jsdom. What the page does in a browser at 1440 and
// 390 px is the scratch harness's (SPEC.md HARNESS).
//
// EVERYTHING IS FABRICATED: `ZQPL2` names, made-up ids, and literal dates; `today` is always injected.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PIN_PALETTE, type PlaceMember, type PlaceVisit, type PlacesResponse } from '@b8/contracts/places';
import type { PlacePlan, PlansResponse } from '@b8/contracts/placePlans';
import PlacesMap from '@/components/PlacesMap';
import PlacePlans from '@/components/PlacePlans';

// The client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

// The page's two loaders, replaced so the page can be rendered with no database (PL2-UI1).
const stores = vi.hoisted(() => ({ places: null as null | (() => Promise<unknown>), plans: null as null | (() => Promise<unknown>) }));
vi.mock('@/lib/placesStore', () => ({ loadPlaces: () => stores.places!() }));
vi.mock('@/lib/placePlansStore', () => ({ loadPlans: () => stores.plans!() }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');

const COMPONENTS = readdirSync(join(WEB, 'components')).filter((f) => /^PlacePlan[A-Za-z]*\.tsx$/.test(f)).map((f) => `components/${f}`);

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
  { id: 4, displayName: 'ZQPL1 Alice', pinColor: 'blue', counts: { countries: 2, states: 1, parks: 0 } },
  { id: 9, displayName: 'ZQPL1 Bob', pinColor: 'orange', counts: { countries: 1, states: 0, parks: 1 } },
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
const BEFORE: Record<string, string> = {
  'world null': '2fd5b2223f172fb783e7703b0d8a5769f55a4daae9ea82b279682be06f78dd95',
  'world 9': '4a6a90c43cc3e3c581a31c7e9bac79e849f34ef91e0a846ea7262d0ef3f5f21e',
  'us null': 'd8c8b2243ff959db7576246a55f27cb3b11cd452d6ee9d0c6c661cfa1f3a2fb3',
  'us 9': 'c4cfe3553f6db12f9341dc381604e087827f9328620e27ef348b68f63a5eb782',
};

const PL2_MEMBERS: PlaceMember[] = [
  { id: 4, displayName: 'ZQPL2 Alice', pinColor: 'blue', counts: { countries: 1, states: 0, parks: 0 } },
  { id: 9, displayName: 'ZQPL2 Bob', pinColor: 'orange', counts: { countries: 0, states: 0, parks: 0 } },
];
const plan = (id: number, kind: PlacePlan['kind'], code: string, date: string, memberIds: number[]): PlacePlan => ({ id, kind, code, date, memberIds });
const TODAY = '2027-03-12';
const PLANS: PlacePlan[] = [
  plan(1, 'country', 'AU', '2027-03-02', [4, 9]),
  plan(2, 'country', 'DE', '2027-02', [9]),
  plan(3, 'country', 'JP', '2027-03', [9]),
  plan(4, 'park', 'yose', '2027-03-12', [4]),
];
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const hex = (id: number) => (id === 4 ? PIN_PALETTE[0].hex : PIN_PALETTE[1].hex);

beforeEach(() => {
  stores.places = async () => ({ members: PL2_MEMBERS, visits: [{ memberId: 4, kind: 'country', code: 'FR', year: 2001 }] } satisfies PlacesResponse);
  stores.plans = async () => ({ today: TODAY, plans: PLANS } satisfies PlansResponse);
});

async function renderPage(params: Record<string, string> = {}): Promise<string> {
  const { default: PlacesPage } = await import('@/app/places/page');
  return renderToStaticMarkup(await PlacesPage({ searchParams: Promise.resolve(params) }));
}

describe('place plans UI (PL2-UI1 to UI8)', () => {
  it('PL2-UI1: the page loads plans through the store, imports no geometry, reads no clock, hands the resolved who on, and survives a failed plans load', async () => {
    const page = read('app/places/page.tsx');
    expect(page).toContain("import { loadPlans } from '@/lib/placePlansStore';");
    expect(page).toContain('plans = await loadPlans();');
    expect(page).not.toMatch(/mapWorld|mapUs/);
    expect(strip(page)).not.toMatch(/new Date\(/);
    expect(page).toContain('plans={plansForWho(plans.plans, who)}');
    expect(page).toMatch(/<PlacesMap [^>]*who=\{who\} plans=\{plans\?\.plans\} \/>/);
    expect(page).toContain('who={who} />');
    // The route calls the same store function.
    expect(read('app/api/v1/places/plans/route.ts')).toContain('return ok(await loadPlans());');
    // Rendered: focused on member 9, only 9's plans are listed and the map draws only 9's hollow pins.
    const focused = await renderPage({ who: '9' });
    expect([...focused.matchAll(/data-plan-row="(\d+)"/g)].map((m) => m[1])).toEqual(['1', '2', '3']);
    expect([...focused.matchAll(/data-plan-pin="" data-member="(\d+)" data-kind="country" data-code="(\w+)"/g)].map((m) => `${m[1]} ${m[2]}`))
      .toEqual(['9 AU', '9 DE', '9 JP']);
    // A failed plans load: one sentence, the rest of the page still there, no hollow pin.
    stores.plans = async () => { throw Object.assign(new Error('boom'), { code: '42P01' }); };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failed = await renderPage();
    spy.mockRestore();
    expect(failed.match(/Planned visits could not be loaded\./g)).toHaveLength(1);
    expect(failed).toContain('data-map="world"');
    expect(failed).toContain('data-pin=""');
    expect(failed).toContain('data-bucket-link="countries"');
    expect(failed).not.toContain('data-plan-pin');
    expect(failed).not.toContain('data-plans=""');
    // PL1's behaviour on a failed visits load is kept.
    stores.places = async () => { throw new Error('boom'); };
    const spy2 = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await renderPage()).toContain('Places could not be loaded. Reload the page to try again.');
    spy2.mockRestore();
  });

  it('PL2-UI2: with no plans the map renders byte-identically to before PL2; hollow pins are outlined, filled pins never carry the hollow seams', () => {
    for (const view of ['world', 'us'] as const) {
      for (const who of [null, 9]) {
        const without = renderToStaticMarkup(createElement(PlacesMap, { view, members: MEMBERS, visits: VISITS, who }));
        expect(createHash('sha256').update(without).digest('hex')).toBe(BEFORE[`${view} ${who}`]);
        expect(renderToStaticMarkup(createElement(PlacesMap, { view, members: MEMBERS, visits: VISITS, who, plans: [] }))).toBe(without);
      }
    }
    const plans = [plan(1, 'country', 'FR', '2030-01-01', [4, 9]), plan(2, 'country', 'DE', '2030-01', [9]), plan(3, 'park', 'yose', '2030-02', [4])];
    const world = renderToStaticMarkup(createElement(PlacesMap, { view: 'world', members: MEMBERS, visits: VISITS, plans }));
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
    const us = renderToStaticMarkup(createElement(PlacesMap, { view: 'us', members: MEMBERS, visits: VISITS, plans }));
    expect(us).toMatch(/data-plan-pin="" data-member="4" data-kind="park" data-code="yose"[^>]*class="[^"]*rounded-\[3px\]/);
    // A planned region is never shaded: DE stays land grey.
    expect(world).toMatch(/<path data-outline="DE"[^>]*data-fill-step="0"/);
  });

  it('PL2-UI3: every field in the plan components carries text-base sm:text-sm, the field count is exact, and the scan catches a bad field', () => {
    expect(COMPONENTS.length).toBeGreaterThanOrEqual(2);
    const scans = COMPONENTS.map((f) => fieldScan(f, read(f)));
    expect(scans.flatMap((s) => s.problems)).toEqual([]);
    // kind, place, precision (a select), day, month, year, one member checkbox, and PL2a's typed place name.
    expect(scans.flatMap((s) => s.fields)).toHaveLength(9);
    expect(fieldScan('x.tsx', 'const a = <input className="text-sm border" />;').problems).toEqual(['x.tsx:1 <input>']);
    expect(fieldScan('x.tsx', 'const FIELD = \'text-sm\'; const a = <select className={FIELD} />;').problems).toEqual(['x.tsx:1 <select>']);
  });

  it('PL2-UI4: the components count and filter nothing, never call confirm, and Remove goes through a rendered confirmation held in state', () => {
    expect(COMPONENTS.flatMap((f) => countingProblems(f, read(f)))).toEqual([]);
    expect(countingProblems('x.tsx', 'const n = plans.filter((p) => p.x).length; window.confirm("x");'))
      .toEqual(['x.tsx: .length at 34', 'x.tsx: plans.filter(', 'x.tsx: confirm(']);
    expect(countingProblems('x.tsx', 'const n = rows.reduce((a) => a + 1, 0); if (confirm("y")) {}')).toEqual(['x.tsx: .reduce(', 'x.tsx: confirm(']);
    const row = strip(read('components/PlacePlanRow.tsx'));
    expect(row).toContain('const [removing, setRemoving] = useState(false);');
    expect(row).toMatch(/data-plan-remove="" [^>]*onClick=\{\(\) => setRemoving\(true\)\}/);
    expect(row).toMatch(/data-plan-remove-confirm="" [^>]*onClick=\{\(\) => send\('DELETE', /);
    expect(row.match(/send\('DELETE'/g)).toHaveLength(1);
    expect(row).toContain('{removing ? (');
    // Yes is one tap to the visited endpoint.
    expect(row).toMatch(/data-plan-yes="" [^>]*onClick=\{\(\) => send\('POST', `\/api\/v1\/places\/plans\/\$\{plan\.id\}\/visited`\)\}/);
  });

  it('PL2-UI5: the Planned section lists "Did you go?" only with a past plan, Upcoming in order, formatted dates, one named dot per member, and one sentence when empty', () => {
    const html = renderToStaticMarkup(createElement(PlacePlans, { today: TODAY, plans: PLANS, members: PL2_MEMBERS, who: null }));
    expect(html).toContain('data-plan-add=""');
    expect(text(html)).toContain('Add plan');
    const past = html.slice(html.indexOf('data-plans-past'), html.indexOf('data-plans-upcoming'));
    const upcoming = html.slice(html.indexOf('data-plans-upcoming'));
    expect(text(past)).toContain('Did you go?');
    expect([...past.matchAll(/data-plan-row="(\d+)" data-plan-group="past"/g)].map((m) => m[1])).toEqual(['1', '2']);
    expect([...upcoming.matchAll(/data-plan-row="(\d+)" data-plan-group="upcoming"/g)].map((m) => m[1])).toEqual(['3', '4']);
    expect([...past.matchAll(/data-plan-yes=""/g)]).toHaveLength(2);
    expect([...past.matchAll(/data-plan-remove=""/g)]).toHaveLength(2);
    expect(past).not.toContain('data-plan-edit');
    expect([...upcoming.matchAll(/data-plan-edit=""/g)]).toHaveLength(2);
    expect(upcoming).not.toContain('data-plan-yes');
    expect([...html.matchAll(/data-plan-date=""[^>]*>([^<]+)</g)].map((m) => m[1])).toEqual(['2 Mar 2027', 'Feb 2027', 'Mar 2027', '12 Mar 2027']);
    expect([...html.matchAll(/data-plan-place=""[^>]*>([^<]+)</g)].map((m) => m[1])).toEqual(['Australia', 'Germany', 'Japan', 'Yosemite']);
    // Plan 1 has both members' dots, each named and in the member's palette colour.
    const row1 = html.slice(html.indexOf('data-plan-row="1"'), html.indexOf('data-plan-row="2"'));
    const dots = [...row1.matchAll(/data-plan-dot="(\d+)" role="img" aria-label="([^"]+)" title="[^"]+" style="background-color:(#[0-9a-f]+)"/g)];
    expect(dots.map((d) => [d[1], d[2], d[3]])).toEqual([['4', 'ZQPL2 Alice', hex(4)], ['9', 'ZQPL2 Bob', hex(9)]]);
    // Every button of a rendered row names its place, and every button in the row source has an
    // accessible name built from the place (the confirm and keep buttons render only after a tap).
    for (const [id, name] of [['1', 'Australia'], ['3', 'Japan']] as const) {
      const start = html.indexOf(`data-plan-row="${id}"`);
      const rowHtml = html.slice(start, html.indexOf('</li>', start));
      const buttons = [...rowHtml.matchAll(/<button [^>]*>/g)].map((m) => m[0]);
      expect(buttons.length >= 2).toBe(true);
      for (const b of buttons) expect(b.match(/aria-label="([^"]*)"/)?.[1] ?? '').toContain(name);
    }
    const rowSf = parse('components/PlacePlanRow.tsx', read('components/PlacePlanRow.tsx'));
    const labels: string[] = [];
    walk(rowSf, (n) => {
      if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && n.tagName.getText(rowSf) === 'button') {
        const label = n.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(rowSf) === 'aria-label');
        labels.push(label && ts.isJsxAttribute(label) ? label.initializer?.getText(rowSf) ?? '' : '');
      }
    });
    expect(labels).toHaveLength(5);
    for (const l of labels) expect(l).toMatch(/\$\{place\}/);
    // No past plan: no "Did you go?".
    const future = renderToStaticMarkup(createElement(PlacePlans, { today: TODAY, plans: PLANS.slice(2), members: PL2_MEMBERS, who: null }));
    expect(future).not.toContain('Did you go?');
    // Nothing planned: the one sentence, no heading of either group, no figure.
    const empty = renderToStaticMarkup(createElement(PlacePlans, { today: TODAY, plans: [], members: PL2_MEMBERS, who: null }));
    expect(text(empty)).toContain('Nothing planned yet. Add a plan to see it on the map.');
    expect(empty).not.toContain('Did you go?');
    expect(empty).not.toContain('Upcoming');
    expect(text(empty)).not.toMatch(/\b0\b/);
  });

  it('PL2-UI6: the Planned legend shows only when the map draws a hollow pin', () => {
    const withPin = renderToStaticMarkup(createElement(PlacesMap, { view: 'world', members: MEMBERS, visits: VISITS, plans: [plan(1, 'country', 'DE', '2030-01', [9])] }));
    expect(withPin).toMatch(/<p data-plan-legend=""[^>]*>[\s\S]*?Planned<\/p>/);
    expect(withPin).toMatch(/data-plan-legend=""[^>]*><span aria-hidden="true" class="[^"]*border-2[^"]*"/);
    // A plan whose members all visited the place, or a plan this view does not draw: no hollow pin, no legend.
    for (const plans of [[plan(1, 'country', 'FR', '2030-01', [4, 9])], [plan(2, 'state', 'NY', '2030-01', [4])]]) {
      const html = renderToStaticMarkup(createElement(PlacesMap, { view: 'world', members: MEMBERS, visits: VISITS, plans }));
      expect(html).not.toContain('data-plan-legend');
      expect(html).not.toContain('data-plan-pin');
    }
    // Focused on a member with no plan here: no legend either.
    expect(renderToStaticMarkup(createElement(PlacesMap, { view: 'world', members: MEMBERS, visits: VISITS, who: 4, plans: [plan(1, 'country', 'DE', '2030-01', [9])] })))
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
    expect(files.filter((f) => /from '[^']*\/map(World|Us)'/.test(read(f)))).toEqual(['components/PlacesMap.tsx']);
    for (const f of [...COMPONENTS, 'lib/places/planPins.ts', 'lib/placePlansStore.ts']) expect(read(f)).not.toMatch(/mapWorld|mapUs/);
  });

  it('PL2-UI8: no clock on the page; TripForm and the trips pages are untouched; the month field is local to a plan component', () => {
    expect(strip(read('app/places/page.tsx'))).not.toMatch(/Date\.now|new Date\(/);
    const root = join(WEB, '../..');
    expect(() => execFileSync('git', ['diff', '--quiet', 'HEAD', '--', 'apps/web/components/TripForm.tsx', 'apps/web/app/trips', ':(exclude)apps/web/app/trips/[[]id]/page.tsx'], { cwd: root })).not.toThrow();
    const form = read('components/PlacePlanForm.tsx');
    expect(form).toContain('data-plan-field="month"');
    expect(form).toContain('data-plan-field="year"');
    expect(form).not.toMatch(/type="month"/);
    expect(form).not.toMatch(/from '\.\/TripForm'|from '@\/components\/TripForm'/);
    // The year starts from the server's today, never a clock.
    expect(form).toContain('today.slice(0, 4)');
    expect(strip(form)).not.toMatch(/new Date\(|Date\.now|Date\.UTC/);
  });
});
