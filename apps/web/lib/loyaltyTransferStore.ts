// Point transfers (P8-42f) — every statement the `Point transfers` section of /travel and its two
// routes make, and the pairing every writer shares: the payload (`loadTransfers`), the typed create
// (`saveTypedTransfer`), the person's four actions (`changeTransfer`), and the merge of a departure
// and a credit into one transfer (`pairInside`). The mail read that records sides from stored mail is
// `loyaltyTransferRead.ts`; the pure rules are `domain/loyaltyTransfer.ts`.
//
// ─── ONE ROW, TWO OPTIONAL SIDES ──────────────────────────────────────────────────────────────
//
// A row of `loyalty_transfers` holds at most one OUT side (the departure, the payload's `from`) and
// at most one IN side (the credit, `to`). With one side it is open; with both it is complete. Open,
// complete, overdue, partners and `canRemove` are all derived when the payload is read, never stored:
// "past its usual delay" in particular is Postgres's CURRENT_DATE against the one side's date, so it
// can never go stale overnight. A missing side is null in the payload — never a zero or a placeholder.
//
// ─── ONE LOCK FOR EVERY WRITER ────────────────────────────────────────────────────────────────
//
// The read pass, the pairing, the typed create and the four actions all change sides that the others
// read, so every writing transaction first takes ONE transaction-level advisory lock
// (`inTransferTransaction`). They take turns: two pairings of one compatible pair end with one merge,
// two `pair` taps for one departure end with one success and one refusal, and a typed create racing
// the mail that records the same departure ends with exactly one side either way (the create then
// sees a duplicate, or the mail then supersedes the typed side). The loader takes no lock: it is one
// statement, so it reads one snapshot.
//
// ─── THE MERGE ────────────────────────────────────────────────────────────────────────────────
//
// Two open transfers become one by deleting the IN-side row first and then writing its side onto the
// OUT-side row, in the caller's transaction: the per-direction unique keys on evidence and reference
// would otherwise see the in side in two rows for the length of a statement. The departure's id
// survives, so a page that holds it still names the transfer.
//
// ─── AMOUNTS ARE TEXT, AND ONLY COMPARED IN BIGINT ────────────────────────────────────────────
//
// Amounts leave Postgres exactly as stored and are emitted unchanged. The ratio bound is a bigint
// cross-multiplication (`ratioWithinBound`); no amount is summed, divided, converted or shown as a
// ratio, and no balance is written for either membership (SPEC.md D11).
//
// ─── WHAT NEVER LEAVES THIS FILE ──────────────────────────────────────────────────────────────
//
// The reference a mail printed, the evidence key, the resolved counterpart and the household member
// behind a membership are read for the rules and dropped here: no exported type has a field for them.
// A refusal is one fixed sentence per class that echoes nothing, and a log line is a fixed message.

import type { PoolClient } from 'pg';
import db from './db';
import { createLogger } from './logger';
import type { LoyaltyFailure, LoyaltyResult, Queryable } from './loyaltyStore';
import { pairWindowHolds, ratioWithinBound, transferSidesCompatible, type PairSide } from './domain/loyaltyTransfer';
import {
  LOYALTY_TRANSFERS_MAX,
  LOYALTY_TRANSFER_DATE_BACK_DAYS,
  LOYALTY_TRANSFER_PARTNERS_MAX,
  LOYALTY_TRANSFER_TYPED_MATCH_DAYS,
  LOYALTY_TRANSFER_USUAL_DELAY_DAYS,
  type LoyaltyTransfer,
  type LoyaltyTransferActionRequest,
  type LoyaltyTransferCreateRequest,
  type LoyaltyTransferResult,
  type LoyaltyTransferSide,
  type LoyaltyTransfers,
} from '@b8/contracts/loyalty';

const log = createLogger('loyalty-transfers');

/**
 * The writers' shared lock: Postgres's hash of a name no other feature uses, taken per transaction
 * so it is released by the COMMIT or ROLLBACK that ends it, on every path.
 */
