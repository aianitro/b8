'use client';

// Places (PL1) — one member's tick for one place, and the year of their first visit once ticked
// (SPEC.md S13).
//
// THE STORED VALUE IS THE SERVER'S. The checkbox and the year show what the page was rendered with;
// nothing changes on screen before the server answers. While a save is in flight the control is
// disabled and says "Saving…", so a double tap cannot send two requests. On failure the control shows
// the route's sentence in red and keeps (or returns to) the stored value; on success the page is
// refreshed, the parent re-keys this cell by the new stored value, and it starts clean from it.
//
// THE CONTROL STAYS DISABLED UNTIL THE REFRESH LANDS (REVIEW-1 N3). The refresh runs in a React
// transition and its pending state counts as saving, so the control never re-enables showing the
// value from before the save. ONE REQUEST PER EDIT (REVIEW-1 #30): an in-flight flag, set before the
// request starts and read synchronously, makes the blur that follows an Enter send nothing.
//
// TICKING sends PUT with `year: null` ("visited, year unknown"). LEAVING the year field or pressing
// Enter sends PUT with the typed year, or with `null` when the field was cleared; an unchanged field
// sends nothing. UNTICKING a visit with no year sends DELETE at once; unticking one WITH a year first
// shows a confirmation inside the cell (a rendered control, not a browser dialog), because the year
// is the part a person cannot easily rebuild.
//
// AN UNKNOWN YEAR IS AN EMPTY FIELD with the placeholder "Year", never 0.

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { PlaceKind } from '@b8/contracts/places';
import { placesRequest, visitPath } from '@/lib/places/client';

export interface VisitCellProps {
  memberId: number;
  memberName: string;
  kind: PlaceKind;
  code: string;
  placeName: string;
  /** Whether a visit is stored. */
  visited: boolean;
  /** The stored first-visit year; `null` is "year unknown" (and is also what an unvisited place has). */
  year: number | null;
}

export default function PlacesVisitCell({ memberId, memberName, kind, code, placeName, visited, year }: VisitCellProps) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [text, setText] = useState(year === null ? '' : String(year));
  const [refreshing, startRefresh] = useTransition();
  // Read synchronously by the handlers: state set in one event is not yet visible to the next.
  const inFlight = useRef(false);
  const busy = saving || refreshing;

  async function send(method: 'PUT' | 'DELETE', body?: { year: number | null }) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      await placesRequest(method, visitPath(memberId, kind, code), body);
      startRefresh(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not save. Try again.');
      setText(year === null ? '' : String(year));
    } finally {
      inFlight.current = false;
      setSaving(false);
      setConfirming(false);
    }
  }

  function toggle(next: boolean) {
    if (next) return send('PUT', { year: null });
    if (year !== null) return setConfirming(true);
    return send('DELETE');
  }

  function saveYear() {
    if (inFlight.current || busy) return;
    const typed = text.trim();
    if (typed === '' && year === null) return;
    if (typed === '') return send('PUT', { year: null });
    if (!/^[0-9]{4}$/.test(typed)) {
      setError('Type a four-digit year, such as 2001.');
      return;
    }
    const next = parseInt(typed, 10);
    if (next === year) return;
    return send('PUT', { year: next });
  }

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-h-11 items-center gap-2 sm:min-h-0">
          <input
            type="checkbox"
            data-member={memberId}
            data-code={code}
            aria-label={`${memberName} visited ${placeName}`}
            checked={visited}
            disabled={busy || confirming}
            onChange={(e) => toggle(e.target.checked)}
            className="h-5 w-5 text-base sm:text-sm disabled:opacity-50"
          />
          <span className="text-sm text-gray-700 sm:sr-only">{memberName}</span>
        </label>
        {visited ? (
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            placeholder="Year"
            data-year-member={memberId}
            data-code={code}
            aria-label={`${memberName}'s first year in ${placeName}`}
            value={text}
            disabled={busy}
            onChange={(e) => setText(e.target.value)}
            onBlur={saveYear}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveYear(); } }}
            className="w-20 rounded border border-gray-200 px-2 py-1 text-base sm:text-sm text-gray-700 disabled:opacity-50"
          />
        ) : null}
        {busy ? <span className="text-xs text-gray-400">Saving…</span> : null}
      </div>
      {confirming ? (
        <div data-confirm-untick={`${memberId}-${code}`} className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-700">
          <span>Remove this visit and its year?</span>
          <button type="button" data-confirm-remove="" disabled={busy} onClick={() => send('DELETE')} className="min-h-11 sm:min-h-0 text-red-400 hover:text-red-600 text-xs">Remove</button>
          <button type="button" data-confirm-keep="" onClick={() => setConfirming(false)} className="min-h-11 sm:min-h-0 text-gray-500 hover:text-gray-700 text-xs">Keep</button>
        </div>
      ) : null}
      {error ? <p className="text-red-500 text-sm">{error}</p> : null}
    </div>
  );
}
