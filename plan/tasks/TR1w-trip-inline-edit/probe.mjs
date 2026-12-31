#!/usr/bin/env node
// TR1w — editing a travel item in place, in a real browser (SPEC.md acceptance #11, "Probe checks" 1 to 15), at 1440 px and
// at 390 px with touch and the installed-app display mode.
//
//   rm -rf apps/web/.next/dev && node plan/tasks/TR1w-trip-inline-edit/probe.mjs     (from the repo root)
//
// Adapted from `plan/tasks/TR1u-place-visit-date/probe.mjs`: a throwaway database made and dropped by name
// (`b8_tr1w_screens`, never read from the environment), the demo seed, a minted session, and headless Chrome over its
// DevTools protocol (web port 3199, CDP port 9339). Before any page script runs, a `fetch` wrapper is installed
// (`Page.addScriptToEvaluateOnNewDocument`) that records `{ method, path, body }` of every request to `/api/v1/trips`, so
// each step asserts the exact key set its save sent; it can also make the next PATCH answer 400 with a sentence (check 11).
//
// FABRICATED DATA ONLY. Three household members `ZQTW Ann`, `ZQTW Bob`, `ZQTW Cy` and five items are inserted by SQL for each
// viewport (the previous viewport's are deleted first, so both run the same steps on fresh rows):
//   A  exact days in the future, two dated places, an undated place, a typed place, a dated city, Ann and Bob, a budget, a
//      note, two planned lines of which one holds a linked charge;
//   B  undated, one place, Ann;   C  pending "Did you go?" (past, needs_confirm);   D  ended, went false;
//   E  no places, no budget, no lines, and a period that runs into the next year (the "spans two years" chip).
// Amounts are plain digit text. The first failed assertion throws; the process exits non-zero after cleaning up. Every
// observation is one `PROBE` line for EVIDENCE.md. PNGs go to `TR1W_SHOTS` or a new temporary directory, never the repo.

import { spawn, execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const WEB = join(ROOT, 'apps/web');
const OUT = process.env.TR1W_SHOTS ?? mkdtempSync(join(tmpdir(), 'tr1w-shots-'));
const DB = 'b8_tr1w_screens';
const PORT = 3199;
const CDP_PORT = 9339;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const env = { ...process.env, DATABASE_URL: `postgresql://localhost/${DB}`, NEXT_TELEMETRY_DISABLED: '1' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'], ...opts });
const psql = (sql) => execFileSync('psql', ['-d', DB, '-v', 'ON_ERROR_STOP=1', '-Atqc', sql], { encoding: 'utf8' }).trim();
/** `YYYY-MM-DD` plus `n` days, on the calendar alone. */
const addDays = (day, n) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** '14 Mar 2026', as the item page writes a visit date. */
const dateLabel = (day) => `${Number(day.slice(8))} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;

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
      VALUES ('tr1w-cred', '\\x00'::bytea, 0, 'bootstrap', (SELECT id FROM users WHERE is_owner));
    INSERT INTO auth_sessions (token_hash, credential_id, expires_at) VALUES ('${hash}', 'tr1w-cred', NOW() + interval '3 hours');`);
  const [ann, bob, cy] = psql(`INSERT INTO household_members (display_name, pin_color) VALUES ('ZQTW Ann', 'teal'), ('ZQTW Bob', 'gold'), ('ZQTW Cy', 'pink') RETURNING id`).split('\n').map(Number);
  return { token, ann, bob, cy, today: psql('SELECT CURRENT_DATE::text') };
}

