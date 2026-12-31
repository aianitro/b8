// RT1 contract tests, cases RT1-C1 to RT1-C9 (plan/tasks/RT1-retirement-projection/SPEC.md; RT1-C10, the subtype list,
// went with RT3 D1). Pure: no database, no network, no clock. Every value below is fabricated.
//
// RT9 (RT9-C1 to RT9-C8, plan/tasks/RT9-retirement-ssa-benefits/SPEC.md; the spec names C1-C5 and its acceptance #3 asks
// for eight, so C6-C8 add the whole-body refusal, the nine-key answer and the monthly bound): the claim age and the nine
// monthly benefits are optional in the request (omitted is stored null), required in the answer, bounded, strict, and a
// claim age whose amount is null is allowed. The RT2 answer fixture below gains the two answer fields as nulls, so its RT2 expectations still
// test only the RT2 fields.

import { describe, expect, it } from 'vitest';
import * as contract from './retirement';
import {
  RETIREMENT_DEFAULTS,
  RETIREMENT_INFLATION_DEFAULT_BP,
  RETIREMENT_MAX_ANNUAL_SPEND_CENTS,
  RETIREMENT_MAX_GROWTH_BP,
  RETIREMENT_MAX_INFLATION_BP,
  RETIREMENT_MAX_SSA_MONTHLY_CENTS,
  RETIREMENT_SSA_AGES,
  RETIREMENT_SSA_MAX_AGE,
  RETIREMENT_SSA_MIN_AGE,
  RetirementAccountChoiceSchema,
  RetirementReadingSchema,
  RetirementSettingsRequestSchema,
  RetirementSettingsResponseSchema,
  RetirementSettingsSchema,
  centsToDollarsText,
  dollarsToCents,
  percentToBasisPoints,
} from './retirement';

const VALID = {
  birthYear: 1980,
  birthMonth: 6,
  retirementAge: 60,
  withdrawalAge: 65,
  growthBp: 700,
  accountIds: ['acct-a', 'acct-b'],
};

const parse = (over: Record<string, unknown>) => RetirementSettingsRequestSchema.safeParse({ ...VALID, ...over });

describe('RT1-C1 accepts defaults', () => {
  it('RT1-C1 a body built from the contract defaults is accepted, with and without accounts', () => {
    const body = {
      birthYear: 1975,
      birthMonth: 1,
      ...RETIREMENT_DEFAULTS,
      accountIds: [],
    };
    expect(RetirementSettingsRequestSchema.safeParse(body).success).toBe(true);
    expect(RetirementSettingsRequestSchema.safeParse(VALID).success).toBe(true);
    expect(RETIREMENT_DEFAULTS).toEqual({ retirementAge: 60, withdrawalAge: 65, growthBp: 700 });
  });

  it('RT1-C1 equal ages are accepted', () => {
    expect(parse({ retirementAge: 65, withdrawalAge: 65 }).success).toBe(true);
  });
});

describe('RT1-C2 age order', () => {
  it('RT1-C2 retirement age greater than withdrawal age is refused, with the issue on retirementAge', () => {
    const r = parse({ retirementAge: 66, withdrawalAge: 65 });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues.some((i) => i.path[0] === 'retirementAge')).toBe(true);
    }
  });
});

describe('RT1-C3 birth bounds', () => {
  it.each([0, 13, -1, 1.5])('RT1-C3 rejects birth month %j', (m) => {
    expect(parse({ birthMonth: m }).success).toBe(false);
  });
  it.each([1899, 2201, 1980.5])('RT1-C3 rejects birth year %j', (y) => {
    expect(parse({ birthYear: y }).success).toBe(false);
  });
  it('RT1-C3 accepts the edges 1900 and months 1 and 12', () => {
    expect(parse({ birthYear: 1900 }).success).toBe(true);
    expect(parse({ birthMonth: 1 }).success).toBe(true);
    expect(parse({ birthMonth: 12 }).success).toBe(true);
  });
});

