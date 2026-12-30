// Places (PL1) — which household member has visited which country, US state and US national park,
// drawn on a bundled map. The endpoints, stated once (all under /api/v1; the envelope is
// `apiResponseSchema(...)` from envelope.ts, and every schema named "...ResponseSchema" below is the
// schema of its `data`):
//
//   PATCH  /places/members/[id]                          PlaceMemberPatchRequestSchema → PlaceMemberPatchResponse
//
// TV1d: the old place model (place_visits, place_plans) and its routes `GET /places`, `PUT|DELETE /places/visits/...` and
// `/places/plans/...` are gone; every visit and plan is a travel item now (travel.ts, trips.ts). What stays here is the catalog
// vocabulary (kinds, codes, lookups), the map views, the pin palette and the member pin-colour PATCH.
//
// Ids in a path are validated by `PlaceIdSchema` and the kind by `PlaceKindSchema`. Error codes are `INVALID_INPUT` (400) and
// `NOT_FOUND` (404) only, besides the platform's 401 and 403 `INSUFFICIENT_SCOPE`.
//
// WHO RECEIVES THESE SHAPES: both b8 users, as peers; pin colours are household data and either user may edit any member's. No
// `userId` appears in any payload: the member strip must not reveal which member is which login.
//
// A VISIT shape (`PlaceVisit`) is the fact the map draws: `year` is the year of FIRST visit (a whole number), or `null`
// meaning "visited, year unknown". It is never 0.
//
// COUNTS are integers computed by the server, so a member with no visits has `0` in every key (a real count, never null);
// `territories` (PL5) counts distinct visited territories (placesTerritories.ts: a kind of its own, never counted as a country),
// and `cities` (PL4) counts distinct visited cities (see travelCities.ts and travel.ts).
//
// ORDER. `members` are in `id` ascending order.
//
// PIN COLOUR is one of 8 palette KEYS, never a hex, so the hex values can change for contrast without
// touching stored data. Keys are never removed. Colours are unique per member through the API only.
//
// Request and count SCHEMAS are strict objects (the three response shapes are plain types now), the trips precedent: an extra key is exactly the key that must be refused.
//
// Layering as trips.ts: `zod` and the sibling catalog module only. No `next/*`, no `pg`, no `lib/**`.

import { z } from 'zod';
import { PLACE_COUNTRIES, PLACE_PARKS, PLACE_STATES } from './placesCatalog';
import type { PlaceCountry, PlacePark, PlaceState } from './placesCatalog';
import { PLACE_TERRITORIES } from './placesTerritories';
import type { PlaceTerritory } from './placesTerritories';

// ─── Constants ───────────────────────────────────────────────────────────────────────────────

/**
 * The four things a visit can name. Also the order `visits` is sorted in. PL5 APPENDED `territory`: the relative order of the
 * first three must never change, several sorts compare `indexOf`, so a territory sorts last.
 */
export const PLACE_KINDS = ['country', 'state', 'park', 'territory'] as const;
export const PlaceKindSchema = z.enum(PLACE_KINDS);
export type PlaceKind = z.infer<typeof PlaceKindSchema>;

/** The page's three buckets, each with the kind it lists. The key is the `?bucket=` URL value. */
export const PLACE_BUCKETS = [
  { key: 'countries', kind: 'country' },
  { key: 'states', kind: 'state' },
  { key: 'parks', kind: 'park' },
] as const;
export type PlaceBucketKey = (typeof PLACE_BUCKETS)[number]['key'];

/** The `?map=` URL values. */
export const PLACE_MAP_VIEWS = ['world', 'us'] as const;
export type PlaceMapView = (typeof PLACE_MAP_VIEWS)[number];

/** Catalog sizes; the arrays in `placesCatalog.ts` must have exactly these lengths (test PL1-C1). */
export const PLACE_COUNTRY_COUNT = 195;
export const PLACE_STATE_COUNT = 51;
export const PLACE_PARK_COUNT = 63;
/** PL5: the territories catalog. Never derived from a combined list: PLACE_COUNTRY_COUNT stays 195. */
export const PLACE_TERRITORY_COUNT = PLACE_TERRITORIES.length;

/** The map's land fill and the page background, which every pin fill must contrast with. */
export const PLACE_MAP_LAND_FILL = '#e5e7eb';
export const PLACE_MAP_PAGE_BACKGROUND = '#ffffff';

/**
 * The 8 pin colour keys, in the order existing members receive them (lowest id first) and the order
 * the database trigger picks a free one. Never remove or reorder a key.
 */
const PIN_PALETTE_KEYS = ['blue', 'orange', 'green', 'violet', 'red', 'teal', 'gold', 'pink'] as const;
export const PinColorSchema = z.enum(PIN_PALETTE_KEYS);
export type PinColor = z.infer<typeof PinColorSchema>;

interface PinPaletteEntry {
  key: PinColor;
  /** The English word shown in the colour select. */
  label: string;
  /** The pin fill. Chosen from the repo's Tailwind 600 to 700 range, as the UI skill forbids ad-hoc hex. */
  hex: string;
  /** The initial's colour on the fill. */
  ink: string;
}

