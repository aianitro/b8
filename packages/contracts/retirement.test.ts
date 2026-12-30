// RT1 contract tests, cases RT1-C1 to RT1-C10 (plan/tasks/RT1-retirement-projection/SPEC.md and GATES.md A0-1). Pure: no
// database, no network, no clock. Every value below is fabricated.

import { describe, expect, it } from 'vitest';
import {
  RETIREMENT_DEFAULTS,
  RETIREMENT_SUBTYPES,
  RetirementReadingSchema,
  RetirementSettingsRequestSchema,
  RetirementSettingsResponseSchema,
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
