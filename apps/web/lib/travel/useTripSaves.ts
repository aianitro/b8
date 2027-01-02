'use client';

// TR1w (plan/tasks/TR1w-trip-inline-edit/SPEC.md, ITEM.md R11) — the per-field saving of the item page's head. Each inline
// editor asks this hook to save ONE field; the body is built by the pure rules of `inlineEdit.ts` at the moment the save
// actually starts, from the latest item the server confirmed, and sent to the existing `PATCH /api/v1/trips/[id]`.
//
// WHAT IT KEEPS.
// - `server`: the latest item the server confirmed (the last PATCH response, or the page's props after a refresh). The
//   page's props are adopted whenever they change, because `router.refresh()` after every save brings them up to date.
// - The save queue (`createSaveQueue`): one save in flight per field. A second save to the same field waits and is built
//   from the first one's response, so two quick member taps both survive the whole-list replacement (SPEC failure mode 1).
//   Saves to different fields run side by side.
// - The optimistic changes still waiting for their answer, applied over `server` in order to give `shown`, what the head
//   draws. A failed save drops its change, so the old value comes back by itself, with the server's sentence under that
//   field and a Try again that re-sends the IDENTICAL body (not one rebuilt from whatever the screen shows by then).
// - Each field's state: saving, a tick for about 1.5 seconds, or the error.
//
// After every successful save the route is refreshed (in a transition), so the rest of the page (the period label, the
// tab, the figures, the fare block) follows the server, not a guess made here.

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { TripDetail } from '@b8/contracts/trips';
import { tripRequest } from '@/lib/tripsClient';
import { createSaveQueue, type Outcome } from './inlineEdit';

/** The head's fields, each with its own save state. */
export type TripField = 'name' | 'dates' | 'went' | 'note' | 'places' | 'cities' | 'members' | 'mode';

export interface FieldState {
  status: 'saving' | 'saved' | 'error';
  /** The server's sentence (or the refusal) for an error. */
  message?: string;
  /** Present on a failed request: sends the same body again. Absent on a refusal made before any request. */
  retry?: () => void;
}

/** What a save came to, for the editor that asked (it may want to move focus or show an Undo). */
export type SaveResult = 'saved' | 'none' | 'refused' | 'failed';

/** How long the tick stays after a save. */
const TICK_MS = 1500;

type Pending = { id: number; apply: (t: TripDetail) => TripDetail };
type Step = { kind: 'saved'; item: TripDetail } | { kind: 'none' } | { kind: 'refused'; message: string } | { kind: 'failed'; message: string; body: unknown };

export function useTripSaves(trip: TripDetail) {
  const router = useRouter();
  const [, startRefresh] = useTransition();
  const [queue] = useState(() => createSaveQueue<TripDetail>(trip));
  const [server, setServer] = useState(trip);
  const [seen, setSeen] = useState(trip);
  const [pending, setPending] = useState<Pending[]>([]);
  const [fields, setFields] = useState<Partial<Record<TripField, FieldState>>>({});
  const nextId = useRef(0);
  const timers = useRef(new Map<TripField, ReturnType<typeof setTimeout>>());

  // New props after a refresh are the server's latest word: adopt them (React's "adjust state on a prop change").
  if (seen !== trip) {
    setSeen(trip);
    setServer(trip);
  }
  useEffect(() => { queue.setBase(trip); }, [queue, trip]);
  useEffect(() => {
    const all = timers.current;
    return () => { for (const t of all.values()) clearTimeout(t); };
  }, []);

  const setField = useCallback((field: TripField, state: FieldState | null) => {
    const old = timers.current.get(field);
    if (old !== undefined) clearTimeout(old);
    timers.current.delete(field);
    setFields((cur) => {
      const next = { ...cur };
      if (state === null) delete next[field]; else next[field] = state;
      return next;
    });
    if (state?.status === 'saved') {
      timers.current.set(field, setTimeout(() => setField(field, null), TICK_MS));
    }
  }, []);

  const run = useCallback(async function runSave(
    field: TripField, build: (base: TripDetail) => Outcome, optimistic?: (t: TripDetail) => TripDetail,
  ): Promise<SaveResult> {
    const id = (nextId.current += 1);
    if (optimistic) setPending((cur) => [...cur, { id, apply: optimistic }]);
    setField(field, { status: 'saving' });
    const step = await queue.run<Step>(field, async (base) => {
      const out = build(base);
      if (out.kind === 'none' || out.kind === 'notReady') return { next: null, value: { kind: 'none' } };
      if (out.kind === 'refused') return { next: null, value: { kind: 'refused', message: out.message } };
      try {
        const item = await tripRequest<TripDetail>('PATCH', `/api/v1/trips/${base.id}`, out.body);
        return { next: item, value: { kind: 'saved', item } };
      } catch (e) {
        return { next: null, value: { kind: 'failed', message: e instanceof Error ? e.message : 'That did not work. Try again.', body: out.body } };
      }
    });
    setPending((cur) => cur.filter((p) => p.id !== id));
    if (step.kind === 'saved') {
      setServer(step.item);
      setField(field, { status: 'saved' });
      startRefresh(() => router.refresh());
      return 'saved';
    }
    if (step.kind === 'none') {
      setField(field, null);
      return 'none';
    }
    if (step.kind === 'refused') {
      setField(field, { status: 'error', message: step.message });
      return 'refused';
    }
    const body = step.body as Record<string, unknown>;
    setField(field, { status: 'error', message: step.message, retry: () => { void runSave(field, () => ({ kind: 'save', body })); } });
    return 'failed';
  }, [queue, router, setField]);

  /**
   * TR1am: folds a change the server already stored by another route (a city's list flag) into the held item, and into the
   * queue's base so a whole-list save built afterwards starts from it. It is not a save: no field state, no queue slot, so it
   * never waits for, cancels or alters a save in flight. The route is then refreshed like after any save.
   */
  const adopt = useCallback((apply: (t: TripDetail) => TripDetail) => {
    setServer((cur) => apply(cur));
    queue.setBase(apply(queue.base()));
    startRefresh(() => router.refresh());
  }, [queue, router]);

  let shown = server;
  for (const p of pending) shown = p.apply(shown);

  return {
    /** What the head draws: the server's item with the changes still in flight applied. */
    shown,
    /** The latest item the server confirmed (what the next save will be built from, unless one is queued). */
    server,
    fields,
    save: run,
    adopt,
    /** Clears a field's message (an editor reopened after a refusal). */
    clear: (field: TripField) => setField(field, null),
  };
}
