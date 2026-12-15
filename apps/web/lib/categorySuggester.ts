import Anthropic from '@anthropic-ai/sdk';
import db from './db';
import { visibleTransactions } from './giftReadPath';
import { createLogger } from './logger';
import { createProposal } from './proposalStore';
import {
  CORRECTION_WINDOW_DAYS, MAX_EXAMPLES, PRECEDENT_LOOKBACK_DAYS, SUGGEST_MAX_TOKENS, SUGGEST_MODEL,
  buildPrompt, historySuggestions, parseModelReply, sampleExamples, selectEvidence,
  type CorrectionCandidate, type FiledExample, type PrecedentCandidate, type Suggestion, type UnfiledRow,
} from './domain/categorySuggest';

const log = createLogger('categorySuggester');

/** A suggestion waits a week for the owner; the next run after that makes a fresh one. */
const SUGGESTION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Per run. The backlog drains over a few syncs rather than in one large request. */
const MAX_ROWS = 60;
const MAX_MODEL_ROWS = 40;
// The model id, its reply budget and MAX_EXAMPLES live in lib/domain/categorySuggest.ts, where the
// hand-run eval can import them without importing the database.

/**
 * NO GIFT ROW, IN EITHER DIRECTION (P7-41b). The suggester's history goes into a model prompt sent to
 * a third party and into the `rationale` stored on every proposal ("You filed N of M earlier …"),
 * which any viewer may read later. A row held by an unrevealed gift is therefore neither a filed
 * example, a precedent, a correction's subject nor an unfiled row to suggest for: every read goes
 * through `visibleTransactions(null)` and drops `gift_masked` rows. Read as nobody in particular, because a suggestion is made for whoever
 * opens the app next.
 */
const SUGGESTER_ROWS = visibleTransactions(null);

/**
 * Suggest categories for unfiled transactions, as proposals the owner confirms one tap at a time.
 *
 * Called after a sync — the daily job's and the Sync button's — so new arrivals have a suggestion
 * by the time anyone looks. It never throws: a suggestion is a convenience, and nothing about a
 * sync may fail because the model is unreachable. Without ANTHROPIC_API_KEY it still makes the
 * history-based suggestions and skips the model.
 *
 * THE SAME UNFILED PREDICATE AS THE DASHBOARD (`readStats` / `readUncategorized` in overviewRead):
 * no category, not hidden, on a tracked account. Suggesting for a row the card does not count would
 * put a suggestion where nobody looks.
 */
