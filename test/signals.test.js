// Frames marked "recorded" come from real devices, see devices/. The others are made up from the Bluetooth standard.
import test from 'node:test';
import assert from 'node:assert/strict';
import { short, readBike, readPower, cadenceBetween, readHeart, readGear, readKickrButtons, readPad, slopeCommand } from '../src/signals.js';
import { CHANNEL, readLock } from '../src/signals.js';
import { Reader } from '../src/reader.js';
import { BIKES, PROOF, findBike } from '../src/bikes.js';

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

test('CSC reads crank turns with or without the wheel fields', () => {
  const reader = new Reader(), say = (hex, now) => reader.read('2a5b', view(hex), now);
  assert.equal(say('01 01 00 00 00 00 00', 0), null, 'wheel only');
  assert.equal(say('03 01 00', 0), null, 'cut short');
  assert.equal(reader.cadence, undefined);
  assert.equal(say('02 fe ff 00 f8', 0), 'cadence');
  say('03 10 00 00 00 23 00 ff ff 00 fc', 1000);
  say('02 00 00 00 00', 2000);
  assert.equal(reader.cadence, 60, 'both counters wrapped');
  say('02 00 00 00 00', 5500);
  assert.equal(reader.cadence, 0);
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

test('Zwift Click', () => {
  const reader = new Reader(findBike('Zwift Click')), after = (hex) => { reader.read(CHANNEL.zwiftButtons, view(hex), 0); return [...reader.down]; };
  const RECORDED = { 'L.down': 'f7 ff', 'L.left': 'fe ff', 'L.right': 'fb ff', 'L.up': 'fd ff', 'L.side': 'ff fd', 'R.A': 'ef ff', 'R.B': 'df ff', 'R.side': 'ff df', 'R.Y': 'bf ff', 'R.Z': 'ff fe' }; // by others: see devices/zwift-click.md
  for (const [button, bytes] of Object.entries(RECORDED)) { assert.deepEqual(after(`23 08 ${bytes} ff ff 0f`), [`click.${button}`]); assert.deepEqual(after('23 08 ff ff ff ff 0f'), []); }
  assert.deepEqual(['37 08 00 10 01', '37 08 01 10 00', '37 08 01 10 01'].map(after), [['click.R.side'], ['click.L.side'], []], 'first version, made up');
  assert.deepEqual(['ff 03 00 12', 'ff 05 00 ea 05', 'ff 05 00 fa 05', 'ff 05 00 64', 'ff', '23 08 ff ff ff ff 0f'].map((hex) => readLock(view(hex))), [true, true, true, false, false, false]);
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

// The Kickr and Stages frames below were recorded by others on real bikes: see devices/smart-bikes.md
test('every button of a Kickr Bike Shift', () => {
  const reader = new Reader(), RECORDED = { '00 01 e6': 8, '80 00 de': 7, '00 08 b6': 11, '02 00 c5': 1, '04 00 aa': 2, '20 00 9c': 5, '00 04 93': 10, '00 02 a3': 9, '10 00 8c': 4, '08 00 84': 3, '40 00 8f': 6, '01 00 84': 0 };
  for (const [hex, bit] of Object.entries(RECORDED)) {
    reader.read(CHANNEL.wahooButtons, view(hex), 0); assert.deepEqual([...reader.down], [`kickr.${bit}`], hex);
    const [a, b, c] = hex.split(' '); reader.read(CHANNEL.wahooButtons, view(`${a} ${b} ${(parseInt(c, 16) & 0x7f).toString(16)}`), 0); assert.equal(reader.down.size, 0);
  }
  const pro = new Reader(findBike('KICKR BIKE PRO 1234')); pro.read(CHANNEL.wahooButtons, view('00 10 81'), 0); assert.deepEqual([...pro.down], ['kickrpro.12'], 'made up from a published table');
});

test('Stages SB20, two buttons at once', () => {
  const reader = new Reader(), after = (hex) => { reader.read(CHANNEL.stagesButtons, view(hex), 0); return [...reader.down].join(); };
  // recorded: right third, then both, then left alone, then nothing
  assert.deepEqual(['01 00 20 00', '01 00 24 00', '03 00 24 00 20 00', '05 00 04 00 20 00', '04 00 04 00'].map(after), ['stages.5', 'stages.2,stages.5', 'stages.2,stages.5', 'stages.2', '']);
  assert.deepEqual(['01 00 20 00', '07 00 04 00 04 00 20 00', '08 00 04 00'].map(after), ['stages.5', 'stages.2', '']);
});

test('buttons read from published descriptions, never recorded', () => {
  const after = (reader, channel, hex) => { reader.read(channel, view(hex), 0); return [...reader.down]; };
  const square = new Reader(); assert.deepEqual(after(square, CHANNEL.eliteButtons, '12 34 56 20 00 20 00 20 c3 21 e0'), ['square.13', 'square.29']); assert.deepEqual(after(square, CHANNEL.eliteButtons, '12 34 56 80 00 00 00'), ['square.31']);
  const neo = new Reader(); // recorded on a Tacx Neo Bike Smart
  for (const [bytes, down] of [['03 00 00', []], ['01 81', ['tacx.left']], ['01 01', []], ['01 82', ['tacx.left']], ['01 02', []], ['03 02 00', []], ['02 81', ['tacx.right']], ['02 01', []], ['03 02 01', []]]) assert.deepEqual(after(neo, CHANNEL.tacxButtons, bytes), down);
  const tacx = new Reader(); assert.deepEqual(after(tacx, CHANNEL.tacxButtons, '03 00 80'), ['tacx.right']); assert.deepEqual(after(tacx, CHANNEL.tacxButtons, '02 00'), []); assert.deepEqual(after(tacx, CHANNEL.tacxButtons, '01 80'), ['tacx.left']);
  const t7 = new Reader(); assert.deepEqual(after(t7, CHANNEL.serial, 'aa 01 88 33'), ['t7.R.3']); assert.deepEqual(after(t7, CHANNEL.serial, 'aa 01 80 00'), ['t7.R.3'], 'wrong sum'); assert.deepEqual(after(t7, CHANNEL.serial, 'aa 01 80 2b'), []);
  const open = new Reader(); assert.deepEqual(after(open, CHANNEL.openButtons, '01 18 01 1a 33'), ['open.24', 'open.26']); assert.equal(open.brake, 0.5);
  after(open, CHANNEL.openButtons, '01 1b 94'); assert.equal(open.steer.toFixed(2), '0.33', '10° to the right'); after(open, CHANNEL.openButtons, '01 1b 00 1a 00'); assert.deepEqual([open.steer, open.brake], [0, 0]);
  const ride = new Reader(findBike('Zwift Ride')); assert.deepEqual(after(ride, CHANNEL.zwiftButtons, '23 08 fe ff ff ff 0f 12 18 0a 04 08 00 10 00 0a 04 08 01 10 00 0a 04 08 02 10 00 0a 04 08 03 10 00'), ['ride.L.left'], 'recorded by the author of the description');
});

test('bikes recognised by name', () => {
  const key = (name) => findBike(name)?.key ?? null;
  assert.deepEqual(['KICKR BIKE SHIFT 1A2B', 'KICKR BIKE PRO 1A2B', 'KICKR BIKE 1A2B', 'KICKR CORE 1A2B', 'Stages Bike 0000', 'Stages 0000', 'Tacx Neo Bike 1', 'Tacx Neo 2T 1', 'MUOV-1A2B3', 'WATTBIKE 12'].map(key), ['kickr-shift', 'kickr-pro', 'kickr', null, 'sb20', null, 'tacx', null, 'muov', 'wattbike']);
  for (const bike of BIKES) { assert(Object.hasOwn(PROOF, bike.proof), bike.key); assert.equal(bike.read === 0, bike.proof === 'none', bike.key); }
});
