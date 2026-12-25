// Travel (TV1a) — the one Travel page's map. A travel item is a `trips` row (see trips.ts for its shape); this file holds
// what is derived FROM items and shared by the server and the page: the Past / Upcoming rule, the place label, and the map
// of which household member has visited or plans to visit which place. The one endpoint, stated once (under /api/v1; the
// envelope is `apiResponseSchema(...)` from envelope.ts, and `TravelMapResponseSchema` is the schema of its `data`):
//
//   GET /travel/map     —     → TravelMapResponseSchema     { members, facts }
//
// It takes no parameter: a query string changes nothing (the page filters by person itself). Errors are the platform's 401
// and, for a read-scope token, nothing extra: a GET is allowed. WHO RECEIVES IT: both b8 users, as peers; places and
// members are household data, identical for both. The answer reads NO ledger row: no charge, no amount, no trip name, no
// note and no member name appears in it (the page already holds names from elsewhere; a pin colour is a palette KEY,
// never a hex).
//
// PAST OR UPCOMING (Q5, amendment A0a). An item is PAST when it is not pending a "Did you go?" answer AND any of: it has
// no date, its period ends before today, it carries the `went` flag. Otherwise it is UPCOMING. Today, the current month
// and the current year are not past. A pending item (`needsConfirm`) is upcoming whatever its date. "Today" is ALWAYS a
// 'YYYY-MM-DD' string the caller read from the database's calendar day; nothing in this file reads a clock.
//
// THE MAP (Q9, D8). For each member and each place (kind country, state or park): VISITED when the place is on at least one
// PAST item that lists the member, PLANNED when it is on at least one UPCOMING item that lists the member. Both can hold at
// once; they are independent facts. A typed place ("Kyoto" inside a country) counts and pins as its PARENT and is never
// counted as a second place. A place whose code is not in the catalog (an orphan) yields no fact and no count. Each fact
// names the item and that item's period label; for a place on several items of the same status the earliest dated item
// wins, an undated item only when no dated one exists, and its `label` is then null (never 0, never "Date unknown").
// COUNTS are the number of distinct catalog places VISITED, per kind; a member with none has 0, 0, 0 (a real count, never
// absent). There is no "first-visit year" any more: the label is the item's own period.
//
// ORDER. `members` ascend by id. `facts` are ordered by member id, then kind (country, state, park), then code in byte
// order, then status (visited before planned).
//
// STRICT OBJECTS throughout: an extra key is exactly the key that must be refused.
//
// Layering: `zod`, `./places`, `./placePlans` and `./trips` only. No `next/*`, no `pg`, no `lib/**`.

import { z } from 'zod';
import { PLACE_KINDS, PinColorSchema, PlaceCountsSchema, PlaceKindSchema, isPlaceInCatalog } from './places';
import type { PinColor, PlaceKind } from './places';
import { planPlaceLabel, tripHasEnded } from './placePlans';
import type { TripItemPlaceKey } from './trips';

// ─── Constants ───────────────────────────────────────────────────────────────────────────────

/** The two facts a map pin can state, in the order facts are sorted. */
export const TRAVEL_FACT_STATUSES = ['visited', 'planned'] as const;
export const TravelFactStatusSchema = z.enum(TRAVEL_FACT_STATUSES);
export type TravelFactStatus = z.infer<typeof TravelFactStatusSchema>;

// ─── Pure rules ──────────────────────────────────────────────────────────────────────────────

/** What the Past / Upcoming rule reads of an item. `periodEnd` is the LAST day of the period ('YYYY-MM-DD') or null. */
export interface TravelPastInput {
  periodEnd: string | null;
  went: boolean;
  needsConfirm: boolean;
}

/**
 * Whether an item is past on `today` ('YYYY-MM-DD', the database's calendar day): `!needsConfirm` and (no date, or the period
 * ended before today, or `went`). The end day itself is NOT past. A malformed `periodEnd` or `today` throws `RangeError`
 * (checked for a dated item).
 */
export function tripIsPast(item: TravelPastInput, today: string): boolean {
  if (item.needsConfirm) return false;
  if (item.periodEnd === null || item.went) return true;
  return tripHasEnded(item.periodEnd, today);
}

/**
 * The label of one place: the catalog name ('Japan'), or 'Kyoto, Japan' for a typed place inside its parent; null when
 * (kind, code) is not in the catalog. It IS `planPlaceLabel`, not a copy, so the plan list and the item list cannot disagree
 * about what a place is called.
 */
export function travelPlaceLabel(place: TripItemPlaceKey): string | null {
  return planPlaceLabel(place);
}

// ─── Map schema ──────────────────────────────────────────────────────────────────────────────

const PositiveIdSchema = z.number().int().positive().max(2147483647);

/** One member as the map holds them: the id, the pin colour KEY and the visited counts. No name, no `userId`. */
export const TravelMapMemberSchema = z.strictObject({
  id: PositiveIdSchema,
  pinColor: PinColorSchema,
  counts: PlaceCountsSchema,
});
export type TravelMapMember = z.infer<typeof TravelMapMemberSchema>;

/** One fact: this member has visited, or plans to visit, this place; `itemId` and `label` say which item and when. */
export const TravelMapFactSchema = z
  .strictObject({
    memberId: PositiveIdSchema,
    kind: PlaceKindSchema,
    code: z.string().min(1),
    status: TravelFactStatusSchema,
    itemId: PositiveIdSchema,
    /** The item's period label; null when the item is undated. */
    label: z.string().min(1).nullable(),
  })
  .superRefine((v, ctx) => {
    if (!isPlaceInCatalog(v.kind, v.code)) {
      ctx.addIssue({ code: 'custom', message: 'is not in that catalog', path: ['code'] });
    }
  });
