# RT12-retirement-balance-at-age — gate log

## Tier — Full (BUILD.md A8)
A new stored setting: contract field (additive) and migration `1795500000000_retirement_balance_age`. Stated to the owner 2026-12-31. Owner decisions D1–D3 and proposed defaults in ITEM.md.

## G0 — checks (orchestrator)
SPEC.md from spec-writer (fresh dispatch), status DRAFT. To record: T1–T8 measured values; N0 (earlier unit ids), N1 (earlier integration ids), N2 (domain test `Tests` line) from the toolchain table, all taken BEFORE the change. Open for the owner: see the spec-writer's report (assumptions).

Measured 2026-12-31 [TOOL], before any change:
- T1 tsc exit 0. T2 newest `1795400000000_trip_place_visited_on.sql`, RT12 ids 0/0/0. T3 `1`.
- T4 up+down exit 0; newest after one down = `1795300000000_retirement_ssa_benefits` (acceptance #5 line 3 still expects `1795400000000_trip_place_visited_on` after the NEW migration is downed — correct once RT12's migration exists).
- T5 integration retirement file on `b8_rt12_throwaway`: 39 passed.
- T6 dataless 0; `* 2.*` = 2 (`packages/contracts/loyalty 2.ts`, `loyalty.test 2.ts`: known ignored PL2 copies, untracked, outside scope; tolerated).
- T7 not re-measured at G0; holds H-PL4-a, H-RT3-a, H-TR1u-a, H-TR1w-a stand as listed in #10/#19 and are measured on clean HEAD only if they fail at G2/G4.
- N0 = 98, N1 = 38, N2 = `Tests  431 passed (431)`.

## G0 — A0 (orchestrator, spec-writer assumptions accepted 2026-12-31; owner may override)
All seven spec-writer assumptions accepted as written: DB lower bound 18 (= RETIREMENT_MIN_AGE); migration backfills a row
with retirement age > 88 to its retirement age; card subs `No balance yet` / `Age N is behind today` / `Too large to
project exactly` / `Ran out at age A` (A floored like Lasts); no spend → growth-only value even beyond the chart;
no-spend page goes from 3 to 4 cards (the 5 headline-count assertions edit by design, #11); field after "First withdrawal
at age", spanning both columns. Consistent with owner D1–D3.

## G0 — PASS
2026-12-31. Spec status DRAFT → FROZEN.

## G1 — contract-guardian
Pending (open the contract lease first). Expected files: `packages/contracts/retirement.ts`, `migrations/1795500000000_retirement_balance_age.sql` (new), `db/schema.sql`. Class: additive. Orchestrator reruns acceptance #5–#8.

Done by contract-guardian 2026-12-31. Class: additive. Rationale: one new NOT NULL column with a default of 88, so no existing
request or response changes meaning; the request field is optional (omitted is stored as 88, the RT2 pattern) and the answer
field is required and never null. Both schemas refuse a balance age below the retirement age on path `['balanceAge']`,
judging the effective value (88 when omitted); equal is accepted. The migration backfills a row whose retirement age is
above 88 to its retirement age so that no existing row breaks the answer schema; the Down drops the column and is not
lossless (the value is re-enterable). A DB CHECK covers only the 18..100 bounds; the cross-field rule stays in the
contract and the route. Files: `packages/contracts/retirement.ts` (new export `RETIREMENT_BALANCE_AGE_DEFAULT`),
`migrations/1795500000000_retirement_balance_age.sql`, `db/schema.sql`. Not run by the guardian: acceptance #5 to #8.

## G2 — implementer
Pending. Implementer's verbatim log goes in EVIDENCE.md; orchestrator reruns #1, #3, #9, #13 and records the edited lines of #11.

## G3 — adversarial-reviewer
Pending.

## G4 — merge gate
Pending. Cost line to be added here at G4 (BUILD.md A12).

## G1 — PASS (orchestrator, 2026-12-31) [TOOL]
Diff read: matches SPEC "Contracts touched". Acceptance #5 (up/down/up, backfill 88 and 95), #6 (four bad ages name the
CHECK, null refused, 18/100/88 accepted), #7 (schema.sql = migration, 2 rows), #8 (`true`, earlier migrations 0) all as
expected. tsc fails only in `retirementStore.ts` and `retirementUi.test.ts` (missing `balanceAge`), the implementer's
files. Lease closed; digests in G1.sha256, checked at G2/G4.

## G2 — A1 (orchestrator, 2026-12-31)
Acceptance #11 prints 7, not 0. All seven removed lines were read: five headline-array asserts (RT1/RT2/RT4 family) and
two RT1-U8/RT2-U1 form-prefill asserts; each replacement only APPENDS the balance card / `balanceAge: '88'` key, as the
spec requires (four or five cards, RT12-U12 prefill). Also accepted: RT1-U11 multi-line toEqual gains the card;
RT10-U1/RT11-U1 compare through `pre12View`, which throws unless the dropped last headline is exactly "Balance at 88".
#11 amended: expected 7, these lines. Implementer's open-case choice accepted: no spend + growth overflow → "—" /
"Too large to project exactly".

## G2 — PASS (orchestrator, 2026-12-31) [TOOL]
Implementer: all acceptances pass except #11 (amended A1) and #10's tolerated holds (7 travelYear H-PL4-a, 2 TB-P3
H-TR1u-a; travel files untouched). Orchestrator reruns: #1 tsc 0; #3 262 passed; #9 47 passed; #13 431 = N2; G1 digests OK.
Headless probe (scratch DB, demo seed, fabricated): desktop 1440 five cards one row (normal "Balance at 88" value + month;
ran-out "$0 / Ran out at age 68" matching Lasts until 68; no-balance "— / No balance yet"); 390 px two per row, fifth
alone, scrollWidth = clientWidth; dialog at 390 under pointer coarse: field value 88, 16px, not in a tabpanel, dialog
scrollWidth = clientWidth. Screenshots kept in the session scratchpad only.

## G3 — adversarial-reviewer: ACCEPT_WITH_NITS (2026-12-31)
H1–H10 refuted (branch order, B2 boundary, index range, no-spend growth, n=0, default on write only, effective-value
refinement, form never sends after refusal / always sends balanceAge, grid class + keys, backfill scope). Nits N1–N3 in
NITS.md, all low, none fixed.

## G4 — PASS (orchestrator, 2026-12-31) [TOOL]
#12 scope 0, #16 figures 0, G1 digests OK, next.config.ts probe patch reverted (0 diff). Full unit suite (#19) and build
(#18) green in the implementer's G2 run on this same tree (207 files, 4273 tests); the pre-commit hook reruns the suite.
Cost: one spec-writer, one contract-guardian (Sonnet), one implementer, one adversarial-reviewer; no re-dispatch.
Not committed: awaiting the owner's go-ahead.
