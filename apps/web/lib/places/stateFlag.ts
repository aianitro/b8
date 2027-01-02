// Travel (owner 2027-01-01, supersedes TR1al's state outline): a US state's own flag as a small icon on the /travel list
// rows, beside the country flags and park trees. Unicode has no state flags, so they are bundled images under
// `public/flags/us/` (flagcdn's public-domain artwork at 24 px tall, shown at 12; DC drawn by hand as SVG since flagcdn
// has none). Served behind the session like the page itself.

const CODES = new Set([
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
]);

/** The flag image URL for a USPS state code, or `null` for a code with no bundled flag. */
export function stateFlagSrc(code: string): string | null {
  if (code === 'DC') return '/flags/us/dc.svg';
  return CODES.has(code) ? `/flags/us/${code.toLowerCase()}.png` : null;
}
