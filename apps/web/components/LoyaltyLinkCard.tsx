'use client';

// "Link a card" in the opened row of a membership with no linked card (P8-42i3, owner decision D4).
// Few memberships have a card, so the opened row shows one compact control instead of the card block;
// pressing it reveals `LoyaltyCardLink` as it was: the picker of free credit cards, and the benefit and
// earn-rate controls, which may be set before a card is linked (P8-42b2). Once a card is linked, the
// row shows the card icon and its popup (`LoyaltyCardPopup`) instead, and the opened row says nothing
// about the card.

import { useState } from 'react';
import type { LoyaltyCardAccount, LoyaltyMembership } from '@b8/contracts/loyalty';
import LoyaltyCardLink from './LoyaltyCardLink';

export default function LoyaltyLinkCard({ m, cardChoices }: { m: LoyaltyMembership; cardChoices: LoyaltyCardAccount[] }) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <button type="button" aria-expanded={shown} onClick={() => setShown(!shown)}
        className="min-h-8 px-2 -mx-2 rounded text-xs text-blue-600 hover:bg-gray-100">
        {shown ? 'Hide card controls' : 'Link a card'}
      </button>
      {shown && <LoyaltyCardLink m={m} cardChoices={cardChoices} />}
    </div>
  );
}
