# EVIDENCE — P8-42e2-loyalty-redemptions

Implementer evidence for the frozen SPEC (amendments A0 to A2 and the owner's decisions applied). Every
acceptance command was run from the repo root under macOS `/bin/bash`, in the spec's run order (1, 2, 5 to 13,
then 3 and 4, then 15, then 14, then 15 again), against `postgresql://localhost/b8_p42a_throwaway`, with the
four `ANTHROPIC_*` variables unset. The dataless check (`find . -flags +dataless | wc -l`) printed `2` before the
full suites; both are iCloud conflict copies of the git index (`.git/index 22`, `.git/index 23`), not source.
Outputs are the commands' own lines; in command 4 the structured log lines tests print (`{"time": …}`), the
`JSON report written to …` path, node deprecation warnings, and carried tests' diagnostic chatter (lock-wait
observations and re-identification dumps of fabricated rows) are trimmed. Nothing here is from the owner's
ledger; every price is a fabricated repeated digit.

## Verdict against the Expected column

| # | Matches Expected? | Note |
|---|---|---|
| 1 | yes | `exit=0` |
| 2 | yes | `exit=0`, 0 errors, 5 warnings, all five in files this task did not touch (`app/login/page.tsx`, `lib/domain/digest.ts`, two gifts tests, `scripts/seed-demo.mjs`) |
| 3 | **NO** | `Tests  2 failed \| 1490 passed (1492)`: T42e1-U15 and T42e1b-U14, the page pin. See "Spec conflicts" (1) |
| 4 | **NO** | `5 445 1` on `dom=01`, expected `0 445 1`: five carried route-count pins. See "Spec conflicts" (2) |
| 5 | yes | `Tests  9 passed (9)` then `9` |
| 6 | yes | `Tests  2 passed (2)` then `2` |
| 7 | yes | `Tests  2 passed (2)` then `2` |
| 8 | yes | `Tests  1 passed (1)` then `1` |
| 9 | yes | `Tests  9 passed (9)` |
| 10 | yes | R is 13, R+3 is 16; the reader tests print `removed_outside_allowlist=0` with 2 and 4 added lines carrying the new key |
| 11 | **NO** | six `OK` lines and `FAIL clock calls: 1`. See "Spec conflicts" (3) |
| 12 | yes | all four lines as expected |
| 13 | yes | `exit=0`, `1`, `1`, `0` |
| 14 | yes | `t t down=0 f f up=0 t t t` |
| 15 | yes | `0,0,0,0,0,0,0` after command 4 and again after command 14 |

## Spec conflicts (reported, not worked around)

1. **The page pin (command 3).** `lib/loyaltyBookingUi.test.ts` (T42e1-U15, line 117) and
   `lib/loyaltyFlightUi.test.ts` (T42e1b-U14, line 165) both assert
   `expect(page).toMatch(/<TravelBoard overview=\{overview\} bookings=\{bookings\} flights=\{flights\} \/>/)`.
   The spec requires `app/travel/page.tsx` to load and pass the two new payloads, so the mount now reads
   `<TravelBoard overview={overview} bookings={bookings} flights={flights} redemptions={redemptions} elite={elite} />`.
   Command 12 requires both test files to be byte-identical and the spec's cross-cutting note says a failure in
   either "is a G2 amendment, never a silent test edit", so neither test was edited and the page was not bent
   to dodge the regex. The amendment needed: in each of the two lines, extend the pinned mount to include
   ` redemptions=\{redemptions\} elite=\{elite\}` (and allow those two files in command 12's list).
2. **The route-count pins (command 4).** Five carried integration tests pin the number of files under
   `app/api/v1/loyalty` at 20: `loyalty.test.ts:506` (T42a-C10), `loyaltyCard.test.ts:603` (T42b-I10),
   `loyaltyEarn.test.ts:591` (T42b2-I9), `loyaltyInbox.test.ts:887` (T42c1-I10) and `loyaltyRead.test.ts:996`
   (T42c2-I12). This task adds the four route files the spec names, so each now sees 24. 42e1 and 42e1b moved
   these same five pins (16 to 18, 18 to 20) by amendment; this spec does not list them, and none of the five
   files is in command 11's scope, so they were not edited. The amendment needed: `toHaveLength(20)` to
   `toHaveLength(24)` in exactly those five lines (the sixth `toHaveLength(20)` in `loyaltyInbox.test.ts:719`
   counts unknown senders and must not move), with the five files added to command 11's allowed list.
3. **The clock scan counts a mandated test line (command 11).** The single hit is the pin command 10 requires:
   `+    expect(surface).toContain(\`console.log('OK H1-H19');\`);` in `apps/web/lib/loyalty.test.ts`. The scan
   means to skip test files with `grep -vE '[.]test[.]'`, but under `git diff -U0` that filter runs on the
   added line's text, not its file name, so the line from a test file is kept. No `console.` (and no clock or
   float call) exists in any added non-test line: the scan below, filtered by file instead, finds none. The
   amendment needed: filter by path (for example `git diff -U0 HEAD -- … ':!*.test.ts'`), or let the
   orchestrator clear this one line as it clears placeholder lines in the figure scan.

