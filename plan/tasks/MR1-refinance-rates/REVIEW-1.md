# REVIEW-1 — MR1-refinance-rates
**Verdict:** ACCEPT_WITH_NITS
**Reviewer:** adversarial-reviewer

No BLOCK found. 5 NITs. 4 INCONCLUSIVE. Run I-1 before commit: every timeout test uses a fake `fetch` that obeys the signal itself. I read code only and ran nothing.

## Falsification log

| # | Hypothesis | Method | Result |
|---|---|---|---|
| 1 | Key reaches response, log or error through a caught error | Read `mortgageRatesFetch.ts:75-90`: bare `catch`, only `signal.aborted` read. `route.ts:45` also bare catch, fixed text. Log fields are only series, reason, status | REFUTED |
| 2 | Key comes back in a 200 body as `date` or `value` | Contract regexes: rate at most 2 digits plus 6 decimals, date fixed shape. A 32-character key matches neither. F4 covers it | REFUTED |
| 3 | Next's patched fetch records the URL with the key | Read `next/dist/server/lib/patch-fetch.js:120-150, 227-270` (16.3.0). URL goes to span `http.url`, `requestInsights` and dev `fetchMetrics`. `requestInsights` defaults to false and is dev-only. No `logging` in `next.config.ts`. No OTel setup file seen in `apps/web`, but that grep was capped at 20 lines, all from `.next` | REFUTED for current config. Enabling OTel, `experimental.requestInsights` or `logging.fetches` would expose the key |
| 4 | Next's patched fetch caches the answer | Same file, lines 389-409, 602-634: `no-store` gives revalidate 0, so no incremental cache key. HMR cache is `undefined` for API request stores (`request-store.js:116`); fallback global is set only in the edge sandbox | REFUTED |
| 5 | Patched fetch drops the signal | Lines 667-673: signal removed only when `isStale`, which needs a cache entry | REFUTED |
| 6 | Service worker or browser cache keeps rates | `sw.js:59` returns early for `/api/`. Response and client fetch both `no-store`. B12 has a positive control (`entries > 0`) | REFUTED |
| 7 | Stalled body hangs because the timer stops at headers | One `AbortSignal.timeout` covers fetch and read; the suspended function holds `signal` | REFUTED in this code |
| 8 | Timeout tests prove the real fetch aborts a stalled body | P2 `hang`/`stall` and F2 build streams whose own abort listener calls `c.error(...)`. Real Node fetch is never exercised | CONFIRMED as test gap. Behaviour INCONCLUSIVE, see I-1 |
| 9 | Timeout and network misclassified | Network throw before expiry leaves `aborted` false. Only a network error arriving after expiry reads as `timeout`, which is true by then | REFUTED |
| 10 | Early return in `closed()` leaves old data or lets a late answer win | Traced close, reopen, late `close`: reopen already ran `++request` and set `loading`. Close, reopen, close: both events see `open === false` and reset. Late answer fails `mine === request.current` | REFUTED |
| 11 | Range survives a reopen | `loading` unmounts the chart, so `useState('1y')` starts fresh. B6 checks | REFUTED |
| 12 | Unmount during a request breaks something | Late `setState` on an unmounted component is a no-op. `cacheComponents` is off by default and not set, so no hidden preserved tree | REFUTED |
| 13 | Repeated Retry overlaps requests | Retry disappears in `loading`; counter guards anyway | REFUTED |
| 14 | Retry keeps keyboard focus and state changes are announced | Read `MortgageRatesPopup.tsx:91-96` | CONFIRMED, not kept or announced, see N2 |
| 15 | Merged rows break lines or invent values | Key absent when no reading; `connectNulls`; tooltip reads the row, not the line. D3, B3 (one `M` per path), B5 | REFUTED |
| 16 | Ticks fail on short, long or flat domains | Traced `dateTicks`: 1 year gives step 2; 5 years step 12; 1971 to 2026 step 120, five decades; under two ticks falls back to both ends. `rateTicks`: `pad >= 0.25`; flat data gives five ticks, never an empty axis | REFUTED |
| 17 | A series wholly outside the window is shown truthfully | `drawn` filters on `status === 'ok'`, not on readings in the window | CONFIRMED defect, see N3 |
| 18 | Staleness fires on normal holidays | Daily: Wednesday before Thanksgiving to Monday is 5 days; limit 7. Weekly: a release moved by a day gives age 8; limit 10. A missed weekly release shows at 11. Based on general knowledge of the calendars, not live data | REFUTED |
| 19 | Coverage words are true for all the history shown | Compared D11 text with GATES.md G0 note | CONFIRMED wrong for older data, see N1 |
| 20 | Words amount to advice or claim a second-home rate | Read all strings; U4 and P5 scan them | REFUTED |
| 21 | Auth order wrong, or anonymous request costs a call | `authorize` runs before env, date query and fetch. I1 | REFUTED |
| 22 | `.` or empty becomes 0 | Contract checks reused in `pointOf`; `Number()` runs only on accepted strings | REFUTED |
| 23 | Conflicting duplicate restored by a third row | `null` marker is neither `undefined` nor equal to a rate, so it stays `null`. D1 covers | REFUTED |
| 24 | Server-only code reaches the client | Popup and chart import only contracts, domain and colours. #12 has a positive control | REFUTED |
| 25 | I7 proves today comes from Postgres | A Node UTC clock passes I7 whenever both calendar days agree. Grep #14 (`new Date()`, `Date.now`) closes this; I8 proves the query runs | REFUTED as a hole. I7 alone is weak |
| 26 | Header breaks at 1440 or 390 px | Read page and `AddPropertyForm.tsx`; B11 measures both widths, form open and closed | REFUTED. Widths between are I-2 |
| 27 | "Visible in every state" is proved | `everywhere()` checks `innerText` and non-zero link size. Both pass for content scrolled out of view | Test gap, see N5 |
| 28 | Sign, exclusion flags, JOIN, ledger/P&L hazards | No ledger, account or property row is read for rates | Not applicable |
| 29 | Real data or figures in the diff | Fixtures use 11.111-style rates and 1990 to 2001 dates; no money figure seen | REFUTED |

