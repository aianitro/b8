'use client';

// Trips (TR1a) — a trip's planned lines on /trips/[id]: kind, label, estimate, and what has been
// charged against each, with the unplaced charges as a row of their own and the trip's totals below.
// Add, edit and remove a line here. Removing a line keeps its charges on the trip, unplaced.
//
// EVERY FIGURE IS THE PAYLOAD'S, as text. The UI formats it and adds nothing up (SPEC.md Non-goals).
// An actual is "—" when nothing is charged (`chargeCount` 0) and zero dollars only when charges net
// to zero; a negative difference (over the estimate) is red, as `/budget` shows "remaining".

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { TRIP_LINE_KINDS, TRIP_MAX_LINES, type TripDetail, type TripLine, type TripLineKind } from '@b8/contracts/trips';
import { formatMoney, formatSigned, isNegative } from '@/lib/domain/trips';
import { KIND_LABEL, TRIP_ADD_STYLE, tripRequest } from '@/lib/tripsClient';

function Figures({ estimate, actual, difference, count, planned }: { estimate: string | null; actual: string; difference: string | null; count: number; planned: boolean }) {
  return (
    <>
      <td className="py-2 pl-2 text-right font-mono whitespace-nowrap text-xs sm:text-sm">{estimate === null || !planned ? '—' : formatMoney(estimate)}</td>
      <td data-figure="actual" className="py-2 pl-2 text-right font-mono whitespace-nowrap text-xs sm:text-sm">{count === 0 ? '—' : formatMoney(actual)}</td>
      <td data-figure="difference" className={`py-2 pl-2 text-right font-mono whitespace-nowrap text-xs sm:text-sm ${difference !== null && isNegative(difference) ? 'text-red-600' : 'text-gray-700'}`}>
        {difference === null || (count === 0 && !planned) ? '—' : formatSigned(difference)}
      </td>
    </>
  );
}

// THE NAME IS OPTIONAL (owner 2026-12-15: "it could be only one car rental, no need for extra info").
// The contract still requires a label, so a blank name is sent as the kind's own word ("Car rental").
// Such a line is shown once, not as "Car rental / Car rental", and its edit form opens with the name
// blank again, so changing the kind later renames it too. A typed name is kept as typed.
const nameOrKind = (label: string, kind: TripLineKind) => (label.trim() === '' ? KIND_LABEL[kind] : label.trim());
const isKindName = (line: TripLine) => line.label === KIND_LABEL[line.kind];

function LineForm({ initial, submitLabel, onSubmit, onCancel }: {
  initial: { kind: TripLineKind; label: string; estimate: string };
  submitLabel: string;
  onSubmit: (v: { kind: TripLineKind; label: string; estimate: string }) => Promise<void>;
  onCancel: () => void;
}) {
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form data-form="line" className="flex flex-wrap items-center gap-2 py-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try { await onSubmit({ ...v, label: nameOrKind(v.label, v.kind), estimate: v.estimate.trim() }); } catch (err) { setError(err instanceof Error ? err.message : 'That did not work. Try again.'); } finally { setBusy(false); }
      }}>
      <select value={v.kind} disabled={busy} aria-label="Kind" onChange={(e) => setV({ ...v, kind: e.target.value as TripLineKind })}
        className="min-w-0 text-base sm:text-sm border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-800 disabled:opacity-50">
        {TRIP_LINE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
      </select>
      <input value={v.label} disabled={busy} aria-label="Label" placeholder="Name (optional)" maxLength={80} onChange={(e) => setV({ ...v, label: e.target.value })}
        className="min-w-0 flex-1 basis-32 text-base sm:text-sm border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-800 disabled:opacity-50" />
      <input value={v.estimate} disabled={busy} aria-label="Estimate" placeholder="Estimate" inputMode="decimal" required onChange={(e) => setV({ ...v, estimate: e.target.value })}
        className="w-28 min-w-0 text-base sm:text-sm border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-right font-mono text-gray-800 disabled:opacity-50" />
      <button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg bg-gray-900 text-white text-sm hover:bg-gray-700 disabled:opacity-50">{busy ? 'Saving…' : submitLabel}</button>
      <button type="button" disabled={busy} onClick={onCancel} className="text-sm text-gray-500 hover:text-gray-800 disabled:opacity-50">Cancel</button>
      {error && <p className="basis-full text-sm text-red-500">{error}</p>}
    </form>
  );
}

