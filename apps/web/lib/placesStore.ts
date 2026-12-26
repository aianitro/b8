// Places (PL1) — the store for `household_members`' pin colour: the one write the member chips make
// (PATCH /api/v1/places/members/[id]). No other table is read or written.
//
// TV1d: the reads and writes of the old visited-places table (the list, the counts, the visit upsert and
// delete, and the year check they needed) went with the old place model; the Travel page derives
// visited places from travel items (`lib/travel/travelMap.ts`). The colour rule and its lock are
// unchanged, and the refusal types stay because `placesResponses.ts` is typed to them.

import db from './db';
import type { PinColor, PlaceMemberPatchResponse } from '@b8/contracts/places';

/** Anything that runs a query: the pool, or one client inside a transaction. */
type Queryable = { query: typeof db.query };

/** A refusal a route turns into a response. The messages are fixed sentences that echo nothing. */
export type PlaceFailure = { ok: false; code: 'INVALID_INPUT' | 'NOT_FOUND'; message?: string };
export type PlaceResult<T> = { ok: true; value: T } | PlaceFailure;

const notFound = (): PlaceFailure => ({ ok: false, code: 'NOT_FOUND' });
const invalid = (message: string): PlaceFailure => ({ ok: false, code: 'INVALID_INPUT', message });

/** The same lock the insert trigger takes, so a colour change and a new member never pick one key at once. */
const COLOUR_LOCK = `SELECT pg_advisory_xact_lock(hashtext('household_members.pin_color'))`;

async function inTransaction<T>(begin: string, work: (q: Queryable) => Promise<T>): Promise<T> {
  const client = await db.connect();
  try {
    await client.query(begin);
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// ─── Writes ────────────────────────────────────────────────────────────────────────────────────

/**
 * Change a member's pin colour. A key another member holds is refused, so two people never share a
 * colour through the page; setting the key the member already has is a quiet success. The check and
 * the update run under the colour lock, so two concurrent changes cannot both take one key.
 */
export async function setPinColor(id: number, pinColor: PinColor): Promise<PlaceResult<PlaceMemberPatchResponse>> {
  return inTransaction('BEGIN', async (q) => {
    await q.query(COLOUR_LOCK);
    const member = await q.query<{ id: number }>('SELECT id FROM household_members WHERE id = $1', [id]);
    if (!member.rows[0]) return notFound();
    const held = await q.query('SELECT 1 FROM household_members WHERE pin_color = $2 AND id <> $1 LIMIT 1', [id, pinColor]);
    if (held.rows[0]) return invalid('That colour belongs to another member.');
    await q.query('UPDATE household_members SET pin_color = $2 WHERE id = $1 AND pin_color IS DISTINCT FROM $2', [id, pinColor]);
    return { ok: true as const, value: { id, pinColor } };
  });
}
