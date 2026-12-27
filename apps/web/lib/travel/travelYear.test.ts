// TR1j — the year filter's pure rules (plan/tasks/TR1j-travel-year-filter/SPEC.md, TY-U1 to TY-U7): which items a year
// keeps (the OVERLAP rule, both bounds inclusive), what the `year` parameter resolves to (All years is `null`, never a
// default year), which years the Year select offers, the empty sentence, and the URLs. No database, no browser and no
// clock: every "today" is a literal and every period is 'YYYY-MM-DD' text.
//
// EVERYTHING IS FABRICATED: ids are bare integers, dates are far from today.

import { describe, expect, it } from 'vitest';
import {
  itemOverlapsYear, itemsForYear, resolveTravelParams, resolveTravelYear, rollupYearHref, travelHref, yearChoices,
  yearEmptySentence,
} from './travelPage';

const TODAY = '2026-12-25';
const p = (periodStart: string | null, periodEnd: string | null) => ({ periodStart, periodEnd });

/** The "no junk year in this href" check every negative assertion below uses; TY-U7 proves it bites. */
const badYear = (href: string) => /year=(null|undefined|NaN|0\b|0000|&|$)/.test(href);

// ─── TY-U1 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-U1: itemOverlapsYear is the inclusive overlap rule', () => {
  const Y = 2031;
  const inside: [string, ReturnType<typeof p>][] = [
    ['day item', p('2031-06-10', '2031-06-12')],
    ['month item', p('2031-06-01', '2031-06-30')],
    ['year item', p('2031-01-01', '2031-12-31')],
    ['Dec-Jan span into the year (kills the start-year rule)', p('2030-12-28', '2031-01-03')],
    ['Dec-Jan span out of the year', p('2031-12-30', '2032-01-02')],
    ['multi-year span covering the year (kills the start-year rule)', p('2029-05-01', '2033-05-01')],
    ['ends on 1 January (kills an exclusive end bound)', p('2030-11-01', '2031-01-01')],
    ['starts on 31 December (kills an exclusive start bound)', p('2031-12-31', '2032-01-05')],
    ['the one day 1 January', p('2031-01-01', '2031-01-01')],
    ['the one day 31 December', p('2031-12-31', '2031-12-31')],
  ];
  for (const [label, item] of inside) it(`keeps a ${label}`, () => expect(itemOverlapsYear(item, Y)).toBe(true));

  const outside: [string, ReturnType<typeof p>][] = [
    ['period ending 2030-12-31 (the neighbour year\'s last day)', p('2030-12-01', '2030-12-31')],
    ['period starting 2032-01-01 (the neighbour year\'s first day)', p('2032-01-01', '2032-01-03')],
    ['period entirely in 2019', p('2019-03-01', '2019-03-09')],
    ['undated item', p(null, null)],
    ['period with only a start (treated as undated)', p('2031-01-01', null)],
    ['period with only an end (treated as undated)', p(null, '2031-12-31')],
  ];
  for (const [label, item] of outside) it(`drops a ${label}`, () => expect(itemOverlapsYear(item, Y)).toBe(false));

  it('counts a Dec-Jan item in both of its years and in no other', () => {
    const decJan = p('2030-12-28', '2031-01-03');
    expect([2029, 2030, 2031, 2032].map((y) => itemOverlapsYear(decJan, y))).toEqual([false, true, true, false]);
  });
  it('counts a 2029-2033 span in every year between, ends included', () => {
    const span = p('2029-05-01', '2033-05-01');
    expect([2028, 2029, 2030, 2031, 2032, 2033, 2034].map((y) => itemOverlapsYear(span, y)))
      .toEqual([false, true, true, true, true, true, false]);
  });
  it('works at the 2000 and 2100 edges (no off-by-one year)', () => {
    expect(itemOverlapsYear(p('2000-01-01', '2000-01-01'), 2000)).toBe(true);
    expect(itemOverlapsYear(p('1999-12-31', '1999-12-31'), 2000)).toBe(false);
    expect(itemOverlapsYear(p('1999-12-31', '2000-01-01'), 2000)).toBe(true);
    expect(itemOverlapsYear(p('2100-12-31', '2100-12-31'), 2100)).toBe(true);
    expect(itemOverlapsYear(p('2101-01-01', '2101-01-01'), 2100)).toBe(false);
    expect(itemOverlapsYear(p('2100-06-01', '2100-06-01'), 2099)).toBe(false);
    expect(itemOverlapsYear(p('2100-06-01', '2100-06-01'), 2101)).toBe(false);
  });
});

