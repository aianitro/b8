'use client';

// Loyalty (P8-42a; a table row since P8-42i) — one membership on /travel: one row of the Balances
// table. NO EXPANDABLE SECTION (P8-42i12, owner decision): the row is all there is. Editing a tier, a
// member's name, the member number, a back-dated balance, an inactivity rule or the program's settings
// is no longer offered on /travel (the routes still accept them); the actions are the certificate, card
// and screenshot buttons, and the balance edits in place.
//
// ONE GRID, TWO SHAPES. From the `sm` width up the row is ONE table line (P8-42i7): Program (the name
// only, on the group's first visible row, truncated with its full text in `title`), Member (name, masked
// number, icon-only copy), Balance, Updated, Tier, Expires (one line, truncated, full phrase in the DOM
// and in `title`), then the action icons. Below `sm` the same cells make two lines: the program's name
// beside the balance, then member · number · tier · age on one line that never wraps, with an attention
// note as the only possible third line and the action icons on the right. Every mark and the screenshot control exist once per row whatever the
// width; the phone line two is the desktop cells re-placed (its wrapper is `display: contents` from
// `sm` up), never a second copy.
//
// THE PROGRAM NAME ON THE PHONE IS ON EVERY ROW (P8-42i A2, owner decision D4): a phone row has no
// column to its left, so a later row of a group would otherwise not say which program it is. It is
// its own small cell, hidden from `sm` up, where the Program column names the program once per group
// (`data-cell="program"`, on the group-first row only). Wherever the name is drawn, the program's kind
// icon comes first (P8-42i10; `LoyaltyKindIcon`, the chips' mapping), muted and `aria-hidden`, with the
// kind's word hidden for a screen reader; the icon never shrinks, the name truncates.
//
// A MEMBERSHIP WITH NO READING SHOWS "—", never 0. `formatBalance` returns the dash for a null
// balance, and the branch below states it once more where the balance is drawn, so a refactor that
// dropped the helper could not quietly start printing a zero. A zero balance is a reading and prints.
//
// THE MARKS ARE THE SERVER'S (see `lib/loyaltyBalancesView.ts`): the amber dot is `screenshotDue`, the
// Expires words are `findingPhrase`'s verbatim, the tag is the transfer's `overdue` flag. The age in
// the Updated cell is a display of two dates and decides nothing.
//
// THE MEMBER NUMBER IS IN THE ROW, MASKED (P8-42i5, owner decision D1), with its one copy control, so it
// can be read and copied without opening the row: beside the member's name, on the same line, at every
// width (P8-42i7, superseding 42i5's own line for it). Only the mask is ever in the page; the copy control fetches the full number on tap
// (`LoyaltyCopyNumber`, the one file that names that route) and puts it straight on the clipboard. A
// membership with no number shows nothing here.
//
// THE BALANCE EDITS IN PLACE (P8-42i8): the Balance cell is a button that opens a small input there
// (`LoyaltyInlineBalance`); Enter records a typed reading for today, and a refusal shows under the row.
//
// "UPDATE FROM SCREENSHOT" (P8-42d) is the row's camera button: `LoyaltyScreenshotCapture` unchanged,
// its text label shrunk to nothing visually (it stays the button's accessible name) under a camera
// glyph. When it opens its form, its cell spans the whole row below the cells.
//
// THE TRASH ICON (P8-42i14) is the row's last action, after the camera, at every width: it opens the
// delete confirm (`LoyaltyDeleteMembership`). It takes one more 2rem column at the end of both grids,
// so the actions still line up across rows.
//
// THE HISTORY ICON (P8-42i15) is the row's FIRST action, before the certificate icon, on every row at
// every width, a membership with no reading included: it opens the balance history dialog
// (`LoyaltyHistoryPopup`), which fetches the readings when opened. It is muted grey like an unlinked
// card, since it reports no state. It takes one more 2rem column in both grids, ahead of the others,
// so every later action moved one column right and the actions still line up across rows.

