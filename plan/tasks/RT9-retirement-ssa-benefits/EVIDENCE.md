# RT9-retirement-ssa-benefits — implementer evidence (2026-12-30)

Every figure below is fabricated (spec worked examples). Commands were run from the repository root unless a `cd` is shown.
The contract surface (`packages/contracts/retirement.ts`, `migrations/1795300000000_retirement_ssa_benefits.sql`,
`db/schema.sql`) was not edited by the implementer.

## Baselines
- `N0` (RT1/RT2/RT3/RT8 domain+UI ids before the change) = `85`; RT1/RT2 contract ids = `17`; so acceptance #3's last count
  must be at least `102`.
- T6 dataless check: `find apps/web/lib apps/web/components apps/web/app/retirement apps/web/app/api/v1/retirement packages/contracts migrations -flags +dataless | wc -l` printed `0`.
- T7: `travelYear.test.ts` (integration) fails 7 tests, H-PL4-a; `git diff --stat HEAD -- apps/web/app/api/v1/travel | wc -l`
  printed `0`, so the file is unchanged from HEAD. `travelPage.test.ts` is collected only by the integration config and
  passed there (H-RT3-a did not reproduce). `npx vitest run app/api/v1/travel/travelPage.test.ts` under the unit config
  prints "No test files found".

## Acceptance results (verbatim result lines)
| # | Result |
|---|---|
| 1 | `exit=0` |
| 2 | `exit=0` (only the pre-existing "Pages directory cannot be found" notice) |
| 3 | `Tests  347 passed (347)`, then `8`, `15`, `12`, `103` (run under `bash -c`; see note A) |
| 4 | `50` |
| 5 | `all-present`, exit 0 |
| 6 | `up=0` `down1=0` `1795200000000_retirement_drawdown` `INSERT 0 1` `up2=0` `t\|t\|300` `10` |
| 7 | `18 1`, `1`, `1`, `UPDATE 1` five times |
| 8 | `schema=0`, no diff output, `diff=0`, `20` |
| 9 | `down=0` `0` `up3=0` `10` |
| 10 | `true`, `0` |
| 11 | `Tests  39 passed (39)`, `8`, `30` (see note B) |
| 12 | `Test Files  1 failed \| 78 passed (79)`, `Tests  7 failed \| 925 passed (932)`, `exit=1`: the seven failures are all `travelYear.test.ts` (H-PL4-a, tolerated) |
| 13 | `0` |
| 14 | `0` |
| 15 | `16`, `6` |
| 16 | `0`, `0`, `1` |
| 17 | `1`, `2`, `5`, `retirementView.ts:3` and `RetirementProjectionChart.tsx:4` |
| 18 | `9` (see note C) |
| 19 | `0`, then `Tests  13 passed (13)` and `exit=0` |
| 20 | `exit=0` |
| 21 | first run: `Test Files  6 failed \| 197 passed (203)`. All six were `Test timed out` source scans, run right after the build. The six files passed alone (`Test Files  6 passed (6)`, `Tests  82 passed (82)`). The rerun printed `Test Files  203 passed (203)`, `Tests  3668 passed (3668)`, `exit=0` |

