# PL3-places-map-detail — A sharper, easier-to-zoom travel map with cities
**Roadmap item:** outside ROADMAP.md §5 (owner request 2026-12-26; owner chose "better offline SVG")
**Status:** FROZEN (G0 2026-12-26, A0)
**Author:** spec-writer
**Tier:** Light (BUILD.md A8): G0, G2, G4 required, G3 advisory. No contract, schema, migration, money or outbound surface.

## Goal
The map on `/travel` zooms with a plain mouse wheel over the map (no modifier key). It zooms up to 32x. Coasts and borders stay smooth at that zoom, because the world outlines come from Natural Earth 1:50m instead of 1:110m. Paths are emitted at hundredths of a map unit. As the user zooms in, city dots with labels appear in four steps by importance. The World map shows world cities. The US map shows only US cities, in the Albers USA projection with the Alaska and Hawaii insets. A label never covers a pin and never covers another label. Everything else behaves exactly as before: pins, fills, focus view (`who`), tooltips and drill-down, World/US switch, teardrop/dot/fir-tree pin styles. PL1 D2 stands: the browser makes no request to any map, tile or data host, no map library is in any bundle, and neither geometry nor city data is ever in a client bundle. All geometry and city data is generated offline, committed, and rendered into server HTML.

### Decisions made by this spec (ITEM.md left them to the spec)
- **D1 Wheel rule.** Defined by a pure function `wheelDecision` (see "Test files"). `deltaY` is normalised to pixels first: `deltaMode` 1 (lines) is multiplied by 16 and `deltaMode` 2 (pages) by 100. Rules, in order:
  1. `ctrlKey` or `metaKey` (trackpad pinch, browser zoom gesture): always captured. Factor `exp(-dy*0.01)`. This is today's behaviour.
  2. `shiftKey`, or `|deltaX| > |deltaY|`, or `dy == 0`: never captured, factor 1. The page and browser keep horizontal scroll.
  3. Plain vertical wheel, `dy < 0` (wheel up): zooms in about the pointer, factor `exp(-clamp(dy,-100,100)*0.0025)`. A notch of 100 px gives 1.284.
     - At z>1 it is always captured.
     - At z==1 it is captured only if no window scroll event happened in the previous 300 ms (`msSinceWindowScroll >= 300`). This guard stops trackpad scroll momentum from turning into a zoom when the page scrolls under a resting pointer.
  4. Plain vertical wheel, `dy > 0` (wheel down): zooms out with the same factor formula.
     - At z>1 it is captured.
     - At z==1 it is NOT captured, so the page scrolls. The one exception: it is captured and swallowed (factor 1) if the previous captured wheel event was less than 250 ms ago (`msSinceCapture < 250`). That avoids a jerk when a zoom-out gesture reaches 1x.
  5. At z == MAX_ZOOM a captured zoom-in still returns `capture: true`, so the page does not scroll. `apply` clamps the scale.
- **D2 MAX_ZOOM = 32.** It is exported from the pure rules module and imported by `PlacesMapZoom.tsx`. `BUTTON_STEP` stays 2, so `+` reaches 32x in five clicks. Double-click stays x2. Touch pinch and drag-pan are unchanged. At 1x on a phone `touch-action: pan-y` still lets a vertical swipe scroll the page.
- **D3 World source = Natural Earth 1:50m** (`world-atlas` 2.0.2, `countries-50m.json`, already an installed devDependency). It is the only world outline source. 1:110m is no longer used for outlines. 1:10m is used only by `--verify`, as today. The `FIFTY_M_INSTEAD` special case and the "29 small countries" branch become redundant; the implementer removes them if nothing needs them. Antarctica stays excluded. The `otherLand` path also comes from 1:50m. The US stays on `us-atlas` `states-10m` (1:10m). It needs no new source, only the new precision and point density.
- **D4 Path precision = hundredths of a map unit** (viewBox 960 wide), rounded ONCE.
  - Each vertex's absolute position is rounded to hundredths first. The emitted step is the difference of two rounded positions, so error never accumulates. This is today's technique with tenths replaced by hundredths.
  - At 32x one unit is about 32 px of the layout width, so worst-case error is 0.0071 units, about 0.2 px at 32x.
  - Vertex-drop thresholds `MIN_STEP` are lowered so detail survives 32x: world at most 0.3 unit, US at most 0.4 unit. The exact values are the implementer's, bounded by the point-count floors (D1 test) and the weight budgets (D3 test).
  - One resolution only. No second, coarser path set for low zoom.
- **D5 Weight budgets** (measured by a test, see PL3-D3). All sizes are bytes of UTF-8 text.
  - `mapWorld.ts` at most 480000.
  - `mapUs.ts` at most 300000.
  - Each of `mapWorldCities.ts` and `mapUsCities.ts` at most 220000.
  - `renderToStaticMarkup(<PlacesMap view="world" members=[] visits=[] />)`: at most 600000 raw and at most 200000 after `gzipSync` level 9.
  - Same render for `view="us"`: at most 400000 raw and at most 130000 gzipped.
  - These budgets include the city layer. They are estimates (open question 1); the implementer may not loosen them without an orchestrator amendment.
  - Detail floors, so the budget cannot be met by gutting the data: total emitted path vertices in `mapWorld.ts` (all `outlines` plus `otherLand`) at least 3x the HEAD count. The US count must be at least 2x the HEAD count. HEAD counts are measured by P1 and pinned as constants in the test.
