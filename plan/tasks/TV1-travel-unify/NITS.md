# TV1a nits (G3 ACCEPT_WITH_NITS, 2026-12-25)

- N1 Past / picker order: converted `went` current-year visits (year period ends Dec 31) rank above real
  trips that ended this year; dated converted visits can crowd the picker cap. Prod scale (read-only
  2026-12-25): about 120 items total, under the cap → nit. TV1b should order Past sensibly.
- N2 Roll-up `tripCount` now counts converted dated visit items and unlinked plan items (planned sum
  unchanged). Matches Q14; TV1b to decide whether visit items count as trips in the roll-up.
- N3 Until TV1b, the old /places plan form offers converted plan items as link targets (a plan could
  link to its own converted twin). Harmless while TV1a and TV1b ship together or quickly.
- N4 A merged fare watch and the superseded one search overlapping airports until TV1c (Q12/F2). Prod:
  no merges needed (0 trips with two watches).
- N5 Converted labels over 80 chars are cut. Prod: longest typed plan name 41 → not hit.

# TV1b nits (G3 ACCEPT_WITH_NITS, REVIEW of 2026-12-25)

- N1 FIXED in-cycle (orchestrator): a one-unit month/year item edited by its start became a span (stale
  hidden end). `formValueOf` now opens a one-unit month/year with a blank end; test "G3 N1" in
  travelPage.test.ts. The old TripForm/TripHeader keep the behaviour but are unreferenced (TV1d removes).
- N2 Failed member/map reads show empty-state words ("No household members yet.", "Nobody picked yet.")
  instead of a failure sentence; `who` falls back to everyone. No data lost.
- N3 Legacy `/travel?tab=…` redirect rebuilds the query (`+` → `%20`, repeated keys grouped);
  semantically equal. Accepted.
- N4 TB-S9 "still bites" check partly re-implements the filter; covers 4 of 9 loyalty Ui suites.
- N5 Fare history dialog and "Open in Google Flights" unreachable until TV1c; new watches cannot be
  started (owner accepted, A0b).

# TV1c nits (G3 ACCEPT_WITH_NITS, 2026-12-26)

- N1 A watched item that goes Past / `went` has no turn-off in the UI; the watch row and history stay
  (Q7/S5 mandate). Only `DELETE /api/v1/trips/[id]/fare-watch` removes it.
- N2 Deleting a household member changes an item's passenger count without closing its open deal until
  the next daily run (no push affected).
- N3 fareWatchUi.test.ts price expectation uses the same formatter as the component; format coverage
  rests on the frozen fares.test.ts table.
- N4 FIXED (orchestrator): scheduler comment now says travel items.

# TV1d nits (G3 ACCEPT_WITH_NITS, 2026-12-26)

- N1 RESTORE lines assume the referenced trips / fare watches still exist, and the lines are not
  atomic. If a restore fails midway: `migrate up 1` then `down 1` again (the Down recreates the tables
  empty), restore the missing referenced rows or drop the orphan CSV lines, then retry. The two setval
  lines run last, after every load succeeded.
- N2 Backup lines must not be pasted raw into ssh quotes; the orchestrator's command streams them through
  `bash -s` from a file (done).
- N3 PL2b-C8 layering check went from exact imports to subset (recorded in CONTRACT.md adjustment 1).
- N4 Coverage loss on un-exported member/visit schemas (CONTRACT.md 6, accepted); 3 lint warnings
  "only used as a type" in places.ts.
- N5 Up takes AccessExclusive locks inside one transaction; readers queue behind it while it waits. Brief
  once granted (no rewrite). No lock_timeout added.

# TV1e nits (G3 ACCEPT_WITH_NITS, 2026-12-26)

- TV1d N3, N4 FIXED (TV1e): PL2b-C8 exact again; three runtime-dead schemas replaced by plain types, 0 lint warnings.
- TV1d N1, N5 WON'T FIX: migration applied on prod 2026-12-26T06:44Z; recovery steps above stay the reference.
- N1–N3 (stale comments in places.ts / places.test.ts) FIXED in-cycle.
- N4 PL2b-C8 regex sees only single-quoted `from '…'` imports (pre-existing; repo style is single quotes).
