# PL2b — Link planned visits to a trip

**Origin:** owner, 2026-12-24: "places: link future plans to trip". Follow-up to PL2 (`b1e1b22`) and
PL2a (`e882394`); supersedes PL2 D4 ("separate from /trips: no trip link"). Outside ROADMAP §5.

**Tier: Full** (BUILD.md A8). Stored link between `place_plans` and `trips` (migration) and contracts
changes (`packages/contracts/placePlans.ts`, possibly `trips.ts`). No money arithmetic, no outbound
surface. Stated to the owner 2026-12-24.

**Owner answers (2026-12-24, orchestrator's recommended option chosen on all four):**
- D1 Both places: a Trip picker in the /places Add/edit plan form, AND a "Places" section on
  /trips/[id] listing the trip's linked plans, with Add (attach an existing unlinked plan) and Unlink.
- D2 At most one trip per plan; a trip has many plans (e.g. two countries on one trip).
- D3 Dates independent: the plan keeps its own day/month. The picker lists trips whose period overlaps
  (or is nearest to) the plan date first; any trip that has not ended may be chosen.
- D4 Lifecycle: trip deleted → its plans stay, link cleared (ON DELETE SET NULL). Plan answered
  "Did you go?" Yes → plan deleted as today, link goes with it. Unlinking never deletes a plan.

## Required behaviour
1. **Storage:** nullable trip reference on `place_plans` (spec decides name, FK, index, ON DELETE SET
   NULL). Existing rows need no rewrite (all NULL). Create/update plan requests accept an optional trip
   id (null = unlinked); an unknown trip id is refused with a contract error code, not a 500.
2. **/places:** the plan form gets an optional Trip field (none by default). Picker ordering per D3,
   deterministic; trips whose period has fully ended are not offered (spec: define "ended" for each
   trip precision day/month/year, using DB `CURRENT_DATE` like PL2's not-in-the-past rule). A linked
   plan in the Planned list shows the trip name as a link to /trips/[id]. Fields `text-base sm:text-sm`.
3. **/trips/[id]:** a "Places" section lists the trip's linked plans (place label as PL2a "Name,
   Parent", date, members), sorted per PL2 `comparePlans`. Add attaches an existing unlinked plan
   (picker of unlinked plans, plans nearest the trip period first); Unlink clears the link. No plan
   creation from the trip page (spec may offer a link to /places instead). Empty state when none.
4. **Delete/visit lifecycle** per D4; covered by tests (trip delete keeps plans; Yes still one statement).
5. **Reads:** the places plans read carries the linked trip's id + name (or null); the trip page read
   carries its linked plans. Gift masking: trips are not gift-masked today — spec confirms and states
   whether any trip field exposed to /places needs masking (new page section → gift surface check per
   memory: registry + HTTP script PAGES table; new routes → ROUTES + X1 probe if text-bearing).
6. Phone: no sideways scroll at 390 px on /places and /trips/[id]. Server components stay server
   components; no map geometry in a client bundle. No figures in tracked files; fixtures use generic
   fabricated names only.

## Out of scope
Creating a trip from /places; creating a plan from the trip page; syncing dates between plan and trip;
trip planned-items (TR1a lines) linked to places; visits (place_visits) linked to trips; notifications;
the chat agent tool.