const WRITE_LOCK_SQL = `SELECT pg_advisory_xact_lock(hashtext('b8:loyalty-transfers:write'))`;

/** The one sentence every refused typed create answers. It echoes nothing and does not say why. */
const REFUSED_CREATE = 'That transfer cannot be recorded.';
/** The one sentence every refused action answers. It echoes nothing and does not say why. */
const REFUSED_ACTION = 'That change cannot be made to this transfer.';

/** The program kinds a transfer can be between (SPEC.md D2, D7). */
export const TRANSFER_PROGRAM_KINDS = ['card_currency', 'airline', 'hotel'] as const;

// ─── Rows ──────────────────────────────────────────────────────────────────────────────────────

/** One side of a stored row, with what the rules need and the payload never carries. */
interface SideRow {
  programId: number;
  counterpartId: number | null;
  membershipId: number | null;
  memberId: number | null;
  amount: string;
  date: string;
  reference: string | null;
  source: 'email' | 'typed';
  evidenceKey: string | null;
}

/** A stored transfer: its sides, its dismissed marker and its derived overdue flag. */
export interface TransferRow {
  id: number;
  dismissed: boolean;
  overdue: boolean;
  out: SideRow | null;
  in: SideRow | null;
}

type FlatRow = { id: number; dismissed: boolean; overdue: boolean } & Record<string, unknown>;

/** The select list of one side. The member is an existence-free scalar lookup, never a JOIN. */
const sideColumns = (d: 'out' | 'in') => `
  t.${d}_program_id AS "${d}ProgramId", t.${d}_counterpart_program_id AS "${d}CounterpartId",
  t.${d}_membership_id AS "${d}MembershipId",
  (SELECT m.member_id FROM loyalty_memberships m WHERE m.id = t.${d}_membership_id) AS "${d}MemberId",
  t.${d}_amount AS "${d}Amount", t.${d}_date::text AS "${d}Date", t.${d}_reference AS "${d}Reference",
  t.${d}_source AS "${d}Source", t.${d}_evidence_key AS "${d}EvidenceKey"`;

/**
 * Every column a row is read with. `$1` is the usual delay: an open, non-dismissed row is overdue
 * exactly when CURRENT_DATE minus its one side's date is STRICTLY greater than it.
 */
const ROW_SQL = `SELECT t.id, t.dismissed, ${sideColumns('out')}, ${sideColumns('in')},
  (NOT t.dismissed AND (t.out_program_id IS NULL) <> (t.in_program_id IS NULL)
   AND CURRENT_DATE - coalesce(t.out_date, t.in_date) > $1::int) AS overdue
  FROM loyalty_transfers t`;

/** Open: exactly one side present. */
const OPEN_SQL = `(t.out_program_id IS NULL) <> (t.in_program_id IS NULL)`;

function sideOf(r: FlatRow, d: 'out' | 'in'): SideRow | null {
  if (r[`${d}ProgramId`] === null) return null;
  return {
    programId: r[`${d}ProgramId`] as number,
    counterpartId: r[`${d}CounterpartId`] as number | null,
    membershipId: r[`${d}MembershipId`] as number | null,
    memberId: r[`${d}MemberId`] as number | null,
    amount: r[`${d}Amount`] as string,
    date: r[`${d}Date`] as string,
    reference: r[`${d}Reference`] as string | null,
    source: r[`${d}Source`] as 'email' | 'typed',
    evidenceKey: r[`${d}EvidenceKey`] as string | null,
  };
}

const rowOf = (r: FlatRow): TransferRow => ({ id: r.id, dismissed: r.dismissed, overdue: r.overdue, out: sideOf(r, 'out'), in: sideOf(r, 'in') });

async function rowsWhere(q: Queryable, where: string, values: unknown[] = [], tail = ''): Promise<TransferRow[]> {
  const r = await q.query<FlatRow>(`${ROW_SQL} ${where} ${tail}`, [LOYALTY_TRANSFER_USUAL_DELAY_DAYS, ...values]);
  return r.rows.map(rowOf);
}

const isOpen = (t: TransferRow) => (t.out === null) !== (t.in === null);

