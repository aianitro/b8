'use client';

// Travel (TR1w, plan/tasks/TR1w-trip-inline-edit/SPEC.md, ITEM.md R2) — the item's name, edited where it is read. The title
// is a button ("Edit name"); activating it turns it into a text field of the same height, focused. Enter or leaving the
// field saves (`{ name }` only, through the head's `onSave`); Esc puts the old name back and saves nothing. Either way focus
// returns to the title, so a keyboard user is never dropped at the top of the page.
//
// ONE SAVE PER EDIT. Enter ends the edit and the field unmounts; the `done` guard stops the blur that a browser may fire on
// the way out from saving the same draft a second time (SPEC failure mode 12), and stops Esc's blur from saving at all.
//
// The head draws the `<h1>` around this (the button, or the field while editing), so the title stays the page's heading.
//
// THE FIELD IS 24 PX, NOT 16. A title field at body size would jump the heading while it is edited. The class list still
// carries `text-base sm:text-sm` (every typed-into field does, and the scans check for it) with `text-2xl!` after it,
// which wins over both; the touch rule in globals.css exempts a `text-2xl` field, and 24 px is above iOS's 16 px zoom line.

import { useEffect, useRef, useState } from 'react';
import { TRIP_NAME_MAX } from '@b8/contracts/trips';

export default function TripNameEdit({ name, onSave, onEdit, onPhoto = false }: {
  name: string;
  onSave: (draft: string) => void;
  /** The edit opened: the head clears an old message for the field. */
  onEdit: () => void;
  /**
   * TR1ag: the title sits on the cover photo. The title inherits the head's white text; its hover is a light veil rather
   * than near-white (which would hide white text), and the field gets a white backing so its dark text is readable over
   * any photo. Off by default, which renders exactly the classes the title and field always had.
   */
  onPhoto?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const done = useRef(false);
  const refocus = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) field.current?.select();
    else if (refocus.current) { refocus.current = false; trigger.current?.focus(); }
  }, [editing]);

  function open() {
    done.current = false;
    setDraft(name);
    onEdit();
    setEditing(true);
  }

  function finish(save: boolean) {
    if (done.current) return;
    done.current = true;
    refocus.current = true;
    setEditing(false);
    if (save) onSave(draft);
  }

  if (editing) {
    return (
      <input ref={field} value={draft} maxLength={TRIP_NAME_MAX} aria-label="Name" data-item-name-field=""
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); finish(true); }
          if (e.key === 'Escape') { e.preventDefault(); finish(false); }
        }}
        onBlur={() => finish(true)}
        className={onPhoto
          ? 'block h-8 min-h-11 w-full min-w-0 rounded-md border-0 bg-white/95 px-2 text-base sm:text-sm text-2xl! font-semibold leading-8 text-gray-900 ring-2 ring-white/60 focus:outline-none sm:min-h-0'
          : 'block h-8 min-h-11 w-full min-w-0 rounded-md border-0 bg-transparent px-0 text-base sm:text-sm text-2xl! font-semibold leading-8 text-gray-900 ring-2 ring-gray-900/10 focus:outline-none sm:min-h-0'} />
    );
  }
  return (
    <button ref={trigger} type="button" onClick={open} aria-label="Edit name" title="Edit name" data-item-name=""
      className={onPhoto
        ? 'min-h-11 min-w-0 rounded-md text-left break-words hover:bg-white/15 sm:min-h-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60'
        : 'min-h-11 min-w-0 rounded-md text-left break-words hover:bg-gray-50 sm:min-h-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10'}>
      {name}
    </button>
  );
}
