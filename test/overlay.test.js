// What the overlay says. Its place on the screen needs a browser: see examples/minimal.html.
import { pass, during } from './clock.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRide } from '../src/index.js';
import { createSimulator } from '../src/simulator.js';
import { figures, gearBars } from '../src/overlay.js';

async function setup(...names) {
  let pick; const sim = createSimulator({ choose: () => pick }), ride = createRide({ bluetooth: sim.bluetooth, storage: null });
  for (const name of names) { pick = sim.devices[name]; assert(await during(ride.add(), 3000), ride.message); }
  Object.assign(sim.rider, { watts: 200, cadence: 90, heartRate: 142 }); await pass(3000);
  return { sim, ride };
}

test('each figure is there only if something measures it, or if the game gives it', async () => {
  const { ride } = await setup('trainer');
  assert.deepEqual(figures(ride), { rpm: '90', watts: '200' });
  assert.deepEqual(figures(ride, { speed: 10, distance: 12345, time: 3723.9 }), { rpm: '90', watts: '200', speed: '36.0', distance: '12.35', time: '1:02:03' });
  await during(ride.close()); assert.deepEqual(figures(ride, { time: 65 }), { time: '01:05' });
});

test('a strap alone gives no watts, and a silent one gives no old figure', async () => {
  const { sim, ride } = await setup('strap');
  assert.deepEqual(figures(ride), { heart: '142' });
  sim.devices.strap.drop(); await pass(6000); assert.deepEqual(figures(ride), { heart: '--' });
  await during(ride.close());
});

test('the slope is there if the game gives it, with a real minus sign and never -0', () => {
  const ride = createRide({ bluetooth: {}, storage: null }), slopes = [3.14, 4, -3.96, -0.01, 0, 12.5].map((slope) => figures(ride, { slope }).slope);
  assert.deepEqual(slopes, ['3.1%', '4.0%', '−4.0%', '0.0%', '0.0%', '12.5%']); assert.deepEqual(figures(ride), {});
});

test('miles for those who ask', async () => {
  const { speed, distance } = figures(createRide({ bluetooth: {}, storage: null }), { speed: 10, distance: 1609.344 }, 'imperial');
  assert.deepEqual([speed, distance], ['22.4', '1.00']);
});

test('the gear: positions, teeth or virtual', async () => {
  const bike = await setup('bike'); // a recorded gear, 2/2 and 3/13
  assert.equal(figures(bike.ride).gear, '2–3');
  const bars = gearBars(bike.ride.gear); assert.equal(bars.length, 15); assert.deepEqual(bars.flatMap((bar, i) => (bar.on ? [i] : [])), [1, 4]); assert(bars[1].last);
  assert.deepEqual([bars[2].height, bars[14].height], [100, 35], 'sprockets from large to small');
  const tacx = await setup('tacx'); assert.equal(figures(tacx.ride).gear, '44–16'); assert.deepEqual(gearBars(tacx.ride.gear), []);
  const { ride } = await setup('trainer'); ride.set({ virtualGears: true }); assert.equal(figures(ride).gear, '12');
  const virtual = gearBars(ride.gear); assert.equal(virtual.length, 24); assert(virtual[11].on); assert.deepEqual([virtual[0].height, virtual[23].height], [35, 100]);
  for (const one of [bike.ride, tacx.ride, ride]) await during(one.close());
});
