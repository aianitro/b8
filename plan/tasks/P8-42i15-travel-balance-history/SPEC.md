# P8-42i15-travel-balance-history — Balance history per membership: a chart-and-table popup on /travel
**Roadmap item:** outside ROADMAP.md §5 (owner request 2026-12-15, follow-up to step 42i, /travel as tables)
**Status:** FROZEN at G0 2026-12-15
**Author:** spec-writer (persisted verbatim by the orchestrator; spec-writer has no Write grant)

## Goal
Every row of the /travel Balances table (desktop and phone) gets a chart icon button. It opens a dialog, built the same way as the card and certificate dialogs, showing that one membership's balance history. The dialog has a step-line chart of balance over as-of date and, under it, a table of the same readings, newest first. Each point shows its date, balance with unit, and source (Email, Manual, Screenshot or Import). The table adds the signed change from the previous reading. To feed it, `GET /api/v1/loyalty/memberships/[id]/observations` is added to the existing route file (which today answers only `POST`). It returns that membership's readings, oldest to newest, with exactly four fields each. No migration: the data is the append-only `loyalty_observations` table.

### Decisions made by this spec (the ITEM left them to the spec)
- **D1, route and file.** The `GET` goes in the existing `app/api/v1/loyalty/memberships/[id]/observations/route.ts`. The file's registry class stays `['numeric-only']`, not `no-transaction-data` as ITEM.md prefers. Reason: the same file's `POST` returns a membership view carrying a fee-watch date derived from a ledger row, and `apps/web/lib/loyalty.test.ts` (around line 407) pins that exact file to exactly `['numeric-only']`. The registry classes a file, not a method. The GET itself reads no ledger table. No new route file means `LOYALTY_ROUTE_FILES` and the registry are unchanged. Gift-surface coverage is instead proved by a new HTTP step H25 (D9).
- **D2, response schema** (contracts, additive). A strict object `{ membershipId, readings, truncated }`. Each reading is a strict object with exactly `{ asOf, balance, unit, source }`.
  - `asOf` is `YYYY-MM-DD` text from Postgres.
  - `balance` is Postgres decimal text exactly as stored: whole digits for `points`, `miles` and `nights`; exactly two decimals for `usd`.
  - `unit` and `source` use the existing enum schemas.
  - There is no reading id, no `recordedAt`, no member number, no member name and no mail content.
  - The response is wrapped with `apiResponseSchema`. The schema names are `LoyaltyObservationHistoryReadingSchema`, `LoyaltyObservationHistorySchema` and `LoyaltyObservationHistoryResponseSchema`, with inferred types. The cap constant is exported as `LOYALTY_OBSERVATION_HISTORY_CAP = 400`.
- **D3, ordering and tie-break.** `readings` is ordered oldest to newest by exactly the total order `compareDatedObservations` in `apps/web/lib/domain/observations.ts` gives: `asOf` ascending, then `recorded_at` ascending, then `id` ascending. Arrival order never decides across dates. The last element is therefore always the membership's CURRENT reading, the one the Balances row shows. `recorded_at` and `id` order the rows but are not emitted.
- **D4, cap.** At most 400 readings are returned: the 400 NEWEST under the D3 order, still emitted oldest to newest. `truncated` is `true` exactly when the membership has more than 400 readings, otherwise `false`. A membership with exactly 400 gets `truncated: false`. The newest reading is therefore always present.
- **D5, empty and unknown.** A membership with no readings gets 200 with `readings: []` and `truncated: false`. An unknown but well-formed id gets 404 `NOT_FOUND`, with the same envelope as the sibling routes. A malformed id gets 400 `INVALID_INPUT`. No credential gets 401. A read-scope bearer token may call it (it is a GET). Both users are peers with no per-user filtering.
- **D6, multi-unit rule.** The CHART plots only readings in the unit of the CURRENT reading (the last element). The TABLE lists ALL readings, each with its own unit. When readings in another unit exist, a one-line note under the chart says so, e.g. "Earlier readings in miles are listed below, not charted." The change column is computed only against the immediately preceding reading in the whole list (not just the charted ones), and only when that reading has the SAME unit. Otherwise it shows "—", never a cross-unit difference.
- **D7, change and decimal text.** The change is the difference of the two decimal strings, exactly. It is never produced through a JS `number`, so there is no float artifact, and for `usd` it is exact to the cent. It is shown as `+` or `-` followed by `formatBalance` of the absolute difference (`apps/web/lib/domain/loyalty.ts`), e.g. `+40 points`. A zero difference shows the unsigned zero in the unit's own format. The first reading, and any reading whose predecessor has a different unit, shows "—". Rounding: none, nothing is rounded. The tooltip and the table render the payload's balance string through `formatBalance` unchanged. Only the chart's y-position may use a numeric conversion, for plotting only.
- **D8, source labels.** `email` → "Email", `typed` → "Manual", `screenshot` → "Screenshot", `import` → "Import". The word is always present as text (a small icon or chip is allowed but never replaces it). A source outside this map renders "Other", never blank and never the raw value.
- **D9, gift surface.** The registry and the `LOYALTY_ROUTE_FILES` list are unchanged. A new step H25 in `apps/web/scripts/gifts-surface-check.mjs` probes the GET over real HTTP (owner, second user, read-token, 401, 400, 404, key-set check). The script's final line becomes `OK H1-H25`, and the pin at `apps/web/lib/loyalty.test.ts` line 414 (`OK H1-H24`) is updated to match.
- **D10, how the dialog gets its data.** The dialog fetches the GET when it is opened, and again each time it is opened, so a freshly added balance appears. The `uiux-promax` rule "no client-side API fetching for chart data" is deliberately excepted: loading every membership's history on page load is unbounded. Page load carries no history at all. While loading the dialog shows "Loading…". On failure it shows `<p className="text-red-500 text-sm">` text and the next open retries. The chart component itself receives typed, ready-to-render props only (no raw rows), and the transform from payload to props is a pure function outside the component.

