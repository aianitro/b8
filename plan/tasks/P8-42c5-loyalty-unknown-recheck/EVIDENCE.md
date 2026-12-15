# P8-42c5 — evidence (implementer, 2026-12-15)

Run from the repo root on `main` (HEAD `af63e45`), working tree uncommitted. `$U` is
`postgresql://localhost/b8_p42c5_throwaway` (T1). Every command below was run plainly (not through
`rtk`); the outputs are verbatim, trimmed only of blank lines and Node's two `ExperimentalWarning`
lines about Web Crypto, which every vitest run here prints.

## Files changed

| File | Change |
|---|---|
| `apps/web/lib/loyaltyStore.ts` | +63 / −4. New helper `releaseUnknownSenders(client, rule, domains)`; `patchMember` and `patchProgram` read the stored list before the replace, and after the INSERT delete the unknown-senders rows a newly added entry explains; both log lines gain `released`. Header section and both JSDoc comments extended. |
| `apps/web/app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts` | new, 532 lines, tests `T42c5-R1` to `T42c5-R9`. Harness copied from `loyaltyInbox.test.ts` (unchanged). |

No other file is touched by this task (`plan/QUEUE.md` was already modified by the orchestrator before
dispatch). `AGENTS.md` did not reappear dirty.

## Design notes for the reviewer

- "Newly added" is the submitted, normalised list minus what `SELECT … WHERE member_id/program_id = $1`
  returned inside the transaction before the DELETE of the replace ran.
- The release DELETE runs after the replace's INSERT, so a 409 (`ADDRESS_TAKEN`, `DOMAIN_TAKEN`) has
  already thrown and the rollback leaves every unknown row in place. A 404 returns before any list work;
  an `INVALID_INPUT` (repeated entry) is refused by the schema before the store is called.
- Address rule: `u.domain = ANY($1)` with the text after the last `@`. Domain rule:
  `u.domain = s OR right(u.domain, length(s) + 1) = '.' || s` — no `LIKE`, so no wildcard character.
- Both rules carry `u.domain <> $2` with `$2 = LOYALTY_INBOX_UNREADABLE` (imported from
  `@b8/contracts/loyalty`, not redefined).
- `released` is the DELETE's `rowCount` (0 when nothing was new). It is a log field only; no response
  shape changed.
- The test file's cleanup removes only rows under keys it produced (`KEYS`) and `ZQ42C5 …` members and
  programs, and it restores the `loyalty_inbox_state` row it found, rather than wiping the whole inbox
  as the 42c1 suite does.

## Acceptance commands

### #1 `npx tsc --noEmit --incremental false -p apps/web`
```
exit 0
```
(no output)

### #2 `npx eslint apps/web/lib/loyaltyStore.ts apps/web/app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts`
```
Pages directory cannot be found at /Users/andreianpilogov/Documents/b8/app/pages or /Users/andreianpilogov/Documents/b8/app/src/pages. If using a custom path, please configure with the `no-html-link-for-pages` rule in your eslint config file.
exit 0
```
0 errors, 0 warnings. The "Pages directory" line is the Next plugin's notice, not a lint finding. The
HEAD baseline (`git show HEAD:apps/web/lib/loyaltyStore.ts | npx eslint --stdin --stdin-filename
apps/web/lib/loyaltyStore.ts`) printed the same notice and exited 0, so warnings did not rise.

### #3 `cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts`
Run with `--reporter=verbose` added so the test ids are printed:
```
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
 ✓ app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts > P8-42c5 — unknown senders released when the routing that explains them is added > T42c5-R1: adding the forwarder's address releases its forward, and the next poll stores and attributes it
 ✓ app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts > P8-42c5 — unknown senders released when the routing that explains them is added > T42c5-R2: adding a sender domain releases mail from it and its subdomains, and the next poll stores both
 ✓ app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts > P8-42c5 — unknown senders released when the routing that explains them is added > T42c5-R3: the address path releases only the exact domain of a newly added address
 ✓ app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts > P8-42c5 — unknown senders released when the routing that explains them is added > T42c5-R4: the domain path releases the equal domain and its subdomains, never a lookalike or a parent
 ✓ app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts > P8-42c5 — unknown senders released when the routing that explains them is added > T42c5-R5: the (unreadable) sentinel survives both paths
 ✓ app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts > P8-42c5 — unknown senders released when the routing that explains them is added > T42c5-R6: rows the save does not explain are untouched, and a released stranger is counted once again
 ✓ app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts > P8-42c5 — unknown senders released when the routing that explains them is added > T42c5-R7: a save that releases rows makes no mailbox call
 ✓ app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts > P8-42c5 — unknown senders released when the routing that explains them is added > T42c5-R8: the replace log lines carry the released count and nothing else from the mail
 ✓ app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts > P8-42c5 — unknown senders released when the routing that explains them is added > T42c5-R9: a refused or failed save releases nothing
 Test Files  1 passed (1)
      Tests  9 passed (9)
exit 0
```
(per-test durations removed from the lines above)

