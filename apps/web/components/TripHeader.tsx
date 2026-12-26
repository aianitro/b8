'use client';

// Trips (TR1a) — the head of /trips/[id]: the trip's name, period and note, an Edit that opens the
// trip form (the budget too, since TR1c: it opens with the stored budget, and an emptied field
// clears it), and Delete BEHIND A CONFIRMATION (a trip holds planning nobody can rebuild, so one tap
// never deletes it). Deleting a trip removes its lines and releases its charges; the ledger rows
// themselves stay exactly as they were, which the confirmation says.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { TripDetail } from '@b8/contracts/trips';
import { tripRequest } from '@/lib/tripsClient';
import TripForm, { budgetForRequest } from './TripForm';

export default function TripHeader({ trip }: { trip: TripDetail }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await tripRequest('DELETE', `/api/v1/trips/${trip.id}`);
      router.push(`/travel?tab=${trip.tab}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
      setBusy(false);
    }
  }

  return (
    <div className="mb-6">
      <Link href={`/travel?tab=${trip.tab}`} className="text-sm text-gray-500 hover:text-gray-800">‹ Travel</Link>
      {editing ? (
        <div className="mt-3">
          <TripForm
            // An undated travel item (TV1a A2) opens with no period preset: the form's own default unit, both dates blank.
            initial={{ name: trip.name, note: trip.note ?? '', precision: trip.precision ?? 'month', start: trip.start ?? '', end: trip.end ?? '', budget: trip.budget ?? '' }}
            submitLabel="Save trip"
            onCancel={() => setEditing(false)}
            onSubmit={async (v) => {
              // The budget always travels: an emptied field sends `null`, which clears a stored budget.
              // An undated item saved with its dates still blank keeps having none (TV1a A2): the period is left out
              // of the request rather than sent empty, which the server would refuse. A dated trip sends it as before.
              const keepUndated = trip.precision === null && v.start === '';
              await tripRequest('PATCH', `/api/v1/trips/${trip.id}`, {
                name: v.name, note: v.note, ...(keepUndated ? {} : { precision: v.precision, start: v.start, end: v.end }),
                budget: budgetForRequest(v.budget),
              });
              setEditing(false);
              router.refresh();
            }}
          />
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-gray-900 break-words">{trip.name}</h1>
            <p className="mt-1 text-sm text-gray-500">
              {trip.periodLabel}
              {trip.spansTwoYears && trip.start !== null && <span className="ml-2 text-xs px-2 py-0.5 rounded-full font-medium bg-gray-100 text-gray-600">spans two years · counts in {trip.start.slice(0, 4)}</span>}
            </p>
            {trip.note && <p className="mt-2 text-sm text-gray-600 whitespace-pre-wrap break-words">{trip.note}</p>}
          </div>
          <div className="flex items-center gap-3 text-sm">
            <button type="button" onClick={() => setEditing(true)} className="text-gray-500 hover:text-gray-800">Edit</button>
            {confirming ? (
              <span data-confirm="delete-trip" className="flex flex-wrap items-center gap-2">
                <span className="text-gray-600">Delete this trip? Its charges stay in the ledger.</span>
                <button type="button" disabled={busy} onClick={remove} className="font-medium text-red-600 hover:text-red-700 disabled:opacity-50">
                  {busy ? 'Deleting…' : 'Delete trip'}
                </button>
                <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="text-gray-500 hover:text-gray-800 disabled:opacity-50">Keep</button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirming(true)} className="text-red-400 hover:text-red-600">Delete</button>
            )}
          </div>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
    </div>
  );
}
