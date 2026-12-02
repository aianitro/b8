// Redemptions and elite progress (P8-42e2) — every statement the `Redemptions` and `Elite progress`
// sections of /travel and their four routes make against `loyalty_redemptions`,
// `loyalty_elite_targets` and the instruments a redemption links, plus the one write the two mail
// passes make into an empty price.
//
// ─── A REDEMPTION ROW EXISTS; WHETHER IT IS LISTED IS DERIVED ─────────────────────────────────
//
// The database keeps one `loyalty_redemptions` row under every award booking, for every write path
// (the triggers of the loyalty_redemptions migration; SPEC.md D3). Nothing here creates or deletes
// one. Whether a row is LISTED is decided here, on every read and every write, by ONE predicate
// (`listedSql`): its booking is an award booking (a stay whose award flag is exactly true; a flight
// booking with at least one leg whose flag is exactly true) and it is booked (the stay in state
// `booked`; at least one leg `booked`). Existence tests throughout, never a JOIN from a booking to
// its legs, so a two-leg code can never be counted twice. A row that stops being listed keeps its
// price and its instrument link and gets both back when it returns (D2, D6, D10).
//
// ─── THE CASH PRICE IS TEXT END TO END ────────────────────────────────────────────────────────
//
// A price arrives as the contract's canonical decimal string, is written as `$n::numeric` (the
// column's scale CHECK refuses anything that is not exactly two decimals, so nothing is rounded on the
// way in), and leaves as `cash_price::text`, which with the scale pinned is that same spelling. It
// never passes through a JS number. It is never logged: log lines here carry fixed codes only.
//
// ─── THE INSTRUMENT LINK IS A PERSON'S TAP, CHECKED BY THE SAME RULE THE PAGE SHOWS ───────────
//
// `eligibleSql` is the one statement of SPEC.md D5's six rules. The payload's `eligibleInstrumentIds`
// and the PATCH route's refusal both use it, so the page cannot offer what the route refuses, or the
// reverse. Nothing here links an instrument without a request naming it.
//
// ─── "TODAY" AND "THIS YEAR" ARE POSTGRES'S ───────────────────────────────────────────────────
//
// `used_on`, expiry, issue, the target's year and the counted nights are all CURRENT_DATE in SQL. No
// JS clock is read. The two payloads are each read in ONE `READ ONLY` transaction at `REPEATABLE
// READ`, so a redemption's eligible instruments and its other fields come from the same snapshot.
//
// ─── NO LEDGER ────────────────────────────────────────────────────────────────────────────────
//
// No statement in this file names a ledger table. A cash price is a fact the person or a mail stated,
// never compared with, matched to or copied from a ledger amount (that is 42e2c).

import type { PoolClient } from 'pg';
import db from './db';
import { createLogger } from './logger';
import type { LoyaltyResult, Queryable } from './loyaltyStore';
import { maskMemberNumber } from './domain/loyalty';
import { COUNTED_SQL } from './loyaltyBookingStore';
import {
  LOYALTY_MASK_BULLETS,
  LOYALTY_REDEMPTIONS_MAX,
  type LoyaltyCashPriceSource,
  type LoyaltyElite,
  type LoyaltyEliteProgress,
  type LoyaltyEliteTarget,
  type LoyaltyErrorCode,
  type LoyaltyRedemption,
  type LoyaltyRedemptionPatchRequest,
  type LoyaltyRedemptions,
} from '@b8/contracts/loyalty';

const log = createLogger('loyalty-redemptions');

const refuse = (code: LoyaltyErrorCode, message?: string): { ok: false; code: LoyaltyErrorCode; message?: string } => {
  log.warn('loyalty redemption request refused', { code });
  return { ok: false, code, message };
};

/** The fixed sentences a refusal answers. None echoes what was sent. */
const NOT_LISTED = 'This redemption cannot be edited while its booking is cancelled or not paid with points.';
const NOT_ELIGIBLE = 'That certificate or credit cannot be marked as having paid for this booking.';
const NOT_HOTEL = 'An elite target can only be set on a hotel membership.';

