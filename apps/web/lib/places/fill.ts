// Places (PL1a) — which regions of the map are filled, and with what. Pure: the server's payload in,
// a fill per outline code out. No geometry here (PL1-UI7: only `PlacesMap` imports the outlines), no
// clock and no request; the component draws the outlines it has and asks this module what to paint.
//
// TWO VIEWS, chosen by the `who` URL parameter (`resolveWho` in `params.ts`).
//
// EVERYONE (`who` null). A country (World view) or a US state (US view) is filled from one slate ramp
// of three steps, by how many members visited it (`k`) out of how many the household has (`n`):
// lighter when fewer went, darkest when everyone went (`fillStep`). Slate because no pin colour is
// slate: a filled region never reads as one member's colour (PL1a-U5 measures the distance). A park
// is a point and fills nothing; a country visit fills nothing on the US map, and a state visit
// nothing on the World map.
//
// TERRITORIES (PL5). On the World map a territory outline is filled exactly as a country is, by the same
// ramp from the same count of members; the two kinds never share a code, so one map keyed by code holds
// both. A visit to France fills `FR` only and a visit to French Guiana fills `GF` only: the fill is by the
// visit's own (kind, code), never by a sovereign. Territory visits fill nothing on the US map.
//
// FOCUS (`who` a member's id). That member's visited regions are filled with their own pin colour and
// everything else is land grey; the ramp is not used. Only their pins are drawn (`visitsShown`).
//
// THE RAMP CLASSES ARE LITERAL STRINGS, written out in full below. Tailwind v4 finds the classes it
// generates by scanning source text, so a class assembled from parts at runtime would never be
// emitted and the region would stay unfilled while every DOM test still passed (PL1a-U5 reads this
// file to check). The hex beside each class is the reference value of Tailwind's slate for the
// contrast test only; the page paints the class, never the hex. It is what Chrome paints for the
// Tailwind v4 class (which defines slate in oklch), not the older v3 slate hex: the two differ by up
// to 4 in one channel, enough for the harness to see the wrong colour (SPEC.md A1).
//
// COUNTING HAPPENS HERE, NOT IN THE COMPONENTS (PL1-UI4). `k` counts distinct members per place, so
// two rows for one member at one place count once, and a visit by an id that is not in `members` (a
// member deleted since, or a stray row) is ignored, so it can neither darken a region nor make `k`
// exceed `n`. The loops below are plain `for` loops over the visits on purpose: the source scans
// (PL1-UI4, PL1a-W8) refuse a `.filter(` over anything named like visits in the places files.

import { isPlaceInCatalog, type PlaceKind, type PlaceMapView, type PlaceMember, type PlaceVisit } from '@b8/contracts/places';
import { mapLabel } from './pins';

/** A region's ramp step: 0 is "not filled, land grey"; 3 means every member went. */
export type FillStep = 0 | 1 | 2 | 3;

export interface FillRampStep {
  step: 1 | 2 | 3;
  /** The class on the outline's `<path>`. */
  fillClass: string;
  /** The class on the legend's swatch. */
  swatchClass: string;
  /** Tailwind's slate value for this step, for the contrast and colour-distance tests only. */
  hex: string;
}

/**
 * The three steps, lightest first (SPEC.md D1). Measured against the land fill and the white page
 * background in PL1a-U4: every step clears the land by at least 1.8:1, neighbours differ by at least
 * 1.5:1, and the white pin ring stays visible over each one.
 */
export const FILL_RAMP: readonly FillRampStep[] = [
  { step: 1, fillClass: 'fill-slate-400', swatchClass: 'bg-slate-400', hex: '#90a1b9' },
  { step: 2, fillClass: 'fill-slate-500', swatchClass: 'bg-slate-500', hex: '#62748e' },
  { step: 3, fillClass: 'fill-slate-700', swatchClass: 'bg-slate-700', hex: '#314158' },
];

