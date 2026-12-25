// Trips (TR1c) — a trip's own typed budget, the pure half: the budget difference, a trip's share of
// its start year's roll-up, the year's sum, and the headline the trip page and the list cards show.
//
// NO BUDGET IS NOT A ZERO BUDGET. `null` means nobody typed a budget; `"0.00"` means somebody decided
// to spend nothing. Every function here tests `budget === null` and nothing looser: a truthiness test
// (`budget || estimate`, `if (budget)`) reads a JS string, so it would happen to work for `"0.00"`
// today and break the first time someone parsed the text, and a difference against zero for a null
// budget would tell the household it is "over budget" on a trip that has no budget at all.
//
// MONEY IS TEXT, as in `./trips`. Each figure is one exact subtraction or one exact sum in whole cents
// (`subtractMoney`, `sumMoney`, the BigInt pair), never a JS number: `0.10 - 0.30` is `-0.20` and a
// twelve-digit budget keeps every digit.
//
// WHAT A BUDGET NEVER CHANGES. `estimate` stays the sum of the trip's lines and `difference` stays
// estimate minus actual; the budget is a separate figure beside them (SPEC.md B3), so nothing here
// takes or returns an estimate except the roll-up contribution, which chooses between the two.

import { formatMoney, isNegative, rollupYearOf, subtractMoney, sumMoney } from './trips';

/**
 * Budget minus actual: positive is room left under the budget, negative is over it — the direction
 * of `differenceOf`. A refund-only actual (`"-40.00"`) makes it larger than the budget, as money came
 * back. No budget gives `null` whatever the actual: there is nothing to be left of or over.
 */
export function budgetDifferenceOf(budget: string | null, actual: string): string | null {
  return budget === null ? null : subtractMoney(budget, actual);
}

/**
 * What one trip adds to its start year's planned total (SPEC.md B6): its budget when it has one —
 * a zero budget included, which wins over its lines — and otherwise the sum of its line estimates.
 * Never both and never the larger: a household that typed a budget has said what the trip will cost,
 * and lines under or over it are planning detail, not extra money.
 */
export function tripContribution(budget: string | null, estimate: string): string {
  return budget === null ? estimate : budget;
}

/**
 * What the roll-up needs of a trip: its two period ends as stored, its budget and its line sum. The
 * ends are `null` together for an undated travel item (TV1a), which belongs to no year.
 */
export interface TripRollupInput {
  start: string | null;
  end: string | null;
  budget: string | null;
  estimate: string;
}

/**
 * The planned total and the trip count of `year`: every trip that STARTS in it (TR1a's start-year
 * rule, `rollupYearOf`, unchanged), each at its contribution, summed exactly once. A trip with
 * neither a budget nor lines still counts as a trip, contributing `"0.00"`.
 *
 * AN UNDATED ITEM IS IN NO YEAR (TV1a SPEC.md Q14), whatever its budget or lines: it is dropped
 * before the year test, so it is neither in `planned` nor in `tripCount`. Testing the start for
 * `null` explicitly, not by truthiness, keeps "no date" from ever being read as some year.
 */
export function plannedForYear(trips: readonly TripRollupInput[], year: number): { planned: string; tripCount: number } {
  const counted = trips.filter((t) => t.start !== null && t.end !== null && rollupYearOf(t.start, t.end) === year);
  return { planned: sumMoney(counted.map((t) => tripContribution(t.budget, t.estimate))), tripCount: counted.length };
}

/**
 * The headline beside a budget, as words and a figure for the screen: "Left of budget" for zero or
 * more, "Over budget" below zero. The over figure is the ABSOLUTE amount — the label already says
 * which way it goes, so a minus sign beside "Over" would read as a double negative. Pure string
 * mapping of the payload's text (dropping its leading `-`); nothing is computed.
 */
export function budgetHeadline(budgetDifference: string): { label: 'Left of budget' | 'Over budget'; value: string; over: boolean } {
  const over = isNegative(budgetDifference);
  return {
    label: over ? 'Over budget' : 'Left of budget',
    value: formatMoney(over ? budgetDifference.slice(1) : budgetDifference),
    over,
  };
}
