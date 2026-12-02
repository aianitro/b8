// Stay charges (P8-42e2c) — every statement the `Stay charges` section of /travel, its route and the
// daily pass make: the ledger read, the payload, the person's three actions, and the two writes the
// pass needs. The pass itself (what is confident, what is dissolved, in what order) is
// `loyaltyChargeMatch.ts`; the text rule is `domain/loyaltyChargeMatch.ts`.
//
// ─── THE LEDGER IS READ ONE WAY, AS NOBODY ────────────────────────────────────────────────────
//
// This is the first loyalty code that reads ledger rows one by one, and it reads them ONLY through the
// gift read path, as viewer `null` (`LEDGER` below), exactly as P8-42b's fee watch does. Viewer null
// masks every row a gift holds before its reveal date, and every statement here also refuses a masked
// row outright (`NOT t.gift_masked`), so a held row is a candidate for nobody, is never offered,
// confirmed or auto-linked, and a link to it is never shown. Nothing in this file takes a viewer, so
// both users and every token receive byte-identical payloads (SPEC.md D2, D9).
//
// THE ROW'S TEXT NEVER LEAVES THIS FILE. The ledger row's own text and its merchant are selected for
// one purpose, the text signal, and are dropped in the function that selected them: no type this file
// exports has a field that can hold them, so no payload, error body or log line can. What an entry
// carries of the ledger is a row id, its posted date, its amount and its account's name — what the
// masked projection keeps for every viewer anyway (SPEC.md D8).
//
// ─── THE AMOUNT IS TEXT, AND ONLY ITS SIGN IS USED ────────────────────────────────────────────
//
// A charge is a strictly positive amount — money out, on a card and on a checking account alike, the
// Plaid sign the fee watch reads the same way — and a refund or credit is negative. Nothing is negated
// and no sign is inferred from the account's type. The amount leaves Postgres as `::text`, the column's
// own two-decimal spelling, and is emitted unchanged; it is never a JS number, never summed, never
// compared with another amount and never copied anywhere (SPEC.md D10: a cash price is never written
// from a charge).
//
// ─── WHAT A LINK IS ───────────────────────────────────────────────────────────────────────────
//
// A row of `loyalty_stay_charges` (one per stay, one per ledger row, both UNIQUE) or of
// `loyalty_stay_charge_rejections` (a pair a person refused). They are the only tables this file
// writes. No ledger row, stay, segment, redemption, instrument or membership is written (SPEC.md D10).
// A stay row is LOCKED (`FOR UPDATE`, which changes no column) by each action and each auto link, so a
// person's tap and the pass take turns on one stay and a pair can never end both linked and rejected.
// The UNIQUE constraints decide everything else under concurrency: the loser's INSERT is a 23505,
// which the route answers with its one fixed refusal and the pass counts as "not linked this run".
//
// ─── SHOWN, OFFERED, AND THE ONE SNAPSHOT ─────────────────────────────────────────────────────
//
// An entry is `matched` when the stay holds a SHOWN link, and `offered` when the stay is booked, holds
// no link at all, and has at least one offered charge. A link is shown while its row is not gift-held
// and its amount is still strictly positive: the contract can only spell a positive charge, and a
// row a sync turned into a refund after it was linked is no longer a charge to show. A stay whose only
// link is not shown has no entry: not an empty one, and no offer either, because a stay that holds a
// link cannot be confirmed again until it is unlinked (SPEC.md D7, D9). The loader never writes; the
// pass is what dissolves an auto link whose conditions stopped holding (SPEC.md D5), and what ends any
// link, confirmed ones included, whose visible row stopped being a positive amount (SPEC.md A2). Until
// that pass runs, the person can still unlink such a link: `unlink` reads the link itself, not the
// entry. Only a link whose row a gift holds stays hidden, kept, and not unlinkable until the reveal.
//
// The payload's three statements run in one READ ONLY transaction at REPEATABLE READ, so the stays,
// the links and the candidates are one snapshot taken on one CURRENT_DATE, and a stay cannot appear
// both matched and offered (the "stale snapshot" failure mode).
//
// Log lines carry a fixed message and nothing else: no property, merchant, amount, account name,
// code or id.

