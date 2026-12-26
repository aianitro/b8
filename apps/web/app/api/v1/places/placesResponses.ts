// Places (PL1) — what every places endpoint answers, stated once so the handlers cannot drift.
// The pattern is the Trips routes' `tripResponses.ts`, kept as its own file because it is typed to
// the places store's refusals.
//
// TV1d: the visit and plan handlers went with the old place model. Two handlers use this file now:
// the member pin-colour PATCH beside it, and `fares/settings` (the home airports), which borrows the
// caller and body rules. The path-kind parser only the visit handler used went with it.
//
// NOT A ROUTE. Next treats only `route.ts` as an endpoint; this file adds none.
//
// WHO IS ASKING. `authorize` is the boundary's own function. Running it again in the handler means a
// handler called directly (as the integration tests do) refuses exactly what the boundary would: 401
// with no valid credential, and 403 `INSUFFICIENT_SCOPE` when a read-scope token tries a write. Every
// handler calls `callerOf` FIRST, before it reads a body, a parameter or a row, so a refused write
// changes nothing. Both people are peers (SPEC.md S6): the session decides THAT a request may
// proceed, never whose data it sees or may change.
//
// ONE 404 BODY. Every NOT_FOUND carries the same fixed sentence, byte for byte.

import type { NextRequest } from 'next/server';
import type { z } from 'zod';
import { authorize } from '@/lib/requestAuth';
import type { ActiveSession } from '@/lib/authSession';
import type { PlaceFailure, PlaceResult } from '@/lib/placesStore';
import { PlaceIdSchema } from '@b8/contracts/places';

const STATUS: Record<PlaceFailure['code'], number> = { INVALID_INPUT: 400, NOT_FOUND: 404 };
const MESSAGE: Record<PlaceFailure['code'], string> = {
  INVALID_INPUT: 'The request is not valid.',
  NOT_FOUND: 'No such record.',
};

/** A refusal as a response. A NOT_FOUND never carries a bespoke message: one body for every 404. */
export function failure(f: PlaceFailure): Response {
  const message = f.code === 'NOT_FOUND' ? MESSAGE.NOT_FOUND : f.message ?? MESSAGE[f.code];
  return Response.json({ success: false, error: { code: f.code, message } }, { status: STATUS[f.code] });
}

export const invalid = (message?: string): Response => failure({ ok: false, code: 'INVALID_INPUT', message });

export const ok = (data: unknown, status = 200): Response => Response.json({ success: true, data }, { status });

/** A store outcome as a response. */
export const answer = <T>(result: PlaceResult<T>): Response => (result.ok ? ok(result.value) : failure(result));

/** The signed-in session, or the boundary's refusal as a response. Called first by every handler. */
export async function callerOf(req: NextRequest): Promise<ActiveSession | Response> {
  const decision = await authorize(req);
  if (decision.ok) return decision.session;
  const message = decision.status === 401 ? 'This request carried no valid session.' : 'This credential may not make changes.';
  return Response.json({ success: false, error: { code: decision.code, message } }, { status: decision.status });
}

/** A path id as a positive int4, or null for anything malformed (`abc`, `0`, `-1`, `01`, `1.5`). */
export function idFrom(raw: string): number | null {
  const parsed = PlaceIdSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/** A body checked against its contract schema; the message is the schema's rule, never the value. */
export async function bodyOf<S extends z.ZodType>(
  req: NextRequest,
  schema: S
): Promise<{ ok: true; value: z.infer<S> } | { ok: false; response: Response }> {
  const raw = await req.json().catch(() => undefined);
  const parsed = schema.safeParse(raw);
  if (parsed.success) return { ok: true, value: parsed.data };
  const issue = parsed.error.issues[0];
  const where = issue?.path.length ? `${issue.path.join('.')}: ` : '';
  return { ok: false, response: invalid(`${where}${issue?.message ?? 'invalid body'}`) };
}
