# TR1as3 evidence

Implementer's evidence bundle. Every command output below is verbatim unless marked as a summary. Blank lines of vitest
output are dropped where noted; nothing else is.

## P1 — recorded BEFORE any edit (HEAD `b8cf142f4a1cb5c08e3598b7ea4402ee010271e7`, tree unedited except plan/)

### Toolchain prerequisites T1 to T6 (measured 2027-01-01)

| # | Measured |
|---|---|
| T1 | `tsc` Version 6.0.3, `eslint` v10.12.0, `vitest/5.0.3 darwin-arm64 node-v26.3.1` |
| T2 | the dataless `find` printed nothing |
| T3 | the `* 2.*` `find` printed nothing |
| T4 | `psql`, `createdb`, `dropdb` under `/opt/homebrew/bin`; Chrome executable present; ports 3199 and 9339 free (exit 0) |
| T5 | `grep -c "SFO" apps/web/lib/travel/airportData.ts` printed `1` |
| T6 | `apps/web/.next/dev` existed; it is removed before every build and probe run (acceptance #12, #13) |

### T7 — the eleven existing files on the unedited tree

```
> @b8/web@0.1.0 test
> vitest run lib/places/routeMap.test.ts lib/places/routeMapFlights.test.ts lib/travel/routeStops.test.ts lib/travel/routeFlights.test.ts lib/travel/tripModeRoute.test.ts lib/travel/tripModeUi.test.ts lib/travel/routeMapUi.test.ts lib/travel/routeZoomUi.test.ts lib/travel/routeNumbersUi.test.ts lib/travel/flightsUi.test.ts lib/travel/placeRangeUi.test.ts
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
 Test Files  11 passed (11)
      Tests  306 passed (306)
   Start at  17:57:56
   Duration  1.35s (transform 40%, tests 32%, import 28%)
exit=0
```

Baseline: **11 files, 306 tests, all pass.**

### T7 — measured `F.width / Gb.width` of every existing fixture with 2+ groups

How measured: the eleven files were run once more on the unedited tree under a scratch vitest config (outside the repo)
whose setup file wrapped `routeMap` with `vi.mock` and, for every call with 2+ groups, recomputed the groups by the G1
predicate (the drawing loop's own expression, `isFlightArc(a, b) || a.bookendFlight === 'out' || b.bookendFlight === 'in'`),
G by G2, and `F` and `Gb` with HEAD's exported `cropBox` in the frame HEAD picks. 86 calls, 33 distinct stop lists; the run
still gave 11 files / 306 passed. Distinct fixtures, highest ratio first (stops by `short`; `|G|` is G's stop count):

| ratio F/Gb | \|G\| | groups | stops | first test seen in |
|---|---|---|---|---|
| 8.8333 | 1 | [1],[2],[3] | HNL, CDG, SYD | routeMapFlights (TRF-M7 whole frame) |
| 3.7793 | 2 | [1],[2,3] | HNL, ORD, Zqchicago | routeMapFlights (TRF-M6) |
| 3.5183 | 3 | [1],[2,3,4],[5],[6] | SFO, CDG, Zqlyon, CDG, FCO, SFO | routeMapFlights — **ALPHA** |
| 3.5183 | 1 | [1],[2],[3],[4] | SFO, CDG, FCO, SFO | flightsUi |
| 3.5183 | 1 | [1],[2] | FCO, SFO | routeMapFlights |
| 3.4827 | 2 | [1],[2,3],[4] | ZQA, California, Yosemite NP, ZQA | tripModeRoute TR1AW-R6 |
| 3.4230 | 1 | [1],[2],[3] | ZQA, ZQB, ZQC | TR1AW-R1 fixture 3 / TR1AW-U1 |
| 3.4230 | 1 | [1],[2] | ZQC, ZQB | TR1AW-R2 |
| 3.4230 | 1 | [1],[2] | ZQB, ZQC | TR1AW-R2 |
| 3.2675 | 1 | [1],[2] | SFO, CDG | routeMapFlights |
| 2.9048 | 2 | [1],[2,3],[4] | ZQA, Zqtown, Zqdale, ZQA | TR1AW-R3/R4 |
| 2.9013 | 2 | [1],[2,3],[4] | ZQA, France, Germany, ZQA | TR1AW-R3/R4 |
| 2.0707 | 2 | [1,2],[3],[4] | ZQA, ZQC, ZQB, ZQA | TR1AW-R3/R4 |
| 2.0688 | 1 | [1],[2] | YYZ, CDG | routeMapFlights |
| 1.7699 | 1 | [1],[2],[3] | ZQA, ZQB, ZQA | TR1AW-R2/R3 |
| 1.7699 | 1 | [1],[2] | ZQA, ZQB | TR1AW-R2 |
| 1.6531 | 1 | [1],[2] | ZQC, ZQA | TR1AW-R1 fixture 4 |
| 1.3214 | 3 | [1,2],[3,4,5] | Chicago, DEN, MCI, Denver, Austin | routeMapFlights |
| 1.2612 | 2 | [1],[2,3],[4] | ZQK, California, Yosemite NP, ZQK | TR1AW-R6 |
| 1.0685 | 2 | [1],[2,3] | ZQA, ZQB, Zqdale | TR1AW-R2/R5 |
| 1.0685 | 2 | [1],[2,3],[4] | ZQA, ZQB, Zqdale, ZQA | TR1AW-R3/R4 |
| 1.0559 | 4 | [1,2],[3,4,5,6] | Lisbon, SFO, SYD, Tokyo, Fiji, Yellowstone NP | routeMapFlights |
| 1 | — | 11 more fixtures, each with ratio exactly 1 (both boxes the whole frame, or G the whole trip's box) | | |

**Result: no existing fixture fires at 5x.** The highest ratio of a fixture whose G has 2+ stops is 3.7793 (HNL-ORD with
Zqchicago); ALPHA measures **3.5183**. The only fixture at or above 5 (HNL-CDG-SYD, 8.8333) has single-stop groups only, so
the `|G| >= 2` clause keeps it unfocused (it is the RF-3 shape). The G3 stop rule does not apply; the constant stays 5.

### P1 — fixture EAST, hand-derived before any code

Input: Air item, departure `SFO`, five dated cities in US states: Zqboston (MA), Zqprov (RI), Zqnewhaven (CT), Zqnyc (NY),
Zqphilly (PA), 2087-06-01 to 2087-06-05.

| Quantity | Hand-derived expectation (from SPEC G1 to F10 and HEAD's `routeStops`) |
|---|---|
| stops | 1 SFO (`bookendFlight: 'out'`), 2 Zqboston, 3 Zqprov, 4 Zqnewhaven, 5 Zqnyc, 6 Zqphilly, 7 SFO (`bookendFlight: 'in'`) |
| separators (G1) | after stop 1 (its `bookendFlight` is `out`) and before stop 7 (its `bookendFlight` is `in`); the four city legs are place legs |
| groups | `[1]`, `[2,3,4,5,6]`, `[7]` |
| G (G2) | `[2..6]`, five stops (the only group with more than one) |
| frame | `us` (every stop US-kind, all on Albers USA) — the same as HEAD |
| F | the whole US frame with its 3 % margin: width 1017.6 (960 + 2 x 28.8) |
| Gb | the padded box of five East Coast points spanning well under 115.2 / 1.3 units, so the minimum span governs: 115.2 square |
| ratio | 1017.6 / 115.2 = 8.8333, at least 5, so focus fires |
| inside set (F2) | stops 2 to 6 (all of G); stops 1 and 7 (SFO, far west) are off-crop |
| dots (F3) | five, texts `2`, `3`, `4`, `5`, `6`; no dot reads `1` or `7` |
| place arcs | 2→3, 3→4, 4→5, 5→6: both ends inside, drawn as today with 4 chevrons, no plane |
| edge arcs | 1→2 (flight-dashed, inside end 2 is the DESTINATION, glyph points inward toward Zqboston); 6→7 (flight-dashed, inside end 6 is the ORIGIN, glyph points outward toward the west edge, westward so mirrored) |
| edge marks | two (different inside points, F8 keeps them apart), both on the LEFT side of R, both labelled `SFO`, both `data-stops="1,7"` |
| arc count | 6 drawn = 4 `data-route-dir` + 0 `data-route-plane` + 2 `data-route-edge` |
| aria-label | `Route: 1 SFO, 2 Zqboston, 3 Zqprov, 4 Zqnewhaven, 5 Zqnyc, 6 Zqphilly, 7 SFO` |
| inset dots | six: five cities plus one for SFO (stops 1 and 7 share the point) |

Measured on the unedited tree with HEAD's own exported functions (scratch script outside the repo), to check the numeric
rows above: projected points SFO (106.93, 250.58), Zqboston (892.49, 162.52), Zqprov (890.27, 174.59), Zqnewhaven
(870.57, 190.45), Zqnyc (857.60, 206.28), Zqphilly (843.52, 225.55); `F` = {x -28.8, y -28.8, width 1017.6, height 639.6};
`Gb` = {x 810.40, y 136.44, width 115.2, height 115.2}; ratio 8.833333333333334; HEAD's viewBox `-28.8 -28.8 1017.6 639.6`;
`routeAriaLabel` gave exactly the string above. All match the hand derivation.

### HEAD pins for the unfocused cases (measured with the three source files stashed, i.e. HEAD's code; then restored)

Model hash is sha256 of `JSON.stringify({ ...model, box: undefined })` (the TRF-M1 convention); markup hash is over
`stripRouteZoom(renderToStaticMarkup(<TripRouteMap>))`.

| Fixture | keys | model sha256 | markup sha256 | markup bytes | viewBox | dots |
|---|---|---|---|---|---|---|
| ROAD (EAST's five cities, untyped, no flights) | frame,viewBox,box,land,arcs,chevrons,dots,strokeWidth,landStrokeWidth | `7358a28d023597dc5a8e6dbbac72267b60fbeab1e0574d88fd5f0e115df6cf7f` | `1e2276ea4a984d3da3f713644bd1a04494b45e012fbe36c221df0d939b1293d9` | 10344 | `810.4 136.44 115.2 115.2` | 1 to 5 |
| ALPHA (TR1at) | frame,viewBox,box,land,arcs,chevrons,flights,dots,strokeWidth,landStrokeWidth | `2d03af8f724ae9e31808c6672f74a8fae578667b83b32674a6be40e9c3fb65fa` | `5192af835b39b5dfe95e192204fe5ffe2d2a7d2d7e5eed05c29b5ca6d7779157` | 54668 | `149.17 4.44 405.31 202.66` | `1,6`, `2,4`, `3`, `5` |
| EAST on HEAD (before-evidence, whole frame) | …,flights,… | `7756006302981ccd4794109fc599e8ff9f373c6cf950ac9762cb54805a26115a` | `08a04e0f65e0ef2d24a006b935880c9a90aa65292d3b5358176f556e7acebbd2` | 34121 | `-28.8 -28.8 1017.6 639.6` | `1,7`, 2 to 6 |

After the edit, ROAD and ALPHA give exactly the same model and markup hashes (pinned in RF-5 / RFU-3); EAST fires.

## After the edit: acceptance commands #1 to #13 (run 2027-01-01, in this order, on the edited tree)

Pre-gate hygiene: the T3 `find` found three fresh iCloud copies (`TripRouteZoom 2.tsx`, `TripRouteMap 2.tsx`,
`routeMap 2.ts`, all timestamped during this task); they were moved to the session scratchpad, not the repo, and the `find`
was empty before every gate run below. `packages/contracts/loyalty 2.ts` and `packages/contracts/loyalty.test 2.ts` are
the known ignored copies (outside apps/web; neither ends in `.test.ts`). The dataless `find` printed nothing.

### #1 tsc
```
exit=0
```

### #2 eslint (the one line is the config's standing notice about a Pages directory; 0 problems)
```
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0
```

### #3 the two new test files (exact command)
```
> @b8/web@0.1.0 test
> vitest run lib/places/routeFocus.test.ts lib/travel/routeFocusUi.test.ts
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
 Test Files  2 passed (2)
      Tests  28 passed (28)
   Start at  18:15:17
   Duration  780ms (transform 43%, tests 30%, import 27%)
exit=0
```

The same command with `--reporter=verbose`, to show the titles (RF-1 to RF-20, RFU-1 to RFU-8; titles cut at 120 characters here only):
```
✓ lib/travel/routeFocusUi.test.ts > TR1as3 focused Route markup > RFU-1 fired: one data-route-focus on the section, one inset with a corner,
✓ lib/travel/routeFocusUi.test.ts > TR1as3 focused Route markup > RFU-2 unfocused (EAST with the flights removed, i.e. ROAD): no focus, inse
✓ lib/travel/routeFocusUi.test.ts > TR1as3 focused Route markup > RFU-3 unfocused markup is HEAD's: the TRF-M1 and ROAD hashes through strip
✓ lib/travel/routeFocusUi.test.ts > TR1as3 focused Route markup > RFU-4 tips: a key for every dot text and for 1,7; the 1,7 entry names stop
✓ lib/travel/routeFocusUi.test.ts > TR1as3 focused Route markup > RFU-5 source rules: the component imports no geometry and calls no hook; t
✓ lib/travel/routeFocusUi.test.ts > TR1as3 focused Route markup > RFU-6 the inset is pointer-events-none, a 20 % width class (not fixed px),
✓ lib/travel/routeFocusUi.test.ts > TR1as3 focused Route markup > RFU-7 edge marks are aria-hidden and the svg aria-label is routeAriaLabel 
✓ lib/travel/routeFocusUi.test.ts > TR1as3 focused Route markup > RFU-8 the page still renders TripRouteMap between <TripItemHeader and <Far
✓ lib/places/routeFocus.test.ts > TR1as3 ground groups and the focus rule > RF-1 G1 groups on EAST are [1], [2..6], [7] with G = 2..6; Car a
✓ lib/places/routeFocus.test.ts > TR1as3 ground groups and the focus rule > RF-2 the fire rule is exactly groups >= 2 && |G| >= 2 && F.width
✓ lib/places/routeFocus.test.ts > TR1as3 ground groups and the focus rule > RF-3 single-stop groups never fire: TR1AW-R1 fixtures 3 and 4, a
✓ lib/places/routeFocus.test.ts > TR1as3 ground groups and the focus rule > RF-4 tie-breaks: equal counts pick the larger span; equal spans 
✓ lib/places/routeFocus.test.ts > TR1as3 ground groups and the focus rule > RF-5 not fired: the key list is HEAD's with no focus key, and th
✓ lib/places/routeFocus.test.ts > TR1as3 what a fired focus draws > RF-6 fired: the viewBox is Gb (recomputed), the frame is the whole trip'
✓ lib/places/routeFocus.test.ts > TR1as3 what a fired focus draws > RF-7 EAST inside set: dots for stops 2 to 6 only, texts 2..6, none reads
✓ lib/places/routeFocus.test.ts > TR1as3 what a fired focus draws > RF-8 numbers are the full order: no renumbering, and the aria-label list
✓ lib/places/routeFocus.test.ts > TR1as3 what a fired focus draws > RF-9 EAST arcs by inside count: 4 place arcs with chevrons and 2 dashed 
✓ lib/places/routeFocus.test.ts > TR1as3 what a fired focus draws > RF-10 an arc with both ends off-crop is not drawn: EAST plus a far Frenc
✓ lib/places/routeFocus.test.ts > TR1as3 what a fired focus draws > RF-11 edge geometry: B lies on R, P to B is collinear with P to the true
✓ lib/places/routeFocus.test.ts > TR1as3 what a fired focus draws > RF-12 edge-mark direction: the inbound glyph points at P, the outbound o
✓ lib/places/routeFocus.test.ts > TR1as3 what a fired focus draws > RF-13 label rule: an airport gives its code, a home gives Home, 14 chara
✓ lib/places/routeFocus.test.ts > TR1as3 what a fired focus draws > RF-14 label fit: on every side (and through a corner) the estimated labe
✓ lib/places/routeFocus.test.ts > TR1as3 what a fired focus draws > RF-15 dedupe: out and back along one chord from one inside stop is one a
✓ lib/places/routeFocus.test.ts > TR1as3 locator inset > RF-16 inset: one dot per distinct point, the rectangle is Gb, the land is every rin
✓ lib/places/routeFocus.test.ts > TR1as3 locator inset > RF-17 inset corner: bl when clear, br when a dot is in bl, tl when bl and br are ta
✓ lib/places/routeFocus.test.ts > TR1as3 rounding, determinism, budgets > RF-18 no number the focus adds has more than 2 decimals, and label
✓ lib/places/routeFocus.test.ts > TR1as3 rounding, determinism, budgets > RF-19 determinism: two runs give identical bytes and the input sto
✓ lib/places/routeFocus.test.ts > TR1as3 rounding, determinism, budgets > RF-20 budgets: EAST whole TripRouteMap static HTML at most 60,000 
Test Files  2 passed (2)
Tests  28 passed (28)
exit=0
```

### #4 the eleven existing files (the exact T7 command) — same counts as T7: 11 files, 306 tests
```
> @b8/web@0.1.0 test
> vitest run lib/places/routeMap.test.ts lib/places/routeMapFlights.test.ts lib/travel/routeStops.test.ts lib/travel/routeFlights.test.ts lib/travel/tripModeRoute.test.ts lib/travel/tripModeUi.test.ts lib/travel/routeMapUi.test.ts lib/travel/routeZoomUi.test.ts lib/travel/routeNumbersUi.test.ts lib/travel/flightsUi.test.ts lib/travel/placeRangeUi.test.ts
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
 Test Files  11 passed (11)
      Tests  306 passed (306)
   Start at  18:15:09
   Duration  1.31s (transform 42%, tests 29%, import 28%)
  Transform  transforming modules took 2.77s · 42% of tracked time, re-done on every run
             persist transforms across runs with fsModuleCache: true
             learn more: https://vitest.dev/guide/improving-performance#caching-between-reruns
exit=0
```

### #5 lib/places and lib/travel (no load timeout, no rerun needed)
```
> @b8/web@0.1.0 test
> vitest run lib/places lib/travel
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
 Test Files  58 passed (58)
      Tests  1389 passed (1389)
   Start at  18:15:20
   Duration  4.76s (import 43%, tests 36%, transform 21%, worker 1%)
    Isolate  58 workers spawned · ~145ms startup each (spawn + environment, per file)
             at least ~1.06s faster with isolate: false — reuses workers across files instead of one per file
exit=0
```

### #6 the whole unit suite
```
> @b8/web@0.1.0 test
> vitest run
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
(node:78943) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:78943) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
 Test Files  239 passed (239)
      Tests  5225 passed (5225)
   Start at  18:15:28
   Duration  17.12s (tests 53%, import 34%, transform 12%, worker 1%)
    Isolate  239 workers spawned · ~144ms startup each (spawn + environment, per file)
             at least ~4.77s faster with isolate: false — reuses workers across files instead of one per file
exit=0
```

No known hold fired in this run: `yearEndMoves.test.ts` passed (it is listed as failing on the 1st of a month; it did not
fail here), and H-TR1ae-a concerns the integration config, which `npm run test -w @b8/web` does not run. So no
unedited-tree comparison was needed for #6.

### #7 no existing test touched
```
       0
```

### #8 no contract, geometry data, stops, points or numbers file touched; removed lines of routeMap.ts

First number: files changed among the listed paths. Second: lines of HEAD's `routeMap.ts` removed. Third: that line.
```
       0
1
-    if (isFlightArc(stops[i], stops[i + 1]) || stops[i].bookendFlight === 'out' || stops[i + 1].bookendFlight === 'in') {
```

Justification of the one removed line: the drawing loop's flight test is replaced by a call to the new exported
`isFlightLeg(a, b)`, whose body is exactly the removed expression. SPEC G1 requires the group split to share this
predicate with the dashing, "shared, not copied"; keeping the inline copy would have made two predicates. Behaviour is
unchanged, which #4 (all hash pins green) proves.

### #9 source rules in routeMap.ts and TripRouteMap.tsx
```
exit=0
```

### #10 readers of the bundled outlines
```
apps/web/components/PlacesMap.tsx
apps/web/lib/places/routeMap.ts
apps/web/lib/places/stateShape.ts
```

### #11 no skip / todo / only added
```
exit=0
```

`git diff` does not see untracked files, so the two new test files were also grepped directly:
`grep -nE "\b(it|describe|test)\.(skip|todo|only)\b" apps/web/lib/places/routeFocus.test.ts apps/web/lib/travel/routeFocusUi.test.ts`
printed nothing (exit 1).

### #12 build (`rm -rf apps/web/.next/dev` first)
```
> @b8/web@0.1.0 build
> next build
▲ Next.js 16.3.0 (Turbopack)
- Environments: .env.local
✓ Running next.config.ts took 63ms
  Creating an optimized production build ...
✓ Compiled successfully in 1767ms
  Running TypeScript ...
[… route list lines omitted; the /travel rows and the tail follow verbatim …]
├ ƒ /travel
├ ƒ /travel/[id]
└ ƒ /travel/miles
ƒ Proxy (Middleware)
○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
exit=0
```

### #13 probe (`rm -rf apps/web/.next/dev` first)
```
NOTICE:  database "b8_tr1as3_screens" does not exist, skipping
PROBE http FE-14 weight {"status":[200,200,200],"section":20215,"inset":7161,"page":{"east":103913,"road":85088,"bare":44726},"diffVsAbsent":59187,"diffVsUnfocused":18825,"bareHasRoute":false}
PROBE desktop FE-1 model {"focus":1,"label":"Route: 1 SFO, 2 Zqboston, 3 Zqprov, 4 Zqnewhaven, 5 Zqnyc, 6 Zqphilly, 7 SFO","vb":[810.4,136.44,115.2,115.2],"dots":["2","3","4","5","6"],"edges":[{"stops":"1,7","label":"SFO","anchor":"start"},{"stops":"1,7","label":"SFO","anchor":"start"}],"dirs":4,"planes":0,"arcs":6,"dashedEdges":2}
PROBE desktop FE-4 labels [{"inside":true,"box":[815.68,169.23,6.85,4.34],"fontPx":14},{"inside":true,"box":[815.68,224.41,6.85,4.34],"fontPx":14}]
PROBE desktop FE-5 spacing {"dots":5,"minDistance":50.92,"diameter":23.9}
PROBE desktop FE-6 inset {"corner":"bl","rect":{"left":487.59375,"top":638.328125,"right":583.59375,"bottom":699.40625},"width":96,"svgWidth":480,"pe":"none","firstSvgIsMap":true,"nested":false,"dots":[{"left":807.6663818359375,"top":326.2638854980469,"right":831.56640625,"bottom":350.1638488769531},{"left":798.4550170898438,"top":376.345947265625,"right":822.3550415039062,"bottom":400.2459411621094},{"left":716.713623046875,"top":442.1539611816406,"right":740.6136474609375,"bottom":466.053955078125},{"left":662.89697265625,"top":507.83746337890625,"right":686.7970581054688,"bottom":531.7374267578125},{"left":604.4749755859375,"top":587.7946166992188,"right":628.375,"bottom":611.694580078125}],"marks":[{"left":483.3567199707031,"top":366.0596923828125,"right":529.3457641601562,"bottom":384.0596923828125},{"left":483.7799072265625,"top":595.0184326171875,"right":529.3457641601562,"bottom":613.0184326171875}],"buttons":[{"left":917,"top":238,"right":949,"bottom":270},{"left":917,"top":270,"right":949,"bottom":302}],"insetDots":6,"rectRatio":0.11320754716981132,"cropRatio":0.11320754716981132}
PROBE desktop FE-8 tip {"key":"1,7","text":"1 🇺🇸 SFO · San Francisco 7 🇺🇸 SFO · San Francisco","links":0}
PROBE desktop FE-9 zoom {"z0":{"vb":"810.4 136.44 115.2 115.2","out":true,"dot":23.9,"glyph":15.19,"edgeT":[null,null],"inset":[487.59,638.33,96,61.08],"insetVb":"-28.8 -28.8 1017.6 639.6"},"z1":{"vb":"839.2 165.23999999999998 57.6 57.6","out":false,"dot":23.9,"glyph":15.19,"edgeT":["translate(813.280029296875 171.39999389648438) scale(0.5) translate(-813.280029296875 -171.39999389648438)","translate(813.280029296875 226.5800018310547) scale(0.5) translate(-813.280029296875 -226.5800018310547)"],"inset":[487.59,638.33,96,61.08],"insetVb":"-28.8 -28.8 1017.6 639.6"}}
PROBE desktop FE-11 places [["2","2 🇺🇸 Zqboston, MA New state 1 Jun 2087"],["3","3 🇺🇸 Zqprov, RI New state 2 Jun 2087"],["4","4 🇺🇸 Zqnewhaven, CT New state 3 Jun 2087"],["5","5 🇺🇸 Zqnyc, NY New state 4 Jun 2087"],["6","6 🇺🇸 Zqphilly, PA New state 5 Jun 2087"]]
PROBE desktop FE-13 layout {"sw":1440,"iw":1440,"svg":480}
PROBE desktop FE-16 shot "/var/folders/qh/lg29sc8x2xzd3z935xj3kb6h0000gn/T/tr1as3-shots-8DvfD6/desktop-east-route.png"
PROBE desktop FE-15 untyped {"inset":false,"edge":false,"marker":true,"dots":["1","2","3","4","5"]}
PROBE desktop FE-15 air again {"inset":true,"edges":2,"marker":true,"mode":"SFO"}
PROBE desktop FE-12 road {"focus":false,"inset":false,"edge":false,"vb":"810.4 136.44 115.2 115.2","dots":[["1","892.49","162.52"],["2","890.27","174.59"],["3","870.57","190.45"],["4","857.6","206.28"],["5","843.52","225.55"]]}
PROBE desktop FE-16 requests {"total":65,"foreign":[]}
PROBE desktop OK
PROBE phone FE-1 model {"focus":1,"label":"Route: 1 SFO, 2 Zqboston, 3 Zqprov, 4 Zqnewhaven, 5 Zqnyc, 6 Zqphilly, 7 SFO","vb":[810.4,136.44,115.2,115.2],"dots":["2","3","4","5","6"],"edges":[{"stops":"1,7","label":"SFO","anchor":"start"},{"stops":"1,7","label":"SFO","anchor":"start"}],"dirs":4,"planes":0,"arcs":6,"dashedEdges":2}
PROBE phone FE-4 labels [{"inside":true,"box":[815.68,169.3,6.85,4.21],"fontPx":10.44},{"inside":true,"box":[815.68,224.48,6.85,4.21],"fontPx":10.44}]
PROBE phone FE-5 spacing {"dots":5,"minDistance":37.93,"diameter":17.8}
PROBE phone FE-6 inset {"corner":"bl","rect":{"left":23.15625,"top":596.109375,"right":94.75,"bottom":641.84375},"width":71.59375,"svgWidth":358,"pe":"none","firstSvgIsMap":true,"nested":false,"dots":[{"left":261.7807922363281,"top":363.6944274902344,"right":279.580810546875,"bottom":381.4944152832031},{"left":254.9204559326172,"top":400.99407958984375,"right":272.7204895019531,"bottom":418.7940673828125},{"left":194.0419464111328,"top":450.005859375,"right":211.84197998046875,"bottom":467.80584716796875},{"left":153.96095275878906,"top":498.92498779296875,"right":171.760986328125,"bottom":516.7249755859375},{"left":110.4499740600586,"top":558.474609375,"right":128.25,"bottom":576.274658203125}],"marks":[{"left":20.244754791259766,"top":393.5361022949219,"right":54.488670349121094,"bottom":406.5361022949219},{"left":20.5599308013916,"top":564.0576782226562,"right":54.48867225646973,"bottom":577.0576782226562}],"buttons":[{"left":333,"top":300,"right":365,"bottom":332},{"left":333,"top":332,"right":365,"bottom":364}],"insetDots":6,"rectRatio":0.11320754716981132,"cropRatio":0.11320754716981132}
PROBE phone FE-8 tip {"key":"1,7","text":"1 🇺🇸 SFO · San Francisco 7 🇺🇸 SFO · San Francisco","links":0}
PROBE phone FE-9 zoom {"z0":{"vb":"810.4 136.44 115.2 115.2","out":true,"dot":17.8,"glyph":11.31,"edgeT":[null,null],"inset":[23.16,596.11,71.59,45.73],"insetVb":"-28.8 -28.8 1017.6 639.6"},"z1":{"vb":"839.2 165.23999999999998 57.6 57.6","out":false,"dot":17.8,"glyph":11.31,"edgeT":["translate(813.280029296875 171.39999389648438) scale(0.5) translate(-813.280029296875 -171.39999389648438)","translate(813.280029296875 226.5800018310547) scale(0.5) translate(-813.280029296875 -226.5800018310547)"],"inset":[23.16,596.11,71.59,45.73],"insetVb":"-28.8 -28.8 1017.6 639.6"}}
PROBE phone FE-11 places [["2","2 🇺🇸 Zqboston, MA New state 1 Jun 2087"],["3","3 🇺🇸 Zqprov, RI New state 2 Jun 2087"],["4","4 🇺🇸 Zqnewhaven, CT New state 3 Jun 2087"],["5","5 🇺🇸 Zqnyc, NY New state 4 Jun 2087"],["6","6 🇺🇸 Zqphilly, PA New state 5 Jun 2087"]]
PROBE phone FE-13 layout {"sw":390,"iw":390,"svg":358}
PROBE phone FE-16 shot "/var/folders/qh/lg29sc8x2xzd3z935xj3kb6h0000gn/T/tr1as3-shots-8DvfD6/phone-east-route.png"
PROBE phone FE-15 untyped {"inset":false,"edge":false,"marker":true,"dots":["1","2","3","4","5"]}
PROBE phone FE-15 air again {"inset":true,"edges":2,"marker":true,"mode":"SFO"}
PROBE phone FE-12 road {"focus":false,"inset":false,"edge":false,"vb":"810.4 136.44 115.2 115.2","dots":[["1","892.49","162.52"],["2","890.27","174.59"],["3","870.57","190.45"],["4","857.6","206.28"],["5","843.52","225.55"]]}
PROBE phone FE-16 requests {"total":64,"foreign":[]}
PROBE phone OK
PNGs in /var/folders/qh/lg29sc8x2xzd3z935xj3kb6h0000gn/T/tr1as3-shots-8DvfD6
PROBE OK 77 checks
exit=0
```

### FE-5 before-evidence on HEAD (must FAIL there)

Run with `apps/web/lib/places/routeMap.ts`, `components/TripRouteMap.tsx` and `components/TripRouteZoom.tsx` stashed (HEAD's
code), `rm -rf apps/web/.next/dev`, then `TR1AS3_HEAD=1 node plan/tasks/TR1as3-route-focus/probe.mjs` (exit 0 means "failed
as expected"); the stash was popped right after and `git diff --stat` showed the edit back.

```
PROBE desktop FE-5 HEAD spacing {"dots":6,"minDistance":5.76,"diameter":23.9}
PROBE phone FE-5 HEAD spacing {"dots":6,"minDistance":4.29,"diameter":17.8}
PROBE HEAD FE-5 FAILED AS EXPECTED at both viewports
```

On HEAD the closest two dots are about a quarter of a diameter apart (overlapping); after the edit the closest pair is
50.92 px apart at 1440 against a 23.9 px diameter (FE-5 in #13).

## Measured sizes (B1)

| What | Measured | Budget |
|---|---|---|
| EAST whole `TripRouteMap` static HTML, zoom wrapper included (RF-20) | 20,215 bytes | 60,000 |
| EAST inset markup alone (RF-20) | 7,161 bytes | 14,000 |
| EAST Route section in the served page (FE-14) | 20,215 bytes | 60,000 |
| EAST page vs the same item with no places (Route absent), raw HTML incl. RSC (FE-14) | +59,378 bytes | 140,000 |
| EAST page vs ROAD (same stops, focus not fired), raw HTML incl. RSC (FE-14) | +19,016 bytes | 140,000 |
| ROAD stripped markup (unchanged from HEAD) | 10,344 bytes | — |

Counts of things: the US geometry holds 51 outlines and 264 rings (about 121 KB of path text); the inset draws 50 of the
outlines as 65 rings (one small outline collapses entirely at the inset tolerance), in one path. The main svg's crop
draws 13 outline entries.

## Non-vacuity (mutation probes, reverted; the file was restored from a copy and `git diff --stat` re-checked)

Each mutation of `routeMap.ts` was run against the two new test files only:

| Mutation | Result |
|---|---|
| edge glyph always points outward (`const s = 1`) | 2 failed |
| group split by `isFlightArc` only (bookend legs not separators) | 13 failed |
| `ROUTE_FOCUS_RATIO` 4.8 instead of 5 | 1 failed (RF-2's [4.5, 5) fixture fires) |
| no F8 dedupe | 1 failed (RF-15) |

## Screenshots

Full-size PNGs stay in the probe's temp directory (`/var/folders/.../tr1as3-shots-8DvfD6/desktop-east-route.png`,
`phone-east-route.png`), never in the repo. Shrunk copies (`sips -Z 900`) were read: the crop shows the five East Coast
dots 2 to 6 apart with chevrons, two dashed edge arcs ending at the west border in a plane and `SFO` (the inbound plane
pointing east, into the crop; the return plane pointing west), and the inset in the bottom-left corner with the whole US,
the SFO dot and the focus rectangle; the zoom buttons top right. Same layout at 390 px.

## Palette

The Route is `ROUTE_HEX` (slate-700) throughout, as the file it lives in: edge arcs, glyphs and labels slate-700 with a
white halo; the inset is white with a `gray-200` border and the map's neutral land fill, matching the Route svg's own
`gray-100` border and the trip page's grays. No second hue.

## Deviations and notes

- **Label box height.** F7 fixes the width estimate (0.65 x 14u per character) but not the height; the code takes a 1.2
  line box (8.4u above and below the baseline centre) so the inward shift is never optimistic. RF-14 checks the 14u box,
  which is inside the larger one.
- **Edge-mark stroke widths are `style`, not attributes.** The zoom wrapper both counter-scales a mark's group and divides
  every `stroke-width` attribute by the zoom; an attribute inside the mark would thin twice (failure mode 8). Outside the
  marks nothing changed.
- **Tip placement for a shared key.** Two marks can carry the same `data-stops` (EAST's two `1,7`). The wrapper remembers
  the mark last hovered or tapped and opens the tip there; otherwise it falls back to the existing dot lookup. Additive.
- **Counter-scale centre of an edge mark** is its glyph (`data-edge-glyph`), not glyph plus label, so the glyph stays on its
  arc's end under zoom (Z2 says "about their own centre like dots"; the glyph is the mark's anchor).
- **RF-10** uses a flight on from France to Tokyo after the French pair: with SFO and France alone the whole route measures
  under 5x in the World frame (the East Coast group's box is the minimum 115.2 units), so the fixture would not fire. The
  far group is still "a far two-stop ground group in Europe linked by flights"; the Tokyo stop makes the far-to-far flight.
- **RF-18's per-step fixture** was found by a scratch search over one town's longitude (the first five fixtures all happened
  to round the same both ways); the search itself is not in the repo, the fixture and the assertion are.
- **#3 titles.** The exact #3 command prints only counts; it was also run with `--reporter=verbose` to show the titles.
