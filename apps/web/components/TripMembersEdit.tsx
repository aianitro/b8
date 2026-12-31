'use client';

// Travel (TR1w, plan/tasks/TR1w-trip-inline-edit/SPEC.md, ITEM.md R7, Q7) — who went, edited where it is read. Every
// household member is a toggle chip (`aria-pressed`): on the item, its dot is filled in the member's pin colour and the chip
// is darker; not on it, the dot is only outlined in that colour and the chip is quiet. A tap saves the whole member list
// (`memberIds`); two quick taps both land, because the head chains the second save on the first one's response. With no
// household members (none yet, or their read failed) the area says so, as the item form does. An unknown pin colour falls
// back to the first of the palette, as the head always did.

import { PIN_PALETTE, type PinColor } from '@b8/contracts/places';

export interface ChipMember {
  id: number;
  displayName: string;
  pinColor: PinColor;
}

export default function TripMembersEdit({ members, memberIds, onToggle }: {
  members: readonly ChipMember[];
  memberIds: readonly number[];
  onToggle: (id: number) => void;
}) {
  if (members.length === 0) return <p className="mt-1 text-sm text-gray-400">No household members yet.</p>;
  return (
    <ul data-item-members="" className="mt-1 flex min-w-0 flex-wrap gap-2 text-sm">
      {members.map((m) => {
        const on = memberIds.includes(m.id);
        const hex = (PIN_PALETTE.find((c) => c.key === m.pinColor) ?? PIN_PALETTE[0]).hex;
        return (
          <li key={m.id} data-item-member={m.id} className="min-w-0">
            <button type="button" aria-pressed={on} data-item-member-chip={m.id} onClick={() => onToggle(m.id)}
              className={`flex min-h-11 min-w-0 items-center gap-1.5 rounded-full border px-3 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-0 sm:py-1 ${on ? 'border-gray-300 bg-gray-100 font-medium text-gray-800' : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'}`}>
              <span aria-hidden="true" style={on ? { backgroundColor: hex, borderColor: hex } : { borderColor: hex }}
                className="inline-block h-3 w-3 shrink-0 rounded-full border-2" />
              <span className="min-w-0 break-words">{m.displayName}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
