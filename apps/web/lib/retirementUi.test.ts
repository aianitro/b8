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
  retirementSplit,
  formatCents,
  formatRate,
  milestoneText,
  retirementDrawdownFormValues,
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
    // The RT1 subtitle and footnote, verbatim, in the `drawdown === null` branch.
    expect(page).toContain("Growing at {view.rateText} a year from today&apos;s balance.");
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
    // The page draws the line only when it exists.
    expect(strip(read(PAGE))).toMatch(/view\.drawdown !== null \? \([\s\S]*?\{view\.drawdown\.spendText\}/);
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
    expect(s).toEqual({ k401Share: 0.3 });
    expect(retirementSplit([reading('zqrt1_a', 100_000), reading('zqrt1_b', null), reading('zqrt1_c', 100_000)], ACCOUNTS)).toEqual({ k401Share: 0.5 });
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
    expect(v.split).toEqual({ k401Share: 0.25 });
    expect(projection(buildRetirementView({ settings: SETTINGS, readings: [reading('zqrt1_a', 100_000)], today: TODAY })).split).toBeNull();
    const page = strip(read(PAGE));
    expect(page).toMatch(/accounts: data\.accounts/);
    expect(page).toMatch(/split=\{view\.split\}/);
    const chart = strip(read(CHART));
    expect(chart).toMatch(/stackId="split"/);
    expect(chart).toContain('Other investments');
  });
});
