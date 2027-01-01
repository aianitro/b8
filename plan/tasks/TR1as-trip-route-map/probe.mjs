#!/usr/bin/env node
// TR1as — the Route section of /travel/[id] in a real browser (SPEC.md acceptance #14, "Probe checks" PR-1 to PR-12), at
// 1440 px and at 390 px with touch and the installed-app display mode.
//
//   rm -rf apps/web/.next/dev && node plan/tasks/TR1as-trip-route-map/probe.mjs     (from the repo root)
//
// Adapted from `plan/tasks/TR1ae-new-place-detection/probe.mjs`: a throwaway database made and dropped by name
// (`b8_tr1as_screens`, never read from the environment), the demo seed, a minted session, and headless Chrome over its
// DevTools protocol (web port 3199, CDP port 9339). Before any page script runs, a `fetch` wrapper records every request to
// `/api/v1/trips` (PR-10 counts the PATCHes), and the DevTools network domain records every request the page makes (PR-11).
//
// FABRICATED DATA ONLY. The demo seed's trips are deleted; the member `ZQRM Ann` and four items are made afresh for each
// viewport (PR-10 edits Alpha down to one stop):
//   ZQRM Alpha    Upcoming, 2087-06-01 to 2087-06-05 (day)   places DE, FR, IT; cities Zqlyon (FR, visited 2087-06-01),
//                                                             Zqparis (FR, visited 2087-06-03, hidden from the list),
//                                                             Zqghost (DE, unresolved)
//                 -> 1 Zqlyon, 2 Zqparis, 3 Germany, 4 Italy; no France stop
//   ZQRM Bravo    Upcoming, 2087-06-10 (day)                 one resolved city                          -> no Route
//   ZQRM Charlie  Upcoming, 2087-07-01 to 2087-07-02 (day)   Zqchi (IL, 07-01), Zqden (CO, 07-02)       -> US frame
//   ZQRM Delta    Upcoming, 2087-08-01 (day)                 Zqlisbon (PT), Zqtokyo (JP)                -> world frame
// PR-9 runs once, first, over plain HTTP on its own Alpha copy (`ZQRM Alpha weight`), edited by SQL between the reads.
// Every date is a literal far from today; the probe does no date arithmetic and reads no clock. The first failed assertion
// throws; the process exits non-zero after cleaning up. Every observation is one `PROBE` line for EVIDENCE.md. PNGs go to
// `TR1AS_SHOTS` or a new temporary directory, never the repo.