async function rollback(client: PoolClient): Promise<void> {
  try {
    await client.query('ROLLBACK');
  } catch {
    log.warn('loyalty redemptions rollback failed', { code: 'store_failed' });
  }
}

// ─── The two rules, as SQL ─────────────────────────────────────────────────────────────────────

/**
 * Whether the redemption aliased `r` is LISTED now (SPEC.md D2). A stay's: its stay is an award and
 * booked. A flight booking's: some leg of its program and code is an award (in any state; a mixed
 * booking counts, D1), and some leg of it is booked. Neither half is ever true for the other kind,
 * because a row holds exactly one reference.
 */
const listedSql = (r: string) => `(
  EXISTS (SELECT 1 FROM loyalty_stays ls WHERE ls.id = ${r}.stay_id AND ls.award IS TRUE AND ls.state = 'booked')
  OR (EXISTS (SELECT 1 FROM loyalty_segments la WHERE la.program_id = ${r}.program_id AND la.confirmation_code = ${r}.confirmation_code AND la.award IS TRUE)
      AND EXISTS (SELECT 1 FROM loyalty_segments lb WHERE lb.program_id = ${r}.program_id AND lb.confirmation_code = ${r}.confirmation_code AND lb.state = 'booked'))
)`;

/**
 * Whether the instrument aliased `i` may be tapped for the redemption whose id, membership and kind
 * are the SQL expressions given (SPEC.md D5, all six rules): the same membership; unused; a kind that
 * fits (a companion fare never pays for a stay, a free night never for a flight); not expired; issued;
 * and not linked to a DIFFERENT redemption that is listed. An instrument held by a redemption that is
 * no longer listed may be tapped elsewhere once its `used_on` is clear, and the link then moves.
 */
const eligibleSql = (i: string, id: string, membership: string, kind: string) => `(
  ${i}.membership_id = ${membership}
  AND ${i}.used_on IS NULL
  AND ((${kind} = 'stay' AND ${i}.kind <> 'companion_fare') OR (${kind} = 'flight' AND ${i}.kind <> 'free_night'))
  AND (${i}.expires_on IS NULL OR ${i}.expires_on >= CURRENT_DATE)
  AND (${i}.issued_on IS NULL OR ${i}.issued_on <= CURRENT_DATE)
  AND NOT EXISTS (SELECT 1 FROM loyalty_redemptions ho WHERE ho.instrument_id = ${i}.id AND ho.id <> ${id} AND ${listedSql('ho')})
)`;

// ─── Reading entries ───────────────────────────────────────────────────────────────────────────

interface EntryRow {
  id: number;
  kind: 'stay' | 'flight';
  membershipId: number;
  programId: number;
  code: string;
  cashPrice: string | null;
  cashPriceSource: LoyaltyCashPriceSource | null;
  instrumentId: number | null;
  eligibleInstrumentIds: number[];
  property: string | null;
  checkIn: string | null;
  checkOut: string | null;
  flightDate: string | null;
  origin: string | null;
  destination: string | null;
}

/**
 * Listed redemptions with what their entry shows, newest first. The booking's facts come from ONE
 * lateral row: the stay itself, or the flight booking's EARLIEST BOOKED leg (by date, then id), which
 * also gives the membership a flight booking is shown under (a cancelled leg never dates or describes
 * it). `LIMIT 1` there is what keeps a code with many legs to one entry. `$1` is an id to read alone,
 * or null for the list; `$2` the row limit.
 */