import type { PoolClient } from 'pg';
import db from './db';
import { createLogger } from './logger';
import { visibleTransactions } from './giftReadPath';
import type { LoyaltyResult, Queryable } from './loyaltyStore';
import { maskMemberNumber } from './domain/loyalty';
import { chargeTextSignal } from './domain/loyaltyChargeMatch';
import {
  LOYALTY_CHARGES_MAX,
  LOYALTY_CHARGE_OFFERS_MAX,
  LOYALTY_CHARGE_WINDOW_AFTER_DAYS,
  LOYALTY_MASK_BULLETS,
  type LoyaltyChargeOffer,
  type LoyaltyChargeSource,
  type LoyaltyStayCharge,
  type LoyaltyStayChargeEntry,
  type LoyaltyStayChargeRequest,
  type LoyaltyStayCharges,
} from '@b8/contracts/loyalty';

const log = createLogger('loyalty-charges');

/** The ledger as viewer null sees it: the gift read path's row source, never the table itself. */
const LEDGER = visibleTransactions(null);

/**
 * THE HARD FILTERS (SPEC.md D2.1 to D2.4), over a ledger row `t` and its account `a`: not gift-held,
 * strictly positive, not part of a transfer, not hidden, on an operational account. Category-level
 * budget exclusion is deliberately not consulted: a link feeds no budget figure.
 */
const HARD_FILTERS = `NOT t.gift_masked AND t.amount > 0 AND t.transfer_group_id IS NULL AND NOT t.hidden
             AND a.landscape = 'operational'`;

/**
 * THE WINDOW (SPEC.md D3), over a stay `s` and a ledger row `t`: posted on or after the check-in and on
 * or before the check-out plus `$1` days, both ends inclusive. Calendar dates, compared by Postgres.
 */
const WINDOW = `t.date >= s.check_in AND t.date <= s.check_out + $1::int`;

/** The one sentence every refused action answers. It echoes nothing and does not say why. */
const REFUSED = 'That charge cannot be changed for this stay.';

/** A plausible charge for a booked stay, as it may leave this file: no text of the row. */
export interface ChargeCandidate {
  stayId: number;
  transactionId: number;
  postedOn: string;
  amount: string;
  accountId: string;
  accountName: string;
}

/**
 * Every CANDIDATE (SPEC.md D3) for the booked stays, or for the one stay `stayId`: a pair that passes
 * the hard filters and the window, has not been rejected, whose row is not linked to a different
 * stay, and whose text signal holds. Rejection and "linked elsewhere" are existence tests, never
 * JOINs, so no pair can repeat. The row's text is read for the signal and dropped here.
 */
export async function candidatesOn(q: Queryable, stayId: number | null): Promise<ChargeCandidate[]> {
  const rows = await q.query<ChargeCandidate & { property: string | null; programName: string; chargeText: string | null; chargeMerchant: string | null }>(
    `SELECT s.id AS "stayId", t.id AS "transactionId", t.date::text AS "postedOn", t.amount::text AS amount,
            t.account_id AS "accountId", a.name AS "accountName",
            t.name AS "chargeText", t.merchant_name AS "chargeMerchant", s.property, p.name AS "programName"
       FROM loyalty_stays s
       JOIN loyalty_programs p ON p.id = s.program_id
       JOIN ${LEDGER} t ON ${WINDOW}
       JOIN accounts a ON a.id = t.account_id
      WHERE s.state = 'booked' AND ($2::int IS NULL OR s.id = $2::int)
        AND ${HARD_FILTERS}
        AND NOT EXISTS (SELECT 1 FROM loyalty_stay_charge_rejections r WHERE r.stay_id = s.id AND r.transaction_id = t.id)
        AND NOT EXISTS (SELECT 1 FROM loyalty_stay_charges l WHERE l.transaction_id = t.id AND l.stay_id <> s.id)`,
    [LOYALTY_CHARGE_WINDOW_AFTER_DAYS, stayId]
  );
  return rows.rows
    .filter((r) => chargeTextSignal({ property: r.property, programName: r.programName, chargeText: r.chargeText, chargeMerchant: r.chargeMerchant }))
    .map((r) => ({ stayId: r.stayId, transactionId: r.transactionId, postedOn: r.postedOn, amount: r.amount, accountId: r.accountId, accountName: r.accountName }));
}

/** Newest posted date first, then ledger row id descending: the one order offers are ever in. */
export function byPostedDesc(a: { postedOn: string; transactionId: number }, b: { postedOn: string; transactionId: number }): number {
  if (a.postedOn !== b.postedOn) return a.postedOn > b.postedOn ? -1 : 1;
  return b.transactionId - a.transactionId;
}

interface StayRow {
  id: number;
  membershipId: number;
  programId: number;
  property: string | null;
  code: string;
  checkIn: string;
  checkOut: string;
  state: 'booked' | 'cancelled';
  cardAccountId: string | null;
}

interface LinkRow {
  stayId: number;
  transactionId: number;
  source: LoyaltyChargeSource;
  postedOn: string;
  amount: string;
  accountName: string;
  shown: boolean;
}

