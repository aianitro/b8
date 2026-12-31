# TR1u — Optional visit date for each place on a trip

**Origin:** owner, 2026-12-30: "travel: add optional date for each visited place on a trip". Today a travel item
(`trips`) has one period (precision day/month/year, `start_text`/`end_text`) and its places (`trip_places`: country,
state, park, city, territory) carry no date of their own. Outside ROADMAP §5.

**Tier: Full** (BUILD.md A8): new nullable column on `trip_places` (forward migration) and an additive change to the
travel contracts (`packages/contracts/travel.ts` / `trips.ts`). Stated to the owner 2026-12-30.

**Owner answers (2026-12-30):**
- D1 Precision: EXACT DAY only (one date per place, ISO `YYYY-MM-DD`). Optional: no date = today's behaviour.
- D2 Range: when the item has a period, the place date must fall inside it (day precision: start..end inclusive;
  month: inside the month(s); year: inside the year(s)). An undated item accepts any date not in the future. Enforced
  server-side (contract refine and/or DB), not only in the form.
- D3 Shown on: (a) the trip page Places list on /travel/[id], beside each place, places sorted by date (undated after
  dated, existing order kept among equals); (b) map tooltips (pin and outline, PL1g/PL1n/PL1o) use the place date
  instead of the item's year/period when set; (c) the travel item form: a date field per place while adding/editing.

## Required behaviour
1. **Storage:** `trip_places.visited_on DATE NULL` (name is the spec's call). Forward migration only; every existing
   row stays NULL and means what it means today. Spec states where the D2 range rule lives (contract, store, DB
   trigger) and what happens to a place date when the item's period is later edited so the date falls outside it
   (refuse the edit, or clear the date: spec proposes, owner decides at A0 if not obvious).
2. **Contract:** additive optional/nullable field on the place in the item read and write shapes (incl. city places).
   Older clients that omit it must not wipe an existing date unless that is how the whole-set write already works;
   the spec states the write semantics (places are likely replaced as a set).
3. **Form:** a date input per place (fields `text-base sm:text-sm`), min/max from the item period when set, max today
   when undated; clearing it removes the date. Works for catalog places, typed places and cities.
4. **Trip page:** date shown beside each place in the PL/TR1t one-per-line Places list, in the app's date format;
   order by date as D3(a).
5. **Tooltips:** where a tip line today shows a visited year or the item's period for that place, it shows the place
   date when set (spec names the format, e.g. "14 Mar 2026"). Visited/planned counting, map fill and "first visit"
   rules unchanged unless the spec shows a reason.
6. **Gift masking / chat tool / fare watch:** unchanged; spec confirms no masked surface leaks the new field.
7. Phone: no sideways scroll at 390 px. No figures in tracked files.

## Out of scope
Per-member dates, time of day, dates for planned (future) items beyond what D2 allows, changing the trip period
model, the chat agent tool.
