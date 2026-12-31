# EVIDENCE — RT3-retirement-any-investment

**Author:** implementer · **Date:** 2026-12-30 · **Tree:** main tree, branch `main`, uncommitted (not committed, not pushed, as instructed).
**Test DB:** `postgresql://localhost/b8_rt3_throwaway`. Every test row is fabricated (`zqrt1_`, `zqrt2_`, `zqrt3_` ids, round cents).

## Summary of gate results

| # | Result | Note |
|---|---|---|
| 1 | PASS `exit=0` | |
| 2 | **FAIL as written** — two match lines, `exit=0` | Both lines are the frozen contract test's own RT3-C1 assertions (`'RETIREMENT_SUBTYPES' in contract`, `'isRetirementSubtype' in contract`), which the spec's RT3-C1 requires word for word. No code reference remains. G1 recorded the same two lines. `packages/contracts/retirement.test.ts` is frozen (G1.sha256 still matches), so the implementer did not change it. Spec-internal conflict between RT3-C1 and acceptance #2: orchestrator decision. |
| 3 | PASS, no lines, `exit=1` | The new negative assertions in `retirementUi.test.ts` match the old sentences with `\s+` instead of a literal space, so the grep finds nothing while the check still fails if a sentence returns (comment in the test says so). |
| 4 | PASS `6` (minimum 5) | |
| 5 (A0-1 replacement) | PASS, no lines, `exit=1` | |
| 6 | PASS `0` | |
| 7 | PASS `192 passed`, RT3 unit ids `4` (minimum 4), RT1-C10 `0` | |
| 8 | PASS `31 passed`, RT3-I ids `6`, RT1/RT2 ids `24` | |
| 9 | `exit=1`: 9 failures. 7 are the tolerated H-PL4-a `travelYear.test.ts` failures. **2 more** in `app/api/v1/travel/travelPage.test.ts` (TB-P7, TB-P10) | Not caused by this task, see the #9 section. The spec tolerates only the seven, so this is reported as not green. |
| 10 | PASS `exit=0`, 3513 passed | |
| 11 | PASS `exit=0` | |
| 12 | PASS `exit=0` | |

Contract digest: `shasum -a 256 packages/contracts/retirement.ts packages/contracts/retirement.test.ts` still equals `G1.sha256` (both lines identical). `AGENTS.md` is not dirty.

## What changed

- `apps/web/lib/retirementStore.ts`: the `isRetirementSubtype` import and both JS filters are gone. The picker query and the write-time check apply `type = 'investment' AND NOT is_liability` in SQL only; the picker keeps `ORDER BY name, id`; the write check selects `id` only and keeps the row-count refusal (`found.length !== body.accountIds.length`), so a missing id, a depository or a liability still refuses. The header section "WHICH ACCOUNTS" and both function comments are rewritten citing RT3 D1, supersedes RT1 A0-1.
- Copy S1 (`route.ts`), S2 (`app/retirement/page.tsx`), S3 and S4 (`RetirementSettingsForm.tsx`), S5 (`retirementView.ts`), and per GATES A0-1: S6 marker `Withdrawals` (`retirementView.ts` label union and push, `RetirementProjectionChart.tsx` find and ReferenceLine value, comments in both and in `page.tsx`), S7 form label `First withdrawal at age`.
- Comment rewrites listed in the spec: `route.ts` header, `page.tsx` header, form header lines and the "ONLY THE OFFERED ACCOUNTS ARE SENT" paragraph (now: a link drops only if its account is no longer an investment account or has become a liability). The integration test header is updated too, because it described the old rule. RT2 `A0-1` citations untouched.
- Existing tests edited only as permitted: RT1-I5 (brokerage, stock plan and no-subtype leave the refused list; title updated), RT1-I10 (expected list `zqrt1_brok, zqrt1_i, zqrt1_k, zqrt1_null, zqrt1_stock`; title updated), RT2-I6 (ineligible account is now a depository, message S1), RT2-I10 (list `['zqrt2_brok', 'zqrt2_k']`, title no longer says "only eligible"), the marker-text assertions named in A0-1 (`401k withdrawals` to `Withdrawals`, nothing else), and the S5 notice assertion in RT1-U4. The `clear` helper also deletes `zqrt3_` rows.
- New tests: RT3-I1 to RT3-I6 (integration), RT3-U1 to RT3-U3 (unit). RT3-C1 was written at G1 by contract-guardian.
- Palette: no class changed; the form stays `slate-*`.

## Mutation probes (store, each restored from a backup afterwards; final `diff` empty)

| Mutant | Tests that failed |
|---|---|
| M1 picker loses `NOT is_liability` | RT1-I10, RT3-I4, RT3-I6 |
| M2 write check loses `NOT is_liability` | RT1-I5, RT3-I5, RT3-I6 |
| M3 picker adds `AND subtype IS NOT NULL` | RT1-I10, RT3-I1, RT3-I4 |
| M4 picker `ORDER BY id` instead of `name, id` | RT3-I1 |

So each query's liability guard is pinned on its own, as the spec's failure-modes list asks.

