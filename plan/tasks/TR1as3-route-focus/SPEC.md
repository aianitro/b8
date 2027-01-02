# TR1as3-route-focus — Route map focuses on the ground trip, far flights as edge arrows
**Roadmap item:** none in ROADMAP.md §5. `plan/tasks/TR1as3-route-focus/ITEM.md` (owner 2027-01-01: "yes" to focus on the largest ground group, edge arrows and a locator inset; small multiples per group NOT wanted) stands in for the §5 step. Tier: Light (BUILD.md A8).
**Status:** FROZEN (G0 2027-01-01)
**Author:** spec-writer

**How figures are handled (AGENTS.md public-repo rule).** No money, no ledger data. Fixtures are fabricated: towns named `Zq…`, dates in 2087, coordinates real-world-shaped but owned by the fixture. The one real code used is the public IATA code `SFO`. No dollar figure appears in any tracked file.

## Goal
On `/travel/[id]`, when an item's Route has a ground trip that is tiny next to the whole route (a west-coast start, a flight east, then a road trip of close East Coast stops), the Route map is cropped to that ground trip so its dots stop overlapping. Far stops are not drawn as dots. Each flight that leaves or enters the crop is drawn as a dashed line from the inside stop toward the true direction of the far stop, ending at the crop border in an "edge mark" (plane or chevron plus the far stop's short label) that shows the stop's tooltip on hover or tap. A small locator inset in a free corner shows the whole route (coarse outlines, tiny dots, and a rectangle for the focused crop). Stop numbers are the trip's full order. When the focus rule does not fire, the Route markup is byte-identical to HEAD; the existing hash-pinned tests prove it and stay unedited. No contract, route, migration, schema or money change.

## The rules (decided here)

### Ground groups and the focus rule (pure geometry, `lib/places/routeMap.ts`)
**G1 Groups.** The ordered stops (home bookends and airports included, numbers as today) are split into maximal runs. Stop i and i+1 are in different groups exactly when the arc between them is DRAWN AS A FLIGHT today: `isFlightArc(stops[i], stops[i+1])`, or `stops[i].bookendFlight === 'out'`, or `stops[i+1].bookendFlight === 'in'`. This is the predicate the drawing loop already uses to dash an arc; the implementer must not introduce a second, diverging predicate (the same expression is shared, not copied). Counts are in stops after the S5 collapse (not in distinct points).
**G2 Chosen group G.** The group with the most stops; tie: the larger projected span (`max(bbox width, bbox height)` of its projected points, unrounded); tie: the one whose first stop has the lowest number. A group of one stop is never chosen: focus requires G to have at least 2 stops (two adjacent stops always differ in point, so G has at least 2 distinct points).
**G3 Threshold and measure.** Let `F` = `cropBox(all stops' projected points)` and `Gb` = `cropBox(G's projected points)`, both from the existing `cropBox` in the frame the whole trip already chooses (`frameOf(stops)`: the frame never changes because of focus; `data-route-frame` is unchanged). The measure is the box WIDTH (the box is always at least as wide as tall, and the whole-frame fallback reports 1017.6). Focus fires exactly when there are at least 2 groups AND G has at least 2 stops AND `F.width >= 5 × Gb.width` (non-strict). 5x, not the ITEM's "~4x", because of the minimum crop span (115.2 units) and the TR1at Alpha fixture, whose ratio is near 4.0 by hand estimate. **If any existing unchanged fixture fires at 5x, the implementer stops at G2 and reports the measured ratios; the constant is never tuned to make a test pass.** Span, not area.
**G4 Not fired.** Whenever G3 is false, `routeMap(stops)` returns exactly HEAD's model (same keys in the same order, no `focus` key) and `TripRouteMap` renders exactly HEAD's bytes. `routeStops.ts` is not edited.

