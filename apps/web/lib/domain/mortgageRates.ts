// Mortgage rates (MR1) — the pure rules of the "Refinance rates" dialog on /properties: which published
// rows are readings, when a series is too old for its own frequency, which readings a range shows, and
// the fixed words. No database, no network, no `next/*` and no clock (the caller passes today), so the
// server and the browser can both import it.
//
// ─── A RATE STAYS TEXT ────────────────────────────────────────────────────────────────────────
//
// What the screen prints is the string the source published, character for character. A JS number is
// made from it in one place only, `ratesChartView`, to place a point and fit an axis. No difference,
// average or derived rate is computed anywhere.
//
// ─── A MISSING READING IS ABSENT ──────────────────────────────────────────────────────────────
//
// The source marks a day without a reading in ways its documentation does not list, so the rule is the
// other way round: a row counts only when the CONTRACT's own date and rate checks accept it, and every
// other row is "no reading". It is never turned into 0. Using the contract's checks here, not a second
// pattern beside them, is what keeps "parsed" and "allowed in the response" one definition.
//
// ─── DATES ARE CALENDAR DAYS ──────────────────────────────────────────────────────────────────
//
// Fixed-width `YYYY-MM-DD` text compares chronologically, so windows and order are decided on the text.
// Only the x position and an age in days need arithmetic, and both use UTC midnights, where every day
// is exactly 24 hours: no device zone and no daylight saving change can move a date or an age by one.

import {
  MortgageRatePointSchema,
  type MortgageRatePoint,
  type MortgageSeries,
  type MortgageSeriesId,
  type MortgageSeriesReason,
} from '@b8/contracts/mortgageRates';

// ─── The words ─────────────────────────────────────────────────────────────────────────────────

/** What each series is. `name` is the one name used by the legend, the tooltip and the series block. */
export const MORTGAGE_SERIES_INFO: Record<
  MortgageSeriesId,
  { name: string; publisher: string; coverage: string; copyright: string }
> = {
  OBMMIC30YF: {
    name: '30-year conforming, daily',
    publisher: 'Optimal Blue',
    coverage:
      'Average of actual rate locks on business days: conventional conforming 30-year fixed loans on single-unit owner-occupied homes, purchase and rate/term refinance, cash-out excluded. Not a second-home rate.',
    copyright: 'Copyright Optimal Blue, LLC',
  },
  MORTGAGE30US: {
    name: '30-year fixed, weekly',
    publisher: 'Freddie Mac',
    coverage:
      'Weekly average for conventional conforming purchase loans, not refinance, published Thursdays. Built from loan applications since November 2022 and from a lender survey before that. Owner occupancy is implied by Freddie Mac, not stated. Not a second-home rate.',
    copyright: 'Copyright Freddie Mac',
  },
};

/** What neither series is. Shown in every state of the dialog. */
export const MORTGAGE_RATES_SCOPE =
  'Neither series is a second-home rate. Lenders usually price second homes and investment properties higher. Information only.';

/** The sentence the source's API terms require to be shown prominently, word for word. */
export const MORTGAGE_RATES_NOTICE =
  'This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis.';

const UNREADABLE = 'The rate source sent a response that could not be read.';

/** Why a series has no history, in words. The reason is a closed set, so no upstream text is ever shown. */
export const MORTGAGE_REASON_MESSAGE: Record<MortgageSeriesReason, string> = {
  rejected: 'The rate source rejected the request. Check the key on the server.',
  rate_limited: 'The rate source is limiting requests. Try again in a minute.',
  upstream_error: 'The rate source returned an error.',
  timeout: 'The rate source did not answer in time.',
  network: 'The rate source could not be reached.',
  too_large: UNREADABLE,
  bad_response: UNREADABLE,
  truncated: UNREADABLE,
  no_data: 'The rate source sent no readings.',
};

// ─── Days ──────────────────────────────────────────────────────────────────────────────────────

const DAY_MS = 86_400_000;

/**
 * A `YYYY-MM-DD` day as UTC midnight in milliseconds. `setUTCFullYear` and not `Date.UTC`, which reads a
 * year below 100 as 19xx; the contract sets no lower bound on a year.
 */
