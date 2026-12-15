// Loyalty (P8-42a) — household members, the program catalog with its aliases, memberships with a
// derived current balance, append-only balance observations, instruments, and (P8-42c1) the loyalty
// inbox, and (P8-42c2) reading it, and (P8-42d) reading a screenshot, and (P8-42e1) hotel stays, and
// (P8-42e1b) flights, and (P8-42e2) redemptions and elite targets, and (P8-42e2c) stay charges. The
// twenty-five endpoints, stated once:
//
//   GET   /api/v1/loyalty                                 —                                → LoyaltyOverviewResponseSchema
//   POST  /api/v1/loyalty/members                         LoyaltyMemberCreateRequestSchema → LoyaltyMemberResponseSchema (201)
//   PATCH /api/v1/loyalty/members/[id]                    LoyaltyMemberPatchRequestSchema  → LoyaltyMemberResponseSchema
//   POST  /api/v1/loyalty/programs                        LoyaltyProgramCreateRequestSchema → LoyaltyProgramResponseSchema (201)
//   PATCH /api/v1/loyalty/programs/[id]                   LoyaltyProgramPatchRequestSchema → LoyaltyProgramResponseSchema
//   POST  /api/v1/loyalty/memberships                     LoyaltyMembershipCreateRequestSchema → LoyaltyMembershipResponseSchema (201)
//   PATCH /api/v1/loyalty/memberships/[id]                LoyaltyMembershipPatchRequestSchema → LoyaltyMembershipResponseSchema
//   GET   /api/v1/loyalty/memberships/[id]/member-number  —                                → LoyaltyMemberNumberResponseSchema
//   POST  /api/v1/loyalty/memberships/[id]/observations   LoyaltyObservationCreateRequestSchema → LoyaltyMembershipResponseSchema (201)
//   POST  /api/v1/loyalty/instruments                     LoyaltyInstrumentCreateRequestSchema → LoyaltyInstrumentResponseSchema (201)
//   PATCH /api/v1/loyalty/instruments/[id]                LoyaltyInstrumentPatchRequestSchema → LoyaltyInstrumentResponseSchema
//   POST  /api/v1/loyalty/inbox/poll                      — (no body)                      → LoyaltyInboxPollResponseSchema (200 for every outcome)
//   POST  /api/v1/loyalty/inbox/read                      LoyaltyInboxReadRequestSchema (body optional) → LoyaltyInboxReadResponseSchema (200 for every outcome)
//   POST  /api/v1/loyalty/inbox/readings/[id]             LoyaltyInboxResolveRequestSchema → LoyaltyInboxResolveResponseSchema
//   POST  /api/v1/loyalty/memberships/[id]/screenshot     image bytes (JPEG, PNG or WebP)  → LoyaltyScreenshotReadResponseSchema (200 for every outcome)
//   POST  /api/v1/loyalty/memberships/[id]/screenshot/confirm LoyaltyScreenshotConfirmRequestSchema → LoyaltyMembershipResponseSchema (201)
//   POST  /api/v1/loyalty/stays                           LoyaltyStayCreateRequestSchema   → LoyaltyStayResponseSchema (201 created, 200 corrected)
//   POST  /api/v1/loyalty/inbox/bookings/[id]             LoyaltyBookingResolveRequestSchema → LoyaltyBookingResolveResponseSchema
//   POST  /api/v1/loyalty/segments                        LoyaltySegmentCreateRequestSchema → LoyaltySegmentResponseSchema (201 created, 200 corrected)
//   POST  /api/v1/loyalty/inbox/flights/[id]              LoyaltyBookingResolveRequestSchema → LoyaltyBookingResolveResponseSchema
//   PATCH /api/v1/loyalty/redemptions/[id]                LoyaltyRedemptionPatchRequestSchema → LoyaltyRedemptionResponseSchema
//   POST  /api/v1/loyalty/redemptions/[id]/screenshot     image bytes (JPEG, PNG or WebP)  → LoyaltyCashRateReadResponseSchema (200 for every read)
//   POST  /api/v1/loyalty/redemptions/[id]/screenshot/confirm LoyaltyRedemptionScreenshotConfirmRequestSchema → LoyaltyRedemptionResponseSchema
//   PUT   /api/v1/loyalty/elite-targets/[id]              LoyaltyEliteTargetRequestSchema  → LoyaltyEliteTargetResponseSchema
//   POST  /api/v1/loyalty/stays/[id]/charge               LoyaltyStayChargeRequestSchema   → LoyaltyStayChargeResponseSchema
//   POST  /api/v1/loyalty/transfers                       LoyaltyTransferCreateRequestSchema → LoyaltyTransferResponseSchema (201)
//   POST  /api/v1/loyalty/transfers/[id]                  LoyaltyTransferActionRequestSchema → LoyaltyTransferResponseSchema
//
// (P8-42f) point transfers add the last two routes above, so there are twenty-seven endpoints in
// all; the count in the first lines is left as written because those lines are not edited.
//
// (P8-42g) expiry alerts add one more route, so there are twenty-eight endpoints in all; again the
// lines above are left as written:
//
//   POST  /api/v1/loyalty/programs/[id]/inactivity       LoyaltyInactivityRuleRequestSchema → LoyaltyInactivityRuleResponseSchema
//
// (P8-42i14) deleting a membership adds one more route, so there are twenty-nine endpoints in all;
// it answers 204 with no body, so it has no response schema, and it takes no request body:
//
//   DELETE /api/v1/loyalty/memberships/[id]               —                                → 204 (no body); 409 `MEMBERSHIP_IN_USE`
//
// (P8-42i15) reading a membership's balance history adds one more route, so there are thirty
// endpoints in all; it takes no body:
//
//   GET   /api/v1/loyalty/memberships/[id]/observations   —                                → LoyaltyObservationHistoryResponseSchema
//
// There is no route that updates or deletes an observation by itself, and none that deletes a
// member, a program or an instrument by itself. An edited balance is a POST of a new observation.
// The one way an observation or an instrument goes is with its membership, through the DELETE above.
//
// WHO RECEIVES THESE SHAPES: both b8 users, as peers, with no per-user filtering. A read-scope bearer
// token may call the GETs; every write refuses it (`INSUFFICIENT_SCOPE`, 403) at the handler itself.
// A household member is never a caller.
//
// THE MEMBER NUMBER HAS TWO SCHEMAS, AND ONLY ONE ROUTE MAY USE THE FULL ONE. Every response here
// carries `memberNumberMasked` (`LoyaltyMaskedMemberNumberSchema`), which by construction cannot hold
// more than four characters of the number. The full value exists in exactly one response schema,
// `LoyaltyMemberNumberSchema`, returned by the member-number route to a `browser` session only; a
// bearer token of any scope gets 403 there. Requests may carry a full number (it is how one is set),
// and an error answering such a request must never echo it.
//
// BALANCES ARE DECIMAL TEXT END TO END, never a JSON number, never through a JS number. A whole-number
// unit (`points`, `miles`, `nights`) is digits with no decimal point; `usd` always has exactly two
// decimals in a response. The database stores the same single spelling (a per-unit scale CHECK), so
// a handler emits `balance::text` unchanged. Nothing rounds: excess precision is refused.
//
// DATES are `YYYY-MM-DD` calendar text produced by Postgres (`::text` or `to_char`), never a JS Date,
// so no time zone can move one by a day. TIMESTAMPS are not emitted at all.
//
// STRICT OBJECTS throughout, the gifts precedent: a stray key (`source: 'import'`, `cardAccountId` on
// a create) is exactly the key that must be refused, never carried through.
//
// Layering as gifts.ts: `zod` and sibling modules only. No `next/*`, no `pg`, no `lib/**`.

import { z } from 'zod';
import { apiResponseSchema } from './envelope';
import { UserIdSchema } from './auth';
// A calendar date validated by integer arithmetic, never by the JS date machinery. Reused rather
// than restated: two date validators in one package is the "two definitions of one concept" defect.
import { giftDate as calendarDate } from './gifts';

// ─── Vocabularies ───────────────────────────────────────────────────────────────────────────────
//
// Each list equals the matching CHECK in migrations/1792700000000_loyalty.sql exactly. Adding a
// value is an additive change (BUILD.md §9.2): a consumer keeps a default branch.

/** Every balance unit. `usd` is money (scale 2); the other three are whole numbers. */
export const LOYALTY_UNITS = ['points', 'miles', 'nights', 'usd'] as const;
/** The units whose balances are whole numbers: digits only, no decimal point at all. */
export const LOYALTY_WHOLE_UNITS = ['points', 'miles', 'nights'] as const;
export const LOYALTY_PROGRAM_KINDS = [
  'airline',
  'hotel',
  'card_currency',
  'travel_cash',
  'car',
  'other',
] as const;
export const LOYALTY_INSTRUMENT_KINDS = [
  'free_night',
  'companion_fare',
  'travel_credit',
  'other',
] as const;
/**
 * Where an observation came from. Only `typed` may ever arrive in a request body; `import` is
 * written by the import script, `email` (42c) and `screenshot` (42d) are reserved.
 */
export const LOYALTY_OBSERVATION_SOURCES = ['typed', 'import', 'email', 'screenshot'] as const;
/** Where an instrument came from. Requests never carry it: a route always writes `typed`. */
export const LOYALTY_INSTRUMENT_SOURCES = ['typed', 'import'] as const;
/**
 * The derived state of a linked card's annual benefit (P8-42b). NEVER STORED: computed on every read
 * from the ledger (the most recent unrefunded annual-fee row, read through the gift read path), the
 * membership's instruments and Postgres's CURRENT_DATE. No CHECK mirrors this list, because no
 * column holds it.
 *
 *   no_fee_seen — no posted annual fee on the card (none, or the most recent one was refunded).
 *   awaiting    — fee posted, CURRENT_DATE is on or before expectedBy, nothing received yet.
 *   received    — an instrument of the benefit's kind on this membership, issued (or, when its
 *                 issue date is unknown, recorded) on or after the fee date. Wins over overdue.
 *   overdue     — fee posted, CURRENT_DATE is after expectedBy, nothing received.
 */
export const LOYALTY_FEE_WATCH_STATES = ['no_fee_seen', 'awaiting', 'received', 'overdue'] as const;
/**
 * The benefit window in days. Bounds equal `loyalty_memberships_benefit_window_range` in
 * migrations/1792800000000_loyalty_card_benefit.sql. The default is what the membership PATCH route
 * stores when a benefit arrives without `windowDays`; the column has no DEFAULT (a default would fill
 * rows that describe no benefit), so this constant is the one place the number lives.
 */
export const LOYALTY_BENEFIT_WINDOW_MIN_DAYS = 1;
export const LOYALTY_BENEFIT_WINDOW_MAX_DAYS = 365;
export const LOYALTY_BENEFIT_DEFAULT_WINDOW_DAYS = 45;

/**
 * THE EARN DESCRIPTION (P8-42b2). How a rule matches spend. Equals `loyalty_earn_rules_match_kind_check`
 * in migrations/1792900000000_loyalty_earn_rules.sql.
 *
 *   category — the row's mapped category equals the rule's text after both are trimmed and
 *              case-folded. Exact equality: never a prefix, a substring or a pattern.
 *   merchant — the rule's text, case-folded and whitespace-collapsed, appears as a whole-word literal
 *              phrase in the row's name or its merchant name.
 */
export const LOYALTY_EARN_MATCH_KINDS = ['category', 'merchant'] as const;
/**
 * Where the estimate's period starts. NEVER STORED. `reading`: the day after the current reading's
 * as-of date. `last_30_days`: there is no reading, so the period is the last
 * `LOYALTY_EARN_FALLBACK_DAYS` days, and the page says so.
 */
export const LOYALTY_EARN_BASES = ['reading', 'last_30_days'] as const;
/**
 * The units an estimate or a comparison can be in. `nights` is deliberately absent: a program
 * counted in nights has no per-currency earn, so its estimate and comparison are null, never zero.
 */
export const LOYALTY_EARN_UNITS = ['points', 'miles', 'usd'] as const;
/** At most this many bonus rules per membership (the base rate is not a rule). */
export const LOYALTY_EARN_MAX_RULES = 20;
/**
 * The largest rate, inclusive. Equals the upper bound of `loyalty_memberships_earn_base_rate_range`
 * and `loyalty_earn_rules_rate_range`. The input pattern allows at most three integer digits, so
 * raising this past three digits means widening that pattern and the column's precision together.
 */
export const LOYALTY_EARN_MAX_RATE = 100;
/** With no reading, the estimate covers this many days ending on Postgres's CURRENT_DATE. */
export const LOYALTY_EARN_FALLBACK_DAYS = 30;
/**
 * The "worth a look" threshold, in percent of the estimate. A constant on purpose: not stored, not
 * configurable per membership. Strictly greater than is a miss; exactly the threshold is not.
 */
export const LOYALTY_EARN_MISS_PERCENT = 25;
/** A category rule's text, in characters once trimmed. Equals the table's bound on `match_text`. */
export const LOYALTY_EARN_CATEGORY_MATCH_MAX_CHARS = 100;
/** A merchant rule's text, in characters once trimmed. Tighter than the table's shared bound. */
export const LOYALTY_EARN_MERCHANT_MATCH_MAX_CHARS = 60;

/**
 * THE LOYALTY INBOX (P8-42c1). Forwarded loyalty mail is collected from a dedicated mailbox polled
 * read-only; only allowlisted senders are kept (raw bytes plus four header-derived facts), each kept
 * message is attributed to a household member, and the mail is deleted after the retention window.
 * Tables in migrations/1793000000000_loyalty_inbox.sql. Nothing here carries a message body, a
 * subject, a sender's address, a Message-ID, the mailbox host, user or password.
 *
 * Raw mail and unknown-sender rows are kept this many days by received date: a row whose received
 * date is strictly before CURRENT_DATE minus this is purged (exactly this many days old is kept).
 * The fetch window uses the same boundary, so a message is never fetched after it was purged.
 */
export const LOYALTY_INBOX_RETENTION_DAYS = 30;
/**
 * A member is `quiet` when strictly more than this many days have passed since their reference date
 * (newest mail received through their addresses, else the earliest address's added date). Exactly
 * this many is not quiet. One constant, the one 42c2 replaces with the longest statement cycle.
 */
export const LOYALTY_INBOX_SILENCE_DAYS = 45;
/** A message larger than this many bytes is recorded without its bytes (`oversize`), never fetched. */
export const LOYALTY_INBOX_MAX_BYTES = 5242880;
/** At most this many sender domains per program (one PATCH list). */
export const LOYALTY_INBOX_MAX_DOMAINS = 20;
/** At most this many forwarding addresses per member (one PATCH list). */
export const LOYALTY_INBOX_MAX_ADDRESSES = 10;
/** At most this many entries in the overview's unknown-sender list (the total counts every row). */
export const LOYALTY_INBOX_UNKNOWN_LIMIT = 20;
/** The exact domain text under which a sender that cannot be read as a hostname is counted. */
export const LOYALTY_INBOX_UNREADABLE = '(unreadable)';

/**
 * Where a kept message's original sender was read. Equals `loyalty_inbox_messages_origin_check`.
 *   direct     — the outer From header.
 *   attachment — the From of the first message/rfc822 part; honoured only when the outer From is a
 *                registered member address.
 *   inline     — the From: line after a forward marker in the text body; likewise member-only.
 */
export const LOYALTY_INBOX_ORIGINS = ['direct', 'attachment', 'inline'] as const;
/**
 * Who a kept message was for. Equals `loyalty_inbox_messages_attribution_check`. Only `matched`
 * names a member; the other three are "unattributed" and are never guessed.
 */
export const LOYALTY_INBOX_ATTRIBUTIONS = ['matched', 'unmatched', 'none_found', 'ambiguous'] as const;
/**
 * The classified codes of a failed poll. Equals `loyalty_inbox_state_last_error_code_check`. NOT
 * `LoyaltyErrorCode`: a failed poll is HTTP 200 with outcome `error`, never an error envelope. No
 * library error text ever accompanies a code.
 */
export const LOYALTY_INBOX_POLL_ERROR_CODES = [
  'connect_failed',
  'tls_failed',
  'auth_failed',
  'timeout',
  'mailbox_missing',
  'source_failed',
] as const;
/**
 * What a poll did. `disabled` (the environment is unset or invalid) and `already_running` (another
 * poll holds the lock) ran nothing and changed nothing; `ok` and `error` ran and recorded the state.
 */
export const LOYALTY_INBOX_POLL_OUTCOMES = ['ok', 'disabled', 'already_running', 'error'] as const;
/**
 * Why the poller is not configured. `unset`: none of the five required variables is set.
 * `incomplete`: some but not all. Then TLS, port and timeout are validated in that order and the
 * first failure is the problem.
 */
export const LOYALTY_INBOX_CONFIG_PROBLEMS = [
  'unset',
  'incomplete',
  'invalid_tls',
  'invalid_port',
  'invalid_timeout',
] as const;
/**
 * The five required environment variable NAMES, in the order `missing` lists them. Names only: no
 * schema here can carry a value. (`LOYALTY_IMAP_MAILBOX` and `LOYALTY_IMAP_TIMEOUT_SECONDS` are
 * optional and are never missing.)
 */
export const LOYALTY_INBOX_REQUIRED_ENV = [
  'LOYALTY_IMAP_HOST',
  'LOYALTY_IMAP_PORT',
  'LOYALTY_IMAP_TLS',
  'LOYALTY_IMAP_USER',
  'LOYALTY_IMAP_PASSWORD',
] as const;
/**
 * A member's forwarding health. NEVER STORED: derived on every read from the member's addresses and
 * CURRENT_DATE.
 *   not_set_up  — no address; quietDays null.
 *   no_mail_yet — an address, no attributed mail yet, quietDays at most LOYALTY_INBOX_SILENCE_DAYS.
 *   ok          — attributed mail received, quietDays at most LOYALTY_INBOX_SILENCE_DAYS.
 *   quiet       — quietDays strictly greater than LOYALTY_INBOX_SILENCE_DAYS, mail or not.
 */
export const LOYALTY_INBOX_FORWARDING_STATES = ['not_set_up', 'no_mail_yet', 'ok', 'quiet'] as const;

/**
 * Shared mail providers: a sender domain equal to one of these, or a subdomain of one, is refused on
 * input, because allowlisting it would trust every stranger with a free mailbox. Data, and a stated
 * limit: a provider not on the list is not caught (the editor is owner-only).
 */
export const LOYALTY_INBOX_SHARED_MAIL_PROVIDERS = [
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'yahoo.com',
  'icloud.com',
  'me.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'gmx.com',
  'mail.com',
] as const;
/**
 * Shared multi-label public suffixes: a sender domain EQUAL to one of these is refused on input (a
 * subdomain such as a company's own domain under it is allowed). No public-suffix list is consulted;
 * this short list is data and a stated limit: a suffix not on it is not caught.
 */
export const LOYALTY_INBOX_SHARED_SUFFIXES = [
  'co.uk',
  'org.uk',
  'com.au',
  'co.nz',
  'co.jp',
  'com.br',
  'co.za',
] as const;

/**
 * READING THE INBOX (P8-42c2). Each stored message is read once by Claude as a PROPOSAL; a
 * deterministic clean pass and a fixed rule order decide whether it becomes a balance (an appended
 * `email` observation), is queued for one tap on /travel, or is settled without one. Tables in
 * migrations/1793100000000_loyalty_inbox_read.sql. Nothing here carries a subject, a body, the text
 * sent to the model, the model's output, a key, a full member number or an address.
 *
 * The constants, in the order SPEC.md lists them (T42c2-U1 asserts that order):
 *   MAX_ATTEMPTS       — attempts per message, each counted before the model call.
 *   MAX_PER_RUN        — messages read per run; the rest stay unread for the next run.
 *   RETENTION_DAYS     — reads rows received strictly before CURRENT_DATE minus this are purged
 *                        (exactly this many days old is kept). Longer than the raw mail's on purpose.
 *   JUMP_PERCENT       — a reading whose absolute change times 100 is STRICTLY greater than this
 *                        times the stored balance is queued; exactly this percentage applies.
 *   SUFFIX_MIN/MAX     — a kept suffix is 3 to 4 letters or digits; fewer means "no suffix".
 *   QUEUE_LIMIT        — items listed in `needsAttention`; the total is reported separately.
 *   MAX_CHARS          — characters of message text sent to the model.
 *   TIMEOUT_SECONDS    — per-call timeout (the optional env var of the same name overrides it with
 *                        a whole number from 1 to 600; anything else means this default).
 *   RUN_BUDGET_SECONDS — a run that has used this long starts no new message.
 *   STOP_AFTER         — consecutive timeout or api_error results that stop a run.
 *   EXPIRY_MAX         — expiry warnings kept per message.
 *   INSTRUMENT_MAX     — instruments kept per message.
 */
export const LOYALTY_READ_MAX_ATTEMPTS = 3;
export const LOYALTY_READ_MAX_PER_RUN = 25;
export const LOYALTY_READ_RETENTION_DAYS = 400;
export const LOYALTY_READ_JUMP_PERCENT = 50;
export const LOYALTY_READ_SUFFIX_MIN = 3;
export const LOYALTY_READ_SUFFIX_MAX = 4;
export const LOYALTY_READ_QUEUE_LIMIT = 50;
export const LOYALTY_READ_MAX_CHARS = 20000;
export const LOYALTY_READ_TIMEOUT_SECONDS = 60;
export const LOYALTY_READ_RUN_BUDGET_SECONDS = 300;
export const LOYALTY_READ_STOP_AFTER = 3;
export const LOYALTY_READ_EXPIRY_MAX = 5;
export const LOYALTY_READ_INSTRUMENT_MAX = 10;

/**
 * The state of one attempted message. Equals `loyalty_inbox_reads_state_check`.
 *   retry, failed   — not read yet (a classified failure; `failed` is terminal until retryFailed).
 *   pending         — queued for a person, with a reason.
 *   applied         — every rule held; one `email` observation appended.
 *   applied_by_hand — a person applied the queued item; one `email` observation appended.
 *   stale           — the as-of was not strictly newer than the current reading's; nothing appended.
 *   no_balance      — the reading had no usable balance; nothing appended, never queued.
 *   not_mine_known  — an unmatched suffix already on the not-mine list; discarded, never queued.
 *   not_mine, ignored — a person resolved the queued item without applying it.
 */
export const LOYALTY_READ_STATES = [
  'retry',
  'failed',
  'pending',
  'applied',
  'applied_by_hand',
  'stale',
  'no_balance',
  'not_mine_known',
  'not_mine',
  'ignored',
] as const;
/** Why a reading was queued: the first rule of the decision order that fired. Equals `loyalty_inbox_reads_reason_check`. */
export const LOYALTY_READ_REASONS = [
  'no_suffix',
  'unmatched_suffix',
  'ambiguous_suffix',
  'program_mismatch',
  'unit_mismatch',
  'no_as_of',
  'as_of_future',
  'no_baseline',
  'implausible_jump',
] as const;
/**
 * Per-message failure codes. Equals `loyalty_inbox_reads_last_error_code_check`. `refused` and
 * `empty_message` are terminal at once; the other four retry until the third attempt. A thrown
 * reader is `api_error`; a call cut off by its bound is `timeout`.
 */
export const LOYALTY_READ_ERROR_CODES = [
  'rate_limited',
  'timeout',
  'api_error',
  'refused',
  'bad_output',
  'empty_message',
] as const;
/**
 * Per-run failure codes. Equals `loyalty_inbox_read_state_last_error_code_check`. NOT
 * `LoyaltyErrorCode`: a failed run is HTTP 200 with outcome `error`, never an error envelope.
 */
export const LOYALTY_READ_RUN_ERROR_CODES = ['rate_limited', 'timeout', 'api_error', 'store_failed'] as const;
/**
 * What a read run did. `disabled` (no key) and `already_running` (another run holds the read lock)
 * read nothing, counted nothing and wrote nothing, the state row included.
 */
export const LOYALTY_READ_OUTCOMES = ['ok', 'disabled', 'already_running', 'error'] as const;
/** The three one-tap actions on a queued item. */
export const LOYALTY_READ_ACTIONS = ['apply', 'not_mine', 'ignore'] as const;
/** What an expiry warning is about: a unit (its amount is in that unit's scale), status, or something else (never an amount). */
export const LOYALTY_READ_EXPIRY_KINDS = ['points', 'miles', 'nights', 'usd', 'status', 'other'] as const;
/**
 * The model's stated program name compared with the message's program (from its allowlisted sender
 * domain) and that program's aliases. The name itself is never stored or emitted.
 */
