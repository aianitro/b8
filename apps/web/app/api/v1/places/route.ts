import type { NextRequest } from 'next/server';
import { loadPlaces } from '@/lib/placesStore';
import { callerOf, ok } from './placesResponses';

/**
 * `GET /api/v1/places` (PL1) — every household member in id order with their pin colour and their
 * three counts, and every visit whose code is in its catalog, in the order of SPEC.md S11. The same
 * for both people and for a read-scope token: visits are household data (S6). No user id, token or
 * session text is in the body.
 */
export async function GET(req: NextRequest) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  return ok(await loadPlaces());
}
