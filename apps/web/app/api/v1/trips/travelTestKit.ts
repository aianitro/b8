// TV1a — what the suites that may run on a database holding someone else's fixture share (the travel map and page
// suites in `../travel/`; until TV1d also the conversion suite, removed with the old place model): a signed-in owner, a
// full and a read token, and a second user to be a gift's giver, all made WITHOUT `resetAuth`.
//
// WHY NOT `resetAuth`. It is `TRUNCATE users … CASCADE`, and `household_members.user_id` references `users`, so the
// cascade truncates household_members and with it every member-keyed row (trip_members among them). On a database
// carrying a fixture (TV1a's conversion database was the first) that would erase what the other suites assert on. So: the owner is
// bootstrapped through the real passkey path only when no user exists yet (the first suite to run), tokens are minted
// for whoever the owner is, and the second user is a plain users row (it never signs in; it only gives a gift).
//
// LEAVE THE AUTH TABLES AS FOUND. `releaseConversionAuth` revokes the tokens it minted and, when this kit bootstrapped
// the owner or created the giver, removes exactly those rows again (their sessions and credential first). Without that,
// the full tier-2 run (acceptance #14) would hand the next suite a database with a bootstrap credential it did not
// make, and a suite that seeds its own bootstrap credential (mortgageRates.test.ts) fails on the one-bootstrap index.
//
// NOT A ROUTE and not a test: Next treats only `route.ts` as an endpoint, and vitest collects only `*.test.ts`.

import db from '@/lib/db';
import { createPersonalToken } from '@/lib/authSession';
import { bootstrapOwner } from '../auth/secondUserTestKit';

export interface ConversionAuth {
  ownerId: number;
  giverId: number;
  full: { bearer: string };
  read: { bearer: string };
  hashes: string[];
  /** The users rows this kit created and must remove again (none when they already existed). */
  createdUsers: number[];
}

/** An owner (bootstrapped when there is none), a full and a read token for them, and a second users row. */
export async function conversionAuth(label: string): Promise<ConversionAuth> {
  const users = Number((await db.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM users')).rows[0].n);
  const createdUsers: number[] = [];
  if (users === 0) createdUsers.push((await bootstrapOwner()).userId);
  const ownerId = (await db.query<{ id: number }>('SELECT id FROM users WHERE is_owner')).rows[0].id;
  const giverName = `${label} giver`;
  const existing = (await db.query<{ id: number }>('SELECT id FROM users WHERE display_name = $1', [giverName])).rows[0];
  let giverId = existing?.id;
  if (giverId === undefined) {
    giverId = (await db.query<{ id: number }>('INSERT INTO users (display_name) VALUES ($1) RETURNING id', [giverName])).rows[0].id;
    createdUsers.push(giverId);
  }
  const full = await createPersonalToken({ label: `${label} full`, scope: 'full', userId: ownerId });
  const read = await createPersonalToken({ label: `${label} read`, scope: 'read', userId: ownerId });
  return { ownerId, giverId, full: { bearer: full.token }, read: { bearer: read.token }, hashes: [full.tokenHash, read.tokenHash], createdUsers };
}

/**
 * Revokes the tokens `conversionAuth` minted, then removes the users it created with their sessions and credentials.
 * The caller has already deleted anything of its own that names those users (a gift, say).
 */
export async function releaseConversionAuth(a: ConversionAuth | undefined): Promise<void> {
  if (!a) return;
  await db.query('DELETE FROM auth_sessions WHERE token_hash = ANY($1)', [a.hashes]);
  if (a.createdUsers.length === 0) return;
  await db.query(
    'DELETE FROM auth_sessions WHERE credential_id IN (SELECT credential_id FROM webauthn_credentials WHERE user_id = ANY($1))', [a.createdUsers]);
  await db.query('DELETE FROM webauthn_credentials WHERE user_id = ANY($1)', [a.createdUsers]);
  await db.query('DELETE FROM users WHERE id = ANY($1)', [a.createdUsers]);
}