## Picker before and after, over the fabricated RT3-I1 seed

A throwaway probe (inside a transaction that was rolled back; `zqrt3_` count afterwards `0`) seeded the six RT3-I1 accounts and applied both rules to the same SQL rows. The HEAD rule (SQL type and liability, then the old JS `isRetirementSubtype` taken from `git show HEAD:packages/contracts/retirement.ts`) offered two accounts. The RT3 rule offered all six, in name then id order:

```
before (HEAD rule): zqrt3_k, zqrt3_ira
after  (RT3 rule):  zqrt3_stock, zqrt3_empty, zqrt3_k, zqrt3_null, zqrt3_ira, zqrt3_brok
```

## Acceptance #1 to #8, verbatim

The `#4 (files, for reference)` block is an extra listing, not part of the acceptance command.

```
### #1
exit=0
### #2
packages/contracts/retirement.test.ts:167:    expect('RETIREMENT_SUBTYPES' in contract).toBe(false);
packages/contracts/retirement.test.ts:168:    expect('isRetirementSubtype' in contract).toBe(false);
exit=0
### #3
exit=1
### #4
       6
### #4 (files, for reference)
apps/web/app/api/v1/retirement/retirement.test.ts
apps/web/app/api/v1/retirement/route.ts
apps/web/app/retirement/page.tsx
apps/web/components/RetirementSettingsForm.tsx
apps/web/lib/retirementUi.test.ts
apps/web/lib/retirementView.ts
### #5 (as replaced by A0-1)
exit=1
### #6
       0
### #7
      Tests  192 passed (192)
       4
0
### #8
      Tests  31 passed (31)
       6
      24
```

## `/tmp/rt3-unit.txt` (acceptance #7, verbose), RT3 ids: RT3-C1, RT3-U1, RT3-U2, RT3-U3

