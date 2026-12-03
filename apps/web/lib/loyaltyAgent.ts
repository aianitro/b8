// The chat agent's loyalty tool (P8-42h) — the reading half of `get_loyalty_summary`: the three
// loyalty loaders, today's date from Postgres, and the pure projection in `domain/loyaltyAgent.ts`.
//
// ─── REUSED LOADERS, ONE NEW READ ─────────────────────────────────────────────────────────────
//
// The tool sees the loyalty picture exactly as /travel does, because it reads it through the same
// loaders: `loadOverview` (members, programs, memberships with their current reading, instruments),
// `loadLoyaltyExpiry` (the 42g findings) and `loadTransfers` (the listed transfers). No second
// "current reading" is derived here; the loaders' newest-wins answer is the one the model gets.
// The only statement of this file's own is CURRENT_DATE as text, so "expired" is decided on
// Postgres's calendar and never on the server's clock or zone.
//
// ─── GIFT-SAFE BY CONSTRUCTION ────────────────────────────────────────────────────────────────
//
// This file takes no viewer and reads no ledger row. The one ledger-derived fact in the result, a
// missing-certificate finding, comes from the 42g loader over the 42b fee watch, which reads the
// card's rows as viewer null with held rows excluded for everyone — so the finding is identical for
// both users and every token, and the projection emits it with no date (SPEC.md D5).
//
// ─── READ-ONLY, AND QUIET ON FAILURE ──────────────────────────────────────────────────────────
//
// Nothing here writes, locks, proposes, mails, pushes or calls a model. If a loader or the date read
// throws, the model gets one fixed sentence telling it not to estimate, the chat turn carries on,
// and the log gets one fixed line: never the error's text (which can quote a row), never an id,
// never the result.

import db from './db';
import { createLogger } from './logger';
import { loadOverview } from './loyaltyStore';
import { loadLoyaltyExpiry } from './loyaltyAlertStore';
import { loadTransfers } from './loyaltyTransferStore';
import {
  LOYALTY_AGENT_INPUT_ERROR,
  LOYALTY_AGENT_UNAVAILABLE,
  programFilterOf,
  projectLoyaltySummary,
  type LoyaltySummary,
} from './domain/loyaltyAgent';

const log = createLogger('loyalty-agent');

/** What the tool returns: the summary, or one of the two fixed refusals. */
export type LoyaltySummaryAnswer = LoyaltySummary | { error: string };

/**
 * The `get_loyalty_summary` tool. `input` is the model's arguments as sent; only `program` is read.
 * A bad input is refused before anything is read. Never throws.
 */
export async function loadLoyaltySummary(input: unknown): Promise<LoyaltySummaryAnswer> {
  const parsed = programFilterOf(input);
  if (!parsed.ok) return { ...LOYALTY_AGENT_INPUT_ERROR };
  try {
    const [overview, expiry, transfers, today] = await Promise.all([
      loadOverview(),
      loadLoyaltyExpiry(),
      loadTransfers(),
      db.query<{ today: string }>('SELECT CURRENT_DATE::text AS today').then((r) => r.rows[0].today),
    ]);
    return projectLoyaltySummary({ overview, expiry, transfers, today }, parsed.filter);
  } catch {
    log.warn('loyalty summary unavailable');
    return { ...LOYALTY_AGENT_UNAVAILABLE };
  }
}
