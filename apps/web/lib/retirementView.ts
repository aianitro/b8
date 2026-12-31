// Retirement projection (RT1) — WHAT THE PAGE SHOWS, as pure view logic: the three headline figures, the notices, the chart's
// ready-to-render points and markers, and the form's prefilled values. The page (`app/retirement/page.tsx`) is a thin
// server component over this, so every rule below is unit-tested without rendering (retirementUi.test.ts, RT1-U4..U8).
//
// NULL IS "—", NEVER A ZERO FIGURE. A missing start renders "—" in both balance headline slots and the chart gets no points at all, so it
// draws no series rather than a flat line at zero. A zero start is a real reading and renders as a zero figure.
//
// A PASSED AGE IS "Reached". It carries no value and no marker: a marker drawn at an age behind today would sit outside the
// axis, which starts at today.
//
// The chart's y value is dollars (`cents / 100`), for the axis and the tooltip only. Every figure the page states as text
// is formatted from the integer cents the projection returned, so the headline for an age and the chart point for that age
// come from the same integer.
//
// RT2 DRAWDOWN. With a yearly spend set, a fourth headline says how long the money lasts ("Lasts until age 62", the age in
// WHOLE years by owner decision GATES A0-3, floored, never rounded up; or "Lasts past 100"), the chart runs from today to
// the depletion instant or to age 100, a "Runs out" marker sits at the depletion instant, and a marker is drawn only when
// its age is inside that shorter or longer axis. With the spend null nothing here changes: three headlines, RT1's notices,
// markers and domain, so an existing row's page is RT1's exactly. The page's own copy (the subtitle and the footnote) is
// chosen by `drawdown` being null or not.

import type { RetirementAccountChoice, RetirementReading, RetirementSettings } from '@b8/contracts/retirement';
import { RETIREMENT_DEFAULTS, RETIREMENT_INFLATION_DEFAULT_BP, centsToDollarsText } from '@b8/contracts/retirement';
import { projectRetirement, startingValue, type RetirementLasts, type RetirementMilestone } from './domain/retirementProjection';

const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

/** Integer cents as whole dollars, or "—" for no value. */
export function formatCents(cents: number | null): string {
  return cents === null ? '—' : USD.format(cents / 100);
}

/** Basis points as a percent with at most two decimals and no trailing zeros: 700 is "7", 725 is "7.25", 750 is "7.5". */
export function basisPointsToPercentText(bp: number): string {
  const whole = Math.floor(bp / 100);
  const fraction = String(bp % 100).padStart(2, '0').replace(/0+$/, '');
  return fraction === '' ? String(whole) : `${whole}.${fraction}`;
}

/** A growth rate for display: "7%", "7.25%". */
export function formatRate(bp: number): string {
  return `${basisPointsToPercentText(bp)}%`;
}

/** One headline slot: "Reached" for an age behind today, "—" for no value, else the figure. */
export function milestoneText(m: RetirementMilestone): string {
  return m.status === 'passed' ? 'Reached' : formatCents(m.valueCents);
}

/** An age in whole months as words: "59 years 6 months", "60 years". */
export function ageText(ageMonths: number): string {
  const years = Math.floor(ageMonths / 12);
  const months = ageMonths % 12;
  return months === 0 ? `${years} years` : `${years} years ${months} month${months === 1 ? '' : 's'}`;
}

export interface RetirementChartPoint {
  /** The x value: whole for an age, fractional for today's point and for the depletion point. */
  age: number;
  /** Tooltip heading, e.g. "Age 60 · 2027" or "Today · age 59 years 6 months". */
  label: string;
  /** Dollars, for the axis and the tooltip only. Never null: a point with no value is left out. */
  value: number;
  today: boolean;
}

export interface RetirementChartMarker {
  age: number;
  label: 'Retire' | 'Withdrawals' | 'Runs out';
}

export interface RetirementHeadline {
  /** "Today", "At 60" (the stored age, never a fixed number), "Annual spending". RT2's fourth: "Lasts until age" or "Lasts". */
  title: string;
  value: string;
  /** "June 2027", or the reason a slot has no figure. */
  sub: string;
}

export type RetirementView =
  | { kind: 'empty' }
  | { kind: 'invalid'; message: string }
  | {
      kind: 'projection';
      ageMonths: number;
      rateText: string;
      /** Three slots (today, at the retirement age, the yearly spend); a fourth, "how long it lasts", with a spend. */
      headlines: RetirementHeadline[];
      /** RT2: null with no spend (the RT1 page); otherwise the line that states the spend. */
      drawdown: { spendText: string } | null;
      /** Sentences shown above the chart: why there is no figure, how many accounts are not counted, both ages reached. */
      notices: string[];
      points: RetirementChartPoint[];
      /** 401k vs other investments, as the 401k share of today's balance; null when only one kind has a balance. */
      split: RetirementChartSplit | null;
      markers: RetirementChartMarker[];
      domain: [number, number];
    };

