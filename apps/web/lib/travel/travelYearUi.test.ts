// TR1j — the year filter's markup and source (plan/tasks/TR1j-travel-year-filter/SPEC.md, TY-W1 to TY-W7): the real
// components rendered to static markup (the Year select and the tabs, the roll-up's ‹ › links, the map switch and the
// chips, the empty sentences), and source scans of the page and the select (16 px on touch, a 44 px target, no client
// state, the roll-up loaded only for a year). No database, no browser and no clock.
//
// EVERYTHING IS FABRICATED: members `ZQTV Ann`, `ZQTV Bob`, `ZQTV Cy`, made-up ids, small figures.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import type { TripRollupResponse } from '@b8/contracts/trips';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), usePathname: () => '/travel' }));

import TripsTabs from '@/components/TripsTabs';
import TripRollup from '@/components/TripRollup';
import TripItemsList from '@/components/TripItemsList';
import { PlacesMapSwitch } from '@/components/PlacesTabs';
import PlacesMembers from '@/components/PlacesMembers';
import { travelHref } from './travelPage';

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const unamp = (s: string) => s.replace(/&amp;/g, '&');
/** Every link's `href` (not the options' `data-href`), `&amp;` decoded. */
const hrefsOf = (html: string) => [...html.matchAll(/(?<![-\w])href="([^"]+)"/g)].map((m) => unamp(m[1]));
/** The `href` of the link carrying `aria-label="<label>"`. */
const linkHref = (html: string, label: string) => {
  const tag = (html.match(/<a [^>]*>/g) ?? []).find((t) => t.includes(`aria-label="${label}"`));
  return tag === undefined ? null : unamp(tag.match(/(?<![-\w])href="([^"]+)"/)![1]);
};

const SELECT_FILE = 'components/TravelYearSelect.tsx';
const MEMBERS = [
  { id: 1, displayName: 'ZQTV Ann', pinColor: 'blue' as const, counts: { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 } },
  { id: 2, displayName: 'ZQTV Bob', pinColor: 'orange' as const, counts: { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 } },
  { id: 3, displayName: 'ZQTV Cy', pinColor: 'green' as const, counts: { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 } },
];
const ROLL = (year: number): TripRollupResponse => ({ year, planned: '0.00', tripCount: 0, budget: null, gap: null });

/** The `<option>`s of the rendered select: their text, `data-href` and whether they are selected. */
function optionsOf(html: string): { text: string; href: string; selected: boolean }[] {
  return [...html.matchAll(/<option([^>]*)>([^<]*)<\/option>/g)].map((m) => ({
    text: m[2],
    href: unamp(m[1].match(/data-href="([^"]*)"/)?.[1] ?? ''),
    selected: /\sselected=""/.test(m[1]),
  }));
}

const parse = (file: string, text: string) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}

