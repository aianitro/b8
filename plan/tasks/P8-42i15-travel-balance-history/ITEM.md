# P8-42i15 — /travel: balance history per membership, in a popup with a chart

**Origin:** owner, 2026-12-15: "add time series for points balances. introduce a popup for each
membership where graph will be shown. Each balance change on the graph should come along with date
and source (email/manual)". Follow-up to 42i (/travel as tables). Outside ROADMAP §5 as a step.

**Tier: Full** (BUILD.md A8). No route returns a membership's observation history today
(`POST memberships/[id]/observations` only appends), so a read route and its response schema in
`packages/contracts/loyalty.ts` are needed: contracts touched. No migration expected (the data is
`loyalty_observations`, append-only, with `as_of` and `source`).

## Required behaviour
1. **History read.** A new read returns one membership's observations, oldest to newest by as-of
   date (ties broken deterministically, the same order `lib/domain/observations.ts` uses to pick the
   current one), each with as-of date, balance, unit and source. 404 for an unknown membership.
   The spec fixes the route (preferably `GET` on the existing
   `/api/v1/loyalty/memberships/[id]/observations`), the cap if any, and the response schema.
   No member number, member name, mail content or reading id beyond what the UI needs. Registered as a
   gift surface `no-transaction-data` (registry AND the HTTP script's ROUTES; see the repo's
   gift-surface checks).
2. **Opening it.** Every Balances row (desktop and phone) gets a chart icon button beside the
   existing card/certificate icons, with an accessible label naming the program; it opens a dialog
   for that membership. Same dialog component style as the card/certificate dialogs.
3. **The chart.** A step line (balance holds until the next reading) of balance over as-of date,
   using the app's chart conventions (`uiux-promax` skill, `recharts`). Every reading is a visible
   point; its tooltip shows the date, the balance with its unit, and the source label.
4. **The table.** Under the chart, the same readings newest first: date, balance, source, and the
   change from the previous reading (signed, same unit). Exact values live here; the chart is for shape.
5. **Source labels.** `email` → Email, `typed` → Manual, `screenshot` → Screenshot, `import` →
   Import. A small icon or chip per source is fine; the word must be present (sr-only at least).
6. **Edge cases.** No readings: the dialog says so, no empty chart. One reading: a single point and
   the table row, no change column value. Readings in more than one unit: the spec decides (e.g.
   chart only the current unit's readings, list all in the table) and states it.
7. **Phone.** The dialog fits a phone (no sideways scroll); chart height fixed and readable.

## Constraints
No money figures in fixtures, tests, comments or commits (AGENTS.md). Fabricated fixtures only.
Member numbers never in this payload. Dates from Postgres as `YYYY-MM-DD` text; no JS clock on the
server path. New form fields (none expected) would need `text-base sm:text-sm`.

## Out of scope
Editing or deleting a reading from the dialog; elite progress; Trips/Certificates/Inbox tabs.
