# PL1-visited-places — contract surface (G1) brief

Author: spec-writer, handed to contract-guardian. Orchestrator: open the contract lease for PL1-visited-places BEFORE dispatching the guardian. Date: 2026-12-16.

## Change class (BUILD.md §9.2)

Expected **additive**. One new table, one new column on an existing table, two new contract modules, one barrel line. Nothing existing is changed, renamed, widened or removed. The one thing to decide and record: the new `household_members` column holds a colour that must never be NULL as seen by consumers (the page and API), yet §9.2 calls a new `NOT NULL` column breaking. Required resolution: the observable rule is that a read never yields NULL. Preferred: add the column nullable, backfill, and assign on insert with an insert-time rule so no existing insert statement (loyalty store, `loyaltyInbox`, every existing test and `evals/golden/loyalty.sql`) needs to change; tighten to `NOT NULL` in the same migration only if, after backfill and with the insert rule in place, no statement that omits the column can fail. State the chosen form and class in the file you return. No CSV backup is needed for correction (the backfill writes only the new column); the Down migration discards the new data, and the migration header must specify the `\copy` backups of SPEC.md "Rollback".

## Files changed

- `migrations/1794100000000_places.sql` (new; the next free timestamp after `1794000000000_trip_budget.sql`; both `-- Up Migration` and `-- Down Migration`)
- `db/schema.sql` (the table and the column, mirrored, with the same comments)
- `packages/contracts/places.ts` (new)
- `packages/contracts/placesCatalog.ts` (new; data only)
- `packages/contracts/places.test.ts` (new; cases PL1-C1 to PL1-C7 of SPEC.md)
- `packages/contracts/index.ts` (one added export line for `./places` and `./placesCatalog`, with the comment style of the `./trips` line; not added to `CONTRACT_SCHEMAS`)

Not touched, by design: `apps/web/lib/giftSurfaceRegistry.ts`, `apps/web/scripts/gifts-surface-check.mjs`, the Sidebar, the geometry modules, the routes and the page: they belong to the implementer.

## Database requirements

