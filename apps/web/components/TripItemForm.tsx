'use client';

// Travel (TV1b, SPEC-TV1b.md Q10, Q11) — the one form for a travel item: Add on /travel, Edit on /travel/<id>.
//
// THE FIELDS. A name (required), the period in exact days, a month or a year with the month behaviour of the former trip
// form (one Month field, "+ Spans several months" for the end), OR "No date" (an undated item, which the form says will be
// in Past); a budget (blank is none, as the former trip form had it), a note, the places (any number: a catalog country,
// territory, US state or national park, or a city, picked from one search field since TR1ac, `TripPlaceAdder`), the household
// members who went (one toggle each), and "We already went" (D12), shown only where `offersAlreadyWent` allows it.
//
// WHAT IS SENT IS DECIDED BY PURE FUNCTIONS (`createItemBody`, `editItemBody` in lib/travel/travelPage.ts, unit-tested):
// Add sends no period key for an undated item; Edit sends only what changed, `places` and `memberIds` as whole lists
// only when they changed (so a form opened on a stale list never overwrites a newer one by resending it), `[]` for an
// emptied list, the three period fields all `null` to clear the date, and never `needsConfirm`. A pending item's form
// does not offer "No date": the server refuses to undate an unanswered "Did you go?" (400), and a form must not offer
// what the server refuses.
//
// A PLACE IS CHECKED BY THE SERVER. The picker only offers catalog entries; the route still refuses a duplicate (with
// its own sentence, shown inline, the item unchanged). The form refuses to add the same place twice before sending, so
// the common slip never costs a round trip.
//
// CITIES (PL4, plan/tasks/PL4-travel-cities/SPEC.md R1). Since TR1ac (plan/tasks/TR1ac-one-place-search/SPEC.md) one
// "Add a place" field lists catalog places and bundled cities together, and ends with a row that adds a typed town with its
// country and, for the United States, its state. The cities are their own chips after the places, with the parent's flag
// and label, and their own list in the request (`cities`), sent only when it changed, exactly as `places` is. A city
// already on the item was refused here before TR1ay; since then it is another visit (REPEATED VISITS below).
//
// TERRITORIES (PL5). A territory is found by the same field and reads as a country there (PL5a); a territory chip reads
// its name with its own flag. A town in a territory is added as a city.
//
// PLACE DATES (TR1u, plan/tasks/TR1u-place-visit-date/SPEC.md R6). Every place chip and city chip has its own optional
// visit date (`data-place-date`, a native date field named after the place). Its `min` and `max` follow the period AS TYPED
// (`placeDateBounds`: the first and last day of the period, nothing while it is incomplete, and only `max` = the database's
// `today` for "No date"), and a change to any period field blanks at once every date the new period no longer admits
// (`blankStaleDates`, the server's own rule), so a Save never sends a stored date the server would refuse. Clearing a
// field means no date (`null`). A place removed and added again starts with an empty field, as any new place does.
//
// VISIT RANGES (TR1av, plan/tasks/TR1av-place-visit-range/SPEC.md R9, owner D1). Each chip keeps its one date field and,
// once that field holds a day, gains a small "+ to" control (`data-place-date-to-add`) that reveals an end field
// (`data-place-date-until`, `min` the start, `max` the same period bound as the start). A chip that already has an end shows
// the end field directly. Emptying the end makes the visit a single day again; emptying the start clears both. A period
// change blanks a range WHOLE when either end no longer fits, and brings it back whole when the period admits it again
// (`blankStaleDates` with the contract's `tripPlaceRangeProblem`).
//
// FIRST-TIME PLACES (TR1ae, plan/tasks/TR1ae-new-place-detection/SPEC.md R11, R12). Given the household history, the form
// marks each chip whose place would be a member's first visit (`newPlacesForDraft`) and the adder badges such a place before
// it is picked. The draft is the form as typed: the ticked "Who went" members, the first day of the typed period, and its
// chips; it has no id (an edited item's own id is left out of the history). While "No date" is ticked, the period is not
// complete and valid, or nobody is ticked, nothing is marked (unknown is neither new nor old). Every tick, period change and
// pick re-marks at once, with no request. Without a history the form renders exactly as before.
//
// TRIP TYPE (TR1aw, plan/tasks/TR1aw-trip-mode/SPEC.md R12). The Add form offers the item page's Trip type control
// (`TripModeFields`: None, Air, Car) and, for Air, the departure airport select with the same options and the same default
// (the first fare-watch home airport). The home airports are read only when Air is first chosen (`GET /api/v1/fares/settings`,
// the fare watch's own answer), so a form nobody types into costs no request; a failed read draws no select and Air is sent
// without an airport (the server then writes its own default). An untouched form sends exactly the body it sent before: no
// `mode`, no `departureAirport` (`createItemBody`). The Edit path, no longer reached (TR1w), does not draw the control.
//
// REPEATED VISITS (TR1ay, plan/tasks/TR1ay-repeat-city-visits/SPEC.md R9, R10). A city already among the chips may be picked
// again: it becomes one more chip (`addFormCity`), with an empty date field of its own. While any copy of a repeated city has
// no start, or two copies share a day, one sentence says so in a `role="alert"` (`data-city-repeat-error`, the contract's
// sentences, naming neither the place nor a date) and Add stays disabled. A copy that a period change blanked is not an error
// but a merge: the form says how many copies merge (`data-city-merge`, the server's own predicate through `formCityRepeat`)
// and sends the list merged as the server would (`createItemBody`), so a valid form never meets a 400.
//
// Every field is `text-base sm:text-sm` (16 px on a phone, so iOS does not zoom), every button `min-h-11` on a phone.

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { tripPeriodBounds } from '@b8/contracts/placePlans';
import { travelPlaceLabel } from '@b8/contracts/travel';
import { tripPeriodProblem, type TripDetail, type TripItemPlaceKey, type TripMode } from '@b8/contracts/trips';
import type { FareSettingsResponse } from '@b8/contracts/fares';
import TripModeFields from './TripModeFields';
import { tripRequest } from '@/lib/tripsClient';
import {
  NO_MEMBER_NOTE, blankStaleDates, createItemBody, editItemBody, formValueOf, offersAlreadyWent, offersNoDate, placeDateBounds,
  removeFormCity, removeFormPlace, samePlaces, setCityDate, setCityUntil, setPlaceDate, setPlaceUntil, type TravelItemFormValue,
} from '@/lib/travel/travelPage';
import TripPeriodFields from './TripPeriodFields';
import type { PinColor } from '@b8/contracts/places';
import TripPlaceAdder, { NewPlaceTag } from './TripPlaceAdder';
import { markLines, newMarkText, newPlacesForDraft, type NewPlaceDraft, type NewPlaceItem, type NewPlaceLine } from '@/lib/travel/newPlaces';
import { placeFlag } from '@/lib/places/flag';
import { CITY_UNRESOLVED_TEXT, addFormCity, cityText, formCityRepeat, type FormCity } from '@/lib/travel/travelPage';
import { cityMergeSentence } from '@/lib/travel/cityRepeats';
import { cityRepeatMessage } from '@b8/contracts/travelCities';
import { cityLabel } from '@b8/contracts/travelCities';

