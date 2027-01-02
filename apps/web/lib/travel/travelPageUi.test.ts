// TV1b — the Travel pages by their source and by static render (plan/tasks/TV1-travel-unify/SPEC-TV1b.md, TB-S1 to TB-S10),
// in the style of `tripsUi.test.ts`: no browser and no jsdom. What the pages serve over real HTTP is the gift surface script's
// H2, H26 and H28; the item pages rendered against a database are `app/api/v1/travel/travelPage.test.ts`.
//
// EVERYTHING IS FABRICATED: members `ZQTV Ann`, `ZQTV Bob`, `ZQTV Cy`, items named `ZQTV ...`, small figures, made-up ids,
// and no dollar sign before a digit anywhere in this file.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import type { TripDetail, TripSummary } from '@b8/contracts/trips';
import { formatFarePrice, type FareSummary } from '@b8/contracts/fares';

const nav = vi.hoisted(() => ({ pathname: '/travel' }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }), usePathname: () => nav.pathname }));

import Sidebar from '@/components/Sidebar';
import TravelTabs from '@/components/TravelTabs';
import TripItemsList from '@/components/TripItemsList';
import TripItemAnswer from '@/components/TripItemAnswer';
import TripItemForm from '@/components/TripItemForm';
import TripItemHeader from '@/components/TripItemHeader';
import TripFareLine from '@/components/TripFareLine';
import FareDealsCard from '@/components/FareDealsCard';
import { PlacesMapSwitch } from '@/components/PlacesTabs';
import PlacesMembers from '@/components/PlacesMembers';
import { groupForTab } from './travelPage';

