// Places — the tooltip over a map outline (owner 2026-12-29): hovering or tapping a country on the World map, or a
// state on the US map, names it and lists who went there or plans to, with the same lines a pin's tip shows. Keyed
// `outline-<code>`, so a key never collides with a pin row's `<kind>-<code>`.
//
// Every outline of the view gets a tip, visited or not, so the name alone answers "what is this?". The lines come from
// every shown visit of the view's region kind, not only the pinned ones: in focus view a filled region draws no pin
// (PL1j) and a region supported only by a city draws none either (PL4), yet both were visited. Each line keeps its
// fact's `itemId`, so the tip links it to `/travel/<id>` as a pin's tip does (owner 2026-12-29).
// An outline with no line at all (nobody went or plans to) carries `plan`, so its tip offers "Plan a trip" there.

import { placeLookup, type PlaceMapView, type PlaceMember, type PlaceVisit } from '@b8/contracts/places';
import type { TravelMapFact } from '@b8/contracts/travel';
import type { PlaceMapGeometry } from '@/lib/places/geometry';
import { layoutPlanPins } from '@/lib/places/planPins';
import { visitsOfKind } from '@/lib/places/fill';
import { travelHollowPins, travelPinTips } from '@/lib/travel/travelMap';
import type { PinTip } from '@/lib/places/pinTips';

const OUTLINE_KIND = { world: 'country', us: 'state' } as const;

/** The tip key of an outline's code. */
export const outlineTipKey = (code: string) => `outline-${code}`;

export function outlineTips(view: PlaceMapView, geo: PlaceMapGeometry, members: readonly PlaceMember[],
  shown: readonly PlaceVisit[], facts: readonly TravelMapFact[], who: number | null): Record<string, PinTip> {
  const kind = OUTLINE_KIND[view];
  const hollow = travelHollowPins(facts, who).filter((h) => h.kind === kind);
  const byRow = travelPinTips(layoutPlanPins(geo, visitsOfKind(shown, kind), hollow), members, facts);
  const out: Record<string, PinTip> = {};
  for (const code of Object.keys(geo.outlines)) {
    const lines = byRow[`${kind}-${code}`]?.lines ?? [];
    const place = placeLookup(kind, code);
    // Nobody went or plans to, and it is a catalog place the form can add: the tip offers to plan a trip there.
    out[outlineTipKey(code)] = lines.length === 0 && place !== undefined
      ? { place: place.name, lines, plan: { kind, code } }
      : { place: place?.name ?? code, lines };
  }
  return out;
}
