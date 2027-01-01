import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore, answerCaptures } from '../server/captures.mjs';

const CAPTURE = { format: 'pedalconnect-capture', version: 1, model: 'Bike', extra: 'no', devices: [{ id: 'd1', name: 'KICKR BIKE SHIFT 1A2B', kinds: ['trainer'], owner: 'me' }], notes: [{ t: 0, text: 'Rest' }], events: [[0.1, 'd1', '2ad2', '4400'], [0.2, 'd1', '2a37', '0048']] };

test('recordings: sent, replaced, deleted, and nothing else', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'pedalconnect-')), store = createStore(folder);
  const server = http.createServer((q, r) => answerCaptures(store, q, r, q.url.slice(1))); await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(async () => { server.close(); await rm(folder, { recursive: true }); });
  const call = async (method, path = '', body, key, type = 'application/json') => { const r = await fetch(`http://127.0.0.1:${server.address().port}/${path}`, { method, body: body && (typeof body === 'string' ? body : JSON.stringify(body)), headers: { 'content-type': type, ...(key ? { authorization: `Bearer ${key}` } : {}) } }); return [r.status, await r.json()]; };

  const [status, { id, key }] = await call('POST', '', CAPTURE); assert.equal(status, 201);
  const kept = async () => JSON.parse(await readFile(join(folder, `${id}.json`), 'utf8'));
  let capture = await kept();
  assert.deepEqual([capture.devices[0].name, capture.devices[0].owner, capture.extra], ['KICKR BIKE SHIFT …', undefined, undefined], 'cleaned');
  assert.equal(capture.events.length, 1, 'no heart rate'); assert(!(await readFile(join(folder, `${id}.key`), 'utf8')).includes(key), 'the key itself is not kept');

  const path = `${id}/contact`, email = 'rider+test@example.org', address = join(folder, `${id}.email`);
  assert.equal((await call('GET', path, undefined, key))[0], 405);
  assert.equal((await call('PUT', path, { email }, 'wrong'))[0], 403);
  for (const bad of [null, 123, 'bad', 'two@@example.org', 'a@example.org\nb@example.org', 'a'.repeat(250) + '@example.org']) {
    assert.equal((await call('PUT', path, { email: bad }, key))[0], 400);
  }
  assert.equal((await readdir(folder)).length, 2);
  assert.deepEqual(await call('PUT', path, { email }, key), [200, { saved: true }]);
  assert.equal((await stat(address)).mode & 0o777, 0o600);
  assert.equal((await call('PUT', id, { ...CAPTURE, email, events: [[0, 'd1', '2AD2', '4102c80078'], [1, 'd1', '2A37', '0078']] }, key))[0], 200);
  assert.deepEqual((await kept()).events, [[0, 'd1', '2AD2', '4100c800']]);
  assert(!JSON.stringify(await kept()).includes(email));
  assert.equal(await readFile(address, 'utf8'), email);
  assert.equal((await call('PUT', path, { email: '' }, key))[0], 200);
  await assert.rejects(readFile(address), { code: 'ENOENT' });
  assert.equal((await call('PUT', path, { email }, key))[0], 200);

  assert.equal((await call('PUT', id, { ...CAPTURE, model: 'Other' }, 'wrong'))[0], 403); assert.equal((await kept()).model, 'Bike');
  assert.equal((await call('PUT', id, { ...CAPTURE, model: 'Better' }, key))[0], 200); assert.equal((await kept()).model, 'Better');
  assert.equal((await call('PUT', id, '{"format":"x"}', key))[0], 400); assert.equal((await kept()).model, 'Better');
  assert.equal((await call('POST', '', 'nonsense'))[0], 400); assert.equal((await call('POST', '', CAPTURE, null, 'text/plain'))[0], 415);
  assert.equal((await call('GET', id))[0], 405, 'nobody reads them from outside'); assert.equal((await call('DELETE', '..%2f..%2fetc', undefined, key))[0], 404);
  // Leave several chunks after the limit so the next request must get past the rejected body.
  assert.deepEqual(await call('POST', '', 'x'.repeat(8.2e6)), [413, { error: 'This recording is too large.' }]);
  assert.equal((await call('DELETE', id, undefined, 'wrong'))[0], 403); assert.equal((await call('DELETE', id, undefined, key))[0], 200);
  assert.deepEqual(await readdir(folder), []);
  await assert.rejects(createStore(folder, { full: -1 }).add(JSON.stringify(CAPTURE)), /no room/);
});

test('a recording sent often is only written once per turn, as it is by then', async (t) => {
  const { Sender } = await import('../site/send.js');
  const sender = new Sender(() => {}), sent = []; let grown = 0, release;
  const held = new Promise((r) => { release = r; });
  t.mock.method(globalThis, 'fetch', async (url, { method, body }) => { sent.push([method, body]); if (method === 'POST') await held; return Response.json(method === 'POST' ? { id: 'one', key: 'secret' } : {}); });
  const text = () => String(grown);
  sender.send(text); await new Promise(setImmediate);
  for (grown = 1; grown < 5; grown++) sender.send(text); // while the first one is on its way
  release(); await sender.queue;
  assert.deepEqual(sent, [['POST', '0'], ['PUT', '5']]);
  await sender.send(text); assert.equal(sent.length, 3); // and the next one is not forgotten
});

test('only an explicit submission updates the notification address', async (t) => {
  const { Sender } = await import('../site/send.js');
  const sender = new Sender(() => {}), sent = [], text = () => JSON.stringify(CAPTURE);
  t.mock.method(globalThis, 'fetch', async (url, { method, body }) => {
    sent.push({ url, method, body });
    return Response.json(method === 'POST' ? { id: 'one', key: 'secret' } : {});
  });
  const email = 'rider@example.org';
  await sender.send(text);
  await sender.send(text, '');
  await sender.send(text, email);
  await sender.send(text);
  assert(sender.contactSaved);
  await sender.send(text, '');
  assert(!sender.contactSaved);
  const contacts = sent.filter((s) => s.url.endsWith('/contact'));
  assert.deepEqual(contacts.map((s) => JSON.parse(s.body)), [{ email }, { email: '' }]);
  assert(sent.every((s) => s.url.endsWith('/contact') || s.body === text()));
  assert(!JSON.stringify(sender.sent).includes(email));
});
