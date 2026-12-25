# REVIEW-1 — FW1-fare-watch
**Verdict:** ACCEPT_WITH_NITS
**Reviewer:** adversarial-reviewer

No BLOCK. Six nits, two of them the orchestrator's G2 UI notes. One INCONCLUSIVE item comes with a command to run. All paths are under `/Users/andreianpilogov/b8-wt/fw1`.

## Falsification log
| # | Hypothesis | Method | Result |
|---|---|---|---|
| 1 | A run sends more requests than the cap, for example by checking the cap after the send. | `apps/web/lib/fareWatch.ts:109-121`: `reserveFareSearch(cap)` runs before every `searchFares`, and `!reserved` leads to `break`. `fareWatchStore.ts:389-396`: one statement does `INSERT…SELECT…WHERE $1>0 ON CONFLICT DO UPDATE … WHERE u.used < $1 RETURNING`, so it is atomic and cap 0 takes no slot. | REFUTED |
| 2 | Two runs race past the cap. | Advisory lock `pg_try_advisory_lock(hashtext('b8:fare-watch:daily'))` on a dedicated client (`fareWatch.ts:71-82`). Even without the lock, the conditional upsert is row-atomic. R12 tests the lock while another connection holds it. | REFUTED |
| 3 | The cap counter can be reset by deleting or re-creating a watch, or rolls over at the wrong moment. | `fare_search_usage` has no FK to a watch. The month is `date_trunc('month', CURRENT_DATE)` inside each reserve statement, with no JS clock. R5 re-creates the watches and `used` stays 3. Last month's counter at the cap does not limit this month. | REFUTED |
| 4 | A thrown or failed request gets its slot back. | The slot is taken before the send and nothing ever decrements it. R5 shows a throwing stub still leaves `used`=1 and a `failed/network` row. | REFUTED |
| 5 | The key or error text reaches the DB, a log or a client. | `serpApi.ts:83-85`: the caught `err` is used only for `.name`. Stored `failure` is the fixed word only. Log lines are fixed strings with counts. `fareServerFacts` returns only `{configured, cap}`. `FareSettingsResponseSchema` is strict with no key field. R6 scans `row_to_json` of every check and every log line for the canary and `https?:`. | REFUTED |
| 6 | A name or typed place reaches the URL. | `fareRequestUrl` builds from `FareSearchParts` only, with 11 fixed keys. The planner input has no name field. R2 checks the URL for canaries, including `Japan`. | REFUTED |
| 7 | `new_low` fires on the first check or on an equal price. | `fares.ts:672-673`: needs `earlier.length>0 && price < min`. `recordFareCheck` excludes the current check (`id <> $3`). R7 covers nEq and nHigh. | REFUTED |
| 8 | Deals bleed across search keys, or dedupe is per plan only. | The open-deal read and the close UPDATE filter on `plan_id AND search_key` (`fareWatchStore.ts:423-435`). The partial unique index is on `(plan_id, kind, search_key)`. Covered by R9. | REFUTED |
| 9 | The same price re-alerts every day. | `decideFareDeals` does nothing when price >= existing. Notices dedupe per (deal, user). R8 shows two runs at 450 give one deal, one notice and one push. | REFUTED |
| 10 | A deal never closes, or closes on an empty or failed check. | Non-ok checks return before any deal logic (`fareWatchStore.ts:416`, `fares.ts:697`). Closing follows A1: target closes at or above the target, price_level when the level is no longer low, new_low only on a strictly higher price. R8 covers this. But deals on a non-current key stay open with no further check (see N2). | REFUTED for the current key; spec gap logged as N2 |
| 11 | The push carries content, or goes out more than once per user per run. | `announce()` loops over the per-user map and calls `sendWebPush('normal', userId)` once per user. R10 checks the payload is empty, asserts `call.length===2`, and that three deals give one ping. | REFUTED |
| 12 | A notice is recorded when nothing was delivered, or a revoked user is pinged. | Notices are written only when `delivered > 0`. `pendingFareNotices` filters `u.revoked_at IS NULL`. R10 checks the user with no device is retried alone and the revoked user is never sent anything. | REFUTED |
| 13 | One user's push failure stops the other users. | `webPush.ts:124-197`: `sendWebPush` catches internally and returns a count, so the announce loop cannot abort partway. | REFUTED |
| 14 | The cascade misses a path: plan DELETE, mark visited, or the memberless trigger. | All three FKs are `ON DELETE CASCADE` along plan, watch, checks/deals, notices. Block A gives `0\|0\|0\|0`. I6 covers all four paths. No PL2 route code is edited (#26). | REFUTED |
| 15 | A read-scope token can write. | Every handler calls `callerOf` first. `authorize` runs `scopePermits(scope, method, path)` (`requestAuth.ts:56`). Body echo: fixed sentences only. 404 uses PL1's single body. DELETE of an absent plan returns `{removed:false}`. | REFUTED |
| 16 | Duplicate home airports slip through when they differ only in case. | `FareAirportListSchema` runs its distinctness check after the element trim and upper-case. Covered by C2. | REFUTED |
| 17 | Date math breaks at a leap day, year end, 2100 or the 330-day boundary. | `fareAddDays` is ordinal integer arithmetic. `fromOrdinal` starts from an underestimate, then corrects. The leap rule includes the 400-year case. The planner keeps `1 <= d <= 330`. Covered by C4 and C5. | REFUTED |
| 18 | A JS clock is used in the scanned files. | Read all of fares.ts, serpApi.ts, fareWatch.ts and fareWatchStore.ts: every "today" is `CURRENT_DATE` read through SQL. #23 is green. | REFUTED |
| 19 | A JOIN on members doubles a summary or the passenger count. | `MEMBER_COUNT` is a scalar `count(*)` subquery (`fareWatchStore.ts:96`), and `SUMMARY_WATCHES` joins 1:1 on the plan PK. | REFUTED |
| 20 | "Latest" depends on insertion order. | Every latest read is `DISTINCT ON … ORDER BY checked_at DESC, id DESC` or the same order with a LIMIT. | REFUTED |
| 21 | A row with no fare shows `$0`. | `FareWatchSummary` renders "No fare yet" when price or age is null. `FareSummarySchema` requires price and age to be null together. Covered by UI2b. | REFUTED |
| 22 | The parser output always fits the DB CHECKs. | `fares.ts:542-546`: `stopsOf` returns `layovers.length` or `flights.length-1` with no upper bound. The migration has `fare_checks_stops_range CHECK (stops BETWEEN 0 AND 9)` (line 139) and `FareCheckSchema` caps stops at 9. Airline and level strings are not checked for U+0000, which Postgres TEXT rejects. | CONFIRMED (N1) |
| 23 | A store write failure after the send is visible in the logs. | `fareWatch.ts:127-129`: the catch counts it into the same `failed` count as http failures. No row is written, so the search has no attempt on record. | CONFIRMED (part of N1) |
| 24 | The dashboard hides a fare read failure without any trace. | `dashboard/page.tsx:218`: `.catch(() => [])` with no log line. The places page does log (`places/page.tsx:100`). | CONFIRMED (N3, an accepted deviation; logging is still missing) |
| 25 | Tests pass with the feature broken. | R3's "current month only searches the remaining 7th/14th/21st" branch has no remaining dates from the 22nd to the end of any month (today is the 24th). That branch then only asserts zero calls. C5 covers the logic as a pure function. All other R tests assert concrete call counts, rows and pushes. UI1 carries its own planted-bad-field self-check. | PARTIAL (N4) |
| 26 | The unwatched row markup changed (PL2a-UI6 hash). | `PlacePlanRow.tsx:143` renders only when `fare !== undefined`. `PlacePlans` passes `undefined` when `fares` is null. UI2d checks that `fares:null` and an absent prop give the same markup. #6 is green. | REFUTED |
| 27 | The server/client boundary is broken. | The client components (`FareWatchSummary`, `FareWatchDialog`, `FareHomeAirports`) import only contracts, React and next/navigation. `lib/fareWatch.ts` is imported only by the server page and the routes. | REFUTED |
| 28 | Anything goes beyond the non-goals: a check-now button, a second request, deep_search. | None found. #21 and #22 are green. | REFUTED |
| 29 | G2 note: dialog Save is filled blue while the page's Save is outlined. | `FareWatchDialog.tsx:214` uses `bg-blue-600 text-white`; `FareHomeAirports.tsx:54` is outlined. | CONFIRMED (N5) |
| 30 | G2 note: "Check failed" and "No fares found" render monospace. | `FareWatchDialog.tsx:68-69`: one `font-mono` span holds the price and both fixed words. | CONFIRMED (N6) |

## Findings

### [NIT] packages/contracts/fares.ts:542-546 (with apps/web/lib/fareWatch.ts:122-129): the parser can return values the DB refuses, and a failed write after a send is silent
**Failure scenario:**
1. A 200 answer whose cheapest option has `layovers` with 10 or more entries gives `stops=10`. An airline name containing `\u0000` has the same effect.
2. `recordFareCheck`'s INSERT then breaks `fare_checks_stops_range` (or Postgres refuses the NUL byte), and the transaction rolls back.
3. The run counts it as an ordinary `failed`. The cap slot is spent, and no attempt row exists.
4. Each later run therefore finds the search due again, whatever the cadence: every day instead of every 7 days when d >= 61.
5. Each of those runs spends one more slot, and no price is ever stored.

Real SerpApi answers are unlikely to trigger this, so it is a nit, not a block. But it breaks Q12 ("parsed defensively") and the shared `FareCheckSchema` (stops at most 9).

**Fix:** clamp `stops` to 0..9, or store NULL when it is out of range. Strip U+0000 from the airline and level strings, or reject them. Log a separate fixed line for a failed store write, distinct from a search failure.

### [NIT] apps/web/lib/fareWatchStore.ts:221, 315-325, 451-458: deals on stale search keys never close
SPEC R9 allows the old key's deal to stay open, so this follows the letter of the spec. The consequence is still a wrong-looking deal.

**Failure scenario:**
1. A month plan for the current month opens a `target` deal on the 7th's search on the 5th.
2. From the 8th that key is no longer current, so it gets no further checks and the deal never closes.
3. Until the month ends, the row shows `Deal`, the bell count is raised by one, and the card reads "{place}: {price}, below your target price" for a departure already gone.
4. The same happens after editing nights, the airports or the plan date.
5. `pendingFareNotices` also includes these deals, and deals on past plans. A user who subscribes later gets a ping for deals the card hides.

**Suggested follow-up (needs an owner decision):** count, show and push only deals whose key is current, or whose outbound date is after `CURRENT_DATE`. Or close them when the key stops being current.

### [NIT] apps/web/app/dashboard/page.tsx:218: the fare read failure is swallowed with no log
`.catch(() => [])` writes nothing. Hiding the card was accepted at G2; the missing log line was not. Log one fixed line with the error's class, as `places/page.tsx:100` already does.

### [NIT] apps/web/app/api/v1/fares/fareRun.test.ts:251-266: R3's current-month branch is empty from the 22nd to the end of the month
On those days `remaining` is `[]`, so "only the remaining 7th/14th/21st" is never exercised. That includes the G2 run on the 24th. C5 covers the logic as a pure function. To make R3 test the integration on every day, seed a month plan whose 7th is past and whose 14th or 21st is ahead. For example, adjust the seeded plan date or the cadence state with SQL instead of relying on the real date.

### [NIT] apps/web/components/FareWatchDialog.tsx:214: dialog Save is filled blue (orchestrator's G2 note)
The page's Save buttons are outlined (`FareHomeAirports.tsx:54`, `PlacePlans` ADD_STYLE). Valid.

### [NIT] apps/web/components/FareWatchDialog.tsx:68-69: "No fares found" and "Check failed" render monospace (orchestrator's G2 note)
They sit in the price's `font-mono` span. Apply `font-mono` to the price only. Valid.

Not raised as findings, all small:
- The response body of a non-200 answer is never read (`serpApi.ts:86`). In Node this can keep the connection open until garbage collection.
- With the key unset, the dialog hides its form, so an existing watch cannot be turned off until the key is back.
- If the dialog's GET fails on a watched plan, the form is blank and its button reads "Watch fares"; saving it replaces the existing watch.

## Scope violations
- None. All edited and added files are in the declared list, and Block S (A2) passed at G2. `scheduler.ts` gains only the import, the call and comments. The PL2 files, push files and digest files are untouched (#26).

## Inconclusive — requires execution
- To confirm N1's parser half, run `(cd /Users/andreianpilogov/b8-wt/fw1/apps/web && npx tsx -e "import('../../packages/contracts/fares.ts').then(m=>console.log(m.parseSerpResponse({best_flights:[{price:500,layovers:Array(10).fill({})}]}).stops))")`.
  - Expected today: `10`, which shows the defect.
  - After a fix: `null` or `9`.
- Then run `psql -d b8_fw1_throwaway -c "insert into fare_checks (plan_id,search_key,outbound_date,return_date,adults,departure_ids,arrival_ids,status,price,stops) values (1,'k','2031-05-03','2031-05-10',1,'ATL','NRT','ok',450,10)"`.
  - Expected error: `violates check constraint "fare_checks_stops_range"`.
  - That error stands even with no watch row: CHECK constraints are tested before the FK, so the FK error does not hide it.
