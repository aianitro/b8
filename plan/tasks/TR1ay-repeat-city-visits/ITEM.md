# TR1ay — The same city can appear again on one travel item at different dates

**Origin:** owner, 2027-01-01: "travel: remove restriction to add the same city in trip 2 or more times if it's different
dates". Today one item holds a city at most once: unique index `trip_places_trip_place_key` (trip_id, place_kind,
place_code, parent_kind, lower(place_name)) and the contract's "must not name a place twice" / "strictly ascending and
distinct" rules in `packages/contracts/trips.ts` (+ `travelCities.ts`). TR1av ITEM listed "several separate visits to one
place on one item" as out of scope; this task takes it up. Outside ROADMAP §5.

**Tier: Full** (BUILD.md A8): unique index change (migration) and contract identity/order rules. Stated to the owner
2027-01-01.

**Owner answers (2027-01-01):**
- D1 Scope: CITIES ONLY (list cities and typed towns in `cities`). Countries, territories, states, parks stay once per item.
- D2 Rule: a city may appear again only when EVERY copy of it on the item has a visit date and no two copies' date ranges
  overlap (single day = a one-day range; 14–18 Mar and 16–20 Mar refused; 14–18 Mar and 18–20 Mar overlap on the 18th and
  are refused — spec confirms the inclusive reading). Two undated copies, or one dated + one undated, are refused. Enforced
  in the contract AND in the DB (e.g. exclusion constraint over a daterange, or trigger; spec's call, consider btree_gist
  availability on prod PG).
- D3 Period edit: when a period edit clears visit dates (TR1u/TR1av rule) and leaves two or more undated copies of one
  city, they MERGE into one undated city in the same transaction; it stays on the list (`on_list`) if any copy was shown.
  The Apply panel that names what it would clear also says the copies merge.
- D4 Display: each visit is its own Places line with its own date and its own Route stop number (Paris → Lyon → Paris is
  three numbered stops); the Route map draws each as a separate stop in date order.

## Required behaviour
1. Storage: no duplicate-city-without-dates possible; non-city rows keep today's uniqueness exactly.
2. Identity: everything that finds a city by name/parent today (keep-on-absent dates in replaceCities, the list eye
   toggle PATCH `/api/v1/trips/[id]/city-list`, × with Undo, Route numbers `lib/travel/routeNumbers.ts`, route points,
   New-place marks `lib/travel/newPlaces.ts`, map pins/tips, list-row lines) must work per visit. Spec decides how a visit
   is addressed (e.g. city identity + start date) and keeps older clients' writes safe (no wiped dates, no accidental
   merge).
3. Adder: the Add form and "+ Add place" allow picking a city already on the item; the new copy needs a date before save
   (message names the rule without echoing the place). Fields `text-base sm:text-sm`.
4. Counts, map shading and New marks: a repeated city counts once (it is one place visited); its earliest visit decides
   New/first-visit labels.
5. List rows on /travel: a repeated city is named once on its line.
6. Gift masking / chat tool / fare watch: unchanged; spec confirms.
7. Phone: no sideways scroll at 390 px. No figures in tracked files.

## Out of scope
Repeating countries/states/parks/territories, per-member visit dates, times of day.

**Owner answer (2027-01-01, on spec A0-1):** D5 a period edit that clears one copy while another copy of the city stays
dated REMOVES the cleared copy; the dated copies stay; the Apply panel says so before applying.

**Owner answer (2027-01-01, on G3 N1):** D6 back-to-back visits to one city with nothing between stay ONE Route stop (existing collapse rule); the earliest line carries the number, the later line shows none. A visit absorbed by a home bookend shows no number.