const WEB = fileURLToPath(new URL('../../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
const count = (s: string, needle: string) => s.split(needle).length - 1;

const PAGES = ['app/travel/page.tsx', 'app/travel/[id]/page.tsx'];
/** Every component TV1b added, and every pre-existing one it edited that draws on the Travel pages. */
const NEW_COMPONENTS = [
  'components/TripItemsList.tsx', 'components/TripItemAnswer.tsx', 'components/TripItemForm.tsx', 'components/TripItemAddControl.tsx',
  'components/TripItemHeader.tsx', 'components/TripFareLine.tsx',
  // TR1w: the inline editors of the item page, and the period controls and pickers shared with the Add form.
  'components/TripPeriodFields.tsx', 'components/TripPlaceAdder.tsx', 'components/TripFieldStatus.tsx',
  'components/TripNameEdit.tsx', 'components/TripNoteEdit.tsx', 'components/TripDatesEdit.tsx',
  'components/TripPlacesEdit.tsx', 'components/TripMembersEdit.tsx', 'components/TripBudgetEdit.tsx',
];
const CHANGED_COMPONENTS = [
  'components/PlacesMap.tsx', 'components/PlacesMembers.tsx', 'components/PlacesTabs.tsx', 'components/TripRollup.tsx',
  'components/TripsTabs.tsx', 'components/TripsList.tsx',
];
const UI_FILES = [...NEW_COMPONENTS, ...CHANGED_COMPONENTS, ...PAGES];

const parse = (file: string, text: string) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}

/** Every `<input>`, `<select>` and `<textarea>`, and the ones whose classes lack `text-base sm:text-sm` (a `FIELD` constant resolved). */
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

/** A fixed width wider than a phone's content box, with no `sm:` (or larger) prefix. */
function wideProblems(file: string, text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/(^|[\s"'`])((?:min-)?w-\[(\d+)px\])/g)) if (Number(m[3]) > 360) out.push(`${file}: ${m[2]}`);
  return out;
}

/** The NAV entries of a Sidebar source, and what is wrong with the Travel entry (TB-S1, A0a). */
function navOf(text: string): { href: string; label: string }[] {
  const sf = parse('Sidebar.tsx', text);
  let out: { href: string; label: string }[] = [];
  walk(sf, (n) => {
    if (ts.isVariableDeclaration(n) && n.name.getText(sf) === 'NAV' && n.initializer && ts.isArrayLiteralExpression(n.initializer)) {
      out = n.initializer.elements.filter(ts.isObjectLiteralExpression).map((o) => {
        const prop = (name: string) => {
          const p = o.properties.find((x) => ts.isPropertyAssignment(x) && x.name.getText(sf) === name) as ts.PropertyAssignment | undefined;
          return p && ts.isStringLiteral(p.initializer) ? p.initializer.text : '';
        };
        return { href: prop('href'), label: prop('label') };
      });
    }
  });
  return out;
}
function travelNavProblems(text: string): string[] {
  const list = navOf(text);
  const out: string[] = [];
  const travel = list.filter((e) => e.href === '/travel');
  if (travel.length !== 1) out.push(`${travel.length} /travel entries`);
  else {
    if (travel[0].label !== 'Travel') out.push('wrong label');
    if (list[list.length - 1]?.href !== '/travel') out.push('not last');
    if (list[list.length - 2]?.href !== '/gifts') out.push('not after /gifts');
  }
  if (list.some((e) => e.href === '/trips')) out.push('a /trips entry');
  if (list.some((e) => e.href === '/places')) out.push('a /places entry');
  if (list.some((e) => e.label === 'Nights & Miles')) out.push('a Nights & Miles entry');
  return out;
}

const MEMBERS = [
  { id: 1, displayName: 'ZQTV Ann', pinColor: 'blue' as const },
  { id: 2, displayName: 'ZQTV Bob', pinColor: 'orange' as const },
  { id: 3, displayName: 'ZQTV Cy', pinColor: 'green' as const },
];
const SUMMARY = (id: number, over: Partial<TripSummary> = {}): TripSummary => ({
  id, name: `ZQTV Item ${id}`, note: null, precision: 'year', start: '2019', end: '2019',
  periodStart: '2019-01-01', periodEnd: '2019-12-31', periodLabel: '2019', spansTwoYears: false, tab: 'past',
  went: false, needsConfirm: false, places: [], cities: [], memberIds: [],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion: null, coverFocus: null, mode: null, departureAirport: null, lineCount: 0,
  ...over,
});
const UNDATED = (id: number, over: Partial<TripSummary> = {}) => SUMMARY(id, {
  precision: null, start: null, end: null, periodStart: null, periodEnd: null, periodLabel: 'Date unknown', spansTwoYears: null, ...over,
});
const DETAIL: TripDetail = {
  id: 7, name: 'ZQTV Coast', note: null, precision: 'month', start: '2099-04', end: '2099-04',
  periodStart: '2099-04-01', periodEnd: '2099-04-30', periodLabel: 'April 2099', spansTwoYears: false, tab: 'upcoming',
  went: false, needsConfirm: false, places: [{ kind: 'country', code: 'JP' }, { kind: 'country', code: 'JP', name: 'Kyoto' }], cities: [], memberIds: [1, 2],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: null, budgetDifference: null, coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
  lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
};
const list = (items: TripSummary[], tab: 'upcoming' | 'past' = 'past') =>
  renderToStaticMarkup(createElement(TripItemsList, { groups: groupForTab(tab, items), tab, members: MEMBERS }));
const rowOf = (html: string, id: number) => {
  const at = html.indexOf(`data-trip-id="${id}"`);
  return at < 0 ? '' : html.slice(at, html.indexOf('</li>', at));
};

// ─── TB-S1 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-S1: the sidebar (Q12, A0a)', () => {
  it('has exactly one Travel entry, last, after /gifts, and no Trips, Places or Nights & Miles entry', () => {
    expect(travelNavProblems(read('components/Sidebar.tsx'))).toEqual([]);
  });
  it('reports a NAV with /trips, a Nights & Miles label or Travel in the old slot (the checker bites)', () => {
    const e = (href: string, label: string) => `{ href: '${href}', label: '${label}' },`;
    const n = (entries: string) => `const NAV = [${entries}];`;
    expect(travelNavProblems(n(e('/properties', 'Properties') + e('/gifts', 'Gifts') + e('/travel', 'Travel')))).toEqual([]);
    expect(travelNavProblems(n(e('/gifts', 'Gifts') + e('/travel', 'Travel') + e('/trips', 'Trips')))).toContain('a /trips entry');
    expect(travelNavProblems(n(e('/gifts', 'Gifts') + e('/travel', 'Nights & Miles')))).toEqual(['wrong label', 'a Nights & Miles entry']);
    expect(travelNavProblems(n(e('/properties', 'Properties') + e('/travel', 'Travel') + e('/gifts', 'Gifts')))).toEqual(['not last', 'not after /gifts']);
    expect(travelNavProblems(n(e('/gifts', 'Gifts') + e('/places', 'Places') + e('/travel', 'Travel')))).toEqual(['not after /gifts', 'a /places entry']);
  });
  it.each(['/travel', '/travel/miles', '/travel/12'])('highlights the Travel row on %s', (pathname) => {
    nav.pathname = pathname;
    const html = renderToStaticMarkup(createElement(Sidebar));
    const links = [...html.matchAll(/<a [^>]*href="\/travel"[^>]*>/g)].map((m) => m[0]);
    expect(links.length).toBeGreaterThan(0);
    expect(links.every((a) => a.includes('aria-current="page"'))).toBe(true);
  });
});

// ─── TB-S2 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-S2: Nights & Miles as a child page (Q13, D14)', () => {
  const html = renderToStaticMarkup(createElement(TravelTabs, { tab: 'balances' }));
  const tabs = [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]);
  it('labels the four tabs Balances, Bookings, Certificates, Inbox', () => {
    expect(tabs.map((t) => t[1])).toEqual(['Balances', 'Bookings', 'Certificates', 'Inbox']);
    expect(tabs.map((t) => t[1])).not.toContain('Trips');
  });
  it('links each tab under /travel/miles, Bookings at ?tab=trips', () => {
    expect(tabs[1][0]).toBe('/travel/miles?tab=trips');
    expect(tabs.every((t) => t[0].startsWith('/travel/miles?tab='))).toBe(true);
  });
  it('puts a back link to /travel above the board that draws the title', () => {
    const page = read('app/travel/miles/page.tsx');
    const back = page.indexOf('<Link href="/travel"');
    expect(back).toBeGreaterThan(0);
    expect(page.indexOf('<TravelBoard')).toBeGreaterThan(back);
    expect(page.slice(back, page.indexOf('</Link>', back))).toContain('‹ Travel');
    expect(read('components/TravelBoard.tsx')).toContain('Nights &amp; Miles</h1>');
  });
  it('keeps the loyalty page\'s loaders, board and tab hand-over exactly', () => {
    const page = read('app/travel/miles/page.tsx');
    expect(page).toContain('loadOverview(), loadBookings(), loadFlights(), loadRedemptions(), loadStayCharges(), loadTransfers(),');
    expect(page).toContain('tab={params.tab} />');
  });
});

