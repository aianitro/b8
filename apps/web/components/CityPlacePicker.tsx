'use client';

// Travel cities (PL4, plan/tasks/PL4-travel-cities/SPEC.md R1, R19) — the City mode of the travel item form: a search over
// the BUNDLED city list, and a "not in the list" path for any other town. The form (`TripItemForm`) owns the list of
// cities; this draws the two ways to add one and hands each pick back through `onAdd`.
//
// THE SEARCH asks `GET /api/v1/travel/cities/search?q=` (the server holds the list; this file imports none of it, so the
// list never reaches a browser bundle, acceptance #18) once the typed text is two characters or more, a short pause after
// the last key. The results are a plain list BELOW the field, in the page's flow, never a hover menu: each row is a button
// at least 44 px tall on a phone, showing the parent's flag and the label ('Springfield, Illinois'), so two cities with one
// name are told apart by their state or country. A pick sends the bundled key, never coordinates.
//
// NOT IN THE LIST. A typed name and a country; choosing United States swaps in a US state choice, because a US town's parent
// is its state (a US city with only a country parent is impossible to pick, and the route refuses it anyway). Such a town
// is looked up once, on the server, when the item is saved; if that fails it is saved anyway and pinned on its state or
// country, which the item page then says.
//
// Every field is `text-base sm:text-sm` (16 px on a phone, so iOS does not zoom), every button `min-h-11` on a phone, and
// every row wraps inside its box (`min-w-0`, `break-words`), so nothing pushes a 390 px page sideways.

import { useEffect, useRef, useState } from 'react';
import { PLACE_COUNTRIES, PLACE_STATES } from '@b8/contracts/placesCatalog';
import { CITY_SEARCH_QUERY_MAX, CITY_SEARCH_QUERY_MIN, type CitySearchResponse, type CitySearchResult } from '@b8/contracts/travelCities';
import { tripRequest } from '@/lib/tripsClient';
import { countryFlag } from '@/lib/places/flag';
import { cityFlag, type FormCity } from '@/lib/travel/travelPage';

const FIELD = 'mt-1 w-full min-w-0 text-base sm:text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50';
const LABEL = 'text-xs font-medium text-gray-500';
/** Any Unicode whitespace, so a name of only invisible spaces counts as blank. */
const WHITE_SPACE = new RegExp('\\p{White_Space}', 'gu');
/** The pause after the last key before the search is asked. */
const SEARCH_PAUSE_MS = 250;

export default function CityPlacePicker({ busy, onAdd }: {
  busy: boolean;
  /** A pick: true when the form took it, false when it refused (a city already on the item); the picker then keeps it. */
  onAdd: (city: FormCity) => boolean;
}) {
  const [query, setQuery] = useState('');
  // The last answer, with the query it answered: it is shown only while the field still holds that query, so a stale
  // answer never stands under a newer query and the effect below never has to clear state synchronously.
  const [answered, setAnswered] = useState<{ q: string; cities: CitySearchResult[] | null; error: string | null } | null>(null);
  const [typed, setTyped] = useState(false);
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  const [state, setState] = useState('');
  const [typedError, setTypedError] = useState<string | null>(null);
  const asked = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < CITY_SEARCH_QUERY_MIN || q.length > CITY_SEARCH_QUERY_MAX) return;
    const ask = ++asked.current;
    const t = setTimeout(() => {
      tripRequest<CitySearchResponse>('GET', `/api/v1/travel/cities/search?q=${encodeURIComponent(q)}`)
        .then((r) => { if (ask === asked.current) setAnswered({ q, cities: r.cities, error: null }); })
        .catch((e: unknown) => {
          if (ask === asked.current) setAnswered({ q, cities: null, error: e instanceof Error ? e.message : 'The search did not work. Try again.' });
        });
    }, SEARCH_PAUSE_MS);
    return () => clearTimeout(t);
  }, [query]);

  function pick(r: CitySearchResult) {
    if (onAdd({ name: r.name, parentKind: r.parentKind, code: r.code, listKey: r.key })) {
      setQuery('');
    }
  }

  const current = answered !== null && answered.q === query.trim() ? answered : null;
  const results = current?.cities ?? null;
  const searchError = current?.error ?? null;

  function addTyped() {
    setTypedError(null);
    if (name.replace(WHITE_SPACE, '') === '') { setTypedError('Type the town name first.'); return; }
    if (country === '') { setTypedError('Choose its country.'); return; }
    if (country === 'US' && state === '') { setTypedError('Choose its US state.'); return; }
    const city: FormCity = country === 'US'
      ? { name: name.trim(), parentKind: 'state', code: state }
      : { name: name.trim(), parentKind: 'country', code: country };
    if (onAdd(city)) { setName(''); setState(''); }
  }

  return (
    <div data-city-picker="" className="min-w-0 space-y-2 sm:col-span-2">
      <label className="block min-w-0">
        <span className={LABEL}>Find a city</span>
        <input data-city-field="search" value={query} disabled={busy} placeholder="Type at least two letters" autoComplete="off"
          type="search" maxLength={CITY_SEARCH_QUERY_MAX} className={FIELD} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {searchError ? <p className="text-sm text-red-500">{searchError}</p> : null}
      {results !== null ? <CityResults results={results} busy={busy} onPick={pick} /> : null}

      <button type="button" data-city-typed-toggle="" aria-expanded={typed} disabled={busy} onClick={() => { setTyped(!typed); setTypedError(null); }}
        className="min-h-11 text-xs text-gray-500 underline-offset-2 hover:text-gray-800 hover:underline disabled:opacity-50 sm:min-h-0">
        {typed ? 'Hide the town fields' : 'Not in the list? Type the town'}
      </button>
      {typed ? (
        <CityTypedFields name={name} country={country} state={state} busy={busy} error={typedError}
          onName={setName} onCountry={(c) => { setCountry(c); setState(''); }} onState={setState} onAdd={addTyped} />
      ) : null}
    </div>
  );
}

