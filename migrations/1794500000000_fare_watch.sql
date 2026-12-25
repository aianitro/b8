-- Up Migration
-- Airfare watching for planned visits (plan/tasks/FW1-fare-watch/SPEC.md Q5). Adds SIX new tables and alters nothing:
-- fare_settings (the household's home airports), plan_fare_watches (one watch per planned visit), fare_checks (one row
-- per search attempt, append-only), fare_deals (an open or closed deal found by a check), fare_deal_notices (which user
-- was pinged for which deal) and fare_search_usage (the monthly search counter). place_plans, its members, trips and
-- every other table keep their columns, constraints, triggers and rows. NO ROW IS SEEDED: a watch is the household's own
-- itinerary and this repository is public.
--
-- CHANGE CLASS (BUILD.md section 9.2): ADDITIVE. New tables only, so no existing request or response changes meaning.
-- The Up rewrites no existing row and needs no CSV backup. The Down is NOT lossless; see the end of this header.
--
-- ─── WHY NOTHING HERE IS A "CURRENT" COLUMN ──────────────────────────────────────────────────
--
-- fare_checks is append-only, like account_valuations: the fare a row shows today ("current fare") is always a derived
-- read of the latest ok check of each search the watch would send today, never a stored column that can go stale. The
-- same holds for "is this a new low" (a read over the earlier ok checks of the same search key). The only state kept
-- besides history is the open deal, because an alert must fire once per change and the memory of what was already
-- alerted cannot be re-derived from prices alone.
--
-- ─── WHAT NULL MEANS ─────────────────────────────────────────────────────────────────────────
--
-- fare_checks.price IS NULL means "no fare was obtained" (an empty or a failed attempt), never a price of zero. A price
-- is a whole number of US dollars, 1 to 99999, exactly as the source gave it; a source value that is not a positive
-- whole number never reaches this table (the contract's parser drops it, nothing is rounded). plan_fare_watches.target_price
-- IS NULL means "no target", so the target deal rule never holds; it does not mean a target of zero. airlines, stops,
-- price_level, typical_low and typical_high are NULL when the source did not give them ("unknown"), never empty text or 0.
--
-- Prices are INTEGER dollars, not NUMERIC: the source reports whole dollars and nothing here is summed, averaged or
-- converted, so there is no scale to state and nothing to compare unequal against an unrounded JavaScript number.
--
-- ─── WHY THE HOME AIRPORTS AND DESTINATIONS ARE TEXT ARRAYS WITH SHAPE CHECKS ────────────────
--
-- A watch holds one to six destination codes and the household one to six home airports; both are only ever read and
-- written as a whole list, and one search request carries them comma-joined. A PostgreSQL CHECK cannot contain a
-- subquery, so each list is checked as one joined text: array_to_string of the list must match a three-letter, comma
-- separated pattern (that also bounds the count at one to six, which rules out an empty list), array_position must find
-- no NULL element (array_to_string skips NULLs), array_ndims must be 1, and a backreference pattern must find no repeated
-- code. Codes are stored upper-case; the contract trims and upper-cases input before it reaches the database. The
-- airport rule is the same three letters as the loyalty flight airport rule (a contract test ties the two copies).
--
-- ─── WHAT THE DATABASE DOES NOT CHECK ────────────────────────────────────────────────────────
--
-- "Plan date in the future", "destination is not a home airport" and "the cap is not exceeded" are NOT constraints: the
-- first and third read CURRENT_DATE or a configured number, which a CHECK cannot do safely (a restore would break), and
-- the second spans two tables. They are the route's and the daily job's rules, judged against the database's
-- CURRENT_DATE inside the transaction of the decision they guard. A search_key is opaque text built by the contract
-- (outbound date, return date, adults, departure codes, arrival codes); the database only requires it to be non-empty.
--
-- ─── WHY EVERYTHING HANGS OFF THE PLAN BY CASCADE ────────────────────────────────────────────
--
-- plan_fare_watches.plan_id is the primary key and references place_plans(id) ON DELETE CASCADE, so a plan has at most one
-- watch and deleting the plan by ANY path (the DELETE route, "Did you go?" Yes, the memberless-plan trigger) removes the
-- watch, and through it every check, deal and notice, in the same statement. No existing route is edited for that. The
-- direction matters: deleting a watch never deletes the plan.
--
-- fare_search_usage is deliberately NOT tied to any watch or plan. The monthly cap protects a paid allowance, so deleting
-- and re-creating watches must not reset it.
--
-- user_id in fare_deal_notices is a plain integer with no foreign key (as the loyalty alert notices), so removing or
-- revoking a user never blocks and never rewrites a notice.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The Down DISCARDS every fare watch, check, deal, notice, the home-airports list and the search counter. Plans, their
-- members, visits, trips and loyalty data are never touched. Revert the application code first (page, components, daily
-- step, routes, store, contract), so nothing reads or writes these tables. Then back up (BUILD.md section 9.3), to a path
-- outside the repository, printing nothing:
--
--   \copy (SELECT * FROM plan_fare_watches ORDER BY plan_id) TO '<a path outside the repo>/backup-plan_fare_watches.csv' CSV HEADER
--   \copy (SELECT * FROM fare_checks ORDER BY id) TO '<a path outside the repo>/backup-fare_checks.csv' CSV HEADER
--
-- The home airports, the counter and the deals are small and re-created by hand; no code restores any of them.

-- The household's home airports: a singleton. No row means "not set" (the page asks for them). The primary key on a
-- boolean that must be true is what makes a second row impossible.
CREATE TABLE fare_settings (
  singleton      BOOLEAN PRIMARY KEY DEFAULT TRUE
                   CONSTRAINT fare_settings_singleton_check CHECK (singleton),
  home_airports  TEXT[] NOT NULL
                   CONSTRAINT fare_settings_airports_shape CHECK (
                     array_ndims(home_airports) = 1
                     AND array_position(home_airports, NULL) IS NULL
                     AND array_to_string(home_airports, ',') ~ '^[A-Z]{3}(,[A-Z]{3}){0,5}$')
                   CONSTRAINT fare_settings_airports_distinct CHECK (
                     array_to_string(home_airports, ',') !~ '(^|,)([A-Z]{3}),(.*,)?\2(,|$)')
);

-- One watch per planned visit. A replace keeps the plan's earlier checks and deals: a changed number of nights, member
-- count or airport list changes the search key, so the new searches simply start a new lineage.
CREATE TABLE plan_fare_watches (
  plan_id       INTEGER PRIMARY KEY REFERENCES place_plans(id) ON DELETE CASCADE,
  destinations  TEXT[] NOT NULL
                  CONSTRAINT plan_fare_watches_destinations_shape CHECK (
                    array_ndims(destinations) = 1
                    AND array_position(destinations, NULL) IS NULL
                    AND array_to_string(destinations, ',') ~ '^[A-Z]{3}(,[A-Z]{3}){0,5}$')
                  CONSTRAINT plan_fare_watches_destinations_distinct CHECK (
                    array_to_string(destinations, ',') !~ '(^|,)([A-Z]{3}),(.*,)?\2(,|$)'),
  -- Length of the stay, whole nights. The default (7) lives in the contract, not here, so the number has one home.
  nights        SMALLINT NOT NULL
                  CONSTRAINT plan_fare_watches_nights_range CHECK (nights BETWEEN 1 AND 60),
  -- NULL = no target price (the target rule never holds). Whole US dollars, strictly below this is a deal.
  target_price  INTEGER
                  CONSTRAINT plan_fare_watches_target_range CHECK (target_price BETWEEN 1 AND 99999),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One row per search ATTEMPT, whatever its outcome (append-only: nothing updates or deletes a check except the cascade).
-- status says what the attempt produced; failure is the fixed class word only and never an error text, a URL or a key.
--   checked_at / checked_on — the instant, and the database's calendar day of it. Cadence ("days since the latest
--                             attempt") and a fare's age are counted on checked_on, so no JavaScript clock decides.
--   search_key              — identifies one search (see the contract). New low, deal dedupe and the current fare are
--                             all per search_key, so changed nights, members, airports or plan date never compares
--                             unlike searches.
--   departure_ids / arrival_ids — the comma-joined codes of the request, kept so the link out can be built from the
--                             stored row alone.
CREATE TABLE fare_checks (
  id             BIGSERIAL PRIMARY KEY,
  plan_id        INTEGER NOT NULL REFERENCES plan_fare_watches(plan_id) ON DELETE CASCADE,
  search_key     TEXT NOT NULL
                   CONSTRAINT fare_checks_search_key_nonempty CHECK (search_key <> ''),
  outbound_date  DATE NOT NULL,
  return_date    DATE NOT NULL,
  adults         SMALLINT NOT NULL
                   CONSTRAINT fare_checks_adults_range CHECK (adults BETWEEN 1 AND 9),
  departure_ids  TEXT NOT NULL,
  arrival_ids    TEXT NOT NULL,
  checked_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  checked_on     DATE NOT NULL DEFAULT CURRENT_DATE,
  status         TEXT NOT NULL
                   CONSTRAINT fare_checks_status_check CHECK (status IN ('ok', 'empty', 'failed')),
  failure        TEXT
                   CONSTRAINT fare_checks_failure_check CHECK (failure IN ('http', 'timeout', 'network', 'api_error', 'bad_body')),
  price          INTEGER
                   CONSTRAINT fare_checks_price_range CHECK (price BETWEEN 1 AND 99999),
  airlines       TEXT,
  stops          SMALLINT
                   CONSTRAINT fare_checks_stops_range CHECK (stops BETWEEN 0 AND 9),
  price_level    TEXT
                   CONSTRAINT fare_checks_level_length CHECK (char_length(price_level) BETWEEN 1 AND 20),
  typical_low    INTEGER
                   CONSTRAINT fare_checks_typical_low_range CHECK (typical_low BETWEEN 1 AND 99999),
  typical_high   INTEGER
                   CONSTRAINT fare_checks_typical_high_range CHECK (typical_high BETWEEN 1 AND 99999),
  -- A fare exists exactly when the attempt was ok; a failure word exists exactly when the attempt failed.
  CONSTRAINT fare_checks_price_iff_ok CHECK ((status = 'ok') = (price IS NOT NULL)),
  CONSTRAINT fare_checks_failure_iff_failed CHECK ((status = 'failed') = (failure IS NOT NULL)),
  CONSTRAINT fare_checks_typical_order CHECK (typical_low IS NULL OR typical_high IS NULL OR typical_low <= typical_high),
  -- A round trip returns after it leaves (the contract adds at least one night).
  CONSTRAINT fare_checks_return_after_outbound CHECK (return_date > outbound_date)
);

-- Serves the latest-attempt read per search (cadence), the current-fare read and the history read: newest first by the
-- same (checked_at, id) order the application uses.
CREATE INDEX fare_checks_plan_search_idx ON fare_checks (plan_id, search_key, checked_at DESC, id DESC);

-- A deal found by a check. A row is OPEN while closed_at IS NULL. The partial unique index below is what makes "at most one
-- open deal per watch, kind and search key" a database rule rather than an application hope, so two runs that overlap
-- cannot race two open deals into the table; a closed deal frees the slot for the next one.
--   price — the price of the check that opened it, whole US dollars. It is not updated: a lower price closes the deal
--           and opens a new row.
CREATE TABLE fare_deals (
  id          BIGSERIAL PRIMARY KEY,
  plan_id     INTEGER NOT NULL REFERENCES plan_fare_watches(plan_id) ON DELETE CASCADE,
  kind        TEXT NOT NULL
                CONSTRAINT fare_deals_kind_check CHECK (kind IN ('target', 'new_low', 'price_level')),
  search_key  TEXT NOT NULL
                CONSTRAINT fare_deals_search_key_nonempty CHECK (search_key <> ''),
  check_id    BIGINT NOT NULL REFERENCES fare_checks(id) ON DELETE CASCADE,
  price       INTEGER NOT NULL
                CONSTRAINT fare_deals_price_range CHECK (price BETWEEN 1 AND 99999),
  opened_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at   TIMESTAMPTZ
);

CREATE UNIQUE INDEX fare_deals_one_open_idx ON fare_deals (plan_id, kind, search_key) WHERE closed_at IS NULL;

-- Serves the cascade from fare_checks (without it a check delete scans every deal).
CREATE INDEX fare_deals_check_idx ON fare_deals (check_id);

-- Which user was pinged about which deal. A row is written only when the ping reached at least one device, so a user who
-- was not reached is retried alone on a later run. user_id has no foreign key (see the header).
CREATE TABLE fare_deal_notices (
  deal_id      BIGINT NOT NULL REFERENCES fare_deals(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL,
  notified_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fare_deal_notices_pkey PRIMARY KEY (deal_id, user_id)
);

-- The monthly search counter: one row per calendar month, incremented BEFORE a request is sent and only while below the
-- cap. month is the FIRST day of the month (a CHECK on the day of month, as place_plans does, not date_trunc, which is not
-- immutable). Not tied to any watch (see the header).
CREATE TABLE fare_search_usage (
  month  DATE PRIMARY KEY
           CONSTRAINT fare_search_usage_month_first CHECK (EXTRACT(DAY FROM month) = 1),
  used   INTEGER NOT NULL DEFAULT 0
           CONSTRAINT fare_search_usage_used_range CHECK (used >= 0)
);

-- Down Migration
-- Drops the six tables, children before parents, so no foreign key blocks a drop. Their indexes and constraints go with
-- them. place_plans, place_plan_members, place_visits, trips and every loyalty table are not touched, and no deferred
-- trigger is queued. Discards the fare history, the watches and the home airports (take the \copy backups in the header
-- first, and revert the application code before running this).

DROP TABLE fare_deal_notices;

DROP TABLE fare_deals;

DROP TABLE fare_checks;

DROP TABLE plan_fare_watches;

DROP TABLE fare_search_usage;

DROP TABLE fare_settings;
