// Test helper (owner 2027-01-01): the item header's markup with the detected countries/states strip (`TripDetectedRegions`)
// taken out, so the pinned header hashes and flag-order checks written before it keep proving the rest unchanged byte for byte.
export function stripRegions(html: string): string {
  return html.replace(/<section data-item-regions=""[\s\S]*?<\/section>/, '');
}
