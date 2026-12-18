// node tools/fps.mjs [query] [WIDTHxHEIGHT]   Live frame rate in headless Chrome, frame cap off. Run it alone.
// Ends as soon as the page prints its FPS line; exits 1 if it never does.
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.mjs';
const [query = '', size = '1920x1080'] = process.argv.slice(2);
const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const server = await serve(), profile = await mkdtemp(join(tmpdir(), 'panda-'));
const p = spawn(chrome, ['--headless=new', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit',
  '--no-first-run', '--enable-logging=stderr', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${size.replace('x', ',')}`,
  `http://127.0.0.1:${server.address().port}/?fps=1&${query}`]);
const line = await new Promise((ok) => {
  let log = '';
  p.stderr.on('data', (d) => { log += d; const m = log.match(/FPS mean[^"\n]*/); if (m && log.indexOf('\n', m.index) > 0) ok(m[0]); });
  p.on('close', () => ok(null)); setTimeout(() => ok(null), 60000).unref();
});
const closed = new Promise((ok) => (p.exitCode !== null ? ok() : p.once('close', ok)));
p.kill(); await closed; server.close(); server.closeAllConnections();
await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
console.log(line ?? 'NO FPS RESULT'); process.exit(line ? 0 : 1);