const ENTRIES_SQL = `
  SELECT r.id, CASE WHEN r.stay_id IS NULL THEN 'flight' ELSE 'stay' END AS kind,
         b.membership_id AS "membershipId", b.program_id AS "programId", b.code,
         r.cash_price::text AS "cashPrice", r.cash_price_source AS "cashPriceSource", r.instrument_id AS "instrumentId",
         ARRAY(SELECT i.id FROM loyalty_instruments i
                WHERE ${eligibleSql('i', 'r.id', 'b.membership_id', "CASE WHEN r.stay_id IS NULL THEN 'flight' ELSE 'stay' END")}
                ORDER BY i.id) AS "eligibleInstrumentIds",
         b.property, b.check_in AS "checkIn", b.check_out AS "checkOut",
         b.flight_date AS "flightDate", b.origin, b.destination
    FROM loyalty_redemptions r
    CROSS JOIN LATERAL (
      SELECT s.membership_id, s.program_id, s.confirmation_code AS code, s.property,
             s.check_in::text AS check_in, s.check_out::text AS check_out,
             NULL::text AS flight_date, NULL::text AS origin, NULL::text AS destination, s.check_in AS sort_date
        FROM loyalty_stays s WHERE s.id = r.stay_id
      UNION ALL
      (SELECT g.membership_id, g.program_id, g.confirmation_code, NULL::text, NULL::text, NULL::text,
              g.flight_date::text, g.origin, g.destination, g.flight_date
         FROM loyalty_segments g
        WHERE g.program_id = r.program_id AND g.confirmation_code = r.confirmation_code AND g.state = 'booked'
        ORDER BY g.flight_date, g.id
        LIMIT 1)
    ) b
   WHERE ${listedSql('r')}
     AND ($1::int IS NULL OR r.id = $1::int)
   ORDER BY b.sort_date DESC, r.id DESC
   LIMIT $2`;

/** An entry as every payload and route answer shows it: the code masked, the booking's facts by kind. */
function entryFrom(row: EntryRow): LoyaltyRedemption {
  const common = {
    id: row.id,
    membershipId: row.membershipId,
    programId: row.programId,
    maskedCode: maskMemberNumber(row.code) ?? LOYALTY_MASK_BULLETS,
    cashPrice: row.cashPrice,
    cashPriceSource: row.cashPriceSource,
    instrumentId: row.instrumentId,
    eligibleInstrumentIds: row.eligibleInstrumentIds,
  };
  if (row.kind === 'stay') {
    return { kind: 'stay', ...common, property: row.property, checkIn: row.checkIn as string, checkOut: row.checkOut as string };
  }
  return { kind: 'flight', ...common, flightDate: row.flightDate as string, origin: row.origin as string, destination: row.destination as string };
}

/** One listed redemption as its routes answer it, or null when it is not listed. */
async function entryOf(q: Queryable, id: number): Promise<LoyaltyRedemption | null> {
  const row = (await q.query<EntryRow>(ENTRIES_SQL, [id, 1])).rows[0];
  return row ? entryFrom(row) : null;
}

