# TV1-travel-unify — gate log

## Tier — Full (BUILD.md A8)
Merges three tables' worth of data (trips, place_plans, place_visits) into one record: migration with
data conversion, contract changes in trips.ts / places.ts / placePlans.ts, route moves, and the FW1
fare watch (outbound SerpApi + push) re-pointed. Stated to the owner 2026-12-25; owner decisions D1–D10
in ITEM.md.

## G0 — PASS 2026-12-25 (orchestrator), sub-task TV1a
SPEC.md from spec-writer (fresh dispatch; persisted verbatim, amendments appended). Split TV1a (data) →
TV1b (pages) → TV1c (fare watch) → TV1d (retire old); only TV1a specified in full.
Toolchain: T1 `1`; T4 `1`; T5 `0`; T7 `0` dataless; T8 port free, `.next/dev` removed, gift script
`OK H1-H27` exit 0. T2/T3 at G1.
- A0a owner D11: `trips.needs_confirm` — unanswered past plans stay upcoming "Did you go?".
- A0b owner D14 (TV1b): Nights & Miles "Trips" tab → "Bookings".
- A0c owner D13 (TV1b): sidebar one Travel row, no Nights & Miles row.
Frozen.

## G1 — RETURN 1 2026-12-25 (contract-guardian, nothing written)
B1 visit years 1900–1999 vs trips 2000–2100: prod has such visits (read-only check) → A0d option (a),
widen the period year to 1900, roll-up stays 2000+. Minor: A0e (#8 `1|1`, explicit converted ids +
setval, Q8 VALUES name table). Guardian has no shell: orchestrator runs G1 commands after authoring.

## G1 — PASS 2026-12-25 (orchestrator ran the commands; guardian has no shell)
Files: migration `1794600000000_travel_items.sql` (up+down), `db/schema.sql`, `packages/contracts/{trips,
travel,index}.ts`, `travel.test.ts` (new), `trips.test.ts`, CONTRACT.md (class breaking-controlled, 15
deviations accepted; notably new `trip_conversion_origins` provenance table, CHECK
`trips_confirm_needs_date`, map members carry no display name, `trips.ts` imports places/placePlans).
Results: contracts suite 21 files / 846 tests green; contracts tsc 0 errors; eslint exit 0; fresh
`b8_tv1a_throwaway` up/down/up exit 0, 3 new tables. Scale check (927 visits, every catalog place × 3
members, years NULL/1984/2019/current): converted visit items = distinct (place, year) `t`; 248 undated,
210 went, 232 at 1984, 0 items without a place; down leaves 0 trips. Blocks C–F need the implementer's
fixture files and run at G2 with the guardian's post-V9 literals (CONTRACT.md / its report).
Web `tsc` expected red until consumers are adapted. Lease closed. Contracts frozen.

## G2 — RETURN 1 2026-12-25 (implementer self-report: #1, #13/#14, #25 red)
B1 tsc only in out-of-scope consumer files; B2 fixture V3 unstorable (unique member+place); B3 Block D
final query invalid SQL; B4 placePlansStore throws on undated items. Orchestrator added B5: picker cap
vs hundreds of undated converted items. All → A2. Contracts untouched.

