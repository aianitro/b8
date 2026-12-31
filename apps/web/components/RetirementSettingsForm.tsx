'use client';

// Retirement projection (RT1) — the settings form: birth year and month, the retirement age, the first-withdrawal age, the
// growth rate as a percent, and which investment accounts count (RT3 D1, supersedes RT1 A0-1). Shown inline as the page's
// empty state (prefilled 60 / 65 / 7 with the birth blank) and inside `RetirementEditButton`'s dialog once settings exist.
//
// THE RATE IS TYPED AS A PERCENT AND SAVED AS WHOLE BASIS POINTS by the contract's exact parser, so "7.35" is 735 and never
// the 734 that `7.35 * 100` gives; "7.355" or "7,5" is refused here with a sentence, never rounded. The server applies its
// own rules again (bounds, age order, birth not after this month, only non-liability investment accounts) and its fixed
// sentence is shown inline when it refuses.
//
// ONLY THE OFFERED ACCOUNTS ARE SENT. A linked account that is no longer an investment account, or has become a liability,
// is not offered (the server would refuse it; RT3 D1, supersedes RT1 A0-1), so a save from this form drops that link. That
// is the one way such a link ends; it is never dropped without the household saving.
//
// RT2: TWO MORE FIELDS. The yearly spend is typed in today's dollars and saved as integer cents by the contract's exact
// parser (`dollarsToCents`: digits and one optional dot, never a float multiply, so a typed cents figure is never off by
// one). A BLANK spend is sent as `null`, which means "no drawdown" and gives the RT1 page; a typed 0 is a real zero spend
// (GATES A0-1), so blank and 0 are never the same thing. The inflation rate is typed as a percent, exactly like the growth
// rate. Both are ALWAYS sent, because a PUT replaces the whole form: a field this form left out would be stored as null or
// the default, never kept.
//
// Every field is `text-base sm:text-sm`: 16 px on a phone so iOS does not zoom into the field on focus.
//
// RT9: TWO TABS BELOW THE SPEND (plan/tasks/RT9-retirement-ssa-benefits). "Accounts" holds the linked-account list exactly
// as before; "SSA benefits" holds a "Claim at" age and nine monthly amounts, one per claim age 62 to 70, typed by hand in
// today's dollars. Both panels stay MOUNTED (the inactive one is only `hidden`), so a value typed on one tab survives a
// switch to the other, and the one Save sends both. The tabs follow the WAI-ARIA tabs pattern: one tab stop (roving
// tabIndex), ArrowLeft and ArrowRight wrap, Home and End jump, and moving also selects, because the panels are cheap and
// already rendered. The error line sits OUTSIDE both panels so a refusal is visible on either tab; a refused amount
// switches to the SSA tab so the field it names is on screen. A blank amount is sent as `null` and never as 0, and the
// parse (`parseSsaForm` in lib/retirementView.ts) holds each amount to the MONTHLY bound on its own, because the shared
// dollars parser's ceiling is the yearly spend's. A chosen claim age whose amount is blank is allowed (the household may
// pick the age first); a hint says no benefit is used until that amount is typed.
//
// RT12: ONE MORE FIELD, the balance age (plan/tasks/RT12-retirement-balance-at-age). It sits in the main grid directly
// after "First withdrawal at age", spanning both columns like the spend, and on no tab, because it shapes the headline row
// rather than the accounts or the benefits. It is typed as a whole number exactly like the other ages (`whole`), and it is
// checked here against the TYPED retirement age and 100 before anything is sent: the server would refuse the same body, but
// its sentence names the contract's rule, while this one tells the household what to type. The PUT body ALWAYS carries
// `balanceAge`: an omitted one would be stored as 88 (PUT replaces the whole form), silently undoing a saved age.

import { useId, useRef, useState, useTransition, type KeyboardEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  RETIREMENT_MAX_AGE,
  RETIREMENT_MIN_AGE,
  RETIREMENT_SSA_AGES,
  dollarsToCents,
  percentToBasisPoints,
  type RetirementAccountChoice,
  type RetirementSettings,
} from '@b8/contracts/retirement';
import {
  RETIREMENT_MONTH_NAMES,
  parseSsaForm,
  retirementDrawdownFormValues,
  retirementFormValues,
  retirementSsaFormValues,
  ssaBlankHint,
  type RetirementDrawdownFormValues,
  type RetirementFormValues,
  type RetirementSsaFormValues,
  type SsaBenefitKey,
} from '@/lib/retirementView';

const FIELD = 'min-h-11 w-full min-w-0 rounded-lg border border-slate-200 px-3 text-slate-900 text-base sm:text-sm sm:min-h-0 sm:py-1.5';
const LABEL = 'grid min-w-0 gap-1 text-xs text-slate-500';

/** RT9: the two tabs, in their on-screen order. */
const TABS = [
  { id: 'accounts', label: 'Accounts' },
  { id: 'ssa', label: 'SSA benefits' },
] as const;
type TabId = (typeof TABS)[number]['id'];