/** TB-S5's field scan (travelPageUi.test.ts), repeated here for the new file: a field whose classes lack `text-base sm:text-sm`. */
function fieldScan(file: string, text: string): { fields: string[]; problems: string[] } {
  const sf = parse(file, text);
  const fields: string[] = [];
  const problems: string[] = [];
  const field = text.match(/const FIELD = '([^']*)'/)?.[1] ?? '';
  walk(sf, (n) => {
    if (!ts.isJsxSelfClosingElement(n) && !ts.isJsxOpeningElement(n)) return;
    const tag = n.tagName.getText(sf);
    if (!['input', 'select', 'textarea'].includes(tag)) return;
    const where = `${file}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1} <${tag}>`;
    fields.push(where);
    const cls = n.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(sf) === 'className');
    const raw = cls && ts.isJsxAttribute(cls) ? cls.initializer?.getText(sf) ?? '' : '';
    const value = raw.includes('FIELD') ? `${raw} ${field}` : raw;
    if (!/(^|[\s"'`])text-base sm:text-sm([\s"'`]|$)/.test(value)) problems.push(where);
  });
  return { fields, problems };
}

/**
 * Every `rollup(` call of a source, and whether each sits on the non-null branch of a `view.year` null check: the
 * `whenFalse` side of `view.year === null ? … : …` (or the `whenTrue` side of `!==`), or inside an `if` with that test.
 * An unconditional call, or one under any other condition, is reported as ungated.
 */
function rollupCalls(text: string): { gated: boolean }[] {
  const sf = parse('page.tsx', text);
  const out: { gated: boolean }[] = [];
  const isYearNull = (e: ts.Expression, op: ts.SyntaxKind) => ts.isBinaryExpression(e) && e.operatorToken.kind === op
    && ((e.left.getText(sf) === 'view.year' && e.right.getText(sf) === 'null') || (e.right.getText(sf) === 'view.year' && e.left.getText(sf) === 'null'));
  walk(sf, (n) => {
    if (!ts.isCallExpression(n) || n.expression.getText(sf) !== 'rollup') return;
    let gated = false;
    for (let child: ts.Node = n, at = n.parent; at !== undefined; child = at, at = at.parent) {
      const node: ts.Node = at;
      if (ts.isConditionalExpression(node)) {
        const c = ts.isParenthesizedExpression(node.condition) ? node.condition.expression : node.condition;
        if ((isYearNull(c, ts.SyntaxKind.EqualsEqualsEqualsToken) && child === node.whenFalse)
          || (isYearNull(c, ts.SyntaxKind.ExclamationEqualsEqualsToken) && child === node.whenTrue)) { gated = true; break; }
      }
      if (ts.isIfStatement(node)) {
        if ((isYearNull(node.expression, ts.SyntaxKind.ExclamationEqualsEqualsToken) && child === node.thenStatement)
          || (isYearNull(node.expression, ts.SyntaxKind.EqualsEqualsEqualsToken) && child === node.elseStatement)) { gated = true; break; }
      }
    }
    out.push({ gated });
  });
  return out;
}

// ─── TY-W1 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-W1: the Year select beside the tabs', () => {
  const at2031 = renderToStaticMarkup(createElement(TripsTabs, { tab: 'past', year: 2031, map: 'us', who: 3, years: [2032, 2031, 2030] }));
  it('is one labelled select whose options are All years, then the years newest first', () => {
    expect(at2031.match(/<select[^>]*>/g)).toHaveLength(1);
    const tag = at2031.match(/<select[^>]*>/)![0];
    expect(tag).toContain('aria-label="Year"');
    expect(tag).toContain('data-year-filter=""');
    expect(optionsOf(at2031).map((o) => o.text)).toEqual(['All years', '2032', '2031', '2030']);
  });
  it('keeps the chosen year in all three tab links', () => {
    expect(hrefsOf(at2031)).toEqual(['/travel?map=us&tab=upcoming&year=2031&who=3', '/travel?map=us&tab=past&year=2031&who=3', '/travel?map=us&tab=all&year=2031&who=3']);
  });
  it('selects the URL\'s year, and only it', () => {
    expect(optionsOf(at2031).filter((o) => o.selected).map((o) => o.text)).toEqual(['2031']);
  });
  it('gives every option the builder\'s URL for the same map, tab and who, with no year for All', () => {
    const opts = optionsOf(at2031);
    expect(opts[0].href).toBe('/travel?map=us&tab=past&who=3');
    expect(opts.map((o) => o.href)).toEqual([null, 2032, 2031, 2030].map((year) => travelHref({ map: 'us', tab: 'past', year, who: 3 })));
  });
  it('selects All years and keeps year out of the tab links when the year is null', () => {
    const all = renderToStaticMarkup(createElement(TripsTabs, { tab: 'upcoming', year: null, map: 'world', who: null, years: [2031] }));
    expect(optionsOf(all).filter((o) => o.selected).map((o) => o.text)).toEqual(['All years']);
    const tabLinks = hrefsOf(all);
    expect(tabLinks).toEqual(['/travel?map=world&tab=upcoming', '/travel?map=world&tab=past', '/travel?map=world&tab=all']);
    for (const h of tabLinks) expect(h).not.toContain('year=');
  });
});

