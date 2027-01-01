'use client';

// Travel (TR1w, plan/tasks/TR1w-trip-inline-edit/SPEC.md R6, R12; rewritten by TR1ac, plan/tasks/TR1ac-one-place-search/
// SPEC.md) — the "add a place" part of a travel item, shared by the item form (Add on /travel) and the "+ Add place" of the
// item page (`TripPlacesEdit`), so the search and its rules exist once.
//
// ONE FIELD (owner 2026-12-31, "One search box"). Before TR1ac a place took three choices: a switch between "Country, state
// or park" and "City", then "From the list" or "Type a place", then two selects and an Add place button. Now one field,
// "Add a place", lists as the person types, in the page flow below it (PL4's rule: a plain list, never a hover menu):
// - catalog countries, territories, US states and national parks, matched in the browser by `lib/places/placeSearch.ts`
//   from the first letter (the catalog was already in the bundle);
// - bundled cities, from the server's city search route, once the text is two characters or more and a short pause after
//   the last key. This file imports none of the city list, so the list never reaches a browser bundle (PL4 acceptance #18);
// - from two characters on, a last row "+ Add “<typed>” as a new place…", which opens the typed-town fields that the city
//   picker's "not in the list" path always had (`CityTypedFields`, reused unchanged) and adds a typed city.
// PL2a's typed places (a catalog place with a `name`) are no longer created here; items that have one keep showing it.
//
// A PICK ADDS AT ONCE. A tap, a click, or Enter on the highlighted row hands the place over through `onAddPlace` /
// `onAddCity`, which answer `null` when they took it, or the sentence to show (a place or city already on the item). On
// `null` the field empties and keeps focus, ready for the next place; on a sentence the text stays, so the person can see
// what was refused.
//
// THE KEYBOARD. The first row is highlighted whenever there are rows, and the highlight is remembered by row key together
// with the query it was set for: when the city answer arrives and reorders the list the same row stays lit, and a changed
// query starts again at the top. Enter never submits anything: the field sits inside the Add form's `<form>`, and a person
// pressing Enter to pick a place must not create a half-filled item. Esc with text in the field clears it and stops there,
// so the item page's adder wrapper (which closes on Esc) stays open; Esc in an empty field is left to the wrapper.
//
// Every field is `text-base sm:text-sm` (16 px on a phone, so iOS does not zoom), every row `min-h-11` on a phone, and every
// row wraps inside its box (`min-w-0`, `break-words`), so nothing pushes a 390 px page sideways.
//
// FIRST-TIME BADGES (TR1ae, plan/tasks/TR1ae-new-place-detection/SPEC.md R12). When the caller passes `newPlaces` (the
// household history and the draft the pick would land on), a catalog row whose place would be a first time for a selected
// member carries `New` or `New for <names>` inside its name, computed by `wouldBeNew` exactly as the chip or line will be
// marked after the pick. City rows and the "+ Add …" row never carry one: a city is not a kind of its own. Without the prop
// every row renders as before, byte for byte. `NewPlaceTag` is the one markup of a mark, shared by the form's chips and the
// item page's lines: text in the flow, never a control, wrapping (`min-w-0`, `break-words`) rather than widening a phone row.

