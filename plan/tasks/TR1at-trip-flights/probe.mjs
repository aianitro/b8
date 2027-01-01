#!/usr/bin/env node
// TR1at — the Flights section and the flight-extended Route of /travel/[id] in a real browser (SPEC.md acceptance #22,
// "Probe checks" PF-1 to PF-16), at 1440 px and at 390 px with touch and the installed-app display mode.
//
//   rm -rf apps/web/.next/dev && node plan/tasks/TR1at-trip-flights/probe.mjs     (from the repo root)
//
// Adapted from `plan/tasks/TR1as-trip-route-map/probe.mjs`: a throwaway database made and dropped by name
// (`b8_tr1at_screens`, never read from the environment), the demo seed, a minted session, and headless Chrome over its
// DevTools protocol (web port 3199, CDP port 9339). Before any page script runs, a `fetch` wrapper records every request to
// `/api/v1/trips` with its method and body (PF-5, PF-6, PF-8 count and read them), and the DevTools network domain records
// every request the page makes (PF-12).
//
// FABRICATED DATA ONLY. The demo seed's trips are deleted; the member `ZQRM Ann`, the program `ZQRM Air` with one membership,
// its legs (confirmation code `ZQRM7K2`) and five items are made afresh for each viewport:
//   ZQRM Alpha    2087-06-01 to 2087-06-10 (day): typed SFO-CDG 06-01; city Zqlyon (FR, 45.76/4.84, visited 06-03);
//                 linked leg CDG-FCO 06-05 (ZQ 7); typed FCO-SFO 06-10
//                 -> 1 SFO, 2 CDG, 3 Zqlyon, 4 CDG, 5 FCO, 6 SFO; dots 1,6 / 2,4 / 3 / 5; arcs flight, place, place, flight, flight
//   ZQRM Bravo    2087-07-02 (day): typed CDG-FCO 07-02, city Zqrome (IT, 41.9/12.5) visited 07-02 -> 1 CDG, 2 FCO, 3 Zqrome
//   ZQRM Charlie  undated: typed ORD-DEN 2087-08-01, undated city Zqchi (IL, 41.88/-87.63) -> 1 ORD, 2 DEN, 3 Zqchi, US frame
//   ZQRM Delta    2087-09-01 to 2087-09-03 (day): typed ZQX-CDG 09-01, city Zqnice (FR) -> 1 CDG, 2 Zqnice, a solid arc
//   ZQRM Echo     2087-10-01 (day): typed YYZ-ORD 10-01 -> world frame
// Other legs of `ZQRM Air`: ORD-DEN 2087-06-08 booked (an Alpha candidate), SFO-CDG 2087-06-06 cancelled, CDG-FCO 2087-06-20
// booked (outside Alpha's window). PF-11 runs once, first, over plain HTTP on its own items (`ZQRM Alpha weight`, `ZQRM
// Foxtrot` with six typed flights), edited by SQL between the reads. Every date is a literal far from today; the probe does
// no date arithmetic and reads no clock. The first failed assertion throws; the process exits non-zero after cleaning up.
// Every observation is one `PROBE` line for EVIDENCE.md. PNGs go to `TR1AT_SHOTS` or a new temporary directory.

