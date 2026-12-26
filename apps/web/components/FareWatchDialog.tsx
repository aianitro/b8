'use client';

// Fare watching (FW1, re-keyed to the travel item by TV1c) — the fare watch of one travel item, in a dialog opened
// from the fare block on /travel/[id]: the form that turns the watch on or edits it (destination airports, nights,
// an optional target price), Turn off, the open deals as phrases, and the check history, newest first, each check
// with the link out to the same search on Google Flights. Every request goes to `/api/v1/trips/<id>/fare-watch`.
//
// THE SAME DIALOG PATTERN AS `LoyaltyCertificatePopup`: a native <dialog>, rendered closed on the server
// and opened with `showModal()`; Escape, the close button and a click on the backdrop close it, and focus
// goes back to the button that opened it. `m-auto` restores the centring the CSS reset removes, and the
// width is `min(36rem, 100vw - 2rem)`, so it never makes a 390 px page scroll sideways.
//
// THE HISTORY IS THE SERVER'S. Opening the dialog of a watched item reads `GET .../fare-watch` once; the
// lists are drawn exactly as answered (newest first, at most sixty checks). A static render can hand the
// answer in as `initialDetail`, which is how the tests draw it without a browser.
//
// NO FARE TEXT IN A LABEL. The place, the airports and the prices are visible text only: the dialog is
// named by its visible heading (`aria-labelledby`), never by an `aria-label` or a `title` holding a place
// or a code. The item's name is rendered as text by React, never as markup.
//
// STATES WITHOUT A FORM: with no source key on the server the dialog says exactly that and offers
// nothing that implies a search; with no home airports it asks for them first. In both, an item that is
// already watched still offers Turn off (G3 A3g): removing a watch needs no search, and an owner who took
// the key away must not be left with a watch they cannot end. With every home airport also a destination
// (possible only after the home airports changed) the form stays and says the two overlap.
//
// NO DEAD CONTROL (SPEC-TV1c.md Q12 S4). A watched item that is no longer watchable (a year item, or one awaiting
// "Did you go?") opens with `editable` false: history, deals and Turn off, and no form, no field and no Save, because
// the route would refuse any save there. The page decides `editable` from the server's item; this file only obeys it.
//
// A WATCHED ITEM'S FORM WAITS FOR ITS WATCH (G3 A3g). The form of a watched item is drawn only once its
// stored watch has been read, filled with it. While the read is in flight there is no form, and if it
// fails the dialog says one fixed sentence and still shows no form: a blank form there would read "Watch
// fares", and saving it would replace the existing watch with whatever was typed.
//
// ONE STYLE FOR SAVE ON THE PAGE (G3 A3f). The submit button is the app's outlined Add style (as the home
// airports' Save), not a filled one, and only the price itself is monospace in a history row;
// "No fares found" and "Check failed" are words, in the body font.
//
// Turn off removes the watch with its checks and deals, so it goes through a confirmation rendered in
// the dialog and held in state, never a browser dialog. After a save or a turn-off the page refreshes
// and the row comes back from the server; while a request is in flight the controls say "Saving…".

import { useId, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
// The one calendar formatter of the contracts ('5 Apr 2027'), shared with the old plan rows rather than copied.
import { formatPlanDate } from '@b8/contracts/placePlans';
import {
  fareDealPhrase, fareSearchUrl, formatFarePrice, type FareCheck, type FareWatchDetailResponse,
} from '@b8/contracts/fares';

const BUTTON = 'min-h-11 px-3 text-sm sm:min-h-0 sm:py-1.5 rounded-lg disabled:opacity-50';
/** The app's outlined Add style (`FareHomeAirports`' Save). */
const OUTLINED = 'border border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700 transition-colors';

/** The one sentence a watched item's dialog shows when its watch could not be read. Never the server's text. */
export const FARE_DETAIL_FAILED = 'This fare watch could not be loaded. Close it and try again.';

/** One fare request; resolves with the envelope's `data`, or throws with the route's own sentence. */
export async function fareRequest(method: 'GET' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('The server could not be reached. Try again.');
  }
  const json = (await res.json().catch(() => null)) as { success?: boolean; data?: unknown; error?: { message?: string } } | null;
  if (!res.ok || !json?.success) throw new Error(json?.error?.message ?? 'That did not save. Try again.');
  return json.data;
}

function stopsText(stops: number | null): string | null {
  if (stops === null) return null;
  if (stops === 0) return 'Nonstop';
  return stops === 1 ? '1 stop' : `${stops} stops`;
}

