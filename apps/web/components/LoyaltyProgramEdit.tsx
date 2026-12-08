'use client';

// The program's own fields on /travel — name, kind, default unit and the aliases the import matches
// sheet labels against (P8-42a), so an unresolved sheet label is fixed here by adding the spelling as
// an alias. P8-42i moved this panel from the program card's heading into each membership row's
// expansion: the table has no per-program card any more, and a program edit is rarely needed.
//
// Every row of a program carries the same panel, editing the same program; a save re-reads the page.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { LoyaltyProgram, LoyaltyProgramKind, LoyaltyUnit } from '@b8/contracts/loyalty';
import LoyaltyInlineText from './LoyaltyInlineText';
import { send } from './LoyaltyRequest';

const KINDS: LoyaltyProgramKind[] = ['airline', 'hotel', 'card_currency', 'travel_cash', 'car', 'other'];
const UNITS: LoyaltyUnit[] = ['points', 'miles', 'nights', 'usd'];

/** The lowercase kind words, shown under a program's name in the table and in the kind picker. */
export const KIND_LABEL: Record<LoyaltyProgramKind, string> = {
  airline: 'airline', hotel: 'hotel', card_currency: 'card points', travel_cash: 'travel cash', car: 'car', other: 'other',
};

export default function LoyaltyProgramEdit({ program }: { program: LoyaltyProgram }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function patch(body: unknown): Promise<string | null> {
    const result = await send('PATCH', `/api/v1/loyalty/programs/${program.id}`, body);
    if (!result.ok) { setError(result.message); return result.message; }
    setError(null);
    router.refresh();
    return null;
  }

  return (
    <div className="grid gap-2 text-sm bg-gray-50 rounded-lg p-3">
      <label className="text-xs text-gray-400">Program name
        <div className="text-sm text-gray-900"><LoyaltyInlineText value={program.name} placeholder="Name" label="program name" onSave={(t) => patch({ name: t })} /></div>
      </label>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Program kind" value={program.kind} onChange={(e) => patch({ kind: e.target.value })} className="border border-gray-200 rounded px-2 py-1.5 text-base sm:text-sm bg-white">
          {KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
        <select aria-label="Default unit" value={program.defaultUnit} onChange={(e) => patch({ defaultUnit: e.target.value })} className="border border-gray-200 rounded px-2 py-1.5 text-base sm:text-sm bg-white">
          {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
      </div>
      <label className="text-xs text-gray-400">Names the import accepts, separated by commas
        <div className="text-sm text-gray-900">
          <LoyaltyInlineText
            value={program.aliases.join(', ')}
            placeholder="No aliases"
            label="aliases"
            onSave={(t) => patch({ aliases: t.split(',').map((a) => a.trim()).filter((a) => a !== '') })}
          />
        </div>
      </label>
      {error && <p className="text-red-500 text-sm">{error}</p>}
    </div>
  );
}