```
$ git diff -U0 HEAD -- apps/web/lib apps/web/components apps/web/app packages ':!*.test.ts' | grep -E '^[+][^+]' | grep -cE "$CLK"
0
```

## Acceptance commands, final run

**#1**
```
exit=0
```

**#2** (the spec command, then a listing of the five warnings appended for this file)
```
exit=0

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.

---warnings:
  112:7  warning  Do not use `window.location.assign()` to navigate to internal Next.js pages. Use `redirect()` in the render phase, or `useRouter().push()` in Client Components' event handlers instead. See: https://nextjs.org/docs/messages/no-location-assign-relative-destination  @next/next/no-location-assign-relative-destination
  202:7  warning  'GREEN_SOFT' is assigned a value but never used. Allowed unused vars must match /^_/u  @typescript-eslint/no-unused-vars
  204:7  warning  'RED_SOFT' is assigned a value but never used. Allowed unused vars must match /^_/u    @typescript-eslint/no-unused-vars
  1:1  warning  Unused eslint-disable directive (no problems were reported from 'no-restricted-globals')
  457:17  warning  'pid' is assigned a value but never used. Allowed unused elements of array destructuring must match /^_/u  @typescript-eslint/no-unused-vars
✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.
```

**#5 to #13**
```
#5

 Test Files  1 passed (1)
      Tests  9 passed (9)
   Start at  18:02:52
   Duration  1.27s (tests 53%, import 28%, transform 19%)

9
#6

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  18:02:54
   Duration  486ms (transform 42%, import 34%, tests 24%, worker 1%)

2
#7

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  18:02:55
   Duration  274ms (transform 44%, import 35%, tests 19%, worker 1%)

2
#8

 Test Files  1 passed (1)
      Tests  1 passed (1)
   Start at  18:02:55
   Duration  217ms (transform 58%, import 37%, tests 3%, worker 2%)

1
#9

 Test Files  1 passed (1)
      Tests  9 passed (9)
   Start at  18:02:56
   Duration  286ms (transform 47%, import 31%, tests 20%, worker 1%)

#10
apps/web/lib/loyalty.test.ts changed=6 removed_h18=1 added_h19=1 added_routes=4
packages/contracts/loyalty.test.ts changed=2 removed_13=1 added_16=1
apps/web/lib/giftSurfaceRegistry.ts changed=4 added_routes=4 added_class=4
apps/web/lib/loyaltyFlightContract.test.ts removed_outside=0 added_names=3 removed_names=13 readded_names=16
apps/web/lib/loyaltyBookingReader.test.ts removed_outside_allowlist=0 added_with_new_key=2
apps/web/lib/loyaltyFlightReader.test.ts removed_outside_allowlist=0 added_with_new_key=4
#11
OK scope
OK one migration
OK no figures
FAIL clock calls: 1
OK no ledger
OK no price in logs
OK models faked
#12
OK reader region identical
OK reader removals allowed
exit=0
existing-migrations-exit=0
#13
exit=0
1
1
0
```

**#3** (the spec command prints only npm's failure tail, because `npm test` exits 1; the second block is `npx vitest run` in `apps/web`, filtered to the failure and summary lines, to name the two failures)
```
#3

npm error Lifecycle script `test` failed with error:
npm error code 1
npm error path /Users/andreianpilogov/Documents/b8/app/apps/web
npm error workspace @b8/web@0.1.0
npm error location /Users/andreianpilogov/Documents/b8/app/apps/web
npm error command failed
npm error command sh -c vitest run
```
```
 FAIL  lib/loyaltyBookingUi.test.ts > the Hotel stays section (P8-42e1) > T42e1-U15: the board renders without bookings and shows the section only with them, the masked code and never the code
 FAIL  lib/loyaltyFlightUi.test.ts > the Flights section (P8-42e1b) > T42e1b-U14: the board renders without flights, shows the section after Hotel stays only with something in it, and never the code
 Test Files  2 failed | 126 passed (128)
      Tests  2 failed | 1490 passed (1492)
```
Both fail on the same assertion: `expected 'export const dynamic = \'force-dynami…' to match /<TravelBoard overview=\{overview\} b…/`.

**#4, then #15, then #14, then #15 again**
```
#4
5 445 1
dom=01
#15
0,0,0,0,0,0,0
#14
t
t
down=0
f
f
up=0
t
t
t
#15 again
0,0,0,0,0,0,0
```

The failures behind `5 445 1`, read from the JSON report (file, title, first line of the failure):
```
app/api/v1/budget/yearEndMoves.test.ts | writes once a day, and names a category whose month moved since yesterday | (the known dom=01 failure)
app/api/v1/loyalty/loyalty.test.ts | T42a-C10: … | AssertionError: expected [ Array(24) ] to have a length of 20 but got 24
app/api/v1/loyalty/loyaltyCard.test.ts | T42b-I10: … | AssertionError: expected [ 'route.ts', …(23) ] to have a length of 20 but got 24
app/api/v1/loyalty/loyaltyEarn.test.ts | T42b2-I9: … | AssertionError: expected [ 'route.ts', …(23) ] to have a length of 20 but got 24
app/api/v1/loyalty/loyaltyInbox.test.ts | T42c1-I10: … | AssertionError: expected [ Array(24) ] to have a length of 20 but got 24
app/api/v1/loyalty/loyaltyRead.test.ts | T42c2-I12: … | AssertionError: expected [ Array(24) ] to have a length of 20 but got 24
```