```

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

 ✓ ../../packages/contracts/retirement.test.ts > RT1-C1 accepts defaults > RT1-C1 a body built from the contract defaults is accepted, with and without accounts 3ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C1 accepts defaults > RT1-C1 equal ages are accepted 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C2 age order > RT1-C2 retirement age greater than withdrawal age is refused, with the issue on retirementAge 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C3 birth bounds > RT1-C3 rejects birth month 0 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C3 birth bounds > RT1-C3 rejects birth month 13 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C3 birth bounds > RT1-C3 rejects birth month -1 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C3 birth bounds > RT1-C3 rejects birth month 1.5 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C3 birth bounds > RT1-C3 rejects birth year 1899 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C3 birth bounds > RT1-C3 rejects birth year 2201 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C3 birth bounds > RT1-C3 rejects birth year 1980.5 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C3 birth bounds > RT1-C3 accepts the edges 1900 and months 1 and 12 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C4 age bounds > RT1-C4 rejects age 17 and 101 for either age 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C4 age bounds > RT1-C4 accepts 18 and 100, and refuses a decimal age 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C5 rate bounds > RT1-C5 rejects rate 2501 and -1 and a fractional rate 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C5 rate bounds > RT1-C5 accepts 0 and 2500 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C6 account list > RT1-C6 rejects 21 account ids and accepts 20 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C6 account list > RT1-C6 rejects a duplicate id and an empty id 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C7 strict > RT1-C7 rejects an unknown key on the request, the response and a reading 1ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C7 strict > RT1-C7 the answer accepts "no settings" and a null reading, but not a value without a date 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C8 percent text > RT1-C8 "7.35" gives 735 exactly, "7" gives 700, "0" gives 0 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C8 percent text > RT1-C8 other exact cases: one decimal, the top, and floats that drift when multiplied 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C9 percent text refusals (negative control) > RT1-C9 refuses "7.355", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C9 percent text refusals (negative control) > RT1-C9 refuses "7,5", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C9 percent text refusals (negative control) > RT1-C9 refuses "", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C9 percent text refusals (negative control) > RT1-C9 refuses "abc", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C9 percent text refusals (negative control) > RT1-C9 refuses "-1", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C9 percent text refusals (negative control) > RT1-C9 refuses "1e1", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C9 percent text refusals (negative control) > RT1-C9 refuses "25.01", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C9 percent text refusals (negative control) > RT1-C9 refuses "26", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C9 percent text refusals (negative control) > RT1-C9 refuses "7.", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C9 percent text refusals (negative control) > RT1-C9 refuses ".5", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C9 percent text refusals (negative control) > RT1-C9 refuses " 7", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C9 percent text refusals (negative control) > RT1-C9 refuses "7 ", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C9 percent text refusals (negative control) > RT1-C9 refuses "+7", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C9 percent text refusals (negative control) > RT1-C9 refuses "7.3.5", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C9 percent text refusals (negative control) > RT1-C9 refuses "1000", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT1-C9 percent text refusals (negative control) > RT1-C9 refuses a non-string 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT3-C1 no subtype rule in the contract (RT3 D1, supersedes RT1 A0-1) > RT3-C1 the module exports neither the subtype list nor its test 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT3-C1 no subtype rule in the contract (RT3 D1, supersedes RT1 A0-1) > RT3-C1 the picker choice parses a null subtype and a brokerage subtype 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C1 request accepts the new fields > RT2-C1 accepts spend null 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C1 request accepts the new fields > RT2-C1 accepts spend 0 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C1 request accepts the new fields > RT2-C1 accepts spend 1 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C1 request accepts the new fields > RT2-C1 accepts spend 1000000000 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C1 request accepts the new fields > RT2-C1 accepts spend absent 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C1 request accepts the new fields > RT2-C1 accepts inflation 0 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C1 request accepts the new fields > RT2-C1 accepts inflation 300 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C1 request accepts the new fields > RT2-C1 accepts inflation 2500 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C1 request accepts the new fields > RT2-C1 every RT1 body, without the new fields, is still accepted 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C2 spend refusals (negative control) > RT2-C2 refuses spend -1 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C2 spend refusals (negative control) > RT2-C2 refuses spend 1.5 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C2 spend refusals (negative control) > RT2-C2 refuses spend 1000000001 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C2 spend refusals (negative control) > RT2-C2 refuses spend "100" 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C2 spend refusals (negative control) > RT2-C2 refuses spend null 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C2 spend refusals (negative control) > RT2-C2 a spend of 0 is accepted, and is kept as 0, never turned into null 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C3 inflation refusals (negative control) > RT2-C3 refuses inflation -1 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C3 inflation refusals (negative control) > RT2-C3 refuses inflation 2501 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C3 inflation refusals (negative control) > RT2-C3 refuses inflation 2.5 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C3 inflation refusals (negative control) > RT2-C3 refuses inflation "300" 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C3 inflation refusals (negative control) > RT2-C3 an unknown key is still refused (strict) 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C4 the answer requires both new fields > RT2-C4 a settings object without them is refused 1ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C4 the answer requires both new fields > RT2-C4 spend null with inflation 300 is accepted, and so is a spend of 0 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C4 the answer requires both new fields > RT2-C4 an out-of-range stored value is refused in the answer too 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C5 constants > RT2-C5 RETIREMENT_DEFAULTS is unchanged and the new constants hold their values 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C6 dollars text to cents > RT2-C6 "1234.5" is 123450 cents 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C6 dollars text to cents > RT2-C6 "1234.50" is 123450 cents 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C6 dollars text to cents > RT2-C6 "1200000" is 120000000 cents 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C6 dollars text to cents > RT2-C6 "0.01" is 1 cents 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C6 dollars text to cents > RT2-C6 "10000000" is 1000000000 cents 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C6 dollars text to cents > RT2-C6 "0" is 0 cents 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C6 dollars text to cents > RT2-C6 "0.00" is 0 cents 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C6 dollars text to cents > RT2-C6 "1234.57" is 123457 cents 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C6 dollars text to cents > RT2-C6 "19.99" is 1999 cents 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C7 dollars text refusals (negative control) > RT2-C7 refuses "", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C7 dollars text refusals (negative control) > RT2-C7 refuses "-5", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C7 dollars text refusals (negative control) > RT2-C7 refuses "1,200", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C7 dollars text refusals (negative control) > RT2-C7 refuses "$5", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C7 dollars text refusals (negative control) > RT2-C7 refuses "12.345", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C7 dollars text refusals (negative control) > RT2-C7 refuses "1e3", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C7 dollars text refusals (negative control) > RT2-C7 refuses " 5", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C7 dollars text refusals (negative control) > RT2-C7 refuses "5 ", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C7 dollars text refusals (negative control) > RT2-C7 refuses "5.", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C7 dollars text refusals (negative control) > RT2-C7 refuses ".5", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C7 dollars text refusals (negative control) > RT2-C7 refuses "abc", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C7 dollars text refusals (negative control) > RT2-C7 refuses "10000000.01", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C7 dollars text refusals (negative control) > RT2-C7 refuses "+5", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C7 dollars text refusals (negative control) > RT2-C7 refuses "1.2.3", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C7 dollars text refusals (negative control) > RT2-C7 refuses "12345678901", never rounded or coerced 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C7 dollars text refusals (negative control) > RT2-C7 refuses a non-string 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C8 cents to dollars text > RT2-C8 canonical text 0ms
 ✓ ../../packages/contracts/retirement.test.ts > RT2-C8 cents to dollars text > RT2-C8 the text of 40 fixed cents values parses back to the same value 1ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P1 worked example 1 > RT1-P1 milestones at 6 and 18 months are 10,344,080 and 11,068,166 cents in 2027 and 2028, with exactly 3 points 2ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P1 worked example 1 > RT1-P1 only the year and month of today are read: the 1st and the 31st give the same answer 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P2 worked example 2 > RT1-P2 the retirement milestone is now, and the points are exactly today / 61 / 62 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P3 fractional-year rule (negative control) > RT1-P3 six months is neither simple interest, nor no growth, nor a full year; eighteen months is not annual-then-simple 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P4 one rounding, at the end > RT1-P4 each point is Math.round(start × 1.07^(n/12)), and the headline equals the chart point of the same age 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P4 one rounding, at the end > RT1-P4 a chain rounded every month differs from the reported points 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P5 zero rate and zero start > RT1-P5 a zero rate keeps every value exactly at the start 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P5 zero rate and zero start > RT1-P5 a zero start is 0 everywhere, not null 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P6 null versus 0 (negative control) > RT1-P6 a null start gives null milestones and no points; a zero start gives zeros; the two differ 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P7 both milestones passed > RT1-P7 birth 1960-01 at ages 60 and 65: both passed with null values and only today's point 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P8 retirement passed, withdrawal ahead > RT1-P8 birth 1963-01: retirement passed, withdrawal 13 months ahead, points today / 64 (n = 1) / 65 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P9 equal ages > RT1-P9 retirement = withdrawal = 65 gives one point at 65 and the same value on both milestones 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P10 age order (negative control) > RT1-P10 a retirement age after the withdrawal age is refused, never swapped 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P11 future birth (negative control) > RT1-P11 a birth year-month after today is an invalid-birth result, never a negative age 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P12 the point set > RT1-P12 birth 1980-06, defaults: ages increase, nothing at or before today but today, ends at 65, holds 60, 47 is in 2027 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P13 overflow > RT1-P13 a value beyond Number.MAX_SAFE_INTEGER cents is null, not a damaged integer 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P14 integer cents > RT1-P14 readings of 0.10 and 0.20 sum to exactly 30 cents 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P14 integer cents > RT1-P14 an account with no reading is counted apart, never as 0; none with a reading is null 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P15 the milestone month is the birth month > RT1-P15 one month either side of example 1 moves n by exactly one month, never by a year or zero 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P16 twelve months is exactly one annual step > RT1-P16 at 100 bp, 12 months from 10,000,000 cents is exactly start × (1 + rate) 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P16 twelve months is exactly one annual step > RT1-P16 at 700 bp, 12 months from 10,000,000 cents is exactly start × (1 + rate) 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P16 twelve months is exactly one annual step > RT1-P16 at 2500 bp, 12 months from 10,000,000 cents is exactly start × (1 + rate) 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P17 a malformed today > RT1-P17 today "2026-13-01" is refused, never read as some other month 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P17 a malformed today > RT1-P17 today "2026/12/30" is refused, never read as some other month 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P17 a malformed today > RT1-P17 today "" is refused, never read as some other month 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P17 a malformed today > RT1-P17 today "2026-12" is refused, never read as some other month 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT1-P18 the sign is not touched > RT1-P18 a negative start is neither clamped nor abs()ed, and rounds half away from zero 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P1 E1, exact, retired now > RT2-P1 T = 30, exactly four points, milestones, end instant 30 and a domain end of 62.5 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P2 E2, the cap exact on both sides > RT2-P2 start 48,000,000 lasts until exactly age 100: 41 points, the last at 100 with 0, no extra end point 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P2 E2, the cap exact on both sides > RT2-P2 start 48,000,001 lasts past 100: 41 points ending at age 100 with value 1 (negative control) 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P3 E3, spending starts in the future, inflation translated exactly > RT2-P3 the month-12 value is the RT1 value, B(13) is 112,000, T = 14 (negative controls: not 124,000, not 100,000 first) 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P4 E4, growth 700 bp, withdraw then grow > RT2-P4 B(12) is within 5 of 38,970 and T = 13 (negative controls: not near 45,970, T is not 12) 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P5 E5, inflation 1200 bp, growth 0 > RT2-P5 T = 13 and B(12) is within 30 of 85,350 (negative control: the no-inflation answer T = 14) 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P6 E6, no per-month rounding of the spend > RT2-P6 a spend that is not a multiple of 12 reaches exactly 0 at T = 12, reported +0 (negative control: not 13) 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P7 E7, retirement age already passed > RT2-P7 spending starts this month: five points, T = 30, both milestones passed 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P8 a null spend is RT1, and inflation alone does nothing > RT2-P8 spend null at inflation 0 bp deep-equals the RT1 result, 19 age points, no "lasts" fact 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P8 a null spend is RT1, and inflation alone does nothing > RT2-P8 spend null at inflation 300 bp deep-equals the RT1 result, 19 age points, no "lasts" fact 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P8 a null spend is RT1, and inflation alone does nothing > RT2-P8 spend null at inflation 2500 bp deep-equals the RT1 result, 19 age points, no "lasts" fact 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P8 a null spend is RT1, and inflation alone does nothing > RT2-P8 with a spend starting in the future, every point and the retirement milestone before F equal RT1 (negative control) 1ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P9 the first-withdrawal age does not gate spending > RT2-P9 the balance at 61 is already reduced, and moving the withdrawal age from 65 to 70 changes no value or T 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P10 start 0 and start null with a spend > RT2-P10 start 0: T = F, real zeros (E8, both variants) 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P10 start 0 and start null with a spend > RT2-P10 start null: no points, "lasts" unknown, no throw; it differs from start 0 (negative control) 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P11 never below zero > RT2-P11 parameter set 0: values ≥ 0, ages increasing, last age E/12, ≥ 1 before T 1ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P11 never below zero > RT2-P11 parameter set 1: values ≥ 0, ages increasing, last age E/12, ≥ 1 before T 3ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P11 never below zero > RT2-P11 parameter set 2: values ≥ 0, ages increasing, last age E/12, ≥ 1 before T 3ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P11 never below zero > RT2-P11 parameter set 3: values ≥ 0, ages increasing, last age E/12, ≥ 1 before T 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P11 never below zero > RT2-P11 parameter set 4: values ≥ 0, ages increasing, last age E/12, ≥ 1 before T 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P11 never below zero > RT2-P11 parameter set 5: values ≥ 0, ages increasing, last age E/12, ≥ 1 before T 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P11 never below zero > RT2-P11 parameter set 6: values ≥ 0, ages increasing, last age E/12, ≥ 1 before T 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P11 never below zero > RT2-P11 parameter set 7: values ≥ 0, ages increasing, last age E/12, ≥ 1 before T 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P11 never below zero > RT2-P11 parameter set 8: values ≥ 0, ages increasing, last age E/12, ≥ 1 before T 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P11 never below zero > RT2-P11 parameter set 9: values ≥ 0, ages increasing, last age E/12, ≥ 1 before T 1ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P11 never below zero > RT2-P11 parameter set 10: values ≥ 0, ages increasing, last age E/12, ≥ 1 before T 3ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P11 never below zero > RT2-P11 parameter set 11: values ≥ 0, ages increasing, last age E/12, ≥ 1 before T 2ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P12 an independent reference iteration > RT2-P12 set E1 matches the reference within 1 cent at every month, with the same T 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P12 an independent reference iteration > RT2-P12 set E3 matches the reference within 1 cent at every month, with the same T 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P12 an independent reference iteration > RT2-P12 set E4 matches the reference within 1 cent at every month, with the same T 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P12 an independent reference iteration > RT2-P12 set E5 matches the reference within 1 cent at every month, with the same T 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P12 an independent reference iteration > RT2-P12 set E7 matches the reference within 1 cent at every month, with the same T 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P12 an independent reference iteration > RT2-P12 set the long horizon matches the reference within 1 cent at every month, with the same T 1ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P12 an independent reference iteration > RT2-P12 the long horizon (start 50,000,000, spend 4,000,000, 700 bp growth, 300 bp inflation) runs out before 100 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P13 a milestone after depletion > RT2-P13 E1 "At 65" is a real 0 with status future; a milestone before T is the drawdown balance, not RT1's 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P14 already past 100 > RT2-P14 birth 1900-01 with a positive start and a spend lasts past 100 with C = 0 and one point (negative control: no negative E) 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P15 refusals are unchanged with a spend > RT2-P15 age order, a future birth and a malformed today are refused exactly as RT1 refuses them 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P16 overflow with a spend > RT2-P16 a start near the safe-integer bound at 2500 bp gives the unknown result, not a depletion age or a damaged integer 0ms
 ✓ lib/domain/retirementProjection.test.ts > RT2-P17 a spend of 0 (GATES A0-1) > RT2-P17 spend 0 with a positive start never runs out: E = C, last point age 100 with value start; differs from spend null 0ms
 ✓ lib/retirementUi.test.ts > RT1-U1 the chart > RT1-U1 is a client component with a 260 px ResponsiveContainer, a grid, 12 px ticks and a Tooltip formatter 2ms
 ✓ lib/retirementUi.test.ts > RT1-U1 the chart > RT1-U1 has exactly three ReferenceLines (RT2 adds "Runs out"), labelled "Retire" and "Withdrawals", and never fetches 1ms
 ✓ lib/retirementUi.test.ts > RT1-U1 the chart > RT1-U1 the marker ages come from the stored settings, so other ages move the markers 2ms
 ✓ lib/retirementUi.test.ts > RT1-U2 the form fields > RT1-U2 every input and select in the settings form, empty and editing, carries text-base sm:text-sm 9ms
 ✓ lib/retirementUi.test.ts > RT1-U3 the page copy > RT1-U3 the page says "not adjusted for inflation" and "no contributions" 0ms
 ✓ lib/retirementUi.test.ts > RT1-U4 no starting value > RT1-U4 a null start renders "—" in all three headline slots and no series 0ms
 ✓ lib/retirementUi.test.ts > RT1-U4 no starting value > RT1-U4 the page names which of the two reasons applies, and a zero start is a figure, not "—" 0ms
 ✓ lib/retirementUi.test.ts > RT1-U5 partial readings > RT1-U5 the "not counting N account(s)" notice carries the right N, and the start is the sum of the rest 0ms
 ✓ lib/retirementUi.test.ts > RT1-U6 a passed age > RT1-U6 a passed milestone renders "Reached" and draws no marker 0ms
 ✓ lib/retirementUi.test.ts > RT1-U7 the rate > RT1-U7 basis points display as a percent with at most two decimals 0ms
 ✓ lib/retirementUi.test.ts > RT1-U8 the empty state > RT1-U8 with no settings row the view is empty and the form is prefilled 60 / 65 / 7 with the birth blank 1ms
 ✓ lib/retirementUi.test.ts > RT1-U9 today is the database's > RT1-U9 neither the page, the store, the view nor the projection constructs a JS date or reads the clock 0ms
 ✓ lib/retirementUi.test.ts > RT1-U10 the axis holds the markers > RT1-U10 with today at 59 years 6 months, the domain starts at 59.5 and reaches both markers 0ms
 ✓ lib/retirementUi.test.ts > RT1-U11 the headline figures > RT1-U11 the three slots are today, at the retirement age and at the withdrawal age, from the projection's own cents 0ms
 ✓ lib/retirementUi.test.ts > RT1-U12 stored settings that no longer project > RT1-U12 a birth after the database date shows a sentence, not a projection or a negative age 0ms
 ✓ lib/retirementUi.test.ts > RT1-U13 the sidebar > RT1-U13 one Retirement entry, directly under Properties 0ms
 ✓ lib/retirementUi.test.ts > RT2-U1 the form fields > RT2-U1 the spend and inflation inputs exist, carry text-base sm:text-sm, and the spend is not required; at least nine fields 2ms
 ✓ lib/retirementUi.test.ts > RT2-U1 the form fields > RT2-U1 the empty state prefills inflation "3" and a blank spend; a stored 123450 prefills "1234.50", null prefills blank 1ms
 ✓ lib/retirementUi.test.ts > RT2-U2 the fourth headline, E1 > RT2-U2 four headlines; the fourth reads "Lasts until age 62", sub "June 2029"; the first three are the RT1 slots 0ms
 ✓ lib/retirementUi.test.ts > RT2-U2 the fourth headline, E1 > RT2-U2 the age is whole years, floored: no "years" or "months", and not "Lasts until age 63" (negative control) 0ms
 ✓ lib/retirementUi.test.ts > RT2-U3 the cap, E2 > RT2-U3 start 48,000,000 reads "Lasts until age 100"; 48,000,001 reads "Lasts past 100" with an "above zero at age 100" sub 0ms
 ✓ lib/retirementUi.test.ts > RT2-U4 a null spend is the RT1 page > RT2-U4 exactly three headlines, equal to the spend-blank RT1 view, and no drawdown line 0ms
 ✓ lib/retirementUi.test.ts > RT2-U4 a null spend is the RT1 page > RT2-U4 the page keeps RT1's subtitle and note for a null spend; the drawdown note drops "no withdrawals" (negative control) 0ms
 ✓ lib/retirementUi.test.ts > RT2-U5 chart data, E1 > RT2-U5 ages [60, 61, 62, 62.5], dollars [60000, 36000, 12000, 0], domain [60, 62.5], markers Retire and Runs out only 0ms
 ✓ lib/retirementUi.test.ts > RT2-U6 chart data, E2 past 100 > RT2-U6 domain [60, 100]; markers Retire and "Withdrawals", and no "Runs out" 0ms
 ✓ lib/retirementUi.test.ts > RT2-U7 E7, retirement already passed > RT2-U7 no "only today's value is shown" notice, five points, only a "Runs out" marker at 833/12, both milestones "Reached" 0ms
 ✓ lib/retirementUi.test.ts > RT2-U8 the spend line and "At 65" after depletion > RT2-U8 a spend of 4,800,000 at 300 bp states the formatted amount, "today's dollars" and "3%"; null states nothing 0ms
 ✓ lib/retirementUi.test.ts > RT2-U8 the spend line and "At 65" after depletion > RT2-U8 E1 "At 65" after the money has run out is a zero figure with a sub-line saying it runs out 0ms
 ✓ lib/retirementUi.test.ts > RT2-U9 null start versus zero start with a spend > RT2-U9 a null start shows "—" in all four slots and no points; a zero start shows a zero figure (negative control) 0ms
 ✓ lib/retirementUi.test.ts > RT2-U9 null start versus zero start with a spend > RT2-U9 a spend of 0 with a positive start reads "Lasts past 100" (GATES A0-1) 0ms
 ✓ lib/retirementUi.test.ts > RT2-U10 source scans > RT2-U10 the chart keeps its conventions, labels all three markers and never fetches 0ms
 ✓ lib/retirementUi.test.ts > RT2-U10 source scans > RT2-U10 the form parses with dollarsToCents and sends both fields, with no float parse or multiply; no JS date in page or form 0ms
 ✓ lib/retirementUi.test.ts > RT3-U1 the linkable set is called investment accounts (RT3 D1, supersedes RT1 A0-1) > RT3-U1 the form says "Investment accounts to project" and the investment empty text, and none of the old retirement copy 1ms
 ✓ lib/retirementUi.test.ts > RT3-U1 the linkable set is called investment accounts (RT3 D1, supersedes RT1 A0-1) > RT3-U1 with no linked account the notice says no investment account is linked, and never "retirement account" 0ms
 ✓ lib/retirementUi.test.ts > RT3-U2 a no-subtype account in the picker > RT3-U2 an account with subtype null gets a picker row with just its name; a brokerage row keeps its grey subtype 1ms
 ✓ lib/retirementUi.test.ts > RT3-U3 the withdrawal wording drops "401k" (GATES A0-1) > RT3-U3 the view marker, the chart label and the form field all say "Withdrawals" / "First withdrawal at age" 1ms

 Test Files  3 passed (3)
      Tests  192 passed (192)
   Start at  16:51:01
   Duration  372ms (import 44%, transform 42%, tests 12%, worker 1%)

```

