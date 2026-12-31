'use client';

// Travel (TR1w, plan/tasks/TR1w-trip-inline-edit/SPEC.md, ITEM.md R6, R12) — the "what to add" part of a travel item's
// places: the two-way switch "Country, state or park | City", PL2a's place picker with its Add place button, or PL4's city
// picker, and the one sentence a refused pick gets. Shared by the item form (Add on /travel) and the "+ Add place" of the
// item page (`TripPlacesEdit`), so the pickers and their rules exist once.
//
// THE MARKUP WAS MOVED, NOT REWRITTEN. These elements were cut out of `TripItemForm` as they were (acceptance #3 pins the
// Add form's markup by SHA-256 measured before the move), and the picker state that only they used came with them.
//
// THE CALLER DECIDES. A pick is handed over through `onAddPlace` / `onAddCity`, which answer `null` when they took it, or
// the sentence to show (a place or city already on the item). A typed place whose name is only whitespace is refused here,
// before the caller is asked, as the form always did.

import { useState } from 'react';
import type { PlaceKind } from '@b8/contracts/places';
import type { TripItemPlaceKey } from '@b8/contracts/trips';
import type { FormCity } from '@/lib/travel/travelPage';
import PlacePlanPlace, { type PlanPlaceMode } from './PlacePlanPlace';
import CityPlacePicker from './CityPlacePicker';

const TOGGLE = 'min-h-11 px-3 py-1.5 text-sm rounded-lg transition-colors disabled:opacity-50 sm:min-h-0';
/** What the Places part adds: a catalog or typed place (PL2a's picker), or a city (PL4). */
type AddWhat = 'place' | 'city';
const ADD_WHAT_LABEL: Record<AddWhat, string> = { place: 'Country, state or park', city: 'City' };
/** Any Unicode whitespace, so a typed place of only invisible spaces counts as blank. */
const WHITE_SPACE = new RegExp('\\p{White_Space}', 'gu');

export default function TripPlaceAdder({ busy, onAddPlace, onAddCity }: {
  busy: boolean;
  /** `null` when the place was taken, else the sentence to show. */
  onAddPlace: (place: TripItemPlaceKey) => string | null;
  /** `null` when the city was taken, else the sentence to show (the picker then keeps the pick). */
  onAddCity: (city: FormCity) => string | null;
}) {
  const [mode, setMode] = useState<PlanPlaceMode>('catalog');
  const [kind, setKind] = useState<PlaceKind>('country');
  const [code, setCode] = useState('');
  const [typedName, setTypedName] = useState('');
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [what, setWhat] = useState<AddWhat>('place');

  function switchMode(next: PlanPlaceMode) {
    setMode(next);
    setCode('');
    // A park or (PL5) a territory is never the parent of a typed place.
    if (next === 'typed' && (kind === 'park' || kind === 'territory')) setKind('country');
  }

  function addPlace() {
    setPlaceError(null);
    if (code === '') return;
    if (mode === 'typed' && typedName.replace(WHITE_SPACE, '') === '') {
      setPlaceError('Type the place name first.');
      return;
    }
    const place: TripItemPlaceKey = mode === 'typed' ? { kind, code, name: typedName.trim() } : { kind, code };
    const refused = onAddPlace(place);
    if (refused !== null) {
      setPlaceError(refused);
      return;
    }
    setCode('');
    setTypedName('');
  }

  function addCity(city: FormCity): boolean {
    setPlaceError(null);
    const refused = onAddCity(city);
    if (refused !== null) {
      setPlaceError(refused);
      return false;
    }
    return true;
  }

  return (
    <>
      <div role="group" aria-label="What to add" className="mt-2 flex flex-wrap gap-2">
        {(['place', 'city'] as const).map((w) => (
          <button key={w} type="button" data-place-what={w} aria-pressed={what === w} disabled={busy}
            onClick={() => { setWhat(w); setPlaceError(null); }}
            className={`${TOGGLE} ${what === w ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            {ADD_WHAT_LABEL[w]}
          </button>
        ))}
      </div>
      {what === 'place' ? (
        <>
          <div className="mt-2 grid min-w-0 gap-3 sm:grid-cols-2">
            <PlacePlanPlace mode={mode} kind={kind} code={code} name={typedName} busy={busy}
              onMode={switchMode} onKind={setKind} onCode={setCode} onName={setTypedName} />
          </div>
          <button type="button" data-item-add-place="" disabled={busy || code === ''} onClick={addPlace}
            className="mt-2 min-h-11 rounded-lg border border-gray-200 px-3 text-sm text-gray-600 hover:border-gray-300 hover:text-gray-800 disabled:opacity-50 sm:min-h-0 sm:py-1.5">
            Add place
          </button>
        </>
      ) : (
        <div className="mt-2 grid min-w-0 gap-3 sm:grid-cols-2">
          <CityPlacePicker busy={busy} onAdd={addCity} />
        </div>
      )}
      {placeError ? <p className="mt-1 text-sm text-red-500">{placeError}</p> : null}
    </>
  );
}
