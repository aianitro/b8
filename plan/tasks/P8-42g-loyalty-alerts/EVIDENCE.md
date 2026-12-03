# EVIDENCE — P8-42g-loyalty-alerts

**Implementer bundle.** HEAD `ea4e9d8`, working tree uncommitted (nothing committed). Run on 2026-12-02 local
(`dom=02`), against `postgresql://localhost/b8_p42a_throwaway` at the `_loyalty_alerts` migration (the newest). Before every suite:
`find apps/web packages migrations db -flags +dataless -type f | wc -l` gave `0`, and
`env | grep -cE '^(ANTHROPIC_|LOYALTY_IMAP_|VAPID_)'` gave `0`. All data below is fabricated (`ZQ42G`); no amount
appears anywhere in this file. Every command was run with `/bin/bash` 3.2, from the repo root, in the spec's order:
1, 2, 7 to 12, 15 to 18, then 3 alone, then 4, 5, 6, 14, 13, 14.

## Result against Expected

| # | Expected | Result |
|---|---|---|
| 1 | `exit=0` | `exit=0` — PASS |
| 2 | `exit=0`, 0 errors, at most 5 warnings | `exit=0`, 0 errors, 5 warnings (the five carried ones) — PASS |
| 3 | `Test Files  135 passed (135)`, `Tests  1505 passed (1505)` | exactly that, run alone with nothing else running — PASS |
| 4 | `0 470 0` (`dom=02`) | `0 470 0`, `dom=02` — PASS |
| 5 | `Tests  5 passed (5)` then `5` | exactly that — PASS |
| 6 | `Tests  2 passed (2)` then `2` | exactly that — PASS |
| 7 | `Tests  2 passed (2)` then `2` | exactly that — PASS |
| 8 | `Tests  2 passed (2)` then `2` | exactly that — PASS |
| 9 | `Tests  9 passed (9)` | exactly that — PASS |
| 10 | the listed lines exactly (`<R>` = 4, `<R+1>` = 5) | identical — PASS |
| 11 | twelve `OK` lines | twelve `OK` lines — PASS |
| 12 | five lines | `OK contracts additive`, `OK carried files byte-identical`, `exit=0`, `OK store export only`, `existing-migrations-exit=0` — PASS |
| 13 | `t t down=0 f f up=0 t t OK other tables untouched` | identical — PASS |
| 14 | `0,0,0,0,0,0` | `0,0,0,0,0,0` before and after 13 — PASS |
| 15 | `OK scheduler order`, `OK scheduler additive` | identical — PASS |
| 16 | `exit=0`, `1`, `1`, `1`, `0` | identical — PASS |
| 17 | `OK push unchanged` | identical — PASS |
| 18 | `OK one derivation`, `OK needs attention panel untouched` | identical — PASS |

## Verbatim output

### Commands 1, 2, 7 to 12, 15 to 18
```
$ command 1
exit=0
$ command 2
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.

$ command 7

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  23:54:08
   Duration  231ms (transform 53%, import 43%, tests 3%, worker 2%)

2
$ command 8

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  23:54:09
   Duration  616ms (transform 46%, import 37%, tests 16%, worker 1%)

2
$ command 9

 Test Files  1 passed (1)
      Tests  9 passed (9)
   Start at  23:54:10
   Duration  278ms (transform 50%, import 32%, tests 17%, worker 1%)

$ command 10 (fenced block #10)
apps/web/lib/loyalty.test.ts changed=3 removed_h21=1 added_h22=1 added_route=1
packages/contracts/loyalty.test.ts changed=2 removed_18=1 added_19=1
apps/web/lib/giftSurfaceRegistry.ts changed_noncomment=1 removed=0 added_route=1 added_class=1 added_numeric=0
apps/web/lib/loyaltyFlightContract.test.ts removed_outside=0 added_names=1 removed_names=4 readded_names=5
apps/web/lib/loyaltyBookingUi.test.ts changed=2 removed_board=1 added_board=1
apps/web/lib/loyaltyFlightUi.test.ts changed=2 removed_board=1 added_board=1
apps/web/app/api/v1/loyalty/loyalty.test.ts changed=2 removed_27=1 added_28=1
apps/web/app/api/v1/loyalty/loyaltyCard.test.ts changed=2 removed_27=1 added_28=1
apps/web/app/api/v1/loyalty/loyaltyEarn.test.ts changed=2 removed_27=1 added_28=1
apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts changed=2 removed_27=1 added_28=1
apps/web/app/api/v1/loyalty/loyaltyRead.test.ts changed=2 removed_27=1 added_28=1
OK page mount
apps/web/app/travel/page.tsx OK removed only transfers lines
apps/web/components/TravelBoard.tsx OK props line only
apps/web/app/dashboard/page.tsx OK bell line only
apps/web/lib/loyalty.test.ts OK view list unchanged
apps/web/app/api/v1/loyalty/loyalty.test.ts OK view list unchanged
apps/web/app/api/v1/loyalty/loyalty.test.ts OK view list unchanged
OK unchanged pins
OK anchors
$ command 11 (fenced block #11)
OK scope
OK one migration
OK no figures
OK no clock calls
OK no ledger
OK no other writes
OK no model or fetch outside place
OK no data in logs
OK no digest in new code
OK section source
OK card source
OK client source
$ command 12 (fenced block #12)
OK contracts additive
OK carried files byte-identical
exit=0
OK store export only
existing-migrations-exit=0
$ command 15 (fenced block #15)
OK scheduler order
OK scheduler additive
$ command 16
exit=0
1
1
1
0
$ command 17 (fenced block #17)
OK push unchanged
$ command 18 (fenced block #18)
OK one derivation
OK needs attention panel untouched
```

### Command 3 (run alone; `npm test 2>&1 | tail -8`)
```
 Test Files  135 passed (135)
      Tests  1505 passed (1505)
   Start at  23:54:16
   Duration  10.17s (tests 60%, import 27%, transform 12%, worker 1%)

    Isolate  135 workers spawned · ~175ms startup each (spawn + environment, per file)
             at least ~3.21s faster with isolate: false — reuses workers across files instead of one per file

```

### Commands 4, 5, 6, 14, 13, 14
Command 4's own output lines are shown after removing the integration suite's unrelated log lines (other
fixtures' JSON log lines and Node's experimental-feature warnings); the final three lines are the node summary,
the `dom=` line and nothing else is altered.
```
$ command 4 (fenced block #4)
[reid-dump pg04] [{"id":2262,"hidden":false,"note":"Fabricated P640f note 1","mapped_category":"Fabricated P640f Pick 1","rule_applied":false,"watched_at":"2026-03-01 02:00:00-08","transfer_group_id":2719,"property_id":1109,"plaid_transaction_id":"p640f-new-1"},{"id":2263,"hidden":true,"note":"Fabricated P640f note 2","mapped_category":"Fabricated P640f Pick 2","rule_applied":false,"watched_at":"2026-03-02 02:00:00-08","transfer_group_id":2720,"property_id":1110,"plaid_transaction_id":"p640f-new-3"},{"id":2264,"hidden":false,"note":"Fabricated P640f note 3","mapped_category":"Fabricated P640f Pick 3","rule_applied":false,"watched_at":"2026-03-03 02:00:00-08","transfer_group_id":2721,"property_id":1111,"plaid_transaction_id":"p640f-old-3"}]
JSON report written to /var/folders/qh/lg29sc8x2xzd3z935xj3kb6h0000gn/T/tmp.IUcRzUsAfA
0 470 0
dom=02
$ command 5

 Test Files  1 passed (1)
      Tests  5 passed (5)
   Start at  23:55:38
   Duration  1.40s (tests 41%, import 31%, transform 28%)

5
$ command 6

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  23:55:40
   Duration  913ms (transform 35%, import 34%, tests 30%, setup 1%)

2
$ command 14
0,0,0,0,0,0
$ command 13 (fenced block #13)
t
t
down=0
f
f
up=0
t
t
OK other tables untouched
$ command 14 (again)
0,0,0,0,0,0
```

