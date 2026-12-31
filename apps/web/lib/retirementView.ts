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
//
// RT8 TWO POOLS (plan/tasks/RT8-retirement-withdrawal-order). RT8 supersedes RT5 proportional bands: the readings are summed
// into a 401k pool and an other-investments pool here (`retirementPools`), the projection runs both, and each chart point
// carries the two real per-pool balances it returned. When the money outside the 401k runs out before the withdrawal age,
// the stretch until that age is "uncovered": the fourth card gains one line ("Uncovered from age 60 to 62") and the chart
// gets a shaded band over the same ages. A gap is not depletion, so the "Lasts until" figure is unchanged by it.
//
// RT9 SOCIAL SECURITY (plan/tasks/RT9-retirement-ssa-benefits). The settings carry a claim age and nine typed monthly
// amounts; the projection subtracts the chosen age's amount from each withdrawal from the claim month. Here that adds one
// chart marker, "Claims SSA", at the claim age, drawn only beside a benefit in force (an amount above 0 typed for exactly
// that age, and a spend), a known "lasts", a claim age not behind today and inside the axis: a marker at an age already
// passed, or after the money ran out, would mark something the chart does not show. The card line's end age is now the
// gap's own end, floored like its start, because a benefit can close the gap before the withdrawal age; when the gap
// runs to that age the floor is the stored age exactly, as before. No headline changes: "Annual spending" keeps the typed
// spend, not the net. The SSA tab's text values and their parse live here too (`retirementSsaFormValues`,
// `parseSsaForm`), so the form's blank-is-null rule and its refusal sentence are unit-tested without rendering.
//
// RT10 TOOLTIP SECTIONS (plan/tasks/RT10-retirement-tooltip-sources, owner D1-D5, GATES A0). Every point now carries two
// ready lists for the chart's tooltip. `balances` is the pools at that point (`balanceLines`). `source` is where the
// spending of the window that STARTS at the point comes from: the months n ≤ t < min(n + 12, E), E the drawdown's end, so
// a partial last year uses only the months left and the 'end' point has none. Each of the four amounts (401k, Social
// Security, which is the full benefit since RT11, other investments, uncovered) is the sum of the projection's unrounded
// monthly draws over the window, rounded ONCE to whole cents; rounding each month first would put a year's figure a few
// cents off the exact sum. The percentages are of the lines shown, so they add to exactly 100 (`sourceLines`). Nothing
// here changes a figure the page showed before: the new keys sit beside the old ones and are read from facts the
// projection already decided.
//
// RT11 ONE SSA FIGURE (plan/tasks/RT11-retirement-ssa-full-benefit, owner D1-D3, GATES A0). The projection now saves a
// benefit's surplus above the spend into the other investments, and its SSA draw is the FULL benefit of each month. So the
// tooltip's Source "Social Security" line, the sentence under it and the SSA track all show ONE number per point, the
// point's `ssa`: the full benefit summed over the same window as Source (n ≤ t < min(n + 12, E)), counting only the months
// from max(S, F), because benefit months before the first withdrawal are neither spent nor banked (A0-1). It is rounded once
// from the unrounded monthly amounts, and it is read from the very sum Source reads, so the three places cannot disagree.
// `ssaMonths` is how many benefit months that window holds (1 to 12): the sentence says "a year" only for twelve and "over
// the next N months" otherwise, and the monthly figure is the window's average (`ssaMonthlyCents`), never the sum over 12,
// so a claim-year or closing-year window does not understate the benefit. The end point has an empty window and no figure.
//
// RT12 BALANCE AT N (plan/tasks/RT12-retirement-balance-at-age, owner D1-D3, GATES A0). One more headline, always the LAST
// one, "Balance at N", N the stored `balanceAge`: four cards without a spend, five with one. Its figure is READ from what the
// projection already returned, never from a second projection: with a spend it is `drawdown.monthlyCents[n]`, the very
// array the chart's points are read from, so the card equals the chart point at age N to the cent; with no spend it is
// RT1's growth-only `valueAfterMonths(start, growth, n)`, which is also how RT1's points are built, and which keeps going
// past the withdrawal age where the chart stops. n = 12 × N − ageMonths, from the projection's month-only age, so no clock
// is read. The branches, first match wins (`balanceHeadline`): no balance, an age behind today, an unknown drawdown, money
// already gone (EQUAL to the depletion month counts as gone, because the reported balance there is already 0), otherwise
// the figure. "—" is every unknown; a zero figure is shown only when the money has run out, and the age in "Ran out at age
// A" is floored exactly as the "Lasts until age" card floors it, so the two cards never name different ages.

