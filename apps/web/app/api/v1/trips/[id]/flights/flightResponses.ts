// Travel (TR1at, plan/tasks/TR1at-trip-flights/SPEC.md "Routes") — what the four flights route files share: the body check
// that answers the contract's FIXED sentence exactly, and nothing else.
//
// WHY NOT `bodyOf`. The trips' `bodyOf` prefixes the schema's message with the field's path ("origin: …"). The flights
// contract states its refusals as whole sentences the page shows as they are ("An airport is three letters."), so the
// flights routes answer the first issue's message alone. Every message there is a constant of `tripFlights.ts` and echoes
// no input; a body that is not JSON at all fails the schema like any other wrong body.
//
// NOT A ROUTE. Next treats only `route.ts` as an endpoint; this file adds none.

import type { NextRequest } from 'next/server';
import type { z } from 'zod';
import { invalid } from '../../tripResponses';

/** A body checked against its contract schema; a refusal carries the schema's fixed sentence and nothing of the value. */
export async function flightBodyOf<S extends z.ZodType>(
  req: NextRequest,
  schema: S,
): Promise<{ ok: true; value: z.infer<S> } | { ok: false; response: Response }> {
  const raw = await req.json().catch(() => undefined);
  const parsed = schema.safeParse(raw);
  if (parsed.success) return { ok: true, value: parsed.data };
  // Only the contract's own (custom) issues carry a fixed sentence. zod's built-in ones, such as an unrecognized key on
  // a strict object, name what the caller sent, so they answer the trips' generic sentence instead (TR1at G3 N1).
  const first = parsed.error.issues[0];
  return { ok: false, response: invalid(first?.code === 'custom' ? first.message : undefined) };
}