export const LOYALTY_READ_PROGRAM_CHECKS = ['match', 'mismatch', 'not_stated'] as const;
/**
 * Whether a program's newest successfully read statement carried a balance. NEVER STORED. `not_read`
 * is "nothing read yet" and is never rendered as `no`.
 */
export const LOYALTY_READ_COVERAGE = ['yes', 'no', 'not_read'] as const;

export const LoyaltyUnitSchema = z.enum(LOYALTY_UNITS);
export const LoyaltyProgramKindSchema = z.enum(LOYALTY_PROGRAM_KINDS);
export const LoyaltyInstrumentKindSchema = z.enum(LOYALTY_INSTRUMENT_KINDS);
export const LoyaltyObservationSourceSchema = z.enum(LOYALTY_OBSERVATION_SOURCES);
export const LoyaltyInstrumentSourceSchema = z.enum(LOYALTY_INSTRUMENT_SOURCES);
export const LoyaltyFeeWatchStateSchema = z.enum(LOYALTY_FEE_WATCH_STATES);
export const LoyaltyEarnMatchKindSchema = z.enum(LOYALTY_EARN_MATCH_KINDS);
export const LoyaltyEarnBasisSchema = z.enum(LOYALTY_EARN_BASES);
export const LoyaltyEarnUnitSchema = z.enum(LOYALTY_EARN_UNITS);
export const LoyaltyInboxOriginSchema = z.enum(LOYALTY_INBOX_ORIGINS);
export const LoyaltyInboxAttributionSchema = z.enum(LOYALTY_INBOX_ATTRIBUTIONS);
export const LoyaltyInboxPollErrorCodeSchema = z.enum(LOYALTY_INBOX_POLL_ERROR_CODES);
export const LoyaltyInboxPollOutcomeSchema = z.enum(LOYALTY_INBOX_POLL_OUTCOMES);
export const LoyaltyInboxConfigProblemSchema = z.enum(LOYALTY_INBOX_CONFIG_PROBLEMS);
export const LoyaltyInboxRequiredEnvSchema = z.enum(LOYALTY_INBOX_REQUIRED_ENV);
export const LoyaltyInboxForwardingStateSchema = z.enum(LOYALTY_INBOX_FORWARDING_STATES);
export const LoyaltyReadStateSchema = z.enum(LOYALTY_READ_STATES);
export const LoyaltyReadReasonSchema = z.enum(LOYALTY_READ_REASONS);
export const LoyaltyReadErrorCodeSchema = z.enum(LOYALTY_READ_ERROR_CODES);
export const LoyaltyReadRunErrorCodeSchema = z.enum(LOYALTY_READ_RUN_ERROR_CODES);
export const LoyaltyReadOutcomeSchema = z.enum(LOYALTY_READ_OUTCOMES);
export const LoyaltyReadActionSchema = z.enum(LOYALTY_READ_ACTIONS);
export const LoyaltyReadExpiryKindSchema = z.enum(LOYALTY_READ_EXPIRY_KINDS);
export const LoyaltyReadProgramCheckSchema = z.enum(LOYALTY_READ_PROGRAM_CHECKS);
export const LoyaltyReadCoverageSchema = z.enum(LOYALTY_READ_COVERAGE);

/**
 * The codes these endpoints define. A SUBSET, NOT A CLOSURE: the boundary's `UNAUTHENTICATED` (401)
 * and the shared `DB_ERROR` can also arrive.
 *
 *   `INVALID_INPUT`            400 — a body or id failed these schemas; a balance not valid for its
 *                                    unit; an as-of more than one day after Postgres's CURRENT_DATE;
 *                                    an instrument whose expiry or use is before its issue (also as
 *                                    stored after a PATCH); an alias that normalises to empty; an
 *                                    unknown member or program named in a membership create. The
 *                                    message never echoes a submitted member number or balance.
 *   `NOT_FOUND`                404 — no such member, program, membership or instrument for the id in
 *                                    the path. One body shape for every route.
 *   `INSUFFICIENT_SCOPE`       403 — a read-scope session attempted a write. Nothing changed.
 *   `BROWSER_SESSION_REQUIRED` 403 — the member-number route was called by anything but a cookie
 *                                    session of kind `browser` (any bearer token, whatever its
 *                                    scope). The body carries no number.
 *   `MEMBERSHIP_EXISTS`        409 — that member already holds that program (one row per pair,
 *                                    decided by the unique constraint, so a lost race is this and
 *                                    never a 500).
 *   `ALIAS_TAKEN`              409 — a program create whose normalised name, or a program PATCH whose
 *                                    alias list, contains an alias another program already holds.
 *                                    Nothing changed: the alias list is replaced atomically or not
 *                                    at all.
 *   `MEMBER_NAME_TAKEN`        409 — another member already has that display name, ignoring case.
 *   `MEMBER_USER_TAKEN`        409 — another member is already linked to that user.
 *   `CARD_ALREADY_LINKED`      409 — a membership PATCH linking a card another membership already
 *                                    holds (one card, one membership; decided by the unique index,
 *                                    so a lost race is this and never a 500). Nothing changed.
 *   `DOMAIN_TAKEN`             409 — a program PATCH whose `senderDomains` list contains a domain
 *                                    another program already holds (unique across programs, decided
 *                                    by the constraint, so a lost race is this and never a 500). The
 *                                    old list is unchanged. The message never echoes the domain.
 *   `ADDRESS_TAKEN`            409 — a member PATCH whose `forwardingAddresses` list contains an
 *                                    address another member already holds. Nothing changed. The
 *                                    message never echoes the address.
 *   `ITEM_RESOLVED`            409 — a queue action on a reads row that is not `pending` (already
 *                                    resolved, or never a queue item). Two simultaneous applies on
 *                                    one item: one 200, one of these, exactly one observation.
 *   `MEMBERSHIP_IN_USE`        409 — (P8-42i14) a membership DELETE refused because something the
 *                                    delete must not take with it still points at the membership.
 *                                    Nothing changed. Exactly these references refuse, whatever
 *                                    their state (a cancelled stay or leg, a dismissed transfer and
 *                                    a settled or ignored read all count):
 *                                      - a `loyalty_stays` row on the membership;
 *                                      - a `loyalty_segments` row on the membership;
 *                                      - a `loyalty_transfers` row with the membership on EITHER
 *                                        side (`out_membership_id` or `in_membership_id`);
 *                                      - a `loyalty_inbox_reads` row whose `membership_id` is the
 *                                        membership OR whose `observation_id` is one of its
 *                                        observations;
 *                                      - a `loyalty_inbox_booking_reads` or
 *                                        `loyalty_inbox_flight_reads` row whose `membership_id` is
 *                                        the membership;
 *                                      - a `loyalty_redemptions` row whose `instrument_id` is one of
 *                                        its instruments. (A redemption of one of its stays or
 *                                        flight bookings already refuses through that stay or leg.)
 *                                    What the delete DOES take, in one transaction, is the
 *                                    membership's own data: its observations, its instruments, its
 *                                    earn rules and its elite target. The member and the program
 *                                    are never deleted; a linked card is released with the row. A
 *                                    reference that lands between the check and the delete is
 *                                    refused by its foreign key and answered with this code, never
 *                                    a 500. The message names the kind of reference only, never a
 *                                    code, number, name or id.
 *
 * Linking an account that does not exist, or whose type is not `credit`, is `INVALID_INPUT` (400)
 * with nothing changed. The message never echoes a submitted benefit description.
 */
export const LoyaltyErrorCodeSchema = z.enum([
  'INVALID_INPUT',
  'NOT_FOUND',
  'INSUFFICIENT_SCOPE',
  'BROWSER_SESSION_REQUIRED',
  'MEMBERSHIP_EXISTS',
  'ALIAS_TAKEN',
  'MEMBER_NAME_TAKEN',
  'MEMBER_USER_TAKEN',
  'CARD_ALREADY_LINKED',
  'DOMAIN_TAKEN',
  'ADDRESS_TAKEN',
  'ITEM_RESOLVED',
  'MEMBERSHIP_IN_USE',
]);

// ─── Primitives ─────────────────────────────────────────────────────────────────────────────────

/** Any loyalty table's id (SERIAL), as it reaches a consumer. */
export const LoyaltyIdSchema = z.int().positive();

/**
 * An `[id]` path segment: a positive integer in decimal with no sign, no leading zero and no
 * surrounding space, within int4. Anything else is 400 `INVALID_INPUT`; a well-formed id with no row
 * is 404 `NOT_FOUND`.
 */
export const LoyaltyIdParamSchema = z
  .string()
  .regex(/^[1-9]\d{0,9}$/, 'expected a positive integer id')
  .refine((s) => s.length < 10 || s <= '2147483647', 'id out of range');

/** Counted in characters (code points), as the columns' `char_length` CHECKs count. */
const chars = (s: string) => Array.from(s).length;

/**
 * A human-typed name AS SUBMITTED: not blank, at most `max` characters once trimmed. The handler
 * stores the trimmed form (the columns refuse an untrimmed value). The schema refuses; it does not
 * reshape.
 */
const typedName = (max: number, what: string) =>
  z
    .string()
    .refine((s) => s.trim().length >= 1, `${what} may not be blank`)
    .refine((s) => chars(s.trim()) <= max, `${what} is at most ${max} characters`);

/**
 * A balance AS SUBMITTED. A string, never a JSON number: a number has already been through binary
 * floating point before the handler sees it. Whether it is valid depends on its unit, so the unit
 * rules are applied by the request schema that carries both (see `isBalanceForUnit`).
 */
export const LoyaltyBalanceInputSchema = z.string();

/**
 * The API balance rule for one unit (SPEC.md Conventions, "Units belong to the balance").
 *
 *   whole units — 1 to 12 digits; no sign, no fraction, no thousands separator, no decimal point at
 *                 all (a trailing `.0` is refused too).
 *   usd         — 1 to 12 integer digits, then optionally a decimal point and 1 or 2 digits. A third
 *                 fractional digit is refused, never rounded.
 *
 * No surrounding space, exponent, hex or leading `.`. Thousands separators are an import-only
 * allowance and never reach this rule. Canonicalising (`usd` to exactly two decimals) is the
 * handler's, through the shared parser, before the INSERT.
 */
export function isBalanceForUnit(unit: z.infer<typeof LoyaltyUnitSchema>, text: string): boolean {
  return unit === 'usd' ? /^\d{1,12}(?:\.\d{1,2})?$/.test(text) : /^\d{1,12}$/.test(text);
}

/** A whole-unit balance as emitted: canonical digits, no leading zero, no decimal point. */
export const LoyaltyWholeBalanceSchema = z.string().regex(/^(?:0|[1-9]\d{0,11})$/, 'expected a whole-number balance');
/** A `usd` balance as emitted: canonical, always exactly two decimals. */
export const LoyaltyUsdBalanceSchema = z
  .string()
  .regex(/^(?:0|[1-9]\d{0,11})\.\d{2}$/, 'expected a cash balance with exactly two decimals');

/**
 * THE MASKED MEMBER NUMBER — the only form any response but the member-number route carries.
 *
 * Exactly four bullets (U+2022) followed by the last 4 characters of the stored number when it has 8
 * or more, the last 3 when it has 6 or 7, and nothing when it has 5 or fewer. So at most four
 * characters of the number can ever fit here, and a full number cannot parse against it. A null or
 * empty stored number is emitted as `null`, never as bare bullets.
 */
export const LOYALTY_MASK_BULLETS = '••••';
export const LoyaltyMaskedMemberNumberSchema = z
  .string()
  .refine(
    (s) => s.startsWith(LOYALTY_MASK_BULLETS) && [0, 3, 4].includes(chars(s) - 4),
    'expected a masked member number'
  );

/**
 * A member number AS SUBMITTED to set or change it: at most 64 characters once trimmed. Blank (after
 * trimming) and `null` both mean "no number" and are stored as NULL, never as ''. Error messages
 * never echo the value.
 */
export const LoyaltyMemberNumberInputSchema = z
  .string()
  .refine((s) => chars(s.trim()) <= 64, 'a member number is at most 64 characters');

/**
 * An alias AS SUBMITTED. The handler normalises it by the one label-normalisation function and
 * refuses one that normalises to empty (400). At most 200 characters as submitted.
 */
export const LoyaltyAliasInputSchema = z
  .string()
  .refine((s) => chars(s) <= 200, 'an alias is at most 200 characters');

/**
 * A benefit window in days: an integer from 1 to 365. A JSON integer only — `1.5`, `'30'` and `-1`
 * are refused, never coerced or rounded.
 */
export const LoyaltyBenefitWindowDaysSchema = z
  .int()
  .min(LOYALTY_BENEFIT_WINDOW_MIN_DAYS)
  .max(LOYALTY_BENEFIT_WINDOW_MAX_DAYS);

/**
 * A card's annual benefit AS SUBMITTED on the membership PATCH. `kind` is one of the four instrument
 * kinds (the state matches an instrument of exactly this kind). `description` is not blank and at
 * most 200 characters once trimmed; the handler stores it trimmed. `windowDays` absent means the
 * handler stores `LOYALTY_BENEFIT_DEFAULT_WINDOW_DAYS`. Strict: a stray key is refused.
 */
export const LoyaltyBenefitInputSchema = z.strictObject({
  kind: LoyaltyInstrumentKindSchema,
  description: typedName(200, 'a benefit description'),
  windowDays: LoyaltyBenefitWindowDaysSchema.optional(),
});

/**
 * The rate rule (SPEC.md Conventions, "Rate text"): one to three integer digits, optionally a
 * decimal point and one to four digits, and at most `LOYALTY_EARN_MAX_RATE`. A fifth fractional
 * digit is refused, never rounded. No sign, exponent, separator, surrounding space or leading `.`.
 * Zero is valid ("earns nothing"). Decided on the text alone: the integer part has at most three
 * digits, so converting it is exact, and the fraction is only ever tested for being all zeros.
 */
export function isEarnRateText(text: string): boolean {
  const m = /^(\d{1,3})(?:\.(\d{1,4}))?$/.exec(text);
  if (!m) return false;
  const whole = Number(m[1]);
  return whole < LOYALTY_EARN_MAX_RATE || (whole === LOYALTY_EARN_MAX_RATE && /^0*$/.test(m[2] ?? ''));
}

/**
 * A rate AS SUBMITTED: decimal text, never a JSON number (a number has already been through binary
 * floating point before the handler sees it). Stored as NUMERIC(7,4).
 */
export const LoyaltyEarnRateInputSchema = z
  .string()
  .refine(isEarnRateText, `a rate is decimal text from 0 to ${LOYALTY_EARN_MAX_RATE} with at most four decimals`);

/**
 * A merchant rule's text, tested once trimmed: starts with a letter or digit and holds only letters,
 * digits, spaces, `&`, `'` and `-`. So no character in it can be read as a pattern character by any
 * matcher (`%`, `_`, `.`, `*`, brackets, backslash and slash are all refused). Built with the
 * constructor so the Unicode property escapes do not depend on the compile target.
 */
const MERCHANT_MATCH_TEXT = new RegExp("^[\\p{L}\\p{Nd}][\\p{L}\\p{Nd} &'-]*$", 'u');

const merchantMatch = z
  .string()
  .refine((s) => MERCHANT_MATCH_TEXT.test(s.trim()), 'a merchant rule is letters, digits, spaces, &, \' and -, starting with a letter or digit')
  .refine(
    (s) => chars(s.trim()) <= LOYALTY_EARN_MERCHANT_MATCH_MAX_CHARS,
    `a merchant rule is at most ${LOYALTY_EARN_MERCHANT_MATCH_MAX_CHARS} characters`
  );

/**
 * One bonus rule AS SUBMITTED. Strict, and the kind decides the text rule: a category text is not
 * blank and at most `LOYALTY_EARN_CATEGORY_MATCH_MAX_CHARS` once trimmed (any characters, compared
 * literally); a merchant text follows `MERCHANT_MATCH_TEXT` and `LOYALTY_EARN_MERCHANT_MATCH_MAX_CHARS`.
 * The handler stores the trimmed text. Error messages never echo the submitted text.
 */
export const LoyaltyEarnRuleInputSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('category'),
    match: typedName(LOYALTY_EARN_CATEGORY_MATCH_MAX_CHARS, 'a category rule'),
    rate: LoyaltyEarnRateInputSchema,
  }),
  z.strictObject({
    kind: z.literal('merchant'),
    match: merchantMatch,
    rate: LoyaltyEarnRateInputSchema,
  }),
]);

/**
 * The key under which two rules can never both match first: same kind, and the same text as the
 * matcher compares it (trimmed and case-folded; a merchant phrase also whitespace-collapsed). A
 * second rule with the same key could never decide a row, so it is refused rather than stored dead.
 */
const earnRuleKey = (r: { kind: string; match: string }) =>
  `${r.kind}\u0000${
    r.kind === 'merchant' ? r.match.trim().toLowerCase().replace(/\s+/g, ' ') : r.match.trim().toLowerCase()
  }`;

/**
 * A membership's earn description AS SUBMITTED on the membership PATCH: the COMPLETE description, a
 * replacement and not an addition. `baseRate` and `rules` are both required (`rules` may be empty).
 * The array order is the stored order and the match order. The handler replaces the base rate and
 * every rule in one transaction, or applies nothing.
 */
export const LoyaltyEarnInputSchema = z
  .strictObject({
    baseRate: LoyaltyEarnRateInputSchema,
    rules: z
      .array(LoyaltyEarnRuleInputSchema)
      .max(LOYALTY_EARN_MAX_RULES, `at most ${LOYALTY_EARN_MAX_RULES} earn rules`),
  })
  .refine((e) => new Set(e.rules.map(earnRuleKey)).size === e.rules.length, {
    message: 'two rules of the same kind match the same text; the second could never apply',
    path: ['rules'],
  });

/**
 * THE INBOX INPUT RULES (P8-42c1), in one place. `lib/domain/loyaltyInbox.ts` imports these rather
 * than restating them: a second copy of "what is a trustworthy sender domain" is the defect this
 * package exists to prevent.
 *
 * Normalisation: trim, then lower-case, but only when the trimmed text is printable ASCII. A
 * non-ASCII entry is left as it is so the shape test refuses it (lower-casing some non-ASCII
 * characters yields ASCII ones, which must not turn a look-alike into a valid entry). The handler
 * stores exactly this normalised form.
 */
export function normaliseLoyaltyInboxEntry(text: string): string {
  const t = text.trim();
  return /^[\x21-\x7e]*$/.test(t) ? t.toLowerCase() : t;
}

/** One hostname label: 1 to 63 of letters, digits and hyphens, not starting or ending with a hyphen. */
const HOST_LABEL = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
const HOSTNAME = new RegExp(`^(?:${HOST_LABEL}\\.)+${HOST_LABEL}$`);
/** An allowlistable domain also needs a final label of 2 to 24 letters or the punycode `xn--` form. */
const ALLOWLIST_DOMAIN = new RegExp(`^(?:${HOST_LABEL}\\.)+(?:[a-z]{2,24}|xn--[a-z0-9-]{0,58}[a-z0-9])$`);
const ADDRESS = new RegExp(`^[a-z0-9.!#$%&'*+/=?^_\`{|}~-]{1,64}@(?:${HOST_LABEL}\\.)+${HOST_LABEL}$`);

/**
 * The hostname shape (already normalised): lower-case ASCII, at least two labels, at most 253
 * characters. Equals the domain CHECKs of loyalty_inbox_messages and loyalty_inbox_unknown_senders.
 * A sender domain that fails it is counted as `LOYALTY_INBOX_UNREADABLE`.
 */
export function isLoyaltyHostname(domain: string): boolean {
  return domain.length <= 253 && HOSTNAME.test(domain);
}

/**
 * Whether an already-normalised domain may be allowlisted for a program: the hostname shape with a
 * letter or punycode final label (equals `loyalty_sender_domains_domain_shape`), and neither a shared
 * mail provider nor a subdomain of one, nor exactly a shared multi-label suffix. No wildcard, scheme,
 * path, port, `@`, leading or trailing dot can pass the shape.
 */
export function isLoyaltySenderDomain(domain: string): boolean {
  if (!(domain.length <= 253 && ALLOWLIST_DOMAIN.test(domain))) return false;
  if (LOYALTY_INBOX_SHARED_MAIL_PROVIDERS.some((p) => domain === p || domain.endsWith(`.${p}`))) return false;
  return !(LOYALTY_INBOX_SHARED_SUFFIXES as readonly string[]).includes(domain);
}

/**
 * Whether an already-normalised text is a forwarding address: a plain `local@domain`, ASCII, local
 * part 1 to 64 characters of letters, digits and ``.!#$%&'*+/=?^_`{|}~-``, a hostname-shaped domain
 * of at least two labels, at most 254 characters. No display name, angle brackets or quoted local
 * part. Equals `household_member_addresses_address_shape`. Shared mail providers ARE allowed here:
 * a person forwards from whatever mailbox they have.
 */
export function isLoyaltyForwardingAddress(address: string): boolean {
  return address.length <= 254 && ADDRESS.test(address);
}

/** A list must not hold the same entry twice once normalised (the handler would store one row). */
const distinctOnceNormalised = (xs: string[]) => new Set(xs.map(normaliseLoyaltyInboxEntry)).size === xs.length;

/** A sender domain AS SUBMITTED. The message never echoes the input. */
export const LoyaltySenderDomainInputSchema = z
  .string()
  .refine((s) => isLoyaltySenderDomain(normaliseLoyaltyInboxEntry(s)), 'not a sender domain that can be allowlisted');

/** A forwarding address AS SUBMITTED. The message never echoes the input. */
export const LoyaltyForwardingAddressInputSchema = z
  .string()
  .refine((s) => isLoyaltyForwardingAddress(normaliseLoyaltyInboxEntry(s)), 'not a plain email address');

// ─── Requests ───────────────────────────────────────────────────────────────────────────────────

/** `POST /api/v1/loyalty/members`. `userId` absent or null: this person is not a b8 user. */
export const LoyaltyMemberCreateRequestSchema = z.strictObject({
  displayName: typedName(100, 'a display name'),
  userId: UserIdSchema.nullable().optional(),
});

/**
 * `PATCH /api/v1/loyalty/members/[id]`. At least one field; `userId: null` unlinks.
 *
 * `forwardingAddresses` (P8-42c1), when present, is the COMPLETE new list of addresses this member
 * forwards from, a replacement and not an addition; `[]` clears it. 0 to
 * `LOYALTY_INBOX_MAX_ADDRESSES` entries, each a plain address once normalised, no repeat once
 * normalised. The handler stores the normalised forms in one transaction: an address another member
 * holds is 409 `ADDRESS_TAKEN` and nothing changes. An address that stays keeps its `added_on`.
 * After a successful replace, retained not-yet-matched messages are re-attributed; a matched one is
 * never changed. The response is the unchanged `LoyaltyMemberSchema` (it does not echo the list;
 * the page reads it from the overview's `inbox.forwarding`).
 */
export const LoyaltyMemberPatchRequestSchema = z
  .strictObject({
    displayName: typedName(100, 'a display name').optional(),
    userId: UserIdSchema.nullable().optional(),
    forwardingAddresses: z
      .array(LoyaltyForwardingAddressInputSchema)
      .max(LOYALTY_INBOX_MAX_ADDRESSES, `at most ${LOYALTY_INBOX_MAX_ADDRESSES} forwarding addresses`)
      .refine(distinctOnceNormalised, 'the same address appears twice')
      .optional(),
  })
  .refine((b) => Object.keys(b).length > 0, 'nothing to change');

/**
 * `POST /api/v1/loyalty/programs`. The handler stores the program and, as its first alias, the
 * normalised name; if another program already holds that alias the answer is 409 `ALIAS_TAKEN` and
 * nothing is created.
 */
export const LoyaltyProgramCreateRequestSchema = z.strictObject({
  name: typedName(200, 'a program name'),
  kind: LoyaltyProgramKindSchema,
  defaultUnit: LoyaltyUnitSchema,
});

