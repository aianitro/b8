# TR1av — A place's visit can be one day or a date range

**Origin:** owner, 2027-01-01: "travel: places visited can be just single date (as now) or date range". Today each
place/city on a travel item carries an optional exact day `trip_places.visited_on` (TR1u `bd8d36c`, migration
`1795400000000_trip_place_visited_on`). Outside ROADMAP §5.

**Tier: Full** (BUILD.md A8): new nullable column on `trip_places` (forward migration) and an additive change to the
travel contracts (`packages/contracts/trips.ts` / `travel.ts` / `travelCities.ts`). Stated to the owner 2027-01-01.

**Owner answers (2027-01-01):**
- D1 Input: one date field as today; a small "+ to" control reveals an end date. Clearing the end date makes it a single
  day again. Applies wherever a place date is edited today (Add form, /travel/[id] inline place date).
- D2 Period edit: if either end of a place's range falls outside the item's new period, the WHOLE range is cleared
  (same rule as TR1u A0a Q1); the period Apply panel names what it would clear, as it does today.
- D3 Display: compact — "14–18 Mar 2026", "28 Mar – 2 Apr 2026", "30 Dec 2026 – 3 Jan 2027"; single day stays
  "14 Mar 2026". Trip page Places list and the Route map order by START date. Map tooltips that pick the earliest
  supporting date (TR1u Q7) use the start date and show the range.

## Required behaviour
1. **Storage:** nullable end date on `trip_places` (name is the spec's call, e.g. `visited_until DATE NULL`). NULL = a
   single day (today's meaning). DB CHECK: end set only when start set, and end > start (equal is stored as NULL or
   refused: spec decides). Existing rows unchanged.
2. **Range rule:** both ends obey TR1u D2 (inside the item period; undated item: not in the future). Enforced
   server-side as TR1u does, not only in the form.
3. **Contract:** additive optional/nullable end on the place and city shapes in read and write; keep-on-absent write
   semantics as `visited_on` has (an older client omitting the field must not wipe a stored end). Clearing the start
   clears the end.
4. **Form / inline edit:** D1. Fields `text-base sm:text-sm`; end input min = start, max per period/today.
5. **Trip page / tooltips / Route map / new-place rules:** D3. First-visit ("New") and Route ordering use the start
   date; nothing else changes meaning.
6. **Gift masking / chat tool / fare watch:** unchanged; spec confirms no masked surface leaks the new field.
7. Phone: no sideways scroll at 390 px. No figures in tracked files.

## Out of scope
Per-member dates, times of day, several separate visits to one place on one item, changing the trip period model.