/**
 * The chart draws 401k accounts and every other investment account as two stacked bands (owner 2026-12-30). Every account
 * grows at the one rate and a drawdown is taken in proportion, so each kind's share of the total never changes along the
 * projection: a band is the point's value times its share, and no second projection is run.
 */
export interface RetirementChartSplit {
  /** The 401k accounts' fraction of today's balance, strictly between 0 and 1. */
  k401Share: number;
}

/** A 401k by its stored subtype ("401k", "401(k)"); anything else is "other investments". */
export function isFourOhOneK(subtype: string | null): boolean {
  return subtype !== null && /^401\s*\(?k\)?$/i.test(subtype.trim());
}

/** The split of today's balance, or null when the 401k side or the other side holds nothing (one band is the old chart). */
export function retirementSplit(readings: readonly RetirementReading[], accounts: readonly RetirementAccountChoice[]): RetirementChartSplit | null {
  const subtype = new Map(accounts.map((a) => [a.id, a.subtype]));
  let k401 = 0;
  let total = 0;
  for (const r of readings) {
    if (r.valueCents === null) continue;
    total += r.valueCents;
    if (isFourOhOneK(subtype.get(r.accountId) ?? null)) k401 += r.valueCents;
  }
  if (total <= 0 || k401 <= 0 || k401 >= total) return null;
  return { k401Share: k401 / total };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthYear = (year: number, month: number) => `${MONTHS[month - 1]} ${year}`;

/**
 * The page's whole state from the stored settings, the linked readings and the database's date. `settings === null` is the
 * empty state (the form, prefilled with the defaults).
 */
export function buildRetirementView(input: {
  settings: RetirementSettings | null;
  readings: readonly RetirementReading[];
  today: string;
  /** The account choices, for the 401k / other split; omitted means one band. */
  accounts?: readonly RetirementAccountChoice[];
}): RetirementView {
  const { settings, readings, today, accounts = [] } = input;
  if (settings === null) return { kind: 'empty' };

  const start = startingValue(readings);
  const projection = projectRetirement({ ...settings, today, startCents: start.startCents });
  if (!projection.ok) {
    return {
      kind: 'invalid',
      message:
        projection.reason === 'age-order'
          ? 'The retirement age is after the first-withdrawal age. Edit the settings to fix it.'
          : 'The birth month is after this month. Edit the settings to fix it.',
    };
  }

  const spend = settings.annualSpendCents;
  const drawdown = projection.drawdown;
  const notices: string[] = [];
  if (start.linked === 0) notices.push('No investment account is linked yet, so there is nothing to project. Edit the settings to link one.');
  else if (start.startCents === null) notices.push('None of the linked accounts has a balance yet, so there is nothing to project.');
  else if (start.withoutReading > 0) {
    notices.push(`Today's value is not counting ${start.withoutReading} account${start.withoutReading === 1 ? '' : 's'} with no balance yet.`);
  }
  const { retirement, withdrawal } = projection;
  if (retirement.status === 'passed' && withdrawal.status === 'passed') {
    notices.push(
      // With a spend the chart runs on past today, so "only today's value is shown" would be false.
      start.startCents === null || drawdown !== undefined
        ? `Both ages, ${retirement.age} and ${withdrawal.age}, are already reached.`
        : `Both ages, ${retirement.age} and ${withdrawal.age}, are already reached, so only today's value is shown.`,
    );
  }

  const lasts = drawdown?.lasts ?? null;
  const milestoneSub = (m: RetirementMilestone) => (m.status === 'passed' ? `Age ${m.age} is behind today` : monthYear(m.year, m.month));
  // The third slot is the yearly spend the drawdown runs on (owner 2026-12-30, replaces "At <withdrawal age>"). It is a
  // setting, not a projection, so it shows even with no starting balance; blank spend is "—".
  const headlines: RetirementHeadline[] = [
    { title: 'Today', value: formatCents(start.startCents), sub: `Age ${ageText(projection.ageMonths)}` },
    { title: `At ${retirement.age}`, value: milestoneText(retirement), sub: milestoneSub(retirement) },
    spend === null
      ? { title: 'Annual spending', value: '—', sub: 'Not set' }
      : { title: 'Annual spending', value: formatCents(spend), sub: `From age ${retirement.age}, in today's dollars` },
  ];
  if (drawdown !== undefined) headlines.push(lastsHeadline(lasts, start.startCents === null));

  const points: RetirementChartPoint[] = projection.points.flatMap((p) =>
    p.valueCents === null
      ? []
      : [{
          age: p.age,
          label:
            p.kind === 'today'
              ? `Today · age ${ageText(projection.ageMonths)}`
              : p.kind === 'end'
                ? `Runs out · age ${ageText(projection.ageMonths + p.monthsAhead)} · ${monthYear(p.year, p.month)}`
                : `Age ${p.age} · ${monthYear(p.year, p.month)}`,
          value: p.valueCents / 100,
          today: p.kind === 'today',
        }]
  );

  // The axis runs from today to the withdrawal age, so every marker is inside it even when today is a fractional age.
  // With a known drawdown it runs to the last point instead (the depletion instant, or age 100), and the withdrawal age no
  // longer sets it.
  const from = projection.ageMonths / 12;
  const end = drawdown?.endMonths ?? null;
  const domain: [number, number] = end === null ? [from, Math.max(from, withdrawal.age)] : [from, (projection.ageMonths + end) / 12];

  // A marker only for an age that is not behind today, and only when there is a series to mark. An age reached this month
  // ('now') is exactly today's x (12 × age = ageMonths), so its marker sits on today's point. Without a spend the domain
  // always holds both ages, so the inside-the-axis test changes nothing there; with one, a "Withdrawals" line at 65
  // on a chart that ends at 62.5 would be drawn off the plot, so it is left out.
  const inside = (age: number) => age >= domain[0] && age <= domain[1];
  const markers: RetirementChartMarker[] = [];
  if (points.length > 0) {
    if (retirement.status !== 'passed' && inside(retirement.age)) markers.push({ age: retirement.age, label: 'Retire' });
    if (withdrawal.status !== 'passed' && inside(withdrawal.age)) markers.push({ age: withdrawal.age, label: 'Withdrawals' });
    if (lasts?.kind === 'until') markers.push({ age: (projection.ageMonths + lasts.monthsAhead) / 12, label: 'Runs out' });
  }

  return {
    kind: 'projection',
    ageMonths: projection.ageMonths,
    rateText: formatRate(settings.growthBp),
    headlines,
    drawdown: spend === null ? null : { spendText: spendText(spend, settings.inflationBp, retirement) },
    notices,
    points,
    split: retirementSplit(readings, accounts),
    markers,
    domain,
  };
}

/**
 * The fourth headline (RT2). The age is whole years, floored (GATES A0-3): depletion at 62 years 6 months reads "62",
 * never "63". Title and value joined by a space read "Lasts until age 62" or "Lasts past 100"; "—" when nothing is
 * projected (no balance yet) or the figures leave the range a double holds exactly.
 */
function lastsHeadline(lasts: RetirementLasts | null, noStart: boolean): RetirementHeadline {
  if (lasts === null) {
    return {
      title: 'Lasts until age',
      value: '—',
      sub: noStart ? 'No balance to spend from yet' : 'Too large to project exactly',
    };
  }
  if (lasts.kind === 'past') return { title: 'Lasts', value: `past ${lasts.age}`, sub: `Still above zero at age ${lasts.age}` };
  return { title: 'Lasts until age', value: String(Math.floor(lasts.ageMonths / 12)), sub: monthYear(lasts.year, lasts.month) };
}

/** The spend line: the amount, that it is in today's dollars, and the inflation it rises with (formatted as the growth rate). */
function spendText(spendCents: number, inflationBp: number, retirement: RetirementMilestone): string {
  const from = retirement.status === 'future' ? `from age ${retirement.age}` : 'from today';
  return `Spending ${formatCents(spendCents)} a year ${from}, in today's dollars, rising with inflation at ${formatRate(inflationBp)} a year.`;
}

/** The form's starting values as text: the stored settings, or the defaults with the birth fields blank (empty state). */
export interface RetirementFormValues {
  birthYear: string;
  birthMonth: string;
  retirementAge: string;
  withdrawalAge: string;
  rate: string;
  accountIds: string[];
}

export function retirementFormValues(settings: RetirementSettings | null): RetirementFormValues {
  if (settings === null) {
    return {
      birthYear: '',
      birthMonth: '',
      retirementAge: String(RETIREMENT_DEFAULTS.retirementAge),
      withdrawalAge: String(RETIREMENT_DEFAULTS.withdrawalAge),
      rate: basisPointsToPercentText(RETIREMENT_DEFAULTS.growthBp),
      accountIds: [],
    };
  }
  return {
    birthYear: String(settings.birthYear),
    birthMonth: String(settings.birthMonth),
    retirementAge: String(settings.retirementAge),
    withdrawalAge: String(settings.withdrawalAge),
    rate: basisPointsToPercentText(settings.growthBp),
    accountIds: [...settings.accountIds],
  };
}

/**
 * The two RT2 fields' starting text, kept apart from `retirementFormValues` so RT1's prefill is unchanged: the stored
 * spend as dollars text (blank when there is none, so blank still means "no drawdown") and the inflation rate as a percent
 * (3 for the empty state).
 */
export interface RetirementDrawdownFormValues {
  spend: string;
  inflation: string;
}

export function retirementDrawdownFormValues(settings: RetirementSettings | null): RetirementDrawdownFormValues {
  if (settings === null) return { spend: '', inflation: basisPointsToPercentText(RETIREMENT_INFLATION_DEFAULT_BP) };
  return {
    spend: settings.annualSpendCents === null ? '' : centsToDollarsText(settings.annualSpendCents),
    inflation: basisPointsToPercentText(settings.inflationBp),
  };
}

export { MONTHS as RETIREMENT_MONTH_NAMES };