import { spawn, execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const WEB = join(ROOT, 'apps/web');
const OUT = process.env.TR1AS_SHOTS ?? mkdtempSync(join(tmpdir(), 'tr1as-shots-'));
const DB = 'b8_tr1as_screens';
const PORT = 3199;
const CDP_PORT = 9339;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const env = { ...process.env, DATABASE_URL: `postgresql://localhost/${DB}`, NEXT_TELEMETRY_DISABLED: '1' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'], ...opts });
const psql = (sql) => execFileSync('psql', ['-d', DB, '-v', 'ON_ERROR_STOP=1', '-Atqc', sql], { encoding: 'utf8' }).trim();

/** The first 60 characters of three world outlines that no crop of this probe touches (PR-11). */
const WORLD_SRC = readFileSync(join(WEB, 'lib/places/mapWorld.ts'), 'utf8');
const FAR_OUTLINES = ['BR', 'AU', 'AR'].map((k) => {
  const m = WORLD_SRC.match(new RegExp(`\\n    ${k}: '([^']{60})`));
  if (!m) throw new Error(`no ${k} outline in mapWorld.ts`);
  return m[1];
});

let checks = 0;
const top = (id, ok, what, seen) => {
  if (!ok) throw new Error(`${id}: ${what} — saw ${JSON.stringify(seen)}`);
  checks += 1;
};

function prepareDatabase() {
  run('dropdb', ['--if-exists', DB]);
  run('createdb', [DB]);
  run('npx', ['node-pg-migrate', 'up', '-m', 'migrations'], { cwd: ROOT, env });
  run('node', ['scripts/seed-demo.mjs', '--yes-wipe-my-database'], { cwd: WEB, env });
  const token = randomBytes(32).toString('hex');
  const hash = createHash('sha256').update(token).digest('hex');
  psql(`
    INSERT INTO users (display_name, is_owner) VALUES ('Owner', TRUE);
    INSERT INTO webauthn_credentials (credential_id, public_key, sign_count, enrolled_via, user_id)
      VALUES ('tr1as-cred', '\\x00'::bytea, 0, 'bootstrap', (SELECT id FROM users WHERE is_owner));
    INSERT INTO auth_sessions (token_hash, credential_id, expires_at) VALUES ('${hash}', 'tr1as-cred', NOW() + interval '3 hours');
    DELETE FROM trips;`);
  const ann = Number(psql(`INSERT INTO household_members (display_name, pin_color) VALUES ('ZQRM Ann', 'teal') RETURNING id`));
  return { token, ann };
}

const mk = (name, start, end) => Number(psql(
  `INSERT INTO trips (name, precision, start_text, end_text, went) VALUES ('${name}', 'day', '${start}', '${end}', false) RETURNING id`));
/** A city row: resolved (geocoded) with a point and an optional day, or unresolved. */
const cityRow = (id, name, parentKind, code, point, day = null, onList = true) =>
  `(${id}, 'city', '${code}', '${name}', '${parentKind}', ${point ? point[0] : 'NULL'}, ${point ? point[1] : 'NULL'}, '${point ? 'geocoded' : 'unresolved'}', ${day ? `'${day}'` : 'NULL'}, ${onList})`;
const CITY_COLS = '(trip_id, place_kind, place_code, place_name, parent_kind, lat, lon, geo_source, visited_on, on_list)';

function seedAlpha(name, ann) {
  const A = mk(name, '2087-06-01', '2087-06-05');
  psql(`
    INSERT INTO trip_places (trip_id, place_kind, place_code) VALUES (${A}, 'country', 'DE'), (${A}, 'country', 'FR'), (${A}, 'country', 'IT');
    INSERT INTO trip_places ${CITY_COLS} VALUES
      ${cityRow(A, 'Zqlyon', 'country', 'FR', [45.76, 4.84], '2087-06-01')},
      ${cityRow(A, 'Zqparis', 'country', 'FR', [48.86, 2.35], '2087-06-03', false)},
      ${cityRow(A, 'Zqghost', 'country', 'DE', null)};
    INSERT INTO trip_members (trip_id, member_id) VALUES (${A}, ${ann});`);
  return A;
}

function seedItems(w) {
  psql('DELETE FROM trips;');
  const A = seedAlpha('ZQRM Alpha', w.ann);
  const B = mk('ZQRM Bravo', '2087-06-10', '2087-06-10');
  const C = mk('ZQRM Charlie', '2087-07-01', '2087-07-02');
  const D = mk('ZQRM Delta', '2087-08-01', '2087-08-01');
  psql(`
    INSERT INTO trip_places ${CITY_COLS} VALUES
      ${cityRow(B, 'Zqoslo', 'country', 'NO', [59.91, 10.75])},
      ${cityRow(C, 'Zqchi', 'state', 'IL', [41.88, -87.63], '2087-07-01')},
      ${cityRow(C, 'Zqden', 'state', 'CO', [39.74, -104.99], '2087-07-02')},
      ${cityRow(D, 'Zqlisbon', 'country', 'PT', [38.72, -9.14])},
      ${cityRow(D, 'Zqtokyo', 'country', 'JP', [35.68, 139.69])};
    INSERT INTO trip_members (trip_id, member_id) VALUES (${B}, ${w.ann}), (${C}, ${w.ann}), (${D}, ${w.ann});`);
  return { A, B, C, D };
}

async function waitFor(url, tries = 180) {
  for (let i = 0; i < tries; i++) {
    try { if ((await fetch(url)).status < 500) return; } catch { /* not up yet */ }
    await sleep(1000);
  }
  throw new Error(`timed out waiting for ${url}`);
}

/** The route section's own HTML inside a page (the first `<section data-trip-route` to its closing tag). */
function sectionOf(html) {
  const at = html.indexOf('<section data-trip-route');
  if (at === -1) return null;
  return html.slice(at, html.indexOf('</section>', at) + '</section>'.length);
}

/** PR-9: the item page's weight with four, two and one stops, over plain HTTP with the session cookie. */
async function pageWeight(w) {
  psql('DELETE FROM trips;');
  const A = seedAlpha('ZQRM Alpha weight', w.ann);
  const get = async () => {
    const res = await fetch(`${BASE}/travel/${A}`, { headers: { cookie: `b8_session=${w.token}` } });
    const text = await res.text();
    return { status: res.status, bytes: Buffer.byteLength(text), section: sectionOf(text), text };
  };
  const four = await get();
  psql(`DELETE FROM trip_places WHERE trip_id = ${A} AND place_kind = 'country' AND place_code IN ('IT', 'DE')`);
  const two = await get();
  psql(`DELETE FROM trip_places WHERE trip_id = ${A} AND place_kind = 'city' AND place_name = 'Zqlyon'`);
  const one = await get();
  const seen = {
    status: [four.status, two.status, one.status], bytes: { four: four.bytes, two: two.bytes, one: one.bytes },
    section: { four: four.section ? Buffer.byteLength(four.section) : null, two: two.section ? Buffer.byteLength(two.section) : null },
    diff: { four: four.bytes - one.bytes, two: two.bytes - one.bytes }, oneHasRoute: one.section !== null,
  };
  console.log(`PROBE http PR-9 weight ${JSON.stringify(seen)}`);
  top('PR-9', seen.status.every((s) => s === 200), 'three 200 pages', seen);
  top('PR-9', seen.section.four !== null && seen.section.two !== null && !seen.oneHasRoute, 'route at four and two stops, none at one', seen);
  top('PR-9', seen.section.four <= 60000 && seen.section.two <= 60000, 'the section alone at most 60,000 bytes', seen);
  top('PR-9', seen.diff.two <= 140000 && seen.diff.four <= 140000, 'route present vs absent at most 140,000 bytes', seen);
  // PR-11, raw HTML half: no outline text from far away, no geometry module name.
  const far = FAR_OUTLINES.filter((t) => four.text.includes(t)).length;
  console.log(`PROBE http PR-11 raw ${JSON.stringify({ farOutlines: far, mapWorld: four.text.includes('mapWorld'), otherLandName: four.text.includes('otherLand') })}`);
  top('PR-11', far === 0 && !four.text.includes('mapWorld') && !four.text.includes('otherLand'), 'no far outline and no module name in the raw HTML', far);
}

async function connect() {
  const target = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const requests = [];
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (msg.method === 'Network.requestWillBeSent') { requests.push(msg.params.request.url); return; }
    if (msg.method || !pending.has(msg.id)) return;
    const { ok, fail } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) fail(new Error(msg.error.message)); else ok(msg.result);
  });
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  return {
    send: (method, params = {}) => new Promise((ok, fail) => { pending.set(++id, { ok, fail }); ws.send(JSON.stringify({ id, method, params })); }),
    close: () => ws.close(),
    requests,
  };
}

