// P8-42f — the pure rules of a point transfer (U1, U2): the clean pass over the model's answer, the
// compatibility rule that decides whether a departure and a credit can be one transfer, and the rule
// that decides whether a mail side may take the place of a typed one. No database, no clock.
//
// The module is read through a namespace import and every export is asserted to exist first, so a
// tree without it fails here on an assertion rather than on a missing import.
//
// EVERYTHING IS FABRICATED. A point amount is a repeated digit of at most two digits; the large
// amounts that exceed a 32-bit product (SPEC.md A2) are built at runtime with `repeat`, and so is a
// thousands-separated string, so no figure is written in this file. Dates are fixed calendar text:
// the rules are pure, so no "today" is involved.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as rules from './loyaltyTransfer';

function fn<T>(name: string): T {
  expect(typeof (rules as Record<string, unknown>)[name], `${name} is exported`).toBe('function');
  return (rules as Record<string, unknown>)[name] as T;
}

const RECEIVED = '2026-03-20';
/** The answer a usable departure gives; each case overrides what it is about. */
const answer = (over: Record<string, unknown> = {}) => ({
  kind: 'transfer_out', programName: 'ZQ42F Bank Points', memberNumberSuffix: '••7K9X', counterpartName: 'ZQ42F Air',
  amount: '44', transferDate: '2026-03-18', reference: ' zq42fref1 ', ...over,
});

type Clean = rules.CleanTransfer;

