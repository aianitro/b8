'use client';

import { useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { formatAmountFilter, parseAmountFilter } from '@/lib/domain/amountFilter';

type AccountOption = { id: string; name: string; landscape: string };

interface Props {
  total: number;
  uncategorized: number;
  watched: number;
  accounts: AccountOption[];
  activeAccount: string | null;
}

export default function TransactionFilter({ total, uncategorized, watched, accounts, activeAccount }: Props) {
  const router = useRouter();
  const params = useSearchParams();
  const activeFilter = params.get('filter');
  const searchValue = params.get('search') ?? '';
  const dateFromValue = params.get('dateFrom') ?? '';
  const dateToValue = params.get('dateTo') ?? '';
  const amountMinValue = params.get('amountMin') ?? '';
  const amountMaxValue = params.get('amountMax') ?? '';
  const hasDateRange = Boolean(dateFromValue || dateToValue);
  const hasAmountRange = Boolean(amountMinValue || amountMaxValue);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const amountDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [amountInvalid, setAmountInvalid] = useState(false);

  function nav(updates: Record<string, string | null>) {
    const p = new URLSearchParams(params.toString());
    p.delete('link');
    for (const [k, v] of Object.entries(updates)) {
      if (v) p.set(k, v); else p.delete(k);
    }
    router.push(`/transactions?${p.toString()}`);
  }

  function handleSearch(value: string) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => nav({ search: value || null }), 400);
  }

  // One field for an exact amount, a range or a bound (`25.50`, `20-30`, `>100`, `<50`), written
  // to the same amountMin/amountMax parameters the Min/Max pair used, so old links still work. The
  // value is read from the DOM when the debounce fires, not when it was scheduled. Input that does
  // not parse yet (a half-typed `20-`) is outlined and leaves the current filter alone rather than
  // clearing the results under the person mid-keystroke.
  function handleAmountChange() {
    if (amountDebounceRef.current) clearTimeout(amountDebounceRef.current);
    const parsed = parseAmountFilter(amountRef.current?.value ?? '');
    if (!parsed.ok) {
      setAmountInvalid(true);
      return;
    }
    setAmountInvalid(false);
    amountDebounceRef.current = setTimeout(() => {
      nav({ amountMin: parsed.min, amountMax: parsed.max });
    }, 400);
  }

  // Already wrapped; what it lacked was somewhere for the search box to go. At `w-48` beside five
  // other controls it wrapped onto a line of its own and left two thirds of it empty, so it takes
  // the full width below `sm:` and its fixed size above.
  //
  // ─── WHY THE PHONE SPELLING OF EVERY CONTROL BELOW DIFFERS ──────────────────────────────────
  //
  // Five wrapped lines, measured in the installed app at 390×844: the bar ran 198px and the first
  // transaction began 391px down — on a page whose job is the list. The third chip is what tipped
  // it, so it arrives, by design, on the day the owner first flags something.
  //
  // Three changes, none of which touch the desktop bar. The separators are `hidden sm:block`:
  // they divide groups that only sit side by side above `sm:`, and once the bar wraps they strand
  // themselves at the ends of lines as marks dividing nothing — four of them, ~9px each. The
  // chips and the account select lose a size (`text-xs`, tighter sides) so that two of them fit
  // a line, and gain height (`py-2`) so that narrowing them does not shrink the target a thumb
  // has to hit. And the search box finally gets the full line its note above promised: `w-full`
  // on the input alone could not do it, because the flex item around it is still only as wide as
  // its content.
  //
  // Measured again after: five lines became four, 198px became 158px, and the first transaction
  // moved up to 351px — the bar now costs what it used to cost BEFORE the third chip existed.
  return (
    <div className="flex items-center gap-2 mb-5 flex-wrap">
      {/* Search */}
      <div className="relative basis-full sm:basis-auto">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          placeholder="Search merchant…"
          defaultValue={searchValue}
          onChange={(e) => handleSearch(e.target.value)}
          className="pl-8 pr-7 py-1.5 text-base sm:text-sm border border-slate-200 rounded-lg bg-white text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 w-full sm:w-48"
        />
        {searchValue && (
          <button
            onClick={() => {
              if (inputRef.current) inputRef.current.value = '';
              nav({ search: null });
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
          >
            <X size={13} />
          </button>
        )}
      </div>

      <div className="hidden sm:block w-px h-5 bg-slate-200 mx-1" />

      {/* Date range */}
      <div className="relative flex items-center gap-1">
        <input
          type="date"
          defaultValue={dateFromValue}
          onChange={(e) => nav({ dateFrom: e.target.value || null })}
          className="py-1.5 px-2 text-base sm:text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
        />
        <span className="text-slate-300 text-xs">–</span>
        <input
          type="date"
          defaultValue={dateToValue}
          onChange={(e) => nav({ dateTo: e.target.value || null })}
          className="py-1.5 px-2 text-base sm:text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
        />
        {hasDateRange && (
          <button
            onClick={() => nav({ dateFrom: null, dateTo: null })}
            className="text-slate-400 hover:text-slate-600 transition-colors"
            title="Clear date range"
          >
            <X size={13} />
          </button>
        )}
      </div>

      <div className="hidden sm:block w-px h-5 bg-slate-200 mx-1" />

      {/* Amount: exact, range or bound in one field. A text input, not type="number": the
          notation needs -, < and >, which a number input and the phone's decimal keypad refuse. */}
      <div className="relative flex items-center gap-1">
        <input
          ref={amountRef}
          type="text"
          autoComplete="off"
          spellCheck={false}
          placeholder="Amount"
          title="An exact amount (25.50), a range (20-30), or a bound (>100, <50)"
          aria-label="Amount: an exact amount, a range such as 20-30, or a bound such as >100"
          aria-invalid={amountInvalid}
          defaultValue={formatAmountFilter({ min: amountMinValue || null, max: amountMaxValue || null })}
          onChange={handleAmountChange}
          className={`py-1.5 px-2 text-base sm:text-xs border rounded-lg bg-white text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 w-28 sm:w-24 ${
            amountInvalid ? 'border-red-300 focus:ring-red-200' : 'border-slate-200 focus:ring-slate-900/10'
          }`}
        />
        {(hasAmountRange || amountInvalid) && (
          <button
            onClick={() => {
              if (amountDebounceRef.current) clearTimeout(amountDebounceRef.current);
              if (amountRef.current) amountRef.current.value = '';
              setAmountInvalid(false);
              nav({ amountMin: null, amountMax: null });
            }}
            className="text-slate-400 hover:text-slate-600 transition-colors"
            title="Clear amount"
          >
            <X size={13} />
          </button>
        )}
      </div>

      <div className="hidden sm:block w-px h-5 bg-slate-200 mx-1" />

      <button
        onClick={() => nav({ filter: null })}
        className={`px-2.5 py-2 sm:px-3 sm:py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
          !activeFilter
            ? 'bg-slate-900 text-white'
            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
        }`}
      >
        All <span className="ml-1 text-xs opacity-60">{total.toLocaleString()}</span>
      </button>
      <button
        onClick={() => nav({ filter: activeFilter === 'uncategorized' ? null : 'uncategorized' })}
        className={`px-2.5 py-2 sm:px-3 sm:py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
          activeFilter === 'uncategorized'
            ? 'bg-amber-500 text-white'
            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
        }`}
      >
        Uncategorized <span className="ml-1 text-xs opacity-70">{uncategorized}</span>
      </button>
      {/* Shown only when there is something on the list. A permanent chip reading zero is a
          control that trains the eye to skip it, and this one is meant to be noticed. */}
      {watched > 0 && (
        <button
          onClick={() => nav({ filter: activeFilter === 'watched' ? null : 'watched' })}
          className={`px-2.5 py-2 sm:px-3 sm:py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
            activeFilter === 'watched'
              ? 'bg-amber-600 text-white'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          Keeping an eye <span className="ml-1 text-xs opacity-70">{watched}</span>
        </button>
      )}

      <div className="hidden sm:block w-px h-5 bg-slate-200 mx-1" />

      <select
        value={activeAccount ?? ''}
        onChange={(e) => nav({ account: e.target.value || null })}
        className="text-base sm:text-sm border border-slate-200 rounded-lg px-2.5 py-2 sm:px-3 sm:py-1.5 bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
      >
        <option value="">All accounts</option>
        {(['operational', 'capital'] as const).map((ls) => {
          const group = accounts.filter((a) => a.landscape === ls);
          if (group.length === 0) return null;
          return (
            <optgroup key={ls} label={ls.charAt(0).toUpperCase() + ls.slice(1)}>
              {group.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </optgroup>
          );
        })}
      </select>
    </div>
  );
}
