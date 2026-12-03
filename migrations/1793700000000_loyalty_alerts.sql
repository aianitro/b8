-- Up Migration
-- Expiry alerts (ROADMAP.md §5 Phase 8 step 42g; plan/tasks/P8-42g-loyalty-alerts/SPEC.md,
-- "Contracts touched", D1, D3, D5, D6, D11). Creates two tables and their constraints and one index,
-- and nothing else. NOTHING EXISTING IS ALTERED: no column, constraint, index or trigger of any
-- existing table is added, changed or dropped. loyalty_programs gains no rule column: the rule lives
-- in its own table so that "no rule" is the absence of a row, never a zero or a default.
--
-- ─── WHAT THIS ADDS ──────────────────────────────────────────────────────────────────────────
--
--   loyalty_inactivity_rules — one row per program for which a PERSON TYPED an inactivity rule: the
--                              number of months without activity after which that program's balance
--                              lapses. Nothing is seeded and there is no default (SPEC.md D3).
--   loyalty_alert_notices    — one row per lead-time threshold of one finding announced to one b8 user
--                              by the content-free push (SPEC.md D5). The dedupe ledger of the daily
--                              step, and nothing more.
--
-- ─── WHAT IS DELIBERATELY NOT STORED ─────────────────────────────────────────────────────────
--
-- NO FINDING. Whether an instrument expires soon, whether a membership is about to lapse and whether
-- a card's certificate is missing are read-time rules against Postgres's CURRENT_DATE (SPEC.md D1).
-- A stored finding, day count, lapse date or "last activity" column would go stale silently the next
-- morning, or the moment a reading, stay, segment or transfer is recorded. A notice row records only
-- that an announcement was made; it never says whether the finding still holds.
--
-- NO PERSONAL OR FINANCIAL TEXT. No column holds a member number, a balance, an amount, a fee date,
-- an instrument description, a member's or a program's name, or any text at all beyond the finding
-- kind. A notice is ids, dates and a whole number.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The down is NOT lossless. Typed inactivity rules are a person's decisions and cannot be rebuilt
-- from anything. Notices are re-derivable only as "not yet announced", so after a down and a
-- re-apply every unexpired finding already past a threshold is announced once more to each user.
-- Back up first (SPEC.md Rollback, BUILD.md §9.3), to a path outside the repository, printing
-- nothing:
--
--   \copy loyalty_inactivity_rules TO '<a path outside the repo>/loyalty_inactivity_rules.csv' CSV HEADER
--   \copy loyalty_alert_notices TO '<a path outside the repo>/loyalty_alert_notices.csv' CSV HEADER
--
-- Revert the application code (the scheduler hook, the rule route, the dashboard card and the
-- /travel mount included) before running the down, so nothing queries a missing table.

-- ─── loyalty_inactivity_rules: one typed rule per program ────────────────────────────────────
--
-- THE ABSENCE OF A ROW IS "NO RULE", and it means no inactivity finding for any membership of that
-- program. It is never read as zero months or as some default: a wrong default would be a false
-- alarm on every program that never expires, and programs' real rules are not guessed. Clearing a
-- rule deletes the row.
--
-- The lapse date is computed at read time as the membership's last-activity date plus "months"
-- calendar months, by Postgres date-plus-interval arithmetic (whatever the calendar yields at a
-- month end), never in JavaScript. Changing "months" changes that date, and because the date is
-- part of a notice's key, re-arms the notices; re-saving the same months moves nothing.
CREATE TABLE loyalty_inactivity_rules (
  -- The program the rule belongs to, and the key: one rule per program, so two simultaneous saves
  -- for one program end as one row (the route upserts on this key; the later write wins).
  -- ON DELETE CASCADE: a rule describes its program only and holds nothing that outlives it.
  program_id  INTEGER PRIMARY KEY REFERENCES loyalty_programs(id) ON DELETE CASCADE,
  -- Months without activity after which the balance lapses. A whole number from 1 to
  -- LOYALTY_INACTIVITY_MONTHS_MAX (packages/contracts/loyalty.ts); the bounds below equal it.
  months      SMALLINT NOT NULL
                CONSTRAINT loyalty_inactivity_rules_months_range CHECK (months BETWEEN 1 AND 120),
  -- CURRENT_DATE of the latest save. Audit only: nothing orders, filters or derives from it, and the
  -- DEFAULT applies to an insert only, so an upsert sets it explicitly.
  updated_on  DATE NOT NULL DEFAULT CURRENT_DATE
);

