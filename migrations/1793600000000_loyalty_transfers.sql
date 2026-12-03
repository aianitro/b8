-- Up Migration
-- Point transfers (ROADMAP.md §5 Phase 8 step 42f; plan/tasks/P8-42f-loyalty-transfers/SPEC.md,
-- "Contracts touched", D2 to D7, D12). Creates two tables and their constraints and indexes, and
-- nothing else. NOTHING EXISTING IS ALTERED: no column, constraint, index or trigger of any existing
-- table is added, changed or dropped. The composite foreign keys below reuse the UNIQUE index
-- loyalty_memberships_id_program_key, which the loyalty_stays migration created and which belongs to
-- it; this file neither creates nor drops it.
--
-- ─── WHAT THIS ADDS ──────────────────────────────────────────────────────────────────────────
--
--   loyalty_transfers            — one row per TRANSFER of points or miles between two programs:
--                                  at most one OUT side (the departure) and at most one IN side (the
--                                  credit), at least one of the two, and a dismissed marker. A row
--                                  with one side is "open"; with two it is "complete".
--   loyalty_inbox_transfer_reads — one row per stored message the FOURTH read (the transfer read)
--                                  ever attempted. A sibling of loyalty_inbox_flight_reads with the
--                                  same crash-safe attempt row and its own ledger, so a message is
--                                  transfer-read once. It holds no side and no transfer.
--
-- ─── WHAT IS DELIBERATELY NOT STORED ─────────────────────────────────────────────────────────
--
-- NO STATE, NO "OVERDUE", NO RATIO AND NO BALANCE. Open or complete follows from which sides are
-- present. "Past its usual delay" is a read-time rule against Postgres's CURRENT_DATE (SPEC.md D8):
-- a stored flag would go stale silently the next morning. A ratio is never computed for display,
-- and no balance observation is written by anything here (SPEC.md D11): a transfer is the event only.
--
-- NO TEXT FROM THE MAIL OR THE MODEL. The counterpart program the mail names is resolved to a
-- program id (exact match on the folded name or an alias) and the text is discarded (SPEC.md D3,
-- D4). There is no column for a name, a member number beyond the 3 or 4 character suffix on the read
-- row, a balance, a bonus, a price or the model's output.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The down is NOT lossless: every transfer, typed side, dismissal and transfer-read row is
-- discarded. Mail sides are re-derivable only from mail still holding bytes (the inbox keeps thirty
-- days); typed sides and dismissals are a person's decisions and cannot be rebuilt from anything.
-- Back up first (SPEC.md Rollback, BUILD.md §9.3), to a path outside the repository, printing
-- nothing:
--
--   \copy loyalty_transfers TO '<a path outside the repo>/loyalty_transfers.csv' CSV HEADER
--   \copy loyalty_inbox_transfer_reads TO '<a path outside the repo>/loyalty_inbox_transfer_reads.csv' CSV HEADER
--
-- Revert the application code (the scheduler hook, the two routes and the two one-line test fakes
-- included) before running the down, so nothing queries a missing table.