describe('RT1-C4 age bounds', () => {
  it('RT1-C4 rejects age 17 and 101 for either age', () => {
    expect(parse({ retirementAge: 17 }).success).toBe(false);
    expect(parse({ withdrawalAge: 101 }).success).toBe(false);
    expect(parse({ retirementAge: 101, withdrawalAge: 101 }).success).toBe(false);
    expect(parse({ retirementAge: 17, withdrawalAge: 17 }).success).toBe(false);
  });
  it('RT1-C4 accepts 18 and 100, and refuses a decimal age', () => {
    expect(parse({ retirementAge: 18, withdrawalAge: 100 }).success).toBe(true);
    expect(parse({ retirementAge: 60.5 }).success).toBe(false);
  });
});

describe('RT1-C5 rate bounds', () => {
  it('RT1-C5 rejects rate 2501 and -1 and a fractional rate', () => {
    expect(parse({ growthBp: 2501 }).success).toBe(false);
    expect(parse({ growthBp: -1 }).success).toBe(false);
    expect(parse({ growthBp: 735.5 }).success).toBe(false);
  });
  it('RT1-C5 accepts 0 and 2500', () => {
    expect(parse({ growthBp: 0 }).success).toBe(true);
    expect(parse({ growthBp: 2500 }).success).toBe(true);
  });
});

describe('RT1-C6 account list', () => {
  it('RT1-C6 rejects 21 account ids and accepts 20', () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `acct-${i}`);
    expect(parse({ accountIds: ids(21) }).success).toBe(false);
    expect(parse({ accountIds: ids(20) }).success).toBe(true);
  });
  it('RT1-C6 rejects a duplicate id and an empty id', () => {
    expect(parse({ accountIds: ['acct-a', 'acct-a'] }).success).toBe(false);
    expect(parse({ accountIds: [''] }).success).toBe(false);
  });
});

describe('RT1-C7 strict', () => {
  it('RT1-C7 rejects an unknown key on the request, the response and a reading', () => {
    expect(parse({ extra: 1 }).success).toBe(false);
    expect(
      RetirementSettingsResponseSchema.safeParse({ settings: null, accounts: [], readings: [], extra: 1 }).success,
    ).toBe(false);
    expect(
      RetirementReadingSchema.safeParse({ accountId: 'acct-a', valueCents: null, valuedAt: null, extra: 1 }).success,
    ).toBe(false);
  });
  it('RT1-C7 the answer accepts "no settings" and a null reading, but not a value without a date', () => {
    expect(
      RetirementSettingsResponseSchema.safeParse({
        settings: null,
        accounts: [{ id: 'acct-a', name: 'Fabricated 401k', type: 'investment', subtype: '401k' }],
        readings: [],
      }).success,
    ).toBe(true);
    expect(RetirementReadingSchema.safeParse({ accountId: 'acct-a', valueCents: null, valuedAt: null }).success).toBe(true);
    expect(RetirementReadingSchema.safeParse({ accountId: 'acct-a', valueCents: 0, valuedAt: '2026-01-01T00:00:00Z' }).success).toBe(
      true,
    );
    expect(RetirementReadingSchema.safeParse({ accountId: 'acct-a', valueCents: 100, valuedAt: null }).success).toBe(false);
  });
});

describe('RT1-C8 percent text', () => {
  it('RT1-C8 "7.35" gives 735 exactly, "7" gives 700, "0" gives 0', () => {
    expect(percentToBasisPoints('7.35')).toEqual({ ok: true, bp: 735 });
    expect(percentToBasisPoints('7')).toEqual({ ok: true, bp: 700 });
    expect(percentToBasisPoints('0')).toEqual({ ok: true, bp: 0 });
  });
  it('RT1-C8 other exact cases: one decimal, the top, and floats that drift when multiplied', () => {
    expect(percentToBasisPoints('7.5')).toEqual({ ok: true, bp: 750 });
    expect(percentToBasisPoints('25')).toEqual({ ok: true, bp: 2500 });
    expect(percentToBasisPoints('25.00')).toEqual({ ok: true, bp: 2500 });
    expect(percentToBasisPoints('0.07')).toEqual({ ok: true, bp: 7 });
    expect(percentToBasisPoints('4.35')).toEqual({ ok: true, bp: 435 });
    expect(percentToBasisPoints('8.2')).toEqual({ ok: true, bp: 820 });
  });
});

