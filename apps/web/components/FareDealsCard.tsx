import Link from 'next/link';
import { Plane } from 'lucide-react';
import { fareDealPhrase, formatFarePrice, type FareAlertDeal } from '@b8/contracts/fares';

/**
 * Fare deals (FW1) — an airfare for a planned visit is a deal: below the target price, the lowest seen
 * for that search, or rated low by the source.
 *
 * Amber and one line, in the style of `LoyaltyFindingsCard`: the newest open deal as
 * `{place}: {price}, {phrase}`, how many others there are, and a link to the Travel page (TV1b; it was the
 * Places page), where each watched upcoming item shows its fare. The detail is in-app only; the push that brought the reader here
 * carries none of it.
 *
 * Silent when nothing is open. It reads nothing itself: the deals come from `loadFareDealAlerts`, loaded
 * by the dashboard page, which already leaves out deals of plans whose date has passed.
 */
export default function FareDealsCard({ deals }: { deals: FareAlertDeal[] }) {
  if (deals.length === 0) return null;
  const first = deals[0];
  const others = deals.length - 1;

  return (
    <div data-fare-deals-card="" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
      <div className="flex items-start gap-3">
        <Plane size={16} className="text-amber-600 mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-medium text-amber-900">
            {first.placeLabel}: {formatFarePrice(first.price)}, {fareDealPhrase(first.kind)}
            {others > 0 && <span className="font-normal text-amber-700">{' '}And {others} more.</span>}
          </p>
        </div>
        <Link
          href="/travel"
          className="shrink-0 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-900 hover:bg-amber-200 transition-colors"
        >
          Open
        </Link>
      </div>
    </div>
  );
}
