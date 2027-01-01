# TR1as evidence

Implementer run, 2027-01-01, main tree at `5a0310d` (plus the uncommitted `plan/QUEUE.md` edit and this task folder).

## Prerequisites (T1 to T6), measured before any edit

| # | Measured |
|---|---|
| T1 | `npx tsc --version` → `Version 6.0.3`; `npx eslint --version` → `v10.12.0`; `npx vitest --version` → `vitest/5.0.3 darwin-arm64 node-v26.3.1` |
| T2 | `find apps/web/lib/places apps/web/lib/travel apps/web/components apps/web/app/travel packages/contracts -flags +dataless \| head -1` printed nothing. Wider check over `apps/web packages migrations db` (excluding `.next`, `node_modules`): 0. |
| T3 | NOT clean, and not fixable by this role: `packages/contracts/loyalty 2.ts` and `packages/contracts/loyalty.test 2.ts` exist. Both are gitignored (`.gitignore:59:*[0-9].ts`). Moving them to the scratchpad was refused by the scope guard (`BLOCKED by scope-guard: shell write to the contract surface`), the same block CONTINUITY.md records for the orchestrator since PL2. Nothing under `apps/web` matched. They are outside `apps/web/tsconfig.json`'s program and no acceptance command reads them; the orchestrator may move them under a lease. |
| T4 | `psql`, `createdb`, `dropdb` in `/opt/homebrew/bin`; Chrome executable present; `lsof -i :3199 -i :9339` printed nothing. |
| T5 | `grep -c "app/api/v1/\*\*/\*.test.ts" apps/web/vitest.integration.config.mts` → `1` |
| T6 | `rm -rf apps/web/.next/dev` run before the baseline and again before every build and probe. |

## T7 baselines (unedited tree, HEAD `5a0310d`)

Unit suite, `npm run test -w @b8/web`:

```
 Test Files  221 passed (221)
      Tests  4626 passed (4626)
exit=0
```

(`yearEndMoves.test.ts` did not fail on this run, although today is the 1st of a month.)

Integration, the #8 command on a fresh `b8_tr1as_throwaway` (migrations up, exit 0):

```
 Test Files  2 failed | 17 passed (19)
      Tests  54 failed | 431 passed (485)
exit=1
```

All 54 failures are hold H-TR1ae-a (`Error: \`cookies\` was called outside a request scope`): 32 in
`app/api/v1/travel/travelPage.test.ts` and 22 in `app/api/v1/travel/travelYear.test.ts`. The sorted list of the 54 `FAIL`
lines is kept for the #8 comparison (see "Acceptance #8" below, which diffs the after-run against it).

## P1: hand-derived stop lists for the three fabricated fixtures (written before any code)

Derived from SPEC S1 to S7 by hand. Names are as the legend writes them (`shortTownLabel` for a city, catalog name for a
country, `<name> NP` for a park).

**Western Europe fixture.** Places: country `FR`, country `IT` (both undated). Cities: Paris (FR, 48.86/2.35, visited
2087-06-01), Lyon (FR, 45.76/4.84, visited 2087-06-03), Rome (IT, 41.90/12.50, visited 2087-06-05), all resolved.
- S3: `FR` has resolved cities Paris and Lyon inside it, `IT` has Rome: both removed.
- S4: the dated stops by own date, Paris, Lyon, Rome.
- Expected: **1 Paris, France (1 Jun 2087) · 2 Lyon, France (3 Jun 2087) · 3 Rome, Italy (5 Jun 2087)**. Frame: world
  (not US-kind).

**US fixture.** Places: state `IL` (undated). Cities: Chicago (state IL, 41.88/-87.63, visited 2087-07-01), Denver (state CO,
39.74/-104.99, visited 2087-07-02), Austin (state TX, 30.27/-97.74, visited 2087-07-03), all resolved.
- S3: `IL` holds Chicago: removed.
- Expected: **1 Chicago, IL (1 Jul 2087) · 2 Denver, CO (2 Jul 2087) · 3 Austin, TX (3 Jul 2087)**. Frame: us (every stop
  a city with parentKind state, all three on the lower-48 part of Albers USA).