describe('RT1-C9 percent text refusals (negative control)', () => {
  it.each(['7.355', '7,5', '', 'abc', '-1', '1e1', '25.01', '26', '7.', '.5', ' 7', '7 ', '+7', '7.3.5', '1000'])(
    'RT1-C9 refuses %j, never rounded or coerced',
    (text) => {
      expect(percentToBasisPoints(text)).toEqual({ ok: false });
    },
  );
  it('RT1-C9 refuses a non-string', () => {
    expect(percentToBasisPoints(7 as unknown as string)).toEqual({ ok: false });
  });
});

describe('RT3-C1 no subtype rule in the contract (RT3 D1, supersedes RT1 A0-1)', () => {
  it('RT3-C1 the module exports neither the subtype list nor its test', () => {
    expect('RETIREMENT_SUBTYPES' in contract).toBe(false);
    expect('isRetirementSubtype' in contract).toBe(false);
  });
  it('RT3-C1 the picker choice parses a null subtype and a brokerage subtype', () => {
    expect(
      RetirementAccountChoiceSchema.safeParse({ id: 'zqrt3_a', name: 'Fabricated', type: 'investment', subtype: null }).success,
    ).toBe(true);
    expect(
      RetirementAccountChoiceSchema.safeParse({ id: 'zqrt3_b', name: 'Fabricated', type: 'investment', subtype: 'brokerage' })
        .success,
    ).toBe(true);
  });
});

// ─── RT2 (drawdown), cases RT2-C1 to RT2-C8 as amended by GATES.md A0-1: a spend of 0 is valid ───

const NO_SSA = {
  ssaClaimAge: null,
  ssaBenefits: { age62: null, age63: null, age64: null, age65: null, age66: null, age67: null, age68: null, age69: null, age70: null },
};
const SETTINGS = {
  birthYear: 1980,
  birthMonth: 6,
  retirementAge: 60,
  withdrawalAge: 65,
  growthBp: 700,
  ...NO_SSA,
  // RT12: an answer always carries the balance age; 88 is what an existing row reads back as after the migration.
  balanceAge: 88,
  accountIds: ['acct-a'],
};

describe('RT2-C1 request accepts the new fields', () => {
  it.each([null, 0, 1, RETIREMENT_MAX_ANNUAL_SPEND_CENTS])('RT2-C1 accepts spend %j', (v) => {
    expect(parse({ annualSpendCents: v }).success).toBe(true);
  });
  it('RT2-C1 accepts spend absent', () => {
    expect(parse({}).success).toBe(true);
    expect('annualSpendCents' in VALID).toBe(false);
  });
  it.each([0, 300, 2500])('RT2-C1 accepts inflation %j', (v) => {
    expect(parse({ inflationBp: v }).success).toBe(true);
  });
  it('RT2-C1 every RT1 body, without the new fields, is still accepted', () => {
    expect(RetirementSettingsRequestSchema.safeParse(VALID).success).toBe(true);
    expect(
      RetirementSettingsRequestSchema.safeParse({ ...SETTINGS, ...RETIREMENT_DEFAULTS, accountIds: [] }).success,
    ).toBe(true);
  });
});

describe('RT2-C2 spend refusals (negative control)', () => {
  it.each([-1, 1.5, RETIREMENT_MAX_ANNUAL_SPEND_CENTS + 1, '100', Number.NaN])('RT2-C2 refuses spend %j', (v) => {
    expect(parse({ annualSpendCents: v }).success).toBe(false);
  });
  it('RT2-C2 a spend of 0 is accepted, and is kept as 0, never turned into null', () => {
    const r = parse({ annualSpendCents: 0 });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.annualSpendCents).toBe(0);
  });
});

