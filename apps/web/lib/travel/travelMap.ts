// Travel (TV1b) — the Places map, fed from the travel items (plan/tasks/TV1-travel-unify/SPEC-TV1b.md Q17, owner decision
// D8). Pure: the answer of `GET /api/v1/travel/map` (`deriveTravelMap`, the contract's rule) and the members' names in;
// what the existing map component draws out. The map component and its fill, pin and tooltip modules are PL1's and PL2's;
// this module only translates the derived facts into the shapes they already take, so the outlines, the ramp, the
// teardrop and fir-tree pins, the hollow planned pins and the zoom behave exactly as on the old /places page.
//
// THE RULES, as observed on the page:
//   - A `visited` fact is a filled pin for that member at that place, and counts in the region's fill ramp. It is
//     handed to the map as a visit with no year: the first-visit year is gone (D8); the tooltip shows the item's date.
//   - A `planned` fact is a HOLLOW pin, but only when the same member has no `visited` fact for the same place: a
//     place already visited and planned again shows the filled pin alone, as /places did (PL2 P8).
//   - With a `who` focus only that member's pins are drawn; `mapFill` does the same for the filled ones.
//   - A typed place ("Kyoto" inside Japan) already pins at its parent: the facts carry only the parent's kind and code,
//     and an orphan code yields no fact at all (`deriveTravelMap`). Nothing here can draw either.
//   - A PINLESS fact (PL4: the parent of a resolved city, supported by nothing else) still counts in the fill ramp, so
//     the state or country is shaded, but draws no pin of its own: the city has its own pin at its own point
//     (`lib/places/cityPins.ts`). `pinnedVisits` and `travelHollowPins` leave it out; `travelVisits` keeps it.
//     EXCEPT (PL5 R7, G3 B1) a pinless fact of a pin-only territory (no outline in the geometry handed in): nothing
//     shades it and its city pin shows only from the first city zoom, so dropping its pin would leave the territory
//     invisible below 3x. It keeps its row, filled or hollow, exactly as a fact with no city behind it.
//   - The chip counts are the answer's `counts`, verbatim; nothing is recounted here.
//   - A tooltip line reads `Visited <label>` or `Planned <label>`, `<label>` being the item's period label as the
//     answer carries it, or just `Visited` / `Planned` when the label is null (an undated item): never a 0, never
//     "Date unknown".
//
// Plain `for` loops on purpose, as in the places modules: their source scans refuse a `.filter(` over visits or plans.

import { PIN_PALETTE, PLACE_KINDS, placeLookup, type PlaceMember, type PlaceVisit } from '@b8/contracts/places';
import type { TravelMapFact, TravelMapResponse } from '@b8/contracts/travel';
import type { HollowPin, PlanPinRow } from '@/lib/places/planPins';
import type { PinTip, PinTipLine } from '@/lib/places/pinTips';
import { placeFlag } from '@/lib/places/flag';

/** A household member's name and colour, from `household_members` (the map answer carries no name). */
export interface MemberName {
  id: number;
  displayName: string;
}

/**
 * The members as the map and the chips take them: the answer's members in its order (id ascending), each with its pin
 * colour and its counts from the answer, and the display name from `names`. A member the answer lists but `names` does
 * not (impossible within one snapshot) is left out rather than drawn nameless.
 */
export function travelMembers(map: TravelMapResponse, names: readonly MemberName[]): PlaceMember[] {
  const byId = new Map(names.map((n) => [n.id, n.displayName]));
  const out: PlaceMember[] = [];
  for (const m of map.members) {
    const displayName = byId.get(m.id);
    if (displayName === undefined) continue;
    out.push({ id: m.id, displayName, pinColor: m.pinColor, counts: { ...m.counts } });
  }
  return out;
}

/** The `visited` facts as the map's visits: one per member and place, year unknown (the tooltip says when). */
export function travelVisits(facts: readonly TravelMapFact[]): PlaceVisit[] {
  const out: PlaceVisit[] = [];
  for (const f of facts) if (f.status === 'visited') out.push({ memberId: f.memberId, kind: f.kind, code: f.code, year: null });
  return out;
}

/**
 * PL5 R7 (G3 B1): does this fact keep its pin although it is pinless? Only a territory with no outline in `outlines`
 * (pin-only: BL CC JE MF MO MP MS NF PN SX VG on today's World geometry), because nothing else marks it. Countries,
 * states and parks are untouched: a pin-only country (MC VA ...) stays as PL4 left it (G2 N2, out of PL5's scope).
 * With no `outlines` handed in, no pinless fact keeps its pin, which is the PL4 rule every older caller relies on.
 */
function pinlessKeepsPin(f: TravelMapFact, outlines: Readonly<Record<string, string>> | undefined): boolean {
  return outlines !== undefined && f.kind === 'territory' && !Object.hasOwn(outlines, f.code);
}

