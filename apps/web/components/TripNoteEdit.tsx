'use client';

// Travel (TR1w, plan/tasks/TR1w-trip-inline-edit/SPEC.md, ITEM.md R5) — the item's note, edited where it is read. A note is
// shown as before (wrapped, line breaks kept) inside a button named "Edit note"; no note shows a muted "Add a note". The
// edit is a textarea that grows with its text: CSS `field-sizing: content` where the browser has it, and a row count that
// follows the typed lines where it does not, so no inline style is needed. Leaving the field saves (`{ note }` only); Esc
// puts the old note back and saves nothing; Enter is a new line, as in any note. Focus returns to the button either way.

import { useEffect, useRef, useState } from 'react';
import { TRIP_NOTE_MAX } from '@b8/contracts/trips';

export default function TripNoteEdit({ note, onSave, onEdit }: {
  note: string | null;
  onSave: (draft: string) => void;
  onEdit: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note ?? '');
  const done = useRef(false);
  const refocus = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editing) field.current?.focus();
    else if (refocus.current) { refocus.current = false; trigger.current?.focus(); }
  }, [editing]);

  function open() {
    done.current = false;
    setDraft(note ?? '');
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
      <textarea ref={field} value={draft} maxLength={TRIP_NOTE_MAX} aria-label="Note" data-item-note-field=""
        rows={Math.max(2, draft.split('\n').length)}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); finish(false); } }}
        onBlur={() => finish(true)}
        className="mt-2 block w-full min-w-0 resize-none rounded-lg border border-gray-200 bg-white px-3 py-2 text-base sm:text-sm text-gray-700 field-sizing-content focus:outline-none focus:ring-2 focus:ring-gray-900/10" />
    );
  }
  return note ? (
    <button ref={trigger} type="button" onClick={open} aria-label="Edit note" title="Edit note" data-item-note=""
      className="mt-2 block min-h-11 w-full min-w-0 rounded-md text-left text-sm text-gray-600 whitespace-pre-wrap break-words hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-0">
      {note}
    </button>
  ) : (
    <button ref={trigger} type="button" onClick={open} data-item-note-add=""
      className="mt-2 block min-h-11 rounded-md text-left text-sm text-gray-400 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900/10 sm:min-h-0">
      Add a note
    </button>
  );
}
