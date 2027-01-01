// The site's server: its pages, the library straight from src/, and the recordings that visitors send. No dependency.
// npm start -> http://localhost:8080. Bluetooth works on localhost without https.
// From another computer, Bluetooth needs https: HOST=192.168.… CERT=cert.pem KEY=key.pem npm start
import http from 'node:http';
import https from 'node:https';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createStore, answerCaptures } from './captures.mjs';

const root = join(import.meta.dirname, '..');
const { HOST = '127.0.0.1', PORT = 8080, CERT, KEY, CAPTURES = join(root, 'local', 'captures') } = process.env;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8' };
const store = createStore(CAPTURES);

async function answer(request, response) {
  let path;
  try { path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname)); } catch { response.writeHead(400).end(); return; }
  if (path === '/api/captures' || path.startsWith('/api/captures/')) { await answerCaptures(store, request, response, path.slice('/api/captures/'.length)); return; }
  if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405).end(); return; }
  if (path.endsWith('/')) path += 'index.html';
  const file = /^\/(src|examples)\//.test(path) ? join(root, path) : join(root, 'site', path); // same addresses as the built site
  try { const body = await readFile(file); response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body); } catch { response.writeHead(404, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' }).end(await readFile(join(root, 'site', '404.html'))); }
}
const safely = (request, response) => answer(request, response).catch((error) => { console.error(error.message); if (!response.headersSent) response.writeHead(500); response.end(); });
const server = CERT ? https.createServer({ cert: readFileSync(CERT), key: readFileSync(KEY) }, safely) : http.createServer(safely);
server.listen(Number(PORT), HOST, () => console.log(`${CERT ? 'https' : 'http'}://${HOST === '127.0.0.1' ? 'localhost' : HOST}:${PORT}`));
