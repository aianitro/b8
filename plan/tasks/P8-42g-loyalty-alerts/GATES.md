# GATES — P8-42g-loyalty-alerts

## G0 — PASS (2026-12-02, orchestrator)
- Owner decisions 2026-12-02: no digest widget (no allowlist amendment; digest files byte-identical); show from 60
  days, push at 30 and 7, missing certificate once; inactivity typed per program, none seeded; every finding pushed
  to every active b8 user, deduped per finding, threshold and recipient. Spec defaults Q4, Q5, Q8–Q11 stand.
- Toolchain rows re-run on HEAD `ea4e9d8`: T1 `1`; T2 `0,0,true,true,true`; T3 133 / 1501; T4 exit 0, 0 errors 5
  warnings; T5 (#4 on the unmodified tree) `0 463 0`, `dom=02`; T6 exit 0; T7 `0`; T8 dataless 0; T9 `0` (no
  ANTHROPIC, LOYALTY_IMAP or VAPID variables; CI sets no VAPID); T10 all anchors present (surface script `:2`);
  T11 `1 1 1`; T12 adjudicated — `sendWebPush` returns 0 before any network call when VAPID keys are absent
  (webPush.ts:129-130), so carried daily-job tests leave no notice row; T13 9 tests; T14 `6`; T16 `02`.
- Fenced blocks #4, #10, #11, #12, #13, #15, #17, #18 parse under /bin/bash 3.2.
- Gift safety: the one ledger-derived fact (missing certificate) comes only from the 42b fee watch through
  `visibleTransactions(null)` with gift-held rows excluded (loyaltyStore.ts:290-291); T42g-I3 seeds an unrevealed
  gift fee. New route `no-transaction-data`; push stays a content-free ping (sw.js, webPush.ts byte-identical).
- Figure scan of SPEC.md clean. No amendments.
- G1 lease opened 2026-12-03T07:25Z.

## G1 — PASS with amendment A0 (2026-12-02, contract-guardian authored; orchestrator verified)
- Files: `migrations/1793700000000_loyalty_alerts.sql` (two tables), `db/schema.sql` (added lines only),
  `packages/contracts/loyalty.ts` (added lines only), `packages/contracts/loyalty.test.ts` (count to nineteen).
- Digests at freeze: loyalty.ts 2a85 4399 023f, schema.sql 0ead ff4b bedc, migration ec6b f74f ae83, loyalty.test.ts
  d02c 8b93 c34c.
- Orchestrator runs: tsc exit 0; contracts file 9 passed; migrate up then #13 `t t down=0 f f up=0 t t OK other
  tables untouched`; integration on the new schema `0 463 0`; unit 1500/1501 — the failure is T42e1b-U12 seeing the
  new response schema (pin 5, the implementer's edit). Added-line figure scan clean; no carried TRUNCATE of
  `loyalty_programs` without CASCADE.
- Guardian gap 1 (BLOCKING): D5's date-only retention would re-push a `certificate_missing` daily once its notice is
  purged → amendment A0 (retain any notice of a live finding; I4 extended; M-A0). Gap 2: that kind's threshold is
  stored as 0 (A0.2). Gap 3: header note line instead of an in-place edit (additive rule). Lease closed.

## G2 — PASS (2026-12-02, orchestrator re-run)
- Implementer: all 18 commands green; mutations killed except M21 (migration mutation, not runnable in its role;
  #13 passes on the real migration). Two first-attempt mutants (M7a, M7c) survived for stated reasons and were
  replaced by stronger ones; both runs kept in EVIDENCE. Deviations 1–9 declared (notably: the step uses the uncapped
  derivation so findings past the display cap are announced and A0 retention stays correct).
- Orchestrator, quiet machine, #3 FIRST: 135 / 1505, exit 0 (load ≈ 3.5, dataless 0). Then, digests equal to the G1
  freeze: 1 `exit=0`; 5 `5`/`5`; 6, 7, 8 `2`/`2`; 9 `9 passed`; 4 `0 470 0` (`dom=02`); 10 every line as expected
  (the flight-contract line is the template with R=4 — its diff re-adds the same four names plus the new one in sort
  position); 11 twelve OK; 12 five lines as expected; 15 both OK; 17 `OK push unchanged`; 18 both OK; 16
  `exit=0 1 1 1 0`; 14 clean; 13 `t t down=0 f f up=0 t t OK other tables untouched`; 14 clean; 2 `exit=0`, 0 errors
  5 warnings.

## G3 — ACCEPT_WITH_NITS (2026-12-03, REVIEW-1.md) → test-only cycle 1
- No BLOCK. N1 (uncapped step read ungated, guards "pushed once" past the cap) and N2 (unit-only change counted as
  activity) sent back as amendment A1 with tests inside I4/I2 and mutations M-A1/M-A1b. N3 open. Orchestrator
  confirmed: `loyaltyStore.ts` diff is exactly the `export` prefix; sw.js, webPush.ts, pushPing.ts, vapid.ts, the
  Needs-attention panel and the digest files byte-identical (`git diff --quiet` exit 0).

## G2 (cycle 1) — PASS (2026-12-03, orchestrator re-run)
- Implementer: N2 fixed (`changedOn` compares balance only); N1 and N2 tested inside I4/I2; M-A1, M-A1b killed, M4d and
  M-A0 re-run and killed; counts unchanged.
- Orchestrator: #3 FIRST, quiet, dataless 0 → 135 / 1505, exit 0. M-A1 run by the orchestrator: I4 fails
  (`expected [] to deeply equal [ …(2) ]`), restore byte-identical, notices table empty after. Then: digests equal to
  the G1 freeze; 1 `exit=0`; 5 `5`/`5`; 6, 7, 8 `2`/`2`; 9 `9 passed`; 4 `0 470 0` (`dom=03`); 10, 11, 12 every line
  as expected (the flight-contract template line with R=4); 15, 17, 18 all OK; 16 `exit=0 1 1 1 0`; 14 clean;
  13 `t t down=0 f f up=0 t t OK other tables untouched`; 14 clean; 2 `exit=0`, 0 errors 5 warnings.

## G3 (cycle 1) — ACCEPT_WITH_NITS (2026-12-03, REVIEW-2.md)
- N1, N2 closed by A1; no new findings. Orchestrator ran M-A1b: I2 fails on the changed-unit case; restore identical.
  N3 and H22 open in NITS.md.

## G4 — PASS (2026-12-03, orchestrator)
- Tree unchanged since G2 cycle 1 (status checksum identical before and after the build).
- `npm run build` exit 0 (`/api/v1/loyalty/programs/[id]/inactivity`, `/dashboard`, `/travel` listed). From G2
  cycle 1: unit 135 / 1505 on a quiet machine; integration `0 470 0`; tsc 0; lint 0 errors 5 warnings; migrate
  round-trip clean; contract digests equal to the G1 freeze.
- Gift safety: the only ledger-derived fact comes through the 42b fee watch over `visibleTransactions(null)`; new
  route `no-transaction-data`; push content-free (sw.js and webPush.ts byte-identical); digest untouched.
- Fabricated `ZQ42G` fixtures; figure scans (#11) clean.
