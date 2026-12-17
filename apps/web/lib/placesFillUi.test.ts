// PL1a — the region fills, the focus view, the chips and the tabs by static render of the real
// components, and the places sources by scan (PL1a-W1 to W8), in the style of `placesUi.test.ts`: no
// browser and no jsdom. What the page does in a browser at 1440 and 390 px is the scratch harness's.
//
// EVERYTHING IS FABRICATED: `ZQPL1A` names and made-up ids.

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PIN_PALETTE, type PlaceKind, type PlaceMember, type PlaceVisit } from '@b8/contracts/places';
import { mapWorld } from '@/lib/places/mapWorld';
import PlacesMap from '@/components/PlacesMap';
import PlacesMembers from '@/components/PlacesMembers';
import { PlacesBucketTabs, PlacesMapSwitch, PlacesWhoSwitch } from '@/components/PlacesTabs';

// The client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
const text = (html: string) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const hexOf = (key: string) => PIN_PALETTE.find((c) => c.key === key)!.hex;

const MEMBERS: PlaceMember[] = [
  { id: 4, displayName: 'ZQPL1A Alice', pinColor: 'blue', counts: { countries: 2, states: 1, parks: 1 } },
  { id: 9, displayName: 'ZQPL1A Bob', pinColor: 'orange', counts: { countries: 3, states: 0, parks: 1 } },
  { id: 12, displayName: 'ZQPL1A Cleo', pinColor: 'green', counts: { countries: 2, states: 0, parks: 0 } },
];
const v = (memberId: number, kind: PlaceKind, code: string): PlaceVisit => ({ memberId, kind, code, year: null });
const VISITS: PlaceVisit[] = [
  v(4, 'country', 'DE'), v(4, 'country', 'FR'), v(4, 'state', 'CA'), v(4, 'park', 'yose'),
  v(9, 'country', 'DE'), v(9, 'country', 'ES'), v(9, 'country', 'FR'), v(9, 'park', 'yose'),
  v(12, 'country', 'FR'), v(12, 'country', 'JP'),
];

const render = (props: { view: 'world' | 'us'; members?: PlaceMember[]; visits?: PlaceVisit[]; who?: number | null }) =>
  renderToStaticMarkup(createElement(PlacesMap, { members: MEMBERS, visits: VISITS, ...props }));
/** The opening tag of one outline's path. */
const pathOf = (html: string, code: string) => html.match(new RegExp(`<path data-outline="${code}"[^>]*>`))?.[0] ?? '';
const pathsOf = (html: string) => [...html.matchAll(/<path data-outline="([^"]+)"[^>]*>/g)];
const PIN_RE = /<span data-pin="" data-member="(\d+)" data-kind="(\w+)" data-code="(\w+)" data-fill="(#[0-9a-f]+)" style="background-color:(#[0-9a-f]+)" class="([^"]+)"><\/span>/g;

