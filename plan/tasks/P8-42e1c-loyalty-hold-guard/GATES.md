# GATES — P8-42e1c-loyalty-hold-guard

## G0 — PASS (2026-11-24, orchestrator)
- Prerequisites measured: T1 `1`; T2 `0,0,0,0,0`; T3 unit 124 / 1485; T4 lint exit 0, 0 errors, 5 warnings;
  T5 `0 431`; T6 tsc exit 0; T7 tree clean outside plan; T8 no dataless files; T9 `0`; T10 the two revive anchors
  `:1` each, by hand (loyaltyBookings.test.ts line 214, loyaltyFlights.test.ts line 260).
- A0: commands 8 and 9 rewritten as fenced blocks (9 did not parse, 8 aborted under `set -e`). Dry runs on today's
  tree: 8 prints `changed=0` for both files; 9 fails scope as expected and prints the two other OK lines; 10 prints
  `OK untouched` and `0`.
- Spec frozen. G1 needed: one optional key on two contract schemas, no migration.

## G1 — PASS (2026-11-24, contract-guardian; orchestrator checks)
- `packages/contracts/loyalty.ts` only: `codeCancelled: z.boolean().optional()` on both queue-item schemas, with D4's
  meaning in doc comments; additions only, no export. tsc clean; contracts and both 42e1/42e1b contract tests green.
  Lease closed (reopened by the orchestrator for M12 at G2).

## G2 — PASS (2026-12-01, orchestrator re-run; amendment A1)
- Implementer resumed from the interrupted run; reviewed diff, no code change; M1–M11 recorded in EVIDENCE.md.
- M12 (orchestrator, under the contract lease): `codeCancelled: z.string().optional()` on the booking queue item →
  T42e1c-U1 fails (1 failed | 1 passed); restored, shasum identical, 2/2 pass. Lease opened and closed.
- Re-run, dataless 0: 1 `exit=0`; 2 `exit=0`, 0 errors 5 warnings (baseline); 5 `5 passed (5)` / `5`; 6 `2 passed (2)` / `2`;
  7 stays `1:0:1:2`, flights `0:1:1:2`, HEAD counts 2 and 2; 8 both `changed=4 removed_booked=1 added_cancelled=1`;
  9 `OK scope`, one flagged line = SQL placeholder (`program_id = $1 AND confirmation_code = $2` in
  `loyaltyBookingRead.ts`), read and accepted per the spec's note, `OK no clock calls`; 10 `OK untouched` / `0`;
  3 `125 passed (125)` / `1487 passed (1487)`; 4 `1 436`; 11 `0,0,0,0,0`.
- **A1 (command 4).** The single failure is `yearEndMoves.test.ts` "writes once a day, and names a category whose month
  moved since yesterday", outside this task: today is the 1st of the month, and the test guards its move assertions
  with `getDate() !== 1` but not its streak assertion (line 48). Nothing it imports is in the diff. Pre-existing,
  date-dependent; command 4 is read as `0 435` on this task's tests. Worth its own fix (not in scope here).

## G3 — ACCEPT_WITH_NITS (2026-12-01, adversarial-reviewer)
- 24 hypotheses: 23 refuted (one of them CONFIRMED as nit N1), 1 inconclusive (H24). No BLOCK, no scope violation.
  Nits N1–N4 in NITS.md.
- H24 converted to a command and run: `yearEndMoves.test.ts` on a clean detached worktree of HEAD `8b2b77d` (scratch,
  removed after) → `Tests  1 failed | 3 passed (4)`, the same test failing. Pre-existing and date-dependent; A1 holds.

## G4 — PASS (2026-12-01, orchestrator)
- Full unit suite 125 / 1487 green; tsc `exit=0`; lint `exit=0`, 0 errors, 5 warnings (baseline) — from the G2 re-run,
  tree unchanged since (G3 wrote plan/ files only).
- `npm run build` exit 0. Migrate up / down / up against `b8_p42a_throwaway` clean (`Migrations complete!`, exit 0);
  no migration in this task.
- Inconclusive H24 converted and run (see G3). Integration 435/436 with the one A1 date failure, reproduced on HEAD.
- Truthfulness: no ledger read or net-worth code touched (command 10); the net-worth unit pins are in the green suite.
- No real data: fabricated `ZQ42E` fixtures only; figure scan clean except the accepted SQL placeholder.
