import { describe, expect, it } from 'vitest';
import { PLACE_COUNTRIES } from '@b8/contracts/placesCatalog';
import { countryFlag, placeFlag } from './flag';

describe('country flags', () => {
  it('builds the regional-indicator pair', () => {
    expect(countryFlag('JP')).toBe('🇯🇵');
    expect(countryFlag('GB')).toBe('🇬🇧');
  });
  it('gives every catalog country a flag', () => {
    for (const c of PLACE_COUNTRIES) expect(countryFlag(c.code), c.code).not.toBeNull();
  });
  it('refuses anything but two capital letters', () => {
    expect(countryFlag('jp')).toBeNull();
    expect(countryFlag('USA')).toBeNull();
    expect(countryFlag('')).toBeNull();
  });
  it('flags countries and typed places in a country, not states or parks', () => {
    expect(placeFlag({ kind: 'country', code: 'FR' })).toBe('🇫🇷');
    expect(placeFlag({ kind: 'state', code: 'CA' })).toBeNull();
    expect(placeFlag({ kind: 'park', code: 'yose' })).toBeNull();
  });
});
