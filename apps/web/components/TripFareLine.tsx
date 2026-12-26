// Travel (TV1b SPEC-TV1b.md Q9a, TV1c SPEC-TV1c.md Q12) — the fare line of a watched travel item: the current
// cheapest fare and its age, or "No fare yet", the word Deal while a deal is open, and "Last check failed" when the
// newest attempt failed — the words and format of the old /places fare line, read by `loadTripFareSummary`.
//
// ONLY THE LINE. It holds no button, form, field or request: the control that starts, edits or ends the watch is the
// fare block (`FareWatchSummary`) around it, which decides from the item's state whether a form may be offered at all.
// No summary draws nothing at all, not an empty box and not a zero.

import { formatFarePrice, type FareSummary } from '@b8/contracts/fares';
import { fareAgeWords } from '@/lib/travel/travelPage';

export default function TripFareLine({ summary }: { summary: FareSummary | null }) {
  if (summary === null) return null;
  return (
    <p data-item-fare="" className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-gray-500">
      <span className="font-medium text-gray-400">Fare</span>
      {summary.price === null || summary.ageDays === null ? (
        <span data-fare-none="">No fare yet</span>
      ) : (
        <>
          <span data-fare-price="" className="font-mono text-gray-900">{formatFarePrice(summary.price)}</span>
          <span data-fare-age="" className="text-gray-400">{fareAgeWords(summary.ageDays)}</span>
        </>
      )}
      {summary.deal ? <span data-fare-deal="" className="rounded-full bg-green-50 px-2 py-0.5 font-medium text-green-700">Deal</span> : null}
      {summary.lastFailed ? <span data-fare-failed="" className="text-amber-700">Last check failed</span> : null}
    </p>
  );
}
