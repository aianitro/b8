# TR1am-city-list-toggle — nits (G3 REVIEW-1, 2027-01-01)

- **N1 FIXED (A3):** remove × during an in-flight eye save captured the stale flag, so Undo restored a just-hidden city as shown. Remove is now disabled while that city's toggle is pending (`TripPlacesEdit.tsx` `listPending`).
- **N2 open:** a whole-list save whose answer lands after a toggle's `adopt` shows the old eye until the follow-up refresh lands. DB never wrong (both writes lock the trip row; client bodies never carry a stale `true`).
- **N3 open:** a toggle that commits but whose response is lost shows "It is back as it was" although the DB changed; refresh corrects it.
- **N4 open:** `StoredItemCity.onList` is optional in `lib/domain/travelItems.ts`, read as `!== false`; a future item read that forgets to select `on_list` would silently show every city. A required type for item reads would close it.
