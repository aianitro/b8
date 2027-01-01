// TR1w (plan/tasks/TR1w-trip-inline-edit/SPEC.md, prerequisite P2, acceptance #4) — the pure rules of editing a travel item
// in place on /travel/<id>. There is no Edit mode any more: each value is edited where it is read and saved by itself to
// the existing `PATCH /api/v1/trips/[id]` (or the existing lines routes). This module decides, for each field, WHAT that
// one save sends, and nothing else: no DOM, no request, no clock. The components call it and send what it returns.
//
// ONE FIELD, ITS OWN KEYS. Every builder answers with one of four outcomes: `save` with a body that carries only the keys
// its field owns (a name edit never resends the places; a period Apply never resends a list), `none` when nothing changed
// (no request at all: a blur on an untouched field must not cost a round trip or a refresh), `refused` with the sentence
// shown under the field (a blank name, a duplicate place, a date outside the period), or `notReady` (a month or year To
// still being typed, so Apply stays disabled).
//
// THE EXISTING FORM RULES ARE REUSED, NOT COPIED. Where the item form already has the rule, the builder goes through it:
// a period body and every list body are `editItemBody` over `formValueOf(item)` with only that field changed, so the
// list shapes (every entry with `visitedOn`, a stored city sent back in its typed form, a search pick as `{ listKey }`)
// and the period shapes (a one-unit month sends `end === start`; no date sends all three `null`) are the form's own, and
// the result is then cut down to the keys the field owns. The stale-date count runs `blankStaleDates`, the form's copy of
// the server's TR1u rule (`tripPlaceDateProblem`), so the number the panel announces is the number the server clears.
//
// WHOLE LISTS ARE BUILT FROM THE LATEST SERVER ITEM. The route replaces `places`, `cities` and `memberIds` wholesale, so a
// list save built from the page's first props after an earlier save would silently undo that save. Every list builder
// takes the item it is built from as its first argument, and the caller passes the previous save's PATCH response (the
// `createSaveQueue` below chains same-field saves so the second one is built from the first one's result).
//
// AMOUNTS STAY TEXT. A budget or an estimate is trimmed and compared as text and sent as text: no `Number`, no parse, no
// arithmetic (SPEC Conventions, Rounding), so a long decimal reaches the server exactly as typed and the server's own
// pattern decides.

import {
  TRIP_NAME_MAX, TRIP_NOTE_MAX, type TripDetail, type TripItemPlace, type TripItemPlaceKey, type TripLine, type TripLineKind,
  type TripPrecision,
} from '@b8/contracts/trips';
import type { TripCity, TripCityOnListRequest, TripCityRequest } from '@b8/contracts/travelCities';
import { KIND_LABEL } from '@/lib/tripsClient';
import {
  blankStaleDates, editItemBody, formValueOf, offersAlreadyWent, offersNoDate, placeDateBounds, sameCities, samePlaces,
  type FormCity, type ItemControlInput, type TravelItemFormValue,
} from './travelPage';

/** The item fields an inline edit reads: everything `editItemBody` and `formValueOf` compare. */
export type EditableItem = Pick<TripDetail, 'name' | 'note' | 'budget' | 'precision' | 'start' | 'end' | 'places' | 'cities' | 'memberIds' | 'went'>;

/** What one inline save does. */
export type Outcome<B = Record<string, unknown>> =
  | { kind: 'save'; body: B }
  | { kind: 'none' }
  | { kind: 'refused'; message: string }
  | { kind: 'notReady' };

const NONE: Outcome<never> = { kind: 'none' };
const refused = (message: string): Outcome<never> => ({ kind: 'refused', message });

export const NAME_NEEDED = 'A name is needed.';
export const NAME_TOO_LONG = `A name is at most ${TRIP_NAME_MAX} characters.`;
export const NOTE_TOO_LONG = `A note is at most ${TRIP_NOTE_MAX} characters.`;
export const PLACE_DUPLICATE = 'That place is already on this item.';
export const CITY_DUPLICATE = 'That city is already on this item.';
export const PLACE_NAME_NEEDED = 'Type the place name first.';
export const DATE_OUTSIDE = 'That date is outside the dates of this item.';
export const NO_DATE_REFUSED = 'Answer "Did you go?" before removing the date.';
export const ESTIMATE_NEEDED = 'An estimate is needed.';
export const NOT_A_MEMBER = 'That person is not in the household.';