## The D3 mechanism, and award rows that existed before the migration

The contract guardian chose database triggers plus a backfill (`migrations/1793400000000_loyalty_redemptions.sql`).
`AFTER INSERT OR UPDATE` row triggers on `loyalty_stays` and `loyalty_segments`, guarded by
`WHEN (NEW.award IS TRUE)`, insert the booking's redemption with `ON CONFLICT DO NOTHING`, so every write path
(the typed routes, both mail passes, place on a held item, and raw SQL) leaves a redemption under every award
booking. The triggers are created before the backfill in the same transaction, and the backfill inserts a
redemption for every award stay and award flight booking already stored, regardless of state. Whether a
redemption is LISTED is never stored: `listedSql` in `lib/loyaltyRedemptionStore.ts` decides it at read time
(a stay whose award flag is exactly true and which is booked; a flight booking with an award leg and a booked
leg), so a flag flip or a cancellation changes the list on the next read and the row keeps its id, price and
link. T42e2-I1 is the proof: its stays and legs are inserted and flipped by raw SQL only, and M7 (both
triggers disabled) fails eight of the nine scenarios.

## Tables touched

- No read table changes: T42e2-I6 snapshots `loyalty_inbox_booking_reads` (whole rows) and counts
  `loyalty_inbox_flight_reads` before and after every redemption and target write and finds them equal, and
  command 15 shows the suite leaves no row behind.
- The migration alters no column of an existing table. It does attach its triggers to two existing tables,
  `loyalty_stays` and `loyalty_segments` (the D3 mechanism above); command 12's `existing-migrations-exit=0`
  shows no existing migration was edited, and command 14's last `t` shows the six sibling tables survive its
  `down`.

## The surface script (H19)

