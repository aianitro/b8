// Point transfers (P8-42f) — the transfer read: every stored message of a card-currency, airline or
// hotel program is read once more by Claude, in a FOURTH, SEPARATE read that asks only whether the
// mail is a points transfer departure, a transfer credit or neither, and for a transfer the fields
// one side needs. The clean pass and the rules (`lib/domain/loyaltyTransfer.ts`), 42e1's attribution
// order and the store's pairing (`lib/loyaltyTransferStore.ts`) decide whether it becomes a side, takes
// the place of a side a person typed, or is settled with nothing stored. This file lists, asks those
// rules, and records. It reads the raw bytes column one message at a time, only to prepare the text
// the reader is given, exactly as the flight read does.
//
// ─── WHY A SEPARATE PASS (SPEC.md D1, D2) ─────────────────────────────────────────────────────
//
// The balance, hotel and flight reads are not touched: not their schemas, prompts, tables, locks or
// runs. This pass has its own ledger (`loyalty_inbox_transfer_reads`, keyed by the message's dedupe
// key), its own run lock and its own daily step, which the daily job runs after the flight step and
// before the stay-charge pass. A message the other reads already read is still read here: a transfer
// confirmation is often from an airline or hotel program whose other mail the other reads handle.
// There is no keyword gate (the owner's decision), so the cost is one more call per stored message.
//
// ─── WHAT A RUN DOES, IN ORDER ────────────────────────────────────────────────────────────────
//
//   1. Availability. No API key: `disabled`; nothing read or counted. The pairing still runs.
//   2. The run lock, on ONE dedicated client, distinct from every other loyalty lock. Not taken:
//      `already_running`, nothing written. Released on every path.
//   3. Candidates: stored messages with bytes, of a program of kind card currency, airline or hotel,
//      with no transfer-read row or one in `retry`, oldest received first, at most
//      `LOYALTY_READ_MAX_PER_RUN`. The first run therefore works through the stored backlog a daily
//      batch at a time; mail whose bytes were purged before it is never read.
//   4. Per message, isolated: the attempt is written and committed BEFORE the model is called; a
//      result is cleaned and decided in one transaction under the writers' shared lock.
//   5. Failures: `refused` and `empty_message` are terminal at once, the others retry until the third
//      attempt; a rate limit stops the run; three consecutive timeouts or API errors stop it; a run
//      past its time budget starts no new message.
//   6. The remaining count, then the pairing (SPEC.md D6), which runs at the end of every run.
//
// ─── THE ORDER OF ONE DECISION ────────────────────────────────────────────────────────────────
//
// Not a transfer (`none`), then unusable (`no_transfer`), then a dedupe key that already evidences a
// side in EITHER direction (`duplicate`; the database's unique keys are per direction, SPEC.md A3),
// then attribution (a suffix on the not-mine list is `not_mine_known`), then the printed-reference or
// same-member-date-and-amount identity (`duplicate`, dismissed transfers included, so a re-forward
// never resurrects one), then supersession of the ONE qualifying typed side (`superseded`), and only
// then a new side (`recorded` on a membership, or `unplaced` with the hold's reason).
//
// ─── NOTHING IS WRITTEN BUT TRANSFERS AND THIS READ'S ROWS ────────────────────────────────────
//
// No balance observation is written for either membership: a transfer is the event only, and a later
// statement read shows the new balances (SPEC.md D11). The retention purge deletes transfer-read rows
// only; a transfer is never purged, and its evidence key is plain text that no purge can reach.
//
// ─── LOGS CARRY COUNTS AND CODES ONLY ─────────────────────────────────────────────────────────
//
// Never a program, a suffix, an amount, a date, a reference, the counterpart's text, a name, mail
// text, an error text, model output or a key.

