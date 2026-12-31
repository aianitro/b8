# RT10 nits (open unless marked)

- N1 The baseline fixture escapes every `$` as `$`, so acceptance #12's `[$][0-9]` scan is blind to it. Its figures are
  fabricated (generator inputs). The fixture passes because the escape hides its `$` signs, not because it holds no figures.
- N2 Pre-existing RT9 behaviour: a benefit that takes the net under half a cent closes the gap for good (one-run rule).
  Inflation can later push the nominal shortfall past half a cent. That cents-level shortfall then shows in no line, which
  breaks the strict P7 statement for that shape. It stays under the 50-cent display threshold.
- N3 Worst-case tooltip height on phone (3 Balances + 4 Source + two-line SSA sentence, ~11 rows) has not been probed.
  The probe reached 8 rows, with the bottom at 597 of 844.
- N4 The RT1-U1 test title still says "a Tooltip formatter" while it now asserts `content=`. It was left unchanged on purpose
  (acceptance #7 counts edited `it(` lines).
- N5 The share tie comparator uses a 1e-9 tolerance, which is not a strict weak ordering. With at most four elements the
  result is deterministic.
- N6 (orchestrator, probe) In a claim year, the Source "Social Security" amount is the next 12 inflated months summed. It
  reads slightly higher than the existing "Social Security: … a year" sentence, which is that month's benefit × 12. This
  follows the spec. Owner to decide whether the sentence should go or be reworded.
