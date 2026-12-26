// P8-42i15 — the balance history control, dialog and chart on /travel, by static render and source
// scan (T42i15-UI1 to UI4), in the style of `loyaltyBalancesUi.test.ts`. No browser and no jsdom: the
// row is rendered to a string, so what is checked here is what the server sends. The dialog's open,
// fetch, chart and phone width are proved live by the screenshot harness (acceptance #13).
//
// EVERYTHING IS FABRICATED: ZQ42I15 names, small whole balances, ids made up here.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import LoyaltyMembershipLine from '@/components/LoyaltyMembershipLine';
import type { BalanceRow } from '@/lib/loyaltyBalancesView';
import { HISTORY_CHART_HEIGHT } from '@/components/charts/LoyaltyHistoryChart';

// The row's client components ask for a router; rendered to a string here, nothing navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => (existsSync(join(WEB, f)) ? readFileSync(join(WEB, f), 'utf8') : '');
/** Source with comments removed, so a word in a comment can neither satisfy nor fail a scan. */
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, (_all, before: string) => before);

const membership = (id: number, name: string, over: Record<string, unknown> = {}) => ({
  id, memberId: id + 100, memberDisplayName: name, programId: 1, memberNumberMasked: null, tier: null, balance: null, unit: null,
  asOf: null, source: null, cardAccountId: null, cardAccountName: null, benefit: null, feeWatch: null, earn: null, earnEstimate: null, earnComparison: null,
  ...over,
});
const row = (m: ReturnType<typeof membership>, over: Partial<BalanceRow> = {}): BalanceRow => ({
  m, programId: 1, programName: 'ZQ42I15 Harbour Inns', programKind: 'hotel', defaultUnit: 'points', due: false,
  findings: [], lateTransfer: false, unused: [], ...over,
} as unknown as BalanceRow);

const ROWS: BalanceRow[] = [
  // No reading at all: the icon must still be there.
  row(membership(41, 'ZQ42I15 Ana')),
  // A reading, an unused certificate and an attention mark: the icon must not depend on any of them.
  row(membership(42, 'ZQ42I15 Ben', { balance: '44', unit: 'points', asOf: '2001-01-04', source: 'typed' }), {
    due: true, lateTransfer: true,
    unused: [{ id: 7, membershipId: 42, kind: 'free_night', description: 'ZQ42I15 night', issuedOn: null, expiresOn: null, usedOn: null, source: 'typed' }],
  } as Partial<BalanceRow>),
  row(membership(43, 'ZQ42I15 Cleo', { balance: '0', unit: 'miles', asOf: '2001-01-02', source: 'email' })),
];
const renderRow = (r: BalanceRow) =>
  renderToStaticMarkup(createElement(LoyaltyMembershipLine, { row: r, first: true, today: '2001-01-05', cardChoices: [] })).replace(/<!-- -->/g, '');

