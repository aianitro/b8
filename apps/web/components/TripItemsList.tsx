// Travel (TV1b, SPEC-TV1b.md Q3, Q4, Q10) — one tab's travel items on /travel: a card per item, the name linking to
// /travel/<id>, the period in words ("Date unknown" for an undated item), the item's places by their labels ("Japan",
// "Kyoto, Japan"), then its cities ("Zqtown, Illinois" with the parent's flag, PL4), one colour dot per member who went, and the money block of `TripsList`, by `TripsList`'s own rules.
//
// THE MONEY BLOCK ONLY WHEN THERE IS MONEY. An item with no budget, no planned line and no linked charge (most converted
// visits) shows no figures at all: no "—", no "No planned items yet.". A dash there would read as a missing figure, and
// a hundred of them would bury the rows that do carry money (`showsMoney`).
//
// THE GROUPS ARE THE PAGE'S (`groupForTab`): Upcoming in the API's order, Past by start day newest first, and below it
// one "Date unknown" heading over the undated items, drawn exactly when there is at least one. Nothing is dropped or
// capped. A pending "Did you go?" item carries its two answers (`TripItemAnswer`) on its row.
//
// The dots show every member who went, whatever the map's `who` focus: the focus decides which rows are listed, not
// what a listed row says. Colour only, as on the map; the chips under the map pair each colour with a name, and the
// dot carries the name as its accessible label. Long names and long place lists wrap inside the card (`min-w-0`,
// `break-words`), so nothing pushes a 390 px page sideways.
//
// TR1j (SPEC.md D8): with a year chosen and nothing left in the tab, the list area is the one sentence naming the year
// ("No past items in 2031."), never the All-years sentences, which would read as if the tab were empty in every year.
// The page only draws this list when the list LOADED; a failed load is its own red sentence, never "nothing in 2031".
//
// The money block is hidden until the page's budgets icon is on (owner 2026-12-31, `TravelMoneyScope`).

import Link from 'next/link';
import { PIN_PALETTE, type PinColor } from '@b8/contracts/places';
import { travelPlaceLabel } from '@b8/contracts/travel';
import { placeFlag } from '@/lib/places/flag';
import type { TripSummary } from '@b8/contracts/trips';
import { cityText, showsMoney, yearEmptySentence, type TravelListGroups, type TravelTab } from '@/lib/travel/travelPage';
import type { TripCity } from '@b8/contracts/travelCities';
import { TripMoneyBlock } from './TripsList';
import TripItemAnswer from './TripItemAnswer';

export interface ListMember {
  id: number;
  displayName: string;
  pinColor: PinColor;
}

/**
 * The item's places, then its cities (PL4), as one comma-joined line of labels; an orphan (no label) is left out. A
 * summary always carries `cities`; the key is optional here only so a caller holding places alone still reads the same.
 */
export function placesLine(t: Pick<TripSummary, 'places'> & { cities?: readonly TripCity[] }): string {
  const out: string[] = [];
  for (const p of t.places) {
    const label = travelPlaceLabel(p);
    if (label === null) continue;
    const flag = placeFlag(p);
    out.push(flag === null ? label : `${flag} ${label}`);
  }
  for (const c of t.cities ?? []) out.push(cityText(c));
  return out.join(', ');
}

function Row({ t, members }: { t: TripSummary; members: ReadonlyMap<number, ListMember> }) {
  const places = placesLine(t);
  return (
    <li data-trip-id={t.id} data-pending={t.needsConfirm ? 'true' : undefined} className="min-w-0 rounded-xl border border-gray-200 p-4 hover:bg-gray-50">
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <Link href={`/travel/${t.id}`} data-item-link={t.id} className="min-w-0 break-words font-medium text-gray-900 hover:text-blue-600">{t.name}</Link>
        <span className="min-w-0 break-words text-sm text-gray-500">
          {t.periodLabel}
          {t.spansTwoYears && <span className="ml-2 text-xs px-2 py-0.5 rounded-full font-medium bg-gray-100 text-gray-600">spans two years</span>}
        </span>
      </div>
      {places !== '' || t.memberIds.length > 0 ? (
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          {places !== '' ? <p data-item-places="" className="min-w-0 break-words text-sm text-gray-600">{places}</p> : null}
          {t.memberIds.length > 0 ? (
            <span data-item-members="" className="flex min-w-0 flex-wrap items-center gap-1">
              {t.memberIds.map((id) => {
                const m = members.get(id);
                if (!m) return null;
                const hex = (PIN_PALETTE.find((c) => c.key === m.pinColor) ?? PIN_PALETTE[0]).hex;
                return <span key={id} data-item-member={id} role="img" aria-label={m.displayName} title={m.displayName}
                  style={{ backgroundColor: hex }} className="inline-block h-3 w-3 shrink-0 rounded-full ring-1 ring-white" />;
              })}
            </span>
          ) : null}
        </div>
      ) : null}
      {t.needsConfirm ? <TripItemAnswer id={t.id} /> : null}
      {showsMoney(t) ? <div data-item-money="" className="hidden group-data-[money=shown]/money:block"><TripMoneyBlock t={t} /></div> : null}
    </li>
  );
}

export default function TripItemsList({ groups, tab, members, year = null }: {
  groups: TravelListGroups<TripSummary>;
  tab: TravelTab;
  members: readonly ListMember[];
  /** The year the groups were filtered to, or `null` (and omitted) for All years. Only the empty sentence reads it. */
  year?: number | null;
}) {
  const byId = new Map(members.map((m) => [m.id, m]));
  if (groups.dated.length === 0 && groups.undated.length === 0) {
    if (year !== null) return <p className="text-sm text-gray-400">{yearEmptySentence(tab, year)}</p>;
    return <p className="text-sm text-gray-400">{tab === 'upcoming' ? 'Nothing upcoming. Add a trip to start planning.' : tab === 'past' ? 'Nothing in the past yet.' : 'Nothing yet. Add a trip to start planning.'}</p>;
  }
  return (
    <div data-items={tab}>
      {groups.dated.length > 0 ? (
        <ul className="space-y-3">
          {groups.dated.map((t) => <Row key={t.id} t={t} members={byId} />)}
        </ul>
      ) : null}
      {groups.undated.length > 0 ? (
        <section data-undated="" aria-labelledby="undated-heading" className="mt-6">
          <h2 id="undated-heading" className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">Date unknown</h2>
          <ul className="space-y-3">
            {groups.undated.map((t) => <Row key={t.id} t={t} members={byId} />)}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
