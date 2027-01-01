# TR1as-trip-route-map — Route map on a travel item's page
**Roadmap item:** none in ROADMAP.md §5. `plan/tasks/TR1as-trip-route-map/ITEM.md` (owner 2027-01-01; decisions D1 to D4 frozen, not reopened) stands in for the §5 step. Tier: Light (BUILD.md A8).
**Status:** FROZEN (G0 ✅ 2027-01-01)
**Author:** spec-writer (persisted verbatim by the orchestrator)

**How figures are handled (AGENTS.md public-repo rule).** This task touches no money and no ledger data. Fixtures are fabricated: items and places named `ZQRM …`, coordinates picked for the fixture, dates far from today. No dollar figure is written into any tracked file.

## Goal
`/travel/[id]` gains a "Route" section that draws the item's places in visit order on the bundled outline map, cropped to fit them. Stops are numbered dots joined in order by curved arcs with a direction mark. An ordered legend under the map names each stop (number, flag or tree icon, name, visit date when set) and is the accessible text. The section is drawn only when the item has two or more stops; otherwise nothing is drawn, not even a heading. It sits after the item header (which holds the Places box) and before the fare watch and Expenses blocks. It follows inline edits through the existing `router.refresh()`. Geometry stays server-only. No contract, route, migration or schema change.

## The rules (decided here; ITEM.md D1 to D4 are the owner's and are not reopened)