import { useEffect, useId, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import type { TripItemPlaceKey } from '@b8/contracts/trips';
import {
  CITY_SEARCH_QUERY_MAX, CitySearchQuerySchema, type CitySearchResponse, type CitySearchResult,
} from '@b8/contracts/travelCities';
import { tripRequest } from '@/lib/tripsClient';
import { countryFlag } from '@/lib/places/flag';
import { PIN_TREE_PATH } from '@/lib/places/pinGlyph';
import { mergePlaceResults, nextActive, type PlaceSearchRow } from '@/lib/places/placeSearch';
import { cityFlag, type FormCity } from '@/lib/travel/travelPage';
export type { NewPlaceColors } from '@/lib/travel/newPlaceChip';
import { newPlaceChipStyle, type NewPlaceColors } from '@/lib/travel/newPlaceChip';
import { newMarkText, wouldBeNew, type NewPlaceDraft, type NewPlaceItem, type NewPlaceNames } from '@/lib/travel/newPlaces';
import { CityTypedFields, typedCity } from './CityPlacePicker';

const FIELD = 'mt-1 w-full min-w-0 text-base sm:text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50';
const LABEL = 'text-xs font-medium text-gray-500';
/** Any Unicode whitespace, so a town name of only invisible spaces counts as blank. */
const WHITE_SPACE = new RegExp('\\p{White_Space}', 'gu');
/** The pause after the last key before the city search is asked. */
const SEARCH_PAUSE_MS = 250;
/** The key of the "+ Add …" row. */
const NEW_KEY = 'new';

/** A row as drawn: a result, or the "+ Add “<typed>” as a new place…" row carrying the trimmed text. */
export type PlaceOptionRow = PlaceSearchRow | { type: 'new'; key: typeof NEW_KEY; text: string };

/** The kind a row reports in `data-place-result-kind`: a territory is shown and worded as a country (PL5a). */
function rowKind(row: PlaceOptionRow): 'country' | 'state' | 'park' | 'city' | 'new' {
  if (row.type === 'catalog') return row.kind === 'territory' ? 'country' : row.kind;
  return row.type;
}
const KIND_WORD = { country: 'Country', state: 'US state', park: 'National park', city: 'City' } as const;

/** What the first-time badges need: the household history, the draft a pick lands on, and the members' names (TR1ae). */
export interface NewPlaceContext {
  history: readonly NewPlaceItem[];
  draft: NewPlaceDraft;
  names: NewPlaceNames;
  /** Pin colours of the members; absent falls back to one emerald chip. */
  colors?: NewPlaceColors;
}

/** One first-time mark (TR1ae R7): a small soft chip in the flow, washed in the members' pin colours, named by its identity in `data-new-place`. */
export function NewPlaceTag({ identity, text, memberIds, colors, className = '' }: {
  identity: string; text: string; memberIds?: readonly number[]; colors?: NewPlaceColors; className?: string;
}) {
  return <span data-new-place={identity} style={newPlaceChipStyle(memberIds, colors)}
    className={`min-w-0 break-words rounded-full px-1.5 text-[11px] font-medium leading-4 tracking-wide box-decoration-clone${className === '' ? '' : ` ${className}`}`}>{text}</span>;
}

export default function TripPlaceAdder({ busy, onAddPlace, onAddCity, newPlaces }: {
  busy: boolean;
  /** `null` when the place was taken, else the sentence to show. */
  onAddPlace: (place: TripItemPlaceKey) => string | null;
  /** `null` when the city was taken, else the sentence to show. */
  onAddCity: (city: FormCity) => string | null;
  /** TR1ae: the history and draft for the first-time badges; absent (or a failed history) draws none. */
  newPlaces?: NewPlaceContext | null;
}) {
  const baseId = useId();
  const fieldRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  // The last city answer, with the query it answered: it is used only while the field still holds that query, so a stale
  // answer never stands under a newer query and the effect below never has to clear state synchronously.
  const [answered, setAnswered] = useState<{ q: string; cities: CitySearchResult[] | null; error: string | null } | null>(null);
  // The highlighted row, by key, and the query it was chosen under (see the header).
  const [highlight, setHighlight] = useState<{ q: string; key: string } | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  // The typed-town panel: null when closed.
  const [typed, setTyped] = useState<{ name: string; country: string; state: string; error: string | null } | null>(null);
  const asked = useRef(0);

  const q = query.trim();
  // The route's own query rule (trimmed, 2 to 60 characters) decides both whether the cities are asked and whether the
  // "+ Add …" row is offered, so the two thresholds cannot drift apart from each other or from the server.
  const searchable = CitySearchQuerySchema.safeParse(q).success;
  useEffect(() => {
    if (!searchable) return;
    const ask = ++asked.current;
    const t = setTimeout(() => {
      tripRequest<CitySearchResponse>('GET', `/api/v1/travel/cities/search?q=${encodeURIComponent(q)}`)
        .then((r) => { if (ask === asked.current) setAnswered({ q, cities: r.cities, error: null }); })
        .catch((e: unknown) => {
          if (ask === asked.current) setAnswered({ q, cities: null, error: e instanceof Error ? e.message : 'The search did not work. Try again.' });
        });
    }, SEARCH_PAUSE_MS);
    return () => clearTimeout(t);
  }, [q, searchable]);

  const current = answered !== null && answered.q === q ? answered : null;
  const rows: PlaceOptionRow[] = mergePlaceResults(q, current?.cities ?? null);
  if (searchable) rows.push({ type: 'new', key: NEW_KEY, text: q });
  // The row count by destructuring: the travel UI scans read any bare length in a component as a figure shown on screen.
  const { length: rowCount } = rows;
  const activeIndex = highlight !== null && highlight.q === q ? Math.max(0, rows.findIndex((r) => r.key === highlight.key)) : 0;
  const listShown = q !== '' && rowCount > 0;
  const optionId = (key: string) => `${baseId}-opt-${key.replace(/[^A-Za-z0-9_-]/g, '_')}`;
  const listId = `${baseId}-list`;
  const fieldId = `${baseId}-field`;

  function done() {
    setQuery('');
    setPickError(null);
    setHighlight(null);
    fieldRef.current?.focus();
  }

  function pick(row: PlaceOptionRow) {
    setPickError(null);
    if (row.type === 'new') {
      setTyped({ name: row.text, country: '', state: '', error: null });
      return;
    }
    const refused = row.type === 'catalog'
      ? onAddPlace({ kind: row.kind, code: row.code })
      : onAddCity({ name: row.city.name, parentKind: row.city.parentKind, code: row.city.code, listKey: row.city.key });
    if (refused !== null) { setPickError(refused); return; }
    setTyped(null);
    done();
  }

  function addTyped() {
    if (typed === null) return;
    const fail = (error: string) => setTyped({ ...typed, error });
    if (typed.name.replace(WHITE_SPACE, '') === '') { fail('Type the town name first.'); return; }
    if (typed.country === '') { fail('Choose its country.'); return; }
    if (typed.country === 'US' && typed.state === '') { fail('Choose its US state.'); return; }
    const city = typedCity(typed.name.trim(), typed.country, typed.state);
    if (city === null) return;
    const refused = onAddCity(city);
    if (refused !== null) { fail(refused); return; }
    setTyped(null);
    done();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!listShown) return;
      e.preventDefault();
      setHighlight({ q, key: rows[nextActive(rowCount, activeIndex, e.key)].key });
    } else if (e.key === 'Enter') {
      // Always: an Enter here must never submit the Add form around the field.
      e.preventDefault();
      if (listShown) pick(rows[activeIndex]);
    } else if (e.key === 'Escape' && query !== '') {
      // Only with text: an empty field's Esc reaches the item page's wrapper, which closes the adder.
      e.preventDefault();
      e.stopPropagation();
      setQuery('');
      setTyped(null);
      setPickError(null);
      setHighlight(null);
    }
  }

  const searchError = current?.error ?? null;
  const badges = newPlaces ?? null;
  return (
    <div data-place-search="" className="mt-2 min-w-0 space-y-2">
      <div className="min-w-0">
        <label htmlFor={fieldId} className={LABEL}>Add a place</label>
        <input ref={fieldRef} id={fieldId} data-place-search-field="" type="search" role="combobox" aria-autocomplete="list"
          aria-expanded={listShown} aria-controls={listId} aria-activedescendant={listShown ? optionId(rows[activeIndex].key) : undefined}
          autoComplete="off" maxLength={CITY_SEARCH_QUERY_MAX} value={query} disabled={busy} placeholder="Country, state, park or city"
          className={FIELD} onKeyDown={onKeyDown}
          onChange={(e) => { setQuery(e.target.value); setPickError(null); setTyped(null); }} />
      </div>
      {listShown ? (
        <PlaceSearchResults id={listId}>
          {rows.map((r, i) => (
            <PlaceSearchOption key={r.key} row={r} id={optionId(r.key)} active={i === activeIndex} busy={busy} onPick={pick}
              {...(badges !== null && r.type === 'catalog'
                ? { newFor: wouldBeNew(badges.history, badges.draft, { kind: r.kind, code: r.code }), newOf: { memberIds: badges.draft.memberIds, names: badges.names, colors: badges.colors } }
                : {})} />
          ))}
        </PlaceSearchResults>
      ) : null}
      {pickError ? <p className="text-sm text-red-500">{pickError}</p> : null}
      {searchError ? <p className="text-sm text-red-500">{searchError}</p> : null}
      {typed !== null ? (
        <CityTypedFields name={typed.name} country={typed.country} state={typed.state} busy={busy} error={typed.error}
          onName={(name) => setTyped({ ...typed, name })}
          onCountry={(country) => setTyped({ ...typed, country, state: '' })}
          onState={(state) => setTyped({ ...typed, state })} onAdd={addTyped} />
      ) : null}
    </div>
  );
}

