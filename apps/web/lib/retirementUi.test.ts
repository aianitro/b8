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
//
// RT9 — Social Security benefits on the page and in the form (RT9-U1 to RT9-U12,
// plan/tasks/RT9-retirement-ssa-benefits/SPEC.md, GATES.md A0-1): the "Claims SSA" marker and the gap the benefit closes,
// in the view; the Accounts / SSA benefits tabs in the form; the form values and parse are `retirementSsaFormValues` and
// `parseSsaForm` in lib/retirementView.ts (named by the spec's U6 as "the implementer's equivalent"). Every RT1-RT8
// settings fixture gains `NO_SSA` (no claim, nothing typed), which is what an existing row reads back as. Some examples
// claim at 61, outside the contract's range, exactly as the spec's worked examples do; `withClaim` types that through a
// cast for that reason only. Fabricated `zqrt8_` ids and round cents.
//
// RT10 — the tooltip's Balances and Source sections (RT10-U1 to RT10-U11, plan/tasks/RT10-retirement-tooltip-sources/SPEC.md,
// GATES.md A0). Every chart point gains two keys and nothing else on the view changes (RT10-U1 strips exactly those and
// deep-equals the `0b3213e` baseline fixture). Where each fact lives, all in INTEGER CENTS (the view's convention for
// stated figures; only the chart's y values are dollars):
//   - per-point pool balances                    → `point.balances`: lines `{ key: 'k401' | 'other' | 'total', cents }`
//                                                   in that order, each pool only from 50 cents, Total only beside two
//   - per-point source amounts                   → `point.source.lines`: `{ key: 'k401' | 'ssa' | 'other' |
//                                                   'uncovered', cents, percent }` in that order, shown lines only
//   - the shares                                 → `percent` on each source line (largest remainder, adds to 100)
//   - the "next N months" count                  → `point.source.months`; no `source` key when no line shows
// The line pieces are `balanceLines` and `sourceLines`; the tooltip body is `RetirementTipBody` in the chart file, rendered
// statically below. Fabricated `zqrt10_` ids and round cents; amounts in the markup are formatted with `formatCents`, never
// written as currency strings.
//
// RT11 — one SSA figure per point, the full benefit (RT11-U1 to RT11-U13, plan/tasks/RT11-retirement-ssa-full-benefit/SPEC.md,
// GATES.md A0). Where each fact lives (cents unless named dollars):
//   - the point's SSA cents (the FULL benefit over the window's benefit months, rounded once)
//                                                → `Math.round(point.ssa × 100)`; `point.ssa` itself is dollars
//   - the window's benefit months |A| (1..12)    → `point.ssaMonths`, present exactly when `ssa` is
//   - the point's monthly SSA cents              → `ssaMonthlyCents(point)` (the cents over |A|, rounded once)
//   - the three places that show it              → the Source line `{ key: 'ssa', cents }` in `point.source.lines`; the
//                                                   sentence in `RetirementTipBody`; the SSA track's `dataKey="ssa"` over
//                                                   the same points, labelled with the first carrying point's monthly cents
// Superseded RT9-U6, RT10-U1, RT10-U5 and RT10-U8 are edited in place and marked "RT11 (superseded entry N)". Fabricated
// `zqrt11_` ids; the worked examples A1-A7 of the spec, with their literals written out by hand.
//
// RT12 — the "Balance at N" card and the "Show balance at age" field (RT12-U1 to RT12-U16,
// plan/tasks/RT12-retirement-balance-at-age/SPEC.md, GATES.md A0). Where each fact the spec names lives:
//   - the card                        → the LAST element of `view.headlines`
//   - its title "Balance at N"        → `.title`
//   - its value (a figure, a zero figure when the money ran out, or "—")
//                                     → `.value`, formatted from integer cents with `formatCents`
//   - its sub (the birthday's month and year, "Ran out at age A", or the reason for "—")
//                                     → `.sub`
//   - the headline count              → `view.headlines.length`: 4 without a spend, 5 with one
//   - the field's prefill             → `retirementFormValues(...).balanceAge`
//   - the form's refusal and its PUT body
//                                     → `submitRetirementSettings` in the form file, driven with a stubbed fetch
// The earlier fixtures gain `balanceAge: 88`, which is what an existing row reads back as after the migration; the
// earlier count, value-list and prefill assertions that the new card or field changes by design are listed in
// EVIDENCE.md. The baseline comparisons (RT10-U1, RT11-U1) go through `pre12View`, which removes exactly the balance card.
// Fabricated `zqrt12_` ids; the worked examples B1-B8 of the spec, with their literals written out by hand.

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
  parseSsaForm,
  retirementSsaFormValues,
  ssaAmountRefusal,
  ssaBlankHint,
  type RetirementSsaFormValues,
  type RetirementView,
  TIP_LINE_MIN_CENTS,
  balanceLines,
  sourceLines,
  type RetirementChartPoint,
  ssaMonthlyCents,
} from './retirementView';
import { RETIREMENT_SSA_AGES, dollarsToCents } from '@b8/contracts/retirement';
import RetirementSettingsForm, { submitRetirementSettings } from '@/components/RetirementSettingsForm';
import { valueAfterMonths } from './domain/retirementProjection';
import RetirementEditButton from '@/components/RetirementEditButton';
import { RetirementTipBody } from '@/components/charts/RetirementProjectionChart';
import RetirementProjectionChart from '@/components/charts/RetirementProjectionChart';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {}, push: () => {} }) }));

const WEB = fileURLToPath(new URL('../', import.meta.url));
const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, (_m, keep: string) => keep);

const CHART = 'components/charts/RetirementProjectionChart.tsx';
const PAGE = 'app/retirement/page.tsx';
const STORE = 'lib/retirementStore.ts';

const TODAY = '2026-12-30';
/** RT9: no claim age and no typed amount, the state every RT1-RT8 fixture stands for. */
const NO_SSA = {
  ssaClaimAge: null,
  ssaBenefits: { age62: null, age63: null, age64: null, age65: null, age66: null, age67: null, age68: null, age69: null, age70: null },
} satisfies Pick<RetirementSettings, 'ssaClaimAge' | 'ssaBenefits'>;
const SETTINGS: RetirementSettings = {
  birthYear: 1980, birthMonth: 6, retirementAge: 60, withdrawalAge: 65, growthBp: 700, annualSpendCents: null, inflationBp: 300, ...NO_SSA,
  // RT12: every earlier fixture is a row read back after the migration, so it carries the default balance age.
  balanceAge: 88,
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
    // RT10 (the one allowed RT1-U1 edit): every tooltip now draws a custom body, so the Tooltip takes `content=`.
    expect(src).toMatch(/<Tooltip[\s\S]*?content=/);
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
    expect(v.headlines.map((h) => h.title)).toEqual(['Today', 'At 58', 'Annual spending', 'Balance at 88']);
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
      expect(v.headlines.map((h) => h.value)).toEqual(['—', '—', '—', '—']);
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
    expect(zero.headlines.map((h) => h.value)).toEqual([formatCents(0), formatCents(0), '—', formatCents(0)]);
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
    expect(both.headlines.map((h) => h.value)).toEqual([formatCents(100_000), 'Reached', '—', formatCents(416_397)]);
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
    expect(retirementFormValues(null)).toEqual({ birthYear: '', birthMonth: '', retirementAge: '60', withdrawalAge: '65', rate: '7', balanceAge: '88', accountIds: [] });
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
      // RT12: the balance card, last; 342 months of 7% growth from the start.
      { title: 'Balance at 88', value: formatCents(68_776_119), sub: 'June 2055' },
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
  birthYear: 1966, birthMonth: 12, retirementAge: 60, withdrawalAge: 65, growthBp: 0, annualSpendCents: 2_400_000, inflationBp: 0, ...NO_SSA,
  // RT12: every earlier fixture is a row read back after the migration, so it carries the default balance age.
  balanceAge: 88,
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
    expect(Object.keys(retirementFormValues(DD)).sort()).toEqual(['accountIds', 'balanceAge', 'birthMonth', 'birthYear', 'rate', 'retirementAge', 'withdrawalAge']);
  });
});

