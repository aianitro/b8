-- TV1a (plan/tasks/TV1-travel-unify/SPEC.md, acceptance #6, block C) — the checksums the conversion must leave unchanged.
--
-- One line per table: the table's name, then the md5 of the text of every row in a fixed order (by id, or by the primary
-- key where there is no id), or `empty` when the table holds no row (md5 of no rows is NULL, and an empty line would
-- read like a failure). Block C runs this file on the fixture database BEFORE the TV1a migration and again AFTER it and
-- diffs the two outputs; an empty diff proves the migration wrote no old row, no money column, no line, no charge and no
-- dismissal.
--
-- Two tables are read through a column list rather than whole rows, because the migration is ALLOWED to change them:
--   plan_fare_watches — every column except trip_id (new) and destinations (the merged watch's union, SPEC.md Q12).
--   trips             — the seeded trips' own columns id, name, note, precision, start_text, end_text, budget only (the
--                       migration widens the table and inserts converted items, neither of which is a change to them).
-- Every other column of every other table is in the row text, so an added trigger or a stray UPDATE shows up here.

SELECT 'place_visits ' || COALESCE(md5(string_agg(t::text, '|' ORDER BY t.id)), 'empty') FROM place_visits t;
SELECT 'place_plans ' || COALESCE(md5(string_agg(t::text, '|' ORDER BY t.id)), 'empty') FROM place_plans t;
SELECT 'place_plan_members ' || COALESCE(md5(string_agg(t::text, '|' ORDER BY t.plan_id, t.member_id)), 'empty') FROM place_plan_members t;
SELECT 'trip_lines ' || COALESCE(md5(string_agg(t::text, '|' ORDER BY t.id)), 'empty') FROM trip_lines t;
SELECT 'trip_charges ' || COALESCE(md5(string_agg(t::text, '|' ORDER BY t.id)), 'empty') FROM trip_charges t;
SELECT 'trip_dismissals ' || COALESCE(md5(string_agg(t::text, '|' ORDER BY t.trip_id, t.transaction_id)), 'empty') FROM trip_dismissals t;
SELECT 'fare_checks ' || COALESCE(md5(string_agg(t::text, '|' ORDER BY t.id)), 'empty') FROM fare_checks t;
SELECT 'fare_deals ' || COALESCE(md5(string_agg(t::text, '|' ORDER BY t.id)), 'empty') FROM fare_deals t;
SELECT 'fare_deal_notices ' || COALESCE(md5(string_agg(t::text, '|' ORDER BY t.deal_id, t.user_id)), 'empty') FROM fare_deal_notices t;
SELECT 'fare_settings ' || COALESCE(md5(string_agg(t::text, '|' ORDER BY t.singleton)), 'empty') FROM fare_settings t;
SELECT 'fare_search_usage ' || COALESCE(md5(string_agg(t::text, '|' ORDER BY t.month)), 'empty') FROM fare_search_usage t;
SELECT 'plan_fare_watches ' || COALESCE(md5(string_agg(
         concat_ws(',', w.plan_id, w.nights, w.target_price, w.created_at, w.updated_at), '|' ORDER BY w.plan_id)), 'empty')
  FROM plan_fare_watches w;
SELECT 'trips ' || COALESCE(md5(string_agg(
         concat_ws(',', t.id, t.name, COALESCE(t.note, '<null>'), t.precision, t.start_text, t.end_text, COALESCE(t.budget::text, '<null>')),
         '|' ORDER BY t.id)), 'empty')
  FROM trips t
 WHERE t.name IN ('ZQTV Spring', 'ZQTV Old');