/** Any Unicode whitespace (a non-breaking space included), so a typed place of only invisible spaces counts as blank. */
const WHITE_SPACE = new RegExp('\\p{White_Space}', 'gu');

/** `editItemBody` over the item's own form value with `patch` applied, cut down to `keys`; `none` when it is empty. */
function changed(item: EditableItem, patch: Partial<TravelItemFormValue>, keys: readonly string[]): Outcome {
  const full = editItemBody(item, { ...formValueOf(item), ...patch });
  const body: Record<string, unknown> = {};
  for (const k of keys) if (k in full) body[k] = full[k];
  return Object.keys(body).length === 0 ? NONE : { kind: 'save', body };
}

// ─── Name, note, budget, went ────────────────────────────────────────────────────────────────

/**
 * The name typed into the title field. Surrounding spaces are not a change (the server trims), so an untouched field and a
 * trailing space alike send nothing; a blank name is refused and the caller puts the old one back.
 */
export function nameSave(item: Pick<TripDetail, 'name'>, draft: string): Outcome<{ name: string }> {
  const name = draft.trim();
  if (name === '') return refused(NAME_NEEDED);
  if (name.length > TRIP_NAME_MAX) return refused(NAME_TOO_LONG);
  return name === item.name ? NONE : { kind: 'save', body: { name } };
}

/** The note: emptied sends `''` (the server stores none); an unchanged note, or none left empty, sends nothing. */
export function noteSave(item: Pick<TripDetail, 'note'>, draft: string): Outcome<{ note: string }> {
  const note = draft.trim();
  if (note.length > TRIP_NOTE_MAX) return refused(NOTE_TOO_LONG);
  return note === (item.note ?? '').trim() ? NONE : { kind: 'save', body: { note } };
}

/**
 * The budget as typed. Blank clears a stored budget (`null`) and is nothing when none is stored; the same text (spaces
 * aside) is nothing, so a stored zero typed back as that zero sends nothing. The text is never converted to a number.
 */
export function budgetSave(item: Pick<TripDetail, 'budget'>, draft: string): Outcome<{ budget: string | null }> {
  const t = draft.trim();
  if (t === '') return item.budget === null ? NONE : { kind: 'save', body: { budget: null } };
  return t === item.budget ? NONE : { kind: 'save', body: { budget: t } };
}

/** Whether the head draws the "We already went" chip: exactly where the form offered the box (`offersAlreadyWent`). */
export function offersWentChip(item: ItemControlInput, today: string): boolean {
  return offersAlreadyWent(item, today);
}

/** A tap on the chip: the other value, alone. */
export function wentSave(item: Pick<TripDetail, 'went'>): Outcome<{ went: boolean }> {
  return { kind: 'save', body: { went: !item.went } };
}

// ─── The period (dates panel) ────────────────────────────────────────────────────────────────

/** The dates panel's state: the form's period fields, plus whether a month or year shows its own To ("Spans several"). */
export interface PeriodDraft {
  dated: boolean;
  precision: TripPrecision;
  start: string;
  /** Blank is a one-unit period (the end is the start), as in the form. */
  end: string;
  /** A month or year form shows its To field; its blank value is then a To still being typed. */
  spans: boolean;
}

/** The panel's starting state for an item: the form's own reading of the stored period. */
export function periodDraftOf(item: EditableItem): PeriodDraft {
  const v = formValueOf(item);
  return { dated: v.dated, precision: v.precision, start: v.start, end: v.end, spans: v.end !== '' && v.end !== v.start };
}

/** Whether the panel's To field is shown (the `endOpen` of the form's rules). */
const endOpen = (p: PeriodDraft) => p.precision === 'day' || p.spans;

/** Whether the typed period cannot be judged yet: a blank start, an invalid period, or an open month/year To still blank. */
function periodNotReady(p: PeriodDraft, today: string): boolean {
  if (!p.dated) return false;
  if (p.precision !== 'day' && p.spans && p.end === '') return true;
  // `placeDateBounds` answers nothing for a dated period exactly when the form's rules call it incomplete.
  return Object.keys(placeDateBounds(p, today, endOpen(p))).length === 0;
}

const PERIOD_KEYS = ['precision', 'start', 'end'] as const;

