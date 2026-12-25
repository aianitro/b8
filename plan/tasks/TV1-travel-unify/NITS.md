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
