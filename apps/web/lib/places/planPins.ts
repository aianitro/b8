// Place plans (PL2) — which plans a view lists and which hollow pins it draws. Pure: the server's plans
// and visits in, the plan groups and the pin rows out. No geometry import of its own (PL1-UI7: only
// `PlacesMap` imports the outlines; the map hands its geometry in), no clock, no request.
//
// A HOLLOW PIN MEANS "PLANNED, NOT YET VISITED" (SPEC.md P8). A member who has a visit stored for a
// place never gets a hollow pin there: the filled pin alone says they went. So the "has a visit" test
// runs over EVERY visit in the payload, not only the ones a focused view draws, and a member with a
// visit at another place keeps their hollow pin here. Several plans for one member at one place draw
// one hollow pin.
//
// ONE ROW PER PLACE, BOTH KINDS TOGETHER (P8). The filled and the hollow pins of one place sit in one
// row, ordered by member id, laid out by PL1's own `pinOffsets`, so they are equally spaced and never
// overlap, and a place with only planned members still gets its row. With no hollow pin the rows are
// exactly PL1's `layoutPins` output, field for field (PL2-U4): a hollow entry is the only one that
// carries `planned`, so the filled pins' markup cannot change because plans exist.
//
// THE WHO FILTER (P10) keeps the plans whose member set contains the focused member and draws only
// that member's hollow pins; a kept plan still lists every member (the row shows all their dots).
// `who` arrives already resolved by `resolveWho`, so a junk value is `null`, Everyone.
//
// FREE-FORM PLANS (PL2a, SPEC.md Q6) need no rule of their own here. On the wire a free-form plan's
// (kind, code) is its PARENT country or US state, so it pins exactly where a catalog plan of the parent
// would: at the parent's anchor, in the view that draws that kind, deduped with every other plan of the
// same member and parent by the one (kind, code, member) key below, and suppressed when the member has
// a visit for the parent. The typed name is deliberately NOT part of any key and never reaches a pin
// entry: a second named plan in the same parent must not draw a second pin (PL2a-U1, U6).
//
// PAST OR NOT is the contract's `planIsPast` against the server's `today`; nothing here reads a clock.
//
// The loops below are plain `for` loops on purpose: the places source scans (PL1-UI4, PL1a-W8,
// PL2-UI4) refuse a `.filter(` over anything named like visits or plans.

import { PLACE_KINDS, type PlaceKind, type PlaceVisit } from '@b8/contracts/places';
import { planIsPast, type PlacePlan } from '@b8/contracts/placePlans';
import type { PlaceMapGeometry } from './geometry';
import { PIN_STEP_PX, anchorOf, pinOffsets, type PinRow } from './pins';

/** One member's hollow pin at one place. */
export interface HollowPin {
  kind: PlaceKind;
  code: string;
  memberId: number;
}

/** A row entry: PL1's filled pin, or a hollow one, which alone carries `planned: true`. */
export interface PlanPinEntry {
  memberId: number;
  offset: number;
  planned?: true;
}

/** A pin row of either kind of pin; with no hollow pin it is exactly a PL1 `PinRow`. */
export type PlanPinRow = Omit<PinRow, 'pins'> & { pins: PlanPinEntry[] };

/** The plans a view lists: every plan for Everyone, the plans naming `who` when focused. Order kept. */
export function plansForWho(plans: readonly PlacePlan[], who: number | null): PlacePlan[] {
  const out: PlacePlan[] = [];
  for (const p of plans) if (who === null || p.memberIds.includes(who)) out.push(p);
  return out;
}

/** The plans split into "Did you go?" (past) and Upcoming, each keeping the server's order (P11). */
export function groupPlans(plans: readonly PlacePlan[], today: string): { past: PlacePlan[]; upcoming: PlacePlan[] } {
  const past: PlacePlan[] = [];
  const upcoming: PlacePlan[] = [];
  for (const p of plans) (planIsPast(p.date, today) ? past : upcoming).push(p);
  return { past, upcoming };
}

/**
 * The hollow pins of the plans given: one per (place, member) for every member of a plan who has no
 * visit stored at that place, only `who`'s when focused. Ordered by kind, code, then member id.
 */
export function hollowPins(plans: readonly PlacePlan[], visits: readonly PlaceVisit[], who: number | null): HollowPin[] {
  const visited = new Set<string>();
  for (const v of visits) visited.add(`${v.kind} ${v.code} ${v.memberId}`);
  const seen = new Map<string, HollowPin>();
  for (const p of plans) {
    for (const memberId of p.memberIds) {
      if (who !== null && memberId !== who) continue;
      const key = `${p.kind} ${p.code} ${memberId}`;
      if (visited.has(key) || seen.has(key)) continue;
      seen.set(key, { kind: p.kind, code: p.code, memberId });
    }
  }
  return [...seen.values()].sort((a, b) =>
    PLACE_KINDS.indexOf(a.kind) - PLACE_KINDS.indexOf(b.kind) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) || a.memberId - b.memberId);
}

/**
 * Every pin row of a view: the filled pins of `visits` (the ones the view draws) and the hollow pins
 * given, one row per place the view draws, the members of a row in id order. Ordered by kind, then code
 * in byte order, as PL1's `layoutPins`. A member present as both (which `hollowPins` never produces)
 * is drawn filled.
 */
export function layoutPlanPins(geo: PlaceMapGeometry, visits: readonly PlaceVisit[], hollow: readonly HollowPin[]): PlanPinRow[] {
  const byPlace = new Map<string, { kind: PlaceKind; code: string; ids: number[]; planned: Set<number> }>();
  const place = (kind: PlaceKind, code: string) => {
    const key = `${kind} ${code}`;
    const found = byPlace.get(key) ?? { kind, code, ids: [], planned: new Set<number>() };
    byPlace.set(key, found);
    return found;
  };
  for (const v of visits) {
    const p = place(v.kind, v.code);
    if (!p.ids.includes(v.memberId)) p.ids.push(v.memberId);
  }
  for (const h of hollow) {
    const p = place(h.kind, h.code);
    if (p.ids.includes(h.memberId)) continue;
    p.ids.push(h.memberId);
    p.planned.add(h.memberId);
  }
  const places = [...byPlace.values()].sort((a, b) =>
    PLACE_KINDS.indexOf(a.kind) - PLACE_KINDS.indexOf(b.kind) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  const rows: PlanPinRow[] = [];
  for (const p of places) {
    const anchor = anchorOf(geo, p.kind, p.code);
    if (!anchor) continue;
    rows.push({
      kind: p.kind, code: p.code, shape: p.kind === 'park' ? 'square' : 'circle',
      anchorX: anchor[0], anchorY: anchor[1],
      pins: pinOffsets(p.ids, PIN_STEP_PX).map((pin) => (p.planned.has(pin.memberId) ? { ...pin, planned: true as const } : pin)),
    });
  }
  return rows;
}

/** Whether any row of a view draws a hollow pin: the "Planned" legend entry shows only then (PL2-UI6). */
export function drawsHollowPin(rows: readonly PlanPinRow[]): boolean {
  return rows.some((r) => r.pins.some((p) => p.planned === true));
}
