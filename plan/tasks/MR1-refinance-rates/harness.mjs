#!/usr/bin/env node
// MR1 — the "Refinance rates" dialog in a real browser (SPEC.md acceptance #20, assertions B1 to B12), at
// 1440 px and at 390 px with touch and the installed-app display mode.
//
//   node plan/tasks/MR1-refinance-rates/harness.mjs          (from the repo root)
//
// Adapted from `apps/web/scripts/screenshots.mjs`, whose header explains the parts kept here: a throwaway
// database made and dropped by name (`b8_mr1_screens`, never read from the environment), the demo seed, a
// minted session, and headless Chrome over its DevTools protocol.
//
// NO RATE SOURCE IS EVER ASKED. The dev server is started with an empty key, and the app's own
// `/api/v1/mortgage-rates` is answered here by request interception, so the request does not reach even
// that server. Every rate and date below is fabricated.
//
// The first failed assertion throws, and the process exits non-zero after cleaning up. PNGs go to
// `MR1_SHOTS`, or to a new temporary directory; never into the repository.

import { spawn, execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const WEB = join(ROOT, 'apps/web');
const OUT = process.env.MR1_SHOTS ?? mkdtempSync(join(tmpdir(), 'mr1-shots-'));
const DB = 'b8_mr1_screens';
const PORT = 3197;
const CDP_PORT = 9337;
const BASE = `http://127.0.0.1:${PORT}`;
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const env = { ...process.env, DATABASE_URL: `postgresql://localhost/${DB}`, FRED_API_KEY: '', NEXT_TELEMETRY_DISABLED: '1' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'], ...opts });

// ─── Fixtures ─────────────────────────────────────────────────────────────────────────────────

const DAY = 86_400_000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
/** A slow wave between 11 and 14, so neither line is flat; three decimals, like nothing published. */
const wave = (ms, phase) => (12.5 + 1.2 * Math.sin(ms / (400 * DAY) + phase)).toFixed(3);

function points(from, to, keep, phase, last) {
  const out = [];
  for (let ms = Date.parse(from); ms <= Date.parse(to); ms += DAY) {
    if (keep(new Date(ms).getUTCDay())) out.push({ date: iso(ms), rate: wave(ms, phase) });
  }
  // The latest rate is a string found nowhere else, so its absence can be asserted.
  out[out.length - 1].rate = last;
  return out;
}
// The first reading stands two months before the rest: on `All` one pixel is several days wide, and a
// lone first date can still be hit by a pointer at the plot's left edge.
const FIRST_DATE = '1994-11-01';
const DAILY = [{ date: FIRST_DATE, rate: '11.111' }, ...points('1995-01-02', '2001-06-15', (d) => d >= 1 && d <= 5, 0, '12.345678')];
const WEEKLY = points('1995-01-05', '2001-05-24', (d) => d === 4, 1, '13.456789');
const LAST_DATE = '2001-06-15';
const rateOn = (list) => new Map(list.map((p) => [p.date, p.rate]));
const DAILY_ON = rateOn(DAILY);
const WEEKLY_ON = rateOn(WEEKLY);

const okDaily = { id: 'OBMMIC30YF', status: 'ok', points: DAILY, lastDate: LAST_DATE, staleDays: null };
const okWeekly = { id: 'MORTGAGE30US', status: 'ok', points: WEEKLY, lastDate: '2001-05-24', staleDays: 25 };
const down = (id, reason) => ({ id, status: 'unavailable', reason });
const loaded = (...series) => ({ status: 200, body: { success: true, data: { state: 'loaded', series } } });
const READY = loaded(okDaily, okWeekly);
const PARTIAL = loaded(okDaily, down('MORTGAGE30US', 'rate_limited'));
const BOTH_DOWN = loaded(down('OBMMIC30YF', 'timeout'), down('MORTGAGE30US', 'rejected'));
const NOT_CONFIGURED = { status: 200, body: { success: true, data: { state: 'not_configured' } } };
const SERVER_ERROR = { status: 500, body: { success: false, error: { code: 'INTERNAL_ERROR', message: 'ZQMR1 server text' } } };
const ABORT = { abort: true };
const HOLD = { hold: true };

const NAMES = ['30-year conforming, daily', '30-year fixed, weekly'];
const SCOPE = 'Neither series is a second-home rate. Lenders usually price second homes and investment properties higher. Information only.';
const NOTICE = 'This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis.';
const TERMS = 'https://fred.stlouisfed.org/docs/api/terms_of_use.html';
const FIXED_TEXT = [SCOPE, NOTICE, 'Copyright Optimal Blue, LLC', 'Copyright Freddie Mac'];

// ─── The scratch database, the server and the browser ─────────────────────────────────────────

function prepareDatabase() {
  run('dropdb', ['--if-exists', DB]);
  run('createdb', [DB]);
  run('npx', ['node-pg-migrate', 'up'], { cwd: ROOT, env });
  run('node', ['scripts/seed-demo.mjs', '--yes-wipe-my-database'], { cwd: WEB, env });
  const token = randomBytes(32).toString('base64url');
  const hash = createHash('sha256').update(token).digest('hex');
  run('psql', ['-d', DB, '-v', 'ON_ERROR_STOP=1', '-qc', `
    INSERT INTO users (display_name, is_owner) VALUES ('Owner', TRUE);
    INSERT INTO webauthn_credentials (credential_id, public_key, sign_count, enrolled_via, user_id)
      VALUES ('mr1-cred', '\\x00'::bytea, 0, 'bootstrap', (SELECT id FROM users WHERE is_owner));
    INSERT INTO auth_sessions (token_hash, credential_id, expires_at)
      VALUES ('${hash}', 'mr1-cred', NOW() + interval '2 hours');`]);
  return token;
}

async function waitFor(url, tries = 120) {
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
  const listeners = new Map();
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (msg.method) return listeners.get(msg.method)?.(msg.params);
    const { ok, fail } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) fail(new Error(msg.error.message)); else ok(msg.result);
  });
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  return {
    on: (method, fn) => listeners.set(method, fn),
    send: (method, params = {}) => new Promise((ok, fail) => {
      pending.set(++id, { ok, fail });
      ws.send(JSON.stringify({ id, method, params }));
    }),
    close: () => ws.close(),
  };
}

