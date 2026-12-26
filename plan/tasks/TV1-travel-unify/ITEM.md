# TV1-travel-unify — one Travel page; trips, planned visits and visited places become one record

Owner request 2026-12-25: combine Trips and Places into one Travel page without losing any
functionality. "Trips aimed at the financial side of travel and Places at the historical side, but
essentially it's the same thing."

## Owner decisions (2026-12-25)

- D1 `/travel` is the Travel page: the Places map (with member chips / `who` filter, World/US switch,
  zoom, pin tooltips, fill ramp, teardrop/tree pins) on top; below it tabs **Upcoming | Past**, each a
  list of travel items. Every row is clickable and drills down to the item's detail page.
- D2 Nights & Miles becomes a child page of Travel, opened by a button on the Travel page (proposed
  `/travel/miles`, back link to Travel). Its own tabs keep working. Old `/travel?tab=balances|trips|
  certificates|inbox` links (alert bell card, AccountEarnsInto, LoyaltyFindingsCard, certificate popup,
  push payloads if any) must reach Nights & Miles.
- D3 MERGE: trips, planned visits (place_plans) and visited places (place_visits) become ONE kind of
  record, a **travel item**. No separate visited checklist any more: past visits are past travel items
  in the same Past list as past trips, and the owner can open any of them later to add details.
- D4 A travel item has: name, dates (day / month / year periods as trips today, OR none), who went
  (household members), any number of places (country / US state / national park, or a typed name
  inside a catalog country or US state as PL2a), and the whole money side of trips today (budget,
  planned lines, linked charges, suggestions + dismissals, roll-up vs the Travel annual budget).
- D5 "Date unknown" is allowed for past items: they sort at the bottom of Past under "Date unknown"
  until a date is added, and never count toward any year's roll-up.
- D6 Migration of visited places: one past item per (place, first-visit year), members who share that
  place and year combined; the item is named after the place. Undated visits group by place with
  year unknown.
- D7 Migration of planned visits: a plan linked to a trip merges into that trip (its place and members
  join the trip); an unlinked plan becomes its own upcoming item with the plan's date.
- D8 Map is derived from the items: a place is visited by a member when it is on a past item that member
  went on; planned when on an upcoming item. The first-visit-year concept goes away (tooltip shows the
  item's date).
- D9 Nothing is lost: everything Trips, Trip detail, Places, Planned visits, "Did you go?" (now: an
  upcoming item that has ended moves to Past), the transaction-sheet Trip picker + trip badge on
  /transactions, the trip suggestions, FW1 fare watch (deals hang off upcoming items' places instead of
  plans), push, and the chat agent's tools if any read these tables, must keep working.
- D10 Old URLs `/trips`, `/trips/[id]`, `/places` redirect to their new homes keeping query params.

## Open for the spec-writer (recommend, don't ask unless blocking)

- Whether to split into sub-tasks (e.g. TV1a data merge + contracts + stores + migration, TV1b the
  page/routes/redirects, TV1c Nights & Miles move). The owner wants the end state; a split is fine.
- Detail page URL (`/travel/[id]` vs `/travel/trips/[id]`) — must not collide with `/travel/miles`.
- Rename of Nights & Miles' own "Trips" tab (loyalty stays/flights) — owner not yet asked.
- What happens to API routes `/api/v1/trips/**` and `/api/v1/places/**` (keep paths, or move).

## Owner answers to the spec's open questions (2026-12-25)

- D11 A planned visit whose date has passed without a "Did you go?" answer stays UPCOMING, flagged
  "Did you go?", until confirmed (Yes → Past, visited) or deleted. Nothing turns visited by accident.
  Supersedes SPEC Q11's "a never-confirmed past plan becomes a past item".
- D12 Keep the `went` flag, shown as a "We already went" control (SPEC Q5 as written).
- D13 Sidebar: one Travel row replaces Trips and Places; Nights & Miles is reached only by the button.
- D14 Nights & Miles' "Trips" tab is relabelled "Bookings" in TV1b; its `?tab=trips` value stays.
- Defaults accepted without asking: bare `/travel` shows the new page (Q1); two fare watches on one
  trip: lowest plan id wins, destinations unioned (Q12); old place/plan API paths removed in TV1d.
- D15 (owner, 2026-12-26): go-ahead for TV1d's table drop (place_visits, place_plan_members, place_plans
  and the superseded fare-watch plan key), after the server-side CSV backups, which the owner runs (remote
  writes go through the owner's `!`).
