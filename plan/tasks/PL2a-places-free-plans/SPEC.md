
# PL2a-places-free-plans — Free-form places in planned visits
**Roadmap item:** outside ROADMAP.md §5 (owner request 2026-12-24: "places: free form place in future plans"). Follow-up to PL2 (`b1e1b22`). ITEM.md decisions D1 to D3 are settled and are not reopened here.
**Status:** DRAFT for G0
**Author:** spec-writer (persisted verbatim by the orchestrator; spec-writer has no Write grant)

## Goal
A planned visit on /places can name a typed place ("Kyoto", "Big Sur") instead of a catalog place. A free-form plan is a typed name plus a parent that is a catalog country or US state, plus the PL2 date (exact day or month) and one or more members. Catalog plans (country, state, park) keep working unchanged. Existing plan rows are not rewritten and every PL2 request and response that is valid today stays valid and byte-identical.

In the Add plan form the person either picks a catalog place, as today, or types a place name and picks its country or US state. Edit can switch a plan between the two. The Planned list shows a free-form plan as "Kyoto, Japan" or "Big Sur, California". On the map a free-form plan draws the same hollow pin as a catalog plan, at its PARENT's pin position. "Did you go?" Yes on a free-form plan records a visit for the PARENT country or state for each member of the plan, with the PL2 year rule, and removes the plan in one statement. The typed name is never stored as a visit. The `?who=` filter, the past/upcoming grouping and Remove work exactly as in PL2.

Nothing here touches money, transactions, trips, loyalty data, geocoding or any outbound request.

### Decisions made by this spec (ITEM.md left them to the spec; each is defended, not reopened)
- **Q1, storage.** One nullable text column `place_name` on `place_plans`. NULL means a catalog plan (every existing row). A non-NULL value means a free-form plan whose `(place_kind, place_code)` is the PARENT (kind `country` or `state` only). No new table. Reason: the plan, its members, its date, the unique decision and the member cascade are one thing in PL2. A second table would duplicate the memberless-plan trigger.
- **Q2, wire shape.** A plan on the wire gains an optional key `name`. It is present only on a free-form plan. A catalog plan's JSON has no `name` key and no `name: null`. `kind` and `code` of a free-form plan are the parent's. The request body gains the same optional `name`. Absent means a catalog plan. `null` and `""` are refused. Reason: this leaves every PL2 body, test fixture and consumer byte-identical, and a strict schema stays strict.
- **Q3, name rules.** Let `normalizePlanName(raw)` be the one pure function that decides. It returns a string or `null`.
  - `raw` must be a string.
  - NFC-normalise it. Trim leading and trailing Unicode whitespace (`\p{White_Space}`, so NBSP and ideographic space count). Collapse each run of internal whitespace to ONE U+0020.
  - It is `null` (refused) if the result is empty.
  - It is `null` if the result is longer than 60 Unicode code points. Length is code points, not UTF-16 units and not bytes, so 60 emoji are accepted and 61 are refused.
  - It is `null` if any code point of the ORIGINAL input is in Unicode category C (Cc, Cf, Cs, Co, Cn). That covers tab, newline, NUL, zero-width space, zero-width joiner, bidi overrides, private use and unassigned code points.
  - Because the control check runs on the original, a tab or newline is refused, not collapsed to a space.
  - The stored and returned name is the normalised form. Case is preserved ("Big Sur" is stored as typed, never lower-cased).
  - Any other character is allowed, including punctuation, digits, apostrophes, hyphens, `<`, `&` and emoji. Names are always rendered as text.
  - The database is a backstop (see Q4); the contract is the gate.
- **Q4, uniqueness key.** Two plans collide when they have the same parent kind, parent code, stored date, precision AND the same name, where names are compared after normalisation and case-folded with PostgreSQL `lower()`. A catalog plan (no name) collides only with another catalog plan of the same `(kind, code, date, precision)`. Consequences, all asserted:
  - "Kyoto" and "kyoto" and " KYOTO " on the same parent/date/precision are ONE plan; the second is 400 with the PL2 duplicate sentence.
  - "Kyoto" and "Osaka" on the same parent and date are TWO plans.
  - A free-form plan and a catalog plan on the same parent/date/precision COEXIST.
  - Two identical catalog plans are STILL refused. This is the case a naive nullable UNIQUE gets wrong.
  - The decision is made by the database so concurrent creates cannot both succeed.
  - `lower()` is not full Unicode case-folding. "STRASSE" and "straße" are two plans. That is accepted and listed in Non-goals.
