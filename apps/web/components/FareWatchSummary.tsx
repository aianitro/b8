'use client';

// Fare watching (FW1) — the fare line under an upcoming planned visit on /places (SPEC.md Q8): for a
// watched plan the current cheapest fare and its age ("$450 · 2 days ago"), or "No fare yet", the word
// Deal while a deal is open, and "Last check failed" when the newest attempt failed; then the button
// that opens the fare dialog ("Fares", or "Watch fares" for a plan with no watch).
//
// IT DECIDES NOTHING. The summary is the server's (`loadFareSummaries`, the page's own store read): this
// draws it. A missing fare is the sentence "No fare yet", never a zero or a dash that looks like a price,
// and the deal mark is the word, not a colour alone.
//
// NO FARE TEXT IN A LABEL. Neither the place nor an airport code is ever in an `aria-label` or a
// `title` here; the visible words are the accessible ones.
//
// A SEPARATE FILE ON PURPOSE. `PlacePlanRow` renders this only when the page passes fare data, so a row
// with none is byte-identical to PL2b's, and the PL2 field and button totals (which count the
// `PlacePlan*.tsx` files) do not change.

import { formatFarePrice, type FareSettingsResponse, type FareSummary } from '@b8/contracts/fares';
import FareWatchDialog from './FareWatchDialog';

/** "today", "1 day ago", "N days ago". */
export function fareAgeText(days: number): string {
  if (days <= 0) return 'today';
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

export default function FareWatchSummary({ planId, place, summary, settings }: {
  planId: number;
  place: string;
  /** The plan's summary, or `null` when the plan has no watch. */
  summary: FareSummary | null;
  settings: Pick<FareSettingsResponse, 'configured' | 'homeAirports'>;
}) {
  return (
    <div data-fare-summary={planId} className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-gray-500 sm:pl-[6.75rem]">
      {summary !== null ? (
        <>
          {summary.price === null || summary.ageDays === null ? (
            <span data-fare-none="">No fare yet</span>
          ) : (
            <>
              <span data-fare-price="" className="font-mono text-gray-900">{formatFarePrice(summary.price)}</span>
              <span data-fare-age="" className="text-gray-400">{fareAgeText(summary.ageDays)}</span>
            </>
          )}
          {summary.deal ? (
            <span data-fare-deal="" className="rounded-full bg-green-50 px-2 py-0.5 font-medium text-green-700">Deal</span>
          ) : null}
          {summary.lastFailed ? <span data-fare-failed="" className="text-amber-700">Last check failed</span> : null}
        </>
      ) : null}
      <FareWatchDialog planId={planId} place={place} watched={summary !== null} configured={settings.configured} homeAirports={settings.homeAirports} />
    </div>
  );
}
