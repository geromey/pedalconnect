import { pass, during } from './clock.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRide } from '../src/index.js';
import { createSimulator } from '../src/simulator.js';
import { createFitRecorder, encodeFit } from '../src/fit.js';

const memory = () => { const kept = new Map(); return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }; };
let clock = 1766600000000;
Date.now = () => clock; // moved by hand, like the other clock

/** A small FIT reader, written from the format and not from the encoder: { message number: [{ field: value }] } */
function readFit(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), found = {}, shapes = {}, end = 14 + view.getUint32(4, true);
  assert.equal(String.fromCharCode(...bytes.subarray(8, 12)), '.FIT'); assert.equal(end + 2, bytes.length);
  let sum = 0; for (const b of bytes) { sum ^= b; for (let i = 0; i < 8; i++) sum = sum & 1 ? (sum >> 1) ^ 0xa001 : sum >> 1; }
  assert.equal(sum, 0, 'a file followed by its own checksum gives 0');
  const read = { 0: 'getUint8', 2: 'getUint8', 0x84: 'getUint16', 0x85: 'getInt32', 0x86: 'getUint32' }, missing = { 0: 0xff, 2: 0xff, 0x84: 0xffff, 0x85: 0x7fffffff, 0x86: 0xffffffff };
  for (let at = 14; at < end;) {
    const head = bytes[at++], local = head & 15;
    if (head & 0x40) {
      const number = view.getUint16(at + 2, true), count = bytes[at + 4]; at += 5;
      shapes[local] = { number, fields: Array.from({ length: count }, (_, i) => [...bytes.subarray(at + i * 3, at + i * 3 + 3)]) }; at += count * 3;
    } else {
      const { number, fields } = shapes[local], values = {};
      for (const [field, size, type] of fields) { const v = view[read[type]](at, true); values[field] = v === missing[type] ? null : v; at += size; }
      (found[number] ??= []).push(values);
    }
  }
  return found;
}
const bytesOf = async (file) => new Uint8Array(await file.arrayBuffer());
async function setup(names, options) {
  let pick; const sim = createSimulator({ choose: () => pick }), storage = memory(), ride = createRide({ bluetooth: sim.bluetooth, storage });
  for (const name of names) { pick = sim.devices[name]; assert(await during(ride.add()), ride.message); }
  const recorder = createFitRecorder(ride, options);
  const go = async (seconds, game) => { for (let i = 0; i < seconds * 4; i++) { clock += 250; await pass(250); recorder.update(0.25, game); } };
  return { sim, ride, recorder, storage, go };
}

test('a ride becomes a FIT file, with a pause and without the place the game does not know', async () => {
  const { sim, recorder, go } = await setup(['trainer', 'strap']);
  Object.assign(sim.rider, { watts: 0, cadence: 0 }); await go(5, { speed: 0 });
  assert.equal(recorder.duration, 0, 'waits for the first pedal stroke'); assert.equal(recorder.finish(), null);
  Object.assign(sim.rider, { watts: 200, cadence: 90 }); await go(60, { speed: 10, altitude: 100 });
  Object.assign(sim.rider, { watts: 0, cadence: 0 }); await go(30, { speed: 0, altitude: 100 });
  Object.assign(sim.rider, { watts: 200, cadence: 90 }); await go(60, { speed: 10, altitude: 120 });
  const file = recorder.finish(), fit = readFit(await bytesOf(file)), session = fit[18][0], record = fit[20][20];
  assert.match(file.name, /^pedalconnect-\d{4}(-\d\d){4}\.fit$/);
  assert(!(0 in record) && !(1 in record) && !(3 in session), 'no latitude or longitude');
  assert.deepEqual([record[2], record[3], record[4], record[6], record[7]], [3000, 120, 90, 10000, 200]);
  assert(Math.abs(session[9] - 120000) < 1000, `1200 m: ${session[9]}`); assert(Math.abs(session[8] - 119000) <= 3000, `about 2 minutes: ${session[8]}`); assert(session[7] - session[8] >= 27000, 'the pause does not count');
  assert.deepEqual([session[5], session[6], session[22], session[23]], [2, 58, 20, 0], 'virtual cycling, 20 m up');
  assert.deepEqual(fit[21].map((e) => e[1]), [0, 1, 0, 4], 'start, pause, start, end');
  assert.equal(recorder.duration, 0); assert.equal(recorder.lastFile().size, file.size, 'can be downloaded again');
});

test('places, and values that are missing or too large', () => {
  const point = (i, more) => ({ time: 1766600000 + i, distance: i * 8, speed: 8, ...more });
  const fit = readFit(encodeFit([point(0, { lat: 45, lon: -90, watts: 1e6 }), point(1, { lat: 45, lon: null, cadence: 90 })]));
  assert.deepEqual([fit[20][0][0], fit[20][0][1], fit[20][0][7], fit[20][0][4]], [2 ** 29, -(2 ** 30), 65534, null]);
  assert.deepEqual([fit[20][1][0], fit[20][1][1], fit[20][1][7], fit[20][1][4]], [null, null, null, 90]);
  assert(!(3 in fit[20][0]) && !(2 in fit[20][0]), 'no heart rate, no altitude');
  assert.throws(() => encodeFit([]));
});

test('without a speed from the game, the watts give one', async () => {
  const { sim, recorder, go } = await setup(['trainer']);
  Object.assign(sim.rider, { watts: 200, cadence: 90 }); await go(120);
  const speed = recorder.points.at(-1)[5]; assert(speed > 7 && speed < 11, `${speed} m/s`); assert(recorder.distance > 700);
});

test('heart rate can be left out', async () => {
  const { sim, recorder, go } = await setup(['trainer', 'strap'], { heartRate: false });
  Object.assign(sim.rider, { watts: 200, cadence: 90 }); await go(5, { speed: 8 });
  assert(!(3 in readFit(await bytesOf(recorder.finish()))[20][0]));
});

test('a reload keeps the ride; a long stop starts another', async () => {
  const { sim, ride, recorder, storage, go } = await setup(['trainer']);
  Object.assign(sim.rider, { watts: 200, cadence: 90 }); await go(40, { speed: 10 }); recorder.save();
  const again = createFitRecorder(ride); assert.equal(again.duration, recorder.duration); assert(Math.abs(again.distance - recorder.distance) < 3);
  clock += 7 * 3600 * 1000;
  const later = createFitRecorder(ride); assert.equal(later.duration, 0); assert(later.lastFile().size > 500, 'the old ride is not lost');
  recorder.update(0.25, { speed: 10 }); assert.equal(recorder.duration, 1, 'same thing in a page left open');
  storage.setItem('pedalconnect-fit', '[[1],"x"]'); assert.equal(createFitRecorder(ride).duration, 0, 'damaged: ignored');
  storage.setItem = () => { throw new Error('full'); }; assert.doesNotThrow(() => recorder.save());
});