import type { PoolClient } from 'pg';
import db from './db';
import { createLogger } from './logger';
import type { Queryable } from './loyaltyStore';
import { textForReader } from './domain/loyaltyInbox';
import { matchSuffix, programCheck, type SuffixCandidate } from './domain/loyaltyRead';
import { placeBooking } from './domain/loyaltyBooking';
import { cleanTransfer, foldProgramName, typedSideSuperseded, type CleanSide, type CleanTransfer } from './domain/loyaltyTransfer';
import { createTransferReader, readerAvailable, readTimeoutSeconds, type MailReader, type MailReaderResult } from './loyaltyReader';
import { inTransferTransaction, pairInside, TRANSFER_PROGRAM_KINDS } from './loyaltyTransferStore';
import {
  LOYALTY_READ_MAX_ATTEMPTS,
  LOYALTY_READ_MAX_CHARS,
  LOYALTY_READ_MAX_PER_RUN,
  LOYALTY_READ_RETENTION_DAYS,
  LOYALTY_READ_RUN_BUDGET_SECONDS,
  LOYALTY_READ_STOP_AFTER,
  type LoyaltyBookingHoldReason,
  type LoyaltyInboxOrigin,
  type LoyaltyReadErrorCode,
  type LoyaltyReadProgramCheck,
  type LoyaltyReadRunErrorCode,
  type LoyaltyTransferKind,
} from '@b8/contracts/loyalty';

const log = createLogger('loyalty-transfers');

/**
 * The run lock's key: Postgres's hash of a name no other feature uses, so this pass never waits on
 * the poll or the other reads, nor they on it. Distinct from the writers' shared transaction lock,
 * which each message's decision takes for its own transaction.
 */
const LOCK_SQL = `hashtext('b8:loyalty-transfers:read')`;

/** How much longer than the reader's own timeout the pass waits before it gives up on a call. */
const BOUND_SLACK_SECONDS = 5;

type Env = Readonly<Record<string, string | undefined>>;

/** What one run did. Counts are messages; `errorCode` is the run's first failure, or null. */
export interface TransferRun {
  outcome: 'ok' | 'disabled' | 'already_running' | 'error';
  read: number;
  recorded: number;
  unplaced: number;
  superseded: number;
  duplicate: number;
  none: number;
  noTransfer: number;
  discarded: number;
  failed: number;
  remaining: number;
  errorCode: LoyaltyReadRunErrorCode | null;
}

type Counts = Omit<TransferRun, 'outcome' | 'errorCode'>;

const zeroCounts = (): Counts => ({
  read: 0, recorded: 0, unplaced: 0, superseded: 0, duplicate: 0, none: 0, noTransfer: 0, discarded: 0, failed: 0, remaining: 0,
});

// ─── The run lock ──────────────────────────────────────────────────────────────────────────────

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

// ─── One message ───────────────────────────────────────────────────────────────────────────────

interface Candidate {
  messageId: number;
  key: string;
  programId: number;
  receivedOn: string;
  /** Attempts already made: 0 for a message with no transfer-read row. */
  attempts: number;
  origin: LoyaltyInboxOrigin;
  /** The household member the poll attributed the message to (`matched` only), else null. */
  memberId: number | null;
}

const TERMINAL: readonly LoyaltyReadErrorCode[] = ['refused', 'empty_message'];
const TRANSPORT: readonly LoyaltyReadErrorCode[] = ['timeout', 'api_error'];

/**
 * Counts the attempt, committed, before anything else happens to the message: the row is written as
 * the outcome a crash right now would leave. Null when the row is no longer `retry` (settled elsewhere).
 */
async function countAttempt(c: Candidate): Promise<number | null> {
  const attempts = c.attempts + 1;
  const state = attempts >= LOYALTY_READ_MAX_ATTEMPTS ? 'failed' : 'retry';
  const r = await db.query(
    `INSERT INTO loyalty_inbox_transfer_reads (dedupe_key, program_id, received_on, state, attempts, last_error_code)
     VALUES ($1, $2, $3::date, $4, $5, 'api_error')
     ON CONFLICT (dedupe_key) DO UPDATE SET state = EXCLUDED.state, attempts = EXCLUDED.attempts, last_error_code = 'api_error'
       WHERE loyalty_inbox_transfer_reads.state = 'retry' AND loyalty_inbox_transfer_reads.attempts = $5 - 1
     RETURNING id`,
    [c.key, c.programId, c.receivedOn, state, attempts]
  );
  return r.rows.length === 1 ? attempts : null;
}