/** Runs `read` in one read-only REPEATABLE READ snapshot on the pool, or directly on a caller's handle. */
async function snapshot<T>(q: Queryable, read: (h: Queryable) => Promise<T>): Promise<T> {
  if (q !== db) return read(q);
  const client = await db.connect();
  try {
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const value = await read(client);
    await client.query('COMMIT');
    return value;
  } catch (err) {
    await rollback(client);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * The redemptions payload for the `Redemptions` section (SPEC.md D2): the newest
 * `LOYALTY_REDEMPTIONS_MAX` listed redemptions of every year, and `hasMore` exactly when one more
 * exists. One row past the cap is read to know that, and is never returned.
 */
export async function loadRedemptions(q: Queryable = db): Promise<LoyaltyRedemptions> {
  return snapshot(q, async (h) => {
    const rows = (await h.query<EntryRow>(ENTRIES_SQL, [null, LOYALTY_REDEMPTIONS_MAX + 1])).rows;
    return { redemptions: rows.slice(0, LOYALTY_REDEMPTIONS_MAX).map(entryFrom), hasMore: rows.length > LOYALTY_REDEMPTIONS_MAX };
  });
}

/**
 * Where a redemption stands for the screenshot read route, which must refuse before it pulls a body:
 * `missing` (404), `unlisted` (400) or `listed`.
 */
export async function redemptionStanding(id: number, q: Queryable = db): Promise<'missing' | 'unlisted' | 'listed'> {
  const r = await q.query<{ listed: boolean }>(`SELECT ${listedSql('r')} AS listed FROM loyalty_redemptions r WHERE r.id = $1`, [id]);
  if (r.rows.length === 0) return 'missing';
  return r.rows[0].listed ? 'listed' : 'unlisted';
}

// ─── Writing a redemption ──────────────────────────────────────────────────────────────────────

/** Raised inside a write's transaction to roll it back and answer with a refusal. */
class Refusal extends Error {
  constructor(readonly code: LoyaltyErrorCode, readonly sentence?: string) { super('refused'); }
}

/**
 * Runs one redemption write in one transaction with the redemption's row locked, after the two checks
 * every write makes: it exists (else 404) and it is listed (else 400; a cancelled or no-longer-award
 * booking's redemption is not edited, D7). Answers the redemption as the payload shows it. A unique
 * violation (two taps linking one instrument to two redemptions at once) is the loser's 400.
 */
async function writeRedemption(id: number, apply: (client: PoolClient, held: number | null) => Promise<void>): Promise<LoyaltyResult<LoyaltyRedemption>> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const row = (await client.query<{ instrumentId: number | null; listed: boolean }>(
      `SELECT r.instrument_id AS "instrumentId", ${listedSql('r')} AS listed FROM loyalty_redemptions r WHERE r.id = $1 FOR UPDATE OF r`,
      [id]
    )).rows[0];
    if (!row) throw new Refusal('NOT_FOUND');
    if (!row.listed) throw new Refusal('INVALID_INPUT', NOT_LISTED);
    await apply(client, row.instrumentId);
    const entry = await entryOf(client, id);
    // Listed a moment ago under the lock; a booking changed in between by another writer is refused.
    if (entry === null) throw new Refusal('INVALID_INPUT', NOT_LISTED);
    await client.query('COMMIT');
    log.info('loyalty redemption saved', { code: 'ok' });
    return { ok: true, value: entry };
  } catch (err) {
    await rollback(client);
    if (err instanceof Refusal) return refuse(err.code, err.sentence);
    if ((err as { code?: unknown }).code === '23505') return refuse('INVALID_INPUT', NOT_ELIGIBLE);
    throw err;
  } finally {
    client.release();
  }
}

/** Clears the link a redemption holds and that instrument's `used_on`, and touches no other instrument. */
async function release(client: PoolClient, id: number, held: number): Promise<void> {
  await client.query('UPDATE loyalty_redemptions SET instrument_id = NULL, updated_at = NOW() WHERE id = $1', [id]);
  await client.query('UPDATE loyalty_instruments SET used_on = NULL WHERE id = $1', [held]);
}

/**
 * Links `instrumentId` to redemption `id` after checking D5's rules against it under its row lock.
 * The lock comes first and the check is a separate statement, so of two simultaneous taps on one
 * instrument the second checks after the first committed, sees `used_on` set and is refused. An
 * instrument still held by a redemption that is no longer listed is moved (the guardian's reading of
 * the UNIQUE link): that holder's link is cleared before this one is set.
 */
