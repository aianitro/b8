# MR1-refinance-rates — EVIDENCE (implementation, G2 input)

Implementer, 2026-12-24. Acceptance commands #1 to #20 were run plainly, in one sequential run on the final
sources, from the repo root. The commands are those of SPEC.md, extracted from it by script (with `\|` read as
`|`). Full outputs, outside the repository: `/private/tmp/claude-501/s/864365648904/scratchpad/mr1/acc/<n>.txt`. No request was made to
the rate source or with a real key: unit, probe and route tests inject or stub `fetch`, and the harness starts
its server with an empty key and answers the app's own endpoint itself.

## Summary

| # | Result | Key line |
|---|---|---|
| 1 | PASS | `exit=0` |
| 2 | PASS | `exit=0` (one informational "Pages directory cannot be found" notice) |
| 3 | PASS | 4 files, 28 tests, `exit=0`; C1 to C4, D1 to D4, F1 to F6, U1 to U4 all on passing lines |
| 4 | PASS | 1 file, 8 tests, `exit=0`; I1 to I8 |
| 5 (P1) | PASS | the four lines |
| 6 (P2) | PASS | the line |
| 7 (P3) | **DOES NOT MATCH AS WRITTEN: the command is wrong, see S1** | with `String()` around the two nulls it prints exactly the expected lines |
| 8 (P4) | PASS | the line |
| 9 (P5) | PASS | the line |
| 10 | PASS | 173 files, 2059 tests, `exit=0` |
| 11 | PASS | `exit=0`, `ƒ /api/v1/mortgage-rates` |
| 12 | PASS | `leak-exit=1`, `1` |
| 13 to 18 | PASS | as specified |
| 19 | PASS | `exit=1`; but see S2, `.env.local.example` contributes nothing to its `git diff` |
| 20 | PASS | `MR1 HARNESS OK desktop`, `MR1 HARNESS OK phone`, 173 checks each, `exit=0` |

An earlier full run failed #3 and #10 on one test, MR1-U2: its scan counted the property `dialog.current?.open`,
added by the fix described under "A defect the harness found", as a use of the `open` function. The test was
corrected and the whole sequence was run again; the results here are from that second run.

## Findings on the spec, for the orchestrator

