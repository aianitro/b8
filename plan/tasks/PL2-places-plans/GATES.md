# PL2-places-plans — gate log

## Tier — Full (BUILD.md A8)
New tables + migration, new contract module. No money arithmetic, no outbound surface. Stated to the
owner 2026-12-16. Owner decisions D1–D4 in ITEM.md (recommended options, all four).

## G0 — PASS 2026-12-16 (orchestrator)
SPEC.md + CONTRACT.md from spec-writer (fresh dispatch; persisted verbatim). Amendments A0a–A0d.
Toolchain: T1 `1` (PG 16.14); T2 `b8_pl2_throwaway` created, migrated at HEAD; T3 PL1 places suite
14/14 on it; T4 port 3198 free, gift script `OK H1-H27` exit 0; T5 Chrome present; T6 0 dataless,
`.next/dev` removed, two apps/web conflict copies removed (two in contracts left for the guardian,
A0d); T8 present. Names `place_plans`/`place_plan_members` unused. Frozen.

## G1 — PASS 2026-12-16 (orchestrator)
contract-guardian (Sonnet, fresh dispatch; one in-task return). Files: migration
`1794200000000_place_plans.sql`, `db/schema.sql`, `packages/contracts/{placePlans,placePlans.test}.ts`,
`index.ts` barrel line. Class additive. Return F1: memberless-plan AFTER ROW trigger deleted a plan
mid-PUT (delete-then-insert members) → now a DEFERRABLE INITIALLY DEFERRED constraint trigger (A1).
F2: test antisymmetry compared 0 with -0. Re-run on PG 16.14 under bash: #8 `2`; block A seed=0 + 8×exit=1;
B `first=0 dup=1 month=0 daymonth=0`; PUT probe plan kept; bulk delete removes plan; C `1|0|1`; D down
`0|0|0` (tables + function), up exit 0, residue 0; contracts 39/39; contracts tsc 0; web tsc 0;
places.ts/placesCatalog.ts unchanged; PL1 places + loyalty integration 25 files / 197 tests. Lease CLOSED;
contracts frozen. T2 `b8_pl2_throwaway` re-created at `1794200000000`. A0d: two `* 2.ts` copies remain
in packages/contracts (ignored; acceptance #2 filters them).
Baseline for #15 (2026-12-16, after G1, before implementation): apps/web unit 161 files / 1818 tests passed.

## G2 — in-task return 2026-12-16 (orchestrator)
Orchestrator re-ran #1 0; #4–#6 8 files/124; #13 2 files/32; #15 163 files/1830 (baseline 161 + 2: the
contract test file was already in the G1 baseline — A2 accepts +2); #20 0 with the three plan routes;
#17 `OK H1-H27`; #22–#26 clean; harness ALL OK. Viewed 1440/390 shots after `sips -Z 900`: phone
"Did you go?" rows split place names mid-word (Austr|alia) → returned to the implementer (row layout +
a harness word-split check). Notes for NITS.md: N4 unused `pad2` in frozen contract (lint warning);
N5 deferred trigger makes TRUNCATE in the same transaction as a member-row delete fail (harness only).

## G2 — PASS 2026-12-16 (orchestrator)
Return fixed in PlacePlanRow.tsx only (two-line rows below sm, name min-w-0 flex-1, normal wrapping);
harness gained a per-word split check (fails on the old row: `split:["Gunnison"]`, passes now), 139 ok.
Orchestrator: #1 exit 0 on the final tree; viewed phone-planned.png (sips -Z 900): longest park name
wraps between words, actions on line two. Earlier re-run (#4–#6, #13, #15, #17, #20, #22–#26) stands;
only PlacePlanRow.tsx changed since.

## G3 — ACCEPT_WITH_NITS 2026-12-16
adversarial-reviewer (fresh dispatch): 30 hypotheses, no block; N1 (deadlock under concurrent member
delete → 500), N2 (row buttons without place-naming accessible names), N3 (PUT date check before 404).
N2 fixed in-task (PlacePlanRow aria-labels + PL2-UI5 assertion, mutation-checked); N1, N3 → NITS.md.
REVIEW-1.md.

## G4 — PASS 2026-12-16 (orchestrator)
0 dataless; apps/web tsc 0; eslint on changed files 0 errors (1 warning, N4); unit 163 files / 1830;
integration (b8_pl2_throwaway) 66 files / 585; `npm run build` 0; gift script `OK H1-H27`; AGENTS.md clean.
Cost: spec-writer ~159k tokens, contract-guardian ~165k (2 rounds), implementer ~323k (3 rounds),
adversarial-reviewer ~147k.
