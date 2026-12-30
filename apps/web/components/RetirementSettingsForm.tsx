'use client';

// Retirement projection (RT1) — the settings form: birth year and month, the retirement age, the first-withdrawal age, the
// growth rate as a percent, and which retirement accounts count. Shown inline as the page's empty state (prefilled 60 / 65 /
// 7 with the birth blank) and inside `RetirementEditButton`'s dialog once settings exist.
//
// THE RATE IS TYPED AS A PERCENT AND SAVED AS WHOLE BASIS POINTS by the contract's exact parser, so "7.35" is 735 and never
// the 734 that `7.35 * 100` gives; "7.355" or "7,5" is refused here with a sentence, never rounded. The server applies its
// own rules again (bounds, age order, birth not after this month, only retirement accounts) and its fixed sentence is shown
// inline when it refuses.
//
// ONLY THE OFFERED ACCOUNTS ARE SENT. A linked account whose subtype has since left the retirement list is not offered (the
// server would refuse it), so a save from this form drops that link. That is the one way such a link ends; it is never
// dropped without the household saving.
//
// Every field is `text-base sm:text-sm`: 16 px on a phone so iOS does not zoom into the field on focus.

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { percentToBasisPoints, type RetirementAccountChoice, type RetirementSettings } from '@b8/contracts/retirement';
import { RETIREMENT_MONTH_NAMES, retirementFormValues } from '@/lib/retirementView';

const FIELD = 'min-h-11 w-full min-w-0 rounded-lg border border-slate-200 px-3 text-slate-900 text-base sm:text-sm sm:min-h-0 sm:py-1.5';
const LABEL = 'grid min-w-0 gap-1 text-xs text-slate-500';

/** A whole number typed into a field, or NaN (the server's schema refuses NaN as not an integer). */
const whole = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : Number.NaN);

export default function RetirementSettingsForm({
  settings,
  accounts,
  onSaved,
}: {
  settings: RetirementSettings | null;
  accounts: RetirementAccountChoice[];
  onSaved?: () => void;
}) {
  const router = useRouter();
  const initial = retirementFormValues(settings);
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;
  const offered = new Set(accounts.map((a) => a.id));
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }));

  function toggle(id: string, on: boolean) {
    setValues((v) => ({ ...v, accountIds: on ? [...v.accountIds, id] : v.accountIds.filter((x) => x !== id) }));
  }

  async function save() {
    if (saving) return;
    const rate = percentToBasisPoints(values.rate.trim());
    if (!rate.ok) {
      setError('Type the growth rate as a percent from 0 to 25, with at most two decimals, like 7 or 7.25.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/retirement', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          birthYear: whole(values.birthYear),
          birthMonth: whole(values.birthMonth),
          retirementAge: whole(values.retirementAge),
          withdrawalAge: whole(values.withdrawalAge),
          growthBp: rate.bp,
          accountIds: values.accountIds.filter((id) => offered.has(id)),
        }),
      });
      const json = (await res.json().catch(() => null)) as { success?: boolean; error?: { message?: string } } | null;
      if (!res.ok || !json?.success) throw new Error(json?.error?.message ?? 'That did not save. Try again.');
      onSaved?.();
      startRefresh(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error && e.message !== 'Failed to fetch' ? e.message : 'The server could not be reached. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="grid grid-cols-2 gap-3">
        <label className={LABEL}>
          Birth month
          <select required value={values.birthMonth} onChange={set('birthMonth')} className={FIELD}>
            <option value="">Month</option>
            {RETIREMENT_MONTH_NAMES.map((name, i) => <option key={name} value={String(i + 1)}>{name}</option>)}
          </select>
        </label>
        <label className={LABEL}>
          Birth year
          <input required inputMode="numeric" autoComplete="off" placeholder="Year" value={values.birthYear} onChange={set('birthYear')} className={FIELD} />
        </label>
        <label className={LABEL}>
          Retirement age
          <input required inputMode="numeric" autoComplete="off" value={values.retirementAge} onChange={set('retirementAge')} className={FIELD} />
        </label>
        <label className={LABEL}>
          First 401k withdrawal at age
          <input required inputMode="numeric" autoComplete="off" value={values.withdrawalAge} onChange={set('withdrawalAge')} className={FIELD} />
        </label>
        <label className={LABEL}>
          Growth per year, %
          <input required inputMode="decimal" autoComplete="off" value={values.rate} onChange={set('rate')} className={FIELD} />
        </label>
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-xs text-slate-500">Retirement accounts to project</legend>
        {accounts.length === 0 ? (
          <p className="text-sm text-slate-500">No 401k, IRA or Roth account is on the Accounts page yet.</p>
        ) : (
          accounts.map((a) => (
            <label key={a.id} className="flex min-h-11 items-center gap-2 text-sm text-slate-700 sm:min-h-0">
              <input type="checkbox" checked={values.accountIds.includes(a.id)} onChange={(e) => toggle(a.id, e.target.checked)}
                className="size-4 text-base sm:text-sm" />
              <span className="min-w-0 break-words">{a.name}</span>
              {a.subtype ? <span className="text-xs text-slate-400">{a.subtype}</span> : null}
            </label>
          ))
        )}
      </fieldset>

      {error ? <p className="text-red-500 text-sm">{error}</p> : null}
      <div>
        <button type="submit" disabled={busy}
          className="min-h-11 rounded-lg bg-slate-900 px-4 text-sm text-white hover:bg-slate-700 disabled:opacity-50 sm:min-h-0 sm:py-2">
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}
