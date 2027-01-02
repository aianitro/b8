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
// TR1av (R7, R8): a range shows as '14–18 Mar 2026' in the same span and orders by its START only; the inline editor saves
// the start and the end together (`placeDate` / `cityDate` with `until`), and the held item takes both at once.
//
// FIRST-TIME PLACES (TR1ae, plan/tasks/TR1ae-new-place-detection/SPEC.md R10, R13). The page hands in the household history
// (`newPlaceHistory` over both lists; `null` when either read failed). The marks are derived here from the SHOWN item, not
// the stored one: the history leaves this item's id out and the live places, members and dates stand in for it, so an inline
// edit re-marks the Places box at once, before and after the save settles. A `null` history draws no mark and no badge:
// unknown is never "everything is new".
//
// COVER PHOTO (TR1ag, plan/tasks/TR1ag-trip-cover-photo/SPEC.md, owner D1 and D3). With a photo (`coverVersion` not null,
// never "truthy": 0 is not a version and absent is a type error) the name, the dates and their chips, and the ⋯ menu sit on
// it as a banner (`CoverBackdrop`: `object-cover`, a dark bottom gradient, white text), and the note and the field messages
// follow under it, unchanged. Without one the head renders exactly as before, plus one "Add cover photo" button beside ⋯.
// ⋯ offers Replace photo and Remove photo on an item with one; Remove asks "Remove cover photo?" first and only its Remove
// sends. The photo is shrunk in the browser (`lib/travel/coverPhoto.ts`); a file that cannot be read shows one sentence
// and sends nothing.
//
// WHICH VERSION IS SHOWN. The version travels in the item like any other field, so an inline edit's PATCH reply carries it
// and the banner survives every rename (the route keeps it current, SPEC #14b). An upload or a removal answers the new
// version itself; that answer is held (`written`) until the page's props catch up after the refresh, so a PATCH reply that
// left the server before the upload cannot bring the old picture back in the meantime.
//
// REPOSITION (TR1aj, plan/tasks/TR1aj-cover-reposition/SPEC.md, owner D1). ⋯ → "Reposition photo" puts the banner in move
// mode (`CoverHero` with `moving`): a drag pans the photo, the arrows nudge it, Save sends ONE PATCH and only when the point
// changed (`sameFocus`), Cancel and Escape put the stored point back and send nothing. The drag is pointer events with the
// pointer captured on the banner, so a finger or a mouse that leaves the banner mid-drag still ends the drag there; each move
// recomputes the point from the point at pointer-down and the total delta (`dragFocus`), measured against the frame and the
// image's natural size at that pointer-down. A failed Save stays in move mode with the dragged point and one sentence; the
// stored point shown elsewhere is not replaced by the unsaved one.
//
// WHICH POINT IS SHOWN. The point is held beside the version in `written`: an upload holds 50/50 (the route resets it), a
// removal holds null, a Save holds what the route answered. It is released only when the page's props carry the same
// version AND the same point, so neither a PATCH reply from before the upload nor the props before the refresh can bring an
// old point back.
//
// TRIP TYPE (TR1aw, plan/tasks/TR1aw-trip-mode/SPEC.md R11). Under the note, every item (typed or not) shows the Trip type
// control (`TripModeFields`: None, Air, Car) and, for Air, the departure airport select. Each change is its own save, the
// field `mode`, through the same queue: None sends `{ mode: null }`, Car `{ mode: 'car' }`, Air the first offered airport
// with it (the default the select would show), an airport change `{ departureAirport }` only (`modeSave`, `airportSave`).
// The page hands in the fare-watch home airports (`homeAirports`, read for an item of any tab); `null` is a failed read, and
// then no select is drawn and a stored code is shown as text. A failed save puts the stored type back with the server's
// sentence, as every field does.

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { MoreHorizontal } from 'lucide-react';
import type { PinColor } from '@b8/contracts/places';
import type { TripCoverFocus, TripDetail } from '@b8/contracts/trips';
import { tripRequest } from '@/lib/tripsClient';
import { NO_MEMBER_NOTE, samePlaces } from '@/lib/travel/travelPage';
import { isSameVisit } from '@/lib/travel/cityRepeats';
import { removeCover, saveCoverFocus, uploadCover } from '@/lib/travel/coverPhoto';
import { DEFAULT_FOCUS, dragFocus, nudgeFocus, overflowOf, sameFocus, type AxisPx } from '@/lib/travel/coverFocus';
import {
  cityAdd, cityDate, cityListBody, cityRemove, cityUndo, memberToggle, nameSave, noteSave, offersWentChip, periodSave, placeAdd, placeDate,
  placeRemove, placeUndo, wentSave, withCityOnList, modeSave, airportSave,
} from '@/lib/travel/inlineEdit';
import type { TripMode } from '@b8/contracts/trips';
import type { TripCity, TripCityOnListResponse } from '@b8/contracts/travelCities';
import { useTripSaves } from '@/lib/travel/useTripSaves';
import { newPlacesForDraft, type NewPlaceDraft, type NewPlaceItem } from '@/lib/travel/newPlaces';
import TripItemAnswer from './TripItemAnswer';
import TripNameEdit from './TripNameEdit';
import TripNoteEdit from './TripNoteEdit';
import TripDatesEdit from './TripDatesEdit';
import TripPlacesEdit, { type PlaceEntry } from './TripPlacesEdit';
import TripMembersEdit from './TripMembersEdit';
import TripModeFields from './TripModeFields';
import TripDetectedRegions from './TripDetectedRegions';
import { detectedRegions, newStatesForStrip, stripRegions, usFirstVisit } from '@/lib/travel/detectedRegions';
import { FieldError, FieldTick } from './TripFieldStatus';
import { CoverAddButton, CoverFileInput, CoverHero, CoverMenuItems, CoverRemoveConfirm, type CoverDragHandlers } from './TripCoverControls';