import { useState } from 'react';
import type { LoyaltyCardAccount } from '@b8/contracts/loyalty';
import { formatBalance } from '@/lib/domain/loyalty';
import { findingPhrase } from '@/lib/domain/loyaltyAlerts';
import { updatedText } from '@/lib/domain/loyaltyBalances';
import type { BalanceRow } from '@/lib/loyaltyBalancesView';
import LoyaltyScreenshotCapture from './LoyaltyScreenshotCapture';
import LoyaltyCardPopup from './LoyaltyCardPopup';
import LoyaltyCopyNumber from './LoyaltyCopyNumber';
import LoyaltyKindIcon from './LoyaltyKindIcon';
import LoyaltyInlineBalance from './LoyaltyInlineBalance';
import LoyaltyCertificatePopup from './LoyaltyCertificatePopup';
import LoyaltyDeleteMembership from './LoyaltyDeleteMembership';
import LoyaltyHistoryPopup from './LoyaltyHistoryPopup';

/**
 * The table's columns from `sm` up; the header row in `TravelBalancesTable` uses the same template.
 *
 * BALANCE AND UPDATED HAVE A FLOOR, NOT JUST A SHARE (P8-42i2, owner decision D2). Every row is its own
 * grid, so a column cannot size to its widest content across rows (`auto` would misalign the rows);
 * each share is a fixed template instead. With a zero floor, a long balance (a seven-digit count with
 * its unit) overflowed its share into the Updated column at a laptop width with the sidebar open, and
 * the age wrapped. Balance now never goes below 9.5rem, room for a seven-digit count with separators
 * and the longest unit word in the bold monospace face, and Updated never below 7.5rem, room for the
 * longest age (`13 months ago`, or the as-of date before the device's day is known) and the dot. Both
 * cells are also `nowrap`, so the gap between them is always the grid's column gap.
 *
 * THE MEMBER COLUMN HAS A FLOOR TOO (P8-42i7): it holds the name, the masked number and the 28 px copy
 * control on one line, and the number never truncates, so below 9.5rem the name had no room at all
 * (measured: 85 px for the cell, 0 px for the name). Program gave up the share it needed.
 *
 * NO CARD COLUMN (P8-42i3, owner decision D1). The card is an icon in the actions instead, and the width
 * the column held went to Program, so a two-word program name fits on one line at a laptop width.
 * Since P8-42i4 every row has the icon (highlighted when a card is linked); every row without a
 * certificate icon (below) uses this template, phone included.
 */
//
// EXPIRES GETS THE LARGEST SHARE (P8-42i7 amendment A1). The /travel container is `max-w-7xl` and the
// Expires text is `text-xs` from `sm` up, so at a laptop width with the sidebar open (1470 px) the
// longest finding phrase (the inactivity one at a two-digit day count, measured 255 px at
// `text-xs`) and the transfer tag fit untruncated, and a two-word program name keeps its room. Below
// that width the phrase truncates (full text in the DOM and its `title`).
//
// P8-42i15 RE-MEASURED BOTH WIDTHS after the history icon's track (REVIEW-1 INC-1, INC-2):
// - 1470 px with the sidebar: the extra 2rem track and its gap left Expires 252 px at 2.2fr, two short
//   of the 254 px the phrase measured, so it truncated. Expires is now 2.4fr; measured in EVIDENCE.md.
// - 390 px: a row with a certificate has five 32 px action tracks, and with the 12 px gap it
//   overflowed by 8 px and pushed the delete icon off the row. Below `sm` the column gap is 4 px
//   (`gap-x-1`): the buttons' own padding already separates the glyphs, and the program name keeps
//   at least the width it had before this task. From `sm` up the gap is 12 px as before.
const DESKTOP_GRID = 'sm:grid-cols-[minmax(0,1.4fr)_minmax(9.5rem,1.2fr)_minmax(9.5rem,0.9fr)_minmax(7.5rem,1fr)_minmax(0,0.6fr)_minmax(0,2.4fr)_2rem_2rem_2rem_2rem_2rem] gap-x-1 sm:gap-x-3';
export const ROW_GRID = `grid grid-cols-[minmax(0,1fr)_auto_2rem_2rem_2rem_2rem] ${DESKTOP_GRID}`;
/**
 * THE CERTIFICATE ICON (P8-42i6) takes a 2rem action slot, left of the card icon (the actions are
 * history, certificate, card, screenshot and delete since P8-42i15 put the history icon first). From `sm` up
 * every row has the slot (empty when the membership has no unused certificate), so the actions line up
 * under one header. On the phone only a row WITH unused certificates gets the extra column (this
 * template); a row without keeps `ROW_GRID`'s phone columns, as P8-42i3's A1 did for the card. The
 * actions are the row's last columns either way, so they line up across rows.
 */
