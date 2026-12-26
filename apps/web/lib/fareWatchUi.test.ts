// FW1 — the fare watching UI, by source and by static render (FW1-UI1 to FW1-UI6), in the style of
// PL2's `placePlansUi.test.ts`: no browser and no jsdom. TV1c re-keyed the watch from the planned visit to the
// travel item: the dialog and the block take a `tripId` and the item's `name`, the card links to the item, and a
// plan row draws no fare node at all (SPEC-TV1c.md Q13; the item-page states are `travel/tripFareUi.test.ts`). What the dialog and the row do at 1440 and
// 390 px in a real browser is the scratch harness's (SPEC.md #20).
//
// EVERYTHING IS FABRICATED: `ZQFW1` names, made-up ids, literal dates, the airports ATL, JFK, HND and
// NRT, the airlines `ZQFW1 Air` and `ZQFW1 Wings`, round prices.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import type { PlaceMember } from '@b8/contracts/places';
import type { PlacePlan } from '@b8/contracts/placePlans';
import { formatFarePrice, type FareAlertDeal, type FareCheck, type FareSettingsResponse, type FareWatchDetailResponse } from '@b8/contracts/fares';
import FareWatchSummary, { fareAgeText } from '@/components/FareWatchSummary';
import FareWatchDialog, { FARE_DETAIL_FAILED } from '@/components/FareWatchDialog';
import FareHomeAirports from '@/components/FareHomeAirports';
import FareDealsCard from '@/components/FareDealsCard';
import PlacePlans from '@/components/PlacePlans';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
const FARE_COMPONENTS = readdirSync(join(WEB, 'components')).filter((f) => /^Fare[A-Za-z]*\.tsx$/.test(f)).map((f) => `components/${f}`);
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

const parse = (file: string, src: string) => ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}
type Field = { where: string; attrs: Record<string, string> };
/** Every `<input>`, `<select>` and `<textarea>` in `src` with its attributes, and those missing the 16 px class. */
function fieldScan(file: string, src: string): { fields: Field[]; problems: string[] } {
  const sf = parse(file, src);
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
    const cls = attrs.className ?? '';
    if (!(/(^|[\s"'`])text-base([\s"'`]|$)/.test(cls) && /(^|[\s"'`])sm:text-sm([\s"'`]|$)/.test(cls))) problems.push(where);
  });
  return { fields, problems };
}

const SETTINGS: FareSettingsResponse = { homeAirports: ['ATL', 'JFK'], configured: true, month: '2027-03', used: 3, cap: 200 };

const check = (id: number, over: Partial<FareCheck> = {}): FareCheck => ({
  id, searchKey: '2027-04-05|2027-04-12|2|ATL,JFK|HND,NRT', outboundDate: '2027-04-05', returnDate: '2027-04-12', adults: 2,
  departureIds: 'ATL,JFK', arrivalIds: 'HND,NRT', checkedOn: '2027-03-10', status: 'ok', failure: null, price: 450,
  airlines: 'ZQFW1 Air, ZQFW1 Wings', stops: 1, priceLevel: 'low', typicalLow: 500, typicalHigh: 900, ...over,
});
const DETAIL: FareWatchDetailResponse = {
  watch: { tripId: 7, destinations: ['HND', 'NRT'], nights: 7, targetPrice: 500 },
  current: { price: 450, ageDays: 2, deal: true, lastFailed: false },
  checks: [
    check(30, { checkedOn: '2027-03-10', price: 450 }),
    check(29, { checkedOn: '2027-03-09', status: 'empty', price: null, airlines: null, stops: null, priceLevel: null, typicalLow: null, typicalHigh: null }),
    check(28, { checkedOn: '2027-03-08', status: 'failed', failure: 'http', price: null, airlines: null, stops: null, priceLevel: null, typicalLow: null, typicalHigh: null }),
    check(27, { checkedOn: '2027-03-07', price: 600, stops: 0, priceLevel: null }),
  ],
  deals: [
    { id: 5, kind: 'target', searchKey: '2027-04-05|2027-04-12|2|ATL,JFK|HND,NRT', price: 450, openedOn: '2027-03-10' },
    { id: 4, kind: 'price_level', searchKey: '2027-04-05|2027-04-12|2|ATL,JFK|HND,NRT', price: 450, openedOn: '2027-03-10' },
  ],
};
const dialog = (props: Partial<Parameters<typeof FareWatchDialog>[0]> = {}) => renderToStaticMarkup(createElement(FareWatchDialog, {
  tripId: 7, name: 'Japan', watched: true, configured: true, homeAirports: ['ATL', 'JFK'], initialDetail: DETAIL, ...props,
}));
/** The item page's fare block of a watchable item: `watched` with a summary, `start` (Watch fares) without one. */
const summary = (s: Parameters<typeof FareWatchSummary>[0]['summary'], name = 'Japan') =>
  renderToStaticMarkup(createElement(FareWatchSummary, { tripId: 7, name, state: s === null ? 'start' : 'watched', summary: s, settings: SETTINGS }));
