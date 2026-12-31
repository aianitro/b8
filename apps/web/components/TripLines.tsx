'use client';

// Trips (TR1a) — a trip's planned lines on /trips/[id]: kind, label, estimate, and what has been
// charged against each, with the unplaced charges as a row of their own and the trip's totals below.
// Add, edit and remove a line here. Removing a line keeps its charges on the trip, unplaced. TR1w: a line is edited in
// its row, field by field (see `LineRow`); Add keeps its form.
//
// EVERY FIGURE IS THE PAYLOAD'S, as text. The UI formats it and adds nothing up (SPEC.md Non-goals).
// An actual is "—" when nothing is charged (`chargeCount` 0) and zero dollars only when charges net
// to zero; a negative difference (over the estimate) is red, as `/budget` shows "remaining".

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, Plus, X } from 'lucide-react';
import { TRIP_LINE_KINDS, TRIP_MAX_LINES, type TripDetail, type TripLine, type TripLineKind } from '@b8/contracts/trips';
import { formatMoney, formatSigned, isNegative } from '@/lib/domain/trips';
import { KIND_LABEL, TRIP_ADD_STYLE, tripRequest } from '@/lib/tripsClient';
import { lineNameField, lineRemoval, lineSave, type LineEdit } from '@/lib/travel/inlineEdit';
import type { FieldState } from '@/lib/travel/useTripSaves';
import { FieldError, FieldTick } from './TripFieldStatus';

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

/** A line field being typed into in its row. */
type Typing = 'label' | 'estimate' | null;
const ICON = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-5 sm:min-w-5';

// TR1w (plan/tasks/TR1w-trip-inline-edit/SPEC.md, ITEM.md R10, Q2): NO EDIT MODE for a line either. Its kind is a select
// that saves on change, its name and its estimate are buttons that turn into a field (Enter or leaving it saves, Esc
// restores), each save sending only its own key through the existing line PATCH (`lineSave`). The estimate is edited from
// the first cell: the three figure cells stay exactly as they were. A line named after its kind shows the kind select
// where the name would be, with an icon to give it a name, so it still reads once ("Car rental", never twice).
// × removes the line. One with no charges goes at once and the table offers an Undo that POSTs its kind, name and
// estimate again; one holding charges asks first and offers NO Undo, because a new line has no links and its charges stay
// on the trip unplaced (Q2: an Undo that cannot restore them would pretend to).
function LineRow({ trip, line, onRemoved }: {
  trip: TripDetail; line: TripLine;
  onRemoved: (removed: { label: string; undo: { kind: TripLineKind; label: string; estimate: string } | null }) => void;
}) {
  const router = useRouter();
  const [, startRefresh] = useTransition();
  const [shown, setShown] = useState(line);
  const [seen, setSeen] = useState(line);
  const [typing, setTyping] = useState<Typing>(null);
  const [draft, setDraft] = useState('');
  const [state, setState] = useState<FieldState | undefined>(undefined);
  const [confirming, setConfirming] = useState(false);
  const [gone, setGone] = useState(false);
  const done = useRef(false);
  if (seen !== line) { setSeen(line); setShown(line); }
  useEffect(() => {
    if (state?.status !== 'saved') return;
    const t = setTimeout(() => setState(undefined), 1500);
    return () => clearTimeout(t);
  }, [state]);
  const path = `/api/v1/trips/${trip.id}/lines/${line.id}`;
  const removal = lineRemoval(shown);
  const named = lineNameField(shown) !== '';

  async function send(body: Partial<Pick<TripLine, 'kind' | 'label' | 'estimate'>>) {
    const before = shown;
    setShown({ ...shown, ...body });
    setState({ status: 'saving' });
    try {
      await tripRequest('PATCH', path, body);
      setState({ status: 'saved' });
      startRefresh(() => router.refresh());
    } catch (e) {
      setShown(before);
      setState({ status: 'error', message: e instanceof Error ? e.message : 'That did not work. Try again.', retry: () => { void send(body); } });
    }
  }
  function edit(e: LineEdit) {
    const out = lineSave(shown, e);
    if (out.kind === 'refused') setState({ status: 'error', message: out.message });
    if (out.kind === 'save') void send(out.body);
  }
  function open(field: 'label' | 'estimate') {
    done.current = false;
    setDraft(field === 'label' ? lineNameField(shown) : shown.estimate);
    setState(undefined);
    setTyping(field);
  }
  function finish(save: boolean) {
    if (done.current || typing === null) return;
    done.current = true;
    const field = typing;
    setTyping(null);
    if (save) edit(field === 'label' ? { field: 'label', value: draft } : { field: 'estimate', value: draft });
  }
  async function drop() {
    setConfirming(false);
    setState({ status: 'saving' });
    try {
      await tripRequest('DELETE', path);
      setGone(true);
      onRemoved({ label: shown.label, undo: removal.undo });
      startRefresh(() => router.refresh());
    } catch (e) {
      setState({ status: 'error', message: e instanceof Error ? e.message : 'That did not work.', retry: () => { void drop(); } });
    }
  }
  if (gone) return null;

  const field = (label: string, cls: string) => (
    <input value={draft} autoFocus aria-label={label} data-line-field={typing ?? ''} maxLength={typing === 'label' ? 80 : 13}
      inputMode={typing === 'estimate' ? 'decimal' : undefined} placeholder={typing === 'label' ? 'Name (optional)' : 'Estimate'}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      }}
      onBlur={() => finish(true)} className={`min-w-0 rounded-md border border-gray-200 bg-white px-2 py-1 text-base sm:text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 ${cls}`} />
  );
  const kindSelect = (cls: string) => (
    <select value={shown.kind} aria-label="Kind" data-line-kind="" onChange={(e) => edit({ field: 'kind', value: e.target.value as TripLineKind })}
      className={`min-h-11 min-w-0 rounded-md border border-transparent bg-transparent text-base sm:text-sm hover:border-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-900/10 sm:min-h-0 ${cls}`}>
      {TRIP_LINE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
    </select>
  );
  return (
    <tr data-line-id={line.id} className="border-b border-gray-100 align-top">
      <td className="py-2 min-w-0">
        {typing === 'label' ? field('Name', 'w-full') : named ? (
          <button type="button" onClick={() => open('label')} aria-label="Edit name" title="Edit name" data-line-name=""
            className="min-h-11 min-w-0 rounded-md text-left break-words text-gray-900 hover:bg-gray-50 sm:min-h-0">{shown.label}</button>
        ) : (
          <span className="flex min-w-0 items-center gap-1">
            {kindSelect('text-gray-900')}
            <button type="button" onClick={() => open('label')} aria-label="Add a name" title="Add a name" data-line-name="" className={ICON}>
              <Pencil size={12} aria-hidden="true" />
            </button>
          </span>
        )}
        <p className="flex min-w-0 flex-wrap items-center gap-x-1 text-xs text-gray-400">
          {named ? <>{kindSelect('text-gray-400')} · </> : null}{shown.chargeCount} charge{shown.chargeCount === 1 ? '' : 's'}
          {typing === 'estimate' ? field('Estimate', 'w-28 text-right font-mono') : (
            <button type="button" onClick={() => open('estimate')} aria-label="Edit estimate" title="Edit estimate" data-line-estimate="" className={ICON}>
              <Pencil size={12} aria-hidden="true" />
            </button>
          )}
          <button type="button" aria-label={`Remove ${shown.label}`} data-line-remove="" className={ICON}
            onClick={() => (removal.undo === null ? setConfirming(true) : void drop())}>
            <X size={14} aria-hidden="true" />
          </button>
          <FieldTick state={state} />
        </p>
        {confirming && removal.confirm !== null ? (
          <p data-line-confirm="" className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-gray-600">
            <span className="min-w-0 break-words">Remove {shown.label}? {removal.confirm}</span>
            <button type="button" data-line-confirm-yes="" onClick={() => void drop()} className="min-h-11 font-medium text-red-600 hover:text-red-700 sm:min-h-0">Remove line</button>
            <button type="button" onClick={() => setConfirming(false)} className="min-h-11 text-gray-500 hover:text-gray-800 sm:min-h-0">Keep</button>
          </p>
        ) : null}
        <FieldError field={`line-${line.id}`} state={state} />
      </td>
      <Figures estimate={line.estimate} actual={line.actual} difference={line.difference} count={line.chargeCount} planned />
    </tr>
  );
}

