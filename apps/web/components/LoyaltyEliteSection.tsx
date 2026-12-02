'use client';

// The elite section (P8-42e2) — per hotel membership, this year's counted nights against the number
// of nights the person typed as the program's target for the year. Everything arrives as server props:
// the hotel memberships from 42e1's per-membership nights (`loadBookings`), the progress from
// `loadElite`. Nothing is fetched on render; each write is an event handler followed by
// `router.refresh()`.
//
// TWO NUMBERS, NOTHING DERIVED. The line is the counted nights and the target, as the payload carries
// them: no percentage, no nights remaining, no tier and no bar, because none of those would be true
// without a program's own qualifying rules, which nothing here applies. Counted nights of none is a
// dash, never a zero, and a membership with no target for this year shows no line at all, only the
// control to set one.
//
// The palette is the other /travel loyalty components' (`gray-*`, the blue primary button).

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { LoyaltyBookings, LoyaltyElite, LoyaltyEliteProgress, LoyaltyOverview } from '@b8/contracts/loyalty';
import { eliteTargetPath, write } from '@/lib/loyaltyRedemptionClient';

const btn = 'min-h-8 px-3 py-1.5 rounded text-sm disabled:opacity-50';
const field = 'w-24 border border-gray-200 rounded px-2 py-1.5 text-base sm:text-sm bg-white';

/** The progress line: the counted nights (a dash when none) of the typed target. */
const progressText = (p: LoyaltyEliteProgress) => `${p.nightsThisYear ?? '—'} of ${p.targetNights} nights`;

function EliteLine({ membershipId, label, progress }: { membershipId: number; label: string; progress: LoyaltyEliteProgress | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [nights, setNights] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function put(value: unknown) {
    setBusy(true);
    const result = await write('PUT', eliteTargetPath(membershipId), { nights: value });
    setBusy(false);
    if (!result.ok) { setError(result.message); return; }
    setError(null);
    setEditing(false);
    router.refresh();
  }
  // Plain digits go as a JSON whole number; anything else goes as typed and the route refuses it, so
  // the rule (a whole number from 1 through 365) is stated once, on the server.
  const typed = () => (/^[0-9]+$/.test(nights.trim()) ? Number(nights.trim()) : nights);

  return (
    <li className="py-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-gray-900">{label}</span>
        {progress !== null && <span className="text-gray-900">{progressText(progress)}</span>}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        {editing ? (
          <>
            <input aria-label="Target nights this year" placeholder="Nights" inputMode="numeric" value={nights} onChange={(e) => setNights(e.target.value)} className={field} />
            <button type="button" disabled={busy} onClick={() => put(typed())} className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}>
              {busy ? 'Saving…' : 'Save target'}
            </button>
            <button type="button" disabled={busy} onClick={() => setEditing(false)} className={`${btn} bg-gray-100 text-gray-600 hover:bg-gray-200`}>Close</button>
          </>
        ) : (
          <button type="button" disabled={busy} onClick={() => { setNights(''); setEditing(true); }} className={`${btn} bg-gray-100 text-gray-600 hover:bg-gray-200`}>
            {progress === null ? 'Set a target for this year' : 'Change target'}
          </button>
        )}
        {progress !== null && (
          <button type="button" disabled={busy} onClick={() => put(null)} className={`${btn} bg-gray-100 text-gray-600 hover:bg-gray-200`}>
            Clear target
          </button>
        )}
      </div>
      {error && <p className="text-red-500 text-sm">{error}</p>}
    </li>
  );
}

export default function LoyaltyEliteSection({ bookings, elite, overview }: { bookings: LoyaltyBookings; elite: LoyaltyElite; overview: LoyaltyOverview }) {
  if (bookings.nights.length === 0) return null;
  const labelOf = new Map(
    overview.cards.flatMap((c) => c.memberships.map((m) => [m.id, `${c.programName} · ${m.memberDisplayName}`] as const))
  );
  const progressOf = new Map(elite.progress.map((p) => [p.membershipId, p]));
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">Elite progress</h2>
      <div className="border rounded-xl p-4">
        <ul className="divide-y divide-gray-100">
          {bookings.nights.map((n) => (
            <EliteLine key={n.membershipId} membershipId={n.membershipId} label={labelOf.get(n.membershipId) ?? 'Membership'} progress={progressOf.get(n.membershipId) ?? null} />
          ))}
        </ul>
        <p className="mt-2 text-xs text-gray-400">
          Nights are the stays counted above, by the same rule. No program&apos;s own qualifying rules are applied.
        </p>
      </div>
    </section>
  );
}
