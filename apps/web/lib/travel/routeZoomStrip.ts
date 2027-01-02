// Test helper (owner 2027-01-01): the Route markup with the client zoom wrapper (`TripRouteZoom`, at 1x with no tip) taken
// out, so the pinned TR1as / TR1aw hashes keep proving the server-drawn svg and legend unchanged byte for byte.
export function stripRouteZoom(html: string): string {
  return html
    .replace(/<div data-route-zoom=""[^>]*>/, '')
    .replace(/(<\/svg>)<div class="absolute right-2[\s\S]*?<\/button><\/div><\/div><\/div>/, '$1');
}
