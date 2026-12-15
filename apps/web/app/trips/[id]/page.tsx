export const dynamic = 'force-dynamic';

// Trips (TR1a) — /trips/[id]: one trip, its planned lines against what was charged, the charges
// themselves, and the Travel charges waiting for a trip.
//
// TEXT-BEARING for the gift surface check: charges and candidates carry ledger labels, read through
// `visibleTransactions` for this viewer (`pageViewer`), so a charge masked from the viewer is neither
// listed nor counted. H26 of `scripts/gifts-surface-check.mjs` proves it over real HTTP.

import { notFound } from 'next/navigation';
import { pageViewer } from '@/lib/giftViewer';
import { candidates, tripDetail } from '@/lib/tripsStore';
import { TripIdSchema } from '@b8/contracts/trips';
import TripHeader from '@/components/TripHeader';
import TripLines from '@/components/TripLines';
import TripCharges from '@/components/TripCharges';
import TripCandidates from '@/components/TripCandidates';

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id;
  const parsed = TripIdSchema.safeParse(raw);
  if (!parsed.success) notFound();
  const id = parsed.data;
  const viewer = await pageViewer(`/trips/${id}`);
  const [trip, waiting] = await Promise.all([tripDetail(viewer, id), candidates(viewer, id)]);
  if (!trip) notFound();
  return (
    <div className="p-4 sm:p-8 max-w-3xl mx-auto">
      <TripHeader trip={trip} />
      <TripLines trip={trip} />
      <TripCharges trip={trip} />
      <TripCandidates trip={trip} candidates={waiting.ok ? waiting.value.candidates : []} />
    </div>
  );
}
