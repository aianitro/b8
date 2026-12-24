import type { NextRequest } from 'next/server';
import { createPlan, loadPlans } from '@/lib/placePlansStore';
import { PlanWriteRequestSchema } from '@b8/contracts/placePlans';
import { bodyOf, callerOf, failure, ok } from '../placesResponses';

/**
 * `GET /api/v1/places/plans` (PL2) — Postgres's today as 'YYYY-MM-DD' and every plan whose code is in
 * its catalog, in the contract's `comparePlans` order, each with its member ids ascending. The same for
 * both people and for a read-scope token: plans are household data, like PL1's visits. `GET /places`
 * is not changed by this (SPEC.md P12): plans have their own endpoint so PL1's strict schema stands.
 */
export async function GET(req: NextRequest) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  return ok(await loadPlans());
}

/**
 * `POST /api/v1/places/plans` — create a plan: a catalog place, or a typed place name with its parent
 * country or US state (PL2a, the optional `name`), a day or a month that is not in the past on
 * Postgres's calendar, and one or more existing members. 201 with the stored plan. The same place, date,
 * precision and name (case aside) twice is 400 with one fixed sentence; a member id that does not exist
 * is 400 (a body value, not a path) and nothing is written. The schema normalises the name, so the store
 * never sees a raw one.
 */
export async function POST(req: NextRequest) {
  const caller = await callerOf(req);
  if (caller instanceof Response) return caller;
  const body = await bodyOf(req, PlanWriteRequestSchema);
  if (!body.ok) return body.response;
  const result = await createPlan(body.value);
  return result.ok ? ok(result.value, 201) : failure(result);
}