/**
 * Apply in the dates panel: the three period keys and nothing else, or nothing for an unchanged period. Undating sends all
 * three `null` and is refused for a pending item (the server refuses to undate an unanswered "Did you go?").
 */
export function periodSave(item: EditableItem & Pick<ItemControlInput, 'needsConfirm'>, p: PeriodDraft, today: string): Outcome {
  if (!p.dated && !offersNoDate(item)) return refused(NO_DATE_REFUSED);
  if (periodNotReady(p, today)) return { kind: 'notReady' };
  return changed(item, { dated: p.dated, precision: p.precision, start: p.start, end: p.end }, PERIOD_KEYS);
}

/**
 * How many stored visit dates (places and cities together) the server would clear if the panel's period were applied: the
 * dated entries that `blankStaleDates` (the server's rule, through the same bounds as the form) blanks. Nothing while the
 * period cannot be judged.
 */
export function staleDateCount(item: EditableItem, p: PeriodDraft, today: string): number {
  if (periodNotReady(p, today)) return 0;
  const before = formValueOf(item);
  const after = blankStaleDates({ ...before, dated: p.dated, precision: p.precision, start: p.start, end: p.end }, today, endOpen(p));
  let n = 0;
  before.places.forEach((x, i) => { if (x.visitedOn != null && after.places[i]?.visitedOn == null) n += 1; });
  before.cities.forEach((x, i) => { if (x.visitedOn != null && after.cities[i]?.visitedOn == null) n += 1; });
  return n;
}

/** The panel's warning before Apply. */
export function staleDateSentence(n: number): string {
  return `${n} visit date${n === 1 ? '' : 's'} will be cleared`;
}

// ─── Members ─────────────────────────────────────────────────────────────────────────────────

/**
 * A tap on a member chip: the whole member list with that id added or removed, ascending. Only the household's chips are
 * drawn, so an id outside `household` is a programming slip and is refused rather than sent.
 */
export function memberToggle(item: Pick<TripDetail, 'memberIds'>, id: number, household: readonly number[]): Outcome<{ memberIds: number[] }> {
  if (!household.includes(id)) return refused(NOT_A_MEMBER);
  const on = item.memberIds.includes(id);
  const next = on ? item.memberIds.filter((m) => m !== id) : [...item.memberIds, id];
  return { kind: 'save', body: { memberIds: next.sort((a, b) => a - b) } };
}

// ─── Places and cities ───────────────────────────────────────────────────────────────────────

/** A stored place as a list entry the form holds (its date kept). */
const placeEntry = (p: TripItemPlaceKey): TripItemPlaceKey =>
  (p.name === undefined ? { kind: p.kind, code: p.code, visitedOn: p.visitedOn ?? null } : { kind: p.kind, code: p.code, name: p.name, visitedOn: p.visitedOn ?? null });

/** "+ Add place": the whole `places` list with the new one last; a duplicate or a blank typed name is refused. */
export function placeAdd(item: EditableItem, place: TripItemPlaceKey): Outcome {
  if (place.name !== undefined && place.name.replace(WHITE_SPACE, '') === '') return refused(PLACE_NAME_NEEDED);
  const entry = place.name === undefined ? { kind: place.kind, code: place.code } : { kind: place.kind, code: place.code, name: place.name.trim() };
  if (item.places.some((p) => samePlaces([p], [entry]))) return refused(PLACE_DUPLICATE);
  return changed(item, { places: [...item.places.map(placeEntry), { ...entry, visitedOn: place.visitedOn ?? null }] }, ['places']);
}

/** A city picked in City mode: the whole `cities` list (never `places`); a duplicate is refused. */
export function cityAdd(item: EditableItem, city: FormCity): Outcome {
  if (item.cities.some((c) => sameCities([c], [city]))) return refused(CITY_DUPLICATE);
  const v = formValueOf(item);
  return changed(item, { cities: [...v.cities, { ...city, visitedOn: city.visitedOn ?? null }] }, ['cities']);
}

/** × on a place: the whole list without it, every other entry with its own date. */
export function placeRemove(item: EditableItem, place: TripItemPlaceKey): Outcome {
  return changed(item, { places: item.places.filter((p) => !samePlaces([p], [place])).map(placeEntry) }, ['places']);
}

