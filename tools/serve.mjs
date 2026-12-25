// Serves the site on http://localhost:8080, with the library straight from src/. Bluetooth works on localhost without https.
// From another computer, Bluetooth needs https: HOST=192.168.… CERT=cert.pem KEY=key.pem npm start
import http from 'node:http';
import https from 'node:https';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '..'), port = Number(process.env.PORT ?? 8080), { HOST = '127.0.0.1', CERT, KEY } = process.env;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8' };
const answer = async (request, response) => {
  let path;
  try { path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname)); } catch { response.writeHead(400).end(); return; }
  if (path.endsWith('/')) path += 'index.html';
  const file = /^\/(src|examples)\//.test(path) ? join(root, path) : join(root, 'site', path); // same addresses as the built site
  try { const body = await readFile(file); response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body); } catch { response.writeHead(404).end('Not found'); }
};
const server = CERT ? https.createServer({ cert: readFileSync(CERT), key: readFileSync(KEY) }, answer) : http.createServer(answer);
server.listen(port, HOST, () => console.log(`${CERT ? 'https' : 'http'}://${HOST === '127.0.0.1' ? 'localhost' : HOST}:${port}`));
