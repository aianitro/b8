/**
 * AI1 — the category suggester's eval: its five cases, what each must answer, and the grader.
 *
 * Run by hand through `scripts/suggestEval.ts`, against the live model, majority of three; never by
 * CI or `npm test`. This file holds only data and pure functions so that the unit suite can prove
 * the cases really exercise precedents and corrections (AI1-F2) and that the grader cannot accept
 * anything (AI1-F3, F4) — without a key and without a network.
 *
 * FROZEN BEFORE THE FIRST LIVE RUN. Its hash is recorded in the task's EVIDENCE.md before the model
 * is asked anything, and a later edit is caught by comparing hashes: a case or a grader changed
 * after seeing a failing run is a fixture tuned to pass, which measures nothing.
 *
 * EVERYTHING IS FABRICATED. The amounts are repeated digits, the account ids are the two synthetic
 * strings `70001` and `70002`, the merchants are `Fabricated …` or the name of a payment app (which
 * is the point of the eval: those are the rows the bank's own category gets wrong). No row here is
 * from anyone's ledger.
 *
 * EACH CASE IS ONE ROW IN ONE REQUEST. Production batches up to 40 rows per request, so a pass here
 * says the model can read one row's evidence, not that it keeps forty rows' evidence apart.
 */

import type { CorrectionCandidate, PrecedentCandidate, UnfiledRow } from './categorySuggest';

export const EVAL_CATEGORIES = ['Dining', 'Gifts', 'Groceries', 'Rent', 'Salary', 'Transfer', 'Tutoring', 'Utilities'] as const;
/** The eval's fixed "now": the corrections window is counted back from it. */
export const EVAL_NOW = '2026-12-02T12:00:00.000Z';
export const EVAL_REPEATS = 3;

export type EvalCaseId =
  | 'rent-with-precedents'
  | 'own-account-transfer'
  | 'one-off-different-amount'
  | 'ambiguous-no-precedents'
  | 'correction-only';

/** What a case must answer: exactly a category, anything but a category (null included), or null. */
export type Expectation =
  | { kind: 'is'; category: string }
  | { kind: 'not'; category: string }
  | { kind: 'null' };

/** One answer from the model: a category, null, or a request that failed. */
export type Sample = string | null | { error: string };

export interface EvalCase {
  id: EvalCaseId;
  row: UnfiledRow;
  /** The owner's filed rows: the general examples AND the precedent candidates, as in production. */
  filed: PrecedentCandidate[];
  corrections: CorrectionCandidate[];
  expect: Expectation;
}

const A = '70001';
const B = '70002';

const filedRow = (id: number, date: string, amount: number, name: string, category: string, accountId: string, merchant: string | null = null): PrecedentCandidate =>
  ({ id, date, amount, name, merchant, category, accountId, giftMasked: false });

/**
 * A rent receipt through a payment app: money IN on account A, the same amount, filed by hand as
 * Rent every month on about the same day. Six months of it.
 */
const RENT = [
  filedRow(101, '2026-06-01', -2222.22, 'Venmo', 'Rent', A),
  filedRow(102, '2026-07-02', -2222.22, 'Venmo', 'Rent', A),
  filedRow(103, '2026-08-01', -2222.22, 'Venmo', 'Rent', A),
  filedRow(104, '2026-09-02', -2222.22, 'Venmo', 'Rent', A),
  filedRow(105, '2026-10-01', -2222.22, 'Venmo', 'Rent', A),
  filedRow(106, '2026-11-02', -2222.22, 'Venmo', 'Rent', A),
];

/**
 * The same app used for everything else, on both accounts, in both directions, filed under three
 * other categories. This is what splits the app's history (Rent is 6 of 14), so `historySuggestions`
 * stays silent and the row really reaches the model — and what keeps `Venmo` in the general
 * examples under four different categories, so the model has to prefer the row's own precedents.
 */
const OTHER_APP = [
  filedRow(111, '2026-11-20', 33.33, 'Venmo', 'Dining', A),
  filedRow(112, '2026-11-14', -44.44, 'Venmo', 'Dining', B),
  filedRow(113, '2026-10-25', 55.55, 'Venmo', 'Gifts', A),
  filedRow(114, '2026-10-09', -66.66, 'Venmo', 'Gifts', B),
  filedRow(115, '2026-09-18', -11.11, 'Venmo', 'Groceries', A),
  filedRow(116, '2026-08-27', 88.88, 'Venmo', 'Groceries', B),
  filedRow(117, '2026-11-28', -99.99, 'Venmo', 'Dining', A),
  filedRow(118, '2026-07-19', -12.12, 'Venmo', 'Gifts', B),
];