## G2 — PASS 2026-12-25 (orchestrator, after A2)
Implementer's run: all 25 acceptance commands green under A2 (#16/#20/#21 print only A2-exempt files);
conversion table and Block C–F literals in EVIDENCE.md. Orchestrator re-ran: dataless 0; web tsc 0;
unit suite 179 files / 2498 tests; fresh throwaway DB, integration trips+travel+places 11 files / 189
tests (+19 conversion tests skipped off `b8_tv1a_conv`, green in the implementer's #10); money scan of
the diff and untracked files clean.

## G3 — ACCEPT_WITH_NITS 2026-12-25 (adversarial-reviewer, fresh)
23 hypotheses, 22 refuted by reading, nits N1–N5 in NITS.md. Inconclusives settled by the orchestrator:
I1 prod read: ~113 distinct visit (place, year) groups, 7 trips, 3 unlinked plans → under picker cap, N1
stays a nit. I2: the only removed assertion is the 2000-floor year case, replaced per A0d. I3 prod-dump
dry run DENIED by the permission classifier (copying prod data locally); replaced by read-only prod
checks: visits 98 country / 75 state / 61 park, 3 plans all typed names (max 41 chars), 0 trips needing
a fare-watch merge. Scale run at G1 covered every catalog code.

## G4 — PASS 2026-12-25 (orchestrator), TV1a
eslint apps/web packages/contracts: 0 errors (3 pre-existing warnings in untouched files); `npm run build`
exit 0; web tsc 0 and unit suite 179 / 2498 (G2); pre-commit hook runs the suite again. Committed on local
main ONLY — per SPEC Rollout, not pushed until TV1b is G4-PASS and committed. Next: TV1b spec.

## TV1b — Tier Full (sub-task of TV1; no contract change declared)
## G0 — PASS 2026-12-25 (orchestrator), TV1b
SPEC-TV1b.md from spec-writer (fresh dispatch, persisted verbatim, amendments appended). Contracts: none.
Toolchain on HEAD `8267cb0`: T1 `1`; T3 `1`; T4 `1`; T5 `0`; T6 `0` dataless; T7 port free, `.next/dev`
removed, `OK H1-H27`; T8 baselines N0=179 files, M0=2498 tests, R0=106 `ƒ /api/v1/` lines.
- A0a owner: Travel row LAST in the sidebar.
- A0b owner: push TV1a+TV1b together after TV1b G4 + owner go, not waiting for TV1c (new fare watch
  unavailable meantime; no dead control).
- A0c owner confirms defaults: `who` filters map + lists; Past by start date; pending stays flagged.
- A0d block S allows additions to lib/travelStore.ts and lib/fareWatchStore.ts.
G1 skipped: no contract change (any need → return to G0/G1). Frozen.

## G2 — PASS 2026-12-25 (orchestrator), TV1b
Implementer: 16/18 green; #14 (whole-file scan hits pre-existing lines) and #18 (two old Ui tests that read
deleted pages) ruled by A1. Orchestrator found two ADDED `Fare $<n>` literals in tests → rewritten via
`formatFarePrice` (one tsc slip fixed). Orchestrator re-ran: dataless 0; frozen paths untouched (only a new
test under app/api/v1/travel); web tsc 0; unit 181 files / 2601 tests (4 source-scan timeouts under load,
the 4 files pass alone: 59/59 — known flake); integration 75 files / 782 tests (+19 conversion skipped);
gift script `OK H1-H28`; build exit 0 with `/travel`, `/travel/[id]`, `/travel/miles`. Phone probe 390 px
scrollWidth 390 on every URL (implementer's EVIDENCE-TV1b.md).

## G3 — ACCEPT_WITH_NITS 2026-12-25 (adversarial-reviewer, fresh), TV1b
26 hypotheses, no BLOCK; nits N1–N5 in NITS.md, N1 fixed in-cycle. Inconclusives run by orchestrator:
I1 removed assertions: 80 lines over 16 files, every file has its EVIDENCE-TV1b.md entry; I2 store diffs
additions only (no `-` lines); I3 one remaining `filesUnder('app/travel')` in loyaltyNits.test.ts — wider
scan (stricter), accepted; 5/5 loyalty Ui suites narrowed to app/travel/miles. I4/I5 covered by H28b.

## G4 — PASS 2026-12-25 (orchestrator), TV1b
eslint of the new/edited page, component and lib files: no errors; `npm run build` exit 0 (`/travel`,
`/travel/[id]`, `/travel/miles`); travel unit tests 112 green after the N1 fix; web tsc 0; full suite in
the pre-commit hook. Committed on local main with TV1a; push of both awaits the owner's go-ahead and the
migration-header backups.

## TV1c — Tier Full (migration re-keying fare watches, contract change, outbound SerpApi surface)
## G0 — PASS 2026-12-26 (orchestrator), TV1c
SPEC-TV1c.md from spec-writer (fresh dispatch, persisted verbatim, A0a/A0b appended). Toolchain on HEAD
`22f796c`: T1 `1`; T2 `up 1` exit 0; T4 `1`; T5 `0`; T7 `0` dataless; T8 port free, `OK H1-H28`. T3 at G1.
Prod has 0 fare watches (read-only, 2026-12-26). Frozen.

## G1 — PASS 2026-12-26 (orchestrator ran the commands; guardian has no shell), TV1c
Files: migration `1794700000000_trip_fare_watch.sql` (up+down), `db/schema.sql`, `packages/contracts/
fares.ts`, `fares.test.ts` (5 literals re-keyed, 44 new), CONTRACT.md "## TV1c" (class breaking-controlled,
deviations 1–4 accepted, incl. new provenance table `trip_fare_watch_origins`). Results: contracts 21 files
/ 890 tests; contracts tsc 0; eslint exit 0; fresh `b8_tv1c_g1` up/down 1/up 1/down 2/up 2 all 0; tables
`t|t|t`, plan_id columns `0`; down 1 `t|t|t`; up3 0. Rulings → A1 (#16 import exempt; fares.test.ts frozen).
Blocks C–F at G2 with the implementer's fixtures. Lease closed. Contracts frozen.

## G2 — PASS 2026-12-26 (orchestrator), TV1c
Implementer: 23/25 as specified; #16 and #23 ruled by A2. Orchestrator re-ran: dataless 0; money scan of
added lines clean; frozen files (migration, schema, fares.ts, fares.test.ts) unchanged since G1 (mtimes
before the G1 log); web tsc 0; unit 182 files / 2675 tests; fresh DB migrate exit 0, integration 75 files /
840 tests (+31 conversion tests skipped off their own DBs, green in the implementer's #10); gift script
`OK H1-H28`; build exit 0 with `/api/v1/trips/[id]/fare-watch`. Phone probe 390 px in EVIDENCE-TV1c.md
(form not seen live: no SERPAPI_KEY by design).

## G3 — ACCEPT_WITH_NITS 2026-12-26 (adversarial-reviewer, fresh), TV1c
29 hypotheses, no BLOCK; N1–N4 in NITS.md (N4 fixed). Inconclusives run by orchestrator: I1 TV1c+TV1a
down 2 with data on b8_tv1c_conv `down2-data=0`, `t|0`; I2 body sentence identical to FW1; I3
`grep-exit=1`; I4 every FW1-I id carried over (`diff` 0).

## G4 — PASS 2026-12-26 (orchestrator), TV1c
Build exit 0 and full suites at G2; comment-only change since; pre-commit hook reruns the unit suite.
Pushed on the owner's standing go-ahead ("push once the review passes").

## TV1d — Tier Full (data-destructive migration, contract removals, public route removals)
## G0 — PASS 2026-12-26 (orchestrator), TV1d
SPEC-TV1d.md from spec-writer (fresh dispatch; one network interruption, resumed; spec extracted
verbatim from its transcript). Toolchain on HEAD `fc47d6d`: T1 `1`; T2 `1`; T3 `1794700000000_trip_fare_watch.sql`;
T4 `0`; T5 `1`; T6 `0`; T7 `0`; T8 port free, `OK H1-H28`; T9 N0=182, M0=2675, R0=106.
A0a #10 counts non-comment lines; A0b owner defaults (D15) + push gated by backup confirmation; A0c server
paths. Frozen.

## G1a — PASS 2026-12-26 (migration + schema only; orchestrator ran the commands), TV1d
Migration `1794800000000_retire_old_places.sql`: BACKUP `6`, RESTORE `7`, Up-only cascade `0`,
household_members `0` (A1a). Block D: `ref-up=0 dn-up=0 dn-down=0 struct-diff=0`, `5`. schema.sql: `5`
tables removed, `0` added; pin-colour function `1`, trigger `1`. Contracts not trimmed (guardian has no
search/delete) → order changed by A1b (implementer first, G1b trim after). Lease closed for the
implementer pass; reopens at G1b.

## Implementer pass (A1b) — 2026-12-26, TV1d
apps/web done against untrimmed contracts: #1 0, #3 0, #4 890 green, #6 apps clean, #7–#9 ok, #10 A1a
`0 0`, #11 all 16 lines, #12 struct-diff 0 / 5, #13 restore-same 0 / t, #14–#16 green (members + retire 28
tests, mutation probe ok), #17 181 files / 2656 tests, #18–#20 ok (`OK H1-H28`, routes 100 = R0−6), #22–#25
ok. #2 and #21 ruled by A2. Block X: 69 DEAD exports → G1b input (EVIDENCE-TV1d.md / implementer report).

## G1b — PASS 2026-12-26 (contracts trimmed; orchestrator ran the commands), TV1d
placePlans.ts down to 7 exports (Block Z set), places.ts old-model exports removed or un-exported
(incl. PlaceVisitSchema after one Block X hit). Contracts 21 files / 742 tests; filtered tsc 0 (A2a);
Block X `scan-done` only; Block Z clean; eslint 0. Accepted coverage loss: member strict-object /
patch-response extra-key and visit-schema cases in PL1-C7 (schemas no longer exported; PATCH response
covered by members.test.ts). Lease closed. Contracts frozen.

## G2 — PASS 2026-12-26 (orchestrator), TV1d
Implementer final rerun after G1b: all 25 commands as specified (under A1a, A2); block C/D/E literal.
Orchestrator re-ran: dataless 0; money scan of added lines clean; web tsc 0; unit 181 files / 2506 tests
(drop from 2675 itemised in EVIDENCE-TV1d.md: 20+2 app tests, 148 contract-test trims, +1); gift script
`OK H1-H28`; build `ƒ /api/v1/` lines 100 = R0 − 6. 3 eslint warnings in places.ts (schemas used only
as types) → nit.

## G3 — ACCEPT_WITH_NITS 2026-12-26 (adversarial-reviewer, fresh), TV1d
22 hypotheses, no BLOCK; N1–N5 in NITS.md. Inconclusives run read-only on prod by the orchestrator:
I1 no rewrite-rule (view) dependency and no outside FK into the old tables (both empty); I2 prod column
order equals the Down's for all five tables. Live counts before backup: place_visits 234, place_plans 3,
place_plan_members 7, trip_conversion_origins 116, trip_fare_watch_origins 0.

## G4 — PASS 2026-12-26 (orchestrator), TV1d
Build exit 0 (100 api routes), web tsc 0, unit 2506, integration 801, gift `OK H1-H28` at G2; no code change
since. Committed on local main. PUSH WAITS for the owner's backup run and the orchestrator's CSV count
check (Rollout steps 2–4).

## Rollout — backups verified 2026-12-26 (orchestrator), TV1d
Owner ran the header backups on the server (`~/b8-backups/tv1d-2026-12-26`, mode 700/600). CSV lines − 1
equal live counts re-read at check time: place_visits 234, place_plans 3, place_plan_members 7,
trip_conversion_origins 116, trip_fare_watch_origins 0. `full-before-tv1d.dump` present, `pg_restore -l`
lists TABLE DATA for all five tables. Push cleared.

## TV1e-nits — intake 2026-12-26 (orchestrator)
Owner: "fix the TV1d nits". Tier Full (packages/contracts edits, contract-guardian only), no runtime change; spec-writer
skipped, exact edits given to the guardian. Scope: N3 (PL2b-C8 imports exactly `./places`), N4 (three un-exported schemas
in places.ts become plain types; names unchanged). N1/N5 won't fix (migration applied on prod 2026-12-26T06:44Z), N2 done.

## TV1e-nits — G1/G2/G3/G4 2026-12-26
G1 guardian edits under lease (opened/closed twice; second pass comments only). G2 contracts vitest 21 files / 742,
web tsc 0, web unit 181 / 2506, eslint places.ts + tests 0 problems. G3 ACCEPT_WITH_NITS: shapes identical to HEAD
(I1 resolved: no optional/nullish in the old schemas), no reference to removed names, catalog-check claim true
(fill.ts, pins.ts, TravelMapFactSchema); N1–N3 stale comments fixed in-cycle; N4 logged. G4 PASS.
