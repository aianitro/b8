'use client';

// Travel (TR1w, plan/tasks/TR1w-trip-inline-edit/SPEC.md Q12) — the save state of ONE inline field on the item page:
// "Saving…" while its request is out, a tick for about a second and a half after it landed (announced politely to a
// screen reader), and on failure the server's own sentence under that field with a Try again that re-sends the same body.
// A refusal made before any request (a blank name, a duplicate place) shows its sentence with no Try again: there is
// nothing to send again.
//
// Two parts, because the tick sits beside the value and the sentence under it: `FieldTick` and `FieldError`.

import { Check } from 'lucide-react';
import type { FieldState } from '@/lib/travel/useTripSaves';

/** "Saving…" or the tick, beside the field. Nothing in the idle state; the live region itself is always there. */
export function FieldTick({ state }: { state: FieldState | undefined }) {
  return (
    <span aria-live="polite" className="inline-flex shrink-0 items-center text-xs text-gray-400">
      {state?.status === 'saving' ? 'Saving…' : null}
      {state?.status === 'saved' ? <><Check size={14} aria-hidden="true" className="text-green-600" /><span className="sr-only">Saved</span></> : null}
    </span>
  );
}

/** The sentence under the field when its save failed or was refused, with Try again after a failed request. */
export function FieldError({ field, state }: { field: string; state: FieldState | undefined }) {
  if (state?.status !== 'error') return null;
  return (
    <p data-field-error={field} role="alert" className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 text-sm text-red-500">
      <span className="min-w-0 break-words">{state.message}</span>
      {state.retry ? (
        <button type="button" data-field-retry={field} onClick={state.retry}
          className="min-h-11 font-medium text-red-600 underline underline-offset-2 hover:text-red-700 sm:min-h-0">Try again</button>
      ) : null}
    </p>
  );
}