## Command 10 as the before/after of every edited pinned line

Command 10's output above is the proof. The removed (`-`) and added (`+`) non-comment lines of every carried file
edited by this task (pins and the additive edits of the page, board, dashboard, store and scheduler), truncated to
160 characters:
```
-    expect(files).toHaveLength(27);
+    expect(files).toHaveLength(28);
-    expect(routes).toHaveLength(27);
+    expect(routes).toHaveLength(28);
-    expect(routes).toHaveLength(27);
+    expect(routes).toHaveLength(28);
-    expect(files).toHaveLength(27);
+    expect(files).toHaveLength(28);
-    expect(files).toHaveLength(27);
+    expect(files).toHaveLength(28);
+import LoyaltyFindingsCard from '@/components/LoyaltyFindingsCard';
+import { loadLoyaltyExpiry } from '@/lib/loyaltyAlertStore';
+import { loadOverview as loadLoyaltyOverview } from '@/lib/loyaltyStore';
+  const loyaltyExpiryPromise = loadLoyaltyExpiry();
+  const loyaltyExpiry = await loyaltyExpiryPromise;
+  const loyaltyNames = loyaltyExpiry.findings.length > 0 ? await loadLoyaltyOverview() : null;
-          + (valuationFindings.length > 0 ? 1 : 0) + (receiptAlerts.length > 0 ? 1 : 0)}>
+          + (valuationFindings.length > 0 ? 1 : 0) + (receiptAlerts.length > 0 ? 1 : 0) + (loyaltyExpiry.findings.length > 0 ? 1 : 0)}>
+              /travel where they are listed. Silent when nothing is due. */}
+          <LoyaltyFindingsCard findings={loyaltyExpiry.findings} overview={loyaltyNames} />
+import { loadLoyaltyExpiry } from '@/lib/loyaltyAlertStore';
-  const [overview, bookings, flights, redemptions, elite, charges, transfers] = await Promise.all([
+  const [overview, bookings, flights, redemptions, elite, charges, transfers, expiry] = await Promise.all([
+    loadLoyaltyExpiry(),
-  return <TravelBoard overview={overview} bookings={bookings} flights={flights} redemptions={redemptions} elite={elite} charges={charges} transfers={transfers}
+  return <TravelBoard overview={overview} bookings={bookings} flights={flights} redemptions={redemptions} elite={elite} charges={charges} transfers={transfers}
+import type { LoyaltyExpiry } from '@b8/contracts/loyalty';
+import LoyaltyExpirySection from './LoyaltyExpirySection';
-export default function TravelBoard({ overview, bookings, flights, redemptions, elite, charges, transfers }: {
+export default function TravelBoard({ overview, bookings, flights, redemptions, elite, charges, transfers, expiry }: {
+  expiry?: LoyaltyExpiry;
+      {expiry && <LoyaltyExpirySection expiry={expiry} overview={overview} />}
+  { file: 'app/api/v1/loyalty/programs/[id]/inactivity/route.ts', classes: ['no-transaction-data'] },
+  'app/api/v1/loyalty/programs/[id]/inactivity/route.ts',
-    expect(surface).toContain(`console.log('OK H1-H21');`);
+    expect(surface).toContain(`console.log('OK H1-H22');`);
-    expect(page).toMatch(/<TravelBoard overview=\{overview\} bookings=\{bookings\} flights=\{flights\} redemptions=\{redemptions\} elite=\{elite\} charges=\{ch
+    expect(page).toMatch(/<TravelBoard overview=\{overview\} bookings=\{bookings\} flights=\{flights\} redemptions=\{redemptions\} elite=\{elite\} charges=\{ch
-      'LoyaltyBookingResolveResponseSchema', 'LoyaltyCashRateReadResponseSchema', 'LoyaltyEliteTargetResponseSchema', 'LoyaltyInboxPollResponseSchema',
+      'LoyaltyBookingResolveResponseSchema', 'LoyaltyCashRateReadResponseSchema', 'LoyaltyEliteTargetResponseSchema', 'LoyaltyInactivityRuleResponseSchema', 'L
-    expect(page).toMatch(/<TravelBoard overview=\{overview\} bookings=\{bookings\} flights=\{flights\} redemptions=\{redemptions\} elite=\{elite\} charges=\{ch
+    expect(page).toMatch(/<TravelBoard overview=\{overview\} bookings=\{bookings\} flights=\{flights\} redemptions=\{redemptions\} elite=\{elite\} charges=\{ch
-async function feeWatchesOf(q: Queryable, ids: number[] | null): Promise<Map<number, LoyaltyFeeWatch>> {
+export async function feeWatchesOf(q: Queryable, ids: number[] | null): Promise<Map<number, LoyaltyFeeWatch>> {
+import { runLoyaltyAlertsDaily } from './loyaltyAlerts';
+  await runLoyaltyAlertsDaily();
```

## Statement on the ledger

No added line names a ledger table, `visibleTransactions`, a gift helper, `landscape` or `exclude_from_budget`
(command 11 `OK no ledger` and `OK no other writes`). The one ledger-derived fact, the missing certificate, comes from
`feeWatchesOf` in `apps/web/lib/loyaltyStore.ts`, whose only edit is the `export` prefix (command 12
`OK store export only`). Command 12 also proves that every digest file and the P0.5-33 `DECISION.md` are
byte-identical.

## Mutations (implementer-run)

Harness: digests are printed in groups of four characters so that no long digit run appears in this file. Each mutation applies exact string edits, runs the named checks, restores each file from a byte copy, and
compares the file's sha256 and the whole `git diff --stat` before and after. Every `restore:` line below reads
`git diff --stat unchanged: True` with identical digests. After all mutations, the acceptance commands above were
run on the restored tree and pass. Test names are shortened by the harness (`T42g-…` titles are cut).

Summary:

