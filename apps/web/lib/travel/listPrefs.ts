// The /travel filter bar remembered per browser (owner 2026-12-31), as the map switch is (`lib/places/mapPref.ts`):
// choosing a year in the Year select, or pressing the date-order icon, writes a cookie, and the Travel page reads it on
// the server so the first paint already shows the remembered year and order, with no flash of the defaults.
//
// YEAR. `b8_travel_year` holds a year or `all`. It stands in only when the URL carries no `year`; an explicit `year`
// always wins. All years is stored as `all` so choosing it is remembered too (its URL has no `year`, and without the
// value an older remembered year would come back). An unknown value is ignored (All years, the TR1j default).
//
// ORDER. `b8_travel_sort` holds the ABSOLUTE order, `newest` or `oldest`, not the icon's pressed state: the same press
// means oldest first on Past and All but latest first on Upcoming, so a remembered direction carries across tabs as
// the owner reads it. Absent, each tab keeps its served order.

export const YEAR_PREF_COOKIE = 'b8_travel_year';
export const SORT_PREF_COOKIE = 'b8_travel_sort';

export type TravelSortPref = 'newest' | 'oldest';

const MAX_AGE = 31536000;

/**
 * What the remembered year puts in the page's `year` parameter: the four digits (range-checked by `resolveTravelParams`
 * like any URL value), `null` for All years (no `year`), or `undefined` when nothing usable is remembered.
 */
export function yearPref(raw: string | undefined): string | null | undefined {
  if (raw === 'all') return null;
  return raw !== undefined && /^[0-9]{4}$/.test(raw) ? raw : undefined;
}

/** The remembered order, or `undefined` when absent or unknown. */
export function sortPref(raw: string | undefined): TravelSortPref | undefined {
  return raw === 'newest' || raw === 'oldest' ? raw : undefined;
}

function write(name: string, value: string): void {
  try {
    document.cookie = `${name}=${value}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax`;
  } catch { /* cookies blocked: the control still works for this visit */ }
}

/** Remembers the Year select's choice (`null` = All years) for a year. Client only. */
export function rememberYear(year: number | null): void {
  write(YEAR_PREF_COOKIE, year === null ? 'all' : String(year));
}

/** Remembers the list's date order for a year. Client only. */
export function rememberSort(order: TravelSortPref): void {
  write(SORT_PREF_COOKIE, order);
}
