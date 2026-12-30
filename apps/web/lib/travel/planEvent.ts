// Travel — "Plan a trip" from the map (owner 2026-12-29). A country or US state nobody has been to or planned shows,
// in its outline tooltip, a button that opens /travel's Add form with that place already on it. The map and the Add
// control are separate client components on the page, so the tip announces the place with one window event and the
// control listens; no URL, route or loader is involved.

export const PLAN_PLACE_EVENT = 'b8:travel-plan-place';

export interface PlanPlaceDetail {
  /** PL5: a territory outline nobody went to offers the same "Plan a trip"; so does a grey park tree (2026-12-30). */
  kind: 'country' | 'state' | 'territory' | 'park';
  code: string;
}

export function announcePlanPlace(detail: PlanPlaceDetail): void {
  window.dispatchEvent(new CustomEvent<PlanPlaceDetail>(PLAN_PLACE_EVENT, { detail }));
}
