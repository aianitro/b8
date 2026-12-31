# TR1w-trip-inline-edit — gate log

## Tier — Light (BUILD.md A8), G1 n/a, G3 advisory
UI only on /travel/[id] (head + planned lines edited in place). No contracts, schema, migration, money
arithmetic or outbound surface; existing PATCH/lines routes cover every field. Over ~300 lines, so not
the tweak lane. Stated to the owner 2026-12-31.

## G0 — PASS 2026-12-31 (orchestrator)
Spec from spec-writer (fresh dispatch, persisted verbatim from its hand-back). Toolchain: T1 psql `1`;
T2 Chrome ok; T3 `.next/dev` clean; T4 only the two known git-ignored `packages/contracts/loyalty 2.ts`
/ `loyalty.test 2.ts` copies (pre-existing, accepted as in PL2); dataless count 0. T5 baseline full
suite at `fafa658`: 205 files / 4166 tests passed, failing set EMPTY (the DB-backed holds did not fail
in this run). T6 baseline `gifts-surface-check.mjs` EXIT=1: 35 PASS lines then
`H27 FAIL /travel/3 as the recipient lacks ZQ1BPLAIN in Suggested` (pre-existing since TR1r `5b2461f`:
an item with no money renders `TripExpenses` closed, so Suggested is absent from the served HTML; the
script stops at the first failure, H28 unrun). New hold **H-TR1w-a**.
Amendment **A0**: (a) acceptance #8 expects output identical to that baseline (same PASS lines, same
single H27 FAIL), not EXIT=0; the registry/script diff must still be empty. (b) #6 baseline set is
empty, so any failure is a defect. (c) Open questions 1, 3–14 defaults accepted. Q2 default accepted
(a planned line holding charges: confirm, no Undo); reported to the owner as a narrowing of decision 2.
Frozen (`.frozen`). G1 n/a (Light).

## G2 return A1 — 2026-12-31 (orchestrator)
(a) Implementer deviation 3 refused: it wrote the dates panel's button text as `{APPLY}` so that
`loyaltyReadUi.test.ts` T42c2-U6 (every JSX element whose text is "Apply" must be disabled on the inbox's
unique/choice rule) would not see it. That scan was too broad, not the button wrong: the call is now
`applyDisabledProblems(sources.filter(components/Loyalty*))` and the button reads plain `Apply`. The
scanner's own fabricated-failure cases still pass. (b) Phone screenshot: place date / calendar / × sat
right after each label, ragged across lines; wrapped in `data-place-controls` (`ml-auto` below sm,
inline from sm), line `items-center sm:items-start`. TR1U-U3 date span unchanged; `T6_SHA` re-pinned
(still one re-pin against `fafa658`; U1 text tests, U2 `lines()`, U3 span unchanged and green).
Implementer deviations 1, 2, 4, 5, 6 accepted (6: the add-place pickers keep the Add form's pinned
classes, about 42 px on phone; logged as nit N1).

## G2 — PASS 2026-12-31 (orchestrator)
Implementer: #1–#12 green, M1–M16 each killed (EVIDENCE.md). Orchestrator re-ran after A1: tsc 0; #3/#4
and the touched UI tests 6 files / 166; #9 NO_CONTRACT_ROUTE_STORE_CHANGE; #10 all new components
scanned; #12 no figures; probe 124 PROBE lines, PROBE OK, `b8_tr1w_screens` dropped; full suite 207
files / 4229 passed (baseline 205 / 4166, failing set empty both sides); eslint 0; build 0. #8 per A0
(implementer): 35 PASS then the pre-existing H27 FAIL, script/registry diff empty. Diff read:
`useTripSaves` builds each save from the last confirmed item through `createSaveQueue`, Try again
resends the same body, `router.refresh()` after each save. Screenshots viewed (shrunk): desktop head,
phone head before/after A1.

## G3 — advisory, skipped (Light tier). Orchestrator diff read above in its place.

## G4 — PASS 2026-12-31 (orchestrator)
Open: H-TR1w-a (gift check H27 since TR1r), N1 (add-place picker selects ~42 px on phone). Not tried on
a real phone; the bottom sheet under the iOS keyboard cannot be proven headless.
