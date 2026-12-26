-- TV1d (SPEC-TV1d.md, T10, block C): one labelled line per RETAINED table, `table|rows|md5`, over every row as JSON
-- text in a fixed order. Block C takes it before and after TV1d's Up; an empty diff (`keep-diff=0`) is the proof that
-- the drop changed no row of these thirteen tables (no cascade, no extra drop, no money column touched). Run with
-- `psql -Atq`, one line per table; an empty table reads `empty`. Reads only.

SELECT 'trips|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM trips x;
SELECT 'trip_places|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM trip_places x;
SELECT 'trip_members|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM trip_members x;
SELECT 'trip_lines|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM trip_lines x;
SELECT 'trip_charges|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM trip_charges x;
SELECT 'trip_dismissals|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM trip_dismissals x;
SELECT 'trip_fare_watches|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM trip_fare_watches x;
SELECT 'fare_checks|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM fare_checks x;
SELECT 'fare_deals|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM fare_deals x;
SELECT 'fare_deal_notices|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM fare_deal_notices x;
SELECT 'fare_settings|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM fare_settings x;
SELECT 'fare_search_usage|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM fare_search_usage x;
SELECT 'household_members|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM household_members x;
