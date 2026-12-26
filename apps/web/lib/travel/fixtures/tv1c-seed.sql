-- TV1c (plan/tasks/TV1-travel-unify/SPEC-TV1c.md, "The conversion fixture (T6)") — the fabricated fare-watch world the
-- re-key is checked against. Applied by block C AFTER `tv1a-seed.sql`, to a database migrated up to
-- 1794500000000_fare_watch (TV1a and TV1c both reverted). Then the TV1a migration maps each watch to its item, and the
-- TV1c migration re-keys the watches by item and deletes the two unmapped ones; blocks D to F and the conversion suite
-- (`app/api/v1/trips/tripFareConversion.test.ts`) assert on the result literally.
--
-- EVERYTHING IS FABRICATED. The members are tv1a-seed's `ZQTV Ann`, `ZQTV Bob` and `ZQTV Cy`; the airports are the
-- contract's own example codes; the search keys of fabricated past checks are made up; every price and target is a small
-- round number chosen for this file and means nothing. No row names a real person, trip, itinerary or fare.
--
-- ONE TRANSACTION, because the memberless-plan trigger of place_plans (PL2 A1) is DEFERRED: a plan inserted on its own,
-- outside a transaction, is checked at the end of its own statement and refused before its members exist.
--
-- ROWS ARE FOUND BY NAME (members by display name, plans by place and date), never by an id typed here. Plans P7 and P8
-- are inserted after tv1a-seed's P1 to P6, so their ids ascend in that order.
--
-- DATES. P7, P8 and the keys of the checks that must stay CURRENT (W6, W7) are built in SQL from CURRENT_DATE, in the
-- 'YYYY-MM-DD' text the contract's planner writes, so the item-based planner reproduces them byte for byte on the day
-- the suite runs (lineage, SPEC-TV1c.md Q8). Their checks are dated a few days back so the daily step finds them due.
--
-- WHAT IT ADDS, as listed in the spec: home airports {ATL,JFK}; plan P7 (PT, a day 40 days out, Ann and Bob) with watch
-- W6 ({LIS}, 7 nights), two ok checks on one key and an open new-low deal D6 on the newer; plan P8 (ES, the month of the
-- day 60 days out, Cy) with watch W7 ({MAD}, 7 nights) and one ok check on its 14th; watch W8 on the past plan P5
-- (Germany) with one ok check and an open target deal D8; watch W5 on the orphan plan P6 with one check and an open
-- target deal D5; one ok check each on W2 and W3 with open deals D2 (target) and D3 (new low); and one notice per deal
-- for user id 1 (fare_deal_notices has no user foreign key).

BEGIN;

INSERT INTO fare_settings (singleton, home_airports) VALUES (TRUE, '{ATL,JFK}')
ON CONFLICT (singleton) DO UPDATE SET home_airports = EXCLUDED.home_airports;

-- P7 and P8, each followed by its members.
INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision) VALUES ('country', 'PT', CURRENT_DATE + 40, 'day');
INSERT INTO place_plan_members (plan_id, member_id)
SELECT (SELECT max(id) FROM place_plans), id FROM household_members WHERE display_name IN ('ZQTV Ann', 'ZQTV Bob');

INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision)
VALUES ('country', 'ES', date_trunc('month', CURRENT_DATE + 60)::date, 'month');
INSERT INTO place_plan_members (plan_id, member_id)
SELECT (SELECT max(id) FROM place_plans), id FROM household_members WHERE display_name = 'ZQTV Cy';

-- Watches W5 to W8, found by their plans: W5 on the orphan P6 (ZZ), W6 on P7 (PT), W7 on P8 (ES), W8 on the past P5 (DE).
INSERT INTO plan_fare_watches (plan_id, destinations, nights)
SELECT p.id, w.destinations, 7
  FROM (VALUES ('ZZ', ARRAY['FCO']), ('PT', ARRAY['LIS']), ('ES', ARRAY['MAD']), ('DE', ARRAY['BER'])) AS w(code, destinations)
  JOIN place_plans p ON p.place_kind = 'country' AND p.place_code = w.code AND p.place_name IS NULL;

