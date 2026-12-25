# MR1-refinance-rates — Mortgage rate history on /properties, loaded live from FRED
**Roadmap item:** outside ROADMAP.md §5 (owner request 2026-12-24, `plan/tasks/MR1-refinance-rates/ITEM.md`)
**Status:** FROZEN@G0
**Author:** spec-writer

## Goal
The /properties page header gets one icon button, "Refinance rates". It opens a dialog that shows the published history of two national 30-year fixed mortgage rates as two lines on one time axis: Optimal Blue's daily conforming series (FRED `OBMMIC30YF`) and Freddie Mac's weekly series (FRED `MORTGAGE30US`). Each series is described in words with its latest rate, that rate's date, and its age when stale. The data is requested from FRED on the server at the moment the dialog is opened, through a new `GET /api/v1/mortgage-rates`. Nothing is stored or cached anywhere. Without a usable `FRED_API_KEY` the dialog says the feature is not set up, and no outbound request is made.

### Decisions made by this spec
- **D1, route.** `GET /api/v1/mortgage-rates`, in `apps/web/app/api/v1/mortgage-rates/route.ts`. It takes no parameter and no body; any query string is ignored and never forwarded. It is not added to `MIGRATED_SEGMENTS` in `next.config.ts` and not to `PRE_AUTH_PATHS` in `proxy.ts`. The handler also calls `authorize` from `lib/requestAuth.ts` itself, first, before reading the environment, the database or the network. A read-scope bearer token may call it, because it is a GET.
- **D2, response schema.** New file `packages/contracts/mortgageRates.ts`, additive. All objects are strict. The body is `apiResponseSchema(MortgageRatesSchema)`.
  - Exported names: `MortgageSeriesIdSchema`, `MortgageSeriesReasonSchema`, `MortgageRatePointSchema`, `MortgageSeriesSchema`, `MortgageRatesSchema`, `MortgageRatesResponseSchema`, and their inferred types.
  - `MortgageRatesSchema` is a union on `state`: `{ state: 'not_configured' }` or `{ state: 'loaded', series: [Series, Series] }`.
  - `series` has exactly two elements, `OBMMIC30YF` first and `MORTGAGE30US` second, always, whatever their status.
  - A `Series` is a union on `status`: `{ id, status: 'ok', points, lastDate, staleDays }` or `{ id, status: 'unavailable', reason }`.
  - `points` is 1 to 100000 items of `{ date, rate }`, dates strictly ascending. `date` is a real calendar date `YYYY-MM-DD`. `rate` is the percent as the decimal string FRED published, matching `^[0-9]{1,2}(\.[0-9]{1,6})?$` and greater than zero.
  - `lastDate` equals the last point's date. `staleDays` is `null` or a positive integer.
  - `reason` is the closed set `rejected`, `rate_limited`, `upstream_error`, `timeout`, `network`, `too_large`, `bad_response`, `truncated`, `no_data`. No field anywhere carries free text from upstream.
  - The file is not added to `index.ts` or `CONTRACT_SCHEMAS`, and `package.json` needs no change. Consumers import `@b8/contracts/mortgageRates`.
- **D3, HTTP statuses.** Every response the handler produces carries `Cache-Control: no-store`.

| Case | Status | Body |
|---|---|---|
| No valid credential | 401 | error envelope, `UNAUTHENTICATED` |
| Key unset or malformed | 200 | `success: true`, `{ state: 'not_configured' }` |
| Both series ok, one failed, or both failed | 200 | `success: true`, `{ state: 'loaded', series }` |
| Unexpected server failure (for example the date query throws) | 500 | error envelope with code `INTERNAL_ERROR` and a fixed message that contains nothing from the caught error |

- **D4, key.** The route reads `process.env.FRED_API_KEY` on each request. A usable key matches `^[a-z0-9]{32}$` exactly, with no trimming. Anything else is "not configured": zero outbound calls and no date query. No other environment variable is read by any file of this task. The host and path cannot be overridden.
- **D5, module layout.**

| File | Role |
|---|---|
| `apps/web/lib/mortgageRatesFetch.ts` | Server-only fetcher. Exports `loadMortgageRates({ apiKey, fetchImpl, today, timeoutMs?, maxBytes? })`, which returns a Promise of exactly the `MortgageRates` value of D2 and does not reject on any upstream failure. Also exports `MORTGAGE_RATES_TIMEOUT_MS = 10000` and `MORTGAGE_RATES_MAX_BYTES = 4000000`. Reads no environment variable and no database. Imported only by the route and its own test. |
| `apps/web/lib/domain/mortgageRates.ts` | Pure, safe to import from the client. Parsing, staleness, range window and axis domains. Exports `MORTGAGE_SERIES_INFO` (D11) and `ratesChartView(series, range)` (D10). Contains no host name, no environment variable name and no wall clock. |
| `apps/web/app/api/v1/mortgage-rates/route.ts` | Auth, key, today, call, respond. Passes the global `fetch` as it is at request time. |
| `apps/web/components/MortgageRatesPopup.tsx` | The icon button and the dialog. |
| `apps/web/components/charts/MortgageRatesChart.tsx` | The chart. |

- **D6, the outbound request.** Exactly two requests per configured GET, one per series, made concurrently, with no retry.
  - Method `GET` to `https://api.stlouisfed.org/fred/series/observations`.
  - Query parameters are exactly `series_id`, `api_key`, `file_type=json`, `sort_order=asc`, `limit=100000`. No `observation_start`, so the full history is returned.
  - Request options: `cache: 'no-store'`, `redirect: 'manual'`, an `AbortSignal` that times out after `timeoutMs`. No body. No header other than optionally `Accept`.
  - The timeout covers connecting and reading the body.
  - The body is read with a running byte count. Reading stops once it exceeds `maxBytes`. Exactly `maxBytes` is accepted. A `Content-Length` header alone is not trusted.
- **D7, parsing and failures.** Each series is judged on its own.

