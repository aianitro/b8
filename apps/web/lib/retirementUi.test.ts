// RT1 — the retirement page and its form, by source and by static render (RT1-U1 to RT1-U9), in the style of
// `fareWatchUi.test.ts`: no browser and no jsdom. The view logic (`lib/retirementView.ts`) is tested as pure functions; the
// form is rendered with `renderToStaticMarkup`; the chart and the page are read as source. What the page does at 1440 and 390
// px in a real browser is the scratch harness's (EVIDENCE.md).
//
// EVERYTHING IS FABRICATED: `ZQRT1` account ids and names, round cents, literal dates.
//
// RT2 — the drawdown on the page and in the form (RT2-U1 to RT2-U10, plan/tasks/RT2-retirement-drawdown/SPEC.md as
// amended by GATES.md A0: the depletion age is shown in whole years, "Lasts until age 62").
//
// RT3 — any investment account (RT3-U1 to RT3-U3, plan/tasks/RT3-retirement-any-investment/SPEC.md as amended by GATES.md
// A0-1): the copy names investment accounts, not retirement ones (RT3 D1, supersedes RT1 A0-1), a no-subtype account still
// gets a picker row, and the withdrawal marker and field drop "401k". Fabricated `zqrt3_` ids.
//
// RT8 — two pools on the page (RT8-U1 to RT8-U9, plan/tasks/RT8-retirement-withdrawal-order/SPEC.md, GATES.md A0): the
// bands are the real per-pool balances, the "Lasts" card carries an "Uncovered from age …" line and the chart an amber
// "Uncovered" band when the other investments run out before the withdrawal age. RT8 supersedes RT5 proportional bands,
// so the RT-split assertions on the old share now expect the two pool sums. Fabricated `zqrt8_` ids.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { RetirementReading, RetirementSettings } from '@b8/contracts/retirement';
import {
  buildRetirementView,
  isFourOhOneK,
  retirementPools,
  retirementSplit,
  formatCents,
  formatRate,
  milestoneText,
  retirementDrawdownFormValues,
  uncoveredLabelFits,
  UNCOVERED_LABEL_MIN_SHARE,
  retirementFormValues,
  type RetirementView,
} from './retirementView';
import RetirementSettingsForm from '@/components/RetirementSettingsForm';
import RetirementEditButton from '@/components/RetirementEditButton';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, (_m, keep: string) => keep);

const CHART = 'components/charts/RetirementProjectionChart.tsx';
const PAGE = 'app/retirement/page.tsx';
const STORE = 'lib/retirementStore.ts';

const TODAY = '2026-12-30';
const SETTINGS: RetirementSettings = {
  birthYear: 1980, birthMonth: 6, retirementAge: 60, withdrawalAge: 65, growthBp: 700, annualSpendCents: null, inflationBp: 300,
  accountIds: ['zqrt1_a', 'zqrt1_b', 'zqrt1_c'],
};
const reading = (accountId: string, valueCents: number | null): RetirementReading =>
  ({ accountId, valueCents, valuedAt: valueCents === null ? null : '2026-12-01' });

function projection(view: RetirementView) {
  if (view.kind !== 'projection') throw new Error(`expected a projection view, got ${view.kind}`);
  return view;
}