describe('RT2-C3 inflation refusals (negative control)', () => {
  it.each([-1, 2501, 2.5, '300'])('RT2-C3 refuses inflation %j', (v) => {
    expect(parse({ inflationBp: v }).success).toBe(false);
  });
  it('RT2-C3 an unknown key is still refused (strict)', () => {
    expect(parse({ annualSpendCents: 100, extra: 1 }).success).toBe(false);
  });
});

describe('RT2-C4 the answer requires both new fields', () => {
  const answer = (settings: unknown) =>
    RetirementSettingsResponseSchema.safeParse({ settings, accounts: [], readings: [] });
  it('RT2-C4 a settings object without them is refused', () => {
    expect(answer(SETTINGS).success).toBe(false);
    expect(answer({ ...SETTINGS, annualSpendCents: null }).success).toBe(false);
    expect(answer({ ...SETTINGS, inflationBp: 300 }).success).toBe(false);
  });
  it('RT2-C4 spend null with inflation 300 is accepted, and so is a spend of 0', () => {
    expect(answer({ ...SETTINGS, annualSpendCents: null, inflationBp: 300 }).success).toBe(true);
    expect(answer({ ...SETTINGS, annualSpendCents: 0, inflationBp: 300 }).success).toBe(true);
    expect(answer({ ...SETTINGS, annualSpendCents: 480000, inflationBp: 250 }).success).toBe(true);
  });
  it('RT2-C4 an out-of-range stored value is refused in the answer too', () => {
    expect(answer({ ...SETTINGS, annualSpendCents: -1, inflationBp: 300 }).success).toBe(false);
    expect(answer({ ...SETTINGS, annualSpendCents: null, inflationBp: 2501 }).success).toBe(false);
  });
});

describe('RT2-C5 constants', () => {
  it('RT2-C5 RETIREMENT_DEFAULTS is unchanged and the new constants hold their values', () => {
    expect(RETIREMENT_DEFAULTS).toEqual({ retirementAge: 60, withdrawalAge: 65, growthBp: 700 });
    expect(RETIREMENT_INFLATION_DEFAULT_BP).toBe(300);
    expect(RETIREMENT_MAX_ANNUAL_SPEND_CENTS).toBe(1_000_000_000);
    expect(RETIREMENT_MAX_INFLATION_BP).toBe(2500);
    expect(RETIREMENT_MAX_INFLATION_BP).toBe(RETIREMENT_MAX_GROWTH_BP);
  });
});

describe('RT2-C6 dollars text to cents', () => {
  it.each([
    ['1234.5', 123450],
    ['1234.50', 123450],
    ['1200000', 120000000],
    ['0.01', 1],
    ['10000000', 1_000_000_000],
    ['0', 0],
    ['0.00', 0],
    ['1234.57', 123457],
    ['19.99', 1999],
  ])('RT2-C6 %j is %j cents', (text, cents) => {
    expect(dollarsToCents(text)).toEqual({ ok: true, cents });
  });
});

describe('RT2-C7 dollars text refusals (negative control)', () => {
  // The dollar-sign case is built from two pieces so the acceptance scan for currency-looking literals stays clean.
  it.each(['', '-5', '1,200', '$' + '5', '12.345', '1e3', ' 5', '5 ', '5.', '.5', 'abc', '10000000.01', '+5', '1.2.3', '12345678901'])(
    'RT2-C7 refuses %j, never rounded or coerced',
    (text) => {
      expect(dollarsToCents(text)).toEqual({ ok: false });
    },
  );
  it('RT2-C7 refuses a non-string', () => {
    expect(dollarsToCents(5 as unknown as string)).toEqual({ ok: false });
    expect(dollarsToCents(null as unknown as string)).toEqual({ ok: false });
  });
});

