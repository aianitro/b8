'use client';

// One membership's balance history as an icon in its /travel row and a dialog (P8-42i15): a step-line
// chart of the balance over time and, under it, the same readings as a table, newest first, each with
// its date, balance, source word and the change from the reading before it.
//
// EVERY ROW HAS THE ICON, a membership with no readings included (its dialog says so in words). It is
// muted grey like an unlinked card icon: it opens something, it does not report a state.
//
// THE HISTORY IS FETCHED WHEN THE DIALOG OPENS, and again on every open (spec D10). The page load carries
// none: loading every membership's whole history with the page would be unbounded, and a balance added
// in place a moment ago must show the next time the dialog opens. This is the one deliberate exception
// to the `uiux-promax` rule that chart data arrives as server props. The fetch is in the click handler
// only, never at render or in an effect. A response that arrives after the dialog was closed and
// opened again is dropped (the request counter), so one open never shows another's data; a failure
// shows the message inline and the next open tries again.
//
// NOTHING IS DECIDED HERE. `historyView` (lib/domain/loyaltyHistory.ts) turns the payload into the
// chart's points, the note about readings in another unit, and the table rows with their exact change;
// this file only draws them.
//
// THE SAME DIALOG PATTERN AS `LoyaltyCertificatePopup`: a native <dialog>, rendered closed on the server
// and opened with `showModal()`; Escape, the close button and a click on the backdrop close it, and
// focus goes back to the icon. The table scrolls inside the dialog, whose height is bounded by the
// viewport, so a long history never pushes the dialog off screen; nothing in it is wider than the
// dialog at a phone width.

import { useRef, useState } from 'react';
import { LoyaltyObservationHistoryResponseSchema } from '@b8/contracts/loyalty';
import { historyView, type HistoryView } from '@/lib/domain/loyaltyHistory';
import LoyaltyHistoryChart from './charts/LoyaltyHistoryChart';

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; view: HistoryView; truncated: boolean };

/** The history route's body as the dialog's state. A failure is the server's message, never a throw. */
function stateOf(body: unknown): State {
  const parsed = LoyaltyObservationHistoryResponseSchema.safeParse(body);
  if (parsed.success && parsed.data.success) {
    return { kind: 'ready', view: historyView(parsed.data.data.readings), truncated: parsed.data.data.truncated };
  }
  const message = (body as { error?: { message?: unknown } } | null)?.error?.message;
  return { kind: 'error', message: typeof message === 'string' ? message : 'The balance history could not be loaded. Try again.' };
}

export default function LoyaltyHistoryPopup({ membershipId, holder }: {
  membershipId: number;
  /** `<program> · <member>`, the popup's subtitle and the icon's name. */
  holder: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const icon = useRef<HTMLButtonElement>(null);
  const request = useRef(0);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [phone, setPhone] = useState(false);
  const label = `Balance history: ${holder}`;

  async function open() {
    const mine = ++request.current;
    setState({ kind: 'loading' });
    setPhone(!window.matchMedia('(min-width: 640px)').matches);
    dialog.current?.showModal();
    let next: State;
    try {
      const res = await fetch(`/api/v1/loyalty/memberships/${membershipId}/observations`);
      next = stateOf(await res.json().catch(() => null));
    } catch {
      next = { kind: 'error', message: 'The server could not be reached. Try again.' };
    }
    if (mine === request.current) setState(next);
  }

  return (
    <>
      <button ref={icon} type="button" aria-label={label} aria-haspopup="dialog" title={label} data-history={membershipId}
        onClick={open}
        className="grid size-8 place-items-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-[18px]">
          <path d="M4 4v16h16" />
          <path d="M7 16v-4h4v-3h4V6h4" />
        </svg>
      </button>
      <dialog ref={dialog} aria-label={label} data-history-dialog={membershipId}
        onClose={() => { request.current++; icon.current?.focus(); }}
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-xl border border-gray-200 bg-white p-0 text-left shadow-lg backdrop:bg-gray-900/30 open:flex open:flex-col">
        <div className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-6">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-gray-900">Balance history</h2>
            <p className="break-words text-xs text-gray-400">{holder}</p>
          </div>
          <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}
            className="grid size-8 shrink-0 place-items-center rounded text-gray-500 hover:bg-gray-100">
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="size-4">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto px-4 pb-4 pt-3 sm:px-6 sm:pb-6">
          {state.kind === 'loading' && <p className="text-sm text-gray-400">Loading…</p>}
          {state.kind === 'error' && <p role="alert" className="text-red-500 text-sm">{state.message}</p>}
          {state.kind === 'ready' && <HistoryBody view={state.view} truncated={state.truncated} phone={phone} />}
        </div>
      </dialog>
    </>
  );
}

/** The chart, the note and the table, or the words for an empty history. */
function HistoryBody({ view, truncated, phone }: { view: HistoryView; truncated: boolean; phone: boolean }) {
  if (view.chart === null) return <p className="text-sm text-gray-400">No balance readings yet.</p>;
  return (
    <>
      <LoyaltyHistoryChart chart={view.chart} phone={phone} />
      {view.note !== null && <p data-history-note className="mt-1 text-xs text-gray-400">{view.note}</p>}
      {truncated && <p className="mt-1 text-xs text-gray-400">Showing the newest readings only.</p>}
      {/* Auto layout, `text-xs` below `sm`: each column takes its content's width, so a change such as
          `+12 points` stays on one line at a phone width; a cell wraps only at a space when a long
          balance leaves no room, and never pushes the table wider than the dialog. */}
      <table data-history-table className="mt-3 w-full text-xs sm:text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-gray-400">
            <th className="pb-2 font-medium">Date</th>
            <th className="pb-2 pl-2 text-right font-medium">Balance</th>
            <th className="pb-2 pl-2 text-right font-medium">Change</th>
            <th className="pb-2 pl-3 font-medium">Source</th>
          </tr>
        </thead>
        <tbody>
          {view.rows.map((r, i) => (
            <tr key={i} data-history-row className="border-b border-gray-100 last:border-0 hover:bg-gray-50">
              <td className="py-1.5 whitespace-nowrap text-gray-700">{r.asOf}</td>
              <td className="py-1.5 pl-2 text-right font-mono text-gray-900">{r.balance}</td>
              <td className={`py-1.5 pl-2 text-right font-mono ${r.change === '—' ? 'text-gray-400' : 'text-gray-600'}`}>{r.change}</td>
              <td className="py-1.5 pl-3 text-gray-500">{r.source}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