**World-spanning fixture.** Places: country `FJ` (undated), park `yell` (undated). Cities: Lisbon (country PT, 38.72/-9.14,
visited 2087-05-01), Tokyo (country JP, 35.68/139.69, visited 2087-05-10), both resolved.
- S3: no city lies in FJ; a park is never suppressed.
- S4: dated first (Lisbon, Tokyo), then the undated in list order, places by `compareTripItemPlaces` (country before park).
- Expected: **1 Lisbon, Portugal (1 May 2087) · 2 Tokyo, Japan (10 May 2087) · 3 Fiji · 4 Yellowstone NP**. Frame: world.

**Probe fixture `ZQRM Alpha`** (SPEC "Probe checks"): places `DE`, `FR`, `IT` (undated); cities Zqlyon (FR, 2087-06-01),
Zqparis (FR, 2087-06-03, hidden from the list), Zqghost (DE, unresolved).
- S3: FR holds two resolved cities, removed; Zqghost is unresolved, so it is no stop and DE stays.
- Expected: **1 Zqlyon, France · 2 Zqparis, France · 3 Germany · 4 Italy**; `aria-label` text
  `Route: 1 Zqlyon, 2 Zqparis, 3 Germany, 4 Italy` (SPEC PR-2 names the cities by their bare names there; see the note on
  PR-2 under Deviations if the legend name differs).

## STOPPED (first pass; superseded by amendment A1): the F5 section budget was infeasible under F2 + F4 as first written

SPEC F5 and the dispatch say: if the 60,000-byte section budget proves infeasible, stop and report the measured size; do
not raise it. It is infeasible for the Western Europe fixture with the crop of F2 and the ring filter of F4 as specified.
Work stopped here, before the component, the store read, the page edit, the tests and the probe.

What exists (uncommitted, untested, `tsc` exit 0): `apps/web/lib/travel/routeStops.ts` (S1 to S7) and
`apps/web/lib/places/routeMap.ts` (F1 to F4, D1 to D4), written as the spec reads. The measurement ran them through a
throwaway vitest file (since moved to the session scratchpad, not in the tree). No existing file is edited.

Measured with the spec's fixtures (land path text only; the svg, dots, arcs and legend add roughly 2,000 bytes more):

| Fixture | Frame | viewBox | Outlines (keys) sent | Land bytes | Budget |
|---|---|---|---|---|---|
| Western Europe (Paris, Lyon, Rome) | world | `439.05 41.93 115.2 115.2` (the 115.2 minimum span governs both sides) | 56 of 225 keys, plus `otherLand` | 101,752 | 60,000: OVER |
| US (Chicago, Denver, Austin) | us | `344.14 178.95 345.1 317.01` | 22 of 51 keys | 43,296 | 60,000: within |
| World-spanning (Lisbon, Tokyo, Fiji, Yellowstone NP) | world | `130.58 -19.71 903.35 451.67` | 219 keys | 452,485 | sum of all + 4,000 (482,626 + 4,000): within |

Why Europe is heavy: the minimum span is about 45 degrees of longitude at this scale, so the crop holds most of Europe,
North Africa and the Norwegian, Greek and Croatian coasts at 1:50m. Whole rings whose box touches the crop go out, among
them the main Russia ring (24,103 bytes), Greenland (9,604) and Norway (5,137).

Alternatives measured for the orchestrator's decision (prototype code only, not in the tree), same Europe crop grown by
5 units:
- Clip each ring to the crop (Sutherland-Hodgman) and re-encode in hundredths: 81,208 bytes. Still over.
- Clip, then Ramer-Douglas-Peucker at 0.1 map units (about 0.4 CSS px at the 480 px drawn width): 49,205 bytes. Within.
  At 0.2 units: 33,525; at 0.3 units: 24,782.

Either runtime re-encoding departs from F4 as written ("only rings whose bounding box intersects ... are sent", and RM-7's
expectations about emitted ring text), so it needs a spec amendment, not an implementer's choice. Other levers are a
smaller `ROUTE_MIN_SPAN` (F2) or a raised budget (F5); the page-weight check PR-9 (140,000 bytes with the RSC repeat) would
also fail at today's size, since the section would appear twice at roughly 104,000 bytes.

No acceptance command was run beyond the T1 to T7 prerequisites and `tsc` (exit 0).


## Resumed under A1 (orchestrator, 2027-01-01, GATES.md)

