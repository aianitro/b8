import type { NextRequest } from 'next/server';
import db from '@/lib/db';
import { createLogger } from '@/lib/logger';
import { isUsableKey, loadMortgageRates } from '@/lib/mortgageRatesFetch';
import { authorize } from '@/lib/requestAuth';
import type { MortgageRates, MortgageRatesResponse } from '@b8/contracts/mortgageRates';

// Never prerendered: a build that ran this handler would make the outbound call and freeze its answer.
export const dynamic = 'force-dynamic';

const log = createLogger('mortgage-rates');

/** Every answer of this route. `no-store` on all of them: the source's terms forbid keeping its data. */
const respond = (body: MortgageRatesResponse, status = 200): Response =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

const refuse = (status: number, code: string, message: string): Response =>
  respond({ success: false, error: { code, message } }, status);

/**
 * `GET /api/v1/mortgage-rates` (MR1) — two published 30-year rate histories, read from the source for this
 * request and kept nowhere. No parameter; a query string is ignored and never forwarded.
 *
 * THE ORDER MATTERS. The caller is checked first, so an anonymous request costs no query and no outbound
 * call even if the boundary in `proxy.ts` were bypassed. The key is checked second, so a server without
 * one answers `not_configured` without touching the database or the network. Only then is today read,
 * from Postgres and not from Node, because the staleness of a rate must use the same calendar day as the
 * rest of the app (Node's UTC day is already tomorrow in the evening).
 *
 * A source failure is a 200 with that series marked unavailable. The 500 is for this server's own
 * failures, and its text is fixed: the caught error is neither returned nor logged.
 */
export async function GET(req: NextRequest): Promise<Response> {
  try {
    const caller = await authorize(req);
    if (!caller.ok) {
      return refuse(caller.status, caller.code,
        caller.status === 401 ? 'This request carried no valid session.' : 'This credential may not read this.');
    }
    const apiKey = process.env.FRED_API_KEY;
    if (!isUsableKey(apiKey)) return respond({ success: true, data: { state: 'not_configured' } });
    const { rows } = await db.query<{ today: string }>(`SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD') AS today`);
    const data: MortgageRates = await loadMortgageRates({ apiKey, fetchImpl: fetch, today: rows[0].today });
    return respond({ success: true, data });
  } catch {
    log.error('request failed');
    return refuse(500, 'INTERNAL_ERROR', 'The rates could not be loaded.');
  }
}