| Mutation | Fails | Reason seen |
|---|---|---|
| M1a window widened to 61 | I1, I2 | the payload no longer parses (`daysLeft` 61 refused by the strict schema) |
| M1b past due date let through | I1, I2 | the payload no longer parses (`daysLeft` -1) |
| M2a used instrument let through | I1 | an extra finding |
| M2b null expiry let through | I1 | an extra finding (payload refused) |
| M3a zero reading counted | I2 | `a zero reading` gets a finding |
| M3b missing reading counted | I2 | `no reading` gets a finding |
| M4a cancelled stay | I2 | anchor moves to the cancelled stay's date |
| M4b future flight | I2 | the future flight becomes the anchor (lapse out of the window) |
| M4c dismissed transfer | I2 | anchor moves to the dismissed transfer's date |
| M4d repeat-balance reading | I2 | anchor moves to the repeat reading |
| M4e instrument issue date | I2 | anchor moves to the issue date |
| M5 change dated at the later reading | I2 | anchor is the later reading |
| M6 default rule | I2 | `no rule` gets a finding |
| M7a fee watch reads the raw ledger (gift exclusion bypassed) | I3 | the gift-held fee raises a finding |
| M7b fee watch re-derived (overdue filter dropped) | I3 | `awaiting` raises a finding |
| M7c second copy of the fee phrases | command 18 | `FAIL derivation files` |
| M8 exact-day thresholds | I4, I5, U1, U2 | no ping at 20 days; `crossedLeadDays(8)` is `[]` |
| M9 notice record dropped | I4, I5 | no notice rows |
| M10 key without due date | I4, I7, U2 | the re-dated or re-ruled finding is not re-announced |
| M11a key without recipient | I4, U2 | S is suppressed by O's notice |
| M11b notice recorded without a device | I4, I5 | a row is recorded for S with no subscription, or after a refused push |
| M12a routed to the owner only | I4, I5, command 17 | one endpoint instead of two; `owner_or_member_routing=1` |
| M12b revoked user pinged | I4, I5, command 17 | three endpoints; `revoked_filter=0` |
| M13a one ping per finding | I4, I5 | six requests instead of two |
| M13b lock dropped | I4, I5 | two simultaneous runs both ping; a held lock does not stop the step |
| M14 a push body | I4, command 17 | `expected 'x' to be null`; `diff=1` |
| M15 refusal echoes the id | I6 | the refusal contains the program id |
| M16a out-of-range months accepted | I6 | the handler throws on the store's constraint instead of answering 400 |
| M16b auth call skipped | I6, T42a-U8 | 200 instead of 401; `caller not resolved first` |
| M17 re-save re-arms | I7 | a re-save of the same months pings again |
| M18 ledger named, another table written | I5, command 11 | observations change; `FAIL ledger named`, `FAIL writes to other tables` |
| M19a scheduler call after the digest | I5, command 15 | order assertion; `FAIL scheduler order` |
| M19b step rejects | I5 | `promise rejected … instead of resolving` |
| M20a phrase in the new section | U4, commands 11 and 18 | `FAIL section: forbidden=1`; `FAIL needs attention` |
| M20b panel edited | command 12 | `FAIL carried files edited` |
| M21 alter an existing table in the migration | NOT RUN | see below |
| M22 `expiry` dropped from the mount | T42e1-U15, T42e1b-U14 (command 3), command 10 | `FAIL page mount` |
| M23a digest read gains a loyalty key | command 12, I5 | `FAIL carried files edited`; the digest read differs |
| M-A0 retention by date alone | I4 | the live certificate's notices are purged |

Not run, stated plainly:
- **M21** was not run. `migrations/**` is write-protected for this role (the brief forbids editing it and a
  `PreToolUse` hook blocks the write), so a temporary edit of the migration cannot be made from here. Command 13
  was run on the real migration and passed.
- **M1 and U3:** the window constant lives in the read-only contract, so U3 was not mutated. U3 asserts directly that
  the finding schema refuses `daysLeft` 61 and -1, and M1a/M1b show the store's payload failing that schema.
- **M8 against U1:** included (the unit run is in the M8 block).

Honest note on M7: the first version of M7a removed only `AND NOT t.gift_masked` from the fee watch, and **it
survived** (I3 passed): the read path `visibleTransactions(null)` already hides the held row's name, so that clause is
belt-and-braces. M7a was replaced by bypassing the read path entirely (the raw ledger table in place of
`visibleTransactions(null)`), which I3 catches. The first version of M7c used a different phrase than command 18's
literal pattern and also survived; it was replaced by a literal copy of the fee phrase, which command 18 catches. Both
superseded runs are kept below for the record.