| Condition | Result |
|---|---|
| HTTP 400 | `rejected` |
| HTTP 429 | `rate_limited` |
| Any other status that is not 200, including 3xx and 5xx | `upstream_error` |
| The timeout fired, before or during the body read | `timeout` |
| `fetch` or the body stream threw for another reason | `network` |
| Body longer than `maxBytes` | `too_large` |
| Not JSON; not an object; `observations` not an array; `count` not a non-negative integer; `count` smaller than the number of rows | `bad_response` |
| `count` greater than the number of rows returned | `truncated`. No partial history is shown. |
| No usable point remains after the row rules (including an empty array) | `no_data` |

  Row rules, applied after the `count` comparison, which counts raw rows:
  - A row is dropped if it is not an object, if `date` is not a real calendar date `YYYY-MM-DD`, or if `value` is not a string matching the D2 grammar with a value greater than zero. So `"."`, `""`, `"abc"`, `"1e1"`, `"-1"`, `"0"`, `"100"` and a value with surrounding spaces are all "no reading". They are never turned into 0.
  - Several usable rows for one date with identical value strings become one point. With differing value strings, that date is dropped entirely, so arrival order never decides.
  - Points are sorted by date ascending, whatever order upstream used.
  - All other upstream fields are ignored and never forwarded.
- **D8, today and staleness.** The route obtains today once per request from Postgres `CURRENT_DATE` as `YYYY-MM-DD` text and passes it to the fetcher. No pure function and no file of this task reads a wall clock. Age is `today` minus `lastDate` in whole calendar days.
  - `OBMMIC30YF` (daily): stale when age is 8 or more. An age of 7 is not stale, which covers weekends, a Monday or Thursday holiday and the one-day publication lag.
  - `MORTGAGE30US` (weekly): stale when age is 11 or more. An age of 10 is not stale, which covers a release moved by a holiday.
  - `staleDays` is the age when stale, otherwise `null`. A `lastDate` after today gives `null`.
- **D9, logging.** At most one `warn` line per unavailable series, through `createLogger`, carrying only the series id, the reason and optionally the numeric HTTP status. Never the URL, the key, the upstream body, or an error object, message, stack or cause. Nothing is thrown out of the fetcher that carries any of them. `next.config.ts` gains no `logging` setting, because fetch logging would print the URL with the key.
- **D10, range and axes.** `ratesChartView(series, range)` takes the response's `series` array and `'1y' | '5y' | 'all'`. It returns `null` when no series is `ok`, otherwise `{ rows, xDomain, yDomain }`.
  - `rows` has one entry per distinct date in the window, ascending: `{ x, date, daily?, weekly? }`, where `x` is UTC-midnight milliseconds and `daily` / `weekly` are `{ y, text }` for `OBMMIC30YF` / `MORTGAGE30US`. `text` is the published string. A series with no reading on that date has no value there (the key is absent or `undefined`). Nothing is carried forward, interpolated or set to 0.
  - The window is anchored on the latest point date among the `ok` series, not on today. `1y` keeps dates on or after that date minus one calendar year, `5y` minus five (29 February maps to 28 February). Both ends are inclusive. `all` keeps everything.
  - `yDomain` is `[max(0, min - pad), max + pad]` over the values in the window, with `pad = max((max - min) * 0.1, 0.25)`.
  - `xDomain` is the first and last `x` of the window. With a single date it is widened so its width is greater than zero.
  - The range is client-side over data already loaded. Changing it makes no request. It is `1y` on every open.
- **D11, fixed words.** `MORTGAGE_SERIES_INFO` is keyed by series id, each with `name`, `publisher`, `coverage`, `copyright`. The same `name` is used in the legend, the tooltip and the per-series block.

| Field | `OBMMIC30YF` | `MORTGAGE30US` |
|---|---|---|
| `name` | `30-year conforming, daily` | `30-year fixed, weekly` |
| `publisher` | `Optimal Blue` | `Freddie Mac` |
| `coverage` | `Average of actual rate locks on business days: conventional conforming 30-year fixed loans on single-unit owner-occupied homes, purchase and rate/term refinance, cash-out excluded. Not a second-home rate.` | `Weekly average from conventional conforming purchase applications, not refinance, published Thursdays. Owner occupancy is implied by Freddie Mac, not stated. Not a second-home rate.` |
| `copyright` | `Copyright Optimal Blue, LLC` | `Copyright Freddie Mac` |

  Dialog-wide text:
  - `Neither series is a second-home rate. Lenders usually price second homes and investment properties higher. Information only.`
  - `This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis.`
  - A link labelled `FRED API terms of use` to `https://fred.stlouisfed.org/docs/api/terms_of_use.html`, `target="_blank"`, `rel="noopener noreferrer"`.

  Both texts, the link and both copyright lines are visible without expanding anything, in every dialog state. No FRED or Federal Reserve logo.

  Reason messages:

| Reason | Message |
|---|---|
| `rejected` | `The rate source rejected the request. Check the key on the server.` |
| `rate_limited` | `The rate source is limiting requests. Try again in a minute.` |
| `upstream_error` | `The rate source returned an error.` |
| `timeout` | `The rate source did not answer in time.` |
| `network` | `The rate source could not be reached.` |
| `too_large`, `bad_response`, `truncated` | `The rate source sent a response that could not be read.` |
| `no_data` | `The rate source sent no readings.` |

- **D12, the icon and dialog.**
  - One button in the /properties header, immediately before the Add property control, present with zero properties and while the add form is open. `aria-label` and `title` are `Refinance rates`, `aria-haspopup="dialog"`, `data-rates-open`.
  - It is a button, not a link. The request is made only in its click handler and in the Retry handler, never on page load, hover, focus, render or in an effect. `app/properties/page.tsx` imports nothing from the fetcher and calls no rate function.
  - The dialog follows `LoyaltyHistoryPopup.tsx`: native `<dialog>`, `showModal()`, closed by Escape, the Close button and a backdrop click, focus returns to the icon, title `Refinance rates`, width `min(56rem, calc(100vw - 2rem))`, height bounded by the viewport with its own vertical scroll. Attribute `data-rates-dialog`.
  - On close the loaded data is dropped from component state and the chart is removed. Every open requests again. A late answer from an earlier open or retry is ignored.
  - This is a deliberate exception to the `uiux-promax` rule against client-side fetching of chart data.
- **D13, dialog states.**

