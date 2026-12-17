# PL1a-places-fill — Evidence

**Implementer:** one agent, Light tier (BUILD.md A8). The work is in the main working tree on `main`. Nothing is committed or pushed.
**Spec:** `SPEC.md` FROZEN, with amendments A0 and A1. A1 came from the first G2 return: the D1 reference hexes changed to the Tailwind v4 values, the H6 rewording was accepted, and deviations 1 to 5 were accepted.
**Date:** 2026-12-16. All data is fabricated: harness members are `ZQPL1A Alice/Bob/Cleo`, and unit fixtures use bare ids. No money appears anywhere.

## Changed files

| File | Change |
|---|---|
| `apps/web/lib/places/fill.ts` (new) | `FILL_RAMP`, `fillStep`, `regionFills`, `legendFor`, `LEGEND_PREFIX`, `visitsShown`, `visitsOfKind`, `focusMapLabel`, `mapFill` |
| `apps/web/lib/places/params.ts` | `resolveWho` (uses the contracts `PlaceIdSchema` and checks membership); `placesHref` takes an optional `who`, which always goes last |
| `apps/web/components/PlacesMap.tsx` | ramp class or focus hex on each outline, `data-who`, `data-visited`, `data-fill-step`, the legend, and focus-only pins and far-parks note |
| `apps/web/components/PlacesMembers.tsx` | the chip name and counts become a `next/link` that toggles focus; the colour `select` sits over the swatch's own hit box (44 px below `sm`, 24 px from `sm`) as a sibling of the link; optional `map`, `bucket` and `who` props |
| `apps/web/components/PlacesTabs.tsx` | the World/US switch and the bucket tabs carry `who` |
| `apps/web/app/places/page.tsx` | `resolveWho(await searchParams, memberIds)` after the load; `who` is passed down; the list's visits come from `visitsOfKind` |
| `apps/web/lib/places/placesFill.test.ts` (new) | PL1a-U1 to U8 |
| `apps/web/lib/placesFillUi.test.ts` (new) | PL1a-W1 to W8 |

