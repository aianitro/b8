// Trips (TR1c) — the figures strip on /trips/[id], between the header and the Planned table, drawn
// ONLY when the trip has a budget: Budget, Planned, Actual and the headline, in that order.
//
// THE HEADLINE IS BUDGET MINUS ACTUAL (`budgetDifference`), labelled "Left of budget" or "Over
// budget", with the over figure as an absolute amount in red. It is deliberately NOT called
// "Difference": the Planned table's Trip row keeps its own Difference (estimate minus actual), and two
// figures under one name on one page would contradict each other. There is no "budget minus planned"
// figure anywhere (SPEC.md B4).
//
// NO BUDGET, NO STRIP. A trip without a budget renders nothing here, so the page shows no "Budget"
// and no headline; a zero budget is a budget and shows zero dollars and cents, never "—". "—" means
// "nothing to show": Planned with no lines, Actual with no charges (`chargeCount` 0, the count telling
// "nothing charged" from "charges netting to zero", as on the list). The headline shows even with no
// charges, because a budget is a known figure. Every figure is the payload's text, formatted; nothing
// is added or subtracted here.
//
// TR1w: the Budget figure is edited in place (`TripBudgetEdit`, a button showing the same formatted
// text). An item with no budget is offered "Set budget" by `TripBudgetSet` on the page, outside this
// strip, so the strip still renders nothing without a budget.

import type { TripDetail } from '@b8/contracts/trips';
import { formatMoney } from '@/lib/domain/trips';
import { budgetHeadline } from '@/lib/domain/tripBudget';
import TripBudgetEdit from './TripBudgetEdit';

export default function TripFigures({ trip }: { trip: TripDetail }) {
  if (trip.budget === null || trip.budgetDifference === null) return null;
  const head = budgetHeadline(trip.budgetDifference);
  return (
    <dl data-trip-figures="" aria-label="Trip budget" className="mb-6 grid grid-cols-2 gap-4 rounded-xl border border-gray-200 p-4 sm:grid-cols-4">
      <div className="min-w-0">
        <dt className="text-xs text-gray-400">Budget</dt>
        <dd data-figure="budget" className="font-mono text-lg font-semibold text-gray-900 break-words"><TripBudgetEdit tripId={trip.id} budget={trip.budget} /></dd>
      </div>
      <div className="min-w-0">
        <dt className="text-xs text-gray-400">Planned</dt>
        <dd data-figure="planned" className="font-mono text-lg text-gray-700 break-words">{trip.lines.length === 0 ? '—' : formatMoney(trip.estimate)}</dd>
      </div>
      <div className="min-w-0">
        <dt className="text-xs text-gray-400">Actual</dt>
        <dd data-figure="actual" className="font-mono text-lg text-gray-700 break-words">{trip.chargeCount === 0 ? '—' : formatMoney(trip.actual)}</dd>
      </div>
      <div className="min-w-0">
        <dt className="text-xs text-gray-400">{head.label}</dt>
        <dd data-figure="headline" className={`font-mono text-lg font-semibold break-words ${head.over ? 'text-red-600' : 'text-gray-900'}`}>{head.value}</dd>
      </div>
    </dl>
  );
}
