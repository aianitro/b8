# P8-42i — Nights & miles: /travel as one balances table

**Origin:** owner review of /travel on 2026-12-07, after filling the page for real. Their words: the
"Needs a screenshot" section is "highlighted and sitting on top of everything"; the page is "too
complex, so many blocks"; they want "a table with slick controls from where I could get a clear
picture from a quick glance". ROADMAP.md §5 Phase 8 step 42i (added 2026-12-07). Five-agent pipeline.

**Mockup the owner approved:** a private design canvas held by the owner (not in the repo). Its "Desktop — one table" and "Phone" artboards are the reference for layout; the data in it is
fabricated. Its Trips, Certificates and Inbox tabs are a preview of later tasks, not this one.

## Owner decisions (2026-12-07)

- **D1 — Four tabs:** Balances · Trips · Certificates · Inbox. Transfers belong to Trips.
- **D2 — Elite progress is dropped from the page entirely.** No column, no bar, no section. The stored
  yearly target stays in the database untouched; only the UI goes.
- **D3 — "Needs attention" lives only as a filter chip** above the table (with its count, including 0).
  No banner, no count beside the title, nothing amber above the table.

## The request (this task = the page shell + the Balances tab)

1. **Tabs.** /travel gets the four tabs of D1. Balances is the default. Which tab is open survives a
   reload (the spec decides how: URL search param is the obvious one) so `router.refresh()` after an
   edit does not throw the person back to Balances.
2. **Balances tab = one table, one row per membership**, grouped by program (program name shown on the
   first row of its group only). Columns: Program (with kind), Member, Balance (right-aligned, mono,
   unit), Updated (relative age + source), Tier, Expires, Card, and row actions (a screenshot button and
   an expand toggle). A membership with no reading shows "—", never 0 (existing rule).
3. **Attention is a mark on the row, not a section.**
   - A membership on the server's `screenshotDue` list gets an amber dot in Updated.
   - A 42g expiry finding shows in that membership's Expires cell (the existing `findingPhrase`
     wording, shortened if the spec pins the short form), amber.
   - An overdue transfer (42f's ten-day flag) shows as a small tag on the row it concerns.
   - **Filter chips:** All · Hotels · Airlines · Card points (and whatever other program kinds exist,
     only when present) · Needs attention. Each with a count. "Needs attention" = any of the three marks
     above.
4. **Row expansion** holds everything that is currently always visible per membership but rarely
   needed: member number (masked, copy, remove-with-confirm — the 42a2 rules unchanged), linked card +
   benefit + fee watch + earn line (42b), what mail said (42c2), typed balance entry, the inactivity rule
   for that program (42g's form, moved here), and the program edit panel (name, kind, unit, aliases).
5. **Removed from the top of the page:** the "Needs a screenshot" box (`LoyaltyScreenshotDue`), the
   always-on "Expiry watch" section, and the row of four add buttons. Adding becomes one "Add" control
   that opens the same four forms (person, program, membership, certificate).
6. **The other three tabs carry the existing sections unchanged, just relocated** (no redesign in this
   task):
   - Trips: Hotel stays, Flights, Redemptions, Stay charges, Point transfers — current components, current
     order.
   - Certificates: the current certificates & credits list.
   - Inbox: the current Loyalty inbox panel (polling, forwarding, coverage, read queue).
   - Elite progress: removed (D2).
7. **Phone.** Below the table's comfortable width the Balances table becomes two-line rows (program +
   balance; member · tier · age with the amber dot · short attention note), the screenshot button on the
   right, tap to expand. Tabs and chips stay usable at 390 px with no horizontal page scroll.

## Constraints

- **No contract or migration change expected.** Every fact the table needs is already in the page's
  payloads (`loadOverview`, `loadLoyaltyExpiry`, `loadTransfers`, …). If the spec finds one missing it
  says so and the task goes through G1; it must not invent a client-side rule that duplicates a server
  rule (screenshotDue, expiry findings, the transfer overdue flag are all the server's).
- **Pinned wording moves.** Earlier specs pinned section headings and phrases (42d "Needs a screenshot",
  42g "Expiry watch", 42e2 "Elite progress", 42a's add buttons, and others). The spec lists every test
  that asserts something this task removes or relocates, and names each pin move with an exact-diff
  check, so nothing else in those tests is loosened.
- **Gift surface.** /travel stays `numeric-only` in the gift surface registry; no new payload, no ledger
  read in the page; the HTTP surface script's PAGES entry for /travel still passes.
- **Design system:** `uiux-promax` tokens (the brand cyan never encodes data; amber-700 text for warnings
  so small text clears 4.5:1). Components ~150 lines; split as needed.
- **Privacy/public repo:** fabricated data in tests; no money-looking figures in tracked files.
- **Out of scope:** redesigning Trips, Certificates or Inbox contents (later tasks); any write behaviour
  change; deleting the elite target data or its API; open nits of earlier tasks.
