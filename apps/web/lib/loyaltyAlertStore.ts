// Expiry alerts (P8-42g) — every statement the `Expiry watch` section, the dashboard card, the rule
// route and the daily push step make. ONE LOADER, `loadLoyaltyExpiry`, answers all of them; nothing
// about a finding is stored, so nothing here can go stale overnight (SPEC.md D1, D7).
//
// ─── THREE KINDS OF FINDING, ALL DERIVED AGAINST CURRENT_DATE ─────────────────────────────────
//
//   instrument_expiry   — an unused instrument whose expiry date is from today to sixty days ahead.
//                         Its kind does not matter, and neither does its membership's points: a
//                         certificate on an empty account still expires.
//   inactivity          — a membership of a program with a TYPED rule of N months, holding a positive
//                         current reading, whose last activity plus N months falls in the window.
//   certificate_missing — a linked card whose 42b fee watch says `overdue`. The watch is IMPORTED
//                         (`feeWatchesOf`, the one exported declaration of `loyaltyStore.ts`), never
//                         restated: its fee phrases, its refund rule and its gift exclusion exist once.
//
// Every day count is `due date - CURRENT_DATE` computed by Postgres, and a due date before today is
// not a finding at all (an expiry that has passed is a lapse, not a warning). The lapse date of an
// inactivity rule is Postgres's `date + make_interval(months => n)`, cast back to a date, so month
// ends fall wherever the calendar puts them and no JS clock or month-length guess is involved.
//
// ─── WHAT COUNTS AS ACTIVITY (SPEC.md D2) ─────────────────────────────────────────────────────
//
// The greatest of: a booked stay's check-out on or before today, a booked flight's date on or before
// today, a non-dismissed transfer side of the membership dated on or before today, and the EARLIER
// reading of the newest pair of consecutive readings whose figures differ. The first three are one
// aggregate per source in SQL (a MAX in a scalar subquery, never a JOIN, so two stays cannot repeat a
// membership). The fourth needs the readings in newest-wins order, and that order is the shared
// comparator's (`compareDatedObservations`), as is the current reading (`currentObservationByMembership`):
// a second ordering written here would be a second definition of "current" (domain/loyalty.ts says
// why). With none of the four but at least one reading, the earliest reading's as-of date stands in:
// the notice may then be late, never invented (stated limitation Q8).
//
// ─── THE LEDGER IS NOT READ HERE ──────────────────────────────────────────────────────────────
//
// The only ledger-derived fact is the fee watch's state, which reads through the gift read path as
// viewer null with held rows excluded for everyone, so this payload is the same for both users and
// every token. No statement in this file names a ledger table.
//
// ─── WHAT IS WRITTEN ──────────────────────────────────────────────────────────────────────────
//
// `loyalty_inactivity_rules` (the rule route) and `loyalty_alert_notices` (the daily step), and
// nothing else. A notice holds ids, dates and a whole number; no name, number or figure.

import db from './db';
import { feeWatchesOf, type LoyaltyResult } from './loyaltyStore';
import { currentObservationByMembership } from './domain/loyalty';
import { compareDatedObservations } from './domain/observations';
import { FINDING_KIND_ORDER, noticeSubject, type NoticeKey, type RecordedNotice } from './domain/loyaltyAlerts';
import {
  LOYALTY_FINDINGS_MAX,
  LOYALTY_FINDING_WINDOW_DAYS,
  type LoyaltyExpiry,
  type LoyaltyFinding,
  type LoyaltyInactivityRule,
  type LoyaltyInactivityRuleResult,
} from '@b8/contracts/loyalty';

/** A finding with the program's folded name, which the order needs and the payload never carries. */
type Ranked = LoyaltyFinding & { folded: string };

// ─── Instrument expiry ─────────────────────────────────────────────────────────────────────────

async function instrumentFindings(): Promise<Ranked[]> {
  // One instrument, one membership, one program: inner joins on primary keys, so no row repeats.
  const r = await db.query<Ranked>(
    `SELECT 'instrument_expiry' AS kind, m.program_id AS "programId", i.membership_id AS "membershipId",
            i.id AS "instrumentId", (i.expires_on - CURRENT_DATE) AS "daysLeft", i.expires_on::text AS "dueOn",
            NULL::text AS "lastActivityOn", i.description, lower(p.name) AS folded
       FROM loyalty_instruments i
       JOIN loyalty_memberships m ON m.id = i.membership_id
       JOIN loyalty_programs p ON p.id = m.program_id
      WHERE i.expires_on IS NOT NULL AND i.used_on IS NULL
        AND i.expires_on - CURRENT_DATE BETWEEN 0 AND $1::int`,
    [LOYALTY_FINDING_WINDOW_DAYS]
  );
  return r.rows;
}

