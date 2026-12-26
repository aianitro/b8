-- TV1d (SPEC-TV1d.md, T10, blocks C and E): one labelled line per OLD table, `table|rows|md5`, over every row as JSON
-- text in a fixed order (the JSON text itself), so timestamps are compared too. Block C takes it after the seed and block
-- E after the restore from the CSV backups; the two outputs must be byte-identical (`restore-same=0`). Run with
-- `psql -Atq`, one line per table; an empty table reads `empty`. Reads only.

SELECT 'place_visits|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM place_visits x;
SELECT 'place_plans|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM place_plans x;
SELECT 'place_plan_members|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM place_plan_members x;
SELECT 'trip_conversion_origins|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM trip_conversion_origins x;
SELECT 'trip_fare_watch_origins|' || count(*) || '|' || coalesce(md5(string_agg(row_to_json(x)::text, E'\n' ORDER BY row_to_json(x)::text)), 'empty') FROM trip_fare_watch_origins x;
