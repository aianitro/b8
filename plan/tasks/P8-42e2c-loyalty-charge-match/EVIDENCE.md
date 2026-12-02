# EVIDENCE — P8-42e2c-loyalty-charge-match

Implementer evidence for the frozen SPEC with amendments A0 and A1 and the owner's decisions applied.
Every acceptance command was run from the repo root under macOS `/bin/bash`, in the spec's run order
(1, 2, 5 to 12 and 15, then 3 and 4, then 14, then 13, then 14 again), against
`postgresql://localhost/b8_p42a_throwaway`, with the four `ANTHROPIC_*` variables unset. The fenced
blocks #4, #9, #10, #11, #13 and #15 were copied out of SPEC.md unchanged into scratch scripts and run
with `/bin/bash`. Before the full suites: `dataless=0 dom=02 head=16e7353` (no iCloud-dataless file under `apps/` or
`packages/`; the 2nd of the month, so command 4 expects `0 453 0`). Nothing here comes from the
owner's ledger; no amount is quoted, and every name carries the `ZQ42E` prefix.

## Verdict against the Expected column

| # | Matches Expected? | Note |
|---|---|---|
| 1 | yes | `exit=0` |
| 2 | yes | `exit=0`, 0 errors, 5 warnings (the five carried ones; none in a file this task touched) |
| 3 | yes, on the second verbatim run | The first verbatim run, inside the batch, printed only npm's `Lifecycle script test failed` lines. A plain full rerun straight afterwards, and the second verbatim run, both printed `Test Files  130 passed (130)` and `Tests  1495 passed (1495)`. The first run's failing test is not known: `tail -8` cut it off. See "Not explained" below |
| 4 | yes | `0 453 0`, `dom=02`. The daily-job tests were also run on their own: 4 files, 45 tests, all passed |
| 5 | yes | `Tests  8 passed (8)` then `8` |
| 6 | yes | `Tests  2 passed (2)` then `2` |
| 7 | yes | `Tests  1 passed (1)` then `1` |
| 8 | yes | `Tests  9 passed (9)` |
| 9 | yes | Every line as printed in A1, including `changed=5 … added_routes=2`, `changed=4`, and both `OK view list = HEAD + charge route` lines |
| 10 | yes | all nine `OK` lines |
| 11 | yes | `OK carried files byte-identical`, `exit=0`, `existing-migrations-exit=0` |
| 12 | yes | `exit=0`, `1`, `1`, `0` |
| 13 | yes | `t t down=0 f f up=0 t t t` |
| 14 | yes | `0,0,0,0,0,0,0,0,0` after command 4, and again after command 13 |
| 15 | yes | `OK scheduler order`, `OK scheduler additive` |

### Not explained

Command 3's first run, inside the batch, failed. That batch ran commands 1, 2 and 5 to 12 and 15
straight before it, after the mutation runner had restored every file (both checks below). Two
complete reruns passed with the expected counts and no source change between them: a plain
`npm test` and the second verbatim command 3. The likeliest cause is the 5-second per-test timeout of
the source-scanning tests under load; that is already a known problem on this iCloud-synced checkout.
That cause is not confirmed. The orchestrator's G2 run will show whether it recurs.

## Command outputs

### 1
```
$ (cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")
exit=0
```

### 2
```
$ O="$(mktemp)"; npm run lint > "$O" 2>&1; echo "exit=$?"; tail -4 "$O"
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
```

### 5
```
$ U=postgresql://localhost/b8_p42a_throwaway; unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyCharges.test.ts 2>&1 | tail -6); grep -cE "it\('T42e2c-I[1-8]:" apps/web/app/api/v1/loyalty/loyaltyCharges.test.ts

 Test Files  1 passed (1)
      Tests  8 passed (8)
   Start at  07:44:53
   Duration  2.13s (tests 53%, import 28%, transform 18%)

8
```

### 6
```
$ unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && npx vitest run lib/loyaltyChargeUi.test.ts 2>&1 | tail -6); grep -cE "it\('T42e2c-U[12]:" apps/web/lib/loyaltyChargeUi.test.ts

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  07:44:55
   Duration  697ms (transform 45%, import 38%, tests 16%, worker 1%)

2
```

### 7
```
$ unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && npx vitest run lib/domain/loyaltyChargeMatch.test.ts 2>&1 | tail -6); grep -cE "it\('T42e2c-U3:" apps/web/lib/domain/loyaltyChargeMatch.test.ts

 Test Files  1 passed (1)
      Tests  1 passed (1)
   Start at  07:44:57
   Duration  187ms (transform 56%, import 22%, tests 13%, worker 8%)

1
```

### 8
```
$ unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && npx vitest run ../../packages/contracts/loyalty.test.ts 2>&1 | tail -6)

 Test Files  1 passed (1)
      Tests  9 passed (9)
   Start at  07:44:58
   Duration  399ms (transform 47%, import 32%, tests 19%, worker 1%)
```

### 9 (fenced block #9 as amended by A1)
```
$ /bin/bash <block #9>
apps/web/lib/loyalty.test.ts changed=5 removed_h19=1 added_h20=1 added_routes=2
packages/contracts/loyalty.test.ts changed=2 removed_16=1 added_17=1
apps/web/lib/giftSurfaceRegistry.ts changed_noncomment=1 added_routes=1 added_class=1
apps/web/lib/loyaltyFlightContract.test.ts removed_outside=0 added_names=1 removed_names=4 readded_names=5
apps/web/lib/loyaltyBookingUi.test.ts changed=2 removed_board=1 added_board=1
apps/web/lib/loyaltyFlightUi.test.ts changed=2 removed_board=1 added_board=1
apps/web/app/api/v1/loyalty/loyalty.test.ts changed=4 removed_24=1 added_25=1
apps/web/app/api/v1/loyalty/loyaltyCard.test.ts changed=2 removed_24=1 added_25=1
apps/web/app/api/v1/loyalty/loyaltyEarn.test.ts changed=2 removed_24=1 added_25=1
apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts changed=2 removed_24=1 added_25=1
apps/web/app/api/v1/loyalty/loyaltyRead.test.ts changed=2 removed_24=1 added_25=1
apps/web/lib/loyalty.test.ts OK view list = HEAD + charge route
apps/web/app/api/v1/loyalty/loyalty.test.ts OK view list = HEAD + charge route
```

### 10
```
$ /bin/bash <block #10>
OK scope
OK one migration
OK no figures
OK no clock calls
OK read path only
OK no ledger writes
OK no ledger text columns
OK no model
OK no data in logs
```

### 11
```
$ /bin/bash <block #11>
OK carried files byte-identical
exit=0
existing-migrations-exit=0
```

