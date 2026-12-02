// Redemptions (P8-42e2) — the one place a model's proposed cash price is turned into the canonical
// spelling a redemption stores (SPEC.md D4, D11, D12). Pure: no database, no clock, no I/O.
//
// A PROPOSAL IS CLEANED BY PADDING, NEVER BY ROUNDING. A model reads a price off a confirmation or a
// screenshot and writes it as it saw it. The only adjustment made here is an exact change of
// spelling: a missing decimal part, or a missing second decimal, is padded with zeros. Anything that
// would need more than that (a thousands separator, a currency symbol, a sign, an exponent, a third
// decimal that would have to be rounded away, seven or more integer digits, a leading zero) is not
// guessed at: the answer is null, which is silence ("no price read"), not an error.
//
// ONLY US DOLLARS. A price is kept only when its currency is exactly `usd`, ignoring case and
// surrounding space. Another currency, or none at all, is dropped: nothing here converts, because a
// converted figure is a guess about a rate the person never saw.
//
// NO ARITHMETIC. The value is never parsed into a JS number, so no float can lose a trailing zero or
// move a digit; the decision is made on the text alone, and the result is checked against the
// contract's own canonical rule (`isLoyaltyCashPrice`) before it is returned.

import { isLoyaltyCashPrice } from '@b8/contracts/loyalty';

/** One to six integer digits with no leading zero (or a lone zero), then nothing, one or two decimals. */
const PADDABLE = /^(0|[1-9][0-9]{0,5})(?:\.([0-9]{1,2}))?$/;

/**
 * The canonical cash price a raw model answer proposes, or null. `raw` is the model's answer object
 * exactly as it came back; only its `cashPrice` and `cashPriceCurrency` keys are read, and the object
 * is never changed.
 */
export function cleanPrintedPrice(raw: unknown): string | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const answer = raw as Record<string, unknown>;
  const price = answer.cashPrice;
  const currency = answer.cashPriceCurrency;
  if (typeof price !== 'string' || typeof currency !== 'string') return null;
  if (currency.trim().toLowerCase() !== 'usd') return null;
  const match = PADDABLE.exec(price.trim());
  if (match === null) return null;
  const decimals = (match[2] ?? '').padEnd(2, '0');
  const canonical = `${match[1]}.${decimals}`;
  // Zero in every spelling ends here: the contract's rule refuses `0.00`, and a price is strictly
  // positive (a free cash rate is not a cash price).
  return isLoyaltyCashPrice(canonical) ? canonical : null;
}
