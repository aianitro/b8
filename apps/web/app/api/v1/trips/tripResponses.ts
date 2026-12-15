// Trips (TR1a) — what every trip endpoint answers, stated once so the thirteen handlers cannot drift.
// The pattern is `../loyalty/loyaltyResponses.ts`, kept as its own file because the loyalty one is
// typed to the loyalty error codes and a trip refusal has only three.
//
// NOT A ROUTE. Next treats only `route.ts` as an endpoint; this file adds none.
//
// WHO IS ASKING. `authorize` is the boundary's own function. Running it again in the handler means a
// handler called directly (as the integration fixtures do) refuses exactly what the boundary would:
// 401 with no valid credential, and 403 `INSUFFICIENT_SCOPE` when a read-scope token tries a write.
// Every handler calls `callerOf` FIRST, before it reads a body, a parameter or a row, so a refused
// write changes nothing. Both people are peers: the session decides THAT a request may proceed and
// whose gift masking applies (`session.userId` is the viewer), never whose trips it sees.
//
// ONE 404 BODY. A gift-masked row and a row that does not exist answer with the same status, code and
// sentence, byte for byte (SPEC.md S10), so a probe cannot tell a hidden gift from nothing.

import type { NextRequest } from 'next/server';
import type { z } from 'zod';
import { authorize } from '@/lib/requestAuth';
import type { ActiveSession } from '@/lib/authSession';
import type { TripFailure, TripResult } from '@/lib/tripsStore';
import { TripIdSchema } from '@b8/contracts/trips';

const STATUS: Record<TripFailure['code'], number> = { INVALID_INPUT: 400, NOT_FOUND: 404 };
const MESSAGE: Record<TripFailure['code'], string> = {
  INVALID_INPUT: 'The request is not valid.',
  NOT_FOUND: 'No such record.',
};

/** A refusal as a response. A NOT_FOUND never carries a bespoke message: one body for every 404. */
export function failure(f: TripFailure): Response {
  const message = f.code === 'NOT_FOUND' ? MESSAGE.NOT_FOUND : f.message ?? MESSAGE[f.code];
  return Response.json({ success: false, error: { code: f.code, message } }, { status: STATUS[f.code] });
}

export const invalid = (message?: string): Response => failure({ ok: false, code: 'INVALID_INPUT', message });

export const ok = (data: unknown, status = 200): Response => Response.json({ success: true, data }, { status });

/** A store outcome as a response. */
export const answer = <T>(result: TripResult<T>, status = 200): Response =>
  result.ok ? ok(result.value, status) : failure(result);

/** The signed-in session, or the boundary's refusal as a response. Called first by every handler. */
export async function callerOf(req: NextRequest): Promise<ActiveSession | Response> {
  const decision = await authorize(req);
  if (decision.ok) return decision.session;
  const message = decision.status === 401 ? 'This request carried no valid session.' : 'This credential may not make changes.';
  return Response.json({ success: false, error: { code: decision.code, message } }, { status: decision.status });
}

/** A path id as a positive int4, or null for anything malformed (`abc`, `0`, `-1`, `01`, `1.5`). */
export function idFrom(raw: string): number | null {
  const parsed = TripIdSchema.safeParse(raw);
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