import type { RetirementAccountChoice, RetirementReading, RetirementSettings } from '@b8/contracts/retirement';
import {
  RETIREMENT_BALANCE_AGE_DEFAULT,
  RETIREMENT_DEFAULTS,
  RETIREMENT_INFLATION_DEFAULT_BP,
  RETIREMENT_MAX_SSA_MONTHLY_CENTS,
  RETIREMENT_SSA_AGES,
  centsToDollarsText,
  dollarsToCents,
} from '@b8/contracts/retirement';
import {
  projectRetirement,
  ssaKey,
  startingValue,
  valueAfterMonths,
  type RetirementLasts,
  type RetirementMilestone,
  type RetirementMonthlyDraws,
} from './domain/retirementProjection';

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
  /**
   * RT8, only when the view has a `split`: the 401k pool and the other investments at this point, in dollars, from the
   * projection's per-pool integer cents. `k401 + other` is `value` to the cent (the other band is the total minus the 401k
   * band), so the stacked top of the chart is the total line.
   */
  k401?: number;
  other?: number;
  /**
   * RT11: the FULL Social Security benefit of the window starting at this point, in dollars: the projection's unrounded
   * monthly benefits over the benefit months of n ≤ t < min(n + 12, E) from max(S, F), summed and rounded once to cents,
   * divided by 100 only here. The Source "Social Security" line carries the same cents, the sentence prints it and the SSA
   * track plots it. Present only for a benefit in force beside a known drawdown, with at least one benefit month in the
   * window and at least `TIP_LINE_MIN_CENTS`, so the three places agree on whether to show it; absent at the end point.
   */
  ssa?: number;
  /** RT11: the number of benefit months in that window (1 to 12), present exactly when `ssa` is. */
  ssaMonths?: number;
  /**
   * RT10: the tooltip's Balances lines, in order 401k, Other investments, Total, integer cents. A pool line is present only
   * when its cents would display as at least one whole dollar (50 cents or more); Total only beside two pool lines, or
   * alone (at 0 at an 'end' point) when neither shows. Carried on every point, with or without a `split`, so a single-pool
   * chart still names the pool that holds the money. The other value is the total minus the 401k, to the cent.
   */
  balances: RetirementTipLine[];
  /**
   * RT10: where the spending of the window starting at this point comes from (the tooltip's Source section). Absent when
   * no line would show: no spend, a spend of 0, a window wholly before the retirement age, an 'end' point (or age 100),
   * an unknown drawdown.
   */
  source?: RetirementPointSource;
}

/** RT10: one tooltip line. `cents` is integer cents (nominal dollars of that point's year). */
export interface RetirementTipLine {
  key: 'k401' | 'ssa' | 'other' | 'uncovered' | 'total';
  cents: number;
}

/** RT10: the Source section of one point. */
export interface RetirementPointSource {
  /** The window's length, min(n + 12, E) − n, for the "next N months" hint. */
  months: number;
  /** The shown lines in the order 401k, Social Security, Other investments, Uncovered; percents add to exactly 100. */
  lines: (RetirementTipLine & { key: 'k401' | 'ssa' | 'other' | 'uncovered'; percent: number })[];
}

export interface RetirementChartMarker {
  age: number;
  label: 'Retire' | 'Withdrawals' | 'Claims SSA' | 'Runs out';
}

