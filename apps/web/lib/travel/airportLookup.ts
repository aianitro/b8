// Travel (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md AP4, DQ12, DQ13) — an airport's name, city, country and point from
// its three-letter code, for the Flights list's labels and the Route's stops. The table is the generated `airportData.ts`
// (OurAirports, large and medium airports with an IATA code; provenance in AIRPORT_SOURCES.md), and THIS FILE IS ITS ONLY
// IMPORTER, so there is one place that decides what "an airport we know" means.
//
// SERVER ONLY, like `routeMap.ts` and `stateShape.ts`: no client component may import this or the table (acceptance #13
// and #14 grep for it). The page looks up the item's own airports and hands the Flights list and the Route
// prepared labels and points, so the few hundred kilobytes of the table never reach a client bundle, and the HTML carries
// the airports of this item only.
//
// EXACT, NOT FORGIVING. A code is looked up as it is given: `atl`, `AT` and `ATLX` find nothing. The contract's airport rule
// (trim, upper-case, three letters) already ran on every stored code, so normalising here would only hide a defect. A code
// the table does not hold (a small field, a closed airport, the fabricated `ZQX`) answers `null`: the flight is still listed
// with its code, and it simply contributes no stop. Never a point at (0, 0) for an unknown code; a real 0 is kept.

import { AIRPORT_ROWS } from './airportData';

export interface Airport {
  /** The IATA code, three upper-case letters. */
  code: string;
  name: string;
  /** OurAirports' `municipality`, or null when it gives none (the label then falls back to the name, DQ13). */
  city: string | null;
  /** ISO 3166-1 alpha-2 of the airport's country (`US`, `PR`, `CA`, …): the Route's frame rule reads it (F1). */
  country: string;
  lat: number;
  lon: number;
}

let byCode: Map<string, Airport> | null = null;

/** The table as a map, built once per server process on first use. */
function table(): Map<string, Airport> {
  if (byCode !== null) return byCode;
  const m = new Map<string, Airport>();
  for (const [code, name, city, country, lat, lon] of AIRPORT_ROWS) m.set(code, { code, name, city, country, lat, lon });
  byCode = m;
  return m;
}

/** The airport with exactly this code, or null when the table holds none (no trimming, no case folding). */
export function airportByCode(code: string): Airport | null {
  return table().get(code) ?? null;
}

/** How many airports the table holds (the count AIRPORT_SOURCES.md records). */
export function airportCount(): number {
  return table().size;
}
