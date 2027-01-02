// TR1w (plan/tasks/TR1w-trip-inline-edit/SPEC.md, acceptance #4) — the pure rules of editing a travel item in place. One
// `describe` per behaviour of the spec's list, numbered as there, each `it` asserting the exact body (or the exact refusal),
// never "something truthy". No DOM, no network, no clock: `today` is the literal `2030-06-15`.
//
// EVERYTHING IS FABRICATED: items `ZQTW …`, typed place `Zqville`, towns `Zqtown` and `Zqhamlet`, member ids 1 to 3. Amounts
// are plain digit text with no currency sign.

import { describe, expect, it } from 'vitest';
import type { TripDetail, TripLine } from '@b8/contracts/trips';
import { offersAlreadyWent } from './travelPage';
import {
  CITY_DUPLICATE, DATE_OUTSIDE, NAME_NEEDED, PLACE_DUPLICATE, PLACE_NAME_NEEDED, budgetSave, cityAdd, cityDate, cityRemove, cityUndo,
  createSaveQueue, lineNameField, lineRemoval, lineSave, memberToggle, nameSave, noteSave, offersWentChip, periodDraftOf, periodSave,
  placeAdd, placeDate, placeRemove, placeUndo, staleDateCount, staleDateSentence, storedDateBounds, wentSave, type PeriodDraft,
} from './inlineEdit';

const TODAY = '2030-06-15';
const HOUSEHOLD = [1, 2, 3];

/** A dated item: 10 to 20 March 2031, two dated places, an undated typed place, a dated city and an undated unresolved one. */
const ITEM: TripDetail = {
  id: 81, name: 'ZQTW Loop', note: 'ZQTW note', precision: 'day', start: '2031-03-10', end: '2031-03-20',
  periodStart: '2031-03-10', periodEnd: '2031-03-20', periodLabel: 'Mar 10 – 20, 2031', spansTwoYears: false, tab: 'upcoming',
  went: false, needsConfirm: false,
  places: [
    { kind: 'country', code: 'FR', visitedOn: '2031-03-10' },
    { kind: 'country', code: 'JP', visitedOn: '2031-03-20' },
    { kind: 'country', code: 'JP', name: 'Zqville', visitedOn: null },
  ],
  cities: [
    { name: 'Zqtown', parentKind: 'country', code: 'FR', source: 'geocoded', visitedOn: '2031-03-15', onList: true },
    { name: 'Zqhamlet', parentKind: 'state', code: 'CA', source: 'unresolved', visitedOn: null, onList: true },
  ],
  memberIds: [2],
  estimate: '0.00', actual: '0.00', difference: '0.00', chargeCount: 0, budget: '12.50', budgetDifference: '12.50', coverVersion: null, coverFocus: null, mode: null, departureAirport: null,
  lines: [], unplaced: { actual: '0.00', chargeCount: 0 }, charges: [],
};
const UNDATED: TripDetail = { ...ITEM, precision: null, start: null, end: null, periodStart: null, periodEnd: null, periodLabel: 'Date unknown', tab: 'past' };
const PENDING: TripDetail = { ...ITEM, needsConfirm: true, start: '2029-05-01', end: '2029-05-04', periodStart: '2029-05-01', periodEnd: '2029-05-04', tab: 'past' };
const day = (start: string, end: string): PeriodDraft => ({ dated: true, precision: 'day', start, end, spans: false });
const save = (body: unknown) => ({ kind: 'save', body });
const NONE = { kind: 'none' };

describe('1. name', () => {
  it('a changed name sends exactly { name }', () => {
    expect(nameSave(ITEM, 'ZQTW Coast')).toEqual(save({ name: 'ZQTW Coast' }));
  });
  it('an unchanged name, and the same name with surrounding spaces, send nothing', () => {
    expect(nameSave(ITEM, 'ZQTW Loop')).toEqual(NONE);
    expect(nameSave(ITEM, '  ZQTW Loop  ')).toEqual(NONE);
  });
  it('a blank or all-whitespace name is refused with the sentence, no body', () => {
    expect(nameSave(ITEM, '')).toEqual({ kind: 'refused', message: NAME_NEEDED });
    expect(nameSave(ITEM, ' \t ')).toEqual({ kind: 'refused', message: NAME_NEEDED });
    expect(NAME_NEEDED).toBe('A name is needed.');
  });
  it('refuses 81 characters and accepts 80', () => {
    expect(nameSave(ITEM, 'Z'.repeat(81)).kind).toBe('refused');
    expect(nameSave(ITEM, 'Z'.repeat(80))).toEqual(save({ name: 'Z'.repeat(80) }));
  });
});

