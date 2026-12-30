# PL5-travel-territories — evidence bundle (implementation cycle 2)

Implementer, 2026-12-30. Main tree on `main` at `5b41e1c`, nothing committed. Every command below was run plainly
(no `rtk`) from `/Users/andreianpilogov/Documents/b8/app` under `bash`, with `U=postgresql://localhost/b8_pl5_throwaway`.
Output is verbatim except where a block says it was cut to its summary lines (vitest's per-test and log lines, lint's
warning list, the build's route table); the full logs were kept in the session scratchpad.

Amendments applied as GATES.md says: A0b (T7 read with `--silent=false -t "PL3-D3"`), A1a (Norway is the one changed
country outline; PL5-M1 pins the without-NO fingerprint), A1b (EH point, already in the contract), A1c (MO not in the
required set, pin-only), A1d (AW CX CC GL GP JE YT SJ in ACCEPTED_OUTSIDE).

## Results at a glance

| # | Expected | Result |
|---|---|---|
| 1 | `exit=0` | PASS `exit=0` |
| 2 | `0` | PASS `0` |
| 3 | `exit=0` | PASS `exit=0` (0 errors, 5 warnings, all in files this task did not touch) |
| 4 | `exit=0`, C1–C14 | PASS 5 files, 576 tests (placesTerritories.test.ts: 63 tests, unchanged from G1) |
| 5 | `exit=0` | PASS |
| 6 | `exit=0`, `territory: 46 checked,`, `verify OK` | PASS |
| 7 | T6 line | the full line now differs only by NO (A1a): `195 7b82b33c…`; without NO it is identical to HEAD `195 9b1a8fd8…` |
| 8 | `exit=0` | PASS |
| 9 | `exit=0`, M1–M16, ≥40 in territoryMap | PASS 9 files, 222 tests (territoryMap.test.ts: 152) |
| 10 | `exit=0`, L1–L6, G1–G3, U1–U12 (≥20) | PASS 4 files, 127 tests (territoryUi.test.ts: 30) |
| 11 | `up=0`, `1795000000000_trip_territories` | PASS |
| 12 | Block A lines | PASS, exactly as expected |
| 13 | Block B lines | PASS, exactly as expected |
| 14 | `exit=0`, I1–I14, ≥20 | PASS 24 tests |
| 15 | `exit=0` except the seven H-PL4-a | **exit=1**, and the only failures are the seven known `travelYear.test.ts` (H-PL4-a); 76 of 77 files pass |
| 16 | `exit=0` | PASS 198 files, 3232 tests |
| 17 | `0` | PASS `0` |
| 18 | `0` | **FAILS AS WRITTEN: `88`**. Every hit is a numbered SQL placeholder or a regex back-reference (dollar sign then a digit) on a line this task did not add, in a file it had to touch (or in `db/schema.sql` / `plan/QUEUE.md`, changed at G1). `git diff HEAD \| grep "^+" \| grep -cE "[$][0-9]"` prints `0`: no added line has a currency-looking figure. See "Deviations". |
| 19 | `0` | PASS `0` |
| 20 | `0` | PASS `0` |
| 21 | `exit=0` | PASS `exit=0` |

## #1
```
$ (cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")
exit=0
```

## #2
```
$ (cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 | grep "error TS" | grep -v "\.test\.ts" | grep -v " 2\.ts" | wc -l)
       0
```

## #3 (cut to the warning list and the result)
```
$ npm run lint; echo "exit=$?"
> b8@0.1.0 lint
> eslint

Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.

/Users/andreianpilogov/Documents/b8/app/apps/web/app/login/page.tsx
  112:7  warning  Do not use `window.location.assign()` to navigate to internal Next.js pages. Use `redirect()` in the render phase, or `useRouter().push()` in Client Components' event handlers instead. See: https://nextjs.org/docs/messages/no-location-assign-relative-destination  @next/next/no-location-assign-relative-destination

/Users/andreianpilogov/Documents/b8/app/apps/web/lib/domain/digest.ts
  202:7  warning  'GREEN_SOFT' is assigned a value but never used. Allowed unused vars must match /^_/u  @typescript-eslint/no-unused-vars
  204:7  warning  'RED_SOFT' is assigned a value but never used. Allowed unused vars must match /^_/u    @typescript-eslint/no-unused-vars

/Users/andreianpilogov/Documents/b8/app/apps/web/public/sw.js
  1:1  warning  Unused eslint-disable directive (no problems were reported from 'no-restricted-globals')

/Users/andreianpilogov/Documents/b8/app/apps/web/scripts/seed-demo.mjs
  457:17  warning  'pid' is assigned a value but never used. Allowed unused elements of array destructuring must match /^_/u  @typescript-eslint/no-unused-vars

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.

exit=0
```
Warning files: `app/login/page.tsx`, `lib/domain/digest.ts`, `public/sw.js`, `scripts/seed-demo.mjs`; none is touched by PL5.

## #4 (summary lines)
```
$ (cd apps/web && npx vitest run ../../packages/contracts/placesTerritories.test.ts ../../packages/contracts/places.test.ts ../../packages/contracts/travel.test.ts ../../packages/contracts/trips.test.ts ../../packages/contracts/travelCities.test.ts); echo "exit=$?"
 Test Files  5 passed (5)
      Tests  576 passed (576)
   Start at  12:24:32
   Duration  324ms (transform 56%, import 29%, tests 13%, worker 1%)

exit=0
```
The contract tests are G1's; this cycle edited none of them.

## #5
```
$ node apps/web/scripts/buildPlacesMap.mjs --check; echo "exit=$?"
buildPlacesMap: city list 3115 records; US records 281 kept, 0 dropped with no derivable state (0 placed on the nearest state within 15 km); territory records 37 kept
buildPlacesMap: territory outlines 35: AI AS AW AX BM BQ CK CW CX EH FK FO GF GG GL GP GU HK IM KY MQ NC NU PF PM PR RE SH SJ TC TW VI WF XK YT
buildPlacesMap: territories pin-only 11: BL CC JE MF MO MP MS NF PN SX VG
buildPlacesMap: mapWorld.ts, mapUs.ts, mapWorldCities.ts, mapUsCities.ts and cityList.ts match a fresh generation (world 224 outlines, US 51; cities by level world 27/116/316/1179, US 14/49/140/247; projection agreement 4.0e-13)
exit=0
```
(stderr, Node's `MODULE_TYPELESS_PACKAGE_JSON` warning, dropped with `2>/dev/null` here; it is printed at HEAD too.)

## #6
```
$ node apps/web/scripts/buildPlacesMap.mjs --verify; echo "exit=$?"
ACCEPTED country DK 0.1 km from 10m Denmark (Copenhagen on the coast, about 0.1 km off a 1:10m outline)
ACCEPTED country GD 0.4 km from 10m Grenada (St. George's on the coast, under 1 km off a 1:10m outline)
ACCEPTED country LR 0.2 km from 10m Liberia (Monrovia on the coast, under 1 km off a 1:10m outline)
ACCEPTED country MH 1.1 km from 10m Marshall Is. (Majuro atoll, about 1 km off a 1:10m outline)
ACCEPTED country NR 0.2 km from 10m Nauru (Nauru coast, under 1 km off a 1:10m outline)
ACCEPTED country SB 0.5 km from 10m Solomon Is. (Honiara on the coast, under 1 km off a 1:10m outline)
ACCEPTED country TO 1.6 km from 10m Tonga (Nuku'alofa on the coast, under 2 km off a 1:10m outline)
ACCEPTED country TV 0.4 km from 10m Tuvalu (Funafuti atoll, under 1 km off a 1:10m outline)
ACCEPTED country VA 0.1 km from 10m Vatican (the 1:10m Vatican polygon is degenerate (a line); the point is Natural Earth's Vatican City point)
ACCEPTED park npsa 0.8 km from AS American Samoa (inside the NPS unit boundary; under 1 km off the Census American Samoa outline)
ACCEPTED park bisc 0.8 km from FL Florida (inside the NPS unit boundary, which is mostly water; off the Census Florida shoreline)
ACCEPTED park jeff 0.4 km from MO Missouri (inside the NPS unit boundary on the river front; just off the Census Missouri outline)
ACCEPTED park isro 0.2 km from MI Michigan (inside the NPS unit boundary, an island in Lake Superior; off the Census Michigan outline)
ACCEPTED territory AW 0.8 km from 10m Aruba (coastal capital just offshore of the 1:10m outline: Oranjestad)
ACCEPTED territory CX 2.1 km from 10m Indian Ocean Ter. (carve boxes) (coastal capital just offshore of the 1:10m outline: Flying Fish Cove)
ACCEPTED territory CC 0.6 km from 10m Indian Ocean Ter. (carve boxes) (coastal capital just offshore of the 1:10m outline: West Island)
ACCEPTED territory GL 0.6 km from 10m Greenland (coastal capital just offshore of the 1:10m outline: Nuuk)
ACCEPTED territory GP 0.5 km from 10m France (carve boxes) (coastal capital just offshore of the 1:10m outline: Basse-Terre)
ACCEPTED territory JE 0.5 km from 10m Jersey (coastal capital just offshore of the 1:10m outline: St Helier)
ACCEPTED territory YT 0.8 km from 10m France (carve boxes) (coastal capital just offshore of the 1:10m outline: Mamoudzou)
ACCEPTED territory SJ 0.2 km from 10m Norway (carve boxes) (coastal capital just offshore of the 1:10m outline: Longyearbyen)
country: 195 checked, 186 inside
state: 51 checked, 51 inside
park: 63 checked, 59 inside
territory: 46 checked, 38 inside
buildPlacesMap: verify OK, 21 accepted points outside their outline, none unexpected
exit=0
```

## #7 (T6) and the A1a variant
```
$ <T6 fingerprint command>                       # all 195
$ <T6 fingerprint command with .filter(c=>c.code!=='NO')>
195 7b82b33cffc9fc98c9f0b9afa234e7d0a217d2ac12a047b9e7af11ef73482cec
195 9b1a8fd84f831cdd29334118a43d19c4f9eb96872705118eda16fa024a909d52
```
HEAD (G0): `195 768cc53d46f5c6bc09e29e7b9afa5d9e06c1acf2cdb9dbbc30616af34acfbdf9`; HEAD without NO (G1-A1):
`195 9b1a8fd84f831cdd29334118a43d19c4f9eb96872705118eda16fa024a909d52` — identical after. **New full T6 line to record:**
`195 7b82b33cffc9fc98c9f0b9afa234e7d0a217d2ac12a047b9e7af11ef73482cec`. The frame (`width` 960, `height` 449, `viewBox`
`0 0 960 449`, scale 171.688022, translate [480, 248.126431]) is unchanged (PL5-M1). Norway's outline box moved from
y0 26.5 to 38.86 map units (Svalbard and Jan Mayen gone); x0, x1, y1 unchanged (PL5-M4).

## #8
```
$ git diff --quiet HEAD -- packages/contracts/placesCatalog.ts apps/web/lib/places/mapUs.ts apps/web/lib/places/mapUsCities.ts apps/web/lib/places/mapWorldCities.ts apps/web/scripts/data/naturalEarthCities.json apps/web/app/globals.css; echo "exit=$?"
exit=0
```

## #9 (summary lines)
```
$ (cd apps/web && npx vitest run lib/places/territoryMap.test.ts lib/places/placesMap.test.ts lib/places/mapDetail.test.ts lib/places/mapCitiesUi.test.ts lib/placePlansUi.test.ts lib/places/placesFill.test.ts lib/places/pinTips.test.ts lib/places/outlineTips.test.ts lib/places/cityPins.test.ts); echo "exit=$?"
 Test Files  9 passed (9)
      Tests  222 passed (222)
   Start at  12:24:34
   Duration  1.39s (tests 43%, transform 29%, import 27%)

exit=0
```

## #10 (summary lines)
```
$ (cd apps/web && npx vitest run lib/places/cityList.test.ts lib/places/geocode.test.ts lib/places/travelCitiesUi.test.ts lib/places/territoryUi.test.ts); echo "exit=$?"
 Test Files  4 passed (4)
      Tests  127 passed (127)
   Start at  12:24:36
   Duration  448ms (transform 49%, tests 26%, import 24%, worker 1%)

exit=0
```

## #11, #12 (Block A), #13 (Block B)
Run as one script (the SPEC's lines, verbatim) on a freshly created `b8_pl5_throwaway`:
```
### #11
up=0
1795000000000_trip_territories
### #12 Block A
1 1 1 1 1 1 1 1 1 
0 1 0 1 0 0 
1
3
cache_bad_parent=1
cache_ok=0
### #13 Block B
down=0
2
0
0
territory_after_down=1
city_territory_after_down=1
up=0
2
```
Block A expected `1 1 1 1 1 1 1 1 1 `, `0 1 0 1 0 0 `, `1`, `3`, `cache_bad_parent=1`, `cache_ok=0`: matches.
Block B expected `down=0`, `2`, `0`, `0`, `territory_after_down=1`, `city_territory_after_down=1`, `up=0`, `2`: matches.

## #14 (summary and evidence lines)
```
$ (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/territories.test.ts); echo "exit=$?"
STUB-CALL PL5 keys=accept-language,addressdetails,city,countrycodes,format,limit countrycodes=pf
STUB-CALL PL5 keys=accept-language,addressdetails,city,countrycodes,format,limit countrycodes=pf
STUB-CALL PL5 keys=accept-language,addressdetails,city,countrycodes,format,limit countrycodes=gl
STUB-CALL PL5 keys=accept-language,addressdetails,city,countrycodes,format,limit countrycodes=ms
STUB-CALL PL5 keys=accept-language,addressdetails,city,countrycodes,format,limit,state countrycodes=us
 Test Files  1 passed (1)
      Tests  24 passed (24)
exit=0
```
The five stubbed geocoder calls: two for French Polynesia (`countrycodes=pf`, no `state` key; one geocoded, one whose
answer was in France and was refused, saved unresolved), Greenland, Montserrat (`ms`, no state), and Mississippi
(`us` with `state`), the last two in PL5-I14b. No call left the machine (the fetch trap throws on any other host).

### Sample `GET /travel/map` bodies (fabricated, validated by `TravelMapResponseSchema` inside the test)
One territory visit (GL, PF), one planned territory (NC), a country beside them (FR):
```
PL5-SAMPLE-MAP {"members":[{"id":2,"pinColor":"gold","counts":{"countries":1,"states":0,"parks":0,"territories":2,"cities":0}}],"facts":[{"memberId":2,"kind":"country","code":"FR","status":"visited","itemId":6,"label":"2001"},{"memberId":2,"kind":"territory","code":"GL","status":"visited","itemId":6,"label":"2001"},{"memberId":2,"kind":"territory","code":"NC","status":"planned","itemId":7,"label":"2099"},{"memberId":2,"kind":"territory","code":"PF","status":"visited","itemId":6,"label":"2001"}]}
```
One city under a territory with its pinless parent:
```
PL5-SAMPLE-MAP-CITY {"members":[{"id":2,"pinColor":"gold","counts":{"countries":0,"states":0,"parks":0,"territories":1,"cities":1}}],"facts":[{"memberId":2,"kind":"territory","code":"PF","status":"visited","itemId":8,"label":"2001","pinless":true}],"cityFacts":[{"memberId":2,"name":"Papeete","parentKind":"territory","code":"PF","lat":-17.5334,"lon":-149.5667,"status":"visited","itemId":8,"label":"2001"}]}
```

## #15 (cut to the failures and the summary)
```
$ (cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts); echo "exit=$?"
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers 2088, 2087, 2086 on Upcoming with All selected, and no past year
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers 2021, 2020, 2019 on Past
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers and selects a chosen year with nothing in it
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers only the focused person's years
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > gives every option the request's tab, map and who, and its own year
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P6: who and year compose; the roll-up ignores who > says the empty sentence for Cy in 2088 and still draws the household roll-up
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P7: an empty year is not a failed load > says the one sentence for an empty year, with the year in the select
 Test Files  1 failed | 76 passed (77)
      Tests  7 failed | 872 passed (879)
exit=1
```
The seven failures are exactly H-PL4-a (`travelYear.test.ts`, failing since `b66ba48`). Nothing else fails. Run on the
same database after #11–#14. A first full run also failed `travelMap.test.ts` TV1-M5 and two `travelPage.test.ts` chip
assertions; each pinned the old counts key set or the four-number chip text and was edited to the new shape (listed
below), then the full suite was rerun to the result above.

## #16 (summary)
```
$ (cd apps/web && npx vitest run); echo "exit=$?"
 Test Files  198 passed (198)
      Tests  3232 passed (3232)
exit=0
```
198 files = the 196 of the tree with this cycle's edits before the new tests, plus `territoryMap.test.ts` and
`territoryUi.test.ts`. Neither known flake (`yearEndMoves` on the 1st, `loyaltyRedemptions` `22.22`) appeared.

## #17
```
$ git diff --stat HEAD -- package.json apps/web/package.json packages/contracts/package.json package-lock.json | wc -l
       0
```

## #18
```
$ git status --porcelain | grep -v "^??" | awk '{print $2}' | grep -E "\.(ts|tsx|sql|md|mjs)$" | xargs grep -nE "[$][0-9]" | wc -l
      88
$ git diff HEAD | grep "^+" | grep -cE "[$][0-9]"
0
```
Per file (`grep -c`, non-zero only): travelMap.test.ts 9, travelPage.test.ts 27, travelRetire.test.ts 29,
travelCities.test.ts 10, mapCitiesUi.test.ts 3, placePlansFreeUi / placePlansUi / placesFillUi / placesUi /
travelPageUi / travelYearUi tests 1 each (the shared `strip` helper's back-reference), db/schema.sql 3 (pre-existing comments
quoting a placeholder), plan/QUEUE.md 1. All pre-existing, none a money figure.

## #19
```
$ grep -c "'territory'" packages/contracts/placesTerritories.ts
0
```

## #20
```
$ grep -rln "lib/places/mapWorld" apps/web/components apps/web/app --include=*.tsx | xargs grep -ln "use client" | wc -l
       0
```
(Must be run under bash: zsh expands `--include=*.tsx` and errors.)

## #21 (cut to the end of the route table)
```
$ npm run build; echo "exit=$?"
├ ƒ /transactions
├ ƒ /travel
├ ƒ /travel/[id]
└ ƒ /travel/miles


ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
```

## T7 before and after (A0b command)
```
$ (cd apps/web && npx vitest run lib/places/mapDetail.test.ts --silent=false -t "PL3-D3" 2>&1 | grep "PL3-D3 measured")
PL3-D3 measured {"world raw":588883,"world gzip":173198,"us raw":187452,"us gzip":52846}
```
| | HEAD (G0) | PL5 | change |
|---|---|---|---|
| World map raw HTML | 584578 | 588883 | +4305 (cap +40000) |
| World map gzip | 172850 | 173198 | +348 |
| US map raw / gzip | 187452 / 52846 | 187452 / 52846 | 0 |
| `mapWorld.ts` bytes | 458838 | 458970 | +132 (budget 480000) |

## The generator's printed lines
- Territory outlines, 35: `AI AS AW AX BM BQ CK CW CX EH FK FO GF GG GL GP GU HK IM KY MQ NC NU PF PM PR RE SH SJ TC TW VI WF XK YT`
- Pin-only, 11: `BL CC JE MF MO MP MS NF PN SX VG` (A1c: MO pin-only; ≤ 20)
- City list: `territory records 37 kept` (`CITY_LIST_TERRITORY_KEPT = 37`); 3078 country and state records unchanged
  (PL5-L1, sha256 of the sorted keys against the HEAD list).
- `--verify`: `territory: 46 checked, 38 inside`; the 8 accepted outside are A1d's, each listed in #6 with its reason.
- mapWorld.ts header: "Land not in the Countries catalog" now lists only Br. Indian Ocean Ter., Fr. S. Antarctic Lands,
  Heard I. and McDonald Is., N. Cyprus, S. Geo. and the Is., Siachen Glacier, Somaliland; "Also in otherLand" no longer
  names France, the Netherlands or Norway ("Indian Ocean Ter." is consumed whole by the CX and CC carves).

### Per territory
```
AX: outline
AS: outline
AI: outline
AW: outline
BM: outline
VG: pin-only
BQ: outline
KY: outline
CX: outline
CC: pin-only
CK: outline
CW: outline
FK: outline
FO: outline
GF: outline
PF: outline
GL: outline
GP: outline
GU: outline
GG: outline
HK: outline
IM: outline
JE: pin-only
XK: outline
MO: pin-only
MQ: outline
YT: outline
MS: pin-only
NC: outline
NU: outline
NF: pin-only
MP: pin-only
PN: pin-only
PR: outline
RE: outline
SX: pin-only
BL: pin-only
SH: outline
MF: pin-only
PM: outline
SJ: outline
TW: outline
TC: outline
VI: outline
WF: outline
EH: outline
```
Carve boxes: all nine exactly as SPEC.md (none widened or tightened). Every box matched at least one 1:50m polygon and
took nothing else (PL5-M2 first-sub-path check, PL5-M4 box check).

## Headless probe (fabricated database, built app)
Scratch database `b8_pl5_probe` (migrated, `seed-demo.mjs`, a minted session, three members "ZQPL5 Ann/Bob/Cy", items
with FR + PF + GL + MS for all three, CW for Bob, NC planned 2099 for Ann, a listed Papeete city for Cy), `next build`
of this tree, `next start` on 127.0.0.1, headless Chrome over CDP; desktop 1440×900, phone 390×844 with touch and
`display-mode: standalone`. Database dropped afterwards. Report, verbatim:
```
travel raw bytes 1403450
desktop world Everyone {"scrollWidth":1440,"coarse":false,"pf":"3","gl":"3","cw":"1","fr":"3","tw":"0","rows":["territory-CW","territory-GL","territory-MS","territory-NC","territory-PF"],"cityRows":1,"label":"World map of countries visited. ZQPL5 Ann: 1 of 195 countries, 3 of 46 territories. ZQPL5 Bob: 1 of 195 countries, 4 of 46 territories. ZQPL5 Cy: 1 of 195 countries, 3 of 46 territories.","chips":["1 of 195 countries · 3 of 46 territories · 0 of 51 states · 0 of 63 parks · 0 cities","1 of 195 countries · 4 of 46 territories · 0 of 51 states · 0 of 63 parks · 0 cities","1 of 195 countries · 3 of 46 territories · 0 of 51 states · 0 of 63 parks · 1 city"]}
OK   desktop PF filled all 3 
OK   desktop GL filled all 3 
OK   desktop CW filled 1 of 3 
OK   desktop FR filled, TW not 
OK   desktop territory rows territory-CW territory-GL territory-MS territory-NC territory-PF
OK   desktop label has territories World map of countries visited. ZQPL5 Ann: 1 of 195 countries, 3 of 46 territories. ZQPL5 Bob: 1 of 195 countries, 4 of 46 territories. ZQPL5 Cy: 1 of 195 countries, 3 of 46 territories.
desktop TW tip {"tip":"TaiwanPlan a trip","key":"outline-TW","plan":"territory-TW"}
OK   desktop TW outline tip names Taiwan and offers Plan a trip (territory-TW) {"tip":"TaiwanPlan a trip","key":"outline-TW","plan":"territory-TW"}
desktop Plan a trip form {"chips":["🇹🇼Taiwan×"]}
OK   desktop Plan a trip opens the form with Taiwan ["🇹🇼Taiwan×"]
desktop PF outline tip {"key":"outline-PF","text":"French PolynesiaZQPL5 Ann · Visited 2001ZQPL5 Bob · Visited 2001ZQPL5 Cy · Visited 2001","links":["/travel/1","/travel/1","/travel/1"]}
OK   desktop PF outline tip names the territory and links items {"key":"outline-PF","text":"French PolynesiaZQPL5 Ann · Visited 2001ZQPL5 Bob · Visited 2001ZQPL5 Cy · Visited 2001","links":["/travel/1","/travel/1","/travel/1"]}
desktop GL pin tip {"key":"territory-GL","text":"GreenlandZQPL5 Ann · Visited 2001ZQPL5 Bob · Visited 2001ZQPL5 Cy · Visited 2001","links":["/travel/1","/travel/1","/travel/1"]}
OK   desktop GL pin tip names the territory and links items {"key":"territory-GL","text":"GreenlandZQPL5 Ann · Visited 2001ZQPL5 Bob · Visited 2001ZQPL5 Cy · Visited 2001","links":["/travel/1","/travel/1","/travel/1"]}
phone world Everyone {"scrollWidth":390,"coarse":true,"pf":"3","gl":"3","cw":"1","fr":"3","tw":"0","rows":["territory-CW","territory-GL","territory-MS","territory-NC","territory-PF"],"cityRows":1,"label":"World map of countries visited. ZQPL5 Ann: 1 of 195 countries, 3 of 46 territories. ZQPL5 Bob: 1 of 195 countries, 4 of 46 territories. ZQPL5 Cy: 1 of 195 countries, 3 of 46 territories.","chips":["1 of 195 countries · 3 of 46 territories · 0 of 51 states · 0 of 63 parks · 0 cities","1 of 195 countries · 4 of 46 territories · 0 of 51 states · 0 of 63 parks · 0 cities","1 of 195 countries · 3 of 46 territories · 0 of 51 states · 0 of 63 parks · 1 city"]}
OK   phone PF filled all 3 
OK   phone GL filled all 3 
OK   phone CW filled 1 of 3 
OK   phone FR filled, TW not 
OK   phone territory rows territory-CW territory-GL territory-MS territory-NC territory-PF
OK   phone label has territories World map of countries visited. ZQPL5 Ann: 1 of 195 countries, 3 of 46 territories. ZQPL5 Bob: 1 of 195 countries, 4 of 46 territories. ZQPL5 Cy: 1 of 195 countries, 3 of 46 territories.
OK   phone scrollWidth <= 390 390
focus Ann {"rows":["territory-MS","territory-NC"],"gl":"#2563eb","glStep":"member","cw":"0"}
OK   focus: MS (pin-only) pinned 
OK   focus: GL filled, no GL pin 
OK   focus: NC hollow row drawn 
OK   focus: CW (Bob only) unfilled 
us {"rows":0,"label":"US map of states and national parks visited. ZQPL5 Ann: 0 of 51 states, 0 of 63 parks. ZQPL5 Bob: 0 of 51 states, 0 of 63 parks. ZQPL5 Cy: 0 of 51 states, 0 of 63 parks."}
OK   US: no territory row, label without territories 
phone form {"kindOptions":["Country","US state","National park","Territory"],"territoryCount":46,"chips":["🇵🇫French Polynesia×"],"kindFont":"16px","placeFont":"16px","parentGroups":["Territories:46"],"stateShown":false,"cityChips":["🇵🇫 Zqtown, French Polynesia×"],"countryFont":"16px","nameFont":"16px","searchFont":"16px","minButtons":[44,44],"scrollWidth":390,"coarse":true}
OK   phone form offers Territory 
OK   phone form lists 46 territories 
OK   phone form chip French Polynesia 
OK   phone fields 16px ["16px","16px","16px","16px","16px"]
OK   phone parent choice has the Territories group of 46 
OK   phone territory parent opens no state 
OK   phone city chip Zqtown, French Polynesia ["🇵🇫 Zqtown, French Polynesia×"]
OK   phone buttons >= 44px [44,44]
OK   phone form scrollWidth <= 390 390
screenshot /private/tmp/claude-501/s/355417456661/scratchpad/pl5-phone-form.png
screenshot /private/tmp/claude-501/s/355417456661/scratchpad/pl5-phone-travel.png
desktop item page order [254,294,265,279] scrollWidth 1440
OK   desktop item page lists country then territories [254,294,265,279]
phone item page order [67,107,78,92] scrollWidth 390
OK   phone item page lists country then territories [67,107,78,92]
OK   phone item page scrollWidth <= 390 390
household now 1 members; {"pf":"3","cw":"0","members":1}
OK   household of one (if the seed has no other member): PF darkest {"pf":"3","cw":"0","members":1}
failures 0
```
Notes: `coarse: true` on the phone run, so the 16px readings are under `pointer: coarse`. Two earlier probe runs each
had one failed hover check (the TW tip, then the PF tip): both were the probe moving the mouse straight from one region
to the next inside the map's 300 ms hide delay, which by design holds the first tip; moving off the map first fixed it.
The page was not changed between runs.

Screenshot: `/private/tmp/claude-501/s/355417456661/scratchpad/pl5-phone-travel.png` (full size) and `-s.png`
(`sips -Z 900`), plus `pl5-phone-form.png`. On the phone the World map shows Greenland filled darkest, the territory
pins (French Polynesia, Curaçao, Montserrat) and New Caledonia's hollow planned pin; the chips read five counts and wrap
to two lines at 390 px; no sideways scroll.

### Full /travel page HTML, HEAD against PL5, same fabricated database
Both trees built with `next build --webpack` in throwaway git worktrees (turbopack refuses a symlinked
`node_modules`), served with `next start`, one seeded database with two members and one FR + JP item:
```
SIZE HEAD /travel?map=world {"raw":1362196,"gzip":381467,"ok":true}
SIZE HEAD /travel?map=us {"raw":452112,"gzip":119563,"ok":true}
SIZE PL5 /travel?map=world {"raw":1378119,"gzip":383042,"ok":true}
SIZE PL5 /travel?map=us {"raw":452274,"gzip":119575,"ok":true}
SIZE growth /travel?map=world 15923 1.17%
SIZE growth /travel?map=us 162 0.04%
```
+1.17 % on the World view (cap 5 %). Worktrees removed afterwards.

## Changes to existing tests (each pins the old counts shape, the old kinds, or is named in "Hashes")
- Counts fixtures `{ countries, states, parks, cities }` gained `territories: 0` (type-required): placePlansUi,
  cityPins, mapCitiesUi, outlineTips, pinTips, placesFill, travelCitiesUi, placesFillUi, placesUi, travelPage (lib),
  travelPageUi, travelYearUi, and the integration travelMap, travelRetire, travelCities (PL4-I13's expected counts).
- Strings pinning the old counts text: placesFillUi PL1a-W3/W5, placesUi PL1-UI4/UI6, placesFill PL1a-U8, travelPage
  (lib) TB-U6, travelPage (integration) TB-P7/TB-P10 chip text, travelMap (integration) TV1-M5 counts key set.
- placesMap PL1-U1: World outline keys may be Countries or territory codes; the ≥170 floor counts country keys.
- cityList PL4-L2 "leaves out records whose country is not in the catalog": outside both catalogs now.
- placePlansFreeUi PL2a-UI4: `KINDS_FOR_MODE` source line now has `territory` in the catalog mode.
- travelCitiesUi PL4-U8: the `git status` "PlacePlanPlace untouched" check removed (PL5 edits that file by design, R10);
  its rendered-labels assertions kept. PL5-U10 now pins the existing markup against the HEAD render instead.
- Hashes: PL2-UI2 'world null' and 'world 9' re-pinned once (comment dated 2026-12-30, PL5); PL3-W1 HEAD hashes kept,
  its normaliser extended with the 35 named territory outline elements (count asserted equal to the geometry's) and the
  `, 0 of 46 territories` part of the World label; `drawnRows` extended to the territory catalog. US hashes unchanged.

## Deviations and findings (for the orchestrator)
1. **#18 fails as written** (`88`, was `61` before the integration chip edits): the command counts whole files, and the
   files this task must touch (for the counts shape) carry pre-existing numbered SQL placeholders and a regex
   back-reference. No added line matches (`0`). The command needs to scan added lines only.
2. **M3 for three outlined territories** (SH, TC, WF): the main settlement's island vanishes under MIN_STEP while
   another island of the code survives (Ascension; the Caicos; Futuna), so the catalog point lies off the drawn outline's
   box. The points are right (`--verify` puts all three inside the 1:10m outline). `territoryMap.test.ts` names the three
   with reasons and fails if one stops being off (no stale exemption). In focus view these three draw no filled pin
   (R7's rule for outlined territories), so a St. Helena visit fills Ascension's outline. Options: accept; make them
   pin-always like the pin-only set; or move the catalog points (a contract change). Not decided here.
3. **Nuuk (L3)**: not in the committed extract (below the population floor, not a national capital), which this task may
   not edit. PL5-L3 uses San Juan, Hong Kong, Taipei, Papeete and Pristina, and asserts Nuuk's absence.
4. **PL3-W1 normaliser also strips the territory count from the World label** (R9 changes the accessible name; the
   spec's normaliser text names only outline elements and path data).
5. **Out-of-list file**: `apps/web/lib/travel/planEvent.ts` (`PlanPlaceDetail.kind` gains `'territory'`), needed for R8's
   "Plan a trip" with kind territory; three lines.
6. **Chip hint text** in `PlacesMembers.tsx` now reads "Counts are countries · territories · states · parks · cities." (it
   lacked cities before PL4 too); the list's aria-label gained "territories".
7. The form's toggle still reads "Country, state or park" (unchanged markup, U10); Territory is the fourth Kind in it.
8. Palette: no new colour; territory fills use the existing slate ramp and pin palette.

## Files
Edited: `apps/web/scripts/buildPlacesMap.mjs`; generated `apps/web/lib/places/mapWorld.ts`, `cityList.ts`;
`apps/web/lib/places/fill.ts`, `pins.ts`, `pinTips.ts`, `outlineTips.ts`, `flag.ts`, `geocode.ts`, `SOURCES.md`;
`apps/web/lib/travel/planEvent.ts`; `apps/web/components/PlacesMap.tsx`, `PlacesMembers.tsx`, `PlacePlanPlace.tsx`,
`TripItemForm.tsx`, `CityPlacePicker.tsx`; the existing tests listed above.
New: `apps/web/lib/places/territoryMap.test.ts`, `apps/web/lib/places/territoryUi.test.ts`,
`apps/web/app/api/v1/trips/territories.test.ts`; additions in `cityList.test.ts` (PL5-L1–L6) and `geocode.test.ts`
(PL5-G1–G3). No store, route or contract file changed (the stores needed none: places are ordered by the contract
comparator in JS, cities by `parent_kind COLLATE "C"`, which already sorts country, state, territory).

# Cycle 3 — G3 BLOCK B1 fix (2026-12-30, implementer cycle 3, fresh dispatch)

## What changed
B1: a pin-only territory (no World outline: BL CC JE MF MO MP MS NF PN SX VG) whose only support was a city (its fact
`pinless: true`) drew nothing below the first city zoom, because `pinnedVisits` and `travelHollowPins` dropped every
pinless fact and the city's own row is hidden by `CITY_PIN_ROW_GATE` until 3x. Fix:
- `apps/web/lib/travel/travelMap.ts`: `pinnedVisits` and `travelHollowPins` take an optional third argument, the view's
  outline map. With it, a pinless fact of a territory that has no outline counts as a pinned one (private helpers
  `pinlessKeepsPin` / `drawsOwnPin`): its visit keeps the filled pin, its planned fact draws the hollow pin, and a
  pinless visited fact on such a territory hides the same member's hollow pin (the filled-or-hollow rule). Without the
  argument the PL4 rule is unchanged (every older caller and test relies on it). Countries (pin-only MC VA etc., N2),
  states, parks and outlined territories are untouched.
- `apps/web/components/PlacesMap.tsx:194`: passes `geo.outlines` to both, as it already does to `mapFill`. In the US
  view no territory is drawn regardless (`layoutPlanPins` has no US anchor for one); pinned by a test.
- `apps/web/lib/places/territoryMap.test.ts`: new `PL5-M8b` block, 9 tests — Macao visited through a city only (fact
  `pinless: true`, a fabricated "Zqtown" city fact under MO) in Everyone and focus view: `data-pin-row="territory-MO"`
  present, its tag carries no `data-city-level` gate and no `data-city-row`, filled `data-pin` for the member, while the
  city row stays gated; the planned/hollow variant in both views; every one of the 11 pin-only territories in focus
  view; visited plus planned through cities gives the filled pin alone; negative: French Polynesia (outlined) with a
  pinless visited or planned fact draws no `territory-PF` row in either view; the US view draws no territory row; the
  pure rules (with and without the outlines argument; pin-only country MC still drops its pinless pin).
- Mutation probe: with `PlacesMap.tsx:194` reverted to the cycle-2 call, 6 of the 9 new tests fail
  (`Tests  6 failed | 154 passed (160)`; the 3 that still pass are the negatives and the pure-rule test, which call the
  functions directly). Restored afterwards.

N4 (optional) NOT done, left as a nit: PL5-U10 hashes `CityTypedFields` after removing only the Territories optgroup and
compares it with the HEAD render; the "Country" label span sits outside that group, so relabelling it to "Country or
territory" changes the hash for all three city cases ("", "FR", "US") and breaks U10 by its own definition.

No hash test changed. No contract, migration or `db/schema.sql` edit. Not committed.

## #1
```
$ (cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")
exit=0
```

## #3 (cut to the warning list and the result; same 5 pre-existing warnings as cycle 2)
```
$ npm run lint; echo "exit=$?"
> b8@0.1.0 lint
> eslint

Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.

/Users/andreianpilogov/Documents/b8/app/apps/web/app/login/page.tsx
  112:7  warning  Do not use `window.location.assign()` to navigate to internal Next.js pages. Use `redirect()` in the render phase, or `useRouter().push()` in Client Components' event handlers instead. See: https://nextjs.org/docs/messages/no-location-assign-relative-destination  @next/next/no-location-assign-relative-destination

/Users/andreianpilogov/Documents/b8/app/apps/web/lib/domain/digest.ts
  202:7  warning  'GREEN_SOFT' is assigned a value but never used. Allowed unused vars must match /^_/u  @typescript-eslint/no-unused-vars
  204:7  warning  'RED_SOFT' is assigned a value but never used. Allowed unused vars must match /^_/u    @typescript-eslint/no-unused-vars

/Users/andreianpilogov/Documents/b8/app/apps/web/public/sw.js
  1:1  warning  Unused eslint-disable directive (no problems were reported from 'no-restricted-globals')

/Users/andreianpilogov/Documents/b8/app/apps/web/scripts/seed-demo.mjs
  457:17  warning  'pid' is assigned a value but never used. Allowed unused elements of array destructuring must match /^_/u  @typescript-eslint/no-unused-vars

✖ 5 problems (0 errors, 5 warnings)
  0 errors and 1 warning potentially fixable with the `--fix` option.

exit=0
```

## #5
```
$ node apps/web/scripts/buildPlacesMap.mjs --check; echo "exit=$?"
buildPlacesMap: city list 3115 records; US records 281 kept, 0 dropped with no derivable state (0 placed on the nearest state within 15 km); territory records 37 kept
buildPlacesMap: territory outlines 35: AI AS AW AX BM BQ CK CW CX EH FK FO GF GG GL GP GU HK IM KY MQ NC NU PF PM PR RE SH SJ TC TW VI WF XK YT
buildPlacesMap: territories pin-only 11: BL CC JE MF MO MP MS NF PN SX VG
buildPlacesMap: mapWorld.ts, mapUs.ts, mapWorldCities.ts, mapUsCities.ts and cityList.ts match a fresh generation (world 224 outlines, US 51; cities by level world 27/116/316/1179, US 14/49/140/247; projection agreement 4.0e-13)
(node:3688) [MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file:///Users/andreianpilogov/Documents/b8/app/packages/contracts/placesCatalog.ts is not specified and it doesn't parse as CommonJS.
Reparsing as ES module because module syntax was detected. This incurs a performance overhead.
To eliminate this warning, add "type": "module" to /Users/andreianpilogov/Documents/b8/app/packages/contracts/package.json.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:3688) [MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file:///Users/andreianpilogov/Documents/b8/app/apps/web/lib/places/projection.ts is not specified and it doesn't parse as CommonJS.
Reparsing as ES module because module syntax was detected. This incurs a performance overhead.
To eliminate this warning, add "type": "module" to /Users/andreianpilogov/Documents/b8/app/apps/web/package.json.
exit=0
```

## #9 (summary lines; 222 at G2 plus the 9 new PL5-M8b tests)
```
$ (cd apps/web && npx vitest run lib/places/territoryMap.test.ts lib/places/placesMap.test.ts lib/places/mapDetail.test.ts lib/places/mapCitiesUi.test.ts lib/placePlansUi.test.ts lib/places/placesFill.test.ts lib/places/pinTips.test.ts lib/places/outlineTips.test.ts lib/places/cityPins.test.ts); echo "exit=$?"
 Test Files  9 passed (9)
      Tests  231 passed (231)
exit=0
```

## #10 (summary lines)
```
$ (cd apps/web && npx vitest run lib/places/cityList.test.ts lib/places/geocode.test.ts lib/places/travelCitiesUi.test.ts lib/places/territoryUi.test.ts); echo "exit=$?"
 Test Files  4 passed (4)
      Tests  127 passed (127)
exit=0
```

## #16 (summary; 3232 at G2 plus the 9 new tests, no failed file, neither known flake appeared)
```
$ (cd apps/web && npx vitest run); echo "exit=$?"
 Test Files  198 passed (198)
      Tests  3241 passed (3241)
exit=0
```

## #21 (cut to the end of the route table)
```
$ npm run build; echo "exit=$?"
├ ƒ /rules
├ ƒ /sandbox
├ ƒ /transactions
├ ƒ /travel
├ ƒ /travel/[id]
└ ƒ /travel/miles


ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
```