export interface RetirementHeadline {
  /** "Today", "At 60" (the stored age, never a fixed number), "Annual spending". RT2's fourth: "Lasts until age" or "Lasts". */
  title: string;
  value: string;
  /** "June 2027", or the reason a slot has no figure. */
  sub: string;
  /**
   * RT8: one extra small line on the "Lasts" card, "Uncovered from age 60 to 62", present only when there is a gap. RT9: the
   * end age is the gap's end floored, which is the withdrawal age unless a benefit closed the gap first.
   */
  note?: string;
}

/** RT8: the uncovered stretch on the chart's age axis, from the first gap month's age to its end (the withdrawal age, or RT9's claim age). */
export interface RetirementChartGap {
  from: number;
  to: number;
  /** Whether the band is wide enough to carry its "Uncovered" label (`uncoveredLabelFits`). The band is drawn either way. */
  label: boolean;
}

/**
 * The narrowest uncovered band, as a share of the chart's x-domain, that still carries its "Uncovered" label (GATES A2-2,
 * REVIEW-1 N1). The label sits inside the band's top-left and is about seventy pixels wide at 12 px; a one-month band on a
 * forty-year axis is a sliver, and the label would spill out of it onto "Runs out" or the plot's edge. Eight percent of a
 * phone-width plot is roughly the label's own width, so below it the band is drawn bare and the card line still names the
 * ages.
 */
export const UNCOVERED_LABEL_MIN_SHARE = 0.08;

/** RT8: true when the gap band spans at least `UNCOVERED_LABEL_MIN_SHARE` of the domain's width. */
export function uncoveredLabelFits(span: { from: number; to: number }, domain: [number, number]): boolean {
  const width = domain[1] - domain[0];
  if (!(width > 0)) return false;
  return (span.to - span.from) / width >= UNCOVERED_LABEL_MIN_SHARE;
}

export type RetirementView =
  | { kind: 'empty' }
  | { kind: 'invalid'; message: string }
  | {
      kind: 'projection';
      ageMonths: number;
      rateText: string;
      /**
   * Three slots (today, at the retirement age, the yearly spend); a fourth, "how long it lasts", with a spend. RT12: then
   * "Balance at N", always last, so four without a spend and five with one; indices 0 to 3 keep their meaning.
   */
      headlines: RetirementHeadline[];
      /** RT2: null with no spend (the RT1 page); otherwise the line that states the spend. */
      drawdown: { spendText: string } | null;
      /** Sentences shown above the chart: why there is no figure, how many accounts are not counted, both ages reached. */
      notices: string[];
      points: RetirementChartPoint[];
      /** 401k vs other investments today; null when only one kind has a balance (one band, RT5's single series). */
      split: RetirementChartSplit | null;
      /** RT8: the uncovered stretch; null when there is none, no spend, no start, or an unknown drawdown. */
      gap: RetirementChartGap | null;
      markers: RetirementChartMarker[];
      domain: [number, number];
    };

/**
 * The chart draws 401k accounts and every other investment account as two stacked bands (owner 2026-12-30).
 * RT8 supersedes RT5 proportional bands: the band values are the projection's real per-pool balances, carried on each
 * point (`k401`, `other`). This only says that both kinds hold money today, so two bands are drawn.
 */
export interface RetirementChartSplit {
  /** Today's 401k pool, integer cents, above 0. */
  k401Cents: number;
  /** Today's other-investments pool, integer cents, above 0. */
  otherCents: number;
}

/** A 401k by its stored subtype ("401k", "401(k)"); anything else is "other investments". */
export function isFourOhOneK(subtype: string | null): boolean {
  return subtype !== null && /^401\s*\(?k\)?$/i.test(subtype.trim());
}

/**
 * The two starting pools (RT8), as integer sums of the readings that exist. A pool with no account holding a reading is
 * null, never a summed 0. A reading whose account is not among the choices, or whose subtype is not a 401k, is other
 * investments; with `accounts` empty every reading is.
 */
