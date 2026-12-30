# PL5-travel-territories — Territories as travel places
**Roadmap item:** outside ROADMAP §5 (owner request 2026-12-30: "no French Polynesia and Curacao on the map"; follows TV1 travel items, PL3 map detail and PL4 cities). Item and owner decisions D1 and D2 are in `plan/tasks/PL5-travel-territories/ITEM.md` and are binding.
**Status:** DRAFT
**Author:** spec-writer

## Goal
The World map on /travel stops drawing inhabited territories as unkeyed grey land. A new catalog of 46 territories (listed below, each with an ISO alpha-2 code) can be ticked, planned, shaded, pinned, toured with tooltips and used as the parent of a city, exactly as a country can, but they are a separate kind of place: the Countries count keeps meaning the 195 sovereign states and every member gains a separate Territories count beside it. Each territory gets its own keyed outline cut from the 1:50m atlas (a standalone feature, or a piece carved out of its parent's feature), shaded by the same member ramp as countries; a territory too small to survive the generator's step filter is pin-only. Ticking France never fills French Guiana or any other territory, and ticking a territory never fills its sovereign country. The travel item form can pick a territory (and a territory as the parent of a city), lists show the territory name with its emoji flag, and the bundled Natural Earth cities whose ISO code is a territory (for example San Juan, Hong Kong, Taipei, Nuuk, Papeete) become searchable under it. The US map, every country outline, the map frame and every existing pin are unchanged.

## Non-goals
- Any change to `PLACE_COUNTRIES` or `packages/contracts/placesCatalog.ts`: the 195 countries, the 51 states and the 63 parks stay as they are, byte for byte. A territory is never added to the Countries catalog and never counted in the Countries count.
- Territories on the US map (Puerto Rico, Guam, American Samoa, the US Virgin Islands and the Northern Marianas stay undrawn there; `mapUs.ts` and `mapUsCities.ts` are byte-identical). A territory fact is ignored by the US view.
- Typed places (PL2a, `place_name` on a place row) inside a territory. A town in a territory is added as a City (PL4) with the territory as parent; the typed-place mode keeps offering only Country and State.
- Any change to existing country outlines, the world frame (`width`, `height`, `viewBox`, scale, translate), the city layer (`mapWorldCities.ts` byte-identical), the city list records of countries and states, or the existing city keys.
- Fixing the focus-view behaviour of the six existing pin-only countries (MC, MV, NR, SM, TV, VA): they stay as they are; see Open question 4.
- Places the world map does not draw today: Gibraltar, Tokelau, Bouvet, Clipperton, Ascension and Tristan da Cunha as separate entries (the first two have no 1:50m feature; Ascension and Tristan da Cunha are part of Saint Helena's ISO code), the uninhabited territories (Fr. S. Antarctic Lands, Heard I. and McDonald Is., S. Geo. and the Is., Br. Indian Ocean Ter.), Siachen Glacier, and land without an ISO code (N. Cyprus, Somaliland, the Ashmore and Cartier Islands, the Spratly and Paracel groups, Akrotiri and Dhekelia). All of these stay unkeyed `otherLand`, byte for byte as today.
- Fare watch destinations, the chat agent tool, loyalty, trip money (budget, lines, charges), the Year/Upcoming/Past/All/Ongoing switch, and any geocoder change other than accepting a territory as a parent.
- A display of the sovereign country anywhere in the UI (the field is catalog data and a test fixture, nothing reads it at runtime), and any text that asserts the political status of a disputed territory.
- Hand-editing `mapWorld.ts` or `cityList.ts` (both generated), editing `apps/web/scripts/data/naturalEarthCities.json`, any new npm dependency, any change to `globals.css`.

## Final territory list (the catalog, `PLACE_TERRITORIES`, 46 entries)
Order: alphabetical by `name` under `Intl.Collator('en')`, as PL1-C4 does for the other catalogs (the test is the authority on the exact order; the order below is the intended one). `sovereign` is the ISO code of the sovereign or administering country, which must be one of the 195 catalog codes, or `null` where the status is disputed and the catalog asserts none (TW, XK, EH). `lat`, `lon` are decimal degrees, positive north and east, at most 4 decimals, a representative point ON or INSIDE the place (a capital or main settlement, then moved onto the island if needed). Points below were written from the capital's public coordinates by the spec-writer WITHOUT a shell and are UNVERIFIED; the implementer verifies every one with `--verify` (R4) and may change a value, reporting each change.

| # | Code | Name | Sovereign | Lat | Lon | Outline source (1:50m) |
|---|---|---|---|---|---|---|
| 1 | AX | Åland Islands | FI | 60.10 | 19.94 | own feature |
| 2 | AS | American Samoa | US | -14.28 | -170.70 | own feature |
| 3 | AI | Anguilla | GB | 18.22 | -63.05 | own feature |
| 4 | AW | Aruba | NL | 12.52 | -70.03 | own feature |
| 5 | BM | Bermuda | GB | 32.30 | -64.78 | own feature |
| 6 | VG | British Virgin Islands | GB | 18.43 | -64.62 | own feature |
| 7 | BQ | Caribbean Netherlands | NL | 12.15 | -68.27 | carved from the Netherlands: every piece inside [-69.2, 11.9, -67.9, 12.5] (Bonaire) or [-63.4, 17.2, -62.8, 17.7] (Sint Eustatius, Saba) |
| 8 | KY | Cayman Islands | GB | 19.29 | -81.38 | own feature |
| 9 | CX | Christmas Island | AU | -10.42 | 105.68 | carved from the Indian Ocean Ter. feature: pieces inside [105.0, -11.0, 106.5, -10.0] |
| 10 | CC | Cocos (Keeling) Islands | AU | -12.17 | 96.83 | carved from the same feature: pieces inside [96.0, -13.0, 97.5, -11.5] |
| 11 | CK | Cook Islands | NZ | -21.21 | -159.78 | own feature |
| 12 | CW | Curaçao | NL | 12.11 | -68.93 | own feature |
| 13 | FK | Falkland Islands | GB | -51.70 | -57.85 | own feature |
| 14 | FO | Faroe Islands | DK | 62.01 | -6.77 | own feature |
| 15 | GF | French Guiana | FR | 4.94 | -52.33 | carved from France: pieces inside [-55, 1, -51, 6.5] (the box `EXTENT_EXCLUDE` already uses) |
| 16 | PF | French Polynesia | FR | -17.54 | -149.57 | own feature |
| 17 | GL | Greenland | DK | 64.18 | -51.72 | own feature |
| 18 | GP | Guadeloupe | FR | 16.00 | -61.73 | carved from France: pieces inside [-62.0, 15.7, -60.9, 16.6] |
| 19 | GU | Guam | US | 13.48 | 144.75 | own feature |
| 20 | GG | Guernsey | GB | 49.46 | -2.54 | own feature |
| 21 | HK | Hong Kong | CN | 22.32 | 114.17 | own feature |
| 22 | IM | Isle of Man | GB | 54.15 | -4.48 | own feature |
| 23 | JE | Jersey | GB | 49.19 | -2.11 | own feature |
| 24 | XK | Kosovo | null | 42.67 | 21.17 | own feature (the atlas gives it no numeric id; matched by name) |
| 25 | MO | Macao | CN | 22.20 | 113.54 | own feature |
| 26 | MQ | Martinique | FR | 14.60 | -61.07 | carved from France: pieces inside [-61.3, 14.3, -60.7, 14.95] |
| 27 | YT | Mayotte | FR | -12.78 | 45.23 | carved from France: pieces inside [44.9, -13.1, 45.4, -12.5] |
| 28 | MS | Montserrat | GB | 16.79 | -62.21 | own feature |
| 29 | NC | New Caledonia | FR | -22.28 | 166.46 | own feature |
| 30 | NU | Niue | NZ | -19.06 | -169.92 | own feature |
| 31 | NF | Norfolk Island | AU | -29.05 | 167.96 | own feature |
| 32 | MP | Northern Mariana Islands | US | 15.21 | 145.75 | own feature |
| 33 | PN | Pitcairn Islands | GB | -25.07 | -130.10 | own feature |
| 34 | PR | Puerto Rico | US | 18.47 | -66.11 | own feature |
| 35 | RE | Réunion | FR | -20.88 | 55.45 | carved from France: pieces inside [55.0, -21.5, 56.0, -20.7] |
| 36 | SX | Sint Maarten | NL | 18.02 | -63.05 | own feature |
| 37 | BL | St. Barthélemy | FR | 17.90 | -62.85 | own feature |
| 38 | SH | St. Helena | GB | -15.93 | -5.72 | own feature |
| 39 | MF | St. Martin | FR | 18.07 | -63.08 | own feature |
| 40 | PM | St. Pierre & Miquelon | FR | 46.78 | -56.18 | own feature |
| 41 | SJ | Svalbard & Jan Mayen | NO | 78.22 | 15.63 | carved from Norway: pieces inside [9, 74, 35, 81] (Svalbard, Bear Island) or [-10, 70.5, -7, 71.5] (Jan Mayen) |
| 42 | TW | Taiwan | null | 25.03 | 121.56 | own feature |
| 43 | TC | Turks & Caicos Islands | GB | 21.46 | -71.14 | own feature |
| 44 | VI | U.S. Virgin Islands | US | 18.34 | -64.93 | own feature |
| 45 | WF | Wallis & Futuna | FR | -13.28 | -176.17 | own feature |
| 46 | EH | Western Sahara | null | 27.15 | -13.20 | own feature |

The carve boxes are `[lonMin, latMin, lonMax, latMax]` as `EXTENT_EXCLUDE` writes them, and a polygon is carved when its whole box lies inside the territory's box (the rule `withoutBoxes` uses). The implementer may widen or tighten a box to match the atlas, reporting each change; a box must still match at least one polygon (the generator fails otherwise, as `withoutBoxes` does) and must not take any piece of another territory or of the parent's mainland.

**Exclusions, all stated:** no territory has an entry unless it is in the table. Uninhabited: Fr. S. Antarctic Lands, Heard I. and McDonald Is., S. Geo. and the Is., Br. Indian Ocean Ter., Bouvet, Clipperton, Ashmore and Cartier. No ISO code: N. Cyprus, Somaliland, Akrotiri and Dhekelia, Spratly and Paracel groups. Disputed glacier: Siachen. Not drawn at 1:50m (so outside D1's "every territory the map draws"): Gibraltar, Tokelau. Already a catalog country: Vatican City (VA) and Palestine (PS). `XK` is not an ISO 3166-1 code (it is the user-assigned code Natural Earth and CLDR use); it is included because the owner listed Kosovo, and it passes the same `^[A-Z]{2}$` shape as every other code.

## Required behaviour (numbered; acceptance commands reference these ids)
R1. **Catalog.** `packages/contracts/placesTerritories.ts` (new, data only, no imports) exports `PLACE_TERRITORIES`: exactly the 46 entries above, each `{ code, name, sovereign, lat, lon }`. No code is also a Countries-catalog code; every non-null `sovereign` is a Countries-catalog code; codes are unique; each is `^[A-Z]{2}$`. A territory code may equal a US state code (MS is Montserrat and Mississippi, NC is New Caledonia and North Carolina): the pair (kind, code) is the identity, as for IL.
R2. **Kind and counts.** `PlaceKind` gains `'territory'` (appended: the order is country, state, park, territory), `isPlaceInCatalog('territory', code)` and `placeLookup('territory', code)` work, and `PLACE_TERRITORY_COUNT` is 46. `PlaceCountsSchema` gains a REQUIRED `territories`; the Countries count never includes a territory fact and `PLACE_COUNTRY_COUNT` stays 195. A member's `counts.territories` is the number of distinct visited territory codes, a real 0 when none. A city whose parent is a territory counts and shades that territory exactly as a city in a country counts its country (PL4 R14), and the parent fact is `pinless` under the same rule.
R3. **Storage.** A territory place is a `trip_places` row with `place_kind = 'territory'`, `place_code` the territory code, `place_name` NULL, and every city column NULL. Typed names are refused for it (400 from the contract, a CHECK from the database). A city may have `parent_kind = 'territory'`. See CONTRACT.md for the migration. No existing row changes meaning.
R4. **Coordinates verified.** `node apps/web/scripts/buildPlacesMap.mjs --verify` also checks every territory point against the finest public outline the packages carry (Natural Earth 1:10m via world-atlas, matched by feature name or, for a carved territory, by the 1:10m parent feature restricted to the same carve box), printing a line per point outside and failing on any point outside that is not in an accepted-outside list with its reason, and on any accepted entry that is no longer outside (the rule `ACCEPTED_OUTSIDE` already follows). The summary line prints `territory: 46 checked, <n> inside`.
R5. **Outlines.** `mapWorld.outlines` gains one entry per territory that has at least one ring surviving `MIN_STEP`, keyed by the territory code; a territory with none is pin-only and the generator prints the list of pin-only territories in the file header and on every run. At least these 18 have an outline: GL, TW, PR, NC, PF, FK, EH, XK, GF, RE, GU, CW, AW, HK, MO, BM, FO, SJ. No more than 20 of the 46 are pin-only. All 195 country outlines are byte-identical to HEAD (same strings, same keys). A piece that becomes a territory outline appears in no other place: not in `otherLand`, not in any country outline. The unkeyed `otherLand` keeps exactly the land the exclusions above name, and the header's "Land not in the Countries catalog" and "Also in otherLand" lines are regenerated to list only what is still unkeyed. The frame (`width`, `height`, `viewBox`, `scale`, `translate`) is byte-identical to HEAD.
R6. **Shading.** On the World view a territory outline is filled by the same rules as a country: Everyone view uses the member-count ramp (`fillStep`), focus view (`who`) fills the focused member's territories in their colour, and a territory of nobody stays land grey. Territory visits never take part in the US view's fill. A visit to France does not fill any territory outline, a visit to a territory does not fill its sovereign country (the PL3b rule, extended to all 46), and the legend and its steps count countries and territories together only where they are the same fill (the legend text and swatches are unchanged).
R7. **Pins.** Everyone view draws one pin row per visited territory, and one hollow row per planned territory, at the catalog coordinates, with the existing glyphs (pie, 16 px, 22 px step), member colours and filled-or-hollow rule; the row key is `territory-<code>` and the pin markup is the country pin's. In focus view a territory with an outline draws no filled pin (its fill marks it, PL1j); a pin-only territory ALWAYS draws its pin, in every view, because nothing else marks it. Hollow planned pins are drawn in focus view for territories exactly as for countries. The US view draws no territory pin. The overlap-avoidance and clamp rules of rows are unchanged.
R8. **Tooltips.** Hovering or tapping a territory outline shows its name and per-member visited/planned lines linking `/travel/<itemId>`; a territory outline nobody visited or planned shows "Plan a trip", which opens the Add form prefilled with that territory (kind `territory`). A pin tip on a territory names the territory and links the same way. The key of an outline tip stays `outline-<code>`; the pin tip key is `territory-<code>`. A pin tip outranks an outline tip, as today.
R9. **Counts shown.** Member chips and `countsText` gain `territories`, read "N of 46 territories" (a real 0 reads "0 of 46 territories"), placed directly after Countries in every place counts are shown. The World map's accessible name gains the territory count after the country count; the US map's accessible name is byte-identical. The three existing counts and the cities text keep their wording.
R10. **Form and lists.** The travel item form's place picker offers Territory beside Country, US state and National park (catalog mode only); the typed-place mode keeps Country and State only. A territory chip and a territory in the item list read "<name>" with its emoji flag from the code (`placeFlag` returns the flag for kind `territory` as for `country`). In City mode, both the bundled-list search and the "not in the list" path accept a territory as the parent: the parent choice offers the territories as a third group after Country and US state, and a city under a territory reads "<name>, <territory name>" with the territory's flag. A US city still needs a state. Every typed-into field added or changed is `text-base sm:text-sm`, every control and result row is at least `min-h-11` on a phone, and nothing at 390 px scrolls sideways.
R11. **Cities.** The generator keeps a non-US city record whose ISO code is a territory code, as it keeps a record whose code is a country. The key is `t:<CODE>:<lat×100>:<lon×100>` with the rounding of PL4 R3. Every existing key (`c:` and `s:`) is unchanged and no record of a country or state is added or removed. The generator prints how many territory records were kept. The geocoder (PL4) accepts a territory parent: `countrycodes` is the territory code lower-cased, no `state` key is sent, and a result is accepted only when `address.country_code`, lower-cased, equals the territory code; the cache's parent kind admits `territory`.
R12. **Request and response.** A trip item body's `places` entry `{ kind: 'territory', code }` is accepted for a catalog code, refused (400 `INVALID_INPUT`) for an unknown code, and refused with a `name` (a typed place cannot be a territory). `cities` entries `{ parentKind: 'territory', code, name }` and a `listKey` beginning `t:` are accepted under the PL4 rules. Responses order `places` country, state, park, territory, then code in byte order, and the database `ORDER BY` equals the contract comparator.
R13. **Map derivation.** `deriveTravelMap` emits a regular fact of kind `territory` for every territory place (Past/Upcoming rule, earliest-dated item wins, unchanged), counts it in `counts.territories`, and ignores a territory code outside the catalog (no fact). Items with no territory produce exactly the facts they produced before.
R14. **Weight and phone.** The generated World module and the rendered World map stay inside the PL3-D3 budgets (module at most 480000 bytes; the map's raw HTML at most 600000 and gzip at most 200000) AND the rendered World map's raw HTML grows by at most 40000 bytes over the HEAD figure recorded at G0 (T7). The full /travel page grows by at most 5 percent over HEAD measured on the same fabricated database (Evidence). Geometry stays server-only: no client file imports `mapWorld.ts`.
R15. **Privacy and money.** No money figure in any tracked file or commit message. Fixtures use only the generic names "Zqtown" and "Zqville" and the territory names above; no owner trip name or town appears in any new test. A territory save touches no money column.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/1795000000000_trip_territories.sql` | `trip_places` kind CHECK, code-shape CHECK, city shape and city-key shape CHECKs admit `territory`; `geocode_cache.parent_kind` CHECK admits `territory` | widening (Down lossy for territory rows and territory-parent city rows) |
| `db/schema.sql` | mirrors the migration | follows the migration |
| `packages/contracts/placesTerritories.ts` (new) | `PLACE_TERRITORIES`, `PlaceTerritory` | additive |
| `packages/contracts/places.ts` | `PlaceKind` + `'territory'`, lookups, `PLACE_TERRITORY_COUNT`, `PlaceCountsSchema.territories` | breaking (controlled; strict schema, every consumer in this repository) |
| `packages/contracts/trips.ts` | place request/response kinds admit `territory` (no typed name); place order; | additive |
| `packages/contracts/travelCities.ts` | `CityParentKind` + `'territory'`, key letter `t`, parent rules, label | additive |
| `packages/contracts/travel.ts` | `counts.territories`, fact kinds admit `territory`, derivation | breaking (controlled; same consumers) |
Details in `CONTRACT.md`. `packages/contracts/placesCatalog.ts` is NOT touched.

## Conventions this task must honor
- **Sign / money:** no amount is read, written or displayed. Coordinates: latitude positive north, longitude positive east, decimal degrees; the pair is always (latitude, longitude) in the catalog, the contracts and `projectWorld(p, lat, lon)`; a swapped pair is a defect (the anchor test PL5-M3 guards it).
- **Rounding:** catalog points are stored as written (at most 4 decimals), no re-rounding; outline paths are rounded once to a hundredth of a map unit by the existing generator step, unchanged; the city key rounds `lat×100` and `lon×100` half away from zero once, as PL4 R3.
- **Landscape and exclusions:** not applicable to the ledger; no transaction is read. Trip money columns are unchanged by a territory save (asserted).
- **Null semantics:** `sovereign` null means "no sovereign asserted", never "unknown"; `counts.territories` is a real 0, never absent; a territory with no outline is pin-only, never an outline with an empty path; `pinless` is absent, never false.
- **Dates in tests:** literals far from any clock (2001 Past, 2097 to 2099 Upcoming) and a literal `today` in pure tests; no `Date.now()`.
- **Determinism:** no network, no live geocoder: every outbound call goes through a stubbed `fetch`; the map tests run on the committed generated modules, not on a fresh generation.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Postgres on localhost with `psql`, `createdb`, `dropdb` on PATH | **yes** | existing local Postgres | `psql -d postgres -Atc "select 1"` prints `1` | filled at G0 |
| T2 | node-pg-migrate runs on a throwaway DB (tree before the task) | **yes** | `npx node-pg-migrate` (devDependency) | `createdb b8_pl5_probe && DATABASE_URL=postgresql://localhost/b8_pl5_probe npx node-pg-migrate up -m migrations >/dev/null; echo "exit=$?"; dropdb b8_pl5_probe` prints `exit=0` | filled at G0 |
| T3 | Integration guard accepts `b8_pl5_throwaway` | **yes** | existing `apps/web/lib/testDbGuard.setup.ts` | after the new migration only: `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_pl5_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/travel/travelMap.test.ts); echo "exit=$?"` prints `exit=0` | filled at G0 |
| T4 | world-atlas 10m, 50m, 110m, us-atlas and d3-geo installed (the generator reads them) | **yes** | existing devDependencies | `node apps/web/scripts/buildPlacesMap.mjs --check; echo "exit=$?"` prints `exit=0` on the tree before the task | filled at G0 |
| T5 | `packages/contracts/placesTerritories.ts` and the four new test files DO NOT exist yet | **yes** (created by this task) | n/a | `ls packages/contracts/placesTerritories.ts 2>&1 | grep -c "No such file"` prints `1` | filled at G0 |
| T6 | Node can import the generated `.ts` modules by type stripping (the generator already does) | **yes** | existing Node | the HEAD fingerprint command below prints `195 <64 hex>`; the orchestrator records the hash here and pastes it into the implementer's brief | filled at G0 |
| T7 | HEAD size of the rendered World map | **yes** | existing test | `(cd apps/web && npx vitest run lib/places/mapDetail.test.ts 2>&1 \| grep "PL3-D3 measured")` prints the JSON; record `world raw` and `world gzip` | filled at G0 |
| T8 | Network access | **NO** | no command may need it | n/a | n/a |

**HEAD fingerprint command (T6)**, run on the tree before any edit and again at G2; the two outputs must be identical:
`node --input-type=module -e "import {createHash} from 'node:crypto'; const {mapWorld}=await import('./apps/web/lib/places/mapWorld.ts'); const {PLACE_COUNTRIES}=await import('./packages/contracts/placesCatalog.ts'); const o=PLACE_COUNTRIES.filter(c=>mapWorld.outlines[c.code]).map(c=>c.code+'='+mapWorld.outlines[c.code]).join('\n'); console.log(PLACE_COUNTRIES.length, createHash('sha256').update(o).digest('hex'))"`

## Acceptance commands
All run under `bash` from the repo root `/Users/andreianpilogov/Documents/b8/app`. Set once: `U=postgresql://localhost/b8_pl5_throwaway`. Files marked (new) are created by this task; a missing file makes vitest exit non-zero, which is intended. Test ids are `PL5-<kind><n>`. Minimum counts are read from the vitest summary line `Tests  <n> passed`.

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")` | `exit=0` |
| 2 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l)` | `0` |
| 3 | `npm run lint; echo "exit=$?"` | `exit=0` |
| 4 | `(cd apps/web && npx vitest run ../../packages/contracts/placesTerritories.test.ts ../../packages/contracts/places.test.ts ../../packages/contracts/travel.test.ts ../../packages/contracts/trips.test.ts ../../packages/contracts/travelCities.test.ts); echo "exit=$?"` | `exit=0`; PL5-C1 to PL5-C14 pass (`placesTerritories.test.ts` new, at least 40 tests); the four existing files edited only where an assertion pins the old `counts` key set, the old kinds or the old place order (each edit reported) and green |
| 5 | `node apps/web/scripts/buildPlacesMap.mjs --check; echo "exit=$?"` | `exit=0` (`mapWorld.ts` and `cityList.ts` equal a fresh generation; stdout names the territory outlines and the pin-only list) |
| 6 | `node apps/web/scripts/buildPlacesMap.mjs --verify; echo "exit=$?"` | `exit=0`; stdout contains the line `territory: 46 checked,` and `verify OK` |
| 7 | the T6 fingerprint command | the same line as recorded at G0 (`195 <hash>`): all 195 country outlines byte-identical |
| 8 | `git diff --quiet HEAD -- packages/contracts/placesCatalog.ts apps/web/lib/places/mapUs.ts apps/web/lib/places/mapUsCities.ts apps/web/lib/places/mapWorldCities.ts apps/web/scripts/data/naturalEarthCities.json apps/web/app/globals.css; echo "exit=$?"` | `exit=0` (catalog, US map, city layer, extract and the global CSS untouched) |
| 9 | `(cd apps/web && npx vitest run lib/places/territoryMap.test.ts lib/places/placesMap.test.ts lib/places/mapDetail.test.ts lib/places/mapCitiesUi.test.ts lib/placePlansUi.test.ts lib/places/placesFill.test.ts lib/places/pinTips.test.ts lib/places/outlineTips.test.ts lib/places/cityPins.test.ts); echo "exit=$?"` | `exit=0`; PL5-M1 to PL5-M16 pass (`territoryMap.test.ts` new, at least 40 tests); existing tests edited only where named in "Hashes" below |
| 10 | `(cd apps/web && npx vitest run lib/places/cityList.test.ts lib/places/geocode.test.ts lib/places/travelCitiesUi.test.ts lib/places/territoryUi.test.ts); echo "exit=$?"` | `exit=0`; PL5-L1 to PL5-L6 (added to `cityList.test.ts`), PL5-G1 to PL5-G3 (added to `geocode.test.ts`) and PL5-U1 to PL5-U12 (`territoryUi.test.ts` new, at least 20 tests) pass |
| 11 | `dropdb --if-exists b8_pl5_throwaway; createdb b8_pl5_throwaway && DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; echo "up=$?"; psql -d b8_pl5_throwaway -Atc "select name from pgmigrations order by id desc limit 1"` | `up=0`, then `1795000000000_trip_territories` |
| 12 | Migration constraint block (Block A below) | prints exactly the expected lines |
| 13 | Migration down/up block (Block B below) | prints exactly the expected lines |
| 14 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/trips/territories.test.ts); echo "exit=$?"` | `exit=0`; PL5-I1 to PL5-I14 pass (new, at least 20 tests) |
| 15 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts); echo "exit=$?"` | `exit=0`, no failed file. Known pre-existing and to be recorded as such, nothing else: the seven `travelYear.test.ts` failures since `b66ba48` (H-PL4-a) |
| 16 | `(cd apps/web && npx vitest run); echo "exit=$?"` | `exit=0`, no failed file; record the exact `Test Files` and `Tests` counts against the GATES.md baseline plus the new files. Known pre-existing: `yearEndMoves.test.ts` fails on the 1st of a month; `loyaltyRedemptions.test.ts` can trip on a log timestamp containing `22.22` |
| 17 | `git diff --stat HEAD -- package.json apps/web/package.json packages/contracts/package.json package-lock.json \| wc -l` | `0` (no dependency change) |
| 18 | `git status --porcelain \| grep -v "^??" \| awk '{print $2}' \| grep -E "\.(ts\|tsx\|sql\|md\|mjs)$" \| xargs grep -nE "[$][0-9]" \| wc -l` | `0` (no currency-looking figure in a modified tracked file) |
| 19 | `grep -c "'territory'" packages/contracts/placesTerritories.ts` | `0` (the catalog file names no kind: the data file is data only) |
| 20 | `grep -rln "lib/places/mapWorld" apps/web/components apps/web/app --include=*.tsx \| xargs grep -ln "use client" \| wc -l` | `0` (no client file imports the geometry) |
| 21 | `npm run build; echo "exit=$?"` | `exit=0` |

**Block A (migration constraints, command 12)**
```
P="psql -d b8_pl5_throwaway -v ON_ERROR_STOP=1 -Atq"
$P -c "INSERT INTO trips (name) VALUES ('ZQPL5')"
ins(){ $P -c "INSERT INTO trip_places (trip_id,place_kind,place_code,place_name,parent_kind,lat,lon,geo_source,city_key) SELECT id,$1 FROM trips WHERE name='ZQPL5'" >/dev/null 2>&1; echo -n "$? "; }
ins "'territory','pf',NULL,NULL,NULL,NULL,NULL,NULL"                                   # lower-case code
ins "'territory','PF','Zqtown',NULL,NULL,NULL,NULL,NULL"                               # a typed name on a territory
ins "'territory','PF',NULL,'territory',NULL,NULL,NULL,NULL"                            # city column on a territory row
ins "'territory','PF',NULL,NULL,-17.5,-149.5,NULL,NULL"                                # coordinates on a territory row
ins "'city','PF','Zqtown','planet',NULL,NULL,'unresolved',NULL"                        # unknown parent kind
ins "'city','PF','Zqville','territory',-17.54,-149.57,'list','c:PF:-1754:-14957'"     # key letter says country
ins "'city','PF','Zqville','territory',-17.54,-149.57,'list','s:PF:-1754:-14957'"     # key letter says state
ins "'city','PF','Zqville','territory',-17.54,-149.57,'list','t:PN:-1754:-14957'"     # key code is not the parent's
ins "'island','PF',NULL,NULL,NULL,NULL,NULL,NULL"                                      # unknown kind
echo
ins "'territory','PF',NULL,NULL,NULL,NULL,NULL,NULL"                                   # valid
ins "'territory','PF',NULL,NULL,NULL,NULL,NULL,NULL"                                   # same territory twice: duplicate
ins "'city','PF','Zqtown','territory',NULL,NULL,'unresolved',NULL"                     # valid city under a territory
ins "'city','PF','ZQTOWN','territory',NULL,NULL,'unresolved',NULL"                     # same name, other case: duplicate
ins "'city','PF','Zqville','territory',-17.54,-149.57,'list','t:PF:-1754:-14957'"      # valid listed city
ins "'city','PF','Zqtown','state',NULL,NULL,'unresolved',NULL"                         # same code, other parent kind: allowed
echo
$P -c "SELECT count(*) FROM trip_places WHERE place_kind='territory'"
$P -c "SELECT count(*) FROM trip_places WHERE place_kind='city'"
$P -c "INSERT INTO geocode_cache (parent_kind,parent_code,name_key,outcome,lat,lon) VALUES ('planet','PF','zqtown','found',-17.5,-149.5)" >/dev/null 2>&1; echo "cache_bad_parent=$?"
$P -c "INSERT INTO geocode_cache (parent_kind,parent_code,name_key,outcome,lat,lon) VALUES ('territory','PF','zqtown','found',-17.5,-149.5)" >/dev/null 2>&1; echo "cache_ok=$?"
```
Expected output, line by line: `1 1 1 1 1 1 1 1 1 `, then `0 1 0 1 0 0 `, then `1`, then `3`, then `cache_bad_parent=1`, then `cache_ok=0`.

**Block B (migration down and up with data, command 13)** (run directly after Block A on the same database)
```
$P -c "INSERT INTO trip_places (trip_id,place_kind,place_code) SELECT id,'country','FR' FROM trips WHERE name='ZQPL5'"
DATABASE_URL=$U npx node-pg-migrate down -m migrations >/dev/null; echo "down=$?"
$P -c "SELECT count(*) FROM trip_places"
$P -c "SELECT count(*) FROM trip_places WHERE place_kind='territory' OR parent_kind='territory'"
$P -c "SELECT count(*) FROM geocode_cache WHERE parent_kind='territory'"
$P -c "INSERT INTO trip_places (trip_id,place_kind,place_code) SELECT id,'territory','PF' FROM trips WHERE name='ZQPL5'" >/dev/null 2>&1; echo "territory_after_down=$?"
$P -c "INSERT INTO trip_places (trip_id,place_kind,place_code,place_name,parent_kind,geo_source) SELECT id,'city','PF','Zqtown2','territory','unresolved' FROM trips WHERE name='ZQPL5'" >/dev/null 2>&1; echo "city_territory_after_down=$?"
DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; echo "up=$?"
$P -c "SELECT count(*) FROM trip_places"
```
Expected output, line by line: `down=0`, `2` (the country row and the one city whose parent is a state survive), `0`, `0`, `territory_after_down=1`, `city_territory_after_down=1`, `up=0`, `2`.

### Hashes (what re-pins and what must not)
- `mapUs.ts`, `mapUsCities.ts`, `mapWorldCities.ts`: byte-identical (acceptance #8). Every US-view hash in `placePlansUi.test.ts` (PL2-UI2 'us') and `mapCitiesUi.test.ts` (PL3-W1 'us') is unchanged.
- PL2-UI2 'world' hashes are re-pinned exactly once, because the World render's path data and outline element set change; the test comment records the date and PL5.
- PL3-W1 'world' (`HEAD_NORMALISED['world null']` and `['world 9']`) keep their HEAD values. The normaliser is extended to strip the territory outline elements (by their codes, named in the test, and asserted to be exactly the set in R5) and the path data it already strips; the test asserts the number of stripped territory elements equals the number of territory codes in `mapWorld.outlines`, so a stray element cannot hide. Any other change to the World markup fails PL3-W1.
- The existing `drawnRows` helper in `mapCitiesUi.test.ts` (it looks a row's place up in the three catalogs) is extended to the territory catalog; no other existing assertion changes.

## Negative controls
| # | Rule | Input that must be rejected or excluded | Asserted by |
|---|---|---|---|
| 1 | Ticking France fills no territory (R6, PL3b rule extended) | a France-only visit, Everyone view and focus view: the fill map has the key `FR` and none of GF, RE, GP, MQ, YT, BQ, SJ, PF, NC, WF, BL, MF, PM | #9 (PL5-M6) |
| 2 | Ticking a territory fills no sovereign (R6) | a visit to each of the 46 codes alone: the fill map holds exactly that code and no country code; a Greenland-only visit leaves `DK` unfilled; a Hong Kong-only visit leaves `CN` unfilled | #9 (PL5-M6) |
| 3 | The Countries count stays the 195 sovereign states (D2, R2) | an item with PF and FR: `counts.countries` is 1 and `counts.territories` is 1; `PLACE_COUNTRIES.length` is 195 and holds none of the 46 codes; `PLACE_COUNTRY_COUNT` is 195; `placesCatalog.ts` is untouched | #4 (PL5-C2, C9), #8 |
| 4 | A territory is not a typed place (R3, R12) | `{ kind: 'territory', code: 'PF', name: 'Zqtown' }` in `places`, and a territory row with a `place_name` | #4 (PL5-C5), #12 (Block A line 2), #14 (PL5-I3) |
| 5 | Territory codes are catalog codes only (R12) | `{ kind: 'territory', code: 'FR' }`, `{ kind: 'territory', code: 'XX' }`, a lower-case `pf`, and a country code with kind `territory` | #4 (PL5-C4), #14 (PL5-I2) |
| 6 | No code is shared between territories and countries (R1) | any code present in both `PLACE_TERRITORIES` and `PLACE_COUNTRIES`; a duplicate territory code; a non-null `sovereign` not in the Countries catalog | #4 (PL5-C1) |
| 7 | A carved piece lives in one place only (R5) | the first sub-path of each territory outline occurring inside `otherLand`, inside any country outline, or inside another territory's outline | #9 (PL5-M2) |
| 8 | Country outlines and the frame do not move (R5) | any byte difference in the 195 outlines, `width`, `height`, `viewBox`, `scale`, `translate` from HEAD | #7, #9 (PL5-M1) |
| 9 | The unkeyed rest stays unkeyed (R5, exclusions) | an outline keyed by any exclusion: Antarctica, N. Cyprus, Somaliland, Siachen, Fr. S. Antarctic Lands, Heard I., S. Georgia, Indian Ocean Br. Ter., Gibraltar, Tokelau, Akrotiri, Bouvet, Clipperton | #9 (PL5-M2) |
| 10 | A territory point is on its territory (R4) | each point swapped (latitude and longitude exchanged) lands outside its 1:10m outline or its carve box; the Papeete point is in the South Pacific and a swap is not | #6, #9 (PL5-M3) |
| 11 | The US view ignores territories (R7, non-goals) | a Puerto Rico, a Guam and an American Samoa visit: `layoutPins` for the US view returns no row, `regionFills` for the US view holds no territory code, `mapUs.ts` unchanged | #9 (PL5-M5), #8 |
| 12 | A pin-only territory is never invisible (R7) | each pin-only territory visited by one member and shown in focus view: one filled row is drawn; an outlined territory in focus view draws none | #9 (PL5-M8) |
| 13 | A territory with an outline in focus view draws no filled pin, as countries (R7, PL1j) | a Greenland visit in focus view | #9 (PL5-M8) |
| 14 | The territory count is its own (R9) | the countsText of a member with 2 territories reads "2 of 46 territories" and the countries text is unchanged; the US map's accessible name is byte-identical | #10 (PL5-U3, U4) |
| 15 | A territory outline nobody visited offers "Plan a trip", prefilled with kind territory (R8) | an outline tip with no lines: `plan: { kind: 'territory', code }`; a visited one has no `plan` | #9 (PL5-M10) |
| 16 | A city key letter agrees with its parent kind (R11) | `c:PF:...`, `s:PF:...` as keys of a territory-parent city; a `t:` key whose code is a state code; `t:US:...` | #4 (PL5-C7), #12 (Block A lines 6 to 8), #10 (PL5-L2) |
| 17 | A US city still needs a state, and a territory is not the US (R10, PL4) | `{ parentKind: 'country', code: 'PR', ... }` is accepted by neither form; a Puerto Rico city is a territory city, never a state city; a Puerto Rico city does not mark the US visited | #4 (PL5-C8), #10 (PL5-L3) |
| 18 | The geocoder accepts a result only inside its territory (R11) | for parent `territory/PF`: a result with `country_code` `fr`; one with `us`; the request carries no `state` key | #10 (PL5-G1 to G3) |
| 19 | No existing city key or record changes (R11) | any difference in the `c:` and `s:` records of `cityList.ts` against HEAD (the test compares the sorted key list of HEAD, committed as a fixture of keys only, with the non-territory part of the new list) | #10 (PL5-L1) |
| 20 | Money is untouched (R15) | an item with a budget, a line and a charge keeps all three byte-identical across a territory save | #14 (PL5-I9) |
| 21 | Weight does not balloon (R14) | World map raw HTML above the HEAD figure plus 40000 bytes, or any PL3-D3 budget exceeded | #9 (PL5-M14) |
| 22 | A territory in the owner's real data is not required (R15) | the new test files name no real trip town | #9, #10, #14 (source scan, PL5-U12) |

## Evidence required
- Block A and Block B output, with their commands, pasted into EVIDENCE.md.
- The generator's printed lines: the territory outlines (count and codes), the pin-only list, the territory city records kept, and the `--verify` territory lines with every accepted-outside entry and its reason.
- The T6 fingerprint before and after (identical), and the T7 sizes before and after (`world raw`, `world gzip`, `mapWorld.ts` bytes).
- For each of the 46 territories, one line "code: outline | pin-only" (the generator's table), and the carve boxes' final values where they differ from this spec.
- A sample `GET /travel/map` body over fabricated data (one territory visit, one planned territory, one city under a territory, one pinless parent) validated by `TravelMapResponseSchema`.
- A headless probe report at a 390 px viewport and a desktop viewport, on a fabricated database: /travel World view (territory fills for a household of one, three and focus view; pin-only pins; tooltips and "Plan a trip" on a territory), the item form with Territory mode and a city under a territory, and /travel/[id]. It states `document.documentElement.scrollWidth <= 390`, the computed font size of every changed field is 16 px under `pointer: coarse`, the full /travel page's raw HTML bytes against HEAD measured on the same database (at most +5 percent), and shows one screenshot shrunk with `sips -Z 900` before reading.

## Failure modes to test
- A territory fill leaking into its sovereign (France with French Guiana was the PL3b bug; it must hold for all 46): the extent box matched too wide or too narrow, so the carve takes a piece of the mainland or leaves a piece in the parent.
- The carve emptying a country (a box that swallows every polygon of Norway or the Netherlands), or a box that matches no polygon (the generator must fail loudly, not skip).
- Mainland Norway reaching 71.2 N: the Svalbard box must not take Nordkinn, and the Jan Mayen box must not take the mainland.
- A piece present in both `otherLand` and a territory outline (drawn twice, double stroke), or dropped from both (a hole).
- Latitude and longitude swapped in the catalog; a representative point on the wrong island of a group (Bonaire versus Saba, Guadeloupe's two islands, Montserrat's evacuated zone); a point just off its 1:10m outline accepted without a listed reason.
- Code collisions: MS (Montserrat versus Mississippi) and NC (New Caledonia versus North Carolina) mapped by code alone in the fill, the tooltip key, the city parent check, the geocoder parent check or `isPlaceInCatalog`; `territory-<code>` and `state-<code>` row keys colliding.
- `XK` rejected by a regex or flag function that assumes ISO-assigned codes.
- `counts.territories` absent instead of 0; a territory added to `counts.countries`; the Countries denominator read from a combined array so it becomes 241.
- A territory kind missing from one `kind`-keyed map and crashing on read (an `undefined` catalog, an `ORDER BY` CASE that sorts it first, a `Record<PlaceKind, ...>` without the key): the readers of `trip_places` are `tripsStore.ts`, `travelStore.ts` and `lib/domain/travelItems.ts`.
- Focus view and a pin-only territory: no pin drawn at all (invisible), or a filled pin drawn for an outlined territory (the PL1j regression).
- Pins of tiny neighbouring territories (Sint Maarten, St. Martin, Anguilla; the British and US Virgin Islands) overlapping so one is unreachable: row separation and tooltips must still work for each row.
- A tooltip over a territory outline competing with a pin tip or a country tip (the outline of a carved territory sitting inside its parent's box), so the tip names the wrong place.
- A city with a territory parent dropped by the generator's catalog filter, or kept under the wrong parent (Cayenne under FR); a Kosovo city (ISO written `-99` in the extract, mapped to XK) lost; a city key colliding with an existing key.
- The geocoder sending `state=` for a territory, or `countrycodes=` with an upper-case or wrong code, or accepting a result whose country is the sovereign.
- The Down migration leaving a city row whose parent kind is `territory` (the restored CHECK would then fail), or deleting a city under a country or state.
- World HTML bloat: 46 more outline elements each carrying a tooltip payload repeated by the RSC stream; the budgets and the +40000 cap exist to catch it.
- The form's Country dropdown now holding territories (the Countries count is derived from kind, so it would still be right, but the label would lie): Territory is its own choice.
- A territory flag emoji that does not render for some codes (the string is correct; the test checks the string only).

## Scope guard (files allowed)
Create or edit:
- `migrations/1795000000000_trip_territories.sql`, `db/schema.sql`
- `packages/contracts/placesTerritories.ts` (new), `places.ts`, `trips.ts`, `travel.ts`, `travelCities.ts`, `index.ts` only if it does not already re-export the new module, and the contract tests `placesTerritories.test.ts` (new), `places.test.ts`, `travel.test.ts`, `trips.test.ts`, `travelCities.test.ts` (edit only to follow the new kind and the new count key)
- `apps/web/scripts/buildPlacesMap.mjs`, the generated `apps/web/lib/places/mapWorld.ts` and `cityList.ts`, `apps/web/lib/places/SOURCES.md`
- `apps/web/lib/places/fill.ts`, `pins.ts`, `planPins.ts`, `pinTips.ts`, `outlineTips.ts`, `flag.ts`, `geocode.ts`, `params.ts` only where a territory case is needed; tests `territoryMap.test.ts` (new), `territoryUi.test.ts` (new) and additions to `cityList.test.ts`, `geocode.test.ts`; edits to existing tests only where named in "Hashes" or where they pin the old counts shape
- `apps/web/lib/geocodeCacheStore.ts`, `apps/web/lib/tripsStore.ts`, `apps/web/lib/travelStore.ts`, `apps/web/lib/domain/travelItems.ts`, `apps/web/lib/travel/travelMap.ts`, `apps/web/lib/travel/travelPage.ts`
- the new integration test `apps/web/app/api/v1/trips/territories.test.ts`
- `apps/web/components/PlacesMap.tsx`, `PlacesMapZoom.tsx`, `PlacePlanPlace.tsx`, `TripItemForm.tsx`, `CityPlacePicker.tsx`, and the components that list an item's places or counts (find them with `grep -rln "placeFlag\|countsText\|travelPlaceLabel" apps/web/components apps/web/app`), `apps/web/app/travel/page.tsx`, `apps/web/app/travel/[id]/page.tsx`

Not allowed: `placesCatalog.ts`; `mapUs.ts`, `mapUsCities.ts`, `mapWorldCities.ts`; `apps/web/scripts/data/naturalEarthCities.json`; any other migration; `lib/fares/**`, fare watch files, loyalty files, the chat agent tool; `apps/web/app/globals.css`; any `package.json`, lockfile or `.gitleaksignore`; `.claude/**`; `plan/**` other than this task's own folder.

## Named test cases
Contract, `packages/contracts/placesTerritories.test.ts` (and the edited contract tests): PL5-C1 catalog shape (46 entries, unique codes, `^[A-Z]{2}$`, disjoint from the 195 country codes, sovereign in the Countries catalog or null, exactly TW, XK, EH null, names alphabetical under `Intl.Collator('en')`, coordinates within range and at most 4 decimals); C2 counts and sizes (`PLACE_TERRITORY_COUNT` 46, `PLACE_COUNTRY_COUNT` 195, the 195 untouched); C3 `PlaceKind` order and lookups (`isPlaceInCatalog`, `placeLookup` for `territory`, MS and NC resolve per kind); C4 place request (catalog code accepted; unknown code, lower case, country code with kind territory refused); C5 typed name refused for a territory; C6 place response order (country, state, park, territory, code in byte order) equals the comparator; C7 city key `t:` format, parse and round trip, letter and code agreement; C8 city parent rules (territory accepted, `country`+`PR` refused, US still needs a state); C9 `deriveTravelMap` territory facts, `counts.territories`, `counts.countries` unchanged, orphan code yields nothing, items without territories unchanged; C10 city under a territory (city fact, pinless parent, counted once); C11 territory on a past and an upcoming item (visited and planned facts, count 1); C12 `PlaceCountsSchema` strict with `territories` required; C13 `TravelMapResponseSchema` accepts territory facts in order and rejects an unknown kind; C14 `cityLabel` and flag parent for a territory.
Map, `apps/web/lib/places/territoryMap.test.ts`: PL5-M1 country outlines, frame and `otherLand` exclusions pinned to the HEAD fingerprint (the literal hash from T6); M2 outline set (the 18 named present, at most 20 pin-only, every other territory present, first sub-paths absent from `otherLand`, country outlines and other territories; no exclusion keyed); M3 every catalog point projects inside the World frame and inside or at the edge of its own outline's box (or, if pin-only, within 3 map units of its own parent region's piece), and a swapped point does not; M4 carved territories (GF RE GP MQ YT BQ SJ CX CC) have outlines whose boxes lie inside their carve boxes and the parent's outline box is not larger than at HEAD; M5 US view ignores territories; M6 fills (Everyone and focus; France versus all territories; each territory alone; sovereign untouched; ramp steps for k of n); M7 pin rows for visited and planned territories (key, order, glyph, hollow in focus view, colour); M8 pin-only always pinned, outlined territory not pinned in focus view; M9 pin tips (`territory-<code>` key, link, names); M10 outline tips (`outline-<code>`, lines, "Plan a trip" prefill kind territory); M11 `openParks` and park trees unaffected; M12 legend text unchanged; M13 accessible names (World gains territories, US byte-identical); M14 weight (PL3-D3 budgets and the +40000 cap against the T7 literal); M15 geometry server-only (no client file imports `mapWorld.ts`); M16 markup of a World map with no territory visit differs from HEAD only by the territory outline elements and path data (the PL3-W1 normalised hashes).
City list and geocoder: PL5-L1 non-territory records and keys unchanged (sorted-key fixture of HEAD); L2 keys `t:` unique and match R11; L3 territory anchors (San Juan under PR, Hong Kong under HK, Taipei under TW, Nuuk under GL, Papeete under PF, each found by search with its label "<name>, <territory name>"); L4 a Puerto Rico record is never offered under a US state; L5 the generator's territory count printed and at least 5; L6 search ranking and accent folding for a territory city. PL5-G1 query keys for a territory parent (`countrycodes` lower-case code, no `state`); G2 result accepted only when `country_code` equals the territory code; G3 cache key with parent kind `territory`.
UI, `apps/web/lib/places/territoryUi.test.ts`: PL5-U1 place picker offers Territory in catalog mode only; U2 typed-place mode offers Country and State only; U3 `countsText` reads "N of 46 territories", 0 shown, placed after countries; U4 chips and member rows show it; U5 flag and label strings for a territory (a code-only flag, name without a typed part); U6 City mode parent choice includes the territories as a third group, in-flow list, `min-h-11`; U7 a US city still needs a state; U8 city label under a territory ("<name>, <territory name>") with its flag; U9 fields `text-base sm:text-sm`; U10 existing country, state, park and city markup byte-identical; U11 item page lists territories after parks; U12 no new test file names an owner trip town or a contact in a user agent (source scan).
Integration, `apps/web/app/api/v1/trips/territories.test.ts` (scratch DB): PL5-I1 create with a territory place, read back in `places` with kind `territory` and no name; I2 unknown code, lower case, country code with kind territory: 400, nothing written; I3 a territory with a typed name: 400; I4 PATCH replace places keeps cities and territories round-trip; I5 `GET /travel/map`: territory fact, `counts.territories`, `counts.countries` unaffected; I6 city under a territory from the list (source `list`, 0 calls) and a typed one (geocoder stub, one call, query keys per R11); I7 a city whose parent is a territory counts and is `pinless` when alone; I8 the order of `places` equals the `COLLATE "C"` order with a territory present; I9 budget, lines and charges unchanged across a territory save; I10 item delete removes its territory rows; I11 read-scope token refused for write, unauthenticated 401 (unchanged routes); I12 the three readers of `trip_places` do not throw on a territory row; I13 a country item with FR and a territory item PF never share a place identity; I14 MS and NC: a Montserrat territory place and a Mississippi state place on one item are two places, and a New Caledonia and a North Carolina likewise.

## Open questions for the owner (proposed defaults, not blockers)
1. Kosovo, Taiwan and Western Sahara are included as territories with no sovereign asserted, because you listed them. Default: include as written; the catalog says nothing about their status.
2. Gibraltar and Tokelau are outside because the world map does not draw them at 1:50m. Default: leave out (a pin-only entry each is a one-line follow-up).
3. The Territories count sits right after Countries in chips and the World map's accessible name ("3 of 46 territories"). Default: as written; every existing counts string gets a new part, so a few existing tests are edited.
4. The six existing pin-only countries (MC, MV, NR, SM, TV, VA) are invisible in focus view today, because focus view draws no filled country pins and they have no outline. This task fixes that for territories only. Default: leave the six as they are and record a nit.
5. One code covers several islands: Caribbean Netherlands (BQ), Svalbard & Jan Mayen (SJ), St. Helena (SH, which includes Ascension and Tristan da Cunha as the ISO code does). Default: one territory each, one pin at the main settlement.
6. Christmas Island and the Cocos (Keeling) Islands are two territories (two ISO codes) although the atlas draws them as one feature. Default: two, carved by box.
7. A town in a territory is a City (PL4), not a typed place. Default: as written; typed places inside territories are out.

## Rollback
Revert the application code first (nothing may read or write a `territory` row or kind). Back up before the Down, to a path outside the repository: `\copy trip_places TO '<path outside the repo>/trip_places.csv' CSV HEADER` and `\copy geocode_cache TO '<path outside the repo>/geocode_cache.csv' CSV HEADER`. Then `npx node-pg-migrate down -m migrations`: it deletes every `trip_places` row with `place_kind = 'territory'` and every city row whose parent kind is `territory`, deletes `geocode_cache` rows with parent kind `territory`, and restores the previous kind, code-shape, city-shape, city-key and parent-kind CHECKs. Catalog places, typed places and the cities under countries and states survive. The Up rewrites no row, so it needs no backup. Restoring deleted rows afterward is possible only by re-adding them through the application (the CSV is the record). Regenerate the maps with `git checkout` of `mapWorld.ts` and `cityList.ts`, or run the generator on the reverted catalog; acceptance #5 then passes.
