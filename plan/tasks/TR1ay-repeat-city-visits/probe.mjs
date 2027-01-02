#!/usr/bin/env node
// TR1ay — a city held more than once on one travel item, in a real browser (SPEC.md "Evidence required", the headless probe),
// at 1440 px and at 390 px with touch and the installed-app display mode.
//
//   rm -rf apps/web/.next/dev && node plan/tasks/TR1ay-repeat-city-visits/probe.mjs     (from the repo root)
//
// Adapted from `plan/tasks/TR1u-place-visit-date/probe.mjs`: a throwaway database made and dropped by name
// (`b8_tr1ay_screens`, never read from the environment), the demo seed, a minted session, and headless Chrome over its
// DevTools protocol (web port 3197, CDP port 9337). FABRICATED DATA ONLY: member `ZQTR1AY Ann`, towns `Zqparis` and
// `Zqlyon`, and for the adder one bundled-list city picked by the search route and never printed (no real town reaches the
// output). Items are inserted by SQL for each viewport (the previous viewport's are deleted first):
//   P  Paris, Lyon, Paris: a day item in March 2026, Zqparis on the 14th to 16th and on the 22nd, Zqlyon on the 17th, all with
//      points, so the Route draws three stops;
//   Q  one bundled city held once, dated, for "+ Add place";
//   M  a day item with Zqparis on the 12th and the 22nd, for the Apply panel's merge sentence;
//   L  (G3 cycle 2, R11) a typed town with a name over 40 characters held five times on disjoint two-day ranges, for the
//      width of the item page and of the Add form with five chips of it, and the repeat panel's font size.
// The first failed assertion throws; the process exits non-zero after cleaning up. Every observation is one `PROBE` line.
// PNGs go to `TR1AY_SHOTS`, or a new temporary directory; never into the repository.

