# TR1ag-trip-cover-photo — gate log

## Tier — Full (BUILD.md A8)
New table `trip_covers` (migration `1795600000000_trip_covers`), additive contract field `coverVersion`, new route `/api/v1/trips/[id]/cover`. Stated to the owner 2026-12-31. Owner decisions D1–D3 in ITEM.md.

## G0 — checks (orchestrator)
SPEC.md from spec-writer (fresh dispatch; the role has no Write tool, orchestrator saved its text verbatim).
Measured 2026-12-31 [TOOL], before any change:
- Every referenced existing path present (5 UI suites, giftSurfaceWiring, integration config incl. `proxy.test.ts`, testDbGuard, receipt.test.ts, registry, TripItemHeader.tsx, TripItemsList.tsx, TripSummarySchema/TripDetailSchema in contracts/trips.ts).
- T1 throwaway `b8_tr1ag_throwaway` created, migrated to `1795500000000_retirement_balance_age`. T2: `DATABASE_URL` exported in the shell overrides `apps/web/.env.local` (which names the local dev DB) for `migrate:*`; every DB command in this task runs with `DATABASE_URL=postgres://localhost/b8_tr1ag_throwaway`. T3 psql at /opt/homebrew/bin/psql.
- Dataless 0; `* 2.*` = 2 known ignored PL2 copies (tolerated).
- Vacuity: a stub route returning 200 without storing fails NC #9–#12; a loader joining the bytes fails #13; a join into the money aggregate fails #14; a header that drops the cover on PATCH fails #14b.

## G0 — A0 (orchestrator, spec-writer open questions, owner may override)
1. List thumbnail reuses the stored photo (lazy-loaded), no second stored size — accepted (stated non-goal).
2. Remove photo confirms ("Remove cover photo?" Remove/Keep), no Undo — accepted (ITEM.md allowed confirm or Undo).
3. Whether a required output key is additive or breaking under §9.2, and fixture churn — contract-guardian rules.

## G0 — PASS
2026-12-31. Spec status DRAFT → FROZEN.

