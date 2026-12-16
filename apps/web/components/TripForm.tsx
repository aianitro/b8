'use client';

// Trips (TR1a) — the trip's own fields: a name, a period in ONE precision, an optional budget (TR1c)
// and an optional note. Used to add a trip on /trips and to edit one on /trips/[id].
//
// THE PRECISION DECIDES THE FIELDS. Exact days are date fields, a month is a month field and a year
// is four digits: a trip planned as "April 2027" is stored as `2027-04`, never as the first of April,
// so it is not mistaken later for a one-day trip (SPEC.md S1). Changing the precision clears the two
// ends rather than guessing a conversion. The server checks the period again either way.
//
// THE BUDGET IS TEXT, AND A BLANK IS NO BUDGET. The field holds what was typed; `budgetForRequest`
// turns a blank into `null` — never `""` (the contract refuses it) and never `"0"` (a zero budget is a
// real decision, distinct from none). The server checks the amount and stores it to two decimals; the
// form never parses it, so no float ever touches it. Changing the precision clears the two dates and
// leaves the budget alone.
//
// Every field is `text-base sm:text-sm`: 16px on a phone, so iOS does not zoom into it.

import { useState } from 'react';
import type { TripPrecision } from '@b8/contracts/trips';

export interface TripFormValue {
  name: string;
  note: string;
  precision: TripPrecision;
  start: string;
  end: string;
  /** The Budget field as typed; `''` is no budget. */
  budget: string;
}

/** The Budget field as the request's `budget`: a blank (or only spaces) is `null`, anything else as typed. */
export function budgetForRequest(text: string): string | null {
  const t = text.trim();
  return t === '' ? null : t;
}

const PRECISION_LABEL: Record<TripPrecision, string> = { day: 'Exact days', month: 'Months', year: 'Year' };

export default function TripForm({ initial, submitLabel, onSubmit, onCancel }: {
  initial: TripFormValue;
  submitLabel: string;
  onSubmit: (value: TripFormValue) => Promise<void>;
  onCancel: () => void;
}) {
  const [v, setV] = useState<TripFormValue>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<TripFormValue>) => setV((cur) => ({ ...cur, ...patch }));
  const endType = v.precision === 'day' ? 'date' : v.precision === 'month' ? 'month' : 'text';

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // An empty end is a one-unit trip: the end is the start.
      await onSubmit({ ...v, end: v.end === '' ? v.start : v.end });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} data-form="trip" className="mb-6 rounded-xl border border-gray-200 p-4 space-y-3">
      <label className="block">
        <span className="text-xs font-medium text-gray-500">Trip</span>
        <input value={v.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} required disabled={busy}
          placeholder="Where to" aria-label="Trip name"
          className="mt-1 w-full min-w-0 text-base sm:text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50" />
      </label>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="block min-w-0">
          <span className="text-xs font-medium text-gray-500">Dates as</span>
          <select value={v.precision} disabled={busy} aria-label="Dates as"
            onChange={(e) => set({ precision: e.target.value as TripPrecision, start: '', end: '' })}
            className="mt-1 w-full min-w-0 text-base sm:text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50">
            {(Object.keys(PRECISION_LABEL) as TripPrecision[]).map((p) => <option key={p} value={p}>{PRECISION_LABEL[p]}</option>)}
          </select>
        </label>
        <label className="block min-w-0">
          <span className="text-xs font-medium text-gray-500">From</span>
          <input type={endType} value={v.start} onChange={(e) => set({ start: e.target.value })} required disabled={busy}
            aria-label="From" placeholder={v.precision === 'year' ? 'YYYY' : v.precision === 'month' ? 'YYYY-MM' : 'YYYY-MM-DD'}
            inputMode={v.precision === 'year' ? 'numeric' : undefined} maxLength={v.precision === 'year' ? 4 : undefined}
            className="mt-1 w-full min-w-0 text-base sm:text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50" />
        </label>
        <label className="block min-w-0">
          <span className="text-xs font-medium text-gray-500">To <span className="font-normal text-gray-400">(optional)</span></span>
          <input type={endType} value={v.end} onChange={(e) => set({ end: e.target.value })} disabled={busy}
            aria-label="To" placeholder={v.precision === 'year' ? 'YYYY' : v.precision === 'month' ? 'YYYY-MM' : 'YYYY-MM-DD'}
            inputMode={v.precision === 'year' ? 'numeric' : undefined} maxLength={v.precision === 'year' ? 4 : undefined}
            className="mt-1 w-full min-w-0 text-base sm:text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50" />
        </label>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="block min-w-0">
          <span className="text-xs font-medium text-gray-500">Budget <span className="font-normal text-gray-400">(optional)</span></span>
          <input type="text" value={v.budget} onChange={(e) => set({ budget: e.target.value })} disabled={busy}
            aria-label="Budget" inputMode="decimal" placeholder="0.00" autoComplete="off" maxLength={13}
            className="mt-1 w-full min-w-0 text-base sm:text-sm font-mono border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50" />
        </label>
      </div>
      <label className="block">
        <span className="text-xs font-medium text-gray-500">Note <span className="font-normal text-gray-400">(optional)</span></span>
        <textarea value={v.note} onChange={(e) => set({ note: e.target.value })} maxLength={500} rows={2} disabled={busy} aria-label="Note"
          className="mt-1 w-full min-w-0 text-base sm:text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50" />
      </label>
      {error && <p className="text-sm text-red-500">{error}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy || v.name.trim() === '' || v.start === ''}
          className="px-4 py-2 rounded-lg bg-gray-900 text-white text-sm hover:bg-gray-700 disabled:opacity-50">
          {busy ? 'Saving…' : submitLabel}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className="text-sm text-gray-500 hover:text-gray-800 disabled:opacity-50">Cancel</button>
      </div>
    </form>
  );
}