// ─── Inactivity ────────────────────────────────────────────────────────────────────────────────

interface RuledMembership {
  membershipId: number;
  programId: number;
  months: number;
  folded: string;
  /** The latest stay, flight or transfer activity on or before today, or null. */
  movedOn: string | null;
}

interface Reading {
  membershipId: number;
  id: number;
  asOf: string;
  recordedAt: string;
  balance: string;
  unit: string;
}

/** The activity date of one membership's readings: the earlier reading of the latest change, or null. */
function changedOn(readings: Reading[]): string | null {
  const ordered = [...readings].sort(compareDatedObservations);
  let latest: string | null = null;
  for (let i = 1; i < ordered.length; i++) {
    const before = ordered[i - 1];
    const after = ordered[i];
    // Canonical text on both sides (the scale CHECK fixes the spelling), so text equality is value
    // equality. Activity is a balance change only (D2, amendment A1): a reading that keeps the same
    // digits but names a different unit is a relabel by whoever typed it, not points moving, so it
    // must not push the inactivity anchor forward.
    if (before.balance === after.balance) continue;
    if (latest === null || before.asOf > latest) latest = before.asOf;
  }
  return latest;
}

/** A reading's figure is positive: canonical decimal text, never negative (CHECK), with a non-zero digit. */
const positive = (figure: string) => /[1-9]/.test(figure);

async function inactivityFindings(): Promise<Ranked[]> {
  const ruled = await db.query<RuledMembership>(
    `SELECT m.id AS "membershipId", m.program_id AS "programId", r.months, lower(p.name) AS folded,
            GREATEST(
              (SELECT max(s.check_out) FROM loyalty_stays s
                WHERE s.membership_id = m.id AND s.state = 'booked' AND s.check_out <= CURRENT_DATE),
              (SELECT max(g.flight_date) FROM loyalty_segments g
                WHERE g.membership_id = m.id AND g.state = 'booked' AND g.flight_date <= CURRENT_DATE),
              (SELECT max(t.out_date) FROM loyalty_transfers t
                WHERE t.out_membership_id = m.id AND NOT t.dismissed AND t.out_date <= CURRENT_DATE),
              (SELECT max(t.in_date) FROM loyalty_transfers t
                WHERE t.in_membership_id = m.id AND NOT t.dismissed AND t.in_date <= CURRENT_DATE)
            )::text AS "movedOn"
       FROM loyalty_memberships m
       JOIN loyalty_inactivity_rules r ON r.program_id = m.program_id
       JOIN loyalty_programs p ON p.id = m.program_id`
  );
  if (ruled.rows.length === 0) return [];

  const readings = await db.query<Reading>(
    `SELECT membership_id AS "membershipId", id, as_of::text AS "asOf",
            to_char(recorded_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') AS "recordedAt",
            balance::text AS balance, unit
       FROM loyalty_observations
      WHERE membership_id = ANY($1::int[])`,
    [ruled.rows.map((m) => m.membershipId)]
  );
  const current = currentObservationByMembership(readings.rows);
  const readingsOf = new Map<number, Reading[]>();
  for (const r of readings.rows) readingsOf.set(r.membershipId, [...(readingsOf.get(r.membershipId) ?? []), r]);

  // The anchor per membership, decided here from dates as `YYYY-MM-DD` text (which orders as the
  // dates do); the lapse date and the day count are left to Postgres below.
  const anchored: { m: RuledMembership; anchor: string }[] = [];
  for (const m of ruled.rows) {
    const now = current.get(m.membershipId);
    // No reading, or a zero reading: nothing to lapse, never a finding (Q9).
    if (now === undefined || !positive(now.balance)) continue;
    const own = readingsOf.get(m.membershipId) ?? [];
    const candidates = [m.movedOn, changedOn(own)].filter((d): d is string => d !== null);
    const anchor = candidates.length > 0
      ? candidates.reduce((a, b) => (b > a ? b : a))
      : own.map((r) => r.asOf).reduce((a, b) => (b < a ? b : a));
    anchored.push({ m, anchor });
  }
  if (anchored.length === 0) return [];

  const due = await db.query<{ i: number; dueOn: string; daysLeft: number }>(
    `SELECT x.i, x.due::text AS "dueOn", (x.due - CURRENT_DATE) AS "daysLeft"
       FROM (SELECT u.i, (u.anchor + make_interval(months => u.months))::date AS due
               FROM unnest($1::int[], $2::date[], $3::int[]) AS u(i, anchor, months)) x
      WHERE x.due - CURRENT_DATE BETWEEN 0 AND $4::int`,
    [anchored.map((_, i) => i), anchored.map((a) => a.anchor), anchored.map((a) => a.m.months), LOYALTY_FINDING_WINDOW_DAYS]
  );
  return due.rows.map((d) => {
    const { m, anchor } = anchored[d.i];
    return {
      kind: 'inactivity' as const, programId: m.programId, membershipId: m.membershipId, instrumentId: null,
      daysLeft: d.daysLeft, dueOn: d.dueOn, lastActivityOn: anchor, description: null, folded: m.folded,
    };
  });
}

