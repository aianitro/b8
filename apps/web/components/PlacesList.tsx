'use client';

// Places (PL1) — the active bucket's list on /places: every place of the catalog, alphabetical by
// name as the catalog is, never reordered by who visited it, with one tick (and year) per member.
//
// THE ONLY FILTERING HERE IS THE SEARCH: a case-insensitive substring of the place's name, over the
// catalog's rows. Nothing is counted on this side; the counts in the member strip are the server's
// (SPEC.md S12, PL1-UI4). A search that matches nothing says so in a sentence, never an empty table.
//
// ONE STRUCTURE FOR BOTH WIDTHS, so each place is in the page once (the harness counts the rows):
// from `sm` up the rows line up as a table with a column per member, the member's name in the header;
// below `sm` each row is a card with a line per member, the name beside the tick and the tick's label
// at least 44 px tall.

import { useState } from 'react';
import { PLACE_COUNTRIES, PLACE_PARKS, PLACE_STATES } from '@b8/contracts/placesCatalog';
import type { PlaceKind, PlaceMember, PlaceVisit } from '@b8/contracts/places';
import PlacesVisitCell from './PlacesVisitCell';

interface Row { code: string; name: string; states?: readonly string[] }

const CATALOG: Record<PlaceKind, readonly Row[]> = { country: PLACE_COUNTRIES, state: PLACE_STATES, park: PLACE_PARKS };
const NOUN: Record<PlaceKind, string> = { country: 'countries', state: 'states', park: 'national parks' };

export default function PlacesList({ kind, members, visits }: {
  kind: PlaceKind;
  members: Pick<PlaceMember, 'id' | 'displayName'>[];
  /** This bucket's visits, as the server sent them. */
  visits: PlaceVisit[];
}) {
  const [query, setQuery] = useState('');
  const stored = new Map<string, number | null>(visits.map((v) => [`${v.memberId} ${v.code}`, v.year]));
  const needle = query.trim().toLowerCase();
  const rows = needle === '' ? CATALOG[kind] : CATALOG[kind].filter((r) => r.name.toLowerCase().includes(needle));

  return (
    <section aria-label={`List of ${NOUN[kind]}`}>
      <input
        type="search"
        data-place-search=""
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={`Search ${NOUN[kind]}`}
        aria-label={`Search ${NOUN[kind]} by name`}
        className="mb-3 w-full rounded-lg border border-gray-200 px-3 py-2 text-base sm:text-sm sm:max-w-xs"
      />
      {members.length === 0 ? (
        <p className="text-sm text-gray-400">No household members yet, so there is nothing to tick.</p>
      ) : rows.length === 0 ? (
        <p data-no-match="" className="text-sm text-gray-400">
          No place matches that search.{' '}
          <button type="button" onClick={() => setQuery('')} className="underline hover:text-gray-600">Clear the search</button>
        </p>
      ) : (
        <div role="table" aria-label={`${NOUN[kind]} visited`} className="space-y-2 sm:space-y-0">
          <div role="row" className="hidden border-b pb-2 text-xs font-medium text-gray-400 sm:flex">
            <span role="columnheader" className="flex-1">Place</span>
            {members.map((m) => <span key={m.id} role="columnheader" className="w-44 shrink-0 break-words">{m.displayName}</span>)}
          </div>
          {rows.map((r) => (
            <div key={r.code} role="row" data-place-row="" data-kind={kind} data-code={r.code}
              className="rounded-xl border border-gray-200 p-3 sm:flex sm:items-start sm:rounded-none sm:border-0 sm:border-b sm:px-0 sm:py-2 sm:hover:bg-gray-50">
              <div role="cell" className="mb-1 min-w-0 flex-1 text-sm font-medium text-gray-900 sm:mb-0 sm:font-normal">
                {r.name}
                {r.states ? <span className="ml-2 text-xs text-gray-400">{r.states.join(', ')}</span> : null}
              </div>
              {members.map((m) => {
                const key = `${m.id} ${r.code}`;
                const visited = stored.has(key);
                const year = stored.get(key) ?? null;
                return (
                  <div key={`${m.id}-${visited}-${year ?? 'none'}`} role="cell" className="sm:w-44 sm:shrink-0">
                    <PlacesVisitCell memberId={m.id} memberName={m.displayName} kind={kind} code={r.code} placeName={r.name} visited={visited} year={year} />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
