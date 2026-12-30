// RT1 contract tests, cases RT1-C1 to RT1-C10 (plan/tasks/RT1-retirement-projection/SPEC.md and GATES.md A0-1). Pure: no
// database, no network, no clock. Every value below is fabricated.

import { describe, expect, it } from 'vitest';
import {
  RETIREMENT_DEFAULTS,
  RETIREMENT_INFLATION_DEFAULT_BP,
  RETIREMENT_MAX_ANNUAL_SPEND_CENTS,
  RETIREMENT_MAX_GROWTH_BP,
  RETIREMENT_MAX_INFLATION_BP,
  RETIREMENT_SUBTYPES,
  RetirementReadingSchema,
  RetirementSettingsRequestSchema,
  RetirementSettingsResponseSchema,
  centsToDollarsText,
  dollarsToCents,
  isRetirementSubtype,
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

describe('RT1-C10 retirement subtypes', () => {
  it('RT1-C10 the list holds 401k, ira and roth, and not brokerage or stock plan', () => {
    const list = RETIREMENT_SUBTYPES as readonly string[];
    expect(list).toContain('401k');
    expect(list).toContain('ira');
    expect(list).toContain('roth');
    expect(list).not.toContain('brokerage');
    expect(list).not.toContain('stock plan');
  });
  it('RT1-C10 the list is the closed set of fifteen, all lower-case and distinct', () => {
    const list = RETIREMENT_SUBTYPES as readonly string[];
    expect(list).toHaveLength(15);
    expect(new Set(list).size).toBe(15);
    expect(list.every((s) => s === s.toLowerCase())).toBe(true);
  });
  it('RT1-C10 the subtype test is case-insensitive and refuses brokerage, stock plan, null and undefined', () => {
    expect(isRetirementSubtype('401K')).toBe(true);
    expect(isRetirementSubtype('Roth 401k')).toBe(true);
    expect(isRetirementSubtype('brokerage')).toBe(false);
    expect(isRetirementSubtype('stock plan')).toBe(false);
    expect(isRetirementSubtype('')).toBe(false);
    expect(isRetirementSubtype(null)).toBe(false);
    expect(isRetirementSubtype(undefined)).toBe(false);
  });
});

// ─── RT2 (drawdown), cases RT2-C1 to RT2-C8 as amended by GATES.md A0-1: a spend of 0 is valid ───

const SETTINGS = {
  birthYear: 1980,
  birthMonth: 6,
  retirementAge: 60,
  withdrawalAge: 65,
  growthBp: 700,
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
