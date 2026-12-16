// Places (PL1) — the one request helper the /places controls share. Relative paths only: the page
// talks to its own origin and to nothing else (SPEC.md D2). Nothing here counts or orders anything;
// after a write the control calls `router.refresh()` and the counts and pins come back from the server.

import type { ApiResponse } from '@b8/contracts/types';

/**
 * One JSON request to a places endpoint; the `data` of a success, or a thrown Error carrying the
 * route's own sentence (a rule, never the value typed), for the control to show.
 */
export async function placesRequest<T>(method: 'PUT' | 'DELETE' | 'PATCH', path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const parsed = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!parsed) throw new Error('That did not save. Try again.');
  if (!parsed.success) throw new Error(parsed.error.message);
  return parsed.data;
}

/** The path of one visit. Codes are letters only, so nothing needs escaping. */
export const visitPath = (memberId: number, kind: string, code: string) => `/api/v1/places/visits/${memberId}/${kind}/${code}`;