function LineRow({ trip, line }: { trip: TripDetail; line: TripLine }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const path = `/api/v1/trips/${trip.id}/lines/${line.id}`;
  if (editing) {
    return (
      <tr><td colSpan={4}>
        <LineForm initial={{ kind: line.kind, label: isKindName(line) ? '' : line.label, estimate: line.estimate }} submitLabel="Save" onCancel={() => setEditing(false)}
          onSubmit={async (v) => { await tripRequest('PATCH', path, v); setEditing(false); router.refresh(); }} />
      </td></tr>
    );
  }
  return (
    <tr data-line-id={line.id} className="border-b border-gray-100 align-top">
      <td className="py-2 min-w-0">
        <p className="break-words text-gray-900">{line.label}</p>
        <p className="text-xs text-gray-400">
          {isKindName(line) ? '' : `${KIND_LABEL[line.kind]} · `}{line.chargeCount} charge{line.chargeCount === 1 ? '' : 's'} ·{' '}
          <button type="button" onClick={() => setEditing(true)} className="underline hover:text-gray-700">Edit</button>{' '}
          <button type="button" className="underline hover:text-red-600"
            onClick={async () => { try { await tripRequest('DELETE', path); router.refresh(); } catch (e) { setError(e instanceof Error ? e.message : 'That did not work.'); } }}>Remove</button>
        </p>
        {error && <p className="text-xs text-red-500">{error}</p>}
      </td>
      <Figures estimate={line.estimate} actual={line.actual} difference={line.difference} count={line.chargeCount} planned />
    </tr>
  );
}

export default function TripLines({ trip }: { trip: TripDetail }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const full = trip.lines.length >= TRIP_MAX_LINES;
  return (
    <section className="mb-8">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400">Planned</h2>
        {!full && (
          <button type="button" onClick={() => setAdding((a) => !a)} aria-expanded={adding} title="Add a planned item" className={TRIP_ADD_STYLE}>
            <Plus size={14} /> Add
          </button>
        )}
      </div>
      {adding && (
        <LineForm initial={{ kind: 'flight', label: '', estimate: '' }} submitLabel="Add" onCancel={() => setAdding(false)}
          onSubmit={async (v) => { await tripRequest('POST', `/api/v1/trips/${trip.id}/lines`, v); setAdding(false); router.refresh(); }} />
      )}
      <table className="w-full table-fixed text-sm">
        <colgroup><col /><col className="w-24 sm:w-32" /><col className="w-24 sm:w-32" /><col className="w-24 sm:w-32" /></colgroup>
        <thead>
          <tr className="border-b border-gray-200 text-left text-xs font-medium text-gray-400">
            <th className="pb-2 font-medium">Item</th>
            <th className="pb-2 pl-2 text-right font-medium">Estimate</th>
            <th className="pb-2 pl-2 text-right font-medium">Actual</th>
            <th className="pb-2 pl-2 text-right font-medium">Difference</th>
          </tr>
        </thead>
        <tbody>
          {trip.lines.length === 0 && (
            <tr><td colSpan={4} className="py-3 text-sm text-gray-400">No planned items yet.</td></tr>
          )}
          {trip.lines.map((l) => <LineRow key={l.id} trip={trip} line={l} />)}
          <tr data-line-id="unplaced" className="border-b border-gray-100 align-top">
            <td className="py-2 text-gray-500">Not on a planned item<p className="text-xs text-gray-400">{trip.unplaced.chargeCount} charge{trip.unplaced.chargeCount === 1 ? '' : 's'}</p></td>
            <Figures estimate={null} actual={trip.unplaced.actual} difference={null} count={trip.unplaced.chargeCount} planned={false} />
          </tr>
        </tbody>
        <tfoot>
          <tr data-line-id="total" className="font-semibold">
            <td className="py-2">Trip</td>
            <Figures estimate={trip.estimate} actual={trip.actual} difference={trip.difference} count={trip.chargeCount} planned={trip.lines.length > 0} />
          </tr>
        </tfoot>
      </table>
    </section>
  );
}