import { spawn, execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const WEB = join(ROOT, 'apps/web');
const OUT = process.env.TR1AT_SHOTS ?? mkdtempSync(join(tmpdir(), 'tr1at-shots-'));
const DB = 'b8_tr1at_screens';
const PORT = 3199;
const CDP_PORT = 9339;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const env = { ...process.env, DATABASE_URL: `postgresql://localhost/${DB}`, NEXT_TELEMETRY_DISABLED: '1' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'], ...opts });
const psql = (sql) => execFileSync('psql', ['-d', DB, '-v', 'ON_ERROR_STOP=1', '-Atqc', sql], { encoding: 'utf8' }).trim();

/** The committed airport extract, read for the expected labels (never sent anywhere). */
const AIRPORTS = new Map(JSON.parse(readFileSync(join(WEB, 'scripts/data/ourAirports.json'), 'utf8')).map((a) => [a.code, a]));
const place = (code) => AIRPORTS.get(code).city ?? AIRPORTS.get(code).name;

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
      VALUES ('tr1at-cred', '\\x00'::bytea, 0, 'bootstrap', (SELECT id FROM users WHERE is_owner));
    INSERT INTO auth_sessions (token_hash, credential_id, expires_at) VALUES ('${hash}', 'tr1at-cred', NOW() + interval '3 hours');
    DELETE FROM trips;`);
  const ann = Number(psql(`INSERT INTO household_members (display_name, pin_color) VALUES ('ZQRM Ann', 'teal') RETURNING id`));
  const program = Number(psql(`INSERT INTO loyalty_programs (name, kind, default_unit) VALUES ('ZQRM Air', 'airline', 'miles') RETURNING id`));
  const membership = Number(psql(`INSERT INTO loyalty_memberships (member_id, program_id) VALUES (${ann}, ${program}) RETURNING id`));
  return { token, ann, program, membership };
}

const mk = (name, start, end) => Number(psql(start === null
  ? `INSERT INTO trips (name, went) VALUES ('${name}', false) RETURNING id`
  : `INSERT INTO trips (name, precision, start_text, end_text, went) VALUES ('${name}', 'day', '${start}', '${end}', false) RETURNING id`));
const cityRow = (id, name, parentKind, code, point, day = null) =>
  `(${id}, 'city', '${code}', '${name}', '${parentKind}', ${point[0]}, ${point[1]}, 'geocoded', ${day ? `'${day}'` : 'NULL'}, true)`;
const CITY_COLS = '(trip_id, place_kind, place_code, place_name, parent_kind, lat, lon, geo_source, visited_on, on_list)';
const typed = (id, date, from, to, carrier = null, number = null) =>
  psql(`INSERT INTO trip_flights (trip_id, flight_date, origin, destination, carrier, flight_number) VALUES (${id}, '${date}', '${from}', '${to}', ${carrier ? `'${carrier}'` : 'NULL'}, ${number ? `'${number}'` : 'NULL'})`);
let legNo = 0;
const leg = (w, date, from, to, state = 'booked') => Number(psql(
  `INSERT INTO loyalty_segments (membership_id, program_id, confirmation_code, flight_date, origin, destination, carrier, flight_number, state, source)
   VALUES (${w.membership}, ${w.program}, 'ZQRM7K2', '${date}', '${from}', '${to}', 'ZQ', '${(legNo += 1) === 1 ? 7 : 100 + legNo}', '${state}', 'typed') RETURNING id`));

function seedAlpha(name, w) {
  const A = mk(name, '2087-06-01', '2087-06-10');
  psql(`INSERT INTO trip_places ${CITY_COLS} VALUES ${cityRow(A, 'Zqlyon', 'country', 'FR', [45.76, 4.84], '2087-06-03')};
        INSERT INTO trip_members (trip_id, member_id) VALUES (${A}, ${w.ann});`);
  typed(A, '2087-06-01', 'SFO', 'CDG');
  typed(A, '2087-06-10', 'FCO', 'SFO');
  return A;
}

function seedItems(w) {
  psql(`DELETE FROM trips; DELETE FROM loyalty_segments WHERE program_id = ${w.program};`);
  legNo = 0;
  const A = seedAlpha('ZQRM Alpha', w);
  const L1 = leg(w, '2087-06-05', 'CDG', 'FCO');
  psql(`INSERT INTO trip_flights (trip_id, segment_id) VALUES (${A}, ${L1})`);
  const L2 = leg(w, '2087-06-08', 'ORD', 'DEN');
  const L3 = leg(w, '2087-06-06', 'SFO', 'CDG', 'cancelled');
  const L4 = leg(w, '2087-06-20', 'CDG', 'FCO');
  const B = mk('ZQRM Bravo', '2087-07-02', '2087-07-02');
  typed(B, '2087-07-02', 'CDG', 'FCO');
  const C = mk('ZQRM Charlie', null, null);
  typed(C, '2087-08-01', 'ORD', 'DEN');
  const D = mk('ZQRM Delta', '2087-09-01', '2087-09-03');
  typed(D, '2087-09-01', 'ZQX', 'CDG');
  const E = mk('ZQRM Echo', '2087-10-01', '2087-10-01');
  typed(E, '2087-10-01', 'YYZ', 'ORD');
  psql(`
    INSERT INTO trip_places ${CITY_COLS} VALUES
      ${cityRow(B, 'Zqrome', 'country', 'IT', [41.9, 12.5], '2087-07-02')},
      ${cityRow(C, 'Zqchi', 'state', 'IL', [41.88, -87.63])},
      ${cityRow(D, 'Zqnice', 'country', 'FR', [43.7, 7.27], '2087-09-02')};
    INSERT INTO trip_members (trip_id, member_id) VALUES (${B}, ${w.ann}), (${C}, ${w.ann}), (${D}, ${w.ann}), (${E}, ${w.ann});`);
  return { A, B, C, D, E, L1, L2, L3, L4 };
}

async function waitFor(url, tries = 180) {
  for (let i = 0; i < tries; i++) {
    try { if ((await fetch(url)).status < 500) return; } catch { /* not up yet */ }
    await sleep(1000);
  }
  throw new Error(`timed out waiting for ${url}`);
}

/** A section's own HTML inside a page (the first `<section <attr>` to its closing tag). */
function sectionOf(html, attr) {
  const at = html.indexOf(`<section ${attr}`);
  if (at === -1) return null;
  return html.slice(at, html.indexOf('</section>', at) + '</section>'.length);
}

/** PF-11: page weight over plain HTTP with the session cookie. */
async function pageWeight(w) {
  psql(`DELETE FROM trips; DELETE FROM loyalty_segments WHERE program_id = ${w.program};`);
  legNo = 0;
  const A = seedAlpha('ZQRM Alpha weight', w);
  const L = leg(w, '2087-06-05', 'CDG', 'FCO');
  psql(`INSERT INTO trip_flights (trip_id, segment_id) VALUES (${A}, ${L})`);
  const F = mk('ZQRM Foxtrot', '2087-11-01', '2087-11-10');
  for (const [d, a, b, c, n] of [['2087-11-01', 'SFO', 'CDG', 'UA', '990'], ['2087-11-02', 'CDG', 'FCO', 'AF', '1404'], ['2087-11-04', 'FCO', 'ATL', 'DL', '65'],
    ['2087-11-06', 'ATL', 'ORD', 'DL', '1234'], ['2087-11-08', 'ORD', 'DEN', 'UA', '455'], ['2087-11-10', 'DEN', 'SFO', 'UA', '2020']]) typed(F, d, a, b, c, n);
  const get = async (id) => {
    const res = await fetch(`${BASE}/travel/${id}`, { headers: { cookie: `b8_session=${w.token}` } });
    const text = await res.text();
    return { status: res.status, bytes: Buffer.byteLength(text), route: sectionOf(text, 'data-trip-route'), flights: sectionOf(text, 'data-trip-flights'), text };
  };
  const full = await get(A);
  const fox = await get(F);
  psql(`DELETE FROM trip_flights WHERE trip_id = ${A}; DELETE FROM trip_places WHERE trip_id = ${A};`);
  const bare = await get(A);
  const hnl = AIRPORTS.get('HNL');
  const seen = {
    status: [full.status, fox.status, bare.status], bytes: { full: full.bytes, bare: bare.bytes, foxtrot: fox.bytes },
    routeSection: full.route ? Buffer.byteLength(full.route) : null, flightsSection: full.flights ? Buffer.byteLength(full.flights) : null,
    foxtrotFlightsSection: fox.flights ? Buffer.byteLength(fox.flights) : null, foxtrotRows: (fox.flights ?? '').split('data-trip-flight="').length - 1,
    diff: full.bytes - bare.bytes, bareHasRoute: bare.route !== null,
    hnlName: full.text.includes(hnl.name) || fox.text.includes(hnl.name), hnlCity: full.text.includes(hnl.city), code: full.text.includes('ZQRM7K2'),
  };
  console.log(`PROBE http PF-11 weight ${JSON.stringify(seen)}`);
  top('PF-11', seen.status.every((s) => s === 200), 'three 200 pages', seen);
  top('PF-11', seen.routeSection !== null && seen.flightsSection !== null && !seen.bareHasRoute, 'route and flights present, no route once flights and places are removed', seen);
  top('PF-11', seen.diff <= 140000, 'route present vs absent at most 140,000 bytes of page', seen);
  top('PF-11', seen.foxtrotRows === 6 && seen.foxtrotFlightsSection <= 25000, 'the Flights section with 6 typed flights at most 25,000 bytes', seen);
  top('PF-11', !seen.hnlName && !seen.hnlCity, 'no airport of another item (HNL) in the HTML', seen);
  top('PF-11', !seen.code, 'no confirmation code in the HTML', seen);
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
    if (url.pathname.startsWith('/api/v1/trips')) {
      const res = await real(input, init);
      window.__rec.push({ method: (init.method || 'GET').toUpperCase(), path: url.pathname, body: init.body ?? null, status: res.status });
      return res;
    }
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
  const until = async (id, expression, tries = 300) => {
    for (let i = 0; i < tries; i++) { if (await js(expression)) return; await sleep(50); }
    throw new Error(`${id} ${size}: never saw ${expression} — at ${await js('location.href')}: ${await js("document.body ? document.body.innerText.slice(0, 400) : '(no body)'")}`);
  };
  const go = async (path) => {
    await page.send('Page.navigate', { url: `${BASE}${path}` });
    await until(`load ${path}`, `document.readyState === 'complete' && !!document.querySelector('h1')`);
    await sleep(900);
    await js(HIDE_DEV);
  };
  const click = (sel) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('no ' + ${JSON.stringify(sel)} + ' at ' + location.pathname); el.click(); return true; })()`);
  const setVal = (sel, v) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('no ' + ${JSON.stringify(sel)});
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  const rec = () => js('window.__rec');
  const legend = () => js(`[...document.querySelectorAll('[data-route-stop]')].map((li) => [li.getAttribute('data-route-stop'), ...[...li.children].map((c) => c.textContent.trim()).filter(Boolean)].join(' '))`);
  const route = () => js(`(() => { const s = document.querySelector('[data-trip-route]'); if (!s) return null; const svg = s.querySelector('svg');
    return { frame: s.getAttribute('data-route-frame'), label: svg.getAttribute('aria-label'), dots: [...s.querySelectorAll('[data-route-dot]')].map((d) => d.getAttribute('data-stops')),
      arcs: [...s.querySelectorAll('[data-route-arc]')].map((a) => (a.hasAttribute('data-route-flight') ? 'flight' : 'place')),
      dashed: [...s.querySelectorAll('[data-route-flight]')].filter((a) => a.getAttribute('stroke-dasharray')).length,
      planes: s.querySelectorAll('[data-route-plane]').length, dirs: s.querySelectorAll('[data-route-dir]').length,
      dirOnFlight: s.querySelectorAll('[data-route-flight][data-route-dir]').length }; })()`);
  const flights = () => js(`[...document.querySelectorAll('[data-trip-flight]')].map((li) => ({ id: Number(li.getAttribute('data-trip-flight')), kind: li.getAttribute('data-flight-kind'),
    text: li.innerText.replace(/\\s+/g, ' ').trim(), inputs: li.querySelectorAll('input, select, textarea').length, edits: li.querySelectorAll('[data-flight-edit]').length,
    detach: !!li.querySelector('[data-flight-detach]'), remove: !!li.querySelector('[data-flight-remove]') }))`);
  const shoot = async (name) => {
    await js(`document.querySelector('[data-trip-flights]').scrollIntoView({ block: 'start' })`);
    await sleep(400);
    const clip = await js(`(() => { const a = document.querySelector('[data-trip-flights]').getBoundingClientRect(); const b = document.querySelector('[data-trip-route]').getBoundingClientRect();
      const y = Math.max(0, a.top - 12); return { x: 0, y, width: innerWidth, height: Math.min(b.bottom - a.top + 24, innerHeight - y), scale: 1 }; })()`);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip });
    const file = join(OUT, `${size}-${name}.png`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    say(`PF-16 shot ${name}`, file);
    assert('PF-16', data.length > 1000, 'a PNG was written', data.length);
  };

  await page.send('Page.enable');
  await page.send('Network.enable');
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER });
  await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await page.send('Emulation.setDeviceMetricsOverride', SIZES[size]);
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: phone, maxTouchPoints: phone ? 5 : 1 });
  await page.send('Emulation.setEmulatedMedia', { features: phone ? [{ name: 'display-mode', value: 'standalone' }] : [] });
  await page.send('Network.setCookie', { name: 'b8_session', value: w.token, domain: '127.0.0.1', path: '/' });

  // ─── PF-1 to PF-3, PF-9, PF-13: Alpha ───
  await go(`/travel/${it.A}`);
  const order = await js(`(() => { const f = document.querySelectorAll('[data-trip-flights]'); const r = document.querySelector('[data-trip-route]'); const where = document.querySelector('[data-item-where]');
    return { n: f.length, route: !!r, afterPlaces: !!where && f.length === 1 && !!(where.compareDocumentPosition(f[0]) & Node.DOCUMENT_POSITION_FOLLOWING),
      beforeRoute: f.length === 1 && !!r && !!(f[0].compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING), heading: f[0]?.querySelector('h2')?.innerText.trim() }; })()`);
  say('PF-1 order', order);
  assert('PF-1', order.n === 1 && order.heading.toLowerCase() === 'flights', 'one Flights section with its heading', order);
  assert('PF-1', order.afterPlaces && order.beforeRoute, 'after the Places box, before the Route', order);
  assert('PF-13', order.route, 'the happy path renders both sections', order);
  const rows = await flights();
  say('PF-1 rows', rows);
  assert('PF-1', rows.length === 3 && same(rows.map((r) => r.kind), ['typed', 'linked', 'typed']), 'three rows in date order: typed, linked, typed', rows);
  assert('PF-1', rows[0].text.startsWith('1 Jun 2087') && rows[1].text.startsWith('5 Jun 2087') && rows[2].text.startsWith('10 Jun 2087'), 'dates ascending', rows);
  assert('PF-1', rows[1].inputs === 0 && rows[1].edits === 0 && rows[1].detach && !rows[1].remove, 'the linked row has no edit control and a Detach', rows[1]);
  assert('PF-1', rows[0].edits === 4 && rows[0].remove, 'a typed row has its four field controls and a remove', rows[0]);
  const dom = await js(`document.documentElement.outerHTML`);
  assert('PF-1', !dom.includes('ZQRM7K2') && !dom.includes('M7K2'), 'no confirmation code in the DOM', dom.length);
  const a = await route();
  const lg = await legend();
  say('PF-2 legend', { legend: lg, label: a.label });
  const exp = ['1 1 🇺🇸 SFO · ' + place('SFO') + ' 1 Jun 2087', '2 2 🇫🇷 CDG · ' + place('CDG') + ' 1 Jun 2087', '3 3 🇫🇷 Zqlyon, France 3 Jun 2087',
    '4 4 🇫🇷 CDG · ' + place('CDG') + ' 5 Jun 2087', '5 5 🇮🇹 FCO · ' + place('FCO') + ' 5 Jun 2087', '6 6 🇺🇸 SFO · ' + place('SFO') + ' 10 Jun 2087'];
  assert('PF-2', same(lg, exp), 'legend 1 to 6 with CODE · City labels, flags and dates', { lg, exp });
  assert('PF-2', a.label === 'Route: 1 SFO, 2 CDG, 3 Zqlyon, 4 CDG, 5 FCO, 6 SFO', 'the svg aria-label', a.label);
  say('PF-3 marks', a);
  assert('PF-3', same(a.dots, ['1,6', '2,4', null, null]), 'four dots: 1,6 and 2,4 and two single', a.dots);
  assert('PF-3', same(a.arcs, ['flight', 'place', 'place', 'flight', 'flight']), 'five arcs: flight, place, place, flight, flight', a.arcs);
  assert('PF-3', a.dashed === 3 && a.planes === 3 && a.dirs === 2 && a.dirOnFlight === 0, '3 dashed flight arcs, 3 planes, 2 chevrons, none on a flight', a);
  const geo = await js(`(() => { const c = document.querySelector('[data-route-dot] circle').getBoundingClientRect(); const s = document.querySelector('[data-trip-route] svg').getBoundingClientRect();
    const p = document.querySelector('[data-route-plane]'); const m = p.getScreenCTM(); const scale = Math.hypot(m.a, m.b);
    return { dot: Math.round(c.width * 100) / 100, plane: Math.round(p.getBBox().width * scale * 100) / 100, svg: Math.round(s.width), iw: innerWidth, sw: document.documentElement.scrollWidth }; })()`);
  say('PF-9 geometry', geo);
  assert('PF-9', geo.dot >= 16 && geo.dot <= 26, 'dot diameter between 16 and 26 CSS px', geo);
  assert('PF-9', geo.plane >= 10 && geo.plane <= 20, 'plane glyph between 10 and 20 CSS px wide', geo);
  assert('PF-9', geo.svg <= 480 && geo.svg <= geo.iw, 'svg at most 480 px and the viewport', geo);
  assert('PF-10', geo.sw <= geo.iw, 'no sideways scroll with Flights and Route shown', geo);
  await shoot('alpha-flights-route');

  // ─── PF-4: Bravo, Charlie, Delta, Echo ───
  await go(`/travel/${it.B}`);
  const b = { ...(await route()), legend: await legend() };
  say('PF-4 Bravo', b);
  assert('PF-4', b.label === 'Route: 1 CDG, 2 FCO, 3 Zqrome' && same(b.arcs, ['flight', 'place']), 'Bravo: the flight first, then the city, no snapping', b);
  await go(`/travel/${it.C}`);
  const c = { ...(await route()), attach: await js(`!!document.querySelector('[data-flight-attach-open]')`), add: await js(`!!document.querySelector('[data-flight-add-open]')`) };
  say('PF-4 Charlie', c);
  assert('PF-4', c.label === 'Route: 1 ORD, 2 DEN, 3 Zqchi' && c.frame === 'us' && c.dashed === 1, 'Charlie: ORD, DEN, Zqchi on the US frame, the flight arc dashed', c);
  assert('PF-7', !c.attach && c.add, 'Charlie (undated) shows Add but no Attach', c);
  await go(`/travel/${it.D}`);
  const d = { ...(await route()), rows: await flights() };
  say('PF-4 Delta', d);
  assert('PF-4', d.rows.length === 1 && d.rows[0].text.includes('ZQX → CDG') && d.rows[0].text.includes(`ZQX → ${place('CDG')}`), 'Delta lists ZQX with no city', d.rows);
  assert('PF-4', d.label === 'Route: 1 CDG, 2 Zqnice' && same(d.arcs, ['place']) && d.dirs === 1 && d.planes === 0 && d.dashed === 0, 'Delta: CDG then Zqnice, a solid arc with a chevron', d);
  await go(`/travel/${it.E}`);
  const e = await route();
  say('PF-4 Echo', e);
  assert('PF-4', e.frame === 'world' && e.label === 'Route: 1 YYZ, 2 ORD', 'Echo: YYZ to ORD on the world frame', e);

  // ─── PF-8: refusals with no request ───
  await go(`/travel/${it.A}`);
  await js('window.__rec.length = 0; window.__marker = 1;');
  await click('[data-flight-add-open]');
  await until('add form', `!!document.querySelector('[data-flight-add]')`);
  const refusals = [];
  for (const [o, dst, car, num, want] of [['cdg', 'CDG', '', '', 'The two airports must differ.'], ['CD', 'FCO', '', '', 'An airport is three letters.'], ['CDG', 'NCE', 'ZQ', '', 'Add the airline and the flight number together, or neither.']]) {
    await setVal('[data-flight-add-date]', '2087-06-04');
    await setVal('[data-flight-add-origin]', o);
    await setVal('[data-flight-add-destination]', dst);
    await setVal('[data-flight-add-carrier]', car);
    await setVal('[data-flight-add-number]', num);
    await sleep(150);
    await click('[data-flight-add-save]');
    await sleep(300);
    const shown = await js(`document.querySelector('[data-flight-message]')?.innerText ?? null`);
    refusals.push({ o, dst, car, shown });
    assert('PF-8', shown === want, `the fixed sentence "${want}"`, shown);
  }
  const typedUpper = await js(`document.querySelector('[data-flight-add-origin]').value`);
  say('PF-8 refusals', { refusals, requests: (await rec()).length, typedUpper });
  assert('PF-8', (await rec()).length === 0, 'no request sent for any refusal', await rec());
  assert('PF-8', refusals[0] && typedUpper === 'CDG', 'an airport typed in lower case shows upper case', typedUpper);

  // ─── PF-5: add inline, then one-key PATCH ───
  await setVal('[data-flight-add-origin]', 'cdg');
  await setVal('[data-flight-add-destination]', 'nce');
  await setVal('[data-flight-add-carrier]', 'zq');
  await setVal('[data-flight-add-number]', '12');
  await sleep(150);
  await click('[data-flight-add-save]');
  await until('added row', `[...document.querySelectorAll('[data-trip-flight]')].some((li) => li.innerText.includes('NCE'))`);
  await until('route has NCE', `(document.querySelector('[data-trip-route] svg')?.getAttribute('aria-label') ?? '').includes('NCE')`);
  const posts = (await rec()).filter((r) => r.method === 'POST');
  const added = (await flights()).find((r) => r.text.includes('NCE'));
  say('PF-5 added', { posts, added, marker: await js('window.__marker === 1') });
  assert('PF-5', posts.length === 1 && posts[0].status === 201 && same(JSON.parse(posts[0].body), { date: '2087-06-04', origin: 'CDG', destination: 'NCE', carrier: 'ZQ', flightNumber: '12' }), 'one POST, 201, normalised body', posts);
  assert('PF-5', added && (await js('window.__marker === 1')), 'the row and the route updated without a reload', added);
  await click(`[data-trip-flight="${added.id}"] [data-flight-edit="flight"]`);
  await until('code edit', `!!document.querySelector('[data-flight-field="carrier"]')`);
  await setVal('[data-flight-field="carrier"]', 'dl');
  await sleep(150);
  await click('[data-flight-code-save]');
  await until('patched', `[...document.querySelectorAll('[data-trip-flight]')].some((li) => li.innerText.includes('DL 12'))`);
  const patches = (await rec()).filter((r) => r.method === 'PATCH');
  say('PF-5 patch', patches);
  assert('PF-5', patches.length === 1 && patches[0].status === 200 && same(JSON.parse(patches[0].body), { carrier: 'DL' }), 'one PATCH changing one key', patches);

  // ─── PF-6: remove with Undo, then detach ───
  await js('window.__rec.length = 0;');
  await click(`[data-trip-flight="${added.id}"] [data-flight-remove]`);
  await until('undo shown', `!!document.querySelector('[data-flight-undo]')`);
  await until('row gone', `![...document.querySelectorAll('[data-trip-flight]')].some((li) => li.innerText.includes('NCE'))`, 100);
  const dels = (await rec()).filter((r) => r.method === 'DELETE');
  assert('PF-6', dels.length === 1 && dels[0].status === 200, 'one DELETE', dels);
  await click('[data-flight-undo-button]');
  await until('row back', `[...document.querySelectorAll('[data-trip-flight]')].some((li) => li.innerText.includes('NCE'))`);
  const undoPost = (await rec()).filter((r) => r.method === 'POST');
  say('PF-6 undo', { dels, undoPost });
  assert('PF-6', undoPost.length === 1 && undoPost[0].status === 201 && same(JSON.parse(undoPost[0].body), { date: '2087-06-04', origin: 'CDG', destination: 'NCE', carrier: 'DL', flightNumber: '12' }), 'Undo re-POSTs the same fields and the flight returns', undoPost);
  await js('window.__rec.length = 0;');
  await click('[data-flight-kind="linked"] [data-flight-detach]');
  await until('detached', `!document.querySelector('[data-flight-kind="linked"]')`);
  const detach = (await rec()).filter((r) => r.method === 'DELETE');
  const undoAfterDetach = await js(`!!document.querySelector('[data-flight-undo]')`);
  const legRead = await js(`fetch('/api/v1/trips/${it.A}/flights/candidates').then((r) => r.json())`);
  const legIds = legRead.data.legs.map((l) => l.id);
  say('PF-6 detach', { detach, undoAfterDetach, legIds, legRow: psql(`SELECT state FROM loyalty_segments WHERE id = ${it.L1}`) });
  assert('PF-6', detach.length === 1 && detach[0].status === 200 && !undoAfterDetach, 'one DELETE, no Undo for a detach', { detach, undoAfterDetach });
  assert('PF-6', legIds.includes(it.L1) && psql(`SELECT state FROM loyalty_segments WHERE id = ${it.L1}`) === 'booked', 'the leg is still in Nights & Miles (listed again by the API)', legIds);

  // ─── PF-7: attach ───
  await click('[data-flight-attach-open]');
  await until('candidates', `document.querySelectorAll('[data-flight-candidate]').length > 0`);
  const offered = await js(`[...document.querySelectorAll('[data-flight-candidate]')].map((li) => Number(li.getAttribute('data-flight-candidate')))`);
  say('PF-7 offered', { offered, L1: it.L1, L2: it.L2, L3: it.L3, L4: it.L4 });
  assert('PF-7', same([...offered].sort((x, y) => x - y), [it.L1, it.L2].sort((x, y) => x - y)), 'only in-window unattached booked legs (no cancelled, no out-of-window)', offered);
  await click(`[data-flight-candidate="${it.L1}"] [data-flight-attach-leg]`);
  await until('linked back', `!!document.querySelector('[data-flight-kind="linked"]')`);
  assert('PF-7', (await rec()).some((r) => r.method === 'POST' && r.path.endsWith('/attach') && r.status === 201), 'attach works (201)', await rec());

  // ─── PF-10: the phone layout with everything open ───
  const nce = (await flights()).find((r) => r.text.includes('NCE'));
  await click(`[data-trip-flight="${nce.id}"] [data-flight-remove]`);
  await until('undo shown again', `!!document.querySelector('[data-flight-undo]')`);
  if (!(await js(`!!document.querySelector('[data-flight-add]')`))) await click('[data-flight-add-open]');
  if (!(await js(`!!document.querySelector('[data-flight-attach]')`))) await click('[data-flight-attach-open]');
  await sleep(500);
  const layout = await js(`(() => { const s = document.querySelector('[data-trip-flights]');
    const controls = [...s.querySelectorAll('button, input, select')].filter((el) => el.offsetParent !== null).map((el) => ({ tag: el.tagName, h: Math.round(el.getBoundingClientRect().height), name: el.getAttribute('aria-label') || el.innerText.trim().slice(0, 20) || el.getAttribute('data-flight-add-date') }));
    const fonts = [...s.querySelectorAll('input, select')].map((el) => parseFloat(getComputedStyle(el).fontSize));
    const vis = [...s.querySelectorAll('[data-flight-remove], [data-flight-detach]')].map((el) => { const st = getComputedStyle(el); return st.opacity !== '0' && st.visibility !== 'hidden' && el.getBoundingClientRect().width > 0; });
    return { sw: document.documentElement.scrollWidth, iw: innerWidth, undo: !!s.querySelector('[data-flight-undo]'), add: !!s.querySelector('[data-flight-add]'), attach: !!s.querySelector('[data-flight-attach]'),
      minH: Math.min(...controls.map((c) => c.h)), short: controls.filter((c) => c.h < 44), minFont: Math.min(...fonts), visible: vis }; })()`);
  say('PF-10 layout', layout);
  assert('PF-10', layout.undo && layout.add && layout.attach, 'the add form, an Undo and the attach list are all open', layout);
  assert('PF-10', layout.sw <= layout.iw, 'no sideways scroll with everything open', layout);
  assert('PF-10', layout.visible.length >= 3 && layout.visible.every(Boolean), '× and Detach visible without hover', layout.visible);
  if (phone) {
    assert('PF-10', layout.short.length === 0, 'every button and input in the section at least 44 px tall', layout.short);
    assert('PF-10', layout.minFont >= 16, 'every input at least 16 px', layout.minFont);
  }

  // ─── PF-15: a period edit leaves the flights ───
  const before = await flights();
  const periodPatch = await js(`fetch('/api/v1/trips/${it.A}', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ precision: 'day', start: '2087-06-08', end: '2087-06-10' }) }).then((r) => r.status)`);
  await go(`/travel/${it.A}`);
  const afterRows = await flights();
  const afterRoute = await route();
  say('PF-15 period edit', { periodPatch, before: before.map((r) => r.id), after: afterRows.map((r) => r.id), label: afterRoute?.label });
  assert('PF-15', periodPatch === 200 && same(afterRows.map((r) => r.id), before.map((r) => r.id)), 'every flight still listed after the period edit', { before, afterRows });
  assert('PF-15', afterRoute !== null && afterRoute.label.startsWith('Route: 1 SFO, 2 CDG'), 'the stranded SFO-CDG flight still drawn', afterRoute);

  // ─── PF-12: same-origin requests only ───
  const foreign = page.requests.filter((u) => !u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:'));
  say('PF-12 requests', { total: page.requests.length, foreign });
  assert('PF-12', page.requests.length > 0 && foreign.length === 0, 'every request same-origin', foreign);

  // ─── PF-14: deleting the item ───
  const del = await js(`fetch('/api/v1/trips/${it.A}', { method: 'DELETE' }).then((r) => r.status)`);
  const left = { del, flights: Number(psql(`SELECT COUNT(*) FROM trip_flights WHERE trip_id = ${it.A}`)), legs: Number(psql(`SELECT COUNT(*) FROM loyalty_segments WHERE id IN (${it.L1}, ${it.L2})`)) };
  const miles = await js(`fetch('/travel/miles?tab=trips').then((r) => r.text())`);
  left.milesListsLeg = miles.includes('CDG') && miles.includes('FCO');
  say('PF-14 delete', left);
  assert('PF-14', left.del === 200 && left.flights === 0, 'the item and its typed flights and attachments are gone', left);
  assert('PF-14', left.legs === 2 && left.milesListsLeg, 'the legs remain and Nights & Miles still lists them', left);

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
  profile = mkdtempSync(join(tmpdir(), 'tr1at-chrome-'));
  chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
  await waitFor(`${BASE}/login`);
  await waitFor(`http://127.0.0.1:${CDP_PORT}/json/version`);
  for (const p of ['/travel', '/travel/1', '/travel/miles?tab=trips']) await fetch(`${BASE}${p}`, { headers: { cookie: `b8_session=${w.token}` } });
  await pageWeight(w);
  for (const size of Object.keys(SIZES)) await check(size, w);
  console.log(`PNGs in ${OUT}`);
  if (checks < 70) throw new Error(`only ${checks} checks ran`);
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
