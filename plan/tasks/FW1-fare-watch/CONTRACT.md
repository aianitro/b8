# FW1-fare-watch — CONTRACT (G1)

Author: contract-guardian. Source of truth: SPEC.md (G0-frozen, amendment A0a in GATES.md). Written inside the worktree `/Users/andreianpilogov/b8-wt/fw1`. Nothing outside `migrations/**`, `db/schema.sql`, `packages/contracts/**`, the five fixture files under `apps/web/lib/fares/fixtures/` (the spec's T11, needed by the contract test) and this file was edited. The guardian had no shell: no command was run, the orchestrator runs #2, #4, #7 to #10 and #29.

## Classification (BUILD.md section 9.2)

**ADDITIVE.** Six new tables, one new contract file, one export line. No existing table, column, constraint, index, schema, request or response changes; `placePlans.ts` is untouched, so every PL2, PL2a and PL2b body stays byte-identical.

| Change | Why additive |
|---|---|
| `fare_settings`, `plan_fare_watches`, `fare_checks`, `fare_deals`, `fare_deal_notices`, `fare_search_usage` | New tables. Their only link to existing data is `plan_fare_watches.plan_id` to `place_plans(id) ON DELETE CASCADE`, which adds a cascade on plan delete and changes no plan route's answer. No row rewritten, so the Up needs no CSV backup. |
| `packages/contracts/fares.ts` | New names only, all prefixed `Fare` / `fare` / `FARE_` (including `fareAddDays`, to avoid any clash under `export *`). |
| `packages/contracts/index.ts` | One export line (plus a comment). |

The Down drops the six tables and nothing else; it discards fare history, watches and home airports. The header of the migration gives the `\copy` backup for `plan_fare_watches` and `fare_checks`.

## Files written

- `migrations/1794500000000_fare_watch.sql` (Up and Down).
- `db/schema.sql` (appended after the memberless-plan trigger; same tables, same constraint names, a comment block in the house style).
- `packages/contracts/fares.ts` (new), `packages/contracts/fares.test.ts` (new, well over 45 tests counting table rows; cases FW1-C1 to C9 plus a payload-shape block).
- `packages/contracts/index.ts` (one export line).
- `apps/web/lib/fares/fixtures/google-flights-ok.json`, `-no-insights.json`, `-odd-prices.json`, `-empty.json`, `-error.json` (fabricated: airports ATL, JFK, HND, NRT, SEA; airlines `ZQFW1 Air`, `ZQFW1 Wings`; round prices; no token-like string; the OK fixture's options carry a short `ZQFW1TOKEN` second-request marker field so the implementer's negative control has something to ignore).

## Exports of `fares.ts`

Constants: `FARE_CAP_DEFAULT` 200, `FARE_CAP_MAX` 5000, `FARE_HORIZON_DAYS` 330, `FARE_MAX_PRICE` 99999, `FARE_NIGHTS_DEFAULT` 7, `FARE_NIGHTS_MAX` 60, `FARE_MAX_ADULTS` 9, `FARE_AIRPORTS_MAX` 6, `FARE_MONTH_DEPARTURE_DAYS` (7, 14, 21), `FARE_HISTORY_LIMIT` 60, `FARE_CHECK_STATUSES`, `FARE_FAILURES`, `FARE_DEAL_KINDS`.

Schemas: `FareCheckStatusSchema`, `FareFailureSchema`, `FareDealKindSchema`, `FareAirportSchema` (trim, upper-case, three letters), `FareAirportListSchema` (one to six distinct), `FarePriceSchema`, `FareMonthSchema`, `FareSettingsRequestSchema`, `FareSettingsResponseSchema`, `FareWatchRequestSchema` (parsed output always has `nights` and `targetPrice`), `FareWatchSchema`, `FareWatchResponseSchema`, `FareWatchDeleteResponseSchema`, `FareCheckSchema`, `FareDealSchema`, `FareSummarySchema`, `FareSummariesSchema`, `FareWatchDetailResponseSchema`, `FareAlertDealSchema`.

Pure functions: `normalizeFareAirport`, `fareAddDays`, `fareDaysBetween`, `fareSearchKey`, `planFareSearches`, `fareCadenceDays`, `fareCheckDue(daysToOutbound, daysSinceLastAttempt | null)`, `parseFareCap`, `parseSerpResponse`, `fareIsLowLevel`, `fareDealKinds`, `decideFareDeals`, `formatFarePrice` (throws `RangeError` for a non-price), `fareSearchUrl`, `fareDealPhrase`. Types for each.

Error codes: none new.

## Deviations and additions, with reason

1. **`addDays` is named `fareAddDays`.** The spec says "addDays". A bare `addDays` under `export * from './fares'` could collide with an existing export and make the barrel ambiguous; the prefix removes the risk and matches every other name.
2. **Extra exports the spec did not list:** `fareDaysBetween` (the planner's day count and the horizon rule are one definition, used by the job and the page; leaving it to each module is the divergence this role prevents), `fareCadenceDays`, `parseFareCap` (the cap rule of Q2 is needed by both the settings route and the job; one pure definition instead of two), `fareIsLowLevel`, `normalizeFareAirport`, `FareAlertDealSchema` (the card's page-data shape, Q6), `FARE_HISTORY_LIMIT`, `FARE_CHECK_STATUSES`, `FARE_FAILURES`, `FARE_DEAL_KINDS`.
3. **Calendar helpers are duplicated, not imported.** `placePlans.ts` keeps `daysInMonth`, `isLeapYear` and `dayNumber` private and the spec forbids editing it, so `fares.ts` states the same Gregorian arithmetic once more (small, tested against the same leap cases: 2028-02-29, 2100-02-28 plus 1). Recommendation for a later task: export those helpers from `placePlans.ts` and delete the copy.
4. **Planner shape.** `planFareSearches` returns `{ overlap, searches }`. With no home airport or no destination it returns `overlap: false` and no searches (not-set is a different state from overlap; the job checks the settings first). Each search carries `daysToOutbound` so the job does not recompute it.
5. **Deal decision resolves an internal contradiction in Q4.** Q4's first sentence says an open deal closes when a later ok check of the same key has a price strictly higher than the deal's price, "or, for `target`, the price is no longer below the target, or, for `price_level`, the level is no longer low", and ends "A `new_low` deal is closed only by a higher price". FW1-C8 and FW1-R8 state "a higher price still below the target keeps it". Read literally the first sentence would close a target deal at 450 when the price rises to 470 under a 500 target. The contract follows C8/R8 and the last sentence: **target** and **price_level** deals are closed only when their own rule stops holding; **new_low** is closed only by a strictly higher price. If the owner meant the literal reading, `decideFareDeals` is the single place to change. Flagged for the orchestrator.
6. **`decideFareDeals` takes `searchKey` on the check, on every prior price and on every open deal** and ignores the ones of another key, so "two search keys never affect each other" is enforced by the contract and cannot be forgotten by a caller that over-fetches. The store may still pass only same-key rows.
7. **`FareSummarySchema` is both the page summary and the detail read's `current`** (price, ageDays, deal, lastFailed), so there is one definition of "what a row shows". The detail answer's `current` is null exactly when `watch` is null; with a watch and no fare yet it is a summary whose `price` and `ageDays` are null. Spec I5/I7 do not say where `lastFailed` travels in the GET; this is the choice.
8. **`FareCheckSchema` carries `searchKey` and `failure` (the fixed word) but no timestamp**; `checkedOn` is the database day. `id` is a JSON number: the table's BIGSERIAL id arrives from `pg` as text, so the store must convert it (`Number(...)`, or `id::int` when selecting); ids stay far below 2^53.
9. **Phrases** (spec leaves them open): `target` "below your target price", `new_low` "lowest price seen for this search", `price_level` "rated low for these dates". Lower case with no final stop so they read after a price in the card line `{place label}: {price}, {phrase}`.
10. **Database checks beyond the spec's list, each small and domain-true:** `return_date > outbound_date` on `fare_checks` (a round trip returns after it leaves; the contract adds at least one night); `typical_low` and `typical_high` each 1 to 99999; `price_level` 1 to 20 characters; `search_key <> ''` on checks and deals; `fare_deals_check_idx` on `check_id` (serves the cascade from checks). Destination and home-airport lists are checked as one joined text (a CHECK cannot hold a subquery): shape and count one to six, no NULL element, one dimension, and a backreference pattern for "no repeated code". `nights` has no database DEFAULT: the default (7) lives in the contract so the number has one home.
11. **Settings table has no `updated_at`.** The spec lists none and nothing reads one.
12. **Airport rule is restated, not imported** (C9 allows only `zod` and `./placePlans`); FW1-C1 parses a fixed candidate list through `LoyaltySegmentCreateRequestSchema`'s origin and through `normalizeFareAirport` and asserts the accept/reject sets and the stored forms are equal, so the copies cannot drift.

## Spec items the guardian believes are wrong or loose

- **Q4 contradiction** (deviation 5 above).
- **Acceptance #28 as amended (A0a)** greps added lines for `[0-9]{6,}`. The contract avoids any six-digit literal (the day-count bound is written `365 * 1000`); the implementer must do the same in the store, routes and components.
- **Acceptance #23/#24** forbid the words `budget`, `accounts`, `transactions` (whole words, any case) and `.reduce(` in the fare source files; `fares.ts` was written to pass them, and its comments avoid `serpapi.com`, `api_key`, `SERPAPI_KEY`, `FARE_WATCH_MONTHLY_CAP`, `departure_token`, `deep_search` and `no_cache` (#18, #21, #22).
- **FW1-C5 boundary example** in the spec ("`2028-02` yields only the dates within 330 days" with today `2027-03-10`) yields none for that today (the nearest date is 334 days out). The test uses today `2027-03-21`, which gives 2028-02-07 (323 days) and 2028-02-14 (330 days) and drops 2028-02-21 (337), plus a day-plan pair at exactly 330 and 331 days from `2027-03-10` (`2028-02-03` in, `2028-02-04` out).

## For the implementer

- Build every search from `planFareSearches`; never compose a key by hand. `fareCheckDue` takes whole days since the latest attempt's `checked_on` (any status) or `null`.
- The cap is `parseFareCap(process.env...)` read in `fareWatch.ts` only (the env names must appear nowhere else, #18); the settings route needs the same value, so `fareWatch.ts` should export a small reader for it.
- Store `price_level` from `parseSerpResponse` as is (already trimmed, at most 20 characters).
- Close and open deals from `decideFareDeals` inside one transaction; the partial unique index `fare_deals_one_open_idx` is the backstop, so close the old row before inserting the new one.
- `formatFarePrice` throws on a non-price: pass it only values that came from `price` columns.
- Block A and Block B (#9, #10) were reasoned through by hand against the constraints but never executed; if either prints a different line, fix the migration, not the block.

## A3a — parser output always fits the database (G1 reopened, 2026-12-24)

Reason: REVIEW-1 finding N1. `parseSerpResponse` could return `stops` of 10 or more, which `fare_checks_stops_range` (0 to 9) and `FareCheckSchema` refuse, and a string holding U+0000, which Postgres TEXT refuses. Either made the check's INSERT fail after the search had already spent its cap slot, so the search stayed due and was sent again on every run.

Changed, in `parseSerpResponse` only (no export added, removed or renamed; no schema, migration or `db/schema.sql` change; classification stays additive):

- `stops`: the count of layovers (else legs minus one, floored at 0) is returned only when it is a safe integer from 0 to 9. Ten layovers, or eleven legs with no layovers list, give `null` ("the source did not say"). The value is never clamped to 9, because a clamped 9 would state a fact the source did not give. Nine stays 9.
- Airline names and the price level: every U+0000 is removed first, then the string is trimmed and cut as before. A string that is empty after the removal is treated as absent: an airline is skipped (so `airlines` is `null` when no other leg names one), a price level is `null`. `"lo\u0000w"` is stored as `low` and `fareIsLowLevel` holds for it.

New tests, three cases in FW1-C7 (no existing test changed): ten layovers null, nine layovers 9, eleven legs null, ten legs 9; `"ZQ\u0000FW1 Air"` gives `ZQFW1 Air`, an all-NUL airline is dropped; `"lo\u0000w"` is `low`. The guardian had no shell; the orchestrator runs the tests and the G1 digests must be re-recorded for `fares.ts` and `fares.test.ts`.
