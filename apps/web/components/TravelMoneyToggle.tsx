'use client';

// The /travel list's money figures behind a tiny icon (owner 2026-12-31). Rows still render their money block on the
// server, but it stays hidden until the viewer presses the icon beside Add. `TravelMoneyScope` holds the switch and
// marks its wrapper `data-money="shown"`; a row's block shows through the `group/money` variant. Not remembered: every
// visit starts hidden, as the owner asked.

import { createContext, useContext, useState } from 'react';
import { CircleDollarSign } from 'lucide-react';

const MoneyContext = createContext<{ shown: boolean; toggle: () => void } | null>(null);

export function TravelMoneyScope({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = useState(false);
  return (
    <MoneyContext.Provider value={{ shown, toggle: () => setShown((s) => !s) }}>
      <div data-money={shown ? 'shown' : 'hidden'} className="group/money">{children}</div>
    </MoneyContext.Provider>
  );
}

/** The icon. Drawn only inside a scope and only when the list has money to show. */
export function TravelMoneyToggle() {
  const ctx = useContext(MoneyContext);
  if (ctx === null) return null;
  const label = ctx.shown ? 'Hide budgets' : 'Show budgets';
  return (
    <button type="button" onClick={ctx.toggle} aria-pressed={ctx.shown} aria-label={label} title={label} data-money-toggle=""
      className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border transition-colors sm:h-9 sm:min-h-0 sm:w-9 sm:min-w-0 ${
        ctx.shown ? 'border-blue-200 bg-blue-50 text-blue-600' : 'border-slate-200 text-slate-400 hover:border-slate-300 hover:text-slate-600'}`}>
      <CircleDollarSign size={16} aria-hidden="true" />
    </button>
  );
}
