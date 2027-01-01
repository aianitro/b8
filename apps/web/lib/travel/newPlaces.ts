// Travel (TR1ae, plan/tasks/TR1ae-new-place-detection/SPEC.md, owner 2026-12-31 D1 to D3) — which countries, US states and
// national parks of a travel item are a member's FIRST visit there. Derived at read time from the travel items the page
// already loads; nothing is stored, so every page load decides again and an edit is reflected at once.
//
// THE RULE (R1 to R6). A place P is new on item X for member M exactly when X is dated, M went on X, X holds P, and no other
// item Y that is EARLIER than X, is a PREVIOUS VISIT for M and holds P exists.
// - What an item holds (R1): every catalog place as `<kind>:<code>`; a typed place as its parent (exactly as the map pins
//   it); a city as its parent (a city is never a kind of its own and is never itself new). A city whose parent is the United
//   States as a country, or any code outside the catalog, holds nothing (the map's orphan rule in `deriveTravelMap`). A state
//   does not make its country held and a park does not make its state held: the owner's three kinds are independent, as on
//   the map chips (open question 2).
// - Earlier (R4) compares `periodStart` as text and nothing else: an undated item is earlier than every dated one (owner D3:
//   undated items count as the earliest), two items on the same first day are not earlier than each other (so both keep the
//   mark, D3), and the end date, the precision, the id and a place's own `visitedOn` are never read. A month item starting on
//   the 1st ties with a day item on the 1st; a year item starts on 1 January.
// - A previous visit (R3) is an item on the Past tab that lists the member. An Upcoming item, a pending "Did you go?" among
//   them, never clears anything: a planned trip is not a visit yet (open question 1). The tab is the server's, already folded
//   from Postgres's `CURRENT_DATE`, so this module reads no clock.
// - Per member (R6): a place can be new for Ann and old for Bob on the same item; the mark names whoever it is new for when
//   that is not everyone on the item.
//
// THE WHOLE LIST, NEVER THE VIEW (R9). The callers hand in every item of both tabs as `listTrips` returned them. A list
// narrowed by the year filter, the `who` focus or the tab would drop the earlier visits that make a place old, so a filter
// would change the marks; the page scans (newPlacesUi NP-W7) check that no narrowed list reaches these functions.
//
// UNKNOWN IS NEITHER NEW NOR OLD. An undated item, an item with nobody on it, and a draft whose period is not complete and
// valid get no mark at all. A failed history read is the caller's `null` and draws nothing; it is never an empty history,
// which would call every place new.
//
// Pure and server/client neutral: no React, no Next, no database, no clock. Inputs are never mutated or reordered; outputs
// come in a fixed order (country, state, park; within one category by identity text; members ascending).

import type { CityParentKind } from '@b8/contracts/travelCities';
import { isPlaceInCatalog, type PlaceKind } from '@b8/contracts/places';
import { tripPeriodProblem, type TripPrecision, type TripTab } from '@b8/contracts/trips';
import { periodStartOf } from '@/lib/domain/trips';

/** The three words a place is counted and named by: a territory is a country (TR1q, PL5a). */
export type NewPlaceCategory = 'country' | 'state' | 'park';

/** A place as an item lists it: a catalog place, or a typed place whose `kind`/`code` are its parent's. */
export interface NewPlaceHold {
  kind: PlaceKind;
  code: string;
  name?: string | undefined;
}

/** A city as an item lists it: only its parent matters here. */
export interface NewCityHold {
  parentKind: CityParentKind;
  code: string;
}

/**
 * One item of the history (R14): exactly what the rule reads. `newPlaceHistory` builds it from a `TripSummary`; a full
 * summary is also accepted as it is (the extra keys are ignored).
 */
export interface NewPlaceItem {
  id: number;
  periodStart: string | null;
  tab: TripTab;
  memberIds: readonly number[];
  places: readonly NewPlaceHold[];
  cities: readonly NewCityHold[];
}

/** One first-time place of an item: its identity, its category, and the members it is new for (ascending, never empty). */
export interface NewPlaceMark {
  kind: PlaceKind;
  code: string;
  category: NewPlaceCategory;
  memberIds: number[];
}

/**
 * An item being added or edited (R10, R11): the Add form's typed state, or the item page's live item. `id` is `null` for a
 * new item; an existing item's id is left out of the history, because its stored copy must not clear its own places.
 */
export interface NewPlaceDraft {
  id: number | null;
  dated: boolean;
  precision: TripPrecision;
  start: string;
  /** Blank is a one-unit period, as the form sends it. */
  end: string;
  memberIds: readonly number[];
  places: readonly NewPlaceHold[];
  cities: readonly NewCityHold[];
}

/** Member names by id, as the page already shows them. */
export type NewPlaceNames = ReadonlyMap<number, string> | Readonly<Record<number, string>>;

const CATEGORY_ORDER: readonly NewPlaceCategory[] = ['country', 'state', 'park'];

function categoryOf(kind: PlaceKind): NewPlaceCategory {
  return kind === 'territory' ? 'country' : kind;
}

