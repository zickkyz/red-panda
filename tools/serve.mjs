// node tools/serve.mjs [port] [lan]   Static server for this folder, no dependencies.
// Localhost only, unless `lan` is given: then every device on the same network can open it (to play on a phone).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = normalize(fileURLToPath(new URL('..', import.meta.url)));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };
export function serve(port = 0, host = '127.0.0.1') {
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const file = normalize(join(root, path.endsWith('/') ? path + 'index.html' : path));
      if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) throw 0;
      const data = await readFile(file);
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(data);
    } catch { res.writeHead(404).end('not found'); }
  });
  return new Promise((ok, no) => server.once('error', no).listen(port, host, () => ok(server)));
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), lan = args.includes('lan'), port = Number(args.find((a) => /^\d+$/.test(a)) ?? 5173);
  const s = await serve(port, lan ? '0.0.0.0' : undefined);
  console.log(`http://localhost:${s.address().port}`);
  if (lan) for (const n of Object.values(networkInterfaces()).flat()) if (n.family === 'IPv4' && !n.internal) console.log(`http://${n.address}:${s.address().port}   (phone on the same Wi-Fi)`);
}
