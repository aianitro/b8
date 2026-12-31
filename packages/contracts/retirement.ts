// Retirement projection (RT1) — the household stores a birth year and month, a retirement age, a first-withdrawal age, a
// yearly growth rate and the set of investment accounts whose latest balance readings make the starting value. The page
// projects that value forward by age. Tables in migrations/1795100000000_retirement_projection.sql.
// The endpoint, stated once (under /api/v1; the envelope is `apiResponseSchema(...)` from envelope.ts, and every schema
// named "...ResponseSchema" below is the schema of its `data`):
//
//   GET /retirement   —                             → RetirementSettingsResponseSchema  { settings, accounts, readings }
//   PUT /retirement   RetirementSettingsRequestSchema → RetirementSettingsResponseSchema  (200; the same shape as the GET)
//
// Error codes are `INVALID_INPUT` (400) besides the platform's 401 and 403 `INSUFFICIENT_SCOPE`. A read-scope bearer token
// may call the GET; the PUT refuses it. The settings are household data, so no payload carries a user id.
//
// NOTHING IS STORED THAT CAN GO STALE. No balance, starting value, projected value or age is a column or a payload field
// that the database holds: `readings` is the derived latest reading of each linked account, produced by the shared reducer
// over `account_valuations`. A reading is `null` when the account has none, never 0 as a stand-in; `valueCents` is an
// integer number of cents (the NUMERIC(14,2) value converted per account), so a sum of readings is a sum of integers.
//
// RT2 DRAWDOWN: the settings gain two typed INPUTS. `annualSpendCents` is the yearly spend in today's dollars, integer
// cents; `null` means "no drawdown" (the page behaves as RT1) and 0 is a real drawdown that withdraws nothing, so the two
// are never interchangeable. `inflationBp` is a yearly rate in whole basis points (300 = 3 percent). The request fields are
// OPTIONAL and PUT replaces the whole form: an omitted spend is stored `null` and an omitted inflation is stored as
// `RETIREMENT_INFLATION_DEFAULT_BP`; an omitted field never keeps the previously stored value. The answer's `settings`
// always carries both. No depletion age, "lasts until" or per-point balance is stored or carried here: they are derived
// on read from these inputs, the readings and the database's date.
//
// RT9 SOCIAL SECURITY BENEFITS: the settings gain ten typed INPUTS. `ssaClaimAge` is the whole-year age (62 to 70) at which
// the household claims; `null` means "not claiming". `ssaBenefits` holds one MONTHLY benefit per possible claim age
// (`age62` ... `age70`), each in INTEGER CENTS and in today's dollars (the page raises it with the stored inflation rate, as
// it does the spend). `null` for an amount means "nothing typed for that age", NEVER 0 and never a copy of a neighbouring
// age; a stored 0 is a real typed value, distinct from `null`, with no effect on the projection. A claim age whose own
// amount is `null` is allowed (no benefit results; it is not a schema error). The request fields are OPTIONAL and PUT
// replaces the whole form: an omitted claim age, an omitted `ssaBenefits` object and an omitted key inside it are each
// stored `null`; an omitted field never keeps the previously stored value. The answer's `settings` always carries the
// claim age and all nine keys. `ssaBenefits` is strict, so `age61`, `age71` or any other key is refused. No net withdrawal,
// start date or benefit-adjusted figure is stored or carried here: they are derived on read.
//
// RT12 BALANCE AGE: the settings gain one typed INPUT. `balanceAge` is the whole-year age (18 to 100, the same bounds as the
// other ages) at which the page shows the card "Balance at N"; it is nominal (future dollars), as the chart is. It is never
// null. The request field is OPTIONAL and PUT replaces the whole form: an omitted `balanceAge` is stored as
// `RETIREMENT_BALANCE_AGE_DEFAULT` (88); an omitted field never keeps the previously stored value. The answer's `settings`
// always carries it. A balance age before the retirement age is refused (equal is allowed), judged on the EFFECTIVE value,
// so an omitted field with a retirement age above 88 is refused; the withdrawal age does not bound it. The balance at that
// age is never stored: it is derived on read.
//
// NOTHING HERE READS A CLOCK. "Birth is not after today" needs the database's date, so it is the route's and the pure
// projection function's rule (which take `today` as an argument), not a schema refinement.
//
// WHICH ACCOUNTS MAY BE LINKED (RT3 D1, supersedes RT1 A0-1): an account of type `investment` that is NOT a liability,
// whatever its subtype (a 401k, an IRA, a brokerage, a stock plan, no subtype at all, or one added later). There is no
// subtype list in this contract any more: the rule is enforced in SQL by the store, in both the picker query and the
// write-time check. A liability is never linkable, because its stored value is a debt and would be summed as an asset.
// The check is made at WRITE time only: a linked account that later stops being eligible (its type changes, or it
// becomes a liability) stays linked and is still summed until the next save, which drops it.
//
// STRICT OBJECTS throughout: an extra key is exactly the key that must be refused.
//
// Layering as fares.ts: `zod` only. No `next/*`, no `pg`, no `lib/**`.

