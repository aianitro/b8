import { Gift } from 'lucide-react';
import type { GiftHold } from '@/lib/giftReadPath';

/**
 * The words the giver's mark carries, as its accessible name and its tooltip.
 *
 * `users.display_name` is NOT NULL and at least one character, but one blank character passes that
 * check. A blank name falls back to "the recipient" rather than printing `Hidden from  until …`, and
 * a value that is not a string at all (a payload nobody should be able to send) falls back the same
 * way rather than printing `null` or `undefined`. The reveal date is Postgres's text, shown as is.
 */
export function giftHoldLabel(hold: GiftHold): string {
  const who = typeof hold.recipient === 'string' && hold.recipient.trim() !== '' ? hold.recipient.trim() : 'the recipient';
  return `Hidden from ${who} until ${hold.reveal}`;
}

/**
 * The mark after a held row's name, for the person who gave the gift holding it (UX2): the row is
 * hidden from someone until a date. Built on `ReceiptMark`'s pattern — inline, muted, an icon and
 * nothing else — because it is a fact about the row, not a warning, and a badge or a line of text
 * would change the row for the giver more than the fact deserves.
 *
 * ICON ONLY, NAMED TWICE. `role="img"` with an `aria-label` is what a screen reader and a phone
 * get, since a phone has no hover; the `<title>` is the desktop tooltip. No visible text, so the
 * app's 16px rule for text on a phone has nothing to apply to.
 *
 * Rendered only for a row that carries a hold, which only the giver's rows do: the server never
 * sends one to anyone else, so there is no branch here that decides who may see it.
 */
export default function GiftHoldMark({ hold }: { hold: GiftHold }) {
  const label = giftHoldLabel(hold);
  return (
    <Gift
      size={13}
      role="img"
      aria-label={label}
      className="inline-block align-[-2px] ml-1.5 text-slate-400 shrink-0"
    >
      <title>{label}</title>
    </Gift>
  );
}