/**
 * `PATCH /api/v1/loyalty/programs/[id]`. At least one field.
 *
 * `aliases`, when present, is the COMPLETE new list, a replacement and not an addition, with at least
 * one entry. The handler normalises each, collapses duplicates, and applies the whole list in one
 * transaction: an alias held by another program answers 409 `ALIAS_TAKEN` and leaves the program's
 * aliases exactly as they were. Absent means the aliases are unchanged.
 *
 * `senderDomains` (P8-42c1), when present, is the COMPLETE new allowlist for this program, a
 * replacement and not an addition; `[]` clears it. 0 to `LOYALTY_INBOX_MAX_DOMAINS` entries, each
 * passing `isLoyaltySenderDomain` once normalised, no repeat once normalised. Applied in one
 * transaction: a domain another program holds is 409 `DOMAIN_TAKEN` and the old list is unchanged.
 * A domain that stays keeps its `last_seen_on`. The response is the unchanged
 * `LoyaltyProgramSchema` (it does not echo the list; the page reads it from `inbox.senderDomains`).
 */
export const LoyaltyProgramPatchRequestSchema = z
  .strictObject({
    name: typedName(200, 'a program name').optional(),
    kind: LoyaltyProgramKindSchema.optional(),
    defaultUnit: LoyaltyUnitSchema.optional(),
    aliases: z
      .array(LoyaltyAliasInputSchema)
      .min(1, 'a program needs at least one alias')
      .max(100, 'a program has at most 100 aliases')
      .optional(),
    senderDomains: z
      .array(LoyaltySenderDomainInputSchema)
      .max(LOYALTY_INBOX_MAX_DOMAINS, `at most ${LOYALTY_INBOX_MAX_DOMAINS} sender domains`)
      .refine(distinctOnceNormalised, 'the same domain appears twice')
      .optional(),
  })
  .refine((b) => Object.keys(b).length > 0, 'nothing to change');

/**
 * `POST /api/v1/loyalty/memberships`. An unknown member or program is refused and nothing is
 * created; a pair that already exists is 409 `MEMBERSHIP_EXISTS`. `cardAccountId` and `benefit` are
 * not accepted here (strict object): a membership is created unlinked, and a card and its benefit
 * are set afterwards by the membership PATCH, the one place their rules are checked.
 */
export const LoyaltyMembershipCreateRequestSchema = z.strictObject({
  memberId: LoyaltyIdSchema,
  programId: LoyaltyIdSchema,
  memberNumber: LoyaltyMemberNumberInputSchema.nullable().optional(),
  tier: typedName(100, 'a tier').nullable().optional(),
});

/**
 * `PATCH /api/v1/loyalty/memberships/[id]`. At least one field; `null` clears it.
 *
 * `cardAccountId` links the credit card that earns into this membership; `null` unlinks. The handler
 * refuses an unknown account or one whose type is not `credit` (400 `INVALID_INPUT`) and a card
 * another membership holds (409 `CARD_ALREADY_LINKED`). Re-linking the same card is a no-op 200.
 * Unlinking sets only the link to null: instruments and the benefit stay.
 *
 * `benefit` describes the card's annual benefit; `null` clears all three of its columns. Accepted on
 * an unlinked membership too (it is inert until a card is linked).
 *
 * `earn` (P8-42b2) replaces the whole earn description — base rate and every rule — in one
 * transaction; `null` deletes every rule and nulls the base rate. Accepted on an unlinked membership
 * (inert until a card is linked). The create schema does not accept it.
 */
export const LoyaltyMembershipPatchRequestSchema = z
  .strictObject({
    memberNumber: LoyaltyMemberNumberInputSchema.nullable().optional(),
    tier: typedName(100, 'a tier').nullable().optional(),
    cardAccountId: z.string().min(1, 'a card account id may not be empty').nullable().optional(),
    benefit: LoyaltyBenefitInputSchema.nullable().optional(),
    earn: LoyaltyEarnInputSchema.nullable().optional(),
  })
  .refine((b) => Object.keys(b).length > 0, 'nothing to change');

/**
 * `POST /api/v1/loyalty/memberships/[id]/observations` — a new reading; the only way a balance
 * changes. Appends one row with source `typed`.
 *
 * `asOf` is required: the page sends the browser's local calendar date. More than one day after
 * Postgres's CURRENT_DATE is 400, a check only the handler can make. `source` may be omitted or be
 * exactly `typed`; any other value is refused, so a client can never claim `import`, `email` or
 * `screenshot`.
 */
export const LoyaltyObservationCreateRequestSchema = z
  .strictObject({
    asOf: calendarDate,
    balance: LoyaltyBalanceInputSchema,
    unit: LoyaltyUnitSchema,
    source: z.literal('typed').optional(),
  })
  .refine((b) => isBalanceForUnit(b.unit, b.balance), {
    message: 'the balance is not valid for its unit',
    path: ['balance'],
  });

const instrumentDateOrder = (b: {
  issuedOn?: string | null;
  expiresOn?: string | null;
  usedOn?: string | null;
}) =>
  !(b.issuedOn != null && b.expiresOn != null && b.expiresOn < b.issuedOn) &&
  !(b.issuedOn != null && b.usedOn != null && b.usedOn < b.issuedOn);

/**
 * `POST /api/v1/loyalty/instruments`. Source is not in the body: a route always writes `typed`.
 * Every date may be null or absent (unknown). Expiry or use before issue is refused when both are
 * set; comparison is on the `YYYY-MM-DD` strings, which order exactly as the dates do.
 */
export const LoyaltyInstrumentCreateRequestSchema = z
  .strictObject({
    membershipId: LoyaltyIdSchema,
    kind: LoyaltyInstrumentKindSchema,
    description: typedName(200, 'a description'),
    issuedOn: calendarDate.nullable().optional(),
    expiresOn: calendarDate.nullable().optional(),
    usedOn: calendarDate.nullable().optional(),
  })
  .refine(instrumentDateOrder, {
    message: 'an instrument cannot expire or be used before it is issued',
    path: ['expiresOn'],
  });

/**
 * `PATCH /api/v1/loyalty/instruments/[id]`. At least one field; `null` clears a date. The order rule
 * is checked here for the dates in the body and by the handler against the stored row (the table's
 * CHECK backs both; its violation is 400, never 500).
 */
export const LoyaltyInstrumentPatchRequestSchema = z
  .strictObject({
    kind: LoyaltyInstrumentKindSchema.optional(),
    description: typedName(200, 'a description').optional(),
    issuedOn: calendarDate.nullable().optional(),
    expiresOn: calendarDate.nullable().optional(),
    usedOn: calendarDate.nullable().optional(),
  })
  .refine((b) => Object.keys(b).length > 0, 'nothing to change')
  .refine(instrumentDateOrder, {
    message: 'an instrument cannot expire or be used before it is issued',
    path: ['expiresOn'],
  });

/**
 * `POST /api/v1/loyalty/inbox/read` (P8-42c2). The body is optional; an absent body reads as `{}`.
 * `retryFailed: true` first deletes every `failed` reads row whose message still has its bytes
 * (returning it to unread with zero attempts); rows whose bytes are gone are left alone. Strict.
 */
export const LoyaltyInboxReadRequestSchema = z.strictObject({
  retryFailed: z.boolean().optional(),
});

/**
 * `POST /api/v1/loyalty/inbox/readings/[id]` (P8-42c2): one action on one queued item, only while it
 * is `pending` (else 409 `ITEM_RESOLVED`).
 *
 *   apply    — `membershipId` is required when the item has no unique match and must be a
 *              membership of the item's program (else 400 `INVALID_INPUT`); with a unique match it
 *              may be omitted. Appends one `email` observation with the item's balance and unit,
 *              dated by the item's as-of, or by its received date when it has none. An as-of more
 *              than one day after CURRENT_DATE is 400. The item becomes `applied_by_hand` in the same
 *              transaction.
 *   not_mine — the item becomes `not_mine`; with a suffix, (program, suffix) is recorded and every
 *              other pending `unmatched_suffix` item of that pair follows. No observation.
 *   ignore   — the item becomes `ignored`. No observation, no record.
 *
 * Discriminated on `action` and strict per branch, so `membershipId` with `not_mine` or `ignore` is
 * refused rather than silently dropped. Error messages never echo input.
 */
export const LoyaltyInboxResolveRequestSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('apply'), membershipId: LoyaltyIdSchema.optional() }),
  z.strictObject({ action: z.literal('not_mine') }),
  z.strictObject({ action: z.literal('ignore') }),
]);

// ─── Responses ──────────────────────────────────────────────────────────────────────────────────

/** A household member. `userId` null: not a b8 user. */
export const LoyaltyMemberSchema = z.strictObject({
  id: LoyaltyIdSchema,
  displayName: z.string().min(1),
  userId: UserIdSchema.nullable(),
});

/**
 * A catalog program with its aliases (stored, normalised), ordered by alias ascending so a list never
 * depends on insertion order. Never empty for a program created through the routes or the seed.
 */
export const LoyaltyProgramSchema = z.strictObject({
  id: LoyaltyIdSchema,
  name: z.string().min(1),
  kind: LoyaltyProgramKindSchema,
  defaultUnit: LoyaltyUnitSchema,
  aliases: z.array(z.string().min(1)),
});

/** A card's annual benefit as stored (the three `benefit_*` columns). `windowDays` is always set. */
export const LoyaltyBenefitSchema = z.strictObject({
  kind: LoyaltyInstrumentKindSchema,
  description: z.string().min(1),
  windowDays: LoyaltyBenefitWindowDaysSchema,
});

/**
 * THE FEE WATCH — derived on every read, never stored (see `LOYALTY_FEE_WATCH_STATES`).
 *
 *   feeDate    — the POSTED date (never the authorized date) of the card's most recent annual-fee
 *                row, if that row was not refunded; null when there is none. Postgres `::text`.
 *   expectedBy — feeDate plus the benefit window in calendar days, by Postgres date arithmetic.
 *                Null whenever there is no fee or no benefit to wait for.
 *   state      — one of the four states when a benefit is described; null when none is.
 *
 * Consistency, enforced here so a producer cannot emit a state that contradicts its dates:
 * `state` null implies `expectedBy` null (`feeDate` may be either: a linked card with no benefit
 * still shows its fee date). `no_fee_seen` implies both dates null. `awaiting`, `received` and
 * `overdue` imply both dates present.
 *
 * THE FEE AMOUNT IS NEVER EMITTED. There is deliberately no amount field, and the strict object
 * refuses one: no figure is needed to say whether the benefit arrived, and a ledger amount on a
 * loyalty surface would be a new place for a money figure to leak (SPEC.md Open question 9).
 *
 * The answer is identical for every viewer: a ledger row held by an unrevealed gift is never a fee
 * for anyone, giver included. That is why the routes returning a membership are `numeric-only` in
 * the gift surface registry (they carry a date derived from a ledger row, never its text).
 */
export const LoyaltyFeeWatchSchema = z
  .strictObject({
    feeDate: calendarDate.nullable(),
    expectedBy: calendarDate.nullable(),
    state: LoyaltyFeeWatchStateSchema.nullable(),
  })
  .refine((w) => w.state !== null || w.expectedBy === null, {
    message: 'with no state there is no expected-by date',
    path: ['expectedBy'],
  })
  .refine((w) => w.state !== 'no_fee_seen' || (w.feeDate === null && w.expectedBy === null), {
    message: 'no_fee_seen carries no dates',
    path: ['feeDate'],
  })
  .refine(
    (w) =>
      w.state === null || w.state === 'no_fee_seen' || (w.feeDate !== null && w.expectedBy !== null),
    { message: 'awaiting, received and overdue carry both dates', path: ['feeDate'] }
  );

/**
 * A rate as emitted: the NUMERIC(7,4) column's `::text`, so exactly four decimals and no leading
 * zero (a page may trim trailing zeros by string work). Within the same bounds as the input.
 */
export const LoyaltyEarnRateSchema = z
  .string()
  .refine((s) => /^(?:0|[1-9]\d{0,2})\.\d{4}$/.test(s) && isEarnRateText(s), 'expected a rate with exactly four decimals');

/** One stored bonus rule, in stored order. `match` is the trimmed text as stored. */
export const LoyaltyEarnRuleSchema = z.strictObject({
  kind: LoyaltyEarnMatchKindSchema,
  match: z.string().min(1),
  rate: LoyaltyEarnRateSchema,
});

/** A membership's stored earn description. `rules` is in stored (match) order and may be empty. */
export const LoyaltyEarnSchema = z.strictObject({
  baseRate: LoyaltyEarnRateSchema,
  rules: z.array(LoyaltyEarnRuleSchema).max(LOYALTY_EARN_MAX_RULES),
});

/**
 * A signed estimate figure in its unit, as emitted: canonical decimal text from Postgres's single
 * `round(numeric, scale)` of the exact sum. Whole units (`points`, `miles`): an optional minus, then
 * digits with no leading zero and no decimal point. `usd`: the same with exactly two decimals. The
 * plain zero only: a negative zero is refused. Negative is legitimate (refunds outweighing
 * purchases in the window) and is never clamped.
 */
export function isEarnFigureForUnit(unit: string, text: string): boolean {
  const shaped = unit === 'usd' ? /^-?(?:0|[1-9]\d*)\.\d{2}$/.test(text) : /^-?(?:0|[1-9]\d*)$/.test(text);
  return shaped && !/^-0(?:\.00)?$/.test(text);
}

/** A canonical figure is zero exactly when it is the plain zero of its scale. */
const isZeroFigure = (text: string) => /^0(?:\.00)?$/.test(text);

/** A canonical figure in minor units (the decimal point removed), for exact comparison. */
const minorUnits = (text: string) => BigInt(text.replace('.', ''));

/**
 * THE EARN ESTIMATE — derived on every read, never stored (P8-42b2).
 *
 *   since  — the period's start, exclusive: the current reading's as-of date (`basis: reading`), or
 *            CURRENT_DATE minus `LOYALTY_EARN_FALLBACK_DAYS` (`basis: last_30_days`). The period ends
 *            on CURRENT_DATE inclusive. Postgres `::text`.
 *   unit   — the current reading's unit, or with no reading the program's default unit. Never
 *            `nights` (the estimate is null then, not zero).
 *   amount — the card's purchases less its refunds since `since`, each priced by its first matching
 *            rule (or the base rate), summed exactly and rounded once. See `isEarnFigureForUnit`.
 *
 * Strict: no spend total, row, merchant or per-rule breakdown can be carried. The same for every
 * viewer: a row held by an unrevealed gift is never spend for anyone.
 */
export const LoyaltyEarnEstimateSchema = z
  .strictObject({
    since: calendarDate,
    basis: LoyaltyEarnBasisSchema,
    unit: LoyaltyEarnUnitSchema,
    amount: z.string(),
  })
  .refine((e) => isEarnFigureForUnit(e.unit, e.amount), {
    message: 'the estimate is not canonical decimal text for its unit',
    path: ['amount'],
  });

/** A difference percentage as emitted: signed, exactly one decimal, the plain zero only. */
const isDifferencePercentText = (text: string) => /^-?(?:0|[1-9]\d*)\.\d$/.test(text) && text !== '-0.0';

/**
 * THE MISS RULE (SPEC.md Conventions), decided exactly on the emitted figures and never on the
 * rounded percentage. With a zero estimate: a miss exactly when the actual is not zero. Otherwise:
 * a miss exactly when one hundred times the absolute difference is STRICTLY greater than
 * `LOYALTY_EARN_MISS_PERCENT` times the absolute estimate. Integer arithmetic in minor units (both
 * figures share the unit's scale), never a JS float.
 */
export function isEarnMiss(estimated: string, actual: string): boolean {
  const zero = BigInt(0);
  const abs = (x: bigint) => (x < zero ? -x : x);
  const e = minorUnits(estimated);
  const a = minorUnits(actual);
  if (e === zero) return a !== zero;
  return BigInt(100) * abs(a - e) > BigInt(LOYALTY_EARN_MISS_PERCENT) * abs(e);
}

/**
 * THE LATEST "ESTIMATE VS ACTUAL" — derived on every read, never stored (P8-42b2).
 *
 *   from, to          — the previous and the current reading's as-of dates; `from` is strictly
 *                       before `to`. The window is the days after `from` up to and including `to`.
 *   unit              — both readings' unit (they must agree, or there is no comparison). Never
 *                       `nights`.
 *   estimated         — the estimate over that window, canonical for the unit.
 *   actual            — current balance minus previous balance, exact, canonical for the unit.
 *   differencePercent — one hundred times (actual minus estimated) over the absolute estimated,
 *                       rounded once to one decimal, half away from zero. Null exactly when
 *                       `estimated` is zero (no division by zero, and never shown as zero).
 *   worthALook        — `isEarnMiss(estimated, actual)`. Advisory only; no alert, no push.
 *
 * Refinements make a contradiction unparseable: dates out of order, a non-canonical figure, a
 * negative zero, a percentage present with a zero estimate or absent with a non-zero one, a
 * `worthALook` that disagrees with the miss rule. Strict: no spend figure can be carried.
 */
export const LoyaltyEarnComparisonSchema = z
  .strictObject({
    from: calendarDate,
    to: calendarDate,
    unit: LoyaltyEarnUnitSchema,
    estimated: z.string(),
    actual: z.string(),
    differencePercent: z.string().nullable(),
    worthALook: z.boolean(),
  })
  .refine((c) => c.from < c.to, { message: 'from must be before to', path: ['from'] })
  .refine((c) => isEarnFigureForUnit(c.unit, c.estimated), {
    message: 'estimated is not canonical decimal text for its unit',
    path: ['estimated'],
  })
  .refine((c) => isEarnFigureForUnit(c.unit, c.actual), {
    message: 'actual is not canonical decimal text for its unit',
    path: ['actual'],
  })
  .refine((c) => c.differencePercent === null || isDifferencePercentText(c.differencePercent), {
    message: 'differencePercent is signed text with exactly one decimal',
    path: ['differencePercent'],
  })
  .refine((c) => (c.differencePercent === null) === isZeroFigure(c.estimated), {
    message: 'differencePercent is null exactly when the estimate is zero',
    path: ['differencePercent'],
  })
  .refine(
    (c) =>
      // Only judged on well-formed figures; a malformed one is already reported above.
      !(isEarnFigureForUnit(c.unit, c.estimated) && isEarnFigureForUnit(c.unit, c.actual)) ||
      c.worthALook === isEarnMiss(c.estimated, c.actual),
    { message: 'worthALook does not follow the miss rule', path: ['worthALook'] }
  );

/**
 * One credit account a membership may be linked to — the `/travel` link picker's choices. Only
 * accounts whose type is `credit`. `name` is the account's display name as stored.
 */
export const LoyaltyCardAccountSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string(),
});

/**
 * One membership as every response but the member-number route shows it.
 *
 * `memberNumberMasked` is the ONLY number field, and it is masked (null when no number is stored).
 *
 * `balance`, `unit`, `asOf` and `source` describe the CURRENT observation — the one with the greatest
 * as-of date, ties by latest recorded time, then highest id, chosen by the shared reducer in
 * apps/web/lib/domain/observations.ts and never by arrival. All four are null together when the
 * membership has no observation (rendered "—", never 0), and all four are present together
 * otherwise. A zero balance is a reading and is `"0"` (or `"0.00"` for usd), never null.
 *
 * THE CARD (P8-42b). `cardAccountId` and `cardAccountName` are the linked credit account, null
 * together when no card is linked. `benefit` is the described annual benefit, or null; it is kept
 * across an unlink, so it may be present with no card. `feeWatch` is null exactly when no card is
 * linked, and otherwise always an object (all three fields null for a linked card with no benefit
 * and no fee). When `feeWatch` is present, its `state` is null exactly when `benefit` is null: there
 * is a state only when there is something to wait for.
 *
 * THE EARN DESCRIPTION AND ITS DERIVED FIGURES (P8-42b2). `earn` is the stored description, or null
 * when none is stored; like `benefit` it is kept across an unlink. `earnEstimate` and
 * `earnComparison` are DERIVED on every read and never stored. `earnEstimate` is null when no card
 * is linked, `earn` is null, or the unit is `nights`. `earnComparison` is null in those cases and
 * also when fewer than two readings exist on different as-of dates or the latest two differ in unit.
 * A null is rendered as an absent phrase, never as `0`; a genuine zero is a figure. All three keys
 * are required (nullable, never optional). The same for every viewer. Never `feeWatch`'s concern:
 * the earn description does not alter any `feeWatch` field.
 */
export const LoyaltyMembershipSchema = z
  .strictObject({
    id: LoyaltyIdSchema,
    memberId: LoyaltyIdSchema,
    memberDisplayName: z.string().min(1),
    programId: LoyaltyIdSchema,
    memberNumberMasked: LoyaltyMaskedMemberNumberSchema.nullable(),
    tier: z.string().min(1).nullable(),
    balance: z.string().nullable(),
    unit: LoyaltyUnitSchema.nullable(),
    asOf: calendarDate.nullable(),
    source: LoyaltyObservationSourceSchema.nullable(),
    cardAccountId: z.string().min(1).nullable(),
    cardAccountName: z.string().nullable(),
    benefit: LoyaltyBenefitSchema.nullable(),
    feeWatch: LoyaltyFeeWatchSchema.nullable(),
    earn: LoyaltyEarnSchema.nullable(),
    earnEstimate: LoyaltyEarnEstimateSchema.nullable(),
    earnComparison: LoyaltyEarnComparisonSchema.nullable(),
  })
  .refine((m) => m.earnEstimate === null || (m.cardAccountId !== null && m.earn !== null), {
    message: 'an estimate needs a linked card and an earn description',
    path: ['earnEstimate'],
  })
  .refine((m) => m.earnComparison === null || (m.cardAccountId !== null && m.earn !== null), {
    message: 'a comparison needs a linked card and an earn description',
    path: ['earnComparison'],
  })
  .refine((m) => (m.cardAccountId === null) === (m.cardAccountName === null), {
    message: 'cardAccountId and cardAccountName are null together or present together',
    path: ['cardAccountName'],
  })
  .refine((m) => (m.cardAccountId === null) === (m.feeWatch === null), {
    message: 'feeWatch is null exactly when no card is linked',
    path: ['feeWatch'],
  })
  .refine((m) => m.feeWatch === null || (m.feeWatch.state === null) === (m.benefit === null), {
    message: 'a linked card has a state exactly when a benefit is described',
    path: ['feeWatch'],
  })
  .refine(
    (m) =>
      [m.balance, m.unit, m.asOf, m.source].every((v) => v === null) ||
      [m.balance, m.unit, m.asOf, m.source].every((v) => v !== null),
    { message: 'balance, unit, asOf and source are null together or present together', path: ['balance'] }
  )
  .refine(
    (m) =>
      m.balance === null ||
      (m.unit === 'usd'
        ? LoyaltyUsdBalanceSchema.safeParse(m.balance).success
        : LoyaltyWholeBalanceSchema.safeParse(m.balance).success),
    { message: 'the balance is not in the canonical form for its unit', path: ['balance'] }
  );

/**
 * THE BALANCE HISTORY (P8-42i15). `GET /api/v1/loyalty/memberships/[id]/observations`: one
 * membership's readings, read-only, for the /travel history dialog. The table behind it
 * (`loyalty_observations`) is append-only, so this is a derived read and nothing here is stored.
 *
 * ORDER (D3). `readings` runs OLDEST to NEWEST by the same total order as the shared reducer
 * `compareDatedObservations` in apps/web/lib/domain/observations.ts: `asOf` ascending, then the
 * stored recorded time ascending, then the row id ascending. Arrival order never decides across
 * dates. The last element is therefore always the membership's CURRENT reading, the one the
 * Balances row shows. The recorded time and the id order the rows but are not emitted.
 *
 * CAP (D4). At most `LOYALTY_OBSERVATION_HISTORY_CAP` readings are returned: the newest ones under
 * that order, still emitted oldest to newest, so the current reading is always present. `truncated`
 * is true exactly when the membership holds MORE than the cap; exactly the cap is `false`.
 *
 * An empty history is `readings: []` with `truncated: false`, never a zero reading. A zero balance
 * is a real reading (`"0"`, or `"0.00"` for usd).
 *
 * Each reading is exactly four fields and the object is strict: no reading id, no recorded time, no
 * member number (masked or full), no member name and no mail content can be carried. `balance` is
 * Postgres decimal text emitted unchanged, in the canonical form of its own `unit` (whole digits, or
 * exactly two decimals for usd); a reading is unparseable if the two disagree. Dates are Postgres
 * `YYYY-MM-DD` text.
 */
export const LOYALTY_OBSERVATION_HISTORY_CAP = 400;

