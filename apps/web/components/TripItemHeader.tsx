'use client';

// Travel (TV1b, SPEC-TV1b.md Q10, Q11) — the head of /travel/<id>: the back link to the Travel list on the item's own
// tab, the name, the period ("Date unknown" for an undated item), the "Did you go?" answers of a pending item, the
// "We already went" mark, the note, the item's places by their labels and the members who went (name and colour), then
// Edit (the travel item form, with places, members and dates, including "No date") and Delete behind a confirmation.
//
// It replaced the old trip page's head (removed in TV1d) and keeps its rules: deleting an item removes its lines and releases its charges
// (the ledger rows stay exactly as they were, which the confirmation says), and its places and members go with it.
//
// An item with places and nobody who went is on no map; the head says so in one sentence (`NO_MEMBER_NOTE`).
//
// PLACE DATES (TR1u, SPEC.md R7). A place or city with a visit date shows it beside its label as '14 Mar 2026' (the
// contract's `tripPlaceDateLabel`, the one copy of that format), and the list runs dated lines first by date, then the
// rest in the old order (`itemPlaceLines`). A line with no date gets no span and no placeholder, so an item with no dates
// renders exactly the markup it did before.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { PIN_PALETTE, type PinColor } from '@b8/contracts/places';
import { travelPlaceLabel } from '@b8/contracts/travel';
import { placeFlag } from '@/lib/places/flag';
import { CITY_UNRESOLVED_TEXT, cityFlag } from '@/lib/travel/travelPage';
import { cityLabel } from '@b8/contracts/travelCities';
import { PIN_TREE_PATH } from '@/lib/places/pinGlyph';
import { tripPlaceDateLabel, type TripDetail } from '@b8/contracts/trips';
import { tripRequest } from '@/lib/tripsClient';
import { NO_MEMBER_NOTE, itemPlaceLines } from '@/lib/travel/travelPage';
import TripItemForm from './TripItemForm';
import TripItemAnswer from './TripItemAnswer';

export interface HeaderMember {
  id: number;
  displayName: string;
  pinColor: PinColor;
}

