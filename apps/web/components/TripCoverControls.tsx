'use client';

// Travel (TR1ag, plan/tasks/TR1ag-trip-cover-photo/SPEC.md) — the pieces of the item page's head that deal with its cover
// photo, drawn by `TripItemHeader`: the banner behind the name and dates, the "Add cover photo" button of an item with no
// photo, the two menu entries of one with a photo, the "Remove cover photo?" confirmation, and the file input.
//
// THEY ARE SEPARATE, STATELESS PIECES so the unit suite can render each state (the open menu, the confirmation) with
// `renderToStaticMarkup`, which cannot click. The head owns the state and the requests.
//
// THE BANNER (owner D1). The photo is drawn `object-cover` under a dark bottom gradient so the white name stays readable on
// any picture. Both sit in their own absolutely placed layer with `pointer-events: none`, BEFORE the head's content in
// source order and with no z-index anywhere: the content, positioned after them, paints on top and takes every tap, so the
// name, the dates panel and the ⋯ menu work on the photo exactly as on a white page. The layer alone clips to the rounded
// corners; the banner itself does not clip, because the ⋯ menu and the dates popover open below it and must not be cut off.
//
// NOT HOVER-ONLY, AND 44 PX ON A PHONE. The Add button is always drawn (no `hidden`, no `group-hover:`, no `opacity-0`)
// and is `min-h-11` below `sm`, like every control of the head.
//
// THE FILE INPUT accepts `image/*` and does not force `capture`, so a phone offers its photo library as well as the camera.

import { ImagePlus } from 'lucide-react';
import { coverUrl } from '@/lib/travel/coverPhoto';

/** The confirmation's question; Remove sends the DELETE, Keep closes it. */
export const REMOVE_COVER_QUESTION = 'Remove cover photo?';

/** The photo layer of the banner: the image and its gradient, inert to the pointer. */
export function CoverBackdrop({ tripId, version }: { tripId: number; version: number }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
      {/* eslint-disable-next-line @next/next/no-img-element -- an authenticated API image, not a static asset */}
      <img src={coverUrl(tripId, version)} alt="" className="h-full w-full object-cover" />
      <div data-cover-scrim="" className="absolute inset-0 bg-linear-to-t from-black/80 via-black/35 to-black/5" />
    </div>
  );
}

/** The always-visible button of an item with no photo. */
export function CoverAddButton({ busy, onPick }: { busy: boolean; onPick: () => void }) {
  return (
    <button type="button" data-cover-add="" disabled={busy} onClick={onPick}
      className="flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-gray-500 hover:bg-gray-50 hover:text-gray-800 disabled:opacity-50 sm:min-h-8">
      <ImagePlus size={16} aria-hidden="true" />
      <span>{busy ? 'Adding photo…' : 'Add cover photo'}</span>
    </button>
  );
}

const ITEM = 'min-h-11 px-3 text-left text-gray-700 hover:bg-gray-50 sm:min-h-0 sm:py-1.5';

/** The ⋯ menu's photo entries of an item with a photo, drawn above its Delete. */
export function CoverMenuItems({ onReplace, onRemove }: { onReplace: () => void; onRemove: () => void }) {
  return (
    <>
      <button type="button" role="menuitem" autoFocus data-cover-replace="" onClick={onReplace} className={ITEM}>Replace photo</button>
      <button type="button" role="menuitem" data-cover-remove="" onClick={onRemove} className={ITEM}>Remove photo</button>
    </>
  );
}

/**
 * The confirmation Remove photo opens in place of the menu. Nothing is sent until Remove is chosen. On the photo it sits on
 * a white backing, because its grey text would not read on a dark picture.
 */
export function CoverRemoveConfirm({ busy, onRemove, onKeep }: { busy: boolean; onRemove: () => void; onKeep: () => void }) {
  return (
    <span data-confirm="remove-cover" className="flex flex-wrap items-center gap-2 rounded-lg bg-white px-3 py-1 shadow-sm">
      <span className="text-gray-600">{REMOVE_COVER_QUESTION}</span>
      <button type="button" disabled={busy} onClick={onRemove} className="min-h-11 font-medium text-red-600 hover:text-red-700 disabled:opacity-50 sm:min-h-0">
        {busy ? 'Removing…' : 'Remove'}
      </button>
      <button type="button" disabled={busy} onClick={onKeep} className="min-h-11 text-gray-500 hover:text-gray-800 disabled:opacity-50 sm:min-h-0">Keep</button>
    </span>
  );
}

/** The hidden file input both Add and Replace open. `text-base sm:text-sm` like every field of the app (the scans ask). */
export function CoverFileInput({ inputRef, onFile }: { inputRef: React.RefObject<HTMLInputElement | null>; onFile: (file: File) => void }) {
  return (
    <input ref={inputRef} type="file" accept="image/*" tabIndex={-1} aria-label="Cover photo" data-cover-file=""
      onChange={(e) => {
        const file = e.target.files?.[0];
        // Cleared at once, so choosing the same file again (after a failure, say) still fires a change.
        e.target.value = '';
        if (file) onFile(file);
      }}
      className="sr-only text-base sm:text-sm" />
  );
}
