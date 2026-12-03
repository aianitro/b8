// P8-42g — the pure rules of the expiry alerts (SPEC.md T42g-U1, T42g-U2): which lead thresholds a
// finding has crossed, the words a finding is shown with, and which crossed thresholds each active
// recipient has not yet been told about. No database, no clock and no network.
//
// Every export is read through a namespace import and asserted defined first, so a missing export is
// an assertion failure here rather than a load error. Every id, date and description is fabricated.

import { describe, expect, it } from 'vitest';
import type { LoyaltyFinding } from '@b8/contracts/loyalty';
import * as alerts from './loyaltyAlerts';

const fn = <K extends keyof typeof alerts>(name: K): (typeof alerts)[K] => {
  expect(alerts[name], `${name} is exported`).toBeDefined();
  return alerts[name];
};

const instrument = (id: number, daysLeft: number, dueOn = '2026-05-01'): LoyaltyFinding => ({
  kind: 'instrument_expiry', programId: 1, membershipId: 10, instrumentId: id, daysLeft, dueOn, lastActivityOn: null, description: 'ZQ42G night',
});
const lapse = (membershipId: number, daysLeft: number, dueOn = '2026-06-01'): LoyaltyFinding => ({
  kind: 'inactivity', programId: 2, membershipId, instrumentId: null, daysLeft, dueOn, lastActivityOn: '2024-06-01', description: null,
});
const missing = (membershipId: number, dueOn = '2026-01-15'): LoyaltyFinding => ({
  kind: 'certificate_missing', programId: 3, membershipId, instrumentId: null, daysLeft: null, dueOn, lastActivityOn: null, description: null,
});