const FIELD = 'mt-1 w-full min-w-0 text-base sm:text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50';
const LABEL = 'text-xs font-medium text-gray-500';
/** TR1av: the "+ to" control of a chip with a start and no end field shown. */
const CHIP_TO = 'min-h-11 shrink-0 rounded-md px-1 text-xs text-gray-500 hover:text-gray-800 disabled:opacity-50 sm:min-h-0';
// TR1w: the period controls (with the month field) and the "what to add" pickers moved to `TripPeriodFields` and
// `TripPlaceAdder`, shared with the inline editors of the item page; their markup is unchanged (acceptance #3). TR1ac
// then rewrote the adder into one search field; the rest of the form stays pinned (tripItemFormMarkup.test.ts).

export interface FormMember {
  id: number;
  displayName: string;
  /** The member's pin colour, worn by the first-time chips; absent draws the fallback colour. */
  pinColor?: PinColor;
}

/**
 * The last day of the form's period, or null when the period is not complete or not valid yet. Used only to decide
 * whether a NEW item may be marked "We already went"; the server checks the period itself.
 */
function formPeriodEnd(v: TravelItemFormValue): string | null {
  if (!v.dated || v.start === '') return null;
  const end = v.end === '' ? v.start : v.end;
  if (tripPeriodProblem(v.precision, v.start, end) !== null) return null;
  try {
    return tripPeriodBounds(v.precision, v.start, end).end;
  } catch {
    // A year the plan calendar does not cover (before its floor): long past, so never "already went" ahead of time.
    return null;
  }
}

