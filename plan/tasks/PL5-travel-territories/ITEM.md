# PL5 — Territories as travel places

**Origin:** owner, 2026-12-30: "no French Polynesia and Curacao on the map". Both are drawn as unkeyed grey
`otherLand` in `apps/web/lib/places/mapWorld.ts`, because the Countries catalog
(`packages/contracts/placesCatalog.ts`, PLACE_COUNTRIES) is exactly the 195 sovereign states. They cannot be
ticked, planned, shaded or used as a city parent. Outside ROADMAP §5.

**Tier: Full** (BUILD.md A8): places catalog in `packages/contracts`, likely DB checks/migration on
`trip_places` codes, count shape change. Stated to the owner 2026-12-30.

**Owner answers (2026-12-30):**
- D1 Scope = every inhabited territory the world map draws (option 2 of 3), not just PF and CW.
- D2 Territories are counted SEPARATELY: the Countries count keeps meaning the 195 sovereign states; a new
  Territories count beside it. (Orchestrator's recommendation; owner picked option 2 after it. Spec may surface
  this as A0 if it finds a reason to doubt.)

## Required behaviour
1. **Catalog:** a territory list (ISO alpha-2 code, name, lat/lon, sovereign country code) in contracts. Candidate
   set = inhabited, ISO-coded land in today's otherLand, both the unkeyed features (header of mapWorld.ts: American
   Samoa, Anguilla, Aruba, Bermuda, British Virgin Is., Cayman Is., Cook Is., Curaçao, Faroe Is., Falkland Is.,
   French Polynesia, Greenland, Guam, Guernsey, Christmas I./Cocos (Indian Ocean Ter.), Hong Kong, Isle of Man,
   Jersey, Kosovo, Macao, Montserrat, N. Mariana Is., New Caledonia, Niue, Norfolk I., Pitcairn, Puerto Rico,
   Saint Helena, Sint Maarten, St-Barthélemy, St-Martin, St. Pierre and Miquelon, Taiwan, Turks and Caicos,
   U.S. Virgin Is., Western Sahara, Wallis and Futuna, Åland) AND the detached overseas pieces with their own ISO
   code (e.g. French Guiana, Réunion, Guadeloupe, Martinique, Mayotte, Caribbean Netherlands, Svalbard), which
   need their outline carved from the parent's 1:50m geometry (EXTENT_EXCLUDE / splitByExtent machinery in
   `apps/web/scripts/buildPlacesMap.mjs`). Excluded: uninhabited (Fr. S. Antarctic Lands, Heard & McDonald,
   S. Georgia, Br. Indian Ocean Ter.), Siachen Glacier, and areas without an ISO code (N. Cyprus, Somaliland).
   Spec lists the final set with codes and states each exclusion. Coordinates verified against a public source
   (as PL1's catalog was).
2. **Kind/storage:** spec decides — a new place kind 'territory' (default proposal) vs. territory codes inside
   the country kind. Whatever it is, the Countries count (D2) must not include territories.
3. **Map (World):** each territory gets its own keyed outline (shaded by member ramp / focused member colour
   exactly like countries), a pin when the outline is too small (pin-only rule as PL3a), outline tooltip (PL1n/o/q
   incl. "Plan a trip"), pin tooltip. Remaining otherLand stays unkeyed. Ticking France must NOT fill French Guiana
   or any territory (PL3b rule). Frame/viewBox and every existing country outline unchanged (hash re-pins only
   where otherLand legitimately changes; state which). US map: unchanged (territories are World only).
4. **Form/lists:** territories pickable in the travel item form (spec decides: own Territory mode, or a group in
   the Country dropdown), with emoji flag (PL1k); "Name" shown in lists with its flag. Fields `text-base sm:text-sm`.
5. **Cities:** a territory can be a city's parent (PL4); bundled Natural Earth cities with a territory ISO
   (e.g. Papeete, Willemstad, San Juan) become searchable under it. Geocoder parent check (PL4) works for territories.
   Typed places (PL2a) inside a territory allowed if the spec finds it cheap; otherwise state it out.
6. **Counts:** member chips/counts gain Territories (distinct visited territories per member).
7. Existing data: no existing row changes meaning (no territory rows exist today). Phone: no sideways scroll at
   390 px; geometry stays server-only; page HTML size growth stated. No figures in tracked files.

## Out of scope
US territories on the US map, fare watch destinations, the chat agent tool, disputed-area policy beyond the list.
