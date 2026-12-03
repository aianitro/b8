# P8-42f — Evidence (implementer)

Date 2026-12-02, HEAD `86a1bc3`, uncommitted tree. Database `postgresql://localhost/b8_p42a_throwaway`,
migrated to `1793600000000_loyalty_transfers`. Every command below ran under `/bin/bash` from the repo
root, in the spec's order, with no `ANTHROPIC_*` variable set, and its output is pasted verbatim (no
`rtk`). No figure from any real ledger appears here: every amount below is a fabricated repeated-digit
point amount, and database ids in the samples are replaced by `<idN>` labels.

## Preconditions

```
$ find apps/web packages migrations db -flags +dataless -type f -not -path '*/.next/*' | wc -l
       0
$ env | grep -cE '^(ANTHROPIC_|LOYALTY_IMAP_)'
0
$ git rev-parse --short HEAD
86a1bc3
$ date
Wed Dec  2 18:14:44 PST 2026
```

The frozen contract files are unchanged from G1 (SHA-1 prefixes): `packages/contracts/loyalty.ts`
b1b618d26ad0, `db/schema.sql` 8b7d59c388f2, the migration d7e4360c0447,
`packages/contracts/loyalty.test.ts` bb4b1aac756e. The implementer edited nothing under
`packages/contracts`, `migrations` or `db`. Sixteen `apps/web/.next/* 2.json` iCloud conflict copies are
dataless; the spec's T8 excludes `.next`, and the count above excludes them.

## Acceptance commands, in spec order

### Command 1

```
$ (cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")
exit=0
```

### Command 2

```
$ O="$(mktemp)"; npm run lint > "$O" 2>&1; echo "exit=$?"; tail -4 "$O"
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
```

The five warnings are all in files this task does not touch (`app/login/page.tsx`, `lib/domain/digest.ts`
twice, `public/sw.js`, `scripts/seed-demo.mjs`). An earlier lint run showed a sixth, an unused type in
the new `loyaltyTransfers.test.ts`; it was removed before this run.

### Command 7

```
$ unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && npx vitest run lib/domain/loyaltyTransfer.test.ts 2>&1 | tail -6); grep -cE "it\('T42f-U[12]:" apps/web/lib/domain/loyaltyTransfer.test.ts

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  18:24:44
   Duration  442ms (transform 56%, import 38%, tests 4%, worker 2%)

2
```

### Command 8

```
$ unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && npx vitest run lib/loyaltyTransferReader.test.ts 2>&1 | tail -6); grep -cE "it\('T42f-U[34]:" apps/web/lib/loyaltyTransferReader.test.ts

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  18:24:46
   Duration  519ms (transform 42%, import 39%, tests 18%, worker 1%)

2
```

### Command 9

```
$ unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && npx vitest run lib/loyaltyTransferUi.test.ts 2>&1 | tail -6); grep -cE "it\('T42f-U[56]:" apps/web/lib/loyaltyTransferUi.test.ts

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  18:24:47
   Duration  929ms (transform 41%, import 32%, tests 26%)

2
```

### Command 10

```
$ unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && npx vitest run ../../packages/contracts/loyalty.test.ts 2>&1 | tail -6)

 Test Files  1 passed (1)
      Tests  9 passed (9)
   Start at  18:24:49
   Duration  464ms (transform 49%, import 32%, tests 18%, worker 1%)
```

### Command 11

