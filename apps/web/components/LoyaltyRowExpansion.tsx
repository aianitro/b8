'use client';

// The expansion of one membership row on /travel (P8-42i): everything the membership used to show
// permanently on its program card but is rarely needed, one tap away.
//
//   - the editable fields: name, tier, member number (copy, confirmed remove), typed balance entry;
//   - why the row has the amber dot, in the server's own sentence, when it is in `screenshotDue`;
//   - the details of each expiry finding the row's Expires cell names: an instrument's own
//     description, the due date and, for a lapse, the activity date it was counted from (what 42g's
//     section showed beside each phrase);
//   - for a membership with no linked card, one `Link a card` control that reveals the picker and the
//     benefit and earn-rate controls (`LoyaltyLinkCard`). A linked card is not here: since P8-42i3 it
//     is the icon in the row and its popup (`LoyaltyCardPopup`);
//   - what mail said (P8-42c2), when the inbox read something for this membership;
//   - the program's inactivity rule form, when the page passed the expiry payload;
//   - the program edit panel (name, kind, unit, aliases).
//
// It is rendered on the server inside the row element whether or not the row is open, and hidden by
// the `hidden` attribute while collapsed (the row decides), so a static render can see what a row holds.

import type { LoyaltyCardAccount, LoyaltyProgram, LoyaltyReadFromMail } from '@b8/contracts/loyalty';
import type { BalanceRow } from '@/lib/loyaltyBalancesView';
import LoyaltyMembershipDetails from './LoyaltyMembershipDetails';
import LoyaltyLinkCard from './LoyaltyLinkCard';
import LoyaltyFromMailLine from './LoyaltyFromMailLine';
import LoyaltyInactivityRule from './LoyaltyInactivityRule';
import LoyaltyProgramEdit from './LoyaltyProgramEdit';

export default function LoyaltyRowExpansion({ row, program, cardChoices, fromMail, ruleMonths }: {
  row: BalanceRow;
  program: LoyaltyProgram | undefined;
  cardChoices: LoyaltyCardAccount[];
  fromMail?: LoyaltyReadFromMail;
  /** The program's rule months, null for no rule; undefined when the page passed no expiry payload. */
  ruleMonths: number | null | undefined;
}) {
  const { m } = row;
  return (
    <div className="grid gap-3 pb-4 pt-1 sm:pl-10">
      <LoyaltyMembershipDetails m={m} defaultUnit={row.defaultUnit} />
      {row.due && (
        <p className="text-xs text-gray-500">
          The inbox is not bringing balances for this program.{m.asOf === null ? '' : ` Last balance as of ${m.asOf}.`}
        </p>
      )}
      {row.findings.length > 0 && (
        <ul className="text-xs text-gray-500">
          {row.findings.map((f) => (
            <li key={`${f.kind}-${f.instrumentId ?? f.membershipId}`}>
              {f.description !== null && <span className="mr-2 text-gray-700">{f.description}</span>}
              <span className="mr-2">{f.kind === 'certificate_missing' ? 'Expected by' : 'Due'} {f.dueOn}</span>
              {f.lastActivityOn !== null && <span>Last activity {f.lastActivityOn}</span>}
            </li>
          ))}
        </ul>
      )}
      {m.cardAccountId === null && <LoyaltyLinkCard m={m} cardChoices={cardChoices} />}
      {fromMail && <LoyaltyFromMailLine fromMail={fromMail} />}
      {ruleMonths !== undefined && <LoyaltyInactivityRule programId={row.programId} months={ruleMonths} />}
      {program && <LoyaltyProgramEdit program={program} />}
    </div>
  );
}
