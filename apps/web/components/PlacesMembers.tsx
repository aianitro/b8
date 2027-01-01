'use client';

// Places (PL1) — the members of /places as one compact row of chips under the map (owner option C,
// A6): each chip is the member's pin (colour only, as on the map), their name, and their three
// counts in short form, "2 · 1 · 0", with the full sentence ("2 of 195 countries · 1 of 51 states ·
// 0 of 63 parks") for assistive technology. PL4: a fourth count, cities, follows parks ("2 · 1 · 0 · 3",
// "… · 3 cities"); a member with none shows 0. PL5: territories have their own count, placed directly after the countries
// ("2 · 1 · 1 · 0 · 3", "2 of 195 countries · 1 of 47 territories · …"); the countries count never includes them.
// Owner 2026-12-30 (supersedes the PL4/PL5 chip counts above): the chip shows three counts again,
// countries · states · parks, with territories added into countries (of 195 + 47); no cities count.
// Three chips wrap to at most two lines at 390 px.
// PWA1 (owner 2026-12-29): below `sm` the name is screen-reader only and the swatch carries the
// member's initial in the palette's ink colour; from `sm` the chip is as before.
// (PL1a: the 44 px swatch target makes each chip wider on a phone, so three chips with longer names
// can take a line each at 390 px; the map stays on the first screen.)
//
// A CHIP IS TWO TARGETS (PL1a). The name and counts are a link that focuses the map on that member
// (`?who=<id>`, keeping the map and the list); on the focused member's chip the same link goes back to
// Everyone, so a second tap undoes the first and no separate control is needed. The focused chip is
// marked `aria-current` and drawn with a dark outline.
//
// THE COLOUR IS CHANGED FROM THE SWATCH: a native select lies, transparent, over the swatch's own box
// only, so a tap on the circle opens the platform's own picker and a tap on the name follows the link.
// The select is the link's sibling, never inside it: an interactive control inside a link is invalid
// HTML and the tap would do both. Below `sm` the swatch's box is 44 px square around the 20 px circle,
// so it is still a full touch target; from `sm` it shrinks to the circle. The select keeps
// `text-base sm:text-sm` (16 px on a phone, so iOS does not zoom). A colour another member holds is a
// disabled option, so two people never share one; the route refuses it too.
//
// THE COUNTS ARE THE SERVER'S. They arrive in the payload and are only put into words here; after a
// colour change the page refreshes and everything comes back from the server (SPEC.md S12).

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PIN_PALETTE, type PinColor, type PlaceBucketKey, type PlaceMapView, type PlaceMember } from '@b8/contracts/places';
import { countsText } from '@/lib/places/pins';
import { placesHref } from '@/lib/places/params';
import { placesRequest } from '@/lib/places/client';

interface ChipView {
  map: PlaceMapView;
  bucket: PlaceBucketKey;
  /** TV1b: the Travel page's open tab and roll-up year, kept by the chip's link. TR1j: `null` is All years, written as no `year`. */
  tab?: 'upcoming' | 'ongoing' | 'past' | 'all';
  year?: number | null;
  /** The focused member's id, already resolved by the page, or `null` for Everyone. */
  who: number | null;
}

/** PWA1: the first letter of the member's name, drawn inside the swatch on a phone in place of the name. */
function initialOf(name: string): string {
  return (Array.from(name.trim())[0] ?? '?').toLocaleUpperCase();
}

function MemberChip({ member, members, view, onError }: { member: PlaceMember; members: PlaceMember[]; view: ChipView; onError: (message: string | null) => void }) {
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
  const focused = view.who === member.id;
  return (
    <li data-member-chip={member.id} data-focused={focused ? 'true' : undefined}
      className={`flex min-h-11 min-w-0 items-center rounded-full border pr-2.5 hover:bg-gray-50 sm:min-h-0 sm:py-1 sm:pl-1 ${focused ? 'border-gray-900 ring-1 ring-gray-900' : 'border-gray-200'}`}>
      <span data-swatch-hit={member.id} className="relative flex h-11 w-11 shrink-0 items-center justify-center sm:h-6 sm:w-6">
        <span aria-hidden="true" data-swatch={member.id} style={{ backgroundColor: colour.hex, color: colour.ink }}
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold leading-none ring-2 ring-white sm:h-5 sm:w-5 ${busy ? 'opacity-50' : ''}`}>
          <span className="sm:hidden">{initialOf(member.displayName)}</span>
        </span>
        <select
          data-colour-select={member.id}
          aria-label={`Pin colour for ${member.displayName}`}
          title="Change pin colour"
          value={member.pinColor}
          disabled={busy}
          onChange={(e) => change(e.target.value as PinColor)}
          className="absolute inset-0 cursor-pointer appearance-none rounded-full opacity-0 text-base sm:text-sm disabled:cursor-wait"
        >
          {PIN_PALETTE.map((c) => (
            <option key={c.key} value={c.key} disabled={members.some((o) => o.id !== member.id && o.pinColor === c.key)}>
              {c.label}
            </option>
          ))}
        </select>
      </span>
      <Link data-chip-link={member.id} aria-current={focused ? 'true' : undefined}
        className="flex min-h-11 min-w-0 items-center gap-1.5 self-stretch sm:min-h-0 sm:pl-1.5"
        href={placesHref({ map: view.map, bucket: view.bucket, tab: view.tab, year: view.year, who: focused ? null : member.id })}>
        <span className="sr-only min-w-0 max-w-[8rem] truncate text-sm font-medium text-gray-900 sm:not-sr-only">{member.displayName}</span>
        <span aria-hidden="true" className="whitespace-nowrap text-xs tabular-nums text-gray-500">
          {member.counts.countries + member.counts.territories} · {member.counts.states} · {member.counts.parks}
        </span>
        <span data-counts={member.id} className="sr-only">{`${t.countries} · ${t.states} · ${t.parks}`}</span>
      </Link>
      {busy ? <span className="sr-only">Saving…</span> : null}
    </li>
  );
}

export default function PlacesMembers({ members, map = 'world', bucket = 'countries', who = null, tab, year, className = 'mb-4' }: {
  className?: string; members: PlaceMember[]; map?: PlaceMapView; bucket?: PlaceBucketKey; who?: number | null; tab?: 'upcoming' | 'ongoing' | 'past' | 'all'; year?: number | null;
}) {
  const [error, setError] = useState<string | null>(null);
  if (members.length === 0) {
    return <p className={`${className} text-sm text-gray-400`}>No household members yet. Add a member on Nights &amp; Miles, then come back to mark places.</p>;
  }
  return (
    <div className={className}>
      <ul aria-label="Household members, with countries, states and parks visited" className="flex flex-wrap gap-2">
        {members.map((m) => <MemberChip key={m.id} member={m} members={members} view={{ map, bucket, who, tab, year }} onError={setError} />)}
      </ul>
      <p className="mt-1 text-xs text-gray-400">Counts are countries · states · parks. Tap a person to show only their places, and the dot to change its colour.</p>
      {error ? <p className="mt-1 text-red-500 text-sm">{error}</p> : null}
    </div>
  );
}