### What a fired focus draws
**F1 Crop.** The viewBox is `Gb` (same padding, minimum span, aspect clamp as HEAD), centred on G's points, same `u = width / 480`. Outlines are clipped and simplified for that crop exactly as today (A1 of TR1as: clip to the box grown by 5 %, RDP at 0.4u).
**F2 Inside.** A stop is INSIDE when its projected point lies in rect R = the viewBox inset by 12u on every side (inclusive). Every G stop is inside (F2 padding guarantees at least 14u). A stop of another group can also be inside, and is drawn as a normal dot. Every other stop is OFF-CROP and gets no dot.
**F3 Dots and numbers.** One dot per distinct INSIDE point, drawn exactly as today (r 12u, slate, white number, `data-stops` on a revisited point). Numbers are the trip's FULL order: in the fixture below the dots read 2 to 6, never 1 to 5. `routeNumbers.ts` (the Places box numbers) is unchanged.
**F4 Arcs by inside count.** Both ends inside: unchanged (same quadratic, chevron or plane, dash). Exactly one end inside: an EDGE ARC (F5). Both ends off-crop: NOT drawn, no mark. The `[data-route-arc]` count equals the number of arcs drawn.
**F5 Edge arc.** A straight segment (no bow) from the inside dot's centre P toward the far stop's true projected point T (unrounded, even if far outside the frame), ending at B, the point where the ray P→T leaves R. Stroke width 2u, same slate and 0.8 opacity. Dashed with today's `6u 5u` pattern when the leg is a flight (by G1); solid otherwise. It carries `data-route-arc=""` and `data-route-edge-arc=""` (plus `data-route-flight=""` when dashed). It is not a quadratic and is never a great circle.
**F6 Edge mark.** A group `<g data-route-edge="" data-stops="<n[,n…]>" aria-hidden="true">` at B containing:
- a glyph, 14u: the TR1at plane (`ROUTE_PLANE_PATH`, mirrored for a westward heading by the same rule as `planeMark`) for a flight leg, or the TR1as chevron for a non-flight leg. It points along the direction of TRAVEL: toward B when the inside end is the leg's origin, back toward P when it is the destination. The glyph carries neither `data-route-plane` nor `data-route-dir`, so HEAD's counts of those stay about HEAD's arcs.
- a `<text>` label at 14u, weight 600, slate-700, with a 3u white halo (`stroke` + `paint-order="stroke"`). Label = the far stop's `short` (an airport gives its IATA code; a home gives `Home`), at most 12 code points; longer gives the first 11 plus `…`.
- `data-stops` = the far point's stop numbers, ascending, joined by `,`, the same text a dot at that point would carry.
Invariant on a fired map: `count([data-route-arc]) == count([data-route-dir]) + count([data-route-plane]) + count([data-route-edge])`.
**F7 Label placement.** By the side of R that B lies on (a corner goes to left/right): right side → anchor end, 10u left of B; left side → anchor start, 10u right of B; top → anchor middle, 16u below B; bottom → 16u above B. Each label is shifted inward, estimating 0.65 × 14u per character, so its box lies wholly inside the viewBox. No collision avoidance between marks or with dots (non-goal).
**F8 Dedup.** Edge arcs sharing the same inside point and the same far point (for example an outbound leg and its return along one chord) are ONE arc and ONE mark. Flight beats non-flight for the dash, the plane follows the lowest arc index, and `data-stops` is the union. Edge arcs from DIFFERENT inside points to one far point stay separate (two marks, both labelled the same).
**F9 Tooltips.** Hover (mouse) or tap (touch, within the existing 24 px reach) on an edge mark shows the same tip a dot shows: one line per stop in `data-stops` (number, flag or tree, label, own date), all stops at that far point, keyed by the `data-stops` text. Tips carry no link. Zoom, pan, Escape and leaving hide it, as for dots.
**F10 Accessible text.** The svg's `aria-label` is `routeAriaLabel(stops)` over ALL stops in order, off-crop ones included (`Route: 1 SFO, 2 Zqboston, …, 7 SFO`). Inset and edge marks are `aria-hidden`.

### Locator inset
**L1 What.** `<div data-route-inset="" data-corner="bl|br|tl" aria-hidden="true" class="pointer-events-none …">` holding one svg of the WHOLE-trip view `F` (same viewBox as HEAD would have drawn), containing: land rings at coarse simplification, one tiny dot per distinct stop point (`data-inset-dot`, including far and inside stops; a revisited point is one dot), and one unfilled rectangle (`data-inset-focus`) equal to the focused crop `Gb`.
**L2 Simplification.** Rings clipped to `F` grown 5 % and simplified with RDP at `0.5 × F.width / 90` units (half a CSS pixel at a 90 px inset). Inset dots r = `F.width / 60`; rect stroke `F.width / 90`. Every number rounded once to 2 decimals.
**L3 Size.** Width is 20 % of the main svg's drawn width (96 px at the 480 px maximum, about 72 px at a 390 px viewport); height follows F's aspect. It is HTML positioned over the wrapper, not nested in the main svg, so zoom never rescales it. It sits after the main `<svg>` in DOM order (the zoom client takes the first svg).
**L4 Corner.** Candidates in order: bottom-left (`bl`), bottom-right (`br`), top-left (`tl`); top-right belongs to the zoom buttons. Each keeps a 2 %-of-width margin. Take the first candidate whose rectangle, with 1 % extra clearance, overlaps no drawn dot and no edge-mark box (glyph plus estimated label). If none is clear, NO inset is drawn (no `data-route-inset`); the map is otherwise unchanged.
**L5 Static.** The inset never moves or redraws on zoom or pan; its rectangle is the focused crop at 1x.

