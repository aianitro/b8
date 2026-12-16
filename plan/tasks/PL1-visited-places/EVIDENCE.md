# PL1-visited-places — implementer evidence (G2 input)

Date 2026-12-16. Main tree on `main`, nothing committed. Every acceptance command below was run by
the implementer from `/Users/andreianpilogov/Documents/b8/app`, in one final pass, under `bash`.
Under zsh, #23, #24 and #28 stop with `no matches found: --include=*.ts`, because zsh expands the
unquoted globs. Run those three under bash. The full verbatim transcript is
`/private/tmp/claude-501/s/867663718382/scratchpad/final.txt`, with re-runs in `final2.txt` beside it.
Three outputs were cut short by `tail` in the final pass, so those three commands were re-run with
their full output: #6, #13 and #15.

Names: the table is `place_visits` and the column is `household_members.pin_color`, as in the spec.

## Toolchain

- T6 (no iCloud-evicted files): `0`.
- T9: `npm ls -w @b8/web world-atlas us-atlas topojson-client d3-geo | grep -c "@"` gives `6`.
  The installed versions are d3-geo 3.1.2, topojson-client 3.1.0, us-atlas 3.0.1 and world-atlas
  2.0.2, all ISC.
- T7 harness: `/private/tmp/claude-501/s/867663718382/scratchpad/placesHarness.mjs`, a copy of
  `apps/web/scripts/screenshots.mjs` with these changes:
  - the database is `b8_pl1_throwaway`;
  - the output directory is the scratch `shots/` directory;
  - the pages are the `/places` URLs;
  - the server is `next start` over the #20 build, so the page hydrates without dev-origin settings.

  `git status --porcelain docs/` is empty after the run.

## Acceptance results

| # | Result (verbatim lines) |
|---|---|
| 1 | `exit=0` |
| 2 | `0` |
| 3 | `exit=0`. The only message printed is Next's long-standing notice: "Pages directory cannot be found …". |
| 4 | `Test Files  1 passed (1)` / `Tests  36 passed (36)` / `exit=0` |
| 5 | `Test Files  2 passed (2)` / `Tests  20 passed (20)` / `exit=0` (13 PL1-U and 7 PL1-UI tests) |
| 6 | `buildPlacesMap: both geometry files match a fresh generation (world 180 outlines, US 51; projection agreement 4.0e-13)` / `exit=0` |
| 6b | A4: `--verify` lists exactly the 13 accepted points (DK GD LR MH NR SB TO TV VA, npsa bisc jeff isro). It then prints `country: 195 checked, 186 inside` / `state: 51 checked, 51 inside` / `park: 63 checked, 59 inside` / `buildPlacesMap: verify OK, 13 accepted points outside their outline, none unexpected` / `exit=0`. Any other point outside, or an accepted point found inside, exits 1. |
| 7 | `1`, … `INSERT INTO "public"."pgmigrations" (name, run_on) VALUES ('1794100000000_places', NOW());` / `Migrations complete!` / `exit=0` |
| 8 | `1\|1` |
| 9 | `blue,orange,green` / `exit=0` |
| 10 | `UPDATE 1` / `INSERT 0 1` / `blue` / `exit=0` |
| 11 | five lines of `exit=1`, run before #12 (A2) |
| 12 | `first=0` / `dup=1` / `DELETE 1` / `0` |
| 13 | `0\|0` / `exit=0` |
| 14 | `Test Files  1 passed (1)` / `Tests  14 passed (14)` / `exit=0` (PL1-I1 to I14; I13 is also enforced after every test by an `afterEach`) |
| 15 | `Test Files  65 passed (65)` / `Tests  567 passed (567)` / `exit=0` |
| 16 | `Test Files  158 passed (158)` / `Tests  1762 passed (1762)` / `exit=0`. See the note on the baseline below. |
| 17 | `Test Files  2 passed (2)` / `Tests  20 passed (20)` / `exit=0` |
| 18 | `exit=0`, and the last line of `h.txt` is `OK H1-H27`. H1 reads `25 page.tsx files on disk, all 25 classified (9 text-bearing)`. |
| 19 | `exit=0` |
| 20 | `exit=0`. The route list includes `ƒ /places`, `ƒ /api/v1/places`, `ƒ /api/v1/places/members/[id]` and `ƒ /api/v1/places/visits/[memberId]/[kind]/[code]`. |
| 21 | `PLACES OK desktop` / `PLACES OK phone` / `exit=0`, with every check line `ok` (transcript in `final.txt`). See deviation D2. |
| 22 | nothing printed, `grep-exit=1` |
| 23 | `grep-exit=1` |
| 24 | `grep-exit=1` |
| 25 | `bad=0 dev=4`. The `+` lines of the package.json diff are the four packages, all inside `devDependencies`. The `vitest` line appears only because a trailing comma moved. |
| 26 | `167108 total` (world 77375, US 66128, catalog 23605); gzip: world `25753`, US `21058` |
| 27 | counts `2 3 2 4 10 1 1 7`, every one at least 1 |
| 28 | `0`, then `grep-exit=1` |

