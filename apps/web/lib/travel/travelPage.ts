// Travel (TV1b) — the pure rules of the one Travel page: what its URL means, how the two lists are ordered and grouped,
// whom the `who` focus keeps, the roll-up's words, the request bodies the item form sends and which controls an item
// offers (plan/tasks/TV1-travel-unify/SPEC-TV1b.md Q1, Q4, Q5, Q8, Q10, Q11). No clock, no request, no SQL and no money
// arithmetic: "today" is always the 'YYYY-MM-DD' text the page read from Postgres's CURRENT_DATE, and every figure the page
// shows is the store's text, formatted where it is drawn.
//
// A PAGE HAS NOBODY TO REFUSE A BAD PARAMETER TO. Every resolver below falls back to its default for an absent, empty,
// repeated or unknown value and never throws, so `/travel?tab=garbage` is the Upcoming list, not an error page.
//
// THE LEGACY `tab` VALUES. Nights & Miles used `?tab=balances|trips|certificates|inbox` on `/travel` before it moved to
// `/travel/miles`. Those four exact lower-case words, as the ONLY `tab` in the URL, send the visitor on to Nights & Miles
// with every other parameter kept (`legacyMilesTarget`); a repeated `tab` or any other spelling is the Travel page. The
// two vocabularies therefore never meet: `upcoming` and `past` are never loyalty tabs, and `trips` never a Travel tab.

import {
  TRIP_YEAR_MAX,
  TRIP_YEAR_MIN,
  compareTripItemPlaces,
  tripPeriodProblem,
  tripPlaceRangeProblem,
  type TripDetail,
  type TripItemPlace,
  type TripItemPlaceKey,
  type TripMode,
  type TripPrecision,
  type TripSummary,
  type TripTab,
} from '@b8/contracts/trips';
import { PLACE_MAP_VIEWS, type PlaceMapView } from '@b8/contracts/places';
import { tripHasEnded } from '@b8/contracts/placePlans';
import { tripIsPast } from '@b8/contracts/travel';
import { placesHref, resolveWho } from '@/lib/places/params';
import { countryFlag } from '@/lib/places/flag';
import { periodEndOf, periodStartOf } from '@/lib/domain/trips';
import {
  cityIdentity, cityLabel, cityRepeatProblem, type CityParentKind, type CitySource, type TripCity, type TripCityRequest,
} from '@b8/contracts/travelCities';
import { cityMergePlan, mergedCities } from './cityRepeats';

/**
 * The Travel page's list tab: one of the item tabs, `all` (both lists, Upcoming first then Past), or `ongoing` (owner
 * 2026-12-28: the Upcoming items whose dates include today, see `itemIsOngoing`). `ongoing` is a page-level view only:
 * the contract's TripTab and the API never see it.
 */
export type TravelTab = TripTab | 'all' | 'ongoing';

export type TravelSearchParams = Record<string, string | string[] | undefined>;

/** What `/travel`'s URL asks for, every value already resolved to a known one. */
export interface TravelView {
  tab: TravelTab;
  map: PlaceMapView;
  /**
   * The year the lists are filtered to and the roll-up is drawn for, 2000 to 2100; `null` is All years (TR1j D1): both
   * lists unfiltered and no roll-up at all. Never a stand-in default year, never `0`.
   */
  year: number | null;
}

/** The four `tab` values Nights & Miles used on `/travel`, which now redirect to `/travel/miles`. */
export const LEGACY_MILES_TABS = ['balances', 'trips', 'certificates', 'inbox'] as const;

/** A single, exactly spelled value of `key`, or undefined (absent, empty or repeated). */
function single(params: TravelSearchParams | undefined, key: string): string | undefined {
  const v = params?.[key];
  return typeof v === 'string' && v !== '' ? v : undefined;
}

/**
 * The year of a URL: exactly four ASCII digits naming 2000 to 2100, else `null`, which is All years (TR1j D2). Before
 * TR1j anything else fell back to the year after today's, which made a bare `/travel` load and draw next year's roll-up;
 * the owner asked for an "All years" state instead, so there is no default year any more and no clock is consulted.
 * The regular expression is the whole check on purpose: `Number()` and `parseInt` would accept ` 2030`, `+2030`, `2e3`
 * or `2030.0`, and a value the page rejected must never reach a link.
 */
export function resolveTravelYear(raw: string | undefined): number | null {
  if (raw === undefined || !/^[0-9]{4}$/.test(raw)) return null;
  const y = Number(raw);
  return y >= TRIP_YEAR_MIN && y <= TRIP_YEAR_MAX ? y : null;
}

/**
 * The view a URL asks for (Q1). `bucket` and anything else unknown are ignored; nothing throws. The second parameter is
 * kept, unused, since TR1j: the page's literal call `resolveTravelParams(params, today)` is pinned by three existing
 * source scans, and "today" no longer decides anything here (it used to pick the default roll-up year).
 */
export function resolveTravelParams(params: TravelSearchParams | undefined, _today: string): TravelView {
  const asked0 = single(params, 'tab');
  const tab: TravelTab = asked0 === 'past' || asked0 === 'all' || asked0 === 'ongoing' ? asked0 : 'upcoming';
  const asked = single(params, 'map');
  const map = PLACE_MAP_VIEWS.find((v) => v === asked) ?? 'world';
  return { tab, map, year: resolveTravelYear(single(params, 'year')) };
}

/** The focused member: a single path-id shaped decimal naming a current member, else `null` (Everyone). */
export function resolveTravelWho(params: TravelSearchParams | undefined, memberIds: readonly number[]): number | null {
  return resolveWho(params, memberIds);
}

/**
 * Where a legacy Nights & Miles URL goes, or `null` when the URL is the Travel page's own. Only a SINGLE `tab` whose value
 * is exactly one of `LEGACY_MILES_TABS` redirects. The query is rebuilt from the parsed parameters in the order they
 * arrived (a repeated key keeps its values in order); the path is relative, never an absolute host.
 */