/** × on a city, likewise. */
export function cityRemove(item: EditableItem, city: Pick<TripCity, 'name' | 'parentKind' | 'code'>): Outcome {
  return changed(item, { cities: formValueOf(item).cities.filter((c) => !sameCities([c], [city])) }, ['cities']);
}

/** Undo of a removed place: it comes back WITH its visit date; refused (not doubled) if it was added again meanwhile. */
export function placeUndo(item: EditableItem, removed: TripItemPlace): Outcome {
  if (item.places.some((p) => samePlaces([p], [removed]))) return refused(PLACE_DUPLICATE);
  return changed(item, { places: [...item.places.map(placeEntry), placeEntry(removed)] }, ['places']);
}

/**
 * Undo of a removed city, likewise; a stored city goes back in its typed form, so the server keeps it.
 *
 * TR1am (SPEC.md R8): a city that was hidden from the /travel list comes back hidden. The removal took its row, and with it
 * the stored flag, so the server would read the returning city as new (shown); its entry therefore carries `onList: false`.
 * Only that entry, and only `false`: a shown city goes back without the key (new on the item, so shown), and every other
 * entry is the form's own, with no key, so the server keeps each city's stored flag and no stale `true` is ever sent.
 */
export function cityUndo(item: EditableItem, removed: TripCity): Outcome {
  if (item.cities.some((c) => sameCities([c], [removed]))) return refused(CITY_DUPLICATE);
  const back: FormCity = { name: removed.name, parentKind: removed.parentKind, code: removed.code, source: removed.source, visitedOn: removed.visitedOn ?? null };
  const out = changed(item, { cities: [...formValueOf(item).cities, back] }, ['cities']);
  if (out.kind !== 'save' || removed.onList !== false) return out;
  const cities = (out.body.cities as TripCityRequest[]).map((c) =>
    (!('listKey' in c) && sameCities([c], [removed]) ? { ...c, onList: false } : c));
  return { kind: 'save', body: { ...out.body, cities } };
}

// ─── A city on the /travel list (TR1am) ──────────────────────────────────────────────────────────

/**
 * The body of `PATCH /api/v1/trips/[id]/city-list` for one city: its identity as stored (the response city's own name,
 * parent kind and code) and the wanted flag. Never a whole `cities` list: the toggle is one small write (SPEC.md R4).
 */
export function cityListBody(city: Pick<TripCity, 'name' | 'parentKind' | 'code'>, onList: boolean): TripCityOnListRequest {
  return { parentKind: city.parentKind, code: city.code, name: city.name, onList };
}

/**
 * The held item after the server stored a city's flag: the same item with that one city (same identity) carrying the
 * answered city's `onList`, every other value as it was. An item that no longer holds the city (removed meanwhile) is
 * returned unchanged.
 */
export function withCityOnList<T extends Pick<TripDetail, 'cities'>>(item: T, city: TripCity): T {
  if (!item.cities.some((c) => sameCities([c], [city]))) return item;
  return { ...item, cities: item.cities.map((c) => (sameCities([c], [city]) ? { ...c, onList: city.onList } : c)) };
}

/**
 * The `min` and `max` of a line's own date field: the STORED period's first and last day, or only `max` = `today` for an
 * undated item (the database day the page read).
 */
export function storedDateBounds(item: EditableItem, today: string): { min?: string; max?: string } {
  const v = formValueOf(item);
  return placeDateBounds(v, today, v.precision === 'day' || v.end !== '');
}

/** Whether `day` lies outside `bounds` (text order is day order for `YYYY-MM-DD`). */
function outside(day: string, b: { min?: string; max?: string }): boolean {
  return (b.min !== undefined && day < b.min) || (b.max !== undefined && day > b.max);
}

/** A place's visit date set (`day`) or cleared (`null`): the whole list, that entry changed, cleared as `visitedOn: null`. */
export function placeDate(item: EditableItem, place: TripItemPlaceKey, day: string | null, today: string): Outcome {
  if (day !== null && outside(day, storedDateBounds(item, today))) return refused(DATE_OUTSIDE);
  return changed(item, { places: item.places.map((p) => (samePlaces([p], [place]) ? { ...placeEntry(p), visitedOn: day } : placeEntry(p))) }, ['places']);
}

