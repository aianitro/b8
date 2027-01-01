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
//
// DATE ORDER (owner 2026-12-31). The dated rows are served in the tab's order; each also carries its place in the
// flipped order (`flippedRanks`) as a CSS `order`, applied only while the page's date-order icon is on. The list is a
// flex column with `gap` (not `space-y`, whose margins follow source order). The "Date unknown" group has no date and
// never moves.
//
// FIRST-TIME PLACES (TR1ae, plan/tasks/TR1ae-new-place-detection/SPEC.md R8). A row whose item holds a country, state or
// park that is someone's first visit carries one small line, "New: 1 country, 2 states, 1 park" (`newPlaceSummary`: distinct
// places, a territory counted as a country, no member named, no zero count). The page computes the marks over the WHOLE
// household list, never the filtered rows drawn here, so a year or person filter never changes a row's line. A row with
// nothing new, and every row when no marks are passed, renders exactly as before.
//
// COVER THUMBNAIL (TR1ag, plan/tasks/TR1ag-trip-cover-photo/SPEC.md, owner D2). A row whose item has a cover photo
// (`coverVersion` not null) shows it as a small rounded square before the row's text: the same stored image, drawn small by
// the browser, `loading="lazy"` so rows off screen fetch nothing, and its URL carries the version so a replaced photo is
// never a stale copy. A row without a photo renders byte for byte as before: no empty slot, no placeholder box.
// TR1aj (owner D2): the thumbnail is drawn with the SAME stored focal point as the hero (`object-position`), no per-surface
// conversion. A square frame and a wide one show different areas of the photo for one point, and that was accepted.

import Link from 'next/link';
import { PIN_PALETTE, type PinColor } from '@b8/contracts/places';
import { travelPlaceLabel } from '@b8/contracts/travel';
import { placeFlag } from '@/lib/places/flag';
import { PIN_TREE_PATH } from '@/lib/places/pinGlyph';
import type { TripSummary } from '@b8/contracts/trips';
import { cityFlag, comparePastItems, shortTownLabel, showsMoney, yearEmptySentence, type TravelListGroups, type TravelTab } from '@/lib/travel/travelPage';
import type { TripCity } from '@b8/contracts/travelCities';
import { TripMoneyBlock } from './TripsList';
import TripItemAnswer from './TripItemAnswer';
import { newPlaceSummary, type NewPlaceMark } from '@/lib/travel/newPlaces';
import { coverUrl } from '@/lib/travel/coverPhoto';
import { DEFAULT_FOCUS, focusPosition } from '@/lib/travel/coverFocus';
import { stateShape } from '@/lib/places/stateShape';

export interface ListMember {
  id: number;
  displayName: string;
  pinColor: PinColor;
}

/**
 * The item's places as up to four lines, each comma-joined and in this order: countries (territories count as countries,
 * TR1q), states by full name, cities (PL4 cities, plus any older typed place "Name, Parent"; a US state parent reads as its
 * two-letter code, "Atlanta, GA", owner 2026-12-31), national parks. An empty line is left out,
 * and so is an orphan (no label). A summary always carries `cities`; the key is optional so a caller holding places alone
 * still reads the same.
 */
export function placesLines(t: Pick<TripSummary, 'places'> & { cities?: readonly TripCity[] }): string[] {
  return placesGroups(t).map((g) => g.items.join(', '));
}

/**
 * The lines of `placesLines` before joining, each tagged with its kind so a row can draw a fir tree before every park.
 * A park reads "<name> NP" (owner 2026-12-31), as on the map tooltip.
 */
export function placesGroups(t: Pick<TripSummary, 'places'> & { cities?: readonly TripCity[] }): { kind: 'countries' | 'states' | 'cities' | 'parks'; items: string[]; codes?: string[] }[] {
  const countries: string[] = [];
  const states: string[] = [];
  const stateCodes: string[] = [];
  const cities: string[] = [];
  const parks: string[] = [];
  for (const p of t.places) {
    const label = travelPlaceLabel(p);
    if (label === null) continue;
    const flag = placeFlag(p);
    const text = flag === null ? label : `${flag} ${label}`;
    if ('name' in p && p.name !== undefined) {
      if (p.kind === 'state') { const town = shortTownLabel({ name: p.name, parentKind: 'state', code: p.code }); cities.push(flag === null ? town : `${flag} ${town}`); } else cities.push(text);
    }
    else if (p.kind === 'state') { states.push(text); stateCodes.push(p.code); }
    else if (p.kind === 'park') parks.push(`${text} NP`);
    else countries.push(text);
  }
  for (const c of t.cities ?? []) { const f = cityFlag(c); const town = shortTownLabel(c); cities.push(f === null ? town : `${f} ${town}`); }
  const groups = [
    { kind: 'countries' as const, items: countries },
    { kind: 'states' as const, items: states, codes: stateCodes },
    { kind: 'cities' as const, items: cities },
    { kind: 'parks' as const, items: parks },
  ];
  return groups.filter((g) => g.items.length > 0);
}

/** The same places as one comma-joined line, in the order of `placesLines`. */
export function placesLine(t: Pick<TripSummary, 'places'> & { cities?: readonly TripCity[] }): string {
  return placesLines(t).join(', ');
}

/**
 * Whether a tab's dated rows count as served newest first: Past does, and so does All (its Upcoming rows lead, then Past
 * newest first), so its icon offers "oldest first". Upcoming and Ongoing open with the soonest.
 */
export function servedNewestFirst(tab: TravelTab): boolean {
  return tab === 'past' || tab === 'all';
}

/**
 * Each dated row's position in the flipped order, by id: oldest first (by start, end, id) for Past and All, newest first
 * for Upcoming and Ongoing. All's flipped order is one chronology across its Upcoming and Past rows.
 */
