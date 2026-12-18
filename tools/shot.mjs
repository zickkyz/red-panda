// node tools/shot.mjs out.png "t=4&cam=0,1,6" [WIDTHxHEIGHT]
// Renders the page in headless Chrome (own port and profile, safe to run in parallel).
// Uses the GPU; set CPU=1 for software rendering (slow with the full scene).
// Prints page errors and exits 1 if there are any.
import { spawn } from 'node:child_process';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { serve } from './serve.mjs';
const [out = 'shot.png', query = 't=4', size = '1280x720'] = process.argv.slice(2);
const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const server = await serve(), profile = await mkdtemp(join(tmpdir(), 'panda-')), file = resolve(out), began = Date.now();
let log = '';
const p = spawn(chrome, ['--headless=new', ...(process.env.CPU ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--ignore-gpu-blocklist']), '--hide-scrollbars',
  '--no-first-run', '--enable-logging=stderr', '--virtual-time-budget=4000', `--user-data-dir=${profile}`,
  `--window-size=${size.replace('x', ',')}`, `--screenshot=${file}`, `http://127.0.0.1:${server.address().port}/?${query}`]);
p.stderr.on('data', (d) => { log += d; });
const timer = setTimeout(() => p.kill(), 120000);
await new Promise((ok) => p.on('close', ok));
clearTimeout(timer); server.close(); server.closeAllConnections();
await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
const errors = log.split('\n').filter((l) => /CONSOLE/.test(l) && /error|uncaught|failed|invalid/i.test(l));
const fresh = await stat(file).then((s) => s.mtimeMs >= began - 1000, () => false);
console.log(errors.join('\n') || 'no page errors', fresh ? `-> ${file}` : '-> NO SCREENSHOT');
process.exit(errors.length || !fresh ? 1 : 0);
