'use client';

// Trips (TR1a) — "Add charges" on /trips/[id]: the Travel-category charges on no trip yet, newest
// first (at most 100), each with a planned item to place it on and an Add. Not ranked by the trip's
// dates — suggesting by date is TR1b. A charge in another category is put on a trip from its own
// detail sheet instead (the sheet's Trip picker).
//
// When none exist the list says why in words, so a renamed Travel category reads as a reason rather
// than as a blank.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { TRAVEL_CATEGORY_NAME, type TripCandidate, type TripDetail } from '@b8/contracts/trips';
import { dayLabel, formatMoney, isNegative } from '@/lib/domain/trips';
import { tripRequest } from '@/lib/tripsClient';

function CandidateRow({ trip, c }: { trip: TripDetail; c: TripCandidate }) {
  const router = useRouter();
  const [line, setLine] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function add() {
    setBusy(true);
    setError(null);
    try {
      await tripRequest('PUT', `/api/v1/transactions/${c.transactionId}/trip`, { tripId: trip.id, lineId: line === '' ? null : parseInt(line, 10) });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
      setBusy(false);
    }
  }
  return (
    <li data-candidate-id={c.transactionId} className="border-b border-gray-100 py-2 last:border-0">
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words text-gray-900">{c.merchant ?? 'Transaction'}</p>
          <p className="text-xs text-gray-400">{dayLabel(c.date)}</p>
        </div>
        <span className={`shrink-0 font-mono text-sm ${isNegative(c.amount) ? 'text-green-600' : 'text-gray-900'}`}>
          {isNegative(c.amount) ? `+${formatMoney(c.amount.slice(1))}` : formatMoney(c.amount)}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <select value={line} disabled={busy} aria-label="Planned item" onChange={(e) => setLine(e.target.value)}
          className="min-w-0 max-w-full text-base sm:text-sm border border-gray-200 rounded-lg px-2 py-1 bg-white text-gray-700 disabled:opacity-50">
          <option value="">Not on a planned item</option>
          {trip.lines.map((l) => <option key={l.id} value={String(l.id)}>{l.label}</option>)}
        </select>
        <button type="button" disabled={busy} onClick={add} className="px-3 py-1 rounded-lg border border-gray-200 text-sm text-gray-700 hover:border-gray-300 disabled:opacity-50">
          {busy ? 'Adding…' : 'Add to trip'}
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </li>
  );
}

export default function TripCandidates({ trip, candidates }: { trip: TripDetail; candidates: TripCandidate[] }) {
  return (
    <section className="mb-8">
      <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-gray-400">Add charges</h2>
      <p className="mb-2 text-xs text-gray-400">{TRAVEL_CATEGORY_NAME} charges on no trip, newest first.</p>
      {candidates.length === 0
        ? <p className="text-sm text-gray-400">No charges filed under {TRAVEL_CATEGORY_NAME} are waiting for a trip. A charge in another category can be added from its own details.</p>
        : <ul>{candidates.map((c) => <CandidateRow key={c.transactionId} trip={trip} c={c} />)}</ul>}
    </section>
  );
}