import { z } from 'zod';

// ─── Constants ───────────────────────────────────────────────────────────────────────────────

/** Ages are whole years from here to `RETIREMENT_MAX_AGE`. Equals the database CHECKs. */
export const RETIREMENT_MIN_AGE = 18;
export const RETIREMENT_MAX_AGE = 100;
/** The earliest birth year accepted. Equals the database CHECK. */
export const RETIREMENT_MIN_BIRTH_YEAR = 1900;
/** The latest birth year the schema accepts (a sanity bound, as the database's); "not after today" is the route's rule. */
export const RETIREMENT_MAX_BIRTH_YEAR = 2200;
/** The largest growth rate, in whole basis points (2500 = 25.00 percent). Equals the database CHECK. */
export const RETIREMENT_MAX_GROWTH_BP = 2500;
/** The largest yearly spend, in integer cents (a sanity bound). Equals the database CHECK. */
export const RETIREMENT_MAX_ANNUAL_SPEND_CENTS = 1_000_000_000;
/** The largest inflation rate, in whole basis points. Equals the database CHECK; kept apart from the growth maximum on purpose. */
export const RETIREMENT_MAX_INFLATION_BP = 2500;
/** What an omitted `inflationBp` is stored as, and what the form prefills (3 percent). Equals the column default. */
export const RETIREMENT_INFLATION_DEFAULT_BP = 300;
/** The earliest and latest age a benefit may be claimed, whole years. Equal the database CHECK on `ssa_claim_age`. */
export const RETIREMENT_SSA_MIN_AGE = 62;
export const RETIREMENT_SSA_MAX_AGE = 70;
/** Every claim age that has a typed amount, in order. */
export const RETIREMENT_SSA_AGES = [62, 63, 64, 65, 66, 67, 68, 69, 70] as const;
/** The largest MONTHLY benefit, in integer cents (a sanity bound). Equals the database CHECKs; kept apart from the yearly spend bound. */
export const RETIREMENT_MAX_SSA_MONTHLY_CENTS = 1_000_000;
/** What an omitted `balanceAge` is stored as, and what the form prefills (whole years). Equals the column default. */
export const RETIREMENT_BALANCE_AGE_DEFAULT = 88;
/** The most accounts one save may link. */
export const RETIREMENT_MAX_ACCOUNTS = 20;

/** What the form prefills. Not column defaults: a row exists only once the household has saved. */
export const RETIREMENT_DEFAULTS = { retirementAge: 60, withdrawalAge: 65, growthBp: 700 } as const;

// ─── Field schemas ───────────────────────────────────────────────────────────────────────────