async function link(client: PoolClient, id: number, held: number | null, instrumentId: number): Promise<void> {
  const locked = await client.query('SELECT 1 FROM loyalty_instruments WHERE id = $1 FOR UPDATE', [instrumentId]);
  if (locked.rows.length === 0) throw new Refusal('INVALID_INPUT', NOT_ELIGIBLE);
  const eligible = await client.query(
    `SELECT 1 FROM loyalty_instruments i, loyalty_redemptions r
      CROSS JOIN LATERAL (
        SELECT s.membership_id FROM loyalty_stays s WHERE s.id = r.stay_id
        UNION ALL
        (SELECT g.membership_id FROM loyalty_segments g
          WHERE g.program_id = r.program_id AND g.confirmation_code = r.confirmation_code AND g.state = 'booked'
          ORDER BY g.flight_date, g.id LIMIT 1)
      ) b
      WHERE i.id = $1 AND r.id = $2
        AND ${eligibleSql('i', 'r.id', 'b.membership_id', "CASE WHEN r.stay_id IS NULL THEN 'flight' ELSE 'stay' END")}`,
    [instrumentId, id]
  );
  if (eligible.rows.length === 0) throw new Refusal('INVALID_INPUT', NOT_ELIGIBLE);
  if (held !== null) await release(client, id, held);
  await client.query('UPDATE loyalty_redemptions SET instrument_id = NULL, updated_at = NOW() WHERE instrument_id = $1 AND id <> $2', [instrumentId, id]);
  await client.query('UPDATE loyalty_redemptions SET instrument_id = $2, updated_at = NOW() WHERE id = $1', [id, instrumentId]);
  await client.query('UPDATE loyalty_instruments SET used_on = CURRENT_DATE WHERE id = $1', [instrumentId]);
}

/** Sets or clears the price. A set price always carries the source the caller names, never the body's. */
async function setPrice(client: PoolClient, id: number, price: string | null, source: LoyaltyCashPriceSource): Promise<void> {
  await client.query(
    `UPDATE loyalty_redemptions SET cash_price = $2::text::numeric, cash_price_source = CASE WHEN $2::text IS NULL THEN NULL ELSE $3::text END, updated_at = NOW()
      WHERE id = $1`,
    [id, price, source]
  );
}

/**
 * `PATCH /api/v1/loyalty/redemptions/[id]` (SPEC.md D7): the price (stored with source `typed`, or
 * cleared with its source) and the instrument link, both in ONE transaction, so a refused instrument
 * leaves the price exactly as it was. Naming the instrument already held changes nothing, its
 * `used_on` included.
 */
export async function patchRedemption(id: number, body: LoyaltyRedemptionPatchRequest): Promise<LoyaltyResult<LoyaltyRedemption>> {
  return writeRedemption(id, async (client, held) => {
    if (body.instrumentId !== undefined) {
      if (body.instrumentId === null) {
        if (held !== null) await release(client, id, held);
      } else if (body.instrumentId !== held) {
        await link(client, id, held, body.instrumentId);
      }
    }
    if (body.cashPrice !== undefined) await setPrice(client, id, body.cashPrice, 'typed');
  });
}

/**
 * `POST /api/v1/loyalty/redemptions/[id]/screenshot/confirm` (SPEC.md D12): the confirmed price,
 * stored with source `screenshot`, replacing whatever price was there. Never reads an image.
 */
export async function confirmScreenshotPrice(id: number, cashPrice: string): Promise<LoyaltyResult<LoyaltyRedemption>> {
  return writeRedemption(id, (client) => setPrice(client, id, cashPrice, 'screenshot'));
}

// ─── The mail passes' price (SPEC.md D11) ──────────────────────────────────────────────────────

/**
 * Fills an EMPTY price of a stay's redemption with a printed price, source `email`, inside the pass's
 * own transaction, right after it applied a booked mail to the stay. It writes only when the stay is,
 * after that apply, an award booked stay, and only into an empty price (`cash_price IS NULL` in the
 * same statement, so two runs cannot both fill it): a later mail never moves a price the person, a
 * screenshot or an earlier mail set. Returns whether it wrote.
 */
export async function fillMailPriceForStay(client: Queryable, stayId: number, cashPrice: string): Promise<boolean> {
  const r = await client.query(
    `UPDATE loyalty_redemptions r SET cash_price = $2::numeric, cash_price_source = 'email', updated_at = NOW()
      WHERE r.stay_id = $1 AND r.cash_price IS NULL AND ${listedSql('r')}`,
    [stayId, cashPrice]
  );
  return (r.rowCount ?? 0) === 1;
}

