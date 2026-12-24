# REVIEW-1 — PL2a-places-free-plans
**Verdict:** ACCEPT_WITH_NITS
**Reviewer:** adversarial-reviewer (fresh dispatch, 2026-12-24; persisted by the orchestrator)

## Falsification log
| # | Hypothesis | Method | Result |
|---|---|---|---|
| 1 | `ON CONFLICT` inference does not match the expression index (every create 500s). | `PLAN_KEY` placePlansStore.ts:107 vs migration :100-101 and db/schema.sql:2915-2916: same columns and `(COALESCE(lower(place_name), ''))`; old `ON CONSTRAINT` gone; I4 drives 201. | REFUTED |
| 2 | A PUT onto another plan's key 500s or writes partially. | 23505 mapped in `writing` (store:150) to the duplicate sentence; transaction rolls back; I5 asserts 400 + byte-identical tables. | REFUTED |
| 3 | A case-only rename of a plan's own name is refused as a self-duplicate. | UPDATE does not conflict with its own index entry; I5 round-trips `big sur` → `Big Sur`. | REFUTED |
| 4 | Two identical catalog plans accepted (NULL names distinct). | COALESCE sentinel `''`; `place_plans_name_length` forbids `''`; Block B `catalogdup=1`, I4. | REFUTED |
| 5 | Concurrent `Kyoto`/`KYOTO` POSTs both succeed. | `ON CONFLICT DO NOTHING` + missing RETURNING → refusal (store:209); I4 `Promise.all` → `[201,400]`, 1 row. | REFUTED |
| 6 | Contract normalisation vs SQL `lower()` disagree → duplicate slips through or 500. | Store never calls `planNameKey`; DB index is the authority; spacing/NFC normalised before SQL (placePlans.ts:354-357). Non-ASCII depends on `LC_CTYPE`. | REFUTED (ASCII); non-ASCII inconclusive → resolved below |
| 7 | A park parent gets in via POST/PUT. | `superRefine` (placePlans.ts:379); CHECK `place_plans_name_parent_kind`; form offers country/state only (PlacePlanPlace.tsx:31); Block A, I3, I5. | REFUTED |
| 8 | Orphan parent or cross-kind code gets through. | `isPlaceInCatalog` on request, `IN_CATALOG` on read, check in mark-visited (store:257); I3, I9. | REFUTED |
| 9 | Mark-visited on a typed plan writes a visit for the name / wrong kind / two rows / overwrites a year. | CTE store:259-269 uses parent kind/code, never `place_name`; year kept; I7, I8. | REFUTED |
| 10 | PUT typed → catalog leaves `place_name` set. | UPDATE always writes `body.name ?? null` (store:230-232); I5; form sends `name` only in typed mode (PlacePlanForm.tsx:110). | REFUTED |
| 11 | Catalog JSON gains a `name` key or changes key order. | `planOf` (store:117-119) two literals; I1, I5, UI6 sha256. | REFUTED |
| 12 | Down fails with free-form rows ("pending trigger events") or drops catalog rows. | Deletes only named rows, then `SET CONSTRAINTS ... IMMEDIATE`; Block D. | REFUTED |
| 13 | Two plans in one parent draw two hollow pins, or `?who=` misfilters. | `hollowPins` key `${kind} ${code} ${memberId}` (planPins.ts:81); U1, U2, U4, U6, harness (c)/(f). | REFUTED |
| 14 | Typed name rendered as markup (XSS). | React text child / escaped attributes; no `dangerouslySetInnerHTML`; UI3. | REFUTED |
| 15 | Contract vs SQL sort disagree for astral vs U+FF21. | `COLLATE "C"` byte order = code-point order; `compareCodePoints`; I6. | REFUTED |
| 16 | Length counts UTF-16 units or `maxLength` cuts an emoji name. | `Array.from` / `char_length`; no `maxLength`; C1, I3, UI1, UI4. | REFUTED |
| 17 | Tab/newline collapsed instead of refused. | `\p{C}` tested on raw input (placePlans.ts:236). | REFUTED |
| 18 | A new test file passes on a stub. | Separate files; integration asserts SQL state. UI4 partly source-regex (N3). | REFUTED (UI4 weak) |
| 19 | Diff outside scope. | All paths in #22 allowlist. | REFUTED |
| 20 | A client file imports `db`. | Form/Place/Row import contracts and catalogs only. | REFUTED |
| 21 | Domain hazards (money, flags, newest-wins). | None read; #23. | N/A |

## Findings
- **N1** [NIT] apps/web/components/PlacePlanForm.tsx:89-90 — submit enabled for a name that normalises to null but is not blank (e.g. only U+200B); route returns 400 with its sentence. Could use `normalizePlanName(name) === null`.
- **N2** [NIT] migrations/1794300000000_place_plan_names.sql:101 — non-ASCII case folding depends on DB `LC_CTYPE`; under `C`, `Éclair`/`éclair` are two plans while the contract says one.
- **N3** [NIT] apps/web/lib/placePlansFreeUi.test.ts:120-121 — UI4 asserts exact source strings; brittle, proves nothing a render would not.
- **N4** [NIT] apps/web/lib/placePlansStore.ts:55-57 — broken sentence in header comment.
- **N5** [NIT] apps/web/lib/placePlansStore.ts:185-190 — `loadPlans` does not validate rows through `PlanSchema`; a hand-written row with NBSP/Cf passes the CHECKs and is served unnormalised (documented gap).

## Scope violations
None.

## Inconclusive — resolved by the orchestrator 2026-12-24
1. `datctype` / `lower('ÉCLAIR')`: `b8_pl2a_throwaway` `en_US.UTF-8|éclair`; production (read-only ssh+psql) `en_US.UTF-8|éclair`. N2 is not a live divergence.
2. Diff of `planPins.ts`, `plans/route.ts`, `[id]/visited/route.ts` with comment lines removed: empty (comment-only). Code changes are in the store only.
