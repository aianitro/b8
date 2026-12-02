# GATES — P8-42e2c-loyalty-charge-match

## G0 — PASS (2026-12-01, orchestrator)
- Owner answered the four product questions (auto-link yes; date/amount/account shown; check-in to +7 days; reject
  permanent) — all the spec's defaults; recorded in SPEC.md amendments. No scope cut.
- Prerequisites: T1 `1`; T2 `0,0,0,0,0,0,0,true,true` (head `1793400000000_loyalty_redemptions`); T3 unit 128 / 1492,
  T4 lint exit 0 / 0 errors / 5 warnings, T5 integration `0 445 1` (`dom=01`), T6 tsc exit 0 — measured on identical
  code at P8-42e2 G4 and the `16e7353` commit hook; T7 `0`, HEAD `16e7353`; T8 `0`; T9 `0`; T10 all anchors `1`
  (five `toHaveLength(24)` `:1`, both mount regexes `:1`); T12 `01`; T13 9 tests (unchanged since 42e2 G2); T15 `1 1`.
- Blocks #4, #9, #10, #11, #13, #15 pass `bash -n`. Dry runs on the empty tree: #9 all zero changes; #10 `OK scope`,
  `FAIL migrations … 0`, `FAIL read path: raw=0 viewer=0 visible=0` (no files yet), other six OK; #11 three OK
  lines; #15 both FAIL (no hook yet) — each fails for the right reason.
- Read the #10 gift read-path scan: raw ledger SQL and gift helpers forbidden, `visibleTransactions(null)` required,
  viewer/userId/session forbidden in new non-comment code (routes use `callerOf`; no user is stored on a link).
- Spec frozen, no amendments. G1 needed: one migration (two tables), `db/schema.sql`, new exports in
  `packages/contracts/loyalty.ts`, one pinned line in `packages/contracts/loyalty.test.ts`.

## G1 — PASS (2026-12-01, contract-guardian; orchestrator checks)
- Files: `migrations/1793500000000_loyalty_stay_charges.sql` (`loyalty_stay_charges`: UNIQUE stay, UNIQUE ledger row,
  source auto/confirmed, both FKs ON DELETE CASCADE; `loyalty_stay_charge_rejections`: PK pair), `db/schema.sql`,
  `packages/contracts/loyalty.ts` (additive, one new `*ResponseSchema`), `packages/contracts/loyalty.test.ts`
  (`toBe(16)` → `toBe(17)` only). CONTRACT.md written.
