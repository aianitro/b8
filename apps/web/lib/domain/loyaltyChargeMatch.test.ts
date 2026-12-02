// P8-42e2c — the text signal (U3): one rule, pure, decided from four strings (SPEC.md D3a).
//
// A table of fabricated property, program and charge texts, each answer checked as a boolean. The
// module is reached through a namespace import and the function is asserted to exist first, so an
// absent export is an assertion failure rather than a load error.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as match from './loyaltyChargeMatch';

type Input = { property: string | null; programName: string; chargeText: string | null; chargeMerchant: string | null };

/** A program whose name has no qualifying word, so only the property can give a signal. */
const NO_WORD = 'The Hotel Club';

const CASES: { why: string; input: Input; want: boolean }[] = [
  // True.
  { why: 'both of a two-word property in the name', want: true,
    input: { property: 'Grand Harborview', programName: NO_WORD, chargeText: 'GRAND HARBORVIEW POS', chargeMerchant: null } },
  { why: 'the two words split between name and merchant', want: true,
    input: { property: 'Grand Harborview', programName: NO_WORD, chargeText: 'POS GRAND', chargeMerchant: 'Harborview' } },
  { why: 'case and punctuation differences', want: true,
    input: { property: 'zq42e grand', programName: NO_WORD, chargeText: 'ZQ42E-GRAND', chargeMerchant: null } },
  { why: 'a one-qualifying-word property with that word present', want: true,
    input: { property: 'The Larkspur Hotel', programName: NO_WORD, chargeText: 'LARKSPUR FOLIO', chargeMerchant: null } },
  { why: 'the program\'s first qualifying word, no property', want: true,
    input: { property: null, programName: 'ZQ42E Hotels Rewards', chargeText: 'ZQ42E BOOKING', chargeMerchant: null } },
  { why: 'two of a three-word property', want: true,
    input: { property: 'ZQ42E Grand Springfield', programName: NO_WORD, chargeText: 'GRAND SPRINGFIELD', chargeMerchant: null } },
  // False.
  { why: 'only one of two property words', want: false,
    input: { property: 'Grand Harborview', programName: NO_WORD, chargeText: 'GRAND CAFE', chargeMerchant: null } },
  { why: 'a property word only inside a longer word', want: false,
    input: { property: 'Grand Harborview', programName: NO_WORD, chargeText: 'GRANDVIEW HARBORVIEWS', chargeMerchant: null } },
  { why: 'a property made only of stop words', want: false,
    input: { property: 'The Hotel and Spa', programName: NO_WORD, chargeText: 'THE HOTEL AND SPA', chargeMerchant: null } },
  { why: 'a null property and a program with no qualifying word', want: false,
    input: { property: null, programName: NO_WORD, chargeText: 'THE HOTEL CLUB', chargeMerchant: 'Club' } },
  { why: 'null name and merchant', want: false,
    input: { property: 'Grand Harborview', programName: 'ZQ42E Hotels', chargeText: null, chargeMerchant: null } },
  { why: 'an empty string everywhere', want: false,
    input: { property: '', programName: '', chargeText: '', chargeMerchant: '' } },
  { why: 'a charge text of stop words only', want: false,
    input: { property: 'Grand Harborview', programName: 'ZQ42E Hotels', chargeText: 'HOTEL RESORT SUITES', chargeMerchant: 'Rewards Club' } },
  { why: 'the program word only inside a longer word', want: false,
    input: { property: null, programName: 'ZQ42E Hotels', chargeText: 'ZQ42EX BOOKING', chargeMerchant: null } },
  { why: 'a second program word, not the first', want: false,
    input: { property: null, programName: 'ZQ42E Larkspur Hotels', chargeText: 'LARKSPUR BOOKING', chargeMerchant: null } },
];

describe('the text signal', () => {
  it('T42e2c-U3: whole qualifying words only, two of a property or the program\'s first, pure and boolean', () => {
    expect(typeof match.chargeTextSignal).toBe('function');
    const signal = match.chargeTextSignal;
    for (const c of CASES) {
      const frozen = Object.freeze({ ...c.input });
      const copy = JSON.stringify(frozen);
      const first = signal(frozen);
      expect({ why: c.why, type: typeof first }).toEqual({ why: c.why, type: 'boolean' });
      expect({ why: c.why, got: first }).toEqual({ why: c.why, got: c.want });
      // Pure: the same answer twice, and the input untouched.
      expect({ why: c.why, again: signal(frozen) }).toEqual({ why: c.why, again: first });
      expect(JSON.stringify(frozen)).toBe(copy);
    }
    // No database and no clock: the module imports nothing at all, so a call cannot reach either.
    const source = readFileSync(new URL('./loyaltyChargeMatch.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/^\s*import\b/m);
    expect(source).not.toMatch(/\bawait\b|\bDate\b/);
  });
});
