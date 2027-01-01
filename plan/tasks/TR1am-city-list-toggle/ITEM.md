# TR1am — Choose which cities show on the /travel list

**Origin:** owner, 2027-01-01: "travel: some cities worth to mention on trips list, some are not. So add
an icon on trip's details page to control show/no show city on list page". Outside ROADMAP §5.

Orchestrator asked three questions; owner answered:
- **D1 default shown.** Every existing city row and every newly added city starts shown; nothing on the
  list changes until the owner hides one.
- **D2 list only.** A hidden city leaves ONLY the /travel list row's places text (the cities line / group
  built in `TripItemsList` — `placesGroups`/`placesLines`/`placesLine`). The map pin, map tooltips, the
  trip page Places box, new-place detection (TR1ae), counts and parent shading are unchanged.
- **D3 eye icon per city.** On /travel/[id] each city row in the Places box gets an eye / eye-off icon
  button; one tap saves (same in-place save pattern as TR1w's other edits, no Edit mode); a hidden city
  is drawn muted on the trip page so its state is visible. Only city rows (place_kind 'city', including
  old typed places shown as cities, if they are city rows) get the icon; countries, territories, states
  and parks do not.

**Tier: Full** (BUILD.md A8): the flag is persisted, a new column on `trip_places` (migration,
default true / shown) plus a contract field on trip details (and whatever the list summary needs) and a
write route (spec-writer picks; a PATCH on an existing trip place route or a small new one). Stated to
the owner 2027-01-01.

## Required behaviour
1. Storage: boolean on `trip_places`, NOT NULL DEFAULT true; meaningful only for city rows (a CHECK that
   non-city rows stay true is acceptable if spec-writer wants it).
2. The flag survives the existing replace paths (replacePlaces/replaceCities keep-on-absent, like
   `visited_on` in TR1u) — editing the trip's places or dates must not reset a hidden city to shown.
3. Trip page: eye button per city, aria-label "Hide from list" / "Show on list" (aria-pressed or
   equivalent), >= 44 px target on phone, works at 390 px with no sideways scroll; failure restores
   the previous state and says so.
4. /travel list: hidden cities omitted from the row's places text; a row whose only cities are hidden
   drops the cities line entirely (empty lines already omitted).
5. Gift masking and existing guards unchanged.

## Out of scope
Hiding countries/states/parks; hiding from the map; bulk toggles; a setting on the Add form.
