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
// Row layout (owner 2027-01-01): the period leads on the left (its own column from sm up, above the name on a phone),
// the name and places follow, and the member dots sit on the right.
//
// The dots show every member who went, whatever the map's `who` focus: the focus decides which rows are listed, not
// what a listed row says. Each dot is the member's colour with the first letter of their name inside in the palette's ink
// (owner 2027-01-01, as the phone chips under the map), and it carries the full name as its accessible label. Long names and long place lists wrap inside the card (`min-w-0`,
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
// FIRST-TIME PLACES (TR1ae, plan/tasks/TR1ae-new-place-detection/SPEC.md R8; owner 2027-01-01 supersedes the row's
// "New: 1 country, 2 states" line). A place that is someone's first visit carries the same "New" chip as on the item page,
// right after its name: placed by `markLines` (the catalog line, else the first city or typed place holding it, which then
// names the category, "New state"), worded by `newMarkText` as plain "New" (the colour says for whom; "New for Ann" is its title), coloured by
// `newPlaceChipStyle`. The page computes the marks over the WHOLE household list, never the filtered rows drawn here, so a
// year or person filter never changes a row's chips. A group with no chip renders exactly as before.
//
// NO COVER THUMBNAIL (owner 2027-01-01, supersedes TR1ag D2 / TR1aj D2): the cover photo shows only as the hero on
// /travel/[id]; list rows draw no image whatever `coverVersion` is.

import Link from 'next/link';
import { PIN_PALETTE, type PinColor } from '@b8/contracts/places';
import { travelPlaceLabel } from '@b8/contracts/travel';
import { placeFlag } from '@/lib/places/flag';
import { PIN_TREE_PATH } from '@/lib/places/pinGlyph';
import type { TripSummary } from '@b8/contracts/trips';
import { cityFlag, comparePastItems, shortTownLabel, showsMoney, yearEmptySentence, type TravelListGroups, type TravelTab } from '@/lib/travel/travelPage';
import { cityIdentity, type TripCity } from '@b8/contracts/travelCities';
import { TripMoneyBlock } from './TripsList';
import TripItemAnswer from './TripItemAnswer';
import { markLines, newMarkText, type NewPlaceLine, type NewPlaceMark } from '@/lib/travel/newPlaces';
import { newPlaceChipStyle } from '@/lib/travel/newPlaceChip';
import { stateFlagSrc } from '@/lib/places/stateFlag';

export interface ListMember {
  id: number;
  displayName: string;
  pinColor: PinColor;
}

/**
 * The item's places as up to four lines, each comma-joined and in this order: countries (territories count as countries,
 * TR1q), states by full name (with every state a city sits in, added or not), cities (PL4 cities, plus any older typed place "Name, Parent"; a US state parent reads as its
 * two-letter code, "Atlanta, GA", owner 2026-12-31), national parks. An empty line is left out,
 * and so is an orphan (no label). A summary always carries `cities`; the key is optional so a caller holding places alone
 * still reads the same.
 */
export function placesLines(t: Pick<TripSummary, 'places'> & { cities?: readonly TripCity[] }): string[] {
  return placesGroups(t).map((g) => g.items.join(', '));
}

/**
 * The lines of `placesLines` before joining, each tagged with its kind so a row can draw a fir tree before every park.
 * A park reads "<name> NP" (owner 2026-12-31), as on the map tooltip. A city hidden from the list on its item page (TR1am)
 * is not named; a group left empty by that is dropped like any empty group.
 */