export default function TripItemHeader({ trip, members, today }: { trip: TripDetail; members: readonly HeaderMember[]; today: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const byId = new Map(members.map((m) => [m.id, m]));
  const went = trip.memberIds.map((id) => byId.get(id)).filter((m): m is HeaderMember => m !== undefined);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await tripRequest('DELETE', `/api/v1/trips/${trip.id}`);
      router.push(`/travel?tab=${trip.tab}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
      setBusy(false);
    }
  }

  return (
    <div className="mb-6 min-w-0">
      <Link href={`/travel?tab=${trip.tab}`} data-back="travel" className="inline-flex min-h-11 items-center text-sm text-gray-500 hover:text-gray-800 sm:min-h-0">‹ Travel</Link>
      {editing ? (
        <div className="mt-3">
          <TripItemForm item={trip} members={members} today={today} onDone={() => setEditing(false)} />
        </div>
      ) : (
        <>
          <div data-item-head="" className="mt-2 flex min-w-0 flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold text-gray-900 break-words">{trip.name}</h1>
              <p className="mt-1 text-sm text-gray-500">
                {trip.periodLabel}
                {trip.spansTwoYears && trip.start !== null && <span className="ml-2 text-xs px-2 py-0.5 rounded-full font-medium bg-gray-100 text-gray-600">spans two years · counts in {trip.start.slice(0, 4)}</span>}
                {trip.went && <span data-went="" className="ml-2 text-xs px-2 py-0.5 rounded-full font-medium bg-gray-100 text-gray-600">We already went</span>}
              </p>
              {trip.note && <p className="mt-2 text-sm text-gray-600 whitespace-pre-wrap break-words">{trip.note}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <button type="button" data-item-edit="" onClick={() => setEditing(true)} className="min-h-11 text-gray-500 hover:text-gray-800 sm:min-h-0">Edit</button>
              {confirming ? (
                <span data-confirm="delete-trip" className="flex flex-wrap items-center gap-2">
                  <span className="text-gray-600">Delete this item? Its charges stay in the ledger.</span>
                  <button type="button" disabled={busy} onClick={remove} className="min-h-11 font-medium text-red-600 hover:text-red-700 disabled:opacity-50 sm:min-h-0">
                    {busy ? 'Deleting…' : 'Delete item'}
                  </button>
                  <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="min-h-11 text-gray-500 hover:text-gray-800 disabled:opacity-50 sm:min-h-0">Keep</button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirming(true)} className="min-h-11 text-red-400 hover:text-red-600 sm:min-h-0">Delete</button>
              )}
            </div>
          </div>
          {trip.needsConfirm ? <TripItemAnswer id={trip.id} afterRemove="list" /> : null}
          <section data-item-where="" aria-label="Places and who went" className="mt-4 grid min-w-0 gap-3 rounded-xl border border-gray-200 p-4 sm:grid-cols-2">
            <div className="min-w-0">
              <h2 className="text-xs font-medium text-gray-400">Places</h2>
              {trip.places.length === 0 && trip.cities.length === 0 ? <p className="mt-1 text-sm text-gray-400">No places yet.</p> : (
                <ul data-item-places="" className="mt-1 min-w-0 space-y-1 text-sm text-gray-700">
                  {/* One place per line: a fixed icon column (flag, or a fir tree for a national park), then the label, then
                      the visit date when there is one. PL4: a city reads alike, and an unresolved one says it has no pin of
                      its own. TR1u: dated lines first by date, then the rest with places before cities, as before. */}
                  {itemPlaceLines(trip).map((line) => {
                    if (line.type === 'place') {
                      const p = line.place;
                      return (
                        <li key={`${p.kind}-${p.code}-${p.name ?? ''}`} data-item-place={p.kind} className="flex min-w-0 items-start gap-2">
                          <PlaceIcon flag={placeFlag(p)} park={p.kind === 'park'} />
                          <span className="min-w-0 break-words">{travelPlaceLabel(p) ?? p.code}</span>
                          <PlaceDate day={p.visitedOn} />
                        </li>
                      );
                    }
                    const c = line.city;
                    return (
                      <li key={`city-${c.parentKind}-${c.code}-${c.name}`} data-item-city={c.source} className="flex min-w-0 items-start gap-2">
                        <PlaceIcon flag={cityFlag(c)} park={false} />
                        <span className="min-w-0 break-words">
                          {cityLabel(c) ?? c.name}
                          {c.source === 'unresolved' ? <span data-city-unresolved="" className="ml-1 text-xs text-gray-400">({CITY_UNRESOLVED_TEXT})</span> : null}
                        </span>
                        <PlaceDate day={c.visitedOn} />
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-medium text-gray-400">Who went</h2>
              {went.length === 0 ? <p className="mt-1 text-sm text-gray-400">Nobody picked yet.</p> : (
                <ul data-item-members="" className="mt-1 flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-sm text-gray-700">
                  {went.map((m) => (
                    <li key={m.id} data-item-member={m.id} className="flex min-w-0 items-center gap-1.5">
                      <span aria-hidden="true" style={{ backgroundColor: (PIN_PALETTE.find((c) => c.key === m.pinColor) ?? PIN_PALETTE[0]).hex }}
                        className="inline-block h-3 w-3 shrink-0 rounded-full" />
                      <span className="min-w-0 break-words">{m.displayName}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {(trip.places.length > 0 || trip.cities.length > 0) && trip.memberIds.length === 0 ? <p data-no-member-note="" className="text-xs text-gray-500 sm:col-span-2">{NO_MEMBER_NOTE}</p> : null}
          </section>
        </>
      )}
      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
    </div>
  );
}

/** The icon column of a places line: the flag, a green fir tree for a national park, or an empty slot so labels align. */
function PlaceIcon({ flag, park }: { flag: string | null; park: boolean }) {
  return (
    <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center">
      {park
        ? <svg data-park-tree="" width={11} height={15} viewBox="0 0 24 33" className="text-emerald-600"><path d={PIN_TREE_PATH} fill="currentColor" /></svg>
        : flag}
    </span>
  );
}

/**
 * TR1u: a line's visit date, '14 Mar 2026', after its label; nothing at all when the line has none (no dash, no "Date
 * unknown"). It never shrinks or wraps, so on a phone a long label wraps beside it instead of running under it.
 */
function PlaceDate({ day }: { day: string | null | undefined }) {
  if (typeof day !== 'string' || day === '') return null;
  return <span data-item-place-date="" className="shrink-0 whitespace-nowrap text-xs leading-5 text-gray-500">{tripPlaceDateLabel(day)}</span>;
}