// ─── TY-W2 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-W2: the select is 16 px and 44 px tall on touch', () => {
  const src = read(SELECT_FILE);
  it('carries text-base sm:text-sm and min-h-11 on the select tag, outside any link', () => {
    const html = renderToStaticMarkup(createElement(TripsTabs, { tab: 'past', year: null, map: 'us', who: null, years: [] }));
    const tag = html.match(/<select[^>]*>/)![0];
    const cls = tag.match(/class="([^"]*)"/)![1].split(/\s+/);
    expect(cls).toContain('text-base');
    expect(cls).toContain('sm:text-sm');
    expect(cls).toContain('min-h-11');
    const before = html.slice(0, html.indexOf('<select'));
    expect(before.lastIndexOf('<a ')).toBeLessThan(before.lastIndexOf('</a>') + 1);
  });
  it('passes the field scan over the new file, which finds the select', () => {
    const scan = fieldScan(SELECT_FILE, src);
    expect(scan.fields).toHaveLength(1);
    expect(scan.fields[0]).toMatch(/<select>$/);
    expect(scan.problems).toEqual([]);
  });
  it('flags a select with only text-sm (the scan bites)', () => {
    expect(fieldScan('x.tsx', 'const a = <select className="text-sm" />;').problems).toEqual(['x.tsx:1 <select>']);
  });
});

// ─── TY-W3 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-W3: the existing renders are unchanged', () => {
  it('draws the TV1b tabs and no select without years', () => {
    const tabs = renderToStaticMarkup(createElement(TripsTabs, { tab: 'upcoming', year: 2099 }));
    expect(tabs).toContain('href="/travel?tab=upcoming&amp;year=2099"');
    expect(tabs).toContain('href="/travel?tab=past&amp;year=2099"');
    expect(tabs).toContain('data-tab="upcoming" aria-current="page"');
    expect(tabs).not.toContain('<select');
  });
  it('keeps the two-argument roll-up links', () => {
    const html = renderToStaticMarkup(createElement(TripRollup, { r: { year: 2031, planned: '0.00', tripCount: 0, budget: null, gap: null }, tab: 'past' }));
    expect([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(['/travel?tab=past&amp;year=2030', '/travel?tab=past&amp;year=2032']);
  });
});

// ─── TY-W4 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-W4: the roll-up links move the shared year and keep map and who', () => {
  it('keeps map and who, one year down and one up', () => {
    const html = renderToStaticMarkup(createElement(TripRollup, { r: ROLL(2031), tab: 'past', map: 'us', who: 3 }));
    expect(linkHref(html, 'Previous year')).toBe('/travel?map=us&tab=past&year=2030&who=3');
    expect(linkHref(html, 'Next year')).toBe('/travel?map=us&tab=past&year=2032&who=3');
  });
  it('has no who with who null', () => {
    const html = renderToStaticMarkup(createElement(TripRollup, { r: ROLL(2031), tab: 'past', map: 'us', who: null }));
    expect(hrefsOf(html)).toEqual(['/travel?map=us&tab=past&year=2030', '/travel?map=us&tab=past&year=2032']);
  });
  it('has no ‹ at 2000 and no › at 2100', () => {
    const lo = renderToStaticMarkup(createElement(TripRollup, { r: ROLL(2000), tab: 'upcoming', map: 'world', who: 3 }));
    expect(lo).not.toContain('Previous year');
    expect(hrefsOf(lo)).toEqual(['/travel?map=world&tab=upcoming&year=2001&who=3']);
    const hi = renderToStaticMarkup(createElement(TripRollup, { r: ROLL(2100), tab: 'upcoming', map: 'world', who: 3 }));
    expect(hi).not.toContain('Next year');
    expect(hrefsOf(hi)).toEqual(['/travel?map=world&tab=upcoming&year=2099&who=3']);
  });
});