`pins.ts` is unchanged (deviation 2). The existing tests `placesMap.test.ts`, `placesUi.test.ts` and `places.test.ts` are unchanged (see #5 and #7). `plan/QUEUE.md` was already modified before this task, and I did not touch it.

## Amendment A1 and the deviations

- **A1, the ramp reference hexes.** D1's hexes `#94a3b8`, `#64748b` and `#334155` are Tailwind v3 slate. This repo runs Tailwind v4, and `node_modules/tailwindcss/theme.css` defines slate-400/500/700 in oklch. Chrome paints them as `#90a1b9`, `#62748e` and `#314158`. That was measured by the harness's canvas conversion, and an independent OKLab conversion gave the same values. With D1's hexes, the first harness run failed 26 ramp-colour checks (`PLACES-FILL FAIL 26`), and every other check passed. I stopped and reported. The orchestrator chose option (a): `FILL_RAMP.hex` and the harness constants are now the v4 values, and the classes are unchanged. The `fill.ts` header comment records why.
- **A1, H6.** As written, H6 required that no link contain `who=`. That contradicts D6, because in Everyone view every chip links to its own `who`. The harness now checks the amended H6: only `[data-chip-link]` hrefs contain `who=`, each ends in `&who=<its own id>`, there are exactly 3 of them, and the rejected value is in no href.
- **Deviation 1 (accepted).** The page's `data.visits.filter(...)` moved into `visitsOfKind()` in `fill.ts`. Otherwise W8 ("no `.filter(` over anything named like visits in any changed file") would flag PL1's existing line. The behaviour is identical.
- **Deviation 2 (accepted).** `pins.ts` is untouched, because its `farParksVisited` uses `visits.filter` and editing the file would trip W8. The focused label is `focusMapLabel()` in `fill.ts`. It reuses `mapLabel` for the one member, so the title and counts wording stay in one place.
- **Deviation 3 (accepted).** The legend text uses `text-xs text-gray-500`, not the helper colour `text-gray-400`. The legend carries meaning, and gray-400 on white is about 2.5:1. Both are gray, so the row does not mix hues.
- **Deviation 4 (accepted).** The chip helper sentence now reads "Tap a name to show only their places, and the dot to change its colour." PL1's sentence ("Tap a name to change its pin colour") would be false after D7.
- **Deviation 5 (accepted).** `resolveWho` validates with the contracts `PlaceIdSchema`, which has the same regex as D4 plus the int4 ceiling, instead of a second local regex.
- **Comment only, after the mutation run.** The header of `PlacesMembers.tsx` says three chips wrap to at most two lines at 390 px. That is no longer always true: with the 44 px swatch target and the `ZQPL1A` names, the phone screenshot shows one chip per line. I added a sentence saying so. The final acceptance run below was taken after this edit. The map is still on the first screen of the phone.

## Pass counts

- #3: `Tests  8 passed (8)`, PL1a-U1 to U8.
- #4: `Tests  8 passed (8)`, PL1a-W1 to W8.
- #5: `Tests  20 passed (20)` on HEAD before any change, and the same after. Both files are absent from `git diff --stat HEAD`.
- #6: `Test Files  160 passed (160)` / `Tests  1778 passed (1778)` / `exit=0`. That is PL1's 158 files plus the 2 new ones, with no failure and no timeout. The `yearEndMoves` caveat does not apply, because today is the 16th.
- #12: 173 `ok` lines, 0 `FAIL`, then `PLACES-FILL OK desktop` / `PLACES-FILL OK phone` / `exit=0`.

## fillStep(k, n), as computed by the code (printed by PL1a-U1)

```
PL1a-U1 fillStep(k, n)
n | k=1 k=2 k=3 k=4 k=5
1 |   3
2 |   1   3
3 |   1   2   3
4 |   1   2   2   3
5 |   1   2   2   2   3
```

This matches D2.

## Measured contrast (PL1a-U4, the test's own WCAG function, A1 hexes)

```
PL1a-U4 measured contrast {"vsLand":[2.12,3.85,8.37],"adjacent":[1.81,2.17],"vsWhite":[2.63,4.76,10.36]}
```

| Floor | Required | Measured | Margin |
|---|---|---|---|
| step vs land (1, 2, 3) | at least 1.8 | 2.12, 3.85, 8.37 | the smallest is 0.32 over the floor |
| adjacent steps (1-2, 2-3) | at least 1.5 | 1.81, 2.17 | the smallest is 0.31 over the floor |
| white vs step (1, 2) | at least 2.4 | 2.63, 4.76 | the smallest is 0.23 over the floor |
| white vs step 3 | at least 4.5 | 10.36 | |
| vs land strictly increasing | yes | yes | |

The smallest CIE76 ΔE from a ramp hex to any pin colour is 36.9, 31.7 and 36.2 for steps 1 to 3 (floor 15; PL1a-U5).

## Harness (acceptance #12)

- Path: `/private/tmp/claude-501/s/722931013312/scratchpad/pl1a/placesFillHarness.mjs`. It is a copy of `apps/web/scripts/screenshots.mjs`, by way of PL1's harness (`plan/tasks/PL1-visited-places/EVIDENCE.md`, T7). The changes are:
  - the database is `b8_pl1a_throwaway`, chosen by name, so `DATABASE_URL` is never read from the environment;
  - the output goes to the scratch `shots/` directory;
  - the server is `next start` over the #11 build, on port 3198;
  - the seed is the SPEC's, plus a fourth member that is created and deleted at once, to give H6 its "deleted member" id;
  - the assertions are H1 to H13. H1 to H8, H11 and H12 run at both widths. H9 runs at both widths, and the colour change runs once at 1440. H10 runs at 390. H13 runs at 1440.
- Computed colours are converted through a canvas and compared within 2 per channel.
- Runner for the full acceptance sequence: `/private/tmp/claude-501/s/722931013312/scratchpad/pl1a/runall.sh`. Transcript: `final2.txt` beside it.
- `git status --porcelain docs/` was empty after the run (#13).
- The scratch database `b8_pl1a_throwaway` was dropped at the end, and `pg_database` shows 0 rows for it.

### Screenshots (full size, plus `-s.png` copies shrunk with `sips -Z 900`)

All are in `/private/tmp/claude-501/s/722931013312/scratchpad/pl1a/final-shots/`:

- `desktop-everyone-world.png`: 1440 px. Everyone, World view, with the legend under the map.
- `desktop-focus-world.png`: 1440 px. Focus on ZQPL1A Bob.
- `phone-everyone-world.png`: 390 px. Everyone, World view.
- `phone-focus-world.png`: 390 px. Focus on Bob.
- `phone-focus-chips.png`: 390 px. The chip row, with Bob's chip outlined as focused.

`sips -g pixelWidth` reports 1440 for the desktop files and 390 for the phone files. I viewed only the shrunk copies of `desktop-everyone-world` and `phone-focus-chips`, from an identical earlier run.

**What I saw:**
- In Everyone view, France, Germany, Spain and Japan are filled in three distinguishable slate steps, with the legend `Members who visited: 1 · 2 · all 3` under the map.
- The focused chip has a dark outline.
- The 110m France outline includes French Guiana, so a small dark shape appears in South America. That comes from the existing geometry and is not this task's.

## Mutation log (runner `scratchpad/pl1a/mutate.py`, output `scratchpad/pl1a/mutations.txt`)

The runner applies each mutation to one file. It runs the named vitest files. Where the SPEC names a harness check, it rebuilds and runs the harness. It then restores the file from a byte copy and checks the sha.

| # | Mutation | Killed by | Not killed by (as SPEC predicted) |
|---|---|---|---|
| M1 | `fillStep(1,1)` returns 1 | **U1** | W1 and H2. Their fixtures have n = 3, so (1,1) never occurs; the SPEC's own "(when n = 1: U1)" notes this |
| M2 | `resolveWho` accepts a non-member id | **U2**, **H6** and H2/H4 on `?who=999999` and `?who=4` (the deleted member), at both widths | |
| M3 | focus view draws everyone's pins | **W3**, **H5** (both widths) | |
| M4 | ramp step 2 becomes slate-300 | **U4**, **U5** (and U7) | |
| M5 | `select` moved back inside the link | **W6**, **H9** (both widths) | |
| M6 | tabs drop `who` | **W7**, **H8** (both widths) | |
| M7 | a park visit fills its primary state | **U6**, **W3**, **W4** | H3. All three members already visited CA, and yose's state is CA, so the state's step does not change. The SPEC expected H3 to kill this |
| M8 | legend shown in focus view | **W3**, **W4**, **H5** (both widths) | |
| M9 | ramp fill classes built by template | **U5** | H2. Tailwind v4 also scans the test files and the plan documents, which contain `'fill-slate-400'` and its siblings as literals, so the class is still generated and the computed fill stays correct. The SPEC expected H2 to kill this. U5 is the real guard, and it holds |

Every mutation is killed by at least one test, so no mutation survives the suite. The rows marked "Not killed by" are where the SPEC's predicted kill list was too broad. I report them as found and did not hide them.

```

### M1 — fillStep returns 1 for (1,1): the k === 1 rule checked before k === n (apps/web/lib/places/fill.ts, sha 50c488f95cd692b5 -> 50b30c92e19a72aa)
vitest lib/places/placesFill.test.ts lib/placesFillUi.test.ts: exit=1
  × PL1a-U1: fillStep is the D2 table for n 1 to 5, darkest when everyone went, and 0 for anything that is not a share 5ms
  Test Files  1 failed | 1 passed (2)
  Tests  1 failed | 15 passed (16)
  FAIL  lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U1: fillStep is the D2 table for n 1 to 5, darkest when everyone went, and 0 for anything that is not a share
  build-exit=0
harness: exit=0
  PLACES-FILL OK desktop
  PLACES-FILL OK phone
restored apps/web/lib/places/fill.ts: sha 50c488f95cd692b5 verified

### M2 — resolveWho accepts any well-formed id, member or not (apps/web/lib/places/params.ts, sha a39be6860ace6f5a -> bb9e85db4a9ba14d)
vitest lib/places/placesFill.test.ts: exit=1
  × PL1a-U2: resolveWho accepts only a single canonical id of a current member; resolvePlacesParams keeps its shape 4ms
  Test Files  1 failed (1)
  Tests  1 failed | 7 passed (8)
  FAIL  lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U2: resolveWho accepts only a single canonical id of a current member; resolvePlacesParams keeps its shape
  build-exit=0
harness: exit=1
  FAIL (H6, A1) desktop /places?who=999999: status 200; only chip links carry who=, each its own id, so the rejected value is in no href — {"status":200,"leaked":["/places?map=world&bucket=countries&who=999999","/places?map=us&bucket=countries&who=999999","/plac
  FAIL (H2) desktop /places?who=999999: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0 — {"FR":{"n":1,"step":"0","visited":"0","cls":"","fill":[229,231,235]},"DE":{"n":1,"step":"0","visited":"0","cls":"","fill":[229,231,235]},"JP":{"n":1,"step":"0","visited":"
  FAIL (H2) desktop /places?who=999999: computed fills equal the ramp hexes and land within 2 per channel — {"FR":[229,231,235],"DE":[229,231,235],"JP":[229,231,235],"ES":[229,231,235],"AU":[229,231,235]}
  FAIL (H2) desktop /places?who=999999: exactly 4 filled paths — 0
  FAIL (H2) desktop /places?who=999999: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ — []
  FAIL (H4) desktop /places?who=999999: legend reads "Members who visited: 1 · 2 · all 3" — null
  FAIL (H6, A1) desktop /places?who=4: status 200; only chip links carry who=, each its own id, so the rejected value is in no href — {"status":200,"leaked":["/places?map=world&bucket=countries&who=4","/places?map=us&bucket=countries&who=4","/places?map=world&bu
  FAIL (H2) desktop /places?who=4: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0 — {"FR":{"n":1,"step":"0","visited":"0","cls":"","fill":[229,231,235]},"DE":{"n":1,"step":"0","visited":"0","cls":"","fill":[229,231,235]},"JP":{"n":1,"step":"0","visited":"0","c
  FAIL (H2) desktop /places?who=4: computed fills equal the ramp hexes and land within 2 per channel — {"FR":[229,231,235],"DE":[229,231,235],"JP":[229,231,235],"ES":[229,231,235],"AU":[229,231,235]}
  FAIL (H2) desktop /places?who=4: exactly 4 filled paths — 0
  FAIL (H2) desktop /places?who=4: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ — []
  FAIL (H4) desktop /places?who=4: legend reads "Members who visited: 1 · 2 · all 3" — null
  … 13 more lines
restored apps/web/lib/places/params.ts: sha a39be6860ace6f5a verified

### M3 — focus view lays out everyone's pins (apps/web/components/PlacesMap.tsx, sha fe874fec0cefafc9 -> 52f23c88704a1aa9)
vitest lib/placesFillUi.test.ts: exit=1
  × PL1a-W3: focus on one member fills only their regions in their colour, draws only their pins, and names them 7ms
  Test Files  1 failed (1)
  Tests  1 failed | 7 passed (8)
  FAIL  lib/placesFillUi.test.ts > places fill UI (PL1a-W1 to W8) > PL1a-W3: focus on one member fills only their regions in their colour, draws only their pins, and names them
  build-exit=0
harness: exit=1
  FAIL (H5) desktop focus pins: exactly 3, all member 2 — ["1 DE","2 DE","2 ES","1 FR","2 FR","3 FR","3 JP"]
  FAIL (H5) desktop /places?map=us&who=1: CA NY blue, TX grey; 3 pins (CA, NY, yose) all member 1; label names Alice — {"fu":{"CA":{"n":1,"step":"member","visited":"1","cls":"","fill":[37,99,235]},"NY":{"n":1,"step":"member","visited":"1","cls":"","fill":[37,99,
  FAIL (H5) phone focus pins: exactly 3, all member 2 — ["1 DE","2 DE","2 ES","1 FR","2 FR","3 FR","3 JP"]
  FAIL (H5) phone /places?map=us&who=1: CA NY blue, TX grey; 3 pins (CA, NY, yose) all member 1; label names Alice — {"fu":{"CA":{"n":1,"step":"member","visited":"1","cls":"","fill":[37,99,235]},"NY":{"n":1,"step":"member","visited":"1","cls":"","fill":[37,99,23
  PLACES-FILL FAIL 4
restored apps/web/components/PlacesMap.tsx: sha fe874fec0cefafc9 verified

### M4 — ramp step 2 changed to slate-300 (apps/web/lib/places/fill.ts, sha 50c488f95cd692b5 -> 7f88f347a65d89ac)
vitest lib/places/placesFill.test.ts: exit=1
  × PL1a-U4: the ramp clears the legibility floor against the land, its neighbours and the white ring 8ms
  × PL1a-U5: three steps of literal slate classes, each far from every pin colour 1ms
  × PL1a-U7: legendFor names the steps that exist for n members 1ms
  Test Files  1 failed (1)
  Tests  3 failed | 5 passed (8)
  FAIL  lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U4: the ramp clears the legibility floor against the land, its neighbours and the white ring
  FAIL  lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U5: three steps of literal slate classes, each far from every pin colour
  FAIL  lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U7: legendFor names the steps that exist for n members
restored apps/web/lib/places/fill.ts: sha 50c488f95cd692b5 verified

### M5 — the select moved back inside the chip link (apps/web/components/PlacesMembers.tsx, sha 809008939025f6da -> 986984e8da27d299)
vitest lib/placesFillUi.test.ts: exit=1
  × PL1a-W6: the colour select sits over the swatch only, beside the link and never inside it 5ms
  Test Files  1 failed (1)
  Tests  1 failed | 7 passed (8)
  FAIL  lib/placesFillUi.test.ts > places fill UI (PL1a-W1 to W8) > PL1a-W6: the colour select sits over the swatch only, beside the link and never inside it
  build-exit=0
harness: exit=1
  FAIL (H9) desktop every select lies inside its swatch hit box, does not touch the link, and is <= 32 px — [{"id":"1","sel":[1440,900],"link":24,"ov":3283.875},{"id":"2","sel":[1440,900],"link":24,"ov":3133.875},{"id":"3","sel":[1440,900],"link":24,"ov":3222}]
  FAIL (H9) phone every select lies inside its swatch hit box, does not touch the link, and is >= 44 px square (link >= 44 px tall) — [{"id":"1","sel":[390,844],"link":44,"ov":5756.4375},{"id":"2","sel":[390,844],"link":44,"ov":5481.4375},{"id":"3","sel":[390,84
  PLACES-FILL FAIL 2
restored apps/web/components/PlacesMembers.tsx: sha 809008939025f6da verified

### M6 — the switch and the tabs drop who (apps/web/components/PlacesTabs.tsx, sha 8d1605e7cb77808c -> cc996819acf57bde)
vitest lib/placesFillUi.test.ts: exit=1
  × PL1a-W7: the World/US switch and the bucket tabs carry who, and are PL1's without it 3ms
  Test Files  1 failed (1)
  Tests  1 failed | 7 passed (8)
  FAIL  lib/placesFillUi.test.ts > places fill UI (PL1a-W1 to W8) > PL1a-W7: the World/US switch and the bucket tabs carry who, and are PL1's without it
  build-exit=0
harness: exit=1
  FAIL (H8) desktop switch and tab hrefs end in &who=2 — {"map":["/places?map=world&bucket=countries","/places?map=us&bucket=countries"],"bucket":["/places?map=world&bucket=countries","/places?map=world&bucket=states","/places?map=world&bucket=parks"]}
  FAIL (H8) desktop clicking US keeps the focus on member 2 — http://127.0.0.1:3198/places?map=us&bucket=countries
  FAIL (H8) desktop clicking National parks keeps who=2 — http://127.0.0.1:3198/places?map=us&bucket=parks
  FAIL (H8) phone switch and tab hrefs end in &who=2 — {"map":["/places?map=world&bucket=countries","/places?map=us&bucket=countries"],"bucket":["/places?map=world&bucket=countries","/places?map=world&bucket=states","/places?map=world&bucket=parks"]}
  FAIL (H8) phone clicking US keeps the focus on member 2 — http://127.0.0.1:3198/places?map=us&bucket=countries
  FAIL (H8) phone clicking National parks keeps who=2 — http://127.0.0.1:3198/places?map=us&bucket=parks
  PLACES-FILL FAIL 6
restored apps/web/components/PlacesTabs.tsx: sha 8d1605e7cb77808c verified

### M7 — a park visit fills its primary state on the US map (apps/web/lib/places/fill.ts, sha 50c488f95cd692b5 -> 9fe0da929d0b1d2a)
vitest lib/places/placesFill.test.ts lib/placesFillUi.test.ts: exit=1
  × PL1a-U6: regionFills counts distinct current members per region, by view, and only the focused member in focus 4ms
  × PL1a-W3: focus on one member fills only their regions in their colour, draws only their pins, and names them 6ms
  × PL1a-W4: the legend names the steps under the map in Everyone view, and only when something on this map is filled 7ms
  Test Files  2 failed (2)
  Tests  3 failed | 13 passed (16)
  FAIL  lib/placesFillUi.test.ts > places fill UI (PL1a-W1 to W8) > PL1a-W3: focus on one member fills only their regions in their colour, draws only their pins, and names them
  FAIL  lib/placesFillUi.test.ts > places fill UI (PL1a-W1 to W8) > PL1a-W4: the legend names the steps under the map in Everyone view, and only when something on this map is filled
  FAIL  lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U6: regionFills counts distinct current members per region, by view, and only the focused member in focus
  build-exit=0
harness: exit=0
  PLACES-FILL OK desktop
  PLACES-FILL OK phone
restored apps/web/lib/places/fill.ts: sha 50c488f95cd692b5 verified

### M8 — the legend shown in focus view (apps/web/lib/places/fill.ts, sha 50c488f95cd692b5 -> 5b14f8c14687193c)
vitest lib/placesFillUi.test.ts: exit=1
  × PL1a-W3: focus on one member fills only their regions in their colour, draws only their pins, and names them 6ms
  × PL1a-W4: the legend names the steps under the map in Everyone view, and only when something on this map is filled 10ms
  Test Files  1 failed (1)
  Tests  2 failed | 6 passed (8)
  FAIL  lib/placesFillUi.test.ts > places fill UI (PL1a-W1 to W8) > PL1a-W3: focus on one member fills only their regions in their colour, draws only their pins, and names them
  FAIL  lib/placesFillUi.test.ts > places fill UI (PL1a-W1 to W8) > PL1a-W4: the legend names the steps under the map in Everyone view, and only when something on this map is filled
  build-exit=0
harness: exit=1
  FAIL (H5) desktop /places?who=2: data-who 2; FR DE ES orange; every other path grey; no slate; no legend; label names Bob — {"who":"2","FR":{"n":1,"step":"member","visited":"1","cls":"","fill":[194,65,12]},"DE":{"n":1,"step":"member","visited":"1","cls":"","fi
  FAIL (H5) phone /places?who=2: data-who 2; FR DE ES orange; every other path grey; no slate; no legend; label names Bob — {"who":"2","FR":{"n":1,"step":"member","visited":"1","cls":"","fill":[194,65,12]},"DE":{"n":1,"step":"member","visited":"1","cls":"","fill
  PLACES-FILL FAIL 2
restored apps/web/lib/places/fill.ts: sha 50c488f95cd692b5 verified

### M9 — ramp fill classes built by template (apps/web/lib/places/fill.ts, sha 50c488f95cd692b5 -> e7ae3226aa28c1c2)
vitest lib/places/placesFill.test.ts: exit=1
  × PL1a-U5: three steps of literal slate classes, each far from every pin colour 6ms
  Test Files  1 failed (1)
  Tests  1 failed | 7 passed (8)
  FAIL  lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U5: three steps of literal slate classes, each far from every pin colour
  build-exit=0
harness: exit=0
  PLACES-FILL OK desktop
  PLACES-FILL OK phone
restored apps/web/lib/places/fill.ts: sha 50c488f95cd692b5 verified
exit=0
```

## Verbose titles and printed values of the two new files

This run was taken before the comment-only edit to `PlacesMembers.tsx`; that edit changes no rendered output.

```
$ (cd apps/web && npx vitest run lib/places/placesFill.test.ts lib/placesFillUi.test.ts --reporter=verbose --silent=false)

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

stdout | lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U1: fillStep is the D2 table for n 1 to 5, darkest when everyone went, and 0 for anything that is not a share
PL1a-U1 fillStep(k, n)
n | k=1 k=2 k=3 k=4 k=5
1 |   3 
2 |   1   3 
3 |   1   2   3 
4 |   1   2   2   3 
5 |   1   2   2   2   3 

stdout | lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U4: the ramp clears the legibility floor against the land, its neighbours and the white ring
PL1a-U4 measured contrast {"vsLand":[2.12,3.85,8.37],"adjacent":[1.81,2.17],"vsWhite":[2.63,4.76,10.36]}

 ✓ lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U1: fillStep is the D2 table for n 1 to 5, darkest when everyone went, and 0 for anything that is not a share 2ms
 ✓ lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U2: resolveWho accepts only a single canonical id of a current member; resolvePlacesParams keeps its shape 2ms
 ✓ lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U3: placesHref is PL1's without who, and carries who last as a decimal integer 0ms
 ✓ lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U4: the ramp clears the legibility floor against the land, its neighbours and the white ring 0ms
 ✓ lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U5: three steps of literal slate classes, each far from every pin colour 1ms
 ✓ lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U6: regionFills counts distinct current members per region, by view, and only the focused member in focus 0ms
 ✓ lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U7: legendFor names the steps that exist for n members 0ms
 ✓ lib/places/placesFill.test.ts > places fill (PL1a-U1 to U8) > PL1a-U8: the Everyone label is PL1's byte for byte; the focused label names the member and gives only their counts 0ms
 ✓ lib/placesFillUi.test.ts > places fill UI (PL1a-W1 to W8) > PL1a-W1: Everyone view fills visited countries from the ramp by class, unvisited land stays grey, every path keeps the white stroke 10ms
 ✓ lib/placesFillUi.test.ts > places fill UI (PL1a-W1 to W8) > PL1a-W2: Everyone-view pins are the same markup with no who and with who null, and PL1's pin seam still matches 14ms
 ✓ lib/placesFillUi.test.ts > places fill UI (PL1a-W1 to W8) > PL1a-W3: focus on one member fills only their regions in their colour, draws only their pins, and names them 6ms
 ✓ lib/placesFillUi.test.ts > places fill UI (PL1a-W1 to W8) > PL1a-W4: the legend names the steps under the map in Everyone view, and only when something on this map is filled 16ms
 ✓ lib/placesFillUi.test.ts > places fill UI (PL1a-W1 to W8) > PL1a-W5: each chip is a link that focuses its member, and the focused chip's link returns to Everyone 5ms
 ✓ lib/placesFillUi.test.ts > places fill UI (PL1a-W1 to W8) > PL1a-W6: the colour select sits over the swatch only, beside the link and never inside it 3ms
 ✓ lib/placesFillUi.test.ts > places fill UI (PL1a-W1 to W8) > PL1a-W7: the World/US switch and the bucket tabs carry who, and are PL1's without it 1ms
 ✓ lib/placesFillUi.test.ts > places fill UI (PL1a-W1 to W8) > PL1a-W8: the places sources keep the server boundary, count nothing in the wrong place, and keep the ramp in one module 2ms

 Test Files  2 passed (2)
      Tests  16 passed (16)
   Start at  17:00:55
   Duration  317ms (transform 45%, import 35%, tests 19%, worker 1%)
```

## Acceptance commands #1 to #14: verbatim transcript (final tree)

Each command was run exactly as written in SPEC, from the repo root, in order, by `runall.sh`. The line before #1 is T4 (dataless files: `0`). T2 (`psql` printed `1`) and T3 (Chrome `exit=0`) were checked before the first build.

| # | Result |
|---|---|
| 1 | `exit=0`, no other output |
| 2 | `exit=0`, 0 errors, 0 warnings. The only line is Next's "Pages directory cannot be found" notice, which HEAD prints too |
| 3 | `Tests  8 passed (8)`, `exit=0` |
| 4 | `Tests  8 passed (8)`, `exit=0` |
| 5 | `Tests  20 passed (20)`, `exit=0`; the diff stat is empty |
| 6 | `160 passed (160)` / `1778 passed (1778)` / `exit=0` |
| 7 | empty |
| 8 | nothing printed, `grep-exit=1` |
| 9 | nothing printed, `grep-exit=1` |
| 10 | `grep-exit=1`, `grep-exit=1` |
| 11 | `exit=0`, `ƒ /places` in the route list |
| 12 | `PLACES-FILL OK desktop` / `PLACES-FILL OK phone` / `exit=0` |
| 13 | nothing printed, `exit=0` |
| 14 | nothing printed, `grep-exit=1` |

```
$ find apps/web packages/contracts -flags +dataless ... | wc -l
       0
===== #1
exit=0
===== #2
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0
===== #3

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  1 passed (1)
      Tests  8 passed (8)
   Start at  17:10:51
   Duration  206ms (import 46%, transform 44%, tests 7%, worker 2%)

exit=0
===== #4

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  1 passed (1)
      Tests  8 passed (8)
   Start at  17:10:51
   Duration  305ms (transform 39%, import 32%, tests 28%, worker 1%)

exit=0
===== #5

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web


 Test Files  2 passed (2)
      Tests  20 passed (20)
   Start at  17:10:52
   Duration  487ms (import 44%, transform 32%, tests 23%, worker 1%)

exit=0
$ git diff --stat HEAD -- apps/web/lib/places/placesMap.test.ts apps/web/lib/placesUi.test.ts
(end)
===== #6

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

(node:34362) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:34362) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time

 Test Files  160 passed (160)
      Tests  1778 passed (1778)
   Start at  17:10:53
   Duration  10.19s (tests 54%, import 31%, transform 13%, worker 1%)

    Isolate  160 workers spawned · ~141ms startup each (spawn + environment, per file)
             at least ~3.08s faster with isolate: false — reuses workers across files instead of one per file

exit=0
===== #7
(end)
===== #8
grep-exit=1
===== #9
grep-exit=1
===== #10
grep-exit=1
grep-exit=1
===== #11

> b8@0.1.0 build
> npm run build -w @b8/web


> @b8/web@0.1.0 build
> next build

▲ Next.js 16.3.0 (Turbopack)
- Environments: .env.local
✓ Running next.config.ts took 71ms

  Creating an optimized production build ...
✓ Compiled successfully in 1328ms
  Running TypeScript ...
  Finished TypeScript in 2.3s ...
  Collecting page data using 7 workers ...
(node:34727) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:34727) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:34732) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:34732) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:34728) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:34728) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
(node:34726) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:34726) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
  Generating static pages using 7 workers (0/51) ...
  Generating static pages using 7 workers (12/51) 
  Generating static pages using 7 workers (25/51) 
  Generating static pages using 7 workers (38/51) 
✓ Generating static pages using 7 workers (51/51) in 154ms
  Finalizing page optimization ...

Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /accounts
├ ƒ /accounts/[id]
├ ƒ /api/v1/accounts
├ ƒ /api/v1/accounts/[id]
├ ƒ /api/v1/accounts/[id]/balance
├ ƒ /api/v1/accounts/[id]/statement
├ ƒ /api/v1/accounts/[id]/statement/transfers
├ ƒ /api/v1/accounts/[id]/valuation
├ ƒ /api/v1/accounts/reconcile
├ ƒ /api/v1/accounts/reorder
├ ƒ /api/v1/agent/proposals/[id]/decide
├ ƒ /api/v1/auth/invitations
├ ƒ /api/v1/auth/login/options
├ ƒ /api/v1/auth/login/verify
├ ƒ /api/v1/auth/logout
├ ƒ /api/v1/auth/me
├ ƒ /api/v1/auth/register/options
├ ƒ /api/v1/auth/register/verify
├ ƒ /api/v1/auth/users/[id]/revoke
├ ƒ /api/v1/budget/settings
├ ƒ /api/v1/budget/unspent
├ ƒ /api/v1/budget/unspent/allocate
├ ƒ /api/v1/budget/unspent/close
├ ƒ /api/v1/cash-counts
├ ƒ /api/v1/cash-transfers
├ ƒ /api/v1/categories
├ ƒ /api/v1/categories/[name]/balance
├ ƒ /api/v1/categories/reorder
├ ƒ /api/v1/chat
├ ƒ /api/v1/gifts
├ ƒ /api/v1/gifts/[id]
├ ƒ /api/v1/gifts/[id]/attach
├ ƒ /api/v1/gifts/[id]/cancel
├ ƒ /api/v1/gifts/[id]/candidates
├ ƒ /api/v1/gifts/[id]/choose
├ ƒ /api/v1/import/csv
├ ƒ /api/v1/loyalty
├ ƒ /api/v1/loyalty/elite-targets/[id]
├ ƒ /api/v1/loyalty/inbox/bookings/[id]
├ ƒ /api/v1/loyalty/inbox/flights/[id]
├ ƒ /api/v1/loyalty/inbox/poll
├ ƒ /api/v1/loyalty/inbox/read
├ ƒ /api/v1/loyalty/inbox/readings/[id]
├ ƒ /api/v1/loyalty/instruments
├ ƒ /api/v1/loyalty/instruments/[id]
├ ƒ /api/v1/loyalty/members
├ ƒ /api/v1/loyalty/members/[id]
├ ƒ /api/v1/loyalty/memberships
├ ƒ /api/v1/loyalty/memberships/[id]
├ ƒ /api/v1/loyalty/memberships/[id]/member-number
├ ƒ /api/v1/loyalty/memberships/[id]/observations
├ ƒ /api/v1/loyalty/memberships/[id]/screenshot
├ ƒ /api/v1/loyalty/memberships/[id]/screenshot/confirm
├ ƒ /api/v1/loyalty/programs
├ ƒ /api/v1/loyalty/programs/[id]
├ ƒ /api/v1/loyalty/programs/[id]/inactivity
├ ƒ /api/v1/loyalty/redemptions/[id]
├ ƒ /api/v1/loyalty/redemptions/[id]/screenshot
├ ƒ /api/v1/loyalty/redemptions/[id]/screenshot/confirm
├ ƒ /api/v1/loyalty/segments
├ ƒ /api/v1/loyalty/stays
├ ƒ /api/v1/loyalty/stays/[id]/charge
├ ƒ /api/v1/loyalty/transfers
├ ƒ /api/v1/loyalty/transfers/[id]
├ ƒ /api/v1/overview
├ ƒ /api/v1/places
├ ƒ /api/v1/places/members/[id]
├ ƒ /api/v1/places/visits/[memberId]/[kind]/[code]
├ ƒ /api/v1/plaid/create-link-token
├ ƒ /api/v1/plaid/exchange-token
├ ƒ /api/v1/properties
├ ƒ /api/v1/properties/[id]
├ ƒ /api/v1/properties/[id]/balance
├ ƒ /api/v1/properties/[id]/tenant-funds
├ ƒ /api/v1/properties/[id]/valuation
├ ƒ /api/v1/properties/[id]/valuation/[valuationId]
├ ƒ /api/v1/push/web
├ ƒ /api/v1/push/web/status
├ ƒ /api/v1/receipts
├ ƒ /api/v1/receipts/[id]
├ ƒ /api/v1/receipts/[id]/candidates
├ ƒ /api/v1/receipts/[id]/image
├ ƒ /api/v1/rules
├ ƒ /api/v1/rules/apply
├ ƒ /api/v1/sync
├ ƒ /api/v1/transactions
├ ƒ /api/v1/transactions/[id]
├ ƒ /api/v1/transactions/[id]/counterparts
├ ƒ /api/v1/transactions/[id]/receipt
├ ƒ /api/v1/transactions/[id]/trip
├ ƒ /api/v1/transactions/bulk
├ ƒ /api/v1/transfers
├ ƒ /api/v1/trips
├ ƒ /api/v1/trips/[id]
├ ƒ /api/v1/trips/[id]/candidates
├ ƒ /api/v1/trips/[id]/dismissals/[transactionId]
├ ƒ /api/v1/trips/[id]/lines
├ ƒ /api/v1/trips/[id]/lines/[lineId]
├ ƒ /api/v1/trips/[id]/suggestions
├ ƒ /api/v1/trips/rollup
├ ○ /apple-icon.png
├ ƒ /budget
├ ƒ /categories
├ ƒ /categories/[name]
├ ƒ /dashboard
├ ƒ /digest
├ ƒ /gifts
├ ƒ /import
├ ○ /insights
├ ○ /login
├ ○ /manifest.webmanifest
├ ƒ /net-worth
├ ○ /offline
├ ƒ /places
├ ƒ /profit-loss
├ ƒ /properties
├ ƒ /properties/[id]
├ ƒ /receipts
├ ƒ /rules
├ ƒ /sandbox
├ ƒ /transactions
├ ƒ /travel
├ ƒ /trips
└ ƒ /trips/[id]


ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
===== #12
seeded members 1,2,3 colours blue,orange,green; deleted member 4
ok   (H1) desktop world has one path each for FR DE JP ES AU
ok   (H2) desktop /places: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) desktop /places: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) desktop /places: exactly 4 filled paths
ok   (H2) desktop /places: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) desktop /places: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H4) desktop legend sits below the map (610 >= 602) and its swatches are the ramp
ok   (H13) desktop FR pins have a white ring over step 3
ok   (H1) desktop us has one path each for CA NY TX WA
ok   (H3) desktop US steps CA 3, NY 2, TX 1, WA 0, fills equal the ramp
ok   (H3) desktop US exactly 3 filled paths, no FR path or pin, 8 pins (CA 3, NY 2, TX 1, yose 2 square)
ok   (H4) desktop /places?map=us legend reads "Members who visited: 1 · 2 · all 3"
ok   (H13) desktop CA pins have a white ring over step 3
ok   (H4) desktop with no visits: status 200, no legend, every path step 0, no pins
ok   (H5) desktop /places?who=2: data-who 2; FR DE ES orange; every other path grey; no slate; no legend; label names Bob
ok   (H5) desktop focus pins: exactly 3, all member 2
ok   (H5) desktop /places?map=us&who=1: CA NY blue, TX grey; 3 pins (CA, NY, yose) all member 1; label names Alice
ok   (H6, A1) desktop /places?who=abc: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) desktop /places?who=abc: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) desktop /places?who=abc: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) desktop /places?who=abc: exactly 4 filled paths
ok   (H2) desktop /places?who=abc: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) desktop /places?who=abc: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H6, A1) desktop /places?who=0: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) desktop /places?who=0: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) desktop /places?who=0: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) desktop /places?who=0: exactly 4 filled paths
ok   (H2) desktop /places?who=0: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) desktop /places?who=0: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H6, A1) desktop /places?who=01: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) desktop /places?who=01: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) desktop /places?who=01: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) desktop /places?who=01: exactly 4 filled paths
ok   (H2) desktop /places?who=01: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) desktop /places?who=01: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H6, A1) desktop /places?who=-1: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) desktop /places?who=-1: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) desktop /places?who=-1: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) desktop /places?who=-1: exactly 4 filled paths
ok   (H2) desktop /places?who=-1: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) desktop /places?who=-1: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H6, A1) desktop /places?who=1.5: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) desktop /places?who=1.5: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) desktop /places?who=1.5: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) desktop /places?who=1.5: exactly 4 filled paths
ok   (H2) desktop /places?who=1.5: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) desktop /places?who=1.5: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H6, A1) desktop /places?who=999999: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) desktop /places?who=999999: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) desktop /places?who=999999: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) desktop /places?who=999999: exactly 4 filled paths
ok   (H2) desktop /places?who=999999: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) desktop /places?who=999999: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H6, A1) desktop /places?who=: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) desktop /places?who=: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) desktop /places?who=: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) desktop /places?who=: exactly 4 filled paths
ok   (H2) desktop /places?who=: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) desktop /places?who=: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H6, A1) desktop /places?who=1&who=2: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) desktop /places?who=1&who=2: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) desktop /places?who=1&who=2: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) desktop /places?who=1&who=2: exactly 4 filled paths
ok   (H2) desktop /places?who=1&who=2: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) desktop /places?who=1&who=2: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H6, A1) desktop /places?who=4: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) desktop /places?who=4: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) desktop /places?who=4: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) desktop /places?who=4: exactly 4 filled paths
ok   (H2) desktop /places?who=4: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) desktop /places?who=4: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H7) desktop chip links: member 2 goes to Everyone with aria-current; 1 and 3 carry their own who; only 2's li is focused
ok   (H7) desktop following member 1's chip focuses member 1
ok   (H7) desktop following the focused chip returns to Everyone
ok   (H8) desktop switch and tab hrefs end in &who=2
ok   (H8) desktop clicking US keeps the focus on member 2
ok   (H8) desktop clicking National parks keeps who=2
ok   (H9) desktop every select lies inside its swatch hit box, does not touch the link, and is <= 32 px
ok   (H11) desktop /places: scrollWidth 1440 <= innerWidth 1440
ok   (H11) desktop /places?map=us: scrollWidth 1440 <= innerWidth 1440
ok   (H11) desktop /places?who=2: scrollWidth 1440 <= innerWidth 1440
ok   (H11) desktop /places?map=us&who=2: scrollWidth 1440 <= innerWidth 1440
ok   (H11) desktop /places?bucket=parks&who=2: scrollWidth 1440 <= innerWidth 1440
ok   (H11) desktop /places?who=abc: scrollWidth 1440 <= innerWidth 1440
ok   (H12) desktop 1084 requests, all to 127.0.0.1:3198; none mentions tile
ok   (H1) phone world has one path each for FR DE JP ES AU
ok   (H2) phone /places: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) phone /places: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) phone /places: exactly 4 filled paths
ok   (H2) phone /places: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) phone /places: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H4) phone legend sits below the map (397 >= 389) and its swatches are the ramp
ok   (H1) phone us has one path each for CA NY TX WA
ok   (H3) phone US steps CA 3, NY 2, TX 1, WA 0, fills equal the ramp
ok   (H3) phone US exactly 3 filled paths, no FR path or pin, 8 pins (CA 3, NY 2, TX 1, yose 2 square)
ok   (H4) phone /places?map=us legend reads "Members who visited: 1 · 2 · all 3"
ok   (H4) phone with no visits: status 200, no legend, every path step 0, no pins
ok   (H5) phone /places?who=2: data-who 2; FR DE ES orange; every other path grey; no slate; no legend; label names Bob
ok   (H5) phone focus pins: exactly 3, all member 2
ok   (H5) phone /places?map=us&who=1: CA NY blue, TX grey; 3 pins (CA, NY, yose) all member 1; label names Alice
ok   (H6, A1) phone /places?who=abc: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) phone /places?who=abc: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) phone /places?who=abc: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) phone /places?who=abc: exactly 4 filled paths
ok   (H2) phone /places?who=abc: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) phone /places?who=abc: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H6, A1) phone /places?who=0: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) phone /places?who=0: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) phone /places?who=0: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) phone /places?who=0: exactly 4 filled paths
ok   (H2) phone /places?who=0: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) phone /places?who=0: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H6, A1) phone /places?who=01: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) phone /places?who=01: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) phone /places?who=01: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) phone /places?who=01: exactly 4 filled paths
ok   (H2) phone /places?who=01: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) phone /places?who=01: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H6, A1) phone /places?who=-1: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) phone /places?who=-1: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) phone /places?who=-1: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) phone /places?who=-1: exactly 4 filled paths
ok   (H2) phone /places?who=-1: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) phone /places?who=-1: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H6, A1) phone /places?who=1.5: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) phone /places?who=1.5: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) phone /places?who=1.5: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) phone /places?who=1.5: exactly 4 filled paths
ok   (H2) phone /places?who=1.5: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) phone /places?who=1.5: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H6, A1) phone /places?who=999999: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) phone /places?who=999999: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) phone /places?who=999999: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) phone /places?who=999999: exactly 4 filled paths
ok   (H2) phone /places?who=999999: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) phone /places?who=999999: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H6, A1) phone /places?who=: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) phone /places?who=: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) phone /places?who=: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) phone /places?who=: exactly 4 filled paths
ok   (H2) phone /places?who=: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) phone /places?who=: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H6, A1) phone /places?who=1&who=2: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) phone /places?who=1&who=2: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) phone /places?who=1&who=2: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) phone /places?who=1&who=2: exactly 4 filled paths
ok   (H2) phone /places?who=1&who=2: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) phone /places?who=1&who=2: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H6, A1) phone /places?who=4: status 200; only chip links carry who=, each its own id, so the rejected value is in no href
ok   (H2) phone /places?who=4: data-who all; steps FR 3, DE 2, JP 1, ES 1, AU 0
ok   (H2) phone /places?who=4: computed fills equal the ramp hexes and land within 2 per channel
ok   (H2) phone /places?who=4: exactly 4 filled paths
ok   (H2) phone /places?who=4: 7 pins (FR 3, DE 2, JP 1, ES 1), none ZZ
ok   (H4) phone /places?who=4: legend reads "Members who visited: 1 · 2 · all 3"
ok   (H7) phone chip links: member 2 goes to Everyone with aria-current; 1 and 3 carry their own who; only 2's li is focused
ok   (H7) phone following member 1's chip focuses member 1
ok   (H7) phone following the focused chip returns to Everyone
ok   (H8) phone switch and tab hrefs end in &who=2
ok   (H8) phone clicking US keeps the focus on member 2
ok   (H8) phone clicking National parks keeps who=2
ok   (H9) phone every select lies inside its swatch hit box, does not touch the link, and is >= 44 px square (link >= 44 px tall)
ok   (H10) phone /places: all 596 fields have font-size >= 16px
ok   (H10) phone /places?map=us&bucket=parks: all 195 fields have font-size >= 16px
ok   (H11) phone /places: scrollWidth 390 <= innerWidth 390
ok   (H11) phone /places?map=us: scrollWidth 390 <= innerWidth 390
ok   (H11) phone /places?who=2: scrollWidth 390 <= innerWidth 390
ok   (H11) phone /places?map=us&who=2: scrollWidth 390 <= innerWidth 390
ok   (H11) phone /places?bucket=parks&who=2: scrollWidth 390 <= innerWidth 390
ok   (H11) phone /places?who=abc: scrollWidth 390 <= innerWidth 390
ok   (H12) phone 537 requests, all to 127.0.0.1:3198; none mentions tile
ok   (H9) member 2's select disables the colours members 1 and 3 hold
ok   (H9) after changing member 2 to violet, the pins and the focused fills follow and it is stored
ok   (H9) the location still carries the focus after the colour change
screenshots in /private/tmp/claude-501/s/722931013312/scratchpad/pl1a/shots
PLACES-FILL OK desktop
PLACES-FILL OK phone
exit=0
===== #13
exit=0
===== #14
grep-exit=1
```
