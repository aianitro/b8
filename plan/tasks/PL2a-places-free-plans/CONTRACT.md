
# PL2a-places-free-plans — contract surface (G1) brief

Author: spec-writer, handed to contract-guardian. Orchestrator: open the contract lease for PL2a-places-free-plans BEFORE dispatching the guardian. Date: 2026-12-24.

## Change class (BUILD.md §9.2)

Expected **additive**, with one **widening** that is not a breaking change. The additions are one nullable column and its CHECKs, one optional key on two schemas and a few pure functions. The widening replaces the unique constraint `place_plans_place_date_key` on `(place_kind, place_code, plan_date, plan_precision)` with a unique EXPRESSION index of the same name that also includes the lower-cased name. Every row and every request valid before is valid after, and every PL2 response body stays byte-identical. Nothing is renamed or removed, and no existing row is rewritten. State the chosen class in the file you return. If you find the widening must be called "breaking" (for example a consumer of the old constraint name), say so and stop.

The Down is NOT lossless: it deletes free-form plans (they cannot be represented without the column). The migration header must give the `\copy` backup from SPEC.md "Rollback". The Up needs no CSV backup.

## Files changed

- `migrations/1794300000000_place_plan_names.sql` (new; the next free timestamp after `1794200000000_place_plans.sql`, the highest present; both `-- Up Migration` and `-- Down Migration`)
- `db/schema.sql` (the `place_plans` table mirrored: the column, its CHECKs, the new key, with the same comments; the old `UNIQUE (place_kind, place_code, plan_date, plan_precision)` text must no longer appear)
- `packages/contracts/placePlans.ts` (edited)
- `packages/contracts/placePlansFree.test.ts` (new; cases PL2a-C1 to PL2a-C9 of SPEC.md)
- `packages/contracts/placePlans.test.ts`: not edited unless an assertion pins the old key set of a plan (then the minimal change, reported)
- `packages/contracts/index.ts`: NOT touched (`export * from './placePlans'` already covers the new exports)

