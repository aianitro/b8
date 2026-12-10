// The icon of each loyalty program kind on /travel (P8-42i9, P8-42i10): one mapping for the Balances
// filter chips and for the program name in the table, so a kind always looks the same. Icons only;
// each caller keeps the kind's word for screen readers (an `sr-only` span) and, in a chip, for its
// `title`.

import { Car, CreditCard, Hotel, Plane, Tag, Wallet, type LucideIcon } from 'lucide-react';
import type { LoyaltyProgramKind } from '@b8/contracts/loyalty';

export const KIND_ICON: Record<LoyaltyProgramKind, LucideIcon> = {
  hotel: Hotel, airline: Plane, card_currency: CreditCard, travel_cash: Wallet, car: Car, other: Tag,
};

/** The kind as a word, said by a screen reader before a program's name in the table. */
export const KIND_WORD: Record<LoyaltyProgramKind, string> = {
  hotel: 'Hotel', airline: 'Airline', card_currency: 'Card points', travel_cash: 'Travel cash', car: 'Car', other: 'Other',
};

/** The kind's icon followed by its hidden word: what goes in front of a program name. */
export default function LoyaltyKindIcon({ kind }: { kind: LoyaltyProgramKind }) {
  const Icon = KIND_ICON[kind];
  return (
    <>
      <Icon size={16} aria-hidden="true" className="shrink-0 text-gray-400" data-kind={kind} />
      <span className="sr-only">{KIND_WORD[kind]}</span>
    </>
  );
}
