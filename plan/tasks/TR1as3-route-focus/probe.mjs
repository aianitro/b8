#!/usr/bin/env node
// TR1as3 — the focused Route map of /travel/[id] in a real browser (SPEC.md acceptance #13, "Probe checks" FE-1 to FE-16),
// at 1440 px and at 390 px with touch and the installed-app display mode.
//
//   rm -rf apps/web/.next/dev && node plan/tasks/TR1as3-route-focus/probe.mjs               (from the repo root)
//   TR1AS3_HEAD=1 node plan/tasks/TR1as3-route-focus/probe.mjs     (before-evidence: FE-5 only, expected to FAIL on HEAD)
//
// Adapted from `plan/tasks/TR1at-trip-flights/probe.mjs`: a throwaway database made and dropped by name (`b8_tr1as3_screens`,
// never read from the environment), the demo seed, a minted session, and headless Chrome over its DevTools protocol (web port
// 3199, CDP port 9339). The DevTools network domain records every request the page makes (FE-16).
//
// FABRICATED DATA ONLY. The demo seed's trips are deleted; the member `ZQRM Ann`, the household's one fare-watch home airport
// (the public code SFO) and two items are made afresh for each viewport:
//   ZQRM East  2087-06-01 to 2087-06-05 (day), Air from SFO, five cities in US states, one a day: Zqboston (MA), Zqprov (RI),
//              Zqnewhaven (CT), Zqnyc (NY), Zqphilly (PA) -> 1 SFO, 2 to 6 the towns, 7 SFO; focus fires
//   ZQRM Road  the same five cities, untyped -> 1 to 5, one ground group, no focus
// Every date is a literal far from today; the probe reads no clock. The first failed assertion throws; the process exits
// non-zero after cleaning up. Every observation is one `PROBE` line for EVIDENCE.md. PNGs go to `TR1AS3_SHOTS` or a new
// temporary directory, never the repo.

