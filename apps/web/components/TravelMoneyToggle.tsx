'use client';

// The /travel list's money figures behind a tiny icon (owner 2026-12-31). Rows still render their money block on the
// server, but it stays hidden until the viewer presses the icon beside Add. `TravelMoneyScope` holds the switch and
// marks its wrapper `data-money="shown"`; a row's block shows through the `group/money` variant. Not remembered: every
// visit starts hidden, as the owner asked.
//
// The date-order icon beside it (owner 2026-12-31) works the same way: the wrapper carries `data-sort="flipped"` and
// each dated row reads its flipped position through the `group/sort` variant (`TripItemsList`). Not remembered either.

import { createContext, useContext, useState } from 'react';
import { CalendarArrowDown, CalendarArrowUp, CircleDollarSign } from 'lucide-react';

const MoneyContext = createContext<{ shown: boolean; toggle: () => void; flipped: boolean; flip: () => void } | null>(null);

export function TravelMoneyScope({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = useState(false);
  const [flipped, setFlipped] = useState(false);
  return (
    <MoneyContext.Provider value={{ shown, toggle: () => setShown((s) => !s), flipped, flip: () => setFlipped((f) => !f) }}>
      <div data-money={shown ? 'shown' : 'hidden'} data-sort={flipped ? 'flipped' : 'default'} className="group/money group/sort">{children}</div>
    </MoneyContext.Provider>
  );
}

const ICON_BUTTON = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border transition-colors sm:h-9 sm:min-h-0 sm:w-9 sm:min-w-0';
const ICON_ON = 'border-blue-200 bg-blue-50 text-blue-600';
const ICON_OFF = 'border-slate-200 text-slate-400 hover:border-slate-300 hover:text-slate-600';

/** The icon. Drawn only inside a scope and only when the list has money to show. */
export function TravelMoneyToggle() {
  const ctx = useContext(MoneyContext);
  if (ctx === null) return null;
  const label = ctx.shown ? 'Hide budgets' : 'Show budgets';
  return (
    <button type="button" onClick={ctx.toggle} aria-pressed={ctx.shown} aria-label={label} title={label} data-money-toggle=""
      className={`${ICON_BUTTON} ${ctx.shown ? ICON_ON : ICON_OFF}`}>
      <CircleDollarSign size={16} aria-hidden="true" />
    </button>
  );
}

/**
 * The date-order icon. `newestFirst` says whether the list as served runs newest first (Past) or not (Upcoming, All);
 * the icon and its words show the order a press switches TO. Drawn only when the list has two dated rows.
 */
export function TravelSortToggle({ newestFirst }: { newestFirst: boolean }) {
  const ctx = useContext(MoneyContext);
  if (ctx === null) return null;
  const nowNewest = ctx.flipped ? !newestFirst : newestFirst;
  const label = nowNewest ? 'Show oldest first' : 'Show newest first';
  const Icon = nowNewest ? CalendarArrowUp : CalendarArrowDown;
  return (
    <button type="button" onClick={ctx.flip} aria-pressed={ctx.flipped} aria-label={label} title={label} data-sort-toggle=""
      className={`${ICON_BUTTON} ${ctx.flipped ? ICON_ON : ICON_OFF}`}>
      <Icon size={16} aria-hidden="true" />
    </button>
  );
}
