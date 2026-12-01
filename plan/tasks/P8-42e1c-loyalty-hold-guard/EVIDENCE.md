# P8-42e1c-loyalty-hold-guard — EVIDENCE

Implementer evidence bundle. Captured 2026-12-01 on the main tree (no worktree), uncommitted, under `/bin/bash` from the repo root. Every acceptance command below was run plainly (not through `rtk`) and its output is quoted verbatim, except where a line is marked as elided and the reason is given.

## Summary, including what did not match

- Commands 1, 2, 3, 5, 6, 7, 8, 10 and 11 printed their Expected output.
- **Command 4 did NOT match its Expected column.** It printed `1 436`, not `0 436`. The 436 count is right (431 carried plus the 5 new). The one failure is `apps/web/app/api/v1/budget/yearEndMoves.test.ts` > "year-end snapshot writes once a day, and names a category whose month moved since yesterday". That test is calendar-dependent: it fails when run on the 1st of a month (today, Postgres `CURRENT_DATE` = `2026-12-01`), where `streak` comes back `{ days: 1, since: '2026-11-30', … }` instead of `days: 0`. Nothing it imports is in this diff (see the command 4 section). It is not fixed here because it is outside the eleven files of command 9.
- **Command 9 printed `FAIL figures: 1`.** The one flagged line is a SQL placeholder in production code, which the spec's note on command 9 says is read, not counted as a defect. The line is quoted in the command 9 section.
- The review of the resumed diff against D1 to D7 and the Non-goals found nothing to change; no file was edited in this session except this one.
- Palette note: both section files use `gray-*` text. The new sentence uses `text-amber-600`, the `uiux-promax` warning token (SKILL.md line 55, "Warning / pace"). It is a warning, not a row of the same hue family, so the two do not compete in one row.

## Review against the spec (resumed run)

- D1: `stayCancelled` in `apps/web/lib/loyaltyBookingRead.ts` runs after the no-code and no-dates branches and before attribution and the not-mine list; it applies only to `hotel_booked`, matches program and code and `state = 'cancelled'`, and the outcome stores no booking, reason or stay.
- D2: `reviveOnly` in `apps/web/lib/loyaltyFlightRead.ts` runs after the standing check and the empty whole-code cancellation branch, before attribution; it requires stored rows, at least one listed leg, every listed leg cancelled, and a mail (not by hand) plan that changes nothing.
- D3: both `resolveBooking` and `resolveFlight` now pass `false` for `byHand`; request, response, locking and error behaviour are untouched.
- D4: both loaders compute `codeCancelled` with `coalesce(… AND EXISTS (…), false)` in the queue query (no JOIN), so every item carries a real boolean; the flight one matches on the listed legs' date, carrier and number.
- D5: each section has one sentence, one string literal on one line, shown only for `item.codeCancelled === true`; the buttons are unchanged.
- D6: the two carried tests changed exactly as command 8 shows.
- Non-goals: command 10 shows the domain, migrations, db, routes, scheduler, reader, board, page, scripts, lockfiles and configs untouched; command 9 shows the file scope is exactly the eleven.

## No migration was needed (I3 (a))

T42e1c-I3 case (a), `ZQ42EPL01`, a stay cancelled by a mail: `place` answered 200 `{ id, state: 'placed_by_hand' }`, and the hotel read row was read back as `{ state: 'placed_by_hand', booking: null, membership_id: <the chosen membership mB>, stay_id: null, today: true }`. The existing CHECKs on `loyalty_inbox_booking_reads` accepted that row (the update did not raise), so a resolved-by-hand row with no stay needs no schema change. `migrations/` and `db/` are byte-identical to HEAD (command 10).

## Mutation proofs M1 to M11

Each row was run with a helper script that copies the file to the scratchpad, applies one `perl` substitution, runs the named test file, copies the file back, and compares `shasum` of the file and the whole `git diff --stat` before and after. "diff" lines show the break (`<` original, `>` broken). The broken run lines are filtered from the vitest output (failing test name, the decisive assertion line, totals). M12 is the orchestrator's and was not run.

