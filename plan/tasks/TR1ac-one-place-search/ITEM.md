# TR1ac — One search box for a travel item's places

**Origin:** owner, 2026-12-31: "travel: places selection in trip is UX mess - options 'Country, park,
state' vs 'City' and then 'From list' with 'Type a place'. Find smooth solutions". Orchestrator offered
three designs; owner chose **"One search box"**. Outside ROADMAP §5.

**Tier: Light** (BUILD.md A8). UI only: no contract, schema, migration, money arithmetic or outbound
surface. The existing routes stay (`GET /api/v1/travel/cities/search`, the trips PATCH/POST with
`places` / `cities`); no route, loader or store change expected. Rewrites three components and breaks
markup-pinning tests, so over the tweak lane's size. Stated to the owner 2026-12-31.

## Today (the problem)
`TripPlaceAdder` (shared by the Add form on /travel and "+ Add place" on /travel/[id]) asks three
choices before anything is added: switch "Country, state or park | City"; inside the first, switch
"From the list | Type a place" (`PlacePlanPlace`), then Kind + Place selects and an Add place button;
inside City, a search plus a "Not in the list" path (`CityPlacePicker`). "Type a place" and City's
"Not in the list" do nearly the same job (typed name + country / US state).

## Required behaviour
1. **One field, no switches.** `TripPlaceAdder` shows one labelled search field "Add a place"
   (placeholder like "Country, state, park or city"). Both mode switches, the Kind/Place selects and
   the Add place button are gone.
2. **Mixed results** appear in the page flow below the field (PL4 rule: a plain list, never a hover
   menu), each row a button ≥ 44 px tall below `sm`, with an icon and a muted kind word:
   - catalog countries + territories (flag; word "Country" — a territory reads as a country, PL5a),
     US states (word "US state"), national parks (the green fir tree from `lib/places/pinGlyph.ts`;
     word "National park") — matched **client-side** from the contracts catalog (already in the
     bundle), from the first typed character, prefix matches before contains, case- and
     accent-insensitive;
   - bundled cities from the existing search route (two characters or more, after the existing
     pause), showing the parent's flag and label as today (word "City").
   Catalog rows come before city rows within the same match strength; cap the list at a sensible
   number (spec-writer to fix it). Arrow keys move, Enter picks, Esc clears.
3. **A pick adds at once** (no separate Add button): catalog row → `onAddPlace({kind, code})`;
   city row → `onAddCity` exactly as today. The field clears and keeps focus for the next place.
   A refused pick (already on the item) shows the caller's sentence inline, as today.
4. **Not found → add what you typed.** Once the text is two characters or more, the last row is
   always "+ Add “<typed>” as a new place…". Choosing it reveals the parent choice the city picker's
   typed path has today (country list; United States swaps in a US state choice; territories group;
   Antarctica excluded by the contract) and an Add button; it adds a **typed city** via `onAddCity`
   (looked up on save, pinned on the parent if the lookup fails, as PL4 does).
5. **Typed places (PL2a) are no longer created** from this picker. Existing typed places on items
   still show, date, and remove as today; the data kind and routes are untouched.
6. **Rules kept:** 16 px fields below `sm`, no sideways scroll at 390 px, duplicate refusal by the
   caller, the city list never enters the browser bundle (PL4 acceptance #18), busy disables.
7. Components no longer used (`PlacePlanPlace`, parts of `CityPlacePicker`) are removed or folded in;
   tests that pinned the old markup (incl. the Add form SHA-256 pin, TR1w acceptance #3) are updated
   deliberately and named in GATES.md.

## Out of scope
Server-side catalog search, changing the search route, geocoder behaviour, the item page's place list.
