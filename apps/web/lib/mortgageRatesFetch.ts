// Mortgage rates (MR1) — the one place that talks to the rate source (FRED). SERVER ONLY: it is handed
// the key, so only the route imports it. It reads no environment variable and no database; the key, the
// fetch function and today are arguments, which is also how the tests run it without a network.
//
// ─── THE KEY TRAVELS IN THE URL ───────────────────────────────────────────────────────────────
//
// The source documents its key as a query parameter and in no other form. So everything that can hold
// the URL can hold the key: a fetch error's message, its `cause`, a stack, and the source's own error
// body, which may echo the request. The rule here is therefore absolute. A caught error is never read
// beyond "did the timeout fire", never logged and never rethrown; a failed body is never read; the
// result carries a reason from the contract's closed set and nothing else. The log line has the series
// id, the reason and the numeric status, and there is no field for anything more.
//
// ─── NOTHING IS KEPT ──────────────────────────────────────────────────────────────────────────
//
// The source's terms forbid storing or caching its data. There is no module-level state in this file,
// the request says `no-store`, and every call asks again. There is no retry and no last good value.
//
// ─── EACH SERIES IS JUDGED ALONE ──────────────────────────────────────────────────────────────
//
// `loadSeries` turns every failure into that series' `unavailable` value and cannot reject, so the
// `Promise.all` below cannot lose one series because of the other.

import type { MortgageRates, MortgageSeries, MortgageSeriesId, MortgageSeriesReason } from '@b8/contracts/mortgageRates';
import { parseObservations, staleDaysOf } from './domain/mortgageRates';
import { createLogger } from './logger';

/** One request's limit, connecting and reading the body together. */
export const MORTGAGE_RATES_TIMEOUT_MS = 10000;
/** The largest body read, in bytes. The full daily history is a small part of this. */
export const MORTGAGE_RATES_MAX_BYTES = 4000000;

/** Fixed on purpose: a configurable host would be a way to send the key somewhere else. */
const ENDPOINT = 'https://api.stlouisfed.org/fred/series/observations';
/** The source's own maximum. A longer history would come back with a `count` above its rows: `truncated`. */
const ROW_LIMIT = 100000;

const log = createLogger('mortgage-rates');

/** Whether a configured value has the documented form of a key. Exact: a stray space means "not set up". */
export function isUsableKey(value: string | undefined): value is string {
  return value !== undefined && /^[a-z0-9]{32}$/.test(value);
}

interface LoadOptions {
  apiKey: string | undefined;
  fetchImpl: typeof fetch;
  /** The database's calendar day, `YYYY-MM-DD`. */
  today: string;
  timeoutMs?: number;
  maxBytes?: number;
}

/** Both histories, or `not_configured` without any request when the key is not usable. Never rejects. */
export async function loadMortgageRates(options: LoadOptions): Promise<MortgageRates> {
  if (!isUsableKey(options.apiKey)) return { state: 'not_configured' };
  const { apiKey } = options;
  const [daily, weekly] = await Promise.all([
    loadSeries('OBMMIC30YF', apiKey, options),
    loadSeries('MORTGAGE30US', apiKey, options),
  ]);
  return { state: 'loaded', series: [daily, weekly] };
}

async function loadSeries(id: MortgageSeriesId, apiKey: string, options: LoadOptions): Promise<MortgageSeries> {
  const { fetchImpl, today, timeoutMs = MORTGAGE_RATES_TIMEOUT_MS, maxBytes = MORTGAGE_RATES_MAX_BYTES } = options;
  const unavailable = (reason: MortgageSeriesReason, status?: number): MortgageSeries => {
    log.warn('series unavailable', status === undefined ? { series: id, reason } : { series: id, reason, status });
    return { id, status: 'unavailable', reason };
  };

  // One signal for the whole exchange. A timer cleared when the headers arrive would let a body that
  // stalls hold the request open for ever.
  const signal = AbortSignal.timeout(timeoutMs);
  let text: string | null;
  try {
    const query = new URLSearchParams({
      series_id: id, api_key: apiKey, file_type: 'json', sort_order: 'asc', limit: String(ROW_LIMIT),
    });
    const res = await fetchImpl(`${ENDPOINT}?${query}`, { method: 'GET', cache: 'no-store', redirect: 'manual', signal });
    if (res.status !== 200) {
      // Released unread: an error body may echo the key.
      void res.body?.cancel().catch(() => {});
      return unavailable(reasonOfStatus(res.status), res.status);
    }
    text = await readBounded(res, maxBytes);
  } catch {
    // The error itself is not looked at: its message and its cause can hold the URL.
    return unavailable(signal.aborted ? 'timeout' : 'network');
  }
  if (text === null) return unavailable('too_large');

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return unavailable('bad_response');
  }
  const parsed = parseObservations(body);
  if (!parsed.ok) return unavailable(parsed.reason);
  const lastDate = parsed.points[parsed.points.length - 1].date;
  return { id, status: 'ok', points: parsed.points, lastDate, staleDays: staleDaysOf(id, lastDate, today) };
}

function reasonOfStatus(status: number): MortgageSeriesReason {
  if (status === 400) return 'rejected';
  if (status === 429) return 'rate_limited';
  // A redirect lands here too: it is not followed, because the next host would receive the key.
  return 'upstream_error';
}

/**
 * The body as text, or null once it passes `maxBytes`. Counted as it arrives and abandoned at the first
 * byte too many, so an endless body is never held in memory. A `Content-Length` header is a claim, not a
 * measurement, and is not consulted.
 */
async function readBounded(res: Response, maxBytes: number): Promise<string | null> {
  if (res.body === null) return '';
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    bytes += value.byteLength;
    if (bytes > maxBytes) {
      void reader.cancel().catch(() => {});
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}