export function legacyMilesTarget(params: TravelSearchParams | undefined): string | null {
  const tab = params?.tab;
  if (typeof tab !== 'string' || !(LEGACY_MILES_TABS as readonly string[]).includes(tab)) return null;
  const parts: string[] = [];
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value === undefined) continue;
    for (const v of Array.isArray(value) ? value : [value]) parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(v)}`);
  }
  return `/travel/miles?${parts.join('&')}`;
}

/**
 * The Travel page's URL for a view: map, tab, the year when given, `who` last. It IS `placesHref`, which the map switch and
 * the member chips already call, so the tabs, the switch and the chips cannot disagree about the URL.
 */
export function travelHref(view: { map: PlaceMapView; tab: TravelTab; who?: number | null; year?: number | null }): string {
  return placesHref(view);
}

// ─── The two lists ───────────────────────────────────────────────────────────────────────────

/** What the Past order reads of an item. */
export interface PastOrderKey {
  id: number;
  periodStart: string | null;
  periodEnd: string | null;
}

/**
 * The Past order of the PAGE (Q4, TV1a N1): the period's START day descending, then its END day descending, then id
 * descending; undated items after every dated one, id descending. Ordering by start ranks a converted visit of this year
 * (a year period ends on 31 December) as 1 January of its year, among that year's trips by when they began, instead of
 * above every trip that ended this year. 'YYYY-MM-DD' text compares as the calendar does. The API's own order is unchanged.
 */
export function comparePastItems(a: PastOrderKey, b: PastOrderKey): number {
  if (a.periodStart === null || b.periodStart === null) {
    if (a.periodStart !== null) return -1;
    if (b.periodStart !== null) return 1;
    return b.id - a.id;
  }
  if (a.periodStart !== b.periodStart) return a.periodStart < b.periodStart ? 1 : -1;
  const ae = a.periodEnd ?? '';
  const be = b.periodEnd ?? '';
  if (ae !== be) return ae < be ? 1 : -1;
  return b.id - a.id;
}

/** One tab's rows as the page draws them: the dated rows, then (Past only) the "Date unknown" group. */
export interface TravelListGroups<T> {
  dated: T[];
  /** The undated items; always empty on Upcoming. The "Date unknown" heading is drawn exactly when this is not empty. */
  undated: T[];
}

/**
 * The page's grouping of a tab's already fetched items. Upcoming keeps the API order (soonest first; pending "Did you
 * go?" items, whose dates are past, lead it) and has no undated group: an undated item is never upcoming. Past is
 * re-ordered by `comparePastItems` and split into the dated rows and the undated group. Never drops a row.
 */
export function groupForTab<T extends PastOrderKey & { tab?: TripTab }>(tab: TravelTab, items: readonly T[]): TravelListGroups<T> {
  if (tab === 'upcoming' || tab === 'ongoing') return { dated: [...items], undated: [] };
  if (tab === 'all') {
    // All: the Upcoming rows in their API order, then the Past rows in the Past order, undated last.
    const past = groupForTab('past', items.filter((t) => t.tab === 'past'));
    return { dated: [...items.filter((t) => t.tab !== 'past'), ...past.dated], undated: past.undated };
  }
  const sorted = [...items].sort(comparePastItems);
  const dated: T[] = [];
  const undated: T[] = [];
  for (const t of sorted) (t.periodStart === null ? undated : dated).push(t);
  return { dated, undated };
}

/**
 * The items the `who` focus keeps (Q8): every item for Everyone (`null`), including one with no members; otherwise only the
 * items that list `who` among their members, order kept. The roll-up is never passed through this: a budget is the household's.
 */
export function itemsForWho<T extends { memberIds: readonly number[] }>(items: readonly T[], who: number | null): T[] {
  const out: T[] = [];
  for (const t of items) if (who === null || t.memberIds.includes(who)) out.push(t);
  return out;
}

// ─── The year filter (TR1j) ──────────────────────────────────────────────────────────────────

/** What the year filter reads of an item: its period, as the 'YYYY-MM-DD' text the API answers. */
export interface YearPeriodKey {
  periodStart: string | null;
  periodEnd: string | null;
}

/**
 * Whether an item's period touches the calendar year `year` (TR1j D3): it is dated at both ends, it starts on or before
 * 31 December and it ends on or after 1 January. Both bounds are inclusive, so a trip ending on New Year's Day is in that
 * year and a Dec-Jan trip is in BOTH years. This is the OVERLAP rule, deliberately not the roll-up's start-year rule
 * (an item counts in the roll-up of the year it starts); the page shows both and the roll-up's footnote says which is
 * which. A period with a null end is undated (the contract nulls the two together, so a half-null period is never
 * expected, and is not guessed at). 'YYYY-MM-DD' text compares as the calendar does, so no `Date` and no clock.
 */
export function itemOverlapsYear(item: YearPeriodKey, year: number): boolean {
  if (item.periodStart === null || item.periodEnd === null) return false;
  return item.periodStart <= `${year}-12-31` && item.periodEnd >= `${year}-01-01`;
}

/**
 * The items of a year, in their given order (TR1j D3, D5): a copy of every item, undated ones included, for All years
 * (`null`); otherwise only the items `itemOverlapsYear` keeps. Never reorders and never mutates, so `groupForTab`'s order
 * is untouched whichever way round it and `itemsForWho` are applied.
 */
export function itemsForYear<T extends YearPeriodKey>(items: readonly T[], year: number | null): T[] {
  if (year === null) return [...items];
  return items.filter((t) => itemOverlapsYear(t, year));
}

/**
 * The years the Year select offers (TR1j D4): every calendar year in 2000..2100 that an item's period touches, plus the
 * chosen year, newest first, each once. The items are both tabs' after the `who` focus (owner 2026-12-28: a past or
 * future year has no switch, so every year must be reachable from any tab); a year only another member travelled in
 * would be a dead choice and is not offered. An undated item adds nothing. The chosen year is always offered, even with nothing in it,
 * so a bookmarked empty year still shows where you are. Years are read from the first four characters of the
 * 'YYYY-MM-DD' text and clamped to 2000..2100 before the loop, so a period ending past 2100 cannot run away.
 */
export function yearChoices(items: readonly YearPeriodKey[], chosen: number | null): number[] {
  const years = new Set<number>();
  if (chosen !== null) years.add(chosen);
  for (const t of items) {
    if (t.periodStart === null || t.periodEnd === null) continue;
    const from = Math.max(TRIP_YEAR_MIN, Number(t.periodStart.slice(0, 4)));
    const to = Math.min(TRIP_YEAR_MAX, Number(t.periodEnd.slice(0, 4)));
    if (!Number.isInteger(from) || !Number.isInteger(to)) continue;
    for (let y = from; y <= to; y++) years.add(y);
  }
  return [...years].sort((a, b) => b - a);
}

/** The one sentence of a chosen year with nothing in the open tab (TR1j D8). The year is a resolved number, never null. */
export function yearEmptySentence(tab: TravelTab, year: number): string {
  if (tab === 'all') return `Nothing in ${year}.`;
  if (tab === 'ongoing') return `Nothing ongoing in ${year}.`;
  return tab === 'upcoming' ? `No upcoming items in ${year}.` : `No past items in ${year}.`;
}

// ─── The switch per year, and Ongoing (owner 2026-12-28) ─────────────────────────────────────

/** What `itemIsOngoing` reads of an item. */
export interface OngoingKey {
  periodStart: string | null;
  periodEnd: string | null;
  precision: string | null;
  tab?: TripTab;
}

/**
 * Whether an item is under way on `today` ('YYYY-MM-DD', Postgres's CURRENT_DATE): it is on Upcoming (not marked went,
 * no pending "Did you go?"), dated by day or month, and its period includes today, both ends inclusive. A year-only item
 * is never ongoing, or it would be ongoing all year.
 */
export function itemIsOngoing(item: OngoingKey, today: string): boolean {
  if (item.tab !== undefined && item.tab !== 'upcoming') return false;
  if (item.precision === null || item.precision === 'year' || item.periodStart === null || item.periodEnd === null) return false;
  return item.periodStart <= today && today <= item.periodEnd;
}

/** What the page draws for a URL's tab: the list's tab, and which tabs the switch offers (`null`: no switch at all). */
export interface TravelListView {
  tab: TravelTab;
  tabs: TravelTab[] | null;
}

/**
 * The list view of a year (owner 2026-12-28). The current year and All years draw the switch: Upcoming (only when one
 * of `items` is on it, owner 2026-12-30), Ongoing (only when one of `items` is ongoing), Past (only when one is on it)
 * and All, and no switch at all when only one tab would stand beside All (owner 2026-12-31); asked for Ongoing with nothing ongoing, the list is Upcoming. Any other
 * year draws no switch and lists everything in it (`all`): a past year is all past, a future one all upcoming. `items`
 * are the year's items after the `who` focus; `today` is CURRENT_DATE, so the current year is read from it, not a clock.
 */
export function listViewFor<T extends OngoingKey>(asked: TravelTab, year: number | null, items: readonly T[], today: string): TravelListView {
  if (year !== null && year !== Number(today.slice(0, 4))) return { tab: 'all', tabs: null };
  const ongoing = items.some((t) => itemIsOngoing(t, today));
  // Upcoming only when something is on it (owner 2026-12-30); an ongoing item is an Upcoming one, so no Upcoming means
  // no Ongoing either, and a URL asking for either opens Past.
  const upcoming = items.some((t) => t.tab === 'upcoming');
  // Past likewise only when something is on it (owner 2026-12-31), and a switch left with one list tab beside All
  // ("Past | All", "Upcoming | All") shows the same rows twice, so it is not drawn and the list is All.
  const past = items.some((t) => t.tab === 'past');
  const tabs: TravelTab[] = [...(upcoming ? ['upcoming' as const] : []), ...(ongoing ? ['ongoing' as const] : []), ...(past ? ['past' as const] : []), 'all'];
  if (tabs.length <= 2) return { tab: 'all', tabs: null };
  if (!upcoming && (asked === 'upcoming' || asked === 'ongoing')) return { tab: 'past', tabs };
  if (!past && asked === 'past') return { tab: 'upcoming', tabs };
  return { tab: asked === 'ongoing' && !ongoing ? 'upcoming' : asked, tabs };
}

/** The items of a list tab, order kept: Upcoming or Past by the item's own tab, Ongoing by `itemIsOngoing`, All every one. */
export function itemsForTab<T extends OngoingKey>(tab: TravelTab, items: readonly T[], today: string): T[] {
  if (tab === 'all') return [...items];
  if (tab === 'ongoing') return items.filter((t) => itemIsOngoing(t, today));
  return items.filter((t) => t.tab === tab);
}

/** Whether a row draws its money block (Q3): only with a budget, a planned line or a linked charge. */
export function showsMoney(t: Pick<TripSummary, 'budget' | 'lineCount' | 'chargeCount'>): boolean {
  return t.budget !== null || t.lineCount > 0 || t.chargeCount > 0;
}

// ─── The roll-up's words (Q5) ────────────────────────────────────────────────────────────────

/** "Planned (1 item)", "Planned (2 items)", "Planned (0 items)". */
export function rollupCountLabel(count: number): string {
  return `Planned (${count} item${count === 1 ? '' : 's'})`;
}

export const ROLLUP_FOOTNOTE =
  'An item counts in the year it starts, with its budget when it has one, otherwise its planned items. An item with no date is never counted.';

/** A roll-up year link: the tab is kept and nothing else is added. */
export function rollupYearHref(tab: TravelTab, year: number): string {
  return `/travel?tab=${tab}&year=${year}`;
}

// ─── Which controls an item offers (Q10) ─────────────────────────────────────────────────────

/** What the control rules read of an item. */
export interface ItemControlInput {
  periodEnd: string | null;
  went: boolean;
  needsConfirm: boolean;
}

/**
 * Whether the edit form offers "We already went": when `went` is already true (so it can be unticked), or when the item is
 * dated, its period has not ended on `today` (the end day itself has not ended), and it is not pending a "Did you go?"
 * answer. Hidden for undated, ended and pending items.
 */
export function offersAlreadyWent(item: ItemControlInput, today: string): boolean {
  if (item.went) return true;
  if (item.needsConfirm || item.periodEnd === null) return false;
  return !tripHasEnded(item.periodEnd, today);
}

/** Whether the form offers "No date": never on a pending item, which the server refuses to undate (400). */
export function offersNoDate(item: Pick<ItemControlInput, 'needsConfirm'> | null): boolean {
  return item === null || !item.needsConfirm;
}

// ─── Request bodies (Q10, Q11) ───────────────────────────────────────────────────────────────

/** The item form's state. Text fields as typed; the period is used only when `dated`. */
export interface TravelItemFormValue {
  name: string;
  note: string;
  /** As typed; blank is no budget. */
  budget: string;
  dated: boolean;
  precision: TripPrecision;
  start: string;
  /** Blank is a one-unit period: the end is the start. */
  end: string;
  places: TripItemPlaceKey[];
  /** PL4: the item's cities; replaced independently of `places`. */
  cities: FormCity[];
  memberIds: number[];
  went: boolean;
  /**
   * TR1u (R6, G3 B1): the date the user last GAVE each place and city, keyed by `dateSourceKey`, apart from the date the
   * field SHOWS (`visitedOn` on the entry). Only the date field, `formValueOf`, and removing an entry change it. A period
   * change derives every shown date from it again (`blankStaleDates`), so a date hidden by a half-typed or narrowed period
   * comes back when the period admits it again, instead of being lost to a backspace. The request builders read only the
   * shown dates; this map is never sent.
   *
   * TR1av (R9): the END of a range the user gave is kept here too, under the same key with the `until\u0000` prefix
   * (`untilSourceKey`), so a range blanked whole by a period change comes back whole when the period admits it again.
   */
  dateSource: Readonly<Record<string, string>>;
  /**
   * TR1aw (R12): the Add form's trip type; absent or null is None. Optional so every form value built before the feature is
   * still one, and an untouched form (which never sets it) sends exactly the body it sent before.
   */
  mode?: TripMode | null;
  /** TR1aw (R12): the departure airport picked for an Air item; absent or null sends no airport. */
  departureAirport?: string | null;
}

// ─── Trip type (TR1aw, plan/tasks/TR1aw-trip-mode/SPEC.md R11, R12, DQ4) ────────────────────────────────────────────────

/**
 * The departure airports an airport select offers: the household's fare-watch home airports in the order fare watch stores
 * them, then the item's stored code when it is not among them (DQ4: a code that left fare watch is still a real airport and is
 * kept). Empty when there are neither: the select is then not drawn. The first entry is the default an item becoming Air gets.
 */
export function airportOptions(homeAirports: readonly string[], stored: string | null): string[] {
  const out = [...homeAirports];
  if (stored !== null && !out.includes(stored)) out.push(stored);
  return out;
}

// ─── Cities (PL4, plan/tasks/PL4-travel-cities/SPEC.md R1, R2, R11, R18) ───────────────────────────────────────────────

/**
 * A city as the form holds it: the name and parent it shows, and how to send it. A city picked from the search carries its
 * `listKey`; a stored city carries its `source` and goes back in the typed form (the server keeps a stored city that has a
 * position exactly as it is); a typed "not in the list" town carries neither.
 */
export interface FormCity {
  name: string;
  parentKind: CityParentKind;
  code: string;
  listKey?: string;
  source?: CitySource;
  /** TR1u: the city's visit day as the date field holds it ('YYYY-MM-DD'); null or absent for none. */
  visitedOn?: string | null;
  /** TR1av: the end of the city's visit range as the end field holds it; null or absent for a single day. */
  visitedUntil?: string | null;
  /**
   * TR1ay: which copy of a repeated city this is, on the second and later copies only (1, 2, …; unique among the copies of
   * one identity in the form). It keeps each copy's `dateSource` entry and chip key apart; the first copy, and every city
   * held once, carries no key, so such an entry is exactly the object it was before. Never sent.
   */
  copy?: number;
}

/** The sentence beside an unresolved city: it is pinned on its state or country, not at a point of its own (R11). */
export const CITY_UNRESOLVED_TEXT = 'No pin of its own';

/** A city's flag: its parent country's; a US state parent shows the United States flag (R18). */
export function cityFlag(c: { parentKind: CityParentKind; code: string }): string | null {
  return countryFlag(c.parentKind === 'state' ? 'US' : c.code);
}

/**
 * How the /travel list row and the trip page name a town (owner 2026-12-31, TR1ai2): a US state parent reads as its
 * two-letter code, "Atlanta, GA"; a country parent keeps the country's name. The bare name when the parent is unknown.
 * Serves PL4 cities and older typed places ("Name" inside a state) alike; a catalog place without a name is not a town.
 */
export function shortTownLabel(c: { name: string; parentKind: CityParentKind; code: string }): string {
  if (c.parentKind === 'state') return `${c.name}, ${c.code}`;
  return cityLabel(c) ?? c.name;
}

/** 'Zqtown, Illinois' with the parent's flag before it, as one line of text; the bare name when the parent is unknown. */
export function cityText(c: { name: string; parentKind: CityParentKind; code: string }): string {
  const label = cityLabel(c) ?? c.name;
  const flag = cityFlag(c);
  return flag === null ? label : `${flag} ${label}`;
}

/** A form city as the request carries it: `{ listKey }` for a search pick, else `{ parentKind, code, name }`. */
function cityForRequest(c: FormCity): TripCityRequest {
  return c.listKey !== undefined ? { listKey: c.listKey } : { parentKind: c.parentKind, code: c.code, name: c.name };
}

/**
 * TR1ay: whether two city lists hold the same VISITS, whatever their order: the same identities with the same start and end
 * days, each as often. For lists that hold every city once this is exactly "the same cities with the same dates".
 */
function sameCityVisits(a: readonly Pick<FormCity, 'name' | 'parentKind' | 'code' | 'visitedOn' | 'visitedUntil'>[], b: readonly Pick<FormCity, 'name' | 'parentKind' | 'code' | 'visitedOn' | 'visitedUntil'>[]): boolean {
  const sig = (x: readonly Pick<FormCity, 'name' | 'parentKind' | 'code' | 'visitedOn' | 'visitedUntil'>[]) =>
    x.map((c) => `${cityIdentity(c)}\u0000${dateOf(c.visitedOn) ?? ''}\u0000${untilOf(c.visitedOn, c.visitedUntil) ?? ''}`).sort();
  const x = sig(a);
  const y = sig(b);
  return x.length === y.length && x.every((k, i) => k === y[i]);
}

/** Whether two city lists name the same cities (by the contract's identity), whatever their order. */
export function sameCities(a: readonly Pick<FormCity, 'name' | 'parentKind' | 'code'>[], b: readonly Pick<FormCity, 'name' | 'parentKind' | 'code'>[]): boolean {
  if (a.length !== b.length) return false;
  const x = new Set(a.map(cityIdentity));
  return b.every((c) => x.has(cityIdentity(c)));
}

/** A stored city as the form starts with it (TR1ay: `copy` is its occurrence among the copies of its identity, from 1). */
function formCityOf(c: TripCity, copy = 0): FormCity {
  return { name: c.name, parentKind: c.parentKind, code: c.code, source: c.source, visitedOn: c.visitedOn ?? null, ...untilKey(c.visitedOn, c.visitedUntil), ...(copy > 0 ? { copy } : {}) };
}

/** TR1ay: the stored cities as the form holds them, the second and later copies of a repeated city numbered (`copy`). */
function formCitiesOf(cities: readonly TripCity[]): FormCity[] {
  const seen = new Map<string, number>();
  return cities.map((c) => {
    const n = seen.get(cityIdentity(c)) ?? 0;
    seen.set(cityIdentity(c), n + 1);
    return formCityOf(c, n);
  });
}

/**
 * TR1ay (R9): the form with `city` appended. A city the form already holds is added as one more copy (the next free `copy`
 * number), with an empty start, whatever the caller passed: a repeat needs its own date, typed in its own field.
 */
export function addFormCity(v: TravelItemFormValue, city: FormCity): TravelItemFormValue {
  const same = v.cities.filter((c) => cityIdentity(c) === cityIdentity(city));
  if (same.length === 0) return { ...v, cities: [...v.cities, city] };
  const { visitedOn: _on, visitedUntil: _until, copy: _copy, ...rest } = city;
  const copy = Math.max(0, ...same.map((c) => c.copy ?? 0)) + 1;
  return { ...v, cities: [...v.cities, { ...rest, visitedOn: null, copy }] };
}

/**
 * TR1ay (R9, R10): the state of the form's repeated cities. `problem` is the contract's repeat rule (`cityRepeatProblem`) over
 * the copies the user is still dating, so a copy with no start, or two copies sharing a day, holds the Save back. A copy that
 * a period change blanked (it has a date in `dateSource` the typed period no longer admits) is not a problem but a merge:
 * `merges` counts the copies the server's merge (`cityMergePlan`, the same decision) would drop, and the form says so instead.
 */
export function formCityRepeat(v: Pick<TravelItemFormValue, 'cities' | 'dateSource'>): { problem: 'undated' | 'overlap' | null; merges: number } {
  const blanked = (c: FormCity) => dateOf(c.visitedOn) === null && citySourceKey(c) in v.dateSource;
  const judged = v.cities.filter((c) => !blanked(c));
  const problem = cityRepeatProblem(judged.map((c) => ({ identity: cityIdentity(c), visitedOn: dateOf(c.visitedOn), visitedUntil: untilOf(c.visitedOn, c.visitedUntil) })));
  if (problem !== null) return { problem, merges: 0 };
  return { problem: null, merges: cityMergePlan(v.cities.map((c) => ({ ...c, visitedOn: dateOf(c.visitedOn) }))).removed.length };
}

/**
 * TR1ay: the form's cities as a request list may carry them: the copies a period change left undated beside a sibling are
 * merged as the server would merge them (`mergedCities`), so the list never breaks the repeat rule. A list with no such copy
 * is returned as it is.
 */
function sendableCities(cities: readonly FormCity[]): FormCity[] {
  return mergedCities(cities.map((c) => ({ ...c, visitedOn: dateOf(c.visitedOn) })));
}

/** The answer "Yes" to "Did you go?": exactly this body, nothing else, so nothing but the answer can change. */
export const YES_BODY: { went: true } = { went: true };

/** A blank (or only spaces) budget is `null`, anything else as typed; the server checks and stores it. */
function budgetText(text: string): string | null {
  const t = text.trim();
  return t === '' ? null : t;
}

/** A place as the request carries it: `name` only on a typed place. */
function placeForRequest(p: TripItemPlaceKey): TripItemPlaceKey {
  return p.name === undefined ? { kind: p.kind, code: p.code } : { kind: p.kind, code: p.code, name: p.name };
}

const placeKey = (p: TripItemPlaceKey) => `${p.kind}\u0000${p.code}\u0000${p.name === undefined ? '' : p.name.trim().toLowerCase()}`;

/** Whether two place lists name the same places, whatever their order. */
export function samePlaces(a: readonly TripItemPlaceKey[], b: readonly TripItemPlaceKey[]): boolean {
  if (a.length !== b.length) return false;
  const x = [...a].sort(compareTripItemPlaces).map(placeKey);
  const y = [...b].sort(compareTripItemPlaces).map(placeKey);
  return x.every((k, i) => k === y[i]);
}

/** Whether two member lists name the same members, whatever their order. */
export function sameMembers(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  const x = [...a].sort((m, n) => m - n);
  const y = [...b].sort((m, n) => m - n);
  return x.every((id, i) => id === y[i]);
}

// ─── Place dates (TR1u, plan/tasks/TR1u-place-visit-date/SPEC.md R2, R4, R6, R7) ────────────────────────────────────────

/** A form date as the request means it: a day text, or null for none (an emptied date field is '' and means none). */
function dateOf(d: string | null | undefined): string | null {
  return typeof d === 'string' && d !== '' ? d : null;
}

/**
 * TR1av: the end of a range as the request means it: a day strictly after a day start, else null (no start, no end, or an
 * end equal to the start, which is a single day). An end before the start never reaches a request: the end field's `min`
 * is the start, moving the start past the end drops the end (`setPlaceDate`), and the inline editor refuses it.
 */
function untilOf(on: string | null | undefined, until: string | null | undefined): string | null {
  const start = dateOf(on);
  const end = dateOf(until);
  return start === null || end === null || end <= start ? null : end;
}

/**
 * TR1av: `{ visitedUntil }` when the entry has a usable end, else nothing. The form state carries the key only on an entry
 * with a range, so an entry without one is exactly the object it was before this task.
 */
function untilKey(on: string | null | undefined, until: string | null | undefined): { visitedUntil?: string } {
  const end = untilOf(on, until);
  return end === null ? {} : { visitedUntil: end };
}

/**
 * Whether any entry of `now` carries a different date than the same entry (same identity) of `stored`. Called only when the
 * two lists name the same entries, so a changed date alone still counts as a change and sends the list (R6). TR1av: a
 * changed END alone counts too (R9).
 */
function datesDiffer<T extends { visitedOn?: string | null; visitedUntil?: string | null }>(now: readonly T[], stored: readonly T[], key: (x: T) => string): boolean {
  const range = (x: T) => `${dateOf(x.visitedOn) ?? ''}\u0000${untilOf(x.visitedOn, x.visitedUntil) ?? ''}`;
  const before = new Map(stored.map((x) => [key(x), range(x)]));
  return now.some((x) => before.get(key(x)) !== range(x));
}

/**
 * A place as an Edit sends it: every entry carries `visitedOn`, the day or `null`, so absent (keep) is never sent (R6).
 * TR1av (R9): and `visitedUntil` likewise, the end or `null`, so the server's "absent keeps" can never bring back an end the
 * user cleared.
 */
function placeWithDate(p: TripItemPlaceKey): TripItemPlaceKey {
  return { ...placeForRequest(p), visitedOn: dateOf(p.visitedOn), visitedUntil: untilOf(p.visitedOn, p.visitedUntil) };
}

/** A city as an Edit sends it: likewise always with `visitedOn` and `visitedUntil`. */
function cityWithDate(c: FormCity): TripCityRequest {
  return { ...cityForRequest(c), visitedOn: dateOf(c.visitedOn), visitedUntil: untilOf(c.visitedOn, c.visitedUntil) };
}

/** The `dateSource` key of a place or a city: the same identities `samePlaces` and `sameCities` use. */
const placeSourceKey = (p: TripItemPlaceKey) => `place\u0000${placeKey(p)}`;
// TR1ay: a later copy of a repeated city keys its own date by its `copy` number; the first copy keeps the old key.
const citySourceKey = (c: Pick<FormCity, 'name' | 'parentKind' | 'code' | 'copy'>) => `city\u0000${cityIdentity(c)}${c.copy === undefined ? '' : `\u0000${c.copy}`}`;
/** TR1av: the `dateSource` key of an entry's range END, beside its start's key. */
const untilSourceKey = (key: string) => `until\u0000${key}`;

/**
 * TR1av: an entry and its source copies after its START field changed to `d`. A blank start clears the end too (an end is
 * never kept without a start); a start moved onto or past the end drops the end (it would be a single day or a backwards
 * range). Otherwise the end stays.
 */
function withStart<T extends { visitedOn?: string | null; visitedUntil?: string | null }>(
  x: T, source: Readonly<Record<string, string>>, key: string, d: string | null,
): { entry: T; source: Record<string, string> } {
  const end = d === null ? null : untilOf(d, x.visitedUntil);
  const { visitedUntil: _drop, ...rest } = x;
  const entry = (end === null ? { ...rest, visitedOn: d } : { ...rest, visitedOn: d, visitedUntil: end }) as T;
  return { entry, source: withSource(withSource(source, key, d), untilSourceKey(key), end) };
}

/** TR1av: an entry and its source copies after its END field changed to `d` (null = cleared, a single day again). */
function withEnd<T extends { visitedOn?: string | null; visitedUntil?: string | null }>(
  x: T, source: Readonly<Record<string, string>>, key: string, d: string | null,
): { entry: T; source: Record<string, string> } {
  const end = untilOf(x.visitedOn, d);
  const { visitedUntil: _drop, ...rest } = x;
  const entry = (end === null ? rest : { ...rest, visitedUntil: end }) as T;
  return { entry, source: withSource(source, untilSourceKey(key), end) };
}

/** `dateSource` with `key` set to `day`, or removed when `day` is none. */
function withSource(source: Readonly<Record<string, string>>, key: string, day: string | null): Record<string, string> {
  const next = { ...source };
  if (day === null) delete next[key]; else next[key] = day;
  return next;
}

/**
 * The date field of place `index` changed: the shown date and the source copy both become `day` (null = cleared). TR1av: a
 * cleared start clears the end with it, and a start moved onto or past the end drops the end (`withStart`).
 */
export function setPlaceDate(v: TravelItemFormValue, index: number, day: string | null): TravelItemFormValue {
  const p = v.places[index];
  if (p === undefined) return v;
  const next = withStart(p, v.dateSource, placeSourceKey(p), dateOf(day));
  return { ...v, places: v.places.map((x, i) => (i === index ? next.entry : x)), dateSource: next.source };
}

/** The date field of city `index` changed, likewise. */
export function setCityDate(v: TravelItemFormValue, index: number, day: string | null): TravelItemFormValue {
  const c = v.cities[index];
  if (c === undefined) return v;
  const next = withStart(c, v.dateSource, citySourceKey(c), dateOf(day));
  return { ...v, cities: v.cities.map((x, i) => (i === index ? next.entry : x)), dateSource: next.source };
}

/**
 * TR1av (R9): the END field of place `index` changed: the shown end and its source copy become `day`; null (the field
 * emptied) makes the visit a single day again. An end with no start, or not after it, is dropped (never sent).
 */
export function setPlaceUntil(v: TravelItemFormValue, index: number, day: string | null): TravelItemFormValue {
  const p = v.places[index];
  if (p === undefined) return v;
  const next = withEnd(p, v.dateSource, placeSourceKey(p), dateOf(day));
  return { ...v, places: v.places.map((x, i) => (i === index ? next.entry : x)), dateSource: next.source };
}

/** TR1av: the end field of city `index` changed, likewise. */
export function setCityUntil(v: TravelItemFormValue, index: number, day: string | null): TravelItemFormValue {
  const c = v.cities[index];
  if (c === undefined) return v;
  const next = withEnd(c, v.dateSource, citySourceKey(c), dateOf(day));
  return { ...v, cities: v.cities.map((x, i) => (i === index ? next.entry : x)), dateSource: next.source };
}

/**
 * A place removed from the form takes its source date with it, so the same place added again starts empty (R6). TR1av: its
 * source end too.
 */
export function removeFormPlace(v: TravelItemFormValue, place: TripItemPlaceKey): TravelItemFormValue {
  const key = placeSourceKey(place);
  return { ...v, places: v.places.filter((x) => !samePlaces([x], [place])), dateSource: withSource(withSource(v.dateSource, key, null), untilSourceKey(key), null) };
}

/** A city removed from the form, likewise. TR1ay: only that copy of a repeated city (the same `copy`), never its siblings. */
export function removeFormCity(v: TravelItemFormValue, city: FormCity): TravelItemFormValue {
  const key = citySourceKey(city);
  return { ...v, cities: v.cities.filter((x) => !(sameCities([x], [city]) && x.copy === city.copy)), dateSource: withSource(withSource(v.dateSource, key, null), untilSourceKey(key), null) };
}

/**
 * The form's period as the date rule reads it: `undated` ("No date"), `incomplete` (dated, but the start is blank or the
 * typed period is not valid yet, so nothing can be judged against it), or the period itself, a blank end being the start
 * exactly as the request builders send it. `endOpen` (G3 B1): the month or year form shows its own To field ("Spans
 * several"), so a blank end there is a To still being typed, not a one-unit period, and counts as incomplete. A day
 * period's blank To stays the one-day period it has always been.
 */
type FormDatePeriod = { state: 'undated' } | { state: 'incomplete' } | { state: 'dated'; precision: TripPrecision; start: string; end: string };
function formDatePeriod(v: Pick<TravelItemFormValue, 'dated' | 'precision' | 'start' | 'end'>, endOpen: boolean): FormDatePeriod {
  if (!v.dated) return { state: 'undated' };
  if (v.start === '') return { state: 'incomplete' };
  if (endOpen && v.precision !== 'day' && v.end === '') return { state: 'incomplete' };
  const end = v.end === '' ? v.start : v.end;
  if (tripPeriodProblem(v.precision, v.start, end) !== null) return { state: 'incomplete' };
  return { state: 'dated', precision: v.precision, start: v.start, end };
}

/**
 * The `min` and `max` of every place date field (R6), from the period AS TYPED (never the stored item): a dated period's
 * first day of its first unit and last day of its last unit; nothing while the period is incomplete; for "No date", no
 * `min` and `max` = `today`, the database day the page read (never the browser's clock).
 */
export function placeDateBounds(v: Pick<TravelItemFormValue, 'dated' | 'precision' | 'start' | 'end'>, today: string, endOpen = false): { min?: string; max?: string } {
  const p = formDatePeriod(v, endOpen);
  if (p.state === 'undated') return { max: today };
  if (p.state === 'incomplete') return {};
  return { min: periodStartOf(p.precision, p.start), max: periodEndOf(p.precision, p.end) };
}

/**
 * The form after a period field changed (R6): every shown place and city date is derived again from its SOURCE copy
 * (`dateSource`, the date the user last gave it): shown when the contract's `tripPlaceDateProblem` (the server's own rule; since TR1av `tripPlaceRangeProblem`, which is it for a single day)
 * accepts it for the typed period, blank when it does not. So the blanking is visible at once, the next Save never sends a
 * date the server would refuse, and a date blanked by a half-finished edit (a backspaced year, "No date" ticked and
 * unticked) returns as soon as the period admits it again (G3 B1). While the typed period is incomplete (a blank start, a
 * year half typed, an open To still blank) nothing changes. An entry with no source key shows its own date as its source
 * (only a date the field never set, which `formValueOf` and the field itself never leave).
 */
export function blankStaleDates(v: TravelItemFormValue, today: string, endOpen = false): TravelItemFormValue {
  const p = formDatePeriod(v, endOpen);
  if (p.state === 'incomplete') return v;
  const period = p.state === 'undated' ? null : { precision: p.precision, start: p.start, end: p.end };
  // TR1av (R9): the start and the end are derived TOGETHER from their source copies and judged by the contract's one range
  // predicate (`tripPlaceRangeProblem`, the server's rule for refusing and clearing): a range shown whole or blanked whole,
  // never a start kept alone after its end fell outside. A single day is judged exactly as before (no end, same predicate).
  const shown = <T extends { visitedOn?: string | null; visitedUntil?: string | null }>(x: T, key: string): T => {
    const on = key in v.dateSource ? v.dateSource[key] : dateOf(x.visitedOn);
    const untilKeyed = untilSourceKey(key);
    const until = untilKeyed in v.dateSource ? v.dateSource[untilKeyed] : untilOf(x.visitedOn, x.visitedUntil);
    const { visitedUntil: _drop, ...rest } = x;
    if (on === null || tripPlaceRangeProblem(period, on, until, today) !== null) return { ...rest, visitedOn: null } as T;
    const end = untilOf(on, until);
    return (end === null ? { ...rest, visitedOn: on } : { ...rest, visitedOn: on, visitedUntil: end }) as T;
  };
  return {
    ...v,
    places: v.places.map((x) => shown(x, placeSourceKey(x))),
    cities: v.cities.map((x) => shown(x, citySourceKey(x))),
  };
}

/** One line of the item page's Places list (R7): a place or a city, as the response holds it. */
export type ItemPlaceLine = { type: 'place'; place: TripItemPlace } | { type: 'city'; city: TripCity };

/**
 * The item page's one Places list in its order (R7): places and cities with a date first, ascending by date, then those
 * without one. Ties and the undated keep the response's order, places (`compareTripItemPlaces`) before cities
 * (`compareTripCities`), because the sort is stable and the dated key is the date text alone (fixed width, so text order is
 * day order). With no date anywhere this is exactly places then cities, as before TR1u.
 */
export function itemPlaceLines(trip: Pick<TripDetail, 'places' | 'cities'>): ItemPlaceLine[] {
  const lines: ItemPlaceLine[] = [
    ...trip.places.map((place): ItemPlaceLine => ({ type: 'place', place })),
    ...trip.cities.map((city): ItemPlaceLine => ({ type: 'city', city })),
  ];
  const dayOf = (l: ItemPlaceLine) => dateOf(l.type === 'place' ? l.place.visitedOn : l.city.visitedOn);
  return lines.sort((a, b) => {
    const x = dayOf(a);
    const y = dayOf(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

/**
 * `POST /api/v1/trips`. No date sends no period key at all; a date sends precision, start and end together. TR1u: a place
 * or city with a date carries `visitedOn`; one without carries no key (a new item has nothing to keep).
 */
export function createItemBody(v: TravelItemFormValue): Record<string, unknown> {
  const body: Record<string, unknown> = { name: v.name };
  if (v.note.trim() !== '') body.note = v.note;
  const budget = budgetText(v.budget);
  if (budget !== null) body.budget = budget;
  if (v.dated) {
    body.precision = v.precision;
    body.start = v.start;
    body.end = v.end === '' ? v.start : v.end;
  }
  // TR1av (R9): `visitedUntil` only on an entry that has an end (and therefore a start); none anywhere sends no such key.
  const withDate = <T extends object>(x: T, d: string | null | undefined, u: string | null | undefined): T => {
    const day = dateOf(d);
    if (day === null) return x;
    const end = untilOf(day, u);
    return end === null ? { ...x, visitedOn: day } : { ...x, visitedOn: day, visitedUntil: end };
  };
  if (v.places.length > 0) body.places = v.places.map((p) => withDate(placeForRequest(p), p.visitedOn, p.visitedUntil));
  // TR1ay: copies a period change left undated beside a sibling go as the server would merge them (`sendableCities`).
  if (v.cities.length > 0) body.cities = sendableCities(v.cities).map((c) => withDate(cityForRequest(c), c.visitedOn, c.visitedUntil));
  if (v.memberIds.length > 0) body.memberIds = [...v.memberIds].sort((a, b) => a - b);
  if (v.went) body.went = true;
  // TR1aw (R12): a type only when one is chosen, an airport only for Air with one picked; None sends neither key.
  if (v.mode === 'air' || v.mode === 'car') body.mode = v.mode;
  if (v.mode === 'air' && typeof v.departureAirport === 'string' && v.departureAirport !== '') body.departureAirport = v.departureAirport;
  return body;
}

/**
 * `PATCH /api/v1/trips/[id]`: only what changed against the stored item. Clearing the date sends precision, start and end
 * all `null` together; a changed date sends all three. `places` and `memberIds` go as whole lists only when they changed
 * (the route replaces them wholesale, so an unchanged list is left out rather than overwriting a newer one); an emptied
 * list is `[]`. A blank budget clears a stored one and is omitted otherwise. `went` only when it changed. Never
 * `needsConfirm`. An empty object means nothing changed.
 *
 * TR1u (R6): a list also counts as changed when only a date in it changed, and a list that is sent carries `visitedOn` on
 * EVERY entry (the day, or `null`), so the server's "absent keeps" can never restore a date the user cleared. A period-only
 * edit sends no list: the server clears the dates the new period leaves outside it (R5), and the form has already blanked
 * the same ones on screen (`blankStaleDates`).
 */
export function editItemBody(item: Pick<TripDetail, 'name' | 'note' | 'budget' | 'precision' | 'start' | 'end' | 'places' | 'cities' | 'memberIds' | 'went'>, v: TravelItemFormValue): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (v.name !== item.name) body.name = v.name;
  if (v.note !== (item.note ?? '')) body.note = v.note;
  const budget = budgetText(v.budget);
  if (budget !== item.budget) body.budget = budget;
  if (!v.dated) {
    if (item.precision !== null) {
      body.precision = null;
      body.start = null;
      body.end = null;
    }
  } else {
    const end = v.end === '' ? v.start : v.end;
    if (v.precision !== item.precision || v.start !== item.start || end !== item.end) {
      body.precision = v.precision;
      body.start = v.start;
      body.end = end;
    }
  }
  if (!samePlaces(v.places, item.places) || datesDiffer(v.places, item.places, placeKey)) body.places = v.places.map(placeWithDate);
  // PL4: the cities likewise, as a whole list only when they changed; never resent just because places changed.
  // TR1ay: compared visit by visit (`sameCityVisits`), so a repeated city's copies are not folded into one by their identity.
  if (!sameCityVisits(v.cities, item.cities)) {
    body.cities = sendableCities(v.cities).map(cityWithDate);
  }
  if (!sameMembers(v.memberIds, item.memberIds)) body.memberIds = [...v.memberIds].sort((a, b) => a - b);
  if (v.went !== item.went) body.went = v.went;
  return body;
}

/** The form's starting state for an item (Edit), or for a new one (Add, a month with nothing typed). */
export function formValueOf(item: Pick<TripDetail, 'name' | 'note' | 'budget' | 'precision' | 'start' | 'end' | 'places' | 'cities' | 'memberIds' | 'went'> | null): TravelItemFormValue {
  if (item === null) {
    return { name: '', note: '', budget: '', dated: true, precision: 'month', start: '', end: '', places: [], cities: [], memberIds: [], went: false, dateSource: {} };
  }
  return {
    name: item.name,
    note: item.note ?? '',
    budget: item.budget ?? '',
    dated: item.precision !== null,
    precision: item.precision ?? 'month',
    start: item.start ?? '',
    // A one-unit month or year starts with a blank end (its field is hidden), so changing the start moves the end
    // with it instead of turning the item into a span (TV1b G3 N1). A day item keeps its visible "To" value.
    end: item.end === null || (item.precision !== 'day' && item.end === item.start) ? '' : item.end,
    // TR1u: each place keeps its stored date (null for none) for its date field.
    // TR1av: and its end, as the key `visitedUntil` only when it has one (so an entry without a range is as before).
    places: item.places.map((p) => ({ ...placeForRequest(p), visitedOn: p.visitedOn ?? null, ...untilKey(p.visitedOn, p.visitedUntil) })),
    cities: formCitiesOf(item.cities),
    memberIds: [...item.memberIds],
    went: item.went,
    // TR1u: each stored date is also the entry's source copy (G3 B1).
    dateSource: Object.fromEntries([
      ...item.places.flatMap((p) => (dateOf(p.visitedOn) === null ? [] : [[placeSourceKey(p), p.visitedOn as string]])),
      ...formCitiesOf(item.cities).flatMap((c) => (dateOf(c.visitedOn) === null ? [] : [[citySourceKey(c), c.visitedOn as string]])),
      // TR1av: each stored end is its entry's source end.
      ...item.places.flatMap((p) => { const e = untilOf(p.visitedOn, p.visitedUntil); return e === null ? [] : [[untilSourceKey(placeSourceKey(p)), e]]; }),
      ...formCitiesOf(item.cities).flatMap((c) => { const e = untilOf(c.visitedOn, c.visitedUntil); return e === null ? [] : [[untilSourceKey(citySourceKey(c)), e]]; }),
    ]),
  };
}

/** The one sentence shown when an item has places and nobody who went: it is on no map until someone is picked. */
export const NO_MEMBER_NOTE = 'This will not show on the map until you pick someone who went.';

// ─── The read-only fare line (Q9a) ───────────────────────────────────────────────────────────

/**
 * The age of a fare in the old fare line's words: "today", "1 day ago", "N days ago". Written here rather than imported
 * from the old fare line's client module, whose exports a server component cannot call; the unit test holds the two
 * equal for every age, so the words cannot drift.
 */
export function fareAgeWords(days: number): string {
  if (days <= 0) return 'today';
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

// ─── The fare block of an item (TV1c, SPEC-TV1c.md Q5, Q12) ───────────────────────────────────────

/**
 * The one sentence of an item whose period is a year (or that has none): the page shows it in place of the fare control
 * (Q12 S3) and the route answers it as its 400 (Q6 step 2), so the two cannot be worded apart.
 */
export const FARE_NEEDS_DATE_SENTENCE = 'Fare watching needs a trip with a day or a month.';

/** What the watchable rule reads of an item: its precision, its last day (null when undated) and its two flags. */
export interface FareWatchableInput {
  precision: TripPrecision | null;
  periodEnd: string | null;
  went: boolean;
  needsConfirm: boolean;
}

/**
 * Whether an item may carry a fare search on `today` ('YYYY-MM-DD', the database's calendar day), Q5: its period is a
 * day or a month, it is not awaiting "Did you go?", and it is not past by the contract's `tripIsPast` (which also makes
 * a `went` item past). THE ONE COPY of the rule: the fare store asks it before the planner for the job, the summary,
 * the stale-deal close, the alert card and the push, and the item page asks it through `tripFareBlock`, so the page
 * can never offer a form the route would refuse, and the job can never search an item the page shows as not watchable.
 */
export function tripFareWatchable(item: FareWatchableInput, today: string): boolean {
  if (item.precision !== 'day' && item.precision !== 'month') return false;
  if (item.needsConfirm) return false;
  return !tripIsPast({ periodEnd: item.periodEnd, went: item.went, needsConfirm: item.needsConfirm }, today);
}

/**
 * The five states of the fare block on `/travel/[id]` (Q12):
 *   `start`     S1 watchable, no watch: the Watch fares button;
 *   `watched`   S2 watchable and watched: the fare line, and Fares opening the full dialog;
 *   `needsDate` S3 an upcoming year item with no watch: the one sentence, no button;
 *   `history`   S4 watched but not watchable (a year item, or one awaiting "Did you go?"): the fare line, and Fares
 *               opening history, deals and Turn off only, never a form a Save could not store;
 *   `none`      S5 a Past item, and an item awaiting "Did you go?" with no watch: nothing at all.
 */
export type TripFareBlockState = 'start' | 'watched' | 'needsDate' | 'history' | 'none';

/** The block's state from the item, today and whether the server holds a watch for it. Decides nothing else. */
export function tripFareBlock(item: FareWatchableInput & { tab: TripTab }, today: string, watched: boolean): TripFareBlockState {
  if (item.tab === 'past') return 'none';
  if (tripFareWatchable(item, today)) return watched ? 'watched' : 'start';
  if (watched) return 'history';
  if (item.needsConfirm) return 'none';
  return item.precision === 'year' ? 'needsDate' : 'none';
}
