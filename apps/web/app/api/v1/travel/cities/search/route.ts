import type { NextRequest } from 'next/server';
import { searchCities } from '@/lib/places/cityList';
import { CitySearchQuerySchema } from '@b8/contracts/travelCities';
import { callerOf, invalid, ok } from '../../../trips/tripResponses';

/**
 * `GET /api/v1/travel/cities/search?q=` (PL4, plan/tasks/PL4-travel-cities/SPEC.md R5) — the bundled cities whose name
 * starts with or contains `q`, for the City mode of the travel item form: `{ cities: [{ key, name, parentKind, code,
 * label }] }`, at most eight, prefix matches first, then by population, then by key. `q` is trimmed and must be 2 to 60
 * characters (else 400 `INVALID_INPUT`); no match is 200 with an empty list.
 *
 * THE BUNDLED LIST ONLY. It never calls the geocoder (that happens only when an item is saved), and the reply carries no
 * coordinates and no population. The caller is resolved first by the trips routes' own `callerOf`: 401 with no valid
 * credential; a read-scope token may call it, as every GET.
 *
 * READS NO DATABASE ROW AT ALL (the list is a generated module), so it carries no gift and no figure: classified
 * `no-transaction-data` in the gift-surface registry.
 */
export async function GET(req: NextRequest) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const q = CitySearchQuerySchema.safeParse(req.nextUrl.searchParams.get('q') ?? '');
  if (!q.success) return invalid('q: must be 2 to 60 characters.');
  return ok({ cities: searchCities(q.data) });
}
