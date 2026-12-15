# P8-42i15 — open nits

- **N1** fixed (harness asserts on the page scroller and each row).
- **N2** fixed (stale measurement comment rewritten with the new grid).
- **N3** open: when the history is truncated (more than 400 readings), the oldest shown row's change
  is "—" although a predecessor exists. Allowed by D7; a follow-up could carry the 401st reading.
- **N4** fixed by the INC-3 fix (same-date readings plotted a small step apart; tooltip and table keep
  the real date).
- **N5** fixed with INC-1/INC-2 (phone column gap 4 px, Expires 2.4fr).
- **H-42i15-a** pre-existing (same on HEAD): at 390 px a phone row with a certificate squeezes the
  member name to nothing, and the copy icon touches the age text.