**Note on #16's baseline.** This run collects 158 test files. Three of them are new to this task:
`packages/contracts/places.test.ts`, `lib/places/placesMap.test.ts` and `lib/placesUi.test.ts`.
So the baseline before PL1 is 155 files. The baseline was derived this way, not re-measured on a
clean tree. The known `yearEndMoves.test.ts` failure on the 1st of a month did not apply, because
the run was on the 16th.

## Sample computed output (fabricated)

`GET /places` for the PL1-I4 seed. The data is the same as `loadPlaces()` returns, run against the
scratch database with members ZQPL1 Alice, Bob and Cleo:

```
members: [{"id":231,"displayName":"ZQPL1 Alice","pinColor":"blue","counts":{"countries":2,"states":1,"parks":1}},
          {"id":232,"displayName":"ZQPL1 Bob","pinColor":"orange","counts":{"countries":1,"states":2,"parks":2}},
          {"id":233,"displayName":"ZQPL1 Cleo","pinColor":"green","counts":{"countries":0,"states":0,"parks":0}}]
visits:  231 country DE, 231 country FR, 231 state CA, 231 park yell,
         232 country FR, 232 state CA, 232 state NY, 232 park yell, 232 park yose   (all year null)
```

Layout offsets at one place, world view (step = diameter 11 + gap 1.5):
`k=1 [0]`, `k=2 [-6.25, 6.25]`, `k=3 [-12.5, 0, 12.5]`. These were computed with the ids passed in
descending order and came back ordered by id ascending.

## Migration log

All of these come from the final pass above:

- #7: `up` on an empty scratch database.
- #9: down, insert three members, up, giving `blue,orange,green`.
- #10: gives `blue`.
- #11: five refusals, each exiting 1.
- #12: `first=0`, `dup=1`, cascade `0`.
- #13: down gives `0|0`, then up gives exit 0.

## Mutation log

Each mutation was applied to one file (or to the scratch database), its named command was run, and
the file was restored from a byte copy. Runner: `scratchpad/mutate.py`. Output:
`scratchpad/mutations.txt` and `mutations-db.txt`.