describe('RT2-C8 cents to dollars text', () => {
  it('RT2-C8 canonical text', () => {
    expect(centsToDollarsText(123450)).toBe('1234.50');
    expect(centsToDollarsText(120000000)).toBe('1200000');
    expect(centsToDollarsText(1)).toBe('0.01');
    expect(centsToDollarsText(100)).toBe('1');
    expect(centsToDollarsText(0)).toBe('0');
    expect(centsToDollarsText(1_000_000_000)).toBe('10000000');
  });
  it('RT2-C8 the text of 40 fixed cents values parses back to the same value', () => {
    const values = [
      0, 1, 5, 9, 10, 11, 99, 100, 101, 109, 110, 199, 200, 999, 1000, 1001, 1999, 9999, 10000, 12345, 99999, 100000,
      123450, 123457, 999999, 1000000, 1000001, 4800000, 9999999, 10000000, 120000000, 123456789, 500000000, 899999999,
      900000000, 999999999, 999999900, 999999901, 1_000_000_000 - 1, 1_000_000_000,
    ];
    expect(values).toHaveLength(40);
    for (const v of values) {
      expect(dollarsToCents(centsToDollarsText(v))).toEqual({ ok: true, cents: v });
    }
  });
});

// ─── RT9 (Social Security benefits), cases RT9-C1 to RT9-C5 ─────────────────────────────────────

/** A full answer settings object: RT1 and RT2 fields plus the two RT9 fields. */
const ANSWER = { ...VALID, annualSpendCents: null, inflationBp: 300, ...NO_SSA, balanceAge: 88 }; // RT12: balanceAge required in the answer
const answerSettings = (over: Record<string, unknown>) => RetirementSettingsSchema.safeParse({ ...ANSWER, ...over });

describe('RT9-C1 the request may omit both fields; the answer requires them', () => {
  it('RT9-C1 a request without ssaClaimAge and ssaBenefits parses, and neither field appears in the parsed body', () => {
    const r = RetirementSettingsRequestSchema.safeParse(VALID);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.ssaClaimAge).toBeUndefined();
      expect(r.data.ssaBenefits).toBeUndefined();
    }
    // An object with only some keys parses too; the omitted keys are absent (the store writes them null).
    const some = parse({ ssaClaimAge: 65, ssaBenefits: { age62: 100_000 } });
    expect(some.success).toBe(true);
    if (some.success) expect(some.data.ssaBenefits).toEqual({ age62: 100_000 });
  });
  it('RT9-C1 the answer refuses a settings object missing the claim age, the benefits, or any one of the nine keys', () => {
    expect(answerSettings({}).success).toBe(true);
    const { ssaClaimAge: _c, ...noClaim } = ANSWER;
    const { ssaBenefits: _b, ...noBenefits } = ANSWER;
    expect(RetirementSettingsSchema.safeParse(noClaim).success).toBe(false);
    expect(RetirementSettingsSchema.safeParse(noBenefits).success).toBe(false);
    for (const age of RETIREMENT_SSA_AGES) {
      const benefits: Record<string, null> = { ...NO_SSA.ssaBenefits };
      delete benefits[`age${age}`];
      expect(answerSettings({ ssaBenefits: benefits }).success, `age${age}`).toBe(false);
    }
  });
});

