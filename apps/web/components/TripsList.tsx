// Trips (TR1a) — one tab's trips on /trips: a card per trip, the name linking to its page, the period
// in words, and its estimate, actual and difference. Cards rather than a table, so a long name wraps
// inside the card at 390 px instead of pushing the page sideways.
//
// THE ACTUAL IS "—" WHEN NOTHING IS CHARGED (`chargeCount` 0), and zero dollars only when charges
// exist and net to zero: the count, not the figure, tells the two apart. A trip with no lines shows
// "—" as its estimate, with "No planned items yet."
//
// A TRIP WITH A BUDGET (TR1c) shows Budget, Actual and the headline ("Left of budget" or "Over
// budget", budget minus actual, the over figure as an absolute amount in red) INSTEAD of Estimate and
// Difference: the budget is the figure the household set for the trip, and two differences side by
// side on a small card would invite reading one as the other. The choice is `budget !== null`, never
// the truthiness of the text, so a zero budget is a budget (shown as zero dollars and cents). A trip
// without a budget keeps TR1a's card exactly.

import Link from 'next/link';
import type { TripSummary, TripTab } from '@b8/contracts/trips';
import { formatMoney, formatSigned, isNegative } from '@/lib/domain/trips';
import { budgetHeadline } from '@/lib/domain/tripBudget';

/** The three cells of a budgeted card: Budget, Actual, and the headline. */
function BudgetCells({ t, budget, budgetDifference }: { t: TripSummary; budget: string; budgetDifference: string }) {
  const head = budgetHeadline(budgetDifference);
  return (
    <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
      <div className="min-w-0"><dt className="text-xs text-gray-400">Budget</dt><dd data-figure="budget" className="font-mono break-words">{formatMoney(budget)}</dd></div>
      <div className="min-w-0"><dt className="text-xs text-gray-400">Actual</dt><dd data-figure="actual" className="font-mono break-words">{t.chargeCount === 0 ? '—' : formatMoney(t.actual)}</dd></div>
      <div className="min-w-0"><dt className="text-xs text-gray-400">{head.label}</dt>
        <dd data-figure="headline" className={`font-mono break-words ${head.over ? 'text-red-600' : 'text-gray-700'}`}>{head.value}</dd></div>
    </dl>
  );
}

/**
 * A card's figures: Budget, Actual and the headline for a budgeted trip, else Estimate, Actual and Difference. Exported
 * (TV1b) so the Travel page's rows draw exactly these cells, by exactly these rules, rather than a second copy of them.
 */
export function TripMoneyBlock({ t }: { t: TripSummary }) {
  return t.budget !== null && t.budgetDifference !== null ? <BudgetCells t={t} budget={t.budget} budgetDifference={t.budgetDifference} /> : (
    <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
      <div className="min-w-0"><dt className="text-xs text-gray-400">Estimate</dt><dd className="font-mono break-words">{t.lineCount === 0 ? '—' : formatMoney(t.estimate)}</dd></div>
      <div className="min-w-0"><dt className="text-xs text-gray-400">Actual</dt><dd data-figure="actual" className="font-mono break-words">{t.chargeCount === 0 ? '—' : formatMoney(t.actual)}</dd></div>
      <div className="min-w-0"><dt className="text-xs text-gray-400">Difference</dt>
        <dd className={`font-mono break-words ${isNegative(t.difference) ? 'text-red-600' : 'text-gray-700'}`}>{t.lineCount === 0 && t.chargeCount === 0 ? '—' : formatSigned(t.difference)}</dd></div>
    </dl>
  );
}

export default function TripsList({ trips, tab }: { trips: TripSummary[]; tab: TripTab }) {
  if (trips.length === 0) {
    return <p className="text-sm text-gray-400">{tab === 'upcoming' ? 'No upcoming trips. Add one to start planning.' : 'No past trips yet.'}</p>;
  }
  return (
    <ul className="space-y-3">
      {trips.map((t) => (
        <li key={t.id} data-trip-id={t.id} className="rounded-xl border border-gray-200 p-4 hover:bg-gray-50">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <Link href={`/travel/${t.id}`} className="min-w-0 break-words font-medium text-gray-900 hover:text-blue-600">{t.name}</Link>
            <span className="text-sm text-gray-500">
              {t.periodLabel}
              {t.spansTwoYears && <span className="ml-2 text-xs px-2 py-0.5 rounded-full font-medium bg-gray-100 text-gray-600">spans two years</span>}
            </span>
          </div>
          {t.lineCount === 0 ? (
            <p className="mt-2 text-sm text-gray-400">No planned items yet.</p>
          ) : null}
          <TripMoneyBlock t={t} />
        </li>
      ))}
    </ul>
  );
}
