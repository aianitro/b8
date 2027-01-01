-- Up Migration
-- Flights on a travel item (plan/tasks/TR1at-trip-flights). Adds ONE table, trip_flights, its CHECKs and three indexes, and alters
-- nothing else: no existing table, column, constraint or index is added to, changed or dropped, no trigger is created and no row
-- is seeded (this repository is public). Committed migrations are not edited; this one creates forward.
--
-- CHANGE CLASS (BUILD.md section 9.2): ADDITIVE (a new table; nothing existing is altered). The Up needs no CSV backup. The Down is
-- NOT lossless: it discards every TYPED flight (they exist nowhere else) and every attachment of a loyalty leg to an item
-- (recreated by attaching again). No loyalty leg is touched in either direction. Its backup command is at the end of this header.
--
-- ─── WHAT A ROW IS ───────────────────────────────────────────────────────────────────────────
--
-- One row is one flight of one travel item, of one of two KINDS, told apart by segment_id and by nothing else (there is no kind
-- column, so the kind cannot disagree with the data):
--
--   TYPED  (segment_id IS NULL)     — flight_date, origin, destination and, optionally, carrier + flight_number are stored here.
--                                     They are the household's own typed facts and exist nowhere else.
--   LINKED (segment_id IS NOT NULL) — an attachment of a Nights & Miles flight leg (loyalty_segments) to the item. The row holds
--                                     ONLY the reference. flight_date, origin, destination, carrier and flight_number are NULL
--                                     (the CHECK below enforces it), because the leg is the truth: a later mail that rewrites
--                                     the leg's airports must show on the item at the next read. A copy would go stale silently,
--                                     so no copy is stored. The reader joins loyalty_segments and reads the leg's current
--                                     columns (SELECT only; nothing here writes a loyalty table).
--
-- NOTHING DERIVED IS STORED. No kind, no "cancelled" flag (a leg cancelled in loyalty_segments simply stops being listed; the
-- attachment is kept so a re-booked leg returns), no airport name, coordinate or city (those come from the bundled airport
-- extract in code), no count, no order (the order is flight date then id, derived on read) and no time of day or time zone
-- (a flight is a date only, as loyalty_segments.flight_date).
--
-- NO MEMBER, NO MONEY, NO CONFIRMATION CODE. A flight belongs to the whole item. There is no member column, no price, no fare,
-- no seat and no confirmation code: a linked row can reach the leg's code only through the join, and the reader never selects it.
--
-- ─── THE KEYS ────────────────────────────────────────────────────────────────────────────────
--
-- id — SERIAL, ONE sequence for both kinds, so a typed and a linked flight share one id space, ascending by creation (the
-- contract's DQ8). PATCH and DELETE address this id. int4 on purpose: the contract's id schema is int4-bounded, like the item's.
--
-- trip_id — ON DELETE CASCADE. Deleting an item removes its typed flights and its attachments. It never reaches a leg: the
-- foreign key below points the other way and does not cascade.
--
-- segment_id — REFERENCES loyalty_segments(id) with NO ON DELETE action (the default, NO ACTION), exactly as every loyalty
-- foreign key ("a segment is never deleted", loyalty_segments migration header). A leg that is attached to an item therefore
-- cannot be deleted from under it, and deleting an item never deletes a leg.
--
-- A LEG SITS ON AT MOST ONE ITEM, EVER (DQ1), decided by the database and not only by the handler: segment_id is UNIQUE across
-- the whole table, so two concurrent attaches of one leg to two items (or to one) cannot both commit; the loser gets SQLSTATE
-- 23505 and the store answers the fixed 400 sentence. Typed rows have segment_id NULL, and a unique constraint admits any number
-- of NULLs, so it constrains only linked rows.
--
-- THE TYPED IDENTITY (DQ7): a second typed flight with the same (item, date, from, to, carrier, number) is refused, with NULL
-- carrier/number equal to NULL (two bare same-day same-airports flights are one). The unique index below gets that with
-- COALESCE(carrier, '') and COALESCE(flight_number, '') in the key, an expression index valid on PostgreSQL 14 and later. The
-- alternative, UNIQUE NULLS NOT DISTINCT, needs PostgreSQL 15 and is NOT used. The '' stand-in cannot collide with a real value:
-- the shape CHECKs below make every stored carrier exactly two characters and every stored number at least one, so '' never
-- occurs as data. The index is PARTIAL (typed rows only): a linked row has NULL in every column of the key, and it is excluded so
-- that it is never compared at all. It is an expression index, so a duplicate is SQLSTATE 23505 and ON CONFLICT must name it by
-- inference, as trip_places_trip_place_key. A typed flight equal to a linked leg is deliberately NOT detected (spec non-goal).
--
-- ─── WHAT THE CHECKS SAY ─────────────────────────────────────────────────────────────────────
--
-- trip_flights_kind_shape is the only place the two kinds are defined. Its two branches are spelled out with IS NULL / IS NOT
-- NULL on every column, so it evaluates to a plain true or false and no row passes by a NULL comparison. The shape CHECKs that
-- follow (airport, carrier, number, range, order) are each written as column ~ pattern and so evaluate to NULL, which a CHECK
-- admits, on the columns that are NULL by design in a linked row; on a typed row kind_shape has already required airports and
-- date to be NOT NULL, so no typed row passes by a NULL.
--   Airport codes: exactly three upper-case letters A to Z (the shape of loyalty_segments.origin, and the contract's shared airport
--     rule). An airport missing from the app's bundled extract is storable by design: the row is listed and simply draws no stop.
--   origin <> destination.
--   carrier: two characters A to Z or 0 to 9; flight_number: one to four digits and an optional upper-case letter (leading zeros
--     kept, so TEXT). Both NULL or both set (a flight names its airline and number together, or neither).
--   flight_date: a real day from 1900-01-01 to 2100-12-31 (the contract's day range). The window of a date around the item's
--     period is the STORE's rule (it depends on the item's period and is checked at write time); no CHECK reads the item, and no
--     CHECK reads the clock. Editing an item's period never touches its flights (DQ3), so no trigger exists either.
--
-- THE CAP OF 40 FLIGHTS PER ITEM is the store's rule, not a constraint: it counts typed rows plus NON-cancelled linked rows, and
-- "cancelled" lives in another table, so no CHECK or trigger here can count it. The store must count and insert under a lock on
-- the item's trips row (SELECT ... FOR UPDATE) so two concurrent adds cannot both pass the count.
--
-- ─── INDEXES ─────────────────────────────────────────────────────────────────────────────────
--
-- trip_flights_trip_idx (trip_id, id) serves the read of an item's flights and the cascade. The unique segment_id constraint
-- serves the "is this leg already on an item" test and the join from a leg. trip_flights_typed_identity_key is the DQ7 rule.
--
-- ─── BEFORE ANY migrate:down ON A REAL DATABASE ──────────────────────────────────────────────
--
-- The Down DISCARDS every typed flight and every attachment. Revert the application code first (store, routes, page, contract), so
-- nothing queries the missing table. Then back up (BUILD.md section 9.3) to a path outside the repository, printing nothing else:
--
--   \copy trip_flights TO '<path outside the repository>/trip_flights.csv' CSV HEADER
--
-- Typed flights are restored from that file only by hand; attachments are recreated by attaching again. No ledger row, account,
-- loyalty leg or other table is touched by either direction.

CREATE TABLE trip_flights (
  id            SERIAL PRIMARY KEY,
  trip_id       INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  -- LINKED rows: the attached leg, and NOTHING else below. NULL on every typed row. No ON DELETE action on purpose (see above).
  -- UNIQUE: a leg sits on at most one item, table-wide, decided here so concurrent attaches cannot both win.
  segment_id    INTEGER
                  CONSTRAINT trip_flights_segment_id_key UNIQUE
                  REFERENCES loyalty_segments(id),
  -- TYPED rows: the flight itself. NULL on every linked row (the leg's current values are read through the join, never copied).
  -- A date only, no time of day and no time zone; node-pg returns DATE as a JavaScript Date, so every reader selects flight_date::text.
  flight_date   DATE,
  origin        TEXT
                  CONSTRAINT trip_flights_origin_shape CHECK (origin ~ '^[A-Z]{3}$'),
  destination   TEXT
                  CONSTRAINT trip_flights_destination_shape CHECK (destination ~ '^[A-Z]{3}$'),
  -- NULL = the flight names no airline ("not given"), never ''. Set together with flight_number or not at all.
  carrier       TEXT
                  CONSTRAINT trip_flights_carrier_shape CHECK (carrier ~ '^[A-Z0-9]{2}$'),
  flight_number TEXT
                  CONSTRAINT trip_flights_flight_number_shape CHECK (flight_number ~ '^[0-9]{1,4}[A-Z]?$'),

  CONSTRAINT trip_flights_flight_date_range
    CHECK (flight_date BETWEEN DATE '1900-01-01' AND DATE '2100-12-31'),
  CONSTRAINT trip_flights_airports_differ CHECK (origin <> destination),
  CONSTRAINT trip_flights_carrier_number_pair CHECK ((carrier IS NULL) = (flight_number IS NULL)),
  -- The two kinds, and the only statement of what each holds. Every term is IS NULL / IS NOT NULL, so the result is never NULL.
  CONSTRAINT trip_flights_kind_shape CHECK (
    (segment_id IS NOT NULL
       AND flight_date IS NULL AND origin IS NULL AND destination IS NULL AND carrier IS NULL AND flight_number IS NULL)
    OR
    (segment_id IS NULL
       AND flight_date IS NOT NULL AND origin IS NOT NULL AND destination IS NOT NULL))
);

-- Serves the read of one item's flights and the cascade from trips.
CREATE INDEX trip_flights_trip_idx ON trip_flights (trip_id, id);

-- DQ7: one typed flight once per (item, date, from, to, carrier, number), NULL carrier/number equal to NULL. PostgreSQL 14+
-- compatible (no NULLS NOT DISTINCT). Partial: typed rows only.
CREATE UNIQUE INDEX trip_flights_typed_identity_key
  ON trip_flights (trip_id, flight_date, origin, destination, (COALESCE(carrier, '')), (COALESCE(flight_number, '')))
  WHERE segment_id IS NULL;

-- Down Migration
-- Drops the table; its constraints and indexes and its id sequence go with it. NOT lossless: every typed flight and every
-- attachment is discarded (the \copy backup in the header is the record). No loyalty leg, item, place, member or other table is
-- touched, so a leg that was attached is simply unattached and can be attached again after the next Up.

DROP TABLE trip_flights;