export const LoyaltyObservationHistoryReadingSchema = z
  .strictObject({
    asOf: calendarDate,
    balance: z.string(),
    unit: LoyaltyUnitSchema,
    source: LoyaltyObservationSourceSchema,
  })
  .refine(
    (r) =>
      (r.unit === 'usd' ? LoyaltyUsdBalanceSchema : LoyaltyWholeBalanceSchema).safeParse(r.balance).success,
    { message: 'the balance is not in the canonical form for its unit', path: ['balance'] }
  );

export const LoyaltyObservationHistorySchema = z.strictObject({
  membershipId: LoyaltyIdSchema,
  readings: z.array(LoyaltyObservationHistoryReadingSchema).max(LOYALTY_OBSERVATION_HISTORY_CAP),
  truncated: z.boolean(),
});

export const LoyaltyObservationHistoryResponseSchema = apiResponseSchema(LoyaltyObservationHistorySchema);

export type LoyaltyObservationHistoryReading = z.infer<typeof LoyaltyObservationHistoryReadingSchema>;
export type LoyaltyObservationHistory = z.infer<typeof LoyaltyObservationHistorySchema>;
export type LoyaltyObservationHistoryResponse = z.infer<typeof LoyaltyObservationHistoryResponseSchema>;

/**
 * One program card on /travel: a program with at least one membership, and its memberships (one
 * line each), ordered by member display name then membership id. A program with no membership has
 * no card; it is still in the catalog list.
 */
export const LoyaltyProgramCardSchema = z.strictObject({
  programId: LoyaltyIdSchema,
  programName: z.string().min(1),
  programKind: LoyaltyProgramKindSchema,
  memberships: z.array(LoyaltyMembershipSchema).min(1),
});

/** An instrument. Every date null = unknown. */
export const LoyaltyInstrumentSchema = z.strictObject({
  id: LoyaltyIdSchema,
  membershipId: LoyaltyIdSchema,
  kind: LoyaltyInstrumentKindSchema,
  description: z.string().min(1),
  issuedOn: calendarDate.nullable(),
  expiresOn: calendarDate.nullable(),
  usedOn: calendarDate.nullable(),
  source: LoyaltyInstrumentSourceSchema,
});

/** A whole count as emitted: a non-negative JSON integer, never fractional, never negative. */
const InboxCountSchema = z.int().nonnegative();

/**
 * The last poll that ran, from `loyalty_inbox_state`. `on` is its CURRENT_DATE as Postgres text.
 * `errorCode` is set exactly when `outcome` is `error`, and is a classified code only.
 */
export const LoyaltyInboxLastCheckSchema = z
  .strictObject({
    on: calendarDate,
    outcome: z.enum(['ok', 'error']),
    errorCode: LoyaltyInboxPollErrorCodeSchema.nullable(),
  })
  .refine((c) => (c.errorCode !== null) === (c.outcome === 'error'), {
    message: 'errorCode is set exactly when the outcome is error',
    path: ['errorCode'],
  });

/** A program's stored allowlist, for a program with at least one domain, domains ascending. */
export const LoyaltyInboxSenderDomainsSchema = z.strictObject({
  programId: LoyaltyIdSchema,
  domains: z.array(z.string().refine(isLoyaltyHostname, 'expected a hostname')).min(1).max(LOYALTY_INBOX_MAX_DOMAINS),
});

/**
 * Coverage of one program with at least one domain. `lastSeenOn`: the greatest `last_seen_on` over
 * its domains, null = no mail seen yet (never a date, never the epoch). `storedInWindow`: retained
 * messages for the program with received date on or after CURRENT_DATE minus the retention days.
 */
export const LoyaltyInboxCoverageSchema = z.strictObject({
  programId: LoyaltyIdSchema,
  lastSeenOn: calendarDate.nullable(),
  storedInWindow: InboxCountSchema,
});

/**
 * One member's forwarding health (see `LOYALTY_INBOX_FORWARDING_STATES`). `addresses` is the owner's
 * own configuration, ascending. `lastReceivedOn`: the greatest `last_received_on` over the addresses,
 * or null. `quietDays`: CURRENT_DATE minus the reference date in whole days (Postgres), null exactly
 * for `not_set_up`. Never negative: received dates are UTC calendar dates while CURRENT_DATE follows
 * the session time zone, so a message received this evening can carry tomorrow's date for a few
 * hours; the producer computes `GREATEST(0, CURRENT_DATE - reference)` in SQL rather than emit a
 * negative day count. The refinements make a state that contradicts its fields unparseable.
 */
export const LoyaltyInboxForwardingSchema = z
  .strictObject({
    memberId: LoyaltyIdSchema,
    addresses: z
      .array(z.string().refine(isLoyaltyForwardingAddress, 'expected a plain address'))
      .max(LOYALTY_INBOX_MAX_ADDRESSES),
    state: LoyaltyInboxForwardingStateSchema,
    lastReceivedOn: calendarDate.nullable(),
    quietDays: InboxCountSchema.nullable(),
  })
  .refine((f) => (f.state === 'not_set_up') === (f.addresses.length === 0), {
    message: 'not_set_up exactly when the member has no address',
    path: ['state'],
  })
  .refine((f) => (f.state === 'not_set_up') === (f.quietDays === null), {
    message: 'quietDays is null exactly for not_set_up',
    path: ['quietDays'],
  })
  .refine((f) => f.state !== 'not_set_up' || f.lastReceivedOn === null, {
    message: 'not_set_up has no received date',
    path: ['lastReceivedOn'],
  })
  .refine((f) => f.state !== 'no_mail_yet' || f.lastReceivedOn === null, {
    message: 'no_mail_yet has no received date',
    path: ['lastReceivedOn'],
  })
  .refine((f) => f.state !== 'ok' || f.lastReceivedOn !== null, {
    message: 'ok has a received date',
    path: ['lastReceivedOn'],
  })
  .refine(
    (f) =>
      f.quietDays === null ||
      (f.state === 'quiet') === (f.quietDays > LOYALTY_INBOX_SILENCE_DAYS),
    { message: 'quiet exactly when quietDays is above the silence threshold', path: ['state'] }
  );

/** One unknown sender domain (or `LOYALTY_INBOX_UNREADABLE`) and its count of retained rows. */
export const LoyaltyInboxUnknownSenderSchema = z.strictObject({
  domain: z.string().refine((d) => d === LOYALTY_INBOX_UNREADABLE || isLoyaltyHostname(d), 'expected a hostname'),
  count: z.int().positive(),
});

/**
 * THE OVERVIEW'S INBOX PANEL (P8-42c1). Every count and day difference is computed in Postgres.
 *
 *   configured, problem, missing — the password-free view of the environment. `configured` exactly
 *        when `problem` is null. `missing` lists required variable NAMES only (never values): all
 *        five for `unset`, one to four for `incomplete`, none otherwise.
 *   retentionDays, silenceDays — the two constants, so the page states them without importing logic.
 *   lastCheck       — null = never polled ("Not checked yet").
 *   senderDomains   — one entry per program with at least one domain.
 *   coverage        — one entry per program with at least one domain (the same programs).
 *   forwarding      — one entry per household member.
 *   unknownSenders  — retained unknown rows by domain, count descending then domain ascending, at most
 *                     `LOYALTY_INBOX_UNKNOWN_LIMIT` entries.
 *   unknownSenderTotal — the count of all retained unknown rows (not just the listed ones).
 *   unattributed    — retained kept messages whose attribution is not `matched`.
 *
 * No key can hold a message body, a subject, a sender's address, a Message-ID, the host, the user
 * or the password: the objects are strict and every string is shape-checked.
 */
export const LoyaltyInboxSchema = z
  .strictObject({
    configured: z.boolean(),
    problem: LoyaltyInboxConfigProblemSchema.nullable(),
    missing: z.array(LoyaltyInboxRequiredEnvSchema),
    retentionDays: z.literal(LOYALTY_INBOX_RETENTION_DAYS),
    silenceDays: z.literal(LOYALTY_INBOX_SILENCE_DAYS),
    lastCheck: LoyaltyInboxLastCheckSchema.nullable(),
    senderDomains: z.array(LoyaltyInboxSenderDomainsSchema),
    coverage: z.array(LoyaltyInboxCoverageSchema),
    forwarding: z.array(LoyaltyInboxForwardingSchema),
    unknownSenders: z.array(LoyaltyInboxUnknownSenderSchema).max(LOYALTY_INBOX_UNKNOWN_LIMIT),
    unknownSenderTotal: InboxCountSchema,
    unattributed: InboxCountSchema,
  })
  .refine((i) => i.configured === (i.problem === null), {
    message: 'configured exactly when there is no problem',
    path: ['configured'],
  })
  .refine((i) => new Set(i.missing).size === i.missing.length, {
    message: 'a missing name appears twice',
    path: ['missing'],
  })
  .refine(
    (i) =>
      i.problem === 'unset'
        ? i.missing.length === LOYALTY_INBOX_REQUIRED_ENV.length
        : i.problem === 'incomplete'
          ? i.missing.length >= 1 && i.missing.length < LOYALTY_INBOX_REQUIRED_ENV.length
          : i.missing.length === 0,
    { message: 'missing does not agree with the problem', path: ['missing'] }
  )
  .refine(
    (i) =>
      [...i.coverage.map((c) => c.programId)].sort((a, b) => a - b).join() ===
      [...i.senderDomains.map((s) => s.programId)].sort((a, b) => a - b).join(),
    { message: 'coverage covers exactly the programs with sender domains', path: ['coverage'] }
  )
  .refine((i) => i.unknownSenders.reduce((n, u) => n + u.count, 0) <= i.unknownSenderTotal, {
    message: 'the listed unknown senders exceed the total',
    path: ['unknownSenderTotal'],
  });

/**
 * `POST /api/v1/loyalty/inbox/poll` (P8-42c1), no body. HTTP 200 for all four outcomes.
 *
 *   fetched    — envelopes listed in the window.
 *   stored     — new messages kept (an oversize one included).
 *   duplicates — envelopes whose dedupe key was already known (never downloaded again).
 *   unknown    — new unknown-sender rows (counted by domain only).
 *   expired    — envelopes older than the window (dropped, not stored, not counted unknown).
 *   oversize   — new messages recorded without their bytes.
 *   errorCode  — set exactly when `outcome` is `error`; a classified code only.
 *
 * `disabled` and `already_running` ran nothing, so every count is zero. An `error` may carry the
 * counts reached before the failure. Strict: no subject, body, raw byte, address or library text.
 */
export const LoyaltyInboxPollSchema = z
  .strictObject({
    outcome: LoyaltyInboxPollOutcomeSchema,
    fetched: InboxCountSchema,
    stored: InboxCountSchema,
    duplicates: InboxCountSchema,
    unknown: InboxCountSchema,
    expired: InboxCountSchema,
    oversize: InboxCountSchema,
    errorCode: LoyaltyInboxPollErrorCodeSchema.nullable(),
  })
  .refine((p) => (p.errorCode !== null) === (p.outcome === 'error'), {
    message: 'errorCode is set exactly when the outcome is error',
    path: ['errorCode'],
  })
  .refine(
    (p) =>
      (p.outcome !== 'disabled' && p.outcome !== 'already_running') ||
      [p.fetched, p.stored, p.duplicates, p.unknown, p.expired, p.oversize].every((n) => n === 0),
    { message: 'a poll that did not run has zero counts', path: ['outcome'] }
  );

// ─── Reading the inbox (P8-42c2) ────────────────────────────────────────────────────────────────

/**
 * Canonical decimal text for a unit, as Postgres emits a reads or observations balance: whole units
 * are digits with no leading zero and no decimal point, `usd` has exactly two decimals. Any other
 * `what` (status, other) has no scale, so no text is canonical for it.
 */
const isCanonicalForUnit = (unit: string, text: string) =>
  unit === 'usd'
    ? LoyaltyUsdBalanceSchema.safeParse(text).success
    : (LOYALTY_WHOLE_UNITS as readonly string[]).includes(unit) && LoyaltyWholeBalanceSchema.safeParse(text).success;

const MASKED_SUFFIX = new RegExp(
  `^${LOYALTY_MASK_BULLETS}[A-Z0-9]{${LOYALTY_READ_SUFFIX_MIN},${LOYALTY_READ_SUFFIX_MAX}}$`
);

/**
 * A kept suffix as emitted: the existing masked form, four bullets then the 3 or 4 upper-case
 * letters or digits stored in `loyalty_inbox_reads.suffix`. The only member-number fragment any
 * payload of this step carries; bare bullets and anything longer are refused.
 */
export const LoyaltyReadMaskedSuffixSchema = LoyaltyMaskedMemberNumberSchema.refine(
  (s) => MASKED_SUFFIX.test(s),
  'expected four bullets and a 3 or 4 character suffix'
);

/**
 * One expiry warning from mail, as stored and emitted. `amount` is null (none stated, or not a
 * figure) or canonical decimal text in the scale of `what`; `status` and `other` never carry one.
 */
export const LoyaltyReadExpiryWarningSchema = z
  .strictObject({
    what: LoyaltyReadExpiryKindSchema,
    expiresOn: calendarDate,
    amount: z.string().nullable(),
  })
  .refine((w) => w.amount === null || isCanonicalForUnit(w.what, w.amount), {
    message: 'an amount is canonical for its unit, and status or other carry none',
    path: ['amount'],
  });

/** One instrument from mail, as stored and emitted. `expiresOn` null = the mail stated no expiry. */
export const LoyaltyReadInstrumentSchema = z.strictObject({
  kind: LoyaltyInstrumentKindSchema,
  expiresOn: calendarDate.nullable(),
});

/** Reasons decided after the suffix rule: an item with one of these always has a suffix. */
const SUFFIX_REQUIRED_REASONS: readonly string[] = [
  'unmatched_suffix',
  'ambiguous_suffix',
  'unit_mismatch',
  'no_as_of',
  'as_of_future',
  'no_baseline',
  'implausible_jump',
];

/**
 * One queued item (`pending` reads row).
 *
 *   maskedSuffix           — null exactly for `no_suffix` (and possibly `program_mismatch`).
 *   balance, unit          — the proposal, canonical for the unit. Always present: a reading with no
 *                            balance is `no_balance` and is never queued.
 *   asOf                   — null = the mail gave no date (`no_as_of`; rendered `no date`).
 *   receivedOn             — the message's received date; also the date an apply uses when asOf is null.
 *   candidateMembershipIds — memberships of the item's program whose stored number ends with the
 *                            suffix, computed in SQL at read time, ascending, no repeat; empty with
 *                            no suffix. Ids only: the full number never enters the payload. May differ
 *                            from what the reason recorded if memberships changed since the read.
 */
export const LoyaltyReadItemSchema = z
  .strictObject({
    id: LoyaltyIdSchema,
    programId: LoyaltyIdSchema,
    maskedSuffix: LoyaltyReadMaskedSuffixSchema.nullable(),
    balance: z.string(),
    unit: LoyaltyUnitSchema,
    asOf: calendarDate.nullable(),
    receivedOn: calendarDate,
    reason: LoyaltyReadReasonSchema,
    candidateMembershipIds: z.array(LoyaltyIdSchema),
  })
  .refine((i) => isCanonicalForUnit(i.unit, i.balance), {
    message: 'the balance is not in the canonical form for its unit',
    path: ['balance'],
  })
  .refine((i) => i.reason !== 'no_suffix' || i.maskedSuffix === null, {
    message: 'no_suffix carries no suffix',
    path: ['maskedSuffix'],
  })
  .refine((i) => !SUFFIX_REQUIRED_REASONS.includes(i.reason) || i.maskedSuffix !== null, {
    message: 'this reason was decided on a suffix',
    path: ['maskedSuffix'],
  })
  .refine((i) => i.reason !== 'no_as_of' || i.asOf === null, {
    message: 'no_as_of carries no date',
    path: ['asOf'],
  })
  .refine((i) => i.maskedSuffix !== null || i.candidateMembershipIds.length === 0, {
    message: 'with no suffix there are no candidates',
    path: ['candidateMembershipIds'],
  })
  .refine(
    (i) => i.candidateMembershipIds.every((id, k, a) => k === 0 || a[k - 1] < id),
    { message: 'candidates are ascending with no repeat', path: ['candidateMembershipIds'] }
  );

/** Coverage of one program that has a sender domain (see `LOYALTY_READ_COVERAGE`). */
export const LoyaltyReadCoverageEntrySchema = z.strictObject({
  programId: LoyaltyIdSchema,
  balanceInLastStatement: LoyaltyReadCoverageSchema,
});

/**
 * The extracted fields shown on one membership line: the newest reads row (received date, then id)
 * in state `applied`, `applied_by_hand`, `stale` or `no_balance` for that membership whose arrays are
 * not both empty. Never a `pending` row.
 */
export const LoyaltyReadFromMailSchema = z
  .strictObject({
    membershipId: LoyaltyIdSchema,
    receivedOn: calendarDate,
    expiryWarnings: z.array(LoyaltyReadExpiryWarningSchema).max(LOYALTY_READ_EXPIRY_MAX),
    instruments: z.array(LoyaltyReadInstrumentSchema).max(LOYALTY_READ_INSTRUMENT_MAX),
  })
  .refine((f) => f.expiryWarnings.length > 0 || f.instruments.length > 0, {
    message: 'a row with nothing extracted is not listed',
    path: ['expiryWarnings'],
  });

/** The last read run, from `loyalty_inbox_read_state`. `errorCode` set exactly when `outcome` is `error`. */
export const LoyaltyReadLastReadSchema = z
  .strictObject({
    on: calendarDate,
    outcome: z.enum(['ok', 'error']),
    errorCode: LoyaltyReadRunErrorCodeSchema.nullable(),
  })
  .refine((r) => (r.errorCode !== null) === (r.outcome === 'error'), {
    message: 'errorCode is set exactly when the outcome is error',
    path: ['errorCode'],
  });

/**
 * THE OVERVIEW'S READING PANEL (`inboxRead`, P8-42c2). Every count is computed in Postgres.
 *
 *   readable            — whether `ANTHROPIC_API_KEY` is set (trimmed, non-blank). Never the key.
 *   lastRead            — null = never read ("Not read yet").
 *   waiting             — retained stored messages with bytes that are unread or in `retry`.
 *   failed              — retained reads rows in state `failed`, plus `retry` rows whose stored
 *                         message bytes are gone (message row deleted or `raw_mail` null).
 *   needsAttentionTotal — every `pending` row.
 *   needsAttention      — at most `LOYALTY_READ_QUEUE_LIMIT` of them, newest received date first,
 *                         then id descending (ordered here, so an unordered list is refused).
 *   coverage            — one entry per program that has a sender domain (the producer's duty: the
 *                         same programs as `inbox.senderDomains`; not cross-checked here).
 *   fromMail            — at most one entry per membership.
 *   screenshotDue       — (P8-42d) the ids of the memberships that need a balance from a screenshot,
 *                         strictly ascending, so each membership appears once however many sender
 *                         domains its program has. `[]` when nobody is due, never null or absent.
 *                         DERIVED on every read, never stored, in the same snapshot as the rest of the
 *                         panel, with every day count computed by Postgres from CURRENT_DATE (no JS
 *                         clock). Let T be `LOYALTY_INBOX_SILENCE_DAYS` (no new constant). "The inbox is
 *                         bringing balances for program P" exactly when all three hold: P has at least
 *                         one sender domain; P's `balanceInLastStatement` in `coverage` is `yes`; and
 *                         the greatest `last_seen_on` over P's domains is not null and at most T days
 *                         before CURRENT_DATE. A membership of P is due exactly when the inbox is not
 *                         bringing balances for P AND either it has no observation or CURRENT_DATE
 *                         minus its current observation's as-of is STRICTLY greater than T. Exactly T
 *                         days old is not due; a future-dated current observation is not due. "Current"
 *                         is the shared reducer's choice (greatest as-of, then recorded time, then id),
 *                         so an older screenshot recorded later does not clear a due membership. Why:
 *                         a program the inbox serves is never nagged (forwarding health covers it),
 *                         while one whose newest statement had no balance, or whose mail went quiet,
 *                         is; a membership with no reading is due because "—" is what the person wants
 *                         gone. Identical for every viewer.
 *
 * Strict at every depth: no key can hold a subject, a body, the text sent to the model, a URL, an
 * address, a full member number, a key or the model's output. Identical for every viewer.
 */
export const LoyaltyInboxReadPanelSchema = z
  .strictObject({
    readable: z.boolean(),
    lastRead: LoyaltyReadLastReadSchema.nullable(),
    waiting: InboxCountSchema,
    failed: InboxCountSchema,
    needsAttentionTotal: InboxCountSchema,
    needsAttention: z.array(LoyaltyReadItemSchema).max(LOYALTY_READ_QUEUE_LIMIT),
    coverage: z.array(LoyaltyReadCoverageEntrySchema),
    fromMail: z.array(LoyaltyReadFromMailSchema),
    screenshotDue: z.array(LoyaltyIdSchema),
  })
  .refine((p) => p.needsAttention.length <= p.needsAttentionTotal, {
    message: 'the listed items exceed the total',
    path: ['needsAttentionTotal'],
  })
  // Strictly ascending, so a membership can never appear twice (P8-42d, D3). Placed mid-chain so
  // the existing chain's closing line is untouched.
  .refine((p) => p.screenshotDue.every((id, k, a) => k === 0 || a[k - 1] < id), {
    message: 'screenshotDue is strictly ascending with no repeat',
    path: ['screenshotDue'],
  })
  .refine(
    (p) =>
      p.needsAttention.every((it, k, a) => {
        if (k === 0) return true;
        const prev = a[k - 1];
        return prev.receivedOn > it.receivedOn || (prev.receivedOn === it.receivedOn && prev.id > it.id);
      }),
    { message: 'items are newest received first, then id descending', path: ['needsAttention'] }
  )
  .refine((p) => new Set(p.coverage.map((c) => c.programId)).size === p.coverage.length, {
    message: 'a program appears twice in coverage',
    path: ['coverage'],
  })
  .refine((p) => new Set(p.fromMail.map((f) => f.membershipId)).size === p.fromMail.length, {
    message: 'a membership appears twice in fromMail',
    path: ['fromMail'],
  });

/**
 * `POST /api/v1/loyalty/inbox/read` (P8-42c2). HTTP 200 for all four outcomes.
 *
 *   read      — messages read in this run: `applied + queued + stale + noBalance + discarded`
 *               (refined below).
 *   applied   — auto-applied (`applied`).        queued    — newly `pending`.
 *   stale     — `stale`.                          noBalance — `no_balance`.
 *   discarded — `not_mine_known`.
 *   failed    — messages whose attempt failed in this run (left `retry` or `failed`).
 *   remaining — messages still unread after the run (unread or `retry`, with bytes).
 *   errorCode — set exactly when `outcome` is `error`.
 *
 * `disabled` and `already_running` ran nothing, so every count is zero. Strict: no subject, body,
 * text, raw byte, balance, suffix or library text.
 */
export const LoyaltyInboxReadRunSchema = z
  .strictObject({
    outcome: LoyaltyReadOutcomeSchema,
    read: InboxCountSchema,
    applied: InboxCountSchema,
    queued: InboxCountSchema,
    stale: InboxCountSchema,
    noBalance: InboxCountSchema,
    discarded: InboxCountSchema,
    failed: InboxCountSchema,
    remaining: InboxCountSchema,
    errorCode: LoyaltyReadRunErrorCodeSchema.nullable(),
  })
  .refine((r) => r.read === r.applied + r.queued + r.stale + r.noBalance + r.discarded, {
    message: 'read is the sum of applied, queued, stale, noBalance and discarded',
    path: ['read'],
  })
  .refine((r) => (r.errorCode !== null) === (r.outcome === 'error'), {
    message: 'errorCode is set exactly when the outcome is error',
    path: ['errorCode'],
  })
  .refine(
    (r) =>
      (r.outcome !== 'disabled' && r.outcome !== 'already_running') ||
      [r.read, r.applied, r.queued, r.stale, r.noBalance, r.discarded, r.failed, r.remaining].every((n) => n === 0),
    { message: 'a run that did not run has zero counts', path: ['outcome'] }
  );

/** `POST /api/v1/loyalty/inbox/readings/[id]` (P8-42c2): the item and the state the action set. */
export const LoyaltyInboxResolveSchema = z.strictObject({
  id: LoyaltyIdSchema,
  state: LoyaltyReadStateSchema.extract(['applied_by_hand', 'not_mine', 'ignored']),
});

