# PL7-park-marks-state — evidence (G2, implementer)

Run 2027-01-01 from the repo root on the working tree over HEAD `70f09fc`. Not committed. `packages/contracts/travel.ts`
is the guardian's frozen G1 edit and was not touched by the implementer.

## Files written by the implementer
- `packages/contracts/travelParkStates.test.ts` (new): PL7-C1 to PL7-C13, PL7-C15, PL7-C16, PL7-B1, plus a catalog check that
  reads back the `states` of every park the cases name.
- `apps/web/lib/travel/parkStateMap.test.ts` (new): PL7-C14.
- `packages/contracts/travel.test.ts`: the one listed assertion (see "Edited existing assertions").
- `plan/tasks/PL7-park-marks-state/EVIDENCE.md` (this file).

## PL7-B1 baseline (HEAD value vs working tree)
HEAD's `travel.ts` was read from a throwaway `git worktree add --detach <scratchpad>/wt-head HEAD` outside the repo (its
`node_modules` a symlink to the main tree's), the fixture was run through its `deriveTravelMap` with `npx tsx`, and the same
fixture was run through the working tree's `travel.ts`. The worktree was removed afterwards (`git worktree list` shows the main
tree only). The test pins the HEAD value's sha256 and length; it was never recomputed from the new code.

| Source | `JSON.stringify` sha256 | length (UTF-16 units) |
|---|---|---|
| HEAD `70f09fc` `travel.ts` | `f79cde5ef1c9a377d32a9a12eb2d19ac567d1002fcddd86b8eeb7d74e8627103` | 2565 |
| working tree `travel.ts` | `f79cde5ef1c9a377d32a9a12eb2d19ac567d1002fcddd86b8eeb7d74e8627103` | 2565 |

`cmp` of the two outputs: identical. The full HEAD JSON text (fabricated members and items only):

```json
{"members":[{"id":1,"pinColor":"blue","counts":{"countries":2,"states":2,"parks":3,"territories":1,"cities":0}},{"id":2,"pinColor":"orange","counts":{"countries":1,"states":1,"parks":3,"territories":0,"cities":2}}],"facts":[{"memberId":1,"kind":"country","code":"FR","status":"visited","itemId":15,"label":null},{"memberId":1,"kind":"country","code":"IT","status":"planned","itemId":17,"label":"Jun 8 – Jun 14, 2099"},{"memberId":1,"kind":"country","code":"JP","status":"visited","itemId":13,"label":"May 1 – May 9, 2019"},{"memberId":1,"kind":"state","code":"NV","status":"visited","itemId":16,"label":"Jun 8 – Jun 14, 2099"},{"memberId":1,"kind":"state","code":"TX","status":"visited","itemId":13,"label":"May 1 – May 9, 2019"},{"memberId":1,"kind":"park","code":"deva","status":"visited","itemId":11,"label":"May 1 – May 9, 2019"},{"memberId":1,"kind":"park","code":"grsm","status":"visited","itemId":11,"label":"May 1 – May 9, 2019"},{"memberId":1,"kind":"park","code":"grsm","status":"planned","itemId":17,"label":"Jun 8 – Jun 14, 2099"},{"memberId":1,"kind":"park","code":"npsa","status":"planned","itemId":12,"label":"Jun 8 – Jun 14, 2099"},{"memberId":1,"kind":"park","code":"viis","status":"planned","itemId":12,"label":"Jun 8 – Jun 14, 2099"},{"memberId":1,"kind":"park","code":"yell","status":"visited","itemId":11,"label":"3 May 2019"},{"memberId":1,"kind":"park","code":"yell","status":"planned","itemId":17,"label":"Jun 8 – Jun 14, 2099"},{"memberId":1,"kind":"territory","code":"GU","status":"visited","itemId":13,"label":"May 1 – May 9, 2019"},{"memberId":2,"kind":"country","code":"FR","status":"visited","itemId":14,"label":"May 1 – May 9, 2019"},{"memberId":2,"kind":"country","code":"IT","status":"planned","itemId":17,"label":"Jun 8 – Jun 14, 2099"},{"memberId":2,"kind":"state","code":"IL","status":"visited","itemId":14,"label":"May 1 – May 9, 2019","pinless":true},{"memberId":2,"kind":"park","code":"deva","status":"visited","itemId":11,"label":"May 1 – May 9, 2019"},{"memberId":2,"kind":"park","code":"grsm","status":"visited","itemId":11,"label":"May 1 – May 9, 2019"},{"memberId":2,"kind":"park","code":"grsm","status":"planned","itemId":17,"label":"Jun 8 – Jun 14, 2099"},{"memberId":2,"kind":"park","code":"yell","status":"visited","itemId":11,"label":"3 May 2019"},{"memberId":2,"kind":"park","code":"yell","status":"planned","itemId":17,"label":"Jun 8 – Jun 14, 2099"}],"cityFacts":[{"memberId":2,"name":"Zqtown","parentKind":"state","code":"IL","lat":41.5,"lon":-87.5,"status":"visited","itemId":14,"label":"May 1 – May 9, 2019"}]}
```

