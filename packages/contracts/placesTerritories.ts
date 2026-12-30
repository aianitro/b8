// Places territories (PL5, PL6) — DATA ONLY. The inhabited territories and dependencies, plus Antarctica by owner decision (no
// permanent population), a travel item may name as a place of their own kind, beside the countries, US states and national parks of placesCatalog.ts. Layering as placesCatalog.ts: no imports at
// all. This file holds no visit data: no member, item, date or note appears in it.
//
// WHY A SEPARATE FILE. placesCatalog.ts stays byte-identical (the 195 countries, 51 states and 63 parks do not move), so a diff
// proves the Countries count still means the 195 sovereign states. A territory is never added to PLACE_COUNTRIES and never
// counted as a country; places.ts gives it a kind of its own and a count of its own.
//
// SIZE AND MEMBERSHIP. 47 entries, keyed by ISO 3166-1 alpha-2. `XK` (Kosovo) is not an ISO 3166-1 code: it is the user-assigned
// code Natural Earth and CLDR use, and it passes the same two-capital-letter shape as every other code. No code is also a
// Countries-catalog code. A code MAY equal a US state code (Montserrat and Mississippi are both MS, New Caledonia and North
// Carolina are both NC), so the identity of a place is always the pair (kind, code), as for IL (Israel and Illinois).
//
// SOVEREIGN. `sovereign` is the code of the sovereign or administering country, always one of the PLACE_COUNTRIES codes, or
// null where the status is disputed and this catalog asserts none (Taiwan, Kosovo, Western Sahara) and for Antarctica (PL6;
// the treaty system is not a sovereign). Null means "no sovereign asserted", never "unknown". Nothing reads the field at runtime; it is catalog data and a test fixture, and no text in the
// application states a political position.
//
// ORDER: alphabetical by `name` under `Intl.Collator('en')`, as the other catalogs (the contract test is the authority).
//
// COORDINATES: `lat` positive north, `lon` positive east, at most 4 decimals, each a point ON or INSIDE the place (a capital or
// main settlement, moved onto the island where needed), used only to place a pin. The pair is always (lat, lon). Written from
// public capital and settlement coordinates; the map generator's --verify checks every point against the Natural Earth 1:10m
// outline (world-atlas) at G2, and any value it corrects is reported there.
// Sources: Natural Earth 1:10m and 1:50m via world-atlas for the outlines and point verification, public capital coordinates, and
// Unicode CLDR for the English names. Written 2026-12-30.
//
// The catalog is neither secret nor personal.

export interface PlaceTerritory {
  /** ISO 3166-1 alpha-2, upper case (XK is user-assigned). Never the code of a catalog country. */
  code: string;
  name: string;
  /** Code of the sovereign or administering country, one of PLACE_COUNTRIES; null where the status is disputed or absent and the catalog asserts none (TW, XK, EH, AQ). */
  sovereign: string | null;
  /** Decimal degrees, positive north, at most 4 decimals, a point ON or INSIDE the place. */
  lat: number;
  /** Decimal degrees, positive east. */
  lon: number;
}