function dayMs(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(0).setUTCFullYear(y, m - 1, d);
}

/**
 * The age in days from which a series is stale for its own frequency. Daily: a weekend, a holiday on
 * either side of it and the one-day publication lag still fit in 7 days. Weekly: a release moved by a
 * holiday still fits in 10.
 */
const STALE_FROM_DAYS: Record<MortgageSeriesId, number> = { OBMMIC30YF: 8, MORTGAGE30US: 11 };

/** The age of `lastDate` on `today` when that is stale, else null. A date after today is not stale. */
export function staleDaysOf(id: MortgageSeriesId, lastDate: string, today: string): number | null {
  const age = Math.round((dayMs(today) - dayMs(lastDate)) / DAY_MS);
  return age >= STALE_FROM_DAYS[id] ? age : null;
}

// ─── Parsing one series ────────────────────────────────────────────────────────────────────────

export type ParsedObservations =
  | { ok: true; points: MortgageRatePoint[] }
  | { ok: false; reason: Extract<MortgageSeriesReason, 'bad_response' | 'truncated' | 'no_data'> };

const { date: DateCheck, rate: RateCheck } = MortgageRatePointSchema.shape;

/** One upstream row as a point, or null when it is not a reading. Its other fields are never looked at. */
function pointOf(row: unknown): MortgageRatePoint | null {
  if (typeof row !== 'object' || row === null) return null;
  const { date, value } = row as { date?: unknown; value?: unknown };
  const day = DateCheck.safeParse(date);
  const rate = RateCheck.safeParse(value);
  return day.success && rate.success ? { date: day.data, rate: rate.data } : null;
}

/**
 * The source's parsed JSON body as points, oldest first.
 *
 * `count` IS COMPARED WITH THE RAW ROWS, before any row is dropped: it is the source's own statement of
 * how many rows the history has, so a larger one means rows are missing and nothing is shown, because a
 * partial history looks exactly like a whole one.
 *
 * A DATE WITH TWO DIFFERENT VALUES HAS NO READING. Keeping either would let arrival order decide which
 * rate is shown; the same value twice is one reading.
 */
export function parseObservations(body: unknown): ParsedObservations {
  if (typeof body !== 'object' || body === null) return { ok: false, reason: 'bad_response' };
  const { count, observations } = body as { count?: unknown; observations?: unknown };
  if (!Array.isArray(observations)) return { ok: false, reason: 'bad_response' };
  if (typeof count !== 'number' || !Number.isInteger(count) || count < observations.length) {
    return { ok: false, reason: 'bad_response' };
  }
  if (count > observations.length) return { ok: false, reason: 'truncated' };

  const rateByDate = new Map<string, string | null>();
  for (const row of observations) {
    const point = pointOf(row);
    if (point === null) continue;
    const seen = rateByDate.get(point.date);
    rateByDate.set(point.date, seen === undefined || seen === point.rate ? point.rate : null);
  }
  const points: MortgageRatePoint[] = [];
  for (const [date, rate] of rateByDate) if (rate !== null) points.push({ date, rate });
  if (points.length === 0) return { ok: false, reason: 'no_data' };
  points.sort((a, b) => (a.date < b.date ? -1 : 1));
  return { ok: true, points };
}

// ─── The chart ─────────────────────────────────────────────────────────────────────────────────

export type RatesRange = '1y' | '5y' | 'all';

/** One charted reading: `y` places the point and is never printed; `text` is the published string. */
export interface RateReading {
  y: number;
  text: string;
}

/** One date in the window. A series with no reading that day has no key: nothing is carried forward. */
export interface RatesRow {
  x: number;
  date: string;
  daily?: RateReading;
  weekly?: RateReading;
}

export interface RatesChartView {
  rows: RatesRow[];
  xDomain: [number, number];
  yDomain: [number, number];
}

const RANGE_YEARS: Record<Exclude<RatesRange, 'all'>, number> = { '1y': 1, '5y': 5 };

