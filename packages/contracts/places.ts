// Places (PL1) — which household member has visited which country, US state and US national park,
// drawn on a bundled map. The endpoints, stated once (all under /api/v1; the envelope is
// `apiResponseSchema(...)` from envelope.ts, and every schema named "...ResponseSchema" below is the
// schema of its `data`):
//
//   GET    /places                                       —                          → PlacesResponseSchema
//   PUT    /places/visits/[memberId]/[kind]/[code]       PlaceVisitPutRequestSchema → PlaceVisitPutResponseSchema
//   DELETE /places/visits/[memberId]/[kind]/[code]       —                          → PlaceVisitDeleteResponseSchema
//   PATCH  /places/members/[id]                          PlaceMemberPatchRequestSchema → PlaceMemberPatchResponseSchema
//
// Ids in a path are validated by `PlaceIdSchema`, the kind by `PlaceKindSchema`, and the code by
// `PlaceCodeSchema(kind)` on a PUT (the code must be in that kind's catalog) or by
// `PlaceCodeShapeSchema(kind)` on a DELETE (shape only, so a row naming a code a later catalog dropped
// can still be cleaned up). Error codes are `INVALID_INPUT` (400) and `NOT_FOUND` (404) only, besides
// the platform's 401 and 403 `INSUFFICIENT_SCOPE`.
//
// WHO RECEIVES THESE SHAPES: both b8 users, as peers; visits and pin colours are household data and
// either user may edit any member's. A read-scope bearer token may call the GET; every write refuses
// it. No `userId` appears in any payload: the member strip must not reveal which member is which login.
//
// A VISIT. A stored row means "visited"; no row means "not visited". `year` is the year of FIRST visit,
// an integer 1900 to 2100, or `null` meaning "visited, year unknown". It is never 0. That a year is not
// later than the current year is the route's rule, judged by the database's CURRENT_DATE; the pure
// function `placeYearProblem` takes the current year as a parameter so no clock is read here.
//
// COUNTS are integers computed by the server over catalog-valid rows only, so a member with no visits
// has `0`, `0`, `0` (a real count, never null) and a stored row whose code a later catalog dropped (an
// orphan) is neither listed nor counted.
//
// ORDER. `members` are in `id` ascending order. `visits` are ordered by `memberId`, then `kind`
// (country, state, park), then `code`.
//
// PIN COLOUR is one of 8 palette KEYS, never a hex, so the hex values can change for contrast without
// touching stored data. Keys are never removed. Colours are unique per member through the API only.
//
// STRICT OBJECTS throughout, the trips precedent: an extra key is exactly the key that must be refused.
//
// Layering as trips.ts: `zod` and the sibling catalog module only. No `next/*`, no `pg`, no `lib/**`.

import { z } from 'zod';
import { PLACE_COUNTRIES, PLACE_PARKS, PLACE_STATES } from './placesCatalog';
import type { PlaceCountry, PlacePark, PlaceState } from './placesCatalog';

// ─── Constants ───────────────────────────────────────────────────────────────────────────────

/** The three things a visit can name. Also the order `visits` is sorted in. */
export const PLACE_KINDS = ['country', 'state', 'park'] as const;
export const PlaceKindSchema = z.enum(PLACE_KINDS);
export type PlaceKind = z.infer<typeof PlaceKindSchema>;

/** The page's three buckets, each with the kind it lists. The key is the `?bucket=` URL value. */
export const PLACE_BUCKETS = [
  { key: 'countries', kind: 'country' },
  { key: 'states', kind: 'state' },
  { key: 'parks', kind: 'park' },
] as const;
export type PlaceBucketKey = (typeof PLACE_BUCKETS)[number]['key'];

/** A visit's year runs from this to `PLACE_YEAR_MAX` inclusive; the current year is a tighter ceiling. */
export const PLACE_YEAR_MIN = 1900;
export const PLACE_YEAR_MAX = 2100;

/** The `?map=` URL values. */
export const PLACE_MAP_VIEWS = ['world', 'us'] as const;
export type PlaceMapView = (typeof PLACE_MAP_VIEWS)[number];

/** Catalog sizes; the arrays in `placesCatalog.ts` must have exactly these lengths (test PL1-C1). */
export const PLACE_COUNTRY_COUNT = 195;
export const PLACE_STATE_COUNT = 51;
export const PLACE_PARK_COUNT = 63;

