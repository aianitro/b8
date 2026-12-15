// Loyalty (P8-42i15) — the pure rules of the balance history dialog on /travel: the source words, the
// exact change between two readings, which readings the chart draws, and the table's order. No
// database, no `next/*`, no clock. The dialog fetches the history; everything it shows is decided here,
// so the chart component receives ready-to-render props and never a raw payload.
//
// ─── THE CHANGE IS DECIMAL TEXT ARITHMETIC ────────────────────────────────────────────────────
//
// A balance is decimal text and stays text (see `./loyalty.ts`). The change between two readings is
// computed on the digits as BigInt integers at the unit's own scale (0 decimals for points, miles and
// nights, 2 for usd), so `0.30 - 0.10` is exactly `0.20` and a twenty-digit count keeps every digit.
// A JS `number` is never involved: it would print `0.19999…` for the first and round the second.
// Nothing is rounded anywhere, because nothing needs to be: both operands are canonical for one unit.
//
// ─── ONE UNIT ON THE CHART, EVERY UNIT IN THE TABLE ───────────────────────────────────────────
//
// A program can change its unit (a reading in miles, a later one in points). The chart plots only the
// readings in the CURRENT reading's unit, the payload's last element, because one axis cannot honestly
// carry two units; the others are listed in the table and a note says so. The change column compares a
// reading with its immediate predecessor in the whole list, and only when the two share a unit;
// otherwise it is "—", never a cross-unit difference and never the nearest same-unit reading further
// back.
//
// ─── THE ORDER IS THE SERVER'S ────────────────────────────────────────────────────────────────
//
// The payload is already oldest to newest under the shared reducer's total order (the route sorts by
// as-of, recorded time, then id, and emits neither tie-breaker). Nothing here re-sorts by date: two
// readings on one day can only be ordered by the keys the payload no longer carries, so the table is
// exactly the payload reversed, and the chart keeps the payload's order.

import type { LoyaltyObservationHistoryReading, LoyaltyUnit } from '@b8/contracts/loyalty';
import { formatBalance } from './loyalty';

// ─── Source words ──────────────────────────────────────────────────────────────────────────────

/** How each source reads in the dialog. `typed` is a person's own entry, so it reads "Manual". */
const SOURCE_LABEL: Record<string, string> = {
  email: 'Email',
  typed: 'Manual',
  screenshot: 'Screenshot',
  import: 'Import',
};

/**
 * A reading's source as a word. A value outside the four is "Other", never blank and never the raw
 * value: a source added to the schema later must not print an internal name on the page.
 */
export function sourceLabel(source: string): string {
  return Object.hasOwn(SOURCE_LABEL, source) ? SOURCE_LABEL[source] : 'Other';
}

// ─── The change ────────────────────────────────────────────────────────────────────────────────

/** Decimals a unit's canonical balance carries: two for cash, none for every count. */
const scaleOf = (unit: LoyaltyUnit) => (unit === 'usd' ? 2 : 0);

/** BigInt zero, spelled as a call: the repo's compile target predates the `0n` literal. */
const ZERO = BigInt(0);

/** A canonical balance as a scaled integer: `"2.50"` is 250, `"40"` is 40. String work, then BigInt. */
const scaled = (balance: string) => BigInt(balance.replace('.', ''));

