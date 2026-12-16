// Places (PL1) — the page's two URL parameters, resolved. A page has nobody to refuse a bad value to,
// so an absent, empty, repeated or unknown `map` falls back to `world` and an unknown `bucket` to
// `countries` (SPEC.md S12); this never throws.

import { PLACE_BUCKETS, PLACE_MAP_VIEWS, type PlaceBucketKey, type PlaceKind, type PlaceMapView } from '@b8/contracts/places';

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

/** The page URL for a view, so the map switch keeps the bucket and the tabs keep the map. */
export function placesHref(view: { map: PlaceMapView; bucket: PlaceBucketKey }): string {
  return `/places?map=${view.map}&bucket=${view.bucket}`;
}
