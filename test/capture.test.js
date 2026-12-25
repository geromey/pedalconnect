import { pass, during } from './clock.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRide, Motion } from '../src/index.js';
import { createSimulator } from '../src/simulator.js';
import { Recorder, writeCapture, readCapture, decodeCapture, anonymous } from '../src/capture.js';
import { comparePower, held, measureSlope, settled, crankTorque, development } from '../src/analysis.js';

async function ready(...names) {
  let pick; const sim = createSimulator({ choose: () => pick }), ride = createRide({ bluetooth: sim.bluetooth, storage: null });
  for (const name of names) { pick = sim.devices[name]; assert(await during(ride.add())); }
  return { sim, ride };
}

test('serial numbers leave the names', () => {
  assert.equal(anonymous('KICKR BIKE SHIFT 1A2B'), 'KICKR BIKE SHIFT …');
  assert.equal(anonymous('ASSIOMA12345L'), 'ASSIOMA…');
  assert.equal(anonymous('Polar H10 A1B2C3D4'), 'Polar H10 …');
  assert.equal(anonymous('Zwift Play'), 'Zwift Play');
});

test('a recorded ride reads back the same, without the heart rate', async () => {
  const { sim, ride } = await ready('bike', 'pedals', 'strap'), recorder = new Recorder(ride);
  sim.rider.watts = 200; sim.rider.cadence = 90; ride.setSlope(2);
  recorder.note('Pedal', { expected: 200 }); await pass(6000);
  sim.press('kickr.1', true); await pass(100); sim.press('kickr.1', false);
  const capture = recorder.stop(), text = writeCapture(capture); await pass(1000);
  assert.deepEqual(readCapture(text), JSON.parse(JSON.stringify(capture)));
  assert(!text.includes('"2a37"') && !text.includes('"d3"'), 'no heart rate');
  const { devices, slopes } = decodeCapture(readCapture(text));
  assert.deepEqual([devices.d1.samples.at(-1).watts, devices.d1.samples.at(-1).cadence, devices.d2.samples.at(-1).watts], [200, 90, 204]);
  assert.deepEqual(devices.d1.buttons.map(({ id, down }) => [id, down]), [['kickr.1', true], ['kickr.1', false]]);
  assert.equal(slopes.at(-1).slope, 2);
  for (const bad of ['', '{}', '{"format":"pedalconnect-capture","version":9}', '{"format":"pedalconnect-capture","version":1,"devices":[],"notes":[],"events":[[1,"d1","2ad2","<b>"]]}']) assert.throws(() => readCapture(bad));
});

test('standalone cadence, with no power, reads the same live and on replay', async () => {
  const { sim, ride } = await ready('cadence', 'strap'), recorder = new Recorder(ride);
  sim.rider.cadence = 80; await pass(5000);
  assert.equal(ride.source, null); assert.equal(ride.read().pedals, true);
  assert.deepEqual([ride.read().watts, ride.read().cadence, ride.read().heartRate], [0, 80, 120]);
  const { devices } = decodeCapture(recorder.stop());
  assert.deepEqual(Object.keys(devices), ['d1']);
  assert.equal(devices.d1.samples.at(-1).cadence, 80);
  assert.equal(devices.d1.samples.at(-1).watts, undefined);
  clearInterval(sim.devices.cadence.timer); clearInterval(sim.devices.strap.timer);
  await pass(4100); assert.equal(ride.read().cadence, null); assert.equal(ride.read().heartRate, 120);
  await pass(1000); assert.equal(ride.read().heartRate, null);
});

test('a trainer can include heart rate between power and elapsed time', async () => {
  const { ride } = await ready('trainer'), recorder = new Recorder(ride);
  ride.emit('frame', { device: ride.devices[0], channel: '2ad2', bytes: Uint8Array.of(0x41, 0x0a, 200, 0, 120, 45, 0) });
  assert.equal(recorder.stop().events[0][3], '4108c8002d00');
});

test('double recording: difference and delay between two power sources', () => {
  const watts = (t) => 150 + 80 * Math.sin(t / 9), a = [], b = [];
  for (let t = 0; t < 120; t += 0.25) { a.push({ t, watts: watts(t) }); b.push({ t: t + 0.1, watts: watts(t - 2) * 0.97 }); }
  const result = comparePower(a, b);
  assert.equal(result.delay, 2); assert(Math.abs(result.difference + 3) < 0.5, `${result.difference}`); assert(result.typical < 10);
  assert.equal(comparePower(a, []), null); assert.equal(comparePower(a.slice(0, 20), b), null, 'too short');
  const steady = comparePower(a.map(({ t }) => ({ t, watts: 200 })), b.map(({ t }) => ({ t, watts: 206 })));
  assert.equal(steady.delay, null, 'too steady to tell'); assert.equal(steady.difference.toFixed(1), '3.0');
});