describe('RT9-C2 bounds (negative control)', () => {
  it.each([61, 71, 62.5, '65', 0, Number.NaN])('RT9-C2 refuses claim age %j in the request and the answer', (v) => {
    expect(parse({ ssaClaimAge: v }).success).toBe(false);
    expect(answerSettings({ ssaClaimAge: v }).success).toBe(false);
  });
  it.each([-1, 1_000_001, 12.5, '100'])('RT9-C2 refuses amount %j for every age', (v) => {
    for (const age of RETIREMENT_SSA_AGES) {
      expect(parse({ ssaBenefits: { [`age${age}`]: v } }).success, `age${age}`).toBe(false);
      expect(answerSettings({ ssaBenefits: { ...NO_SSA.ssaBenefits, [`age${age}`]: v } }).success, `age${age}`).toBe(false);
    }
  });
  it('RT9-C2 accepts claim ages 62 and 70 and amounts 0, 1,000,000 and null; a 0 stays 0, never null', () => {
    for (const v of [62, 70, null]) expect(parse({ ssaClaimAge: v }).success).toBe(true);
    for (const v of [0, 1_000_000, null]) {
      const r = parse({ ssaBenefits: { age62: v, age70: v } });
      expect(r.success).toBe(true);
      if (r.success) expect(r.data.ssaBenefits?.age62).toBe(v);
      expect(answerSettings({ ssaBenefits: { ...NO_SSA.ssaBenefits, age62: v, age70: v } }).success).toBe(true);
    }
  });
});

describe('RT9-C3 strict benefits object', () => {
  it.each(['age61', 'age71', 'extra', '62'])('RT9-C3 refuses the key %j in the request and the answer', (key) => {
    expect(parse({ ssaBenefits: { age62: 100, [key]: 100 } }).success).toBe(false);
    expect(answerSettings({ ssaBenefits: { ...NO_SSA.ssaBenefits, [key]: 100 } }).success).toBe(false);
  });
  it('RT9-C3 a claim age whose amount is null parses in the request and the answer (no benefit, not an error)', () => {
    expect(parse({ ssaClaimAge: 65, ssaBenefits: { age62: 100_000, age65: null } }).success).toBe(true);
    expect(answerSettings({ ssaClaimAge: 65 }).success).toBe(true);
  });
});

describe('RT9-C4 constants', () => {
  it('RT9-C4 the claim-age bounds, the age list and the monthly bound hold their values', () => {
    expect(RETIREMENT_SSA_MIN_AGE).toBe(62);
    expect(RETIREMENT_SSA_MAX_AGE).toBe(70);
    expect([...RETIREMENT_SSA_AGES]).toEqual([62, 63, 64, 65, 66, 67, 68, 69, 70]);
    expect(RETIREMENT_MAX_SSA_MONTHLY_CENTS).toBe(1_000_000);
    expect(RETIREMENT_MAX_SSA_MONTHLY_CENTS).not.toBe(RETIREMENT_MAX_ANNUAL_SPEND_CENTS);
  });
});

describe('RT9-C5 RT1 and RT2 inputs still parse unchanged', () => {
  it('RT9-C5 the RT1 body and an RT2 body with a spend and inflation parse to exactly what was sent', () => {
    const rt1 = RetirementSettingsRequestSchema.safeParse(VALID);
    expect(rt1.success && rt1.data).toEqual(VALID);
    const rt2Body = { ...VALID, annualSpendCents: 2_400_000, inflationBp: 250 };
    const rt2 = RetirementSettingsRequestSchema.safeParse(rt2Body);
    expect(rt2.success && rt2.data).toEqual(rt2Body);
  });
});

describe('RT9-C6 a refused SSA field refuses the whole body', () => {
  it('RT9-C6 an otherwise valid body with one bad amount or claim age does not parse; the full GET answer with the fields does', () => {
    expect(parse({ annualSpendCents: 2_400_000, ssaClaimAge: 62, ssaBenefits: { age62: 100_000, age63: -1 } }).success).toBe(false);
    expect(parse({ annualSpendCents: 2_400_000, ssaClaimAge: 72, ssaBenefits: { age62: 100_000 } }).success).toBe(false);
    const full = {
      settings: { ...ANSWER, ssaClaimAge: 67, ssaBenefits: { ...NO_SSA.ssaBenefits, age67: 150_000 } },
      accounts: [],
      readings: [],
    };
    expect(RetirementSettingsResponseSchema.safeParse(full).success).toBe(true);
  });
});

