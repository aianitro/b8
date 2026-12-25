'use client';

// Trips (TR1b) — "Suggested" on /trips/[id], above "Add charges": the Travel charges on no trip dated
// from twelve months before the trip through a week after it, newest first (at most 25, never ranked by
// closeness to the trip). Each can be added, onto a planned item or not, with the same link request as
// "Add charges", or set aside with "Not this trip", which only stores a dismissal for this trip: the
// charge stays in "Add charges" below and can still be suggested for another trip. A dismissal is undone
// from the collapsed "Dismissed" list with "Suggest again", so no tap here is irreversible.
//
// Nothing is added on its own and nothing is done in bulk. Amounts arrive as signed text and are only
// formatted (a refund reads as money back, in green); no figure is computed here.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { TripCandidate, TripDetail, TripSuggestionsResponse } from '@b8/contracts/trips';
import { dayLabel, formatMoney, isNegative } from '@/lib/domain/trips';
import { tripRequest } from '@/lib/tripsClient';
import { TransactionDetailButton } from './TransactionDetailSheet';

const BUTTON = 'px-3 py-1 rounded-lg border border-gray-200 text-sm text-gray-700 hover:border-gray-300 disabled:opacity-50';

/** One request, then fresh server data; the route's own sentence on failure. */
function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
      setBusy(false);
    }
  }
  return { busy, error, run };
}

// The merchant opens the transaction's detail sheet (owner 2026-12-15: see a charge before adding or
// dismissing it). The name, not the row: the row's select and buttons stay their own targets, as in
// the other lists. The sheet can link the row to a trip itself, so the page refreshes when it closes.
function Head({ c }: { c: TripCandidate }) {
  const router = useRouter();
  return (
    <div className="flex items-baseline justify-between gap-3">
      <div className="min-w-0">
        <TransactionDetailButton transactionId={c.transactionId} onClosed={() => router.refresh()} className="block max-w-full">
          <span data-detail-open className="detail-title break-words text-gray-900 underline decoration-gray-300 underline-offset-2">{c.merchant ?? 'Transaction'}</span>
        </TransactionDetailButton>
        <p className="text-xs text-gray-400">{dayLabel(c.date)}</p>
      </div>
      <span className={`shrink-0 font-mono text-sm ${isNegative(c.amount) ? 'text-green-600' : 'text-gray-900'}`}>
        {isNegative(c.amount) ? `+${formatMoney(c.amount.slice(1))}` : formatMoney(c.amount)}
      </span>
    </div>
  );
}

function SuggestionRow({ trip, c }: { trip: TripDetail; c: TripCandidate }) {
  const [line, setLine] = useState('');
  const { busy, error, run } = useAction();
  const add = () => run(() => tripRequest('PUT', `/api/v1/transactions/${c.transactionId}/trip`, { tripId: trip.id, lineId: line === '' ? null : parseInt(line, 10) }));
  const dismiss = () => run(() => tripRequest('PUT', `/api/v1/trips/${trip.id}/dismissals/${c.transactionId}`));
  return (
    <li data-suggestion-id={c.transactionId} className="border-b border-gray-100 py-2 last:border-0">
      <Head c={c} />
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <select value={line} disabled={busy} aria-label="Planned item" onChange={(e) => setLine(e.target.value)}
          className="min-w-0 max-w-full text-base sm:text-sm border border-gray-200 rounded-lg px-2 py-1 bg-white text-gray-700 disabled:opacity-50">
          <option value="">Not on a planned item</option>
          {trip.lines.map((l) => <option key={l.id} value={String(l.id)}>{l.label}</option>)}
        </select>
        <button type="button" disabled={busy} onClick={add} className={BUTTON}>Add to trip</button>
        <button type="button" disabled={busy} onClick={dismiss} className={BUTTON}>Not this trip</button>
      </div>
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </li>
  );
}

function DismissedRow({ trip, c }: { trip: TripDetail; c: TripCandidate }) {
  const { busy, error, run } = useAction();
  const undo = () => run(() => tripRequest('DELETE', `/api/v1/trips/${trip.id}/dismissals/${c.transactionId}`));
  return (
    <li data-dismissed-id={c.transactionId} className="border-b border-gray-100 py-2 last:border-0">
      <Head c={c} />
      <div className="mt-1">
        <button type="button" disabled={busy} onClick={undo} className={BUTTON}>Suggest again</button>
      </div>
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </li>
  );
}

export default function TripSuggestions({ trip, data }: { trip: TripDetail; data: TripSuggestionsResponse }) {
  const { windowFrom, windowTo, total, suggestions, dismissed } = data;
  // An undated travel item has no window (TV1a A2): the server answers nothing to suggest, and the section shows nothing.
  if (windowFrom === null || windowTo === null) return null;
  return (
    <section data-section="suggested" className="mb-8">
      <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-gray-400">Suggested</h2>
      <p className="mb-2 text-xs text-gray-400">{`Travel charges on no trip, dated from ${dayLabel(windowFrom)} to ${dayLabel(windowTo)}.`}</p>
      {suggestions.length === 0
        ? <p className="text-sm text-gray-400">No Travel charges near these dates are waiting for a trip.</p>
        : <ul>{suggestions.map((c) => <SuggestionRow key={c.transactionId} trip={trip} c={c} />)}</ul>}
      {total > suggestions.length && (
        <p data-overflow className="mt-2 text-xs text-gray-400">{`Showing the newest ${suggestions.length} of ${total}. The rest are in Add charges below.`}</p>
      )}
      {dismissed.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm text-gray-500">{`Dismissed (${dismissed.length})`}</summary>
          <ul className="mt-1">{dismissed.map((c) => <DismissedRow key={c.transactionId} trip={trip} c={c} />)}</ul>
        </details>
      )}
    </section>
  );
}
