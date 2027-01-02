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
//
// VISIT RANGES (TR1av, plan/tasks/TR1av-place-visit-range/SPEC.md R7, R8). A line whose visit has an end shows it as one
// compact range ('14–18 Mar 2026', the contract's `tripPlaceRangeLabel`) in the same date span; a single day reads exactly
// as before. The open date editor keeps its one date field and, once that field holds a day, a small "+ to" control that
// reveals an end field (`min` the start, `max` the stored period's last day or today); a line that already has an end opens
// with the end field shown. The editor is one group: moving focus between its start, "+ to" and end does not save; Enter, or
// focus leaving the group, saves once; Esc saves nothing. An emptied end is a single day again; an emptied start clears both.
// The pure rules are `inlineEdit.ts`'s (`rangeDraftOf`, `rangeCommit`, `blurLeavesEditor`, `onceOnly`).
//
// ON THE LIST (TR1am, plan/tasks/TR1am-city-list-toggle/SPEC.md R6, R7). Each city line, and only a city line, has one more
// control first in its controls: an eye. It says whether the /travel list names that city: an eye with "Hide from list" while
// it does, an eye-off with "Show on list" (and the label muted, the line marked `data-city-hidden`) while it does not. The
// state is in the name, so there is no `aria-pressed`. Unlike the date and the remove controls it is NEVER hidden until
// hover: a hidden city must read as hidden at every width. It is not a list save: one tap calls `onCityList`, which the head
// sends to the small `PATCH /api/v1/trips/[id]/city-list` route. The line flips at once; the button is disabled until the
// answer so two taps cannot race; a failure puts the line back and says so in one sentence (`CITY_LIST_FAILED`), which the
// next success clears. The whole-list saves of the other controls are not touched by it. The rest of the line's markup is
// byte for byte what it was (cityListUi TRAM-U7).
//
// REPEATED VISITS (TR1ay, plan/tasks/TR1ay-repeat-city-visits/SPEC.md R7, R9). A city held more than once is one line per
// visit, each with its own date, date editor, remove and Route number (`placeLineNumber`); × and Undo act on that visit only
// (the head matches it by `isSameVisit`). The eye is the CITY's: every copy shows it, and a tap flips them all (the pending
// flag is held by identity). Picking a city that is already on the item in "+ Add place" does not save at once: a small panel
// under the search asks for that visit's date ("+ to" for a range), and its Add stays disabled, with one sentence in a
// `role="alert"` (`data-city-repeat-error`), while the start is blank or the visit shares a day with another copy (the
// contract's `cityRepeatProblem` and sentences, which never name the place or a date). A list whose cities are each held
// once renders exactly as before: the line keys of a single copy are unchanged, and the panel is not drawn.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { CalendarPlus, Eye, EyeOff, Plus, X } from 'lucide-react';
import { travelPlaceLabel } from '@b8/contracts/travel';
import { cityIdentity, cityRepeatMessage, cityRepeatProblem, type TripCity } from '@b8/contracts/travelCities';
import { tripPlaceRangeLabel, type TripDetail, type TripItemPlace, type TripItemPlaceKey } from '@b8/contracts/trips';
import { placeFlag } from '@/lib/places/flag';
import { PIN_TREE_PATH } from '@/lib/places/pinGlyph';
import { CITY_UNRESOLVED_TEXT, cityFlag, itemPlaceLines, shortTownLabel, type FormCity } from '@/lib/travel/travelPage';
import {
  keepFocus, offersRangeEnd, onEditorBlur, onceOnly, rangeCommit, rangeDraftOf, rangeToKey, storedDateBounds, withDraftStart,
  type RangeDraft,
} from '@/lib/travel/inlineEdit';
import type { SaveResult } from '@/lib/travel/useTripSaves';
import { placeLineNumber, repeatedCityLineKeys } from '@/lib/travel/routeNumbers';
import { markLines, newMarkText, type NewPlaceMark } from '@/lib/travel/newPlaces';
import TripPlaceAdder, { NewPlaceTag, type NewPlaceContext } from './TripPlaceAdder';