export function retirementPools(
  readings: readonly RetirementReading[],
  accounts: readonly RetirementAccountChoice[],
): { k401Cents: number | null; otherCents: number | null } {
  const subtype = new Map(accounts.map((a) => [a.id, a.subtype]));
  let k401: number | null = null;
  let other: number | null = null;
  for (const r of readings) {
    if (r.valueCents === null) continue;
    if (isFourOhOneK(subtype.get(r.accountId) ?? null)) k401 = (k401 ?? 0) + r.valueCents;
    else other = (other ?? 0) + r.valueCents;
  }
  return { k401Cents: k401, otherCents: other };
}

/** Today's two pools when both hold money, or null when the 401k side or the other side holds nothing (one band). */
export function retirementSplit(readings: readonly RetirementReading[], accounts: readonly RetirementAccountChoice[]): RetirementChartSplit | null {
  const { k401Cents, otherCents } = retirementPools(readings, accounts);
  if (k401Cents === null || otherCents === null || k401Cents <= 0 || otherCents <= 0) return null;
  return { k401Cents, otherCents };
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
  const pools = retirementPools(readings, accounts);
  const projection = projectRetirement({ ...settings, today, startCents: start.startCents, k401StartCents: pools.k401Cents });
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
  // RT8: the uncovered stretch, only beside a known "lasts" (an unknown drawdown claims no gap). Its start age is whole
  // years, floored, as the "Lasts until" age is (spec Q2). RT9: its end is floored the same way; a gap that runs to V ends
  // at exactly the stored withdrawal age (V > 0 whenever there is a gap), so RT8's line is unchanged, and a gap the benefit
  // closes ends at the claim age (or the retirement age, if the claim came first).
  const gapMonths = lasts === null ? null : (drawdown?.gap ?? null);
  const gapSpan =
    gapMonths === null ? null : { from: (projection.ageMonths + gapMonths.startMonths) / 12, to: (projection.ageMonths + gapMonths.endMonths) / 12 };
  if (drawdown !== undefined) {
    const card = lastsHeadline(lasts, start.startCents === null);
    headlines.push(gapSpan === null ? card : { ...card, note: `Uncovered from age ${Math.floor(gapSpan.from)} to ${Math.floor(gapSpan.to)}` });
  }
  // RT12: the balance card, last, in every projection view (see the header and `balanceHeadline`).
  headlines.push(
    balanceHeadline({
      balanceAge: settings.balanceAge,
      birthYear: settings.birthYear,
      birthMonth: settings.birthMonth,
      ageMonths: projection.ageMonths,
      startCents: start.startCents,
      growthBp: settings.growthBp,
      drawdown: drawdown === undefined ? null : { lasts, monthlyCents: drawdown.monthlyCents },
    }),
  );

  // RT8: the 401k band of month n. With a spend it is the drawdown's own per-pool figure; with none (or for today's
  // point of an unknown drawdown) it is the 401k pool grown alone, which is the RT1 expression of that pool.
  const split = retirementSplit(readings, accounts);
  const k401At = (n: number): number | null => {
    if (drawdown !== undefined && n < drawdown.monthlyK401Cents.length) return drawdown.monthlyK401Cents[n];
    return pools.k401Cents === null ? 0 : valueAfterMonths(pools.k401Cents, settings.growthBp, n);
  };

  // RT10: the window sums of month n, only beside a known drawdown (the arrays are empty for an unknown one).
  const draws = lasts === null ? null : (drawdown?.monthlyDraws ?? null);
  const drawEnd = drawdown?.endMonths ?? null;
  const sourceAt = (n: number): RetirementPointSource | undefined =>
    draws === null || drawEnd === null ? undefined : windowSource(draws, n, drawEnd);
  // RT11: the full benefit of the same window, only for a benefit in force (see the header).
  const benefit = drawdown?.ssa;
  const ssaAt = (n: number): WindowSsa | undefined =>
    benefit === undefined || draws === null || drawEnd === null || drawdown === undefined
      ? undefined
      : windowSsa(draws, n, drawEnd, Math.max(benefit.claimMonths, drawdown.firstWithdrawalMonths));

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
          ...(split === null ? {} : bandsAt(p.valueCents, k401At(p.monthsAhead))),
          ...ssaFields(ssaAt(p.monthsAhead)),
          balances: balanceLines(p.valueCents, k401At(p.monthsAhead)),
          ...(sourceAt(p.monthsAhead) === undefined ? {} : { source: sourceAt(p.monthsAhead)! }),
        }]
  );

  // The axis runs from today to the withdrawal age, so every marker is inside it even when today is a fractional age.
  // With a known drawdown it runs to the last point instead (the depletion instant, or age 100), and the withdrawal age no
  // longer sets it.
  const from = projection.ageMonths / 12;
  const end = drawdown?.endMonths ?? null;
  const domain: [number, number] = end === null ? [from, Math.max(from, withdrawal.age)] : [from, (projection.ageMonths + end) / 12];
  // The band's label is decided here, against the domain, so the chart stays a drawing of ready facts (GATES A2-2).
  const gap: RetirementChartGap | null = gapSpan === null ? null : { ...gapSpan, label: uncoveredLabelFits(gapSpan, domain) };

  // A marker only for an age that is not behind today, and only when there is a series to mark. An age reached this month
  // ('now') is exactly today's x (12 × age = ageMonths), so its marker sits on today's point. Without a spend the domain
  // always holds both ages, so the inside-the-axis test changes nothing there; with one, a "Withdrawals" line at 65
  // on a chart that ends at 62.5 would be drawn off the plot, so it is left out.
  const inside = (age: number) => age >= domain[0] && age <= domain[1];
  const markers: RetirementChartMarker[] = [];
  if (points.length > 0) {
    if (retirement.status !== 'passed' && inside(retirement.age)) markers.push({ age: retirement.age, label: 'Retire' });
    if (withdrawal.status !== 'passed' && inside(withdrawal.age)) markers.push({ age: withdrawal.age, label: 'Withdrawals' });
    // RT9: `drawdown.ssa` exists only for a benefit in force. A claim age reached this month (claimMonths 0) sits on today's
    // x; one behind today, or past the end of a drawdown that ran out first, is left off.
    const ssa = drawdown?.ssa;
    if (ssa !== undefined && lasts !== null && ssa.claimMonths >= 0 && inside(ssa.claimAge)) markers.push({ age: ssa.claimAge, label: 'Claims SSA' });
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
    split,
    gap,
    markers,
    domain,
  };
}

