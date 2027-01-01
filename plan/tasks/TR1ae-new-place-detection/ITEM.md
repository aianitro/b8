# TR1ae — Detect first-time countries, states and parks on trips

**Origin:** owner, 2026-12-31: "travel: auto-detection of new state, national park and country".
Clarified the same day: detection is based **on trips only**, never on transactions (an earlier
charge-based reading was withdrawn by the owner). Outside ROADMAP §5.

**Tier: Light** (BUILD.md A8). Derived at read time from existing travel data: no contract, schema,
migration, money arithmetic or outbound surface expected. Changes what the /travel list and
/travel/[id] loaders compute, so not the tweak lane. Stated to the owner 2026-12-31. If the
spec-writer finds a contract type must change to carry the result, stop and report: the tier goes
up to Full.

## Owner decisions (2026-12-31)
- **D1 per member.** A place is *new* on a travel item for member M when no **earlier** item that M
  is on already has that place. A place can be new for one member and old for another; the mark says
  for whom.
- **D2 where it shows** (all three):
  1. /travel/[id] Places box: a "New" mark beside each first-time place (naming the member(s) when
     not all of the item's members).
  2. /travel list rows: a short summary, e.g. "New: 1 country, 2 states, 1 park".
  3. While adding a place (the Add form on /travel and "+ Add place" on /travel/[id]): the added place
     is flagged "new" at once when it is a first time for a selected member.
- **D3 ordering.** Undated items count as the **earliest** (older than every dated item): they are
  never where a place is new, but they do count as a previous visit. Items on the same date that both
  hold a first-time place both get the mark.
- Kinds counted: country (territories count as countries, TR1q/PL5a), US state, national park.
  Cities are not a kind of their own here.

## Defaults for the spec-writer to confirm or raise as questions
- "Earlier" compares item start dates (month/year precision uses the first day of the period, the
  existing sort key if one exists). State the rule.
- Does a city on an item make its parent country/state count (PL4 A0a: a city counts and shades its
  parent)? Default: yes, the parent counts, consistent with the map and chip counts.
- Does an upcoming / not-yet-went item count as a previous visit for later items? Default: it still
  gets its own "New" mark (a first visit to come), but only items the member went on, or past items,
  count as previous visits. Say how this maps to the existing went / needs_confirm state.
- Members: an item with no members: no marks.
- Gift masking / privacy rules on travel data, if any apply, stay as they are.
- Phone (390 px): marks must not widen rows or cause sideways scroll.
