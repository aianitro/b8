// AI1 — the eval's cases and grader, proven without a key or a network.
//
// The live eval (scripts/suggestEval.ts) can only mean something if its fixtures really put the
// feature in front of the model and its grader really fails a wrong answer. These tests run the
// production selection over each case and pin what the model would be shown (F2), and pin the
// grader and the majority rule (F3, F4). A vacuous eval — the after arm identical to the before
// arm, a grader that accepts anything — fails here before anyone spends a request.

import { describe, expect, it } from 'vitest';
import { historySuggestions, selectEvidence } from './categorySuggest';
import {
  EVAL_CASES, EVAL_CATEGORIES, EVAL_NOW, gradeSample, majorityPass, type EvalCaseId, type Expectation,
} from './categorySuggestEvalCases';

const byId = (id: EvalCaseId) => {
  const c = EVAL_CASES.find((x) => x.id === id);
  if (!c) throw new Error(`no case ${id}`);
  return c;
};
const evidenceOf = (id: EvalCaseId) => {
  const c = byId(id);
  return selectEvidence([c.row], c.filed, c.corrections, [...EVAL_CATEGORIES], new Date(EVAL_NOW)).get(c.row.id)!;
};
const historyOf = (id: EvalCaseId) => {
  const c = byId(id);
  return historySuggestions([c.row], c.filed.map((f) => ({ merchant: f.merchant, name: f.name, category: f.category })));
};

describe('AI1 suggester eval cases', () => {
  it('AI1-F1 the five case ids exist, once each, and every case has an expected answer', () => {
    expect(EVAL_CASES.map((c) => c.id)).toEqual([
      'rent-with-precedents', 'own-account-transfer', 'one-off-different-amount', 'ambiguous-no-precedents', 'correction-only',
    ]);
    for (const c of EVAL_CASES) expect(['is', 'not', 'null']).toContain(c.expect.kind);
    // Only the two synthetic account ids.
    const accounts = new Set(EVAL_CASES.flatMap((c) => [c.row.accountId, ...c.filed.map((f) => f.accountId), ...c.corrections.map((x) => x.accountId)]));
    expect([...accounts].sort()).toEqual(['70001', '70002']);
  });

  it('AI1-F2 each case shows the model what it is meant to: rent same-amount first, one-off none same-amount, no evidence for 2 and 4, one correction for 5', () => {
    // Cases 1 and 2 reach the model: history is silent.
    expect(historyOf('rent-with-precedents')).toEqual([]);
    expect(historyOf('own-account-transfer')).toEqual([]);

    const rent = evidenceOf('rent-with-precedents');
    expect(rent.precedents.length).toBe(5);
    expect(rent.precedents.every((x) => x.sameAmount && x.sameAccount && x.category === 'Rent')).toBe(true);
    expect(rent.corrections).toEqual([]);
    // The app's history is split in the general examples, so the precedents have something to outweigh.
    const rentCase = byId('rent-with-precedents');
    expect(new Set(rentCase.filed.filter((f) => f.name === 'Venmo').map((f) => f.category)).size).toBeGreaterThanOrEqual(4);
    expect(rentCase.filed.filter((f) => f.name === 'Venmo' && f.category !== 'Rent').length).toBeGreaterThanOrEqual(6);

    const oneOff = evidenceOf('one-off-different-amount');
    expect(oneOff.precedents.length).toBeGreaterThan(0);
    expect(oneOff.precedents.some((x) => x.sameAmount)).toBe(false);
    expect(historyOf('one-off-different-amount')).toEqual([]);

    expect(evidenceOf('own-account-transfer')).toEqual({ precedents: [], corrections: [] });
    expect(evidenceOf('ambiguous-no-precedents')).toEqual({ precedents: [], corrections: [] });

    const corr = evidenceOf('correction-only');
    expect(corr.precedents).toEqual([]);
    expect(corr.corrections).toHaveLength(1);
    expect(corr.corrections[0]).toMatchObject({ suggested: 'Transfer', filedAs: 'Tutoring', sameAmount: true, sameAccount: true });
    expect(historyOf('correction-only')).toEqual([]);
  });

  it('AI1-F3 the grader fails the wrong answers: Transfer or null for rent, Rent for the one-off, any category for the ambiguous row, Transfer for the corrected one, and any errored sample', () => {
    const g = (id: EvalCaseId, s: Parameters<typeof gradeSample>[1]) => gradeSample(byId(id).expect, s);
    expect([g('rent-with-precedents', 'Rent'), g('rent-with-precedents', 'Transfer'), g('rent-with-precedents', null)]).toEqual([true, false, false]);
    expect([g('own-account-transfer', 'Transfer'), g('own-account-transfer', 'Rent'), g('own-account-transfer', null)]).toEqual([true, false, false]);
    expect([g('one-off-different-amount', 'Rent'), g('one-off-different-amount', null), g('one-off-different-amount', 'Gifts'), g('one-off-different-amount', 'Transfer')])
      .toEqual([false, true, true, true]);
    expect([g('ambiguous-no-precedents', null), ...EVAL_CATEGORIES.map((c) => g('ambiguous-no-precedents', c))])
      .toEqual([true, ...EVAL_CATEGORIES.map(() => false)]);
    expect([g('correction-only', 'Tutoring'), g('correction-only', 'Transfer'), g('correction-only', null)]).toEqual([true, false, false]);
    for (const c of EVAL_CASES) expect(gradeSample(c.expect, { error: 'fabricated outage' })).toBe(false);
    // An error never passes a `not` expectation by not being the forbidden category.
    expect(gradeSample({ kind: 'not', category: 'Rent' } satisfies Expectation, { error: 'x' })).toBe(false);
  });

  it('AI1-F4 majority of three: two passes pass the case, one does not', () => {
    expect(majorityPass([true, true, false])).toBe(true);
    expect(majorityPass([false, true, true])).toBe(true);
    expect(majorityPass([true, true, true])).toBe(true);
    expect(majorityPass([true, false, false])).toBe(false);
    expect(majorityPass([false, false, false])).toBe(false);
    expect(majorityPass([])).toBe(false);
  });
});