-- ─── loyalty_transfers: one row per transfer, two optional sides ─────────────────────────────
--
-- DIRECTION IS THE SIDE, NEVER A SIGN. The out_ columns describe the departure, the in_ columns the
-- credit. Every amount is a positive whole number on both sides: nothing is negated, and no sign is
-- inferred from the program kind (SPEC.md Conventions, "Sign").
--
-- A SIDE is all of its columns, present together or absent together (the *_side_whole CHECKs):
--   *_program_id              — the program the points left (out) or arrived in (in). Present exactly
--                               when the side is. No ON DELETE: a transfer is history.
--   *_counterpart_program_id  — the OTHER program, as resolved from the text the mail names, or for a
--                               typed out side the destination the person chose. NULL = not
--                               resolved (the mail named none, an unknown one, or one that matched
--                               two programs). It never equals the side's own program. NOT an
--                               inheriting column.
--   *_membership_id           — the membership the side sits on. NULL = UNPLACED: attribution held it
--                               (no suffix, unmatched, ambiguous, forwarder conflict, program
--                               mismatch), and an unplaced side never pairs until a person places it
--                               (SPEC.md D4, D12). NOT an inheriting column: NULL never means "the
--                               other side's membership". The composite key pins the membership to
--                               the side's program, so a side on another program's membership is
--                               unstorable; with a NULL membership the key is not checked (MATCH
--                               SIMPLE), which is exactly the unplaced case. A typed side is always
--                               placed (the typed route names both memberships).
--   *_amount                  — the points or miles, as DIGIT TEXT: a positive whole number, one to
--                               nine digits, no leading zero, no sign, separator or decimal point.
--                               TEXT rather than an integer column because nine digits times the
--                               ratio bound of four exceeds a 32-bit integer, and the stored spelling
--                               must be emitted unchanged. Every comparison or product casts the text
--                               explicitly to bigint (SPEC.md A2), never int4, never a float.
--   *_date                    — the date the mail printed (or its received date when it printed none),
--                               or the date the person typed. A calendar date; no time of day.
--   *_reference               — the transfer or confirmation reference the mail printed, trimmed and
--                               upper-cased: four to forty letters, digits or hyphens. NULL = none
--                               printed. A typed side never has one.
--   *_source                  — 'email' (a mail decided it) or 'typed' (the person typed it and no mail
--                               has superseded it yet). Supersession (SPEC.md D7) rewrites a typed
--                               side in place to 'email', with the mail's amount, date, reference and
--                               evidence: the row, its id and its other side stay.
--   *_evidence_key            — the 42c1 dedupe key of the message that decided the side. Present
--                               exactly when the source is 'email'. Deliberately NOT a foreign key:
--                               the message is purged after thirty days, its read row later, and the
--                               transfer outlives both. UNIQUE per direction (see the constraints),
--                               dismissed rows included, so a re-forwarded copy of a dismissed
--                               transfer's mail can never record a second side.
--
--   dismissed — true once a person dismissed an OPEN transfer. Its sides and evidence stay, so the
--               duplicate rule still recognises its mail; it leaves the list, the pairing, supersession
--               and the overdue flag. There is no un-dismiss. A complete transfer is never dismissed.
--
-- MERGING. When two open transfers pair, the out-side row keeps its id and receives the in side, and
-- the in-side row is deleted. Delete the in-side row FIRST, then update the out-side row, in one
-- transaction: the per-direction evidence and reference keys below would otherwise see the in side
-- in two rows for the length of the statement.
--
-- WHAT IS NOT A CHECK, AND WHY. The ratio bound and the pairing window are not CHECKs on a complete
-- row: a mail that supersedes a typed side is not re-checked against them (SPEC.md D7, the mail is
-- the evidence). "Both memberships belong to one household member" spans another table and is the
-- application's rule. No CHECK compares a column with CURRENT_DATE (not immutable, and a CHECK a
-- restore can fail on is a trap).
CREATE TABLE loyalty_transfers (
  id                          SERIAL PRIMARY KEY,

  out_program_id              INTEGER REFERENCES loyalty_programs(id),
  out_counterpart_program_id  INTEGER REFERENCES loyalty_programs(id),
  out_membership_id           INTEGER,
  out_amount                  TEXT
                                CONSTRAINT loyalty_transfers_out_amount_shape
                                  CHECK (out_amount IS NULL OR out_amount ~ '^[1-9][0-9]{0,8}$'),
  out_date                    DATE,
  out_reference               TEXT
                                CONSTRAINT loyalty_transfers_out_reference_shape
                                  CHECK (out_reference IS NULL OR out_reference ~ '^[A-Z0-9-]{4,40}$'),
  out_source                  TEXT
                                CONSTRAINT loyalty_transfers_out_source_check
                                  CHECK (out_source IS NULL OR out_source IN ('email', 'typed')),
  out_evidence_key            TEXT
                                CONSTRAINT loyalty_transfers_out_evidence_key_shape
                                  CHECK (out_evidence_key IS NULL OR out_evidence_key ~ '^[0-9a-f]{64}$'),

  in_program_id               INTEGER REFERENCES loyalty_programs(id),
  in_counterpart_program_id   INTEGER REFERENCES loyalty_programs(id),
  in_membership_id            INTEGER,
  in_amount                   TEXT
                                CONSTRAINT loyalty_transfers_in_amount_shape
                                  CHECK (in_amount IS NULL OR in_amount ~ '^[1-9][0-9]{0,8}$'),
  in_date                     DATE,
  in_reference                TEXT
                                CONSTRAINT loyalty_transfers_in_reference_shape
                                  CHECK (in_reference IS NULL OR in_reference ~ '^[A-Z0-9-]{4,40}$'),
  in_source                   TEXT
                                CONSTRAINT loyalty_transfers_in_source_check
                                  CHECK (in_source IS NULL OR in_source IN ('email', 'typed')),
  in_evidence_key             TEXT
                                CONSTRAINT loyalty_transfers_in_evidence_key_shape
                                  CHECK (in_evidence_key IS NULL OR in_evidence_key ~ '^[0-9a-f]{64}$'),

  dismissed                   BOOLEAN NOT NULL DEFAULT false,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- ── A side is whole or absent ──
  CONSTRAINT loyalty_transfers_out_side_whole
    CHECK ((out_program_id IS NULL) = (out_amount IS NULL)
           AND (out_program_id IS NULL) = (out_date IS NULL)
           AND (out_program_id IS NULL) = (out_source IS NULL)),
  CONSTRAINT loyalty_transfers_in_side_whole
    CHECK ((in_program_id IS NULL) = (in_amount IS NULL)
           AND (in_program_id IS NULL) = (in_date IS NULL)
           AND (in_program_id IS NULL) = (in_source IS NULL)),
  CONSTRAINT loyalty_transfers_out_absent_holds_nothing
    CHECK (out_program_id IS NOT NULL
           OR (out_counterpart_program_id IS NULL AND out_membership_id IS NULL
               AND out_reference IS NULL AND out_evidence_key IS NULL)),
  CONSTRAINT loyalty_transfers_in_absent_holds_nothing
    CHECK (in_program_id IS NOT NULL
           OR (in_counterpart_program_id IS NULL AND in_membership_id IS NULL
               AND in_reference IS NULL AND in_evidence_key IS NULL)),

  -- ── At least one side; two sides are two programs ──
  CONSTRAINT loyalty_transfers_has_a_side
    CHECK (out_program_id IS NOT NULL OR in_program_id IS NOT NULL),
  CONSTRAINT loyalty_transfers_sides_differ
    CHECK (out_program_id IS NULL OR in_program_id IS NULL OR out_program_id <> in_program_id),

  -- ── The counterpart is the OTHER program ──
  CONSTRAINT loyalty_transfers_out_counterpart_other
    CHECK (out_counterpart_program_id IS NULL OR out_counterpart_program_id <> out_program_id),
  CONSTRAINT loyalty_transfers_in_counterpart_other
    CHECK (in_counterpart_program_id IS NULL OR in_counterpart_program_id <> in_program_id),

  -- ── Evidence exactly for mail; a typed side is placed and carries no reference ──
  CONSTRAINT loyalty_transfers_out_evidence_iff_email
    CHECK ((out_evidence_key IS NOT NULL) = (out_source IS NOT DISTINCT FROM 'email')),
  CONSTRAINT loyalty_transfers_in_evidence_iff_email
    CHECK ((in_evidence_key IS NOT NULL) = (in_source IS NOT DISTINCT FROM 'email')),
  CONSTRAINT loyalty_transfers_out_typed_shape
    CHECK (out_source IS DISTINCT FROM 'typed' OR (out_membership_id IS NOT NULL AND out_reference IS NULL)),
  CONSTRAINT loyalty_transfers_in_typed_shape
    CHECK (in_source IS DISTINCT FROM 'typed' OR (in_membership_id IS NOT NULL AND in_reference IS NULL)),
  -- One message evidences at most one side: never both sides of one row.
  CONSTRAINT loyalty_transfers_evidence_sides_differ
    CHECK (out_evidence_key IS NULL OR in_evidence_key IS NULL OR out_evidence_key <> in_evidence_key),

  -- ── Only an open transfer is ever dismissed ──
  CONSTRAINT loyalty_transfers_dismissed_is_open
    CHECK (NOT dismissed OR ((out_program_id IS NULL) <> (in_program_id IS NULL))),

  -- ── Per direction, one message evidences one side, dismissed rows included (SPEC.md D5) ──
  -- A lost race between two writers recording the same mail is a 23505 here, never a second side.
  -- What these cannot express is the same key once as an out side in one row and once as an in side
  -- in another: no declarative constraint spans two columns of different rows. That case needs the
  -- one message read twice with opposite answers, which the read table's UNIQUE dedupe_key and the
  -- writers' shared lock rule out; the application's duplicate rule checks both columns.
  CONSTRAINT loyalty_transfers_out_evidence_key_key UNIQUE (out_evidence_key),
  CONSTRAINT loyalty_transfers_in_evidence_key_key UNIQUE (in_evidence_key),

  -- ── The membership is of the side's own program ──
  CONSTRAINT loyalty_transfers_out_membership_program_fkey
    FOREIGN KEY (out_membership_id, out_program_id) REFERENCES loyalty_memberships (id, program_id),
  CONSTRAINT loyalty_transfers_in_membership_program_fkey
    FOREIGN KEY (in_membership_id, in_program_id) REFERENCES loyalty_memberships (id, program_id)
);

