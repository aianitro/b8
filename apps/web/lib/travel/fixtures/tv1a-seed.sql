-- TV1a (plan/tasks/TV1-travel-unify/SPEC.md, "The conversion fixture (T6)", amendments A0a, A0d) — the fabricated old-model
-- world the conversion is checked against. Applied by block C to a database migrated up to 1794500000000_fare_watch (the
-- TV1a migration reverted), then the TV1a migration runs over it and blocks D to F and the conversion suite assert on the
-- result literally.
--
-- EVERYTHING IS FABRICATED. Members `ZQTV Ann`, `ZQTV Bob`, `ZQTV Cy`, `ZQTV Dee`; trips `ZQTV Spring`, `ZQTV Old`; account and ledger
-- rows `zqtv…`; the budget and the line estimate are small round numbers chosen for this file and mean nothing. No row
-- names a real person, place visit, trip or price.
--
-- ONE TRANSACTION, because the memberless-plan trigger of place_plans (PL2 A1) is DEFERRED: a plan inserted on its own,
-- outside a transaction, is checked at the end of its own statement and refused before its members exist.
--
-- ROWS ARE FOUND BY NAME, never by an id typed here, so the file means the same on any database that holds none of these
-- names. Plans are inserted one statement at a time in the order P1 to P6, so their ids ascend in that order (the
-- conversion orders plan items and decides the surviving fare watch by plan id).

BEGIN;

INSERT INTO household_members (display_name) VALUES ('ZQTV Ann'), ('ZQTV Bob'), ('ZQTV Cy'), ('ZQTV Dee');

-- WHY A FOURTH MEMBER. The spec's V3 is "Ann, country JP, year NULL" beside V1 "Ann, country JP, 2019", but place_visits is
-- UNIQUE (member_id, place_kind, place_code): one member holds one visit per place, so that pair cannot be stored and the
-- seed would fail on V3. V3 is therefore Dee's, which keeps what V3 and V4 exist to prove (two members with an unknown
-- year are combined onto one undated item, apart from the 2019 item) and changes one expected line of block D, from
-- `country:JP::-:-:false:ZQTV Ann,ZQTV Cy` to `country:JP::-:-:false:ZQTV Cy,ZQTV Dee`. Raised for a spec amendment in
-- the task's EVIDENCE.md; no other expected value moves.
--
-- place_visits V1 to V9. V7's year is the database's current year (it must convert with went = TRUE); V8 is an orphan
-- (country ZZ is in no catalog); V9 (A0d) is a visit from before 2000 that must keep its year.
INSERT INTO place_visits (member_id, place_kind, place_code, first_year)
SELECT m.id, v.kind, v.code, v.year
  FROM (VALUES
          ('ZQTV Ann', 'country', 'JP', 2019::smallint),
          ('ZQTV Bob', 'country', 'JP', 2019::smallint),
          ('ZQTV Dee', 'country', 'JP', NULL),
          ('ZQTV Cy',  'country', 'JP', NULL),
          ('ZQTV Ann', 'state',   'TX', 2023::smallint),
          ('ZQTV Bob', 'park',    'yell', 2021::smallint),
          ('ZQTV Cy',  'country', 'FR', EXTRACT(YEAR FROM CURRENT_DATE)::smallint),
          ('ZQTV Ann', 'country', 'ZZ', 2020::smallint),
          ('ZQTV Bob', 'country', 'GB', 1984::smallint)
       ) AS v(member, kind, code, year)
  JOIN household_members m ON m.display_name = v.member;

-- The two trips. Spring has a budget, one hotel line, one linked charge and one dismissal; Old has none of them.
INSERT INTO trips (name, precision, start_text, end_text, budget) VALUES ('ZQTV Spring', 'day', '2099-06-08', '2099-06-14', 100);
INSERT INTO trips (name, precision, start_text, end_text) VALUES ('ZQTV Old', 'month', '2024-03', '2024-03');

INSERT INTO trip_lines (trip_id, kind, label, estimate)
SELECT id, 'hotel', 'ZQTV Hotel', 50 FROM trips WHERE name = 'ZQTV Spring';