## Findings

### [NIT] N1 — apps/web/lib/domain/mortgageRates.ts:51 — Freddie Mac coverage text is false for most of the plotted history
**Failure scenario:** User presses `All`. Line runs from 1971. Block says "Weekly average from conventional conforming purchase applications". GATES.md G0 says the series is built from applications only since November 2022; before that it was a lender survey. `5 years` is affected too, until November 2027. The default `1 year` is correct.
**Contradicts:** ITEM.md behaviour 7 ("what it covers"). Code matches frozen D11, so this is a spec text error. Fix needs an amendment, for example adding "since November 2022; a lender survey before that". Most worthwhile nit: it is a false statement on screen.

### [NIT] N2 — apps/web/components/MortgageRatesPopup.tsx:91-96 — Retry loses focus; loading and result are silent
**Failure scenario:** Keyboard user presses Enter on Retry. `load()` sets `loading`, the button unmounts, focus falls to the document. A screen reader hears nothing for `Loading…` or for a successful answer, since neither is a live region. Only the full failure has `role="alert"`; the partial and both-unavailable messages do not. The range buttons also have no group name. No acceptance check covers this.

### [NIT] N3 — apps/web/components/charts/MortgageRatesChart.tsx:66 — legend names a line that is not drawn
**Failure scenario:** Daily is ok with last reading 13 months before weekly's last. On `1 year` the window has weekly points only. The legend still shows the solid "30-year conforming, daily" swatch, with no line and no note by the chart. The block below does show its age.
**Contradicts:** nothing explicit; D14 is silent on this case.

### [NIT] N4 — apps/web/lib/mortgageRatesFetch.test.ts:94-106 — stall test proves the fake, not the fetch
**Failure scenario:** If the runtime's fetch fails to abort a body after headers, P2 and F2 stay green while the dialog sits on `Loading…`. The client request has no timeout of its own.
**Contradicts:** weakens negative control #8. Settle with I-1.

### [NIT] N5 — plan/tasks/MR1-refinance-rates/harness.mjs:246-249 — "visible" check passes for off-screen text
**Failure scenario:** At 390 px in the ready state, the FRED notice, terms link and copyright lines come after the chart and both blocks, inside the scroll area. B3 passes whether or not they are in view. D11 requires only "without expanding", so scrolling conforms. FRED's terms say "prominently": owner's judgement.

## Scope violations
- None found. `isUsableKey` and the header wrap are covered by A1.4 and A1.5. `dateTicks` and `rateTicks` are extra exports inside a declared file. `.env.local.example` stays untracked per A1.3.

## Inconclusive — requires execution

**I-1. Real fetch, stalled body, garbage collection.** Undici's abort wiring uses weak references in some versions; its source is not in `node_modules`, so I could not read it. Expected output: `timeout timeout` with elapsed near 1500 ms. A hang, or `network`, is a real defect and turns N4 into a BLOCK.
```
(cd apps/web && npx tsx -e '
const http=require("node:http"), v8=require("node:v8"), vm=require("node:vm");
v8.setFlagsFromString("--expose_gc"); const gc=vm.runInNewContext("gc");
const {loadMortgageRates}=require("./lib/mortgageRatesFetch.ts");
const srv=http.createServer((q,r)=>{r.writeHead(200,{"content-type":"application/json"});r.write("{\"count\":");});
srv.listen(0,"127.0.0.1",async()=>{
 const base="http://127.0.0.1:"+srv.address().port+"/";
 const t=Date.now(), g=setInterval(gc,50), k=setTimeout(()=>{console.log("HUNG");process.exit(1)},8000);
 const r=await loadMortgageRates({apiKey:"zqmr1keycanary"+"0".repeat(18),today:"2001-06-09",timeoutMs:1500,fetchImpl:(u,i)=>fetch(base,i)});
 clearInterval(g);clearTimeout(k);
 console.log(r.series.map((s)=>s.reason).join(" "),Date.now()-t);process.exit(0);
});
')
```
This covers Node's fetch only, not Next's wrapper. From reading, the wrapper passes the signal through (log #5).

**I-2. Header between the tested widths.** Run the harness B11 checks at 640, 768 and 1024 px with the add form open. Expect `document.documentElement.scrollWidth <= window.innerWidth` and the title readable. `sm:flex-nowrap` starts at 640 px, and only 390 and 1440 were measured.

**I-3. Real FRED response.** Nobody has made a live call. After the owner sets the key, open the dialog once. Expect both blocks with a rate and date, and no `mortgage-rates` warn line in `~/b8-logs/web.log`. A `truncated` or `bad_response` reason would mean the `count` assumption is wrong.

**I-4. OTel absence.** `grep -rnE "registerOTel|@opentelemetry|NEXT_OTEL" apps/web package.json --include=*.ts --include=*.tsx --include=*.mjs --include=package.json --exclude-dir=.next --exclude-dir=node_modules; echo "exit=$?"`. Expect `exit=1`. A match means the key-bearing URL may be exported as a span attribute.