-- ─── loyalty_alert_notices: one row per announced threshold per recipient ────────────────────
--
-- WHY A TABLE IS NEEDED AT ALL. The scheduler can skip days (a sleeping machine skips a run), so
-- "notify exactly N days before" would miss. A threshold is instead CROSSED once the finding's day
-- count is at or below it, and this table remembers which crossed thresholds each user has already
-- been told about. Only the daily step writes it, and only after that user's ping reached at least
-- one device (SPEC.md D6): a user no device accepted has no row and is retried on a later run.
--
-- THE KEY is (kind, subject_id, due_on, threshold, recipient_user_id), and every part matters:
--   * due_on is in the key, so re-dating an instrument, changing a rule or recording activity that
--     moves a lapse date is a NEW finding and is announced again; the same unchanged finding never is.
--   * recipient_user_id is in the key, so one user's notice never suppresses the other's.
-- The step inserts with ON CONFLICT DO NOTHING on this key, so two racing runs cannot record a
-- threshold twice (the step's advisory lock already keeps them from both pinging).
--
-- RETENTION is the daily step's: a row is removed some time after its due date (SPEC.md D5 says
-- thirty days). Nothing else deletes rows. See CONTRACT.md for the missing-certificate case, whose
-- due date is already past while the finding still holds.
CREATE TABLE loyalty_alert_notices (
  id                 SERIAL PRIMARY KEY,
  -- The kind of finding (LOYALTY_FINDING_KINDS). It also says which table subject_id names.
  kind               TEXT NOT NULL
                       CONSTRAINT loyalty_alert_notices_kind_check
                         CHECK (kind IN ('instrument_expiry', 'inactivity', 'certificate_missing')),
  -- The finding's subject: the instrument's id for instrument_expiry, the membership's id for
  -- inactivity and certificate_missing. DELIBERATELY NOT A FOREIGN KEY: it names one of two tables
  -- depending on kind, and a notice must not block deleting an instrument or a membership. A notice
  -- whose subject is gone matches no finding and simply waits for retention.
  subject_id         INTEGER NOT NULL
                       CONSTRAINT loyalty_alert_notices_subject_id_positive CHECK (subject_id > 0),
  -- The finding's due date at the time of the announcement: the instrument's expiry date, the
  -- membership's lapse date, or the fee watch's expected-by date for a missing certificate.
  due_on             DATE NOT NULL,
  -- The lead threshold that was crossed, in days before due_on: one of LOYALTY_FINDING_LEAD_DAYS (30
  -- or 7) for the two dated kinds. A missing certificate has no countdown and one threshold only,
  -- stored as 0 (never NULL: a NULL would make every row distinct under the unique key below, and
  -- the dedupe would silently fail).
  threshold          SMALLINT NOT NULL,
  -- The b8 user the ping went to (users.id). DELIBERATELY NOT A FOREIGN KEY, as SPEC.md "Contracts touched" states: a
  -- notice is a record of an announcement made, and revoking or removing a user must neither cascade
  -- it away nor be blocked by it. Routing never reads household members: every finding goes to every
  -- active user (SPEC.md D6).
  recipient_user_id  INTEGER NOT NULL
                       CONSTRAINT loyalty_alert_notices_recipient_positive CHECK (recipient_user_id > 0),
  -- CURRENT_DATE of the run that recorded the notice. Audit only; retention reads due_on.
  notified_on        DATE NOT NULL DEFAULT CURRENT_DATE,

  -- ── The threshold fits the kind ──
  CONSTRAINT loyalty_alert_notices_threshold_fits_kind
    CHECK ((kind = 'certificate_missing' AND threshold = 0)
           OR (kind <> 'certificate_missing' AND threshold IN (7, 30))),

  -- ── At most one notice per finding, threshold and recipient (SPEC.md D5) ──
  CONSTRAINT loyalty_alert_notices_once_key
    UNIQUE (kind, subject_id, due_on, threshold, recipient_user_id)
);

-- Serves the retention purge, which deletes by due date.
CREATE INDEX loyalty_alert_notices_due ON loyalty_alert_notices (due_on);

-- Down Migration
-- Drops the notices table, then the rules table, and nothing else: no program, membership,
-- instrument, observation, stay, segment, redemption, transfer, user or push subscription is
-- touched. Indexes and constraints go with their tables. NOT LOSSLESS: take the \copy backups in the
-- header first, and revert the application code before running this.

DROP TABLE loyalty_alert_notices;
DROP TABLE loyalty_inactivity_rules;