| State | Shown |
|---|---|
| Loading | `Loading…` |
| `not_configured` | `Rate data is not set up on this server. See docs/DEPLOY.md.` No chart, no Retry. The variable name does not appear in client code. |
| Request failed (network failure, non-200 status, or a body that does not parse) | `Rates could not be loaded.` in `text-red-500 text-sm` with `role="alert"`, and a `Retry` button. |
| Partial | The chart with the one available line, the other series' block showing its D11 message and no rate or date, and a `Retry` button. |
| Both unavailable | Both blocks with their messages, a `Retry` button, no chart. |
| Ready | Chart, range control, legend, both series blocks. No Retry. |

  Each series block has `data-rates-series="<id>"` and shows name, publisher, coverage, and when `ok` the latest rate as the published string followed by `%`, its date, and `N days old` only when `staleDays` is not null.
- **D14, chart.**
  - Recharts, `ResponsiveContainer width="100%"`, height 260, and 200 below `sm`. Grid `strokeDasharray="3 3"` stroke `#f0f0f0`. Numeric time x axis, ticks formatted in UTC. Percent y axis using D10's domain, tick labels ending in `%`, not forced to zero.
  - Straight line segments between consecutive readings of the same series (not a step line). A series with exactly one point in the window shows a visible dot. No animation.
  - `OBMMIC30YF` is a solid line in a new additive token `NEUTRAL_STRONG_HEX = '#475569'` in `lib/chartColors.ts`. `MORTGAGE30US` is a dashed line (`strokeDasharray` `6 4`) in the existing `NEUTRAL_HEX`. No blue, violet, red, amber, green or orange, because each already means something here. The legend (`data-rates-legend`) shows each line style beside its name, so dash and name distinguish the series without colour.
  - The tooltip (`data-rates-tip`) shows the date, then one line of name and rate for each series that has a reading on that date, and nothing for a series that does not.
  - The range control is three buttons `1 year`, `5 years`, `All`, inside `data-rates-range`, with `aria-pressed`, styled as `uiux-promax` toggle buttons.
- **D15, documentation.** `.env.local.example` gains a commented block ending in the line `FRED_API_KEY=` (empty). In the same file, the clause `— the app's only outbound surface` is removed from the alerts comment, because it is already untrue. `docs/DEPLOY.md` gains a short section: where to get a key, that it goes in `apps/web/.env.local` on the server, that the web process must be restarted, that without it the dialog says it is not set up, and that FRED's terms forbid storing the data.

## Non-goals
- No storage of any rate: no table, no migration, no `db/schema.sql` change, no file, no in-memory or framework cache, no `unstable_cache`, no `revalidate`, no `'use cache'`, no `localStorage`, `sessionStorage` or IndexedDB, no service worker change.
- No scheduled job, daily-job step, backfill, alert, push, digest entry or dashboard card.
- No "last good value" kept or shown after a failed load.
- No typed spread, target rate, the owner's own loan or rate, savings or payment arithmetic, or advice on whether to refinance.
- No second-home rate, estimate, adjustment or markup derived from either series.
- No other FRED series, no series picker, no other data source, no scraping.
- No per-property icon and no change to `/properties/[id]`.
- No exposure to the chat agent, MCP or any other consumer.
- No new dependency. No change to `proxy.ts`, `next.config.ts`, `public/sw.js`, `AddPropertyForm.tsx`, `lib/mailConfig.ts` (its comment stays) or `scripts/gifts-surface-check.mjs` (it has no route table, this task adds no page, and its final line therefore stays `OK H1-H27`, so the pin in `lib/loyalty.test.ts` does not change).
- No CSV, export, zoom, brush or downsampling.
- No edit to `plan/QUEUE.md` by the implementer, and no edit to any file under `plan/tasks/FW1-fare-watch/` or any other FW1 work in this checkout.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| `packages/contracts/mortgageRates.ts` | New file (D2) | additive |
| `packages/contracts/mortgageRates.test.ts` | New file | additive |
| migrations, `db/schema.sql` | none | — |

### Every file this task may change
New:
- `packages/contracts/mortgageRates.ts`
- `packages/contracts/mortgageRates.test.ts`
- `apps/web/lib/domain/mortgageRates.ts`
- `apps/web/lib/domain/mortgageRates.test.ts`
- `apps/web/lib/mortgageRatesFetch.ts`
- `apps/web/lib/mortgageRatesFetch.test.ts`
- `apps/web/lib/mortgageRatesUi.test.ts`
- `apps/web/app/api/v1/mortgage-rates/route.ts`
- `apps/web/app/api/v1/mortgage-rates/mortgageRates.test.ts`
- `apps/web/components/MortgageRatesPopup.tsx`
- `apps/web/components/charts/MortgageRatesChart.tsx`
- `plan/tasks/MR1-refinance-rates/harness.mjs` and `EVIDENCE.md`

Existing:
- `apps/web/app/properties/page.tsx` (the icon in the header)
- `apps/web/lib/giftSurfaceRegistry.ts` (one `ROUTES` line: `{ file: 'app/api/v1/mortgage-rates/route.ts', classes: ['no-transaction-data'] }`; required by test W4 in `lib/giftSurfaceWiring.test.ts`)
- `apps/web/lib/chartColors.ts` (one new export)
- `.env.local.example`
- `docs/DEPLOY.md`

The last three of these registry and documentation files (`giftSurfaceRegistry.ts`, `.env.local.example`, `docs/DEPLOY.md`) may also carry FW1 hunks. Only this task's hunks are committed with it.

