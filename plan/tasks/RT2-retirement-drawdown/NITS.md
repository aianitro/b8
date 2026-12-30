# RT2-retirement-drawdown — nits (G3 REVIEW-1, ACCEPT_WITH_NITS)

- N1 FIXED (A2): form error copy carried a money-looking example; now format words only. Frozen contract doc comment
  `packages/contracts/retirement.ts` dollarsToCents examples (decimal strings) left as is (passed G1).
- N2 OPEN: overflow branch (balance above ~9e15 cents) nulls every RT1 point after today and "At W", while "At R"
  can still show a value. Not realistic.
- N3 OPEN: the form's blank → null / "0" → 0 / "$5", "1,200" refusal is checked by source scan only, not behaviour.
- N4 OPEN: `retirementProjection.test.ts:394` asserts JS arithmetic (tautological); the real control is T !== 13.
- N5 FIXED (A2): domain default for an omitted inflationBp is now RETIREMENT_INFLATION_DEFAULT_BP, not 0.
- N6 FIXED (A2): empty-state copy no longer says "not adjusted for inflation"; spend hint says compounded monthly
  from today.
- N7 OPEN: when T = F (start 0) "Retire" and "Runs out" draw on the same x; at 390 px "Runs out" label crosses the 65
  line when depletion is near 65 (G2 screenshot). Phone headline cards stack 4 high.