describe('P8-42g pure rules', () => {
  it('T42g-U1: crossed lead thresholds by day count, and the three phrases with their day words', () => {
    const crossed = fn('crossedLeadDays');
    expect(crossed(61)).toEqual([]);
    expect(crossed(45)).toEqual([]);
    expect(crossed(31)).toEqual([]);
    expect(crossed(30)).toEqual([30]);
    expect(crossed(8)).toEqual([30]);
    expect(crossed(7)).toEqual([30, 7]);
    expect(crossed(0)).toEqual([30, 7]);
    // A missing certificate: one threshold, stored as 0 (the notices table's CHECK for that kind).
    expect(fn('CERTIFICATE_MISSING_THRESHOLD')).toBe(0);
    expect(crossed(null)).toEqual([0]);

    const phrase = fn('findingPhrase');
    expect(phrase({ kind: 'instrument_expiry', daysLeft: 0 })).toBe('a certificate or credit expires today');
    expect(phrase({ kind: 'instrument_expiry', daysLeft: 1 })).toBe('a certificate or credit expires in 1 day');
    expect(phrase({ kind: 'instrument_expiry', daysLeft: 2 })).toBe('a certificate or credit expires in 2 days');
    expect(phrase({ kind: 'instrument_expiry', daysLeft: 30 })).toBe('a certificate or credit expires in 30 days');
    expect(phrase({ kind: 'inactivity', daysLeft: 0 })).toBe('membership lapses today without activity');
    expect(phrase({ kind: 'inactivity', daysLeft: 1 })).toBe('membership lapses in 1 day without activity');
    expect(phrase({ kind: 'inactivity', daysLeft: 2 })).toBe('membership lapses in 2 days without activity');
    expect(phrase({ kind: 'inactivity', daysLeft: 30 })).toBe('membership lapses in 30 days without activity');
    expect(phrase({ kind: 'certificate_missing', daysLeft: null })).toBe('the annual certificate has not arrived');

    // A phrase takes the whole finding and still carries no description, name or longer digit run.
    for (const f of [instrument(4, 30), lapse(10, 30), missing(10)]) {
      const text = phrase(f);
      expect(text).not.toContain('ZQ42G');
      expect(text).not.toMatch(/[0-9]{3,}/);
      expect(text).not.toContain(f.dueOn);
    }
    // Pure: the same input gives the same answer, and the input is not changed.
    const f = instrument(4, 7);
    const before = JSON.stringify(f);
    expect(phrase(f)).toBe(phrase(f));
    expect(JSON.stringify(f)).toBe(before);
  });

  it('T42g-U2: pending thresholds per active recipient, per due date, never routed by holder', () => {
    const pending = fn('pendingThresholds');
    const subject = fn('noticeSubject');
    const ONE = 3;
    const TWO = 4;
    const REVOKED = 5;
    const f = instrument(40, 5, '2026-05-01');
    expect(subject(f)).toBe(40);
    expect(subject(lapse(11, 5))).toBe(11);
    expect(subject(missing(12))).toBe(12);

    // Two active recipients and no notices: every crossed threshold is pending for both.
    const both = pending([f], [], [ONE, TWO]);
    const key = (threshold: number) => ({ kind: 'instrument_expiry' as const, subjectId: 40, dueOn: '2026-05-01', threshold });
    expect([...both.keys()].sort()).toEqual([ONE, TWO]);
    expect(both.get(ONE)).toEqual([key(30), key(7)]);
    expect(both.get(TWO)).toEqual([key(30), key(7)]);

    // A notice for recipient one leaves that threshold pending for recipient two only.
    const told = [{ ...key(30), recipientUserId: ONE } as const];
    const after = pending([f], told, [ONE, TWO]);
    expect(after.get(ONE)).toEqual([key(7)]);
    expect(after.get(TWO)).toEqual([key(30), key(7)]);
    const all = [{ ...key(30), recipientUserId: ONE }, { ...key(7), recipientUserId: ONE }] as const;
    expect(pending([f], all, [ONE, TWO]).has(ONE)).toBe(false);

    // A revoked user is not in the recipient list, so is never given anything; a notice of theirs
    // changes nothing for the others.
    const revokedNotice = [{ ...key(30), recipientUserId: REVOKED }, { ...key(7), recipientUserId: REVOKED }] as const;
    const withRevoked = pending([f], revokedNotice, [ONE, TWO]);
    expect(withRevoked.has(REVOKED)).toBe(false);
    expect(withRevoked.get(ONE)).toEqual([key(30), key(7)]);
    expect(withRevoked.get(TWO)).toEqual([key(30), key(7)]);

    // A different due date is a different key: the old notice does not cover the re-dated finding.
    const redated = instrument(40, 5, '2026-05-02');
    const moved = pending([redated], all, [ONE]);
    expect(moved.get(ONE)).toEqual([{ ...key(30), dueOn: '2026-05-02' }, { ...key(7), dueOn: '2026-05-02' }]);

    // Nothing crossed (45 days) or nothing found: nothing pending for anybody.
    expect(pending([instrument(41, 45)], [], [ONE, TWO]).size).toBe(0);
    expect(pending([], [], [ONE, TWO]).size).toBe(0);
    expect(pending([f], [], []).size).toBe(0);

    // A missing certificate's single threshold is 0; a lapse at 20 days crosses 30 only.
    const mixed = pending([missing(12), lapse(11, 20)], [], [TWO]);
    expect(mixed.get(TWO)).toEqual([
      { kind: 'certificate_missing', subjectId: 12, dueOn: '2026-01-15', threshold: 0 },
      { kind: 'inactivity', subjectId: 11, dueOn: '2026-06-01', threshold: 30 },
    ]);
    // An instrument id and a membership id that collide stay distinct by kind.
    const collide = pending([instrument(11, 5, '2026-06-01'), lapse(11, 5)], [], [ONE]).get(ONE) ?? [];
    expect(collide).toHaveLength(4);

    // The inputs are findings, notices and user ids: no household member or owner flag exists among
    // them, so routing by holder cannot happen. Every recipient gets every finding.
    expect(pending.length).toBe(3);
    const a = { ...lapse(21, 20), programId: 7 };
    const b = { ...lapse(22, 20), programId: 7 };
    const routed = pending([a, b], [], [ONE, TWO]);
    expect(routed.get(ONE)?.map((k) => k.subjectId)).toEqual([21, 22]);
    expect(routed.get(TWO)?.map((k) => k.subjectId)).toEqual([21, 22]);
  });
});