A1 amends F4: each ring whose box meets the viewBox is clipped to the viewBox grown by 5 % of its width on every side
(Sutherland-Hodgman on the unrounded absolute points), simplified with Ramer-Douglas-Peucker at 0.4u, dropped below 3
points, and written as `M`, relative `l` steps and `z`, each number rounded once to 2 decimals. It also fixes the svg
`aria-label` to bare stop names (the legend keeps the S7 labels) and accepts T3 as known. Implemented in
`apps/web/lib/places/routeMap.ts` (`clipBoxOf`, `clipRing`, `simplifyRing`, `ringText`, `ringsInBox`).

### Fixtures: hand-derived (P1) against derived, viewBox, bytes (F5, RM-13)

Measured by rendering `TripRouteMap` with `renderToStaticMarkup` on the same fixtures as P1 (the measuring test was a
scratch file outside the tree; RM-13 asserts the same budgets in `routeMap.test.ts`).

| Fixture | Derived stops (matches P1) | Frame | viewBox | Outlines and rings sent | Section bytes | Budget |
|---|---|---|---|---|---|---|
| Western Europe | 1 Paris, France (1 Jun 2087) · 2 Lyon, France (3 Jun 2087) · 3 Rome, Italy (5 Jun 2087) | world | `439.05 41.93 115.2 115.2` | 56 of 225 keys (+ otherLand), 176 of 1,339 rings | 41,291 | 60,000: within |
| US | 1 Chicago, IL (1 Jul 2087) · 2 Denver, CO (2 Jul 2087) · 3 Austin, TX (3 Jul 2087) | us | `344.14 178.95 345.1 317.01` | 22 of 51 keys, 35 of 264 rings | 22,957 | 60,000: within |
| World-spanning | 1 Lisbon, Portugal (1 May 2087) · 2 Tokyo, Japan (10 May 2087) · 3 Fiji · 4 Yellowstone NP | world | `130.58 -19.71 903.35 451.67` | 183 keys, 501 rings | 66,882 | 482,626 + 4,000: within |

Every derived list equals its P1 hand derivation above.

PR-9 (probe, plain HTTP with the session cookie, `ZQRM Alpha weight`): the page is 146,008 bytes with four stops,
135,429 with two and 47,619 with one (no Route). The Route section alone is 42,213 bytes at four stops and 39,698 at two.
Present vs absent: 98,389 bytes at four stops and 87,810 at two, against the 140,000 budget. The difference is about twice
the section because the RSC payload repeats the server component's markup (PL3).

## Acceptance commands (after all edits, verbatim key output)

**#1** `npx tsc --noEmit --incremental false -p apps/web/tsconfig.json; echo "exit=$?"`
```
exit=0
```

**#2** `npx eslint <the nine files>; echo "exit=$?"` (run in the foreground after the last component edit, about 3 minutes)
```
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0
```
The first line is printed on every run (the App Router meeting `no-html-link-for-pages`), not a problem in these files.
I also linted the two new files that are not on the list, `lib/travel/routePoints.ts` and
`app/api/v1/travel/travelRoute.test.ts`: `eslint-exit=0`.

**#3** `npm run test -w @b8/web -- lib/travel/routeStops.test.ts lib/places/routeMap.test.ts lib/travel/routeMapUi.test.ts; echo "exit=$?"`
```
 Test Files  3 passed (3)
      Tests  38 passed (38)
exit=0
```
The verbose reporter shows every title from RS-1 to RS-16, RM-1 to RM-16 and RU-1 to RU-6 (16 + 16 + 6), none skipped.

**#4** `npm run test -w @b8/web -- lib/placesUi.test.ts lib/placePlansUi.test.ts lib/places lib/travel; echo "exit=$?"`
```
 Test Files  47 passed (47)
      Tests  1079 passed (1079)
exit=0
```
No hold failed here. The map hash pins, `tripItemFormMarkup.test.ts`, `placeDateUi.test.ts` and `travelPageUi.test.ts`
are unedited and pass.

**#5** `npm run test -w @b8/web; echo "exit=$?"`
```
 Test Files  224 passed (224)
      Tests  4664 passed (4664)
exit=0
```
That is the T7 baseline's 4,626 plus the 38 new tests. No timeout, so nothing was rerun.

**#6** geometry and generator diff line count: `0`

**#7** fresh `b8_tr1as_throwaway`, migrations up (`migrate=0`), then the route suite:
```
 Test Files  1 passed (1)
      Tests  6 passed (6)
exit=0
```
The titles are TRI-1 to TRI-6.

