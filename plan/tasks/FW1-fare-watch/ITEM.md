# FW1 — Watch airfares for planned visits

**Origin:** owner, 2026-12-24: "Monitor for airfare deals for future plans destinations". Builds on
PL2 / PL2a / PL2b planned visits (`place_plans`). Outside ROADMAP §5.

**Tier: Full** (BUILD.md A8). New outbound surface (scheduled calls to a third-party fare API), new
tables (migration + contracts), push alerts, and price comparisons (money values compared, never summed
into ledger figures). Stated to the owner 2026-12-24.

**Owner answers (2026-12-24):**
- D1 Fare source: **SerpApi Google Flights** (`engine=google_flights`). Key in the server's
  `.env.local` (name decided by the spec, e.g. `SERPAPI_KEY`); not set yet — with no key the feature
  shows "not configured" and the job skips, never errors.
- D2 Deal rules, **all three, each on its own**: (a) below the plan's typed target price, (b) a new low
  since watching began, (c) the source rates the price as "low" (`price_insights.price_level`).
- D3 Origin: **one household list of home airports** (a setting, e.g. two codes), used by every watch.
- D4 Destination: **typed on the plan** — turning on "Watch fares" for a plan asks for one or more
  IATA airport codes.

## Required behaviour
1. **Settings:** household home airports (1–N three-letter codes, validated like the loyalty flight
   airport codes). Where it lives is the spec's call (a settings row, or a small fares settings table).
2. **Watch on a plan:** on /places a planned visit can turn fare watching on/off. A watch carries
   destination airport(s) (≥1), an optional target price, and what the spec needs to form a search
   (see Q1). Off keeps nothing searching; deleting the plan or answering "Did you go?" Yes removes the
   watch with it.
3. **Checks:** run from the existing daily job (`apps/web/scripts/daily-job.ts`) — not a new scheduler.
   Only watches whose plan date is still in the future (DB `CURRENT_DATE`, as PL2). One call per
   origin×destination×date pair the rules call for, with a hard **monthly search cap** (env, with a
   safe default) so the paid allowance cannot run away; when the cap is hit, the rest wait for the next
   run and the page says so. Each check stores the cheapest fare found, its airline(s)/stops summary,
   the source's price level and typical range if given, and when it was checked — a dated history per
   watch.
4. **Deals:** after a check, evaluate D2 (a)/(b)/(c). A deal is recorded once per watch per kind until
   the price changes again (no repeat alert for the same fare). (b) never fires on the first check.
5. **Showing it:** each watched plan in the Planned list shows the latest cheapest fare, its age, and
   a deal mark when one is open; a detail view (dialog or section) shows the history and a link out to
   the Google Flights result for that search. Fields `text-base sm:text-sm`; no sideways scroll at 390 px.
6. **Alerts:** a new deal reaches the alert bell and sends a push through `lib/webPush.ts`, CONTENT-FREE
   like P8-42g (no destination, price or name in the push payload); the in-app alert may carry detail.
7. **Outbound hygiene:** the request carries only airport codes, dates, passenger count, currency and
   the API key — never a member name, plan name, typed place name or anything from the ledger. Timeouts,
   non-200s and quota errors are recorded per watch as a failed check and logged without the key; one
   failure never stops the other watches. Tests never call the network (fixture responses only).
8. Gift surface check (memory: registry + HTTP script PAGES table; new routes → ROUTES + X1 probe if
   text-bearing). No figures in tracked files: fixtures use fabricated round prices and generic names.

## Open for the spec (decide, state, and flag anything that needs the owner)
- Q1 Search shape. A plan has an exact day or a month and no length. Recommend: round trip with a
  "nights" number on the watch (default 7); an exact-day plan searches that departure; a month plan
  searches a small fixed set of departures in that month (spec picks how many, bounded by the cap).
  Passengers default to the number of members on the plan. Currency USD.
- Q2 Cadence: how often each watch is re-checked (e.g. daily when departure is within 60 days, weekly
  beyond), so the monthly cap holds for a realistic number of plans.
- Q3 What "new low" compares: cheapest across all of the watch's searches, or per date.

## Out of scope
Booking; hotel prices; award/points availability (loyalty is separate); multi-city itineraries;
watches not tied to a planned visit; the chat agent tool; email digests.

## Source facts (orchestrator, read from https://serpapi.com/google-flights-api on 2026-12-24)
- `GET https://serpapi.com/search` with `engine=google_flights`, `api_key`. `departure_id` and
  `arrival_id` each take SEVERAL comma-separated codes → one search covers all home airports × all of a
  watch's destination airports. `outbound_date`/`return_date` `YYYY-MM-DD`; `type` 1 round trip
  (default), 2 one way; `currency` (default USD); `hl`, `gl`; `adults`; `travel_class` 1 economy;
  `stops` 0 any; `deep_search` (slower, matches the browser); `no_cache` (cache lasts 1h).
- Round-trip results price the whole round trip on the outbound list; return-leg details need a second
  request with `departure_token` — FW1 must NOT make that second request (price is enough).
- Response: `best_flights[]`, `other_flights[]` (each: `price`, `flights[]` with `airline`,
  `departure_airport.id`, `arrival_airport.id`, `layovers[]`, `total_duration`), `price_insights`
  (`lowest_price`, `price_level` — sample "low", allowed values NOT documented, `typical_price_range`
  array, `price_history`). Every field may be absent: parse defensively.
- NOT documented on that page: any Google Flights URL in the response, the error shape, quota-exhausted
  and no-results responses. The spec must not rely on them: build the outbound link itself (or drop it)
  and treat any non-200 / an `error` string / missing results as a failed or empty check.
- "Cached searches are free, and are not counted towards your searches per month."
