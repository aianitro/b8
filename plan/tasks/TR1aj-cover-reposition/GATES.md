# TR1aj-cover-reposition — gate log

## Tier — Full (BUILD.md A8)
Two columns on `trip_covers` (migration `1795700000000_trip_cover_focus`), required contract field `coverFocus`, new PATCH handler on the cover route. Stated to the owner 2026-12-31. Owner decisions D1–D2 in ITEM.md.

## G0 — checks (orchestrator, 2026-12-31 [TOOL])
SPEC.md from spec-writer (fresh dispatch, read-only role; orchestrator saved its text verbatim).
- T1 `b8_tr1aj_throwaway|t` (migrated to `1795600000000_trip_covers`). T2 DATABASE_URL override as TR1ag. T3 psql ok. T4 prints 1.
- Every referenced existing test path and component present (`CoverBackdrop` in TripCoverControls.tsx).
- origin/main = local HEAD `57560a1`; newest migration on origin `1795600000000_trip_covers` (A0 Q7 settled).
- Dataless: only iCloud conflict copies under `apps/web/.next` and `.git/index N` (not sources).
- tsc runs with `--incremental false` (memory: tsc hangs on tsbuildinfo); #1 reads `npx tsc --noEmit --incremental false -p apps/web`.

## G0 — A0 (orchestrator answers to the spec's open questions; owner may override)
1. `coverFocus` REQUIRED, nullable — accepted (same reason as coverVersion); fixture churn is listed as expected edits.
2. Arrow keys move the view (ArrowDown raises y), step 5 — accepted.
3. Helper names fixed — accepted.
4. Thumbnail uses the same percentages, no per-surface conversion — accepted (owner D2).
5. PATCH with full `{x, y}` only, partial 400 — accepted.
6. No jsdom/testing-library dependency; stateless pieces + source scans + headless probe — accepted.
7. Timestamp `1795700000000` confirmed newest on origin.

## G0 — PASS
2026-12-31. Spec status DRAFT → FROZEN.

## G1 — contract-guardian
Done 2026-12-31 (no shell; orchestrator ran every check). Files: `migrations/1795700000000_trip_cover_focus.sql` (new), `db/schema.sql`, `packages/contracts/trips.ts` (`coverFocus` required-nullable on TripCoreShape; `checkTripCore` coverVersion null iff coverFocus null; `TripCoverFocusAxisSchema`, `TripCoverFocusSchema`, `TripCoverFocusRequestSchema`, `TripCoverFocusResponseSchema`; `TripCoverResponseSchema` untouched). Rationale in CONTRACT.md. Class: additive on the wire.
Guardian deviation, accepted: the REQUEST axis is 0..100 with no decimal limit (the spec's NC #10 PATCHes `33.333` and `0.004`); the route rounds once to two decimals before the write; stored/response axis enforces at most two decimals.

## G1 — checks (orchestrator, 2026-12-31 [TOOL], DATABASE_URL=b8_tr1aj_throwaway)
- up → down → up: all `Migrations complete!`; focus column count 2 → 0 (table still present, `t`) → 2.
- CHECKs (4): trip_covers_content_type, trip_covers_focus_x_range, trip_covers_focus_y_range, trip_covers_image_size.
- Inserts (rolled back): focus_x −0.01 / 100.01 and focus_y −0.01 / 100.01 → violates the named range check; 0 and 100 on each axis succeed; default insert reads `50.00|50.00`.
- `git status`: M db/schema.sql, M packages/contracts/trips.ts, ?? the one new migration.
- `tsc --noEmit --incremental false -p apps/web`: exit 2, errors confined to the new required key: producer `lib/tripsStore.ts` (2) and 15 test fixture files.

## G1 — A1 (orchestrator)
As TR1ag G1 A1: tsc red at G1 accepted because the failures are exactly the compile-time enforcement of the required key; the implementer fixes them; G2 requires tsc exit 0. Fixture edits limited to adding `coverFocus` (null, or a point where a photo is present) and listed in EVIDENCE.md. Untyped contract-test fixtures (`packages/contracts/trips.test.ts` core, `placesTerritories.test.ts` PL5-C6, `travelCities.test.ts`) also need `coverFocus: null`.

## G1 — PASS
2026-12-31. Lease closed; contracts frozen for this task.

## G2 — orchestrator re-run (2026-12-31 [TOOL], DATABASE_URL=b8_tr1aj_throwaway)
Implementer reported #1–#14 green (EVIDENCE.md; headless probe 38/38 desktop + 390 touch on a dropped scratch DB). Re-run here: tsc `--incremental false` exit 0; #8–#10 (coverFocus, coverReposition, coverUi, contracts trips) 4 files 209 passed; integration `app/api/v1/trips/` + `proxy.test.ts` 13 files 283 passed; #12 newest migration `1795700000000_trip_cover_focus.sql`; #13 empty.

## G2 — A2 (orchestrator, implementer flags)
1. `tripCover.test.ts` exact `pg_constraint` list gains the two focus CHECKs (not in the spec's expected-edit list) — accepted: forced by the frozen migration; the TR1ag four are still asserted.
2. New route cases in sibling `tripCoverFocus.test.ts` (T6 allows it); run by #6.
3. No new `useEffect` (NP-W8 pins the count): Escape is handled by the banner's `onKeyDown`; an Escape after focus leaves the banner does not cancel (Cancel still does) — accepted as a nit (N-A).
4. EVIDENCE.md prints money fields as a digest, not values (AGENTS.md rule) — accepted.

## G2 — PASS
2026-12-31.

## G3 — adversarial-reviewer REVIEW-1: ACCEPT_WITH_NITS (2026-12-31)
25 hypotheses, no BLOCK; N1–N4 in NITS.md. Inconclusive items resolved by the orchestrator [TOOL]: I1 `git diff -U0` of every edited existing test, minus `coverFocus` lines, shows only removed `coverVersion: null` lines re-added beside `coverFocus`, key-list comment lines, and the A2.1 constraint pin; no assertion weakened. I2 Add form hash pins: empty diff.

## G3 — A3 (orchestrator)
N3 fixed in-cycle: the banner's onKeyDown returns early while `coverBusy` (a Save in flight), so Escape and arrows wait like the disabled Cancel. One guard line in `TripItemHeader.tsx`; tsc 0, coverReposition/coverUi/newPlacesUi/inlineEdit 131 passed.

## G4 — PASS (2026-12-31 [TOOL])
`npm test` 217 files / 4481 passed; `npm run lint` 0 errors; `npm run build` exit 0; tsc 0 (after A3).
Cost: spec-writer ~116K, guardian ~106K, implementer ~258K, reviewer ~134K subagent tokens.
