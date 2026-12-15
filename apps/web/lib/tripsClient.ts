// Trips (TR1a) — what the browser side of /trips, /trips/[id] and the sheet's Trip picker share: one
// request helper and the words for a line's kind. No SQL and no money arithmetic: every figure the
// UI shows arrives summed, as text, from the server (SPEC.md Non-goals: no client-side math on money).

import type { ApiResponse } from '@b8/contracts/types';
import type { TripLineKind } from '@b8/contracts/trips';

export const KIND_LABEL: Record<TripLineKind, string> = {
  flight: 'Flight',
  hotel: 'Hotel',
  car_rental: 'Car rental',
  tickets: 'Tickets',
  other: 'Other',
};

/**
 * One JSON request to a trips endpoint; the `data` of a success, or a thrown Error carrying the
 * route's own sentence (which names a rule, never the value typed), for the form to show.
 */
export async function tripRequest<T>(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const parsed = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!parsed) throw new Error('That did not work. Try again.');
  if (!parsed.success) throw new Error(parsed.error.message);
  return parsed.data;
}

/** The outlined Add control of the app (CategoryManager, the /travel tab row), for the trips pages. */
export const TRIP_ADD_STYLE = 'flex items-center gap-1 px-3 py-2 text-sm text-slate-500 hover:text-slate-700 border border-slate-200 hover:border-slate-300 rounded-lg transition-colors';

