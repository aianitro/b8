// Places (PL1) — the page's two URL parameters, resolved. A page has nobody to refuse a bad value to,
// so an absent, empty, repeated or unknown `map` falls back to `world` and an unknown `bucket` to
// `countries` (SPEC.md S12); this never throws.
//
// PL1a adds a third, `who`: the member the map is focused on. It is resolved apart from the other two
// (`resolveWho`), against the members the page has just loaded, so `resolvePlacesParams` keeps its
// shape and a `who` naming nobody (malformed, repeated, or a member since deleted) is Everyone rather
// than an error. Only a resolved id is ever written back into a link, so junk in the URL does not
// travel from one view to the next.

import { PLACE_BUCKETS, PLACE_MAP_VIEWS, PlaceIdSchema, type PlaceBucketKey, type PlaceKind, type PlaceMapView } from '@b8/contracts/places';

export type PlacesSearchParams = Record<string, string | string[] | undefined>;

export interface PlacesView {
  map: PlaceMapView;
  bucket: PlaceBucketKey;
  /** The kind the bucket lists. */
  kind: PlaceKind;
}

/** The view a URL asks for, with the defaults standing in for anything that is not a known value. */
export function resolvePlacesParams(params: PlacesSearchParams | undefined): PlacesView {
  const map = PLACE_MAP_VIEWS.find((v) => v === params?.map) ?? 'world';
  const bucket = PLACE_BUCKETS.find((b) => b.key === params?.bucket) ?? PLACE_BUCKETS[0];
  return { map, bucket: bucket.key, kind: bucket.kind };
}

/**
 * The member the URL focuses the map on, or `null` for Everyone. Only a single `who` that is a path-id
 * shaped decimal (`PlaceIdSchema`: no sign, no leading zero, no fraction or exponent, no spaces,
 * within int4) AND the id of a current member counts; anything else, including a repeated `who`, is
 * Everyone. `Number()` or `parseInt` alone would let ` 2`, `2abc` or `1e1` through. Never throws.
 */
export function resolveWho(params: PlacesSearchParams | undefined, memberIds: readonly number[]): number | null {
  const raw = params?.who;
  if (typeof raw !== 'string') return null;
  const parsed = PlaceIdSchema.safeParse(raw);
  return parsed.success && memberIds.includes(parsed.data) ? parsed.data : null;
}

/**
 * The page URL for a view, so the map switch keeps the tab and the chips keep the map. A focused member is carried as the
 * last parameter.
 *
 * TV1b (SPEC-TV1b.md Q15): the map now lives on the Travel page, so this builds `/travel?…` (old `/places?…` links
 * redirect there). The bucket lists are gone with the visited checklist (D3), so `bucket` is accepted for the old callers
 * and not written into the URL: the Travel page ignores it. The Travel tab and the roll-up year ride along when given,
 * in the order map, tab, year, who.
 *
 * TR1j: the year is also the lists' filter, and `null` is All years, which writes no `year` at all (an integer is the
 * only thing written, so `null`, `NaN` or `undefined` can never become `year=null` in a link).
 */
export function placesHref(view: { map: PlaceMapView; bucket?: PlaceBucketKey; who?: number | null; tab?: 'upcoming' | 'ongoing' | 'past' | 'all'; year?: number | null }): string {
  let href = `/travel?map=${view.map}`;
  if (view.tab !== undefined) href += `&tab=${view.tab}`;
  if (typeof view.year === 'number' && Number.isInteger(view.year)) href += `&year=${view.year}`;
  return typeof view.who === 'number' && Number.isInteger(view.who) && view.who > 0 ? `${href}&who=${view.who}` : href;
}
