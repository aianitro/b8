# REVIEW-1 — TR1u-place-visit-date
**Verdict:** BLOCK (adversarial-reviewer, 2026-12-30). 22 hypotheses tried; 21 refuted (store keep/clear, identity,
transaction order, merged-period judging, pgToday, boundaries, text wire format, R7/R8, masking, money).

## [BLOCK] B1 — travelPage.ts:474-480, 500-510; TripItemForm.tsx:81, 152, 266, 273
A half-finished period edit blanks in-range dates for good. `formDatePeriod` treats a blank `end` as `start`; MonthField
emits `''` while the year has < 4 digits, and the day To input emits `''` when a segment is backspaced. Example: month
2026-03..2026-05, place 2026-04-10, city 2026-05-20; backspace once in the To year → period collapses to 2026-03 →
both dates set null in form state; typing the digit back does not restore them; Save sends `visitedOn: null`, server
stores NULL. Also: tick then untick "No date" loses every date after today. Contradicts R6 and R5's in-range guarantee.
Fix: keep each entry's last user-set date as a source copy; derive the shown date from it on every period change, so it
returns when the period admits it again; builders send what is shown. Optionally treat a blank `end` as incomplete
while the spans To field is shown.

## [NIT] N2 — tripsStore.ts / travelStore.ts `visited_on::text` follows session DateStyle (`to_char` would not); same
dependence as `pgToday` already.
## [NIT] N3 — TripItemForm.tsx:308, 328 chip `rounded-full` → `rounded-2xl` + flex-wrap group: unlisted in R6.

# REVIEW-2 — TR1u-place-visit-date
**Verdict:** ACCEPT_WITH_NITS (adversarial-reviewer, 2026-12-30). B1 fixed: backspaced month/year To, cleared day To,
No date tick/untick, precision switch all restore the date; builders follow R2/R6; no-change Edit `{}`. 13 hypotheses,
12 refuted.
## [NIT] N4 — travelPage.ts:524 with 601/636; TripItemForm.tsx:162
Save with an open, blank month/year To sends a one-unit period whose shown dates were never judged: with a place
added → 400 (no loss); with nothing else changed → server R5 clears a date the form still showed. Root cause older
than TR1u (a half-typed To already saved a one-unit period). Fix: treat an open blank To as not ready.
Carried: N2 won't fix; N3 accepted as A3.