describe('2. note', () => {
  it('a changed note sends exactly { note }', () => {
    expect(noteSave(ITEM, 'ZQTW other')).toEqual(save({ note: 'ZQTW other' }));
  });
  it('an emptied note sends { note: \'\' }', () => {
    expect(noteSave(ITEM, '')).toEqual(save({ note: '' }));
  });
  it('an unchanged note, and a null note left empty, send nothing', () => {
    expect(noteSave(ITEM, 'ZQTW note')).toEqual(NONE);
    expect(noteSave(ITEM, 'ZQTW note ')).toEqual(NONE);
    expect(noteSave({ note: null }, '')).toEqual(NONE);
    expect(noteSave({ note: null }, '  ')).toEqual(NONE);
  });
  it('refuses 501 characters and accepts 500', () => {
    expect(noteSave(ITEM, 'z'.repeat(501)).kind).toBe('refused');
    expect(noteSave(ITEM, 'z'.repeat(500))).toEqual(save({ note: 'z'.repeat(500) }));
  });
});

describe('3. budget', () => {
  it('a changed text sends exactly { budget: trimmed text }', () => {
    expect(budgetSave(ITEM, ' 40 ')).toEqual(save({ budget: '40' }));
  });
  it('blank clears a stored budget, and is nothing when none is stored', () => {
    expect(budgetSave(ITEM, '   ')).toEqual(save({ budget: null }));
    expect(budgetSave({ budget: null }, '')).toEqual(NONE);
    expect(budgetSave({ budget: null }, '  ')).toEqual(NONE);
  });
  it('the same text, spaces aside, is nothing; a stored zero typed back is nothing', () => {
    expect(budgetSave(ITEM, ' 12.50 ')).toEqual(NONE);
    expect(budgetSave({ budget: '0.00' }, '0.00')).toEqual(NONE);
  });
  it('never converts: a long decimal text is sent as the same string', () => {
    const long = '1234567890123.45';
    expect(budgetSave(ITEM, long)).toEqual(save({ budget: long }));
    expect(budgetSave(ITEM, '10.50')).toEqual(save({ budget: '10.50' }));
  });
});

describe('4. went', () => {
  it('a tap sends exactly the other value', () => {
    expect(wentSave({ went: false })).toEqual(save({ went: true }));
    expect(wentSave({ went: true })).toEqual(save({ went: false }));
  });
  it('the chip is offered exactly where offersAlreadyWent offers the box', () => {
    const cases = [
      { periodEnd: '2031-03-20', went: false, needsConfirm: false },
      { periodEnd: '2029-03-20', went: false, needsConfirm: false },
      { periodEnd: null, went: false, needsConfirm: false },
      { periodEnd: '2029-05-04', went: false, needsConfirm: true },
      { periodEnd: '2029-03-20', went: true, needsConfirm: false },
    ];
    expect(cases.map((c) => offersWentChip(c, TODAY))).toEqual([true, false, false, false, true]);
    expect(cases.map((c) => offersWentChip(c, TODAY))).toEqual(cases.map((c) => offersAlreadyWent(c, TODAY)));
  });
});

describe('5. period', () => {
  it('a changed period sends exactly precision, start and end', () => {
    expect(periodSave(ITEM, day('2031-03-11', '2031-03-21'), TODAY)).toEqual(save({ precision: 'day', start: '2031-03-11', end: '2031-03-21' }));
  });
  it('undating sends all three null and nothing else', () => {
    expect(periodSave(ITEM, { ...periodDraftOf(ITEM), dated: false }, TODAY)).toEqual(save({ precision: null, start: null, end: null }));
  });
  it('undating a pending item is refused', () => {
    expect(periodSave(PENDING, { ...periodDraftOf(PENDING), dated: false }, TODAY).kind).toBe('refused');
  });
  it('a month or year span whose To is still blank is not ready', () => {
    expect(periodSave(ITEM, { dated: true, precision: 'month', start: '2031-03', end: '', spans: true }, TODAY)).toEqual({ kind: 'notReady' });
    expect(periodSave(ITEM, { dated: true, precision: 'year', start: '2031', end: '', spans: true }, TODAY)).toEqual({ kind: 'notReady' });
    expect(periodSave(ITEM, { dated: true, precision: 'year', start: '203', end: '', spans: false }, TODAY)).toEqual({ kind: 'notReady' });
  });
  it('an unchanged period is nothing', () => {
    expect(periodSave(ITEM, periodDraftOf(ITEM), TODAY)).toEqual(NONE);
    const month: TripDetail = { ...ITEM, precision: 'month', start: '2031-03', end: '2031-03' };
    expect(periodSave(month, periodDraftOf(month), TODAY)).toEqual(NONE);
  });
  it('a one-unit month sends end equal to start', () => {
    expect(periodSave(ITEM, { dated: true, precision: 'month', start: '2031-04', end: '', spans: false }, TODAY)).toEqual(save({ precision: 'month', start: '2031-04', end: '2031-04' }));
  });
  it('dating an undated item sends the triple', () => {
    expect(periodSave(UNDATED, day('2031-01-02', ''), TODAY)).toEqual(save({ precision: 'day', start: '2031-01-02', end: '2031-01-02' }));
  });
});

