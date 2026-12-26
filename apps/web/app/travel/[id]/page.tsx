export const dynamic = 'force-dynamic';

// Travel (TV1b) — /travel/[id]: one travel item (plan/tasks/TV1-travel-unify/SPEC-TV1b.md Q2, Q9, Q10, Q11). It replaces
// /trips/[id] (which redirects here) with everything that page had — the figures strip, the planned lines against what was
// charged, the charges, "Suggested" and "Add charges" — read by the same store functions for the same viewer, so the page
// and `GET /api/v1/trips/[id]`, its candidates and its suggestions agree row for row. The head adds what a travel item is
// besides money: its places and who went, editable with the dates (including "No date"), "We already went", and the
// "Did you go?" answers of a pending item.
//
// THE ID. `TripIdSchema` refuses anything that is not a positive decimal id, and an unknown id has no detail: both are
// `notFound()`, 404. `/travel/miles` is a static segment and wins over this dynamic one.
//
// TODAY IS POSTGRES'S `CURRENT_DATE`, for the form's "We already went" offer; no clock is read here.
//
// THE FARE LINE (Q9a) is drawn only for an UPCOMING item with a fare watch mapped to it, read-only. Its read failing is
// one fixed log line and no line; the rest of the page renders. A failed members read leaves the head without names
// (its places still show) rather than failing the page.
//
// TEXT-BEARING for the gift surface check: charges and candidates carry ledger labels, read through `visibleTransactions`
// for this viewer (`pageViewer`), so a charge masked from the viewer is neither listed nor counted. H26 of
// `scripts/gifts-surface-check.mjs` proves it over real HTTP.

import { notFound } from 'next/navigation';
import db from '@/lib/db';
import { pageViewer } from '@/lib/giftViewer';
import { candidates, suggestions, tripDetail } from '@/lib/tripsStore';
import { loadTravelMemberNames, type TravelMemberName } from '@/lib/travelStore';
import { loadTripFareSummary } from '@/lib/fareWatchStore';
import { TripIdSchema } from '@b8/contracts/trips';
import type { FareSummary } from '@b8/contracts/fares';
import TripItemHeader from '@/components/TripItemHeader';
import TripFareLine from '@/components/TripFareLine';
import TripFigures from '@/components/TripFigures';
import TripLines from '@/components/TripLines';
import TripCharges from '@/components/TripCharges';
import TripSuggestions from '@/components/TripSuggestions';
import TripCandidates from '@/components/TripCandidates';

/** The one fixed failed-load line: the error's class and Postgres code only. */
function logFailure(message: string, err: unknown): void {
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : undefined;
  console.error(JSON.stringify({ level: 'error', scope: 'travel', message, error: err instanceof Error ? err.name : typeof err, code }));
}

export default async function TravelItemPage({ params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id;
  const parsed = TripIdSchema.safeParse(raw);
  if (!parsed.success) notFound();
  const id = parsed.data;
  const viewer = await pageViewer(`/travel/${id}`);
  const [trip, waiting, near, today] = await Promise.all([
    tripDetail(viewer, id), candidates(viewer, id), suggestions(viewer, id),
    db.query<{ d: string }>('SELECT CURRENT_DATE::text AS d').then((r) => r.rows[0].d),
  ]);
  if (!trip || !near.ok) notFound();
  const [members, fare] = await Promise.all([
    loadTravelMemberNames().catch((err: unknown): TravelMemberName[] => { logFailure('travel members load failed', err); return []; }),
    trip.tab === 'upcoming'
      ? loadTripFareSummary(id).catch((err: unknown): FareSummary | null => { logFailure('trip fare load failed', err); return null; })
      : Promise.resolve(null),
  ]);
  return (
    <div className="p-4 sm:p-8 max-w-3xl mx-auto">
      <TripItemHeader trip={trip} members={members} today={today} />
      <TripFareLine summary={fare} />
      <TripFigures trip={trip} />
      <TripLines trip={trip} />
      <TripCharges trip={trip} />
      <TripSuggestions trip={trip} data={near.value} />
      <TripCandidates trip={trip} candidates={waiting.ok ? waiting.value.candidates : []} />
    </div>
  );
}
