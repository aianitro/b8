// TR1b — the suggestion window as pure text arithmetic (T1B-U1 to U5): the "from" end is twelve
// calendar months (not 365 days) with the leap-day clamp, the "to" end is seven calendar days carried
// across month and year ends, the window follows the precision's first and last day, no Date or clock
// is used, and a sweep of every day from 2000 to 2100 checks both ends against an oracle written here.
//
// Every day below is a fabricated calendar fact; no ledger value appears in this file.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { tripDaysInMonth } from '@b8/contracts/trips';
import { suggestionWindowFrom, suggestionWindowTo, tripSuggestionWindow } from './tripWindow';

const HERE = fileURLToPath(new URL('.', import.meta.url));

describe('trip suggestion window (TR1b)', () => {
  it('T1B-U1 (the "from" end): twelve calendar months before the start, the 29th of February clamped to the 28th', () => {
    const cases: [string, string][] = [
      ['2027-03-31', '2026-03-31'], ['2027-03-01', '2026-03-01'], ['2028-02-29', '2027-02-28'], ['2032-02-29', '2031-02-28'],
      ['2027-02-28', '2026-02-28'], ['2028-03-01', '2027-03-01'], ['2096-03-01', '2095-03-01'], ['2027-01-01', '2026-01-01'],
      ['2000-01-01', '1999-01-01'],
    ];
    for (const [start, from] of cases) expect([start, suggestionWindowFrom(start)]).toEqual([start, from]);
  });

  it('T1B-U2 (the "to" end): seven calendar days after the end, across month, year and leap-day ends', () => {
    const cases: [string, string][] = [
      ['2027-04-30', '2027-05-07'], ['2027-04-24', '2027-05-01'], ['2027-05-31', '2027-06-07'], ['2027-12-31', '2028-01-07'],
      ['2027-12-25', '2028-01-01'], ['2028-02-22', '2028-02-29'], ['2028-02-23', '2028-03-01'], ['2027-02-21', '2027-02-28'],
      ['2027-02-22', '2027-03-01'], ['2100-02-22', '2100-03-01'], ['2100-12-31', '2101-01-07'],
    ];
    for (const [end, to] of cases) expect([end, suggestionWindowTo(end)]).toEqual([end, to]);
  });

  it('T1B-U3 (the window per precision): built from periodStartOf and periodEndOf, never from the unit text', () => {
    // `tripSuggestionWindow` is what the store calls with a stored trip's precision and unit texts.
    const win = tripSuggestionWindow;
    expect(win('day', '2027-04-12', '2027-04-18')).toEqual({ windowFrom: '2026-04-12', windowTo: '2027-04-25' });
    expect(win('month', '2027-04', '2027-04')).toEqual({ windowFrom: '2026-04-01', windowTo: '2027-05-07' });
    expect(win('year', '2027', '2027')).toEqual({ windowFrom: '2026-01-01', windowTo: '2028-01-07' });
    expect(win('month', '2027-11', '2028-01')).toEqual({ windowFrom: '2026-11-01', windowTo: '2028-02-07' });
    expect(win('month', '2028-02', '2028-02')).toEqual({ windowFrom: '2027-02-01', windowTo: '2028-03-07' });
    expect(win('day', '2028-02-29', '2028-02-29')).toEqual({ windowFrom: '2027-02-28', windowTo: '2028-03-07' });
  });

  it('T1B-U4 (no Date, no clock): the trips domain and the window code use no Date object and no timer', () => {
    for (const file of ['trips.ts', 'tripWindow.ts']) {
      const code = readFileSync(join(HERE, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
      expect({ file, hit: code.match(/new Date|\bDate\.|\bDate\(|performance\.now/)?.[0] ?? null }).toEqual({ file, hit: null });
    }
  });

  it('T1B-U5 (sweep against an independent oracle): every day from 2000 to 2100', () => {
    // The oracle's own successor: written here, not imported, with its own leap rule.
    const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const lengths = (y: number) => [31, leap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    const fmt = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const succ = (t: string) => {
      const [y, m, d] = t.split('-').map((p) => parseInt(p, 10));
      if (d < lengths(y)[m - 1]) return fmt(y, m, d + 1);
      return m < 12 ? fmt(y, m + 1, 1) : fmt(y + 1, 1, 1);
    };
    const problems: string[] = [];
    let days = 0;
    for (let day = '2000-01-01'; day <= '2100-12-31'; day = succ(day)) {
      days++;
      const [y, m, d] = day.split('-').map((p) => parseInt(p, 10));
      const from = suggestionWindowFrom(day);
      const [fy, fm, fd] = from.split('-').map((p) => parseInt(p, 10));
      const clamp = m === 2 && d === 29;
      const fromOk = /^\d{4}-\d{2}-\d{2}$/.test(from) && fd >= 1 && fd <= tripDaysInMonth(fy, fm) && fy === y - 1 && fm === m
        && (clamp ? fd === 28 : fd === d) && from < day;
      if (!fromOk) problems.push(`from ${day} -> ${from}`);
      let seven = day;
      for (let i = 0; i < 7; i++) seven = succ(seven);
      const to = suggestionWindowTo(day);
      if (to !== seven) problems.push(`to ${day} -> ${to}, oracle ${seven}`);
      if (problems.length > 5) break;
    }
    expect(problems).toEqual([]);
    expect(days).toBe(36890);
  });
});