Mapping to the spec's rows:
- M1 hotel pass, pre-attribution rule removed: T42e1c-I1 fails.
- M2 hotel pass, rule applied to `hotel_cancelled` too: T42e1c-I1 fails on its controls (`[3, 1, 1]` against `[4, 1, 0]`: the control cancellation became stale).
- M3 hotel pass, rule applied to any existing stay: T42e1c-I1 fails on its controls (the booked-stay control became stale).
- M4 hotel place, by-hand lift restored: T42e1c-I3 fails (the cancelled stay row changed). The row text in the assertion line is elided because it holds database row ids.
- M5 flight pass, partial-cancel rule dropped: T42e1c-I2 fails ((b) is `pending`, not `stale`).
- M6 flight pass, rule ignores `complete` (the plan test replaced by `true`): T42e1c-I2 fails on `ctl-complete`.
- M7 flight place, by hand again: T42e1c-I4 fails ((a) gained a third row).
- M8 flight loader, any cancelled row of the code counts: T42e1c-I5 fails on "an unlisted leg cancelled (flip)".
- M9 hotel loader, true for a cancellation item: T42e1c-I5 fails on "a cancellation item".
- M10 hotel loader omits the key: T42e1c-I5 fails, `expected 'undefined' to be 'boolean'`.
- M11 stays section shows its sentence whatever the flag: T42e1c-U2 fails.