Control that the HEAD copy really was HEAD: the same script over a past `[park romo]` gave only `1:park:romo:visited` from
the HEAD copy and `1:state:CO:visited, 1:park:romo:visited` from the working tree.

Not done: running the new test file itself against HEAD's `travel.ts`. Copying it into the throwaway worktree's
`packages/contracts/` was refused by the scope-guard hook (the path matches the contract surface even outside the repo), and
I did not route around the hook. The HEAD-vs-working-tree table below shows the behaviour C1/C2 assert is absent on HEAD.

## Facts and counts (fabricated: member 1, one item, `today` 2027-03-10; past = May 2019, upcoming = Jun 2099)

Counts columns: countries | states | parks | territories | cities.

HEAD `70f09fc`:

| Item | Facts | C | S | P | T | Ci |
|---|---|---|---|---|---|---|
| past romo | 1:park:romo:visited | 0 | 0 | 1 | 0 | 0 |
| upcoming romo | 1:park:romo:planned | 0 | 0 | 0 | 0 | 0 |
| past yell | 1:park:yell:visited | 0 | 0 | 1 | 0 | 0 |
| past viis | 1:park:viis:visited | 0 | 0 | 1 | 0 | 0 |

Working tree:

| Item | Facts | C | S | P | T | Ci |
|---|---|---|---|---|---|---|
| past romo | 1:state:CO:visited, 1:park:romo:visited | 0 | 1 | 1 | 0 | 0 |
| upcoming romo | 1:state:CO:planned, 1:park:romo:planned | 0 | 0 | 0 | 0 | 0 |
| past yell | 1:park:yell:visited | 0 | 0 | 1 | 0 | 0 |
| past viis | 1:park:viis:visited | 0 | 0 | 1 | 0 | 0 |

No fact in either table carries `pinless`.

## Edited existing assertions
1. `packages/contracts/travel.test.ts`, TV1-C5 "parks count under parks, and a planned place is never counted": expected
   `counts.states` 0 → 1 (`{ countries: 0, states: 1, parks: 2, territories: 0, cities: 0 }`), with a comment. Reason: `zion`
   lies in one catalog state (UT), so by D2 it now marks and counts Utah; `yell` spans several states and marks none. This is
   the one change the spec lists.

No other existing assertion was edited.

## Existing assertion that FAILS and was NOT re-pinned (Q4)
`packages/contracts/tripMode.test.ts` TR1AW-C6 "fares.ts, tripFlights.ts and travel.ts are byte-identical to HEAD" (line
180) runs `git diff --quiet HEAD -- packages/contracts/travel.ts`. It fails for as long as the working tree carries the G1
edit to `travel.ts`, which is this task's declared change. It is a TR1aw scope check written against the working tree
rather than against a fixed commit, so it fails on any uncommitted `travel.ts` change, and it will also fail in the husky
pre-commit `npm test` (the staged tree still differs from HEAD), blocking the commit. After a commit it would pass again.
`tripMode.test.ts` is outside acceptance #6's allowed paths, so I left it untouched; the orchestrator decides (for example
an amendment allowing that test to drop `travel.ts` from its list, or to compare against TR1aw's commit `99ab621`).

## Acceptance commands (verbatim output)

### #1
`(cd apps/web && npx tsc --noEmit --incremental false; echo "exit=$?")`
```
exit=0
```
(A first run failed with `travelParkStates.test.ts(285,47): error TS2345` on `.includes(undefined)` in my C16 test; fixed
to `.some((v) => v === undefined)` and every command below was rerun after the fix.)

