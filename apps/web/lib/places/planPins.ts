// Place pins — how a view lays out its filled and hollow pins. Pure: the visits a view draws and the
// hollow pins it was handed in, the pin rows out. No geometry import of its own (PL1-UI7: only
// `PlacesMap` imports the outlines; the map hands its geometry in), no clock, no request.
//
// WHERE THE HOLLOW PINS COME FROM (TV1d). Until TV1d this module also decided them from place plans
// (the stored plan rows, split by the contract's past-date rule). The old place model is gone; the hollow
// pins now come only from the travel map's planned facts (`travelHollowPins` in
// `lib/travel/travelMap.ts`), which applies the same rule: a member who visited a place never gets a
// hollow pin there, and several planned items for one member at one place draw one hollow pin. So this
// file imports nothing from the place-plan contract any more; it keeps only the layout, which is the
// part the live map has always shared with PL2.
//
// ONE ROW PER PLACE, BOTH KINDS TOGETHER (P8). The filled and the hollow pins of one place sit in one
// row, ordered by member id, laid out by PL1's own `pinOffsets`, so they are equally spaced and never
// overlap, and a place with only planned members still gets its row. With no hollow pin the rows are
// exactly PL1's `layoutPins` output, field for field (PL2-U4): a hollow entry is the only one that
// carries `planned`, so the filled pins' markup cannot change because plans exist.
//
// A typed place name (PL2a) never reaches a pin: a planned fact's (kind, code) is its parent country or
// US state, so it pins at the parent's anchor, deduped by the one (kind, code, member) key.

import { PLACE_KINDS, type PlaceKind, type PlaceVisit } from '@b8/contracts/places';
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

/**
 * Every pin row of a view: the filled pins of `visits` (the ones the view draws) and the hollow pins
 * given, one row per place the view draws, the members of a row in id order. Ordered by kind, then code
 * in byte order, as PL1's `layoutPins`. A member present as both (which `travelHollowPins` never
 * produces) is drawn filled.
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