describe('6. stale-date count', () => {
  it('is zero when every date stays inside the new period', () => {
    expect(staleDateCount(ITEM, day('2031-03-01', '2031-03-31'), TODAY)).toBe(0);
  });
  it('counts places and cities together', () => {
    // 16 to 31 March: FR on the 10th and Zqtown on the 15th fall out; JP on the 20th stays.
    expect(staleDateCount(ITEM, day('2031-03-16', '2031-03-31'), TODAY)).toBe(2);
  });
  it('never counts an undated entry', () => {
    expect(staleDateCount(ITEM, day('2032-01-01', '2032-01-02'), TODAY)).toBe(3);
  });
  it('keeps the first and last day of the new period, counts the day before and the day after', () => {
    expect(staleDateCount(ITEM, day('2031-03-10', '2031-03-20'), TODAY)).toBe(0);
    expect(staleDateCount(ITEM, day('2031-03-11', '2031-03-20'), TODAY)).toBe(1);
    expect(staleDateCount(ITEM, day('2031-03-10', '2031-03-19'), TODAY)).toBe(1);
  });
  it('undating counts the dates after today and not those on or before it', () => {
    const mixed: TripDetail = {
      ...ITEM,
      places: [{ kind: 'country', code: 'FR', visitedOn: '2030-06-15' }, { kind: 'country', code: 'JP', visitedOn: '2030-06-16' }],
      cities: [{ name: 'Zqtown', parentKind: 'country', code: 'FR', source: 'geocoded', visitedOn: '2030-06-14', onList: true }],
    };
    expect(staleDateCount(mixed, { ...periodDraftOf(mixed), dated: false }, TODAY)).toBe(1);
  });
  it('counts nothing while the period is incomplete', () => {
    expect(staleDateCount(ITEM, { dated: true, precision: 'month', start: '2032-01', end: '', spans: true }, TODAY)).toBe(0);
    expect(staleDateCount(ITEM, { dated: true, precision: 'day', start: '', end: '', spans: false }, TODAY)).toBe(0);
  });
  it('says one and two dates in the singular and the plural', () => {
    expect(staleDateSentence(1)).toBe('1 visit date will be cleared');
    expect(staleDateSentence(2)).toBe('2 visit dates will be cleared');
  });
});

describe('7. members', () => {
  it('toggling on adds the id, ascending', () => {
    expect(memberToggle({ memberIds: [2] }, 1, HOUSEHOLD)).toEqual(save({ memberIds: [1, 2] }));
  });
  it('toggling off removes only that id', () => {
    expect(memberToggle({ memberIds: [1, 2, 3] }, 2, HOUSEHOLD)).toEqual(save({ memberIds: [1, 3] }));
  });
  it('a member outside the household is refused, never sent', () => {
    expect(memberToggle({ memberIds: [2] }, 9, HOUSEHOLD).kind).toBe('refused');
  });
  it('two toggles built from the previous response both survive; built from the stale original the first is lost', () => {
    const first = memberToggle(ITEM, 1, HOUSEHOLD);
    if (first.kind !== 'save') throw new Error('expected a save');
    const response = { ...ITEM, memberIds: first.body.memberIds };
    expect(memberToggle(response, 3, HOUSEHOLD)).toEqual(save({ memberIds: [1, 2, 3] }));
    expect(memberToggle(ITEM, 3, HOUSEHOLD)).toEqual(save({ memberIds: [2, 3] }));
  });
});

