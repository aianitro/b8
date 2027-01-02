// Travel item page (owner 2027-01-01): the countries (emoji flag + name) and US states (bundled flag + name) the item touches,
// as `detectedRegions` works them out, between the head or cover photo and the Places box. Nothing is drawn when the item
// touches neither.

import { countryFlag } from '@/lib/places/flag';
import { stateFlagSrc } from '@/lib/places/stateFlag';
import type { DetectedRegion } from '@/lib/travel/detectedRegions';
import { newMarkText, type NewPlaceNames } from '@/lib/travel/newPlaces';
import { newPlaceChipStyle, type NewPlaceColors } from '@/lib/travel/newPlaceChip';

/** A state's first-time chip (owner 2027-01-02): the list's plain "New" in the members' colours, names in title/aria-label. */
export interface RegionNewMarks { states: ReadonlyMap<string, readonly number[]>; itemMemberIds: readonly number[]; names: NewPlaceNames; colors: NewPlaceColors }

const CHIP = 'inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2.5 py-0.5 text-xs text-gray-700';

export default function TripDetectedRegions({ countries, states, marks }: { countries: readonly DetectedRegion[]; states: readonly DetectedRegion[]; marks?: RegionNewMarks }) {
  if (countries.length === 0 && states.length === 0) return null;
  return (
    <section data-item-regions="" aria-label="Countries and states" className="mt-4 flex min-w-0 flex-col gap-2">
      {countries.length > 0 ? (
        <ul data-item-regions-countries="" aria-label="Countries" className="flex min-w-0 flex-wrap gap-1.5">
          {countries.map((c) => {
            const flag = countryFlag(c.code);
            return <li key={c.code} data-region-country={c.code} className={CHIP}>{flag === null ? null : <span aria-hidden="true">{flag}</span>}{c.name}</li>;
          })}
        </ul>
      ) : null}
      {states.length > 0 ? (
        <ul data-item-regions-states="" aria-label="States" className="flex min-w-0 flex-wrap gap-1.5">
          {states.map((s) => {
            const src = stateFlagSrc(s.code);
            return (
              <li key={s.code} data-region-state={s.code} className={CHIP}>
                {src === null ? null : (
                  // eslint-disable-next-line @next/next/no-img-element -- a 12 px bundled flag; next/image adds nothing here
                  <img data-state-flag="" src={src} alt="" aria-hidden="true" loading="lazy" decoding="async" className="inline-block h-3 w-auto ring-1 ring-black/10" />
                )}
                {s.name}
                <StateNew code={s.code} marks={marks} />
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

function StateNew({ code, marks }: { code: string; marks: RegionNewMarks | undefined }) {
  const memberIds = marks?.states.get(code);
  if (marks === undefined || memberIds === undefined || memberIds.length === 0) return null;
  const label = newMarkText({ category: 'state', memberIds: [...memberIds] }, marks.itemMemberIds, marks.names);
  return <span data-new-place={`state:${code}`} style={newPlaceChipStyle(memberIds, marks.colors)} title={label === 'New' ? undefined : label} aria-label={label === 'New' ? undefined : label}
    className="rounded-full px-1.5 text-[11px] font-medium leading-4 tracking-wide">New</span>;
}