- **D6 City source and vendoring.**
  - Source: Natural Earth `ne_10m_populated_places_simple.geojson` (public domain), from the `nvkelso/natural-earth-vector` repository `geojson/` directory. The file is the same one `SOURCES.md` already cites for the country points.
  - Prefer the tag `v5.1.2`. If that URL 404s, use `master` and record the exact commit SHA (`git ls-remote https://github.com/nvkelso/natural-earth-vector master`).
  - The raw file (several MB) is NOT committed.
  - A reduced **extract** is committed at `apps/web/scripts/data/naturalEarthCities.json`. It keeps a feature when `pop_max >= 100000` or `adm0cap == 1`.
  - Fields per kept record: `name` (the file's UTF-8 `name`), `iso` (`iso_a2`), `lon`, `lat` (rounded to 4 decimals), `pop` (`pop_max`), `cap` (1 if `adm0cap == 1`, else 0).
  - Records are sorted by `iso`, `name`, `lon`. The file is written with `JSON.stringify` and a trailing newline.
  - The implementer first checks that these column names exist in the downloaded file and reports any difference.
  - The generator gets a mode `--extract-cities <raw-geojson-path>` that rewrites the extract deterministically. `--check` and the normal run read only the committed extract, never the network.
  - `SOURCES.md` gains a section recording: URL, tag or commit SHA, retrieval date, the sha256 of the raw file (`raw file sha256: <64 hex>`), the sha256 of the extract, the keep rule, the field list, and the exact `--extract-cities` command.
- **D7 City importance and levels.**
  - `importance = pop`, except a national capital (`cap == 1`) counts as `max(pop, 2000000)`.
  - Minimum level by importance: at least 5000000 means level 1; at least 1500000 means level 2; at least 400000 means level 3; anything lower means level 4.
  - Ties are broken by `name` ascending, then `lon`.
  - Cities are processed in descending importance. Each is assigned the earliest level that is at least its minimum level and at which it does not overlap any already-assigned city (D9). If no level fits, the city is dropped.
  - Dropped cities are not an error.
- **D8 Zoom thresholds** (`cityLevel(z)`, pure, exported from the rules module):

  | z | level |
  |---|---|
  | below 3 | 0 (no city drawn) |
  | at least 3 and below 6 | 1 |
  | at least 6 and below 12 | 2 |
  | at least 12 and below 24 | 3 |
  | at least 24 | 4 |

  `NaN`, 0 and negatives give 0. The + button reaches z = 2, 4, 8, 16, 32, which is levels 0, 1, 2, 3, 4 (z=2 shows none, z=4 level 1, and so on).

  Cumulative counts as generated (a city of level n is shown at every level >= n):

  | Level | World | US |
  |---|---|---|
  | 1 | 40 to 150 | 10 to 60 |
  | 2 | 150 to 450 | 40 to 150 |
  | 3 | 400 to 1200 | 100 to 300 |
  | 4 | 800 to 2500 | 150 to 400 |

  Both views must be strictly increasing from level 1 to 4. The numbers are estimates (open question 5). If the real extract falls outside a range for a reason the implementer can explain, that is an amendment, not a silent edit.
- **D9 Label model and collision rule.**
  - A city is a 4 px dot with a label to its right in 11 px text. Dot and label are a fixed screen size at every zoom (counter-scaled with `--map-z`).
  - Collision geometry (used by the generator and the tests): screen px per map unit is `0.36 * z`. That is the phone map at about 345 px wide, the worst case. Label box: width `8 + 6*name.length` px, height 14 px, left edge 4 px left of the dot centre, vertically centred on the dot. Each box is padded by 3 px on every side.
  - For every level u in 1..4, take all cities with level <= u. At z_u (the threshold from D8) no two padded boxes intersect. Distances in px grow with z while boxes stay fixed, so non-overlap at z_u holds at every larger zoom. Only the four threshold checks are needed.
  - Labels may be clipped by the map box edge near its border. No edge-flip logic (non-goal).
- **D10 Pins vs labels** (render-time, on the server).
  - A drawn pin row has a padded footprint in screen px: x from `anchor - half - 3` to `anchor + half + 3`, where `half = ((n-1)*22 + 16)/2` and n is the number of pins in the row. y from `anchor - 26` to `anchor + 4`. The footprint ignores the row's edge clamping on purpose (conservative).
  - Rows are the rows PlacesMap actually draws. In focus view (`who` set) a country or state pin is not drawn, so it does not suppress a city. Hollow (planned) pins and fir-tree park pins count like any other pin row.
  - A city whose padded label box (plus dot) intersects any row footprint at its own level's threshold z is moved to the next later level where it does not intersect. If none fits, the city is omitted from that render. Because pin footprints stay fixed while distances grow, once a city clears a pin it clears it at every higher z.
  - Example: with a pin on France, Paris (the catalog point is the Natural Earth capital) is omitted. Without that pin, Paris is drawn.
  - A city that was suppressed never appears in tooltips. City labels are decoration only.
- **D11 Visibility by zoom without client data.**
  - The server renders all level-tagged cities of the view in one layer.
  - The client wrapper only sets a small level number on `[data-zoom-layer]` from `cityLevel(z)`.
  - Before any script runs (server HTML as delivered) no city is visible.
  - The mechanism (attribute plus CSS in `globals.css` or classes inside the city layer) is the implementer's choice, with one constraint: markup outside the city layer and outside the outline `d` attributes stays byte-identical to HEAD (PL3-W1).
  - `PlacesMapZoom.tsx` imports only the pure rules module for this, never any geometry or city module.
- **D12 No dark theme exists in the app** (`globals.css` has only `@custom-variant standalone`). So "legible in light and dark" is made structural: label text is dark with a white halo (`paint-order: stroke`), the dot is dark with a white ring. Legibility therefore does not depend on the fill under it (white land, grey land, slate ramp, or a member colour in focus view).
  - Text `#1f2937`, dot `#374151`, halo and ring `#ffffff`. They are defined once in a `lib/places` module (not inline in the component) with a contrast self-check in the test.

## Non-goals
- No tiles, no map or tile library, no runtime fetch of any kind. The phrase "map library" covers `leaflet`, `maplibre-gl`, `mapbox-gl`, `ol`, `d3-geo`, `topojson-client`, `world-atlas`, `us-atlas`; none may be imported by anything the browser loads.
- City names or coordinates in any client bundle, in `aria-label`, in tooltips, or in pin tips. Cities are not clickable, not focusable, not searchable, not in the tab order, and have no data model or table. The map stays one image to assistive technology with an unchanged `aria-label`.
- Cities as travel places; changes to the countries, states or parks catalog, `projection.ts`, `pins.ts` row layout, `fill.ts`, `pinTips.ts`, `travelMap.ts`.
- Street-level detail, roads, rivers, lakes, labels for countries or states, a label-flip at the map edge, label rotation or curved labels, a second (low-zoom) geometry set, level-of-detail switching of outlines.
- A dark theme.
- Any change to the travel page (`app/travel/page.tsx`), any route, store, migration, contract, or the gift-surface registry (no new page, no new route, city names are not ledger text).
- Changing the other pointer behaviours (double-click, drag-pan, pinch, tap-nearest-pin tooltip, `HIDE_DELAY`).
- A "reset zoom on scroll" or "click to activate map" gate. The wheel rule is D1.

## Contracts touched
None. No `packages/contracts` change, no `db/schema.sql`, no migration. New runtime modules are internal to `apps/web`. Expected class per §9.2: none.

## Conventions this task must honor
- **Sign:** no money. Coordinates are map units, y grows downward, x grows eastward. Longitude west of Greenwich and latitude south of the equator are negative in the extract and input to the projections. Alaska and Hawaii cities are projected by d3's Albers USA with its insets. A city for which `geoAlbersUsa` returns `null` (Puerto Rico, Guam and so on) is DROPPED. It is never drawn at 0,0 and never clamped.
- **Rounding:** map units rounded once, to hundredths, from the d3 projection of the full-precision source (outline vertices and city points alike). Outline steps are differences of rounded absolute positions. City x, y are emitted as hundredths and not re-rounded at render except to `%` text for CSS position. The runtime pin projection (`projection.ts`) is unchanged and not rounded by this task.
- **Landscape + exclusions:** not applicable (no ledger data). The map reads no transaction, so `hidden`, `exclude_from_budget` and the gift mask do not apply.
- **Null semantics:** a country with no emitted outline still gets its pin from the catalog (unchanged). A city that does not fit any level, or projects to `null`, is omitted, never drawn as a placeholder. A suppressed Paris is simply absent from the markup.
- **Public repo (AGENTS.md):** no money-looking figure in any committed file. Write numbers without thousands separators in comments, tests and docs.
- **Seams stay literal:** `PL1-UI6` regexes, `data-map`, `data-zoom-layer`, `data-outline`, `data-pin-row`, `data-pin`, `data-plan-pin`, `data-pin-glyph` and their attribute order are untouched.
- **Fields on touch devices:** this task adds no form field (rule `text-base sm:text-sm` is not exercised).

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | `npx tsc --noEmit --incremental false -p apps/web` exits 0 on HEAD | **yes** | n/a | the command, on a clean tree | filled at G0 |
| T2 | Node runs `.ts` by type stripping (the generator already imports `.ts`) | **yes** | existing | `node --input-type=module -e "import('./apps/web/lib/places/mapUs.ts').then(m=>console.log(Object.keys(m.mapUs.outlines).length))"` prints `51` | filled at G0 |
| T3 | `world-atlas` (with 50m), `us-atlas`, `topojson-client`, `d3-geo` installed | **yes** | existing devDependencies | `test -f node_modules/world-atlas/countries-50m.json && test -f node_modules/us-atlas/states-10m.json; echo "exit=$?"` prints `exit=0` | filled at G0 |
| T4 | Network to fetch the raw Natural Earth file, for the IMPLEMENTER only, once; no acceptance command needs it | **yes (implementer)** | `curl -fsSL` into a new empty scratch dir; treat the file as untrusted data; run no code from that dir; pass its path as an argument | `shasum -a 256 <raw path>` equals the value recorded in SOURCES.md | implementer |
| T5 | Google Chrome for the browser harness | **yes** | existing | `test -x "${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"; echo "exit=$?"` prints `exit=0` | filled at G0 |
| T6 | Postgres on the default local socket, able to create databases (harness only) | **yes** | existing | `psql -d postgres -Atc "select 1"` prints `1` | filled at G0 |
| T7 | No iCloud-evicted files and no stale dev cache | **yes** | `rm -rf apps/web/.next/dev` before #14 and #16 | `find apps/web packages/contracts -flags +dataless -not -path '*/node_modules/*' -not -path '*/.next/*' 2>/dev/null \| wc -l` prints `0` | filled at G0 |
| T8 | Scratch copy of `apps/web/scripts/screenshots.mjs` OUTSIDE the repo (db `b8_pl3_throwaway`, own seeded `ZQPL3` members and visits, never reads `DATABASE_URL`, writes nothing to `docs/screenshots`). Same approach as the PL1/PL1a harnesses | **yes, implementer creates** | copy, edit, record the path in EVIDENCE.md | `git status --porcelain docs/` empty after the run | implementer |
| T9 | Three new test files exist (names in "Test files") | **yes, implementer creates** | create | `test -f` on each | implementer |
| T10 | Live Plaid, Anthropic, IMAP, wall clock, the dev or production DB, any network host during tests | **NO** | n/a | n/a | n/a |

**Prerequisite P1 (before editing any source).** The implementer records HEAD baselines in EVIDENCE.md and pins them as constants in the tests.
- Vertex counts at HEAD:
  `node --input-type=module -e "import {mapWorld as w} from './apps/web/lib/places/mapWorld.ts'; import {mapUs as u} from './apps/web/lib/places/mapUs.ts'; const n=(d)=>(d.match(/-?\d*\.?\d+,-?\d*\.?\d+/g)||[]).length; const all=(g)=>Object.values(g.outlines).reduce((a,d)=>a+n(d),0)+(g.otherLand?n(g.otherLand):0); console.log('world',all(w),'us',all(u))"`
- The four normalised-markup hashes of PL3-W1, computed on HEAD with the W1 normalisation (the regex that blanks `d` values is a no-op for the city layer on HEAD).

## Acceptance commands
All run from the repo root `/Users/andreianpilogov/Documents/b8/app`. "Pass" means the exit code shown and no failed test.

| # | Command | Expected |
|---|---|---|
| 1 | `npx tsc --noEmit --incremental false -p apps/web; echo "exit=$?"` | `exit=0`, no other output |
| 2 | `npx eslint apps/web/components/PlacesMap.tsx apps/web/components/PlacesMapZoom.tsx apps/web/lib/places apps/web/lib/placesUi.test.ts apps/web/lib/placePlansUi.test.ts; echo "exit=$?"` (plus any other file the diff touches, excluding generated `map*.ts`) | `exit=0`, 0 errors, warnings no higher than HEAD |
| 3 | `(cd apps/web && npx vitest run lib/places/zoomRules.test.ts; echo "exit=$?")` | `exit=0`; `Tests  3 passed (3)`; titles contain `PL3-U1` to `PL3-U3` |
| 4 | `(cd apps/web && npx vitest run lib/places/mapDetail.test.ts; echo "exit=$?")` | `exit=0`; `Tests  8 passed (8)`; titles contain `PL3-D1` to `PL3-D8` |
| 5 | `(cd apps/web && npx vitest run lib/places/mapCitiesUi.test.ts; echo "exit=$?")` | `exit=0`; `Tests  6 passed (6)`; titles contain `PL3-W1` to `PL3-W6` |
| 6 | `(cd apps/web && npx vitest run lib/places/placesMap.test.ts lib/placesUi.test.ts lib/placePlansUi.test.ts lib/places/placesFill.test.ts lib/places/pinTips.test.ts; echo "exit=$?")` | `exit=0`; same test counts as HEAD (record both in EVIDENCE.md). Only the re-pins of #7 are edits to these files |
| 7 | Edits to existing tests are only the permitted re-pins: `git diff HEAD -U0 -- apps/web/lib/placePlansUi.test.ts apps/web/lib/places/placesMap.test.ts apps/web/lib/placesUi.test.ts \| grep -E '^[-+]' \| grep -vE '^(\+\+\+\|---)' \| grep -vE '[0-9a-f]{64}\|^[-+][[:space:]]*//\|toBeLessThanOrEqual\(\|importers\|map\(World\|Us\)'; echo "grep-exit=$?"` | prints nothing, then `grep-exit=1`. Permitted: the four BEFORE sha256 values and their comment (PL2-UI2); the three byte-budget numbers in PL1-U3 (new values equal D5); the one importer regex in PL1-UI7 (strengthened to also match `mapWorldCities` and `mapUsCities`; the expected list stays exactly `['components/PlacesMap.tsx']`) |
| 8 | `(cd apps/web && npx vitest run; echo "exit=$?")` | `exit=0`, no failed file. Known and not this task's: `yearEndMoves.test.ts` fails on the 1st of a month; under load some source-scan files time out once, re-run that file alone and record both runs |
| 9 | `node apps/web/scripts/buildPlacesMap.mjs --check; echo "exit=$?"` | `exit=0`, output names all four files `mapWorld.ts`, `mapUs.ts`, `mapWorldCities.ts`, `mapUsCities.ts` as matching a fresh generation |
| 10 | `node apps/web/scripts/buildPlacesMap.mjs --verify; echo "exit=$?"` | `exit=0`, last line `verify OK` form as at HEAD (`buildPlacesMap: verify OK, 13 accepted points outside their outline, none unexpected`) |
| 11 | Check is not vacuous: `S=$(mktemp -d); cp apps/web/lib/places/mapUsCities.ts "$S/"; perl -pi -e 's/Honolulu/Honolulv/' apps/web/lib/places/mapUsCities.ts; node apps/web/scripts/buildPlacesMap.mjs --check; echo "exit=$?"; cp "$S/mapUsCities.ts" apps/web/lib/places/mapUsCities.ts; node apps/web/scripts/buildPlacesMap.mjs --check; echo "restored-exit=$?"` | `exit=1` with stderr naming `mapUsCities.ts`, then `restored-exit=0` |
| 12 | No outline key lost: `comm -23 <(git show HEAD:apps/web/lib/places/mapWorld.ts \| grep -oE "^    [A-Z]{2}: '" \| sort) <(grep -oE "^    [A-Z]{2}: '" apps/web/lib/places/mapWorld.ts \| sort); echo "n_head=$(git show HEAD:apps/web/lib/places/mapWorld.ts \| grep -cE "^    [A-Z]{2}: '")"` | prints nothing from `comm`, then `n_head=` a number of at least 170 |
| 13 | Provenance recorded: `grep -cE 'ne_10m_populated_places_simple' apps/web/lib/places/SOURCES.md; grep -qE 'raw file sha256: [0-9a-f]{64}' apps/web/lib/places/SOURCES.md; echo "raw-exit=$?"; grep -q "$(shasum -a 256 apps/web/scripts/data/naturalEarthCities.json \| cut -d' ' -f1)" apps/web/lib/places/SOURCES.md; echo "extract-exit=$?"` | a count of at least 2 (the pre-existing country-points mention plus the new section), `raw-exit=0`, `extract-exit=0` |
| 14 | `rm -rf apps/web/.next/dev; npm run build; echo "exit=$?"` | `exit=0`, `/travel` in the route list |
| 15 | After #14, no city and no geometry in any client chunk, and the control proves the search works: `! grep -rlE 'Ulaanbaatar\|Ouagadougou\|Honolulu' apps/web/.next/static; echo "static-exit=$?"; grep -rlE 'Ulaanbaatar' apps/web/.next/server \| head -1 \| wc -l` | `static-exit=0` (no file found), then `1` (the name is present in the server output, so the search can see it) |
| 16 | `rm -rf apps/web/.next/dev; node <scratch harness path from T8>; echo "exit=$?"` | `exit=0`, last lines `PLACES-DETAIL OK desktop` and `PLACES-DETAIL OK phone`; PNGs at 1440 and 390 px; assertions H1 to H10 below |
| 17 | `git status --porcelain docs/; echo "exit=$?"` after #16 | prints nothing |
| 18 | No contract, schema, route or store change: `git diff --stat HEAD -- packages migrations db apps/web/app apps/web/lib/travelStore.ts apps/web/lib/placesStore.ts apps/web/lib/giftSurfaceRegistry.ts apps/web/lib/places/projection.ts apps/web/lib/places/pins.ts apps/web/lib/places/fill.ts apps/web/lib/places/pinTips.ts apps/web/lib/travel; echo "exit=$?"` | empty output, `exit=0` |
| 19 | Changed-file allowlist: `git status --porcelain \| awk '{print $NF}' \| grep -vE '^(plan/\|apps/web/scripts/buildPlacesMap\.mjs$\|apps/web/scripts/data/naturalEarthCities\.json$\|apps/web/lib/places/(mapWorld\|mapUs\|mapWorldCities\|mapUsCities\|geometry\|zoomRules\|cityLayer\|cityStyle\|SOURCES)\.(ts\|md)$\|apps/web/lib/places/(zoomRules\|mapDetail\|mapCitiesUi\|placesMap)\.test\.ts$\|apps/web/lib/(placesUi\|placePlansUi)\.test\.ts$\|apps/web/components/PlacesMap(Zoom)?\.tsx$\|apps/web/app/globals\.css$)'; echo "grep-exit=$?"` | prints nothing, then `grep-exit=1`. The `cityLayer` and `cityStyle` names are the permitted helper modules; the implementer may use other helper names only by amendment |
| 20 | Only the map component imports geometry or cities (also covered by the re-pinned PL1-UI7): `grep -rlE "from '[^']*/map(World\|Us)(Cities)?'" apps/web/app apps/web/components apps/web/lib --include=*.ts --include=*.tsx \| grep -v '\.test\.ts$'` | exactly one line: `apps/web/components/PlacesMap.tsx` |
| 21 | No outbound host, no map library, no client fetch, no clock in the new or changed runtime files: `grep -nE "https?://\|fetch\(\|XMLHttpRequest\|leaflet\|maplibre\|mapbox\|d3-geo\|topojson\|world-atlas\|us-atlas\|new Date\(\|Date\.now\(" apps/web/components/PlacesMap.tsx apps/web/components/PlacesMapZoom.tsx apps/web/lib/places/zoomRules.ts apps/web/lib/places/cityLayer.ts apps/web/lib/places/cityStyle.ts apps/web/lib/places/mapWorld.ts apps/web/lib/places/mapUs.ts apps/web/lib/places/mapWorldCities.ts apps/web/lib/places/mapUsCities.ts \| grep -vE '^\S+:[0-9]+:\s*//'; echo "grep-exit=$?"` | prints nothing, then `grep-exit=1` (missing helper files count as an error; each of them must exist or the command is rerun without it by an amendment) |
| 22 | Public-repo figure check on changed hand-written files: `git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs\|md)$' \| grep -vE 'lib/places/map(World\|Us)(Cities)?\.ts$\|^plan/' \| xargs grep -nE '[0-9]{1,3}(,[0-9]{3})+\|\$[0-9]+[.,][0-9]'; echo "grep-exit=$?"` | prints nothing, then `grep-exit=1` |

### Test files (new; all fixtures fabricated or read-only public data; all pure or static render, no DB, no browser)
Pure module required by the tests: `apps/web/lib/places/zoomRules.ts`, importable by `PlacesMapZoom.tsx` and DOM-free. It exports:
- `MAX_ZOOM`
- `cityLevel(z: number): 0|1|2|3|4`
- `wheelDecision({ deltaX, deltaY, deltaMode, ctrlKey, metaKey, shiftKey, z, msSinceWindowScroll, msSinceCapture }): { capture: boolean; factor: number }`

These names are the contract between the code and the tests. The implementer may add more exports.

**`apps/web/lib/places/zoomRules.test.ts`**

| Id | What it asserts |
|---|---|
| PL3-U1 | `MAX_ZOOM` is exactly 32. `PlacesMapZoom.tsx` source imports it from the rules module and contains no `const MAX_ZOOM`, no literal `= 8`, and uses `cityLevel` at least twice (comments stripped; a fixture string proves the scan flags a violation). |
| PL3-U2 | `wheelDecision` table (large `msSince*` means 100000, `deltaMode` 0, deltaX 0 unless stated; `factor` to 3 decimals). **a)** z=1, dy=-100: capture true, factor 1.284. **b)** z=1, dy=+100: capture false, factor 1. **c)** z=1, dy=+100, `msSinceCapture`=100: capture true, factor 1. **d)** z=4, dy=+100: capture true, factor 0.779. **e)** z=1, dy=-100, `msSinceWindowScroll`=100: capture false. **f)** z=4, dy=-100, `msSinceWindowScroll`=100: capture true, factor 1.284. **g)** ctrlKey, z=1, dy=+100, `msSinceWindowScroll`=0: capture true, factor 0.368; with metaKey the same. **h)** dx=120, dy=10, z=4: capture false, factor 1. **i)** shiftKey, dy=-100, z=1: capture false. **j)** z=32, dy=-100: capture true. **k)** `deltaMode` 1, dy=-3, z=1: capture true, factor 1.128 (48 px). **l)** dy=0, dx=0: capture false, factor 1. **m)** dy=-5000, z=4: factor 1.284 (the plain-wheel input is clamped to 100); ctrlKey with dy=-5000 is NOT clamped (factor `exp(50)`, finite and greater than 1e20). **n)** the result is a pure function: same input twice gives equal output, and the input object is not mutated. |
| PL3-U3 | `cityLevel`: 1 gives 0; 2 gives 0; 2.999 gives 0; 3 gives 1; 5.999 gives 1; 6 gives 2; 11.999 gives 2; 12 gives 3; 23.999 gives 3; 24 gives 4; 32 gives 4. `NaN`, 0, -1, `Infinity` and `-Infinity` give 0 for NaN, 0, negatives and -Infinity; `Infinity` gives 4 (it never throws). |