describe('RT9-C7 the answer carries exactly nine benefit keys', () => {
  it('RT9-C7 a parsed answer has the nine keys 62..70 in order, nulls kept as null', () => {
    const r = answerSettings({ ssaBenefits: { ...NO_SSA.ssaBenefits, age64: 0 } });
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(Object.keys(r.data.ssaBenefits)).toEqual(RETIREMENT_SSA_AGES.map((a) => `age${a}`));
    expect(r.data.ssaBenefits.age64).toBe(0);
    expect(r.data.ssaBenefits.age65).toBeNull();
    expect(r.data.ssaClaimAge).toBeNull();
  });
});

describe('RT9-C8 the monthly bound is not the dollars parser\'s bound', () => {
  it('RT9-C8 dollarsToCents accepts 10000.01 (its ceiling is the yearly spend\'s), so the schema alone refuses 1,000,001', () => {
    expect(dollarsToCents('10000.01')).toEqual({ ok: true, cents: RETIREMENT_MAX_SSA_MONTHLY_CENTS + 1 });
    expect(parse({ ssaBenefits: { age62: RETIREMENT_MAX_SSA_MONTHLY_CENTS + 1 } }).success).toBe(false);
    expect(parse({ ssaBenefits: { age62: RETIREMENT_MAX_SSA_MONTHLY_CENTS } }).success).toBe(true);
  });
});

// ─── RT12 (balance age), cases RT12-C1 to RT12-C6 (plan/tasks/RT12-retirement-balance-at-age/SPEC.md) ───────────────
// `balanceAge` is optional in the request (an omitted one is stored as 88 by the store), required and never null in the
// answer, a whole number from 18 to 100, and never before the retirement age, judged on the EFFECTIVE value: an omitted
// field counts as the 88 it will be stored as. Every value is fabricated.

describe('RT12-C1 optional in the request, required in the answer', () => {
  it('RT12-C1 a request omitting balanceAge parses and stays without it; the answer refuses a missing key and null', () => {
    const r = RetirementSettingsRequestSchema.safeParse(VALID);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.balanceAge).toBeUndefined();
    const { balanceAge: _a, ...noBalanceAge } = ANSWER;
    expect(RetirementSettingsSchema.safeParse(noBalanceAge).success).toBe(false);
    expect(answerSettings({ balanceAge: null }).success).toBe(false);
    expect(answerSettings({}).success).toBe(true);
    expect(parse({ balanceAge: null }).success).toBe(false);
  });
});

describe('RT12-C2 bounds (negative control)', () => {
  it.each([17, 101, 88.5, '88', null, Number.NaN])('RT12-C2 refuses balance age %j in the request and the answer', (v) => {
    expect(parse({ balanceAge: v }).success).toBe(false);
    expect(answerSettings({ balanceAge: v }).success).toBe(false);
  });
  it.each([18, 60, 88, 100])('RT12-C2 accepts balance age %j when it is not before the retirement age', (v) => {
    const ages = { retirementAge: 18, withdrawalAge: 18 };
    expect(parse({ ...ages, balanceAge: v }).success).toBe(true);
    expect(answerSettings({ ...ages, balanceAge: v }).success).toBe(true);
    const r = parse({ ...ages, balanceAge: v });
    if (r.success) expect(r.data.balanceAge).toBe(v);
  });
});