/** A city's visit date, likewise. */
export function cityDate(item: EditableItem, city: Pick<TripCity, 'name' | 'parentKind' | 'code'>, day: string | null, today: string): Outcome {
  if (day !== null && outside(day, storedDateBounds(item, today))) return refused(DATE_OUTSIDE);
  return changed(item, { cities: formValueOf(item).cities.map((c) => (sameCities([c], [city]) ? { ...c, visitedOn: day } : c)) }, ['cities']);
}

// ─── Planned lines ───────────────────────────────────────────────────────────────────────────

/** The line's name as its field shows it: blank for a line named after its kind, as the line form opened it. */
export function lineNameField(line: Pick<TripLine, 'label' | 'kind'>): string {
  return line.label === KIND_LABEL[line.kind] ? '' : line.label;
}

/** A line field edited in its row: `kind`, `label` or `estimate`, the value as typed. */
export type LineEdit = { field: 'kind'; value: TripLineKind } | { field: 'label'; value: string } | { field: 'estimate'; value: string };

/**
 * One line field saved in the row: only that key, or nothing when unchanged. A blank name is sent as the kind's own word
 * (the contract needs a label). A line named after its kind keeps that rule through a kind change: its name follows the
 * new kind (`{ kind, label }`), exactly as the old line form sent it, so it never reads "Hotel" under the kind Flight.
 */
export function lineSave(line: Pick<TripLine, 'kind' | 'label' | 'estimate'>, edit: LineEdit): Outcome<Partial<Pick<TripLine, 'kind' | 'label' | 'estimate'>>> {
  if (edit.field === 'kind') {
    if (edit.value === line.kind) return NONE;
    return line.label === KIND_LABEL[line.kind]
      ? { kind: 'save', body: { kind: edit.value, label: KIND_LABEL[edit.value] } }
      : { kind: 'save', body: { kind: edit.value } };
  }
  if (edit.field === 'label') {
    const label = edit.value.trim() === '' ? KIND_LABEL[line.kind] : edit.value.trim();
    return label === line.label ? NONE : { kind: 'save', body: { label } };
  }
  const estimate = edit.value.trim();
  if (estimate === '') return refused(ESTIMATE_NEEDED);
  return estimate === line.estimate ? NONE : { kind: 'save', body: { estimate } };
}

/**
 * What × on a line offers afterwards. A line with no charges can be put back by POSTing its kind, label and estimate (it
 * may come back in another position, with a new id). A line holding charges cannot: a new line has no links, and its
 * charges stay on the trip unplaced, so it gets a confirmation that says so and NO Undo (SPEC Q2).
 */
export function lineRemoval(line: Pick<TripLine, 'kind' | 'label' | 'estimate' | 'chargeCount'>):
  | { undo: { kind: TripLineKind; label: string; estimate: string }; confirm: null }
  | { undo: null; confirm: string } {
  if (line.chargeCount === 0) return { undo: { kind: line.kind, label: line.label, estimate: line.estimate }, confirm: null };
  const n = line.chargeCount;
  return { undo: null, confirm: `Its ${n} charge${n === 1 ? ' stays' : 's stay'} on the trip, unplaced.` };
}

// ─── One save in flight per field ────────────────────────────────────────────────────────────

/**
 * The per-field save sequencing. Saves to DIFFERENT fields run side by side; a second save to the SAME field waits for the
 * first and is built from the first one's result (its `next`, the PATCH response), never from the base it saw when it was
 * asked for. That is what keeps two quick member taps from overwriting each other through a whole-list replacement. A
 * failed save leaves the base as it was and does not block the next one.
 */
export interface SaveQueue<B> {
  base(): B;
  setBase(next: B): void;
  pending(field: string): boolean;
  run<R>(field: string, task: (base: B) => Promise<{ next: B | null; value: R }>): Promise<R>;
}

export function createSaveQueue<B>(initial: B): SaveQueue<B> {
  let base = initial;
  const tails = new Map<string, Promise<void>>();
  return {
    base: () => base,
    setBase: (next) => { base = next; },
    pending: (field) => tails.has(field),
    run(field, task) {
      const prev = tails.get(field) ?? Promise.resolve();
      const mine = prev.then(() => task(base)).then(({ next, value }) => {
        if (next !== null) base = next;
        return value;
      });
      const tail = mine.then(() => undefined, () => undefined);
      tails.set(field, tail);
      void tail.then(() => { if (tails.get(field) === tail) tails.delete(field); });
      return mine;
    },
  };
}