/** A whole number typed into a field, or NaN (the server's schema refuses NaN as not an integer). */
const whole = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : Number.NaN);

/** RT12: the fixed refusal sentence for a balance age that is not a whole number from the retirement age to 100. */
const BALANCE_AGE_REFUSAL = 'Type the balance age as a whole number from the retirement age up to 100.';

/** The typed spend: null when blank (no drawdown), integer cents, or undefined when it does not parse. */
function annualSpendCents(text: string): number | null | undefined {
  const t = text.trim();
  if (t === '') return null;
  const parsed = dollarsToCents(t);
  return parsed.ok ? parsed.cents : undefined;
}

/** What one Save ended in: saved, or the sentence to show (and, for a refused amount, the tab that holds it). */
export type RetirementSubmitOutcome = { ok: true } | { ok: false; message: string; tab?: TabId };

/**
 * One Save, outside React so it is unit-tested with a stubbed fetch (RT12-U14; the repo has no DOM renderer). Every field is
 * checked in on-screen order and the first refusal is returned WITHOUT calling fetch; only a body that passed all of them
 * is sent, and `onSending` runs just before it is. RT12 moved this out of the component unchanged apart from the balance
 * age: the sentences, their order and the body's other keys are the RT1, RT2 and RT9 ones.
 */