/** How long "Removed … · Undo" stays (SPEC Q3). */
const UNDO_MS = 5000;
/** An icon control of a line: 44 px on a phone, always visible there; from `sm` up shown on hover or keyboard focus. */
const LINE_CONTROL = 'flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-5 sm:min-w-5 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 sm:focus-visible:opacity-100';

/** TR1am: the one sentence a failed list toggle leaves (SPEC.md R7, A0 question 6). */
export const CITY_LIST_FAILED = 'Could not change that city. It is back as it was.';
/**
 * TR1am: the eye of a city line. The line control's size and colours, but always visible (no `sm:opacity-0`): the icon is
 * the only sign that a city is hidden from the list. Disabled (and dimmed) while its request is out.
 */
const LIST_CONTROL = 'flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 disabled:opacity-50 sm:min-h-5 sm:min-w-5';

/** TR1am: the stand-in when no handler is wired: nothing is stored, so the line goes back with the sentence. */
const NO_CITY_LIST = async (): Promise<boolean> => false;

/** A place or a city of the list, as one thing the controls act on. */
export type PlaceEntry = { type: 'place'; place: TripItemPlace } | { type: 'city'; city: TripCity };

export default function TripPlacesEdit({ trip, today, onRemove, onRestore, onDate, onAddPlace, onAddCity, onCityList = NO_CITY_LIST, newPlaces, stopNumbers }: {
  trip: TripDetail;
  today: string;
  onRemove: (entry: PlaceEntry) => Promise<SaveResult>;
  onRestore: (entry: PlaceEntry) => void;
  /** TR1av: `until` is the end of the range (null = a single day), always stated by this list's editor. */
  onDate: (entry: PlaceEntry, day: string | null, until: string | null) => void;
  onAddPlace: (place: TripItemPlaceKey) => string | null;
  onAddCity: (city: FormCity) => string | null;
  /**
   * TR1am: sets one city's list flag; resolves true once the server stored it, false when the request failed. Optional only
   * so a static render that wires no saves (the markup tests) still draws the list; without it a tap reads as a failure.
   */
  onCityList?: (city: TripCity, onList: boolean) => Promise<boolean>;
  /** TR1ae: the item's first-time marks and the context for the adder's badges; absent when the history could not be read. */
  newPlaces?: { marks: readonly NewPlaceMark[]; context: NewPlaceContext };
  /**
   * The Route's stop number of each line by `placeLineKey` (owner 2027-01-01: one list, the Route draws none). Absent or
   * empty draws no number column, so the list's markup is what it was.
   */
  stopNumbers?: Readonly<Record<string, number>>;
}) {
  const [undo, setUndo] = useState<{ entry: PlaceEntry; label: string } | null>(null);
  const [dating, setDating] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  // TR1ay: a city picked again in "+ Add place", waiting for its own visit date (null when no such panel is open).
  const [repeat, setRepeat] = useState<FormCity | null>(null);
  // TR1am: the flag each city is being set to while its request is out (by identity), and whether the last one failed.
  const [listing, setListing] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [listFailed, setListFailed] = useState(false);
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

  /**
   * TR1am: one tap on a city's eye. The wanted flag shows at once (held in `listing`, over the item's own), the button stays
   * disabled until the answer, and then the hold is dropped: on success the head has already put the stored flag into the
   * item it passes down, so the line keeps the new state; on failure the item still carries the old one, so the line goes
   * back by itself, with the sentence.
   */
  async function toggleList(city: TripCity, onList: boolean) {
    const id = cityIdentity(city);
    if (listing.has(id)) return;
    setListing((cur) => new Map(cur).set(id, onList));
    const saved = await onCityList(city, onList);
    setListing((cur) => { const next = new Map(cur); next.delete(id); return next; });
    setListFailed(!saved);
  }

  function closeAdder() {
    setAdding(false);
    setRepeat(null);
    addButton.current?.focus();
  }

  /** TR1ay: a city already on the item, picked without a date, opens the repeat panel instead of being sent (R9). */
  function addCity(city: FormCity): string | null {
    const again = trip.cities.some((c) => cityIdentity(c) === cityIdentity(city));
    if (again && (typeof city.visitedOn !== 'string' || city.visitedOn === '')) {
      setRepeat(city);
      return null;
    }
    return onAddCity(city);
  }

  const empty = trip.places.length === 0 && trip.cities.length === 0;
  const lines = itemPlaceLines(trip);
  const placed = newPlaces === undefined ? null : markLines(lines, newPlaces.marks);
  const markAt = (i: number) => {
    const at = placed?.[i] ?? null;
    if (at === null || newPlaces === undefined) return null;
    // Owner 2027-01-02: a city or typed-place line carries no "New state"; the regions strip under the cover marks the state.
    if (at.category && at.mark.category === 'state') return null;
    return <NewPlaceTag identity={`${at.mark.kind}:${at.mark.code}`} text={newMarkText(at.mark, trip.memberIds, newPlaces.context.names, { category: at.category })} memberIds={at.mark.memberIds} colors={newPlaces.context.colors} />;
  };
  const numbered = stopNumbers !== undefined && Object.keys(stopNumbers).length > 0;
  // TR1ay: the identities held more than once; only their lines take the visit's start day into their key.
  const held = new Map<string, number>();
  for (const c of trip.cities) held.set(cityIdentity(c), (held.get(cityIdentity(c)) ?? 0) + 1);
  const repeatedKeys = repeatedCityLineKeys(trip.cities);
  // The stop number beside a line, the map dot's own look; an empty slot keeps the column when a line is not a stop.
  const numberOf = (line: PlaceEntry) => {
    if (!numbered) return null;
    const n = line.type === 'place'
      ? (line.place.name === undefined ? placeLineNumber(stopNumbers, line.place) : undefined)
      : placeLineNumber(stopNumbers, line.city, repeatedKeys);
    return (
      <span aria-hidden="true" data-place-stop={n ?? ''} className="flex h-5 w-5 shrink-0 items-center justify-center">
        {n !== undefined ? <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-slate-700 px-1 text-[10px] font-semibold tabular-nums text-white">{n}</span> : null}
      </span>
    );
  };
  return (
    <>
      {empty ? <p className="mt-1 text-sm text-gray-400">No places yet.</p> : (
        <ul data-item-places="" className="mt-1 min-w-0 space-y-1 text-sm text-gray-700">
          {lines.map((line, i) => {
            const entry: PlaceEntry = line;
            const key = line.type === 'place'
              ? `${line.place.kind}-${line.place.code}-${line.place.name ?? ''}`
              : `city-${line.city.parentKind}-${line.city.code}-${line.city.name}${(held.get(cityIdentity(line.city)) ?? 0) > 1 ? `@${line.city.visitedOn ?? ''}` : ''}`;
            const label = line.type === 'place'
              ? (line.place.kind === 'state' && 'name' in line.place && line.place.name !== undefined
                ? shortTownLabel({ name: line.place.name, parentKind: 'state', code: line.place.code })
                : travelPlaceLabel(line.place) ?? line.place.code)
              : shortTownLabel(line.city);
            const day = line.type === 'place' ? line.place.visitedOn : line.city.visitedOn;
            const until = line.type === 'place' ? line.place.visitedUntil : line.city.visitedUntil;
            // TR1am N1: while a city's eye save is in flight its remove waits, so Undo never restores it with a stale flag.
            const listPending = line.type === 'city' && listing.has(cityIdentity(line.city));
            // Phone: the date and the controls form a right-hand column so they line up across lines; from sm they follow
            // the label as the read-only list always did. TR1am: `first` is a city's eye, drawn before the date; a place
            // line passes nothing, which renders nothing, so its markup is unchanged.
            const controls = (first: ReactNode = null) => (
              <span data-place-controls="" className="ml-auto flex shrink-0 items-center gap-1 sm:ml-0">
                {first}
                {dating === key ? (
                  <DateField day={day ?? null} until={until ?? null} label={label} bounds={bounds}
                    onDone={(next) => { setDating(null); if (next !== undefined) onDate(entry, next.day, next.until); }} />
                ) : typeof day === 'string' && day !== '' ? (
                  <button type="button" aria-label={`Visit date, ${label}`} data-place-date-edit="" onClick={() => setDating(key)}
                    className="min-h-11 shrink-0 rounded-md hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-0">
                    <PlaceDate day={day} until={until} />
                  </button>
                ) : (
                  <button type="button" aria-label={`Add visit date, ${label}`} data-place-date-add="" onClick={() => setDating(key)} className={LINE_CONTROL}>
                    <CalendarPlus size={14} aria-hidden="true" />
                  </button>
                )}
                <button type="button" aria-label={`Remove ${label}`} data-place-remove="" disabled={listPending} onClick={() => void remove(entry, label)} className={LINE_CONTROL}>
                  <X size={14} aria-hidden="true" />
                </button>
              </span>
            );
            if (line.type === 'place') {
              const p = line.place;
              return (
                <li key={key} data-item-place={p.kind} className="group flex min-w-0 items-center gap-2 sm:items-start">
                  {numberOf(line)}
                  <PlaceIcon flag={placeFlag(p)} park={p.kind === 'park'} />
                  <span className="min-w-0 break-words">{label}</span>
                  {markAt(i)}
                  {controls()}
                </li>
              );
            }
            const c = line.city;
            const pendingFlag = listing.get(cityIdentity(c));
            const onList = pendingFlag ?? c.onList !== false;
            // The eye goes first inside the controls, so the line's other markup stays exactly as it was (TRAM-U7).
            const listToggle = (
              <button type="button" data-city-list-toggle="" aria-label={onList ? 'Hide from list' : 'Show on list'}
                disabled={pendingFlag !== undefined} onClick={() => void toggleList(c, !onList)} className={LIST_CONTROL}>
                {onList ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
              </button>
            );
            return (
              <li key={key} data-item-city={c.source} data-city-hidden={onList ? undefined : ''} className="group flex min-w-0 items-center gap-2 sm:items-start">
                {numberOf(line)}
                <PlaceIcon flag={cityFlag(c)} park={false} />
                <span className={onList ? 'min-w-0 break-words' : 'min-w-0 break-words text-gray-400'}>
                  {label}
                  {c.source === 'unresolved' ? <span data-city-unresolved="" className="ml-1 text-xs text-gray-400">({CITY_UNRESOLVED_TEXT})</span> : null}
                </span>
                {markAt(i)}
                {controls(listToggle)}
              </li>
            );
          })}
        </ul>
      )}
      {listFailed ? <p data-city-list-error="" role="alert" className="mt-1 text-sm text-red-500">{CITY_LIST_FAILED}</p> : null}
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
          <TripPlaceAdder busy={false} onAddPlace={onAddPlace} onAddCity={addCity} newPlaces={newPlaces?.context} />
          {repeat !== null ? (
            <CityRepeatFields key={cityIdentity(repeat)} city={repeat} cities={trip.cities} bounds={bounds}
              onAdd={(day, until) => {
                const refused = onAddCity({ ...repeat, visitedOn: day, ...(until === null ? {} : { visitedUntil: until }) });
                if (refused === null) setRepeat(null);
                return refused;
              }}
              onCancel={() => setRepeat(null)} />
          ) : null}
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
 * The date editor of one line, bounded by the stored period. `onDone({ day, until })` with the new start (or `null`, emptied)
 * and end (`null` for a single day), or `onDone(undefined)` for Esc or an unchanged edit (nothing is sent). TR1av: the start
 * field keeps its name and attributes; "+ to" (`data-place-date-to`) appears once the start holds a day and reveals the end
 * field (`data-place-date-until`, `min` the start). Enter in either date field, or focus leaving the whole group, ends the
 * edit once; focus moving inside the group (start, "+ to", end) does not. G3 B1: "+ to" never takes the focus from the start
 * field (its pointerdown is cancelled) and the group's blur is judged a tick later on `document.activeElement`, because
 * Safari and Firefox on macOS report a null `relatedTarget` for a click on a button. G3 N2: Enter on "+ to" reveals the end
 * field (the button's own activation); only Escape there cancels.
 */
function DateField({ day, until, label, bounds, onDone }: {
  day: string | null; until: string | null; label: string; bounds: { min?: string; max?: string };
  onDone: (next: { day: string | null; until: string | null } | undefined) => void;
}) {
  const [draft, setDraft] = useState<RangeDraft>(() => rangeDraftOf(day, until));
  const group = useRef<HTMLSpanElement>(null);
  // The latest draft, for a commit that runs a tick after the blur (G3 B1) and must not read a stale render's copy.
  const latest = useRef(draft);
  useLayoutEffect(() => { latest.current = draft; }, [draft]);
  const finish = useRef(onceOnly(onDone)).current;
  const commit = () => finish(rangeCommit({ day, until }, latest.current));
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(undefined); }
  };
  // Stacked (start, "+ to", end under one another) at every width, so the open editor is never wider than one date field:
  // the line's label keeps its width on a phone (TR1av R13), and on a narrow desktop column two fields side by side pushed
  // the line's × past the list's edge (G3 B2 re-probe).
  return (
    <span ref={group} data-place-date-range="" className="flex min-w-0 flex-col items-end gap-1"
      onBlur={() => onEditorBlur((fn) => { setTimeout(fn, 0); }, () => group.current, () => document.activeElement, commit)}>
      <input type="date" autoFocus value={draft.start} min={bounds.min} max={bounds.max} aria-label={`Visit date, ${label}`} data-place-date-field=""
        onChange={(e) => setDraft((d) => withDraftStart(d, e.target.value))} onKeyDown={keys} className="min-h-11 min-w-0 max-w-full shrink-0 rounded-md border border-gray-200 bg-white px-2 text-base sm:text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-900/10 sm:min-h-0 sm:py-0.5" />
      {offersRangeEnd(draft) ? (
        <button type="button" data-place-date-to="" aria-label={`Add end date, ${label}`}
          onPointerDown={keepFocus} onMouseDown={keepFocus}
          onKeyDown={(e) => { if (rangeToKey(e.key) === 'cancel') { e.preventDefault(); e.stopPropagation(); finish(undefined); } }}
          onClick={() => setDraft((d) => ({ ...d, endOpen: true }))}
          className="min-h-11 shrink-0 rounded-md px-1 text-xs text-gray-500 hover:text-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-0">+ to</button>
      ) : null}
      {draft.start !== '' && draft.endOpen ? (
        // "+ to" pressed: the end field mounts empty and takes the focus (still inside the group, so nothing saves); a line
        // that opens with an end already shown keeps the focus on its start field.
        <input type="date" autoFocus={draft.end === ''} value={draft.end} min={draft.start} max={bounds.max} aria-label={`Visit end date, ${label}`} data-place-date-until=""
          onChange={(e) => setDraft((d) => ({ ...d, end: e.target.value }))} onKeyDown={keys} className="min-h-11 min-w-0 max-w-full shrink-0 rounded-md border border-gray-200 bg-white px-2 text-base sm:text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-900/10 sm:min-h-0 sm:py-0.5" />
      ) : null}
    </span>
  );
}

/**
 * TR1ay (R9): the date of one more visit to a city already on the item. A start field (bounded by the stored period, as a
 * line's own date is), "+ to" for a range, and Add, which stays disabled while the start is blank or the visit would share a
 * day with a copy already there; the reason is one sentence in a `role="alert"` (`data-city-repeat-error`), the contract's,
 * naming neither the place nor a date. A refusal from `onAdd` (a date outside the period) takes the same place.
 */
export function CityRepeatFields({ city, cities, bounds, onAdd, onCancel }: {
  city: FormCity; cities: readonly TripCity[]; bounds: { min?: string; max?: string };
  onAdd: (day: string, until: string | null) => string | null; onCancel: () => void;
}) {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [endOpen, setEndOpen] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const until = start !== '' && end !== '' && end > start ? end : null;
  const problem = cityRepeatProblem([
    ...cities.map((c) => ({ identity: cityIdentity(c), visitedOn: c.visitedOn, visitedUntil: c.visitedUntil })),
    { identity: cityIdentity(city), visitedOn: start === '' ? null : start, visitedUntil: until },
  ]);
  const message = problem !== null ? cityRepeatMessage(problem) : refused;
  const label = shortTownLabel(city);
  const FIELD = 'min-h-11 min-w-0 max-w-full rounded-md border border-gray-200 bg-white px-2 text-base sm:text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-900/10 sm:min-h-0 sm:py-0.5';
  return (
    <div data-city-repeat="" role="group" aria-label={`Another visit, ${label}`} className="mt-2 min-w-0 space-y-2 rounded-lg border border-gray-200 p-3">
      <p className="min-w-0 break-words text-sm text-gray-700">{label}: another visit</p>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <input type="date" autoFocus data-city-repeat-date="" value={start} min={bounds.min} max={bounds.max} aria-label={`Visit date, ${label}`}
          onChange={(e) => { const d = e.target.value; setStart(d); setRefused(null); if (d === '' || (end !== '' && d >= end)) { setEnd(''); setEndOpen(false); } }}
          className={FIELD} />
        {start !== '' && !endOpen ? (
          <button type="button" data-city-repeat-to="" aria-label={`Add end date, ${label}`} onClick={() => setEndOpen(true)}
            className="min-h-11 shrink-0 rounded-md px-1 text-xs text-gray-500 hover:text-gray-800 sm:min-h-0">+ to</button>
        ) : null}
        {start !== '' && endOpen ? (
          <input type="date" autoFocus={end === ''} data-city-repeat-until="" value={end} min={start} max={bounds.max} aria-label={`Visit end date, ${label}`}
            onChange={(e) => { setEnd(e.target.value); setRefused(null); }} className={FIELD} />
        ) : null}
      </div>
      {message !== null ? <p data-city-repeat-error="" role="alert" className="text-sm text-red-500">{message}</p> : null}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" data-city-repeat-add="" disabled={problem !== null}
          onClick={() => { if (problem === null) setRefused(onAdd(start, until)); }}
          className="min-h-11 rounded-lg bg-gray-900 px-3 text-sm text-white hover:bg-gray-700 disabled:opacity-50 sm:min-h-0 sm:py-1">Add visit</button>
        <button type="button" onClick={onCancel} className="min-h-11 text-sm text-gray-500 hover:text-gray-800 sm:min-h-0">Cancel</button>
      </div>
    </div>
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
 * TR1av (R7): a range reads '14–18 Mar 2026' in the same span (`tripPlaceRangeLabel`, which is exactly `tripPlaceDateLabel`
 * for a single day, so a line without an end is byte for byte as before). An end that is not a day after the start is
 * ignored, never thrown on.
 */
function PlaceDate({ day, until }: { day: string | null | undefined; until?: string | null }) {
  if (typeof day !== 'string' || day === '') return null;
  const end = typeof until === 'string' && /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(until) && until > day ? until : null;
  return <span data-item-place-date="" className="shrink-0 whitespace-nowrap text-xs leading-5 text-gray-500">{tripPlaceRangeLabel(day, end)}</span>;
}
