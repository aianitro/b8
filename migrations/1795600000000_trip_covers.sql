-- Up Migration

-- ONE COVER PHOTO PER TRAVEL ITEM (TR1ag, plan/tasks/TR1ag-trip-cover-photo/). Adds one sequence and one table; alters
-- nothing that exists.
--
-- IN POSTGRES, NOT ON A DISK BESIDE IT, for the reason transaction_receipts gives (1792500000000_transaction-receipts.sql):
-- the nightly pg_dump is this app's one backup, and a photo kept as a file would need a second backup and a reconciliation
-- between row and file. The cost is dump size, which the size bound below keeps small: the browser shrinks the photo to
-- 2000 px on the long edge and re-encodes it as JPEG before it is sent.
--
-- The sequence is created first because the table's default reads it, and it is handed to the column (OWNED BY) after the
-- table exists so that dropping the table drops it too.
--
-- ONE PER ITEM. The primary key is the item, so uploading again replaces. There is no gallery.
--
-- ON DELETE CASCADE: a cover for an item that no longer exists is an orphan nobody can reach. Deleting the PHOTO never
-- deletes the item (the foreign key points from the photo to the item, not back).
--
-- NULL MEANS NO PHOTO, AS ABSENCE OF A ROW. There is no nullable image column and no "has_cover" flag on trips: an item has
-- a photo exactly when a row exists here, so the two can never disagree.
CREATE SEQUENCE trip_cover_version_seq AS BIGINT MINVALUE 1 START 1;

CREATE TABLE trip_covers (
  trip_id     INTEGER PRIMARY KEY REFERENCES trips(id) ON DELETE CASCADE,
  -- What the bytes are, checked against their magic number by the route before the write (the request header is ignored).
  -- Served back verbatim as the response's Content-Type, so only image types a browser renders inertly. SVG is not listed.
  content_type TEXT NOT NULL
                 CONSTRAINT trip_covers_content_type CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  image        BYTEA NOT NULL
                 -- 4 MiB. The browser sends far less; this is the backstop against a raw camera file posted by hand, and
                 -- it sits under the proxy's 10 MB body buffer so a body the route reads is always a whole one.
                 CONSTRAINT trip_covers_image_size CHECK (octet_length(image) BETWEEN 1 AND 4194304),
  -- WHEN it was stored. Information only: it is NOT the cache token, because two replaces within one clock tick (or after a
  -- clock step) can share a timestamp, and a repeated token keeps the old picture in the browser.
  uploaded_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- THE CACHE TOKEN the item payloads expose as `coverVersion`, and the only thing the list and detail loaders read from this
  -- table (never `image`). It comes from a sequence, so it is strictly greater on every successful write, even two in the
  -- same millisecond, and it is NEVER REUSED: a per-row counter (`version + 1`) would restart at 1 after a photo is removed
  -- and a new one added, so the page would ask for `?v=1` again and the browser would serve the first, deleted photo from its
  -- cache. The route's upsert must set `version = nextval('trip_cover_version_seq')` in its DO UPDATE branch; a read never
  -- changes it. Gaps are harmless (a rolled-back write burns a number): consumers compare for equality only. It is an opaque
  -- positive integer, not a count, and not derived from any other column. No CHECK on it, by design: the sequence starts at 1.
  version      BIGINT NOT NULL DEFAULT nextval('trip_cover_version_seq')
);

ALTER SEQUENCE trip_cover_version_seq OWNED BY trip_covers.version;

-- Down Migration

-- NOT LOSSLESS: every stored cover photo is discarded with the table, and the version sequence with it (it is owned by the
-- column). The photos have no other copy. Back the table up as CSV first if any matter.
DROP TABLE trip_covers;