- Checks: tsc `exit=0`; contracts test `9 passed (9)`; booking/screenshot/redemption contract pins green;
  T42e1b-U12 red as the spec expects (its response list is the implementer's pin edit #9); migrate up clean; #13
  `t t down=0 f f up=0 t t t`; figure scan of the contract surface clean; whole integration suite `0 445 1`
  (`dom=01`) with the new FKs; the only TRUNCATEs of the referenced tables (overview test, seed-demo) use CASCADE.
- A0: #13 line count (ten → nine).
- Guardian notes carried to the implementer: offers ordered newest `postedOn` then `transactionId` desc; an
  `offered` entry needs stay `state: 'booked'`; key names `state` (stay) / `match` (entry) / `postedOn` /
  `accountName`; no `updated_at` on the link table.
- M14 deferred to G2 (needs the implementer's U1). Lease closed.
- Contract digests at freeze: loyalty.ts 4e64d170e7de, schema.sql 538b07ed5d27, migration 5556add92e47, loyalty.test.ts 7e3d8f61eb85.

## IMPL — paused for A1 (2026-12-01)
- Implementer stopped before coding: T42a-U8 (`lib/loyalty.test.ts` `membershipView`) and T42a-C10
  (`app/api/v1/loyalty/loyalty.test.ts` `MEMBERSHIP_VIEW_ROUTES`) force every other loyalty route to
  `no-transaction-data`, contradicting D9's `numeric-only` for the charge route. A1 (SPEC.md): keep D9; append the
  route to both lists; #9 counts non-comment lines for these files (`changed=5`, `added_routes=2`; `changed=4`) and
  checks each list line equals HEAD's plus the route. First version of the check used `sed` with `[id]` as a regex
  (bracket class) and failed the correct edit; rewritten as a literal bash substitution. Proven on a scratch edit:
  untouched → FAIL, correct append → `OK view list = HEAD + charge route` for both, an extra element → FAIL;
  files restored, shasum identical.

## G2 — PASS (2026-12-02, orchestrator re-run; amendments A0–A1)
- Implementer resumed twice (A1 pause; one usage-limit stop mid mutation run — it verified no mutant was left applied,
  shasums and `git diff --stat` identical, then re-ran the whole mutation set). M1–M13, M15, M16 killed (32 file and
  2 DB mutants); four first-survivors closed by strengthening I2, I3, I4 (EVIDENCE.md). Its first verbatim #3 run
  failed with the test name cut off by `tail -8`; two reruns green, no code change — suspected load timeout.
- M14 (orchestrator, under the lease): `amount: z.number()`, the matched refine forced true, an added `merchant` key →
  each fails T42e2c-U1; each restore shasum identical; 2/2 after. Lease closed.
- Re-run, dataless 0, contract digests equal to the G1 freeze, `dom=02`: 1 `exit=0`; 2 `exit=0`, 0 errors 5 warnings;
  5 `8 passed (8)` / `8`; 6 `2 passed (2)` / `2`; 7 `1 passed (1)` / `1`; 8 `9 passed (9)`; 9 all lines as expected
  (A1 `changed=5 … added_routes=2`, `changed=4`, both `OK view list = HEAD + charge route`; response list R=4, R+1=5);
  10 nine OK lines; 11 three OK lines; 12 `exit=0 1 1 0`; 15 `OK scheduler order`, `OK scheduler additive`;
  3 `130 passed (130)` / `1495 passed (1495)` (exit 0, first run, no flake); 4 `0 453 0`; 14 `0,0,0,0,0,0,0,0,0`;
  13 `t t down=0 f f up=0 t t t`; 14 again clean.

## G3 — BLOCK (2026-12-02, REVIEW-1.md) → cycle 1
- B1: a confirmed link whose row turns non-positive strands the stay (no entry, no offers, unlink refused). Gift
  safety otherwise held. Nits N1–N6.
- Amendment A2 (SPEC.md): the pass ends visible non-positive links (no rejection); unlink refused only for no link or
  a gift-held link; tests inside I2/I4 (counts unchanged); M17–M19. N1 fixed under A2 (H20 stay property `Gift`).
- Back to the implementer (cycle 1).

## G2 (cycle 1) — PASS (2026-12-02, orchestrator re-run)
- Implementer: A2 in the store (`endNonPositiveLinks`, unlink refused only for no link or a gift-held link) and the
  pass (step 0); I2/I4 extended, no new `it`; N1 fixed in H20; all mutations re-run against cycle-1 code, M17–M19
  killed. Its batch #3 again failed once under load (three unrelated files timing out at ~190s, load ≈ 9) and passed
  verbatim on rerun.
- Orchestrator: #3 run FIRST on a quiet machine (no vitest/eslint/next running, load ≈ 5, dataless 0) →
  `130 passed (130)` / `1495 passed (1495)`, exit 0. Then, contract digests equal to the G1 freeze: 1 `exit=0`;
  5 `8`/`8`; 6 `2`/`2`; 7 `1`/`1`; 8 `9 passed`; 9 all lines as expected incl. both `OK view list`; 10 nine OK;
  11 three OK; 12 `exit=0 1 1 0`; 15 both OK; 4 `0 453 0` (`dom=02`); 14 clean; 13 `t t down=0 f f up=0 t t t`;
  14 clean; 2 `exit=0`, 0 errors 5 warnings.

## G3 (cycle 1) — ACCEPT_WITH_NITS (2026-12-02, REVIEW-2.md)
- B1 closed, no new gift leak, no new race; M17–M19 caught; N1 fixed. N2–N7 open in NITS.md. No inconclusive items.

## G4 — PASS (2026-12-02, orchestrator)
- Tree unchanged since G2 cycle 1 (status checksum identical before and after the build).
- `npm run build` exit 0 (`/api/v1/loyalty/stays/[id]/charge` and `/travel` listed). From G2 cycle 1: unit
  130 / 1495 on a quiet machine; integration `0 453 0`; tsc 0; lint 0 errors 5 warnings; migrate down/up (#13) clean;
  contract digests equal to the G1 freeze.
- Gift safety: ledger read only via `visibleTransactions(null)` (#10 `OK read path only`), no ledger writes, no ledger
  text columns; route `numeric-only`, `/travel` unchanged class; two reviews found no leak.
- No real data: fabricated `ZQ42E` fixtures; figure scan clean.