describe('8. places add', () => {
  it('appends and sends the whole list with visitedOn on every entry', () => {
    expect(placeAdd(ITEM, { kind: 'park', code: 'yose' })).toEqual(save({
      places: [
        { kind: 'country', code: 'FR', visitedOn: '2031-03-10', visitedUntil: null },
        { kind: 'country', code: 'JP', visitedOn: '2031-03-20', visitedUntil: null },
        { kind: 'country', code: 'JP', name: 'Zqville', visitedOn: null, visitedUntil: null },
        { kind: 'park', code: 'yose', visitedOn: null, visitedUntil: null },
      ],
    }));
  });
  it('refuses a duplicate catalog place and a typed duplicate differing in case or spaces', () => {
    expect(placeAdd(ITEM, { kind: 'country', code: 'FR' })).toEqual({ kind: 'refused', message: PLACE_DUPLICATE });
    expect(placeAdd(ITEM, { kind: 'country', code: 'JP', name: '  zqVILLE ' })).toEqual({ kind: 'refused', message: PLACE_DUPLICATE });
    expect(PLACE_DUPLICATE).toBe('That place is already on this item.');
  });
  it('refuses a typed place whose name is only whitespace, a non-breaking space included', () => {
    expect(placeAdd(ITEM, { kind: 'country', code: 'FR', name: '   ' })).toEqual({ kind: 'refused', message: PLACE_NAME_NEEDED });
  });
});

describe('9. cities add', () => {
  it('sends the whole cities list, never places; a stored city in its typed form, a list pick as { listKey }', () => {
    expect(cityAdd(ITEM, { name: 'Zqcity', parentKind: 'country', code: 'IT', listKey: 'it-zqcity' })).toEqual(save({
      cities: [
        { parentKind: 'country', code: 'FR', name: 'Zqtown', visitedOn: '2031-03-15', visitedUntil: null },
        { parentKind: 'state', code: 'CA', name: 'Zqhamlet', visitedOn: null, visitedUntil: null },
        { listKey: 'it-zqcity', visitedOn: null, visitedUntil: null },
      ],
    }));
  });
  // TR1ay (R9): a city already on the item is no longer a duplicate but another visit, which needs its own date; without
  // one it is refused with the contract's sentence (naming no place and no date). CITY_DUPLICATE stays for Undo.
  it('refuses a repeat of a city without its own date with the repeat sentence', () => {
    expect(cityAdd(ITEM, { name: 'zqtown', parentKind: 'country', code: 'FR' })).toEqual({ kind: 'refused', message: 'A repeated city needs a separate date for every visit.' });
    expect(CITY_DUPLICATE).toBe('That city is already on this item.');
  });
});

describe('10. remove and undo', () => {
  it('removing a place keeps every other entry with its own visitedOn and sends no cities', () => {
    expect(placeRemove(ITEM, ITEM.places[0])).toEqual(save({
      places: [{ kind: 'country', code: 'JP', visitedOn: '2031-03-20', visitedUntil: null }, { kind: 'country', code: 'JP', name: 'Zqville', visitedOn: null, visitedUntil: null }],
    }));
  });
  it('removing a city keeps the other with its own visitedOn and sends no places', () => {
    expect(cityRemove(ITEM, ITEM.cities[1])).toEqual(save({ cities: [{ parentKind: 'country', code: 'FR', name: 'Zqtown', visitedOn: '2031-03-15', visitedUntil: null }] }));
  });
  it('Undo puts the removed place back WITH its date', () => {
    const after: TripDetail = { ...ITEM, places: ITEM.places.slice(1) };
    expect(placeUndo(after, ITEM.places[0])).toEqual(save({
      places: [
        { kind: 'country', code: 'JP', visitedOn: '2031-03-20', visitedUntil: null },
        { kind: 'country', code: 'JP', name: 'Zqville', visitedOn: null, visitedUntil: null },
        { kind: 'country', code: 'FR', visitedOn: '2031-03-10', visitedUntil: null },
      ],
    }));
  });
  it('Undo puts the removed city back with its date, in its typed form', () => {
    const after: TripDetail = { ...ITEM, cities: ITEM.cities.slice(1) };
    expect(cityUndo(after, ITEM.cities[0])).toEqual(save({
      cities: [{ parentKind: 'state', code: 'CA', name: 'Zqhamlet', visitedOn: null, visitedUntil: null }, { parentKind: 'country', code: 'FR', name: 'Zqtown', visitedOn: '2031-03-15', visitedUntil: null }],
    }));
  });
  it('Undo after the same place was added again is refused, not doubled', () => {
    expect(placeUndo(ITEM, ITEM.places[0])).toEqual({ kind: 'refused', message: PLACE_DUPLICATE });
    expect(cityUndo(ITEM, ITEM.cities[0])).toEqual({ kind: 'refused', message: CITY_DUPLICATE });
  });
});