/** A changed file's code (comments stripped) doing what the places files must not: count, filter visits, read the clock. */
function scanProblems(file: string, src: string): string[] {
  const code = strip(src);
  const out: string[] = [];
  if (/\.reduce\(/.test(code)) out.push(`${file}: .reduce(`);
  for (const m of code.matchAll(/(\w+)\.filter\(/g)) if (/visit/i.test(m[1])) out.push(`${file}: ${m[1]}.filter(`);
  if (/new Date\b/.test(code)) out.push(`${file}: new Date`);
  return out;
}
/** A ramp class outside `lib/places/fill.ts` (SPEC.md A0). */
function slateProblems(file: string, src: string): string[] {
  if (file === 'lib/places/fill.ts') return [];
  return [...src.matchAll(/fill-slate-|bg-slate-(?:400|500|700)\b/g)].map((m) => `${file}: ${m[0]}`);
}

describe('places fill UI (PL1a-W1 to W8)', () => {
  it('PL1a-W1: Everyone view fills visited countries from the ramp by class, unvisited land stays grey, every path keeps the white stroke', () => {
    const world = render({ view: 'world' });
    expect(world).toMatch(/<div data-map="world" role="img" aria-label="[^"]*" data-who="all"/);
    const fr = pathOf(world, 'FR');
    expect(fr).toMatch(/data-visited="3" data-fill-step="3" class="fill-slate-700"/);
    expect(fr).not.toMatch(/\sfill="/);
    expect(pathOf(world, 'DE')).toMatch(/data-visited="2" data-fill-step="2" class="fill-slate-500"/);
    for (const c of ['JP', 'ES']) {
      expect(pathOf(world, c)).toMatch(/data-visited="1" data-fill-step="1" class="fill-slate-400"/);
      expect(pathOf(world, c)).not.toMatch(/\sfill="/);
    }
    const au = pathOf(world, 'AU');
    expect(au).toMatch(/\sfill="#e5e7eb"/);
    expect(au).toMatch(/data-visited="0" data-fill-step="0"/);
    expect(au).not.toContain('class=');
    const paths = pathsOf(world);
    expect(paths.every((p) => /stroke="#ffffff" stroke-width="0.5"/.test(p[0]))).toBe(true);
    expect(paths.map((p) => p[1]).sort()).toEqual(Object.keys(mapWorld.outlines).sort());
    expect(paths.filter((p) => !/data-fill-step="0"/.test(p[0])).map((p) => p[1]).sort()).toEqual(['DE', 'ES', 'FR', 'JP']);
  });

  it('PL1a-W2: Everyone-view pins are the same markup with no who and with who null, and PL1\'s pin seam still matches', () => {
    for (const view of ['world', 'us'] as const) {
      const a = render({ view });
      const b = render({ view, who: null });
      const pins = (h: string) => [...h.matchAll(/<span data-pin-row="[^"]*"[^>]*>|<span data-pin=""[^>]*><\/span>/g)].map((m) => m[0]);
      expect(pins(a)).toEqual(pins(b));
      expect(pins(a).length).toBeGreaterThan(0);
    }
    const world = render({ view: 'world' });
    const pins = [...world.matchAll(PIN_RE)];
    expect(pins).toHaveLength(7);
    expect(pins.map((p) => `${p[1]} ${p[3]}`)).toEqual(['4 DE', '9 DE', '9 ES', '4 FR', '9 FR', '12 FR', '12 JP']);
    expect(pins.every((p) => p[4] === p[5] && /\bring-2 ring-white\b/.test(p[6]))).toBe(true);
  });

  it('PL1a-W3: focus on one member fills only their regions in their colour, draws only their pins, and names them', () => {
    const world = render({ view: 'world', who: 9 });
    expect(world).toMatch(/<div data-map="world" role="img" aria-label="World map of countries visited\. Focused on ZQPL1A Bob\. ZQPL1A Bob: 3 of 195 countries\." data-who="9"/);
    for (const c of ['FR', 'DE', 'ES']) {
      const p = pathOf(world, c);
      expect(p).toContain(`fill="${hexOf('orange')}"`);
      expect(p).toMatch(/data-visited="1" data-fill-step="member"/);
      expect(p).not.toContain('fill-slate');
    }
    for (const c of ['JP', 'AU']) expect(pathOf(world, c)).toMatch(/fill="#e5e7eb"[^>]*data-visited="0" data-fill-step="0"/);
    expect(world).not.toContain('fill-slate');
    const pins = [...world.matchAll(PIN_RE)];
    expect(pins.map((p) => `${p[1]} ${p[3]}`)).toEqual(['9 DE', '9 ES', '9 FR']);
    expect(world).not.toContain('data-legend');
    // US: the far-parks note is the focused member's alone.
    const withFar = [...VISITS, v(12, 'park', 'npsa')];
    const us = render({ view: 'us', visits: withFar, who: 9 });
    expect(us).toMatch(/aria-label="US map of states and national parks visited\. Focused on ZQPL1A Bob\. ZQPL1A Bob: 0 of 51 states, 1 of 63 parks\." data-who="9"/);
    expect(us).not.toContain('Not on this map');
    expect([...us.matchAll(PIN_RE)].map((p) => `${p[1]} ${p[3]}`)).toEqual(['9 yose']);
    expect(pathOf(us, 'CA')).toMatch(/fill="#e5e7eb"/);
    expect(render({ view: 'us', visits: withFar, who: 12 })).toContain('Not on this map: American Samoa');
    expect(render({ view: 'us', visits: withFar })).toContain('Not on this map: American Samoa');
    expect(pathOf(render({ view: 'us', who: 4 }), 'CA')).toMatch(new RegExp(`fill="${hexOf('blue')}"[^>]*data-fill-step="member"`));
  });

  it('PL1a-W4: the legend names the steps under the map in Everyone view, and only when something on this map is filled', () => {
    const legendOf = (html: string) => html.match(/<p data-legend=""[^>]*>[\s\S]*?<\/p>/)?.[0];
    const world = render({ view: 'world' });
    const legend = legendOf(world)!;
    expect(text(legend)).toBe('Members who visited: 1 · 2 · all 3');
    expect([...legend.matchAll(/data-legend-step="(\d)"[^>]*><span aria-hidden="true" class="[^"]*\b(bg-slate-\d+)"/g)].map((m) => `${m[1]} ${m[2]}`))
      .toEqual(['1 bg-slate-400', '2 bg-slate-500', '3 bg-slate-700']);
    // Inside the figure, after the map box.
    expect(world.indexOf('data-legend')).toBeGreaterThan(world.lastIndexOf('data-pin'));
    expect(world.indexOf('data-legend')).toBeLessThan(world.indexOf('</figure>'));
    expect(legendOf(render({ view: 'world', visits: [] }))).toBeUndefined();
    expect(legendOf(render({ view: 'us', visits: VISITS.filter((x) => x.kind !== 'state') }))).toBeUndefined();
    expect(legendOf(render({ view: 'us', visits: [v(4, 'park', 'yose')] }))).toBeUndefined();
    expect(legendOf(render({ view: 'world', who: 9 }))).toBeUndefined();
    expect(legendOf(render({ view: 'world', members: [] }))).toBeUndefined();
    const us = render({ view: 'us' });
    expect(text(legendOf(us)!)).toBe('Members who visited: 1 · 2 · all 3');
    expect(pathOf(us, 'CA')).toMatch(/data-visited="1" data-fill-step="1" class="fill-slate-400"/);
    const two = render({ view: 'world', members: MEMBERS.slice(0, 2), visits: VISITS.filter((x) => x.memberId !== 12) });
    expect(text(legendOf(two)!)).toBe('Members who visited: 1 · all 2');
  });

  it('PL1a-W5: each chip is a link that focuses its member, and the focused chip\'s link returns to Everyone', () => {
    const html = renderToStaticMarkup(createElement(PlacesMembers, { members: MEMBERS, map: 'us', bucket: 'states', who: 9 }));
    expect(html).toMatch(/<a data-chip-link="9" aria-current="true" class="[^"]*" href="\/places\?map=us&amp;bucket=states">/);
    expect(html).toMatch(/<a data-chip-link="4" class="[^"]*" href="\/places\?map=us&amp;bucket=states&amp;who=4">/);
    expect(html).toMatch(/<a data-chip-link="12" class="[^"]*" href="\/places\?map=us&amp;bucket=states&amp;who=12">/);
    expect([...html.matchAll(/aria-current="true"/g)]).toHaveLength(1);
    expect([...html.matchAll(/<li data-member-chip="(\d+)" data-focused="true"/g)].map((m) => m[1])).toEqual(['9']);
    expect([...html.matchAll(/data-focused=/g)]).toHaveLength(1);
    const none = renderToStaticMarkup(createElement(PlacesMembers, { members: MEMBERS, map: 'us', bucket: 'states' }));
    for (const id of [4, 9, 12]) expect(none).toMatch(new RegExp(`<a data-chip-link="${id}" class="[^"]*" href="/places\\?map=us&amp;bucket=states&amp;who=${id}">`));
    expect(none).not.toMatch(/aria-current|data-focused/);
    expect(html).toMatch(/<span aria-hidden="true" class="[^"]*">3 · 0 · 1<\/span><span data-counts="9" class="sr-only">3 of 195 countries · 0 of 51 states · 1 of 63 parks<\/span>/);
    // Rendered with members only (PL1's call), it defaults to World, Countries, Everyone.
    const bare = renderToStaticMarkup(createElement(PlacesMembers, { members: MEMBERS }));
    expect(bare).toContain('href="/places?map=world&amp;bucket=countries&amp;who=4"');
  });

  it('PL1a-W6: the colour select sits over the swatch only, beside the link and never inside it', () => {
    const html = renderToStaticMarkup(createElement(PlacesMembers, { members: MEMBERS, who: 4 }));
    for (const { id } of MEMBERS) {
      const hitAt = html.indexOf(`data-swatch-hit="${id}"`);
      const linkAt = html.indexOf(`<a data-chip-link="${id}"`);
      expect(hitAt).toBeGreaterThan(0);
      expect(linkAt).toBeGreaterThan(hitAt);
      const hit = html.slice(hitAt, linkAt);
      expect([...hit.matchAll(/<select\b/g)]).toHaveLength(1);
      expect(hit).toContain(`<select data-colour-select="${id}"`);
      expect(hit).not.toContain('<a');
      // The select is the hit box's last child and the link its next sibling.
      expect(hit.endsWith('</select></span>')).toBe(true);
      const hitClass = html.slice(hitAt).match(/^data-swatch-hit="\d+" class="([^"]*)"/)![1].split(/\s+/);
      expect(hitClass).toEqual(expect.arrayContaining(['h-11', 'w-11']));
      const select = hit.match(/<select [^>]*>/)![0];
      expect(select).toContain('text-base sm:text-sm');
      expect(select).not.toContain('-inset-px');
      expect(select).toContain(`aria-label="Pin colour for ${MEMBERS.find((m) => m.id === id)!.displayName}"`);
    }
    for (const a of html.match(/<a [\s\S]*?<\/a>/g) ?? []) expect(a).not.toMatch(/<select|<a [\s\S]*<a /);
    const COMPONENTS = readdirSync(join(WEB, 'components')).filter((f) => /^Places[A-Za-z]*\.tsx$/.test(f));
    expect(COMPONENTS.flatMap((f) => read(`components/${f}`).match(/<(input|select|textarea)\b/g) ?? [])).toHaveLength(4);
    // An option another member holds stays disabled.
    expect(html).toMatch(/data-colour-select="9"[\s\S]*?<option value="blue" disabled="">/);
  });

  it('PL1d-1: the Show switch lists Everyone then each member, marks the current one, and keeps map and bucket', () => {
    const html = renderToStaticMarkup(createElement(PlacesWhoSwitch, { map: 'us', bucket: 'parks', who: 9, members: MEMBERS }));
    expect(html).toMatch(/data-who-link="all" class="[^"]*" href="\/places\?map=us&amp;bucket=parks"/);
    expect(html).toMatch(/data-who-link="9" aria-current="page"[^>]*href="\/places\?map=us&amp;bucket=parks&amp;who=9"/);
    expect(html).toMatch(/data-who-link="4" class="[^"]*" href="\/places\?map=us&amp;bucket=parks&amp;who=4"/);
    expect([...html.matchAll(/data-who-link="([^"]+)"/g)].map((m) => m[1])).toEqual(['all', '4', '9', '12']);
    expect(html).toContain(`background-color:${hexOf('orange')}`);
    const all = renderToStaticMarkup(createElement(PlacesWhoSwitch, { map: 'world', bucket: 'countries', members: MEMBERS }));
    expect(all).toMatch(/data-who-link="all" aria-current="page"/);
    expect(renderToStaticMarkup(createElement(PlacesWhoSwitch, { map: 'world', bucket: 'countries', members: [] }))).toBe('');
  });

  it('PL1a-W7: the World/US switch and the bucket tabs carry who, and are PL1\'s without it', () => {
    const sw = renderToStaticMarkup(createElement(PlacesMapSwitch, { map: 'world', bucket: 'states', who: 9 }));
    expect(sw).toMatch(/data-map-link="world" aria-current="page"[^>]*href="\/places\?map=world&amp;bucket=states&amp;who=9"/);
    expect(sw).toMatch(/data-map-link="us" class="[^"]*" href="\/places\?map=us&amp;bucket=states&amp;who=9"/);
    const tabs = renderToStaticMarkup(createElement(PlacesBucketTabs, { map: 'us', bucket: 'parks', who: 9 }));
    const hrefs = [...tabs.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    expect(hrefs).toHaveLength(3);
    expect(hrefs.every((h) => h.endsWith('&amp;who=9'))).toBe(true);
    const plain = renderToStaticMarkup(createElement('div', null, createElement(PlacesMapSwitch, { map: 'us', bucket: 'parks' }), createElement(PlacesBucketTabs, { map: 'us', bucket: 'parks' })));
    expect(plain).toMatch(/data-map-link="us" aria-current="page"[^>]*href="\/places\?map=us&amp;bucket=parks"/);
    expect(plain).toMatch(/data-map-link="world" class="[^"]*" href="\/places\?map=world&amp;bucket=parks"/);
    expect(plain).toMatch(/data-bucket-link="parks" aria-current="page"[^>]*href="\/places\?map=us&amp;bucket=parks"/);
    expect(plain).toMatch(/data-bucket-link="countries" class="[^"]*" href="\/places\?map=us&amp;bucket=countries"/);
    expect(plain).not.toContain('who=');
  });

  it('PL1a-W8: the places sources keep the server boundary, count nothing in the wrong place, and keep the ramp in one module', () => {
    const page = read('app/places/page.tsx');
    expect(page).toContain('resolvePlacesParams(await searchParams)');
    expect(page).toContain('resolveWho(');
    const isClient = (src: string) => /^\s*['"]use client['"]/.test(strip(src));
    expect(isClient(page)).toBe(false);
    const map = read('components/PlacesMap.tsx');
    expect(isClient(map)).toBe(false);
    expect(map).toMatch(/from '@\/lib\/places\/mapWorld'/);
    expect(map).toMatch(/from '@\/lib\/places\/mapUs'/);
    for (const f of ['lib/places/fill.ts', 'components/PlacesMembers.tsx', 'components/PlacesTabs.tsx']) {
      expect(read(f)).not.toMatch(/mapWorld|mapUs/);
    }
    const changed = ['app/places/page.tsx', 'components/PlacesMap.tsx', 'components/PlacesMembers.tsx', 'components/PlacesTabs.tsx', 'lib/places/params.ts', 'lib/places/fill.ts'];
    expect(changed.flatMap((f) => scanProblems(f, read(f)))).toEqual([]);
    // Every ramp class in the places sources (tests excluded) is in fill.ts (SPEC.md A0).
    const files: string[] = [];
    const scan = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) scan(p);
        else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.ts$/.test(e.name)) files.push(relative(WEB, p));
      }
    };
    scan(join(WEB, 'app/places'));
    scan(join(WEB, 'lib/places'));
    for (const f of readdirSync(join(WEB, 'components'))) if (/^Places[A-Za-z]*\.tsx$/.test(f)) files.push(`components/${f}`);
    expect(files).toEqual(expect.arrayContaining(['lib/places/fill.ts', 'components/PlacesMap.tsx', 'app/places/page.tsx']));
    expect(files.flatMap((f) => slateProblems(f, read(f)))).toEqual([]);
    expect(read('lib/places/fill.ts')).toContain("'fill-slate-700'");
    // The scans are not vacuous.
    expect(scanProblems('x.ts', 'const a = visits.filter((v) => v.kind === k); const b = rows.reduce(f, 0); const c = new Date();'))
      .toEqual(['x.ts: .reduce(', 'x.ts: visits.filter(', 'x.ts: new Date']);
    expect(scanProblems('x.ts', '// visits.filter( in a comment\nconst a = 1;')).toEqual([]);
    expect(slateProblems('components/PlacesX.tsx', '<path className="fill-slate-400" /><span className="bg-slate-700" />'))
      .toEqual(['components/PlacesX.tsx: fill-slate-', 'components/PlacesX.tsx: bg-slate-700']);
  });
});