/** The search results: an in-flow list below the field (never a hover menu), one 44 px row per city on a phone. */
export function CityResults({ results, busy, onPick }: { results: readonly CitySearchResult[]; busy: boolean; onPick: (r: CitySearchResult) => void }) {
  if (results.length === 0) {
    return <p data-city-results="" data-city-none="" className="text-xs text-gray-500">No city in the list matches. Add it below as not in the list.</p>;
  }
  return (
    <ul data-city-results="" className="min-w-0 divide-y divide-gray-100 rounded-lg border border-gray-200">
      {results.map((r) => (
        <li key={r.key} className="min-w-0">
          <button type="button" data-city-result={r.key} disabled={busy} onClick={() => onPick(r)}
            className="flex min-h-11 w-full min-w-0 items-center gap-2 px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50 sm:min-h-0">
            {cityFlag(r) !== null ? <span aria-hidden="true">{cityFlag(r)}</span> : null}
            <span className="min-w-0 break-words">{r.label}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * The "not in the list" fields: a town name and a country; the US state choice appears only when the country is the United
 * States, and then it is the parent (a US town is never sent with a country parent).
 */
export function CityTypedFields({ name, country, state, busy, error, onName, onCountry, onState, onAdd }: {
  name: string; country: string; state: string; busy: boolean; error: string | null;
  onName: (v: string) => void; onCountry: (v: string) => void; onState: (v: string) => void; onAdd: () => void;
}) {
  return (
    <div data-city-typed="" className="grid min-w-0 gap-3 sm:grid-cols-2">
      <label className="block min-w-0 sm:col-span-2">
        <span className={LABEL}>Town name</span>
        <input data-city-field="name" value={name} disabled={busy} autoComplete="off" placeholder="Zqtown" className={FIELD}
          onChange={(e) => onName(e.target.value)} />
      </label>
      <label className="block min-w-0">
        <span className={LABEL}>Country</span>
        <select data-city-field="country" value={country} disabled={busy} className={FIELD} onChange={(e) => onCountry(e.target.value)}>
          <option value="">Choose a country</option>
          {PLACE_COUNTRIES.map((c) => {
            const flag = countryFlag(c.code);
            return <option key={c.code} value={c.code}>{flag === null ? c.name : `${flag} ${c.name}`}</option>;
          })}
        </select>
      </label>
      {country === 'US' ? (
        <label className="block min-w-0">
          <span className={LABEL}>US state</span>
          <select data-city-field="state" value={state} disabled={busy} className={FIELD} onChange={(e) => onState(e.target.value)}>
            <option value="">Choose a state</option>
            {PLACE_STATES.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
          </select>
        </label>
      ) : null}
      <div className="sm:col-span-2">
        <button type="button" data-city-add-typed="" disabled={busy} onClick={onAdd}
          className="min-h-11 rounded-lg border border-gray-200 px-3 text-sm text-gray-600 hover:border-gray-300 hover:text-gray-800 disabled:opacity-50 sm:min-h-0 sm:py-1.5">
          Add town
        </button>
        <p className="mt-1 text-xs text-gray-400">Its place on the map is looked up once when you save.</p>
      </div>
      {error ? <p className="text-sm text-red-500 sm:col-span-2">{error}</p> : null}
    </div>
  );
}