describe('11. visit date edit', () => {
  it('setting a date sends the whole list with that one entry changed', () => {
    expect(placeDate(ITEM, ITEM.places[2], '2031-03-12', TODAY)).toEqual(save({
      places: [
        { kind: 'country', code: 'FR', visitedOn: '2031-03-10', visitedUntil: null },
        { kind: 'country', code: 'JP', visitedOn: '2031-03-20', visitedUntil: null },
        { kind: 'country', code: 'JP', name: 'Zqville', visitedOn: '2031-03-12', visitedUntil: null },
      ],
    }));
    expect(cityDate(ITEM, ITEM.cities[1], '2031-03-11', TODAY)).toEqual(save({
      cities: [{ parentKind: 'country', code: 'FR', name: 'Zqtown', visitedOn: '2031-03-15', visitedUntil: null }, { parentKind: 'state', code: 'CA', name: 'Zqhamlet', visitedOn: '2031-03-11', visitedUntil: null }],
    }));
  });
  it('clearing sends that entry with visitedOn: null, the key present', () => {
    const out = placeDate(ITEM, ITEM.places[0], null, TODAY);
    expect(out).toEqual(save({
      places: [
        { kind: 'country', code: 'FR', visitedOn: null, visitedUntil: null },
        { kind: 'country', code: 'JP', visitedOn: '2031-03-20', visitedUntil: null },
        { kind: 'country', code: 'JP', name: 'Zqville', visitedOn: null, visitedUntil: null },
      ],
    }));
    if (out.kind === 'save') expect(Object.keys((out.body.places as object[])[0])).toContain('visitedOn');
    expect(cityDate(ITEM, ITEM.cities[0], null, TODAY)).toEqual(save({
      cities: [{ parentKind: 'country', code: 'FR', name: 'Zqtown', visitedOn: null, visitedUntil: null }, { parentKind: 'state', code: 'CA', name: 'Zqhamlet', visitedOn: null, visitedUntil: null }],
    }));
  });
  it('refuses a date outside the stored period before sending', () => {
    expect(placeDate(ITEM, ITEM.places[2], '2031-03-09', TODAY)).toEqual({ kind: 'refused', message: DATE_OUTSIDE });
    expect(placeDate(ITEM, ITEM.places[2], '2031-03-21', TODAY)).toEqual({ kind: 'refused', message: DATE_OUTSIDE });
    expect(cityDate(ITEM, ITEM.cities[1], '2031-04-01', TODAY)).toEqual({ kind: 'refused', message: DATE_OUTSIDE });
  });
  it('an undated item is bounded by max = today only', () => {
    expect(storedDateBounds(UNDATED, TODAY)).toEqual({ max: TODAY });
    expect(storedDateBounds(ITEM, TODAY)).toEqual({ min: '2031-03-10', max: '2031-03-20' });
    expect(placeDate(UNDATED, UNDATED.places[2], '2030-06-16', TODAY).kind).toBe('refused');
    expect(placeDate(UNDATED, UNDATED.places[2], '1999-01-01', TODAY).kind).toBe('save');
  });
});

