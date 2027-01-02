# TR1ay nits
- N1 routeStops.ts:374-385 — consecutive visits to one city with nothing between collapse into one Route stop (owner decision pending).
- N2 inlineEdit.ts:323-326 — Undo of a removed copy re-sends its old onList over the whole city.
- N3 tripsStore.ts:695-703 — a cross-form repeat (earlier listKey copy of a stored geocoded city) moves the stored city's position (departs from PL4-I20).
- N1 resolved by owner decision D6 (back-to-back repeats stay one stop; later line unnumbered).
- N2 fixed in cycle 2.
- N4 TripPlacesEdit.tsx:177 — client repeated-city set can disagree with server stop numbers until the next render (a line may briefly show no number).
- N5 routeNumbers.ts:53,67 — `repeated` defaults to an empty Set; a future caller omitting it brings B1 back. Make it required or add a source-scan guard.
- H-TR1ay-a integration travelNewPlaces.test.ts NP-P1 + three NP-P2 expect `New state`, get `New`; fail on HEAD too (likely since TR1ak2 `f518440`).