```
$ # fenced block #11 of SPEC.md, run verbatim from a copy of the block
apps/web/lib/loyalty.test.ts changed=4 removed_h20=1 added_h21=1 added_route_a=1 added_route_b=1
packages/contracts/loyalty.test.ts changed=2 removed_17=1 added_18=1
apps/web/lib/giftSurfaceRegistry.ts changed_noncomment=2 removed=0 added_route_a=1 added_route_b=1 added_class=2 added_numeric=0
apps/web/lib/loyaltyFlightContract.test.ts removed_outside=0 added_names=1 removed_names=0 readded_names=1
apps/web/lib/loyaltyBookingUi.test.ts changed=2 removed_board=1 added_board=1
apps/web/lib/loyaltyFlightUi.test.ts changed=2 removed_board=1 added_board=1
apps/web/app/api/v1/loyalty/loyalty.test.ts changed=2 removed_25=1 added_27=1
apps/web/app/api/v1/loyalty/loyaltyCard.test.ts changed=2 removed_25=1 added_27=1
apps/web/app/api/v1/loyalty/loyaltyEarn.test.ts changed=2 removed_25=1 added_27=1
apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts changed=2 removed_25=1 added_27=1
apps/web/app/api/v1/loyalty/loyaltyRead.test.ts changed=3 removed_25=1 added_27=1 added_fake=1
apps/web/app/api/v1/loyalty/loyaltyFlightRead.test.ts changed=1 removed=0 added_fake=1
OK page mount
apps/web/lib/loyalty.test.ts OK view list unchanged
apps/web/app/api/v1/loyalty/loyalty.test.ts OK view list unchanged
apps/web/app/api/v1/loyalty/loyalty.test.ts OK view list unchanged
OK unchanged pins
OK anchors
```

`removed_names=0 readded_names=1` is the expected `<R>` / `<R+1>` with `<R>` = 0: no line naming an
existing schema was removed from the flight-contract file, and one name was added.

### Command 12

```
$ # fenced block #12 of SPEC.md, run verbatim from a copy of the block
OK scope
OK one migration
OK no figures
OK no clock calls
OK no ledger
OK no other writes
OK no model outside the reader
OK no data in logs
OK section source
OK client source
```

### Command 13

```
$ # fenced block #13 of SPEC.md, run verbatim from a copy of the block
OK reader append only
OK contracts additive
OK carried files byte-identical
exit=0
existing-migrations-exit=0
```

### Command 16

```
$ # fenced block #16 of SPEC.md, run verbatim from a copy of the block
OK scheduler order
OK scheduler additive
```

### Command 17

```
$ node --check apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"; grep -c "current = 'H21';" apps/web/scripts/gifts-surface-check.mjs; grep -c "current = 'H20';" apps/web/scripts/gifts-surface-check.mjs; grep -c "console.log('OK H1-H21');" apps/web/scripts/gifts-surface-check.mjs; grep -c "console.log('OK H1-H20');" apps/web/scripts/gifts-surface-check.mjs
exit=0
1
1
1
0
```

### Command 3 (run alone)

The first run of command 3 printed only npm's failure lines, because `tail -8` cut off everything
before them:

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

Nothing else was running. The suite was re-run at once without `tail`, and passed in full
(`Test Files  133 passed (133)`, `Tests  1501 passed (1501)`); command 3 was then re-run verbatim,
alone:

```
$ unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; npm test 2>&1 | tail -8
 Test Files  133 passed (133)
      Tests  1501 passed (1501)
   Start at  19:19:57
   Duration  10.26s (tests 63%, import 25%, transform 11%, worker 1%)

    Isolate  133 workers spawned · ~172ms startup each (spawn + environment, per file)
             at least ~3.10s faster with isolate: false — reuses workers across files instead of one per file
```

The cause of the first failure is not known: its output was not kept beyond those eight lines, and it
did not reproduce in two further runs. It is reported rather than hidden.

### Command 4

```
# fenced block #4 of SPEC.md, run verbatim from a copy of the block (JSON report path abbreviated by the tool's own line)
JSON report written to /var/folders/qh/lg29sc8x2xzd3z935xj3kb6h0000gn/T/tmp.n5jFtgGsnN
0 463 0
dom=02
```

### Command 5

```
$ U=postgresql://localhost/b8_p42a_throwaway; unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyTransfers.test.ts 2>&1 | tail -6); grep -cE "it\('T42f-I[1-6]:" apps/web/app/api/v1/loyalty/loyaltyTransfers.test.ts

 Test Files  1 passed (1)
      Tests  6 passed (6)
   Start at  19:21:15
   Duration  1.86s (tests 52%, import 27%, transform 21%)

6
```

### Command 6

```
$ U=postgresql://localhost/b8_p42a_throwaway; unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL ANTHROPIC_PROFILE; (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyTransferRoutes.test.ts 2>&1 | tail -6); grep -cE "it\('T42f-I([7-9]|10):" apps/web/app/api/v1/loyalty/loyaltyTransferRoutes.test.ts

 Test Files  1 passed (1)
      Tests  4 passed (4)
   Start at  19:21:17
   Duration  1.05s (tests 52%, import 24%, transform 23%)

4
```

