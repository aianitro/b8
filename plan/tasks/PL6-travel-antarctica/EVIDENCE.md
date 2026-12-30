# PL6-travel-antarctica — implementer evidence

## T10 — masked-render literals, measured before any generator or app edit

Measured at `git rev-parse HEAD` = `9d5af315df7a66353b92717289603d9af23f7110`, with the G1 contract edits in the working
tree (AQ already in `PLACE_TERRITORIES`, so the World map's accessible name already read "of 47 territories") and with
`buildPlacesMap.mjs`, `mapWorld.ts` and every app file unchanged.

Step 1 (proof the G1 tree renders the World map as HEAD does except for the label): with only the PL5 label mask
generalised from "of 46" to any count, PL3-W1 passed against its unchanged HEAD literals:

```
      Tests  6 passed (6)
```

Step 2: the PL6 masks added to the PL3-W1 normaliser in `apps/web/lib/places/mapCitiesUi.test.ts` (label mask derived from
`PLACE_TERRITORY_COUNT`; main viewBox height to `H`; each pin `top:clamp(…px, X%, …)` percentage to `T`). The test then
failed only on the old literals and printed:

```
AssertionError: world null: expected '9f710f66cdd93616240487130e92bc99174bc…' to be 'c41dfee01311a01237a381d601b79f2823b95…' // Object.is equality
Received: "9f710f66cdd93616240487130e92bc99174bcf4d6704054e75ecbad316e2f513"
AssertionError: world 9: expected '6d4da8037d96097326b70c43e85be4f143ec2…' to be '48746c77b5363e8d6866050a2cd621bfd804a…' // Object.is equality
Received: "6d4da8037d96097326b70c43e85be4f143ec2254c63ef79e07a6513a8044f7c4"
```

T10 literals: `world null` = `9f710f66cdd93616240487130e92bc99174bcf4d6704054e75ecbad316e2f513`,
`world 9` = `6d4da8037d96097326b70c43e85be4f143ec2254c63ef79e07a6513a8044f7c4`. With them pinned, on the same tree:
`Tests  6 passed (6)`.

`placePlansUi.test.ts` (PL2-UI2) hashes the raw render with no normaliser, so it has no mask to add (SPEC "Existing tests
that change" re-pins its two World literals once). On the G1 tree before the generator change it already failed only on
`world null` (raw render hash `38d185f0084123121b6aa0bde61eeaf4cd8bfe723a8bfbac23501757e7c2a25d`, the label's 46 to 47).

T10 after the change (generator, `mapWorld.ts` and app code all in place): PL3-W1 passes against the same two literals
(`Tests  6 passed (6)` for `mapCitiesUi.test.ts`), and PL6-M10 in `antarcticaMap.test.ts` re-checks them with its own copy
of the normaliser. Nothing outside the named masks (the AQ outline element, the territory count, the viewBox height, the
pin `top` percentages, the path data and the city layer) changed in the World render: no amendment needed for the masks.

## Acceptance commands (run by the implementer, 2026-12-30, on the final tree)

1. `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")`
```
exit=0
```
2. contracts tsc, errors outside tests and `* 2.ts`
```
       0
```
3. `npm run lint; echo "exit=$?"`
```
✖ 5 problems (0 errors, 5 warnings)
exit=0
```
The five warnings are pre-existing, in files this task does not touch (`app/login/page.tsx`, `lib/domain/digest.ts` twice,
`public/sw.js`, `scripts/seed-demo.mjs`).
4. contract tests
```
 Test Files  5 passed (5)
      Tests  593 passed (593)
exit=0
```
5. `grep -c "PL6-C" packages/contracts/placesTerritories.test.ts`
```
6
```
6. `node apps/web/scripts/buildPlacesMap.mjs --check; echo "exit=$?"`
```
buildPlacesMap: city list 3115 records; US records 281 kept, 0 dropped with no derivable state (0 placed on the nearest state within 15 km); territory records 37 kept
buildPlacesMap: territory outlines 36: AI AQ AS AW AX BM BQ CK CW CX EH FK FO GF GG GL GP GU HK IM KY MQ NC NU PF PM PR RE SH SJ TC TW VI WF XK YT
buildPlacesMap: territories pin-only 11: BL CC JE MF MO MP MS NF PN SX VG
buildPlacesMap: mapWorld.ts, mapUs.ts, mapWorldCities.ts, mapUsCities.ts and cityList.ts match a fresh generation (world 225 outlines, US 51; cities by level world 27/116/316/1179, US 14/49/140/247; projection agreement 4.0e-13)
exit=0
```
(Node's MODULE_TYPELESS_PACKAGE_JSON warnings on stderr omitted.) Territory city records kept: 37, unchanged.
7. `--verify` (output file in the scratchpad instead of /tmp)
```
exit=0
1
1
0
```
Its territory line: `territory: 47 checked, 39 inside` (38 of 46 at PL5, plus AQ inside), and
`buildPlacesMap: verify OK, 21 accepted points outside their outline, none unexpected`. The point (-78, 0) is kept: it is inside
the 1:10m "Antarctica" feature; `ACCEPTED_OUTSIDE` is unchanged.
8. Block F
```
224 89571005663ae21754b19cfa7c1ae66aa9670a413698d1040848481f0527d629 91f1a3c1cc6e8c05b1a8ae1bff8ddb23579ec99dc4e63ae0ef0c1e2ee3049a13 {"scale":171.688022,"translate":[480,248.126431]} 960 fa49a9e68dd9244a6d7fb029cc6f950fd0b91b5dd1c56215df0cf929d8ea4367
```
Identical to the T6 line of GATES.md G0.
9. Block G (ran under plain node; the A1 fallback was not needed)
```
960 true true string true 47 Antarctica null true true
```
10. `git diff --quiet HEAD -- …; echo "exit=$?"`
```
exit=0
```
11. `git status --porcelain -- migrations db | wc -l`
```
       0
```
12. placesCatalog.ts non-comment diff lines, then the stale text
```
       0
0
```
13. header greps
```
1
1
0
2
0
```
14. `antarcticaMap.test.ts`
```
 Test Files  1 passed (1)
      Tests  41 passed (41)
exit=0
```
15. `antarcticaUi.test.ts`
```
 Test Files  1 passed (1)
      Tests  18 passed (18)
exit=0
```
16. the existing map, UI and city test files
```
 Test Files  13 passed (13)
      Tests  345 passed (345)
exit=0
```
17. Block A
```
1 1 0 1 
1
0
```
18. fresh `b8_pl6_throwaway`, migrated, `antarctica.test.ts`
```
 Test Files  1 passed (1)
      Tests  13 passed (13)
exit=0
```
19. the whole integration suite on `b8_pl6_throwaway`
```
 Test Files  2 failed | 77 passed (79)
      Tests  7 failed | 890 passed | 9 skipped (906)
exit=1
```
NOT GREEN, and recorded as such. The 7 failed tests are all in `app/api/v1/travel/travelYear.test.ts` (TY-P4 five, TY-P6 one,
TY-P7 one): the known pre-existing H-PL4-a failures since `b66ba48`, exactly 7 as recorded there. The second failed file,
`app/api/v1/loyalty/loyaltyFlightRead.test.ts`, failed with `Error: Hook timed out in 60000ms.` in its `beforeAll` under the
full suite's load; run alone on the same database it passes:
```
 Test Files  1 passed (1)
      Tests  9 passed (9)
exit=0
```
No PL6 file and no other file failed.
20. `(cd apps/web && npx vitest run); echo "exit=$?"` (rerun after the last edit)
```
 Test Files  203 passed (203)
      Tests  3403 passed (3403)
exit=0
```
GATES.md records no unit-suite baseline for this task (G1 recorded the contracts run only: 24 files, 1124 tests); the counts
above include the two new unit files (2 files, 59 tests). None of the known flakes fired.
21. package files diff
```
       0
```
22. `[$][0-9]` scan of modified tracked files
```
       7
```
NOT 0. All seven hits are regex back-references (a dollar sign and the digit one, inside a replacement string) or a `QUEUE.md` row that are byte-identical at HEAD, in files this
task edits as SPEC requires (`placePlansUi.test.ts` 1, `mapCitiesUi.test.ts` 3, `placesFillUi.test.ts` 1, `placesUi.test.ts` 1,
`plan/QUEUE.md` 1, which the orchestrator edited). None is a money figure. My one new back-reference in the PL6 pin-top mask was
rewritten as a replacer function, so the task adds no hit. At G0 those files were unmodified, so the command could not see
them; the expected `0` cannot hold for any task that edits these files.
23. client files importing `lib/places/mapWorld`
```
       0
```
24. `npm run build; echo "exit=$?"` (the last build, on the final tree)
```
exit=0
```

## Sizes (T7 before and after)

| | before (T7) | after | growth | cap |
|---|---|---|---|---|
| `mapWorld.ts` bytes | 458970 | 486931 | +27961 | 540000 and +55000 |
| World raw HTML (`members: []`) | 588883 | 616834 | +27951 | 660000 and +62000 |
| World gzip | 173198 | 181712 | +8514 | 200000 and +22000 |
| US raw / gzip | 189526 / 53117 | 189526 / 53117 | 0 | unchanged |

`PL3-D3 measured {"world raw":616834,"world gzip":181712,"us raw":189526,"us gzip":53117}`.
AQ path: 27832 characters, 105 closed sub-paths, 3131 vertices (mainland ring 2153). Lowest vertex y 474.3 (the pole line,
x 204.68 to 755.32), highest y 436.17. New height **499** (`ceil(474.30 + 24)`), viewBox `0 0 960 499`, bottom gap 24.7 units.
The AQ catalog point projects to y 467.16, at most `height - 25` = 474. Common step `MIN_STEP.world` 0.3 met the caps; no coarser
step was needed.

Full /travel page (fabricated probe database below, same data both runs): with HEAD's `mapWorld.ts` 1388315 bytes, with PL6's
1444825 bytes, +56510 bytes = +4.1 percent (cap 7 percent). How the HEAD figure was taken: HEAD's `mapWorld.ts` was put in place
with `git show HEAD:…`, the app built and the page fetched, then the PL6 file was restored and `--check` passed again (output
above) and the app rebuilt. The catalog stayed at the G1 state (47 entries) during that run; only the geometry was HEAD's.

## Amendments and deviations

- **A2 (proposed), R6 / PL6-M3 north bound.** R6 says no vertex of the Antarctic outline lies above the -63.5 parallel. The 1:50m
  Natural Earth "Antarctica" feature itself reaches north to about -60.52 (the South Orkney Islands, measured on the atlas), and
  the Antarctic Peninsula and the South Shetlands also lie north of -63.5; with the full outline at the common step (owner D1)
  the bound cannot hold. PL6-M3 uses -60 instead, the line the feature stops at. It still catches the failure it guards (an
  inverted or wrapped ring reaches the top of the map; the inverted-ring control in PL6-M3 proves it). The other R6 checks
  (sphere outline, pole-run length, Southern Ocean and corner probes, band control) are as written.
- **PL3-W1 controls (negative control 20).** "A pin top percentage altered hashes differently" contradicts the mask that SPEC
  itself asks for (the pin-top number is masked). The controls added instead: the AQ element left in, a pin's `left` percentage,
  the pixel bound of the `top` clamp and a wrong viewBox width each change the hash; altering only the masked `top` number
  leaves it equal, which pins the mask to exactly that number.
- **PL3-W1 label mask** is derived from `PLACE_TERRITORY_COUNT` (", 0 of 47 territories" stripped, as PL5 stripped "of 46")
  rather than a "N" placeholder; the effect is the same and a count that disagreed with the catalog would not be masked.
- **`placePlansUi.test.ts`** hashes the raw render, so T10 added no normaliser there; its two World literals were re-pinned
  once after the change, as SPEC's "Existing tests that change" says.
- **City parent rule in the picker** reads the contract: `CITY_PARENT_TERRITORIES` filters `PLACE_TERRITORIES` by
  `TripCityTypedRequestSchema.safeParse` with a stand-in name, so no `'AQ'` literal is in the component.
- `PlacesMapZoom.tsx` was not edited: the probe found no defect. Palette: no colour was added or changed.

## Existing tests edited (and why)

- `apps/web/lib/places/mapCitiesUi.test.ts` (PL3-W1): `PL5_TERRITORY_OUTLINE_CODES` gains `'AQ'` (36); label mask derived from
  `PLACE_TERRITORY_COUNT`; new viewBox-height and pin-top masks; `HEAD_NORMALISED['world null']` and `['world 9']` re-pinned to
  the T10 literals; the controls above. US literals unchanged.
- `apps/web/lib/placePlansUi.test.ts` (PL2-UI2): `BEFORE['world null']` and `['world 9']` re-pinned once, comment dated with PL6.
  US hashes unchanged.
- `apps/web/lib/places/territoryMap.test.ts`: PL5-M1 height and viewBox 449 to 499 (width, scale, translate unchanged); PL5-M2
  drops `'AQ'` from the must-not-be-keyed list; PL5-M13 "2 of 47 territories"; PL5-M14 module cap 540000, raw cap 660000, HEAD
  literal 588883 (T7) and growth 62000, gzip cap unchanged; PL5-M16's two pinned literals follow the W1 re-pin.
- `apps/web/lib/places/territoryUi.test.ts`: every "46" to "47"; PL5-U1 also asserts AQ after Anguilla with its flag; PL5-U6
  expects every territory but AQ in the City parent group.
- `apps/web/lib/places/placesFill.test.ts`, `apps/web/lib/placesFillUi.test.ts`, `apps/web/lib/placesUi.test.ts`: "0 of 46
  territories" to "0 of 47 territories", nothing else.
- `apps/web/lib/places/placesMap.test.ts` PL1-U3 and `apps/web/lib/places/mapDetail.test.ts` PL3-D3: World module cap 480000 to
  540000 and (PL3-D3) World raw cap 600000 to 660000; US caps, city caps, gzip caps and floors unchanged.
- `packages/contracts/placesTerritories.test.ts` was edited at G1 by contract-guardian, not in this step.

## Mutation probes

- City picker reverted to `PLACE_TERRITORIES.map` in the parent group: 2 tests fail (PL6-U3 "the rendered group", PL5-U6).
  Restored.
- Generator height rounded with `Math.floor`: the regenerated height is 498 and PL6-M1 "the gap under the lowest Antarctic vertex
  is at least 24 and under 25 units" fails. Restored, `--check` passes.

## Sample GET /api/v1/travel/map (fabricated, from PL6-I7, parsed by `TravelMapResponseSchema` in the test)

```
{"members":[{"id":1,"pinColor":"teal","counts":{"countries":0,"states":0,"parks":0,"territories":0,"cities":0}},{"id":2,"pinColor":"gold","counts":{"countries":1,"states":0,"parks":0,"territories":1,"cities":0}}],"facts":[{"memberId":1,"kind":"territory","code":"AQ","status":"planned","itemId":8,"label":"2099"},{"memberId":2,"kind":"country","code":"CL","status":"visited","itemId":7,"label":"2001"},{"memberId":2,"kind":"territory","code":"AQ","status":"visited","itemId":7,"label":"2001"}]}
```
One AQ visit, one planned AQ, and a member with a real 0 everywhere (never absent).

## Headless probe (fabricated database, built app)

Scratch database `b8_pl6_probe` (migrated, `seed-demo.mjs`, a minted session, members "ZQPL6 Ann/Bob/Cy", item "ZQPL6 Past"
2001 with Ann and Bob on AQ and Chile, item "ZQPL6 Planned" 2099 with Cy on AQ), `next build` of this tree, `next start` on
127.0.0.1, headless Chrome over CDP: desktop 1440×900, phone 390×844 with touch, `display-mode: standalone` and
`pointer: coarse`. Later steps delete the items (the "Plan a trip" case) and two members (household of one). Database dropped
afterwards. Report, verbatim:
```
travel raw bytes 1444825
OK   desktop scrollWidth <= 1440 1440
OK   desktop AQ filled by 2 of 3 {"visited":"2","step":"2","fill":null}
OK   desktop AQ pin row fully inside the map box {"inside":true,"filled":2,"hollow":1}
OK   desktop AQ row: 2 filled, 1 hollow {"inside":true,"filled":2,"hollow":1}
OK   desktop map box height ratio 0.5208 vs 0.5198 
OK   desktop label and chips say of 47 
OK   desktop outline tip names Antarctica and links the items {"key":"outline-AQ","text":"AntarcticaZQPL6 Ann · Visited 2001ZQPL6 Bob · Visited 2001ZQPL6 Cy · P
OK   desktop pin tip is territory-AQ territory-AQ
OK   desktop: at max zoom the pan reaches the bottom edge -2
OK   desktop: at max zoom, a short pan up from the bottom shows the Antarctic outline {"z":"32","aqVisible":true,"svgBottomMinusVp":398,"zoomInDisabled":true}
OK   phone scrollWidth <= 390 390
OK   phone AQ filled by 2 of 3 {"visited":"2","step":"2","fill":null}
OK   phone AQ pin row fully inside the map box {"inside":true,"filled":2,"hollow":1}
OK   phone AQ row: 2 filled, 1 hollow {"inside":true,"filled":2,"hollow":1}
OK   phone map box height ratio 0.5224 vs 0.5198 
OK   phone label and chips say of 47 
OK   phone tap on the strip shows the Antarctica tip {"key":"outline-AQ","text":"AntarcticaZQPL6 Ann · Visited 2001ZQPL6 Bob · Visited 2001ZQPL6 Cy · Planned 20
OK   focus Bob: AQ filled in his colour {"visited":"1","step":"member","fill":"#c2410c"}
OK   focus Bob: no AQ pin row null
OK   focus Cy: hollow AQ pin only {"inside":true,"filled":0,"hollow":1}
OK   focus Cy: AQ not filled {"visited":"0","step":"0","fill":"#e5e7eb"}
OK   US view: no AQ row or outline {"rows":0,"aq":false}
OK   phone form: Antarctica with its flag after Anguilla [["AI","🇦🇮 Anguilla"],["AQ","🇦🇶 Antarctica"],["AW","🇦🇼 Aruba"]]
OK   phone form: fields 16px, no sideways scroll {"next":[["AI","🇦🇮 Anguilla"],["AQ","🇦🇶 Antarctica"],["AW","🇦🇼 Aruba"]],"font":"16px","kindFont":"16px","scroll
OK   phone City parent group: 46, no AQ, PF kept, 16px {"n":46,"aq":false,"pf":true,"font":"16px","scrollWidth":390}
OK   desktop item page lists Antarctica with its flag {"has":true,"flag":true,"scrollWidth":1440}
OK   phone item page lists Antarctica with its flag {"has":true,"flag":true,"scrollWidth":390}
OK   nobody: outline tip offers Plan a trip with territory-AQ territory-AQ
OK   Plan a trip opens the form with Antarctica ["🇦🇶Antarctica×"]
household now 1 members {"visited":"1","step":"3","fill":null}
OK   household of one: AQ darkest {"visited":"1","step":"3","fill":null}
failures 0
```
At 390 px the map box is 358×187 px, `scrollWidth` 390, and the AQ pin row is fully inside the box. Box height ratio
0.5208 desktop and 0.5224 phone against 499/960 = 0.5198 (the box includes its border). At 32x the viewport (about 15 map units
tall) can be panned to the bottom edge (svg bottom 2 px past the viewport bottom), where only the 24-unit pad shows; a short pan
up brings the Antarctic outline into view.

Screenshots: `/private/tmp/claude-501/s/931292946988/scratchpad/pl6-phone-travel.png` (full size, shrunk copy `pl6-phone-travel-s.png`) and `/private/tmp/claude-501/s/931292946988/scratchpad/pl6-phone-form.png`. The
phone shot shows the filled strip with a straight bottom edge, no band, and the split pin on the continent.

Note on command 22 at commit time: the command skips untracked files. Once the three new test files are staged, its scan will
also see their SQL placeholders and regex back-references (a dollar sign followed by a digit, as in `territories.test.ts`); none
is a money figure.