export function flippedRanks(tab: TravelTab, dated: readonly TripSummary[]): Map<number, number> {
  const sorted = [...dated].sort(comparePastItems);
  if (servedNewestFirst(tab)) sorted.reverse();
  return new Map(sorted.map((t, i) => [t.id, i]));
}

function Row({ t, members, flipRank, newSummary = '' }: { t: TripSummary; members: ReadonlyMap<number, ListMember>; flipRank?: number; newSummary?: string }) {
  const places = placesGroups(t);
  const body = (
    <>
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <Link href={`/travel/${t.id}`} data-item-link={t.id} className="min-w-0 break-words font-medium text-gray-900 hover:text-blue-600">{t.name}</Link>
        <span className="min-w-0 break-words text-sm text-gray-500">
          {t.periodLabel}
          {t.spansTwoYears && <span className="ml-2 text-xs px-2 py-0.5 rounded-full font-medium bg-gray-100 text-gray-600">spans two years</span>}
        </span>
      </div>
      {places.length > 0 || t.memberIds.length > 0 ? (
        <div className="mt-1 flex min-w-0 flex-wrap items-start gap-x-3 gap-y-1">
          {places.length > 0 ? (
            <div data-item-places="" className="min-w-0 break-words text-sm text-gray-600">
              {places.map((g) => (
                <p key={g.kind} data-item-places-line="">
                  {g.kind === 'parks'
                    ? g.items.map((name, i) => (
                      <span key={i}>
                        {i > 0 ? ', ' : null}
                        <span className="whitespace-nowrap"><svg data-park-tree="" aria-hidden="true" width={9} height={12} viewBox="0 0 24 33" className="mr-1 inline-block align-[-1px] text-emerald-600"><path d={PIN_TREE_PATH} fill="currentColor" /></svg>{name}</span>
                      </span>
                    ))
                    : g.kind === 'states'
                      ? g.items.map((name, i) => {
                        const shape = stateShape(g.codes?.[i] ?? '');
                        return (
                          <span key={i}>
                            {i > 0 ? ', ' : null}
                            <span className="whitespace-nowrap">{shape === null ? null : <svg data-state-shape="" aria-hidden="true" width={16} height={12} viewBox={shape.viewBox} className="mr-1 inline-block align-[-1px] text-slate-500"><path d={shape.d} fill="currentColor" /></svg>}{name}</span>
                          </span>
                        );
                      })
                      : g.items.join(', ')}
                </p>
              ))}
            </div>
          ) : null}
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
      {newSummary !== '' ? <p data-new-summary="" className="mt-1 min-w-0 break-words text-xs font-medium text-emerald-700">{newSummary}</p> : null}
      {t.needsConfirm ? <TripItemAnswer id={t.id} /> : null}
      {showsMoney(t) ? <div data-item-money="" className="hidden group-data-[money=shown]/money:block"><TripMoneyBlock t={t} /></div> : null}
    </>
  );
  return (
    <li data-trip-id={t.id} data-pending={t.needsConfirm ? 'true' : undefined}
      style={flipRank === undefined ? undefined : ({ '--flip': flipRank } as React.CSSProperties)}
      className={`min-w-0 rounded-xl border border-gray-200 p-4 hover:bg-gray-50${flipRank === undefined ? '' : ' group-data-[sort=flipped]/sort:[order:var(--flip)]'}`}>
      {t.coverVersion === null ? body : (
        <div className="flex min-w-0 gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- an authenticated API image, not a static asset */}
          <img src={coverUrl(t.id, t.coverVersion)} alt="" loading="lazy" data-cover-thumb=""
            style={{ objectPosition: focusPosition(t.coverFocus ?? DEFAULT_FOCUS) }}
            className="h-14 w-14 shrink-0 rounded-lg bg-gray-100 object-cover" />
          <div className="min-w-0 flex-1">{body}</div>
        </div>
      )}
    </li>
  );
}

export default function TripItemsList({ groups, tab, members, year = null, newPlaces }: {
  groups: TravelListGroups<TripSummary>;
  tab: TravelTab;
  members: readonly ListMember[];
  /** The year the groups were filtered to, or `null` (and omitted) for All years. Only the empty sentence reads it. */
  year?: number | null;
  /** TR1ae: each item's first-time places by id, computed over the whole household list; absent draws no summary. */
  newPlaces?: ReadonlyMap<number, readonly NewPlaceMark[]>;
}) {
  const byId = new Map(members.map((m) => [m.id, m]));
  const summaryOf = (id: number) => newPlaceSummary(newPlaces?.get(id) ?? []);
  const flips = flippedRanks(tab, groups.dated);
  if (groups.dated.length === 0 && groups.undated.length === 0) {
    if (year !== null) return <p className="text-sm text-gray-400">{yearEmptySentence(tab, year)}</p>;
    return <p className="text-sm text-gray-400">{tab === 'upcoming' ? 'Nothing upcoming. Add a trip to start planning.' : tab === 'past' ? 'Nothing in the past yet.' : 'Nothing yet. Add a trip to start planning.'}</p>;
  }
  return (
    <div data-items={tab}>
      {groups.dated.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {groups.dated.map((t) => <Row key={t.id} t={t} members={byId} flipRank={flips.get(t.id)} newSummary={summaryOf(t.id)} />)}
        </ul>
      ) : null}
      {groups.undated.length > 0 ? (
        <section data-undated="" aria-labelledby="undated-heading" className="mt-6">
          <h2 id="undated-heading" className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">Date unknown</h2>
          <ul className="space-y-3">
            {groups.undated.map((t) => <Row key={t.id} t={t} members={byId} newSummary={summaryOf(t.id)} />)}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