### Commands 15, 14, 15

An earlier attempt at this sequence ran a broken copy of command 15 (the implementer's extraction of
the command from the spec's table had cut it short, so psql reported a syntax error) before command 14.
Command 15 was rewritten exactly as the spec gives it, and the whole sequence was run again in order:

```
$ psql postgresql://localhost/b8_p42a_throwaway -Atc "select (select count(*) from loyalty_programs where name like 'ZQ42F%')||','||(select count(*) from household_members where display_name like 'ZQ42F%')||','||(select count(*) from loyalty_stays)||','||(select count(*) from loyalty_segments)||','||(select count(*) from loyalty_inbox_messages)||','||(select count(*) from loyalty_transfers)||','||(select count(*) from loyalty_inbox_transfer_reads)"
0,0,0,0,0,0,0
$ # fenced block #14 of SPEC.md
t
t
down=0
f
f
up=0
t
t
t
$ psql postgresql://localhost/b8_p42a_throwaway -Atc "select (select count(*) from loyalty_programs where name like 'ZQ42F%')||','||(select count(*) from household_members where display_name like 'ZQ42F%')||','||(select count(*) from loyalty_stays)||','||(select count(*) from loyalty_segments)||','||(select count(*) from loyalty_inbox_messages)||','||(select count(*) from loyalty_transfers)||','||(select count(*) from loyalty_inbox_transfer_reads)"
0,0,0,0,0,0,0
```

## Mutations

The harness (outside the repository) applies each break by exact string replacement, runs the named
checks, writes the saved bytes back, and then compares the file's SHA-256 with the value taken before
the break and `git diff --stat` with the value taken at the start. After every restore, both matched.
Unit and integration files were run in full, and the failing test names were read from vitest's `×` lines.
Commands 3 to 6, run afterwards, show the restored tree passing.

| # | Break | Result of the named checks | Caught | File after restore | `git diff --stat` |
|---|---|---|---|---|---|
| M1a | accept an amount of zero | lib/domain/loyaltyTransfer.test.ts: Tests  1 failed \| 1 passed (2); failed: T42f-U1 | yes | identical | unchanged |
| M1b | repair a separated amount | lib/domain/loyaltyTransfer.test.ts: Tests  1 failed \| 1 passed (2); failed: T42f-U1 | yes | identical | unchanged |
| M2 | widen the ratio bound by one | lib/domain/loyaltyTransfer.test.ts: Tests  1 failed \| 1 passed (2); failed: T42f-U2; app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  1 failed \| 5 passed (6); failed: T42f-I3 | yes | identical | unchanged |
| M3a | drop the same-program rule | lib/domain/loyaltyTransfer.test.ts: Tests  2 passed (2); failed: -; app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  6 passed (6); failed: - | **no** (see note) | identical | unchanged |
| M3b | drop the same-member rule | lib/domain/loyaltyTransfer.test.ts: Tests  1 failed \| 1 passed (2); failed: T42f-U2; app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  2 failed \| 4 passed (6); failed: T42f-I3, T42f-I4 | yes | identical | unchanged |
| M3c | drop the reference-conflict rule | lib/domain/loyaltyTransfer.test.ts: Tests  1 failed \| 1 passed (2); failed: T42f-U2; app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  1 failed \| 5 passed (6); failed: T42f-I3 | yes | identical | unchanged |
| M4 | let an unplaced side pair | app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  2 failed \| 4 passed (6); failed: T42f-I3, T42f-I5 | yes | identical | unchanged |
| M5 | drop the mutual-unique rule | app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  3 failed \| 3 passed (6); failed: T42f-I1, T42f-I3, T42f-I4 | yes | identical | unchanged |
| M6a | widen the window early end by a day | lib/domain/loyaltyTransfer.test.ts: Tests  1 failed \| 1 passed (2); failed: T42f-U2; app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  1 failed \| 5 passed (6); failed: T42f-I3 | yes | identical | unchanged |
| M6b | widen the window late end by a day | lib/domain/loyaltyTransfer.test.ts: Tests  1 failed \| 1 passed (2); failed: T42f-U2; app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  1 failed \| 5 passed (6); failed: T42f-I3 | yes | identical | unchanged |
| M6c | drop the window | lib/domain/loyaltyTransfer.test.ts: Tests  1 failed \| 1 passed (2); failed: T42f-U2; app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  1 failed \| 5 passed (6); failed: T42f-I3 | yes | identical | unchanged |
| M7a | store the counterpart text (as the reference) | app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  2 failed \| 4 passed (6); failed: T42f-I2, T42f-I3 | yes | identical | unchanged |
| M7b | resolve a name fuzzily (one letter off) | app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  1 failed \| 5 passed (6); failed: T42f-I2 | yes | identical | unchanged |
| M8a | skip the same-dedupe-key rule | app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  1 failed \| 5 passed (6); failed: T42f-I3 | yes | identical | unchanged |
| M8b | skip the same-reference rule | app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  1 failed \| 5 passed (6); failed: T42f-I3 | yes | identical | unchanged |
| M8c | skip the no-reference member, date and amount rule | app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  1 failed \| 5 passed (6); failed: T42f-I3 | yes | identical | unchanged |
| M8d | forget a dismissed transfer's evidence | app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  1 failed \| 5 passed (6); failed: T42f-I3 | yes | identical | unchanged |
| M9a | overdue greater-or-equal | app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  1 failed \| 5 passed (6); failed: T42f-I4 | yes | identical | unchanged |
| M9b | flag a complete transfer | app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  1 failed \| 5 passed (6); failed: T42f-I4 | yes | identical | unchanged |
| M10 | let the purge delete a transfer | app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  2 failed \| 4 passed (6); failed: T42f-I1, T42f-I6 | yes | identical | unchanged |
| M11 | write an observation on a typed create | app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  1 failed \| 5 passed (6); failed: T42f-I5 | yes | identical | unchanged |
| M12a | supersede a mail side | lib/domain/loyaltyTransfer.test.ts: Tests  1 failed \| 1 passed (2); failed: T42f-U2; app/api/v1/loyalty/loyaltyTransferRoutes.test.ts: Tests  2 failed \| 2 passed (4); failed: T42f-I10, T42f-I9 | yes | identical | unchanged |
| M12b | supersede on the fourth day | lib/domain/loyaltyTransfer.test.ts: Tests  1 failed \| 1 passed (2); failed: T42f-U2; app/api/v1/loyalty/loyaltyTransferRoutes.test.ts: Tests  1 failed \| 3 passed (4); failed: T42f-I8 | yes | identical | unchanged |
| M12c | supersede across memberships | lib/domain/loyaltyTransfer.test.ts: Tests  1 failed \| 1 passed (2); failed: T42f-U2; app/api/v1/loyalty/loyaltyTransferRoutes.test.ts: Tests  2 failed \| 2 passed (4); failed: T42f-I7, T42f-I8 | yes | identical | unchanged |
| M12d | supersede one of two qualifying typed sides | app/api/v1/loyalty/loyaltyTransferRoutes.test.ts: Tests  1 failed \| 3 passed (4); failed: T42f-I8 | yes | identical | unchanged |
| M13a | typed create passes over a matching mail side | app/api/v1/loyalty/loyaltyTransferRoutes.test.ts: Tests  2 failed \| 2 passed (4); failed: T42f-I7, T42f-I8 | yes | identical | unchanged |
| M13b | typed create duplicates a typed side | app/api/v1/loyalty/loyaltyTransferRoutes.test.ts: Tests  2 failed \| 2 passed (4); failed: T42f-I10, T42f-I7 | yes | identical | unchanged |
| M14a | pair accepts a partner not offered | app/api/v1/loyalty/loyaltyTransferRoutes.test.ts: Tests  1 failed \| 3 passed (4); failed: T42f-I9 | yes | identical | unchanged |
| M14b | pair accepts an incompatible partner | app/api/v1/loyalty/loyaltyTransferRoutes.test.ts: Tests  1 failed \| 3 passed (4); failed: T42f-I9 | yes | identical | unchanged |
| M15a | place accepts a placed side | app/api/v1/loyalty/loyaltyTransferRoutes.test.ts: Tests  1 failed \| 3 passed (4); failed: T42f-I9 | yes | identical | unchanged |
| M15b | place accepts a foreign-program membership | app/api/v1/loyalty/loyaltyTransferRoutes.test.ts: Tests  1 failed \| 3 passed (4); failed: T42f-I9 | yes | identical | unchanged |
| M16a | remove deletes a transfer with a mail side | app/api/v1/loyalty/loyaltyTransferRoutes.test.ts: Tests  1 failed \| 3 passed (4); failed: T42f-I9 | yes | identical | unchanged |
| M16b | dismiss accepts a complete transfer | app/api/v1/loyalty/loyaltyTransferRoutes.test.ts: Tests  1 failed \| 3 passed (4); failed: T42f-I9 | yes | identical | unchanged |
| M17 | a refusal echoes the transfer id | app/api/v1/loyalty/loyaltyTransferRoutes.test.ts: Tests  1 failed \| 3 passed (4); failed: T42f-I9 | yes | identical | unchanged |
| M18 | drop the shared write lock | app/api/v1/loyalty/loyaltyTransferRoutes.test.ts: Tests  1 failed \| 3 passed (4); failed: T42f-I10 | yes | identical | unchanged |
| M19a | register a transfer route numeric-only | command 11: apps/web/lib/giftSurfaceRegistry.ts changed_noncomment=2 removed=0 added_route_a=1 added_route_b=1 added_class=1 added_numeric=1 | yes | identical | unchanged |
| M19b | read the ledger in the loader | command 12: FAIL ledger named: 1 | yes | identical | unchanged |
| M20 | widen FLIGHT_SCHEMA with a transfer kind | lib/loyaltyFlightReader.test.ts: Tests  1 failed \| 2 passed (3); failed: T42e1b-U9; command 13: FAIL reader: removed=1 hunks=3 last=722/0 first=8 head_lines=722 | yes | identical | unchanged |
| M21a | move the scheduler call after the charge pass | app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  1 failed \| 5 passed (6); failed: T42f-I6; command 16: FAIL scheduler order: flights=96 transfers=105 charges=104 digest=147 | yes | identical | unchanged |
| M21b | let the daily step reject | app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  1 failed \| 5 passed (6); failed: T42f-I6 | yes | identical | unchanged |
| M23a | drop the createTransferReader fake from loyaltyRead.test.ts | command 11: apps/web/app/api/v1/loyalty/loyaltyRead.test.ts changed=2 removed_25=1 added_27=1 added_fake=0 | yes | identical | unchanged |
| M23b | drop the createTransferReader fake from loyaltyFlightRead.test.ts | command 11: apps/web/app/api/v1/loyalty/loyaltyFlightRead.test.ts changed=0 removed=0 added_fake=0 | yes | identical | unchanged |
| M-A2 | compare with Number and int4 (32-bit) products | lib/domain/loyaltyTransfer.test.ts: Tests  1 failed \| 1 passed (2); failed: T42f-U2 | yes | identical | unchanged |
| M3a (rerun) | drop the same-program rule | lib/domain/loyaltyTransfer.test.ts: Tests  1 failed \| 1 passed (2); failed: T42f-U2; app/api/v1/loyalty/loyaltyTransfers.test.ts: Tests  6 passed (6); failed: - | **no** (see note) | identical | unchanged |
| M17 (rerun) | a refusal echoes the transfer id | app/api/v1/loyalty/loyaltyTransferRoutes.test.ts: Tests  2 failed \| 2 passed (4); failed: T42f-I10, T42f-I9 | yes | identical | unchanged |
| M22 | the read table's program reference without `ON DELETE CASCADE` | carried `loyaltyFlightRead.test.ts` and `loyaltyRead.test.ts`: `Test Files  2 failed (2)`, `Tests  3 failed \| 20 passed (23)`, five `violates foreign key constraint "loyalty_inbox_transfer_reads_program_id_fkey"` errors | yes | constraint definition identical (see below) | unchanged |

Notes on the table:

- **M3a (same-program rule), U2 only.** The first run left U2 green. U2 then gained one case
  (`one program, each side naming it`) in which every other rule holds, and the rerun fails U2. **I3
  cannot fail for this break.** On the database path a same-program pair always fails another rule.
  Its counterpart would have to name its own program, and two things prevent that:
  `resolveCounterpart` stores none in that case, and the CHECK `loyalty_transfers_*_counterpart_other`
  refuses it. The rule is defence in depth there. This departs from the spec's "U2 and I3 fail".
- **M17** first failed I9 only. I10 then gained an assertion that the losing racer's 400 body holds no
  digit, and on the rerun both I9 and I10 fail, as the spec expects.
- **M12a** changes two places, the domain rule and the store's SQL filter, and the same holds for
  **M12c**. The store filters by source and membership in SQL before the domain rule runs, so a break in
  only one of the two places could not be observed through I8.
- **M14b** removes the offered-partner check as well, because an incompatible partner is never
  offered. M14a needed a new I9 case: a compatible sixth credit that falls outside the five offered.
- **M-A2.** In the TypeScript ratio, `BigInt` was replaced with `Number` and the products with
  `Math.imul`, which gives int4 overflow. U2's runtime-built nine-digit cases fail. A `Number` product
  without truncation would be exact below 2^53, so a plain `Number(...) *` mutation is caught by U2's
  source scan, which forbids `Number(`, rather than by arithmetic. No ratio is computed in SQL, so there
  is no SQL int4 path to mutate.
- **M22** was applied to the throwaway database only, never to `migrations/**`, which this role must
  not write. The steps were: `ALTER TABLE … DROP CONSTRAINT …, ADD CONSTRAINT … FOREIGN KEY (program_id)
  REFERENCES loyalty_programs(id)`, run the two carried files, then restore with `ON DELETE CASCADE`.
  Afterwards `pg_get_constraintdef` printed `FOREIGN KEY (program_id) REFERENCES loyalty_programs(id) ON
  DELETE CASCADE`, identical to before. The carried files left behind rows that their failed cleanup
  could not delete. Re-running those two files with the cascade restored removed them (23 passed), and
  command 15 then read all zeros.

## Samples (fabricated data)

These were produced by a temporary integration test placed in `app/api/v1/loyalty/`, deleted
immediately after the run, and absent from the tree. The test seeded one member, a card-currency
program, an airline and a hotel program, and four stored messages, all answered by a fake reader.
The four cases were: a departure and its credit, which became one complete pair; a departure past
the usual delay, which is overdue; and a hotel credit with an unknown suffix, which is unplaced. A
typed departure was then added, and finally an equivalent typed create was attempted and refused.
The store results are shown as `saveTypedTransfer` / `changeTransfer` return them; the routes wrap
them through `answer()`. The typed create's entry is the first entry of the payload.

```
READ RUN {"outcome":"ok","read":4,"recorded":3,"unplaced":1,"superseded":0,"duplicate":0,"none":0,"noTransfer":0,"discarded":0,"failed":0,"remaining":0,"errorCode":null}
{"time":"<t>","level":"info","scope":"loyalty-transfers","message":"loyalty transfer typed"}
TYPED CREATE ANSWER {"success":true}
{"time":"<t>","level":"warn","scope":"loyalty-transfers","message":"loyalty transfer refused"}
TYPED DUPLICATE ANSWER {"ok":false,"code":"INVALID_INPUT","message":"That transfer cannot be recorded."}
PAYLOAD {
 "transfers": [
  {
   "id": <id1>,
   "state": "open",
   "overdue": false,
   "from": {
    "programId": <id2>,
    "membershipId": <id3>,
    "amount": "11",
    "date": "2026-12-01",
    "source": "typed"
   },
   "to": null,
   "partners": [],
   "canRemove": true
  },
  {
   "id": <id4>,
   "state": "open",
   "overdue": false,
   "from": null,
   "to": {
    "programId": <id5>,
    "membershipId": null,
    "amount": "33",
    "date": "2026-11-30",
    "source": "email"
   },
   "partners": [],
   "canRemove": false
  },
  {
   "id": <id6>,
   "state": "open",
   "overdue": true,
   "from": {
    "programId": <id2>,
    "membershipId": <id3>,
    "amount": "22",
    "date": "2026-11-07",
    "source": "email"
   },
   "to": null,
   "partners": [],
   "canRemove": false
  },
  {
   "id": <id7>,
   "state": "complete",
   "overdue": false,
   "from": {
    "programId": <id2>,
    "membershipId": <id3>,
    "amount": "44",
    "date": "2026-11-27",
    "source": "email"
   },
   "to": {
    "programId": <id8>,
    "membershipId": <id9>,
    "amount": "44",
    "date": "2026-11-28",
    "source": "email"
   },
   "partners": [],
   "canRemove": false
  }
 ],
 "hasMore": false
}
{"time":"<t>","level":"warn","scope":"loyalty-transfers","message":"loyalty transfer refused"}
PLACE ON ANOTHER PROGRAM ANSWER {"ok":false,"code":"INVALID_INPUT","message":"That change cannot be made to this transfer."}
SECTION <section class="mb-8">
<h2 class="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">Point transfers</h2>
<div class="border rounded-xl p-4">
<ul class="divide-y divide-gray-100">
<li class="py-2 text-sm">
<div class="flex flex-wrap items-center gap-2">
<span class="text-gray-900">Departure seen, credit not seen yet</span>
</div>
<div class="mt-1 flex flex-wrap items-center gap-2">
<span class="text-xs text-gray-400">Out</span>
<span class="text-gray-900">ZQ42F Sample Bank Points</span>
<span class="font-mono text-gray-900">11</span>
<span class="text-gray-600">2026-12-01</span>
<span class="text-xs text-gray-400">Typed by you</span>
<span class="text-xs text-gray-400">ZQ42F Sample Bank Points · ZQ42F Sample Mover</span>
</div>
<div class="mt-1 flex flex-wrap gap-2">
<button type="button" class="min-h-8 px-3 py-1.5 rounded text-sm disabled:opacity-50 bg-gray-100 text-gray-600 hover:bg-gray-200">Dismiss</button>
<button type="button" class="min-h-8 px-3 py-1.5 rounded text-sm disabled:opacity-50 bg-gray-100 text-gray-600 hover:bg-gray-200">Remove</button>
</div>
</li>
<li class="py-2 text-sm">
<div class="flex flex-wrap items-center gap-2">
<span class="text-gray-900">Credit seen, departure not seen</span>
</div>
<div class="mt-1 flex flex-wrap items-center gap-2">
<span class="text-xs text-gray-400">In</span>
<span class="text-gray-900">ZQ42F Sample Hotels</span>
<span class="font-mono text-gray-900">33</span>
<span class="text-gray-600">2026-11-30</span>
<span class="text-xs text-gray-400">From mail</span>
<span class="text-xs px-2 py-0.5 rounded-full font-medium bg-amber-50 text-amber-700">Not placed on a membership</span>
<select class="border rounded px-2 py-1 text-sm" aria-label="Membership">
<option value="" selected="">Choose one</option>
<option value="<id10>">ZQ42F Sample Hotels · ZQ42F Sample Mover</option>
</select>
<button type="button" disabled="" class="min-h-8 px-3 py-1.5 rounded text-sm disabled:opacity-50 bg-gray-100 text-gray-600 hover:bg-gray-200">Place on this membership</button>
</div>
<div class="mt-1 flex flex-wrap gap-2">
<button type="button" class="min-h-8 px-3 py-1.5 rounded text-sm disabled:opacity-50 bg-gray-100 text-gray-600 hover:bg-gray-200">Dismiss</button>
</div>
</li>
<li class="py-2 text-sm">
<div class="flex flex-wrap items-center gap-2">
<span class="text-gray-900">Departure seen, credit not seen yet</span>
<span class="text-xs px-2 py-0.5 rounded-full font-medium bg-amber-50 text-amber-700">Past its usual delay</span>
</div>
<div class="mt-1 flex flex-wrap items-center gap-2">
<span class="text-xs text-gray-400">Out</span>
<span class="text-gray-900">ZQ42F Sample Bank Points</span>
<span class="font-mono text-gray-900">22</span>
<span class="text-gray-600">2026-11-07</span>
<span class="text-xs text-gray-400">From mail</span>
<span class="text-xs text-gray-400">ZQ42F Sample Bank Points · ZQ42F Sample Mover</span>
</div>
<div class="mt-1 flex flex-wrap gap-2">
<button type="button" class="min-h-8 px-3 py-1.5 rounded text-sm disabled:opacity-50 bg-gray-100 text-gray-600 hover:bg-gray-200">Dismiss</button>
</div>
</li>
<li class="py-2 text-sm">
<div class="flex flex-wrap items-center gap-2">
<span class="text-gray-900">Arrived</span>
</div>
<div class="mt-1 flex flex-wrap items-center gap-2">
<span class="text-xs text-gray-400">Out</span>
<span class="text-gray-900">ZQ42F Sample Bank Points</span>
<span class="font-mono text-gray-900">44</span>
<span class="text-gray-600">2026-11-27</span>
<span class="text-xs text-gray-400">From mail</span>
<span class="text-xs text-gray-400">ZQ42F Sample Bank Points · ZQ42F Sample Mover</span>
</div>
<div class="mt-1 flex flex-wrap items-center gap-2">
<span class="text-xs text-gray-400">In</span>
<span class="text-gray-900">ZQ42F Sample Air</span>
<span class="font-mono text-gray-900">44</span>
<span class="text-gray-600">2026-11-28</span>
<span class="text-xs text-gray-400">From mail</span>
<span class="text-xs text-gray-400">ZQ42F Sample Air · ZQ42F Sample Mover</span>
</div>
</li>
</ul>
<div class="mt-4 border-t border-gray-100 pt-3">
<p class="mb-2 text-sm font-medium text-gray-900">Add a transfer</p>
<div class="grid gap-2 sm:grid-cols-2">
<select class="border rounded px-2 py-1 text-sm" aria-label="From membership">
<option value="" selected="">From</option>
<option value="<id9>">ZQ42F Sample Air · ZQ42F Sample Mover</option>
<option value="<id3>">ZQ42F Sample Bank Points · ZQ42F Sample Mover</option>
<option value="<id10>">ZQ42F Sample Hotels · ZQ42F Sample Mover</option>
</select>
<select class="border rounded px-2 py-1 text-sm" aria-label="To membership">
<option value="" selected="">To</option>
</select>
<input inputMode="numeric" placeholder="Points sent" class="border rounded px-2 py-1 text-sm" value=""/>
<input type="date" class="border rounded px-2 py-1 text-sm" aria-label="Sent on" value=""/>
<input inputMode="numeric" placeholder="Points received (optional)" class="border rounded px-2 py-1 text-sm" value=""/>
<input type="date" class="border rounded px-2 py-1 text-sm" aria-label="Received on (optional)" value=""/>
</div>
<button type="button" disabled="" class="mt-2 min-h-8 px-3 py-1.5 rounded text-sm disabled:opacity-50 bg-blue-600 text-white hover:bg-blue-700">Save</button>
</div>
</div>
</section>
```

## First-run backlog (T42f-I1)

A stored backlog of `LOYALTY_READ_MAX_PER_RUN + 2` candidate messages was seeded, spread over the
card-currency, airline and hotel programs. Three more messages were also seeded: one for a program of
kind `car`, one of kind `other`, and one with no bytes. The runs went like this:

- **First run:** read 25 messages, oldest first, with `none` 25 and `remaining` 2.
- **Second run:** read 2, with `remaining` 0.
- **Third run:** read 0.

The fake was never asked about the three extra messages, and no transfer-read row exists for the
`car` and `other` programs. A message that the flight read had already read was still read here.

## Statements

- **No ledger:** no added line names a ledger table, as command 12 shows with `OK no ledger`. The
  only ledger names in the new test files are I5's canary rows in `accounts` and `transactions`. They
  are seeded to show that those tables do not change.
- **H21:** syntax-checked only (`node --check`, command 17). The gift-surface HTTP script needs a
  running server and its environment, which were not available here.
- **Palette:** the new section uses `gray-*`, matching the neighbouring `/travel` sections in
  `TravelBoard.tsx`, with amber for the two flags as those sections use them. The `uiux-promax` skill
  asks for `Intl.NumberFormat` on figures. SPEC D10 forbids any formatter, so a point amount is printed
  as its stored digit text, and command 12's `Intl[.]` scan enforces this. The spec was followed.
- **Pinned phrase:** the empty membership option reads `Choose one`, not `Choose a membership`. The
  longer phrase is pinned once-only by the carried `loyaltyReadUi` test.