### Mutation output (final versions)
```
### M1a window widened to 61
$ integration loyaltyAlerts.test.ts
× app/api/v1/loyalty/loyaltyAlerts.test.ts >  24ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  47ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  36ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  88ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  95ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected false to be true // Object.is equality
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:242:54
AssertionError: expected false to be true // Object.is equality
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:337:54
      Tests  2 failed | 3 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M1b past due date let through
$ integration loyaltyAlerts.test.ts
× app/api/v1/loyalty/loyaltyAlerts.test.ts >  31ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  60ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  42ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  98ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  100ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected false to be true // Object.is equality
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:242:54
AssertionError: expected false to be true // Object.is equality
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:337:54
      Tests  2 failed | 3 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M2a used instrument let through
$ integration loyaltyAlerts.test.ts
× app/api/v1/loyalty/loyaltyAlerts.test.ts >  27ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  52ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  33ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  97ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  94ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [ [ 67, +0 ], [ 68, 1 ], …(4) ] to deeply equal [ [ 67, +0 ], [ 68, 1 ], …(3) ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:243:65
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M2b null expiry let through
$ integration loyaltyAlerts.test.ts
× app/api/v1/loyalty/loyaltyAlerts.test.ts >  25ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  59ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  34ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  92ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  99ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected false to be true // Object.is equality
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:242:54
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M3a zero reading counted as at risk
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  49ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  43ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  31ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  82ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  105ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: a zero reading: expected [ { kind: 'inactivity', …(7) } ] to deeply equal []
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:341:54
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M3b missing reading counted as at risk
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  42ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  46ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  40ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  108ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  110ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: no reading: expected [ { kind: 'inactivity', …(7) } ] to deeply equal []
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:341:54
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M4a cancelled stay counted
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  44ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  47ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  34ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  82ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  90ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: a cancelled stay: expected [ '2025-12-17', '2026-12-17', 15 ] to deeply equal [ '2025-12-12', '2026-12-12', 10 ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:344:84
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M4b future flight counted
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  50ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  45ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  29ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  97ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  101ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: a future flight: expected [] to have a length of 1 but got +0
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:342:29
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M4c dismissed transfer counted
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  48ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  52ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  32ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  86ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  91ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: a dismissed transfer: expected [ '2025-12-17', '2026-12-17', 15 ] to deeply equal [ '2025-12-12', '2026-12-12', 10 ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:344:84
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M4d repeat-balance reading counted
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  40ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  46ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  29ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  84ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  94ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: a repeated reading (the change before it counts, at its earlier date): expected [ '2025-12-15', '2026-12-15', 13 ] to deeply equal [ '2025-12-12', '2026-12-12', 10 ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:344:84
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M4e instrument issue date counted
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  44ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  53ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  39ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  104ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  90ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: an instrument issue or use date: expected [ '2025-12-17', '2026-12-17', 15 ] to deeply equal [ '2025-12-12', '2026-12-12', 10 ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:344:84
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M5 balance change dated at the later reading
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  42ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  43ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  31ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  85ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  118ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: a change, dated at the earlier reading: expected [ '2025-12-20', '2026-12-20', 18 ] to deeply equal [ '2025-12-17', '2026-12-17', 15 ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:344:84
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M6 default rule seeded when none typed
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  55ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  42ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  31ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  78ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  81ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: no rule: expected [ { kind: 'inactivity', …(7) } ] to deeply equal []
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:341:54
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M7b fee watch re-derived (overdue filter dropped)
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  43ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  54ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  25ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  92ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  95ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [ { …(8) } ] to deeply equal []
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:373:32
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M8 notice only on the exact threshold day
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  65ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  56ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  36ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  24ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  19ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [] to deeply equal [ …(2) ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:425:25
AssertionError: expected [] to deeply equal [ …(2) ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:589:24
      Tests  2 failed | 3 passed (5)
$ unit lib/domain/loyaltyAlerts.test.ts
× lib/domain/loyaltyAlerts.test.ts >  5ms
 × lib/domain/loyaltyAlerts.test.ts >  1ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [] to deeply equal [ 30 ]
 ❯ lib/domain/loyaltyAlerts.test.ts:34:24
AssertionError: expected [] to deeply equal [ 3, 4 ]
 ❯ lib/domain/loyaltyAlerts.test.ts:80:37
      Tests  2 failed (2)
restore: apps/web/lib/domain/loyaltyAlerts.ts sha256[:16] d527-3528-26e1-be8c -> d527-3528-26e1-be8c; git diff --stat unchanged: True
### M9 notice record dropped
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  129ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  114ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  38ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  34ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  51ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [] to have a length of 6 but got +0
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:429:16
AssertionError: expected 0 to be greater than 0
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:591:38
      Tests  2 failed | 3 passed (5)
restore: apps/web/lib/loyaltyAlerts.ts sha256[:16] 31d1-dae7-fa11-e77f -> 31d1-dae7-fa11-e77f; git diff --stat unchanged: True
### M10 notice keyed without its due date
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  49ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  115ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  34ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  40ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  100ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [] to deeply equal [ …(2) ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:464:31
      Tests  1 failed | 4 passed (5)
$ integration loyaltyAlertRule.test.ts
✓ app/api/v1/loyalty/loyaltyAlertRule.test.ts >  404, and a race 31ms
 × app/api/v1/loyalty/loyaltyAlertRule.test.ts >  40ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [] to deeply equal [ …(2) ]
 ❯ app/api/v1/loyalty/loyaltyAlertRule.test.ts:214:25
      Tests  1 failed | 1 passed (2)
$ unit lib/domain/loyaltyAlerts.test.ts
✓ lib/domain/loyaltyAlerts.test.ts >  2ms
 × lib/domain/loyaltyAlerts.test.ts >  4ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected undefined to deeply equal [ { …(4) }, { …(4) } ]
 ❯ lib/domain/loyaltyAlerts.test.ts:103:28
      Tests  1 failed | 1 passed (2)
restore: apps/web/lib/domain/loyaltyAlerts.ts sha256[:16] d527-3528-26e1-be8c -> d527-3528-26e1-be8c; git diff --stat unchanged: True
### M11a notice keyed without its recipient
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  49ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  50ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  29ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  80ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  86ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [] to deeply equal [ Array(1) ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:526:31
      Tests  1 failed | 4 passed (5)
$ unit lib/domain/loyaltyAlerts.test.ts
✓ lib/domain/loyaltyAlerts.test.ts >  2ms
 × lib/domain/loyaltyAlerts.test.ts >  4ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [ { kind: 'instrument_expiry', …(3) } ] to deeply equal [ { …(4) }, { …(4) } ]
 ❯ lib/domain/loyaltyAlerts.test.ts:88:28
      Tests  1 failed | 1 passed (2)
restore: apps/web/lib/domain/loyaltyAlerts.ts sha256[:16] d527-3528-26e1-be8c -> d527-3528-26e1-be8c; git diff --stat unchanged: True
### M11b notice recorded although no device accepted
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  42ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  52ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  31ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  73ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  30ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [ 48517, 48518 ] to deeply equal [ 48517 ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:524:55
AssertionError: expected [ { …(5) }, { …(5) }, { …(5) }, …(1) ] to deeply equal []
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:620:29
      Tests  2 failed | 3 passed (5)
restore: apps/web/lib/loyaltyAlerts.ts sha256[:16] 31d1-dae7-fa11-e77f -> 31d1-dae7-fa11-e77f; git diff --stat unchanged: True
### M12a routed to the owner only
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  46ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  50ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  30ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  21ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  18ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [ Array(1) ] to deeply equal [ …(2) ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:425:25
AssertionError: expected [ Array(1) ] to deeply equal [ …(2) ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:589:24
      Tests  2 failed | 3 passed (5)
$ command 17
FAIL push: diff=0 text=1 sendWebPush=4 network_files=0 owner_or_member_routing=1 revoked_filter=1
restore: apps/web/lib/loyaltyAlerts.ts sha256[:16] 31d1-dae7-fa11-e77f -> 31d1-dae7-fa11-e77f; git diff --stat unchanged: True
### M12b revoked user pinged
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  39ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  46ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  30ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  28ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  23ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [ …(3) ] to deeply equal [ …(2) ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:425:25
AssertionError: expected [ …(3) ] to deeply equal [ …(2) ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:589:24
      Tests  2 failed | 3 passed (5)
$ command 17
FAIL push: diff=0 text=1 sendWebPush=4 network_files=0 owner_or_member_routing=0 revoked_filter=0
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M13a one ping per finding
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  59ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  56ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  32ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  29ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  23ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [ …(6) ] to deeply equal [ …(2) ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:425:25
AssertionError: expected [ …(4) ] to deeply equal [ …(2) ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:589:24
      Tests  2 failed | 3 passed (5)
restore: apps/web/lib/loyaltyAlerts.ts sha256[:16] 31d1-dae7-fa11-e77f -> 31d1-dae7-fa11-e77f; git diff --stat unchanged: True
### M13b lock dropped
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  61ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  51ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  36ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  105ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  46ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [ …(4) ] to deeply equal [ …(2) ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:542:37
AssertionError: expected [ { …(3) }, { …(3) } ] to deeply equal []
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:624:27
      Tests  2 failed | 3 passed (5)
restore: apps/web/lib/loyaltyAlerts.ts sha256[:16] 31d1-dae7-fa11-e77f -> 31d1-dae7-fa11-e77f; git diff --stat unchanged: True
### M14 a request body added to the push
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  46ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  56ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  30ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  25ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  102ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected 'x' to be null
 ❯ noBodies app/api/v1/loyalty/loyaltyAlerts.test.ts:415:89
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:426:5
      Tests  1 failed | 4 passed (5)
$ command 17
FAIL push: diff=1 text=1 sendWebPush=4 network_files=0 owner_or_member_routing=0 revoked_filter=1
restore: apps/web/lib/webPush.ts sha256[:16] 5a35-333c-16fc-190f -> 5a35-333c-16fc-190f; git diff --stat unchanged: True
### M15 refusal echoes the id
$ integration loyaltyAlertRule.test.ts
× app/api/v1/loyalty/loyaltyAlertRule.test.ts >  404, and a race 33ms
 ✓ app/api/v1/loyalty/loyaltyAlertRule.test.ts >  60ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: 50055: expected '{"success":false,"error":{"code":"INV…' not to contain '50055'
 ❯ app/api/v1/loyalty/loyaltyAlertRule.test.ts:150:98
      Tests  1 failed | 1 passed (2)
restore: apps/web/app/api/v1/loyalty/programs/[id]/inactivity/route.ts sha256[:16] a8a8-18b9-de80-5c5d -> a8a8-18b9-de80-5c5d; git diff --stat unchanged: True
### M16b auth call skipped
$ integration loyaltyAlertRule.test.ts
× app/api/v1/loyalty/loyaltyAlertRule.test.ts >  404, and a race 7ms
 ✓ app/api/v1/loyalty/loyaltyAlertRule.test.ts >  63ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected 200 to be 401 // Object.is equality
 ❯ app/api/v1/loyalty/loyaltyAlertRule.test.ts:120:58
      Tests  1 failed | 1 passed (2)
$ unit lib/loyalty.test.ts
✓ lib/loyalty.test.ts > the member-number mask > T42a-U1: four bullets and at most the last four characters, by length; null stays null; nothing else leaks 2ms
 ✓ lib/loyalty.test.ts > the API balance rule > T42a-U2: whole units take digits only, usd takes up to two decimals and is emitted with exactly two, nothing rounds 1ms
 ✓ lib/loyalty.test.ts > the current balance > T42a-U3: newest by as-of, then recorded time, then id; never by arrival; order-independent; zero is a reading 1ms
 ✓ lib/loyalty.test.ts > one reducer > T42a-U4: the whole-row reducer agrees with latestValueByKey, and no loyalty source picks a current reading itself 93ms
 ✓ lib/loyalty.test.ts > instrument order > T42a-U5: unused before used, expiry ascending with unknown last, then id; input order irrelevant 5ms
 × lib/loyalty.test.ts > wiring > T42a-U8: sidebar order and label, the registry and the surface script list every loyalty surface, every route resolves its caller first, S6 checks for a browser session 14ms
 ✓ lib/loyalty.test.ts > page client wiring > T42a-U9: the full number is fetched on tap only and from one file; a balance edit is a POST of a typed reading; dates and figures stay text; null renders as a dash 7ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [ Array(1) ] to deeply equal []
 ❯ lib/loyalty.test.ts:420:98
      Tests  1 failed | 6 passed (7)
restore: apps/web/app/api/v1/loyalty/programs/[id]/inactivity/route.ts sha256[:16] a8a8-18b9-de80-5c5d -> a8a8-18b9-de80-5c5d; git diff --stat unchanged: True
### M17 re-save of identical months re-arms
$ integration loyaltyAlertRule.test.ts
✓ app/api/v1/loyalty/loyaltyAlertRule.test.ts >  404, and a race 36ms
 × app/api/v1/loyalty/loyaltyAlertRule.test.ts >  51ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [ …(2) ] to deeply equal []
 ❯ app/api/v1/loyalty/loyaltyAlertRule.test.ts:219:25
      Tests  1 failed | 1 passed (2)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M18 a ledger table named and another table written
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  43ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  48ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  30ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  94ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  41ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected { …(23) } to deeply equal { …(23) }
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:600:26
      Tests  1 failed | 4 passed (5)
$ command 11
FAIL ledger named: 1
FAIL writes to other tables: 1
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M19a scheduler call moved after the digest
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  41ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  51ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  28ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  89ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  37ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected 9063 to be less than 9037
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:638:50
      Tests  1 failed | 4 passed (5)
$ command 15
FAIL scheduler order: transfers=101 charges=106 alerts=152 digest=151
restore: apps/web/lib/scheduler.ts sha256[:16] 8d96-8b66-38db-6428 -> 8d96-8b66-38db-6428; git diff --stat unchanged: True
### M19b step rejects
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  38ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  53ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  26ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  79ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  31ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: promise rejected "Error: ZQ42G query down" instead of resolving
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:609:44
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:607:59
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlerts.ts sha256[:16] 31d1-dae7-fa11-e77f -> 31d1-dae7-fa11-e77f; git diff --stat unchanged: True
### M20a Needs attention phrase put in the new section
$ command 11
FAIL section: forbidden=1 heading_lines=1 elsewhere=0
$ command 18
FAIL needs attention: [apps/web/components/LoyaltyExpirySection.tsx apps/web/components/LoyaltyInboxReadPanel.tsx ]
$ unit lib/loyaltyAlertsUi.test.ts
✓ lib/loyaltyAlertsUi.test.ts >  8ms
 × lib/loyaltyAlertsUi.test.ts >  20ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected '<section class="mb-8"><h2 class="mb-3…' not to contain 'Needs attention'
 ❯ lib/loyaltyAlertsUi.test.ts:210:22
      Tests  1 failed | 1 passed (2)
restore: apps/web/components/LoyaltyExpirySection.tsx sha256[:16] d7c8-eb1e-be5a-15c4 -> d7c8-eb1e-be5a-15c4; git diff --stat unchanged: True
### M20b Needs-attention panel edited
$ command 12
FAIL carried files edited
exit=1
existing-migrations-exit=0
restore: apps/web/components/LoyaltyInboxReadPanel.tsx sha256[:16] 835f-0c5c-ee69-d12b -> 835f-0c5c-ee69-d12b; git diff --stat unchanged: True
### M22 expiry dropped from the board mount
$ unit lib/loyaltyBookingUi.test.ts lib/loyaltyFlightUi.test.ts
✓ lib/loyaltyBookingUi.test.ts > the Hotel stays section (P8-42e1) > T42e1-U14: every pinned phrase once, a dash and words for nothing counted, a gated submit, and a body with no source or nights 2ms
 × lib/loyaltyBookingUi.test.ts > the Hotel stays section (P8-42e1) > T42e1-U15: the board renders without bookings and shows the section only with them, the masked code and never the code 15ms
 ✓ lib/loyaltyFlightUi.test.ts > the Flights section (P8-42e1b) > T42e1b-U13: every pinned phrase once, no count or zero, a gated submit, a body with no source or id, and holds only in a non-empty queue 2ms
 × lib/loyaltyFlightUi.test.ts > the Flights section (P8-42e1b) > T42e1b-U14: the board renders without flights, shows the section after Hotel stays only with something in it, and never the code 21ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected 'export const dynamic = \'force-dynami…' to match /<TravelBoard overview=\{overview\} b…/>
 ❯ lib/loyaltyBookingUi.test.ts:117:18
AssertionError: expected 'export const dynamic = \'force-dynami…' to match /<TravelBoard overview=\{overview\} b…/>
 ❯ lib/loyaltyFlightUi.test.ts:165:18
      Tests  2 failed | 2 passed (4)
$ command 10
apps/web/lib/loyaltyBookingUi.test.ts changed=2 removed_board=1 added_board=1
apps/web/lib/loyaltyFlightUi.test.ts changed=2 removed_board=1 added_board=1
FAIL page mount
apps/web/app/dashboard/page.tsx OK bell line only
restore: apps/web/app/travel/page.tsx sha256[:16] 2785-5f63-b534-8730 -> 2785-5f63-b534-8730; git diff --stat unchanged: True
### M23a a digest file touched
$ command 12
FAIL carried files edited
exit=1
existing-migrations-exit=0
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  57ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  62ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  53ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  122ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  122ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected { loyaltyFindings: 1, …(9) } to deeply equal { loyaltyFindings: +0, …(9) }
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:666:26
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/digestRead.ts sha256[:16] a97f-3e74-b8ac-5f41 -> a97f-3e74-b8ac-5f41; git diff --stat unchanged: True
### M-A0 retention by date alone
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  41ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  45ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  39ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  67ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  83ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [ [ 'instrument_expiry', …(2) ] ] to deeply equal [ …(3) ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:513:63
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True

### M7a gift-held exclusion dropped from the fee watch
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  66ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  56ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  44ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  92ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  95ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [ { …(8) } ] to deeply equal []
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:392:35
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyStore.ts sha256[:16] b93b-987d-5fb9-c5fb -> b93b-987d-5fb9-c5fb; git diff --stat unchanged: True

### M7c second copy of the fee phrases
$ command 18
FAIL derivation files: old=[apps/web/lib/loyaltyEarn.ts
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True

### M16a route accepts out-of-range months
$ integration loyaltyAlertRule.test.ts
× app/api/v1/loyalty/loyaltyAlertRule.test.ts >  404, and a race 35ms
 ✓ app/api/v1/loyalty/loyaltyAlertRule.test.ts >  72ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 ❯ send app/api/v1/loyalty/loyaltyAlertRule.test.ts:44:15
 ❯ app/api/v1/loyalty/loyaltyAlertRule.test.ts:145:42
      Tests  1 failed | 1 passed (2)
$ integration loyaltyAlertRule.test.ts (the thrown error)
error: null value in column "months" of relation "loyalty_inactivity_rules" violates not-null constraint
restore: apps/web/app/api/v1/loyalty/programs/[id]/inactivity/route.ts sha256[:16] a8a8-18b9-de80-5c5d -> a8a8-18b9-de80-5c5d; git diff --stat unchanged: True
```