// ─── TB-S3 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-S3: the rows (Q3)', () => {
  it('draws Budget, Actual and the headline for a budgeted item with lines and a charge', () => {
    const row = rowOf(list([SUMMARY(1, { budget: '50.00', budgetDifference: '20.00', lineCount: 2, estimate: '40.00', chargeCount: 1, actual: '30.00', difference: '10.00' })]), 1);
    expect(row).toContain('data-figure="budget"');
    expect(row).toContain('data-figure="headline"');
    expect(textOf(row)).toContain('Left of budget');
  });
  it('draws Estimate, Actual and Difference for an item with only an estimate', () => {
    const t = textOf(rowOf(list([SUMMARY(2, { lineCount: 1, estimate: '40.00', difference: '40.00' })]), 2));
    expect(t).toContain('Estimate');
    expect(t).toContain('Difference');
  });
  it('draws no money block, no dash, no dollar and no "No planned items yet." for an item with none', () => {
    const row = rowOf(list([SUMMARY(3, { places: [{ kind: 'country', code: 'JP' }], memberIds: [1] })]), 3);
    expect(row).not.toContain('<dl');
    expect(row).not.toContain('—');
    expect(row).not.toContain('$');
    expect(row).not.toContain('No planned items yet.');
  });
  it('labels an undated item Date unknown, never a broken date', () => {
    const row = rowOf(list([UNDATED(4)]), 4);
    expect(textOf(row)).toContain('Date unknown');
    expect(row).not.toMatch(/null|undefined|NaN|0000/);
  });
  it('wraps a long name and a twelve-place list inside the card', () => {
    const codes = ['JP', 'FR', 'IT', 'ES', 'PT', 'DE', 'AT', 'CH', 'NL', 'BE', 'DK', 'NO'];
    const row = rowOf(list([SUMMARY(5, { name: `ZQTV ${'Long'.repeat(30)}`, places: codes.map((code) => ({ kind: 'country' as const, code })), memberIds: [1, 2, 3] })]), 5);
    expect(row).toMatch(/data-item-link="5" class="[^"]*min-w-0[^"]*break-words/);
    expect(row).toMatch(/data-item-places="" class="[^"]*min-w-0[^"]*break-words/);
    expect(textOf(row)).toContain('🇯🇵 Japan, 🇫🇷 France, 🇮🇹 Italy');
    expect(count(row, 'data-item-member=')).toBe(3);
  });
  it('links every row\'s name to /travel/<id>, and names a typed place "Kyoto, Japan"', () => {
    const html = list([SUMMARY(6), SUMMARY(7, { places: [{ kind: 'country', code: 'JP', name: 'Kyoto' }] }), UNDATED(8)]);
    expect([...html.matchAll(/data-item-link="(\d+)"/g)].map((m) => m[1])).toEqual(['7', '6', '8']);
    for (const id of [6, 7, 8]) expect(html).toContain(`href="/travel/${id}"`);
    expect(textOf(rowOf(html, 7))).toContain('Kyoto, Japan');
  });
  it('draws the Date unknown heading once, after every dated row, and never on Upcoming', () => {
    const html = list([UNDATED(1), SUMMARY(2), UNDATED(3)]);
    expect(count(html, 'id="undated-heading"')).toBe(1);
    expect(html.indexOf('id="undated-heading"')).toBeGreaterThan(html.indexOf('data-trip-id="2"'));
    const up = list([SUMMARY(4, { tab: 'upcoming', periodStart: '2099-01-01', periodEnd: '2099-12-31', periodLabel: '2099', start: '2099', end: '2099' })], 'upcoming');
    expect(up).not.toContain('Date unknown');
  });
});