/**
 * The ramp step for a region `k` of `n` members visited (SPEC.md D2). Everyone went is always the
 * darkest step, including a household of one; otherwise one member is the light step and anything
 * between is the middle step. Anything that is not a real share (no members, nobody, more visitors
 * than members, a non-integer) is 0, land grey.
 */
export function fillStep(k: number, n: number): FillStep {
  if (!Number.isInteger(k) || !Number.isInteger(n) || n < 1 || k < 1 || k > n) return 0;
  if (k === n) return 3;
  if (k === 1) return 1;
  return 2;
}

/** The kinds of visit that fill a region in a view: countries and (PL5) territories on the World map, states on the US map. */
const FILL_KINDS: Record<PlaceMapView, readonly PlaceKind[]> = { world: ['country', 'territory'], us: ['state'] };

/**
 * How one outline is drawn. `visited` is `k` in Everyone view and 1 in focus view (for a region the
 * focused member visited); `step` is the ramp step, or `member` for a focus-view fill.
 */
export interface RegionFill {
  visited: number;
  step: Exclude<FillStep, 0> | 'member';
}

/**
 * The filled regions of a view, keyed by outline code. A region with no entry is unfilled (`k` 0, land
 * grey). In Everyone view (`who` null) every region some member visited gets its ramp step; in focus
 * view only the focused member's regions, as `member`. Only codes in the kind's catalog get an entry,
 * so a stray row (an orphan code, an unknown kind) never yields one; the component draws only the
 * outlines the geometry has, so a catalog country with no 110m outline stays pin-only.
 */
export function regionFills(
  visits: readonly PlaceVisit[], memberIds: readonly number[], view: PlaceMapView, who: number | null,
): Map<string, RegionFill> {
  const members = new Set(memberIds);
  const kinds = FILL_KINDS[view];
  const visitors = new Map<string, Set<number>>();
  for (const v of visits) {
    if (!kinds.includes(v.kind) || !members.has(v.memberId) || !isPlaceInCatalog(v.kind, v.code)) continue;
    if (who !== null && v.memberId !== who) continue;
    const ids = visitors.get(v.code) ?? new Set<number>();
    ids.add(v.memberId);
    visitors.set(v.code, ids);
  }
  const out = new Map<string, RegionFill>();
  for (const [code, ids] of visitors) {
    if (who !== null) {
      out.set(code, { visited: 1, step: 'member' });
      continue;
    }
    const step = fillStep(ids.size, members.size);
    if (step !== 0) out.set(code, { visited: ids.size, step });
  }
  return out;
}

/** One legend entry: the ramp step, the words for it, and the swatch class. */
export interface LegendStep {
  step: 1 | 2 | 3;
  label: string;
  swatchClass: string;
}

/**
 * The legend's steps for a household of `n` (SPEC.md D3), lightest first: `1` when a step for one
 * member exists (n of 2 or more), the middle step (`2` for three members, `2 to <n-1>` for more) when
 * it exists (n of 3 or more), and `all <n>` always. A household of none has no legend.
 */
export function legendFor(n: number): LegendStep[] {
  if (!Number.isInteger(n) || n < 1) return [];
  const swatch = (step: 1 | 2 | 3) => FILL_RAMP[step - 1].swatchClass;
  const out: LegendStep[] = [];
  if (n >= 2) out.push({ step: 1, label: '1', swatchClass: swatch(1) });
  if (n >= 3) out.push({ step: 2, label: n === 3 ? '2' : `2 to ${n - 1}`, swatchClass: swatch(2) });
  out.push({ step: 3, label: `all ${n}`, swatchClass: swatch(3) });
  return out;
}

/** The words before the legend's steps. */
export const LEGEND_PREFIX = 'Members who visited:';

/**
 * The visits whose pins a view draws: every visit in Everyone view (the same array, so the pin
 * markup is unchanged), only the focused member's in focus view.
 */
export function visitsShown(visits: readonly PlaceVisit[], who: number | null): readonly PlaceVisit[] {
  if (who === null) return visits;
  const out: PlaceVisit[] = [];
  for (const v of visits) if (v.memberId === who) out.push(v);
  return out;
}

