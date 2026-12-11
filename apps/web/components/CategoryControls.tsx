'use client';

// The per-category controls of the Categories page (UX1: moved out of `CategoryManager` unchanged, so
// the desktop table and the phone row dialog draw the same controls with the same handlers). Each one
// edits one field of one category through the handlers the manager owns; none of them fetches.
//
// EVERY FIELD IS 16 PX BELOW `sm` (UX1a). iOS Safari zooms the page in on a focused input or select
// smaller than 16 px and stays zoomed, so on a phone (the row dialog) each field is `text-base`; from
// `sm` up it keeps its old size (`sm:text-xs` / `sm:text-sm`), so the desktop table is unchanged.

import type { BudgetCategory, ControlMode } from '@b8/contracts/types';
import { CONTROL_MODES, CONTROL_MODE_LABELS } from '@/lib/categoryControl';

export type AccountOption = { id: string; name: string; landscape: string };

export const fmt = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);

/** What every row needs from the manager: the shared editing state and the write handlers. */
export type RowProps = {
  accounts: AccountOption[];
  editingBudgetId: number | null;
  editingBudgetValue: string;
  budgetError: string | null;
  onEditingBudgetValueChange: (value: string) => void;
  onSaveBudget: (id: number) => void;
  onCancelEditBudget: () => void;
  onStartEditBudget: (id: number, currentValue: number) => void;
  onToggleIncome: (id: number, current: boolean) => void;
  onDelete: (id: number) => void;
  onSaveMonthlyAmounts: (id: number, amounts: number[] | null) => Promise<void>;
  onSetDedicatedAccount: (id: number, accountId: string | null) => void;
  onSaveControlMode: (id: number, mode: ControlMode) => void;
  controlModeErrorId: number | null;
  controlModeError: string | null;
};

/**
 * Whether control mode is live on this row. Only 'discretionary' is ever scored, and only on
 * operational, budgeted, outgoing categories; everywhere else the stored value is inert, so the page
 * offers no control for it (an editable control on an inert value invites a change that changes
 * nothing).
 */
export const controlIsLive = (c: BudgetCategory) => !c.exclude_from_budget && !c.is_income && c.landscape === 'operational';

// Dedicated-account linking is a rare, secondary feature, so it's styled as a plain link
// rather than an always-visible bordered form control — quiet when unset, a normal link
// once one is chosen. Still a native <select> under the hood for simple click-to-change.
export function AccountSelect({ category, accounts, onSetDedicatedAccount }: {
  category: BudgetCategory;
  accounts: AccountOption[];
  onSetDedicatedAccount: (id: number, accountId: string | null) => void;
}) {
  const acct = accounts.find((a) => a.id === category.dedicated_account_id);
  return (
    <select
      value={category.dedicated_account_id ?? ''}
      onChange={(e) => onSetDedicatedAccount(category.id, e.target.value || null)}
      title={acct ? `Linked to ${acct.name}` : 'Link a dedicated account'}
      className={`text-base sm:text-xs bg-transparent border-none outline-none cursor-pointer max-w-[160px] truncate ${
        acct ? 'text-blue-600 hover:text-blue-700 hover:underline' : 'text-slate-300 hover:text-slate-400'
      }`}
    >
      <option value="">— none —</option>
      {accounts
        .filter((a) => a.landscape === category.landscape)
        .map((a) => (
          <option key={a.id} value={a.id}>{a.name}</option>
        ))}
    </select>
  );
}

// Only 'discretionary' is ever scored, so this control is the difference between a category the
// dashboard can hold you to and one it merely reports. It is offered on exactly the rows where
// the value is live (`controlIsLive`).
export function ControlModeSelect({ category, onSaveControlMode, error }: {
  category: BudgetCategory;
  onSaveControlMode: (id: number, mode: ControlMode) => void;
  error: string | null;
}) {
  const scored = category.control_mode === 'discretionary';
  return (
    <div className="inline-flex flex-col gap-1">
      <select
        value={category.control_mode}
        onChange={(e) => onSaveControlMode(category.id, e.target.value as ControlMode)}
        title={scored ? 'Scored: this month gets a verdict on it' : 'Tracked and reported, never scored'}
        className={`text-base sm:text-xs rounded-full px-2 py-0.5 border font-medium cursor-pointer appearance-none outline-none ${
          scored
            ? 'bg-amber-50 text-amber-700 border-amber-100'
            : 'bg-slate-50 text-slate-400 border-slate-100 hover:text-slate-600'
        }`}
      >
        {CONTROL_MODES.map((m) => (
          <option key={m} value={m} className="text-slate-700">{CONTROL_MODE_LABELS[m]}</option>
        ))}
      </select>
      {error && <span className="text-[10px] text-red-500 max-w-[160px]">{error}</span>}
    </div>
  );
}

/**
 * The annual budget: click to edit (Enter or leaving the field saves, Escape cancels), or read-only
 * when a custom schedule derives it. The edit state is the manager's, so one category is edited at a
 * time whichever layout started it.
 */
export function BudgetCell({ c, row }: { c: BudgetCategory; row: RowProps }) {
  if (row.editingBudgetId === c.id) {
    return (
      <div className="inline-flex flex-col items-end gap-1">
        <input
          autoFocus
          type="number"
          min="0"
          aria-label={`Annual budget for ${c.name}`}
          value={row.editingBudgetValue}
          onChange={(e) => row.onEditingBudgetValueChange(e.target.value)}
          onBlur={() => row.onSaveBudget(c.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') row.onSaveBudget(c.id);
            if (e.key === 'Escape') row.onCancelEditBudget();
          }}
          className="border border-slate-300 rounded-lg px-2 py-1 text-base sm:text-sm font-mono text-slate-800 w-28 text-right focus:outline-none focus:ring-2 focus:ring-slate-900/10"
        />
        {row.budgetError && <span className="text-[10px] text-red-500 whitespace-nowrap">{row.budgetError}</span>}
      </div>
    );
  }
  if (c.monthly_amounts) {
    return (
      <span className="text-slate-400 cursor-default" title="Derived from the custom schedule — edit amounts there instead">
        {fmt(Number(c.annual_budget))}
      </span>
    );
  }
  return (
    <span
      data-annual-edit={c.id}
      className="cursor-pointer hover:text-blue-600"
      onClick={() => row.onStartEditBudget(c.id, Number(c.annual_budget))}
      title="Click to edit"
    >
      {fmt(Number(c.annual_budget))}
    </span>
  );
}
