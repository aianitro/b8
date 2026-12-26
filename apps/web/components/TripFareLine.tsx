// Travel (TV1b, SPEC-TV1b.md Q9a) — the fare of an upcoming travel item that inherited a fare watch from a planned visit
// (TV1a mapped each watch to its item, `plan_fare_watches.trip_id`): the current cheapest fare and its age, or "No fare
// yet", the word Deal while a deal is open, and "Last check failed" when the newest attempt failed — the words and
// format of the old /places fare line, read by `loadTripFareSummary`.
//
// READ ONLY, ON PURPOSE. Until TV1c moves the watch itself onto the item there is no control here: no button, no form,
// no field and no request, so nothing on the Travel pages can create, edit or remove a plan-keyed watch (A0b: no dead
// "Watch fares" control meanwhile). No summary draws nothing at all, not an empty box and not a zero.

import { formatFarePrice, type FareSummary } from '@b8/contracts/fares';
import { fareAgeWords } from '@/lib/travel/travelPage';

export default function TripFareLine({ summary }: { summary: FareSummary | null }) {
  if (summary === null) return null;
  return (
    <p data-item-fare="" className="mb-6 flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-gray-500">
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