export async function suggestCategories(now: Date = new Date()): Promise<{ history: number; model: number }> {
  try {
    // 1. CLOSE THIS SUGGESTER'S OWN STALE PROPOSALS — lapsed, or about a row since filed — so a fresh
    //    one can be made (one pending proposal per transaction is enforced by an index). Only
    //    system-made ones (`proposed_by IS NULL`): a proposal from the chat is the owner's own and is
    //    left alone. Closed as 'rejected', the only "not applied" decision the table has.
    await db.query(
      `UPDATE agent_proposals p
          SET decided_at = $1, decision = 'rejected'
        WHERE p.decided_at IS NULL AND p.proposed_by IS NULL AND p.kind = 'categorize_transaction'
          AND (p.expires_at <= $1
               OR EXISTS (SELECT 1 FROM transactions t WHERE t.id = p.subject_id AND t.mapped_category IS NOT NULL))`,
      [now]
    );

    // 2. The unfiled rows that have no pending proposal — newest first, so today's arrivals lead.
    const unfiled = await db.query<{
      id: number; date: string; amount: string; name: string | null; merchant: string | null; plaid_category: string | null; account_id: string;
    }>(
      `SELECT t.id, t.date::text, t.amount::text, t.name, NULLIF(t.merchant_name, '') AS merchant, t.plaid_category, t.account_id
         FROM ${SUGGESTER_ROWS} t
         JOIN accounts a ON a.id = t.account_id AND a.track_transactions = TRUE
        WHERE t.mapped_category IS NULL AND t.hidden = FALSE AND NOT t.gift_masked
          AND NOT EXISTS (SELECT 1 FROM agent_proposals p
                           WHERE p.kind = 'categorize_transaction' AND p.subject_id = t.id AND p.decided_at IS NULL)
        ORDER BY t.date DESC, t.id DESC
        LIMIT $1`,
      [MAX_ROWS]
    );
    if (unfiled.rows.length === 0) return { history: 0, model: 0 };
    const rows: UnfiledRow[] = unfiled.rows.map((r) => ({
      id: r.id, date: r.date, amount: Number(r.amount), name: r.name, merchant: r.merchant, plaidCategory: r.plaid_category,
      accountId: r.account_id,
    }));

    // 3. History: the owner's own filings of the same merchants over the past year.
    //    ORDERED (AI1): the same rows feed the model's general examples, which are the first
    //    MAX_EXAMPLES distinct merchant/category pairs in read order. Unordered, Postgres chose which
    //    80 the model saw, and two runs over unchanged data could send different requests. Newest
    //    first, ties by the larger id, so the examples are the owner's current habits. The predicate
    //    is unchanged; the history counts do not depend on the order.
    const filedRes = await db.query<{ merchant: string | null; name: string | null; category: string }>(
      `SELECT NULLIF(t.merchant_name, '') AS merchant, t.name, t.mapped_category AS category
         FROM ${SUGGESTER_ROWS} t
        WHERE t.mapped_category IS NOT NULL AND NOT t.gift_masked
          AND t.date >= $1::date - INTERVAL '365 days'
        ORDER BY t.date DESC, t.id DESC`,
      [now.toISOString().slice(0, 10)]
    );
    const filed: FiledExample[] = filedRes.rows;
    const fromHistory = historySuggestions(rows, filed);

    // 4. Each history suggestion becomes a proposal NOW, before the model is asked, so a model or
    //    read failure below cannot take this run's history proposals down with it. `observed` is
    //    what the confirm path re-checks: still unfiled.
    for (const s of fromHistory) await propose(s, now);

    // 5. The model, for the rest — only when a key is configured.
    const answered = new Set(fromHistory.map((s) => s.transactionId));
    const forModel = rows.filter((r) => !answered.has(r.id)).slice(0, MAX_MODEL_ROWS);
    let fromModel: Suggestion[] = [];
    if (forModel.length > 0 && process.env.ANTHROPIC_API_KEY) {
      try {
        fromModel = await askModel(forModel, filed, now);
      } catch (err) {
        // Its own catch: the history proposals above are already made and stay made.
        log.error('model suggestions failed', { error: err instanceof Error ? err.message : String(err) });
      }
    }
    for (const s of fromModel) await propose(s, now);

    log.info('suggested categories', { history: fromHistory.length, model: fromModel.length });
    return { history: fromHistory.length, model: fromModel.length };
  } catch (err) {
    log.error('suggestion run failed', { error: err instanceof Error ? err.message : String(err) });
    return { history: 0, model: 0 };
  }
}

function propose(s: Suggestion, now: Date) {
  return createProposal({
    subjectId: s.transactionId,
    proposed: { category: s.category },
    observed: { category: null },
    rationale: s.rationale,
    proposedBy: null,
    now,
    ttlMs: SUGGESTION_TTL_MS,
  });
}

/**
 * One request to the model for the whole batch, each row carrying its own precedents and
 * corrections (AI1). The evidence is read here, only when the model is actually going to be asked.
 *
 * WHAT IS READ, AND WHAT IS NOT SENT. Both reads go through SUGGESTER_ROWS and drop `gift_masked`
 * rows, as the history read does: a gift-held row is never a precedent, a correction's subject or
 * an example. They select `account_id` only so the pure selection can compute `sameAccount`; the
 * id itself, and every account name, institution and mask, never leave this process — the prompt
 * carries the booleans, the log line carries counts. Nothing is joined to `accounts`: tracking is
 * asked with EXISTS, so no row can be listed twice.
 */