## Conventions this task must honor
- **Sign:** no money and no ledger amount is involved. A rate is a positive percent. There is no sign normalisation.
- **Rounding:** none. Every displayed rate and every payload rate is the published string. A JS number is used only for plotting position and axis domains. No difference, average or derived rate is computed.
- **Landscape + exclusions:** not applicable. No file of this task reads `transactions`, `accounts` or `properties` for rate purposes, so `operational` / `capital`, `hidden` and `exclude_from_budget` have no role.
- **Null semantics:** a missing reading is absent, never 0. An unavailable series has no `points`, `lastDate` or rate, and the screen shows its reason message, never `0%` or `—%`. `staleDays: null` means no age text.
- **Fixtures:** fabricated only, and plainly so (rates such as `11.111`, `12.222`, `33.000`, dates in 1990 to 2001, except the database-relative dates of I7). The fake key is `'zqmr1keycanary' + '0'.repeat(18)`. No real key, loan, balance or rate of the owner's, and no money figure, in any tracked file.
- **Inputs:** the task adds no typed form field, so the 16 px input rule does not apply.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Postgres on the default local socket, able to create databases | **yes** | existing | `psql -d postgres -Atc "select 1"` → `1` | |
| T2 | Scratch DB `b8_mr1_throwaway` created and migrated | **yes** | `dropdb --if-exists b8_mr1_throwaway; createdb b8_mr1_throwaway; DATABASE_URL=postgresql://localhost/b8_mr1_throwaway npx node-pg-migrate up -m migrations` (if an unfinished FW1 migration in the tree fails, move nothing; record it and stop) | `psql -d b8_mr1_throwaway -Atc "select count(*) from information_schema.tables where table_name='auth_sessions'"` → `1` | |
| T3 | `tsx -e` can `require` a `.ts` module of this workspace | **yes** | existing devDependency | `(cd apps/web && npx tsx -e 'const m=require("./lib/domain/loyaltyHistory.ts"); console.log(typeof m.historyView)')` → `function` | |
| T4 | Ports 3197 and 9337 free | **yes** | existing | `lsof -nP -iTCP:3197 -iTCP:9337 -sTCP:LISTEN \| wc -l` → `0` | |
| T5 | Google Chrome present | **yes** | existing | `test -x "${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"; echo "exit=$?"` → `exit=0` | |
| T6 | No other `next dev` is running on `apps/web` (the FW1 session shares this checkout) | **yes** | coordinate, then `rm -rf apps/web/.next/dev` | `pgrep -fl "next dev" \| wc -l` → `0` | |
| T7 | No iCloud-evicted source files | **yes** | existing | `find apps/web packages/contracts -flags +dataless -not -path '*/node_modules/*' 2>/dev/null \| wc -l` → `0` | |
| T8 | A real FRED key or any live network call | **NO** | n/a | n/a | n/a |
| T9 | The browser harness | **yes, implementer creates** | `plan/tasks/MR1-refinance-rates/harness.mjs`, adapted from `apps/web/scripts/screenshots.mjs`: database `b8_mr1_screens`, ports 3197 and 9337, dev server started with `FRED_API_KEY=''`, PNG output to a temporary directory and never to `docs/`, the app's own `/api/v1/mortgage-rates` answered by CDP request interception with fabricated bodies, database dropped at the end | `node --check plan/tasks/MR1-refinance-rates/harness.mjs` | |