// ─── TY-U2 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-U2: itemsForYear filters without sorting or mutating', () => {
  const items = Object.freeze([
    { id: 5, ...p('2031-03-01', '2031-03-02') },
    { id: 1, ...p('2019-03-01', '2019-03-02') },
    { id: 9, ...p(null, null) },
    { id: 2, ...p('2030-12-30', '2031-01-02') },
    { id: 7, ...p('2032-01-01', '2032-01-01') },
  ]);
  it('returns every item, undated included, in the same order and as a copy, for All years (null)', () => {
    const all = itemsForYear(items, null);
    expect(all.map((t) => t.id)).toEqual([5, 1, 9, 2, 7]);
    expect(all).not.toBe(items);
  });
  it('keeps only the overlapping items, in input order (ids 5 then 2, not re-sorted)', () => {
    expect(itemsForYear(items, 2031).map((t) => t.id)).toEqual([5, 2]);
    const shuffled = Object.freeze([items[3], items[0], items[2], items[1]]);
    expect(itemsForYear(shuffled, 2031).map((t) => t.id)).toEqual([2, 5]);
  });
  it('drops the undated item while a year is chosen', () => {
    for (const y of [2019, 2030, 2031, 2032]) expect(itemsForYear(items, y).map((t) => t.id)).not.toContain(9);
  });
  it('gives [] for an empty list, and never mutates its (frozen) input', () => {
    expect(itemsForYear([], 2031)).toEqual([]);
    expect(itemsForYear([], null)).toEqual([]);
    expect(() => itemsForYear(items, 2031)).not.toThrow();
    expect(items.map((t) => t.id)).toEqual([5, 1, 9, 2, 7]);
  });
});

// ─── TY-U3 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-U3: the year parameter resolves to a number or to All (null)', () => {
  it('accepts four ASCII digits from 2000 to 2100', () => {
    expect(resolveTravelYear('2000')).toBe(2000);
    expect(resolveTravelYear('2031')).toBe(2031);
    expect(resolveTravelYear('2100')).toBe(2100);
  });
  it('makes everything else null (kills Number()/parseInt leniency and 0 as the All sentinel)', () => {
    for (const raw of [undefined, '', '1999', '2101', '20x0', ' 2030', '2030 ', '02030', '+2030', '2030.0', '2e3', '٢٠٣٠']) {
      expect(resolveTravelYear(raw), String(raw)).toBeNull();
    }
  });
  it('makes a repeated year null rather than taking its first value', () => {
    expect(resolveTravelParams({ year: ['2030', '2031'] }, TODAY).year).toBeNull();
    expect(resolveTravelParams({ year: ['2031'] }, TODAY).year).toBeNull();
  });
  it('defaults to All, not to the year after today (the old default)', () => {
    expect(resolveTravelParams(undefined, TODAY)).toEqual({ tab: 'upcoming', map: 'world', year: null });
    expect(resolveTravelParams({}, TODAY).year).toBeNull();
    expect(resolveTravelParams({}, TODAY).year).not.toBe(2027);
    expect(resolveTravelParams({ year: '2031' }, TODAY).year).toBe(2031);
  });
  it('never throws on arrays anywhere', () => {
    expect(() => resolveTravelParams({ tab: ['x'], map: ['y'], year: ['z'], who: ['w'] }, TODAY)).not.toThrow();
  });
});