## G1 — contract-guardian
Done by contract-guardian 2026-12-31 (no shell; orchestrator ran every check). Files: `migrations/1795600000000_trip_covers.sql` (new; table + owned sequence `trip_cover_version_seq`, column `version` = coverVersion, bumped by `nextval` on every upsert), `db/schema.sql`, `packages/contracts/trips.ts` (`coverVersion` required-nullable on TripCoreShape → Summary + Detail; `TripCoverVersionSchema`, `TripCoverResponseSchema`). Rationale in CONTRACT.md. Class: additive on the wire; key required so a producer that omits it fails to compile (NC #14b).

## G1 — checks (orchestrator, 2026-12-31 [TOOL], DATABASE_URL=b8_tr1ag_throwaway, Postgres 16.14)
- up → down → up: all `Migrations complete!`; after down `to_regclass('trip_covers') is null, to_regclass('trip_cover_version_seq') is null` = `t|t` (sequence dropped with the table); after the second up `t`.
- Constraints (4): trip_covers_content_type, trip_covers_image_size, trip_covers_pkey, trip_covers_trip_id_fkey.
- Inserts: svg type → violates check constraint "trip_covers_content_type"; empty image and 4194305 bytes → violates "trip_covers_image_size".
- `grep -c "CREATE TABLE trip_covers" db/schema.sql` = 1. No committed migration edited.
- `npx tsc --noEmit --incremental false -p apps/web`: 19 errors, all the new required key: producer `lib/tripsStore.ts` (2) and 14 test fixture files (antarcticaUi, placeSearchUi, territoryUi, travelCitiesUi, inlineEdit, newPlacesUi, placeDateUi, travelPage, travelPageUi, travelUndatedUi, tripItemFormMarkup, tripBudgetUi, tripSuggestUi, tripsUi).

## G1 — A1 (orchestrator)
BUILD.md §7.2 asks tsc green at G1. Deviation accepted: the failures are exactly the compile-time enforcement the guardian chose for NC #14b, confined to one store file and fixtures. The implementer fixes them; G2 requires tsc exit 0. Fixture edits limited to adding `coverVersion: null` (or a number where a test needs a photo); not counted as weakened assertions under acceptance #10, but listed in EVIDENCE.md.

## G1 — PASS
2026-12-31. Lease closed; contracts frozen for this task.

## Implementer — changed existing assertions (acceptance #10 rule; details and reasons in EVIDENCE.md)
- `lib/travel/placeDateUi.test.ts` TR1U-U1 (T6 hash): now asserts exactly one "Add cover photo" button and one file input, cuts both out, and compares the rest to the SAME pinned hash (unchanged value). The spec adds that control to the no-photo head.
- Exact response-key pins gain `coverVersion` (integration, regression only): `trips.test.ts` T1A-I1, `travelItems.test.ts` TV1-I2 (2 cases), `tripBudget.test.ts` T1C-I8, `tripSuggest.test.ts` T1B-I14.
- Fixture-only `coverVersion: null` additions (G1 A1): the 14 files tsc named, plus `lib/domain/travelItems.test.ts`.
- OPEN, not done by the implementer: three contract test files under `packages/contracts/` (`trips.test.ts`, `placesTerritories.test.ts`, `travelCities.test.ts`) need the same `coverVersion: null` fixture key; acceptance #2 fails with 10 failures until they get it. The edit was refused by the permission layer and was not routed around.

## G1 — return (cycle 1 of G1, 2026-12-31)
Implementer report: acceptance #2 fails 10 cases in `packages/contracts/{trips,placesTerritories,travelCities}.test.ts` — fixtures parsed at run time lack the new required `coverVersion` (not covered by `tsc -p apps/web`, so G1's consumer sweep missed them). Contract surface → guardian, lease reopened. Implementer did not edit (hook refused), correctly.
Guardian added `coverVersion: null` to the three fixtures (diff: +1, +1, +2 lines). Orchestrator sweep `grep -ln "TripSummarySchema|TripDetailSchema|TripSummary|TripDetail" packages/contracts/*.test.ts` lists only those three. G1 re-PASS 2026-12-31; lease closed.

## G2 — orchestrator re-run (2026-12-31 [TOOL], DATABASE_URL=b8_tr1ag_throwaway)
- #1 tsc exit 0. #2 `npm test -w @b8/web`: 214 files, 4414 passed, exit 0. #3 down → `t` (gone), up → `t`. #4 four constraints as at G1.
- #5 + proxy: 2 files, 26 passed. #6/#7/#8/#10: 8 files, 170 passed. #9 `1`. #11 lint exit 0 (5 older warnings), build exit 0.
- `git status --short` reviewed: only declared files, the G1 A1 fixture files, `lib/domain/travelItems.test.ts` fixture, and four integration suites whose exact key lists gained `coverVersion` (listed by the implementer). No stray `* 2.*`.
- Read route.ts and the tripsStore diff: magic-number check via unchanged `checkReceipt`, upsert with `nextval`, FK 23503 → 404, scalar subquery on `version` only.
- Screenshots (sips -Z 900) d2 desktop hero, p2 390 px hero, d10 list: hero text legible on scrim, ⋯ reachable, thumbnail only on the photo row.
## G2 — PASS

## G3 — adversarial-reviewer REVIEW-1: ACCEPT_WITH_NITS (2026-12-31)
20 hypotheses, all REFUTED (XSS via type, truncation, version reuse, same-ms collision, producers dropping coverVersion, aggregate multiplication, bytes in list, header state, z-order, phone targets, 390 overflow, HEIC, transparent PNG, upscale/0 px, thumbnail shift / 0 version, gift leak, auth, bad ids, weakened assertions, receipts untouched). Nits N1–N4 → NITS.md. No scope violations.
## G3 — PASS

## G4 — integration (orchestrator, 2026-12-31 [TOOL])
- Inconclusive 1: `DATABASE_URL=…b8_tr1ag_throwaway npm exec -w @b8/web -- vitest run --config vitest.integration.config.mts app/api/v1/trips/` → 11 files, 259 passed (tripCover #13 green with the other suites' rows present).
- Inconclusive 2: EVIDENCE.md probe lines cover 4000×3000 upload (stored 141407 bytes, hero without reload), rename on the hero, Replace, Remove with confirm, scrollWidth 390 on /travel and /travel/[id], Add and ⋯ 44 px.
- Root `npm test` = `npm run test -w @b8/web`: 4414 passed at G2, no code change since. tsc 0, lint 0 errors, build 0, migrate up/down/up clean (G2).
- No money-like figure in the diff or new files. Cost line: spec-writer ~114k, guardian ~103k + ~97k, implementer ~276k, reviewer ~124k subagent tokens.
## G4 — PASS — ready to commit on the owner's go-ahead.