- **Q5, sort order.** PL2's P11 gains one tie-break. After `planStart`, day-before-month, kind, `code` (byte order) comes the name, and only then `id`. A plan with no name sorts BEFORE any named plan. Named plans sort by the stored name compared by Unicode code point (not UTF-16 code unit, not locale, not case-folded). Then `id`. The contract comparator and the database ORDER BY must agree. A fixture of an astral-plane name versus a BMP-high name (U+FF21) must come out in code-point order.
- **Q6, map pin.** A free-form plan is a hollow pin at the pin position of its parent `(kind, code)` in the view that draws that kind, exactly as a catalog plan of the parent would be. There is no label, no second pin, no offset. DEDUPE: for one member and one parent there is at most ONE hollow pin, however many plans (catalog or free-form) name that member and parent. The PL2 P8 rule applies to the parent: a member who has a stored visit for the parent country/state gets NO hollow pin there from a free-form plan, because the filled pin already says they went. A free-form plan whose parent is a state draws only in the US view. A free-form plan whose parent is a country draws only in the World view. Filled pins, fills, counts, legend rules and `data-pin` counts are unchanged. `data-plan-pin` counts follow the dedupe rule.
- **Q7, mark visited (D2).** `POST /places/plans/[id]/visited` on a free-form plan upserts, for each member of the plan, a `place_visits` row for the PARENT `(kind, code)` with the PL2 year rule (an existing non-null year is kept even if later; a null or missing year gets the plan's year). It then deletes the plan and its member rows, in one statement. No row of `place_visits` is written for the name and `place_visits` is unchanged in shape. Everything else in P7 holds: not-past is 400 with nothing changed, an orphan parent is 400 and the plan stays, an absent plan is 200 `{ marked: false, visits: [] }`, a retry or concurrent second call changes nothing. Marking one free-form plan never touches another plan of the same parent, so a second plan for the same parent and member still marks fine and the visit stays ONE row per `(member, kind, code)`.
- **Q8, edit.** `PUT /places/plans/[id]` replaces the whole plan as in P5. With `name` the stored plan becomes free-form. Without `name` it becomes a catalog plan and the stored name is cleared. A PUT of a free-form body with `kind: 'park'` is 400 and changes nothing. The not-past rule, the duplicate rule and 404-on-absent-id apply as in PL2. A PUT that changes only the case or spacing of the plan's OWN name ("kyoto" to "Kyoto") succeeds: a plan is never its own duplicate. The `id` and `created_at` are unchanged.
- **Q9, orphan parent.** A free-form plan whose parent code is no longer in the catalog is invisible (not listed, no pin), deletable by id, and refused by mark-visited with 400, leaving it in place. This is PL2 P13 applied to the parent.
- **Q10, display.** A free-form plan's place label is `<name>, <parent catalog name>` ("Kyoto, Japan"). A catalog plan's label is unchanged. A name equal to its parent's name is allowed and shown as is ("Japan, Japan"). The label comes from one contract function. Every button's accessible name uses the label ("Edit the plan for Kyoto, Japan").
- **Q11, the form.** The Add and Edit form has a way to choose "place from the list" (today's fields) or "type a place". With "type a place" it shows a name field, a parent kind select (Country or US state only, never National park) and a parent place select. Switching resets the place choice so a stale code cannot ride along. Edit opens in the mode the stored plan is in and can switch. The submit is disabled while the name normalises to nothing. Every `input` and `select` carries `text-base sm:text-sm`. The name field does not carry an HTML `maxLength` (it counts UTF-16 units and would cut an emoji name). The route and the contract decide. A refusal shows the route's sentence inline. A typed name keeps its typed text and is never altered in the field.
- **Q12, who and past.** `?who=` filters by member set exactly as P10, and a kept free-form plan lists all its members' dots. Past or upcoming is `planIsPast` against the server's `today`, exactly as P6. Today and the current month are not past.
- **Q13, routes.** No new route and no new HTTP method. `GET /places/plans`, `POST /places/plans`, `PUT /places/plans/[id]`, `DELETE /places/plans/[id]` and `POST /places/plans/[id]/visited` keep their paths, envelopes, statuses and error codes. `GET /places` and `PlacesResponseSchema` are unchanged. The gift surface registry is unchanged unless G0 is amended.
- **Q14, migration.** One new migration `1794300000000_place_plan_names.sql`. Its Up adds the nullable column, its checks, and replaces the old unique key with the one in Q4. It rewrites no row. Its Down deletes the free-form plans (they cannot be represented without the column), drops the column and checks, and restores the PL2 unique key. The Down is NOT lossless and the migration header gives the backup `\copy`.

## Non-goals
Verbatim from ITEM.md:
- Geocoding or exact coordinates; no lookup of the typed name; no outbound call.
- Free-form VISITS: `place_visits` and its routes are unchanged.
- National parks as parents.
- Trip links, notifications, push, dashboard cards, the chat agent tool.

Added by this spec (enforced as defects):
- No change to `GET /places`, `PlacesResponseSchema`, `place_visits`, `household_members`, the PL1 catalogs (`places.ts`, `placesCatalog.ts`), counts, the fill ramp, filled pins or their data attributes.
- No change to `giftSurfaceRegistry.ts`, `scripts/gifts-surface-check.mjs`, `globals.css`, the geometry files, `app/trips`, `/travel`, `/budget`, `PlacesMap.tsx`, `PlacesList.tsx`, `PlacesMembers.tsx`, `PlacesTabs.tsx`, `PlacesVisitCell.tsx`, `PlacesMapZoom.tsx`. If one proves necessary, stop and raise a G0 amendment.
- A catalog plan's JSON, in any response, must NOT contain the key `name` (not `null`, not `""`).
- No pin label, tooltip or text on the map for the typed name. No second pin, offset or colour for a free-form plan.
- No Unicode case-folding beyond PostgreSQL `lower()`, no transliteration, no fuzzy or "did you mean" matching of names, no autocomplete, no history of past names.
- No stored link between a free-form plan and a visit; marking visited discards the name.
- No change to the past/upcoming rules, the year rule, the memberless-plan trigger, member colours or the legend rules of PL2.
- No row seeded by the migration or in any tracked file other than fabricated test and harness data. The repository is public. Fixtures use generic names only ("Kyoto", "Osaka", "Big Sur", "Springfield", `ZQPL2A` members).
- No new runtime dependency; no outbound request; no clock (`new Date(`, `Date.now`, `Date.UTC`) in the files PL2a adds or edits.
- No `window.confirm`; no `dangerouslySetInnerHTML`; no `.reduce(`; no figure derived from `.length` in components (PL2's UI rules apply to the new code).
- PL2's own frozen SPEC.md is not edited.

## Contracts touched
See CONTRACT.md. Summary:

| File | Change | Class (§9.2) |
|---|---|---|
| `migrations/1794300000000_place_plan_names.sql` (new) | Adds nullable `place_plans.place_name` with CHECKs. Replaces unique constraint `place_plans_place_date_key` with a unique expression index of the same name that includes the lower-cased name. No row rewritten. Down deletes free-form rows, drops the column, restores the constraint. | additive column plus a widened unique key; every existing row remains valid |
| `db/schema.sql` | Mirrors the column, the CHECKs and the new key. | additive/widening |
| `packages/contracts/placePlans.ts` | Optional `name` on the request and on `PlanSchema`; new pure functions; extended `comparePlans`. | additive (every valid PL2 input and output stays valid and byte-identical) |
| `packages/contracts/placePlansFree.test.ts` (new) | Cases PL2a-C1 to PL2a-C9. | additive |
| `packages/contracts/index.ts` | None (`export * from './placePlans'` already covers it). | none |

Edits to PL2's tests are limited to what the change forces: the exact field total in `apps/web/lib/placePlansUi.test.ts`, and any assertion there that names the old unique key. Every other PL2 test file is untouched and green.

## Conventions this task must honor
- **Sign and money:** none. There is no amount in this task.
- **Rounding:** none.
- **Landscape and exclusions:** not applicable (`operational`/`capital`, `hidden`, `exclude_from_budget` do not exist for this data). The page, store and routes read no `transactions` row, so there is nothing to gift-mask. This is asserted (#23), not assumed.
- **Null semantics:** `name` absent (wire) and `NULL` (database) both mean "catalog plan". There is no empty-string name and no `name: null` on the wire. A year of `null` in a visit still means "visited, year unknown".
- **Time:** every past-or-not decision uses the `today` string from the database, as PL2. Tests inject `today` as a literal (pure) or derive dates from SQL `current_date` (integration and harness). No JS clock.
- **Ordering:** Q5. No reliance on insertion order, locale or UTF-16 order.
- **Fields:** `text-base sm:text-sm` on every added field; touch targets at least 44 px below `sm`; UI starts from the `uiux-promax` skill; saving label "Saving…"; inline errors `text-red-500 text-sm`.
- **Phone layout:** no sideways scroll at 390 px with a long name. A name of ten five-letter words wraps only between words. An unbroken 60-character name must not widen the page (it may break inside itself only because it is wider than the line).
- **Public repository:** no real itinerary, no household place names beyond the generic examples, no figures in any tracked file or commit message.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Postgres on the default local socket | yes | existing | `psql -d postgres -Atc "select 1"` gives `1` | filled at G0 |
| T2 | Scratch DB `b8_pl2a_throwaway` migrated through `1794300000000` | yes | acceptance #7 | `psql -d b8_pl2a_throwaway -Atc "select count(*) from information_schema.columns where table_name='place_plans' and column_name='place_name'"` gives `1` | filled at G1 |
| T3 | Integration guard accepts the scratch DB name | yes | existing `apps/web/lib/testDbGuard.setup.ts` | after T2: `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_pl2a_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/places/plans/plans.test.ts); echo "exit=$?"` gives `exit=0` on the tree with only the migration applied | filled at G0 |
| T4 | Port 3198 free; HTTP gift script green | yes | existing | `lsof -nP -iTCP:3198 -sTCP:LISTEN \| wc -l` gives `0`, then `node apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"` last line `OK H1-H27`, `exit=0` | filled at G0 |
| T5 | Google Chrome for the harness | yes | existing | `test -x "${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"; echo "exit=$?"` gives `exit=0` | filled at G0 |
| T6 | No iCloud-evicted files, no stale dev cache | yes | `rm -rf apps/web/.next/dev` before a live run | `find apps/web packages/contracts migrations -flags +dataless -not -path '*/node_modules/*' -not -path '*/.next/*' 2>/dev/null \| wc -l` gives `0` | filled at G0 |
| T7 | A scratch harness outside the repo, path in env var `PL2A_HARNESS` | yes, implementer creates | copy `apps/web/scripts/screenshots.mjs` (or reuse the PL2 harness if it still exists) to a scratch directory; database `b8_pl2a_throwaway`; seeds its own `ZQPL2A` members, visits and plans by SQL; server is `next start` over the #20 build; must not write to `docs/screenshots` | `test -f "$PL2A_HARNESS"; echo "exit=$?"` gives `exit=0`, and `git status --porcelain docs/` is empty after the run | implementer |
| T8 | Two-user test kit | yes | existing `apps/web/app/api/v1/auth/secondUserTestKit.ts` | `test -f apps/web/app/api/v1/auth/secondUserTestKit.ts; echo "exit=$?"` gives `exit=0` | filled at G0 |
| T9 | Live Plaid, network at test time, LLM access, new npm packages | NO | n/a | n/a | n/a |

## Acceptance commands
All run under `bash` from the repo root `/Users/andreianpilogov/Documents/b8/app`. `U=postgresql://localhost/b8_pl2a_throwaway`, `P="psql -d b8_pl2a_throwaway -v ON_ERROR_STOP=1 -Atq"`. Test ids are `PL2a-<kind><n>`. Files marked (new) are created by this task; a missing file makes vitest exit non-zero, which is intended. The (new) test files are separate files, so a stub implementation cannot satisfy a command that names them.

| # | Command | Expected |
|---|---|---|
| 1 | `npx tsc --noEmit --incremental false -p apps/web; echo "exit=$?"` | `exit=0` |
| 2 | `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 \| grep "error TS" \| grep -v "\.test\.ts" \| grep -v " 2\.ts" \| wc -l)` | `0` |
| 3 | `npx eslint $(git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs)$'); echo "exit=$?"` | `exit=0` (the known PL2 N4 `pad2` warning is not an error) |
| 4 | `(cd apps/web && npx vitest run ../../packages/contracts/placePlans.test.ts ../../packages/contracts/placePlansFree.test.ts); echo "exit=$?"` | `exit=0`; PL2 file unchanged and green; PL2a-C1 to C9 pass (new file, at least 40 tests) |
| 5 | `(cd apps/web && npx vitest run lib/places/placePlans.test.ts lib/places/placePlansFree.test.ts lib/placePlansUi.test.ts lib/placePlansFreeUi.test.ts); echo "exit=$?"` | `exit=0`; every PL2a-U and PL2a-UI case passes (two new files) |
| 6 | PL1 regression: `(cd apps/web && npx vitest run lib/placesUi.test.ts lib/placesFillUi.test.ts lib/places/placesMap.test.ts lib/places/placesFill.test.ts ../../packages/contracts/places.test.ts); echo "exit=$?"` | `exit=0`; `git status --porcelain` lists none of these five files |
| 7 | `psql -d postgres -Atc "select 1"; dropdb --if-exists b8_pl2a_throwaway; createdb b8_pl2a_throwaway && DATABASE_URL=$U npx node-pg-migrate up -m migrations; echo "exit=$?"` | last line `exit=0`; `1794300000000_place_plan_names` in the applied list |
| 8 | `psql -d b8_pl2a_throwaway -Atc "select count(*) from information_schema.columns where table_name='place_plans' and column_name='place_name' and data_type='text' and is_nullable='YES'"` | `1` |
| 9 | Command block A (the database refuses bad names and parents) | `seed=0`, then nine lines `exit=1`, then `edge1=0 edge2=0 edge3=1`, then `rows=2` |
| 10 | Command block B (unique key) | `catalog=0 catalogdup=1 free=0 freecase=1 freespace=1 other=0 month=0 parent=0 date=0` |
| 11 | Command block C (existing rows survive the Up) | `down=0`, `up=0`, `2\|0\|1,2`, `members=3`, `catalogdup=1` |
| 12 | Command block D (Down with a free-form row present, then Up) | `down=0`, `0`, `2`, `u`, `members=3`, `catalogdup=1`, `up=0`, `0` |
| 13 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/places/plans/plansFree.test.ts); echo "exit=$?"` | `exit=0`; cases PL2a-I1 to PL2a-I14 pass (new file, at least 14 tests) |
| 14 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts); echo "exit=$?"` | `exit=0`, no failed file (whole tier-2 suite; includes PL1's `places.test.ts` and PL2's `plans.test.ts`) |
| 15 | `(cd apps/web && npx vitest run); echo "exit=$?"` | `exit=0`, no failed file; record the exact `Test Files` and `Tests` counts against the GATES.md baseline plus 3 new files. (Known: `yearEndMoves.test.ts` fails on the 1st of a month, and `loyaltyRedemptions.test.ts` can trip on a log timestamp containing `22.22`; record either as pre-existing.) |
| 16 | `(cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts lib/loyalty.test.ts); echo "exit=$?"` | `exit=0` (no route added, none removed) |
| 17 | `rm -rf apps/web/.next/dev; node apps/web/scripts/gifts-surface-check.mjs > "$TMPDIR/h2a.txt"; echo "exit=$?"; tail -n 1 "$TMPDIR/h2a.txt"` | `exit=0`, last line `OK H1-H27` |
| 18 | `node --check apps/web/scripts/gifts-surface-check.mjs; git diff --quiet HEAD -- apps/web/scripts apps/web/lib/places/mapWorld.ts apps/web/lib/places/mapUs.ts apps/web/lib/giftSurfaceRegistry.ts; echo "exit=$?"` | `exit=0` |
| 19 | `node apps/web/scripts/buildPlacesMap.mjs --check; echo "exit=$?"` | `exit=0` |
| 20 | `npm run build; echo "exit=$?"` | `exit=0`; the route list still includes `ƒ /api/v1/places/plans`, `ƒ /api/v1/places/plans/[id]`, `ƒ /api/v1/places/plans/[id]/visited` and no new `places` route |
| 21 | `node "$PL2A_HARNESS"; echo "exit=$?"` | `exit=0`, printing `FREEPLANS OK desktop` and `FREEPLANS OK phone`; DOM assertions under HARNESS; PNGs at 1440 and 390 px (`sips -g pixelWidth` reports 1440 and 390); the orchestrator shrinks each with `sips -Z 900` and views it (evidence only; the DOM assertions are the gate) |
| 22 | `git status --porcelain \| awk '{print $NF}' \| grep -vE '^(plan/\|migrations/1794300000000_place_plan_names\.sql$\|db/schema\.sql$\|packages/contracts/(placePlans\|placePlansFree\.test)\.ts$\|packages/contracts/placePlansFree\.test\.ts$\|apps/web/(app/places/page\.tsx$\|app/api/v1/places/plans/\|components/PlacePlan[A-Za-z]*\.tsx$\|lib/placePlansStore\.ts$\|lib/placePlansUi\.test\.ts$\|lib/placePlansFreeUi\.test\.ts$\|lib/places/(planPins\|placePlansFree\.test)\.ts$))'; echo "grep-exit=$?"` | prints nothing, then `grep-exit=1` |
| 23 | `grep -rnwiE "transactions\|accounts\|budget_categories\|trips\|trip_lines\|trip_dismissals\|loyalty_memberships" apps/web/lib/placePlansStore.ts apps/web/lib/places/planPins.ts apps/web/app/api/v1/places/plans apps/web/components/PlacePlan*.tsx packages/contracts/placePlans.ts --include=*.ts --include=*.tsx --exclude=*.test.ts; echo "grep-exit=$?"` | `grep-exit=1` |
| 24 | `grep -rnE "new Date\(\|Date\.now\|Date\.UTC\|fetch\(['\"\`]https?:\|(src\|href)=[\"'\`]https?:\|window\.confirm\|[^.]confirm\(\|\.reduce\(\|dangerouslySetInnerHTML" packages/contracts/placePlans.ts apps/web/lib/places/planPins.ts apps/web/lib/placePlansStore.ts apps/web/app/api/v1/places/plans apps/web/components/PlacePlan*.tsx apps/web/app/places/page.tsx --include=*.ts --include=*.tsx --exclude=*.test.ts; echo "grep-exit=$?"` | `grep-exit=1` |
| 25 | `grep -c "INSERT INTO place_plan" migrations/1794300000000_place_plan_names.sql; git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs\|sql)$' \| xargs grep -nE '[0-9]{1,3}(,[0-9]{3})+\|\$[0-9]+[.,][0-9]'; echo "grep-exit=$?"` | `0`, then `grep-exit=1` |
| 26 | `git diff --quiet HEAD -- packages/contracts/places.ts packages/contracts/placesCatalog.ts packages/contracts/index.ts apps/web/lib/placesStore.ts apps/web/app/api/v1/places/route.ts apps/web/app/api/v1/places/visits apps/web/app/api/v1/places/members apps/web/components/PlacesMap.tsx apps/web/components/PlacesList.tsx apps/web/components/PlacesMembers.tsx apps/web/components/PlacesTabs.tsx apps/web/components/PlacesVisitCell.tsx apps/web/components/PlacesMapZoom.tsx apps/web/lib/placesUi.test.ts; echo "exit=$?"` | `exit=0` |
| 27 | `grep -c "UNIQUE (place_kind, place_code, plan_date, plan_precision)" db/schema.sql; grep -c "place_name" db/schema.sql; grep -c "place_plans_name_check" db/schema.sql` | `0`, then a number of at least `3`, then at least `1` (the schema mirrors the new key; the old key text is gone, and today it is present, so an unedited schema fails this) |
| 28 | `git diff -U0 HEAD -- apps/web/lib/placePlansUi.test.ts apps/web/app/api/v1/places/plans/plans.test.ts packages/contracts/placePlans.test.ts apps/web/lib/places/placePlans.test.ts \| grep -E '^[-+][^-+]' \| wc -l` | a number. The orchestrator reads it and the diff at G2: only the field-total line(s) and a constraint-name assertion may change in these four PL2 files, and no assertion is removed or weakened. A diff touching more is an amendment |

### Command blocks
Block A (#9). Needs #7 applied (fresh scratch DB, no plan rows yet).
```
P="psql -d b8_pl2a_throwaway -v ON_ERROR_STOP=1 -Atq"
$P -c "insert into household_members (display_name) values ('ZQPL2A A'),('ZQPL2A B')"; echo "seed=$?"
for s in \
 "insert into place_plans (place_kind,place_code,plan_date,plan_precision,place_name) values ('park','yose','2030-01-01','day','Valley')" \
 "insert into place_plans (place_kind,place_code,plan_date,plan_precision,place_name) values ('country','JP','2030-01-01','day','')" \
 "insert into place_plans (place_kind,place_code,plan_date,plan_precision,place_name) values ('country','JP','2030-01-01','day',' Kyoto')" \
 "insert into place_plans (place_kind,place_code,plan_date,plan_precision,place_name) values ('country','JP','2030-01-01','day','Kyoto ')" \
 "insert into place_plans (place_kind,place_code,plan_date,plan_precision,place_name) values ('country','JP','2030-01-01','day','Ky  oto')" \
 "insert into place_plans (place_kind,place_code,plan_date,plan_precision,place_name) values ('country','JP','2030-01-01','day',repeat('a',61))" \
 "insert into place_plans (place_kind,place_code,plan_date,plan_precision,place_name) values ('country','JP','2030-01-01','day',E'Ky\\tto')" \
 "insert into place_plans (place_kind,place_code,plan_date,plan_precision,place_name) values ('country','JP','2030-01-01','day',E'Ky\\nto')" \
 "insert into place_plans (place_kind,place_code,plan_date,plan_precision,place_name) values ('country','JP','2030-01-01','day',E'Ky\\001to')"; do
  $P -c "$s" >/dev/null 2>&1; echo "exit=$?"
done
$P -c "insert into place_plans (place_kind,place_code,plan_date,plan_precision,place_name) values ('country','JP','2030-01-01','day',repeat('a',60))" >/dev/null 2>&1; echo "edge1=$?"
$P -c "insert into place_plans (place_kind,place_code,plan_date,plan_precision,place_name) values ('country','JP','2030-01-02','day',repeat(chr(233),60))" >/dev/null 2>&1; echo "edge2=$?"
$P -c "insert into place_plans (place_kind,place_code,plan_date,plan_precision,place_name) values ('country','JP','2030-01-03','day',repeat(chr(233),61))" >/dev/null 2>&1; echo "edge3=$?"
echo "rows=$($P -c 'select count(*) from place_plans')"
```
Block B (#10). Continues on the same database.
```
ins() { $P -c "insert into place_plans (place_kind,place_code,plan_date,plan_precision,place_name) values ($1)" >/dev/null 2>&1; echo "$2=$?"; }
ins "'country','JP','2030-03-12','day',null" catalog
ins "'country','JP','2030-03-12','day',null" catalogdup
ins "'country','JP','2030-03-12','day','Kyoto'" free
ins "'country','JP','2030-03-12','day','kyoto'" freecase
ins "'country','JP','2030-03-12','day','KYOTO'" freespace
ins "'country','JP','2030-03-12','day','Osaka'" other
ins "'country','JP','2030-03-01','month','Kyoto'" month
ins "'country','FR','2030-03-12','day','Kyoto'" parent
ins "'country','JP','2030-03-13','day','Kyoto'" date
```
(`freespace` uses an upper-case variant because the database holds only already-normalised names; whitespace variants are the contract's job and are asserted by C1 and I2.)

Block C (#11). Rebuilds the scratch DB so the PL2 state is the starting point.
```
dropdb --if-exists b8_pl2a_throwaway; createdb b8_pl2a_throwaway
DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; DATABASE_URL=$U npx node-pg-migrate down -m migrations >/dev/null; echo "down=$?"
$P <<'SQL'
insert into household_members (display_name) values ('ZQPL2A A'),('ZQPL2A B');
insert into place_plans (place_kind,place_code,plan_date,plan_precision) values ('country','JP','2031-05-01','month'),('state','CA','2031-06-02','day');
insert into place_plan_members (plan_id,member_id) select p.id, m.id from place_plans p, household_members m where p.place_code='JP' or (p.place_code='CA' and m.display_name='ZQPL2A B');
SQL
DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; echo "up=$?"
$P -c "select count(*) || '|' || count(place_name) || '|' || string_agg(id::text, ',' order by id) from place_plans"
echo "members=$($P -c 'select count(*) from place_plan_members')"
$P -c "insert into place_plans (place_kind,place_code,plan_date,plan_precision) values ('country','JP','2031-05-01','month')" >/dev/null 2>&1; echo "catalogdup=$?"
```
Block D (#12). Continues from Block C with a free-form row present.
```
$P <<'SQL'
insert into place_plans (place_kind,place_code,plan_date,plan_precision,place_name) values ('country','JP','2031-07-04','day','Kyoto');
insert into place_plan_members (plan_id,member_id) select p.id, m.id from place_plans p, household_members m where p.place_name = 'Kyoto' and m.display_name='ZQPL2A A';
SQL
DATABASE_URL=$U npx node-pg-migrate down -m migrations >/dev/null; echo "down=$?"
$P -c "select count(*) from information_schema.columns where table_name='place_plans' and column_name='place_name'"
$P -c "select count(*) from place_plans"
$P -c "select contype from pg_constraint where conname='place_plans_place_date_key'"
echo "members=$($P -c 'select count(*) from place_plan_members')"
$P -c "insert into place_plans (place_kind,place_code,plan_date,plan_precision) values ('country','JP','2031-05-01','month')" >/dev/null 2>&1; echo "catalogdup=$?"
DATABASE_URL=$U npx node-pg-migrate up -m migrations >/dev/null; echo "up=$?"
$P -c "delete from household_members where display_name like 'ZQPL2A %'; select count(*) from place_plans"
```
(The `members=3` in Block D: plan JP has two members, plan CA has one, and the free-form plan's member row went with its plan.)

### Named test cases
**Contract tests, `packages/contracts/placePlansFree.test.ts` (new).** `today` is always a literal string.
- **PL2a-C1 (normalizePlanName).** Returns `'Kyoto'` for `'Kyoto'`, `'  Kyoto '`, `' Kyoto　'`. Returns `'Big Sur'` for `'Big   Sur'` and `' Big   Sur '`. Returns `'Café'` (precomposed é, one code point) for `'Café'`. Case is preserved: `'Big Sur'` stays `'Big Sur'`. Accepts `'O’Hare'`, `'St. John’s'`, `'a<b>&c'`, a 60-code-point name of `'a'`, a 60-emoji name (120 UTF-16 units). Returns `null` for: `''`, `'   '`, `' '`, 61 `'a'`, 61 emoji, `'Ky\tto'`, `'Ky\nto'`, `'Ky\u0000to'`, `'Ky​to'` (Cf), `'Ky‍to'`, `'Ky‮to'`, `'Kyto'` (Co), a lone surrogate, `123`, `null`, `undefined`, `{}`, `['Kyoto']`. The result of a successful call is idempotent: `normalizePlanName(normalizePlanName(x))` equals it.
- **PL2a-C2 (request schema, additive).** `PlanWriteRequestSchema` accepts every PL2-C8 valid body unchanged (no `name`). It accepts `{kind:'country',code:'JP',name:'Kyoto',date:'2027-03-12',memberIds:[1]}` and the same with `kind:'state',code:'CA'`. It refuses: `name` with `kind:'park'` (code `'yose'`); `name: ''`; `name: null`; `name: 123`; a name that normalises to `null`; `name` with a code not in the kind's catalog (`'ZZ'`); `name` and a missing `date`; an extra key alongside `name`. The parsed output's `name` is the NORMALISED name.
- **PL2a-C3 (plan schema).** `PlanSchema` accepts a PL2 plan without `name` and returns it with no `name` key (the key is absent, not `undefined` or `null`, in `JSON.stringify` of the parse). It accepts a plan with `name: 'Kyoto'` and `kind: 'country'`. It refuses `name` with `kind: 'park'`, an un-normalised name (`' Kyoto'`), `name: ''`, `name: null`. `PlansResponseSchema` parses a response mixing both kinds.
- **PL2a-C4 (label).** `planPlaceLabel` of `{kind:'country',code:'JP',name:'Kyoto'}` is `Kyoto, Japan`; of `{kind:'state',code:'CA',name:'Big Sur'}` is `Big Sur, California`; of a catalog plan `{kind:'country',code:'JP'}` is `Japan`; of `{kind:'park',code:'yose'}` is the park's catalog name; a name equal to the parent's gives `Japan, Japan`. A code not in the catalog returns `null` (orphan).
- **PL2a-C5 (order).** `comparePlans` on same `start`, precision, kind and code: a catalog plan sorts BEFORE `'Kyoto'`; `'Kyoto'` before `'Osaka'`; `'Osaka'` before `'Éclair'`; `'Éclair'` before `'Ａlpha'`; `'Ａlpha'` BEFORE a name starting with U+1F600 (code-point order; UTF-16 order would reverse these two); then by `id` for equal names. The earlier keys (start, precision, kind, code) still decide first. A shuffled fixture of 8 plans yields the one expected order. The comparator never calls `localeCompare`.
- **PL2a-C6 (key equivalence).** The pure helper `planNameKey(name)` (the contract's statement of the Q4 comparison: normalised, then lower-cased) gives equal keys for `'Kyoto'`, `'kyoto'`, `'KYOTO'`, `'  kyoto '`, and different keys for `'Kyoto'` and `'Osaka'`. It states, in a test comment, that `lower()` of the database is the authority.
- **PL2a-C7 (PL2 unchanged).** The PL2-C1 to PL2-C7 outputs for `parsePlanDate`, `planDateProblem`, `planIsPast`, `planStart`, `planYear`, `formatPlanDate`, `yearForMarkedVisit` are identical (the old test file runs untouched and green; this case re-asserts two values from each with a free-form plan object as input where the function takes a plan).
- **PL2a-C8 (visited year rule).** `yearForMarkedVisit` still applies to a free-form plan's date unchanged (existing year kept, even later; null gets the plan's year).
- **PL2a-C9 (layering).** `placePlans.ts` imports only `zod`, `./places`, `./placesCatalog` and contains no `Date` clock calls (`new Date(`, `Date.now`, `Date.UTC`), no `localeCompare`, no `Intl.Collator`.

**Pure tests, `apps/web/lib/places/placePlansFree.test.ts` (new).** Imports the functions of `lib/places/planPins.ts`.
- **PL2a-U1 (parent dedupe).** Member 2 has free-form `'Kyoto'` and `'Osaka'` plans and a catalog plan, all for parent country JP: `hollowPins` yields exactly ONE entry for `(country, JP, 2)`. A free-form plan and a catalog plan for the same member and parent also yield one.
- **PL2a-U2 (visited over planned, at the parent).** Member 1 has a stored visit for JP and a free-form `'Kyoto'` plan (parent JP) naming members 1 and 2: hollow members are exactly `[2]`. A visit by member 1 for a DIFFERENT country does not suppress it.
- **PL2a-U3 (views).** `layoutPlanPins` for the World geometry returns a row for JP from a free-form plan whose parent is JP, with `planned: true` on the hollow entries and offsets equal to PL1's `pinOffsets`. For a free-form plan whose parent is state CA, the World view returns no row and the US view returns one row at CA's anchor. For a free-form plan with parent country JP the US view returns no row. One row for JP when both a catalog and a free-form JP plan exist (never two rows).
- **PL2a-U4 (who).** `plansForWho` keeps a free-form plan whose member set contains `who` and drops it otherwise; a kept plan still lists all members. `hollowPins` with `who = 2` returns only member 2's pin.
- **PL2a-U5 (no free-form, no change).** With plans that have no `name`, the output of `hollowPins` and `layoutPlanPins` equals PL2's for the same fixture, field by field.
- **PL2a-U6 (name is not a pin key).** Two free-form plans for the same member and parent with different names do not produce two pins, and the pin entry carries no `name` field.

**UI source and static-render tests, `apps/web/lib/placePlansFreeUi.test.ts` (new).**
- **PL2a-UI1 (fields).** Every `<input`, `<select` and `<textarea` in `components/PlacePlan*.tsx` carries `text-base sm:text-sm` (the PL2-UI3 AST scan with its planted-bad-field self-check, applied again), and the exact new field total is asserted. No `maxLength` is set on the name field.
- **PL2a-UI2 (row).** A static render of a free-form plan row shows the text `Kyoto, Japan` in the place element with attribute `data-plan-name` present; a catalog plan row has no `data-plan-name`. Buttons' accessible names contain the label ("Edit the plan for Kyoto, Japan", "Remove the plan for Kyoto, Japan", "Yes, we went to Kyoto, Japan").
- **PL2a-UI3 (escaping).** A plan named `<b>x</b>&amp;` renders as the literal characters in text: the rendered HTML contains `&lt;b&gt;x&lt;/b&gt;` and no `<b>` element in the row.
- **PL2a-UI4 (form).** The form source offers both modes, has a name field, restricts the typed-place parent kind select to Country and US state (no `park` option in that mode), resets the place on a mode change, and disables submit when the name is blank.
- **PL2a-UI5 (rules carried).** No `.reduce(`, no `.length` displayed as a figure, no `window.confirm`, no `dangerouslySetInnerHTML` in `PlacePlan*.tsx`; no `PlacePlan*.tsx` imports `mapWorld` or `mapUs`; `app/places/page.tsx` still contains no `Date.now`.
- **PL2a-UI6 (page unchanged with no free-form plans).** A static render of the plan section for a PL2 fixture is byte-identical to the PL2 render (the labels and attributes of catalog rows did not change).

**Integration tests, `apps/web/app/api/v1/places/plans/plansFree.test.ts` (new; route handlers called directly, real store, scratch DB; every row seeded raw and cleaned in foreign-key order; style of `plans.test.ts`). Dates are produced with SQL from `current_date`, never a JS clock.**
- **PL2a-I1 (create free-form).** `POST {kind:'country',code:'JP',name:'Kyoto',date:<current_date+400>,memberIds:[2,1]}` answers 201 with a plan whose `name` is `'Kyoto'`, `kind` `'country'`, `code` `'JP'`, `memberIds` `[1,2]`. SQL shows one `place_plans` row with `place_name = 'Kyoto'` and two member rows. `GET` returns exactly that plan. A catalog plan created in the same test has NO `name` key in its POST and GET bodies (assert `'name' in plan` is false on the parsed JSON and the raw text does not contain `"name"`).
- **PL2a-I2 (normalisation).** POSTs of `'  Big   Sur  '`, `'Big Sur'` and `'Café'` store `'Big Sur'`, `'Big Sur'` and the precomposed `'Café'` (read from SQL), answered the same. Case is preserved in SQL.
- **PL2a-I3 (name refusals).** Each is 400 `INVALID_INPUT` and leaves `place_plans`, `place_plan_members` and `place_visits` byte-identical (`row_to_json` snapshot): `''`, `'   '`, 61 `'a'`, 61 emoji, a tab, a newline, NUL, a zero-width space, a bidi override, `123`, `null`, `name` with `kind:'park'`, `name` with `kind:'city'`, `name` with code `'ZZ'`, `name` with a state code under `kind:'country'`, an extra key. Accepted (201): exactly 60 `'a'`, exactly 60 emoji.
- **PL2a-I4 (uniqueness).** A second free-form POST of `'Kyoto'`, `'kyoto'`, `'  KYOTO '` for the same parent/date/precision is 400 with the fixed duplicate sentence, first plan unchanged. Each of these is 201: `'Osaka'` same parent and date; `'Kyoto'` same parent, another date; `'Kyoto'` as a month plan of that month; `'Kyoto'` under another parent; a CATALOG plan for the same parent/date/precision as an existing free-form plan; a free-form plan for the same parent/date/precision as an existing catalog plan. A second identical CATALOG POST is still 400 (the NULL-name case). Two concurrent POSTs of `'Kyoto'` and `'KYOTO'` (Promise.all) yield exactly one 201, one 400 and one stored row.
- **PL2a-I5 (PUT switch).** `PUT` catalog to free-form (same id, add `name`) answers 200 with `name` set and SQL `place_name` set. `PUT` free-form to catalog (omit `name`) answers 200 with NO `name` key and SQL `place_name` NULL. `PUT` free-form to free-form with a new name and new parent. `PUT` a free-form body with `kind:'park'` is 400 and changes nothing. `PUT` onto another plan's key (same parent, date, precision and a case variant of that plan's name) is 400 and changes nothing. `PUT` that changes only the case of the plan's OWN name ('kyoto' to 'Kyoto') is 200 (a plan is not its own duplicate). A PUT of a past date is 400. A PUT of an absent id is 404 with the same body as PL2. `id` and `created_at` are unchanged by every successful PUT.
- **PL2a-I6 (order).** Seeded raw on one parent and date: a catalog plan, then free-form `'Osaka'`, `'Kyoto'`, `'Éclair'`, `'Ａlpha'`, `'😀 Fun'` (U+1F600). `GET` returns exactly the order catalog, `'Kyoto'`, `'Osaka'`, `'Éclair'`, `'Ａlpha'`, `'😀 Fun'`; the whole array equals the result of sorting with `comparePlans` and a hand-written id list; `memberIds` ascending. Earlier keys still win: a plan with an earlier date and a name sorts before a later-dated catalog plan.
- **PL2a-I7 (mark visited, free-form).** A past free-form plan (`'Kyoto'`, parent `country JP`, seeded raw `current_date - 400`) with members 1 and 2, member 1 already visiting JP with year 2015, member 2 with no visit: `POST /plans/[id]/visited` answers 200 `{ marked: true, visits }` with two visits for `(country, JP)` in member order: member 1 year 2015 kept, member 2 year equal to SQL `extract(year from current_date - 400)`. `place_visits` has exactly those two rows (no row for any name, no other kind/code). The plan and its member rows are gone. `GET /places` shows 1 country each. A free-form plan whose parent is a STATE marks a state visit and no country visit. A second call answers `{ marked: false, visits: [] }`. Two concurrent calls leave one visit row per member.
- **PL2a-I8 (several free-form plans, one parent).** Two past free-form plans, `'Kyoto'` and `'Osaka'`, parent JP, same member: marking the first writes the JP visit; marking the second leaves exactly ONE `(member, country, JP)` row, keeps its year, and answers 200 `marked: true`. The other plan is untouched between the two calls.
- **PL2a-I9 (refusals).** A free-form plan for today and one for the current month: 400, plan and visits byte-identical. An orphan parent (raw row `('country','ZZ')` named `'Nowhere'`): absent from `GET`, `DELETE` answers `removed: true` and removes it, `POST visited` is 400 and leaves it in place.
- **PL2a-I10 (no cross-effects).** After each mutating call, `GET /places` is byte-identical to its pre-call body (a plan, free-form or not, never changes a count, a visit or a member), and rows seeded in `transactions`, `accounts`, `budget_categories`, `trips`, `loyalty_memberships` are byte-identical (each seeded so the check is not vacuous).
- **PL2a-I11 (member delete).** Deleting a member removes that member from a free-form plan; the plan survives while another member remains; a free-form plan whose only member was deleted is removed.
- **PL2a-I12 (auth).** No credential is 401 on every method of every route. A read-scope token gets 200 on `GET /places/plans` (including a free-form plan in the body) and 403 `INSUFFICIENT_SCOPE` on `POST` (with `name`), `PUT`, `DELETE`, `POST visited`, each leaving all tables byte-identical. A second user (peer) can create, edit, delete and mark a free-form plan.
- **PL2a-I13 (page loader).** The store function the page calls returns exactly the `GET /places/plans` body for the same state, free-form plans included; `plansForWho` with a resolved `who` keeps only plans naming that member; a bad `who` resolves to Everyone.
- **PL2a-I14 (PL2 behaviour intact).** The PL2 catalog cases still behave: a catalog duplicate is 400 with the fixed sentence; a catalog past plan marks visited with the same year rule; PL2 plans seeded raw before this change (`place_name` NULL) list with no `name` key.

**HARNESS (#21), asserted in the DOM by `$PL2A_HARNESS` at 1440 px and at 390 px with touch emulation (`pointer: coarse`), against `next start`. Three `ZQPL2A` members (colours by PL1's S7 rule). `d(+n)` = `current_date + n`; `m(+n)` = the month plan for the month of `current_date + n`. Every date is built by SQL.**
- Visits: member 1 visited `JP` (year 2001).
- Plans (all seeded by SQL):
  - A free-form `'Kyoto'` parent `country JP`, `d(+30)`, members 1 and 2.
  - B free-form `'Osaka'` parent `country JP`, `d(+30)`, member 2.
  - C catalog `country JP`, `m(+100)`, member 3.
  - D free-form `'Big Sur'` parent `state CA`, `d(+60)`, member 3.
  - E free-form `'Springfield'` parent `state NY`, `d(-300)`, members 1 and 3 (past).
  - F catalog `country FR`, `d(-300)`, member 1 (past).
  - G free-form named by ten five-letter words separated by single spaces (59 characters), parent `country AU`, `d(+5)`, member 3.
- (a) Pages `/places`, `/places?map=us`, `/places?bucket=states`, `/places?bucket=parks`, `/places?who=<member 2>`, `/places?who=<member 3>` and `/places?map=nonsense&bucket=nonsense`: status 200 and `document.documentElement.scrollWidth <= window.innerWidth` at 1440 and 390.
- (b) PL1 figures unchanged: Countries count for member 1 reads "1 of 195 countries"; World `[data-pin]` count is exactly 1 (JP for member 1); the number of `[data-visited]` outlines with a value above 0 equals the count with the plans table emptied.
- (c) World hollow pins: `[data-plan-pin]` count is exactly 4: JP member 2 (from A and B together, ONE pin, not two), JP member 3 (C), AU member 3 (G), FR member 1 (F). None for member 1 at JP (member 1 visited it, A names member 1). None for any state plan. At JP the row holds the filled pin (member 1) and two hollow pins (members 2, 3) in member-id order, equally spaced, same row, no overlap. US map: `[data-plan-pin]` count is exactly 3: CA member 3 (D), NY members 1 and 3 (E). None for JP, FR, AU. Planned-only regions keep `data-fill-step="0"`.
- (d) Hollow is hollow: the PL2 checks (browser glyph `fill="none"` with a palette `stroke`; standalone dot transparent background and palette border) hold for the free-form-driven pins.
- (e) Planned list. "Did you go?" lists exactly F then E (same date; country before state), each with Yes and Remove. Upcoming lists exactly G, A, B, D, C in that order (A before B: same date, kind and code; name `Kyoto` before `Osaka`). Row texts: A `Kyoto, Japan`, B `Osaka, Japan`, D `Big Sur, California`, E `Springfield, New York`, G `<the ten-word name>, Australia`, C `Japan`, F `France`. Rows A, B, D, E, G carry `data-plan-name`; C and F do not. Dates are formatted as PL2 (day without zero pad, month `Mon YYYY`), computed independently by the harness.
- (f) Who: `?who=<member 2>` lists exactly A and B (A shows two dots) and the World map draws exactly one hollow pin (JP member 2). `?who=<member 3>` lists C, D, E, G and the World map shows hollow pins JP, AU. `?who=nonsense` behaves as Everyone.
- (g) Mark visited (D2): tap Yes on E. After refresh E is gone, `GET /api/v1/places` shows visits `(state, NY)` for members 1 and 3 with year equal to SQL `extract(year from current_date - 300)`, no visit for any name, and the states counts of members 1 and 3 each go up by one. The NY hollow pins are gone and filled NY pins for members 1 and 3 exist. Tap Yes on F (catalog): as PL2.
- (h) Add: choose "type a place", name `Nara`, parent kind Country, place Japan, exact day `d(+10)`, member 1 checked, submit: the row `Nara, Japan` appears at its date. Adding the same again with name ` NARA ` (spaces, upper case) shows the inline duplicate sentence and stores nothing (read back). With the name blank the submit is disabled. The parent kind select in this mode has no National park option. A name of `<b>x</b>` is shown as literal text (no `b` element in the row). Choosing "place from the list" afterwards resets the place (no stale code).
- (i) Edit: edit `Nara` to the list mode, place Japan, same date: the row becomes `Japan` with no `data-plan-name`, and read back `place_name` is NULL (via `GET`, the plan has no `name` key). Edit it back to typed with name `Nara`: `data-plan-name` returns. Edit A to member 2 only: the JP row's pins for member 1 are unchanged (member 1 still has the visit).
- (j) Remove: Remove on D shows a confirmation, sends nothing until confirmed; after confirming D is gone and the CA hollow pin is gone.
- (k) Layout on phone: at 390 px every `[data-plan-place]` has `scrollWidth <= clientWidth`; the page has no sideways scroll with an unbroken 60-character name added through the form (the harness adds one and then removes it); the row for F (`France`) and a catalog `Australia` plan the harness adds stay on one line (the place element's client height equals one line, so no word breaks mid-word, the PL2 G2 return); every `input`, `select` and `textarea` on the page, the form's new fields included, has computed `font-size >= 16px`; Yes, Remove, Edit, Add plan and the member checkboxes are at least 44 px tall.
- (l) Network capture: every request URL host equals the page's own origin; no URL contains `tile`, `geocode` or the typed name.
- (m) With the plans table emptied the page shows "Nothing planned yet. Add a plan to see it on the map." and no legend and no `[data-plan-pin]`.

## Negative controls
| # | Rule | Input that must be rejected or excluded | Asserted by |
|---|---|---|---|
| 1 | A name is non-empty after trim and at most 60 code points | `''`, `'   '`, 61 `'a'`, 61 emoji, a byte or UTF-16 length that wrongly rejects 60 emoji | #4 C1, #13 I3, #9 |
| 2 | A name has no control, format, private-use or unassigned code point | tab, newline, NUL, zero-width space, bidi override | #4 C1, #13 I3, #9 |
| 3 | A name is stored normalised (trim, collapse, NFC), case preserved | `'  Big   Sur  '`, `'Café'`; a lower-cased stored name | #4 C1, #13 I2 |
| 4 | A free-form plan's parent is a country or US state, never a park | `name` with `kind:'park'`; `name` with `kind:'city'`; a code outside the kind | #4 C2, #13 I3, I5, #9 |
| 5 | Names that differ only by case or spacing are ONE plan | `'kyoto'` or `'  KYOTO '` after `'Kyoto'` | #13 I4, #10 |
| 6 | Different names on one parent and date are different plans | `'Osaka'` refused because `'Kyoto'` exists | #13 I4, #10 |
| 7 | A catalog plan still collides with a catalog plan | A second identical catalog plan accepted because the name is NULL | #10 (`catalogdup=1`), #13 I4, #11, #12 |
| 8 | A free-form plan and a catalog plan on one key coexist | Either refused because of the other | #10, #13 I4 |
| 9 | A plan is never its own duplicate | A PUT that changes only the case of its own name refused | #13 I5 |
| 10 | A catalog plan's JSON has no `name` key | `name: null` or `name: ""` in a catalog plan body | #4 C3, #13 I1, I14, #5 UI6 |
| 11 | Sort extends deterministically | UTF-16 order instead of code-point order; locale order; a named plan before the catalog plan | #4 C5, #13 I6 |
| 12 | A free-form plan pins at its parent, once per member and parent | Two hollow pins for two plans of one member and parent; a pin at a state in the World view | #5 U1, U3, #21 (c) |
| 13 | A member who visited the parent gets no hollow pin from a free-form plan | A hollow pin beside the filled one | #5 U2, #21 (c) |
| 14 | Mark visited writes the PARENT visit, never the name | A `place_visits` row for the name; a visit with another kind or code; a second visit row for a second plan | #13 I7, I8, #21 (g) |
| 15 | Mark visited keeps an existing non-null year | Overwriting 2015 with the plan year | #13 I7, #4 C8 |
| 16 | Past, not-today and orphan rules hold for free-form plans | A today or current-month free-form plan marked; an orphan parent marked or listed | #13 I9 |
| 17 | Switching catalog and free-form clears the other form | A stale `place_name` after switching to catalog; a park kept after a name is set | #13 I5, #21 (i) |
| 18 | Typed text is rendered as text | A `<b>` element built from a typed name | #5 UI3, #21 (h) |
| 19 | Fields stay 16 px and the phone does not scroll sideways | A field without `text-base sm:text-sm`; `scrollWidth > innerWidth`; a mid-word break in "Australia" | #5 UI1, #21 (a), (k) |
| 20 | `?who=` filters free-form plans as catalog plans | A free-form plan of another member listed; a kept plan showing only the focused dot | #5 U4, #21 (f), #13 I13 |
| 21 | The migration rewrites nothing and the Down only loses free-form rows | An existing catalog plan or its members altered by Up or Down; the PL2 key not restored | #11, #12 |
| 22 | PL1 and PL2 behaviour is unchanged | A diff in PL1 files; a PL2 test weakened; `GET /places` changed | #6, #26, #28, #13 I10, I14 |
| 23 | No routes added, none exempted | A new `route.ts`; a registry edit | #16, #17, #18, #20, #22 |
| 24 | No clock, no outbound request, no ledger/trip/loyalty table | `new Date(`, an absolute-URL fetch, `transactions` in plan code | #23, #24, #21 (l) |
| 25 | No plan data in the repository | An `INSERT INTO place_plan` in the migration; a real itinerary | #25 |
| 26 | Read-scope tokens cannot write free-form plans | A read-scope bearer on POST with a name | #13 I12 |

## Evidence required
- **EVIDENCE.md** in the task directory: the exact commands and exit codes of #1 to #28; the `$PL2A_HARNESS` path; both PNG paths (1440 and 390), viewed by the orchestrator after `sips -Z 900`; the `h2a.txt` last line; the final `Test Files` and `Tests` counts of #4, #5, #6, #13, #14, #15.
- **Migration log:** `node-pg-migrate up` on the empty scratch DB; blocks A to D with every output line and exit code.
- **Sample output over fabricated data:** the `GET /places/plans` body for the I6 seed (the whole ordered array, free-form and catalog plans), the I7 `visits` answer, and the pin layout for the JP place of the harness (one filled, two hollow).
- **Mutation log.** For each mutation the implementer applies it, shows the named test failing, and reverts it. A mutation no test catches is a G2 failure.
  - M1: the unique key omits the name (two free-form plans on one parent and date collide). Killed by #10 (`other`), I4.
  - M2: the key compares names case-sensitively. Killed by #10 (`freecase`), I4.
  - M3: the key does not treat a NULL name as equal (catalog duplicates accepted). Killed by #10 (`catalogdup`), #11, #12, I4.
  - M4: mark visited writes the visit with kind or code taken from the name, or leaves no visit. Killed by I7, I8, harness (g).
  - M5: normalisation omits trim, collapse or NFC. Killed by C1, I2.
  - M6: the comparator uses UTF-16 order or `localeCompare`. Killed by C5, I6.
  - M7: `hollowPins` keys by name, so a second plan draws a second pin. Killed by U1, U6, harness (c).
  - M8: a PUT free-form to catalog leaves the stored name. Killed by I5, harness (i).
  - M9: the length check counts UTF-16 units or bytes. Killed by C1, I3, #9 (`edge2`, `edge3`).
  - M10: a catalog plan's response gains `name: null`. Killed by C3, I1, I14, UI6.
  - M11: the schema accepts a name with `kind: 'park'`. Killed by C2, I3, #9.
  - M12: the Down leaves free-form rows or the old key missing. Killed by #12.
  - M13: a plan is refused as its own duplicate on a case-only rename. Killed by I5.
  - M14: the typed name is rendered as HTML. Killed by UI3, harness (h).

## Failure modes to test
- A nullable UNIQUE that treats two NULL names as distinct: two identical catalog plans accepted.
- The unique key left as the PL2 constraint, so a free-form plan and a catalog plan on one key collide, or two free-form plans on one parent and date collide.
- `lower()` applied in SQL but not in the contract (or the reverse), so a 400 is a 500 or a duplicate slips through; `ON CONFLICT ON CONSTRAINT place_plans_place_date_key` left in the store after the constraint became an index (a 500 on every create).
- A name length measured in UTF-16 units, bytes or characters-with-combining-marks, so 60 emoji are refused or a 61-code-point name is accepted. A client `maxLength` cutting an emoji name.
- NFC not applied: `é` composed and decomposed treated as two names, or a stored name that is not the normalised one.
- A name that is all whitespace, only NBSP, or whitespace-only after normalisation; a name with a tab or newline collapsed to a space instead of refused.
- Name comparison in the sort by UTF-16 code unit (astral versus U+FF21), by locale, or case-folded; a named plan sorting before the same parent's catalog plan; ordering by insertion.
- Hollow pin keyed by name or plan id, so several plans draw several pins; a hollow pin beside a filled one for a member who visited the parent; a free-form state plan drawn in the World view or a free-form country plan in the US view.
- Mark visited writing a visit for the name, for the wrong kind, or twice; overwriting an existing year; deleting the plan but not writing the visit (or the reverse); a second plan of the same parent failing on the existing visit row.
- A PUT that changes only the name's case refused as a duplicate of itself; a PUT free-form to catalog leaving `place_name` set; a PUT free-form with a park.
- `name: null` or `name: ""` in a catalog plan's response; the strict schema refusing a PL2 body; a PL2 test edited to hide a regression.
- The Down failing with free-form data present (it must delete them), or deleting catalog plans or their members.
- A label for an orphan parent crashing the page; the label function returning `undefined`.
- A free-form plan with a very long unbroken name widening the phone page; a mid-word break in a short name.
- A typed name containing `<`, `&`, quotes or emoji rendered unsafely or mangled in an `aria-label`.
- `null` versus empty: "Nothing planned yet" sentence replaced by an empty box; the legend shown with no hollow pin.
- A same-name plan under two parents wrongly refused (`'Springfield'` in two states).

## Rollback
Revert the application code first (page, plan components, store, contract, `planPins`), so nothing selects or writes `place_name`. Then take the backup and run the Down migration. The Down deletes every free-form plan (and its member rows), drops the name column and its checks, replaces the unique expression index with the PL2 unique constraint, and touches no other table. It is NOT lossless: free-form plans are discarded. Backup first (BUILD.md §9.3), to a path outside the repository, printing nothing:
`\copy (SELECT p.id, p.place_kind, p.place_code, p.place_name, p.plan_date, p.plan_precision, (SELECT string_agg(m.display_name, ';' ORDER BY m.id) FROM place_plan_members pm JOIN household_members m ON m.id = pm.member_id WHERE pm.plan_id = p.id) AS members FROM place_plans p WHERE p.place_name IS NOT NULL ORDER BY p.plan_date, p.id) TO '<a path outside the repo>/backup-place_plan_names.csv' CSV HEADER`.
A plan already marked visited is gone by design; its visit stays in `place_visits` and survives a Down. Catalog plans, their members, visits and member colours are never touched. `db/schema.sql` is reverted with the migration.

## G0 amendments
None yet.

