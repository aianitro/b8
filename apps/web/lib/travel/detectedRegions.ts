// Travel item page (owner 2027-01-01): the countries and US states an item touches, worked out from everything it holds, for
// the strip between the head (or cover photo) and the Places box. Pure and catalog-only, so the client re-derives it at once
// after an inline edit.
//
// WHAT COUNTS. Countries: every catalog country or territory on the item, the parent country/territory of each city and of
// each older typed place, and the United States when any US state is detected (a trip to California is a trip to the US here,
// although the map does not count a US city as visiting the US, PL4 A0a). States: every catalog state on the item, the parent
// state of each city and typed place, and the one state of a single-state national park (PL7's `parkOnlyState` rule; a park
// across several states marks none). A code outside the catalog is skipped. Hidden cities (TR1am) still count: they were
// visited. Each list is sorted by name.
//
// THE US CHIP (owner 2027-01-02). A trip inside the US shows its states, not a "United States" chip beside them: the page drops
// the US unless `usFirstVisit` finds the item is someone's first US visit. That reuses the TR1ae rule (earlier Past items
// the member went on) with one change: an item that touches the US here, through a state, a US city or a single-state park,
// holds the US for the rule too. An item with the US and no state keeps the chip, since it would show nothing else.

import { isPlaceInCatalog, placeLookup } from '@b8/contracts/places';
import { travelPlaceLabel } from '@b8/contracts/travel';
import { newPlacesForDraft, type NewPlaceDraft, type NewPlaceItem } from './newPlaces';

export interface DetectedRegion { code: string; name: string }

export function detectedRegions(item: {
  places: readonly { kind: string; code: string; name?: string }[];
  cities?: readonly { parentKind: string; code: string }[];
}): { countries: DetectedRegion[]; states: DetectedRegion[] } {
  const countries = new Map<string, 'country' | 'territory'>();
  const states = new Set<string>();
  const parent = (kind: string, code: string) => {
    if (kind === 'state') states.add(code);
    else if (kind === 'country' || kind === 'territory') countries.set(code, kind);
  };
  for (const p of item.places) {
    if (p.kind === 'park') {
      if (p.name !== undefined) continue;
      const park = placeLookup('park', p.code);
      const only = park !== undefined && park.states.length === 1 ? park.states[0] : undefined;
      if (only !== undefined) states.add(only);
    } else parent(p.kind, p.code);
  }
  for (const c of item.cities ?? []) parent(c.parentKind, c.code);
  const stateList = named([...states].filter((s) => isPlaceInCatalog('state', s)).map((code) => ({ kind: 'state', code })));
  if (stateList.length > 0 && !countries.has('US')) countries.set('US', 'country');
  const countryList = named([...countries].filter(([code, kind]) => isPlaceInCatalog(kind, code)).map(([code, kind]) => ({ kind, code })));
  return { countries: countryList, states: stateList };
}

/** The item with the United States added as a held country when it touches the US through a state. */
function withUs<T extends { places: readonly { kind: string; code: string; name?: string }[]; cities?: readonly { parentKind: string; code: string }[] }>(item: T): T {
  const touches = detectedRegions(item).countries.some((c) => c.code === 'US');
  if (!touches || item.places.some((p) => p.kind === 'country' && p.code === 'US' && p.name === undefined)) return item;
  return { ...item, places: [...item.places, { kind: 'country', code: 'US' }] };
}

/** The members (ascending) for whom the draft is their first US visit, or `[]`; a `null` history is unknown, so `[]`. */
export function usFirstVisit(history: readonly NewPlaceItem[] | null, draft: NewPlaceDraft): number[] {
  if (history === null) return [];
  const mark = newPlacesForDraft(history.map(withUs), withUs(draft)).find((m) => m.kind === 'country' && m.code === 'US');
  return mark === undefined ? [] : mark.memberIds;
}

/** The item with every detected US state added as a held state, so a single-state park's state counts for the rule too. */
function withStates<T extends { places: readonly { kind: string; code: string; name?: string }[]; cities?: readonly { parentKind: string; code: string }[] }>(item: T): T {
  const held = new Set(item.places.filter((p) => p.kind === 'state' && p.name === undefined).map((p) => p.code));
  const extra = detectedRegions(item).states.filter((s) => !held.has(s.code)).map((s) => ({ kind: 'state' as const, code: s.code }));
  return extra.length === 0 ? item : { ...item, places: [...item.places, ...extra] };
}

/**
 * The strip's New chips (owner 2027-01-02): per detected state code, the members (ascending) it is a first visit for, by the
 * TR1ae rule with every item holding the states it touches (cities, typed places, single-state parks). `null` history: none.
 */
export function newStatesForStrip(history: readonly NewPlaceItem[] | null, draft: NewPlaceDraft): Map<string, number[]> {
  const out = new Map<string, number[]>();
  if (history === null) return out;
  for (const m of newPlacesForDraft(history.map(withStates), withStates(draft))) if (m.kind === 'state') out.set(m.code, m.memberIds);
  return out;
}

/** The regions the strip shows: the US chip goes when states are shown, unless it is someone's first US visit. */
export function stripRegions(regions: { countries: DetectedRegion[]; states: DetectedRegion[] }, usIsNew: boolean): { countries: DetectedRegion[]; states: DetectedRegion[] } {
  if (usIsNew || regions.states.length === 0) return regions;
  return { countries: regions.countries.filter((c) => c.code !== 'US'), states: regions.states };
}

function named(keys: { kind: string; code: string }[]): DetectedRegion[] {
  const out: DetectedRegion[] = [];
  for (const k of keys) {
    const name = travelPlaceLabel(k as Parameters<typeof travelPlaceLabel>[0]);
    if (name !== null) out.push({ code: k.code, name });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
