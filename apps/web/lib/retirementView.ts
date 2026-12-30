// Retirement projection (RT1) — WHAT THE PAGE SHOWS, as pure view logic: the three headline figures, the notices, the chart's
// ready-to-render points and markers, and the form's prefilled values. The page (`app/retirement/page.tsx`) is a thin
// server component over this, so every rule below is unit-tested without rendering (retirementUi.test.ts, RT1-U4..U8).
//
// NULL IS "—", NEVER A ZERO FIGURE. A missing start renders "—" in all three headline slots and the chart gets no points at all, so it
// draws no series rather than a flat line at zero. A zero start is a real reading and renders as a zero figure.
//
// A PASSED AGE IS "Reached". It carries no value and no marker: a marker drawn at an age behind today would sit outside the
// axis, which starts at today.
//
// The chart's y value is dollars (`cents / 100`), for the axis and the tooltip only. Every figure the page states as text
// is formatted from the integer cents the projection returned, so the headline for an age and the chart point for that age
// come from the same integer.

import type { RetirementReading, RetirementSettings } from '@b8/contracts/retirement';
import { RETIREMENT_DEFAULTS } from '@b8/contracts/retirement';
import { projectRetirement, startingValue, type RetirementMilestone } from './domain/retirementProjection';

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
  /** The x value: whole for an age, fractional for today's point. */
  age: number;
  /** Tooltip heading, e.g. "Age 60 · 2027" or "Today · age 59 years 6 months". */
  label: string;
  /** Dollars, for the axis and the tooltip only. Never null: a point with no value is left out. */
  value: number;
  today: boolean;
}

export interface RetirementChartMarker {
  age: number;
  label: 'Retire' | '401k withdrawals';
}

export interface RetirementHeadline {
  /** "Today", "At 60", "At 65": the stored ages, never fixed numbers. */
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
      headlines: [RetirementHeadline, RetirementHeadline, RetirementHeadline];
      /** Sentences shown above the chart: why there is no figure, how many accounts are not counted, both ages reached. */
      notices: string[];
      points: RetirementChartPoint[];
      markers: RetirementChartMarker[];
      domain: [number, number];
    };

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
}): RetirementView {
  const { settings, readings, today } = input;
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

  const notices: string[] = [];
  if (start.linked === 0) notices.push('No retirement account is linked yet, so there is nothing to project. Edit the settings to link one.');
  else if (start.startCents === null) notices.push('None of the linked accounts has a balance yet, so there is nothing to project.');
  else if (start.withoutReading > 0) {
    notices.push(`Today's value is not counting ${start.withoutReading} account${start.withoutReading === 1 ? '' : 's'} with no balance yet.`);
  }
  const { retirement, withdrawal } = projection;
  if (retirement.status === 'passed' && withdrawal.status === 'passed') {
    notices.push(
      start.startCents === null
        ? `Both ages, ${retirement.age} and ${withdrawal.age}, are already reached.`
        : `Both ages, ${retirement.age} and ${withdrawal.age}, are already reached, so only today's value is shown.`,
    );
  }

  const milestoneSub = (m: RetirementMilestone) => (m.status === 'passed' ? `Age ${m.age} is behind today` : monthYear(m.year, m.month));
  const headlines: [RetirementHeadline, RetirementHeadline, RetirementHeadline] = [
    { title: 'Today', value: formatCents(start.startCents), sub: `Age ${ageText(projection.ageMonths)}` },
    { title: `At ${retirement.age}`, value: milestoneText(retirement), sub: milestoneSub(retirement) },
    { title: `At ${withdrawal.age}`, value: milestoneText(withdrawal), sub: milestoneSub(withdrawal) },
  ];

  const points: RetirementChartPoint[] = projection.points.flatMap((p) =>
    p.valueCents === null
      ? []
      : [{
          age: p.age,
          label: p.kind === 'today' ? `Today · age ${ageText(projection.ageMonths)}` : `Age ${p.age} · ${monthYear(p.year, p.month)}`,
          value: p.valueCents / 100,
          today: p.kind === 'today',
        }]
  );

  // A marker only for an age that is not behind today, and only when there is a series to mark. An age reached this month
  // ('now') is exactly today's x (12 × age = ageMonths), so its marker sits on today's point.
  const markers: RetirementChartMarker[] = [];
  if (points.length > 0) {
    if (retirement.status !== 'passed') markers.push({ age: retirement.age, label: 'Retire' });
    if (withdrawal.status !== 'passed') markers.push({ age: withdrawal.age, label: '401k withdrawals' });
  }

  // The axis runs from today to the withdrawal age, so every marker is inside it even when today is a fractional age.
  const from = projection.ageMonths / 12;
  const domain: [number, number] = [from, Math.max(from, withdrawal.age)];

  return { kind: 'projection', ageMonths: projection.ageMonths, rateText: formatRate(settings.growthBp), headlines, notices, points, markers, domain };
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

export { MONTHS as RETIREMENT_MONTH_NAMES };