/**
 * Contrast and distance, computed by hand with the WCAG relative-luminance formula and CIE76 (D65) and
 * to be re-checked by test PL1-U6, which is authoritative. Each fill against the land fill #e5e7eb, then
 * against #ffffff; the white ink on the fill is the same figure as the second one.
 *
 *   key     Tailwind step      hex       vs land   vs white (= ink)
 *   blue    blue-600           #2563eb   4.18      5.17
 *   orange  orange-700         #c2410c   4.18      5.18
 *   green   green-700          #15803d   4.05      5.01
 *   violet  violet-600         #7c3aed   4.60      5.70
 *   red     rose-600           #e11d48   3.79      4.70
 *   teal    teal-700           #0f766e   4.42      5.47
 *   gold    yellow-700         #a16207   3.97      4.92
 *   pink    pink-600           #db2777   3.71      4.59
 *
 * Smallest pairwise CIE76 distances: red and pink about 28, orange and gold about 30, blue and violet
 * about 34, teal and green about 35; every other pair is above 40. The smallest margin is therefore 8 over the
 * required 20. Orange-600, green-600, teal-600 and yellow-600 were rejected for falling below 3:1
 * against the land fill, and red-600 for sitting under 19 from orange-700, which is why `red` is
 * rose-600. A colour is never the only cue: every pin also carries the member's initial.
 */
export const PIN_PALETTE: readonly PinPaletteEntry[] = [
  { key: 'blue', label: 'Blue', hex: '#2563eb', ink: '#ffffff' },
  { key: 'orange', label: 'Orange', hex: '#c2410c', ink: '#ffffff' },
  { key: 'green', label: 'Green', hex: '#15803d', ink: '#ffffff' },
  { key: 'violet', label: 'Violet', hex: '#7c3aed', ink: '#ffffff' },
  { key: 'red', label: 'Red', hex: '#e11d48', ink: '#ffffff' },
  { key: 'teal', label: 'Teal', hex: '#0f766e', ink: '#ffffff' },
  { key: 'gold', label: 'Gold', hex: '#a16207', ink: '#ffffff' },
  { key: 'pink', label: 'Pink', hex: '#db2777', ink: '#ffffff' },
];

// ─── Catalog lookups ─────────────────────────────────────────────────────────────────────────

type PlaceEntryByKind = { country: PlaceCountry; state: PlaceState; park: PlacePark; territory: PlaceTerritory };

const BY_CODE: { [K in PlaceKind]: ReadonlyMap<string, PlaceEntryByKind[K]> } = {
  country: new Map(PLACE_COUNTRIES.map((e) => [e.code, e] as const)),
  state: new Map(PLACE_STATES.map((e) => [e.code, e] as const)),
  park: new Map(PLACE_PARKS.map((e) => [e.code, e] as const)),
  territory: new Map(PLACE_TERRITORIES.map((e) => [e.code, e] as const)),
};

/** The catalog entry for (kind, code), or `undefined`. Case-sensitive: `fr` is not `FR`. */
export function placeLookup<K extends PlaceKind>(kind: K, code: string): PlaceEntryByKind[K] | undefined {
  return BY_CODE[kind].get(code) as PlaceEntryByKind[K] | undefined;
}

/** Whether (kind, code) is in its catalog. Every other string, including a non-kind, is `false`. */
export function isPlaceInCatalog(kind: string, code: string): boolean {
  return (PLACE_KINDS as readonly string[]).includes(kind) && BY_CODE[kind as PlaceKind].has(code);
}

// ─── Field schemas ───────────────────────────────────────────────────────────────────────────

/** A path id: a positive decimal integer in the int4 range with no sign, no leading zero, no fraction. */
export const PlaceIdSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,9}$/, 'must be a positive whole number')
  .transform((s) => Number(s))
  .refine((n) => n <= 2147483647, 'must be a positive whole number');

// ─── Requests ────────────────────────────────────────────────────────────────────────────────

/** `PATCH /places/members/[id]`: the key is required and must be a palette key. */
export const PlaceMemberPatchRequestSchema = z.strictObject({ pinColor: PinColorSchema });

// ─── Responses ───────────────────────────────────────────────────────────────────────────────

/** One member's counts of visited places per bucket; non-negative integers, never null. */
export const PlaceCountsSchema = z.strictObject({
  countries: z.number().int().nonnegative(),
  states: z.number().int().nonnegative(),
  parks: z.number().int().nonnegative(),
  // PL5: distinct VISITED territory codes; a real 0 when none, never absent. Never part of `countries`.
  territories: z.number().int().nonnegative(),
  // PL4: distinct VISITED cities (resolved or not); a real 0 when none, never absent.
  cities: z.number().int().nonnegative(),
});

export type PlaceCounts = z.infer<typeof PlaceCountsSchema>;

/** A household member as the page shows them. No `userId`, on purpose. */
export type PlaceMember = {
  id: number;
  displayName: string;
  pinColor: PinColor;
  counts: PlaceCounts;
};

/**
 * One stored visit. `year` null = visited, year unknown; never 0. The code is expected to be in its catalog
 * (`isPlaceInCatalog`); that is checked where visits are read, not by this type.
 */
export type PlaceVisit = {
  memberId: number;
  kind: PlaceKind;
  code: string;
  year: number | null;
};

/** `PATCH` answers the member id and the colour now stored. */
export type PlaceMemberPatchResponse = {
  id: number;
  pinColor: PinColor;
};