// ─── Reading a screenshot (P8-42d) ──────────────────────────────────────────────────────────────
//
// One screenshot of a program's app is read by Claude as a PROPOSAL for one membership, shown in a
// form, and saved only when the person taps confirm. The image is read and discarded within the
// read request: no table, file, cache, log or payload holds it, and there is no stored proposal, so
// the confirm route is stateless. Nothing here needs a migration: `loyalty_observations.source`
// already allows `screenshot`.

/**
 * What a screenshot read did. All three are HTTP 200; the form is usable by hand after each.
 *   read     — the model answered and the clean pass ran. The data fields may all be null (nothing
 *              could be read), which is a reading, not an error.
 *   disabled — no `ANTHROPIC_API_KEY`; nothing was sent.
 *   error    — the call failed; `errorCode` says how. No library or model text accompanies it.
 */
export const LOYALTY_SCREENSHOT_OUTCOMES = ['read', 'disabled', 'error'] as const;
export const LoyaltyScreenshotOutcomeSchema = z.enum(LOYALTY_SCREENSHOT_OUTCOMES);

/**
 * `POST /api/v1/loyalty/memberships/[id]/screenshot` — the read answer. Writes nothing.
 *
 *   balance, unit — the cleaned reading, canonical text for the unit, null together. Null means the
 *                   screenshot showed no usable figure (never rounded, never defaulted to zero); a
 *                   read zero is a canonical zero for the unit and is a reading.
 *   asOf          — the date the screenshot states, or null (the form then offers the device's day).
 *   maskedSuffix  — the suffix the SCREENSHOT printed, masked (four bullets plus 3 or 4 characters),
 *                   never the membership's stored number and never the full printed number.
 *   programCheck, suffixCheck, unitCheck — comparisons with the membership the read was started
 *                   from. `not_stated` means "could not compare" (nothing printed, or nothing stored
 *                   to compare with) and is neither a match nor a warning. A `mismatch` WARNS and
 *                   never blocks: the person chose the membership and can see the screenshot, and
 *                   the confirm route has no stored read to block against.
 *   expiryWarnings, instruments — shown as information only; confirm stores neither.
 *
 * The refinements make a contradictory answer unparseable: a code exactly on `error`; balance and
 * unit together; a non-canonical balance; any data, or any check other than `not_stated`, on
 * `disabled` or `error`; a unit comparison with no unit; a suffix comparison with no suffix. Strict
 * at every depth, so no key can carry a name, a full member number, the image or the model's text.
 */
export const LoyaltyScreenshotReadSchema = z
  .strictObject({
    outcome: LoyaltyScreenshotOutcomeSchema,
    errorCode: LoyaltyReadErrorCodeSchema.nullable(),
    balance: z.string().nullable(),
    unit: LoyaltyUnitSchema.nullable(),
    asOf: calendarDate.nullable(),
    maskedSuffix: LoyaltyReadMaskedSuffixSchema.nullable(),
    programCheck: LoyaltyReadProgramCheckSchema,
    suffixCheck: LoyaltyReadProgramCheckSchema,
    unitCheck: LoyaltyReadProgramCheckSchema,
    expiryWarnings: z.array(LoyaltyReadExpiryWarningSchema).max(LOYALTY_READ_EXPIRY_MAX),
    instruments: z.array(LoyaltyReadInstrumentSchema).max(LOYALTY_READ_INSTRUMENT_MAX),
  })
  .refine((r) => (r.errorCode !== null) === (r.outcome === 'error'), {
    message: 'errorCode is set exactly when the outcome is error',
    path: ['errorCode'],
  })
  .refine((r) => (r.balance === null) === (r.unit === null), {
    message: 'balance and unit are null together or present together',
    path: ['balance'],
  })
  .refine((r) => r.balance === null || r.unit === null || isCanonicalForUnit(r.unit, r.balance), {
    message: 'the balance is not in the canonical form for its unit',
    path: ['balance'],
  })
  .refine(
    (r) =>
      r.outcome === 'read' ||
      (r.balance === null &&
        r.unit === null &&
        r.asOf === null &&
        r.maskedSuffix === null &&
        r.expiryWarnings.length === 0 &&
        r.instruments.length === 0 &&
        r.programCheck === 'not_stated' &&
        r.suffixCheck === 'not_stated' &&
        r.unitCheck === 'not_stated'),
    { message: 'a disabled or failed read carries no data and no comparison', path: ['outcome'] }
  )
  .refine((r) => r.unitCheck === 'not_stated' || r.unit !== null, {
    message: 'a unit comparison needs a unit',
    path: ['unitCheck'],
  })
  .refine((r) => r.suffixCheck === 'not_stated' || r.maskedSuffix !== null, {
    message: 'a suffix comparison needs a suffix',
    path: ['suffixCheck'],
  });

/**
 * `POST /api/v1/loyalty/memberships/[id]/screenshot/confirm` — appends one observation whose source
 * the HANDLER sets to `screenshot`; answers `LoyaltyMembershipResponseSchema` (201).
 *
 * There is deliberately no `source` key, and the strict object refuses one of any value: a client
 * never chooses provenance, and the typed route keeps refusing `screenshot`. The balance rule is the
 * typed path's (`isBalanceForUnit`); the as-of limit (more than one day after Postgres's CURRENT_DATE
 * is 400) is the handler's, as on the typed path. Whether the new row becomes current is the shared
 * reducer's existing rule: an as-of greater than or equal to the current one's wins (a tie goes to
 * the later recorded row), a strictly older one is recorded but not current. Error messages never
 * echo the submitted value.
 */
export const LoyaltyScreenshotConfirmRequestSchema = z
  .strictObject({
    asOf: calendarDate,
    balance: LoyaltyBalanceInputSchema,
    unit: LoyaltyUnitSchema,
  })
  .refine((b) => isBalanceForUnit(b.unit, b.balance), {
    message: 'the balance is not valid for its unit',
    path: ['balance'],
  });

/**
 * `GET /api/v1/loyalty` — the whole picture, masked numbers only.
 *
 *   members     — every household member, by display name then id.
 *   programs    — the whole catalog with aliases, by name then id.
 *   cards       — one per program with at least one membership, by program name then id.
 *   instruments — unused before used, then expiry ascending with null expiry last, then id
 *                 ascending (the page's order, decided by the server).
 *   cardAccounts — every account whose type is `credit`, linked or not, by name then id: the
 *                 choices for "Link a card". Never an account of another type.
 *   inbox       — the loyalty inbox panel (P8-42c1, `LoyaltyInboxSchema`). Required. Identical for
 *                 every viewer; it reads no ledger row.
 *   inboxRead   — the reading panel (P8-42c2, `LoyaltyInboxReadPanelSchema`). Required. Identical
 *                 for every viewer; it reads no ledger row.
 */
export const LoyaltyOverviewSchema = z.strictObject({
  members: z.array(LoyaltyMemberSchema),
  programs: z.array(LoyaltyProgramSchema),
  cards: z.array(LoyaltyProgramCardSchema),
  instruments: z.array(LoyaltyInstrumentSchema),
  cardAccounts: z.array(LoyaltyCardAccountSchema),
  inbox: LoyaltyInboxSchema,
  inboxRead: LoyaltyInboxReadPanelSchema,
});

/**
 * THE FULL MEMBER NUMBER — `GET /api/v1/loyalty/memberships/[id]/member-number` only, to a `browser`
 * session only, fetched by the copy action on click and never on page load. `memberNumber` is null
 * when none is stored. No other schema in this file has a field that can hold the full value.
 */
export const LoyaltyMemberNumberSchema = z.strictObject({
  membershipId: LoyaltyIdSchema,
  memberNumber: z.string().min(1).nullable(),
});

export const LoyaltyOverviewResponseSchema = apiResponseSchema(LoyaltyOverviewSchema);
/** `POST …/members`, `PATCH …/members/[id]`. */
export const LoyaltyMemberResponseSchema = apiResponseSchema(LoyaltyMemberSchema);
/** `POST …/programs`, `PATCH …/programs/[id]`. */
export const LoyaltyProgramResponseSchema = apiResponseSchema(LoyaltyProgramSchema);
/** `POST …/memberships`, `PATCH …/memberships/[id]`, and `POST …/memberships/[id]/observations` (the refreshed view). */
export const LoyaltyMembershipResponseSchema = apiResponseSchema(LoyaltyMembershipSchema);
/** `GET …/memberships/[id]/member-number`. */
export const LoyaltyMemberNumberResponseSchema = apiResponseSchema(LoyaltyMemberNumberSchema);
/** `POST …/instruments`, `PATCH …/instruments/[id]`. */
export const LoyaltyInstrumentResponseSchema = apiResponseSchema(LoyaltyInstrumentSchema);
/** `POST …/inbox/poll`. */
export const LoyaltyInboxPollResponseSchema = apiResponseSchema(LoyaltyInboxPollSchema);
/** `POST …/inbox/read`. */
export const LoyaltyInboxReadResponseSchema = apiResponseSchema(LoyaltyInboxReadRunSchema);
/** `POST …/inbox/readings/[id]`. */
export const LoyaltyInboxResolveResponseSchema = apiResponseSchema(LoyaltyInboxResolveSchema);
/** `POST …/memberships/[id]/screenshot`. The confirm route answers `LoyaltyMembershipResponseSchema`. */
export const LoyaltyScreenshotReadResponseSchema = apiResponseSchema(LoyaltyScreenshotReadSchema);

export type LoyaltyUnit = z.infer<typeof LoyaltyUnitSchema>;
export type LoyaltyProgramKind = z.infer<typeof LoyaltyProgramKindSchema>;
export type LoyaltyInstrumentKind = z.infer<typeof LoyaltyInstrumentKindSchema>;
export type LoyaltyObservationSource = z.infer<typeof LoyaltyObservationSourceSchema>;
export type LoyaltyInstrumentSource = z.infer<typeof LoyaltyInstrumentSourceSchema>;
export type LoyaltyErrorCode = z.infer<typeof LoyaltyErrorCodeSchema>;
export type LoyaltyFeeWatchState = z.infer<typeof LoyaltyFeeWatchStateSchema>;
export type LoyaltyBenefitInput = z.infer<typeof LoyaltyBenefitInputSchema>;
export type LoyaltyBenefit = z.infer<typeof LoyaltyBenefitSchema>;
export type LoyaltyFeeWatch = z.infer<typeof LoyaltyFeeWatchSchema>;
export type LoyaltyCardAccount = z.infer<typeof LoyaltyCardAccountSchema>;
export type LoyaltyEarnMatchKind = z.infer<typeof LoyaltyEarnMatchKindSchema>;
export type LoyaltyEarnBasis = z.infer<typeof LoyaltyEarnBasisSchema>;
export type LoyaltyEarnUnit = z.infer<typeof LoyaltyEarnUnitSchema>;
export type LoyaltyEarnRuleInput = z.infer<typeof LoyaltyEarnRuleInputSchema>;
export type LoyaltyEarnInput = z.infer<typeof LoyaltyEarnInputSchema>;
export type LoyaltyEarnRule = z.infer<typeof LoyaltyEarnRuleSchema>;
export type LoyaltyEarn = z.infer<typeof LoyaltyEarnSchema>;
export type LoyaltyEarnEstimate = z.infer<typeof LoyaltyEarnEstimateSchema>;
export type LoyaltyEarnComparison = z.infer<typeof LoyaltyEarnComparisonSchema>;
export type LoyaltyMemberCreateRequest = z.infer<typeof LoyaltyMemberCreateRequestSchema>;
export type LoyaltyMemberPatchRequest = z.infer<typeof LoyaltyMemberPatchRequestSchema>;
export type LoyaltyProgramCreateRequest = z.infer<typeof LoyaltyProgramCreateRequestSchema>;
export type LoyaltyProgramPatchRequest = z.infer<typeof LoyaltyProgramPatchRequestSchema>;
export type LoyaltyMembershipCreateRequest = z.infer<typeof LoyaltyMembershipCreateRequestSchema>;
export type LoyaltyMembershipPatchRequest = z.infer<typeof LoyaltyMembershipPatchRequestSchema>;
export type LoyaltyObservationCreateRequest = z.infer<typeof LoyaltyObservationCreateRequestSchema>;
export type LoyaltyInstrumentCreateRequest = z.infer<typeof LoyaltyInstrumentCreateRequestSchema>;
export type LoyaltyInstrumentPatchRequest = z.infer<typeof LoyaltyInstrumentPatchRequestSchema>;
export type LoyaltyMember = z.infer<typeof LoyaltyMemberSchema>;
export type LoyaltyProgram = z.infer<typeof LoyaltyProgramSchema>;
export type LoyaltyMembership = z.infer<typeof LoyaltyMembershipSchema>;
export type LoyaltyProgramCard = z.infer<typeof LoyaltyProgramCardSchema>;
export type LoyaltyInstrument = z.infer<typeof LoyaltyInstrumentSchema>;
export type LoyaltyOverview = z.infer<typeof LoyaltyOverviewSchema>;
export type LoyaltyMemberNumber = z.infer<typeof LoyaltyMemberNumberSchema>;
export type LoyaltyInboxOrigin = z.infer<typeof LoyaltyInboxOriginSchema>;
export type LoyaltyInboxAttribution = z.infer<typeof LoyaltyInboxAttributionSchema>;
export type LoyaltyInboxPollErrorCode = z.infer<typeof LoyaltyInboxPollErrorCodeSchema>;
export type LoyaltyInboxPollOutcome = z.infer<typeof LoyaltyInboxPollOutcomeSchema>;
export type LoyaltyInboxConfigProblem = z.infer<typeof LoyaltyInboxConfigProblemSchema>;
export type LoyaltyInboxRequiredEnv = z.infer<typeof LoyaltyInboxRequiredEnvSchema>;
export type LoyaltyInboxForwardingState = z.infer<typeof LoyaltyInboxForwardingStateSchema>;
export type LoyaltyInboxLastCheck = z.infer<typeof LoyaltyInboxLastCheckSchema>;
export type LoyaltyInboxSenderDomains = z.infer<typeof LoyaltyInboxSenderDomainsSchema>;
export type LoyaltyInboxCoverage = z.infer<typeof LoyaltyInboxCoverageSchema>;
export type LoyaltyInboxForwarding = z.infer<typeof LoyaltyInboxForwardingSchema>;
export type LoyaltyInboxUnknownSender = z.infer<typeof LoyaltyInboxUnknownSenderSchema>;
export type LoyaltyInbox = z.infer<typeof LoyaltyInboxSchema>;
export type LoyaltyInboxPoll = z.infer<typeof LoyaltyInboxPollSchema>;
export type LoyaltyReadState = z.infer<typeof LoyaltyReadStateSchema>;
export type LoyaltyReadReason = z.infer<typeof LoyaltyReadReasonSchema>;
export type LoyaltyReadErrorCode = z.infer<typeof LoyaltyReadErrorCodeSchema>;
export type LoyaltyReadRunErrorCode = z.infer<typeof LoyaltyReadRunErrorCodeSchema>;
export type LoyaltyReadOutcome = z.infer<typeof LoyaltyReadOutcomeSchema>;
export type LoyaltyReadAction = z.infer<typeof LoyaltyReadActionSchema>;
export type LoyaltyReadExpiryKind = z.infer<typeof LoyaltyReadExpiryKindSchema>;
export type LoyaltyReadProgramCheck = z.infer<typeof LoyaltyReadProgramCheckSchema>;
export type LoyaltyReadCoverage = z.infer<typeof LoyaltyReadCoverageSchema>;
export type LoyaltyReadExpiryWarning = z.infer<typeof LoyaltyReadExpiryWarningSchema>;
export type LoyaltyReadInstrument = z.infer<typeof LoyaltyReadInstrumentSchema>;
export type LoyaltyReadItem = z.infer<typeof LoyaltyReadItemSchema>;
export type LoyaltyReadCoverageEntry = z.infer<typeof LoyaltyReadCoverageEntrySchema>;
export type LoyaltyReadFromMail = z.infer<typeof LoyaltyReadFromMailSchema>;
export type LoyaltyReadLastRead = z.infer<typeof LoyaltyReadLastReadSchema>;
export type LoyaltyInboxReadPanel = z.infer<typeof LoyaltyInboxReadPanelSchema>;
export type LoyaltyInboxReadRequest = z.infer<typeof LoyaltyInboxReadRequestSchema>;
export type LoyaltyInboxReadRun = z.infer<typeof LoyaltyInboxReadRunSchema>;
export type LoyaltyInboxResolveRequest = z.infer<typeof LoyaltyInboxResolveRequestSchema>;
export type LoyaltyInboxResolve = z.infer<typeof LoyaltyInboxResolveSchema>;
export type LoyaltyScreenshotOutcome = z.infer<typeof LoyaltyScreenshotOutcomeSchema>;
export type LoyaltyScreenshotRead = z.infer<typeof LoyaltyScreenshotReadSchema>;
export type LoyaltyScreenshotConfirmRequest = z.infer<typeof LoyaltyScreenshotConfirmRequestSchema>;

// ─── Hotel stays (P8-42e1) ──────────────────────────────────────────────────────────────────────
//
// Hotel confirmations, changes and cancellations from the loyalty inbox are read by a SECOND,
// separate booking read and become stays (tables in migrations/1793200000000_loyalty_stays.sql); a
// typed route adds or corrects one by hand. A stay is never deleted: a cancellation sets its state.
// The year's counted nights are DERIVED on every read from Postgres's CURRENT_DATE and never stored.
//
// THE CONFIRMATION CODE IS AN IDENTIFIER. It is stored in full (it is the dedupe key) and NO response
// schema here has a field that can hold it: every payload carries `maskedCode`, the existing masked
// member-number form, so at most four characters of a code can ever fit. Requests may carry a full
// code (it is how a typed stay is keyed), and an error answering one never echoes it.
//
// The bookings payload is a separate payload with its own loader; `LoyaltyOverviewSchema` and
// `LoyaltyInboxReadPanelSchema` are deliberately unchanged.

/**
 * The most nights one stay may span. Equals `loyalty_stays_nights_range`. A stay is at least one
 * night: a check-out not strictly after its check-in is not a stay.
 */
export const LOYALTY_STAY_MAX_NIGHTS = 60;
/** A stay's state. Equals `loyalty_stays_state_check`. A cancelled stay is kept, counted nowhere and listed nowhere. */
export const LOYALTY_STAY_STATES = ['booked', 'cancelled'] as const;
/**
 * Who last decided a stay. Equals `loyalty_stays_source_check`. Never in a request body: the typed
 * route writes `typed`, the booking read writes `email`.
 */
export const LOYALTY_STAY_SOURCES = ['typed', 'email'] as const;
/**
 * What the booking read says a message is. Equals `loyalty_inbox_booking_reads_kind_check`. A
 * `flight` is recorded with nothing extracted (flights are a later step); `none` is not a booking.
 */
export const LOYALTY_BOOKING_KINDS = ['hotel_booked', 'hotel_cancelled', 'flight', 'none'] as const;
/**
 * Why a booking was held for a person instead of placed. Equals
 * `loyalty_inbox_booking_reads_reason_check`. The attribution rule (SPEC.md D9) never guesses.
 */
export const LOYALTY_BOOKING_HOLD_REASONS = [
  'no_suffix',
  'unmatched_suffix',
  'ambiguous_suffix',
  'forwarder_conflict',
  'program_mismatch',
] as const;
/** The three one-tap actions on a held booking. */
export const LOYALTY_BOOKING_ACTIONS = ['place', 'not_mine', 'ignore'] as const;

export const LoyaltyStayStateSchema = z.enum(LOYALTY_STAY_STATES);
export const LoyaltyStaySourceSchema = z.enum(LOYALTY_STAY_SOURCES);
export const LoyaltyBookingKindSchema = z.enum(LOYALTY_BOOKING_KINDS);
export const LoyaltyBookingHoldReasonSchema = z.enum(LOYALTY_BOOKING_HOLD_REASONS);
export const LoyaltyBookingActionSchema = z.enum(LOYALTY_BOOKING_ACTIONS);

/**
 * The day number of a `YYYY-MM-DD` text that already passed `calendarDate`, by integer arithmetic
 * on its parts (days from civil, proleptic Gregorian). Never a JS Date, so no time zone can move a
 * night count. Differences of two of these are exact whole days.
 */
const stayDayNumber = (date: string): number => {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
};

/** Nights between two valid calendar dates: check-out minus check-in, in whole days. */
const stayNights = (checkIn: string, checkOut: string) => stayDayNumber(checkOut) - stayDayNumber(checkIn);

/**
 * A confirmation code's normal form: its ASCII letters and digits only, upper-cased. Non-ASCII
 * characters are dropped BEFORE upper-casing, so a non-ASCII letter can never become an ASCII one
 * and create a match. Valid with 4 to 20 characters. Equals `loyalty_stays_confirmation_code_shape`.
 */
const normalisedStayCode = (text: string) => text.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
const isStayCode = (code: string) => /^[A-Z0-9]{4,20}$/.test(code);

/**
 * A property name as stored: trimmed, 1 to 80 characters, no `<`, `>` or control character. Equals
 * `loyalty_stays_property_shape`. Built with the constructor so the Unicode property escape does
 * not depend on the compile target.
 */
const STAY_PROPERTY_FORBIDDEN = new RegExp('[<>\\p{Cc}]', 'u');
const isStayProperty = (s: string) =>
  s === s.trim() && chars(s) >= 1 && chars(s) <= 80 && !STAY_PROPERTY_FORBIDDEN.test(s);

/** A stay's dates in order and within the bound. Both already passed `calendarDate`. */
const stayDatesOk = (s: { checkIn: string; checkOut: string }) =>
  s.checkOut > s.checkIn && stayNights(s.checkIn, s.checkOut) <= LOYALTY_STAY_MAX_NIGHTS;

/**
 * One stay as every payload shows it. `maskedCode` is the ONLY code field and it is masked.
 * `nights` is the database's derived count, refined here to equal the dates' difference, so a
 * producer cannot emit a figure that contradicts its dates. `property` null = not stated (rendered
 * `Property not stated`); `award` null = not stated, never false. The mail evidence behind a stay
 * is deliberately not emitted.
 */
export const LoyaltyStaySchema = z
  .strictObject({
    id: LoyaltyIdSchema,
    membershipId: LoyaltyIdSchema,
    programId: LoyaltyIdSchema,
    property: z.string().refine(isStayProperty, 'expected a stored property name').nullable(),
    maskedCode: LoyaltyMaskedMemberNumberSchema,
    checkIn: calendarDate,
    checkOut: calendarDate,
    nights: z.int().min(1).max(LOYALTY_STAY_MAX_NIGHTS),
    state: LoyaltyStayStateSchema,
    source: LoyaltyStaySourceSchema,
    award: z.boolean().nullable(),
  })
  .refine((s) => s.nights === stayNights(s.checkIn, s.checkOut), {
    message: 'nights is the difference of the dates',
    path: ['nights'],
  });

/**
 * `POST /api/v1/loyalty/stays` — add a stay by hand (201) or, when the program and normalised code
 * already exist on the same membership, correct it (200). The handler normalises the code and the
 * property (trimmed) before writing; the membership must be of a hotel-kind program, and a code
 * already recorded under another membership of the program is refused, both 400 `INVALID_INPUT`.
 *
 * There is deliberately no `source`, `nights` or `id` key, and the strict object refuses each: a
 * client never chooses provenance, and nights are derived by the database. `property` and `award`
 * are required keys whose null means "not stated" (never an empty string, never false). `state:
 * 'cancelled'` is the only way to cancel by hand; nothing deletes. Error messages never echo input.
 */
export const LoyaltyStayCreateRequestSchema = z
  .strictObject({
    membershipId: LoyaltyIdSchema,
    confirmationCode: z
      .string()
      .refine((s) => isStayCode(normalisedStayCode(s)), 'a confirmation code is 4 to 20 letters or digits'),
    checkIn: calendarDate,
    checkOut: calendarDate,
    property: z
      .string()
      .refine((s) => isStayProperty(s.trim()), 'a property is 1 to 80 characters with no angle brackets')
      .nullable(),
    state: LoyaltyStayStateSchema,
    award: z.boolean().nullable(),
  })
  .refine((b) => b.checkOut > b.checkIn, {
    message: 'the check-out must be after the check-in',
    path: ['checkOut'],
  })
  .refine((b) => b.checkOut <= b.checkIn || stayNights(b.checkIn, b.checkOut) <= LOYALTY_STAY_MAX_NIGHTS, {
    message: `a stay is at most ${LOYALTY_STAY_MAX_NIGHTS} nights`,
    path: ['checkOut'],
  });