import { spawn, execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const WEB = join(ROOT, 'apps/web');
const OUT = process.env.TR1AS3_SHOTS ?? mkdtempSync(join(tmpdir(), 'tr1as3-shots-'));
const HEAD_MODE = process.env.TR1AS3_HEAD === '1';
const DB = 'b8_tr1as3_screens';
const PORT = 3199;
const CDP_PORT = 9339;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const env = { ...process.env, DATABASE_URL: `postgresql://localhost/${DB}`, NEXT_TELEMETRY_DISABLED: '1' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'], ...opts });
const psql = (sql) => execFileSync('psql', ['-d', DB, '-v', 'ON_ERROR_STOP=1', '-Atqc', sql], { encoding: 'utf8' }).trim();

let checks = 0;
const covered = { desktop: new Set(), phone: new Set() };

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
      VALUES ('tr1as3-cred', '\\x00'::bytea, 0, 'bootstrap', (SELECT id FROM users WHERE is_owner));
    INSERT INTO auth_sessions (token_hash, credential_id, expires_at) VALUES ('${hash}', 'tr1as3-cred', NOW() + interval '3 hours');
    DELETE FROM trips;
    INSERT INTO fare_settings (home_airports) VALUES ('{SFO}')
      ON CONFLICT (singleton) DO UPDATE SET home_airports = EXCLUDED.home_airports;`);
  const ann = Number(psql(`INSERT INTO household_members (display_name, pin_color) VALUES ('ZQRM Ann', 'teal') RETURNING id`));
  return { token, ann };
}

const CITIES = [
  ['Zqboston', 'MA', 42.36, -71.06, '2087-06-01'],
  ['Zqprov', 'RI', 41.82, -71.41, '2087-06-02'],
  ['Zqnewhaven', 'CT', 41.31, -72.93, '2087-06-03'],
  ['Zqnyc', 'NY', 40.71, -74.0, '2087-06-04'],
  ['Zqphilly', 'PA', 39.95, -75.17, '2087-06-05'],
];
const CITY_COLS = '(trip_id, place_kind, place_code, place_name, parent_kind, lat, lon, geo_source, visited_on, on_list)';
function seedItem(name, w, air) {
  const id = Number(psql(`INSERT INTO trips (name, precision, start_text, end_text, went${air ? ', trip_mode, departure_airport' : ''})
    VALUES ('${name}', 'day', '2087-06-01', '2087-06-05', false${air ? ", 'air', 'SFO'" : ''}) RETURNING id`));
  psql(`INSERT INTO trip_places ${CITY_COLS} VALUES ${CITIES.map(([n, s, lat, lon, d]) => `(${id}, 'city', '${s}', '${n}', 'state', ${lat}, ${lon}, 'geocoded', '${d}', true)`).join(', ')};
        INSERT INTO trip_members (trip_id, member_id) VALUES (${id}, ${w.ann});`);
  return id;
}
function seedItems(w) {
  psql('DELETE FROM trips;');
  return { E: seedItem('ZQRM East', w, true), R: seedItem('ZQRM Road', w, false) };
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

/** FE-14: page weight over plain HTTP with the session cookie. */
async function pageWeight(w) {
  const it = seedItems(w);
  const get = async (id) => {
    const res = await fetch(`${BASE}/travel/${id}`, { headers: { cookie: `b8_session=${w.token}` } });
    const text = await res.text();
    return { status: res.status, bytes: Buffer.byteLength(text), route: sectionOf(text, 'data-trip-route') };
  };
  const east = await get(it.E);
  const road = await get(it.R);
  psql(`DELETE FROM trip_places WHERE trip_id = ${it.E}; UPDATE trips SET trip_mode = NULL, departure_airport = NULL WHERE id = ${it.E};`);
  const bare = await get(it.E);
  const insetAt = east.route ? east.route.indexOf('<div data-route-inset') : -1;
  const inset = insetAt === -1 ? null : east.route.slice(insetAt, east.route.indexOf('</div>', insetAt) + '</div>'.length);
  const seen = {
    status: [east.status, road.status, bare.status], section: east.route ? Buffer.byteLength(east.route) : null, inset: inset ? Buffer.byteLength(inset) : null,
    page: { east: east.bytes, road: road.bytes, bare: bare.bytes }, diffVsAbsent: east.bytes - bare.bytes, diffVsUnfocused: east.bytes - road.bytes, bareHasRoute: bare.route !== null,
  };
  console.log(`PROBE http FE-14 weight ${JSON.stringify(seen)}`);
  const ok = (what, cond) => { if (!cond) throw new Error(`FE-14: ${what} — saw ${JSON.stringify(seen)}`); checks += 1; };
  ok('all three pages answer 200', seen.status.every((s) => s === 200));
  ok('the section is at most 60,000 bytes', seen.section !== null && seen.section <= 60_000);
  ok('the inset is at most 14,000 bytes', seen.inset !== null && seen.inset <= 14_000);
  ok('route present vs absent differs by at most 140,000 bytes', !seen.bareHasRoute && seen.diffVsAbsent <= 140_000);
  ok('focused vs unfocused differs by at most 140,000 bytes', Math.abs(seen.diffVsUnfocused) <= 140_000);
  for (const s of Object.keys(covered)) covered[s].add('FE-14');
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
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rectsMeet = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** FE-5's measure in the page: the closest pair of dot circles against one diameter, in CSS px. */
const DOT_SPACING = `(() => { const cs = [...document.querySelectorAll('[data-trip-route] [data-route-dot] circle')].map((c) => c.getBoundingClientRect());
  let min = Infinity; for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const d = Math.hypot((cs[i].left + cs[i].right) / 2 - (cs[j].left + cs[j].right) / 2, (cs[i].top + cs[i].bottom) / 2 - (cs[j].top + cs[j].bottom) / 2); if (d < min) min = d; }
  return { dots: cs.length, minDistance: Math.round(min * 100) / 100, diameter: cs.length ? Math.round(cs[0].width * 100) / 100 : null }; })()`;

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
    covered[size].add(id);
  };
  const say = (id, value) => console.log(`PROBE ${size} ${id} ${JSON.stringify(value)}`);
  const until = async (id, expression, tries = 300) => {
    for (let i = 0; i < tries; i++) { if (await js(expression)) return; await sleep(50); }
    throw new Error(`${id} ${size}: never saw ${expression}`);
  };
  const go = async (path) => {
    await page.send('Page.navigate', { url: `${BASE}${path}` });
    await until(`load ${path}`, `document.readyState === 'complete' && !!document.querySelector('h1')`);
    await sleep(900);
    await js(HIDE_DEV);
  };
  const click = (sel) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('no ' + ${JSON.stringify(sel)}); el.click(); return true; })()`);

  await page.send('Page.enable');
  await page.send('Network.enable');
  await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await page.send('Emulation.setDeviceMetricsOverride', SIZES[size]);
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: phone, maxTouchPoints: phone ? 5 : 1 });
  await page.send('Emulation.setEmulatedMedia', { features: phone ? [{ name: 'display-mode', value: 'standalone' }] : [] });
  await page.send('Network.setCookie', { name: 'b8_session', value: w.token, domain: '127.0.0.1', path: '/' });

  await go(`/travel/${it.E}`);
  await js(`document.querySelector('[data-trip-route]').scrollIntoView({ block: 'center' })`);
  await sleep(300);

  if (HEAD_MODE) {
    const spacing = await js(DOT_SPACING);
    say('FE-5 HEAD spacing', spacing);
    page.close();
    return spacing.minDistance >= spacing.diameter;
  }

  // ─── FE-1, FE-2, FE-3, FE-10 ───
  const m = await js(`(() => { const s = document.querySelector('[data-trip-route]'); const svg = s.querySelector('svg');
    const vb = svg.getAttribute('viewBox').split(' ').map(Number);
    return { focus: document.querySelectorAll('[data-route-focus]').length, label: svg.getAttribute('aria-label'), vb,
      dots: [...s.querySelectorAll('[data-route-dot] text')].map((t) => t.textContent),
      edges: [...s.querySelectorAll('[data-route-edge]')].map((g) => ({ stops: g.getAttribute('data-stops'), label: g.querySelector('text').textContent, anchor: g.querySelector('text').getAttribute('text-anchor') })),
      dirs: s.querySelectorAll('[data-route-dir]').length, planes: s.querySelectorAll('[data-route-plane]').length, arcs: s.querySelectorAll('[data-route-arc]').length,
      dashedEdges: [...s.querySelectorAll('[data-route-edge-arc]')].filter((a) => a.hasAttribute('stroke-dasharray') && a.hasAttribute('data-route-flight')).length }; })()`);
  say('FE-1 model', m);
  assert('FE-1', m.focus === 1, 'exactly one [data-route-focus]', m.focus);
  assert('FE-1', same(m.dots, ['2', '3', '4', '5', '6']), 'five dots 2 to 6, none 1 or 7', m.dots);
  assert('FE-2', m.edges.length === 2 && m.edges.every((e) => e.stops === '1,7' && e.label === 'SFO'), 'two edge marks, 1,7, labelled SFO', m.edges);
  // The left side's label is anchored at its start (F7), so both marks are on the west side.
  assert('FE-2', m.edges.every((e) => e.anchor === 'start'), 'both marks on the left (west) side', m.edges);
  assert('FE-2', m.dirs === 4 && m.dashedEdges === 2, '4 chevrons and 2 dashed edge arcs', m);
  assert('FE-2', m.arcs === m.dirs + m.planes + m.edges.length, 'arcs = dir + plane + edge', m);
  assert('FE-3', m.vb[2] <= 200 && m.vb[2] / m.vb[3] >= 1 && m.vb[2] / m.vb[3] <= 2, 'viewBox at most 200 wide, aspect within [1, 2]', m.vb);
  assert('FE-10', m.label === 'Route: 1 SFO, 2 Zqboston, 3 Zqprov, 4 Zqnewhaven, 5 Zqnyc, 6 Zqphilly, 7 SFO', 'aria-label over all seven stops', m.label);

  // ─── FE-4 label fit and size ───
  const fit = await js(`(() => { const svg = document.querySelector('[data-trip-route] svg'); const vb = svg.getAttribute('viewBox').split(' ').map(Number); const u = vb[2] / 480;
    const px = svg.getBoundingClientRect().width / vb[2];
    return [...svg.querySelectorAll('[data-route-edge] text')].map((t) => { const b = t.getBBox();
      return { inside: b.x >= vb[0] - 0.5 * u && b.y >= vb[1] - 0.5 * u && b.x + b.width <= vb[0] + vb[2] + 0.5 * u && b.y + b.height <= vb[1] + vb[3] + 0.5 * u,
        box: [b.x, b.y, b.width, b.height].map((n) => Math.round(n * 100) / 100), fontPx: Math.round(Number(t.getAttribute('font-size')) * px * 100) / 100 }; }); })()`);
  say('FE-4 labels', fit);
  assert('FE-4', fit.length === 2 && fit.every((f) => f.inside), 'every edge label lies inside the viewBox', fit);
  assert('FE-4', fit.every((f) => f.fontPx >= 9), 'label font at least 9 CSS px', fit);

  // ─── FE-5 dots do not overlap ───
  const spacing = await js(DOT_SPACING);
  say('FE-5 spacing', spacing);
  assert('FE-5', spacing.dots === 5 && spacing.minDistance >= spacing.diameter, 'every pair of dots at least one diameter apart', spacing);

  // ─── FE-6, FE-7 inset ───
  const inset = await js(`(() => { const s = document.querySelector('[data-trip-route]'); const el = s.querySelector('[data-route-inset]'); if (!el) return null;
    const r = el.getBoundingClientRect(); const svg = s.querySelector('svg'); const sv = svg.getBoundingClientRect();
    const box = (x) => { const b = x.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom }; };
    const iv = el.querySelector('svg').getAttribute('viewBox').split(' ').map(Number); const mv = svg.getAttribute('viewBox').split(' ').map(Number);
    const rect = el.querySelector('[data-inset-focus]');
    return { corner: el.getAttribute('data-corner'), rect: box(el), width: r.width, svgWidth: sv.width, pe: getComputedStyle(el).pointerEvents,
      firstSvgIsMap: s.querySelector('[data-route-zoom] svg') === svg, nested: !!svg.querySelector('[data-route-inset]'),
      dots: [...s.querySelectorAll('[data-route-dot] circle')].map(box), marks: [...s.querySelectorAll('[data-route-edge]')].map(box), buttons: [...s.querySelectorAll('[data-zoom]')].map(box),
      insetDots: el.querySelectorAll('[data-inset-dot]').length, rectRatio: Number(rect.getAttribute('width')) / iv[2], cropRatio: mv[2] / iv[2] }; })()`);
  say('FE-6 inset', inset);
  assert('FE-6', inset !== null && ['bl', 'br', 'tl'].includes(inset.corner), 'an inset in bl, br or tl', inset && inset.corner);
  assert('FE-6', Math.abs(inset.width - 0.2 * inset.svgWidth) <= 1 && inset.width >= (phone ? 68 : 90), 'width 20 % of the svg (at least 90 px desktop, 68 px phone)', inset);
  assert('FE-6', inset.pe === 'none' && inset.firstSvgIsMap && !inset.nested, 'pointer-events none, after and outside the main svg', inset);
  assert('FE-6', ![...inset.dots, ...inset.marks, ...inset.buttons].some((b) => rectsMeet(inset.rect, b)), 'meets no dot, edge mark or zoom button', inset);
  assert('FE-7', inset.insetDots === 6, 'six inset dots', inset.insetDots);
  assert('FE-7', Math.abs(inset.rectRatio - inset.cropRatio) <= 0.005, 'focus rect / inset width = Gb / F', inset);

  // ─── FE-8 tooltip on an edge mark ───
  const at = await js(`(() => { const g = document.querySelector('[data-route-edge] [data-edge-glyph]'); const b = g.getBoundingClientRect(); return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 }; })()`);
  if (phone) {
    await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y }] });
    await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x - 30, y: at.y - 30 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y });
  }
  await until('tip', `!!document.querySelector('[data-route-tip]')`, 60);
  const tip = await js(`(() => { const t = document.querySelector('[data-route-tip]'); return { key: t.getAttribute('data-route-tip'), text: t.innerText.replace(/\\s+/g, ' ').trim(), links: t.querySelectorAll('a').length }; })()`);
  say('FE-8 tip', tip);
  assert('FE-8', tip.key === '1,7' && /\b1\b/.test(tip.text) && /\b7\b/.test(tip.text) && tip.text.includes('SFO') && tip.links === 0, 'the tip names 1 and 7 at SFO, no link', tip);
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await until('tip gone', `!document.querySelector('[data-route-tip]')`, 60);
  assert('FE-8', true, 'Escape hides the tip', null);

  // ─── FE-9 zoom ───
  const zstate = `(() => { const s = document.querySelector('[data-trip-route]'); const svg = s.querySelector('svg'); const ins = s.querySelector('[data-route-inset]').getBoundingClientRect();
    const w = (el) => Math.round(el.getBoundingClientRect().width * 100) / 100;
    return { vb: svg.getAttribute('viewBox'), out: s.querySelector('[data-zoom="out"]').disabled, dot: w(s.querySelector('[data-route-dot] circle')),
      glyph: w(s.querySelector('[data-edge-glyph]')), edgeT: [...s.querySelectorAll('[data-route-edge]')].map((g) => g.getAttribute('transform')),
      inset: [ins.left, ins.top, ins.width, ins.height].map((n) => Math.round(n * 100) / 100), insetVb: s.querySelector('[data-route-inset] svg').getAttribute('viewBox') }; })()`;
  const z0 = await js(zstate);
  assert('FE-9', z0.out === true, 'zoom-out disabled at 1x', z0);
  // A wheel zoom-out at 1x cannot widen the view.
  const mid = await js(`(() => { const b = document.querySelector('[data-trip-route] svg').getBoundingClientRect(); return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 }; })()`);
  await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: mid.x, y: mid.y, deltaX: 0, deltaY: 400, modifiers: 2 });
  await sleep(300);
  const zWheel = await js(zstate);
  assert('FE-9', zWheel.vb === z0.vb, 'zooming out at 1x leaves the load viewBox', { z0: z0.vb, after: zWheel.vb });
  await click('[data-trip-route] [data-zoom="in"]');
  await sleep(300);
  const z1 = await js(zstate);
  say('FE-9 zoom', { z0, z1 });
  const w0 = Number(z0.vb.split(' ')[2]);
  const w1 = Number(z1.vb.split(' ')[2]);
  assert('FE-9', Math.abs(w1 - w0 / 2) < 1e-6, 'zoom-in halves the viewBox width', { w0, w1 });
  assert('FE-9', Math.abs(z1.dot - z0.dot) <= 1 && Math.abs(z1.glyph - z0.glyph) <= 1, 'dots and edge glyphs keep their size', { z0, z1 });
  assert('FE-9', same(z1.inset, z0.inset) && z1.insetVb === z0.insetVb, 'the inset is unchanged by zoom', { z0: z0.inset, z1: z1.inset });
  assert('FE-9', z1.edgeT.every((t) => t !== null && t.includes('scale(0.5)')), 'edge marks are counter-scaled', z1.edgeT);
  await click('[data-trip-route] [data-zoom="reset"]');
  await sleep(300);
  const z2 = await js(zstate);
  assert('FE-9', z2.vb === z0.vb && same(z2.edgeT, z0.edgeT) && z2.out === true, 'reset restores the load viewBox and the marks', { z0, z2 });

  // ─── FE-11 Places box numbers ───
  const places = await js(`[...document.querySelectorAll('[data-item-city]')].map((li) => [li.querySelector('[data-place-stop]')?.getAttribute('data-place-stop') ?? null, li.innerText.replace(/\\s+/g, ' ').trim()])`);
  say('FE-11 places', places);
  assert('FE-11', places.length === 5 && same(places.map((p) => p[0]).sort(), ['2', '3', '4', '5', '6']), 'the five city lines carry 2 to 6', places);
  assert('FE-11', places.every((p) => p[0] !== '1' && p[0] !== '7'), 'no line shows 1 or 7', places);

  // ─── FE-13 layout ───
  const lay = await js(`(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, svg: document.querySelector('[data-trip-route] svg').getBoundingClientRect().width }))()`);
  say('FE-13 layout', lay);
  assert('FE-13', lay.sw <= lay.iw && lay.svg <= 480, 'no sideways scroll, svg at most 480 px', lay);

  // ─── FE-16 screenshot ───
  await js(`document.querySelector('[data-trip-route]').scrollIntoView({ block: 'center' })`);
  await sleep(400);
  const clip = await js(`(() => { const b = document.querySelector('[data-trip-route]').getBoundingClientRect(); return { x: 0, y: Math.max(0, b.top - 12), width: innerWidth, height: Math.min(b.height + 24, innerHeight), scale: 1 }; })()`);
  const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip });
  const file = join(OUT, `${size}-east-route.png`);
  writeFileSync(file, Buffer.from(data, 'base64'));
  say('FE-16 shot', file);
  assert('FE-16', data.length > 1000, 'a PNG was written', data.length);

  // ─── FE-15 inline edit: untyped removes the focus, Air brings it back, no reload ───
  await js('window.__marker = 1;');
  await click('[data-item-mode] [data-trip-mode-option="none"] input');
  await until('focus gone', `!document.querySelector('[data-route-focus]') && !!document.querySelector('[data-trip-route]')`, 300);
  const off = await js(`({ inset: !!document.querySelector('[data-route-inset]'), edge: !!document.querySelector('[data-route-edge]'), marker: window.__marker === 1,
    dots: [...document.querySelectorAll('[data-trip-route] [data-route-dot] text')].map((t) => t.textContent) })`);
  say('FE-15 untyped', off);
  assert('FE-15', !off.inset && !off.edge && off.marker && same(off.dots, ['1', '2', '3', '4', '5']), 'untyped: no focus, inset or edge; no reload', off);
  await click('[data-item-mode] [data-trip-mode-option="air"] input');
  await until('focus back', `!!document.querySelector('[data-route-focus]')`, 300);
  const on = await js(`({ inset: !!document.querySelector('[data-route-inset]'), edges: document.querySelectorAll('[data-route-edge]').length, marker: window.__marker === 1, mode: document.querySelector('[data-trip-airport]')?.value ?? '' })`);
  say('FE-15 air again', on);
  assert('FE-15', on.inset && on.edges === 2 && on.marker && on.mode === 'SFO', 'Air again: focus, inset and two marks return, airport SFO, no reload', on);

  // ─── FE-12 Road ───
  await go(`/travel/${it.R}`);
  const road = await js(`(() => { const s = document.querySelector('[data-trip-route]'); const svg = s.querySelector('svg');
    return { focus: !!document.querySelector('[data-route-focus]'), inset: !!s.querySelector('[data-route-inset]'), edge: !!s.querySelector('[data-route-edge]'), vb: svg.getAttribute('viewBox'),
      dots: [...s.querySelectorAll('[data-route-dot]')].map((d) => [d.querySelector('text').textContent, d.querySelector('circle').getAttribute('cx'), d.querySelector('circle').getAttribute('cy')]) }; })()`);
  say('FE-12 road', road);
  assert('FE-12', !road.focus && !road.inset && !road.edge, 'Road: no focus, inset or edge', road);
  // HEAD's values, recorded in EVIDENCE.md ("HEAD pins", ROAD).
  assert('FE-12', road.vb === '810.4 136.44 115.2 115.2', "Road's viewBox is HEAD's", road.vb);
  assert('FE-12', same(road.dots, [['1', '892.49', '162.52'], ['2', '890.27', '174.59'], ['3', '870.57', '190.45'], ['4', '857.6', '206.28'], ['5', '843.52', '225.55']]), "Road's dots are HEAD's", road.dots);

  // ─── FE-16 same-origin requests only ───
  const foreign = page.requests.filter((u) => !u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:'));
  say('FE-16 requests', { total: page.requests.length, foreign });
  assert('FE-16', foreign.length === 0, 'no request to any other host (no map or tile host)', foreign);

  page.close();
  console.log(`PROBE ${size} OK`);
  return true;
}

