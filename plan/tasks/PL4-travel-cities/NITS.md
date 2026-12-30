# PL4-travel-cities — open nits (G3 ACCEPT_WITH_NITS, 2026-12-29)

- N1 `apps/web/lib/places/geocode.ts` header says the User-Agent is the only header; the code also sends
  `Accept: application/json`. Comment wrong, nothing leaks.
- N2 `apps/web/lib/places/cityPins.ts` comment says the row key "leaves no quote"; `encodeURIComponent` leaves `'`.
  Safe only because PlacesMapZoom quotes the selector with `"`. Correct the comment.
- N3 Form duplicate check (`sameCities`, travelPage.ts) lower-cases but does not fold accents; the server does. A
  listed accented city plus the same name typed unaccented passes the form and the save fails 400 with no hint which
  chip is the duplicate.
- N4 `apps/web/lib/geocodeCacheStore.ts` swallows a 23514 on cache write with no log; a name whose lower() grows past
  60 characters is never cached and calls out on every save, silently.
- N5 `apps/web/lib/tripsStore.ts` geocodes before the transaction validates the rest of the body (unknown member,
  bad period, CONFIRM_NEEDS_DATE): a request that ends in 400 can still spend one outbound call (cache row holds no
  household data). Wasted quota only.