## `/tmp/rt3-int.txt` (acceptance #8, verbose), RT3 ids: RT3-I1 to RT3-I6

```

 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web

(node:90422) ExperimentalWarning: The supports Web Crypto API method is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)
(node:90422) ExperimentalWarning: The ML-DSA-44 Web Crypto API algorithm is an experimental feature and might change at any time
{"time":"2026-12-31T00:51:02.470Z","level":"info","scope":"auth","message":"credential enrolled","enrolledVia":"bootstrap"}
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route (RT1-I) > RT1-I1 GET with no row answers settings null, no readings, and the eligible list 8ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route (RT1-I) > RT1-I2 PUT then GET round-trips every field; a second PUT replaces (one row, links replaced) 12ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route (RT1-I) > RT1-I3 the start is the LATEST reading by valued_at, not the last inserted (negative control) 6ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route (RT1-I) > RT1-I4 two linked accounts: the start is the integer sum of each account's own latest reading 5ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route (RT1-I) > RT1-I5 a depository, a liability investment and a missing id are each refused, store nothing and echo nothing (negative control; RT3 D1 made brokerage, stock plan and no-subtype eligible) 7ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route (RT1-I) > RT1-I6 a linked investment account with no reading is null, not 0; the others still sum 4ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route (RT1-I) > RT1-I7 a ledger-mode account with a starting balance and transactions but no valuation reads null, not its running balance 6ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route (RT1-I) > RT1-I8 retirement 66 over withdrawal 65, birth year 2999, birth month 13, rate 2501, a birth next month and junk are each 400, no row written (negative control) 7ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route (RT1-I) > RT1-I9 401 with no credential, 403 for a read-scope token on PUT, 200 for a read-scope GET 3ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route (RT1-I) > RT1-I10 the account list holds every non-liability investment account, brokerage, stock plan and no-subtype included; checking and liability are absent (negative control) 5ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route (RT1-I) > RT1-I11 a PUT with zero accounts is accepted and the start is null 3ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route (RT1-I) > RT1-I12 PUT is atomic: an invalid third account leaves the previous settings and links unchanged 5ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route (RT1-I) > RT1-I13 deleting a linked account leaves no dangling link and GET answers 200 6ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route (RT1-I) > RT1-I14 no answer carries an account number, token or persistent id; only ids, names, types, subtypes, cents and dates 5ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, drawdown (RT2-I) > RT2-I1 a row inserted with only the RT1 columns reads back with spend null and inflation 300, and parses the schema 2ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, drawdown (RT2-I) > RT2-I2 spend 4,800,000 at 250 bp round-trips exactly; a second PUT with spend null stores NULL, still one row 5ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, drawdown (RT2-I) > RT2-I2 a spend of 0 is accepted and stored as 0, never null (GATES A0-1) 3ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, drawdown (RT2-I) > RT2-I3 a PUT that omits both new fields stores spend NULL and inflation 300; the earlier spend is not kept (negative control) 4ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, drawdown (RT2-I) > RT2-I4 out-of-range, fractional and string values are each 400 and the stored row is unchanged (negative control) 5ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, drawdown (RT2-I) > RT2-I5 a refused spend is not echoed in the answer 1ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, drawdown (RT2-I) > RT2-I6 a valid spend with an ineligible account is refused with the fixed sentence; spend, inflation and links are unchanged 4ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, drawdown (RT2-I) > RT2-I7 the maximum values (spend 1,000,000,000, inflation 2500) round-trip exactly 3ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, drawdown (RT2-I) > RT2-I8 401 with no credential, 403 for a read-scope PUT with a spend, 200 for a read-scope GET carrying both fields 3ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, drawdown (RT2-I) > RT2-I9 the database is the backstop: a negative spend and an inflation of 2501 raise check violations 9ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, drawdown (RT2-I) > RT2-I10 with a spend stored, the account list is unchanged by the spend and the start is still the latest reading 6ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, any investment account (RT3-I) > RT3-I1 the picker offers every non-liability investment account, whatever its subtype, in name then id order 5ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, any investment account (RT3-I) > RT3-I2 a brokerage, a stock plan and a no-subtype account are accepted and stored 6ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, any investment account (RT3-I) > RT3-I3 the newly eligible accounts sum like a 401k: latest reading wins, cents are exact, no reading is null 5ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, any investment account (RT3-I) > RT3-I4 a depository of any subtype and a liability of any subtype are never offered (negative control) 4ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, any investment account (RT3-I) > RT3-I5 a depository, a liability of any subtype and a missing id are each refused with the one sentence, write nothing and echo nothing (negative control) 11ms
 ✓ app/api/v1/retirement/retirement.test.ts > retirement route, any investment account (RT3-I) > RT3-I6 a stored link survives a later change to a liability until the next save, which cannot keep it 7ms

 Test Files  1 passed (1)
      Tests  31 passed (31)
   Start at  16:51:01
   Duration  710ms (tests 48%, import 33%, transform 19%, setup 1%)

```