describe('the point transfer rules (P8-42f)', () => {
  it('T42f-U1: the clean pass keeps only the closed shape with a plain positive amount and a plausible date, repairs nothing, and drops the counterpart text', () => {
    const clean = fn<(raw: unknown, receivedOn: string) => Clean>('cleanTransfer');

    // Usable: a departure and a credit.
    expect(clean(answer(), RECEIVED)).toEqual({
      kind: 'side',
      side: { direction: 'out', programName: 'zq42fbankpoints', suffix: '7K9X', counterpartForm: 'zq42fair', amount: '44', date: '2026-03-18', reference: 'ZQ42FREF1' },
    });
    const credit = clean(answer({ kind: 'transfer_in', amount: ' 22 ', counterpartName: 'ZQ42F Bank Points' }), RECEIVED);
    expect(credit).toMatchObject({ kind: 'side', side: { direction: 'in', amount: '22', counterpartForm: 'zq42fbankpoints' } });

    // Unusable amounts: the whole mail, never a repaired figure.
    const separated = ['1', '1'.repeat(3)].join(',');
    const badAmounts: [string, unknown][] = [
      ['zero', '0'], ['negative', '-11'], ['decimal', '1.5'], ['exponent', '1e5'], ['separated', separated], ['leading zero', '011'],
      ['ten digits', '1'.repeat(10)], ['empty', ''], ['blank', '   '], ['json number', 44], ['unit word', '44 points'], ['plus sign', '+44'], ['null', null],
    ];
    for (const [what, amount] of badAmounts) expect(clean(answer({ amount }), RECEIVED), what).toEqual({ kind: 'unusable', direction: 'out' });
    expect(clean(answer({ kind: 'transfer_in', amount: '0' }), RECEIVED)).toEqual({ kind: 'unusable', direction: 'in' });

    // Dates: a null date is the received date; the window is sixty days back to one day ahead.
    expect(clean(answer({ transferDate: null }), RECEIVED)).toMatchObject({ kind: 'side', side: { date: RECEIVED } });
    expect(clean(answer({ transferDate: '2026-01-19' }), RECEIVED)).toMatchObject({ kind: 'side', side: { date: '2026-01-19' } });
    expect(clean(answer({ transferDate: '2026-03-21' }), RECEIVED)).toMatchObject({ kind: 'side', side: { date: '2026-03-21' } });
    for (const [what, transferDate] of [['no year', '03-18'], ['impossible', '2026-02-30'], ['sixty-one days before', '2026-01-18'],
      ['two days after', '2026-03-22'], ['not text', 44], ['words', 'yesterday']] as [string, unknown][]) {
      expect(clean(answer({ transferDate }), RECEIVED), what).toEqual({ kind: 'unusable', direction: 'out' });
    }

    // Not a transfer, or not the closed shape: none.
    expect(clean(answer({ kind: 'none' }), RECEIVED)).toEqual({ kind: 'none' });
    expect(clean(answer({ kind: 'flight_booked' }), RECEIVED)).toEqual({ kind: 'none' });
    expect(clean({ ...answer(), balance: '44' }, RECEIVED)).toEqual({ kind: 'none' });
    const { reference: _dropped, ...missingKey } = answer();
    expect(_dropped).toBeDefined();
    expect(clean(missingKey, RECEIVED)).toEqual({ kind: 'none' });
    for (const raw of [null, undefined, 'transfer_out', 44, [answer()]]) expect(clean(raw, RECEIVED)).toEqual({ kind: 'none' });

    // Suffix, reference and counterpart are kept only in their forms; otherwise null.
    expect(clean(answer({ memberNumberSuffix: '•9X' }), RECEIVED)).toMatchObject({ side: { suffix: null } });
    expect(clean(answer({ memberNumberSuffix: 'ab7k' }), RECEIVED)).toMatchObject({ side: { suffix: 'AB7K' } });
    expect(clean(answer({ reference: 'ZQ4' }), RECEIVED)).toMatchObject({ side: { reference: null } });
    expect(clean(answer({ reference: 'ZQ42F REF' }), RECEIVED)).toMatchObject({ side: { reference: null } });
    expect(clean(answer({ reference: 'Z'.repeat(41) }), RECEIVED)).toMatchObject({ side: { reference: null } });
    expect(clean(answer({ counterpartName: '   ' }), RECEIVED)).toMatchObject({ side: { counterpartForm: null } });
    expect(clean(answer({ counterpartName: 'Z'.repeat(101) }), RECEIVED)).toMatchObject({ side: { counterpartForm: null } });
    const canary = 'ZQ42F Counterpart Canary';
    const withCanary = clean(answer({ counterpartName: canary }), RECEIVED);
    expect(JSON.stringify(withCanary)).not.toContain(canary);

    // Pure: the same answer for the same input, and the input is not changed.
    const input = Object.freeze(answer());
    expect(clean(input, RECEIVED)).toEqual(clean(input, RECEIVED));
    expect(input).toEqual(answer());
  });

  it('T42f-U2: compatibility needs two programs, an evidenced pair, one member, the window, the ratio bound in bigint and agreeing references; only one typed side is superseded', () => {
    const compatible = fn<(o: rules.PairSide, i: rules.PairSide) => boolean>('transferSidesCompatible');
    const ratio = fn<(o: string, i: string) => boolean>('ratioWithinBound');
    const superseded = fn<(s: rules.StoredSide, m: rules.IncomingSide) => boolean>('typedSideSuperseded');

    const out: rules.PairSide = { programId: 1, counterpartId: 2, membershipId: 10, memberId: 5, amount: '44', date: '2026-03-10', reference: 'ZQ42FREF1' };
    const inn: rules.PairSide = { programId: 2, counterpartId: 1, membershipId: 20, memberId: 5, amount: '44', date: '2026-03-11', reference: 'ZQ42FREF1' };
    const yes: [string, Partial<rules.PairSide>, Partial<rules.PairSide>][] = [
      ['the baseline', {}, {}],
      ['the credit names nothing', {}, { counterpartId: null }],
      ['the departure names nothing', { counterpartId: null }, {}],
      ['the credit a day early', {}, { date: '2026-03-09' }],
      ['the credit thirty days later', {}, { date: '2026-04-09' }],
      ['a bonus at the bound', { amount: '11' }, { amount: '44' }],
      ['a loss at the bound', { amount: '44' }, { amount: '11' }],
      ['references differ only in case', {}, { reference: 'zq42fref1' }],
      ['one reference missing', { reference: null }, {}],
      ['the other reference missing', {}, { reference: null }],
    ];
    for (const [what, o, i] of yes) expect(compatible({ ...out, ...o }, { ...inn, ...i }), what).toBe(true);
    const no: [string, Partial<rules.PairSide>, Partial<rules.PairSide>][] = [
      ['one program', {}, { programId: 1, counterpartId: null }],
      // Every other rule holds here (each counterpart names the other side's program), so only the
      // two-programs rule refuses it; the table's CHECK keeps this shape out of storage as well.
      ['one program, each side naming it', { counterpartId: 1 }, { programId: 1, counterpartId: 1 }],
      ['neither counterpart resolved', { counterpartId: null }, { counterpartId: null }],
      ['a third program as counterpart', {}, { counterpartId: 3 }],
      ['the departure names a third program', { counterpartId: 3 }, {}],
      ['two household members', {}, { memberId: 6 }],
      ['an unplaced departure', { membershipId: null, memberId: null }, {}],
      ['an unplaced credit', {}, { membershipId: null, memberId: null }],
      ['the credit two days early', {}, { date: '2026-03-08' }],
      ['the credit thirty-one days later', {}, { date: '2026-04-10' }],
      ['a ratio just over the bound', { amount: '11' }, { amount: '55' }],
      ['a ratio just under the bound', { amount: '55' }, { amount: '11' }],
      ['two different references', {}, { reference: 'ZQ42FREF2' }],
    ];
    for (const [what, o, i] of no) expect(compatible({ ...out, ...o }, { ...inn, ...i }), what).toBe(false);

    // SPEC.md A2: products beyond a 32-bit integer, built at runtime, compared exactly.
    const nines = '9'.repeat(9);
    const twos = '2'.repeat(9);
    expect(ratio(nines, nines)).toBe(true);
    expect(ratio(nines, twos)).toBe(false);
    expect(ratio(twos, nines)).toBe(false);
    expect(compatible({ ...out, amount: nines }, { ...inn, amount: nines })).toBe(true);
    expect(compatible({ ...out, amount: nines }, { ...inn, amount: twos })).toBe(false);
    expect(compatible({ ...out, amount: twos }, { ...inn, amount: nines })).toBe(false);

    // Supersession of a typed side, one stored side at a time.
    const stored: rules.StoredSide = { direction: 'out', programId: 1, membershipId: 10, counterpartId: 2, date: '2026-03-10', source: 'typed', dismissed: false };
    const mail: rules.IncomingSide = { direction: 'out', programId: 1, membershipId: 10, counterpartId: 2, date: '2026-03-10' };
    const takes: [string, Partial<rules.StoredSide>, Partial<rules.IncomingSide>][] = [
      ['the same day', {}, {}],
      ['three days later', {}, { date: '2026-03-13' }],
      ['three days earlier', {}, { date: '2026-03-07' }],
      ['the typed side names nothing', { counterpartId: null }, {}],
      ['the mail names nothing', {}, { counterpartId: null }],
    ];
    for (const [what, s, m] of takes) expect(superseded({ ...stored, ...s }, { ...mail, ...m }), what).toBe(true);
    const keeps: [string, Partial<rules.StoredSide>, Partial<rules.IncomingSide>][] = [
      ['another direction', { direction: 'in' }, {}],
      ['another program', {}, { programId: 3 }],
      ['another membership', {}, { membershipId: 11 }],
      ['four days later', {}, { date: '2026-03-14' }],
      ['four days earlier', {}, { date: '2026-03-06' }],
      ['a conflicting counterpart', {}, { counterpartId: 3 }],
      ['a dismissed transfer', { dismissed: true }, {}],
      ['a mail side', { source: 'email' }, {}],
    ];
    for (const [what, s, m] of keeps) expect(superseded({ ...stored, ...s }, { ...mail, ...m }), what).toBe(false);

    // No amount is ever a JS number or divided: the source names no conversion.
    const source = readFileSync(fileURLToPath(new URL('./loyaltyTransfer.ts', import.meta.url)), 'utf8')
      .split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
    expect(source).not.toMatch(/Number\(|parseFloat|parseInt|toFixed|\| 0\b/);
    expect(source).toMatch(/BigInt\(/);
  });
});
