-- TV1d fixture (plan/tasks/TV1-travel-unify/SPEC-TV1d.md, "The TV1d fixture"). Applied by acceptance block C to a
-- scratch database migrated through TV1c with TV1d reverted, so the five old tables exist and can be backed up,
-- dropped and restored. Every row is found by name, and everything is fabricated: the members are `ZQTV Ann` and
-- `ZQTV Bob`, the trip `ZQTV Trip`, places from the public catalogs, a round budget, estimate and fare price.
--
-- Expected counts: place_visits 3, place_plans 2, place_plan_members 3, trip_conversion_origins 1,
-- trip_fare_watch_origins 1 (the block's CSV line counts are these plus one header line each).
--
-- One transaction, so a half-applied fixture never stays behind. The memberless-plan trigger is deferred and fires
-- only on a member row's DELETE, so inserting each plan before its members is safe.

BEGIN;

INSERT INTO household_members (display_name) VALUES ('ZQTV Ann'), ('ZQTV Bob');

INSERT INTO place_visits (member_id, place_kind, place_code, first_year) VALUES
  ((SELECT id FROM household_members WHERE display_name = 'ZQTV Ann'), 'country', 'JP', 2019),
  ((SELECT id FROM household_members WHERE display_name = 'ZQTV Ann'), 'state', 'TX', NULL),
  ((SELECT id FROM household_members WHERE display_name = 'ZQTV Bob'), 'park', 'yell', 2021);

-- The trip first: plan P2 links to it.
INSERT INTO trips (name, precision, start_text, end_text, budget)
  VALUES ('ZQTV Trip', 'day', '2099-07-01', '2099-07-05', 500);
INSERT INTO trip_lines (trip_id, kind, label, estimate)
  VALUES ((SELECT id FROM trips WHERE name = 'ZQTV Trip'), 'hotel', 'ZQTV Hotel', 200);
INSERT INTO trip_places (trip_id, place_kind, place_code)
  VALUES ((SELECT id FROM trips WHERE name = 'ZQTV Trip'), 'country', 'JP');
INSERT INTO trip_members (trip_id, member_id)
  VALUES ((SELECT id FROM trips WHERE name = 'ZQTV Trip'), (SELECT id FROM household_members WHERE display_name = 'ZQTV Ann'));

-- P1: country IT, the month of May 2099, members Ann and Bob, no trip.
INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision)
  VALUES ('country', 'IT', DATE '2099-05-01', 'month');
-- P2: country JP with the typed name Kyoto, the exact day 2099-07-01, member Bob, linked to the trip.
INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision, place_name, trip_id)
  VALUES ('country', 'JP', DATE '2099-07-01', 'day', 'Kyoto', (SELECT id FROM trips WHERE name = 'ZQTV Trip'));
INSERT INTO place_plan_members (plan_id, member_id) VALUES
  ((SELECT id FROM place_plans WHERE place_code = 'IT' AND plan_date = DATE '2099-05-01'), (SELECT id FROM household_members WHERE display_name = 'ZQTV Ann')),
  ((SELECT id FROM place_plans WHERE place_code = 'IT' AND plan_date = DATE '2099-05-01'), (SELECT id FROM household_members WHERE display_name = 'ZQTV Bob')),
  ((SELECT id FROM place_plans WHERE place_name = 'Kyoto'), (SELECT id FROM household_members WHERE display_name = 'ZQTV Bob'));

-- The trip's fare watch, one ok check, one open deal and one notice of it (user id 1; the column has no foreign key).
INSERT INTO trip_fare_watches (trip_id, destinations, nights)
  VALUES ((SELECT id FROM trips WHERE name = 'ZQTV Trip'), '{HND}', 7);
INSERT INTO fare_checks (trip_id, search_key, outbound_date, return_date, adults, departure_ids, arrival_ids, checked_on, status, price)
  VALUES ((SELECT id FROM trips WHERE name = 'ZQTV Trip'), 'zqtv-key', DATE '2099-07-01', DATE '2099-07-08', 1, 'ATL', 'HND',
          DATE '2099-01-01', 'ok', 400);
INSERT INTO fare_deals (trip_id, kind, search_key, check_id, price)
  VALUES ((SELECT id FROM trips WHERE name = 'ZQTV Trip'), 'target', 'zqtv-key',
          (SELECT id FROM fare_checks WHERE search_key = 'zqtv-key'), 400);
INSERT INTO fare_deal_notices (deal_id, user_id)
  VALUES ((SELECT id FROM fare_deals WHERE search_key = 'zqtv-key'), 1);

-- Provenance: the trip came from a visit (TV1a), and its watch from plan P1 (TV1c).
INSERT INTO trip_conversion_origins (trip_id, source)
  VALUES ((SELECT id FROM trips WHERE name = 'ZQTV Trip'), 'visit');
INSERT INTO trip_fare_watch_origins (trip_id, plan_id)
  VALUES ((SELECT id FROM trips WHERE name = 'ZQTV Trip'),
          (SELECT id FROM place_plans WHERE place_code = 'IT' AND plan_date = DATE '2099-05-01'));

COMMIT;
