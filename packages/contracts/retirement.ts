// Retirement projection (RT1) — the household stores a birth year and month, a retirement age, a first-withdrawal age, a
// yearly growth rate and the set of retirement accounts whose latest balance readings make the starting value. The page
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
// NOTHING HERE READS A CLOCK. "Birth is not after today" needs the database's date, so it is the route's and the pure
// projection function's rule (which take `today` as an argument), not a schema refinement.
//
// WHICH ACCOUNTS MAY BE LINKED (owner decision A0-1): an account of type `investment` that is NOT a liability and whose
// subtype, lower-cased, is in `RETIREMENT_SUBTYPES`. The check is made at WRITE time only: a linked account whose subtype
// later leaves the list stays linked and is still summed.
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
/** The most accounts one save may link. */
export const RETIREMENT_MAX_ACCOUNTS = 20;

/** What the form prefills. Not column defaults: a row exists only once the household has saved. */
export const RETIREMENT_DEFAULTS = { retirementAge: 60, withdrawalAge: 65, growthBp: 700 } as const;

/**
 * The account subtypes that may be linked (an investment account that is not a liability, subtype compared lower-cased).
 * A brokerage, a stock plan or an account with no subtype is NOT retirement money and is not offered or accepted.
 */
export const RETIREMENT_SUBTYPES = [
  '401a',
  '401k',
  '403b',
  '457b',
  'ira',
  'roth',
  'roth 401k',
  'sep ira',
  'simple ira',
  'sarsep',
  'keogh',
  'pension',
  'profit sharing plan',
  'retirement',
  'thrift savings plan',
] as const;

/** True when the subtype (any case) is one of `RETIREMENT_SUBTYPES`. `null` and `undefined` are not. */
export function isRetirementSubtype(subtype: string | null | undefined): boolean {
  if (typeof subtype !== 'string') return false;
  return (RETIREMENT_SUBTYPES as readonly string[]).includes(subtype.toLowerCase());
}

// ─── Field schemas ───────────────────────────────────────────────────────────────────────────

const BirthYearSchema = z.number().int().min(RETIREMENT_MIN_BIRTH_YEAR).max(RETIREMENT_MAX_BIRTH_YEAR);
const BirthMonthSchema = z.number().int().min(1).max(12);
const AgeSchema = z.number().int().min(RETIREMENT_MIN_AGE).max(RETIREMENT_MAX_AGE);
const GrowthBpSchema = z.number().int().min(0).max(RETIREMENT_MAX_GROWTH_BP);
const AccountIdSchema = z.string().min(1);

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

// ─── Requests and answers ────────────────────────────────────────────────────────────────────

/**
 * `PUT /retirement`: the whole form. The settings row is replaced and the linked accounts become exactly `accountIds`
 * (zero to `RETIREMENT_MAX_ACCOUNTS`, distinct). "Birth not after today" and the eligibility of each account are the
 * route's rules.
 */
export const RetirementSettingsRequestSchema = z
  .strictObject({
    ...SettingsFields,
    accountIds: z
      .array(AccountIdSchema)
      .max(RETIREMENT_MAX_ACCOUNTS)
      .superRefine((ids, ctx) => {
        if (new Set(ids).size !== ids.length) {
          ctx.addIssue({ code: 'custom', message: 'must not link an account twice' });
        }
      }),
  })
  .superRefine(refuseAgeOrder);
export type RetirementSettingsRequest = z.infer<typeof RetirementSettingsRequestSchema>;

/** The stored settings as the answer shows them. */
export const RetirementSettingsSchema = z
  .strictObject({
    ...SettingsFields,
    accountIds: z.array(AccountIdSchema).max(RETIREMENT_MAX_ACCOUNTS),
  })
  .superRefine(refuseAgeOrder);
export type RetirementSettings = z.infer<typeof RetirementSettingsSchema>;

/** One account the picker may offer: an investment account, not a liability, with a retirement subtype. */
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