-- A printed reference identifies one side per program and direction (SPEC.md D5, the duplicate
-- rule's first form), dismissed rows included, so a copy of a mail that prints the same reference
-- settles as a duplicate even under a race. NULL (none printed) is never compared.
CREATE UNIQUE INDEX loyalty_transfers_out_reference_key
  ON loyalty_transfers (out_program_id, out_reference) WHERE out_reference IS NOT NULL;
CREATE UNIQUE INDEX loyalty_transfers_in_reference_key
  ON loyalty_transfers (in_program_id, in_reference) WHERE in_reference IS NOT NULL;

-- ─── loyalty_inbox_transfer_reads: one row per transfer-read message ─────────────────────────
--
-- THE STATES, and what each row must and must not hold (the CHECKs make a contradiction
-- unstorable, so a pipeline bug fails loudly with 23514):
--
--   Not yet read. kind, program_check, reason, suffix, read_on and resolved_on are NULL;
--   last_error_code is set:
--     retry          — an attempt failed with a retryable code; 1 or 2 attempts so far.
--     failed         — terminal: refused or empty_message at once, or the third attempt failed.
--
--   Read. kind, program_check, read_on and resolved_on are set and last_error_code is NULL:
--     none           — the model said this is neither a departure nor a credit (kind 'none').
--     no_transfer    — a transfer kind, but the clean pass found the mail unusable (an amount that is
--                      not plain positive digits, a date outside the window); nothing stored.
--     duplicate      — the side is already recorded (same key, same reference, or the same member,
--                      date and amount); nothing changed, dismissed transfers included.
--     recorded       — a new side was recorded on a membership.
--     unplaced       — a new side was recorded with NO membership; reason says why it was held.
--     superseded     — the mail replaced the one qualifying typed side in place (SPEC.md D7).
--     not_mine_known — an unmatched suffix already on loyalty_inbox_not_mine; discarded.
--
-- There is no pending state and no stored side: an unplaced side is already a row of
-- loyalty_transfers, and a person acts on the transfer, not on this row. So resolved_on equals
-- read_on for every row this task writes; both are kept so this table reads like its siblings.
--
-- THE ATTEMPT IS COUNTED BEFORE THE MODEL IS CALLED, exactly as in the other three read tables: the
-- row is written as the outcome it would be if the process died now (retry, or failed on the third
-- attempt, provisional code api_error) and committed, then overwritten with the real outcome.
--
-- RETENTION: rows are purged by received_on strictly older than LOYALTY_READ_RETENTION_DAYS.
-- Transfers are never purged by it: no transfer references this table and this table references no
-- transfer (the side's evidence key is plain text).
CREATE TABLE loyalty_inbox_transfer_reads (
  id               SERIAL PRIMARY KEY,
  -- The 42c1 dedupe key of the stored message. NOT a foreign key: the message is purged after thirty
  -- days and this row outlives it. UNIQUE: a message is transfer-read once, and a run that loses a
  -- race gets 23505 rather than a second reading. Independent of the other reads' keys: a message
  -- already balance-, hotel- or flight-read is still a candidate here.
  dedupe_key       TEXT NOT NULL
                     CONSTRAINT loyalty_inbox_transfer_reads_dedupe_key_key UNIQUE
                     CONSTRAINT loyalty_inbox_transfer_reads_dedupe_key_shape CHECK (dedupe_key ~ '^[0-9a-f]{64}$'),
  -- The message's program (from its allowlisted sender domain), copied so the row stands alone.
  -- ON DELETE CASCADE, unlike the flight-read table: this row is a read ledger only and holds no
  -- decision a person made, so deleting a program takes its transfer-read rows with it rather than
  -- being blocked by a retry row the daily step left behind (SPEC.md pin 9).
  program_id       INTEGER NOT NULL REFERENCES loyalty_programs(id) ON DELETE CASCADE,
  -- The message's received_on, copied. Retention and the oldest-first queue order use it.
  received_on      DATE NOT NULL,
  state            TEXT NOT NULL
                     CONSTRAINT loyalty_inbox_transfer_reads_state_check
                       CHECK (state IN ('retry', 'failed', 'none', 'no_transfer', 'duplicate', 'recorded',
                                        'unplaced', 'superseded', 'not_mine_known')),
  -- Attempts so far, counted before each model call. At most LOYALTY_READ_MAX_ATTEMPTS.
  attempts         SMALLINT NOT NULL
                     CONSTRAINT loyalty_inbox_transfer_reads_attempts_range CHECK (attempts BETWEEN 0 AND 3),
  -- The classified code of the latest failed attempt; the same six codes as the other read tables.
  -- Never library text.
  last_error_code  TEXT
                     CONSTRAINT loyalty_inbox_transfer_reads_last_error_code_check
                       CHECK (last_error_code IS NULL
                              OR last_error_code IN ('rate_limited', 'timeout', 'api_error', 'refused',
                                                     'bad_output', 'empty_message')),
  -- The kind the model reported (LOYALTY_TRANSFER_KINDS). NULL exactly while unread.
  kind             TEXT
                     CONSTRAINT loyalty_inbox_transfer_reads_kind_check
                       CHECK (kind IS NULL OR kind IN ('transfer_out', 'transfer_in', 'none')),
  -- The model's program name reduced to match, mismatch or not_stated, then discarded. Set exactly
  -- when read.
  program_check    TEXT
                     CONSTRAINT loyalty_inbox_transfer_reads_program_check_check
                       CHECK (program_check IS NULL OR program_check IN ('match', 'mismatch', 'not_stated')),
  -- Why a side was recorded unplaced. Set exactly for unplaced. The same five reasons as the hotel
  -- and flight reads: one attribution rule for every read.
  reason           TEXT
                     CONSTRAINT loyalty_inbox_transfer_reads_reason_check
                       CHECK (reason IS NULL
                              OR reason IN ('no_suffix', 'unmatched_suffix', 'ambiguous_suffix',
                                            'forwarder_conflict', 'program_mismatch')),
  -- The printed member-number suffix as kept by the shared clean rule: the last 3 or 4 letters or
  -- digits, upper-cased. The only member-number fragment this table holds.
  suffix           TEXT
                     CONSTRAINT loyalty_inbox_transfer_reads_suffix_shape CHECK (suffix IS NULL OR suffix ~ '^[A-Z0-9]{3,4}$'),
  -- CURRENT_DATE of the attempt that read the message. NULL exactly while unread.
  read_on          DATE,
  -- CURRENT_DATE of the outcome. NULL exactly while unread (see the header: equal to read_on here).
  resolved_on      DATE,

  -- ── Unread rows: attempts, a code, and nothing extracted ──
  CONSTRAINT loyalty_inbox_transfer_reads_retry_attempts
    CHECK (state <> 'retry' OR attempts BETWEEN 1 AND 2),
  CONSTRAINT loyalty_inbox_transfer_reads_failed_attempts
    CHECK (state <> 'failed' OR attempts >= 1),
  CONSTRAINT loyalty_inbox_transfer_reads_code_iff_unread
    CHECK ((last_error_code IS NOT NULL) = (state IN ('retry', 'failed'))),
  CONSTRAINT loyalty_inbox_transfer_reads_kind_iff_read
    CHECK ((kind IS NULL) = (state IN ('retry', 'failed'))),
  CONSTRAINT loyalty_inbox_transfer_reads_unread_holds_nothing
    CHECK (state NOT IN ('retry', 'failed')
           OR (suffix IS NULL AND program_check IS NULL AND reason IS NULL AND read_on IS NULL)),

  -- ── Read rows: checked against the program and dated ──
  CONSTRAINT loyalty_inbox_transfer_reads_read_is_checked_and_dated
    CHECK (state IN ('retry', 'failed') OR (program_check IS NOT NULL AND read_on IS NOT NULL)),
  CONSTRAINT loyalty_inbox_transfer_reads_resolved_iff_read
    CHECK ((resolved_on IS NULL) = (state IN ('retry', 'failed'))),
  CONSTRAINT loyalty_inbox_transfer_reads_resolved_not_before_read
    CHECK (resolved_on IS NULL OR read_on IS NULL OR resolved_on >= read_on),

  -- ── Kind 'none' decides state 'none', and nothing is extracted from it ──
  CONSTRAINT loyalty_inbox_transfer_reads_none_state
    CHECK ((state = 'none') = (kind IS NOT DISTINCT FROM 'none')),
  CONSTRAINT loyalty_inbox_transfer_reads_none_holds_nothing
    CHECK (state <> 'none' OR suffix IS NULL),

  -- ── A reason exactly for a side recorded unplaced ──
  CONSTRAINT loyalty_inbox_transfer_reads_reason_iff_unplaced
    CHECK ((reason IS NOT NULL) = (state = 'unplaced')),

  -- ── The decision order, as far as one row can show it (SPEC.md D4) ──
  -- not_mine_known is an unmatched suffix on the not-mine list.
  CONSTRAINT loyalty_inbox_transfer_reads_not_mine_known_unmatched
    CHECK (state <> 'not_mine_known' OR suffix IS NOT NULL),
  -- program_mismatch means the model named another program.
  CONSTRAINT loyalty_inbox_transfer_reads_mismatch_reason_is_mismatch
    CHECK (reason IS DISTINCT FROM 'program_mismatch' OR program_check IS NOT DISTINCT FROM 'mismatch'),
  -- no_suffix means no suffix was kept; the other suffix reasons were decided on one.
  CONSTRAINT loyalty_inbox_transfer_reads_reason_suffix
    CHECK ((reason IS DISTINCT FROM 'no_suffix' OR suffix IS NULL)
           AND (reason IS NULL OR reason IN ('no_suffix', 'program_mismatch') OR suffix IS NOT NULL))
);

-- Serves the retention purge.
CREATE INDEX loyalty_inbox_transfer_reads_received ON loyalty_inbox_transfer_reads (received_on);
-- Serves per-program lookups (the cascade from loyalty_programs and candidate selection).
CREATE INDEX loyalty_inbox_transfer_reads_program ON loyalty_inbox_transfer_reads (program_id, received_on);

-- Down Migration
-- Drops the transfer-read table, then the transfers table, and nothing else: no program, membership,
-- message, observation, stay, segment, redemption or other read row is touched, and
-- loyalty_memberships_id_program_key stays (it belongs to the loyalty_stays migration). Indexes and
-- constraints go with their tables. NOT LOSSLESS: take the \copy backups in the header first, and
-- revert the application code before running this.

DROP TABLE loyalty_inbox_transfer_reads;
DROP TABLE loyalty_transfers;