```
== M1 break applied to apps/web/lib/loyaltyBookingRead.ts: changed=yes
<       } else if (b.kind === 'hotel_booked' && await stayCancelled(client, c.programId, b.code)) {
>       } else if (false && b.kind === 'hotel_booked' && await stayCancelled(client, c.programId, b.code)) {
-- broken run:
     × T42e1c-I1: the hotel pass settles a booked mail for a cancelled stay as stale before attribution, and nothing else 42ms
 FAIL  app/api/v1/loyalty/loyaltyHoldGuard.test.ts > a held booking never silently revives a cancellation (P8-42e1c) > T42e1c-I1: the hotel pass settles a booked mail for a cancelled stay as stale before attribution, and nothing else
AssertionError: ZQ42EAB01: expected [ +0, 2, 1, +0 ] to deeply equal [ 3, +0, +0, +0 ]
 Test Files  1 failed (1)
      Tests  1 failed | 4 passed (5)
-- restore: shasum before=0a83d6e251ce7f520701c7f1abe91401e581283a after=0a83d6e251ce7f520701c7f1abe91401e581283a match=yes; diff --stat match=yes
-- restored run:
 Test Files  1 passed (1)
      Tests  5 passed (5)
== M2 break applied to apps/web/lib/loyaltyBookingRead.ts: changed=yes
<       } else if (b.kind === 'hotel_booked' && await stayCancelled(client, c.programId, b.code)) {
>       } else if (await stayCancelled(client, c.programId, b.code)) {
-- broken run:
     × T42e1c-I1: the hotel pass settles a booked mail for a cancelled stay as stale before attribution, and nothing else 85ms
 FAIL  app/api/v1/loyalty/loyaltyHoldGuard.test.ts > a held booking never silently revives a cancellation (P8-42e1c) > T42e1c-I1: the hotel pass settles a booked mail for a cancelled stay as stale before attribution, and nothing else
AssertionError: expected [ 3, 1, 1 ] to deeply equal [ 4, 1, +0 ]
 Test Files  1 failed (1)
      Tests  1 failed | 4 passed (5)
-- restore: shasum before=0a83d6e251ce7f520701c7f1abe91401e581283a after=0a83d6e251ce7f520701c7f1abe91401e581283a match=yes; diff --stat match=yes
-- restored run:
 Test Files  1 passed (1)
      Tests  5 passed (5)
== M3 break applied to apps/web/lib/loyaltyBookingRead.ts: changed=yes
<     `SELECT 1 FROM loyalty_stays WHERE program_id = $1 AND confirmation_code = $2 AND state = 'cancelled'`,
>     `SELECT 1 FROM loyalty_stays WHERE program_id = $1 AND confirmation_code = $2`,
-- broken run:
     × T42e1c-I1: the hotel pass settles a booked mail for a cancelled stay as stale before attribution, and nothing else 85ms
 FAIL  app/api/v1/loyalty/loyaltyHoldGuard.test.ts > a held booking never silently revives a cancellation (P8-42e1c) > T42e1c-I1: the hotel pass settles a booked mail for a cancelled stay as stale before attribution, and nothing else
AssertionError: expected [ 3, 1, 1 ] to deeply equal [ 4, 1, +0 ]
 Test Files  1 failed (1)
      Tests  1 failed | 4 passed (5)
-- restore: shasum before=0a83d6e251ce7f520701c7f1abe91401e581283a after=0a83d6e251ce7f520701c7f1abe91401e581283a match=yes; diff --stat match=yes
-- restored run:
 Test Files  1 passed (1)
      Tests  5 passed (5)
== M4 break applied to apps/web/lib/loyaltyBookingRead.ts: changed=yes
<       const applied = await applyBooking(client, item.programId, body.membershipId, item.booking, { receivedOn: item.receivedOn, key: item.key }, false);
>       const applied = await applyBooking(client, item.programId, body.membershipId, item.booking, { receivedOn: item.receivedOn, key: item.key }, true);
-- broken run:
     × T42e1c-I3: place on a held hotel booking never re-books a cancelled stay, resolves the item, and still does everything else 17ms
 FAIL  app/api/v1/loyalty/loyaltyHoldGuard.test.ts > a held booking never silently revives a cancellation (P8-42e1c) > T42e1c-I3: place on a held hotel booking never re-books a cancelled stay, resolves the item, and still does everything else
AssertionError: ZQ42EPL01: expected '<stay row text, elided>' to be '<stay row text, elided>' // Object.is equality
 Test Files  1 failed (1)
      Tests  1 failed | 4 passed (5)
-- restore: shasum before=0a83d6e251ce7f520701c7f1abe91401e581283a after=0a83d6e251ce7f520701c7f1abe91401e581283a match=yes; diff --stat match=yes
-- restored run:
 Test Files  1 passed (1)
      Tests  5 passed (5)
== M5 break applied to apps/web/lib/loyaltyFlightRead.ts: changed=yes
<       } else if (reviveOnly(existing, b, c.receivedOn)) {
>       } else if (false && reviveOnly(existing, b, c.receivedOn)) {
-- broken run:
     × T42e1c-I2: the flight pass settles a booked mail that can only revive as stale, wholly or partly cancelled, and holds one that would change anything else 24ms
 FAIL  app/api/v1/loyalty/loyaltyHoldGuard.test.ts > a held booking never silently revives a cancellation (P8-42e1c) > T42e1c-I2: the flight pass settles a booked mail that can only revive as stale, wholly or partly cancelled, and holds one that would change anything else
AssertionError: expected { state: 'pending', …(3) } to match object { state: 'stale', booking: null, …(2) }
 Test Files  1 failed (1)
      Tests  1 failed | 4 passed (5)
-- restore: shasum before=55b3f5de8560da87bdcd8c268d801e6e346d6831 after=55b3f5de8560da87bdcd8c268d801e6e346d6831 match=yes; diff --stat match=yes
-- restored run:
 Test Files  1 passed (1)
      Tests  5 passed (5)
== M6 break applied to apps/web/lib/loyaltyFlightRead.ts: changed=yes
<   return !planChanges(planFlight({ existing, incoming: b, receivedOn, byHand: false }));
>   return true;
-- broken run:
     × T42e1c-I2: the flight pass settles a booked mail that can only revive as stale, wholly or partly cancelled, and holds one that would change anything else 36ms
 FAIL  app/api/v1/loyalty/loyaltyHoldGuard.test.ts > a held booking never silently revives a cancellation (P8-42e1c) > T42e1c-I2: the flight pass settles a booked mail that can only revive as stale, wholly or partly cancelled, and holds one that would change anything else
AssertionError: ctl-complete: expected { state: 'stale', reason: null, …(2) } to match object { state: 'pending', …(1) }
 Test Files  1 failed (1)
      Tests  1 failed | 4 passed (5)
-- restore: shasum before=55b3f5de8560da87bdcd8c268d801e6e346d6831 after=55b3f5de8560da87bdcd8c268d801e6e346d6831 match=yes; diff --stat match=yes
-- restored run:
 Test Files  1 passed (1)
      Tests  5 passed (5)
== M7 break applied to apps/web/lib/loyaltyFlightRead.ts: changed=yes
<       const plan = planFlight({ existing, incoming: b, receivedOn: item.receivedOn, byHand: false });
>       const plan = planFlight({ existing, incoming: b, receivedOn: item.receivedOn, byHand: true });
-- broken run:
     × T42e1c-I4: place on a held flight booking never re-books a cancelled leg, and still rewrites, inserts and cancels the rest 17ms
 FAIL  app/api/v1/loyalty/loyaltyHoldGuard.test.ts > a held booking never silently revives a cancellation (P8-42e1c) > T42e1c-I4: place on a held flight booking never re-books a cancelled leg, and still rewrites, inserts and cancels the rest
AssertionError: expected [ …(3) ] to deeply equal [ …(2) ]
 Test Files  1 failed (1)
      Tests  1 failed | 4 passed (5)
-- restore: shasum before=55b3f5de8560da87bdcd8c268d801e6e346d6831 after=55b3f5de8560da87bdcd8c268d801e6e346d6831 match=yes; diff --stat match=yes
-- restored run:
 Test Files  1 passed (1)
      Tests  5 passed (5)
== M8 break applied to apps/web/lib/loyaltyFlightStore.ts: changed=yes
<                   WHERE s.program_id = r.program_id AND s.confirmation_code = r.booking ->> 'code' AND s.state = 'cancelled'
<                     AND s.flight_date = (l ->> 'flightDate')::date AND s.carrier = l ->> 'carrier'
<                     AND s.flight_number = l ->> 'flightNumber')), false) AS "codeCancelled"
>                   WHERE s.program_id = r.program_id AND s.confirmation_code = r.booking ->> 'code' AND s.state = 'cancelled')), false) AS "codeCancelled"
-- broken run:
     × T42e1c-I5: the loaders mark exactly a held booked item over a cancelled record it lists, always as a real boolean, read at load time 27ms
 FAIL  app/api/v1/loyalty/loyaltyHoldGuard.test.ts > a held booking never silently revives a cancellation (P8-42e1c) > T42e1c-I5: the loaders mark exactly a held booked item over a cancelled record it lists, always as a real boolean, read at load time
AssertionError: flight: an unlisted leg cancelled (flip): expected true to be false // Object.is equality
 Test Files  1 failed (1)
      Tests  1 failed | 4 passed (5)
-- restore: shasum before=fe8046e90facaa6ba1c9df7c7fd23c303dbf863a after=fe8046e90facaa6ba1c9df7c7fd23c303dbf863a match=yes; diff --stat match=yes
-- restored run:
 Test Files  1 passed (1)
      Tests  5 passed (5)
== M9 break applied to apps/web/lib/loyaltyBookingStore.ts: changed=yes
<             coalesce(r.booking ->> 'kind' = 'hotel_booked' AND EXISTS (
>             coalesce(r.booking ->> 'kind' IN ('hotel_booked', 'hotel_cancelled') AND EXISTS (
-- broken run:
     × T42e1c-I5: the loaders mark exactly a held booked item over a cancelled record it lists, always as a real boolean, read at load time 31ms
 FAIL  app/api/v1/loyalty/loyaltyHoldGuard.test.ts > a held booking never silently revives a cancellation (P8-42e1c) > T42e1c-I5: the loaders mark exactly a held booked item over a cancelled record it lists, always as a real boolean, read at load time
AssertionError: hotel: a cancellation item: expected true to be false // Object.is equality
 Test Files  1 failed (1)
      Tests  1 failed | 4 passed (5)
-- restore: shasum before=2a85380d73c045bc88fed4566f4448df6b6b3bec after=2a85380d73c045bc88fed4566f4448df6b6b3bec match=yes; diff --stat match=yes
-- restored run:
 Test Files  1 passed (1)
      Tests  5 passed (5)
== M10 break applied to apps/web/lib/loyaltyBookingStore.ts: changed=yes
<     queue: queue.rows.map(({ code, ...item }): LoyaltyBookingQueueItem => ({ ...item, maskedCode: maskMemberNumber(code) ?? LOYALTY_MASK_BULLETS })),
>     queue: queue.rows.map(({ code, codeCancelled: _omitted, ...item }): LoyaltyBookingQueueItem => ({ ...item, maskedCode: maskMemberNumber(code) ?? LOYALTY_MASK_BULLETS })),
-- broken run:
     × T42e1c-I5: the loaders mark exactly a held booked item over a cancelled record it lists, always as a real boolean, read at load time 26ms
 FAIL  app/api/v1/loyalty/loyaltyHoldGuard.test.ts > a held booking never silently revives a cancellation (P8-42e1c) > T42e1c-I5: the loaders mark exactly a held booked item over a cancelled record it lists, always as a real boolean, read at load time
AssertionError: item 641: expected 'undefined' to be 'boolean' // Object.is equality
 Test Files  1 failed (1)
      Tests  1 failed | 4 passed (5)
-- restore: shasum before=2a85380d73c045bc88fed4566f4448df6b6b3bec after=2a85380d73c045bc88fed4566f4448df6b6b3bec match=yes; diff --stat match=yes
-- restored run:
 Test Files  1 passed (1)
      Tests  5 passed (5)
== M11 break applied to apps/web/components/LoyaltyStaysSection.tsx: changed=yes
<       {item.codeCancelled === true && <p className="text-xs text-amber-600">{'This stay was cancelled. Adding this booking will not bring it back.'}</p>}
>       {<p className="text-xs text-amber-600">{'This stay was cancelled. Adding this booking will not bring it back.'}</p>}
-- broken run:
     × T42e1c-U2: each section shows its fixed sentence only for codeCancelled true, never in the other section, and keeps its buttons 19ms
 FAIL  lib/loyaltyHoldGuardUi.test.ts > a held booking never silently revives a cancellation (P8-42e1c) > T42e1c-U2: each section shows its fixed sentence only for codeCancelled true, never in the other section, and keeps its buttons
AssertionError: expected [ 1, 1 ] to deeply equal [ +0, 1 ]
 Test Files  1 failed (1)
      Tests  1 failed | 1 passed (2)
-- restore: shasum before=986930516f3167112d57fd3950c2b5c4079bdcd6 after=986930516f3167112d57fd3950c2b5c4079bdcd6 match=yes; diff --stat match=yes
-- restored run:
 Test Files  1 passed (1)
      Tests  2 passed (2)
```

