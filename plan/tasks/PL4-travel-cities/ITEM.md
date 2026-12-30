# PL4 — Cities as travel places

**Origin:** owner, 2026-12-29: travel items should also hold cities (a recent trip took in three national
parks plus a Texas city and a New Mexico town). Follows TV1 (travel items, `trip_places`) and PL3 (bundled
Natural Earth cities on the map). Outside ROADMAP §5.

**Tier: Full** (BUILD.md A8). New place kind in `trip_places` (migration + `packages/contracts/travel.ts` /
places catalog types) and a new OUTBOUND surface (geocoder). Stated to the owner 2026-12-29.

**Today:** a travel item can already hold a typed place inside a catalog country or US state ("Type a place" in
`TripItemForm` via `PlacePlanPlace`); it pins and counts as its parent. The bundled city list
(`apps/web/scripts/data/naturalEarthCities.json`, ~3.1k rows, used for map labels) has the Texas city but not the New Mexico town.

**Owner answers (2026-12-29, orchestrator's recommended option chosen on both):**
- D1 Real city pins: a new "City" place kind. The person searches the bundled city list or types any town (with
  its country, and US state for a US town); each city gets its OWN pin at its coordinates on the /travel map, and
  the per-member counts gain a Cities count.
- D2 Unlisted towns: when a typed city is not in the bundled list, the server looks up its coordinates ONCE from
  OpenStreetMap Nominatim (city name + state/country sent) and stores them. Listed cities never call out.

## Required behaviour
1. **Add a city** in the travel item form (Places): a City option with a search over the bundled cities (name,
   with flag + country / US state shown to disambiguate, e.g. two Springfields) and a "not in the list" path that
   takes a typed name + country (+ US state when the country is US). Fields `text-base sm:text-sm`.
2. **Storage:** spec decides (e.g. `place_kind 'city'` in `trip_places` with parent country/state code, typed
   name, `lat`/`lon`, and a source: list | geocoded | unresolved). Uniqueness per item: same city once.
3. **Geocoding (D2):** server-side only, at save, at most once per distinct (name, parent); result cached/stored
   so the same town never calls out twice. Nominatim policy: ≤1 request/second, identifying User-Agent with a
   GENERIC app name (never the owner's name or email), timeouts, no retry storms. Failure or no match → the city is
   saved anyway, pinned on its parent (state/country) as today, marked unresolved; a later save may retry. Tests
   never hit the network (stubbed fetch), like `lib/fares/serpApi.ts` and `lib/mortgageRatesFetch.ts`.
   Result must fall inside its parent (country/US state) or it is rejected as no-match.
4. **Map:** each city pin at its coordinates (visited filled / planned hollow, member colour, same rules and
   dedupe as other kinds; person filter `who` applies); pin tooltip (PL1g/PL1i) lists the city with its item link.
   Pin shape distinct from country/state pins and park trees. Cities shown at every zoom (they are the household's
   own places, not the rank-filtered label layer).
5. **Counts:** member chips / counts gain Cities (distinct visited cities per member).
6. **Labels/lists:** "Chicago, Illinois" style everywhere places are listed (/travel lists, /travel/[id], form chips),
   with the parent's flag (PL1k).
7. **Existing typed places** (TV1 `place_name` rows): spec must state what happens (default proposal: they stay
   typed places pinned on the parent, untouched; the owner can re-add one as a City). Open question to the owner
   only if the spec finds a reason to convert.
8. Phone: no sideways scroll at 390 px; geometry stays server-only; gift surface: if a route is added, registry
   + HTTP script PAGES/ROUTES. No figures in tracked files; fixtures use generic example towns.

## Out of scope
Reverse geocoding, autocomplete from the geocoder (search is over the bundled list only), cities in the fare
watch destinations, the chat agent tool, editing coordinates by hand.