const SIZES = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false },
  phone: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
};
const HIDE_DEV = `(() => { const s = document.createElement('style'); s.textContent = 'nextjs-portal{display:none!important}'; document.head.append(s); })()`;
const RECORDER = `(() => {
  const real = window.fetch.bind(window);
  window.__rec = [];
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (url.pathname.startsWith('/api/v1/trips')) window.__rec.push({ method: (init.method || 'GET').toUpperCase(), path: url.pathname });
    return real(input, init);
  };
})()`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function check(size, w) {
  const phone = size === 'phone';
  const it = seedItems(w);
  const page = await connect();
  const js = async (expression) => {
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (exceptionDetails) throw new Error(`${expression.slice(0, 80)}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    return result.value;
  };
  const assert = (id, ok, what, seen) => {
    if (!ok) throw new Error(`${id} ${size}: ${what} — saw ${JSON.stringify(seen)}`);
    checks += 1;
  };
  const say = (id, value) => console.log(`PROBE ${size} ${id} ${JSON.stringify(value)}`);
  const until = async (id, expression, tries = 200) => {
    for (let i = 0; i < tries; i++) { if (await js(expression)) return; await sleep(50); }
    throw new Error(`${id} ${size}: never saw ${expression} — at ${await js('location.href')}: ${await js("document.body ? document.body.innerText.slice(0, 400) : '(no body)'")}`);
  };
  const go = async (path) => {
    await page.send('Page.navigate', { url: `${BASE}${path}` });
    await until(`load ${path}`, `document.readyState === 'complete' && !!document.querySelector('h1')`);
    await sleep(900);
    await js(HIDE_DEV);
  };
  const shoot = async (name) => {
    // The app shell may scroll inside its own container on a phone, so the section is scrolled into view first and the clip
    // is taken in viewport coordinates, not the document's.
    await js(`document.querySelector('[data-trip-route]').scrollIntoView({ block: 'start' })`);
    await sleep(400);
    const clip = await js(`(() => { const r = document.querySelector('[data-trip-route]').getBoundingClientRect(); const y = Math.max(0, r.top - 12);
      return { x: 0, y, width: innerWidth, height: Math.min(r.height + 24, innerHeight - y), scale: 1 }; })()`);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip });
    const file = join(OUT, `${size}-${name}.png`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    say(`PR-12 shot ${name}`, file);
  };
  const click = (sel) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('no ' + ${JSON.stringify(sel)} + ' at ' + location.pathname); el.click(); return true; })()`);
  const settle = async () => { await sleep(300); await until('settle', `!document.body.innerText.includes('Saving…')`); await sleep(1800); };
  // Each row as its attribute number and its children's text joined by one space (flex items carry no whitespace of their own).
  const legend = () => js(`[...document.querySelectorAll('[data-route-stop]')].map((li) => [li.getAttribute('data-route-stop'), ...[...li.children].map((c) => c.textContent.trim()).filter(Boolean)].join(' '))`);
  const route = () => js(`(() => { const s = document.querySelector('[data-trip-route]'); if (!s) return null; const svg = s.querySelector('svg');
    return { n: document.querySelectorAll('[data-trip-route]').length, frame: s.getAttribute('data-route-frame'), heading: s.querySelector('h2')?.innerText.trim(),
      label: svg.getAttribute('aria-label'), viewBox: svg.getAttribute('viewBox'), dots: s.querySelectorAll('[data-route-dot]').length,
      arcs: s.querySelectorAll('[data-route-arc]').length, dirs: s.querySelectorAll('[data-route-dir]').length }; })()`);
  const patches = async () => (await js('window.__rec')).filter((r) => r.method === 'PATCH').length;
  const mainHasRoute = () => js(`/\\bRoute\\b/.test((document.querySelector('main') ?? document.body).innerText)`);

  await page.send('Page.enable');
  await page.send('Network.enable');
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER });
  await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await page.send('Emulation.setDeviceMetricsOverride', SIZES[size]);
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: phone, maxTouchPoints: phone ? 5 : 1 });
  await page.send('Emulation.setEmulatedMedia', { features: phone ? [{ name: 'display-mode', value: 'standalone' }] : [] });
  await page.send('Network.setCookie', { name: 'b8_session', value: w.token, domain: '127.0.0.1', path: '/' });

  // ─── PR-1 to PR-5: Alpha ───
  await go(`/travel/${it.A}`);
  const a = await route();
  say('PR-1/PR-2 Alpha', a);
  assert('PR-1', a !== null && a.n === 1 && a.heading.toLowerCase() === 'route' && a.frame === 'world', 'one world Route section with its heading', a);
  const order = await js(`(() => { const s = document.querySelector('[data-trip-route]'); const where = document.querySelector('[data-item-where]');
    const after = [...document.querySelectorAll('[data-fare-summary], [data-fare-needs-date], [data-expenses-closed], [data-trip-figures], h2')].filter((e) => !s.contains(e) && (s.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING));
    return { afterPlaces: !!where && !!(where.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING), fareOrExpensesAfter: after.some((e) => e.matches('[data-fare-summary], [data-fare-needs-date], [data-expenses-closed]')),
      fareBefore: [...document.querySelectorAll('[data-fare-summary], [data-fare-needs-date], [data-expenses-closed]')].some((e) => s.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_PRECEDING) }; })()`);
  say('PR-1 order', order);
  assert('PR-1', order.afterPlaces && order.fareOrExpensesAfter && !order.fareBefore, 'after the Places box, before the fare and Expenses blocks', order);
  const rows = await legend();
  say('PR-1 legend', rows);
  assert('PR-1', same(rows, ['1 1 🇫🇷 Zqlyon, France 1 Jun 2087', '2 2 🇫🇷 Zqparis, France 3 Jun 2087', '3 3 🇩🇪 Germany', '4 4 🇮🇹 Italy']), 'legend 1 to 4 with names and own dates', rows);
  assert('PR-1', !rows.some((r) => r.includes('France') && !r.includes('Zq')) && !rows.some((r) => r.includes('Zqghost')), 'no France row, no Zqghost row', rows);
  assert('PR-2', a.label === 'Route: 1 Zqlyon, 2 Zqparis, 3 Germany, 4 Italy', 'the svg aria-label', a.label);
  assert('PR-2', a.dots === 4 && a.arcs === 3 && a.dirs === 3, '4 dots, 3 arcs, 3 direction marks', a);
  const [, , vw, vh] = a.viewBox.split(' ').map(Number);
  assert('PR-3', !a.viewBox.startsWith('-28.8 -28.8') && vw <= 960 && vw / vh >= 1 && vw / vh <= 2, 'a crop, at most 960 wide, aspect in [1, 2]', a.viewBox);
  const geo = await js(`(() => { const c = document.querySelector('[data-route-dot] circle').getBoundingClientRect(); const s = document.querySelector('[data-trip-route] svg').getBoundingClientRect();
    const rows = [...document.querySelectorAll('[data-route-stop]')].map((li) => li.getBoundingClientRect().right);
    return { dot: Math.round(c.width * 100) / 100, svg: Math.round(s.width), iw: innerWidth, sw: document.documentElement.scrollWidth, legendRight: Math.max(...rows) }; })()`);
  say('PR-4/PR-5 geometry', geo);
  assert('PR-4', geo.dot >= 16 && geo.dot <= 26, 'dot diameter between 16 and 26 CSS px', geo);
  assert('PR-4', geo.svg <= 480 && geo.svg <= geo.iw, 'svg at most 480 px and the viewport', geo);
  assert('PR-5', geo.sw <= geo.iw, 'no sideways scroll', geo);
  assert('PR-5', geo.legendRight <= geo.iw, 'legend rows inside the viewport', geo);
  await shoot('alpha-route');

  // ─── PR-6 to PR-8: Bravo, Charlie, Delta ───
  await go(`/travel/${it.B}`);
  const b = { section: await route(), routeText: await mainHasRoute() };
  say('PR-6 Bravo', b);
  assert('PR-6', b.section === null && !b.routeText, 'no Route section and no "Route" text', b);
  await go(`/travel/${it.C}`);
  const c = { ...(await route()), legend: await legend() };
  say('PR-7 Charlie', c);
  assert('PR-7', c.frame === 'us' && c.dots === 2 && c.arcs === 1, 'US frame, 2 dots, 1 arc', c);
  assert('PR-7', same(c.legend, ['1 1 🇺🇸 Zqchi, IL 1 Jul 2087', '2 2 🇺🇸 Zqden, CO 2 Jul 2087']), 'Zqchi then Zqden', c.legend);
  await go(`/travel/${it.D}`);
  const d = await route();
  say('PR-8 Delta', d);
  assert('PR-8', d.frame === 'world' && d.dots === 2 && d.arcs === 1, 'world frame, 2 dots, 1 arc', d);

  // ─── PR-10: inline edits on Alpha, no reload ───
  await go(`/travel/${it.A}`);
  await js('window.__rec.length = 0; window.__marker = 1;');
  await click('[aria-label="Remove Italy"]');
  await settle();
  const e1 = { legend: await legend(), patches: await patches(), same: await js('window.__marker === 1') };
  say('PR-10 Italy removed', e1);
  assert('PR-10', e1.legend.length === 3 && e1.patches === 1 && e1.same, '3 stops after one PATCH, no reload', e1);
  await click('[aria-label="Remove Germany"]');
  await settle();
  const e2 = { legend: await legend(), patches: await patches(), same: await js('window.__marker === 1') };
  say('PR-10 Germany removed', e2);
  assert('PR-10', e2.legend.length === 2 && e2.patches === 2 && e2.same, '2 stops, no reload', e2);
  await click('[aria-label="Remove Zqlyon, France"]');
  await settle();
  const e3 = { section: await js(`!!document.querySelector('[data-trip-route]')`), patches: await patches(), same: await js('window.__marker === 1') };
  say('PR-10 Zqlyon removed', e3);
  assert('PR-10', !e3.section && e3.patches === 3 && e3.same, 'the section is gone from the DOM, no reload', e3);

  // ─── PR-11: same-origin requests only ───
  const foreign = page.requests.filter((u) => !u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:'));
  say('PR-11 requests', { total: page.requests.length, foreign });
  assert('PR-11', page.requests.length > 0 && foreign.length === 0, 'every request same-origin', foreign);

  page.close();
  console.log(`PROBE ${size} OK`);
}