### 12
```
$ node --check apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"; grep -c "current = 'H20';" apps/web/scripts/gifts-surface-check.mjs; grep -c "console.log('OK H1-H20');" apps/web/scripts/gifts-surface-check.mjs; grep -c "console.log('OK H1-H19');" apps/web/scripts/gifts-surface-check.mjs
exit=0
1
1
0
```

### 15
```
$ /bin/bash <block #15>
OK scheduler order
OK scheduler additive
```

### 3 — first verbatim run (failed; see "Not explained")
```
$ unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; npm test 2>&1 | tail -8

npm error Lifecycle script `test` failed with error:
npm error code 1
npm error path /Users/andreianpilogov/Documents/b8/app/apps/web
npm error workspace @b8/web@0.1.0
npm error location /Users/andreianpilogov/Documents/b8/app/apps/web
npm error command failed
npm error command sh -c vitest run
```

### 3 — second verbatim run, after #4, #14, #13 and #14 had run
```
$ unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; npm test 2>&1 | tail -8
 Test Files  130 passed (130)
      Tests  1495 passed (1495)
   Start at  08:01:07
   Duration  8.58s (tests 63%, import 25%, transform 11%, worker 1%)

    Isolate  130 workers spawned · ~151ms startup each (spawn + environment, per file)
             at least ~2.66s faster with isolate: false — reuses workers across files instead of one per file
```

### 4
The lines removed from this output are the structured log lines tests print (`{"time": …}`), node's
experimental and deprecation warnings, and the carried tests' diagnostic output (`[reid-dump …]` dumps of
fabricated rows, `C9(d) iteration …` lock-wait notes). The pg `DeprecationWarning` about concurrent
`client.query()` calls comes from a carried test. The new test file, run alone, prints none (`0`).
```
$ /bin/bash <block #4>
0 453 0
dom=02
```

The daily-job integration tests, run on their own to confirm that the real pass inside `runDailyJob`
does not change them:
```
$ (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyInbox.test.ts app/api/v1/loyalty/loyaltyRead.test.ts app/api/v1/loyalty/loyaltyBookingRead.test.ts app/api/v1/loyalty/loyaltyFlightRead.test.ts 2>&1 | tail -6)

 Test Files  4 passed (4)
      Tests  45 passed (45)
   Start at  08:00:35
   Duration  13.17s (tests 81%, import 14%, transform 5%)
```

### 14 (after command 4)
```
$ psql postgresql://localhost/b8_p42a_throwaway -Atc "select … (as in SPEC.md #14)"
0,0,0,0,0,0,0,0,0
```

### 13
```
$ /bin/bash <block #13>
t
t
down=0
f
f
up=0
t
t
t
```

### 14 (after command 13)
```
$ psql postgresql://localhost/b8_p42a_throwaway -Atc "select … (as in SPEC.md #14)"
0,0,0,0,0,0,0,0,0
```

## Mutation proof (M1 to M13, M15, M16; M14 is the orchestrator's)

A scratch script kept outside the repo (`mutate.py`) makes each break as an exact, single-occurrence string replacement.
Before each break it records the file's `shasum`. It runs the named test with `-t "T42e2c-<id>:"`, or
command 7's file for U3, or block #15 for C15. Then it writes the original bytes back, compares the
`shasum`, and reruns the test. Around the whole run, `git diff --stat` and the four files' `shasum`s
were recorded and compared:

```
git diff --stat identical before and after the mutations
four mutated files shasum-identical
```

The run below is against the final test file. M10 changes the database, not a file, so it is in its
own block. It drops each unique constraint on the throwaway DB, runs I3, re-adds the constraint, and
compares a hash of the table's constraint definitions before and after. M2b, the "read as a named
viewer" half of M2, was added after the main run and is shown separately.

