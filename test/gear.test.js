import { during, pass } from './clock.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRide } from '../src/index.js';
import { createSimulator, SimDevice } from '../src/simulator.js';
import { CHANNEL, SERVICE, short } from '../src/signals.js';
import { gearPositions, gearText } from '../site/gear.js';

test('show the positions reported by a trainer, even without buttons or resistance control', async () => {
  const trainer = new SimDevice('Simulated trainer', {
    [short(SERVICE.trainer)]: { [short(CHANNEL.bikeData)]: null },
    [SERVICE.wahoo]: { [CHANNEL.wahooGears]: null },
  });
  const ride = createRide({ storage: null, bluetooth: { requestDevice: async () => trainer } });
  await during(ride.add());
  const channel = trainer.channels[CHANNEL.wahooGears];
  const display = () => gearText(ride.read().gear);
  assert.equal(display(), '');
  channel.say([7, 0, 1, 2, 2, 13, 0]); // recorded KICKR Bike Shift frame
  assert.deepEqual(gearPositions(ride.read().gear), { chainring: '2/2', sprocket: '3/13' });
  channel.say([2, 0, 90, 5]); // brake on the same channel
  assert.equal(display(), 'Chainring 2/2 · Sprocket 3/13');
  channel.say([7, 0, 0, 12, 2, 13, 0]);
  assert.equal(display(), 'Chainring 1/2 · Sprocket 13/13');
  trainer.drop();
  assert.equal(display(), '');
  trainer.wake(); await pass(4000);
  assert.equal(display(), '');
  channel.say([7, 0, 0, 0, 2, 13, 0]);
  assert.equal(display(), 'Chainring 1/2 · Sprocket 1/13');
  await during(ride.close());
});

test('virtual shifting and the configured tooth counts supply no device positions', async () => {
  const sim = createSimulator({ choose: () => sim.devices.trainer });
  const ride = createRide({ storage: null, bluetooth: sim.bluetooth });
  await during(ride.add());
  ride.set({ virtualGears: true, realGear: '50x16' });
  assert.equal(ride.read().gear.virtual, true);
  assert.equal(gearPositions(ride.read().gear), null);
  await during(ride.close());
});

test('a Tacx Neo Bike says its gear in teeth, and only the wheel that changed when it shifts', async () => {
  const sim = createSimulator({ choose: () => sim.devices.tacx }), ride = createRide({ storage: null, bluetooth: sim.bluetooth });
  const device = await during(ride.add()), say = (...bytes) => sim.devices.tacx.channels[short(CHANNEL.tacxGears)].say(bytes);
  assert(device.kinds.has('gear')); assert.deepEqual(ride.read().gear, { virtual: false, frontTeeth: 44, rearTeeth: 16 });
  // Recorded on a Tacx Neo Bike Smart: left shift, then the state it repeats, then right shift
  say(1, 0x35); assert.equal(gearText(ride.read().gear), 'Chainring 53 teeth · Sprocket 16 teeth');
  say(3, 0x35, 0x10); say(2, 0x12); assert.deepEqual(ride.read().gear, { virtual: false, frontTeeth: 53, rearTeeth: 18 });
  await during(ride.close());
});
