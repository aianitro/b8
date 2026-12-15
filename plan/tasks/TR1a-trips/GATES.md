# TR1a-trips — gate log

## Tier — Full (BUILD.md A8), stated to the owner 2026-12-15
New tables + migration, new contracts, write routes on transactions' trip link, money arithmetic
(estimate/actual/roll-up). Owner decisions D1–D4 in ITEM.md (answers 1A/2A/3A, /trips page).

## G0 — PASS 2026-12-15 (orchestrator)
Spec from spec-writer (fresh dispatch), persisted verbatim. Paths referenced verified to exist
(giftReadPath, giftSurfaceRegistry, gifts-surface-check.mjs, secondUserTestKit, transactionDetail,
testDbGuard, loyaltyDelete.test, giftSurfaceWiring.test, screenshots.mjs, loyalty.test.ts:414 pin).
Amendments A0.1–A0.4 (figures scrubbed, T6 excludes .next, lint bar exit 0, toolchain measured).
Baseline unit 146 files / 1564 tests; gifts script OK H1-H25. Frozen (`.frozen`).

## G1 — PASS 2026-12-15 (orchestrator ran every check; guardian had no shell)
Class additive. Files: migrations/1793800000000_trips.sql, db/schema.sql (append),
packages/contracts/trips.ts + trips.test.ts, index.ts (+1 export). Local and prod Postgres 16.14
(SET NULL (col) needs 15+); prod has no `trips` relation. Scratch b8_tr1a_g1: up / down (tables 0) /
up (tables 3) clean. Raw SQL: second link → 23505 trip_charges_transaction_key; link to another
trip's line → trip_charges_line_same_trip_fkey; mixed precision → trips_end_text_shape; end<start →
trips_end_not_before_start; line delete leaves link with line_id NULL; trip delete → links 0,
transactions 2 kept. Contract tests 46/46; contracts tsc non-test errors 0; web tsc exit 0.
Lease CLOSED — contracts frozen.

## G2 — PASS 2026-12-15 (orchestrator re-ran #1–#19 under bash; outputs in scratchpad g2/)
#1 exit 0 · #2 0 · #3 exit 0 · #4 46/46 · #5 13/13 · #6 149 files / 1623 tests · #7 exit 0 ·
#8 16/16 · #9 61 files / 524 tests · #10 20/20 · #11 OK H1-H26, 6 H26 PASS · #12 exit 0 ·
#13 build exit 0 · #14 TRIPS OK desktop + phone · #15 0 · #16 0 · #17 added lines: 0 comma-grouped,
only SQL `$N` placeholders · #18 grep-exit 1 · #19 grep-exit 1 (store path `lib/tripsStore.ts`).
Screenshots viewed (sips -Z 900): list + roll-up, trip page desktop/phone, sheet picker phone.
Implementer flags carried to G3: edits outside the file list (giftSurfaces.test X1 probes, giftAttach
C1 list, giftTestKit clearOwn) needed for #9; M12 equivalent mutant (FK + 23503→400 mapping gives the
same answer); picker appears only on the next open after re-filing to Travel; phone Item column narrow.

## G3 — ACCEPT_WITH_NITS 2026-12-15 (adversarial-reviewer, fresh dispatch; REVIEW-1.md)
33 falsification attempts, 30 refuted, 3 confirmed as nits; no BLOCK. Nits N1–N7 + orchestrator N8
(phone Item column) + implementer N9 → NITS.md. Out-of-list gift test edits judged in scope (pins
required by #9); M12 equivalent-mutant claim holds. Inconclusive run by the orchestrator:
IC1 — scratch DB, 6000 fabricated Travel rows, one trip with 20 lines and 500 links:
`listTrips` 34 ms, `tripDetail` 19 ms (500 charges). IC2 not run (N1 accepted as reachable; nit only).

## G4 — PASS 2026-12-15 (orchestrator)
No code change since G2 (working tree identical but for plan/ records), so G2's full unit suite
(149/1623), full integration suite (61/524), gift script (OK H1-H26) and `npm run build` (exit 0)
stand as G4's suite and build. Migrate round-trip on b8_tr1a_throwaway: down → trip tables 0, up → 3;
DB dropped. Dataless files outside .next/node_modules: 0.
Cost (subagent tokens): spec-writer ~128k, contract-guardian ~191k (Sonnet), implementer ~413k,
adversarial-reviewer ~175k.