/** The visits of one kind, in payload order: what a bucket's list is given. */
export function visitsOfKind(visits: readonly PlaceVisit[], kind: PlaceKind): PlaceVisit[] {
  const out: PlaceVisit[] = [];
  for (const v of visits) if (v.kind === kind) out.push(v);
  return out;
}

/**
 * The map's accessible name. Everyone view is `mapLabel`'s, unchanged. Focus view names the member
 * after the title and then gives only their counts (SPEC.md D9), built from `mapLabel` for that one
 * member so the title and the counts wording live in one place: its output is `<title>. <name>:
 * <counts>.`, and the title has no full stop of its own, so it ends at the first `. `.
 */
export function focusMapLabel(view: PlaceMapView, members: readonly PlaceMember[], who: number | null): string {
  const member = who === null ? undefined : members.find((m) => m.id === who);
  if (!member) return mapLabel(view, members);
  const single = mapLabel(view, [member]);
  const cut = single.indexOf('. ');
  return `${single.slice(0, cut)}. Focused on ${member.displayName}. ${single.slice(cut + 2)}`;
}

/** Everything the map draws beyond the outlines and the pins themselves, for one view. */
export interface MapFill {
  regions: Map<string, RegionFill>;
  /** The legend's steps; empty in focus view and when nothing on this map is filled. */
  legend: LegendStep[];
  /** The visits this view shows (the far-parks note reads them). */
  shown: readonly PlaceVisit[];
  /**
   * The visits that get a filled pin: `shown` itself in every view. PL1j (2026-12-26) dropped filled
   * country/state pins in focus view; the owner restored them 2026-12-30, since a small country's fill
   * alone cannot be seen.
   */
  pinned: readonly PlaceVisit[];
  label: string;
}

/** The fills, legend, pin visits and accessible name of a view, from the server's payload. */
export function mapFill(
  view: PlaceMapView, members: readonly PlaceMember[], visits: readonly PlaceVisit[], who: number | null,
): MapFill {
  const regions = regionFills(visits, members.map((m) => m.id), view, who);
  const shown = visitsShown(visits, who);
  // Owner 2026-12-30 (supersedes PL1j): a focused map keeps every pin of the member, so a small country or
  // territory (French Polynesia, Maldives) whose fill is too small to see is still marked.
  const pinned = shown;
  return {
    regions,
    legend: who === null && regions.size > 0 ? legendFor(members.length) : [],
    shown,
    pinned,
    label: focusMapLabel(view, members, who),
  };
}

/** A planned fact as the fill reads it: a member planning a place (the travel map's `planned` facts). */
export interface PlannedPlace {
  memberId: number;
  kind: PlaceKind;
  code: string;
}

/**
 * The outlines drawn striped as planned (owner 2027-01-01): a country or territory (World) or a US state (US) some member
 * has a planned fact for, only `who`'s when focused, and only where `filled` has no entry, because a visited fill always
 * wins. A pinless planned fact (a city's parent) stripes its region too, as a pinless visited fact shades it. A member not
 * in `memberIds` and a code outside the catalog stripe nothing, the same guards as `regionFills`.
 */
export function plannedRegions(
  planned: readonly PlannedPlace[], memberIds: readonly number[], view: PlaceMapView, who: number | null,
  filled: ReadonlyMap<string, RegionFill>,
): Set<string> {
  const members = new Set(memberIds);
  const kinds = FILL_KINDS[view];
  const out = new Set<string>();
  for (const p of planned) {
    if (!kinds.includes(p.kind) || !members.has(p.memberId) || !isPlaceInCatalog(p.kind, p.code)) continue;
    if (who !== null && p.memberId !== who) continue;
    if (!filled.has(p.code)) out.add(p.code);
  }
  return out;
}

/** The stripe colour of a planned outline in Everyone view: Tailwind v4 slate-400, the ramp's lightest step. */
export const PLAN_STRIPE_HEX = '#90a1b9';