### Zoom
**Z1.** Zoom-out reach: NONE beyond the focused crop. The base viewBox is the focus crop; zoom stays 1x to 8x (`ROUTE_MAX_ZOOM`); the inset alone carries the overview (cheaper: no outline set for F in the main svg). Buttons, wheel, double-click, pinch and drag behave as today.
**Z2.** On zoom, edge marks are counter-scaled about their own centre like dots, and stroke widths and dashes of edge arcs are counter-scaled like all others. An edge mark may leave the view when zoomed; that is accepted. `TripRouteZoom.tsx` changes additively only: the mark collection also covers `[data-route-edge]`, and hover/tap find it by `data-stops`. The inset is never collected.

### Budgets
**B1.** For the East Coast fixture, the whole `TripRouteMap` HTML (static render, zoom wrapper included) is at most 60,000 bytes; the inset markup alone at most 14,000 bytes; on the full item page the raw-HTML difference versus the same item with focus removed is at most 140,000 bytes (RSC repeat included, TR1as PR-9). If infeasible, the implementer stops at G2 and reports the measured sizes; the numbers are not raised silently.
**B2.** Rounding: projection, crop, ray, label-fit arithmetic on unrounded numbers; each number rounded ONCE to 2 decimals when written (`num`); no emitted coordinate has more than 2 decimals.

## Conventions this task must honor
- **Sign:** not applicable; no amount is read or shown. Screen axes: y points down; a heading of 0 is east, 90 south (as `planeMark`).
- **Rounding:** once, at emission, 2 decimals (B2). Threshold and inside tests use unrounded values.
- **Landscape + exclusions:** not applicable; no ledger read (`hidden`, `exclude_from_budget` do not apply). Nothing here reads transactions, `visibleTransactions`, `eligibleCharges` or a gift surface.
- **Null semantics:** focus not firing is the ABSENCE of the `focus` key and of all new markup, never an empty inset or an empty edge layer. A clear-corner-less inset is omitted, not drawn overlapping. A far point is never replaced by (0,0).

## Non-goals
The reviewer enforces each as a defect if present.
- **No small multiples** (no map per ground group), no roads or real paths, no great circles, no distance or time text.
- **No label collision work** (marks against dots or each other) beyond the fit-inside-the-viewBox shift of F7.
- **No change to the /travel list map** (`PlacesMap`, `PlacesMapZoom`), to `mapWorld`/`mapUs`/city modules or `scripts/buildPlacesMap.mjs`, and no new bundled data.
- **No zoom-out to the whole trip** in the main svg; no inset that moves, updates on pan or zoom, or is clickable.
- **No edit to `routeStops.ts`, `routePoints.ts`, `routeNumbers.ts`, the Places box, the page (`app/travel/[id]/page.tsx`), any contract, route, migration or schema.** The model and markup change only when G3 fires.
- **No re-pinning or editing of any existing test.** No change to the threshold after measuring an existing fixture (G3 stop rule).
- **No edge arc for an arc with both ends off-crop; no dot for an off-crop stop; no renumbering of stops.**
- **No `'use client'` outside `TripRouteZoom.tsx`; no `.reduce(`, `dangerouslySetInnerHTML`, `confirm(`, `fetch(`, clock read in `routeMap.ts` or `TripRouteMap.tsx`.** `TripRouteMap.tsx` still imports no geometry and calls no `use…(` hook (RU-3).