export function placesGroups(t: Pick<TripSummary, 'places'> & { cities?: readonly TripCity[] }): { kind: 'countries' | 'states' | 'cities' | 'parks'; items: string[]; codes?: string[]; holds: NewPlaceLine[] }[] {
  const countries: string[] = [];
  const states: string[] = [];
  const stateCodes: string[] = [];
  const cities: string[] = [];
  const parks: string[] = [];
  // What each item of a group holds, parallel to its `items`, for the first-time chips (`markLines`).
  const countryHolds: NewPlaceLine[] = [];
  const stateHolds: NewPlaceLine[] = [];
  const cityHolds: NewPlaceLine[] = [];
  const parkHolds: NewPlaceLine[] = [];
  for (const p of t.places) {
    const label = travelPlaceLabel(p);
    if (label === null) continue;
    const flag = placeFlag(p);
    const text = flag === null ? label : `${flag} ${label}`;
    if ('name' in p && p.name !== undefined) {
      if (p.kind === 'state') { const town = shortTownLabel({ name: p.name, parentKind: 'state', code: p.code }); cities.push(flag === null ? town : `${flag} ${town}`); } else cities.push(text);
      cityHolds.push({ type: 'place', place: { kind: p.kind, code: p.code, name: p.name } });
    }
    else if (p.kind === 'state') { states.push(text); stateCodes.push(p.code); stateHolds.push({ type: 'place', place: { kind: p.kind, code: p.code } }); }
    else if (p.kind === 'park') { parks.push(`${text} NP`); parkHolds.push({ type: 'place', place: { kind: p.kind, code: p.code } }); }
    else { countries.push(text); countryHolds.push({ type: 'place', place: { kind: p.kind, code: p.code } }); }
  }
  // TR1am R5: a city the owner hid from the list (`onList === false`, exactly: an absent key is shown) is left out of this
  // text and nothing else. An older typed place above is never a city row, so it is never left out.
  // TR1ay R8: a city held more than once (one copy per visit) is named once, where its identity sorts; the copies share
  // their flag, so the first decides.
  const named = new Set<string>();
  for (const c of t.cities ?? []) {
    if (c.onList === false) continue;
    if (named.has(cityIdentity(c))) continue;
    named.add(cityIdentity(c));
    const f = cityFlag(c); const town = shortTownLabel(c); cities.push(f === null ? town : `${f} ${town}`);
    cityHolds.push({ type: 'city', city: { parentKind: c.parentKind, code: c.code } });
  }
  // A state a city (or an older typed place) sits in is listed on the States line without being added by hand (owner
  // 2027-01-01), once, after the states added directly. A city hidden from the list still names its state: the state was
  // still visited. As a catalog line it also takes the state's first-time chip (`markLines`).
  const implied = [
    ...(t.cities ?? []).filter((c) => c.parentKind === 'state').map((c) => c.code),
    ...t.places.filter((p) => p.kind === 'state' && 'name' in p && p.name !== undefined).map((p) => p.code),
  ];
  for (const code of implied) {
    if (stateCodes.includes(code)) continue;
    const label = travelPlaceLabel({ kind: 'state', code });
    if (label === null) continue;
    states.push(label); stateCodes.push(code); stateHolds.push({ type: 'place', place: { kind: 'state', code } });
  }
  const groups = [
    { kind: 'countries' as const, items: countries, holds: countryHolds },
    { kind: 'states' as const, items: states, codes: stateCodes, holds: stateHolds },
    { kind: 'cities' as const, items: cities, holds: cityHolds },
    { kind: 'parks' as const, items: parks, holds: parkHolds },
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

/** The first letter of a member's name, drawn inside their dot (same rule as the map chips' `initialOf`). */
function initialOf(name: string): string {
  return (Array.from(name.trim())[0] ?? '?').toLocaleUpperCase();
}

/** The first-time chip after a place's name: the item page's `NewPlaceTag` markup, drawn here on the server. */
// Owner 2027-01-01: on the list the chip's colour says whose place it is, so it reads just "New" ("New state"); the
// "New for <names>" words stay as its title and accessible name.
function NewChip({ identity, text, label, memberIds, colors }: { identity: string; text: string; label: string; memberIds: readonly number[]; colors: ReadonlyMap<number, PinColor> }) {
  return <span data-new-place={identity} style={newPlaceChipStyle(memberIds, colors)} title={label === text ? undefined : label} aria-label={label === text ? undefined : label}
    className="ml-1 min-w-0 break-words rounded-full px-1.5 text-[11px] font-medium leading-4 tracking-wide box-decoration-clone">{text}</span>;
}

function Row({ t, members, flipRank, marks = [] }: { t: TripSummary; members: ReadonlyMap<number, ListMember>; flipRank?: number; marks?: readonly NewPlaceMark[] }) {
  let places = placesGroups(t);
  // The chips, per group and item: `markLines` over every line in the order drawn, folded back onto the groups.
  const placed = marks.length === 0 ? [] : markLines(places.flatMap((g) => g.holds), marks);
  const names = new Map([...members].map(([id, m]) => [id, m.displayName]));
  const colors = new Map([...members].map(([id, m]) => [id, m.pinColor]));
  let at = 0;
  const allChips = places.map((g) => g.items.map(() => {
    const p = placed[at++] ?? null;
    return p === null ? null : <NewChip identity={`${p.mark.kind}:${p.mark.code}`} text={newMarkText(p.mark, p.mark.memberIds, names, { category: p.category })} label={newMarkText(p.mark, t.memberIds, names, { category: p.category })} memberIds={p.mark.memberIds} colors={colors} />;
  }));
  // Owner 2027-01-01: the list names a state only when it is new for someone (it carries a New chip); a States line
  // left empty is dropped. Chips were placed over the full groups above, so they are filtered alongside the items.
  const kept = places.map((g, gi) => {
    const row = allChips[gi] ?? [];
    if (g.kind !== 'states') return { g, row };
    const keep = g.items.map((_, i) => row[i] != null);
    return {
      g: { ...g, items: g.items.filter((_, i) => keep[i]), codes: g.codes?.filter((_, i) => keep[i]), holds: g.holds.filter((_, i) => keep[i]) },
      row: row.filter((_, i) => keep[i]),
    };
  }).filter(({ g }) => g.items.length > 0);
  places = kept.map(({ g }) => g);
  const chips = kept.map(({ row }) => row);
  const body = (
    <>
      <div className="flex min-w-0 items-start gap-3">
        <div className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-4">
          <span data-item-period="" className="block min-w-0 break-words text-sm text-gray-500 sm:w-40 sm:shrink-0">
            {t.periodLabel}
            {t.spansTwoYears && <span className="ml-2 text-xs px-2 py-0.5 rounded-full font-medium bg-gray-100 text-gray-600">spans two years</span>}
          </span>
          <div className="min-w-0 flex-1">
            <Link href={`/travel/${t.id}`} data-item-link={t.id} className="min-w-0 break-words font-medium text-gray-900 hover:text-blue-600">{t.name}</Link>
            {places.length > 0 ? (
              <div data-item-places="" className="min-w-0 break-words mt-1 text-sm text-gray-600">
                {places.map((g, gi) => (
                  <p key={g.kind} data-item-places-line="">
                    {g.kind === 'parks'
                      ? g.items.map((name, i) => (
                        <span key={i}>
                          {i > 0 ? ', ' : null}
                          <span className="whitespace-nowrap"><svg data-park-tree="" aria-hidden="true" width={9} height={12} viewBox="0 0 24 33" className="mr-1 inline-block align-[-1px] text-emerald-600"><path d={PIN_TREE_PATH} fill="currentColor" /></svg>{name}</span>{chips[gi]?.[i]}
                        </span>
                      ))
                      : g.kind === 'states'
                        ? g.items.map((name, i) => {
                          const flag = stateFlagSrc(g.codes?.[i] ?? '');
                          return (
                            <span key={i}>
                              {i > 0 ? ', ' : null}
                              <span className="whitespace-nowrap">{flag === null ? null : (
                                // eslint-disable-next-line @next/next/no-img-element -- a 12 px bundled flag; next/image adds nothing here
                                <img data-state-flag="" src={flag} alt="" aria-hidden="true" loading="lazy" decoding="async" className="mr-1 inline-block h-3 w-auto align-[-1px] ring-1 ring-black/10" />
                              )}{name}</span>{chips[gi]?.[i]}
                            </span>
                          );
                        })
                        : chips[gi]?.some((c) => c !== null)
                          ? g.items.map((name, i) => <span key={i}>{i > 0 ? ', ' : null}{name}{chips[gi]?.[i]}</span>)
                          : g.items.join(', ')}
                  </p>
                ))}
              </div>
            ) : null}
          </div>
        </div>
        {t.memberIds.length > 0 ? (
          <span data-item-members="" className="flex min-w-0 flex-wrap mt-1 max-w-[5rem] shrink-0 items-center justify-end gap-1">
            {t.memberIds.map((id) => {
              const m = members.get(id);
              if (!m) return null;
              const colour = PIN_PALETTE.find((c) => c.key === m.pinColor) ?? PIN_PALETTE[0];
              return <span key={id} data-item-member={id} role="img" aria-label={m.displayName} title={m.displayName}
                style={{ backgroundColor: colour.hex, color: colour.ink }}
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold leading-none ring-1 ring-white">{initialOf(m.displayName)}</span>;
            })}
          </span>
        ) : null}
      </div>
      {t.needsConfirm ? <TripItemAnswer id={t.id} /> : null}
      {showsMoney(t) ? <div data-item-money="" className="hidden group-data-[money=shown]/money:block"><TripMoneyBlock t={t} /></div> : null}
    </>
  );
  return (
    <li data-trip-id={t.id} data-pending={t.needsConfirm ? 'true' : undefined}
      style={flipRank === undefined ? undefined : ({ '--flip': flipRank } as React.CSSProperties)}
      className={`min-w-0 rounded-xl border border-gray-200 p-4 hover:bg-gray-50${flipRank === undefined ? '' : ' group-data-[sort=flipped]/sort:[order:var(--flip)]'}`}>
      {body}
    </li>
  );
}

export default function TripItemsList({ groups, tab, members, year = null, newPlaces }: {
  groups: TravelListGroups<TripSummary>;
  tab: TravelTab;
  members: readonly ListMember[];
  /** The year the groups were filtered to, or `null` (and omitted) for All years. Only the empty sentence reads it. */
  year?: number | null;
  /** TR1ae: each item's first-time places by id, computed over the whole household list; absent draws no chip. */
  newPlaces?: ReadonlyMap<number, readonly NewPlaceMark[]>;
}) {
  const byId = new Map(members.map((m) => [m.id, m]));
  const marksOf = (id: number) => newPlaces?.get(id) ?? [];
  const flips = flippedRanks(tab, groups.dated);
  if (groups.dated.length === 0 && groups.undated.length === 0) {
    if (year !== null) return <p className="text-sm text-gray-400">{yearEmptySentence(tab, year)}</p>;
    return <p className="text-sm text-gray-400">{tab === 'upcoming' ? 'Nothing upcoming. Add a trip to start planning.' : tab === 'past' ? 'Nothing in the past yet.' : 'Nothing yet. Add a trip to start planning.'}</p>;
  }
  return (
    <div data-items={tab}>
      {groups.dated.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {groups.dated.map((t) => <Row key={t.id} t={t} members={byId} flipRank={flips.get(t.id)} marks={marksOf(t.id)} />)}
        </ul>
      ) : null}
      {groups.undated.length > 0 ? (
        <section data-undated="" aria-labelledby="undated-heading" className="mt-6">
          <h2 id="undated-heading" className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">Date unknown</h2>
          <ul className="space-y-3">
            {groups.undated.map((t) => <Row key={t.id} t={t} members={byId} marks={marksOf(t.id)} />)}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