**`apps/web/lib/places/mapDetail.test.ts`** (reads the committed modules and the extract; may import `d3-geo`, `topojson-client` and `world-atlas` as `placesMap.test.ts` already imports `d3-geo`; test-only imports)

| Id | What it asserts |
|---|---|
| PL3-D1 | Outline source and floors. The world outline keys are a superset of HEAD's (the HEAD key list pinned in the test, at least 170). `mapWorld.ts` header names `countries-50m.json` as the outline source and no longer cites `countries-110m.json` as one. Vertex counts (same regex as P1): world at least 3x the pinned HEAD constant, US at least 2x. The US outline keys are exactly the 51 States codes and contain no `PR`. `FR`, `IT`, `NZ`, `ID`, `GR`, `NO`, `CL`, `JP` all have an outline. A coarse-data negative control: the 110m outline of Italy, computed in the test from `world-atlas/countries-110m.json`, has fewer vertices than the emitted Italy outline by at least a factor of 3. |
| PL3-D2 | Precision at max zoom. For each of `IT`, `NZ`, `GR`, `CL` and the state `HI`, reconstruct the emitted absolute vertices (`pointsOf` as in `placesMap.test.ts`). Independently project the source geometry (50m for the countries, `states-10m` for the state) with `geoEqualEarth` (or `geoAlbersUsa`) set to the module's own `projection.scale` and `translate`. At least 98% of emitted vertices are within 0.01 unit of some source vertex. At least 30% of all emitted step numbers in `mapWorld.ts` have exactly two decimals (so hundredths are really emitted). The hundredths test fails for tenths output: a control computes the same statistic on a string rounded to tenths and asserts it fails the check. |
| PL3-D3 | Weight. File sizes are at most the D5 figures (the generated modules and the extract). `renderToStaticMarkup` of `PlacesMap` for World and for US with no members and no visits is at most the D5 raw and gzip figures, and at least 150000 raw for World and 60000 raw for US (a floor so a gutted map cannot pass). The test prints the four measured numbers. The new modules contain no `http` substring. |
| PL3-D4 | Extract integrity and provenance. Every record has the six fields with the right types (`iso` is 2 uppercase letters, `lon` in [-180,180], `lat` in [-90,90], `pop` a non-negative integer, `cap` 0 or 1). Records are sorted by `iso`, `name`, `lon`, and `name`+`lon`+`lat` is unique. Every record satisfies the keep rule (`pop >= 100000` or `cap == 1`). It contains the 195-catalog capital check: at least 150 records have `cap == 1`. It contains Paris, Tokyo, Honolulu, Anchorage, Ulaanbaatar, Toronto, Mexico City, San Juan. It has no field other than the six. The file's sha256 appears in `SOURCES.md`. |
| PL3-D5 | US cities only. Every city in the US module corresponds to an extract record with `iso === 'US'`. The US module contains `Honolulu`, `Anchorage`, `New York`, `Washington` (D.C.). It does NOT contain `Toronto`, `Vancouver`, `Mexico City`, `Tijuana`, `San Juan`, `Havana`. The world module DOES contain Toronto and Havana. A US record that `geoAlbersUsa` projects to `null` is absent from the module (the test computes which extract records project to null and asserts none of them appear). Honolulu's position lies inside the bounding box of the `HI` outline padded by 40 units, and Anchorage's inside the `AK` outline box padded by 40 units (PL1-U2's `boxOf`), and each equals d3's projection of the extract coordinates within 0.01. |
| PL3-D6 | Projection agreement. For every city in both modules: the emitted (x, y) equals `geoEqualEarth` or `geoAlbersUsa` at the module's own scale and translate applied to the extract's lon/lat within 0.01 unit, AND equals `projectWorld` or `projectUs` from `lib/places/projection.ts` within 0.01 unit. Negative control: shifting one emitted x by 0.5 makes the check function report a failure. |
| PL3-D7 | Levels and counts. Cumulative counts per level are inside the D8 ranges for both views and strictly increasing. Every city has a level in 1..4. Minimum-level rule (D7): no city with importance below 1500000 has level 1 or 2; no city with importance below 400000 has level 3 or lower; every city with importance at least 5000000 and at most the 10 largest has level 1 (Tokyo included). Within a level the module order is descending importance. The module's data is deterministic: running the generator twice gives identical output (covered by #9). |
| PL3-D8 | Collision rule. With the D9 box model, for each view and each level u in 1..4: no two padded boxes of the cities with level <= u intersect at z_u (3, 6, 12, 24; 0.36 px per unit per z). The test's own box-intersection function has a self-check: two boxes sharing an edge intersect after padding, two boxes 7 px apart do not. Control: re-add a dropped city or put two cities one unit apart (fixtures) and the check reports an overlap. |

**`apps/web/lib/places/mapCitiesUi.test.ts`** (static render of the real `PlacesMap`; mocks as `placesUi.test.ts` does; fixture members ids 4, 9, 12 `ZQPL3 Alice/Bob/Cleo`; visits: country `FR` by 4 and 9, `JP` by 12; state `CA` by 4; park `yose` by 4)

| Id | What it asserts |
|---|---|
| PL3-W1 | Nothing else changed. For World and US, `who` null and 9, take the render, delete the city layer (exactly one `<svg data-city-layer="" …>…</svg>`, no nested svg, placed after the outline `</svg>` and before the first `data-pin-row`), blank every `d="…"` of `<path data-outline` and of the `otherLand` path, and compare the sha256 with the four constants pinned from HEAD in P1. Control: a render where one `fill` attribute or one class on `[data-zoom-layer]` differs fails the same comparison (shown with a string edit). `PL1-UI6` and `PL2-UI2` structure tests still pass in #6. |
| PL3-W2 | City layer shape. Present in both views; `aria-hidden="true"`; has a `pointer-events-none` class (or inline `pointer-events:none`); contains no `<a`, no `<button`, no `tabindex`, no `role`; no `title` attribute; the markup carries the counter-scale `var(--map-z` for label size. Outside the layer the markup contains no city name (test strips the layer and searches for ten names: Paris, Tokyo, Toronto, Honolulu, Ulaanbaatar and five others). `aria-label` of `[data-map]` is byte-identical to the one without a city layer (equals `mapLabel` output). The layer contains at least the number of cities of D7 level 1 of that view minus those suppressed by D10, and no city absent from that view's module. The US render contains no `Toronto` and the World render contains `Toronto`. The rendered layer has no `data-city-level` attribute (SSR is level-less; it is set only by the client). |
| PL3-W3 | Pins suppress labels (D10). Render with members and visits so a pin row at `FR` exists, and render again with no visits. `Paris` (or `Tokyo` when `JP` is the pinned country; the implementer names the pair and the test asserts the precondition that the catalog point is within 1 km of that capital in the extract) is absent in the first and present in the second. For every city present in both renders, its level in the first is at least its level in the second. At least one city differs between the renders (so the rule is not vacuous). No city's padded label box intersects any drawn pin row footprint at its own level's z, computed by the test's own function over the render's `data-pin-row` rows. |
| PL3-W4 | Focus view. With `who={9}` and only country visits for member 9 (no country pin is drawn in focus view), `Paris` is present when `FR` is Bob's visit and absent in Everyone view with the same visits. With a hollow (planned) fact on `FR` the city is suppressed too. A park (`yose`) pin on the US map suppresses cities whose boxes intersect it and no others (assert at least one suppressed neighbour of the park point and that a faraway city like `Boston` is not suppressed). |
| PL3-W5 | Legibility constants, defined once. The text, dot, halo and ring colours come from `lib/places` (not literal hexes in `PlacesMap.tsx`; a scan of the component finds no six-digit hex outside the existing `PLACE_MAP_*` and pin shapes). With the test's OWN contrast function (self-check: black on white is 21 within 1e-6; a colour on itself is 1): text vs halo at least 7, dot vs ring at least 7. Control: a text colour of `#9ca3af` against white fails the same function. The label font size is at least 11 px. |
| PL3-W6 | Bundle boundary and source scans. `PlacesMapZoom.tsx` and every `'use client'` file under `components/` and `lib/` import neither `mapWorld*`/`mapUs*` nor the extract, nor `cityLayer`'s data inputs, nor any listed map library. `PlacesMap.tsx` is not `'use client'` and imports the four modules. The city layer is rendered once per map (not once per member or per pin). `PlacesMapZoom.tsx` contains the `scroll` listener feeding `msSinceWindowScroll` and passes `wheelDecision`'s `capture` to `preventDefault` (the source calls `e.preventDefault()` only inside a branch on the decision). `touch-action` handling is unchanged (`pan-y` at 1x, `none` above). The scan helpers are proven non-vacuous with fixture strings that must be flagged. |

### Harness (acceptance #16; evidence beyond the tests)
Scratch copy of `screenshots.mjs` (T8), run at 1440 px (mouse) and at 390 px (`pointer: coarse` touch emulation) against `b8_pl3_throwaway`, seeded with `ZQPL3` members, visits including a pinned France and a park, and one travel item. Assertions:
- **H1** A real mouse wheel (CDP `Input.dispatchMouseEvent` type `mouseWheel`, deltaY -100) over the map at 1x zooms (`--map-z` greater than 1) and `window.scrollY` stays unchanged.
- **H2** A wheel with deltaY +100 over the map at 1x, after waiting 400 ms with no page scroll, increases `window.scrollY` (the page scrolls) and `--map-z` stays 1.
- **H3** After zooming to 4, a wheel with deltaY +100 zooms out and `window.scrollY` is unchanged.
- **H4** Five clicks on `[data-zoom=in]` reach `--map-z` 32 and the button is disabled. At 390 px: the map box has `touch-action: pan-y` at 1x, `document.documentElement.scrollWidth <= window.innerWidth`, and the +/-/reset buttons keep their size.
- **H5** City counts by level on the World map at z = 2, 4, 8, 16, 32: zero visible labels at 2; each count equals the number of cities in the render with level <= the current level; no label is visible before the first zoom (server HTML).
- **H6** A label's bounding-box height is within 1 px at z=4 and z=32 (fixed screen size), and its computed font size is 11 px.
- **H7** The city layer has computed `pointer-events: none`; `document.elementFromPoint` at a city dot returns an element that is not inside the city layer; a click and a double-click on a city dot behave as on the map (the double-click zooms).
- **H8** At z = 4, 16, 32 and in both views, no visible city label's bounding box intersects any visible pin's bounding box, and no two visible labels intersect (measured in the browser at 1440 and at 390 px).
- **H9** The network log (every `Network.requestWillBeSent`) contains only the harness origin, with no request to any other host, during load, zoom to 32 and pan.
- **H10** Screenshots, shrunk with `sips -Z 900` before they are read: World at 1x; Italy and Greece at 32x (sharp coast, no polygons); Europe at 8x with labels; US at 16x (Alaska and Hawaii insets with cities).

Evidence is one scratch directory with PNGs and the assertion log.

## Negative controls
| # | Rule | Input that must be rejected or excluded | Asserted by |
|---|---|---|---|
| 1 | A plain wheel zooms but the page must still scroll | z=1, wheel down, quiet (`msSinceCapture` large) must NOT be captured; z=1 wheel up while the page scrolled in the last 300 ms must NOT be captured; horizontal-dominant and shift wheels must NOT be captured | PL3-U2 b, e, h, i; H2 |
| 2 | Wheel zoom must stop at the cap | z=32 wheel up must not leave the map and must not exceed 32 | PL3-U2 j; H4 |
| 3 | Max zoom is 32 | `MAX_ZOOM` 8, or 31 | PL3-U1; H4 |
| 4 | World outlines are finer than 1:110m | the HEAD 110m outline of Italy (fewer than a third of the vertices) | PL3-D1 |
| 5 | Precision survives 32x | tenths-rounded output (error up to 0.07 unit) | PL3-D2 |
| 6 | Weight stays bounded | a map HTML above the D5 budgets; and a gutted map below the floors | PL3-D3 |
| 7 | US map shows US cities only | Toronto, Vancouver, Mexico City, Tijuana, Havana, San Juan in the US module | PL3-D5 |
| 8 | A city outside the Albers USA domain is not drawn | `San Juan` (projects to null); any extract record with a null projection | PL3-D5 |
| 9 | Hand projection matches d3 for cities | an emitted x shifted by 0.5 | PL3-D6 |
| 10 | Importance orders the levels | a small city (importance below 400000) at level 1 to 3; Tokyo not at level 1 | PL3-D7 |
| 11 | Labels do not cover each other | two cities one unit apart in the same level | PL3-D8 |
| 12 | Labels do not cover pins | `Paris` rendered beside a pin on France | PL3-W3 |
| 13 | Suppression follows the drawn rows | a focused view where the filled country pin is not drawn must still show `Paris` | PL3-W4 |
| 14 | Cities are decoration only | an `<a>`, `tabindex`, `title`, `role` or a city name outside the layer or in `aria-label` | PL3-W2 |
| 15 | Nothing else changed | a different class, fill or pin markup outside the city layer and outline `d` | PL3-W1 |
| 16 | No geometry or city in a client bundle | any city name in `.next/static`; any `map*` import in a `'use client'` file | acceptance #15, #20; PL3-W6 |
| 17 | No outbound request | any request from the page to a host other than the origin | H9; acceptance #21 |
| 18 | Generated files cannot be hand-edited or stale | `Honolulu` changed to `Honolulv` in `mapUsCities.ts` | acceptance #11 |
| 19 | Outline key set never shrinks | a catalog code with an outline at HEAD and none now | acceptance #12; PL3-D1 |
| 20 | Label legibility | a light-grey text colour | PL3-W5 |

## Evidence required
- **EVIDENCE.md** in the task folder with: the P1 baselines (vertex counts, W1 hashes); the measured sizes of the five generated or committed files and the four rendered HTML sizes (raw and gzip) against D5; the actual cumulative city counts per level and view; the raw Natural Earth URL, tag or SHA, retrieval date, raw sha256; the `--extract-cities` command and `git diff --exit-code` on the extract showing it is reproducible from the raw file; the harness path (T8) and its output.
- The five harness screenshots from H10 (shrunk).
- **Mutation log.** Each mutation applied to one file, the named test shown failing, the file restored. A mutation no test catches is a G2 failure.

| Mutation | File | Must fail |
|---|---|---|
| M1 `MAX_ZOOM` 32 to 8 | `zoomRules.ts` | PL3-U1, PL3-U2 j |
| M2 drop the `msSinceWindowScroll` guard | `zoomRules.ts` | PL3-U2 e |
| M3 flip the sign of the plain-wheel factor | `zoomRules.ts` | PL3-U2 a, d |
| M4 capture plain wheel-down at z=1 always | `zoomRules.ts` | PL3-U2 b |
| M5 world `MIN_STEP` 0.3 back to 0.6 | `buildPlacesMap.mjs` plus regenerate | PL3-D1 (floor) |
| M6 precision back to tenths | `buildPlacesMap.mjs` plus regenerate | PL3-D2 |
| M7 US cities filter removed (all countries) | `buildPlacesMap.mjs` plus regenerate | PL3-D5 |
| M8 skip the d3 vs hand-projection city check or change a city's x | `buildPlacesMap.mjs` or the module | PL3-D6 (module edit) |
| M9 skip collision thinning | `buildPlacesMap.mjs` plus regenerate | PL3-D8 |
| M10 skip pin suppression in the render | `PlacesMap.tsx` or `cityLayer.ts` | PL3-W3 |
| M11 suppress by all pin rows including undrawn focus-view rows | same | PL3-W4 |
| M12 remove `pointer-events-none` from the layer | `PlacesMap.tsx` | PL3-W2 |
| M13 import a cities module in `PlacesMapZoom.tsx` | `PlacesMapZoom.tsx` | PL3-W6, PL1-UI7, acceptance #20 |
| M14 `cityLevel` thresholds 3 to 2 | `zoomRules.ts` | PL3-U3 |
| M15 add `aria-label` text with a city | `PlacesMap.tsx` | PL3-W2 |

## Failure modes to test
- **Wheel trap.** The map swallows the page's scroll everywhere, or never lets it through at 1x. Also a stuck page after zooming out to 1x. Covered by H1 to H3 and PL3-U2.
- **Trackpad momentum zoom.** A page scroll that ends with the pointer resting on the map turns into a sudden zoom. The 300 ms guard (U2 e).
- **Sign of zoom direction** inverted, or a notch zooming by a huge factor on a high-resolution wheel (clamp, U2 m).
- **`deltaMode` ignored.** Firefox line-mode wheels give tiny or huge zooms (U2 k).
- **Max-zoom raster failure.** A 32x CSS-transformed layer of an inline SVG may blur or exceed a browser's layer size limit, especially Safari. Harness screenshots at 32x check Chrome only; the owner's iPhone is untested (open question 3).
- **Path precision error accumulation.** Rounding relative steps instead of absolute positions would let error grow along a ring (D2 checks vertices against the source).
- **Dropped islets.** A smaller `MIN_STEP` should only add detail. A catalog code that had an outline at HEAD must not lose it (acceptance #12). Antimeridian rings (RU, FJ, KI) must still render without a spanning stroke across the map; the existing PL1-U2 box test must pass unchanged.
- **Country keys.** 1:50m ids differ from 1:110m in a few countries (the `ATLAS_NAME` check, duplicate id 036 in the finer atlases); the generator's name check must still reject a wrong numeric id.
- **Weight blow-up.** One `<span style>` per city at about 100 bytes each, or two hundredths coordinates per vertex, can push the page past the budget; a per-city element is allowed only if it fits D5.
- **City data in the client.** An accidental `import` of a city module from `PlacesMapZoom` or a shared helper pulls the whole list into a client chunk (acceptance #15, #20, W6).
- **Name quoting.** Names with an apostrophe or a backslash (`Cote d'Ivoire`-style, `Coeur d'Alene`) must survive the generator: emit with `JSON.stringify`, never a hand-quoted string.
- **Name collisions.** Duplicate names (several "Springfield", "Santa Cruz") must not be merged or lost; the D4 uniqueness key is name + lon + lat.
- **Non-ASCII names.** Labels with accents must render and be measured with the 6 px per character model; a name of 40 characters must not break the collision test.
- **`null` projection.** Albers USA returns `null` for points outside its domain; treating that as 0,0 would draw a Puerto Rico city at the top-left corner (D5).
- **Insets.** Anchorage and Honolulu must sit in their inset boxes, not at their true Equal-Earth-like positions.
- **Equal Earth edges.** Far-east and far-west cities near the map edge are clipped by the box; labels may be cut (non-goal) but dots must stay inside the viewBox.
- **Pins vs labels off by one level.** A city suppressed only at level 1 but overlapping at level 2 because the footprint was measured at the wrong zoom (W3 measures at each city's own level z).
- **Capital under the pin.** Pins sit on the catalog point; for most countries that is the Natural Earth capital, so the capital label would sit under the pin. The omission rule (D10) makes the capital disappear while it is pinned. That is intended, and appears in W3.
- **Focus view.** Using all rows instead of drawn rows to suppress cities would hide Paris under a pin that is not drawn (W4).
- **Hash drift.** Re-pinning PL2-UI2 without the W1 normalised hash would hide a real change to pins or fills. W1 is the control; acceptance #7 confines the edit to the hash lines.
- **Stale generated files.** Editing `mapWorld.ts` by hand, or changing the extract without regenerating (acceptance #9, #11).
- **iCloud conflict copies** (`* 2.ts`) of the generated files or `.next/dev` stalling the build. T7 and `rm -rf apps/web/.next/dev`.

## Rollback
`git revert` the PL3 commit. It restores `mapWorld.ts`, `mapUs.ts`, `PlacesMap.tsx`, `PlacesMapZoom.tsx`, the three edited tests and `SOURCES.md`, and removes the two city modules, the extract, `zoomRules.ts`, the helper modules and the three new tests. There is no migration and no data to restore. The raw Natural Earth download is in a scratch directory and is not part of the repo.

## Open questions — defaults taken (orchestrator may override at G0)
1. **Weight budgets (D5) are unmeasured estimates.** Default: as written. If the 1:50m world with hundredths and the city layer cannot fit, the implementer reports the measured numbers and proposes either a higher `MIN_STEP` (not above 0.3 world / 0.4 US) or a higher budget by amendment. The detail floors do not move.
2. **Wheel rule alternatives** (rejected): zoom only after a click on the map (an "activate" gate); zoom only when the page is not scrolling at all, even once zoomed; a hint overlay. Default: D1, because it needs no extra step and the page still scrolls at 1x. A known cost: two-finger trackpad swipes up over a resting pointer at 1x zoom in after a 300 ms pause in page scrolling.
3. **Safari at 32x.** Layer-size or blur behaviour on iPhone is not testable by the harness. Default: ship, owner to try on the phone. If it fails, the fallback is clamping `MAX_ZOOM` to what Safari renders, by amendment.
4. **Raw source URL and version.** Default: tag `v5.1.2` of `nvkelso/natural-earth-vector`, falling back to `master` with the commit SHA recorded. Whichever is used, the committed extract plus its sha256 is the reproducible input of the generator.
5. **Tier counts and the `pop_max >= 100000` keep rule** are estimated without having opened the raw file. Default: ranges in D8. If the extract is too small for the level 4 floor (World 800, US 150), the implementer may lower the keep threshold to `pop_max >= 50000`, recording it in SOURCES.md.
6. **Collision basis.** The collision model uses the phone's map width (0.36 px per unit), so on a desktop the same label set is visibly sparse (about a third of the visible area is empty at level 1). Default: one set for all widths. A wider-screen set would double the data.
7. **City name language.** Default: the file's `name` field (local spelling, UTF-8). `nameascii` would be safer for fonts. Say if you want ASCII.
8. **Edge flip.** Labels near the right map edge are clipped, not flipped (non-goal). Default: accept.

## Amendments
**A0 (G0, orchestrator, 2026-12-26).**
- Status DRAFT → FROZEN at G0.
- Open-question defaults 1–8 accepted as written. Q7: keep the file's `name` (UTF-8).
- PL3-U3 clarified: `NaN`, 0, negatives and `-Infinity` give 0; `Infinity` gives 4; never throws.
- PL3-D7 clarified: the "10 largest have level 1" check applies to the 10 largest by importance in each view that do not overlap a larger one of those 10 at z=3; any of the 10 placed later is listed with its reason in EVIDENCE.md, and Tokyo must be level 1.
- T1 (tsc on clean HEAD) is the implementer's first command; record it. T2 printed 51, T3/T5 exit 0, T6 `1`, T7 0 (orchestrator, 2026-12-26).
- If a D5 budget or a D8 range cannot be met, STOP and report measured numbers; do not edit the spec.

**A1 (G2 return, orchestrator, 2026-12-26).** The implementer stopped before editing any source, with measurements: fixed-population levels cannot reach the D8 ranges, because the data has too few large cities (US has 5 at 5000000 or more). `states-10m` holds at most 1.66x HEAD's vertices. And 7 kept records have `iso_a2` `-99`. Changes:
- **D7 (supersedes the population thresholds): minimum level by importance RANK within each view.** Rank cities by importance (capital floor unchanged; ties by `name` then `lon`). World: ranks 1–60 → minimum level 1, 61–300 → 2, 301–900 → 3, the rest → 4. US: ranks 1–15 → 1, 16–60 → 2, 61–180 → 3, the rest → 4. Greedy placement and dropping are unchanged (D9).
- **D8 ranges (supersede):** cumulative counts must be strictly increasing from level 1 to 4. World: level 1 at least 25, level 4 from 800 to 2500. US: level 1 at least 8, level 4 from 150 to 400. PL3-D7 pins the exact generated counts as constants (the output is deterministic) and records them in EVIDENCE.md.
- **PL3-D7 test (supersedes its minimum-level clause):** no city is placed earlier than the minimum level of its rank. Tokyo is level 1 on World; New York is level 1 on US. The A0 "10 largest" clause is replaced by this.
- **D5 US floor:** at least 1.4x the HEAD vertex count (was 2x). The world floor stays at 3x.
- **`-99` records:** map them by a fixed, commented table in the generator's extract step: Kosovo → `XK`, Somaliland → `SO` (Natural Earth's sovereign state). Record it in SOURCES.md. Any other `-99` record fails the extract step.
- Keep rule stays `pop_max >= 100000 || adm0cap == 1` unless level 4 misses its floor; then use the Q5 fallback.
