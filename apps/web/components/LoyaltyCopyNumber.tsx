'use client';

// Loyalty (P8-42a) — the copy action beside a masked member number, and the ONLY file on the page
// that names the full-number route.
//
// FETCHED ON TAP, NEVER ON LOAD. The page's props, its HTML and its flight payload carry the mask
// alone; the full number is requested only inside the click handler below, for one membership, and
// goes straight to the clipboard. It is never put in state, rendered, or logged, so it does not
// outlive the tap. The route answers a browser session only — a script's bearer token gets 403.
//
// ICON-ONLY IN THE BALANCES ROW (P8-42i7). With `iconOnly` the button shows the copy icon alone (a
// 28 px target, the label `Copy the member number` unchanged); after a copy the icon becomes a check
// for about two seconds, and a visually hidden live region says `Copied` (or `Not copied`), so the
// feedback is announced without any text taking room in the row.

import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';

export default function LoyaltyCopyNumber({ membershipId, iconOnly = false }: { membershipId: number; iconOnly?: boolean }) {
  const [status, setStatus] = useState<'idle' | 'busy' | 'copied' | 'failed'>('idle');
  // The check icon reverts to the copy icon after a short while, so a second copy reads as new.
  useEffect(() => {
    if (!iconOnly || status !== 'copied') return;
    const t = setTimeout(() => setStatus('idle'), 2000);
    return () => clearTimeout(t);
  }, [iconOnly, status]);

  async function copyNumber() {
    setStatus('busy');
    try {
      const res = await fetch(`/api/v1/loyalty/memberships/${membershipId}/member-number`, { cache: 'no-store' });
      const body = await res.json().catch(() => null);
      const value: unknown = body?.success === true ? body.data?.memberNumber : null;
      if (typeof value !== 'string') { setStatus('failed'); return; }
      await navigator.clipboard.writeText(value);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  }

  if (iconOnly) {
    return (
      <button
        type="button"
        onClick={copyNumber}
        disabled={status === 'busy'}
        aria-label="Copy the member number"
        title="Copy the member number"
        className="grid size-7 shrink-0 place-items-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-50"
      >
        {status === 'copied' ? <Check size={14} className="text-green-600" aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        <span className="sr-only" aria-live="polite">{status === 'copied' ? 'Copied' : status === 'failed' ? 'Not copied' : ''}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={copyNumber}
      disabled={status === 'busy'}
      aria-label="Copy the member number"
      className="inline-flex items-center gap-1 min-h-8 px-2 rounded text-xs text-gray-500 hover:bg-gray-100 disabled:opacity-50"
    >
      <Copy size={14} className="shrink-0" />
      {status === 'copied' ? 'Copied' : status === 'failed' ? 'Not copied' : 'Copy'}
    </button>
  );
}