/** Does this fact draw a pin of its own: not pinless, or pinless on a pin-only territory (see `pinlessKeepsPin`). */
function drawsOwnPin(f: TravelMapFact, outlines: Readonly<Record<string, string>> | undefined): boolean {
  return f.pinless !== true || pinlessKeepsPin(f, outlines);
}

/**
 * PL4: the visits that get a pin, from the visits the fill shows: those of a pinless `visited` fact are left out. With no
 * pinless fact (a map without cities) this is `visits` itself, element for element. PL5: `outlines` is the view's
 * outline map; a pinless fact of a territory without an outline keeps its pin (`pinlessKeepsPin`).
 */
export function pinnedVisits(visits: readonly PlaceVisit[], facts: readonly TravelMapFact[],
  outlines?: Readonly<Record<string, string>>): PlaceVisit[] {
  const pinless = new Set<string>();
  for (const f of facts) if (f.status === 'visited' && !drawsOwnPin(f, outlines)) pinless.add(`${f.kind} ${f.code} ${f.memberId}`);
  if (pinless.size === 0) return [...visits];
  const out: PlaceVisit[] = [];
  for (const v of visits) if (!pinless.has(`${v.kind} ${v.code} ${v.memberId}`)) out.push(v);
  return out;
}

/**
 * The hollow pins: one per `planned` fact whose member has no `visited` fact for the same place, only `who`'s when focused.
 * PL4: a pinless `planned` fact draws no hollow pin (its city's own pin is the hollow one), and a pinless `visited` fact,
 * which draws no filled pin, does not hide a hollow one either. PL5: with `outlines` handed in, a pinless fact of a
 * pin-only territory counts as a pinned one on both sides, so it draws its hollow pin and, when visited, hides it.
 * Ordered by kind, code in byte order, then member id, as the PL2 plan-based rule ordered them (removed in TV1d).
 */
export function travelHollowPins(facts: readonly TravelMapFact[], who: number | null,
  outlines?: Readonly<Record<string, string>>): HollowPin[] {
  const visited = new Set<string>();
  for (const f of facts) if (f.status === 'visited' && drawsOwnPin(f, outlines)) visited.add(`${f.kind} ${f.code} ${f.memberId}`);
  const out: HollowPin[] = [];
  for (const f of facts) {
    if (f.status !== 'planned' || !drawsOwnPin(f, outlines)) continue;
    if (who !== null && f.memberId !== who) continue;
    if (visited.has(`${f.kind} ${f.code} ${f.memberId}`)) continue;
    out.push({ kind: f.kind, code: f.code, memberId: f.memberId });
  }
  return out.sort((a, b) =>
    PLACE_KINDS.indexOf(a.kind) - PLACE_KINDS.indexOf(b.kind) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) || a.memberId - b.memberId);
}

/** "Visited 2019", "Visited", "Planned Jun 2099", "Planned". */
export function factDetail(status: TravelMapFact['status'], label: string | null): string {
  const word = status === 'visited' ? 'Visited' : 'Planned';
  return label === null ? word : `${word} ${label}`;
}

/**
 * What each pin row's tooltip says, keyed as the row's `data-pin-row`: one line per pin drawn, in the row's order (member
 * id), a filled pin from that member's `visited` fact and a hollow one from their `planned` fact. Each line carries the
 * fact's travel item, so the tip can drill down to it (owner 2026-12-26).
 */
export function travelPinTips(rows: readonly PlanPinRow[], members: readonly PlaceMember[], facts: readonly TravelMapFact[]): Record<string, PinTip> {
  const byFact = new Map<string, TravelMapFact>();
  for (const f of facts) byFact.set(`${f.kind} ${f.code} ${f.memberId} ${f.status}`, f);
  const byId = new Map(members.map((m) => [m.id, m]));
  const out: Record<string, PinTip> = {};
  for (const row of rows) {
    const lines: PinTipLine[] = [];
    for (const pin of row.pins) {
      const member = byId.get(pin.memberId);
      if (!member) continue;
      const planned = pin.planned === true;
      const fact = byFact.get(`${row.kind} ${row.code} ${pin.memberId} ${planned ? 'planned' : 'visited'}`);
      lines.push({
        memberId: pin.memberId,
        name: member.displayName,
        hex: (PIN_PALETTE.find((c) => c.key === member.pinColor) ?? PIN_PALETTE[0]).hex,
        planned,
        detail: factDetail(planned ? 'planned' : 'visited', fact?.label ?? null),
        ...(fact ? { itemId: fact.itemId } : {}),
      });
    }
    const name = placeLookup(row.kind, row.code)?.name;
    // A park's tip reads "Yosemite NP" (owner 2026-12-29); the catalog keeps the bare name for lists and pickers.
    const place = name === undefined ? row.code : row.kind === 'park' ? `${name} NP` : name;
    const flag = placeFlag(row);
    out[`${row.kind}-${row.code}`] = { place, ...(flag ? { flag } : {}), lines };
  }
  return out;
}