export async function submitRetirementSettings(
  form: { values: RetirementFormValues & RetirementDrawdownFormValues; ssa: RetirementSsaFormValues; offered: ReadonlySet<string> },
  onSending: () => void = () => {},
): Promise<RetirementSubmitOutcome> {
  const { values, ssa, offered } = form;
  // RT12: judged against the typed retirement age. A retirement age that does not parse leaves only the 18..100 bounds
  // here; the server then refuses the retirement age itself.
  const balanceAge = whole(values.balanceAge);
  const retirementAge = whole(values.retirementAge);
  if (
    !Number.isInteger(balanceAge) ||
    balanceAge < RETIREMENT_MIN_AGE ||
    balanceAge > RETIREMENT_MAX_AGE ||
    (Number.isInteger(retirementAge) && balanceAge < retirementAge)
  ) {
    return { ok: false, message: BALANCE_AGE_REFUSAL };
  }
  const rate = percentToBasisPoints(values.rate.trim());
  if (!rate.ok) return { ok: false, message: 'Type the growth rate as a percent from 0 to 25, with at most two decimals, like 7 or 7.25.' };
  const inflation = percentToBasisPoints(values.inflation.trim());
  if (!inflation.ok) return { ok: false, message: 'Type the inflation rate as a percent from 0 to 25, with at most two decimals, like 3 or 2.5.' };
  const spend = annualSpendCents(values.spend);
  if (spend === undefined) {
    return { ok: false, message: 'Type the yearly spend in dollars as digits with at most two decimals and no dollar sign or commas, or leave it blank.' };
  }
  const ssaParsed = parseSsaForm(ssa);
  if (!ssaParsed.ok) return { ok: false, message: ssaParsed.message, tab: 'ssa' };
  onSending();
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
        annualSpendCents: spend,
        inflationBp: inflation.bp,
        ssaClaimAge: ssaParsed.ssaClaimAge,
        ssaBenefits: ssaParsed.ssaBenefits,
        // RT12: always sent; an omitted one would be stored as the default (see the header).
        balanceAge,
        accountIds: values.accountIds.filter((id) => offered.has(id)),
      }),
    });
    const json = (await res.json().catch(() => null)) as { success?: boolean; error?: { message?: string } } | null;
    if (!res.ok || !json?.success) return { ok: false, message: json?.error?.message ?? 'That did not save. Try again.' };
    return { ok: true };
  } catch (e) {
    return { ok: false, message: e instanceof Error && e.message !== 'Failed to fetch' ? e.message : 'The server could not be reached. Try again.' };
  }
}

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
  const initial = { ...retirementFormValues(settings), ...retirementDrawdownFormValues(settings) };
  const [values, setValues] = useState(initial);
  const spendHint = useId();
  const balanceHint = useId();
  const ids = useId();
  const [ssa, setSsa] = useState(() => retirementSsaFormValues(settings));
  const [tab, setTab] = useState<TabId>('accounts');
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({ accounts: null, ssa: null });
  const tabId = (t: TabId) => `${ids}-tab-${t}`;
  const panelId = (t: TabId) => `${ids}-panel-${t}`;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;
  const offered = new Set(accounts.map((a) => a.id));
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }));

  function setBenefit(key: SsaBenefitKey, text: string) {
    setSsa((v) => ({ ...v, ssaBenefits: { ...v.ssaBenefits, [key]: text } }));
  }

  /** Selects a tab and moves focus to it (the roving tab stop follows the selection). */
  function selectTab(t: TabId) {
    setTab(t);
    tabRefs.current[t]?.focus();
  }

  function onTabKey(e: KeyboardEvent<HTMLDivElement>) {
    const i = TABS.findIndex((t) => t.id === tab);
    const next =
      e.key === 'ArrowRight' ? (i + 1) % TABS.length
        : e.key === 'ArrowLeft' ? (i - 1 + TABS.length) % TABS.length
          : e.key === 'Home' ? 0
            : e.key === 'End' ? TABS.length - 1
              : null;
    if (next === null) return;
    e.preventDefault();
    selectTab(TABS[next].id);
  }

  function toggle(id: string, on: boolean) {
    setValues((v) => ({ ...v, accountIds: on ? [...v.accountIds, id] : v.accountIds.filter((x) => x !== id) }));
  }

  async function save() {
    if (saving) return;
    const outcome = await submitRetirementSettings({ values, ssa, offered }, () => {
      setSaving(true);
      setError(null);
    });
    setSaving(false);
    if (!outcome.ok) {
      if (outcome.tab) setTab(outcome.tab);
      setError(outcome.message);
      return;
    }
    onSaved?.();
    startRefresh(() => router.refresh());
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
          First withdrawal at age
          <input required inputMode="numeric" autoComplete="off" value={values.withdrawalAge} onChange={set('withdrawalAge')} className={FIELD} />
        </label>
        <label className={`${LABEL} col-span-2`}>
          Show balance at age
          <input required inputMode="numeric" autoComplete="off" value={values.balanceAge} onChange={set('balanceAge')}
            aria-describedby={balanceHint} className={FIELD} />
          <span id={balanceHint} className="text-xs text-slate-400">Whole years, from the retirement age to 100. Shown as the card &quot;Balance at N&quot;.</span>
        </label>
        <label className={LABEL}>
          Growth per year, %
          <input required inputMode="decimal" autoComplete="off" value={values.rate} onChange={set('rate')} className={FIELD} />
        </label>
        <label className={LABEL}>
          Inflation per year, %
          <input required inputMode="decimal" autoComplete="off" value={values.inflation} onChange={set('inflation')} className={FIELD} />
        </label>
        <label className={`${LABEL} col-span-2`}>
          Yearly spend from retirement, in today&apos;s dollars
          <input inputMode="decimal" autoComplete="off" placeholder="Blank for growth only" value={values.spend} onChange={set('spend')}
            aria-describedby={spendHint} className={FIELD} />
          <span id={spendHint} className="text-xs text-slate-400">Rises with inflation, compounded monthly from today. Leave blank to project growth only.</span>
        </label>
      </div>

      <div className="grid gap-3">
        <div role="tablist" aria-label="Retirement settings sections" onKeyDown={onTabKey} className="flex gap-1 border-b border-slate-200">
          {TABS.map((t) => (
            <button key={t.id} ref={(el) => { tabRefs.current[t.id] = el; }} type="button" role="tab" id={tabId(t.id)}
              aria-selected={tab === t.id} aria-controls={panelId(t.id)} tabIndex={tab === t.id ? 0 : -1}
              onClick={() => selectTab(t.id)}
              className={`-mb-px min-h-11 border-b-2 px-3 text-sm sm:min-h-0 sm:py-1.5 ${
                tab === t.id ? 'border-slate-900 font-medium text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}>
              {t.label}
            </button>
          ))}
        </div>

        <div role="tabpanel" id={panelId('accounts')} aria-labelledby={tabId('accounts')} hidden={tab !== 'accounts'}>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-xs text-slate-500">Investment accounts to project</legend>
            {accounts.length === 0 ? (
              <p className="text-sm text-slate-500">No investment account is on the Accounts page yet.</p>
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
        </div>

        <div role="tabpanel" id={panelId('ssa')} aria-labelledby={tabId('ssa')} hidden={tab !== 'ssa'} className="grid gap-3">
          <label className={LABEL}>
            Claim at
            <select value={ssa.ssaClaimAge} onChange={(e) => setSsa((v) => ({ ...v, ssaClaimAge: e.target.value }))} className={FIELD}>
              <option value="">Not claiming</option>
              {RETIREMENT_SSA_AGES.map((age) => <option key={age} value={String(age)}>{age}</option>)}
            </select>
          </label>
          {ssa.ssaClaimAge !== '' && ssa.ssaBenefits[`age${ssa.ssaClaimAge}` as SsaBenefitKey]?.trim() === '' ? (
            <p role="status" className="text-xs text-slate-500">{ssaBlankHint(Number(ssa.ssaClaimAge))}</p>
          ) : null}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {RETIREMENT_SSA_AGES.map((age) => {
              const key = `age${age}` as SsaBenefitKey;
              return (
                <label key={age} className={LABEL}>
                  Age {age}
                  <input inputMode="decimal" autoComplete="off" placeholder="Blank" value={ssa.ssaBenefits[key]}
                    onChange={(e) => setBenefit(key, e.target.value)} className={FIELD} />
                  <span className="text-xs text-slate-400">a month, in today&apos;s dollars</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>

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
