# TR1aw — A travel item is an Air trip or a Car trip, and its Route starts (and ends) at home

**Origin:** owner, 2027-01-01: "travel: add 2 types of trip - air and car, which defines route (from some airport or
home)". Builds on the Route map (TR1as `76615fb`) and flights on an item (TR1at `03adb59`). Home airports exist only in
fare watch (`fare_settings.home_airports`, FW1). No home location is stored anywhere today. Outside ROADMAP §5.

**Tier: Full** (BUILD.md A8): new column(s) on the travel item plus a household home-city setting (migration), and
contract changes (`packages/contracts/trips.ts` / `travel.ts`, and wherever the home city setting lives). Stated to the
owner 2027-01-01.

**Owner answers (2027-01-01):**
- D1 Home for Car trips: ONE household home city, set once on /travel, picked from the bundled city search
  (`GET /api/v1/travel/cities/search`, PL4). Every Car trip's Route starts there.
- D2 Air start: each Air trip picks ONE of the fare-watch home airports (default: the first in the list). The Route
  starts at that airport even before any flight is added.
- D3 Round trip: the Route always closes with a last leg back to the start (home city for Car, the departure airport for
  Air). Air: the outbound and return legs are drawn as flight arcs (TR1at style); Car: as road/place arcs.
- D4 Type optional: no backfill; an untyped item's Route is exactly today's (TR1as/TR1at, byte-identical). The Add form
  and the item page offer Air / Car / none.

## Required behaviour
1. **Storage:** nullable trip mode on the travel item (`air` | `car`, DB CHECK); nullable departure airport code for Air
   (spec decides whether it must be one of the current home airports at write time, and what happens to a stored code
   later removed from fare watch: recommended keep it, it is still a real airport). Household home city stored once
   (spec decides where: a singleton like `fare_settings`, keyed the same way PL4 city rows are resolved, with its point).
2. **Contract:** additive optional/nullable fields on item read/write shapes; keep-on-absent on write so an older client
   cannot wipe a stored mode. New settings route (or extension of an existing one) for the home city.
3. **Route (D2, D3):** start stop prepended and the same point appended as the last stop; labelled "Home · <City>" /
   "<CODE> · <City>". Rules for interaction with existing stops: if the first flight already departs from the chosen
   airport, no duplicate (the S5 same-point collapse may already cover it; spec confirms); an Air trip whose first flight
   departs elsewhere: spec decides (recommended: still start at the chosen airport, no invented arc between them drawn
   as a flight). A Car trip with no home city set, or an Air trip with no home airports: Route as today plus a short
   inline hint to set it, never a point at (0, 0). The "two or more stops" rule (TR1as D4) counts the start/return.
4. **UI:** mode control in the Add form and inline on /travel/[id] (same inline-save pattern as TR1w); airport picker
   shown only for Air and only listing home airports; the home city setting reachable from /travel (e.g. beside the fare
   watch dialog). Fields `text-base sm:text-sm`. An optional small mode icon (plane / car) on the /travel list row is
   the spec's call.
5. **Gift masking / chat tool / fare watch:** fare watch behaviour unchanged. Spec confirms the home city is not emitted
   on any gift-masked surface and that no new text-bearing page/route skips the gift surface registry.
6. Phone: no sideways scroll at 390 px. No figures in tracked files. The owner's real home city never goes into the repo
   (tests and notes use fabricated cities).

## Out of scope
Road routing / driving distances, multiple home cities, per-member homes, mixed air+car legs on one item, one-way trips
(D3 says always return), changing fare watch.
