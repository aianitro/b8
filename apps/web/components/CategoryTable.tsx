'use client';

// The Categories page's table, from the `sm` width up (UX1, decision D3: unchanged from before the
// split, inline controls and all). Below `sm` it is hidden and `CategoryPhoneRow` lists the same
// rows; the table's `min-w-[48rem]` therefore only ever applies where there is room for it, and a
// phone never scrolls sideways.

import Link from 'next/link';
import type { BudgetCategory, Landscape } from '@b8/contracts/types';
import MonthlyAmountsEditor from './MonthlyAmountsEditor';
import { AccountSelect, BudgetCell, ControlModeSelect, controlIsLive, fmt, type RowProps } from './CategoryControls';

export const LANDSCAPE_BADGE: Record<Landscape, string> = {
  operational: 'bg-blue-50 text-blue-700 border-blue-100',
  capital:     'bg-violet-50 text-violet-700 border-violet-100',
};

const LABEL = 'py-3 text-xs font-semibold uppercase tracking-wider text-slate-400';
const TH = `px-4 ${LABEL}`;
const DASH = <span className="text-xs text-slate-300">—</span>;

export default function CategoryTable({ rows, row }: { rows: BudgetCategory[]; row: RowProps }) {
  return (
    <div data-layout="desktop" className="hidden sm:block bg-white rounded-2xl border border-slate-100 shadow-sm overflow-x-auto">
      <table className="w-full min-w-[48rem] text-sm">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-100">
            <th className={`px-6 ${LABEL} text-left`}>Category</th>
            <th className={`${TH} text-left`}>Landscape</th>
            <th className={`${TH} text-left`}>Control</th>
            <th className={`${TH} text-left`}>Account</th>
            <th className={`${TH} text-right`}>Annual</th>
            <th className={`${TH} text-right`}>Monthly ref</th>
            <th className={`${TH} text-right`}>Schedule</th>
            <th className="px-6 py-3"></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c, i) => (
            <tr key={c.id} data-category-desktop={c.id} className={`${i < rows.length - 1 ? 'border-b border-slate-50' : ''} hover:bg-slate-50/50`}>
              <td className="px-6 py-4">
                {c.exclude_from_budget ? (
                  <span className="font-medium text-slate-400 cursor-default">{c.name}</span>
                ) : (
                  <Link href={`/categories/${encodeURIComponent(c.name)}`} className="font-medium text-slate-800 hover:text-blue-600 hover:underline">
                    {c.name}
                  </Link>
                )}
                {c.exclude_from_budget && (
                  <span className="ml-2 text-xs px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-400 font-medium">excluded</span>
                )}
              </td>
              <td className="px-4 py-4">
                {c.exclude_from_budget ? DASH : (
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium border ${LANDSCAPE_BADGE[c.landscape]}`}>{c.landscape}</span>
                )}
              </td>
              <td className="px-4 py-4">
                {controlIsLive(c) ? (
                  <ControlModeSelect category={c} onSaveControlMode={row.onSaveControlMode}
                    error={row.controlModeErrorId === c.id ? row.controlModeError : null} />
                ) : (
                  <span className="text-xs text-slate-300" title="Inert here — behaviour is scored only on operational, budgeted, outgoing categories">—</span>
                )}
              </td>
              <td className="px-4 py-4">
                {c.exclude_from_budget ? DASH : <AccountSelect category={c} accounts={row.accounts} onSetDedicatedAccount={row.onSetDedicatedAccount} />}
              </td>
              <td className="px-4 py-4 text-right font-mono text-slate-600 text-sm">
                {c.exclude_from_budget ? '—' : <BudgetCell c={c} row={row} />}
              </td>
              <td className="px-4 py-4 text-right font-mono text-slate-400 text-sm">
                {c.exclude_from_budget ? '—' : fmt(Number(c.annual_budget) / 12)}
              </td>
              <td className="px-4 py-4 text-right">
                {c.exclude_from_budget ? DASH : (
                  <MonthlyAmountsEditor annualBudget={Number(c.annual_budget)} monthlyAmounts={c.monthly_amounts}
                    onSave={(amounts) => row.onSaveMonthlyAmounts(c.id, amounts)} />
                )}
              </td>
              <td className="px-6 py-4 text-right">
                <div className="flex items-center justify-end gap-3">
                  {!c.exclude_from_budget && (
                    <button onClick={() => row.onToggleIncome(c.id, c.is_income)} className="text-xs text-slate-400 hover:text-slate-600 transition-colors">
                      → {c.is_income ? 'outcome' : 'income'}
                    </button>
                  )}
                  {!c.exclude_from_budget && (
                    <button onClick={() => row.onDelete(c.id)} className="text-slate-300 hover:text-red-400 text-xs font-medium transition-colors">
                      Remove
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