export default function TripLines({ trip }: { trip: TripDetail }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [undo, setUndo] = useState<{ label: string; body: { kind: TripLineKind; label: string; estimate: string } } | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);
  const full = trip.lines.length >= TRIP_MAX_LINES;
  // One live Undo for the lines (SPEC Q3), for about five seconds; a newer removal replaces it.
  useEffect(() => {
    if (undo === null) return;
    const t = setTimeout(() => setUndo(null), 5000);
    return () => clearTimeout(t);
  }, [undo]);
  async function restore(body: { kind: TripLineKind; label: string; estimate: string }) {
    setUndo(null);
    setUndoError(null);
    try { await tripRequest('POST', `/api/v1/trips/${trip.id}/lines`, body); router.refresh(); } catch (e) { setUndoError(e instanceof Error ? e.message : 'That did not work.'); }
  }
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
      {undo ? (
        <p data-line-undo="" role="status" className="mb-2 flex min-w-0 flex-wrap items-center gap-x-2 text-sm text-gray-500">
          <span className="min-w-0 break-words">Removed {undo.label}</span>
          <span aria-hidden="true">·</span>
          <button type="button" data-line-undo-button="" onClick={() => void restore(undo.body)}
            className="min-h-11 font-medium text-gray-700 underline underline-offset-2 hover:text-gray-900 sm:min-h-0">Undo</button>
        </p>
      ) : null}
      {undoError ? <p className="mb-2 text-sm text-red-500">{undoError}</p> : null}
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
          {trip.lines.map((l) => (
            <LineRow key={l.id} trip={trip} line={l}
              onRemoved={(r) => { setUndoError(null); setUndo(r.undo === null ? null : { label: r.label, body: r.undo }); }} />
          ))}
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