// ─── TB-S4 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-S4: the pending row (Q10)', () => {
  const pending = SUMMARY(9, { tab: 'upcoming', needsConfirm: true, periodStart: '2024-03-01', periodEnd: '2024-03-31', periodLabel: 'March 2024', precision: 'month', start: '2024-03', end: '2024-03' });
  it('flags a pending row "Did you go?" with Yes and Remove, each 44 px tall on a phone', () => {
    const row = rowOf(list([pending], 'upcoming'), 9);
    expect(textOf(row)).toContain('Did you go?');
    expect(row).toMatch(/data-answer-yes="" [^>]*class="min-h-11/);
    expect(row).toMatch(/data-answer-remove="" [^>]*class="min-h-11/);
  });
  it('draws neither control on a row that is not pending', () => {
    const row = rowOf(list([SUMMARY(10)]), 10);
    expect(row).not.toContain('data-answer');
    expect(row).not.toContain('Did you go?');
  });
  it('asks before removing: the first Remove only sets the confirmation, the DELETE lives in the confirmed branch', () => {
    const src = read('components/TripItemAnswer.tsx');
    expect(src).toContain('onClick={() => setConfirming(true)}');
    expect(src).toContain("onClick={() => void send('DELETE')}");
    const sf = parse('TripItemAnswer.tsx', src);
    let yes = '';
    let no = '';
    walk(sf, (n) => {
      if (ts.isConditionalExpression(n) && n.condition.getText(sf) === 'confirming') { yes = n.whenTrue.getText(sf); no = n.whenFalse.getText(sf); }
    });
    expect(yes).toContain("send('DELETE')");
    expect(no).not.toContain("send('DELETE')");
    expect(renderToStaticMarkup(createElement(TripItemAnswer, { id: 9 }))).not.toContain('data-confirm="remove-item"');
  });
  it('sends Yes as PATCH /api/v1/trips/<id> with the body YES_BODY and nothing else', () => {
    const src = strip(read('components/TripItemAnswer.tsx'));
    expect(src).toContain("await tripRequest('PATCH', `/api/v1/trips/${id}`, YES_BODY);");
    expect(src).toContain("await tripRequest('DELETE', `/api/v1/trips/${id}`);");
    expect(count(src, 'tripRequest(')).toBe(2);
    expect(src).not.toMatch(/needsConfirm/);
  });
  it('shows the answers on the item page head of a pending item', () => {
    const html = renderToStaticMarkup(createElement(TripItemHeader, { trip: { ...DETAIL, needsConfirm: true, periodEnd: '2024-03-31' }, members: MEMBERS, today: '2026-12-25' }));
    expect(textOf(html)).toContain('Did you go?');
    expect(html).toContain('data-answer-yes=""');
  });
});

