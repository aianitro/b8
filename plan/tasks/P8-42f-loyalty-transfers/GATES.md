# GATES — P8-42f-loyalty-transfers

## G0 — PASS (2026-12-02, orchestrator)
- Owner decisions 2026-12-02: one task (no 42f2 split); event only, no balance observation; no keyword gate; one
  fixed ten-day usual delay. Spec-writer defaults (ratio bound, pair window, duplicate rule, plain digits, no ratio
  shown, flag in the new section) stand.
- Toolchain rows re-run on HEAD `86a1bc3`: T1 `1`; T2 `0,0,0,0,true,true,true`; T3 130 / 1495; T4 exit 0, 0 errors
  5 warnings; T5 (#4 on the unmodified tree) `0 453 0`, `dom=02`; T6 exit 0; T7 `0`; T8 dataless 0; T9 `0`; T10 all
  anchors present (surface script `:2`, see A0); T11 `1 1 1`; T12 four files, and only loyaltyRead (key at :1014,
  job :1018) and loyaltyFlightRead (key :795, job :812) run the daily job with a key, both spreading the real
  reader module — the one-line fake is needed in exactly those two; T13 9 tests; T14 ok; T16 `02`.
- Fenced blocks #4, #11, #12, #13, #14, #16 extracted and parse under /bin/bash 3.2.
- Amendments: A0 (T10 expects `:2` for the surface script), A1 (D10's single section-visibility rule, drafting
  leftover removed), A2 (amount arithmetic in bigint/BigInt; T42f-U2 gains out-of-int32 cases built at runtime;
  mutation M-A2).
- Gift safety: no ledger read or write; both routes `no-transaction-data`; membershipView lists unchanged.
- Figure scan of SPEC.md clean.
- G1 lease opened 2026-12-02T21:34Z.

## G1 — PASS (2026-12-02, contract-guardian authored; orchestrator verified)
- Files: `migrations/1793600000000_loyalty_transfers.sql` (two tables), `db/schema.sql` (added lines only),
  `packages/contracts/loyalty.ts` (added lines only, new section at the end), `packages/contracts/loyalty.test.ts`
  (one line: response count to eighteen). CONTRACT.md written.
- Digests at freeze: loyalty.ts b1b618d26ad0, schema.sql 8b7d59c388f2, migration d7e4360c0447, loyalty.test.ts
  bb4b1aac756e.
- Orchestrator runs: tsc exit 0; contracts file 9 passed; migrate round-trip (#14) `t t down=0 f f up=0 t t t`
  (a first run from an unmigrated DB printed `f f …` and rolled the previous migration down and up again; state
  re-checked whole); integration on the new schema `0 453 0`; unit 1494/1495 — the one failure is T42e1b-U12 seeing
  the new response schema, which is pin item 4 (the implementer's exact-diff edit). Added-line figure scan clean.
  Carried `TRUNCATE` statements on memberships all use CASCADE.
- Guardian gaps folded into amendment A3. Lease closed.

## G2 — PASS (2026-12-02, orchestrator re-run)
- Implementer: all 17 commands green; its first #3 run failed with the cause cut off by `tail -8`, and two reruns
  passed. Mutations all killed, with one stated departure: M3a (same-program pair) is caught by U2 only — I3 cannot
  reach that state because the counterpart CHECK and `resolveCounterpart` both refuse it.
- Orchestrator, quiet machine, #3 FIRST: 133 / 1501, exit 0 (load ≈ 4, nothing else running, dataless 0). Then,
  digests equal to the G1 freeze: 1 `exit=0`; 5 `6`/`6`; 6 `4`/`4`; 7, 8, 9 `2`/`2`; 10 `9 passed`; 4 `0 463 0`
  (`dom=02`); 11 eighteen lines, each found verbatim in the spec (the flight-contract line is the template with R=0;
  its diff is one added name); 12 ten OK; 13 OK ×3, `exit=0`, `existing-migrations-exit=0`; 16 both OK; 17
  `exit=0 1 1 1 0`; 15 `0,0,0,0,0,0,0`; 14 `t t down=0 f f up=0 t t t`; 15 clean; 2 `exit=0`, 0 errors 5 warnings.

## G3 — ACCEPT_WITH_NITS (2026-12-02, REVIEW-1.md)
- 34 hypotheses refuted; nits N1–N4 in NITS.md; no scope violations. Optional N1/N2 probes not run (nits only).

## G4 — PASS (2026-12-02, orchestrator)
- Tree unchanged since G2 (status checksum identical before and after the build).
- `npm run build` exit 0 (`/api/v1/loyalty/transfers`, `/api/v1/loyalty/transfers/[id]`, `/travel` listed). From G2:
  unit 133 / 1501 on a quiet machine; integration `0 463 0`; tsc 0; lint 0 errors 5 warnings; migrate round-trip
  (#14) clean; contract digests equal to the G1 freeze.
- No ledger read or write; both routes `no-transaction-data`; no model call in tests; fabricated `ZQ42F` fixtures;
  figure scan (#12) clean.
