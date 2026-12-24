'use client';

// Trip places (PL2b, SPEC.md D1, Q6, Q9) — the "Places" section of /trips/[id]: the planned visits from
// /places that are linked to this trip, each with its place ("Kyoto, Japan" for a typed place, the
// catalog name otherwise, the contract's `planPlaceLabel`), its date (`formatPlanDate`), one colour dot
// per member and Unlink; then an Add control that attaches an existing unlinked plan. A plan is never
// created here (that is /places, linked from the section), and the plan keeps its own date (D3).
//
// THE ORDER IS THE STORE'S. `linked` arrives in `comparePlans` order and `available` in the contract's
// `orderPlansForTrip` order (the plans overlapping the trip first, then the nearest), both from
// `loadTripPlaces`; this component counts, filters and reorders nothing.
//
// FOUR STATES, EACH A SENTENCE OR A CONTROL, NEVER AN EMPTY BOX OR A "0". A failed load is one red
// sentence (never "No places linked yet.", which would claim there are none). No linked plan is "No
// places linked yet.". An ended trip (its last day before the database's today, decided by the page with
// the contract's `tripHasEnded`) offers no Add control and says why, but keeps Unlink, because the link
// route always allows an unlink. A trip with nothing left to attach shows no Add button and no empty
// select, only the way to /places.
//
// Both controls send `PUT /api/v1/places/plans/[id]/trip` (link with this trip's id, unlink with null)
// and then refresh the page, so the lists come back from the server; while in flight the controls are
// disabled and say "Saving…", and a refusal shows the route's sentence inline in red. Unlink is not
// destructive (the plan stays on /places), so it is one tap with no confirmation.
//
// The trips UI is gray; this section follows it, as the Planned section on /places does.

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PIN_PALETTE, type PlaceMember } from '@b8/contracts/places';
import { formatPlanDate, planPlaceLabel, type PlacePlan, type TripPlaces as TripPlacesData } from '@b8/contracts/placePlans';
import { planRequest } from './PlacePlanForm';

const FIELD = 'min-h-11 min-w-0 flex-1 text-base sm:text-sm sm:min-h-0 border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50';
const BUTTON = 'min-h-11 px-2 text-xs sm:min-h-0 sm:py-1 disabled:opacity-50';

const labelOf = (plan: PlacePlan) => planPlaceLabel(plan) ?? plan.code;

export default function TripPlaces({ tripId, ended, data, members }: {
  tripId: number;
  /** Whether the trip's last day is before the database's today (the page decides with `tripHasEnded`). */
  ended: boolean;
  /** The store's read, or `null` when it failed. */
  data: TripPlacesData | null;
  /** Household members for the dots; an empty list draws none. */
  members: readonly PlaceMember[];
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState('');
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;
  const byId = new Map(members.map((m) => [m.id, m]));

  async function link(planId: number, to: number | null) {
    if (busy) return;
    setSaving(true);
    setError(null);
    try {
      await planRequest('PUT', `/api/v1/places/plans/${planId}/trip`, { tripId: to });
      setPicked('');
      startRefresh(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not save. Try again.');
    } finally {
      setSaving(false);
    }
  }

  const available = data?.available ?? [];
  // The select shows the first candidate until one is chosen, so Add always names a plan on screen.
  const chosen = picked !== '' ? picked : available.length > 0 ? String(available[0].id) : '';

  return (
    <section data-trip-places="" aria-labelledby="trip-places-heading" className="mb-8">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="trip-places-heading" className="text-sm font-semibold uppercase tracking-wide text-gray-400">Places</h2>
        <Link href="/places" className="text-xs text-blue-600 hover:text-blue-700">Plan a place on the Places page</Link>
      </div>
      {data === null ? (
        <p data-trip-places-error="" className="text-red-500 text-sm">Places could not be loaded.</p>
      ) : (
        <>
          {data.linked.length === 0 ? (
            <p data-trip-places-empty="" className="text-sm text-gray-400">No places linked yet.</p>
          ) : (
            <ul>
              {data.linked.map((plan) => {
                const label = labelOf(plan);
                return (
                  <li key={plan.id} data-trip-place={plan.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-gray-100 py-2 last:border-0">
                    <span className="w-24 shrink-0 text-sm tabular-nums text-gray-500">{formatPlanDate(plan.date)}</span>
                    <span data-trip-place-label="" className="min-w-0 flex-1 break-words text-sm text-gray-900">{label}</span>
                    <span className="flex items-center gap-1">
                      {plan.memberIds.map((id) => {
                        const member = byId.get(id);
                        if (!member) return null;
                        const colour = PIN_PALETTE.find((c) => c.key === member.pinColor) ?? PIN_PALETTE[0];
                        return <span key={id} data-trip-place-dot={id} role="img" aria-label={member.displayName} title={member.displayName}
                          style={{ backgroundColor: colour.hex }} className="inline-block h-3 w-3 rounded-full" />;
                      })}
                    </span>
                    <button type="button" data-trip-place-unlink="" aria-label={`Unlink ${label} from this trip`} disabled={busy}
                      onClick={() => link(plan.id, null)} className={`${BUTTON} text-gray-500 hover:text-red-600`}>Unlink</button>
                  </li>
                );
              })}
            </ul>
          )}
          {ended ? (
            <p data-trip-places-ended="" className="mt-2 text-sm text-gray-400">This trip has ended, so places can no longer be added.</p>
          ) : available.length > 0 ? (
            <div data-trip-places-add="" className="mt-3 flex flex-wrap items-center gap-2">
              <select data-trip-place-pick="" aria-label="Planned place to add" value={chosen} disabled={busy} className={FIELD}
                onChange={(e) => setPicked(e.target.value)}>
                {available.map((plan) => <option key={plan.id} value={String(plan.id)}>{`${labelOf(plan)} · ${formatPlanDate(plan.date)}`}</option>)}
              </select>
              <button type="button" data-trip-place-add="" disabled={busy || chosen === ''} onClick={() => link(Number(chosen), tripId)}
                className="min-h-11 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm disabled:opacity-50 sm:min-h-0">
                {busy ? 'Saving…' : 'Add'}
              </button>
            </div>
          ) : null}
          {busy && !(available.length > 0 && !ended) ? <p className="mt-1 text-xs text-gray-400">Saving…</p> : null}
          {error ? <p data-trip-places-refusal="" className="mt-1 text-red-500 text-sm">{error}</p> : null}
        </>
      )}
    </section>
  );
}
