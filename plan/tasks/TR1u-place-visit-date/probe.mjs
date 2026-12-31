#!/usr/bin/env node
// TR1u — the place visit dates in a real browser (SPEC.md "Evidence required", the headless probe), at 1440 px and at
// 390 px with touch and the installed-app display mode.
//
//   rm -rf apps/web/.next/dev && node plan/tasks/TR1u-place-visit-date/probe.mjs     (from the repo root)
//
// Adapted from `plan/tasks/MR1-refinance-rates/harness.mjs` (itself from `apps/web/scripts/screenshots.mjs`): a throwaway
// database made and dropped by name (`b8_tr1u_screens`, never read from the environment), the demo seed, a minted session,
// and headless Chrome over its DevTools protocol. Two fabricated items are inserted by SQL: `ZQTR1U Probe` (exact days,
// dated places and an undated one, a dated typed town) and `ZQTR1U Plain` (no place dates). Nothing is saved through the
// form: the probe only reads what it shows.
//
// The first failed assertion throws and the process exits non-zero after cleaning up. Every observation is printed as one
// `PROBE` line for EVIDENCE.md. PNGs go to `TR1U_SHOTS`, or a new temporary directory; never into the repository.

import { spawn, execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const WEB = join(ROOT, 'apps/web');
const OUT = process.env.TR1U_SHOTS ?? mkdtempSync(join(tmpdir(), 'tr1u-shots-'));
const DB = 'b8_tr1u_screens';
const PORT = 3198;
const CDP_PORT = 9338;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const env = { ...process.env, DATABASE_URL: `postgresql://localhost/${DB}`, NEXT_TELEMETRY_DISABLED: '1' };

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
      VALUES ('tr1u-cred', '\\x00'::bytea, 0, 'bootstrap', (SELECT id FROM users WHERE is_owner));
    INSERT INTO auth_sessions (token_hash, credential_id, expires_at) VALUES ('${hash}', 'tr1u-cred', NOW() + interval '2 hours');`);
  const member = psql(`INSERT INTO household_members (display_name, pin_color) VALUES ('ZQTR1U Ann', 'teal') RETURNING id`);
  const probe = psql(`INSERT INTO trips (name, precision, start_text, end_text, went) VALUES ('ZQTR1U Probe', 'day', '2026-03-10', '2026-03-14', TRUE) RETURNING id`);
  const plain = psql(`INSERT INTO trips (name, precision, start_text, end_text, went) VALUES ('ZQTR1U Plain', 'day', '2026-05-01', '2026-05-05', TRUE) RETURNING id`);
  // G3 B1: a month item whose To year the probe backspaces and retypes; its own member, so the map facts of Ann below still
  // come from the two items above.
  const months = psql(`INSERT INTO trips (name, precision, start_text, end_text, went) VALUES ('ZQTR1U Months', 'month', '2026-03', '2026-05', TRUE) RETURNING id`);
  psql(`
    INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, visited_on) VALUES
      (${months}, 'country', 'FR', NULL, '2026-04-10'), (${months}, 'country', 'DE', NULL, NULL);
    INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, parent_kind, geo_source, visited_on)
      VALUES (${months}, 'city', 'FR', 'Zqtown', 'country', 'unresolved', '2026-05-20');
    WITH b AS (INSERT INTO household_members (display_name, pin_color) VALUES ('ZQTR1U Bob', 'gold') RETURNING id)
    INSERT INTO trip_members (trip_id, member_id) SELECT ${months}, id FROM b;`);
  psql(`
    INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, visited_on) VALUES
      (${probe}, 'country', 'FR', NULL, '2026-03-14'), (${probe}, 'country', 'JP', 'Zqville', '2026-03-12'),
      (${probe}, 'state', 'CA', NULL, NULL), (${probe}, 'park', 'yose', NULL, '2026-03-11'),
      (${plain}, 'country', 'DE', NULL, NULL), (${plain}, 'country', 'IT', NULL, NULL);
    INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, parent_kind, geo_source, visited_on)
      VALUES (${probe}, 'city', 'FR', 'Zqtown', 'country', 'unresolved', '2026-03-13');
    INSERT INTO trip_members (trip_id, member_id) VALUES (${probe}, ${member}), (${plain}, ${member});`);
  return { token, probe, plain, months, today: psql('SELECT CURRENT_DATE::text') };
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
/** The date fields of the open form: label, value, min, max and computed font size. */
const FIELDS = `[...document.querySelectorAll('input[data-place-date]')].map((i) => ({ label: i.getAttribute('aria-label'), value: i.value, min: i.getAttribute('min'), max: i.getAttribute('max'), font: getComputedStyle(i).fontSize, height: Math.round(i.getBoundingClientRect().height) }))`;
/** React's own value setter, then the input event its onChange listens to. */
const setValue = (selector, value) => `(() => { const el = document.querySelector(${JSON.stringify(selector)});
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
  el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`;

async function check(size, w) {
  const phone = size === 'phone';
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
    throw new Error(`${id} ${size}: never saw ${expression} — at ${await js('location.href')}: ${await js("document.body ? document.body.innerText.slice(0, 300) : '(no body)'")}`);
  };
  const go = async (path) => {
    await page.send('Page.navigate', { url: `${BASE}${path}` });
    await until(`load ${path}`, `document.readyState === 'complete' && !!document.querySelector('h1')`);
    await sleep(800);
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

  await page.send('Page.enable');
  await page.send('Emulation.setDeviceMetricsOverride', SIZES[size]);
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: phone, maxTouchPoints: phone ? 5 : 1 });
  await page.send('Emulation.setEmulatedMedia', { features: phone ? [{ name: 'display-mode', value: 'standalone' }] : [] });
  await page.send('Network.setCookie', { name: 'b8_session', value: w.token, domain: '127.0.0.1', path: '/' });

  // ─── The item page: dated lines first by date, the date beside each label ───
  await go(`/travel/${w.probe}`);
  const lines = await js(`[...document.querySelectorAll('[data-item-places] > li')].map((li) => ({ text: li.innerText.replace(/\\s+/g, ' ').trim(), date: li.querySelector('[data-item-place-date]')?.textContent ?? null, overlap: (() => { const d = li.querySelector('[data-item-place-date]'); const l = li.children[1]; if (!d || !l) return false; const a = d.getBoundingClientRect(), b = l.getBoundingClientRect(); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; })() }))`);
  say('U-page lines', lines);
  assert('page', JSON.stringify(lines.map((l) => l.date)) === JSON.stringify(['11 Mar 2026', '12 Mar 2026', '13 Mar 2026', '14 Mar 2026', null]), 'dated first by date, the undated state last', lines);
  assert('page', lines.every((l) => !l.overlap), 'the date never overlaps its label', lines);
  await width('page');
  await shoot('item-page');

  // ─── The Edit form: one date field per chip, bounds from the period, blanking on a period change ───
  await js(`document.querySelector('[data-item-edit]').click()`);
  await until('edit', `!!document.querySelector('input[data-place-date]')`);
  const edit = await js(FIELDS);
  say('U-edit fields', edit);
  assert('edit', edit.length === 5, 'five date fields', edit);
  assert('edit', edit.every((f) => f.min === '2026-03-10' && f.max === '2026-03-14'), 'min and max are the period', edit);
  if (phone) assert('edit', edit.every((f) => f.font === '16px' && f.height >= 44), '16 px and 44 px tall on a phone', edit);
  await width('edit');
  await shoot('edit-form');
  await js(setValue('input[aria-label="To"]', '2026-03-12'));
  await sleep(300);
  const moved = await js(FIELDS);
  say('U-edit after To=2026-03-12', moved.map((f) => [f.label, f.value, f.min, f.max]));
  assert('blank', JSON.stringify(moved.map((f) => f.value)) === JSON.stringify(['', '2026-03-12', '', '2026-03-11', '']), 'the 14th and 13th blanked, the 12th and 11th kept', moved);
  assert('blank', moved.every((f) => f.max === '2026-03-12'), 'max follows the typed period', moved);
  await js(`document.querySelector('[data-item-field="no-date"]').click()`);
  await sleep(300);
  const undated = await js(FIELDS);
  say('U-edit after No date', undated.map((f) => [f.label, f.value, f.min, f.max]));
  assert('undated', undated.every((f) => f.min === null && f.max === w.today), 'no min, max is the database day', undated);
  await width('edit-undated');

  // ─── G3 B1: backspace the To year of a month item, type the digit back, Save; the dates survive in the form and the DB ───
  await go(`/travel/${w.months}`);
  await js(`document.querySelector('[data-item-edit]').click()`);
  await until('b1 edit', `!!document.querySelector('input[data-place-date]')`);
  const toYear = `input[aria-label="To — year"]`;
  const b1Before = await js(FIELDS);
  say('B1 fields before', b1Before.map((f) => [f.label, f.value, f.min, f.max]));
  await js(`(() => { const el = document.querySelector('${toYear}'); el.focus(); el.setSelectionRange(4, 4); return el.value; })()`);
  await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
  await sleep(300);
  const b1Half = await js(`({ year: document.querySelector('${toYear}').value, fields: ${FIELDS}.map((f) => [f.label, f.value, f.min, f.max]) })`);
  say('B1 after Backspace in the To year', b1Half);
  assert('b1', b1Half.year === '202' && JSON.stringify(b1Half.fields.map((f) => f[1])) === JSON.stringify(['', '2026-04-10', '2026-05-20']), 'nothing blanks while the To year is half typed', b1Half);
  // G3 N4: while the month To is half typed, Save is disabled (a one-unit period would clear the shown dates).
  const n4 = await js(`document.querySelector('[data-item-submit]').disabled`);
  say('N4 Save disabled while To year is half typed', n4);
  assert('n4', n4 === true, 'Save is disabled while the To year is half typed', n4);
  await page.send('Input.insertText', { text: '6' });
  await sleep(300);
  const b1Back = await js(`({ year: document.querySelector('${toYear}').value, fields: ${FIELDS}.map((f) => [f.label, f.value, f.min, f.max]) })`);
  say('B1 after typing 6', b1Back);
  assert('b1', b1Back.year === '2026' && JSON.stringify(b1Back.fields.map((f) => f[1])) === JSON.stringify(['', '2026-04-10', '2026-05-20']), 'the dates are still there', b1Back);
  await js(`document.querySelector('[data-item-submit]').click()`);
  await until('b1 saved', `!document.querySelector('form[data-form="travel-item"]')`);
  await sleep(500);
  const b1Db = psql(`SELECT string_agg(place_kind || ':' || place_code || ':' || coalesce(visited_on::text, 'NULL'), ', ' ORDER BY place_kind, place_code) FROM trip_places WHERE trip_id = ${w.months}`);
  say('B1 DB after Save', b1Db);
  assert('b1', b1Db === 'city:FR:2026-05-20, country:DE:NULL, country:FR:2026-04-10', 'the stored dates are unchanged', b1Db);
  await width('b1');

  // ─── An item with no place dates: no span, no placeholder ───
  await go(`/travel/${w.plain}`);
  const plain = await js(`({ spans: document.querySelectorAll('[data-item-place-date]').length, text: document.querySelector('[data-item-places]').innerText })`);
  say('U-plain', plain);
  assert('plain', plain.spans === 0 && !/—|Date unknown|null|undefined/.test(plain.text), 'nothing added', plain);
  await width('plain');

  // ─── The Add form, opened with a place by the map's "Plan a trip" event ───
  await go('/travel');
  await js(`window.dispatchEvent(new CustomEvent('b8:travel-plan-place', { detail: { kind: 'country', code: 'ES' } }))`);
  await until('add', `!!document.querySelector('form[data-item="new"] input[data-place-date]')`);
  const add = await js(FIELDS);
  say('U-add fields (start blank)', add);
  assert('add', add.length === 1 && add[0].value === '' && add[0].min === null && add[0].max === null, 'one empty field, no bounds while the start is blank', add);
  if (phone) assert('add', add[0].font === '16px', '16 px on a phone', add);
  await width('add');

  // ─── The map tips (mouse, desktop): a pin tip and an outline tip for the dated France ───
  if (!phone) {
    await go('/travel');
    const pin = await js(`(() => { const r = document.querySelector('[data-pin-row="country-FR"]'); const g = r && [...r.querySelectorAll('*')].find((e) => e.getBoundingClientRect().width > 0) ; const b = (g ?? r).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pin.x, y: pin.y });
    await until('pin tip', `!!document.querySelector('[data-pin-tip="country-FR"]')`);
    const pinTip = await js(`document.querySelector('[data-pin-tip]').innerText.replace(/\\s+/g, ' ')`);
    say('U7 pin tip France', pinTip);
    // R8: the EARLIEST supporting date, France's own (the 14th) or its town Zqtown's (the 13th).
    assert('pin tip', pinTip.includes('ZQTR1U Ann · Visited 13 Mar 2026'), 'the earliest supporting date', pinTip);
    // Off every pin: a point of the German outline, then of the French one, that the outline itself is under.
    for (const [code, want] of [['DE', 'ZQTR1U Ann · Visited May 1 – May 5, 2026'], ['FR', 'ZQTR1U Ann · Visited 13 Mar 2026']]) {
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });
      await sleep(700);
      const at = await js(`(() => { const p = document.querySelector('[data-outline="${code}"]'); const b = p.getBoundingClientRect();
        for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const x = b.left + b.width * i / 12, y = b.top + b.height * j / 12;
          const e = document.elementFromPoint(x, y); if (e && e.closest('[data-outline]') === p) return { x, y }; } return null; })()`);
      assert('outline', at !== null, `a point on the ${code} outline`, at);
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y });
      await until(`outline tip ${code}`, `!!document.querySelector('[data-pin-tip="outline-${code}"]')`);
      const tip = await js(`document.querySelector('[data-pin-tip]').innerText.replace(/\\s+/g, ' ')`);
      say(`U7 outline tip ${code}`, tip);
      assert('outline tip', tip.includes(want), want, tip);
    }
    await shoot('outline-tip');
  }
  page.close();
  console.log(`TR1U PROBE OK ${size}`);
}

const w = prepareDatabase();
mkdirSync(OUT, { recursive: true });
const server = spawn('npx', ['next', 'dev', '-H', '127.0.0.1', '-p', String(PORT)], { cwd: WEB, env, stdio: 'ignore', detached: true });
const profile = mkdtempSync(join(tmpdir(), 'tr1u-chrome-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
try {
  await waitFor(`${BASE}/login`);
  await waitFor(`http://127.0.0.1:${CDP_PORT}/json/version`);
  for (const p of ['/travel', `/travel/${w.probe}`]) await fetch(`${BASE}${p}`, { headers: { cookie: `b8_session=${w.token}` } });
  for (const size of Object.keys(SIZES)) await check(size, w);
  console.log(`PNGs in ${OUT}`);
} catch (error) {
  console.error(`TR1U PROBE FAILED ${error.message}`);
  process.exitCode = 1;
} finally {
  chrome.kill();
  try { process.kill(-server.pid); } catch { server.kill(); }
  await sleep(1500);
  rmSync(profile, { recursive: true, force: true });
  run('dropdb', ['--if-exists', DB]);
}
