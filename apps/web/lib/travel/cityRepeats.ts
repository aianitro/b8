// Travel (TR1ay, plan/tasks/TR1ay-repeat-city-visits/SPEC.md R1, R4, R7, R10) — the pure rules of a city held more than once
// on one travel item, shared by the store, the item page and the Add form so the server and the screen cannot disagree.
//
// WHAT A REPEATED CITY IS. One item may hold the same city (the contract's `cityIdentity`) once per visit; the repeat rule
// itself (every copy dated, no shared day) is the contract's `cityRepeatProblem`, not copied here. A VISIT is addressed by the
// identity plus its start day (`cityVisitAddress`); an undated copy can only be the city's sole copy, so the identity alone
// addresses it. `isSameVisit` is the one "is this that visit" test the page's remove, date, Undo and optimistic updates use:
// the same identity, and either the same start day or a city held only once (so a caller that names a city without its date,
// as every caller did before this task, still finds its one copy).
//
// THE MERGE OF A PERIOD EDIT (R4, owner decisions D3 and D5). A period edit clears the visit dates the new period no longer
// admits (TR1u/TR1av); that can leave copies of one city undated, which the repeat rule forbids beside any sibling. The plan
// below is the one decision both the store (inside the patch transaction) and the Apply panel (to announce it) run:
//   - an identity with an undated copy AND a dated one: every undated copy is removed; the dated copies stay;
//   - an identity with two or more undated copies and no dated one: the first is kept, the others are removed;
//   - in both cases the survivors' `on_list` becomes true when ANY copy of the identity (kept or removed) was shown;
//   - anything else (a city held once, or repeated and all dated) is untouched.
// It reads only what it is given: no clock, no request, no SQL.
//
// Types and contracts only, so the client bundles it without any catalog or database code.

import { cityIdentity, type CityParentKind } from '@b8/contracts/travelCities';

/** What the merge plan reads of one stored or shown copy of a city. */
export interface CityCopy {
  name: string;
  parentKind: CityParentKind;
  code: string;
  visitedOn?: string | null;
  onList?: boolean;
}

/** The outcome of `cityMergePlan`: the copies to drop (by index into the input) and each touched identity's survivor flag. */
export interface CityMergePlan {
  /** Indexes into the input of the copies that disappear, ascending. */
  removed: number[];
  /** For every identity that loses a copy: the `on_list` its surviving copies must carry. */
  onList: Map<string, boolean>;
}

const dated = (c: { visitedOn?: string | null }) => typeof c.visitedOn === 'string' && c.visitedOn !== '';

/**
 * R4 as one pure decision over the copies of ONE item (see the header). A copy with `onList` absent counts as shown, the
 * column's own default. The input order decides which undated copy survives when none is dated: the first given.
 */
export function cityMergePlan(copies: readonly CityCopy[]): CityMergePlan {
  const groups = new Map<string, number[]>();
  copies.forEach((c, i) => {
    const id = cityIdentity(c);
    const held = groups.get(id);
    if (held === undefined) groups.set(id, [i]);
    else held.push(i);
  });
  const removed: number[] = [];
  const onList = new Map<string, boolean>();
  for (const [id, idx] of groups) {
    if (idx.length < 2) continue;
    const undated = idx.filter((i) => !dated(copies[i]));
    if (undated.length === 0) continue;
    const anyDated = undated.length < idx.length;
    const drop = anyDated ? undated : undated.slice(1);
    if (drop.length === 0) continue;
    removed.push(...drop);
    onList.set(id, idx.some((i) => copies[i].onList !== false));
  }
  return { removed: removed.sort((a, b) => a - b), onList };
}

/** `cityMergePlan` applied: the copies that survive, in input order, each carrying its identity's merged flag when it changed. */
export function mergedCities<T extends CityCopy>(copies: readonly T[]): T[] {
  const plan = cityMergePlan(copies);
  if (plan.removed.length === 0) return [...copies];
  const gone = new Set(plan.removed);
  return copies.flatMap((c, i) => {
    if (gone.has(i)) return [];
    const flag = plan.onList.get(cityIdentity(c));
    return flag === undefined || c.onList === undefined || c.onList === flag ? [c] : [{ ...c, onList: flag }];
  });
}

/** R10: the words of the Apply panel's second sentence, for `n` copies that disappear (n > 0). */
export function cityMergeSentence(n: number): string {
  return `${n} repeated visit${n === 1 ? '' : 's'} will merge.`;
}

/**
 * Whether `x` is the visit `target` names among `list` (R1): the same city identity, and either the same start day or a city
 * held only once in `list` (the target's date, if any, is then not needed to find it).
 */
export function isSameVisit(
  list: readonly { name: string; parentKind: CityParentKind; code: string }[],
  x: { name: string; parentKind: CityParentKind; code: string; visitedOn?: string | null },
  target: { name: string; parentKind: CityParentKind; code: string; visitedOn?: string | null },
): boolean {
  const id = cityIdentity(target);
  if (cityIdentity(x) !== id) return false;
  if (list.filter((c) => cityIdentity(c) === id).length <= 1) return true;
  return (x.visitedOn ?? null) === (target.visitedOn ?? null);
}
