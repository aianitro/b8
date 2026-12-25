// Mortgage rates (MR1) — the published history of two national 30-year fixed rates, shown in the
// "Refinance rates" dialog on /properties. One endpoint (the envelope is `apiResponseSchema(...)` from
// envelope.ts, and `MortgageRatesResponseSchema` is that envelope around `MortgageRatesSchema`):
//
//   GET /api/v1/mortgage-rates    —    → MortgageRatesSchema
//
// It takes no parameter and no body; a query string is ignored and never forwarded upstream. Every
// response of the handler carries `Cache-Control: no-store`.
//
// STATUSES. 401 `UNAUTHENTICATED` without a valid credential (a read-scope bearer token may call it).
// 200 with `state: 'not_configured'` when the server has no usable source key, in which case nothing
// was asked of the source. 200 with `state: 'loaded'` when the source was asked, INCLUDING when one or
// both series failed: a source failure is data about that series, not an HTTP error, so that one
// failing series cannot take the other with it. 500 `INTERNAL_ERROR` only for an unexpected server
// failure, with a fixed message.
//
// NOTHING IS STORED. The history is read from the source on each request and kept nowhere, because the
// source's terms forbid storing it. So there is no table behind this shape, no "last good value", and
// an unavailable series has no points at all.
//
// THE SERIES. Exactly two, always in the same order: `OBMMIC30YF` (Optimal Blue, daily) and then
// `MORTGAGE30US` (Freddie Mac, weekly), whatever their status. Neither is a second-home rate.
//
// A RATE is the percent as the decimal string the source published. It is never a JSON number, never
// rounded and never reformatted, and it is greater than zero. A date with no reading is ABSENT from
// `points`; it is never sent as zero or null. `points` are strictly ascending by date, so the last one
// is the latest, and `lastDate` repeats its date.
//
// STALENESS. `staleDays` is the age of `lastDate` in whole days when that age is too old for the
// series' own frequency, and null otherwise. The server decides it from the database's calendar day;
// the thresholds are not part of this shape, and nothing here reads a clock.
//
// FAILURE REASONS are a closed set. No field anywhere carries free text from the source, because the
// source's errors can echo the request, and the request carries the key. For the same reason every
// object is strict: an extra key is exactly the key that must be refused.
//
// Not exported from index.ts and not in CONTRACT_SCHEMAS: consumers import
// `@b8/contracts/mortgageRates`. Layering: `zod`, `./envelope` and the calendar helper of `./trips`
// only. No `next/*`, no `pg`, no `lib/**`.

import { z } from 'zod';
import { apiResponseSchema } from './envelope';
import { tripDaysInMonth } from './trips';

/** The most points one series may hold; the same bound as the row limit of one source request. */
const POINTS_MAX = 100000;

const DATE_SHAPE = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/;
const RATE_SHAPE = /^[0-9]{1,2}(\.[0-9]{1,6})?$/;

/**
 * A real calendar day written `YYYY-MM-DD`, checked with integer arithmetic so that 2001-02-30 is
 * refused and not normalised into March. No year bounds: the history's start is the source's business.
 */
function isCalendarDay(text: string): boolean {
  const m = DATE_SHAPE.exec(text);
  if (m === null) return false;
  const month = Number(m[2]);
  const day = Number(m[3]);
  return month >= 1 && month <= 12 && day >= 1 && day <= tripDaysInMonth(Number(m[1]), month);
}

const DaySchema = z.string().refine(isCalendarDay, 'must be a real YYYY-MM-DD day');

/** A shape match alone admits "0" and "00.000", so a non-zero digit is required as well. */
const RateTextSchema = z
  .string()
  .refine((s) => RATE_SHAPE.test(s) && /[1-9]/.test(s), 'must be a positive percent as published');

export const MortgageSeriesIdSchema = z.enum(['OBMMIC30YF', 'MORTGAGE30US']);
export type MortgageSeriesId = z.infer<typeof MortgageSeriesIdSchema>;

/** Why a series has no history. The screen maps each to its own fixed sentence. */
export const MortgageSeriesReasonSchema = z.enum([
  'rejected',
  'rate_limited',
  'upstream_error',
  'timeout',
  'network',
  'too_large',
  'bad_response',
  'truncated',
  'no_data',
]);
export type MortgageSeriesReason = z.infer<typeof MortgageSeriesReasonSchema>;

export const MortgageRatePointSchema = z.strictObject({
  date: DaySchema,
  rate: RateTextSchema,
});
export type MortgageRatePoint = z.infer<typeof MortgageRatePointSchema>;

/** One pass over neighbours. Fixed-width `YYYY-MM-DD` text sorts chronologically. */
const PointsSchema = z
  .array(MortgageRatePointSchema)
  .min(1)
  .max(POINTS_MAX)
  .superRefine((points, ctx) => {
    for (let i = 1; i < points.length; i += 1) {
      const prev = points[i - 1];
      const cur = points[i];
      if (prev === undefined || cur === undefined || cur.date <= prev.date) {
        ctx.addIssue({ code: 'custom', message: 'dates must be strictly ascending', path: [i, 'date'] });
        return;
      }
    }
  });

const OkSeriesSchema = z
  .strictObject({
    id: MortgageSeriesIdSchema,
    status: z.literal('ok'),
    points: PointsSchema,
    lastDate: DaySchema,
    staleDays: z.number().int().positive().nullable(),
  })
  .superRefine((series, ctx) => {
    if (series.points[series.points.length - 1]?.date !== series.lastDate) {
      ctx.addIssue({ code: 'custom', message: 'must be the date of the last point', path: ['lastDate'] });
    }
  });

const UnavailableSeriesSchema = z.strictObject({
  id: MortgageSeriesIdSchema,
  status: z.literal('unavailable'),
  reason: MortgageSeriesReasonSchema,
});

export const MortgageSeriesSchema = z.discriminatedUnion('status', [OkSeriesSchema, UnavailableSeriesSchema]);
export type MortgageSeries = z.infer<typeof MortgageSeriesSchema>;

/** A series that must be the one named: this is what fixes the order of the pair. */
function seriesNamed(id: MortgageSeriesId) {
  return MortgageSeriesSchema.refine((series) => series.id === id, {
    message: `must be the ${id} series`,
    path: ['id'],
  });
}

export const MortgageRatesSchema = z.discriminatedUnion('state', [
  z.strictObject({ state: z.literal('not_configured') }),
  z.strictObject({
    state: z.literal('loaded'),
    series: z.tuple([seriesNamed('OBMMIC30YF'), seriesNamed('MORTGAGE30US')]),
  }),
]);
export type MortgageRates = z.infer<typeof MortgageRatesSchema>;

export const MortgageRatesResponseSchema = apiResponseSchema(MortgageRatesSchema);
export type MortgageRatesResponse = z.infer<typeof MortgageRatesResponseSchema>;
