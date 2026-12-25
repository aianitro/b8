# MR1 — Refinance rate monitoring on /properties

**Origin:** owner, 2026-12-24: "add a Monitoring feature for refinance rates from open sources. needed to
target refinance of gastonia. show as an icon on properties page with time series. if possible track
30 years rates for secondary home". Outside ROADMAP §5.

**Tier: Full** (BUILD.md A8): a new outbound request and a new response contract. No migration.

## Owner decisions (2026-12-24)
- **D1 Load live, store nothing.** The owner answered "Load live" after being told FRED's terms bar
  storing, caching or archiving its data without written consent, personal use included. This REPLACES
  the original request to store history, backfill and refresh on a schedule, and to keep old data on a
  failed fetch. A failed fetch shows an error.
- Defaults stated to the owner with that question, not objected to: D2 to D5.
- **D2 Series:** Optimal Blue daily 30-year conforming (FRED `OBMMIC30YF`) and Freddie Mac weekly
  30-year fixed (FRED `MORTGAGE30US`).
- **D3 Icon:** one, in the /properties page header. The rates are national, not a property's.
- **D4 Second home:** no current published 30-year second-home rate was found. Both series are labelled
  as NOT second-home rates. Never label either as a second-home rate or estimate one.
- **D5 Out:** typed spread, target rate, alerts, the owner's own loan or rate, savings arithmetic.

## Source facts (pages read 2026-12-24)
- `GET https://api.stlouisfed.org/fred/series/observations`, params `series_id`, `api_key`,
  `file_type=json`, `sort_order`, `limit` (max 100000), `observation_start`. The key is documented only as
  a query parameter; 32 lowercase alphanumeric characters.
- JSON: top level includes `count`, `limit`, `offset`, `observations: [{ realtime_start, realtime_end,
  date: "YYYY-MM-DD", value: "<decimal string>" }]`. How a missing value is written is not documented on
  the pages read ("." is expected from general knowledge, UNCONFIRMED), so any `value` that is not a plain
  decimal is dropped as "no reading", never turned into 0.
- Errors: HTTP status plus `{ "error_code", "error_message" }`; a bad key is 400; over 120 requests a minute
  is 429.
- API terms (https://fred.stlouisfed.org/docs/api/terms_of_use.html): show prominently "This product uses
  the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis."; link the
  terms for users; no FRED or Federal Reserve logo; keep copyright notices.
- Legal page (https://fred.stlouisfed.org/legal/terms/): no storing, caching, archiving or database copies;
  no use for machine learning. Both series are copyrighted by their publishers; personal use only.
- `OBMMIC30YF`: average of actual rate locks, business days; conventional conforming, fixed, 30-year,
  single-unit OWNER-OCCUPIED homes; purchase and rate/term refinance, cash-out excluded (Optimal Blue's
  Indices Definitions PDF). Copyright Optimal Blue, LLC; attribution required.
- `MORTGAGE30US`: weekly, Thursdays; conventional conforming PURCHASE applications, from Freddie Mac's PMMS.
  Owner occupancy is implied by Freddie Mac's page, not stated. Copyright Freddie Mac.

## Required behaviour
1. **Read route** under `/api/v1` (session-gated like its neighbours; the spec fixes the path). On each GET it
   requests both series from FRED, server-side, full history, and returns per series: id, points (date, rate
   in percent) oldest to newest, last date. Series are independent: one failing still returns the other, with
   the failed one marked unavailable.
2. **Nothing is retained.** No database write, no file, no module-level or framework cache (`no-store` on the
   outbound request), `Cache-Control: no-store` on the response, not cached by the service worker, not kept
   in localStorage/IndexedDB; the dialog drops the data when it closes. Prefetch never triggers the
   outbound call: only opening the dialog does.
3. **The key** is `FRED_API_KEY`, server env, documented empty in `.env.local.example` and `docs/DEPLOY.md`.
   Never in a response, log line, error message or client bundle, including when `fetch` itself throws or
   FRED echoes something back. Unset or malformed: a distinct "not configured" state, with no outbound call.
4. **The request carries only** the series id, the key and format/order parameters. Fixed HTTPS host, a
   timeout, no redirect following, a bounded response. Nothing about the owner, property or loan.
5. **Icon and dialog.** An accessible icon button in the /properties header beside Add, opening a dialog in the
   pattern of `components/LoyaltyHistoryPopup.tsx`: loading, not configured, error with retry, partial, ready.
6. **The chart.** Both series as lines on one real time axis, told apart by more than colour, with a tooltip
   (date, series, rate), a percent axis fitted to the data (not forced to zero), and a range control (1 year
   default, 5 years, All; client-side over the data already loaded). Gaps are not drawn as zero.
7. **In words, per series:** name, publisher, what it covers, latest rate, its date, and how old it is when it is
   stale for its own frequency. Plus: neither is a second-home rate, and lenders usually price second homes
   and investment properties higher. Plus the FRED notice, terms link and copyright lines. Information only,
   no advice to refinance.
8. 1440 px and 390 px with no sideways scroll, page and dialog.

## Constraints
- Fabricated fixtures only, no live call in any test or gate. No real loan, balance, rate of the owner's, or
  money figure in tracked files (AGENTS.md).
- The host must not be overridable by env. Unit tests inject `fetch`; the browser check intercepts the app's own
  API response in the browser.
- A new route needs `lib/giftSurfaceRegistry.ts` and the ROUTES table in `scripts/gifts-surface-check.mjs`.
- Another session (FW1-fare-watch) is working in this checkout: touch only this task's files. `plan/QUEUE.md`
  gets its row at commit time, by the orchestrator.

## Out of scope
D5; any scheduled job, migration or stored rate; other series; exposing the data to the chat agent.