## Acceptance commands

Prerequisite re-checks before the gate runs: dataless count `0` (re-checked again immediately before commands 3 and 4, still `0`); `env | grep -cE '^(ANTHROPIC_|LOYALTY_IMAP_)'` printed `0`.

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
0 errors and 5 warnings, the T4 baseline ceiling; not above it.

### Command 5

```
 Test Files  1 passed (1)
      Tests  5 passed (5)
   Start at  12:40:57
   Duration  973ms (tests 44%, import 36%, transform 19%)

5
```

### Command 6

```

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  12:40:59
   Duration  404ms (transform 49%, import 41%, tests 9%, worker 1%)

2
```

### Command 7

```
apps/web/components/LoyaltyStaysSection.tsx:1:0:1:2
apps/web/components/LoyaltyFlightsSection.tsx:0:1:1:2
```
Comparison for the last field, `git show HEAD:<path> | grep -cE '(Not mine|Ignore)'`: `apps/web/components/LoyaltyStaysSection.tsx` 2 at HEAD, `apps/web/components/LoyaltyFlightsSection.tsx` 2 at HEAD. Both equal.

### Command 8 (the two carried test edits)

```
apps/web/app/api/v1/loyalty/loyaltyBookings.test.ts changed=4 removed_booked=1 added_cancelled=1
apps/web/app/api/v1/loyalty/loyaltyFlights.test.ts changed=4 removed_booked=1 added_cancelled=1
```
Before and after, from `git diff HEAD` on the two files:
```
apps/web/app/api/v1/loyalty/loyaltyBookings.test.ts
-    // Place is by hand, so it may re-book a cancelled stay of the same code (SPEC.md A5).
+    // Place never re-books a cancelled stay of the same code (P8-42e1c D3, D6): it stays cancelled.
-    expect((await db.query(`SELECT state FROM loyalty_stays WHERE confirmation_code = 'ZQ42ETP08'`)).rows).toEqual([{ state: 'booked' }]);
+    expect((await db.query(`SELECT state FROM loyalty_stays WHERE confirmation_code = 'ZQ42ETP08'`)).rows).toEqual([{ state: 'cancelled' }]);

apps/web/app/api/v1/loyalty/loyaltyFlights.test.ts
-    // Place is by hand, so it re-books a cancelled leg of the same identity.
+    // Place never re-books a cancelled leg of the same identity (P8-42e1c D3, D6): it stays cancelled.
-    expect((await db.query(`SELECT state FROM loyalty_segments WHERE confirmation_code = 'ZQ42ETP08'`)).rows).toEqual([{ state: 'booked' }]);
+    expect((await db.query(`SELECT state FROM loyalty_segments WHERE confirmation_code = 'ZQ42ETP08'`)).rows).toEqual([{ state: 'cancelled' }]);
```

