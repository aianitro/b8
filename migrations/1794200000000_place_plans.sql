-- Up Migration
-- Planned visits (plan/tasks/PL2-places-plans/SPEC.md, P1 to P3, P13, "Contracts touched"). Creates two tables,
-- place_plans and place_plan_members, one function and one trigger. Nothing existing is altered: no column is
-- added to, and no constraint or trigger changed on, place_visits, household_members or any other table. Nothing
-- here reads or writes transactions, accounts, budget_categories, trips or any loyalty table, and NO PLAN ROW IS
-- EVER SEEDED here (plans are the household's own itinerary and this repository is public).
--
-- CHANGE CLASS (BUILD.md section 9.2): ADDITIVE. Two new tables, no existing statement can be affected. The only
-- thing that touches an existing table is a foreign key FROM place_plan_members TO household_members, whose ON
-- DELETE CASCADE adds work to a member's deletion (one index probe on place_plan_members_member_idx) and nothing
-- else. The Up needs no CSV backup (nothing existing is rewritten). The Down is NOT lossless; see the end of this
-- header.
--
-- ─── WHAT THIS ADDS ──────────────────────────────────────────────────────────────────────────
--
--   place_plans         — one row is one planned trip to one place on one date. The place is named exactly as in
--                         place_visits, by (place_kind, place_code) text with NO foreign key to a catalog: the
--                         catalogs live in code (packages/contracts/placesCatalog.ts), so a catalog change needs
--                         no migration. The price is that a row may name a code a later catalog drops (an
--                         "orphan"); the contract and the routes treat an orphan as invisible but deletable,
--                         which is why place_code has a SHAPE check and no membership check.
--   place_plan_members  — which household members intend to go. A join table, so a plan's shared date is ONE
--                         write and a member's deletion removes only that member's membership.
--
-- ─── THE INVARIANTS THE DATABASE ENFORCES, not only the route ────────────────────────────────
--
--   1. ONE ROW PER (place, date, precision). place_plans_place_date_key is UNIQUE (place_kind, place_code,
--      plan_date, plan_precision). The route inserts in one statement and maps the unique violation (SQLSTATE
--      23505) to 400, so two concurrent creates are decided here and can never leave two rows. A day plan and a
--      month plan on the same first-of-month date are different rows (precision is in the key) and both allowed.
--   2. THE DATE IS ONE STORED DATE COLUMN WITH A PRECISION. plan_precision is 'day' or 'month'. A month plan
--      stores the FIRST DAY of its month (place_plans_month_first_day), so one column serves sorting and
--      comparison and there is no text column to parse in SQL; a month plan with another day would sort
--      inconsistently with the contract's planStart. The wire form (YYYY-MM-DD or YYYY-MM) is the contract's.
--   3. THE DATE RANGE IS 1900-01-01 TO 2100-12-31 INCLUSIVE (place_plans_date_range). This matches the visit year
--      bounds, so the year a marked visit receives (EXTRACT(YEAR FROM plan_date)) always satisfies
--      place_visits_year_range. "Not in the past" is NOT a CHECK: a CHECK that reads the current date is not
--      immutable and can fail a dump and reload. It is the route's rule, through the contract's pure function
--      with Postgres CURRENT_DATE passed in, exactly as PL1's year ceiling.
--   4. KIND AND CODE SHAPE. place_plans_kind_check allows country, state and park. place_plans_code_shape
--      requires two uppercase letters for country and state and four lowercase letters for park, the same rule as
--      place_visits_code_shape, so 'city', 'YELL' and 'fr' are unstorable. Shape only, not membership.
--   5. A MEMBER APPEARS ONCE PER PLAN. place_plan_members has PRIMARY KEY (plan_id, member_id).
--   6. MEMBERS CASCADE FROM BOTH PARENTS. Deleting a plan deletes its member rows; deleting a household member
--      deletes that member's rows from every plan. Plans and members are the household's own data and have no
--      meaning without their parents.
--   7. A PLAN LEFT WITH NO MEMBERS IS REMOVED TOO (SPEC.md P13). When a member's deletion (or any DELETE on
--      place_plan_members) leaves a plan with no member row, the plan is deleted; a plan that keeps another member
--      keeps that member. See "THE MEMBERLESS-PLAN RULE" below.
--
-- ─── THE MEMBERLESS-PLAN RULE (invariant 7): mechanism and reason ────────────────────────────
--
-- A CONSTRAINT TRIGGER, AFTER DELETE ... DEFERRABLE INITIALLY DEFERRED ... FOR EACH ROW, on place_plan_members
-- calls place_plan_members_drop_memberless(). It fires at COMMIT, not at the end of the deleting statement.
--
-- WHY DEFERRED. The route replaces a plan's members in one transaction: delete the old member rows, then insert
-- the new ones. An ordinary AFTER row trigger fires at the end of the DELETE statement, sees no member, and
-- deletes the plan out from under the replacement (the following INSERT then adds nothing). A deferred
-- constraint trigger judges the state the transaction COMMITS, so a replaced member set survives and only a plan
-- that really ends the transaction with no member is removed.
--
-- WHY A ROW TRIGGER AND NOT A STATEMENT TRIGGER WITH A TRANSITION TABLE. Only row triggers can be constraint
-- triggers, and a statement trigger would depend on transition tables firing correctly for the statements the
-- foreign-key cascades issue internally (a household member's deletion reaches this table only through such a
-- cascade). The cost is one primary-key probe per deleted membership row at commit, which is negligible for a
-- household of a few people. In a bulk delete, or a cascade removing several members, the test runs at commit and
-- sees every row removed.
--
-- WHY THE FUNCTION LOCKS THE PLAN FIRST. The function takes SELECT ... FOR UPDATE on the plan row and only THEN
-- tests for a remaining member, as a separate statement (a fresh snapshot in READ COMMITTED). A concurrent
-- transaction that is adding a member holds a FOR KEY SHARE lock on the plan through its foreign key, so the
-- function waits for that transaction and then sees the new member; without the lock it could delete a plan that
-- has just gained a member. The lock is taken only on the plan row of a membership that was just deleted.
--
-- NO LOOP, NO FAILURE WHEN A PLAN IS DELETED. Deleting a plan cascades to its member rows, which queues the
-- trigger once per row; at commit the plan row is already deleted, so the function's SELECT ... FOR UPDATE finds
-- nothing (FOUND is false) and it returns. This covers the DELETE route and mark-visited, which delete the plan
-- directly. When the function itself deletes the memberless plan, the cascade finds no member rows, so nothing
-- further is queued.
--
-- WHAT IS NOT ENFORCED. The database does NOT forbid inserting a plan row with no members: the route inserts the
-- plan and then its members in one transaction, and a check at insert time would break that order. The
-- "at least one member" rule for a create or an edit is the route's and the contract's (memberIds length 1 to 50);
-- the trigger covers only the deletion path, which no route performs.
--
-- INDEX. place_plan_members_member_idx ON (member_id). The primary key leads with plan_id, so it serves every
-- "members of this plan" read; the "plans of this member" filter (?who=) and the member-deletion cascade scan
-- need their own index leading with member_id. That is the only index added besides those the constraints create.
--
-- updated_at on place_plans has no trigger, matching place_visits, trips and trip_lines: the route's UPDATE sets
-- updated_at = NOW() itself.
--
-- ─── WHAT IS DELIBERATELY NOT STORED ─────────────────────────────────────────────────────────
--
-- NO "DONE", "VISITED", "PAST" OR STATUS COLUMN: whether a plan is past is a read-time rule against CURRENT_DATE
-- (today and the current month are NOT past), and a resolved plan is DELETED (marking it visited writes
-- place_visits and removes the plan). NO NOTES, NO TRIP LINK, NO USER COLUMN (plans are household data, like
-- visits; no userId is ever emitted). NO COUNT of planned places. NO CACHED MAP POSITION.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The down is NOT lossless: every plan and its members are discarded. They are the household's own entries and
-- cannot be rebuilt from anything. A plan already marked visited is gone by design; its visits stay in
-- place_visits and survive a down. No visit, ledger, trip or loyalty row is touched. Revert the application code
-- (page, map change, plan components, routes, store, registry entries, barrel line) first, so nothing queries the
-- missing tables. Then back up (BUILD.md section 9.3), to a path outside the repository, printing nothing:
--
--   \copy (SELECT p.id, p.place_kind, p.place_code, p.plan_date, p.plan_precision, (SELECT string_agg(m.display_name, ';' ORDER BY m.id) FROM place_plan_members pm JOIN household_members m ON m.id = pm.member_id WHERE pm.plan_id = p.id) AS members FROM place_plans p ORDER BY p.plan_date, p.id) TO '<a path outside the repo>/backup-place_plans.csv' CSV HEADER

