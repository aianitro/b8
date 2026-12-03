// Expiry alerts (P8-42g) — the pure rules the `Expiry watch` section, the dashboard card and the daily
// push step share: which lead thresholds a finding has crossed, the words a finding is shown with, and
// which crossed thresholds each recipient has not yet been told about. No database, no `next/*`, no
// clock: every day count arrives already computed by Postgres (SPEC.md D1), and nothing here reads a
// date of its own.
//
// ─── THRESHOLDS ARE CROSSED, NOT HIT ──────────────────────────────────────────────────────────
//
// The scheduler can skip a day (a sleeping machine skips a run), so "announce exactly thirty days
// before" would miss. A threshold is instead CROSSED once the day count is at or below it, and the
// notices table remembers which crossed thresholds each user has been told about (SPEC.md D5). So a
// finding first seen with five days left has crossed both lead thresholds at once, and both are
// announced in that one run.
//
// A missing certificate is past due rather than counting down: its day count is null, and it has one
// threshold of its own, crossed as soon as the finding exists. The notices table stores that
// threshold as 0 (its CHECK allows only 0 for that kind, and NULL would defeat the unique key), so
// the value lives here as a named local rather than as a contract export (SPEC.md A0.2; the contract
// lists its exports exactly).
//
// ─── ROUTING NEVER LOOKS AT THE HOLDER ────────────────────────────────────────────────────────
//
// `pendingThresholds` takes findings, recorded notices and the ACTIVE recipients' user ids, and
// nothing else: no household member and no owner flag is among its inputs, so it cannot route by
// either (SPEC.md D6, owner decision 4). Every finding is pending for every active recipient until a
// notice for that recipient says otherwise. A revoked user is simply not in the recipient list.

import { LOYALTY_FINDING_KINDS, LOYALTY_FINDING_LEAD_DAYS, type LoyaltyFinding, type LoyaltyFindingKind } from '@b8/contracts/loyalty';

/** The one threshold of a missing certificate, as the notices table stores it (its CHECK allows only this). */
export const CERTIFICATE_MISSING_THRESHOLD = 0;

/**
 * The lead thresholds a finding with `daysLeft` has crossed, largest first: none above thirty days,
 * the thirty-day one from thirty down to eight, both from seven down to zero. A null count (a
 * missing certificate) has crossed its single threshold.
 */
export function crossedLeadDays(daysLeft: number | null): number[] {
  if (daysLeft === null) return [CERTIFICATE_MISSING_THRESHOLD];
  return LOYALTY_FINDING_LEAD_DAYS.filter((t) => daysLeft <= t);
}

/** `today`, `in 1 day`, `in {n} days`: when a dated finding falls due. */
function whenText(daysLeft: number): string {
  if (daysLeft === 0) return 'today';
  if (daysLeft === 1) return 'in 1 day';
  return `in ${daysLeft} days`;
}

/**
 * THE WORDS OF A FINDING, written once so the section and the card say the same thing. Never the
 * instrument's description, a program or member name, a member number or an amount: the section
 * shows the description beside the phrase, and the names come from the overview at the call site.
 */
export function findingPhrase(f: Pick<LoyaltyFinding, 'kind' | 'daysLeft'>): string {
  switch (f.kind) {
    case 'instrument_expiry':
      return `a certificate or credit expires ${whenText(f.daysLeft ?? 0)}`;
    case 'inactivity':
      return `membership lapses ${whenText(f.daysLeft ?? 0)} without activity`;
    case 'certificate_missing':
      return 'the annual certificate has not arrived';
  }
}

/**
 * The id a notice names for a finding: the instrument for an instrument expiry, the membership for
 * the other two kinds. The kind is part of a notice's key because these two id spaces can collide.
 */
export const noticeSubject = (f: Pick<LoyaltyFinding, 'kind' | 'membershipId' | 'instrumentId'>): number =>
  f.kind === 'instrument_expiry' && f.instrumentId !== null ? f.instrumentId : f.membershipId;

/** One announced (or to-be-announced) threshold of one finding, without a recipient. */
export interface NoticeKey {
  kind: LoyaltyFindingKind;
  subjectId: number;
  /** `YYYY-MM-DD` text, as Postgres renders the finding's due date. */
  dueOn: string;
  threshold: number;
}

/** A recorded notice: a threshold of a finding that a recipient's ping already reached a device for. */
export interface RecordedNotice extends NoticeKey {
  recipientUserId: number;
}

const keyText = (k: NoticeKey) => `${k.kind}|${k.subjectId}|${k.dueOn}|${k.threshold}`;

/**
 * The crossed thresholds each ACTIVE recipient has no notice for, by recipient user id. A recipient
 * with nothing pending is absent, so the caller pings exactly the recipients in the answer, once
 * each, however many findings or thresholds they have. The due date is part of the key, so a finding
 * whose due date moved is a new key and a notice for the old date does not cover it. Notices for
 * anyone outside `recipients` (a revoked user, say) change nothing for anyone.
 */
export function pendingThresholds(
  findings: readonly LoyaltyFinding[],
  notices: readonly RecordedNotice[],
  recipients: readonly number[]
): Map<number, NoticeKey[]> {
  const crossed: NoticeKey[] = [];
  const seen = new Set<string>();
  for (const f of findings) {
    for (const threshold of crossedLeadDays(f.daysLeft)) {
      const key: NoticeKey = { kind: f.kind, subjectId: noticeSubject(f), dueOn: f.dueOn, threshold };
      // A finding is derived once per subject, but a duplicate in the input must still not become two
      // pending rows for one recipient.
      if (seen.has(keyText(key))) continue;
      seen.add(keyText(key));
      crossed.push(key);
    }
  }
  const told = new Set(notices.map((n) => `${n.recipientUserId}#${keyText(n)}`));
  const out = new Map<number, NoticeKey[]>();
  for (const userId of new Set(recipients)) {
    const pending = crossed.filter((k) => !told.has(`${userId}#${keyText(k)}`));
    if (pending.length > 0) out.set(userId, pending);
  }
  return out;
}

/** The kinds in the order ties are broken by (SPEC.md D1), which is the contract's own list order. */
export const FINDING_KIND_ORDER: readonly LoyaltyFindingKind[] = LOYALTY_FINDING_KINDS;