/** Every value of an `aria-label` or `title` attribute in `html`. */
const labels = (html: string) => [...html.matchAll(/(?:aria-label|title)="([^"]*)"/g)].map((m) => m[1]);
const buttons = (html: string) => [...html.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((m) => text(m[1]));

describe('fare watching UI (FW1-UI1 to FW1-UI6)', () => {
  it('FW1-UI1: every field in components/Fare*.tsx carries text-base sm:text-sm, with exact totals, and the scan catches a bad field', () => {
    expect(FARE_COMPONENTS.sort()).toEqual(['components/FareDealsCard.tsx', 'components/FareHomeAirports.tsx', 'components/FareWatchDialog.tsx', 'components/FareWatchSummary.tsx']);
    const scans = Object.fromEntries(FARE_COMPONENTS.map((f) => [f, fieldScan(f, read(f))]));
    expect(Object.values(scans).flatMap((s) => s.problems)).toEqual([]);
    expect(scans['components/FareWatchDialog.tsx'].fields.map((f) => f.attrs['data-fare-field'])).toEqual(['"destinations"', '"nights"', '"target"']);
    expect(scans['components/FareHomeAirports.tsx'].fields.map((f) => f.attrs['data-fare-field'])).toEqual(['"home"']);
    expect(scans['components/FareWatchSummary.tsx'].fields).toHaveLength(0);
    expect(scans['components/FareDealsCard.tsx'].fields).toHaveLength(0);
    // The scan is not vacuous.
    expect(fieldScan('x.tsx', 'const a = <input className="text-sm" />;').problems).toEqual(['x.tsx:1 <input>']);
    expect(fieldScan('x.tsx', 'const a = <select className="sm:text-sm" />;').problems).toEqual(['x.tsx:1 <select>']);
  });

  it('FW1-UI1b: every added control is a 44 px target below sm, and Saving… is the in-flight label', () => {
    for (const f of ['components/FareWatchDialog.tsx', 'components/FareHomeAirports.tsx']) {
      const src = read(f);
      expect(src).toContain('Saving…');
      for (const m of src.matchAll(/<(button|input)\b[^>]*className=(?:"([^"]*)"|\{`([^`]*)`\})/g)) {
        const cls = (m[2] ?? m[3]).replace('${BUTTON}', 'min-h-11 sm:min-h-0');
        expect(cls).toMatch(/min-h-11|size-11/);
      }
    }
  });

  it('FW1-UI2: a watched row shows the fare, its age and the word Deal', () => {
    const html = summary({ price: 450, ageDays: 2, deal: true, lastFailed: false });
    expect(text(html)).toContain('$450');
    expect(text(html)).toContain('2 days ago');
    expect(html).toMatch(/data-fare-deal=""[^>]*>Deal</);
    expect(text(html)).not.toContain('No fare yet');
    // The expected text is built with the shared formatter, so no money-looking figure is written into this file (AGENTS.md).
    expect(text(summary({ price: 1234, ageDays: 0, deal: false, lastFailed: false }))).toContain(`${formatFarePrice(1234)} today`);
    expect(fareAgeText(1)).toBe('1 day ago');
    expect(fareAgeText(0)).toBe('today');
    // The opener and the dialog's icon-only Close. No submit: a watched item's form waits for its watch (G3 A3g),
    // so the server-rendered dialog carries no blank "Watch fares" button that could replace the watch.
    expect(buttons(html)).toEqual(['Fares', '']);
  });

  it('FW1-UI2b: no fare yet is a sentence, never a zero, and a failed newest attempt says so', () => {
    const none = summary({ price: null, ageDays: null, deal: false, lastFailed: false });
    expect(text(none)).toContain('No fare yet');
    expect(none).not.toMatch(/\$0|data-fare-price/);
    expect(none).not.toContain('Deal<');
    const failed = summary({ price: null, ageDays: null, deal: false, lastFailed: true });
    expect(text(failed)).toContain('No fare yet');
    expect(text(failed)).toContain('Last check failed');
    // An unwatched item: no fare words at all, only the button to start watching.
    const unwatched = summary(null);
    expect(text(unwatched.slice(0, unwatched.indexOf('<dialog')))).not.toMatch(/No fare yet|Deal|\$/);
    expect(buttons(unwatched)[0]).toBe('Watch fares');
  });

  it('FW1-UI2c: no place, airport code or price is ever in an aria-label or a title', () => {
    for (const html of [
      summary({ price: 450, ageDays: 2, deal: true, lastFailed: true }, 'Kyoto, Japan'),
      dialog({ name: 'Kyoto, Japan' }),
      renderToStaticMarkup(createElement(FareHomeAirports, { settings: SETTINGS })),
    ]) {
      for (const l of labels(html)) expect(l).not.toMatch(/Kyoto|Japan|ATL|JFK|HND|NRT|\$|\d/);
    }
  });

  it('FW1-UI2d (re-pointed by TV1c Q13): a plan row renders no fare node at all, and the item block draws the fare line only for a watched item', () => {
    // TV1c: a plan-keyed fare control cannot exist, so PlacePlans and PlacePlanRow take no fare prop and draw no fare node,
    // whatever the plan. (FW1 asserted here that only upcoming plan rows got the line; that line now lives on the item.)
    const members: PlaceMember[] = [{ id: 4, displayName: 'ZQFW1 Alice', pinColor: 'blue', counts: { countries: 0, states: 0, parks: 0 } }];
    const plans: PlacePlan[] = [
      { id: 1, kind: 'country', code: 'FR', date: '2027-03-02', memberIds: [4] },
      { id: 7, kind: 'country', code: 'JP', date: '2027-04-05', memberIds: [4] },
      { id: 8, kind: 'country', code: 'DE', date: '2027-05', memberIds: [4] },
    ];
    const base = { today: '2027-03-12', plans, members, who: null };
    const plain = renderToStaticMarkup(createElement(PlacePlans, base));
    expect(plain).not.toContain('data-fare');
    for (const f of ['components/PlacePlans.tsx', 'components/PlacePlanRow.tsx']) {
      expect(strip(read(f))).not.toMatch(/FareWatchSummary|FareWatchDialog|fares?\b/);
    }
    // The item block: a watched item gets its line (with the fare and the Deal mark), an unwatched one only Watch fares.
    const watched = summary({ price: 450, ageDays: 2, deal: true, lastFailed: false });
    expect([...watched.matchAll(/data-fare-summary="(\d+)"/g)].map((m) => m[1])).toEqual(['7']);
    expect(text(watched)).toContain(formatFarePrice(450));
    expect(text(watched)).toContain('Deal');
    expect(watched).toContain('data-item-fare=""');
    const unwatched = summary(null);
    expect(unwatched).not.toContain('data-item-fare');
    expect(buttons(unwatched)).toContain('Watch fares');
  });

  it('FW1-UI3: the dialog lists the history newest first with its fields, empty and failed rows as fixed words, and the deals as phrases', () => {
    const html = dialog();
    const rows = [...html.matchAll(/data-fare-check="(\d+)" data-fare-status="(\w+)"/g)].map((m) => `${m[1]} ${m[2]}`);
    expect(rows).toEqual(['30 ok', '29 empty', '28 failed', '27 ok']);
    const row = (id: number) => { const s = html.indexOf(`data-fare-check="${id}"`); return text(html.slice(s, html.indexOf('</li>', s))); };
    expect(row(30)).toContain('5 Apr 2027 to 12 Apr 2027');
    expect(row(30)).toContain('$450');
    expect(row(30)).toContain('ZQFW1 Air, ZQFW1 Wings');
    expect(row(30)).toContain('1 stop');
    expect(row(30)).toContain('Price level low');
    expect(row(30)).toContain('Typical $500 to $900');
    expect(row(29)).toContain('No fares found');
    expect(row(28)).toContain('Check failed');
    expect(row(28)).not.toMatch(/http|timeout|network|api_error|bad_body/);
    expect(row(27)).toContain('Nonstop');
    expect(row(27)).not.toContain('Price level');
    const deals = html.slice(html.indexOf('data-fare-deals'), html.indexOf('data-fare-history'));
    expect(text(deals)).toContain('$450, below your target price');
    expect(text(deals)).toContain('$450, rated low for these dates');
  });

  it('FW1-UI3b: each check links out to Google Flights in a new tab with noopener, and a typed name is escaped', () => {
    const html = dialog({ name: '<b>x</b>, Japan' });
    const links = [...html.matchAll(/<a data-fare-link="" href="([^"]+)" target="_blank" rel="noopener noreferrer"[^>]*>Open in Google Flights<\/a>/g)];
    expect(links).toHaveLength(4);
    expect(links[0][1]).toBe('https://www.google.com/travel/flights?q=Flights%20from%20ATL%20or%20JFK%20to%20HND%20or%20NRT%20on%202027-04-05%20through%202027-04-12');
    expect(html).not.toContain('<b>x</b>');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;, Japan');
    for (const [, href] of links) expect(href).not.toMatch(/api_key|Japan/);
    // The dialog is named by its visible heading, not by a label holding the place.
    expect(html).toMatch(/<dialog aria-labelledby="[^"]+"/);
  });

  it('FW1-UI3c (G3 A3f): only the price is monospace; the fixed words of an empty or failed check are in the body font', () => {
    const html = dialog();
    const mono = [...html.matchAll(/<span class="[^"]*\bfont-mono\b[^"]*">([^<]*)<\/span>/g)].map((m) => m[1]);
    expect(mono).toEqual(['$450', '$600']);
    for (const word of ['No fares found', 'Check failed']) {
      expect(html).toMatch(new RegExp(`<span class="[^"]*">${word}</span>`));
      expect(html).not.toMatch(new RegExp(`<span class="[^"]*font-mono[^"]*">${word}</span>`));
    }
  });

  it('FW1-UI3d (G3 A3f): the dialog Save is the page\'s outlined Add style, never a filled button', () => {
    for (const html of [dialog(), dialog({ watched: false, initialDetail: null })]) {
      const save = html.match(/<button type="submit" data-fare-save=""[^>]*class="([^"]*)"/);
      expect(save).not.toBeNull();
      const cls = save![1].split(/\s+/);
      for (const c of ['border', 'border-slate-200', 'text-slate-500', 'hover:border-slate-300', 'hover:text-slate-700', 'rounded-lg']) expect(cls).toContain(c);
      expect(cls.some((c) => /^bg-/.test(c) || c === 'text-white')).toBe(false);
    }
  });

  it('FW1-UI4c (G3 A3g): a watched plan shows no form until its watch is read, a failed read is one fixed sentence, and Turn off survives a missing key', () => {
    // Watched, the read not answered (in flight, or failed): no field and no submit, so nothing can replace the watch.
    const waiting = dialog({ initialDetail: null });
    expect(waiting).not.toMatch(/type="submit"|data-fare-field|data-fare-save/);
    expect(text(waiting)).not.toContain('Watch fares Watch fares');
    // The failure sentence is a constant, and the read's catch never shows the server's text.
    expect(FARE_DETAIL_FAILED).toBe('This fare watch could not be loaded. Close it and try again.');
    const src = strip(read('components/FareWatchDialog.tsx'));
    const openFn = src.slice(src.indexOf('async function open()'), src.indexOf('async function send('));
    expect(openFn).toMatch(/catch \{\s*setDetailFailed\(true\);\s*\}/);
    expect(openFn).not.toMatch(/setError\((?!null)|\.message/);
    expect(src).toMatch(/\{detailFailed \? <p data-fare-detail-failed="" [^>]*>\{FARE_DETAIL_FAILED\}<\/p> : null\}/);
    // An answered read gives the form, filled with the stored watch.
    expect(dialog()).toMatch(/<input data-fare-field="destinations"[^>]*value="HND, NRT"/);
    // Key unset: the sentence, no search form, but an existing watch can still be turned off.
    for (const html of [dialog({ configured: false }), dialog({ configured: false, initialDetail: null }), dialog({ homeAirports: [], initialDetail: null })]) {
      expect(html).not.toMatch(/type="submit"|data-fare-field/);
      expect(buttons(html)).toContain('Turn off');
      expect(html).toMatch(/data-fare-off=""/);
    }
    // Nothing to turn off on an unwatched item.
    expect(dialog({ configured: false, watched: false, initialDetail: null })).not.toContain('data-fare-off');
  });

  it('FW1-UI4: not set up, no home airports and the cap reached each say their one sentence', () => {
    const notSetUp = dialog({ configured: false });
    expect(text(notSetUp)).toContain('Fare watching is not set up on the server.');
    expect(notSetUp).not.toMatch(/type="submit"|data-fare-field/);
    const home = renderToStaticMarkup(createElement(FareHomeAirports, { settings: { ...SETTINGS, configured: false } }));
    expect(text(home)).toContain('Fare watching is not set up on the server.');
    expect(home).not.toMatch(/<button|<input/);
    const noHome = dialog({ homeAirports: [], initialDetail: null, watched: false });
    expect(text(noHome)).toContain('Set your home airports first.');
    expect(noHome).not.toMatch(/type="submit"|data-fare-field/);
    const capped = renderToStaticMarkup(createElement(FareHomeAirports, { settings: { ...SETTINGS, used: 200 } }));
    expect(text(capped)).toContain('Search limit for this month reached.');
    expect(text(renderToStaticMarkup(createElement(FareHomeAirports, { settings: { ...SETTINGS, cap: 0, used: 0 } })))).toContain('Search limit for this month reached.');
    expect(text(renderToStaticMarkup(createElement(FareHomeAirports, { settings: SETTINGS })))).not.toContain('Search limit');
    // Every home airport also a destination: the overlap sentence.
    expect(text(dialog({ homeAirports: ['HND'] }))).toContain('Home and destination airports overlap.');
    expect(text(dialog())).not.toContain('overlap');
  });

  it('FW1-UI4b: the configured forms show their fields and their submit buttons', () => {
    const html = dialog();
    expect([...html.matchAll(/data-fare-field="(\w+)"/g)].map((m) => m[1])).toEqual(['destinations', 'nights', 'target']);
    expect(html).toMatch(/<input data-fare-field="destinations"[^>]*value="HND, NRT"/);
    expect(html).toMatch(/data-fare-off=""/);
    const unwatched = dialog({ watched: false, initialDetail: null });
    expect(unwatched).toMatch(/value="7"/);
    expect(unwatched).not.toContain('data-fare-off');
    const home = renderToStaticMarkup(createElement(FareHomeAirports, { settings: SETTINGS }));
    expect(home).toMatch(/<input data-fare-field="home"[^>]*value="ATL, JFK"/);
    expect(text(home)).toContain('Searches this month: 3 of 200.');
  });

  it('FW1-UI5: the deals card is silent when empty and otherwise names the first deal, the others and the link', () => {
    expect(renderToStaticMarkup(createElement(FareDealsCard, { deals: [] }))).toBe('');
    const deals: FareAlertDeal[] = [
      { id: 9, tripId: 7, placeLabel: 'Kyoto, Japan', kind: 'target', price: 450, daysSince: 0 },
      { id: 8, tripId: 3, placeLabel: 'France', kind: 'new_low', price: 1200, daysSince: 2 },
    ];
    const html = renderToStaticMarkup(createElement(FareDealsCard, { deals }));
    expect(text(html)).toContain('Kyoto, Japan: $450, below your target price');
    expect(text(html)).toContain('And 1 more.');
    // TV1c (Q9): the card links to the item page of the deal it names, the newest one.
    expect(html).toMatch(/<a [^>]*href="\/travel\/7"[^>]*>Open<\/a>/);
    expect(text(renderToStaticMarkup(createElement(FareDealsCard, { deals: deals.slice(0, 1) })))).not.toContain('more');
    const src = read('components/FareDealsCard.tsx');
    for (const banned of ['api_key', 'process.env', 'innerHTML', 'fetch']) expect(src).not.toContain(banned);
  });

  it('FW1-UI6: the carried rules hold in every fare component and both pages', () => {
    for (const f of FARE_COMPONENTS) {
      const code = strip(read(f));
      expect(code).not.toMatch(/\.reduce\(|window\.confirm|(^|[^.\w])confirm\(|dangerouslySetInnerHTML|new Date\(|Date\.now/);
      // A list's length is never drawn as a figure.
      expect(code).not.toMatch(/\{[^{}]*\.length\s*\}/);
      expect(code).not.toMatch(/from '@\/lib\/fares\/serpApi'|from '@\/lib\/fareWatch'|serpApi'|fareWatch'/);
    }
    // TV1b: /places became /travel; TV1c: the item page carries the fare block.
    for (const page of ['app/travel/page.tsx', 'app/travel/[id]/page.tsx', 'app/dashboard/page.tsx']) {
      const src = read(page);
      expect(src.trimStart().startsWith("'use client'")).toBe(false);
      expect(src).not.toMatch(/^['"]use client['"]/m);
    }
    expect(strip(read('app/travel/page.tsx'))).not.toMatch(/Date\.now|new Date\(/);
    expect(strip(read('app/travel/[id]/page.tsx'))).not.toMatch(/Date\.now|new Date\(/);
    const dash = read('app/dashboard/page.tsx');
    expect(dash).toContain("import FareDealsCard from '@/components/FareDealsCard';");
    expect(dash).toContain("import { loadFareDealAlerts } from '@/lib/fareWatchStore';");
    expect(dash).toMatch(/<AlertBell count=\{[^}]*\+ \(fareDeals\.length > 0 \? 1 : 0\)\}>/);
    expect(dash).toContain('<FareDealsCard deals={fareDeals} />');
    // The fare files of the dashboard page's added lines read no clock either.
    const added = dash.slice(dash.indexOf('const fareDealsPromise'), dash.indexOf('const fareDealsPromise') + 200);
    expect(added).not.toMatch(/Date\.now|new Date\(/);
    // G3 A3d: a failed fare read on the dashboard hides the card AND logs one fixed line with the error's class only.
    expect(dash).not.toContain('loadFareDealAlerts().catch(() => [])');
    expect(dash).toContain("import { createLogger } from '@/lib/logger';");
    expect(dash).toMatch(/loadFareDealAlerts\(\)\.catch\(\(failure: unknown\) => \{\s*createLogger\('dashboard'\)\.error\('fare deals load failed', \{ error: failure instanceof Error \? failure\.name : typeof failure \}\);\s*return \[\];\s*\}\)/);
    // The page loads the fare settings through the store and hands them to the home-airports control. (TV1b: the
    // per-plan summaries no longer go to a Planned section, which is gone; an upcoming item's page reads its own.)
    const travel = read('app/travel/page.tsx');
    expect(travel).toContain("import { loadFareSettings } from '@/lib/fareWatchStore';");
    expect(travel).toContain('<FareHomeAirports settings={fares} />');
    // TV1c: the item page reads its summary and the fare settings (key set? home airports?) through the store.
    expect(read('app/travel/[id]/page.tsx')).toContain("import { loadFareSettings, loadTripFareSummary } from '@/lib/fareWatchStore';");
  });
});