/** `<kind>:<code>`, the one identity of a held place. */
function identity(kind: PlaceKind, code: string): string {
  return `${kind}:${code}`;
}

/** The identity a place entry holds (a typed place holds its parent), or `null` for a code outside the catalog. */
function placeIdentity(p: NewPlaceHold): string | null {
  return isPlaceInCatalog(p.kind, p.code) ? identity(p.kind, p.code) : null;
}

/** The identity a city holds (its parent), or `null` for the orphans the map ignores: the US as a country, an unknown code. */
function cityIdentity(c: NewCityHold): string | null {
  if (c.parentKind === 'country' && c.code === 'US') return null;
  return isPlaceInCatalog(c.parentKind, c.code) ? identity(c.parentKind, c.code) : null;
}

/** Every identity an item holds (R1), each once. */
function holdsOf(item: { places: readonly NewPlaceHold[]; cities: readonly NewCityHold[] }): Set<string> {
  const out = new Set<string>();
  for (const p of item.places) {
    const key = placeIdentity(p);
    if (key !== null) out.add(key);
  }
  for (const c of item.cities) {
    const key = cityIdentity(c);
    if (key !== null) out.add(key);
  }
  return out;
}

/** Whether Y is earlier than X (R4): undated before dated, else the first days as text. Never an item before itself. */
function isEarlier(y: string | null, x: string | null): boolean {
  if (x === null) return false;
  return y === null || y < x;
}

/** Distinct and ascending, as a fresh array. */
function ascending(ids: readonly number[]): number[] {
  return [...new Set(ids)].sort((a, b) => a - b);
}

/** A previous visit held in the index: its id, its first day and its members. */
interface Visit {
  id: number;
  periodStart: string | null;
  members: ReadonlySet<number>;
}

/** The Past items of the history by the identities they hold, so a lookup never walks the whole list per place. */
function visitIndex(history: readonly NewPlaceItem[]): Map<string, Visit[]> {
  const out = new Map<string, Visit[]>();
  for (const y of history) {
    if (y.tab !== 'past') continue;
    const visit: Visit = { id: y.id, periodStart: y.periodStart, members: new Set(y.memberIds) };
    for (const key of holdsOf(y)) {
      const list = out.get(key);
      if (list === undefined) out.set(key, [visit]);
      else list.push(visit);
    }
  }
  return out;
}

/** The members (ascending) for whom `key` is new on a subject with this first day, id and member list. */
function newMembers(index: Map<string, Visit[]>, key: string, subject: { id: number | null; periodStart: string | null; members: readonly number[] }): number[] {
  if (subject.periodStart === null) return [];
  const visits = (index.get(key) ?? []).filter((y) => y.id !== subject.id && isEarlier(y.periodStart, subject.periodStart));
  return subject.members.filter((m) => !visits.some((y) => y.members.has(m)));
}