// ─── TB-S5 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-S5: every typed-into field is 16 px on touch', () => {
  it('finds no field without text-base sm:text-sm in the new and changed files', () => {
    const scans = UI_FILES.map((f) => fieldScan(f, read(f)));
    expect(scans.flatMap((s) => s.problems)).toEqual([]);
    expect(scans.flatMap((s) => s.fields).length).toBeGreaterThanOrEqual(12);
  });
  it('fails on a field with only text-sm (the scan bites)', () => {
    expect(fieldScan('x.tsx', 'const a = <input className="text-sm border" />;').problems).toEqual(['x.tsx:1 <input>']);
    expect(fieldScan('x.tsx', "const FIELD = 'text-sm';\nconst a = <select className={FIELD} />;").problems).toEqual(['x.tsx:2 <select>']);
    expect(fieldScan('x.tsx', "const FIELD = 'w-full text-base sm:text-sm';\nconst a = <select className={FIELD} />;").problems).toEqual([]);
  });
});

// ─── TB-S6 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-S6: no sideways scroll at 390 px (static)', () => {
  it('has no unprefixed fixed width over 360 px', () => {
    expect(UI_FILES.flatMap((f) => wideProblems(f, read(f)))).toEqual([]);
    expect(wideProblems('x.tsx', '<div className="w-[420px]" />')).toEqual(['x.tsx: w-[420px]']);
    expect(wideProblems('x.tsx', '<div className="sm:w-[420px] w-full" />')).toEqual([]);
  });
  it('lets names, places and members wrap', () => {
    const rows = read('components/TripItemsList.tsx');
    expect(rows).toMatch(/data-item-link=\{t\.id\} className="min-w-0 break-words/);
    expect(rows).toMatch(/data-item-places="" className="min-w-0 break-words/);
    expect(rows).toMatch(/data-item-members="" className="flex min-w-0 flex-wrap/);
    const head = read('components/TripItemHeader.tsx');
    expect(head).toMatch(/<h1 className="[^"]*break-words/);
  });
  it('wraps the chip row', () => {
    const html = renderToStaticMarkup(createElement(PlacesMembers, { members: MEMBERS.map((m) => ({ ...m, counts: { countries: 0, states: 0, parks: 0, territories: 0, cities: 0 } })) }));
    expect(html).toMatch(/<ul aria-label="[^"]*" class="flex flex-wrap/);
  });
});