/** The rules' view of a stored side. */
const pairSide = (s: SideRow): PairSide => ({
  programId: s.programId, counterpartId: s.counterpartId, membershipId: s.membershipId, memberId: s.memberId,
  amount: s.amount, date: s.date, reference: s.reference,
});

/** Whether two open rows on opposite sides could be one transfer. */
function rowsCompatible(a: TransferRow, b: TransferRow): boolean {
  const out = a.out ?? b.out;
  const inn = a.in ?? b.in;
  if (out === null || inn === null || (a.out !== null && b.out !== null) || (a.in !== null && b.in !== null)) return false;
  return transferSidesCompatible(pairSide(out), pairSide(inn));
}

// ─── The lock ──────────────────────────────────────────────────────────────────────────────────

/** Raised inside a writing transaction to roll it back and answer with a refusal. */
class Refusal extends Error {
  constructor(readonly failure: LoyaltyFailure) { super('refused'); }
}

const refuse = (message: string): Refusal => {
  log.warn('loyalty transfer refused');
  return new Refusal({ ok: false, code: 'INVALID_INPUT', message });
};
const missing = (): Refusal => {
  log.warn('loyalty transfer refused');
  return new Refusal({ ok: false, code: 'NOT_FOUND' });
};

/** A ROLLBACK that fails is logged once with a fixed message; the original outcome still decides. */
async function rollback(client: PoolClient): Promise<void> {
  try {
    await client.query('ROLLBACK');
  } catch {
    log.warn('loyalty transfer rollback failed');
  }
}

/**
 * Runs `fn` in one transaction holding the writers' shared lock. A `Refusal` thrown inside rolls back
 * and is answered as that refusal; any other error rolls back and rejects as itself.
 */
export async function inTransferTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query(WRITE_LOCK_SQL);
    const value = await fn(client);
    await client.query('COMMIT');
    return value;
  } catch (err) {
    await rollback(client);
    throw err;
  } finally {
    client.release();
  }
}

/** The same, answering a refusal as a failure result rather than a rejection. */
async function decided<T>(fn: (client: PoolClient) => Promise<T>): Promise<LoyaltyResult<T>> {
  try {
    return { ok: true, value: await inTransferTransaction(fn) };
  } catch (err) {
    if (err instanceof Refusal) return err.failure;
    throw err;
  }
}

// ─── The merge and the pairing (SPEC.md D6) ────────────────────────────────────────────────────

/** One merge: the departure's row survives and the credit's row is gone. */
export interface Merge {
  outId: number;
  inId: number;
}

/**
 * Merges the open IN-side row `inRow` into the open OUT-side row `outRow`, in the caller's
 * transaction: the in-side row is deleted first, then its side is written onto the out-side row.
 */
export async function mergeRows(client: Queryable, outRow: TransferRow, inRow: TransferRow): Promise<Merge> {
  const s = inRow.in;
  if (s === null || outRow.out === null || outRow.in !== null) throw new Error('not a mergeable pair');
  await client.query('DELETE FROM loyalty_transfers WHERE id = $1', [inRow.id]);
  await client.query(
    `UPDATE loyalty_transfers
        SET in_program_id = $2, in_counterpart_program_id = $3, in_membership_id = $4, in_amount = $5, in_date = $6::date,
            in_reference = $7, in_source = $8, in_evidence_key = $9, updated_at = NOW()
      WHERE id = $1`,
    [outRow.id, s.programId, s.counterpartId, s.membershipId, s.amount, s.date, s.reference, s.source, s.evidenceKey]
  );
  return { outId: outRow.id, inId: inRow.id };
}

/**
 * THE PAIRING, inside the caller's transaction (which holds the shared lock). Over the open,
 * non-dismissed rows: an out side and an in side are merged only when each is the OTHER's ONLY
 * compatible partner. Merging removes both from the pool, which can leave another departure with a
 * single remaining partner, so the pass repeats until a round merges nothing. It never reads or
 * changes a complete or a dismissed row, and a second call changes nothing (idempotent).
 */
