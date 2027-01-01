// The /travel filter bar remembered per browser (owner 2026-12-31): what a cookie value turns into on the page.
import { describe, expect, it } from 'vitest';
import { sortPref, yearPref } from './listPrefs';
import { resolveTravelParams } from './travelPage';

describe('yearPref', () => {
  it('reads all as All years and four digits as the year parameter', () => {
    expect(yearPref('all')).toBeNull();
    expect(yearPref('2026')).toBe('2026');
  });
  it('ignores anything else', () => {
    for (const raw of [undefined, '', '26', '20260', 'x2026', 'All']) expect(yearPref(raw), String(raw)).toBeUndefined();
  });
  it('is range-checked by the page resolver like a URL value', () => {
    expect(resolveTravelParams({ year: yearPref('1999') ?? undefined }, '2026-12-31').year).toBeNull();
    expect(resolveTravelParams({ year: yearPref('2031') ?? undefined }, '2026-12-31').year).toBe(2031);
  });
});

describe('sortPref', () => {
  it('keeps newest and oldest only', () => {
    expect(sortPref('newest')).toBe('newest');
    expect(sortPref('oldest')).toBe('oldest');
    for (const raw of [undefined, '', 'flipped', 'Newest']) expect(sortPref(raw), String(raw)).toBeUndefined();
  });
});