### #4 `cd apps/web && DATABASE_URL=$U npx vitest run --config vitest.integration.config.mts app/api/v1/loyalty/loyaltyInbox.test.ts`
```
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
 Test Files  1 passed (1)
      Tests  12 passed (12)
exit 0
```

### #5 `cd apps/web && npx vitest run lib/domain/loyaltyInbox.test.ts`
```
 RUN  v5.0.3 /Users/andreianpilogov/Documents/b8/app/apps/web
 Test Files  1 passed (1)
      Tests  4 passed (4)
exit 0
```

### #6 `git diff --stat HEAD -- apps/web/lib/loyaltyInbox.ts apps/web/lib/domain/loyaltyInbox.ts apps/web/lib/loyaltyInboxSource.ts packages/contracts db migrations apps/web/app/api/v1/loyalty/loyaltyInbox.test.ts apps/web/lib/domain/loyaltyInbox.test.ts`
```
exit 0
```
(empty output)

### #7 `grep -cE "log\.info\('loyalty (forwarding addresses|sender domains) replaced', \{ count: [A-Za-z.]+(, released: [A-Za-z.]+)? \}\)" apps/web/lib/loyaltyStore.ts`
```
2
exit 0
```
The calls are written `{ count: addresses.length, released: released }` (not the shorthand
`released`) so the pattern as frozen matches them.

### #8a `git diff HEAD -- apps/web/lib/loyaltyStore.ts | grep -E '^\+.*(new Date\(|Date\.now\(|toISOString|getTime\(|setDate\()'`
```
exit 1
```
(no output; grep's exit 1 means no match)

### #8b `grep -nE "new Date\(|Date\.now\(|toISOString|getTime\(|setDate\(" apps/web/app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts`
```
exit 1
```
(no output)

### #9 `grep -nE "[0-9]+\.[0-9]{2}\b|\\$[0-9]" apps/web/app/api/v1/loyalty/loyaltyUnknownRecheck.test.ts`
```
exit 1
```
(no output)

## Before / after

Before: `git stash push apps/web/lib/loyaltyStore.ts` (the new test file kept), confirmed
`git diff --quiet HEAD -- apps/web/lib/loyaltyStore.ts`, ran #3, then `git stash pop` (diff back to
+63 / −4).

```
     × T42c5-R1: adding the forwarder's address releases its forward, and the next poll stores and attributes it
     × T42c5-R2: adding a sender domain releases mail from it and its subdomains, and the next poll stores both
     × T42c5-R3: the address path releases only the exact domain of a newly added address
     × T42c5-R4: the domain path releases the equal domain and its subdomains, never a lookalike or a parent
     × T42c5-R5: the (unreadable) sentinel survives both paths
     × T42c5-R6: rows the save does not explain are untouched, and a released stranger is counted once again
     × T42c5-R7: a save that releases rows makes no mailbox call
     × T42c5-R8: the replace log lines carry the released count and nothing else from the mail
AssertionError: the save released the row: expected 1 to be +0 // Object.is equality
AssertionError: expected [ 'mail.zq42c5-newbrand.test', …(1) ] to deeply equal []
AssertionError: expected [ 'example.com', 'example.net', …(1) ] to deeply equal [ 'example.net', 'mail.example.com' ]
AssertionError: expected [ 'a.zq42c5-d.test', …(5) ] to deeply equal [ 'notzq42c5-d.test', …(3) ]
AssertionError: the address save released a normal row: expected 1 to be +0 // Object.is equality
AssertionError: expected [ 'example.net', …(3) ] to deeply equal [ 'example.net', …(1) ]
AssertionError: the saves did release: expected 2 to be +0 // Object.is equality
AssertionError: expected [ [ …(2) ], [ …(2) ], [ …(2) ], …(1) ] to deeply equal [ [ …(2) ], [ …(2) ], [ …(2) ], …(1) ]
      Tests  8 failed | 1 passed (9)
exit 1
```

Failing on HEAD: **R1, R2, R3, R4, R5, R6, R7, R8.** R9 passes on HEAD, as expected: it asserts that
nothing is deleted, which HEAD already satisfies.

One deviation from the spec's wording of the evidence: on HEAD, R1 and R2 fail at the step the spec
puts just before poll 2 ("the row is gone" after the PATCH), so the second-poll assertions are not
reached. R8 fails on its log assertion (the `released` field is absent, so the logged pairs differ).

After: #3 above, `Tests  9 passed (9)`, exit 0.

## Mutation probes (extra, not required by the spec)

Each probe edited `loyaltyStore.ts`, ran #3, and restored the file from a copy (`cmp` confirmed it).

| Mutation | Result |
|---|---|
| Domain rule replaced with `u.domain LIKE '%' \|\| s` (suffix without the dot) | `Tests  1 failed \| 8 passed (9)`, failing `T42c5-R4` |
| Address path "newly added" computed against the submitted list (`const added = addresses;`) | `Tests  1 failed \| 8 passed (9)`, failing `T42c5-R3` |

## Not satisfied / open

Nothing in #1–#9 is failing or skipped.