export type TravelMapFact = z.infer<typeof TravelMapFactSchema>;

function compareFacts(a: TravelMapFact, b: TravelMapFact): number {
  if (a.memberId !== b.memberId) return a.memberId - b.memberId;
  const ka = PLACE_KINDS.indexOf(a.kind);
  const kb = PLACE_KINDS.indexOf(b.kind);
  if (ka !== kb) return ka - kb;
  if (a.code !== b.code) return a.code < b.code ? -1 : 1;
  return TRAVEL_FACT_STATUSES.indexOf(a.status) - TRAVEL_FACT_STATUSES.indexOf(b.status);
}

/** `GET /travel/map`: `members` ascending by id, `facts` in the fixed order, every fact's member listed, no fact twice. */
export const TravelMapResponseSchema = z
  .strictObject({
    members: z.array(TravelMapMemberSchema),
    facts: z.array(TravelMapFactSchema),
  })
  .superRefine((v, ctx) => {
    for (let i = 1; i < v.members.length; i += 1) {
      const cur = v.members[i];
      const prev = v.members[i - 1];
      if (cur === undefined || prev === undefined || cur.id <= prev.id) {
        ctx.addIssue({ code: 'custom', message: 'must be ascending by id', path: ['members'] });
        return;
      }
    }
    const known = new Set(v.members.map((m) => m.id));
    for (let i = 0; i < v.facts.length; i += 1) {
      const cur = v.facts[i];
      const prev = i === 0 ? undefined : v.facts[i - 1];
      if (cur === undefined) continue;
      if (!known.has(cur.memberId)) {
        ctx.addIssue({ code: 'custom', message: 'names a member that is not listed', path: ['facts', i, 'memberId'] });
        return;
      }
      if (prev !== undefined && compareFacts(prev, cur) >= 0) {
        ctx.addIssue({ code: 'custom', message: 'must be in the fixed order and distinct', path: ['facts', i] });
        return;
      }
    }
  });
export type TravelMapResponse = z.infer<typeof TravelMapResponseSchema>;

// ─── Derivation ──────────────────────────────────────────────────────────────────────────────

/** What the derivation reads of one item. No name, no note and no money: the map cannot leak what it is never given. */
export interface TravelMapItem {
  id: number;
  /** First day of the period 'YYYY-MM-DD', or null when undated. */
  periodStart: string | null;
  /** Last day of the period 'YYYY-MM-DD', or null when undated. */
  periodEnd: string | null;
  periodLabel: string;
  went: boolean;
  needsConfirm: boolean;
  places: readonly TripItemPlaceKey[];
  memberIds: readonly number[];
}

export interface TravelMapMemberInput {
  id: number;
  pinColor: PinColor;
}

interface Candidate {
  item: TravelMapItem;
}

/** Earlier dated item first; an undated item after every dated one; ties by item id. */
function itemBefore(a: TravelMapItem, b: TravelMapItem): boolean {
  if (a.periodStart !== b.periodStart) {
    if (a.periodStart === null) return false;
    if (b.periodStart === null) return true;
    return a.periodStart < b.periodStart;
  }
  return a.id < b.id;
}

/**
 * The map of `members` over `items` on `today` ('YYYY-MM-DD'). Pure: the same input gives the same answer, in the fixed
 * order. A member listed on an item but absent from `members` is ignored; an item with places and no member, or members and
 * no place, yields no fact; an orphan code yields no fact and no count.
 */
export function deriveTravelMap(input: {
  today: string;
  members: readonly TravelMapMemberInput[];
  items: readonly TravelMapItem[];
}): TravelMapResponse {
  const members = [...input.members].sort((a, b) => a.id - b.id);
  const memberIds = new Set(members.map((m) => m.id));
  const best = new Map<string, { memberId: number; kind: PlaceKind; code: string; status: TravelFactStatus } & Candidate>();

  for (const item of input.items) {
    const status: TravelFactStatus = tripIsPast(item, input.today) ? 'visited' : 'planned';
    // A typed place pins and counts as its parent, so it is the same (kind, code) as the parent itself.
    const places = new Map<string, { kind: PlaceKind; code: string }>();
    for (const p of item.places) {
      if (!isPlaceInCatalog(p.kind, p.code)) continue;
      places.set(`${p.kind}:${p.code}`, { kind: p.kind, code: p.code });
    }
    for (const memberId of item.memberIds) {
      if (!memberIds.has(memberId)) continue;
      for (const place of places.values()) {
        const key = `${memberId}:${place.kind}:${place.code}:${status}`;
        const held = best.get(key);
        if (held === undefined || itemBefore(item, held.item)) {
          best.set(key, { memberId, kind: place.kind, code: place.code, status, item });
        }
      }
    }
  }

  const facts: TravelMapFact[] = [...best.values()].map((c) => ({
    memberId: c.memberId,
    kind: c.kind,
    code: c.code,
    status: c.status,
    itemId: c.item.id,
    label: c.item.periodStart === null ? null : c.item.periodLabel,
  }));
  facts.sort(compareFacts);

  const outMembers: TravelMapMember[] = members.map((m) => {
    const counts = { countries: 0, states: 0, parks: 0 };
    for (const f of facts) {
      if (f.memberId !== m.id || f.status !== 'visited') continue;
      if (f.kind === 'country') counts.countries += 1;
      else if (f.kind === 'state') counts.states += 1;
      else counts.parks += 1;
    }
    return { id: m.id, pinColor: m.pinColor, counts };
  });

  return { members: outMembers, facts };
}
