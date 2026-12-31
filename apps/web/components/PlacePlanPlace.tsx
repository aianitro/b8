'use client';

// Place plans (PL2a) — the "where" part of a place form: either a place from the catalog, as PL2 had
// it, or a typed place name with the country or US state it is in (SPEC.md Q11). It was split out of
// the old plan form (removed in TV1d with the old place model) so that form stayed about the date, the
// members and saving; today the travel item form (`TripItemForm`) owns the state and this draws it.
//
// TWO MODES, ONE PAIR OF SELECTS. "From the list" shows Kind (Country, US state, National park) and Place.
// TERRITORIES SIT IN THE COUNTRY LIST (owner 2026-12-30, supersedes PL5 R10's separate Territory kind): the chips count
// a territory as a country, so French Polynesia is looked for under Country. The list merges the countries and the
// territories by name; a territory's value is `t:<CODE>` (as in the city picker's parent choice, since a few territory
// codes are also US state codes), and picking one sets the kind to territory. "Type a place" shows a Place name field above the same two selects, which now name the PARENT,
// so the kind list drops National park: a park is never a parent (ITEM.md D3), and offering it would
// only lead to the route's refusal. Territory is dropped there too (PL5): a town in a territory is a City
// (the form's City mode takes a territory as its parent), never a typed place. Switching mode is the form's `onMode`, which clears the chosen place
// so a code picked in one mode never rides along into the other, and moves a park kind back to Country.
//
// THE NAME FIELD IS NEVER REWRITTEN. What the person typed stays in the field exactly (spaces and case
// included); the route's contract normalises it on the way in. It has no `maxLength`: the browser counts
// UTF-16 units, which would cut a name of emoji that the contract (counting code points) accepts. A name
// too long or with an invisible character comes back as the route's sentence, inline, like any refusal.
//
// The mode switch is the toggle pattern of the design system (active gray-900, inactive gray-100), and
// each button is 44 px tall below `sm`, like every other control on the form.

import { PLACE_COUNTRIES, PLACE_PARKS, PLACE_STATES } from '@b8/contracts/placesCatalog';
import { PLACE_TERRITORIES } from '@b8/contracts/placesTerritories';
import type { PlaceKind } from '@b8/contracts/places';
import { countryFlag } from '@/lib/places/flag';

/** Which way the place is given: a catalog entry, or a typed name inside a catalog parent. */
export type PlanPlaceMode = 'catalog' | 'typed';

const CATALOG: Record<PlaceKind, readonly { code: string; name: string }[]> = {
  country: PLACE_COUNTRIES, state: PLACE_STATES, park: PLACE_PARKS, territory: PLACE_TERRITORIES,
};
const KIND_LABEL: Record<PlaceKind, string> = { country: 'Country', state: 'US state', park: 'National park', territory: 'Territory' };
/** The kinds each mode offers. A typed place's parent is a country or a US state, never a park or a territory. */
export const KINDS_FOR_MODE: Record<PlanPlaceMode, readonly PlaceKind[]> = { catalog: ['country', 'state', 'park'], typed: ['country', 'state'] };
/** The prefix of a territory's value in the catalog Country list (see the header). */
export const TERRITORY_VALUE_PREFIX = 't:';
type Option = { value: string; kind: PlaceKind; code: string; name: string };
/** The catalog Country list: every country and every territory, by name. */
export const COUNTRY_AND_TERRITORY_OPTIONS: readonly Option[] = [
  ...PLACE_COUNTRIES.map((p) => ({ value: p.code, kind: 'country' as const, code: p.code, name: p.name })),
  ...PLACE_TERRITORIES.map((p) => ({ value: `${TERRITORY_VALUE_PREFIX}${p.code}`, kind: 'territory' as const, code: p.code, name: p.name })),
].sort((a, b) => a.name.localeCompare(b.name, 'en'));
const MODE_LABEL: Record<PlanPlaceMode, string> = { catalog: 'From the list', typed: 'Type a place' };
const FIELD = 'mt-1 w-full min-w-0 text-base sm:text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10 disabled:opacity-50';
const LABEL = 'text-xs font-medium text-gray-500';
const TOGGLE = 'min-h-11 px-3 py-1.5 text-sm rounded-lg transition-colors disabled:opacity-50 sm:min-h-0';

export default function PlacePlanPlace({ mode, kind, code, name, busy, onMode, onKind, onCode, onName }: {
  mode: PlanPlaceMode;
  kind: PlaceKind;
  code: string;
  /** The typed name exactly as typed; only shown in the typed mode. */
  name: string;
  busy: boolean;
  onMode: (mode: PlanPlaceMode) => void;
  onKind: (kind: PlaceKind) => void;
  onCode: (code: string) => void;
  onName: (name: string) => void;
}) {
  const typed = mode === 'typed';
  // The catalog Country list holds the territories too; the typed mode's parents stay countries only.
  const merged = !typed && (kind === 'country' || kind === 'territory');
  function pick(value: string) {
    if (!merged) { onCode(value); return; }
    const isTerritory = value.startsWith(TERRITORY_VALUE_PREFIX);
    onKind(isTerritory ? 'territory' : 'country');
    onCode(isTerritory ? value.replace(TERRITORY_VALUE_PREFIX, '') : value);
  }
  return (
    <>
      <div role="group" aria-label="How to give the place" className="flex flex-wrap gap-2 sm:col-span-2">
        {(['catalog', 'typed'] as const).map((m) => (
          <button key={m} type="button" data-plan-mode={m} aria-pressed={mode === m} disabled={busy} onClick={() => { if (m !== mode) onMode(m); }}
            className={`${TOGGLE} ${mode === m ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            {MODE_LABEL[m]}
          </button>
        ))}
      </div>
      {typed ? (
        <label className="block min-w-0 sm:col-span-2">
          <span className={LABEL}>Place name</span>
          <input data-plan-field="name" value={name} disabled={busy} required placeholder="Kyoto, Big Sur…" autoComplete="off" className={FIELD}
            onChange={(e) => onName(e.target.value)} />
        </label>
      ) : null}
      <label className="block min-w-0">
        <span className={LABEL}>{typed ? 'In' : 'Kind'}</span>
        <select data-plan-field="kind" value={kind === 'territory' ? 'country' : kind} disabled={busy} className={FIELD}
          onChange={(e) => { onKind(e.target.value as PlaceKind); onCode(''); }}>
          {KINDS_FOR_MODE[mode].map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
      </label>
      <label className="block min-w-0">
        <span className={LABEL}>{typed ? KIND_LABEL[kind] : 'Place'}</span>
        <select data-plan-field="place" value={merged && kind === 'territory' && code !== '' ? `${TERRITORY_VALUE_PREFIX}${code}` : code}
          disabled={busy} required className={FIELD} onChange={(e) => pick(e.target.value)}>
          <option value="">{typed ? `Choose a ${kind === 'state' ? 'state' : 'country'}` : 'Choose a place'}</option>
          {merged
            ? COUNTRY_AND_TERRITORY_OPTIONS.map((o) => { const flag = countryFlag(o.code); return <option key={o.value} value={o.value}>{flag === null ? o.name : `${flag} ${o.name}`}</option>; })
            : CATALOG[kind].map((p) => {
              const flag = kind === 'country' ? countryFlag(p.code) : null;
              return <option key={p.code} value={p.code}>{flag === null ? p.name : `${flag} ${p.name}`}</option>;
            })}
        </select>
      </label>
    </>
  );
}
