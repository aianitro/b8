# PL2a-places-free-plans — gate log

## Tier — Full (BUILD.md A8)
Migration on place_plans + contract change in placePlans.ts. No money arithmetic, no outbound surface.
Stated to the owner 2026-12-24. Owner decisions D1–D3 in ITEM.md (recommended options, all three).

## G0 — PASS 2026-12-24 (orchestrator)
SPEC.md + CONTRACT.md from spec-writer (fresh dispatch; persisted verbatim). Toolchain: T1 `1` (PG 16.14);
T4 port 3198 free, gift script `OK H1-H27` exit 0; T5 Chrome present; T6 0 dataless, `.next/dev` removed;
T8 present; `place_name` absent from db/schema.sql. T2/T3 at G1. `\p{..}`/`u` regexes already used in
contracts (loyalty.ts). Two ignored `* 2.ts` iCloud copies remain in packages/contracts (PL2 A0d).
- A0a (spec open question 5): plan routes stay `no-transaction-data`, no X1 probe. A typed place name is
  household plan data shared by both users as peers, never transaction or gift data, so the gift mask
  does not apply. Registry and the HTTP script unchanged (#18 holds).
- A0b (spec open questions 1–4): spec defaults stand — a name equal to its parent is allowed; 60 code
  points cap, format/invisible characters refused; case folding is SQL lower() only; Down deletes
  free-form plans after a backup. Reported to the owner, who can override.
Frozen.

## G1 — PASS 2026-12-24 (orchestrator)
contract-guardian (Sonnet, fresh dispatch; two in-task returns). Files: migration
`1794300000000_place_plan_names.sql`, `db/schema.sql`, `packages/contracts/placePlans.ts`, new
`packages/contracts/placePlansFree.test.ts`. Class additive + non-breaking widening (old UNIQUE constraint →
unique expression index of the same name over `COALESCE(lower(place_name),'')`). Deviations accepted: three
name CHECKs (`_parent_kind`, `_length`, `_check`); Down sets the deferred memberless trigger IMMEDIATE after
deleting free-form rows. Returns: F1 C2 fixture used `CA` (also Canada's ISO code) → `TX`; F2 `u`/`s` regex
literals broke web tsc (TS1501) → `new RegExp(...)` in the test and in `normalizePlanName`.
Results on PG 16.14, fresh `b8_pl2a_throwaway`, blocks run A→D in order: #2 `0`; #4 2 files / 139 tests;
#7 exit 0; #8 `1`; #9 `seed=0`, 9×`exit=1`, `edge1=0 edge2=0 edge3=1`, `rows=2`; #10 as specified;
#11 as specified; #12 as specified except the last line (A1); #27 `0` / `9` / `1`; web tsc 0;
places.ts, placesCatalog.ts, index.ts, placePlans.test.ts unchanged.
- A1 (#12 last line): `delete ... ; select count(*)` in one `psql -c` is one transaction, so the deferred
  memberless trigger has not fired when the count runs (read `2`). Split into two `$P -c` calls; the table is
  empty afterwards (verified `0`). DB behaviour correct; command corrected.
- A2 (T3): PL2's `plans.test.ts` on the migrated DB fails 9/18 with `constraint "place_plans_place_date_key"
  does not exist` from `ON CONFLICT ON CONSTRAINT` in `apps/web/lib/placePlansStore.ts`. Expected (the key is
  now an index); the implementer must rewrite that clause as an index-inference `ON CONFLICT (...)` matching
  the index expression, or catch 23505. T3 is measured at G2 through #14.
Baseline for #15 (2026-12-24, after G1, before implementation): apps/web unit 164 files / 1930 tests passed.
Lease CLOSED; contracts frozen. T2 `b8_pl2a_throwaway` re-created at `1794300000000`.

## G2 — PASS 2026-12-24 (orchestrator)
implementer (fresh dispatch; one in-task return, evidence only). Implementer ran #1–#28 (EVIDENCE.md),
M1–M14 killed. Orchestrator re-ran: #1 exit 0; #4–#6 + #16 13 files / 256 tests; places integration
(#13 + PL1/PL2 suites) 3 files / 46 tests on `b8_pl2a_throwaway`; #28 = 4 lines, field total 7→8 only.
Return F1: #21 PNGs did not show the feature (desktop blank below the viewport; phone viewport-only) —
harness-only fix (viewport grown before capture, element shots of `[data-plans]` and the new-plan form);
#21 rerun `FREEPLANS OK desktop`, `FREEPLANS OK phone`, 160 ok / 0 FAIL. Viewed after `sips -Z 900`:
desktop-planned (typed rows "Kyoto, Japan", "Big Sur, California", catalog "Japan", Did-you-go rows),
phone-planned (ten-word name wraps between words, no sideways scroll), phone-form (Type a place mode).
Deviations D1–D6 accepted (D1: #15 166 files / 1942 = baseline +2 files, contract test already in baseline).

## G3 — ACCEPT_WITH_NITS 2026-12-24 (adversarial-reviewer, fresh dispatch)
21 hypotheses, all refuted; nits N1–N5 → NITS.md; no scope violation. Inconclusives resolved by the
orchestrator: ctype `en_US.UTF-8`, `lower('ÉCLAIR')` = `éclair` on the scratch DB and on production
(read-only); routes and planPins.ts diffs comment-only. REVIEW-1.md persisted.

## G4 — PASS 2026-12-24 (orchestrator)
0 dataless; apps/web tsc 0; eslint on changed files 0 errors (1 warning, PL2 N4 `pad2`); unit 166 files /
1942; integration (b8_pl2a_throwaway) 67 files / 599; `npm run build` 0 (three plan routes, no new route);
gift script `OK H1-H27`; figure scan over changed code files clean (AGENTS.md).
Cost: spec-writer ~149k tokens, contract-guardian ~148k (3 rounds), implementer ~292k (2 rounds),
adversarial-reviewer ~120k.
