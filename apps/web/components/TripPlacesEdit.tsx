'use client';

// Travel (TR1w, plan/tasks/TR1w-trip-inline-edit/SPEC.md, ITEM.md R6, Q3, Q4) — the item's places and cities, edited in the
// list that shows them. The list itself is the one TR1u drew (`itemPlaceLines`: dated lines first by date, a flag or a fir
// tree in the icon column, the date as '14 Mar 2026'), and each line gains two icon-only controls:
// - its date: a tap on the date opens a date field bounded by the STORED period (`storedDateBounds`); a line with no date
//   has an "add visit date" icon instead (its own `data-place-date-add`, never `data-item-place-date`, and no visible
//   placeholder text, Q4). Enter or leaving the field saves; an emptied field clears the date (`visitedOn: null`); Esc
//   leaves it as it was;
// - a remove ×, after which "Removed <label> · Undo" stays for about five seconds and Undo puts the place back with its date.
// Both are always visible below `sm` (no hover on a phone) and appear on hover or keyboard focus from `sm` up.
//
// THE MARKUP OF A LINE IS TR1u's. The icon span, the label span and the date span are byte for byte what they were (the
// date span is wrapped by its button, not altered), and the new controls carry no text and no "×" character (an svg with
// the button's `aria-label`), so the text of every line reads exactly as before (placeDateUi TR1U-U2, TR1U-U3).
//
// EVERY CHANGE IS A WHOLE-LIST SAVE, BUILT BY THE HEAD from the latest item the server confirmed (`inlineEdit.ts`). This
// component only says what was asked for; "+ Add place" opens the shared pickers (`TripPlaceAdder`) under the list.
//
// FIRST-TIME MARKS (TR1ae, plan/tasks/TR1ae-new-place-detection/SPEC.md R7, R10). The head hands in the marks of the live
// item (`newPlacesForDraft` over the household history, this item left out and replaced by what is shown), so a removed or
// added place, a member toggled or dates applied re-mark the list at once. Each mark sits once (`markLines`): on the catalog
// line of its place, else on the first typed-place or city line holding it, which then names the category ("New state") so
// it is not read as "this town is new". It follows the label in the line's flow and wraps with it. The same history reaches
// the adder for its badges. With no marks prop (a failed history read) the list renders exactly as before.

import { useEffect, useRef, useState } from 'react';
import { CalendarPlus, Plus, X } from 'lucide-react';
import { travelPlaceLabel } from '@b8/contracts/travel';
import type { TripCity } from '@b8/contracts/travelCities';
import { tripPlaceDateLabel, type TripDetail, type TripItemPlace, type TripItemPlaceKey } from '@b8/contracts/trips';
import { placeFlag } from '@/lib/places/flag';
import { PIN_TREE_PATH } from '@/lib/places/pinGlyph';
import { CITY_UNRESOLVED_TEXT, cityFlag, itemPlaceLines, shortTownLabel, type FormCity } from '@/lib/travel/travelPage';
import { storedDateBounds } from '@/lib/travel/inlineEdit';
import type { SaveResult } from '@/lib/travel/useTripSaves';
import { markLines, newMarkText, type NewPlaceMark } from '@/lib/travel/newPlaces';
import TripPlaceAdder, { NewPlaceTag, type NewPlaceContext } from './TripPlaceAdder';

/** How long "Removed … · Undo" stays (SPEC Q3). */
const UNDO_MS = 5000;
/** An icon control of a line: 44 px on a phone, always visible there; from `sm` up shown on hover or keyboard focus. */
const LINE_CONTROL = 'flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-5 sm:min-w-5 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 sm:focus-visible:opacity-100';

/** A place or a city of the list, as one thing the controls act on. */
export type PlaceEntry = { type: 'place'; place: TripItemPlace } | { type: 'city'; city: TripCity };