### Superseded first runs (M7a, M7c, M16a), kept for the record
```
### M7a gift-held exclusion dropped from the fee watch
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  39ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  51ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  31ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  83ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  86ms
      Tests  5 passed (5)
restore: apps/web/lib/loyaltyStore.ts sha256[:16] b93b-987d-5fb9-c5fb -> b93b-987d-5fb9-c5fb; git diff --stat unchanged: True
### M7c second copy of the fee phrases
$ command 18
OK one derivation
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] b9e7-3c91-6165-e117 -> b9e7-3c91-6165-e117; git diff --stat unchanged: True
### M16a route accepts out-of-range months
$ integration loyaltyAlertRule.test.ts
× app/api/v1/loyalty/loyaltyAlertRule.test.ts >  404, and a race 33ms
 ✓ app/api/v1/loyalty/loyaltyAlertRule.test.ts >  61ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 ❯ send app/api/v1/loyalty/loyaltyAlertRule.test.ts:44:15
 ❯ app/api/v1/loyalty/loyaltyAlertRule.test.ts:145:42
      Tests  1 failed | 1 passed (2)
restore: apps/web/app/api/v1/loyalty/programs/[id]/inactivity/route.ts sha256[:16] a8a8-18b9-de80-5c5d -> a8a8-18b9-de80-5c5d; git diff --stat unchanged: True
```

