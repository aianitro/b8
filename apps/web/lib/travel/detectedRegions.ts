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

import { isPlaceInCatalog, placeLookup } from '@b8/contracts/places';
import { travelPlaceLabel } from '@b8/contracts/travel';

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

function named(keys: { kind: string; code: string }[]): DetectedRegion[] {
  const out: DetectedRegion[] = [];
  for (const k of keys) {
    const name = travelPlaceLabel(k as Parameters<typeof travelPlaceLabel>[0]);
    if (name !== null) out.push({ code: k.code, name });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
