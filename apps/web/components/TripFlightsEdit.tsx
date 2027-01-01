'use client';

// Travel (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md "Editing pattern", DQ4 to DQ8; TRF-U1 to TRF-U4, TRF-U10) — the
// client part of the Flights section: the rows, the inline Add, per-field saves, remove with Undo, Detach, and Attach.
//
// THE ROWS ARRIVE PREPARED. `TripFlights` (a server component) looked up this item's airports and passes each row's place
// names and date label, so nothing here knows the airport table. After every successful request the page is refreshed
// (`router.refresh()`, in a transition, as every TR1w edit), which re-derives both this list and the Route on the server; no
// geometry and no airport is ever fetched from here.
//
// A ROW. `FROM → TO`, the place names under it when known, the airline and number (`UA 123`) only when set, the date as
// '5 Jun 2087'. A TYPED row's date, airports and airline + number are buttons that open their own field in place (Enter or
// leaving the field saves that one field, Esc leaves it as it was), and a × removes it, leaving "Removed SFO → CDG · Undo"
// for about five seconds (one live Undo for the list; a newer removal replaces it; leaving the page drops it). A LINKED row
// is read live from its Nights & Miles leg: it says so, has no field control, and has a Detach (no Undo and no confirm: the
// leg stays in Nights & Miles and attaching again is one tap). × and Detach are always visible, never hover-only.
//
// THE RULES ARE `flightEdit.ts`'s: each save sends only its changed keys, already normalised by the contract's schemas; a
// refusal the client can see (a blank or bad airport, equal airports, half an airline and number, a day outside the window,
// the cap) is shown as the contract's sentence and sends nothing. A refusal only the server can see (a duplicate, a leg
// attached meanwhile) is shown as the server's sentence, and the list is left as it was.
//
// ATTACH lists the candidates the server answers (`GET …/flights/candidates`: booked, on no item, inside the item's window,
// at most 25) only when opened, and only on a dated item. No automatic matching and no suggestion: a person taps one.
//
// A PHONE. Every field is `text-base sm:text-sm` (16 px, so iOS does not zoom) and every control `min-h-11` below `sm`; text
// wraps (`min-w-0 break-words`) and the row wraps onto two lines, so nothing widens a 390 px page. The section's text follows
// the trip page's grays.

import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Link2, Plane, Plus, X } from 'lucide-react';
import { tripPlaceDateLabel } from '@b8/contracts/trips';
import type { TripFlight, TripFlightCandidate } from '@b8/contracts/tripFlights';
import { tripRequest } from '@/lib/tripsClient';
import {
  EMPTY_DRAFT, addBlocked, addFlight, afterAttach, fieldSave, flightCodeFields, flightCodeLabel, nextUndo, removalUndo,
  undoFlight, upperAsTyped, type FlightDraft, type FlightField, type FlightPeriod, type RemovedFlight,
} from '@/lib/travel/flightEdit';

/** A flight as the section draws it: the contract's seven keys, the date label and each endpoint's place name (or null). */
export interface FlightRow extends TripFlight {
  dateLabel: string;
  originPlace: string | null;
  destinationPlace: string | null;
}

/** How long "Removed … · Undo" stays (the TR1w places list's five seconds). */
const UNDO_MS = 5000;
/** Every input and select: 16 px on a phone, 44 px tall there. */
export const FLIGHT_FIELD = 'min-h-11 min-w-0 rounded-lg border border-gray-200 bg-white px-2 py-1 text-base text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50 sm:min-h-0 sm:text-sm';
/** A text button of a row (a date, an airport, the airline): 44 px on a phone. */
const ROW_BUTTON = 'min-h-11 shrink-0 rounded-md px-0.5 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-0';
/** A small word control (Add, Attach, Undo, Detach): 44 px on a phone. */
const WORD_BUTTON = 'inline-flex min-h-11 items-center gap-1 text-sm text-gray-500 hover:text-gray-800 disabled:opacity-50 sm:min-h-0';