import { spawn, execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const WEB = join(ROOT, 'apps/web');
const OUT = process.env.TR1AY_SHOTS ?? mkdtempSync(join(tmpdir(), 'tr1ay-shots-'));
const DB = 'b8_tr1ay_screens';
const PORT = 3197;
const CDP_PORT = 9337;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const env = { ...process.env, DATABASE_URL: `postgresql://localhost/${DB}`, NEXT_TELEMETRY_DISABLED: '1' };
const UNDATED = 'A repeated city needs a separate date for every visit.';
const LONG = 'Zqlongtownwithaveryveryverylongname Saint Zq';
const RANGES = [['2026-03-10', '2026-03-11'], ['2026-03-13', '2026-03-14'], ['2026-03-16', '2026-03-17'], ['2026-03-19', '2026-03-20'], ['2026-03-22', '2026-03-23']];
const OVERLAP = "Visits to the same city can't overlap.";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'], ...opts });
const psql = (sql) => execFileSync('psql', ['-d', DB, '-v', 'ON_ERROR_STOP=1', '-Atqc', sql], { encoding: 'utf8' }).trim();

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
      VALUES ('tr1ay-cred', '\\x00'::bytea, 0, 'bootstrap', (SELECT id FROM users WHERE is_owner));
    INSERT INTO auth_sessions (token_hash, credential_id, expires_at) VALUES ('${hash}', 'tr1ay-cred', NOW() + interval '2 hours');`);
  const member = psql(`INSERT INTO household_members (display_name, pin_color) VALUES ('ZQTR1AY Ann', 'teal') RETURNING id`);
  return { token, member };
}

/** The three items, fresh for one viewport. `listed` is the bundled city the search route offered. */
function seedItems(w, listed) {
  psql(`DELETE FROM trips WHERE name LIKE 'ZQTR1AY%'`);
  const day = (name, start, end) => psql(`INSERT INTO trips (name, precision, start_text, end_text, went) VALUES ('${name}', 'day', '${start}', '${end}', TRUE) RETURNING id`);
  const p = day('ZQTR1AY Loop', '2026-03-10', '2026-03-25');
  const q = day('ZQTR1AY Adder', '2026-03-10', '2026-03-25');
  const m = day('ZQTR1AY Merge', '2026-03-10', '2026-03-25');
  const l = day('ZQTR1AY Long', '2026-03-10', '2026-03-25');
  psql(`INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, parent_kind, geo_source, visited_on, visited_until) VALUES
    ${RANGES.map(([a, b]) => `(${l}, 'city', 'FR', '${LONG}', 'country', 'unresolved', '${a}', '${b}')`).join(', ')};
    INSERT INTO trip_members (trip_id, member_id) VALUES (${l}, ${w.member});`);
  const city = (trip, name, on, until, lat, lon) => `(${trip}, 'city', 'FR', '${name}', 'country', ${lat}, ${lon}, 'geocoded', '${on}', ${until === null ? 'NULL' : `'${until}'`})`;
  psql(`
    INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, parent_kind, lat, lon, geo_source, visited_on, visited_until) VALUES
      ${city(p, 'Zqparis', '2026-03-14', '2026-03-16', 48.86, 2.35)}, ${city(p, 'Zqparis', '2026-03-22', null, 48.86, 2.35)},
      ${city(p, 'Zqlyon', '2026-03-17', null, 45.76, 4.84)},
      ${city(m, 'Zqparis', '2026-03-12', null, 48.86, 2.35)}, ${city(m, 'Zqparis', '2026-03-22', null, 48.86, 2.35)};
    INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, parent_kind, lat, lon, geo_source, city_key, visited_on)
      VALUES (${q}, 'city', $$${listed.code}$$, $$${listed.name}$$, $$${listed.parentKind}$$, ${listed.lat}, ${listed.lon}, 'list', $$${listed.key}$$, '2026-03-14');
    INSERT INTO trip_members (trip_id, member_id) VALUES (${p}, ${w.member}), (${q}, ${w.member}), (${m}, ${w.member});`);
  return { p, q, m, l };
}

async function waitFor(url, tries = 180) {
  for (let i = 0; i < tries; i++) {
    try { if ((await fetch(url)).status < 500) return; } catch { /* not up yet */ }
    await sleep(1000);
  }
  throw new Error(`timed out waiting for ${url}`);
}

async function connect() {
  const target = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (msg.method || !pending.has(msg.id)) return;
    const { ok, fail } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) fail(new Error(msg.error.message)); else ok(msg.result);
  });
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  return {
    send: (method, params = {}) => new Promise((ok, fail) => { pending.set(++id, { ok, fail }); ws.send(JSON.stringify({ id, method, params })); }),
    close: () => ws.close(),
  };
}

const SIZES = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false },
  phone: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
};
const HIDE_DEV = `(() => { const s = document.createElement('style'); s.textContent = 'nextjs-portal{display:none!important}'; document.head.append(s); })()`;
/** React's own value setter, then the input event its onChange listens to. */
const setValue = (selector, value) => `(() => { const el = document.querySelector(${JSON.stringify(selector)});
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`;
const LINES = `[...document.querySelectorAll('[data-item-places] > li')].map((li) => ({ text: (li.querySelector('span.min-w-0.break-words') ?? li).innerText.replace(/\\s+/g, ' ').trim(), date: li.querySelector('[data-item-place-date]')?.textContent ?? null, stop: li.querySelector('[data-place-stop]')?.getAttribute('data-place-stop') ?? null }))`;
const cities = (trip) => psql(`SELECT string_agg(place_name || ' ' || COALESCE(visited_on::text, '-') || '..' || COALESCE(visited_until::text, '-'), ' | ' ORDER BY place_name, visited_on) FROM trip_places WHERE trip_id = ${trip} AND place_kind = 'city'`);

async function check(size, w, listed) {
  const phone = size === 'phone';
  const items = seedItems(w, listed);
  const page = await connect();
  const js = async (expression) => {
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(`${expression.slice(0, 80)}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    return result.value;
  };
  const assert = (id, ok, what, seen) => { if (!ok) throw new Error(`${id} ${size}: ${what} — saw ${JSON.stringify(seen)}`); };
  const say = (id, value) => console.log(`PROBE ${size} ${id} ${JSON.stringify(value)}`);
  const until = async (id, expression) => {
    for (let i = 0; i < 200; i++) { if (await js(expression)) return; await sleep(50); }
    throw new Error(`${id} ${size}: never saw ${expression} — at ${await js('location.href')}`);
  };
  const go = async (path) => {
    await page.send('Page.navigate', { url: `${BASE}${path}` });
    await until(`load ${path}`, `document.readyState === 'complete' && !!document.querySelector('h1')`);
    await sleep(1200);
    await js(HIDE_DEV);
  };
  const width = async (id) => {
    const sw = await js('document.documentElement.scrollWidth');
    say(`${id} scrollWidth`, sw);
    if (phone) assert(id, sw <= 390, 'no sideways scroll at 390 px', sw);
  };
  const shoot = async (name) => {
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    writeFileSync(join(OUT, `${size}-${name}.png`), Buffer.from(data, 'base64'));
  };
  const click = (selector) => js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el.click(); return true; })()`);
  const typeInto = async (selector, text) => {
    await js(`document.querySelector(${JSON.stringify(selector)}).focus()`);
    await page.send('Input.insertText', { text });
  };

  await page.send('Page.enable');
  await page.send('Emulation.setDeviceMetricsOverride', SIZES[size]);
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: phone, maxTouchPoints: phone ? 5 : 1 });
  await page.send('Emulation.setEmulatedMedia', { features: phone ? [{ name: 'display-mode', value: 'standalone' }] : [] });
  await page.send('Network.setCookie', { name: 'b8_session', value: w.token, domain: '127.0.0.1', path: '/' });

  // ─── Paris, Lyon, Paris: three lines, own dates, Route numbers 1 to 3 ───
  await go(`/travel/${items.p}`);
  const lines = await js(LINES);
  say('U2 lines', lines);
  assert('lines', JSON.stringify(lines.map((l) => [l.text.split(',')[0], l.date, l.stop])) === JSON.stringify([['Zqparis', '14–16 Mar 2026', '1'], ['Zqlyon', '17 Mar 2026', '2'], ['Zqparis', '22 Mar 2026', '3']]), 'three lines numbered 1, 2, 3 by date', lines);
  const route = await js(`document.querySelector('[data-trip-route] svg')?.getAttribute('aria-label') ?? null`);
  say('U3 route', route);
  assert('route', route === 'Route: 1 Zqparis, 2 Zqlyon, 3 Zqparis', 'the Route names three stops', route);
  await width('loop');
  await shoot('loop');

  // ─── × on the later Zqparis, then Undo ───
  await js(`document.querySelectorAll('[data-item-places] > li')[2].querySelector('[data-place-remove]').click()`);
  await until('undo shown', `!!document.querySelector('[data-place-undo-button]')`);
  await sleep(600);
  const afterRemove = cities(items.p);
  say('U4 DB after remove', afterRemove);
  assert('remove', afterRemove === 'Zqlyon 2026-03-17..- | Zqparis 2026-03-14..2026-03-16', 'only the later visit went', afterRemove);
  await click('[data-place-undo-button]');
  for (let i = 0; i < 60 && cities(items.p).split(' | ').length < 3; i++) await sleep(100);
  const afterUndo = cities(items.p);
  say('U4 DB after Undo', afterUndo);
  assert('undo', afterUndo === 'Zqlyon 2026-03-17..- | Zqparis 2026-03-14..2026-03-16 | Zqparis 2026-03-22..-', 'the visit came back with its date', afterUndo);

  // ─── "+ Add place": the listed city again needs its own date ───
  await go(`/travel/${items.q}`);
  await click('[data-item-add-place-open]');
  await until('adder', `!!document.querySelector('[data-place-search-field]')`);
  await typeInto('[data-place-search-field]', listed.name);
  await until('city row', `!!document.querySelector('[data-place-result-kind="city"]')`);
  await click('[data-place-result-kind="city"]');
  await until('repeat panel', `!!document.querySelector('[data-city-repeat]')`);
  const panel = await js(`(() => { const d = document.querySelector('[data-city-repeat-date]'); return { error: document.querySelector('[data-city-repeat-error]')?.textContent ?? null, role: document.querySelector('[data-city-repeat-error]')?.getAttribute('role') ?? null, disabled: document.querySelector('[data-city-repeat-add]').disabled, font: getComputedStyle(d).fontSize, height: Math.round(d.getBoundingClientRect().height) }; })()`);
  say('U5 panel blank start', panel);
  assert('panel', panel.error === UNDATED && panel.role === 'alert' && panel.disabled === true, 'the undated sentence, Add disabled', panel);
  if (phone) assert('panel', panel.font === '16px' && panel.height >= 44, '16 px and 44 px on a phone', panel);
  await width('adder-blank');
  await shoot('adder-blank');
  await js(setValue('[data-city-repeat-date]', '2026-03-14'));
  await sleep(200);
  const overlap = await js(`({ error: document.querySelector('[data-city-repeat-error]')?.textContent ?? null, disabled: document.querySelector('[data-city-repeat-add]').disabled })`);
  say('U5 panel overlapping start', overlap);
  assert('overlap', overlap.error === OVERLAP && overlap.disabled === true, 'the overlap sentence, Add disabled', overlap);
  await js(setValue('[data-city-repeat-date]', '2026-03-20'));
  await sleep(200);
  const ok = await js(`({ error: document.querySelector('[data-city-repeat-error]')?.textContent ?? null, disabled: document.querySelector('[data-city-repeat-add]').disabled })`);
  say('U5 panel disjoint start', ok);
  assert('ok', ok.error === null && ok.disabled === false, 'no sentence, Add enabled', ok);
  await click('[data-city-repeat-add]');
  for (let i = 0; i < 60 && psql(`SELECT count(*) FROM trip_places WHERE trip_id = ${items.q} AND place_kind = 'city'`) !== '2'; i++) await sleep(100);
  const added = psql(`SELECT string_agg(visited_on::text, ' ' ORDER BY visited_on) FROM trip_places WHERE trip_id = ${items.q} AND place_kind = 'city'`);
  say('U5 DB after Add visit', added);
  assert('added', added === '2026-03-14 2026-03-20', 'the second visit is stored', added);
  await sleep(500);
  const qLines = await js(LINES);
  say('U5 lines after Add visit', qLines.map((l) => l.date));
  assert('q lines', JSON.stringify(qLines.map((l) => l.date)) === JSON.stringify(['14 Mar 2026', '20 Mar 2026']), 'two lines', qLines);
  await width('adder-saved');

  // ─── The Add form: the same city picked twice holds Add back until both chips are dated apart ───
  await go('/travel');
  await click('[data-item-add]');
  await until('form', `!!document.querySelector('form[data-item="new"] [data-place-search-field]')`);
  await js(setValue('form[data-item="new"] [data-item-field="name"]', 'ZQTR1AY Form'));
  for (let n = 0; n < 2; n++) {
    await typeInto('form[data-item="new"] [data-place-search-field]', listed.name);
    await until('form city row', `!!document.querySelector('form[data-item="new"] [data-place-result-kind="city"]')`);
    await click('form[data-item="new"] [data-place-result-kind="city"]');
    await until('chip', `document.querySelectorAll('form[data-item="new"] [data-item-city-chip]').length === ${n + 1}`);
  }
  const form = await js(`({ chips: document.querySelectorAll('form[data-item="new"] [data-item-city-chip]').length, error: document.querySelector('form[data-item="new"] [data-city-repeat-error]')?.textContent ?? null, submit: document.querySelector('form[data-item="new"] [data-item-submit]').disabled, fonts: [...document.querySelectorAll('form[data-item="new"] input[data-place-date]')].map((i) => getComputedStyle(i).fontSize) })`);
  say('U5 form two chips', form);
  assert('form', form.chips === 2 && form.error === UNDATED && form.submit === true, 'two chips, the sentence, Add disabled', form);
  if (phone) assert('form', form.fonts.every((f) => f === '16px'), '16 px date fields', form);
  await width('form');
  await shoot('form');

  // ─── The Apply panel names the merge ───
  await go(`/travel/${items.m}`);
  await click('[data-item-dates]');
  await until('panel', `!!document.querySelector('[data-dates-panel] input[aria-label="To"]')`);
  await js(setValue('[data-dates-panel] input[aria-label="To"]', '2026-03-15'));
  await sleep(300);
  const apply = await js(`({ stale: document.querySelector('[data-stale-dates]')?.textContent ?? null, merge: document.querySelector('[data-city-merge]')?.textContent ?? null })`);
  say('U8 Apply panel', apply);
  assert('apply', apply.stale === '1 visit date will be cleared' && apply.merge === '1 repeated visit will merge.', 'both sentences', apply);
  await width('apply');
  await shoot('apply');
  await click('[data-dates-apply]');
  for (let i = 0; i < 60 && cities(items.m).includes('|'); i++) await sleep(100);
  const merged = cities(items.m);
  say('U8 DB after Apply', merged);
  assert('merged', merged === 'Zqparis 2026-03-12..-', 'the cleared copy was removed beside the dated one', merged);

  // ─── R11 (G3 cycle 2): a 40+ character town five times, on the item page and in the Add form ───
  assert('long name', LONG.length >= 40, 'a name of at least 40 characters', LONG.length);
  await go(`/travel/${items.l}`);
  const longLines = await js(LINES);
  say('R11 item page lines', longLines.map((x) => x.date));
  assert('r11 lines', longLines.length === 5, 'five lines', longLines);
  await width('r11-item');
  await shoot('r11-item');
  // The typed-town path of "+ Add place" for the same town opens the repeat panel.
  await click('[data-item-add-place-open]');
  await until('r11 adder', `!!document.querySelector('[data-place-search-field]')`);
  await typeInto('[data-place-search-field]', LONG);
  await until('r11 new row', `!!document.querySelector('[data-place-result-kind="new"]')`);
  await click('[data-place-result-kind="new"]');
  await until('r11 typed', `!!document.querySelector('[data-city-field="country"]')`);
  await js(setValue('[data-city-field="country"]', 'FR'));
  await sleep(200);
  await click('[data-city-add-typed]');
  await until('r11 panel', `!!document.querySelector('[data-city-repeat-date]')`);
  const longPanel = await js(`(() => { const d = document.querySelector('[data-city-repeat-date]'); return { error: document.querySelector('[data-city-repeat-error]')?.textContent ?? null, font: getComputedStyle(d).fontSize }; })()`);
  say('R11 repeat panel', longPanel);
  assert('r11 panel', longPanel.error === UNDATED, 'the undated sentence', longPanel);
  if (phone) assert('r11 panel', longPanel.font === '16px', 'the repeat date field is 16 px', longPanel);
  await width('r11-panel');
  await shoot('r11-panel');
  // The Add form with five chips of the same town, each on its own range.
  await go('/travel');
  await click('[data-item-add]');
  await until('r11 form', `!!document.querySelector('form[data-item="new"] [data-place-search-field]')`);
  for (let n = 0; n < RANGES.length; n++) {
    await typeInto('form[data-item="new"] [data-place-search-field]', LONG);
    await until('r11 form new row', `!!document.querySelector('form[data-item="new"] [data-place-result-kind="new"]')`);
    await click('form[data-item="new"] [data-place-result-kind="new"]');
    await until('r11 form typed', `!!document.querySelector('form[data-item="new"] [data-city-field="country"]')`);
    await js(setValue('form[data-item="new"] [data-city-field="country"]', 'FR'));
    await sleep(150);
    await click('form[data-item="new"] [data-city-add-typed]');
    await until('r11 chip', `document.querySelectorAll('form[data-item="new"] [data-item-city-chip]').length === ${n + 1}`);
  }
  for (let n = 0; n < RANGES.length; n++) {
    await js(setValue(`form[data-item="new"] [data-item-city-chip]:nth-child(${n + 1}) input[data-place-date]`, RANGES[n][0]));
    await sleep(100);
    await click(`form[data-item="new"] [data-item-city-chip]:nth-child(${n + 1}) [data-place-date-to-add]`);
    await until('r11 until', `!!document.querySelector('form[data-item="new"] [data-item-city-chip]:nth-child(${n + 1}) input[data-place-date-until]')`);
    await js(setValue(`form[data-item="new"] [data-item-city-chip]:nth-child(${n + 1}) input[data-place-date-until]`, RANGES[n][1]));
    await sleep(100);
  }
  const longForm = await js(`({ chips: document.querySelectorAll('form[data-item="new"] [data-item-city-chip]').length, ends: document.querySelectorAll('form[data-item="new"] input[data-place-date-until]').length, error: document.querySelector('form[data-item="new"] [data-city-repeat-error]')?.textContent ?? null, fonts: [...document.querySelectorAll('form[data-item="new"] [data-item-city-chip] input[type="date"]')].map((i) => getComputedStyle(i).fontSize) })`);
  say('R11 Add form five chips', longForm);
  assert('r11 form', longForm.chips === 5 && longForm.ends === 5 && longForm.error === null, 'five ranged chips, no sentence', longForm);
  if (phone) assert('r11 form', longForm.fonts.every((f) => f === '16px'), '16 px date fields', longForm);
  await width('r11-form');
  await shoot('r11-form');

  page.close();
  console.log(`TR1AY PROBE OK ${size}`);
}

const w = prepareDatabase();
mkdirSync(OUT, { recursive: true });
const server = spawn('npx', ['next', 'dev', '-H', '127.0.0.1', '-p', String(PORT)], { cwd: WEB, env, stdio: 'ignore', detached: true });
const profile = mkdtempSync(join(tmpdir(), 'tr1ay-chrome-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
try {
  await waitFor(`${BASE}/login`);
  await waitFor(`http://127.0.0.1:${CDP_PORT}/json/version`);
  // One bundled city under a country, from the server's own search route (its name is never printed).
  const found = await (await fetch(`${BASE}/api/v1/travel/cities/search?q=Lyo`, { headers: { cookie: `b8_session=${w.token}` } })).json();
  const pick = found.data.cities.find((c) => c.parentKind === 'country' && !/['$]/.test(c.name));
  if (!pick) throw new Error('the search route offered no bundled city under a country');
  const listed = { name: pick.name, parentKind: pick.parentKind, code: pick.code, key: pick.key, lat: pick.lat ?? 45, lon: pick.lon ?? 5 };
  for (const p of ['/travel', '/travel/1']) await fetch(`${BASE}${p}`, { headers: { cookie: `b8_session=${w.token}` } });
  for (const size of Object.keys(SIZES)) await check(size, w, listed);
  console.log(`PNGs in ${OUT}`);
} catch (error) {
  console.error(`TR1AY PROBE FAILED ${error.message}`);
  process.exitCode = 1;
} finally {
  chrome.kill();
  try { process.kill(-server.pid); } catch { server.kill(); }
  await sleep(1500);
  rmSync(profile, { recursive: true, force: true });
  run('dropdb', ['--if-exists', DB]);
}