## Samples over fabricated data

A temporary sampler test (`apps/web/app/api/v1/loyalty/zzSample42g.test.ts`) was run once against the throwaway
database and deleted afterwards; it is not in the tree. It seeds a hotel membership with a certificate expiring in
nine days, an airline membership of a non-user member with one positive reading and an eighteen-month rule, and a
second hotel membership with a linked card whose fee is past its window; three users (owner, second, revoked) each
with a live subscription.

```
=== rule route answers
200 {"success":true,"data":{"rule":{"programId":50114,"months":18}}}
400 {"success":false,"error":{"code":"INVALID_INPUT","message":"The months must be a whole number in the allowed range, or null to clear the rule."}}
400 {"success":false,"error":{"code":"INVALID_INPUT","message":"The months must be a whole number in the allowed range, or null to clear the rule."}}
400 {"success":false,"error":{"code":"INVALID_INPUT","message":"The program id is not valid."}}
404 {"success":false,"error":{"code":"NOT_FOUND","message":"No such record."}}
200 {"success":true,"data":{"rule":{"programId":50113,"months":null}}}

=== loader payload (one finding of each kind)
{
 "findings": [
  {
   "kind": "instrument_expiry",
   "programId": 50113,
   "membershipId": 1231,
   "instrumentId": 1928,
   "daysLeft": 9,
   "dueOn": "2026-12-11",
   "lastActivityOn": null,
   "description": "ZQ42G free night"
  },
  {
   "kind": "inactivity",
   "programId": 50114,
   "membershipId": 1232,
   "instrumentId": null,
   "daysLeft": 20,
   "dueOn": "2026-12-22",
   "lastActivityOn": "2025-06-22",
   "description": null
  },
  {
   "kind": "certificate_missing",
   "programId": 50113,
   "membershipId": 1233,
   "instrumentId": null,
   "daysLeft": null,
   "dueOn": "2026-11-12",
   "lastActivityOn": null,
   "description": null
  }
 ],
 "hasMore": false,
 "rules": [
  {
   "programId": 50114,
   "months": 18
  }
 ]
}

=== rendered section
<section class="mb-8"><h2 class="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">Expiry watch</h2><div class="border rounded-xl p-4"><ul class="divide-y divide-gray-100"><li class="py-2 text-sm"><div class="text-gray-900">ZQ42G Hotels · ZQ42G Ana</div><div class="text-amber-600">a certificate or credit expires in 9 days</div><div class="text-xs text-gray-400"><span class="mr-2">ZQ42G free night</span><span class="mr-2">Due 2026-12-11</span></div></li><li class="py-2 text-sm"><div class="text-gray-900">ZQ42G Air · ZQ42G Cy</div><div class="text-amber-600">membership lapses in 20 days without activity</div><div class="text-xs text-gray-400"><span class="mr-2">Due 2026-12-22</span><span>Last activity 2025-06-22</span></div></li><li class="py-2 text-sm"><div class="text-gray-900">ZQ42G Hotels · ZQ42G Cy</div><div class="text-amber-600">the annual certificate has not arrived</div><div class="text-xs text-gray-400"><span class="mr-2">Expected by 2026-11-12</span></div></li></ul><h3 class="mt-4 mb-1 text-xs font-medium text-gray-400">Inactivity rules</h3><ul class="divide-y divide-gray-100"><li class="py-2 text-sm"><div class="flex flex-wrap items-center justify-between gap-2"><span class="text-gray-900">ZQ42G Air</span><span class="text-gray-600">18 months without activity</span></div><div class="mt-1 flex flex-wrap items-center gap-2"><input aria-label="Months without activity" placeholder="Months" inputMode="numeric" class="w-20 border border-gray-200 rounded px-2 py-1.5 text-base sm:text-sm bg-white" value=""/><button type="button" class="min-h-8 px-3 py-1.5 rounded text-sm disabled:opacity-50 bg-blue-600 text-white hover:bg-blue-700">Save rule</button><button type="button" class="min-h-8 px-3 py-1.5 rounded text-sm disabled:opacity-50 bg-gray-100 text-gray-600 hover:bg-gray-200">Clear rule</button></div></li><li class="py-2 text-sm"><div class="flex flex-wrap items-center justify-between gap-2"><span class="text-gray-900">ZQ42G Hotels</span><span class="text-gray-600">No inactivity rule</span></div><div class="mt-1 flex flex-wrap items-center gap-2"><input aria-label="Months without activity" placeholder="Months" inputMode="numeric" class="w-20 border border-gray-200 rounded px-2 py-1.5 text-base sm:text-sm bg-white" value=""/><button type="button" class="min-h-8 px-3 py-1.5 rounded text-sm disabled:opacity-50 bg-blue-600 text-white hover:bg-blue-700">Save rule</button><button type="button" disabled="" class="min-h-8 px-3 py-1.5 rounded text-sm disabled:opacity-50 bg-gray-100 text-gray-600 hover:bg-gray-200">Clear rule</button></div></li></ul></div></section>

=== rendered card
<div class="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3"><div class="flex items-start gap-3"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-hourglass text-amber-600 mt-0.5 shrink-0" aria-hidden="true"><path d="M5 22h14"></path><path d="M5 2h14"></path><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"></path><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"></path></svg><div class="min-w-0 flex-1"><p class="text-sm font-medium text-amber-900">ZQ42G Hotels (ZQ42G Ana) — a certificate or credit expires in 9 days<span class="font-normal text-amber-700"> And 2 more.</span></p></div><a class="shrink-0 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-900 hover:bg-amber-200 transition-colors" href="/travel">Open</a></div></div>

=== stubbed push requests (owner 48571, second 48572, revoked 48573)
[
 {
  "url": "https://push.example.invalid/zq42g-owner",
  "method": "POST",
  "body": null,
  "headers": [
   "Authorization",
   "TTL",
   "Content-Length",
   "Urgency"
  ]
 },
 {
  "url": "https://push.example.invalid/zq42g-second",
  "method": "POST",
  "body": null,
  "headers": [
   "Authorization",
   "TTL",
   "Content-Length",
   "Urgency"
  ]
 }
]

=== notice rows
[
 {
  "kind": "certificate_missing",
  "subject_id": 1233,
  "due_on": "2026-11-12",
  "threshold": 0,
  "recipient_user_id": 48571
 },
 {
  "kind": "certificate_missing",
  "subject_id": 1233,
  "due_on": "2026-11-12",
  "threshold": 0,
  "recipient_user_id": 48572
 },
 {
  "kind": "inactivity",
  "subject_id": 1232,
  "due_on": "2026-12-22",
  "threshold": 30,
  "recipient_user_id": 48571
 },
 {
  "kind": "inactivity",
  "subject_id": 1232,
  "due_on": "2026-12-22",
  "threshold": 30,
  "recipient_user_id": 48572
 },
 {
  "kind": "instrument_expiry",
  "subject_id": 1928,
  "due_on": "2026-12-11",
  "threshold": 30,
  "recipient_user_id": 48571
 },
 {
  "kind": "instrument_expiry",
  "subject_id": 1928,
  "due_on": "2026-12-11",
  "threshold": 30,
  "recipient_user_id": 48572
 }
]

 Test Files  1 passed (1)
      Tests  1 passed (1)
```

