'use client';

// Travel (TV1b, SPEC-TV1b.md Q10, Q11) — the head of /travel/<id>: the back link to the Travel list on the item's own
// tab, the name, the period ("Date unknown" for an undated item), the "Did you go?" answers of a pending item, the
// "We already went" mark, the note, the item's places by their labels and who went, and Delete behind a confirmation.
//
// NO EDIT MODE (TR1w, plan/tasks/TR1w-trip-inline-edit/SPEC.md, owner 2026-12-31). The head no longer swaps itself for the
// item form. Every value is edited where it is read and saved by itself: the name (`TripNameEdit`), the dates through a
// panel saved only by Apply (`TripDatesEdit`), the "We already went" chip, the note (`TripNoteEdit`), the places and cities
// (`TripPlacesEdit`) and who went (`TripMembersEdit`). Each save sends only the keys its field owns, built by the pure rules
// of `lib/travel/inlineEdit.ts` from the latest item the server confirmed, and `useTripSaves` keeps one save in flight per
// field, the optimistic value, the tick, and on failure the old value back with the server's sentence and a Try again.
// There is no page-level Save and nothing "unsaved" (owner decision 1). The item form's edit path still exists but is no
// longer reached from here (SPEC Q1).
//
// It replaced the old trip page's head (removed in TV1d) and keeps its rules: deleting an item removes its lines and releases its charges
// (the ledger rows stay exactly as they were, which the confirmation says), and its places and members go with it. Delete
// now sits in a "More" (⋯) menu beside the title; choosing it shows the same confirmation, and only "Delete item" sends.
//
// An item with places and nobody who went is on no map; the head says so in one sentence (`NO_MEMBER_NOTE`).
//
// PLACE DATES (TR1u, SPEC.md R7). A place or city with a visit date shows it beside its label as '14 Mar 2026' (the
// contract's `tripPlaceDateLabel`, the one copy of that format), and the list runs dated lines first by date, then the
// rest in the old order (`itemPlaceLines`). A line with no date gets no date span and no placeholder text.
//
// FIRST-TIME PLACES (TR1ae, plan/tasks/TR1ae-new-place-detection/SPEC.md R10, R13). The page hands in the household history
// (`newPlaceHistory` over both lists; `null` when either read failed). The marks are derived here from the SHOWN item, not
// the stored one: the history leaves this item's id out and the live places, members and dates stand in for it, so an inline
// edit re-marks the Places box at once, before and after the save settles. A `null` history draws no mark and no badge:
// unknown is never "everything is new".

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { MoreHorizontal } from 'lucide-react';
import type { PinColor } from '@b8/contracts/places';
import type { TripDetail } from '@b8/contracts/trips';
import { tripRequest } from '@/lib/tripsClient';
import { NO_MEMBER_NOTE, sameCities, samePlaces } from '@/lib/travel/travelPage';
import {
  cityAdd, cityDate, cityRemove, cityUndo, memberToggle, nameSave, noteSave, offersWentChip, periodSave, placeAdd, placeDate,
  placeRemove, placeUndo, wentSave,
} from '@/lib/travel/inlineEdit';
import { useTripSaves } from '@/lib/travel/useTripSaves';
import { newPlacesForDraft, type NewPlaceDraft, type NewPlaceItem } from '@/lib/travel/newPlaces';
import TripItemAnswer from './TripItemAnswer';
import TripNameEdit from './TripNameEdit';
import TripNoteEdit from './TripNoteEdit';
import TripDatesEdit from './TripDatesEdit';
import TripPlacesEdit, { type PlaceEntry } from './TripPlacesEdit';
import TripMembersEdit from './TripMembersEdit';
import { FieldError, FieldTick } from './TripFieldStatus';

export interface HeaderMember {
  id: number;
  displayName: string;
  pinColor: PinColor;
}

const CHIP = 'text-xs px-2 py-0.5 rounded-full font-medium';

