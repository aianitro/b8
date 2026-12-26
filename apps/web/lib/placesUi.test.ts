// PL1 — the /places UI by its source and by static render (PL1-UI1 to UI7), in the style of
// `tripsUi.test.ts`: no browser and no jsdom. What the page serves over real HTTP is the gift surface
// script's H1 and H2; what it does in a browser at 1440 and 390 px is the scratch harness's.
//
// EVERYTHING IS FABRICATED: `ZQPL1` names and made-up ids.

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import { PIN_PALETTE, type PlaceMember, type PlaceVisit } from '@b8/contracts/places';
import { resolvePlacesParams } from '@/lib/places/params';
import PlacesMap from '@/components/PlacesMap';
import PlacesList from '@/components/PlacesList';
import PlacesMembers from '@/components/PlacesMembers';
import { PlacesBucketTabs, PlacesMapSwitch } from '@/components/PlacesTabs';

// The client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');

const COMPONENTS = readdirSync(join(WEB, 'components')).filter((f) => /^Places[A-Za-z]*\.tsx$/.test(f)).map((f) => `components/${f}`);

const parse = (file: string, text: string) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}

/** Every `<input>`, `<select>` and `<textarea>` in `text` whose className lacks `text-base sm:text-sm`. */
function fieldClassProblems(file: string, text: string): string[] {
  const sf = parse(file, text);
  const out: string[] = [];
  walk(sf, (n) => {
    if (!ts.isJsxSelfClosingElement(n) && !ts.isJsxOpeningElement(n)) return;
    const tag = n.tagName.getText(sf);
    if (!['input', 'select', 'textarea'].includes(tag)) return;
    const cls = n.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(sf) === 'className');
    const value = cls && ts.isJsxAttribute(cls) ? cls.initializer?.getText(sf) ?? '' : '';
    if (!/(^|[\s"'`])text-base sm:text-sm([\s"'`]|$)/.test(value)) {
      out.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} <${tag}>`);
    }
  });
  return out;
}

/** Client-side counting in a component: a reduce, a `.length` not used as a condition, a filter over visits. */
function countingProblems(file: string, text: string): string[] {
  const code = strip(text);
  const out: string[] = [];
  if (/\.reduce\(/.test(code)) out.push(`${file}: .reduce(`);
  for (const m of code.matchAll(/\.length\b(?!\s*(?:===\s*0|>\s*0|\?))/g)) out.push(`${file}: .length at ${m.index}`);
  for (const m of code.matchAll(/(\w+)\.filter\(/g)) if (/visit/i.test(m[1])) out.push(`${file}: ${m[1]}.filter(`);
  return out;
}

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

describe('places UI', () => {
  // TV1b (owner decisions D13, A0a): Trips and Places became one Travel entry, last, where Places was.
  it('PL1-UI1: Travel is the last sidebar entry, after /gifts; there is no Places, Trips or Nights & Miles entry', () => {
    const src = read('components/Sidebar.tsx');
    const nav = src.slice(src.indexOf('const NAV = ['), src.indexOf('];', src.indexOf('const NAV = [')));
    const hrefs = [...nav.matchAll(/\{ href: '([^']+)',\s+label: '([^']+)'/g)].map((m) => [m[1], m[2]]);
    expect(hrefs[hrefs.length - 1]).toEqual(['/travel', 'Travel']);
    const at = (h: string) => hrefs.findIndex((x) => x[0] === h);
    expect(at('/travel')).toBe(at('/gifts') + 1);
    expect(at('/places')).toBe(-1);
    expect(at('/trips')).toBe(-1);
    expect(hrefs.some((x) => x[1] === 'Nights & Miles')).toBe(false);
    expect(nav).toContain("icon: Plane }");
  });

  // TV1b: the map's page is /travel. The bucket tabs and lists are gone (D3); the travel item tabs and list follow the chips.
  it('PL1-UI2: the page reads map and bucket from searchParams through the resolver, which defaults and never throws; no JS clock', () => {
    const page = read('app/travel/page.tsx');
    expect(page).toContain('resolveTravelParams(params, today)');
    expect(strip(page)).not.toMatch(/new Date\(|Date\.now/);
    // REVIEW-1 N2: a failed load reaches the server log, as the error's class and code, no names.
    const logged = strip(page).slice(strip(page).indexOf('function logFailure'), strip(page).indexOf('export default'));
    expect(logged).toContain('console.error(');
    expect(logged).not.toMatch(/displayName|members|\.message/);
    // A6: the map comes before the member chips, which come before the tabs and the list.
    const order = ['<PlacesMapSwitch', '<PlacesMap ', '<PlacesMembers', '<TripsTabs', '<TripItemsList'].map((t) => page.indexOf(t));
    expect(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1]))).toBe(true);
    expect(resolvePlacesParams(undefined)).toEqual({ map: 'world', bucket: 'countries', kind: 'country' });
    expect(resolvePlacesParams({ map: 'us', bucket: 'parks' })).toEqual({ map: 'us', bucket: 'parks', kind: 'park' });
    expect(resolvePlacesParams({ map: 'states', bucket: 'states' })).toEqual({ map: 'world', bucket: 'states', kind: 'state' });
    for (const bad of [{ map: 'nonsense', bucket: 'nonsense' }, { map: ['us', 'world'], bucket: ['parks'] }, { map: '', bucket: '' }, { map: 'US', bucket: 'Parks' }]) {
      expect(resolvePlacesParams(bad)).toEqual({ map: 'world', bucket: 'countries', kind: 'country' });
    }
  });

  it('PL1-UI3: every input, select and textarea in the places components carries text-base sm:text-sm, and the scan catches one that does not', () => {
    expect(COMPONENTS.length).toBeGreaterThanOrEqual(5);
    expect([...COMPONENTS, 'app/travel/page.tsx'].flatMap((f) => fieldClassProblems(f, read(f)))).toEqual([]);
    const fields = COMPONENTS.flatMap((f) => read(f).match(/<(input|select|textarea)\b/g) ?? []);
    expect(fields).toHaveLength(4); // the colour select, the search, the tick, the year
    expect(fieldClassProblems('x.tsx', 'const a = <input className="text-sm border" />;')).toEqual(['x.tsx:1 <input>']);
  });

  it('PL1-UI4: the components count nothing: no reduce, no .length shown as a figure, no filter over visits; the only filter is the search', () => {
    expect(COMPONENTS.flatMap((f) => countingProblems(f, read(f)))).toEqual([]);
    const filters = COMPONENTS.flatMap((f) => [...strip(read(f)).matchAll(/([\w.[\]]+)\.filter\(/g)].map((m) => `${f}: ${m[1]}`));
    expect(filters).toEqual(['components/PlacesList.tsx: CATALOG[kind]']);
    expect(read('components/PlacesList.tsx')).toContain('CATALOG[kind].filter((r) => r.name.toLowerCase().includes(needle))');
    // The scan is not vacuous.
    expect(countingProblems('x.tsx', 'const n = visits.filter((v) => v.kind === k).length;')).toEqual(['x.tsx: .length at 44', 'x.tsx: visits.filter(']);
    expect(countingProblems('x.tsx', 'const n = rows.reduce((a) => a + 1, 0);')).toEqual(['x.tsx: .reduce(']);
    // The counts shown are the payload's, as text.
    const html = renderToStaticMarkup(createElement(PlacesMembers, { members: MEMBERS }));
    expect(html.replace(/<[^>]+>/g, '')).toContain('2 of 195 countries · 1 of 51 states · 0 of 63 parks');
    expect(html.replace(/<[^>]+>/g, '')).toContain('1 of 195 countries · 0 of 51 states · 1 of 63 parks');
    expect(html).toMatch(/<span aria-hidden="true" class="[^"]*">2 · 1 · 0<\/span><span data-counts="4" class="sr-only">2 of 195 countries · 1 of 51 states · 0 of 63 parks<\/span>/);
  });

  it('PL1-UI5: unticking a visit with a year goes through a rendered confirmation, never window.confirm', () => {
    const cell = read('components/PlacesVisitCell.tsx');
    const code = strip(cell);
    expect(code).not.toMatch(/\bconfirm\(/);
    expect(code).toContain('if (year !== null) return setConfirming(true);');
    expect(code).toContain('data-confirm-remove=""');
    expect(code).toMatch(/onClick=\{\(\) => send\('DELETE'\)\}/);
    expect(code).toContain("return send('DELETE');");
    // REVIEW-1 N3 and #30: the refresh is a transition whose pending state keeps the control
    // disabled, and a blur after Enter cannot send a second request.
    expect(code).toContain('startRefresh(() => router.refresh());');
    expect(code).toContain('const busy = saving || refreshing;');
    expect(code).toMatch(/function saveYear\(\) \{\n\s+if \(inFlight\.current \|\| busy\) return;/);
    expect(code).toMatch(/async function send\([^)]*\) \{\n\s+if \(inFlight\.current\) return;\n\s+inFlight\.current = true;/);
    expect(code).not.toMatch(/disabled=\{saving\b/);
  });

  it('PL1-UI6: the test seams and the map\'s accessible name are rendered', () => {
    const world = renderToStaticMarkup(createElement(PlacesMap, { view: 'world', members: MEMBERS, visits: VISITS }));
    expect(world).toMatch(/<div data-map="world" role="img" aria-label="World map of countries visited\. ZQPL1 Alice: 2 of 195 countries\. ZQPL1 Bob: 1 of 195 countries\."/);
    const pins = [...world.matchAll(/<span data-pin="" data-member="(\d+)" data-kind="(\w+)" data-code="(\w+)" data-fill="(#[0-9a-f]+)" style="background-color:(#[0-9a-f]+)" class="([^"]+)"><\/span>/g)];
    expect(pins.map((p) => `${p[1]} ${p[3]}`)).toEqual(['4 FR', '9 FR', '4 JP']);
    expect(pins.map((p) => p[4])).toEqual([PIN_PALETTE[0].hex, PIN_PALETTE[1].hex, PIN_PALETTE[0].hex]);
    expect(pins.every((p) => p[4] === p[5] && /\bh-4 w-4\b/.test(p[6]) && /\bring-2 ring-white\b/.test(p[6]))).toBe(true);
    // Members 4 and 9 at France are one row, in id order; JP is its own row.
    const rows = [...world.matchAll(/data-pin-row="([\w-]+)" style="left:clamp\([^"]+\);top:clamp\([^"]+\)"/g)].map((m) => m[1]);
    expect(rows).toEqual(['country-FR', 'country-JP']);
    const us = renderToStaticMarkup(createElement(PlacesMap, { view: 'us', members: MEMBERS, visits: VISITS }));
    expect(us).toContain('data-map="us"');
    expect([...us.matchAll(/data-pin=""/g)]).toHaveLength(1);
    expect(us).toMatch(/data-pin="" data-member="4" data-kind="state" data-code="CA"[^>]*class="[^"]*rounded-full/);
    expect(us).toContain('Not on this map: American Samoa');
    expect(renderToStaticMarkup(createElement(PlacesMap, { view: 'us', members: MEMBERS, visits: VISITS.slice(0, 3) }))).not.toContain('Not on this map');
    const list = renderToStaticMarkup(createElement(PlacesList, { kind: 'country', members: MEMBERS, visits: VISITS.filter((v) => v.kind === 'country') }));
    expect([...list.matchAll(/data-place-row=""/g)]).toHaveLength(195);
    expect(list).toMatch(/data-member="4" data-code="FR" aria-label="ZQPL1 Alice visited France"[^>]*checked=""/);
    expect(list).not.toMatch(/data-member="9" data-code="JP"[^>]*checked=""/);
    expect(list).toMatch(/placeholder="Year" data-year-member="9" data-code="FR"[^>]*value=""/);
    expect(list).toMatch(/data-year-member="4" data-code="FR"[^>]*value="2001"/);
    const tabs = renderToStaticMarkup(createElement('div', null, createElement(PlacesMapSwitch, { map: 'us', bucket: 'parks' }), createElement(PlacesBucketTabs, { map: 'us', bucket: 'parks' })));
    // TV1b: the links go to /travel and carry no bucket.
    expect(tabs).toMatch(/data-map-link="us" aria-current="page"[^>]*href="\/travel\?map=us"/);
    expect(tabs).toMatch(/data-map-link="world" class="[^"]*" href="\/travel\?map=world"/);
    expect(tabs).toMatch(/data-bucket-link="parks" aria-current="page"[^>]*href="\/travel\?map=us"/);
  });

  it('PL1-UI7: only the map component imports the geometry, and nothing outside the places files does', () => {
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
    const importers = files.filter((f) => /from '[^']*\/map(World|Us)'/.test(read(f)));
    expect(importers).toEqual(['components/PlacesMap.tsx']);
  });
});
