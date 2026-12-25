// Recordings sent by visitors, one file each. Whoever sent one gets a key, the only way to replace or delete it from outside.
// An optional notification address lives in a separate private file, never in the recording.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { anonymous, readCapture, withoutHeart, writeCapture } from '../src/capture.js';
import { bikeOf } from '../src/bikes.js';

const LARGEST = 8e6, FULL = 1e9, WRITES = 200, HOUR = 3600e3; // bytes for one, bytes for all, writes per address and per hour
const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
const refuse = (status, message) => Object.assign(new Error(message), { status });
const digest = (key) => createHash('sha256').update(key).digest();
const text = (value) => (typeof value === 'string' ? value.slice(0, 300) : '');

/** Keeps only what a capture should hold, whatever was sent. */
export function clean(source) {
  let capture;
  try { capture = readCapture(source); } catch (error) { throw refuse(400, error.message); }
  const { format, version, library, date, browser, model, firmware, remarks, simulated, devices, notes, events } = capture;
  return {
    format, version, library: text(library), date: text(date), browser: text(browser), model: text(model), firmware: text(firmware), remarks: text(remarks), ...(simulated === true ? { simulated } : {}),
    devices: devices.map(({ id, name, kinds, bike, services }) => ({ id, name: anonymous(name), kinds, ...(bikeOf(bike) ? { bike } : {}), ...(services ? { services } : {}) })),
    notes, events: events.filter((e) => {
      e[3] = withoutHeart(e[2], e[3]);
      return e[3] !== null;
    }),
  };
}

export function createStore(folder, { full = FULL } = {}) {
  const file = (id) => join(folder, `${id}.json`), card = (id) => join(folder, `${id}.key`), contact = (id) => join(folder, `${id}.email`);
  const put = async (path, data) => { await writeFile(`${path}.new`, data, { mode: 0o600 }); await rename(`${path}.new`, path); }; // never half a file
  async function room() {
    let used = 0;
    for (const name of await readdir(folder)) used += (await stat(join(folder, name)).catch(() => ({ size: 0 }))).size;
    if (used > full) throw refuse(507, 'There is no room left for recordings.');
  }
  async function check(id, key) {
    if (!/^[0-9a-f]{24}$/.test(id)) throw refuse(404, 'No such recording.');
    let kept;
    try { kept = Buffer.from(await readFile(card(id), 'utf8'), 'hex'); } catch { throw refuse(404, 'No such recording.'); }
    if (!timingSafeEqual(kept, digest(key))) throw refuse(403, 'Wrong key.');
  }
  return {
    async add(source) {
      const capture = clean(source), id = randomBytes(12).toString('hex'), key = randomBytes(24).toString('hex');
      await mkdir(folder, { recursive: true, mode: 0o700 }); await room();
      await put(file(id), writeCapture(capture)); await put(card(id), digest(key).toString('hex'));
      return { id, key };
    },
    async replace(id, key, source) { await check(id, key); const capture = clean(source); await room(); await put(file(id), writeCapture(capture)); },
    async contact(id, key, source) {
      await check(id, key);
      let email;
      try { email = JSON.parse(source)?.email; } catch {}
      if (email === '') return rm(contact(id), { force: true });
      if (typeof email !== 'string' || email.length > 254 || !EMAIL.test(email)) throw refuse(400, 'Enter a valid email address.');
      await room();
      await put(contact(id), email);
    },
    async remove(id, key) {
      await check(id, key);
      for (const path of [contact(id), file(id), card(id)]) await rm(path, { force: true });
    },
  };
}

async function bodyOf(request) {
  const parts = []; let size = 0;
  for await (const part of request.iterator({ destroyOnReturn: false })) {
    size += part.length;
    if (size > LARGEST) break;
    parts.push(part);
  }
  if (size > LARGEST) {
    request.resume(); // Discard the rest so the next request can use this connection.
    throw refuse(413, 'This recording is too large.');
  }
  return Buffer.concat(parts).toString('utf8');
}
const writes = new Map();
function slow(address, now = Date.now()) {
  if (writes.size > 10000) writes.clear();
  const recent = (writes.get(address) ?? []).filter((t) => now - t < HOUR);
  if (recent.length >= WRITES) throw refuse(429, 'Too many recordings. Try again later.');
  writes.set(address, [...recent, now]);
}

/** POST: new recording -> { id, key }. PUT and DELETE /id: need the key, in "authorization: Bearer …". Nobody can read recordings from outside. */
export async function answerCaptures(store, request, response, id) {
  const say = (status, body) => response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
  try {
    const { method } = request, key = (request.headers.authorization ?? '').replace(/^Bearer /, '');
    const contact = id.match(/^([0-9a-f]{24})\/contact$/);
    if (!(contact ? ['PUT'] : id ? ['PUT', 'DELETE'] : ['POST']).includes(method)) throw refuse(405, 'Not possible.');
    if (method !== 'DELETE' && !/^application\/json\b/.test(request.headers['content-type'] ?? '')) throw refuse(415, 'JSON only.'); // also keeps other sites from posting here
    slow(request.socket.remoteAddress);
    if (method === 'POST') say(201, await store.add(await bodyOf(request)));
    else if (contact) { await store.contact(contact[1], key, await bodyOf(request)); say(200, { saved: true }); }
    else if (method === 'PUT') { await store.replace(id, key, await bodyOf(request)); say(200, { id }); } else { await store.remove(id, key); say(200, { id }); }
  } catch (error) {
    if (!error.status) console.error('captures:', error.message);
    say(error.status ?? 500, { error: error.status ? error.message : 'The server could not keep the recording.' });
  }
}