/** The five fabricated items, made afresh (the last viewport's removed first). */
function seedItems(w) {
  psql(`DELETE FROM trips WHERE name LIKE 'ZQTW %'`);
  const s = addDays(w.today, 30);
  const e = addDays(w.today, 40);
  const id = (sql) => Number(psql(sql));
  const A = id(`INSERT INTO trips (name, note, precision, start_text, end_text, budget) VALUES ('ZQTW Alpha', 'ZQTW note', 'day', '${s}', '${e}', 40) RETURNING id`);
  const B = id(`INSERT INTO trips (name) VALUES ('ZQTW Bravo') RETURNING id`);
  const C = id(`INSERT INTO trips (name, precision, start_text, end_text, needs_confirm) VALUES ('ZQTW Charlie', 'day', '${addDays(w.today, -60)}', '${addDays(w.today, -55)}', TRUE) RETURNING id`);
  const D = id(`INSERT INTO trips (name, precision, start_text, end_text) VALUES ('ZQTW Delta', 'day', '${addDays(w.today, -30)}', '${addDays(w.today, -25)}') RETURNING id`);
  const y = Number(w.today.slice(0, 4)) + 1;
  const E = id(`INSERT INTO trips (name, precision, start_text, end_text) VALUES ('ZQTW Echo', 'day', '${y}-12-30', '${y + 1}-01-02') RETURNING id`);
  psql(`
    INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, visited_on) VALUES
      (${A}, 'country', 'FR', NULL, '${addDays(s, 1)}'), (${A}, 'country', 'JP', NULL, '${addDays(s, 5)}'),
      (${A}, 'country', 'DE', NULL, NULL), (${A}, 'country', 'JP', 'Zqville', NULL),
      (${B}, 'country', 'PT', NULL, NULL), (${C}, 'country', 'ES', NULL, NULL), (${D}, 'country', 'NO', NULL, NULL);
    INSERT INTO trip_places (trip_id, place_kind, place_code, place_name, parent_kind, geo_source, visited_on)
      VALUES (${A}, 'city', 'FR', 'Zqtown', 'country', 'unresolved', '${addDays(s, 3)}');
    INSERT INTO trip_members (trip_id, member_id) VALUES (${A}, ${w.ann}), (${A}, ${w.bob}), (${B}, ${w.ann}), (${C}, ${w.ann}), (${D}, ${w.ann});`);
  const inn = id(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES (${A}, 'hotel', 'ZQTW Inn', 25) RETURNING id`);
  const flight = id(`INSERT INTO trip_lines (trip_id, kind, label, estimate) VALUES (${A}, 'flight', 'ZQTW Flight', 30) RETURNING id`);
  // One eligible ledger row of the demo seed (visible, not hidden, not a transfer, on a tracked account, no gift) as the
  // flight's charge.
  const tx = id(`SELECT t.id FROM transactions t JOIN accounts a ON a.id = t.account_id
    WHERE t.hidden = FALSE AND t.transfer_group_id IS NULL AND a.track_transactions = TRUE
      AND NOT EXISTS (SELECT 1 FROM gift_transactions g WHERE g.transaction_id = t.id)
      AND NOT EXISTS (SELECT 1 FROM trip_charges c WHERE c.transaction_id = t.id)
    ORDER BY t.id LIMIT 1`);
  psql(`INSERT INTO trip_charges (trip_id, line_id, transaction_id) VALUES (${A}, ${flight}, ${tx})`);
  return { A, B, C, D, E, s, e, inn, flight };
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
/**
 * The request recorder, installed before any page script. Every trips request is kept as `{ method, path, body }`;
 * `window.__failNext = '<sentence>'` makes the next PATCH answer 400 with that sentence instead of reaching the server.
 */
const RECORDER = `(() => {
  const real = window.fetch.bind(window);
  window.__rec = [];
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (url.pathname.startsWith('/api/v1/trips')) {
      const method = (init.method || 'GET').toUpperCase();
      let body = null;
      try { body = init.body ? JSON.parse(init.body) : null; } catch { body = String(init.body); }
      window.__rec.push({ method, path: url.pathname, body });
      if (method === 'PATCH' && window.__failNext) {
        const message = window.__failNext;
        window.__failNext = null;
        return new Response(JSON.stringify({ success: false, error: { code: 'INVALID_INPUT', message } }), { status: 400, headers: { 'content-type': 'application/json' } });
      }
    }
    return real(input, init);
  };
})()`;

async function check(size, w) {
  const phone = size === 'phone';
  const it = seedItems(w);
  const page = await connect();
  const js = async (expression) => {
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (exceptionDetails) throw new Error(`${expression.slice(0, 80)}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    return result.value;
  };
  const assert = (id, ok, what, seen) => { if (!ok) throw new Error(`${id} ${size}: ${what} — saw ${JSON.stringify(seen)}`); };
  const say = (id, value) => console.log(`PROBE ${size} ${id} ${JSON.stringify(value)}`);
  const until = async (id, expression, tries = 200) => {
    for (let i = 0; i < tries; i++) { if (await js(expression)) return; await sleep(50); }
    throw new Error(`${id} ${size}: never saw ${expression} — at ${await js('location.href')}: ${await js("document.body ? document.body.innerText.slice(0, 300) : '(no body)'")}`);
  };
  const go = async (path) => {
    await page.send('Page.navigate', { url: `${BASE}${path}` });
    await until(`load ${path}`, `document.readyState === 'complete' && !!document.querySelector('h1')`);
    await sleep(900);
    await js(HIDE_DEV);
  };
  const shoot = async (name) => {
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, `${size}-${name}.png`), Buffer.from(data, 'base64'));
  };
  const width = async (id) => {
    const sw = await js('document.documentElement.scrollWidth');
    say(`${id} scrollWidth`, sw);
    if (phone) assert(id, sw <= 390, 'no sideways scroll at 390 px', sw);
  };
  const rec = () => js('window.__rec');
  const clearRec = () => js('window.__rec.length = 0');
  /** The recorded saves (not GETs) as `METHOD path [keys]`. */
  const saves = async () => (await rec()).filter((r) => r.method !== 'GET').map((r) => ({ ...r, keys: r.body && typeof r.body === 'object' ? Object.keys(r.body).sort() : [] }));
  const click = (sel) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('no ' + ${JSON.stringify(sel)} + ' at ' + location.pathname + ': ' + document.body.innerText.slice(0, 600).replace(/\\s+/g, ' ')); el.click(); return true; })()`);
  const exists = (sel) => js(`!!document.querySelector(${JSON.stringify(sel)})`);
  const text = (sel) => js(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\s+/g, ' ').trim() ?? null`);
  const active = () => js(`(() => { const a = document.activeElement; return a ? (a.getAttribute('aria-label') || a.getAttribute('data-item-more') !== null && 'More' || a.tagName) : null; })()`);
  const key = async (k) => {
    const codes = { Enter: 13, Escape: 27, Tab: 9 };
    const extra = k === 'Enter' ? { text: '\r' } : {};
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k, windowsVirtualKeyCode: codes[k], ...extra });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: codes[k] });
    await sleep(150);
  };
  const typeText = async (t) => { await page.send('Input.insertText', { text: t }); await sleep(100); };
  /** React's own value setter, then the event its onChange listens to (`input` for fields, `change` for selects). */
  const setValue = (sel, value) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('no ' + ${JSON.stringify(sel)});
    const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); return true; })()`);
  /** Waits until no field says "Saving…", then for the refresh to land. */
  const settle = async () => { await sleep(300); await until('settle', `!document.body.innerText.includes('Saving…')`); await sleep(1200); };
  const dbPlaces = (trip) => psql(`SELECT string_agg(place_kind || ':' || place_code || ':' || coalesce(place_name, '') || ':' || coalesce(visited_on::text, 'NULL'), ', ' ORDER BY place_kind, place_code, place_name) FROM trip_places WHERE trip_id = ${trip}`);
  const dbMembers = (trip) => psql(`SELECT string_agg(member_id::text, ',' ORDER BY member_id) FROM trip_members WHERE trip_id = ${trip}`);

  await page.send('Page.enable');
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER });
  // A headless tab is not focused, and an unfocused document fires no blur when a field loses focus; the leave-to-save
  // steps need the tab to behave as the focused one a person is using.
  await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await page.send('Emulation.setDeviceMetricsOverride', SIZES[size]);
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: phone, maxTouchPoints: phone ? 5 : 1 });
  await page.send('Emulation.setEmulatedMedia', { features: phone ? [{ name: 'display-mode', value: 'standalone' }] : [] });
  await page.send('Network.setCookie', { name: 'b8_session', value: w.token, domain: '127.0.0.1', path: '/' });

  // ─── 1. No Edit mode anywhere; the Add form still opens and adds ───
  for (const [name, id] of Object.entries({ A: it.A, B: it.B, C: it.C, D: it.D, E: it.E })) {
    await go(`/travel/${id}`);
    const seen = await js(`({ edit: document.querySelectorAll('[data-item-edit]').length, form: document.querySelectorAll('[data-form="travel-item"]').length })`);
    say(`1 item ${name} edit/form`, seen);
    assert('1', seen.edit === 0 && seen.form === 0, `no Edit button and no item form on ${name}`, seen);
  }
  await go('/travel');
  await clearRec();
  await click('[data-item-add]');
  await until('1 add form', `!!document.querySelector('[data-form="travel-item"][data-item="new"]')`);
  await js(`document.querySelector('[data-item-field="name"]').focus()`);
  await typeText(`ZQTW Added ${size}`);
  await click('[data-item-field="no-date"]');
  await click('[data-item-submit]');
  await until('1 landed', `/\\/travel\\/\\d+$/.test(location.pathname) && !!document.querySelector('[data-item-head]')`);
  const added = await saves();
  say('1 add requests', added.map((r) => [r.method, r.path, r.keys]));
  assert('1', added.length === 1 && added[0].method === 'POST' && added[0].path === '/api/v1/trips', 'one POST /api/v1/trips', added);

  // ─── 2. Name ───
  await go(`/travel/${it.A}`);
  if (!phone) await shoot('head');
  await width('2 page');
  const before = await js(`Math.round(document.querySelector('[data-item-name]').getBoundingClientRect().height)`);
  await clearRec();
  await click('[data-item-name]');
  await until('2 field', `document.activeElement === document.querySelector('[data-item-name-field]')`);
  const after = await js(`({ h: Math.round(document.querySelector('[data-item-name-field]').getBoundingClientRect().height), font: getComputedStyle(document.querySelector('[data-item-name-field]')).fontSize })`);
  say('2 title height button/field, field font', [before, after.h, after.font]);
  assert('2', Math.abs(before - after.h) <= 2, 'the field is the height of the title within 2 px', [before, after]);
  await typeText('ZQTW Renamed');
  await key('Enter');
  await settle();
  let s = await saves();
  say('2 Enter', s.map((r) => [r.method, r.path, r.keys]));
  assert('2', s.length === 1 && s[0].method === 'PATCH' && JSON.stringify(s[0].keys) === '["name"]', 'exactly one PATCH with ["name"]', s);
  assert('2', (await text('[data-item-name]')) === 'ZQTW Renamed' && (await active()) === 'Edit name', 'new name shown, focus on the title', [await text('[data-item-name]'), await active()]);
  await clearRec();
  await click('[data-item-name]');
  await sleep(150);
  await typeText('ZQTW Escaped');
  await key('Escape');
  await sleep(500);
  s = await saves();
  say('2 Esc', { saves: s.length, name: await text('[data-item-name]'), focus: await active() });
  assert('2', s.length === 0 && (await text('[data-item-name]')) === 'ZQTW Renamed' && (await active()) === 'Edit name', 'Esc: no PATCH, old name, focus on the title', s);
  await click('[data-item-name]');
  await sleep(150);
  await setValue('[data-item-name-field]', '   ');
  await key('Enter');
  await sleep(500);
  s = await saves();
  const blank = { saves: s.length, name: await text('[data-item-name]'), sentence: await text('[data-field-error="name"]') };
  say('2 blank Enter', blank);
  assert('2', blank.saves === 0 && blank.name === 'ZQTW Renamed' && blank.sentence === 'A name is needed.', 'blank: no PATCH, old name, the sentence', blank);
  await click('[data-item-name]');
  await sleep(150);
  await js(`document.activeElement.blur()`);
  await sleep(500);
  s = await saves();
  const closedAfterBlur = !(await exists('[data-item-name-field]'));
  say('2 blur unchanged (saves, field closed)', [s.length, closedAfterBlur]);
  assert('2', s.length === 0 && closedAfterBlur, 'blur on the unchanged name closes the field and sends nothing', s);

  // ─── 3. Dates ───
  const label0 = await text('[data-item-dates]');
  await click('[data-item-dates]');
  await until('3 panel', `!!document.querySelector('[data-dates-panel]')`);
  const geo = await js(`(() => { const p = document.querySelector('[data-dates-panel]'); const r = p.getBoundingClientRect(); return { position: getComputedStyle(p).position, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), vw: innerWidth, vh: innerHeight, focusInside: p.contains(document.activeElement) }; })()`);
  say('3 panel geometry', geo);
  if (phone) assert('3', geo.position === 'fixed' && geo.top >= 0 && geo.bottom <= geo.vh && geo.left >= 0 && geo.right <= geo.vw, 'a bottom sheet fully inside the viewport', geo);
  else assert('3', geo.position === 'absolute' && geo.right <= geo.vw, 'a popover inside the viewport', geo);
  assert('3', geo.focusInside, 'focus moved into the panel', geo);
  await width('3 panel open');
  if (phone) await shoot('dates-panel');
  await clearRec();
  await setValue('[data-dates-panel] input[aria-label="From"]', addDays(it.s, 2));
  await sleep(200);
  const stale1 = await text('[data-stale-dates]');
  await setValue('[data-dates-panel] input[aria-label="From"]', it.s);
  await sleep(200);
  const stale0 = await exists('[data-stale-dates]');
  say('3 stale sentence (From +2 days) / (From unchanged)', [stale1, stale0]);
  assert('3', stale1 === '1 visit date will be cleared' && stale0 === false, 'the count before Apply, and none when every date stays', [stale1, stale0]);
  await setValue('[data-dates-panel] input[aria-label="From"]', addDays(it.s, 2));
  await click('[data-dates-cancel]');
  await sleep(300);
  say('3 Cancel', { saves: (await saves()).length, label: await text('[data-item-dates]'), focus: await active() });
  assert('3', (await saves()).length === 0 && (await text('[data-item-dates]')) === label0 && (await active()) === 'Edit dates', 'Cancel: no PATCH, old label, focus on the trigger', null);
  await click('[data-item-dates]');
  await sleep(200);
  await setValue('[data-dates-panel] input[aria-label="From"]', addDays(it.s, 2));
  await key('Escape');
  await sleep(300);
  assert('3', (await saves()).length === 0 && !(await exists('[data-dates-panel]')) && (await active()) === 'Edit dates', 'Esc: no PATCH, closed, focus on the trigger', await saves());
  await click('[data-item-dates]');
  await sleep(200);
  await setValue('[data-dates-panel] input[aria-label="From"]', addDays(it.s, 2));
  // Outside the panel: the page's bottom-left corner on a desktop, the scrim above the bottom sheet on a phone.
  const outside = phone ? { x: 195, y: 120 } : { x: 5, y: SIZES[size].height - 5 };
  await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...outside, button: 'left', clickCount: 1 });
  await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...outside, button: 'left', clickCount: 1 });
  await sleep(300);
  say('3 outside press', { saves: (await saves()).length, open: await exists('[data-dates-panel]') });
  assert('3', (await saves()).length === 0 && !(await exists('[data-dates-panel]')), 'outside press: closed, no PATCH', null);
  await click('[data-item-dates]');
  await sleep(200);
  await setValue('[data-dates-panel] input[aria-label="From"]', addDays(it.s, 2));
  await click('[data-dates-apply]');
  await settle();
  s = await saves();
  say('3 Apply', s.map((r) => [r.method, r.path, r.keys]));
  assert('3', s.length === 1 && JSON.stringify(s[0].keys) === '["end","precision","start"]', 'one PATCH with exactly the period keys', s);
  await go(`/travel/${it.A}`);
  const label1 = await text('[data-item-dates]');
  const placesAfterApply = dbPlaces(it.A);
  say('3 after reload label / DB places', [label1, placesAfterApply]);
  assert('3', label1 !== label0 && placesAfterApply.includes(`country:FR::NULL`), 'new label; the stale France date cleared by the server', [label1, placesAfterApply]);
  // B, undated: the button keeps "Date unknown"; dating it sends the triple.
  await go(`/travel/${it.B}`);
  const bLabel = await text('[data-item-dates]');
  // Check 4 for B is read here, while B is still undated (dating it below makes it a future item, which offers the chip).
  const bChip = await exists('[data-went-chip]');
  say('3 B trigger', bLabel);
  say('4 chip on undated B', bChip);
  assert('4', bChip === false, 'no went chip on an undated item', bChip);
  assert('3', bLabel.includes('Date unknown') && bLabel.includes('add dates'), 'Date unknown — add dates', bLabel);
  await clearRec();
  await click('[data-item-dates]');
  await sleep(200);
  await click('[data-dates-panel] [data-item-field="no-date"]');
  await setValue('[data-dates-panel] [data-item-field="precision"]', 'day');
  await sleep(150);
  await setValue('[data-dates-panel] input[aria-label="From"]', addDays(w.today, 100));
  await click('[data-dates-apply]');
  await settle();
  s = await saves();
  say('3 B Apply', s.map((r) => [r.method, r.path, r.keys, r.body]));
  assert('3', s.length === 1 && JSON.stringify(s[0].keys) === '["end","precision","start"]', 'dating B sends the triple', s);
  // C, pending: no "No date" in the panel, the answers block still there.
  await go(`/travel/${it.C}`);
  await click('[data-item-dates]');
  await sleep(200);
  const c = await js(`({ noDate: !!document.querySelector('[data-dates-panel] [data-item-field="no-date"]'), answers: !!document.querySelector('[data-answer-yes]') })`);
  say('3 C panel', c);
  assert('3', c.noDate === false && c.answers === true, 'no No date on a pending item; answers kept', c);
  await key('Escape');

  // ─── 4. The went chip ───
  const chips = {};
  for (const [name, id] of Object.entries({ A: it.A, C: it.C, D: it.D })) {
    await go(`/travel/${id}`);
    chips[name] = await exists('[data-went-chip]');
  }
  say('4 chip present A/C/D', chips);
  assert('4', chips.A && !chips.C && !chips.D, 'on A, not on the pending C nor the ended D', chips);
  await go(`/travel/${it.A}`);
  await clearRec();
  await click('[data-went-chip]');
  await settle();
  s = await saves();
  say('4 tap', s.map((r) => [r.method, r.keys, r.body]));
  assert('4', s.length === 1 && JSON.stringify(s[0].body) === '{"went":true}', 'exactly { went: true }', s);
  assert('4', (await js(`document.querySelector('[data-went-chip]').getAttribute('aria-pressed')`)) === 'true', 'the chip shows pressed', null);
  await go(`/travel/${it.E}`);
  const span2 = await js(`(() => { const all = [...document.querySelectorAll('[data-item-head] *')].filter((e) => e.children.length === 0 && /spans two years/.test(e.textContent)); return all.map((e) => e.tagName); })()`);
  say('4 spans-two-years element', span2);
  assert('4', span2.length === 1 && span2[0] === 'SPAN', 'the spans-two-years chip is not a button', span2);

  // ─── 5. Note (on E) ───
  assert('5', (await text('[data-item-note-add]')) === 'Add a note', '"Add a note" on an empty note', await text('[data-item-note-add]'));
  await clearRec();
  await click('[data-item-note-add]');
  await until('5 field', `document.activeElement === document.querySelector('[data-item-note-field]')`);
  const h1 = await js(`document.querySelector('[data-item-note-field]').getBoundingClientRect().height`);
  await typeText('ZQTW line one\nZQTW line two\nZQTW line three\nZQTW line four');
  const h2 = await js(`document.querySelector('[data-item-note-field]').getBoundingClientRect().height`);
  say('5 textarea height empty / four lines', [Math.round(h1), Math.round(h2)]);
  assert('5', h2 > h1, 'the textarea grows with its lines', [h1, h2]);
  await js(`document.activeElement.blur()`);
  await settle();
  s = await saves();
  say('5 blur', s.map((r) => [r.method, r.keys]));
  assert('5', s.length === 1 && JSON.stringify(s[0].keys) === '["note"]', 'one PATCH with ["note"]', s);
  await clearRec();
  await click('[data-item-note]');
  await sleep(150);
  await typeText(' more');
  await key('Escape');
  await sleep(300);
  const noteText = await text('[data-item-note]');
  say('5 Esc', { saves: (await saves()).length, note: noteText, focus: await active() });
  assert('5', (await saves()).length === 0 && !noteText.includes('more') && (await active()) === 'Edit note', 'Esc restores, no PATCH, focus back', noteText);
  await click('[data-item-note]');
  await sleep(150);
  await js(`document.activeElement.blur()`);
  await sleep(400);
  assert('5', (await saves()).length === 0 && !(await exists('[data-item-note-field]')), 'blur unchanged closes the field and sends nothing', await saves());

  // ─── 6. Places ───
  await go(`/travel/${it.A}`);
  await clearRec();
  await click('[aria-label="Remove Japan"]');
  await until('6 undo', `!!document.querySelector('[data-place-undo]')`);
  await settle();
  s = await saves();
  const removeBody = s[0]?.body;
  say('6 remove Japan', s.map((r) => [r.method, r.keys, r.body]));
  assert('6', s.length === 1 && JSON.stringify(s[0].keys) === '["places"]' && removeBody.places.every((p) => 'visitedOn' in p) && !removeBody.places.some((p) => p.code === 'JP' && !p.name), 'one PATCH ["places"], every entry with visitedOn, Japan gone', s);
  assert('6', (await text('[data-place-undo]')).startsWith('Removed Japan'), '"Removed Japan · Undo"', await text('[data-place-undo]'));
  if (phone) { await width('6 undo showing'); await shoot('undo'); }
  await clearRec();
  await click('[data-place-undo-button]');
  await settle();
  s = await saves();
  say('6 Undo', s.map((r) => [r.method, r.keys, r.body]));
  const jp = (await js(`[...document.querySelectorAll('[data-item-places] > li')].map((li) => li.innerText.replace(/\\s+/g, ' ').trim())`)).find((t) => /Japan$|Japan \d/.test(t) && !t.includes('Zqville'));
  say('6 Japan line after Undo', jp);
  assert('6', s.length === 1 && jp === `🇯🇵 Japan ${dateLabel(addDays(it.s, 5))}`, 'Undo puts Japan back with its date', jp);
  await clearRec();
  await click('[aria-label="Remove Germany"]');
  await until('6 undo DE', `!!document.querySelector('[data-place-undo]')`);
  await sleep(6000);
  say('6 Undo gone after 6 s', !(await exists('[data-place-undo]')));
  assert('6', !(await exists('[data-place-undo]')), 'the Undo message is gone after 6 seconds', null);
  // A date: add one inside the bounds, refuse one outside, then clear it.
  await clearRec();
  await click('[aria-label="Add visit date, Zqville, Japan"]');
  await until('6 date field', `!!document.querySelector('[data-place-date-field]')`);
  await setValue('[data-place-date-field]', addDays(it.s, 4));
  await key('Enter');
  await settle();
  s = await saves();
  const zq = s[0]?.body?.places?.find((p) => p.name === 'Zqville');
  say('6 date set', s.map((r) => [r.method, r.keys]), zq);
  assert('6', s.length === 1 && JSON.stringify(s[0].keys) === '["places"]' && zq?.visitedOn === addDays(it.s, 4), 'the date saved in the whole list', s);
  await clearRec();
  await click('[aria-label="Add visit date, France"]');
  await until('6 date field FR', `!!document.querySelector('[data-place-date-field]')`);
  await setValue('[data-place-date-field]', addDays(it.e, 5));
  await key('Enter');
  await sleep(500);
  const outOf = { saves: (await saves()).length, sentence: await text('[data-field-error="places"]') };
  say('6 date outside the period', outOf);
  assert('6', outOf.saves === 0 && outOf.sentence === 'That date is outside the dates of this item.', 'refused before sending', outOf);
  await clearRec();
  await click('[aria-label="Visit date, Zqville, Japan"]');
  await until('6 date field clear', `!!document.querySelector('[data-place-date-field]')`);
  await setValue('[data-place-date-field]', '');
  await key('Enter');
  await settle();
  s = await saves();
  const cleared = s[0]?.body?.places?.find((p) => p.name === 'Zqville');
  say('6 date cleared', cleared);
  assert('6', s.length === 1 && cleared && 'visitedOn' in cleared && cleared.visitedOn === null, 'the body carries visitedOn: null', s);
  await go(`/travel/${it.A}`);
  const zqLine = (await js(`[...document.querySelectorAll('[data-item-places] > li')].map((li) => li.innerText.replace(/\\s+/g, ' ').trim())`)).find((t) => t.includes('Zqville'));
  say('6 Zqville after reload', zqLine);
  assert('6', zqLine === '🇯🇵 Zqville, Japan', 'no date after reload', zqLine);
  // Add place: a catalog place, the same again, a city from the list.
  await clearRec();
  await click('[data-item-add-place-open]');
  await until('6 adder', `!!document.querySelector('[data-place-adder]')`);
  if (phone) await width('6 adder open');
  await setValue('[data-place-adder] [data-plan-field="place"]', 'IT');
  await click('[data-place-adder] [data-item-add-place]');
  await settle();
  s = await saves();
  say('6 add Italy', s.map((r) => [r.method, r.keys]));
  assert('6', s.length === 1 && JSON.stringify(s[0].keys) === '["places"]', 'one PATCH ["places"]', s);
  await clearRec();
  await setValue('[data-place-adder] [data-plan-field="place"]', 'IT');
  await click('[data-place-adder] [data-item-add-place]');
  await sleep(500);
  const dup = { saves: (await saves()).length, text: await text('[data-place-adder] p.text-red-500') };
  say('6 add Italy again', dup);
  assert('6', dup.saves === 0 && dup.text === 'That place is already on this item.', 'no PATCH, the sentence', dup);
  await click('[data-place-adder] [data-place-what="city"]');
  await js(`document.querySelector('[data-city-field="search"]').focus()`);
  await typeText('Lyon');
  await until('6 city results', `!!document.querySelector('[data-city-result]')`, 100);
  await clearRec();
  await click('[data-city-result]');
  await settle();
  s = await saves();
  say('6 add city', s.map((r) => [r.method, r.keys]));
  assert('6', s.length === 1 && JSON.stringify(s[0].keys) === '["cities"]', 'one PATCH ["cities"], no places key', s);
  await key('Escape');

  // ─── 7. Who went ───
  await go(`/travel/${it.A}`);
  const chipsA = await js(`[...document.querySelectorAll('[data-item-member-chip]')].map((b) => [b.innerText.trim(), b.getAttribute('aria-pressed')])`);
  say('7 chips', chipsA);
  assert('7', chipsA.length === 3 && chipsA.every((x) => x[1] === 'true' || x[1] === 'false'), 'every member is a button with aria-pressed', chipsA);
  await clearRec();
  await click(`[data-item-member-chip="${w.bob}"]`);
  await settle();
  s = await saves();
  say('7 toggle Bob off', s.map((r) => [r.keys, r.body]));
  assert('7', s.length === 1 && JSON.stringify(s[0].body) === JSON.stringify({ memberIds: [w.ann] }), 'one PATCH ["memberIds"]', s);
  await clearRec();
  await js(`(() => { document.querySelector('[data-item-member-chip="${w.bob}"]').click(); document.querySelector('[data-item-member-chip="${w.cy}"]').click(); })()`);
  await settle();
  s = await saves();
  say('7 two chips in one tick', s.map((r) => r.body));
  const both = dbMembers(it.A);
  say('7 DB members', both);
  assert('7', s.length === 2 && JSON.stringify(s[0].body.memberIds) === JSON.stringify([w.ann, w.bob]) && JSON.stringify(s[1].body.memberIds) === JSON.stringify([w.ann, w.bob, w.cy]) && both === [w.ann, w.bob, w.cy].join(','), 'both land; the second built from the first response', s);
  await go(`/travel/${it.B}`);
  await click(`[data-item-member-chip="${w.ann}"]`);
  await settle();
  const noteOn = await exists('[data-no-member-note]');
  await click(`[data-item-member-chip="${w.ann}"]`);
  await settle();
  const noteOff = await exists('[data-no-member-note]');
  say('7 no-member note after last off / one on', [noteOn, noteOff]);
  assert('7', noteOn && !noteOff, 'the note follows the members', [noteOn, noteOff]);

  // ─── 8. Budget ───
  await go(`/travel/${it.A}`);
  await clearRec();
  await click('[data-budget-edit]');
  await sleep(150);
  await js(`document.activeElement.blur()`);
  await sleep(400);
  const unchanged = (await saves()).length;
  await click('[data-budget-edit]');
  await sleep(150);
  await setValue('[data-budget-field]', '55');
  await key('Enter');
  await settle();
  await click('[data-budget-edit]');
  await sleep(150);
  await setValue('[data-budget-field]', '');
  await key('Enter');
  await settle();
  s = await saves();
  say('8 budget unchanged / changed / blank', [unchanged, s.map((r) => r.body)]);
  assert('8', unchanged === 0 && s.length === 2 && JSON.stringify(s[0].body) === '{"budget":"55"}' && JSON.stringify(s[1].body) === '{"budget":null}', 'unchanged nothing, changed and blank as stated', s);
  await go(`/travel/${it.E}`);
  const closed = await exists('[data-expenses-closed]');
  await js(`[...document.querySelectorAll('[data-expenses-closed] button')].find((b) => b.innerText.includes('Track expenses')).click()`);
  await until('8 set budget', `!!document.querySelector('[data-budget-set-open]')`);
  await clearRec();
  await click('[data-budget-set-open]');
  await sleep(150);
  await setValue('[data-budget-field]', '20');
  await key('Enter');
  await settle();
  s = await saves();
  say('8 E closed / Set budget', [closed, s.map((r) => [r.keys, r.body])]);
  assert('8', closed && s.length === 1 && JSON.stringify(s[0].keys) === '["budget"]', 'Set budget saves ["budget"]', s);

  // ─── 10. Lines ───
  await go(`/travel/${it.A}`);
  await clearRec();
  await setValue(`tr[data-line-id="${it.inn}"] [data-line-kind]`, 'other');
  await settle();
  await click(`tr[data-line-id="${it.inn}"] [data-line-name]`);
  await sleep(150);
  await setValue(`tr[data-line-id="${it.inn}"] [data-line-field]`, 'ZQTW Lodge');
  await key('Enter');
  await settle();
  await click(`tr[data-line-id="${it.inn}"] [data-line-estimate]`);
  await sleep(150);
  await setValue(`tr[data-line-id="${it.inn}"] [data-line-field]`, '26');
  await key('Enter');
  await settle();
  s = await saves();
  say('10 line kind / name / estimate', s.map((r) => [r.method, r.path, r.keys]));
  assert('10', s.length === 3 && s.every((r) => r.method === 'PATCH' && r.path === `/api/v1/trips/${it.A}/lines/${it.inn}`) && s.map((r) => r.keys.join()).join('|') === 'kind|label|estimate', 'one key each', s);
  await clearRec();
  await click(`tr[data-line-id="${it.inn}"] [data-line-remove]`);
  await until('10 undo', `!!document.querySelector('[data-line-undo]')`);
  await click('[data-line-undo-button]');
  await settle();
  s = await saves();
  say('10 remove + Undo', s.map((r) => [r.method, r.path, r.body]));
  assert('10', s.length === 2 && s[0].method === 'DELETE' && s[1].method === 'POST' && JSON.stringify(s[1].body) === JSON.stringify({ kind: 'other', label: 'ZQTW Lodge', estimate: '26.00' }), 'DELETE then a POST of the same kind, name and estimate', s);
  await clearRec();
  await click(`tr[data-line-id="${it.flight}"] [data-line-remove]`);
  await sleep(300);
  const confirm = await text(`tr[data-line-id="${it.flight}"] [data-line-confirm]`);
  const early = (await saves()).length;
  await click(`tr[data-line-id="${it.flight}"] [data-line-confirm-yes]`);
  await settle();
  s = await saves();
  say('10 charged line', { confirm, beforeConfirm: early, saves: s.map((r) => [r.method, r.path]), undo: await exists('[data-line-undo]') });
  assert('10', confirm.includes('Its 1 charge stays on the trip, unplaced.') && early === 0 && s.length === 1 && s[0].method === 'DELETE' && !(await exists('[data-line-undo]')), 'confirm first, one DELETE, no Undo', s);
  await clearRec();
  await js(`[...document.querySelectorAll('button')].find((b) => b.title === 'Add a planned item').click()`);
  await until('10 line form', `!!document.querySelector('form[data-form="line"]')`);
  await setValue('form[data-form="line"] input[aria-label="Estimate"]', '12');
  await js(`document.querySelector('form[data-form="line"] button[type="submit"]').click()`);
  await settle();
  s = await saves();
  say('10 Add line', s.map((r) => [r.method, r.path]));
  assert('10', s.length === 1 && s[0].method === 'POST' && s[0].path === `/api/v1/trips/${it.A}/lines`, 'Add line still POSTs', s);

  // ─── 11. A failed save ───
  await go(`/travel/${it.A}`);
  const oldName = await text('[data-item-name]');
  await clearRec();
  await js(`window.__failNext = 'ZQTW refused for the probe.'`);
  await click('[data-item-name]');
  await sleep(150);
  await setValue('[data-item-name-field]', 'ZQTW Failing');
  await key('Enter');
  await sleep(800);
  const failed = { name: await text('[data-item-name]'), sentence: await text('[data-field-error="name"]'), others: await js(`document.querySelectorAll('[data-field-error]').length`), retry: await exists('[data-field-retry="name"]') };
  say('11 after a 400', failed);
  assert('11', failed.name === oldName && failed.sentence.startsWith('ZQTW refused for the probe.') && failed.others === 1 && failed.retry, 'old value back, the sentence under that field only, Try again', failed);
  await click('[data-field-retry="name"]');
  await settle();
  s = await saves();
  say('11 Try again bodies', s.map((r) => r.body));
  assert('11', s.length === 2 && JSON.stringify(s[0].body) === JSON.stringify(s[1].body) && (await text('[data-item-name]')) === 'ZQTW Failing', 'Try again re-sends the identical body', s);

  // ─── 12. Keyboard order ───
  // Step 8 cleared A's budget; give it one back so the strip's Budget figure is there to be reached.
  psql(`UPDATE trips SET budget = 40 WHERE id = ${it.A}`);
  await go(`/travel/${it.A}`);
  await js(`document.querySelector('[data-back]').focus()`);
  const order = [];
  for (let i = 0; i < 30; i++) {
    await key('Tab');
    const a = await js(`(() => { const a = document.activeElement; if (!a) return null; if (a.matches('[data-item-name]')) return 'name'; if (a.matches('[data-item-dates]')) return 'dates'; if (a.matches('[data-went-chip]')) return 'went'; if (a.matches('[data-item-note], [data-item-note-add]')) return 'note'; if (a.matches('[data-item-more]')) return 'more'; if (a.matches('[data-place-remove], [data-place-date-add], [data-place-date-edit]')) return 'place'; if (a.matches('[data-item-add-place-open]')) return 'add-place'; if (a.matches('[data-item-member-chip]')) return 'member'; if (a.matches('[data-budget-edit]')) return 'budget'; return a.tagName; })()`);
    order.push(a);
    if (a === 'budget') break;
  }
  say('12 Tab order', order);
  for (const want of ['name', 'dates', 'went', 'note', 'more', 'place', 'add-place', 'member', 'budget']) assert('12', order.includes(want), `Tab reaches ${want}`, order);
  await js(`document.querySelector('[data-item-more]').click()`);
  await sleep(200);
  await key('Escape');
  const afterMenu = await js(`({ open: !!document.querySelector('[role="menu"]'), focus: document.activeElement?.matches('[data-item-more]') })`);
  say('12 / 9 menu Esc', afterMenu);
  assert('9', !afterMenu.open && afterMenu.focus, 'Esc closes the menu and returns focus to ⋯', afterMenu);

  // ─── 13 / 14. Phone geometry; desktop hover ───
  if (phone) {
    const small = await js(`[...document.querySelectorAll('[data-item-head] button, [data-item-head] input, [data-item-head] select, [data-item-where] button, [data-item-where] input, [data-item-where] select')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => [e.getAttribute('aria-label') || e.innerText.trim().slice(0, 20) || e.tagName, Math.round(e.getBoundingClientRect().height)]).filter((x) => x[1] < 44)`);
    say('13 controls under 44 px in head and places', small);
    assert('13', small.length === 0, 'every control at least 44 px tall', small);
    const reveal = await js(`[...document.querySelectorAll('[data-place-remove], [data-place-date-add]')].map((e) => getComputedStyle(e).opacity)`);
    say('13 × and add-date opacity without hover', reveal);
    assert('13', reveal.length > 0 && reveal.every((o) => o === '1'), 'visible without hover', reveal);
    await click('[data-item-name]');
    await sleep(150);
    const fonts = [await js(`getComputedStyle(document.querySelector('[data-item-name-field]')).fontSize`)];
    await key('Escape');
    await click('[data-item-note]');
    await sleep(150);
    fonts.push(await js(`getComputedStyle(document.querySelector('[data-item-note-field]')).fontSize`));
    await key('Escape');
    await click('[data-place-date-edit]');
    await sleep(150);
    fonts.push(await js(`getComputedStyle(document.querySelector('[data-place-date-field]')).fontSize`));
    await key('Escape');
    await click('[data-item-dates]');
    await sleep(200);
    fonts.push(...await js(`[...document.querySelectorAll('[data-dates-panel] input, [data-dates-panel] select')].map((e) => getComputedStyle(e).fontSize)`));
    await key('Escape');
    say('13 field font sizes (name, note, date, panel fields)', fonts);
    assert('13', fonts.every((f) => parseFloat(f) >= 16), 'every field at least 16 px', fonts);
    await width('13 A');
    await shoot('head');
  } else {
    const hidden = await js(`[...document.querySelectorAll('[data-place-remove], [data-place-date-add]')].map((e) => getComputedStyle(e).opacity)`);
    await js(`document.querySelector('[data-place-remove]').focus()`);
    await sleep(200);
    const focused = await js(`getComputedStyle(document.querySelector('[data-place-remove]')).opacity`);
    say('14 × / add-date opacity at rest, on focus', [hidden, focused]);
    assert('14', hidden.every((o) => o === '0') && focused === '1', 'hidden at rest, shown on focus', [hidden, focused]);
  }

  // ─── 3 (end). "No date" on A sends the triple as null ───
  await go(`/travel/${it.A}`);
  await clearRec();
  await click('[data-item-dates]');
  await sleep(200);
  await click('[data-dates-panel] [data-item-field="no-date"]');
  await click('[data-dates-apply]');
  await settle();
  s = await saves();
  say('3 A No date', s.map((r) => r.body));
  assert('3', s.length === 1 && JSON.stringify(s[0].body) === '{"precision":null,"start":null,"end":null}', 'the triple as null', s);

  // ─── 9. Delete through the ⋯ menu (on D) ───
  await go(`/travel/${it.D}`);
  await clearRec();
  await click('[data-item-more]');
  await sleep(150);
  await click('[data-item-delete]');
  await sleep(150);
  const conf = await text('[data-confirm="delete-trip"]');
  const firstTap = (await saves()).length;
  await js(`[...document.querySelectorAll('[data-confirm="delete-trip"] button')].find((b) => b.innerText === 'Keep').click()`);
  await sleep(300);
  const kept = (await saves()).length;
  await click('[data-item-more]');
  await sleep(150);
  await click('[data-item-delete]');
  await sleep(150);
  await js(`[...document.querySelectorAll('[data-confirm="delete-trip"] button')].find((b) => b.innerText === 'Delete item').click()`);
  await until('9 left', `location.pathname === '/travel'`);
  s = await saves();
  const url = await js('location.pathname + location.search');
  say('9 delete', { conf, firstTap, kept, saves: s.map((r) => [r.method, r.path]), url });
  assert('9', conf.includes('Delete this item? Its charges stay in the ledger.') && conf.includes('Delete item') && conf.includes('Keep') && firstTap === 0 && kept === 0 && s.length === 1 && s[0].method === 'DELETE' && s[0].path === `/api/v1/trips/${it.D}` && url === '/travel?tab=past', 'confirmation, Keep sends nothing, one DELETE, back to the tab', s);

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
  profile = mkdtempSync(join(tmpdir(), 'tr1w-chrome-'));
  chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
  await waitFor(`${BASE}/login`);
  await waitFor(`http://127.0.0.1:${CDP_PORT}/json/version`);
  for (const p of ['/travel', '/travel/1']) await fetch(`${BASE}${p}`, { headers: { cookie: `b8_session=${w.token}` } });
  for (const size of Object.keys(SIZES)) await check(size, w);
  console.log(`PNGs in ${OUT}`);
  console.log('PROBE OK');
} catch (error) {
  console.error(`PROBE FAILED ${error.message}`);
  process.exitCode = 1;
} finally {
  chrome?.kill();
  try { process.kill(-server.pid); } catch { server?.kill(); }
  await sleep(1500);
  if (profile) rmSync(profile, { recursive: true, force: true });
  // Check 15: the throwaway database goes even on failure.
  run('dropdb', ['--if-exists', DB]);
}
