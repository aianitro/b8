# GATES — P8-42h-loyalty-agent-tool

## G0 — PASS (2026-12-03, orchestrator)
- Owner answers 2026-12-03: member names in the tool output; stays, flights, redemptions excluded; instrument
  descriptions included, sanitised and capped. Member numbers omitted entirely (LOYALTY-ROADMAP §7). Other spec
  defaults stand.
- Toolchain rows re-run on HEAD `d89e60f`: T1 `1`; T2 `0,0,true,true`; T3 135 / 1505; T4 exit 0, 0 errors 5 warnings;
  T5 (#4 on the unmodified tree) `0 470 0`, `dom=03`; T6 exit 0; T7 `0`; T8 dataless 0; T9 `72 passed` (offline
  evals); T10 `0`; T11 every anchor as expected; T12 `16` golden questions; T13 9 tests; T14 `2`, `6`; T16 `03`.
- Fenced blocks #4, #7–#11 parse under /bin/bash 3.2.
- Amendment A0: N = 72, so command 12 expects `75 passed`.
- No contracts touched: G1 does not run (no migration, schema or contracts edit; lease stays closed).
- Gift safety: the one ledger-derived item (`certificate_missing`) comes from the 42g loader over the fee watch
  (`visibleTransactions(null)`); no date is emitted for it; T42h-I3 seeds a gift-held fee for both owner and giver.
  Chat route registry entry (`text-bearing`, X6) unchanged.
- Figure scan of SPEC.md clean (only `$1` placeholders).

## G1 — n/a (no contracts touched)

## G2 — PASS with amendment A1 (2026-12-03, orchestrator re-run)
- Implementer: 12 of 14 commands green; #11 printed two FAIL lines and #8 a bash error, all three spec defects; and
  D6's ceiling claim was false (measured over 32000 characters at the caps), so the ceiling is enforced and tested.
  Carried T34-W3 forced a type rename (`AgentFindingEntry`), carried test unedited. Mutations M1–M14 killed (M7 after
  strengthening I2).
- Amendment A1: refusal `max_tools: 0` (carried test_grading.py:229); questions.json is a pure append (zero removed
  lines); command 8's anchor held in a variable (bash 3.2 mis-parse made `OK anchors` vacuous); D6 ceiling enforced.
  Proven: #8 with the registry anchor mutated prints `FAIL anchors: 1`, restore identical; #11 all OK.
- Orchestrator, quiet (load ≈ 2.5, dataless 0), #3 FIRST: 137 / 1508, exit 0. Then 1 `exit=0`; 5 `5`/`5`; 6 `2`/`2`;
  12 `75 passed`, `1`, `3`; 13 `1`/`1`, contracts 9; 14 `0,0,0,0`; 4 `0 475 0` (`dom=03`); 7 six OK; 8 both OK;
  9 both OK; 10 every line found verbatim in the spec (`removed=0`, new tool last); 11 twelve OK; 2 `exit=0`,
  0 errors 5 warnings.

## G3 — ACCEPT_WITH_NITS (2026-12-03, REVIEW-1.md) → cycle 1
- No BLOCK. N5 breaks AGENTS.md (money-shaped literals in a tracked test, confirmed by the orchestrator: seven
  two-decimal literals in loyaltyTool.test.ts) → must be fixed before commit. N1–N5 → amendment A2 (command 7's
  pattern widened; golden scoring; ceiling flag; sanitiser classes). N6–N8 open. Command 7 with the widened pattern
  now prints FAIL on the current tree, as intended.

## G2 (cycle 1) — PASS (2026-12-03, orchestrator re-run)
- Implementer: A2 applied (runtime-built canaries; fixture points readings changed and a phrase-collision check added
  to the Python test; ceiling-flag world in U2; `\p{Cf}` and fullwidth framing stripped); mutations M1–M14 and the
  three A2 mutations killed, restores identical. One D9 deviation accepted into A2.5 (open-transfer question names
  only the sending program).
- Orchestrator, #3 FIRST (dataless 0): 137 / 1508, exit 0. 1 `exit=0`; 5 `5`/`5`; 6 `2`/`2`; 12 `75 passed`, `1`, `3`;
  13 `1`/`1`, contracts 9; 14 `0,0,0,0`; 4 `0 475 0` (`dom=03`); 7 six OK incl. `OK no figures` (widened pattern);
  8, 9 OK; 10 as before (`removed=0`, tool last); 11 twelve OK; 2 `exit=0`, 0 errors 5 warnings. A scan of every
  added line outside `evals/golden/` and `plan/` for comma-grouped, six-digit, two-decimal or dollar figures: none.

## G3 (cycle 1) — ACCEPT_WITH_NITS (2026-12-03, REVIEW-2.md)
- A2 holds; no new findings. Orchestrator ran the ceiling-flag mutation (delete the flag assignment): U2 fails,
  restore identical. N6–N8 open in NITS.md.

## G4 — PASS (2026-12-03, orchestrator)
- Tree unchanged since G2 cycle 1 (status checksum identical before and after the build).
- `npm run build` exit 0 (`/api/v1/chat` listed). From G2 cycle 1: unit 137 / 1508 on a quiet machine; integration
  `0 475 0`; offline evals 75; tsc 0; lint 0 errors 5 warnings. No contract, migration or schema change.
- Member numbers never in the tool output; certificate_missing undated and gift-safe; tool read-only; chat registry
  entry unchanged; no figure outside `evals/golden/` in added lines.
