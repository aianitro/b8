# PL5-travel-territories — gate log

## Tier — Full (BUILD.md A8)
Places catalog change in packages/contracts (+ likely trip_places code checks / counts shape). Stated to the owner
2026-12-30. Owner decisions D1–D2 in ITEM.md.

## G0 — PASS 2026-12-30 (orchestrator)
SPEC.md + CONTRACT.md from spec-writer (fresh dispatch; persisted verbatim from its report). Toolchain: T1 `1`;
T2 `exit=0`; T4 `exit=0`; T5 `1`; T6 `195 768cc53d46f5c6bc09e29e7b9afa5d9e06c1acf2cdb9dbbc30616af34acfbdf9`;
T7 world raw 584578, world gzip 172850 (us raw 187452, us gzip 52846); T8 no network. No dataless files outside
`.git/index *` copies and `.next`. T3 at G1.
- A0a (spec open questions 1–7, owner 2026-12-30: "yes" to every default): XK, TW, EH included with sovereign null;
  Gibraltar and Tokelau out; Territories count right after Countries; the six pin-only countries (MC MV NR SM TV VA)
  invisible in focus view left as a nit; BQ/SJ/SH one territory and one pin each; CX and CC two territories carved
  by box; a town in a territory is a City, never a typed place.
- A0b: T7's command prints nothing as written (vitest config silences console). Use
  `(cd apps/web && npx vitest run lib/places/mapDetail.test.ts --silent=false -t "PL3-D3" 2>&1 | grep "PL3-D3 measured")`
  here and wherever the spec reads the measured line (M14 cap = 584578 + 40000 raw).
- Note for G1/G2: territory coordinates were written from memory by the spec-writer (UNVERIFIED); acceptance #6
  `--verify` is the gate for them.
Frozen.

## G1 — PASS 2026-12-30 (orchestrator)
contract-guardian (Sonnet, fresh dispatch, no shell; orchestrator ran every check). Files: migration
`1795000000000_trip_territories.sql`, `db/schema.sql`, new `packages/contracts/placesTerritories.ts` + test, edits to
`places.ts`, `trips.ts`, `travelCities.ts`, `travel.ts`, `index.ts` and places/travel/travelCities tests. Class:
migration widening (Down lossy for territory rows); placesTerritories/trips/travelCities additive; places.ts and
travel.ts breaking (controlled: `PLACE_KINDS` gains territory, `PlaceCountsSchema` requires `territories`).
Deviations accepted: `PLACE_BUCKETS` unchanged (page param, implementer may add additively); coordinates from memory,
least-sure list CC MS SX MF AI BL AW VG KY BM PM NU WF MP EH NF PN SH CK — `--verify` (#6) is the gate.
Results on fresh `b8_pl5_g1`: #1 `exit=0`, last migration `1795000000000_trip_territories`; Block A and Block B
exactly as expected; #3 5 files / 576 tests passed; #4 `0`; #5 `exit=0`; #6 `1`; #7 `8`; #8 `0`.
Web tsc: expected consumer breaks only — `components/PlacePlanPlace.tsx` (2) and counts/kind fixtures in 12 web test
files (placePlansUi, placesFillUi, travelCitiesUi, mapCitiesUi, placesUi, placesFill, pinTips, outlineTips, cityPins,
travelYearUi, travelPageUi, travelPage). T3 deferred to G2 (needs the web side). Lease closed. Frozen.

## IMPL cycle 1 — STOPPED by implementer before code, 2026-12-30 (spec defects; cycle counter 1)
Implementer replicated the generator on HEAD and found: SJ mostly inside Norway's 1:110m feature (only Jan Mayen
detached); MO does not survive MIN_STEP 0.3; EH point (Laayoune) lies in the atlas's Morocco polygon, outside the
W. Sahara strip; 8 coastal points 0.2–2.1 km offshore; other 37 inside, swap checks false; all 9 carve boxes valid.
Outline/pin-only replica: 35 outlines; pin-only VG JE MO MS NF MP PN SX BL MF CC (11 ≤ 20).

## A1 — 2026-12-30 (owner answers 1a, 2b; orchestrator for the rest)
- A1a (owner 1a): Svalbard is carved out of NO like PL3b French Guiana; ticking Norway no longer fills SJ. NO is the
  ONE allowed exception to R5 byte-identity / acceptance #7 / PL5-M1: run the T6 command with
  `.filter(c=>c.code!=='NO')` added on HEAD and after; the 194-outline hashes must match. NO's outline box must
  shrink to mainland Norway (+ coastal islands); record the new full T6 line at G2.
- A1b (owner 2b): EH point moves to Tifariti 26.1581, -10.5667 (inside the 1:10m and 1:50m strip); contract data
  change re-opened at G1 (G1-A1 below).
- A1c (orchestrator): MO is dropped from R5's required-outline 18 (now 17); MO is pin-only.
- A1d (orchestrator): AW CX CC GL GP JE YT SJ go into the generator's ACCEPTED_OUTSIDE with reason "coastal capital
  just offshore of the 1:10m outline", as the existing DK/GD/LR entries; their points stay as in the catalog.

