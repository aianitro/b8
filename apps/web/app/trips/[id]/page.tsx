export const dynamic = 'force-dynamic';

// Trips (TR1a) — /trips/[id]: one trip, its planned lines against what was charged, the charges
// themselves, and the Travel charges waiting for a trip. TR1b adds "Suggested" between the charges and
// "Add charges": the waiting charges dated near this trip, read by the same store function as
// `GET /api/v1/trips/[id]/suggestions` for the same viewer, so the page and the route agree row for row.
// TR1c adds the figures strip under the header, drawn only for a trip with a budget; its headline is
// the detail's own `budgetDifference`, derived from this viewer's actual like every other figure here.
//
// TEXT-BEARING for the gift surface check: charges and candidates carry ledger labels, read through
// `visibleTransactions` for this viewer (`pageViewer`), so a charge masked from the viewer is neither
// listed nor counted. H26 of `scripts/gifts-surface-check.mjs` proves it over real HTTP.
//
// PL2b adds the Places section last: the planned visits from /places linked to this trip, and the
// unlinked ones that may be attached, from `loadTripPlaces` (plans and five `trips` columns, never a
// ledger row, so H26 is unchanged), with the household members from `loadPlaces` for the dots. Whether
// the trip has ENDED is the contract's `tripHasEnded` over the detail's `periodEnd` and the database's
// today from that same read, so no clock is read here. A failed load is the section's own sentence and
// the rest of the page still renders.

import { notFound } from 'next/navigation';
import { pageViewer } from '@/lib/giftViewer';
import { candidates, suggestions, tripDetail } from '@/lib/tripsStore';
import { TripIdSchema } from '@b8/contracts/trips';
import TripHeader from '@/components/TripHeader';
import TripFigures from '@/components/TripFigures';
import TripLines from '@/components/TripLines';
import TripCharges from '@/components/TripCharges';
import TripSuggestions from '@/components/TripSuggestions';
import TripCandidates from '@/components/TripCandidates';
import TripPlaces from '@/components/TripPlaces';
import { loadTripPlaces } from '@/lib/placePlansStore';
import { loadPlaces } from '@/lib/placesStore';
import { tripHasEnded, type TripPlaces as TripPlacesData } from '@b8/contracts/placePlans';
import type { PlaceMember } from '@b8/contracts/places';

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id;
  const parsed = TripIdSchema.safeParse(raw);
  if (!parsed.success) notFound();
  const id = parsed.data;
  const viewer = await pageViewer(`/trips/${id}`);
  const [trip, waiting, near] = await Promise.all([tripDetail(viewer, id), candidates(viewer, id), suggestions(viewer, id)]);
  if (!trip || !near.ok) notFound();
  let places: TripPlacesData | null = null;
  let members: PlaceMember[] = [];
  try {
    [places, members] = await Promise.all([loadTripPlaces(id), loadPlaces().then((p) => p.members)]);
  } catch (err) {
    const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : undefined;
    console.error(JSON.stringify({ level: 'error', scope: 'trips', message: 'trip places load failed', error: err instanceof Error ? err.name : typeof err, code }));
    places = null;
  }
  return (
    <div className="p-4 sm:p-8 max-w-3xl mx-auto">
      <TripHeader trip={trip} />
      <TripFigures trip={trip} />
      <TripLines trip={trip} />
      <TripCharges trip={trip} />
      <TripSuggestions trip={trip} data={near.value} />
      <TripCandidates trip={trip} candidates={waiting.ok ? waiting.value.candidates : []} />
      {/* An undated travel item (TV1a A2) counts as ended here, as `loadTripPlaces` treats it: nothing can be linked to it. */}
      <TripPlaces tripId={trip.id} ended={places !== null && (trip.periodEnd === null || tripHasEnded(trip.periodEnd, places.today))} data={places} members={members} />
    </div>
  );
}