/** The same for a flight booking's redemption, after the flight pass applied a booked mail to its code. */
export async function fillMailPriceForFlight(client: Queryable, programId: number, code: string, cashPrice: string): Promise<boolean> {
  const r = await client.query(
    `UPDATE loyalty_redemptions r SET cash_price = $3::numeric, cash_price_source = 'email', updated_at = NOW()
      WHERE r.program_id = $1 AND r.confirmation_code = $2 AND r.cash_price IS NULL AND ${listedSql('r')}`,
    [programId, code, cashPrice]
  );
  return (r.rowCount ?? 0) === 1;
}

// ─── Elite progress (SPEC.md D13) ──────────────────────────────────────────────────────────────

/**
 * `PUT /api/v1/loyalty/elite-targets/[id]`: the target for one hotel membership, stored with the
 * calendar year of CURRENT_DATE, replacing any earlier one; null deletes it (no target is no row).
 * The membership is locked first. Its program must be a hotel's (the route's rule: the schema cannot
 * enforce it without altering an existing table).
 */
export async function setEliteTarget(membershipId: number, nights: number | null): Promise<LoyaltyResult<LoyaltyEliteTarget>> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const membership = (await client.query<{ kind: string }>(
      `SELECT p.kind FROM loyalty_memberships ms JOIN loyalty_programs p ON p.id = ms.program_id WHERE ms.id = $1 FOR UPDATE OF ms`,
      [membershipId]
    )).rows[0];
    if (!membership) throw new Refusal('NOT_FOUND');
    if (membership.kind !== 'hotel') throw new Refusal('INVALID_INPUT', NOT_HOTEL);
    if (nights === null) {
      await client.query('DELETE FROM loyalty_elite_targets WHERE membership_id = $1', [membershipId]);
    } else {
      await client.query(
        `INSERT INTO loyalty_elite_targets (membership_id, target_nights, stated_year)
         VALUES ($1, $2, EXTRACT(YEAR FROM CURRENT_DATE)::int)
         ON CONFLICT (membership_id) DO UPDATE
           SET target_nights = EXCLUDED.target_nights, stated_year = EXCLUDED.stated_year, updated_at = NOW()`,
        [membershipId, nights]
      );
    }
    await client.query('COMMIT');
    log.info('loyalty elite target saved', { code: 'ok' });
    return { ok: true, value: { membershipId, nights } };
  } catch (err) {
    await rollback(client);
    if (err instanceof Refusal) return refuse(err.code, err.sentence);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * The elite payload for the `Elite progress` section: one entry per hotel membership whose target was
 * stated in the current calendar year, ascending. `nightsThisYear` is 42e1's counted figure, by the
 * very rule its loader uses (`COUNTED_SQL`); the sum over nothing is SQL's NULL and stays null, never
 * zero. A target of an earlier year is not progress and is simply not selected: it stays stored.
 */
export async function loadElite(q: Queryable = db): Promise<LoyaltyElite> {
  return snapshot(q, async (h) => {
    const rows = await h.query<LoyaltyEliteProgress>(
      `SELECT t.membership_id AS "membershipId", t.target_nights::int AS "targetNights",
              (SELECT sum(s.nights) FROM loyalty_stays s WHERE s.membership_id = t.membership_id AND ${COUNTED_SQL})::int AS "nightsThisYear"
         FROM loyalty_elite_targets t
        WHERE t.stated_year = EXTRACT(YEAR FROM CURRENT_DATE)::int
          AND EXISTS (SELECT 1 FROM loyalty_memberships ms JOIN loyalty_programs p ON p.id = ms.program_id
                       WHERE ms.id = t.membership_id AND p.kind = 'hotel')
        ORDER BY t.membership_id`
    );
    return { progress: rows.rows };
  });
}
