'use client';

// Loyalty (P8-42a) — adding things on /travel: a household member, a program the catalog lacks, a
// membership, a certificate or credit. One small form at a time.
//
// P8-42i: the row of four add buttons left the top of the page. One "Add" control opens a small menu
// of the same four choices, and a choice opens the same form as before, with the same POST path and
// body keys, in a panel under the control. Nothing is drawn above the table but the one button until it
// is tapped.
//
// THE APP'S ADD STYLE (P8-42i13, owner decision): the control sits at the right end of the tab row
// (`TravelBoard`) and its opener is the same outlined slate button as the add openers on /accounts and
// /properties (`AddAccountForm`, `AddPropertyForm`): the class string is theirs verbatim, with a 14 px
// `Plus` before the label. Below `sm` the four tab labels and a worded button do not fit on one 390 px
// row (measured in the task's EVIDENCE.md), so there the label is visually hidden and the button is a
// 36 px square icon; its accessible name is `Add` at every width. The menu and the form open under the
// button, right-aligned to it, which is the right edge of the page's content, so they stay on screen.
//
// A member number typed here is sent once and never shown again unmasked; a refusal shows the
// server's message, which never repeats it.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import type { LoyaltyOverview } from '@b8/contracts/loyalty';
import { send } from './LoyaltyRequest';
import { INSTRUMENT_KIND_LABEL } from './LoyaltyInstrumentList';

type Mode = 'member' | 'program' | 'membership' | 'instrument';
const TITLE: Record<Mode, string> = { member: 'Person', program: 'Program', membership: 'Membership', instrument: 'Certificate' };
/** The add openers' style on /accounts and /properties (`AddAccountForm`, `AddPropertyForm`), verbatim. */
export const ADD_STYLE = 'flex items-center gap-1 px-3 py-2 text-sm text-slate-500 hover:text-slate-700 border border-slate-200 hover:border-slate-300 rounded-lg transition-colors';
const field = 'mt-1 block w-full border border-gray-200 rounded px-2 py-1.5 text-base sm:text-sm text-gray-900 bg-white';

export default function LoyaltyAddPanel({ overview }: { overview: LoyaltyOverview }) {
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [mode, setMode] = useState<Mode | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    const optional = (k: string) => (text(k) === '' ? null : text(k));
    const [path, body] =
      mode === 'member' ? ['/api/v1/loyalty/members', { displayName: text('displayName') }]
      : mode === 'program' ? ['/api/v1/loyalty/programs', { name: text('name'), kind: text('kind'), defaultUnit: text('defaultUnit') }]
      : mode === 'membership' ? ['/api/v1/loyalty/memberships', {
          memberId: Number(text('memberId')), programId: Number(text('programId')),
          memberNumber: optional('memberNumber'), tier: optional('tier'),
        }]
      : ['/api/v1/loyalty/instruments', {
          membershipId: Number(text('membershipId')), kind: text('kind'), description: text('description'),
          issuedOn: optional('issuedOn'), expiresOn: optional('expiresOn'),
        }];
    setSaving(true);
    setError(null);
    const result = await send('POST', path, body);
    setSaving(false);
    if (!result.ok) { setError(result.message); return; }
    setMode(null);
    router.refresh();
  }

  const memberships = overview.cards.flatMap((c) => c.memberships.map((m) => ({ id: m.id, label: `${c.programName} · ${m.memberDisplayName}` })));

  return (
    <div className="relative">
      <button type="button" aria-expanded={menu || mode !== null} aria-haspopup="menu" aria-label="Add"
        onClick={() => { setMenu(!(menu || mode !== null)); setMode(null); setError(null); }}
        className={`${ADD_STYLE} max-sm:size-9 max-sm:justify-center max-sm:p-0`}>
        <Plus size={14} aria-hidden="true" />
        <span className="max-sm:sr-only">Add</span>
      </button>
      {menu && (
        <div role="menu" className="absolute right-0 z-20 mt-2 grid w-44 rounded-xl border border-gray-200 bg-white p-1 shadow-lg">
          {(Object.keys(TITLE) as Mode[]).map((m) => (
            <button key={m} type="button" role="menuitem" onClick={() => { setMode(m); setMenu(false); setError(null); }}
              className="min-h-8 rounded px-3 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-100">
              {TITLE[m]}
            </button>
          ))}
        </div>
      )}
      {mode !== null && (
        <form key={mode} onSubmit={submit} className="absolute right-0 z-20 mt-2 grid w-[min(32rem,calc(100vw-2rem))] gap-3 sm:grid-cols-2 border border-gray-200 rounded-xl p-4 bg-white shadow-lg">
          {mode === 'member' && <label className="text-xs text-gray-400 sm:col-span-2">Name<input name="displayName" required className={field} /></label>}
          {mode === 'program' && <>
            <label className="text-xs text-gray-400 sm:col-span-2">Program name<input name="name" required className={field} /></label>
            <label className="text-xs text-gray-400">Kind<select name="kind" className={field}>{['airline', 'hotel', 'card_currency', 'travel_cash', 'car', 'other'].map((k) => <option key={k}>{k}</option>)}</select></label>
            <label className="text-xs text-gray-400">Default unit<select name="defaultUnit" className={field}>{['points', 'miles', 'nights', 'usd'].map((u) => <option key={u}>{u}</option>)}</select></label>
          </>}
          {mode === 'membership' && <>
            <label className="text-xs text-gray-400">Person<select name="memberId" required className={field}>{overview.members.map((m) => <option key={m.id} value={m.id}>{m.displayName}</option>)}</select></label>
            <label className="text-xs text-gray-400">Program<select name="programId" required className={field}>{overview.programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label className="text-xs text-gray-400">Member number<input name="memberNumber" autoComplete="off" className={field} /></label>
            <label className="text-xs text-gray-400">Tier<input name="tier" className={field} /></label>
          </>}
          {mode === 'instrument' && <>
            <label className="text-xs text-gray-400 sm:col-span-2">Membership<select name="membershipId" required className={field}>{memberships.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
            <label className="text-xs text-gray-400">Kind<select name="kind" className={field}>{Object.entries(INSTRUMENT_KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="text-xs text-gray-400">Description<input name="description" required className={field} /></label>
            <label className="text-xs text-gray-400">Issued<input name="issuedOn" type="date" className={field} /></label>
            <label className="text-xs text-gray-400">Expires<input name="expiresOn" type="date" className={field} /></label>
          </>}
          <div className="sm:col-span-2 flex items-center gap-3">
            <button type="submit" disabled={saving} className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm disabled:opacity-50">
              {saving ? 'Saving…' : `Add ${TITLE[mode].toLowerCase()}`}
            </button>
            <button type="button" onClick={() => { setMode(null); setError(null); }} className="px-3 py-2 text-sm text-gray-500">
              Cancel
            </button>
            {error && <p className="text-red-500 text-sm">{error}</p>}
          </div>
        </form>
      )}
    </div>
  );
}