## Contracts touched
None. No `packages/contracts/**`, migration, `db/schema.sql` or `apps/web/app/api/**` file. Expected class: none. (`RouteMapModel` is a server-internal type, not a contract.)

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Node + repo deps | **yes** | n/a | `npx tsc --version && npx eslint --version && npx vitest --version` | |
| T2 | No iCloud-dataless files under touched trees (dataless = unread, never empty) | **yes** | `brctl download` | `find apps/web/lib/places apps/web/lib/travel apps/web/components packages/contracts -flags +dataless \| head -1` prints nothing | |
| T3 | No stale `* 2.ts(x)` copies in apps/web | **yes** | move to scratchpad | `find apps/web -name '* 2.*' -not -path '*/node_modules/*' -not -path '*/.next/*' \| head -1` prints nothing (`packages/contracts/loyalty 2.ts` is the known gitignored exception) | |
| T4 | Local Postgres (`createdb`/`dropdb`/`psql`), Chrome at `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`, ports 3199 and 9339 free | **yes** (#13) | n/a | `command -v psql createdb dropdb && test -x "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" && ! lsof -i :3199 -i :9339` | |
| T5 | The bundled airport table holds `SFO` (public IATA) | **yes** (#13) | existing | `grep -c "SFO" apps/web/lib/travel/airportData.ts` prints at least `1` | |
| T6 | `apps/web/.next/dev` removed before build or probe | **yes** | `rm -rf apps/web/.next/dev` | `test ! -e apps/web/.next/dev` | |
| T7 | HEAD baselines recorded in GATES.md before any edit: unit result of the eleven existing test files of acceptance #9, and the measured `F.width / Gb.width` ratio of every fixture in those files that has 2+ groups | **yes** | run on the unedited tree | `npm run test -w @b8/web -- lib/places/routeMap.test.ts lib/places/routeMapFlights.test.ts lib/travel/routeStops.test.ts lib/travel/routeFlights.test.ts lib/travel/tripModeRoute.test.ts lib/travel/tripModeUi.test.ts lib/travel/routeMapUi.test.ts lib/travel/routeZoomUi.test.ts lib/travel/routeNumbersUi.test.ts lib/travel/flightsUi.test.ts lib/travel/placeRangeUi.test.ts` → all pass | |
| T8 | Live Plaid, prod DB, network map, live geocoder | **NO** | not needed | n/a | n/a |

### Prerequisites the implementer must create (each is a deliverable)
- **P1 (before any edit):** record the T7 baselines and the East Coast fixture's hand-derived expected values (groups, G, inside set, edge list, dot texts, aria-label) in EVIDENCE.md.
- **P2:** `apps/web/lib/places/routeFocus.test.ts` (geometry and model, node), `apps/web/lib/travel/routeFocusUi.test.ts` (markup and source rules, `renderToStaticMarkup`), and `plan/tasks/TR1as3-route-focus/probe.mjs` adapted from `plan/tasks/TR1at-trip-flights/probe.mjs` (throwaway DB `b8_tr1as3_screens` created and dropped by name, demo seed, minted session, headless Chrome over CDP, port 3199, CDP 9339, fabricated `ZQRM` rows, PNGs to a temp dir, never the repo). The probe prints `PROBE OK <n> checks` only after every check passed at both viewports.
- **Fixture EAST (used by unit tests and the probe).** An Air item (`trip_mode='air'`, `departure_airport='SFO'`) with five cities, dated, in US states: `Zqboston` (MA, 42.36/-71.06, 2087-06-01), `Zqprov` (RI, 41.82/-71.41, 06-02), `Zqnewhaven` (CT, 41.31/-72.93, 06-03), `Zqnyc` (NY, 40.71/-74.00, 06-04), `Zqphilly` (PA, 39.95/-75.17, 06-05). Expected stops: 1 SFO (`bookendFlight:'out'`), 2 to 6 the cities, 7 SFO (`bookendFlight:'in'`); groups `[1]`, `[2..6]`, `[7]`; G = 2..6; frame `us`. The F.width is the whole-frame 1017.6 and Gb.width at least 115.2, so the ratio is at most 8.83 and focus fires. Two edge marks, both labelled `SFO`, both with `data-stops="1,7"`.

## Existing tests that must change, and why
| File | What changes | Why |
|---|---|---|
| (none) | No existing test file is edited, re-pinned or deleted. | G4: when focus does not fire the bytes are HEAD's. The hash pins (TRF-M1, TR1AW-R1 x12, tripModeUi U1, routeMapUi, routeNumbersUi) and RU-3/RZ-2 source scans must pass UNCHANGED. If one fails, the diff has a defect, or (fixture fires at 5x) the G3 stop rule applies. |

## Acceptance commands
All from the repo root; vitest paths are relative to `apps/web` (workspace cwd).

| # | Command | Expected |
|---|---|---|
| 1 | `npx tsc --noEmit --incremental false -p apps/web/tsconfig.json; echo "exit=$?"` | `exit=0`, no other output |
| 2 | `npx eslint apps/web/lib/places/routeMap.ts apps/web/components/TripRouteMap.tsx apps/web/components/TripRouteZoom.tsx apps/web/lib/places/routeFocus.test.ts apps/web/lib/travel/routeFocusUi.test.ts; echo "exit=$?"` | `exit=0`, 0 problems (slow; background) |
| 3 | `npm run test -w @b8/web -- lib/places/routeFocus.test.ts lib/travel/routeFocusUi.test.ts; echo "exit=$?"` | `exit=0`; 0 failed, 0 skipped; titles contain `RF-1` to `RF-20`, `RFU-1` to `RFU-8` (at least 28 tests) |
| 4 | The exact T7 command (eleven existing files) `; echo "exit=$?"` | `exit=0`, the same pass counts as recorded in T7 (byte-identity of every non-fired case) |
| 5 | `npm run test -w @b8/web -- lib/places lib/travel; echo "exit=$?"` | `exit=0` except named known holds (T7/H-list: a source-scan file that times out at 5 s under load is rerun alone and both runs recorded) |
| 6 | `npm run test -w @b8/web; echo "exit=$?"` | `exit=0` apart from known HEAD holds, each shown to fail identically on an unedited tree |
| 7 | `git diff --name-only HEAD -- apps/web/lib/places/routeMap.test.ts apps/web/lib/places/routeMapFlights.test.ts apps/web/lib/travel/routeStops.test.ts apps/web/lib/travel/routeFlights.test.ts apps/web/lib/travel/tripModeRoute.test.ts apps/web/lib/travel/tripModeUi.test.ts apps/web/lib/travel/routeMapUi.test.ts apps/web/lib/travel/routeZoomUi.test.ts apps/web/lib/travel/routeNumbersUi.test.ts apps/web/lib/travel/flightsUi.test.ts apps/web/lib/travel/placeRangeUi.test.ts \| wc -l` | `0` (no existing test touched, so no pin moved) |
| 8 | `git diff --name-only HEAD -- packages/contracts migrations db apps/web/app apps/web/lib/places/mapWorld.ts apps/web/lib/places/mapUs.ts apps/web/lib/places/mapWorldCities.ts apps/web/lib/places/mapUsCities.ts apps/web/scripts/buildPlacesMap.mjs apps/web/lib/travel/routeStops.ts apps/web/lib/travel/routePoints.ts apps/web/lib/travel/routeNumbers.ts \| wc -l` and `git diff -U0 HEAD -- apps/web/lib/places/routeMap.ts \| grep -cE '^-[^-]'` | first prints `0`; second is reported (additions to HEAD's lines only are expected; any removed line of the unfocused path is listed and justified in GATES.md) |
| 9 | `! grep -nE "\.reduce\(\|dangerouslySetInnerHTML\|\bconfirm\(\|\bfetch\(\|Date\.now\|new Date\(\|'use client'\|visibleTransactions\|eligibleCharges\|giftViewer" apps/web/lib/places/routeMap.ts apps/web/components/TripRouteMap.tsx` | exit 0 (comments count) |
| 10 | `grep -rlE "from '[^']*/map(World\|Us)(Cities)?'" apps/web/app apps/web/components apps/web/lib --include='*.ts' --include='*.tsx' \| grep -v '\.test\.ts$' \| sort` | exactly `apps/web/components/PlacesMap.tsx`, `apps/web/lib/places/routeMap.ts`, `apps/web/lib/places/stateShape.ts` (PL1-UI7, PL2-UI7 stay green) |
| 11 | `! git diff -U0 HEAD -- apps/web packages/contracts \| grep -E "^\+.*\b(it\|describe\|test)\.(skip\|todo\|only)\b"` | exit 0 |
| 12 | `rm -rf apps/web/.next/dev && npm run build -w @b8/web; echo "exit=$?"` | `exit=0`, `/travel/[id]` in the route list |
| 13 | `rm -rf apps/web/.next/dev && node plan/tasks/TR1as3-route-focus/probe.mjs; echo "exit=$?"` | `exit=0`, last line `PROBE OK <n> checks`, n at least 40, covering FE-1 to FE-16 at BOTH 1440 px and 390 px |

Non-vacuity: #3 fails a stub because cases assert exact group lists, inside sets, dot texts, edge-mark counts and `data-stops`, and the fire/no-fire biconditional over a ratio table. #4 and #7 fail if the unfocused path drifted by a single byte or a pin was moved. #8 fails on a contract, geometry or stops edit. #13 fails on overlapping dots (FE-5 is also run on HEAD as before-evidence and must FAIL there), a missing edge mark, a label outside the viewBox, an inset over a dot, or a sideways scroll.

## Named test cases
`routeFocus.test.ts` (node; every ratio is recomputed in the test from exported `cropBox` and `projectUs` / `projectWorld`, never copied):
- **RF-1** G1 groups on EAST: `[1]`, `[2..6]`, `[7]`; G = 2..6. Car-mode and untyped item with no flight: exactly one group, no `focus`.
- **RF-2** fire rule biconditional: over at least 12 fixtures, `(model has focus) === (groups >= 2 && |G| >= 2 && F.width >= 5 * Gb.width)`, including one fixture with ratio in [4.5, 5) (no fire) and one in [5, 5.5] (fires); the test asserts each fixture's ratio lies in its stated range so the fixtures are not vacuous.
- **RF-3** single-stop groups never fire: TR1AW-R1 fixtures 3 and 4 (all flights), and a fixture with two flights and no ground stop.
- **RF-4** tie-breaks: two groups of equal stop count pick the larger projected span; equal span picks the earlier first stop; a 2-stop group loses to a 3-stop group even if wider.
- **RF-5** not fired ⇒ model key list equals HEAD's (`frame, viewBox, box, land, arcs, chevrons, [flights], dots, strokeWidth, landStrokeWidth`), no `focus` key; passing the three TR1as fixtures (Europe, US, world) and ALPHA gives HEAD's model hash (values copied from TRF-M1 and the existing ALPHA assertions).
- **RF-6** fired: viewBox equals `Gb` (recomputed); frame equals the whole-trip frame; `u` from the crop width.
- **RF-7** inside set on EAST: dots for stops 2 to 6 only, texts `2`..`6`; NO dot text `1` or `7`; every dot centre within R.
- **RF-8** numbers are the full order: dot texts are not renumbered; the aria-label lists 7 stops including both `SFO`.
- **RF-9** arcs by inside count on EAST: 4 place arcs (2→3 … 5→6) with chevrons; 2 edge arcs (1→2 and 6→7) both `data-route-edge-arc` and flight-dashed; `count(arc) == dir + plane + edge`.
- **RF-10** both-ends-off-crop arc is NOT drawn: fixture EAST plus a far two-stop ground group in Europe linked by flights; the Europe-internal arc and the flight between the two far stops produce no `data-route-arc` and no `data-route-edge`; arc count is asserted exactly.
- **RF-11** edge-arc geometry: B lies on the boundary of R; the segment P→B is collinear with P→T (cross product within 0.01 unit); B is the exit point (no point of the segment past B lies in R); the far point T is never used rounded.
- **RF-12** edge-mark direction: the outbound leg's glyph heads toward B, the return leg's heads back toward P (the westward plane mirrored exactly as `planeMark`); a non-flight straddling leg (an `hidden` fixture of two adjacent ground stops, one inside, one outside) gets a chevron and a solid arc.
- **RF-13** label rule: airport gives its IATA code; home gives `Home`; a 14-char town gives 11 chars + `…`; a 12-char town is unchanged.
- **RF-14** label fit: for each side of R (fixtures aiming left, right, top, bottom and a corner) the estimated label box (0.65 × 14u per char) lies inside the viewBox; side rule of F7 holds.
- **RF-15** dedupe: outbound and return flights along one chord from one inside stop give ONE edge arc and one mark with a merged `data-stops`; two different inside stops toward one far point give two marks.
- **RF-16** inset: one `data-inset-dot` per distinct point; a revisited point (SFO twice) is one dot; the focus rectangle equals `Gb` in F-coordinates (recomputed); simplification eps `0.5 × F.width / 90` (an outline ring with points closer than eps collapses); numbers at most 2 decimals.
- **RF-17** inset corner: `bl` chosen when clear; on a fixture whose dots occupy the `bl` region `br` is chosen, and so on to `tl`; on a fixture with a dot in all three corner rectangles (recomputed by the test) NO inset is produced (negative control for "stays clear of the dots").
- **RF-18** rounding: no emitted number in the focus additions has more than 2 decimals; a fixture whose per-step rounding would differ from once-at-end gives the once-at-end value.
- **RF-19** determinism: two runs give a byte-identical model; input stops not mutated.
- **RF-20** budgets: EAST whole `TripRouteMap` static HTML at most 60,000 bytes; inset markup at most 14,000 bytes; both measured and printed.

`routeFocusUi.test.ts` (`renderToStaticMarkup`, plus source scans):
- **RFU-1** fired: one `data-route-focus=""` on the section, one `data-route-inset` with `data-corner`, `aria-hidden`, and the inset svg AFTER the main svg; edge marks carry `data-route-edge` and `data-stops="1,7"`.
- **RFU-2** unfocused fixture (EAST with the flights removed): no `data-route-focus`, no `data-route-inset`, no `data-route-edge`, no `data-route-edge-arc`.
- **RFU-3** unfocused markup equals HEAD's: the TRF-M1 snapshot hashes and byte counts pass via `stripRouteZoom`, and between `</svg>` and the button block there is nothing new.
- **RFU-4** tips prop: the tips object has a key for every dot text and for `1,7`; the `1,7` entry names stops 1 and 7 with label `SFO · San Francisco`-style text and no date for bookends.
- **RFU-5** source rules: `TripRouteMap.tsx` imports no `mapWorld|mapUs|projection`, calls no `use…(`, the `<svg` tag has no `z-|absolute|fixed`; `TripRouteZoom.tsx` still matches the RZ-2 no-geometry rule and its only changes are additive (selector `[data-route-edge]`, hover/tap by `data-stops`).
- **RFU-6** inset is `pointer-events-none`, 20 % width class (not a fixed px), not inside the main svg.
- **RFU-7** edge mark text is `aria-hidden`; the svg `aria-label` equals `routeAriaLabel` over all stops.
- **RFU-8** page source unchanged: `app/travel/[id]/page.tsx` still renders `TripRouteMap` between `<TripItemHeader` and `<FareWatchSummary` (the RU-4 assertion re-run, not edited).

## Probe checks (acceptance #13; desktop 1440 px and phone 390 px, touch + standalone on 390)
Fabricated rows: member `ZQRM Ann`; item `ZQRM East` = fixture EAST (Air, SFO); item `ZQRM Road` = the same five cities, untyped, no flights.
- **FE-1** East: exactly one `[data-route-focus]`; 5 `[data-route-dot]` with texts `2` to `6`; none reads `1` or `7`.
- **FE-2** East: 2 `[data-route-edge]`, both `data-stops="1,7"`, label text `SFO`, both on the left (west) side; 4 chevrons (`data-route-dir`); 2 dashed edge arcs; arc count equals dir + plane + edge.
- **FE-3** the main svg viewBox width is at most 200 (not the 1017.6 whole frame) and its aspect is within [1, 2].
- **FE-4** every edge label's `getBBox()` lies within the current viewBox (0.5u tolerance); the label's rendered font size is at least 9 CSS px at 390 px.
- **FE-5** no two dot circles overlap: for every pair, centre distance is at least one dot diameter in CSS px, at both viewports. (Run the same check against HEAD: it must FAIL there; recorded as before-evidence.)
- **FE-6** inset: present, `data-corner` one of `bl|br|tl`, width within 1 px of 20 % of the svg's width (at least 90 px at 1440, at least 68 px at 390), `pointer-events: none`; its rect intersects no dot, no edge mark and no zoom button (`getBoundingClientRect`).
- **FE-7** inset content: 6 `data-inset-dot` (five cities + one SFO); the focus rect's width divided by the inset viewBox width equals `Gb.width / F.width` within 0.005.
- **FE-8** hover an edge mark (mouse, 1440) and tap it (touch, 390): `[data-route-tip]` appears containing `1`, `7` and `SFO`; Escape hides it.
- **FE-9** zoom: 1x zoom-out button disabled; click zoom-in: the viewBox width halves; the edge marks and the dots keep their on-screen size (counter-scale) within 1 px; the inset is unchanged; zoom can never make the viewBox wider than at load; reset restores the load viewBox exactly.
- **FE-10** aria-label equals `Route: 1 SFO, 2 Zqboston, 3 Zqprov, 4 Zqnewhaven, 5 Zqnyc, 6 Zqphilly, 7 SFO`.
- **FE-11** Places box numbers unchanged: each of the five city lines carries its stop number 2 to 6 as today; no line shows `1` or `7`.
- **FE-12** Road item: no `[data-route-focus]`, `[data-route-inset]`, `[data-route-edge]`; its dots and viewBox equal those of HEAD (recorded).
- **FE-13** at 390 px `document.documentElement.scrollWidth <= window.innerWidth`; the svg is at most 480 px wide.
- **FE-14** page weight: section HTML at most 60,000 bytes, inset at most 14,000 bytes, route-present versus route-absent raw page HTML difference at most 140,000 bytes.
- **FE-15** inline edit: remove the flights' effect (set the item untyped via the existing inline control) and after the existing refresh the focus, inset and edge marks are gone with no reload; set Air again and they return.
- **FE-16** no request to a map or tile host; one PNG per viewport in a temp dir, shrunk with `sips -Z 900` before reading.

## Negative controls
| # | Rule | Input that must be rejected/excluded | Asserted by |
|---|---|---|---|
| 1 | Focus does not fire below 5x | ratio in [4.5, 5) | RF-2 |
| 2 | A single-stop group never fires focus | all-flight fixtures (TR1AW-R1 3 and 4) | RF-3, #4 |
| 3 | Unfocused bytes are HEAD's | TRF-M1 fixtures, TR1AW-R1 x12, tripModeUi U1 | RF-5, RFU-3, #4, #7 |
| 4 | Off-crop stops get no dot | stops 1 and 7 (SFO) on EAST | RF-7, FE-1 |
| 5 | Numbers are not renumbered | dot text `1` must not appear for stop 2 | RF-8, FE-1, FE-11 |
| 6 | An arc with both ends off-crop is not drawn | Europe-internal and far-to-far arcs | RF-10 |
| 7 | The far point direction is the true one, not the border | ray through the unrounded T | RF-11 |
| 8 | A return leg's mark points inward, not outward | return flight | RF-12 |
| 9 | Duplicate chords give one mark | outbound + return | RF-15 |
| 10 | The inset never sits on a dot | dots in all three corners ⇒ no inset | RF-17, FE-6 |
| 11 | Zoom cannot reach outside the crop | zoom-out at 1x | FE-9 |
| 12 | Labels stay inside the viewBox | marks on each side and corner | RF-14, FE-4 |
| 13 | Road-only items are untouched | same five cities, one group | RFU-2, FE-12 |
| 14 | No existing test, contract, geometry or stops edit | re-pinned hash, widened contract | #7, #8, #10 |
| 15 | No ledger read, clock or fetch in new code | `fetch(`, `Date.now`, `visibleTransactions` | #9, RFU-5 |

## Evidence required
- EVIDENCE.md: T7 baselines with the measured ratio per existing 2-group fixture (ALPHA in particular); EAST's hand-derived groups, inside set and edge list next to the derived ones; measured byte counts (whole section, inset alone, page difference); one line of counts of things: outlines and rings in the inset versus the full outline count.
- GATES.md: "Existing tests that must change" stated as "none", with the #7 output; any rerun of a load-timeout file; cost line.
- `PROBE OK <n> checks` output at both viewports, FE-5 run on HEAD (must fail), and the two PNGs shrunk with `sips -Z 900` before reading.

## Failure modes to test
1. **Threshold misfire:** an existing pinned fixture (ALPHA near 4.0x) firing at the chosen constant and moving a hash; comparing with `>` instead of `>=`; area instead of width; comparing padded and unpadded boxes.
2. **Group split wrong:** a second predicate that disagrees with the dash rule (bookend legs not separators, so an Air item has one group and never focuses); counting distinct points instead of stops; a one-stop group chosen on a tie.
3. **Sign/axes:** the ray direction computed with y up; the return leg's glyph pointing outward; a westward plane upside-down.
4. **Far point replaced by the border:** edge direction taken from the border point instead of the true T (a coast-to-coast line tilted wrong); far point rounded before the ray.
5. **Inside test off-by-one:** inside defined by the viewBox not R, so a dot half-clipped at the edge is drawn; a G stop excluded by an inclusive/exclusive slip.
6. **Renumbering:** dots or the tips renumbered 1..n inside the crop; the Places box affected; `data-stops` on an edge mark missing a revisited point's other number.
7. **Overlapping edge marks:** outbound and return along one chord drawing two planes on each other; or wrongly merging marks from different inside stops.
8. **Label overflow:** label cut off at a corner or the far side; 3-char code fine but a long town name overflowing; halo stroke counter-scaled wrongly after zoom.
9. **Inset on top of content:** inset placed in the zoom-button corner; inset overlapping a dot or mark; the inset nested in the main svg and rescaled by zoom; the inset taking taps so pan stops working; `root.querySelector('svg')` selecting the inset.
10. **Weight:** the whole outline set sent for the inset at fine simplification; the main svg also carrying outlines for F; RSC repeat uncounted.
11. **Rounding:** five-decimal floats from the ray or inset; per-step rounding of B; negative zero.
12. **Unfocused drift:** a new attribute, wrapper, or key on a non-fired render; `flights` key order changed; an empty inset div; `stripRouteZoom` no longer matching.
13. **Zoom state:** edge marks left at 1x size after zoom; reset not restoring the edge marks' transforms; tip left open when the mark counter-scales.
14. **Accessible text:** the aria-label listing only inside stops; edge marks or inset exposed to assistive tech.

## Rollback
`git revert <commit>`. No migration, no data, no contract or route change. The Route map returns to one crop around every stop; the eleven existing test files are untouched and green either way.
