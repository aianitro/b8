#!/usr/bin/env node
// The HTTP surface check for P7-41b: every page, over a real `next dev`, as the recipient and as the
// giver of a gift. Scenarios H1 to H10 of plan/tasks/P7-41b-gifts/SPEC.md.
//
//   node apps/web/scripts/gifts-surface-check.mjs                       (from the repo root)
//
// It prints one line per step, `H<n> PASS <what was observed>`, then `OK H1-H10`. The first failing
// step prints `H<n> FAIL <observed>` and the script exits non-zero after cleaning up.
//
// P8-42a added H11 (the loyalty page and overview, SPEC.md S10 of P8-42a-loyalty-model-page-import).
// P8-42b added H12 (a credit card linked to a membership, its annual fee held by a second gift, the
// fee watch on /travel, /accounts/<card> and the API through every state). P8-42b2 added H13 (the
// earn estimate and its comparison with the next reading, with a gift-held row that must not count,
// driven by the pinned fixture `lib/fixtures/loyalty-earn-cases.json`). P8-42c1 added H14 (the
// loyalty inbox panel on /travel and the on-demand poll route, against a mailbox that cannot be
// reached). P8-42c2 added H15 (the reading queue, its wording and its three actions, and the read
// route, with no API key and a model endpoint that cannot be reached), so the final success line is
// now `OK H1-H18`: P8-42d added H16 (a balance from a screenshot: the "Update from screenshot" control on
// every membership, the "Needs a screenshot" section, the read route answering `disabled` with no key,
// and the confirm route clearing the prompt).
// P8-42e1 added H17 (the "Hotel stays" section: the typed stays route and the held-booking route over
// real HTTP for both people, this year's counted nights, a cancellation leaving the dash, and no full
// confirmation code or member number in any response).
// P8-42e1b added H18 (the "Flights" section: the typed route `/api/v1/loyalty/segments` and the
// held-flight route `/api/v1/loyalty/inbox/flights/<id>` over real HTTP for both people, both flight
// lists, a typed cancellation leaving a leg in no list, and no full confirmation code or
// frequent-flyer number in any response).
// P8-42e2 added H19 (the "Redemptions" and "Elite progress" sections: the redemption edit route, its
// cash-rate screenshot read and confirm routes, and the elite target route over real HTTP for both
// people; the read answering `disabled` with no key; one fixed price string shown exactly as stored;
// and no full confirmation code or member number in any response), so the final line was `OK H1-H19`.
// P8-42e2c added H20 (the "Stay charges" section: the stay-charge route over real HTTP for both
// people, an offered charge shown as a date, the stored amount after a dollar sign and an account name,
// a gift-held charge offered to nobody and refused with the same body as a missing one, a confirm and
// an unlink, the same section text for both people, and no full code, member number or held row's text
// in any response), so the final line was `OK H1-H20`.
// P8-42f added H21 (the "Point transfers" section: the typed transfer route and the transfer action
// route over real HTTP for both people, 401 with no credential, 403 for a read-scope token, 400 for
// malformed bodies and 404 for an unknown transfer, a typed departure shown as an open transfer with
// its stored digit amount, dismissed by the other person, and no member number in any response), so
// the final line was `OK H1-H21`.
// P8-42g added H22 (the "Expiry watch" section: the inactivity rule route over real HTTP for both
// people, 401 with no credential, 403 for a read-scope token, 400 for malformed bodies and 404 for an
// unknown program, a typed rule shown on /travel and cleared by the other person, an instrument expiring
// soon shown as its phrase, and no member number in any response), so the final line was
// `OK H1-H22`.
// P8-42i14 added H23 (deleting a membership: the DELETE route over real HTTP for both people, 401 with
// no credential, 403 for a read-scope token, 400 for a malformed id, 404 for an unknown one, 409 with
// nothing changed while a stay points at the membership, 204 for one with readings and a certificate,
// its row and its delete dialog gone from /travel for both people, and no member number in any
// response), so the final line was `OK H1-H23`.
// UX2 added H24 (the giver's gift mark on /transactions: a fresh recipient, a held row and a plain one
// of its own, the giver's mark named and titled `Hidden from <recipient> until <reveal date>` on that
// row alone, the recipient's and a third viewer's HTML and flight data holding none of it, nobody and a
// revoked session refused, the reveal boundary on Postgres's calendar, equal counts, another giver's
// row unmarked, no mark on the other row pages and none of it in the server's output), so the final
// line was `OK H1-H24`. Run with `GIFTS_CHECK_DUMP_DIR=<dir>`, H24 also writes each viewer's
// /transactions HTML and flight body there before asserting anything, for a byte diff against the
// same script run at an earlier commit; unset, nothing is written and every request is the same.
// P8-42i15 added H25 (the balance history: `GET /api/v1/loyalty/memberships/<id>/observations` over
// real HTTP for both people, the exact key sets and the as-of order with the oldest reading inserted
// last, an empty history, the same body for the second user and a read-scope token, 401 with no
// credential, 400 for a malformed id, 404 for an unknown one, and the `Balance history:` icon on every
// seeded row of /travel for both people), so the final line was `OK H1-H25`.
// TR1a added H26 (trips: /trips, /trips?tab=past and /trips/<id> of a seeded trip holding the gift
// row and the ordinary row as charges, for the recipient and the giver; the trip detail and the
// candidate list over the API by cookie and by read token; a PUT of the held row's link refused with
// the body of a missing row and nothing stored; the reveal date moved and moved back; and equal
// figures for both people on a trip with no gift charge), so the final line is now `OK H1-H26`. The
// seeded trip lives in the base world (`w.trip`), because H1 and H2 fetch every page and
// `app/trips/[id]/page.tsx` needs an id.
// TR1b added H27 (trip suggestions: a year trip from 2000 to 2100, `ZQ1B Surface Trip`, whose window
// holds any date, so no probe depends on the calendar; the Suggested section of its page and
// `GET /api/v1/trips/<id>/suggestions` for the recipient by cookie and by read token and for the giver,
// the page and the route agreeing row for row; "Not this trip" PUT and DELETE on the held row refused
// with the body of a missing row and nothing stored; the reveal date moved and moved back; a giver's
// dismissal of an ordinary row seen by the recipient, undone by the recipient; 401 with no credential
// and 403 for a read token's write), so the final line is now `OK H1-H27`.
// P8-42i made /travel four tabs (Balances by default, then `?tab=trips`, `?tab=certificates`,
// `?tab=inbox`) with the balances as one table, so each step reads the tab its content moved to: H14
// and H15 the inbox tab, H17 to H21 the trips tab. H16 counts the amber dots (`data-attention=
// "screenshot"`) against the due list instead of a section heading, H19 no longer looks for elite
// progress on the page (its route is still checked), and H22 finds the finding's phrase on the row of
// the Balances table and no section heading.
// TV1b moved Nights & Miles to /travel/miles, unchanged, and made /travel the one Travel page (trips,
// planned visits and visited places as travel items, with the map). Every loyalty step (H11 to H25) now
// requests /travel/miles with the same assertions; H26 and H27 request /travel, /travel?tab=past and
// /travel/<id> where they requested /trips; H1 and H2 classify and fetch the three Travel pages. TV1b
// added H28 (the redirect table: /trips, /trips/<id>, /places and the four old Nights & Miles tab values
// on /travel answer 307 with a relative Location keeping the query exactly; nine URLs, a repeated and a
// differently spelled tab among them, answer 200 with none; Bookings on /travel/miles?tab=trips; the
// Nights & Miles button and a seeded item's filled pin on /travel), so the final line is now `OK H1-H28`.
//
// THE MAILBOX VARIABLES. The dev server never inherits a `LOYALTY_IMAP_` variable from the shell that
// runs this script: every one is removed from its environment, and five are then set to fabricated
// values — the loopback address, a port this script bound and closed a moment before spawning, TLS,
// and the canary user and password of `lib/fixtures/loyalty-inbox/cases.json`. A poll therefore
// always fails to connect, and a real credential cannot be reached from here whatever is exported.
//
// THE MODEL VARIABLES (P8-42c2). The same holds for Claude: every inherited `ANTHROPIC_` variable is
// removed and `ANTHROPIC_API_KEY` is then set blank (so `.env.local` cannot supply one and reading is
// disabled), and `ANTHROPIC_BASE_URL` is set
// to another loopback port this script bound and closed, so even a client built by mistake could
// reach nothing.
//
// ─── Why it needs its own database ────────────────────────────────────────────────────────────
//
// It makes its OWN scratch database, `b8_gifts_check`, by that hard-coded name. It never reads
// DATABASE_URL, refuses to touch any other name, and drops the database at the end, so no setting
// anywhere can aim it at the owner's ledger. Everything in it is fabricated and seeded with `psql`
// the way `screenshots.mjs` seeds a session: an owner called "Owner" (the RECIPIENT here), a second
// user called "Test User Two" (the GIVER), a browser session for each, two accounts on a fabricated
// Plaid item, one property, a gift category, a gift held row and an ordinary row. Every text field of
// the held row — and of its `plaid_raw` — carries the canary `ZQ41BGIFTROW`, so a leak is found by
// substring in any case. The dev server runs on port 3198 with that database passed explicitly and
// the in-process scheduler off; its stdout and stderr go to a file in a temporary directory, which
// H8 searches and which is deleted with the directory.
//
// No browser: the full HTML of each page, inlined flight data included, is what the server sends,
// and that is what a leak would be found in. H9 asks for the flight payload alone (`RSC: 1`).

import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { createHash, randomBytes } from 'node:crypto';
import { createWriteStream, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, '..');
const ROOT = resolve(WEB, '../..');
const DB = 'b8_gifts_check';
const PORT = 3198;
const ORIGIN = `http://127.0.0.1:${PORT}`;

/** The held row's canary, and the gift's merchant criterion (a substring of the row's merchant). */
const CANARY = 'ZQ41BGIFTROW';
/** The ordinary row's token — visible to everyone; its presence proves a page rendered rows at all. */
const PLAIN = 'ZQ41BPLAINROW';
const GIFT_AMOUNT = '41.35';

/** The one database this script may touch. A second guard, so an edit to `DB` alone cannot widen it. */
function guardedDatabase(name) {
  if (name !== 'b8_gifts_check') throw new Error(`refusing to touch database ${name}`);
  return name;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

class StepFailure extends Error {
  constructor(step, observed) { super(observed); this.step = step; }
}
function check(step, condition, observed) {
  if (!condition) throw new StepFailure(step, observed);
}
const pass = (step, observed) => console.log(`${step} PASS ${observed}`);

/**
 * Every page under `app/`, by file, with its class and the URL it is fetched at. H1 compares this
 * table with the filesystem; a page nobody classified fails it.
 */
const PAGES = {
  'app/page.tsx': { cls: 'no-transaction-data', url: () => '/' },
  'app/accounts/page.tsx': { cls: 'numeric-only', url: () => '/accounts' },
  'app/accounts/[id]/page.tsx': { cls: 'text-bearing', url: (w) => `/accounts/${w.card}` },
  'app/budget/page.tsx': { cls: 'numeric-only', url: () => '/budget' },
  'app/categories/page.tsx': { cls: 'no-transaction-data', url: () => '/categories' },
  'app/categories/[name]/page.tsx': { cls: 'text-bearing', url: (w) => `/categories/${encodeURIComponent(w.category)}` },
  'app/dashboard/page.tsx': { cls: 'text-bearing', url: () => '/dashboard' },
  'app/digest/page.tsx': { cls: 'numeric-only', url: () => '/digest' },
  'app/gifts/page.tsx': { cls: 'text-bearing', url: () => '/gifts' },
  'app/import/page.tsx': { cls: 'no-transaction-data', url: () => '/import' },
  'app/insights/page.tsx': { cls: 'no-transaction-data', url: () => '/insights' },
  'app/login/page.tsx': { cls: 'no-transaction-data', url: () => '/login' },
  'app/net-worth/page.tsx': { cls: 'numeric-only', url: () => '/net-worth' },
  'app/offline/page.tsx': { cls: 'no-transaction-data', url: () => '/offline' },
  'app/profit-loss/page.tsx': { cls: 'numeric-only', url: () => '/profit-loss' },
  'app/properties/page.tsx': { cls: 'numeric-only', url: () => '/properties' },
  'app/properties/[id]/page.tsx': { cls: 'text-bearing', url: (w) => `/properties/${w.property}` },
  'app/receipts/page.tsx': { cls: 'text-bearing', url: () => '/receipts' },
  // RT1: the retirement projection, account valuations only (its empty state on the check's database).
  'app/retirement/page.tsx': { cls: 'numeric-only', url: () => '/retirement' },
  'app/rules/page.tsx': { cls: 'text-bearing', url: () => '/rules' },
  'app/sandbox/page.tsx': { cls: 'numeric-only', url: () => '/sandbox' },
  'app/transactions/page.tsx': { cls: 'text-bearing', url: () => '/transactions' },
  // TV1b: Nights & Miles moved to /travel/miles unchanged; /travel is the one Travel page (it replaced
  // /trips and /places, whose pages are gone and whose URLs redirect there, H28), /travel/<id> an item.
  'app/travel/miles/page.tsx': { cls: 'numeric-only', url: () => '/travel/miles' },
  'app/travel/page.tsx': { cls: 'numeric-only', url: () => '/travel' },
  'app/travel/[id]/page.tsx': { cls: 'text-bearing', url: (w) => `/travel/${w.trip}` },
};

/** The pages H3 and H4 expect the held row's label on. */
const ROW_PAGES = ['app/transactions/page.tsx', 'app/accounts/[id]/page.tsx', 'app/categories/[name]/page.tsx', 'app/dashboard/page.tsx', 'app/properties/[id]/page.tsx'];

// ─── The scratch database ─────────────────────────────────────────────────────────────────────

const db = guardedDatabase(DB);
const psql = (sql) => execFileSync('psql', ['-d', db, '-v', 'ON_ERROR_STOP=1', '-Atqc', sql]).toString().trim();

function prepareDatabase() {
  execFileSync('dropdb', ['--if-exists', db], { stdio: 'ignore' });
  execFileSync('createdb', [db], { stdio: 'ignore' });
  execFileSync('npx', ['node-pg-migrate', 'up'], {
    cwd: ROOT, env: { ...process.env, DATABASE_URL: `postgresql://localhost/${db}` }, stdio: 'ignore',
  });
  const ownerToken = randomBytes(32).toString('base64url');
  const twoToken = randomBytes(32).toString('base64url');
  const raw = JSON.stringify({
    name: `${CANARY} POS`, merchant_name: `${CANARY} Goods`,
    counterparties: [{ name: `${CANARY} Counterparty`, website: `${CANARY.toLowerCase()}.example` }],
    location: { address: `${CANARY} Street`, city: `${CANARY}City`, store_number: `${CANARY}Store` },
    payment_meta: { payment_processor: `${CANARY}Processor` },
  }).replace(/'/g, "''");
  const ids = psql(`
    INSERT INTO users (display_name, is_owner) VALUES ('Owner', TRUE), ('Test User Two', FALSE);
    INSERT INTO webauthn_credentials (credential_id, public_key, sign_count, enrolled_via, user_id) VALUES
      ('gifts-check-owner-cred', '\\x00'::bytea, 0, 'bootstrap', (SELECT id FROM users WHERE is_owner)),
      ('gifts-check-two-cred', '\\x01'::bytea, 0, 'authenticated', (SELECT id FROM users WHERE NOT is_owner));
    INSERT INTO auth_sessions (token_hash, credential_id, expires_at) VALUES
      ('${sha256(ownerToken)}', 'gifts-check-owner-cred', NOW() + interval '2 hours'),
      ('${sha256(twoToken)}', 'gifts-check-two-cred', NOW() + interval '2 hours');
    INSERT INTO properties (nickname, type) VALUES ('Fabricated Cottage', 'rental');
    INSERT INTO accounts (id, name, type, access_token, cursor, property_id) VALUES
      ('zq41b_check_card', 'Fabricated Card', 'credit', 'zq41b-check-token', 'zq41b-check-cursor', (SELECT id FROM properties));
    INSERT INTO budget_categories (name, annual_budget, landscape) VALUES ('Fabricated Gift Shelf', 0, 'operational');
    UPDATE gift_settings SET category_id = (SELECT id FROM budget_categories WHERE name = 'Fabricated Gift Shelf');
    INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, plaid_category,
        plaid_category_detailed, plaid_category_confidence, mapped_category, rule_applied, payment_channel,
        merchant_entity_id, logo_url, website, location_city, location_region, location_country, note, plaid_raw)
      VALUES
      ('zq41b-check-gift', 'zq41b_check_card', CURRENT_DATE, ${GIFT_AMOUNT}, '${CANARY} POS', '${CANARY} Goods',
        '${CANARY}_PRIMARY', '${CANARY}_DETAILED', '${CANARY}CONF', 'Fabricated Gift Shelf', FALSE, '${CANARY}channel',
        '${CANARY}entity', 'https://${CANARY.toLowerCase()}.example/logo.png', '${CANARY.toLowerCase()}.example',
        '${CANARY}City', '${CANARY}Region', '${CANARY}Country', '${CANARY} note', '${raw}'::jsonb),
      ('zq41b-check-plain', 'zq41b_check_card', CURRENT_DATE, 7.15, '${PLAIN} POS', '${PLAIN} Goods',
        NULL, NULL, NULL, 'Fabricated Gift Shelf', FALSE, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
    INSERT INTO gifts (giver_user_id, recipient_user_id, merchant, window_start, window_end, reveal_date, state)
      VALUES ((SELECT id FROM users WHERE NOT is_owner), (SELECT id FROM users WHERE is_owner), '${CANARY}',
              CURRENT_DATE - 3, CURRENT_DATE + 3, CURRENT_DATE + 30, 'matched');
    INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied)
      VALUES ((SELECT id FROM transactions WHERE plaid_transaction_id = 'zq41b-check-gift'), (SELECT id FROM gifts), NULL, FALSE);
    -- TR1a (H26): a trip in April 2099 holding the held row and the ordinary row as charges, the
    -- held one on a planned line and the ordinary one unplaced.
    INSERT INTO trips (name, precision, start_text, end_text) VALUES ('ZQ1A Surface Trip', 'month', '2099-04', '2099-04');
    INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ((SELECT id FROM trips WHERE name = 'ZQ1A Surface Trip'), 'hotel', 'ZQ1A Surface Hotel', 300);
    INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES
      ((SELECT id FROM trips WHERE name = 'ZQ1A Surface Trip'), (SELECT id FROM trip_lines WHERE label = 'ZQ1A Surface Hotel'),
       (SELECT id FROM transactions WHERE plaid_transaction_id = 'zq41b-check-gift')),
      ((SELECT id FROM trips WHERE name = 'ZQ1A Surface Trip'), NULL,
       (SELECT id FROM transactions WHERE plaid_transaction_id = 'zq41b-check-plain'));
    SELECT (SELECT id FROM properties) || ',' || (SELECT id FROM gifts) || ',' || (SELECT id FROM trips WHERE name = 'ZQ1A Surface Trip');`);
  const [property, gift, trip] = ids.split('\n').pop().split(',');
  return {
    owner: ownerToken, two: twoToken, card: 'zq41b_check_card', category: 'Fabricated Gift Shelf',
    property: Number(property), gift: Number(gift), trip: Number(trip),
  };
}

// ─── The server ───────────────────────────────────────────────────────────────────────────────

async function waitFor(url, tries = 180) {
  for (let i = 0; i < tries; i++) {
    try { if ((await fetch(url)).status < 500) return; } catch { /* not up yet */ }
    await sleep(1000);
  }
  throw new Error(`timed out waiting for ${url}`);
}

/** A page as `token`'s browser receives it: status and the whole body. */
async function get(path, token, extraHeaders = {}) {
  requested.add(path);
  const res = await fetch(`${ORIGIN}${path}`, {
    headers: { cookie: `b8_session=${token}`, ...extraHeaders },
    redirect: 'follow',
  });
  return { status: res.status, text: await res.text() };
}

/** Every path this script asked for, so H8 can tell the dev server's access log from a leak. */
const requested = new Set();

/** Whether `text` holds `token` in any case, raw or URL-encoded. */
const holds = (text, token) => text.toLowerCase().includes(token.toLowerCase());

/** The "N transactions" figure and the money line the /transactions page heads its list with. */
function resultBlock(html) {
  const count = /(\d[\d,]*)<!-- -->\s*transaction|(\d[\d,]*) transaction/.exec(html);
  const rows = (html.match(/data-transaction-row|<tr[ >]/g) ?? []).length;
  return { count: count ? (count[1] ?? count[2]) : null, rows };
}

const work = mkdtempSync(join(tmpdir(), 'b8-gifts-check-'));
const serverLogPath = join(work, 'server.log');
const serverLog = createWriteStream(serverLogPath);

let w;
let server = null;
let exitCode = 0;
let current = 'H1';

/** The fabricated mailbox canaries H14 hands the server and then looks for in every response. */
const INBOX = JSON.parse(readFileSync(join(WEB, 'lib/fixtures/loyalty-inbox/cases.json'), 'utf8'));

/** A loopback port nothing listens on: bound by the OS, then closed before the server starts. */
const closedPort = () => new Promise((done, fail) => {
  const probe = createServer();
  probe.on('error', fail);
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address();
    probe.close(() => done(port));
  });
});

/** The reading fixture (P8-42c2): H15 seeds its `surface` group and looks for its canaries. */
const READ = JSON.parse(readFileSync(join(WEB, 'lib/fixtures/loyalty-read/cases.json'), 'utf8'));
/**
 * P8-42i12 narrowed H15 and H16: the "what mail said" line of a membership (`Expires …`, `From mail: …`)
 * was drawn only in the row's expandable section, which the owner removed. The fixture is shared with
 * the reading tests and stays as it is; these two phrases are dropped from the page's expected text here
 * and checked ABSENT instead, so the removal itself is proven over HTTP. Every route check is unchanged.
 */
const GONE_WITH_THE_SECTION = ['Expires ', 'From mail: free night, expires '];
READ.surface.expectText = READ.surface.expectText.filter((t) => !GONE_WITH_THE_SECTION.includes(t));
READ.surface.expectAbsent = [...READ.surface.expectAbsent, 'From mail: '];

/**
 * The server's environment: no inherited mailbox or Anthropic variable, then the five fabricated
 * mailbox ones and a model base URL on a closed loopback port. `ANTHROPIC_API_KEY` stays absent.
 */
function serverEnv(mailPort, modelPort) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('LOYALTY_IMAP_') && !k.startsWith('ANTHROPIC_')));
  env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${modelPort}`;
  // Blank rather than deleted: `next dev` fills every variable the process lacks from `.env.local`,
  // which may hold a real key, but never replaces one the process already has. A blank key is "not
  // set up" to the reader (`readerAvailable` trims), so no key of any kind reaches the server.
  env.ANTHROPIC_API_KEY = '';
  env.LOYALTY_IMAP_HOST = '127.0.0.1';
  env.LOYALTY_IMAP_PORT = String(mailPort);
  env.LOYALTY_IMAP_TLS = 'true';
  env.LOYALTY_IMAP_USER = INBOX.canaries.user;
  env.LOYALTY_IMAP_PASSWORD = INBOX.canaries.password;
  return { ...env, DATABASE_URL: `postgresql://localhost/${db}`, SCHEDULER_IN_PROCESS: 'false' };
}
let mailPort;
let modelPort;