### #2
`(cd apps/web && npx vitest run ../../packages/contracts/travelParkStates.test.ts lib/travel/parkStateMap.test.ts; echo "exit=$?")`
```
 Test Files  2 passed (2)
      Tests  40 passed (40)
   Start at  18:41:11
   Duration  235ms (transform 52%, import 41%, tests 5%, worker 2%)

exit=0
```

### #3
`(cd apps/web && npx vitest run ../../packages/contracts/travel.test.ts ../../packages/contracts/travelCities.test.ts ../../packages/contracts/placesTerritories.test.ts ../../packages/contracts/tripPlaceDates.test.ts ../../packages/contracts/tripPlaceRanges.test.ts; echo "exit=$?")`
```
 Test Files  5 passed (5)
      Tests  735 passed (735)
   Start at  18:41:12
   Duration  317ms (transform 48%, import 33%, tests 17%, worker 1%)

exit=0
```

### #4
`(cd apps/web && npx vitest run lib/travel lib/places; echo "exit=$?")`
```
 Test Files  59 passed (59)
      Tests  1395 passed (1395)
   Start at  18:41:16
   Duration  5.03s (import 43%, tests 38%, transform 18%, worker 1%)

exit=0
```
No assertion under `apps/web/lib/travel` or `apps/web/lib/places` was re-pinned.

### #5
`cat packages/contracts/travelParkStates.test.ts apps/web/lib/travel/parkStateMap.test.ts | grep -c "PL7"`
```
27
```

### #6
`git diff --name-only HEAD | grep -v -E '^(packages/contracts/(travel\.ts|travel\.test\.ts|travelParkStates\.test\.ts)|plan/QUEUE\.md|plan/tasks/PL7-park-marks-state/.*|apps/web/lib/(travel|places)/[A-Za-z0-9]+\.test\.ts)$' | wc -l`
```
       0
```
`git status --short` (untracked checked by hand: both new test files and the task folder are allowed):
```
 M packages/contracts/travel.test.ts
 M packages/contracts/travel.ts
?? apps/web/lib/travel/parkStateMap.test.ts
?? packages/contracts/travelParkStates.test.ts
?? plan/tasks/PL7-park-marks-state/
```

### #7
`git diff HEAD --stat -- packages/contracts/placesCatalog.ts packages/contracts/places.ts packages/contracts/trips.ts apps/web/lib/travel/newPlaces.ts apps/web/lib/travel/travelMap.ts apps/web/lib/travelStore.ts migrations db/schema.sql | wc -l`
```
       0
```

### #8
`grep -c "PARKS (PL7" packages/contracts/travel.ts`
```
1
```

### #9
`(cd apps/web && npx vitest run lib/travel/newPlaces.test.ts; echo "exit=$?")` and `git diff --name-only HEAD | grep -c newPlaces`
```
      Tests  50 passed (50)
   Start at  18:41:27
   Duration  244ms (transform 61%, import 32%, tests 6%, worker 1%)

exit=0
0
```

### #10
`(cd apps/web && npx eslint ../../packages/contracts/travel.ts ../../packages/contracts/travelParkStates.test.ts lib/travel/parkStateMap.test.ts; echo "exit=$?")`
```
exit=0
```

## Full hook suite — RED (1 failure, the TR1AW-C6 check above)
`npm test` at the repo root:
```
 ❯ ../../packages/contracts/tripMode.test.ts (81 tests | 1 failed) 150ms
   ❯ TR1AW-C6 no other contract changes (pinned key sets) (5)
     × fares.ts, tripFlights.ts and travel.ts are byte-identical to HEAD 106ms

 FAIL  ../../packages/contracts/tripMode.test.ts > TR1AW-C6 no other contract changes (pinned key sets) > fares.ts, tripFlights.ts and travel.ts are byte-identical to HEAD
AssertionError: packages/contracts/travel.ts: expected [Function] to not throw an error but 'Error: Command failed: git diff --qui…' was thrown

- Expected:
undefined

+ Received:
"Error: Command failed: git diff --quiet HEAD -- packages/contracts/travel.ts"

 Test Files  1 failed | 240 passed (241)
      Tests  1 failed | 5264 passed (5265)
exit=1
```

## Other notes
- No iCloud `* 2.*` copies appeared during the run (checked with `find` against files newer than SPEC.md).
- No money figure in any file written. Members are ids 1 to 3, towns are fabricated (Zqtown, Zqville, Zqkyoto).
