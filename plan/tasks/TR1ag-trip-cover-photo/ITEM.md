# TR1ag — Cover photo on a travel item

**Origin:** owner, 2026-12-31: "travel: allow to add background picture on trip dedicated page".
Orchestrator asked three questions; owner answered: (D1) **hero banner** across the top of
/travel/[id] behind the trip name and dates, with a dark gradient so the text stays readable, rest of
the page unchanged; (D2) **also a thumbnail** on each /travel list row that has a photo; (D3) **upload
from device**: one photo per item, shrunk in the browser before upload, Replace and Remove; no focal
point / reposition. Outside ROADMAP §5.

**Tier: Full** (BUILD.md A8). New table (migration), new contract types, new upload/serve/delete route,
loader change on /travel and /travel/[id]. Stated to the owner 2026-12-31.

## Required behaviour
1. **Storage in Postgres, not on disk**, following the receipts precedent
   (`migrations/1792500000000_transaction-receipts.sql`): a table keyed by the travel item (one photo
   per item, re-upload replaces), `content_type` limited to image/jpeg, image/png, image/webp and
   checked against the magic number by the route, `BYTEA` with a size CHECK (same 4 MiB backstop),
   `ON DELETE CASCADE` with the item, an uploaded-at timestamp usable as a cache buster.
2. **Routes** under the existing travel item API (spec-writer picks the exact path next to the
   receipts route shape): PUT uploads/replaces, GET serves the bytes with the stored Content-Type and
   `X-Content-Type-Options: nosniff` (private cache; URL carries a version so a replace shows at once),
   DELETE removes. Same auth as the other v1 routes. Unknown item → 404; wrong type / too big → 4xx
   with a sentence.
3. **Client shrink** before upload: longest side bounded (spec-writer to pick, banner-appropriate,
   e.g. 2000 px) and re-encoded as JPEG/WebP so a typical photo is a few hundred KB; reuse the
   receipt capture's shrink helper if one exists.
4. **Trip page hero** (`/travel/[id]`): with a photo, the header block (name, dates, chips, ⋯ menu)
   sits on the photo, `object-cover`, bottom gradient for contrast, text white; TR1w inline editing of
   name/dates keeps working on top of the photo. Without a photo, the header looks exactly as today
   plus an "Add cover photo" affordance (in the ⋯ menu or a small icon button; spec-writer decides,
   no hover-only control below `sm`). With a photo, ⋯ offers Replace photo and Remove photo (remove
   confirms or offers Undo).
5. **List thumbnail** (`/travel` Upcoming/Past/All rows): a small rounded thumbnail on rows whose item
   has a photo; rows without one unchanged (no empty slot). The list loader must only carry a
   has-photo flag / version, never the bytes.
6. **Phone:** banner height sensible at 390 px, no sideways scroll, targets >= 44 px, file input
   accepts camera roll (`accept="image/*"`).
7. **Gift surface:** new page text/route must pass the gift surface check (registry + HTTP PAGES /
   ROUTES tables) — see memory "new page -> gift surface check".

## Out of scope
Several photos per item / galleries; focal point or cropping UI; photos on the map or tooltips;
fetching photos from the web (no outbound call); photos on /travel/miles; backfill.