// ─── TY-U4 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-U4: yearChoices offers the touched years, newest first, inside 2000..2100', () => {
  const items = [
    p('2031-06-01', '2031-06-05'),
    p('2030-12-28', '2031-01-03'),
    p(null, null),
    p('1998-03-01', '1998-03-05'),
    p('1999-12-30', '2000-01-02'),
    p('2099-12-30', '2101-01-02'),
  ];
  const valid = (ys: number[]) => {
    for (const y of ys) {
      expect(Number.isInteger(y), String(y)).toBe(true);
      expect(y).toBeGreaterThanOrEqual(2000);
      expect(y).toBeLessThanOrEqual(2100);
    }
    expect(new Set(ys).size).toBe(ys.length);
    expect([...ys].sort((a, b) => b - a)).toEqual(ys);
  };
  it('gives [2100, 2099, 2031, 2030, 2000] with nothing chosen', () => {
    const ys = yearChoices(items, null);
    expect(ys).toEqual([2100, 2099, 2031, 2030, 2000]);
    valid(ys);
  });
  it('always offers the chosen year, in order, even when no item touches it', () => {
    const ys = yearChoices(items, 2050);
    expect(ys).toEqual([2100, 2099, 2050, 2031, 2030, 2000]);
    valid(ys);
  });
  it('gives [] for no items and nothing chosen, and only the chosen year for no items', () => {
    expect(yearChoices([], null)).toEqual([]);
    expect(yearChoices([], 2031)).toEqual([2031]);
  });
  it('counts a chosen year an item already touches once', () => {
    expect(yearChoices(items, 2031).filter((y) => y === 2031)).toHaveLength(1);
  });
  it('bounds a 100-year span to at most 101 distinct years', () => {
    const ys = yearChoices([p('1950-01-01', '2150-12-31'), p('2010-01-01', '2060-01-01')], null);
    expect(ys.length).toBeLessThanOrEqual(101);
    expect(ys[0]).toBe(2100);
    expect(ys[ys.length - 1]).toBe(2000);
    valid(ys);
  });
  it('adds nothing for a period wholly before 2000 or after 2100', () => {
    expect(yearChoices([p('1990-01-01', '1999-12-31'), p('2101-01-01', '2105-01-01')], null)).toEqual([]);
  });
});

// ─── TY-U5 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-U5: the empty sentence names the year', () => {
  it('says the exact sentence for each tab', () => {
    expect(yearEmptySentence('upcoming', 2031)).toBe('No upcoming items in 2031.');
    expect(yearEmptySentence('past', 2031)).toBe('No past items in 2031.');
    for (const s of [yearEmptySentence('upcoming', 2031), yearEmptySentence('past', 2031)]) expect(s).not.toMatch(/null|undefined|NaN/);
  });
});

// ─── TY-U6 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-U6: the URLs carry a year only when there is one', () => {
  it('keeps the TV1b URL with a year and drops year for null or undefined', () => {
    expect(travelHref({ map: 'us', tab: 'past', year: 2031, who: 3 })).toBe('/travel?map=us&tab=past&year=2031&who=3');
    expect(travelHref({ map: 'us', tab: 'past', year: null, who: 3 })).toBe('/travel?map=us&tab=past&who=3');
    expect(travelHref({ map: 'us', tab: 'past', year: undefined, who: 3 })).toBe('/travel?map=us&tab=past&who=3');
    expect(travelHref({ map: 'world', tab: 'upcoming', year: null, who: null })).toBe('/travel?map=world&tab=upcoming');
  });
  it('never writes a junk year over the whole matrix', () => {
    for (const year of [null, undefined, 2000, 2100]) {
      for (const who of [null, 0, 3]) {
        for (const tab of ['upcoming', 'past'] as const) {
          const href = travelHref({ map: 'world', tab, year, who });
          expect(badYear(href), href).toBe(false);
          expect(href.includes('year='), href).toBe(typeof year === 'number');
        }
      }
    }
  });
  it('leaves the two-argument roll-up link unchanged', () => {
    expect(rollupYearHref('past', 2030)).toBe('/travel?tab=past&year=2030');
  });
});

// ─── TY-U7 ───────────────────────────────────────────────────────────────────────────────────

describe('TY-U7: the junk-year check bites', () => {
  it('flags year=null, year=0 and an empty year, and passes a URL with no year or a real one', () => {
    expect(badYear('/travel?tab=past&year=null')).toBe(true);
    expect(badYear('/travel?year=0')).toBe(true);
    expect(badYear('/travel?year=')).toBe(true);
    expect(badYear('/travel?year=&tab=past')).toBe(true);
    expect(badYear('/travel?year=NaN')).toBe(true);
    expect(badYear('/travel?year=undefined')).toBe(true);
    expect(badYear('/travel?tab=past')).toBe(false);
    expect(badYear('/travel?tab=past&year=2031')).toBe(false);
  });
});