```
### M1: accept a non-positive amount (sign filter replaced by IS NOT NULL) (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 5528, 5527, 5525 ] to deeply equal [ 5525 ]
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I1: Tests  1 passed | 7 skipped (8)
### M2: drop the gift-held filter from the hard filters (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I4: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I4: a gift-held row is a candidate for nobody, its link is hidden for everyone until the reveal, and no text of it escapes | AssertionError: expected { stayId: 4635, …(11) } to be undefined
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I4: Tests  1 passed | 7 skipped (8)
### M3a: drop the transfer-group filter (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 5567, 5562 ] to deeply equal [ 5562 ]
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I1: Tests  1 passed | 7 skipped (8)
### M3b: drop the hidden filter (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 5597, 5593 ] to deeply equal [ 5593 ]
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I1: Tests  1 passed | 7 skipped (8)
### M3c: drop the operational-landscape filter (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 5630, 5624 ] to deeply equal [ 5624 ]
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I1: Tests  1 passed | 7 skipped (8)
### M4a: widen the window by a day before the check-in (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 5655, 5664 ] to deeply equal [ 5655 ]
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I1: Tests  1 passed | 7 skipped (8)
### M4b: widen the window by a day after check-out plus seven (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 5696, 5686 ] to deeply equal [ 5686 ]
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I1: Tests  1 passed | 7 skipped (8)
### M4c: drop the window (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 5727, 5717, 5726 ] to deeply equal [ 5717 ]
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I1: Tests  1 passed | 7 skipped (8)
### M5a: let the text signal match partial words (apps/web/lib/domain/loyaltyChargeMatch.ts)
shasum before: 6b2de1097ebb4aa2e9fecc0571e76c1d74ca727b
  mutated  U3: Tests  1 failed (1) | FAIL  lib/domain/loyaltyChargeMatch.test.ts > the text signal > T42e2c-U3: whole qualifying words only, two of a property or the program's first, pure and boolean | AssertionError: expected { …(2) } to deeply equal { …(2) }
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 5756, 5755, 5748 ] to deeply equal [ 5748 ]
shasum after restore: 6b2de1097ebb4aa2e9fecc0571e76c1d74ca727b (identical)
  restored U3: Tests  1 passed (1)
  restored I1: Tests  1 passed | 7 skipped (8)
### M5b: let one of two property words suffice (apps/web/lib/domain/loyaltyChargeMatch.ts)
shasum before: 6b2de1097ebb4aa2e9fecc0571e76c1d74ca727b
  mutated  U3: Tests  1 failed (1) | FAIL  lib/domain/loyaltyChargeMatch.test.ts > the text signal > T42e2c-U3: whole qualifying words only, two of a property or the program's first, pure and boolean | AssertionError: expected { …(2) } to deeply equal { …(2) }
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 5786, 5779 ] to deeply equal [ 5779 ]
shasum after restore: 6b2de1097ebb4aa2e9fecc0571e76c1d74ca727b (identical)
  restored U3: Tests  1 passed (1)
  restored I1: Tests  1 passed | 7 skipped (8)
### M6: auto-link an award stay (apps/web/lib/loyaltyChargeMatch.ts)
shasum before: d40e4f3afbc52393b3c83e8fb40f64c93f1d76a0
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected { linked: 3, dissolved: +0 } to deeply equal { linked: 2, dissolved: +0 }
shasum after restore: d40e4f3afbc52393b3c83e8fb40f64c93f1d76a0 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
### M7a: auto-link when two candidates compete for one stay (apps/web/lib/loyaltyChargeMatch.ts)
shasum before: d40e4f3afbc52393b3c83e8fb40f64c93f1d76a0
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected { linked: 3, dissolved: +0 } to deeply equal { linked: 2, dissolved: +0 }
shasum after restore: d40e4f3afbc52393b3c83e8fb40f64c93f1d76a0 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
### M7b: auto-link when two stays compete for one row (apps/web/lib/loyaltyChargeMatch.ts)
shasum before: d40e4f3afbc52393b3c83e8fb40f64c93f1d76a0
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected { linked: 3, dissolved: +0 } to deeply equal { linked: 2, dissolved: +0 }
shasum after restore: d40e4f3afbc52393b3c83e8fb40f64c93f1d76a0 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
### M7c: auto-link a row off the linked card (apps/web/lib/loyaltyChargeMatch.ts)
shasum before: d40e4f3afbc52393b3c83e8fb40f64c93f1d76a0
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected { linked: 3, dissolved: +0 } to deeply equal { linked: 2, dissolved: +0 }
shasum after restore: d40e4f3afbc52393b3c83e8fb40f64c93f1d76a0 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
### M8a: dissolve a confirmed link like an auto link (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected { linked: +0, dissolved: 4 } to deeply equal { linked: +0, dissolved: +0 }
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
### M8b: keep an auto link whose conditions failed (apps/web/lib/loyaltyChargeMatch.ts)
shasum before: d40e4f3afbc52393b3c83e8fb40f64c93f1d76a0
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected { linked: +0, dissolved: +0 } to deeply equal { linked: +0, dissolved: 7 }
shasum after restore: d40e4f3afbc52393b3c83e8fb40f64c93f1d76a0 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
### M9a: forget a rejection when finding candidates (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected { stayId: 5531, …(11) } to be undefined
  mutated  I3: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I3: confirm, reject and unlink act on offered charges only, refuse with one body, and one stay gets one charge under concurrency | AssertionError: expected [ 6655, 6656 ] to deeply equal [ 6656 ]
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
  restored I3: Tests  1 passed | 7 skipped (8)
### M9b: record no rejection on unlink (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected { linked: 1, dissolved: +0 } to deeply equal { linked: +0, dissolved: +0 }
  mutated  I3: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I3: confirm, reject and unlink act on offered charges only, refuse with one body, and one stay gets one charge under concurrency | AssertionError: expected [ 200, { stayId: 5694, …(11) } ] to deeply equal [ 200, null ]
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
  restored I3: Tests  1 passed | 7 skipped (8)
### M10c: treat a lost race as an error instead of the refusal (no 23505 mapping) (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I3: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I3: confirm, reject and unlink act on offered charges only, refuse with one body, and one stay gets one charge under concurrency
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I3: Tests  1 passed | 7 skipped (8)
### M11a: let confirm accept a row that is not offered (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I3: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I3: confirm, reject and unlink act on offered charges only, refuse with one body, and one stay gets one charge under concurrency
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I3: Tests  1 passed | 7 skipped (8)
### M11b: answer one refusal with a distinguishable body (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I3: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I3: confirm, reject and unlink act on offered charges only, refuse with one body, and one stay gets one charge under concurrency | AssertionError: expected 2 to be 1 // Object.is equality
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I3: Tests  1 passed | 7 skipped (8)
### M12a: show a link whose row is gift-held (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I4: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I4: a gift-held row is a candidate for nobody, its link is hidden for everyone until the reveal, and no text of it escapes | AssertionError: expected { stayId: 5884, …(11) } to be undefined
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I4: Tests  1 passed | 7 skipped (8)
### M12b: hide a held link for ever, past the reveal (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I4: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I4: a gift-held row is a candidate for nobody, its link is hidden for everyone until the reveal, and no text of it escapes | AssertionError: expected undefined to be 7082 // Object.is equality
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I4: Tests  1 passed | 7 skipped (8)
### M13a: write a stay on confirm (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I6: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I6: the pass and the three actions write nothing but the two link tables, and never a cash price | AssertionError: expected '[[{"r":{"id":7088,"date":"2026-10-24"…' to be '[[{"r":{"id":7088,"date":"2026-10-24"…' // Object.is equality
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I6: Tests  1 passed | 7 skipped (8)
### M13b: copy a charge into the redemption price on confirm (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I6: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I6: the pass and the three actions write nothing but the two link tables, and never a cash price
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I6: Tests  1 passed | 7 skipped (8)
### M13c: write the ledger row on confirm (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I6: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I6: the pass and the three actions write nothing but the two link tables, and never a cash price | AssertionError: expected '[[{"r":{"id":7100,"date":"2026-10-24"…' to be '[[{"r":{"id":7100,"date":"2026-10-24"…' // Object.is equality
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I6: Tests  1 passed | 7 skipped (8)
### M13d: write an instrument on confirm (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I6: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I6: the pass and the three actions write nothing but the two link tables, and never a cash price | AssertionError: expected '[[{"r":{"id":7106,"date":"2026-10-24"…' to be '[[{"r":{"id":7106,"date":"2026-10-24"…' // Object.is equality
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I6: Tests  1 passed | 7 skipped (8)
### M15a: exceed the cap (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I8: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I8: the newest fifty by check-in then stay id, hasMore exactly beyond fifty, offers and matches interleaved, and nothing for nothing | AssertionError: expected false to be true // Object.is equality
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I8: Tests  1 passed | 7 skipped (8)
### M15b: drop hasMore (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I8: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I8: the newest fifty by check-in then stay id, hasMore exactly beyond fifty, offers and matches interleaved, and nothing for nothing | AssertionError: expected [ 50, false ] to deeply equal [ 50, true ]
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I8: Tests  1 passed | 7 skipped (8)
### M16a: move the scheduler call after the digest (apps/web/lib/scheduler.ts)
shasum before: 0e9f0415d29b48095143b482c057d9b68b391676
  mutated  I7: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I7: the daily hook resolves, links as the pass does, swallows a failure with one fixed line, and runs between the flights read and the digest | AssertionError: expected 8235 to be greater than 8261
  mutated  C15: FAIL scheduler order: flights=95 pass=142 digest=141 / OK scheduler additive
shasum after restore: 0e9f0415d29b48095143b482c057d9b68b391676 (identical)
  restored I7: Tests  1 passed | 7 skipped (8)
  restored C15: OK scheduler order / OK scheduler additive
### M16b: let the pass reject into the daily job (apps/web/lib/loyaltyChargeMatch.ts)
shasum before: d40e4f3afbc52393b3c83e8fb40f64c93f1d76a0
  mutated  I7: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I7: the daily hook resolves, links as the pass does, swallows a failure with one fixed line, and runs between the flights read and the digest | AssertionError: promise rejected "Error: ZQ42E boom ZQ42ENUMBERCANARY7K9X" instead of resolving
shasum after restore: d40e4f3afbc52393b3c83e8fb40f64c93f1d76a0 (identical)
  restored I7: Tests  1 passed | 7 skipped (8)
```