type Editing = { id: number; field: FlightField } | null;

export default function TripFlightsEdit({ tripId, rows, period, canAttach }: {
  tripId: number;
  rows: readonly FlightRow[];
  period: FlightPeriod;
  canAttach: boolean;
}) {
  const router = useRouter();
  const [, startRefresh] = useTransition();
  const [editing, setEditing] = useState<Editing>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<FlightDraft>(EMPTY_DRAFT);
  const [undo, setUndo] = useState<{ flight: RemovedFlight; label: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [legs, setLegs] = useState<readonly TripFlightCandidate[] | null>(null);
  const [attachOpen, setAttachOpen] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const base = `/api/v1/trips/${tripId}/flights`;
  const blocked = addBlocked(rows.length);

  useEffect(() => {
    if (undo === null) return;
    const t = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [undo]);

  const refresh = () => startRefresh(() => router.refresh());

  /** Sends one request; true on success (the page then refreshes), false with the server's sentence shown. */
  async function send(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<boolean> {
    setBusy(true);
    try {
      await tripRequest(method, path, body);
      setMessage(null);
      refresh();
      return true;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'That did not work. Try again.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveField(row: FlightRow, field: FlightField, value: string | readonly [string, string]) {
    setEditing(null);
    const out = fieldSave(row, field, value, period);
    if (out.kind === 'refused') { setMessage(out.message); return; }
    if (out.kind !== 'save') return;
    await send('PATCH', `${base}/${row.id}`, out.body);
  }

  async function submitAdd() {
    const out = addFlight(draft, period, rows.length);
    if (out.kind === 'refused') { setMessage(out.message); return; }
    if (out.kind !== 'save') return;
    if (await send('POST', base, out.body)) setDraft(EMPTY_DRAFT);
  }

  async function remove(row: FlightRow) {
    const removed = removalUndo(row);
    if (!(await send('DELETE', `${base}/${row.id}`))) return;
    // A detach leaves no Undo (and leaves an older removal's Undo alone); a removal replaces any older Undo (one live Undo).
    if (removed !== null) setUndo({ flight: nextUndo(undo?.flight ?? null, removed) as RemovedFlight, label: `${row.origin} → ${row.destination}` });
  }

  async function restore() {
    if (undo === null) return;
    const out = undoFlight(undo.flight, rows);
    setUndo(null);
    if (out.kind === 'refused') { setMessage(out.message); return; }
    if (out.kind === 'save') await send('POST', base, out.body);
  }

  async function openAttach() {
    setAttachOpen(true);
    setLegs(null);
    try {
      const data = await tripRequest<{ legs: TripFlightCandidate[] }>('GET', `${base}/candidates`);
      setLegs(data.legs);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'That did not work. Try again.');
      setLegs([]);
    }
  }

  async function attach(leg: TripFlightCandidate) {
    setBusy(true);
    try {
      await tripRequest('POST', `${base}/attach`, { segmentId: leg.id });
      setLegs((cur) => afterAttach(cur ?? [], leg.id, { ok: true }).legs);
      setMessage(null);
      refresh();
    } catch (e) {
      const next = afterAttach(legs ?? [], leg.id, { ok: false, message: e instanceof Error ? e.message : 'That did not work. Try again.' });
      setLegs(next.legs);
      setMessage(next.message);
    } finally {
      setBusy(false);
    }
  }

  function closeAdd() {
    setAdding(false);
    addButton.current?.focus();
  }

  return (
    <>
      {rows.length > 0 ? (
        <ul data-flight-list="" className="min-w-0 space-y-2 text-sm text-gray-700">
          {rows.map((row) => (
            <li key={row.id} data-trip-flight={row.id} data-flight-kind={row.kind} className="flex min-w-0 items-start gap-2">
              <span aria-hidden="true" className="flex h-11 w-5 shrink-0 items-center justify-center text-gray-400 sm:h-5"><Plane size={14} /></span>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2">
                  {row.kind === 'typed' ? <TypedFields row={row} editing={editing} setEditing={setEditing} onSave={saveField} busy={busy} /> : <LinkedFields row={row} />}
                </div>
                {row.originPlace !== null || row.destinationPlace !== null ? (
                  <p data-flight-places="" className="min-w-0 break-words text-xs text-gray-500">
                    {row.originPlace ?? row.origin} → {row.destinationPlace ?? row.destination}
                  </p>
                ) : null}
              </div>
              {row.kind === 'typed' ? (
                <button type="button" data-flight-remove="" aria-label={`Remove flight ${row.origin} to ${row.destination}`} disabled={busy} onClick={() => void remove(row)}
                  className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 disabled:opacity-50 sm:min-h-5 sm:min-w-5">
                  <X size={14} aria-hidden="true" />
                </button>
              ) : (
                <button type="button" data-flight-detach="" disabled={busy} onClick={() => void remove(row)} className={`${WORD_BUTTON} shrink-0`}>Detach</button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {message !== null ? <p data-flight-message="" role="alert" className="mt-1 min-w-0 break-words text-sm text-red-500">{message}</p> : null}
      {undo !== null ? (
        <p data-flight-undo="" role="status" className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 text-sm text-gray-500">
          <span className="min-w-0 break-words">Removed {undo.label}</span>
          <span aria-hidden="true">·</span>
          <button type="button" data-flight-undo-button="" disabled={busy} onClick={() => void restore()} className="min-h-11 font-medium text-gray-700 underline underline-offset-2 hover:text-gray-900 sm:min-h-0">Undo</button>
        </p>
      ) : null}
      {adding ? (
        <form data-flight-add="" aria-label="Add a flight" className="mt-2 min-w-0 rounded-lg border border-gray-200 p-3"
          onSubmit={(e) => { e.preventDefault(); void submitAdd(); }}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); closeAdd(); } }}>
          <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-5">
            <Labelled text="Date" className="col-span-2 sm:col-span-1">
              <input type="date" data-flight-add-date="" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} className={`${FLIGHT_FIELD} w-full`} />
            </Labelled>
            <Labelled text="From">
              <input type="text" data-flight-add-origin="" value={draft.origin} maxLength={3} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="SFO"
                onChange={(e) => setDraft({ ...draft, origin: upperAsTyped(e.target.value) })} className={`${FLIGHT_FIELD} w-full uppercase`} />
            </Labelled>
            <Labelled text="To">
              <input type="text" data-flight-add-destination="" value={draft.destination} maxLength={3} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="CDG"
                onChange={(e) => setDraft({ ...draft, destination: upperAsTyped(e.target.value) })} className={`${FLIGHT_FIELD} w-full uppercase`} />
            </Labelled>
            <Labelled text="Airline (optional)">
              <input type="text" data-flight-add-carrier="" value={draft.carrier} maxLength={2} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="UA"
                onChange={(e) => setDraft({ ...draft, carrier: upperAsTyped(e.target.value) })} className={`${FLIGHT_FIELD} w-full uppercase`} />
            </Labelled>
            <Labelled text="Number (optional)">
              <input type="text" data-flight-add-number="" value={draft.flightNumber} maxLength={6} autoComplete="off" spellCheck={false} inputMode="text" placeholder="123"
                onChange={(e) => setDraft({ ...draft, flightNumber: upperAsTyped(e.target.value) })} className={`${FLIGHT_FIELD} w-full uppercase`} />
            </Labelled>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button type="submit" data-flight-add-save="" disabled={busy || blocked !== null}
              className="min-h-11 rounded-lg bg-gray-900 px-3 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50 sm:min-h-0 sm:py-1.5">Add flight</button>
            <button type="button" onClick={closeAdd} className={WORD_BUTTON}>Done</button>
          </div>
        </form>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center gap-x-4">
        {!adding ? (
          <button ref={addButton} type="button" data-flight-add-open="" disabled={blocked !== null} onClick={() => { setAdding(true); setMessage(null); }} className={WORD_BUTTON}>
            <Plus size={14} aria-hidden="true" /> Add flight
          </button>
        ) : null}
        {canAttach && !attachOpen ? (
          <button type="button" data-flight-attach-open="" disabled={blocked !== null} onClick={() => void openAttach()} className={WORD_BUTTON}>
            <Link2 size={14} aria-hidden="true" /> Attach a booked flight
          </button>
        ) : null}
      </div>
      {blocked !== null ? <p data-flight-full="" className="mt-1 text-sm text-gray-500">{blocked}</p> : null}
      {canAttach && attachOpen ? (
        <div data-flight-attach="" role="group" aria-label="Attach a booked flight" className="mt-2 min-w-0 rounded-lg border border-gray-200 p-3">
          {legs === null ? <p className="text-sm text-gray-400">Loading…</p> : legs.length === 0 ? (
            <p data-flight-attach-empty="" className="text-sm text-gray-500">No booked flight from Nights &amp; Miles is near the dates of this item.</p>
          ) : (
            <ul className="min-w-0 space-y-1 text-sm text-gray-700">
              {legs.map((leg) => (
                <li key={leg.id} data-flight-candidate={leg.id} className="flex min-w-0 flex-wrap items-center gap-x-2">
                  <span className="min-w-0 break-words">{tripPlaceDateLabel(leg.date)} · {leg.origin} → {leg.destination} · {leg.carrier} {leg.flightNumber}</span>
                  <button type="button" data-flight-attach-leg="" disabled={busy} onClick={() => void attach(leg)} className={`${WORD_BUTTON} ml-auto font-medium text-gray-700`}>Attach</button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={() => setAttachOpen(false)} className={`${WORD_BUTTON} mt-1`}>Done</button>
        </div>
      ) : null}
    </>
  );
}

function Labelled({ text, className, children }: { text: string; className?: string; children: ReactNode }) {
  return (
    <label className={`flex min-w-0 flex-col text-xs text-gray-500 ${className ?? ''}`}>
      <span className="mb-0.5">{text}</span>
      {children}
    </label>
  );
}

/** A linked row: read live from its leg, labelled so, no field control. */
function LinkedFields({ row }: { row: FlightRow }) {
  const code = flightCodeLabel(row);
  return (
    <>
      <span data-flight-date="" className="shrink-0 whitespace-nowrap text-gray-500">{row.dateLabel}</span>
      <span data-flight-route="" className="min-w-0 break-words font-medium">{row.origin} → {row.destination}</span>
      {code !== null ? <span data-flight-code="" className="shrink-0 whitespace-nowrap">{code}</span> : null}
      <span data-flight-linked="" className="shrink-0 whitespace-nowrap text-xs text-gray-400">From Nights &amp; Miles</span>
    </>
  );
}

/** A typed row: each field a button that opens its own field in place. */
function TypedFields({ row, editing, setEditing, onSave, busy }: {
  row: FlightRow;
  editing: Editing;
  setEditing: (e: Editing) => void;
  onSave: (row: FlightRow, field: FlightField, value: string | readonly [string, string]) => void;
  busy: boolean;
}) {
  const open = (field: FlightField) => editing !== null && editing.id === row.id && editing.field === field;
  const code = flightCodeLabel(row);
  return (
    <>
      {open('date') ? (
        <InlineText kind="date" initial={row.date} label={`Date of flight ${row.origin} to ${row.destination}`} onDone={(v) => (v === undefined ? setEditing(null) : onSave(row, 'date', v))} />
      ) : (
        <button type="button" data-flight-edit="date" disabled={busy} onClick={() => setEditing({ id: row.id, field: 'date' })} className={`${ROW_BUTTON} whitespace-nowrap text-gray-500`}>{row.dateLabel}</button>
      )}
      <span data-flight-route="" className="inline-flex min-w-0 items-center gap-1 font-medium">
        {open('origin') ? (
          <InlineText kind="airport" initial={row.origin} label="From airport" onDone={(v) => (v === undefined ? setEditing(null) : onSave(row, 'origin', v))} />
        ) : (
          <button type="button" data-flight-edit="origin" disabled={busy} onClick={() => setEditing({ id: row.id, field: 'origin' })} className={ROW_BUTTON}>{row.origin}</button>
        )}
        <span aria-hidden="true">→</span>
        {open('destination') ? (
          <InlineText kind="airport" initial={row.destination} label="To airport" onDone={(v) => (v === undefined ? setEditing(null) : onSave(row, 'destination', v))} />
        ) : (
          <button type="button" data-flight-edit="destination" disabled={busy} onClick={() => setEditing({ id: row.id, field: 'destination' })} className={ROW_BUTTON}>{row.destination}</button>
        )}
      </span>
      {open('flight') ? (
        <CodeFields initial={flightCodeFields(row)} onDone={(v) => (v === undefined ? setEditing(null) : onSave(row, 'flight', v))} />
      ) : (
        <button type="button" data-flight-edit="flight" disabled={busy} onClick={() => setEditing({ id: row.id, field: 'flight' })}
          aria-label={code === null ? 'Add airline and flight number' : `Airline and flight number ${code}`} className={`${ROW_BUTTON} whitespace-nowrap`}>
          {code !== null ? <span data-flight-code="">{code}</span> : <span className="text-xs text-gray-400">+ flight no.</span>}
        </button>
      )}
    </>
  );
}

/** One field in place: Enter or leaving it saves (`onDone(value)`), Escape leaves it as it was (`onDone(undefined)`). */
function InlineText({ kind, initial, label, onDone }: { kind: 'date' | 'airport'; initial: string; label: string; onDone: (v: string | undefined) => void }) {
  const [value, setValue] = useState(initial);
  const done = useRef(false);
  const finish = (v: string | undefined) => { if (done.current) return; done.current = true; onDone(v); };
  return (
    <input autoFocus aria-label={label} data-flight-field={kind} type={kind === 'date' ? 'date' : 'text'} value={value}
      maxLength={kind === 'airport' ? 3 : undefined} autoCapitalize={kind === 'airport' ? 'characters' : undefined} spellCheck={false}
      onChange={(e) => setValue(kind === 'airport' ? upperAsTyped(e.target.value) : e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); finish(value); } else if (e.key === 'Escape') { e.preventDefault(); finish(undefined); } }}
      onBlur={() => finish(value)}
      className={`${FLIGHT_FIELD} ${kind === 'airport' ? 'w-16 uppercase' : 'w-40'}`} />
  );
}

/** The airline and number in place, saved together (they are set together or not at all). */
function CodeFields({ initial, onDone }: { initial: [string, string]; onDone: (v: readonly [string, string] | undefined) => void }) {
  const [carrier, setCarrier] = useState(initial[0]);
  const [num, setNum] = useState(initial[1]);
  return (
    <span data-flight-code-edit="" className="inline-flex min-w-0 flex-wrap items-center gap-1"
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onDone(undefined); } else if (e.key === 'Enter') { e.preventDefault(); onDone([carrier, num]); } }}>
      <input autoFocus aria-label="Airline" data-flight-field="carrier" type="text" value={carrier} maxLength={2} autoCapitalize="characters" spellCheck={false}
        onChange={(e) => setCarrier(upperAsTyped(e.target.value))} className={`${FLIGHT_FIELD} w-14 uppercase`} />
      <input aria-label="Flight number" data-flight-field="number" type="text" value={num} maxLength={6} spellCheck={false}
        onChange={(e) => setNum(upperAsTyped(e.target.value))} className={`${FLIGHT_FIELD} w-20 uppercase`} />
      <button type="button" data-flight-code-save="" onClick={() => onDone([carrier, num])} className={`${WORD_BUTTON} font-medium text-gray-700`}>Save</button>
    </span>
  );
}
