-- Up Migration
-- Free-form places in planned visits (plan/tasks/PL2a-places-free-plans/SPEC.md Q1, Q3, Q4, Q14). Adds ONE nullable
-- column, place_plans.place_name, three CHECK constraints on it, and replaces the PL2 unique constraint
-- place_plans_place_date_key with a unique EXPRESSION index of the same name. Nothing else changes: the member table,
-- the memberless-plan trigger, place_plan_members_member_idx, place_visits and household_members are untouched, and
-- NO ROW IS SEEDED OR REWRITTEN (plans are the household's own itinerary and this repository is public).
--
-- CHANGE CLASS (BUILD.md section 9.2): ADDITIVE, with one WIDENING that is not breaking. The column is new and
-- nullable. The widened key admits more rows than before (a free-form plan and a catalog plan on one place and date
-- coexist; two free-form plans with different names coexist) and refuses none that was valid: every existing row has
-- place_name NULL, so its key value is exactly the PL2 value. Nothing is renamed or removed. The only consumer of the
-- old key by name is the store's ON CONFLICT ON CONSTRAINT place_plans_place_date_key clause, which stops working when the
-- constraint becomes an index; that is the implementer's to change in the same task, and it is why the name of the
-- key stays the same. The Up needs no CSV backup (no existing row is rewritten). The Down is NOT lossless; see the
-- end of this header.
--
-- ─── WHAT place_name MEANS ───────────────────────────────────────────────────────────────────
--
--   place_name IS NULL      — a CATALOG plan: (place_kind, place_code) is the place itself. Every row that existed
--                             before this migration, and every plan made from the list of countries, states and
--                             parks.
--   place_name IS NOT NULL  — a FREE-FORM plan: the person typed the name ("Kyoto", "Big Sur"), and
--                             (place_kind, place_code) is its PARENT, a catalog country or US state. The map pins at
--                             the parent, and marking the plan visited writes a visit for the PARENT; the typed
--                             name is never a visit and is discarded then. So NULL means "the place is the catalog
--                             entry", not "unknown name": there is no unnamed free-form plan.
--
-- ─── THE CHECKS (the database is the backstop, the contract is the stricter gate) ────────────
--
--   place_plans_name_parent_kind — a name only appears with kind country or state; a national park cannot be a
--                                  parent. place_plans_code_shape already makes the code two upper-case letters for
--                                  those kinds. Membership of the code in the catalog is the contract's, as for PL2.
--   place_plans_name_length      — char_length 1 to 60. char_length counts code points, not bytes and not UTF-16
--                                  units, so 60 two-byte letters pass and 61 are refused; the contract counts the
--                                  same way.
--   place_plans_name_check       — no leading or trailing space, no run of two spaces, no control character
--                                  ([[:cntrl:]]: tab, newline, carriage return and the rest of the C0 range, and DEL;
--                                  a NUL cannot be stored in text at all).
--
-- WHAT THE DATABASE DOES NOT CHECK. It does not check Unicode normal form (NFC), the format, private-use and
-- unassigned categories (Cf, Co, Cn), or non-ASCII whitespace such as the no-break space and the ideographic space.
-- Those are the contract's job (normalizePlanName in packages/contracts/placePlans.ts), which is the one function
-- every route, test and form shares; a hand-written row that passes these CHECKs but not the contract would be
-- refused when read back through PlanSchema.
--
-- ─── THE UNIQUENESS KEY (SPEC.md Q4) ─────────────────────────────────────────────────────────
--
-- ONE key, decided by the database so two concurrent creates can never both succeed, named place_plans_place_date_key
-- as before: UNIQUE (place_kind, place_code, plan_date, plan_precision, COALESCE(lower(place_name), '')).
--
--   WHY A SENTINEL AND NOT A PLAIN UNIQUE OVER THE NULLABLE COLUMN. A plain UNIQUE treats two NULLs as distinct, so
--   two identical catalog plans would both be accepted, which PL2 refused. COALESCE(..., '') gives every catalog
--   plan the same name key, so two catalog plans on one (kind, code, date, precision) collide as before. The
--   sentinel is safe because place_plans_name_length forbids an empty name, so no real name can equal it.
--   WHY lower(). "Kyoto", "kyoto" and "KYOTO" on one parent, date and precision are ONE plan; "Kyoto" and "Osaka"
--   are two. lower() is the whole case rule: it is not full Unicode case-folding, so "STRASSE" and the German
--   sharp-s spelling are two plans, which is accepted (SPEC.md non-goals). Spacing variants never reach the
--   database because the contract normalises them first.
--   WHY AN INDEX AND NOT A CONSTRAINT. A table constraint cannot contain an expression; a unique expression index
--   can. It still raises SQLSTATE 23505 on a duplicate, which the route maps to 400 as before. A day plan and a
--   month plan on one first-of-month date remain different rows (the precision is in the key).
--   WHAT BREAKS. INSERT ... ON CONFLICT ON CONSTRAINT place_plans_place_date_key stops working, because an
--   expression index is not a named constraint (the store must catch SQLSTATE 23505 or use a plain ON CONFLICT DO NOTHING).
--   The Down puts the PL2 constraint back.
--
-- ─── ORDER OF THE STATEMENTS ─────────────────────────────────────────────────────────────────
--
-- The column and its CHECKs go in first (every existing row has NULL, so the CHECKs pass at once). The old
-- constraint is dropped, then the index of the same name is created, so the name is free when it is needed. The index
-- creation over existing rows cannot fail: every row is a catalog plan with the name key '', and those were already
-- unique on the four PL2 columns. The migration runs in one transaction (node-pg-migrate's default), so no moment
-- exists with neither key in force.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The down is NOT lossless: it DELETES every free-form plan (a row with a non-NULL place_name) and its member rows,
-- because without the column a typed plan cannot be represented. Keeping them as catalog plans on the parent would
-- turn a typed plan into a different plan and could collide with an existing catalog plan, so loss with a backup is
-- the safer failure. Catalog plans, their members, visits and member colours are not touched. Revert the application
-- code (page, plan components, store, contract, planPins) first, so nothing selects or writes place_name. Then back
-- up (BUILD.md section 9.3), to a path outside the repository, printing nothing:
--
--   \copy (SELECT p.id, p.place_kind, p.place_code, p.place_name, p.plan_date, p.plan_precision, (SELECT string_agg(m.display_name, ';' ORDER BY m.id) FROM place_plan_members pm JOIN household_members m ON m.id = pm.member_id WHERE pm.plan_id = p.id) AS members FROM place_plans p WHERE p.place_name IS NOT NULL ORDER BY p.plan_date, p.id) TO '<a path outside the repo>/backup-place_plan_names.csv' CSV HEADER

ALTER TABLE place_plans ADD COLUMN place_name TEXT;

ALTER TABLE place_plans
  ADD CONSTRAINT place_plans_name_parent_kind
    CHECK (place_name IS NULL OR place_kind IN ('country', 'state')),
  ADD CONSTRAINT place_plans_name_length
    CHECK (place_name IS NULL OR char_length(place_name) BETWEEN 1 AND 60),
  ADD CONSTRAINT place_plans_name_check
    CHECK (place_name IS NULL
           OR (place_name = btrim(place_name, ' ')
               AND place_name !~ '  '
               AND place_name !~ '[[:cntrl:]]'));

ALTER TABLE place_plans DROP CONSTRAINT place_plans_place_date_key;

CREATE UNIQUE INDEX place_plans_place_date_key
  ON place_plans (place_kind, place_code, plan_date, plan_precision, (COALESCE(lower(place_name), '')));

-- Down Migration
-- Deletes the free-form plans (NOT LOSSLESS: take the \copy backup in the header first, and revert the application
-- code before running this), then drops the name index, the three CHECKs and the column, and puts the PL2 unique
-- constraint back under its PL2 name. Catalog plans and their members survive unchanged, so the restored constraint
-- cannot fail: every remaining row has a NULL name, and those were unique on the four PL2 columns.
--
-- The deferred memberless-plan trigger: deleting a plan cascades to its member rows and queues the trigger for
-- commit. An ALTER TABLE in the same transaction would then fail with "pending trigger events" on a busy table, so
-- the trigger is run now (SET CONSTRAINTS ... IMMEDIATE). It finds each plan already gone (its row is deleted, so the
-- function's SELECT ... FOR UPDATE finds nothing) and returns without effect.

DELETE FROM place_plans WHERE place_name IS NOT NULL;

SET CONSTRAINTS place_plan_members_drop_memberless IMMEDIATE;

DROP INDEX place_plans_place_date_key;

ALTER TABLE place_plans
  DROP CONSTRAINT place_plans_name_check,
  DROP CONSTRAINT place_plans_name_length,
  DROP CONSTRAINT place_plans_name_parent_kind;

ALTER TABLE place_plans DROP COLUMN place_name;

ALTER TABLE place_plans
  ADD CONSTRAINT place_plans_place_date_key UNIQUE (place_kind, place_code, plan_date, plan_precision);