export async function pairInside(client: Queryable): Promise<Merge[]> {
  const merges: Merge[] = [];
  for (;;) {
    const open = await rowsWhere(client, `WHERE NOT t.dismissed AND ${OPEN_SQL}`, [], 'ORDER BY t.id FOR UPDATE OF t');
    const outs = open.filter((t) => t.out !== null);
    const ins = open.filter((t) => t.in !== null);
    const partnersOfIn = new Map(ins.map((i) => [i.id, outs.filter((o) => rowsCompatible(o, i)).length]));
    const round: [TransferRow, TransferRow][] = [];
    for (const o of outs) {
      const partners = ins.filter((i) => rowsCompatible(o, i));
      if (partners.length === 1 && partnersOfIn.get(partners[0].id) === 1) round.push([o, partners[0]]);
    }
    if (round.length === 0) return merges;
    for (const [o, i] of round) merges.push(await mergeRows(client, o, i));
  }
}

// ─── The payload (SPEC.md D9) ──────────────────────────────────────────────────────────────────

const payloadSide = (s: SideRow | null): LoyaltyTransferSide | null =>
  s === null ? null : { programId: s.programId, membershipId: s.membershipId, amount: s.amount, date: s.date, source: s.source };

/**
 * One entry. `partners` are the other OPEN rows of `listed` on the opposite side that are compatible
 * with this one, in the list's own order (newest side date first, then id descending), at most five;
 * empty for a complete transfer.
 */
function entryOf(t: TransferRow, listed: readonly TransferRow[]): LoyaltyTransfer {
  const open = isOpen(t);
  const partners = open
    ? listed.filter((o) => o.id !== t.id && isOpen(o) && rowsCompatible(t, o)).slice(0, LOYALTY_TRANSFER_PARTNERS_MAX).map((o) => o.id)
    : [];
  const present = [t.out, t.in].filter((s): s is SideRow => s !== null);
  return {
    id: t.id,
    state: open ? 'open' : 'complete',
    overdue: open && t.overdue,
    from: payloadSide(t.out),
    to: payloadSide(t.in),
    partners,
    canRemove: present.every((s) => s.source === 'typed'),
  };
}

/**
 * The listed rows, at most one more than the cap: every non-dismissed transfer, open before complete,
 * each group by its latest side date descending, then id descending. Never ordered by arrival.
 */
async function listedRows(q: Queryable): Promise<{ rows: TransferRow[]; hasMore: boolean }> {
  const rows = await rowsWhere(
    q,
    'WHERE NOT t.dismissed',
    [LOYALTY_TRANSFERS_MAX + 1],
    `ORDER BY (t.out_program_id IS NOT NULL AND t.in_program_id IS NOT NULL), greatest(t.out_date, t.in_date) DESC, t.id DESC LIMIT $2`
  );
  return { rows: rows.slice(0, LOYALTY_TRANSFERS_MAX), hasMore: rows.length > LOYALTY_TRANSFERS_MAX };
}

/**
 * THE TRANSFERS PAYLOAD for the `Point transfers` section on /travel. No parameter and no viewer:
 * both users see the same entries. Reads the loyalty tables only, in one statement.
 */
export async function loadTransfers(): Promise<LoyaltyTransfers> {
  const { rows, hasMore } = await listedRows(db);
  return { transfers: rows.map((t) => entryOf(t, rows)), hasMore };
}

/** The entry for `id` as the payload would show it, or null when it is not listed (gone or dismissed). */
async function entryById(q: Queryable, id: number): Promise<LoyaltyTransfer | null> {
  const { rows } = await listedRows(q);
  const t = rows.find((r) => r.id === id) ?? (await rowsWhere(q, 'WHERE t.id = $2 AND NOT t.dismissed', [id]))[0];
  return t === undefined ? null : entryOf(t, rows);
}

// ─── The typed create (SPEC.md D7) ─────────────────────────────────────────────────────────────

interface MembershipFacts {
  id: number;
  programId: number;
  memberId: number;
  kind: string;
}