`place_visits` (name fixed by acceptance #8): `id` (serial primary key), `member_id` (integer, NOT NULL, foreign key to `household_members(id)`, ON DELETE CASCADE, so removing a member removes only that member's visits; the rest of the schema says nothing deletes members, but test fixtures do, and a visits table must not block them), `place_kind` (text, one of `country`, `state`, `park`), `place_code` (text; shape per kind in the database: `country` and `state` match two uppercase letters, `park` matches four lowercase letters), `first_year` (smallint or integer, NULL allowed, when set between 1900 and 2100 inclusive), `created_at`, `updated_at` (timestamptz, NOT NULL, default now). One row per `(member_id, place_kind, place_code)`, enforced by a UNIQUE constraint (so a concurrent double PUT is decided by the database and the route upserts in one statement). An index on `member_id` unless the unique key already serves it as its leading column (say which). No foreign key to any catalog: the catalogs live in code (SPEC.md S1). NULL `first_year` means "visited, year unknown"; the column comment must say it is never `0` and that a row means visited. No derived column (no count, no "last updated by").

Suggested constraint and index names, to be kept if you agree, changed only with a reason: `place_visits_kind_check`, `place_visits_code_shape`, `place_visits_year_range`, `place_visits_member_place_key` (UNIQUE), `place_visits_member`.

`household_members.pin_color` (name fixed by acceptances #8 to #13; say so if you change it): text, one of the 8 palette keys in exactly this order: `blue`, `orange`, `green`, `violet`, `red`, `teal`, `gold`, `pink`. A CHECK in the database restricts it to those keys (suggested name `household_members_pin_color_check`). Existing rows are backfilled in `id` ascending order, row 1 `blue`, row 2 `orange`, and so on, cycling after 8. An insert that omits the column receives the first palette key no existing row holds, and when all 8 are held the key at position (row count mod 8, zero-based); this rule must fire for every insert path (an insert with an explicit key keeps it). Colours are NOT unique in the database (the API enforces uniqueness for a person's PATCH, and more than 8 members cycle). The column comment states: a palette key, never a hex, so the palette's hex values can change without a migration; keys are never removed.

Acceptance commands #7 to #13 of SPEC.md exercise exactly this: apply Up, apply Down and check both objects are gone, insert three members while Down is applied and Up again to see `blue,orange,green`, set one to `pink` and insert one more to see `blue`, five refusals by the database, one duplicate refusal, one cascade check. The Down must drop the insert rule, the column and the table, in an order that works with data present.

Risk to check first: the insert rule must be correct under two concurrent inserts (state in the file how you avoid two members receiving the same key, or state that the API's uniqueness is the only guarantee and that a duplicate is harmless); and the repo's other migrations' style for functions and triggers (reuse the existing updated-at mechanism for `updated_at`, if there is one, rather than adding a second).

## `packages/contracts/places.ts` exports an implementer imports

Constants: `PLACE_KINDS` (`country`, `state`, `park`), `PLACE_BUCKETS` (`countries`, `states`, `parks` with their kind), `PLACE_YEAR_MIN` (1900), `PLACE_YEAR_MAX` (2100), `PLACE_MAP_VIEWS` (`world`, `us`), `PIN_PALETTE` (8 entries in the order above, each `{ key, label, hex, ink }`; `label` the English word, `ink` white or near-black), `PIN_PALETTE_KEYS`, `PLACE_MAP_LAND_FILL` (`#e5e7eb`), `PLACE_MAP_PAGE_BACKGROUND` (`#ffffff`), catalog sizes `PLACE_COUNTRY_COUNT` (195), `PLACE_STATE_COUNT` (51), `PLACE_PARK_COUNT` (63).
Pure helpers: `placeYearProblem(year: number | null, currentYear: number)` returning a problem string or null (null year is fine; `0`, non-integers, below 1900, above `currentYear` and above 2100 are problems; the current year is a parameter, never read from a clock), `isPlaceInCatalog(kind, code)`, `placeLookup(kind, code)` (the catalog entry or undefined), `pinInitial(displayName)` (first Unicode code point, upper-cased, never half a surrogate pair; an empty string yields `?`).
Hex values: choose them so that each fill has at least 3:1 contrast against `#e5e7eb` and against `#ffffff`, each `ink` at least 4.5:1 against its fill, and every pair of fills a CIE76 ΔE of at least 20 (PL1-U6 will compute these; check them yourself first and record the numbers in the file you return). Prefer fills from the repo's existing Tailwind 600 to 700 range, since the UI skill forbids ad-hoc hex values, and say which Tailwind step each is.
Requests (strict objects, `z.strictObject`, like the sibling modules): `PlaceVisitPutRequestSchema` (`year` required, an integer in 1900 to 2100 or `null`; a missing key, `0`, a string and an extra key refused), `PlaceMemberPatchRequestSchema` (`pinColor` a palette key; an extra or missing key refused), `PlaceIdSchema` (a positive int4 from path text, like `TripIdSchema`), `PlaceKindSchema`, `PlaceCodeSchema(kind)` or a refinement on `{ kind, code }` (the code must be in that kind's catalog; the schema refuses `fr`, `FRA`, `ZZ` for countries, `PR` for states, `YELL` and `muwo` for parks).
Responses (each is the `data` payload; wrap with the existing `apiResponseSchema`): `PlacesResponseSchema` (`{ members, visits }`), `PlaceMemberSchema` (`{ id, displayName, pinColor, counts }`), `PlaceCountsSchema` (`{ countries, states, parks }`, non-negative integers, never null), `PlaceVisitSchema` (`{ memberId, kind, code, year }`, `year` integer or `null`), `PlaceVisitPutResponseSchema` (`{ visit, counts }`), `PlaceVisitDeleteResponseSchema` (`{ removed, counts }`), `PlaceMemberPatchResponseSchema` (`{ id, pinColor }`), plus the inferred types. The member strip needs no `userId`: do not include it (the payload must not reveal which member is which login).

Shape decisions the spec fixed, stated so you conform: `GET /places` returns members in `id` ascending order and visits ordered by `memberId`, then `kind` (country, state, park), then `code`; counts are computed by the server over catalog-valid rows only; error codes are `INVALID_INPUT` and `NOT_FOUND` only.

## `packages/contracts/placesCatalog.ts`

Data only: `PLACE_COUNTRIES` (195: the 193 UN member states plus observers `VA` and `PS`, keyed by ISO 3166-1 alpha-2; no territories, no `XK`, no `TW`), `PLACE_STATES` (51: the 50 states and `DC`; no territories), `PLACE_PARKS` (63: the officially designated National Parks only, NPS lowercase four-letter codes). Shapes: country `{ code, name, lat, lon }`; state `{ code, name, lat, lon }`; park `{ code, name, states: string[], lat, lon }` (`states` non-empty, primary first; each entry a States code or `AS` or `VI`). Each array is alphabetical by `name` under `Intl.Collator('en')`; coordinates have at most 4 decimals, `lat` positive north and `lon` positive east. A header comment records, per catalog, the source, its licence, its version or retrieval date, and the date the park list was last checked against the NPS list of 63. Sources must be public-domain or permissively licensed: ISO 3166-1 codes with English names from Unicode CLDR, membership from the UN member-states list (Unicode licence), country representative points from Natural Earth (public domain) or public-domain capital coordinates, state points from US Census centroids moved inside the state where the centroid falls outside, park coordinates and state codes from the National Park Service (public domain). No coordinates may be written from memory: a coordinate you cannot source is marked in your return message for the orchestrator, not guessed. PL1-C3 checks nine parks against fixed anchors with a 1.5 degree tolerance, and PL1-U2 (written by the implementer against the geometry) checks every anchor against its outline, so a wrong coordinate will surface; make it right here.
The catalog is not secret and not personal. No visit data appears anywhere in this file or in the migration (public repository).

## Rationale per invariant

- **Visits in the database, catalogs in code.** A catalog change must not need a migration, and a stale seeded table could disagree with the validator. The price is that a row may name a code a later catalog drops; the contract and routes treat such a row as invisible (not listed, not counted, deletable), which is why `place_code` has a shape check but no catalog check.
- **One row per member+kind+code, in the database.** The route upserts; two concurrent requests must not create two rows. The database decides.
- **Row means visited; NULL year means unknown.** "Visited, year unknown" must be distinguishable from "year 0" or "not visited". No `visited` boolean column exists, which would allow a row that says not visited.
- **Year range 1900 to 2100 in the database, current-year ceiling in the route.** A CHECK cannot read the date without breaking restore and dump/reload. The ceiling is `placeYearProblem` plus Postgres `CURRENT_DATE` in the route.
- **Pin colour stored as a key.** Hex values may be adjusted for contrast later without touching stored data.
- **Cascade from member to visits.** Nothing in the app deletes members; test fixtures and a possible future admin action do; visits are the member's own data and must not block it.
- **Nothing derived is stored.** No count, no "countries visited" column, no cached map position.

## Verification (to be run by you if you have a shell; otherwise specified for the orchestrator and recorded as NOT RUN)

| # | Command | Expected |
|---|---|---|
| 1 | `dropdb --if-exists b8_pl1_g1; createdb b8_pl1_g1; DATABASE_URL=postgresql://localhost/b8_pl1_g1 npx node-pg-migrate up -m migrations` | exit 0, `1794100000000_places` applied |
| 2 | SPEC.md acceptance #8 to #13 against `b8_pl1_g1` (substitute the database name) | each prints its expected value |
| 3 | `(cd apps/web && npx vitest run ../../packages/contracts/places.test.ts)` | passes, PL1-C1 to C7 |
| 4 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l)` | `0` |
| 5 | `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_pl1_g1 npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty)` | passes: the existing loyalty suites that insert members with no colour are unaffected |
| 6 | `dropdb b8_pl1_g1` | exit 0 |

Check first: `psql -Atc "show server_version"` (the cascade and trigger syntax you use must work on the repo's documented Postgres); that `place_visits` and `pin_color` are unused names (`grep -rn "place_visits\|pin_color" db migrations packages apps/web --include=*.sql --include=*.ts`); and that zod `strictObject`, `superRefine` and `ctx.addIssue({ code: 'custom', ... })` typecheck as in `packages/contracts/trips.ts`.
