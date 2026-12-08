'use client';

// The inactivity rule of one program (P8-42g's form, moved by P8-42i into each membership row's
// expansion on /travel). It is the typed per-program rule that makes a lapse for inactivity knowable at
// all: without a rule no inactivity finding can ever exist, so the form is reachable from every row of
// the program, whether or not anything is due.
//
// It is drawn only when the page passed the expiry payload (the rules arrive in it); with no payload
// nothing is guessed and no form is drawn. A program with a stored rule and no membership has no row,
// so its rule is no longer reachable here (SPEC.md A0.6); a rule with no membership produces no finding.
//
// The write goes through `lib/loyaltyAlertClient.ts`, the one sender of the rule route, in an event
// handler, followed by `router.refresh()`. Only plain digits are sent, as a JSON whole number; the
// range is the server's to refuse, so the rule is stated once.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { saveInactivityRule } from '@/lib/loyaltyAlertClient';

const btn = 'min-h-8 px-3 py-1.5 rounded text-sm disabled:opacity-50';
const field = 'w-20 border border-gray-200 rounded px-2 py-1.5 text-base sm:text-sm bg-white';

export default function LoyaltyInactivityRule({ programId, months }: { programId: number; months: number | null }) {
  const router = useRouter();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function store(value: number | null) {
    setBusy(true);
    const result = await saveInactivityRule(programId, { months: value });
    setBusy(false);
    if (!result.ok) { setError(result.message); return; }
    setError(null);
    setTyped('');
    router.refresh();
  }
  function save() {
    const t = typed.trim();
    if (!/^[0-9]+$/.test(t)) { setError('Type a whole number of months.'); return; }
    void store(Number(t));
  }

  return (
    <div className="text-sm">
      <p className="text-xs text-gray-400">
        Inactivity rule for this program:{' '}
        <span className="text-gray-600">{months === null ? 'No inactivity rule' : `${months} month${months === 1 ? '' : 's'} without activity`}</span>
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <input aria-label="Months without activity" placeholder="Months" inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} className={field} />
        <button type="button" disabled={busy} onClick={save} className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}>
          {busy ? 'Saving…' : 'Save rule'}
        </button>
        <button type="button" disabled={busy || months === null} onClick={() => store(null)} className={`${btn} bg-gray-100 text-gray-600 hover:bg-gray-200`}>
          Clear rule
        </button>
      </div>
      {error && <p className="text-red-500 text-sm">{error}</p>}
    </div>
  );
}