/**
 * The two bands of one point in dollars (RT8): the 401k is its own once-rounded cents and the other investments are the
 * total minus that, so the two add to the point's value exactly and neither is drawn below zero.
 */
function bandsAt(totalCents: number, k401Cents: number | null): { k401: number; other: number } {
  const k = Math.min(Math.max(k401Cents ?? 0, 0), totalCents);
  return { k401: k / 100, other: (totalCents - k) / 100 };
}

/**
 * RT10: the smallest once-rounded amount a tooltip line shows. The tooltip prints whole dollars, so 50 cents is the first
 * amount that reads as one whole dollar; below it the line would read as a zero, and a zero line is noise (and, in Source,
 * a share of nothing). Hidden lines are also left out of the percentage base.
 */
export const TIP_LINE_MIN_CENTS = 50;

/**
 * RT10: the Balances lines of one point. The pools are split exactly as `bandsAt` splits the bands (the 401k clamped into
 * [0, total], the other investments the total minus it), so the two lines are the two bands to the cent. Total is drawn
 * only beside two pool lines: with one it would repeat that line, and with none (the 'end' point, where the money is gone)
 * it is the one line, so the tooltip is never empty.
 */
export function balanceLines(totalCents: number, k401Cents: number | null): RetirementTipLine[] {
  const k = Math.min(Math.max(k401Cents ?? 0, 0), totalCents);
  const pools: RetirementTipLine[] = [
    { key: 'k401' as const, cents: k },
    { key: 'other' as const, cents: totalCents - k },
  ].filter((l) => l.cents >= TIP_LINE_MIN_CENTS);
  if (pools.length === 1) return pools;
  return [...pools, { key: 'total', cents: totalCents }];
}