### Command 9

```
OK scope
FAIL figures: 1
OK no clock calls
```
The one flagged line, printed by re-running the figure pipeline with `grep -nE` instead of `grep -cE`. It is a SQL placeholder pair (`$1`, `$2`) in `stayCancelled`, `apps/web/lib/loyaltyBookingRead.ts`, written in the parameterised style of every other query in that file; it is not a figure:
```
25:+    `SELECT 1 FROM loyalty_stays WHERE program_id = $1 AND confirmation_code = $2 AND state = 'cancelled'`,
```
Neither new test file contains `$` followed by a digit.

### Command 10

```
OK untouched
0
```

### Command 3

```
 Test Files  125 passed (125)
      Tests  1487 passed (1487)
   Start at  12:41:22
   Duration  8.78s (tests 63%, import 25%, transform 11%, worker 1%)

    Isolate  125 workers spawned · ~163ms startup each (spawn + environment, per file)
             at least ~2.75s faster with isolate: false — reuses workers across files instead of one per file
```

### Command 4 — DID NOT MATCH (`1 436`, expected `0 436`)

The run prints many lines of test-time logging; the last lines, verbatim (piped through `tail -5`):
```
{"time":"2026-12-01T20:42:30.596Z","level":"error","scope":"auth","message":"auth handler threw","path":"/api/v1/auth/login/options","error":"relation \"webauthn_credentials\" does not exist"}
{"time":"2026-12-01T20:42:30.596Z","level":"error","scope":"auth","message":"auth handler threw","path":"/api/v1/auth/login/options","error":"relation \"webauthn_credentials\" does not exist"}
{"time":"2026-12-01T20:42:30.597Z","level":"error","scope":"auth","message":"auth handler threw","error":"relation \"webauthn_credentials\" does not exist"}
JSON report written to /var/folders/qh/lg29sc8x2xzd3z935xj3kb6h0000gn/T/tmp.OQRoRjeFQC
1 436
```
(The `webauthn_credentials` lines are logging from a carried auth test, not a failure.)

