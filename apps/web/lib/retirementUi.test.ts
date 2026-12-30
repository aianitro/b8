// RT1 — the retirement page and its form, by source and by static render (RT1-U1 to RT1-U9), in the style of
// `fareWatchUi.test.ts`: no browser and no jsdom. The view logic (`lib/retirementView.ts`) is tested as pure functions; the
// form is rendered with `renderToStaticMarkup`; the chart and the page are read as source. What the page does at 1440 and 390
// px in a real browser is the scratch harness's (EVIDENCE.md).
//
// EVERYTHING IS FABRICATED: `ZQRT1` account ids and names, round cents, literal dates.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { RetirementReading, RetirementSettings } from '@b8/contracts/retirement';
import { buildRetirementView, formatCents, formatRate, milestoneText, retirementFormValues, type RetirementView } from './retirementView';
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
  birthYear: 1980, birthMonth: 6, retirementAge: 60, withdrawalAge: 65, growthBp: 700, accountIds: ['zqrt1_a', 'zqrt1_b', 'zqrt1_c'],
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

  it('RT1-U1 has exactly two ReferenceLines, labelled "Retire" and "401k withdrawals", and never fetches', () => {
    expect(src.match(/<ReferenceLine\b/g)).toHaveLength(2);
    expect(src).toMatch(/<ReferenceLine[^>]*value: 'Retire'/);
    expect(src).toMatch(/<ReferenceLine[^>]*value: '401k withdrawals'/);
    expect(src).not.toContain('fetch(');
  });

  it('RT1-U1 the marker ages come from the stored settings, so other ages move the markers', () => {
    const v = projection(buildRetirementView({ settings: { ...SETTINGS, retirementAge: 58, withdrawalAge: 62 }, readings: [reading('zqrt1_a', 100_000)], today: TODAY }));
    expect(v.markers).toEqual([{ age: 58, label: 'Retire' }, { age: 62, label: '401k withdrawals' }]);
    expect(v.headlines.map((h) => h.title)).toEqual(['Today', 'At 58', 'At 62']);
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
  it('RT1-U4 a null start renders "—" in all three headline slots and no series', () => {
    for (const readings of [[], [reading('zqrt1_a', null)]]) {
      const v = projection(buildRetirementView({ settings: SETTINGS, readings, today: TODAY }));
      expect(v.headlines.map((h) => h.value)).toEqual(['—', '—', '—']);
      expect(v.points).toEqual([]);
      expect(v.markers).toEqual([]);
    }
  });

  it('RT1-U4 the page names which of the two reasons applies, and a zero start is a figure, not "—"', () => {
    const none = projection(buildRetirementView({ settings: { ...SETTINGS, accountIds: [] }, readings: [], today: TODAY }));
    expect(none.notices.join(' ')).toMatch(/No retirement account is linked yet/);
    const unread = projection(buildRetirementView({ settings: SETTINGS, readings: [reading('zqrt1_a', null)], today: TODAY }));
    expect(unread.notices.join(' ')).toMatch(/None of the linked accounts has a balance yet/);
    const zero = projection(buildRetirementView({ settings: SETTINGS, readings: [reading('zqrt1_a', 0)], today: TODAY }));
    expect(zero.headlines.map((h) => h.value)).toEqual([formatCents(0), formatCents(0), formatCents(0)]);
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
    expect(v.headlines[2].value).not.toBe('Reached');
    expect(v.markers.map((m) => m.label)).toEqual(['401k withdrawals']);
    const both = projection(buildRetirementView({
      settings: { ...SETTINGS, birthYear: 1960, birthMonth: 1 }, readings: [reading('zqrt1_a', 100_000)], today: TODAY,
    }));
    expect(both.headlines.map((h) => h.value)).toEqual([formatCents(100_000), 'Reached', 'Reached']);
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
  it('RT1-U11 the three slots are today, at the retirement age and at the withdrawal age, from the projection\'s own cents', () => {
    const v = projection(buildRetirementView({
      settings: { ...SETTINGS, birthYear: 1967, birthMonth: 6, retirementAge: 60, withdrawalAge: 61 }, readings: [reading('zqrt1_a', 10_000_000)], today: TODAY,
    }));
    expect(v.headlines).toEqual([
      { title: 'Today', value: formatCents(10_000_000), sub: 'Age 59 years 6 months' },
      { title: 'At 60', value: formatCents(10_344_080), sub: 'June 2027' },
      { title: 'At 61', value: formatCents(11_068_166), sub: 'June 2028' },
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