let w;
let server;
let chrome;
let profile;
try {
  w = prepareDatabase();
  mkdirSync(OUT, { recursive: true });
  server = spawn('npx', ['next', 'dev', '-H', '127.0.0.1', '-p', String(PORT)], { cwd: WEB, env, stdio: 'ignore', detached: true });
  profile = mkdtempSync(join(tmpdir(), 'tr1as-chrome-'));
  chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
  await waitFor(`${BASE}/login`);
  await waitFor(`http://127.0.0.1:${CDP_PORT}/json/version`);
  for (const p of ['/travel', '/travel/1']) await fetch(`${BASE}${p}`, { headers: { cookie: `b8_session=${w.token}` } });
  await pageWeight(w);
  for (const size of Object.keys(SIZES)) await check(size, w);
  console.log(`PNGs in ${OUT}`);
  if (checks < 40) throw new Error(`only ${checks} checks ran`);
  console.log(`PROBE OK ${checks} checks`);
} catch (error) {
  console.error(`PROBE FAILED ${error.message}`);
  process.exitCode = 1;
} finally {
  chrome?.kill();
  try { process.kill(-server.pid); } catch { server?.kill(); }
  await sleep(1500);
  if (profile) rmSync(profile, { recursive: true, force: true });
  run('dropdb', ['--if-exists', DB]);
}
