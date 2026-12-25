import { pass, during } from './clock.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRide } from '../src/index.js';
import { createSimulator } from '../src/simulator.js';

const memory = (start) => { const kept = new Map(start ? [['pedalconnect', JSON.stringify(start)]] : []); return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }; };
/** A ride with some simulated devices already connected */
async function setup(names, options = {}, settings) {
  let pick; const sim = createSimulator({ choose: () => pick }), log = [];
  const ride = createRide({ bluetooth: sim.bluetooth, storage: memory(settings), ...options });
  for (const type of ['action', 'hold', 'lost', 'gear']) ride.on(type, (...args) => log.push([type, ...args.map((a) => a?.name ?? a)]));
  const add = async (name) => { pick = sim.devices[name]; return during(ride.add()); };
  for (const name of names) assert(await add(name), ride.message);
  return { sim, ride, log, add };
}
const slopes = (sim) => sim.commands.filter((c) => c[0] === 0x11).map((c) => new DataView(Uint8Array.from(c).buffer).getInt16(3, true) / 100);

test('a trainer: watts, cadence, and silence', async () => {
  const { sim, ride } = await setup(['trainer']);
  sim.rider.watts = 200; sim.rider.cadence = 85; await pass(500);
  const now = ride.read();
  assert.deepEqual([now.pedals, now.watts, now.cadence, now.heartRate, now.steer, now.brake, now.gear], [true, 200, 85, null, 0, 0, null]);
  assert.deepEqual(sim.commands.slice(0, 3).map((c) => c[0]), [0, 7, 0x11], 'takes control, starts, sets a flat road');
  clearInterval(sim.devices.trainer.timer); await pass(5000);
  assert.deepEqual([ride.read().watts, ride.read().cadence], [0, null], 'an old reading no longer counts');
});

test('the slope moves gradually, stays bounded, and goes back to zero', async () => {
  const { sim, ride } = await setup(['trainer']);
  ride.setSlope(6); await pass(6000);
  const seen = slopes(sim), steps = seen.slice(1).map((s, i) => Math.abs(s - seen[i]));
  assert.equal(sim.slope, 6); assert(Math.max(...steps) <= 3.01, `${seen}`);
  ride.setSlope(500); await pass(30000); assert.equal(sim.slope, 20);
  ride.setSlope(-500); await pass(30000); assert.equal(sim.slope, -10);
  assert.throws(() => ride.setSlope(NaN)); assert.throws(() => ride.setSlope(undefined));
  ride.set({ slopeScale: 0.5 }); ride.setSlope(8); await pass(10000); assert.equal(sim.slope, 4);
  const count = sim.commands.length; await pass(10000); assert.equal(sim.commands.length, count, 'no commands without a change');
  await during(ride.close()); assert.equal(sim.slope, 0, 'flat road before leaving'); assert(!sim.devices.trainer.gatt.connected);
  await pass(5000); assert.equal(ride.devices.length, 0);
});

test('a trainer that refuses the slope is said to have no resistance', async () => {
  const { sim, ride, add } = await setup([]);
  sim.refuse(0x11); await add('trainer');
  assert(!ride.controllable); assert.match(ride.devices[0].notes.join(), /No resistance: command 17 refused/);
  sim.rider.watts = 150; await pass(500); assert.equal(ride.read().watts, 150, 'its watts still count');
});

test('the pedals come before the trainer, which takes over if they go silent', async () => {
  const { sim, ride } = await setup(['bike', 'pedals', 'strap']);
  sim.rider.watts = 200; sim.rider.cadence = 90; await pass(5000);
  assert.equal(ride.read().watts, 204); assert(Math.abs(ride.read().cadence - 90) < 1, `${ride.read().cadence}`); assert.equal(ride.read().heartRate, 120);
  sim.devices.pedals.drop(); await pass(500);
  assert.equal(ride.read().watts, 200); assert.equal(ride.read().cadence, 90);
});

test('after a dropout the device comes back, with its resistance', async () => {
  const { sim, ride, log } = await setup(['trainer']);
  ride.setSlope(3); await pass(5000);
  sim.devices.trainer.drop(); await pass(20000);
  assert.deepEqual(log, [['lost', 'Simulated trainer']]); assert(!ride.devices[0].connected); assert.equal(ride.read().watts, 0);
  const before = sim.commands.length;
  sim.devices.trainer.wake(); sim.rider.watts = 180; await pass(25000);
  assert(ride.devices[0].connected && ride.controllable); assert.equal(ride.read().watts, 180);
  assert.deepEqual(sim.commands.slice(before, before + 3).map((c) => c[0]), [0, 7, 0x11]); assert.equal(sim.slope, 3);
});

test('a device removed while lost does not come back', async () => {
  const { sim, ride } = await setup(['trainer']);
  sim.devices.trainer.drop(); await pass(1000); await during(ride.remove(ride.devices[0]));
  sim.devices.trainer.wake(); await pass(60000);
  assert.equal(ride.devices.length, 0); assert(!sim.devices.trainer.gatt.connected);
});