try {
  w = prepareDatabase();
  mailPort = await closedPort();
  modelPort = await closedPort();
  server = spawn('npx', ['next', 'dev', '-H', '127.0.0.1', '-p', String(PORT)], {
    cwd: WEB,
    env: serverEnv(mailPort, modelPort),
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  server.stdout.pipe(serverLog);
  server.stderr.pipe(serverLog);
  await waitFor(`${ORIGIN}/login`);

  // ── H1 ──
  const found = readdirSync(join(WEB, 'app'), { recursive: true })
    .filter((f) => f.endsWith('page.tsx')).map((f) => relative(WEB, join(WEB, 'app', f)).split('\\').join('/')).sort();
  const listed = Object.keys(PAGES).sort();
  check('H1', JSON.stringify(found) === JSON.stringify(listed), `filesystem pages ${found.join(' ')} != table`);
  check('H1', Object.values(PAGES).every((p) => ['text-bearing', 'numeric-only', 'no-transaction-data'].includes(p.cls)), 'a page has no class');
  pass('H1', `${found.length} page.tsx files on disk, all ${listed.length} classified (${Object.values(PAGES).filter((p) => p.cls === 'text-bearing').length} text-bearing)`);

  // ── H2 ──
  current = 'H2';
  const recipientPages = {};
  for (const [file, p] of Object.entries(PAGES)) {
    const r = await get(p.url(w), w.owner);
    check('H2', r.status === 200, `${p.url(w)} answered ${r.status}`);
    check('H2', !holds(r.text, CANARY), `${p.url(w)} holds the canary`);
    recipientPages[file] = r.text;
  }
  check('H2', holds(recipientPages['app/transactions/page.tsx'], PLAIN) && holds(recipientPages['app/transactions/page.tsx'], '>Gift<'),
    '/transactions shows neither the ordinary row nor the Gift label');
  check('H2', !/>(Unnamed|Transaction|—)</.test(recipientPages['app/properties/[id]/page.tsx'].split(PLAIN)[0] ?? '') || holds(recipientPages['app/properties/[id]/page.tsx'], 'Gift'),
    'the property ledger fell back to a placeholder label');
  pass('H2', `${Object.keys(PAGES).length} pages as the recipient: all 200, 0 hold the canary in any case; /transactions lists the ordinary row and the label Gift`);

  // ── H3 ──
  current = 'H3';
  for (const file of ROW_PAGES) {
    const r = await get(PAGES[file].url(w), w.two);
    check('H3', r.status === 200 && holds(r.text, CANARY), `${PAGES[file].url(w)} as the giver: ${r.status}, canary ${holds(r.text, CANARY) ? 'present' : 'absent'}`);
  }
  pass('H3', `the giver sees the canary on ${ROW_PAGES.map((f) => PAGES[f].url(w)).join(', ')}`);

  // ── H4 ──
  current = 'H4';
  psql('UPDATE gifts SET reveal_date = CURRENT_DATE - 1');
  for (const file of ROW_PAGES) {
    const r = await get(PAGES[file].url(w), w.owner);
    check('H4', holds(r.text, CANARY), `${PAGES[file].url(w)} still masked after the reveal date`);
  }
  psql('UPDATE gifts SET reveal_date = CURRENT_DATE + 30');
  const remasked = await get('/transactions', w.owner);
  check('H4', !holds(remasked.text, CANARY), 'the row did not mask again when the reveal date moved back');
  pass('H4', `with the reveal date yesterday the recipient sees the canary on all ${ROW_PAGES.length} pages; moved back, masked again`);

  // ── H5 ──
  current = 'H5';
  const nonsense = resultBlock((await get('/transactions?search=zq41bnothingmatchesthis', w.owner)).text);
  const searches = [`?search=${CANARY}`, `?search=${CANARY.slice(0, 8)}`, `?merchant=${encodeURIComponent(`${CANARY} Goods`)}`];
  for (const q of searches) {
    const block = resultBlock((await get(`/transactions${q}`, w.owner)).text);
    check('H5', JSON.stringify(block) === JSON.stringify(nonsense), `${q} as the recipient: ${JSON.stringify(block)} vs nonsense ${JSON.stringify(nonsense)}`);
  }
  const byAmount = (await get(`/transactions?search=${GIFT_AMOUNT}`, w.owner)).text;
  check('H5', holds(byAmount, '>Gift<') && !holds(byAmount, CANARY), 'an amount search did not find the Gift row');
  const giverSearch = (await get(`/transactions?search=${CANARY}`, w.two)).text;
  check('H5', resultBlock(giverSearch).count === '1', `the giver's search found ${resultBlock(giverSearch).count}`);
  pass('H5', `recipient searches (full, prefix, payee) render the nonsense block ${JSON.stringify(nonsense)}; the amount finds the Gift row; the giver's search finds 1`);

  // ── H6 ──
  current = 'H6';
  psql(`INSERT INTO category_rules (merchant_name, mapped_category) VALUES ('${CANARY} Goods', 'Fabricated Gift Shelf')`);
  const ruleCount = (html) => {
    const m = new RegExp(`merchant_name\\\\?":\\\\?"${CANARY} Goods\\\\?",\\\\?"mapped_category\\\\?":\\\\?"[^"\\\\]*\\\\?",\\\\?"count\\\\?":(\\d+)`, 'i').exec(html);
    return m ? Number(m[1]) : null;
  };
  const categoryRow = (html) => holds(html, `${CANARY}_PRIMARY`);
  const rRules = (await get('/rules', w.owner)).text;
  const gRules = (await get('/rules', w.two)).text;
  check('H6', ruleCount(rRules) === 0 && ruleCount(gRules) === 1, `merchant rule count recipient=${ruleCount(rRules)} giver=${ruleCount(gRules)}`);
  check('H6', !categoryRow(rRules) && categoryRow(gRules), 'the gift\'s Plaid category row is counted for the recipient or missing for the giver');
  pass('H6', `merchant rule on the gift's payee counts 0 rows for the recipient and 1 for the giver; its Plaid category row is absent for the recipient and present for the giver`);

  // ── H7 ──
  current = 'H7';
  const normal = (t) => t.replace(/<script[\s\S]*?<\/script>/g, '').replace(/[0-9a-f]{8,}/gi, '').replace(/\d+ (seconds?|minutes?|hours?|days?) ago/g, '');
  const targets = ['/transactions', `/accounts/${w.card}`, '/dashboard', '/api/v1/overview', `/api/v1/transactions/${psql("SELECT id FROM transactions WHERE plaid_transaction_id = 'zq41b-check-gift'")}`, '/api/v1/gifts'];
  let comparisons = 0;
  for (const t of targets) {
    const firstG = normal((await get(t, w.two)).text);
    const firstR = normal((await get(t, w.owner)).text);
    for (let i = 0; i < 2; i++) {
      const g = normal((await get(t, w.two)).text);
      const r = normal((await get(t, w.owner)).text);
      check('H7', holds(g, CANARY) === holds(firstG, CANARY) && !holds(r, CANARY), `${t} round ${i}: a viewer got the other's answer`);
      if (t.startsWith('/api/')) check('H7', g === firstG && r === firstR, `${t} round ${i}: a response changed between identical requests`);
      comparisons += 2;
    }
  }
  pass('H7', `${comparisons} alternating giver/recipient requests over ${targets.length} pages and routes: each viewer always got their own answer; API bodies byte-identical per viewer`);

  // ── H8 ──
  current = 'H8';
  serverLog.write('');
  await sleep(500);
  const logText = readFileSync(serverLogPath, 'utf8');
  // `next dev` prints one access-log line per request — `GET <path> <status> in <n>ms` — and H5
  // searched FOR the canary, so those lines repeat the script's own query string back. A line is
  // excused only when it is exactly that shape AND its path is one this script sent; anything else
  // that mentions the canary is a leak.
  const echo = (l) => {
    const m = /^\s*GET (\S+) \d{3} in /.exec(l);
    return m !== null && requested.has(m[1]);
  };
  const echoes = logText.split('\n').filter((l) => holds(l, CANARY) && echo(l)).length;
  const leakLines = logText.split('\n').filter((l) => holds(l, CANARY) && !echo(l));
  check('H8', leakLines.length === 0, `the dev-server output holds the canary on ${leakLines.length} lines: ${leakLines.slice(0, 3).join(' | ').slice(0, 300)}`);
  pass('H8', `dev-server output (${logText.length} bytes): 0 lines hold the canary in any case, besides ${echoes} access-log lines echoing this script's own search URLs`);

  // ── H9 ──
  current = 'H9';
  const flight = await get('/transactions', w.owner, { RSC: '1' });
  check('H9', flight.status === 200 && flight.text.length > 0, `RSC request answered ${flight.status}`);
  check('H9', !holds(flight.text, CANARY), 'the flight payload holds the canary');
  check('H9', holds(flight.text, PLAIN), 'the flight payload carries no rows at all');
  pass('H9', `RSC: 1 /transactions as the recipient: ${flight.text.length} bytes, ordinary row present, canary absent`);

  // ── H10 ──
  current = 'H10';
  const giverGifts = (await get('/gifts', w.two)).text;
  const recipientGifts = (await get('/gifts', w.owner)).text;
  check('H10', holds(giverGifts, CANARY) && /For (<!-- -->)?Owner/.test(giverGifts), 'the giver\'s /gifts does not list the gift with its criteria');
  check('H10', !holds(recipientGifts, CANARY) && holds(recipientGifts, 'No gifts marked yet'), 'the recipient\'s /gifts shows a gift or a criterion');
  check('H10', [giverGifts, recipientGifts].every((h) => h.includes('href="/gifts"')), 'the nav entry is missing for someone');
  pass('H10', `giver's /gifts lists the gift and its criterion; recipient's lists none and holds no criterion; the Gifts nav entry is present for both`);

  // ── H11 ── (P8-42a) The loyalty page and overview carry a member number masked, for both people.
  // One member, one membership on the first catalog program whose number is an 18-character canary,
  // and one reading. The visible suffix (the mask's last four) must be there — proving the line
  // rendered at all — and the canary itself, in any case, must not: not in the HTML, not in the
  // inlined flight data, not in the JSON.
  current = 'H11';
  const NUMBER_CANARY = 'ZQ42ANUMCANARY9876';
  psql(`
    INSERT INTO household_members (display_name) VALUES ('ZQ42A Surface Member');
    INSERT INTO loyalty_memberships (member_id, program_id, member_number)
      VALUES ((SELECT id FROM household_members WHERE display_name = 'ZQ42A Surface Member'),
              (SELECT id FROM loyalty_programs ORDER BY id LIMIT 1), '${NUMBER_CANARY}');
    INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source)
      VALUES ((SELECT max(id) FROM loyalty_memberships), CURRENT_DATE, 1200, 'points', 'typed');`);
  for (const [who, token] of [['owner', w.owner], ['second user', w.two]]) {
    const page = await get('/travel/miles', token);
    check('H11', page.status === 200, `/travel as the ${who} answered ${page.status}`);
    check('H11', page.text.includes('Nights & Miles') || page.text.includes('Nights &amp; Miles'), `/travel as the ${who} lacks its label`);
    check('H11', page.text.includes('9876'), `/travel as the ${who} lacks the masked suffix`);
    check('H11', !holds(page.text, NUMBER_CANARY), `/travel as the ${who} holds the full member number`);
    const api = await get('/api/v1/loyalty', token);
    check('H11', api.status === 200, `/api/v1/loyalty as the ${who} answered ${api.status}`);
    check('H11', api.text.includes('9876'), `/api/v1/loyalty as the ${who} lacks the masked suffix`);
    check('H11', !holds(api.text, NUMBER_CANARY), `/api/v1/loyalty as the ${who} holds the full member number`);
  }
  pass('H11', `/travel and /api/v1/loyalty as both users: 200, label and masked suffix present, the 18-character number absent in any case`);

  // ── H12 ── (P8-42b) A credit card linked to a membership, its annual fee found in the ledger, and
  // the benefit's state, over real HTTP for both people. The card is the fabricated one H1 to H11
  // already use. Its fee row is held by a SECOND gift (giver: the second user, recipient: the owner),
  // so step 2 is the case that matters: a held row is no fee for anybody, the giver included, and its
  // name and amount appear on neither /travel nor the API. The account page is text-bearing and shows
  // the giver their own row by design (H3), so there the name is checked for the recipient alone, and
  // the amount, which the statement shows every viewer, is not checked there at all.
  //
  // The link, the benefit and the unlink go through the real PATCH route. Every date the step checks
  // is read back from Postgres, never computed here.
  current = 'H12';
  const FEE_NAME = 'ZQ42B ANNUAL MEMBERSHIP FEE';
  const FEE_AMOUNT = '61.29';
  const membershipId = Number(psql(`
    INSERT INTO household_members (display_name) VALUES ('ZQ42B Surface Member');
    INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name)
      VALUES ('zq42b-check-fee', '${w.card}', CURRENT_DATE - 5, ${FEE_AMOUNT}, '${FEE_NAME}');
    INSERT INTO gifts (giver_user_id, recipient_user_id, merchant, window_start, window_end, reveal_date, state)
      VALUES ((SELECT id FROM users WHERE NOT is_owner), (SELECT id FROM users WHERE is_owner), 'ZQ42B FEE GIFT',
              CURRENT_DATE - 10, CURRENT_DATE - 1, CURRENT_DATE + 30, 'matched');
    INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied)
      VALUES ((SELECT id FROM transactions WHERE plaid_transaction_id = 'zq42b-check-fee'),
              (SELECT id FROM gifts WHERE merchant = 'ZQ42B FEE GIFT'), NULL, FALSE);
    INSERT INTO loyalty_memberships (member_id, program_id)
      VALUES ((SELECT id FROM household_members WHERE display_name = 'ZQ42B Surface Member'),
              (SELECT id FROM loyalty_programs ORDER BY id OFFSET 1 LIMIT 1))
      RETURNING id;`).split('\n').pop());
  const programName = psql(`SELECT p.name FROM loyalty_programs p JOIN loyalty_memberships m ON m.program_id = p.id WHERE m.id = ${membershipId}`);
  const day = (n) => psql(`SELECT (CURRENT_DATE + ${n})::text`);
  const escaped = (t) => t.replace(/&/g, '&amp;').replace(/'/g, '&#x27;').replace(/"/g, '&quot;');
  const hasText = (html, t) => html.includes(t) || html.includes(escaped(t));
  const uncommented = (html) => html.replace(/<!--[\s\S]*?-->/g, '');

  async function patchMembership(body) {
    const res = await fetch(`${ORIGIN}/api/v1/loyalty/memberships/${membershipId}`, {
      method: 'PATCH',
      headers: { cookie: `b8_session=${w.owner}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    check('H12', res.status === 200, `PATCH ${Object.keys(body).join(',')} answered ${res.status}`);
    return (await res.json()).data;
  }
  /** The three surfaces as `token` sees them, the HTML with its comments removed. */
  async function surfaces(token, who) {
    const travel = await get('/travel/miles', token);
    const account = await get(`/accounts/${w.card}`, token);
    const api = await get('/api/v1/loyalty', token);
    check('H12', travel.status === 200 && account.status === 200 && api.status === 200, `a surface failed for the ${who}`);
    const m = JSON.parse(api.text).data.cards.flatMap((c) => c.memberships).find((x) => x.id === membershipId);
    check('H12', m !== undefined, `the membership is missing from the API for the ${who}`);
    return { travel: uncommented(travel.text), account: uncommented(account.text), apiText: api.text, m };
  }
  const VIEWERS = [['owner', w.owner], ['second user', w.two]];
  async function both(step) {
    const seen = [];
    for (const [who, token] of VIEWERS) seen.push({ who, ...(await surfaces(token, who)) });
    check('H12', JSON.stringify(seen[0].m) === JSON.stringify(seen[1].m), `step ${step}: the two viewers got different membership views`);
    return seen;
  }

  // (1) Unlinked, benefit described without a window: the route stores the default.
  const described = await patchMembership({ benefit: { kind: 'free_night', description: 'ZQ42B night' } });
  check('H12', described.benefit?.windowDays === 45, `the default window is ${described.benefit?.windowDays}`);
  for (const s of await both(1)) {
    check('H12', !s.account.includes('Earns into'), `step 1: an unlinked card's page says Earns into (${s.who})`);
    check('H12', s.m.cardAccountId === null && s.m.feeWatch === null, `step 1: an unlinked membership has a card or a watch (${s.who})`);
  }
  // (2) Linked, the fee held by the gift.
  await patchMembership({ cardAccountId: w.card });
  for (const s of await both(2)) {
    check('H12', s.m.feeWatch?.state === 'no_fee_seen' && s.m.feeWatch?.feeDate === null, `step 2: a held fee counted for the ${s.who}: ${JSON.stringify(s.m.feeWatch)}`);
    for (const [where, text] of [['/travel/miles', s.travel], ['/api/v1/loyalty', s.apiText]]) {
      check('H12', !holds(text, 'ZQ42B ANNUAL') && !text.includes(FEE_AMOUNT), `step 2: ${where} holds the held fee's name or amount (${s.who})`);
    }
    if (s.who === 'owner') check('H12', !holds(s.account, 'ZQ42B ANNUAL'), 'step 2: the recipient sees the held fee row by name');
    check('H12', s.travel.includes('No annual fee seen yet') && s.account.includes('No annual fee seen yet'), `step 2: "No annual fee seen yet" missing (${s.who})`);
    check('H12', s.account.includes('Earns into') && hasText(s.account, programName) && s.account.includes('ZQ42B night'),
      `step 2: the card's page lacks Earns into, the program or the benefit (${s.who})`);
  }
  // (3) Revealed yesterday: the fee counts, for both, with Postgres's dates.
  psql(`UPDATE gifts SET reveal_date = CURRENT_DATE - 1 WHERE merchant = 'ZQ42B FEE GIFT'`);
  const feeDate = day(-5);
  const expectedBy = day(40);
  for (const s of await both(3)) {
    check('H12', JSON.stringify(s.m.feeWatch) === JSON.stringify({ feeDate, expectedBy, state: 'awaiting' }), `step 3: ${JSON.stringify(s.m.feeWatch)} (${s.who})`);
    for (const [where, html] of [['/travel/miles', s.travel], [`/accounts/${w.card}`, s.account]]) {
      check('H12', html.includes(`Annual fee posted ${feeDate}`) && html.includes(`expected by ${expectedBy}`), `step 3: ${where} lacks the fee date or expected-by (${s.who})`);
    }
    check('H12', !s.travel.includes('overdue') && !s.travel.includes('received'), `step 3: /travel says overdue or received while awaiting (${s.who})`);
  }
  // (4) The reveal moved back: masked again.
  psql(`UPDATE gifts SET reveal_date = CURRENT_DATE + 30 WHERE merchant = 'ZQ42B FEE GIFT'`);
  for (const s of await both(4)) check('H12', s.m.feeWatch?.state === 'no_fee_seen', `step 4: still counted after the reveal moved back (${s.who})`);
  // (5) The fee sixty days ago, revealed: overdue.
  psql(`UPDATE transactions SET date = CURRENT_DATE - 60 WHERE plaid_transaction_id = 'zq42b-check-fee';
        UPDATE gifts SET reveal_date = CURRENT_DATE - 1 WHERE merchant = 'ZQ42B FEE GIFT'`);
  const overdueSince = day(-15);
  for (const s of await both(5)) {
    check('H12', s.m.feeWatch?.state === 'overdue' && s.m.feeWatch?.expectedBy === overdueSince, `step 5: ${JSON.stringify(s.m.feeWatch)} (${s.who})`);
    check('H12', s.travel.includes('overdue') && s.account.includes('overdue') && !s.travel.includes('expected by'), `step 5: the pages do not say overdue (${s.who})`);
  }
  // (6) A free night issued yesterday: received.
  psql(`INSERT INTO loyalty_instruments (membership_id, kind, description, issued_on, source)
          VALUES (${membershipId}, 'free_night', 'ZQ42B surface night', CURRENT_DATE - 1, 'typed')`);
  for (const s of await both(6)) {
    check('H12', s.m.feeWatch?.state === 'received', `step 6: ${JSON.stringify(s.m.feeWatch)} (${s.who})`);
    check('H12', s.travel.includes('received') && s.account.includes('received'), `step 6: the pages do not say received (${s.who})`);
  }
  // (7) Benefit cleared: no state, the fee date still shown, nothing "expected".
  await patchMembership({ benefit: null });
  for (const s of await both(7)) {
    check('H12', JSON.stringify(s.m.feeWatch) === JSON.stringify({ feeDate: day(-60), expectedBy: null, state: null }), `step 7: ${JSON.stringify(s.m.feeWatch)} (${s.who})`);
    check('H12', s.travel.includes('Annual fee posted') && !s.travel.includes('expected by') && !s.account.includes('expected by'), `step 7: wrong wording with no benefit (${s.who})`);
  }
  // (8) Unlinked again.
  await patchMembership({ cardAccountId: null });
  for (const s of await both(8)) {
    check('H12', !s.account.includes('Earns into') && s.m.feeWatch === null, `step 8: the unlink did not stick (${s.who})`);
  }
  pass('H12', `both users, 8 steps over /travel, /accounts/${w.card} and /api/v1/loyalty: a gift-held fee is no fee for either; revealed, fee date ${feeDate} and expected by ${expectedBy} (Postgres dates), then overdue, received, no state without a benefit, and no Earns into once unlinked; the held row's name and amount appear on neither /travel nor the API`);

  // ── H13 ── (P8-42b2) The earn estimate and the comparison with the next reading, over real HTTP
  // for both people, on /travel, /accounts/<card> and the API. Driven entirely by the `h13` group of
  // the pinned, fabricated fixture `lib/fixtures/loyalty-earn-cases.json` (read with fs, not
  // imported): its reading, its rows, its earn description and its eight steps with what each must
  // show. No figure is written here; every expected figure is the fixture's and every date is
  // Postgres's.
  //
  // The card is the fabricated one the earlier steps use. Its rows from H1 to H12 must not price into
  // this step's figures, which the fixture computed from its own rows alone: the H1 gift row is still
  // held (H4 moved its reveal back), so it is no spend for anyone; the H12 fee row is an annual fee,
  // never spend; the ordinary row dated today WOULD be spend, so it is moved to the day before this
  // step's reading, outside both the estimate's period and the comparison's window. The held row of
  // this step is held by a third gift with the H12 pattern (giver: the second user, recipient: the
  // owner), so a held row is proved to be no spend for either viewer, the giver included.
  current = 'H13';
  const H = JSON.parse(readFileSync(join(WEB, 'lib/fixtures/loyalty-earn-cases.json'), 'utf8')).h13;
  const EARN_GIFT = 'ZQ42B2 EARN GIFT';
  const quote = (t) => `'${String(t).replace(/'/g, "''")}'`;
  const earnMember = Number(psql(`
    UPDATE transactions SET date = CURRENT_DATE + ${Number(H.reading.day) - 1} WHERE plaid_transaction_id = 'zq41b-check-plain';
    INSERT INTO household_members (display_name) VALUES ('ZQ42B2 Surface Member');
    INSERT INTO loyalty_memberships (member_id, program_id)
      VALUES ((SELECT id FROM household_members WHERE display_name = 'ZQ42B2 Surface Member'),
              (SELECT id FROM loyalty_programs ORDER BY id OFFSET 2 LIMIT 1))
      RETURNING id;`).split('\n').pop());
  for (const r of H.rows) {
    psql(`INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name)
            VALUES (${quote(`zq42b2-check-${r.ref}`)}, '${w.card}', CURRENT_DATE + ${Number(r.day)}, ${quote(r.amount)}::numeric, ${quote(r.name)})`);
  }
  for (const r of H.rows.filter((x) => x.heldByGift)) {
    psql(`INSERT INTO gifts (giver_user_id, recipient_user_id, merchant, window_start, window_end, reveal_date, state)
            VALUES ((SELECT id FROM users WHERE NOT is_owner), (SELECT id FROM users WHERE is_owner), '${EARN_GIFT}',
                    CURRENT_DATE - 10, CURRENT_DATE - 1, CURRENT_DATE + ${Number(r.revealDay)}, 'matched');
          INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied)
            VALUES ((SELECT id FROM transactions WHERE plaid_transaction_id = ${quote(`zq42b2-check-${r.ref}`)}),
                    (SELECT id FROM gifts WHERE merchant = '${EARN_GIFT}'), NULL, FALSE)`);
  }
  const revealEarnGift = (n) => psql(`UPDATE gifts SET reveal_date = CURRENT_DATE + ${Number(n)} WHERE merchant = '${EARN_GIFT}'`);

  async function earnWrite(method, path, body, status) {
    const res = await fetch(`${ORIGIN}${path}`, {
      method,
      headers: { cookie: `b8_session=${w.owner}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    check('H13', res.status === status, `${method} ${path} answered ${res.status}`);
  }
  const patchEarnMembership = (body) => earnWrite('PATCH', `/api/v1/loyalty/memberships/${earnMember}`, body, 200);
  const addEarnReading = async (r) =>
    earnWrite('POST', `/api/v1/loyalty/memberships/${earnMember}/observations`, { asOf: day(r.day), balance: r.balance, unit: r.unit }, 201);

  /** What each fixture step does, by its id; the fixture says what each must show. */
  const ACTIONS = {
    H1: () => patchEarnMembership({ cardAccountId: w.card }),
    H2: () => patchEarnMembership({ earn: H.earn }),
    H3: () => revealEarnGift(-1),
    H4: () => revealEarnGift(30),
    H5: async (s) => { revealEarnGift(-1); await addEarnReading(s.reading); },
    H6: (s) => addEarnReading(s.reading),
    H7: () => patchEarnMembership({ earn: null }),
    H8: () => patchEarnMembership({ cardAccountId: null }),
  };

  /** The expected figure object with its day offsets turned into Postgres dates, compared key by key. */
  const withDates = (o) => {
    const out = { ...o };
    for (const [k, to] of [['sinceDay', 'since'], ['fromDay', 'from'], ['toDay', 'to']]) {
      if (k in out) { out[to] = day(out[k]); delete out[k]; }
    }
    return out;
  };
  const agrees = (actual, expected) => (expected === null ? actual === null
    : actual !== null && Object.entries(withDates(expected)).every(([k, v]) => JSON.stringify(actual[k]) === JSON.stringify(v)));

  await addEarnReading(H.reading);
  const shown = [];
  for (const step of H.steps) {
    const action = ACTIONS[step.id];
    check('H13', action !== undefined, `the fixture step ${step.id} has no action here`);
    await action(step);
    const views = [];
    for (const [who, token] of VIEWERS) {
      const pages = { '/travel/miles': uncommented((await get('/travel/miles', token)).text), [`/accounts/${w.card}`]: uncommented((await get(`/accounts/${w.card}`, token)).text) };
      const apiText = (await get('/api/v1/loyalty', token)).text;
      const m = JSON.parse(apiText).data.cards.flatMap((c) => c.memberships).find((x) => x.id === earnMember);
      check('H13', m !== undefined, `${step.id}: the membership is missing from the API for the ${who}`);
      for (const key of ['earn', 'earnEstimate', 'earnComparison']) {
        if (key in step.expect) check('H13', agrees(m[key], step.expect[key]), `${step.id}: ${key} is ${JSON.stringify(m[key])} for the ${who}`);
      }
      for (const [where, html] of Object.entries(pages)) {
        for (const t of step.expect.htmlHas ?? []) check('H13', hasText(html, t), `${step.id}: ${where} lacks "${t}" (${who})`);
        for (const t of step.expect.htmlAbsent ?? []) check('H13', !hasText(html, t), `${step.id}: ${where} shows "${t}" (${who})`);
      }
      // The fixture names the loyalty page by its old path, '/travel'; since TV1b that page is /travel/miles.
      const forbiddenIn = { '/travel': pages['/travel/miles'], '/api/v1/loyalty': apiText };
      for (const where of H.forbiddenOn) {
        for (const t of H.forbiddenText) check('H13', !holds(forbiddenIn[where], t), `${step.id}: ${where} holds "${t}" (${who})`);
      }
      views.push(m);
    }
    check('H13', JSON.stringify(views[0].earnEstimate) === JSON.stringify(views[1].earnEstimate)
      && JSON.stringify(views[0].earnComparison) === JSON.stringify(views[1].earnComparison), `${step.id}: the two viewers got different figures`);
    shown.push(views[0]);
  }
  const atH2 = shown[1].earnEstimate;
  const atH5 = shown[4].earnComparison;
  pass('H13', `both users, ${H.steps.length} fixture steps over /travel, /accounts/${w.card} and /api/v1/loyalty: estimate ${atH2.amount} ${atH2.unit} since ${atH2.since} (${atH2.basis}) with the held row excluded for both, counted once revealed, excluded again when held; comparison ${atH5.from} to ${atH5.to} estimated ${atH5.estimated} reported ${atH5.actual} (${atH5.differencePercent}%, worth a look ${atH5.worthALook}); cleared and unlinked show no figure; the held row's name and the payment, fee and held amounts appear on neither /travel nor the API`);

  // ── H14 ── (P8-42c1) The loyalty inbox panel on /travel and the on-demand poll, over real HTTP for
  // both people. Seeded by SQL on this scratch database with fabricated rows only: a program with a
  // sender domain last seen two days ago, a member with a forwarding address, one stored message
  // whose bytes are the body canary, three unknown-sender rows over two domains, and a second member
  // whose address last received mail 46 days ago (one past the 45-day silence threshold, so quiet).
  // The mailbox the server was given is a closed loopback port, so the poll must fail as
  // `connect_failed` and the panel must then say so. Nothing the mail holds, nor the password, the
  // user or the loopback host, may appear in any response of the step.
  current = 'H14';
  const brand = INBOX.programs.brand;
  psql(`
    INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQ42C Surface Stays', 'hotel', 'points');
    INSERT INTO loyalty_sender_domains (program_id, domain, last_seen_on)
      VALUES ((SELECT id FROM loyalty_programs WHERE name = 'ZQ42C Surface Stays'), '${brand.domain}', CURRENT_DATE - 2);
    INSERT INTO household_members (display_name) VALUES ('ZQ42C Surface Anna'), ('ZQ42C Surface Quiet');
    INSERT INTO household_member_addresses (member_id, address, added_on, last_received_on) VALUES
      ((SELECT id FROM household_members WHERE display_name = 'ZQ42C Surface Anna'), '${INBOX.people.A}', CURRENT_DATE - 10, CURRENT_DATE - 2),
      ((SELECT id FROM household_members WHERE display_name = 'ZQ42C Surface Quiet'), '${INBOX.people.B}', CURRENT_DATE - 60, CURRENT_DATE - 46);
    INSERT INTO loyalty_inbox_messages (dedupe_key, received_on, program_id, sender_domain, origin, attribution, member_id, raw_mail)
      VALUES (repeat('a', 64), CURRENT_DATE - 2, (SELECT id FROM loyalty_programs WHERE name = 'ZQ42C Surface Stays'), '${brand.domain}',
              'direct', 'matched', (SELECT id FROM household_members WHERE display_name = 'ZQ42C Surface Anna'),
              convert_to('${INBOX.canaries.body}', 'UTF8'));
    INSERT INTO loyalty_inbox_unknown_senders (dedupe_key, received_on, domain) VALUES
      (repeat('b', 64), CURRENT_DATE - 1, 'attacker.test'), (repeat('c', 64), CURRENT_DATE - 3, 'attacker.test'),
      (repeat('d', 64), CURRENT_DATE - 1, 'other-sender.test');`);
  const secrets = [INBOX.canaries.body, INBOX.canaries.password, INBOX.canaries.user, '127.0.0.1', `:${mailPort}`];
  const said = [];
  const panelText = (html) => uncommented(html).replace(/<[^>]+>/g, '\n').split('\n').map((t) => t.trim()).filter(Boolean);
  const before = [
    'Loyalty inbox', 'Check inbox now', 'Not checked yet', 'Mail from unknown senders: 3', 'attacker.test × 2', 'other-sender.test × 1',
    'ZQ42C Surface Quiet: forwarding quiet for 46 days', 'Last mail seen: ', 'Raw mail is kept 30 days, then deleted.',
  ];
  for (const [who, token] of [['owner', w.owner], ['second user', w.two]]) {
    const page = await get('/travel/miles?tab=inbox', token);
    check('H14', page.status === 200, `/travel answered ${page.status} for the ${who}`);
    for (const t of before) check('H14', hasText(uncommented(page.text), t), `/travel lacks "${t}" for the ${who}`);
    said.push(page.text);
    const api = await get('/api/v1/loyalty', token);
    check('H14', api.status === 200, `/api/v1/loyalty answered ${api.status} for the ${who}`);
    said.push(api.text);
  }
  const sample = panelText((await get('/travel/miles?tab=inbox', w.owner)).text);
  const from = sample.indexOf('Loyalty inbox');
  const poll = async (headers) => {
    const res = await fetch(`${ORIGIN}/api/v1/loyalty/inbox/poll`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: '{}' });
    const text = await res.text();
    said.push(text);
    return { status: res.status, text };
  };
  const unauth = await poll({});
  check('H14', unauth.status === 401, `the poll with no cookie answered ${unauth.status}`);
  const polled = await poll({ cookie: `b8_session=${w.owner}` });
  check('H14', polled.status === 200, `the poll answered ${polled.status}`);
  const result = JSON.parse(polled.text).data;
  check('H14', result?.outcome === 'error' && result?.errorCode === 'connect_failed', `the poll answered ${result?.outcome} ${result?.errorCode}`);
  for (const [who, token] of [['owner', w.owner], ['second user', w.two]]) {
    const page = await get('/travel/miles?tab=inbox', token);
    for (const t of ['Last check: ', 'failed (connect_failed)']) check('H14', hasText(uncommented(page.text), t), `/travel after the poll lacks "${t}" for the ${who}`);
    said.push(page.text);
    said.push((await get('/api/v1/loyalty', token)).text);
  }
  for (const text of said) for (const t of secrets) check('H14', !holds(text, t), `a response of the step holds "${t}"`);
  console.log(`H14 sample ${sample.slice(from, from + 24).join(' | ')}`);
  pass('H14', `both users, /travel and /api/v1/loyalty before and after the poll: the panel shows ${before.length} phrases, the unauthenticated poll is 401, the owner's poll is 200 error connect_failed against a closed loopback port, /travel then shows the failed check; ${said.length} responses hold none of the body canary, the password, the user or the loopback host`);

  // ── H15 ── (P8-42c2) The reading queue on /travel and its actions, over real HTTP for both people.
  // Seeded by SQL from the pinned fixture's `surface` group: three programs with sender domains, three
  // memberships with fabricated numbers and baselines, three queued readings (a unique match, an
  // ambiguous suffix, no date), an applied reading carrying an expiry and an instrument, a reading
  // without a balance, a failed one and one waiting to retry. The server has no API key, so reading
  // is "not set up" and the read route answers `disabled`; the queue actions still work, because a
  // person's decision needs no model. No full member number, key or loopback host may appear.
  current = 'H15';
  {
    const S = READ.surface;
    const q = (t) => `'${String(t).replace(/'/g, "''")}'`;
    const dayExpr = (v) => {
      if (v === null || v === undefined) return 'NULL';
      const m = /^\{\{DAY:(-?\d+)\}\}$/.exec(v);
      return m ? `(CURRENT_DATE + ${Number(m[1])})` : `${q(v)}::date`;
    };
    const dateJson = (v) => JSON.parse(JSON.stringify(v ?? []).replace(/\{\{DAY:(-?\d+)\}\}/g, (_, n) => psql(`SELECT (CURRENT_DATE + ${Number(n)})::text`)));
    const memberName = new Map(READ.members.map((m) => [m.id, m.displayName]));
    const programName = new Map(S.programs.map((p) => [p.id, p.name]));
    for (const p of S.programs) {
      psql(`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES (${q(p.name)}, ${q(p.kind)}, ${q(p.defaultUnit)});
        INSERT INTO loyalty_sender_domains (program_id, domain) VALUES ((SELECT id FROM loyalty_programs WHERE name = ${q(p.name)}), ${q(p.domain)});`);
    }
    // A person holds at most one membership of a program (UNIQUE member_id, program_id) and the fixture
    // gives one person two of one program, so each fixture membership gets its own household member,
    // named after the fixture person and the membership. Nothing in the step reads who holds it.
    const holderOf = (m) => `${memberName.get(m.member)} ${m.id}`;
    for (const m of S.memberships) psql(`INSERT INTO household_members (display_name) VALUES (${q(holderOf(m))})`);
    const membershipOf = new Map();
    for (const m of S.memberships) {
      const id = Number(psql(`INSERT INTO loyalty_memberships (member_id, program_id, member_number)
        VALUES ((SELECT id FROM household_members WHERE display_name = ${q(holderOf(m))}),
                (SELECT id FROM loyalty_programs WHERE name = ${q(programName.get(m.program))}), ${q(m.memberNumber)}) RETURNING id`).split('\n').pop());
      membershipOf.set(m.id, id);
      psql(`INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source)
        VALUES (${id}, CURRENT_DATE + ${m.baseline.asOfOffset}, ${q(m.baseline.balance)}::numeric, ${q(m.baseline.unit)}, 'typed')`);
    }
    const readOf = new Map();
    for (const r of S.reads) {
      const program = `(SELECT id FROM loyalty_programs WHERE name = ${q(programName.get(r.program))})`;
      const key = q(sha256(`zq42c2-surface-${r.id}`));
      const received = `CURRENT_DATE + ${r.receivedOffset}`;
      let values;
      if (r.state === 'failed' || r.state === 'retry') {
        values = `${key}, ${program}, ${received}, ${q(r.state)}, ${r.attempts}, ${q(r.errorCode)}, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '[]'`;
      } else {
        const membership = r.membership === null ? 'NULL' : membershipOf.get(r.membership);
        const observation = r.state === 'applied' ? `(SELECT max(id) FROM loyalty_observations WHERE membership_id = ${membership})` : 'NULL';
        values = [key, program, received, q(r.state), 1, 'NULL', r.reason === null ? 'NULL' : q(r.reason), r.suffix === null ? 'NULL' : q(r.suffix),
          r.balance === null ? 'NULL' : `${q(r.balance)}::numeric`, r.unit === null ? 'NULL' : q(r.unit), dayExpr(r.asOf),
          q(r.suffix === null ? 'not_stated' : 'match'), 'CURRENT_DATE', r.state === 'pending' ? 'NULL' : 'CURRENT_DATE', membership, observation,
          q(JSON.stringify(dateJson(r.expiryWarnings))), q(JSON.stringify(dateJson(r.instruments)))].join(', ');
      }
      readOf.set(r.id, Number(psql(`INSERT INTO loyalty_inbox_reads (dedupe_key, program_id, received_on, state, attempts, last_error_code, reason, suffix,
          balance, unit, as_of, program_check, read_on, resolved_on, membership_id, observation_id, expiry_warnings, instruments)
        VALUES (${values}) RETURNING id`).split('\n').pop()));
    }
    // A read-scope personal token of the owner, minted the way `createPersonalToken` stores one.
    const readToken = randomBytes(32).toString('base64url');
    psql(`INSERT INTO auth_sessions (token_hash, credential_id, kind, scope, label, expires_at)
      VALUES ('${sha256(readToken)}', 'gifts-check-owner-cred', 'personal', 'read', 'zq42c2 read token', NOW() + interval '2 hours')`);

    const readSecrets = [...S.memberships.map((m) => m.memberNumber), READ.canaries.key, READ.canaries.baseUrlHost, '127.0.0.1', `:${modelPort}`];
    const heard = [];
    const post = async (path, headers, body) => {
      const res = await fetch(`${ORIGIN}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
      const text = await res.text();
      heard.push(text);
      let json = null;
      try { json = JSON.parse(text); } catch { /* reported by the status checks */ }
      return { status: res.status, json };
    };
    const owner = { cookie: `b8_session=${w.owner}` };
    // The reading queue is on the inbox tab (P8-42i); the applied balance is on the Balances table.
    const travelOf = async (token, path = '/travel/miles?tab=inbox') => {
      const page = await get(path, token);
      heard.push(page.text);
      return { status: page.status, html: uncommented(page.text) };
    };
    const apiOf = async (token) => {
      const api = await get('/api/v1/loyalty', token);
      heard.push(api.text);
      return { status: api.status, data: JSON.parse(api.text).data };
    };

    for (const [who, token] of [['owner', w.owner], ['second user', w.two]]) {
      const page = await travelOf(token);
      check('H15', page.status === 200, `/travel answered ${page.status} for the ${who}`);
      // What mail said about a membership is in its row's expansion on the Balances table (P8-42i), so
      // the phrases are looked for over the inbox tab and the Balances tab together.
      const both = page.html + (await travelOf(token, '/travel/miles')).html;
      for (const t of S.expectText) check('H15', hasText(both, t), `/travel lacks "${t}" for the ${who}`);
      for (const t of S.expectAbsent) check('H15', !hasText(both, t), `/travel shows "${t}" for the ${who}`);
      const api = await apiOf(token);
      check('H15', api.status === 200 && api.data.inboxRead.readable === false, `/api/v1/loyalty answered ${api.status} for the ${who}`);
    }
    const [ownerView, twoView] = [await apiOf(w.owner), await apiOf(w.two)];
    check('H15', JSON.stringify(ownerView.data.inboxRead) === JSON.stringify(twoView.data.inboxRead), 'the two users got different reading panels');

    // The read route: 200 disabled for the owner, 401 with no credential, 403 for a read-scope token.
    const readPath = '/api/v1/loyalty/inbox/read';
    const disabled = await post(readPath, owner, {});
    check('H15', disabled.status === 200 && disabled.json?.data?.outcome === 'disabled', `the read answered ${disabled.status} ${disabled.json?.data?.outcome}`);
    const noCookie = await post(readPath, {}, {});
    check('H15', noCookie.status === 401, `the read with no cookie answered ${noCookie.status}`);
    const readScope = await post(readPath, { authorization: `Bearer ${readToken}` }, {});
    check('H15', readScope.status === 403, `the read with a read-scope token answered ${readScope.status}`);
    const actionByToken = await post(`/api/v1/loyalty/inbox/readings/${readOf.get(S.applyItem)}`, { authorization: `Bearer ${readToken}` }, { action: 'apply' });
    check('H15', actionByToken.status === 403, `an apply with a read-scope token answered ${actionByToken.status}`);

    // Apply the unique item: 200, it leaves the queue, the balance is the applied one; a second apply is 409.
    const itemPath = (id) => `/api/v1/loyalty/inbox/readings/${readOf.get(id)}`;
    const applied = await post(itemPath(S.applyItem), owner, { action: 'apply' });
    check('H15', applied.status === 200 && applied.json?.data?.state === 'applied_by_hand', `the apply answered ${applied.status}`);
    const after = await apiOf(w.owner);
    const target = membershipOf.get(S.expectAfterApply.membership);
    const shown = after.data.cards.flatMap((c) => c.memberships).find((m) => m.id === target);
    check('H15', shown?.balance === S.expectAfterApply.balance, 'the applied balance is not the membership\'s current balance in the API');
    check('H15', after.data.inboxRead.needsAttentionTotal === S.expectAfterApply.queueTotal
      && !after.data.inboxRead.needsAttention.some((i) => i.id === readOf.get(S.applyItem)), 'the applied item is still queued');
    const grouped = S.expectAfterApply.balance.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const travelAfter = await travelOf(w.owner);
    check('H15', hasText((await travelOf(w.owner, '/travel/miles')).html, grouped), 'the applied balance is not shown on /travel');
    check('H15', hasText(travelAfter.html, `Needs attention: ${S.expectAfterApply.queueTotal}`), '/travel does not show the new queue total');
    const again = await post(itemPath(S.applyItem), owner, { action: 'apply' });
    check('H15', again.status === 409 && again.json?.error?.code === 'ITEM_RESOLVED', `a second apply answered ${again.status}`);

    // The ambiguous item refuses a membership of another program, then not_mine and ignore leave the queue.
    const elsewhere = Number(psql(`INSERT INTO loyalty_memberships (member_id, program_id)
      VALUES ((SELECT id FROM household_members WHERE display_name = ${q(holderOf(S.memberships[0]))}),
              (SELECT id FROM loyalty_programs WHERE name = ${q(programName.get('sn'))})) RETURNING id`).split('\n').pop());
    const wrong = await post(itemPath('q-ambiguous'), owner, { action: 'apply', membershipId: elsewhere });
    check('H15', wrong.status === 400 && wrong.json?.error?.code === 'INVALID_INPUT', `an apply to another program's membership answered ${wrong.status}`);
    const notMine = await post(itemPath('q-ambiguous'), owner, { action: 'not_mine' });
    check('H15', notMine.status === 200 && notMine.json?.data?.state === 'not_mine', `not mine answered ${notMine.status}`);
    const ignored = await post(itemPath('q-no-date'), owner, { action: 'ignore' });
    check('H15', ignored.status === 200 && ignored.json?.data?.state === 'ignored', `ignore answered ${ignored.status}`);
    const emptied = await apiOf(w.owner);
    check('H15', emptied.data.inboxRead.needsAttentionTotal === 0, 'not mine and ignore left an item queued');
    check('H15', hasText((await travelOf(w.two)).html, 'Nothing needs attention'), '/travel does not say the queue is empty');

    for (const text of heard) for (const t of readSecrets) check('H15', !holds(text, t), `a response of the step holds "${t}"`);
    pass('H15', `both users, /travel and /api/v1/loyalty: ${S.expectText.length} phrases present and ${S.expectAbsent.length} absent with reading not set up; the read route is 200 disabled for the owner, 401 with no cookie and 403 for a read-scope token; apply on the unique item is 200, reaches the membership's balance in the API and on /travel, and a second apply is 409; the ambiguous item refuses another program's membership with 400; not mine and ignore empty the queue; ${heard.length} responses hold no full member number, key or loopback host`);
  }

  // ── H16 ── (P8-42d) A balance from a screenshot, over real HTTP for both people, with no API key.
  // One fabricated program with no sender domain and two memberships: one whose reading is 46 days old
  // (due) carrying a full member-number canary, and one read today (not due). Earlier steps' memberships
  // stay; whichever of them the panel lists as due are due too, so the step reads the list from the API
  // rather than assuming it. Since P8-42i the control is on every row of the Balances table, once, so
  // the page carries it exactly once per membership, and each due membership carries one amber dot
  // (`data-attention="screenshot"`), so the page carries exactly as many dots as the list has ids. The
  // read route has no key, so it answers `disabled` and sends nothing; each due membership is then
  // confirmed with today's date through the real confirm route until the list is empty, and no dot may
  // remain. The canary must appear in no response.
  current = 'H16';
  {
    const S = READ.surface;
    const NUMBER = 'ZQ42DSURFACENUMBER7K9X';
    psql(`
      INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQ42D Surface Air', 'airline', 'points');
      INSERT INTO household_members (display_name) VALUES ('ZQ42D Surface Due'), ('ZQ42D Surface Fresh');
      INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES
        ((SELECT id FROM household_members WHERE display_name = 'ZQ42D Surface Due'), (SELECT id FROM loyalty_programs WHERE name = 'ZQ42D Surface Air'), '${NUMBER}'),
        ((SELECT id FROM household_members WHERE display_name = 'ZQ42D Surface Fresh'), (SELECT id FROM loyalty_programs WHERE name = 'ZQ42D Surface Air'), NULL);
      INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source) VALUES
        ((SELECT m.id FROM loyalty_memberships m JOIN household_members h ON h.id = m.member_id WHERE h.display_name = 'ZQ42D Surface Due'), CURRENT_DATE - 46, 12, 'points', 'typed'),
        ((SELECT m.id FROM loyalty_memberships m JOIN household_members h ON h.id = m.member_id WHERE h.display_name = 'ZQ42D Surface Fresh'), CURRENT_DATE, 12, 'points', 'typed');`);
    const idOf = (name) => Number(psql(`SELECT m.id FROM loyalty_memberships m JOIN household_members h ON h.id = m.member_id WHERE h.display_name = '${name}'`));
    const dueId = idOf('ZQ42D Surface Due');
    const freshId = idOf('ZQ42D Surface Fresh');
    const today = psql('SELECT CURRENT_DATE::text');
    const readToken = randomBytes(32).toString('base64url');
    psql(`INSERT INTO auth_sessions (token_hash, credential_id, kind, scope, label, expires_at)
      VALUES ('${sha256(readToken)}', 'gifts-check-owner-cred', 'personal', 'read', 'zq42d read token', NOW() + interval '2 hours')`);
    const heard = [];
    const people = [['owner', w.owner], ['second user', w.two]];
    const travelOf = async (token, path = '/travel/miles') => {
      const page = await get(path, token);
      heard.push(page.text);
      return { status: page.status, html: uncommented(page.text) };
    };
    const apiOf = async (token) => {
      const api = await get('/api/v1/loyalty', token);
      heard.push(api.text);
      return { status: api.status, data: JSON.parse(api.text).data };
    };
    const send = async (path, headers, body, type) => {
      const res = await fetch(`${ORIGIN}${path}`, { method: 'POST', headers: { 'content-type': type, ...headers }, body });
      const text = await res.text();
      heard.push(text);
      let json = null;
      try { json = JSON.parse(text); } catch { /* reported by the status checks */ }
      return { status: res.status, json };
    };
    const image = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(60)]);
    const readPath = (id) => `/api/v1/loyalty/memberships/${id}/screenshot`;
    const confirmPath = (id) => `/api/v1/loyalty/memberships/${id}/screenshot/confirm`;
    const confirm = (id, headers, body) => send(confirmPath(id), headers, JSON.stringify(body), 'application/json');
    const occurrences = (html, t) => html.split(t).length - 1;
    const views = (data) => data.cards.flatMap((c) => c.memberships);

    // (a), (b), (f) and (g) before anything is confirmed.
    const dueBefore = [];
    for (const [who, token] of people) {
      const page = await travelOf(token);
      const api = await apiOf(token);
      check('H16', page.status === 200 && api.status === 200, `/travel answered ${page.status} and the API ${api.status} for the ${who}`);
      const due = api.data.inboxRead.screenshotDue;
      const memberships = views(api.data).length;
      check('H16', due.includes(dueId) && !due.includes(freshId) && memberships > due.length, `the ${who}'s due list does not hold the due membership alone of the two`);
      const controls = occurrences(page.html, 'Update from screenshot');
      check('H16', controls === memberships, `/travel shows the control ${controls} times for the ${who}, not ${memberships}`);
      const dots = occurrences(page.html, 'data-attention="screenshot"');
      check('H16', dots === due.length, `/travel shows ${dots} screenshot dots for the ${who}, not ${due.length}`);
      const inbox = await travelOf(token, '/travel/miles?tab=inbox');
      for (const t of S.expectAbsent) check('H16', !hasText(page.html, t) && !hasText(inbox.html, t), `/travel shows "${t}" for the ${who}`);
      const stillTrue = S.expectText.filter((t) => !/^(Needs attention: |ZQ42C2 Surface Air · |Why: |Apply|Not mine|Ignore|Choose a membership)/.test(t));
      for (const t of stillTrue) check('H16', hasText(page.html + inbox.html, t), `/travel lacks H15's "${t}" for the ${who}`);
      dueBefore.push(JSON.stringify(due));
    }
    check('H16', dueBefore[0] === dueBefore[1], 'the two users got different due lists');

    // (c) The read route: 401, 403, then 200 disabled with every data field null, for both people.
    const noCredential = await send(readPath(dueId), {}, image, 'image/jpeg');
    check('H16', noCredential.status === 401, `the read with no credential answered ${noCredential.status}`);
    const readScope = await send(readPath(dueId), { authorization: `Bearer ${readToken}` }, image, 'image/jpeg');
    check('H16', readScope.status === 403, `the read with a read-scope token answered ${readScope.status}`);
    for (const [who, token] of people) {
      const r = await send(readPath(dueId), { cookie: `b8_session=${token}` }, image, 'image/jpeg');
      const d = r.json?.data;
      check('H16', r.status === 200 && d?.outcome === 'disabled', `the read answered ${r.status} ${d?.outcome} for the ${who}`);
      check('H16', ['errorCode', 'balance', 'unit', 'asOf', 'maskedSuffix'].every((k) => d[k] === null) && d.expiryWarnings.length === 0 && d.instruments.length === 0,
        `the disabled read carried data for the ${who}`);
    }

    // (d) The confirm route: 401, 403, then 201; the API then shows a screenshot reading and no prompt.
    const body = { asOf: today, balance: '12', unit: 'points' };
    const anon = await confirm(dueId, {}, body);
    check('H16', anon.status === 401, `the confirm with no credential answered ${anon.status}`);
    const scoped = await confirm(dueId, { authorization: `Bearer ${readToken}` }, body);
    check('H16', scoped.status === 403, `the confirm with a read-scope token answered ${scoped.status}`);
    const saved = await confirm(dueId, { cookie: `b8_session=${w.owner}` }, body);
    check('H16', saved.status === 201 && saved.json?.data?.source === 'screenshot', `the confirm answered ${saved.status}`);
    const after = await apiOf(w.two);
    check('H16', views(after.data).find((m) => m.id === dueId)?.source === 'screenshot', 'the API does not show the confirmed reading as current');
    check('H16', !after.data.inboxRead.screenshotDue.includes(dueId), 'the confirmed membership is still due');

    // (b) Every other due membership, confirmed for today, until the list is empty; the dots go.
    const units = new Map(after.data.programs.map((p) => [p.id, p.defaultUnit]));
    let confirmed = 1;
    for (const id of after.data.inboxRead.screenshotDue) {
      const m = views(after.data).find((v) => v.id === id);
      const r = await confirm(id, { cookie: `b8_session=${w.two}` }, { asOf: today, balance: '12', unit: m.unit ?? units.get(m.programId) });
      check('H16', r.status === 201, `confirming membership ${id} answered ${r.status}`);
      confirmed++;
    }
    const dueAfter = [];
    for (const [who, token] of people) {
      const api = await apiOf(token);
      check('H16', api.data.inboxRead.screenshotDue.length === 0, `the ${who}'s due list is not empty after the confirms`);
      dueAfter.push(JSON.stringify(api.data.inboxRead.screenshotDue));
      const page = await travelOf(token);
      check('H16', occurrences(page.html, 'data-attention="screenshot"') === 0, `/travel still shows a screenshot dot for the ${who}`);
      check('H16', occurrences(page.html, 'Update from screenshot') === views(api.data).length, `/travel's control count is not one per membership for the ${who}`);
    }
    check('H16', dueAfter[0] === dueAfter[1], 'the two users got different due lists after the confirms');

    // (e) The full member number reached no response of the step.
    for (const text of heard) check('H16', !holds(text, NUMBER), 'a response of the step holds the full member number');
    pass('H16', `both users: /travel carries the control once per membership and one dot per due entry while ${JSON.parse(dueBefore[0]).length} memberships are due; the read route is 401 with no credential, 403 for a read-scope token and 200 disabled with every field null for both people; the confirm route is 401, 403, then 201 with source screenshot, and ${confirmed} confirms for today empty the due list and remove every dot; both people get the same list before and after; H15's ${S.expectAbsent.length} absent phrases stay absent; ${heard.length} responses hold no full member number`);
  }

  // ── H17 ── (P8-42e1) Hotel stays. One hotel program with one membership carrying a member-number
  // canary, one airline membership (a stay there is refused), and one held booking written as the
  // booking read leaves it, whose object carries a confirmation-code canary. The server has no API key,
  // so nothing is read; every stay here comes from the typed route (POST /api/v1/loyalty/stays) or the
  // one tap (POST /api/v1/loyalty/inbox/bookings/<id>). The step checks the routes' authority and
  // refusals, the counted nights on /travel for both people, the tap, a typed cancellation leaving the
  // dash (with the row still stored), that H15's and H16's pinned absences and H16's control count
  // still hold, and that no response carries a full code or the member number.
  current = 'H17';
  {
    const NUMBER = 'ZQ42ESURFACENUMBER7K9X';
    const DONE = 'ZQ42ESURFACEDONE1';
    const SOON = 'ZQ42ESURFACESOON3';
    const HELD = 'ZQ42ESURFACEHELD2';
    const [heldIn, heldOut] = [day(40), day(42)];
    psql(`
      INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQ42E Surface Hotel', 'hotel', 'points'), ('ZQ42E Surface Air', 'airline', 'miles');
      INSERT INTO household_members (display_name) VALUES ('ZQ42E Surface Guest');
      INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES
        ((SELECT id FROM household_members WHERE display_name = 'ZQ42E Surface Guest'), (SELECT id FROM loyalty_programs WHERE name = 'ZQ42E Surface Hotel'), '${NUMBER}'),
        ((SELECT id FROM household_members WHERE display_name = 'ZQ42E Surface Guest'), (SELECT id FROM loyalty_programs WHERE name = 'ZQ42E Surface Air'), NULL);
      INSERT INTO loyalty_inbox_booking_reads (dedupe_key, program_id, received_on, state, attempts, kind, program_check, read_on, reason, suffix, booking)
        VALUES ('${sha256('zq42e-surface-held')}', (SELECT id FROM loyalty_programs WHERE name = 'ZQ42E Surface Hotel'), CURRENT_DATE - 1, 'pending', 1,
                'hotel_booked', 'not_stated', CURRENT_DATE, 'forwarder_conflict', '7K9X',
                jsonb_build_object('kind', 'hotel_booked', 'property', 'ZQ42E Surface Held Inn', 'checkIn', '${heldIn}', 'checkOut', '${heldOut}', 'code', '${HELD}', 'award', NULL));`);
    const memberOf = (programName) => Number(psql(`SELECT m.id FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name = '${programName}'`));
    const hotelId = memberOf('ZQ42E Surface Hotel');
    const airId = memberOf('ZQ42E Surface Air');
    const heldId = Number(psql(`SELECT id FROM loyalty_inbox_booking_reads WHERE dedupe_key = '${sha256('zq42e-surface-held')}'`));
    const year = psql('SELECT EXTRACT(YEAR FROM CURRENT_DATE)::int');
    const readToken = randomBytes(32).toString('base64url');
    psql(`INSERT INTO auth_sessions (token_hash, credential_id, kind, scope, label, expires_at)
      VALUES ('${sha256(readToken)}', 'gifts-check-owner-cred', 'personal', 'read', 'zq42e read token', NOW() + interval '2 hours')`);
    const heard = [];
    const people = [['owner', w.owner], ['second user', w.two]];
    const send = async (path, headers, body) => {
      const res = await fetch(`${ORIGIN}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
      const text = await res.text();
      heard.push(text);
      let json = null;
      try { json = JSON.parse(text); } catch { /* reported by the status checks */ }
      return { status: res.status, json };
    };
    // The per-trip sections are on the trips tab (P8-42i); the screenshot controls on the Balances table.
    const travelOf = async (token, path = '/travel/miles?tab=trips') => {
      const page = await get(path, token);
      heard.push(page.text);
      return { status: page.status, html: uncommented(page.text) };
    };
    const apiOf = async (token) => {
      const api = await get('/api/v1/loyalty', token);
      heard.push(api.text);
      return { status: api.status, data: JSON.parse(api.text).data };
    };
    const occurrences = (html, t) => html.split(t).length - 1;
    /** The section's visible text: from its heading to the end of its section element, tags removed.
     *  (Since P8-42i the certificates are on another tab, so the next section's heading is no end mark.) */
    const sectionText = (html) => {
      const start = html.indexOf('Hotel stays');
      const end = html.indexOf('</section>', start);
      return start < 0 ? '' : html.slice(start, end < 0 ? undefined : end).replace(/<[^>]+>/g, '\n').split('\n').map((t) => t.trim()).filter(Boolean).join('|');
    };
    const asOwner = { cookie: `b8_session=${w.owner}` };
    const asTwo = { cookie: `b8_session=${w.two}` };
    const stays = '/api/v1/loyalty/stays';
    const body = { membershipId: hotelId, confirmationCode: DONE, checkIn: day(-5), checkOut: day(-3), property: 'ZQ42E Surface Inn', state: 'booked', award: null };

    // (a) The typed route: 401, 403, the refusals, then 201 twice and 200 for the same code.
    const anon = await send(stays, {}, body);
    check('H17', anon.status === 401, `the stays route with no credential answered ${anon.status}`);
    const scoped = await send(stays, { authorization: `Bearer ${readToken}` }, body);
    check('H17', scoped.status === 403, `the stays route with a read-scope token answered ${scoped.status}`);
    for (const [what, bad] of [
      ['a source', { ...body, source: 'typed' }],
      ['nights', { ...body, nights: 2 }],
      ['an extra key', { ...body, note: 'ZQ42E' }],
      ['a three-character code', { ...body, confirmationCode: 'ZQ4' }],
      ['a check-out not after the check-in', { ...body, checkOut: body.checkIn }],
      ['a non-hotel membership', { ...body, membershipId: airId }],
    ]) {
      const r = await send(stays, asOwner, bad);
      check('H17', r.status === 400, `the stays route answered ${r.status} for ${what}`);
    }
    const done = await send(stays, asOwner, body);
    check('H17', done.status === 201 && done.json?.data?.nights === 2 && done.json?.data?.source === 'typed', `the completed stay answered ${done.status}`);
    const soon = await send(stays, asTwo, { ...body, confirmationCode: SOON, checkIn: day(10), checkOut: day(12), property: 'ZQ42E Surface Soon Inn' });
    check('H17', soon.status === 201, `the upcoming stay answered ${soon.status}`);
    const again = await send(stays, asTwo, { ...body, property: 'ZQ42E Surface Renamed Inn' });
    check('H17', again.status === 200 && again.json?.data?.id === done.json?.data?.id, `the same code again answered ${again.status}`);
    check('H17', psql(`SELECT count(*) FROM loyalty_stays WHERE confirmation_code = '${DONE}'`) === '1', 'the same code made a second row');

    // (b) /travel for both people: the section once, the nights once, both lists, masked codes only.
    const sections = [];
    for (const [who, token] of people) {
      const page = await travelOf(token);
      check('H17', page.status === 200, `/travel answered ${page.status} for the ${who}`);
      check('H17', occurrences(page.html, 'Hotel stays') === 1, `/travel shows the heading ${occurrences(page.html, 'Hotel stays')} times for the ${who}`);
      check('H17', occurrences(page.html, `2 nights counted in ${year}`) === 1, `/travel lacks the counted nights for the ${who}`);
      check('H17', hasText(page.html, 'Upcoming') && hasText(page.html, 'Completed this year'), `/travel lacks a list for the ${who}`);
      check('H17', hasText(page.html, '••••ONE1') && hasText(page.html, '••••OON3'), `/travel lacks a masked code for the ${who}`);
      sections.push(sectionText(page.html));
    }
    check('H17', sections[0] !== '' && sections[0] === sections[1], 'the two users see different section text');

    // (c) The held booking's tap: 401, 403, 200, then 409, and the stay appears.
    const tap = `/api/v1/loyalty/inbox/bookings/${heldId}`;
    const tapAnon = await send(tap, {}, { action: 'place', membershipId: hotelId });
    check('H17', tapAnon.status === 401, `the tap with no credential answered ${tapAnon.status}`);
    const tapScoped = await send(tap, { authorization: `Bearer ${readToken}` }, { action: 'place', membershipId: hotelId });
    check('H17', tapScoped.status === 403, `the tap with a read-scope token answered ${tapScoped.status}`);
    const placed = await send(tap, asOwner, { action: 'place', membershipId: hotelId });
    check('H17', placed.status === 200 && placed.json?.data?.state === 'placed_by_hand', `the place answered ${placed.status}`);
    const twice = await send(tap, asTwo, { action: 'place', membershipId: hotelId });
    check('H17', twice.status === 409 && twice.json?.error?.code === 'ITEM_RESOLVED', `the second place answered ${twice.status}`);
    for (const [who, token] of people) {
      const page = await travelOf(token);
      check('H17', hasText(page.html, '••••ELD2') && hasText(page.html, 'ZQ42E Surface Held Inn'), `/travel lacks the placed stay for the ${who}`);
      check('H17', !hasText(page.html, 'Stays that need a membership'), `/travel still lists a held booking for the ${who}`);
    }

    // (d) A typed cancellation: the dash for that membership, the stay in neither list, the row kept.
    const cancelled = await send(stays, asOwner, { ...body, property: 'ZQ42E Surface Renamed Inn', state: 'cancelled' });
    check('H17', cancelled.status === 200 && cancelled.json?.data?.state === 'cancelled', `the cancellation answered ${cancelled.status}`);
    const label = 'ZQ42E Surface Hotel · ZQ42E Surface Guest';
    for (const [who, token] of people) {
      const page = await travelOf(token);
      check('H17', new RegExp(`${label}</span><span[^>]*>— · No stay counted yet<`).test(page.html), `/travel does not show the dash for the membership for the ${who}`);
      check('H17', !hasText(page.html, '••••ONE1') && !hasText(page.html, 'ZQ42E Surface Renamed Inn'), `/travel still lists the cancelled stay for the ${who}`);
      // (e) H15's and H16's pinned absences, and H16's control count, are undisturbed.
      for (const t of READ.surface.expectAbsent) check('H17', !hasText(page.html, t), `/travel shows "${t}" for the ${who}`);
      const api = await apiOf(token);
      const memberships = api.data.cards.flatMap((c) => c.memberships).length;
      const controls = occurrences((await travelOf(token, '/travel/miles')).html, 'Update from screenshot');
      check('H17', controls === memberships, `/travel shows the screenshot control ${controls} times for the ${who}`);
    }
    check('H17', psql(`SELECT state FROM loyalty_stays WHERE confirmation_code = '${DONE}'`) === 'cancelled', 'the cancelled stay is not stored as cancelled');

    // (f) No response of the step holds a full code or the member number.
    for (const text of heard) for (const canary of [NUMBER, DONE, SOON, HELD]) check('H17', !holds(text, canary), 'a response of the step holds a canary');
    pass('H17', `both users: the stays route is 401 with no credential, 403 for a read-scope token, 400 for six refused bodies, 201 for a completed and an upcoming stay and 200 for the same code again; /travel shows "Hotel stays" once and "2 nights counted in ${year}" once with both lists and masked codes, the same section for both people; the tap is 401, 403, 200 placed_by_hand, then 409, and the stay appears; a typed cancellation leaves the dash and the row stored as cancelled; H15's ${READ.surface.expectAbsent.length} absent phrases stay absent and H16's control count holds; ${heard.length} responses hold no full code or member number`);
  }

  current = 'H18';
  {
    // The "Flights" section (P8-42e1b): the typed segments route and the held-flight route over real
    // HTTP for both people, with no API key in the server's environment. Three code canaries and a
    // frequent-flyer-number canary must appear in no response; only their masked forms may.
    const NUMBER = 'ZQ42ESURFACEWINGS4K2Q';
    const UP = 'ZQ42EWINGSUP1';
    const PAST = 'ZQ42EWINGSRC2';
    const HELD = 'ZQ42EWINGSHD3';
    const heldLeg = { flightDate: day(20), origin: 'SFO', destination: 'NRT', carrier: 'ZQ', flightNumber: '88' };
    psql(`
      INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQ42E Surface Wings', 'airline', 'miles');
      INSERT INTO household_members (display_name) VALUES ('ZQ42E Surface Flyer');
      INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES
        ((SELECT id FROM household_members WHERE display_name = 'ZQ42E Surface Flyer'), (SELECT id FROM loyalty_programs WHERE name = 'ZQ42E Surface Wings'), '${NUMBER}');
      INSERT INTO loyalty_inbox_flight_reads (dedupe_key, program_id, received_on, state, attempts, kind, program_check, read_on, reason, suffix, booking)
        VALUES ('${sha256('zq42e-surface-flight-held')}', (SELECT id FROM loyalty_programs WHERE name = 'ZQ42E Surface Wings'), CURRENT_DATE - 1, 'pending', 1,
                'flight_booked', 'not_stated', CURRENT_DATE, 'forwarder_conflict', '4K2Q',
                jsonb_build_object('kind', 'flight_booked', 'code', '${HELD}', 'award', NULL, 'complete', true,
                                   'legs', jsonb_build_array(jsonb_build_object('flightDate', '${heldLeg.flightDate}', 'origin', 'SFO', 'destination', 'NRT', 'carrier', 'ZQ', 'flightNumber', '88'))));`);
    const wingsId = Number(psql(`SELECT m.id FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name = 'ZQ42E Surface Wings'`));
    const hotelId = Number(psql(`SELECT m.id FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name = 'ZQ42E Surface Hotel'`));
    const heldId = Number(psql(`SELECT id FROM loyalty_inbox_flight_reads WHERE dedupe_key = '${sha256('zq42e-surface-flight-held')}'`));
    const readToken = randomBytes(32).toString('base64url');
    psql(`INSERT INTO auth_sessions (token_hash, credential_id, kind, scope, label, expires_at)
      VALUES ('${sha256(readToken)}', 'gifts-check-owner-cred', 'personal', 'read', 'zq42e flights read token', NOW() + interval '2 hours')`);
    const heard = [];
    const people = [['owner', w.owner], ['second user', w.two]];
    const send = async (path, headers, body) => {
      const res = await fetch(`${ORIGIN}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
      const text = await res.text();
      heard.push(text);
      let json = null;
      try { json = JSON.parse(text); } catch { /* reported by the status checks */ }
      return { status: res.status, json };
    };
    // The per-trip sections are on the trips tab (P8-42i); the screenshot controls on the Balances table.
    const travelOf = async (token, path = '/travel/miles?tab=trips') => {
      const page = await get(path, token);
      heard.push(page.text);
      return { status: page.status, html: uncommented(page.text) };
    };
    const apiOf = async (token) => {
      const api = await get('/api/v1/loyalty', token);
      heard.push(api.text);
      return { status: api.status, data: JSON.parse(api.text).data };
    };
    const occurrences = (html, t) => html.split(t).length - 1;
    /** The Flights section's visible text: from its heading to the end of its section element, tags removed. */
    const flightsText = (html) => {
      const start = html.indexOf('>Flights</h2>');
      const end = html.indexOf('</section>', start);
      return start < 0 || end < 0 ? '' : html.slice(start, end).replace(/<[^>]+>/g, '\n').split('\n').map((t) => t.trim()).filter(Boolean).join('|');
    };
    const asOwner = { cookie: `b8_session=${w.owner}` };
    const asTwo = { cookie: `b8_session=${w.two}` };
    const hotelBefore = occurrences((await travelOf(w.owner)).html, 'Hotel stays');
    const segments = '/api/v1/loyalty/segments';
    const body = { membershipId: wingsId, confirmationCode: UP, flightDate: day(5), origin: ' jfk', destination: 'LHR', carrier: 'zq', flightNumber: '412', state: 'booked', award: null };

    // (a) The typed route: 401, 403, the refusals, 201 twice, then 200 and one row for the same leg.
    const anon = await send(segments, {}, body);
    check('H18', anon.status === 401, `the segments route with no credential answered ${anon.status}`);
    const scoped = await send(segments, { authorization: `Bearer ${readToken}` }, body);
    check('H18', scoped.status === 403, `the segments route with a read-scope token answered ${scoped.status}`);
    for (const [what, bad] of [
      ['a source', { ...body, source: 'typed' }],
      ['an id', { ...body, id: 1 }],
      ['an extra key', { ...body, seat: 'ZQ42E' }],
      ['a three-character code', { ...body, confirmationCode: 'ZQ4' }],
      ['equal airports', { ...body, origin: 'LHR' }],
      ['a five-digit flight number', { ...body, flightNumber: '4'.repeat(5) }],
      ['a hotel membership', { ...body, membershipId: hotelId }],
    ]) {
      const r = await send(segments, asOwner, bad);
      check('H18', r.status === 400, `the segments route answered ${r.status} for ${what}`);
    }
    const up = await send(segments, asOwner, body);
    check('H18', up.status === 201 && up.json?.data?.source === 'typed' && up.json?.data?.origin === 'JFK' && up.json?.data?.carrier === 'ZQ', `the upcoming segment answered ${up.status}`);
    const past = await send(segments, asTwo, { ...body, confirmationCode: PAST, flightDate: day(-3), flightNumber: '7' });
    check('H18', past.status === 201, `the recent segment answered ${past.status}`);
    const again = await send(segments, asTwo, { ...body, origin: 'EWR' });
    check('H18', again.status === 200 && again.json?.data?.id === up.json?.data?.id && again.json?.data?.origin === 'EWR', `the same leg again answered ${again.status}`);
    check('H18', psql(`SELECT count(*) FROM loyalty_segments WHERE confirmation_code = '${UP}'`) === '1', 'the same leg made a second row');

    // (b) /travel for both people: both lists once, masked codes only, the stays section undisturbed.
    const texts = [];
    for (const [who, token] of people) {
      const page = await travelOf(token);
      check('H18', page.status === 200, `/travel answered ${page.status} for the ${who}`);
      check('H18', occurrences(page.html, 'Upcoming flights') === 1 && occurrences(page.html, 'Recent flights') === 1, `/travel does not show each flight list once for the ${who}`);
      check('H18', hasText(page.html, '••••SUP1') && hasText(page.html, '••••SRC2'), `/travel lacks a masked code for the ${who}`);
      check('H18', occurrences(page.html, 'Hotel stays') === hotelBefore, `/travel shows "Hotel stays" a different number of times for the ${who}`);
      texts.push(flightsText(page.html));
    }
    check('H18', texts[0] !== '' && texts[0] === texts[1], 'the two users see different Flights section text');

    // (c) The held flight's tap: 401, 403, 200, then 409, and the held leg is upcoming.
    const tap = `/api/v1/loyalty/inbox/flights/${heldId}`;
    const tapAnon = await send(tap, {}, { action: 'place', membershipId: wingsId });
    check('H18', tapAnon.status === 401, `the tap with no credential answered ${tapAnon.status}`);
    const tapScoped = await send(tap, { authorization: `Bearer ${readToken}` }, { action: 'place', membershipId: wingsId });
    check('H18', tapScoped.status === 403, `the tap with a read-scope token answered ${tapScoped.status}`);
    const placed = await send(tap, asOwner, { action: 'place', membershipId: wingsId });
    check('H18', placed.status === 200 && placed.json?.data?.state === 'placed_by_hand', `the place answered ${placed.status}`);
    const twice = await send(tap, asTwo, { action: 'place', membershipId: wingsId });
    check('H18', twice.status === 409 && twice.json?.error?.code === 'ITEM_RESOLVED', `the second place answered ${twice.status}`);
    for (const [who, token] of people) {
      const page = await travelOf(token);
      const upcoming = page.html.slice(page.html.indexOf('Upcoming flights'), page.html.indexOf('Recent flights'));
      check('H18', hasText(upcoming, '••••SHD3') && hasText(upcoming, `ZQ88 · SFO to NRT · ${heldLeg.flightDate}`), `/travel lacks the placed flight among the upcoming for the ${who}`);
      check('H18', !hasText(page.html, 'Flights that need a membership'), `/travel still lists a held flight for the ${who}`);
    }

    // (d) A typed cancellation of the recent leg: in neither list, the row kept and cancelled.
    const cancelled = await send(segments, asOwner, { ...body, confirmationCode: PAST, flightDate: day(-3), flightNumber: '7', state: 'cancelled' });
    check('H18', cancelled.status === 200 && cancelled.json?.data?.state === 'cancelled', `the cancellation answered ${cancelled.status}`);
    check('H18', psql(`SELECT state FROM loyalty_segments WHERE confirmation_code = '${PAST}'`) === 'cancelled', 'the cancelled segment is not stored as cancelled');
    for (const [who, token] of people) {
      const page = await travelOf(token);
      check('H18', !hasText(page.html, '••••SRC2') && !hasText(page.html, 'Recent flights'), `/travel still lists the cancelled flight for the ${who}`);
      check('H18', hasText(page.html, 'Cancelled flights are not shown.'), `/travel lacks the cancelled-flights sentence for the ${who}`);
      // (e) H15's and H16's pinned absences and H16's control count hold; H17's dash still stands.
      for (const t of READ.surface.expectAbsent) check('H18', !hasText(page.html, t), `/travel shows "${t}" for the ${who}`);
      const api = await apiOf(token);
      const memberships = api.data.cards.flatMap((c) => c.memberships).length;
      const controls = occurrences((await travelOf(token, '/travel/miles')).html, 'Update from screenshot');
      check('H18', controls === memberships, `/travel shows the screenshot control ${controls} times for the ${who}`);
      check('H18', /ZQ42E Surface Hotel · ZQ42E Surface Guest<\/span><span[^>]*>— · No stay counted yet</.test(page.html), `/travel lost the stays dash for the ${who}`);
    }

    // (f) No response of the step holds a full code or the frequent-flyer number.
    for (const text of heard) for (const canary of [NUMBER, UP, PAST, HELD]) check('H18', !holds(text, canary), 'a response of the step holds a canary');

    // (g) The step's own rows go before its program.
    psql(`
      DELETE FROM loyalty_inbox_flight_reads WHERE program_id = (SELECT id FROM loyalty_programs WHERE name = 'ZQ42E Surface Wings');
      DELETE FROM loyalty_segments WHERE program_id = (SELECT id FROM loyalty_programs WHERE name = 'ZQ42E Surface Wings');
      DELETE FROM loyalty_memberships WHERE program_id = (SELECT id FROM loyalty_programs WHERE name = 'ZQ42E Surface Wings');
      DELETE FROM loyalty_programs WHERE name = 'ZQ42E Surface Wings';
      DELETE FROM household_members WHERE display_name = 'ZQ42E Surface Flyer';`);
    check('H18', psql(`SELECT count(*) FROM loyalty_programs WHERE name = 'ZQ42E Surface Wings'`) === '0', 'the step left its program behind');
    pass('H18', `both users: the segments route is 401 with no credential, 403 for a read-scope token, 400 for seven refused bodies, 201 for an upcoming and a recent leg and 200 with the same id for the same leg again; /travel shows "Upcoming flights" and "Recent flights" once each with masked codes, "Hotel stays" as often as before, and the same Flights section for both people; the tap is 401, 403, 200 placed_by_hand, then 409, and the held leg is upcoming; a typed cancellation leaves the recent leg in no list and the row stored as cancelled; H15's ${READ.surface.expectAbsent.length} absent phrases stay absent, H16's control count and H17's dash hold; ${heard.length} responses hold no full code or frequent-flyer number`);
  }

  current = 'H19';
  {
    // The "Redemptions" section (P8-42e2): the four routes it added, elite target included, over real HTTP
    // for both people, with no API key in the server's environment. A code canary and a member-number
    // canary must appear in no response; only the masked code may. The price is a fabricated repeated
    // digit, built from its parts, and must be shown exactly as stored after a dollar sign.
    const NUMBER = 'ZQ42ESURFACERESORT8P3W';
    const CODE = 'ZQ42ERESORTAW1';
    const PRICE = ['22', '20'].join('.');
    const SHOT = ['33', '30'].join('.');
    psql(`
      INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQ42E Surface Resorts', 'hotel', 'points');
      INSERT INTO household_members (display_name) VALUES ('ZQ42E Surface Sleeper');
      INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES
        ((SELECT id FROM household_members WHERE display_name = 'ZQ42E Surface Sleeper'), (SELECT id FROM loyalty_programs WHERE name = 'ZQ42E Surface Resorts'), '${NUMBER}');
      INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, property, state, source, award)
        SELECT m.id, m.program_id, '${CODE}', CURRENT_DATE + 30, CURRENT_DATE + 32, 'ZQ42E Surface Resort', 'booked', 'typed', true
          FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name = 'ZQ42E Surface Resorts';
      INSERT INTO loyalty_instruments (membership_id, kind, description, source)
        SELECT m.id, 'free_night', 'ZQ42E Surface free night', 'typed'
          FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name = 'ZQ42E Surface Resorts';`);
    const resortId = Number(psql(`SELECT m.id FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name = 'ZQ42E Surface Resorts'`));
    const unknownMembership = Number(psql(`SELECT coalesce(max(id), 0) + 1000 FROM loyalty_memberships`));
    const redemptionId = Number(psql(`SELECT r.id FROM loyalty_redemptions r JOIN loyalty_stays s ON s.id = r.stay_id WHERE s.confirmation_code = '${CODE}'`));
    const instrumentId = Number(psql(`SELECT id FROM loyalty_instruments WHERE membership_id = ${resortId}`));
    check('H19', redemptionId > 0, 'the award stay has no redemption row');
    const readToken = randomBytes(32).toString('base64url');
    psql(`INSERT INTO auth_sessions (token_hash, credential_id, kind, scope, label, expires_at)
      VALUES ('${sha256(readToken)}', 'gifts-check-owner-cred', 'personal', 'read', 'zq42e redemptions read token', NOW() + interval '2 hours')`);
    const heard = [];
    const people = [['owner', w.owner], ['second user', w.two]];
    const sendAs = async (method, path, headers, body, type = 'application/json') => {
      const res = await fetch(`${ORIGIN}${path}`, { method, headers: { 'content-type': type, ...headers }, body: type === 'application/json' ? JSON.stringify(body) : body });
      const text = await res.text();
      heard.push(text);
      let json = null;
      try { json = JSON.parse(text); } catch { /* reported by the status checks */ }
      return { status: res.status, json };
    };
    // The redemptions are on the trips tab; elite progress left the page in P8-42i (its route stays).
    const travelOf = async (token) => {
      const page = await get('/travel/miles?tab=trips', token);
      heard.push(page.text);
      return { status: page.status, html: uncommented(page.text) };
    };
    const sectionText = (html, heading) => {
      const start = html.indexOf(`>${heading}</h2>`);
      const end = html.indexOf('</section>', start);
      return start < 0 || end < 0 ? '' : html.slice(start, end).replace(/<[^>]+>/g, '\n').split('\n').map((t) => t.trim()).filter(Boolean).join('|');
    };
    const occurrences = (html, t) => html.split(t).length - 1;
    const asOwner = { cookie: `b8_session=${w.owner}` };
    const asTwo = { cookie: `b8_session=${w.two}` };
    const patchPath = `/api/v1/loyalty/redemptions/${redemptionId}`;
    const elitePath = `/api/v1/loyalty/elite-targets/${resortId}`;

    // (a) The edit route: 401, 403, the refusals, then a typed price and a one-tap instrument link.
    const anon = await sendAs('PATCH', patchPath, {}, { cashPrice: PRICE });
    check('H19', anon.status === 401, `the redemption route with no credential answered ${anon.status}`);
    const scoped = await sendAs('PATCH', patchPath, { authorization: `Bearer ${readToken}` }, { cashPrice: PRICE });
    check('H19', scoped.status === 403, `the redemption route with a read-scope token answered ${scoped.status}`);
    for (const [what, bad] of [
      ['a source', { cashPrice: PRICE, source: 'typed' }],
      ['an empty body', {}],
      ['three decimals', { cashPrice: `${PRICE}5` }],
      ['one decimal', { cashPrice: PRICE.slice(0, -1) }],
      ['a JSON number', { cashPrice: 22 }],
    ]) {
      const r = await sendAs('PATCH', patchPath, asOwner, bad);
      check('H19', r.status === 400, `the redemption route answered ${r.status} for ${what}`);
    }
    check('H19', psql(`SELECT count(*) FROM loyalty_redemptions WHERE id = ${redemptionId} AND cash_price IS NULL`) === '1', 'a refused request stored a price');
    const typed = await sendAs('PATCH', patchPath, asOwner, { cashPrice: PRICE });
    check('H19', typed.status === 200 && typed.json?.data?.cashPrice === PRICE && typed.json?.data?.cashPriceSource === 'typed', `the typed price answered ${typed.status}`);
    check('H19', psql(`SELECT used_on IS NULL FROM loyalty_instruments WHERE id = ${instrumentId}`) === 't', 'an instrument was marked used without a tap');
    const linked = await sendAs('PATCH', patchPath, asTwo, { instrumentId });
    check('H19', linked.status === 200 && linked.json?.data?.instrumentId === instrumentId, `the link answered ${linked.status}`);
    check('H19', psql(`SELECT used_on = CURRENT_DATE FROM loyalty_instruments WHERE id = ${instrumentId}`) === 't', 'the linked instrument is not used today');

    // (b) The cash-rate read with no key is `disabled` and writes nothing; the confirm stores `screenshot`.
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Array.from({ length: 60 }, (_, i) => (i * 7) % 251)]);
    const shotAnon = await sendAs('POST', `${patchPath}/screenshot`, {}, jpeg, 'image/jpeg');
    check('H19', shotAnon.status === 401, `the cash-rate read with no credential answered ${shotAnon.status}`);
    const shotScoped = await sendAs('POST', `${patchPath}/screenshot`, { authorization: `Bearer ${readToken}` }, jpeg, 'image/jpeg');
    check('H19', shotScoped.status === 403, `the cash-rate read with a read-scope token answered ${shotScoped.status}`);
    const shot = await sendAs('POST', `${patchPath}/screenshot`, asOwner, jpeg, 'image/jpeg');
    check('H19', shot.status === 200 && shot.json?.data?.outcome === 'disabled' && shot.json?.data?.cashPrice === null, `the cash-rate read answered ${shot.status} ${shot.json?.data?.outcome}`);
    check('H19', psql(`SELECT cash_price_source FROM loyalty_redemptions WHERE id = ${redemptionId}`) === 'typed', 'the read changed the stored price');
    const confirmBad = await sendAs('POST', `${patchPath}/screenshot/confirm`, asOwner, { cashPrice: SHOT, source: 'typed' });
    check('H19', confirmBad.status === 400, `the confirm with a source answered ${confirmBad.status}`);
    const confirmed = await sendAs('POST', `${patchPath}/screenshot/confirm`, asTwo, { cashPrice: SHOT });
    check('H19', confirmed.status === 200 && confirmed.json?.data?.cashPrice === SHOT && confirmed.json?.data?.cashPriceSource === 'screenshot', `the confirm answered ${confirmed.status}`);

    // (c) The elite target route: 401, 403, the refusals, then a target the page shows against a dash.
    const eliteAnon = await sendAs('PUT', elitePath, {}, { nights: 20 });
    check('H19', eliteAnon.status === 401, `the elite route with no credential answered ${eliteAnon.status}`);
    const eliteScoped = await sendAs('PUT', elitePath, { authorization: `Bearer ${readToken}` }, { nights: 20 });
    check('H19', eliteScoped.status === 403, `the elite route with a read-scope token answered ${eliteScoped.status}`);
    for (const [what, bad] of [['366', { nights: 366 }], ['zero', { nights: 0 }], ['a string', { nights: '20' }], ['an extra key', { nights: 20, tier: 'x' }]]) {
      const r = await sendAs('PUT', elitePath, asOwner, bad);
      check('H19', r.status === 400, `the elite route answered ${r.status} for ${what}`);
    }
    const missing = await sendAs('PUT', `/api/v1/loyalty/elite-targets/${unknownMembership}`, asOwner, { nights: 20 });
    check('H19', missing.status === 404, `the elite route answered ${missing.status} for an unknown membership`);
    const target = await sendAs('PUT', elitePath, asOwner, { nights: 20 });
    check('H19', target.status === 200 && target.json?.data?.nights === 20 && target.json?.data?.membershipId === resortId, `the elite target answered ${target.status}`);

    // (d) /travel for both people: the heading once, the price exactly as stored, the masked code, no
    // elite line anywhere, and the same section for both.
    const texts = [];
    for (const [who, token] of people) {
      const page = await travelOf(token);
      check('H19', page.status === 200, `/travel answered ${page.status} for the ${who}`);
      check('H19', occurrences(page.html, '>Redemptions</h2>') === 1, `/travel does not show the heading once for the ${who}`);
      check('H19', !hasText(page.html, 'of 20 nights') && !hasText((await get('/travel/miles', token)).text, 'of 20 nights'), `/travel shows an elite line for the ${who}`);
      const red = sectionText(page.html, 'Redemptions');
      check('H19', red.includes(`$${SHOT}`) && red.includes('from a screenshot') && red.includes('••••TAW1'), `/travel lacks the price, its source or the masked code for the ${who}`);
      check('H19', red.includes('Paid with ZQ42E Surface free night') && !red.includes('Showing the newest redemptions only.'), `/travel lacks the linked instrument for the ${who}`);
      texts.push(red);
    }
    check('H19', texts[0] !== '' && texts[0] === texts[1], 'the two users see different section text');

    // (e) No response of the step holds the full code or the member number.
    for (const text of heard) for (const canary of [NUMBER, CODE]) check('H19', !holds(text, canary), 'a response of the step holds a canary');

    // (f) The step's own rows go before its program: the stay first (its redemption goes with it).
    psql(`
      DELETE FROM loyalty_stays WHERE program_id = (SELECT id FROM loyalty_programs WHERE name = 'ZQ42E Surface Resorts');
      DELETE FROM loyalty_instruments WHERE membership_id = ${resortId};
      DELETE FROM loyalty_elite_targets WHERE membership_id = ${resortId};
      DELETE FROM loyalty_memberships WHERE program_id = (SELECT id FROM loyalty_programs WHERE name = 'ZQ42E Surface Resorts');
      DELETE FROM loyalty_programs WHERE name = 'ZQ42E Surface Resorts';
      DELETE FROM household_members WHERE display_name = 'ZQ42E Surface Sleeper';`);
    check('H19', psql(`SELECT count(*) FROM loyalty_redemptions WHERE id = ${redemptionId}`) === '0', 'the step left its redemption behind');
    pass('H19', `both users: the redemption route is 401 with no credential, 403 for a read-scope token, 400 for five refused bodies, 200 for a typed price and a tapped instrument (used today, never before the tap); the cash-rate read is 401, 403, then 200 disabled with nothing written; the confirm refuses a source and stores the screenshot price; the elite route is 401, 403, 400 for four refused bodies, 404 for an unknown membership and 200 for a target; /travel?tab=trips shows the heading once, the price exactly as stored and the linked instrument, the same for both people, and no elite line on any page; ${heard.length} responses hold no full code or member number`);
  }

  current = 'H20';
  {
    // The "Stay charges" section (P8-42e2c): the one new route over real HTTP for both people. One
    // booked stay on a hotel membership whose card is linked; one plausible charge on that card, and
    // one held by an unrevealed gift whose text is a canary. The amount is a fabricated repeated digit
    // built from its parts and must be shown exactly as stored after a dollar sign. Nothing runs the
    // daily pass here, so every link is a person's. The stay's property is exactly `Gift`, the label a
    // held row's text is masked to, so the held row matches the text rule and is kept out only by the
    // gift filter (SPEC.md A2, G3 N1); the good row names the property too.
    const NUMBER = 'ZQ42ESURFACELODGE5R2M';
    const CODE = 'ZQ42ELODGEAB12';
    const HELD = 'ZQ42ESURFACEHELDCANARY';
    const AMOUNT = ['44', '44'].join('.');
    const CARD = 'zq42e_surface_card';
    psql(`
      INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQ42E Surface Lodges', 'hotel', 'points');
      INSERT INTO household_members (display_name) VALUES ('ZQ42E Surface Lodger');
      INSERT INTO accounts (id, name, type) VALUES ('${CARD}', 'ZQ42E Surface Card', 'credit');
      INSERT INTO loyalty_memberships (member_id, program_id, member_number, card_account_id) VALUES
        ((SELECT id FROM household_members WHERE display_name = 'ZQ42E Surface Lodger'), (SELECT id FROM loyalty_programs WHERE name = 'ZQ42E Surface Lodges'), '${NUMBER}', '${CARD}');
      INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, property, state, source, award)
        SELECT m.id, m.program_id, '${CODE}', CURRENT_DATE - 2, CURRENT_DATE, 'Gift', 'booked', 'typed', false
          FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name = 'ZQ42E Surface Lodges';
      INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name) VALUES
        ('zq42e-check-good', '${CARD}', CURRENT_DATE - 1, ${AMOUNT}, 'ZQ42E SURFACE GIFT SHOP', NULL),
        ('zq42e-check-held', '${CARD}', CURRENT_DATE - 1, ${AMOUNT}, 'ZQ42E SURFACE GIFT ${HELD}', '${HELD}');
      INSERT INTO gifts (giver_user_id, recipient_user_id, merchant, window_start, window_end, reveal_date, state)
        VALUES ((SELECT id FROM users WHERE NOT is_owner), (SELECT id FROM users WHERE is_owner), 'ZQ42E SURFACE GIFT',
                CURRENT_DATE - 3, CURRENT_DATE + 3, CURRENT_DATE + 30, 'matched');
      INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied)
        VALUES ((SELECT id FROM transactions WHERE plaid_transaction_id = 'zq42e-check-held'),
                (SELECT id FROM gifts WHERE merchant = 'ZQ42E SURFACE GIFT'), NULL, FALSE);`);
    const stayId = Number(psql(`SELECT id FROM loyalty_stays WHERE confirmation_code = '${CODE}'`));
    const good = Number(psql(`SELECT id FROM transactions WHERE plaid_transaction_id = 'zq42e-check-good'`));
    const held = Number(psql(`SELECT id FROM transactions WHERE plaid_transaction_id = 'zq42e-check-held'`));
    const readToken = randomBytes(32).toString('base64url');
    psql(`INSERT INTO auth_sessions (token_hash, credential_id, kind, scope, label, expires_at)
      VALUES ('${sha256(readToken)}', 'gifts-check-owner-cred', 'personal', 'read', 'zq42e charges read token', NOW() + interval '2 hours')`);
    const heard = [];
    const people = [['owner', w.owner], ['second user', w.two]];
    const sendAs = async (path, headers, body) => {
      const res = await fetch(`${ORIGIN}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
      const text = await res.text();
      heard.push(text);
      let json = null;
      try { json = JSON.parse(text); } catch { /* reported by the status checks */ }
      return { status: res.status, text, json };
    };
    const sectionText = (html, heading) => {
      const start = html.indexOf(`>${heading}</h2>`);
      const end = html.indexOf('</section>', start);
      return start < 0 || end < 0 ? '' : html.slice(start, end).replace(/<[^>]+>/g, '\n').split('\n').map((t) => t.trim()).filter(Boolean).join('|');
    };
    const occurrences = (html, t) => html.split(t).length - 1;
    const asOwner = { cookie: `b8_session=${w.owner}` };
    const asTwo = { cookie: `b8_session=${w.two}` };
    const path = `/api/v1/loyalty/stays/${stayId}/charge`;
    const shown = '$' + AMOUNT;

    // (a) 401, 403, malformed bodies, an unknown stay.
    const anon = await sendAs(path, {}, { action: 'confirm', transactionId: good });
    check('H20', anon.status === 401, `the charge route with no credential answered ${anon.status}`);
    const scoped = await sendAs(path, { authorization: `Bearer ${readToken}` }, { action: 'confirm', transactionId: good });
    check('H20', scoped.status === 403, `the charge route with a read-scope token answered ${scoped.status}`);
    for (const [what, bad] of [['an unknown action', { action: 'pick', transactionId: good }], ['no id', { action: 'confirm' }],
      ['a string id', { action: 'confirm', transactionId: String(good) }], ['unlink with an id', { action: 'unlink', transactionId: good }]]) {
      const r = await sendAs(path, asOwner, bad);
      check('H20', r.status === 400, `the charge route answered ${r.status} for ${what}`);
    }
    const unknownStay = await sendAs(`/api/v1/loyalty/stays/${2 ** 30}/charge`, asOwner, { action: 'unlink' });
    check('H20', unknownStay.status === 404, `the charge route answered ${unknownStay.status} for an unknown stay`);

    // (b) The held row and a missing row are refused with one body; nothing was linked.
    const heldTry = await sendAs(path, asTwo, { action: 'confirm', transactionId: held });
    const missingTry = await sendAs(path, asTwo, { action: 'confirm', transactionId: 2 ** 30 });
    check('H20', heldTry.status === 400 && heldTry.text === missingTry.text, 'a held charge is refused differently from a missing one');
    check('H20', psql(`SELECT count(*) FROM loyalty_stay_charges WHERE stay_id = ${stayId}`) === '0', 'a refused confirm linked a charge');

    // (c) /travel for both people: the heading once, the one offer as stored, the same text for both.
    const texts = [];
    for (const [who, token] of people) {
      const page = await get('/travel/miles?tab=trips', token);
      heard.push(page.text);
      const html = uncommented(page.text);
      check('H20', page.status === 200, `/travel answered ${page.status} for the ${who}`);
      check('H20', occurrences(html, '>Stay charges</h2>') === 1, `/travel does not show the heading once for the ${who}`);
      const sec = sectionText(html, 'Stay charges');
      check('H20', sec.includes(shown) && sec.includes('ZQ42E Surface Card') && sec.includes('••••AB12') && sec.includes('On the linked card'), `/travel lacks the offer for the ${who}`);
      check('H20', occurrences(sec, 'Not this one') === 1, `/travel offers the held charge for the ${who}`);
      texts.push(sec);
    }
    check('H20', texts[0] !== '' && texts[0] === texts[1], 'the two users see different section text');

    // (d) A confirm by one person, an unlink by the other, and the pair is then refused.
    const confirmed = await sendAs(path, asOwner, { action: 'confirm', transactionId: good });
    check('H20', confirmed.status === 200 && confirmed.json?.data?.charge?.match === 'matched' && confirmed.json?.data?.charge?.source === 'confirmed'
      && confirmed.json?.data?.charge?.charge?.amount === AMOUNT, `the confirm answered ${confirmed.status}`);
    const matchedPage = sectionText(uncommented((await get('/travel/miles?tab=trips', w.two)).text), 'Stay charges');
    check('H20', matchedPage.includes('Matched by you') && matchedPage.includes(shown), '/travel does not show the confirmed link');
    const unlinked = await sendAs(path, asTwo, { action: 'unlink' });
    check('H20', unlinked.status === 200 && unlinked.json?.data?.charge === null, `the unlink answered ${unlinked.status}`);
    const again = await sendAs(path, asOwner, { action: 'confirm', transactionId: good });
    check('H20', again.status === 400 && again.text === missingTry.text, 'an unlinked pair was confirmable again');

    // (e) No response of the step holds the full code, the member number or the held row's text.
    for (const text of heard) for (const canary of [NUMBER, CODE, HELD]) check('H20', !holds(text, canary), 'a response of the step holds a canary');

    // (f) The step's own rows, the stay first (its link and rejection go with it).
    psql(`
      DELETE FROM loyalty_stays WHERE program_id = (SELECT id FROM loyalty_programs WHERE name = 'ZQ42E Surface Lodges');
      DELETE FROM gift_transactions WHERE gift_id = (SELECT id FROM gifts WHERE merchant = 'ZQ42E SURFACE GIFT');
      DELETE FROM gifts WHERE merchant = 'ZQ42E SURFACE GIFT';
      DELETE FROM transactions WHERE account_id = '${CARD}';
      DELETE FROM loyalty_memberships WHERE program_id = (SELECT id FROM loyalty_programs WHERE name = 'ZQ42E Surface Lodges');
      DELETE FROM accounts WHERE id = '${CARD}';
      DELETE FROM loyalty_programs WHERE name = 'ZQ42E Surface Lodges';
      DELETE FROM household_members WHERE display_name = 'ZQ42E Surface Lodger';`);
    check('H20', psql(`SELECT count(*) FROM loyalty_stay_charge_rejections WHERE stay_id = ${stayId}`) === '0', 'the step left its rejection behind');
    pass('H20', `both users: the charge route is 401 with no credential, 403 for a read-scope token, 400 for four malformed bodies and 404 for an unknown stay; a held charge and a missing one get one refusal body; /travel shows "Stay charges" once with the one offer as stored, the same for both people; a confirm, an unlink by the other person, and the pair refused afterwards; ${heard.length} responses hold no full code, member number or held text`);
  }

  current = 'H21';
  {
    // The "Point transfers" section (P8-42f): both new routes over real HTTP for both people. One
    // household member holds a card-currency membership and an airline membership; a typed departure
    // is created by one person, shown on /travel to both, and dismissed by the other. The amount is a
    // fabricated repeated digit and must be shown exactly as stored, with no sign before it.
    const NUMBER_A = 'ZQ42FSURFACEBANK7Q2M';
    const NUMBER_B = 'ZQ42FSURFACEAIR4K9P';
    const AMOUNT = '4'.repeat(2);
    psql(`
      INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQ42F Surface Bank Points', 'card_currency', 'points'), ('ZQ42F Surface Air', 'airline', 'miles');
      INSERT INTO household_members (display_name) VALUES ('ZQ42F Surface Mover');
      INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES
        ((SELECT id FROM household_members WHERE display_name = 'ZQ42F Surface Mover'), (SELECT id FROM loyalty_programs WHERE name = 'ZQ42F Surface Bank Points'), '${NUMBER_A}'),
        ((SELECT id FROM household_members WHERE display_name = 'ZQ42F Surface Mover'), (SELECT id FROM loyalty_programs WHERE name = 'ZQ42F Surface Air'), '${NUMBER_B}');`);
    const fromId = Number(psql(`SELECT m.id FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name = 'ZQ42F Surface Bank Points'`));
    const toId = Number(psql(`SELECT m.id FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name = 'ZQ42F Surface Air'`));
    const sentOn = psql(`SELECT (CURRENT_DATE - 2)::text`);
    const readToken = randomBytes(32).toString('base64url');
    psql(`INSERT INTO auth_sessions (token_hash, credential_id, kind, scope, label, expires_at)
      VALUES ('${sha256(readToken)}', 'gifts-check-owner-cred', 'personal', 'read', 'zq42f transfers read token', NOW() + interval '2 hours')`);
    const heard = [];
    const sendAs = async (path, headers, body) => {
      const res = await fetch(`${ORIGIN}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
      const text = await res.text();
      heard.push(text);
      let json = null;
      try { json = JSON.parse(text); } catch { /* reported by the status checks */ }
      return { status: res.status, text, json };
    };
    const asOwner = { cookie: `b8_session=${w.owner}` };
    const asTwo = { cookie: `b8_session=${w.two}` };
    const create = { fromMembershipId: fromId, toMembershipId: toId, amountOut: AMOUNT, initiatedOn: sentOn };

    // (a) 401, 403, malformed bodies, an unknown transfer.
    const anon = await sendAs('/api/v1/loyalty/transfers', {}, create);
    check('H21', anon.status === 401, `the transfer route with no credential answered ${anon.status}`);
    const scoped = await sendAs('/api/v1/loyalty/transfers', { authorization: `Bearer ${readToken}` }, create);
    check('H21', scoped.status === 403, `the transfer route with a read-scope token answered ${scoped.status}`);
    for (const [what, bad] of [['an amount as a number', { ...create, amountOut: Number(AMOUNT) }], ['an extra key', { ...create, source: 'typed' }],
      ['half a credit', { ...create, amountIn: AMOUNT }]]) {
      const r = await sendAs('/api/v1/loyalty/transfers', asOwner, bad);
      check('H21', r.status === 400, `the transfer route answered ${r.status} for ${what}`);
    }
    const unknown = await sendAs(`/api/v1/loyalty/transfers/${2 ** 30}`, asOwner, { action: 'dismiss' });
    check('H21', unknown.status === 404, `the action route answered ${unknown.status} for an unknown transfer`);

    // (b) A typed departure, shown to both people as an open transfer with the stored amount.
    const created = await sendAs('/api/v1/loyalty/transfers', asOwner, create);
    check('H21', created.status === 201 && created.json?.data?.transfer?.state === 'open' && created.json?.data?.transfer?.from?.amount === AMOUNT,
      `the typed create answered ${created.status}`);
    const id = created.json?.data?.transfer?.id;
    const again = await sendAs('/api/v1/loyalty/transfers', asTwo, create);
    check('H21', again.status === 400, `a duplicate typed create answered ${again.status}`);
    for (const token of [w.owner, w.two]) {
      const page = await get('/travel/miles?tab=trips', token);
      heard.push(page.text);
      const html = uncommented(page.text);
      check('H21', html.split('>Point transfers</h2>').length - 1 === 1, '/travel does not show the heading once');
      // The dollar test reads the markup outside <script> elements: the inlined flight data names its
      // own chunks with a dollar sign before a sequence number, and since the P8-42i tabs one of those
      // ids is the dollar sign followed by this amount's digits, which is not an amount anyone sees.
      const markup = html.replace(/<script[\s\S]*?<\/script>/g, '');
      check('H21', html.includes('Departure seen, credit not seen yet') && html.includes(`>${AMOUNT}<`) && !markup.includes('$' + AMOUNT), '/travel lacks the open transfer as stored');
    }

    // (c) The other person dismisses it; it is gone from the page and a second dismiss is 404.
    const dismissed = await sendAs(`/api/v1/loyalty/transfers/${id}`, asTwo, { action: 'dismiss' });
    check('H21', dismissed.status === 200 && dismissed.json?.data?.transfer === null, `the dismiss answered ${dismissed.status}`);
    const twice = await sendAs(`/api/v1/loyalty/transfers/${id}`, asOwner, { action: 'dismiss' });
    check('H21', twice.status === 404, `a second dismiss answered ${twice.status}`);

    // (d) No response holds a member number; then the step's own rows, transfers first.
    for (const text of heard) for (const canary of [NUMBER_A, NUMBER_B]) check('H21', !holds(text, canary), 'a response of the step holds a member number');
    psql(`
      DELETE FROM loyalty_transfers WHERE out_program_id IN (SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42F Surface%')
         OR in_program_id IN (SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42F Surface%');
      DELETE FROM loyalty_memberships WHERE program_id IN (SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42F Surface%');
      DELETE FROM loyalty_programs WHERE name LIKE 'ZQ42F Surface%';
      DELETE FROM household_members WHERE display_name = 'ZQ42F Surface Mover';`);
    pass('H21', `both users: the transfer routes are 401 with no credential, 403 for a read-scope token, 400 for three malformed bodies and 404 for an unknown transfer; a typed departure is 201 and open, a duplicate is refused, /travel shows "Point transfers" once with the amount as stored for both people, the other person dismisses it and a second dismiss is 404; ${heard.length} responses hold no member number`);
  }

  current = 'H22';
  {
    // The expiry watch (P8-42g; on the Balances table's rows since P8-42i): the rule route over real
    // HTTP for both people. One household member holds a hotel membership with a certificate expiring
    // in ten days; one person types an inactivity rule, both see it in the row's expansion on /travel
    // with the finding's phrase on the row, and the other clears it. No balance is involved.
    const NUMBER = 'ZQ42GSURFACEHOTEL5R8T';
    psql(`
      INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQ42G Surface Hotels', 'hotel', 'points');
      INSERT INTO household_members (display_name) VALUES ('ZQ42G Surface Sleeper');
      INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES
        ((SELECT id FROM household_members WHERE display_name = 'ZQ42G Surface Sleeper'), (SELECT id FROM loyalty_programs WHERE name = 'ZQ42G Surface Hotels'), '${NUMBER}');
      INSERT INTO loyalty_instruments (membership_id, kind, description, expires_on, source) VALUES
        ((SELECT m.id FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name = 'ZQ42G Surface Hotels'), 'free_night', 'ZQ42G surface night', CURRENT_DATE + 10, 'typed');`);
    const programId = Number(psql(`SELECT id FROM loyalty_programs WHERE name = 'ZQ42G Surface Hotels'`));
    const readToken = randomBytes(32).toString('base64url');
    psql(`INSERT INTO auth_sessions (token_hash, credential_id, kind, scope, label, expires_at)
      VALUES ('${sha256(readToken)}', 'gifts-check-owner-cred', 'personal', 'read', 'zq42g rule read token', NOW() + interval '2 hours')`);
    const heard = [];
    const sendAs = async (path, headers, body) => {
      const res = await fetch(`${ORIGIN}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
      const text = await res.text();
      heard.push(text);
      let json = null;
      try { json = JSON.parse(text); } catch { /* reported by the status checks */ }
      return { status: res.status, text, json };
    };
    const asOwner = { cookie: `b8_session=${w.owner}` };
    const asTwo = { cookie: `b8_session=${w.two}` };
    const path = `/api/v1/loyalty/programs/${programId}/inactivity`;

    // (a) 401, 403, malformed bodies, an unknown program.
    const anon = await sendAs(path, {}, { months: 24 });
    check('H22', anon.status === 401, `the rule route with no credential answered ${anon.status}`);
    const scoped = await sendAs(path, { authorization: `Bearer ${readToken}` }, { months: 24 });
    check('H22', scoped.status === 403, `the rule route with a read-scope token answered ${scoped.status}`);
    for (const [what, bad] of [['no months', {}], ['a fraction', { months: 1.5 }], ['an extra key', { months: 24, unit: 'months' }]]) {
      const r = await sendAs(path, asOwner, bad);
      check('H22', r.status === 400, `the rule route answered ${r.status} for ${what}`);
    }
    const unknown = await sendAs(`/api/v1/loyalty/programs/${2 ** 30}/inactivity`, asOwner, { months: 24 });
    check('H22', unknown.status === 404, `the rule route answered ${unknown.status} for an unknown program`);

    // (b) A typed rule, shown to both people with the instrument's finding.
    const set = await sendAs(path, asOwner, { months: 24 });
    check('H22', set.status === 200 && set.json?.data?.rule?.months === 24, `the rule set answered ${set.status}`);
    for (const token of [w.owner, w.two]) {
      const page = await get('/travel/miles', token);
      heard.push(page.text);
      const html = uncommented(page.text);
      check('H22', !html.includes('Expiry watch'), '/travel still shows the old section heading');
      check('H22', /data-attention="expiry"[^>]*>a certificate or credit expires in 10 days</.test(html), '/travel lacks the instrument finding on its row');
      // P8-42i12 narrowed this line: the rule and its form were drawn only in the row's expandable section,
      // which the owner removed. The route still stores the rule (checked above and below); the page now
      // shows neither the typed months nor a rule control.
      check('H22', !html.includes('24 months without activity') && !html.includes('Months without activity'), '/travel still shows the inactivity rule');
    }

    // (c) The other person clears it; a second clear is still 200.
    const cleared = await sendAs(path, asTwo, { months: null });
    check('H22', cleared.status === 200 && cleared.json?.data?.rule?.months === null, `the clear answered ${cleared.status}`);
    const twice = await sendAs(path, asOwner, { months: null });
    check('H22', twice.status === 200, `a second clear answered ${twice.status}`);

    // (d) No response holds the member number; then the step's own rows.
    for (const text of heard) check('H22', !holds(text, NUMBER), 'a response of the step holds a member number');
    psql(`
      DELETE FROM loyalty_instruments WHERE membership_id IN (SELECT m.id FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name LIKE 'ZQ42G Surface%');
      DELETE FROM loyalty_memberships WHERE program_id IN (SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42G Surface%');
      DELETE FROM loyalty_programs WHERE name LIKE 'ZQ42G Surface%';
      DELETE FROM household_members WHERE display_name = 'ZQ42G Surface Sleeper';`);
    pass('H22', `both users: the rule route is 401 with no credential, 403 for a read-scope token, 400 for three malformed bodies and 404 for an unknown program; a typed rule is 200, /travel shows the instrument's phrase on its row and no rule text or rule control for both people, with no section heading, the other person clears it and a second clear is 200; ${heard.length} responses hold no member number`);
  }

  current = 'H23';
  {
    // Deleting a membership (P8-42i14): the DELETE route over real HTTP. One household member holds two
    // hotel memberships' worth of rows: one with two readings and a certificate, which the owner
    // deletes, and one with a typed stay, which refuses. Both people see the row and its delete dialog
    // before, and only the refused one after. No balance or name leaves in an error body.
    const NUMBER_GONE = 'ZQ42I14SURFACEGONE7Q';
    const NUMBER_KEPT = 'ZQ42I14SURFACEKEPT7Q';
    psql(`
      INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQ42I14 Surface Inns', 'hotel', 'points'), ('ZQ42I14 Surface Lodges', 'hotel', 'points');
      INSERT INTO household_members (display_name) VALUES ('ZQ42I14 Surface Guest');
      INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES
        ((SELECT id FROM household_members WHERE display_name = 'ZQ42I14 Surface Guest'), (SELECT id FROM loyalty_programs WHERE name = 'ZQ42I14 Surface Inns'), '${NUMBER_GONE}'),
        ((SELECT id FROM household_members WHERE display_name = 'ZQ42I14 Surface Guest'), (SELECT id FROM loyalty_programs WHERE name = 'ZQ42I14 Surface Lodges'), '${NUMBER_KEPT}');`);
    const gone = Number(psql(`SELECT m.id FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name = 'ZQ42I14 Surface Inns'`));
    const kept = Number(psql(`SELECT m.id FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name = 'ZQ42I14 Surface Lodges'`));
    psql(`
      INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source) VALUES (${gone}, CURRENT_DATE - 5, 4, 'points', 'typed'), (${gone}, CURRENT_DATE - 1, 44, 'points', 'typed');
      INSERT INTO loyalty_instruments (membership_id, kind, description, source) VALUES (${gone}, 'free_night', 'ZQ42I14 surface night', 'typed');
      INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source) VALUES (${kept}, CURRENT_DATE - 1, 4, 'points', 'typed');
      INSERT INTO loyalty_stays (membership_id, program_id, confirmation_code, check_in, check_out, state, source)
        VALUES (${kept}, (SELECT id FROM loyalty_programs WHERE name = 'ZQ42I14 Surface Lodges'), 'ZQSURFACEFOURTEEN', CURRENT_DATE - 3, CURRENT_DATE - 1, 'booked', 'typed');`);
    const readToken = randomBytes(32).toString('base64url');
    psql(`INSERT INTO auth_sessions (token_hash, credential_id, kind, scope, label, expires_at)
      VALUES ('${sha256(readToken)}', 'gifts-check-owner-cred', 'personal', 'read', 'zq42i14 delete read token', NOW() + interval '2 hours')`);
    const heard = [];
    const deleteAs = async (path, headers) => {
      const res = await fetch(`${ORIGIN}${path}`, { method: 'DELETE', headers });
      const text = await res.text();
      heard.push(text);
      let json = null;
      try { json = JSON.parse(text); } catch { /* 204 has no body; refusals are reported by the status checks */ }
      return { status: res.status, text, json };
    };
    const asOwner = { cookie: `b8_session=${w.owner}` };
    const rowsOf = (id) => (psql(`SELECT (SELECT count(*) FROM loyalty_memberships WHERE id = ${id}) || ',' || (SELECT count(*) FROM loyalty_observations WHERE membership_id = ${id}) || ',' || (SELECT count(*) FROM loyalty_instruments WHERE membership_id = ${id})`));

    // (a) Both people see each row's trash icon and its closed dialog.
    for (const token of [w.owner, w.two]) {
      const page = await get('/travel/miles', token);
      heard.push(page.text);
      for (const id of [gone, kept]) {
        check('H23', page.text.includes(`data-delete-membership="${id}"`) && page.text.includes(`data-delete-dialog="${id}"`), `/travel lacks the delete control of membership ${id}`);
      }
    }

    // (b) 401, 403, a malformed id, an unknown one: nothing changes.
    const path = `/api/v1/loyalty/memberships/${gone}`;
    const anon = await deleteAs(path, {});
    check('H23', anon.status === 401, `the delete with no credential answered ${anon.status}`);
    const scoped = await deleteAs(path, { authorization: `Bearer ${readToken}` });
    check('H23', scoped.status === 403 && scoped.json?.error?.code === 'INSUFFICIENT_SCOPE', `the delete with a read-scope token answered ${scoped.status}`);
    const malformed = await deleteAs('/api/v1/loyalty/memberships/abc', asOwner);
    check('H23', malformed.status === 400, `the delete of a malformed id answered ${malformed.status}`);
    const unknown = await deleteAs(`/api/v1/loyalty/memberships/${2 ** 30}`, asOwner);
    check('H23', unknown.status === 404, `the delete of an unknown id answered ${unknown.status}`);
    check('H23', rowsOf(gone) === '1,2,1', `a refused delete changed the rows (${rowsOf(gone)})`);

    // (c) The membership with a stay refuses, with nothing deleted; the other one goes.
    const refused = await deleteAs(`/api/v1/loyalty/memberships/${kept}`, asOwner);
    check('H23', refused.status === 409 && refused.json?.error?.code === 'MEMBERSHIP_IN_USE', `the delete of a membership with a stay answered ${refused.status}`);
    check('H23', rowsOf(kept) === '1,1,0', `the refused delete changed the rows (${rowsOf(kept)})`);
    const done = await deleteAs(path, asOwner);
    check('H23', done.status === 204 && done.text === '', `the delete answered ${done.status}`);
    check('H23', rowsOf(gone) === '0,0,0', `the delete left rows behind (${rowsOf(gone)})`);
    const twice = await deleteAs(path, asOwner);
    check('H23', twice.status === 404, `a second delete answered ${twice.status}`);

    // (d) Both people: the deleted row and its dialog are gone, the refused one is still there.
    for (const token of [w.owner, w.two]) {
      const page = await get('/travel/miles', token);
      heard.push(page.text);
      check('H23', !page.text.includes(`data-membership-id="${gone}"`) && !page.text.includes(`data-delete-dialog="${gone}"`), '/travel still shows the deleted membership');
      check('H23', page.text.includes(`data-membership-id="${kept}"`), '/travel lost the membership whose delete was refused');
    }

    // (e) No response holds a member number; then the step's own rows.
    for (const text of heard) for (const canary of [NUMBER_GONE, NUMBER_KEPT]) check('H23', !holds(text, canary), 'a response of the step holds a member number');
    psql(`
      DELETE FROM loyalty_stays WHERE program_id IN (SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42I14 Surface%');
      DELETE FROM loyalty_observations WHERE membership_id IN (SELECT m.id FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name LIKE 'ZQ42I14 Surface%');
      DELETE FROM loyalty_memberships WHERE program_id IN (SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42I14 Surface%');
      DELETE FROM loyalty_programs WHERE name LIKE 'ZQ42I14 Surface%';
      DELETE FROM household_members WHERE display_name = 'ZQ42I14 Surface Guest';`);
    pass('H23', `both users: the delete route is 401 with no credential, 403 for a read-scope token, 400 for a malformed id and 404 for an unknown one, with nothing changed; a membership with a stay is 409 MEMBERSHIP_IN_USE and keeps its rows; one with two readings and a certificate is 204 and its rows are gone; a second delete is 404; /travel drops that row and its dialog for both people and keeps the refused one; ${heard.length} responses hold no member number`);
  }

  // ── H24 ── (UX2) The giver's mark on /transactions, over real HTTP for the giver, the recipient, a
  // third viewer and nobody. Seeded here with this step's own fabricated rows: a fresh recipient
  // "ZQ24RECIP" with a credential, a live session and a revoked one; its own account; a held row whose
  // every text field carries `ZQ24ROW`; an ordinary row `ZQ24PLAIN`; and a gift from the second user
  // ("Test User Two", the GIVER here) to that recipient, revealed thirty days on. "Owner" is the third
  // viewer, neither giver nor recipient. Every date is Postgres's.
  //
  // THE SIDEBAR DRAWS A GIFT ICON TOO (the Gifts nav entry), so `lucide-gift` alone is no mark. A mark
  // is an `svg` tag naming `lucide-gift` AND carrying `aria-label="Hidden from`; the nav icon is
  // counted separately and must be the same for every viewer.
  //
  // THE DUMP. With `GIFTS_CHECK_DUMP_DIR` set, the bodies of the requests below are also written to that
  // directory before any assertion, so the same script run at the pre-change commit and on the working
  // tree yields two directories to `diff -r`. Unset, nothing is written and the requests are the same.
  current = 'H24';
  {
    const ROW = 'ZQ24ROW';
    const PLAIN24 = 'ZQ24PLAIN';
    const RECIP = 'ZQ24RECIP';
    const recipToken = randomBytes(32).toString('hex');
    const revokedToken = randomBytes(32).toString('hex');
    const ids24 = psql(`
      INSERT INTO users (display_name) VALUES ('${RECIP}');
      INSERT INTO webauthn_credentials (credential_id, public_key, sign_count, enrolled_via, user_id)
        VALUES ('gifts-check-zq24-cred', '\\x24'::bytea, 0, 'authenticated', (SELECT id FROM users WHERE display_name = '${RECIP}'));
      INSERT INTO auth_sessions (token_hash, credential_id, expires_at) VALUES
        ('${sha256(recipToken)}', 'gifts-check-zq24-cred', NOW() + interval '2 hours');
      INSERT INTO auth_sessions (token_hash, credential_id, expires_at, revoked_at) VALUES
        ('${sha256(revokedToken)}', 'gifts-check-zq24-cred', NOW() + interval '2 hours', NOW());
      INSERT INTO accounts (id, name, type, access_token, cursor) VALUES
        ('zq24_check_card', 'ZQ24 Card', 'credit', 'zq24-check-token', 'zq24-check-cursor');
      INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, plaid_category,
          mapped_category, rule_applied, location_city, location_region, note)
        VALUES
        ('zq24-check-held', 'zq24_check_card', CURRENT_DATE, 3, '${ROW} POS', '${ROW} Goods', '${ROW}_PRIMARY',
          'Fabricated Gift Shelf', FALSE, '${ROW}City', '${ROW}Region', '${ROW} note'),
        ('zq24-check-plain', 'zq24_check_card', CURRENT_DATE, 4, '${PLAIN24} POS', '${PLAIN24} Goods', NULL,
          NULL, FALSE, NULL, NULL, NULL);
      INSERT INTO gifts (giver_user_id, recipient_user_id, merchant, window_start, window_end, reveal_date, state)
        VALUES ((SELECT id FROM users WHERE display_name = 'Test User Two'), (SELECT id FROM users WHERE display_name = '${RECIP}'),
                '${ROW}', CURRENT_DATE - 3, CURRENT_DATE + 3, CURRENT_DATE + 30, 'matched');
      INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied)
        VALUES ((SELECT id FROM transactions WHERE plaid_transaction_id = 'zq24-check-held'),
                (SELECT id FROM gifts WHERE merchant = '${ROW}'), NULL, FALSE);
      SELECT (SELECT id FROM gifts WHERE merchant = '${ROW}') || ',' || (SELECT id FROM transactions WHERE plaid_transaction_id = 'zq24-check-held');`);
    const [gift24, held24] = ids24.split('\n').pop().split(',').map(Number);
    const reveal30 = psql('SELECT (CURRENT_DATE + 30)::text');
    const markText = (d) => `Hidden from ${RECIP} until ${d}`;
    const setReveal = (expr) => psql(`UPDATE gifts SET reveal_date = ${expr} WHERE id = ${gift24}`);
    const svgTags = (text) => text.match(/<svg[^>]*>/g) ?? [];
    const marks = (text) => svgTags(text).filter((t) => t.includes('lucide-gift') && t.includes('aria-label="Hidden from'));
    const navGifts = (text) => svgTags(text).filter((t) => t.includes('lucide-gift') && !t.includes('aria-label="Hidden from')).length;
    /** The flight row object for `id`: from its `"id":<id>,` to the next row's id. */
    const flightRow = (text, id) => {
      const at = text.indexOf(`{"id":${id},`);
      if (at < 0) return '';
      const next = text.indexOf('{"id":', at + 1);
      return text.slice(at, next < 0 ? undefined : next);
    };
    const heldByTwo = () => Number(psql(`
      SELECT count(*) FROM gift_transactions gt JOIN gifts g ON g.id = gt.gift_id
        JOIN transactions t ON t.id = gt.transaction_id JOIN accounts a ON a.id = t.account_id
       WHERE g.reveal_date > CURRENT_DATE AND a.track_transactions
         AND g.giver_user_id = (SELECT id FROM users WHERE display_name = 'Test User Two')`));

    // (1)–(5) Every view, fetched before anything is asserted, so a dump is complete even at a commit
    // where the giver's assertions cannot pass.
    const views = {
      giver: await get('/transactions', w.two),
      giverRsc: await get('/transactions', w.two, { RSC: '1' }),
      recipient: await get('/transactions', recipToken),
      recipientRsc: await get('/transactions', recipToken, { RSC: '1' }),
      third: await get('/transactions', w.owner),
      thirdRsc: await get('/transactions', w.owner, { RSC: '1' }),
      anonymous: await get('/transactions', ''),
      revoked: await get('/transactions', revokedToken),
    };
    const dumpDir = process.env.GIFTS_CHECK_DUMP_DIR;
    if (dumpDir) {
      mkdirSync(dumpDir, { recursive: true });
      for (const [name, r] of Object.entries(views)) writeFileSync(join(dumpDir, `${name}.${name.endsWith('Rsc') ? 'rsc' : 'html'}`), `${r.status}\n${r.text}`);
    }
    for (const [name, r] of Object.entries(views)) check('H24', r.status === 200, `/transactions as ${name} answered ${r.status}`);

    // (2) The giver: the row in full, one mark, named and titled, on that row only; the flight carries
    // the hold's two facts for the giver.
    const g = views.giver.text;
    check('H24', holds(g, `${ROW} Goods`) && holds(g, `${PLAIN24} Goods`), 'the giver\'s page lacks the held or the plain row');
    check('H24', g.split(`aria-label="${markText(reveal30)}"`).length - 1 === 1, `the giver's page has ${g.split(`aria-label="${markText(reveal30)}"`).length - 1} aria-labels for the mark`);
    check('H24', g.split(`<title>${markText(reveal30)}</title>`).length - 1 === 1, 'the giver\'s page lacks exactly one title for the mark');
    const rowsOfPage = g.split('<tr').slice(1);
    const heldRowHtml = rowsOfPage.find((r) => r.includes(`${ROW} Goods`)) ?? '';
    const plainRowHtml = rowsOfPage.find((r) => r.includes(`${PLAIN24} Goods`)) ?? '';
    check('H24', marks(heldRowHtml).length === 1 && marks(plainRowHtml).length === 0, 'the mark is not on the held row alone');
    check('H24', heldRowHtml.includes('Fabricated Gift Shelf'), 'the giver\'s held row lost its category');
    const expectedMarks = heldByTwo();
    check('H24', marks(g).length === expectedMarks, `the giver's page has ${marks(g).length} marks for ${expectedMarks} held rows the giver gave`);
    const giverFlightRow = flightRow(views.giverRsc.text, held24);
    check('H24', giverFlightRow.includes(`"gift_hold":`) && giverFlightRow.includes(`"recipient":"${RECIP}"`) && giverFlightRow.includes(`"reveal":"${reveal30}"`),
      'the giver\'s flight row lacks the hold');
    check('H24', views.giverRsc.text.split('"gift_hold":').length - 1 === expectedMarks, 'the giver\'s flight carries a hold on a row the giver did not give');

    // (3), (4) The recipient and the third viewer: the row masked, and nothing of the mark at all.
    const forbidden = ['Hidden from', reveal30, 'data-gift', 'data-hold', 'data-mark', 'gift_hold', ROW];
    const nav = navGifts(views.third.text);
    for (const [who, html, rsc] of [['recipient', views.recipient.text, views.recipientRsc.text], ['third viewer', views.third.text, views.thirdRsc.text]]) {
      for (const [kind, text] of [['HTML', html], ['flight', rsc]]) {
        for (const t of forbidden) check('H24', !holds(text, t) && !holds(text, encodeURIComponent(t)), `the ${who}'s ${kind} holds "${t}"`);
        check('H24', holds(text, PLAIN24), `the ${who}'s ${kind} lacks the plain row`);
        check('H24', marks(text).length === 0, `the ${who}'s ${kind} has a mark`);
      }
      check('H24', navGifts(html) === nav, `the ${who}'s page draws ${navGifts(html)} other gift icons, the third viewer ${nav}`);
      // The masked row's `name` IS the label and its merchant is null (`TRANSACTION_COLUMN_MASK`).
      check('H24', flightRow(rsc, held24).includes('"name":"Gift","merchant_name":null'), `the ${who}'s flight row is not the masked Gift row`);
      check('H24', !/(aria-label|title)="[^"]*ZQ24RECIP/i.test(html) && !/<title>[^<]*ZQ24RECIP/i.test(html), `the ${who}'s page names the recipient in a tooltip`);
    }
    check('H24', navGifts(g) === nav, 'the giver\'s page draws a different number of other gift icons');
    for (const text of [views.third.text, views.thirdRsc.text]) check('H24', !holds(text, RECIP), 'the third viewer\'s response holds the recipient\'s name');

    // (5) Nobody, and a revoked session: refused as before, with none of the tokens.
    for (const [who, r] of [['no cookie', views.anonymous], ['a revoked session', views.revoked]]) {
      check('H24', holds(r.text, 'Sign in') || holds(r.text, 'passkey') || !holds(r.text, PLAIN24), `${who} was shown the ledger`);
      for (const t of [...forbidden, RECIP, PLAIN24]) check('H24', !holds(r.text, t), `${who} holds "${t}"`);
    }

    // (6), (7) The reveal boundary on Postgres's calendar. The link row stays throughout.
    const boundary = [];
    for (const [expr, held] of [['CURRENT_DATE + 1', true], ['CURRENT_DATE', false], ['CURRENT_DATE - 1', false], ['CURRENT_DATE + 30', true]]) {
      setReveal(expr);
      const d = psql(`SELECT (${expr})::text`);
      const gv = (await get('/transactions', w.two)).text;
      const rv = (await get('/transactions', recipToken)).text;
      check('H24', psql(`SELECT count(*) FROM gift_transactions WHERE gift_id = ${gift24}`) === '1', 'the link row went away');
      check('H24', (gv.split(`aria-label="${markText(d)}"`).length - 1) === (held ? 1 : 0), `reveal ${expr}: the giver's mark is ${held ? 'missing' : 'still shown'}`);
      check('H24', holds(gv, `${ROW} Goods`), `reveal ${expr}: the giver lost the row`);
      check('H24', holds(rv, ROW) === !held && marks(rv).length === 0 && !holds(rv, 'Hidden from'), `reveal ${expr}: the recipient's view is wrong`);
      boundary.push(`${expr.replace('CURRENT_DATE', 'today').replace(/ /g, '')} ${held ? 'marked' : 'unmarked'}`);
    }

    // (8) Counts equal for all three viewers; a search for the canary finds the row for the giver only.
    const blocks = [w.two, recipToken, w.owner].map(async (t) => resultBlock((await get('/transactions', t)).text).count);
    const [cg, cr, ct] = await Promise.all(blocks);
    check('H24', cg !== null && cg === cr && cr === ct, `unfiltered counts giver=${cg} recipient=${cr} third=${ct}`);
    const nothing = resultBlock((await get('/transactions?search=zq24nothingmatchesthis', recipToken)).text);
    check('H24', resultBlock((await get(`/transactions?search=${ROW}`, w.two)).text).count === '1', 'the giver\'s search did not find the row');
    for (const t of [recipToken, w.owner]) {
      const b = resultBlock((await get(`/transactions?search=${ROW}`, t)).text);
      check('H24', JSON.stringify(b) === JSON.stringify(nothing), `a non-giver's search found ${JSON.stringify(b)}`);
    }

    // (9) A second held row, given by Owner to the recipient: the second user sees no mark on it, and
    // Owner, its giver, sees exactly that one. Removed afterwards, with its row.
    psql(`
      INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category, rule_applied)
        VALUES ('zq24-check-other', 'zq24_check_card', CURRENT_DATE, 5, 'ZQ24OTHER POS', 'ZQ24OTHER Goods', 'Fabricated Gift Shelf', FALSE);
      INSERT INTO gifts (giver_user_id, recipient_user_id, merchant, window_start, window_end, reveal_date, state)
        VALUES ((SELECT id FROM users WHERE display_name = 'Owner'), (SELECT id FROM users WHERE display_name = '${RECIP}'),
                'ZQ24OTHER', CURRENT_DATE - 3, CURRENT_DATE + 3, CURRENT_DATE + 30, 'matched');
      INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied)
        VALUES ((SELECT id FROM transactions WHERE plaid_transaction_id = 'zq24-check-other'),
                (SELECT id FROM gifts WHERE merchant = 'ZQ24OTHER'), NULL, FALSE);`);
    const twoNow = (await get('/transactions', w.two)).text;
    const ownerNow = (await get('/transactions', w.owner)).text;
    check('H24', !holds(twoNow, 'ZQ24OTHER') && marks(twoNow).length === heldByTwo(), 'the second user sees the other giver\'s row or its mark');
    check('H24', marks(ownerNow).length === 1 && ownerNow.includes(`aria-label="${markText(reveal30)}"`) && holds(ownerNow, 'ZQ24OTHER Goods'), 'the other giver does not see their own mark');
    psql(`
      DELETE FROM gift_transactions WHERE gift_id = (SELECT id FROM gifts WHERE merchant = 'ZQ24OTHER');
      DELETE FROM gifts WHERE merchant = 'ZQ24OTHER';
      DELETE FROM transactions WHERE plaid_transaction_id = 'zq24-check-other';`);

    // (9b) The other row pages show the giver no mark (N9).
    for (const file of ROW_PAGES.filter((f) => f !== 'app/transactions/page.tsx')) {
      const r = await get(PAGES[file].url(w), w.two);
      check('H24', !holds(r.text, 'Hidden from') && marks(r.text).length === 0, `${PAGES[file].url(w)} shows the giver a mark`);
    }

    // (10) The server's output names none of it, besides the access-log lines echoing this script's
    // own search URLs (the H8 rule).
    await sleep(500);
    const log24 = readFileSync(serverLogPath, 'utf8').split('\n');
    const echoOnly = (l) => { const m = /^\s*GET (\S+) \d{3} in /.exec(l); return m !== null && requested.has(m[1]); };
    const leaks24 = log24.filter((l) => [ROW, RECIP, 'Hidden from'].some((t) => holds(l, t)) && !echoOnly(l));
    check('H24', leaks24.length === 0, `the dev-server output holds a step token on ${leaks24.length} lines`);

    pass('H24', `giver: 1 mark "${markText('<today+30>')}" as aria-label and title on the held row only, ${expectedMarks} marks for ${expectedMarks} rows the giver holds, the hold in the flight row; recipient and third viewer: masked Gift row, plain row present, 0 marks and none of ${forbidden.length} tokens in HTML or flight, third viewer never sees the name; no cookie and a revoked session hold none; boundary ${boundary.join(', ')}; counts ${cg} for all three; search finds 1 for the giver only; another giver's row unmarked for the second user; 0 marks on ${ROW_PAGES.length - 1} other row pages; 0 log lines`);
  }

  current = 'H25';
  {
    // The balance history (P8-42i15): `GET /api/v1/loyalty/memberships/<id>/observations` over real
    // HTTP. One household member holds two memberships: one with three readings inserted out of
    // order (the oldest as-of inserted LAST, so arrival order would put it at the end) and one with
    // none. Both people, a read-scope token and nobody ask; /travel names each row's history icon.
    const NUMBER = 'ZQ42I15SURFACENUMBER4Q';
    psql(`
      INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQ42I15 Surface Inns', 'hotel', 'points'), ('ZQ42I15 Surface Air', 'airline', 'miles');
      INSERT INTO household_members (display_name) VALUES ('ZQ42I15 Surface Guest');
      INSERT INTO loyalty_memberships (member_id, program_id, member_number) VALUES
        ((SELECT id FROM household_members WHERE display_name = 'ZQ42I15 Surface Guest'), (SELECT id FROM loyalty_programs WHERE name = 'ZQ42I15 Surface Inns'), '${NUMBER}'),
        ((SELECT id FROM household_members WHERE display_name = 'ZQ42I15 Surface Guest'), (SELECT id FROM loyalty_programs WHERE name = 'ZQ42I15 Surface Air'), NULL);`);
    const inns = Number(psql(`SELECT m.id FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name = 'ZQ42I15 Surface Inns'`));
    const air = Number(psql(`SELECT m.id FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name = 'ZQ42I15 Surface Air'`));
    psql(`
      INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source) VALUES (${inns}, DATE '2001-01-05', 44, 'points', 'email');
      INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source) VALUES (${inns}, DATE '2001-01-09', 40, 'points', 'typed');
      INSERT INTO loyalty_observations (membership_id, as_of, balance, unit, source) VALUES (${inns}, DATE '2001-01-01', 4, 'points', 'import');`);
    const readToken = randomBytes(32).toString('base64url');
    psql(`INSERT INTO auth_sessions (token_hash, credential_id, kind, scope, label, expires_at)
      VALUES ('${sha256(readToken)}', 'gifts-check-owner-cred', 'personal', 'read', 'zq42i15 history read token', NOW() + interval '2 hours')`);
    const heard = [];
    const getAs = async (path, headers) => {
      requested.add(path);
      const res = await fetch(`${ORIGIN}${path}`, { headers });
      const text = await res.text();
      heard.push(text);
      let json = null;
      try { json = JSON.parse(text); } catch { /* reported by the status checks */ }
      return { status: res.status, text, json };
    };
    const path = (id) => `/api/v1/loyalty/memberships/${id}/observations`;
    const asOwner = { cookie: `b8_session=${w.owner}` };
    const asTwo = { cookie: `b8_session=${w.two}` };
    const keysOf = (o) => Object.keys(o ?? {}).sort().join(',');

    // (1) The owner: 200, the exact key sets, oldest to newest by as-of whatever the arrival order.
    const owner = await getAs(path(inns), asOwner);
    check('H25', owner.status === 200, `the owner's history answered ${owner.status}`);
    check('H25', keysOf(owner.json) === 'data,success' && owner.json.success === true, `the envelope's keys are ${keysOf(owner.json)}`);
    check('H25', keysOf(owner.json.data) === 'membershipId,readings,truncated' && owner.json.data.membershipId === inns && owner.json.data.truncated === false,
      `the history's keys are ${keysOf(owner.json.data)}`);
    const readings = owner.json.data.readings;
    check('H25', Array.isArray(readings) && readings.length === 3 && readings.every((r) => keysOf(r) === 'asOf,balance,source,unit'), 'a reading carries a key other than asOf, balance, unit and source');
    const seen = readings.map((r) => `${r.asOf} ${r.balance} ${r.unit} ${r.source}`).join(' | ');
    check('H25', seen === '2001-01-01 4 points import | 2001-01-05 44 points email | 2001-01-09 40 points typed', `the readings are ${seen}`);
    const empty = await getAs(path(air), asOwner);
    check('H25', empty.status === 200 && JSON.stringify(empty.json?.data) === JSON.stringify({ membershipId: air, readings: [], truncated: false }), `the empty history answered ${empty.status} ${empty.text.slice(0, 120)}`);
    pass('H25', `owner: 200, envelope {success, data}, data {membershipId, readings, truncated:false}, 3 readings of exactly asOf/balance/unit/source ordered by as-of though the oldest arrived last: ${seen}; a membership with none is readings [] truncated false`);

    // (2) The second user, a peer and the gift recipient here: the same body, and none of the canary.
    const two = await getAs(path(inns), asTwo);
    check('H25', two.status === 200 && two.text === owner.text, `the second user's history answered ${two.status} and ${two.text === owner.text ? 'the same' : 'a different'} body`);
    check('H25', !holds(two.text, CANARY) && !holds(owner.text, CANARY), 'a history body holds the gift canary');
    pass('H25', `second user: 200 with a body byte-identical to the owner's (${two.text.length} bytes); neither holds ${CANARY}`);

    // (3) A read-scope token may read it.
    const scoped = await getAs(path(inns), { authorization: `Bearer ${readToken}` });
    check('H25', scoped.status === 200 && scoped.text === owner.text, `the read-scope token's history answered ${scoped.status}`);
    pass('H25', 'read-scope bearer token: 200 with the same body');

    // (4) Nobody, a malformed id, an unknown id.
    const anon = await getAs(path(inns), {});
    check('H25', anon.status === 401 && anon.json?.success === false, `the history with no credential answered ${anon.status}`);
    const malformed = await getAs('/api/v1/loyalty/memberships/abc/observations', asOwner);
    check('H25', malformed.status === 400 && malformed.json?.error?.code === 'INVALID_INPUT', `the history of a malformed id answered ${malformed.status}`);
    const unknown = await getAs(path(2 ** 30), asOwner);
    check('H25', unknown.status === 404 && unknown.json?.error?.code === 'NOT_FOUND', `the history of an unknown id answered ${unknown.status}`);
    pass('H25', `no credential: ${anon.status}; malformed id: ${malformed.status} INVALID_INPUT; unknown id: ${unknown.status} NOT_FOUND`);

    // (5) /travel for both people: 200, each seeded row's history icon by its label, no history in the page.
    for (const token of [w.owner, w.two]) {
      const page = await get('/travel/miles', token);
      heard.push(page.text);
      check('H25', page.status === 200, `/travel answered ${page.status}`);
      for (const [id, program] of [[inns, 'ZQ42I15 Surface Inns'], [air, 'ZQ42I15 Surface Air']]) {
        check('H25', page.text.includes(`aria-label="Balance history: ${program} · ZQ42I15 Surface Guest"`) && page.text.includes(`data-history="${id}"`),
          `/travel lacks the history icon of membership ${id}`);
      }
      check('H25', !page.text.includes('recharts-surface'), '/travel renders a history chart on page load');
    }

    // No response holds the member number; then the step's own rows.
    for (const text of heard) check('H25', !holds(text, NUMBER), 'a response of the step holds a member number');
    psql(`
      DELETE FROM loyalty_observations WHERE membership_id IN (SELECT m.id FROM loyalty_memberships m JOIN loyalty_programs p ON p.id = m.program_id WHERE p.name LIKE 'ZQ42I15 Surface%');
      DELETE FROM loyalty_memberships WHERE program_id IN (SELECT id FROM loyalty_programs WHERE name LIKE 'ZQ42I15 Surface%');
      DELETE FROM loyalty_programs WHERE name LIKE 'ZQ42I15 Surface%';
      DELETE FROM household_members WHERE display_name = 'ZQ42I15 Surface Guest';`);
    pass('H25', `/travel for both users: 200, the "Balance history:" icon on both seeded rows, no chart rendered on page load; ${heard.length} responses hold no member number`);
  }

  current = 'H26';
  {
    // Trips (TR1a): the trip pages and routes over real HTTP. The base world's trip (`w.trip`) holds
    // the held row on a planned line and the ordinary row unplaced. This step adds a held Travel row
    // on no trip (a candidate only the giver may see), and a Past trip holding one ordinary charge,
    // whose figures must be the same for both people.
    psql(`
      INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category, rule_applied)
        VALUES ('zq1a-check-gift-candidate', 'zq41b_check_card', CURRENT_DATE, 12.34, '${CANARY} CANDIDATE', '${CANARY} Candidate Goods', 'Travel', FALSE),
               ('zq1a-check-past-plain', 'zq41b_check_card', DATE '2001-03-04', 56.78, 'ZQ1APASTPLAIN POS', 'ZQ1APASTPLAIN Goods', 'Travel', FALSE);
      INSERT INTO gift_transactions (transaction_id, gift_id, prior_mapped_category, prior_rule_applied)
        VALUES ((SELECT id FROM transactions WHERE plaid_transaction_id = 'zq1a-check-gift-candidate'), ${w.gift}, NULL, FALSE);
      INSERT INTO trips (name, precision, start_text, end_text) VALUES ('ZQ1A Surface Past Trip', 'year', '2001', '2001');
      INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES ((SELECT id FROM trips WHERE name = 'ZQ1A Surface Past Trip'), 'flight', 'ZQ1A Past Flight', 90);
      INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES ((SELECT id FROM trips WHERE name = 'ZQ1A Surface Past Trip'),
        (SELECT id FROM trip_lines WHERE label = 'ZQ1A Past Flight'), (SELECT id FROM transactions WHERE plaid_transaction_id = 'zq1a-check-past-plain'));`);
    const candidateId = Number(psql(`SELECT id FROM transactions WHERE plaid_transaction_id = 'zq1a-check-gift-candidate'`));
    const giftRowId = Number(psql(`SELECT id FROM transactions WHERE plaid_transaction_id = 'zq41b-check-gift'`));
    const pastTrip = Number(psql(`SELECT id FROM trips WHERE name = 'ZQ1A Surface Past Trip'`));
    const readToken = randomBytes(32).toString('base64url');
    psql(`INSERT INTO auth_sessions (token_hash, credential_id, kind, scope, label, expires_at)
      VALUES ('${sha256(readToken)}', 'gifts-check-owner-cred', 'personal', 'read', 'zq1a trips read token', NOW() + interval '2 hours')`);
    const api = async (path, headers, init = {}) => {
      requested.add(path);
      const res = await fetch(`${ORIGIN}${path}`, { headers: { 'content-type': 'application/json', ...headers }, ...init });
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* reported by the status checks */ }
      return { status: res.status, text, json };
    };
    const asOwner = { cookie: `b8_session=${w.owner}` };
    const asTwo = { cookie: `b8_session=${w.two}` };
    const asRead = { authorization: `Bearer ${readToken}` };
    const tripPage = `/travel/${w.trip}`;
    const detailPath = `/api/v1/trips/${w.trip}`;
    const candidatesPath = `/api/v1/trips/${w.trip}/candidates`;

    // (1) The recipient's pages: 200, no canary; the ordinary row is on the trip page.
    for (const path of ['/travel', '/travel?tab=past', tripPage]) {
      const r = await get(path, w.owner);
      check('H26', r.status === 200, `${path} as the recipient answered ${r.status}`);
      check('H26', !holds(r.text, CANARY), `${path} as the recipient holds the canary`);
    }
    check('H26', holds((await get(tripPage, w.owner)).text, PLAIN), `${tripPage} as the recipient lacks the ordinary charge`);
    pass('H26', `recipient: /travel, /travel?tab=past and ${tripPage} answer 200 and hold no ${CANARY}; the ordinary charge ${PLAIN} is on the trip page`);

    // (2) The giver's trip page shows the held charge, and the giver's candidates list the held row.
    const giverPage = await get(tripPage, w.two);
    check('H26', giverPage.status === 200 && holds(giverPage.text, CANARY) && holds(giverPage.text, PLAIN), `${tripPage} as the giver lacks the held charge`);
    const giverCandidates = await api(candidatesPath, asTwo);
    check('H26', giverCandidates.status === 200 && holds(giverCandidates.text, `${CANARY} Candidate`), 'the giver\'s candidate list lacks the held Travel row');
    pass('H26', `giver: ${tripPage} shows the held charge and the ordinary one; the giver's candidate list holds the held Travel row`);

    // (3) The recipient's API bodies, by cookie and by read token.
    const recipientDetail = await api(detailPath, asOwner);
    const giverDetail = await api(detailPath, asTwo);
    for (const [label, headers] of [['cookie', asOwner], ['read token', asRead]]) {
      for (const path of [detailPath, candidatesPath]) {
        const r = await api(path, headers);
        check('H26', r.status === 200 && r.json?.success === true, `${path} by ${label} answered ${r.status}`);
        check('H26', !holds(r.text, CANARY), `${path} by ${label} holds the canary`);
      }
    }
    const rd = recipientDetail.json?.data;
    const gd = giverDetail.json?.data;
    check('H26', rd?.chargeCount === 1 && gd?.chargeCount === 2 && rd?.charges?.length === 1 && gd?.charges?.length === 2,
      `charge counts recipient ${rd?.chargeCount}/${rd?.charges?.length}, giver ${gd?.chargeCount}/${gd?.charges?.length}`);
    check('H26', rd?.lines?.[0]?.chargeCount === 0 && rd?.lines?.[0]?.actual === '0.00' && gd?.lines?.[0]?.actual === GIFT_AMOUNT,
      `the planned line's actual is ${rd?.lines?.[0]?.actual} for the recipient and ${gd?.lines?.[0]?.actual} for the giver`);
    pass('H26', `recipient: GET ${detailPath} and ${candidatesPath} by cookie and by read token answer 200 with no ${CANARY}; the held charge is out of the recipient's list, count and line actual (charges ${rd?.chargeCount} vs the giver's ${gd?.chargeCount})`);

    // (4) The recipient cannot link the held row: the body of a missing row, and nothing stored.
    const put = (id) => api(`/api/v1/transactions/${id}/trip`, asOwner, { method: 'PUT', body: JSON.stringify({ tripId: w.trip, lineId: null }) });
    const masked = await put(candidateId);
    const missing = await put(2 ** 30);
    check('H26', masked.status === 404 && masked.text === missing.text, `the held row's PUT answered ${masked.status} ${masked.text.slice(0, 80)} vs missing ${missing.status}`);
    check('H26', psql(`SELECT COUNT(*) FROM trip_charges WHERE transaction_id = ${candidateId}`) === '0', 'a link was stored for the held row');
    const maskedRead = await api(`/api/v1/transactions/${giftRowId}/trip`, asOwner);
    check('H26', maskedRead.status === 404 && maskedRead.text === missing.text && !holds(maskedRead.text, 'ZQ1A Surface'),
      `the held row's link read answered ${maskedRead.status}`);
    pass('H26', `recipient: PUT /api/v1/transactions/<held row>/trip answers 404 with a body byte-identical to a missing row's; no link stored; GET of the linked held row's link is the same 404 and names no trip`);

    // (5) The reveal date moved to yesterday: the recipient sees the held charge; moved back, masked again.
    psql(`UPDATE gifts SET reveal_date = CURRENT_DATE - 1 WHERE id = ${w.gift}`);
    const revealedPage = await get(tripPage, w.owner);
    const revealedApi = await api(detailPath, asOwner);
    check('H26', holds(revealedPage.text, CANARY) && holds(revealedApi.text, CANARY) && revealedApi.json?.data?.chargeCount === 2,
      'after the reveal date the recipient still does not see the held charge');
    psql(`UPDATE gifts SET reveal_date = CURRENT_DATE + 30 WHERE id = ${w.gift}`);
    const remaskedPage = await get(tripPage, w.owner);
    const remaskedApi = await api(detailPath, asOwner);
    check('H26', !holds(remaskedPage.text, CANARY) && !holds(remaskedApi.text, CANARY) && remaskedApi.json?.data?.chargeCount === 1,
      'the held charge did not mask again when the reveal date moved back');
    pass('H26', `with the reveal date yesterday the recipient's ${tripPage} and ${detailPath} hold the held charge (count 2); moved back, masked again (count 1)`);

    // (6) A trip with no gift charge has the same figures for both people; nobody is refused.
    const card = (html) => {
      const at = html.indexOf(`data-trip-id="${pastTrip}"`);
      return at < 0 ? null : html.slice(at, html.indexOf('</li>', at));
    };
    const pastOwner = card((await get('/travel?tab=past', w.owner)).text);
    const pastTwo = card((await get('/travel?tab=past', w.two)).text);
    check('H26', pastOwner !== null && pastOwner === pastTwo && pastOwner.includes('56.78'), `the past trip's card differs or is missing: ${String(pastOwner).slice(0, 120)}`);
    const listOwner = (await api('/api/v1/trips?tab=past', asOwner)).json?.data?.trips?.find((t) => t.id === pastTrip);
    const listTwo = (await api('/api/v1/trips?tab=past', asTwo)).json?.data?.trips?.find((t) => t.id === pastTrip);
    check('H26', listOwner && JSON.stringify(listOwner) === JSON.stringify(listTwo) && listOwner.actual === '56.78' && listOwner.estimate === '90.00',
      `the past trip's figures differ: ${JSON.stringify(listOwner)} vs ${JSON.stringify(listTwo)}`);
    const anonymous = [detailPath, candidatesPath, '/api/v1/trips?tab=upcoming', '/api/v1/trips/rollup?year=2099', `/api/v1/transactions/${giftRowId}/trip`];
    for (const path of anonymous) {
      const r = await api(path, {});
      check('H26', r.status === 401, `${path} with no credential answered ${r.status}`);
    }
    const anonPut = await api(`/api/v1/transactions/${candidateId}/trip`, {}, { method: 'PUT', body: JSON.stringify({ tripId: w.trip, lineId: null }) });
    check('H26', anonPut.status === 401, `PUT with no credential answered ${anonPut.status}`);
    pass('H26', `the Past trip with no gift charge: the /travel card and the API figures (actual ${listOwner.actual}, estimate ${listOwner.estimate}) are byte-identical for both people; ${anonymous.length + 1} probed routes answer 401 with no credential`);
  }

  current = 'H27';
  {
    // Trips (TR1b): suggestions over real HTTP. A year trip from 2000 to 2100 (window 1999-01-01 to
    // 2101-01-07) holds every seeded date whatever today is. H26's held Travel row on no trip
    // (`zq1a-check-gift-candidate`, carrying the canary) is the gift row here; one ordinary Travel row
    // on no trip, `ZQ1BPLAIN`, is added beside it.
    psql(`
      INSERT INTO trips (name, precision, start_text, end_text) VALUES ('ZQ1B Surface Trip', 'year', '2000', '2100');
      INSERT INTO transactions (plaid_transaction_id, account_id, date, amount, name, merchant_name, mapped_category, rule_applied)
        VALUES ('zq1b-check-plain', 'zq41b_check_card', CURRENT_DATE, 9.87, 'ZQ1BPLAIN POS', 'ZQ1BPLAIN Goods', 'Travel', FALSE);`);
    const wide = Number(psql(`SELECT id FROM trips WHERE name = 'ZQ1B Surface Trip'`));
    const heldId = Number(psql(`SELECT id FROM transactions WHERE plaid_transaction_id = 'zq1a-check-gift-candidate'`));
    const plainId = Number(psql(`SELECT id FROM transactions WHERE plaid_transaction_id = 'zq1b-check-plain'`));
    const readToken = randomBytes(32).toString('base64url');
    psql(`INSERT INTO auth_sessions (token_hash, credential_id, kind, scope, label, expires_at)
      VALUES ('${sha256(readToken)}', 'gifts-check-owner-cred', 'personal', 'read', 'zq1b trips read token', NOW() + interval '2 hours')`);
    const api = async (path, headers, init = {}) => {
      requested.add(path);
      const res = await fetch(`${ORIGIN}${path}`, { headers: { 'content-type': 'application/json', ...headers }, ...init });
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* reported by the status checks */ }
      return { status: res.status, text, json };
    };
    const asOwner = { cookie: `b8_session=${w.owner}` };
    const asTwo = { cookie: `b8_session=${w.two}` };
    const asRead = { authorization: `Bearer ${readToken}` };
    const tripPage = `/travel/${wide}`;
    const suggestPath = `/api/v1/trips/${wide}/suggestions`;
    const dismissPath = (id) => `/api/v1/trips/${wide}/dismissals/${id}`;
    const dismissals = (id) => psql(`SELECT COUNT(*) FROM trip_dismissals WHERE transaction_id = ${id}`);
    /** The Suggested section of a page as served, split into its suggestion rows and its Dismissed list. */
    const suggestedOf = (html) => {
      const at = html.indexOf('data-section="suggested"');
      const section = at < 0 ? '' : html.slice(at, html.indexOf('</section>', at));
      const cut = section.indexOf('<details');
      const rows = cut < 0 ? section : section.slice(0, cut);
      return {
        section, rows, dismissed: cut < 0 ? '' : section.slice(cut),
        ids: [...rows.matchAll(/data-suggestion-id="(\d+)"/g)].map((m) => Number(m[1])).sort((a, b) => a - b),
      };
    };
    const idsOf = (list) => (list ?? []).map((c) => c.transactionId).sort((a, b) => a - b);

    // (1) The recipient's page: 200, no canary, the ordinary row in Suggested.
    const recipientPage = await get(tripPage, w.owner);
    const rs = suggestedOf(recipientPage.text);
    check('H27', recipientPage.status === 200, `${tripPage} as the recipient answered ${recipientPage.status}`);
    check('H27', !holds(recipientPage.text, CANARY), `${tripPage} as the recipient holds the canary`);
    check('H27', rs.section !== '' && holds(rs.rows, 'ZQ1BPLAIN') && rs.ids.includes(plainId), `${tripPage} as the recipient lacks ZQ1BPLAIN in Suggested`);
    pass('H27', `recipient: ${tripPage} answers 200 with no ${CANARY}; ZQ1BPLAIN is in the Suggested section (${rs.ids.length} rows)`);

    // (2) The giver's page holds the held row in Suggested.
    const giverPage = await get(tripPage, w.two);
    const gs = suggestedOf(giverPage.text);
    check('H27', giverPage.status === 200 && holds(gs.rows, CANARY) && gs.ids.includes(heldId), `${tripPage} as the giver lacks the held row in Suggested`);
    pass('H27', `giver: ${tripPage} shows the held row in the Suggested section`);

    // (3) The recipient's route by cookie and by read token agrees with the page; the giver's total is one higher.
    let recipientTotal = null;
    for (const [label, headers] of [['cookie', asOwner], ['read token', asRead]]) {
      const r = await api(suggestPath, headers);
      const d = r.json?.data;
      check('H27', r.status === 200 && r.json?.success === true, `${suggestPath} by ${label} answered ${r.status}`);
      check('H27', !holds(r.text, CANARY), `${suggestPath} by ${label} holds the canary`);
      check('H27', d.total === d.suggestions.length && JSON.stringify(idsOf(d.suggestions)) === JSON.stringify(rs.ids),
        `${suggestPath} by ${label}: total ${d.total}, ids ${JSON.stringify(idsOf(d.suggestions))} vs the page's ${JSON.stringify(rs.ids)}`);
      recipientTotal = d.total;
    }
    const giverApi = await api(suggestPath, asTwo);
    check('H27', giverApi.status === 200 && holds(giverApi.text, CANARY) && giverApi.json?.data?.total === recipientTotal + 1,
      `the giver's total is ${giverApi.json?.data?.total}, the recipient's ${recipientTotal}`);
    pass('H27', `recipient: GET ${suggestPath} by cookie and by read token answers 200 with no ${CANARY}, total ${recipientTotal} equal to the page's Suggested rows; the giver's total is ${giverApi.json?.data?.total}`);

    // (4) The recipient cannot dismiss or undismiss the held row: the body of a missing row, nothing stored.
    const missing = await api(dismissPath(2 ** 30), asOwner, { method: 'PUT' });
    const maskedPut = await api(dismissPath(heldId), asOwner, { method: 'PUT' });
    const maskedDelete = await api(dismissPath(heldId), asOwner, { method: 'DELETE' });
    check('H27', missing.status === 404 && maskedPut.status === 404 && maskedPut.text === missing.text,
      `the held row's PUT answered ${maskedPut.status} ${maskedPut.text.slice(0, 80)} vs missing ${missing.status}`);
    check('H27', maskedDelete.status === 404 && maskedDelete.text === missing.text, `the held row's DELETE answered ${maskedDelete.status}`);
    check('H27', dismissals(heldId) === '0', 'a dismissal was stored for the held row');
    pass('H27', `recipient: PUT and DELETE ${dismissPath('<held row>')} answer 404 with a body byte-identical to a missing transaction's; 0 dismissal rows for the held row`);

    // (5) The reveal date moved to yesterday: the recipient sees it; moved back, masked again.
    psql(`UPDATE gifts SET reveal_date = CURRENT_DATE - 1 WHERE id = ${w.gift}`);
    const revealedPage = await get(tripPage, w.owner);
    const revealedApi = await api(suggestPath, asOwner);
    check('H27', holds(suggestedOf(revealedPage.text).rows, CANARY) && holds(revealedApi.text, CANARY) && revealedApi.json?.data?.total === recipientTotal + 1,
      'after the reveal date the recipient still does not see the held row suggested');
    psql(`UPDATE gifts SET reveal_date = CURRENT_DATE + 30 WHERE id = ${w.gift}`);
    const remaskedPage = await get(tripPage, w.owner);
    const remaskedApi = await api(suggestPath, asOwner);
    check('H27', !holds(remaskedPage.text, CANARY) && !holds(remaskedApi.text, CANARY) && remaskedApi.json?.data?.total === recipientTotal,
      'the held row did not mask again when the reveal date moved back');
    pass('H27', `with the reveal date yesterday the recipient's ${tripPage} and ${suggestPath} suggest the held row (total ${revealedApi.json?.data?.total}); moved back, masked again (total ${remaskedApi.json?.data?.total})`);

    // (6) The giver dismisses the ordinary row: the recipient sees it under Dismissed only; the
    // recipient undoes it for both. No credential is 401 everywhere; a read token cannot write.
    const giverPut = await api(dismissPath(plainId), asTwo, { method: 'PUT' });
    check('H27', giverPut.status === 200 && giverPut.json?.data?.dismissed === true, `the giver's PUT answered ${giverPut.status}`);
    const afterDismiss = (await api(suggestPath, asOwner)).json?.data;
    check('H27', !idsOf(afterDismiss?.suggestions).includes(plainId) && idsOf(afterDismiss?.dismissed).includes(plainId),
      'the recipient does not see the giver\'s dismissal');
    const dismissedPage = suggestedOf((await get(tripPage, w.owner)).text);
    check('H27', !holds(dismissedPage.rows, 'ZQ1BPLAIN') && holds(dismissedPage.dismissed, 'ZQ1BPLAIN') && dismissedPage.dismissed.includes(`data-dismissed-id="${plainId}"`),
      `${tripPage} as the recipient does not show ZQ1BPLAIN only under Dismissed`);
    const recipientDelete = await api(dismissPath(plainId), asOwner, { method: 'DELETE' });
    check('H27', recipientDelete.status === 200 && recipientDelete.json?.data?.dismissed === false, `the recipient's DELETE answered ${recipientDelete.status}`);
    for (const headers of [asOwner, asTwo]) {
      const d = (await api(suggestPath, headers)).json?.data;
      check('H27', idsOf(d?.suggestions).includes(plainId) && !idsOf(d?.dismissed).includes(plainId), 'the undo did not restore the row for both');
    }
    for (const [path, method] of [[suggestPath, 'GET'], [dismissPath(plainId), 'PUT'], [dismissPath(plainId), 'DELETE']]) {
      const r = await api(path, {}, { method });
      check('H27', r.status === 401, `${method} ${path} with no credential answered ${r.status}`);
    }
    const readPut = await api(dismissPath(plainId), asRead, { method: 'PUT' });
    check('H27', readPut.status === 403 && readPut.json?.error?.code === 'INSUFFICIENT_SCOPE' && dismissals(plainId) === '0',
      `a read token's PUT answered ${readPut.status} and left ${dismissals(plainId)} rows`);
    pass('H27', `the giver's dismissal of ZQ1BPLAIN shows under Dismissed only for the recipient, whose DELETE restores it for both; GET, PUT and DELETE answer 401 with no credential; a read token's PUT answers 403 and stores nothing`);
  }

  current = 'H28';
  {
    // Travel (TV1b, SPEC-TV1b.md Q7): the redirect table over real HTTP, never followed (`redirect: 'manual'`), and the
    // URLs that must NOT redirect. Every redirect is a 307 whose Location is a relative path with the query kept exactly.
    // Then the Travel page draws a filled pin for a seeded past item with a member and a place, and Nights & Miles labels
    // its second tab Bookings.
    psql(`
      INSERT INTO household_members (display_name) VALUES ('ZQTV Ann');
      INSERT INTO trips (name, precision, start_text, end_text) VALUES ('ZQTV Surface Visit', 'year', '2019', '2019');
      INSERT INTO trip_places (trip_id, place_kind, place_code) VALUES ((SELECT id FROM trips WHERE name = 'ZQTV Surface Visit'), 'country', 'JP');
      INSERT INTO trip_members (trip_id, member_id) VALUES ((SELECT id FROM trips WHERE name = 'ZQTV Surface Visit'),
        (SELECT id FROM household_members WHERE display_name = 'ZQTV Ann'));`);
    const member = Number(psql(`SELECT id FROM household_members WHERE display_name = 'ZQTV Ann'`));
    const raw = async (path) => {
      requested.add(path);
      const res = await fetch(`${ORIGIN}${path}`, { headers: { cookie: `b8_session=${w.owner}` }, redirect: 'manual' });
      const text = await res.text();
      return { status: res.status, location: res.headers.get('location'), text };
    };
    const moved = [
      ['/trips', '/travel'],
      ['/trips?tab=past&year=2031', '/travel?tab=past&year=2031'],
      [`/trips/${w.trip}`, `/travel/${w.trip}`],
      [`/trips/${w.trip}?x=1&x=2`, `/travel/${w.trip}?x=1&x=2`],
      [`/places?who=${member}&map=us&bucket=states`, `/travel?who=${member}&map=us&bucket=states`],
      ['/travel?tab=balances', '/travel/miles?tab=balances'],
      ['/travel?tab=trips', '/travel/miles?tab=trips'],
      ['/travel?tab=certificates', '/travel/miles?tab=certificates'],
      ['/travel?tab=inbox', '/travel/miles?tab=inbox'],
      ['/travel?tab=inbox&z=1', '/travel/miles?tab=inbox&z=1'],
    ];
    for (const [from, to] of moved) {
      const r = await raw(from);
      check('H28', r.status === 307, `${from} answered ${r.status}, not 307`);
      check('H28', typeof r.location === 'string' && r.location.startsWith('/'), `${from} redirected to a non-relative Location ${r.location}`);
      check('H28', r.location === to, `${from} redirected to ${r.location}, not ${to}`);
    }
    pass('H28', `${moved.length} old URLs answer 307 with the relative Location of the table, query kept (bucket, repeated x, z)`);
    const stays = ['/travel', '/travel?tab=past', '/travel?tab=upcoming', '/travel?tab=Balances', '/travel?tab=trips&tab=past', '/travel?tab=garbage',
      '/travel/miles', '/travel/miles?tab=trips', '/travel/miles?tab=past'];
    const bodies = {};
    for (const path of stays) {
      const r = await raw(path);
      check('H28', r.status === 200 && r.location === null, `${path} answered ${r.status} with Location ${r.location}`);
      bodies[path] = r.text;
    }
    check('H28', bodies['/travel/miles?tab=trips'].includes('>Bookings<'), '/travel/miles?tab=trips lacks the Bookings tab label');
    const travel = bodies['/travel'];
    check('H28', /<a[^>]*href="\/travel\/miles"[^>]*>(?:(?!<\/a>)[\s\S])*Nights &amp; Miles/.test(travel), '/travel lacks the Nights & Miles button to /travel/miles');
    check('H28', new RegExp(`data-pin="" data-member="${member}" data-kind="country" data-code="JP"`).test(travel), '/travel lacks the filled pin of the seeded item');
    pass('H28', `${stays.length} URLs answer 200 with no Location; /travel/miles?tab=trips shows Bookings; /travel links Nights & Miles and draws the seeded item's filled pin`);
  }

  console.log('OK H1-H28');
} catch (error) {
  exitCode = 1;
  if (error instanceof StepFailure) console.log(`${error.step} FAIL ${error.message}`);
  else console.log(`${current} FAIL ${error?.message ?? error}`);
} finally {
  if (server) { try { process.kill(-server.pid); } catch { server.kill(); } }
  await sleep(2000);
  rmSync(work, { recursive: true, force: true });
  try { execFileSync('dropdb', ['--if-exists', db], { stdio: 'ignore' }); } catch { /* reported by the exit code below */ }
}
process.exit(exitCode);