test('resistance measured from watts, cadence and speed', async () => {
  assert.equal(crankTorque(180, 85).toFixed(1), '20.2'); assert.equal(development(30 / 3.6, 85).toFixed(1), '5.9');
  const { sim, ride } = await ready('trainer'), recorder = new Recorder(ride);
  Object.assign(sim.rider, { holds: 'cadence', cadence: 80 });
  await pass(15000); const flat = { from: recorder.now(), slope: 0 }; await pass(20000); flat.to = recorder.now();
  ride.setSlope(2); const at = recorder.now(); await pass(15000); const climb = { from: recorder.now(), slope: 2 }; await pass(20000); climb.to = recorder.now();
  const { samples } = decodeCapture(recorder.stop()).devices.d1, result = measureSlope(samples, { flat, climb, at });
  assert(Math.abs(result.mass - 85) < 2 && result.range[1] - result.range[0] < 2, `${result.range}`); // the weight the simulator uses
  assert(result.steady && result.delay > 0.5 && result.delay < 4, `${result.delay}`); assert(result.torqueRatio > 1.5);
  assert.match(measureSlope(samples, { flat, climb: { from: 200, to: 230, slope: 2 } }).problem, /Not enough/);
  // a trainer that ignores the slope must be found out
  const deaf = samples.map((s) => ({ ...s, watts: samples[60].watts }));
  assert(Math.abs(measureSlope(deaf, { flat, climb }).mass) < 3);
});

test('the resistance is measured once the speed is steady', () => {
  // made up: 80 kg, an inertia of 60 kg and little air, as a real Kickr Bike seems to simulate; the rider speeds up for 40 s, then holds
  const samples = [], at = 0, speed = (t) => 7.4 + 1.6 * Math.min(1, t / 40);
  for (let t = 0; t < 80; t += 0.25) samples.push({ t, speed: speed(t), cadence: speed(t) * 7, watts: (0.13 * speed(t) ** 2 + 4 + 60 * (t < 40 ? 0.04 : 0)) * speed(t) });
  const until = (t) => samples.filter((s) => s.t <= t);
  assert(!settled(until(5), at), 'too soon'); assert(!settled(until(30), at), 'still speeding up'); assert(settled(until(50), at)); assert(!settled(until(50), at, 8), 'not the speed asked for'); assert(!settled([], 0));
  for (let t = 80; t < 120; t += 0.25) samples.push({ t, speed: 9, cadence: 63, watts: (0.13 * 81 + 4 + 80 * 9.81 * 0.02) * 9 });
  assert(!held(samples, { from: 10, to: 35 })); assert(held(samples, { from: 50, to: 75 })); assert(!held(samples, { from: 50, to: 75 }, 8));
  const climb = { from: 95, to: 120, slope: 2 }, sound = measureSlope(samples, { flat: { from: 50, to: 75, slope: 0 }, climb, at: 80 }), hasty = measureSlope(samples, { flat: { from: 10, to: 35, slope: 0 }, climb, at: 80 });
  assert(sound.steady && Math.abs(sound.mass - 80) < 0.1 && sound.range[1] - sound.range[0] < 5, `${sound.range}`);
  assert(!hasty.steady && hasty.range[0] <= 80 && hasty.range[1] >= 80 && hasty.range[1] - hasty.range[0] > 10, `${hasty.range}`);
});

test('watts to speed', () => {
  const speed = (watts, slope, step) => { const m = new Motion(); for (let t = 0; t < 300; t += step) m.step(step, { watts, slope }); return m.speed * 3.6; };
  assert(Math.abs(speed(200, 0, 1 / 60) - 31) < 1.5, `${speed(200, 0, 1 / 60)}`);
  assert(Math.abs(speed(200, 0, 1 / 60) - speed(200, 0, 0.25)) < 0.2, 'the frame rate does not matter');
  assert(speed(200, 8, 1 / 60) < 11); assert.equal(new Motion().step(1, { slope: 5 }), 0, 'never rolls backwards');
});