/** The map's land fill and the page background, which every pin fill must contrast with. */
export const PLACE_MAP_LAND_FILL = '#e5e7eb';
export const PLACE_MAP_PAGE_BACKGROUND = '#ffffff';

/**
 * The 8 pin colour keys, in the order existing members receive them (lowest id first) and the order
 * the database trigger picks a free one. Never remove or reorder a key.
 */
export const PIN_PALETTE_KEYS = ['blue', 'orange', 'green', 'violet', 'red', 'teal', 'gold', 'pink'] as const;
export const PinColorSchema = z.enum(PIN_PALETTE_KEYS);
export type PinColor = z.infer<typeof PinColorSchema>;

export interface PinPaletteEntry {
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

export type PlaceEntryByKind = { country: PlaceCountry; state: PlaceState; park: PlacePark };

const BY_CODE: { [K in PlaceKind]: ReadonlyMap<string, PlaceEntryByKind[K]> } = {
  country: new Map(PLACE_COUNTRIES.map((e) => [e.code, e] as const)),
  state: new Map(PLACE_STATES.map((e) => [e.code, e] as const)),
  park: new Map(PLACE_PARKS.map((e) => [e.code, e] as const)),
};

/** The catalog entry for (kind, code), or `undefined`. Case-sensitive: `fr` is not `FR`. */
export function placeLookup<K extends PlaceKind>(kind: K, code: string): PlaceEntryByKind[K] | undefined {
  return BY_CODE[kind].get(code) as PlaceEntryByKind[K] | undefined;
}

/** Whether (kind, code) is in its catalog. Every other string, including a non-kind, is `false`. */
export function isPlaceInCatalog(kind: string, code: string): boolean {
  return (PLACE_KINDS as readonly string[]).includes(kind) && BY_CODE[kind as PlaceKind].has(code);
}

/** Whether `code` has the stored shape for `kind`: two upper-case letters, or four lower-case for a park. */
export function placeCodeShapeOk(kind: PlaceKind, code: string): boolean {
  return kind === 'park' ? /^[a-z]{4}$/.test(code) : /^[A-Z]{2}$/.test(code);
}

// ─── Pure helpers ────────────────────────────────────────────────────────────────────────────

/**
 * Why `year` is not a valid first-visit year, or `null` when it is. `null` (year unknown) is fine. `0`,
 * a non-integer, a year below 1900, above 2100 and above `currentYear` are problems. The current year
 * is a parameter, never read from a clock, so tests inject it.
 */
export function placeYearProblem(year: number | null, currentYear: number): string | null {
  if (year === null) return null;
  if (!Number.isInteger(year)) return 'must be a whole year';
  if (year < PLACE_YEAR_MIN) return `must be ${PLACE_YEAR_MIN} or later`;
  if (year > PLACE_YEAR_MAX) return `must be ${PLACE_YEAR_MAX} or earlier`;
  if (year > currentYear) return 'may not be in the future';
  return null;
}

/**
 * The letter a member's pin carries: the first Unicode code point of the name, upper-cased, never half
 * of a surrogate pair. An empty (or all-space) name gives `?`.
 */
export function pinInitial(displayName: string): string {
  const first = [...displayName.trim().toUpperCase()][0];
  return first === undefined ? '?' : first;
}

// ─── Field schemas ───────────────────────────────────────────────────────────────────────────

/** A path id: a positive decimal integer in the int4 range with no sign, no leading zero, no fraction. */
export const PlaceIdSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,9}$/, 'must be a positive whole number')
  .transform((s) => Number(s))
  .refine((n) => n <= 2147483647, 'must be a positive whole number');

const PositiveIdSchema = z.number().int().positive().max(2147483647);

/** The code must be in `kind`'s catalog (a PUT). Refuses `fr`, `FRA`, `ZZ`, `PR` as a state, `YELL`, `muwo`. */
export function PlaceCodeSchema(kind: PlaceKind) {
  return z.string().refine((code) => isPlaceInCatalog(kind, code), 'is not in that catalog');
}

/** The code has the stored shape for `kind` and nothing more (a DELETE: orphan cleanup stays possible). */
export function PlaceCodeShapeSchema(kind: PlaceKind) {
  return z.string().refine((code) => placeCodeShapeOk(kind, code), 'is not a well-formed code for that kind');
}

