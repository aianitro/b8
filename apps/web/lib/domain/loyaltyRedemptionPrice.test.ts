// P8-42e2 — the pure cleaning of a model's proposed cash price (U5). `cleanPrintedPrice` is the only
// code that turns a price a model read off a confirmation or a screenshot into the canonical spelling
// a redemption stores, and it may only pad zeros: never round, convert or guess.
//
// THE FIGURES ARE FABRICATED AND BUILT FROM PARTS. A valid price here has at most two integer digits
// and is a repeated digit; anything that must be refused for its size, its precision or its grouping
// is assembled from pieces in the test (a repeated digit, a separator, a decimal part), never written
// as a literal, so no figure in this file can be read as a real amount.

import { describe, expect, it } from 'vitest';
import * as mod from './loyaltyRedemptionPrice';

const clean = (raw: unknown): string | null => {
  const fn = (mod as Record<string, unknown>).cleanPrintedPrice;
  expect(typeof fn, 'cleanPrintedPrice is exported').toBe('function');
  return (fn as (r: unknown) => string | null)(raw);
};
const usd = (cashPrice: unknown, cashPriceCurrency: unknown = 'USD') => ({ cashPrice, cashPriceCurrency });
/** The digits of a string, in order: what the output must keep of the input, plus padding zeros. */
const digits = (s: string) => s.replace(/[^0-9]/g, '');

describe('cleanPrintedPrice (P8-42e2 D4, D11)', () => {
  it('T42e2-U5: pads to two decimals and otherwise keeps the digits; refuses every spelling it would have to round, convert or guess', () => {
    const nine = '9'.repeat(6);
    const accepted: [unknown, string][] = [
      [usd('77'), '77.00'],
      [usd('7'), '7.00'],
      [usd('77.7'), '77.70'],
      [usd('77.77'), '77.77'],
      [usd('0.5'), '0.50'],
      [usd('0.55'), '0.55'],
      [usd([nine, '99'].join('.')), [nine, '99'].join('.')],
      [usd(nine), `${nine}.00`],
      [usd('  44.4  '), '44.40'],
      [usd('44', ' usd '), '44.00'],
      [usd('44', 'Usd'), '44.00'],
      [usd('44', '\tUSD\n'), '44.00'],
    ];
    for (const [raw, want] of accepted) {
      const input = JSON.stringify(raw);
      const got = clean(raw);
      expect(got, input).toBe(want);
      // No arithmetic: the output's digits are the input's digits followed by padding zeros only.
      const before = digits(String((raw as { cashPrice: string }).cashPrice));
      expect(digits(got ?? ''), input).toMatch(new RegExp(`^${before}0*$`));
      // The input object is never changed.
      expect(JSON.stringify(raw), input).toBe(input);
    }

    const threeDecimals = ['55', '555'].join('.');
    const refused: [string, unknown][] = [
      ['zero', usd('0')],
      ['zero, one decimal', usd('0.0')],
      ['zero, two decimals', usd('0.00')],
      ['a thousands separator', usd(['5', '555'].join(','))],
      ['a separator with decimals', usd([['5', '555'].join(','), '55'].join('.'))],
      ['a symbol', usd(['$', '55'].join(''))],
      ['a trailing symbol', usd('55 USD')],
      ['a sign', usd('-55')],
      ['a plus sign', usd('+55')],
      ['an exponent', usd('5e1')],
      ['three decimals', usd(threeDecimals)],
      ['four decimals', usd(['5', '5555'].join('.'))],
      ['seven integer digits', usd('9'.repeat(7))],
      ['seven integer digits with decimals', usd(['9'.repeat(7), '99'].join('.'))],
      ['a leading zero', usd('055')],
      ['a bare point', usd('55.')],
      ['a leading point', usd('.55')],
      ['an empty string', usd('')],
      ['spaces only', usd('   ')],
      ['a space inside', usd('5 5')],
      ['a JSON number', usd(55)],
      ['a boolean', usd(true)],
      ['a null price', usd(null)],
      ['a missing price', { cashPriceCurrency: 'USD' }],
      ['another currency', usd('55', 'EUR')],
      ['a currency symbol for currency', usd('55', '$')],
      ['a longer currency word', usd('55', 'US dollars')],
      ['a null currency', usd('55', null)],
      ['a missing currency', { cashPrice: '55' }],
      ['a numeric currency', usd('55', 840)],
      ['null', null],
      ['undefined', undefined],
      ['an array', ['55', 'USD']],
      ['a string', '55'],
      ['a number', 55],
    ];
    for (const [what, raw] of refused) expect(clean(raw), what).toBeNull();

    // Never rounded: a three-decimal price does not come back as either neighbouring two-decimal value.
    for (const near of ['55.55', '55.56']) expect(clean(usd(threeDecimals))).not.toBe(near);
  });
});