export const PLACE_TERRITORIES: readonly PlaceTerritory[] = [
  { code: 'AX', name: 'Åland Islands', sovereign: 'FI', lat: 60.0973, lon: 19.9348 },
  { code: 'AS', name: 'American Samoa', sovereign: 'US', lat: -14.2756, lon: -170.702 },
  { code: 'AI', name: 'Anguilla', sovereign: 'GB', lat: 18.217, lon: -63.0578 },
  { code: 'AQ', name: 'Antarctica', sovereign: null, lat: -78.0, lon: 0.0 },
  { code: 'AW', name: 'Aruba', sovereign: 'NL', lat: 12.5186, lon: -70.0358 },
  { code: 'BM', name: 'Bermuda', sovereign: 'GB', lat: 32.2942, lon: -64.7839 },
  { code: 'VG', name: 'British Virgin Islands', sovereign: 'GB', lat: 18.4286, lon: -64.6185 },
  { code: 'BQ', name: 'Caribbean Netherlands', sovereign: 'NL', lat: 12.1443, lon: -68.2655 },
  { code: 'KY', name: 'Cayman Islands', sovereign: 'GB', lat: 19.2866, lon: -81.3744 },
  { code: 'CX', name: 'Christmas Island', sovereign: 'AU', lat: -10.4217, lon: 105.6791 },
  { code: 'CC', name: 'Cocos (Keeling) Islands', sovereign: 'AU', lat: -12.1862, lon: 96.8302 },
  { code: 'CK', name: 'Cook Islands', sovereign: 'NZ', lat: -21.2078, lon: -159.775 },
  { code: 'CW', name: 'Curaçao', sovereign: 'NL', lat: 12.1224, lon: -68.8824 },
  { code: 'FK', name: 'Falkland Islands', sovereign: 'GB', lat: -51.6977, lon: -57.8512 },
  { code: 'FO', name: 'Faroe Islands', sovereign: 'DK', lat: 62.0097, lon: -6.7716 },
  { code: 'GF', name: 'French Guiana', sovereign: 'FR', lat: 4.9372, lon: -52.326 },
  { code: 'PF', name: 'French Polynesia', sovereign: 'FR', lat: -17.535, lon: -149.5696 },
  { code: 'GL', name: 'Greenland', sovereign: 'DK', lat: 64.1835, lon: -51.7216 },
  { code: 'GP', name: 'Guadeloupe', sovereign: 'FR', lat: 15.9985, lon: -61.722 },
  { code: 'GU', name: 'Guam', sovereign: 'US', lat: 13.4757, lon: 144.7489 },
  { code: 'GG', name: 'Guernsey', sovereign: 'GB', lat: 49.456, lon: -2.535 },
  { code: 'HK', name: 'Hong Kong', sovereign: 'CN', lat: 22.3193, lon: 114.1694 },
  { code: 'IM', name: 'Isle of Man', sovereign: 'GB', lat: 54.15, lon: -4.48 },
  { code: 'JE', name: 'Jersey', sovereign: 'GB', lat: 49.1858, lon: -2.11 },
  { code: 'XK', name: 'Kosovo', sovereign: null, lat: 42.6629, lon: 21.1655 },
  { code: 'MO', name: 'Macao', sovereign: 'CN', lat: 22.1987, lon: 113.5439 },
  { code: 'MQ', name: 'Martinique', sovereign: 'FR', lat: 14.6161, lon: -61.0588 },
  { code: 'YT', name: 'Mayotte', sovereign: 'FR', lat: -12.7806, lon: 45.2279 },
  { code: 'MS', name: 'Montserrat', sovereign: 'GB', lat: 16.7915, lon: -62.2106 },
  { code: 'NC', name: 'New Caledonia', sovereign: 'FR', lat: -22.2758, lon: 166.458 },
  { code: 'NU', name: 'Niue', sovereign: 'NZ', lat: -19.0554, lon: -169.9187 },
  { code: 'NF', name: 'Norfolk Island', sovereign: 'AU', lat: -29.0556, lon: 167.9617 },
  { code: 'MP', name: 'Northern Mariana Islands', sovereign: 'US', lat: 15.2123, lon: 145.7545 },
  { code: 'PN', name: 'Pitcairn Islands', sovereign: 'GB', lat: -25.066, lon: -130.1005 },
  { code: 'PR', name: 'Puerto Rico', sovereign: 'US', lat: 18.4655, lon: -66.1057 },
  { code: 'RE', name: 'Réunion', sovereign: 'FR', lat: -20.8789, lon: 55.4481 },
  { code: 'SX', name: 'Sint Maarten', sovereign: 'NL', lat: 18.0237, lon: -63.0458 },
  { code: 'BL', name: 'St. Barthélemy', sovereign: 'FR', lat: 17.896, lon: -62.8506 },
  { code: 'SH', name: 'St. Helena', sovereign: 'GB', lat: -15.9244, lon: -5.7181 },
  { code: 'MF', name: 'St. Martin', sovereign: 'FR', lat: 18.0683, lon: -63.083 },
  { code: 'PM', name: 'St. Pierre & Miquelon', sovereign: 'FR', lat: 46.7783, lon: -56.1773 },
  { code: 'SJ', name: 'Svalbard & Jan Mayen', sovereign: 'NO', lat: 78.2232, lon: 15.6267 },
  { code: 'TW', name: 'Taiwan', sovereign: null, lat: 25.033, lon: 121.5654 },
  { code: 'TC', name: 'Turks & Caicos Islands', sovereign: 'GB', lat: 21.4612, lon: -71.1419 },
  { code: 'VI', name: 'U.S. Virgin Islands', sovereign: 'US', lat: 18.3419, lon: -64.9307 },
  { code: 'WF', name: 'Wallis & Futuna', sovereign: 'FR', lat: -13.2825, lon: -176.1736 },
  { code: 'EH', name: 'Western Sahara', sovereign: null, lat: 26.1581, lon: -10.5667 },
];
