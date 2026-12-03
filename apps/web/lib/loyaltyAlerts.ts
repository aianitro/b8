// Expiry alerts (P8-42g) — THE DAILY PUSH STEP. Once a day, after the stay-charge pass and before the
// morning mail (`scheduler.ts`), it announces findings that crossed a lead threshold to every active
// b8 user who has not yet been told, with the existing content-free ping, and records that it did.
//
// ─── WHO IS PINGED ────────────────────────────────────────────────────────────────────────────
//
// EVERY ACTIVE USER, ABOUT EVERY FINDING (owner decision 4, SPEC.md D6). Whose membership it is plays
// no part: a finding about the second user's membership, or about a household member who is no user
// at all, reaches the owner and the second user alike. A revoked user is never a recipient, and
// nobody stands in for them. The household tables are therefore not read here at all.
//
// ─── ONE PING PER RECIPIENT PER RUN, AND ONLY WHAT IS NEW TO THEM ─────────────────────────────
//
// `pendingThresholds` (domain/loyaltyAlerts.ts) gives each recipient the crossed thresholds with no
// notice for them. A recipient with any gets ONE ping, however many findings or thresholds. Their
// notices are recorded only when the ping reached at least one device (`sendWebPush`'s answer above
// zero): a user with no subscription, no keys on the machine or a refused send has nothing recorded
// and is retried on a later run, alone, without pinging the other user again. The send happens before
// the record, so a crash between the two can repeat one ping the next day (stated limitation Q11).
//
// ─── NO CONTENT ───────────────────────────────────────────────────────────────────────────────
//
// The ping is the existing empty-body push whose text is the service worker's fixed sentence. This
// file passes `sendWebPush` an urgency and a user id and nothing else, so no program, kind, day count,
// name or number can reach a device. Its log lines are fixed messages with two counts.
//
// ─── ONE RUN AT A TIME ────────────────────────────────────────────────────────────────────────
//
// An advisory lock on a dedicated client, under a name no other loyalty lock uses, so the boot run and
// the timer cannot both ping. Not obtained: return at once, send nothing, write nothing. Released on
// every path. The step RESOLVES WHATEVER HAPPENS, so nothing here can cost the mail below it.

import type { PoolClient } from 'pg';
import db from './db';
import { createLogger } from './logger';
import { sendWebPush } from './webPush';
import { pendingThresholds } from './domain/loyaltyAlerts';
import { activeRecipients, deriveLoyaltyFindings, purgeNotices, recordNotices, recordedNotices } from './loyaltyAlertStore';

const log = createLogger('loyalty-alerts');

/** The advisory lock's key: Postgres's hash of a name no other feature uses. */
const LOCK_SQL = `hashtext('b8:loyalty-alerts:notify')`;

async function takeLock(): Promise<PoolClient | null> {
  const client = await db.connect();
  try {
    const r = await client.query<{ locked: boolean }>(`SELECT pg_try_advisory_lock(${LOCK_SQL}) AS locked`);
    if (r.rows[0].locked) return client;
    client.release();
    return null;
  } catch (err) {
    client.release(true);
    throw err;
  }
}

async function releaseLock(client: PoolClient): Promise<void> {
  try {
    await client.query(`SELECT pg_advisory_unlock(${LOCK_SQL})`);
    client.release();
  } catch {
    // Destroyed rather than returned to the pool still holding the lock; closing its session frees it.
    client.release(true);
  }
}

/** One run under the lock: ping, record, purge. Resolves to how many users were pinged and rows recorded. */
async function announce(): Promise<{ pinged: number; recorded: number }> {
  const findings = await deriveLoyaltyFindings();
  const [recipients, notices] = await Promise.all([activeRecipients(), recordedNotices()]);
  let pinged = 0;
  let recorded = 0;
  for (const [userId, pending] of pendingThresholds(findings, notices, recipients)) {
    const delivered = await sendWebPush('normal', userId);
    if (delivered > 0) {
      pinged++;
      recorded += await recordNotices(userId, pending);
    }
  }
  await purgeNotices(findings);
  return { pinged, recorded };
}

/**
 * The scheduler's hook. No parameter; resolves with undefined on every path and never rejects. A
 * failure is one fixed line with no error text: a driver's message can quote a value from the
 * statement that failed.
 */
export async function runLoyaltyAlertsDaily(): Promise<void> {
  let client: PoolClient | null;
  try {
    client = await takeLock();
  } catch {
    log.error('loyalty alerts pass failed');
    return;
  }
  if (client === null) {
    log.info('loyalty alerts pass skipped, another run holds the lock');
    return;
  }
  try {
    const { pinged, recorded } = await announce();
    log.info('loyalty alerts pass done', { pinged, recorded });
  } catch {
    log.error('loyalty alerts pass failed');
  } finally {
    await releaseLock(client);
  }
}
