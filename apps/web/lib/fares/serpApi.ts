// Fare watching (FW1) — THE ONLY NETWORK CODE OF THE FEATURE. One function, `searchFares`, sends one
// request to the fare source for one search and turns whatever comes back into a check outcome. The
// daily step (`lib/fareWatch.ts`) is its only caller; no route, page or component imports this file.
//
// ─── WHAT THE REQUEST CARRIES ─────────────────────────────────────────────────────────────────
//
// `GET https://serpapi.com/search` with exactly eleven query keys (SPEC.md Q11): the engine, the two
// comma-joined airport lists, the two dates, the trip type (1, round trip), the passenger count, the
// currency, the two locale keys and the key. The search's parts are the planner's output and nothing
// else, so no member name, plan name, typed place name, user id or ledger text can reach the source:
// there is no argument through which one could be passed. One request per search, never a second one
// for the return leg (the round-trip price is on the outbound list), and none of the source's slower or
// uncached modes, so a cached answer (free per the source) is allowed.
//
// ─── WHAT CAN GO WRONG, AND WHAT IS KEPT OF IT ────────────────────────────────────────────────
//
// Every failure becomes one fixed class word (Q11): a non-200 is `http`; an abort or the 20-second
// timer is `timeout`; any other thrown fetch is `network`; a 200 whose body is not JSON is `bad_body`;
// the parser (contract `parseSerpResponse`) turns a body that is not an object into `bad_body`, a body
// with an `error` text into `api_error` and a body with no usable price into `empty`. The error's own
// text, the request URL and the key are never returned, never stored and never logged: an error thrown
// by a fetch can quote the whole URL, key included, so it is caught and dropped, never read. The one
// log line is a fixed sentence with the class word.
//
// ─── THE SEAM ─────────────────────────────────────────────────────────────────────────────────
//
// `fetch` is an argument, never the global read here: the step passes the platform's in production and
// every test passes a stub fed from fixture JSON, while the test files make the global throw so a
// missed stub fails loudly instead of reaching the network.

import { parseSerpResponse, type FareParseResult, type FareSearchParts } from '@b8/contracts/fares';
import { createLogger } from '../logger';

const log = createLogger('fare-search');

/** The source's endpoint. Stated once, here only. */
const ENDPOINT = 'https://serpapi.com/search';

/** How long one request may take before it is abandoned as `timeout`. */
export const FARE_TIMEOUT_MS = 20 * 1000;

/** The narrow fetch this module needs: a URL text and an abort signal. The platform fetch satisfies it. */
export type FareFetch = (url: string, init: { method: 'GET'; signal: AbortSignal }) => Promise<Response>;

/** What one search attempt yields: the parser's three outcomes plus the three transport failures. */
export type FareSearchOutcome = FareParseResult | { status: 'failed'; failure: 'http' | 'timeout' | 'network' };

/** The request URL for one search. Exported for the tests that pin its exact key set. */
export function fareRequestUrl(search: FareSearchParts, apiKey: string): string {
  const url = new URL(ENDPOINT);
  const params: [string, string][] = [
    ['engine', 'google_flights'],
    ['departure_id', search.departureIds],
    ['arrival_id', search.arrivalIds],
    ['outbound_date', search.outboundDate],
    ['return_date', search.returnDate],
    ['type', '1'],
    ['adults', String(search.adults)],
    ['currency', 'USD'],
    ['hl', 'en'],
    ['gl', 'us'],
    ['api_key', apiKey],
  ];
  for (const [k, v] of params) url.searchParams.set(k, v);
  return url.toString();
}

const isAbort = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && 'name' in err && ((err as { name: unknown }).name === 'AbortError' || (err as { name: unknown }).name === 'TimeoutError');

/**
 * One search, one request. Resolves on every path (never rejects) with the outcome to store. The timer
 * is a plain `setTimeout` over an `AbortController`, cleared on every path, so a test can advance it with
 * fake timers and nothing waits for real.
 */
export async function searchFares(args: { fetch: FareFetch; apiKey: string; search: FareSearchParts }): Promise<FareSearchOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FARE_TIMEOUT_MS);
  try {
    let response: Response;
    try {
      response = await args.fetch(fareRequestUrl(args.search, args.apiKey), { method: 'GET', signal: controller.signal });
    } catch (err) {
      return failed(isAbort(err) || controller.signal.aborted ? 'timeout' : 'network');
    }
    if (response.status !== 200) return failed('http');
    let text: string;
    try {
      text = await response.text();
    } catch (err) {
      return failed(isAbort(err) || controller.signal.aborted ? 'timeout' : 'network');
    }
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return failed('bad_body');
    }
    const outcome = parseSerpResponse(body);
    if (outcome.status === 'failed') log.warn('fare search failed', { failure: outcome.failure });
    return outcome;
  } finally {
    clearTimeout(timer);
  }
}

function failed(failure: 'http' | 'timeout' | 'network' | 'bad_body'): FareSearchOutcome {
  log.warn('fare search failed', { failure });
  return { status: 'failed', failure };
}
