'use client';

// Trips (TR1a) — the Trip picker in the transaction detail sheet: which trip a charge belongs to, and
// which planned item on it. Reads and writes through its own route, `/api/v1/transactions/[id]/trip`,
// so the sheet's transaction request and the `TransactionDetail` type stay as they are.
//
// WHEN IT SHOWS (SPEC.md D3, S9). For a row filed under Travel, OR for a row the picker's own read
// says is already on a trip — whatever its category is now. A link survives a category change, and a
// picker hidden by category alone would make that link invisible and impossible to undo from here.
// The category is a visibility rule only; the server links a row of any category.
//
// A row masked from this viewer by a gift answers 404 here, and the picker renders nothing at all:
// not a trip name, not an error.
//
// SAVES ON CHANGE, like the category picker beside it, and tells the sheet (`onSaved`) so the list
// behind refreshes when the sheet closes. Linking never touches the row's category.

import { useEffect, useState } from 'react';
import { TRAVEL_CATEGORY_NAME, type TripLink, type TripLinkReadResponse } from '@b8/contracts/trips';
import { tripRequest } from '@/lib/tripsClient';

/** The sheet's rule: Travel, or already linked. Exported so the rule itself is tested. */
export function showsTripPicker(category: string | null, link: TripLink | null): boolean {
  return category === TRAVEL_CATEGORY_NAME || link !== null;
}

export default function TripPicker({ transactionId, category, onSaved }: {
  transactionId: number;
  category: string | null;
  onSaved: () => void;
}) {
  // The answer is stored WITH the row it is for, and read back only for that row: a sheet reused for
  // another row never shows the previous row's trip, even before its own read has come back.
  const [answered, setAnswered] = useState<{ id: number; data: TripLinkReadResponse | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const read = answered && answered.id === transactionId ? answered.data : null;
  const setRead = (update: (r: TripLinkReadResponse | null) => TripLinkReadResponse | null) =>
    setAnswered((a) => (a && a.id === transactionId ? { id: transactionId, data: update(a.data) } : a));

  useEffect(() => {
    let live = true;
    tripRequest<TripLinkReadResponse>('GET', `/api/v1/transactions/${transactionId}/trip`)
      .then((r) => { if (live) setAnswered({ id: transactionId, data: r }); })
      .catch(() => { if (live) setAnswered({ id: transactionId, data: null }); });
    return () => { live = false; };
  }, [transactionId]);

  if (!read || !showsTripPicker(category, read.link)) return null;

  const link = read.link;
  const trip = link ? read.options.find((o) => o.id === link.tripId) ?? null : null;
  const path = `/api/v1/transactions/${transactionId}/trip`;

  async function save(tripValue: string, lineValue: string) {
    setBusy(true);
    setError(null);
    try {
      if (tripValue === '') {
        await tripRequest('DELETE', path);
        setRead((r) => (r ? { ...r, link: null } : r));
      } else {
        const put = await tripRequest<{ link: TripLink }>('PUT', path, {
          tripId: parseInt(tripValue, 10), lineId: lineValue === '' ? null : parseInt(lineValue, 10),
        });
        setRead((r) => (r ? { ...r, link: put.link } : r));
      }
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const upcoming = read.options.filter((o) => o.tab === 'upcoming');
  const past = read.options.filter((o) => o.tab === 'past');
  return (
    <section data-picker="trip">
      <h3 className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">Trip</h3>
      <div className="space-y-1">
        <label className="flex items-center justify-between gap-4">
          <span className="text-slate-500 shrink-0">Trip</span>
          <select value={link ? String(link.tripId) : ''} disabled={busy} aria-label="Trip"
            onChange={(e) => void save(e.target.value, '')}
            className="min-w-0 max-w-[14rem] text-base sm:text-sm border border-slate-200 rounded-lg px-2 py-1 bg-white text-slate-800 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-slate-900/10">
            <option value="">No trip</option>
            {upcoming.length > 0 && (
              <optgroup label="Upcoming">
                {upcoming.map((o) => <option key={o.id} value={String(o.id)}>{o.name} · {o.periodLabel}</option>)}
              </optgroup>
            )}
            {past.length > 0 && (
              <optgroup label="Past">
                {past.map((o) => <option key={o.id} value={String(o.id)}>{o.name} · {o.periodLabel}</option>)}
              </optgroup>
            )}
          </select>
        </label>
        {link && trip && trip.lines.length > 0 && (
          <label className="flex items-center justify-between gap-4">
            <span className="text-slate-500 shrink-0">Planned item</span>
            <select value={link.lineId === null ? '' : String(link.lineId)} disabled={busy} aria-label="Planned item"
              onChange={(e) => void save(String(link.tripId), e.target.value)}
              className="min-w-0 max-w-[14rem] text-base sm:text-sm border border-slate-200 rounded-lg px-2 py-1 bg-white text-slate-800 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-slate-900/10">
              <option value="">Not on a planned item</option>
              {trip.lines.map((l) => <option key={l.id} value={String(l.id)}>{l.label}</option>)}
            </select>
          </label>
        )}
        {link && <a href={`/travel/${link.tripId}`} className="block text-right text-xs text-blue-600 hover:text-blue-700">Open trip</a>}
        {error && <p className="text-xs text-red-500 text-right">{error}</p>}
      </div>
    </section>
  );
}