**#8** `app/api/v1/travel` + `app/api/v1/trips` on the same database:
```
 Test Files  2 failed | 18 passed (20)
      Tests  54 failed | 437 passed (491)
exit=1
```
The sorted `FAIL` lines of this run were diffed against the T7 baseline's list, and `diff` printed nothing: the same 54
failures (hold H-TR1ae-a, 32 in travelPage.test.ts and 22 in travelYear.test.ts). No new failure, and every file loaded.
The extra test file is `travelRoute.test.ts` (6 passing).

**#9** `0` and `0`. No contract, migration, schema or route file changed (the one new file under `app/api` is a
`.test.ts`). No existing line of the three store files was removed or changed: the C1 read is a new file,
`apps/web/lib/travel/routePoints.ts`.

**#10**
```
apps/web/components/PlacesMap.tsx
apps/web/lib/places/routeMap.ts
apps/web/lib/places/stateShape.ts
```

**#11** `! grep -nE ... routeStops.ts routeMap.ts TripRouteMap.tsx` → exit 0, no line printed.

**#12** `! git diff -U0 HEAD -- apps/web packages/contracts | grep -E ...` → exit 0. `git diff` does not show untracked
files, so the four new test files were grepped directly as well: no `.skip`, `.todo` or `.only` (grep exit 1).

**#13** `rm -rf apps/web/.next/dev && npm run build -w @b8/web; echo "exit=$?"`
```
✓ Compiled successfully in 2.6s
├ ƒ /travel/[id]
exit=0
```

**#14** `rm -rf apps/web/.next/dev && node plan/tasks/TR1as-trip-route-map/probe.mjs; echo "exit=$?"` (with
`TR1AS_SHOTS` set to a scratchpad directory outside the repo; `<shots>` below stands for it)
```
PROBE http PR-9 weight {"status":[200,200,200],"bytes":{"four":146008,"two":135429,"one":47619},"section":{"four":42213,"two":39698},"diff":{"four":98389,"two":87810},"oneHasRoute":false}
PROBE http PR-11 raw {"farOutlines":0,"mapWorld":false,"otherLandName":false}
PROBE desktop PR-1/PR-2 Alpha {"n":1,"frame":"world","heading":"ROUTE","label":"Route: 1 Zqlyon, 2 Zqparis, 3 Germany, 4 Italy","viewBox":"439.05 37.01 115.2 115.2","dots":4,"arcs":3,"dirs":3}
PROBE desktop PR-1 order {"afterPlaces":true,"fareOrExpensesAfter":true,"fareBefore":false}
PROBE desktop PR-1 legend ["1 1 🇫🇷 Zqlyon, France 1 Jun 2087","2 2 🇫🇷 Zqparis, France 3 Jun 2087","3 3 🇩🇪 Germany","4 4 🇮🇹 Italy"]
PROBE desktop PR-4/PR-5 geometry {"dot":23.9,"svg":480,"iw":1440,"sw":1440,"legendRight":1182}
PROBE desktop PR-12 shot alpha-route "<shots>/desktop-alpha-route.png"
PROBE desktop PR-6 Bravo {"section":null,"routeText":false}
PROBE desktop PR-7 Charlie {"n":1,"frame":"us","heading":"ROUTE","label":"Route: 1 Zqchi, 2 Zqden","viewBox":"344.14 150.73 345.1 172.55","dots":2,"arcs":1,"dirs":1,"legend":["1 1 🇺🇸 Zqchi, IL 1 Jul 2087","2 2 🇺🇸 Zqden, CO 2 Jul 2087"]}
PROBE desktop PR-8 Delta {"n":1,"frame":"world","heading":"ROUTE","label":"Route: 1 Zqtokyo, 2 Zqlisbon","viewBox":"406.58 10.27 453.6 226.8","dots":2,"arcs":1,"dirs":1}
PROBE desktop PR-10 Italy removed {"legend":["1 1 🇫🇷 Zqlyon, France 1 Jun 2087","2 2 🇫🇷 Zqparis, France 3 Jun 2087","3 3 🇩🇪 Germany"],"patches":1,"same":true}
PROBE desktop PR-10 Germany removed {"legend":["1 1 🇫🇷 Zqlyon, France 1 Jun 2087","2 2 🇫🇷 Zqparis, France 3 Jun 2087"],"patches":2,"same":true}
PROBE desktop PR-10 Zqlyon removed {"section":false,"patches":3,"same":true}
PROBE desktop PR-11 requests {"total":148,"foreign":[]}
PROBE desktop OK
PROBE phone PR-1/PR-2 Alpha {"n":1,"frame":"world","heading":"ROUTE","label":"Route: 1 Zqlyon, 2 Zqparis, 3 Germany, 4 Italy","viewBox":"439.05 37.01 115.2 115.2","dots":4,"arcs":3,"dirs":3}
PROBE phone PR-1 order {"afterPlaces":true,"fareOrExpensesAfter":true,"fareBefore":false}
PROBE phone PR-1 legend ["1 1 🇫🇷 Zqlyon, France 1 Jun 2087","2 2 🇫🇷 Zqparis, France 3 Jun 2087","3 3 🇩🇪 Germany","4 4 🇮🇹 Italy"]
PROBE phone PR-4/PR-5 geometry {"dot":17.8,"svg":358,"iw":390,"sw":390,"legendRight":374}
PROBE phone PR-12 shot alpha-route "<shots>/phone-alpha-route.png"
PROBE phone PR-6 Bravo {"section":null,"routeText":false}
PROBE phone PR-7 Charlie {"n":1,"frame":"us","heading":"ROUTE","label":"Route: 1 Zqchi, 2 Zqden","viewBox":"344.14 150.73 345.1 172.55","dots":2,"arcs":1,"dirs":1,"legend":["1 1 🇺🇸 Zqchi, IL 1 Jul 2087","2 2 🇺🇸 Zqden, CO 2 Jul 2087"]}
PROBE phone PR-8 Delta {"n":1,"frame":"world","heading":"ROUTE","label":"Route: 1 Zqtokyo, 2 Zqlisbon","viewBox":"406.58 10.27 453.6 226.8","dots":2,"arcs":1,"dirs":1}
PROBE phone PR-10 Italy removed {"legend":["1 1 🇫🇷 Zqlyon, France 1 Jun 2087","2 2 🇫🇷 Zqparis, France 3 Jun 2087","3 3 🇩🇪 Germany"],"patches":1,"same":true}
PROBE phone PR-10 Germany removed {"legend":["1 1 🇫🇷 Zqlyon, France 1 Jun 2087","2 2 🇫🇷 Zqparis, France 3 Jun 2087"],"patches":2,"same":true}
PROBE phone PR-10 Zqlyon removed {"section":false,"patches":3,"same":true}
PROBE phone PR-11 requests {"total":147,"foreign":[]}
PROBE phone OK
PNGs in /private/tmp/claude-501/s/194345331665/scratchpad/shots
PROBE OK 43 checks
exit=0
```