/** The same calendar day `years` earlier. 29 February becomes 28: the target is never a leap year here. */
function yearsBefore(day: string, years: number): string {
  const year = String(Math.max(0, Number(day.slice(0, 4)) - years)).padStart(4, '0');
  const monthDay = day.slice(5);
  return `${year}-${monthDay === '02-29' ? '02-28' : monthDay}`;
}

/**
 * The two histories merged onto one time axis for `range`, or null when neither is available.
 *
 * THE WINDOW ENDS AT THE NEWEST READING, not at today, so a source that stopped long ago still shows its
 * last year and not an empty plot. The y domain is fitted to the readings in the window and not forced
 * to zero, with at least a quarter point of room so that equal readings stay a visible line.
 */
export function ratesChartView(series: readonly MortgageSeries[], range: RatesRange): RatesChartView | null {
  let last = '';
  for (const s of series) if (s.status === 'ok' && s.lastDate > last) last = s.lastDate;
  if (last === '') return null;
  const first = range === 'all' ? '' : yearsBefore(last, RANGE_YEARS[range]);

  const byDate = new Map<string, RatesRow>();
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of series) {
    if (s.status !== 'ok') continue;
    const key = s.id === 'OBMMIC30YF' ? 'daily' : 'weekly';
    for (const { date, rate } of s.points) {
      if (date < first) continue;
      const row: RatesRow = byDate.get(date) ?? { x: dayMs(date), date };
      const y = Number(rate);
      row[key] = { y, text: rate };
      byDate.set(date, row);
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
  }
  // Never empty: the newest reading itself is always inside its own window.
  const rows = [...byDate.values()].sort((a, b) => a.x - b.x);
  const pad = Math.max((hi - lo) * 0.1, 0.25);
  const xLo = rows[0].x;
  const xHi = rows[rows.length - 1].x;
  return {
    rows,
    xDomain: xLo === xHi ? [xLo - DAY_MS, xHi + DAY_MS] : [xLo, xHi],
    yDomain: [Math.max(0, lo - pad), hi + pad],
  };
}

// ─── The axis ticks ────────────────────────────────────────────────────────────────────────────

/** A tick with its words, so that no two ticks of one axis can carry the same label. */
export interface AxisTick {
  value: number;
  label: string;
}

/** The first step that cuts `span` into at most six parts, else the last one. */
const stepFor = (span: number, steps: readonly number[]) => steps.find((s) => span / s <= 6) ?? steps[steps.length - 1];

/**
 * Ticks on the first of a month in UTC, a whole number of months apart: years on a long axis, months on a
 * short one. A window too short to hold two of them is labelled by the days at its two ends.
 */
export function dateTicks([from, to]: readonly [number, number]): AxisTick[] {
  const monthOf = (ms: number) => new Date(ms).getUTCFullYear() * 12 + new Date(ms).getUTCMonth();
  const step = stepFor(monthOf(to) - monthOf(from), [1, 2, 3, 6, 12, 24, 60, 120, 240]);
  const label = (ms: number, parts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-US', { ...parts, year: 'numeric', timeZone: 'UTC' }).format(ms);
  const ticks: AxisTick[] = [];
  for (let month = Math.ceil(monthOf(from) / step) * step; month <= monthOf(to); month += step) {
    const value = new Date(0).setUTCFullYear(Math.floor(month / 12), month % 12, 1);
    if (value >= from && value <= to) ticks.push({ value, label: label(value, step >= 12 ? {} : { month: 'short' }) });
  }
  return ticks.length >= 2 ? ticks : [from, to].map((value) => ({ value, label: label(value, { month: 'short', day: 'numeric' }) }));
}

/** Percent ticks on round values inside the domain, whose own ends are not round. */
export function rateTicks([lo, hi]: readonly [number, number]): AxisTick[] {
  const step = stepFor(hi - lo, [0.1, 0.25, 0.5, 1, 2, 5, 10, 20]);
  const ticks: AxisTick[] = [];
  for (let k = Math.ceil(lo / step); k * step <= hi; k += 1) {
    // Through two decimals and back, so 3 × 0.1 is not labelled 0.30000000000000004%.
    const value = Number((k * step).toFixed(2));
    ticks.push({ value, label: `${value}%` });
  }
  return ticks;
}