## Non-goals
- No edit or delete of a reading from the dialog or anywhere. No `PATCH`, `PUT` or `DELETE` on observations. The header comment "There is no route that updates or deletes an observation by itself" must stay true.
- No migration, no change to `db/schema.sql`, no change to any existing response schema, and no change to `POST …/observations`.
- No member number (masked or full) and no member display name in the new payload. The dialog subtitle uses only what the row already has client-side (`program · member`), as the sibling dialogs do.
- No elite progress, no Trips, Certificates or Inbox tab changes.
- No date-range picker, zoom, brush, export, CSV, or per-reading annotation. No pagination beyond the cap in D4.
- No cross-unit conversion and no combined multi-unit axis (D6).
- No new form fields (so no new input to size).
- No change to the row's existing one-line desktop and two-line phone layout rules (P8-42i7) beyond adding one icon cell.
- No server-side JS clock on the history path. Dates come from Postgres as text.
- Not a general-purpose chart wrapper. One chart component for this dialog.

## Contracts touched
| File | Change | Class (§9.2) |
|---|---|---|
| `packages/contracts/loyalty.ts` | New `LOYALTY_OBSERVATION_HISTORY_CAP`, `LoyaltyObservationHistoryReadingSchema`, `LoyaltyObservationHistorySchema`, `LoyaltyObservationHistoryResponseSchema` and inferred types. Header route list gains `GET /api/v1/loyalty/memberships/[id]/observations → LoyaltyObservationHistoryResponseSchema`, with the "thirty endpoints" prose and the "who receives" note. | additive |
| `packages/contracts/loyalty.test.ts` | New schema cases (strict keys, ordering contract is documented, cap constant). | additive |
| migrations / `db/schema.sql` | none | — |

Existing pins to update (consumer updates, not contract changes): `apps/web/lib/loyalty.test.ts` line 414 (`OK H1-H24` to `OK H1-H25`). Any test that pins the endpoint count or route-line list gets the same one-line update.