The push requests: one to the owner's endpoint, one to the second user's, none to the revoked user's; `body: null`
on both. The notice rows carry ids, dates and a threshold only.

## H22

The surface script's environment (a dev server with real sessions) was not available here. H22 was
**syntax-checked only** (command 16, `node --check` exit 0); it has not been run.

## Deviations and readings, with reasons

1. **The daily step reads the uncapped list.** `loadLoyaltyExpiry()` feeds the section and the card, capped at
   fifty with `hasMore`. The step reads `deriveLoyaltyFindings()` from the same store file: the same derivation,
   before the cap. Reason: with more than fifty findings, a capped step would never announce the rest, and A0's
   retention would treat a live finding past the cap as gone and re-announce it daily. No consumer re-derives a
   finding; `loadLoyaltyExpiry` is that list cut to the cap.
2. **The card takes `overview` beside `findings`** (`LoyaltyFindingsCard({ findings, overview })`). The spec names the
   card `({ findings })` but also requires program and member names, which the finding schema does not carry. The
   dashboard reads the loyalty overview (`loadOverview` from `loyaltyStore.ts`, aliased) only when the findings list is
   non-empty; an unknown name is left out, never guessed.
3. **The rule form lists the programs somebody holds, plus any program that still has a rule** (so it can be
   cleared), rather than the whole catalog. Reason: the catalog is long and a rule only matters for a held program.
   Both buttons show on every listed program; `Clear rule` is disabled when there is no rule.
4. **The section refuses non-digit text locally** with `Type a whole number of months.` and sends nothing, because
   the client is typed to the contract's request shape; the range is still the server's to refuse.
5. **The route's refusals are two fixed sentences** (bad id; bad body), not the schema's issue text, because zod's
   messages name the broken bound (a number), which the spec's "echoes no months" forbids.
6. **I4 and I7 re-arm on a rule change through a raw notice row.** With month-granular rules, two due dates one
   month apart cannot both sit inside the thirty-day threshold this month (December and January both have 31 days),
   so a live "ping, change the rule, ping again" sequence is calendar-dependent. The tests instead write the earlier
   rule's notices raw (an earlier day's run, which the spec allows) and show that the moved due date is announced
   while a re-save is not. Re-dating an instrument and recording new activity re-arm with live pings.
7. **Log privacy (I5, I7)** is asserted as: no line contains `ZQ42G` (case-insensitive) or a calendar date outside
   the logger's own `time` field, and the step's own lines carry only `level`, `scope`, `message`, `pinged` and
   `recorded`. Numeric ids in other modules' log lines are not scanned generically.
8. **Palette.** `/travel` uses the surrounding loyalty components' `gray-*` with the blue primary button; the finding
   phrase is `text-amber-600` (the uiux-promax warning token). The dashboard card copies `ValuationStalenessCard`'s
   amber card exactly. No slate/gray mix inside one row.
9. **Users in the integration files** are enrolled through the real passkey path (an owner must exist for the route
   tests) and renamed `ZQ42G …`; `resetAuth` (TRUNCATE … CASCADE, as the carried loyalty fixtures already use) removes
   them and, through `household_members`, the membership tables, at the start and end of each file.


## Cycle 1 — amendment A1 (REVIEW-1 N1, N2), 2026-12-03

Dataless check before any suite: `find apps/web packages migrations db -flags +dataless -type f | wc -l` printed `0`.
No contract, migration, `db/` or `plan/QUEUE.md` edit; nothing committed.

### What changed

- **A1.2 (code):** `apps/web/lib/loyaltyAlertStore.ts`, `changedOn`. The consecutive-readings comparison was
  `before.balance === after.balance && before.unit === after.unit`, so a reading that kept its digits but named
  another unit counted as activity. It is now `before.balance === after.balance` alone, with the comment rewritten
  to say why (D2: activity is a balance change only; a unit relabel is not points moving). No other code changed.
- **A1.2 (test, inside T42g-I2, no new `it`):** one more anchor case, "equal digits with a changed unit": a
  membership with readings on `base` and `base + 3` in miles and a third on `later` with the same digits in
  points must keep the fallback anchor `base`. Three readings are needed because a change is dated at its
  earlier reading: with only two readings, a wrongly counted relabel would be dated at `base` too, the same as
  the fallback, and the mutation survived. That first two-reading version was run against M-A1b, survived, and
  was replaced; the surviving run is not kept below because the test it ran no longer exists.
- **A1.1 (test, inside T42g-I4, no new `it`):** placed right after the A0 block, while the certificate finding
  with its expected-by date fifty days past and both users' old notices for it are live. It bulk-inserts
  `LOYALTY_FINDINGS_MAX` instruments expiring tomorrow (all already told to both users at thresholds 30 and 7,
  inserted as notice rows in one statement), then one instrument expiring in twenty-five days. It asserts the
  display loader is capped (`hasMore` true, exactly `LOYALTY_FINDINGS_MAX` findings, neither the late instrument nor
  the certificate among them); that one run pings both users; that the only new notices are the late
  instrument's threshold-30 rows for both users; that every earlier notice row, the two old certificate rows
  included, is still there unchanged; and that a second run sends nothing. The test file now imports
  `LOYALTY_FINDINGS_MAX` from `@b8/contracts/loyalty`.
- **Timeout:** not raised. The seeding is two set-based statements, and the whole file ran in under two seconds
  (command 5 below).
- **Counts unchanged:** command 5 still prints `5`, command 3 is still 135 files / 1505 tests, command 4 is still
  `0 470 0`.
- The mutation harness's M4d pattern (deleting the comparison line) was updated to the new line text; M4d was
  re-run below.

### Result against Expected (cycle 1, `dom=03`)

| # | Expected | Result |
|---|---|---|
| 1 | `exit=0` | `exit=0` — PASS |
| 2 | `exit=0`, 0 errors, at most 5 warnings | `exit=0`, 0 errors, 5 warnings — PASS |
| 3 | `Test Files  135 passed (135)`, `Tests  1505 passed (1505)` | exactly that, run alone — PASS |
| 4 | `0 470 0` (`dom=03`) | `0 470 0`, `dom=03` — PASS |
| 5 | `Tests  5 passed (5)` then `5` | exactly that — PASS |
| 6 | `Tests  2 passed (2)` then `2` | exactly that — PASS |
| 7 | `Tests  2 passed (2)` then `2` | exactly that — PASS |
| 8 | `Tests  2 passed (2)` then `2` | exactly that — PASS |
| 9 | `Tests  9 passed (9)` | exactly that — PASS |
| 10 | the listed lines exactly | identical — PASS |
| 11 | twelve `OK` lines | twelve `OK` lines — PASS |
| 12 | five lines | identical to cycle 0 — PASS |
| 13 | `t t down=0 f f up=0 t t OK other tables untouched` | identical — PASS |
| 14 | `0,0,0,0,0,0` | before and after 13 — PASS |
| 15 | `OK scheduler order`, `OK scheduler additive` | identical — PASS |
| 16 | `exit=0`, `1`, `1`, `1`, `0` | identical — PASS |
| 17 | `OK push unchanged` | identical — PASS |
| 18 | `OK one derivation`, `OK needs attention panel untouched` | identical — PASS |

Run in spec order in three batches: 1, 2, 7 to 12, 15 to 18; then 3 alone with nothing else running; then 4, 5,
6, 14, 13, 14.