async function membershipFacts(q: Queryable, id: number): Promise<MembershipFacts | null> {
  const r = await q.query<MembershipFacts>(
    `SELECT m.id, m.program_id AS "programId", m.member_id AS "memberId",
            (SELECT p.kind FROM loyalty_programs p WHERE p.id = m.program_id) AS kind
       FROM loyalty_memberships m WHERE m.id = $1`,
    [id]
  );
  return r.rows[0] ?? null;
}

/** Whether `date` is within CURRENT_DATE minus the back days to CURRENT_DATE plus one, inclusive. */
async function dateInWindow(q: Queryable, date: string): Promise<boolean> {
  const r = await q.query<{ ok: boolean }>(
    'SELECT ($1::date >= CURRENT_DATE - $2::int AND $1::date <= CURRENT_DATE + 1) AS ok',
    [date, LOYALTY_TRANSFER_DATE_BACK_DAYS]
  );
  return r.rows[0].ok;
}

/**
 * Whether a non-dismissed side of direction `d`, program and membership already stands within the
 * typed-match days of `date`, whatever its source: a mail side already shows the transfer, and a
 * typed copy of a typed side is the same entry twice.
 */
async function sideNearby(q: Queryable, d: 'out' | 'in', programId: number, membershipId: number, date: string): Promise<boolean> {
  const r = await q.query(
    `SELECT 1 FROM loyalty_transfers
      WHERE NOT dismissed AND ${d}_program_id = $1 AND ${d}_membership_id = $2 AND abs(${d}_date - $3::date) <= $4::int`,
    [programId, membershipId, date, LOYALTY_TRANSFER_TYPED_MATCH_DAYS]
  );
  return r.rows.length > 0;
}

/**
 * A typed transfer (201). Always a departure; with `amountIn` and `completedOn` also its credit.
 * Refused with one fixed sentence: an amount or date outside the rules, a credit outside the pairing
 * window or the ratio bound, two memberships on one program, of two household members or of a kind
 * that does not transfer, and a duplicate of a side already shown. An unknown membership is 404.
 * The pairing runs in the same transaction, so a typed departure meets its credit at once.
 */
export async function saveTypedTransfer(body: LoyaltyTransferCreateRequest): Promise<LoyaltyResult<LoyaltyTransferResult>> {
  return decided(async (client) => {
    const from = await membershipFacts(client, body.fromMembershipId);
    const to = await membershipFacts(client, body.toMembershipId);
    if (from === null || to === null) throw missing();
    const kinds: readonly string[] = TRANSFER_PROGRAM_KINDS;
    if (from.programId === to.programId || from.memberId !== to.memberId) throw refuse(REFUSED_CREATE);
    if (!kinds.includes(from.kind) || !kinds.includes(to.kind)) throw refuse(REFUSED_CREATE);
    if (!(await dateInWindow(client, body.initiatedOn))) throw refuse(REFUSED_CREATE);
    const credit = body.amountIn !== undefined && body.completedOn !== undefined ? { amount: body.amountIn, date: body.completedOn } : null;
    if (credit !== null) {
      if (!(await dateInWindow(client, credit.date))) throw refuse(REFUSED_CREATE);
      if (!pairWindowHolds(body.initiatedOn, credit.date) || !ratioWithinBound(body.amountOut, credit.amount)) throw refuse(REFUSED_CREATE);
    }
    if (await sideNearby(client, 'out', from.programId, from.id, body.initiatedOn)) throw refuse(REFUSED_CREATE);
    if (credit !== null && (await sideNearby(client, 'in', to.programId, to.id, credit.date))) throw refuse(REFUSED_CREATE);

    const r = await client.query<{ id: number }>(
      `INSERT INTO loyalty_transfers (out_program_id, out_counterpart_program_id, out_membership_id, out_amount, out_date, out_source,
                                      in_program_id, in_counterpart_program_id, in_membership_id, in_amount, in_date, in_source)
       VALUES ($1, $2, $3, $4, $5::date, 'typed', $6, $7, $8, $9, $10::date, $11) RETURNING id`,
      [
        from.programId, to.programId, from.id, body.amountOut, body.initiatedOn,
        credit === null ? null : to.programId, credit === null ? null : from.programId, credit === null ? null : to.id,
        credit?.amount ?? null, credit?.date ?? null, credit === null ? null : 'typed',
      ]
    );
    const id = r.rows[0].id;
    // The created row is the departure, so its id survives any merge the pairing makes.
    if (credit === null) await pairInside(client);
    log.info('loyalty transfer typed');
    return { transfer: await entryById(client, id) };
  });
}

