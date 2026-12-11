'use client';

// One category on a phone (UX1, decision D2): below `sm` the table is replaced by a list, so the page
// never scrolls sideways. A row is two lines: the name and the annual budget, then, muted, the control
// mode (where it is live), the dedicated account (when one is linked) and the monthly reference.
//
// EDITING IS IN A DIALOG. Tapping the row opens a native <dialog> holding every control the table row
// has, with the same handlers and therefore the same requests: control mode, account, the annual
// edit, the schedule editor, the income toggle and Remove, plus the link to the category's own page
// that the table puts on the name. It is the `LoyaltyCardPopup` pattern: rendered closed on the
// server, opened with `showModal()`, closed by Escape, the close button or a tap on the backdrop, with
// the focus back on the row. An excluded category has no controls in the table either, so its row is
// plain text with no dialog.
//
// THE SCHEDULE EDITOR STEPS OUT OF THE DIALOG. Below `sm`, `MonthlyAmountsEditor` opens a bottom sheet
// portalled to <body>, and a modal dialog makes everything outside it inert, so the sheet would sit
// under it and refuse every tap. A tap on its trigger therefore closes this dialog first (in the
// capture phase, before the editor opens its sheet); the sheet then works as it does everywhere else.

import { useRef } from 'react';
import Link from 'next/link';
import type { BudgetCategory } from '@b8/contracts/types';
import { CONTROL_MODE_LABELS } from '@/lib/categoryControl';
import MonthlyAmountsEditor from './MonthlyAmountsEditor';
import { AccountSelect, BudgetCell, ControlModeSelect, controlIsLive, fmt, type RowProps } from './CategoryControls';

const FIELD = 'flex min-h-11 items-center justify-between gap-3 border-b border-slate-50 py-2';
const LABEL = 'text-xs font-medium text-slate-500';

/** Line two of a phone row: the live control mode, the linked account, the monthly reference. */
export function phoneLineTwo(c: BudgetCategory, accounts: RowProps['accounts']): string[] {
  if (c.exclude_from_budget) return ['Excluded from the budget'];
  const account = accounts.find((a) => a.id === c.dedicated_account_id);
  return [
    ...(controlIsLive(c) ? [CONTROL_MODE_LABELS[c.control_mode]] : []),
    ...(account ? [account.name] : []),
    `${fmt(Number(c.annual_budget) / 12)}/mo`,
  ];
}

export default function CategoryPhoneRow({ c, row }: { c: BudgetCategory; row: RowProps }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const lines = (
    <>
      <span className="flex items-baseline justify-between gap-3">
        <span className={`min-w-0 truncate font-medium ${c.exclude_from_budget ? 'text-slate-400' : 'text-slate-800'}`}>{c.name}</span>
        <span className="shrink-0 font-mono text-sm text-slate-600">{c.exclude_from_budget ? '—' : fmt(Number(c.annual_budget))}</span>
      </span>
      <span className="mt-0.5 block truncate text-xs text-slate-400">{phoneLineTwo(c, row.accounts).join(' · ')}</span>
    </>
  );

  if (c.exclude_from_budget) {
    return <li data-category-phone={c.id} className="block px-4 py-3">{lines}</li>;
  }

  return (
    <li data-category-phone={c.id}>
      <button ref={opener} type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}
        className="block w-full px-4 py-3 text-left hover:bg-slate-50/50">
        {lines}
      </button>
      <dialog ref={dialog} data-category-dialog={c.id} aria-label={c.name}
        onClose={() => opener.current?.focus()}
        onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] max-w-none rounded-2xl border border-slate-100 bg-white p-0 text-left shadow-xl backdrop:bg-black/30">
        <div className="p-5">
          <div className="mb-2 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="break-words text-sm font-semibold text-slate-900">{c.name}</h3>
              <Link href={`/categories/${encodeURIComponent(c.name)}`} className="text-xs text-blue-600 hover:underline">Open category</Link>
            </div>
            <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}
              className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-50 hover:text-slate-600">
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="size-4"><path d="M5 5l10 10M15 5L5 15" /></svg>
            </button>
          </div>
          <div data-field="control" className={FIELD}>
            <span className={LABEL}>Control</span>
            {controlIsLive(c) ? (
              <ControlModeSelect category={c} onSaveControlMode={row.onSaveControlMode}
                error={row.controlModeErrorId === c.id ? row.controlModeError : null} />
            ) : (
              <span className="text-xs text-slate-300" title="Inert here — behaviour is scored only on operational, budgeted, outgoing categories">—</span>
            )}
          </div>
          <div data-field="account" className={FIELD}>
            <span className={LABEL}>Account</span>
            <AccountSelect category={c} accounts={row.accounts} onSetDedicatedAccount={row.onSetDedicatedAccount} />
          </div>
          <div data-field="annual" className={`${FIELD} font-mono text-sm text-slate-600`}>
            <span className={`${LABEL} font-sans`}>Annual</span>
            <BudgetCell c={c} row={row} />
          </div>
          <div data-field="schedule" className={FIELD} onClickCapture={() => dialog.current?.close()}>
            <span className={LABEL}>Schedule</span>
            <MonthlyAmountsEditor annualBudget={Number(c.annual_budget)} monthlyAmounts={c.monthly_amounts}
              onSave={(amounts) => row.onSaveMonthlyAmounts(c.id, amounts)} />
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <button type="button" data-field="income" onClick={() => row.onToggleIncome(c.id, c.is_income)}
              className="min-h-9 rounded-lg border border-slate-200 px-3 text-xs text-slate-500 hover:text-slate-700">
              → {c.is_income ? 'outcome' : 'income'}
            </button>
            <button type="button" data-field="remove" onClick={() => row.onDelete(c.id)}
              className="min-h-9 px-3 text-xs font-medium text-slate-400 hover:text-red-500">
              Remove
            </button>
          </div>
        </div>
      </dialog>
    </li>
  );
}
