// Test helper (owner 2027-01-01): the item header's markup with the detected countries/states strip (`TripDetectedRegions`)
// taken out, so the pinned header hashes and flag-order checks written before it keep proving the rest unchanged byte for byte.
// Owner 2027-01-02: the note's idle status span sits in a `flex` wrapper (it left a blank row under the cover photo); the
// wrapper is unwrapped too, so those hashes still pin everything else.
const NOTE_TICK = '<span aria-live="polite" class="inline-flex shrink-0 items-center text-xs text-gray-400"></span>';

export function stripRegions(html: string): string {
  return html
    .replace(/<section data-item-regions=""[\s\S]*?<\/section>/, '')
    .replace(`<div class="flex">${NOTE_TICK}</div>`, NOTE_TICK);
}