// ─── TY-W5 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-W5: the map switch and the chips carry the year only when there is one', () => {
  const render = (year: number | null) => [
    renderToStaticMarkup(createElement(PlacesMapSwitch, { map: 'world', bucket: 'countries', who: 3, tab: 'past', year })),
    renderToStaticMarkup(createElement(PlacesMembers, { members: MEMBERS, map: 'world', who: 3, tab: 'past', year })),
  ].flatMap(hrefsOf);
  it('writes no year at all for null', () => {
    const hrefs = render(null);
    expect(hrefs.length).toBeGreaterThanOrEqual(5);
    for (const h of hrefs) expect(h, h).not.toContain('year=');
  });
  it('writes &year=2031 before who on every link for 2031', () => {
    const hrefs = render(2031);
    expect(hrefs.length).toBeGreaterThanOrEqual(5);
    for (const h of hrefs) {
      expect(h, h).toContain('&year=2031');
      if (h.includes('who=')) expect(h.indexOf('&year=2031'), h).toBeLessThan(h.indexOf('who='));
    }
  });
});

// ─── TY-W6 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-W6: the empty sentences', () => {
  const empty = (tab: 'upcoming' | 'past', year?: number | null) =>
    renderToStaticMarkup(createElement(TripItemsList, { groups: { dated: [], undated: [] }, tab, members: [], ...(year === undefined ? {} : { year }) }));
  it('names the year, and is the whole output', () => {
    const past = empty('past', 2031);
    expect(textOf(past)).toBe('No past items in 2031.');
    expect(past).not.toContain('data-undated');
    expect(past).not.toContain('Date unknown');
    expect(textOf(empty('upcoming', 2031))).toBe('No upcoming items in 2031.');
  });
  it('keeps the All-years sentences for null and for an omitted year', () => {
    for (const year of [null, undefined]) {
      expect(textOf(empty('upcoming', year))).toBe('Nothing upcoming. Add a trip to start planning.');
      expect(textOf(empty('past', year))).toBe('Nothing in the past yet.');
    }
  });
});

// ─── TY-W7 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-W7: the page loads the roll-up only for a year, and keeps no year in client state', () => {
  const page = strip(read('app/travel/page.tsx'));
  const select = strip(read(SELECT_FILE));
  it('keeps the pinned resolve call and drops the default year', () => {
    expect(page).toContain('resolveTravelParams(params, today)');
    expect(page).not.toContain('defaultRollupYear');
  });
  it('calls rollup( exactly once, on the non-null branch of a view.year check', () => {
    expect(rollupCalls(page)).toEqual([{ gated: true }]);
  });
  it('flags an unconditional or fallback rollup call (the scan bites)', () => {
    expect(rollupCalls('const r = rollup(view.year);')).toEqual([{ gated: false }]);
    expect(rollupCalls('const r = rollup(view.year ?? 2027);')).toEqual([{ gated: false }]);
    expect(rollupCalls('const r = view.year === null ? rollup(2027) : null;')).toEqual([{ gated: false }]);
    expect(rollupCalls('const r = view.year === null ? null : rollup(view.year);')).toEqual([{ gated: true }]);
    expect(rollupCalls('if (view.year !== null) { r = rollup(view.year); }')).toEqual([{ gated: true }]);
  });
  it('holds no year in state, storage or an effect', () => {
    for (const src of [page, select]) {
      expect(src).not.toMatch(/useState|useEffect|localStorage|sessionStorage|fetch\(/);
    }
    expect(page).not.toMatch(/['"]use client['"]/);
  });
  // The TR1j 'leaves the map component untouched' working-tree check was retired by PL4-travel-cities A1: it guarded
  // TR1j's own scope, and PL4 (R14/R16) must edit the map, so it would block every later commit that touches it.
});