/**
 * The entries, built from one handle: every stay (or the one stay `stayId`), every link with its
 * row's date, amount, account name and whether it is shown, and every candidate. Unordered and
 * uncapped; the payload orders and caps them.
 */
async function entriesOn(q: Queryable, stayId: number | null): Promise<LoyaltyStayChargeEntry[]> {
  const stays = await q.query<StayRow>(
    `SELECT s.id, s.membership_id AS "membershipId", s.program_id AS "programId", s.property, s.confirmation_code AS code,
            s.check_in::text AS "checkIn", s.check_out::text AS "checkOut", s.state, ms.card_account_id AS "cardAccountId"
       FROM loyalty_stays s JOIN loyalty_memberships ms ON ms.id = s.membership_id
      WHERE $1::int IS NULL OR s.id = $1::int`,
    [stayId]
  );
  const links = await q.query<LinkRow>(
    `SELECT l.stay_id AS "stayId", l.transaction_id AS "transactionId", l.source,
            t.date::text AS "postedOn", t.amount::text AS amount, a.name AS "accountName",
            (NOT t.gift_masked AND t.amount > 0) AS shown
       FROM loyalty_stay_charges l
       JOIN ${LEDGER} t ON t.id = l.transaction_id
       JOIN accounts a ON a.id = t.account_id
      WHERE $1::int IS NULL OR l.stay_id = $1::int`,
    [stayId]
  );
  const candidates = await candidatesOn(q, stayId);

  const linkOf = new Map(links.rows.map((l) => [l.stayId, l]));
  const candidatesOf = new Map<number, ChargeCandidate[]>();
  for (const c of candidates) candidatesOf.set(c.stayId, [...(candidatesOf.get(c.stayId) ?? []), c]);

  const out: LoyaltyStayChargeEntry[] = [];
  for (const s of stays.rows) {
    const base = {
      stayId: s.id,
      membershipId: s.membershipId,
      programId: s.programId,
      property: s.property,
      maskedCode: maskMemberNumber(s.code) ?? LOYALTY_MASK_BULLETS,
      checkIn: s.checkIn,
      checkOut: s.checkOut,
      state: s.state,
    };
    const link = linkOf.get(s.id);
    if (link) {
      // A stay holding a link is matched when the link is shown, and otherwise has no entry at all.
      if (link.shown) {
        out.push({
          ...base,
          match: 'matched',
          charge: { transactionId: link.transactionId, postedOn: link.postedOn, amount: link.amount, accountName: link.accountName },
          source: link.source,
          offers: [],
        });
      }
      continue;
    }
    // A candidate already belongs to a booked stay (`candidatesOn` reads booked stays only), and a
    // charge linked anywhere was excluded there, so what is left is offered, newest first, capped.
    const offers: LoyaltyChargeOffer[] = [...(candidatesOf.get(s.id) ?? [])]
      .sort(byPostedDesc)
      .slice(0, LOYALTY_CHARGE_OFFERS_MAX)
      .map((c) => ({ transactionId: c.transactionId, postedOn: c.postedOn, amount: c.amount, accountName: c.accountName, onLinkedCard: c.accountId === s.cardAccountId }));
    if (offers.length > 0) out.push({ ...base, match: 'offered', charge: null, source: null, offers });
  }
  return out;
}

async function rollback(client: PoolClient): Promise<void> {
  try {
    await client.query('ROLLBACK');
  } catch {
    log.warn('charge link rollback failed');
  }
}

/**
 * THE STAY CHARGES PAYLOAD (SPEC.md D8): entries newest check-in first, then stay id descending, the
 * newest `LOYALTY_CHARGES_MAX`, and `hasMore` exactly when more qualified. One snapshot, as the
 * header says. Takes no viewer: there is no per-viewer answer to give.
 */