// ─── TB-S7 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-S7: the link inventory (Q15)', () => {
  it('points the transaction badge and the sheet picker at /travel/<id>', () => {
    expect(read('components/TransactionTable.tsx')).toContain('href={`/travel/${trip.id}`}');
    expect(read('components/TripPicker.tsx')).toContain('<a href={`/travel/${link.tripId}`}');
    // TV1d: the old Add control is gone (its line is removed); the item form is the one that opens a new item.
    expect(read('components/TripItemForm.tsx')).toContain('router.push(`/travel/${created.id}`);');
  });
  it('points the loyalty links at /travel/miles, never the Travel page', () => {
    expect(read('components/AccountEarnsInto.tsx')).toContain('<Link href="/travel/miles"');
    expect(read('components/LoyaltyFindingsCard.tsx')).toContain('href="/travel/miles"');
    expect(read('components/LoyaltyCertificatePopup.tsx')).toContain('href="/travel/miles?tab=certificates"');
  });
  it('points the fare deals card at the Travel item page of its deal (TV1c: /travel/<tripId>, was /travel)', () => {
    const html = renderToStaticMarkup(createElement(FareDealsCard, { deals: [{ id: 1, tripId: 2, placeLabel: 'Japan', kind: 'price_level', price: 9, daysSince: 0 }] }));
    expect(html).toMatch(/<a [^>]*href="\/travel\/2"[^>]*>Open<\/a>/);
    expect(strip(read('components/FareDealsCard.tsx'))).not.toMatch(/\/places/);
  });
  // TV1d: the old trip header is gone; its two lines are removed and the same back link and post-delete push are
  // asserted on the item head, which replaced it.
  it('sends the item header back and after a delete to /travel?tab=<tab>', () => {
    expect(existsSync(join(WEB, 'components/TripHeader.tsx'))).toBe(false);
    expect(renderToStaticMarkup(createElement(TripItemHeader, { trip: DETAIL, members: MEMBERS, today: '2026-12-25' }))).toContain('href="/travel?tab=upcoming"');
    expect(read('components/TripItemHeader.tsx')).toContain('router.push(`/travel?tab=${trip.tab}`);');
    const head = renderToStaticMarkup(createElement(TripItemHeader, { trip: { ...DETAIL, tab: 'past' as const, went: true }, members: MEMBERS, today: '2026-12-25' }));
    expect(head).toContain('href="/travel?tab=past"');
  });
  it('keeps who on the map switch and points it at /travel?map=…', () => {
    const html = renderToStaticMarkup(createElement(PlacesMapSwitch, { map: 'world', bucket: 'countries', who: 3, tab: 'past', year: 2031 }));
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    expect(hrefs).toEqual(['/travel?map=world&amp;tab=past&amp;year=2031&amp;who=3', '/travel?map=us&amp;tab=past&amp;year=2031&amp;who=3']);
  });
});

// ─── TB-S8 ───────────────────────────────────────────────────────────────────────────────────

describe('TB-S8: no old-model access from the pages', () => {
  it.each(PAGES)('%s imports no old store, no checklist, no plan component and no plan-keyed fare control', (f) => {
    const src = read(f);
    // TV1c: FareWatchSummary and FareWatchDialog are no longer plan-keyed (they take a trip id and request
    // /api/v1/trips/<id>/fare-watch), so the item page may draw them; that they are trip-keyed is asserted just below.
    expect(src).not.toMatch(/placesStore|placePlansStore|PlacesList|PlacesVisitCell|PlacePlan|TripPlaces/);
  });
  // TV1d: the old-model files themselves are gone (acceptance #8 checks the same list).
  it('the old-model store and components no longer exist (TV1d)', () => {
    for (const f of ['lib/placePlansStore.ts', 'components/PlacePlans.tsx', 'components/PlacePlanForm.tsx', 'components/PlacePlanRow.tsx',
      'components/PlacesList.tsx', 'components/PlacesVisitCell.tsx', 'components/TripPlaces.tsx', 'components/TripHeader.tsx',
      'components/TripAddControl.tsx', 'components/TripForm.tsx']) expect(existsSync(join(WEB, f)), f).toBe(false);
  });
  it('draws only a trip-keyed fare control: the fare components name no plan and no plan route (TV1c)', () => {
    for (const f of ['components/FareWatchSummary.tsx', 'components/FareWatchDialog.tsx', 'components/TripFareLine.tsx']) {
      const code = strip(read(f));
      expect(code).not.toMatch(/planId|places\/plans|PlacePlan/);
    }
    expect(read('components/FareWatchDialog.tsx')).toContain('const path = `/api/v1/trips/${tripId}/fare-watch`;');
  });
  it('reads the map from the travel derivation and the names from household_members', () => {
    expect(read('app/travel/page.tsx')).toContain('loadTravelPageMap()');
    expect(read('app/travel/[id]/page.tsx')).toContain('loadTravelMemberNames()');
    const store = read('lib/travelStore.ts');
    const added = store.slice(store.indexOf('export async function loadTravelPageMap'));
    expect(added).toContain('const map = await travelMapFrom(client);');
    expect(added).toContain('FROM household_members ORDER BY id');
  });
});