## Conventions this task must honor
- **Sign:** balances are unsigned decimal text and are never negative in this domain. The only signed figure is the change column (D7): `+` for an increase, `-` for a decrease, no sign for zero. The change is current minus previous, in the unit both share. There is no account sign convention involved: nothing here reads a ledger row.
- **Rounding:** none. No figure is rounded at any step. The change is an exact decimal-string difference. `usd` keeps exactly two decimals, the whole units none.
- **Landscape + exclusions:** not applicable. The history reads `loyalty_observations` only and touches no `transactions` row. The landscape (`operational` / `capital`) and the `hidden` and `exclude_from_budget` flags have no role, and nothing in this task may join to `transactions`.
- **Null semantics:** the payload has no null fields. No readings means `readings: []`, and the dialog says so in words ("No balance readings yet."), never "0" and never an empty chart. A change that cannot be computed (first reading, or unit differs) renders "—", never `0` and never blank. A zero balance is a real reading, `"0"` or `"0.00"`, plotted and listed.
- **Chart:** step line with step-after semantics (balance holds until the next reading). The x-axis is proportional to calendar date (a numeric time scale), so a three-month gap is not drawn the same width as a one-day gap. Every charted reading is a visible point, including when two readings share a date. The tooltip shows the date, `formatBalance` text, and the source label. Recharts per `uiux-promax`: `'use client'`, `ResponsiveContainer width="100%"` with a fixed pixel height (260 desktop-width; one fixed height, no taller than 220 below `sm`), grid `strokeDasharray="3 3"`, axis `tick fontSize` 11 or 12, and an explicit Y-axis fitted to the data (not forced to zero) with a visible padding so identical readings do not collapse the axis. Colours come from `@/lib/chartColors`, not literals invented here. One reading: one visible point, no line. No readings in the charted unit cannot occur (the current reading's unit always has at least that reading).
- **Dialog:** the native `<dialog>` pattern of `LoyaltyCertificatePopup` (opened with `showModal()`, closed by Escape, the Close button and a backdrop click, focus returns to the opening icon, `m-auto`, width `min(32rem,calc(100vw-2rem))` or wider if the table needs it up to the viewport minus 2rem). No sideways scroll at 390 px. The table may scroll vertically inside the dialog; `max-height` is bounded so the dialog never exceeds the viewport.
- **Opening control:** one icon button per Balances row on desktop and phone, shown on every row including a membership with no readings. `aria-label` is `Balance history: <program> · <member>`, `aria-haspopup="dialog"`, `data-cell="history"`, and the muted-grey styling of an unlinked card icon (it is not a state indicator).
- **Test fixtures:** fabricated only. Programs and people named `ZQ42I15 …`. Balances for `points`, `miles` and `nights` are whole numbers below 100; `usd` fixtures have the form `N.00` or `N.50` with N below 10. Dates are fixed literals in the year 2001 (`DATE '2001-01-01' + n`), so no test depends on the wall clock. No comma-grouped number and no `$<digit>` appears in any new or changed tracked file (acceptance #14). Member numbers in fixtures use letters and the digit 4 and must be asserted absent from every payload.

## Toolchain prerequisites
| # | Assumption | Required? | How obtained | Verification command | Measured |
|---|---|---|---|---|---|
| T1 | Postgres reachable on the default local socket, able to create databases | **yes** | existing local install | `psql -d postgres -Atc "select 1"` → `1` | ✅ `1` |
| T2 | Scratch DB `b8_p42i15_throwaway` is dropped, created and migrated | **yes** | `dropdb --if-exists b8_p42i15_throwaway; createdb b8_p42i15_throwaway; DATABASE_URL=postgresql://localhost/b8_p42i15_throwaway npx node-pg-migrate up -m migrations` | `psql -d b8_p42i15_throwaway -Atc "select count(*) from information_schema.tables where table_name='loyalty_observations'"` → `1` | ✅ migrated, `1` |
| T3 | Integration config guard accepts the scratch DB name | **yes** | existing `lib/testDbGuard.setup.ts` | `(cd apps/web && DATABASE_URL=postgresql://localhost/b8_p42i15_throwaway npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyDelete.test.ts); echo "exit=$?"` → `exit=0` on the unmodified tree | ✅ 6 passed |
| T4 | Port 3198 free; the HTTP gift script is green on the unmodified tree (`OK H1-H24`) | **yes** | existing | `lsof -nP -iTCP:3198 -sTCP:LISTEN \| wc -l` → `0`, then `node apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"` → last line `OK H1-H24`, `exit=0` | ✅ port free; `OK H1-H24` exit 0 |
| T5 | Google Chrome at `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` (or `$CHROME`) for the screenshot harness | **yes** | existing | `test -x "${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"; echo "exit=$?"` → `exit=0` | ✅ |
| T6 | `apps/web/.next/dev` and iCloud-evicted files do not stall the run | **yes** | `rm -rf apps/web/.next/dev` before any live HTTP run | `find apps/web packages/contracts -flags +dataless -not -path '*/node_modules/*' 2>/dev/null \| wc -l` → `0` | filled at G0 |
| T7 | A scratch copy of the screenshot harness | **yes, implementer creates** | copy `apps/web/scripts/screenshots.mjs` to a path OUTSIDE the repo tree (recorded in EVIDENCE.md), change only the database name to `b8_p42i15_throwaway`, the output directory to a scratch directory, and the page and action to open the history dialog. It must not write to `docs/screenshots`. | `git status --porcelain docs/` → empty after the run | implementer |
| T8 | The Balances table seed for the screenshot: the harness seeds its own `ZQ42I15` memberships with fabricated readings across at least two units and all four sources (D6, D8) | **yes, implementer creates** | fixture inside the scratch harness | n/a | n/a |
| T9 | Live Plaid, network or LLM access | **NO** | n/a | n/a | n/a |

## Acceptance commands
All run from the repo root `/Users/andreianpilogov/Documents/b8/app`. `U=postgresql://localhost/b8_p42i15_throwaway` and T2 holds. Test ids are named `T42i15-<kind><n>` in the test titles so they can be grepped. Inside table cells `\|` is the Markdown escape of a plain `|`; type it as `|` in the shell (amendment A0.1).

| # | Command | Expected |
|---|---|---|
| 1 | `(cd apps/web && npx tsc --noEmit --incremental false); echo "exit=$?"` | `exit=0` |
| 2 | `(cd packages/contracts && npx tsc --noEmit --incremental false); echo "exit=$?"` | `exit=0` |
| 3 | `npx eslint $(git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs)$'); echo "exit=$?"` | `exit=0` (warnings allowed only if the count does not exceed the baseline of 5 recorded in P8-42i14 GATES.md) |
| 4 | `(cd apps/web && npx vitest run ../../packages/contracts/loyalty.test.ts); echo "exit=$?"` | `exit=0`; includes cases T42i15-C1 to C4 (below) |
| 5 | `(cd apps/web && npx vitest run lib/domain/loyaltyHistory.test.ts lib/loyaltyHistoryUi.test.ts); echo "exit=$?"` | `exit=0`; every U and UI case below passes. Both files must exist (a missing file makes vitest exit non-zero). |
| 6 | `(cd apps/web && npx vitest run); echo "exit=$?"` | `exit=0`, `Test Files  N passed (N)` with no failed file. N is at least the baseline of P8-42i14 G4 (140) plus 2 new files; record the exact count. (Known: `yearEndMoves.test.ts` fails on the 1st of a month; today is not the 1st.) |
| 7 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyHistory.test.ts); echo "exit=$?"` | `exit=0`; cases T42i15-I1 to I9 all pass; `Tests  9 passed (9)` or more if the implementer splits a case. The file must exist. |
| 8 | `(cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts); echo "exit=$?"` | `exit=0`, no failed file (the whole tier-2 suite, including `loyalty` suites that read the registry) |
| 9 | `(cd apps/web && npx vitest run lib/giftSurfaceWiring.test.ts lib/loyalty.test.ts); echo "exit=$?"` | `exit=0` (W4: no unlisted route; registry still exactly the 11 loyalty route files with the pinned classes; `OK H1-H25` pin) |
| 10 | `rm -rf apps/web/.next/dev; node apps/web/scripts/gifts-surface-check.mjs > /private/tmp/claude-501/s/553977287747/scratchpad/h.txt; echo "exit=$?"; tail -n 1 /private/tmp/claude-501/s/553977287747/scratchpad/h.txt; grep -c '^H25 PASS' /private/tmp/claude-501/s/553977287747/scratchpad/h.txt` | `exit=0`, last line `OK H1-H25`, and a count of at least `5` H25 PASS lines (one per probe in D9) |
| 11 | `node --check apps/web/scripts/gifts-surface-check.mjs; echo "exit=$?"` | `exit=0` |
| 12 | `npm run build; echo "exit=$?"` | `exit=0` (the root script runs `next build` in `@b8/web`) |
| 13 | Screenshot run (the scratch harness from T7, path in EVIDENCE.md): `node <scratch harness path>; echo "exit=$?"` | `exit=0`, printing `DIALOG OK desktop` and `DIALOG OK phone`. The harness asserts in the DOM and exits non-zero otherwise: (a) at 1440 px and 390 px, `dialog.scrollWidth <= dialog.clientWidth` and `document.documentElement.scrollWidth <= window.innerWidth`; (b) the chart's SVG holds exactly as many point markers as readings in the charted unit; (c) table rows equal the number of readings, newest first; (d) a hover or focus on a point shows a tooltip containing a date, a unit word and one of Email, Manual, Screenshot, Import; (e) the dialog for the membership with no readings contains "No balance readings yet." and no `svg.recharts-surface`; (f) the icon button's `aria-label` starts with `Balance history:`. Two PNGs (desktop 1440 px, phone 390 px) are written and `sips -g pixelWidth` reports 1440 and 390. The orchestrator shrinks each with `sips -Z 900` and views it (evidence only; the DOM assertions are the gate). |
| 14 | `git ls-files -m -o --exclude-standard \| grep -E '\.(ts\|tsx\|mjs)$' \| xargs grep -nE '[0-9]{1,3}(,[0-9]{3})+\|\$[0-9]' ; echo "grep-exit=$?"` | `grep-exit=1` (no match: no money-looking figure in any new or changed file). Pre-existing matches in untouched hunks of changed files are the implementer's to show with `git diff -U0` filtering; the added lines must have none. |
| 15 | `git status --porcelain -- migrations db docs; echo "n=$(git status --porcelain -- migrations db docs \| wc -l)"` | `n=0` (no migration, no schema change, no screenshot written into docs) |
| 16 | `grep -rn "member_number\|memberNumber\|display_name\|memberDisplayName\|raw_mail\|\"id\"" apps/web/app/api/v1/loyalty/memberships/\[id\]/observations/route.ts; echo "grep-exit=$?"` | `grep-exit=1` (the route file neither selects nor emits any of these; the store function is covered by I2's exact key-set check). Here `\|` is basic-regex alternation and is typed as is. |

### Named test cases
Contract tests, `packages/contracts/loyalty.test.ts`:
- **T42i15-C1.** A valid history parses. A reading object with an extra key (`id`, `recordedAt`, `memberNumber`) is refused (strict object).
- **T42i15-C2.** A top-level extra key is refused. `truncated` is required (an object without it is refused).
- **T42i15-C3.** `balance` accepts `"0"` and `"0.00"`. `unit`, `source` and `asOf` reject values outside their enums and a non-calendar date such as `2001-02-30`.
- **T42i15-C4.** `LOYALTY_OBSERVATION_HISTORY_CAP` equals `400`.

Pure tests, `apps/web/lib/domain/loyaltyHistory.test.ts` (the pure functions for chart data, change and labels):
- **T42i15-U1 (labels).** The four sources map to Email, Manual, Screenshot, Import; a value outside the map maps to Other.
- **T42i15-U2 (change).** Two readings in the same whole unit give `+N`/`-N`; an equal pair gives the unsigned zero; `usd` `1.00` to `2.50` gives `+$1.50` (exact, no float artifact; a pair such as `0.10` to `0.30` gives `+$0.20`, not `0.19999…`); a first reading, and a reading after a different-unit reading, give "—".
- **T42i15-U3 (chart set).** With readings in `miles`, `miles`, `points` where the last is current, the charted set is the `points` reading only and the "listed below, not charted" note is flagged; with a single unit the note is not flagged.
- **T42i15-U4 (table order).** Newest first is the exact reverse of the payload order, including two readings on the same date, where the later in payload order comes first.
- **T42i15-U5 (large and zero values).** A balance string of 20 digits keeps all its digits in the change and the display (no `1e+20`, no rounding); `"0"` is listed and plotted, not dropped.

UI source tests, `apps/web/lib/loyaltyHistoryUi.test.ts` (source scans in the style of `loyaltyBalancesUi.test.ts`, the phone and desktop behaviour being proved live by #13):
- **T42i15-UI1.** `LoyaltyMembershipLine.tsx` renders the history control in a `data-cell="history"` cell on every row (not behind the `certs` or `marked` conditions) with the label prefix `Balance history:`.
- **T42i15-UI2.** The chart source uses a step line (`stepAfter`), `ResponsiveContainer width="100%"` with a numeric height, a numeric (time-proportional) x-axis, and imports colours from `@/lib/chartColors`.
- **T42i15-UI3.** The dialog source uses `showModal()`, closes on backdrop click, returns focus to the icon, and contains no `fetch(` at module top-level or on render, only inside the open handler (it does not fetch on page load).
- **T42i15-UI4.** The `/travel` page source does not read observation history: no call to the history store function in `app/travel/page.tsx` (page load carries no history).

Integration tests, `apps/web/app/api/v1/loyalty/loyaltyHistory.test.ts` (route handler called directly with a `NextRequest`, real store, the scratch DB, in the style of `loyaltyDelete.test.ts`; every row seeded raw by the test, with `ZQ42I15` names and cleanup of its own rows in foreign-key order):
- **T42i15-I1 (order, and arrival never wins).** Seed one membership with readings inserted in a scrambled arrival order, including: an OLDER as-of arriving LAST (highest id), and two readings on the SAME as-of whose `recorded_at` values are set explicitly in the opposite order of their ids' insertion, plus two with identical `as_of` and `recorded_at` differing only by id. The `asOf` sequence is non-decreasing. Same-day pairs follow `recorded_at` then `id`. The last element equals the `balance`, `unit`, `asOf` and `source` of that membership's current reading on the Balances view (`loadOverview`).
- **T42i15-I2 (payload shape and privacy).** The response is exactly `{ ok: true, data: { membershipId, readings, truncated } }`. Every reading has exactly the key set `asOf, balance, unit, source`. It parses with `LoyaltyObservationHistoryResponseSchema`. The serialised body contains neither the seeded member number string, nor the member's display name, nor any `recorded_at` timestamp text, nor the digit-and-hyphen shape of an observation id key.
- **T42i15-I3 (cap).** A membership seeded with 401 readings (`DATE '2001-01-01' + n`, small whole balances derived from `n mod 90`) returns 400 readings with `truncated: true`; the oldest of the 401 is absent; the newest is present and last. A membership with exactly 400 returns 400 with `truncated: false`.
- **T42i15-I4 (empty).** A membership with no readings: 200, `readings: []`, `truncated: false`.
- **T42i15-I5 (refusals).** No credential: 401. A read-scope bearer token: 200 with the same body as the owner's. Malformed ids `abc`, `0`, `-1`, `01`, `1.5`: 400 `INVALID_INPUT`. A well-formed id with no row (`2**30`): 404 `NOT_FOUND`. None of these refusals contains a seeded member number.
- **T42i15-I6 (decimal text, units, sources).** A `usd` membership returns balances with exactly two decimals (`"4.00"`, `"2.50"`); a `points` membership returns digits only; `"0"` and `"0.00"` are present, not dropped; one reading of each source (`typed`, `email`, `screenshot`, `import`) returns its own source value unchanged.
- **T42i15-I7 (isolation).** Two memberships of the same program and person each hold readings; each response contains only its own membership's readings (an `EXISTS`-style filter, not a join that repeats rows): counts equal the seeded counts exactly. A membership that also has stays, segments, instruments and inbox reads does not have its readings multiplied.
- **T42i15-I8 (read-only).** After every call above, `loyalty_observations` for the suite's memberships is byte-identical (`row_to_json` snapshot) to before the call; a `PATCH`, `PUT` and `DELETE` export does not exist on the route module (only `GET` and `POST`).
- **T42i15-I9 (POST unchanged).** `POST` with a typed reading still answers 201 with the refreshed membership view, and the new reading then appears last in a following `GET` when its as-of is newest, and in its correct middle position when it is older (the older-as-of case).

HTTP step H25 in `apps/web/scripts/gifts-surface-check.mjs`, probes (each prints one `H25 PASS …` line):
1. Owner `GET` on a seeded membership returns 200 with the exact key set and ordered readings.
2. The second user (a peer, and the gift recipient in the scenario) gets the same 200 body, and the body does not contain the scenario's canary string.
3. A read-scope bearer token gets 200.
4. No credential gets 401, a malformed id 400, an unknown id 404.
5. `/travel` still renders 200 for both users and its HTML contains the `Balance history:` label for each seeded membership.

## Negative controls
| # | Rule | Input that must be rejected/excluded | Asserted by |
|---|---|---|---|
| 1 | Order is by as-of date, never by arrival | An older-as-of reading inserted LAST (highest id) must not be the last element | #7 I1 |
| 2 | Same-day tie is `recorded_at` then `id` | Two readings on one date inserted so that insertion order, `recorded_at` order and id order disagree; and two equal in date and `recorded_at` differing only by id | #7 I1 |
| 3 | The history's last element is the current reading | A history whose last element differs from the Balances row's balance, unit, as-of or source | #7 I1 (compares to `loadOverview`) |
| 4 | Cap is the 400 newest | The 401st-oldest reading must be absent, with `truncated: true`; 400 exactly must give `truncated: false` | #7 I3 |
| 5 | Only four fields per reading | A reading carrying `id`, `recordedAt`, member number, member name or mail content | #7 I2, #4 C1, #16 |
| 6 | Member number never in the payload or in a refusal | The seeded member-number string anywhere in a 200 or an error body | #7 I2, I5 |
| 7 | Unknown id is 404, malformed id is 400, not an empty 200 | `2**30` returns 404; `01`, `1.5`, `abc` return 400 | #7 I5 |
| 8 | Unauthenticated callers are refused | A request with no credential returns 401 and no readings | #7 I5, #10 H25 |
| 9 | The chart never mixes units | A `points` reading must not be plotted on the `miles` current unit's chart (and the reverse) | #5 U3, #13 (b) |
| 10 | Change is never computed across units | A reading preceded by a different-unit reading shows "—", not a difference | #5 U2, #13 |
| 11 | Change is exact decimal arithmetic | `0.10 → 0.30` must read `+$0.20`; a 20-digit balance must keep every digit | #5 U2, U5 |
| 12 | A zero balance is a reading | `"0"` and `"0.00"` must be listed and plotted, not dropped, not "—" | #5 U5, #7 I6 |
| 13 | No readings means no chart | The empty dialog must contain no `svg.recharts-surface` and must say "No balance readings yet." | #13 (e) |
| 14 | The source word is always present, unknown becomes Other | A value outside the four never renders blank or raw | #5 U1 |
| 15 | No JOIN multiplication | A membership with stays, segments and inbox reads must return exactly its own reading count | #7 I7 |
| 16 | The route is read-only | No `PATCH`, `PUT` or `DELETE` export, and no row changes after any `GET` | #7 I8 |
| 17 | The page load carries no history | `app/travel/page.tsx` must not call the history function | #5 UI4 |
| 18 | The gift surface is registered, not exempted | The registry stays exactly the 11 loyalty route files; an extra or missing file fails | #9 |
| 19 | No money-looking figure in tracked files | A comma-grouped number or `$<digit>` in an added line | #14 |
| 20 | No sideways scroll on phone | `dialog.scrollWidth > clientWidth` at 390 px must fail the harness | #13 (a) |

## Evidence required
- **EVIDENCE.md** in the task directory, containing:
  - the exact commands and exit codes of #1 to #16;
  - the path of the scratch screenshot harness;
  - both PNG paths (desktop and phone), viewed by the orchestrator;
  - the `h.txt` H25 lines;
  - the final `Test Files` and `Tests` counts of #6, #7 and #8.
- **Mutation log.** For each mutation below the implementer applies it, shows the named test failing, and reverts it. A mutation that no test catches is a G2 failure.
  - M1: sort descending in the store query. Killed by I1.
  - M2: drop the `recorded_at` tie-break (leave `id` only). Killed by I1.
  - M3: sort by `id` only. Killed by I1.
  - M4: raise the cap to 401 or return the 400 OLDEST. Killed by I3.
  - M5: emit the reading `id` in the payload. Killed by I2 and C1.
  - M6: change the change computation to use a JS `number`. Killed by U2 and U5.
  - M7: compute change across units. Killed by U2.
  - M8: swap the Email and Manual labels. Killed by U1.
  - M9: chart all units together. Killed by U3.
  - M10: `LEFT JOIN` stays in the history query. Killed by I7.
  - M11: remove the 404 for an unknown id (return an empty 200). Killed by I5.
  - M12: hide the icon when a membership has no readings. Killed by UI1.
  - M13: fetch the history on page load. Killed by UI3 and UI4.
- **Screenshots** (desktop and phone) of the dialog with the multi-unit, all-four-sources fixture, and of the empty-readings dialog.

## Failure modes to test
- **Ordering.** A "last row wins" or `ORDER BY id` shortcut puts a later-recorded older reading last, so the table's newest row disagrees with the Balances row (I1 and M2, M3). Descending sort in SQL with ascending in the component, or the reverse, giving an inverted chart.
- **Tie-break on the same day.** Two same-day readings drawn in arbitrary order, so the step line's final level at that date is wrong and the "change" column flips sign between page loads.
- **Cap off by one.** `LIMIT 400` with `truncated` computed as `count >= 400`, which flags exactly 400 as truncated (I3). Returning the oldest 400 rather than the newest, so the current reading vanishes.
- **Sign inversion in the change.** Previous minus current instead of current minus previous. In this domain both are unsigned balances, so the sign convention is in the spec: current minus previous, `+` for a gain.
- **Float artifacts.** `0.1 + 0.2` style errors in the `usd` change; `Number("12345678901234567890")` rounding; `toFixed` on text. `1e+21` appearing in the table.
- **Null versus zero.** A zero balance rendered as "—" or dropped from the chart as falsy (`if (!balance)`); the first row's change rendered as `0` instead of "—"; a cross-unit change rendered as a number.
- **Mixed units.** Chart y-axis spanning points and miles; change computed against the nearest SAME-unit reading far back instead of the immediate predecessor (this spec says immediate predecessor, with "—" if its unit differs).
- **Empty and single.** `readings: []` crashing the chart with `Math.min()` of an empty list (`Infinity`); a single reading drawing an invisible dot on a collapsed axis; the time scale with one date giving a zero-width domain; two readings on the same date giving a zero-width domain.
- **Time axis.** Dates parsed with `new Date('YYYY-MM-DD')` (UTC) and formatted in a local time zone, which moves a label by one day at the edges. Evenly spaced categories silently replacing the time-proportional axis.
- **Join multiplication.** Reading the history through a join to stays, segments or instruments that repeats rows (I7); an `EXISTS` is the right shape for any membership check.
- **Leaks.** The reading `id`, `recorded_at`, member number, member name or the program's alias list slipping into the payload; a 404 or 400 body echoing the id back with extra data; the member number in a log line.
- **Dialog state.** A stale history shown after a new reading is added on the same page (D10: refetch on every open); the previous membership's chart flashing in a reused dialog; Escape or backdrop not closing it; focus not returning to the icon; two dialogs open at once.
- **Layout.** The extra icon cell pushing the desktop row to two lines at 1470 px or the phone row to a sideways scroll; the Member, Tier or Findings cells losing the columns they had (P8-42i7); the icon appearing only on some rows; its column header or grid track missing so cells shift.
- **Phone.** The table wider than the dialog at 390 px; the chart wider than the dialog; the tooltip clipped by the dialog edge; a font size under 16 px does not matter here as there is no input.
- **Gift surface.** A new route file forgotten in the registry (W4 fails), or the registry class changed so the pinned `numeric-only` test fails; the H25 count pin not updated.
- **Auth.** `GET` accidentally restricted to `browser` sessions (as the member-number route is) so a read-scope token gets 403, or opened to an unauthenticated caller.
- **Cap and performance.** An unbounded history read for a membership with a very long series; each Balances row issuing a history fetch on render.

## Rollback
No migration and no data change, so there is nothing to restore. Revert the commit: the `GET` export leaves the route file, the contract additions leave `packages/contracts/loyalty.ts` and its test, the dialog, chart component, domain helper and icon cell leave `/travel`, H25 leaves the gift script, and the `loyalty.test.ts` pin returns to `OK H1-H24`. The `POST` route, the registry and `LOYALTY_ROUTE_FILES` were never changed. Drop the scratch DB with `dropdb --if-exists b8_p42i15_throwaway` and delete the scratch screenshot harness.

## Amendments
- **A0.1 (G0).** Inside table cells `\|` is the Markdown escape of `|`; type `|` in the shell (except #16, basic regex).
- **A1.1 (G1).** Acceptance #2 fails on HEAD too: `packages/contracts` alone lacks Node types for its test files (9 `error TS` lines, all in `*.test.ts`). New expectation for #2: `(cd packages/contracts && npx tsc --noEmit --incremental false 2>&1 | grep "error TS" | grep -v "\.test\.ts" | wc -l)` → `0`. Acceptance #1 (apps/web, which compiles the contracts it imports) stays `exit=0`.
- **A1.2 (G1).** The API envelope is `{ success, data }` (the contracts' `apiResponseSchema`), not `{ ok, data }`. T42i15-I2 asserts `{ success: true, data: { membershipId, readings, truncated } }`.
- **A1.3 (G1).** The reading schema also refuses a balance not canonical for its unit (as `LoyaltyMembershipSchema` does), and `readings` has `.max(400)`. Contract test pin T42a-U7 (response-schema count) is now 20.
- **A2.1 (G2).** Ordering is done in JS with the shared `compareDatedObservations` over the membership's rows read by `observationsOf`, not by SQL `ORDER BY`: the existing guard T42a-U4 (`secondReducerProblems`) forbids a second "newest" definition in loyalty SQL. The DB read is the whole series; the answer is capped at 400. M1–M3 apply to the `.sort` call.
- **A2.2 (G2).** #2 also excludes the untracked iCloud conflict copies `packages/contracts/* 2.ts` (gitignored, not this task's): `... | grep -v "\.test\.ts" | grep -v " 2\.ts" | wc -l` → `0`.
- **A2.3 (G2).** #14 is judged on ADDED lines (`git diff -U0 HEAD` plus new files); SQL positional placeholders (`$1`, `$2`, …) are not figures. Expected: no other match.