| M | Mutation | Killed by | Decisive line |
|---|---|---|---|
| M1 | catalog filter replaced by TRUE | I5 | `× PL1-I5 …` (I4 seeds no orphan, so it passes under M1) |
| M2 | lat/lon swapped in `anchorOf` | U2 (×3) | `expected [ 'AL', 'AK', 'AZ', … ] to deeply equal []` |
| M3 | row not sorted by id | U4 (×2) | `expected [ 3, 1, 2 ] to deeply equal [ 1, 2, 3 ]` |
| M4 | unique key dropped in the scratch database | I2, I10 | `there is no unique or exclusion constraint matching the ON CONFLICT specification`; `expected 'stored' to be '23505'` |
| M5 | `PUT {year: null}` deletes the row | I2 | `expected +0 to be 1` |
| M6 | colour held by another member allowed | I8 | `expected 200 to be 400` |
| M7 | backfill everyone `blue` | NOT RUN | The scope hook blocks even a scratch copy of `migrations/` ("shell write to the contract surface"). #9 (`blue,orange,green`) is the standing kill. |
| M8 | `PR` in States / a 64th park / `muwo` | NOT RUN | `packages/contracts/**` is hook-protected. C1 and C2 pass on the frozen catalog. |
| M9 | counts through a self-join, no DISTINCT | I4 | `expected [ …(3) ] to deeply equal [ …(3) ]` |
| M10 | PATCH authorised as if it were a GET | I12 | `expected 200 to be 403` |
| M11 | ceiling raised to next year | I7 | `expected 200 to be 400` (I6's 2099 case still refuses, so I6 passes) |
| M12 | `import { geoPath } from 'd3-geo'` in PlacesMap | #24 | `grep-exit=0` |
| M13 | far parks drawn at a fallback point | U2, U4 | `expected [ 10, 572 ] to be null` |
| M14 | search field without `text-base` | UI3 | `expected [ Array(1) ] to deeply equal []` |
| M15 | untick with a year deletes without confirming | UI5 | `expected … to contain 'if (year !== null) return setConfirmi…'` |
| M16 | member trigger dropped in the scratch database (the migration file is hook-protected) | whole places suite | `null value in column "pin_color" … violates not-null constraint`, `Tests 14 skipped` |
| M17 | one path in `mapUs.ts` hand-edited | #6 | `lib/places/mapUs.ts differ from a fresh generation` / `exit=1` |
| M18 | unsorted catalog | NOT RUN | Same reason as M8. C4 passes on the frozen catalog. |

## Screenshots (PNG, full size, in `scratchpad/shots/`)

- `desktop-world.png`: width 1440. World view, member strip, list header.
- `phone-world.png`: width 390.
- `desktop-us.png` and `phone-us.png`: US view.
- `desktop-list-ticked.png`: the Countries list with member 3's AU ticked, year 2010.
- `desktop-member-strip.png`: after member 2 was recoloured violet.

The implementer shrank and viewed `desktop-world` and `phone-world` (`sips -Z 900`, saved as
`*-s.png`). The page uses the gray palette of `/trips`, which is the file family it sits beside.
The app's segmented URL tabs are used for World/US and the buckets.

## Coordinate verification

The method, sources, versions, results and adopted corrections are in
`apps/web/lib/places/SOURCES.md`. In summary:

- 309 points checked.
- 11 corrected at the G1 return.
- 13 accepted outside their outline (A3, A4).
- 63 of 63 parks inside their NPS unit boundary.
- PL1-U2 passes with an empty exemption list.

## Deviations

- **D1. Vanuatu takes the 1:50m outline as well**, beyond A3's 29 countries. The 1:110m outline has
  only Espiritu Santo and Malekula, so the correct Port Vila point fell outside the drawn outline's
  box and failed PL1-U2. PL1-U2's exemption list is meant for antimeridian cases, so VU could not
  go there. The generator names VU in `FIFTY_M_INSTEAD` with the reason; SOURCES.md records it.
- **D2. The SPEC HARNESS figures contradict their own seed.** All three members visited FR, and
  member 3 also visited JP. The spec then expects:
  - member 3 to read "1 of 195 countries", but FR plus JP is 2;
  - "exactly 5 pins" for FR x3 plus JP x1, which is 4;
  - "2 of 195" after AU, which is 3.

  The harness asserts the figures the seed implies (2, 4 and 3). Those still prove the orphan rule:
  ZZ counted would read 3, and ZZ drawn would add a pin. Please amend the spec.
- **D3. One responsive structure instead of a table plus cards.** The rows are ARIA
  `table`/`row`/`cell` elements laid out as aligned columns from `sm` up and as cards below it. A
  separate `<table>` and a separate card list would put every place in the DOM twice, and the
  harness counts exactly 195 `[data-place-row]`.
- **D4. `lib/places/d3-geo.d.ts`.** d3-geo ships no types, and `@types/d3-geo` would be a fifth new
  devDependency. The declaration types only the two projections that PL1-U2 compares against.
- **D5. Catalog header note for the guardian, not edited by me.** The header of `placesCatalog.ts`
  says "Natural Earth 1:10m (v5.1.1 via world-atlas …)". world-atlas 2.0.2 redistributes Natural
  Earth 4.1.0. SOURCES.md has the correct version.

## Not done

- M7, M8 and M18 were not run: the hook blocks writes to the contract surface, as explained in the
  mutation log.
- The phone screenshots were not checked on a real iPhone.

## A6 (owner option C) — REVIEW-1 N2, N3 and #30; bigger pins; map first with member chips

Date 2026-12-16. Changes are inside apps/web only. Contracts, migrations and schema are untouched.

### What changed

- **N2.** `app/places/page.tsx`: when the page fails to load, it now writes one JSON line with
  `console.error` (scope `places`). The line carries only the error's class and Postgres `code`.
  It never carries the message, which could quote a stored value, and never a member's name. The
  page tier uses no `createLogger`, so it writes `console.error` directly, in the shape that
  `lib/logger.ts` emits.
- **N3.** In `components/PlacesVisitCell.tsx` (and the colour chip), `router.refresh()` now runs
  inside `useTransition`, and `busy = saving || refreshing` disables the control until the refresh
  lands.
- **#30.** A synchronous `inFlight` ref guards `send` and `saveYear`, so a blur that follows Enter
  sends nothing.
- **Bigger pins.**
  - Pins are now HTML laid over the SVG outlines: 16 × 16 CSS px at every width, a 2 px white ring,
    and the initial at 10 px. Circles mark countries and states; 3 px-rounded squares mark parks.
  - Each place is one flex row positioned at its anchor as a percentage of the map box. CSS
    `clamp()` keeps the whole row inside the map.
  - The pins in a row sit 22 px apart, centre to centre, so the rings never touch.
  - `role="img"`, `aria-label` and `data-map` moved to the box that holds both layers.
  - The one inline style the page uses is the row position (data) plus the pin colours from the
    contracts palette.
- **Map first, member chips.**
  - The order is now: title, World/US switch, map, member chips, bucket tabs, list, at every width.
  - Each chip shows the pin (colour and initial), the name, and the short counts "2 · 1 · 0". The
    full "2 of 195 countries · 1 of 51 states · 0 of 63 parks" is an sr-only span, which carries
    `data-counts`.
  - The colour is changed through a transparent native select covering the whole chip. It keeps
    `text-base sm:text-sm` and is 44 px tall on a phone. Options another member holds stay disabled.
  - A legend line explains the order of the three counts.
- **Tests updated, not weakened.**
  - PL1-U4 checks the row offsets and the clamp position: Tonga with 8 members is clamped
    `calc(100% - 90px)`.
  - PL1-UI6 checks the pin span, its data-fill against the palette hex, `h-4 w-4` and
    `ring-2 ring-white`, the initial, and the row positions.
  - PL1-UI2 checks the N2 log (no names, no `.message`) and the page order.
  - PL1-UI5 checks the transition, the busy flag and both guards.

### New harness checks (scratch `placesHarness.mjs`), all `ok`

```
ok   (A6) desktop order is map, chips, tabs; map bottom 602 within the first screen (900); chips on 1 line(s)
ok   (A6) desktop every pin renders 16x16 px with a white ring
ok   (A6) phone order is map, chips, tabs; map bottom 389 within the first screen (844); chips on 2 line(s)
ok   (A6) phone colour picker target 44px is at least 44px
ok   (A6) phone every pin renders 16x16 px with a white ring
ok   (REVIEW #30) Enter then blur sends exactly one PUT (1) and stores 2012
ok   (REVIEW N3) the tick stays disabled until the refreshed pin lands: 5 frames sampled, 0 stale
```

How the harness measures these:

- (c) now reads each pin's rendered box. The three FR pins must be left to right in id order,
  equally spaced, with at least 4 px between neighbouring pins (rings included). The CA pins on the
  US map are checked the same way.
- The fill is checked twice: the computed `background-color` must equal the palette hex, and so
  must `data-fill`.
- The #30 count comes from the CDP network capture.

### Re-run of the affected acceptance commands (transcript `scratchpad/final-a6.txt`)

| # | Result |
|---|---|
| 1 | `exit=0` |
| 2 | `0` |
| 3 | `exit=0` |
| 4 | 36/36, `exit=0` |
| 5 | `Test Files  2 passed (2)` / `Tests  20 passed (20)` / `exit=0` |
| 14 | 14/14, `exit=0` |
| 16 | `Test Files  158 passed (158)` / `Tests  1762 passed (1762)` / `exit=0` |
| 17 | 20/20, `exit=0` |
| 18 | `exit=0`, `OK H1-H27` |
| 19 | `exit=0` |
| 20 | `exit=0` |
| 21 | `PLACES OK desktop` / `PLACES OK phone` / `exit=0` |
| 22 | `grep-exit=1` |
| 23 | `grep-exit=1` |
| 24 | `grep-exit=1` |
| 25 | `bad=0 dev=4` |
| 26 | `167108 total`, gzip `25753` / `21058` (unchanged) |
| 28 | `grep-exit=1` |

Mutations re-run after the change: M2, M3, M13 and M15 are still killed (3, 2, 2 and 1 failing
tests).

### Screenshots (full size, then shrunk with `sips -Z 900`)

- `/private/tmp/claude-501/s/867663718382/scratchpad/shots/desktop-world.png` (1440) and `desktop-world-s.png`
- `/private/tmp/claude-501/s/867663718382/scratchpad/shots/phone-world.png` (390) and `phone-world-s.png`
- `/private/tmp/claude-501/s/867663718382/scratchpad/shots/desktop-us.png` (1440) and `desktop-us-s.png`
- `/private/tmp/claude-501/s/867663718382/scratchpad/shots/phone-us.png` (390) and `phone-us-s.png`

The implementer viewed `phone-world-s.png` and `desktop-us-s.png`. On the US map, the California and
Yosemite rows sit close together and overlap each other. Each row stays grouped, as the owner
accepted.

### Notes

- The pin colours and row positions are inline styles. They are data-driven values with no
  Tailwind class, and the palette hexes come from the contracts module.
- "Saving…" on a chip is sr-only text, with the pin dimmed while it shows, so the chip stays
  compact.