/** The marks of one subject over the index, in the fixed order. */
function marksFor(index: Map<string, Visit[]>, subject: { id: number | null; periodStart: string | null; memberIds: readonly number[]; holds: Set<string> }): NewPlaceMark[] {
  if (subject.periodStart === null || subject.memberIds.length === 0) return [];
  const members = ascending(subject.memberIds);
  const out: NewPlaceMark[] = [];
  for (const key of subject.holds) {
    const memberIds = newMembers(index, key, { id: subject.id, periodStart: subject.periodStart, members });
    if (memberIds.length === 0) continue;
    const at = key.indexOf(':');
    const kind = key.slice(0, at) as PlaceKind;
    out.push({ kind, code: key.slice(at + 1), category: categoryOf(kind), memberIds });
  }
  return out.sort((a, b) => {
    const c = CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category);
    if (c !== 0) return c;
    const x = identity(a.kind, a.code);
    const y = identity(b.kind, b.code);
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

/**
 * The first-time places of every item of the household list (R5), by item id; an item with none maps to `[]`. `items` must
 * be the WHOLE list of both tabs (R9); each item is judged against all the others.
 */
export function firstTimePlaces(items: readonly NewPlaceItem[]): Map<number, NewPlaceMark[]> {
  const index = visitIndex(items);
  const out = new Map<number, NewPlaceMark[]>();
  for (const x of items) {
    out.set(x.id, marksFor(index, { id: x.id, periodStart: x.periodStart, memberIds: x.memberIds, holds: holdsOf(x) }));
  }
  return out;
}

/**
 * The first day of a draft's period, or `null` while it is undated ("No date"), incomplete or invalid (R11): unknown is
 * never treated as dated, so an unfinished period draws nothing.
 */
export function draftPeriodStart(d: Pick<NewPlaceDraft, 'dated' | 'precision' | 'start' | 'end'>): string | null {
  if (!d.dated || d.start === '') return null;
  const end = d.end === '' ? d.start : d.end;
  if (tripPeriodProblem(d.precision, d.start, end) !== null) return null;
  return periodStartOf(d.precision, d.start);
}

/** The first-time places of a draft against the history (R10, R11); the draft's own id is left out of the history. */
export function newPlacesForDraft(history: readonly NewPlaceItem[], draft: NewPlaceDraft): NewPlaceMark[] {
  return marksFor(visitIndex(history), { id: draft.id, periodStart: draftPeriodStart(draft), memberIds: draft.memberIds, holds: holdsOf(draft) });
}

/**
 * The members (ascending) for whom adding the catalog place `place` to the draft would make it a first time (R12), or `[]`.
 * A place already on the draft answers `[]`: picking it again is refused, so it offers nothing new.
 */
export function wouldBeNew(history: readonly NewPlaceItem[], draft: NewPlaceDraft, place: { kind: PlaceKind; code: string }): number[] {
  if (draft.places.some((p) => p.name === undefined && p.kind === place.kind && p.code === place.code)) return [];
  const key = placeIdentity(place);
  const periodStart = draftPeriodStart(draft);
  if (key === null || periodStart === null || draft.memberIds.length === 0) return [];
  return newMembers(visitIndex(history), key, { id: draft.id, periodStart, members: ascending(draft.memberIds) });
}

const COUNT_WORDS: Record<NewPlaceCategory, [string, string]> = {
  country: ['country', 'countries'],
  state: ['state', 'states'],
  park: ['park', 'parks'],
};

/**
 * The list row's one line (R8): `New: 1 country, 2 states, 1 park`, the non-zero counts of distinct identities in the fixed
 * order, or `''` when nothing is new (never a zero count).
 */
export function newPlaceSummary(marks: readonly NewPlaceMark[]): string {
  const seen = new Set<string>();
  const counts: Record<NewPlaceCategory, number> = { country: 0, state: 0, park: 0 };
  for (const m of marks) {
    const key = identity(m.kind, m.code);
    if (seen.has(key) || m.memberIds.length === 0) continue;
    seen.add(key);
    counts[m.category] += 1;
  }
  const parts = CATEGORY_ORDER.filter((c) => counts[c] > 0).map((c) => `${counts[c]} ${COUNT_WORDS[c][counts[c] === 1 ? 0 : 1]}`);
  return parts.length === 0 ? '' : `New: ${parts.join(', ')}`;
}

function nameOf(names: NewPlaceNames, id: number): string | undefined {
  const name = names instanceof Map ? names.get(id) : (names as Readonly<Record<number, string>>)[id];
  return typeof name === 'string' && name !== '' ? name : undefined;
}

/**
 * The words of a mark (R6, R7): `New` when the place is new for everyone on the item, else `New for <names>` in ascending
 * member order (a member with no known name is left out; none left is plain `New`). With `category` the category word
 * follows "New" (`New state`, `New country for ZQNP Bob`), for a typed-place or city line that must not read as "this town
 * is new".
 */
export function newMarkText(mark: Pick<NewPlaceMark, 'category' | 'memberIds'>, itemMemberIds: readonly number[], names: NewPlaceNames, opts: { category?: boolean } = {}): string {
  const head = opts.category === true ? `New ${mark.category}` : 'New';
  const newFor = new Set(mark.memberIds);
  if (itemMemberIds.every((id) => newFor.has(id))) return head;
  const named = ascending(mark.memberIds).map((id) => nameOf(names, id)).filter((n): n is string => n !== undefined);
  return named.length === 0 ? head : `${head} for ${named.join(', ')}`;
}

/** A line of a places list: a place or a city, as `itemPlaceLines` and the form's chips hold them. */
export type NewPlaceLine = { type: 'place'; place: NewPlaceHold } | { type: 'city'; city: NewCityHold };

/**
 * Where each mark sits (R7), as an array parallel to `lines`: one mark per identity, on the catalog line of that place when
 * there is one, else on the first typed-place or city line (in the given order) that holds it, which then names the category.
 */
export function markLines(lines: readonly NewPlaceLine[], marks: readonly NewPlaceMark[]): ({ mark: NewPlaceMark; category: boolean } | null)[] {
  const out: ({ mark: NewPlaceMark; category: boolean } | null)[] = lines.map(() => null);
  for (const mark of marks) {
    const key = identity(mark.kind, mark.code);
    const heldAt = (l: NewPlaceLine) => (l.type === 'place' ? placeIdentity(l.place) : cityIdentity(l.city)) === key;
    const catalog = lines.findIndex((l) => l.type === 'place' && l.place.name === undefined && heldAt(l));
    if (catalog >= 0) { out[catalog] = { mark, category: false }; continue; }
    const other = lines.findIndex(heldAt);
    if (other >= 0) out[other] = { mark, category: true };
  }
  return out;
}

/**
 * The history handed to a client component (R14): per item only its id, first day, tab, members and what it holds. No
 * name, note, money, period label, typed place name or city name leaves the server in it.
 */
export function newPlaceHistory(trips: readonly NewPlaceItem[]): NewPlaceItem[] {
  return trips.map((t) => ({
    id: t.id,
    periodStart: t.periodStart,
    tab: t.tab,
    memberIds: [...t.memberIds],
    places: t.places.map((p) => ({ kind: p.kind, code: p.code })),
    cities: t.cities.map((c) => ({ parentKind: c.parentKind, code: c.code })),
  }));
}