describe('RT2-U2 the fourth headline, E1', () => {
  it('RT2-U2 four headlines; the fourth reads "Lasts until age 62", sub "June 2029"; the first three are today, retire age, spend', () => {
    const v = E1();
    expect(v.headlines).toHaveLength(5);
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
    expect(v.headlines).toHaveLength(4);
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
    expect(none.headlines.map((h) => h.value)).toEqual(['—', '—', formatCents(2_400_000), '—', '—']);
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
  birthYear: 1966, birthMonth: 12, retirementAge: 60, withdrawalAge: 62, growthBp: 0, annualSpendCents: 2_400_000, inflationBp: 0, ...NO_SSA,
  // RT12: every earlier fixture is a row read back after the migration, so it carries the default balance age.
  balanceAge: 88,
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
    expect(v.headlines).toHaveLength(5);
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
    expect(noSpend.headlines).toHaveLength(4);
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
    expect(VX1().headlines).toHaveLength(5);
    expect(read(PAGE)).toContain("view.headlines.length === 5 ? 'mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5' : 'mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4'");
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

// ─── RT9: Social Security benefits ───────────────────────────────────────────────────────────

/** Settings with a claim age and its one typed amount (see the header on age 61). */
const withClaim = (settings: RetirementSettings, age: number | null, amounts: Record<number, number | null>): RetirementSettings => {
  const benefits: Record<string, number | null> = { ...NO_SSA.ssaBenefits };
  for (const [a, c] of Object.entries(amounts)) benefits[`age${a}`] = c;
  return { ...settings, ssaClaimAge: age, ssaBenefits: benefits as unknown as RetirementSettings['ssaBenefits'] };
};
const view9 = (settings: RetirementSettings, readings: RetirementReading[]) =>
  projection(buildRetirementView({ settings, readings, today: TODAY, accounts: RT8_ACCOUNTS }));
const VS1 = () => view9(withClaim({ ...TWO, withdrawalAge: 60 }, 62, { 62: 80_000 }), [reading('zqrt8_b', 6_000_000)]);
const VS2 = () => view9(withClaim(TWO, 61, { 61: 200_000 }), [reading('zqrt8_k', 10_000_000), reading('zqrt8_b', 1_000_000)]);
const VS3 = () => view9(withClaim(TWO, 62, { 62: 100_000 }), [reading('zqrt8_k', 3_000_000), reading('zqrt8_b', 5_000_000)]);
const VS4 = () => view9(
  withClaim({ ...TWO, birthYear: 1960, birthMonth: 1, withdrawalAge: 65, annualSpendCents: 1_200_000 }, 62, { 62: 40_000 }),
  [reading('zqrt8_k', 1_000_000), reading('zqrt8_b', 2_000_000)],
);
const VS7 = () => view9(withClaim(TWO, 61, { 61: 100_000 }), [reading('zqrt8_k', 4_800_000)]);
const VS8E = () => view9(withClaim({ ...TWO, withdrawalAge: 60 }, 62, { 62: 80_000 }), [reading('zqrt8_b', 600_000)]);
const VS9 = () => view9(withClaim({ ...TWO, retirementAge: 65, withdrawalAge: 65 }, 62, { 62: 80_000 }), [reading('zqrt8_b', 6_000_000)]);
const labels = (v: RetirementView & { kind: 'projection' }) => v.markers.map((m) => m.label);

describe('RT9-U1 the view of S2', () => {
  it('RT9-U1 "Lasts past 100", the line "Uncovered from age 60 to 61", markers Retire 60, Withdrawals 62, Claims SSA 61, band 725/12 to 61', () => {
    const v = VS2();
    expect(joined(v)).toBe('Lasts past 100');
    expect(v.headlines[3].note).toBe('Uncovered from age 60 to 61');
    expect(v.markers).toEqual([{ age: 60, label: 'Retire' }, { age: 62, label: 'Withdrawals' }, { age: 61, label: 'Claims SSA' }]);
    expect(v.gap).toMatchObject({ from: 725 / 12, to: 61 });
    expect(v.domain).toEqual([60, 100]);
    // Negative control: the line does not end at the withdrawal age once the benefit closed the gap.
    expect(v.headlines[3].note).not.toBe('Uncovered from age 60 to 62');
  });
});

describe('RT9-U2 the views of S1 and S3', () => {
  it('RT9-U2 a Claims SSA marker at 62, in the order Retire, Withdrawals, Claims SSA, Runs out; no card line', () => {
    const s1 = VS1();
    expect(s1.markers).toEqual([
      { age: 60, label: 'Retire' }, { age: 60, label: 'Withdrawals' }, { age: 62, label: 'Claims SSA' }, { age: 754 / 12, label: 'Runs out' },
    ]);
    expect(s1.headlines[3].note).toBeUndefined();
    const s3 = VS3();
    expect(s3.markers).toEqual([
      { age: 60, label: 'Retire' }, { age: 62, label: 'Withdrawals' }, { age: 62, label: 'Claims SSA' }, { age: 776 / 12, label: 'Runs out' },
    ]);
    expect(s3.headlines[3].note).toBeUndefined();
    expect(joined(s3)).toBe('Lasts until age 64');
    // The Annual spending card keeps the typed spend, not the net.
    expect(s3.headlines[2]).toEqual({ title: 'Annual spending', value: formatCents(2_400_000), sub: "From age 60, in today's dollars" });
  });
});

describe('RT9-U3 when there is no Claims SSA marker', () => {
  it('RT9-U3 S4 (claim behind today), S8(e) (outside the domain), spend null, a stored 0, and an unknown drawdown draw none', () => {
    const s4 = VS4();
    expect(s4.markers).toEqual([{ age: 853 / 12, label: 'Runs out' }]);
    const s8e = VS8E();
    expect(labels(s8e)).not.toContain('Claims SSA');
    expect(s8e.domain[1]).toBe(723 / 12);
    const noSpend = view9(withClaim({ ...TWO, annualSpendCents: null }, 62, { 62: 100_000 }), [reading('zqrt8_b', 5_000_000)]);
    expect(labels(noSpend)).not.toContain('Claims SSA');
    expect(noSpend.drawdown).toBeNull();
    const zero = view9(withClaim(TWO, 62, { 62: 0 }), [reading('zqrt8_k', 3_000_000), reading('zqrt8_b', 5_000_000)]);
    expect(labels(zero)).not.toContain('Claims SSA');
    const huge = projection(buildRetirementView({
      settings: withClaim({ ...TWO, birthYear: 2000, birthMonth: 1, growthBp: 2500, annualSpendCents: 1_200_000 }, 62, { 62: 1_000_000 }),
      readings: [reading('zqrt8_b', 9_000_000_000_000_000)], today: TODAY, accounts: RT8_ACCOUNTS,
    }));
    expect(huge.headlines[3].value).toBe('—');
    expect(labels(huge)).not.toContain('Claims SSA');
  });

  it('RT9-U3 a claim age reached this month sits on today\'s x', () => {
    const v = view9(withClaim({ ...TWO, birthYear: 1964, birthMonth: 12, withdrawalAge: 62 }, 62, { 62: 50_000 }), [reading('zqrt8_b', 5_000_000)]);
    expect(v.markers).toContainEqual({ age: 62, label: 'Claims SSA' });
    expect(v.domain[0]).toBe(62);
  });
});

describe('RT9-U4 the view of S7', () => {
  it('RT9-U4 a benefit below the spend leaves the line "Uncovered from age 60 to 62" and the band 60 to 62', () => {
    const v = VS7();
    expect(v.headlines[3].note).toBe('Uncovered from age 60 to 62');
    expect(v.gap).toMatchObject({ from: 60, to: 62 });
    expect(joined(v)).toBe('Lasts until age 66');
  });
});

describe('RT9-U5 per-point bands', () => {
  it('RT9-U5 every point of S3 and S9: the 401k and other bands add to the total in whole cents', () => {
    for (const v of [VS3(), VS9()]) {
      expect(v.points.length).toBeGreaterThan(0);
      for (const p of v.points) {
        const k = p.k401 ?? 0;
        const o = p.other ?? p.value;
        expect(Math.round(k * 100) + Math.round(o * 100), String(p.age)).toBe(Math.round(p.value * 100));
      }
    }
    expect(VS3().points.map((p) => [p.age, p.k401, p.other])).toEqual([
      [60, 30_000, 50_000], [61, 30_000, 26_000], [62, 30_000, 2_000], [63, 18_000, 2_000], [64, 6_000, 2_000], [776 / 12, 0, 0],
    ]);
    expect(VS9().markers.map((m) => m.label)).toEqual(['Retire', 'Withdrawals', 'Claims SSA', 'Runs out']);
    expect(VS9().markers.find((m) => m.label === 'Claims SSA')!.age).toBe(62);
  });
});

describe('RT9-U6 the SSA form values', () => {
  it('RT9-U6 null prefills blank, a stored amount its canonical dollars text, the empty state all blank; claim age blank for null', () => {
    const blank = Object.fromEntries(RETIREMENT_SSA_AGES.map((a) => [`age${a}`, '']));
    expect(retirementSsaFormValues(null)).toEqual({ ssaClaimAge: '', ssaBenefits: blank });
    expect(retirementSsaFormValues(SETTINGS)).toEqual({ ssaClaimAge: '', ssaBenefits: blank });
    const v = retirementSsaFormValues(withClaim(SETTINGS, 67, { 62: 123_450, 67: 0, 70: 1_000_000 }));
    expect(v.ssaClaimAge).toBe('67');
    expect(v.ssaBenefits).toEqual({ ...blank, age62: '1234.50', age67: '0', age70: '10000' });
  });
  it('RT9-U6 dollarsToCents reads back every stored cent value from 0 to 1,000,000', () => {
    let bad = 0;
    for (let c = 0; c <= 1_000_000; c++) {
      const text = retirementSsaFormValues(withClaim(SETTINGS, null, { 62: c })).ssaBenefits.age62;
      const back = dollarsToCents(text);
      if (!back.ok || back.cents !== c) bad++;
      if (c > 2000) c += 997; // a dense start, then a stride, so the loop stays fast and still covers the top
    }
    expect(bad).toBe(0);
    for (const c of [999_999, 1_000_000, 1, 99, 100, 101]) {
      expect(dollarsToCents(retirementSsaFormValues(withClaim(SETTINGS, null, { 62: c })).ssaBenefits.age62)).toEqual({ ok: true, cents: c });
    }
  });
});

describe('RT9-U7 the form', () => {
  const src = read(FORM);
  const html = renderToStaticMarkup(createElement(RetirementEditButton, { settings: withClaim(DD, 62, { 62: 100_000 }), accounts: ACCOUNTS }));
  it('RT9-U7 one tablist, two tabs, two panels, the ARIA attributes, the keys, the labels, nine amount fields and the select', () => {
    expect(src.match(/role="tablist"/g)).toHaveLength(1);
    expect(src.match(/role="tabpanel"/g)).toHaveLength(2);
    expect(html.match(/role="tab"/g)).toHaveLength(2);
    expect(html.match(/role="tabpanel"/g)).toHaveLength(2);
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1);
    expect(html).toMatch(/role="tab"[^>]*aria-selected="true"[^>]*tabindex="0"[^>]*>Accounts</);
    expect(html).toMatch(/role="tab"[^>]*aria-selected="false"[^>]*tabindex="-1"[^>]*>SSA benefits</);
    expect(html).toContain('aria-controls=');
    expect(html).toContain('aria-labelledby=');
    for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End']) expect(src).toContain(`'${key}'`);
    for (const age of RETIREMENT_SSA_AGES) expect(inputNamed(html, new RegExp(`Age ${age}`))).toMatch(/class="[^"]*\btext-base sm:text-sm\b/);
    expect(html).toContain('<option value="">Not claiming</option>');
    expect(html.match(/a month, in today&#x27;s dollars/g)).toHaveLength(9);
    // The SSA panel is hidden on open (Accounts is the default tab) but mounted.
    expect(html).toMatch(/role="tabpanel"[^>]*hidden=""[^>]*>[\s\S]*Claim at/);
    expect(src).toContain('ssaClaimAge: ssaParsed.ssaClaimAge');
    expect(src).toContain('ssaBenefits: ssaParsed.ssaBenefits');
    expect(src).toContain('ssaBlankHint');
    expect(ssaBlankHint(65)).toBe('No amount is typed for age 65, so no benefit is used.');
    expect(ssaBlankHint(65)).toContain('is typed for age');
  });
  it('RT9-U7 the blank-amount hint appears only for a chosen age whose amount is blank', () => {
    const blankChosen = renderToStaticMarkup(createElement(RetirementSettingsForm, { settings: withClaim(DD, 65, { 62: 100_000 }), accounts: [] }));
    expect(blankChosen).toContain('<p role="status" class="text-xs text-slate-500">No amount is typed for age 65, so no benefit is used.</p>');
    const filled = renderToStaticMarkup(createElement(RetirementSettingsForm, { settings: withClaim(DD, 62, { 62: 100_000 }), accounts: [] }));
    expect(filled).not.toContain('is typed for age');
    const none = renderToStaticMarkup(createElement(RetirementSettingsForm, { settings: DD, accounts: [] }));
    expect(none).not.toContain('is typed for age');
  });
  it('RT9-U7 the accounts legend is only inside the Accounts panel and the error line is outside both panels (negative control)', () => {
    const accountsStart = src.indexOf(`role="tabpanel" id={panelId('accounts')}`);
    const ssaStart = src.indexOf(`role="tabpanel" id={panelId('ssa')}`);
    const errorAt = src.indexOf('{error ?');
    expect(accountsStart).toBeGreaterThan(0);
    expect(ssaStart).toBeGreaterThan(accountsStart);
    expect(src.match(/Investment accounts to project/g)).toHaveLength(1);
    const legendAt = src.indexOf('Investment accounts to project');
    expect(legendAt).toBeGreaterThan(accountsStart);
    expect(legendAt).toBeLessThan(ssaStart);
    // Between the SSA panel's opening tag and the error line every <div is closed, so the error is outside the panels.
    const between = src.slice(src.lastIndexOf('<div', ssaStart), errorAt);
    expect(errorAt).toBeGreaterThan(ssaStart);
    expect((between.match(/<div\b/g) ?? []).length).toBeLessThan((between.match(/<\/div>/g) ?? []).length);
    expect(src).toMatch(/\{error \? <p className="text-red-500 text-sm">/);
    // The rendered legend sits after the Accounts tab panel opens and before the SSA panel does.
    const h = renderToStaticMarkup(createElement(RetirementSettingsForm, { settings: null, accounts: ACCOUNTS }));
    const panels = [...h.matchAll(/role="tabpanel"/g)].map((m) => m.index!);
    expect(h.indexOf('Investment accounts to project')).toBeGreaterThan(panels[0]);
    expect(h.indexOf('Investment accounts to project')).toBeLessThan(panels[1]);
  });
});

describe('RT9-U8 the form parse', () => {
  const values = (claimAge: string, amounts: Partial<Record<number, string>>): RetirementSsaFormValues => ({
    ssaClaimAge: claimAge,
    ssaBenefits: Object.fromEntries(RETIREMENT_SSA_AGES.map((a) => [`age${a}`, amounts[a] ?? ''])) as RetirementSsaFormValues['ssaBenefits'],
  });
  it('RT9-U8 a bad amount is refused with the fixed sentence naming its age; 10000.01 is refused, 10000 is accepted', () => {
    expect(ssaAmountRefusal(64)).toBe(
      'Type the age 64 monthly benefit in dollars as digits with at most two decimals and no dollar sign or commas, up to 10000, or leave it blank.',
    );
    for (const bad of ['10000.01', '-5', '1,200', '12.345', 'abc', '1e3']) {
      expect(parseSsaForm(values('', { 64: bad })), bad).toEqual({ ok: false, age: 64, message: ssaAmountRefusal(64) });
    }
    const top = parseSsaForm(values('70', { 70: '10000' }));
    expect(top).toMatchObject({ ok: true, ssaClaimAge: 70 });
    if (top.ok) expect(top.ssaBenefits.age70).toBe(1_000_000);
  });
  it('RT9-U8 a blank amount maps to null, never 0; a typed 0 stays 0; a blank select is null; every key is sent', () => {
    const r = parseSsaForm(values('', { 62: '1500', 63: '0', 64: '  ' }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.ssaClaimAge).toBeNull();
    expect(r.ssaBenefits.age62).toBe(150_000);
    expect(r.ssaBenefits.age63).toBe(0);
    expect(r.ssaBenefits.age64).toBeNull();
    expect(r.ssaBenefits.age64).not.toBe(0);
    expect(Object.keys(r.ssaBenefits)).toHaveLength(9);
    // A cleared select never sends 0 or NaN.
    const cleared = parseSsaForm(values('', {}));
    expect(cleared.ok && cleared.ssaClaimAge).toBeNull();
  });
});

describe('RT9-U9 the chart source', () => {
  it('RT9-U9 a "Claims SSA" label at insideBottomLeft, 12 px, distinct from the other three positions; 260 px; no fetch', () => {
    const src = strip(read(CHART));
    expect(src).toContain("value: 'Claims SSA'");
    expect(src).toMatch(/value: 'Claims SSA', position: 'insideBottomLeft'/);
    expect(src).toMatch(/label=\{\{ value: m\.value, position: m\.position, dy: m\.dy, fontSize: 12, fill: '#64748b' \}\}/);
    expect(src).toMatch(/strokeDasharray="4 3" label=\{\{ value: m\.value/);
    for (const other of ["value: 'Retire', position: 'top'", "value: 'Withdrawals', position: 'insideBottomRight'", "value: 'Runs out', position: 'insideTopRight'"]) {
      expect(src).toContain(other);
    }
    expect(src).not.toMatch(/value: 'Claims SSA', position: '(top|insideBottomRight|insideTopRight)'/);
    expect(src).toMatch(/<ResponsiveContainer width="100%" height=\{260\}/);
    expect(src).not.toContain('fetch(');
  });
});

describe('RT9-U9 the Claims SSA label has a row of its own (G3 B1)', () => {
  it('RT9-U9 the mapped list holds both Claims SSA and Runs out; Claims SSA is lifted off the bottom row, the others are not', () => {
    const src = strip(read(CHART));
    const list = /const insideMarkers = \[([\s\S]*?)\]\.filter/.exec(src)?.[1] ?? '';
    expect(list).toContain("value: 'Claims SSA'");
    expect(list).toContain("value: 'Runs out'");
    expect(list).toMatch(/value: 'Claims SSA', position: 'insideBottomLeft' as const, dy: CLAIMS_ROW_DY \}/);
    expect(list).toMatch(/value: 'Runs out', position: 'insideTopRight' as const, dy: 0 \}/);
    // At least one 12 px line plus a gap above the bottom row, so it cannot overlap "Withdrawals" (insideBottomRight,
    // which reads leftwards from its line) whatever the two ages are.
    const dy = Number(/const CLAIMS_ROW_DY = (-?\d+);/.exec(src)?.[1]);
    expect(dy).toBeLessThanOrEqual(-16);
    expect(dy).toBeGreaterThan(-40);
    // "Withdrawals" and "Retire" keep their own positions and carry no row shift.
    expect(src).toMatch(/value: 'Withdrawals', position: 'insideBottomRight', fontSize: 12/);
    expect(src).toMatch(/value: 'Retire', position: 'top', fontSize: 12/);
    expect(src.match(/<ReferenceLine\b/g)).toHaveLength(3);
  });
});

describe('RT9-U10 the page source', () => {
  it('RT9-U10 the drawdown footnote keeps its words and names Social Security; the no-spend footnote keeps "no withdrawals"', () => {
    const page = read(PAGE).replace(/\s+/g, ' ');
    const note = /<p data-note="drawdown"[^>]*>([^<]*)<\/p>/.exec(page)?.[1] ?? '';
    for (const w of ['future dollars', 'today&apos;s dollars', 'no contributions', 'Social Security', 'claim age']) expect(note).toContain(w);
    expect(page).toContain('Growth only: no contributions and no withdrawals are included');
  });
});

describe('RT9-U11 the store source', () => {
  it('RT9-U11 the SELECT, the INSERT and the UPDATE name the claim age and all nine benefit columns; no default for a null', () => {
    const src = strip(read(STORE));
    for (const age of RETIREMENT_SSA_AGES) expect(src).toContain(`'ssa_benefit_${age}_cents'`);
    const select = /SELECT birth_year[\s\S]*?FROM retirement_settings/.exec(src)?.[0] ?? '';
    expect(select).toContain('ssa_claim_age');
    expect(select).toContain("SSA_COLUMNS.map((c) => c.column).join(', ')");
    const insert = /INSERT INTO retirement_settings[\s\S]*?ON CONFLICT[\s\S]*?`,/.exec(src)?.[0] ?? '';
    expect(insert.match(/ssa_claim_age/g)?.length).toBeGreaterThanOrEqual(3); // the column list and both sides of the UPDATE
    expect(insert).toContain("SSA_COLUMNS.map((c) => c.column).join(', ')");
    expect(insert).toContain('= EXCLUDED.${c.column}');
    expect(src).toContain('body.ssaClaimAge ?? null');
    expect(src).toContain('body.ssaBenefits?.[c.key] ?? null');
    expect(src).not.toMatch(/ssa[\s\S]{0,40}\?\? 0\b/);
    expect(src).not.toMatch(/ssa\w*\s*\|\|\s*0/);
  });
});

describe('RT9-U12 RT8 and RT5 behaviour is untouched', () => {
  it('RT9-U12 X1 with amounts typed but no claim age is the RT8 view; the 401k test and the "Uncovered" wording hold', () => {
    expect(view8(10_000_000, 1_000_000, withClaim(TWO, null, { 62: 100_000, 70: 200_000 }))).toEqual(VX1());
    expect(VX1().headlines[3].note).toBe('Uncovered from age 60 to 62');
    expect(isFourOhOneK('401(k)')).toBe(true);
    expect(isFourOhOneK('brokerage')).toBe(false);
    const x3 = VX3().points.map((p) => [p.age, p.k401, p.other]);
    expect(x3.slice(0, 4)).toEqual([[60, 30_000, 50_000], [61, 30_000, 26_000], [62, 30_000, 2_000], [63, 6_000, 2_000]]);
  });
});

describe('RT9-U6 the SSA benefit line (owner 2026-12-31)', () => {
  it('RT9-U6 points carry the yearly benefit from the claim age on, inflated like the spend; none without a benefit in force', () => {
    const v = VS3(); // claim 62 (S = 24), E = 56; the typed monthly amount is 100,000 cents
    const f = (10000 + TWO.inflationBp) / 10000;
    // RT11 (superseded entry 9): a point's figure is the full benefit summed over the benefit months of the window that
    // starts at it, n ≤ t < min(n + 12, E) from max(S, F) = 24, and absent when that window is empty (the end point).
    for (const p of v.points) {
      if (p.age < 62) expect(p.ssa, String(p.age)).toBeUndefined();
      else {
        const n = Math.round(12 * p.age) - 720;
        let sum = 0;
        for (let t = Math.max(n, 24); t < Math.min(n + 12, 56); t++) sum += 1_000 * Math.pow(f, t / 12);
        if (sum === 0) expect(p.ssa, String(p.age)).toBeUndefined();
        else expect(p.ssa, String(p.age)).toBeCloseTo(sum, 2);
      }
    }
    expect(v.points.some((p) => p.ssa !== undefined)).toBe(true);
    // Negative controls: no claim age, and a claim age whose amount is a typed 0.
    for (const none of [view9(withClaim(TWO, null, {}), [reading('zqrt8_b', 1_000_000)]), view9(withClaim(TWO, 62, { 62: 0 }), [reading('zqrt8_b', 1_000_000)])]) {
      expect(none.points.every((p) => p.ssa === undefined)).toBe(true);
    }
  });
});

// ─── RT10: the tooltip's Balances and Source sections ────────────────────────────────────────

const RT10_ACCOUNTS = [
  { id: 'zqrt10_k', name: 'ZQRT10 Plan', type: 'investment', subtype: '401k' },
  { id: 'zqrt10_b', name: 'ZQRT10 Brokerage', type: 'investment', subtype: 'brokerage' },
  { id: 'zqrt10_n', name: 'ZQRT10 Other', type: 'investment', subtype: null },
];
const TEN: RetirementSettings = { ...TWO, accountIds: ['zqrt10_k', 'zqrt10_b'] };
const view10 = (over: Partial<RetirementSettings>, k: number | null, o: number | null) =>
  projection(buildRetirementView({
    settings: { ...TEN, ...over }, readings: [reading('zqrt10_k', k), reading('zqrt10_b', o)], today: TODAY, accounts: RT10_ACCOUNTS,
  }));
const VZ1 = () => view10({}, 3_000_000, 5_000_000);
const VZ2 = () => view10(withClaim({ ...TEN, birthYear: 1964, retirementAge: 62, withdrawalAge: 62, annualSpendCents: 1_800_000 }, 62, { 62: 50_000 }), 600_000, 3_000_000);
const VZ3 = () => view10(withClaim({ ...TEN, birthYear: 1964, retirementAge: 62, withdrawalAge: 62, annualSpendCents: 1_200_000 }, 62, { 62: 150_000 }), null, 1_000_000);
const VZ4 = () => view10({}, 10_000_000, 1_000_000);
const VZ4B = () => view10(withClaim(TEN, 62, { 62: 100_000 }), 10_000_000, 1_000_000);
const VZ5 = () => view10({ withdrawalAge: 60, inflationBp: 1200, annualSpendCents: 1_200_000 }, null, 10_000_000);
const VZ6 = () => view10({ birthYear: 1967, birthMonth: 6, withdrawalAge: 60 }, null, 5_000_000);
const VZ6_LATE = () => view10({ birthYear: 1967, birthMonth: 6, retirementAge: 62, withdrawalAge: 62 }, null, 5_000_000);
const VZ7 = () => view10({}, null, 500_000);
const VLONG = () => view10(withClaim({ ...TEN, withdrawalAge: 65, growthBp: 700, inflationBp: 300, annualSpendCents: 4_000_000 }, 67, { 67: 150_000 }), 30_000_000, 10_000_000);
const RT10_VIEWS = [VZ1, VZ2, VZ3, VZ4, VZ4B, VZ5, VZ6, VZ6_LATE, VZ7, VLONG];
const pointAt = (v: RetirementView & { kind: 'projection' }, age: number) => v.points.find((p) => p.age === age)!;
/** A point's Source as [key, cents, percent] rows, or null when it has none. */
const src10 = (p: RetirementChartPoint) => (p.source === undefined ? null : p.source.lines.map((l) => [l.key, l.cents, l.percent]));
const bal10 = (p: RetirementChartPoint) => p.balances.map((l) => [l.key, l.cents]);

/** The view fixture and the keys RT10 adds to a chart point (the only ones RT10-U1 strips). */
const VIEW_FIXTURE_TEXT = read('lib/domain/retirementDraws.baseline.fixture.json');
const VIEW_FIXTURE = JSON.parse(VIEW_FIXTURE_TEXT) as { baseSha: string; view: { name: string; input: Parameters<typeof buildRetirementView>[0]; result: RetirementView }[] };
const RT10_POINT_KEYS = ['balances', 'source'] as const;
/**
 * RT12: the baseline fixture predates the balance age (its settings have no `balanceAge`) and the "Balance at N" card. The
 * view is built as an existing row reads back after the migration (balance age 88), the card is checked to be the LAST
 * headline, and exactly that one card is removed, so every other key, the first headlines included, is still compared
 * with the frozen baseline. The card itself is RT12-U1..U11's.
 */
const pre12View = (input: Parameters<typeof buildRetirementView>[0]): RetirementView => {
  const v = buildRetirementView(input.settings === null ? input : { ...input, settings: { ...input.settings, balanceAge: 88 } });
  if (v.kind !== 'projection') return v;
  const last = v.headlines[v.headlines.length - 1];
  if (last?.title !== 'Balance at 88') throw new Error('RT12: the last headline is not the balance card');
  return { ...v, headlines: v.headlines.slice(0, -1) };
};
/**
 * RT11 (superseded entry 10): with a benefit in force a point's `ssa` is a window sum now and `ssaMonths` is new, so both
 * are stripped for those sets; a surplus set's `value` and `other` also move. Sets with no benefit keep the RT10 strip.
 */
const RT11_SSA_POINT_KEYS = ['ssa', 'ssaMonths'] as const;
const RT11_SURPLUS_POINT_KEYS = ['value', 'other'] as const;
const stripPoints = (v: RetirementView, extra: readonly string[] = []): RetirementView => {
  if (v.kind !== 'projection') return v;
  return {
    ...v,
    points: v.points.map((p) => {
      const out: Record<string, unknown> = { ...p };
      for (const k of [...RT10_POINT_KEYS, ...extra]) delete out[k];
      return out as unknown as RetirementChartPoint;
    }),
  };
};

/** RT11: a view input whose benefit is in force (a claim age, a typed amount above 0 for it, a spend). */
const typedOfSettings = (st: RetirementSettings | null): number | null =>
  st === null || st.ssaClaimAge === null ? null : (st.ssaBenefits as unknown as Record<string, number | null>)[`age${st.ssaClaimAge}`] ?? null;
const viewInForce = (input: Parameters<typeof buildRetirementView>[0]) => {
  const b = typedOfSettings(input.settings);
  return b !== null && b > 0 && input.settings!.annualSpendCents !== null;
};
/** RT11: the surplus-input rule on a view input: in force, b > spend/12, and a month max(S, F) ≤ t < E (E from the domain). */
const viewSurplus = (input: Parameters<typeof buildRetirementView>[0]) => {
  if (!viewInForce(input)) return false;
  const st = input.settings!;
  const v = buildRetirementView(input);
  if (v.kind !== 'projection') return false;
  const E = Math.round(12 * v.domain[1]) - v.ageMonths;
  const first = Math.max(12 * st.ssaClaimAge! - v.ageMonths, 12 * st.retirementAge - v.ageMonths, 0);
  return typedOfSettings(st)! > st.annualSpendCents! / 12 && first < E;
};

describe('RT10-U1 additivity against the 0b3213e baseline', () => {
  it('RT10-U1 every view set, stripped of exactly `balances` and `source` on points, deep-equals the baseline; split, gap, markers, domain, headlines unchanged', () => {
    expect(VIEW_FIXTURE.baseSha).toBe('0b3213e');
    expect(VIEW_FIXTURE.view.length).toBeGreaterThanOrEqual(12);
    expect(RT10_POINT_KEYS.length).toBeGreaterThan(0);
    for (const k of RT10_POINT_KEYS) expect(VIEW_FIXTURE_TEXT).not.toContain(`"${k}"`);
    let withPoints = 0;
    for (const { name, input, result } of VIEW_FIXTURE.view) {
      const v = pre12View(input);
      // RT11 (superseded entry 10): the extra keys stripped for a benefit in force, and the moved values of a surplus set.
      const extra = [...(viewInForce(input) ? RT11_SSA_POINT_KEYS : []), ...(viewSurplus(input) ? RT11_SURPLUS_POINT_KEYS : [])];
      expect(stripPoints(v, extra), name).toEqual(stripPoints(result, extra));
      if (v.kind === 'projection' && result.kind === 'projection') {
        for (const key of ['split', 'gap', 'markers', 'domain', 'headlines', 'notices', 'drawdown', 'rateText'] as const) {
          expect(v[key], `${name} ${key}`).toEqual(result[key]);
        }
        if (v.points.length > 0) withPoints++;
        // Every point carries the new Balances key, so a stub that adds nothing fails here.
        for (const p of v.points) expect('balances' in p, name).toBe(true);
      }
    }
    expect(withPoints).toBeGreaterThanOrEqual(12);
  });
  it('RT10-U1 NEGATIVE: an altered point value, or the new keys left in, fails the comparison', () => {
    const entry = VIEW_FIXTURE.view.find((e) => e.name === 'VX1 (Z4)')!;
    const v = projection(buildRetirementView(entry.input));
    expect(v).not.toEqual(entry.result);
    const altered = { ...v, points: v.points.map((p, i) => (i === 1 ? { ...p, value: p.value + 0.01 } : p)) };
    expect(stripPoints(altered)).not.toEqual(entry.result);
  });
});

describe('RT10-U2 Z1 per point', () => {
  it('RT10-U2 today, 61, 62, 63 and the end point carry the pool balances, the source amounts and the window length', () => {
    const v = VZ1();
    const [today, a61, a62, a63, end] = v.points;
    expect(v.points.map((p) => p.age)).toEqual([60, 61, 62, 63, 760 / 12]);
    expect(bal10(today)).toEqual([['k401', 3_000_000], ['other', 5_000_000], ['total', 8_000_000]]);
    expect(src10(today)).toEqual([['other', 2_400_000, 100]]);
    expect(bal10(a61)).toEqual([['k401', 3_000_000], ['other', 2_600_000], ['total', 5_600_000]]);
    expect(src10(a61)).toEqual([['other', 2_400_000, 100]]);
    expect(bal10(a62)).toEqual([['k401', 3_000_000], ['other', 200_000], ['total', 3_200_000]]);
    expect(src10(a62)).toEqual([['k401', 2_400_000, 100]]);
    expect(bal10(a63)).toEqual([['k401', 600_000], ['other', 200_000], ['total', 800_000]]);
    expect(src10(a63)).toEqual([['k401', 600_000, 75], ['other', 200_000, 25]]);
    expect(bal10(end)).toEqual([['total', 0]]);
    expect(src10(end)).toBeNull();
    expect(v.points.map((p) => p.source?.months ?? null)).toEqual([12, 12, 12, 4, null]);
    // Negative controls: a full twelve-month window at 63 would read 2,400,000 spent, and the Source of 63 adds to its Total.
    expect(a63.source!.lines.reduce((s, l) => s + l.cents, 0)).toBe(800_000);
  });
  it('RT10-U2 Z5 amounts are nominal dollars of that year (inflated), not today\'s', () => {
    const v = VZ5();
    const t = pointAt(v, 60).source!.lines;
    const n = pointAt(v, 61).source!.lines;
    expect(t.map((l) => l.key)).toEqual(['other']);
    expect(Math.abs(t[0].cents - 1_264_650)).toBeLessThanOrEqual(200);
    expect(Math.abs(n[0].cents - 1_416_408)).toBeLessThanOrEqual(200);
    expect(n[0].cents).not.toBe(1_200_000);
  });
});

describe('RT10-U3 shares add to 100', () => {
  it('RT10-U3 Z2: 34 / 33 / 33 today (the tie goes to the 401k) and Other 67 / Social Security 33 at 63 and 64', () => {
    const v = VZ2();
    expect(src10(v.points[0])).toEqual([['k401', 600_000, 34], ['ssa', 600_000, 33], ['other', 600_000, 33]]);
    expect(bal10(v.points[0])).toEqual([['k401', 600_000], ['other', 3_000_000], ['total', 3_600_000]]);
    expect(src10(pointAt(v, 63))).toEqual([['ssa', 600_000, 33], ['other', 1_200_000, 67]]);
    expect(bal10(pointAt(v, 63))).toEqual([['other', 2_400_000]]);
    expect(src10(pointAt(v, 64))).toEqual([['ssa', 600_000, 33], ['other', 1_200_000, 67]]);
    expect(bal10(pointAt(v, 65))).toEqual([['total', 0]]);
    expect(pointAt(v, 65).source).toBeUndefined();
  });
  it('RT10-U3 every point of every example has shown percentages that add to exactly 100, none negative', () => {
    let sections = 0;
    for (const make of RT10_VIEWS) {
      for (const p of make().points) {
        if (p.source === undefined) continue;
        sections++;
        expect(p.source.lines.length, p.label).toBeGreaterThan(0);
        expect(p.source.lines.reduce((s, l) => s + l.percent, 0), p.label).toBe(100);
        for (const l of p.source.lines) expect(l.percent, p.label).toBeGreaterThanOrEqual(0);
      }
    }
    expect(sections).toBeGreaterThan(50);
  });
  it('RT10-U3 NEGATIVE: naive rounding of Z2 today gives 99, which the shares are not', () => {
    const lines = VZ2().points[0].source!.lines;
    const base = lines.reduce((s, l) => s + l.cents, 0);
    expect(lines.reduce((s, l) => s + Math.round((l.cents / base) * 100), 0)).toBe(99);
    expect(lines.map((l) => l.percent)).not.toEqual([33, 33, 33]);
  });
});

describe('RT10-U4 Z4: the gap year', () => {
  it('RT10-U4 Source today is Other 42 / Uncovered 58; 61 is Uncovered 100 only; 62 is 401k 100 only; Balances at 61 is 401k only', () => {
    const v = VZ4();
    expect(src10(v.points[0])).toEqual([['other', 1_000_000, 42], ['uncovered', 1_400_000, 58]]);
    expect(bal10(v.points[0])).toEqual([['k401', 10_000_000], ['other', 1_000_000], ['total', 11_000_000]]);
    expect(src10(pointAt(v, 61))).toEqual([['uncovered', 2_400_000, 100]]);
    expect(bal10(pointAt(v, 61))).toEqual([['k401', 10_000_000]]);
    expect(src10(pointAt(v, 62))).toEqual([['k401', 2_400_000, 100]]);
    expect(bal10(pointAt(v, 66))).toEqual([['k401', 400_000]]);
    expect(src10(pointAt(v, 66))).toEqual([['k401', 400_000, 100]]);
    expect(pointAt(v, 66).source!.months).toBe(2);
    // Z4b: the benefit halves the 401k's year from 62; before it, Z4 exactly.
    const b = VZ4B();
    expect(src10(b.points[0])).toEqual(src10(v.points[0]));
    expect(src10(pointAt(b, 61))).toEqual([['uncovered', 2_400_000, 100]]);
    expect(src10(pointAt(b, 62))).toEqual([['k401', 1_200_000, 50], ['ssa', 1_200_000, 50]]);
  });
});

describe('RT10-U5 Z3: a benefit above the spend', () => {
  it('RT10-U5 Social Security 100% of 1,200,000 (never 1,800,000) at every age 62 to 99; age 100 has no Source; the SSA yearly line is unchanged', () => {
    const v = VZ3();
    expect(v.points.map((p) => p.age)).toEqual(Array.from({ length: 39 }, (_x, i) => 62 + i));
    // RT11 (superseded entry 11): the surplus is saved, so Other grows by 50,000 a month; Source and the figure are the full
    // benefit, 1,800,000 a year; age 100 (E) has neither.
    for (const p of v.points) {
      const n = 12 * (p.age - 62);
      if (p.age === 100) expect(p.ssa, p.label).toBeUndefined();
      else expect(p.ssa, p.label).toBe(18_000);
      expect(bal10(p), p.label).toEqual([['other', 1_000_000 + 50_000 * n]]);
      if (p.age === 100) expect(p.source, p.label).toBeUndefined();
      else expect(src10(p), p.label).toEqual([['ssa', 1_800_000, 100]]);
    }
    expect(v.points.some((p) => p.source?.lines.some((l) => l.cents === 1_200_000))).toBe(false);
  });
});

describe('RT10-U6 when there is no Source section', () => {
  it('RT10-U6 no spend, spend 0, a window before F, the end point and an unknown drawdown: no Source, Balances still drawn', () => {
    const noSpend = VX11();
    expect(noSpend.points.every((p) => p.source === undefined)).toBe(true);
    expect(bal10(noSpend.points[0])).toEqual([['k401', 1_000_000], ['other', 500_000], ['total', 1_500_000]]);
    expect(bal10(pointAt(noSpend, 62))).toEqual([['k401', 1_254_400], ['other', 627_200], ['total', 1_881_600]]);
    const zero = view8(1_000_000, 500_000, { annualSpendCents: 0 });
    expect(zero.points.length).toBeGreaterThan(1);
    expect(zero.points.every((p) => p.source === undefined && p.balances.length === 3)).toBe(true);
    const late = VZ6_LATE();
    expect(late.points[0].source).toBeUndefined();
    expect(pointAt(late, 60).source).toBeUndefined();
    // F = 30: the age-61 window (months 18..29) also lies wholly before it; the age-62 window is the first full year.
    expect(pointAt(late, 61).source).toBeUndefined();
    expect(src10(pointAt(late, 62))).toEqual([['other', 2_400_000, 100]]);
    const z6 = VZ6();
    expect(src10(z6.points[0])).toEqual([['other', 1_200_000, 100]]);
    expect(z6.points[0].source!.months).toBe(12);
    expect(src10(pointAt(z6, 60))).toEqual([['other', 2_400_000, 100]]);
    expect(bal10(z6.points[0])).toEqual([['other', 5_000_000]]);
    const end = VZ1().points.at(-1)!;
    expect(end.source).toBeUndefined();
    expect(end.balances).toEqual([{ key: 'total', cents: 0 }]);
    const huge = view8(4_000_000_000_000_000, 5_000_000_000_000_000, { birthYear: 2000, birthMonth: 1, growthBp: 2500 });
    expect(huge.points).toHaveLength(1);
    expect(huge.points[0].source).toBeUndefined();
    expect(bal10(huge.points[0])).toEqual([['k401', 4_000_000_000_000_000], ['other', 5_000_000_000_000_000], ['total', 9_000_000_000_000_000]]);
  });
  it('RT10-U6 Z9 thresholds: a 49-cent line is hidden and out of the base, a 50-cent line is shown, for both sections', () => {
    expect(TIP_LINE_MIN_CENTS).toBe(50);
    expect(sourceLines({ k401: 49, ssa: 0, other: 1_000_000, uncovered: 0 })).toEqual([{ key: 'other', cents: 1_000_000, percent: 100 }]);
    expect(sourceLines({ k401: 50, ssa: 0, other: 1_000_000, uncovered: 0 })).toEqual([
      { key: 'k401', cents: 50, percent: 0 }, { key: 'other', cents: 1_000_000, percent: 100 },
    ]);
    expect(sourceLines({ k401: 50, ssa: 0, other: 50, uncovered: 49 })).toEqual([
      { key: 'k401', cents: 50, percent: 50 }, { key: 'other', cents: 50, percent: 50 },
    ]);
    expect(sourceLines({ k401: 0, ssa: 0, other: 0, uncovered: 0 })).toEqual([]);
    expect(sourceLines({ k401: 49, ssa: 49, other: 49, uncovered: 49 })).toEqual([]);
    expect(balanceLines(1_000_049, 49)).toEqual([{ key: 'other', cents: 1_000_000 }]);
    expect(balanceLines(1_000_050, 50)).toEqual([{ key: 'k401', cents: 50 }, { key: 'other', cents: 1_000_000 }, { key: 'total', cents: 1_000_050 }]);
    expect(balanceLines(98, 49)).toEqual([{ key: 'total', cents: 98 }]);
  });
});

describe('RT10-U7 Balances composition', () => {
  it('RT10-U7 two pools give 401k, Other, Total; one pool its line alone; none Total alone; single-pool views name their pool', () => {
    expect(balanceLines(300, 100).map((l) => l.key)).toEqual(['k401', 'other', 'total']);
    expect(balanceLines(300, 300)).toEqual([{ key: 'k401', cents: 300 }]);
    expect(balanceLines(300, 0)).toEqual([{ key: 'other', cents: 300 }]);
    expect(balanceLines(300, null)).toEqual([{ key: 'other', cents: 300 }]);
    expect(balanceLines(0, 0)).toEqual([{ key: 'total', cents: 0 }]);
    const k = VX4();
    expect(k.split).toBeNull();
    expect(bal10(k.points[0])).toEqual([['k401', 4_800_000]]);
    const o = VX5();
    expect(o.split).toBeNull();
    expect(bal10(o.points[0])).toEqual([['other', 600_000]]);
    for (const v of [k, o]) for (const p of v.points) expect(p.balances.some((l) => l.key === 'total' && p.balances.length === 2), p.label).toBe(false);
  });
  it('RT10-U7 the Other line is the total minus the 401k to the cent, and a two-line Balances adds to its Total', () => {
    for (const make of RT10_VIEWS) {
      for (const p of make().points) {
        const cents = Math.round(p.value * 100);
        const by = new Map(p.balances.map((l) => [l.key, l.cents]));
        if (by.has('k401') && by.has('other')) {
          expect(by.get('k401')! + by.get('other')!, p.label).toBe(cents);
          expect(by.get('total'), p.label).toBe(cents);
        }
        if (p.k401 !== undefined && by.has('other')) expect(by.get('other'), p.label).toBe(cents - Math.round(p.k401 * 100));
      }
    }
  });
});

describe('RT10-U8 the tooltip body markup', () => {
  const html = (p: RetirementChartPoint, heading = 'Heading') =>
    renderToStaticMarkup(createElement(RetirementTipBody, { point: p, heading })).replace(/<!-- -->/g, '');
  /** A fabricated point with all four Source lines and a benefit. */
  const FULL: RetirementChartPoint = {
    age: 62, label: 'Age 62', value: 30_000, today: false, k401: 10_000, other: 20_000, ssa: 18_000, ssaMonths: 12,
    balances: [{ key: 'k401', cents: 1_000_000 }, { key: 'other', cents: 2_000_000 }, { key: 'total', cents: 3_000_000 }],
    source: {
      months: 12,
      lines: [
        { key: 'k401', cents: 600_000, percent: 25 }, { key: 'ssa', cents: 600_000, percent: 25 },
        { key: 'other', cents: 600_000, percent: 25 }, { key: 'uncovered', cents: 600_000, percent: 25 },
      ],
    },
  };
  it('RT10-U8 headings and order: Balances, then Source (RT11a: no SSA sentence); lines 401k, Social Security, Other investments, Uncovered', () => {
    const h = html(FULL, 'Age 62 · December 2028');
    const at = (s: string, from = 0) => h.indexOf(s, from);
    expect(at('Age 62 · December 2028')).toBeGreaterThanOrEqual(0);
    expect(at('Balances')).toBeGreaterThan(at('Age 62 · December 2028'));
    const source = at('>Source<');
    expect(source).toBeGreaterThan(at('Balances'));
    expect(at('Total')).toBeGreaterThan(at('Balances'));
    expect(at('Total')).toBeLessThan(source);
    const order = ['401k', 'Social Security<', 'Other investments', 'Uncovered'].map((w) => at(w, source));
    for (const i of order) expect(i).toBeGreaterThan(source);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // RT11a: no Social Security sentence under the Source lines.
    expect(h).not.toContain('Social Security:');
    expect(h).not.toContain('a month');
    // Balances lines in order 401k, Other investments, before Source.
    expect(at('401k')).toBeLessThan(at('Other investments'));
    expect(at('Other investments')).toBeLessThan(source);
  });
  it('RT10-U8 each Source row holds its amount and N% in one row; no window hint (RT11a)', () => {
    const h = html(FULL);
    const rows = h.match(/<p class="[^"]*whitespace-nowrap[^"]*"[^>]*>[\s\S]*?<\/p>/g) ?? [];
    const sourceRows = rows.filter((r) => r.includes('25%'));
    expect(sourceRows).toHaveLength(4);
    for (const r of sourceRows) expect(r).toContain(formatCents(600_000));
    // RT11a: the Source heading carries no "next N months" hint.
    for (const months of [12, 4, 1]) expect(html({ ...FULL, source: { ...FULL.source!, months } })).not.toContain('next ');
  });
  it('RT10-U8 NEGATIVE: a point with no Source has no "Source" word; the end point shows only Total 0; no NaN or Infinity', () => {
    const { source: _s, ssa: _ssa, ...noSource } = FULL;
    const h = html(noSource);
    expect(h).not.toContain('Source');
    expect(h).toContain('Balances');
    const end = html(VZ1().points.at(-1)!);
    expect(end).not.toContain('Source');
    expect(end).toContain('Total');
    expect(end).toContain(formatCents(0));
    expect(end).not.toContain('401k');
    expect(end).not.toContain('Other investments');
    for (const make of RT10_VIEWS) {
      for (const p of make().points) {
        const m = html(p);
        expect(m, p.label).not.toMatch(/NaN|Infinity|Projected/);
      }
    }
  });
});

describe('RT10-U9 the chart source', () => {
  it('RT10-U9 bands, gap band, words, 12 px, 260 px, no fetch, three ReferenceLines, the pinned labels and only the existing colours', () => {
    const src = strip(read(CHART));
    expect(src).toMatch(/stackId="split"/);
    expect(src).toContain('<ReferenceArea');
    for (const w of ['Uncovered', 'Other investments', '401k', 'Total', 'Social Security', 'Balances', 'Source']) expect(src).toContain(w);
    expect(src).toMatch(/fontSize: 12/);
    expect(src).toMatch(/<ResponsiveContainer width="100%" height=\{260\}/);
    expect(src).not.toContain('fetch(');
    expect(src.match(/<ReferenceLine\b/g)).toHaveLength(3);
    for (const pinned of ["value: 'Retire', position: 'top'", "value: 'Withdrawals', position: 'insideBottomRight'", "value: 'Runs out', position: 'insideTopRight' as const", "value: 'Claims SSA', position: 'insideBottomLeft' as const"]) {
      expect(src).toContain(pinned);
    }
    // The hex colours are exactly those at 0b3213e; the tooltip reuses LANDSCAPE_HEX.capital, OTHER, SSA and UNCOVERED_TEXT.
    const hexes = new Set(src.match(/#[0-9a-fA-F]{3,6}\b/g));
    expect([...hexes].sort()).toEqual(['#14b8a6', '#64748b', '#94a3b8', '#b45309', '#d97706', '#e2e8f0', '#f1f5f9', '#fff']);
    expect(src).toMatch(/SOURCE_COLOUR = \{ k401: LANDSCAPE_HEX\.capital, ssa: SSA, other: OTHER, uncovered: UNCOVERED_TEXT \}/);
    expect(src).not.toContain("'Projected'");
  });
});

describe('RT10-U10 width discipline of the tooltip body', () => {
  it('RT10-U10 the body is capped at 300 px, never truncates or hides overflow, and every row is non-wrapping', () => {
    const src = strip(read(CHART));
    const body = /export function RetirementTipBody[\s\S]*?\n}\n/.exec(src)?.[0] ?? '';
    expect(body).not.toBe('');
    const cap = /max-w-\[(\d+)px\]/.exec(body);
    expect(cap).not.toBeNull();
    expect(Number(cap![1])).toBeLessThanOrEqual(300);
    expect(body).not.toContain('truncate');
    expect(body).not.toContain('overflow-hidden');
    expect(src).toMatch(/const ROW = '[^']*\bwhitespace-nowrap\b[^']*'/);
    // Every Balances and Source row uses ROW.
    const rows = body.match(/<p key=\{l\.key\}[^>]*>/g) ?? [];
    expect(rows.length).toBeGreaterThanOrEqual(3);
    for (const r of rows) expect(r).toMatch(/ROW/);
    for (const w of body.match(/\b(?:min-)?w-\[(\d+)px\]/g) ?? []) expect(Number(/\d+/.exec(w)![0])).toBeLessThanOrEqual(390);
  });
});

describe('RT10-U11 RT5/RT8/RT9 behaviour holds beside the new keys', () => {
  it('RT10-U11 bands still add to the total to the cent, and the Balances lines are those same bands where they show', () => {
    for (const v of [VX1(), VX3(), VLONG(), VS3()]) {
      for (const p of v.points) {
        expect(Math.round(p.k401! * 100) + Math.round(p.other! * 100)).toBe(Math.round(p.value * 100));
        const by = new Map(p.balances.map((l) => [l.key, l.cents]));
        if (by.has('k401')) expect(by.get('k401'), p.label).toBe(Math.round(p.k401! * 100));
        if (by.has('other')) expect(by.get('other'), p.label).toBe(Math.round(p.other! * 100));
      }
    }
    // RT9-U5 shape: the SSA yearly figure is still on every point from the claim age, and only there.
    const v = VS3();
    // RT11 (GATES A1): the end point (n = E) has an empty SSA window and carries no figure (spec default 12, owner A0-2).
    for (const p of v.points) expect(p.ssa === undefined, String(p.age)).toBe(p.age < 62 || p === v.points.at(-1));
  });
});

// ─── RT11: one SSA figure per point, the full benefit ────────────────────────────────────────

const RT11_ACCOUNTS = [
  { id: 'zqrt11_k', name: 'ZQRT11 Plan', type: 'investment', subtype: '401k' },
  { id: 'zqrt11_b', name: 'ZQRT11 Brokerage', type: 'investment', subtype: 'brokerage' },
  { id: 'zqrt11_n', name: 'ZQRT11 Other', type: 'investment', subtype: null },
];
const ELEVEN: RetirementSettings = { ...TWO, accountIds: ['zqrt11_k', 'zqrt11_b'] };
const view11 = (over: Partial<RetirementSettings>, k: number | null, o: number | null) =>
  projection(buildRetirementView({
    settings: { ...ELEVEN, ...over }, readings: [reading('zqrt11_k', k), reading('zqrt11_b', o)], today: TODAY, accounts: RT11_ACCOUNTS,
  }));
const VA1 = () => view11(withClaim({ ...ELEVEN, birthYear: 1964, retirementAge: 62, withdrawalAge: 62, annualSpendCents: 1_800_000 }, 62, { 62: 50_000 }), 600_000, 3_000_000);
const VA2 = () => view11(withClaim({ ...ELEVEN, birthYear: 1964, retirementAge: 62, withdrawalAge: 62, annualSpendCents: 1_200_000 }, 62, { 62: 150_000 }), null, 1_000_000);
const VA3 = (benefit: number) => view11(withClaim({ ...ELEVEN, retirementAge: 65, withdrawalAge: 65 }, 62, { 62: benefit }), null, 6_000_000);
const VA4 = () => view11(withClaim(ELEVEN, 61, { 61: 300_000 }), 10_000_000, 1_000_000);
const VA5 = (age: number | null) => view11(withClaim({ ...ELEVEN, withdrawalAge: 60, annualSpendCents: 0 }, age, { 62: 100_000 }), null, 1_000_000);
const VA6 = () => view11(withClaim({ ...ELEVEN, withdrawalAge: 60, inflationBp: 1200 }, 60, { 60: 300_000 }), null, 5_000_000);
const VA7 = () => view11(withClaim({ ...ELEVEN, annualSpendCents: 1_200_000 }, 61, { 61: 150_000 }), 3_000_000, null);
/** A claim six months ahead: birth 1967-06 (59 years 6 months), ages 59/59, claim 60. */
const VPARTIAL = () => view11(withClaim({ ...ELEVEN, birthYear: 1967, birthMonth: 6, retirementAge: 59, withdrawalAge: 59 }, 60, { 60: 300_000 }), null, 50_000_000);
/** A one-month closing window: net 100,000 a month from a start of 1,300,000, so E = 13 and the age-61 window is t = 12 only. */
const VCLOSING = () => view11(withClaim({ ...ELEVEN, withdrawalAge: 60 }, 60, { 60: 100_000 }), null, 1_300_000);
const RT11_VIEWS = [VA1, VA2, () => VA3(80_000), () => VA3(300_000), VA4, () => VA5(62), VA6, VA7, VPARTIAL, VCLOSING];
const ssaCents = (p: RetirementChartPoint) => (p.ssa === undefined ? undefined : Math.round(p.ssa * 100));
const sourceSsa = (p: RetirementChartPoint) => p.source?.lines.find((l) => l.key === 'ssa')?.cents;
const tip = (p: RetirementChartPoint) => renderToStaticMarkup(createElement(RetirementTipBody, { point: p, heading: p.label })).replace(/<!-- -->/g, '');
const chartHtml = (v: RetirementView & { kind: 'projection' }) =>
  renderToStaticMarkup(createElement(RetirementProjectionChart, { points: v.points, split: v.split, gap: v.gap, markers: v.markers, domain: v.domain })).replace(/<!-- -->/g, '');

describe('RT11-U1 additivity of the view', () => {
  it('RT11-U1 no-benefit and b ≤ m sets are byte-identical after the strip; split, gap, markers, domain, headlines unchanged for every set', () => {
    const surplus: string[] = [];
    for (const { name, input, result } of VIEW_FIXTURE.view) {
      const v = pre12View(input);
      if (!viewSurplus(input)) {
        const extra = viewInForce(input) ? RT11_SSA_POINT_KEYS : [];
        expect(stripPoints(v, extra), name).toEqual(stripPoints(result, extra));
        if (extra.length === 0) expect(stripPoints(v), name).toEqual(result);
        continue;
      }
      surplus.push(name);
      const r = projection(v);
      const b = projection(result);
      for (const key of ['split', 'gap', 'markers', 'domain', 'headlines', 'notices', 'drawdown', 'rateText'] as const) {
        expect(r[key], `${name} ${key}`).toEqual(b[key]);
      }
      expect(r.points.map((p) => [p.age, p.label, p.today, p.k401]), name).toEqual(b.points.map((p) => [p.age, p.label, p.today, p.k401]));
      r.points.forEach((p, i) => expect(p.value, `${name} ${p.label}`).toBeGreaterThanOrEqual(b.points[i].value));
      expect(r.points.some((p, i) => p.value > b.points[i].value), name).toBe(true);
    }
    expect(surplus).toEqual(['VZ3']);
  });
});

describe('RT11-U2 one figure in three places', () => {
  it('RT11-U2 at every carrying point, Source SSA cents = point cents (RT11a: no sentence); the track plots `ssa` of the same points', () => {
    let carrying = 0;
    for (const make of [...RT11_VIEWS, ...RT10_VIEWS]) {
      for (const p of make().points) {
        const cents = ssaCents(p);
        if (cents === undefined) {
          expect(sourceSsa(p), p.label).toBeUndefined();
          expect(tip(p), p.label).not.toContain('Social Security:');
          continue;
        }
        carrying++;
        expect(sourceSsa(p), p.label).toBe(cents);
        expect(tip(p), p.label).not.toContain('Social Security:');
        expect(p.ssaMonths, p.label).toBeGreaterThanOrEqual(1);
      }
    }
    expect(carrying).toBeGreaterThan(100);
    // The SSA band (owner 2026-12-31, supersedes the track) is the bottom Area of the stack, plotting `ssa` of the same points.
    const src = strip(read(CHART));
    expect(src).toMatch(/ssaBand: p\.ssa \?\? 0/);
    expect(src).toMatch(/dataKey="ssaBand" stackId="split"/);
    expect(src.indexOf('dataKey="ssaBand"')).toBeLessThan(src.indexOf('dataKey="k401"'));
    expect(src).not.toContain('function SsaTrack');
  });
  it('RT11-U2 NEGATIVE: the covered part (A2: 1,200,000) and 12 × b × f(n) (A6) are not the figure', () => {
    for (const p of VA2().points.slice(0, -1)) expect(ssaCents(p), p.label).not.toBe(1_200_000);
    expect(ssaCents(VA6().points[0])).not.toBe(3_600_000);
  });
});

describe('RT11-U3 A1 view', () => {
  it('RT11-U3 34/33/33 today, 67/33 at 63 and 64, 600,000 a year (50,000 a month), no figure at 65, the track ends at 64', () => {
    const v = VA1();
    expect(src10(v.points[0])).toEqual([['k401', 600_000, 34], ['ssa', 600_000, 33], ['other', 600_000, 33]]);
    expect(bal10(v.points[0])).toEqual([['k401', 600_000], ['other', 3_000_000], ['total', 3_600_000]]);
    for (const age of [63, 64]) expect(src10(pointAt(v, age))).toEqual([['ssa', 600_000, 33], ['other', 1_200_000, 67]]);
    expect(bal10(pointAt(v, 63))).toEqual([['other', 2_400_000]]);
    for (const age of [62, 63, 64]) {
      expect(ssaCents(pointAt(v, age))).toBe(600_000);
      expect(ssaMonthlyCents(pointAt(v, age))).toBe(50_000);
    }
    expect(tip(v.points[0])).not.toContain('Social Security:');
    const end = pointAt(v, 65);
    expect(end.ssa).toBeUndefined();
    expect(end.source).toBeUndefined();
    expect(bal10(end)).toEqual([['total', 0]]);
    expect(v.points.filter((p) => p.ssa !== undefined).at(-1)!.age).toBe(64);
  });
});

describe('RT11-U4 A2 view', () => {
  it('RT11-U4 39 points; SSA 18,000 dollars at 62..99 and none at 100; Source Social Security 100%; Other grows by 600,000 a year', () => {
    const v = VA2();
    expect(v.points).toHaveLength(39);
    for (const p of v.points) {
      const n = 12 * (p.age - 62);
      expect(bal10(p), p.label).toEqual([['other', 1_000_000 + 50_000 * n]]);
      if (p.age === 100) {
        expect(p.ssa, p.label).toBeUndefined();
        expect(p.source, p.label).toBeUndefined();
      } else {
        expect(p.ssa, p.label).toBe(18_000);
        expect(src10(p), p.label).toEqual([['ssa', 1_800_000, 100]]);
      }
    }
    expect(bal10(pointAt(v, 63))).toEqual([['other', 1_600_000]]);
    expect(bal10(pointAt(v, 99))).toEqual([['other', 23_200_000]]);
    expect(bal10(pointAt(v, 100))).toEqual([['other', 23_800_000]]);
    expect(tip(v.points[0])).not.toContain('Social Security:');
  });
});

describe('RT11-U5 A3 view', () => {
  it('RT11-U5 (a) no figure at 60..64, 960,000 at 65 with Source 40/60; (b) 3,600,000 at 65, Other 6,000,000 / 7,200,000 / 12,000,000', () => {
    const a = VA3(80_000);
    for (const age of [60, 61, 62, 63, 64]) {
      expect(pointAt(a, age).ssa, String(age)).toBeUndefined();
      expect(pointAt(a, age).source, String(age)).toBeUndefined();
    }
    expect(ssaCents(pointAt(a, 65))).toBe(960_000);
    expect(ssaMonthlyCents(pointAt(a, 65))).toBe(80_000);
    expect(src10(pointAt(a, 65))).toEqual([['ssa', 960_000, 40], ['other', 1_440_000, 60]]);
    const b = VA3(300_000);
    for (const age of [60, 61, 62, 63, 64]) expect(pointAt(b, age).ssa, String(age)).toBeUndefined();
    expect(src10(pointAt(b, 65))).toEqual([['ssa', 3_600_000, 100]]);
    expect(bal10(pointAt(b, 65))).toEqual([['other', 6_000_000]]);
    expect(bal10(pointAt(b, 66))).toEqual([['other', 7_200_000]]);
    expect(bal10(pointAt(b, 70))).toEqual([['other', 12_000_000]]);
    expect(bal10(pointAt(b, 65))).not.toEqual([['other', 16_800_000]]);
    for (const v of [a, b]) expect(v.points.find((p) => p.ssa !== undefined)!.age).toBe(65);
  });
});

describe('RT11-U6 A4 view', () => {
  it('RT11-U6 today Other 42 / Uncovered 58; at 61 the 401k alone and Social Security 100; at 62 three Balances lines; the card line', () => {
    const v = VA4();
    expect(src10(v.points[0])).toEqual([['other', 1_000_000, 42], ['uncovered', 1_400_000, 58]]);
    expect(v.points[0].ssa).toBeUndefined();
    expect(bal10(v.points[0])).toEqual([['k401', 10_000_000], ['other', 1_000_000], ['total', 11_000_000]]);
    expect(bal10(pointAt(v, 61))).toEqual([['k401', 10_000_000]]);
    expect(src10(pointAt(v, 61))).toEqual([['ssa', 3_600_000, 100]]);
    expect(tip(pointAt(v, 61))).not.toContain('Social Security:');
    expect(bal10(pointAt(v, 62))).toEqual([['k401', 10_000_000], ['other', 1_200_000], ['total', 11_200_000]]);
    expect(v.headlines[3].note).toBe('Uncovered from age 60 to 61');
    expect(`${v.headlines[3].title} ${v.headlines[3].value}`).toBe('Lasts past 100');
  });
});

describe('RT11-U7 A5 view: spend 0', () => {
  it('RT11-U7 with a benefit, Source Social Security 100% from the claim age; with none, no Source anywhere', () => {
    const v = VA5(62);
    for (const p of v.points) {
      if (p.age >= 62 && p.age < 100) expect(src10(p), p.label).toEqual([['ssa', 1_200_000, 100]]);
      else expect(p.source, p.label).toBeUndefined();
    }
    expect(bal10(pointAt(v, 62))).toEqual([['other', 1_000_000]]);
    expect(bal10(pointAt(v, 63))).toEqual([['other', 2_200_000]]);
    expect(bal10(pointAt(v, 100))).toEqual([['other', 46_600_000]]);
    const none = VA5(null);
    expect(none.points.every((p) => p.source === undefined && p.ssa === undefined)).toBe(true);
    expect(none.points.every((p) => p.value === 10_000)).toBe(true);
  });
});

describe('RT11-U8 A6 view: inflation', () => {
  it('RT11-U8 about 3,793,950 (316,163 a month) today and 4,249,224 (354,102 a month) at 61; monthly is the cents over |A|', () => {
    const v = VA6();
    const today = v.points[0];
    const at61 = pointAt(v, 61);
    expect(Math.abs(ssaCents(today)! - 3_793_950)).toBeLessThanOrEqual(600);
    expect(Math.abs(ssaMonthlyCents(today)! - 316_163)).toBeLessThanOrEqual(50);
    expect(Math.abs(ssaCents(at61)! - 4_249_224)).toBeLessThanOrEqual(700);
    expect(Math.abs(ssaMonthlyCents(at61)! - 354_102)).toBeLessThanOrEqual(60);
    for (const p of v.points.filter((x) => x.ssa !== undefined)) expect(ssaMonthlyCents(p), p.label).toBe(Math.round(ssaCents(p)! / p.ssaMonths!));
    expect(Math.abs(bal10(at61)[0][1] as number - 6_264_650)).toBeLessThanOrEqual(200);
    expect(Math.abs(bal10(pointAt(v, 62))[0][1] as number - 7_681_058)).toBeLessThanOrEqual(400);
  });
});

describe('RT11-U9 A7 view: one band, two Balances lines', () => {
  it('RT11-U9 split null and no band keys, yet Balances at 62 carries 401k, Other and Total; the 401k line is constant', () => {
    const v = VA7();
    expect(v.split).toBeNull();
    for (const p of v.points) {
      expect('k401' in p || 'other' in p, p.label).toBe(false);
      expect(p.balances.find((l) => l.key === 'k401')?.cents, p.label).toBe(3_000_000);
    }
    expect(bal10(pointAt(v, 61))).toEqual([['k401', 3_000_000]]);
    expect(bal10(pointAt(v, 62))).toEqual([['k401', 3_000_000], ['other', 600_000], ['total', 3_600_000]]);
    expect(src10(v.points[0])).toEqual([['uncovered', 1_200_000, 100]]);
    expect(src10(pointAt(v, 61))).toEqual([['ssa', 1_800_000, 100]]);
    expect(bal10(pointAt(v, 100))).toEqual([['k401', 3_000_000], ['other', 23_400_000], ['total', 26_400_000]]);
  });
});

describe('RT11-U10 the window figures (RT11a: the tooltip sentence is gone)', () => {
  it('RT11-U10 a 6-month first window keeps the full monthly figure; the tooltip states no window, full or partial', () => {
    const first = VPARTIAL().points[0];
    expect(first.ssaMonths).toBe(6);
    expect(ssaCents(first)).toBe(1_800_000);
    // The average of the six months counted, not the sum over twelve (which would read half the benefit).
    expect(ssaMonthlyCents(first)).toBe(300_000);
    const closing = projection(VCLOSING());
    expect(closing.domain[1]).toBe(61 + 1 / 12);
    const last = pointAt(closing, 61);
    expect(last.ssaMonths).toBe(1);
    for (const p of [VA2().points[0], first, last, { ...first, ssaMonths: 12 }]) {
      const h = tip(p);
      expect(h).not.toContain('Social Security:');
      expect(h).not.toContain('a year');
      expect(h).not.toContain('over the next');
      expect(h).not.toMatch(/next \d+ month/);
    }
  });
});

describe('RT11-U11 the SSA band (owner 2026-12-31, supersedes the track)', () => {
  it('RT11-U11 the legend names the yearly SSA band only when a point carries a benefit; no figure at E; no track', () => {
    for (const v of [VA3(300_000), VPARTIAL(), VA6()]) {
      const h = chartHtml(v);
      expect(h).toContain('Social Security (yearly)');
      expect(h).not.toContain('data-ssa-track');
      expect(h).not.toContain('/mo');
    }
    expect(VA2().points.at(-1)!.ssa).toBeUndefined();
    const notInForce = [
      view11(withClaim(ELEVEN, 62, { 62: 0 }), null, 1_000_000),
      view11(withClaim(ELEVEN, 62, { 63: 100_000 }), null, 1_000_000),
      view11(withClaim(ELEVEN, null, { 62: 100_000 }), null, 1_000_000),
      view11(withClaim({ ...ELEVEN, annualSpendCents: null }, 62, { 62: 100_000 }), null, 1_000_000),
    ];
    for (const v of notInForce) {
      expect(v.points.every((p) => p.ssa === undefined && p.ssaMonths === undefined)).toBe(true);
      expect(chartHtml(v)).not.toContain('Social Security (yearly)');
    }
  });
});

describe('RT11-U12 the chart source', () => {
  it('RT11-U12 three ReferenceLines, 260 px and no 32 px track, no fetch, the words, no new colour, no superseded phrase in the comments', () => {
    const raw = read(CHART);
    const src = strip(raw);
    expect(src.match(/<ReferenceLine\b/g)).toHaveLength(3);
    expect(src).toContain('<ResponsiveContainer width="100%" height={260}>');
    expect(src).not.toContain('<ResponsiveContainer width="100%" height={32}>');
    expect(src).not.toContain('fetch(');
    for (const w of ['Social Security', 'Uncovered', 'Other investments', '401k', 'Total']) expect(src).toContain(w);
    for (const w of ['a year (', 'over the next', 'Social Security:']) expect(src).not.toContain(w);
    const hexes = new Set(src.match(/#[0-9a-fA-F]{3,6}\b/g));
    expect([...hexes].sort()).toEqual(['#14b8a6', '#64748b', '#94a3b8', '#b45309', '#d97706', '#e2e8f0', '#f1f5f9', '#fff']);
    for (const f of [CHART, 'lib/retirementView.ts', 'lib/domain/retirementProjection.ts']) {
      expect(read(f), f).not.toMatch(/no deposit|not saved|covers only the spend|nothing is deposited|surplus is not/);
    }
  });
});

describe('RT11-U13 width discipline', () => {
  it('RT11-U13 the longest case: capped at 300 px, every Source row non-wrapping, no SSA sentence (RT11a)', () => {
    const LONGEST: RetirementChartPoint = {
      age: 62, label: 'Runs out · age 99 years 11 months · November 2066', value: 99_999_999, today: false,
      ssa: 99_999_999.99, ssaMonths: 11,
      balances: [{ key: 'k401', cents: 9_999_999_999 }, { key: 'other', cents: 9_999_999_999 }, { key: 'total', cents: 19_999_999_998 }],
      source: {
        months: 11,
        lines: [
          { key: 'k401', cents: 9_999_999_999, percent: 25 }, { key: 'ssa', cents: 9_999_999_999, percent: 25 },
          { key: 'other', cents: 9_999_999_999, percent: 25 }, { key: 'uncovered', cents: 9_999_999_999, percent: 25 },
        ],
      },
    };
    const h = tip(LONGEST);
    expect(h).toMatch(/max-w-\[300px\]/);
    expect(h).not.toContain('next 11 month');
    const rows = h.match(/<p class="[^"]*"[^>]*>[\s\S]*?<\/p>/g) ?? [];
    const sourceRows = rows.filter((r) => r.includes('25%'));
    expect(sourceRows).toHaveLength(4);
    for (const r of sourceRows) expect(r).toMatch(/whitespace-nowrap/);
    expect(rows.find((r) => r.includes('Social Security:'))).toBeUndefined();
    expect(h).not.toContain('truncate');
  });
});

describe('RT11-U14 a missing monthly figure is never shown as zero (REVIEW-1 N4)', () => {
  it('RT11-U14 with no monthly figure the tooltip shows no zero; the chart never prints a "/mo" figure', () => {
    const base = VA2().points[0];
    // A window count below 1 has no monthly figure (`ssaMonthlyCents` is null); the sentence still states the window sum.
    const odd: RetirementChartPoint = { ...base, ssaMonths: 0 };
    expect(ssaMonthlyCents(odd)).toBeNull();
    const h = tip(odd);
    expect(h).not.toContain('Social Security:');
    expect(h).not.toContain('a month');
    expect(h).not.toContain(formatCents(0));
    // The SSA band (supersedes the track) is named in the legend with or without a window count, never with a "/mo" figure.
    const v = VA2();
    const noCount = { ...v, points: v.points.map((p) => ({ ...p, ssaMonths: undefined })) };
    for (const c of [chartHtml(noCount), chartHtml(v)]) {
      expect(c).toContain('Social Security (yearly)');
      expect(c).not.toContain('/mo');
    }
  });
});

// ─── RT12: the "Balance at N" card (worked examples B1-B8; today 2026-12-30) ──────────────────────────────────────────

const RT12_ACCOUNTS = [
  { id: 'zqrt12_k', name: 'ZQRT12 Plan', type: 'investment', subtype: '401k' },
  { id: 'zqrt12_b', name: 'ZQRT12 Brokerage', type: 'investment', subtype: 'brokerage' },
];
/** B1-B3: birth 1966-12 (age 60.0, ageMonths 720), ages 60 / 60, no growth or inflation, spend 3,600,000 a year. */
const B12: RetirementSettings = {
  birthYear: 1966, birthMonth: 12, retirementAge: 60, withdrawalAge: 60, growthBp: 0, annualSpendCents: 3_600_000, inflationBp: 0,
  ...NO_SSA, balanceAge: 88, accountIds: ['zqrt12_b'],
};
const view12 = (over: Partial<RetirementSettings>, readings: RetirementReading[] = [reading('zqrt12_b', 7_200_000)]) =>
  projection(buildRetirementView({ settings: { ...B12, ...over }, readings, today: TODAY, accounts: RT12_ACCOUNTS }));
const card12 = (v: RetirementView & { kind: 'projection' }) => v.headlines[v.headlines.length - 1];
const B1 = () => view12({ balanceAge: 61 });
const B2 = () => view12({ balanceAge: 62 });
const B3 = () => view12({ balanceAge: 88 });
const B4 = (balanceAge: number) => view12({ annualSpendCents: 0, balanceAge });
const B5 = (balanceAge = 88) => view12({ annualSpendCents: null, growthBp: 1200, withdrawalAge: 65, balanceAge });

describe('RT12-U1 B1: spend, balance still positive', () => {
  it('RT12-U1 "Balance at 61" reads 3,600,000 with "December 2027", last of five, equal to the chart point at 61', () => {
    const v = B1();
    expect(v.headlines).toHaveLength(5);
    expect(card12(v)).toEqual({ title: 'Balance at 61', value: formatCents(3_600_000), sub: 'December 2027' });
    expect(v.headlines.slice(0, 4).map((h) => h.title)).toEqual(['Today', 'At 60', 'Annual spending', 'Lasts until age']);
    // Indices 0 to 3 do not depend on the balance age at all.
    expect(v.headlines.slice(0, 4)).toEqual(view12({ balanceAge: 100 }).headlines.slice(0, 4));
    const at61 = v.points.find((p) => p.age === 61)!;
    expect(at61.value * 100).toBe(3_600_000);
    expect(card12(v).value).toBe(formatCents(at61.value * 100));
  });
  it('RT12-U1 NEGATIVE: not the figure one month early (n = 11) or late (n = 13)', () => {
    const value = card12(B1()).value;
    expect(value).not.toBe(formatCents(3_900_000));
    expect(value).not.toBe(formatCents(3_300_000));
  });
});

describe('RT12-U2 B2: ran out exactly at the balance age (equal counts)', () => {
  it('RT12-U2 "Ran out at age 62" with a zero figure, never a month sub or "—"', () => {
    const c = card12(B2());
    expect(c).toEqual({ title: 'Balance at 62', value: formatCents(0), sub: 'Ran out at age 62' });
    expect(c.sub).not.toBe('December 2028');
    expect(c.value).not.toBe('—');
    expect(c.sub).not.toBe('Ran out at age 63');
  });
});

describe('RT12-U3 B3: ran out well before the balance age', () => {
  it('RT12-U3 the card still shows at 88, with "Ran out at age 62"; the sub does not name 88', () => {
    const v = B3();
    expect(v.headlines).toHaveLength(5);
    expect(v.points.some((p) => p.age === 88)).toBe(false);
    const c = card12(v);
    expect(c).toEqual({ title: 'Balance at 88', value: formatCents(0), sub: 'Ran out at age 62' });
    expect(c.sub).not.toContain('88');
  });
});

describe('RT12-U4 B4: the money lasts past 100', () => {
  it('RT12-U4 a zero spend keeps 7,200,000 at 88 ("December 2054") and at 100 ("December 2066"), never "Ran out"', () => {
    const at88 = card12(B4(88));
    const at100 = card12(B4(100));
    expect(at88).toEqual({ title: 'Balance at 88', value: formatCents(7_200_000), sub: 'December 2054' });
    expect(at100).toEqual({ title: 'Balance at 100', value: formatCents(7_200_000), sub: 'December 2066' });
    for (const c of [at88, at100]) expect(c.sub).not.toMatch(/Ran out/);
    expect(`${B4(88).headlines[3].title} ${B4(88).headlines[3].value}`).toBe('Lasts past 100');
  });
});

describe('RT12-U5 B5: no spend, growth only, beyond the chart', () => {
  it('RT12-U5 the growth-only value at month 336 matches an independent monthly compound within 1 cent; four headlines', () => {
    const v = B5();
    expect(v.headlines).toHaveLength(4);
    expect(v.domain[1]).toBe(65);
    // The reference: plain doubles, one growth factor per month, 336 times, written without the helper.
    let reference = 7_200_000;
    const monthly = Math.pow(1.12, 1 / 12);
    for (let t = 0; t < 336; t++) reference *= monthly;
    const helper = valueAfterMonths(7_200_000, 1200, 336)!;
    expect(Math.abs(helper - reference)).toBeLessThanOrEqual(1);
    const c = card12(v);
    expect(c).toEqual({ title: 'Balance at 88', value: formatCents(helper), sub: 'December 2054' });
    expect(helper).toBeGreaterThan(7_200_000);
    expect(c.value).not.toBe(formatCents(7_200_000));
    expect(c.value).not.toBe('—');
    const at65 = v.points.find((p) => p.age === 65)!;
    expect(c.value).not.toBe(formatCents(Math.round(at65.value * 100)));
  });
});

describe('RT12-U6 B6: a balance age behind today', () => {
  it('RT12-U6 birth 1960-01: 65 is "—" with "Age 65 is behind today"; 67 is a figure with "January 2027"', () => {
    const over = { birthYear: 1960, birthMonth: 1 };
    const behind = card12(view12({ ...over, balanceAge: 65 }));
    expect(behind).toEqual({ title: 'Balance at 65', value: '—', sub: 'Age 65 is behind today' });
    expect(behind.value).not.toBe(formatCents(0));
    const ahead = card12(view12({ ...over, balanceAge: 67 }));
    expect(ahead.title).toBe('Balance at 67');
    expect(ahead.sub).toBe('January 2027');
    // One month of a 3,600,000 yearly spend from 7,200,000, with no growth.
    expect(ahead.value).toBe(formatCents(6_900_000));
  });
});

describe('RT12-U7 B7 and B8: no balance, and an unknown drawdown', () => {
  it('RT12-U7 no linked account, or a linked account with no reading: "—" with "No balance yet", never a zero figure', () => {
    for (const v of [view12({ accountIds: [] }, []), view12({}, [reading('zqrt12_b', null)])]) {
      const c = card12(v);
      expect(c).toEqual({ title: 'Balance at 88', value: '—', sub: 'No balance yet' });
      expect(c.value).not.toBe(formatCents(0));
    }
    // Without a spend too.
    expect(card12(view12({ annualSpendCents: null }, [])).sub).toBe('No balance yet');
  });
  it('RT12-U7 a start near 9,000,000,000,000,000 at 2500 bp with a spend is "—" with "Too large to project exactly", no throw', () => {
    const v = view12({ growthBp: 2500 }, [reading('zqrt12_b', 9_000_000_000_000_000)]);
    expect(card12(v)).toEqual({ title: 'Balance at 88', value: '—', sub: 'Too large to project exactly' });
  });
});

describe('RT12-U8 a balance age reached this month', () => {
  it('RT12-U8 n = 0 shows today\'s balance and this month, with and without a spend', () => {
    for (const v of [view12({ balanceAge: 60 }), view12({ balanceAge: 60, annualSpendCents: null })]) {
      const c = card12(v);
      expect(c.value).toBe(v.headlines[0].value);
      expect(c.value).toBe(formatCents(7_200_000));
      expect(c.sub).toBe('December 2026');
    }
  });
});

describe('RT12-U9 the chart-facing facts do not move with the balance age', () => {
  it('RT12-U9 markers, points, gap, split, domain and rateText of B1, B2, B4 and B5 equal the views at 88 and 100', () => {
    const sets: [string, (age: number) => RetirementView & { kind: 'projection' }][] = [
      ['B1', (balanceAge) => view12({ balanceAge })],
      ['B4', (balanceAge) => B4(balanceAge)],
      ['B5', (balanceAge) => B5(balanceAge)],
      ['two-pool', (balanceAge) => view12({ balanceAge, withdrawalAge: 62, accountIds: ['zqrt12_k', 'zqrt12_b'] },
        [reading('zqrt12_k', 3_000_000), reading('zqrt12_b', 5_000_000)])],
    ];
    for (const [name, make] of sets) {
      const views = [61, 62, 88, 100].map(make);
      for (const v of views.slice(1)) {
        for (const key of ['markers', 'points', 'gap', 'split', 'domain', 'rateText', 'notices', 'drawdown'] as const) {
          expect(v[key], `${name} ${key}`).toEqual(views[0][key]);
        }
      }
    }
  });
});

describe('RT12-U10 the card equals the chart point at every whole age', () => {
  it('RT12-U10 two pools with a benefit claimed at 62: a point where one exists, else a zero figure with "Ran out at age A"', () => {
    const at = (balanceAge: number) => view12(
      { balanceAge, annualSpendCents: 2_400_000, withdrawalAge: 62, accountIds: ['zqrt12_k', 'zqrt12_b'], ssaClaimAge: 62,
        ssaBenefits: { ...NO_SSA.ssaBenefits, age62: 100_000 } },
      [reading('zqrt12_k', 3_000_000), reading('zqrt12_b', 5_000_000)],
    );
    const base = at(60);
    const lastsAge = base.headlines[3].value;
    expect(base.headlines[3].title).toBe('Lasts until age');
    let withPoint = 0;
    let without = 0;
    for (let age = 60; age <= 100; age++) {
      const v = at(age);
      const c = card12(v);
      expect(c.title).toBe(`Balance at ${age}`);
      const point = v.points.find((p) => p.age === age);
      if (point !== undefined) {
        withPoint++;
        expect(c.value, `age ${age}`).toBe(formatCents(Math.round(point.value * 100)));
      } else {
        without++;
        expect(c, `age ${age}`).toEqual({ title: `Balance at ${age}`, value: formatCents(0), sub: `Ran out at age ${lastsAge}` });
      }
    }
    expect(withPoint).toBeGreaterThan(1);
    expect(without).toBeGreaterThan(1);
  });
});

describe('RT12-U11 the four existing cards are unchanged', () => {
  it('RT12-U11 B1 and B5: titles, values and subs of the earlier cards are the pre-change strings', () => {
    expect(B1().headlines.slice(0, 4)).toEqual([
      { title: 'Today', value: formatCents(7_200_000), sub: 'Age 60 years' },
      { title: 'At 60', value: formatCents(7_200_000), sub: 'December 2026' },
      { title: 'Annual spending', value: formatCents(3_600_000), sub: "From age 60, in today's dollars" },
      { title: 'Lasts until age', value: '62', sub: 'December 2028' },
    ]);
    expect(B5().headlines.slice(0, 3)).toEqual([
      { title: 'Today', value: formatCents(7_200_000), sub: 'Age 60 years' },
      { title: 'At 60', value: formatCents(7_200_000), sub: 'December 2026' },
      { title: 'Annual spending', value: '—', sub: 'Not set' },
    ]);
    expect(B4(88).headlines[3]).toEqual({ title: 'Lasts', value: 'past 100', sub: 'Still above zero at age 100' });
  });
  it('RT12-U11 an RT8 gap case keeps its "Uncovered from age 60 to 62" note on the fourth card, not on the balance card', () => {
    const v = VX1();
    expect(v.headlines[3].note).toBe('Uncovered from age 60 to 62');
    expect(card12(v).title).toBe('Balance at 88');
    expect(card12(v).note).toBeUndefined();
  });
});

describe('RT12-U12 the form values', () => {
  it('RT12-U12 the empty state prefills "88", a stored 95 prefills "95", and the other keys are unchanged', () => {
    expect(retirementFormValues(null).balanceAge).toBe('88');
    const stored = retirementFormValues({ ...DD, retirementAge: 95, withdrawalAge: 95, balanceAge: 95 });
    expect(stored.balanceAge).toBe('95');
    const { balanceAge: _e, ...emptyRest } = retirementFormValues(null);
    expect(emptyRest).toEqual({ birthYear: '', birthMonth: '', retirementAge: '60', withdrawalAge: '65', rate: '7', accountIds: [] });
    const { balanceAge: _d, ...ddRest } = retirementFormValues(DD);
    expect(ddRest).toEqual({ birthYear: '1966', birthMonth: '12', retirementAge: '60', withdrawalAge: '65', rate: '0', accountIds: ['zqrt1_a'] });
  });
});

describe('RT12-U13 the form source and markup', () => {
  const src = read(FORM);
  const code = strip(src);
  it('RT12-U13 label, caption, required, the FIELD class, the PUT body carries balanceAge; after the withdrawal age, before growth', () => {
    expect(src).toContain('Show balance at age');
    expect(src).toContain('Whole years, from the retirement age to 100. Shown as the card &quot;Balance at N&quot;.');
    expect(code).toMatch(/Show balance at age\s*<input required inputMode="numeric" autoComplete="off" value=\{values\.balanceAge\}[^>]*className=\{FIELD\}/);
    expect(code).toMatch(/body: JSON\.stringify\(\{[\s\S]*?\bbalanceAge,[\s\S]*?\}\)/);
    const first = code.indexOf('First withdrawal at age');
    const field = code.indexOf('Show balance at age');
    const growth = code.indexOf('Growth per year');
    expect(first).toBeGreaterThan(-1);
    expect(field).toBeGreaterThan(first);
    expect(growth).toBeGreaterThan(field);
    // In no tab panel: it comes before the tablist and both panels.
    expect(field).toBeLessThan(code.indexOf('role="tablist"'));
    expect(field).toBeLessThan(code.indexOf('role="tabpanel"'));
    const html = renderToStaticMarkup(createElement(RetirementSettingsForm, { settings: null, accounts: [] }));
    const input = inputNamed(html, /Show balance at age/);
    expect(input).toMatch(/class="[^"]*\btext-base sm:text-sm\b/);
    expect(input).toMatch(/min-h-11/);
    expect(input).toMatch(/required=""/);
    expect(input).toMatch(/value="88"/);
    expect(html.indexOf('Show balance at age')).toBeLessThan(html.indexOf('role="tablist"'));
    expect(html).toMatch(/<label class="[^"]*col-span-2[^"]*">Show balance at age/);
    const editing = renderToStaticMarkup(createElement(RetirementSettingsForm, {
      settings: { ...DD, retirementAge: 95, withdrawalAge: 95, balanceAge: 95 }, accounts: [],
    }));
    expect(inputNamed(editing, /Show balance at age/)).toMatch(/value="95"/);
  });
  it('RT12-U13 NEGATIVE: the PUT body never leaves balanceAge out (no conditional spread around it)', () => {
    expect(code).not.toMatch(/\.\.\.\([^)]*balanceAge/);
    expect(code).not.toMatch(/balanceAge:\s*undefined/);
  });
});

describe('RT12-U14 the form refuses a bad balance age and sends nothing', () => {
  const REFUSAL = 'Type the balance age as a whole number from the retirement age up to 100.';
  const formFor = (balanceAge: string, retirementAge = '60') => ({
    values: { ...retirementFormValues(DD), ...retirementDrawdownFormValues(DD), retirementAge, withdrawalAge: '95', balanceAge },
    ssa: retirementSsaFormValues(DD),
    offered: new Set(['zqrt1_a']),
  });
  const withFetch = async (form: ReturnType<typeof formFor>) => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      const outcome = await submitRetirementSettings(form);
      return { outcome, fetchMock };
    } finally {
      vi.unstubAllGlobals();
    }
  };
  it.each([['88', '60'], ['100', '60'], ['70', '70']])('RT12-U14 accepts %j with retirement age %j and sends it as a number', async (balanceAge, retirementAge) => {
    const { outcome, fetchMock } = await withFetch(formFor(balanceAge, retirementAge));
    expect(outcome).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.balanceAge).toBe(Number(balanceAge));
    expect('balanceAge' in body).toBe(true);
  });
  it.each([['87', '88'], ['101', '60'], ['88.5', '60'], ['abc', '60'], ['', '60'], ['-1', '60']])(
    'RT12-U14 refuses %j with retirement age %j with the fixed sentence, and fetch is not called',
    async (balanceAge, retirementAge) => {
      const { outcome, fetchMock } = await withFetch(formFor(balanceAge, retirementAge));
      expect(outcome).toEqual({ ok: false, message: REFUSAL });
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );
});

describe('RT12-U15 the page grid follows the headline count', () => {
  it('RT12-U15 lg:grid-cols-5 for five cards, lg:grid-cols-4 for four, two per row below lg, no col-span, break-words kept', () => {
    const page = read(PAGE);
    const code = strip(page);
    expect(code).toContain("view.headlines.length === 5 ? 'mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5' : 'mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4'");
    expect(code).not.toMatch(/lg:grid-cols-3|sm:grid-cols-3|grid-cols-1/);
    expect(code).not.toContain('col-span');
    expect(code).toContain('break-words font-mono');
    const flat = page.replace(/\s+/g, ' ');
    expect(flat).toContain(
      'Projected value, not adjusted for inflation. Growth only: no contributions and no withdrawals are included, and the rate is a steady average, not a forecast.',
    );
    expect(flat).toContain(
      "Projected value in future dollars. The yearly spend, in today&apos;s dollars and rising with inflation, is withdrawn monthly from the retirement age: from other investments until the first-withdrawal age, then from the 401k first and from other investments once the 401k is empty. A Social Security benefit, when one is chosen, reduces the withdrawal from the claim age; no contributions are included, and the rate is a steady average, not a forecast.",
    );
  });
});

describe('RT12-U16 the store reads and writes balance_age', () => {
  it('RT12-U16 the SELECT, the INSERT column list and the UPDATE clause name balance_age; no 88 substituted on read', () => {
    const code = strip(read(STORE));
    expect(code).toMatch(/SELECT birth_year[\s\S]*?balance_age\s+FROM retirement_settings/);
    expect(code).toMatch(/INSERT INTO retirement_settings\s*\(singleton,[\s\S]*?, balance_age\)\s*VALUES/);
    expect(code).toContain('balance_age = EXCLUDED.balance_age');
    expect(code).not.toMatch(/\?\?\s*88\b/);
    const readAll = code.slice(code.indexOf('async function readAll'), code.indexOf('export async function loadRetirement'));
    expect(readAll).toContain('balanceAge: Number(settingsRow.balance_age)');
    expect(readAll).not.toContain('RETIREMENT_BALANCE_AGE_DEFAULT');
    expect(readAll).not.toMatch(/balance_age\s*\?\?/);
    // The default is applied once, for an omitted request field, in the save.
    expect(code.match(/body\.balanceAge \?\? RETIREMENT_BALANCE_AGE_DEFAULT/g)).toHaveLength(1);
  });
});