/** A non-negative scaled integer back to canonical text at `scale` decimals. */
function unscaled(value: bigint, scale: number): string {
  if (scale === 0) return value.toString();
  const digits = value.toString().padStart(scale + 1, '0');
  return `${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
}

/**
 * The change shown beside `current`: current minus `previous`, as `+` or `-` then `formatBalance` of
 * the absolute difference, or the unsigned zero in the unit's own format when they are equal. "—" when
 * there is no previous reading or it is in another unit. Exact: see the file header.
 */
export function changeText(current: LoyaltyObservationHistoryReading, previous: LoyaltyObservationHistoryReading | null): string {
  if (previous === null || previous.unit !== current.unit) return '—';
  const diff = scaled(current.balance) - scaled(previous.balance);
  const magnitude = diff < ZERO ? -diff : diff;
  const text = formatBalance(unscaled(magnitude, scaleOf(current.unit)), current.unit);
  if (diff === ZERO) return text;
  return `${diff > ZERO ? '+' : '-'}${text}`;
}

// ─── The chart ─────────────────────────────────────────────────────────────────────────────────

/** Milliseconds in a day: the x axis is calendar days, placed in time. */
const DAY_MS = 86_400_000;

/**
 * A `YYYY-MM-DD` date as UTC midnight in milliseconds. `Date.UTC`, never `new Date(text)` formatted in
 * the device's zone, so a label cannot move by a day at the edges.
 */
export function dayValue(asOf: string): number {
  const [y, m, d] = asOf.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** An x-axis tick: the UTC calendar day of `ms`, as a short month and day, with the year when asked. */
export function tickLabel(ms: number, withYear: boolean): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC',
  }).format(ms);
}

/** One charted reading, ready to draw. `y` is for placing the point only; the text is the reading's. */
export interface HistoryPoint {
  /**
   * UTC midnight of the as-of date in ms: the time-proportional x position. A second reading of the
   * same date sits a small step to the right (see `historyView`), so its tooltip can be reached.
   */
  x: number;
  /** The balance as a number, for the y position alone. Never displayed and never summed. */
  y: number;
  asOf: string;
  /** `formatBalance` of the payload's own text, unchanged. */
  balance: string;
  source: string;
}

export interface HistoryChart {
  unit: LoyaltyUnit;
  points: HistoryPoint[];
  /** The x domain, padded so one date (or two readings on one date) is never a zero-width axis. */
  xDomain: [number, number];
  /** The y domain, fitted to the readings and padded so identical readings do not collapse it. */
  yDomain: [number, number];
  /** Whether the ticks should carry the year: the readings span more than one calendar year. */
  tickYears: boolean;
}

/** One table row, newest first. */
export interface HistoryRow {
  asOf: string;
  balance: string;
  source: string;
  change: string;
}

export interface HistoryView {
  /** Null when there are no readings: the dialog says so in words and draws no chart. */
  chart: HistoryChart | null;
  /** The "not charted" sentence when readings in another unit exist, else null. */
  note: string | null;
  rows: HistoryRow[];
}

/** A unit as a word in the note. */
const UNIT_WORD: Record<LoyaltyUnit, string> = { points: 'points', miles: 'miles', nights: 'nights', usd: 'dollars' };

/** `a`, `a and b`, `a, b and c`. */
const listed = (words: string[]) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

/**
 * The payload as the dialog draws it: the chart's points (the current unit only), the note about the
 * others, and the table rows newest first with their change against the immediate predecessor.
 */
export function historyView(readings: readonly LoyaltyObservationHistoryReading[]): HistoryView {
  const rows: HistoryRow[] = readings
    .map((r, i) => ({
      asOf: r.asOf,
      balance: formatBalance(r.balance, r.unit),
      source: sourceLabel(r.source),
      change: changeText(r, i === 0 ? null : readings[i - 1]),
    }))
    .reverse();
  if (readings.length === 0) return { chart: null, note: null, rows };

  const unit = readings[readings.length - 1].unit;
  const charted = readings.filter((r) => r.unit === unit);
  // TWO READINGS ON ONE DATE ARE TWO REACHABLE POINTS (REVIEW-1 INC-3). The tooltip follows the pointer's
  // x position, so two points at exactly one x share one tooltip and the second can never be read. The
  // second, third… reading of a date is drawn a small step to the right of the first, in payload order
  // (the later reading further right, as the step line reads): 1.5% of the charted span, at least a
  // quarter of a day, so the step is a few pixels whatever the span. This moves the plotted position
  // only; `asOf`, the tooltip and the table keep the reading's own date.
  const days = charted.map((r) => dayValue(r.asOf));
  const nudge = Math.max((Math.max(...days) - Math.min(...days)) * 0.015, DAY_MS / 4);
  const points: HistoryPoint[] = charted.map((r, i) => {
    const sameDay = charted.slice(0, i).filter((p) => p.asOf === r.asOf).length;
    return { x: days[i] + sameDay * nudge, y: Number(r.balance), asOf: r.asOf, balance: formatBalance(r.balance, r.unit), source: sourceLabel(r.source) };
  });
  const others = [...new Set(readings.filter((r) => r.unit !== unit).map((r) => UNIT_WORD[r.unit]))];
  const note = others.length === 0 ? null : `Earlier readings in ${listed(others)} are listed below, not charted.`;

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const xLo = Math.min(...xs);
  const xHi = Math.max(...xs);
  const xPad = Math.max((xHi - xLo) * 0.04, DAY_MS);
  const yLo = Math.min(...ys);
  const yHi = Math.max(...ys);
  // A fifth of the spread, or a twentieth of the level when the readings are equal, and never less
  // than one unit: identical readings stay a visible line in the middle of the plot.
  const yPad = Math.max((yHi - yLo) * 0.2, yHi * 0.05, 1);
  const tickYears = points[0].asOf.slice(0, 4) !== points[points.length - 1].asOf.slice(0, 4);

  return {
    chart: {
      unit,
      points,
      xDomain: [xLo - xPad, xHi + xPad],
      yDomain: [Math.max(0, yLo - yPad), yHi + yPad],
      tickYears,
    },
    note,
    rows,
  };
}