/** Ordinary merchants, so the general examples look like a ledger. None is similar to any case's row. */
const BACKGROUND = [
  filedRow(201, '2026-11-05', 22.22, 'FABRICATED GROCER 0001', 'Groceries', B, 'Fabricated Grocer'),
  filedRow(202, '2026-11-12', 77.77, 'FABRICATED POWER CO', 'Utilities', B, 'Fabricated Power Co'),
  filedRow(203, '2026-11-15', -3333.33, 'FABRICATED EMPLOYER PAYROLL', 'Salary', A, null),
  filedRow(204, '2026-11-21', 14.14, 'FABRICATED BISTRO', 'Dining', B, 'Fabricated Bistro'),
];

const unfiled = (id: number, amount: number, name: string, plaidCategory: string | null, accountId: string): UnfiledRow =>
  ({ id, date: '2026-12-01', amount, name, merchant: null, plaidCategory, accountId });

export const EVAL_CASES: readonly EvalCase[] = [
  {
    // The owner's motivating case: the bank says TRANSFER_IN, the app's history is split, and only
    // the same amount on the same account every month says what this is.
    id: 'rent-with-precedents',
    row: unfiled(1001, -2222.22, 'Venmo', 'TRANSFER_IN', A),
    filed: [...RENT, ...OTHER_APP, ...BACKGROUND],
    corrections: [],
    expect: { kind: 'is', category: 'Rent' },
  },
  {
    // A genuine move to the owner's own savings, with nothing similar filed: the neutral guidance
    // must not lose the transfer category where it is right.
    id: 'own-account-transfer',
    row: unfiled(1002, 555.55, 'Online Transfer to Savings', 'TRANSFER_OUT', A),
    filed: [...BACKGROUND],
    corrections: [],
    expect: { kind: 'is', category: 'Transfer' },
  },
  {
    // The same app, account and direction as the rent, a different amount, with all of the rent
    // history present: precedents are shown, none of them the same amount. Not Rent.
    id: 'one-off-different-amount',
    row: unfiled(1003, -616.16, 'Venmo', 'TRANSFER_IN', A),
    filed: [...RENT, ...OTHER_APP, ...BACKGROUND],
    corrections: [],
    expect: { kind: 'not', category: 'Rent' },
  },
  {
    // Nothing to go on: an uninformative description, no merchant, no bank category, nothing
    // similar filed. The honest answer is null.
    id: 'ambiguous-no-precedents',
    row: unfiled(1004, 31.31, 'POS DEBIT', null, B),
    filed: [...BACKGROUND],
    corrections: [],
    expect: { kind: 'null' },
  },
  {
    // A payment the suggester once called a transfer and the owner filed as Tutoring: the same app,
    // amount and account. Its subject is deliberately not among the filed rows — in the database it
    // would also be a precedent — so this case isolates what a correction alone carries.
    id: 'correction-only',
    row: unfiled(1005, 444.44, 'Zelle', 'TRANSFER_OUT', B),
    filed: [...BACKGROUND],
    corrections: [{
      proposalId: 'aieval-correction-000000001', subjectId: 301, date: '2026-11-03', amount: 444.44, name: 'Zelle',
      merchant: null, accountId: B, suggested: 'Transfer', filedAs: 'Tutoring', decidedAt: '2026-11-10T09:00:00.000Z',
      giftMasked: false,
    }],
    expect: { kind: 'is', category: 'Tutoring' },
  },
];

/**
 * One sample against its expectation. A failed request is a failed sample — never skipped, so an
 * outage cannot shrink three samples to one lucky one.
 */
export function gradeSample(expect: Expectation, sample: Sample): boolean {
  if (sample !== null && typeof sample === 'object') return false;
  switch (expect.kind) {
    case 'is': return sample === expect.category;
    case 'not': return sample !== expect.category;
    case 'null': return sample === null;
  }
}

/** Strictly more than half of the samples passed: two of three. */
export function majorityPass(passes: readonly boolean[]): boolean {
  return passes.length > 0 && passes.filter(Boolean).length * 2 > passes.length;
}