// ─── TB-S9 ───────────────────────────────────────────────────────────────────────────────────

/** The `isLoyaltyPageFile` predicate of a loyalty test file, evaluated from its own source. */
function loyaltyPredicate(file: string): (f: string) => boolean {
  const src = read(file);
  const m = src.match(/const isLoyaltyPageFile = \(f: string\) => ([^;]+);/);
  if (!m) throw new Error(`${file}: no isLoyaltyPageFile`);
  return new Function('f', `return ${m[1]};`) as (f: string) => boolean;
}

describe('TB-S9: the loyalty scans are narrowed to /travel/miles and still bite', () => {
  const files = ['lib/loyaltyCardUi.test.ts', 'lib/loyaltyEarnUi.test.ts', 'lib/loyaltyInboxUi.test.ts', 'lib/loyaltyReadUi.test.ts'];
  it.each(files)('%s selects app/travel/miles/ and not the Travel pages', (file) => {
    const is = loyaltyPredicate(file);
    expect(is('app/travel/miles/page.tsx')).toBe(true);
    expect(is('app/travel/[id]/page.tsx')).toBe(false);
    expect(is('app/travel/page.tsx')).toBe(false);
    expect(read(file)).toContain("filesUnder('app/travel/miles')");
    expect(read(file)).not.toContain("filesUnder('app/travel')");
  });
  it('the ledger scan of the loyalty pages flags transactions in miles and not in an item page', () => {
    // The fabricated pair of the card suite's own ledger case, run through the narrowed selection.
    const is = loyaltyPredicate('lib/loyaltyCardUi.test.ts');
    const fabricated = [
      { file: 'app/travel/[id]/page.tsx', text: 'const q = `SELECT 1 FROM transactions`;' },
      { file: 'app/travel/miles/page.tsx', text: 'const q = `SELECT 1 FROM transactions`;' },
    ];
    expect(fabricated.filter((x) => is(x.file) && /\btransactions\b/.test(x.text)).map((x) => x.file)).toEqual(['app/travel/miles/page.tsx']);
    expect(read('lib/loyaltyCardUi.test.ts')).toContain("'app/travel/miles/page.tsx: reads transactions'");
  });
  it('the loyalty source list of lib/loyalty.test.ts reads app/travel/miles only', () => {
    const src = read('lib/loyalty.test.ts');
    expect(src).toContain("...filesUnder('app/travel/miles'),");
    expect(src).toContain("f.startsWith('app/travel/miles/')");
    expect(src).not.toContain("filesUnder('app/travel'),");
  });
});

// ─── TB-S10 ──────────────────────────────────────────────────────────────────────────────────

