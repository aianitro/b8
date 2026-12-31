'use client';

// Travel (TV1b, SPEC-TV1b.md Q10, Q11) — the one form for a travel item: Add on /travel, Edit on /travel/<id>.
//
// THE FIELDS. A name (required), the period in exact days, a month or a year with the month behaviour of the former trip
// form (one Month field, "+ Spans several months" for the end), OR "No date" (an undated item, which the form says will be
// in Past); a budget (blank is none, as the former trip form had it), a note, the places (any number: a catalog country, US state or national
// park, or a typed name inside a catalog country or US state, picked with PL2a's own `PlacePlanPlace`), the household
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
// CITIES (PL4, plan/tasks/PL4-travel-cities/SPEC.md R1). Above the place picker a two-way switch chooses what to add: a
// "Country, state or park" (PL2a's own picker, its two modes and labels untouched) or a "City" (`CityPlacePicker`: a search
// over the bundled list, or a typed town with its country and, for the United States, its state). The cities are their own
// chips after the places, with the parent's flag and label, and their own list in the request (`cities`), sent only when
// it changed, exactly as `places` is. A city already on the item is refused here before any request.
//
// TERRITORIES (PL5). The place picker's Kind offers Territory beside Country, US state and National park, in "From the
// list" only; a territory chip reads its name with its own flag. A town in a territory is added in City mode.
//
// PLACE DATES (TR1u, plan/tasks/TR1u-place-visit-date/SPEC.md R6). Every place chip and city chip has its own optional
// visit date (`data-place-date`, a native date field named after the place). Its `min` and `max` follow the period AS TYPED
// (`placeDateBounds`: the first and last day of the period, nothing while it is incomplete, and only `max` = the database's
// `today` for "No date"), and a change to any period field blanks at once every date the new period no longer admits
// (`blankStaleDates`, the server's own rule), so a Save never sends a stored date the server would refuse. Clearing a
// field means no date (`null`). A place removed and added again starts with an empty field, as any new place does.
//
// Every field is `text-base sm:text-sm` (16 px on a phone, so iOS does not zoom), every button `min-h-11` on a phone.

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { tripPeriodBounds } from '@b8/contracts/placePlans';
import type { PlaceKind } from '@b8/contracts/places';
import { travelPlaceLabel } from '@b8/contracts/travel';
import { tripPeriodProblem, type TripDetail, type TripItemPlaceKey, type TripPrecision } from '@b8/contracts/trips';
import { tripRequest } from '@/lib/tripsClient';
import {
  NO_MEMBER_NOTE, blankStaleDates, createItemBody, editItemBody, formValueOf, offersAlreadyWent, offersNoDate, placeDateBounds,
  removeFormCity, removeFormPlace, samePlaces, setCityDate, setPlaceDate, type TravelItemFormValue,
} from '@/lib/travel/travelPage';
import PlacePlanPlace, { type PlanPlaceMode } from './PlacePlanPlace';
import CityPlacePicker from './CityPlacePicker';
import { placeFlag } from '@/lib/places/flag';
import { CITY_UNRESOLVED_TEXT, cityText, sameCities, type FormCity } from '@/lib/travel/travelPage';
import { cityLabel } from '@b8/contracts/travelCities';

const FIELD = 'mt-1 w-full min-w-0 text-base sm:text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50';
const LABEL = 'text-xs font-medium text-gray-500';
const TOGGLE = 'min-h-11 px-3 py-1.5 text-sm rounded-lg transition-colors disabled:opacity-50 sm:min-h-0';
/** What the Places part adds: a catalog or typed place (PL2a's picker), or a city (PL4). */
type AddWhat = 'place' | 'city';
const ADD_WHAT_LABEL: Record<AddWhat, string> = { place: 'Country, state or park', city: 'City' };
const PRECISION_LABEL: Record<TripPrecision, string> = { day: 'Exact days', month: 'Month', year: 'Year' };
/** Any Unicode whitespace, so a typed place of only invisible spaces counts as blank. */
const WHITE_SPACE = new RegExp('\\p{White_Space}', 'gu');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * A month as two plain controls, a month list and a four-digit year: the former trip form's month field, the same markup
 * and the same rule (the value is `YYYY-MM` once both are filled and `''` until then, so a half-filled month never reaches
 * the request; no native `<input type="month">`, which desktop Safari and Firefox show as a bare text box). It was
 * repeated here rather than shared because PL2-UI8 pinned that form as untouched; the form itself went in TV1d with the
 * old trips page's head and Add control, so this is now the one copy.
 */