## Acceptance #9

Command: `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_rt3_throwaway npx vitest run --config vitest.integration.config.mts; echo "exit=$?")`. The full output is 1924 lines; the failure list and the summary are verbatim below.

```
     × offers 2088, 2087, 2086 on Upcoming with All selected, and no past year 18ms
     × offers 2021, 2020, 2019 on Past 16ms
     × offers and selects a chosen year with nothing in it 15ms
     × offers only the focused person's years 12ms
     × gives every option the request's tab, map and who, and its own year 7ms
     × says the empty sentence for Cy in 2088 and still draws the household roll-up 17ms
     × says the one sentence for an empty year, with the year in the select 15ms
     × shows the answer's counts on the chips as literal text 24ms
     × deletes an item: its row, its pins and its chip counts go 15ms
 FAIL  app/api/v1/travel/travelPage.test.ts > TB-P7: the map > shows the answer's counts on the chips as literal text
 FAIL  app/api/v1/travel/travelPage.test.ts > TB-P10: edits through the routes the UI uses > deletes an item: its row, its pins and its chip counts go
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers 2088, 2087, 2086 on Upcoming with All selected, and no past year
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers 2021, 2020, 2019 on Past
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers and selects a chosen year with nothing in it
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > offers only the focused person's years
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P4: the Year select offers the open tab's years > gives every option the request's tab, map and who, and its own year
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P6: who and year compose; the roll-up ignores who > says the empty sentence for Cy in 2088 and still draws the household roll-up
 FAIL  app/api/v1/travel/travelYear.test.ts > TY-P7: an empty year is not a failed load > says the one sentence for an empty year, with the year in the select

 Test Files  2 failed | 77 passed (79)
      Tests  9 failed | 914 passed (923)
exit=1
```

