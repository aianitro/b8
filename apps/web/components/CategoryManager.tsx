'use client';

// The Categories page (split for the phone in UX1). This file owns the state and every write; the
// pieces draw:
//
//   - the landscape tabs, with the Add button at the right end of their row (D1). The add form
//     (`CategoryAddForm`) is closed on arrival, since most visits only read the categories, and opens
//     as a panel under the row;
//   - per group (income, then outcome), the table from `sm` up (`CategoryTable`, unchanged, D3) and,
//     below `sm`, a two-line list whose rows open a dialog with the same controls (`CategoryPhoneRow`,
//     D2). Both are in the markup; CSS shows one, so no request or handler differs between them.
//
// Every request body is spelled in `categoryRequests.ts` (D4: unchanged by the split).

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import type { BudgetCategory, ControlMode, Landscape } from '@b8/contracts/types';
import type { AccountOption, RowProps } from './CategoryControls';
import CategoryTable from './CategoryTable';
import CategoryPhoneRow from './CategoryPhoneRow';
import CategoryAddForm from './CategoryAddForm';
import { categoryBody, categoryRequest } from './categoryRequests';

/** The app's Add style (`AddAccountForm`), verbatim. */
export const ADD_STYLE = 'flex items-center gap-1 px-3 py-2 text-sm text-slate-500 hover:text-slate-700 border border-slate-200 hover:border-slate-300 rounded-lg transition-colors';

function CategoryGroup({ rows, label, row }: { rows: BudgetCategory[]; label: string; row: RowProps }) {
  if (rows.length === 0) return null;
  return (
    <div className="mb-6">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">{label}</h2>
      <CategoryTable rows={rows} row={row} />
      <ul data-layout="phone" className="sm:hidden divide-y divide-slate-50 bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        {rows.map((c) => <CategoryPhoneRow key={c.id} c={c} row={row} />)}
      </ul>
    </div>
  );
}

export default function CategoryManager({ categories, accounts }: { categories: BudgetCategory[]; accounts: AccountOption[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<Landscape>('operational');
  const [adding, setAdding] = useState(false);
  const [editingBudgetId, setEditingBudgetId] = useState<number | null>(null);
  const [editingBudgetValue, setEditingBudgetValue] = useState('');
  const [budgetError, setBudgetError] = useState<string | null>(null);
  const [controlModeErrorId, setControlModeErrorId] = useState<number | null>(null);
  const [controlModeError, setControlModeError] = useState<string | null>(null);

  useEffect(() => {
    // Deliberately in an effect, not a lazy useState initializer: localStorage isn't available
    // during SSR, so reading it synchronously during render would make the client's first
    // hydration pass disagree with the server-rendered HTML (a real hydration mismatch, since
    // `tab` controls which categories render). Restoring post-hydration trades one harmless
    // post-mount re-render for correctness here.
    const saved = localStorage.getItem('categoriesTab');
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved === 'operational' || saved === 'capital') setTab(saved);
  }, []);

  function switchTab(ls: Landscape) {
    localStorage.setItem('categoriesTab', ls);
    setTab(ls);
  }

  // A write that answers nothing the page shows: send, then re-read the page.
  async function writeThenRefresh(method: 'PATCH' | 'DELETE', body: unknown) {
    await categoryRequest(method, body);
    router.refresh();
  }

  async function saveBudget(id: number) {
    const amount = parseFloat(editingBudgetValue);
    if (isNaN(amount) || amount < 0) { setEditingBudgetId(null); return; }
    const data = await (await categoryRequest('PATCH', categoryBody.annualBudget(id, amount))).json();
    if (data.success) {
      setEditingBudgetId(null);
      router.refresh();
    } else {
      setBudgetError(data.error?.message ?? 'Failed to save');
    }
  }

  // A failed write is reported against the row that failed rather than as a page-level message:
  // the only way to fail here is the debt-service coupling, and that answer is only meaningful
  // beside the category it is about.
  async function saveControlMode(id: number, mode: ControlMode) {
    setControlModeErrorId(null);
    setControlModeError(null);
    const data = await (await categoryRequest('PATCH', categoryBody.controlMode(id, mode))).json();
    if (data.success) {
      router.refresh();
    } else {
      setControlModeErrorId(id);
      setControlModeError(data.error?.message ?? 'Failed to save');
    }
  }

  const row: RowProps = {
    accounts, editingBudgetId, editingBudgetValue, budgetError, controlModeErrorId, controlModeError,
    onEditingBudgetValueChange: setEditingBudgetValue,
    onSaveBudget: saveBudget,
    onCancelEditBudget: () => setEditingBudgetId(null),
    onStartEditBudget: (id, currentValue) => { setEditingBudgetId(id); setEditingBudgetValue(String(currentValue)); setBudgetError(null); },
    onToggleIncome: (id, current) => writeThenRefresh('PATCH', categoryBody.toggleIncome(id, current)),
    onDelete: (id) => writeThenRefresh('DELETE', categoryBody.remove(id)),
    onSaveMonthlyAmounts: (id, amounts) => writeThenRefresh('PATCH', categoryBody.monthlyAmounts(id, amounts)),
    onSetDedicatedAccount: (id, accountId) => writeThenRefresh('PATCH', categoryBody.dedicatedAccount(id, accountId)),
    onSaveControlMode: saveControlMode,
  };

  const visible = categories.filter((c) => c.exclude_from_budget || c.landscape === tab);

  return (
    <div>
      <div data-header="category-tabs" className="flex items-end justify-between gap-3 border-b border-slate-200 mb-6">
        <div className="flex gap-6">
          {(['operational', 'capital'] as Landscape[]).map((ls) => (
            <button key={ls} onClick={() => switchTab(ls)}
              className={`pb-3 text-sm font-medium capitalize transition-colors border-b-2 -mb-px ${
                tab === ls
                  ? ls === 'operational' ? 'border-blue-600 text-blue-600' : 'border-violet-600 text-violet-600'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}>
              {ls}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setAdding((open) => !open)} aria-expanded={adding} title="Add category"
          className={`${ADD_STYLE} mb-2`}>
          <Plus size={14} />
          Add
        </button>
      </div>

      {adding && (
        <CategoryAddForm key={tab} landscape={tab} accounts={accounts.filter((a) => a.landscape === tab)}
          onClose={() => setAdding(false)} onAdded={() => { setAdding(false); router.refresh(); }} />
      )}

      {visible.length === 0 ? (
        <p className="text-slate-400 text-sm">No {tab} categories yet.</p>
      ) : (
        <>
          <CategoryGroup rows={visible.filter((c) => c.is_income)} label="Income" row={row} />
          <CategoryGroup rows={visible.filter((c) => !c.is_income)} label="Outcome" row={row} />
        </>
      )}
    </div>
  );
}