/** Hold reasons decided on a printed suffix: an item with one of these always has one. */
const SUFFIX_DECIDED_HOLDS: readonly string[] = ['unmatched_suffix', 'ambiguous_suffix', 'forwarder_conflict'];

/**
 * One held booking (a `pending` booking-read row), for one tap.
 *
 *   maskedSuffix           — the printed suffix, masked; null exactly for `no_suffix` (and possibly
 *                            `program_mismatch`).
 *   state                  — `booked` for a confirmation or change, `cancelled` for a cancellation.
 *   maskedCode             — the code, masked. The full code never leaves the server.
 *   candidateMembershipIds — memberships of the item's program whose stored number ends with the
 *                            suffix, computed in SQL at read time, ascending, no repeat; empty with
 *                            no suffix. Ids only.
 *   codeCancelled          — (P8-42e1c) true exactly when the item's `state` is `booked` and
 *                            `loyalty_stays` holds a row of the item's program and code in state
 *                            `cancelled`; false otherwise, and always false for a `cancelled` item.
 *                            It warns that placing this item will not bring the stay back. NEVER
 *                            STORED: computed in SQL at read time in the same snapshot as the queue,
 *                            so an item held before its code was cancelled reads true as soon as the
 *                            cancellation exists. The loader ALWAYS sets it to a real boolean; the key
 *                            is optional only because a new required key is breaking under BUILD.md
 *                            §9.2, and a consumer reads anything other than `true` as not cancelled.
 */
export const LoyaltyBookingQueueItemSchema = z
  .strictObject({
    id: LoyaltyIdSchema,
    programId: LoyaltyIdSchema,
    receivedOn: calendarDate,
    reason: LoyaltyBookingHoldReasonSchema,
    maskedSuffix: LoyaltyReadMaskedSuffixSchema.nullable(),
    property: z.string().refine(isStayProperty, 'expected a stored property name').nullable(),
    checkIn: calendarDate,
    checkOut: calendarDate,
    maskedCode: LoyaltyMaskedMemberNumberSchema,
    state: LoyaltyStayStateSchema,
    candidateMembershipIds: z.array(LoyaltyIdSchema),
    codeCancelled: z.boolean().optional(),
  })
  .refine(stayDatesOk, {
    message: 'the check-out is after the check-in, within the night limit',
    path: ['checkOut'],
  })
  .refine((i) => i.reason !== 'no_suffix' || i.maskedSuffix === null, {
    message: 'no_suffix carries no suffix',
    path: ['maskedSuffix'],
  })
  .refine((i) => !SUFFIX_DECIDED_HOLDS.includes(i.reason) || i.maskedSuffix !== null, {
    message: 'this reason was decided on a suffix',
    path: ['maskedSuffix'],
  })
  .refine((i) => i.maskedSuffix !== null || i.candidateMembershipIds.length === 0, {
    message: 'with no suffix there are no candidates',
    path: ['candidateMembershipIds'],
  })
  .refine((i) => i.candidateMembershipIds.every((id, k, a) => k === 0 || a[k - 1] < id), {
    message: 'candidates are ascending with no repeat',
    path: ['candidateMembershipIds'],
  });

/**
 * One hotel membership's counted nights this year (SPEC.md D11). A stay counts exactly when it is
 * `booked`, its check-out is on or before CURRENT_DATE and in CURRENT_DATE's year; it contributes
 * all its nights to the year of its CHECK-OUT. `nightsThisYear` is null when nothing counts
 * (rendered `—`), never 0. Every night of a counted stay counts; no program rule is applied.
 */
export const LoyaltyBookingNightsSchema = z.strictObject({
  membershipId: LoyaltyIdSchema,
  nightsThisYear: z.int().min(1).nullable(),
});

/**
 * THE BOOKINGS PAYLOAD for the `Hotel stays` section on /travel. Every value is produced in one
 * snapshot, with `year` and every date rule from Postgres's CURRENT_DATE.
 *
 *   year      — CURRENT_DATE's year.
 *   nights    — one entry per membership of a hotel-kind program, membership ids strictly ascending.
 *   upcoming  — booked stays whose check-out is after CURRENT_DATE, by check-in then id.
 *   completed — the counted stays (see `LoyaltyBookingNightsSchema`), by check-out descending then id.
 *   queue     — held bookings, at most `LOYALTY_READ_QUEUE_LIMIT`, newest received first then id
 *               descending (ordered here, so an unordered list is refused).
 *
 * `upcoming` and `completed` hold only `booked` stays: a cancelled stay is in no list. Strict at
 * every depth, so no key can hold a full code, a guest name, a price or a member number.
 */
export const LoyaltyBookingsSchema = z
  .strictObject({
    year: z.int().min(1),
    nights: z.array(LoyaltyBookingNightsSchema),
    upcoming: z.array(LoyaltyStaySchema),
    completed: z.array(LoyaltyStaySchema),
    queue: z.array(LoyaltyBookingQueueItemSchema).max(LOYALTY_READ_QUEUE_LIMIT),
  })
  .refine((b) => b.nights.every((n, k, a) => k === 0 || a[k - 1].membershipId < n.membershipId), {
    message: 'nights is strictly ascending by membership with no repeat',
    path: ['nights'],
  })
  .refine((b) => b.upcoming.every((s) => s.state === 'booked'), {
    message: 'a cancelled stay is never upcoming',
    path: ['upcoming'],
  })
  .refine((b) => b.completed.every((s) => s.state === 'booked'), {
    message: 'a cancelled stay is never completed',
    path: ['completed'],
  })
  .refine(
    (b) =>
      b.queue.every((it, k, a) => {
        if (k === 0) return true;
        const prev = a[k - 1];
        return prev.receivedOn > it.receivedOn || (prev.receivedOn === it.receivedOn && prev.id > it.id);
      }),
    { message: 'held bookings are newest received first, then id descending', path: ['queue'] }
  );

/**
 * `POST /api/v1/loyalty/inbox/bookings/[id]` — one action on one held booking, only while it is
 * `pending` (else 409 `ITEM_RESOLVED`).
 *
 *   place    — `membershipId` is required and must be a membership of the item's program (else 400
 *              `INVALID_INPUT`). Applies the booking by the dedupe and supersession rules; the item
 *              becomes `placed_by_hand`. Two simultaneous places make one stay.
 *   not_mine — the item becomes `not_mine`; with a suffix, (program, suffix) is recorded in
 *              `loyalty_inbox_not_mine` idempotently and every other held booking of that pair follows.
 *   ignore   — the item becomes `ignored`.
 *
 * Discriminated on `action` and strict per branch, so `membershipId` with `not_mine` or `ignore` is
 * refused rather than silently dropped. Error messages never echo input.
 */
export const LoyaltyBookingResolveRequestSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('place'), membershipId: LoyaltyIdSchema }),
  z.strictObject({ action: z.literal('not_mine') }),
  z.strictObject({ action: z.literal('ignore') }),
]);

/** `POST /api/v1/loyalty/inbox/bookings/[id]`: the item and the state the action set. */
export const LoyaltyBookingResolveSchema = z.strictObject({
  id: LoyaltyIdSchema,
  state: z.enum(['placed_by_hand', 'not_mine', 'ignored']),
});

/** `POST …/stays` (201 created, 200 corrected). */
export const LoyaltyStayResponseSchema = apiResponseSchema(LoyaltyStaySchema);
/** `POST …/inbox/bookings/[id]`. */
export const LoyaltyBookingResolveResponseSchema = apiResponseSchema(LoyaltyBookingResolveSchema);

export type LoyaltyStayState = z.infer<typeof LoyaltyStayStateSchema>;
export type LoyaltyStaySource = z.infer<typeof LoyaltyStaySourceSchema>;
export type LoyaltyBookingKind = z.infer<typeof LoyaltyBookingKindSchema>;
export type LoyaltyBookingHoldReason = z.infer<typeof LoyaltyBookingHoldReasonSchema>;
export type LoyaltyBookingAction = z.infer<typeof LoyaltyBookingActionSchema>;
export type LoyaltyStay = z.infer<typeof LoyaltyStaySchema>;
export type LoyaltyStayCreateRequest = z.infer<typeof LoyaltyStayCreateRequestSchema>;
export type LoyaltyBookingQueueItem = z.infer<typeof LoyaltyBookingQueueItemSchema>;
export type LoyaltyBookingNights = z.infer<typeof LoyaltyBookingNightsSchema>;
export type LoyaltyBookings = z.infer<typeof LoyaltyBookingsSchema>;
export type LoyaltyBookingResolveRequest = z.infer<typeof LoyaltyBookingResolveRequestSchema>;
export type LoyaltyBookingResolve = z.infer<typeof LoyaltyBookingResolveSchema>;

// ─── Flights (P8-42e1b) ─────────────────────────────────────────────────────────────────────────
//
// Flight confirmations, changes and cancellations from airline-program mail are read by a THIRD,
// separate flight read and become segments, one per leg (tables in
// migrations/1793300000000_loyalty_segments.sql); a typed route adds or corrects one by hand. A
// segment is never deleted: a cancellation sets its state.
//
// A LEG'S IDENTITY is (program, normalised code, flight date, carrier, flight number). Origin,
// destination and award are attributes a later mail may update. That rule lives in the database's
// UNIQUE constraint and the application's plan; no schema here restates it.
//
// THE CONFIRMATION CODE IS AN IDENTIFIER, exactly as for stays: no response schema here has a field
// that can hold it, every payload carries `maskedCode`, and only a request may carry a full code.
//
// NOTHING IS COUNTED. No schema here has a flight count, mileage, status credit, distance or
// per-airline total, and the strict objects refuse any such key: miles and status credits follow
// each airline program's own rules and are not calculated (SPEC.md D11).
//
// The flights payload is a separate payload with its own loader. The hold route reuses the 42e1
// request and answer schemas (`LoyaltyBookingResolveRequestSchema`, `LoyaltyBookingResolveSchema`,
// `LoyaltyBookingResolveResponseSchema`) unchanged; `LoyaltyOverviewSchema`,
// `LoyaltyInboxReadPanelSchema` and every 42e1 schema are deliberately unchanged.

/**
 * What the flight read says a message is. Equals `loyalty_inbox_flight_reads_kind_check`. `none`
 * covers reminders, boarding passes, receipts, statements and marketing.
 */
export const LOYALTY_FLIGHT_KINDS = ['flight_booked', 'flight_cancelled', 'none'] as const;
/**
 * The most legs one mail may list. More is void as a whole, never truncated. Equals the bound on
 * `loyalty_inbox_flight_reads.booking.legs`.
 */
export const LOYALTY_SEGMENTS_MAX_PER_MAIL = 12;
/** How many days back the `recent` list reaches from CURRENT_DATE, inclusive. */
export const LOYALTY_SEGMENT_RECENT_DAYS = 30;
/**
 * How many days before or after a mail's received date each of its legs must fall, both ends
 * inclusive; otherwise the model mis-dated the mail and nothing is stored. Typed legs are exempt.
 */
export const LOYALTY_SEGMENT_PLAUSIBLE_DAYS = 366;

export const LoyaltyFlightKindSchema = z.enum(LOYALTY_FLIGHT_KINDS);

// The leg shapes, stated once for this module. Each stored form equals the matching CHECK on
// `loyalty_segments`. The clean pass in apps/web/lib/domain/loyaltyFlight.ts states them a second
// time (contracts may not import lib, and the domain may not trust a zod parse for the model's
// output); T42e1b-U11 ties the two copies together.
const isAirportCode = (s: string) => /^[A-Z]{3}$/.test(s);
const isCarrierCode = (s: string) => /^[A-Z0-9]{2}$/.test(s);
const isFlightNumber = (s: string) => /^[0-9]{1,4}[A-Z]?$/.test(s);

/**
 * Input forms: accepted in either case. Airports and the carrier are trimmed then upper-cased; a
 * flight number has every whitespace character removed then is upper-cased (`412 a` is `412A`).
 * Leading zeros are kept. The parsed value is the stored form. Messages never echo input.
 */
const airportInput = z
  .string()
  .trim()
  .toUpperCase()
  .refine(isAirportCode, 'an airport is three letters');
const carrierInput = z
  .string()
  .trim()
  .toUpperCase()
  .refine(isCarrierCode, 'a carrier is two letters or digits');
const flightNumberInput = z
  .string()
  .overwrite((s) => s.replace(/\s/g, '').toUpperCase())
  .refine(isFlightNumber, 'a flight number is one to four digits and an optional letter');

/** Stored forms, as every payload carries them: exactly the database's shapes, no normalising. */
const airportStored = z.string().refine(isAirportCode, 'expected a stored airport code');
const carrierStored = z.string().refine(isCarrierCode, 'expected a stored carrier code');
const flightNumberStored = z.string().refine(isFlightNumber, 'expected a stored flight number');

const airportsDiffer = (l: { origin: string; destination: string }) => l.origin !== l.destination;
const AIRPORTS_DIFFER = { message: 'the origin and the destination are different airports', path: ['destination'] };

/**
 * One leg as the clean pass keeps it (SPEC.md D6): a real calendar date, two different three-letter
 * airports, a two-character carrier and a flight number. Accepts the input forms above and parses to
 * the stored form, so it and `cleanFlight` agree on validity and on the normalised value.
 */
export const LoyaltyFlightLegSchema = z
  .strictObject({
    flightDate: calendarDate,
    origin: airportInput,
    destination: airportInput,
    carrier: carrierInput,
    flightNumber: flightNumberInput,
  })
  .refine(airportsDiffer, AIRPORTS_DIFFER);

/** A leg in a payload: stored forms only. */
const StoredFlightLegSchema = z
  .strictObject({
    flightDate: calendarDate,
    origin: airportStored,
    destination: airportStored,
    carrier: carrierStored,
    flightNumber: flightNumberStored,
  })
  .refine(airportsDiffer, AIRPORTS_DIFFER);

/**
 * One segment (leg) as every payload shows it. `maskedCode` is the ONLY code field and it is masked.
 * `award` null = not stated, never false. The mail evidence behind a segment is deliberately not
 * emitted.
 */
export const LoyaltySegmentSchema = z
  .strictObject({
    id: LoyaltyIdSchema,
    membershipId: LoyaltyIdSchema,
    programId: LoyaltyIdSchema,
    maskedCode: LoyaltyMaskedMemberNumberSchema,
    flightDate: calendarDate,
    origin: airportStored,
    destination: airportStored,
    carrier: carrierStored,
    flightNumber: flightNumberStored,
    state: LoyaltyStayStateSchema,
    source: LoyaltyStaySourceSchema,
    award: z.boolean().nullable(),
  })
  .refine(airportsDiffer, AIRPORTS_DIFFER);

/**
 * `POST /api/v1/loyalty/segments` — add a segment by hand (201) or, when the membership already
 * holds the same leg identity, rewrite it (200). The membership must be of an airline-kind program
 * and a code already recorded under another membership of the program is refused, both 400
 * `INVALID_INPUT`; the handler normalises the code before writing.
 *
 * There is deliberately no `source` or `id` key, and the strict object refuses each: a client never
 * chooses provenance, and there is no edit by id (a wrong date or number is corrected by adding the
 * right leg and cancelling the wrong one). `award` is a required key whose null means "not stated",
 * never false. `state: 'cancelled'` is the only way to cancel by hand, and `state: 'booked'` the only
 * way to re-book a cancelled leg; nothing deletes. Error messages never echo input.
 */
export const LoyaltySegmentCreateRequestSchema = z
  .strictObject({
    membershipId: LoyaltyIdSchema,
    confirmationCode: z
      .string()
      .refine((s) => isStayCode(normalisedStayCode(s)), 'a confirmation code is 4 to 20 letters or digits'),
    flightDate: calendarDate,
    origin: airportInput,
    destination: airportInput,
    carrier: carrierInput,
    flightNumber: flightNumberInput,
    state: LoyaltyStayStateSchema,
    award: z.boolean().nullable(),
  })
  .refine(airportsDiffer, AIRPORTS_DIFFER);

/**
 * One held flight booking (a `pending` flight-read row), for one tap.
 *
 *   maskedSuffix           — the printed suffix, masked; null exactly for `no_suffix` (and possibly
 *                            `program_mismatch`).
 *   state                  — `booked` for a confirmation or change, `cancelled` for a cancellation.
 *   maskedCode             — the code, masked. The full code never leaves the server.
 *   legs                   — the cleaned legs, at most `LOYALTY_SEGMENTS_MAX_PER_MAIL`; at least one
 *                            when booked. A cancellation with none cancels the whole code.
 *   candidateMembershipIds — memberships of the item's program whose stored number ends with the
 *                            suffix, ascending, no repeat; empty with no suffix. Ids only.
 *   codeCancelled          — (P8-42e1c) true exactly when the item's `state` is `booked` and at least
 *                            one leg listed on the item has a `loyalty_segments` row of the item's
 *                            program and code, with the same flight date, carrier and flight number,
 *                            in state `cancelled`. A cancelled row of the code that the item does not
 *                            list does not count, and a `cancelled` item is always false. It warns
 *                            that placing this item will not bring that leg back. NEVER STORED:
 *                            computed in SQL at read time in the same snapshot as the queue. The
 *                            loader ALWAYS sets it to a real boolean; the key is optional only because
 *                            a new required key is breaking under BUILD.md §9.2, and a consumer reads
 *                            anything other than `true` as not cancelled.
 */
export const LoyaltyFlightQueueItemSchema = z
  .strictObject({
    id: LoyaltyIdSchema,
    programId: LoyaltyIdSchema,
    receivedOn: calendarDate,
    reason: LoyaltyBookingHoldReasonSchema,
    maskedSuffix: LoyaltyReadMaskedSuffixSchema.nullable(),
    state: LoyaltyStayStateSchema,
    maskedCode: LoyaltyMaskedMemberNumberSchema,
    legs: z.array(StoredFlightLegSchema).max(LOYALTY_SEGMENTS_MAX_PER_MAIL),
    candidateMembershipIds: z.array(LoyaltyIdSchema),
    codeCancelled: z.boolean().optional(),
  })
  .refine((i) => i.state !== 'booked' || i.legs.length >= 1, {
    message: 'a held booking has at least one leg',
    path: ['legs'],
  })
  .refine((i) => i.reason !== 'no_suffix' || i.maskedSuffix === null, {
    message: 'no_suffix carries no suffix',
    path: ['maskedSuffix'],
  })
  .refine((i) => !SUFFIX_DECIDED_HOLDS.includes(i.reason) || i.maskedSuffix !== null, {
    message: 'this reason was decided on a suffix',
    path: ['maskedSuffix'],
  })
  .refine((i) => i.maskedSuffix !== null || i.candidateMembershipIds.length === 0, {
    message: 'with no suffix there are no candidates',
    path: ['candidateMembershipIds'],
  })
  .refine((i) => i.candidateMembershipIds.every((id, k, a) => k === 0 || a[k - 1] < id), {
    message: 'candidates are ascending with no repeat',
    path: ['candidateMembershipIds'],
  });

/**
 * THE FLIGHTS PAYLOAD for the `Flights` section on /travel. Every value is produced in one snapshot,
 * with every date rule from Postgres's CURRENT_DATE.
 *
 *   airlineMembershipIds — every membership of an airline-kind program, ids strictly ascending.
 *   upcoming             — booked segments dated CURRENT_DATE or later, by flight date then id.
 *   recent               — booked segments dated before CURRENT_DATE and no more than
 *                          `LOYALTY_SEGMENT_RECENT_DAYS` days before it, by flight date descending
 *                          then id ascending.
 *   queue                — held flight bookings, at most `LOYALTY_READ_QUEUE_LIMIT`, newest received
 *                          first then id descending.
 *
 * Every order is checked here, so an unordered list is refused. `upcoming` and `recent` hold only
 * `booked` segments: a cancelled segment is in no list. Strict at every depth, so no key can hold a
 * full code, a count, a total, a mileage figure or a year.
 */
export const LoyaltyFlightsSchema = z
  .strictObject({
    airlineMembershipIds: z.array(LoyaltyIdSchema),
    upcoming: z.array(LoyaltySegmentSchema),
    recent: z.array(LoyaltySegmentSchema),
    queue: z.array(LoyaltyFlightQueueItemSchema).max(LOYALTY_READ_QUEUE_LIMIT),
  })
  .refine((f) => f.airlineMembershipIds.every((id, k, a) => k === 0 || a[k - 1] < id), {
    message: 'airline memberships are strictly ascending with no repeat',
    path: ['airlineMembershipIds'],
  })
  .refine((f) => f.upcoming.every((s) => s.state === 'booked'), {
    message: 'a cancelled segment is never upcoming',
    path: ['upcoming'],
  })
  .refine((f) => f.recent.every((s) => s.state === 'booked'), {
    message: 'a cancelled segment is never recent',
    path: ['recent'],
  })
  .refine(
    (f) =>
      f.upcoming.every((s, k, a) => {
        if (k === 0) return true;
        const prev = a[k - 1];
        return prev.flightDate < s.flightDate || (prev.flightDate === s.flightDate && prev.id < s.id);
      }),
    { message: 'upcoming flights are by flight date, then id', path: ['upcoming'] }
  )
  .refine(
    (f) =>
      f.recent.every((s, k, a) => {
        if (k === 0) return true;
        const prev = a[k - 1];
        return prev.flightDate > s.flightDate || (prev.flightDate === s.flightDate && prev.id < s.id);
      }),
    { message: 'recent flights are by flight date descending, then id', path: ['recent'] }
  )
  .refine(
    (f) =>
      f.queue.every((it, k, a) => {
        if (k === 0) return true;
        const prev = a[k - 1];
        return prev.receivedOn > it.receivedOn || (prev.receivedOn === it.receivedOn && prev.id > it.id);
      }),
    { message: 'held flight bookings are newest received first, then id descending', path: ['queue'] }
  );

/** `POST …/segments` (201 created, 200 rewritten). */
export const LoyaltySegmentResponseSchema = apiResponseSchema(LoyaltySegmentSchema);

export type LoyaltyFlightKind = z.infer<typeof LoyaltyFlightKindSchema>;
export type LoyaltyFlightLeg = z.infer<typeof LoyaltyFlightLegSchema>;
export type LoyaltySegment = z.infer<typeof LoyaltySegmentSchema>;
export type LoyaltySegmentCreateRequest = z.infer<typeof LoyaltySegmentCreateRequestSchema>;
export type LoyaltyFlightQueueItem = z.infer<typeof LoyaltyFlightQueueItemSchema>;
export type LoyaltyFlights = z.infer<typeof LoyaltyFlightsSchema>;

// ─── Redemptions and elite progress (P8-42e2) ───────────────────────────────────────────────────
//
// A REDEMPTION is an award booking: a stay whose award flag is exactly true, or a flight booking
// (one airline program and normalised code, however many legs) with at least one leg whose flag is
// exactly true, in any state. A null flag ("not stated") and false ("cash") are never an award. The
// database keeps one row per award booking for every write path, raw SQL included (table and
// triggers in the loyalty_redemptions migration), and its id is stable across flag
// flips, cancellation and re-booking, and added legs.
//
// LISTED is a read-time rule, never stored: an award booking that is booked (a stay in state
// `booked`; a flight booking with at least one leg `booked`). Only listed redemptions appear in a
// payload or can be edited; one that stops being listed keeps its price and its instrument link.
//
// THE CASH PRICE is the displaced cost of paying in cash: US dollars, strictly positive, decimal
// text end to end in exactly one spelling (`isLoyaltyCashPrice`), never a JSON number, never
// rounded, never compared with or copied from a ledger amount. Null is "unknown" and is rendered as
// a dash, never as zero. It never appears in a log line, an error body or any payload but these.
//
// THE CONFIRMATION CODE IS AN IDENTIFIER, exactly as for stays and segments: no schema here has a
// field that can hold it in full (every entry carries `maskedCode`), and none has a field for a
// member number.
//
// ELITE PROGRESS is a typed target of nights against 42e1's counted nights this year. Nothing here
// computes a percentage, a remaining count or a tier.
//
// `LoyaltyOverviewSchema`, `LoyaltyBookingsSchema`, `LoyaltyFlightsSchema`, `LoyaltyStaySchema`,
// `LoyaltySegmentSchema`, `LoyaltyMembershipSchema` and `LoyaltyErrorCodeSchema` are deliberately
// unchanged: the two new payloads have their own loaders.