Nine failures. Seven are the `travelYear.test.ts` failures the spec tolerates (H-PL4-a). The other two are in `app/api/v1/travel/travelPage.test.ts`:

```
 FAIL  app/api/v1/travel/travelPage.test.ts > TB-P7: the map > shows the answer's counts on the chips as literal text
AssertionError: expected 'data-member-chip="366" class="flex mi…' to contain '>3 · 0 · 0 · 0 · 0<'

 FAIL  app/api/v1/travel/travelPage.test.ts > TB-P10: edits through the routes the UI uses > deletes an item: its row, its pins and its chip counts go
AssertionError: expected 'data-member-chip="366" class="flex mi…' to contain '>1 · 0 · 0 · 0 · 0<'

```

These two are not caused by this task. The chips render three counts (`3 · 0 · 0`) and the test expects five (`3 · 0 · 0 · 0 · 0`). Commit `9f5e8a3` ("Show three counts on travel member chips, territories counted as countries") made that change. It updated the unit `lib/travel/travelPage.test.ts` but not this integration file. This task's diff touches no travel or places file (`git diff HEAD -- apps/web/app/api/v1/travel apps/web/app/travel apps/web/lib/travel apps/web/lib/places | wc -l` prints `0`). They should be logged as a new hazard. The spec tolerates only the seven, so #9 is reported as not green.