export async function loadStayCharges(): Promise<LoyaltyStayCharges> {
  const client = await db.connect();
  try {
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const entries = await entriesOn(client, null);
    await client.query('COMMIT');
    entries.sort((a, b) => (a.checkIn !== b.checkIn ? (a.checkIn > b.checkIn ? -1 : 1) : b.stayId - a.stayId));
    return { charges: entries.slice(0, LOYALTY_CHARGES_MAX), hasMore: entries.length > LOYALTY_CHARGES_MAX };
  } catch (err) {
    await rollback(client);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * `POST /api/v1/loyalty/stays/[id]/charge` (SPEC.md D7, D6): one action on one stay, all or nothing.
 *
 *   confirm — the row must be OFFERED for this stay right now (so every hard filter, the window, the
 *             text signal, the rejection list, "not linked elsewhere" and the top-three cap hold, and
 *             the stay is booked and holds no link). Linked with source `confirmed`.
 *   reject  — the row must be offered for this stay right now. The pair is recorded as rejected.
 *   unlink  — the stay must hold a link (any state) whose row no gift holds; a link whose row a sync
 *             turned into a refund or zero is unlinkable too (SPEC.md A2). The link is removed and its
 *             pair recorded as rejected, in the same transaction, so the pass cannot re-link what the
 *             person undid. A link whose row is gift-held is refused like no link at all: an accepted
 *             unlink would tell the caller that a hidden link exists.
 *
 * The stay row is locked first, so two actions on one stay, or an action and the pass's link of it,
 * take turns. 404 for an unknown stay; every other refusal is the same 400 body, whatever the reason
 * (a held row, a missing row, another stay's row, a capital account, a rejected pair, a row outside
 * the window or beyond the cap), so a refusal discloses nothing about the row it named. A lost race on
 * a UNIQUE constraint (23505) is that same refusal. The answer is the stay's entry after the change,
 * read in the same transaction, or null when it then has none.
 */
export async function changeStayCharge(stayId: number, body: LoyaltyStayChargeRequest): Promise<LoyaltyResult<LoyaltyStayCharge>> {
  const refused = (): LoyaltyResult<LoyaltyStayCharge> => {
    log.info('charge link refused');
    return { ok: false, code: 'INVALID_INPUT', message: REFUSED };
  };
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query('SELECT 1 FROM loyalty_stays WHERE id = $1 FOR UPDATE', [stayId]);
    if (found.rowCount === 0) {
      await rollback(client);
      return { ok: false, code: 'NOT_FOUND' };
    }
    const before = (await entriesOn(client, stayId))[0];
    if (body.action === 'unlink') {
      // The link is read directly, not through the entry (SPEC.md A2). A link whose row a sync rewrote
      // to zero or a refund has no entry, yet the person must still be able to undo it. The one link
      // that is refused is one whose row a gift holds: accepting it would tell the caller that a
      // hidden link exists. That refusal, and "no link", are the same body as every other refusal.
      const link = await client.query<{ transactionId: number; held: boolean }>(
        `SELECT l.transaction_id AS "transactionId", t.gift_masked AS held
           FROM loyalty_stay_charges l JOIN ${LEDGER} t ON t.id = l.transaction_id
          WHERE l.stay_id = $1`,
        [stayId]
      );
      if (link.rows.length === 0 || link.rows[0].held) {
        await rollback(client);
        return refused();
      }
      await client.query('DELETE FROM loyalty_stay_charges WHERE stay_id = $1', [stayId]);
      await client.query(
        'INSERT INTO loyalty_stay_charge_rejections (stay_id, transaction_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [stayId, link.rows[0].transactionId]
      );
    } else {
      const offered = before?.match === 'offered' && before.offers.some((o) => o.transactionId === body.transactionId);
      if (!offered) {
        await rollback(client);
        return refused();
      }
      if (body.action === 'confirm') {
        await client.query(
          `INSERT INTO loyalty_stay_charges (stay_id, transaction_id, source) VALUES ($1, $2, 'confirmed')`,
          [stayId, body.transactionId]
        );
      } else {
        await client.query(
          'INSERT INTO loyalty_stay_charge_rejections (stay_id, transaction_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [stayId, body.transactionId]
        );
      }
    }
    const after = (await entriesOn(client, stayId))[0] ?? null;
    await client.query('COMMIT');
    log.info('charge link changed');
    return { ok: true, value: { charge: after } };
  } catch (err) {
    await rollback(client);
    // The other confirm, or the pass, linked this row or this stay first.
    if ((err as { code?: unknown }).code === '23505') return refused();
    throw err;
  } finally {
    client.release();
  }
}

// ─── For the daily pass ────────────────────────────────────────────────────────────────────────

/** A booked stay as the pass weighs it. */
export interface PassStay {
  id: number;
  award: boolean | null;
  cardAccountId: string | null;
  linked: boolean;
}

/** Every booked stay, with its award flag, its membership's linked card and whether it holds a link. */
export async function bookedStaysForPass(): Promise<PassStay[]> {
  return (await db.query<PassStay>(
    `SELECT s.id, s.award, ms.card_account_id AS "cardAccountId",
            EXISTS (SELECT 1 FROM loyalty_stay_charges l WHERE l.stay_id = s.id) AS linked
       FROM loyalty_stays s JOIN loyalty_memberships ms ON ms.id = s.membership_id
      WHERE s.state = 'booked'
      ORDER BY s.id`
  )).rows;
}

/**
 * Every AUTO link, and whether it still holds (SPEC.md D5): its stay is booked, its membership has a
 * linked card and the row is on it, the stay is not an award, the row passes the hard filters and the
 * window, and the text signal holds. The "only one candidate" test is not applied: it decides only
 * whether a link is CREATED, so a second plausible charge arriving later does not dissolve one.
 */
export async function autoLinksForPass(): Promise<{ id: number; holds: boolean }[]> {
  const rows = await db.query<{
    id: number; state: string; award: boolean | null; cardAccountId: string | null; accountId: string; filtersHold: boolean;
    property: string | null; programName: string; chargeText: string | null; chargeMerchant: string | null;
  }>(
    `SELECT l.id, s.state, s.award, ms.card_account_id AS "cardAccountId", t.account_id AS "accountId",
            (${HARD_FILTERS} AND ${WINDOW}) AS "filtersHold",
            s.property, p.name AS "programName", t.name AS "chargeText", t.merchant_name AS "chargeMerchant"
       FROM loyalty_stay_charges l
       JOIN loyalty_stays s ON s.id = l.stay_id
       JOIN loyalty_memberships ms ON ms.id = s.membership_id
       JOIN loyalty_programs p ON p.id = s.program_id
       JOIN ${LEDGER} t ON t.id = l.transaction_id
       JOIN accounts a ON a.id = t.account_id
      WHERE l.source = 'auto'
      ORDER BY l.id`,
    [LOYALTY_CHARGE_WINDOW_AFTER_DAYS]
  );
  return rows.rows.map((r) => ({
    id: r.id,
    holds: r.state === 'booked' && r.cardAccountId !== null && r.accountId === r.cardAccountId && r.award !== true && r.filtersHold
      && chargeTextSignal({ property: r.property, programName: r.programName, chargeText: r.chargeText, chargeMerchant: r.chargeMerchant }),
  }));
}

/**
 * Ends every link, auto or confirmed, whose row is visible but no longer a positive amount: a sync
 * rewrote it to zero or a refund (SPEC.md A2). Such a link cannot be shown, because the contract can
 * spell only a positive amount, so leaving it would leave its stay with no entry and nothing to tap.
 * No rejection is written: the stay is weighed afresh, and a row that turns positive again may be
 * offered again. A gift-held row is excluded by `NOT t.gift_masked`; its link is kept and hidden until
 * the reveal (D9), whatever its amount. Returns how many links ended.
 */
export async function endNonPositiveLinks(): Promise<number> {
  return (await db.query(
    `DELETE FROM loyalty_stay_charges l
      USING ${LEDGER} t
      WHERE t.id = l.transaction_id AND NOT t.gift_masked AND t.amount <= 0`
  )).rowCount ?? 0;
}

/** Removes one auto link, recording no rejection. A confirmed link is never touched. Returns 1 or 0. */
export async function dissolveAutoLink(id: number): Promise<number> {
  return (await db.query(`DELETE FROM loyalty_stay_charges WHERE id = $1 AND source = 'auto'`, [id])).rowCount ?? 0;
}

/**
 * Links `stayId` to `transactionId` with source `auto`, under the stay's lock: only while the stay is
 * still booked and unlinked and the pair still unrejected, so a tap that landed since the pass looked
 * wins. A row another stay took meanwhile is a conflict on the UNIQUE constraint, which is "not
 * linked this run" (`ON CONFLICT DO NOTHING` covers both constraints) and never an error. Returns 1
 * when linked, 0 when not.
 */
export async function linkAuto(stayId: number, transactionId: number): Promise<number> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const booked = await client.query(`SELECT 1 FROM loyalty_stays WHERE id = $1 AND state = 'booked' FOR UPDATE`, [stayId]);
    let n = 0;
    if (booked.rowCount === 1) {
      n = (await client.query(
        `INSERT INTO loyalty_stay_charges (stay_id, transaction_id, source)
         SELECT $1::int, $2::int, 'auto'
          WHERE NOT EXISTS (SELECT 1 FROM loyalty_stay_charge_rejections r WHERE r.stay_id = $1::int AND r.transaction_id = $2::int)
            AND NOT EXISTS (SELECT 1 FROM loyalty_stay_charges l WHERE l.stay_id = $1::int)
         ON CONFLICT DO NOTHING`,
        [stayId, transactionId]
      )).rowCount ?? 0;
    }
    await client.query('COMMIT');
    return n;
  } catch (err) {
    await rollback(client);
    throw err;
  } finally {
    client.release();
  }
}