// ─── One width ────────────────────────────────────────────────────────────────────────────────

const SIZES = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false },
  phone: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
};

/** `screenshots.mjs`'s installed-app fallback for a Chrome that does not emulate the media feature. */
const FORCE_STANDALONE = `(() => {
  if (matchMedia('(display-mode: standalone)').matches) return 'emulated';
  const css = [];
  const walk = (rules) => { for (const r of rules) {
    if (r instanceof CSSMediaRule && r.conditionText.includes('display-mode: standalone')) css.push(...[...r.cssRules].map((x) => x.cssText));
    else if (r.cssRules) walk(r.cssRules);
  } };
  for (const s of document.styleSheets) { try { walk(s.cssRules); } catch {} }
  const el = document.createElement('style'); el.textContent = css.join('\\n'); document.head.append(el);
  return 'copied ' + css.length;
})()`;
const HIDE_DEV = `(() => { const s = document.createElement('style'); s.textContent = 'nextjs-portal{display:none!important}'; document.head.append(s); })()`;

async function check(size, token) {
  const phone = size === 'phone';
  const page = await connect();
  let checks = 0;
  const assert = (id, ok, what, seen) => {
    if (!ok) throw new Error(`${id} ${size}: ${what}${seen === undefined ? '' : ` — saw ${JSON.stringify(seen)}`}`);
    checks++;
  };
  const js = async (expression) => {
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(`${expression}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    return result.value;
  };
  /** Polls until the expression is truthy; a condition that never comes is a failed assertion. */
  const until = async (id, expression, what) => {
    for (let i = 0; i < 100; i++) { if (await js(expression)) { checks++; return; } await sleep(50); }
    throw new Error(`${id} ${size}: never saw: ${what} — after ${checks} checks, ${requests} requests, dialog: ${JSON.stringify(await js(`${DLG}?.innerText`))}`);
  };

  // The app's own endpoint, answered from here. `next` is what the coming request gets.
  let next = READY;
  let requests = 0;
  let held = [];
  const answer = (requestId, reply) => (reply.abort
    ? page.send('Fetch.failRequest', { requestId, errorReason: 'ConnectionReset' })
    : page.send('Fetch.fulfillRequest', {
        requestId, responseCode: reply.status,
        responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Cache-Control', value: 'no-store' }],
        body: Buffer.from(JSON.stringify(reply.body)).toString('base64'),
      }));
  page.on('Fetch.requestPaused', ({ requestId }) => {
    requests++;
    if (next.hold) held.push(requestId); else void answer(requestId, next);
  });
  await page.send('Page.enable');
  await page.send('Network.enable');
  await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/api/v1/mortgage-rates*' }] });
  await page.send('Emulation.setDeviceMetricsOverride', SIZES[size]);
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: phone, maxTouchPoints: phone ? 5 : 1 });
  await page.send('Emulation.setEmulatedMedia', { features: phone ? [{ name: 'display-mode', value: 'standalone' }] : [] });
  await page.send('Network.setCookie', { name: 'b8_session', value: token, domain: '127.0.0.1', path: '/' });

  // ─── Pointer and keyboard ───
  const mouse = (type, x, y, extra = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, ...extra });
  const press = async (x, y) => {
    if (phone) {
      await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      return;
    }
    await mouse('mousePressed', x, y, { button: 'left', clickCount: 1 });
    await mouse('mouseReleased', x, y, { button: 'left', clickCount: 1 });
  };
  const centre = (find) => js(`(() => { const e = ${find}; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  const click = async (find) => { const [x, y] = await centre(find); await press(x, y); };
  /** The tooltip's lines with the pointer (a finger on the phone) at `x`, or null when there is none. */
  const tipAt = async (x, y) => {
    if (phone) await page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    else await mouse('mouseMoved', x, y);
    await sleep(60);
    return js(`(() => { const t = document.querySelector('[data-rates-tip]'); return t && [...t.children].map((c) => c.textContent); })()`);
  };
  const plot = () => js(`(() => { const s = ${DLG}.querySelector('svg.recharts-surface'); s.scrollIntoView({ block: 'center' });
    const r = s.querySelector('.recharts-cartesian-grid line').getBoundingClientRect(); const b = s.getBoundingClientRect(); return { left: r.left, right: r.right, y: b.top + b.height / 2 }; })()`);
  /** Runs `body` with a finger down over the plot, which is what makes a touch move reach the chart. */
  const overPlot = async (body) => {
    const p = await plot();
    if (phone) await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: (p.left + p.right) / 2, y: p.y }] });
    const result = await body(p);
    if (phone) await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    return result;
  };

  // ─── The page's parts ───
  const ICON = `document.querySelector('[data-rates-open]')`;
  const DLG = `document.querySelector('[data-rates-dialog]')`;
  const button = (label) => `[...${DLG}.querySelectorAll('button')].find((b) => b.textContent.trim() === '${label}' || b.getAttribute('aria-label') === '${label}')`;
  const text = () => js(`${DLG}.innerText`);
  const block = (id) => js(`${DLG}.querySelector('[data-rates-series="${id}"]').innerText`);
  const lines = () => js(`[...${DLG}.querySelectorAll('.recharts-line-curve')].map((p) => ({ stroke: p.getAttribute('stroke'), dash: p.getAttribute('stroke-dasharray'), d: p.getAttribute('d').length }))`);
  const settled = (id) => until(id, `!${DLG}.innerText.includes('Loading…')`, 'an answer');
  const open = async (id, reply) => { next = reply; await click(ICON); await until(id, `${DLG}.open`, 'the open dialog'); };
  const closeByButton = async (id) => { await click(button('Close')); await until(id, `!${DLG}.open`, 'the closed dialog'); };
  const retryShown = () => js(`!!${button('Retry')}`);

  /** B11, called in every state, and the text that must be on screen in every state (D11). */
  const everywhere = async (state, width = SIZES[size].width) => {
    const w = await js(`({ doc: document.documentElement.scrollWidth, win: window.innerWidth, open: ${DLG}.open, ds: ${DLG}.scrollWidth, dc: ${DLG}.clientWidth })`);
    assert('B11', w.win === width && w.doc <= w.win, `${state}: the page does not scroll sideways`, w);
    if (!w.open) return;
    assert('B11', w.ds <= w.dc, `${state}: the dialog does not scroll sideways`, w);
    const inner = await js(`[...${DLG}.querySelectorAll('*')].filter((e) => getComputedStyle(e).overflowY === 'auto' && e.scrollWidth > e.clientWidth).length`);
    assert('B11', inner === 0, `${state}: the dialog's scroll area does not scroll sideways`, inner);
    const seen = await js(`${DLG}.innerText`);
    for (const t of FIXED_TEXT) assert('B3', seen.includes(t), `${state}: shows "${t}"`);
    const link = await js(`(() => { const a = [...${DLG}.querySelectorAll('a')].find((x) => x.textContent === 'FRED API terms of use'); const r = a.getBoundingClientRect(); return { href: a.href, target: a.target, rel: a.rel, seen: r.width > 0 && r.height > 0 }; })()`);
    assert('B3', link.href === TERMS && link.target === '_blank' && link.rel === 'noopener noreferrer' && link.seen, `${state}: the terms link`, link);
  };
  const shoot = async (name) => {
    await js(`${DLG}.querySelector('.overflow-y-auto').scrollTop = 0`);
    if (!phone) await mouse('mouseMoved', 1, 1);
    await sleep(200);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, `${size}-${name}.png`), Buffer.from(data, 'base64'));
  };

  // ─── B1: the page alone ───
  const status = new Promise((r) => page.on('Network.responseReceived', ({ type, response }) => { if (type === 'Document') r(response.status); }));
  await page.send('Page.navigate', { url: `${BASE}/properties` });
  assert('B1', (await status) === 200, '/properties answers 200');
  // Hydrated: React has attached its props to the icon, so a click will be heard.
  await until('B1', `${ICON} && Object.keys(${ICON}).some((k) => k.startsWith('__reactProps'))`, 'a hydrated icon');
  await js(HIDE_DEV);
  if (phone) await js(FORCE_STANDALONE);
  await sleep(1500);
  assert('B1', await js(`document.querySelectorAll('[data-rates-open]').length === 1 && ${ICON}.getAttribute('aria-label') === 'Refinance rates'`), 'one named icon');
  const [ix, iy] = await centre(ICON);
  await mouse('mouseMoved', ix, iy);
  await js(`${ICON}.focus()`);
  await sleep(800);
  assert('B1', requests === 0, 'no request before a click', requests);
  await everywhere('before opening');

  // ─── B2: loading ───
  await open('B2', HOLD);
  await sleep(500);
  assert('B2', requests === 1 && held.length === 1, 'one request on open', requests);
  assert('B2', (await text()).includes('Loading…') && !(await retryShown()), 'Loading…, no Retry');
  // R2: one status line, the same element throughout, whose words change with the state.
  const said = () => js(`${DLG}.querySelector('[role="status"]').textContent`);
  await js(`void (window.__status = ${DLG}.querySelector('[role="status"]'))`);
  assert('B2', (await said()) === 'Loading…', 'the status line says it is loading', await said());
  await everywhere('loading');
  await answer(held.shift(), READY);
  await settled('B3');

  // ─── B3: ready ───
  const drawn = await lines();
  assert('B3', drawn.length === 2 && drawn.every((l) => l.d > 20), 'two line paths', drawn);
  assert('B3', drawn.filter((l) => l.dash !== null && l.dash !== '').length === 1, 'exactly one is dashed', drawn);
  assert('B3', drawn[0].stroke !== drawn[1].stroke, 'different strokes', drawn);
  // Unbroken: one `M` per path, although most rows hold a reading of one series only.
  assert('B3', await js(`[...${DLG}.querySelectorAll('.recharts-line-curve')].every((p) => p.getAttribute('d').split('M').length === 2)`), 'each line is one unbroken path');
  assert('B3', await js(`(() => { const t = ${DLG}.querySelector('[data-rates-legend]').innerText; return ${JSON.stringify(NAMES)}.every((n) => t.includes(n)); })()`), 'the legend names both');
  const dailyBlock = await block('OBMMIC30YF');
  const weeklyBlock = await block('MORTGAGE30US');
  assert('B3', dailyBlock.includes('12.345678%') && dailyBlock.includes(LAST_DATE) && !dailyBlock.includes('days old'), 'the daily block', dailyBlock);
  assert('B3', weeklyBlock.includes('13.456789%') && weeklyBlock.includes('2001-05-24') && weeklyBlock.includes('25 days old'), 'the weekly block', weeklyBlock);
  assert('B3', !(await retryShown()), 'no Retry');
  assert('B3', (await said()) === 'Rates loaded.' && await js(`window.__status === ${DLG}.querySelector('[role="status"]')`), 'the same status line says they are loaded', await said());
  assert('B3', await js(`(() => { const g = ${DLG}.querySelector('[data-rates-range]'); return g.getAttribute('role') === 'group' && g.getAttribute('aria-label') === 'Rate history range'; })()`), 'the range is a named group');
  await everywhere('ready');
  await shoot('ready');

  // ─── B4: the range ───
  const pressed = () => js(`[...${DLG}.querySelectorAll('[data-rates-range] button')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent)`);
  const leftDate = () => overPlot(async (p) => (await tipAt(p.left + 1, p.y))?.[0]);
  assert('B4', (await pressed()).join() === '1 year', '1 year is pressed', await pressed());
  const oneYear = await leftDate();
  assert('B4', oneYear >= '2000-06-15' && oneYear < '2000-07-15', '1 year starts a year before the last reading', oneYear);
  await click(button('5 years'));
  await until('B4', `${button('5 years')}.getAttribute('aria-pressed') === 'true'`, '5 years pressed');
  const fiveYears = await leftDate();
  assert('B4', fiveYears >= '1996-06-15' && fiveYears < '1996-09-15', '5 years starts five years before', fiveYears);
  await everywhere('5 years');
  await click(button('All'));
  await until('B4', `${button('All')}.getAttribute('aria-pressed') === 'true'`, 'All pressed');
  const all = await leftDate();
  assert('B4', all === FIRST_DATE, 'All starts at the first reading', all);
  await everywhere('All');
  await shoot('all');
  assert('B4', requests === 1, 'the range asks nothing', requests);

  // ─── B5: the tooltip ───
  await click(button('1 year'));
  await until('B5', `${button('1 year')}.getAttribute('aria-pressed') === 'true'`, '1 year pressed');
  const tips = await overPlot(async (p) => {
    const found = {};
    for (let x = p.left + 2; x < p.right && !(found.both && found.one); x += 1) {
      const tip = await tipAt(x, p.y);
      if (tip === null) continue;
      if (tip.length === 3) found.both ??= tip; else found.one ??= tip;
    }
    return found;
  });
  const line = (name, rate) => `${name} ${rate}%`;
  assert('B5', tips.both && tips.both[1] === line(NAMES[0], DAILY_ON.get(tips.both[0])) && tips.both[2] === line(NAMES[1], WEEKLY_ON.get(tips.both[0])), 'a date with both readings', tips.both);
  assert('B5', tips.one && !WEEKLY_ON.has(tips.one[0]) && tips.one.length === 2 && tips.one[1] === line(NAMES[0], DAILY_ON.get(tips.one[0])), 'a daily-only date has no weekly line', tips.one);

  // ─── B6: closing drops the data, opening asks again ───
  const focused = () => js(`document.activeElement === ${ICON}`);
  const emptied = async (how) => {
    // Polled: the browser delivers `close` in a task of its own, just after `open` turns false.
    await until('B6', `!/[0-9]{2}\\.[0-9]{3}/.test(${DLG}.textContent) && ${DLG}.querySelector('svg.recharts-surface') === null`, `a dialog with no rate and no chart after ${how}`);
    assert('B6', await focused(), `focus is on the icon after ${how}`);
  };
  await click(button('5 years'));
  await closeByButton('B6');
  await emptied('Close');
  await open('B6', READY);
  await settled('B6');
  assert('B6', requests === 2, 'the second open asks again', requests);
  assert('B6', (await pressed()).join() === '1 year', 'back to 1 year', await pressed());
  for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await until('B6', `!${DLG}.open`, 'closed by Escape');
  await emptied('Escape');
  await open('B6', READY);
  await settled('B6');
  await press(5, 5);
  await until('B6', `!${DLG}.open`, 'closed by the backdrop');
  await emptied('a backdrop click');
  assert('B6', requests === 3, 'one request per open', requests);
  // A late answer to a dialog closed since must not replace the newer one.
  await open('B6', HOLD);
  await until('B6', 'true', 'a turn');
  await closeByButton('B6');
  await open('B6', HOLD);
  for (let i = 0; held.length < 2 && i < 40; i++) await sleep(50);
  assert('B6', held.length === 2, 'two held requests', held.length);
  const [stale, fresh] = held.splice(0);
  await answer(fresh, NOT_CONFIGURED);
  await settled('B6');
  await answer(stale, READY).catch(() => {});
  await sleep(500);
  assert('B6', (await text()).includes('Rate data is not set up on this server.') && (await lines()).length === 0, 'a late answer is ignored');
  await closeByButton('B6');

  // ─── B7: a failed request ───
  for (const [name, failure] of [['a 500', SERVER_ERROR], ['an aborted request', ABORT]]) {
    await open('B7', failure);
    await settled('B7');
    const alert = await js(`${DLG}.querySelector('[role="alert"]')?.textContent`);
    assert('B7', alert === 'Rates could not be loaded.' && (await retryShown()) && !(await text()).includes('ZQMR1'), `${name}: the message and Retry`, alert);
    await everywhere(name);
    assert('B7', (await said()) === '', `${name}: the alert speaks, the status line does not`, await said());
    const before = requests;
    // R2: from the keyboard, with the request held, so focus is seen while loading and after the answer.
    next = HOLD;
    await js(`${button('Retry')}.focus()`);
    const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', text: '\r', ...enter });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...enter });
    const inside = () => js(`${DLG}.open && ${DLG} !== document.activeElement && ${DLG}.contains(document.activeElement)`);
    for (let i = 0; held.length < 1 && i < 40; i++) await sleep(50);
    assert('B7', held.length === 1 && (await said()) === 'Loading…' && !(await retryShown()), `${name}: Retry from the keyboard loads again`);
    assert('B7', await inside(), `${name}: focus stays in the dialog while loading`, await js(`document.activeElement.outerHTML.slice(0, 120)`));
    await answer(held.shift(), READY);
    await until('B7', `${DLG}.querySelectorAll('.recharts-line-curve').length === 2`, 'the answer after Retry');
    assert('B7', requests === before + 1 && !(await retryShown()), `${name}: Retry asks once`, requests - before);
    assert('B7', (await inside()) && (await said()) === 'Rates loaded.', `${name}: focus is still in the dialog after the answer`);
    await closeByButton('B7');
  }

  // ─── B8 to B10: partial, both down, not set up ───
  await open('B8', PARTIAL);
  await settled('B8');
  assert('B8', (await lines()).length === 1, 'one line path', await lines());
  const bad = await block('MORTGAGE30US');
  assert('B8', bad.includes('The rate source is limiting requests. Try again in a minute.') && !/[0-9]%|days old|[0-9]{4}-[0-9]{2}/.test(bad), 'the unavailable block has its message and no rate', bad);
  // On a word boundary, because a fixture rate such as 12.340% legitimately ends in these characters.
  for (const id of ['OBMMIC30YF', 'MORTGAGE30US']) assert('B8', !/(^|[^0-9.])0%/.test(await block(id)), `no 0% in ${id}`);
  assert('B8', (await block('OBMMIC30YF')).includes('12.345678%') && (await retryShown()), 'the other block is whole, with Retry');
  assert('B8', (await said()) === `${NAMES[1]}: The rate source is limiting requests. Try again in a minute.`, 'the status line says what is missing', await said());
  await everywhere('partial');
  await shoot('partial');
  await closeByButton('B8');

  // R3: a series whose last reading is before the window has no line, no legend entry and a note; on a range
  // that reaches it, it is back.
  const NOTE = `${NAMES[1]}: no readings in this range.`;
  const legend = () => js(`${DLG}.querySelector('[data-rates-legend]').innerText`);
  const older = WEEKLY.filter((p) => p.date < '2000-05-01');
  await open('B8', loaded(okDaily, { ...okWeekly, points: older, lastDate: older[older.length - 1].date, staleDays: 400 }));
  await settled('B8');
  assert('B8', (await lines()).length === 1 && !(await legend()).includes(NAMES[1]) && (await legend()).includes(NAMES[0]), 'outside the window: no line and no legend entry', await legend());
  assert('B8', (await text()).includes(NOTE), 'outside the window: the note');
  await everywhere('a series outside the window');
  await shoot('outside');
  await click(button('All'));
  await until('B8', `${DLG}.querySelectorAll('.recharts-line-curve').length === 2`, 'both lines on All');
  assert('B8', (await legend()).includes(NAMES[1]) && !(await text()).includes('no readings in this range'), 'on All: in the legend, no note', await legend());
  await closeByButton('B8');

  // D14: a series with one reading in the window has no segment, so it must have a visible dot; a
  // series with many has none.
  const dots = () => js(`[...${DLG}.querySelectorAll('.recharts-line-dot')].filter((c) => c.getBoundingClientRect().width > 0).length`);
  await open('B8', loaded(okDaily, { ...okWeekly, points: [WEEKLY[WEEKLY.length - 1]] }));
  await settled('B8');
  assert('B8', (await dots()) === 1, 'a single reading is one dot', await dots());
  await closeByButton('B8');

  await open('B9', BOTH_DOWN);
  await settled('B9');
  assert('B9', await js(`${DLG}.querySelector('svg.recharts-surface') === null`), 'no chart');
  assert('B9', (await block('OBMMIC30YF')).includes('The rate source did not answer in time.') && (await block('MORTGAGE30US')).includes('The rate source rejected the request. Check the key on the server.'), 'both messages');
  assert('B9', await retryShown(), 'Retry');
  await everywhere('both unavailable');
  await shoot('both-down');
  await closeByButton('B9');

  await open('B10', NOT_CONFIGURED);
  await settled('B10');
  assert('B10', (await text()).includes('Rate data is not set up on this server. See docs/DEPLOY.md.'), 'the sentence');
  assert('B10', await js(`${DLG}.querySelector('svg.recharts-surface') === null`) && !(await retryShown()), 'no chart, no Retry');
  await everywhere('not configured');
  await shoot('not-configured');
  await closeByButton('B10');

  // ─── B11: beside the open Add property form ───
  await click(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Add property')`);
  await until('B11', `!!document.querySelector('form')`, 'the add form');
  assert('B11', await js(`${ICON}.getBoundingClientRect().width > 0`), 'the icon stays beside the form');
  await everywhere('add form open');
  await shoot('add-form');
  // R5: the header between the two main widths, with the form open and then closed.
  if (!phone) {
    const header = async (state) => {
      for (const width of [640, 768, 1024]) {
        await page.send('Emulation.setDeviceMetricsOverride', { ...SIZES.desktop, width });
        await sleep(300);
        await everywhere(`${state} at ${width}`, width);
        const seen = await js(`(() => {
          const h = document.querySelector('h1'); const range = document.createRange(); range.selectNodeContents(h);
          const t = range.getBoundingClientRect(); const i = ${ICON}.getBoundingClientRect(); const c = ${ICON}.parentElement.getBoundingClientRect();
          return { lines: range.getClientRects().length, left: t.left, right: t.right, iconLeft: i.left, controlsRight: c.right, win: window.innerWidth };
        })()`);
        assert('B11', seen.lines === 1 && seen.left >= 0 && seen.right <= seen.iconLeft && seen.controlsRight <= seen.win, `${state} at ${width}: the title is whole and clear of the controls`, seen);
        await shoot(`${state.replaceAll(' ', '-')}-${width}`);
      }
      await page.send('Emulation.setDeviceMetricsOverride', SIZES[size]);
      await sleep(300);
    };
    await header('header form open');
    await click(`[...document.querySelectorAll('form button')].find((b) => b.textContent.trim() === 'Cancel')`);
    await until('B11', `!document.querySelector('form')`, 'the closed form');
    await header('header form closed');
    await click(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Add property')`);
    await until('B11', `!!document.querySelector('form')`, 'the add form again');
  }
  await open('B11', READY);
  await settled('B11');
  await everywhere('dialog over the add form');
  await closeByButton('B11');

  // ─── B12: nothing kept in the browser ───
  const kept = await js(`(async () => {
    const out = [JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })];
    for (const { name } of await indexedDB.databases()) {
      const db = await new Promise((ok, no) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = no; });
      for (const s of db.objectStoreNames) out.push(name + s + JSON.stringify(await new Promise((ok) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => ok(r.result); })));
      db.close();
    }
    let entries = 0;
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) { entries++; out.push(req.url); out.push(await (await cache.match(req)).text()); }
    }
    const all = out.join('\\n');
    return { entries, url: all.includes('/api/v1/mortgage-rates') && out.some((s) => s.startsWith('http') && s.includes('/api/v1/mortgage-rates')), rate: ['12.345678', '13.456789'].some((r) => all.includes(r)), storage: /mortgage|12\\.345|13\\.456/.test(out[0] + out[1]) };
  })()`);
  // The service worker's cache has entries, so the search looked at something.
  assert('B12', kept.entries > 0 && !kept.url && !kept.rate && !kept.storage, 'no trace of the rates in browser storage', kept);

  page.close();
  console.log(`MR1 HARNESS OK ${size}  (${checks} checks, ${requests} intercepted requests)`);
}

// ─── Main ─────────────────────────────────────────────────────────────────────────────────────

const token = prepareDatabase();
mkdirSync(OUT, { recursive: true });
const server = spawn('npx', ['next', 'dev', '-H', '127.0.0.1', '-p', String(PORT)], { cwd: WEB, env, stdio: 'ignore', detached: true });
const profile = mkdtempSync(join(tmpdir(), 'mr1-chrome-'));
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`,
  '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', 'about:blank',
], { stdio: 'ignore' });

try {
  await waitFor(`${BASE}/login`);
  await waitFor(`http://127.0.0.1:${CDP_PORT}/json/version`);
  // Compile the page once before anything is timed.
  await fetch(`${BASE}/properties`, { headers: { cookie: `b8_session=${token}` } });
  for (const size of Object.keys(SIZES)) await check(size, token);
  console.log(`PNGs in ${OUT}`);
} catch (error) {
  console.error(`MR1 HARNESS FAILED ${error.message}`);
  process.exitCode = 1;
} finally {
  chrome.kill();
  try { process.kill(-server.pid); } catch { server.kill(); }
  await sleep(1500);
  rmSync(profile, { recursive: true, force: true });
  run('dropdb', ['--if-exists', DB]);
}
