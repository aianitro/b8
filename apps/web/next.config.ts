import path from "node:path";
import type { NextConfig } from "next";

/**
 * The eleven top-level API segments that moved under `/api/v1/` in P1-10b.
 *
 * ENUMERATED, NOT A WILDCARD. `/api/:path*` would also match `/api/v1/...` and rewrite it onto
 * itself, and the negative-lookahead spelling that avoids that is a regex nobody reading this file
 * six months from now would be certain about. A list cannot loop: `v1` is not in it, so a request
 * that has already been rewritten cannot match a second time.
 *
 * It is also the honest inventory. Adding a new endpoint means adding it at `/api/v1/` and NOT
 * touching this list — the list is a record of what used to live somewhere else, and it only ever
 * shrinks, as the web UI stops calling the old paths.
 */
const MIGRATED_SEGMENTS = [
  'accounts', 'budget', 'categories', 'chat', 'import', 'plaid',
  'properties', 'rules', 'sync', 'transactions', 'transfers',
] as const;

const nextConfig: NextConfig = {
  // Pruned server output (just the traced node_modules subset + server.js) instead of the
  // full node_modules tree, so the Docker runtime image (Dockerfile) stays small.
  output: 'standalone',

  /**
   * THE WORKSPACE ROOT, and this line is load-bearing after P1-10a.
   *
   * Next's own docs on `output`: *"While tracing in monorepo setups, the project directory is used
   * for tracing by default... any files outside of that folder will not be included."* This app now
   * lives at `apps/web`, its dependencies are hoisted to the repo root's `node_modules`, and
   * `@b8/contracts` is a sibling package — so with the default root, the standalone build would
   * trace none of them and the server would fail at require time rather than at build time.
   *
   * Setting it also CHANGES THE OUTPUT LAYOUT: server.js lands at
   * `.next/standalone/apps/web/server.js` with `node_modules` hoisted alongside at
   * `.next/standalone/node_modules`, rather than everything sitting flat in `.next/standalone`.
   * `ops/server/start-web.sh` and the Dockerfile both encode that path and were updated with this.
   */
  outputFileTracingRoot: path.join(__dirname, '../..'),

  /**
   * The old paths keep working while the UI is switched over, which is what ROADMAP.md step 10
   * means by "old routes proxying".
   *
   * A REWRITE AND NOT A REDIRECT. A redirect changes the URL the client sees and, on a 307, makes
   * every caller do two round trips; worse, a browser `fetch` that follows a redirect on a POST is
   * a place where method and body handling has historically gone wrong. A rewrite is internal —
   * same request, same method, same body, resolved to a different file.
   *
   * `proxy.ts` runs BEFORE this, on the original path, so the auth boundary is unaffected either
   * way: both the old path and the new one require a session, and the five pre-auth surfaces all
   * live under `/api/v1/auth/` already and never moved.
   */
  // The balances page was folded into the accounts page (its tabs, cards and per-account balances
  // all live there now). Permanent, because nothing will be served at /balances again; Next carries
  // the query string across, so `?landscape=capital` still opens the Capital tab.
  //
  // TV1b (SPEC-TV1b.md Q7, owner decision D10): Trips and Places became the one Travel page. Their old addresses redirect
  // there, TEMPORARILY (307, never cached by a browser, so a later change of mind is not stuck in anyone's cache), and Next
  // carries the query string across, so `/places?who=3&map=us` keeps its focus and `/trips?tab=past` its tab. `/trips/:id`
  // takes any id text: a non-numeric one then answers 404 on the new page, as it did on the old. The old Nights & Miles
  // tab links (`/travel?tab=balances`…) are NOT here: only a single, exactly spelled `tab` may redirect, and a `has`
  // rule here would match a repeated one by its last value, so `app/travel/page.tsx` decides that one itself.
  async redirects() {
    return [
      { source: '/balances', destination: '/accounts', permanent: true },
      { source: '/trips', destination: '/travel', permanent: false },
      { source: '/trips/:id', destination: '/travel/:id', permanent: false },
      { source: '/places', destination: '/travel', permanent: false },
    ];
  },

  /**
   * NO REFERRER FROM THE LOGIN PAGE (P7-41a2). An invitation link opens `/login` with its code in
   * the fragment, and a browser never puts a fragment in a `Referer` — so this is belt and braces
   * rather than the protection itself. It covers the moment before the page has scrubbed the
   * address bar, any subresource or navigation the page starts, and any future edit that moves the
   * code somewhere a Referer would carry. A header rather than a `<meta>` because it applies before
   * a single byte of the document is parsed, and because the page is a client component that cannot
   * export metadata.
   */
  async headers() {
    return [{ source: '/login', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] }];
  },

  async rewrites() {
    return [
      {
        source: `/api/:segment(${MIGRATED_SEGMENTS.join('|')})/:rest*`,
        destination: '/api/v1/:segment/:rest*',
      },
    ];
  },
};

export default nextConfig;