async function askModel(forModel: readonly UnfiledRow[], filed: readonly FiledExample[], now: Date): Promise<Suggestion[]> {
  const categories = (await db.query<{ name: string }>('SELECT name FROM budget_categories ORDER BY name')).rows.map((c) => c.name);
  const examples = sampleExamples(filed, MAX_EXAMPLES);

  // The window the precedents can come from: PRECEDENT_LOOKBACK_DAYS before the oldest row asked
  // about, up to the newest one. Each row's own, narrower window is applied by `selectPrecedents`.
  // `YYYY-MM-DD` strings order as dates, so no `Date` is built from them.
  const dates = forModel.map((r) => r.date).sort();
  const precedentRes = await db.query<{
    id: number; date: string; amount: string; name: string | null; merchant: string | null;
    category: string; account_id: string; gift_masked: boolean;
  }>(
    `SELECT t.id, t.date::text, t.amount::text, t.name, NULLIF(t.merchant_name, '') AS merchant,
            t.mapped_category AS category, t.account_id, t.gift_masked
       FROM ${SUGGESTER_ROWS} t
      WHERE t.mapped_category IS NOT NULL AND t.hidden = FALSE AND NOT t.gift_masked
        AND EXISTS (SELECT 1 FROM accounts a WHERE a.id = t.account_id AND a.track_transactions = TRUE)
        AND t.date >= $1::date - $3::int AND t.date < $2::date
      ORDER BY t.date DESC, t.id DESC`,
    [dates[0], dates[dates.length - 1], PRECEDENT_LOOKBACK_DAYS]
  );
  const precedents: PrecedentCandidate[] = precedentRes.rows.map((r) => ({
    id: r.id, date: r.date, amount: Number(r.amount), name: r.name, merchant: r.merchant,
    category: r.category, accountId: r.account_id, giftMasked: r.gift_masked,
  }));

  // This suggester's own rejected proposals (`proposed_by IS NULL`, the same test step 1 and
  // `loadSuggestions` use for "made by the suggester") whose subject is now filed, visible, not
  // hidden and on a tracked account. "Filed DIFFERENTLY" and the category list are checked again by
  // `selectCorrections`; the window is `now`'s, inclusive. The subject is read through
  // SUGGESTER_ROWS like every other row here — joining the proposal to `transactions` directly is
  // exactly the read that would put a held gift's merchant into the prompt.
  const correctionRes = await db.query<{
    proposal_id: string; suggested: string | null; decided_at: Date; subject_id: number; date: string; amount: string;
    name: string | null; merchant: string | null; filed_as: string; account_id: string; gift_masked: boolean;
  }>(
    `SELECT p.id AS proposal_id, p.proposed->>'category' AS suggested, p.decided_at,
            t.id AS subject_id, t.date::text, t.amount::text, t.name, NULLIF(t.merchant_name, '') AS merchant,
            t.mapped_category AS filed_as, t.account_id, t.gift_masked
       FROM agent_proposals p
       JOIN ${SUGGESTER_ROWS} t ON t.id = p.subject_id
      WHERE p.kind = 'categorize_transaction' AND p.decision = 'rejected'
        AND p.proposed_by IS NULL
        AND p.decided_at >= $1::timestamptz - make_interval(days => $2::int) AND p.decided_at <= $1::timestamptz
        AND t.mapped_category IS NOT NULL AND t.mapped_category IS DISTINCT FROM p.proposed->>'category'
        AND t.hidden = FALSE AND NOT t.gift_masked
        AND EXISTS (SELECT 1 FROM accounts a WHERE a.id = t.account_id AND a.track_transactions = TRUE)
      ORDER BY p.decided_at DESC, p.id`,
    [now, CORRECTION_WINDOW_DAYS]
  );
  const corrections: CorrectionCandidate[] = correctionRes.rows.map((r) => ({
    proposalId: r.proposal_id, subjectId: r.subject_id, date: r.date, amount: Number(r.amount), name: r.name,
    merchant: r.merchant, accountId: r.account_id, suggested: r.suggested, filedAs: r.filed_as,
    decidedAt: new Date(r.decided_at).toISOString(), giftMasked: r.gift_masked,
  }));

  const evidence = selectEvidence(forModel, precedents, corrections, categories, now);
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const response = await anthropic.messages.create({
    model: SUGGEST_MODEL,
    max_tokens: SUGGEST_MAX_TOKENS,
    messages: [{ role: 'user', content: buildPrompt(forModel, categories, examples, evidence) }],
  });
  const text = response.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  const fromModel = parseModelReply(text, new Set(forModel.map((r) => r.id)), categories);
  log.info('model suggestions', {
    asked: forModel.length, answered: fromModel.length,
    inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens,
  });
  return fromModel;
}

/**
 * The pending suggestions for these transactions, for the rows that show them: transaction id →
 * the proposal to confirm, its category and why. Only this suggester's own (`proposed_by IS NULL`)
 * and only while confirmable.
 */
export async function loadSuggestions(transactionIds: readonly number[], now: Date = new Date()) {
  const map = new Map<number, { proposalId: string; category: string; rationale: string | null }>();
  if (transactionIds.length === 0) return map;
  const r = await db.query<{ id: string; subject_id: number; category: string | null; rationale: string | null }>(
    `SELECT id, subject_id, proposed->>'category' AS category, rationale
       FROM agent_proposals
      WHERE kind = 'categorize_transaction' AND decided_at IS NULL AND proposed_by IS NULL
        AND expires_at > $2 AND subject_id = ANY($1)`,
    [transactionIds, now]
  );
  for (const row of r.rows) {
    if (row.category) map.set(row.subject_id, { proposalId: row.id, category: row.category, rationale: row.rationale });
  }
  return map;
}
