'use client';

// Places (PL1) — the members of /places as one compact row of chips under the map (owner option C,
// A6): each chip is the member's pin (colour and initial, as on the map), their name, and their three
// counts in short form, "2 · 1 · 0", with the full sentence ("2 of 195 countries · 1 of 51 states ·
// 0 of 63 parks") for assistive technology. Three chips wrap to at most two lines at 390 px.
//
// THE COLOUR IS CHANGED FROM THE CHIP ITSELF: a native select lies, transparent, over the whole chip,
// so a tap on it opens the platform's own picker. It keeps `text-base sm:text-sm` (16 px on a phone,
// so iOS does not zoom) and the chip is at least 44 px tall below `sm`. A colour another member holds is a disabled
// option, so two people never share one; the route refuses it too.
//
// THE COUNTS ARE THE SERVER'S. They arrive in the payload and are only put into words here; after a
// colour change the page refreshes and everything comes back from the server (SPEC.md S12).

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { PIN_PALETTE, pinInitial, type PinColor, type PlaceMember } from '@b8/contracts/places';
import { countsText } from '@/lib/places/pins';
import { placesRequest } from '@/lib/places/client';

function MemberChip({ member, members, onError }: { member: PlaceMember; members: PlaceMember[]; onError: (message: string | null) => void }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const busy = saving || refreshing;
  const colour = PIN_PALETTE.find((c) => c.key === member.pinColor) ?? PIN_PALETTE[0];
  const t = countsText(member);
  async function change(pinColor: PinColor) {
    setSaving(true);
    onError(null);
    try {
      await placesRequest('PATCH', `/api/v1/places/members/${member.id}`, { pinColor });
      startRefresh(() => router.refresh());
    } catch (e) {
      onError(e instanceof Error ? e.message : 'That did not save. Try again.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <li data-member-chip={member.id}
      className="relative flex min-h-11 min-w-0 items-center gap-1.5 rounded-full border border-gray-200 py-1 pl-1.5 pr-2.5 hover:bg-gray-50 sm:min-h-0">
      <span aria-hidden="true" data-swatch={member.id} style={{ backgroundColor: colour.hex, color: colour.ink }}
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold leading-none ring-2 ring-white ${busy ? 'opacity-50' : ''}`}>
        {pinInitial(member.displayName)}
      </span>
      <span className="min-w-0 max-w-[8rem] truncate text-sm font-medium text-gray-900">{member.displayName}</span>
      <span aria-hidden="true" className="whitespace-nowrap text-xs tabular-nums text-gray-500">
        {member.counts.countries} · {member.counts.states} · {member.counts.parks}
      </span>
      <span data-counts={member.id} className="sr-only">{`${t.countries} · ${t.states} · ${t.parks}`}</span>
      {busy ? <span className="sr-only">Saving…</span> : null}
      {/* The whole chip is the colour picker's target: a transparent native select over it. */}
      <select
        data-colour-select={member.id}
        aria-label={`Pin colour for ${member.displayName}`}
        title="Change pin colour"
        value={member.pinColor}
        disabled={busy}
        onChange={(e) => change(e.target.value as PinColor)}
        className="absolute -inset-px cursor-pointer appearance-none rounded-full opacity-0 text-base sm:text-sm disabled:cursor-wait"
      >
        {PIN_PALETTE.map((c) => (
          <option key={c.key} value={c.key} disabled={members.some((o) => o.id !== member.id && o.pinColor === c.key)}>
            {c.label}
          </option>
        ))}
      </select>
    </li>
  );
}

export default function PlacesMembers({ members }: { members: PlaceMember[] }) {
  const [error, setError] = useState<string | null>(null);
  if (members.length === 0) {
    return <p className="mb-4 text-sm text-gray-400">No household members yet. Add a member on Nights &amp; Miles, then come back to mark places.</p>;
  }
  return (
    <div className="mb-4">
      <ul aria-label="Household members, with countries, states and parks visited" className="flex flex-wrap gap-2">
        {members.map((m) => <MemberChip key={m.id} member={m} members={members} onError={setError} />)}
      </ul>
      <p className="mt-1 text-xs text-gray-400">Counts are countries · states · parks. Tap a name to change its pin colour.</p>
      {error ? <p className="mt-1 text-red-500 text-sm">{error}</p> : null}
    </div>
  );
}