// ─── Missing certificate ───────────────────────────────────────────────────────────────────────

async function certificateFindings(): Promise<Ranked[]> {
  const watches = await feeWatchesOf(db, null);
  const overdue = [...watches].filter(([, w]) => w.state === 'overdue' && w.expectedBy !== null);
  if (overdue.length === 0) return [];
  const programs = await db.query<{ id: number; programId: number; folded: string }>(
    `SELECT m.id, m.program_id AS "programId", lower(p.name) AS folded
       FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id
      WHERE m.id = ANY($1::int[])`,
    [overdue.map(([id]) => id)]
  );
  const of = new Map(programs.rows.map((r) => [r.id, r]));
  return overdue.flatMap(([membershipId, w]) => {
    const p = of.get(membershipId);
    if (p === undefined || w.expectedBy === null) return [];
    return [{
      kind: 'certificate_missing' as const, programId: p.programId, membershipId, instrumentId: null,
      daysLeft: null, dueOn: w.expectedBy, lastActivityOn: null, description: null, folded: p.folded,
    }];
  });
}

// ─── The list ──────────────────────────────────────────────────────────────────────────────────

/**
 * SPEC.md D1's order: dated findings by days left, then missing certificates by expected-by date;
 * ties by kind, program name folded to lower case, then subject id. Total, so two loads never differ.
 */