## G1-A1 — PASS 2026-12-30 (orchestrator)
Single data value under a re-opened lease: `placesTerritories.ts` EH lat/lon → 26.1581, -10.5667 (A1b). Written by
the orchestrator with Edit (one literal; no guardian dispatch for a value the implementer measured inside both
atlas scales). Contract #3: 5 files / 576 tests passed. HEAD fingerprint without NO (A1a):
`195 9b1a8fd84f831cdd29334118a43d19c4f9eb96872705118eda16fa024a909d52`. Lease closed, G1.sha256 refreshed. Frozen.

## G2 — PASS 2026-12-30 (orchestrator; implementer cycle 2, fresh dispatch)
EVIDENCE.md: #1–#14, #16, #17, #19–#21 pass; #15 only the 7 known H-PL4-a `travelYear.test.ts` fails; #18 see A2a.
Orchestrator re-ran: G1.sha256 all OK (contracts untouched since G1-A1); #1 `exit=0`; #5 `exit=0`; #6
`territory: 46 checked, 38 inside` + `verify OK` (21 accepted outside, none unexpected); #7 full
`195 7b82b33cffc9fc98c9f0b9afa234e7d0a217d2ac12a047b9e7af11ef73482cec`, without NO
`195 9b1a8fd84f831cdd29334118a43d19c4f9eb96872705118eda16fa024a909d52` = HEAD (A1a); #8 `exit=0`; #9 9 files / 222
passed; #10 4 files / 127 passed; #14 24 passed; #18' `0`. Sizes: World raw 584578 → 588883 (cap +40000), gzip
172850 → 173198; US unchanged. Phone screenshot at 390 viewed (counts chips, hint, no sideways scroll).
- A2a: #18 as written counts whole files (pre-existing SQL placeholders / regex back-refs); replaced by
  `git diff HEAD | grep "^+" | grep -cE "[$][0-9]"` → `0`.
- A2b: `apps/web/lib/travel/planEvent.ts` added to the scope (kind gains 'territory' for "Plan a trip", R8).
- A2c: Nuuk is not in the bundled city extract (task may not edit it); PL5-L3 anchors San Juan, Hong Kong, Taipei,
  Papeete, Pristina and asserts Nuuk absent.
- A2d: PL3-W1 normaliser also strips the `, N of 46 territories` label part; PL3-W1 HEAD hashes unchanged.
- Nit N1 (open, owner-visible): SH, TC, WF keep an outline but the main town's island drops under MIN_STEP, so the
  pin sits off the drawn outline; in focus view a St Helena visit fills Ascension with no pin. Pinned by a test.
- Nit N2 (A0a): MC MV NR SM TV VA invisible in focus view (pre-existing).

## G3 — BLOCK 2026-12-30 (adversarial-reviewer, REVIEW-1; cycle counter 2)
20 hypotheses, 19 refuted. B1 CONFIRMED: a pin-only territory supported only by a city (fact `pinless`) draws
nothing below 3x zoom (`PlacesMap.tsx:194` `pinnedVisits` drops it, city pin gated by CITY_PIN_ROW_GATE), visited
and planned (`travelHollowPins`); contradicts R7 "a pin-only territory ALWAYS draws its pin, in every view".
Nits: N3 geocoder strict `country_code` may never match where OSM files a territory under its sovereign (GF GP MQ
RE YT, SJ, PR GU VI) → typed towns there cached no_match; offline-unsettleable, owner-side curl to check later.
N4 `CityPlacePicker.tsx:162-174` territories are an optgroup inside the select labelled "Country".
- A3 (orchestrator): fix B1 for pin-only territories (visited filled, planned hollow) in Everyone and focus view;
  pin-only countries (MC VA …) stay as they are (pre-existing, N2). Add a render test per the reviewer's scenario.
  N4: label the select "Country or territory" when territories are offered, if it keeps PL5-U10 byte-identity for
  the existing modes; otherwise leave as nit.

## G3 (re-check of B1) — ACCEPT_WITH_NITS 2026-12-30 (orchestrator)
Cycle 3 implementer (fresh dispatch) fixed B1 in `lib/travel/travelMap.ts` (`pinnedVisits`/`travelHollowPins` take the
view's outlines; a pinless fact keeps its pin only for kind territory with no outline) and `PlacesMap.tsx:194`.
Orchestrator read the 40-line diff: countries/states/parks/outlined territories unchanged, no-arg callers keep PL4
rule. PL5-M8b 9 tests; mutation probe (old call) 6 fail. Re-run: G1.sha256 all OK; 4 map files / 199 passed.
Implementer: #1 #3 #5 #9 (231) #10 (127) #16 (198 files / 3241) #21 all pass. Open nits N1–N4 in NITS.md.

## G4 — PASS 2026-12-30 (orchestrator)
Whole-repo suite and build green in cycle 3 (#16, #21); pre-commit hook runs the suite again at commit.
Cost: spec-writer ~177k, guardian ~211k, implementer c1 ~140k (stopped on spec defects), c2 ~419k, reviewer ~179k,
implementer c3 ~97k subagent tokens.