// ─── The four actions (SPEC.md D12) ────────────────────────────────────────────────────────────

/**
 * One action on one transfer, all or nothing, under the shared lock with the row locked. An unknown
 * or dismissed transfer is 404; every other refusal is 400 with one fixed sentence.
 *
 *   place   — an unplaced side onto a membership of that side's program (and of the other side's
 *             household member when that side is placed); then the pairing runs.
 *   pair    — merge with a partner this transfer is currently offered; the departure's id survives.
 *   dismiss — an open transfer leaves the list for good; its sides and evidence stay.
 *   remove  — delete a transfer whose present sides are all typed.
 */
export async function changeTransfer(id: number, body: LoyaltyTransferActionRequest): Promise<LoyaltyResult<LoyaltyTransferResult>> {
  return decided(async (client) => {
    const t = (await rowsWhere(client, 'WHERE t.id = $2', [id], 'FOR UPDATE OF t'))[0];
    if (t === undefined || t.dismissed) throw missing();

    if (body.action === 'dismiss') {
      if (!isOpen(t)) throw refuse(REFUSED_ACTION);
      await client.query('UPDATE loyalty_transfers SET dismissed = true, updated_at = NOW() WHERE id = $1', [id]);
      log.info('loyalty transfer dismissed');
      return { transfer: null };
    }

    if (body.action === 'remove') {
      const present = [t.out, t.in].filter((s): s is SideRow => s !== null);
      if (!present.every((s) => s.source === 'typed')) throw refuse(REFUSED_ACTION);
      await client.query('DELETE FROM loyalty_transfers WHERE id = $1', [id]);
      log.info('loyalty transfer removed');
      return { transfer: null };
    }

    if (body.action === 'place') {
      const d = body.side === 'from' ? 'out' : 'in';
      const side = t[d];
      const other = d === 'out' ? t.in : t.out;
      if (side === null || side.membershipId !== null) throw refuse(REFUSED_ACTION);
      const m = await membershipFacts(client, body.membershipId);
      if (m === null || m.programId !== side.programId) throw refuse(REFUSED_ACTION);
      if (other !== null && other.membershipId !== null && other.memberId !== m.memberId) throw refuse(REFUSED_ACTION);
      await client.query(`UPDATE loyalty_transfers SET ${d}_membership_id = $2, updated_at = NOW() WHERE id = $1`, [id, m.id]);
      const merges = await pairInside(client);
      const survivor = merges.find((x) => x.inId === id)?.outId ?? id;
      log.info('loyalty transfer placed');
      return { transfer: await entryById(client, survivor) };
    }

    // pair: only an offered partner, which is open, not dismissed, on the opposite side and compatible.
    if (!isOpen(t) || body.partnerId === id) throw refuse(REFUSED_ACTION);
    const { rows } = await listedRows(client);
    const mine = rows.find((r) => r.id === id);
    if (mine === undefined || !entryOf(mine, rows).partners.includes(body.partnerId)) throw refuse(REFUSED_ACTION);
    const partner = (await rowsWhere(client, 'WHERE t.id = $2 AND NOT t.dismissed', [body.partnerId], 'FOR UPDATE OF t'))[0];
    if (partner === undefined || !isOpen(partner) || !rowsCompatible(t, partner)) throw refuse(REFUSED_ACTION);
    const [o, i] = t.out !== null ? [t, partner] : [partner, t];
    await mergeRows(client, o, i);
    log.info('loyalty transfer paired');
    return { transfer: await entryById(client, o.id) };
  });
}
