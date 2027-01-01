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
//
// REPOSITION (TR1aj, plan/tasks/TR1aj-cover-reposition/SPEC.md). The photo is drawn with `object-position` from the item's
// stored focal point (`coverFocus`), here and on the list thumbnail, and never cropped. `CoverHero` is the banner itself, in
// both of its states, so the unit suite can render move mode without a click: out of move mode it is exactly TR1ag's banner
// (same element, same classes, no handler, no `touch-none`); in move mode it takes the pointer and the arrow keys, carries
// `touch-none` so a finger pans the photo instead of scrolling the page (on this element only, and only now), and makes the
// content layer (name, dates, chips, ⋯) `inert` so nothing on the photo starts an edit or navigates mid-drag. The Save and
// Cancel bar is a sibling of that layer, never inside it, and stops its own pointer-down so a press on Save is a click and
// not the start of a drag captured by the banner. The head owns the state, the measurements and the request.

import { ImagePlus } from 'lucide-react';
import type { TripCoverFocus } from '@b8/contracts/trips';
import { coverUrl } from '@/lib/travel/coverPhoto';
import { focusPosition } from '@/lib/travel/coverFocus';

/** The confirmation's question; Remove sends the DELETE, Keep closes it. */
export const REMOVE_COVER_QUESTION = 'Remove cover photo?';

/** The move-mode hint, the one sentence the banner shows while it can be dragged. */
export const MOVE_HINT = 'Drag to move the photo';

/**
 * The photo layer of the banner: the image and its gradient, inert to the pointer. The point moves the image inside the
 * frame by CSS alone; the URL carries the version and never the point, so a reposition does not ask for the image again.
 */
export function CoverBackdrop({ tripId, version, focus }: { tripId: number; version: number; focus: TripCoverFocus }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
      {/* eslint-disable-next-line @next/next/no-img-element -- an authenticated API image, not a static asset */}
      <img src={coverUrl(tripId, version)} alt="" style={{ objectPosition: focusPosition(focus) }} className="h-full w-full object-cover" />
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

/**
 * The ⋯ menu's photo entries of an item with a photo, drawn above its Delete: Replace, Reposition (TR1aj; drawn when the
 * head passes `onReposition`, which it always does with a photo), Remove.
 */
export function CoverMenuItems({ onReplace, onReposition, onRemove }: { onReplace: () => void; onReposition?: () => void; onRemove: () => void }) {
  return (
    <>
      <button type="button" role="menuitem" autoFocus data-cover-replace="" onClick={onReplace} className={ITEM}>Replace photo</button>
      {onReposition ? <button type="button" role="menuitem" data-cover-reposition="" onClick={onReposition} className={ITEM}>Reposition photo</button> : null}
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

/** What the banner listens to in move mode; attached only then. */
export interface CoverDragHandlers {
  onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => void;
  onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void;
}

const HERO = 'relative mt-2 flex min-h-48 min-w-0 flex-col justify-end rounded-xl bg-gray-800 sm:min-h-64';
const HEAD = 'relative flex min-w-0 flex-wrap items-end justify-between gap-3 p-4 sm:p-5';

/** The banner's accessible name in move mode: where the photo sits, and how to move it. */
export const moveLabel = (p: TripCoverFocus) =>
  `Photo position ${focusPosition(p)}. Drag the photo or use the arrow keys to move it.`;

/**
 * The banner of an item with a photo. `moving` false renders TR1ag's banner unchanged apart from the image's
 * `object-position`; `moving` true adds the hint and the Save / Cancel bar, the drag and key handlers, focusability and
 * `touch-none`, and makes the content layer inert.
 */
export function CoverHero({ tripId, version, focus, moving, saving = false, heroRef, drag, onSave, onCancel, children }: {
  tripId: number;
  version: number;
  focus: TripCoverFocus;
  moving: boolean;
  saving?: boolean;
  heroRef?: React.Ref<HTMLDivElement>;
  drag?: CoverDragHandlers;
  onSave?: () => void;
  onCancel?: () => void;
  children?: React.ReactNode;
}) {
  const live = moving
    ? { ...drag, tabIndex: 0, role: 'group', 'aria-label': moveLabel(focus), 'data-cover-moving': '' }
    : {};
  return (
    <div ref={heroRef} data-cover-hero="" {...live}
      className={moving ? `${HERO} cursor-grab touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:cursor-grabbing` : HERO}>
      <CoverBackdrop tripId={tripId} version={version} focus={focus} />
      <div data-item-head="" inert={moving || undefined} className={moving ? `${HEAD} pointer-events-none` : HEAD}>{children}</div>
      {moving ? <CoverMoveBar saving={saving} onSave={onSave ?? (() => {})} onCancel={onCancel ?? (() => {})} /> : null}
    </div>
  );
}

/**
 * The move-mode bar across the top of the banner: the hint, then Save and Cancel, always drawn and 44 px on a phone. Its
 * pointer-down stops here, so the banner's drag (which captures the pointer) never swallows a press on either button.
 */
export function CoverMoveBar({ saving, onSave, onCancel }: { saving: boolean; onSave: () => void; onCancel: () => void }) {
  return (
    <div data-cover-move="" onPointerDown={(e) => e.stopPropagation()}
      className="absolute inset-x-0 top-0 flex flex-wrap items-center justify-between gap-2 rounded-t-xl bg-black/60 px-3 py-2 text-sm text-white">
      <span data-cover-hint="">{MOVE_HINT}</span>
      <span className="flex items-center gap-2">
        <button type="button" data-cover-cancel="" disabled={saving} onClick={onCancel}
          className="min-h-11 rounded-lg px-3 text-white hover:bg-white/15 disabled:opacity-50 sm:min-h-8">Cancel</button>
        <button type="button" data-cover-save="" disabled={saving} onClick={onSave}
          className="min-h-11 rounded-lg bg-white px-3 font-medium text-gray-900 hover:bg-gray-100 disabled:opacity-50 sm:min-h-8">
          {saving ? 'Saving…' : 'Save'}
        </button>
      </span>
    </div>
  );
}
