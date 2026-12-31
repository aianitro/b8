# RT9 nits (open)
- N2 RT9-P13's reference loop shares the implementation's "gap ends at its first covered month" rule; a shared misreading
  would pass it. Hand literals S2/S7/P10 cover the rule independently.
- N4 `parseSsaForm` trims before `dollarsToCents`, so " 100" is accepted (same as the spend field; consistent).
- N5 A server-side 400 on an SSA field does not switch the dialog to the SSA tab (only client refusals do; spec asks no more).
- N6 The hint "a month, in today's dollars" repeats under all nine fields.
- H-RT9-a (pre-existing since RT2/RT8): when the withdrawal age is today, "Withdrawals" renders left of the plot (x 16–84
  vs plot left 89 at 390 px).
Fixed in cycle 2: N1 (marker-list source assertion), N3 (chart header comment direction).