let w;
let server;
let chrome;
let profile;
try {
  w = prepareDatabase();
  mkdirSync(OUT, { recursive: true });
  server = spawn('npx', ['next', 'dev', '-H', '127.0.0.1', '-p', String(PORT)], { cwd: WEB, env, stdio: 'ignore', detached: true });
  profile = mkdtempSync(join(tmpdir(), 'tr1as3-chrome-'));
  chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
  await waitFor(`${BASE}/login`);
  await waitFor(`http://127.0.0.1:${CDP_PORT}/json/version`);
  for (const p of ['/travel', '/travel/1']) await fetch(`${BASE}${p}`, { headers: { cookie: `b8_session=${w.token}` } });
  if (HEAD_MODE) {
    const results = [];
    for (const size of Object.keys(SIZES)) results.push(await check(size, w));
    // Before-evidence: on HEAD the check must FAIL (overlapping dots) at both viewports.
    console.log(results.every((ok) => !ok) ? 'PROBE HEAD FE-5 FAILED AS EXPECTED at both viewports' : `PROBE HEAD FE-5 UNEXPECTEDLY PASSED ${JSON.stringify(results)}`);
    if (!results.every((ok) => !ok)) process.exitCode = 1;
  } else {
    await pageWeight(w);
    for (const size of Object.keys(SIZES)) await check(size, w);
    console.log(`PNGs in ${OUT}`);
    const want = Array.from({ length: 16 }, (_, i) => `FE-${i + 1}`);
    for (const size of Object.keys(covered)) {
      const missing = want.filter((id) => !covered[size].has(id));
      if (missing.length > 0) throw new Error(`${size} did not cover ${missing.join(', ')}`);
    }
    if (checks < 40) throw new Error(`only ${checks} checks ran`);
    console.log(`PROBE OK ${checks} checks`);
  }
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