### Commands 1, 2, 7 to 12, 15 to 18 (cycle 1)
```
$ command 1
exit=0
$ command 2
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.

$ command 7

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  00:07:30
   Duration  234ms (transform 50%, import 45%, tests 3%, worker 2%)

2
$ command 8

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  00:07:30
   Duration  477ms (transform 46%, import 38%, tests 15%, worker 1%)

2
$ command 9

 Test Files  1 passed (1)
      Tests  9 passed (9)
   Start at  00:07:31
   Duration  247ms (transform 50%, import 31%, tests 17%, worker 1%)

$ command 10 (fenced block #10)
apps/web/lib/loyalty.test.ts changed=3 removed_h21=1 added_h22=1 added_route=1
packages/contracts/loyalty.test.ts changed=2 removed_18=1 added_19=1
apps/web/lib/giftSurfaceRegistry.ts changed_noncomment=1 removed=0 added_route=1 added_class=1 added_numeric=0
apps/web/lib/loyaltyFlightContract.test.ts removed_outside=0 added_names=1 removed_names=4 readded_names=5
apps/web/lib/loyaltyBookingUi.test.ts changed=2 removed_board=1 added_board=1
apps/web/lib/loyaltyFlightUi.test.ts changed=2 removed_board=1 added_board=1
apps/web/app/api/v1/loyalty/loyalty.test.ts changed=2 removed_27=1 added_28=1
apps/web/app/api/v1/loyalty/loyaltyCard.test.ts changed=2 removed_27=1 added_28=1
apps/web/app/api/v1/loyalty/loyaltyEarn.test.ts changed=2 removed_27=1 added_28=1
apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts changed=2 removed_27=1 added_28=1
apps/web/app/api/v1/loyalty/loyaltyRead.test.ts changed=2 removed_27=1 added_28=1
OK page mount
apps/web/app/travel/page.tsx OK removed only transfers lines
apps/web/components/TravelBoard.tsx OK props line only
apps/web/app/dashboard/page.tsx OK bell line only
apps/web/lib/loyalty.test.ts OK view list unchanged
apps/web/app/api/v1/loyalty/loyalty.test.ts OK view list unchanged
apps/web/app/api/v1/loyalty/loyalty.test.ts OK view list unchanged
OK unchanged pins
OK anchors
$ command 11 (fenced block #11)
OK scope
OK one migration
OK no figures
OK no clock calls
OK no ledger
OK no other writes
OK no model or fetch outside place
OK no data in logs
OK no digest in new code
OK section source
OK card source
OK client source
$ command 12 (fenced block #12)
OK contracts additive
OK carried files byte-identical
exit=0
OK store export only
existing-migrations-exit=0
$ command 15 (fenced block #15)
OK scheduler order
OK scheduler additive
$ command 16
exit=0
1
1
1
0
$ command 17 (fenced block #17)
OK push unchanged
$ command 18 (fenced block #18)
OK one derivation
OK needs attention panel untouched
```

### Command 3 (cycle 1, run alone; `npm test 2>&1 | tail -8`)
```
 Test Files  135 passed (135)
      Tests  1505 passed (1505)
   Start at  00:07:40
   Duration  7.87s (tests 60%, import 26%, transform 12%, worker 1%)

    Isolate  135 workers spawned · ~137ms startup each (spawn + environment, per file)
             at least ~2.50s faster with isolate: false — reuses workers across files instead of one per file
```

### Commands 4, 5, 6, 14, 13, 14 (cycle 1)
Command 4 is filtered the same way as in cycle 0 (other fixtures' JSON log lines and Node's experimental-feature
warnings removed, by the runner script itself); everything else is the raw output.
```
$ command 4 (fenced block #4)
[reid-dump pg04] [{"id":2105,"hidden":false,"note":"Fabricated P640f note 1","mapped_category":"Fabricated P640f Pick 1","rule_applied":false,"watched_at":"2026-03-01 02:00:00-08","transfer_group_id":2755,"property_id":1123,"plaid_transaction_id":"p640f-new-1"},{"id":2106,"hidden":true,"note":"Fabricated P640f note 2","mapped_category":"Fabricated P640f Pick 2","rule_applied":false,"watched_at":"2026-03-02 02:00:00-08","transfer_group_id":2756,"property_id":1124,"plaid_transaction_id":"p640f-new-3"},{"id":2107,"hidden":false,"note":"Fabricated P640f note 3","mapped_category":"Fabricated P640f Pick 3","rule_applied":false,"watched_at":"2026-03-03 02:00:00-08","transfer_group_id":2757,"property_id":1125,"plaid_transaction_id":"p640f-old-3"}]
JSON report written to /var/folders/qh/lg29sc8x2xzd3z935xj3kb6h0000gn/T/tmp.N7B0caJT8W
0 470 0
dom=03
$ command 5

 Test Files  1 passed (1)
      Tests  5 passed (5)
   Start at  00:08:51
   Duration  1.59s (tests 49%, import 26%, transform 25%)

5
$ command 6

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  00:08:54
   Duration  857ms (tests 42%, import 34%, transform 24%, setup 1%)

2
$ command 14
0,0,0,0,0,0
$ command 13 (fenced block #13)
t
t
down=0
f
f
up=0
t
t
OK other tables untouched
$ command 14 (again)
0,0,0,0,0,0
```

### Mutations (cycle 1)

| Mutation | Edit | Caught by | Restored |
|---|---|---|---|
| M-A1 | the step imports `loadLoyaltyExpiry` and reads `(await loadLoyaltyExpiry()).findings` | T42g-I4 (no request reached either user for the beyond-cap finding) | digest matches, `git diff --stat` unchanged |
| M-A1b | the comparison back to `balance === balance && unit === unit` | T42g-I2, case "equal digits with a changed unit" | digest matches, `git diff --stat` unchanged |
| M4d (re-run) | the comparison line deleted | T42g-I2 | digest matches, `git diff --stat` unchanged |
| M-A0 (re-run) | retention by date alone | T42g-I4 | digest matches, `git diff --stat` unchanged |

Digests are the first sixteen hex characters of SHA-256, printed in groups of four.
```
### M4d repeat-balance reading counted
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  40ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  56ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  32ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  99ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  91ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: a repeated reading (the change before it counts, at its earlier date): expected [ '2025-12-16', '2026-12-16', 13 ] to deeply equal [ '2025-12-13', '2026-12-13', 10 ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:349:84
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] fafb c85d d643 ff0d -> fafb c85d d643 ff0d; git diff --stat unchanged: True

### M-A0 retention by date alone
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  40ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  52ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  27ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  65ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  83ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [ [ 'instrument_expiry', …(2) ] ] to deeply equal [ …(3) ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:518:63
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] fafb c85d d643 ff0d -> fafb c85d d643 ff0d; git diff --stat unchanged: True

### M-A1 step reads the display-capped loader
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  44ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  52ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  27ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  79ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  84ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: expected [] to deeply equal [ …(2) ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:541:31
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlerts.ts sha256[:16] 31d1 dae7 fa11 e77f -> 31d1 dae7 fa11 e77f; git diff --stat unchanged: True

### M-A1b unit change treated as activity
$ integration loyaltyAlerts.test.ts
✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  43ms
 × app/api/v1/loyalty/loyaltyAlerts.test.ts >  47ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  30ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  93ms
 ✓ app/api/v1/loyalty/loyaltyAlerts.test.ts >  85ms
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
AssertionError: equal digits with a changed unit: expected [ '2025-12-16', '2026-12-16', 13 ] to deeply equal [ '2025-12-13', '2026-12-13', 10 ]
 ❯ app/api/v1/loyalty/loyaltyAlerts.test.ts:349:84
      Tests  1 failed | 4 passed (5)
restore: apps/web/lib/loyaltyAlertStore.ts sha256[:16] fafb c85d d643 ff0d -> fafb c85d d643 ff0d; git diff --stat unchanged: True

```
