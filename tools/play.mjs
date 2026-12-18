// node tools/play.mjs   Plays the pet end to end in headless Chrome with real touch and mouse events.
// Looks only at what a player sees (bars, text) plus the save. Saves shots/play-*.png. Exits 1 on any failure.
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.mjs';
const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
await mkdir('shots', { recursive: true });
const server = await serve(), base = `http://127.0.0.1:${server.address().port}/`;
const until = async (what, fn, ms = 20000) => {
  for (const end = Date.now() + ms; ;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`timed out: ${what}`); await new Promise((r) => setTimeout(r, 40)); }
};

async function session(label, { w, h, touch }) {
  const profile = await mkdtemp(join(tmpdir(), 'panda-')), done = [], errors = [];
  const p = spawn(chrome, ['--headless=new', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${w},${h}`, 'about:blank'], { stdio: 'ignore' });
  const closed = new Promise((r) => p.once('close', r)); let ws, ok = false;
  try {
    const port = await until('chrome port', async () => (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]);
    const page = await until('page', async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'));
    ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const open = new Map();
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) { const { r, j } = open.get(m.id); open.delete(m.id); m.error ? j(new Error(m.error.message)) : r(m.result); }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value).join(' '));
    };
    const cdp = (method, params = {}) => new Promise((r, j) => { open.set(++id, { r, j }); ws.send(JSON.stringify({ id, method, params })); });
    const js = async (expression) => { const r = await cdp('Runtime.evaluate', { expression, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text); return r.result.value; };
    const bars = () => js(`[...document.querySelectorAll('.pet .bar')].map((b) => +b.getAttribute('aria-valuenow'))`); // food joy energy clean
    const centre = (css) => js(`(() => { const r = document.querySelector(${JSON.stringify(css)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    const shot = async (name) => writeFile(`shots/play-${label}-${name}.png`, Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64'));
    const pointer = (kind, x, y) => touch
      ? cdp('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[kind], touchPoints: kind === 'up' ? [] : [{ x, y }] })
      : cdp('Input.dispatchMouseEvent', { type: { down: 'mousePressed', move: 'mouseMoved', up: 'mouseReleased' }[kind], x, y, button: 'left', buttons: kind === 'up' ? 0 : 1, clickCount: 1 });
    const tap = async ([x, y]) => { await pointer('down', x, y); await pointer('up', x, y); };
    const frame = () => cdp('Runtime.evaluate', { expression: 'new Promise((r) => requestAnimationFrame(() => r(1)))', awaitPromise: true });
    const glide = async (a, b, n = 24) => { for (let i = 1; i <= n; i++) { await pointer('move', a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); await frame(); } };
    const say = () => js(`document.querySelector('.pet .say').hidden ? '' : document.querySelector('.pet .say p').textContent`);
    const step = async (name, fn) => { await fn(); done.push(name); };

    await Promise.all([cdp('Page.enable'), cdp('Runtime.enable'), cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: touch })]);
    if (touch) await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
    // The page's clock is moved so that tests do not depend on the real time of day.
    let clock = null;
    const visit = async (hour, plusHours = 0) => {
      const noon = new Date(); noon.setHours(hour, 0, 0, 0); const shift = noon.getTime() + plusHours * 3600e3 - Date.now();
      if (clock) await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: clock });
      clock = (await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `{ const D = Date, s = ${shift}; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + s); } static now() { return D.now() + s; } }; }` })).identifier;
      await js('window.__old = 1'); await cdp('Page.navigate', { url: base });
      await until('page ready', () => js(`!window.__old && document.querySelector('.pet .bar')?.hasAttribute('aria-valuenow')`));
    };
    const face = touch ? [w * 0.36, h * 0.30] : [w * 0.455, h * 0.2], chest = touch ? [w * 0.38, h * 0.46] : [w * 0.46, h * 0.38];
    const apple = '[data-kind=apple]', ball = '[data-kind=ball]', brush = '[data-kind=brush]';

    await visit(12);
    await step('tap apple feeds', async () => { const [f] = await bars(); await tap(await centre(apple)); await until('food up', async () => (await bars())[0] >= f + 20); });
    await step('drag bamboo to the mouth feeds', async () => {
      const [f] = await bars(), from = await centre('[data-kind=bamboo]'); await pointer('down', ...from); await glide(from, [face[0], face[1] + h * 0.1]);
      await shot('feeding'); await pointer('up', face[0], face[1] + h * 0.1); await until('food up', async () => (await bars())[0] >= Math.min(95, f + 15));
    });
    await step('stroking the head raises joy', async () => {
      const [, j] = await bars(); await pointer('down', ...face);
      for (let i = 0; i < 6; i++) { const s = i % 2 ? -1 : 1; await glide([face[0] - s * 40, face[1]], [face[0] + s * 40, face[1]], 12); }
      await shot('petting'); await pointer('up', ...face); await until('joy up', async () => (await bars())[1] >= j + 2);
    });
    await step('playing ball raises joy, costs energy', async () => {
      const [, j, e] = await bars(), from = await centre(ball); await pointer('down', ...from); await glide(from, chest);
      await until('swat', async () => { const b = await bars(); return b[1] >= Math.min(100, j + 2) && b[2] < e; }); await pointer('up', ...chest);
    });
    await step('brushing cleans', async () => {
      const c = (await bars())[3], from = await centre(brush); await pointer('down', ...from); await glide(from, chest);
      for (let i = 0; i < 6; i++) { const s = i % 2 ? -1 : 1; await glide([chest[0] - s * 40, chest[1]], [chest[0] + s * 40, chest[1]], 12); }
      await pointer('up', ...chest); await until('clean up', async () => (await bars())[3] >= Math.min(100, c + 3));
    });
    await step('dragging empty space does not touch the panda', async () => {
      const [, j] = await bars(); const a = [w * 0.88, h * 0.3]; await pointer('down', ...a); await glide(a, [a[0] - 40, a[1]], 10); await pointer('up', a[0] - 40, a[1]);
      if ((await bars())[1] > j) throw new Error('joy rose');
    });
    await step('rename is saved and shown as plain text', async () => {
      await js(`document.querySelector('.pet .name').click(); { const i = document.querySelector('.pet .edit input'); i.value = 'โมจิ <b>1</b>'; i.form.requestSubmit(); }`);
      await until('saved', () => js(`localStorage.getItem('red-panda-pet')?.includes('โมจิ')`)); await visit(12);
      if (await js(`document.querySelector('.pet .name span').textContent`) !== 'โมจิ <b>1</b>') throw new Error('name lost');
    });
    await step('eight hours away: stats fall and the page says so', async () => {
      const b = await bars(); await visit(12, 8); const a = await bars();
      if (!(a[0] < b[0] - 30 && a[1] < b[1])) throw new Error(`${b} -> ${a}`);
      const text = await say(); if (!text.includes('8 ชั่วโมง')) throw new Error(`message: ${text}`); await shot('back');
    });
    await step('lights off: sleeps, food is refused, sleep survives a reload and restores energy', async () => {
      await tap(await centre('.pet .light')); await until('night look', () => js(`document.querySelector('.pet').classList.contains('night')`));
      const f = (await bars())[0]; await tap(await centre(apple)); await until('asleep message', async () => (await say()).includes('หลับ'));
      await until('saved asleep', () => js(`JSON.parse(localStorage.getItem('red-panda-pet')).asleep === true`));
      const e = (await bars())[2]; await visit(12, 9); if (!((await bars())[2] > e) || (await bars())[0] > f) throw new Error('sleep did not count');
    });
    await step('arriving at night', async () => { await visit(22, 24); await until('night', () => js(`document.querySelector('.pet').classList.contains('night') || document.querySelector('.pet .say p').textContent.includes('ดึก')`)); });
    if (errors.length) throw new Error(`page errors:\n${errors.join('\n')}`);
    ok = true;
  } catch (e) { errors.push(e.message); } finally {
    ws?.close(); p.kill(); await closed; await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  }
  return `${ok ? 'PASS' : 'FAIL'} ${label}\n${done.map((d) => `  ok  ${d}`).join('\n')}${errors.length ? `\n  !!  ${errors.join('\n  !!  ')}` : ''}`;
}
const results = await Promise.all([session('phone', { w: 390, h: 844, touch: true }), session('desktop', { w: 1280, h: 720, touch: false })]);
server.close(); server.closeAllConnections();
console.log(results.join('\n')); process.exit(results.every((r) => r.startsWith('PASS')) ? 0 : 1);