-- W6: an older and a newer ok check on the one current key of P7 (Ann and Bob: 2 adults), different prices.
INSERT INTO fare_checks (plan_id, search_key, outbound_date, return_date, adults, departure_ids, arrival_ids,
                         checked_at, checked_on, status, price, airlines, stops)
SELECT p.id,
       to_char(CURRENT_DATE + 40, 'YYYY-MM-DD') || '|' || to_char(CURRENT_DATE + 47, 'YYYY-MM-DD') || '|2|ATL,JFK|LIS',
       CURRENT_DATE + 40, CURRENT_DATE + 47, 2, 'ATL,JFK', 'LIS',
       NOW() - make_interval(days => c.ago), CURRENT_DATE - c.ago, 'ok', c.price, 'ZQTV Air', 0
  FROM place_plans p, (VALUES (10, 600), (5, 500)) AS c(ago, price)
 WHERE p.place_kind = 'country' AND p.place_code = 'PT'
 ORDER BY c.ago DESC;

-- W7: one ok check on the 14th of P8's month (Cy: 1 adult).
INSERT INTO fare_checks (plan_id, search_key, outbound_date, return_date, adults, departure_ids, arrival_ids,
                         checked_at, checked_on, status, price)
SELECT p.id,
       to_char(p.plan_date + 13, 'YYYY-MM-DD') || '|' || to_char(p.plan_date + 20, 'YYYY-MM-DD') || '|1|ATL,JFK|MAD',
       p.plan_date + 13, p.plan_date + 20, 1, 'ATL,JFK', 'MAD',
       NOW() - interval '5 days', CURRENT_DATE - 5, 'ok', 400
  FROM place_plans p
 WHERE p.place_kind = 'country' AND p.place_code = 'ES';

-- One ok check each on W8 (DE), W5 (ZZ), W2 (CA) and W3 (MX), with fabricated keys and dates.
INSERT INTO fare_checks (plan_id, search_key, outbound_date, return_date, adults, departure_ids, arrival_ids,
                         checked_at, checked_on, status, price)
SELECT p.id, c.k, c.o::date, c.r::date, 1, 'ATL,JFK', c.a, NOW() - interval '30 days', CURRENT_DATE - 30, 'ok', c.price
  FROM (VALUES
          ('DE', '2020-03-01|2020-03-08|1|ATL,JFK|BER', '2020-03-01', '2020-03-08', 'BER', 300),
          ('ZZ', '2099-08-01|2099-08-08|1|ATL,JFK|FCO', '2099-08-01', '2099-08-08', 'FCO', 300),
          ('CA', '2099-06-10|2099-06-17|1|ATL,JFK|HND', '2099-06-10', '2099-06-17', 'HND', 700),
          ('MX', '2099-06-10|2099-06-19|1|ATL,JFK|HND,NRT', '2099-06-10', '2099-06-19', 'HND,NRT', 700)
       ) AS c(code, k, o, r, a, price)
  JOIN place_plans p ON p.place_code = c.code AND p.place_name IS NULL;

-- The open deals: D6 (new low) on W6's newer check; D8 and D5 (target), D2 (target) and D3 (new low) on the one check
-- of their watch. Each carries its check's price and key, as the daily step writes them.
INSERT INTO fare_deals (plan_id, kind, search_key, check_id, price)
SELECT c.plan_id, d.kind, c.search_key, c.id, c.price
  FROM (VALUES ('PT', 'new_low'), ('DE', 'target'), ('ZZ', 'target'), ('CA', 'target'), ('MX', 'new_low')) AS d(code, kind)
  JOIN place_plans p ON p.place_code = d.code AND p.place_name IS NULL
  JOIN LATERAL (SELECT * FROM fare_checks fc WHERE fc.plan_id = p.id ORDER BY fc.checked_at DESC, fc.id DESC LIMIT 1) c ON TRUE
 ORDER BY p.id;

INSERT INTO fare_deal_notices (deal_id, user_id) SELECT id, 1 FROM fare_deals;

COMMIT;