/**
 * The most redemptions one payload carries: the newest this many listed ones. When more are listed,
 * the payload says so with `hasMore` and the page shows one fixed sentence. There is no paging.
 */
export const LOYALTY_REDEMPTIONS_MAX = 100;
/** What a redemption redeems: a hotel stay, or a flight booking (all legs of one code). Never stored: it follows from which reference the row holds. */
export const LOYALTY_REDEMPTION_KINDS = ['stay', 'flight'] as const;
/**
 * Where a stored cash price came from. Equals `loyalty_redemptions_cash_price_source_check`. Never in
 * a request body: the PATCH route writes `typed`, the paid mail read writes `email` (and only into an
 * empty price), the screenshot confirm route writes `screenshot`.
 */
export const LOYALTY_CASH_PRICE_SOURCES = ['typed', 'email', 'screenshot'] as const;
/** The largest elite target, in nights, inclusive. Equals `loyalty_elite_targets_target_nights_range`; the smallest is 1. */
export const LOYALTY_ELITE_TARGET_MAX_NIGHTS = 365;

export const LoyaltyRedemptionKindSchema = z.enum(LOYALTY_REDEMPTION_KINDS);
export const LoyaltyCashPriceSourceSchema = z.enum(LOYALTY_CASH_PRICE_SOURCES);

/**
 * THE ONE SPELLING OF A CASH PRICE (SPEC.md D4): an integer part of one to six digits with no
 * leading zero (a lone `0` only before the decimal point), a decimal point, exactly two decimals,
 * and strictly greater than zero. No sign, exponent, space, symbol or thousands separator. Decided
 * on the text alone, so nothing is ever converted. It equals what `cash_price::text` emits for a
 * stored value (the column's scale CHECK and bound), so a handler emits that text unchanged.
 * Cleaning a model's proposal into this spelling is `cleanPrintedPrice`'s job in the app, never this.
 */
export function isLoyaltyCashPrice(text: string): boolean {
  return /^(?:0|[1-9]\d{0,5})\.\d{2}$/.test(text) && text !== '0.00';
}

/** A cash price, as requests carry it and payloads emit it. A JSON number is refused. */
export const LoyaltyCashPriceSchema = z
  .string()
  .refine(isLoyaltyCashPrice, 'a cash price is a positive amount with exactly two decimals and at most six integer digits');

/** Ascending with no repeat: the order every id list here is emitted in. */
const strictlyAscending = (ids: number[]) => ids.every((id, k, a) => k === 0 || a[k - 1] < id);

/**
 * The fields every redemption entry carries, whatever it redeems.
 *
 *   id                    — the redemption's own stable id (the `[id]` of its routes).
 *   membershipId          — the booking's membership (the stay's, or the legs').
 *   programId             — the booking's program.
 *   maskedCode            — the booking's code, masked; the ONLY code field.
 *   cashPrice             — canonical text or null (unknown; rendered as a dash, never zero).
 *   cashPriceSource       — where the price came from; null exactly when the price is.
 *   instrumentId          — the instrument the person tapped as having paid for it, or null. Its
 *                           description comes from the overview's instruments; never set by a guess.
 *   eligibleInstrumentIds — the instruments that may be tapped for it now (SPEC.md D5: same
 *                           membership, unused, a fitting kind, not expired, issued, and not held by
 *                           another LISTED redemption), ascending. A convenience: the route checks
 *                           the same rules itself.
 */
const redemptionCommon = {
  id: LoyaltyIdSchema,
  membershipId: LoyaltyIdSchema,
  programId: LoyaltyIdSchema,
  maskedCode: LoyaltyMaskedMemberNumberSchema,
  cashPrice: LoyaltyCashPriceSchema.nullable(),
  cashPriceSource: LoyaltyCashPriceSourceSchema.nullable(),
  instrumentId: LoyaltyIdSchema.nullable(),
  eligibleInstrumentIds: z.array(LoyaltyIdSchema),
};

/**
 * One listed redemption, as every payload and route answer shows it. Discriminated on `kind`:
 *
 *   stay   — `property` (null = not stated, rendered `Property not stated`), `checkIn`, `checkOut`.
 *   flight — the EARLIEST BOOKED leg's `flightDate`, `origin` and `destination` (a cancelled leg
 *            never dates or describes the booking).
 *
 * Strict per branch, so no key can hold a full code, a member number, a guest name, a total or a
 * per-point figure. The refinements make a price without its source (or the reverse) and an
 * unordered eligible list unparseable.
 */
export const LoyaltyRedemptionSchema = z
  .discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('stay'),
      ...redemptionCommon,
      property: z.string().refine(isStayProperty, 'expected a stored property name').nullable(),
      checkIn: calendarDate,
      checkOut: calendarDate,
    }),
    z.strictObject({
      kind: z.literal('flight'),
      ...redemptionCommon,
      flightDate: calendarDate,
      origin: airportStored,
      destination: airportStored,
    }),
  ])
  .refine((r) => (r.cashPrice === null) === (r.cashPriceSource === null), {
    message: 'a cash price and its source are present together or absent together',
    path: ['cashPriceSource'],
  })
  .refine((r) => strictlyAscending(r.eligibleInstrumentIds), {
    message: 'eligible instruments are ascending with no repeat',
    path: ['eligibleInstrumentIds'],
  })
  .refine((r) => r.kind !== 'stay' || r.checkOut > r.checkIn, {
    message: 'the check-out is after the check-in',
    path: ['checkOut'],
  })
  .refine((r) => r.kind !== 'flight' || r.origin !== r.destination, AIRPORTS_DIFFER);

/** The date a redemption is ordered by: a stay's check-in, a flight booking's earliest booked leg. */
const redemptionDate = (r: z.infer<typeof LoyaltyRedemptionSchema>) => (r.kind === 'stay' ? r.checkIn : r.flightDate);

/**
 * THE REDEMPTIONS PAYLOAD for the `Redemptions` section on /travel, produced in one snapshot.
 *
 *   redemptions — the listed redemptions of every year, newest first: by booking date descending
 *                 (see `redemptionDate`), then id descending; at most `LOYALTY_REDEMPTIONS_MAX`, the
 *                 newest ones.
 *   hasMore     — true exactly when more than `LOYALTY_REDEMPTIONS_MAX` are listed and the oldest
 *                 were left out. So `hasMore` true always comes with a full list.
 *
 * Empty is a valid payload (the page then renders no section). No count, total or sum is carried.
 */
export const LoyaltyRedemptionsSchema = z
  .strictObject({
    redemptions: z.array(LoyaltyRedemptionSchema).max(LOYALTY_REDEMPTIONS_MAX),
    hasMore: z.boolean(),
  })
  .refine((p) => !p.hasMore || p.redemptions.length === LOYALTY_REDEMPTIONS_MAX, {
    message: 'more are listed only when the payload is full',
    path: ['hasMore'],
  })
  .refine(
    (p) =>
      p.redemptions.every((r, k, a) => {
        if (k === 0) return true;
        const prev = a[k - 1];
        const d = redemptionDate(prev);
        const e = redemptionDate(r);
        return d > e || (d === e && prev.id > r.id);
      }),
    { message: 'redemptions are newest first by booking date, then id descending', path: ['redemptions'] }
  );

/**
 * `PATCH /api/v1/loyalty/redemptions/[id]` — set or clear the price, and link, replace or remove the
 * instrument, on a LISTED redemption (else 400 `INVALID_INPUT`; an unknown id is 404).
 *
 *   cashPrice    — a canonical price replaces whatever price is there, whatever its source, and is
 *                  stored with source `typed`; null clears the price and its source together.
 *   instrumentId — an eligible instrument (SPEC.md D5, checked by the route) is linked and its
 *                  `used_on` set to Postgres's CURRENT_DATE; a different one already held is
 *                  released (its `used_on` back to null). The instrument already held is a no-op.
 *                  Null removes the link and clears the held instrument's `used_on`, and no other's.
 *
 * At least one key. Both keys are applied in one transaction, or neither. There is deliberately no
 * `source`, `cashPriceSource`, `state`, `membershipId` or booking key, and the strict object refuses
 * each: a client never chooses provenance and never edits the booking through its redemption.
 * Error messages never echo the submitted price.
 */
export const LoyaltyRedemptionPatchRequestSchema = z
  .strictObject({
    cashPrice: LoyaltyCashPriceSchema.nullable().optional(),
    instrumentId: LoyaltyIdSchema.nullable().optional(),
  })
  .refine((b) => Object.keys(b).length > 0, 'nothing to change');

/**
 * `POST /api/v1/loyalty/redemptions/[id]/screenshot` — the cash-rate read answer. Writes nothing.
 *
 *   outcome   — `read` (the model answered and the price was cleaned), `disabled` (no
 *               `ANTHROPIC_API_KEY`; nothing sent) or `error` (`errorCode` says how). All HTTP 200.
 *   errorCode — set exactly on `error`. No library or model text accompanies it.
 *   cashPrice — on `read`, the cleaned canonical price, or null when nothing usable was shown (a
 *               reading, not an error). Always null on `disabled` and `error`.
 *
 * Strict: no key can carry the image, the currency text, a name or the model's answer.
 */
export const LoyaltyCashRateReadSchema = z
  .strictObject({
    outcome: LoyaltyScreenshotOutcomeSchema,
    errorCode: LoyaltyReadErrorCodeSchema.nullable(),
    cashPrice: LoyaltyCashPriceSchema.nullable(),
  })
  .refine((r) => (r.errorCode !== null) === (r.outcome === 'error'), {
    message: 'errorCode is set exactly when the outcome is error',
    path: ['errorCode'],
  })
  .refine((r) => r.outcome === 'read' || r.cashPrice === null, {
    message: 'a disabled or failed read carries no price',
    path: ['cashPrice'],
  });

/**
 * `POST /api/v1/loyalty/redemptions/[id]/screenshot/confirm` — stores the confirmed price on a
 * LISTED redemption with the source the HANDLER sets, `screenshot`, replacing whatever price was
 * there; answers `LoyaltyRedemptionResponseSchema`. The price is required and canonical (never
 * null: clearing is the PATCH route's). No `source` key, and the strict object refuses one. Never
 * reads an image. Error messages never echo the price.
 */
export const LoyaltyRedemptionScreenshotConfirmRequestSchema = z.strictObject({
  cashPrice: LoyaltyCashPriceSchema,
});

/** An elite target in whole nights, 1 through `LOYALTY_ELITE_TARGET_MAX_NIGHTS`. A JSON integer only: a fraction or a string is refused, never coerced. */
const eliteTargetNights = z.int().min(1).max(LOYALTY_ELITE_TARGET_MAX_NIGHTS);

/**
 * One hotel membership's progress this year. Present only when the membership has a target stated
 * in the calendar year of Postgres's CURRENT_DATE (an earlier year's target lapses and is absent).
 *
 *   targetNights   — the typed target.
 *   nightsThisYear — 42e1's counted figure for the membership, by the same rule as
 *                    `LoyaltyBookingNightsSchema` (booked stays checked out on or before CURRENT_DATE
 *                    in its year); null when nothing counts (rendered as a dash), never 0.
 *
 * Strict: no percentage, remaining count, tier or bar can be carried.
 */
export const LoyaltyEliteProgressSchema = z.strictObject({
  membershipId: LoyaltyIdSchema,
  targetNights: eliteTargetNights,
  nightsThisYear: z.int().min(1).nullable(),
});

/**
 * THE ELITE PAYLOAD for the `Elite progress` section on /travel: one entry per hotel membership with
 * a current-year target, membership ids strictly ascending. A membership with no current-year target
 * has no entry (the page offers only the control to set one).
 */
export const LoyaltyEliteSchema = z
  .strictObject({
    progress: z.array(LoyaltyEliteProgressSchema),
  })
  .refine((e) => strictlyAscending(e.progress.map((p) => p.membershipId)), {
    message: 'progress is strictly ascending by membership with no repeat',
    path: ['progress'],
  });

/**
 * `PUT /api/v1/loyalty/elite-targets/[id]` (the id is a membership id) — set or replace the target,
 * stored with the calendar year of Postgres's CURRENT_DATE; null clears it. `nights` is a required
 * key. The membership must be of a hotel-kind program (else 400 `INVALID_INPUT`, the route's rule).
 */
export const LoyaltyEliteTargetRequestSchema = z.strictObject({
  nights: eliteTargetNights.nullable(),
});

/** The PUT answer: the membership and the target as stored, or null after a clear. */
export const LoyaltyEliteTargetSchema = z.strictObject({
  membershipId: LoyaltyIdSchema,
  nights: eliteTargetNights.nullable(),
});

/** `PATCH …/redemptions/[id]` and `POST …/redemptions/[id]/screenshot/confirm`. */
export const LoyaltyRedemptionResponseSchema = apiResponseSchema(LoyaltyRedemptionSchema);
/** `POST …/redemptions/[id]/screenshot`. */
export const LoyaltyCashRateReadResponseSchema = apiResponseSchema(LoyaltyCashRateReadSchema);
/** `PUT …/elite-targets/[id]`. */
export const LoyaltyEliteTargetResponseSchema = apiResponseSchema(LoyaltyEliteTargetSchema);

export type LoyaltyRedemptionKind = z.infer<typeof LoyaltyRedemptionKindSchema>;
export type LoyaltyCashPriceSource = z.infer<typeof LoyaltyCashPriceSourceSchema>;
export type LoyaltyRedemption = z.infer<typeof LoyaltyRedemptionSchema>;
export type LoyaltyRedemptions = z.infer<typeof LoyaltyRedemptionsSchema>;
export type LoyaltyRedemptionPatchRequest = z.infer<typeof LoyaltyRedemptionPatchRequestSchema>;
export type LoyaltyCashRateRead = z.infer<typeof LoyaltyCashRateReadSchema>;
export type LoyaltyRedemptionScreenshotConfirmRequest = z.infer<typeof LoyaltyRedemptionScreenshotConfirmRequestSchema>;
export type LoyaltyEliteProgress = z.infer<typeof LoyaltyEliteProgressSchema>;
export type LoyaltyElite = z.infer<typeof LoyaltyEliteSchema>;
export type LoyaltyEliteTargetRequest = z.infer<typeof LoyaltyEliteTargetRequestSchema>;
export type LoyaltyEliteTarget = z.infer<typeof LoyaltyEliteTargetSchema>;

// ─── Stay charges (P8-42e2c) ────────────────────────────────────────────────────────────────────
//
// A booked hotel stay is LINKED to the one ledger charge that paid for it: by the daily pass when
// the match is confident (`auto`), or by a person's tap on an offered charge (`confirmed`). Tables
// in the loyalty_stay_charges migration; a link and a rejection hold ids and a source only.
//
// WHAT AN ENTRY CARRIES OF THE LEDGER: a row id, its posted date, its amount and its account's name,
// which the gift mask keeps for every viewer anyway, and nothing else. No schema here has a key that
// can hold ledger text (a merchant, a description, a note, a category or any Plaid field), a full
// confirmation code or a member number, and the strict objects refuse any such key at every depth.
// The ledger is read as viewer null, and a row a gift holds before its reveal is a candidate for
// nobody and is never shown, so every viewer receives identical payloads (SPEC.md D2, D9).
//
// THE AMOUNT is the ledger column's decimal text, strictly positive (a charge is money out; a refund
// or credit is negative and is never a candidate), never negated, never a JSON number, never
// rounded, summed or compared with any other amount. It is shown after a dollar sign as it is.
//
// OFFERED, CANDIDATE and CONFIDENT are read-time rules, never stored (SPEC.md D3). The window is
// `LOYALTY_CHARGE_WINDOW_AFTER_DAYS`; the text signal is the app's `chargeTextSignal`.
//
// `LoyaltyOverviewSchema`, `LoyaltyBookingsSchema`, `LoyaltyFlightsSchema`, `LoyaltyStaySchema`,
// `LoyaltySegmentSchema`, `LoyaltyRedemptionsSchema`, `LoyaltyMembershipSchema` and
// `LoyaltyErrorCodeSchema` are deliberately unchanged: the new payload has its own loader, and the
// route's refusals reuse `INVALID_INPUT` and `NOT_FOUND`.

/**
 * The most stays one `Stay charges` payload carries: the newest this many that hold a shown link or
 * an offer. When more qualify, the payload says so with `hasMore` and the page shows one fixed
 * sentence. There is no paging.
 */
export const LOYALTY_CHARGES_MAX = 50;
/**
 * The most charges offered for one stay: the newest by posted date, then ledger row id descending.
 * A candidate beyond these is not offered, and the route refuses to confirm or reject it.
 */
export const LOYALTY_CHARGE_OFFERS_MAX = 3;
/**
 * The window, in days after the check-out, inclusive: a charge is a candidate when its posted date
 * is on or after the stay's check-in and on or before its check-out plus this many days. A charge
 * before the check-in (a prepaid rate) is never a candidate. Calendar dates from Postgres only.
 */
export const LOYALTY_CHARGE_WINDOW_AFTER_DAYS = 7;
/**
 * Who made a link. Equals `loyalty_stay_charges_source_check`. Never in a request body: the daily
 * pass writes `auto`, the confirm action writes `confirmed`.
 */
export const LOYALTY_CHARGE_SOURCES = ['auto', 'confirmed'] as const;
/**
 * What an entry is. NEVER STORED. `matched` — the stay holds a shown link; `offered` — the stay is
 * booked, holds no shown link, and has at least one offered charge.
 */
export const LOYALTY_CHARGE_MATCH_STATES = ['matched', 'offered'] as const;

export const LoyaltyChargeSourceSchema = z.enum(LOYALTY_CHARGE_SOURCES);
export const LoyaltyChargeMatchStateSchema = z.enum(LOYALTY_CHARGE_MATCH_STATES);

/**
 * THE ONE SPELLING OF A CHARGE AMOUNT: what the ledger column (NUMERIC with scale 2 and ten integer
 * digits) emits as text for a strictly positive value. An integer part of one to ten digits with no
 * leading zero (a lone `0` only before the decimal point), a decimal point, exactly two decimals,
 * and not zero. No sign, exponent, space, symbol or thousands separator. Decided on the text alone,
 * so nothing is converted; the loader selects the amount as text and emits it unchanged.
 */
export function isLoyaltyChargeAmount(text: string): boolean {
  return /^(?:0|[1-9]\d{0,9})\.\d{2}$/.test(text) && text !== '0.00';
}

/** A charge amount as every payload emits it. A JSON number is refused. */
export const LoyaltyChargeAmountSchema = z
  .string()
  .refine(isLoyaltyChargeAmount, 'a charge amount is positive decimal text with exactly two decimals');

/**
 * One ledger charge as an entry shows it, and nothing more.
 *
 *   transactionId — the ledger row's id: the key the confirm and reject actions name.
 *   postedOn      — its posted date (never the authorised date).
 *   amount        — its amount, canonical and strictly positive (see `isLoyaltyChargeAmount`).
 *   accountName   — its account's name, as stored. Never an account number or mask.
 */
export const LoyaltyChargeRefSchema = z.strictObject({
  transactionId: LoyaltyIdSchema,
  postedOn: calendarDate,
  amount: LoyaltyChargeAmountSchema,
  accountName: z.string().min(1),
});

/**
 * One offered charge: the reference plus `onLinkedCard`, true exactly when the charge's account is
 * the card linked to the stay's membership (`card_account_id`, P8-42b), else false.
 */
export const LoyaltyChargeOfferSchema = z.strictObject({
  ...LoyaltyChargeRefSchema.shape,
  onLinkedCard: z.boolean(),
});

/**
 * One stay in the `Stay charges` section.
 *
 *   stayId, membershipId, programId — the stay and where it sits.
 *   property     — null = not stated (rendered `Property not stated`).
 *   maskedCode   — the stay's code, masked; the ONLY code field.
 *   checkIn, checkOut — the stay's dates.
 *   state        — the stay's state. A matched entry may be `cancelled` (a confirmed link survives
 *                  cancellation, and an auto link is shown until the next pass dissolves it); an
 *                  offered entry is always `booked`.
 *   match        — `matched` or `offered`.
 *   charge       — the linked charge; present exactly when `matched`.
 *   source       — who made the link; present exactly when `matched`.
 *   offers       — empty when `matched`; one to `LOYALTY_CHARGE_OFFERS_MAX` when `offered`, newest
 *                  posted date first, then ledger row id descending, no row twice.
 *
 * A stay with neither a shown link nor an offer has no entry at all: never an empty one.
 */
export const LoyaltyStayChargeEntrySchema = z
  .strictObject({
    stayId: LoyaltyIdSchema,
    membershipId: LoyaltyIdSchema,
    programId: LoyaltyIdSchema,
    property: z.string().refine(isStayProperty, 'expected a stored property name').nullable(),
    maskedCode: LoyaltyMaskedMemberNumberSchema,
    checkIn: calendarDate,
    checkOut: calendarDate,
    state: LoyaltyStayStateSchema,
    match: LoyaltyChargeMatchStateSchema,
    charge: LoyaltyChargeRefSchema.nullable(),
    source: LoyaltyChargeSourceSchema.nullable(),
    offers: z.array(LoyaltyChargeOfferSchema).max(LOYALTY_CHARGE_OFFERS_MAX),
  })
  .refine(stayDatesOk, {
    message: 'the check-out is after the check-in, within the night limit',
    path: ['checkOut'],
  })
  .refine((e) => e.match !== 'matched' || (e.charge !== null && e.source !== null && e.offers.length === 0), {
    message: 'a matched entry has its charge and source and no offers',
    path: ['match'],
  })
  .refine((e) => e.match !== 'offered' || (e.charge === null && e.source === null && e.offers.length >= 1), {
    message: 'an offered entry has no charge or source and at least one offer',
    path: ['match'],
  })
  .refine((e) => e.match !== 'offered' || e.state === 'booked', {
    message: 'a cancelled stay is never offered a charge',
    path: ['state'],
  })
  .refine((e) => new Set(e.offers.map((o) => o.transactionId)).size === e.offers.length, {
    message: 'a charge is offered at most once per stay',
    path: ['offers'],
  })
  .refine(
    (e) =>
      e.offers.every((o, k, a) => {
        if (k === 0) return true;
        const prev = a[k - 1];
        return prev.postedOn > o.postedOn || (prev.postedOn === o.postedOn && prev.transactionId > o.transactionId);
      }),
    { message: 'offers are newest posted first, then id descending', path: ['offers'] }
  );

/**
 * THE STAY CHARGES PAYLOAD for the `Stay charges` section on /travel, produced in one snapshot.
 *
 *   charges — the entries, newest check-in first, then stay id descending; at most
 *             `LOYALTY_CHARGES_MAX`, the newest ones.
 *   hasMore — true exactly when more than `LOYALTY_CHARGES_MAX` stays qualify and the oldest were left
 *             out. So `hasMore` true always comes with a full list.
 *
 * Empty is a valid payload (the page then renders no section). No count, total or sum is carried.
 */
export const LoyaltyStayChargesSchema = z
  .strictObject({
    charges: z.array(LoyaltyStayChargeEntrySchema).max(LOYALTY_CHARGES_MAX),
    hasMore: z.boolean(),
  })
  .refine((p) => !p.hasMore || p.charges.length === LOYALTY_CHARGES_MAX, {
    message: 'more qualify only when the payload is full',
    path: ['hasMore'],
  })
  .refine(
    (p) =>
      p.charges.every((e, k, a) => {
        if (k === 0) return true;
        const prev = a[k - 1];
        return prev.checkIn > e.checkIn || (prev.checkIn === e.checkIn && prev.stayId > e.stayId);
      }),
    { message: 'entries are newest check-in first, then stay id descending', path: ['charges'] }
  );

/**
 * `POST /api/v1/loyalty/stays/[id]/charge` (the id is a stay id) — one action on one stay.
 *
 *   confirm — link `transactionId`, which must be currently OFFERED for this stay (so every hard
 *             filter, the window, the text signal, the rejection list and the cap already hold),
 *             with source `confirmed`. Refused when the stay already holds a link or is cancelled.
 *   reject  — record (stay, `transactionId`) as rejected; it must be currently offered.
 *   unlink  — remove the stay's link (auto or confirmed, the stay in any state) and record the same
 *             pair as rejected. Refused when the stay holds no link.
 *
 * Discriminated on `action` and strict per branch, so a `transactionId` with `unlink`, a missing one
 * with `confirm` or `reject`, a string, zero, a negative or a fraction, and any other key are all
 * refused. Every refusal of an action is 400 `INVALID_INPUT` with one fixed message that echoes
 * nothing and does not say why, so a held row's existence is never disclosed.
 */
export const LoyaltyStayChargeRequestSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('confirm'), transactionId: LoyaltyIdSchema }),
  z.strictObject({ action: z.literal('reject'), transactionId: LoyaltyIdSchema }),
  z.strictObject({ action: z.literal('unlink') }),
]);

/**
 * The route's answer: the stay's entry after the change, or null when the stay then has neither a
 * shown link nor an offer (and so would have no entry in the payload).
 */
export const LoyaltyStayChargeSchema = z.strictObject({
  charge: LoyaltyStayChargeEntrySchema.nullable(),
});

/** `POST …/stays/[id]/charge`. */
export const LoyaltyStayChargeResponseSchema = apiResponseSchema(LoyaltyStayChargeSchema);

export type LoyaltyChargeSource = z.infer<typeof LoyaltyChargeSourceSchema>;
export type LoyaltyChargeMatchState = z.infer<typeof LoyaltyChargeMatchStateSchema>;
export type LoyaltyChargeRef = z.infer<typeof LoyaltyChargeRefSchema>;
export type LoyaltyChargeOffer = z.infer<typeof LoyaltyChargeOfferSchema>;
export type LoyaltyStayChargeEntry = z.infer<typeof LoyaltyStayChargeEntrySchema>;
export type LoyaltyStayCharges = z.infer<typeof LoyaltyStayChargesSchema>;
export type LoyaltyStayChargeRequest = z.infer<typeof LoyaltyStayChargeRequestSchema>;
export type LoyaltyStayCharge = z.infer<typeof LoyaltyStayChargeSchema>;

// ─── Point transfers (P8-42f) ───────────────────────────────────────────────────────────────────
//
// A TRANSFER moves points or miles from one program to another. It has at most one `from` side (the
// departure) and at most one `to` side (the credit), and at least one. With one side it is `open`;
// with both it is `complete`. A side is read from mail by the fourth, separate model read, or typed
// by a person; a mail side supersedes a typed one in place. Tables in the loyalty_transfers
// migration.
//
// DIRECTION IS THE SIDE, NEVER A SIGN. Every amount is a positive whole number in digit text, one
// to `LOYALTY_TRANSFER_AMOUNT_DIGITS_MAX` digits with no leading zero, never a JSON number, never
// negated, summed, averaged, divided or converted. Nine digits times `LOYALTY_TRANSFER_RATIO_MAX`
// exceeds a 32-bit integer, so every comparison is done in bigint by the app and the database.
//
// OPEN, COMPLETE, OVERDUE and PARTNERS are read-time values, never stored. Overdue is decided by
// Postgres's CURRENT_DATE against `LOYALTY_TRANSFER_USUAL_DELAY_DAYS` (strictly greater than).
//
// NO KEY HERE CAN HOLD a member number, a printed reference, an evidence (dedupe) key, the
// counterpart text the mail named, a member's or a program's name, a ratio or a total, and the strict
// objects refuse any such key at every depth. A program's name comes from the overview payload.
//
// `LoyaltyOverviewSchema`, `LoyaltyBookingsSchema`, `LoyaltyFlightsSchema`,
// `LoyaltyRedemptionsSchema`, `LoyaltyMembershipSchema` and `LoyaltyErrorCodeSchema` are
// deliberately unchanged: the new payload has its own loader, and the routes' refusals reuse
// `INVALID_INPUT` and `NOT_FOUND`.

/**
 * What the transfer read's model reports a mail to be: a departure, a credit, or neither. Equals
 * `loyalty_inbox_transfer_reads_kind_check` and the `kind` enum of the app's `TRANSFER_SCHEMA`.
 */
export const LOYALTY_TRANSFER_KINDS = ['transfer_out', 'transfer_in', 'none'] as const;
/**
 * The most transfers one payload carries: open ones first, then complete ones, the newest of each.
 * When more are listed, `hasMore` says so and the page shows one fixed sentence. There is no paging.
 */
export const LOYALTY_TRANSFERS_MAX = 50;
/** The most compatible partners offered for one open transfer, all present in the same payload. */
export const LOYALTY_TRANSFER_PARTNERS_MAX = 5;
/**
 * The ratio bound, either way, by whole-number cross-multiplication only: an in amount times this is
 * at least the out amount, and the in amount is at most the out amount times this. No division.
 */
export const LOYALTY_TRANSFER_RATIO_MAX = 4;
/** A credit dated at most this many days after its departure can pair with it, inclusive. */
export const LOYALTY_TRANSFER_PAIR_WINDOW_DAYS = 30;
/** A credit dated at most this many days BEFORE its departure can still pair with it, inclusive. */
export const LOYALTY_TRANSFER_PAIR_EARLY_DAYS = 1;
/**
 * An open, non-dismissed transfer is past its usual delay when CURRENT_DATE minus its one side's date
 * is STRICTLY greater than this. Exactly this many days is not overdue. One delay for every pair.
 */
export const LOYALTY_TRANSFER_USUAL_DELAY_DAYS = 10;
/**
 * The oldest acceptable side date, in days: a mail's date before its received date minus this, or a
 * typed date before CURRENT_DATE minus this, is refused. The newest is one day after either.
 */
export const LOYALTY_TRANSFER_DATE_BACK_DAYS = 60;
/**
 * A mail side supersedes a typed side, and a typed create counts as a duplicate, when the dates are
 * within this many days of each other, either way, inclusive, on the same direction, program and
 * membership.
 */
export const LOYALTY_TRANSFER_TYPED_MATCH_DAYS = 3;
/** The most digits an amount may have. Equals the `{0,8}` in the amount CHECKs (one plus eight). */
export const LOYALTY_TRANSFER_AMOUNT_DIGITS_MAX = 9;

/** An amount as every payload emits it and every request carries it: positive whole digit text. */
const transferAmount = z
  .string()
  .regex(
    new RegExp(`^[1-9]\\d{0,${LOYALTY_TRANSFER_AMOUNT_DIGITS_MAX - 1}}$`),
    'an amount is a positive whole number in plain digits'
  );

/** Where a side came from. Equals the `*_source` CHECKs. Never in a request body. */
const transferSource = z.enum(['email', 'typed']);

/**
 * One side of a transfer, as a payload shows it.
 *
 *   programId    — the side's own program (the one points left, or arrived in).
 *   membershipId — the membership it sits on; null = UNPLACED (rendered `Not placed on a
 *                  membership`). A typed side is always placed.
 *   amount       — positive whole digit text, as stored.
 *   date         — the side's date.
 *   source       — `email` or `typed`.
 *
 * There is no counterpart key: the other program is the other side's, or unknown, and the text the
 * mail named is never stored.
 */
export const LoyaltyTransferSideSchema = z
  .strictObject({
    programId: LoyaltyIdSchema,
    membershipId: LoyaltyIdSchema.nullable(),
    amount: transferAmount,
    date: calendarDate,
    source: transferSource,
  })
  .refine((s) => s.source !== 'typed' || s.membershipId !== null, {
    message: 'a typed side is always placed on a membership',
    path: ['membershipId'],
  });

type TransferSide = z.infer<typeof LoyaltyTransferSideSchema>;

/** The sides present, out first. */
const presentSides = (t: { from: TransferSide | null; to: TransferSide | null }) =>
  [t.from, t.to].filter((s): s is TransferSide => s !== null);

/**
 * One transfer in the `Point transfers` section.
 *
 *   id        — the transfer's id (the `[id]` of its action route). After a merge it is the
 *               departure's id.
 *   state     — `open` with exactly one side, `complete` with both.
 *   overdue   — see `LOYALTY_TRANSFER_USUAL_DELAY_DAYS`; always false when complete.
 *   from, to  — the departure and the credit; null when not seen (never a zero or a placeholder).
 *   partners  — for an open transfer, the ids of at most `LOYALTY_TRANSFER_PARTNERS_MAX` other open
 *               transfers in the same payload, on the opposite side, that it could pair with; empty
 *               for a complete transfer and for an unplaced side (an unplaced side is compatible
 *               with nothing). Newest first, then id descending (the loader's duty; not checked here).
 *   canRemove — true exactly when every present side is typed.
 */
export const LoyaltyTransferSchema = z
  .strictObject({
    id: LoyaltyIdSchema,
    state: z.enum(['open', 'complete']),
    overdue: z.boolean(),
    from: LoyaltyTransferSideSchema.nullable(),
    to: LoyaltyTransferSideSchema.nullable(),
    partners: z.array(LoyaltyIdSchema).max(LOYALTY_TRANSFER_PARTNERS_MAX),
    canRemove: z.boolean(),
  })
  .refine((t) => t.state !== 'open' || presentSides(t).length === 1, {
    message: 'an open transfer has exactly one side',
    path: ['state'],
  })
  .refine((t) => t.state !== 'complete' || (presentSides(t).length === 2 && !t.overdue && t.partners.length === 0), {
    message: 'a complete transfer has both sides, is never overdue and offers no partners',
    path: ['state'],
  })
  .refine((t) => t.from === null || t.to === null || t.from.programId !== t.to.programId, {
    message: 'the two sides are on two different programs',
    path: ['to'],
  })
  .refine((t) => new Set(t.partners).size === t.partners.length && !t.partners.includes(t.id), {
    message: 'partners are unique and never the transfer itself',
    path: ['partners'],
  })
  .refine((t) => t.partners.length === 0 || presentSides(t).every((s) => s.membershipId !== null), {
    message: 'an unplaced side has no partners',
    path: ['partners'],
  })
  .refine((t) => t.canRemove === presentSides(t).every((s) => s.source === 'typed'), {
    message: 'canRemove is true exactly when every present side is typed',
    path: ['canRemove'],
  });

type TransferEntry = z.infer<typeof LoyaltyTransferSchema>;

/** The latest date among an entry's present sides: the date the list is ordered by. */
const latestSideDate = (t: TransferEntry) =>
  presentSides(t)
    .map((s) => s.date)
    .reduce((a, b) => (a > b ? a : b), '');

/**
 * THE TRANSFERS PAYLOAD for the `Point transfers` section on /travel, produced in one snapshot.
 *
 *   transfers — the listed (non-dismissed) transfers: every open one before every complete one; each
 *               group by its latest side date descending, then id descending; at most
 *               `LOYALTY_TRANSFERS_MAX`. Every partner id names another open entry of this list whose
 *               present side is the opposite one.
 *   hasMore   — true exactly when more than `LOYALTY_TRANSFERS_MAX` are listed. So `hasMore` true
 *               always comes with a full list.
 *
 * Empty is `{ transfers: [], hasMore: false }`. No count, total, sum or ratio is carried.
 */
export const LoyaltyTransfersSchema = z
  .strictObject({
    transfers: z.array(LoyaltyTransferSchema).max(LOYALTY_TRANSFERS_MAX),
    hasMore: z.boolean(),
  })
  .refine((p) => !p.hasMore || p.transfers.length === LOYALTY_TRANSFERS_MAX, {
    message: 'more are listed only when the payload is full',
    path: ['hasMore'],
  })
  .refine((p) => new Set(p.transfers.map((t) => t.id)).size === p.transfers.length, {
    message: 'a transfer appears at most once',
    path: ['transfers'],
  })
  .refine(
    (p) =>
      p.transfers.every((t, k, a) => {
        if (k === 0) return true;
        const prev = a[k - 1];
        if (prev.state !== t.state) return prev.state === 'open';
        const d = latestSideDate(prev);
        const e = latestSideDate(t);
        return d > e || (d === e && prev.id > t.id);
      }),
    { message: 'open before complete, each newest side date first, then id descending', path: ['transfers'] }
  )
  .refine(
    (p) =>
      p.transfers.every((t) =>
        t.partners.every((id) => {
          const other = p.transfers.find((o) => o.id === id);
          return (
            other !== undefined &&
            other.state === 'open' &&
            (t.from === null) === (other.from !== null)
          );
        })
      ),
    { message: 'a partner is another open entry of this list, on the opposite side', path: ['transfers'] }
  );

/**
 * `POST /api/v1/loyalty/transfers` — a typed transfer (201 with the entry after the create and the
 * pairing that follows it).
 *
 *   fromMembershipId — the membership the points left; its program is the departure's program.
 *   toMembershipId   — the membership they went to; its program is the departure's counterpart.
 *   amountOut        — positive whole digit text.
 *   initiatedOn      — the departure's date.
 *   amountIn, completedOn — the credit, both present or both absent. Absent: an open transfer.
 *
 * A credit-only typed transfer does not exist: the departure is required. The route refuses, with
 * 400 `INVALID_INPUT` and a fixed sentence that echoes nothing, dates outside the window, a credit
 * outside the pairing window or the ratio bound, two memberships on one program, of two household
 * members, or of a program kind other than card currency, airline or hotel, and a duplicate of a
 * side already shown. An unknown membership id is 404 `NOT_FOUND`. Strict: no `source`, reference
 * or name key can arrive.
 */
export const LoyaltyTransferCreateRequestSchema = z
  .strictObject({
    fromMembershipId: LoyaltyIdSchema,
    toMembershipId: LoyaltyIdSchema,
    amountOut: transferAmount,
    initiatedOn: calendarDate,
    amountIn: transferAmount.optional(),
    completedOn: calendarDate.optional(),
  })
  .refine((b) => (b.amountIn === undefined) === (b.completedOn === undefined), {
    message: 'the credit amount and its date are given together or not at all',
    path: ['completedOn'],
  })
  .refine((b) => b.fromMembershipId !== b.toMembershipId, {
    message: 'a transfer is between two memberships',
    path: ['toMembershipId'],
  });

/**
 * `POST /api/v1/loyalty/transfers/[id]` (the id is a transfer id) — one action on one transfer.
 *
 *   place   — put the named side, which must be unplaced, on `membershipId`, a membership of that
 *             side's own program (and of the other side's household member when that side is
 *             placed); the pairing then runs.
 *   pair    — merge with `partnerId`, which must be among this transfer's offered partners; the
 *             departure's id survives.
 *   dismiss — an open transfer leaves the list for good. No un-dismiss.
 *   remove  — delete a transfer whose present sides are all typed.
 *
 * Discriminated on `action` and strict per branch, so a missing or extra key, a side other than
 * `from` or `to`, and a string, zero, negative or fractional id are all refused. Every refusal of an
 * action is 400 `INVALID_INPUT` with one fixed sentence per class that echoes nothing.
 */
export const LoyaltyTransferActionRequestSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('place'), side: z.enum(['from', 'to']), membershipId: LoyaltyIdSchema }),
  z.strictObject({ action: z.literal('pair'), partnerId: LoyaltyIdSchema }),
  z.strictObject({ action: z.literal('dismiss') }),
  z.strictObject({ action: z.literal('remove') }),
]);

/**
 * Both routes' answer: the transfer's entry after the change, or null when it is no longer listed
 * (dismissed or removed). The create always answers an entry.
 */
export const LoyaltyTransferResultSchema = z.strictObject({
  transfer: LoyaltyTransferSchema.nullable(),
});

/** `POST …/transfers` (201) and `POST …/transfers/[id]`. */
export const LoyaltyTransferResponseSchema = apiResponseSchema(LoyaltyTransferResultSchema);

export type LoyaltyTransferKind = (typeof LOYALTY_TRANSFER_KINDS)[number];
export type LoyaltyTransferSide = z.infer<typeof LoyaltyTransferSideSchema>;
export type LoyaltyTransfer = z.infer<typeof LoyaltyTransferSchema>;
export type LoyaltyTransfers = z.infer<typeof LoyaltyTransfersSchema>;
export type LoyaltyTransferCreateRequest = z.infer<typeof LoyaltyTransferCreateRequestSchema>;
export type LoyaltyTransferActionRequest = z.infer<typeof LoyaltyTransferActionRequestSchema>;
export type LoyaltyTransferResult = z.infer<typeof LoyaltyTransferResultSchema>;

// ─── Expiry alerts (P8-42g) ─────────────────────────────────────────────────────────────────────
//
// A FINDING says that something on a membership is about to be lost: a certificate or credit that
// expires soon (`instrument_expiry`), a balance that lapses soon for want of activity under a TYPED
// per-program rule (`inactivity`), or a card's annual certificate that has not arrived although the
// 42b fee watch says it is `overdue` (`certificate_missing`). Findings are NEVER STORED: one loader
// derives them on every read against Postgres's CURRENT_DATE, and the `/travel` section, the
// dashboard card and the daily push step all read that one loader. Tables in the loyalty_alerts
// migration hold only the typed rules and the push dedupe ledger.
//
// NO KEY HERE CAN HOLD a member number (full or masked), a balance, an amount, a fee date or fee
// amount, a reference, an evidence key, or a member's or a program's name, and the strict objects
// refuse any such key at every depth. Names come from the overview payload the page already has.
// The one free text is an instrument's own typed description, carried exactly for an instrument
// finding so the section can show it beside the phrase; it never enters a phrase, a push or a log.
//
// DAY COUNTS are whole numbers computed by Postgres (due date minus CURRENT_DATE), never by a JS
// clock, and never negative: a due date before today is not a finding at all. Zero means the last
// day. A missing certificate is past due rather than counting down, so its count is null, which
// is rendered as its phrase and never as zero.
//
// `LoyaltyOverviewSchema`, `LoyaltyProgramSchema`, `LoyaltyMembershipSchema`, the bookings,
// flights, redemptions, transfers and inbox-read payloads, and `LoyaltyErrorCodeSchema` are
// deliberately unchanged: the new payload has its own loader, and the route's refusals reuse
// `INVALID_INPUT` and `NOT_FOUND`.

/**
 * What a finding is about. NEVER STORED as a finding; the same three words are the `kind` CHECK of
 * the notices table, where they say which table a notice's subject id names.
 */
export const LOYALTY_FINDING_KINDS = ['instrument_expiry', 'inactivity', 'certificate_missing'] as const;
/**
 * The window, in days, inclusive at both ends: a dated finding is one whose due date is from
 * CURRENT_DATE to CURRENT_DATE plus this many days.
 */
export const LOYALTY_FINDING_WINDOW_DAYS = 60;
/**
 * The push lead thresholds of the two dated kinds, in days before the due date. A threshold is
 * crossed once the day count is at or below it, so a skipped scheduler day still announces. A
 * missing certificate has one threshold of its own, crossed as soon as the finding exists, and is
 * not listed here. The notices table's CHECK equals this list.
 */
export const LOYALTY_FINDING_LEAD_DAYS = [30, 7] as const;
/** The most findings one payload carries: the soonest. When more exist, `hasMore` says so. No paging. */
export const LOYALTY_FINDINGS_MAX = 50;
/** The largest typed inactivity rule, in months, inclusive; the smallest is 1. Equals `loyalty_inactivity_rules_months_range`. */
export const LOYALTY_INACTIVITY_MONTHS_MAX = 120;

/** A typed rule's months: a JSON integer from 1 to the maximum. A fraction or a string is refused, never coerced. */
const inactivityMonths = z.int().min(1).max(LOYALTY_INACTIVITY_MONTHS_MAX);

/**
 * One finding.
 *
 *   kind           — one of `LOYALTY_FINDING_KINDS`.
 *   programId      — the membership's program.
 *   membershipId   — the membership the finding is about (for an instrument, the one it belongs to).
 *   instrumentId   — the instrument; non-null exactly for `instrument_expiry`.
 *   daysLeft       — due date minus CURRENT_DATE, 0 to `LOYALTY_FINDING_WINDOW_DAYS`; null exactly
 *                    for `certificate_missing` (past due, not a countdown).
 *   dueOn          — the instrument's expiry date, the membership's lapse date, or the fee watch's
 *                    expected-by date. A calendar date from Postgres.
 *   lastActivityOn — the activity date the lapse date was computed from; non-null exactly for
 *                    `inactivity`.
 *   description    — the instrument's typed description; non-null exactly for `instrument_expiry`.
 */
export const LoyaltyFindingSchema = z
  .strictObject({
    kind: z.enum(LOYALTY_FINDING_KINDS),
    programId: LoyaltyIdSchema,
    membershipId: LoyaltyIdSchema,
    instrumentId: LoyaltyIdSchema.nullable(),
    daysLeft: z.int().min(0).max(LOYALTY_FINDING_WINDOW_DAYS).nullable(),
    dueOn: calendarDate,
    lastActivityOn: calendarDate.nullable(),
    description: z.string().min(1).nullable(),
  })
  .refine((f) => (f.instrumentId !== null) === (f.kind === 'instrument_expiry'), {
    message: 'an instrument id is present exactly for an instrument expiry',
    path: ['instrumentId'],
  })
  .refine((f) => (f.description !== null) === (f.kind === 'instrument_expiry'), {
    message: 'a description is present exactly for an instrument expiry',
    path: ['description'],
  })
  .refine((f) => (f.lastActivityOn !== null) === (f.kind === 'inactivity'), {
    message: 'a last-activity date is present exactly for an inactivity finding',
    path: ['lastActivityOn'],
  })
  .refine((f) => (f.daysLeft === null) === (f.kind === 'certificate_missing'), {
    message: 'the day count is null exactly for a missing certificate',
    path: ['daysLeft'],
  });

/** One typed rule: the program and its months. A program with no rule has no entry anywhere. */
export const LoyaltyInactivityRuleSchema = z.strictObject({
  programId: LoyaltyIdSchema,
  months: inactivityMonths,
});

/**
 * THE EXPIRY PAYLOAD, from the one loader, for the `Expiry watch` section, the dashboard card and
 * the daily step alike.
 *
 *   findings — the soonest findings, at most `LOYALTY_FINDINGS_MAX`, in the loader's order (SPEC.md
 *              D1; not checked here).
 *   hasMore  — true exactly when more findings exist than the payload carries. So `hasMore` true
 *              always comes with a full list.
 *   rules    — one entry per program with a typed rule; a program appears at most once.
 *
 * Empty is `{ findings: [], hasMore: false, rules: [] }`. No count, total or balance is carried.
 */
export const LoyaltyExpirySchema = z
  .strictObject({
    findings: z.array(LoyaltyFindingSchema).max(LOYALTY_FINDINGS_MAX),
    hasMore: z.boolean(),
    rules: z.array(LoyaltyInactivityRuleSchema),
  })
  .refine((p) => !p.hasMore || p.findings.length === LOYALTY_FINDINGS_MAX, {
    message: 'more exist only when the payload is full',
    path: ['hasMore'],
  })
  .refine((p) => new Set(p.rules.map((r) => r.programId)).size === p.rules.length, {
    message: 'a program has at most one rule',
    path: ['rules'],
  });

/**
 * `POST /api/v1/loyalty/programs/[id]/inactivity` (the id is a program id) — set or replace the
 * program's rule, or clear it with `null`. `months` is a required key. Clearing an absent rule is
 * not an error. Strict: no other key arrives. Every refusal is 400 `INVALID_INPUT` with a fixed
 * sentence per class that echoes no id, months or name; an unknown program is 404 `NOT_FOUND`.
 */
export const LoyaltyInactivityRuleRequestSchema = z.strictObject({
  months: inactivityMonths.nullable(),
});

/** The route's answer: the program's rule as stored, with `months` null after a clear. */
export const LoyaltyInactivityRuleResultSchema = z.strictObject({
  rule: z.strictObject({
    programId: LoyaltyIdSchema,
    months: inactivityMonths.nullable(),
  }),
});

/** `POST …/programs/[id]/inactivity`. */
export const LoyaltyInactivityRuleResponseSchema = apiResponseSchema(LoyaltyInactivityRuleResultSchema);

export type LoyaltyFindingKind = (typeof LOYALTY_FINDING_KINDS)[number];
export type LoyaltyFinding = z.infer<typeof LoyaltyFindingSchema>;
export type LoyaltyInactivityRule = z.infer<typeof LoyaltyInactivityRuleSchema>;
export type LoyaltyExpiry = z.infer<typeof LoyaltyExpirySchema>;
export type LoyaltyInactivityRuleRequest = z.infer<typeof LoyaltyInactivityRuleRequestSchema>;
export type LoyaltyInactivityRuleResult = z.infer<typeof LoyaltyInactivityRuleResultSchema>;
