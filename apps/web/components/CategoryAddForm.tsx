'use client';

// The "Add category" form (UX1, decision D1): the same fields, validation, error and POST body as the
// card that used to stand open above the table, now opened by the Add button on the landscape tab row
// and drawn as a panel under it. A panel rather than a dialog: its Allocation control is
// `MonthlyAmountsEditor`, whose phone sheet is portalled to <body>, and a modal dialog would make that
// sheet inert. The landscape is the active tab's, as before; the manager remounts the form when the
// tab changes, which clears it the way switching tabs cleared the account before.

import { useState } from 'react';
import { X } from 'lucide-react';
import type { ControlMode, Landscape } from '@b8/contracts/types';
import { CONTROL_MODES, CONTROL_MODE_LABELS } from '@/lib/categoryControl';
import MonthlyAmountsEditor from './MonthlyAmountsEditor';
import type { AccountOption } from './CategoryControls';
import { categoryBody, categoryRequest } from './categoryRequests';

// 16 px below `sm` (UX1a): iOS Safari zooms the page in on a focused field smaller than that and does
// not zoom back out, which left the list scaled with a sideways scroll after an add. The /travel
// forms use the same `text-base sm:text-sm` (`LoyaltyAddPanel`); the desktop size is unchanged.
const INPUT = 'border border-slate-200 rounded-lg px-3 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/10';
const LABEL = 'text-xs font-medium text-slate-500';

export default function CategoryAddForm({ landscape, accounts, onClose, onAdded }: {
  landscape: Landscape;
  /** The active landscape's accounts, the dedicated-account choices. */
  accounts: AccountOption[];
  onClose: () => void;
  /** After a successful POST: the manager closes the panel and refreshes the page. */
  onAdded: () => void;
}) {
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('');
  const [monthlyAmounts, setMonthlyAmounts] = useState<number[] | null>(null);
  const [isIncome, setIsIncome] = useState(false);
  const [dedicatedAccountId, setDedicatedAccountId] = useState<string>('');
  const [controlMode, setControlMode] = useState<ControlMode>('fixed');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const title = `Add ${landscape.charAt(0).toUpperCase() + landscape.slice(1)} Category`;

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const annualBudget = monthlyAmounts ? monthlyAmounts.reduce((s, n) => s + n, 0) : parseFloat(budget);
    if (!name.trim() || isNaN(annualBudget) || annualBudget < 0) {
      setError('Enter a valid name and amount');
      return;
    }
    setSaving(true);
    setError(null);
    const res = await categoryRequest('POST', categoryBody.add({ name, annualBudget, landscape, isIncome, controlMode, dedicatedAccountId, monthlyAmounts }));
    const data = await res.json();
    if (data.success) {
      setName(''); setBudget(''); setMonthlyAmounts(null); setIsIncome(false); setDedicatedAccountId(''); setControlMode('fixed');
      onAdded();
    } else {
      setError(data.error?.message ?? 'Failed to save');
    }
    setSaving(false);
  }

  return (
    <div data-add-panel className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 sm:p-6 mb-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">{title}</h2>
        <button type="button" aria-label="Close" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-slate-400 hover:text-slate-600">
          <X size={15} />
        </button>
      </div>
      <form onSubmit={handleAdd} className="flex gap-4 items-end flex-wrap">
        <div className="flex flex-col gap-1.5">
          <label className={LABEL}>Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Travel" className={`${INPUT} w-44`} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className={LABEL}>{isIncome ? 'Expected annual ($)' : 'Annual budget ($)'}</label>
          <input
            value={monthlyAmounts ? monthlyAmounts.reduce((s, n) => s + n, 0).toFixed(2) : budget}
            onChange={(e) => setBudget(e.target.value)}
            disabled={Boolean(monthlyAmounts)}
            placeholder="24000"
            type="number"
            min="0"
            title={monthlyAmounts ? 'Derived from the schedule below' : undefined}
            className={`${INPUT} w-32 font-mono disabled:bg-slate-50 disabled:text-slate-400`}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className={LABEL}>Allocation</label>
          <MonthlyAmountsEditor annualBudget={parseFloat(budget) || 0} monthlyAmounts={monthlyAmounts} onSave={async (amounts) => setMonthlyAmounts(amounts)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className={LABEL}>Type</label>
          <div className="flex rounded-lg border border-slate-200 overflow-hidden text-sm">
            <button type="button" onClick={() => setIsIncome(false)}
              className={`px-3 py-2 transition-colors ${!isIncome ? 'bg-slate-900 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}>Outcome</button>
            <button type="button" onClick={() => setIsIncome(true)}
              className={`px-3 py-2 transition-colors ${isIncome ? 'bg-emerald-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}>Income</button>
          </div>
        </div>
        {landscape === 'operational' && !isIncome && (
          <div className="flex flex-col gap-1.5">
            <label className={LABEL}>Control</label>
            <select value={controlMode} onChange={(e) => setControlMode(e.target.value as ControlMode)}
              title="Only Discretionary categories are scored for adherence" className={`${INPUT} w-40 text-slate-700`}>
              {CONTROL_MODES.map((m) => <option key={m} value={m}>{CONTROL_MODE_LABELS[m]}</option>)}
            </select>
          </div>
        )}
        {accounts.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <label className={LABEL}>Dedicated Account</label>
            <select value={dedicatedAccountId} onChange={(e) => setDedicatedAccountId(e.target.value)} className={`${INPUT} w-48 text-slate-700`}>
              <option value="">— none —</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
        )}
        <div className="flex gap-2">
          <button type="submit" disabled={saving}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 text-sm font-medium transition-colors">
            {saving ? 'Saving…' : 'Add'}
          </button>
          <button type="button" onClick={onClose} disabled={saving}
            className="px-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-500 hover:bg-slate-50 disabled:opacity-50">
            Cancel
          </button>
        </div>
        {error && <p className="text-red-500 text-sm self-center">{error}</p>}
      </form>
    </div>
  );
}