async function recordFailure(key: string, attempts: number, code: LoyaltyReadErrorCode): Promise<void> {
  const state = TERMINAL.includes(code) || attempts >= LOYALTY_READ_MAX_ATTEMPTS ? 'failed' : 'retry';
  await db.query(
    `UPDATE loyalty_inbox_transfer_reads SET state = $2, last_error_code = $3 WHERE dedupe_key = $1 AND state IN ('retry', 'failed')`,
    [key, state, code]
  );
}

async function bytesOf(messageId: number): Promise<Buffer | null> {
  const r = await db.query<{ raw: Buffer | null }>('SELECT raw_mail AS raw FROM loyalty_inbox_messages WHERE id = $1', [messageId]);
  return r.rows[0]?.raw ?? null;
}

/** Calls the reader under its own timeout plus five seconds; a throw is `api_error`, a hang `timeout`. */
async function readBounded(reader: MailReader, input: { subject: string | null; text: string }, boundMs: number): Promise<MailReaderResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const bound = new Promise<MailReaderResult>((resolve) => {
    timer = setTimeout(() => resolve({ ok: false, code: 'timeout' }), boundMs);
  });
  const call = Promise.resolve()
    .then(() => reader.read(input))
    .catch((): MailReaderResult => ({ ok: false, code: 'api_error' }));
  try {
    return await Promise.race([call, bound]);
  } finally {
    clearTimeout(timer);
  }
}

/** What the pass decided for one read message: the read row's state. */
type Outcome = 'none' | 'no_transfer' | 'duplicate' | 'recorded' | 'unplaced' | 'superseded' | 'not_mine_known';

const KIND: Record<'out' | 'in', LoyaltyTransferKind> = { out: 'transfer_out', in: 'transfer_in' };

/**
 * The program the counterpart's folded form names, by EXACT match against every program's folded
 * name and aliases. No match, or two programs, is none; so is the side's own program (it could never
 * pair, and the table refuses it). Never fuzzy.
 */
async function resolveCounterpart(client: Queryable, form: string | null, ownProgramId: number): Promise<number | null> {
  if (form === null) return null;
  const r = await client.query<{ programId: number; label: string }>(
    `SELECT id AS "programId", name AS label FROM loyalty_programs
     UNION ALL SELECT program_id, alias FROM loyalty_program_aliases`
  );
  const hits = new Set(r.rows.filter((p) => foldProgramName(p.label) === form).map((p) => p.programId));
  if (hits.size !== 1) return null;
  const [only] = [...hits];
  return only === ownProgramId ? null : only;
}

/** Whether this message's dedupe key already evidences a side, in either direction (SPEC.md A3). */
async function keyRecorded(client: Queryable, key: string): Promise<boolean> {
  const r = await client.query('SELECT 1 FROM loyalty_transfers WHERE out_evidence_key = $1 OR in_evidence_key = $1', [key]);
  return r.rows.length > 0;
}

/**
 * D5's identity forms, dismissed transfers included: a printed reference on the same program and
 * side; or, with none printed, a MAIL side of the same program and side on the same membership (or
 * both unplaced), date and amount. A typed side with the same values is not a duplicate: it is what
 * supersession is for.
 */
async function identityRecorded(client: Queryable, side: CleanSide, programId: number, membershipId: number | null): Promise<boolean> {
  const d = side.direction;
  const r = side.reference !== null
    ? await client.query(`SELECT 1 FROM loyalty_transfers WHERE ${d}_program_id = $1 AND ${d}_reference = $2`, [programId, side.reference])
    : await client.query(
      `SELECT 1 FROM loyalty_transfers
        WHERE ${d}_program_id = $1 AND ${d}_source = 'email' AND ${d}_membership_id IS NOT DISTINCT FROM $2::int
          AND ${d}_date = $3::date AND ${d}_amount = $4`,
      [programId, membershipId, side.date, side.amount]
    );
  return r.rows.length > 0;
}

/**
 * The one typed side this mail side supersedes, or null when none or more than one qualifies (two
 * qualifying typed sides are never chosen between).
 */