export default function TripPlacesEdit({ trip, today, onRemove, onRestore, onDate, onAddPlace, onAddCity, newPlaces }: {
  trip: TripDetail;
  today: string;
  onRemove: (entry: PlaceEntry) => Promise<SaveResult>;
  onRestore: (entry: PlaceEntry) => void;
  onDate: (entry: PlaceEntry, day: string | null) => void;
  onAddPlace: (place: TripItemPlaceKey) => string | null;
  onAddCity: (city: FormCity) => string | null;
  /** TR1ae: the item's first-time marks and the context for the adder's badges; absent when the history could not be read. */
  newPlaces?: { marks: readonly NewPlaceMark[]; context: NewPlaceContext };
}) {
  const [undo, setUndo] = useState<{ entry: PlaceEntry; label: string } | null>(null);
  const [dating, setDating] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const bounds = storedDateBounds(trip, today);

  useEffect(() => {
    if (undo === null) return;
    const t = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [undo]);

  async function remove(entry: PlaceEntry, label: string) {
    // One live Undo per list (Q3): a newer removal replaces the older one.
    if (await onRemove(entry) === 'saved') setUndo({ entry, label });
  }

  function closeAdder() {
    setAdding(false);
    addButton.current?.focus();
  }

  const empty = trip.places.length === 0 && trip.cities.length === 0;
  const lines = itemPlaceLines(trip);
  const placed = newPlaces === undefined ? null : markLines(lines, newPlaces.marks);
  const markAt = (i: number) => {
    const at = placed?.[i] ?? null;
    if (at === null || newPlaces === undefined) return null;
    return <NewPlaceTag identity={`${at.mark.kind}:${at.mark.code}`} text={newMarkText(at.mark, trip.memberIds, newPlaces.context.names, { category: at.category })} memberIds={at.mark.memberIds} colors={newPlaces.context.colors} />;
  };
  return (
    <>
      {empty ? <p className="mt-1 text-sm text-gray-400">No places yet.</p> : (
        <ul data-item-places="" className="mt-1 min-w-0 space-y-1 text-sm text-gray-700">
          {lines.map((line, i) => {
            const entry: PlaceEntry = line;
            const key = line.type === 'place' ? `${line.place.kind}-${line.place.code}-${line.place.name ?? ''}` : `city-${line.city.parentKind}-${line.city.code}-${line.city.name}`;
            const label = line.type === 'place'
              ? (line.place.kind === 'state' && 'name' in line.place && line.place.name !== undefined
                ? shortTownLabel({ name: line.place.name, parentKind: 'state', code: line.place.code })
                : travelPlaceLabel(line.place) ?? line.place.code)
              : shortTownLabel(line.city);
            const day = line.type === 'place' ? line.place.visitedOn : line.city.visitedOn;
            // Phone: the date and the controls form a right-hand column so they line up across lines; from sm they follow
            // the label as the read-only list always did.
            const controls = (
              <span data-place-controls="" className="ml-auto flex shrink-0 items-center gap-1 sm:ml-0">
                {dating === key ? (
                  <DateField day={day ?? null} label={label} bounds={bounds}
                    onDone={(next) => { setDating(null); if (next !== undefined) onDate(entry, next); }} />
                ) : typeof day === 'string' && day !== '' ? (
                  <button type="button" aria-label={`Visit date, ${label}`} data-place-date-edit="" onClick={() => setDating(key)}
                    className="min-h-11 shrink-0 rounded-md hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-0">
                    <PlaceDate day={day} />
                  </button>
                ) : (
                  <button type="button" aria-label={`Add visit date, ${label}`} data-place-date-add="" onClick={() => setDating(key)} className={LINE_CONTROL}>
                    <CalendarPlus size={14} aria-hidden="true" />
                  </button>
                )}
                <button type="button" aria-label={`Remove ${label}`} data-place-remove="" onClick={() => void remove(entry, label)} className={LINE_CONTROL}>
                  <X size={14} aria-hidden="true" />
                </button>
              </span>
            );
            if (line.type === 'place') {
              const p = line.place;
              return (
                <li key={key} data-item-place={p.kind} className="group flex min-w-0 items-center gap-2 sm:items-start">
                  <PlaceIcon flag={placeFlag(p)} park={p.kind === 'park'} />
                  <span className="min-w-0 break-words">{label}</span>
                  {markAt(i)}
                  {controls}
                </li>
              );
            }
            const c = line.city;
            return (
              <li key={key} data-item-city={c.source} className="group flex min-w-0 items-center gap-2 sm:items-start">
                <PlaceIcon flag={cityFlag(c)} park={false} />
                <span className="min-w-0 break-words">
                  {label}
                  {c.source === 'unresolved' ? <span data-city-unresolved="" className="ml-1 text-xs text-gray-400">({CITY_UNRESOLVED_TEXT})</span> : null}
                </span>
                {markAt(i)}
                {controls}
              </li>
            );
          })}
        </ul>
      )}
      {undo ? (
        <p data-place-undo="" role="status" className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 text-sm text-gray-500">
          <span className="min-w-0 break-words">Removed {undo.label}</span>
          <span aria-hidden="true">·</span>
          <button type="button" data-place-undo-button="" onClick={() => { onRestore(undo.entry); setUndo(null); }}
            className="min-h-11 font-medium text-gray-700 underline underline-offset-2 hover:text-gray-900 sm:min-h-0">Undo</button>
        </p>
      ) : null}
      {adding ? (
        <div data-place-adder="" role="group" aria-label="Add a place"
          onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); closeAdder(); } }}
          className="mt-2 min-w-0 rounded-lg border border-gray-200 p-3">
          <TripPlaceAdder busy={false} onAddPlace={onAddPlace} onAddCity={onAddCity} newPlaces={newPlaces?.context} />
          <button type="button" onClick={closeAdder} className="mt-2 min-h-11 text-sm text-gray-500 hover:text-gray-800 sm:min-h-0">Done</button>
        </div>
      ) : (
        <button ref={addButton} type="button" data-item-add-place-open="" aria-expanded={false} onClick={() => setAdding(true)}
          className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm text-gray-500 hover:text-gray-800 sm:min-h-0">
          <Plus size={14} aria-hidden="true" /> Add place
        </button>
      )}
    </>
  );
}

