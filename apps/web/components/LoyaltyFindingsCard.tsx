import Link from 'next/link';
import { Hourglass } from 'lucide-react';
import type { LoyaltyFinding, LoyaltyOverview } from '@b8/contracts/loyalty';
import { findingPhrase } from '@/lib/domain/loyaltyAlerts';

/**
 * Loyalty findings (P8-42g) — something on a membership is about to be lost: a certificate or credit
 * expiring, points lapsing for want of activity, or a card's annual certificate that never came.
 *
 * Amber and one line, in the style of `ValuationStalenessCard`: the soonest finding in `findingPhrase`'s
 * words (the same words the /travel section uses), how many others there are, and a link to /travel,
 * where the rest are listed and the rules are typed. The count is in-app only; the push that brought
 * the reader here carries none of it.
 *
 * Silent when nothing is due. It reads nothing itself: the findings come from `loadLoyaltyExpiry` and
 * the names from the loyalty overview, both loaded by the dashboard page. A name the overview does
 * not have is left out rather than guessed.
 */
export default function LoyaltyFindingsCard({ findings, overview }: { findings: LoyaltyFinding[]; overview: LoyaltyOverview | null }) {
  if (findings.length === 0) return null;
  const first = findings[0];
  const others = findings.length - 1;
  const card = overview?.cards.find((c) => c.programId === first.programId);
  const holder = card?.memberships.find((m) => m.id === first.membershipId);
  const who = card && holder ? `${card.programName} (${holder.memberDisplayName}) — ` : '';

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
      <div className="flex items-start gap-3">
        <Hourglass size={16} className="text-amber-600 mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-amber-900">
            {who}{findingPhrase(first)}
            {others > 0 && <span className="font-normal text-amber-700">{' '}And {others} more.</span>}
          </p>
        </div>
        <Link
          href="/travel/miles"
          className="shrink-0 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-900 hover:bg-amber-200 transition-colors"
        >
          Open
        </Link>
      </div>
    </div>
  );
}