export default function TripItemForm({ item, members, today, onDone, initialPlaces, history = null }: {
  /** The item being edited; `null` for Add. */
  item: TripDetail | null;
  /** Add only: places already on the new item ("Plan a trip" from the map, owner 2026-12-29). */
  initialPlaces?: TravelItemFormValue['places'];
  members: readonly FormMember[];
  /** Postgres's today, 'YYYY-MM-DD', read by the page. */
  today: string;
  onDone: () => void;
  /** TR1ae: the household's travel items, slimmed; `null` (or absent) draws no first-time mark or badge. */
  history?: readonly NewPlaceItem[] | null;
}) {
  const router = useRouter();
  // TR1aw: the home airports, `undefined` until Air is first chosen, `null` after a failed read.
  const [airports, setAirports] = useState<readonly string[] | null | undefined>(undefined);
  const [v, setV] = useState<TravelItemFormValue>(() => {
    const base = formValueOf(item);
    return item === null && initialPlaces !== undefined ? { ...base, places: [...initialPlaces] } : base;
  });
  const [spans, setSpans] = useState(v.end !== '' && v.end !== v.start);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // TR1av: the chips whose "+ to" was pressed (by chip key), so their end field shows while it is still empty.
  const [endsOpen, setEndsOpen] = useState<ReadonlySet<string>>(new Set());
  const openEnd = (key: string) => setEndsOpen((cur) => new Set(cur).add(key));
  const closeEnd = (key: string) => setEndsOpen((cur) => { const next = new Set(cur); next.delete(key); return next; });
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;
  const set = (patch: Partial<TravelItemFormValue>) => setV((cur) => ({ ...cur, ...patch }));
  const showEnd = v.precision === 'day' || spans;
  // TR1u: a period field changed, so every shown place date is derived again from the date the user gave it (G3 B1): blank
  // while the typed period does not admit it, back as soon as it does. `endOpen` says whether a month or year form shows its
  // own To field, whose blank value is then a To still being typed (the caller passes the state AFTER its own change).
  const setPeriod = (patch: Partial<TravelItemFormValue>, endOpen: boolean = showEnd) =>
    setV((cur) => blankStaleDates({ ...cur, ...patch }, today, endOpen));
  const bounds = placeDateBounds(v, today, showEnd);
  const dateOf = (value: string) => (value === '' ? null : value);
  const noDate = offersNoDate(item);
  // "We already went": an existing item by its stored state (Q10); a new one by the period typed so far.
  const went = item !== null
    ? offersAlreadyWent(item, today)
    : (() => { const end = formPeriodEnd(v); return end !== null && offersAlreadyWent({ periodEnd: end, went: false, needsConfirm: false }, today); })();
  // TR1u G3 N4: a month or year form showing its own To field is not ready while that To is blank (still being typed),
  // or Save would send a one-unit period that the shown place dates were never judged against. A day To may stay blank.
  const endPending = v.dated && v.precision !== 'day' && spans && v.end === '';
  // TR1ay: a repeated city whose copies are not each dated and apart holds the Save back (R9).
  const repeat = formCityRepeat(v);
  const ready = v.name.trim() !== '' && (!v.dated || v.start !== '') && !endPending && repeat.problem === null;
  // TR1ae: the marks of the draft, placed once per identity over the chips (places first, then cities, as drawn).
  const draft: NewPlaceDraft = { id: item?.id ?? null, dated: v.dated, precision: v.precision, start: v.start, end: v.end, memberIds: v.memberIds, places: v.places, cities: v.cities };
  const chipLines: NewPlaceLine[] = [...v.places.map((place): NewPlaceLine => ({ type: 'place', place })), ...v.cities.map((city): NewPlaceLine => ({ type: 'city', city }))];
  const placed = history === null ? null : markLines(chipLines, newPlacesForDraft(history, draft));
  const names = new Map(members.map((m) => [m.id, m.displayName]));
  const colors = new Map(members.flatMap((m) => (m.pinColor === undefined ? [] : [[m.id, m.pinColor] as const])));
  const markAt = (i: number) => {
    const at = placed?.[i] ?? null;
    if (at === null) return null;
    return <NewPlaceTag identity={`${at.mark.kind}:${at.mark.code}`} text={newMarkText(at.mark, v.memberIds, names, { category: at.category })} memberIds={at.mark.memberIds} colors={colors} />;
  };

  // TR1aw: a type choice. Air takes the first home airport as its default once they are known (read on the first Air).
  function chooseMode(mode: TripMode | null) {
    set({ mode, departureAirport: mode === 'air' ? airports?.[0] ?? null : null });
    if (mode !== 'air' || airports !== undefined) return;
    tripRequest<FareSettingsResponse>('GET', '/api/v1/fares/settings')
      .then((s) => {
        setAirports(s.homeAirports);
        setV((cur) => (cur.mode === 'air' && (cur.departureAirport ?? null) === null ? { ...cur, departureAirport: s.homeAirports[0] ?? null } : cur));
      })
      .catch(() => setAirports(null));
  }

  // The adder (`TripPlaceAdder`) refuses a blank typed town name itself; the form refuses a place or city already on it.
  function addPlace(place: TripItemPlaceKey): string | null {
    if (v.places.some((p) => samePlaces([p], [place]))) return 'That place is already on this item.';
    set({ places: [...v.places, place] });
    return null;
  }

  // TR1ay: a city already on the form is added as another visit, with its own empty date field (`addFormCity`).
  function addCity(city: FormCity): string | null {
    setV((cur) => addFormCity(cur, city));
    return null;
  }

  function toggleMember(id: number, on: boolean) {
    const next = v.memberIds.filter((m) => m !== id);
    if (on) next.push(id);
    set({ memberIds: next.sort((a, b) => a - b) });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setSaving(true);
    setError(null);
    try {
      if (item === null) {
        // "We already went" counts only while it is offered: ticked, then hidden by a period that has already ended, it is
        // not sent (the item is past by its date anyway).
        const created = await tripRequest<TripDetail>('POST', '/api/v1/trips', createItemBody({ ...v, went: went && v.went }));
        router.push(`/travel/${created.id}`);
        return;
      }
      const body = editItemBody(item, v);
      if (Object.keys(body).length > 0) await tripRequest('PATCH', `/api/v1/trips/${item.id}`, body);
      // Refresh after every save, so the next edit starts from what the server now holds (failure mode 10).
      startRefresh(() => router.refresh());
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate data-form="travel-item" data-item={item === null ? 'new' : String(item.id)} className="mb-6 min-w-0 space-y-3 rounded-xl border border-gray-200 p-4">
      <label className="block min-w-0">
        <span className={LABEL}>Name</span>
        <input value={v.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} required disabled={busy}
          placeholder="Where to" aria-label="Name" data-item-field="name" className={FIELD} />
      </label>

      <TripPeriodFields v={v} spans={spans} busy={busy} noDate={noDate} onPeriod={setPeriod} onSpans={setSpans} />

      <fieldset className="min-w-0">
        <legend className={LABEL}>Places</legend>
        {v.places.length > 0 ? (
          <ul data-item-places-edit="" className="mt-1 flex min-w-0 flex-wrap gap-2">
            {v.places.map((p, i) => (
              <li key={placeChipKey(p)} className="flex min-w-0 flex-wrap items-center gap-1 rounded-2xl border border-gray-200 py-0.5 pl-3 pr-1 text-sm text-gray-700">
                <span className="min-w-0 break-words">{placeFlag(p) !== null ? <span aria-hidden="true" className="mr-1">{placeFlag(p)}</span> : null}{travelPlaceLabel(p) ?? p.code}</span>
                {markAt(i)}
                {/* The date and the remove button stay together, so a narrow chip wraps after its label; TR1av (G3 B2): with a
                    range they wrap inside the chip's own width, so the end field and × never leave its border on a phone. */}
                <span className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
                  <input type="date" data-place-date="" value={p.visitedOn ?? ''} min={bounds.min} max={bounds.max} disabled={busy}
                    aria-label={`Visit date, ${travelPlaceLabel(p) ?? p.code} (optional)`}
                    onChange={(e) => { const d = dateOf(e.target.value); if (d === null) closeEnd(placeChipKey(p)); setV((cur) => setPlaceDate(cur, i, d)); }}
                    className="min-h-11 min-w-0 max-w-full rounded-md border border-gray-200 bg-white px-2 text-base sm:text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50 sm:min-h-0 sm:py-0.5" />
                  <RangeEnd chip={placeChipKey(p)} label={travelPlaceLabel(p) ?? p.code} start={p.visitedOn} end={p.visitedUntil} open={endsOpen}
                    max={bounds.max} busy={busy} onOpen={openEnd}
                    onEnd={(d) => { if (d === null) closeEnd(placeChipKey(p)); setV((cur) => setPlaceUntil(cur, i, d)); }} />
                  <button type="button" disabled={busy} aria-label={`Remove ${travelPlaceLabel(p) ?? p.code}`}
                    onClick={() => { closeEnd(placeChipKey(p)); setV((cur) => removeFormPlace(cur, p)); }}
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 disabled:opacity-50 sm:min-h-6 sm:min-w-6">×</button>
                </span>
              </li>
            ))}
          </ul>
        ) : v.cities.length === 0 ? <p className="mt-1 text-xs text-gray-400">No places yet.</p> : null}
        {v.cities.length > 0 ? (
          <ul data-item-cities-edit="" className="mt-1 flex min-w-0 flex-wrap gap-2">
            {v.cities.map((c, i) => (
              <li key={cityChipKey(c)} data-item-city-chip={c.source ?? 'new'}
                className="flex min-w-0 flex-wrap items-center gap-1 rounded-2xl border border-gray-200 py-0.5 pl-3 pr-1 text-sm text-gray-700">
                <span className="min-w-0 break-words">
                  {cityText(c)}
                  {c.source === 'unresolved' ? <span className="ml-1 text-xs text-gray-400">({CITY_UNRESOLVED_TEXT})</span> : null}
                </span>
                {markAt(v.places.length + i)}
                {/* The date and the remove button stay together, so a narrow chip wraps after its label; TR1av (G3 B2): with a
                    range they wrap inside the chip's own width, so the end field and × never leave its border on a phone. */}
                <span className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
                  <input type="date" data-place-date="" value={c.visitedOn ?? ''} min={bounds.min} max={bounds.max} disabled={busy}
                    aria-label={`Visit date, ${cityLabel(c) ?? c.name} (optional)`}
                    onChange={(e) => { const d = dateOf(e.target.value); if (d === null) closeEnd(cityChipKey(c)); setV((cur) => setCityDate(cur, i, d)); }}
                    className="min-h-11 min-w-0 max-w-full rounded-md border border-gray-200 bg-white px-2 text-base sm:text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50 sm:min-h-0 sm:py-0.5" />
                  <RangeEnd chip={cityChipKey(c)} label={cityLabel(c) ?? c.name} start={c.visitedOn} end={c.visitedUntil} open={endsOpen}
                    max={bounds.max} busy={busy} onOpen={openEnd}
                    onEnd={(d) => { if (d === null) closeEnd(cityChipKey(c)); setV((cur) => setCityUntil(cur, i, d)); }} />
                  <button type="button" disabled={busy} aria-label={`Remove ${cityText(c)}`}
                    onClick={() => { closeEnd(cityChipKey(c)); setV((cur) => removeFormCity(cur, c)); }}
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 disabled:opacity-50 sm:min-h-6 sm:min-w-6">×</button>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {repeat.problem !== null ? <p data-city-repeat-error="" role="alert" className="mt-1 text-sm text-red-500">{cityRepeatMessage(repeat.problem)}</p>
          : repeat.merges > 0 ? <p data-city-merge="" className="mt-1 text-sm text-amber-600">{cityMergeSentence(repeat.merges)}</p> : null}
        <TripPlaceAdder busy={busy} onAddPlace={addPlace} onAddCity={addCity} newPlaces={history === null ? null : { history, draft, names, colors }} />
      </fieldset>

      <fieldset className="min-w-0">
        <legend className={LABEL}>Who went</legend>
        {members.length === 0 ? <p className="mt-1 text-xs text-gray-400">No household members yet.</p> : (
          <div className="mt-1 flex min-w-0 flex-wrap gap-x-4">
            {members.map((m) => (
              <label key={m.id} className="flex min-h-11 min-w-0 items-center gap-2 text-sm text-gray-700 sm:min-h-0 sm:py-1">
                <input type="checkbox" data-item-member-toggle={m.id} checked={v.memberIds.includes(m.id)} disabled={busy}
                  onChange={(e) => toggleMember(m.id, e.target.checked)} className="h-5 w-5 text-base sm:text-sm disabled:opacity-50" />
                <span className="min-w-0 break-words">{m.displayName}</span>
              </label>
            ))}
          </div>
        )}
        {(v.places.length > 0 || v.cities.length > 0) && v.memberIds.length === 0 ? <p data-no-member-note="" className="mt-1 text-xs text-gray-500">{NO_MEMBER_NOTE}</p> : null}
      </fieldset>

      {item === null ? (
        <div className="min-w-0">
          <span className={LABEL}>Trip type</span>
          <div className="mt-1">
            <TripModeFields name="trip-mode-new" mode={v.mode ?? null} airport={v.departureAirport ?? null} offered={airports ?? null} disabled={busy}
              onMode={chooseMode} onAirport={(code) => set({ departureAirport: code })} />
          </div>
        </div>
      ) : null}

      {went ? (
        <label className="flex min-h-11 items-center gap-2 text-sm text-gray-700 sm:min-h-0">
          <input type="checkbox" data-item-field="went" checked={v.went} disabled={busy}
            onChange={(e) => set({ went: e.target.checked })} className="h-5 w-5 text-base sm:text-sm disabled:opacity-50" />
          We already went
        </label>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="block min-w-0">
          <span className={LABEL}>Budget <span className="font-normal text-gray-400">(optional)</span></span>
          <input type="text" value={v.budget} onChange={(e) => set({ budget: e.target.value })} disabled={busy}
            aria-label="Budget" inputMode="decimal" placeholder="0.00" autoComplete="off" maxLength={13} className={`${FIELD} font-mono`} />
        </label>
      </div>
      <label className="block min-w-0">
        <span className={LABEL}>Note <span className="font-normal text-gray-400">(optional)</span></span>
        <textarea value={v.note} onChange={(e) => set({ note: e.target.value })} maxLength={500} rows={2} disabled={busy} aria-label="Note" className={FIELD} />
      </label>

      {error ? <p data-item-error="" className="text-sm text-red-500">{error}</p> : null}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" data-item-submit="" disabled={busy || !ready}
          className="min-h-11 rounded-lg bg-gray-900 px-4 py-2 text-sm text-white hover:bg-gray-700 disabled:opacity-50 sm:min-h-0">
          {busy ? 'Saving…' : item === null ? 'Add' : 'Save'}
        </button>
        <button type="button" onClick={onDone} disabled={busy} className="min-h-11 text-sm text-gray-500 hover:text-gray-800 disabled:opacity-50 sm:min-h-0">Cancel</button>
      </div>
    </form>
  );
}

/** A place chip's key (its React key, and the key of its open end field). */
const placeChipKey = (p: TripItemPlaceKey) => `${p.kind}-${p.code}-${p.name ?? ''}`;
/** A city chip's key, likewise. */
// TR1ay: a later copy of a repeated city adds its `copy` number, so each copy is its own chip.
const cityChipKey = (c: FormCity) => `${c.parentKind}-${c.code}-${c.name.toLowerCase()}${c.copy === undefined ? '' : `-${c.copy}`}`;

/**
 * TR1av (R9): the end of a chip's visit range. Nothing while the start is blank. With a start: the end field when the chip
 * has an end or its "+ to" was pressed, else the "+ to" control itself. The end field's `min` is the start day and its `max`
 * the start field's own bound (the period's last day, or today for an undated item). `onEnd(null)` is an emptied end: a
 * single day again, and the field folds back into "+ to".
 */
function RangeEnd({ chip, label, start, end, open, max, busy, onOpen, onEnd }: {
  chip: string; label: string; start: string | null | undefined; end: string | null | undefined; open: ReadonlySet<string>;
  max: string | undefined; busy: boolean; onOpen: (chip: string) => void; onEnd: (day: string | null) => void;
}) {
  if (typeof start !== 'string' || start === '') return null;
  const value = typeof end === 'string' ? end : '';
  if (value === '' && !open.has(chip)) {
    return (
      <button type="button" data-place-date-to-add="" disabled={busy} aria-label={`Add end date, ${label}`} onClick={() => onOpen(chip)} className={CHIP_TO}>+ to</button>
    );
  }
  return (
    <input type="date" data-place-date-until="" value={value} min={start} max={max} disabled={busy} autoFocus={value === ''}
      aria-label={`Visit end date, ${label}`} onChange={(e) => onEnd(e.target.value === '' ? null : e.target.value)} className="min-h-11 min-w-0 max-w-full rounded-md border border-gray-200 bg-white px-2 text-base sm:text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50 sm:min-h-0 sm:py-0.5" />
  );
}
