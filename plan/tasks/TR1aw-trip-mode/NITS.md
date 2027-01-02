# TR1aw-trip-mode — nits (G3 REVIEW-1, ACCEPT_WITH_NITS)

- N1 FIXED at G3 (orchestrator): Trip type options had no visible keyboard focus (`sr-only` radio); label gains `focus-within:ring-2 focus-within:ring-gray-400`. Header/Add-form hashes re-pinned in placeRangeUi (3 literals), placeDateUi (1), tripItemFormMarkup (2) for that class only.
- N2 OPEN: `travelHomeStore.ts` — `loadHomeCity` can return a city while GET/PUT `resultOf` says not set when `cityLabel` is null (bundled parent missing from the catalog; unreachable today).
- N3 OPEN: `tripsStore.ts` `homeAirportsIn` duplicates fare watch's private `homeAirportsOf`; export one reader from fareWatchStore in a follow-up (fare-watch files were out of scope).
- N4 OPEN: `TripItemHeader.tsx` quick Car→Air: optimistic airport computed from `server`, select shows the placeholder until the reply; no wrong data.
- H-TR1aw-a: owner to try on the iPhone: tap Air/Car (hidden radio in a label), pick a second airport in the native select, set the home city in the dialog.