test('adding: list closed, same device twice, no Bluetooth', async () => {
  const { ride, add } = await setup(['trainer']);
  assert.equal(await add('trainer'), null); assert.match(ride.message, /already connected/); assert(ride.devices[0].connected);
  assert.equal(await add('nothing'), null); assert.equal(ride.message, '');
  const none = createRide({ bluetooth: undefined, storage: null });
  assert(!none.supported); assert.equal(await none.add(), null); assert.match(none.message, /Chrome or Edge/);
});

test('the game names its actions; every device gets them', async () => {
  const { sim, ride, log } = await setup(['bike', 'controllers'], { actions: { hop: 'Hop', bell: 'Bell', horn: { name: 'Horn', hold: true, buttons: ['play.L.side'] } } });
  const tap = async (id, ms = 100) => { sim.press(id, true); await pass(ms); sim.press(id, false); await pass(50); };
  await tap('play.R.A'); await tap('kickr.1'); await tap('kickr.2'); await tap('play.L.side');
  assert.deepEqual(log, [['action', 'hop'], ['action', 'hop'], ['action', 'bell'], ['hold', 'horn', true], ['hold', 'horn', false]]);
  sim.press('kickr.5', true); await pass(1000); assert.equal(ride.read().steer, -1); assert(ride.holding('left')); sim.press('kickr.5', false);
  sim.press('kickr.0', true); await pass(1000); assert.equal(ride.read().brake, 1); sim.press('kickr.0', false); assert.equal(ride.read().brake, 0);
  sim.paddle('R', 100); assert.equal(ride.read().steer, 1); sim.paddle('R', -100); assert.equal(ride.read().brake, 1);
  assert.throws(() => createRide({ actions: { brake: 'Mine' }, storage: null }));
});

test('long presses, and the player’s own choices', async () => {
  const actions = { a: 'A', b: 'B', c: 'C', d: 'D', e: 'E' }, { sim, ride, log } = await setup(['bike'], { actions });
  assert.deepEqual(ride.buttons.does('kickr.1'), ['a', 'e'], 'the fifth action goes on a long press');
  sim.press('kickr.1', true); await pass(100); assert.deepEqual(log, []); sim.press('kickr.1', false);
  sim.press('kickr.1', true); await pass(700); sim.press('kickr.1', false);
  assert.deepEqual(log, [['action', 'a'], ['action', 'e']]);
  ride.bind('kickr.1', 'c'); log.length = 0; sim.press('kickr.1', true); assert.deepEqual(log, [['action', 'c']]); sim.press('kickr.1', false);
  assert.deepEqual(createRide({ actions, storage: ride.storage }).buttons.does('kickr.1'), ['c', 'none'], 'kept');
  ride.bind('kickr.1'); assert.deepEqual(ride.buttons.does('kickr.1'), ['a', 'e']);
  sim.press('kickr.1', true); log.length = 0; sim.devices.bike.drop(); assert.deepEqual(log.filter(([t]) => t === 'action'), [], 'a dropout does not act');
});

test('virtual gears change the resistance, but not on a bike that has its own', async () => {
  const { sim, ride, add, log } = await setup(['trainer', 'controllers'], {}, { virtualGears: true });
  ride.setSlope(3, { speed: 6 }); await pass(5000); const middle = sim.slope;
  for (let i = 0; i < 5; i++) { sim.press('play.L.up', true); sim.press('play.L.up', false); }
  await pass(1000);
  assert.deepEqual([ride.gear.number, log.length], [17, 5]); assert(sim.slope > middle + 1, `${middle} ${sim.slope}`);
  assert.equal(sim.commands.at(-1)[6], 0, 'the trainer adds no air drag of its own');
  await during(ride.remove(ride.devices[0])); await add('bike');
  assert.deepEqual(ride.gear, { virtual: false, front: 2, fronts: 2, rear: 3, rears: 13 });
});

test('a device that sends nothing known is refused, unless exploring', async () => {
  const { sim, ride } = await setup([]);
  const { SimDevice } = await import('../src/simulator.js'), odd = new SimDevice('Odd', { '180f': { '2a19': null } }, () => odd.channels['2a19'].say([99]));
  const bluetooth = { requestDevice: async () => odd }, frames = [];
  assert.equal(await during(ride.add({ bluetooth })), null); assert.match(ride.message, /Odd sends nothing/);
  ride.on('frame', (f) => frames.push(f)); const device = await during(ride.add({ bluetooth, explore: true }));
  assert.deepEqual(device.services, { '180f': { '2a19': ['write', 'notify'].filter((p) => p !== 'write') } });
  assert.deepEqual([frames[0].channel, ...frames[0].bytes], ['2a19', 99]); sim.stop();
});