async function supersedable(client: Queryable, side: CleanSide, programId: number, membershipId: number, counterpartId: number | null): Promise<number | null> {
  const d = side.direction;
  const r = await client.query<{ id: number; dismissed: boolean; counterpartId: number | null; date: string }>(
    `SELECT id, dismissed, ${d}_counterpart_program_id AS "counterpartId", ${d}_date::text AS date
       FROM loyalty_transfers
      WHERE ${d}_source = 'typed' AND ${d}_program_id = $1 AND ${d}_membership_id = $2
      ORDER BY id FOR UPDATE`,
    [programId, membershipId]
  );
  const qualifying = r.rows.filter((t) => typedSideSuperseded(
    { direction: d, programId, membershipId, counterpartId: t.counterpartId, date: t.date, source: 'typed', dismissed: t.dismissed },
    { direction: d, programId, membershipId, counterpartId, date: side.date }
  ));
  return qualifying.length === 1 ? qualifying[0].id : null;
}

/**
 * Decides one cleaned answer and stores the outcome in ONE transaction under the writers' shared
 * lock: the side (if any) and the read row are written together or not at all.
 */
async function decideAndStore(c: Candidate, clean: CleanTransfer): Promise<Outcome> {
  return inTransferTransaction(async (client) => {
    let outcome: Outcome;
    let check: LoyaltyReadProgramCheck = 'not_stated';
    let kind: LoyaltyTransferKind = 'none';
    let reason: LoyaltyBookingHoldReason | null = null;
    let suffix: string | null = null;

    if (clean.kind === 'none') {
      outcome = 'none';
    } else if (clean.kind === 'unusable') {
      outcome = 'no_transfer';
      kind = KIND[clean.direction];
    } else {
      const s = clean.side;
      const d = s.direction;
      kind = KIND[d];
      suffix = s.suffix;
      const memberships = await client.query<SuffixCandidate & { memberId: number }>(
        `SELECT id, program_id AS "programId", member_number AS number, member_id AS "memberId"
           FROM loyalty_memberships WHERE program_id = $1 ORDER BY id FOR UPDATE`,
        [c.programId]
      );
      const names = await client.query<{ names: string[] }>(
        `SELECT array_prepend(p.name, coalesce((SELECT array_agg(a.alias ORDER BY a.id) FROM loyalty_program_aliases a WHERE a.program_id = p.id), '{}')) AS names
           FROM loyalty_programs p WHERE p.id = $1`,
        [c.programId]
      );
      check = programCheck(s.programName, names.rows[0].names);

      if (await keyRecorded(client, c.key)) {
        outcome = 'duplicate';
      } else {
        const forwarder = c.memberId === null ? null : memberships.rows.find((m) => m.memberId === c.memberId)?.id ?? null;
        const notMine = suffix === null ? false : (await client.query(
          'SELECT 1 FROM loyalty_inbox_not_mine WHERE program_id = $1 AND suffix = $2', [c.programId, suffix]
        )).rows.length > 0;
        const decision = placeBooking({
          programCheck: check,
          suffix,
          match: suffix === null ? null : matchSuffix(suffix, c.programId, memberships.rows),
          forwarderMembershipId: forwarder,
          notMine,
        });
        if (decision.kind === 'discard') {
          outcome = 'not_mine_known';
        } else {
          const membershipId = decision.kind === 'place' ? decision.membershipId : null;
          const counterpartId = await resolveCounterpart(client, s.counterpartForm, c.programId);
          const typed = membershipId === null ? null : await supersedable(client, s, c.programId, membershipId, counterpartId);
          if (await identityRecorded(client, s, c.programId, membershipId)) {
            outcome = 'duplicate';
          } else if (typed !== null) {
            // The row, its id and its other side stay; this side now says what the mail says.
            await client.query(
              `UPDATE loyalty_transfers
                  SET ${d}_amount = $2, ${d}_date = $3::date, ${d}_reference = $4,
                      ${d}_counterpart_program_id = coalesce($5::int, ${d}_counterpart_program_id),
                      ${d}_evidence_key = $6, ${d}_source = 'email', updated_at = NOW()
                WHERE id = $1`,
              [typed, s.amount, s.date, s.reference, counterpartId, c.key]
            );
            outcome = 'superseded';
          } else {
            await client.query(
              `INSERT INTO loyalty_transfers (${d}_program_id, ${d}_counterpart_program_id, ${d}_membership_id, ${d}_amount, ${d}_date,
                                              ${d}_reference, ${d}_source, ${d}_evidence_key)
               VALUES ($1, $2, $3, $4, $5::date, $6, 'email', $7)`,
              [c.programId, counterpartId, membershipId, s.amount, s.date, s.reference, c.key]
            );
            if (decision.kind === 'hold') {
              outcome = 'unplaced';
              reason = decision.reason;
            } else {
              outcome = 'recorded';
            }
          }
        }
      }
    }

    const updated = await client.query(
      `UPDATE loyalty_inbox_transfer_reads
          SET state = $2, last_error_code = NULL, kind = $3, program_check = $4, reason = $5, suffix = $6,
              read_on = CURRENT_DATE, resolved_on = CURRENT_DATE
        WHERE dedupe_key = $1 AND state IN ('retry', 'failed')`,
      [c.key, outcome, kind, check, reason, outcome === 'none' ? null : suffix]
    );
    // The attempt row was written by this run under the run lock; a side must not stand without it.
    if ((updated.rowCount ?? 0) !== 1) throw new Error('transfer read row missing');
    return outcome;
  });
}