const BirthYearSchema = z.number().int().min(RETIREMENT_MIN_BIRTH_YEAR).max(RETIREMENT_MAX_BIRTH_YEAR);
const BirthMonthSchema = z.number().int().min(1).max(12);
const AgeSchema = z.number().int().min(RETIREMENT_MIN_AGE).max(RETIREMENT_MAX_AGE);
const GrowthBpSchema = z.number().int().min(0).max(RETIREMENT_MAX_GROWTH_BP);
const InflationBpSchema = z.number().int().min(0).max(RETIREMENT_MAX_INFLATION_BP);
/** Integer cents from 0 to the maximum. 0 is a real zero-spend drawdown (owner decision A0-1), not "no drawdown". */
const AnnualSpendCentsSchema = z.number().int().min(0).max(RETIREMENT_MAX_ANNUAL_SPEND_CENTS);
const AccountIdSchema = z.string().min(1);
/** The claim age: whole years 62 to 70. */
const SsaClaimAgeSchema = z.number().int().min(RETIREMENT_SSA_MIN_AGE).max(RETIREMENT_SSA_MAX_AGE);
/** One MONTHLY benefit, integer cents from 0 to the bound. 0 is a real typed zero, not "nothing typed". */
const SsaMonthlyCentsSchema = z.number().int().min(0).max(RETIREMENT_MAX_SSA_MONTHLY_CENTS);

/** Request: every key optional (an omitted key is stored null); the object is strict so `age61` and `age71` are refused. */
const SsaBenefitsRequestSchema = z.strictObject({
  age62: SsaMonthlyCentsSchema.nullable().optional(),
  age63: SsaMonthlyCentsSchema.nullable().optional(),
  age64: SsaMonthlyCentsSchema.nullable().optional(),
  age65: SsaMonthlyCentsSchema.nullable().optional(),
  age66: SsaMonthlyCentsSchema.nullable().optional(),
  age67: SsaMonthlyCentsSchema.nullable().optional(),
  age68: SsaMonthlyCentsSchema.nullable().optional(),
  age69: SsaMonthlyCentsSchema.nullable().optional(),
  age70: SsaMonthlyCentsSchema.nullable().optional(),
});

/** Answer: all nine keys required, each nullable ("nothing typed"), never 0 as a stand-in. */
const SsaBenefitsSchema = z.strictObject({
  age62: SsaMonthlyCentsSchema.nullable(),
  age63: SsaMonthlyCentsSchema.nullable(),
  age64: SsaMonthlyCentsSchema.nullable(),
  age65: SsaMonthlyCentsSchema.nullable(),
  age66: SsaMonthlyCentsSchema.nullable(),
  age67: SsaMonthlyCentsSchema.nullable(),
  age68: SsaMonthlyCentsSchema.nullable(),
  age69: SsaMonthlyCentsSchema.nullable(),
  age70: SsaMonthlyCentsSchema.nullable(),
});

/** The stored settings fields, without the account list. */
const SettingsFields = {
  birthYear: BirthYearSchema,
  birthMonth: BirthMonthSchema,
  retirementAge: AgeSchema,
  withdrawalAge: AgeSchema,
  growthBp: GrowthBpSchema,
};

/** Retiring after the first withdrawal is refused (equal is allowed); the issue sits on `retirementAge`. */
function refuseAgeOrder(v: { retirementAge: number; withdrawalAge: number }, ctx: z.RefinementCtx): void {
  if (v.retirementAge > v.withdrawalAge) {
    ctx.addIssue({
      code: 'custom',
      path: ['retirementAge'],
      message: 'retirement age must not be after the withdrawal age',
    });
  }
}

/**
 * A balance age before the retirement age is refused (equal is allowed); the issue sits on `balanceAge`. An omitted value
 * (request only) is judged as the default it will be stored as, never as the previously stored value.
 */