/**
 * The date field of one line, bounded by the stored period. `onDone(day)` with the new day or `null` (emptied), or
 * `onDone(undefined)` for Esc (nothing changes). Enter and leaving the field both end it, once.
 */
function DateField({ day, label, bounds, onDone }: {
  day: string | null; label: string; bounds: { min?: string; max?: string }; onDone: (day: string | null | undefined) => void;
}) {
  const [value, setValue] = useState(day ?? '');
  const done = useRef(false);
  const finish = (next: string | null | undefined) => {
    if (done.current) return;
    done.current = true;
    onDone(next);
  };
  const commit = () => finish(value === '' ? null : value === (day ?? '') ? undefined : value);
  return (
    <input type="date" autoFocus value={value} min={bounds.min} max={bounds.max} aria-label={`Visit date, ${label}`} data-place-date-field=""
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); commit(); }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(undefined); }
      }}
      onBlur={commit}
      className="min-h-11 min-w-0 shrink-0 rounded-md border border-gray-200 bg-white px-2 text-base sm:text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-900/10 sm:min-h-0 sm:py-0.5" />
  );
}

/** The icon column of a places line: the flag, a green fir tree for a national park, or an empty slot so labels align. */
function PlaceIcon({ flag, park }: { flag: string | null; park: boolean }) {
  return (
    <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center">
      {park
        ? <svg data-park-tree="" width={11} height={15} viewBox="0 0 24 33" className="text-emerald-600"><path d={PIN_TREE_PATH} fill="currentColor" /></svg>
        : flag}
    </span>
  );
}

/**
 * TR1u: a line's visit date, '14 Mar 2026', after its label; nothing at all when the line has none (no dash, no "Date
 * unknown"). It never shrinks or wraps, so on a phone a long label wraps beside it instead of running under it.
 */
function PlaceDate({ day }: { day: string | null | undefined }) {
  if (typeof day !== 'string' || day === '') return null;
  return <span data-item-place-date="" className="shrink-0 whitespace-nowrap text-xs leading-5 text-gray-500">{tripPlaceDateLabel(day)}</span>;
}
