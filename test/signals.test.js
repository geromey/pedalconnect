// Frames marked "recorded" come from real devices, see devices/. The others are made up from the Bluetooth standard.
import test from 'node:test';
import assert from 'node:assert/strict';
import { short, readBike, readPower, cadenceBetween, readHeart, readGear, readKickrButtons, readPad, slopeCommand } from '../src/signals.js';
import { Reader } from '../src/reader.js';

const view = (hex) => new DataView(Uint8Array.from(hex.split(' '), (b) => parseInt(b, 16)).buffer);

test('identifiers have one form', () => {
  assert.equal(short(0x2ad2), '2ad2');
  assert.equal(short('00002AD2-0000-1000-8000-00805F9B34FB'), '2ad2');
  assert.equal(short('a026ee0d-0a7d-4ab3-97fa-f1500f9feb8b'), 'a026ee0d-0a7d-4ab3-97fa-f1500f9feb8b');
});

test('trainer data', () => {
  assert.deepEqual(readBike(view('44 00 b8 0b aa 00 b4 00')), { speed: 3000 / 360, cadence: 85, watts: 180 });
  assert.deepEqual(readBike(view('01 00')), {}, 'nothing but "more data"');
  // every optional field before the watts
  assert.equal(readBike(view('7e 00 b8 0b 01 01 aa 00 02 02 03 03 03 04 04 fa 00')).watts, 250);
});

test('power meter', () => {
  assert.deepEqual(readPower(view('23 00 84 00 5e 88 01 72 d8')), { watts: 132, crank: { turns: 392, time: 0xd872 } }, 'recorded, Favero Assioma');
  assert.deepEqual(readPower(view('3c 00 00 00 55 3a f6 26 00 00 49 30 52 5a 3d a1')), { watts: 0, crank: { turns: 23122, time: 0xa13d } }, 'recorded, Kickr Bike Shift');
  assert.equal(cadenceBetween({ turns: 65535, time: 65000 }, { turns: 0, time: 65000 + 683 - 65536 }).toFixed(0), '90', 'both counters wrap around');
});

test('heart rate', () => {
  assert.equal(readHeart(view('00 48')), 72);
  assert.equal(readHeart(view('01 2c 01')), 300);
  assert.equal(readHeart(view('04 48')), null, 'skin contact lost');
});

test('Kickr Bike', () => {
  assert.deepEqual(readKickrButtons(view('20 00 81')), [[5, true]], 'recorded: inner left pressed');
  assert.deepEqual(readKickrButtons(view('20 00 01')), [[5, false]], 'recorded: released');
  assert.deepEqual(readGear(view('07 00 01 02 02 0d 00')), { front: 2, fronts: 2, rear: 3, rears: 13 }, 'recorded');
  assert.equal(readGear(view('02 00 5a 05')), undefined, 'recorded: a brake, on the same channel');
});

test('Zwift controllers', () => {
  const pad = readPad(view('07 08 01 10 01 18 01 20 01 28 01 30 01 38 01 40 c8 01 48 00'));
  assert.deepEqual([[...pad.down], pad.L, pad.R], [[], 100, 0], 'recorded: left paddle');
  assert.deepEqual([...readPad(view('07 08 00 10 01 18 01 20 00 28 01 30 01 38 01 40 00 48 00')).down], ['R.A']);
  const recent = readPad(view('23 08 ef ff ff ff 0f 1a 05 08 01 10 c7 01'));
  assert.deepEqual([[...recent.down], recent.R], [['R.A'], -100], 'newer format, made up');
  assert.equal(readPad(view('15 00')), null, 'another message');
});

test('slope command', () => {
  assert.deepEqual([...slopeCommand(1)], [0x11, 0, 0, 0x64, 0, 0x32, 0x18], 'accepted by the real Kickr Bike');
  assert.deepEqual([...slopeCommand(-2.5, { air: 0 })].slice(3), [0x06, 0xff, 0x32, 0]);
});

test('the reader forgives a message cut short, and tells cadence from crank turns', () => {
  const reader = new Reader(), say = (turns, time, now) => reader.read(0x2a63, view(`20 00 64 00 ${[turns & 255, turns >> 8, time & 255, time >> 8].map((n) => n.toString(16)).join(' ')}`), now);
  assert.equal(reader.read(0x2ad2, view('44 00 b8'), 0), null);
  say(1, 0, 0); say(2, 683, 667); assert.equal(reader.cadence, 0, 'the first turn after a stop is not trusted');
  say(3, 1366, 1334); assert.equal(Math.round(reader.cadence), 90);
  say(3, 1366, 5000); assert.equal(reader.cadence, 0, 'legs at rest');
});
