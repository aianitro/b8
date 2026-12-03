'use client';

// The expiry section (P8-42g) — what is about to be lost on a membership, soonest first, and the typed
// per-program rules that make a lapse for inactivity knowable at all. Everything arrives as server
// props: the findings and rules from `loadLoyaltyExpiry`, names from the overview the board already
// has. Nothing is requested on render; a rule write is an event handler, through
// `lib/loyaltyAlertClient.ts`, followed by `router.refresh()`.
//
// IT ALWAYS RENDERS when the board passes its payload, because the rule form must be reachable while
// nothing is due — without a typed rule no inactivity finding can ever exist.
//
// THE WORDS OF A FINDING ARE `findingPhrase`'s (lib/domain/loyaltyAlerts.ts), shared with the
// dashboard card so the two say the same thing. Beside the phrase: the program and member names, the
// due date, an instrument's own typed description, and for a lapse the activity date it was counted
// from. No figure of any kind is shown: not the points at risk, not how many findings exist.
//
// This is not the reading queue's panel: that one is a to-do list of mail readings with its own
// actions, and it is untouched. Nothing here can be dismissed or snoozed; a finding ends when its
// data changes.
//
// The palette is the other /travel loyalty components' (`gray-*`, the blue primary button), with the
// amber warning text of the uiux-promax tokens for the phrase.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { LoyaltyExpiry, LoyaltyFinding, LoyaltyOverview } from '@b8/contracts/loyalty';
import { findingPhrase } from '@/lib/domain/loyaltyAlerts';
import { saveInactivityRule } from '@/lib/loyaltyAlertClient';

const btn = 'min-h-8 px-3 py-1.5 rounded text-sm disabled:opacity-50';
const field = 'w-20 border border-gray-200 rounded px-2 py-1.5 text-base sm:text-sm bg-white';

function FindingLine({ finding, label }: { finding: LoyaltyFinding; label: string | null }) {
  return (
    <li className="py-2 text-sm">
      {label !== null && <div className="text-gray-900">{label}</div>}
      <div className="text-amber-600">{findingPhrase(finding)}</div>
      <div className="text-xs text-gray-400">
        {finding.description !== null && <span className="mr-2">{finding.description}</span>}
        <span className="mr-2">{finding.kind === 'certificate_missing' ? 'Expected by' : 'Due'} {finding.dueOn}</span>
        {finding.lastActivityOn !== null && <span>Last activity {finding.lastActivityOn}</span>}
      </div>
    </li>
  );
}

function RuleLine({ programId, name, months }: { programId: number; name: string; months: number | null }) {
  const router = useRouter();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(value: number | null) {
    setBusy(true);
    const result = await saveInactivityRule(programId, { months: value });
    setBusy(false);
    if (!result.ok) { setError(result.message); return; }
    setError(null);
    setTyped('');
    router.refresh();
  }
  // Only plain digits are sent, as a JSON whole number; the range (one month to the contract's
  // maximum) is the server's to refuse, so the rule is stated once.
  function save() {
    const t = typed.trim();
    if (!/^[0-9]+$/.test(t)) { setError('Type a whole number of months.'); return; }
    void send(Number(t));
  }

  return (
    <li className="py-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-gray-900">{name}</span>
        <span className="text-gray-600">{months === null ? 'No inactivity rule' : `${months} month${months === 1 ? '' : 's'} without activity`}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <input aria-label="Months without activity" placeholder="Months" inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} className={field} />
        <button type="button" disabled={busy} onClick={save} className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}>
          {busy ? 'Saving…' : 'Save rule'}
        </button>
        <button type="button" disabled={busy || months === null} onClick={() => send(null)} className={`${btn} bg-gray-100 text-gray-600 hover:bg-gray-200`}>
          Clear rule
        </button>
      </div>
      {error && <p className="text-red-500 text-sm">{error}</p>}
    </li>
  );
}

export default function LoyaltyExpirySection({ expiry, overview }: { expiry: LoyaltyExpiry; overview: LoyaltyOverview }) {
  const labelOf = new Map(
    overview.cards.flatMap((c) => c.memberships.map((m) => [m.id, `${c.programName} · ${m.memberDisplayName}`] as const))
  );
  const nameOf = new Map(overview.programs.map((p) => [p.id, p.name]));
  const monthsOf = new Map(expiry.rules.map((r) => [r.programId, r.months]));
  // The programs somebody holds, then any other program that still has a rule (so it can be cleared).
  const ruled = [...new Set([...overview.cards.map((c) => c.programId), ...expiry.rules.map((r) => r.programId)])]
    .filter((id) => nameOf.has(id));
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">Expiry watch</h2>
      <div className="border rounded-xl p-4">
        {expiry.findings.length === 0 ? (
          <p className="text-sm text-gray-400">Nothing is close to expiring</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {expiry.findings.map((f) => (
              <FindingLine key={`${f.kind}-${f.instrumentId ?? f.membershipId}`} finding={f} label={labelOf.get(f.membershipId) ?? null} />
            ))}
          </ul>
        )}
        {expiry.hasMore && <p className="mt-2 text-xs text-gray-400">Showing the soonest findings only.</p>}
        <h3 className="mt-4 mb-1 text-xs font-medium text-gray-400">Inactivity rules</h3>
        {ruled.length > 0 && (
          <ul className="divide-y divide-gray-100">
            {ruled.map((id) => <RuleLine key={id} programId={id} name={nameOf.get(id) ?? ''} months={monthsOf.get(id) ?? null} />)}
          </ul>
        )}
      </div>
    </section>
  );
}
