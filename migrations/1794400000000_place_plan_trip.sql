-- Up Migration
-- Link a planned visit to a trip (plan/tasks/PL2b-places-plan-trip/SPEC.md Q1, Q8). Adds ONE nullable column,
-- place_plans.trip_id, a foreign key to trips(id) named place_plans_trip_id_fkey with ON DELETE SET NULL, and a partial
-- index place_plans_trip_idx. Nothing else changes: the unique key place_plans_place_date_key, the member table, the
-- memberless-plan trigger, place_visits and the trips table are untouched, and NO ROW IS SEEDED OR REWRITTEN (plans are
-- the household's own itinerary and this repository is public).
--
-- CHANGE CLASS (BUILD.md section 9.2): ADDITIVE. The column is new and nullable, every existing row gets NULL, and
-- no existing request or response changes meaning. One side effect on a neighbour, stated because it is the point of
-- the foreign key: deleting a trips row now sets trip_id to NULL on the plans that pointed at it. It does not make the
-- DELETE fail and does not change what the trips DELETE route answers. The Up needs no CSV backup (no existing row is
-- rewritten). The Down is NOT lossless in one respect; see the end of this header.
--
-- ─── WHAT trip_id MEANS ──────────────────────────────────────────────────────────────────────
--
--   trip_id IS NULL      — the plan is NOT linked to a trip. Every row that existed before this migration, and every
--                          plan whose trip was deleted or whose link was cleared. NULL means "unlinked", not "unknown".
--   trip_id IS NOT NULL  — the plan is linked to that one trip. A plan has at most one trip (a column is the whole
--                          relation); a trip has many plans. The plan keeps its own date: the trip's period never
--                          changes the plan and the plan's date never changes the trip.
--
-- The trip's NAME is never copied into place_plans; it is joined at read time, so a renamed trip shows its new name on
-- every linked plan.
--
-- ─── WHY ON DELETE SET NULL ──────────────────────────────────────────────────────────────────
--
-- A plan is the household's intent to visit a place; the trip is only a grouping. Deleting a trip must not delete
-- plans (CASCADE would) and must not refuse (RESTRICT / NO ACTION would turn a trip delete into an error for a reason
-- the trips page knows nothing about). SET NULL keeps the plan and clears only the link. The trips DELETE route is
-- not edited; it gains this effect from the foreign key alone.
--
-- ─── WHY THE LINK IS NOT IN THE UNIQUE KEY ───────────────────────────────────────────────────
--
-- place_plans_place_date_key is unchanged. Two plans on one place, date, precision and name collide whether or not
-- they point at different trips, so a link can never be used to create a duplicate.
--
-- ─── WHY THE INDEX IS PARTIAL ────────────────────────────────────────────────────────────────
--
-- place_plans_trip_idx serves the trip page ("the plans linked to this trip") and the SET NULL cascade from a trip
-- delete (without it a trip delete scans every plan). Most plans are unlinked and are never looked up by trip, so the
-- index covers only WHERE trip_id IS NOT NULL.
--
-- ─── WHAT THE DATABASE DOES NOT CHECK ────────────────────────────────────────────────────────
--
-- "Ended trip" (a trip whose last day is before today) and "past plan" are NOT constraints: a CHECK reading
-- CURRENT_DATE is not immutable and can break a restore. They are the route's rules, judged against the database's
-- CURRENT_DATE inside the transaction of the write they guard.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The down is NOT lossless in one respect: it DISCARDS every plan-to-trip link. Plans, their members, visits and the
-- trips themselves are never touched. Revert the application code (page, plan components, TripPlaces, store,
-- contract, the link route) first, so nothing selects or writes trip_id. Then back up (BUILD.md section 9.3), to a
-- path outside the repository, printing nothing:
--
--   \copy (SELECT p.id, p.place_kind, p.place_code, p.place_name, p.plan_date, p.plan_precision, p.trip_id, t.name AS trip_name FROM place_plans p JOIN trips t ON t.id = p.trip_id ORDER BY p.plan_date, p.id) TO '<a path outside the repo>/backup-place_plan_trip.csv' CSV HEADER
--
-- After a Down and a later Up the links can be re-created by hand from that file by plan id; no code does it.

ALTER TABLE place_plans
  ADD COLUMN trip_id INTEGER
    CONSTRAINT place_plans_trip_id_fkey REFERENCES trips(id) ON DELETE SET NULL;

CREATE INDEX place_plans_trip_idx ON place_plans (trip_id) WHERE trip_id IS NOT NULL;

-- Down Migration
-- Drops the index, the foreign key and the column, in that order. Discards the links only (take the \copy backup in
-- the header first, and revert the application code before running this). No plan, member, visit or trip row is
-- touched, and no deferred trigger is queued, so the ALTER cannot hit "pending trigger events". Dropping the column
-- would drop the constraint and the index with it; they are named explicitly so the Down reads as the Up reversed.

DROP INDEX place_plans_trip_idx;

ALTER TABLE place_plans DROP CONSTRAINT place_plans_trip_id_fkey;

ALTER TABLE place_plans DROP COLUMN trip_id;
