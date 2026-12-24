// Places — what the tooltip over a map pin says (owner 2026-12-24). Pure: the rows the map draws plus
// the visits and plans behind them in, one tip per place out, keyed as the row's `data-pin-row`.
//
// A tip describes exactly the pins drawn in its row, in the row's order: a filled pin says when its
// member first went, a hollow one says when they plan to. The pins carry colour only, so each line
// repeats the pin's colour and names the member.
//
// Plain `for` loops on purpose: the places source scans refuse a `.filter(` over visits or plans.

import { PIN_PALETTE, placeLookup, type PlaceMember, type PlaceVisit } from '@b8/contracts/places';
import { formatPlanDate, type PlacePlan } from '@b8/contracts/placePlans';
import type { PlanPinRow } from './planPins';

export interface PinTipLine {
  memberId: number;
  name: string;
  hex: string;
  planned: boolean;
  /** "Visited 2001", "Visited", or "Planned Mar 2027 (Lyon), Jun 2028". */
  detail: string;
}
export interface PinTip {
  place: string;
  lines: PinTipLine[];
}

export function pinTips(
  rows: readonly PlanPinRow[], members: readonly PlaceMember[], visits: readonly PlaceVisit[], plans: readonly PlacePlan[],
): Record<string, PinTip> {
  const years = new Map<string, number | null>();
  for (const v of visits) years.set(`${v.kind} ${v.code} ${v.memberId}`, v.year);
  const dates = new Map<string, string[]>();
  for (const p of plans) {
    const date = p.name ? `${formatPlanDate(p.date)} (${p.name})` : formatPlanDate(p.date);
    for (const id of p.memberIds) {
      const key = `${p.kind} ${p.code} ${id}`;
      dates.set(key, [...(dates.get(key) ?? []), date]);
    }
  }
  const byId = new Map(members.map((m) => [m.id, m]));
  const out: Record<string, PinTip> = {};
  for (const row of rows) {
    const lines: PinTipLine[] = [];
    for (const pin of row.pins) {
      const member = byId.get(pin.memberId);
      if (!member) continue;
      const key = `${row.kind} ${row.code} ${pin.memberId}`;
      const year = years.get(key);
      const planned = pin.planned === true;
      lines.push({
        memberId: pin.memberId,
        name: member.displayName,
        hex: (PIN_PALETTE.find((c) => c.key === member.pinColor) ?? PIN_PALETTE[0]).hex,
        planned,
        detail: planned ? `Planned ${(dates.get(key) ?? []).join(', ')}` : year ? `Visited ${year}` : 'Visited',
      });
    }
    out[`${row.kind}-${row.code}`] = { place: placeLookup(row.kind, row.code)?.name ?? row.code, lines };
  }
  return out;
}