function MonthField({ label, value, onChange, disabled, required }: {
  label: string; value: string; onChange: (v: string) => void; disabled: boolean; required?: boolean;
}) {
  const [month, setMonth] = useState(value.slice(5, 7));
  const [year, setYear] = useState(value.slice(0, 4));
  const emit = (m: string, y: string) => onChange(m !== '' && /^[0-9]{4}$/.test(y) ? `${y}-${m}` : '');
  return (
    <div className="min-w-0">
      <span className={LABEL}>{label}</span>
      {/* A grid, not flex: FIELD's w-full outranks a w-24 in the generated CSS, so a flex-none year box took the whole
          row and pushed past the edge on a phone. Here each field fills its own column. */}
      <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
        <select value={month} disabled={disabled} required={required} aria-label={`${label} — month`}
          onChange={(e) => { setMonth(e.target.value); emit(e.target.value, year); }}
          className={FIELD}>
          <option value="">Month</option>
          {MONTHS.map((name, i) => <option key={name} value={String(i + 1).padStart(2, '0')}>{name}</option>)}
        </select>
        <input value={year} disabled={disabled} required={required} aria-label={`${label} — year`}
          inputMode="numeric" maxLength={4} placeholder="YYYY"
          onChange={(e) => { const y = e.target.value.replace(/[^0-9]/g, ''); setYear(y); emit(month, y); }}
          className={FIELD} />
      </div>
    </div>
  );
}

export interface FormMember {
  id: number;
  displayName: string;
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

export default function TripItemForm({ item, members, today, onDone, initialPlaces }: {
  /** The item being edited; `null` for Add. */
  item: TripDetail | null;
  /** Add only: places already on the new item ("Plan a trip" from the map, owner 2026-12-29). */
  initialPlaces?: TravelItemFormValue['places'];
  members: readonly FormMember[];
  /** Postgres's today, 'YYYY-MM-DD', read by the page. */
  today: string;
  onDone: () => void;
}) {
  const router = useRouter();
  const [v, setV] = useState<TravelItemFormValue>(() => {
    const base = formValueOf(item);
    return item === null && initialPlaces !== undefined ? { ...base, places: [...initialPlaces] } : base;
  });
  const [spans, setSpans] = useState(v.end !== '' && v.end !== v.start);
  const [mode, setMode] = useState<PlanPlaceMode>('catalog');
  const [kind, setKind] = useState<PlaceKind>('country');
  const [code, setCode] = useState('');
  const [typedName, setTypedName] = useState('');
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [what, setWhat] = useState<AddWhat>('place');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
  const unit = v.precision === 'year' ? 'year' : 'month';
  const noDate = offersNoDate(item);
  // "We already went": an existing item by its stored state (Q10); a new one by the period typed so far.
  const went = item !== null
    ? offersAlreadyWent(item, today)
    : (() => { const end = formPeriodEnd(v); return end !== null && offersAlreadyWent({ periodEnd: end, went: false, needsConfirm: false }, today); })();
  // TR1u G3 N4: a month or year form showing its own To field is not ready while that To is blank (still being typed),
  // or Save would send a one-unit period that the shown place dates were never judged against. A day To may stay blank.
  const endPending = v.dated && v.precision !== 'day' && spans && v.end === '';
  const ready = v.name.trim() !== '' && (!v.dated || v.start !== '') && !endPending;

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
    if (v.places.some((p) => samePlaces([p], [place]))) {
      setPlaceError('That place is already on this item.');
      return;
    }
    set({ places: [...v.places, place] });
    setCode('');
    setTypedName('');
  }

