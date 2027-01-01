-- Up Migration

-- WHERE THE COVER PHOTO IS FRAMED (TR1aj, plan/tasks/TR1aj-cover-reposition/). Adds two columns to trip_covers (TR1ag,
-- 1795600000000_trip_covers.sql) and alters nothing else.
--
-- A TYPED INPUT, NOT A DERIVED VALUE. The owner drags the photo inside its frame and saves the spot; nothing is computed from
-- other rows, so storing it cannot go stale. focus_x and focus_y are CSS `object-position` percentages: 0 shows the photo's left
-- (top) edge, 100 its right (bottom), 50 is centred. 0 is a real value, not "unset".
--
-- NOT NULL DEFAULT 50, NOT NULLABLE. A photo that was never repositioned is centred, which is exactly how TR1ag drew it, so 50
-- is the truth for every existing row and the default backfills them in the same statement (no UPDATE needed). There is no
-- "unknown" point: the absence of a photo is the absence of the ROW, and the payload's `coverFocus` is null exactly then.
--
-- NUMERIC(5,2): up to 100.00, two decimals, an exact decimal (never float). The route rounds ONCE to two decimals before the
-- write and answers the stored value; the CHECKs are the backstop for a value that bypasses the route.
--
-- THE ROUTE MUST KEEP THE IMAGE'S CACHE TOKEN. A reposition updates ONLY these two columns and never `version` or
-- `uploaded_at`, so the browser keeps its cached image. A replace upload must set both columns back to 50 in the same upsert's
-- DO UPDATE (a new photo is not framed like the old one); a remove drops the row, and the point with it.
ALTER TABLE trip_covers
  ADD COLUMN focus_x NUMERIC(5,2) NOT NULL DEFAULT 50
    CONSTRAINT trip_covers_focus_x_range CHECK (focus_x BETWEEN 0 AND 100),
  ADD COLUMN focus_y NUMERIC(5,2) NOT NULL DEFAULT 50
    CONSTRAINT trip_covers_focus_y_range CHECK (focus_y BETWEEN 0 AND 100);

-- Down Migration

-- NOT LOSSLESS: every stored focal point is discarded and every photo reads as centred again. The photos, their versions and
-- the table stay. Export trip_id, focus_x, focus_y as CSV first if any point matters.
ALTER TABLE trip_covers
  DROP COLUMN focus_y,
  DROP COLUMN focus_x;