const CERT_GRID = `grid grid-cols-[minmax(0,1fr)_auto_2rem_2rem_2rem_2rem_2rem] ${DESKTOP_GRID}`;
/** A middle dot before every phone-line item but the first visible one; none from `sm` up. */
const SEP = "before:mr-1 before:content-['·'] sm:before:mr-0 sm:before:content-none";

export default function LoyaltyMembershipLine({ row, first, today, cardChoices, certificates = 0 }: {
  row: BalanceRow;
  /** The first visible row of its program's group: the only one that names the program. */
  first: boolean;
  /** `YYYY-MM-DD`, or null before the device's day is known (the as-of date stands in). */
  today: string | null;
  cardChoices: LoyaltyCardAccount[];
  /** Every instrument of the membership in the page's payload, used or not: the delete dialog's count. */
  certificates?: number;
}) {
  // The inline balance editor's refusal (P8-42i8), shown under the row while its input stays open.
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const { m } = row;
  // Phone action columns: history, certificate (only when there is one), card, camera, trash, after the
  // two text columns; from `sm` up they are columns 7 to 11 for every row.
  const certs = row.unused.length > 0;
  const col = certs
    ? { card: 'col-start-5', camera: 'col-start-6', trash: 'col-start-7' }
    : { card: 'col-start-4', camera: 'col-start-5', trash: 'col-start-6' };
  const marked = row.findings.length > 0 || row.lateTransfer;
  // Which phone-line items show below `sm` (member, tier, age), so the dots go between visible items
  // only. The attention note is not among them: below `sm` it takes a line of its own, as a phrase is
  // too long to share one.
  const phoneItems = [true, m.tier !== null, true];
  const sepAt = (i: number) => (phoneItems.slice(0, i).some(Boolean) ? SEP : '');
  const member = <span className="min-w-0 truncate" title={m.memberDisplayName}>{m.memberDisplayName}</span>;

  return (
    <div data-membership-id={m.id} data-group-first={first ? 'true' : undefined} className={`border-b border-gray-100 ${first ? 'border-t border-t-gray-200' : ''}`}>
      <div className={`${certs ? CERT_GRID : ROW_GRID} items-center py-2 text-sm sm:py-1.5`}>
        {first && (
          <div data-cell="program" title={row.programName} className="hidden min-w-0 items-center gap-1.5 font-medium text-gray-900 sm:col-start-1 sm:row-start-1 sm:flex">
            <LoyaltyKindIcon kind={row.programKind} /><span className="min-w-0 truncate">{row.programName}</span>
          </div>
        )}
        <div data-cell="phone-program" title={row.programName} className="col-start-1 row-start-1 flex min-w-0 items-center gap-1.5 font-medium text-gray-900 sm:hidden">
          <LoyaltyKindIcon kind={row.programKind} /><span className="min-w-0 truncate">{row.programName}</span>
        </div>
        <div data-cell="balance" className="col-start-2 row-start-1 whitespace-nowrap text-right sm:col-start-3 sm:row-start-1">
          <LoyaltyInlineBalance membershipId={m.id} balance={m.balance} unit={m.unit} defaultUnit={row.defaultUnit}
            display={m.balance === null ? null : formatBalance(m.balance, m.unit)} label={`${row.programName} · ${m.memberDisplayName}`} onError={setBalanceError}>
            {m.balance === null
              ? <span className="font-mono text-gray-400">—</span>
              : <span className="font-mono font-semibold text-gray-900 whitespace-nowrap">{formatBalance(m.balance, m.unit)}</span>}
          </LoyaltyInlineBalance>
        </div>
        <div className="col-start-1 col-span-2 row-start-2 flex min-w-0 flex-wrap items-center text-xs text-gray-500 sm:contents sm:text-sm">
          {/* Line two on the phone (P8-42i7 D2): one line, never wrapping. The tier gives way first:
              it has a zero basis and grows only into the room left (`flex-1 basis-0`, capped at its own
              width by `max-w-fit`), so it is truncated before anything else is touched and vanishes when
              there is no room. Only then does the Member cell shrink, truncating the name; the number,
              its copy control and the age keep their width. (Weighted shrink factors did not work: a
              tier shrinking a thousand times faster still took a sub-pixel off the name, which then
              showed an ellipsis.) From `sm` up both wrappers are `display: contents`, so each cell is a grid
              item of the table line. */}
          <div data-line="two" className="flex min-w-0 basis-full items-center gap-x-1 overflow-hidden whitespace-nowrap sm:contents">
            <div data-cell="member" className="flex min-w-0 items-center gap-1 sm:col-start-2 sm:row-start-1 sm:text-gray-700">
              {member}
              {m.memberNumberMasked !== null && (
                <span data-cell="number" className={`flex shrink-0 items-center gap-0.5 ${SEP}`}>
                  <span className="font-mono text-xs text-gray-400">{m.memberNumberMasked}</span>
                  <LoyaltyCopyNumber membershipId={m.id} iconOnly />
                </span>
              )}
            </div>
            <div className={`${m.tier === null ? 'hidden sm:block' : ''} min-w-0 max-w-fit flex-1 basis-0 truncate sm:max-w-none sm:col-start-5 sm:row-start-1 ${sepAt(1)}`}>
              {m.tier ?? <span className="text-gray-400">—</span>}
            </div>
            <div data-cell="updated" className={`shrink-0 whitespace-nowrap sm:col-start-4 sm:row-start-1 ${sepAt(2)}`}>
              <span className={m.asOf === null ? 'text-gray-400' : ''}>{updatedText(m.asOf, today)}</span>
              {row.due && (
                <span data-attention="screenshot" role="img" aria-label="Balance needs a screenshot" title="Balance needs a screenshot"
                  className="ml-1 inline-block size-2 shrink-0 rounded-full bg-amber-500 align-middle" />
              )}
            </div>
          </div>
          <div className={`${marked ? '' : 'hidden sm:block'} mt-0.5 min-w-0 basis-full sm:mt-0 sm:col-start-6 sm:row-start-1 sm:text-xs`}>
            {row.findings.map((f, i) => (
              <span key={i} data-attention="expiry" title={findingPhrase(f)} className="block truncate text-amber-700">{findingPhrase(f)}</span>
            ))}
            {row.lateTransfer && (
              <span data-attention="transfer" title="Transfer past its usual delay" className="inline-block max-w-full truncate whitespace-nowrap rounded-full bg-amber-50 px-2 align-middle text-xs font-medium text-amber-700">Transfer past its usual delay</span>
            )}
            {!marked && <span className="text-gray-400">—</span>}
          </div>
        </div>
        <div data-cell="history" className="col-start-3 row-start-1 row-span-2 self-center sm:col-start-7 sm:row-start-1 sm:row-span-1">
          <LoyaltyHistoryPopup membershipId={m.id} holder={`${row.programName} · ${m.memberDisplayName}`} />
        </div>
        <div data-cell="certificates" className={`${certs ? 'col-start-4' : 'hidden sm:block'} row-start-1 row-span-2 self-center sm:col-start-8 sm:row-start-1 sm:row-span-1`}>
          {certs && <LoyaltyCertificatePopup unused={row.unused} findings={row.findings} holder={`${row.programName} · ${m.memberDisplayName}`} />}
        </div>
        <div data-cell="card" className={`${col.card} row-start-1 row-span-2 self-center sm:col-start-9 sm:row-start-1 sm:row-span-1`}>
          <LoyaltyCardPopup m={m} cardChoices={cardChoices} />
        </div>
        <div className={`relative ${col.camera} row-start-1 row-span-2 self-center sm:col-start-10 sm:row-start-1 sm:row-span-1 [&>div]:mt-0 [&>div>button]:mx-0 [&>div>button]:size-8 [&>div>button]:p-0 [&>div>button]:text-[0px] [&:has(form)>svg]:hidden has-[form]:col-span-full has-[form]:row-span-1 has-[form]:row-start-3 sm:has-[form]:row-start-2`}>
          <LoyaltyScreenshotCapture membershipId={m.id} currentAsOf={m.asOf} currentUnit={m.unit} defaultUnit={row.defaultUnit} />
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
            className="pointer-events-none absolute left-0 top-0 size-8 p-[7px] text-gray-500">
            <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
        </div>
        <div data-cell="delete" className={`${col.trash} row-start-1 row-span-2 self-center sm:col-start-11 sm:row-start-1 sm:row-span-1`}>
          <LoyaltyDeleteMembership membershipId={m.id} holder={`${row.programName} · ${m.memberDisplayName}`} hasReading={m.balance !== null} certificates={certificates} />
        </div>
      </div>
      {balanceError !== null && <p role="alert" data-cell="balance-error" className="pb-2 text-right text-sm text-red-500">{balanceError}</p>}
    </div>
  );
}