INSERT INTO accounts (id, name, type, track_transactions) VALUES ('zqtv_acct', 'ZQTV Card', 'credit', TRUE);
INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category)
VALUES ('zqtv-charge', 'zqtv_acct', DATE '2099-06-09', 20, 'ZQTV POS', 'ZQTV Inn', 'Travel'),
       ('zqtv-dismissed', 'zqtv_acct', DATE '2099-06-10', 10, 'ZQTV POS', 'ZQTV Cafe', 'Travel');

INSERT INTO trip_charges (trip_id, line_id, transaction_id)
SELECT tr.id, l.id, t.id
  FROM trips tr JOIN trip_lines l ON l.trip_id = tr.id, transactions t
 WHERE tr.name = 'ZQTV Spring' AND t.plaid_transaction_id = 'zqtv-charge';

INSERT INTO trip_dismissals (trip_id, transaction_id)
SELECT tr.id, t.id FROM trips tr, transactions t
 WHERE tr.name = 'ZQTV Spring' AND t.plaid_transaction_id = 'zqtv-dismissed';

-- place_plans P1 to P6, each followed by its members. P2 and P3 are linked to Spring; P5 is a past unlinked plan nobody
-- answered (A0a: it converts to a pending "Did you go?" item); P6 is an orphan.
INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision) VALUES ('country', 'IT', DATE '2099-05-01', 'month');
INSERT INTO place_plan_members (plan_id, member_id)
SELECT (SELECT max(id) FROM place_plans), id FROM household_members WHERE display_name IN ('ZQTV Ann', 'ZQTV Bob');

INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision, trip_id)
SELECT 'state', 'CA', DATE '2099-06-10', 'day', id FROM trips WHERE name = 'ZQTV Spring';
INSERT INTO place_plan_members (plan_id, member_id)
SELECT (SELECT max(id) FROM place_plans), id FROM household_members WHERE display_name = 'ZQTV Cy';

INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision, trip_id)
SELECT 'country', 'MX', DATE '2099-06-10', 'day', id FROM trips WHERE name = 'ZQTV Spring';
INSERT INTO place_plan_members (plan_id, member_id)
SELECT (SELECT max(id) FROM place_plans), id FROM household_members WHERE display_name = 'ZQTV Ann';

INSERT INTO place_plans (place_kind, place_code, place_name, plan_date, plan_precision) VALUES ('country', 'JP', 'Kyoto', DATE '2099-07-01', 'day');
INSERT INTO place_plan_members (plan_id, member_id)
SELECT (SELECT max(id) FROM place_plans), id FROM household_members WHERE display_name = 'ZQTV Bob';

INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision) VALUES ('country', 'DE', DATE '2020-03-01', 'day');
INSERT INTO place_plan_members (plan_id, member_id)
SELECT (SELECT max(id) FROM place_plans), id FROM household_members WHERE display_name = 'ZQTV Bob';

INSERT INTO place_plans (place_kind, place_code, plan_date, plan_precision) VALUES ('country', 'ZZ', DATE '2099-08-01', 'day');
INSERT INTO place_plan_members (plan_id, member_id)
SELECT (SELECT max(id) FROM place_plans), id FROM household_members WHERE display_name = 'ZQTV Ann';

-- Fare watches W1 to W4 on P1 to P4. W2 and W3 sit on the two plans linked to Spring: the lower plan id (W2) survives
-- with the union of both destination lists and its own nights; W3 keeps trip_id NULL.
INSERT INTO plan_fare_watches (plan_id, destinations, nights)
SELECT p.id, w.destinations, w.nights
  FROM (VALUES
          ('country', 'IT', NULL, ARRAY['FCO'], 5),
          ('state',   'CA', NULL, ARRAY['HND'], 7),
          ('country', 'MX', NULL, ARRAY['HND', 'NRT'], 9),
          ('country', 'JP', 'Kyoto', ARRAY['NRT'], 5)
       ) AS w(kind, code, name, destinations, nights)
  JOIN place_plans p
    ON p.place_kind = w.kind AND p.place_code = w.code AND p.place_name IS NOT DISTINCT FROM w.name
   AND p.plan_date > DATE '2090-01-01';

COMMIT;