describe('the balance history control (P8-42i15)', () => {
  it('T42i15-UI1: every row, with or without a reading, has one history icon in a data-cell="history" cell, first among the actions', () => {
    for (const r of ROWS) {
      const html = renderRow(r);
      const holder = `ZQ42I15 Harbour Inns · ${r.m.memberDisplayName}`;
      const cells = [...html.matchAll(/<div data-cell="history" class="([^"]*)">([\s\S]*?)<\/div>/g)];
      expect(cells, String(r.m.id)).toHaveLength(1);
      const [, cls, inner] = cells[0];
      // Never hidden at any width: no `hidden` class, a phone column and a desktop column of its own.
      expect(cls.split(' '), String(r.m.id)).not.toContain('hidden');
      expect(cls.split(' ')).toEqual(expect.arrayContaining(['col-start-3', 'sm:col-start-7']));
      const buttons = [...inner.matchAll(/<button type="button" aria-label="([^"]*)" aria-haspopup="dialog" title="([^"]*)" data-history="(\d+)" class="([^"]*)"/g)];
      expect(buttons, String(r.m.id)).toHaveLength(1);
      expect(buttons[0][1]).toBe(`Balance history: ${holder}`);
      expect(buttons[0][1].startsWith('Balance history:')).toBe(true);
      expect(Number(buttons[0][3])).toBe(r.m.id);
      // Muted grey, like an unlinked card icon: it opens something, it reports no state.
      expect(buttons[0][4].split(' ')).toEqual(expect.arrayContaining(['size-8', 'text-gray-400']));
      expect(buttons[0][4]).not.toMatch(/\b(bg-blue|text-blue|ring-)/);
      // Its dialog is in the page, closed, with no history in it (nothing is fetched at render).
      const dialog = html.match(/<dialog([^>]*data-history-dialog="(\d+)"[^>]*)>([\s\S]*?)<\/dialog>/);
      expect(dialog?.[2]).toBe(String(r.m.id));
      expect(dialog![1]).not.toMatch(/\bopen\b(?!:)/);
      expect(dialog![3]).toContain('Loading…');
      expect(dialog![3]).not.toContain('recharts');
      // The history action comes before the certificate, card, camera and delete actions.
      const at = (s: string) => html.indexOf(s);
      expect(at('data-cell="history"')).toBeLessThan(at('data-cell="certificates"'));
      expect(at('data-cell="certificates"')).toBeLessThan(at('data-cell="card"'));
    }
    // The source: the cell is not inside the `certs` or `marked` conditions.
    const line = code('components/LoyaltyMembershipLine.tsx');
    expect(line).toMatch(/<div data-cell="history" className="[^"$]*">\s*<LoyaltyHistoryPopup membershipId=\{m\.id\}/);
    expect(line).not.toMatch(/(certs|marked|balance)[^\n]*&&[^\n]*LoyaltyHistoryPopup/);
    expect(code('components/LoyaltyHistoryPopup.tsx')).toContain('`Balance history: ${holder}`');
  });

  it('T42i15-UI2: the chart is a step-after line in a full-width ResponsiveContainer with numeric heights, on a time-proportional x axis, coloured from chartColors', () => {
    const chart = code('components/charts/LoyaltyHistoryChart.tsx');
    expect(chart.trimStart().startsWith("'use client';")).toBe(true);
    expect(chart).toMatch(/<Line [^>]*type="stepAfter"/);
    expect(chart).not.toMatch(/type="(monotone|linear|step|stepBefore)"/);
    expect(chart).toMatch(/<ResponsiveContainer width="100%" height=\{phone \? HISTORY_CHART_HEIGHT\.phone : HISTORY_CHART_HEIGHT\.wide\}>/);
    expect(HISTORY_CHART_HEIGHT.wide).toBe(260);
    expect(HISTORY_CHART_HEIGHT.phone).toBeLessThanOrEqual(220);
    expect(chart).toMatch(/<XAxis dataKey="x" type="number" scale="time"/);
    expect(chart).toMatch(/<YAxis [^>]*domain=\{chart\.yDomain\}/);
    expect(chart).toContain('strokeDasharray="3 3"');
    expect(chart).toMatch(/tick=\{\{ fontSize: 11/);
    expect(chart).toMatch(/import \{[^}]*\} from '@\/lib\/chartColors';/);
    // Its line and points use the imported colour, never an invented hex.
    expect(chart).toMatch(/<Line [^>]*stroke=\{NEUTRAL_HEX\}/);
    expect(chart).toMatch(/dot=\{\{[^}]*fill: NEUTRAL_HEX/);
    expect(chart).toContain('isAnimationActive={false}');
    // Ready-to-render props only: no fetch, no schema, no raw payload in the chart component.
    expect(chart).not.toMatch(/fetch\(|Schema|readings/);
  });

  it('T42i15-UI3: the dialog opens with showModal, closes on the backdrop, returns focus, and fetches only inside the open handler', () => {
    const popup = code('components/LoyaltyHistoryPopup.tsx');
    expect(popup).toContain('dialog.current?.showModal()');
    expect(popup).toContain('onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}');
    expect(popup).toMatch(/onClose=\{\(\) => \{[^}]*icon\.current\?\.focus\(\);/);
    expect(popup).toMatch(/className="m-auto [^"]*w-\[min\(40rem,calc\(100vw-2rem\)\)\][^"]*"/);
    expect(popup).toMatch(/max-h-\[calc\(100dvh-2rem\)\]/);
    // Exactly one fetch, and it is inside `async function open()`, which only the icon's onClick calls.
    expect(popup.split('fetch(').length - 1).toBe(1);
    const open = popup.match(/async function open\(\) \{([\s\S]*?)\n {2}\}\n/);
    expect(open).not.toBeNull();
    expect(open![1]).toContain('fetch(`/api/v1/loyalty/memberships/${membershipId}/observations`)');
    expect(open![1].indexOf('showModal()')).toBeLessThan(open![1].indexOf('fetch('));
    expect(popup).toMatch(/onClick=\{open\}/);
    expect(popup).not.toMatch(/\buseEffect\b|\buseLayoutEffect\b|\buse\(/);
    // A stale answer is dropped and every open starts from "Loading…".
    expect(open![1]).toMatch(/const mine = \+\+request\.current;/);
    expect(open![1]).toContain("setState({ kind: 'loading' })");
    expect(open![1]).toMatch(/if \(mine === request\.current\) setState\(next\);/);
    // The words for loading, empty and failure.
    expect(popup).toContain('Loading…');
    expect(popup).toContain('No balance readings yet.');
    expect(popup).toContain('<p role="alert" className="text-red-500 text-sm">');
  });

  it('T42i15-UI4: the /travel page load carries no history', () => {
    const page = code('app/travel/miles/page.tsx');
    expect(page.length).toBeGreaterThan(0);
    expect(page).not.toMatch(/observationHistoryOf|\/observations|LoyaltyObservationHistory/);
    for (const f of ['components/TravelBoard.tsx', 'components/TravelBalancesTable.tsx', 'components/LoyaltyMembershipLine.tsx']) {
      expect(code(f), f).not.toMatch(/observationHistoryOf|fetch\(|\/observations/);
    }
    // The store function is imported by the route alone.
    expect(code('app/api/v1/loyalty/memberships/[id]/observations/route.ts')).toContain('observationHistoryOf');
  });
});