-- ─── place_plans ─────────────────────────────────────────────────────────────────────────────
--
--   place_kind     — country, state or park.
--   place_code     — country: ISO 3166-1 alpha-2, upper case. state: USPS code (and DC), upper case. park: the
--                    National Park Service four-letter unit code, lower case. Shape checked, membership not.
--   plan_date      — the planned day; for a month plan the FIRST day of that month. 1900-01-01 to 2100-12-31.
--   plan_precision — 'day' (the person picked an exact day) or 'month' (they picked a month only). Never NULL:
--                    a plan always has a date; there is no "date unknown" plan.
CREATE TABLE place_plans (
  id              SERIAL PRIMARY KEY,
  place_kind      TEXT NOT NULL
                    CONSTRAINT place_plans_kind_check CHECK (place_kind IN ('country', 'state', 'park')),
  place_code      TEXT NOT NULL,
  plan_date       DATE NOT NULL
                    CONSTRAINT place_plans_date_range CHECK (plan_date BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
  plan_precision  TEXT NOT NULL
                    CONSTRAINT place_plans_precision_check CHECK (plan_precision IN ('day', 'month')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT place_plans_code_shape CHECK (
    CASE place_kind
      WHEN 'country' THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'state'   THEN place_code ~ '^[A-Z]{2}$'
      WHEN 'park'    THEN place_code ~ '^[a-z]{4}$'
      ELSE false
    END),
  CONSTRAINT place_plans_month_first_day CHECK (plan_precision = 'day' OR EXTRACT(DAY FROM plan_date) = 1),
  CONSTRAINT place_plans_place_date_key UNIQUE (place_kind, place_code, plan_date, plan_precision)
);

-- ─── place_plan_members ──────────────────────────────────────────────────────────────────────
--
--   plan_id    — ON DELETE CASCADE (invariant 6).
--   member_id  — ON DELETE CASCADE (invariants 6 and 7).
CREATE TABLE place_plan_members (
  plan_id    INTEGER NOT NULL REFERENCES place_plans(id) ON DELETE CASCADE,
  member_id  INTEGER NOT NULL REFERENCES household_members(id) ON DELETE CASCADE,
  CONSTRAINT place_plan_members_pkey PRIMARY KEY (plan_id, member_id)
);

-- Serves the ?who= filter and the member-deletion cascade; the primary key leads with plan_id and cannot.
CREATE INDEX place_plan_members_member_idx ON place_plan_members (member_id);

-- Invariant 7; the argument is in the header.
CREATE FUNCTION place_plan_members_drop_memberless() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  -- Lock the plan first (see the header): waits for a transaction that is adding a member, and finds nothing
  -- when the plan itself is being deleted (its row is already gone), which ends the cascade quietly.
  PERFORM 1 FROM place_plans WHERE id = OLD.plan_id FOR UPDATE;
  IF FOUND AND NOT EXISTS (SELECT 1 FROM place_plan_members WHERE plan_id = OLD.plan_id) THEN
    DELETE FROM place_plans WHERE id = OLD.plan_id;
  END IF;
  RETURN NULL;
END;
$$;

-- Deferred to commit, so a delete-then-insert that replaces a plan's members in one transaction keeps the plan.
CREATE CONSTRAINT TRIGGER place_plan_members_drop_memberless
  AFTER DELETE ON place_plan_members
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION place_plan_members_drop_memberless();

-- Down Migration
-- Drops the member table (its index, primary key and trigger go with it), then the function the trigger called,
-- then the plans table, in an order that works with data present: place_plan_members references place_plans, so
-- it goes first, and the function can only be dropped once its trigger is gone. Nothing on household_members,
-- place_visits or any other table is touched. NOT LOSSLESS: take the \copy backup in the header first, and revert
-- the application code before running this.

DROP TABLE place_plan_members;
DROP FUNCTION place_plan_members_drop_memberless();
DROP TABLE place_plans;