/** Half away from zero for a non-negative sum, normalised so it is never -0. */
const roundCents = (x: number): number => {
  const r = x < 0 ? -Math.round(-x) : Math.round(x);
  return r === 0 ? 0 : r;
};

/**
 * RT10: the Source section of the window that starts at month n: months n ≤ t < min(n + 12, E). The draws are 0 before
 * the first withdrawal month, so a window that opens before the retirement age counts only the months from it, and one that
 * lies wholly before it has nothing to show. Each source's year is its unrounded monthly amounts summed, then rounded once.
 */
export function windowSource(draws: RetirementMonthlyDraws, n: number, endMonths: number): RetirementPointSource | undefined {
  const stop = Math.min(n + 12, endMonths);
  if (!(stop > n)) return undefined;
  const sum = (a: readonly number[]) => {
    let s = 0;
    for (let t = n; t < stop; t++) s += a[t] ?? 0;
    return roundCents(s);
  };
  const lines = sourceLines({ k401: sum(draws.k401), ssa: sum(draws.ssa), other: sum(draws.other), uncovered: sum(draws.uncovered) });
  return lines.length === 0 ? undefined : { months: stop - n, lines };
}

/** RT11: the full benefit of one window, once-rounded cents, and how many benefit months it counts. */
export interface WindowSsa {
  cents: number;
  months: number;
}

/**
 * RT11: the full Social Security benefit of the window that starts at month n, the months n ≤ t < min(n + 12, E) from
 * `fromMonths` = max(S, F) on. The sum runs over exactly the indexes `windowSource` sums (the draw is 0 outside the benefit
 * months), in the same order, so its once-rounded cents are the Source line's to the cent. Undefined when the window holds
 * no benefit month or the sum would not show as a whole dollar.
 */
export function windowSsa(draws: RetirementMonthlyDraws, n: number, endMonths: number, fromMonths: number): WindowSsa | undefined {
  const stop = Math.min(n + 12, endMonths);
  const months = stop - Math.max(n, fromMonths);
  if (!(months >= 1)) return undefined;
  let s = 0;
  for (let t = n; t < stop; t++) s += draws.ssa[t] ?? 0;
  const cents = roundCents(s);
  return cents >= TIP_LINE_MIN_CENTS ? { cents, months } : undefined;
}

/** RT11: a window's figure as the point's two keys, or none. */
function ssaFields(w: WindowSsa | undefined): { ssa?: number; ssaMonths?: number } {
  return w === undefined ? {} : { ssa: w.cents / 100, ssaMonths: w.months };
}

/**
 * RT11: the monthly figure of a point's SSA window, integer cents: the once-rounded window sum divided by the number of
 * benefit months it counts, rounded half away from zero. For a full window that is the yearly figure over 12; for a
 * partial one it is the average of the months counted, never the sum over 12. Null when the point carries no figure.
 */
export function ssaMonthlyCents(point: Pick<RetirementChartPoint, 'ssa' | 'ssaMonths'>): number | null {
  if (point.ssa === undefined || point.ssaMonths === undefined || !(point.ssaMonths >= 1)) return null;
  return roundCents(Math.round(point.ssa * 100) / point.ssaMonths);
}

/** The tie tolerance of two shares' fractional parts (spec "Yearly amounts and shares"). */
const SHARE_TIE = 1e-9;

/**
 * RT10: the shown Source lines and their whole-number shares, from four once-rounded cent amounts. A line shows when it
 * is at least `TIP_LINE_MIN_CENTS`. The shares are of the SHOWN lines' sum B, by the largest-remainder rule: each takes the
 * floor of amount / B × 100, and the points still missing to 100 go one each to the largest fractional parts. Fractional
 * parts within 1e-9 are ties, and a tie goes in the fixed order 401k, Social Security, Other investments, Uncovered, never
 * in whatever order a sort happens to leave equal elements, so three exact thirds always read 34 / 33 / 33 with the extra
 * point on the 401k. Rounding each share on its own would give 33 + 33 + 33 = 99. A shown line may read 0% (a one-dollar
 * line in a very large year); that is accepted (spec Q4), and it keeps the shares adding to 100.
 */
