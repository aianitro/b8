// TR1g — `tripInitial`, the one character a trip badge shows (TB-U1 to TB-U9).
//
// Each case is a way `name[0]` or `charAt(0)` goes wrong on a name a person would actually type: a
// lowercase letter, an accented one, a digit or a quote, an emoji (a surrogate pair), a ZWJ family
// sequence, a letter followed by a combining accent, a letter that uppercases to two letters, and a
// name with leading or only whitespace. Every expected value is also checked to be exactly one
// grapheme, because that is the badge's box.

import { describe, expect, it } from 'vitest';
import { tripInitial } from './tripBadge';

const graphemeCount = (s: string) => [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].length;

function expectInitial(name: string, expected: string) {
  const got = tripInitial(name);
  expect(got).toBe(expected);
  expect(graphemeCount(got)).toBe(1);
}

describe('tripInitial (TR1g)', () => {
  it('TB-U1: a plain name gives its first letter, uppercased whatever its case', () => {
    expectInitial('Paris', 'P');
    expectInitial('paris', 'P');
  });

  it('TB-U2: an accented lowercase first letter is uppercased with its accent', () => {
    expectInitial('été', 'É');
  });

  it('TB-U3: a first character that is not a letter shows as itself', () => {
    expectInitial('2027 Japan', '2');
    expectInitial('"Quoted"', '"');
  });

  it('TB-U4: an emoji is kept whole, not split into half a surrogate pair', () => {
    expectInitial('🌴 Bali', '🌴');
    expect('🌴 Bali'[0]).not.toBe('🌴');
  });

  it('TB-U5: a ZWJ family sequence is one grapheme and is kept whole', () => {
    const family = '\u{1F468}‍\u{1F469}‍\u{1F467}';
    expectInitial(`${family} Trip`, family);
  });

  it('TB-U6: a letter followed by a combining accent stays one grapheme beginning with the capital', () => {
    const got = tripInitial('évora');
    expect(got.startsWith('E')).toBe(true);
    expect(got.normalize('NFC')).toBe('É');
    expect(graphemeCount(got)).toBe(1);
  });

  it('TB-U7: a letter that uppercases to two keeps only the first', () => {
    expect('ß'.toUpperCase()).toBe('SS');
    expectInitial('ß', 'S');
  });

  it('TB-U8: leading and trailing whitespace is trimmed first', () => {
    expectInitial('  rome', 'R');
    expectInitial('\trome  ', 'R');
  });

  it('TB-U9: an empty or blank name gives a question mark', () => {
    expectInitial('', '?');
    expectInitial('   ', '?');
  });
});
