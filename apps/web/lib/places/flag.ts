// Country flags for /travel: an emoji flag built from the ISO 3166-1 alpha-2 code the places catalog
// keys every country by (two regional-indicator letters), so there is no image to bundle or fetch.
// States and parks have none. PL5: a territory has its own code (PF, GL, XK) and its own flag the same way. A platform without flag glyphs (Windows) shows the two letters instead.

const REGIONAL_A = 0x1f1e6;

/** The emoji flag for a two-letter country code, or null when the code is not two letters A to Z. */
export function countryFlag(code: string): string | null {
  if (!/^[A-Z]{2}$/.test(code)) return null;
  return String.fromCodePoint(REGIONAL_A + code.charCodeAt(0) - 65, REGIONAL_A + code.charCodeAt(1) - 65);
}

/** The flag for a travel place: a country or a territory, or a typed place inside a country; null for states and parks. */
export function placeFlag(place: { kind: string; code: string }): string | null {
  return place.kind === 'country' || place.kind === 'territory' ? countryFlag(place.code) : null;
}
