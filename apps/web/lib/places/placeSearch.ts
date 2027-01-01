// Travel (TR1ac, plan/tasks/TR1ac-one-place-search/SPEC.md R8, fixed details 1 to 4) — the one search box that adds a place
// to a travel item, as pure functions: what the typed text matches, in what order, and how many rows show. The component
// (`TripPlaceAdder`) renders exactly what these return, so a test of this file is a test of what the page lists.
//
// CATALOG ROWS ARE MATCHED HERE, IN THE BROWSER. The countries, territories, US states and parks are the contracts catalog,
// which the old pickers already put in the bundle, so matching them costs no request and starts at the first typed letter.
// CITY ROWS ARE NOT: the bundled city list stays on the server (PL4 acceptance #18), and this file only merges the rows
// the existing search route answered. It imports no city list, no geocoder, no React.
//
// MATCHING IS ON THE NAME ONLY (SPEC non-goals): the name and the query are both folded (accents removed through Unicode
// NFD, lower case, runs of spaces made one), so "curacao" finds Curaçao; punctuation stays, so "&" still has to be typed.
// The code is never matched, because "FR" would otherwise list every place whose code happens to be FR-something, and
// there is no alias list ("USA", "UK"): the owner chose plain name matching. A name that STARTS with the query is a
// strength-0 hit, a name that only CONTAINS it is strength 1.
//
// ORDER (fixed detail 3): strength 0 before strength 1; inside a strength the catalog before the cities; inside the
// catalog, countries and territories merged by name (a territory reads as a country, PL5a, and the old Country list
// sorted them the same way), then US states, then parks, each by name. City rows keep the server's order, which ranked
// them already. The cap comes last, so the rows dropped are always the lowest-ranked.

import { PLACE_COUNTRIES, PLACE_PARKS, PLACE_STATES } from '@b8/contracts/placesCatalog';
import { PLACE_TERRITORIES } from '@b8/contracts/placesTerritories';
import type { CitySearchResult } from '@b8/contracts/travelCities';

/** Result rows shown at most, catalog and cities together; the "+ Add …" row comes after and is not counted. */
export const PLACE_SEARCH_MAX_ROWS = 8;

/** The catalog kinds a row can be. A territory keeps its own kind (it is sent as one) though it reads as a country. */
export type CatalogHitKind = 'country' | 'territory' | 'state' | 'park';

/** One catalog match. `strength` 0 is a name starting with the query, 1 a name containing it elsewhere. */
export interface CatalogHit {
  key: string;
  kind: CatalogHitKind;
  code: string;
  name: string;
  strength: 0 | 1;
}

/** One row of the list: a catalog hit or a city the server answered. */
export type PlaceSearchRow =
  | (CatalogHit & { type: 'catalog' })
  | { type: 'city'; key: string; strength: 0 | 1; city: CitySearchResult };

const COMBINING_MARKS = /\p{M}/gu;
const WHITE_SPACE_RUN = /\s+/gu;

/** The text as it is compared: NFD with the combining marks removed, lower case, whitespace runs made one space, trimmed. */
export function foldForSearch(s: string): string {
  return s.normalize('NFD').replace(COMBINING_MARKS, '').toLowerCase().replace(WHITE_SPACE_RUN, ' ').trim();
}

interface Entry { key: string; kind: CatalogHitKind; code: string; name: string; folded: string }

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'en');
const entry = (kind: CatalogHitKind, p: { code: string; name: string }): Entry =>
  ({ key: `${kind}:${p.code}`, kind, code: p.code, name: p.name, folded: foldForSearch(p.name) });

// The catalog in display order, folded once. Countries and territories share one group (the "Country" word).
const CATALOG: readonly Entry[] = [
  ...[...PLACE_COUNTRIES.map((p) => entry('country', p)), ...PLACE_TERRITORIES.map((p) => entry('territory', p))].sort(byName),
  ...PLACE_STATES.map((p) => entry('state', p)).sort(byName),
  ...PLACE_PARKS.map((p) => entry('park', p)).sort(byName),
];

/** How a folded name matches a folded query: 0 starts with it, 1 contains it elsewhere, null no match. */
function strengthOf(folded: string, q: string): 0 | 1 | null {
  const at = folded.indexOf(q);
  return at === 0 ? 0 : at > 0 ? 1 : null;
}

/** Every catalog hit for the query, strength 0 first, each strength in display order. Uncapped; `[]` for a blank query. */
export function searchCatalog(query: string): CatalogHit[] {
  const q = foldForSearch(query);
  if (q === '') return [];
  const strong: CatalogHit[] = [];
  const weak: CatalogHit[] = [];
  for (const e of CATALOG) {
    const s = strengthOf(e.folded, q);
    if (s === null) continue;
    (s === 0 ? strong : weak).push({ key: e.key, kind: e.kind, code: e.code, name: e.name, strength: s });
  }
  return [...strong, ...weak];
}

/**
 * The rows to show: catalog and city rows merged by strength (catalog first inside one), capped at
 * `PLACE_SEARCH_MAX_ROWS`. `cities` is the server's answer for this very query, or null when there is none (not asked,
 * not answered yet, or failed). The "+ Add …" row is the component's, after these.
 */
export function mergePlaceResults(query: string, cities: readonly CitySearchResult[] | null): PlaceSearchRow[] {
  const q = foldForSearch(query);
  if (q === '') return [];
  const catalog = searchCatalog(query).map((h): PlaceSearchRow => ({ ...h, type: 'catalog' }));
  // A city's strength is judged on its name; the server matched on the label, so a name that does not start with the
  // query (the label did, or the label contains it) is strength 1.
  const cityRows = (cities ?? []).map((c): PlaceSearchRow =>
    ({ type: 'city', key: `city:${c.key}`, strength: foldForSearch(c.name).startsWith(q) ? 0 : 1, city: c }));
  const rows: PlaceSearchRow[] = [];
  for (const s of [0, 1] as const) {
    rows.push(...catalog.filter((r) => r.strength === s), ...cityRows.filter((r) => r.strength === s));
  }
  return rows.slice(0, PLACE_SEARCH_MAX_ROWS);
}

/** The highlighted row after an arrow key: one step, stopping at either end (no wrap); 0 for an empty list. */
export function nextActive(count: number, active: number, key: 'ArrowDown' | 'ArrowUp'): number {
  if (count <= 0) return 0;
  const next = key === 'ArrowDown' ? active + 1 : active - 1;
  return Math.min(count - 1, Math.max(0, next));
}
