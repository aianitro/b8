// The /travel map switch remembered per browser (owner 2026-12-31): clicking World or US writes this cookie, and the
// Travel page uses it when its URL carries no `map`, so the sidebar's plain /travel opens on the last map chosen. A
// cookie, not localStorage, so the server draws the right map on the first paint with no flash of the other one.
// An explicit `map` in the URL always wins; an unknown cookie value is ignored (World).

import { PLACE_MAP_VIEWS, type PlaceMapView } from '@b8/contracts/places';

export const MAP_PREF_COOKIE = 'b8_travel_map';

/** The remembered map, or `undefined` when the cookie is absent or not one of the views. */
export function mapPref(raw: string | undefined): PlaceMapView | undefined {
  return PLACE_MAP_VIEWS.find((v) => v === raw);
}

/** Remembers `map` in this browser for a year. Client only. */
export function rememberMap(map: PlaceMapView): void {
  try {
    document.cookie = `${MAP_PREF_COOKIE}=${map}; Path=/; Max-Age=31536000; SameSite=Lax`;
  } catch { /* cookies blocked: the switch still navigates */ }
}