```
### M2b: read the ledger as a viewer who may see every gift (nothing masked) (apps/web/lib/loyaltyChargeStore.ts)
shasum before: e0fee0de9284e33ac370d7c2565e29adb8216470
  mutated  I4: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I4: a gift-held row is a candidate for nobody, its link is hidden for everyone until the reveal, and no text of it escapes | AssertionError: expected { Object (stayId, membershipId, ...) } to be undefined
shasum after restore: e0fee0de9284e33ac370d7c2565e29adb8216470 (identical)
  restored I4: Tests  1 passed | 7 skipped (8)
```

```
constraints before: 4b2d5ac3bcde
### M10-transaction: drop loyalty_stay_charges_transaction_key on the throwaway DB
  mutated  I3: AssertionError: expected [ 200, 200 ] to deeply equal [ 200, 400 ]       Tests  1 failed | 7 skipped (8) 
  constraints after restore: 4b2d5ac3bcde
  restored I3:       Tests  1 passed | 7 skipped (8) 
### M10-stay: drop loyalty_stay_charges_stay_key on the throwaway DB
  mutated  I3: AssertionError: expected 'inserted' to be '23505' // Object.is equality       Tests  1 failed | 7 skipped (8) 
  constraints after restore: 4b2d5ac3bcde
  restored I3:       Tests  1 passed | 7 skipped (8) 
```

How the mutation runs shaped the tests. Each of these was found by a mutant that survived, and the
test was changed so the mutant now fails:

- **M2 (gift filter dropped).** A held row's text is masked to the label `Gift`, so the text signal
  alone already refused it. I4 now also seeds a stay whose property is `Gift`, which matches the label,
  so only the gift-held filter keeps the row out.
- **M9b (unlink records no rejection).** I2 now unlinks an auto link and runs the pass again. That
  stay must stay unlinked.
- **M10 (transaction key).** The two concurrent confirms in I3 did not always collide. A row lock
  now holds both at their insert until both are waiting, so only the unique key can refuse the second.
- **M10 (stay key).** The stay's `FOR UPDATE` lock serialises every action on one stay, so no request
  can reach the per-stay unique key. I3 now checks that key directly: a raw second insert for a linked
  stay must fail with `23505`. M10c, the 23505-to-refusal mapping removed, is also killed (above).

## Sample payload and route answers (fabricated)

A scratch script kept outside the repo (`sample.ts`) seeds one membership with a linked card and two stays. The second stay is an
award stay, so the pass may only offer it. The sample adds three rows: one on the card in the first
stay's window, and one on the card plus one on checking in the second stay's window. It then runs the
pass and the loader, calls the real route handler with no credential, and calls `changeStayCharge`
for confirm, a repeated confirm, and unlink. The store's results are wrapped as `answer()` wraps
them. All its rows are removed afterwards. Each amount is shown here as `<amount>` so that no figure
lands in a tracked file. The script printed canonical two-decimal text, each one a fabricated repeated digit. Ids are the throwaway DB's.

```
pass: {"linked":1,"dissolved":0}
payload: {
  "charges": [
    {
      "stayId": 4385,
      "membershipId": 1233,
      "programId": 42001,
      "property": "ZQ42E Amber Falls",
      "maskedCode": "••••LEA1",
      "checkIn": "2026-11-27",
      "checkOut": "2026-11-29",
      "state": "booked",
      "match": "matched",
      "charge": {
        "transactionId": 5228,
        "postedOn": "2026-11-29",
        "amount": "<amount>",
        "accountName": "ZQ42E Sample Card"
      },
      "source": "auto",
      "offers": []
    },
    {
      "stayId": 4386,
      "membershipId": 1233,
      "programId": 42001,
      "property": "ZQ42E Birch Quay",
      "maskedCode": "••••LEB2",
      "checkIn": "2026-11-11",
      "checkOut": "2026-11-13",
      "state": "booked",
      "match": "offered",
      "charge": null,
      "source": null,
      "offers": [
        {
          "transactionId": 5230,
          "postedOn": "2026-11-14",
          "amount": "<amount>",
          "accountName": "ZQ42E Sample Checking",
          "onLinkedCard": false
        },
        {
          "transactionId": 5229,
          "postedOn": "2026-11-13",
          "amount": "<amount>",
          "accountName": "ZQ42E Sample Card",
          "onLinkedCard": true
        }
      ]
    }
  ],
  "hasMore": false
}
route, no credential: 401 {"success":false,"error":{"code":"UNAUTHENTICATED","message":"This request carried no valid session."}}
confirm (store result as the route answers it): {"success":true,"data":{"charge":{"stayId":4386,"membershipId":1233,"programId":42001,"property":"ZQ42E Birch Quay","maskedCode":"••••LEB2","checkIn":"2026-11-11","checkOut":"2026-11-13","state":"booked","match":"matched","charge":{"transactionId":5229,"postedOn":"2026-11-13","amount":"<amount>","accountName":"ZQ42E Sample Card"},"source":"confirmed","offers":[]}}}
confirm again (refusal): {"success":false,"error":{"code":"INVALID_INPUT","message":"That charge cannot be changed for this stay."}}
unlink: {"success":true,"data":{"charge":null}}
```

## Which queries read the ledger, and how

