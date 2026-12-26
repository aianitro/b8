-- TV1c (plan/tasks/TV1-travel-unify/SPEC-TV1c.md, acceptance #5, block C) — the fare rows the re-key must leave
-- unchanged, read at the TV1a state (BEFORE the TV1c migration), restricted to the watches TV1a mapped to an item
-- (`plan_fare_watches.trip_id IS NOT NULL`): the rows the Up keeps. `tv1c-checksums-after.sql` prints the SAME labelled
-- lines at the TV1c state over every row; block C diffs the two files, and an empty diff proves the Up rewrote no
-- surviving check, deal, notice, watch, setting or counter (only the owner key changed, and it is compared as the item).
--
-- One line per label: the md5 of the text of the rows in a fixed order (by id, or by the primary key), or `empty`.
-- Every column is NAMED, never `t.*`: the TV1c Down re-adds `plan_id` LAST in column order (CONTRACT.md TV1c deviation
-- 3), so a whole-row text would differ after a down and up although no value did. NULLs are spelled `<null>` so a NULL
-- and an empty text cannot hash alike.
--   checks       every fare_checks column except the owner key (plan_id before, trip_id after)
--   check-owner  each check's id with the item it belongs to (via its watch before, its own trip_id after)
--   deals        every fare_deals column except the owner key
--   deal-owner   each deal's id with its item
--   notices      every fare_deal_notices column, for the kept deals
--   watches      item id, destinations, nights, target price, created_at, updated_at
--   settings     fare_settings
--   usage        fare_search_usage

SELECT 'checks ' || COALESCE(md5(string_agg(concat_ws(',', COALESCE(c.id::text, '<null>'), COALESCE(c.search_key::text, '<null>'), COALESCE(c.outbound_date::text, '<null>'), COALESCE(c.return_date::text, '<null>'), COALESCE(c.adults::text, '<null>'), COALESCE(c.departure_ids::text, '<null>'), COALESCE(c.arrival_ids::text, '<null>'), COALESCE(c.checked_at::text, '<null>'), COALESCE(c.checked_on::text, '<null>'), COALESCE(c.status::text, '<null>'), COALESCE(c.failure::text, '<null>'), COALESCE(c.price::text, '<null>'), COALESCE(c.airlines::text, '<null>'), COALESCE(c.stops::text, '<null>'), COALESCE(c.price_level::text, '<null>'), COALESCE(c.typical_low::text, '<null>'), COALESCE(c.typical_high::text, '<null>')), '|' ORDER BY c.id)), 'empty')
  FROM fare_checks c JOIN plan_fare_watches w ON w.plan_id = c.plan_id WHERE w.trip_id IS NOT NULL;
SELECT 'check-owner ' || COALESCE(md5(string_agg(concat_ws(',', c.id, w.trip_id), '|' ORDER BY c.id)), 'empty')
  FROM fare_checks c JOIN plan_fare_watches w ON w.plan_id = c.plan_id WHERE w.trip_id IS NOT NULL;
SELECT 'deals ' || COALESCE(md5(string_agg(concat_ws(',', COALESCE(d.id::text, '<null>'), COALESCE(d.kind::text, '<null>'), COALESCE(d.search_key::text, '<null>'), COALESCE(d.check_id::text, '<null>'), COALESCE(d.price::text, '<null>'), COALESCE(d.opened_at::text, '<null>'), COALESCE(d.closed_at::text, '<null>')), '|' ORDER BY d.id)), 'empty')
  FROM fare_deals d JOIN plan_fare_watches w ON w.plan_id = d.plan_id WHERE w.trip_id IS NOT NULL;
SELECT 'deal-owner ' || COALESCE(md5(string_agg(concat_ws(',', d.id, w.trip_id), '|' ORDER BY d.id)), 'empty')
  FROM fare_deals d JOIN plan_fare_watches w ON w.plan_id = d.plan_id WHERE w.trip_id IS NOT NULL;
SELECT 'notices ' || COALESCE(md5(string_agg(concat_ws(',', n.deal_id, n.user_id, n.notified_at), '|' ORDER BY n.deal_id, n.user_id)), 'empty')
  FROM fare_deal_notices n JOIN fare_deals d ON d.id = n.deal_id JOIN plan_fare_watches w ON w.plan_id = d.plan_id WHERE w.trip_id IS NOT NULL;
SELECT 'watches ' || COALESCE(md5(string_agg(concat_ws(',', w.trip_id, w.destinations, w.nights, COALESCE(w.target_price::text, '<null>'), w.created_at, w.updated_at), '|' ORDER BY w.trip_id)), 'empty')
  FROM plan_fare_watches w WHERE w.trip_id IS NOT NULL;
SELECT 'settings ' || COALESCE(md5(string_agg(concat_ws(',', s.singleton, s.home_airports), '|' ORDER BY s.singleton)), 'empty')
  FROM fare_settings s;
SELECT 'usage ' || COALESCE(md5(string_agg(concat_ws(',', u.month, u.used), '|' ORDER BY u.month)), 'empty')
  FROM fare_search_usage u;