The surface script's environment (a running server with the demo data) was not available here: `H19` was
syntax-checked only (command 13's `node --check`, `exit=0`), not run.

## Reading done before writing code, and the palette

- `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md`: a dynamic route
  handler's `params` is a promise (`ctx: { params: Promise<{ id: string }> }`, awaited); the four new routes
  follow it and the existing loyalty routes' helper order (`callerOf` first).
- `.claude/skills/uiux-promax/SKILL.md`. The /travel loyalty components use `gray-*` with the `blue-600`
  primary button; both new sections follow `LoyaltyStaysSection.tsx`, the file they sit beside, and use no
  `slate-*`. One deliberate deviation: the skill formats currency through `Intl`, but D8 requires the stored
  canonical text shown as is (no rounding, grouping or locale) and command 11 forbids `Intl.`, so the
  sections render `$` plus the canonical text, or `—` for a null price. The deviation is stated in a comment
  at the top of `components/LoyaltyRedemptionsSection.tsx`.

## Sample route answers and payloads (fabricated data, repeated-digit prices)

Captured by a throwaway copy of the integration file's helpers with one scenario that printed these, run once
and deleted (it is not in the tree). The cash-rate proposal `2.20` is the fake model's `2.2`, padded.
```
PATCH /api/v1/loyalty/redemptions/[id] {cashPrice, instrumentId}
{
  "success": true,
  "data": {
    "kind": "stay",
    "id": 4012,
    "membershipId": 612,
    "programId": 38987,
    "maskedCode": "••••LE01",
    "cashPrice": "11.11",
    "cashPriceSource": "typed",
    "instrumentId": 317,
    "eligibleInstrumentIds": [],
    "property": null,
    "checkIn": "2026-04-11",
    "checkOut": "2026-04-13"
  }
}

PATCH refused (three decimals)
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "cashPrice: a cash price is a positive amount with exactly two decimals and at most six integer digits"
  }
}

POST /api/v1/loyalty/redemptions/[id]/screenshot (fake model answer)
{
  "success": true,
  "data": {
    "outcome": "read",
    "errorCode": null,
    "cashPrice": "2.20"
  }
}

POST /api/v1/loyalty/redemptions/[id]/screenshot (no key)
{
  "success": true,
  "data": {
    "outcome": "disabled",
    "errorCode": null,
    "cashPrice": null
  }
}

POST /api/v1/loyalty/redemptions/[id]/screenshot/confirm
{
  "success": true,
  "data": {
    "kind": "stay",
    "id": 4012,
    "membershipId": 612,
    "programId": 38987,
    "maskedCode": "••••LE01",
    "cashPrice": "22.22",
    "cashPriceSource": "screenshot",
    "instrumentId": 317,
    "eligibleInstrumentIds": [],
    "property": null,
    "checkIn": "2026-04-11",
    "checkOut": "2026-04-13"
  }
}

PUT /api/v1/loyalty/elite-targets/[id]
{
  "success": true,
  "data": {
    "membershipId": 612,
    "nights": 20
  }
}

PUT refused (airline membership)
{
  "success": false,
  "error": {
    "code": "INVALID_INPUT",
    "message": "An elite target can only be set on a hotel membership."
  }
}

loadRedemptions()
{
  "redemptions": [
    {
      "kind": "stay",
      "id": 4012,
      "membershipId": 612,
      "programId": 38987,
      "maskedCode": "••••LE01",
      "cashPrice": "22.22",
      "cashPriceSource": "screenshot",
      "instrumentId": 317,
      "eligibleInstrumentIds": [],
      "property": null,
      "checkIn": "2026-04-11",
      "checkOut": "2026-04-13"
    },
    {
      "kind": "flight",
      "id": 4013,
      "membershipId": 613,
      "programId": 38988,
      "maskedCode": "••••LE02",
      "cashPrice": null,
      "cashPriceSource": null,
      "instrumentId": null,
      "eligibleInstrumentIds": [],
      "flightDate": "2026-04-01",
      "origin": "JFK",
      "destination": "LHR"
    }
  ],
  "hasMore": false
}

loadElite()
{
  "progress": [
    {
      "membershipId": 612,
      "targetNights": 20,
      "nightsThisYear": 2
    }
  ]
}
```

## Mutation proof

Each row: one exact-string break, the named check, then the file written back from the bytes read before the
break and compared by `shasum -a 256` (`IDENTICAL` below). `git diff --stat` was captured before and after the
whole run and was identical (`cmp` of the two captures exits 0, and the stat taken after the M15b, M17a and M7 reruns still matches). Commands: `I` is command 5's integration file; `U5`, `RD` are
commands 8 and 7; `BR` is the carried `app/api/v1/loyalty/loyaltyBookingRead.test.ts`; `CT` is the carried
unit tests `lib/loyaltyBookingContract.test.ts`, `lib/loyaltyFlightContract.test.ts` and
`lib/loyaltyBookingReader.test.ts`; `C12` is command 12. M16 is the orchestrator's and was not run here.

| M | Break | Caught by |
|---|---|---|
| M1 | award null counts | I1 |
| M2 | award false counts | I1, I2 |
| M3 | one entry per leg | I1 and two more |
| M4 | a cancelled stay listed | I1 and four more |
| M5 | a current-year bound on the list | I1 |
| M6 | read MAX rows, so `hasMore` never set | I1 |
| M7 | the derivation held only by application code (both D3 triggers disabled in the throwaway DB) | I1 to I8 |
| M8 | a three-decimal proposal truncated to two | U5; I7 and one more |
| M9 | any currency accepted | U5; I7 and one more |
| M10 | a mail price overwrites a set price | I7 |
| M11a | confirm records `typed` | I3, I5, I8 |
| M11b | the read route writes the proposal | I8 |
| M12a | auto-link with exactly one eligible | I4 |
| M12b to M12f | drop the used_on, expiry, issued, kind or membership rule (one run each) | I4 each |
| M13a | price committed before the link | I4 |
| M13b | drop the one-listed-redemption-per-instrument guard | I4 |
| M13c | unlink clears every used_on of the membership | I4 |
| M14a | an earlier-year target shown | I9 |
| M14b | nights counted by another rule | I9 |
| M14c | an airline membership accepted | I9 |
| M15a | a kept sentence of `BOOKING_SYSTEM_PROMPT` changed | U4 and C12 (`FAIL reader removals outside the allowlist: 1`) |
| M15b | the balance screenshot prompt edited | C12 only (`FAIL reader region`, and the removal line); U4 passes, see below |
| M17a | the new reader ignores the injected client and builds its own | U3 |
| M18 | a byte changed in `lib/domain/loyaltyBooking.ts` | C12 (`exit=1`) |
| M19 | the held booking object carries the price | I7 and the carried T42e1-I7; CT and C12 pass, see below |
| M20 | a target write changes the award flag | I6 (and I5) |

Where a row did not match the spec's "Caught by" wording, exactly:

- **M15b**: the spec expects U4 and command 12 to fail. U4 pins the hotel and flight prompts, not 42d's
  balance screenshot prompt, so only command 12 fails (region hash and removal allowlist). The break is
  caught; U4 is not the test that catches it.
- **M19**: the spec expects the carried 42e1 and 42e1b contract tests and command 12 to fail. Neither does:
  the carried contract unit tests do not pin the held object's keys, and command 12's byte-identical list does
  not include `lib/loyaltyBookingRead.ts`. The break is caught by T42e2-I7 (which asserts the held object's
  exact keys) and by the carried integration test T42e1-I7 in `loyaltyBookingRead.test.ts`.
- **M7**: there is no application-side derivation to narrow (the mechanism is the guardian's triggers), so the
  break is the triggers disabled with `ALTER TABLE … DISABLE TRIGGER`, restored with `ENABLE TRIGGER` and
  checked in `pg_trigger` (`tgenabled = O` for all four triggers afterwards). Every scenario that needs a
  redemption fails, I1 included; I9 (elite only) passes.
- **First M17a run, disclosed**: before the fix below, the reader test's SDK subclass only counted clients, so
  under M17a the client the mutation built may have attempted one request to the default API host, carrying the
  test's fabricated key canary and fabricated image bytes (no household data and no real key). Both test SDK
  subclasses (the reader test and the integration file) now pass a `fetch` that throws, so a client built by
  mistake cannot open a socket; the M17a rerun below shows the test failing in 35 ms with no request.
- The runs of M1 to M15a and M18 to M20 used the integration file before that `fetch` line was added; the
  addition changes no assertion, and command 5's final run (above) is with it.

Full runner output, first pass (M15b and M17a there were not applied: their anchors matched twice, so they
were re-anchored and rerun below):
```
### M1 — count award null as an award
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: 78a1c17036ea96cf5b59cbfb7f5eb79fa6dfe38dd30d6fdd3eedc12ca06fa409
-- I under the mutation:
     × T42e2-I1: the listed set is the award, booked bookings of every year, one per flight booking, newest first, stable ids, capped at the newest hundred 44ms
      Tests  1 failed | 8 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M2 — count award false as an award
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: 1be3002d7505a07ab6a2f2f513bd237fa58d9d2fa921ee8e017fffce88c6c761
-- I under the mutation:
     × T42e2-I1: the listed set is the award, booked bookings of every year, one per flight booking, newest first, stable ids, capped at the newest hundred 39ms
     × T42e2-I8: the cash-rate read refuses before it reads, proposes a cleaned price and writes nothing; the confirm stores source screenshot 15ms
      Tests  2 failed | 7 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M3 — one redemption per leg (drop the LIMIT 1 of the entry read)
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: ce10307bff37cc3404383a4cb6243d88006cbeee2e5fc2fe9310930887ec5a1e
-- I under the mutation:
     × T42e2-I1: the listed set is the award, booked bookings of every year, one per flight booking, newest first, stable ids, capped at the newest hundred 36ms
     × T42e2-I2: the typed routes, a placed hold and the mail passes all list an award booking, and a cancellation unlists it 81ms
     × T42e2-I7: a printed USD price fills an empty price on an applied award booking only, padded, never rounded, never over another price 225ms
      Tests  3 failed | 6 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M4 — list a cancelled stay
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: 420ae67d660055f9b51d9317bd8156f3d251ed9e50ca780573b8ffe0752df8da
-- I under the mutation:
     × T42e2-I1: the listed set is the award, booked bookings of every year, one per flight booking, newest first, stable ids, capped at the newest hundred 28ms
     × T42e2-I2: the typed routes, a placed hold and the mail passes all list an award booking, and a cancellation unlists it 17ms
     × T42e2-I3: a typed price is stored exactly as sent with source typed, every non-canonical spelling is refused, and nothing leaks 30ms
     × T42e2-I4: an instrument is linked only by a tap, only when eligible by all six rules, all or nothing, once under concurrency 66ms
     × T42e2-I7: a printed USD price fills an empty price on an applied award booking only, padded, never rounded, never over another price 105ms
      Tests  5 failed | 4 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M5 — a year bound on the list
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: d8672d87bbfb5f7df147312f8a9741d75f5f4643110ef8f1acce0ad5a8daee5c
-- I under the mutation:
     × T42e2-I1: the listed set is the award, booked bookings of every year, one per flight booking, newest first, stable ids, capped at the newest hundred 33ms
      Tests  1 failed | 8 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M6 — read one row fewer, so hasMore is never set
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: 7f2d8778070b4465f056ae75856890cba1e319cb0866e1d47ecdf6eb72477b06
-- I under the mutation:
     × T42e2-I1: the listed set is the award, booked bookings of every year, one per flight booking, newest first, stable ids, capped at the newest hundred 44ms
      Tests  1 failed | 8 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M8 — round a three-decimal proposal instead of dropping it
file: apps/web/lib/domain/loyaltyRedemptionPrice.ts  sha256 before: 520a84a75c8b8c5c7285e3f922f2697bc358b9767f8ad680b98aa0615fbdef4b
mutated sha256: 543c54961888a1ec03d730df3ebae426919142a80e7fae1a71b92a3a1fd5d00f
-- U5 under the mutation:
     × T42e2-U5: pads to two decimals and otherwise keeps the digits; refuses every spelling it would have to round, convert or guess 4ms
      Tests  1 failed (1)
-- I under the mutation:
     × T42e2-I7: a printed USD price fills an empty price on an applied award booking only, padded, never rounded, never over another price 58ms
     × T42e2-I8: the cash-rate read refuses before it reads, proposes a cleaned price and writes nothing; the confirm stores source screenshot 20ms
      Tests  2 failed | 7 passed (9)
restored sha256: 520a84a75c8b8c5c7285e3f922f2697bc358b9767f8ad680b98aa0615fbdef4b  IDENTICAL
### M9 — accept any currency in cleanPrintedPrice
file: apps/web/lib/domain/loyaltyRedemptionPrice.ts  sha256 before: 520a84a75c8b8c5c7285e3f922f2697bc358b9767f8ad680b98aa0615fbdef4b
mutated sha256: 8fe148911a292f0807f826b9a7b33ed025e30c34a5ff7a16ffa0ae0754fdf136
-- U5 under the mutation:
     × T42e2-U5: pads to two decimals and otherwise keeps the digits; refuses every spelling it would have to round, convert or guess 5ms
      Tests  1 failed (1)
-- I under the mutation:
     × T42e2-I7: a printed USD price fills an empty price on an applied award booking only, padded, never rounded, never over another price 63ms
     × T42e2-I8: the cash-rate read refuses before it reads, proposes a cleaned price and writes nothing; the confirm stores source screenshot 21ms
      Tests  2 failed | 7 passed (9)
restored sha256: 520a84a75c8b8c5c7285e3f922f2697bc358b9767f8ad680b98aa0615fbdef4b  IDENTICAL
### M10 — a mail price overwrites an existing price
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: 79ccea2a07ae46c5375d2052c05dfa5f3676e27711a65192e981e7f4cb6e45cb
-- I under the mutation:
     × T42e2-I7: a printed USD price fills an empty price on an applied award booking only, padded, never rounded, never over another price 99ms
      Tests  1 failed | 8 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M11a — confirm records source typed
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: a1f1ef11d86af8993b1f2ff4d30427bd852a9661179ef2b0550cdcb7da432921
-- I under the mutation:
     × T42e2-I3: a typed price is stored exactly as sent with source typed, every non-canonical spelling is refused, and nothing leaks 21ms
     × T42e2-I7: a printed USD price fills an empty price on an applied award booking only, padded, never rounded, never over another price 90ms
     × T42e2-I8: the cash-rate read refuses before it reads, proposes a cleaned price and writes nothing; the confirm stores source screenshot 24ms
      Tests  3 failed | 6 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M11b — the read route writes the proposed price
file: apps/web/app/api/v1/loyalty/redemptions/[id]/screenshot/route.ts  sha256 before: 53623c08ec579206111a26f794f104d2429c6ce021c7587a92394618a353fdb7
mutated sha256: 158af478edc7f35e5bc3cebeaa9d9a07bf8f288958969476c63a939fa2b734f5
-- I under the mutation:
     × T42e2-I8: the cash-rate read refuses before it reads, proposes a cleaned price and writes nothing; the confirm stores source screenshot 28ms
      Tests  1 failed | 8 passed (9)
restored sha256: 53623c08ec579206111a26f794f104d2429c6ce021c7587a92394618a353fdb7  IDENTICAL
### M12a — link automatically when exactly one instrument is eligible
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: d7854c986e927d3e13253423c1d7266dd36c9f9fa2175dcc04eba2b4cfbcd7a3
-- I under the mutation:
     × T42e2-I4: an instrument is linked only by a tap, only when eligible by all six rules, all or nothing, once under concurrency 25ms
      Tests  1 failed | 8 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M12b — drop the used_on rule
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: b84250e72aa75ce5a4b8f4dea153675ad505d33c06baa07cf0f5509fad7381b8
-- I under the mutation:
     × T42e2-I4: an instrument is linked only by a tap, only when eligible by all six rules, all or nothing, once under concurrency 17ms
      Tests  1 failed | 8 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M12c — drop the expiry rule
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: 3b49b474b30bd72f3d5b789451d9e111ba59dea7e9cc7364f58de88d03928642
-- I under the mutation:
     × T42e2-I4: an instrument is linked only by a tap, only when eligible by all six rules, all or nothing, once under concurrency 17ms
      Tests  1 failed | 8 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M12d — drop the issued rule
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: f4b76069d2730b70a7a2f349fcd4568ebea39477a30c64f7cc5c221fde8144b3
-- I under the mutation:
     × T42e2-I4: an instrument is linked only by a tap, only when eligible by all six rules, all or nothing, once under concurrency 24ms
      Tests  1 failed | 8 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M12e — drop the kind rule
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: 189c1308012bdf9afe3500e5f5a7608d509b1e3762052eba3064f9aed0a8b797
-- I under the mutation:
     × T42e2-I4: an instrument is linked only by a tap, only when eligible by all six rules, all or nothing, once under concurrency 16ms
      Tests  1 failed | 8 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M12f — drop the same-membership rule
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: c0f91ada51333223fd24c2924496bb56cabc4e006a775a2c149bfaf96a647b97
-- I under the mutation:
     × T42e2-I4: an instrument is linked only by a tap, only when eligible by all six rules, all or nothing, once under concurrency 16ms
      Tests  1 failed | 8 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M13a — commit the price before the link (non-atomic)
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: e69e9ff57835d1b904c8186caffe5c116ae85572b135d96bf027743c293bb64c
-- I under the mutation:
     × T42e2-I4: an instrument is linked only by a tap, only when eligible by all six rules, all or nothing, once under concurrency 39ms
      Tests  1 failed | 8 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M13b — drop the one-listed-redemption-per-instrument guard
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: f8a54e6db5d3d3d892aa13d7304272b03c5d5f47b56525af867419ab3b90b194
-- I under the mutation:
     × T42e2-I4: an instrument is linked only by a tap, only when eligible by all six rules, all or nothing, once under concurrency 75ms
      Tests  1 failed | 8 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M13c — unlink clears every used_on of the membership
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: a7613e6ce0a9f525d80d5efdc886d6f287c8907153d2dec841b504466c5eb0cb
-- I under the mutation:
     × T42e2-I4: an instrument is linked only by a tap, only when eligible by all six rules, all or nothing, once under concurrency 67ms
      Tests  1 failed | 8 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M14a — show an earlier-year target as progress
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: 1fd5b05e4fa1da228592117d0f0a8bb05b94f02e49957088707f4ebe108d58b5
-- I under the mutation:
     × T42e2-I9: a typed hotel target shows against 42e1's counted nights this year, lapses in a later year, and is refused for anything else 24ms
      Tests  1 failed | 8 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M14b — count nights by another rule than 42e1 (every booked stay)
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: c0592bb95df8f0fb2373e9c8ff848dcd649e18ff821fb360c3a7968660d445c9
-- I under the mutation:
     × T42e2-I9: a typed hotel target shows against 42e1's counted nights this year, lapses in a later year, and is refused for anything else 15ms
      Tests  1 failed | 8 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M14c — accept an airline membership
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: 462722331c5ec7050b04e60dcbda66df89833f85f084b92842de8ab0085e856f
-- I under the mutation:
     × T42e2-I9: a typed hotel target shows against 42e1's counted nights this year, lapses in a later year, and is refused for anything else 18ms
      Tests  1 failed | 8 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
### M15a — change a kept sentence of BOOKING_SYSTEM_PROMPT
file: apps/web/lib/loyaltyReader.ts  sha256 before: 4bff0f7911cc571e1616f8649530aea756f592fdd468287cc552ea6e42510c9c
mutated sha256: d9f43c56ce2a7bdec8b81279c976092540e30486d3928ae2d6e62be9bbc63443
-- RD under the mutation:
     × T42e2-U4: the booking and flight reads ask for exactly two more keys, allow a price only as an award booking's printed cash price, and change nothing else they send 6ms
      Tests  1 failed | 1 passed (2)
-- C12 under the mutation:
OK reader region identical
FAIL reader removals outside the allowlist: 1
exit=0
existing-migrations-exit=0
restored sha256: 4bff0f7911cc571e1616f8649530aea756f592fdd468287cc552ea6e42510c9c  IDENTICAL
### M15b — edit the balance reader prompt
file: apps/web/lib/loyaltyReader.ts  sha256 before: 4bff0f7911cc571e1616f8649530aea756f592fdd468287cc552ea6e42510c9c
NOT APPLIED: anchor found 2 times
### M17a — ignore the injected client and build a real one
file: apps/web/lib/loyaltyReader.ts  sha256 before: 4bff0f7911cc571e1616f8649530aea756f592fdd468287cc552ea6e42510c9c
NOT APPLIED: anchor found 2 times
### M18 — cleanBooking carries the price (a byte in the pure domain)
file: apps/web/lib/domain/loyaltyBooking.ts  sha256 before: 8d55ada1cc429173479bd0323f209bd0daa7d41e625431e2e33e632f94a2b111
mutated sha256: 32bbe6316ced6b2ba2428cd8487574918f3d082701337d13133200bbc1a9aac0
-- C12 under the mutation:
OK reader region identical
OK reader removals allowed
exit=1
existing-migrations-exit=0
restored sha256: 8d55ada1cc429173479bd0323f209bd0daa7d41e625431e2e33e632f94a2b111  IDENTICAL
### M19 — the held booking object carries the price
file: apps/web/lib/loyaltyBookingRead.ts  sha256 before: 5f715d606adfcb2111c98596d4ffd1639f8d7be1603a046a7515ff5447e8580c
mutated sha256: 44cff5c50b6dbf2abaa4fca4abe102ed9748e52e5d7fb6e03ef4183263080f72
-- I under the mutation:
     × T42e2-I7: a printed USD price fills an empty price on an applied award booking only, padded, never rounded, never over another price 61ms
      Tests  1 failed | 8 passed (9)
-- BR under the mutation:
     × T42e1-I7: attribution through the pass places only what nothing contradicts; every other booking is held with its reason or settled 32ms
      Tests  1 failed | 9 passed (10)
-- CT under the mutation:
      Tests  9 passed (9)
-- C12 under the mutation:
OK reader region identical
OK reader removals allowed
exit=0
existing-migrations-exit=0
restored sha256: 5f715d606adfcb2111c98596d4ffd1639f8d7be1603a046a7515ff5447e8580c  IDENTICAL
### M20 — a target write changes the award flag of its stays
file: apps/web/lib/loyaltyRedemptionStore.ts  sha256 before: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59
mutated sha256: c0a0a02f17de7631782e1f620a4969612c4c5f59a9e3e28717da9f2802e569e8
-- I under the mutation:
     × T42e2-I5: the payloads and every answer parse strictly and carry no full code or member number; no log line holds a secret 21ms
     × T42e2-I6: no redemption or target write changes a stay, a leg, a read row or a membership, or any instrument column but the linked used_on 18ms
      Tests  2 failed | 7 passed (9)
restored sha256: 93fba99bd15e1ec005e982085fffbe49b7fed98dd280e634eac6208f9a5c9b59  IDENTICAL
```

M15b and the first M17a rerun (before the `fetch` hardening):
```
### M15b — edit the balance reader prompt
file: apps/web/lib/loyaltyReader.ts  sha256 before: 4bff0f7911cc571e1616f8649530aea756f592fdd468287cc552ea6e42510c9c
mutated sha256: c602dad8456b65a8427a876efc74a35c401aa9d5866dac2b48be2c673073c95f
-- RD under the mutation:
      Tests  2 passed (2)
-- C12 under the mutation:
FAIL reader region: head=53c61f1ef3f15f7298f14e28c1acddc5c063acb3 now=f19e06190db37bb554bf921a6dd1c2f097facd3b lines=288
FAIL reader removals outside the allowlist: 1
exit=0
existing-migrations-exit=0
restored sha256: 4bff0f7911cc571e1616f8649530aea756f592fdd468287cc552ea6e42510c9c  IDENTICAL
### M17a — ignore the injected client and build a real one
file: apps/web/lib/loyaltyReader.ts  sha256 before: 4bff0f7911cc571e1616f8649530aea756f592fdd468287cc552ea6e42510c9c
NOT APPLIED: anchor found 2 times
### M17a — ignore the injected client and build a real one
file: apps/web/lib/loyaltyReader.ts  sha256 before: 4bff0f7911cc571e1616f8649530aea756f592fdd468287cc552ea6e42510c9c
mutated sha256: 4e77f01931a73c72a9d15069b79428c7a63d8a820ba4868d5e3f8cd39216b451
-- RD under the mutation:
     × T42e2-U3: the cash-rate reader sends one bounded request of the image and one fixed sentence, a closed two-key schema, no household data, and never throws or leaks 326ms
      Tests  1 failed | 1 passed (2)
restored sha256: 4bff0f7911cc571e1616f8649530aea756f592fdd468287cc552ea6e42510c9c  IDENTICAL
```

M17a after the `fetch` hardening:
```
### M17a — ignore the injected client and build a real one
file: apps/web/lib/loyaltyReader.ts  sha256 before: 4bff0f7911cc571e1616f8649530aea756f592fdd468287cc552ea6e42510c9c
mutated sha256: 4e77f01931a73c72a9d15069b79428c7a63d8a820ba4868d5e3f8cd39216b451
-- RD under the mutation:
     × T42e2-U3: the cash-rate reader sends one bounded request of the image and one fixed sentence, a closed two-key schema, no household data, and never throws or leaks 35ms
      Tests  1 failed | 1 passed (2)
restored sha256: 4bff0f7911cc571e1616f8649530aea756f592fdd468287cc552ea6e42510c9c  IDENTICAL
```

M7, run by hand against the throwaway DB (the `before`/`mutated` listing query errored on a `text || "char"`
operator, so the trigger state was confirmed afterwards with a cast):
```
     × T42e2-I1: the listed set is the award, booked bookings of every year, one per flight booking, newest first, stable ids, capped at the newest hundred 29ms
     × T42e2-I2: the typed routes, a placed hold and the mail passes all list an award booking, and a cancellation unlists it 11ms
     × T42e2-I3: a typed price is stored exactly as sent with source typed, every non-canonical spelling is refused, and nothing leaks 7ms
     × T42e2-I4: an instrument is linked only by a tap, only when eligible by all six rules, all or nothing, once under concurrency 8ms
     × T42e2-I5: the payloads and every answer parse strictly and carry no full code or member number; no log line holds a secret 7ms
     × T42e2-I6: no redemption or target write changes a stay, a leg, a read row or a membership, or any instrument column but the linked used_on 9ms
     × T42e2-I7: a printed USD price fills an empty price on an applied award booking only, padded, never rounded, never over another price 61ms
     × T42e2-I8: the cash-rate read refuses before it reads, proposes a cleaned price and writes nothing; the confirm stores source screenshot 6ms
      Tests  8 failed | 1 passed (9)
(triggers re-enabled)
      Tests  9 passed (9)
$ psql postgresql://localhost/b8_p42a_throwaway -Atc "select tgname||'='||tgenabled::text from pg_trigger where tgname like 'loyalty_s%redemption%' order by 1"
loyalty_segments_redemption=O
loyalty_segments_redemption_cleanup=O
loyalty_segments_redemption_truncate=O
loyalty_stays_redemption=O
```

## Accepted residuals

- The three spec conflicts above (commands 3, 4 and 11) need G2 amendments; nothing was edited to hide them.
- The surface script's H19 was syntax-checked, not run.
- Not tried on a real phone.