describe('TB-S10: the read-only fare line (Q9)', () => {
  const summary: FareSummary = { price: 450, ageDays: 2, deal: true, lastFailed: false };
  it('has no button, form, field or request', () => {
    const src = strip(read('components/TripFareLine.tsx'));
    for (const banned of ['<button', '<form', '<input', 'fetch(', 'Request(', "'use client'"]) expect(src).not.toContain(banned);
  });
  it('shows the fare, its age and the Deal mark in the old words', () => {
    const t = textOf(renderToStaticMarkup(createElement(TripFareLine, { summary })));
    expect(t).toBe(`Fare ${formatFarePrice(450)} 2 days ago Deal`);
  });
  it('says No fare yet and Last check failed in the old words', () => {
    const t = textOf(renderToStaticMarkup(createElement(TripFareLine, { summary: { price: null, ageDays: null, deal: false, lastFailed: true } })));
    expect(t).toBe('Fare No fare yet Last check failed');
  });
  it('renders nothing at all with no summary', () => {
    expect(renderToStaticMarkup(createElement(TripFareLine, { summary: null }))).toBe('');
  });
  it('is drawn on the item page for an upcoming item only, and not at all on /travel', () => {
    const page = read('app/travel/[id]/page.tsx');
    expect(page).toMatch(/trip\.tab === 'upcoming'\s*\? loadTripFareSummary\(id\)/);
    expect(read('app/travel/page.tsx')).not.toContain('TripFareLine');
  });
});

// ─── The item form (Q10, Q11) ────────────────────────────────────────────────────────────────

describe('the travel item form', () => {
  const render = (trip: TripDetail | null) => renderToStaticMarkup(createElement(TripItemForm, { item: trip, members: MEMBERS, today: '2026-12-25', onDone: () => {} }));
  it('offers No date on a new and a dated item, never on a pending one', () => {
    expect(render(null)).toContain('data-item-field="no-date"');
    expect(render(DETAIL)).toContain('data-item-field="no-date"');
    expect(render({ ...DETAIL, needsConfirm: true, periodEnd: '2024-03-31' })).not.toContain('data-item-field="no-date"');
  });
  it('offers We already went on an item that has not ended, checked when went', () => {
    expect(render(DETAIL)).toContain('data-item-field="went"');
    expect(render({ ...DETAIL, went: true, tab: 'past' })).toMatch(/data-item-field="went"[^>]*checked=""/);
    expect(render({ ...DETAIL, periodEnd: '2020-01-31', start: '2020-01', end: '2020-01', tab: 'past' })).not.toContain('data-item-field="went"');
  });
  it('opens an undated item with no period fields preset and the Past sentence', () => {
    const html = render({ ...DETAIL, precision: null, start: null, end: null, periodStart: null, periodEnd: null, periodLabel: 'Date unknown', spansTwoYears: null, tab: 'past' });
    expect(html).toMatch(/data-item-field="no-date"[^>]*checked=""/);
    expect(html).toContain('data-no-date-note=""');
    expect(html).not.toContain('data-item-field="precision"');
  });
  it('lists the places and a toggle per member, and says an item with places and nobody is on no map', () => {
    const html = render({ ...DETAIL, memberIds: [] });
    expect(textOf(html)).toContain('Kyoto, Japan');
    expect(count(html, 'data-item-member-toggle=')).toBe(3);
    expect(html).toContain('data-no-member-note=""');
    expect(render(DETAIL)).not.toContain('data-no-member-note=""');
  });
  it('the head names the places and the members who went', () => {
    const html = renderToStaticMarkup(createElement(TripItemHeader, { trip: DETAIL, members: MEMBERS, today: '2026-12-25' }));
    expect(textOf(html)).toContain('Japan');
    expect(textOf(html)).toContain('Kyoto, Japan');
    expect(textOf(html)).toContain('ZQTV Ann');
    expect(textOf(html)).toContain('ZQTV Cy');
    // TR1w: every household member is a toggle chip; the members on the item are pressed, the others not.
    const chip = (id: number) => html.match(new RegExp(`<button [^>]*data-item-member-chip="${id}"[^>]*>`))?.[0] ?? '';
    expect(chip(1)).toContain('aria-pressed="true"');
    expect(chip(2)).toContain('aria-pressed="true"');
    expect(chip(3)).toContain('aria-pressed="false"');
  });
});