Earlier probe runs, for the record:
- Run 1 failed its own PR-11 raw-HTML check. The name `otherLand` reached the RSC payload as a React key, so the land
  paths now use index keys.
- Run 2 passed, but the phone PNG was blank. The app shell scrolls inside a container, so the shot now scrolls the section
  into view and clips in viewport coordinates.
- Run 3, above, passed with both PNGs correct.

The two PNGs were shrunk with `sips -Z 900`. Only the phone one was opened to check it: the Europe crop, four numbered
dots, three arcs with chevrons, and the legend with flags and dates.

## Deviations and notes

- **RM-4 fixtures.** The spec's examples do not reach the whole-frame case. Lisbon + Fiji spans about 470 of the world
  frame's 960 units, and Hawaii + Maine about 650 of the US frame's. The case uses a Samoa town + Fiji (world) and Hilo +
  Eastport + Key West (US, taller than the frame once padded), and asserts that the spec's pairs do not fill the frame.
- **Probe item Delta.** Both towns are undated, so they run in `compareTripCities` order (country JP before PT). The route
  is Zqtokyo then Zqlisbon. PR-8 asserts only the frame, dots and arcs.
- **Legend numbers.** The drawn number in each legend row is `aria-hidden`, because the `<ol>` already announces the
  position. The svg's dots and numbers are hidden too (D5).
- **Palette.** The route is slate-700 (`#334155`, fixed by D1) over `PLACE_MAP_LAND_FILL`. The section's heading and
  legend text follow the trip page's `gray-*`, the palette of every other block on that page.
- **Rollback.** No migration, contract or data change. `git revert` restores the page and the two guard lists.
- T3 is known and accepted by A1. `yearEndMoves.test.ts` passed on both full runs.