export interface HeaderMember {
  id: number;
  displayName: string;
  pinColor: PinColor;
}

const CHIP = 'text-xs px-2 py-0.5 rounded-full font-medium';

export default function TripItemHeader({ trip, members, today, history = null, homeAirports = null, stopNumbers }: {
  trip: TripDetail;
  members: readonly HeaderMember[];
  today: string;
  /** TR1ae: the household's travel items as `newPlaceHistory` slims them; `null` (or absent) when they could not be read. */
  history?: readonly NewPlaceItem[] | null;
  /** TR1aw: the fare-watch home airports in stored order; `null` (or absent) when they could not be read. */
  homeAirports?: readonly string[] | null;
  /** The Route's stop number of each Places line (`routePlaceNumbers`); absent or empty draws no numbers. */
  stopNumbers?: Readonly<Record<string, number>>;
}) {
  const router = useRouter();
  const { shown, server, fields, save, clear, adopt } = useTripSaves(trip);
  const [menu, setMenu] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [written, setWritten] = useState<{ v: number | null; focus: TripCoverFocus | null } | null>(null);
  const [seenTrip, setSeenTrip] = useState(trip);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [confirmingCover, setConfirmingCover] = useState(false);
  const [moving, setMoving] = useState(false);
  const [point, setPoint] = useState<TripCoverFocus>(DEFAULT_FOCUS);
  const hero = useRef<HTMLDivElement>(null);
  const dragStart = useRef<{ pointerId: number; x: number; y: number; from: TripCoverFocus; overflow: AxisPx } | null>(null);
  // Props after a refresh that carry the version (and the point) this tab wrote are the server caught up: stop holding them.
  if (seenTrip !== trip) {
    setSeenTrip(trip);
    if (written !== null && trip.coverVersion === written.v && heldPointCaughtUp(trip.coverFocus, written.focus)) setWritten(null);
  }
  const cover = written !== null ? written.v : shown.coverVersion;
  const stored = written !== null ? written.focus : shown.coverFocus;
  const household = members.map((m) => m.id);
  const hasPlaces = shown.places.length > 0 || shown.cities.length > 0;
  // The live item as the draft of the rule (R10): its own stored copy is left out of the history by id.
  const draft: NewPlaceDraft = {
    id: shown.id, dated: shown.precision !== null, precision: shown.precision ?? 'day', start: shown.start ?? '', end: shown.end ?? '',
    memberIds: shown.memberIds, places: shown.places, cities: shown.cities,
  };
  const newPlaces = history === null ? undefined : {
    marks: newPlacesForDraft(history, draft),
    context: { history, draft, names: new Map(members.map((m) => [m.id, m.displayName])), colors: new Map(members.map((m) => [m.id, m.pinColor])) },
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

  function pickCover() {
    setCoverError(null);
    fileInput.current?.click();
  }

  async function storeCover(file: File) {
    setCoverBusy(true);
    setCoverError(null);
    try {
      const v = await uploadCover(trip.id, file);
      // The route resets the point of a new photo to the centre, so the held point is the default, not the old one.
      setWritten({ v, focus: v === null ? null : DEFAULT_FOCUS });
      router.refresh();
    } catch (e) {
      setCoverError(e instanceof Error ? e.message : 'Could not save the photo. Try again.');
    } finally {
      setCoverBusy(false);
    }
  }

  async function dropCover() {
    setCoverBusy(true);
    setCoverError(null);
    try {
      await removeCover(trip.id);
      setWritten({ v: null, focus: null });
      setConfirmingCover(false);
      router.refresh();
    } catch (e) {
      setCoverError(e instanceof Error ? e.message : 'Could not remove the photo. Try again.');
    } finally {
      setCoverBusy(false);
    }
  }

  /** The frame's overflow against the image's natural size, measured now (after a resize or a late load too). */
  function measure(): AxisPx {
    const frame = hero.current;
    const img = frame?.querySelector('img');
    if (!frame || !img) return { x: 0, y: 0 };
    const box = frame.getBoundingClientRect();
    return overflowOf({ width: box.width, height: box.height }, { width: img.naturalWidth, height: img.naturalHeight });
  }

  function startMove() {
    setMenu(false);
    setCoverError(null);
    setPoint(stored ?? DEFAULT_FOCUS);
    setMoving(true);
    // Focus the banner once it has re-rendered as focusable, so the arrows and Escape work at once. A frame callback rather
    // than an effect: the head's effects are pinned (TR1ae NP-W8), and this is an event's consequence, not a sync with props.
    requestAnimationFrame(() => hero.current?.focus());
  }

  /** Cancel and Escape: the stored point back, move mode off, nothing sent. */
  function cancelMove() {
    dragStart.current = null;
    setMoving(false);
    setCoverError(null);
  }

  /** Save: one PATCH, and none at all when the point did not move. A failure keeps move mode and the dragged point. */
  async function saveMove() {
    if (cover === null) return;
    if (stored !== null && sameFocus(point, stored)) { cancelMove(); return; }
    setCoverBusy(true);
    setCoverError(null);
    try {
      const focus = await saveCoverFocus(trip.id, point);
      setWritten({ v: cover, focus });
      setMoving(false);
      router.refresh();
    } catch (e) {
      setCoverError(e instanceof Error ? e.message : 'Could not save the position. Try again.');
    } finally {
      setCoverBusy(false);
    }
  }

  const drag: CoverDragHandlers = {
    onPointerDown: (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragStart.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, from: point, overflow: measure() };
    },
    onPointerMove: (e) => {
      const s = dragStart.current;
      if (s === null || s.pointerId !== e.pointerId) return;
      setPoint(dragFocus(s.from, { x: e.clientX - s.x, y: e.clientY - s.y }, s.overflow));
    },
    onPointerUp: (e) => { if (dragStart.current?.pointerId === e.pointerId) dragStart.current = null; },
    // The browser took the pointer (a scroll gesture, a system dialog): the drag stops where it is, nothing is restored.
    onPointerCancel: (e) => { if (dragStart.current?.pointerId === e.pointerId) dragStart.current = null; },
    onKeyDown: (e) => {
      // Escape is the banner's own: it reaches here from the banner and from Save or Cancel inside it (keys bubble).
      // While a Save is in flight Cancel is disabled, so Escape and the arrows wait too (TR1aj G3 N3).
      if (coverBusy) return;
      if (e.key === 'Escape') { cancelMove(); return; }
      const next = nudgeFocus(point, e.key, measure());
      if (next === null) return;
      e.preventDefault();
      setPoint(next);
    },
  };

  // Each handler names its field, how the body is built from the latest confirmed item, and what the head shows meanwhile.
  const saveName = (draft: string) => {
    const name = draft.trim();
    void save('name', (b) => nameSave(b, draft), nameSave(server, draft).kind === 'save' ? (t) => ({ ...t, name }) : undefined);
  };
  const saveNote = (draft: string) => {
    const note = draft.trim();
    void save('note', (b) => noteSave(b, draft), (t) => ({ ...t, note: note === '' ? null : note }));
  };
  // TR1aw: the type and the airport are one field (`mode`); the shown item takes the choice at once, the server's answer wins.
  const saveMode = (mode: TripMode | null) => {
    const out = modeSave(server, mode, homeAirports);
    const airport = out.kind === 'save' && mode === 'air' ? out.body.departureAirport ?? null : null;
    void save('mode', (b) => modeSave(b, mode, homeAirports), (t) => ({ ...t, mode, departureAirport: airport }));
  };
  const saveAirport = (code: string) => {
    void save('mode', (b) => airportSave(b, code), (t) => ({ ...t, departureAirport: code }));
  };
  // TR1am: a city's eye. One small write to the city-list route, never a whole cities list; on success the stored flag the
  // route answered goes into the held item (so a later list save cannot send a stale one), on failure nothing changes here
  // and the list puts the line back.
  const listCity = async (city: TripCity, onList: boolean): Promise<boolean> => {
    try {
      const answered = await tripRequest<TripCityOnListResponse>('PATCH', `/api/v1/trips/${shown.id}/city-list`, cityListBody(city, onList));
      adopt((t) => withCityOnList(t, answered.city));
      return true;
    } catch {
      return false;
    }
  };
  const placeField = (e: PlaceEntry) => (e.type === 'place' ? 'places' : 'cities');
  // TR1av: the shown item takes the start and the end together; an end equal to the start, or with no start, is a single
  // day (null), as the server stores it.
  const withDate = (t: TripDetail, e: PlaceEntry, day: string | null, until: string | null): TripDetail => {
    const end = day === null || until === null || until <= day ? null : until;
    return e.type === 'place'
      ? { ...t, places: t.places.map((p) => (samePlaces([p], [e.place]) ? { ...p, visitedOn: day, visitedUntil: end } : p)) }
      : { ...t, cities: t.cities.map((c) => (isSameVisit(t.cities, c, e.city) ? { ...c, visitedOn: day, visitedUntil: end } : c)) };
  };
  // TR1ay: a repeated city's line is one visit, so the shown item drops or re-dates that copy only (`isSameVisit`).
  const without = (t: TripDetail, e: PlaceEntry): TripDetail => (e.type === 'place'
    ? { ...t, places: t.places.filter((p) => !samePlaces([p], [e.place])) }
    : { ...t, cities: t.cities.filter((c) => !isSameVisit(t.cities, c, e.city)) });

  const photo = cover !== null;
  // The name and the dates line, white on the photo and in their old greys without one.
  const title = (
    <>
      <div className="flex min-w-0 items-center gap-2">
        {photo
          ? <h1 className="min-w-0 flex-1 text-2xl font-semibold text-white break-words"><TripNameEdit name={shown.name} onSave={saveName} onEdit={() => clear('name')} onPhoto /></h1>
          : <h1 className="min-w-0 flex-1 text-2xl font-semibold text-gray-900 break-words"><TripNameEdit name={shown.name} onSave={saveName} onEdit={() => clear('name')} /></h1>}
        <FieldTick state={fields.name} />
      </div>
      {photo ? null : <FieldError field="name" state={fields.name} />}
      <div className={`mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm ${photo ? 'text-white/90' : 'text-gray-500'}`}>
        <TripDatesEdit trip={shown} today={today} onApply={(d) => { void save('dates', (b) => periodSave(b, d, today)); }} onPhoto={photo} />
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
    </>
  );
  // The messages and the note: inside the head's column without a photo (as before), under the banner with one.
  const below = (
    <>
      <FieldError field="dates" state={fields.dates} />
      <FieldError field="went" state={fields.went} />
      <TripNoteEdit note={shown.note} onSave={saveNote} onEdit={() => clear('note')} />
      {/* A flex box so the idle (empty) live region takes no line: as a bare inline-flex it left a blank row under the photo. */}
      <div className="flex"><FieldTick state={fields.note} /></div>
      <FieldError field="note" state={fields.note} />
    </>
  );
  const actions = (
    <div className="relative flex flex-wrap items-center gap-3 text-sm">
      {!photo && !confirming && !confirmingCover ? <CoverAddButton busy={coverBusy} onPick={pickCover} /> : null}
      {confirming ? (
        <span data-confirm="delete-trip" className={`flex flex-wrap items-center gap-2${photo ? ' rounded-lg bg-white px-3 py-1 shadow-sm' : ''}`}>
          <span className="text-gray-600">Delete this item? Its charges stay in the ledger.</span>
          <button type="button" disabled={busy} onClick={remove} className="min-h-11 font-medium text-red-600 hover:text-red-700 disabled:opacity-50 sm:min-h-0">
            {busy ? 'Deleting…' : 'Delete item'}
          </button>
          <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="min-h-11 text-gray-500 hover:text-gray-800 disabled:opacity-50 sm:min-h-0">Keep</button>
        </span>
      ) : confirmingCover ? (
        <CoverRemoveConfirm busy={coverBusy} onRemove={() => { void dropCover(); }} onKeep={() => setConfirmingCover(false)} />
      ) : (
        <span className="relative" onKeyDown={(e) => { if (e.key === 'Escape' && menu) { e.preventDefault(); setMenu(false); moreButton.current?.focus(); } }}>
          <button ref={moreButton} type="button" aria-label="More" title="More" aria-haspopup="menu" aria-expanded={menu} data-item-more=""
            onClick={() => setMenu(!menu)}
            className={photo
              ? 'flex min-h-11 min-w-11 items-center justify-center rounded-lg text-white hover:bg-white/15 sm:min-h-8 sm:min-w-8'
              : 'flex min-h-11 min-w-11 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-50 hover:text-gray-800 sm:min-h-8 sm:min-w-8'}>
            <MoreHorizontal size={18} aria-hidden="true" />
          </button>
          {menu ? (
            <span role="menu" aria-label="Item actions" className="absolute right-0 top-full z-30 mt-1 flex min-w-36 flex-col rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
              {photo ? <CoverMenuItems onReplace={() => { setMenu(false); pickCover(); }} onReposition={startMove} onRemove={() => { setMenu(false); setCoverError(null); setConfirmingCover(true); }} /> : null}
              <button type="button" role="menuitem" autoFocus={!photo} data-item-delete="" onClick={() => { setMenu(false); setConfirming(true); }}
                className="min-h-11 px-3 text-left text-red-500 hover:bg-gray-50 hover:text-red-600 sm:min-h-0 sm:py-1.5">Delete</button>
            </span>
          ) : null}
        </span>
      )}
      <CoverFileInput inputRef={fileInput} onFile={(f) => { void storeCover(f); }} />
    </div>
  );

  return (
    <div className="mb-6 min-w-0">
      <Link href={`/travel?tab=${trip.tab}`} data-back="travel" className="inline-flex min-h-11 items-center text-sm text-gray-500 hover:text-gray-800 sm:min-h-0">‹ Travel</Link>
      {photo ? (
        <>
          <CoverHero tripId={trip.id} version={cover} focus={moving ? point : stored ?? DEFAULT_FOCUS} moving={moving}
            saving={coverBusy} heroRef={hero} drag={drag} onSave={() => { void saveMove(); }} onCancel={cancelMove}>
            <div className="min-w-0 flex-1">{title}</div>
            {actions}
          </CoverHero>
          <FieldError field="name" state={fields.name} />
          {below}
        </>
      ) : (
        <div data-item-head="" className="mt-2 flex min-w-0 flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {title}
            {below}
          </div>
          {actions}
        </div>
      )}
      {coverBusy && photo && !moving ? <p data-cover-busy="" aria-live="polite" className="mt-2 text-sm text-gray-500">Saving photo…</p> : null}
      {coverError ? <p data-cover-error="" role="alert" className="mt-2 text-sm text-red-500">{coverError}</p> : null}
      {trip.needsConfirm ? <TripItemAnswer id={trip.id} afterRemove="list" /> : null}
      <TripDetectedRegions {...stripRegions(detectedRegions(shown), usFirstVisit(history, draft).length > 0)}
        marks={newPlaces === undefined ? undefined : { states: newStatesForStrip(history, draft), itemMemberIds: shown.memberIds, names: newPlaces.context.names, colors: newPlaces.context.colors }} />
      <section data-item-where="" aria-label="Places and who went" className="mt-4 grid min-w-0 gap-3 rounded-xl border border-gray-200 p-4 sm:grid-cols-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-medium text-gray-400">Places</h2>
            <FieldTick state={fields.places ?? fields.cities} />
          </div>
          <TripPlacesEdit trip={shown} today={today} newPlaces={newPlaces} onCityList={listCity} stopNumbers={stopNumbers}
            onRemove={(e) => save(placeField(e), (b) => (e.type === 'place' ? placeRemove(b, e.place) : cityRemove(b, e.city)), (t) => without(t, e))}
            onRestore={(e) => { void save(placeField(e), (b) => (e.type === 'place' ? placeUndo(b, e.place) : cityUndo(b, e.city))); }}
            onDate={(e, day, until) => { void save(placeField(e), (b) => (e.type === 'place' ? placeDate(b, e.place, day, today, until) : cityDate(b, e.city, day, today, until)), (t) => withDate(t, e, day, until)); }}
            onAddPlace={(p) => {
              const out = placeAdd(shown, p);
              if (out.kind === 'refused') return out.message;
              void save('places', (b) => placeAdd(b, p));
              return null;
            }}
            onAddCity={(c) => {
              const out = cityAdd(shown, c, today);
              if (out.kind === 'refused') return out.message;
              void save('cities', (b) => cityAdd(b, c, today));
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
          <div data-item-mode="" className="mt-3 flex min-w-0 items-center gap-2">
            <TripModeFields name="trip-mode" mode={shown.mode} airport={shown.departureAirport} offered={homeAirports}
              onMode={saveMode} onAirport={saveAirport} />
            <FieldTick state={fields.mode} />
          </div>
          <FieldError field="mode" state={fields.mode} />
        </div>
        {hasPlaces && shown.memberIds.length === 0 ? <p data-no-member-note="" className="text-xs text-gray-500 sm:col-span-2">{NO_MEMBER_NOTE}</p> : null}
      </section>
      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
    </div>
  );
}

/** True when the props' point equals the held one (both null after a removal). */
function heldPointCaughtUp(fromProps: TripCoverFocus | null, held: TripCoverFocus | null): boolean {
  if (held === null || fromProps === null) return held === fromProps;
  return sameFocus(fromProps, held);
}