- **S1. Probe P3 (#7) cannot print its own expected output.** It joins an array holding `d.staleDays` (null) and
  `ratesChartView(none,"1y")` (null) with `.join(" ")`, and `Array.prototype.join` renders null as an empty string.
  So a correct implementation prints two spaces where the spec expects `null`, and nothing at the end of line 2.
  Everything else on both lines matches. With `String(d.staleDays)` and `String(ratesChartView(none,"1y"))` the
  output is exactly the expected one (shown under #7). The code was not changed to suit the probe.
- **S2. `.env.local.example` is not a tracked file.** `.gitignore` line 40 (`.env*`) ignores it, it has no
  history in any branch, and `git status` does not show it. The D15 edit is in the working copy and #17 passes,
  but it will not be in the commit unless it is added with `git add -f`, and the file as a whole would then be
  new to the public repository. That is a decision for the orchestrator or the owner. The rollback line about
  restoring its clause has the same gap.
- **S3. P3 does not catch M8 as M8 is worded.** M8 fills weekly values forward onto daily dates; P3 prints no
  daily row's `weekly`, so its output is unchanged. MR1-D3 and harness B5 do catch it. The opposite fill (daily
  onto weekly dates, M8b below) is caught by P3 and D3. Adding `v[0].rows[2].weekly===undefined` to P3 would
  close it.

## Choices and deviations

- **Layout of the header.** The add form beside the icon pushed its card onto the screen edge at 390 px, so in
  `app/properties/page.tsx` the header row wraps below `sm`: with the form open the controls take their own
  line. The closed header, and every width from `sm` up, keep one line.
- **One export beyond D5.** The fetcher also exports `isUsableKey`, because D4 requires the route to know that a
  key is unusable before it makes the date query, and two copies of the pattern would be two definitions.
- **Axis ticks** are computed in the domain module (`dateTicks`, `rateTicks`). The chart library's own ticks
  repeated a year label several times on `5 years` and used uneven percents.
- **Palette.** The icon is `slate-*` like the Add property button beside it; the dialog is `gray-*` like the
  dialog it follows and the toggle buttons D14 asks for.
- **P1 to P5** use Node's `Response`; `AbortSignal.timeout` is the timeout, covering connection and body.
- **Not guarded.** A body with more than 100000 usable rows and a matching `count` would exceed the contract's
  bound, and the dialog would say the rates could not be loaded. The request's own `limit` rules it out.

## A defect the harness found
The browser delivers a dialog's `close` event just after it closes. Reopening before that let the old event
cancel the new request, and the dialog stayed on `Loading…`. The handler now ignores a `close` that arrives
when the dialog is open again. The harness reopens immediately in many places, which is what exercises it.

## Toolchain (T6, T7)
No `next dev` was running before any harness run, and none is left. `find … -flags +dataless` found 46 files,
all under `apps/web/.next` (old build output, no source file).

## Outputs

### #1
```
exit=0
```

### #2
```
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0
```

### #3
```

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D1: only a real date with a positive decimal string is a reading; everything else is absent, never 0 2ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D1: points come out by date whatever order they came in, and conflicting values for a date drop it in either order 0ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D1: the body shape and the raw row count are judged before any row 0ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D2: daily is stale from 8 days, weekly from 11, a future date never, and the age crosses months and years 1ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D3: a range keeps its boundary date and drops the day before 1ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D3: a 29 February anchor starts its window on 28 February 0ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D3: the window ends at the newest reading of either available series, and an unavailable one does not count 0ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D3: one row per date, each series only where it published, with the published text 0ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D4: the axes fit the window, are never flat, never below zero and never of zero width 0ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D4: ticks sit on round values inside the domain, with no label twice and no float tail 14ms
 ✓ ../../packages/contracts/mortgageRates.test.ts > mortgage rates contract > MR1-C1 accepts loaded values in every availability mix, and not_configured 4ms
 ✓ ../../packages/contracts/mortgageRates.test.ts > mortgage rates contract > MR1-C2 refuses extra keys at every level 1ms
 ✓ ../../packages/contracts/mortgageRates.test.ts > mortgage rates contract > MR1-C3 refuses a wrong pair, an unknown reason and inconsistent points 1ms
 ✓ ../../packages/contracts/mortgageRates.test.ts > mortgage rates contract > MR1-C3 bounds the number of points at 100000 100ms
 ✓ ../../packages/contracts/mortgageRates.test.ts > mortgage rates contract > MR1-C4 refuses values that are not a published positive percent, and impossible dates 1ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F1: two concurrent GETs to the fixed host with exactly the five parameters, no-store, no redirects, no body 33ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F2: every upstream status and unusable body has its own reason 3ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F2: a timeout before or during the body is `timeout`, any other throw is `network` 65ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F2: the size limit is on bytes received: the limit passes, one more fails, a Content-Length is not believed 1ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F3: one series failing leaves the other exactly as it is when both succeed, in both directions 2ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F4: the key is in no result and no log line, whatever the error or the body carries, and nothing rejects 1ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F5: without a key of the exact form nothing is requested and nothing is logged 0ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F6: a second call asks again and shows what changed 0ms
 ✓ lib/mortgageRatesUi.test.ts > the Refinance rates icon and dialog > MR1-U1: the page renders the icon in its header under no condition, before Add property, and knows nothing of the source 14ms
 ✓ lib/mortgageRatesUi.test.ts > the Refinance rates icon and dialog > MR1-U1: the closed dialog is served without data, with the notice, terms and copyright lines in it 5ms
 ✓ lib/mortgageRatesUi.test.ts > the Refinance rates icon and dialog > MR1-U2: the one request is in `load`, reached only from the click and Retry handlers, never from render or an effect 6ms
 ✓ lib/mortgageRatesUi.test.ts > the Refinance rates icon and dialog > MR1-U3: two neutral strokes from chartColors, no status or landscape colour, and exactly one dashed line 2ms
 ✓ lib/mortgageRatesUi.test.ts > the Refinance rates icon and dialog > MR1-U4: no advice, and a second home is mentioned only by the fixed sentences 1ms

 Test Files  4 passed (4)
      Tests  28 passed (28)
   Start at  14:10:48
   Duration  543ms (import 45%, tests 27%, transform 27%, worker 1%)

exit=0
```

### #4
```

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

 ✓ app/api/v1/mortgage-rates/mortgageRates.test.ts > GET /api/v1/mortgage-rates > MR1-I1: without a valid credential it is a 401 that asks nothing outside, even with a usable key 8ms
 ✓ app/api/v1/mortgage-rates/mortgageRates.test.ts > GET /api/v1/mortgage-rates > MR1-I2: a browser session and a read-scope token both read it, uncacheable, and a query string is not forwarded 10ms
 ✓ app/api/v1/mortgage-rates/mortgageRates.test.ts > GET /api/v1/mortgage-rates > MR1-I3: every GET asks again, so the second shows the changed rate 2ms
 ✓ app/api/v1/mortgage-rates/mortgageRates.test.ts > GET /api/v1/mortgage-rates > MR1-I4: an unset, empty or malformed key is `not_configured`, with no outbound call and no date query 4ms
 ✓ app/api/v1/mortgage-rates/mortgageRates.test.ts > GET /api/v1/mortgage-rates > MR1-I5: a failure whose error holds the URL is a 200 without the key anywhere, and one failure leaves the other series whole 4ms
 ✓ app/api/v1/mortgage-rates/mortgageRates.test.ts > GET /api/v1/mortgage-rates > MR1-I7: today is the database’s: a last reading 8 days back is stale for the daily series only 1ms
 ✓ app/api/v1/mortgage-rates/mortgageRates.test.ts > GET /api/v1/mortgage-rates > MR1-I8: a failing date query is a 500 with fixed text and no outbound call 1ms
 ✓ app/api/v1/mortgage-rates/mortgageRates.test.ts > GET /api/v1/mortgage-rates > MR1-I6: no table in the database gained or lost a row over all of the calls above 16ms

 Test Files  1 passed (1)
      Tests  8 passed (8)
   Start at  14:10:49
   Duration  338ms (tests 42%, import 32%, transform 23%, setup 2%, worker 1%)

exit=0
```

### #5 (P1)
```
2 network,network false true
rejected,rejected false
https://api.stlouisfed.org/fred/series/observations api_key,file_type,limit,series_id,sort_order json,100000,asc MORTGAGE30US,OBMMIC30YF GET no-store manual true 0 true
not_configured 0
```

### #6 (P2)
```
c400=rejected c429=rate_limited c302=upstream_error c503=upstream_error html=bad_response shape=bad_response short=truncated long=bad_response empty=no_data dots=no_data atcap=ok overcap=too_large flood=too_large hang=timeout stall=timeout stopped=true
```

### #7 (P3)
```
2001-05-28=11.111;2001-06-04=12.222;2001-06-08=13.333 2001-06-08  unavailable upstream_error false
3:10.75:13.25 4:10.70:14.30 6:8.80:35.20 true 13.000
```

### #7 with `String()` around the two nulls (S1)
```
2001-05-28=11.111;2001-06-04=12.222;2001-06-08=13.333 2001-06-08 null unavailable upstream_error false
3:10.75:13.25 4:10.70:14.30 6:8.80:35.20 true 13.000 null
```

### #8 (P4)
```
null/null 8/null 10/null 11/11 null/null
```

### #9 (P5)
```
false true true true
```

### #10
```
(Use `node --trace-warnings ...` to show where the warning was created)
(node:5532) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time

 Test Files  173 passed (173)
      Tests  2059 passed (2059)
   Start at  14:10:52
   Duration  10.88s (tests 52%, import 33%, transform 13%, worker 1%)

    Isolate  173 workers spawned · ~140ms startup each (spawn + environment, per file)
             at least ~3.32s faster with isolate: false — reuses workers across files instead of one per file

exit=0
```

### #11
```
├ ƒ /api/v1/mortgage-rates
…
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
```

### #12
```
leak-exit=1
       1
```

### #13
```
process.env.FRED_API_KEY
```

### #14
```
exit=1
```

### #15
```
0
0
exit=1
```

### #16
```
apps/web/app/api/v1/mortgage-rates/route.ts
apps/web/lib/mortgageRatesFetch.test.ts
```

### #17
```
1
0
2
```

### #18
```
1
```

### #19
```
exit=1
```

### #20
```
NOTICE:  database "b8_mr1_screens" does not exist, skipping
MR1 HARNESS OK desktop  (173 checks, 14 intercepted requests)
MR1 HARNESS OK phone  (173 checks, 14 intercepted requests)
PNGs in /private/tmp/claude-501/s/864365648904/scratchpad/mr1
exit=0
```

## Mutation log
Each mutation was applied by script, the named checks were run, and the source was restored. Probes were compared
with their unmutated output (P3 in its S1 form). For a probe the text shown is the first line that changed; for a
test, the count and the first error. "harness" is #20.

```
M1 | P3 | FAILS (caught) | 2001-05-28=11.111;2001-05-30=0;2001-05-31=0;2001-06-01=0;2001-06-04=12.222;2001-06-05=0;2001-06-06=0;2001-06-07=0;2001-06-08=13.333 2001-06-08 null unavailable upstream_error false
M1 | MR1-D1 | FAILS (caught) | Tests  2 failed | 1 passed | 20 skipped (23) | AssertionError: ".": expected [ '2001-06-07=0', '2001-06-08=11.111' ] to deeply equal [ '2001-06-08=11.111' ]
M2 | P3 | FAILS (caught) | 2001-05-28=11.111;2001-05-29=15.555;2001-06-04=12.222;2001-06-08=13.333 2001-06-08 null unavailable upstream_error false
M2 | MR1-D1 | FAILS (caught) | Tests  1 failed | 2 passed | 20 skipped (23) | AssertionError: expected [ '2000-12-31=11.111', …(3) ] to deeply equal [ '2000-12-31=11.111', …(2) ]
M3 | P1 | FAILS (caught) | 2 network,network true true
M3 | MR1-F4 | FAILS (caught) | Tests  1 failed | 22 skipped (23) | AssertionError: rejects: expected '{"time":"2026-12-25T00:08:50.050Z","l…' not to contain 'zqmr1keycanary000000000000000000'
M4 | MR1-I3 | FAILS (caught) | Tests  1 failed | 7 skipped (8) | AssertionError: expected { Object (id, status, ...) } to match object { points: [ { rate: '33.000' } ] }
M4 | MR1-F6 | FAILS (caught) | Tests  1 failed | 22 skipped (23) | AssertionError: expected [ '11.111', '11.111' ] to deeply equal [ '33.000', '33.000' ]
M5 | P2 | FAILS (caught) | c400=rejected c429=rate_limited c302=upstream_error c503=upstream_error html=bad_response shape=bad_response short=truncated long=bad_response empty=no_data dots=no_data atcap=ok overcap=too_large flood=too_large hang=timeout stall=timeout stopped=false
M6 | P2 | FAILS (caught) | c400=rejected c429=rate_limited c302=upstream_error c503=upstream_error html=bad_response shape=bad_response short=ok long=ok empty=no_data dots=no_data atcap=ok overcap=too_large flood=too_large hang=timeout stall=timeout stopped=true
M7a | P4 | FAILS (caught) | 7/null 8/null 10/null 11/11 null/null
M7a | MR1-D2 | FAILS (caught) | Tests  1 failed | 22 skipped (23) | AssertionError: expected 7 to be null
M7b | P4 | FAILS (caught) | null/null 8/null 10/null 11/null null/null
M7b | MR1-D2 | FAILS (caught) | Tests  1 failed | 22 skipped (23) | AssertionError: expected null to be 11 // Object.is equality
M8 | MR1-D3 | FAILS (caught) | Tests  1 failed | 3 passed | 19 skipped (23) | AssertionError: expected [ { x: 991785600000, …(2) }, …(3) ] to strictly equal [ { x: 991785600000, …(2) }, …(3) ]
M8 | P3 | PASSES (NOT CAUGHT) | (no line differs)
M8 | harness | FAILS (caught) | MR1 HARNESS FAILED B5 desktop: a date with both readings — saw ["2000-06-16","30-year conforming, daily 13.037%","30-year fixed, weekly 11.890%"]
M8b | P3 | FAILS (caught) | 3:10.75:13.25 4:10.70:14.30 6:8.80:35.20 false 13.000 null
M8b | MR1-D3 | FAILS (caught) | Tests  1 failed | 3 passed | 19 skipped (23) | AssertionError: expected [ { x: 991785600000, …(2) }, …(3) ] to strictly equal [ { x: 991785600000, …(2) }, …(3) ]
M9 | MR1-U2 | FAILS (caught) | Tests  1 failed | 22 skipped (23) | AssertionError: expected [ 'MortgageRatesPopup', 'open', …(1) ] to deeply equal [ 'open', 'onClick={load}' ]
M9 | harness | FAILS (caught) | MR1 HARNESS FAILED B1 desktop: no request before a click — saw 2
M10 | harness | FAILS (caught) | MR1 HARNESS FAILED B6 desktop: never saw: a dialog with no rate and no chart after Close — after 60 checks, 1 requests, dialog: "Refinance rates1 year5 yearsAll30-year conforming, daily30-year fixed, weekly30-year conforming, dailyOptimal Blue12.345678%2001-06
M11 | MR1-U3 | FAILS (caught) | Tests  1 failed | 22 skipped (23) | AssertionError: expected [ [ '\'OBMMIC30YF\'', …(2) ], …(1) ] to deeply equal [ [ '\'OBMMIC30YF\'', …(2) ], …(1) ]
M11 | harness | FAILS (caught) | MR1 HARNESS FAILED B3 desktop: exactly one is dashed — saw [{"stroke":"#475569","dash":null,"d":4002},{"stroke":"#94a3b8","dash":null,"d":777}]
M12 | P3 | FAILS (caught) | /Users/andreianpilogov/Documents/b8/app/apps/web/lib/mortgageRatesFetch.ts:69
M12 | MR1-F3 | FAILS (caught) | Tests  1 failed | 22 skipped (23) | Error: network
reverted; baseline probes equal: True
sources byte-identical to before the first mutation
```

Every mutation is caught by at least one named check. The single `NOT CAUGHT` line is M8 under P3 (S3).

## Screenshots
Fabricated demo seed and fabricated rates. Full size in `/private/tmp/claude-501/s/864365648904/scratchpad/mr1/`, shrunk with
`sips -Z 900` in `/private/tmp/claude-501/s/864365648904/scratchpad/mr1/small/`:

- `/private/tmp/claude-501/s/864365648904/scratchpad/mr1/small/desktop-ready.png`
- `/private/tmp/claude-501/s/864365648904/scratchpad/mr1/small/desktop-partial.png`
- `/private/tmp/claude-501/s/864365648904/scratchpad/mr1/small/desktop-not-configured.png`
- `/private/tmp/claude-501/s/864365648904/scratchpad/mr1/small/desktop-all.png`
- `/private/tmp/claude-501/s/864365648904/scratchpad/mr1/small/desktop-both-down.png`
- `/private/tmp/claude-501/s/864365648904/scratchpad/mr1/small/desktop-add-form.png`
- `/private/tmp/claude-501/s/864365648904/scratchpad/mr1/small/phone-ready.png`
- `/private/tmp/claude-501/s/864365648904/scratchpad/mr1/small/phone-partial.png`
- `/private/tmp/claude-501/s/864365648904/scratchpad/mr1/small/phone-not-configured.png`
- `/private/tmp/claude-501/s/864365648904/scratchpad/mr1/small/phone-all.png`
- `/private/tmp/claude-501/s/864365648904/scratchpad/mr1/small/phone-both-down.png`
- `/private/tmp/claude-501/s/864365648904/scratchpad/mr1/small/phone-add-form.png`

## Not verified
- The real source: its actual response shape, how it writes a missing value, and a real key. Any value that is not
  a plain positive decimal is dropped, whatever it is.
- A real iPhone. The phone run is headless Chrome at 390 px with touch and the installed-app media feature.


---

# G3 return — findings R1 to R5 (GATES.md), 2026-12-24

This section is newer than everything above it. Where the two differ (test counts, harness checks, the coverage
text, S1 to S3 as open questions), this section holds. SPEC.md was not written to.

## What changed
- **R1.** `MORTGAGE30US.coverage` in `lib/domain/mortgageRates.ts` is the text of GATES.md, replacing D11's.
- **R2.** A hidden `role="status"` line, in the dialog from the start, carries one short sentence per state:
  `Loading…`, `Rates loaded.`, the not-set-up sentence, or each unavailable series with its reason. It is empty on
  a full failure, whose visible message keeps `role="alert"`. Retry moves focus to the dialog's title before its
  button disappears. The range control is `role="group"` named `Rate history range`.
- **R3.** The chart draws and names a series only when it has a reading in the window, and otherwise says
  `<name>: no readings in this range.` under the legend.
- **R4.** One MR1-F2 test sends the runtime's own `fetch` to a `node:http` server on 127.0.0.1 that answers 200,
  starts a body and stalls. Its timeout is 300 ms. No other host is contacted.
- **R5.** The harness measures the header at 640, 768 and 1024 px, form open and closed: no sideways scroll, the
  title on one line and clear of the controls. No layout change was needed.

## Results

| # | Result | Key line |
|---|---|---|
| 1, 2 | PASS | `exit=0` |
| 3 | PASS | 4 files, 30 tests, `exit=0` |
| 4 | PASS | 8 tests, `exit=0` |
| 5 | PASS | the four lines |
| 7 | PASS | with `String()` around the two nulls: exactly the expected lines |
| 9 | PASS | `false true true true` |
| 10 | PASS | 173 files, 2061 tests, `exit=0` |
| 11, 12 | PASS | `exit=0`, `ƒ /api/v1/mortgage-rates`; `leak-exit=1`, `1` |
| 13, 14, 16, 19 | PASS | as specified |
| 20 | PASS | desktop 214 checks, phone 200 checks (R5 runs on desktop only), `exit=0` |

#6, #8, #15, #17 and #18 were not rerun: not asked for. #6 and #8 cover fetching, parsing and staleness, which did
not change; #15, #17 and #18 cover files that did not change.

**P3 in SPEC.md is still the original block.** A1.1 and A1.2 describe its edits, but the block itself was not
edited, so running it verbatim still prints blanks for the two nulls. Both the wrapped form and the form with
A1.2's extra value are shown below.

## Outputs

### #1
```
exit=0
```

### #2
```
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0
```

### #3
```

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D1: only a real date with a positive decimal string is a reading; everything else is absent, never 0 4ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D1: points come out by date whatever order they came in, and conflicting values for a date drop it in either order 0ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D1: the body shape and the raw row count are judged before any row 0ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D2: daily is stale from 8 days, weekly from 11, a future date never, and the age crosses months and years 1ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D3: a range keeps its boundary date and drops the day before 1ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D3: a 29 February anchor starts its window on 28 February 0ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D3: the window ends at the newest reading of either available series, and an unavailable one does not count 0ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D3: one row per date, each series only where it published, with the published text 0ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D4: the axes fit the window, are never flat, never below zero and never of zero width 0ms
 ✓ lib/domain/mortgageRates.test.ts > mortgage rate rules > MR1-D4: ticks sit on round values inside the domain, with no label twice and no float tail 14ms
 ✓ ../../packages/contracts/mortgageRates.test.ts > mortgage rates contract > MR1-C1 accepts loaded values in every availability mix, and not_configured 5ms
 ✓ ../../packages/contracts/mortgageRates.test.ts > mortgage rates contract > MR1-C2 refuses extra keys at every level 1ms
 ✓ ../../packages/contracts/mortgageRates.test.ts > mortgage rates contract > MR1-C3 refuses a wrong pair, an unknown reason and inconsistent points 1ms
 ✓ ../../packages/contracts/mortgageRates.test.ts > mortgage rates contract > MR1-C3 bounds the number of points at 100000 102ms
 ✓ ../../packages/contracts/mortgageRates.test.ts > mortgage rates contract > MR1-C4 refuses values that are not a published positive percent, and impossible dates 1ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F1: two concurrent GETs to the fixed host with exactly the five parameters, no-store, no redirects, no body 7ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F2: every upstream status and unusable body has its own reason 3ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F2: a timeout before or during the body is `timeout`, any other throw is `network` 62ms
 ✓ lib/mortgageRatesUi.test.ts > the Refinance rates icon and dialog > MR1-U1: the page renders the icon in its header under no condition, before Add property, and knows nothing of the source 12ms
 ✓ lib/mortgageRatesUi.test.ts > the Refinance rates icon and dialog > MR1-U1: the closed dialog is served without data, with the notice, terms and copyright lines in it 5ms
 ✓ lib/mortgageRatesUi.test.ts > the Refinance rates icon and dialog > MR1-U2: the one request is in `load`, reached only from the click and Retry handlers, never from render or an effect 6ms
 ✓ lib/mortgageRatesUi.test.ts > the Refinance rates icon and dialog > MR1-U3: two neutral strokes from chartColors, no status or landscape colour, and exactly one dashed line 2ms
 ✓ lib/mortgageRatesUi.test.ts > the Refinance rates icon and dialog > MR1-U3: the range is a named group, and a series with no reading in the window is a note and not a legend entry 14ms
 ✓ lib/mortgageRatesUi.test.ts > the Refinance rates icon and dialog > MR1-U4: no advice, and a second home is mentioned only by the fixed sentences 1ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F2: the real fetch gives up on a body that stalls after its headers 312ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F2: the size limit is on bytes received: the limit passes, one more fails, a Content-Length is not believed 1ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F3: one series failing leaves the other exactly as it is when both succeed, in both directions 2ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F4: the key is in no result and no log line, whatever the error or the body carries, and nothing rejects 2ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F5: without a key of the exact form nothing is requested and nothing is logged 0ms
 ✓ lib/mortgageRatesFetch.test.ts > mortgage rates fetcher > MR1-F6: a second call asks again and shows what changed 0ms

 Test Files  4 passed (4)
      Tests  30 passed (30)
   Start at  14:20:25
   Duration  620ms (tests 43%, import 36%, transform 21%, worker 1%)

exit=0
```

### #4
```

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

 ✓ app/api/v1/mortgage-rates/mortgageRates.test.ts > GET /api/v1/mortgage-rates > MR1-I1: without a valid credential it is a 401 that asks nothing outside, even with a usable key 8ms
 ✓ app/api/v1/mortgage-rates/mortgageRates.test.ts > GET /api/v1/mortgage-rates > MR1-I2: a browser session and a read-scope token both read it, uncacheable, and a query string is not forwarded 10ms
 ✓ app/api/v1/mortgage-rates/mortgageRates.test.ts > GET /api/v1/mortgage-rates > MR1-I3: every GET asks again, so the second shows the changed rate 2ms
 ✓ app/api/v1/mortgage-rates/mortgageRates.test.ts > GET /api/v1/mortgage-rates > MR1-I4: an unset, empty or malformed key is `not_configured`, with no outbound call and no date query 4ms
 ✓ app/api/v1/mortgage-rates/mortgageRates.test.ts > GET /api/v1/mortgage-rates > MR1-I5: a failure whose error holds the URL is a 200 without the key anywhere, and one failure leaves the other series whole 5ms
 ✓ app/api/v1/mortgage-rates/mortgageRates.test.ts > GET /api/v1/mortgage-rates > MR1-I7: today is the database’s: a last reading 8 days back is stale for the daily series only 1ms
 ✓ app/api/v1/mortgage-rates/mortgageRates.test.ts > GET /api/v1/mortgage-rates > MR1-I8: a failing date query is a 500 with fixed text and no outbound call 1ms
 ✓ app/api/v1/mortgage-rates/mortgageRates.test.ts > GET /api/v1/mortgage-rates > MR1-I6: no table in the database gained or lost a row over all of the calls above 15ms

 Test Files  1 passed (1)
      Tests  8 passed (8)
   Start at  14:20:27
   Duration  330ms (tests 43%, import 32%, transform 22%, setup 2%, worker 1%)

exit=0
```

### #5
```
2 network,network false true
rejected,rejected false
https://api.stlouisfed.org/fred/series/observations api_key,file_type,limit,series_id,sort_order json,100000,asc MORTGAGE30US,OBMMIC30YF GET no-store manual true 0 true
not_configured 0
```

### #7 (P3, `String()` form)
```
2001-05-28=11.111;2001-06-04=12.222;2001-06-08=13.333 2001-06-08 null unavailable upstream_error false
3:10.75:13.25 4:10.70:14.30 6:8.80:35.20 true 13.000 null
```

### #7 with A1.2 as well
```
2001-05-28=11.111;2001-06-04=12.222;2001-06-08=13.333 2001-06-08 null unavailable upstream_error false
3:10.75:13.25 4:10.70:14.30 6:8.80:35.20 true 13.000 null true
```

### #9
```
false true true true
```

### #10
```
(Use `node --trace-warnings ...` to show where the warning was created)
(node:12704) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time

 Test Files  173 passed (173)
      Tests  2061 passed (2061)
   Start at  14:20:29
   Duration  10.83s (tests 53%, import 33%, transform 12%, worker 1%)

    Isolate  173 workers spawned · ~140ms startup each (spawn + environment, per file)
             at least ~3.31s faster with isolate: false — reuses workers across files instead of one per file

exit=0
```

### #11
```
├ ƒ /api/v1/mortgage-rates
…
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
```

### #12
```
leak-exit=1
       1
```

### #13
```
process.env.FRED_API_KEY
```

### #14
```
exit=1
```

### #16
```
apps/web/app/api/v1/mortgage-rates/route.ts
apps/web/lib/mortgageRatesFetch.test.ts
```

### #19
```
exit=1
```

### #20
```
NOTICE:  database "b8_mr1_screens" does not exist, skipping
MR1 HARNESS OK desktop  (214 checks, 15 intercepted requests)
MR1 HARNESS OK phone  (200 checks, 15 intercepted requests)
PNGs in /private/tmp/claude-501/s/864365648904/scratchpad/mr1
exit=0
```

## Mutations of the new behaviour
Same method as above: applied, checked, restored.
```
R2-focus: Retry does not move focus | harness | FAILS (caught) | MR1 HARNESS FAILED B7 desktop: a 500: focus stays in the dialog while loading — saw "<body class=\"flex h-dvh overflow-hidden bg-slate-50 text-slate-900\"><div hidden=\"\"><!--$--><!--/$--></div><aside class=\""
R2-status: status line removed | MR1-U1 | FAILS (caught) | Tests  1 failed | 1 passed | 23 skipped (25) | AssertionError: Target cannot be null or undefined.
R2-status: status line removed | harness | FAILS (caught) | MR1 HARNESS FAILED document.querySelector('[data-rates-dialog]').querySelector('[role="status"]').textContent: TypeError: Cannot read properties of null (reading 'textContent')
R3: legend lists every available series | MR1-U3 | FAILS (caught) | Tests  1 failed | 1 passed | 23 skipped (25) | AssertionError: expected '<ul data-rates-legend="true" class="m…' not to contain '30-year conforming, daily'
R3: legend lists every available series | harness | FAILS (caught) | MR1 HARNESS FAILED [...document.querySelector('[data-rates-dialog]').querySelectorAll('.recharts-line-curve')].map((p) => ({ stroke: p.getAttribute('stroke'), dash: p.getAttribute('stroke-dasharray'), d: p.getAttribute('d').length 
R4: the signal is not passed to fetch | MR1-F2 | FAILS (caught) | Tests  2 failed | 2 passed | 21 skipped (25) | AssertionError: expected [ 'network', 'network' ] to deeply equal [ 'timeout', 'timeout' ]
R5: the header controls cannot shrink | harness | FAILS (caught) | MR1 HARNESS FAILED B11 desktop: header form open at 640: the title is whole and clear of the controls — saw {"lines":1,"left":32,"right":155.375,"iconLeft":155.375,"controlsRight":795.375,"win":640}
reverted; baseline probes equal: True
sources byte-identical to before the first mutation
```

## Screenshots
All PNGs in `/private/tmp/claude-501/s/864365648904/scratchpad/mr1/small/` were refreshed by this run. New: `desktop-outside.png` and `phone-outside.png` (R3), and
`desktop-header-form-open-<width>.png` and `desktop-header-form-closed-<width>.png` (R5).

## Still not verified
The real rate source, a real iPhone, and a real screen reader: the status line's words and presence are asserted,
not what a reader speaks.