The one failing assertion, read from the JSON report:
```
/Users/andreianpilogov/Documents/b8/app/apps/web/app/api/v1/budget/yearEndMoves.test.ts | year-end snapshot writes once a day, and names a category whose month moved since yesterday | failed | AssertionError: expected { days: 1, since: '2026-11-30', …(2) } to match object { Object (days, sinceTracking, ...) }
```
That file alone, re-run:
```
     × writes once a day, and names a category whose month moved since yesterday 61ms
AssertionError: expected { days: 1, since: '2026-11-30', …(2) } to match object { Object (days, sinceTracking, ...) }
      Tests  1 failed | 3 passed (4)
```
`psql postgresql://localhost/b8_p42a_throwaway -Atc "select current_date"` printed `2026-12-01`. The test seeds yesterday's snapshot as `CURRENT_DATE - 1` and already special-cases the 1st of the month for its `move` assertions, but not for its `streak` assertion, which is what fails today. Its imports are `lib/db`, `lib/logger`, `lib/yearEndRead`, `lib/domain/yearEndMoves` (through `lib/yearEndSnapshots`); `git diff --quiet HEAD -- apps/web/lib/yearEndSnapshots.ts apps/web/lib/yearEndRead.ts apps/web/lib/domain/yearEndMoves.ts apps/web/app/api/v1/budget apps/web/lib/db.ts apps/web/lib/logger.ts` exits 0 (printed `yearEnd surface untouched`), and none of those files mention loyalty. The failure is therefore a calendar-date failure of a carried test outside this task's scope, not a regression from this diff. It was not re-run on a non-first day and not run against a clean HEAD tree; the orchestrator may want to do either before adjudicating.

### Command 11 (after command 4)

```
0,0,0,0,0
```