/** A `{ kind, code }` pair whose code is in the kind's catalog; the issue is reported on `code`. */
export const PlaceKindCodeSchema = z
  .strictObject({ kind: PlaceKindSchema, code: z.string() })
  .superRefine((v, ctx) => {
    if (!isPlaceInCatalog(v.kind, v.code)) {
      ctx.addIssue({ code: 'custom', message: 'is not in that catalog', path: ['code'] });
    }
  });
export type PlaceKindCode = z.infer<typeof PlaceKindCodeSchema>;

/** A first-visit year in a stored or emitted visit: an integer 1900 to 2100 or `null` (unknown). */
const PlaceYearSchema = z.number().int().min(PLACE_YEAR_MIN).max(PLACE_YEAR_MAX).nullable();

// ─── Requests ────────────────────────────────────────────────────────────────────────────────

/**
 * `PUT /places/visits/[memberId]/[kind]/[code]`. `year` is REQUIRED (an empty body or a missing key is
 * refused) and is an integer 1900 to 2100 or `null` ("visited, year unknown"). `null` on a row that has
 * a year clears the year and keeps the visit. The current-year ceiling is the route's check.
 */
export const PlaceVisitPutRequestSchema = z.strictObject({ year: PlaceYearSchema });
export type PlaceVisitPutRequest = z.infer<typeof PlaceVisitPutRequestSchema>;

/** `PATCH /places/members/[id]`: the key is required and must be a palette key. */
export const PlaceMemberPatchRequestSchema = z.strictObject({ pinColor: PinColorSchema });
export type PlaceMemberPatchRequest = z.infer<typeof PlaceMemberPatchRequestSchema>;

// ─── Responses ───────────────────────────────────────────────────────────────────────────────

/** One member's counts of visited places per bucket; non-negative integers, never null. */
export const PlaceCountsSchema = z.strictObject({
  countries: z.number().int().nonnegative(),
  states: z.number().int().nonnegative(),
  parks: z.number().int().nonnegative(),
});
export type PlaceCounts = z.infer<typeof PlaceCountsSchema>;

/** A household member as the page shows them. No `userId`, on purpose. */
export const PlaceMemberSchema = z.strictObject({
  id: PositiveIdSchema,
  displayName: z.string().min(1),
  pinColor: PinColorSchema,
  counts: PlaceCountsSchema,
});
export type PlaceMember = z.infer<typeof PlaceMemberSchema>;

/** One stored visit whose code is in its catalog. `year` null = visited, year unknown; never 0. */
export const PlaceVisitSchema = z
  .strictObject({
    memberId: PositiveIdSchema,
    kind: PlaceKindSchema,
    code: z.string().min(1),
    year: PlaceYearSchema,
  })
  .superRefine((v, ctx) => {
    if (!isPlaceInCatalog(v.kind, v.code)) {
      ctx.addIssue({ code: 'custom', message: 'is not in that catalog', path: ['code'] });
    }
  });
export type PlaceVisit = z.infer<typeof PlaceVisitSchema>;

/** `GET /places`. */
export const PlacesResponseSchema = z.strictObject({
  members: z.array(PlaceMemberSchema),
  visits: z.array(PlaceVisitSchema),
});
export type PlacesResponse = z.infer<typeof PlacesResponseSchema>;

/** `PUT` answers the stored visit and that member's three counts. */
export const PlaceVisitPutResponseSchema = z.strictObject({
  visit: PlaceVisitSchema,
  counts: PlaceCountsSchema,
});
export type PlaceVisitPutResponse = z.infer<typeof PlaceVisitPutResponseSchema>;

/** `DELETE` answers 200 with `removed: false` when there was no row, `true` when one was removed. */
export const PlaceVisitDeleteResponseSchema = z.strictObject({
  removed: z.boolean(),
  counts: PlaceCountsSchema,
});
export type PlaceVisitDeleteResponse = z.infer<typeof PlaceVisitDeleteResponseSchema>;

/** `PATCH` answers the member id and the colour now stored. */
export const PlaceMemberPatchResponseSchema = z.strictObject({
  id: PositiveIdSchema,
  pinColor: PinColorSchema,
});
export type PlaceMemberPatchResponse = z.infer<typeof PlaceMemberPatchResponseSchema>;