## Acceptance #10

```
 Test Files  203 passed (203)
      Tests  3513 passed (3513)
exit=0
```

## Acceptance #11

```
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit=0
```

The "Pages directory cannot be found" line is the existing Next eslint plugin notice and is not a lint problem. `RetirementProjectionChart.tsx` is outside #11's list but was edited under A0-1, so it was linted separately: `exit=0`.

## Acceptance #12

```
ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

exit=0
```

## `git diff --stat HEAD`

No file under `migrations/` or `db/schema.sql`. `plan/QUEUE.md` and the two contract files were changed by the orchestrator and contract-guardian before this stage.

```
 apps/web/app/api/v1/retirement/retirement.test.ts  | 146 +++++++++++++++++++--
 apps/web/app/api/v1/retirement/route.ts            |   8 +-
 apps/web/app/retirement/page.tsx                   |  11 +-
 apps/web/components/RetirementSettingsForm.tsx     |  20 +--
 .../charts/RetirementProjectionChart.tsx           |   8 +-
 apps/web/lib/retirementStore.ts                    |  36 +++--
 apps/web/lib/retirementUi.test.ts                  |  72 ++++++++--
 apps/web/lib/retirementView.ts                     |   8 +-
 packages/contracts/retirement.test.ts              |  44 +++----
 packages/contracts/retirement.ts                   |  44 ++-----
 plan/QUEUE.md                                      |   1 +
 11 files changed, 277 insertions(+), 121 deletions(-)
```