### Notes on acceptance wording
- **A (#3)** In zsh, `"$p[0-9]+"` is read as an array subscript, so the three per-prefix greps fail with an empty pattern.
  The counts above come from running the same command through `bash -c`.
- **B (#11)** The RT1/RT2/RT3 count cannot reach the spec's `31`. HEAD has 31 such `it(` cases but only 30 distinct ids,
  because `RT2-I2` names two cases. So `30` means every earlier case still runs.
- **C (#18)** None of the nine hits is a currency figure. They are SQL bind placeholders on existing lines: three in
  `retirement.test.ts` (78, 84, 430) and three in `retirementStore.ts` (234, 270, and 248, where RT1's `VALUES` list now
  runs to the eighth placeholder). The other three are pre-existing comments in `db/schema.sql` (139, 451, 919), a frozen
  contract file. This is the same pattern as RT2's GATES amendment A1-1.
- **Spec inconsistency, RT9-P10.** The text says a 99,999 benefit on a 100,000 monthly spend leaves less than half a cent.
  It leaves exactly one cent. The test asserts both readings the spec intends: a 0.33-cent net (yearly spend 1,200,004)
  is not a gap month, and a one-cent net is a gap month.
- **Claim age 61 in S2, S5, S6 and S7.** The contract allows only 62 to 70. The pure function does not check the range of
  the age it is given, so the tests run these examples as the spec states them. They pass the off-range key through a
  cast in the test helper only. No contract type is widened.
- **RT9-C6 to C8.** The spec names C1 to C5, but acceptance #3 asks for eight. C6 to C8 were added: whole-body refusal,
  the nine-key answer, and the monthly bound kept separate from `dollarsToCents`.

## Edited RT-earlier equality lines (#13)
Only the two answer-shape lines in RT1-I2 (`apps/web/app/api/v1/retirement/retirement.test.ts`) changed. Each gains
`...NO_SSA` (claim age null, nine null amounts):
- `expect(data(first).settings).toEqual({ ...SETTINGS, annualSpendCents: null, inflationBp: 300, ...NO_SSA, accountIds: ['zqrt1_a', 'zqrt1_b'] });`
- `expect(data(await get()).settings).toEqual({ ...next, annualSpendCents: null, inflationBp: 300, ...NO_SSA, accountIds: ['zqrt1_c'] });`

Fixtures that gained the two fields (these are not `expect` lines): the `SETTINGS`, `DD` and `TWO` objects in
`retirementUi.test.ts`, and `SETTINGS` in `packages/contracts/retirement.test.ts`.

## RT1-U1 and the fourth marker
RT1-U1 checks that the chart source has exactly three `<ReferenceLine` elements, and acceptance #13 forbids editing that
check. The spec also asks for a "Claims SSA" `ReferenceLine`. To satisfy both, the chart draws "Claims SSA"
(`insideBottomLeft`) and "Runs out" (`insideTopRight`) from one small list through a single `<ReferenceLine`. Each keeps
its own fixed position, 12 px label and dashed stroke. The chart file's header comment says this openly. The reviewer may
prefer to amend RT1-U1 to four elements instead.

## Pure-function output (S1, S2, S3, S5, S7, S9)
Format per point: `[age: total; K band; O band]`. "inForce" shows whether `drawdown.ssa` is present; "claimMonths" is S.
```
S1: inForce=true claimMonths=24 lasts={"kind":"until","monthsAhead":34,"ageMonths":754,"year":2029,"month":10} gap=null
  points(4): [60: 6000000; K 0; O 6000000] [61: 3600000; K 0; O 3600000] [62: 1200000; K 0; O 1200000] [62.8333: 0; K 0; O 0]
S2: inForce=true claimMonths=12 lasts={"kind":"past","age":100} gap={"startMonths":5,"endMonths":12}
  points(41): [60: 11000000; K 10000000; O 1000000] [61: 10000000; K 10000000; O 0] [62: 10000000; K 10000000; O 0] ... [99: 10000000; K 10000000; O 0] [100: 10000000; K 10000000; O 0]
S3: inForce=true claimMonths=24 lasts={"kind":"until","monthsAhead":56,"ageMonths":776,"year":2031,"month":8} gap=null
  points(6): [60: 8000000; K 3000000; O 5000000] [61: 5600000; K 3000000; O 2600000] [62: 3200000; K 3000000; O 200000] [63: 2000000; K 1800000; O 200000] [64: 800000; K 600000; O 200000] [64.6667: 0; K 0; O 0]
S5: inForce=true claimMonths=12 lasts={"kind":"until","monthsAhead":23,"ageMonths":743,"year":2028,"month":11} gap=null
  points(3): [60: 2000000; K 0; O 2000000] [61: 735350; K 0; O 735350] [61.9167: 0; K 0; O 0]
  O(12)=735350 O(13)=668150
S7: inForce=true claimMonths=12 lasts={"kind":"until","monthsAhead":72,"ageMonths":792,"year":2032,"month":12} gap={"startMonths":0,"endMonths":24}
  points(7): [60: 4800000; K 4800000; O 0] [61: 4800000; K 4800000; O 0] [62: 4800000; K 4800000; O 0] [63: 3600000; K 3600000; O 0] [64: 2400000; K 2400000; O 0] [65: 1200000; K 1200000; O 0] [66: 0; K 0; O 0]
S9: inForce=true claimMonths=24 lasts={"kind":"until","monthsAhead":110,"ageMonths":830,"year":2036,"month":2} gap=null
  points(11): [60: 6000000; K 0; O 6000000] [61: 6000000; K 0; O 6000000] [62: 6000000; K 0; O 6000000] [63: 6000000; K 0; O 6000000] [64: 6000000; K 0; O 6000000] [65: 6000000; K 0; O 6000000] [66: 4560000; K 0; O 4560000] [67: 3120000; K 0; O 3120000] [68: 1680000; K 0; O 1680000] [69: 240000; K 0; O 240000] [69.1667: 0; K 0; O 0]
```
For S5, RT9-P5 checks O(12) and O(13) against the independent reference (`rt9Reference`) to within 1 cent, beside the
hand-checked 735,350 ±30 and 668,150 ±30.

## Reference iteration (RT9-P13)
`rt9Reference` in `retirementProjection.test.ts` is a plain loop over doubles, written without calling the
implementation. It keeps both pools and computes the month's net in today's dollars: the spend minus the benefit from the
claim month on, floored at 0 with a comparison. It then inflates that net by the monthly factor raised to t. It pays K
first from V, and otherwise O. It tracks the gap as one run that ends at its first non-gap month, or at V. On fourteen
parameter sets, including S1 to S9 and the long horizon, it matches the implementation's total, K and O within 1 cent at
every month, and gives the same T, gap start and gap end.

## Mutation checks (each reverted; the file was diffed against its backup afterwards)
| Mutation | Tests that failed |
|---|---|
| gap end forced to V | RT9-P2, P10, P13, U1 |
| claim month `t > S` (one month late) | RT9-P1, P2, P3, P5, P6, P10, P11, P13, U1, U2, U5 |
| benefit not inflated | RT9-P5, P10, P13 |
| net not floored at 0 (surplus deposited) | RT9-P14 |
| a stored 0 treated as in force | RT9-P8, U3 |
| fallback to the age-62 amount | RT9-P8 |
| benefit applied from t = 0 | RT9-P1, P2, P3, P5, P6, P8, P10, P11, P13, U1, U2, U3, U5 |
| card end age reverted to the withdrawal age | RT9-U1 |
| Claims SSA marker drawn outside the domain | RT9-U3 |
| Claims SSA marker drawn with an unknown drawdown | RT9-U3 |
| form parse without the monthly bound | RT9-U8 |
| form blank amount sent as 0 | RT9-U8 |
| store UPDATE keeps the old SSA values (COALESCE) | RT9-I3 |
| store reads a stored 0 as null | RT9-I4 |
| view check `claimMonths >= 0` removed | nothing failed. This is an equivalent mutant: a passed claim age is always below the domain start, so `inside()` already excludes it. The check stays as documentation of intent. |

## Not done
- **Headless screenshots** (desktop and 390 px: Accounts tab, SSA tab with the hint, the S2-shaped and S3-shaped pages,
  the `scrollWidth` check, keyboard tab movement) were not taken. This needs the scratch-database and session-cookie
  harness. No real browser run of the dialog exists yet, and the layout at 390 px is unverified beyond the source
  (two-column amount grid below `sm`, three columns from `sm`).
- `RetirementEditButton.tsx` needed no change, and it is unchanged.

## G3 cycle 2 fixes (2026-12-30)
- **B1, label collision.** The "Claims SSA" label keeps `insideBottomLeft` but sits `CLAIMS_ROW_DY = -20` px above the
  bottom row, so it has a row of its own. Which markers render, and their order, did not change. Probe at 390 px with
  `probe2.mjs` (temporary `next.config.ts` patch reverted afterwards; `.next/probe` and database `b8_rt9_probe` removed).
  Text boxes as [left, right, top, bottom]:
  - claim 62 / withdrawal 65: Withdrawals [100, 168, 630, 646]; Claims SSA [128, 191, 610, 626]; Runs out
    [280, 329, 443, 459]; Uncovered [143, 202, 443, 459]; Retire [73, 105, 424, 440].
  - claim 62 / withdrawal 63: Withdrawals [79, 147, 630, 646]; Claims SSA [136, 200, 610, 626]; Runs out
    [282, 331, 443, 459]; Retire [73, 105, 424, 440].
  - In both cases the horizontal extents still overlap, but the rows are separate, with a 4 px vertical gap.
  - Before the fix (G3's probe), Claims SSA was at [128, 191, 612, 628] and [136, 200, 612, 628] with dy -18. At dy 0 it
    shared the 630–646 row.
  - Pre-existing, not touched: in the "clip" case (withdrawal age equal to today), Withdrawals sits at x 16–84, left of the
    plot's left edge at 89. That is RT8's `insideBottomRight` at today's x.
- **Pinned by** a new RT9-U9 case ("the Claims SSA label has a row of its own"):
  - the mapped list holds both 'Claims SSA' and 'Runs out' (this is N1);
  - Claims SSA carries `dy: CLAIMS_ROW_DY` and Runs out carries `dy: 0`;
  - CLAIMS_ROW_DY is at most -16 and above -40;
  - Withdrawals and Retire keep their positions;
  - the chart still has three `<ReferenceLine` elements.
- **Edited RT9 line.** One assertion in the existing RT9-U9 case: the label regex now includes `dy: m\.dy`. The
  position strings did not change.
- **N3.** The chart header now says that Withdrawals (`insideBottomRight`, anchor end) reads to the LEFT of its line, and
  that Claims SSA (`insideBottomLeft`, anchor start) reads to the RIGHT.
- **Reruns.**
  - #1 `exit=0`.
  - #2 (chart and UI test only) `exit=0`.
  - #3 `Tests  348 passed (348)`, then `8` / `15` / `12` / `103`.
  - #13 `0`; #14 `0`; #16 `0`, `0`, `1`; #17 `1`, `2`, `5`, chart `6`, view `3`; #18 `9` (same placeholders as note C).
  - #20: the first attempt failed with `ENOTEMPTY ... .next/build`, caused by a dataless iCloud copy `.next/build/chunks 2`.
    After removing the generated `.next/build` folder the build printed `exit=0`.
  - #21 `Test Files  203 passed (203)`, `Tests  3669 passed (3669)`, `exit=0`.