function refuseBalanceAgeBeforeRetirement(
  v: { retirementAge: number; balanceAge?: number },
  ctx: z.RefinementCtx,
): void {
  const effective = v.balanceAge ?? RETIREMENT_BALANCE_AGE_DEFAULT;
  if (effective < v.retirementAge) {
    ctx.addIssue({
      code: 'custom',
      path: ['balanceAge'],
      message: 'balance age must not be before the retirement age',
    });
  }
}

// ─── Requests and answers ────────────────────────────────────────────────────────────────────

/**
 * `PUT /retirement`: the whole form. The settings row is replaced and the linked accounts become exactly `accountIds`
 * (zero to `RETIREMENT_MAX_ACCOUNTS`, distinct). "Birth not after today" and the eligibility of each account are the
 * route's rules.
 */
export const RetirementSettingsRequestSchema = z
  .strictObject({
    ...SettingsFields,
    // Optional: omitted spend is stored null, omitted inflation is stored as the default (PUT replaces the whole form).
    annualSpendCents: AnnualSpendCentsSchema.nullable().optional(),
    inflationBp: InflationBpSchema.optional(),
    // Optional (RT9): omitted claim age and omitted amounts are stored null; PUT replaces the whole form.
    ssaClaimAge: SsaClaimAgeSchema.nullable().optional(),
    ssaBenefits: SsaBenefitsRequestSchema.optional(),
    // Optional (RT12): omitted balance age is stored as the default (PUT replaces the whole form); never null.
    balanceAge: AgeSchema.optional(),
    accountIds: z
      .array(AccountIdSchema)
      .max(RETIREMENT_MAX_ACCOUNTS)
      .superRefine((ids, ctx) => {
        if (new Set(ids).size !== ids.length) {
          ctx.addIssue({ code: 'custom', message: 'must not link an account twice' });
        }
      }),
  })
  .superRefine(refuseAgeOrder)
  .superRefine(refuseBalanceAgeBeforeRetirement);
export type RetirementSettingsRequest = z.infer<typeof RetirementSettingsRequestSchema>;

/** The stored settings as the answer shows them. */
export const RetirementSettingsSchema = z
  .strictObject({
    ...SettingsFields,
    // Required in the answer: `null` spend means no drawdown, never 0.
    annualSpendCents: AnnualSpendCentsSchema.nullable(),
    inflationBp: InflationBpSchema,
    // Required in the answer (RT9): `null` claim age means not claiming; a `null` amount means nothing typed, never 0.
    ssaClaimAge: SsaClaimAgeSchema.nullable(),
    ssaBenefits: SsaBenefitsSchema,
    // Required in the answer (RT12): whole years, never null.
    balanceAge: AgeSchema,
    accountIds: z.array(AccountIdSchema).max(RETIREMENT_MAX_ACCOUNTS),
  })
  .superRefine(refuseAgeOrder)
  .superRefine(refuseBalanceAgeBeforeRetirement);
export type RetirementSettings = z.infer<typeof RetirementSettingsSchema>;

/**
 * One account the picker may offer: an investment account that is not a liability (RT3 D1, supersedes RT1 A0-1). The
 * subtype is shown as stored and is `null` for an account with none, which is a normal eligible value, not a gap.
 */
export const RetirementAccountChoiceSchema = z.strictObject({
  id: AccountIdSchema,
  name: z.string(),
  type: z.string(),
  subtype: z.string().nullable(),
});
export type RetirementAccountChoice = z.infer<typeof RetirementAccountChoiceSchema>;

/**
 * The latest balance reading of one linked account. `valueCents` and `valuedAt` are both `null` when the account has no
 * reading (never 0); both are set otherwise. `valueCents` is an integer number of cents.
 */
export const RetirementReadingSchema = z
  .strictObject({
    accountId: AccountIdSchema,
    valueCents: z.number().int().nullable(),
    valuedAt: z.string().nullable(),
  })
  .superRefine((r, ctx) => {
    if ((r.valueCents === null) !== (r.valuedAt === null)) {
      ctx.addIssue({ code: 'custom', message: 'a reading has both a value and a date, or neither' });
    }
  });
