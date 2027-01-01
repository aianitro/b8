'use client';

// Travel cities (PL4, plan/tasks/PL4-travel-cities/SPEC.md R1, R19; TR1ac, plan/tasks/TR1ac-one-place-search/SPEC.md R5, R7)
// — the typed-town path of a travel item's places: a town that is not in the bundled list, given by name and parent.
//
// TR1ac MOVED THE SEARCH OUT. The bundled-city search that used to live here is now part of the one "Add a place" field
// (`TripPlaceAdder`), which lists catalog places and bundled cities together and ends with a "+ Add … as a new place" row.
// That row opens the fields below, unchanged: their markup is pinned by hash (territoryUi PL5-U10), so the typed path reads
// and behaves exactly as it did. What stays here is what that path needs: the fields, the parent value rules (`typedCity`)
// and the territory parent list.
//
// NOT IN THE LIST. A typed name and a country; choosing United States swaps in a US state choice, because a US town's parent
// is its state (a US city with only a country parent is impossible to pick, and the route refuses it anyway). Such a town
// is looked up once, on the server, when the item is saved; if that fails it is saved anyway and pinned on its state or
// country, which the item page then says.
//
// TERRITORIES (PL5, plan/tasks/PL5-travel-territories/SPEC.md R10). A town in a territory (Papeete, San Juan) has the
// territory as its parent. The search needs nothing new: the server's list holds those cities, labelled with the
// territory's name. In the typed path the parent choice lists the territories as a third group, after the countries (and
// the US state choice that the United States opens), as an `<optgroup>` whose values are `t:<CODE>`: a territory code
// never equals a country code, but the prefix keeps the two kinds apart in the one select without relying on that, and
// leaves every country option exactly as it was.
//
// ANTARCTICA (PL6) is a territory but not a city parent: no town in the data, no geocoder country code. The group is the
// catalog filtered by the contract's own typed-town schema, so the rule lives once, in `travelCities.ts`, and the picker
// cannot offer a parent the route would refuse.
//
// Every field is `text-base sm:text-sm` (16 px on a phone, so iOS does not zoom) and every button `min-h-11` on a phone,
// so nothing pushes a 390 px page sideways.

import { PLACE_COUNTRIES, PLACE_STATES } from '@b8/contracts/placesCatalog';
import { PLACE_TERRITORIES } from '@b8/contracts/placesTerritories';
import { TripCityTypedRequestSchema } from '@b8/contracts/travelCities';
import { countryFlag } from '@/lib/places/flag';
import type { FormCity } from '@/lib/travel/travelPage';

const FIELD = 'mt-1 w-full min-w-0 text-base sm:text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50';
const LABEL = 'text-xs font-medium text-gray-500';
/** The prefix of a territory's value in the parent choice (see the header). */
export const TERRITORY_PARENT_PREFIX = 't:';
/**
 * The territories offered as a typed town's parent: those the contract accepts as one, asked with a stand-in name (see the
 * header; PL6 leaves Antarctica out). Computed once, in catalog order.
 */
/** The typed town's country choices: the United States first (most towns the owner types are there), then the rest in catalog order. */
export const CITY_PARENT_COUNTRIES = [
  ...PLACE_COUNTRIES.filter((c) => c.code === 'US'),
  ...PLACE_COUNTRIES.filter((c) => c.code !== 'US'),
];
export const CITY_PARENT_TERRITORIES = PLACE_TERRITORIES.filter(
  (t) => TripCityTypedRequestSchema.safeParse({ parentKind: 'territory', code: t.code, name: 'Town' }).success,
);

/**
 * The typed town as the form holds it, from the parent choice's value: a US state when the country is the United States,
 * a territory for a `t:` value, else a country. Null while a needed choice is missing.
 */
export function typedCity(name: string, country: string, state: string): FormCity | null {
  if (country.startsWith(TERRITORY_PARENT_PREFIX)) return { name, parentKind: 'territory', code: country.slice(TERRITORY_PARENT_PREFIX.length) };
  if (country === 'US') return state === '' ? null : { name, parentKind: 'state', code: state };
  return country === '' ? null : { name, parentKind: 'country', code: country };
}

/**
 * The "not in the list" fields: a town name and a country or (PL5) a territory; the US state choice appears only when the country is the United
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
          {CITY_PARENT_COUNTRIES.map((c) => {
            const flag = countryFlag(c.code);
            return <option key={c.code} value={c.code}>{flag === null ? c.name : `${flag} ${c.name}`}</option>;
          })}
          <optgroup label="Territories" data-city-territories="">
            {CITY_PARENT_TERRITORIES.map((t) => {
              const flag = countryFlag(t.code);
              return <option key={t.code} value={`${TERRITORY_PARENT_PREFIX}${t.code}`}>{flag === null ? t.name : `${flag} ${t.name}`}</option>;
            })}
          </optgroup>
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
