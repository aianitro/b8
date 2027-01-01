# TR1ag-trip-cover-photo — Cover photo on a travel item
**Roadmap item:** outside ROADMAP.md §5 — owner request 2026-12-31 (decisions D1–D3 in ITEM.md)
**Status:** FROZEN
**Author:** spec-writer

## Goal
A travel item (/travel/[id]) can carry one cover photo, uploaded from the device. The browser shrinks the photo to at most 2000 px on the long edge and re-encodes it as JPEG before sending it. The server stores the bytes in Postgres, keyed by the item, and serves them back with the stored Content-Type. With a photo, the item page header (name, dates, chips, ⋯ menu) sits on it as a hero banner: `object-cover`, dark bottom gradient, white text. The TR1w inline editing keeps working on top of it. Without a photo the header is exactly as today, plus one visible "Add cover photo" control. With a photo, ⋯ offers Replace photo and Remove photo. Each /travel list row (Upcoming, Past, All) whose item has a photo shows a small rounded thumbnail. Rows without a photo are unchanged, with no empty slot. The list and detail loaders carry only a version token (`coverVersion`, null when there is no photo). They never carry the bytes. The photo URL carries that version, so a replace shows at once. Deleting the item deletes its photo. Nothing else on the page changes.

## Non-goals
- No gallery and no second photo per item. Re-upload replaces the one row.
- No focal point, crop or reposition UI.
- No photo on the map, on map tooltips, on /travel/miles, or in the Add form. The photo is added only from the item page.
- No web fetch or other outbound call to find photos.
- No backfill. Existing items simply have none.
- No server-side resizing, no stored thumbnail size and no second table column. The list thumbnail is the same stored image, drawn small by the browser (`loading="lazy"`, so rows off screen do not fetch).
- No change to money figures, places, members, fare watch, suggestions or the Add form. The Add form's SSR hash pins stay as they are.
- No change to the receipts feature. Its helpers may be reused unchanged but must not be edited. The receipts table and routes must stay byte-identical.
- No EXIF or GPS preservation. Re-encoding strips it, and that is intended.
- No migration edit of any committed file (§9.3).
- No `'use client'` conversion of the /travel page or the /travel/[id] page to get the hero. The pages stay server components.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/1795600000000_trip_covers.sql` | New table `trip_covers`: PK `trip_id` → `trips(id)` ON DELETE CASCADE; `content_type` TEXT NOT NULL CHECK in (image/jpeg, image/png, image/webp); `image` BYTEA NOT NULL CHECK octet_length BETWEEN 1 AND 4194304; `uploaded_at` TIMESTAMPTZ NOT NULL DEFAULT NOW(). Down migration drops the table. | additive |
| `db/schema.sql` | Reflects the new table | additive |
| `packages/contracts/trips.ts` | `coverVersion` (nullable positive integer, null exactly when no photo) on `TripSummarySchema` and `TripDetailSchema`; a response schema for the cover route (`{ coverVersion: <version> \| null }`). | additive (new field on outputs; the guardian decides whether a required output key counts as breaking under §9.2 and rules on fixture churn) |
| `apps/web/lib/giftSurfaceRegistry.ts` | One new ROUTES entry for `app/api/v1/trips/[id]/cover/route.ts`, class `no-transaction-data` (it reads no ledger row) | registry, not a contract; required by test W4 |

No new page, so the HTTP script's PAGES table is unchanged. Route path is fixed by this spec: `/api/v1/trips/[id]/cover` with PUT, GET and DELETE, beside the other trip routes.

## Conventions this task must honor
- **Sign / money:** No money is read or written by this task. The trip money fields (`estimate`, `actual`, `difference`, `budget`, `budgetDifference`, `chargeCount`, `lineCount`) must be byte-identical to what they are for the same item with no photo. Adding the photo must not multiply or alter any aggregated row. A trip with 2 lines and 3 charges and a photo still reports 2 and 3.
- **Rounding:** Not applicable to money. For the image, the long edge is `min(1, 2000/longEdge)` scaled and rounded to whole pixels, never below 1, never upscaled (1000×500 stays 1000×500).
- **Landscape + exclusions:** Not applicable. The cover reads no transaction, so `hidden` and `exclude_from_budget` do not enter, and the gift lock and gift masking do not apply. The route is registered `no-transaction-data`.
- **Null semantics:** `coverVersion` is `null` for "no photo", never `0` and never absent in a response that declares it. The version changes on every successful PUT, even two in a row, and is stable across reads. A list or detail read must never render a "photo" from a null version.
- **Bytes vs labels:** the magic number of the body decides the stored type. The request Content-Type header is ignored. SVG is refused.
- **Cache:** the GET response is private (`Cache-Control` contains `private`, never `public`), carries `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`, and the page URL includes `?v=<coverVersion>`.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | A throwaway Postgres at `$DATABASE_URL` whose name passes `assertScratchDatabase` (`apps/web/lib/testDbGuard.ts`), with all migrations up to 1795500000000 applied | **yes** (acceptance #3–#8, #10) | orchestrator's usual scratch DB | `psql "$DATABASE_URL" -Atc "select current_database()"` prints a scratch name | filled at G0 |
| T2 | `node-pg-migrate` reads `apps/web/.env.local` via the root scripts `migrate:up` / `migrate:down` (exist in /package.json) and that file points at the throwaway DB, not prod | **yes** (#3) | orchestrator points it at the throwaway | `grep -c DATABASE_URL apps/web/.env.local` prints 1 and `psql` above names the scratch DB | filled at G0 |
| T3 | `psql` on PATH | **yes** (#3, #4) | n/a | `command -v psql` | filled at G0 |
| T4 | A live server, a browser, a real phone or a live Plaid/FRED/SerpApi call | **NO** | n/a | n/a | n/a |
| T5 | New test files to be created by the implementer: `apps/web/app/api/v1/trips/tripCover.test.ts`, `apps/web/lib/travel/coverUi.test.ts`, `apps/web/lib/travel/coverPhoto.test.ts` | prerequisite (created by the task) | implementer | `ls` of each after G2 | n/a |

All commands run from the repo root. Workspace invocations use `npm test -w @b8/web -- <path>` (the `test` script in `apps/web/package.json` is `vitest run`). The integration suite uses `npm exec -w @b8/web -- vitest run --config vitest.integration.config.mts <path>` (`apps/web/vitest.integration.config.mts` exists and includes `app/api/v1/**/*.test.ts`).

## Acceptance commands
| # | Command | Expected |
|---|---|---|
| 1 | `npx tsc --noEmit -p apps/web` | exit 0 |
| 2 | `npm test -w @b8/web` | exit 0; the pure suite passes in full, with the three new files included (`coverPhoto.test.ts`, `coverUi.test.ts`, and the gift wiring test below) |
| 3 | `npm run migrate:up && npm run migrate:down && npm run migrate:up && psql "$DATABASE_URL" -Atc "select to_regclass('trip_covers') is not null"` | exit 0; last line `t`. Between the down and the second up, `psql "$DATABASE_URL" -Atc "select to_regclass('trip_covers') is null"` prints `t` (run by the orchestrator as a separate step after `migrate:down`). |
| 4 | `psql "$DATABASE_URL" -Atc "select conname from pg_constraint where conrelid='trip_covers'::regclass order by 1"` after the first up | exactly four names: a primary key, a foreign key, a content-type CHECK and a size CHECK. Then `psql "$DATABASE_URL" -c "insert into trip_covers(trip_id,content_type,image) values ((select min(id) from trips),'image/svg+xml','\\x00')"` must fail with `violates check constraint`, and an insert with `image = ''::bytea` or an image one byte over 4194304 must fail the size CHECK. (The implementer's test file runs these inserts in a rolled-back transaction; the orchestrator re-runs one by hand.) |
| 5 | `npm exec -w @b8/web -- vitest run --config vitest.integration.config.mts app/api/v1/trips/tripCover.test.ts` | exit 0, all of the route cases below pass (see Negative controls #1–#14) |
| 6 | `npm test -w @b8/web -- lib/travel/coverPhoto.test.ts` | exit 0; pure dimension rule: 4000×3000 → 2000×1500; 3000×4000 → 1500×2000; 2000×2000 → 2000×2000; 1000×500 → 1000×500 (never upscaled); 10000×1 → 2000×1 (never 0 high); 1×1 → 1×1 |
| 7 | `npm test -w @b8/web -- lib/travel/coverUi.test.ts` | exit 0. Server-rendered markup (the `renderToStaticMarkup` pattern of `lib/travel/travelPageUi.test.ts`) of `TripItemHeader` and `TripItemsList` with fixtures that set `coverVersion` to a number and to `null`, asserting each item in Negative controls #15–#22 |
| 8 | `npm test -w @b8/web -- lib/giftSurfaceWiring.test.ts` | exit 0; W4 only passes when `app/api/v1/trips/[id]/cover/route.ts` is in ROUTES |
| 9 | `grep -c "CREATE TABLE trip_covers" db/schema.sql` | `1` |
| 10 | `npm test -w @b8/web -- lib/travel/travelPageUi.test.ts lib/tripsUi.test.ts lib/travel/newPlacesUi.test.ts lib/travel/placeDateUi.test.ts lib/travel/travelUndatedUi.test.ts` | exit 0 with no assertion weakened. Any assertion the implementer changes must be listed in GATES.md with a reason. The no-cover header paths and TR1w inline-edit paths these suites assert must pass unchanged. |
| 11 | `npm run lint` and `npm run build` | exit 0 |

Every new test seeds what it asserts on and cleans its own rows (names prefixed `ZQ1AG`). Fixture images are tiny fabricated byte arrays starting with the right magic number (the JPEG and PNG arrays in `app/api/v1/transactions/[id]/receipt/receipt.test.ts` are the pattern). No live network. No wall clock in assertions: versions are compared for inequality and for equality only, never against "now".

## Negative controls
Route (all in `tripCover.test.ts`, run by #5):
| # | Rule | Input that must be rejected/excluded | Asserted by |
|---|---|---|---|
| 1 | Magic number decides the type | PUT with header `Content-Type: image/jpeg` and an HTML body (`<html>`) → 400, and no row stored | #5 |
| 2 | Magic number wins over the header | PUT with PNG bytes and header `image/jpeg` → 200, stored and served as `image/png` | #5 |
| 3 | SVG refused | PUT with `<svg ...>` bytes and header `image/svg+xml` → 400, no row | #5 |
| 4 | Size bound | PUT of exactly 4 MiB of JPEG-prefixed bytes → 200; 4 MiB + 1 byte → 413 with a sentence in `error.message`; no row stored on the 413 | #5 |
| 5 | Empty body | PUT with an empty body → 400 with a sentence, no row | #5 |
| 6 | Unknown item | PUT, GET and DELETE on a trip id that does not exist (and PUT must not surface the FK violation as a 500) → 404 `NOT_FOUND`; nothing inserted | #5 |
| 7 | Bad id | ids `abc`, `0`, `-1`, `1.5`, `99999999999999999999` on PUT/GET/DELETE → 404, never 500 | #5 |
| 8 | No photo | GET on an existing item with no photo → 404 (same body as unknown item so it does not reveal which) | #5 |
| 9 | Replace, not add | two PUTs of different bytes to one item → one row in `trip_covers`, GET returns the second bytes byte for byte, and `coverVersion` after the second differs from the one after the first. Done five times in a loop: all six versions pairwise distinct. | #5 |
| 10 | Serve headers | GET returns stored Content-Type, `Content-Length` equal to the byte count, `X-Content-Type-Options: nosniff`, the sandbox CSP, and `Cache-Control` containing `private` and not containing `public` | #5 |
| 11 | DELETE | DELETE on an item with a photo → 200, row gone, GET then 404, `coverVersion` null in the item read; DELETE on an existing item with no photo → 200 (idempotent) | #5 |
| 12 | Cascade | deleting the item through the existing `DELETE /api/v1/trips/[id]` route leaves zero `trip_covers` rows for it | #5 |
| 13 | List loader never carries bytes | with a 1 MiB cover seeded, the JSON of `GET /api/v1/trips?tab=...` for that item has a numeric `coverVersion`, contains no key named `image`, `bytes` or `data` under the trip, and the whole response body is under 20 KB | #5 |
| 14 | Photo does not disturb figures | the item with 2 lines, 3 charges and a photo returns the same `estimate`, `actual`, `difference`, `lineCount`, `chargeCount` (in both list and detail) as the same item before the photo was attached | #5 |
| 14b | Inline edit keeps the hero | `PATCH /api/v1/trips/[id]` (a rename) on an item with a photo returns a detail whose `coverVersion` equals the current version (not null). The header replaces its server copy with that response, so a null here would remove the banner on every rename. | #5 |
| 14c | Auth | the route sits under `/api/v1/`, so the proxy's session check applies as for every other v1 route; an unauthenticated PUT/GET/DELETE is refused exactly as `proxy.test.ts` already pins for other v1 routes. The handler itself adds no auth of its own and must not bypass. `npm exec -w @b8/web -- vitest run --config vitest.integration.config.mts proxy.test.ts` passes. | #5 + that command |

UI (in `coverUi.test.ts`, run by #7):
| # | Rule | Input that must be rejected/excluded | Asserted by |
|---|---|---|---|
| 15 | No photo: no hero | `TripItemHeader` with `coverVersion: null` renders no `<img`, no `data-cover-hero`, and no `/cover` URL | #7 |
| 16 | No photo: add control | same fixture renders a visible "Add cover photo" control (`data-cover-add`, a button, not hover-only: no `hidden` / `group-hover:` / `opacity-0` on it at any breakpoint) with `min-h-11` or an equivalent 44 px target class | #7 |
| 17 | Photo: hero | with `coverVersion: 7`, markup has `data-cover-hero`, one `<img` whose `src` is exactly `/api/v1/trips/<id>/cover?v=7`, class `object-cover`, a `data-cover-scrim` gradient element, and the name text inside the hero in a white-text class | #7 |
| 18 | Photo: no Add button | with a photo, the "Add cover photo" control is absent; the ⋯ menu offers "Replace photo" and "Remove photo" (markup present when the menu is open; the test may render the menu open via the component's exposed state or assert the source constants) | #7 |
| 19 | Remove confirms | choosing Remove photo does not send DELETE until the confirm ("Remove cover photo?" with Remove / Keep) is accepted; the test asserts the confirm text is in the markup of the confirming state and that there is no call to the DELETE URL before confirm (source-scan as in sibling `*Ui.test.ts` files) | #7 |
| 20 | File input | the file input accepts `image/*` and is not `capture`-forced (camera roll must work) | #7 |
| 21 | List thumbnail | `TripItemsList` row for `coverVersion: 7` has one `data-cover-thumb` `<img>` with `loading="lazy"` and `src` `/api/v1/trips/<id>/cover?v=7`; a row with `coverVersion: null` has none | #7 |
| 22 | No empty slot | the markup of a no-photo row is byte-identical to the same row's markup rendered before the change (the implementer captures the pre-change string from `git stash`/HEAD and pins it, or asserts the absence of any placeholder element, `data-cover-thumb`, and any empty fixed-width box ahead of the merchant text) | #7 |

Wiring:
| # | Rule | Input that must be rejected/excluded | Asserted by |
|---|---|---|---|
| 23 | Route is registered | remove the ROUTES entry → W4 reports `unclassified app/api/v1/trips/[id]/cover/route.ts` | #8 (the wiring test already asserts this shape for a fake route; the real file is now checked) |
| 24 | Client shrink rule | dimensions above for 4000×3000, 10000×1, 1×1, 1000×500 | #6 |

## Evidence required
- `migrate:up` → `migrate:down` → `migrate:up` log from the throwaway DB, with the `to_regclass` check after the down, in EVIDENCE.md.
- The #4 constraint list and the three failing inserts (svg type, empty image, oversize image) as pasted psql error lines.
- A sample response from `GET /api/v1/trips/<id>` for one item with and one without a photo, over fabricated data, showing only `coverVersion` (number vs `null`) and unchanged money fields.
- A headless probe (pattern: memory "phone UI verification harness"; `sips -Z 900` before reading screenshots) on a fabricated item, desktop and 390 px, showing: the no-photo header unchanged plus Add control; upload of a large (for example 4000×3000) generated JPEG through the file input producing a stored size under 1 MiB and the hero appearing without a manual reload; the name edited in place on top of the hero and still saved; the hero after a rename; Replace; Remove with confirm; a list row with a thumbnail and one without; `document.documentElement.scrollWidth <= 390` on /travel and /travel/[id]; the Add and ⋯ controls at least 44 px tall. Screenshots are not committed.
- The stored byte size after a client shrink of a fabricated 12-megapixel image (as a count, not a figure from the owner's data).
- `.frozen` spec, GATES.md line for any changed existing assertion (acceptance #10).
- Gift surface: the registry diff is one line; no HTTP PAGES entry is added (no new page). The HTTP check script `apps/web/scripts/gifts-surface-check.mjs` is not run here, since the route reads no ledger row.

## Failure modes to test
- The list loader accidentally joins `trip_covers` and carries `image` bytes (response size blows up). The control is #13 with a 1 MiB seeded photo.
- The loader is an aggregate with joins: joining a photo row into the money aggregate multiplies or drops rows. The control is #14 (2 lines, 3 charges).
- `PATCH`, `POST /trips` or line routes return a detail where `coverVersion` is missing or null, so the client drops the banner after the first inline edit. The control is #14b. POST of a new item returns `coverVersion: null`.
- `coverVersion` is derived from `uploaded_at` at millisecond precision and two quick replaces collide, so the browser keeps the old image. The control is #9's five-replace loop.
- The version changes on a read, or differs between list and detail for the same item.
- Unknown-item PUT raises the FK error and returns 500 instead of 404. Non-numeric, zero, negative, fractional or 20-digit ids reach SQL and 500. Controls #6 and #7.
- A JPEG stored with an HTML body because the route trusts the request header (stored-XSS class). Controls #1–#3.
- A body over the proxy or route limit partially read, then stored truncated. The 4 MiB + 1 case must 413 and store nothing. Exactly 4 MiB must store whole (compare `octet_length` and bytes).
- `null` vs `0`: the page treats `coverVersion: 0` or a missing field as a photo, and renders a broken `<img>`. No-photo rows must render no image node.
- The hero text is unreadable because the scrim is missing, or the ⋯ menu, name edit or dates panel is covered by the image (z-order) so inline editing stops working on top of the photo. Probe evidence, plus #17.
- The hero or its Add control is hover-only or under 44 px on a phone; horizontal overflow at 390 px from a fixed-width banner or the thumbnail. Probe evidence.
- A HEIC or unreadable file gives an unreadable error or hangs the page with no message; the client must show one sentence and leave the item unchanged (no PUT sent, no hero change).
- The client shrink upscales a small photo, yields a 0 px side for an extreme aspect ratio, or leaves a transparent PNG black (JPEG has no alpha; white under transparency as the receipts helper does). Controls #6 and the probe.
- Re-upload of a larger-than-3 MiB result is not retried at lower quality, so a legal photo gets a 413.
- A stale thumbnail after Replace on /travel because the list is cached: the list row URL must change with the version.
- Deleting an item leaves an orphan `trip_covers` row (FK missing or not CASCADE). Control #12. Deleting the photo must not delete the item.
- The Add form, its SSR hash pins and the fare block change because the header was refactored. Acceptance #10 covers this.
- Unit-suite vacuity: a stub route that returns 200 and stores nothing. It passes the status checks but fails the byte-for-byte GET, the row count, the headers, and the cascade (#9–#12).

## Rollback
- Down migration of `1795600000000_trip_covers.sql` is `DROP TABLE trip_covers;` with a comment that it is NOT lossless (every stored cover is discarded; back up the table first if any matter). Verified by acceptance #3.
- Revert the commit for code, registry and contracts. No committed migration is edited. If the migration has reached the server, a follow-up migration must drop the table; never edit `1795600000000_trip_covers.sql` after it is committed (§9.3).
- Before any down on the server, export the rows as CSV via the owner's `!` command. The table holds photos the owner uploaded; there is no other copy.
- The hero and thumbnail are gated only by `coverVersion` being non-null, so a revert of the UI alone (with the table kept) leaves items looking exactly as today.