function byUrgency(a: Ranked, b: Ranked): number {
  if ((a.daysLeft === null) !== (b.daysLeft === null)) return a.daysLeft === null ? 1 : -1;
  if (a.daysLeft !== null && b.daysLeft !== null && a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
  if (a.daysLeft === null && a.dueOn !== b.dueOn) return a.dueOn < b.dueOn ? -1 : 1;
  const kind = FINDING_KIND_ORDER.indexOf(a.kind) - FINDING_KIND_ORDER.indexOf(b.kind);
  if (kind !== 0) return kind;
  if (a.folded !== b.folded) return a.folded < b.folded ? -1 : 1;
  return noticeSubject(a) - noticeSubject(b);
}

/**
 * EVERY current finding, in order and uncapped. The daily step reads this rather than the capped
 * payload, so a finding past the fiftieth is still announced, and so notice retention never mistakes
 * a live finding past the cap for a gone one (A0: retention would otherwise re-arm it every day).
 * The surfaces read `loadLoyaltyExpiry`, which is this list cut to the cap.
 */
export async function deriveLoyaltyFindings(): Promise<LoyaltyFinding[]> {
  const [instruments, inactivity, certificates] = await Promise.all([instrumentFindings(), inactivityFindings(), certificateFindings()]);
  return [...instruments, ...inactivity, ...certificates]
    .sort(byUrgency)
    .map((f) => ({
      kind: f.kind, programId: f.programId, membershipId: f.membershipId, instrumentId: f.instrumentId,
      daysLeft: f.daysLeft, dueOn: f.dueOn, lastActivityOn: f.lastActivityOn, description: f.description,
    }));
}

/** The typed rules, one per program that has one, by program id. */
async function rulesOf(): Promise<LoyaltyInactivityRule[]> {
  const r = await db.query<LoyaltyInactivityRule>(
    'SELECT program_id AS "programId", months FROM loyalty_inactivity_rules ORDER BY program_id'
  );
  return r.rows;
}

/**
 * THE EXPIRY PAYLOAD: the soonest findings (at most the cap), whether more exist, and the typed
 * rules. No viewer: the answer is the same for everyone. Empty is `{ findings: [], hasMore: false,
 * rules: [] }`.
 */
export async function loadLoyaltyExpiry(): Promise<LoyaltyExpiry> {
  const [findings, rules] = await Promise.all([deriveLoyaltyFindings(), rulesOf()]);
  return { findings: findings.slice(0, LOYALTY_FINDINGS_MAX), hasMore: findings.length > LOYALTY_FINDINGS_MAX, rules };
}

// ─── The rule route ────────────────────────────────────────────────────────────────────────────

/**
 * Sets, replaces or (with null) clears the program's rule. The program is checked first (404); a
 * program deleted between that check and the upsert fails the insert's foreign key (23503), which is
 * the same 404 and never a 500. Two simultaneous saves end as one row: the upsert's key is the
 * program, and the later write wins.
 */
export async function saveInactivityRule(programId: number, months: number | null): Promise<LoyaltyResult<LoyaltyInactivityRuleResult>> {
  const known = await db.query('SELECT 1 FROM loyalty_programs WHERE id = $1', [programId]);
  if (known.rows.length === 0) return { ok: false, code: 'NOT_FOUND' };
  if (months === null) {
    await db.query('DELETE FROM loyalty_inactivity_rules WHERE program_id = $1', [programId]);
    return { ok: true, value: { rule: { programId, months: null } } };
  }
  try {
    const r = await db.query<{ months: number }>(
      `INSERT INTO loyalty_inactivity_rules (program_id, months) VALUES ($1, $2)
       ON CONFLICT (program_id) DO UPDATE SET months = EXCLUDED.months, updated_on = CURRENT_DATE
       RETURNING months`,
      [programId, months]
    );
    return { ok: true, value: { rule: { programId, months: r.rows[0].months } } };
  } catch (err) {
    if ((err as { code?: string })?.code === '23503') return { ok: false, code: 'NOT_FOUND' };
    throw err;
  }
}

// ─── The daily step's reads and writes ─────────────────────────────────────────────────────────

/** Every b8 user who is not revoked, by id. A revoked user is never a recipient. */
export async function activeRecipients(): Promise<number[]> {
  const r = await db.query<{ id: number }>('SELECT id FROM users WHERE revoked_at IS NULL ORDER BY id');
  return r.rows.map((u) => u.id);
}

/** Every recorded notice. The table is small: a few rows per finding and recipient, purged by date. */
export async function recordedNotices(): Promise<RecordedNotice[]> {
  const r = await db.query<RecordedNotice>(
    `SELECT kind, subject_id AS "subjectId", due_on::text AS "dueOn", threshold, recipient_user_id AS "recipientUserId"
       FROM loyalty_alert_notices`
  );
  return r.rows;
}

/**
 * Records that `pending` reached `userId`. Called only after that user's ping reached a device. A
 * key already present (a racing run) is skipped by the unique key, never doubled and never an error.
 */
export async function recordNotices(userId: number, pending: readonly NoticeKey[]): Promise<number> {
  if (pending.length === 0) return 0;
  const r = await db.query(
    `INSERT INTO loyalty_alert_notices (kind, subject_id, due_on, threshold, recipient_user_id)
     SELECT u.kind, u.subject_id, u.due_on, u.threshold, $5::int
       FROM unnest($1::text[], $2::int[], $3::date[], $4::int[]) AS u(kind, subject_id, due_on, threshold)
     ON CONFLICT ON CONSTRAINT loyalty_alert_notices_once_key DO NOTHING`,
    [pending.map((p) => p.kind), pending.map((p) => p.subjectId), pending.map((p) => p.dueOn), pending.map((p) => p.threshold), userId]
  );
  return r.rowCount ?? 0;
}

/**
 * RETENTION (SPEC.md D5 as amended by A0): a notice is removed once its due date is more than thirty
 * days past AND no current finding has its kind, subject and due date. A missing certificate's due
 * date is already past while the finding lives, so date alone would delete its notice and re-announce
 * it every day; a live finding's notice is therefore kept however old.
 */
export async function purgeNotices(live: readonly LoyaltyFinding[]): Promise<number> {
  const r = await db.query(
    `DELETE FROM loyalty_alert_notices n
      WHERE n.due_on < CURRENT_DATE - 30
        AND NOT EXISTS (SELECT 1 FROM unnest($1::text[], $2::int[], $3::date[]) AS f(kind, subject_id, due_on)
                         WHERE f.kind = n.kind AND f.subject_id = n.subject_id AND f.due_on = n.due_on)`,
    [live.map((f) => f.kind), live.map((f) => noticeSubject(f)), live.map((f) => f.dueOn)]
  );
  return r.rowCount ?? 0;
}