export default function TripItemHeader({ trip, members, today, history = null }: {
  trip: TripDetail;
  members: readonly HeaderMember[];
  today: string;
  /** TR1ae: the household's travel items as `newPlaceHistory` slims them; `null` (or absent) when they could not be read. */
  history?: readonly NewPlaceItem[] | null;
}) {
  const router = useRouter();
  const { shown, server, fields, save, clear } = useTripSaves(trip);
  const [menu, setMenu] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const household = members.map((m) => m.id);
  const hasPlaces = shown.places.length > 0 || shown.cities.length > 0;
  // The live item as the draft of the rule (R10): its own stored copy is left out of the history by id.
  const draft: NewPlaceDraft = {
    id: shown.id, dated: shown.precision !== null, precision: shown.precision ?? 'day', start: shown.start ?? '', end: shown.end ?? '',
    memberIds: shown.memberIds, places: shown.places, cities: shown.cities,
  };
  const newPlaces = history === null ? undefined : {
    marks: newPlacesForDraft(history, draft),
    context: { history, draft, names: new Map(members.map((m) => [m.id, m.displayName])) },
  };

  useEffect(() => {
    if (!menu) return;
    const outside = (e: PointerEvent) => { if (!moreButton.current?.parentElement?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [menu]);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await tripRequest('DELETE', `/api/v1/trips/${trip.id}`);
      router.push(`/travel?tab=${trip.tab}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
      setBusy(false);
    }
  }

  // Each handler names its field, how the body is built from the latest confirmed item, and what the head shows meanwhile.
  const saveName = (draft: string) => {
    const name = draft.trim();
    void save('name', (b) => nameSave(b, draft), nameSave(server, draft).kind === 'save' ? (t) => ({ ...t, name }) : undefined);
  };
  const saveNote = (draft: string) => {
    const note = draft.trim();
    void save('note', (b) => noteSave(b, draft), (t) => ({ ...t, note: note === '' ? null : note }));
  };
  const placeField = (e: PlaceEntry) => (e.type === 'place' ? 'places' : 'cities');
  const withDate = (t: TripDetail, e: PlaceEntry, day: string | null): TripDetail => (e.type === 'place'
    ? { ...t, places: t.places.map((p) => (samePlaces([p], [e.place]) ? { ...p, visitedOn: day } : p)) }
    : { ...t, cities: t.cities.map((c) => (sameCities([c], [e.city]) ? { ...c, visitedOn: day } : c)) });
  const without = (t: TripDetail, e: PlaceEntry): TripDetail => (e.type === 'place'
    ? { ...t, places: t.places.filter((p) => !samePlaces([p], [e.place])) }
    : { ...t, cities: t.cities.filter((c) => !sameCities([c], [e.city])) });

  return (
    <div className="mb-6 min-w-0">
      <Link href={`/travel?tab=${trip.tab}`} data-back="travel" className="inline-flex min-h-11 items-center text-sm text-gray-500 hover:text-gray-800 sm:min-h-0">‹ Travel</Link>
      <div data-item-head="" className="mt-2 flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="min-w-0 flex-1 text-2xl font-semibold text-gray-900 break-words"><TripNameEdit name={shown.name} onSave={saveName} onEdit={() => clear('name')} /></h1>
            <FieldTick state={fields.name} />
          </div>
          <FieldError field="name" state={fields.name} />
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-500">
            <TripDatesEdit trip={shown} today={today} onApply={(d) => { void save('dates', (b) => periodSave(b, d, today)); }} />
            {shown.spansTwoYears && shown.start !== null && <span className={`${CHIP} bg-gray-100 text-gray-600`}>spans two years · counts in {shown.start.slice(0, 4)}</span>}
            {offersWentChip(shown, today) ? (
              <button type="button" aria-pressed={shown.went} data-went={shown.went ? '' : undefined} data-went-chip=""
                onClick={() => { void save('went', (b) => wentSave(b), (t) => ({ ...t, went: !t.went })); }}
                className={`${CHIP} min-h-11 border transition-colors sm:min-h-0 ${shown.went ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'}`}>
                We already went
              </button>
            ) : null}
            <FieldTick state={fields.dates ?? fields.went} />
          </div>
          <FieldError field="dates" state={fields.dates} />
          <FieldError field="went" state={fields.went} />
          <TripNoteEdit note={shown.note} onSave={saveNote} onEdit={() => clear('note')} />
          <FieldTick state={fields.note} />
          <FieldError field="note" state={fields.note} />
        </div>
        <div className="relative flex flex-wrap items-center gap-3 text-sm">
          {confirming ? (
            <span data-confirm="delete-trip" className="flex flex-wrap items-center gap-2">
              <span className="text-gray-600">Delete this item? Its charges stay in the ledger.</span>
              <button type="button" disabled={busy} onClick={remove} className="min-h-11 font-medium text-red-600 hover:text-red-700 disabled:opacity-50 sm:min-h-0">
                {busy ? 'Deleting…' : 'Delete item'}
              </button>
              <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="min-h-11 text-gray-500 hover:text-gray-800 disabled:opacity-50 sm:min-h-0">Keep</button>
            </span>
          ) : (
            <span className="relative" onKeyDown={(e) => { if (e.key === 'Escape' && menu) { e.preventDefault(); setMenu(false); moreButton.current?.focus(); } }}>
              <button ref={moreButton} type="button" aria-label="More" title="More" aria-haspopup="menu" aria-expanded={menu} data-item-more=""
                onClick={() => setMenu(!menu)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-50 hover:text-gray-800 sm:min-h-8 sm:min-w-8">
                <MoreHorizontal size={18} aria-hidden="true" />
              </button>
              {menu ? (
                <span role="menu" aria-label="Item actions" className="absolute right-0 top-full z-30 mt-1 flex min-w-36 flex-col rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
                  <button type="button" role="menuitem" autoFocus data-item-delete="" onClick={() => { setMenu(false); setConfirming(true); }}
                    className="min-h-11 px-3 text-left text-red-500 hover:bg-gray-50 hover:text-red-600 sm:min-h-0 sm:py-1.5">Delete</button>
                </span>
              ) : null}
            </span>
          )}
        </div>
      </div>
      {trip.needsConfirm ? <TripItemAnswer id={trip.id} afterRemove="list" /> : null}
      <section data-item-where="" aria-label="Places and who went" className="mt-4 grid min-w-0 gap-3 rounded-xl border border-gray-200 p-4 sm:grid-cols-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-medium text-gray-400">Places</h2>
            <FieldTick state={fields.places ?? fields.cities} />
          </div>
          <TripPlacesEdit trip={shown} today={today} newPlaces={newPlaces}
            onRemove={(e) => save(placeField(e), (b) => (e.type === 'place' ? placeRemove(b, e.place) : cityRemove(b, e.city)), (t) => without(t, e))}
            onRestore={(e) => { void save(placeField(e), (b) => (e.type === 'place' ? placeUndo(b, e.place) : cityUndo(b, e.city))); }}
            onDate={(e, day) => { void save(placeField(e), (b) => (e.type === 'place' ? placeDate(b, e.place, day, today) : cityDate(b, e.city, day, today)), (t) => withDate(t, e, day)); }}
            onAddPlace={(p) => {
              const out = placeAdd(shown, p);
              if (out.kind === 'refused') return out.message;
              void save('places', (b) => placeAdd(b, p));
              return null;
            }}
            onAddCity={(c) => {
              const out = cityAdd(shown, c);
              if (out.kind === 'refused') return out.message;
              void save('cities', (b) => cityAdd(b, c));
              return null;
            }} />
          <FieldError field="places" state={fields.places} />
          <FieldError field="cities" state={fields.cities} />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-medium text-gray-400">Who went</h2>
            <FieldTick state={fields.members} />
          </div>
          <TripMembersEdit members={members} memberIds={shown.memberIds}
            onToggle={(id) => { void save('members', (b) => memberToggle(b, id, household), (t) => ({ ...t, memberIds: t.memberIds.includes(id) ? t.memberIds.filter((m) => m !== id) : [...t.memberIds, id] })); }} />
          <FieldError field="members" state={fields.members} />
        </div>
        {hasPlaces && shown.memberIds.length === 0 ? <p data-no-member-note="" className="text-xs text-gray-500 sm:col-span-2">{NO_MEMBER_NOTE}</p> : null}
      </section>
      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
    </div>
  );
}