Not touched, by design: `packages/contracts/places.ts`, `placesCatalog.ts`, `PlacesResponseSchema`, `place_visits`, `household_members`, the registry, the routes, the store, the page, the components (the implementer's).

## Database requirements

Names are fixed by SPEC.md acceptance #8 to #12; say so if you change one.

`place_plans.place_name` TEXT NULL. NULL means a catalog plan. A non-NULL value means a free-form plan, whose existing `(place_kind, place_code)` is the PARENT.

CHECK constraints (the database is the backstop; the contract is the stricter gate). Name them `place_plans_name_check` (or split into a few and say so):
- `place_name IS NULL OR place_kind IN ('country','state')` (a park cannot be a parent). The existing `place_plans_code_shape` already makes the code two upper-case letters for those kinds.
- a non-NULL name has `char_length` between 1 and 60 (code points, not bytes: 60 two-byte letters accepted, 61 refused).
- a non-NULL name has no leading or trailing space, no run of two spaces, and no control character (`[[:cntrl:]]`, covering tab, newline, NUL and the C0 range).

The database does NOT check NFC, the Unicode categories Cf, Co, Cn, or NBSP and other non-ASCII whitespace; that is the contract's job (`normalizePlanName`). Say so in the header.

Uniqueness key: ONE key, decided by the database, named `place_plans_place_date_key`, with semantics: `(place_kind, place_code, plan_date, plan_precision, name key)` where the name key is the lower-cased name for a free-form plan and a fixed sentinel for a catalog plan (no real name can be empty because of the CHECK, so `''` is safe). The key must make two catalog plans of the same `(kind, code, date, precision)` collide, which a plain UNIQUE over a nullable column does not (acceptance #10 `catalogdup=1`, #11, #12). `lower()` is the case rule; full Unicode case-folding is a non-goal. The route inserts in one statement and maps SQLSTATE 23505 to the existing 400, as before. Note for the implementer, not for you: `ON CONFLICT ON CONSTRAINT place_plans_place_date_key` in `apps/web/lib/placePlansStore.ts` stops working when the constraint becomes an index; that is the implementer's.

Up: add the column, add the CHECKs, drop the old constraint, create the new index (all in the one migration, in an order that works with data present; a unique index creation over existing catalog rows cannot fail because they were already unique). Nothing else changes: the memberless-plan trigger, the member table, indexes and `place_visits` are untouched. No row is seeded.

Down (works with data present): delete free-form plans (rows with a non-NULL `place_name`; their member rows cascade; the deferred memberless trigger finds the plan gone and returns), drop the CHECKs and the new index, drop the column, recreate `place_plans_place_date_key` as the PL2 UNIQUE constraint on `(place_kind, place_code, plan_date, plan_precision)` (acceptance #12 expects `pg_constraint.contype` `u` for it). Catalog plans and their members survive unchanged.

Check first: `grep -rn "place_name\|place_plans_place_date_key" db migrations packages apps/web --include=*.sql --include=*.ts` (the column name is unused; the only references to the key are the migration, the schema and the store); `psql -Atc "show server_version"` (the syntax you use must work on the repo's Postgres).

Invariants and why:
- **A catalog plan's identity is unchanged.** Its column values and key are exactly PL2's.
- **A free-form plan is a plan whose place is the parent.** One table and one trigger keep the member cascade, the memberless rule and the date rules as they are.
- **The key carries the name.** Different names on one parent and date are different plans; a case or spacing variant is the same plan.
- **The Down loses only what it must.** Free-form plans cannot be kept; nothing else is lost.

## `packages/contracts/placePlans.ts`

Layering unchanged: `zod`, `./places`, `./placesCatalog` only; no clock, no `localeCompare`, no `Intl.Collator`. Header comment gains the free-form paragraph (one place, stated once).

Constants: `PLACE_PLAN_NAME_MAX = 60` (code points).

Pure functions (signatures; none reads a clock):

```ts
/** The one decision on a typed place name. Returns the NORMALISED name (NFC, trimmed of Unicode White_Space, every internal run of whitespace collapsed to one U+0020, case preserved) or null (refused). Refused: a non-string; empty after normalisation; more than PLACE_PLAN_NAME_MAX Unicode code points; any code point of the ORIGINAL input in Unicode category C (Cc, Cf, Cs, Co, Cn), so a tab or newline is refused rather than collapsed. Idempotent. */
export function normalizePlanName(raw: unknown): string | null;

/** The contract's statement of the uniqueness comparison: the normalised name lower-cased. The database's lower() is the authority; a test pins them equal on the fixtures. Throws RangeError for a name normalizePlanName refuses. */
export function planNameKey(name: string): string;

/** The place label shown for a plan: 'Kyoto, Japan' (name, comma, parent catalog name) for a free-form plan, the catalog name for a catalog plan; null when the (kind, code) is not in the catalog. */
export function planPlaceLabel(plan: Pick<PlacePlan, 'kind' | 'code' | 'name'>): string | null;
```

`comparePlans` gains the name tie-break (Q5 in SPEC.md): after `planStart`, day-before-month, kind and code, a plan with no name sorts BEFORE a named plan; named plans sort by the stored name in Unicode CODE POINT order (not UTF-16 code unit order, not locale, not case-folded); then `id`. Its `Pick` input type gains the optional `name`. It must equal the database ORDER BY used by the store (`COLLATE "C"` on a UTF-8 database orders by code point).

Schemas (all `z.strictObject`, as now):
- `PlanWriteRequestSchema` gains an OPTIONAL key `name`. A request with no `name` parses exactly as today. With `name`: it must satisfy `normalizePlanName` (the parsed output carries the NORMALISED name), `kind` must be `country` or `state` (issue on `kind`), and `code` must be in the kind's catalog (the existing issue on `code`). `name: null`, `name: ''` and a non-string `name` are refused. An extra key is still refused.
- `PlanSchema` gains an OPTIONAL key `name`, present only on a free-form plan. When present: non-empty, already normalised (`normalizePlanName(name) === name`), `kind` `country` or `state`. When absent the parsed object has NO `name` key (not `undefined`, not `null`), so `JSON.stringify` of a catalog plan is byte-identical to PL2's.
- `PlansResponseSchema`, `PlanCreateResponseSchema`, `PlanDeleteResponseSchema`, `PlanVisitedResponseSchema` unchanged in shape; they use the extended `PlanSchema`.

Shape and semantic decisions the spec fixed, stated so you conform:
- On the wire, `kind` and `code` of a free-form plan are the PARENT's. There is no `parentKind` or `parentCode` field.
- A catalog plan never has a `name` key in any request echo or response.
- Endpoints, paths, envelopes, statuses and error codes are exactly PL2's (header comment: unchanged, one line each).
- Mark visited on a free-form plan writes the visit for the PARENT `(kind, code)` with PL2's year rule; the name is discarded (header comment states it).

## Test file `packages/contracts/placePlansFree.test.ts`

Cases PL2a-C1 to PL2a-C9 of SPEC.md "Named test cases", with every `today` a literal. No clock. Include a self-check that for a table of at least 20 names `normalizePlanName` is idempotent and `planNameKey` is equal for case or spacing variants and different for different names. The existing `placePlans.test.ts` runs untouched and green (every PL2 body still parses and serialises identically).

## Rationale per invariant

- **Optional `name`, absent for catalog plans.** Every PL2 payload, test fixture and consumer stays valid and byte-identical; the strict schemas stay strict; no version bump.
- **Parent is `kind`/`code`.** One pin rule, one catalog check, one mark-visited rule; the typed text is a label, not an identity of a place in the catalog.
- **Normalisation in the contract, a backstop in the database.** The route, tests and form share one function; the database CHECKs stop a hand-written row from breaking the display and comparison rules.
- **Code-point order for names.** UTF-16 order differs from the database's byte order on astral characters, and a comparator that disagrees with the ORDER BY makes lists unstable.
- **Down deletes free-form plans.** The alternative (keeping them as catalog plans on the parent) would turn a typed plan into a different plan and could collide with an existing catalog plan; loss with a documented backup is the safer failure.

## Verification (to be run by you if you have a shell; otherwise specified for the orchestrator and recorded as NOT RUN)

| # | Command | Expected |
|---|---|---|
| 1 | `dropdb --if-exists b8_pl2a_g1; createdb b8_pl2a_g1; DATABASE_URL=postgresql://localhost/b8_pl2a_g1 npx node-pg-migrate up -m migrations; echo "exit=$?"` | `exit=0`, `1794300000000_place_plan_names` applied |
| 2 | SPEC.md acceptance #8 and blocks A to D against `b8_pl2a_g1` (substitute the database name in `P` and `U`) | `1`; block A `seed=0`, nine `exit=1`, `edge1=0 edge2=0 edge3=1`, `rows=2`; block B `catalog=0 catalogdup=1 free=0 freecase=1 freespace=1 other=0 month=0 parent=0 date=0`; block C `down=0`, `up=0`, `2\|0\|1,2`, `members=3`, `catalogdup=1`; block D `down=0`, `0`, `2`, `u`, `members=3`, `catalogdup=1`, `up=0`, `0` |
| 3 | `(cd apps/web && npx vitest run ../../packages/contracts/placePlans.test.ts ../../packages/contracts/placePlansFree.test.ts)` | passes; the PL2 file untouched |
| 4 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l)` | `0` |
| 5 | `git diff --quiet HEAD -- packages/contracts/places.ts packages/contracts/placesCatalog.ts packages/contracts/index.ts; echo "exit=$?"` | `exit=0` |
| 6 | `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_pl2a_g1 npx vitest run --config vitest.integration.config.mts app/api/v1/places/places.test.ts app/api/v1/loyalty)` | passes (PL1 places and loyalty suites unaffected). `app/api/v1/places/plans/plans.test.ts` may fail ONLY on the store's `ON CONFLICT ON CONSTRAINT` until the implementer fixes it; record that, do not fix the store. |
| 7 | `grep -c "UNIQUE (place_kind, place_code, plan_date, plan_precision)" db/schema.sql` | `0` |
| 8 | `dropdb b8_pl2a_g1` | exit 0 |

Check first: `psql -Atc "show server_version"`; that `place_name` is an unused column name on `place_plans`; that the zod 4 `strictObject`, `superRefine`, `ctx.addIssue({ code: 'custom', ... })` and `String.prototype.normalize` and `\p{...}` regexes with the `u` flag typecheck and run as in the rest of `packages/contracts`.