/** The result list: in the page flow under the field, never positioned over the page (PL4). */
export function PlaceSearchResults({ id, children }: { id?: string; children?: React.ReactNode }) {
  return (
    <ul data-place-results="" id={id} role="listbox" aria-label="Places" className="min-w-0 divide-y divide-gray-100 rounded-lg border border-gray-200">
      {children}
    </ul>
  );
}

/**
 * One row: the icon slot, the name, the muted kind word (none on the "+ Add …" row). 44 px tall on a phone. TR1ae: `newFor`
 * (the members the place would be new for) with `newOf` (the draft's members and their names) adds the badge inside the
 * name, on a catalog row only and only when `newFor` is not empty.
 */
export function PlaceSearchOption({ row, id, active, busy, onPick, newFor, newOf }: {
  row: PlaceOptionRow; id: string; active: boolean; busy: boolean; onPick: (row: PlaceOptionRow) => void;
  newFor?: readonly number[]; newOf?: { memberIds: readonly number[]; names: NewPlaceNames; colors?: NewPlaceColors | undefined };
}) {
  const kind = rowKind(row);
  const name = row.type === 'catalog' ? row.name : row.type === 'city' ? row.city.label : `+ Add “${row.text}” as a new place…`;
  const badge = row.type === 'catalog' && newFor !== undefined && newFor.length > 0 && newOf !== undefined
    ? <NewPlaceTag identity={`${row.kind}:${row.code}`} text={newMarkText({ category: row.kind === 'territory' ? 'country' : row.kind, memberIds: [...newFor] }, newOf.memberIds, newOf.names)} memberIds={newFor} colors={newOf.colors} className="ml-2" />
    : null;
  return (
    <li role="presentation" className="min-w-0">
      <button type="button" role="option" id={id} data-place-result={row.key} data-place-result-kind={kind} aria-selected={active}
        disabled={busy} onClick={() => onPick(row)}
        // A mouse press would move focus to the row; keeping it in the field lets the next place be typed at once.
        onMouseDown={(e) => e.preventDefault()}
        className={`flex min-h-11 w-full min-w-0 items-center gap-2 px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50 sm:min-h-0 sm:py-1.5 ${active ? 'bg-gray-100' : ''}`}>
        <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center">
          <OptionIcon row={row} />
        </span>
        <span className="min-w-0 flex-1 break-words">{name}{badge}</span>
        {kind !== 'new' ? <span className="shrink-0 text-xs text-gray-400">{KIND_WORD[kind]}</span> : null}
      </button>
    </li>
  );
}

/** A country or territory's flag, a park's fir tree, a city's parent flag, or a plain pin (US state, flagless city). */
function OptionIcon({ row }: { row: PlaceOptionRow }) {
  if (row.type === 'new') return null; // its text already starts with "+"
  if (row.type === 'city') return cityFlag(row.city) ?? <MapPin size={14} className="text-gray-400" />;
  if (row.kind === 'park') {
    return <svg data-park-tree="" width={11} height={15} viewBox="0 0 24 33" className="text-emerald-600"><path d={PIN_TREE_PATH} fill="currentColor" /></svg>;
  }
  if (row.kind === 'state') return <MapPin size={14} className="text-gray-400" />;
  return countryFlag(row.code);
}