Every ledger read of this task is in `apps/web/lib/loyaltyChargeStore.ts`, through one row source,
`const LEDGER = visibleTransactions(null);`. No added file names the ledger table after `FROM`,
`JOIN`, `UPDATE` or `INTO`, none uses `giftMaskedSql`, `giftHeldSql`, `giftLinkedSql` or `giftStore`,
and no loader, pass or route function takes a viewer, a user id or a session (command 10, "OK read path
only"). The statements:

1. `candidatesOn(q, stayId)`: the candidate pairs (stay, row). The row source is `${LEDGER} t`,
   joined to the account for its name and landscape. Hard filters: `NOT t.gift_masked`,
   `t.amount > 0`, `t.transfer_group_id IS NULL`, `NOT t.hidden`, `a.landscape = 'operational'`.
   Then the window. A rejected pair and a row linked to a different stay are excluded by `NOT EXISTS`.
   The row's `name` and `merchant_name` go to `chargeTextSignal` and are dropped inside that function.
2. `entriesOn` (the loader and the route's answer): the link rows joined to `${LEDGER} t`, for the
   row's date, amount text, account name and `shown = NOT t.gift_masked AND t.amount > 0`.
3. `autoLinksForPass()` (the pass's dissolve step): the auto links joined to `${LEDGER} t`, for the
   hard filters, the window and the text signal.

Columns of the ledger named anywhere: `id`, `account_id`, `date`, `amount`, `name`, `merchant_name`,
`hidden`, `transfer_group_id`, `gift_masked`. The only writes are to `loyalty_stay_charges` and
`loyalty_stay_charge_rejections`. A `SELECT … FOR UPDATE` lock is taken on the stay row; it changes no
column. I6 compares the whole rows to confirm this.

## Decisions taken within the spec (for the reviewer)

- **A link is "shown" only while its row is not gift-held AND its amount is still strictly
  positive.** The spec names the gift condition (D9). The amount condition is the implementer's.
  The contract's `LoyaltyChargeAmountSchema` can only spell a positive amount. Without the condition,
  a confirmed link whose row a sync later turned into a refund would make the payload fail its
  schema. Such a stay has no entry until the person unlinks it; the pass dissolves an auto link in
  that state.
- **A stay that holds any link gets no offers.** This covers a link that is not shown. A confirm for
  that stay would be refused (D7), and D9 says such a stay "shows as unmatched, with no offers drawn
  from the held row". So the stay has no entry.
- **`unlink` is refused for a link that is not shown.** That is the link whose row a gift holds. An
  accepted unlink would tell the caller that a hidden link exists, so it is refused with the same
  400 body as "no link". I4 asserts this.
- **D3.4, "the only matchable stay", counts every booked stay, linked or not.** This is the literal
  reading. It also keeps the pass idempotent within one run: linking a stay never changes which stays
  compete for another row. The header of `lib/loyaltyChargeMatch.ts` explains this.
- **No phone-side client file.** Spec #10's "no model" scan forbids `fetch(` in new non-test files.
  The section therefore sends its three actions through the existing `send` in
  `components/LoyaltyRequest.tsx`, as the stays section does. The spec lists a client file under
  `lib/loyaltyCharge*.ts` among the allowed files; it is optional.
- **Route answers in the sample below are the store's result, wrapped exactly as `answer()` wraps
  it.** A real credential needs the passkey harness. The real handler with no credential is shown
  as-is. The integration tests (I3, I4, I5) call the real handler with real sessions and parse every
  answer with `LoyaltyStayChargeResponseSchema`.

## Palette

`components/LoyaltyChargesSection.tsx` uses the gray palette of its sibling /travel sections
(`gray-*`, the blue primary button, the blue-50 badge from the skill's badge pattern). It does not use
the slate palette of the ledger screens. The `uiux-promax` skill says to format currency through
`Intl.NumberFormat`. That conflicts with SPEC.md D8, which forbids any number formatting: the amount is
printed as `$` followed by the stored text. The spec and the file wins, as `LoyaltyRedemptionsSection.tsx`
does. The component's header says so.

## Surface script (T11)

H20 was added to `apps/web/scripts/gifts-surface-check.mjs` and syntax-checked by command 12 only.
It was not run: it needs a dev server and a browserless HTTP environment. The spec leaves that run to
the orchestrator.


---

# Cycle 1 — G3 BLOCK B1, amendment A2, nit N1

## What changed

- **`apps/web/lib/loyaltyChargeStore.ts`.**
  - New `endNonPositiveLinks()`. It runs `DELETE FROM loyalty_stay_charges l USING ${LEDGER} t WHERE t.id = l.transaction_id AND NOT t.gift_masked AND t.amount <= 0`. That ends any link, auto or confirmed, whose row is visible but no longer a positive amount, and it writes no rejection. A gift-held row is excluded by `NOT t.gift_masked`, so its link is kept and hidden (D9).
  - `unlink` no longer goes through the entry. It reads the stay's link directly, through `${LEDGER}`, and refuses only when there is no link or the link's row is gift-held. Either refusal returns the same body as every other refusal. A non-gift link with a non-positive amount now unlinks with 200 and writes a rejection, like any other unlink.
  - The header and docstring comments are updated to match.
- **`apps/web/lib/loyaltyChargeMatch.ts`.** The pass gains step 0, which runs `endNonPositiveLinks()` before the auto-link dissolve and before it reads the stays. A stay whose link ended is therefore weighed afresh by the same run. The count is added to `dissolved`, so the log line still carries only the two counts.
- **`apps/web/app/api/v1/loyalty/loyaltyCharges.test.ts`.** No new `it`; command 5 still prints `8`.
  - **I2** gains two cases, each with a confirmed link whose row is then rewritten to a refund. In the first, `unlink` answers `[200, null]`, the link row is gone and exactly one rejection exists. The second has the same setup plus one positive row on the card, and the pass returns `{ linked: 1, dissolved: 1 }`. No rejection is written, the only link is the new `auto` one, and the stay is listed again as matched.
  - **I4** gains a confirmed link whose row is both gift-held and a refund. The pass returns `{ linked: 0, dissolved: 0 }`, the link row is kept, and `unlink` answers 400 with the shared body. No rejection is written.
  - The existing "refund" dissolve case in I2 is now ended by step 0 instead of the auto dissolve. The total is unchanged.
- **`apps/web/scripts/gifts-surface-check.mjs` (N1).** H20's stay is seeded with the property `Gift`. The good row's text is `ZQ42E SURFACE GIFT SHOP` and the held row's is `ZQ42E SURFACE GIFT <canary>`. A held row's masked label then matches the text rule, so only the gift filter keeps it out, as in I4. Syntax-checked by command 12; not run.
- No edits under `packages/contracts/**`, `migrations/**` or `db/**`. The contract needed no change: an unlink answer is an entry or null, and both shapes already parse. No pin conflicts with A2; command 9 prints the same lines as in cycle 0.

## Verdict against the Expected column (cycle 1)

Run order as before (1, 2, 5 to 12 and 15, then 3 and 4, then 14, 13, 14). Before the full suites: `dataless=0 dom=02 head=16e7353`.

| # | Matches Expected? | Note |
|---|---|---|
| 1 | yes | `exit=0` |
| 2 | yes | `exit=0`, 0 errors, 5 warnings |
| 3 | yes, on the verbatim rerun | It failed again inside the batch. A full, untrimmed reproduction on unchanged code showed three tests in files this task does not touch, each timing out after about 190 seconds of stall, plus one worker that failed to start. The load average was about 9. The verbatim rerun printed `Test Files  130 passed (130)` and `Tests  1495 passed (1495)`. See below |
| 4 | yes | `0 453 0`, `dom=02`; the daily-job tests run alone: 4 files, 45 passed |
| 5 | yes | `Tests  8 passed (8)` then `8` |
| 6 | yes | `Tests  2 passed (2)` then `2` |
| 7 | yes | `Tests  1 passed (1)` then `1` |
| 8 | yes | `Tests  9 passed (9)` |
| 9 | yes | identical to cycle 0 and to A1 |
| 10 | yes | all nine `OK` lines |
| 11 | yes | `OK carried files byte-identical`, `exit=0`, `existing-migrations-exit=0` |
| 12 | yes | `exit=0`, `1`, `1`, `0` |
| 13 | yes | `t t down=0 f f up=0 t t t` |
| 14 | yes | `0,0,0,0,0,0,0,0,0` after command 4 and after command 13 |
| 15 | yes | `OK scheduler order`, `OK scheduler additive` |

### Command 3: the failure, reproduced

In both cycles, the first command 3 inside the batch failed and a rerun passed with no change in
between. In this cycle the failure was reproduced with full output, straight after the batch, on
unchanged code. The failing tests and the error lines:

```
     × T34-C3: every member is strict — a valid fixture parses and the same plus one unknown key fails 190163ms
     × the WebAuthn expected-origin set is a non-empty, explicit subset of the host-guard allowlist, never the wildcard, never derived from the request 190239ms
     × blocks editing a committed migration even with the lease open 190334ms
 FAIL  ../../packages/contracts/findings.test.ts > P5-34 finding contract > T34-C3: every member is strict — a valid fixture parses and the same plus one unknown key fails
Error: Test timed out in 5000ms.
 FAIL  ../../.claude/hooks/scope-guard.test.mts > committed migrations are immutable > blocks editing a committed migration even with the lease open
Error: Hook timed out in 10000ms.
 FAIL  lib/webauthnOrigins.test.ts > the WebAuthn relying-party configuration > the WebAuthn expected-origin set is a non-empty, explicit subset of the host-guard allowlist, never the wildcard, never derived from the request
Error: Test timed out in 5000ms.
Error: [vitest-pool]: Failed to start forks worker for test files /Users/andreianpilogov/Documents/b8/app/apps/web/lib/domain/breachAlert.test.ts.
Caused by: Error: [vitest-pool-runner]: Timeout waiting for worker to respond
 Test Files  3 failed | 126 passed (129)
      Tests  3 failed | 1469 passed (1472)
     Errors  1 error
```

None of those files is touched by this task (`packages/contracts/findings.test.ts`,
`lib/webauthnOrigins.test.ts`, `.claude/hooks/scope-guard.test.mts`, and `lib/domain/breachAlert.test.ts`
for the worker that did not start). Each test waited about 190 seconds before its 5- or 10-second
timeout fired, which means the workers stalled; the assertions themselves did not fail. The dataless
count was `0` before and after. `uptime` showed a load average near 9 when the rerun began. The cause
looks environmental: the machine is under load after about 20 minutes of integration runs. That is
not proven.

```
$ unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; npm test 2>&1 | tail -8   # verbatim rerun
 Test Files  130 passed (130)
      Tests  1495 passed (1495)
   Start at  09:07:40
   Duration  10.98s (tests 62%, import 26%, transform 10%, worker 2%)

    Isolate  130 workers spawned · ~223ms startup each (spawn + environment, per file)
             at least ~3.92s faster with isolate: false — reuses workers across files instead of one per file
```

### Other cycle-1 outputs

```
$ (cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")
exit=0
```

```
$ O="$(mktemp)"; npm run lint > "$O" 2>&1; echo "exit=$?"; tail -4 "$O"
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
```

```
$ <command 5>

 Test Files  1 passed (1)
      Tests  8 passed (8)
   Start at  08:31:57
   Duration  2.49s (tests 52%, import 29%, transform 19%)

8
```

```
$ <command 6>

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  08:32:00
   Duration  699ms (transform 44%, import 38%, tests 17%, worker 1%)

2
```

```
$ <command 7>

 Test Files  1 passed (1)
      Tests  1 passed (1)
   Start at  08:32:02
   Duration  189ms (transform 56%, import 22%, tests 13%, worker 8%)

1
```

```
$ <command 8>

 Test Files  1 passed (1)
      Tests  9 passed (9)
   Start at  08:32:03
   Duration  379ms (transform 46%, import 33%, tests 20%, worker 1%)
```

```
$ /bin/bash <block #9>
apps/web/lib/loyalty.test.ts changed=5 removed_h19=1 added_h20=1 added_routes=2
packages/contracts/loyalty.test.ts changed=2 removed_16=1 added_17=1
apps/web/lib/giftSurfaceRegistry.ts changed_noncomment=1 added_routes=1 added_class=1
apps/web/lib/loyaltyFlightContract.test.ts removed_outside=0 added_names=1 removed_names=4 readded_names=5
apps/web/lib/loyaltyBookingUi.test.ts changed=2 removed_board=1 added_board=1
apps/web/lib/loyaltyFlightUi.test.ts changed=2 removed_board=1 added_board=1
apps/web/app/api/v1/loyalty/loyalty.test.ts changed=4 removed_24=1 added_25=1
apps/web/app/api/v1/loyalty/loyaltyCard.test.ts changed=2 removed_24=1 added_25=1
apps/web/app/api/v1/loyalty/loyaltyEarn.test.ts changed=2 removed_24=1 added_25=1
apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts changed=2 removed_24=1 added_25=1
apps/web/app/api/v1/loyalty/loyaltyRead.test.ts changed=2 removed_24=1 added_25=1
apps/web/lib/loyalty.test.ts OK view list = HEAD + charge route
apps/web/app/api/v1/loyalty/loyalty.test.ts OK view list = HEAD + charge route
```

```
$ /bin/bash <block #10>
OK scope
OK one migration
OK no figures
OK no clock calls
OK read path only
OK no ledger writes
OK no ledger text columns
OK no model
OK no data in logs
```

```
$ /bin/bash <block #11>
OK carried files byte-identical
exit=0
existing-migrations-exit=0
```

```
$ <command 12>
exit=0
1
1
0
```

```
$ /bin/bash <block #15>
OK scheduler order
OK scheduler additive
```

```
$ /bin/bash <block #4>   # log, warning and diagnostic lines trimmed as in cycle 0
0 453 0
dom=02
```

```
$ <daily-job integration tests, as in cycle 0>

 Test Files  4 passed (4)
      Tests  45 passed (45)
   Start at  09:03:49
   Duration  13.87s (tests 78%, import 15%, transform 7%)
```

```
$ <command 14, after command 4>
0,0,0,0,0,0,0,0,0
```

```
$ /bin/bash <block #13>
t
t
down=0
f
f
up=0
t
t
t
```

```
$ <command 14, after command 13>
0,0,0,0,0,0,0,0,0
```

## Mutation proof (cycle 1)

All mutants from cycle 0 were re-run against the cycle-1 code and tests, together with A2's M17, M18
and M19. That is 35 file mutants plus the 2 database mutants. Two break strings had to follow the
new unlink code: M9b now drops the rejection insert keyed on `link.rows[0].transactionId`, and M11b
now changes the body of the refusal for "no link, or a gift-held link". Every mutant fails its test.
Every file is shasum-identical after restore, and every test passes again:

```
git diff --stat identical before and after the mutations
four mutated files shasum-identical
```

```
### M1: accept a non-positive amount (sign filter replaced by IS NOT NULL) (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 615, 614, 612 ] to deeply equal [ 612 ]
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I1: Tests  1 passed | 7 skipped (8)
### M2: drop the gift-held filter from the hard filters (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I4: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I4: a gift-held row is a candidate for nobody, its link is hidden for everyone until the reveal, and no text of it escapes | AssertionError: expected { stayId: 523, …(11) } to be undefined
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I4: Tests  1 passed | 7 skipped (8)
### M2b: read the ledger as a viewer who may see every gift (nothing masked) (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I4: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I4: a gift-held row is a candidate for nobody, its link is hidden for everyone until the reveal, and no text of it escapes | AssertionError: expected { stayId: 529, …(11) } to be undefined
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I4: Tests  1 passed | 7 skipped (8)
### M3a: drop the transfer-group filter (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 662, 657 ] to deeply equal [ 657 ]
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I1: Tests  1 passed | 7 skipped (8)
### M3b: drop the hidden filter (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 692, 688 ] to deeply equal [ 688 ]
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I1: Tests  1 passed | 7 skipped (8)
### M3c: drop the operational-landscape filter (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 725, 719 ] to deeply equal [ 719 ]
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I1: Tests  1 passed | 7 skipped (8)
### M4a: widen the window by a day before the check-in (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 750, 759 ] to deeply equal [ 750 ]
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I1: Tests  1 passed | 7 skipped (8)
### M4b: widen the window by a day after check-out plus seven (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 791, 781 ] to deeply equal [ 781 ]
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I1: Tests  1 passed | 7 skipped (8)
### M4c: drop the window (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 822, 812, 821 ] to deeply equal [ 812 ]
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I1: Tests  1 passed | 7 skipped (8)
### M5a: let the text signal match partial words (apps/web/lib/domain/loyaltyChargeMatch.ts)
shasum before: 6b2de1097ebb4aa2e9fecc0571e76c1d74ca727b
  mutated  U3: Tests  1 failed (1) | FAIL  lib/domain/loyaltyChargeMatch.test.ts > the text signal > T42e2c-U3: whole qualifying words only, two of a property or the program's first, pure and boolean | AssertionError: expected { …(2) } to deeply equal { …(2) }
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 851, 850, 843 ] to deeply equal [ 843 ]
shasum after restore: 6b2de1097ebb4aa2e9fecc0571e76c1d74ca727b (identical)
  restored U3: Tests  1 passed (1)
  restored I1: Tests  1 passed | 7 skipped (8)
### M5b: let one of two property words suffice (apps/web/lib/domain/loyaltyChargeMatch.ts)
shasum before: 6b2de1097ebb4aa2e9fecc0571e76c1d74ca727b
  mutated  U3: Tests  1 failed (1) | FAIL  lib/domain/loyaltyChargeMatch.test.ts > the text signal > T42e2c-U3: whole qualifying words only, two of a property or the program's first, pure and boolean | AssertionError: expected { …(2) } to deeply equal { …(2) }
  mutated  I1: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I1: only a positive, visible, non-transfer, operational row in the window whose text names the stay is offered; three at most, newest first | AssertionError: expected [ 881, 874 ] to deeply equal [ 874 ]
shasum after restore: 6b2de1097ebb4aa2e9fecc0571e76c1d74ca727b (identical)
  restored U3: Tests  1 passed (1)
  restored I1: Tests  1 passed | 7 skipped (8)
### M6: auto-link an award stay (apps/web/lib/loyaltyChargeMatch.ts)
shasum before: cc34a7f5f42d46437ea8c506ec2b326b244b2817
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected { linked: 3, dissolved: +0 } to deeply equal { linked: 2, dissolved: +0 }
shasum after restore: cc34a7f5f42d46437ea8c506ec2b326b244b2817 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
### M7a: auto-link when two candidates compete for one stay (apps/web/lib/loyaltyChargeMatch.ts)
shasum before: cc34a7f5f42d46437ea8c506ec2b326b244b2817
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected { linked: 3, dissolved: +0 } to deeply equal { linked: 2, dissolved: +0 }
shasum after restore: cc34a7f5f42d46437ea8c506ec2b326b244b2817 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
### M7b: auto-link when two stays compete for one row (apps/web/lib/loyaltyChargeMatch.ts)
shasum before: cc34a7f5f42d46437ea8c506ec2b326b244b2817
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected { linked: 3, dissolved: +0 } to deeply equal { linked: 2, dissolved: +0 }
shasum after restore: cc34a7f5f42d46437ea8c506ec2b326b244b2817 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
### M7c: auto-link a row off the linked card (apps/web/lib/loyaltyChargeMatch.ts)
shasum before: cc34a7f5f42d46437ea8c506ec2b326b244b2817
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected { linked: 3, dissolved: +0 } to deeply equal { linked: 2, dissolved: +0 }
shasum after restore: cc34a7f5f42d46437ea8c506ec2b326b244b2817 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
### M8a: dissolve a confirmed link like an auto link (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected { linked: +0, dissolved: 4 } to deeply equal { linked: +0, dissolved: +0 }
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
### M8b: keep an auto link whose conditions failed (apps/web/lib/loyaltyChargeMatch.ts)
shasum before: cc34a7f5f42d46437ea8c506ec2b326b244b2817
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected { linked: +0, dissolved: 1 } to deeply equal { linked: +0, dissolved: 7 }
shasum after restore: cc34a7f5f42d46437ea8c506ec2b326b244b2817 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
### M9a: forget a rejection when finding candidates (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected { stayId: 1441, …(11) } to be undefined
  mutated  I3: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I3: confirm, reject and unlink act on offered charges only, refuse with one body, and one stay gets one charge under concurrency | AssertionError: expected [ 1771, 1772 ] to deeply equal [ 1772 ]
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
  restored I3: Tests  1 passed | 7 skipped (8)
### M9b: record no rejection on unlink (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected [] to deeply equal [ { stay_id: 1602, …(1) } ]
  mutated  I3: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I3: confirm, reject and unlink act on offered charges only, refuse with one body, and one stay gets one charge under concurrency | AssertionError: expected [ 200, { stayId: 1605, …(11) } ] to deeply equal [ 200, null ]
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
  restored I3: Tests  1 passed | 7 skipped (8)
### M10c: treat a lost race as an error instead of the refusal (no 23505 mapping) (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I3: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I3: confirm, reject and unlink act on offered charges only, refuse with one body, and one stay gets one charge under concurrency
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I3: Tests  1 passed | 7 skipped (8)
### M11a: let confirm accept a row that is not offered (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I3: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I3: confirm, reject and unlink act on offered charges only, refuse with one body, and one stay gets one charge under concurrency
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I3: Tests  1 passed | 7 skipped (8)
### M11b: answer one refusal with a distinguishable body (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I3: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I3: confirm, reject and unlink act on offered charges only, refuse with one body, and one stay gets one charge under concurrency | AssertionError: expected 2 to be 1 // Object.is equality
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I3: Tests  1 passed | 7 skipped (8)
### M12a: show a link whose row is gift-held (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I4: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I4: a gift-held row is a candidate for nobody, its link is hidden for everyone until the reveal, and no text of it escapes | AssertionError: expected { stayId: 1797, …(11) } to be undefined
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I4: Tests  1 passed | 7 skipped (8)
### M12b: hide a held link for ever, past the reveal (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I4: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I4: a gift-held row is a candidate for nobody, its link is hidden for everyone until the reveal, and no text of it escapes | AssertionError: expected undefined to be 2204 // Object.is equality
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I4: Tests  1 passed | 7 skipped (8)
### M13a: write a stay on confirm (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I6: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I6: the pass and the three actions write nothing but the two link tables, and never a cash price | AssertionError: expected '[[{"r":{"id":2211,"date":"2026-10-24"…' to be '[[{"r":{"id":2211,"date":"2026-10-24"…' // Object.is equality
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I6: Tests  1 passed | 7 skipped (8)
### M13b: copy a charge into the redemption price on confirm (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I6: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I6: the pass and the three actions write nothing but the two link tables, and never a cash price
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I6: Tests  1 passed | 7 skipped (8)
### M13c: write the ledger row on confirm (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I6: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I6: the pass and the three actions write nothing but the two link tables, and never a cash price | AssertionError: expected '[[{"r":{"id":2223,"date":"2026-10-24"…' to be '[[{"r":{"id":2223,"date":"2026-10-24"…' // Object.is equality
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I6: Tests  1 passed | 7 skipped (8)
### M13d: write an instrument on confirm (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I6: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I6: the pass and the three actions write nothing but the two link tables, and never a cash price | AssertionError: expected '[[{"r":{"id":2229,"date":"2026-10-24"…' to be '[[{"r":{"id":2229,"date":"2026-10-24"…' // Object.is equality
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I6: Tests  1 passed | 7 skipped (8)
### M15a: exceed the cap (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I8: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I8: the newest fifty by check-in then stay id, hasMore exactly beyond fifty, offers and matches interleaved, and nothing for nothing | AssertionError: expected false to be true // Object.is equality
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I8: Tests  1 passed | 7 skipped (8)
### M15b: drop hasMore (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I8: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I8: the newest fifty by check-in then stay id, hasMore exactly beyond fifty, offers and matches interleaved, and nothing for nothing | AssertionError: expected [ 50, false ] to deeply equal [ 50, true ]
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I8: Tests  1 passed | 7 skipped (8)
### M16a: move the scheduler call after the digest (apps/web/lib/scheduler.ts)
shasum before: 0e9f0415d29b48095143b482c057d9b68b391676
  mutated  I7: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I7: the daily hook resolves, links as the pass does, swallows a failure with one fixed line, and runs between the flights read and the digest | AssertionError: expected 8235 to be greater than 8261
  mutated  C15: FAIL scheduler order: flights=95 pass=142 digest=141 / OK scheduler additive
shasum after restore: 0e9f0415d29b48095143b482c057d9b68b391676 (identical)
  restored I7: Tests  1 passed | 7 skipped (8)
  restored C15: OK scheduler order / OK scheduler additive
### M16b: let the pass reject into the daily job (apps/web/lib/loyaltyChargeMatch.ts)
shasum before: cc34a7f5f42d46437ea8c506ec2b326b244b2817
  mutated  I7: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I7: the daily hook resolves, links as the pass does, swallows a failure with one fixed line, and runs between the flights read and the digest | AssertionError: promise rejected "Error: ZQ42E boom ZQ42ENUMBERCANARY7K9X" instead of resolving
shasum after restore: cc34a7f5f42d46437ea8c506ec2b326b244b2817 (identical)
  restored I7: Tests  1 passed | 7 skipped (8)
### M17: the pass keeps a confirmed non-positive link (ends auto ones only) (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected { linked: +0, dissolved: +0 } to deeply equal { linked: 1, dissolved: 1 }
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
### M18: unlink refused for a non-positive non-gift link (requires a shown, matched entry) (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I2: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I2: the pass links only the confident case, is idempotent, dissolves an auto link that stopped holding, keeps a confirmed one, and never re-links a rejected pair | AssertionError: expected [ 400, undefined ] to deeply equal [ 200, null ]
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I2: Tests  1 passed | 7 skipped (8)
### M19: the pass also ends a gift-held non-positive link (apps/web/lib/loyaltyChargeStore.ts)
shasum before: a41fa2a1e381d2cbc2b4386226b6058646423579
  mutated  I4: Tests  1 failed | 7 skipped (8) | FAIL  app/api/v1/loyalty/loyaltyCharges.test.ts > stay charges (P8-42e2c) > T42e2c-I4: a gift-held row is a candidate for nobody, its link is hidden for everyone until the reveal, and no text of it escapes | AssertionError: expected { linked: +0, dissolved: 1 } to deeply equal { linked: +0, dissolved: +0 }
shasum after restore: a41fa2a1e381d2cbc2b4386226b6058646423579 (identical)
  restored I4: Tests  1 passed | 7 skipped (8)
```

```
constraints before: 4b2d5ac3bcde
### M10-transaction: drop loyalty_stay_charges_transaction_key on the throwaway DB
  mutated  I3: AssertionError: expected [ 200, 200 ] to deeply equal [ 200, 400 ]       Tests  1 failed | 7 skipped (8) 
  constraints after restore: 4b2d5ac3bcde
  restored I3:       Tests  1 passed | 7 skipped (8) 
### M10-stay: drop loyalty_stay_charges_stay_key on the throwaway DB
  mutated  I3: AssertionError: expected 'inserted' to be '23505' // Object.is equality       Tests  1 failed | 7 skipped (8) 
  constraints after restore: 4b2d5ac3bcde
  restored I3:       Tests  1 passed | 7 skipped (8) 
```
