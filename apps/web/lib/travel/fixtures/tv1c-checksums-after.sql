-- TV1c (plan/tasks/TV1-travel-unify/SPEC-TV1c.md, acceptance #5, block C) — the same labelled lines as
-- `tv1c-checksums-before.sql`, read at the TV1c state over EVERY row (the Up has already deleted the unmapped watches
-- with their checks, deals and notices). See that file for what each line covers and why the columns are named.

SELECT 'checks ' || COALESCE(md5(string_agg(concat_ws(',', COALESCE(c.id::text, '<null>'), COALESCE(c.search_key::text, '<null>'), COALESCE(c.outbound_date::text, '<null>'), COALESCE(c.return_date::text, '<null>'), COALESCE(c.adults::text, '<null>'), COALESCE(c.departure_ids::text, '<null>'), COALESCE(c.arrival_ids::text, '<null>'), COALESCE(c.checked_at::text, '<null>'), COALESCE(c.checked_on::text, '<null>'), COALESCE(c.status::text, '<null>'), COALESCE(c.failure::text, '<null>'), COALESCE(c.price::text, '<null>'), COALESCE(c.airlines::text, '<null>'), COALESCE(c.stops::text, '<null>'), COALESCE(c.price_level::text, '<null>'), COALESCE(c.typical_low::text, '<null>'), COALESCE(c.typical_high::text, '<null>')), '|' ORDER BY c.id)), 'empty')
  FROM fare_checks c;
SELECT 'check-owner ' || COALESCE(md5(string_agg(concat_ws(',', c.id, c.trip_id), '|' ORDER BY c.id)), 'empty')
  FROM fare_checks c;
SELECT 'deals ' || COALESCE(md5(string_agg(concat_ws(',', COALESCE(d.id::text, '<null>'), COALESCE(d.kind::text, '<null>'), COALESCE(d.search_key::text, '<null>'), COALESCE(d.check_id::text, '<null>'), COALESCE(d.price::text, '<null>'), COALESCE(d.opened_at::text, '<null>'), COALESCE(d.closed_at::text, '<null>')), '|' ORDER BY d.id)), 'empty')
  FROM fare_deals d;
SELECT 'deal-owner ' || COALESCE(md5(string_agg(concat_ws(',', d.id, d.trip_id), '|' ORDER BY d.id)), 'empty')
  FROM fare_deals d;
SELECT 'notices ' || COALESCE(md5(string_agg(concat_ws(',', n.deal_id, n.user_id, n.notified_at), '|' ORDER BY n.deal_id, n.user_id)), 'empty')
  FROM fare_deal_notices n;
SELECT 'watches ' || COALESCE(md5(string_agg(concat_ws(',', w.trip_id, w.destinations, w.nights, COALESCE(w.target_price::text, '<null>'), w.created_at, w.updated_at), '|' ORDER BY w.trip_id)), 'empty')
  FROM trip_fare_watches w;
SELECT 'settings ' || COALESCE(md5(string_agg(concat_ws(',', s.singleton, s.home_airports), '|' ORDER BY s.singleton)), 'empty')
  FROM fare_settings s;
SELECT 'usage ' || COALESCE(md5(string_agg(concat_ws(',', u.month, u.used), '|' ORDER BY u.month)), 'empty')
  FROM fare_search_usage u;
