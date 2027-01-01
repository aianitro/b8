'use client';

// Trips (TR1a) — the real charges on a trip, on /trips/[id]: date, the ledger's label, the amount as
// the ledger signs it (a refund is negative and shown as money back), the planned item it sits on —
// changeable in place — and Remove, which takes the charge off the trip and leaves the ledger row as
// it was. Moving a charge between items is the same link request as placing it (one row per charge).
//
// Only the charges this viewer may see are here: a gift-masked row never reaches the payload.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import type { TripCharge, TripDetail } from '@b8/contracts/trips';
import { dayLabel, formatMoney, isNegative } from '@/lib/domain/trips';
import { tripRequest } from '@/lib/tripsClient';

function ChargeRow({ trip, charge }: { trip: TripDetail; charge: TripCharge }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const path = `/api/v1/transactions/${charge.transactionId}/trip`;

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try { await work(); router.refresh(); } catch (e) { setError(e instanceof Error ? e.message : 'That did not work. Try again.'); } finally { setBusy(false); }
  }

  return (
    <li data-charge-id={charge.transactionId} className="group border-b border-gray-100 py-2 last:border-0">
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words text-gray-900">{charge.merchant ?? 'Transaction'}</p>
          <p className="text-xs text-gray-400">{dayLabel(charge.date)}{charge.mappedCategory ? ` · ${charge.mappedCategory}` : ''}</p>
        </div>
        <span className={`shrink-0 font-mono text-sm ${isNegative(charge.amount) ? 'text-green-600' : 'text-gray-900'}`}>
          {isNegative(charge.amount) ? `+${formatMoney(charge.amount.slice(1))}` : formatMoney(charge.amount)}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <select value={charge.lineId === null ? '' : String(charge.lineId)} disabled={busy} aria-label="Planned item"
          onChange={(e) => run(() => tripRequest('PUT', path, { tripId: trip.id, lineId: e.target.value === '' ? null : parseInt(e.target.value, 10) }))}
          className="min-w-0 max-w-full text-base sm:text-sm border border-gray-200 rounded-lg px-2 py-1 bg-white text-gray-700 disabled:opacity-50">
          <option value="">Not on a planned item</option>
          {trip.lines.map((l) => <option key={l.id} value={String(l.id)}>{l.label}</option>)}
        </select>
        {/* A bin on the right, shown on row hover or keyboard focus; always shown where there is no hover (phone). */}
        <button type="button" disabled={busy} onClick={() => run(() => tripRequest('DELETE', path))}
          aria-label="Remove from trip" title="Remove from trip"
          className="ml-auto rounded p-1 text-gray-400 opacity-0 transition-opacity hover:text-red-600 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100 disabled:opacity-50">
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </li>
  );
}

export default function TripCharges({ trip }: { trip: TripDetail }) {
  return (
    <section className="mb-8">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-400">Charges</h2>
      {trip.charges.length === 0
        ? <p className="text-sm text-gray-400">No charges on this trip yet. Add them below or from a transaction&apos;s details.</p>
        : <ul>{trip.charges.map((c) => <ChargeRow key={c.transactionId} trip={trip} charge={c} />)}</ul>}
    </section>
  );
}