### Stops (pure, unit-tested; owner decisions D1, D2)
**S1 Candidates.** A candidate is (a) a catalog place in `trip.places` with NO `name` key whose `(kind, code)` is in the catalog (its point is the catalog entry's `lat`/`lon` from `placeLookup`), or (b) a city in `trip.cities` that is RESOLVED: its point is present with both `lat` and `lon` finite numbers, `|lat| ≤ 90`, `|lon| ≤ 180`. A candidate whose point is unknown or invalid is skipped silently (never drawn at 0,0, never NaN). `0` is a valid coordinate: a city at latitude 0 or longitude 0 IS a stop (null is not 0).
**S2 Typed places are never stops.** A `places` entry with a `name` (PL2a typed place) is not a candidate, does not suppress its parent, gives no date and makes no stop at its parent. If the parent is also on the item as a catalog place, that parent is one stop as usual (never two).
**S3 Most specific (D2).** A country, territory or US state candidate is removed when at least one RESOLVED city of the item lies inside it. "Inside" means: a city with `parentKind` country or territory lies inside the place of that same kind and `code`; a city with `parentKind` `state` lies inside that state AND inside the country `US`. An unresolved city suppresses nothing (its parent stays a stop). A state place is never suppressed by a park, and the country `US` is not suppressed by a state place or a park (literal D2: only cities suppress). Every national park and every resolved city is always a stop. A city hidden from the /travel list (`onList` false) is still a stop (the flag is list-only, TR1am D2).
**S4 Order (D1).** The stops are the candidates that survived S3, in exactly the order of `itemPlaceLines(trip)` (`apps/web/lib/travel/travelPage.ts`) restricted to those candidates: dated ones first ascending by their OWN `visitedOn` text, ties keep the list order, then the undated in list order (catalog places by `compareTripItemPlaces` before cities by `compareTripCities`). A city with no date of its own gets NO date from its parent. No stored order, no reordering.
**S5 Collapse.** After S4, two ADJACENT stops at the same point (same `lat` and same `lon` compared after rounding each to 4 decimals) collapse into one: the first stop's label, flag and date are kept. Numbers are then assigned 1..n in order. A NON-adjacent return to an earlier point is not collapsed (S8).
**S6 Shown.** The section exists only when n ≥ 2 after S5. With 0 or 1 stops, or 2 stops that collapsed to 1, the page contains no `data-trip-route` element and no text "Route" from this section.
**S7 Legend text.** Catalog country or territory: its catalog name, with `placeFlag`. US state: its catalog name, no icon (an empty icon slot). National park: `<catalog name> NP` with the fir tree drawn from `PIN_TREE_PATH` (`apps/web/lib/places/pinGlyph.ts`, not a copy). City: `shortTownLabel(city)` ("Atlanta, GA" for a US-state parent, the country name after the town otherwise) with `cityFlag(city)`. Date: `tripPlaceDateLabel(visitedOn)` ("14 Mar 2026") only when the stop has its own date, else no date text.

### Where coordinates come from
**C1.** `TripDetail` carries no city coordinates and must not gain any (`TripCitySchema` is strict; widening it is a contract change, which is out of scope). The page therefore obtains the points of THIS item's resolved cities through one NEW read-only store function over `trip_places` only (rows of this trip id, `place_kind = 'city'`, both coordinates not null), keyed by `cityIdentity`. It reads no ledger table, so no gift masking applies. `tripDetail`, `tripRows`, `itemCitiesOf`, `itemMapCitiesOf`, any route and any contract file are not edited (acceptance #9 checks that no existing line of the three store files is removed or changed). This is a deliberate deviation from ITEM.md #6's "no new query": that sentence assumed coordinates were already in the detail.
**C2.** If that read throws, the page logs ONE fixed line through the page's own `logFailure` (`travel route load failed`; error class and Postgres code only) and draws no Route section; the rest of the page renders. An unknown point set is never read as "no cities".

### Frame and crop (decided here)
**F1 Frame.** The US frame (`mapUs`, 960 × 582) is used only when EVERY stop is US-kind (a US state, a national park, a city whose `parentKind` is `state`, or the country `US`) AND `projectUs` returns non-null for every stop point. Anything else (one Canadian city, a territory, a park in American Samoa or the Virgin Islands whose point is off the Albers USA map, any non-US country) uses the World frame (`mapWorld`, 960 × 499). Projection uses `projectUs` / `projectWorld` from `apps/web/lib/places/projection.ts` with the geometry module's own `projection` params, latitude first, never rounded before the final emission.
**F2 Crop box.** In map units: take the bounding box of the projected stop points (width `w`, height `h`). Padded size: `Wb = max(1.3 × w, 0.12 × 960)` and `Hb = max(1.3 × h, 0.12 × 960)` (15 % of the stop span on each side, and a minimum span of 115.2 units per side, so two nearby towns never fill the frame at street scale). Then clamp the aspect: if `Wb < Hb` set `Wb = Hb`; if `Wb > 2 × Hb` set `Hb = Wb / 2`. So the box is always between 1:1 and 2:1 (width : height). The box is centred on the centre of the stop bounding box. It is NOT shifted or clamped into the frame (beyond the frame edge is blank page background).
**F3 Whole frame.** If the box width ≥ 960 or its height ≥ the frame's height, the viewBox is the whole frame grown by a 3 % margin (28.8 units) on every side: `-28.8 -28.8 1017.6 <H + 57.6>`. The frame's own `viewBox` attribute is never reused as is.
**F4 Outlines sent.** Only rings whose bounding box intersects the viewBox rectangle (touching counts) are sent. The generators write only `M` (absolute), `l` (relative) and `z`, as `apps/web/lib/places/stateShape.ts` documents; a ring's bounding box is computed from the path text on the server and memoised (the geometry files carry no bounding boxes). A keyed outline with no intersecting ring is omitted entirely. World `otherLand` is filtered the same way. `mapWorld.ts`, `mapUs.ts`, `mapWorldCities.ts`, `mapUsCities.ts` and `scripts/buildPlacesMap.mjs` are NOT edited (their hash-pinned tests stay untouched). No city labels are drawn on this map. The land is one neutral fill (`PLACE_MAP_LAND_FILL`), no member colours, no visited shading.
**F5 Byte budget.** For the fabricated Western Europe fixture (three stops at Paris 48.86/2.35, Lyon 45.76/4.84, Rome 41.90/12.50) and for the fabricated US fixture (Chicago 41.88/-87.63, Denver 39.74/-104.99, Austin 30.27/-97.74): the section's static HTML is at most 60,000 bytes each. For a stop set spanning the whole world the section is at most the summed length of all `mapWorld` outline strings plus `otherLand` plus 4,000 bytes (it never sends more than everything once). On the full item page the probe measures raw HTML with the route vs the same item after the route is gone: the difference is at most 140,000 bytes (server components repeat their markup once in the RSC payload, PL3). If the 60,000 figure proves infeasible, the implementer stops at G2 and reports the measured size; the number is not raised silently.

### Drawing (decided here; "u" = viewBox width / 480, so a mark reads the same size at any crop)
**D1 Dots.** One dot per distinct point: a circle radius 12u, neutral slate `#334155`, white number text 14u, drawn in stop order so a later number sits on top. A point visited twice non-adjacently (S5) is ONE dot whose text is its numbers joined by `,` (for example `1,3`) at 10u, and it carries `data-stops="1,3"`. Never two overlapping dots for the same point. Dots of DIFFERENT points closer than a dot width may touch; no collision avoidance (non-goal).
**D2 Arcs.** One arc per consecutive pair of stops (n − 1 arcs), each a quadratic curve from the first dot's centre to the second's whose control point is the chord midpoint moved 0.2 × chord length perpendicular to the chord, to the LEFT of the travel direction as seen on screen (SVG y points down: for direction `(dx, dy)` the offset is `(dy, −dx) / |chord| × 0.2 × |chord|`, so going east it bows up). Going back along the same chord therefore bows to the opposite side (A→B and B→A never coincide). Stroke 2u, same slate at 0.8 opacity, no fill.
**D3 Direction mark.** A chevron (two strokes of 6u arm length, 2u wide) at the curve's midpoint (`t = 0.5`, i.e. `0.25·P0 + 0.5·C + 0.25·P1`) pointing along the curve's direction there (the chord direction from first to second stop). Every arc has exactly one.
**D4 Rounding.** Projection, crop arithmetic and arc geometry run on unrounded numbers; every number is rounded ONCE, to 2 decimals, when written to an attribute. No emitted coordinate has more than 2 decimals.
**D5 Section markup.** `<section data-trip-route="" data-route-frame="world|us">` with a visible heading whose text is exactly `Route`; an `<svg role="img" aria-label="Route: 1 <name>, 2 <name>, …">` (names as in the legend, no flags or dates) with `viewBox` set to the computed box and no fixed width attribute; `w-full max-w-[480px]` and `h-auto`; dots carry `data-route-dot`, arcs `data-route-arc`, chevrons `data-route-dir`. Below it `<ol data-route-legend="">`, one `<li data-route-stop="<n>">` per stop in number order: the number, a fixed-width icon slot, the name (`min-w-0 break-words`), the date when set. The component is a server component (no `'use client'`, no hook, no `fetch`, no clock). The dot and the numbers are `aria-hidden`; the legend is the accessible text.
**D6 Phone.** At 390 px the page never scrolls sideways; the rendered dot diameter at both 390 px and 1440 px is between 16 and 26 CSS px.

### Editing and visibility
**E1.** After an inline save of places, cities or dates (TR1w) the header's existing `router.refresh()` re-renders the server page and the Route follows with no reload. No new route, loader or client fetch. Removing places until fewer than two stops remain removes the whole section.
**E2.** Member visibility, gift masking and date handling are exactly what `tripDetail(viewer, id)` already returns; this section reads no transaction and touches no gift surface. `app/travel/[id]/page.tsx` stays registered as `text-bearing` in `scripts/gifts-surface-check.mjs`; no registry edit.

## Non-goals
The reviewer enforces each as a defect if present.
- **No contract, schema, route, migration or type change.** Nothing under `packages/contracts/`, `migrations/`, `db/schema.sql`, `apps/web/app/api/**` except the one new integration TEST file named below. `TripDetail`, `TripCity` and every response schema are not widened (C1). No existing line of `lib/tripsStore.ts`, `lib/travelStore.ts` or `lib/domain/travelItems.ts` is changed or removed (additions only, or a new file).
- **No edit to the map geometry** or its generator (`mapWorld.ts`, `mapUs.ts`, `mapWorldCities.ts`, `mapUsCities.ts`, `scripts/buildPlacesMap.mjs`), no new bundled data, no tile or network map, no d3-geo at runtime (PL1 D2).
- **No manual reordering, no drag, no stored order, no "Route" setting or toggle** (owner D1, D4).
- **No real travel paths** (roads, flights, great circles), no distance or duration figures.
- **No zoom, pan, hover tooltip or click action** on this map; no links from dots; no city-name labels on the map. No map on /travel list rows.
- **No member colours, no visited or planned shading,** no pins for members. The route is one neutral colour.
- **No dot collision avoidance or label layout** between different points.
- **No date inheritance** from a parent place to a city, and no reading of a typed place (PL2a) as a stop.
- **No change to the Places box, `TripItemHeader`, `TripPlacesEdit`, `TripPlaceAdder`, the Add form, `itemPlaceLines`, or any hash-pinned markup** (`tripItemFormMarkup.test.ts` and the places/territory map hash tests stay unedited and green).
- **No new page, no new registry row, no sidebar change.**
- **No edit to any test other than** the two geometry-importer assertions PL1-UI7 (`apps/web/lib/placesUi.test.ts`) and PL2-UI7 (`apps/web/lib/placePlansUi.test.ts`), each of which may only gain `lib/places/routeMap.ts` in its expected importer list. Nothing else may import `mapWorld`/`mapUs`; in particular not the component.
- **No `.reduce(`, `dangerouslySetInnerHTML`, `confirm(`, `fetch(`, clock read or `'use client'`** in the new stop, geometry and component files.

## Contracts touched
None. No `packages/contracts/**`, no `db/schema.sql`, no migration. Expected class: none. (The coordinate read of C1 is a server-only store function, not a contract.)

## Conventions this task must honor
- **Sign:** not applicable. No amount is read, shown or written.
- **Rounding:** see D4 — once, at emission, 2 decimals; never per step. Stop-identity comparison (S5) rounds a copy to 4 decimals and changes no drawn position.
- **Landscape + exclusions:** not applicable (no ledger data; `hidden` / `exclude_from_budget` do not apply). Nothing in this task reads transactions, `visibleTransactions` or `eligibleCharges`.
- **Null semantics:** an unknown point makes a place not-a-stop; it is never drawn at (0,0) and never counted as "no coordinates = 0". `0` latitude or longitude is a real coordinate. Fewer than two stops means nothing is drawn, not an empty box and not a "no route" sentence. A failed coordinate read means no section and one log line, never a route drawn from partial data.
- **Fields:** no new input or select. Any text is `min-w-0 break-words`.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Node + repo deps; `npx tsc`, `npx eslint`, `npx vitest` from the repo root | **yes** | n/a | `npx tsc --version && npx eslint --version && npx vitest --version` | |
| T2 | No iCloud-evicted (dataless) files under the touched trees | **yes** | `brctl download` | `find apps/web/lib/places apps/web/lib/travel apps/web/components apps/web/app/travel packages/contracts -flags +dataless \| head -1` prints nothing | |
| T3 | No stale `* 2.ts(x)` iCloud copies | **yes** | move to scratchpad | `find apps/web packages/contracts -name '* 2.*' -not -path '*/node_modules/*' -not -path '*/.next/*' \| head -1` prints nothing | |
| T4 | Local Postgres with `createdb`/`dropdb`/`psql`, Chrome at `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`, ports 3199 and 9339 free | **yes** (#7, #14) | n/a | `command -v psql createdb dropdb && test -x "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" && ! lsof -i :3199 -i :9339` | |
| T5 | Integration config accepts any DB name but the real one | **yes** (#7) | existing | `grep -c "app/api/v1/\*\*/\*.test.ts" apps/web/vitest.integration.config.mts` prints `1` | |
| T6 | `apps/web/.next/dev` removed before the probe or `next build` | **yes** | `rm -rf apps/web/.next/dev` | `test ! -e apps/web/.next/dev` | |
| T7 | Baselines recorded in GATES.md before any edit: full unit suite result, and the integration result of `app/api/v1/travel` + `app/api/v1/trips` (known HEAD holds: H-TR1ae-a 54 integration failures from `cookies()` outside a request scope; H-TR1u-a; H-PL4-a; `yearEndMoves.test.ts` on the 1st of a month; H-TR1w-a gift check H27) | **yes** | run on HEAD | `npm run test -w @b8/web` and the #8 command on an unedited tree | |
| T8 | A live Plaid call, the prod database, a real geocoder or network map call | **NO** | not needed | n/a | n/a |

### Prerequisites the implementer must create first (each is a deliverable)
- **P1 (before any edit):** record the T7 baselines and the three fabricated fixtures' expected stop lists (from the rules above, by hand) in EVIDENCE.md.
- **P2 (files and names are fixed so the commands run; internals are the implementer's):**
  - `apps/web/lib/travel/routeStops.ts` + `apps/web/lib/travel/routeStops.test.ts` — stop derivation (S1 to S7), pure, no geometry import, no React.
  - `apps/web/lib/places/routeMap.ts` + `apps/web/lib/places/routeMap.test.ts` — frame, crop, ring filtering, arcs, dots (F1 to F5, D1 to D4); the ONLY new importer of `mapWorld`/`mapUs`; server-only.
  - `apps/web/components/TripRouteMap.tsx` + `apps/web/lib/travel/routeMapUi.test.ts` — section markup (D5) and source rules; receives a prepared model, imports no geometry.
  - The C1 store function, in a NEW file or as additions to `tripsStore.ts`, and the integration test `apps/web/app/api/v1/travel/travelRoute.test.ts`.
  - `plan/tasks/TR1as-trip-route-map/probe.mjs`, adapted from `plan/tasks/TR1ae-new-place-detection/probe.mjs`: throwaway DB `b8_tr1as_screens` created and dropped by name, demo seed, minted session, headless Chrome over CDP, web port 3199, CDP 9339, fabricated `ZQRM` rows, PNGs to a temp dir never the repo; exits 0 and prints `PROBE OK <n> checks` only after every check passed at both 1440 px and 390 px (touch, installed-app display mode on the 390 run).

## Existing tests that must change, and why (each named in GATES.md)
| File | What changes | Why |
|---|---|---|
| `apps/web/lib/placesUi.test.ts` (PL1-UI7) | expected importer list becomes `['components/PlacesMap.tsx', 'lib/places/routeMap.ts', 'lib/places/stateShape.ts']` | the route map reads both outline sets on the server, as `stateShape.ts` does (TR1al precedent) |
| `apps/web/lib/placePlansUi.test.ts` (PL2-UI7) | the same list change | same |
| everything else | NO change; every other existing test passes unedited | hash-pinned map, form and list markup must stay byte-identical |

## Acceptance commands
All run from the repo root. Vitest paths are relative to `apps/web` (workspace cwd).

| # | Command | Expected |
|---|---|---|
| 1 | `npx tsc --noEmit --incremental false -p apps/web/tsconfig.json; echo "exit=$?"` | `exit=0`, no other output |
| 2 | `npx eslint apps/web/lib/travel/routeStops.ts apps/web/lib/travel/routeStops.test.ts apps/web/lib/places/routeMap.ts apps/web/lib/places/routeMap.test.ts apps/web/components/TripRouteMap.tsx apps/web/lib/travel/routeMapUi.test.ts "apps/web/app/travel/[id]/page.tsx" apps/web/lib/placesUi.test.ts apps/web/lib/placePlansUi.test.ts; echo "exit=$?"` | `exit=0`, 0 problems (slow; run in the background) |
| 3 | `npm run test -w @b8/web -- lib/travel/routeStops.test.ts lib/places/routeMap.test.ts lib/travel/routeMapUi.test.ts; echo "exit=$?"` | `exit=0`, all three files pass, 0 failed, 0 skipped; titles contain `RS-1` to `RS-16`, `RM-1` to `RM-16`, `RU-1` to `RU-6`; at least 16 + 16 + 6 tests |
| 4 | `npm run test -w @b8/web -- lib/placesUi.test.ts lib/placePlansUi.test.ts lib/places lib/travel; echo "exit=$?"` | `exit=0`; every pre-existing file passes (hash pins of the maps, `tripItemFormMarkup.test.ts`, `placeDateUi.test.ts`, `travelPageUi.test.ts` unedited) apart from the named T7 holds, each named and shown to fail identically on an unedited tree |
| 5 | `npm run test -w @b8/web; echo "exit=$?"` | `exit=0` except the T7 known flakes; a source-scan file that times out at 5 s under load is rerun alone and both runs are recorded |
| 6 | `git diff --name-only HEAD -- apps/web/lib/places/mapWorld.ts apps/web/lib/places/mapUs.ts apps/web/lib/places/mapWorldCities.ts apps/web/lib/places/mapUsCities.ts apps/web/scripts/buildPlacesMap.mjs \| wc -l` | `0` (geometry and generator untouched) |
| 7 | `dropdb --if-exists b8_tr1as_throwaway; createdb b8_tr1as_throwaway && U=postgresql://localhost/b8_tr1as_throwaway && (cd apps/web && DATABASE_URL=$U npx node-pg-migrate up -m ../../migrations) && (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/travel/travelRoute.test.ts; echo "exit=$?")` | `exit=0`; at least 6 tests pass; titles contain `TRI-1` to `TRI-6` |
| 8 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/travel app/api/v1/trips; echo "exit=$?")` | failing test names are exactly the T7 baseline set (or empty); no new failure, no file fails to load |
| 9 | `git diff --name-only HEAD -- packages/contracts migrations db apps/web/app/api \| grep -v '\.test\.ts$' \| wc -l` and `git diff -U0 HEAD -- apps/web/lib/tripsStore.ts apps/web/lib/travelStore.ts apps/web/lib/domain/travelItems.ts \| grep -cE '^-[^-]'` | both print `0` (no contract, migration, schema or route file; no existing line of the three store files removed or changed) |
| 10 | `grep -rlE "from '[^']*/map(World\|Us)(Cities)?'" apps/web/app apps/web/components apps/web/lib --include='*.ts' --include='*.tsx' \| grep -v '\.test\.ts$' \| sort` | exactly three lines: `apps/web/components/PlacesMap.tsx`, `apps/web/lib/places/routeMap.ts`, `apps/web/lib/places/stateShape.ts` |
| 11 | `! grep -nE "\.reduce\(\|dangerouslySetInnerHTML\|\bconfirm\(\|\bfetch\(\|Date\.now\|new Date\(\|'use client'\|visibleTransactions\|eligibleCharges\|giftViewer" apps/web/lib/travel/routeStops.ts apps/web/lib/places/routeMap.ts apps/web/components/TripRouteMap.tsx` | exit 0 (comments count: none may name these) |
| 12 | `! git diff -U0 HEAD -- apps/web packages/contracts \| grep -E "^\+.*\b(it\|describe\|test)\.(skip\|todo\|only)\b"` | exit 0 |
| 13 | `rm -rf apps/web/.next/dev && npm run build -w @b8/web; echo "exit=$?"` | `exit=0`, `/travel/[id]` in the route list |
| 14 | `rm -rf apps/web/.next/dev && node plan/tasks/TR1as-trip-route-map/probe.mjs; echo "exit=$?"` | `exit=0`, last line `PROBE OK <n> checks`, n at least 40, covering PR-1 to PR-12 at BOTH 1440 px and 390 px |

Non-vacuity: #3 fails a stub because the cases assert exact stop lists, numbers, viewBox values, ring counts, arc strings and byte counts on fabricated inputs; #6 and #9 fail if the task drifted into the geometry, a contract or an existing store line; #10 fails if the component or any other file imports the outlines; #11 fails on a clock, a fetch or a ledger read; #14 fails on a missing section, a wrong number, a sideways scroll, an oversized dot or a page over the byte budget.

## Named test cases
Stop derivation (`routeStops.test.ts`, node, no DOM; fixtures fabricated):
- **RS-1** order equals `itemPlaceLines(trip)` restricted to the surviving candidates: dated ascending by own date, then undated in list order (places before cities). Asserted by computing both and comparing.
- **RS-2** two stops with the same date keep list order (a catalog place before a city); two undated keep list order.
- **RS-3** D2: `FR` + resolved cities Paris and Lyon gives exactly [Paris, Lyon] and NO `FR` stop; `FR` alone gives [FR]. Negative control: `FR` is absent from the first result.
- **RS-4** an unresolved city (null point) is not a stop and does NOT suppress its parent: `DE` + unresolved city in `DE` + a second stop gives a list containing `DE` once.
- **RS-5** US: state `IL` + resolved city in `IL` gives no `IL` stop; country `US` + resolved city with `parentKind` state gives no `US` stop; state `CO` + city in `IL` keeps `CO`; country `US` + only a park keeps BOTH (`US`, park) — literal D2.
- **RS-6** a resolved city with `parentKind` territory `PF` suppresses territory `PF` but not the sovereign `FR` place.
- **RS-7** typed place (`name` present, parent `FR`) is never a stop, suppresses nothing and gives no date; with catalog `FR` also present, `FR` is one stop; with only the typed place, no stop.
- **RS-8** a place whose code is not in the catalog, and a city with `lat` NaN, `lat` 91 or `lon` −181, are skipped without error.
- **RS-9** adjacent same-point stops (same lat and lon to 4 decimals) collapse to the FIRST stop's label and date; numbering is 1..n afterwards; n of 2 collapsing to 1 means no section (S6).
- **RS-10** a non-adjacent return (A, B, A′ at A's point) is NOT collapsed: 3 stops, 2 distinct points; the dot model gives point A numbers `[1, 3]`.
- **RS-11** 0 stops and 1 stop are "not shown".
- **RS-12** a city with `onList` false is still a stop.
- **RS-13** a city dated while its parent place is undated, and the reverse, each keep their own date and position (no inheritance): `France` dated 2087-06-01 and an undated `Paris` gives Paris after every dated stop.
- **RS-14** labels: park reads `<name> NP` with the tree; a city in a US state reads `Name, ST`; a state has no icon; a country has its flag; date text is `14 Mar 2087`-style only for an own date.
- **RS-15** same input twice gives equal output and the input is not mutated.
- **RS-16** a city at latitude 0 and longitude 0 is a stop (null is not 0).

Geometry (`routeMap.test.ts`):
- **RM-1** frame: Chicago + Denver + a park in the lower 48 → `us`; add one Canadian city → `world`; a park in American Samoa → `world`; a Hawaii city + Chicago → `us` (Hawaii projects on the inset); a territory stop → `world`.
- **RM-2** Western Europe fixture: viewBox width equals `max(1.3 × w, 115.2)` within 0.01, centred on the stop box, aspect within [1, 2], and every stop at least 14u from every edge (u = width / 480).
- **RM-3** min span: two stops 0.5° apart give a 115.2 × 115.2 viewBox exactly (square), not smaller.
- **RM-4** whole-frame fallback: stops at the far west and far east (for example Lisbon and Fiji) give `-28.8 -28.8 1017.6 556.6` for the world frame and `-28.8 -28.8 1017.6 639.6` for the US frame (use a Hawaii + Maine pair there).
- **RM-5** aspect clamp: a tall north-south fixture is widened to 1:1; a flat east-west one is heightened to 2:1.
- **RM-6** outlines: the Europe fixture emits `FR` and `IT` rings that intersect the box and none of the text of `mapWorld.outlines.BR`, `.AU`, `.CN`, `.US` (absence asserted by substring), and no French Guiana ring; the US fixture emits no `HI` or `AK`; every emitted ring's bounding box, recomputed in the test from the emitted text, intersects the viewBox.
- **RM-7** ring filter on synthetic path text (`M…l…z` rings, one inside the box, one outside, and one that STARTS outside but whose relative `l` steps move into the box): only inside rings are emitted, relative offsets accumulate correctly, an empty result omits the key.
- **RM-8** arcs: for stops A and B the control point is the chord midpoint + 0.2 × chord perpendicular to the left on screen (east-going bows up); B→A control point is the mirror image, so the two arcs are different strings; arc count equals n − 1.
- **RM-9** direction mark sits at `0.25·P0 + 0.5·C + 0.25·P1` and is oriented along the chord direction; one per arc.
- **RM-10** dots: one per distinct point; a revisited point is one dot with `data-stops="1,3"` and 10u text; text of a single-visit dot is its number.
- **RM-11** every emitted coordinate has at most 2 decimals; computing with the unrounded values (a fixture whose rounded-per-step result differs from the once-at-the-end result) gives the once-at-the-end value.
- **RM-12** determinism: two renders of the same input are byte-identical.
- **RM-13** byte budgets: Europe fixture section HTML ≤ 60,000 bytes; US fixture ≤ 60,000; a world-spanning fixture ≤ (sum of all `mapWorld` outline lengths + `otherLand` length + 4,000).
- **RM-14** a fixture with exactly one point repeated many times (n ≥ 2, distinct points 1) cannot occur: assert the component is not shown for a single distinct point.
- **RM-15** a coordinate of 0 latitude and 0 longitude projects and is drawn (not dropped).
- **RM-16** the module imports `mapWorld` and `mapUs` only, never `mapWorldCities`/`mapUsCities`; the emitted SVG contains no `<text>` other than dot numbers.

Markup and page (`routeMapUi.test.ts`, `renderToStaticMarkup`):
- **RU-1** with ≥ 2 stops: one `data-trip-route=""` with `data-route-frame`, the heading text `Route`, one `svg` with `role="img"` and `aria-label` `Route: 1 <name>, 2 <name>, …`, one legend `li` per stop in number order with `data-route-stop`, park row contains `PIN_TREE_PATH`, the date only where an own date exists.
- **RU-2** with 0, 1, or collapsed-to-1 stops: the rendered output contains no `data-trip-route` and no text `Route`.
- **RU-3** source rules over the three new files: no `'use client'`, no `.reduce(`, `dangerouslySetInnerHTML`, `confirm(`, `fetch(`, clock; the component imports no `mapWorld`/`mapUs`; no `z-`, `absolute`, `fixed` class on the svg.
- **RU-4** page source: `app/travel/[id]/page.tsx` renders `TripRouteMap` between `<TripItemHeader` and `<FareWatchSummary` (index order asserted) and the coordinate read has a `.catch(` with the fixed log message `travel route load failed` that yields no section and does not throw.
- **RU-5** a non-null-but-empty and a failed coordinate read are distinguishable in the page source (`undefined`/failed → no section, never treated as an empty city list).
- **RU-6** `TripDetail` schemas and `tripDetail` are unchanged (source has no `lat`/`lon` added to the trip contracts; asserted by `git`-independent scan: `packages/contracts/travelCities.ts` `TripCitySchema` still has exactly the keys name, parentKind, code, source, visitedOn, onList).

Integration (`travelRoute.test.ts`, throwaway DB, each case seeds what it asserts):
- **TRI-1** the new read returns, for one trip, its resolved cities' points keyed by city identity as JS numbers.
- **TRI-2** an unresolved city (null lat/lon) is absent (not (0,0)).
- **TRI-3** another trip's resolved city is absent.
- **TRI-4** a city at latitude 0 and longitude 0 IS returned as `0` and `0` (not dropped as falsy).
- **TRI-5** a trip with no cities returns an empty result, not an error; an unknown trip id returns an empty result.
- **TRI-6** the read issues no statement against a ledger table (asserted by capturing the SQL text: only `trip_places`, and the trip id is a bound parameter).

## Probe checks (acceptance #14; at 1440 px and at 390 px, touch, standalone)
Fabricated data only: one member `ZQRM Ann`; items made afresh per viewport (dates are literals, no clock).
- `ZQRM Alpha` (upcoming, day 2087-06-01): cities `Zqlyon` (FR, 45.76/4.84, visited 2087-06-01, on list), `Zqparis` (FR, 48.86/2.35, visited 2087-06-03, **hidden from list**), a country place `FR`, a country place `DE` with an unresolved city `Zqghost` in `DE`, a country place `IT`. Expected route: 1 Zqlyon, 2 Zqparis, 3 Germany, 4 Italy; no France stop.
- `ZQRM Bravo`: one resolved city only.
- `ZQRM Charlie`: cities `Zqchi` (IL, 41.88/−87.63, visited 2087-07-01) and `Zqden` (CO, 39.74/−104.99, visited 2087-07-02): US frame.
- `ZQRM Delta`: cities `Zqlisbon` (PT, 38.72/−9.14) and `Zqtokyo` (JP, 35.68/139.69): world frame.
- **PR-1** Alpha: `[data-trip-route]` exists once, after the Places box and before the fare block, heading `Route`, `data-route-frame="world"`; legend numbers 1 to 4 in the order above with names and dates (`1 Jun 2087`, `3 Jun 2087`), Germany and Italy without dates; no legend row for France.
- **PR-2** svg `aria-label` equals `Route: 1 Zqlyon, 2 Zqparis, 3 Germany, 4 Italy`; 4 `[data-route-dot]`, 3 `[data-route-arc]`, 3 `[data-route-dir]`.
- **PR-3** the viewBox is not the whole frame and its width is at most 960 and its aspect within [1, 2].
- **PR-4** dot diameter (`getBoundingClientRect` of the first dot circle) between 16 and 26 CSS px at both viewports; svg rendered width ≤ 480 and ≤ the viewport width.
- **PR-5** at 390 px `document.documentElement.scrollWidth <= window.innerWidth` with the route shown; legend rows do not widen the page.
- **PR-6** Bravo: no `[data-trip-route]` and the text "Route" absent from the section area.
- **PR-7** Charlie: `data-route-frame="us"`, 2 dots, 1 arc, legend order Zqchi then Zqden.
- **PR-8** Delta: `data-route-frame="world"`, 2 dots, 1 arc.
- **PR-9** page weight (HTML of GET `/travel/<Alpha id>` with cookies): record the byte length with the route, then remove Italy and Germany until only two stops remain, record again; then remove down to one stop and record the third; the route-present vs route-absent difference is ≤ 140,000 bytes; the section HTML alone ≤ 60,000 bytes.
- **PR-10** live edit (inline edit, no reload): on Alpha click the remove control of the Italy line (as the TR1w probe does); after the existing refresh the legend has 3 stops and the PATCH count is one; remove Germany: 2 stops; remove one city: the `[data-trip-route]` element is gone from the DOM.
- **PR-11** no network call to a map or tile host is made (recorded requests are same-origin only) and the raw HTML contains no `mapWorld` text other than the emitted paths.
- **PR-12** one PNG per viewport (Alpha route at 1440 and at 390 px) written to a temp directory, shrunk with `sips -Z 900` before it is read.

## Negative controls
| # | Rule | Input that must be rejected/excluded | Asserted by |
|---|---|---|---|
| 1 | A parent with a resolved city inside is not a stop (D2) | country `FR` with Paris and Lyon on the item | RS-3, PR-1 (no France row) |
| 2 | An unresolved city is not a stop and does not suppress its parent | a city with null lat/lon in `DE` | RS-4, TRI-2, PR-1 (Germany stays, no Zqghost row) |
| 3 | A typed place (PL2a) is never a stop | a `places` entry with a `name` | RS-7 |
| 4 | Fewer than two stops draws nothing | 0, 1, and 2-collapsing-to-1 stops | RS-11, RS-9, RU-2, PR-6, PR-10 |
| 5 | A city hidden from the list is still a stop | `onList` false | RS-12, PR-1 (Zqparis present) |
| 6 | No date inheritance from a parent | dated `France`, undated `Paris` | RS-13 |
| 7 | Only intersecting rings are sent (page weight) | Brazil, Australia, China, US and French Guiana rings in a Europe crop; Hawaii and Alaska in a Chicago–Denver crop | RM-6, RM-7, RM-13, PR-9 |
| 8 | The US frame is used only when every stop is on the Albers USA map and US-kind | a Canadian city; a park in American Samoa; a territory | RM-1 |
| 9 | An unknown point is never (0,0), but a real 0 is kept | a null coordinate vs a city at latitude 0, longitude 0 | RS-1/RS-8, RS-16, TRI-2, TRI-4, RM-15 |
| 10 | No more than 2 decimals, rounded once | a fixture whose per-step rounding differs | RM-11 |
| 11 | A revisit shares one dot | a non-adjacent return to point A | RS-10, RM-10 |
| 12 | Adjacent same-point stops collapse | two adjacent stops at one point | RS-9 |
| 13 | A return arc never coincides with its outbound arc | A→B and B→A | RM-8 |
| 14 | Geometry files and the importer list stay as pinned | an edit to `mapWorld.ts`/`mapUs.ts`, or any other importer of the outlines | acceptance #6, #10, PL1-UI7, PL2-UI7 |
| 15 | No contract, route, migration or existing store line changed | a widened `TripCity`, a changed `tripDetail` | acceptance #9, RU-6 |
| 16 | No ledger read, no clock, no fetch on the new code | `visibleTransactions`, `Date.now`, `fetch(` | acceptance #11, RU-3, TRI-6 |
| 17 | A failed coordinate read never draws a partial route and never breaks the page | the read throws | RU-4, RU-5 |
| 18 | No sideways scroll and a readable dot | 390 px layout; dots under 16 px | PR-4, PR-5 |
| 19 | No skipped test hides a break | `it.skip`, `.todo`, `.only` in the diff | acceptance #12 |

## Evidence required
- EVIDENCE.md: the T7 baselines; for the three fabricated fixtures (Europe, US, world-spanning) the hand-derived stop list from P1 next to the derived one, the viewBox, and the measured section byte count against the budget of F5; the measured HTML byte length of the Alpha item page with and without the route (PR-9).
- The `PROBE OK <n> checks` output at both viewports with the PROBE lines, and the two PNGs shrunk with `sips -Z 900` before they are read.
- GATES.md: the table of "Existing tests that must change" filled with the actual edits, the T7 hold names, any rerun of a load-timeout file, and the cost line.
- One line stating the number of outlines (keys) and rings emitted for the Europe and US fixtures against the full counts (counts of things).

## Failure modes to test
1. **Suppression too wide or too narrow:** the parent dropped when only an unresolved city exists; the parent kept when a resolved city exists; the `US` country dropped because of a state place or a park (literal D2 says it stays). RS-3 to RS-6.
2. **Order not equal to the Places box:** a separate sort that disagrees with `itemPlaceLines` on ties or undated order, or an unstable sort; dated and undated interleaved. RS-1, RS-2.
3. **Null vs zero:** `if (!lat)` dropping a city at latitude 0 or longitude 0; a null coordinate drawn at 0,0 or NaN in the SVG; a store read that coalesces null to 0. RS-8, RS-16, TRI-2, TRI-4, RM-15.
4. **Latitude/longitude swapped:** `projectWorld(lat, lon)` takes latitude first; swapping puts Paris in the ocean. RM-2, RM-6 (the emitted rings must include France and Italy).
5. **US frame misjudged:** a park in American Samoa or the Virgin Islands (null on Albers USA), or a Canadian border town that Albers would project onto the frame, forced onto the US map; a US-only item falling back to the world by mistake. RM-1.
6. **Crop errors:** a padding applied to one axis, a missing minimum span (street-scale zoom for two towns), an aspect outside 1:1 to 2:1, a dot clipped at the box edge, a stop outside the viewBox, the whole-frame case reusing the frame's own viewBox so dots at the edge are clipped. RM-2 to RM-5.
7. **Ring filtering wrong:** relative `l` offsets not accumulated so a ring is judged at its first point only; a ring touching the box edge dropped; an `m` or other command assumed absent; `otherLand` left unfiltered or sent twice. RM-6, RM-7, RM-13.
8. **Page weight:** the whole outline set sent "because it is simpler"; the world `otherLand` or Russia's large ring in a crop that barely touches it (measured, not assumed); the markup repeated in the RSC payload and not counted. RM-13, PR-9.
9. **Rounding:** coordinates rounded before the arc control point is computed so arcs wobble; five-decimal floats in the HTML. RM-11.
10. **Arc geometry:** bowing to the right, or a fixed side irrespective of direction so A→B and B→A overlap; the chevron at a path endpoint instead of the midpoint or rotated 180°; an arc for a collapsed pair. RM-8, RM-9.
11. **Revisit:** two dots for one point (overlapping); a revisit collapsed when it is not adjacent; the dot label overflowing with three numbers. RM-10, RS-10.
12. **Hidden or stale:** a hidden city or a typed place treated as a stop or as a non-stop by confusion with the list; the route not following an inline edit because the data was read client-side or cached. RS-12, RS-7, PR-10.
13. **Failed read:** the coordinate read failing breaks the whole page, or draws a route from the catalog points alone while cities are silently missing. RU-4, RU-5.
14. **Phone layout:** an svg wider than the column; a fixed width attribute; legend names that do not wrap; dot text under 10 px. PR-4, PR-5.
15. **Guard drift:** a component or helper other than `routeMap.ts` importing the outlines (breaks PL1-UI7 and PL2-UI7 in the wrong direction); editing the two guard assertions to anything beyond the one added path; weakening a hash pin. Acceptance #10, #4.
16. **Gift surface:** the new read or component touching a ledger table or a gift-masked source so `/travel/[id]` leaks through a path the H26 scenario does not cover. Acceptance #11, TRI-6.

## Rollback
`git revert <commit>`. No migration, no data change, no contract or route change; the page returns to header → fare block → Expenses, and the two guard assertions return to their previous two-file lists. Nothing to restore from CSV.
