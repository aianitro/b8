'use client';

// Travel (TR1w, plan/tasks/TR1w-trip-inline-edit/SPEC.md, ITEM.md R8, Q5) — the item's budget, edited where it is read.
// - `TripBudgetEdit` is the Budget figure of the figures strip (`TripFigures`) when the item has a budget: the formatted
//   figure is a button ("Edit budget"); activating it gives a text field with the stored text.
// - `TripBudgetSet` is the "Set budget" row for an item with NO budget. It sits OUTSIDE `TripFigures`, so the strip keeps
//   drawing nothing at all without a budget (TR1c's "no budget, no strip"); it is inside the Expenses part of the page, so
//   an item whose Expenses are closed offers it once "Track expenses" opens them.
// Enter or leaving the field saves `{ budget }` and nothing else (`budgetSave`): the trimmed text, `null` for a blank field
// over a stored budget, nothing at all for an unchanged one. Esc restores. The text is never turned into a number: what is
// typed is what is sent, and the server's own pattern refuses what it must, its sentence shown under the field with a
// Try again that sends the same body. After a save the page is refreshed, so every figure is the server's again.

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { tripRequest } from '@/lib/tripsClient';
import { formatMoney } from '@/lib/domain/trips';
import { budgetSave } from '@/lib/travel/inlineEdit';
import type { FieldState } from '@/lib/travel/useTripSaves';
import { FieldError, FieldTick } from './TripFieldStatus';

const FIELD = 'w-32 min-w-0 rounded-md border border-gray-200 bg-white px-2 py-1 text-right font-mono text-base sm:text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-gray-900/10';

/**
 * The budget's control: the shown figure (or "Set budget") as a button, the field while it is typed into, its tick and its
 * sentence. `variant` says which of the two places it is drawn in.
 */
function BudgetControl({ tripId, budget, variant }: { tripId: number; budget: string | null; variant: 'figure' | 'set' }) {
  const router = useRouter();
  const [, startRefresh] = useTransition();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(budget ?? '');
  const [state, setState] = useState<FieldState | undefined>(undefined);
  const [shown, setShown] = useState<string | null>(budget);
  const [seen, setSeen] = useState(budget);
  const done = useRef(false);
  const refocus = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  if (seen !== budget) { setSeen(budget); setShown(budget); }

  useEffect(() => {
    if (!editing && refocus.current) { refocus.current = false; trigger.current?.focus(); }
  }, [editing]);
  useEffect(() => {
    if (state?.status !== 'saved') return;
    const t = setTimeout(() => setState(undefined), 1500);
    return () => clearTimeout(t);
  }, [state]);

  async function send(body: { budget: string | null }) {
    const before = shown;
    setShown(body.budget);
    setState({ status: 'saving' });
    try {
      await tripRequest('PATCH', `/api/v1/trips/${tripId}`, body);
      setState({ status: 'saved' });
      startRefresh(() => router.refresh());
    } catch (e) {
      setShown(before);
      setState({ status: 'error', message: e instanceof Error ? e.message : 'That did not work. Try again.', retry: () => { void send(body); } });
    }
  }
  function open() {
    done.current = false;
    setDraft(shown ?? '');
    setState(undefined);
    setEditing(true);
  }
  function finish(save: boolean) {
    if (done.current) return;
    done.current = true;
    refocus.current = true;
    setEditing(false);
    if (!save) return;
    const out = budgetSave({ budget: shown }, draft);
    if (out.kind === 'save') void send(out.body);
  }

  return (
    <>
      {editing ? (
        <input value={draft} autoFocus inputMode="decimal" autoComplete="off" maxLength={13} aria-label="Budget" data-budget-field=""
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); finish(true); }
            if (e.key === 'Escape') { e.preventDefault(); finish(false); }
          }}
          onBlur={() => finish(true)}
          className={FIELD} />
      ) : variant === 'figure' ? (
        <button ref={trigger} type="button" onClick={open} aria-label="Edit budget" title="Edit budget" data-budget-edit=""
          className="min-h-11 rounded-md text-left break-words hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-0">
          {shown === null ? '—' : formatMoney(shown)}
        </button>
      ) : (
        <button ref={trigger} type="button" onClick={open} data-budget-set-open=""
          className="inline-flex min-h-11 items-center gap-1 rounded-md text-gray-500 hover:text-gray-800 sm:min-h-0">
          <Plus size={14} aria-hidden="true" /> {shown === null ? 'Set budget' : formatMoney(shown)}
        </button>
      )}
      <FieldTick state={state} />
      <FieldError field="budget" state={state} />
    </>
  );
}

/** The strip's Budget figure, editable in place (only drawn when the item has a budget). */
export default function TripBudgetEdit({ tripId, budget }: { tripId: number; budget: string }) {
  return <BudgetControl tripId={tripId} budget={budget} variant="figure" />;
}

/** "Set budget" for an item with no budget; renders nothing while a budget is stored (the strip then shows it). */
export function TripBudgetSet({ tripId, budget }: { tripId: number; budget: string | null }) {
  if (budget !== null) return null;
  return (
    <section data-budget-set="" className="mb-6 flex min-w-0 flex-wrap items-center gap-2 text-sm text-gray-500">
      <span className="text-xs text-gray-400">Budget</span>
      <BudgetControl tripId={tripId} budget={budget} variant="set" />
    </section>
  );
}
