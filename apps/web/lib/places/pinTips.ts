// Places — the shape of the tooltip over a map pin (owner 2026-12-24): one tip per place, keyed as the
// row's `data-pin-row`, its lines in the row's pin order. A filled pin's line says the member went, a
// hollow one's that they plan to. The pins carry colour only, so each line repeats the pin's colour and
// names the member.
//
// TV1d: only the types stay here. The function that filled them from visits and place plans went with
// the old place model; the live map's tips are built from the travel map's facts by `travelPinTips`
// (`lib/travel/travelMap.ts`), which returns exactly this shape, so `PlacesMapZoom` is unchanged.

export interface PinTipLine {
  memberId: number;
  name: string;
  hex: string;
  planned: boolean;
  /** "Visited 2001", "Visited", or "Planned Mar 2027". */
  detail: string;
  /** The travel item behind the line; the tip links it to `/travel/<itemId>`. Absent → plain text. */
  itemId?: number;
}
export interface PinTip {
  place: string;
  /** The emoji flag of a country or territory tip (owner 2026-12-30); absent for states, parks and cities. */
  flag?: string;
  lines: PinTipLine[];
  /**
   * An outline nobody went to or plans: the tip offers "Plan a trip" with this place (owner 2026-12-29). Since
   * 2026-12-30 also a grey "not visited yet" park tree on the US map.
   */
  plan?: { kind: 'country' | 'state' | 'territory' | 'park'; code: string };
}
