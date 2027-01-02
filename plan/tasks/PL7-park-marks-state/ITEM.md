# PL7 — A single-state national park marks its state on the travel map

**Origin:** owner, 2027-01-01: "travel: planned trip to Rocky Mountain NP so it's marked as planned on main map, but
Colorado state isn't marked". Outside ROADMAP §5.

**Cause [CODE]:** `deriveTravelMap` (`packages/contracts/travel.ts`) yields a parent-state fact only for a city (PL4). A
catalog park (`PLACE_PARKS`, `placesCatalog.ts`, each with `states: [...]`) yields only its own park fact, so its state
gets no pin, no fill and no count, whether the item is past or upcoming.

**Tier: Full** (BUILD.md A8): changes the contract's derivation rule and the chip state counts. No migration expected.
Stated to the owner 2027-01-01.

**Owner answers (2027-01-01):**
- D1 Only a park whose catalog `states` has exactly ONE entry, and that entry a catalog US state (`isPlaceInCatalog('state', …)`),
  marks that state. Multi-state parks (Yellowstone WY/MT/ID, Great Smoky TN/NC, …) mark none; territory codes (AS, VI, …)
  mark none.
- D2 Shade AND count: the park's state counts in `counts.states` for a visited item, exactly as a city's parent state does.
  Applies to past items too, so existing state counts may rise.

**Orchestrator decision (reported to the owner; owner may override):**
- D3 The park-derived state fact is a REGULAR fact (no `pinless`), i.e. exactly as if the state had been added to the
  item. Reason: a pinless planned fact draws nothing on the map (`travelHollowPins` skips it, fills are visited-only), which
  is precisely the reported defect. So planned → hollow pin at Colorado; visited → filled pin + ramp/member fill, as a state
  added by hand. If the state is also on the item, or supported by a city, the facts merge (one fact per member, kind, code,
  status; a park support makes it non-pinless, like a typed place does today).

## Required behaviour
1. `deriveTravelMap`: for each item, each catalog park place whose catalog entry has exactly one state in `PLACE_STATES`
   adds that state as a supporting place (plain, not pinless), merged with the item's own places/cities by the existing
   `places` map. Label/earliest-item rules unchanged (the state fact's label follows `factLabel` for the state; spec decides
   whether a park visit date carries to the state's label — recommended: the same rule a city's parent uses today).
2. Counts follow from the facts (no separate code path). Multi-state and territory-state parks: byte-identical output to
   today.
3. Map, tooltips (pin + outline), focus view: no code change expected in apps/web; they read facts. Colorado's outline tip
   and hollow-pin tip show the member as Planned with the item's link.
4. Header comment in travel.ts gains a PARKS paragraph next to CITIES.
5. Out of scope: TR1ae new-place marks (`lib/travel/newPlaces.ts` keeps "a park does not make its state held"), the
   /travel/[id] Places list, the list rows, the Add form, the open (grey) park trees, multi-state parks.
6. No figures in tracked files; tests use the catalog parks, fabricated members and items.