export function sourceLines(amounts: { k401: number; ssa: number; other: number; uncovered: number }): RetirementPointSource['lines'] {
  const shown = (['k401', 'ssa', 'other', 'uncovered'] as const)
    .map((key) => ({ key, cents: amounts[key] }))
    .filter((l) => l.cents >= TIP_LINE_MIN_CENTS);
  if (shown.length === 0) return [];
  const base = shown.reduce((s, l) => s + l.cents, 0);
  const exact = shown.map((l) => (l.cents * 100) / base);
  const floors = exact.map((x) => Math.floor(x));
  let missing = 100 - floors.reduce((s, x) => s + x, 0);
  // Indexes by fractional part, largest first; `shown` is already in the fixed order, so a tie keeps the earlier index.
  const order = shown.map((_l, i) => i).sort((a, b) => {
    const d = exact[b] - floors[b] - (exact[a] - floors[a]);
    return Math.abs(d) < SHARE_TIE ? a - b : d;
  });
  const percent = [...floors];
  for (const i of order) {
    if (missing <= 0) break;
    percent[i]++;
    missing--;
  }
  return shown.map((l, i) => ({ ...l, percent: percent[i] }));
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

/**
 * RT12: the "Balance at N" card. n = 12 × N − ageMonths is the whole months from today's month to the birthday month of
 * age N. The first branch that applies wins (spec "The card, fully stated"):
 *   1. no starting balance: "—", "No balance yet";
 *   2. n < 0: "—", "Age N is behind today" (the same words the "At <age>" card uses for a passed age);
 *   3. a spend whose drawdown is unknown (an overflow): "—", the "Lasts" card's own "Too large to project exactly";
 *   4. a spend that runs out at or before month n: a zero figure, "Ran out at age A", A floored like "Lasts until age";
 *   5. otherwise the reported balance at month n with the birthday's month and year.
 * Branch 4 uses `<=`: at the depletion month itself the reported balance is already 0, so calling it "still positive"
 * would show a month under a zero figure. With a spend that lasts past 100, `monthlyCents` holds every month up to age 100,
 * and N is at most 100, so month n is always in it. Without a spend the growth-only value has no overflow branch in the
 * spec; if `valueAfterMonths` leaves the exact range (a figure far beyond any real one), the card shows "—" with the same
 * "Too large to project exactly" rather than a month under a dash, so "—" always carries its reason.
 */
function balanceHeadline(input: {
  balanceAge: number;
  birthYear: number;
  birthMonth: number;
  ageMonths: number;
  startCents: number | null;
  growthBp: number;
  /** Null with no spend; otherwise the drawdown's "lasts" and its reported monthly balances. */
  drawdown: { lasts: RetirementLasts | null; monthlyCents: readonly number[] } | null;
}): RetirementHeadline {
  const { balanceAge, drawdown } = input;
  const title = `Balance at ${balanceAge}`;
  const n = 12 * balanceAge - input.ageMonths;
  const tooLarge = { title, value: '—', sub: 'Too large to project exactly' };
  if (input.startCents === null) return { title, value: '—', sub: 'No balance yet' };
  if (n < 0) return { title, value: '—', sub: `Age ${balanceAge} is behind today` };
  if (drawdown !== null && drawdown.lasts === null) return tooLarge;
  const lasts = drawdown?.lasts ?? null;
  if (lasts !== null && lasts.kind === 'until' && lasts.monthsAhead <= n) {
    return { title, value: formatCents(0), sub: `Ran out at age ${Math.floor(lasts.ageMonths / 12)}` };
  }
  const cents = drawdown !== null ? (drawdown.monthlyCents[n] ?? null) : valueAfterMonths(input.startCents, input.growthBp, n);
  if (cents === null) return tooLarge;
  return { title, value: formatCents(cents), sub: monthYear(input.birthYear + balanceAge, input.birthMonth) };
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
  /** RT12: the balance age as text; 88 (the contract default) in the empty state. */
  balanceAge: string;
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
      balanceAge: String(RETIREMENT_BALANCE_AGE_DEFAULT),
      accountIds: [],
    };
  }
  return {
    birthYear: String(settings.birthYear),
    birthMonth: String(settings.birthMonth),
    retirementAge: String(settings.retirementAge),
    withdrawalAge: String(settings.withdrawalAge),
    rate: basisPointsToPercentText(settings.growthBp),
    balanceAge: String(settings.balanceAge),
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

/**
 * RT9: the SSA tab's starting text, kept apart from the RT1 and RT2 prefills so theirs are unchanged. A null claim age is
 * the blank "Not claiming" option; a null amount is a blank field (never "0"); a stored amount is its canonical dollars
 * text, which `dollarsToCents` reads back to the same cents. The empty state is all blank.
 */
export type SsaBenefitKey = keyof RetirementSettings['ssaBenefits'];
export interface RetirementSsaFormValues {
  ssaClaimAge: string;
  ssaBenefits: Record<SsaBenefitKey, string>;
}

export function retirementSsaFormValues(settings: RetirementSettings | null): RetirementSsaFormValues {
  const benefits = {} as Record<SsaBenefitKey, string>;
  for (const age of RETIREMENT_SSA_AGES) {
    const cents = settings === null ? null : settings.ssaBenefits[ssaKey(age)];
    benefits[ssaKey(age)] = cents === null ? '' : centsToDollarsText(cents);
  }
  return { ssaClaimAge: settings?.ssaClaimAge == null ? '' : String(settings.ssaClaimAge), ssaBenefits: benefits };
}

/** RT9: the fixed refusal sentence for a monthly benefit that does not parse or exceeds the bound. */
export function ssaAmountRefusal(age: number): string {
  return `Type the age ${age} monthly benefit in dollars as digits with at most two decimals and no dollar sign or commas, up to 10000, or leave it blank.`;
}

/** RT9: the hint shown when a claim age is chosen and its amount is blank. */
export function ssaBlankHint(age: number): string {
  return `No amount is typed for age ${age}, so no benefit is used.`;
}

/**
 * RT9: the SSA tab's text as the PUT body's two fields, or the first refused age. A blank field is `null`, never 0; a typed
 * amount is parsed by the contract's exact `dollarsToCents` and then held to the MONTHLY bound, because that parser's own
 * ceiling is the yearly spend's (far higher). A blank select is `null`; any other select value is one of the offered ages.
 * Every key is sent, so a PUT always carries all nine (an omitted key would be stored null anyway).
 */
export type ParsedSsaForm =
  | { ok: true; ssaClaimAge: number | null; ssaBenefits: Record<SsaBenefitKey, number | null> }
  | { ok: false; age: number; message: string };

export function parseSsaForm(values: RetirementSsaFormValues): ParsedSsaForm {
  const ssaBenefits = {} as Record<SsaBenefitKey, number | null>;
  for (const age of RETIREMENT_SSA_AGES) {
    const text = values.ssaBenefits[ssaKey(age)].trim();
    if (text === '') {
      ssaBenefits[ssaKey(age)] = null;
      continue;
    }
    const parsed = dollarsToCents(text);
    if (!parsed.ok || parsed.cents > RETIREMENT_MAX_SSA_MONTHLY_CENTS) return { ok: false, age, message: ssaAmountRefusal(age) };
    ssaBenefits[ssaKey(age)] = parsed.cents;
  }
  const claim = values.ssaClaimAge.trim();
  const offered = (RETIREMENT_SSA_AGES as readonly number[]).find((a) => String(a) === claim);
  return { ok: true, ssaClaimAge: offered ?? null, ssaBenefits };
}

export { MONTHS as RETIREMENT_MONTH_NAMES };
