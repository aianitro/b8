'use client';

// Travel (TR1aw, plan/tasks/TR1aw-trip-mode/SPEC.md R11, R12, DQ4, owner decisions D2 and D4) — the Trip type control and the
// departure airport select, drawn the same way by the item page's head (saved per field) and the Add form (sent with the
// create). Presentational: the caller owns the value and decides what a change sends (`modeSave`, `airportSave`,
// `createItemBody`), so this file builds no body and makes no request.
//
// THE TYPE. A radio group named "Trip type" (`data-trip-mode`) with None, Air and Car (`data-trip-mode-option`), drawn as the
// compact rounded icon switch of the map's World | US control (owner 2027-01-01): a slashed circle, a plane, a car; the word
// is an sr-only span and the label's title. The radios are real inputs (visually hidden, the label is the target), so arrow
// keys and a screen reader work as for any radio group.
//
// THE AIRPORT, only while the type is Air. Its options are the household's fare-watch home airports in their stored order,
// plus the item's stored code when it is not among them (`airportOptions`, DQ4). With neither, no select is drawn and one line
// says where to add them; the type can still be saved. `offered` null means the home airports could not be read: no select,
// and the stored code, if any, is shown as text so it is not lost from view.
//
// Every field is `text-base sm:text-sm` (16 px on a phone, so iOS does not zoom) and `min-h-11` on a phone.

import type { ReactNode } from 'react';
import { Ban, Car, Plane } from 'lucide-react';
import type { TripMode } from '@b8/contracts/trips';
import { airportOptions } from '@/lib/travel/travelPage';

const ICON = 'h-4 w-4';
const OPTIONS: { value: 'none' | TripMode; label: string; icon: ReactNode }[] = [
  { value: 'none', label: 'None', icon: <Ban className={ICON} strokeWidth={1.75} aria-hidden /> },
  { value: 'air', label: 'Air', icon: <Plane className={ICON} strokeWidth={1.75} aria-hidden /> },
  { value: 'car', label: 'Car', icon: <Car className={ICON} strokeWidth={1.75} aria-hidden /> },
];

/** The line shown for an Air item when there is no airport to offer. */
export const NO_HOME_AIRPORTS_TEXT = 'Add home airports in fare watch to pick one.';

export default function TripModeFields({ name, mode, airport, offered, disabled = false, onMode, onAirport }: {
  /** The radio group's `name`, unique on the page (the head and the Add form can both be drawn). */
  name: string;
  mode: TripMode | null;
  airport: string | null;
  /** The home airports in stored order, or null when they could not be read. */
  offered: readonly string[] | null;
  disabled?: boolean;
  onMode: (mode: TripMode | null) => void;
  onAirport: (code: string) => void;
}) {
  const options = offered === null ? null : airportOptions(offered, airport);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <div role="radiogroup" aria-label="Trip type" data-trip-mode="" className="inline-grid shrink-0 grid-cols-3 gap-0.5 rounded-full bg-gray-100 p-0.5">
        {OPTIONS.map((o) => {
          const checked = (mode ?? 'none') === o.value;
          return (
            <label key={o.value} data-trip-mode-option={o.value} title={o.label}
              className={`flex min-h-11 w-11 cursor-pointer items-center justify-center rounded-full text-base transition-colors sm:min-h-7 sm:w-9 sm:text-sm focus-within:ring-2 focus-within:ring-gray-400 ${checked ? `bg-white shadow-sm ring-1 ring-black/5 ${o.value === 'none' ? 'text-gray-500' : 'text-gray-900'}` : 'text-gray-400 hover:text-gray-900'}${disabled ? ' opacity-50' : ''}`}>
              <input type="radio" name={name} value={o.value} checked={checked} disabled={disabled} className="sr-only text-base sm:text-sm"
                onChange={() => onMode(o.value === 'none' ? null : o.value)} />
              {o.icon}
              <span className="sr-only">{o.label}</span>
            </label>
          );
        })}
      </div>
      {mode !== 'air' ? null : options === null ? (
        airport !== null ? <span data-trip-airport-text="" className="text-sm text-gray-600">From {airport}</span> : null
      ) : options.length === 0 ? (
        <span data-trip-airport-none="" className="min-w-0 text-sm text-gray-500">{NO_HOME_AIRPORTS_TEXT}</span>
      ) : (
        <select data-trip-airport="" aria-label="Departure airport" value={airport ?? ''} disabled={disabled}
          onChange={(e) => { if (e.target.value !== '') onAirport(e.target.value); }}
          className="min-h-11 rounded-lg border border-gray-200 bg-white px-2 text-base text-gray-900 disabled:opacity-50 sm:min-h-8 sm:text-sm">
          {airport === null ? <option value="">Departure airport</option> : null}
          {options.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      )}
    </div>
  );
}