  function addCity(city: FormCity): boolean {
    setPlaceError(null);
    if (v.cities.some((c) => sameCities([c], [city]))) {
      setPlaceError('That city is already on this item.');
      return false;
    }
    set({ cities: [...v.cities, city] });
    return true;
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

      {noDate ? (
        <label className="flex min-h-11 items-center gap-2 text-sm text-gray-700 sm:min-h-0">
          <input type="checkbox" data-item-field="no-date" checked={!v.dated} disabled={busy}
            onChange={(e) => setPeriod({ dated: !e.target.checked })}
            className="h-5 w-5 text-base sm:text-sm disabled:opacity-50" />
          No date
        </label>
      ) : null}
      {!v.dated ? (
        <p data-no-date-note="" className="text-xs text-gray-500">An item with no date is listed in Past, under Date unknown, and never counts toward a year.</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block min-w-0">
              <span className={LABEL}>Dates as</span>
              <select value={v.precision} disabled={busy} aria-label="Dates as" data-item-field="precision"
                onChange={(e) => { setPeriod({ precision: e.target.value as TripPrecision, start: '', end: '' }, false); setSpans(false); }}
                className={FIELD}>
                {(Object.keys(PRECISION_LABEL) as TripPrecision[]).map((p) => <option key={p} value={p}>{PRECISION_LABEL[p]}</option>)}
              </select>
            </label>
            {v.precision === 'day' && (
              <>
                <label className="block min-w-0">
                  <span className={LABEL}>From</span>
                  <input type="date" value={v.start} onChange={(e) => setPeriod({ start: e.target.value })} required disabled={busy} aria-label="From" className={FIELD} />
                </label>
                <label className="block min-w-0">
                  <span className={LABEL}>To <span className="font-normal text-gray-400">(optional)</span></span>
                  <input type="date" value={v.end} onChange={(e) => setPeriod({ end: e.target.value })} disabled={busy} aria-label="To" className={FIELD} />
                </label>
              </>
            )}
            {v.precision === 'month' && (
              <>
                <MonthField key="month-start" label={showEnd ? 'From' : 'Month'} value={v.start} onChange={(x) => setPeriod({ start: x })} disabled={busy} required />
                {showEnd && <MonthField key="month-end" label="To" value={v.end} onChange={(x) => setPeriod({ end: x })} disabled={busy} />}
              </>
            )}
            {v.precision === 'year' && (
              <>
                <label className="block min-w-0">
                  <span className={LABEL}>{showEnd ? 'From' : 'Year'}</span>
                  <input value={v.start} onChange={(e) => setPeriod({ start: e.target.value.replace(/[^0-9]/g, '') })} required disabled={busy}
                    aria-label={showEnd ? 'From' : 'Year'} placeholder="YYYY" inputMode="numeric" maxLength={4} className={FIELD} />
                </label>
                {showEnd && (
                  <label className="block min-w-0">
                    <span className={LABEL}>To</span>
                    <input value={v.end} onChange={(e) => setPeriod({ end: e.target.value.replace(/[^0-9]/g, '') })} disabled={busy}
                      aria-label="To" placeholder="YYYY" inputMode="numeric" maxLength={4} className={FIELD} />
                  </label>
                )}
              </>
            )}
          </div>
          {v.precision !== 'day' && (
            <button type="button" disabled={busy} data-toggle="span"
              onClick={() => { if (spans) setPeriod({ end: '' }, false); setSpans(!spans); }}
              className="min-h-11 text-xs text-gray-500 underline-offset-2 hover:text-gray-800 hover:underline disabled:opacity-50 sm:min-h-0">
              {spans ? `Just one ${unit}` : `+ Spans several ${unit}s`}
            </button>
          )}
        </>
      )}

      <fieldset className="min-w-0">
        <legend className={LABEL}>Places</legend>
        {v.places.length > 0 ? (
          <ul data-item-places-edit="" className="mt-1 flex min-w-0 flex-wrap gap-2">
            {v.places.map((p, i) => (
              <li key={`${p.kind}-${p.code}-${p.name ?? ''}`} className="flex min-w-0 flex-wrap items-center gap-1 rounded-2xl border border-gray-200 py-0.5 pl-3 pr-1 text-sm text-gray-700">
                <span className="min-w-0 break-words">{placeFlag(p) !== null ? <span aria-hidden="true" className="mr-1">{placeFlag(p)}</span> : null}{travelPlaceLabel(p) ?? p.code}</span>
                {/* The date and the remove button stay together, so a narrow chip wraps after its label. */}
                <span className="flex items-center gap-1">
                  <input type="date" data-place-date="" value={p.visitedOn ?? ''} min={bounds.min} max={bounds.max} disabled={busy}
                    aria-label={`Visit date, ${travelPlaceLabel(p) ?? p.code} (optional)`}
                    onChange={(e) => { const d = dateOf(e.target.value); setV((cur) => setPlaceDate(cur, i, d)); }}
                    className="min-h-11 min-w-0 rounded-md border border-gray-200 bg-white px-2 text-base sm:text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50 sm:min-h-0 sm:py-0.5" />
                  <button type="button" disabled={busy} aria-label={`Remove ${travelPlaceLabel(p) ?? p.code}`}
                    onClick={() => setV((cur) => removeFormPlace(cur, p))}
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 disabled:opacity-50 sm:min-h-6 sm:min-w-6">×</button>
                </span>
              </li>
            ))}
          </ul>
        ) : v.cities.length === 0 ? <p className="mt-1 text-xs text-gray-400">No places yet.</p> : null}
        {v.cities.length > 0 ? (
          <ul data-item-cities-edit="" className="mt-1 flex min-w-0 flex-wrap gap-2">
            {v.cities.map((c, i) => (
              <li key={`${c.parentKind}-${c.code}-${c.name.toLowerCase()}`} data-item-city-chip={c.source ?? 'new'}
                className="flex min-w-0 flex-wrap items-center gap-1 rounded-2xl border border-gray-200 py-0.5 pl-3 pr-1 text-sm text-gray-700">
                <span className="min-w-0 break-words">
                  {cityText(c)}
                  {c.source === 'unresolved' ? <span className="ml-1 text-xs text-gray-400">({CITY_UNRESOLVED_TEXT})</span> : null}
                </span>
                {/* The date and the remove button stay together, so a narrow chip wraps after its label. */}
                <span className="flex items-center gap-1">
                  <input type="date" data-place-date="" value={c.visitedOn ?? ''} min={bounds.min} max={bounds.max} disabled={busy}
                    aria-label={`Visit date, ${cityLabel(c) ?? c.name} (optional)`}
                    onChange={(e) => { const d = dateOf(e.target.value); setV((cur) => setCityDate(cur, i, d)); }}
                    className="min-h-11 min-w-0 rounded-md border border-gray-200 bg-white px-2 text-base sm:text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50 sm:min-h-0 sm:py-0.5" />
                  <button type="button" disabled={busy} aria-label={`Remove ${cityText(c)}`}
                    onClick={() => setV((cur) => removeFormCity(cur, c))}
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-gray-400 hover:text-gray-700 disabled:opacity-50 sm:min-h-6 sm:min-w-6">×</button>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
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
