// P8-42i — the relative age of a balance reading (T42i-U1): whole calendar days between two
// `YYYY-MM-DD` dates, in words, at every boundary the spec fixes. Pure; both dates are arguments, so no
// clock is read here and none is faked.

import { describe, expect, it } from 'vitest';
import { relativeAge, updatedText } from './loyaltyBalances';

describe('the Updated cell (P8-42i)', () => {
  it('T42i-U1: the age words at each boundary, a future reading as today, the leap day and the year boundary, and the dash for no reading', () => {
    const today = '2026-06-10';
    const table: [string, string][] = [
      ['2026-06-10', 'today'],
      ['2026-06-11', 'today'], // one day ahead: the server accepts it, and it is never "-1 days ago"
      ['2026-06-12', 'today'],
      ['2026-06-09', 'yesterday'],
      ['2026-06-08', '2 days ago'],
      ['2026-04-12', '59 days ago'],
      ['2026-04-11', '2 months ago'], // 60 days
      ['2025-06-10', '12 months ago'], // 365 days
      ['2024-06-11', '24 months ago'], // 729 days
      ['2024-06-10', '2 years ago'], // 730 days
    ];
    for (const [asOf, words] of table) expect(relativeAge(asOf, today), asOf).toBe(words);
    // The leap day counts; a non-leap February has none; a year boundary is one day.
    expect(relativeAge('2024-02-28', '2024-03-01')).toBe('2 days ago');
    expect(relativeAge('2025-02-28', '2025-03-01')).toBe('yesterday');
    expect(relativeAge('2025-12-31', '2026-01-01')).toBe('yesterday');
    // Rounded down, never up: 89 days is still two months, 1094 days still two years.
    expect(relativeAge('2026-03-13', today)).toBe('2 months ago');
    expect(relativeAge('2023-06-12', today)).toBe('2 years ago');

    // The cell: age and source word joined by a middle dot; the dash with no reading; the as-of date
    // standing in for the age before the device's day is known.
    expect(updatedText('2026-05-29', 'email', today)).toBe('12 days ago · email');
    expect(updatedText('2026-06-10', 'import', today)).toBe('today · imported');
    expect(updatedText('2026-06-09', 'typed', today)).toBe('yesterday · typed');
    expect(updatedText('2026-06-09', 'screenshot', today)).toBe('yesterday · screenshot');
    expect(updatedText(null, null, today)).toBe('—');
    expect(updatedText('2026-05-29', 'email', null)).toBe('2026-05-29 · email');
  });
});