// ─── The run ───────────────────────────────────────────────────────────────────────────────────

/** The candidate rule, shared by the selection and the remaining count. */
const CANDIDATE_SQL = `m.raw_mail IS NOT NULL
        AND EXISTS (SELECT 1 FROM loyalty_programs p WHERE p.id = m.program_id AND p.kind IN (${TRANSFER_PROGRAM_KINDS.map((k) => `'${k}'`).join(', ')}))`;

async function remainingCount(q: Queryable = db): Promise<number> {
  const r = await q.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM loyalty_inbox_messages m
      WHERE ${CANDIDATE_SQL}
        AND NOT EXISTS (SELECT 1 FROM loyalty_inbox_transfer_reads f WHERE f.dedupe_key = m.dedupe_key AND f.state <> 'retry')`
  );
  return r.rows[0].n;
}

const COUNTED: Record<Outcome, keyof Counts> = {
  none: 'none', no_transfer: 'noTransfer', duplicate: 'duplicate', recorded: 'recorded', unplaced: 'unplaced',
  superseded: 'superseded', not_mine_known: 'discarded',
};

async function readAll(reader: MailReader, env: Env, counts: Counts): Promise<LoyaltyReadRunErrorCode | null> {
  const candidates = await db.query<Candidate>(
    `SELECT m.id AS "messageId", m.dedupe_key AS key, m.program_id AS "programId", m.received_on::text AS "receivedOn",
            coalesce(f.attempts, 0)::int AS attempts, m.origin, m.member_id AS "memberId"
       FROM loyalty_inbox_messages m LEFT JOIN loyalty_inbox_transfer_reads f ON f.dedupe_key = m.dedupe_key
      WHERE ${CANDIDATE_SQL} AND (f.id IS NULL OR f.state = 'retry')
      ORDER BY m.received_on, m.id
      LIMIT $1`,
    [LOYALTY_READ_MAX_PER_RUN]
  );

  const boundMs = (readTimeoutSeconds(env) + BOUND_SLACK_SECONDS) * 1000;
  // The run budget is a timer that flips a flag, never a clock read.
  let spent = false;
  const budget = setTimeout(() => { spent = true; }, LOYALTY_READ_RUN_BUDGET_SECONDS * 1000);
  let errorCode: LoyaltyReadRunErrorCode | null = null;
  let consecutive = 0;
  try {
    for (const c of candidates.rows) {
      if (spent) break;
      let attempts: number | null;
      try {
        attempts = await countAttempt(c);
      } catch {
        errorCode = errorCode ?? 'store_failed';
        continue;
      }
      if (attempts === null) continue;

      let code: LoyaltyReadErrorCode | null = null;
      try {
        const raw = await bytesOf(c.messageId);
        if (raw === null) continue;
        const input = await textForReader(raw, LOYALTY_READ_MAX_CHARS, c.origin).catch(() => null);
        if (input === null || input.text === '') {
          code = 'empty_message';
        } else {
          const result = await readBounded(reader, input, boundMs);
          if (!result.ok) {
            code = result.code;
          } else {
            const outcome = await decideAndStore(c, cleanTransfer(result.reading, c.receivedOn));
            counts.read++;
            counts[COUNTED[outcome]]++;
          }
        }
      } catch {
        counts.failed++;
        errorCode = errorCode ?? 'store_failed';
        consecutive = 0;
        continue;
      }

      if (code === null) { consecutive = 0; continue; }
      counts.failed++;
      try {
        await recordFailure(c.key, attempts, code);
      } catch {
        errorCode = errorCode ?? 'store_failed';
      }
      if (code === 'rate_limited') return 'rate_limited';
      if (TRANSPORT.includes(code)) {
        consecutive++;
        if (consecutive >= LOYALTY_READ_STOP_AFTER) return code as LoyaltyReadRunErrorCode;
      } else {
        consecutive = 0;
      }
    }
  } finally {
    clearTimeout(budget);
  }
  return errorCode;
}

/**
 * The pairing over every open, non-dismissed transfer, in its own transaction under the writers'
 * shared lock (SPEC.md D6). Returns how many merges it made; rejects on a database failure.
 */
export async function pairOpenTransfers(): Promise<number> {
  return (await inTransferTransaction((client) => pairInside(client))).length;
}

/** The pairing at the end of a run: a failure is logged with a fixed message and never rejects. */
async function pairAfterRun(): Promise<void> {
  try {
    await pairOpenTransfers();
  } catch {
    log.error('loyalty transfer pairing failed');
  }
}

/**
 * One transfer-read run over the stored mail, then the pairing. Resolves, never rejects. With no key
 * the run is `disabled` and reads and counts nothing, but the pairing still runs (a typed side or a
 * place may have made a pair). A run that finds the lock taken writes nothing at all.
 */
export async function readStoredTransfers(env: Env = process.env): Promise<TransferRun> {
  if (!readerAvailable(env)) {
    await pairAfterRun();
    return { outcome: 'disabled', ...zeroCounts(), errorCode: null };
  }

  let lock: PoolClient | null;
  try {
    lock = await takeLock();
  } catch {
    log.error('loyalty transfer read failed');
    await pairAfterRun();
    return { outcome: 'error', ...zeroCounts(), errorCode: 'store_failed' };
  }
  if (lock === null) return { outcome: 'already_running', ...zeroCounts(), errorCode: null };

  const counts = zeroCounts();
  let errorCode: LoyaltyReadRunErrorCode | null = null;
  try {
    try {
      errorCode = await readAll(createTransferReader(env), env, counts);
    } catch {
      errorCode = 'store_failed';
    }
    try {
      counts.remaining = await remainingCount();
    } catch {
      errorCode = errorCode ?? 'store_failed';
    }
  } finally {
    await releaseLock(lock);
  }
  await pairAfterRun();
  if (errorCode === null) log.info('loyalty transfer read', { ...counts });
  else log.warn('loyalty transfer read failed', { errorCode, ...counts });
  return { outcome: errorCode === null ? 'ok' : 'error', ...counts, errorCode };
}

// ─── Retention ─────────────────────────────────────────────────────────────────────────────────

/**
 * Deletes transfer-read rows received STRICTLY before CURRENT_DATE minus the retention days: exactly
 * the retention age is kept, one day older is deleted. A transfer is never deleted here, whatever its
 * age: no transfer references this table.
 */
export async function purgeExpiredTransferReads(q: Queryable = db): Promise<number> {
  const r = await q.query('DELETE FROM loyalty_inbox_transfer_reads WHERE received_on < CURRENT_DATE - $1::int', [LOYALTY_READ_RETENTION_DAYS]);
  return r.rowCount ?? 0;
}

/**
 * The daily job's step, after the flight step and before the stay-charge pass: read (which pairs at
 * its end), then purge. Resolves, never rejects: a failure here must never cost the steps after it.
 * The scheduler carries only the import and the call, so its place is explained here: after the
 * other reads because it is independent of them and they were there first, and before the charge pass
 * and the digest so everything the morning reads is settled before anything that could report it.
 */
export async function runLoyaltyTransfersDaily(): Promise<void> {
  try {
    const run = await readStoredTransfers();
    const purged = await purgeExpiredTransferReads();
    log.info('loyalty transfer daily step', { outcome: run.outcome, errorCode: run.errorCode, read: run.read, recorded: run.recorded, unplaced: run.unplaced, purged });
  } catch {
    log.error('loyalty transfer daily step failed');
  }
}
