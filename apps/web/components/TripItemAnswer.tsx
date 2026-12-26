'use client';

// Travel (TV1b, SPEC-TV1b.md Q10, owner decision D11) — the answer to "Did you go?" on a pending travel item: a planned
// visit whose date passed with nobody saying whether it happened. It stays in Upcoming, flagged, until it is answered,
// on its Upcoming row and on its own page, by exactly one of two taps.
//
// YES sends `PATCH /api/v1/trips/<id>` with the body `{"went":true}` and nothing else (`YES_BODY`); the server clears the
// pending flag in the same statement, so the item moves to Past and its places become visited for its members. Nothing
// else is ever sent from here: never `needsConfirm`, never a date, so no other tap can turn an item visited by accident.
//
// REMOVE asks first, in the row itself ("Remove this item? Its places and who went go with it."), and only the second tap
// sends `DELETE /api/v1/trips/<id>`. Answering several in a row is one tap each (two for Remove), with no page change:
// the list refreshes in place. On the item's own page a removal goes back to the list.
//
// Both buttons are 44 px tall on a phone (`min-h-11`). The flag is amber, the design system's warning token.

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { tripRequest } from '@/lib/tripsClient';
import { YES_BODY } from '@/lib/travel/travelPage';

const BUTTON = 'min-h-11 rounded-lg border px-3 text-sm disabled:opacity-50 sm:min-h-0 sm:py-1';

export default function TripItemAnswer({ id, afterRemove = 'refresh' }: {
  id: number;
  /** `refresh` on the list; `list` on the item's own page, which no longer exists once removed. */
  afterRemove?: 'refresh' | 'list';
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;

  async function send(method: 'PATCH' | 'DELETE') {
    setSaving(true);
    setError(null);
    try {
      if (method === 'PATCH') await tripRequest('PATCH', `/api/v1/trips/${id}`, YES_BODY);
      else await tripRequest('DELETE', `/api/v1/trips/${id}`);
      if (method === 'DELETE' && afterRemove === 'list') router.push('/travel');
      else startRefresh(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div data-answer={id} className="mt-2 flex min-w-0 flex-wrap items-center gap-2 text-sm">
      <span data-did-you-go="" className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">Did you go?</span>
      {confirming ? (
        <span data-confirm="remove-item" className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-gray-600">Remove this item? Its places and who went go with it.</span>
          <button type="button" data-answer-remove-confirm="" disabled={busy} onClick={() => void send('DELETE')}
            className={`${BUTTON} border-red-200 font-medium text-red-600 hover:border-red-300`}>
            {busy ? 'Removing…' : 'Remove'}
          </button>
          <button type="button" disabled={busy} onClick={() => setConfirming(false)} className={`${BUTTON} border-gray-200 text-gray-500 hover:text-gray-800`}>Keep</button>
        </span>
      ) : (
        <>
          <button type="button" data-answer-yes="" disabled={busy} onClick={() => void send('PATCH')}
            className={`${BUTTON} border-gray-200 font-medium text-gray-900 hover:border-gray-300`}>
            {busy ? 'Saving…' : 'Yes'}
          </button>
          <button type="button" data-answer-remove="" disabled={busy} onClick={() => setConfirming(true)}
            className={`${BUTTON} border-gray-200 text-gray-500 hover:text-gray-800`}>
            Remove
          </button>
        </>
      )}
      {error ? <p className="w-full text-sm text-red-500">{error}</p> : null}
    </div>
  );
}
