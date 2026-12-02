-- Up Migration
-- Stay charges (ROADMAP.md §5 Phase 8 step 42e, "a stay matched to its ledger charge";
-- plan/tasks/P8-42e2c-loyalty-charge-match/SPEC.md, "Contracts touched", D1 to D11). Creates two
-- tables and nothing else. NOTHING EXISTING IS ALTERED: no column, constraint, index or trigger of
-- any existing table is added, changed or dropped. The two new tables reference the ledger table
-- and loyalty_stays by id only.
--
-- ─── WHAT THIS ADDS ──────────────────────────────────────────────────────────────────────────
--
--   loyalty_stay_charges           — one row per LINK between a hotel stay and the one ledger row
--                                    that paid for it, and who made the link (the daily pass, or
--                                    a person's tap).
--   loyalty_stay_charge_rejections — one row per (stay, ledger row) pair a person said "not this
--                                    one" about, or unlinked. Such a pair is never offered or
--                                    linked again (SPEC.md D6).
--
-- ─── WHAT IS DELIBERATELY NOT STORED ─────────────────────────────────────────────────────────
--
-- NO LEDGER TEXT AND NO AMOUNT. A link holds two ids and a source. The ledger row's date, amount,
-- account, merchant and description stay where they are and are read at request time through the
-- gift read path (SPEC.md D9). A copied amount or date would go stale the moment a sync corrects
-- the row, and a copied merchant would put ledger text in a table no gift mask covers.
--
-- NO OFFER, CANDIDATE OR "CONFIDENT" FLAG. Which charges are offered for a stay, and whether a
-- match is confident, are read-time rules over the current stays, ledger rows, links and
-- rejections (SPEC.md D2, D3). A stored copy of either would be a derived value that goes stale
-- silently, for example when a gift starts holding a row or a stay is re-dated.
--
-- NOTHING ON THE STAY, THE LEDGER ROW, THE REDEMPTION OR THE INSTRUMENT. Linking writes only to
-- these two tables (SPEC.md D4, D10). A charge amount is never copied into a redemption's
-- cash_price.
--
-- ─── ONE STAY, ONE CHARGE, ALSO UNDER CONCURRENCY ────────────────────────────────────────────
--
-- A stay has at most one link and a ledger row has at most one link. Both are UNIQUE constraints,
-- not application checks, so two simultaneous confirms of one charge for two stays, or a confirm
-- racing the daily pass, cannot both commit: the loser's INSERT fails with 23505, which the route
-- answers as its fixed 400 refusal and the pass treats as "not linked this run" (SPEC.md D4, D7).
--
-- ─── DELETES ─────────────────────────────────────────────────────────────────────────────────
--
-- Both references are ON DELETE CASCADE in both tables. A link and a rejection describe a pair and
-- have no meaning once either side is gone. In particular, when a sync deletes a ledger row (for
-- example a pending charge replaced by its posted row under a new id) the link goes with it, so no
-- link ever points at a missing row; the stay is then unmatched, and the next pass or a tap links
-- it again by the same rules. A CONFIRMED link is lost in that case too: SPEC.md D4 accepts this,
-- because a person's confirmation was about that row and the new row may differ.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The down is NOT lossless: every link and every rejection is discarded. Auto links are re-derived
-- by the next pass after a re-deploy; confirmed links and rejections are a person's decisions and
-- cannot be rebuilt from anything. Back up first (SPEC.md Rollback, BUILD.md §9.3), to a path
-- outside the repository, printing nothing:
--
--   \copy loyalty_stay_charges TO '<a path outside the repo>/loyalty_stay_charges.csv' CSV HEADER
--   \copy loyalty_stay_charge_rejections TO '<a path outside the repo>/loyalty_stay_charge_rejections.csv' CSV HEADER
--
-- Revert the application code (the scheduler hook included) before running the down, so nothing
-- queries a missing table.

-- ─── loyalty_stay_charges: the link ──────────────────────────────────────────────────────────
--
--   stay_id        — the stay. UNIQUE: at most one link per stay. Any state: a CONFIRMED link
--                    survives the stay's cancellation, re-dating and award flip (SPEC.md D5), so
--                    no CHECK or trigger ties a link to a booked stay. ON DELETE CASCADE.
--   transaction_id — the ledger row. UNIQUE: at most one link per ledger row. ON DELETE CASCADE.
--                    Whether the row is gift-held, hidden, a transfer, on a capital account or a
--                    refund is decided at read time, never here: a link to a row that a gift later
--                    holds is kept and simply not shown until the reveal (SPEC.md D9).
--   source         — auto (made by the daily pass because the match was confident) or confirmed
--                    (made by a person's tap). Never chosen by a request body. A link's source never
--                    changes: confirming a stay that already holds a link is refused, so a link is
--                    only ever inserted or deleted, never updated. That is also why there is no
--                    updated_at: it would be a column that can never move.
--   created_at     — when the link was made. The pass is idempotent: a second run on unchanged data
--                    leaves every row, and so this value, as it was (SPEC.md D11).
CREATE TABLE loyalty_stay_charges (
  id              SERIAL PRIMARY KEY,
  stay_id         INTEGER NOT NULL REFERENCES loyalty_stays(id) ON DELETE CASCADE,
  transaction_id  INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  source          TEXT NOT NULL
                    CONSTRAINT loyalty_stay_charges_source_check CHECK (source IN ('auto', 'confirmed')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT loyalty_stay_charges_stay_key UNIQUE (stay_id),
  CONSTRAINT loyalty_stay_charges_transaction_key UNIQUE (transaction_id)
);

-- ─── loyalty_stay_charge_rejections: "not this one", remembered ──────────────────────────────
--
-- One row per rejected (stay, ledger row) pair, written by the reject action and by unlink (which
-- removes the link and records the same pair in one transaction). Dissolving an auto link because
-- its conditions stopped holding records NO rejection (SPEC.md D5). There is no un-reject in this
-- task: a row is removed only by the deletion of its stay or its ledger row (SPEC.md D6).
--
-- The primary key is the pair, so recording a rejection twice is a no-op (ON CONFLICT DO NOTHING)
-- rather than a second row. A pair is never both linked and rejected at once: reject applies only
-- to an offered (unlinked) charge, and unlink deletes the link in the same transaction that records
-- the rejection. That is the application's duty; it spans two tables and is not a CHECK.
--
--   stay_id        — the stay. ON DELETE CASCADE.
--   transaction_id — the ledger row. ON DELETE CASCADE. Indexed on its own below, so deleting a
--                    ledger row finds its rejections without scanning the table.
--   created_at     — when the person said it.
CREATE TABLE loyalty_stay_charge_rejections (
  stay_id         INTEGER NOT NULL REFERENCES loyalty_stays(id) ON DELETE CASCADE,
  transaction_id  INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT loyalty_stay_charge_rejections_pkey PRIMARY KEY (stay_id, transaction_id)
);

CREATE INDEX IF NOT EXISTS loyalty_stay_charge_rejections_transaction
  ON loyalty_stay_charge_rejections (transaction_id);

-- Down Migration
-- Drops the two tables, and nothing else: no stay, ledger row, redemption, instrument or other
-- table is touched. Constraints and the index go with their tables. NOT LOSSLESS: take the \copy
-- backups in the header first, and revert the application code before running this.

DROP TABLE loyalty_stay_charge_rejections;
DROP TABLE loyalty_stay_charges;