describe('RT1-U1 the chart', () => {
  const src = strip(read(CHART));
  it('RT1-U1 is a client component with a 260 px ResponsiveContainer, a grid, 12 px ticks and a Tooltip formatter', () => {
    expect(read(CHART).trimStart().startsWith("'use client'")).toBe(true);
    expect(src).toMatch(/<ResponsiveContainer[^>]*height=\{260\}/);
    expect(src).toContain('<CartesianGrid');
    expect(src).toMatch(/tick=\{\{ fontSize: 12/);
    expect(src).not.toMatch(/fontSize: 11/);
    expect(src).toMatch(/<Tooltip[\s\S]*?formatter=/);
  });

  it('RT1-U1 has exactly three ReferenceLines (RT2 adds "Runs out"), labelled "Retire" and "Withdrawals", and never fetches', () => {
    expect(src.match(/<ReferenceLine\b/g)).toHaveLength(3); // RT2 adds the third, "Runs out" (SPEC acceptance #14)
    expect(src).toMatch(/<ReferenceLine[^>]*value: 'Retire'/);
    expect(src).toMatch(/<ReferenceLine[^>]*value: 'Withdrawals'/);
    expect(src).not.toContain('fetch(');
  });

  it('RT1-U1 the marker ages come from the stored settings, so other ages move the markers', () => {
    const v = projection(buildRetirementView({ settings: { ...SETTINGS, retirementAge: 58, withdrawalAge: 62 }, readings: [reading('zqrt1_a', 100_000)], today: TODAY }));
    expect(v.markers).toEqual([{ age: 58, label: 'Retire' }, { age: 62, label: 'Withdrawals' }]);
    expect(v.headlines.map((h) => h.title)).toEqual(['Today', 'At 58', 'Annual spending']);
    // The axis starts at today's fractional age and reaches the withdrawal marker.
    expect(v.domain).toEqual([46.5, 62]);
    expect(src).not.toMatch(/\b(60|65)\b/);
  });
});

describe('RT1-U2 the form fields', () => {
  it('RT1-U2 every input and select in the settings form, empty and editing, carries text-base sm:text-sm', () => {
    const accounts = [
      { id: 'zqrt1_a', name: 'ZQRT1 Plan', type: 'investment', subtype: '401k' },
      { id: 'zqrt1_b', name: 'ZQRT1 IRA', type: 'investment', subtype: 'ira' },
    ];
    const htmls = [
      renderToStaticMarkup(createElement(RetirementSettingsForm, { settings: null, accounts })),
      renderToStaticMarkup(createElement(RetirementEditButton, { settings: SETTINGS, accounts })),
    ];
    for (const html of htmls) {
      const fields = html.match(/<(input|select)\b[^>]*>/g) ?? [];
      expect(fields.length).toBeGreaterThanOrEqual(7);
      for (const f of fields) expect(f).toMatch(/class="[^"]*\btext-base sm:text-sm\b/);
    }
  });
});

describe('RT1-U3 the page copy', () => {
  it('RT1-U3 the page says "not adjusted for inflation" and "no contributions"', () => {
    const src = read(PAGE).replace(/\s+/g, ' ');
    expect(src).toContain('not adjusted for inflation');
    expect(src).toContain('no contributions');
  });
});

describe('RT1-U4 no starting value', () => {
  it('RT1-U4 a null start renders "—" in every headline slot (spend blank) and no series', () => {
    for (const readings of [[], [reading('zqrt1_a', null)]]) {
      const v = projection(buildRetirementView({ settings: SETTINGS, readings, today: TODAY }));
      expect(v.headlines.map((h) => h.value)).toEqual(['—', '—', '—']);
      expect(v.points).toEqual([]);
      expect(v.markers).toEqual([]);
    }
  });

  it('RT1-U4 the page names which of the two reasons applies, and a zero start is a figure, not "—"', () => {
    const none = projection(buildRetirementView({ settings: { ...SETTINGS, accountIds: [] }, readings: [], today: TODAY }));
    expect(none.notices.join(' ')).toMatch(/No investment account is linked yet/);
    const unread = projection(buildRetirementView({ settings: SETTINGS, readings: [reading('zqrt1_a', null)], today: TODAY }));
    expect(unread.notices.join(' ')).toMatch(/None of the linked accounts has a balance yet/);
    const zero = projection(buildRetirementView({ settings: SETTINGS, readings: [reading('zqrt1_a', 0)], today: TODAY }));
    expect(zero.headlines.map((h) => h.value)).toEqual([formatCents(0), formatCents(0), '—']);
    expect(zero.points.length).toBeGreaterThan(0);
    // The figure itself: whole dollars with a currency sign and grouping, and the dash only for null.
    expect(formatCents(0)).not.toBe('—');
    expect(formatCents(12_345_600)).toMatch(/^.123,456$/);
    expect(formatCents(null)).toBe('—');
  });
});

describe('RT1-U5 partial readings', () => {
  it('RT1-U5 the "not counting N account(s)" notice carries the right N, and the start is the sum of the rest', () => {
    const one = projection(buildRetirementView({
      settings: SETTINGS, readings: [reading('zqrt1_a', 100_000), reading('zqrt1_b', 50_000), reading('zqrt1_c', null)], today: TODAY,
    }));
    expect(one.notices).toContain("Today's value is not counting 1 account with no balance yet.");
    expect(one.headlines[0].value).toBe(formatCents(150_000));
    const two = projection(buildRetirementView({
      settings: SETTINGS, readings: [reading('zqrt1_a', 100_000), reading('zqrt1_b', null), reading('zqrt1_c', null)], today: TODAY,
    }));
    expect(two.notices).toContain("Today's value is not counting 2 accounts with no balance yet.");
    const all = projection(buildRetirementView({ settings: SETTINGS, readings: [reading('zqrt1_a', 100_000)], today: TODAY }));
    expect(all.notices.join(' ')).not.toMatch(/not counting/);
  });
});

describe('RT1-U6 a passed age', () => {
  it('RT1-U6 a passed milestone renders "Reached" and draws no marker', () => {
    const v = projection(buildRetirementView({
      settings: { ...SETTINGS, birthYear: 1963, birthMonth: 1 }, readings: [reading('zqrt1_a', 100_000)], today: TODAY,
    }));
    expect(v.headlines[1].value).toBe('Reached');
    expect(v.headlines[2].title).toBe('Annual spending');
    expect(v.markers.map((m) => m.label)).toEqual(['Withdrawals']);
    const both = projection(buildRetirementView({
      settings: { ...SETTINGS, birthYear: 1960, birthMonth: 1 }, readings: [reading('zqrt1_a', 100_000)], today: TODAY,
    }));
    expect(both.headlines.map((h) => h.value)).toEqual([formatCents(100_000), 'Reached', '—']);
    expect(both.markers).toEqual([]);
    expect(both.points).toHaveLength(1);
    expect(both.notices.join(' ')).toMatch(/already reached/);
    expect(milestoneText({ age: 60, status: 'passed', monthsAhead: -5, year: 2026, month: 7, valueCents: null })).toBe('Reached');
  });
});

describe('RT1-U7 the rate', () => {
  it('RT1-U7 basis points display as a percent with at most two decimals', () => {
    expect(formatRate(725)).toBe('7.25%');
    expect(formatRate(700)).toBe('7%');
    expect(formatRate(750)).toBe('7.5%');
    expect(formatRate(5)).toBe('0.05%');
    expect(formatRate(0)).toBe('0%');
    expect(formatRate(2500)).toBe('25%');
  });
});

describe('RT1-U8 the empty state', () => {
  it('RT1-U8 with no settings row the view is empty and the form is prefilled 60 / 65 / 7 with the birth blank', () => {
    expect(buildRetirementView({ settings: null, readings: [], today: TODAY })).toEqual({ kind: 'empty' });
    expect(retirementFormValues(null)).toEqual({ birthYear: '', birthMonth: '', retirementAge: '60', withdrawalAge: '65', rate: '7', accountIds: [] });
    const html = renderToStaticMarkup(createElement(RetirementSettingsForm, { settings: null, accounts: [] }));
    expect(html).toMatch(/<input[^>]*value="60"/);
    expect(html).toMatch(/<input[^>]*value="65"/);
    expect(html).toMatch(/<input[^>]*value="7"/);
    expect(html).toMatch(/<input[^>]*placeholder="Year"[^>]*value=""/);
    // The page renders the form, not the projection, when there are no settings.
    const page = strip(read(PAGE));
    expect(page).toMatch(/view\.kind === 'empty'[\s\S]*?<RetirementSettingsForm settings=\{null\}/);
  });
});

describe('RT1-U9 today is the database\'s', () => {
  it('RT1-U9 neither the page, the store, the view nor the projection constructs a JS date or reads the clock', () => {
    for (const f of [PAGE, STORE, 'lib/retirementView.ts', 'lib/domain/retirementProjection.ts']) {
      const src = strip(read(f));
      expect(src, f).not.toContain('new Date(');
      expect(src, f).not.toContain('Date.now(');
    }
    expect(strip(read(STORE))).toContain('CURRENT_DATE');
    expect(strip(read(PAGE))).toMatch(/databaseToday\(\)/);
  });
});

// Cases beyond the spec's named list, from its "Failure modes to test".

describe('RT1-U10 the axis holds the markers', () => {
  it('RT1-U10 with today at 59 years 6 months, the domain starts at 59.5 and reaches both markers', () => {
    const v = projection(buildRetirementView({
      settings: { ...SETTINGS, birthYear: 1967, birthMonth: 6, retirementAge: 60, withdrawalAge: 61 }, readings: [reading('zqrt1_a', 10_000_000)], today: TODAY,
    }));
    expect(v.domain).toEqual([59.5, 61]);
    for (const m of v.markers) {
      expect(m.age).toBeGreaterThanOrEqual(v.domain[0]);
      expect(m.age).toBeLessThanOrEqual(v.domain[1]);
    }
    expect(v.points.map((p) => p.age)).toEqual([59.5, 60, 61]);
    expect(v.points[0]).toMatchObject({ today: true, label: 'Today · age 59 years 6 months' });
    expect(v.points[1].label).toBe('Age 60 · June 2027');
  });
});

describe('RT1-U11 the headline figures', () => {
  it('RT1-U11 the three slots are today, at the retirement age and the yearly spend (blank here)', () => {
    const v = projection(buildRetirementView({
      settings: { ...SETTINGS, birthYear: 1967, birthMonth: 6, retirementAge: 60, withdrawalAge: 61 }, readings: [reading('zqrt1_a', 10_000_000)], today: TODAY,
    }));
    expect(v.headlines).toEqual([
      { title: 'Today', value: formatCents(10_000_000), sub: 'Age 59 years 6 months' },
      { title: 'At 60', value: formatCents(10_344_080), sub: 'June 2027' },
      { title: 'Annual spending', value: '—', sub: 'Not set' },
    ]);
    expect(v.rateText).toBe('7%');
  });
});

describe('RT1-U12 stored settings that no longer project', () => {
  it('RT1-U12 a birth after the database date shows a sentence, not a projection or a negative age', () => {
    const v = buildRetirementView({ settings: { ...SETTINGS, birthYear: 2027, birthMonth: 3 }, readings: [], today: TODAY });
    expect(v.kind).toBe('invalid');
  });
});

describe('RT1-U13 the sidebar', () => {
  it('RT1-U13 one Retirement entry, directly under Properties', () => {
    const src = read('components/Sidebar.tsx');
    expect(src.match(/href: '\/retirement'/g)).toHaveLength(1);
    const props = src.indexOf("href: '/properties'");
    const retire = src.indexOf("href: '/retirement'");
    const between = src.slice(props, retire).split('\n').filter((l) => /href: '/.test(l));
    expect(retire).toBeGreaterThan(props);
    expect(between).toHaveLength(1);
  });
});

// ─── RT2: the drawdown ───────────────────────────────────────────────────────────────────────

const FORM = 'components/RetirementSettingsForm.tsx';
/** The RT2 worked examples' settings: birth 1966-12 (age 60 on 2026-12-30), ages 60/65, no growth or inflation. */
const DD: RetirementSettings = {
  birthYear: 1966, birthMonth: 12, retirementAge: 60, withdrawalAge: 65, growthBp: 0, annualSpendCents: 2_400_000, inflationBp: 0,
  accountIds: ['zqrt1_a'],
};
const E1 = () => projection(buildRetirementView({ settings: DD, readings: [reading('zqrt1_a', 6_000_000)], today: TODAY }));
const E2 = (start: number) =>
  projection(buildRetirementView({ settings: { ...DD, annualSpendCents: 1_200_000 }, readings: [reading('zqrt1_a', start)], today: TODAY }));
const E7 = () =>
  projection(buildRetirementView({
    settings: { ...DD, birthYear: 1960, birthMonth: 1, annualSpendCents: 1_200_000 }, readings: [reading('zqrt1_a', 3_000_000)], today: TODAY,
  }));
const joined = (v: RetirementView & { kind: 'projection' }) => `${v.headlines[3].title} ${v.headlines[3].value}`;
const ACCOUNTS = [
  { id: 'zqrt1_a', name: 'ZQRT1 Plan', type: 'investment', subtype: '401k' },
  { id: 'zqrt1_b', name: 'ZQRT1 IRA', type: 'investment', subtype: 'ira' },
];
const inputNamed = (html: string, label: RegExp) => {
  const m = new RegExp(`${label.source}[\\s\\S]*?(<input\\b[^>]*>)`).exec(html);
  if (!m) throw new Error(`no input after ${label}`);
  return m[1];
};

describe('RT2-U1 the form fields', () => {
  it('RT2-U1 the spend and inflation inputs exist, carry text-base sm:text-sm, and the spend is not required; at least nine fields', () => {
    const htmls = [
      renderToStaticMarkup(createElement(RetirementSettingsForm, { settings: null, accounts: ACCOUNTS })),
      renderToStaticMarkup(createElement(RetirementEditButton, { settings: DD, accounts: ACCOUNTS })),
    ];
    for (const html of htmls) {
      const fields = html.match(/<(input|select)\b[^>]*>/g) ?? [];
      expect(fields.length).toBeGreaterThanOrEqual(9);
      const spend = inputNamed(html, /Yearly spend/);
      const inflation = inputNamed(html, /Inflation per year/);
      for (const f of [spend, inflation]) expect(f).toMatch(/class="[^"]*\btext-base sm:text-sm\b/);
      expect(spend).not.toMatch(/\brequired\b/);
    }
  });

  it('RT2-U1 the empty state prefills inflation "3" and a blank spend; a stored 123450 prefills "1234.50", null prefills blank', () => {
    expect(retirementDrawdownFormValues(null)).toEqual({ spend: '', inflation: '3' });
    const empty = renderToStaticMarkup(createElement(RetirementSettingsForm, { settings: null, accounts: [] }));
    expect(inputNamed(empty, /Inflation per year/)).toMatch(/value="3"/);
    expect(inputNamed(empty, /Yearly spend/)).toMatch(/value=""/);
    expect(retirementDrawdownFormValues({ ...DD, annualSpendCents: 123_450, inflationBp: 250 })).toEqual({ spend: '1234.50', inflation: '2.5' });
    const editing = renderToStaticMarkup(createElement(RetirementSettingsForm, { settings: { ...DD, annualSpendCents: 123_450 }, accounts: [] }));
    expect(inputNamed(editing, /Yearly spend/)).toMatch(/value="1234.50"/);
    expect(retirementDrawdownFormValues({ ...DD, annualSpendCents: null }).spend).toBe('');
    // A stored 0 is a real zero spend (GATES A0-1) and prefills "0", not blank.
    expect(retirementDrawdownFormValues({ ...DD, annualSpendCents: 0 }).spend).toBe('0');
    // RT1's own prefill is unchanged by the two new fields.
    expect(Object.keys(retirementFormValues(DD)).sort()).toEqual(['accountIds', 'birthMonth', 'birthYear', 'rate', 'retirementAge', 'withdrawalAge']);
  });
});

describe('RT2-U2 the fourth headline, E1', () => {
  it('RT2-U2 four headlines; the fourth reads "Lasts until age 62", sub "June 2029"; the first three are today, retire age, spend', () => {
    const v = E1();
    expect(v.headlines).toHaveLength(4);
    expect(v.headlines.slice(0, 3).map((h) => h.title)).toEqual(['Today', 'At 60', 'Annual spending']);
    expect(v.headlines[0].value).toBe(formatCents(6_000_000));
    expect(v.headlines[1].value).toBe(formatCents(6_000_000));
    expect(joined(v)).toBe('Lasts until age 62');
    expect(v.headlines[3].sub).toBe('June 2029');
  });

  it('RT2-U2 the age is whole years, floored: no "years" or "months", and not "Lasts until age 63" (negative control)', () => {
    const text = joined(E1());
    expect(text).not.toMatch(/years|months/);
    expect(text).not.toBe('Lasts until age 63');
  });
});

describe('RT2-U3 the cap, E2', () => {
  it('RT2-U3 start 48,000,000 reads "Lasts until age 100"; 48,000,001 reads "Lasts past 100" with an "above zero at age 100" sub', () => {
    expect(joined(E2(48_000_000))).toBe('Lasts until age 100');
    const past = E2(48_000_001);
    expect(joined(past)).toBe('Lasts past 100');
    expect(past.headlines[3].sub).toContain('above zero at age 100');
  });
});

describe('RT2-U4 a null spend is the RT1 page', () => {
  it('RT2-U4 exactly three headlines, equal to the spend-blank RT1 view, and no drawdown line', () => {
    const settings = { ...SETTINGS, birthYear: 1967, birthMonth: 6, retirementAge: 60, withdrawalAge: 61 };
    const readings = [reading('zqrt1_a', 10_000_000)];
    const v = projection(buildRetirementView({ settings, readings, today: TODAY }));
    expect(v.headlines).toHaveLength(3);
    expect(v.drawdown).toBeNull();
    // Inflation alone changes nothing on the page.
    expect(buildRetirementView({ settings: { ...settings, inflationBp: 2500 }, readings, today: TODAY })).toEqual(v);
  });

  it('RT2-U4 the page keeps RT1\'s subtitle and note for a null spend; the drawdown note drops "no withdrawals" (negative control)', () => {
    const page = read(PAGE).replace(/\s+/g, ' ');
    // The RT1 footnote, verbatim, in the `drawdown === null` branch. The growth subtitle left the page (owner 2026-12-30).
    expect(page).not.toContain('Growing at');
    const rt1Note = /view\.drawdown === null \? \( <p className="text-xs text-slate-400"> ([^<]*)<\/p>/.exec(page);
    expect(rt1Note?.[1].trim()).toBe(
      'Projected value, not adjusted for inflation. Growth only: no contributions and no withdrawals are included, and the rate is a steady average, not a forecast.'
    );
    const drawdownNote = /<p data-note="drawdown"[^>]*>([^<]*)<\/p>/.exec(page)?.[1] ?? '';
    expect(drawdownNote).toContain('today&apos;s dollars');
    expect(drawdownNote).toContain('future dollars');
    expect(drawdownNote).toContain('no contributions');
    expect(drawdownNote).not.toContain('no withdrawals');
    expect(rt1Note?.[1]).toContain('no withdrawals');
  });
});

describe('RT2-U5 chart data, E1', () => {
  it('RT2-U5 ages [60, 61, 62, 62.5], dollars [60000, 36000, 12000, 0], domain [60, 62.5], markers Retire and Runs out only', () => {
    const v = E1();
    expect(v.points.map((p) => p.age)).toEqual([60, 61, 62, 62.5]);
    expect(v.points.map((p) => p.value)).toEqual([60000, 36000, 12000, 0]);
    for (const p of v.points) expect(p.value).toBeGreaterThanOrEqual(0);
    expect(v.domain).toEqual([60, 62.5]);
    expect(v.markers).toEqual([{ age: 60, label: 'Retire' }, { age: 62.5, label: 'Runs out' }]);
  });
});

describe('RT2-U6 chart data, E2 past 100', () => {
  it('RT2-U6 domain [60, 100]; markers Retire and "Withdrawals", and no "Runs out"', () => {
    const v = E2(48_000_001);
    expect(v.domain).toEqual([60, 100]);
    expect(v.markers).toEqual([{ age: 60, label: 'Retire' }, { age: 65, label: 'Withdrawals' }]);
  });
});

describe('RT2-U7 E7, retirement already passed', () => {
  it('RT2-U7 no "only today\'s value is shown" notice, five points, only a "Runs out" marker at 833/12, both milestones "Reached"', () => {
    const v = E7();
    expect(v.notices.join(' ')).not.toContain("only today's value is shown");
    expect(v.points).toHaveLength(5);
    expect(v.markers).toEqual([{ age: 833 / 12, label: 'Runs out' }]);
    expect(v.headlines[1].value).toBe('Reached');
    expect(v.headlines[2].title).toBe('Annual spending');
    expect(joined(v)).toBe('Lasts until age 69');
  });
});

describe('RT2-U8 the spend line and the Annual spending card', () => {
  it('RT2-U8 a spend of 4,800,000 at 300 bp states the formatted amount, "today\'s dollars" and "3%"; null states nothing', () => {
    const v = projection(buildRetirementView({
      settings: { ...SETTINGS, annualSpendCents: 4_800_000, inflationBp: 300 }, readings: [reading('zqrt1_a', 10_000_000)], today: TODAY,
    }));
    const line = v.drawdown?.spendText ?? '';
    expect(line).toContain(formatCents(4_800_000));
    expect(line).toContain("today's dollars");
    expect(line).toContain('3%');
    expect(projection(buildRetirementView({ settings: SETTINGS, readings: [reading('zqrt1_a', 10_000_000)], today: TODAY })).drawdown).toBeNull();
    // The spend line left the page (owner 2026-12-30); the Annual spending card states the amount.
    expect(read(PAGE)).not.toContain('spendText');
  });

  it('RT2-U8 E1 the third card is the yearly spend from the retirement age, in today\'s dollars', () => {
    const v = E1();
    const h = v.headlines[2];
    expect(h.title).toBe('Annual spending');
    expect(h.value).toBe(formatCents(2_400_000));
    expect(h.sub).toBe("From age 60, in today's dollars");
  });
});

describe('RT2-U9 null start versus zero start with a spend', () => {
  it('RT2-U9 a null start shows "—" in the three balance slots, the spend card keeps its figure and no points; a zero start shows a zero figure (negative control)', () => {
    const none = projection(buildRetirementView({ settings: DD, readings: [reading('zqrt1_a', null)], today: TODAY }));
    expect(none.headlines.map((h) => h.value)).toEqual(['—', '—', formatCents(2_400_000), '—']);
    expect(none.points).toEqual([]);
    expect(none.markers).toEqual([]);
    const zero = projection(buildRetirementView({ settings: DD, readings: [reading('zqrt1_a', 0)], today: TODAY }));
    expect(zero.headlines[0].value).toBe(formatCents(0));
    expect(zero.headlines[0].value).not.toBe('—');
    expect(joined(zero)).toBe('Lasts until age 60');
    expect(zero.points.length).toBeGreaterThan(0);
  });

  it('RT2-U9 a spend of 0 with a positive start reads "Lasts past 100" (GATES A0-1)', () => {
    const v = projection(buildRetirementView({ settings: { ...DD, annualSpendCents: 0 }, readings: [reading('zqrt1_a', 6_000_000)], today: TODAY }));
    expect(joined(v)).toBe('Lasts past 100');
    expect(v.drawdown).not.toBeNull();
  });
});

describe('RT2-U10 source scans', () => {
  it('RT2-U10 the chart keeps its conventions, labels all three markers and never fetches', () => {
    const src = strip(read(CHART));
    expect(src).toMatch(/<ResponsiveContainer[^>]*height=\{260\}/);
    expect(src).toContain('<CartesianGrid');
    expect(src).toMatch(/fontSize: 12/);
    expect(src).toContain("value: 'Retire'");
    expect(src).toContain("value: 'Withdrawals'");
    expect(src).toContain("value: 'Runs out'");
    expect(src).not.toContain('fetch(');
  });

  it('RT2-U10 the form parses with dollarsToCents and sends both fields, with no float parse or multiply; no JS date in page or form', () => {
    const form = strip(read(FORM));
    expect(form).toContain('dollarsToCents');
    expect(form).toContain('annualSpendCents');
    expect(form).toContain('inflationBp');
    expect(form).not.toContain('parseFloat');
    expect(form).not.toContain('* 100');
    for (const f of [PAGE, FORM]) expect(strip(read(f)), f).not.toContain('new Date(');
  });
});

describe('RT3-U1 the linkable set is called investment accounts (RT3 D1, supersedes RT1 A0-1)', () => {
  it('RT3-U1 the form says "Investment accounts to project" and the investment empty text, and none of the old retirement copy', () => {
    // The old sentences are matched with \s+ rather than written out, so acceptance #3's grep for the literal strings finds
    // nothing in the tree, this test included, while this check still fails if either sentence comes back.
    const src = read(FORM);
    expect(src).toContain('Investment accounts to project');
    expect(src).toContain('No investment account is on the Accounts page yet.');
    expect(src).not.toMatch(/Retirement accounts\s+to project/);
    expect(src).not.toMatch(/No 401k, IRA\s+or Roth account/);
    const empty = renderToStaticMarkup(createElement(RetirementSettingsForm, { settings: null, accounts: [] }));
    expect(empty).toContain('No investment account is on the Accounts page yet.');
  });

  it('RT3-U1 with no linked account the notice says no investment account is linked, and never "retirement account"', () => {
    const none = projection(buildRetirementView({ settings: { ...SETTINGS, accountIds: [] }, readings: [], today: TODAY }));
    const text = none.notices.join(' ');
    expect(text).toMatch(/No investment account is linked yet/);
    expect(text).not.toMatch(/retirement account/);
  });

  it('RT3-U1 the page empty state says "Pick the investment accounts to project", not the retirement wording (S2)', () => {
    const src = read(PAGE);
    expect(src).toContain('Pick the investment accounts to project');
    expect(src).not.toMatch(/Pick the retirement\s+accounts/);
  });
});

describe('RT3-U2 a no-subtype account in the picker', () => {
  it('RT3-U2 an account with subtype null gets a picker row with just its name; a brokerage row keeps its grey subtype', () => {
    const accounts = [
      { id: 'zqrt3_null', name: 'ZQRT3 Unnamed plan', type: 'investment', subtype: null },
      { id: 'zqrt3_brok', name: 'ZQRT3 Brokerage', type: 'investment', subtype: 'brokerage' },
    ];
    const html = renderToStaticMarkup(createElement(RetirementSettingsForm, { settings: null, accounts }));
    const rows = html.match(/<label\b[^>]*>\s*<input type="checkbox"[\s\S]*?<\/label>/g) ?? [];
    expect(rows).toHaveLength(2);
    const nullRow = rows.find((r) => r.includes('ZQRT3 Unnamed plan'))!;
    expect(nullRow).toBeDefined();
    expect(nullRow).not.toContain('text-slate-400');
    const brokRow = rows.find((r) => r.includes('ZQRT3 Brokerage'))!;
    expect(brokRow).toMatch(/<span class="text-xs text-slate-400">brokerage<\/span>/);
  });
});

describe('RT3-U3 the withdrawal wording drops "401k" (GATES A0-1)', () => {
  it('RT3-U3 the view marker, the chart label and the form field all say "Withdrawals" / "First withdrawal at age"', () => {
    const v = projection(buildRetirementView({ settings: SETTINGS, readings: [reading('zqrt1_a', 100_000)], today: TODAY }));
    expect(v.markers).toContainEqual({ age: 65, label: 'Withdrawals' });
    for (const m of v.markers) expect(m.label).not.toMatch(/401k/);
    expect(strip(read(CHART))).toContain("value: 'Withdrawals'");
    const form = read(FORM);
    expect(form).toContain('First withdrawal at age');
    for (const f of [CHART, FORM, PAGE, 'lib/retirementView.ts']) expect(read(f), f).not.toMatch(/401k\s+withdrawal/i);
    const html = renderToStaticMarkup(createElement(RetirementSettingsForm, { settings: null, accounts: [] }));
    expect(html).toContain('First withdrawal at age');
  });
});

describe('RT-split — 401k and other investments drawn as two bands (owner 2026-12-30)', () => {
  const acct = (id: string, subtype: string | null) => ({ id, name: id, type: 'investment', subtype });
  const ACCOUNTS = [acct('zqrt1_a', '401k'), acct('zqrt1_b', 'brokerage'), acct('zqrt1_c', null)];

  it('recognises a 401k by subtype only', () => {
    for (const s of ['401k', '401K', '401(k)', ' 401 k ']) expect(isFourOhOneK(s), s).toBe(true);
    for (const s of [null, 'brokerage', 'ira', '403b', 'stock plan']) expect(isFourOhOneK(s), String(s)).toBe(false);
  });

  it("splits today's balance by kind and skips accounts with no reading", () => {
    const s = retirementSplit([reading('zqrt1_a', 300_000), reading('zqrt1_b', 500_000), reading('zqrt1_c', 200_000)], ACCOUNTS);
    expect(s).toEqual({ k401Cents: 300_000, otherCents: 700_000 }); // RT8 supersedes the RT5 k401Share of 0.3
    expect(retirementSplit([reading('zqrt1_a', 100_000), reading('zqrt1_b', null), reading('zqrt1_c', 100_000)], ACCOUNTS)).toEqual({ k401Cents: 100_000, otherCents: 100_000 });
  });

  it('is null when only one kind holds a balance, or no accounts are given', () => {
    expect(retirementSplit([reading('zqrt1_a', 100_000)], ACCOUNTS)).toBeNull();
    expect(retirementSplit([reading('zqrt1_a', 100_000), reading('zqrt1_b', 0)], ACCOUNTS)).toBeNull();
    expect(retirementSplit([reading('zqrt1_b', 100_000)], ACCOUNTS)).toBeNull();
    expect(retirementSplit([reading('zqrt1_a', 100_000), reading('zqrt1_b', 100_000)], [])).toBeNull();
  });

  it('the view carries the split and the page passes the accounts and the split to the chart', () => {
    const v = projection(buildRetirementView({
      settings: SETTINGS, readings: [reading('zqrt1_a', 100_000), reading('zqrt1_b', 300_000)], today: TODAY, accounts: ACCOUNTS,
    }));
    expect(v.split).toEqual({ k401Cents: 100_000, otherCents: 300_000 }); // RT8 supersedes the RT5 k401Share of 0.25
    expect(projection(buildRetirementView({ settings: SETTINGS, readings: [reading('zqrt1_a', 100_000)], today: TODAY })).split).toBeNull();
    const page = strip(read(PAGE));
    expect(page).toMatch(/accounts: data\.accounts/);
    expect(page).toMatch(/split=\{view\.split\}/);
    const chart = strip(read(CHART));
    expect(chart).toMatch(/stackId="split"/);
    expect(chart).toContain('Other investments');
  });
});

// ─── RT8: two pools ──────────────────────────────────────────────────────────────────────────

const RT8_ACCOUNTS = [
  { id: 'zqrt8_k', name: 'ZQRT8 Plan', type: 'investment', subtype: '401k' },
  { id: 'zqrt8_b', name: 'ZQRT8 Brokerage', type: 'investment', subtype: 'brokerage' },
  { id: 'zqrt8_n', name: 'ZQRT8 Other', type: 'investment', subtype: null },
];
/** The RT8 worked examples' settings: birth 1966-12 (age 60), ages 60/62, no growth or inflation, spend 2,400,000. */
const TWO: RetirementSettings = {
  birthYear: 1966, birthMonth: 12, retirementAge: 60, withdrawalAge: 62, growthBp: 0, annualSpendCents: 2_400_000, inflationBp: 0,
  accountIds: ['zqrt8_k', 'zqrt8_b'],
};
const view8 = (k: number | null, o: number | null, over: Partial<RetirementSettings> = {}) =>
  projection(buildRetirementView({
    settings: { ...TWO, ...over }, readings: [reading('zqrt8_k', k), reading('zqrt8_b', o)], today: TODAY, accounts: RT8_ACCOUNTS,
  }));
const VX1 = () => view8(10_000_000, 1_000_000);
const VX3 = () => view8(3_000_000, 5_000_000);
const VX4 = () => view8(4_800_000, null);
const VX5 = () => view8(null, 600_000, { withdrawalAge: 65 });
const VX6 = () => view8(4_800_000, null, { birthYear: 1967 });
const VX8 = () => view8(1_000_000, 2_000_000, { birthYear: 1960, birthMonth: 1, withdrawalAge: 65, annualSpendCents: 1_200_000 });
const VX11 = () => view8(1_000_000, 500_000, { growthBp: 1200, annualSpendCents: null });

describe('RT8-U1 the view of X1', () => {
  it('RT8-U1 four headlines; "Lasts until age 66", sub "February 2033", line "Uncovered from age 60 to 62"; markers, gap band and domain', () => {
    const v = VX1();
    expect(v.headlines).toHaveLength(4);
    expect(v.headlines.slice(0, 3)).toEqual([
      { title: 'Today', value: formatCents(11_000_000), sub: 'Age 60 years' },
      { title: 'At 60', value: formatCents(11_000_000), sub: 'December 2026' },
      { title: 'Annual spending', value: formatCents(2_400_000), sub: "From age 60, in today's dollars" },
    ]);
    expect(joined(v)).toBe('Lasts until age 66');
    expect(v.headlines[3].sub).toBe('February 2033');
    expect(v.headlines[3].note).toBe('Uncovered from age 60 to 62');
    expect(v.markers).toEqual([{ age: 60, label: 'Retire' }, { age: 62, label: 'Withdrawals' }, { age: 794 / 12, label: 'Runs out' }]);
    expect(v.gap).toEqual({ from: 725 / 12, to: 62, label: true });
    expect(v.domain).toEqual([60, 794 / 12]);
    // Negative control: a gap read as depletion would end the axis at 725/12, and a hard-coded 65 would end the band there.
    expect(v.domain[1]).not.toBe(725 / 12);
    expect(v.gap?.to).not.toBe(65);
  });
});

describe('RT8-U2 the gap line and band appear only with a gap', () => {
  it('RT8-U2 X3 and X8 have none; X4 and X6 have both, with the start age shown as 60', () => {
    for (const v of [VX3(), VX8()]) {
      expect(v.gap).toBeNull();
      expect(v.headlines[3].note).toBeUndefined();
    }
    const x4 = VX4();
    expect(x4.gap).toEqual({ from: 60, to: 62, label: true });
    expect(x4.headlines[3].note).toBe('Uncovered from age 60 to 62');
    const x6 = VX6();
    expect(x6.gap).toEqual({ from: 60, to: 62, label: true });
    expect(x6.headlines[3].note).toBe('Uncovered from age 60 to 62');
  });
});

describe('RT8-U3 per-point bands are the real pools', () => {
  it('RT8-U3 X1 and X3: the two bands add to the total in whole cents; X1 at 61 is all 401k (negative control: not a share)', () => {
    for (const v of [VX1(), VX3()]) {
      for (const p of v.points) {
        expect(p.k401, String(p.age)).toBeDefined();
        expect(Math.round(p.k401! * 100) + Math.round(p.other! * 100)).toBe(Math.round(p.value * 100));
        expect(p.k401!).toBeGreaterThanOrEqual(0);
        expect(p.other!).toBeGreaterThanOrEqual(0);
      }
    }
    const at61 = VX1().points.find((p) => p.age === 61)!;
    expect(at61.other).toBe(0);
    expect(at61.k401).toBe(100_000);
    expect(Math.round(at61.other! * 100)).not.toBe(909_091);
    const x3 = VX3().points.map((p) => [p.age, p.k401, p.other]);
    expect(x3.slice(0, 4)).toEqual([[60, 30_000, 50_000], [61, 30_000, 26_000], [62, 30_000, 2_000], [63, 6_000, 2_000]]);
  });
});

describe('RT8-U4 two bands only when both pools hold money', () => {
  it('RT8-U4 X1 and X3 two bands; X4, X5 and no accounts one series; X11 spend null has two bands of each pool grown', () => {
    expect(VX1().split).not.toBeNull();
    expect(VX3().split).not.toBeNull();
    // With `accounts` omitted every reading is other investments, so X1's two pools draw one series.
    const noAccounts = projection(buildRetirementView({
      settings: TWO, readings: [reading('zqrt8_k', 10_000_000), reading('zqrt8_b', 1_000_000)], today: TODAY,
    }));
    expect(noAccounts.gap).toBeNull();
    for (const v of [VX4(), VX5(), noAccounts]) {
      expect(v.split).toBeNull();
      for (const p of v.points) expect('k401' in p).toBe(false);
    }
    const x11 = VX11();
    expect(x11.split).toEqual({ k401Cents: 1_000_000, otherCents: 500_000 });
    expect(x11.points.map((p) => [p.age, p.value, p.k401, p.other])).toEqual([
      [60, 15_000, 10_000, 5_000], [61, 16_800, 11_200, 5_600], [62, 18_816, 12_544, 6_272],
    ]);
  });
});

describe('RT8-U5 when the gap line is absent', () => {
  it('RT8-U5 no line with a null spend, no start, an unknown drawdown or no gap; with a gap the grid still has four cards', () => {
    const noSpend = view8(10_000_000, 1_000_000, { annualSpendCents: null });
    expect(noSpend.headlines).toHaveLength(3);
    expect(noSpend.gap).toBeNull();
    expect(noSpend.headlines.some((h) => h.note !== undefined)).toBe(false);
    const noStart = view8(null, null);
    expect(noStart.gap).toBeNull();
    expect(noStart.headlines[3].note).toBeUndefined();
    const huge = view8(4_000_000_000_000_000, 5_000_000_000_000_000, { birthYear: 2000, birthMonth: 1, growthBp: 2500 });
    expect(huge.headlines[3].value).toBe('—');
    expect(huge.gap).toBeNull();
    expect(huge.headlines[3].note).toBeUndefined();
    expect(VX3().headlines[3].note).toBeUndefined();
    expect(VX1().headlines).toHaveLength(4);
    expect(read(PAGE)).toContain("view.headlines.length === 4 ? 'mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4'");
  });
});

describe('RT8-U6 the chart source', () => {
  it('RT8-U6 stacked bands, an amber ReferenceArea labelled "Uncovered", the tooltip words, 12 px, 260 px, no fetch and no share product', () => {
    const src = strip(read(CHART));
    expect(src).toMatch(/stackId="split"/);
    expect(src).toContain('<ReferenceArea');
    expect(src).toContain("value: 'Uncovered'");
    for (const w of ['Other investments', '401k', 'Total']) expect(src).toContain(w);
    expect(src).toMatch(/value: 'Uncovered', position: 'insideTopLeft', fontSize: 12/);
    expect(src).toMatch(/<ResponsiveContainer width="100%" height=\{260\}/);
    expect(src).not.toContain('fetch(');
    expect(src).not.toContain('k401Share');
    expect(src).not.toMatch(/value \*/);
    expect(src).toMatch(/const UNCOVERED = '#d97706'/);
    const area = /<ReferenceArea[\s\S]*?\/>/.exec(src)?.[0] ?? '';
    expect(area).toContain('fill={UNCOVERED}');
    expect(area).not.toContain('LANDSCAPE_HEX');
    expect(area).not.toContain('OTHER');
  });
});

describe('RT8-U6 the "Uncovered" label only on a band wide enough for it (GATES A2-2)', () => {
  it('RT8-U6 a one-month gap on a long domain carries no label; X1 does; the boundary is 8% of the domain; the chart obeys gap.label', () => {
    expect(UNCOVERED_LABEL_MIN_SHARE).toBe(0.08);
    // One month at the start of a forty-year axis (60 to 100): a sliver, so the band is drawn bare.
    expect(uncoveredLabelFits({ from: 60, to: 60 + 1 / 12 }, [60, 100])).toBe(false);
    // X1: the band 725/12 to 62 on [60, 794/12] is about a quarter of the axis.
    expect(uncoveredLabelFits({ from: 725 / 12, to: 62 }, [60, 794 / 12])).toBe(true);
    expect(VX1().gap?.label).toBe(true);
    // Exactly 8% carries the label; just under does not. A zero-width domain never does.
    expect(uncoveredLabelFits({ from: 0, to: 8 }, [0, 100])).toBe(true);
    expect(uncoveredLabelFits({ from: 0, to: 7.99 }, [0, 100])).toBe(false);
    expect(uncoveredLabelFits({ from: 60, to: 60 }, [60, 60])).toBe(false);
    // The view gives a one-month gap on a long axis no label: 401k only, birth 1965-01 is age 61 years 11 months today, so
    // the retirement age is behind, the withdrawal age (62) is one month ahead, and the gap is [0, 1); the 401k then pays
    // for over twelve years, so the axis is far wider than the band.
    const sliver = view8(30_000_000, null, { birthYear: 1965, birthMonth: 1 });
    expect(sliver.gap).not.toBeNull();
    expect(sliver.gap!.to - sliver.gap!.from).toBeCloseTo(1 / 12, 10);
    expect(sliver.gap!.label).toBe(false);
    expect(sliver.headlines[3].note).toBeDefined(); // the card line still names the ages
    const src = strip(read(CHART));
    expect(src).toMatch(/label=\{gap\.label \? \{ value: 'Uncovered'/);
  });
});

describe('RT8-U7 the page source', () => {
  it('RT8-U7 the drawdown footnote names the order and keeps its words; the no-spend footnote keeps "no withdrawals"; the gap reaches the chart', () => {
    const page = read(PAGE).replace(/\s+/g, ' ');
    const note = /<p data-note="drawdown"[^>]*>([^<]*)<\/p>/.exec(page)?.[1] ?? '';
    for (const w of ['other investments', '401k', 'future dollars', 'today&apos;s dollars', 'no contributions', 'first-withdrawal age']) {
      expect(note).toContain(w);
    }
    expect(page).toContain('Growth only: no contributions and no withdrawals are included');
    expect(page).toMatch(/gap=\{view\.gap\}/);
    expect(page).toMatch(/\{h\.note \?/);
  });
});

describe('RT8-U8 which readings count where', () => {
  it('RT8-U8 a reading whose account is not among the choices is other investments; a 401k with no reading is not a zero', () => {
    expect(retirementPools([reading('zqrt8_k', 100_000), reading('zqrt8_gone', 200_000)], RT8_ACCOUNTS)).toEqual({ k401Cents: 100_000, otherCents: 200_000 });
    expect(retirementPools([reading('zqrt8_k', null), reading('zqrt8_b', 200_000)], RT8_ACCOUNTS)).toEqual({ k401Cents: null, otherCents: 200_000 });
    const gone = projection(buildRetirementView({
      settings: TWO, readings: [reading('zqrt8_k', 10_000_000), reading('zqrt8_gone', 1_000_000)], today: TODAY, accounts: RT8_ACCOUNTS,
    }));
    expect(gone).toEqual(VX1());
    // A 401k with no reading beside a positive other is X5's single pool, the same as linking the other account alone.
    const x5 = VX5();
    const alone = projection(buildRetirementView({
      settings: { ...TWO, withdrawalAge: 65 }, readings: [reading('zqrt8_b', 600_000)], today: TODAY, accounts: RT8_ACCOUNTS,
    }));
    expect(x5.points).toEqual(alone.points);
    expect(x5.headlines.slice(1)).toEqual(alone.headlines.slice(1));
    expect(joined(x5)).toBe('Lasts until age 60');
    expect(x5.gap).toBeNull();
    expect(x5.notices).toEqual(["Today's value is not counting 1 account with no balance yet."]);
  });
});

describe('RT8-U9 the 401k test is RT5\'s', () => {
  it('RT8-U9 401k, 401K, 401(k) and " 401 k " are a 401k; null, brokerage, ira, 403b and stock plan are not', () => {
    for (const s of ['401k', '401K', '401(k)', ' 401 k ']) expect(isFourOhOneK(s), s).toBe(true);
    for (const s of [null, 'brokerage', 'ira', '403b', 'stock plan']) expect(isFourOhOneK(s), String(s)).toBe(false);
  });
});