describe('12. line save', () => {
  const LINE: TripLine = { id: 5, kind: 'hotel', label: 'ZQTW Inn', estimate: '80.00', actual: '0.00', difference: '80.00', chargeCount: 0 };
  const KIND_NAMED: TripLine = { ...LINE, label: 'Hotel' };
  it('a changed kind sends { kind } only', () => {
    expect(lineSave(LINE, { field: 'kind', value: 'flight' })).toEqual(save({ kind: 'flight' }));
  });
  it('a line named after its kind keeps following it through a kind change', () => {
    expect(lineSave(KIND_NAMED, { field: 'kind', value: 'flight' })).toEqual(save({ kind: 'flight', label: 'Flight' }));
  });
  it('a changed estimate sends { estimate } only, as trimmed text', () => {
    expect(lineSave(LINE, { field: 'estimate', value: ' 95.5 ' })).toEqual(save({ estimate: '95.5' }));
  });
  it('a changed name sends { label } only', () => {
    expect(lineSave(LINE, { field: 'label', value: 'ZQTW Lodge' })).toEqual(save({ label: 'ZQTW Lodge' }));
  });
  it('a blank name is sent as the kind\'s own word', () => {
    expect(lineSave(LINE, { field: 'label', value: '  ' })).toEqual(save({ label: 'Hotel' }));
  });
  it('a line named after its kind shows an empty name field', () => {
    expect(lineNameField(KIND_NAMED)).toBe('');
    expect(lineNameField(LINE)).toBe('ZQTW Inn');
  });
  it('an unchanged line sends nothing', () => {
    expect(lineSave(LINE, { field: 'kind', value: 'hotel' })).toEqual(NONE);
    expect(lineSave(LINE, { field: 'label', value: 'ZQTW Inn ' })).toEqual(NONE);
    expect(lineSave(LINE, { field: 'estimate', value: '80.00' })).toEqual(NONE);
    expect(lineSave(KIND_NAMED, { field: 'label', value: '' })).toEqual(NONE);
  });
});

describe('13. line remove and undo', () => {
  const LINE: TripLine = { id: 5, kind: 'car_rental', label: 'ZQTW Car', estimate: '30.00', actual: '0.00', difference: '30.00', chargeCount: 0 };
  it('a line with no charges gets an Undo that re-POSTs exactly its kind, label and estimate', () => {
    expect(lineRemoval(LINE)).toEqual({ undo: { kind: 'car_rental', label: 'ZQTW Car', estimate: '30.00' }, confirm: null });
  });
  it('a line holding charges gets NO Undo and the confirmation sentence, singular and plural', () => {
    expect(lineRemoval({ ...LINE, chargeCount: 1 })).toEqual({ undo: null, confirm: 'Its 1 charge stays on the trip, unplaced.' });
    expect(lineRemoval({ ...LINE, chargeCount: 3 })).toEqual({ undo: null, confirm: 'Its 3 charges stay on the trip, unplaced.' });
  });
});

describe('14. one save in flight per field', () => {
  /** A promise the test resolves by hand. */
  function deferred<T>() {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((r) => { resolve = r; });
    return { promise, resolve };
  }
  const tick = () => new Promise((r) => setTimeout(r, 0));

  it('a save to a different field starts while the first is pending', async () => {
    const q = createSaveQueue({ v: 0 });
    const first = deferred<{ next: { v: number } | null; value: string }>();
    const started: string[] = [];
    void q.run('members', () => { started.push('members'); return first.promise; });
    void q.run('name', async () => { started.push('name'); return { next: null, value: 'n' }; });
    await tick();
    expect(started).toEqual(['members', 'name']);
    expect(q.pending('members')).toBe(true);
    first.resolve({ next: { v: 1 }, value: 'm' });
    await tick();
    expect(q.pending('members')).toBe(false);
  });

  it('a second save to the same field waits and is built from the first one\'s result', async () => {
    const q = createSaveQueue<{ memberIds: number[] }>({ memberIds: [2] });
    const first = deferred<void>();
    const seen: number[][] = [];
    const toggle = (id: number) => q.run('members', async (base) => {
      seen.push(base.memberIds);
      const out = memberToggle(base, id, HOUSEHOLD);
      if (out.kind !== 'save') throw new Error('expected a save');
      if (id === 1) await first.promise;
      return { next: { memberIds: out.body.memberIds }, value: out.body.memberIds };
    });
    const a = toggle(1);
    const b = toggle(3);
    await tick();
    expect(seen).toEqual([[2]]);
    first.resolve();
    expect(await a).toEqual([1, 2]);
    expect(await b).toEqual([1, 2, 3]);
    expect(seen).toEqual([[2], [1, 2]]);
    expect(q.base()).toEqual({ memberIds: [1, 2, 3] });
  });

  it('a failed save keeps the base and does not block the next one', async () => {
    const q = createSaveQueue({ v: 0 });
    await expect(q.run('places', async () => { throw new Error('ZQTW refused'); })).rejects.toThrow('ZQTW refused');
    expect(await q.run('places', async (base) => ({ next: { v: base.v + 1 }, value: base.v }))).toBe(0);
    expect(q.base()).toEqual({ v: 1 });
  });
});