/** One history row: the dates, then the fare (or the fixed word for an empty or failed check), then what the source said. */
function CheckRow({ check }: { check: FareCheck }) {
  const stops = stopsText(check.stops);
  return (
    <li data-fare-check={check.id} data-fare-status={check.status} className="py-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-gray-700">{formatPlanDate(check.outboundDate)} to {formatPlanDate(check.returnDate)}</span>
        {check.status === 'ok' && check.price !== null ? (
          <span className="font-mono text-gray-900">{formatFarePrice(check.price)}</span>
        ) : (
          <span className="text-gray-900">{check.status === 'empty' ? 'No fares found' : 'Check failed'}</span>
        )}
      </div>
      <div className="flex flex-wrap gap-x-2 text-xs text-gray-400">
        <span>Checked {formatPlanDate(check.checkedOn)}</span>
        {check.airlines !== null ? <span className="break-words">{check.airlines}</span> : null}
        {stops !== null ? <span>{stops}</span> : null}
        {check.priceLevel !== null ? <span>Price level {check.priceLevel}</span> : null}
        {check.typicalLow !== null && check.typicalHigh !== null ? (
          <span>Typical {formatFarePrice(check.typicalLow)} to {formatFarePrice(check.typicalHigh)}</span>
        ) : null}
      </div>
      <a data-fare-link="" href={fareSearchUrl(check)} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline">
        Open in Google Flights
      </a>
    </li>
  );
}

