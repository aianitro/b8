// Every write the Categories page makes, as the exact request body it sends (UX1). Pulled out of
// `CategoryManager` when the page was split for the phone, so that the desktop table, the phone row
// dialog and the add form share one spelling of each body, and a test can pin all six without a
// browser. Nothing here decides a value: each function only shapes what its caller already decided,
// exactly as the inline `JSON.stringify` calls did before the split.
//
// All six go to the one route, `/api/v1/categories`: POST creates, PATCH edits one field, DELETE
// removes by id in the body.

import type { ControlMode, Landscape } from '@b8/contracts/types';

export const CATEGORIES_PATH = '/api/v1/categories';

/** The add form's fields as the form holds them; `annualBudget` is already the parsed number. */
export type AddCategoryFields = {
  name: string;
  annualBudget: number;
  landscape: Landscape;
  isIncome: boolean;
  controlMode: ControlMode;
  dedicatedAccountId: string;
  monthlyAmounts: number[] | null;
};

export const categoryBody = {
  add: (f: AddCategoryFields) => ({
    name: f.name.trim(),
    annual_budget: f.annualBudget,
    landscape: f.landscape,
    is_income: f.isIncome,
    control_mode: f.controlMode,
    dedicated_account_id: f.dedicatedAccountId || null,
    monthly_amounts: f.monthlyAmounts,
  }),
  remove: (id: number) => ({ id }),
  toggleIncome: (id: number, current: boolean) => ({ id, is_income: !current }),
  annualBudget: (id: number, amount: number) => ({ id, annual_budget: amount }),
  controlMode: (id: number, mode: ControlMode) => ({ id, control_mode: mode }),
  dedicatedAccount: (id: number, accountId: string | null) => ({ id, dedicated_account_id: accountId }),
  monthlyAmounts: (id: number, amounts: number[] | null) => ({ id, monthly_amounts: amounts }),
};

/** One JSON request to the categories route, as every write on the page sent it before the split. */
export function categoryRequest(method: 'POST' | 'PATCH' | 'DELETE', body: unknown): Promise<Response> {
  return fetch(CATEGORIES_PATH, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