## Acceptance commands
All run from the repo root `/Users/andreianpilogov/Documents/b8/app`. `\|` inside a table cell is Markdown for `|`.

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false); echo "exit=$?"` | `exit=0` |
| 2 | `npx eslint packages/contracts/mortgageRates.ts packages/contracts/mortgageRates.test.ts apps/web/lib/domain/mortgageRates.ts apps/web/lib/domain/mortgageRates.test.ts apps/web/lib/mortgageRatesFetch.ts apps/web/lib/mortgageRatesFetch.test.ts apps/web/lib/mortgageRatesUi.test.ts apps/web/app/api/v1/mortgage-rates apps/web/components/MortgageRatesPopup.tsx apps/web/components/charts/MortgageRatesChart.tsx apps/web/app/properties/page.tsx apps/web/lib/giftSurfaceRegistry.ts apps/web/lib/chartColors.ts plan/tasks/MR1-refinance-rates/harness.mjs; echo "exit=$?"` | `exit=0` |
| 3 | `(cd apps/web && npx vitest run lib/domain/mortgageRates.test.ts lib/mortgageRatesFetch.test.ts lib/mortgageRatesUi.test.ts ../../packages/contracts/mortgageRates.test.ts --reporter=verbose); echo "exit=$?"` | `exit=0`, `Test Files  4 passed (4)`, and every id C1 to C4, D1 to D4, F1 to F6 and U1 to U4 below appears on a passing line |
| 4 | `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_mr1_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/mortgage-rates/mortgageRates.test.ts --reporter=verbose); echo "exit=$?"` | `exit=0`, ids I1 to I8 all pass |
| 5 | Block P1 | exactly the four lines shown under P1 |
| 6 | Block P2 | exactly the line shown under P2 |
| 7 | Block P3 | exactly the two lines shown under P3 |
| 8 | Block P4 | `null/null 8/null 10/null 11/11 null/null` |
| 9 | Block P5 | `false true true true` |
| 10 | `npm test; echo "exit=$?"` | `exit=0`, no failed file, including `lib/giftSurfaceWiring.test.ts` (W4). If a failure lies wholly in FW1's files, the orchestrator records the file and shows the same command green with those files excluded; no MR1 test may fail. |
| 11 | `npm run build; echo "exit=$?"` | `exit=0`, and the route list shows `/api/v1/mortgage-rates` marked dynamic (`ƒ`) |
| 12 | After #11: `grep -rlE "api\.stlouisfed\.org\|FRED_API_KEY" apps/web/.next/static; echo "leak-exit=$?"; grep -rl "not endorsed or certified" apps/web/.next/static \| head -1 \| wc -l` | `leak-exit=1`, then `1` (the second is the positive control that the client bundle was searched) |
| 13 | `cat apps/web/app/api/v1/mortgage-rates/route.ts apps/web/lib/mortgageRatesFetch.ts apps/web/lib/domain/mortgageRates.ts apps/web/components/MortgageRatesPopup.tsx apps/web/components/charts/MortgageRatesChart.tsx \| grep -oE "process\.env(\.[A-Za-z0-9_]+\|\[[^]]*\])?" \| sort -u` | exactly one line, `process.env.FRED_API_KEY` |
| 14 | `grep -nE "INSERT \|UPDATE \|DELETE \|writeFile\|appendFile\|unstable_cache\|use cache\|revalidate\|localStorage\|sessionStorage\|indexedDB\|new Date\(\)\|Date\.now" apps/web/app/api/v1/mortgage-rates/route.ts apps/web/lib/mortgageRatesFetch.ts apps/web/lib/domain/mortgageRates.ts apps/web/components/MortgageRatesPopup.tsx apps/web/components/charts/MortgageRatesChart.tsx; echo "exit=$?"` | `exit=1` |
| 15 | `ls migrations \| grep -ciE "mortgage\|fred\|refinanc"; grep -ciE "mortgage_rate\|mortgagerate\|stlouisfed\|fred_" db/schema.sql; grep -rliE "mortgageRates\|mortgage-rates\|stlouisfed" apps/web/scripts apps/web/instrumentation.ts apps/web/public apps/web/proxy.ts apps/web/next.config.ts; echo "exit=$?"` | `0`, `0`, no file name, `exit=1` |
| 16 | `grep -rlE "mortgageRatesFetch" apps/web/app apps/web/components apps/web/lib \| sort` | exactly `apps/web/app/api/v1/mortgage-rates/route.ts` and `apps/web/lib/mortgageRatesFetch.test.ts` (a UI test that names the path to forbid it must build the string from parts) |
| 17 | `grep -c "^FRED_API_KEY=$" .env.local.example; grep -c "only outbound" .env.local.example; grep -c "FRED_API_KEY" docs/DEPLOY.md` | `1`, `0`, at least `1` |
| 18 | `grep -c "app/api/v1/mortgage-rates/route.ts', classes: \['no-transaction-data'\]" apps/web/lib/giftSurfaceRegistry.ts` | `1` |
| 19 | `{ git diff -U0 -- apps/web/app/properties/page.tsx apps/web/lib/giftSurfaceRegistry.ts apps/web/lib/chartColors.ts .env.local.example docs/DEPLOY.md \| grep "^+"; cat packages/contracts/mortgageRates*.ts apps/web/lib/domain/mortgageRates*.ts apps/web/lib/mortgageRates*.ts apps/web/app/api/v1/mortgage-rates/*.ts apps/web/components/MortgageRatesPopup.tsx apps/web/components/charts/MortgageRatesChart.tsx plan/tasks/MR1-refinance-rates/harness.mjs; } \| grep -nE "[0-9]{1,3}(,[0-9]{3})+\|\\\$[0-9]"; echo "exit=$?"` | `exit=1`. A match that is only a SQL placeholder such as `$1` is not a figure; the orchestrator records it. |
| 20 | `node plan/tasks/MR1-refinance-rates/harness.mjs; echo "exit=$?"` | `exit=0`, printing `MR1 HARNESS OK desktop` and `MR1 HARNESS OK phone` (assertions B1 to B12 below) |

### Probe blocks
These call the public surface fixed in D5 and D10 and do not depend on the implementer's tests.

**P1** (key secrecy, request shape, not configured):
```
(cd apps/web && npx tsx -e '
const {loadMortgageRates}=require("./lib/mortgageRatesFetch.ts");
const {MortgageRatesSchema}=require("../../packages/contracts/mortgageRates.ts");
const key="zqmr1keycanary"+"0".repeat(18);
const logs=[]; for(const k of ["log","warn","error","info","debug"]) console[k]=(...a)=>logs.push(a.map(String).join(" "));
const out=(s)=>process.stdout.write(s+"\n");
(async()=>{
 const calls=[];
 const reject=async(u,i)=>{calls.push([String(u),i]); const e=new TypeError("fetch failed "+u); e.cause=new Error(String(u)); throw e;};
 const a=MortgageRatesSchema.parse(await loadMortgageRates({apiKey:key,fetchImpl:reject,today:"2001-06-09"}));
 out([calls.length,a.series.map((s)=>s.reason).join(","),(JSON.stringify(a)+logs.join("")).includes(key),logs.length>0].join(" "));
 const echo=async()=>new Response(JSON.stringify({error_code:400,error_message:"bad api_key "+key}),{status:400});
 const b=MortgageRatesSchema.parse(await loadMortgageRates({apiKey:key,fetchImpl:echo,today:"2001-06-09"}));
 out([b.series.map((s)=>s.reason).join(","),(JSON.stringify(b)+logs.join("")).includes(key)].join(" "));
 const u=new URL(calls[0][0]), i=calls[0][1], q=u.searchParams;
 out([u.origin+u.pathname,[...q.keys()].sort().join(","),[q.get("file_type"),q.get("limit"),q.get("sort_order")].join(","),calls.map((c)=>new URL(c[0]).searchParams.get("series_id")).sort().join(","),i.method||"GET",i.cache,i.redirect,i.signal instanceof AbortSignal,[...new Headers(i.headers||{}).keys()].filter((h)=>h!=="accept").length,i.body==null].join(" "));
 calls.length=0; const states=[];
 for(const bad of [undefined,"","abc",key.toUpperCase(),key+"a",key.slice(1)," "+key]) states.push((await loadMortgageRates({apiKey:bad,fetchImpl:reject,today:"2001-06-09"})).state);
 out([...new Set(states)].join(",")+" "+calls.length);
})();
')
```
Expected:
```
2 network,network false true
rejected,rejected false
https://api.stlouisfed.org/fred/series/observations api_key,file_type,limit,series_id,sort_order json,100000,asc MORTGAGE30US,OBMMIC30YF GET no-store manual true 0 true
not_configured 0
```

**P2** (failure reasons, size bound, timeout):
```
(cd apps/web && npx tsx -e '
const {loadMortgageRates}=require("./lib/mortgageRatesFetch.ts");
const key="zqmr1keycanary"+"0".repeat(18);
for(const k of ["log","warn","error","info","debug"]) console[k]=()=>{};
const body=(rows,count)=>JSON.stringify({count:count===undefined?rows.length:count,observations:rows.map(([date,value])=>({date,value}))});
const good=[["2001-06-08","11.111"]];
const pad=(n)=>body(good)+" ".repeat(n-body(good).length);
let pulls=0;
const cases={
 c400:()=>new Response("{}",{status:400}), c429:()=>new Response("{}",{status:429}),
 c302:()=>new Response(null,{status:302,headers:{location:"http://127.0.0.1:9/"}}), c503:()=>new Response("x",{status:503}),
 html:()=>new Response("<html>"), shape:()=>new Response("{\"count\":1}"),
 short:()=>new Response(body(good,2)), long:()=>new Response(body(good,0)),
 empty:()=>new Response(body([])), dots:()=>new Response(body([["2001-06-08","."]])),
 atcap:()=>new Response(pad(4000000)), overcap:()=>new Response(pad(4000001)),
 flood:()=>new Response(new ReadableStream({pull(c){ if(++pulls>200) c.close(); else c.enqueue(new Uint8Array(65536).fill(32)); }})),
 hang:(i)=>new Promise((_,no)=>i.signal.addEventListener("abort",()=>no(i.signal.reason))),
 stall:(i)=>new Response(new ReadableStream({start(c){i.signal.addEventListener("abort",()=>c.error(i.signal.reason));}})),
};
(async()=>{
 const alive=setTimeout(()=>{},30000), got=[];
 for(const name of Object.keys(cases)){
  const slow=name==="hang"||name==="stall";
  const r=await loadMortgageRates({apiKey:key,fetchImpl:async(u,i)=>cases[name](i),today:"2001-06-09",timeoutMs:slow?50:5000});
  got.push(name+"="+(r.series[0].status==="ok"?"ok":r.series[0].reason));
 }
 clearTimeout(alive);
 process.stdout.write(got.join(" ")+" stopped="+(pulls<160)+"\n");
})();
')
```
Expected:
```
c400=rejected c429=rate_limited c302=upstream_error c503=upstream_error html=bad_response shape=bad_response short=truncated long=bad_response empty=no_data dots=no_data atcap=ok overcap=too_large flood=too_large hang=timeout stall=timeout stopped=true
```

**P3** (bad rows, partial success, ranges, axis, gaps):
```
(cd apps/web && npx tsx -e '
const {loadMortgageRates}=require("./lib/mortgageRatesFetch.ts");
const {ratesChartView}=require("./lib/domain/mortgageRates.ts");
const key="zqmr1keycanary"+"0".repeat(18);
for(const k of ["log","warn","error","info","debug"]) console[k]=()=>{};
const rows=[["2001-06-08","13.333"],["2001-06-04","12.222"],["2001-06-05","."],["2001-06-06",""],["2001-06-07","abc"],["2001-06-01","1e1"],["2001-05-31","-1"],["2001-05-30","0"],["2001-02-30","11.111"],["2001-05-29","14.444"],["2001-05-29","15.555"],["2001-05-28","11.111"],["2001-05-28","11.111"]];
const f=async(u)=>new URL(String(u)).searchParams.get("series_id")==="OBMMIC30YF"
 ?new Response(JSON.stringify({count:rows.length,observations:rows.map(([date,value])=>({date,value}))}))
 :new Response("x",{status:500});
const ok=(id,p)=>({id,status:"ok",points:p.map(([date,rate])=>({date,rate})),lastDate:p[p.length-1][0],staleDays:null});
const series=[ok("OBMMIC30YF",[["1996-06-01","19.000"],["2000-06-14","14.000"],["2000-06-15","11.000"],["2001-06-15","12.000"]]),ok("MORTGAGE30US",[["1990-01-04","33.000"],["2001-06-07","13.000"]])];
(async()=>{
 const r=await loadMortgageRates({apiKey:key,fetchImpl:f,today:"2001-06-15"});
 const [d,w]=r.series;
 process.stdout.write([d.points.map((p)=>p.date+"="+p.rate).join(";"),d.lastDate,d.staleDays,w.status,w.reason,"points" in w].join(" ")+"\n");
 const v=["1y","5y","all"].map((g)=>ratesChartView(series,g));
 const none=[0,1].map((n)=>({id:series[n].id,status:"unavailable",reason:"network"}));
 process.stdout.write([v.map((x)=>x.rows.length+":"+x.yDomain.map((y)=>y.toFixed(2)).join(":")).join(" "),v[0].rows[1].daily===undefined,v[0].rows[1].weekly.text,ratesChartView(none,"1y")].join(" ")+"\n");
})();
')
```
Expected:
```
2001-05-28=11.111;2001-06-04=12.222;2001-06-08=13.333 2001-06-08 null unavailable upstream_error false
3:10.75:13.25 4:10.70:14.30 6:8.80:35.20 true 13.000 null
```

**P4** (staleness thresholds):
```
(cd apps/web && npx tsx -e '
const {loadMortgageRates}=require("./lib/mortgageRatesFetch.ts");
const key="zqmr1keycanary"+"0".repeat(18);
const f=async()=>new Response(JSON.stringify({count:1,observations:[{date:"2001-06-01",value:"11.111"}]}));
(async()=>{
 const got=[];
 for(const today of ["2001-06-08","2001-06-09","2001-06-11","2001-06-12","2001-05-31"]) got.push((await loadMortgageRates({apiKey:key,fetchImpl:f,today})).series.map((s)=>String(s.staleDays)).join("/"));
 process.stdout.write(got.join(" ")+"\n");
})();
')
```

**P5** (neither series calls itself a second-home rate):
```
(cd apps/web && npx tsx -e '
const {MORTGAGE_SERIES_INFO:m}=require("./lib/domain/mortgageRates.ts");
const all=Object.values(m);
console.log([all.some((s)=>/second|investment|vacation/i.test(s.name)),all.length===2,all.every((s)=>s.coverage.endsWith("Not a second-home rate.")),all.every((s)=>(s.coverage.match(/second[- ]home/gi)||[]).length===1)].join(" "));
')
```

### Named test cases
Contract, `packages/contracts/mortgageRates.test.ts`:
- **MR1-C1.** A valid `loaded` value (both ok; one unavailable; both unavailable) and `not_configured` parse.
- **MR1-C2.** Extra keys are refused at every level, including `message`, `url` or `apiKey` on an unavailable series.
- **MR1-C3.** Refused: one series, three series, swapped series order, an unknown reason, `points: []`, unsorted or duplicate dates, `lastDate` not equal to the last point, `staleDays` of 0 or negative.
- **MR1-C4.** Refused rates: `"."`, `""`, `"0"`, `"-1"`, `"1e1"`, `"100"`, the number `11.111`. Refused date: `2001-02-30`.

Domain, `apps/web/lib/domain/mortgageRates.test.ts`:
- **MR1-D1.** Every row rule of D7, including conflicting duplicates in both arrival orders giving the same result.
- **MR1-D2.** Staleness boundaries 7/8 (daily) and 10/11 (weekly), a future date, and an age across a month and a year end.
- **MR1-D3.** Range windows: the boundary date is included, the day before is excluded, a 29 February anchor, and the anchor taken from whichever `ok` series is newest, so a long-stale data set is never an empty `1y` window.
- **MR1-D4.** Axis: flat data gives a non-zero-height domain, the lower bound is above zero for data well above zero and never below zero, a single date gives a non-zero-width `xDomain`.

Fetcher, `apps/web/lib/mortgageRatesFetch.test.ts`:
- **MR1-F1.** The two constants have their D5 values. The request matches D6.
- **MR1-F2.** Every row of the D7 failure table.
- **MR1-F3.** One series failing leaves the other identical to its all-success result, in both directions.
- **MR1-F4.** Key canary: with `fetch` rejecting with an error whose message, stack and cause contain the full URL; with `fetch` throwing synchronously; with a 400 body echoing the key; with a 200 body echoing it in extra fields, in `value` and in `date`. The key appears in no returned value and no captured console output, and nothing rejects.
- **MR1-F5.** Unconfigured keys make zero calls.
- **MR1-F6.** Two consecutive calls make four `fetch` calls, and the second reflects changed upstream data.

UI source checks, `apps/web/lib/mortgageRatesUi.test.ts`:
- **MR1-U1.** `app/properties/page.tsx` renders the popup unconditionally (also with zero properties) and imports neither the fetcher nor the key name.
- **MR1-U2.** The popup's `fetch(` appears only inside a handler, never at module level, in render or in `useEffect`.
- **MR1-U3.** The chart imports `NEUTRAL_HEX` and `NEUTRAL_STRONG_HEX` from `@/lib/chartColors`, contains no `LANDSCAPE_HEX`, `STATUS_HEX`, `CASHFLOW_HEX` or line-colour literal, and gives exactly one of the two lines a dash pattern.
- **MR1-U4.** No string in the popup, chart or domain module matches `/should refinance|good time|you could save|recommend/i`, and every occurrence of `second home` or `second-home` is within the D11 sentences.

Route, `apps/web/app/api/v1/mortgage-rates/mortgageRates.test.ts` (handler called directly with a `NextRequest`; sessions seeded by the test with `ZQMR1` names and cleaned up; global `fetch` stubbed and counted, so an unstubbed call fails the test; `FRED_API_KEY` set or deleted per case and restored):
- **MR1-I1.** No credential: 401, `Cache-Control: no-store`, zero outbound calls, even with a usable key.
- **MR1-I2.** Owner cookie and read-scope bearer token: 200, `no-store`, body parses with `MortgageRatesResponseSchema`.
- **MR1-I3.** Two GETs: four outbound calls, and the second body carries the changed rate.
- **MR1-I4.** Key unset, empty and malformed: 200 `not_configured`, zero outbound calls.
- **MR1-I5.** `fetch` rejecting with the URL in the error: 200, both series `network`; the serialised response, headers and captured console output lack the key. One series 500 and the other ok: the ok one is intact.
- **MR1-I6.** No write: the row count of every table in schema `public`, taken before and after all calls above made in the test, is identical.
- **MR1-I7.** Today is the database's: fixture dates computed from `CURRENT_DATE - 8` give daily `staleDays: 8` and weekly `staleDays: null`.
- **MR1-I8.** With the `CURRENT_DATE` query made to throw an error containing a canary string: 500, `INTERNAL_ERROR`, the canary absent from the body, zero outbound calls.

### Browser assertions (acceptance #20), each at 1440 px and at 390 px (touch, installed-app media)
The harness exits non-zero on the first failed assertion. Fixtures are fabricated: both series span more than five years, rates between 11 and 14, weekly `staleDays` 25, daily `staleDays` null.
- **B1.** `/properties` answers 200, has exactly one `[data-rates-open]` with `aria-label="Refinance rates"`, and after settling and hovering and focusing it, zero requests to `/api/v1/mortgage-rates` have been made.
- **B2.** Click makes exactly one request. While it is held, the dialog shows `Loading…`, the FRED notice and the terms link.
- **B3.** Ready: two line paths, one dashed and one not, with different strokes; the legend names both; each series block shows its latest published rate with `%` and its date; only the weekly block says `25 days old`; the D11 shared sentence, notice, link `href` and both copyright lines are visible; no Retry.
- **B4.** `1 year` is pressed by default. Hovering the left edge of the plot shows a date no earlier than one year before the latest point; after `5 years` an earlier date, no earlier than five years before; after `All` the first fixture date. The request count stays 1.
- **B5.** A hovered date with both readings shows both names and rates; a date with only a daily reading shows no weekly line in the tooltip.
- **B6.** Close by button, reopen: the request count becomes 2 and the range is `1 year` again. After closing, the dialog's text contains no fixture rate. Escape and a backdrop click also close it and focus returns to the icon.
- **B7.** A 500 response, and separately an aborted request: `Rates could not be loaded.` and `Retry`. Retry makes exactly one more request and shows the answer.
- **B8.** Partial: one line path, the unavailable block shows its D11 message and no rate, the text `0%` appears in neither block, `Retry` present.
- **B9.** Both unavailable: no `svg.recharts-surface` in the dialog, both messages, `Retry` present.
- **B10.** `not_configured`: the D13 sentence, no chart, no `Retry`.
- **B11.** In every state above, and on the page before opening and with the Add property form open, `document.documentElement.scrollWidth <= window.innerWidth` and, when open, `dialog.scrollWidth <= dialog.clientWidth`.
- **B12.** After all of it, `localStorage`, `sessionStorage`, IndexedDB and every Cache Storage entry contain no `/api/v1/mortgage-rates` URL and no fixture rate.

## Negative controls
| # | Rule | Input that must be rejected/excluded | Asserted by |
|---|---|---|---|
| 1 | Key never leaves the server | Rejected fetch whose error holds the URL; 400 and 200 bodies echoing the key | P1, F4, I5 |
| 2 | No call when unconfigured | Unset, empty, short, long, upper-case, space-padded key | P1, I4 |
| 3 | No cache | A second GET served from the first | I3, F6, #14 |
| 4 | One failure does not take the other | One series 500 | P3, F3, I5 |
| 5 | A missing value is never 0 | `.`, empty, `abc`, `1e1`, `-1`, `0` | P3, C4, D1, B8 |
| 6 | Conflicting duplicates are not decided by order | Two values for one date | P3, D1 |
| 7 | Truncation is not shown as history | `count` greater than rows | P2 |
| 8 | Response bounded and timed | One byte over the cap, a flood, a hang, a stalled body | P2 |
| 9 | No redirect following | A 302 | P1 (`manual`), P2 |
| 10 | Request carries only the five parameters | Any extra parameter, header or body | P1 |
| 11 | Weekends and holidays are not stale | Daily age 7, weekly age 10 | P4, D2 |
| 12 | Neither series is a second-home rate | A name containing second, investment or vacation | P5, U4 |
| 13 | No advice | `should refinance` and the other U4 phrases | U4 |
| 14 | Only opening the dialog calls out | Page load, hover, focus | B1, U1, U2 |
| 15 | Data dropped on close, not kept in the browser | A rate still in the DOM or storage | B6, B12 |
| 16 | No write, migration or scheduler | A new row, migration or script import | I6, #14, #15 |
| 17 | Fetcher is server-only | A client import, the host in the bundle | #12, #16 |
| 18 | Host not overridable | A second environment variable | #13 |
| 19 | Auth first | Anonymous request with a usable key | I1 |
| 20 | Errors are fixed text | A thrown date query carrying a canary | I8 |
| 21 | Gaps are not invented | A daily-only date showing a weekly value | P3, B5 |
| 22 | Series differ without colour | Two solid lines | U3, B3 |
| 23 | No sideways scroll | Overflow at 390 px | B11 |

## Evidence required
- `plan/tasks/MR1-refinance-rates/EVIDENCE.md` with the commands #1 to #20, their exit codes and probe outputs, test counts, and the PNG paths (dialog ready, partial and not-configured at both widths), each shrunk with `sips -Z 900` and viewed by the orchestrator.
- A mutation log. Apply each, show the named check failing, revert. An uncaught mutation fails G2.
  - M1: turn a non-decimal value into 0 (P3).
  - M2: keep the last of two conflicting duplicates (P3, D1).
  - M3: log the caught error's message (P1, F4).
  - M4: memoise the result at module level (I3).
  - M5: read the whole body before checking its size (P2).
  - M6: ignore `count` (P2).
  - M7: change a stale threshold by one (P4).
  - M8: fill weekly values forward onto daily dates (P3).
  - M9: fetch in an effect on mount (U2, B1).
  - M10: keep the loaded state after close (B6).
  - M11: make both lines solid (U3, B3).
  - M12: one failure rejects the whole call (P3, F3).

## Failure modes to test
- The key appears in an error: undici puts the URL into `cause`; `String(error)`, a logged error object, or Next's error overlay prints it. A catch-all 500 that echoes `error.message`.
- `Promise.all` without per-series handling, so one failure loses both series.
- The timeout clears when headers arrive, so a stalled body hangs the request. A timeout classified as `network`.
- `Number(".")` is `NaN` and `Number("")` is `0`. A `filter(Boolean)` or `parseFloat` shortcut that accepts `"1e1"` or `"11abc"`.
- Upstream descending or unordered rows drawn as a zigzag, or the "latest rate" taken from the last row as it arrived.
- Dates parsed as local time, shifting a label or a staleness age by one day. Daylight saving changing a day difference. A 29 February range boundary.
- Staleness computed from the Node clock in UTC while the database date is local, off by one in the evening.
- The merged chart rows draw each line broken, because the other series' dates appear as holes, or filled with zero.
- A flat series collapsing the y axis; `Math.min` of an empty list giving `Infinity`; a domain with a float tail in a tick label.
- A late answer from a closed dialog or from before a Retry overwriting the newer state.
- Retry pressed repeatedly starting overlapping requests whose oldest wins.
- The route prerendered or cached by Next, so the build makes a live call or serves old data.
- Next's patched `fetch` caching despite intent because `cache: 'no-store'` was omitted.
- A client component importing a value from the fetcher module, pulling it into the bundle.
- The header row overflowing at 390 px when the add form is open beside the new icon.
- About five thousand points making the tooltip or range switch sluggish, or dots drawn on every point.
- The notice or copyright hidden in a state such as not-configured, loading or error.

## Rollback
No migration and no stored data, so there is nothing to restore. Revert the task's commit: the route, fetcher, domain module, contract, popup, chart, tests, icon, registry line, colour token and documentation lines all leave. Restoring the removed "only outbound surface" clause in `.env.local.example` is part of the revert. Remove `FRED_API_KEY` from the server's `apps/web/.env.local` if it was added, and restart the web process. Drop scratch databases with `dropdb --if-exists b8_mr1_throwaway` and `dropdb --if-exists b8_mr1_screens`.

## Amendments (orchestrator, G2)
- **A1.1 (P3, acceptance #7).** The block printed two nulls through `Array.join`, which renders null as an empty
  string, so its expected text could not be produced by any implementation. The two values are wrapped:
  `String(d.staleDays)` and `String(ratesChartView(none,"1y"))`. Expected text unchanged for them.
- **A1.2 (P3).** `v[0].rows[2].weekly===undefined` is appended to the second line, whose expected text gains a
  final ` true`. Without it, mutation M8 (weekly values filled forward) passed P3; D3 and B5 already caught it.
- **A1.3 (D15, `.env.local.example`).** The file is ignored by `.gitignore` (`.env*`) and has never been tracked.
  The edit stays on disk only and is not part of the commit; `docs/DEPLOY.md` is the tracked documentation.
- **A1.4 (D5).** The fetcher also exports `isUsableKey`, which the route needs to skip the date query (D4).
- **A1.5.** The /properties header wraps below `sm`, needed for B11 with the add form open at 390 px.
