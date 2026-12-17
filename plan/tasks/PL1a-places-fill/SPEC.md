# PL1a-places-fill — Colour the visited regions on the Places map, and focus the map on one member
**Roadmap item:** none (outside ROADMAP §5). Origin: `plan/tasks/PL1a-places-fill/ITEM.md` (binding, not reopened). Parent: `plan/tasks/PL1-visited-places/SPEC.md` (PL1, `05b7780`); its conventions, seams (S15) and test style are reused.
**Status:** FROZEN (G0 2026-12-16, A0)
**Author:** spec-writer (Light tier, BUILD.md A8; persisted verbatim by the orchestrator, spec-writer has no Write grant)

**How figures are handled (AGENTS.md public-repo rule).** No money anywhere. Harness members are fabricated and named `ZQPL1A Alice`, `ZQPL1A Bob`, `ZQPL1A Cleo`; unit fixtures use bare member ids. Nothing real is seeded or committed.

## Goal
On `/places`, a country (World view) or a US state (US view) that has an outline and that at least one household member visited is filled, instead of staying land grey. There are two views, chosen by an optional `who` URL parameter.

**Everyone view** (no `who`, or any `who` that is not a current member's id). The region is filled from one slate ramp of three steps that no member pin colour uses. The step depends on how many members visited it (`k`) out of how many members the household has (`n`): lighter when fewer went, darkest when every member went. Unvisited land keeps `PLACE_MAP_LAND_FILL`. A legend under the map names the steps. Pins are exactly as before.

**Focus view** (`?who=<id of a current member>`). That member's visited regions are filled with that member's pin colour. Every other region is land grey. Only that member's pins are drawn. The map's accessible name says the map is focused on that member.

The member chips under the map become links that toggle focus. The colour picker moves from the whole chip onto the chip's swatch. `placesHref`, the World/US switch and the bucket tabs carry `who`. Nothing else on the page changes: counts, lists, visits, routes and the palette are untouched.

### Decisions made by this spec (ITEM.md left them to the spec)
- **D1, the ramp.** Three steps, Tailwind slate, as literal class strings (Tailwind v4 scans source text, so a class built by concatenation would never be generated):

| Step | Meaning | Path class | Legend swatch class | Reference hex (contrast test only) |
|---|---|---|---|---|
| 1 | light | `fill-slate-400` | `bg-slate-400` | `#94a3b8` |
| 2 | mid | `fill-slate-500` | `bg-slate-500` | `#64748b` |
| 3 | dark | `fill-slate-700` | `bg-slate-700` | `#334155` |

The ramp lives in a new module `apps/web/lib/places/fill.ts` as a constant that carries step, class strings and reference hex. It is not in `packages/contracts`. No slate class is used by any pin or member colour (palette hexes are blue, orange, green, violet, red, teal, gold, pink; the test in PL1a-U5 checks the distance).

- **D2, the rule `fillStep(k, n)`.** Pure, deterministic, returns `0 | 1 | 2 | 3`; `0` means "no fill, land grey".
  - `n < 1`, `k < 1`, `k > n`, or either not an integer: `0`.
  - `k === n`: `3` (everyone went; this includes `n = 1`).
  - otherwise `k === 1`: `1`.
  - otherwise: `2`.

  Resulting table, which PL1a-U1 pins in full:

| n | k=1 | k=2 | k=3 | k=4 | k=5 |
|---|---|---|---|---|---|
| 1 | 3 | | | | |
| 2 | 1 | 3 | | | |
| 3 | 1 | 2 | 3 | | |
| 4 | 1 | 2 | 2 | 3 | |
| 5 | 1 | 2 | 2 | 2 | 3 |

  `n` is the number of members in the payload (`members`), not the catalog and not a constant 3. `k` is the number of distinct members in `members` who have a visit row for that region's code and kind; a visit whose `memberId` is not in `members` is ignored; two rows for one member and place count once. Only kind `country` fills in the World view and only kind `state` fills in the US view. A `park` visit never fills anything (parks are points; ITEM out of scope).

- **D3, the legend.** One element `data-legend` directly under the map (inside the `<figure>`, before the far-parks caption), shown only when `who` resolves to Everyone AND at least one region is filled in the map view being shown (a country visit in the US view fills nothing there, so the US view then has no legend; a park-only visit fills nothing). Visible text, whitespace-normalised, is the prefix `Members who visited:` then the labels for the steps that exist for this `n`, joined by ` · `:
  - step 1 label `1`, shown when `n >= 2`;
  - step 2 label `2` when `n = 3`, otherwise `2 to <n-1>`, shown when `n >= 3`;
  - step 3 label `all <n>`, always.

  Each label is an element `data-legend-step="1|2|3"` preceded by a small swatch using the step's `bg-slate-*` class. Examples, asserted exactly: `n = 3` gives `Members who visited: 1 · 2 · all 3`; `n = 2` gives `Members who visited: 1 · all 2`; `n = 1` gives `Members who visited: all 1`; `n = 4` gives `Members who visited: 1 · 2 to 3 · all 4`; `n = 5` gives `Members who visited: 1 · 2 to 4 · all 5`. The legend is not in the focus view. The text is computed in `lib/places`, not in the component (PL1-UI4 forbids `.length` and `.filter(` in `components/Places*.tsx`).

- **D4, `who` resolution.** New pure `resolveWho(params, memberIds): number | null` in `apps/web/lib/places/params.ts`. `params` is the raw `searchParams` object (or undefined). It returns the member id as a number only when `params.who` is a single string matching `^[1-9][0-9]{0,9}$` whose number is in `memberIds`. Everything else returns `null` (Everyone): absent, empty, repeated (array), `abc`, `0`, `-1`, `01`, `1.5`, ` 2`, `2 `, `1e1`, a number above int4, a well-formed id that is not a current member (including a deleted member). It never throws and never produces an error page. A rejected `who` is never copied into any link. `resolvePlacesParams` keeps its signature and its return shape `{ map, bucket, kind }` byte for byte (existing tests `toEqual` it), and the page keeps the literal `resolvePlacesParams(await searchParams)`; `resolveWho` is a second call.

- **D5, `placesHref`.** Gains an optional `who?: number | null`. With `who` absent or `null` the output is byte-identical to today (`/places?map=us&bucket=parks`). With a number it is `/places?map=us&bucket=parks&who=3` (always the last parameter, always a decimal integer).

- **D6, chips are links.** In `PlacesMembers`, each chip's name-and-counts area is a `next/link` (`data-chip-link="<memberId>"`) to `placesHref({ map, bucket, who: <that id> })`. The currently focused member's chip link instead goes to `placesHref({ map, bucket })` with no `who` (a second tap returns to Everyone). The focused chip's link carries `aria-current="true"` and its `li` carries `data-focused="true"`; no other chip carries `aria-current` or `data-focused`. The focused chip is visibly different (ring or fill chosen under `uiux-promax`; the test asserts the attribute, the reviewer judges the look). The link is a sibling of the swatch control, never an ancestor of the `select` (an interactive control may not sit inside a link). `PlacesMembers` gains optional props `map`, `bucket`, `who`, defaulting to `world`, `countries`, `null`, because the existing UI test renders it with `members` only.

- **D7, the colour picker is the swatch only.** The transparent native `select` is a sibling of the link and covers only the swatch's own box (`data-swatch-hit="<id>"`). Below `sm` the swatch hit box is at least 44 px by 44 px (the visible circle stays about 20 px, centred); from `sm` it is about the visible circle. The `select` keeps `text-base sm:text-sm`, `aria-label` `Pin colour for <name>`, the disabled-option rule for a colour another member holds, and the `data-colour-select` and `data-swatch` seams. Tapping the swatch opens the picker and does not follow the link; tapping the name or counts follows the link and does not open the picker. The page has exactly the same four field elements as before (PL1-UI3 counts `<input|select|textarea` in `Places*.tsx` and expects 4; this task adds none).

- **D8, seams.**
  - Map root `data-map="world|us"` is unchanged and still the first attribute; it gains `data-who="all"` or `data-who="<memberId>"` after `aria-label`.
  - Every outline `<path>` (it already has `data-outline="<code>"`) gains `data-visited="<k>"` (Everyone: the `k` of D2; focus: `1` if the focused member visited it, else `0`) and `data-fill-step`. Everyone: `0|1|2|3`. Focus: `member` for a filled region, `0` for the rest. A path with step 1, 2 or 3 carries the step's `fill-slate-*` class and NO `fill` attribute. A focus-filled path carries `fill="<palette hex of the member>"`. A step-0 path carries `fill="#e5e7eb"` exactly as today. Every path keeps `stroke="#ffffff"` and `strokeWidth` 0.5 (the page-background constant).
  - Pin markup (`data-pin`, `data-member`, `data-kind`, `data-code`, `data-fill`, `style`, `class`) and `data-pin-row` are byte-identical to today in the Everyone view for the same inputs.

- **D9, focus view details.**
  - Pins: only rows for the focused member are laid out, so a place the focused member did not visit has no row, and a place two members visited has one pin, not two. The pin is still the member's colour with the member's initial and the white ring.
  - The far-parks note ("Not on this map: …") is computed from the focused member's visits only in focus view.
  - `aria-label` (US and World): `<title>. Focused on <name>. <name>: <counts for this view>.` where `<title>` and the counts text are the ones `mapLabel` already uses (`World map of countries visited` or `US map of states and national parks visited`; `N of 195 countries` or `N of 51 states, N of 63 parks`). Example: `World map of countries visited. Focused on ZQPL1A Bob. ZQPL1A Bob: 2 of 195 countries.` In Everyone view the label is byte-identical to today.
  - Counts in the chips, the lists and the bucket tabs do not change with `who`.

- **D10, legibility floor (measured by the test, not by eye).** With WCAG relative luminance and contrast ratio computed by the test's own functions:
  1. each ramp step against `PLACE_MAP_LAND_FILL` is at least 1.8:1;
  2. each pair of adjacent steps (1-2 and 2-3) is at least 1.5:1;
  3. the contrast of white (the pin ring and the region stroke, `PLACE_MAP_PAGE_BACKGROUND`) against each step is at least 2.4:1, and against step 3 at least 4.5:1;
  4. step contrast against land is strictly increasing 1, 2, 3.

  These floors are below WCAG's 3:1 for graphical objects because three steps of one hue cannot all be 3:1 from grey land and from each other; the legend text and the lists are the text equivalent. Hand measurement of the D1 ramp: about 2.1, 3.8 and 8.1 against land; 1.9 and 2.2 between neighbours; 2.6 and 10.3 against white. If the implementer's own measurement of D1 fails a floor, the spec is wrong and it is an escalation, not a licence to change a step silently.

## Non-goals
The reviewer enforces each as a defect if present.
- **No contract, schema or route change.** Nothing in `packages/contracts/**`, `migrations/**`, `db/schema.sql`, `apps/web/app/api/**`, `apps/web/lib/placesStore.ts`, `apps/web/lib/giftSurfaceRegistry.ts`, `apps/web/scripts/gifts-surface-check.mjs`, `apps/web/app/globals.css`, `Sidebar.tsx`. No new hex in `packages/contracts/places.ts`.
- **No change to the 110m geometry or the map modules** (`mapWorld.ts`, `mapUs.ts`, `geometry.ts`, `projection.ts`), no higher-resolution outlines, no fill for countries that have no outline (they stay pin-only in both views).
- **No park fill, no tooltip, popover or hover/click behaviour on a region, no hiding of pins where a region is filled.**
- **No change to visits, counts, `PIN_PALETTE`, `PLACE_MAP_LAND_FILL`, `PLACE_MAP_PAGE_BACKGROUND`, member order, or the bucket lists.** The lists do not filter by `who`.
- **No client-side counting.** `k`, `n`, the step and the legend text are computed in `lib/places` from the server payload. No `.reduce(`, `.length` figure or visits `.filter(` enters `components/Places*.tsx`.
- **No new field element, no new route, no new request, no client fetch, no `localStorage` for focus.** Focus lives only in the URL.
- **No geometry in a client bundle.** `PlacesMap` stays a server component and the only importer of `mapWorld`/`mapUs`; `lib/places/fill.ts` imports neither (PL1-UI7 stays green).
- **No edit to existing tests** (`placesMap.test.ts`, `placesUi.test.ts`, `app/api/v1/places/places.test.ts`); they must pass unchanged. New cases go in new files.
- **No pin-colour change in Everyone view and no change to pin size, ring, layout or order.**
- **No "Everyone" button or other new control.** Returning to Everyone is a second tap on the focused chip.
- **No ledger, trip or loyalty read; no outbound request.**

## Contracts touched
None. No `db/schema.sql`, no migration, nothing under `packages/contracts/`, no gift-surface registry change (the page and its registration are unchanged; no route is added). The ramp, `fillStep`, `resolveWho` and the legend text are page-internal modules under `apps/web/lib/places/`. If the implementer finds the work cannot be done without touching contracts, that is an escalation to the orchestrator, not a licence.

## Conventions this task must honor
- **Sign / Rounding:** not applicable. No amount, coordinate or percentage is read or computed by the new code. Counts `k` and `n` are integers.
- **Landscape + exclusions:** not applicable. The page reads no `transactions`, `accounts`, `budget_*`, `trips*` or `loyalty_*` row; `hidden` and `exclude_from_budget` do not exist for this data.
- **Null semantics:** `who` null means Everyone, never an error and never a zero-member focus. A region nobody visited is step `0` (land grey), never "step 0 of a ramp" in the legend. No visits at all means no legend, no filled region, no pins: not a legend with a zero. A focused member with no visits gives an all-grey map with no pins and no legend (that is true, not an error).
- **Ordering:** `fillStep` does not depend on member order or visit order. Pin order stays by member id ascending (PL1 S8).
- **Time:** no wall clock in any new line.
- **Fields and touch:** every field keeps `text-base sm:text-sm`; the swatch hit box and the chip link are at least 44 px tall below `sm`; no sideways scroll at 390 px for any combination of `map`, `bucket` and `who`.
- **Colour:** fills are Tailwind classes (ramp) or a palette hex from the contracts module (focus). No other literal hex in `components/Places*.tsx` or `app/places/page.tsx`. UI starts from `.claude/skills/uiux-promax/SKILL.md` (card shell, `text-xs text-gray-400` helper text, existing chip styling).
- **Seams stay literal:** the existing UI tests match exact markup (`<div data-map="world" role="img" aria-label="…"`, the pin `<span data-pin="" data-member=… style=… class=…>`, `<span aria-hidden="true" class="…">2 · 1 · 0</span><span data-counts="4" class="sr-only">…`, the tab `data-map-link="us" aria-current="page"` … `href="/places?map=us&amp;bucket=parks"`). Preserve attribute order and adjacency; add new attributes after the existing ones.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | `npx tsc --noEmit --incremental false -p apps/web` exits 0 on HEAD | **yes** | n/a | command #1 on a clean tree | filled at G0 |
| T2 | Postgres on the default local socket, able to create databases (for the harness only) | **yes** | existing local install | `psql -d postgres -Atc "select 1"` prints `1` | filled at G0 |
| T3 | Google Chrome for the DOM harness | **yes** | existing | `test -x "${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"; echo "exit=$?"` prints `exit=0` | filled at G0 |
| T4 | No stale dev cache and no iCloud-evicted files | **yes** | `rm -rf apps/web/.next/dev` before #11 and #12 | `find apps/web packages/contracts -flags +dataless -not -path '*/node_modules/*' -not -path '*/.next/*' 2>/dev/null \| wc -l` prints `0` | filled at G0 |
| T5 | New module `apps/web/lib/places/fill.ts` exporting at least `FILL_RAMP`, `fillStep`, `regionFills`, `legendFor` (names are the contract between the code and the new tests; the implementer may add more) | **yes** | implementer creates | `test -f apps/web/lib/places/fill.ts` | implementer creates |
| T6 | `resolveWho` exported from `apps/web/lib/places/params.ts`; `placesHref` accepts `who` | **yes** | implementer edits | `grep -c "export function resolveWho" apps/web/lib/places/params.ts` prints `1` | implementer |
| T7 | Two new test files: `apps/web/lib/places/placesFill.test.ts` (pure, `PL1a-U1`..`U8`) and `apps/web/lib/placesFillUi.test.ts` (static render and source scan, `PL1a-W1`..`W8`, mocks `next/navigation` as `placesUi.test.ts` does) | **yes** | implementer creates | `test -f` on each | implementer |
| T8 | A scratch copy of `apps/web/scripts/screenshots.mjs` OUTSIDE the repo: database name changed from `b8_screens` to `b8_pl1a_throwaway`, output directory a scratch directory, pages and assertions replaced by H1..H13 below. It seeds its own `ZQPL1A` rows, never reads `DATABASE_URL` from the environment, never writes to `docs/screenshots`. Same approach as the PL1 harness (`plan/tasks/PL1-visited-places/EVIDENCE.md`, T7) | **yes, implementer creates** | copy, edit, record the path in EVIDENCE.md | `git status --porcelain docs/` is empty after the run | implementer |
| T9 | Live Plaid, Anthropic, IMAP, wall clock, the dev or production database, any network host | **NO** | n/a | n/a | n/a |

No integration tier (route-handler test against a throwaway DB) is needed: the task adds no route, no query and no store function, and it reads the payload `loadPlaces` already returns. The one database-dependent claim, "the real page, fed real rows, renders these fills", is covered by the harness against `b8_pl1a_throwaway`. Adding an integration file would only re-test PL1's store.

## Acceptance commands
All run from the repo root `/Users/andreianpilogov/Documents/b8/app`. In table cells `\|` is the Markdown escape of a plain `|`; type it as `|` in the shell. "Pass" means the shown exit code and no failed test.

| # | Command | Expected |
|---|---|---|
| 1 | `npx tsc --noEmit --incremental false -p apps/web; echo "exit=$?"` | `exit=0`, no other output |
| 2 | `npx eslint apps/web/app/places/page.tsx apps/web/components/PlacesMap.tsx apps/web/components/PlacesMembers.tsx apps/web/components/PlacesTabs.tsx apps/web/lib/places/params.ts apps/web/lib/places/pins.ts apps/web/lib/places/fill.ts apps/web/lib/places/placesFill.test.ts apps/web/lib/placesFillUi.test.ts; echo "exit=$?"` (plus any other file the diff touches) | `exit=0`, 0 errors, warnings no higher than on HEAD for files that exist on HEAD |
| 3 | `(cd apps/web && npx vitest run lib/places/placesFill.test.ts; echo "exit=$?")` | `exit=0`; `Tests  8 passed (8)`; titles contain `PL1a-U1` to `PL1a-U8` |
| 4 | `(cd apps/web && npx vitest run lib/placesFillUi.test.ts; echo "exit=$?")` | `exit=0`; `Tests  8 passed (8)`; titles contain `PL1a-W1` to `PL1a-W8` |
| 5 | `(cd apps/web && npx vitest run lib/places/placesMap.test.ts lib/placesUi.test.ts; echo "exit=$?")` | `exit=0`; the same pass counts as on HEAD (record both numbers in EVIDENCE.md); neither file in `git diff --stat HEAD` |
| 6 | `(cd apps/web && npx vitest run; echo "exit=$?")` | `exit=0`, no failed file. Known and not this task's: `yearEndMoves.test.ts` fails on the 1st of a month; under load some source-scan files time out once, re-run that file alone and record both runs |
| 7 | `git diff --stat HEAD -- packages migrations db apps/web/app/api apps/web/lib/placesStore.ts apps/web/lib/giftSurfaceRegistry.ts apps/web/scripts apps/web/app/globals.css apps/web/components/Sidebar.tsx apps/web/lib/places/mapWorld.ts apps/web/lib/places/mapUs.ts apps/web/lib/places/geometry.ts apps/web/lib/places/projection.ts apps/web/lib/places/placesMap.test.ts apps/web/lib/placesUi.test.ts` | empty output |
| 8 | Changed-file allowlist: `git status --porcelain \| awk '{print $NF}' \| grep -vE '^(plan/\|apps/web/app/places/page\.tsx$\|apps/web/components/Places(Map\|Members\|Tabs)\.tsx$\|apps/web/lib/places/(params\|pins\|fill\|placesFill\.test)\.ts$\|apps/web/lib/placesFillUi\.test\.ts$)'; echo "grep-exit=$?"` | prints nothing, then `grep-exit=1`. `plan/QUEUE.md` is already modified on HEAD's tree and is allowed by the `plan/` prefix |
| 9 | No new literal hex and no slate class outside the ramp, in the components and page: `git diff HEAD -- apps/web/components apps/web/app/places \| grep -E '^\+' \| grep -vE '^\+\+\+' \| grep -E '#[0-9a-fA-F]{6}\b\|fill-slate-\|bg-slate-'; echo "grep-exit=$?"` | prints nothing, then `grep-exit=1` (the ramp classes and hexes live only in `lib/places/fill.ts`; the components import them) |
| 10 | No ledger, no outbound request, no geometry in the new module, no clock: `grep -nE "mapWorld\|mapUs\|d3-geo\|topojson\|https?://\|new Date\(\|Date\.now\(" apps/web/lib/places/fill.ts; echo "grep-exit=$?"; git diff HEAD -- apps/web/components apps/web/app/places apps/web/lib/places/params.ts apps/web/lib/places/pins.ts \| grep -E '^\+' \| grep -E "fetch\(\|new Date\(\|Date\.now\(\|useEffect\|localStorage\|'use client'"; echo "grep-exit=$?"` | `grep-exit=1` then `grep-exit=1` (no added `'use client'`: `PlacesMap` stays a server component and `PlacesTabs` stays without one; `PlacesMembers` already has it and the line is not added) |
| 11 | `rm -rf apps/web/.next/dev; npm run build; echo "exit=$?"` | `exit=0`, `/places` in the route list |
| 12 | `rm -rf apps/web/.next/dev; node <scratch harness path from T8>; echo "exit=$?"` | `exit=0`, last two lines `PLACES-FILL OK desktop` and `PLACES-FILL OK phone`; PNGs at 1440 and 390 px (`sips -g pixelWidth` reports 1440 and 390); evidence only beyond the DOM assertions H1..H13 |
| 13 | `git status --porcelain docs/; echo "exit=$?"` after #12 | prints nothing (the harness wrote nothing to `docs/screenshots`) |
| 14 | Public-repo figure check on changed files: `git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs)$' \| xargs grep -nE '[0-9]{1,3}(,[0-9]{3})+\|\$[0-9]+[.,][0-9]'; echo "grep-exit=$?"` | prints nothing, then `grep-exit=1` |

### The tests
All fixtures fabricated. Member ids in unit tests are bare integers; names `ZQPL1A …`.

**`apps/web/lib/places/placesFill.test.ts` (pure; new)**

| Test id | What it asserts |
|---|---|
| PL1a-U1 | `fillStep(k, n)` equals the full D2 table for `n` 1 to 5 and `k` 1 to `n`. It returns `0` for `(0,3)`, `(4,3)`, `(1,0)`, `(0,0)`, `(-1,3)`, `(1.5,3)`, `(NaN,3)`, `(1,NaN)`. `(1,1)` is `3`, never `1`. Result does not change with the order of anything (it takes two numbers). |
| PL1a-U2 | `resolveWho(params, [3, 5, 8])`: `{who:'5'}` gives `5`; `{who:'8'}` gives `8`. Each of these gives `null`: `undefined` params, `{}`, `{who:''}`, `{who:'abc'}`, `{who:'0'}`, `{who:'-5'}`, `{who:'05'}`, `{who:'5.0'}`, `{who:' 5'}`, `{who:'5 '}`, `{who:'1e1'}`, `{who:'4'}` (well-formed, not a member), `{who:'99999999999'}`, `{who:['5']}`, `{who:['5','8']}`, `{who: undefined}`. With `memberIds = []` every input gives `null`. The function never throws on any of them. `resolvePlacesParams` still `toEqual`s `{map, bucket, kind}` with no `who` key for `{map:'us', who:'5'}`. |
| PL1a-U3 | `placesHref({map:'us', bucket:'parks'})` equals `/places?map=us&bucket=parks` (byte for byte, as on HEAD); with `who: null` the same; with `who: 3` equals `/places?map=us&bucket=parks&who=3`; `who` is always last. |
| PL1a-U4 | Legibility floor (D10) with the test's OWN contrast function (self-check: black on white is 21 within 1e-6; a colour on itself is 1). Asserts floors 1 to 4 over `FILL_RAMP` hexes against `PLACE_MAP_LAND_FILL` and `PLACE_MAP_PAGE_BACKGROUND`. Negative control inside the test: `#e2e8f0` (slate-200) against the land fill is below 1.8, and the same checking function reports it as a failure, so the checker is not vacuous. |
| PL1a-U5 | Ramp integrity: exactly 3 steps, steps 1, 2, 3 in order, classes are exactly `fill-slate-400`, `fill-slate-500`, `fill-slate-700` and `bg-slate-400`, `bg-slate-500`, `bg-slate-700` as literal strings present in the source text of `fill.ts` (read the file; a class built by template or concatenation fails). Every ramp hex differs from every `PIN_PALETTE` fill by CIE76 ΔE of at least 15 (own Lab function with self-check ΔE(x,x) = 0), so no member's colour reads as a ramp step. No ramp hex equals `PLACE_MAP_LAND_FILL` or a palette hex. |
| PL1a-U6 | `regionFills(visits, memberIds, view, who)` (the module's pure region computation): with members `[1,2,3]` and visits `FR` by 1, 2, 3; `DE` by 1, 2; `JP` by 3; `ES` by 2; a duplicate row for member 1 at `DE`; a park `yose` by 1 and 2; a state `CA` by 1; a country visit by member `99` (not a member): World view gives `FR` step 3 (`k` 3), `DE` step 2 (`k` 2, the duplicate counted once), `JP` 1, `ES` 1, and no entry for `AU` (unvisited), `yose`, `CA`, or any code from member 99 alone. US view gives only `CA` step 1 and nothing for any country or the park. Focus on member 2, World: `FR`, `DE`, `ES` are `member`; `JP` is not an entry. Focus on a member with no visits gives no entries. A visit of an unknown kind or an orphan code with no outline (`ZZ`) never throws and never yields an entry that the geometry lacks (the module is given codes only; the component draws outlines it has). |
| PL1a-U7 | `legendFor(n)` returns exactly the D3 labels: `n=1` `['all 1']`; `n=2` `['1','all 2']`; `n=3` `['1','2','all 3']`; `n=4` `['1','2 to 3','all 4']`; `n=5` `['1','2 to 4','all 5']`; `n=0` returns no steps. Each entry names its step number. |
| PL1a-U8 | Focus-view label: `mapLabel('world', members)` and `mapLabel('us', members)` are byte-identical to HEAD's output for the same inputs (use the fixed strings in the test); the focused variant for world is `World map of countries visited. Focused on ZQPL1A Bob. ZQPL1A Bob: 2 of 195 countries.` and for us `US map of states and national parks visited. Focused on ZQPL1A Bob. ZQPL1A Bob: 1 of 51 states, 0 of 63 parks.` for fabricated counts 2 / 1 / 0. |

**`apps/web/lib/placesFillUi.test.ts` (static render of the real components; new)**

Fixture: members ids 4, 9, 12 (`ZQPL1A Alice` blue, `ZQPL1A Bob` orange, `ZQPL1A Cleo` green); visits: `FR` by 4, 9, 12; `DE` by 4, 9; `JP` by 12; `ES` by 9; state `CA` by 4; park `yose` by 4 and 9.

| Test id | What it asserts |
|---|---|
| PL1a-W1 | `PlacesMap view="world"` with no `who` prop: the `<path data-outline="FR">` has `data-visited="3"` `data-fill-step="3"`, class containing `fill-slate-700` and no `fill=` attribute; `DE` step 2 class `fill-slate-500`; `JP` and `ES` step 1 class `fill-slate-400`; `AU` has `data-visited="0"` `data-fill-step="0"` and `fill="#e5e7eb"`; every path has `stroke="#ffffff"`. `data-who="all"` on the map root. The outline set equals the HEAD outline set (no path added or dropped). |
| PL1a-W2 | Everyone pins unchanged: the markup of every `data-pin` span and `data-pin-row` in the `who`-absent render equals the markup from rendering with `who={null}`; the existing `PL1-UI6` regex still matches (this is the same regex string copied into the test, not an edit to PL1's file). Pin count in the World view is 7. |
| PL1a-W3 | Focus on member 9 (`who={9}`), World: `data-who="9"`; `FR`, `DE`, `ES` have `data-fill-step="member"`, `data-visited="1"` and `fill="<orange hex from PIN_PALETTE>"` and no `fill-slate` class; `JP`, `AU` have `data-fill-step="0"` and `fill="#e5e7eb"`; pins are exactly 3, every one `data-member="9"` (none for 4 or 12); the `aria-label` is the focused string of U8 with Bob's counts. No `data-legend` anywhere in the render. |
| PL1a-W4 | Legend: Everyone view, `n = 3` renders `[data-legend]` whose text (tags stripped, whitespace normalised) equals `Members who visited: 1 · 2 · all 3` with three `data-legend-step` items carrying `bg-slate-400`, `bg-slate-500`, `bg-slate-700` in that order. Absent when: no visits; the US view with only country and park visits; the US view with only a park visit; the focus view; zero members. Present in the US view when a state is visited (`CA`: step 1 of 3, because only member 4 went). With only two members the text is `Members who visited: 1 · all 2`. |
| PL1a-W5 | Chips: `PlacesMembers members=… map="us" bucket="states" who={9}` renders for member 9 an `<a data-chip-link="9" … aria-current="true" href="/places?map=us&amp;bucket=states">` (no `who`), and for members 4 and 12 `<a data-chip-link="4" … href="/places?map=us&amp;bucket=states&amp;who=4">` and `…who=12`, neither with `aria-current`. Only the `li` of 9 has `data-focused="true"`. With no `who` prop every chip's href carries its own `who`, none has `aria-current` or `data-focused`. The `PL1-UI4` adjacency regex `<span aria-hidden="true" class="[^"]*">… · … · …</span><span data-counts="` still matches inside the chip. |
| PL1a-W6 | Swatch-only picker: in every chip the single `<select data-colour-select=…>` lies inside the element `data-swatch-hit="<id>"` and not inside the `<a data-chip-link>` (no `<select` between `<a` and `</a>` of any chip, and no `<a` inside the hit element); the select's class contains `text-base sm:text-sm`; the hit element's class has a `min-h-11`-or-larger and `min-w-11`-or-larger token below `sm` (or `h-11`/`w-11`) that the test names; the select's own class no longer contains `-inset-px` over the whole `li`. The count of `<(input\|select\|textarea)` across `components/Places*.tsx` is still 4 (read from source). |
| PL1a-W7 | Tabs carry `who`: `PlacesMapSwitch map="world" bucket="states" who={9}` hrefs are `…?map=world&amp;bucket=states&amp;who=9` and `…?map=us&amp;bucket=states&amp;who=9`; `PlacesBucketTabs map="us" bucket="parks" who={9}` all end in `&amp;who=9`; with no `who` prop the hrefs equal HEAD's (`/places?map=us&amp;bucket=parks` and siblings) and `aria-current="page"` placement is unchanged. |
| PL1a-W8 | Source scan of `app/places/page.tsx` and the components: page contains the literal `resolvePlacesParams(await searchParams)` and `resolveWho(`; page is not `'use client'`; `PlacesMap.tsx` is not `'use client'` and imports `mapWorld` and `mapUs` while `fill.ts` and `PlacesMembers.tsx` and `PlacesTabs.tsx` import neither; no `.reduce(`, no `.filter(` over anything named like visits, no `new Date` in any changed file (comments stripped, as `placesUi.test.ts` does); every `fill-slate-` and `bg-slate-` occurrence in `apps/web` outside tests is in `lib/places/fill.ts`. The scan helper is proven non-vacuous with a fixture string that must be flagged. |

### Harness (acceptance #12)
Scratch copy of `screenshots.mjs` (T8), run once at 1440 px wide and once at 390 px wide with `pointer: coarse` touch emulation, against a fresh database `b8_pl1a_throwaway`. It seeds three `ZQPL1A` members (ids read back from the DB; colours blue, orange, green by the PL1 insert rule) and these visits: countries `FR` by all three; `DE` by members 1 and 2; `JP` by member 3; `ES` by member 2; an orphan `ZZ` (raw SQL) by member 3; states `CA` by all three; `NY` by members 1 and 2; `TX` by member 3; park `yose` by members 1 and 2. It reads colours with `getComputedStyle`. A computed colour is converted to sRGB through a canvas (`fillStyle = computed; fillRect; getImageData`) before comparison, because Tailwind v4 emits slate as `oklch()`; "equals hex" means each channel within 2.

- **H1 precondition (not vacuous).** `FR`, `DE`, `JP`, `ES`, `AU` each have exactly one `[data-outline]` path in the World view; `CA`, `NY`, `TX` and `WA` in the US view.
- **H2 Everyone, World (`/places`).** `data-who="all"`. Computed fill of `FR` equals the ramp step 3 hex, `DE` step 2, `JP` and `ES` step 1, `AU` equals `#e5e7eb`; `data-fill-step` of those paths is `3`, `2`, `1`, `1`, `0`. The count of paths with a non-zero step is exactly 4 (the orphan `ZZ` and every unvisited country fill nothing). Pins: exactly 7 `[data-pin]` (`FR` 3, `DE` 2, `JP` 1, `ES` 1), none `ZZ`.
- **H3 Everyone, US (`/places?map=us`).** `CA` step 3, `NY` step 2, `TX` step 1, `WA` `0`; exactly 3 filled paths; no `FR` path or pin; pins exactly 8 (`CA` 3, `NY` 2, `TX` 1, `yose` 2, the two `yose` pins square); the park fills no path.
- **H4 Legend.** On `/places` and on `/places?map=us` there is exactly one `[data-legend]` whose normalised text is `Members who visited: 1 · 2 · all 3`, positioned below the map root (its bounding top is at or below the map's bottom). The swatches' computed backgrounds equal the three ramp hexes. After deleting every `ZQPL1A` visit in the scratch DB and reloading `/places`: no `[data-legend]`, every path `data-fill-step="0"`, zero `[data-pin]`; the page returns 200. Restore the visits for H5 onward.
- **H5 Focus.** `/places?who=<member 2>`: `data-who` equals that id; `FR`, `DE`, `ES` computed fill equals orange's palette hex, every other path equals `#e5e7eb` (no slate step anywhere: the count of paths whose class contains `fill-slate` is 0); exactly 3 `[data-pin]`, all `data-member` equal to that id; no `[data-legend]`; the map's `aria-label` contains `Focused on ZQPL1A Bob`. `/places?map=us&who=<member 1>`: `CA`, `NY` filled blue, `TX` grey; pins exactly 3 (`CA`, `NY`, `yose`, all member 1); `aria-label` contains `Focused on ZQPL1A Alice`.
- **H6 Bad `who` falls back.** Each of `?who=abc`, `?who=0`, `?who=01`, `?who=-1`, `?who=1.5`, `?who=999999`, `?who=`, `?who=<id>&who=<id>` (two values) returns status 200 and renders exactly what H2 asserts (`data-who="all"`, 4 filled paths, 7 pins, the legend present), and no link on the page (`a[href]`) contains `who=`. A `who` for a member deleted from the scratch DB behaves the same.
- **H7 Chip links.** On `/places?map=us&bucket=states&who=<member 2>`: member 2's chip link `href` is `/places?map=us&bucket=states` and has `aria-current="true"`; members 1 and 3 have `&who=<their id>` and no `aria-current`; the `li` of member 2 alone has `data-focused="true"`. Following member 1's link navigates to a page whose `data-who` is member 1's id; following the (now) focused chip returns `data-who="all"`.
- **H8 `who` is carried.** On `/places?who=<member 2>`: the World/US switch hrefs both end in `&who=<member 2>`; the three bucket tab hrefs end in `&who=<member 2>`. Clicking the US switch lands on `data-map="us"` with `data-who` still member 2. After clicking `National parks`, the URL has `bucket=parks` and `who=<member 2>`.
- **H9 Picker over the swatch only.** At 390 px, for every chip, the `select`'s bounding rect lies inside its `[data-swatch-hit]` rect, is at least 44 px wide and 44 px tall, and its intersection area with the chip link's rect is 0. At 1440 px the select's rect is at most 32 px in each dimension. The chip link is at least 44 px tall at 390 px. Changing a member's colour through the select (as PL1 harness (i) does) still persists and, after the refresh, the map's pins and (in focus view on that member) its region fills take the new colour; a colour held by another member is a `disabled` option.
- **H10 Fields.** At 390 px every `input`, `select`, `textarea` on `/places` has computed `font-size >= 16px`.
- **H11 No sideways scroll.** For `/places`, `/places?map=us`, `/places?who=<m>`, `/places?map=us&who=<m>`, `/places?bucket=parks&who=<m>` and `/places?who=abc`: `document.documentElement.scrollWidth <= window.innerWidth` at 1440 and at 390.
- **H12 No outbound request.** Every request made during H2 to H10 has the page's own origin as host; none contains `tile`.
- **H13 Pins over the darkest step.** At 1440 px, for each pin whose place's region has step 3 (`FR`, `CA`), the pin's computed `box-shadow` or ring is white (`rgb(255, 255, 255)`) and the computed fill of the region under it is the step-3 colour (a pin on the darkest step still carries its white ring).

The harness prints `PLACES-FILL OK desktop` and `PLACES-FILL OK phone` and exits 0 only if every assertion above held; any failed assertion prints its id and exits non-zero. It is a gate, not just evidence.

## Negative controls
| # | Rule | Input that must be rejected or excluded | Asserted by |
|---|---|---|---|
| 1 | A region nobody visited is not filled | `AU` (no visits); the orphan `ZZ`; a country visit by a non-member (id 99) | #3 U6, #4 W1, #12 H2 |
| 2 | Unfocused regions are grey in focus view | `JP` when member 2 is focused (member 3 visited it) | #4 W3, #12 H5 |
| 3 | Other members' pins are not drawn in focus view | member 4's and 12's pins at `FR` when member 9 is focused | #4 W3, #12 H5 |
| 4 | `fillStep` is by share of members, with "all" always darkest | `(1,1)` must not be step 1; `(2,5)` must not be step 3; `k > n` is 0 | #3 U1 |
| 5 | Unknown or malformed `who` is Everyone and is never copied into a link | `abc`, `0`, `01`, `-1`, `1.5`, repeated `who`, a non-member id, a deleted member | #3 U2, #12 H6 |
| 6 | Existing URLs are unchanged without `who` | `placesHref` and tab hrefs on HEAD's output | #3 U3, #4 W7, #5 |
| 7 | Ramp steps are distinguishable from land, from each other, and under the pin ring | slate-200 against land (control), any step failing a floor | #3 U4 |
| 8 | No member colour is a ramp colour | a palette fill within ΔE 15 of a ramp step | #3 U5 |
| 9 | Parks fill nothing | a park-only visit in the US view must not produce a legend or a filled path | #3 U6, #4 W4, #12 H3 |
| 10 | Legend only when it explains something | no visits; US view with only country visits; focus view; zero members | #4 W4, #12 H4 |
| 11 | Focus view does not use the ramp | any `fill-slate` class on a path in focus view | #4 W3, #12 H5 |
| 12 | The picker is the swatch only, never inside the link | `select` inside the chip link; the select's rect reaching the link | #4 W6, #12 H9 |
| 13 | Everyone-view pins are byte-identical | any change to pin markup, count or order | #4 W2, #12 H2 |
| 14 | No contract, schema, route, geometry or global CSS change | any diff in those paths | #7, #8 |
| 15 | Ramp colours are not hex literals scattered in components | a hex or `slate` class added to a component or the page | #9, #4 W8 |
| 16 | Counting stays out of the components | `.reduce(`, visits `.filter(`, `.length` figure | #5 (PL1-UI4 on the new source), #4 W8 |
| 17 | Server component stays server, no geometry elsewhere | `'use client'` on `PlacesMap`/page; geometry import in `fill.ts` or a client file | #10, #4 W8, #5 (PL1-UI7) |
| 18 | No sideways scroll and fields stay 16 px on a phone | `scrollWidth > innerWidth`; computed font under 16 px | #12 H10, H11 |
| 19 | No outbound request | any non-origin host | #12 H12 |
| 20 | Existing PL1 tests are not edited to pass | a diff in `placesMap.test.ts`, `placesUi.test.ts`, `places.test.ts` | #5, #7 |

## Evidence required
- `EVIDENCE.md` in the task directory: output of #1 to #14 with exit codes; the exact pass counts of #3, #4 and #5; the full-run summary of #6; the scratch harness path; both PNG paths (desktop and phone), each shrunk with `sips -Z 900` before viewing, showing the Everyone World view with the legend and the focus view on one member (a 390 px capture of the chip row showing the focused chip).
- One printed table of `fillStep(k, n)` for `n` 1 to 5 as computed by the code, matching D2.
- The measured contrast numbers from PL1a-U4 (land vs each step, adjacent steps, white vs each step) printed once, so the reviewer can see the margins.
- **Mutation log.** Each mutation applied to one file, the named test shown failing, the file restored. A mutation no test catches is a G2 failure.
  - M1: `fillStep` returns `1` for `(1,1)` instead of `3`. Killed by U1, W1 and H2 (when `n = 1`: U1).
  - M2: `resolveWho` accepts a non-member id. Killed by U2, H6.
  - M3: focus view draws everyone's pins. Killed by W3, H5.
  - M4: the ramp's step 2 changed to `slate-300`. Killed by U4 (and U5).
  - M5: the `select` moved back inside the link. Killed by W6, H9.
  - M6: the tabs drop `who`. Killed by W7, H8.
  - M7: a park visit fills a state or country path. Killed by U6, H3.
  - M8: the legend shown in focus view. Killed by W4, H5.
  - M9: ramp class built by template (`fill-slate-${n}`). Killed by U5, H2 (computed fill missing).

## Failure modes to test
- **`fillStep(1, 1)` or a single-member household lands on the light step** (everyone went but it reads "1 of many"): U1.
- **A `k > n` or `k = 0` yields a fill** (an orphan or a deleted member's visits still counted): U1, U6, H2.
- **Two rows for one member and place count twice** (join-style double counting): U6.
- **A visit by a member who is no longer in `members` darkens a region:** U6.
- **`who` numeric parsing**: `01`, `1.0`, ` 2`, `2abc`, `0x2`, `1e1`, an array, a number above int4, a deleted member: U2, H6. A parse like `parseInt` or `Number()` passes `2abc` or ` 2`; U2 has both.
- **A bad `who` is echoed into hrefs** (open redirect-shaped or just sticky junk): U2 negative list, H6 (no `who=` on any link).
- **Everyone-view URLs change** (`&who=` or `who=null` appended): U3, W7.
- **Class built by string concatenation, so Tailwind never generates it and the region stays unfilled while the DOM test passes:** U5 (source scan) and H2 (computed fill must equal the step hex).
- **`fill` attribute left on a stepped path:** CSS class wins, so it is invisible in a screenshot; W1 requires no `fill=` on stepped paths.
- **Focus fill drawn from the ramp, or a stale slate class left on:** W3, H5.
- **Focus view still draws other members' pins, or draws the focused member's pin twice at a shared place:** W3, H5.
- **Far-parks note computed from all visits in focus view:** a US focus on a member who did not visit `npsa`/`viis` must not show it; add to W3's US variant or H5.
- **`aria-label` changes in Everyone view** (existing regex breaks): U8, `PL1-UI6`.
- **The select is still stretched over the whole chip, or inside the anchor** (invalid HTML, tap on the name opens the picker): W6, H9.
- **Swatch hit area under 44 px on the phone, or the select font under 16 px:** H9, H10.
- **Link inside a link, or a button inside the link:** W6.
- **A tap on the focused chip does not return to Everyone** (href still has `who`): W5, H7.
- **`aria-current` on every chip or none:** W5.
- **Legend appears with zero fills, in focus view, or under a map where the fill is a park:** W4, H4.
- **Legend `2 to n-1` off by one at `n = 3` or `n = 4`:** U7.
- **Pins hard to see on the darkest step:** the white ring is retained (H13) and the ring floor holds (U4).
- **Region stroke changes from the page background:** W1.
- **Chip counts use `.length` or `.filter(` over visits in the component:** PL1-UI4 (in #5), W8.
- **Sideways scroll from the legend or the longer chip row at 390 px:** H11.
- **A `'use client'` added to `PlacesMap` so the outlines enter a client bundle:** #10, W8, PL1-UI7.
- **`searchParams` awaited into a variable, so the literal `resolvePlacesParams(await searchParams)` of PL1-UI2 disappears:** #5.
- **The new `PlacesMembers` props are required and PL1's render with `members` alone throws:** #5.

## Rollback
Revert the commit. No migration, no schema change, no stored data, no contract. The `who` parameter disappears from the URL space; old bookmarks (`/places?map=…&bucket=…`) keep working because they never carried it.

## Open questions — defaults taken (orchestrator may override at G0)
1. **Legend visibility when only the other view has visits.** Default: the legend shows only when at least one region is filled in the map view being shown (so the US view with only country visits has no legend). ITEM says "only when there is at least one visit".
2. **Focused chip marker.** Default: `aria-current="true"` plus `data-focused="true"` (ITEM allowed `aria-current` or `aria-pressed`; one is chosen, links do not take `aria-pressed`).
3. **Step 2 label for `n >= 4`.** Default: `2 to <n-1>` (so `n = 4` reads `1 · 2 to 3 · all 4`).
4. **Focus view far-parks note.** Default: computed from the focused member's visits only.
5. **Ramp hexes are reference values.** Tailwind v4 emits oklch; the harness compares within 2 per channel after a canvas conversion. If the orchestrator wants exact equality, the ramp must switch to inline hex fills, which contradicts "Fill colours are Tailwind classes".
6. **Contrast floors** (1.8 vs land, 1.5 adjacent, 2.4 vs white, 4.5 darkest vs white) are lower than WCAG 3:1 for graphics; stated reason in D10. Step 1 vs white is the thin one (hand value about 2.6).

## Amendments
- **A0 (G0, orchestrator, 2026-12-16).** PL1a-W8's last clause ("every `fill-slate-` and `bg-slate-` occurrence in `apps/web` outside tests is in `lib/places/fill.ts`") is false on HEAD: `bg-slate-50/100/900` already appear in `app/layout.tsx`, `net-worth`, `properties`, `accounts/[id]`, `transactions`, `categories/[name]`. Replaced by: every `fill-slate-` occurrence, and every `bg-slate-(400|500|700)` occurrence, in `components/Places*.tsx`, `app/places/**` and `lib/places/**` (tests excluded) is in `lib/places/fill.ts`. Acceptance #9 is unchanged (it reads only added lines in the Places components and page).
- **A0 defaults accepted:** open questions 1 to 6 take the spec's defaults. Orchestrator measured the D1 ramp with its own WCAG function: vs land 2.07 / 3.84 / 8.36; adjacent 1.86 / 2.18; vs white 2.56 / 4.76 / 10.35. Every D10 floor holds.
- **A1 (G2 return, orchestrator, 2026-12-16).** D1's reference hexes were Tailwind v3 slate; this repo runs Tailwind v4 (`node_modules/tailwindcss/theme.css` defines slate-400/500/700 in oklch). Reference hexes become what Chrome paints for the v4 classes: step 1 `#90a1b9`, step 2 `#62748e`, step 3 `#314158`. Classes unchanged. D10 floors re-measured on these by the implementer (vs land 2.12 / 3.85 / 8.37; adjacent 1.81 / 2.17; vs white 2.63 / 4.76 / 10.36); U4 and U5 must pass on them. H6's "no `a[href]` contains `who=`" contradicts D6 (Everyone-view chips link to their own `who`); H6 now reads: only `[data-chip-link]` hrefs contain `who=`, each ending in `&who=<its own data-chip-link id>`, and the rejected value never appears in any href. Implementer deviations 1–5 of the first G2 report (`visitsOfKind` moved into `fill.ts`, `pins.ts` untouched with `focusMapLabel` in `fill.ts`, legend text `text-gray-500`, new chip helper sentence, `resolveWho` via `PlaceIdSchema`) accepted.
