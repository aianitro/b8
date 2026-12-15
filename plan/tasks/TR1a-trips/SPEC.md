# TR1a-trips — Trips: plan a trip as estimated lines, fill it with real charges, roll the year up beside the Travel budget
**Roadmap item:** outside ROADMAP.md §5 (owner request 2026-12-15; ITEM.md decisions D1 to D4 settled). Split: TR1b (date-based suggestions) is queued separately.
**Status:** DRAFT
**Author:** spec-writer (persisted verbatim by the orchestrator; spec-writer has no Write grant)

## Goal
A new `/trips` page (own sidebar entry "Trips", tabs Upcoming and Past) lists trips. A trip has a name, a period with year, month or exact-day precision, an optional note, and planned lines (kind, label, estimate). A real ledger charge can be assigned to one trip, and inside it to one line or to none. Assignment is possible from the transaction detail sheet (a Trip picker, shown for a Travel-category row or for a row already on a trip) and from the trip's own page. Every line and every trip shows estimate, actual and difference. `/trips` also shows, for a chosen year, the sum of that year's trip estimates beside the Travel category's budget and the gap. Nothing writes the budget, a transaction, or `/travel`. Charges are read only through the gift read path, so a gift-masked row is never listed, totalled or assignable for a viewer it is masked from.