export default function FareWatchDialog({ tripId, name, watched, editable = true, configured, homeAirports, initialDetail = null }: {
  tripId: number;
  /** The item's name, shown under the heading as text. */
  name: string;
  /** Whether the item has a watch (the page's summary says so); the button reads "Fares" or "Watch fares". */
  watched: boolean;
  /** Whether a watch may be saved for the item now (Q12): false draws no form at all, only history, deals and Turn off. */
  editable?: boolean;
  /** Whether the server holds a source key. */
  configured: boolean;
  /** The household's home airports, stored form. */
  homeAirports: readonly string[];
  /** The detail answer, when already known (static renders); otherwise read when the dialog opens. */
  initialDetail?: FareWatchDetailResponse | null;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const [detail, setDetail] = useState<FareWatchDetailResponse | null>(initialDetail);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detailFailed, setDetailFailed] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const watch = detail?.watch ?? null;
  const [destinations, setDestinations] = useState(watch ? watch.destinations.join(', ') : '');
  const [nights, setNights] = useState(watch ? String(watch.nights) : '7');
  const [target, setTarget] = useState(watch?.targetPrice ? String(watch.targetPrice) : '');
  const busy = saving || refreshing;
  const path = `/api/v1/trips/${tripId}/fare-watch`;
  const overlap = watch !== null && homeAirports.length > 0 && homeAirports.every((h) => watch.destinations.includes(h));
  // A watched item's form waits for the read of its stored watch (see the header); an unwatched item's
  // form is blank. A read that answers no watch (removed elsewhere meanwhile) gives the blank form too.
  const formReady = !watched || detail !== null;

  async function open() {
    setError(null);
    setDetailFailed(false);
    dialog.current?.showModal();
    if (!watched || detail !== null) return;
    setLoading(true);
    try {
      const d = (await fareRequest('GET', path)) as FareWatchDetailResponse;
      setDetail(d);
      if (d.watch) {
        setDestinations(d.watch.destinations.join(', '));
        setNights(String(d.watch.nights));
        setTarget(d.watch.targetPrice === null ? '' : String(d.watch.targetPrice));
      }
    } catch {
      setDetailFailed(true);
    } finally {
      setLoading(false);
    }
  }

  async function send(method: 'PUT' | 'DELETE') {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const body = method === 'PUT'
        ? {
            destinations: destinations.split(/[\s,]+/).filter((c) => c !== ''),
            nights: nights.trim() === '' ? 7 : Number(nights),
            targetPrice: target.trim() === '' ? null : Number(target),
          }
        : undefined;
      await fareRequest(method, path, body);
      setDetail(null);
      dialog.current?.close();
      startRefresh(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not save. Try again.');
    } finally {
      setSaving(false);
      setConfirmOff(false);
    }
  }

  const turnOffButton = (
    <button type="button" data-fare-off="" disabled={busy} onClick={() => setConfirmOff(true)} className={`${BUTTON} text-red-400 hover:text-red-600`}>
      Turn off
    </button>
  );
  const turnOffAsk = (
    <div data-fare-off-ask="" className="flex flex-wrap items-center gap-2 text-sm text-gray-700">
      <span>Turn off and delete this trip&apos;s fare history?</span>
      <button type="button" data-fare-off-confirm="" disabled={busy} onClick={() => void send('DELETE')} className={`${BUTTON} text-red-400 hover:text-red-600`}>Turn off</button>
      <button type="button" data-fare-off-cancel="" disabled={busy} onClick={() => setConfirmOff(false)} className={`${BUTTON} text-gray-500 hover:text-gray-700`}>Keep</button>
    </div>
  );

  return (
    <>
      <button ref={opener} type="button" data-fare-open={tripId} aria-haspopup="dialog" onClick={open}
        className="min-h-11 px-2 text-xs text-blue-600 hover:text-blue-800 sm:min-h-0 sm:py-1">
        {watched ? 'Fares' : 'Watch fares'}
      </button>
      <dialog ref={dialog} aria-labelledby={headingId} data-fare-dialog={tripId}
        onClose={() => opener.current?.focus()}
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className="m-auto w-[min(36rem,calc(100vw-2rem))] max-w-none rounded-xl border border-gray-200 bg-white p-0 text-left shadow-lg backdrop:bg-gray-900/30">
        <div className="max-h-[85vh] overflow-y-auto p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id={headingId} className="text-lg font-semibold text-gray-900">Fare watch</h2>
              <p data-fare-place="" className="break-words text-xs text-gray-400">{name}</p>
            </div>
            <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}
              className="grid size-11 shrink-0 place-items-center rounded text-gray-500 hover:bg-gray-100 sm:size-8">
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="size-4">
                <path d="M5 5l10 10M15 5L5 15" />
              </svg>
            </button>
          </div>

          {!configured ? (
            <p data-fare-not-set-up="" className="mt-3 text-sm text-gray-700">Fare watching is not set up on the server.</p>
          ) : !editable ? (
            <p data-fare-paused="" className="mt-3 text-sm text-gray-700">Fares are not checked for this trip now.</p>
          ) : homeAirports.length === 0 ? (
            <p data-fare-no-home="" className="mt-3 text-sm text-gray-700">Set your home airports first.</p>
          ) : !formReady ? null : (
            <form className="mt-3 grid gap-3" onSubmit={(e) => { e.preventDefault(); void send('PUT'); }}>
              {overlap ? <p className="text-sm text-amber-700">Home and destination airports overlap.</p> : null}
              <label className="grid min-w-0 gap-1 text-xs text-gray-500">
                Destination airports
                <input data-fare-field="destinations" value={destinations} onChange={(e) => setDestinations(e.target.value)} disabled={busy}
                  placeholder="NRT, HND" autoCapitalize="characters" autoComplete="off"
                  className="min-h-11 w-full min-w-0 rounded-lg border border-gray-200 px-3 text-base text-gray-900 sm:min-h-0 sm:py-1.5 sm:text-sm" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid min-w-0 gap-1 text-xs text-gray-500">
                  Nights
                  <input data-fare-field="nights" type="number" min={1} max={60} step={1} inputMode="numeric" value={nights} onChange={(e) => setNights(e.target.value)} disabled={busy}
                    className="min-h-11 w-full min-w-0 rounded-lg border border-gray-200 px-3 text-base text-gray-900 sm:min-h-0 sm:py-1.5 sm:text-sm" />
                </label>
                <label className="grid min-w-0 gap-1 text-xs text-gray-500">
                  Target price (optional)
                  <input data-fare-field="target" type="number" min={1} step={1} inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} disabled={busy}
                    className="min-h-11 w-full min-w-0 rounded-lg border border-gray-200 px-3 text-base text-gray-900 sm:min-h-0 sm:py-1.5 sm:text-sm" />
                </label>
              </div>
              <p className="text-xs text-gray-400">From {homeAirports.join(', ')}. Checked each morning; a fare below the target, a new low or one the source rates low is marked Deal.</p>
              <div className="flex flex-wrap items-center gap-2">
                <button type="submit" data-fare-save="" disabled={busy} className={`${BUTTON} ${OUTLINED}`}>
                  {busy ? 'Saving…' : watch ? 'Save' : 'Watch fares'}
                </button>
                {watch && !confirmOff ? turnOffButton : null}
              </div>
              {confirmOff ? turnOffAsk : null}
            </form>
          )}
          {(!configured || !editable || homeAirports.length === 0) && watched ? (
            <div className="mt-3 grid gap-2">
              {confirmOff ? turnOffAsk : <div>{turnOffButton}</div>}
            </div>
          ) : null}
          {detailFailed ? <p data-fare-detail-failed="" className="mt-3 text-sm text-red-500">{FARE_DETAIL_FAILED}</p> : null}
          {error ? <p className="mt-2 text-red-500 text-sm">{error}</p> : null}
          {loading ? <p className="mt-3 text-sm text-gray-400">Loading…</p> : null}

          {detail !== null && detail.deals.length > 0 ? (
            <div data-fare-deals="" className="mt-4">
              <h3 className="text-xs font-medium uppercase tracking-wide text-gray-400">Open deals</h3>
              <ul className="text-sm text-gray-900">
                {detail.deals.map((d) => (
                  <li key={d.id} data-fare-deal={d.kind}>{formatFarePrice(d.price)}, {fareDealPhrase(d.kind)}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {detail !== null && detail.checks.length > 0 ? (
            <div data-fare-history="" className="mt-4">
              <h3 className="text-xs font-medium uppercase tracking-wide text-gray-400">History</h3>
              <ul className="divide-y divide-gray-100 text-sm">
                {detail.checks.map((c) => <CheckRow key={c.id} check={c} />)}
              </ul>
            </div>
          ) : null}
        </div>
      </dialog>
    </>
  );
}