export type RetirementReading = z.infer<typeof RetirementReadingSchema>;

/**
 * `GET` and `PUT /retirement`. `settings` is `null` when none are saved. `accounts` is the eligible choices. `readings`
 * has one entry per linked account (empty when none is linked or no settings are saved).
 */
export const RetirementSettingsResponseSchema = z.strictObject({
  settings: RetirementSettingsSchema.nullable(),
  accounts: z.array(RetirementAccountChoiceSchema),
  readings: z.array(RetirementReadingSchema).max(RETIREMENT_MAX_ACCOUNTS),
});
export type RetirementSettingsResponse = z.infer<typeof RetirementSettingsResponseSchema>;

// ─── Percent text to basis points ────────────────────────────────────────────────────────────

/** The parse of a typed percent: whole basis points, or a refusal (never a rounded or coerced number). */
export type PercentToBpResult = { ok: true; bp: number } | { ok: false };

/**
 * Turns typed percent text into whole basis points by an exact decimal parse of the string (no float multiply, so
 * "7.35" is 735, never 734). Accepts only digits with an optional single dot followed by one or two digits: "7.35" is
 * 735, "7" is 700, "0" is 0, "7.5" is 750. Refuses "7.355" (more than two decimals), "7,5", "", "abc", "-1", "1e1",
 * "7." and ".5", surrounding spaces, and any value above 25 percent (2500 basis points).
 */
export function percentToBasisPoints(text: string): PercentToBpResult {
  if (typeof text !== 'string') return { ok: false };
  const m = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(text);
  if (!m) return { ok: false };
  const whole = Number(m[1]);
  const fraction = m[2] === undefined ? 0 : Number(m[2].padEnd(2, '0'));
  const bp = whole * 100 + fraction;
  if (bp > RETIREMENT_MAX_GROWTH_BP) return { ok: false };
  return { ok: true, bp };
}

// ─── Dollars text to cents ───────────────────────────────────────────────────────────────────

/** The parse of a typed yearly spend: integer cents, or a refusal (never a rounded or coerced number). */
export type DollarsToCentsResult = { ok: true; cents: number } | { ok: false };

/**
 * Turns typed dollars text into integer cents by an exact decimal parse of the string (no float multiply, so "1234.57"
 * is 123457, never 123456). Accepts only digits (at most ten) with an optional single dot followed by one or two digits:
 * "1234.5" and "1234.50" are both 123450, "0.01" is 1, "0" and "0.00" are 0 (a real zero spend, owner decision A0-1).
 * Refuses "" (the FORM maps a blank field to null before calling this), "-5", "1,200", a leading dollar sign, "12.345", "1e3", "5.",
 * ".5", surrounding spaces, a non-string, and any value above `RETIREMENT_MAX_ANNUAL_SPEND_CENTS`.
 */
export function dollarsToCents(text: string): DollarsToCentsResult {
  if (typeof text !== 'string') return { ok: false };
  const m = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(text);
  if (!m) return { ok: false };
  const whole = Number(m[1]);
  const fraction = m[2] === undefined ? 0 : Number(m[2].padEnd(2, '0'));
  const cents = whole * 100 + fraction;
  if (cents > RETIREMENT_MAX_ANNUAL_SPEND_CENTS) return { ok: false };
  return { ok: true, cents };
}

/**
 * The canonical edit text for a whole number of cents: whole dollars without a decimal point ("1200000"), otherwise two
 * decimals ("1234.50", "0.01"). `dollarsToCents(centsToDollarsText(x))` returns `x` for every valid `x`, so the form's
 * prefill round-trips. Callers pass a valid spend (a non-negative integer); `null` is the form's blank, not this helper's.
 */
export function centsToDollarsText(cents: number): string {
  const whole = Math.floor(cents / 100);
  const rest = cents - whole * 100;
  return rest === 0 ? String(whole) : `${whole}.${String(rest).padStart(2, '0')}`;
}
