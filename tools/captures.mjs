// Lists the recordings received by the server: npm run captures
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { readCapture } from '../src/capture.js';

const folder = process.env.CAPTURES ?? join(import.meta.dirname, '..', 'local', 'captures');
const files = await readdir(folder).catch(() => []);
const names = files.filter((name) => name.endsWith('.json'));
const list = await Promise.all(names.map(async (name) => ({ name, at: (await stat(join(folder, name))).mtime, capture: readCapture(await readFile(join(folder, name), 'utf8')) })));
const plain = (text) => String(text).replace(/[\x00-\x1f\x7f-\x9f]/g, ' '); // written by strangers
for (const { name, at, capture } of list.sort((a, b) => a.at - b.at)) {
  const tests = capture.notes.filter((n) => n.text.startsWith('Result: ')).map((n) => n.text.slice(8));
  const notify = files.includes(name.replace(/\.json$/, '.email'));
  console.log(`${at.toISOString().slice(0, 16).replace('T', ' ')}  ${plain(capture.model || 'no model')}${capture.simulated ? ' (simulated)' : ''}${notify ? ' (email requested)' : ''}\n  ${plain(capture.devices.map((d) => d.name).join(', '))}\n  Tests: ${plain(tests.join(', ') || 'none')}. ${capture.events.length} messages\n  ${join(folder, name)}`);
}
console.log(`${list.length} recording${list.length === 1 ? '' : 's'}`);