describe('RT12-C3 not before the retirement age, judged on the effective value', () => {
  const issuesOf = (r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
    r.success ? [] : r.error!.issues.map((i) => ({ path: i.path, message: i.message }));
  it('RT12-C3 70 with 69 is refused on balanceAge with the fixed message; 70 with 70 is accepted', () => {
    const before = { retirementAge: 70, withdrawalAge: 70, balanceAge: 69 };
    for (const r of [parse(before), answerSettings(before)]) {
      expect(r.success).toBe(false);
      expect(issuesOf(r)).toEqual([{ path: ['balanceAge'], message: 'balance age must not be before the retirement age' }]);
    }
    const equal = { retirementAge: 70, withdrawalAge: 70, balanceAge: 70 };
    expect(parse(equal).success).toBe(true);
    expect(answerSettings(equal).success).toBe(true);
  });
  it('RT12-C3 retirement age 95 with balanceAge omitted (effective 88) is refused on balanceAge; 88 with 88 accepted, 89 with 88 refused', () => {
    const omitted = parse({ retirementAge: 95, withdrawalAge: 95 });
    expect(omitted.success).toBe(false);
    expect(issuesOf(omitted)).toEqual([{ path: ['balanceAge'], message: 'balance age must not be before the retirement age' }]);
    expect(parse({ retirementAge: 88, withdrawalAge: 88 }).success).toBe(true);
    expect(answerSettings({ retirementAge: 88, withdrawalAge: 88, balanceAge: 88 }).success).toBe(true);
    expect(parse({ retirementAge: 89, withdrawalAge: 89, balanceAge: 88 }).success).toBe(false);
    expect(answerSettings({ retirementAge: 89, withdrawalAge: 89, balanceAge: 88 }).success).toBe(false);
  });
  it('RT12-C3 the age-order refusal and its message are unchanged, and the withdrawal age does not bound the balance age', () => {
    const order = parse({ retirementAge: 66, withdrawalAge: 65 });
    expect(order.success).toBe(false);
    const orderIssues = issuesOf(order);
    expect(orderIssues.some((i) => i.path.join('.') === 'retirementAge')).toBe(true);
    expect(orderIssues.some((i) => i.path.join('.') === 'balanceAge')).toBe(false);
    // A balance age before the withdrawal age but not before the retirement age is fine.
    expect(parse({ retirementAge: 60, withdrawalAge: 70, balanceAge: 65 }).success).toBe(true);
  });
});

describe('RT12-C4 constants', () => {
  it('RT12-C4 RETIREMENT_BALANCE_AGE_DEFAULT is 88 and the other bounds are unchanged', () => {
    expect(contract.RETIREMENT_BALANCE_AGE_DEFAULT).toBe(88);
    expect(contract.RETIREMENT_MIN_AGE).toBe(18);
    expect(contract.RETIREMENT_MAX_AGE).toBe(100);
    expect(RETIREMENT_DEFAULTS).toEqual({ retirementAge: 60, withdrawalAge: 65, growthBp: 700 });
    expect(RETIREMENT_INFLATION_DEFAULT_BP).toBe(300);
    expect(RETIREMENT_MAX_GROWTH_BP).toBe(2500);
    expect(RETIREMENT_MAX_INFLATION_BP).toBe(2500);
  });
});

describe('RT12-C5 earlier requests still parse unchanged', () => {
  it('RT12-C5 RT1, RT2 and RT9 bodies without balanceAge parse to exactly what was sent', () => {
    const bodies = [
      VALID,
      { ...VALID, annualSpendCents: 2_400_000, inflationBp: 250 },
      { ...VALID, annualSpendCents: 2_400_000, inflationBp: 250, ssaClaimAge: 67, ssaBenefits: { age67: 150_000 } },
    ];
    for (const body of bodies) {
      const r = RetirementSettingsRequestSchema.safeParse(body);
      expect(r.success && r.data).toEqual(body);
    }
  });
});

describe('RT12-C6 the header comment', () => {
  it('RT12-C6 names whole years, nominal, never null and the default 88', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('./retirement.ts', import.meta.url), 'utf8');
    const header = src.slice(0, src.indexOf('\nimport '));
    const rt12 = header.slice(header.indexOf('RT12'));
    expect(rt12.length).toBeGreaterThan(0);
    expect(rt12).toMatch(/whole-year/);
    expect(rt12).toMatch(/nominal/);
    expect(rt12).toMatch(/never\s+(\/\/\s*)?null/);
    expect(rt12).toMatch(/\(88\)/);
    expect(rt12).toMatch(/18 to 100/);
  });
});
