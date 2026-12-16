// Places (PL1) — the shape of a generated map module (`mapWorld.ts`, `mapUs.ts`). Types only, so the
// generator (`scripts/buildPlacesMap.mjs`) and the page agree on one shape without either importing
// the other's code.

import type { PlaceMapView } from '@b8/contracts/places';

/** A projection's scale and translate, exactly as the generator fitted them to the map box. */
export interface ProjectionParams {
  scale: number;
  translate: [number, number];
}

export interface PlaceMapGeometry {
  view: PlaceMapView;
  width: number;
  height: number;
  viewBox: string;
  projection: ProjectionParams;
  /** Projected SVG path text keyed by catalog code (ISO alpha-2 for the world, USPS for the US). */
  outlines: Record<string, string>;
  /** World only: land the Countries catalog does not list, as one unkeyed path. */
  otherLand?: string;
}