### Decisions made by this spec (ITEM.md left them to the spec)
- **S1, one precision per trip.** A trip has one precision, `day`, `month` or `year`. Start and end are text in that precision: `YYYY-MM-DD`, `YYYY-MM`, `YYYY`. A start and end in different precisions, a non-calendar value (`2027-02-30`, `2027-13`, `2027-00`), and end before start are refused with 400 `INVALID_INPUT`. Start equal to end is allowed (a one-day, one-month or one-year trip). Years are 2000 to 2100.
- **S2, the period as days.** `periodStart` is the first day of the start unit; `periodEnd` is the last day of the end unit (the day itself; the last day of the month, leap years honoured, so `2028-02` ends `2028-02-29` and `2100-02` ends `2100-02-28`; `YYYY-12-31` for a year). Both are `YYYY-MM-DD` text in the payload. They are computed in pure date arithmetic with no `Date` object parsed from a bare ISO day (UTC-shift bug) and no wall clock.
- **S3, Upcoming versus Past.** A trip is Upcoming when `periodEnd >= today` and Past when `periodEnd < today`, comparing `YYYY-MM-DD` text. A trip ending today is Upcoming. A month-precision trip for the current month is Upcoming until its last day inclusive; a year-precision trip for the current year is Upcoming until 31 Dec inclusive. `today` comes from Postgres `CURRENT_DATE::text` in production (as `app/budget/page.tsx` does with `todayIso`) and is a parameter of the pure function, so tests inject it.
- **S4, tab ordering.** Upcoming: `periodStart` ascending, then `periodEnd` ascending, then `id` ascending. Past: `periodEnd` descending, then `periodStart` descending, then `id` descending.
- **S5, the roll-up year.** A trip counts in the calendar year of its `periodStart`, with its whole estimate, and in no other year. A trip from `2026-12` to `2027-01` counts in 2026 only; the UI marks any trip whose start year differs from its end year ("spans two years"). The roll-up includes Upcoming and Past trips alike. The default year is `year(today) + 1`. The accepted year is an integer 2000 to 2100; anything else is 400 `INVALID_INPUT`.
- **S6, what the roll-up compares against.** `budget_categories.annual_budget` is one figure per category with no year. The roll-up compares the chosen year's planned total against the Travel category's CURRENT `annual_budget`, whatever year is chosen, and the UI says so in words ("Travel budget (current annual figure)"). The budget figure is the sum of `annual_budget` over `budget_categories` rows with `name = 'Travel'`, `exclude_from_budget = FALSE` and `is_income = FALSE` (the `/budget` expense-row filters). `UNIQUE (name, landscape)` allows two such rows, hence the sum. The roll-up never writes `budget_categories`, `monthly_amounts` or `effective_budget`.
- **S7, how Travel is identified.** By NAME, the exact string `Travel`, matching `transactions.mapped_category` (that is how `/budget` joins: `t.mapped_category = bc.name`). There is no category id on a transaction. One exported constant holds the name. It is a candidate filter and a picker-visibility rule only, never a rule for what may be linked (see S9).
- **S8, household scope.** Trips, lines and links are household-wide, like the budget: both users see and edit the same trips, with no per-user filtering. The one per-viewer difference is gift masking (S10).
- **S9, link rules.** A transaction belongs to at most one trip, and within it to at most one line or to none (unplaced). Assigning a transaction that is already linked MOVES it, atomically, to the new trip and line; a single request never leaves it on two trips. The server does not require the row's category to be Travel (a link survives a category change: changing the category of a linked row to anything else, or to none, leaves its link, its trip total and the picker untouched). A `lineId` that does not belong to the given `tripId` is refused with 400 `INVALID_INPUT` and changes nothing, including when the row is being moved from another trip and still carries the old line.
- **S10, which charges exist for a viewer.** Every charge read, count and sum is made through `visibleTransactions(viewer)` (`apps/web/lib/giftReadPath.ts`), keeping only rows with `gift_masked = FALSE`. In addition, a charge counts and is listed only when it is `hidden = FALSE`, not part of a transfer (`transfer_group_id IS NULL`) and on an account with `track_transactions = TRUE` (the `/budget` filters, so a trip's actual cannot include money the budget ignores). A link whose transaction later becomes ineligible stays stored but dormant: not listed, not summed, not assignable, and it reappears when the row is eligible again. `exclude_from_budget` on the row's category and the account landscape are NOT consulted (a trip link feeds no budget figure; the same choice P8-42e2c made). A masked, unknown, hidden, transfer or untracked row is not assignable: a masked or unknown id answers 404 `NOT_FOUND` with the identical body (a masked row's existence must not leak); a hidden, transfer or untracked row answers 400 `INVALID_INPUT`.
- **S11, deletion.** Deleting a trip deletes its lines and releases every charge link on it; no transaction row is deleted or changed (not its category, hidden flag, note or amount). Deleting a line deletes the line only: its charges stay on the trip and become unplaced (they are not released). Deleting a link (from the sheet or the trip) removes the link only. A delete on an unknown id is 404 `NOT_FOUND`. Deleting a link from a transaction that has none, for a visible and existing transaction, is 200 with nothing changed.
- **S12, routes (all under `/api/v1`, envelope `{ success, data }` or `{ success: false, error: { code, message } }`).**
  - `GET /trips?tab=upcoming|past`: the list for the tab, each trip with period, estimate, actual, difference and counts, no charge rows. A missing or unknown `tab` is 400 `INVALID_INPUT`.
  - `POST /trips`.
  - `GET /trips/[id]`: the trip, its lines with totals, the unplaced total, and its visible charges.
  - `PATCH /trips/[id]` and `DELETE /trips/[id]`.
  - `POST /trips/[id]/lines`, `PATCH /trips/[id]/lines/[lineId]`, `DELETE /trips/[id]/lines/[lineId]`.
  - `GET /trips/rollup?year=`.
  - `GET /trips/[id]/candidates`: Travel-category charges visible, eligible (S10) and on no trip, newest first (`date` descending, then `id` descending), capped at 100. It does not order or filter by proximity to the trip's dates (that is TR1b).
  - `GET`, `PUT`, `DELETE` on `/transactions/[id]/trip`: `GET` returns the row's current link (`tripId`, `tripName`, `lineId`, `lineLabel`, or `null`) plus the picker options (every trip with its id, name, period label, tab and lines `{id, kind, label}`, Upcoming first in S4 order and then Past in S4 order, capped at 200). `PUT` takes `{ tripId, lineId }` with `lineId` a number or `null`.
  - Auth is as the sibling routes: no credential 401; a read-scope bearer token may call any `GET` and gets 403 `INSUFFICIENT_SCOPE` on every write (the P8-42i14 pattern); malformed ids 400; both users are peers.
- **S13, field limits.** `name`: trimmed, 1 to 80 characters. `note`: trimmed, at most 500, empty becomes `null`. Line `label`: trimmed, 1 to 80. Line `kind`: one of `flight`, `hotel`, `car_rental`, `tickets`, `other`. A trip holds at most 50 lines (the 51st is 400 `INVALID_INPUT`).
- **S14, estimate text.** The request estimate is a decimal string matching up to 10 whole digits and at most 2 decimals (`"0"`, `"1200"`, `"1200.5"`, `"1200.50"`), zero allowed. It is refused (400 `INVALID_INPUT`) when empty, negative (`"-1"`), exponent form (`"1e3"`), comma-grouped (a thousands separator; the test builds it at runtime, see A0.1), with 3 decimals (`"1.005"`), or non-text (a JSON number). Responses carry every money figure as decimal text with exactly two decimals.

## Non-goals
Verbatim from ITEM.md:
- TR1b suggestions (unassigned Travel charges near a trip's dates).
- Loyalty stays, flights and redemptions linked into trips.
- Changing the Budget page.
- Per-year category budgets.
- Agent chat tool for trips.

Added by this spec (enforced as defects):
- No write to `budget_categories`, `budget_settings`, `effective_budget`, `monthly_amounts` or any budget figure; no change to `app/budget/page.tsx`.
- No change to the `/travel` page, `TravelBoard`, `/api/v1/loyalty/**`, or the loyalty stay-charge matching. `/travel`'s "Trips" tab (stays and flights) stays as it is.
- No write to `transactions`: not `mapped_category`, `hidden`, `note`, or any column, by any trip, line or link operation. The existing category picker in the sheet keeps its behaviour. Linking never changes a row's category.
- No candidate ordering, filtering or highlighting by date proximity, and no auto-assignment, rule or merchant suggestion of any kind.
- No actual figure in the year roll-up (only estimates and the budget).
- No proration of a two-year trip across years.
- No currency other than USD, no per-person split, no sharing or export, no attachments, no reminders or push.
- No separately typed trip budget: a trip's estimate is exactly the sum of its line estimates.
- No change to the transaction `GET`, `PATCH`, `DELETE` handlers in `apps/web/app/api/v1/transactions/[id]/route.ts` and no change to the `TransactionDetail` type (the picker uses its own route).
- No client-side math on money: sums and differences come from the payload (the UI formats text, it does not add).
- No new dependency.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/1793800000000_trips.sql` | New tables for trips, trip lines and trip charge links. Required invariants: a transaction has at most one trip link (enforced by the database, not only by the route); a link's line, when set, belongs to the same trip (enforced by the database); deleting a trip removes its lines and links and never a transaction; deleting a line leaves its links on the trip with no line. Estimate columns are exact decimals (2 places), never floating point. Foreign key to `transactions` with no cascade into `transactions`. | additive |
| `db/schema.sql` | Mirrors the new tables. | additive |
| `packages/contracts/trips.ts` (new file) | Strict zod schemas and inferred types for the request and response shapes of every route in S12, the kind enum, the field limits of S13, the lines cap (50), the candidates cap (100) and the options cap (200), plus the Travel category name constant (S7). The schemas encode the S14 estimate rules. Include any barrel or export entry the contracts package uses. | additive |
| `packages/contracts/trips.test.ts` (new) | Schema cases C1 to C5. | additive |
| `apps/web/lib/giftSurfaceRegistry.ts` | One entry for each new `page.tsx` and `route.ts` (W4 fails otherwise). | additive (data) |
| `apps/web/scripts/gifts-surface-check.mjs` | `PAGES` gains the new pages; new step H26; final line `OK H1-H26`. | additive |

Pins to update as consumers (not contract changes): `apps/web/lib/loyalty.test.ts` line 414, `OK H1-H25` to `OK H1-H26`; any test pinning the sidebar item list, page count or route count. `app/api/v1/transactions/[id]/trip/route.ts` is a new route file under an existing directory: no handler of `[id]/route.ts` changes.

## Conventions this task must honor
- **Sign.** Ledger sign throughout: a charge amount is positive when money leaves, negative when money returns (a refund), as in `transactions.amount` and `/budget`'s `ytd_spent`. `actual` is the plain SUM of the visible, eligible linked charges' `amount`: a 100.00 charge plus a -40.00 refund gives `actual = "60.00"`. A refund-only line or trip gives a negative actual (for example `"-40.00"`). Estimates are never negative. `difference = estimate - actual` (positive means under the estimate, negative means over), the sign of `/budget`'s `remaining`; the UI shows `+`/`-` and red for negative, as `/budget` does. A charge row in the payload carries its own signed `amount` text unchanged.
- **Rounding.** None, anywhere. Estimates are stored to the cent and charges are `NUMERIC(12,2)`; sums and differences are exact decimal arithmetic in the database and travel as two-decimal text. The UI shows dollars and cents with a thousands separator and never rounds a figure to dollars, so the page reconciles to the bank row by row. The trip's `actual` equals the sum of its lines' actuals plus the unplaced actual, exactly, and the trip's `estimate` equals the sum of its lines' estimates, exactly.
- **Landscape and exclusions.** Landscape (`operational` / `capital`) is not consulted. Of the exclusion flags: `transactions.hidden = TRUE` excludes a row (S10); `exclude_from_budget` on a category is not consulted. Roll-up budget uses the `/budget` category filters (S6). Transfers (`transfer_group_id IS NOT NULL`) and rows on `track_transactions = FALSE` accounts are excluded (S10). `gift_masked` rows are excluded for the viewer (S10).
- **Null semantics.** A line or trip with no eligible charge has `actual = "0.00"` and `chargeCount = 0` in the payload (not null, so every sum stays closed); the UI renders the actual as "—" when `chargeCount` is 0 and as zero dollars and zero cents when charges exist and net to zero. A trip with no lines has `estimate = "0.00"` (the UI shows "—" with "No planned items yet."). A roll-up year with no trips has `planned = "0.00"` and `tripCount = 0`. When no qualifying Travel category row exists the roll-up has `budget: null` and `gap: null` and the UI shows "—" and "No Travel budget set", never a zero dollar figure and never a gap computed against 0. `gap = budget - planned` (positive means room not yet planned; negative means planned exceeds the budget), shown as "planned X of the Travel budget, Y not yet planned" for a positive gap and "planned X, Y over the Travel budget" for a negative one.
- **Dates.** All date logic is pure text and integer arithmetic on `YYYY-MM-DD`. No `new Date('YYYY-MM-DD')` parsed and formatted in a local zone, no JS wall clock on the server path. The browser formats `periodLabel` text from the payload: a day-precision label such as `Apr 12 – Apr 18, 2027`, month `April 2027` or `Apr – Jun 2027`, year `2027`, rendered with `timeZone: 'UTC'` or by pure string mapping so no zone can move the day.
- **Gift read path.** Per S10. No query for this task reads `transactions` columns `name`, `merchant_name`, `note` or enrichment directly: `lib/giftSurfaceWiring.test.ts` W1 stays green with no new exemption added to the registry's exempt list.
- **Phone and fields.** No sideways scroll at 390 px on `/trips` (both tabs, with a roll-up and long trip names), on `/trips/[id]`, and with the transaction sheet's Trip picker open. Every new text, number, date, select or textarea field is `text-base sm:text-sm` (16 px under touch). Native `select` for pickers. UI starts from the `uiux-promax` skill: add buttons use the app's outlined Add style; tabs in the URL (`?tab=`), default Upcoming; unknown `tab` falls back to Upcoming in the page (the route refuses it, S12).
- **Test fixtures.** Fabricated only. Names `ZQ1A Trip …`, account id `zq1a_acct`, merchant text tokens `ZQ1APLAIN` and `ZQ1AGIFT`. Dates in route tests are fixed literals far from any clock (2001 for Past, 2099 for Upcoming) so no route test depends on the wall clock; boundary behaviour is proved by the pure function with `today` injected. Dollar amounts below 1000 and no comma-grouped number and no `$<digit>` in any tracked file added or changed (acceptance #17).

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Postgres on the default local socket, able to create databases | **yes** | existing local install | `psql -d postgres -Atc "select 1"` → `1` | filled at G0 |
| T2 | Scratch DB `b8_tr1a_throwaway`, dropped, created, migrated (needs the new migration, so it is migrated by the implementer's tree) | **yes** | `dropdb --if-exists b8_tr1a_throwaway; createdb b8_tr1a_throwaway; DATABASE_URL=postgresql://localhost/b8_tr1a_throwaway npx node-pg-migrate up -m migrations` | `psql -d b8_tr1a_throwaway -Atc "select count(*) from information_schema.tables where table_name in ('trips','trip_lines','trip_charges')"` → `3` (the implementer may name the tables differently; if so, record the names in EVIDENCE.md and G0-amend this row; acceptance #8 asserts the tables by behaviour, not by name) | filled at G1 |
| T3 | The integration guard accepts the scratch DB name | **yes** | existing `apps/web/lib/testDbGuard.setup.ts` | `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_tr1a_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyDelete.test.ts); echo "exit=$?"` → `exit=0` on the unmodified tree | filled at G0 |
| T4 | Port 3198 free; the HTTP gift script is green on the unmodified tree (`OK H1-H25`) | **yes** | existing | `lsof -nP -iTCP:3198 -sTCP:LISTEN \| wc -l` → `0`, then `node apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"` → last line `OK H1-H25`, `exit=0` | filled at G0 |
| T5 | Google Chrome for the screenshot harness | **yes** | existing | `test -x "${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"; echo "exit=$?"` → `exit=0` | filled at G0 |
| T6 | No iCloud-evicted files and no stale dev cache | **yes** | `rm -rf apps/web/.next/dev` before any live HTTP run | `find apps/web packages/contracts migrations -flags +dataless -not -path '*/node_modules/*' 2>/dev/null \| wc -l` → `0` | filled at G0 |
| T7 | A scratch copy of `apps/web/scripts/screenshots.mjs` outside the repo tree | **yes, implementer creates** | copy to a scratch path recorded in EVIDENCE.md; change only the database name to `b8_tr1a_throwaway`, the output directory to a scratch directory, and the pages it visits; it seeds its own `ZQ1A` trips and charges; it must not write to `docs/screenshots` | `git status --porcelain docs/` → empty after the run | implementer |
| T8 | Test kit for two users and a read-scope token | **yes** | existing `apps/web/app/api/v1/auth/secondUserTestKit.ts` and `createPersonalToken` (pattern of `app/api/v1/loyalty/loyaltyDelete.test.ts`) | `test -f apps/web/app/api/v1/auth/secondUserTestKit.ts; echo "exit=$?"` → `exit=0` | filled at G0 |
| T9 | Live Plaid, network, LLM access | **NO** | n/a | n/a | n/a |

## Acceptance commands
All run from the repo root `/Users/andreianpilogov/Documents/b8/app`. `U=postgresql://localhost/b8_tr1a_throwaway` and T2 holds. Test ids are `T1A-<kind><n>` in test titles so they can be grepped. In table cells `\|` is the Markdown escape of a plain `|`; type it as `|` in the shell. Files marked (new) are created by this task: a missing file makes vitest exit non-zero, which is intended.

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false); echo "exit=$?"` | `exit=0` |
| 2 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l)` | `0` |
| 3 | `npx eslint $(git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs)$'); echo "exit=$?"` | `exit=0` (warnings allowed only up to the baseline recorded in the latest GATES.md) |
| 4 | `(cd apps/web && npx vitest run ../../packages/contracts/trips.test.ts); echo "exit=$?"` | `exit=0`; cases T1A-C1 to C5 pass (new file) |
| 5 | `(cd apps/web && npx vitest run lib/domain/trips.test.ts lib/tripsUi.test.ts); echo "exit=$?"` | `exit=0`; every T1A-U and T1A-UI case below passes (both new files) |
| 6 | `(cd apps/web && npx vitest run); echo "exit=$?"` | `exit=0`, `Test Files  N passed (N)` with no failed file; N is the previous baseline in GATES.md plus at least 3 new files; record the exact count. (Known: `yearEndMoves.test.ts` fails on the 1st of a month; today is the 15th.) |
| 7 | `psql -d postgres -Atc "select 1"; dropdb --if-exists b8_tr1a_throwaway; createdb b8_tr1a_throwaway && DATABASE_URL=postgresql://localhost/b8_tr1a_throwaway npx node-pg-migrate up -m migrations; echo "exit=$?"` | last line `exit=0`; the migration `1793800000000_trips` appears in the applied list |
| 8 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/trips.test.ts); echo "exit=$?"` | `exit=0`; cases T1A-I1 to I16 pass (new file; `Tests  16 passed (16)` or more if split) |
| 9 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts); echo "exit=$?"` | `exit=0`, no failed file (the whole tier-2 suite, including `giftSurfaces.test.ts` X1 sweeping the new text-bearing GET routes, and the loyalty suites) |
| 10 | `(cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts lib/loyalty.test.ts); echo "exit=$?"` | `exit=0` (W4 no unregistered page or route file; W1 no new reader of a protected column; pin `OK H1-H26`) |
| 11 | `rm -rf apps/web/.next/dev; node apps/web/scripts/gifts-surface-check.mjs > /private/tmp/claude-501/s/353209721973/scratchpad/h.txt; echo "exit=$?"; tail -n 1 /private/tmp/claude-501/s/353209721973/scratchpad/h.txt; grep -c '^H26 PASS' /private/tmp/claude-501/s/353209721973/scratchpad/h.txt` | `exit=0`, last line `OK H1-H26`, and a count of at least `6` H26 PASS lines (one per probe below) |
| 12 | `node --check apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"` | `exit=0` |
| 13 | `npm run build; echo "exit=$?"` | `exit=0` (root script runs `next build` in `@b8/web`; the new pages build) |
| 14 | `node <scratch harness path from T7>; echo "exit=$?"` | `exit=0`, printing `TRIPS OK desktop` and `TRIPS OK phone`. The harness asserts in the DOM and exits non-zero otherwise (details under Named test cases, HARNESS). Two PNGs (1440 and 390 px wide) are written, `sips -g pixelWidth` reports 1440 and 390; the orchestrator shrinks each with `sips -Z 900` and views it (evidence only; the DOM assertions are the gate). |
| 15 | `git status --porcelain -- app/budget apps/web/app/budget apps/web/app/travel apps/web/app/api/v1/loyalty docs; echo "n=$(git status --porcelain -- apps/web/app/budget apps/web/app/travel apps/web/app/api/v1/loyalty docs \| wc -l)"` | `n=0` (no change to `/budget`, `/travel`, the loyalty routes, or `docs/screenshots`; the only allowed edits to `apps/web/app/api/v1/loyalty` are none) |
| 16 | `git diff --name-only HEAD -- 'apps/web/app/api/v1/transactions/[id]/route.ts' apps/web/lib/transactionDetail.ts \| wc -l` | `0` (the transaction handlers and the `TransactionDetail` type are untouched) |
| 17 | `git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs\|sql)$' \| xargs grep -nE '[0-9]{1,3}(,[0-9]{3})+\|\$[0-9]'; echo "grep-exit=$?"` | judged on ADDED lines (`git diff -U0 HEAD` plus new files): no match; SQL positional placeholders `$1`, `$2` are not figures. Raw expectation `grep-exit=1` for new files. |
| 18 | `grep -rnE "UPDATE +transactions\|INSERT INTO +transactions\|DELETE FROM +transactions\|UPDATE +budget_categories\|INSERT INTO +budget_categories" apps/web/lib/trips*.ts apps/web/lib/domain/trips*.ts apps/web/app/api/v1/trips apps/web/app/api/v1/transactions/\[id\]/trip --include=*.ts --exclude=*.test.ts; echo "grep-exit=$?"` | `grep-exit=1` (no trip code writes `transactions` or `budget_categories`; `\|` is basic-regex alternation, type as is). The glob `apps/web/lib/trips*.ts` may match nothing if the implementer names the store otherwise; the implementer records the real store paths in EVIDENCE.md and extends this command to them. |
| 19 | `grep -rnE "FROM +transactions\b\|JOIN +transactions\b" apps/web/lib/trips*.ts apps/web/app/api/v1/trips apps/web/app/api/v1/transactions/\[id\]/trip --include=*.ts --exclude=*.test.ts; echo "grep-exit=$?"` | `grep-exit=1` (every ledger read goes through `visibleTransactions(...)`, never the bare table; the same caveat on store paths applies) |

### Named test cases
**Contract tests, `packages/contracts/trips.test.ts` (new):**
- **T1A-C1.** A valid trip create body parses for each of the three precisions. A precision/format mismatch (`precision: 'month'` with `2027-04-15`), a non-calendar value (`2027-02-30`, `2027-13`), end before start and years outside 2000 to 2100 are refused.
- **T1A-C2.** Estimate text: `"0"`, `"1200"`, `"1200.5"`, `"1200.50"` accepted; `""`, `"-1"`, `"1e3"`, a comma-grouped string built at runtime (A0.1), `"1.005"`, a JSON number `1200` and an 11-whole-digit string refused.
- **T1A-C3.** Kind enum accepts exactly `flight`, `hotel`, `car_rental`, `tickets`, `other`; anything else is refused. Name, label and note limits of S13 hold at their edges (80 accepted, 81 refused; empty name refused; empty note accepted).
- **T1A-C4.** Response schemas are strict: an extra key on a trip, line or charge object is refused; every money field must be text with exactly two decimals; `budget` and `gap` of the roll-up accept `null` and nothing else for absence.
- **T1A-C5.** The caps exported by the contract equal 50 (lines), 100 (candidates), 200 (picker options); the Travel name constant equals the string `Travel`.

**Pure tests, `apps/web/lib/domain/trips.test.ts` (new), with `today` injected:**
- **T1A-U1 (period ends).** Day `2027-04-12` ends `2027-04-12`; month `2027-04` starts `2027-04-01`, ends `2027-04-30`; `2028-02` ends `2028-02-29`; `2027-02` ends `2027-02-28`; `2100-02` ends `2100-02-28`; year `2027` runs `2027-01-01` to `2027-12-31`; a month start with a month end `2027-04` to `2027-06` ends `2027-06-30`.
- **T1A-U2 (tab boundary).** With `today = 2027-04-30`: a day trip ending `2027-04-30` is Upcoming; ending `2027-04-29` is Past; month `2027-04` is Upcoming; month `2027-03` is Past; with `today = 2027-12-31` year `2027` is Upcoming and with `today = 2028-01-01` year `2027` is Past; a trip from `2027-03` to `2027-05` is Upcoming on `2027-05-31` and Past on `2027-06-01`.
- **T1A-U3 (ordering).** Upcoming and Past orders of S4 are exact, including three trips with equal start and end that fall back to `id`, and a year trip against a month trip starting in January.
- **T1A-U4 (roll-up year).** A trip `2026-12` to `2027-01` counts in 2026 and not in 2027; a year trip `2027` counts in 2027; `defaultRollupYear('2026-12-31')` is 2027 and `defaultRollupYear('2027-01-01')` is 2028; spans-two-years is true for the first and false for the second.
- **T1A-U5 (money text).** Estimate parse and normalisation to two decimals (`"1200.5"` becomes `"1200.50"`); difference `estimate - actual` by decimal-text arithmetic never through a JS number: `0.10 - 0.30` gives `"-0.20"`, a 12-digit value keeps every digit, `"100.00" - "60.00"` is `"40.00"`, and a negative actual `"-40.00"` against `"0.00"` gives difference `"40.00"`.
- **T1A-U6 (gap).** `gap = budget - planned` (positive, negative, zero), and `null` budget gives `null` gap, never a gap against zero.
- **T1A-U7 (labels).** `periodLabel` for each precision, one-unit and multi-unit, is produced without a `Date` parse; a `2027-01-01` day label does not read `Dec 31`.

**UI source tests, `apps/web/lib/tripsUi.test.ts` (new), in the style of `loyaltyBalancesUi.test.ts`:**
- **T1A-UI1.** The Sidebar source has a `Trips` item with `href: '/trips'`, and `/travel` and `/budget` entries are still present and unchanged in label.
- **T1A-UI2.** `app/trips/page.tsx` reads the tab from `searchParams`, defaults to `upcoming`, renders both tabs, and reads `today` from Postgres (`CURRENT_DATE`), with no `new Date()` in the page's tab decision.
- **T1A-UI3.** Every `<input`, `<select` and `<textarea` in the new trips components carries `text-base sm:text-sm` (a scan: no field class without it).
- **T1A-UI4.** The Trip picker is rendered by the transaction detail sheet only when the row's category is the Travel constant OR the picker's own read says the row already has a link; the visibility condition is not on category alone. The sheet source still contains `CategoryPicker` and its `setCategory` call unchanged.
- **T1A-UI5.** No `.reduce(`, `+=` or `Number(` over a money field in the new trips components (money arrives summed, as text).
- **T1A-UI6.** A delete of a trip is behind a confirmation control in the source (no one-tap trip delete).

**Integration tests, `apps/web/app/api/v1/trips/trips.test.ts` (new; route handlers called directly with `NextRequest`, real store, the scratch DB, every row seeded raw by the test and cleaned in foreign-key order; style of `loyaltyDelete.test.ts`):**
- **T1A-I1 (create and shape).** Create day, month and year trips. `GET /trips/[id]` returns exactly the schema from C4 with `periodStart`, `periodEnd`, `tab`, `periodLabel`; a response parses with the contract schemas; no `plaid_raw`, account number or token text appears in any body.
- **T1A-I2 (arithmetic).** Seed a trip with lines A (estimate `"500.00"`), B (`"250.50"`) and C (`"0"`). Seed charges: `100.00` and `-40.00` on A, `300.50` on B, `75.25` unplaced, `-10.00` unplaced. Assert exact text: A actual `"60.00"` difference `"440.00"`; B actual `"300.50"` difference `"-50.00"`; C actual `"0.00"`, `chargeCount` 0; unplaced actual `"65.25"`; trip estimate `"750.50"`, trip actual `"425.75"` (60.00 + 300.50 + 65.25), difference `"324.75"`. The trip actual equals the sum of line actuals plus unplaced exactly, and the trip estimate equals the sum of line estimates.
- **T1A-I3 (refund-only is negative, not zero).** A line holding only a `-40.00` charge returns actual `"-40.00"`, `chargeCount` 1; a line holding `25.00` and `-25.00` returns `"0.00"` with `chargeCount` 2 (distinct from the empty line's `chargeCount` 0).
- **T1A-I4 (tabs).** With the fixed 2001 and 2099 trips (plus a month-precision 2099 trip and a year-precision 2001 trip), `tab=upcoming` returns exactly the 2099 trips in S4 order and `tab=past` exactly the 2001 trips in S4 order; none appears in both; `tab=` missing or `tab=other` is 400 `INVALID_INPUT`.
- **T1A-I5 (roll-up).** Seed trips with estimates in years 2098 (two trips), 2099 (one trip) and a trip `2098-12` to `2099-01`. `GET /trips/rollup?year=2098` returns `planned` = the exact sum of the three trips that START in 2098, `tripCount` 3, and does not include the 2099-only trip; `year=2099` excludes the two-year trip. With a seeded `Travel` budget row the body has `budget` equal to its `annual_budget` text and `gap = budget - planned` exactly; a second `Travel` row in the other landscape adds to `budget`; a `Travel` row with `exclude_from_budget = TRUE` or `is_income = TRUE` does not. With no qualifying row the body has `budget: null`, `gap: null` and `planned` unchanged. A year with no trips has `planned: "0.00"`, `tripCount: 0`. `year=1999`, `year=2101`, `year=abc` and `year=2027.5` are 400 `INVALID_INPUT`. The seeded rows are removed and `budget_categories` is byte-identical (a `row_to_json` snapshot) before and after every roll-up call.
- **T1A-I6 (link, move, unplace).** `PUT /transactions/[id]/trip` with `{tripId, lineId}` links; the trip detail lists it on that line. A second `PUT` with another trip and `lineId: null` moves it: it is gone from the first trip, present and unplaced on the second; a direct SQL count of link rows for the transaction is exactly 1 after every call. `PUT` with a `lineId` that belongs to a different trip is 400 `INVALID_INPUT` and the previous link is unchanged (read back).
- **T1A-I7 (database refuses what the route would).** A raw second link row for an already-linked transaction fails with a unique violation; a raw link to a line of another trip fails. (Asserts that the invariants are in the database, not only the route.)
- **T1A-I8 (link survives a category change).** A linked row's `mapped_category` is changed by a raw `UPDATE` to `Dining` and then to `NULL`: the trip detail still lists it and still sums it; `GET /transactions/[id]/trip` still returns the link. A Travel-category row with no link: `GET` returns link `null` and the options list. A non-Travel row with no link: `PUT` still succeeds (the server has no category rule, S9), proving the sheet rule is a UI rule only.
- **T1A-I9 (gift masked, recipient).** Seed a gift (a `gifts` row with `reveal_date` in 2099 and `gift_transactions` for the transaction `ZQ1AGIFT`, giver user A, recipient user B) and an ordinary Travel charge `ZQ1APLAIN`, both linked to one trip by the giver. As the recipient: the trip detail does not list the gift charge, `chargeCount` and every sum exclude it exactly (the totals equal those of the ordinary row alone), `GET /trips/[id]/candidates` for an unlinked second gift row omits it, `PUT /transactions/<gift id>/trip` is 404 `NOT_FOUND` with a body byte-identical to the 404 for a non-existent id, `DELETE /transactions/<gift id>/trip` is the same 404, and no response body contains `ZQ1AGIFT`, the gift merchant criterion or the label text `Gift`'s masked row text. A third user behaves as the recipient.
- **T1A-I10 (gift masked, giver, and after reveal).** As the giver the same trip lists the gift charge with its real text and the totals include it. With `reveal_date` moved to yesterday the recipient lists and sums it too (so the masking is the read path's, evaluated at read time, not a stored copy). Moved back to 2099 it is masked again.
- **T1A-I11 (ineligible rows).** A `hidden = TRUE` row, a row with `transfer_group_id` set, and a row on a `track_transactions = FALSE` account each: `PUT` is 400 `INVALID_INPUT`; if linked by raw SQL they are absent from the trip detail, from `chargeCount` and from every sum, and they come back when the flag is cleared. A row whose category has `exclude_from_budget = TRUE` is still assignable and counted (S10).
- **T1A-I12 (candidates).** `candidates` returns only Travel-category, visible, eligible rows that are on no trip, ordered `date` descending then `id` descending, at most 100 (seed 101, get 100, the oldest one absent); a row already on this trip or on another trip is absent; a non-Travel row is absent; rows are not reordered by the trip's dates (a seeded row dated inside the trip's period and a newer row outside it come back newest first).
- **T1A-I13 (deletion).** Deleting a line: its charges remain on the trip and appear as unplaced, totals unchanged except moving between the line and the unplaced figure. Deleting a trip: its lines and links are gone (direct SQL counts 0), the linked transactions still exist with every column byte-identical (`row_to_json` snapshot before and after), and a roll-up for its year drops by exactly its estimate. Unknown trip or line id is 404; a line id belonging to another trip on `DELETE /trips/[id]/lines/[lineId]` is 404 and the other trip's line survives. `DELETE /transactions/[id]/trip` on an unlinked visible row is 200 and changes nothing.
- **T1A-I14 (validation and caps).** Malformed ids (`abc`, `0`, `-1`, `01`, `1.5`) are 400 `INVALID_INPUT`; an id of `2**30` is 404 `NOT_FOUND`; the 51st line is 400 and the first 50 are kept; every S14 bad estimate is 400 and nothing is stored; a `PATCH` that makes end earlier than start is 400 and the stored trip is unchanged; a `PATCH` changing precision with values in the old format is 400.
- **T1A-I15 (auth).** No credential 401 on every route. A read-scope bearer token gets 200 on the `GET` routes and 403 `INSUFFICIENT_SCOPE` on every write, each leaving `trips`, lines and links byte-identical. The second user (a peer) reads and edits the owner's trips.
- **T1A-I16 (no side effects).** After every call in this file `transactions` and `budget_categories` for the suite's fabricated rows are byte-identical to the snapshot taken after seeding (no write to either), and the picker options list is at most 200 long, Upcoming first.

**HARNESS (acceptance #14), asserted in the DOM by the scratch harness at 1440 px and at 390 px with touch emulation (`pointer: coarse`):**
- (a) `/trips` and `/trips?tab=past`, `/trips/<id>` and the transaction sheet with the Trip picker open: `document.documentElement.scrollWidth <= window.innerWidth`.
- (b) Every `input`, `select` and `textarea` in the add-trip form, the add-line form and the sheet picker has computed `font-size >= 16px` at 390 px.
- (c) The Upcoming tab lists only the seeded Upcoming trips and the Past tab only the Past ones; the roll-up block shows the year, the planned figure and "—" for the Travel budget when none is seeded, and shows the gap text of the Conventions section when one is.
- (d) A sheet opened from a seeded Travel-category row shows the Trip picker; a sheet from a non-Travel row without a link shows no Trip picker; a sheet from a non-Travel row that is linked shows the picker with the current trip selected.
- (e) A line with no charges shows "—" as its actual and a line with charges shows a cent-formatted actual and a difference.
- (f) The sidebar contains the item `Trips` linking `/trips`.

**HTTP step H26 in `apps/web/scripts/gifts-surface-check.mjs`** (each probe prints one `H26 PASS …` line):
1. As the recipient, `/trips`, `/trips?tab=past` and `/trips/<id>` of a seeded trip holding the scenario's gift charge as well as the ordinary charge return 200 and do not contain the canary text; the ordinary charge's token is present on `/trips/<id>`.
2. As the giver, `/trips/<id>` contains the canary.
3. As the recipient, `GET /api/v1/trips/<id>` and `GET /api/v1/trips/<id>/candidates` bodies do not contain the canary, by cookie and by read token.
4. As the recipient, `PUT /api/v1/transactions/<gift id>/trip` is 404 and the link is not created.
5. With the reveal date yesterday the recipient's trip page and `GET /api/v1/trips/<id>` contain the canary (and masked again when moved back).
6. `/trips` totals are identical for giver and recipient on a trip that has no gift charge (a numeric check that masking does not move unrelated figures), and 401 with no credential on every probed route.

The H1 comparison needs the `PAGES` table of the script to carry `app/trips/page.tsx` and `app/trips/[id]/page.tsx` with their classes. `app/trips/[id]/page.tsx` shows ledger text and is `text-bearing` (scenario `H2`, and it joins `ROW_PAGES` or H26 covers it as above). `app/trips/page.tsx` carries no charge text and is `numeric-only`.

## Negative controls
| # | Rule | Input that must be rejected or excluded | Asserted by |
|---|---|---|---|
| 1 | A gift-masked charge is never listed, totalled or assignable for the viewer it is masked from | A transaction held by an unrevealed gift, linked by the giver, viewed and assigned as the recipient and a third user | #8 I9, #9, #11 H26 |
| 2 | Masking is by the read path at read time | The same row after the reveal date moves back and forth | #8 I10, #11 H26 probe 5 |
| 3 | A masked or unknown id is indistinguishable | `PUT` and `DELETE` on a masked id vs on a non-existent id return byte-identical 404 bodies | #8 I9 |
| 4 | Transfers are not trip spending | A row with `transfer_group_id` set: not assignable, not summed even if linked by raw SQL | #8 I11 |
| 5 | Hidden and untracked-account rows are not trip spending | A `hidden = TRUE` row and a `track_transactions = FALSE` row | #8 I11 |
| 6 | Actual is net of refunds | A `-40.00` refund beside a `100.00` charge must read `"60.00"`, not `"100.00"` and not `"140.00"` | #8 I2, I3 |
| 7 | A refund-only line is negative, a charge-less line is empty | `"-40.00"` with `chargeCount` 1 vs `"0.00"` with `chargeCount` 0 and a "—" in the UI | #8 I3, #14 (e) |
| 8 | A transaction is on at most one trip | A second link row for one transaction | #8 I6, I7 |
| 9 | A line belongs to its trip | A `lineId` of another trip on a `PUT`; a raw link row to another trip's line | #8 I6, I7 |
| 10 | A link survives a category change | `mapped_category` changed to another value or `NULL` must not drop the link or the sum | #8 I8 |
| 11 | The sheet picker is not a category rule | A non-Travel unlinked row must not show the picker, a non-Travel linked row must | #5 UI4, #14 (d) |
| 12 | Linking never writes the ledger or the budget | Any change to `transactions` or `budget_categories` after any call | #8 I16, #18 |
| 13 | Deleting a trip never deletes a transaction | Row snapshot of linked transactions before and after the trip delete | #8 I13 |
| 14 | Deleting a line does not release its charges | A charge of a deleted line must be unplaced on the trip, not gone | #8 I13 |
| 15 | Period end by precision, not by start | Month `2028-02` ends the 29th; month `2100-02` ends the 28th; year ends 31 Dec | #5 U1 |
| 16 | The boundary day belongs to Upcoming | A trip ending today must be Upcoming; ending yesterday must be Past | #5 U2 |
| 17 | A two-year trip counts once, in its start year | `2026-12` to `2027-01` must not appear in the 2027 roll-up | #5 U4, #8 I5 |
| 18 | No Travel budget is not a zero budget | No qualifying category row gives `budget: null`, `gap: null`, never `"0.00"` | #8 I5, #5 U6 |
| 19 | The roll-up applies the `/budget` category filters | A `Travel` row with `exclude_from_budget = TRUE` or `is_income = TRUE` adds nothing | #8 I5 |
| 20 | Estimate text is strict | `"-1"`, `"1e3"`, comma-grouped (A0.1), `"1.005"`, `""`, a JSON number | #4 C2, #8 I14 |
| 21 | Differences are exact decimals | `0.10 - 0.30` must be `"-0.20"`, never `-0.19999…` | #5 U5 |
| 22 | The trip estimate is only the sum of lines | A trip payload with a trip-level typed budget field is refused (strict schema) | #4 C4 |
| 23 | Candidates are Travel, unlinked, newest first, capped | A non-Travel row, an already-linked row, the 101st row | #8 I12 |
| 24 | Candidates are not date-ranked (that is TR1b) | A newer row outside the trip dates must come before an older row inside them | #8 I12 |
| 25 | Read-scope tokens cannot write | A read-scope bearer token on `PUT`, `POST`, `PATCH`, `DELETE` | #8 I15 |
| 26 | Every page and route is registered, not exempted | An unlisted `page.tsx` or `route.ts` under trips | #10 |
| 27 | Ledger reads use the read path | A bare `FROM transactions` or `JOIN transactions` in trip code | #19, #10 (W1) |
| 28 | Fields stay 16 px on touch | A new field class without `text-base sm:text-sm`; a computed size under 16 px | #5 UI3, #14 (b) |
| 29 | No sideways scroll on a phone | `scrollWidth > innerWidth` at 390 px | #14 (a) |
| 30 | `/budget`, `/travel`, loyalty routes and the transaction handlers are untouched | Any diff in them | #15, #16 |
| 31 | No money-looking figure in tracked files | A comma-grouped number or `$<digit>` in an added line | #17 |

## Evidence required
- **EVIDENCE.md** in the task directory: the exact commands and exit codes of #1 to #19; the real table names of T2; the scratch harness path; both PNG paths (desktop and phone), viewed by the orchestrator; the `h.txt` H26 lines; the final `Test Files` and `Tests` counts of #6, #8 and #9.
- **Migration log:** `node-pg-migrate up` on the empty scratch DB, then a raw-SQL demonstration that the two database invariants (one trip per transaction; line within its trip) refuse a violating insert, and that deleting a trip deletes lines and links and leaves the `transactions` row.
- **Sample computed output** over fabricated data: the I2 trip's detail payload and one roll-up payload with a Travel budget, a gap, and a trip spanning two years.
- **Mutation log.** For each mutation the implementer applies it, shows the named test failing, and reverts it. A mutation no test catches is a G2 failure.
  - M1: sum only positive charges (gross outflow). Killed by I2, I3.
  - M2: read charges from bare `transactions` instead of the read path. Killed by I9 and #19.
  - M3: drop the `gift_masked` filter from the totals but keep it in the list. Killed by I9.
  - M4: drop the `hidden` or the transfer filter. Killed by I11.
  - M5: `periodEnd >= today` becomes `>`. Killed by U2.
  - M6: month precision ends on the 30th always. Killed by U1.
  - M7: roll-up by end year instead of start year. Killed by U4, I5.
  - M8: remove the `exclude_from_budget` / `is_income` filters on the Travel budget. Killed by I5.
  - M9: `gap = planned - budget`. Killed by U6, I5.
  - M10: absent budget returns `"0.00"`. Killed by U6, I5.
  - M11: a move inserts a second link rather than replacing. Killed by I6.
  - M12: accept a `lineId` from another trip. Killed by I6, I7.
  - M13: deleting a trip nulls or deletes the linked transaction's category. Killed by I13.
  - M14: deleting a line releases its charges. Killed by I13.
  - M15: picker visibility by category alone (hide when linked and non-Travel). Killed by UI4, #14 (d).
  - M16: remove the 404 for a masked id on `PUT` (return 400 or success). Killed by I9.
  - M17: JS `number` arithmetic for the difference. Killed by U5.
  - M18: drop `INSUFFICIENT_SCOPE` on one write route. Killed by I15.
  - M19: candidates sorted by date proximity to the trip. Killed by I12.
  - M20: a new field without `text-base`. Killed by UI3.
- **Screenshots** (desktop and phone) of `/trips` Upcoming with roll-up, Past, a trip page with lines and charges, and the sheet with the Trip picker.

## Failure modes to test
- **Sign inversion.** Actual computed as `-SUM(amount)` or gross of refunds, so a cancelled booking inflates a trip; difference computed as `actual - estimate`, flipping the over/under colour.
- **Float artifacts.** `0.1 + 0.2` style errors in a sum or difference; `Number("12345678901234.56")`; `toFixed` on text; an estimate typed as `1200.5` shown with one decimal.
- **Null versus zero.** A charge-less line rendered as zero dollars (reads as "spent nothing and confirmed"), or a line netting to zero rendered "—"; a missing Travel budget rendered as zero dollars with a huge "gap"; a trip with no lines showing a 0 estimate as if planned.
- **Gift leaks.** A masked row's merchant in the candidate list; a masked row counted in `chargeCount` while hidden from the list (the count discloses it); a masked row's existence leaked by a 400 vs 404 difference or by a different error message; totals read from bare `transactions`; the roll-up or list counting a masked row; a masked row shown to a third user; the sheet picker listing a masked row's trip name to the recipient.
- **JOIN multiplication.** Joining lines and charges in one query so a trip with 3 lines and 4 charges has its estimate multiplied by the charge count, or a charge counted once per line; a `LEFT JOIN` to `gift_transactions` repeating rows. Use `EXISTS` for membership questions. I2 asserts exact totals with several lines and charges to catch it.
- **Date precision.** A month-precision trip classed Past on its last day; a year trip Past from 1 Jan of that year because the start was used; February in a leap year and in 2100; `new Date('2027-04')` parsed in UTC and shown a day or a month early in a western time zone; `periodLabel` for a one-month trip reading as a range.
- **Roll-up.** A two-year trip counted in both years or in the end year; the default year computed from a JS clock rather than Postgres `today`; `annual_budget` of a `Travel` row in the other landscape ignored; a `Travel` row with `exclude_from_budget` counted; a budget compared per month.
- **Travel identification.** A case-different category `travel` or a `Travel ` with trailing space treated as Travel (the name match is exact, as `/budget`'s join); a renamed category silently turning every candidate list empty (the list says why in words rather than showing a blank).
- **Link semantics.** A move that creates a second row for one transaction under concurrency (the unique constraint must decide, not a read-then-write in the route); a `PUT` with the same trip and line twice being an error rather than a no-op; a line deleted while a charge is being placed on it (the database keeps the invariant); a link to a transaction deleted by a later sync (tombstones: the link goes with the row, and no orphan appears in a total); a dormant link counted after a row is hidden.
- **Deletion.** A trip delete cascading into `transactions`; a line delete orphaning charge links with a dangling line id; a delete answering 200 for an unknown id.
- **Empty and single.** A trip with no lines, no charges; a `periodLabel` for equal start and end; the roll-up for a year with no trips; the Upcoming tab with no trips (an empty-state sentence, not an empty table).
- **Picker.** Picker shown for any category; hidden for a linked row after its category changed (the link invisible); option list not including a Past trip a late charge belongs to; the previous row's trip left in a reused sheet; the picker saving the category as a side effect; the sheet re-fetching nothing after a link and showing stale state when reopened.
- **Auth and scope.** A read-scope token able to link a charge; a route missing from the registry; a write route restricted to browser sessions only so the second user is refused.
- **Phone.** A long trip name or line label forcing a sideways scroll at 390 px; a table where a card list is needed; the select field under 16 px zooming iOS; the roll-up block clipped by the viewport; the picker wider than the sheet.
- **Layout and cost.** One `/trips` list query per trip (N+1) instead of one query for all totals; an unbounded charge list on a very long trip (no cap is set by the spec, so the page must still render a trip of 500 charges without a timeout, and the test seeds 120).

## Rollback
The commit is revertible. Revert the commit and drop the new tables with the migration's `down` (or, if the repo convention provides none for `.sql` migrations, `DROP TABLE` of the three new tables, links first, then lines, then trips, and remove the migration's row from the migration table). No `transactions` or `budget_categories` row was ever written by this task, so no ledger data needs restoring. Remove the registry entries, the H26 step and its `PAGES` rows, restore `OK H1-H25` in `apps/web/lib/loyalty.test.ts` line 414, and remove the sidebar item. Drop the scratch DB with `dropdb --if-exists b8_tr1a_throwaway` and delete the scratch screenshot harness. A link created by the owner in production is lost on rollback (it exists only in the new tables); export it first by `SELECT` if it matters.

## G0 amendments (orchestrator, 2026-12-15)
- **A0.1** Comma-grouped estimate input: the test builds it at runtime (e.g. `['1', '200'].join(',')`), so no
  comma-grouped literal enters a tracked file and #17 stays clean. Spec prose scrubbed of `$`-figures likewise.
- **A0.2** T6 command adds `-not -path '*/.next/*'` (the only dataless files are iCloud conflict copies in
  `apps/web/.next`, which acceptance does not read; `rm -rf apps/web/.next/dev` still precedes live HTTP runs).
- **A0.3** #3 bar is `exit=0`; no warning baseline is recorded for this repo.
- **A0.4** Measured: T1 `1`; T3 `Tests 6 passed (6)` exit 0 (scratch DB migrated through `1793700000000`); T4
  port free, `OK H1-H25`, exit 0; T5 exit 0; T6 `0` with A0.2; T8 exit 0. #6 baseline: `Test Files 146 passed (146)`,
  `Tests 1564 passed (1564)` → expected after the task: at least 149 files, no failure.
