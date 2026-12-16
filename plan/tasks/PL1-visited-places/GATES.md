# PL1-visited-places — gate log

## Tier — Full (BUILD.md A8)
New tables + migration, new contracts, new routes and page. No money arithmetic, no outbound
surface (bundled maps by owner decision D2). Stated to the owner 2026-12-16.

## G0 — PASS 2026-12-16 (orchestrator)
Spec + CONTRACT.md from spec-writer (fresh dispatch; persisted verbatim by the orchestrator).
A0: owner chose Countries = UN 193 + 2 observers (195), replacing the ISO-250 default; open
questions 2–9 settled by the spec-writer's defaults (listed in SPEC.md G0 amendments).
Toolchain: T2 `b8_pl1_throwaway` created and migrated (HEAD); T4 port 3198 free; T5 Chrome present;
T6 two git-ignored iCloud conflict copies (`TransactionTable 2.tsx`, `page 2.tsx`, dataless) removed,
then 0; T8 test kit present. T3/T4 gift script and T9 install run by the implementer. Frozen.

## G1 — PASS 2026-12-16 (orchestrator)
contract-guardian (Sonnet, fresh dispatch; one in-task return: places.test.ts imported the catalog
arrays from `./places`, which does not re-export them → 9 of 36 failed; fixed). Files: migration
`1794100000000_places.sql`, `db/schema.sql`, `packages/contracts/{places,placesCatalog,places.test}.ts`,
`index.ts` barrel. Class additive (pin_color NOT NULL safe behind a BEFORE INSERT default trigger).
Runs: PG 16.14; contracts tests 36/36; apps/web tsc 0; acceptance #7–#13 pass (#9 `blue,orange,green`,
#10 `blue`, #11 five constraint refusals, #12 first 0 / dup refused / cascade 0, #13 `0|0` then up).
Catalog probe: 195/51/63, unique, collator-ordered, ≤4 decimals, membership per A0.
Amendments A1 (C3 `jeff` not `gaar`) and A2 (psql exit 1 not 3). Lease CLOSED; contracts frozen.
OPEN RISK for G2/G3: every catalog coordinate was written from memory by the guardian (no source
access); the implementer must verify against Natural Earth / Census / NPS and record SOURCES.md, and
any correction returns the task to G1.

## G2 → G1 return (catalog data) — PASS 2026-12-16 (orchestrator)
Implementer verified all 309 catalog points (NE 1:10m, Census us-atlas 10m, NPS unit boundaries
retrieved 2026-12-16): 11 wrong (CY, IL, KI, VA; parks bisc, jeff, hosp, neri, noca, sagu, shen).
Guardian corrected exactly those and the provenance header. Re-run: contracts 36/36; `--verify`
countries 186/195, states 51/51, parks 59/63 inside — the 13 remaining are accepted (A3, A4). Spec
A3: 29 microstates filled from world-atlas 50m. Lease CLOSED again.

## G2 — PASS 2026-12-16 (orchestrator)
Implementer (fresh dispatch, resumed in-task after the G1 return): acceptance #1–#28 green per
EVIDENCE.md (under bash; #23/#24/#28 globs need bash). Orchestrator re-ran: apps/web tsc 0;
`buildPlacesMap --check` 0 (world 180 outlines, US 51), `--verify` 0; unit 56 passed (contracts 36,
map + UI 20); integration `app/api/v1/places` 14 passed; `next build` 0 with /places and three routes;
gift surface script below. Screenshots read (desktop and phone world). Amendment A5: harness figures
corrected to the seed; D1, D3, D4 accepted. Mutations 15/18 killed; M7, M8, M18 blocked by the scope
hook (M7 covered by #9). Nit for a later G1: catalog header says NE v5.1.1, world-atlas is NE 4.1.0
(D5). Owner-facing: pins ~8 px; phone shows member cards above the map.

## G3 — ACCEPT_WITH_NITS 2026-12-16 (adversarial-reviewer, fresh dispatch)
42 hypotheses; no BLOCK. Nits N1–N4 in REVIEW-1.md / NITS.md; one inconclusive (Enter then blur).

## A6 — owner option C (2026-12-16)
Owner chose: fix N2, N3 plus bigger pins and map-first layout with member chips. Implementer
(in-task return, resumed once after a rate limit): N2 server log line (class + PG code only), N3
refresh inside useTransition, #30 guard (one PUT on Enter then blur, from network capture), pins
16×16 with ring and initial, page order title → switch → map → chips → tabs → list at every width.
Orchestrator re-ran: tsc 0; unit 56; integration 14; contracts diff unchanged since G1. Screenshots
read (phone world, desktop US): map on the first phone screen, chips wrap to two lines. Known: pin
rows of nearby places (California, Yosemite) overlap each other; accepted.

## G4 — PASS 2026-12-16 (orchestrator)
Owner go-ahead to commit and push given 2026-12-16. Deploy carries migration
`1794100000000_places` (household_members.pin_color + trigger, place_visits). Open nits N1, N4, N5.
